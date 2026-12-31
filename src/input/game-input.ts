import { ROLL } from '../config/tuning-move';
import { ShakeDetector } from './shake';
import { isSimpleTap, pickSlopPx, simpleTouchOn } from './simple-touch';
import { INPUT, THROW } from '../config/tuning';
import type { PickHit, Picker } from '../render/picker';
import type { Command, DecorKind, Flavor, TileKind, ToyKind, Vec2 } from '../sim/types';
import type { Camera, Object3D } from 'three';
import { isControlTarget, isGameKey } from './keys';
import {
  dragThresholdPx,
  INSPECT_EVENT,
  INSPECT_KINDS,
  isDrag,
  isLongPress,
  isTap,
  type InspectDetail,
} from './press-kind';
import { POINTER_INPUT } from '../config/tuning-more/ui-shake-hint';
import { SURVEY_R11 } from '../config/tuning-more/world-camera-terrain';
import { HoldWalk, isGroundHold } from './hold-walk';

/** What a ground tap places while a panel is in placing mode. */
export type Placing =
  | { mode: 'decor'; kind: DecorKind; yaw?: number }
  | { mode: 'tile'; tile: TileKind }
  | { mode: 'plant'; plantKind: 'tree' | 'crop'; flavor: Flavor }
  | { mode: 'toy'; toy: ToyKind }
  | null;

/** Hits a near-miss Nubbin may override: open ground and the scenery around it. */
const LOOSE_KINDS = new Set<PickHit['kind']>(['ground', 'tree', 'building', 'decor', 'plant']);
/** Probe directions for the Nubbin slack, in units of the slack radius, nearest first. */
const SLOP_RING: ReadonlyArray<readonly [number, number]> = [
  [0, -0.5],
  [0, 0.5],
  [-0.5, 0],
  [0.5, 0],
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
  [-0.7, -0.7],
  [0.7, -0.7],
  [-0.7, 0.7],
  [0.7, 0.7],
];

export interface InputHost {
  /** The orbit yaw (keys move relative to it) and the camera that rays are cast from. */
  camera: { readonly currentYaw: number; readonly camera: Camera };
  picker: Picker;
  pickables(): Object3D[];
  /** Decorating: the piece a ground tap should place, if any. */
  placing?(): Placing;
  /** R0073: the camera is at the survey zoom (a wider tap slack for tokens). */
  survey?(): boolean;
  /** Hit-test the batched sprites at a screen point (NDC). */
  pickSprite(
    ndcX: number,
    ndcY: number,
  ): {
    kind:
      | 'nubbin'
      | 'item'
      | 'npc'
      | 'memorial'
      | 'decor'
      | 'tree'
      | 'building'
      | 'plant'
      | 'wild'
      | 'lantern'
      | 'stairs'
      | 'chest'
      | 'stray'
      | 'loot'
      | 'storyProp';
    id: string;
  } | null;
  /** Is this Nubbin id something that can be grabbed right now? */
  canGrab(id: string): boolean;
  /** The thing under the mouse (or just tapped), for a highlight; null clears it. */
  hover?(hit: { kind: string; id: string } | null): void;
  /** R0003: the ground under the mouse while a piece is being placed, for the fit hint. */
  placeHover?(pos: Vec2 | null): void;
  /** A sparkle burst where something was tapped. */
  sparkle?(pos: Vec2): void;
  send(cmd: Command): void;
  /** Called on a tap that selected or deselected something. */
  onSelect(id: string | null): void;
  /** TECH-30: the Nubbin the Keeper carries, so a tap on it puts it down gently. */
  carrying?(): string | null;
  /**
   * R0192: underground, where a ground tap near a pack, shrine, stone or loot should walk to
   * instead (null elsewhere); `holdReplanMs` is how often a held finger re-plans there.
   */
  dungeonSnap?(at: Vec2): Vec2 | null;
  holdReplanMs?(): number | null;
  /** HOT-3c: where the Keeper stands, so letting go of a hold-walk stops it there. */
  keeperPos?(): Vec2;
  /** TECH-30: a short buzz when a long press lifts a Nubbin. */
  haptic?(name: 'pet'): void;
  /**
   * MOVE-49: what a gamepad driving Keeper 1 needs (co-op off): whether co-op is on, the
   * nearest Nubbin within reach, whether something is held, and the camera's steps.
   */
  pad?: {
    coop(): boolean;
    nearNubbin(within: number): string | null;
    holding(): boolean;
    rotate(dir: 1 | -1): void;
    zoom(dir: 1 | -1): void;
  };
}

/** MOVE-49: standard-mapping buttons. */
const PAD = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, rt: 7, up: 12, down: 13 } as const;
/** Stick dead zone, and the reach (units) for X's pet. */
const PAD_DEAD = 0.25;
const PAD_REACH = 1.4;

interface Sample {
  pos: Vec2;
  t: number;
}

/**
 * Single-pointer game input: tap the ground to walk, tap a Nubbin or item to select,
 * drag a Nubbin to lift and throw it, shake while dragging. Keyboard WASD/arrows move
 * the Keeper relative to the camera. Two-finger gestures belong to CameraControls; when
 * a second pointer appears any drag is dropped gently.
 */
/** MOVE-64: each move key's screen way, as [forward, right]. */
const ROLL_KEYS: Readonly<Record<string, readonly [number, number]>> = {
  w: [1, 0],
  arrowup: [1, 0],
  s: [-1, 0],
  arrowdown: [-1, 0],
  d: [0, 1],
  arrowright: [0, 1],
  a: [0, -1],
  arrowleft: [0, -1],
};

/** MOVE-54: the second Keeper's jump keys, and the name the held set keeps them under. */
const JUMP2 = '#keeper2-jump';
const key2Jump = (e: KeyboardEvent): boolean => e.key === 'Enter' || e.code === 'Numpad0';

export class GameInput {
  private readonly abort = new AbortController();
  private padSeen = false;
  private readonly keys = new Set<string>();
  private pointerId: number | null = null;
  /**
   * The pointers down on the surface, by id. A set rather than a counter: a release the
   * surface never hears (over the HUD, outside the window) cannot leave a phantom finger
   * that turns every later tap into a two-finger gesture (review D, bug 9).
   */
  private readonly down = new Set<number>();
  private downAt = 0;
  private downClient: Vec2 = { x: 0, z: 0 };
  private pressed: { kind: string; id: string } | null = null;
  private dragging: string | null = null;
  /** TECH-30: the long-press timer, the furthest the press has wandered, and a lift done. */
  private longTimer = 0;
  private maxMoved = 0;
  private longLifted = false;
  /** HOT-3c: the press began on open ground; where the finger is now; the hold it became. */
  private groundDown = false;
  private lastClient = { x: 0, y: 0 };
  private pressType = '';
  private readonly hold = new HoldWalk();
  private samples: Sample[] = [];
  /** TECH-16: the shake gesture, from clientX. */
  readonly shake = new ShakeDetector();
  private lastInput: Vec2 = { x: 0, z: 0 };
  private lastInput2: Vec2 = { x: 0, z: 0 };
  private padHeld = { x: false, b: false, y: false, a: false };
  /** MOVE-49: Keeper 1's pad buttons as last seen, so each press acts once. */
  private pad1Held: boolean[] = [];

  constructor(
    private readonly surface: HTMLElement,
    private readonly host: InputHost,
  ) {
    const { signal } = this.abort;
    surface.addEventListener('pointerdown', this.onDown, { signal });
    surface.addEventListener('pointermove', this.onMove, { signal });
    surface.addEventListener('pointermove', this.onHover, { signal });
    surface.addEventListener('pointerleave', this.onLeave, { signal });
    surface.addEventListener('pointerup', this.onUp, { signal });
    surface.addEventListener('pointercancel', this.onUp, { signal });
    surface.addEventListener('lostpointercapture', this.onLost, { signal });
    // PERF: `navigator.getGamepads()` allocates a list and costs about 0.3 ms a call on a
    // throttled phone, twice a frame; a pad only exists after its `gamepadconnected` event.
    window.addEventListener('gamepadconnected', () => (this.padSeen = true), { signal });
    window.addEventListener('keydown', this.onKey, { signal });
    window.addEventListener('keyup', this.onKey, { signal });
    window.addEventListener(
      'blur',
      () => {
        this.keys.clear();
        this.resetPointers();
      },
      { signal },
    );
  }

  /** Forget every pointer: a held Nubbin is put down gently and taps start fresh. */
  private resetPointers(): void {
    this.cancelDrag();
    this.stopHold();
    this.down.clear();
    this.pointerId = null;
    this.pressed = null;
    this.surface.style.cursor = '';
  }

  private readonly onLeave = (e: PointerEvent): void => {
    this.host.hover?.(null);
    if (e.pointerType === 'mouse' && !this.dragging) this.surface.style.cursor = '';
    // A mouse that leaves with no button held is certainly up, whatever the surface heard.
    if (e.pointerType === 'mouse' && e.buttons === 0) {
      this.down.delete(e.pointerId);
      if (e.pointerId === this.pointerId) this.resetPointers();
    }
  };

  /** Capture ended without a release here (the element changed, the browser took it). */
  private readonly onLost = (e: PointerEvent): void => {
    this.down.delete(e.pointerId);
    if (e.pointerId === this.pointerId) this.resetPointers();
  };

  dispose(): void {
    this.abort.abort();
  }

  /** Call once per frame: turns held keys into a Keeper input vector relative to the camera. */
  pollKeyboard(): void {
    let fwd = 0;
    let right = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) fwd += 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) fwd -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) right += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) right -= 1;
    // MOVE-49: with co-op off, the first gamepad drives Keeper 1.
    this.pollHold(performance.now());
    const pad = this.soloPad();
    if (pad) {
      const ax = pad.axes[0] ?? 0;
      const ay = pad.axes[1] ?? 0;
      // MOVE-28's curve: past the dead zone the push eases in, so a light tilt walks.
      const len = Math.hypot(ax, ay);
      if (len > PAD_DEAD) {
        const k = Math.min(1, (len - PAD_DEAD) / (1 - PAD_DEAD));
        const pace = (k * k * (3 - 2 * k)) / len;
        right += ax * pace;
        fwd -= ay * pace;
      }
      this.padButtons(pad);
    }
    const yaw = this.host.camera.currentYaw;
    // Camera forward on the ground is -(sin yaw, cos yaw); right is (cos yaw, -sin yaw).
    const x = -Math.sin(yaw) * fwd + Math.cos(yaw) * right;
    const z = -Math.cos(yaw) * fwd - Math.sin(yaw) * right;
    if (x !== this.lastInput.x || z !== this.lastInput.z) {
      this.lastInput = { x, z };
      this.host.send({ kind: 'keeperInput', input: { x, z } });
    }
    this.pollSecondKeeper(yaw);
  }

  /**
   * HOT-3c: once a press on open ground outlasts the tap window or slides, the Keeper walks
   * toward the point under the finger, re-aimed as it moves and on a beat, so a still finger
   * keeps it walking while the camera follows. Called each frame and on every move.
   */
  private pollHold(now: number): void {
    if (this.pointerId === null || !this.groundDown || this.dragging || this.down.size > 1) return;
    const held = now - this.downAt;
    if (!this.hold.active && !isGroundHold(this.pressType, true, this.maxMoved, held)) return;
    const { x, y } = this.lastClient;
    const at = this.host.picker.groundPoint(x, y, this.host.camera.camera);
    const goal = this.hold.active
      ? this.hold.follow(at, now, this.host.holdReplanMs?.() ?? undefined)
      : at
        ? this.hold.start(at, now)
        : null;
    if (goal) this.host.send({ kind: 'moveKeeperTo', pos: goal });
  }

  /** HOT-3c: the finger lifted from a hold-walk: the Keeper stops where it is. */
  private stopHold(): boolean {
    if (!this.hold.end()) return false;
    const at = this.host.keeperPos?.();
    if (at) this.host.send({ kind: 'moveKeeperTo', pos: { x: at.x, z: at.z } });
    return true;
  }

  /** The second Keeper: IJKL and U/O on the keyboard, or the first gamepad. */
  private pollSecondKeeper(yaw: number): void {
    let fwd = 0;
    let right = 0;
    if (this.keys.has('i')) fwd += 1;
    if (this.keys.has('k')) fwd -= 1;
    if (this.keys.has('l')) right += 1;
    if (this.keys.has('j')) right -= 1;
    let pet = false;
    let feed = false;
    const pads = this.pads();
    const pad = this.soloPad() ? null : pads?.[0];
    if (pad) {
      const ax = pad.axes[0] ?? 0;
      const ay = pad.axes[1] ?? 0;
      if (Math.abs(ax) > 0.25) right += ax;
      if (Math.abs(ay) > 0.25) fwd -= ay;
      // MOVE-22: X pets, B feeds and Y shakes what the Keeper holds; A is kept for the second
      // Keeper's jump (MOVE-54).
      const px = pad.buttons[2]?.pressed ?? false;
      const b = pad.buttons[1]?.pressed ?? false;
      const y = pad.buttons[3]?.pressed ?? false;
      pet = px && !this.padHeld.x;
      feed = b && !this.padHeld.b;
      if (y && !this.padHeld.y) this.host.send({ kind: 'shakeHeld' });
      // MOVE-54: A is the second Keeper's jump, held for a higher one.
      const a = pad.buttons[0]?.pressed ?? false;
      if (a !== this.padHeld.a) this.host.send({ kind: 'keeper2Jump', down: a });
      this.padHeld = { x: px, b, y, a };
    }
    const len = Math.hypot(fwd, right);
    if (len > 1) {
      fwd /= len;
      right /= len;
    }
    const x = -Math.sin(yaw) * fwd + Math.cos(yaw) * right;
    const z = -Math.cos(yaw) * fwd - Math.sin(yaw) * right;
    if (x !== this.lastInput2.x || z !== this.lastInput2.z) {
      this.lastInput2 = { x, z };
      this.host.send({ kind: 'keeper2Input', input: { x, z } });
    }
    if (pet) this.host.send({ kind: 'keeper2Act', action: 'pet' });
    if (feed) this.host.send({ kind: 'keeper2Act', action: 'feed' });
  }

  /** MOVE-64: when each move key was last pressed, for the double tap that rolls. */
  private readonly lastTap = new Map<string, number>();

  /** MOVE-64: a move key tapped twice within `ROLL.doubleTapMs` rolls that way on screen. */
  private rollTap(key: string): void {
    const way = ROLL_KEYS[key];
    if (!way) return;
    const now = performance.now();
    const last = this.lastTap.get(key);
    this.lastTap.set(key, now);
    if (last === undefined || now - last > ROLL.doubleTapMs) return;
    this.lastTap.delete(key);
    const yaw = this.host.camera.currentYaw;
    const [fwd, right] = way;
    const x = -Math.sin(yaw) * fwd + Math.cos(yaw) * right;
    const z = -Math.cos(yaw) * fwd - Math.sin(yaw) * right;
    this.host.send({ kind: 'roll', dir: { x, z } });
  }

  private pads(): readonly (Gamepad | null)[] {
    return this.padSeen && typeof navigator.getGamepads === 'function'
      ? navigator.getGamepads()
      : [];
  }

  /** MOVE-49: the first gamepad, when it drives Keeper 1 (co-op off), else null. */
  private soloPad(): Gamepad | null {
    if (!this.host.pad || this.host.pad.coop()) return null;
    const pads = this.pads();
    return pads?.[0] ?? null;
  }

  /**
   * MOVE-49: Keeper 1's pad buttons. A jumps (held higher), B puts down or backs out, X pets
   * the nearest Nubbin in reach, Y shakes, RB runs while held, LB and RT turn the camera,
   * and the D-pad's up and down zoom.
   */
  private padButtons(pad: Gamepad): void {
    const host = this.host.pad!;
    const now = (i: number) => pad.buttons[i]?.pressed ?? false;
    const was = (i: number) => this.pad1Held[i] ?? false;
    const press = (i: number) => now(i) && !was(i);
    const lift = (i: number) => !now(i) && was(i);
    if (press(PAD.a)) this.host.send({ kind: 'jump', down: true });
    if (lift(PAD.a)) this.host.send({ kind: 'jump', down: false });
    if (press(PAD.b)) {
      if (host.holding()) this.host.send({ kind: 'putDown' });
      else window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    }
    if (press(PAD.x)) {
      const id = host.nearNubbin(PAD_REACH);
      if (id) this.host.send({ kind: 'pet', nubbinId: id });
    }
    if (press(PAD.y)) this.host.send({ kind: 'shakeHeld' });
    if (press(PAD.rb)) this.host.send({ kind: 'setRunning', running: true });
    if (lift(PAD.rb)) this.host.send({ kind: 'setRunning', running: false });
    if (press(PAD.lb)) host.rotate(-1);
    if (press(PAD.rt)) host.rotate(1);
    if (press(PAD.up)) host.zoom(1);
    if (press(PAD.down)) host.zoom(-1);
    this.pad1Held = pad.buttons.map((b) => b.pressed);
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    const key = e.key.toLowerCase();
    // A key let go always clears, wherever focus went in between, so none sticks.
    if (e.type !== 'keydown') {
      // Letting go of Space ends a held jump: a tap is a short hop (MOVE-11).
      if (key === ' ' && this.keys.has(key)) this.host.send({ kind: 'jump', down: false });
      if (key2Jump(e) && this.keys.has(JUMP2)) {
        this.keys.delete(JUMP2);
        this.host.send({ kind: 'keeper2Jump', down: false });
      }
      this.keys.delete(key);
      return;
    }
    if (!isGameKey(e)) return;
    // Space on a focused button presses the button (dialogue advances that way and never
    // jumps). Otherwise Space jumps, or shakes what the Keeper holds (MOVE-22); X only shakes.
    if (key === ' ' && isControlTarget(e.target)) return;
    // MOVE-54: Enter or Numpad 0 is the second Keeper's jump (not on a focused button).
    if (key2Jump(e)) {
      if (!isControlTarget(e.target) && !e.repeat) {
        this.keys.add(JUMP2);
        this.host.send({ kind: 'keeper2Jump', down: true });
      }
      return;
    }
    this.keys.add(key);
    // R0113: F lobs a snowball (only does anything on the ridge's snow).
    if (key === 'f' && !e.repeat && !isControlTarget(e.target))
      this.host.send({ kind: 'snowball' });
    if (key === ' ' && !e.repeat) {
      this.host.send({ kind: 'jump', down: true });
      e.preventDefault();
    }
    if (key === 'x' && !e.repeat) this.host.send({ kind: 'shakeHeld' });
    if (!e.repeat) this.rollTap(key);
    if (key === 'u' && !e.repeat) this.host.send({ kind: 'keeper2Act', action: 'pet' });
    if (key === 'o' && !e.repeat) this.host.send({ kind: 'keeper2Act', action: 'feed' });
    if (key === 'p' && !e.repeat) this.host.send({ kind: 'keeper2Act', action: 'shake' });
  };

  private readonly onDown = (e: PointerEvent): void => {
    // There is only one mouse: a stale id from a release nobody heard is dropped here.
    if (e.pointerType === 'mouse') this.down.clear();
    this.down.add(e.pointerId);
    if (this.down.size > 1) {
      this.cancelDrag();
      this.stopHold();
      return;
    }
    if (!e.isPrimary) return;
    this.pointerId = e.pointerId;
    // The release comes back here even over the HUD or outside the window.
    try {
      this.surface.setPointerCapture?.(e.pointerId);
    } catch {
      // A pointer that is already gone cannot be captured; its release resets us anyway.
    }
    this.downAt = performance.now();
    this.downClient = { x: e.clientX, z: e.clientY };
    const hit = this.pickNear(e.clientX, e.clientY);
    this.pressed = hit && hit.kind !== 'ground' ? { kind: hit.kind, id: hit.id } : null;
    // HOT-3c: only open ground can become a hold-walk; never while placing or under Simple
    // touch (where a held press is still a tap, R0710).
    this.stopHold();
    this.groundDown =
      hit?.kind === 'ground' && !!hit.ground && !this.host.placing?.() && !simpleTouchOn();
    this.lastClient = { x: e.clientX, y: e.clientY };
    this.pressType = e.pointerType;
    this.samples = [];
    this.shake.reset(e.clientX);
    this.armLongPress(e);
  };

  /** TECH-30: a touch or pen held still on a Nubbin lifts it, as the Pick up button would. */
  private armLongPress(e: PointerEvent): void {
    window.clearTimeout(this.longTimer);
    this.maxMoved = 0;
    this.longLifted = false;
    const id = this.pressed?.kind === 'nubbin' ? this.pressed.id : null;
    const info = this.pressed && INSPECT_KINDS.has(this.pressed.kind) ? this.pressed : null;
    if ((!id && !info) || e.pointerType === 'mouse') return;
    // R0710: under Simple touch a held press is still a tap; nothing lifts on a hold.
    if (simpleTouchOn()) return;
    const pointerId = e.pointerId;
    const type = e.pointerType;
    const at = { x: e.clientX, y: e.clientY };
    this.longTimer = window.setTimeout(() => {
      const held = performance.now() - this.downAt;
      if (this.pointerId !== pointerId || this.dragging || this.down.size > 1) return;
      if (!isLongPress(type, this.maxMoved, held)) return;
      if (info) {
        // R0472: a long press on an item or a villager says what it is; the release is not a tap.
        this.longLifted = true;
        const detail: InspectDetail = { kind: info.kind, id: info.id, ...at };
        this.surface.dispatchEvent(new CustomEvent(INSPECT_EVENT, { bubbles: true, detail }));
        this.host.haptic?.('pet');
        return;
      }
      if (!id || !this.host.canGrab(id)) return;
      if (this.host.carrying?.() === id) return;
      this.longLifted = true;
      this.host.send({ kind: 'pickUp', nubbinId: id });
      this.host.haptic?.('pet');
    }, POINTER_INPUT.longPressMs);
  }

  private lastHoverMs = 0;
  private tapGlow = 0;

  /** With a mouse, the thing under the pointer gets a halo and a pointer cursor. */
  private readonly onHover = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse' || this.pointerId !== null) return;
    const now = performance.now();
    if (now - this.lastHoverMs < 50) return;
    this.lastHoverMs = now;
    const hit = this.pickNear(e.clientX, e.clientY);
    const placing = this.host.placing?.();
    if (placing?.mode === 'decor') this.host.placeHover?.(hit?.ground ?? null);
    const tappable =
      hit && hit.kind !== 'ground' && hit.kind !== 'tree' ? hit : hit?.kind === 'tree' ? hit : null;
    this.host.hover?.(tappable ? { kind: tappable.kind, id: tappable.id } : null);
    this.surface.style.cursor = placing
      ? 'crosshair'
      : tappable?.kind === 'nubbin' && this.host.canGrab(tappable.id)
        ? 'grab'
        : tappable
          ? 'pointer'
          : '';
  };

  /**
   * What is under a screen point, with some slack for Nubbins: when the exact point finds
   * only ground or scenery, a ring of nearby points is tried for a Nubbin, so a press just
   * beside a small wandering child still lifts it (review D, bug 9).
   */
  private pickNear(clientX: number, clientY: number): PickHit | null {
    const { picker, camera, pickSprite } = this.host;
    const hit = picker.pick(clientX, clientY, camera.camera, this.host.pickables(), pickSprite);
    if (hit && !LOOSE_KINDS.has(hit.kind)) return hit;
    // Decorating: a ground tap places a piece exactly where it lands.
    if (this.host.placing?.()) return hit;
    const rect = this.surface.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return hit;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    // R0073: at the survey zoom tokens are small, so the slack reaches 22 CSS px (a 44 px
    // hit area) and finds people as well as Nubbins.
    const survey = this.host.survey?.() ?? false;
    const r = survey
      ? Math.max(SURVEY_R11.pickRadiusCss, pickSlopPx(simpleTouchOn()))
      : pickSlopPx(simpleTouchOn());
    for (const [ox, oy] of SLOP_RING) {
      const s = pickSprite(ndcX + (ox * r * 2) / rect.width, ndcY - (oy * r * 2) / rect.height);
      if (s?.kind === 'nubbin') return { kind: 'nubbin', id: s.id, ground: hit?.ground ?? null };
      if (survey && s?.kind === 'npc')
        return { kind: 'npc', id: s.id, ground: hit?.ground ?? null };
    }
    return hit;
  }

  private readonly onMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId || this.down.size > 1) return;
    const dx = e.clientX - this.downClient.x;
    const dy = e.clientY - this.downClient.z;
    this.maxMoved = Math.max(this.maxMoved, Math.hypot(dx, dy));
    this.lastClient = { x: e.clientX, y: e.clientY };
    this.pollHold(performance.now());
    if (!this.dragging) {
      if (!this.pressed || this.pressed.kind !== 'nubbin' || this.longLifted) return;
      // R0710: Simple touch never drags (so never throws).
      if (simpleTouchOn()) return;
      if (!isDrag(e.pointerType, Math.hypot(dx, dy))) return;
      if (!this.host.canGrab(this.pressed.id)) return;
      this.dragging = this.pressed.id;
      this.host.send({ kind: 'grab', nubbinId: this.dragging });
      if (e.pointerType === 'mouse') this.surface.style.cursor = 'grabbing';
    }
    const ground = this.host.picker.groundPoint(e.clientX, e.clientY, this.host.camera.camera);
    if (!ground) return;
    const now = performance.now();
    this.samples.push({ pos: ground, t: now });
    while (this.samples.length > 8) this.samples.shift();
    this.host.send({ kind: 'drag', pos: ground });

    // Shake: rapid horizontal reversals (TECH-16).
    if (this.shake.feed(e.clientX, now)) this.host.send({ kind: 'shakeHeld' });
  };

  private readonly onUp = (e: PointerEvent): void => {
    this.down.delete(e.pointerId);
    if (e.pointerId !== this.pointerId) return;
    this.pointerId = null;
    const now = performance.now();
    if (this.dragging) {
      this.host.send({ kind: 'release', vel: this.releaseVelocity(now) });
      this.dragging = null;
      this.pressed = null;
      this.surface.style.cursor = '';
      return;
    }
    // HOT-3c: the end of a hold-walk stops the Keeper; it is not also a tap.
    if (this.stopHold()) {
      this.pressed = null;
      return;
    }
    window.clearTimeout(this.longTimer);
    if (this.longLifted) {
      // The long press already lifted it; letting go is not also a tap.
      this.longLifted = false;
      this.pressed = null;
      return;
    }
    const moved = Math.hypot(e.clientX - this.downClient.x, e.clientY - this.downClient.z);
    const held = now - this.downAt;
    const nonDraggableTarget =
      this.pressed !== null &&
      !(this.pressed.kind === 'nubbin' && this.host.canGrab(this.pressed.id));
    const gentleWobble =
      nonDraggableTarget &&
      moved <= dragThresholdPx(e.pointerType) * 1.5 &&
      held <= INPUT.tapMaxMs;
    if (
      isTap(e.pointerType, moved, held) ||
      gentleWobble ||
      (simpleTouchOn() && isSimpleTap(moved, held))
    )
      this.tap(e);
    this.pressed = null;
  };

  private tap(e: PointerEvent): void {
    const hit = this.pickNear(e.clientX, e.clientY);
    if (!hit) return;
    if (hit.kind !== 'ground') {
      // Feedback for the tap: sparkles where it landed and a short halo (touch has no hover).
      if (hit.ground) this.host.sparkle?.(hit.ground);
      this.host.hover?.({ kind: hit.kind, id: hit.id });
      const stamp = ++this.tapGlow;
      window.setTimeout(() => {
        if (this.tapGlow === stamp && e.pointerType !== 'mouse') this.host.hover?.(null);
      }, 700);
    }
    switch (hit.kind) {
      case 'nubbin':
        // TECH-30: a tap on the Nubbin the Keeper carries puts it down gently.
        if (this.host.carrying?.() === hit.id) {
          this.host.send({ kind: 'putDown' });
          return;
        }
        this.host.send({ kind: 'select', id: hit.id });
        this.host.onSelect(hit.id);
        // R0710: Simple touch, a tap shakes an egg or pets a Nubbin.
        if (simpleTouchOn()) this.host.send({ kind: 'tapCare', nubbinId: hit.id });
        return;
      case 'item':
        this.host.send({ kind: 'collect', itemId: hit.id });
        return;
      case 'tree':
        this.host.send({ kind: 'shakeTree', treeId: hit.id });
        return;
      case 'npc':
        this.host.send({ kind: 'talk', npcId: hit.id });
        return;
      case 'lantern':
        this.host.send({ kind: 'lightLantern', id: hit.id });
        return;
      case 'stairs':
        this.host.send({ kind: 'dungeonGo', to: hit.id === 'down' ? 'down' : 'up' });
        return;
      case 'chest':
        this.host.send({ kind: 'dungeonGo', to: 'chest' });
        return;
      case 'stray':
        this.host.send({ kind: 'feedStray', id: hit.id });
        return;
      case 'loot':
        if (hit.ground)
          this.host.send({
            kind: 'moveKeeperTo',
            pos: this.host.dungeonSnap?.(hit.ground) ?? hit.ground,
          });
        return;
      case 'memorial':
        this.host.onSelect(`memorial:${hit.id}`);
        return;
      case 'building':
        this.host.onSelect(`building:${hit.id}`);
        return;
      case 'plant':
        this.host.onSelect(`plant:${hit.id}`);
        return;
      case 'wild':
        this.host.send({ kind: 'feedWild', id: hit.id });
        return;
      case 'decor':
        this.host.onSelect(`decor:${hit.id}`);
        return;
      case 'storyProp':
        this.host.send({ kind: 'storyProp', prop: hit.id });
        return;
      case 'ground': {
        // Decorating: a ground tap places the chosen piece instead of walking.
        const placing = this.host.placing?.();
        if (placing && hit.ground) {
          const pos = hit.ground;
          if (placing.mode === 'decor')
            this.host.send({
              kind: 'placeDecor',
              decor: placing.kind,
              pos,
              ...(placing.yaw ? { yaw: placing.yaw } : {}),
            });
          else if (placing.mode === 'tile')
            this.host.send({ kind: 'paintTile', pos, tile: placing.tile });
          else if (placing.mode === 'plant') {
            this.host.send({
              kind: 'plant',
              plantKind: placing.plantKind,
              flavor: placing.flavor,
              pos,
            });
          } else this.host.send({ kind: 'placeToy', toy: placing.toy, pos });
          return;
        }
        // Gathering: rocks give stone, the stream bank gives reeds.
        if (hit.id === 'rock') {
          this.host.send({ kind: 'gather', what: 'stone' });
          return;
        }
        if (hit.id === 'stream') {
          this.host.send({ kind: 'gather', what: 'reeds' });
          return;
        }
        if (hit.ground)
          this.host.send({
            kind: 'moveKeeperTo',
            pos: this.host.dungeonSnap?.(hit.ground) ?? hit.ground,
          });
        this.host.send({ kind: 'select', id: null });
        this.host.onSelect(null);
        return;
      }
    }
  }

  private releaseVelocity(now: number): Vec2 {
    const recent = this.samples.filter((s) => now - s.t <= THROW.placeStillMs);
    const first = recent[0];
    const last = recent[recent.length - 1];
    if (!first || !last || last.t === first.t) return { x: 0, z: 0 };
    const dt = (last.t - first.t) / 1000;
    const vx = (last.pos.x - first.pos.x) / dt;
    const vz = (last.pos.z - first.pos.z) / dt;
    const speed = Math.hypot(vx, vz);
    if (speed <= THROW.maxSpeed) return { x: vx, z: vz };
    const k = THROW.maxSpeed / speed;
    return { x: vx * k, z: vz * k };
  }

  private cancelDrag(): void {
    window.clearTimeout(this.longTimer);
    if (!this.dragging) return;
    this.host.send({ kind: 'release', vel: { x: 0, z: 0 } });
    this.dragging = null;
    this.pressed = null;
    this.surface.style.cursor = '';
  }
}
