import { memorialSpot } from '../render/memorial-spot';
import { rockTilt } from '../sim/toy-pair';
import { ridePose } from '../render/ride-pose';
import { rideScale } from './ride-scale';
import { photoWave, type PhotoSubject } from './photo-cam';
import * as THREE from 'three';
import { JUMP, KEEPER_ACCEL } from '../config/tuning-sim';
import { KEEPER_JUMP_FX, KEEPER_SLOPE, POND_DIP, ROLL } from '../config/tuning-move';
import { hillHeight } from '../sim/terrain';
import { rustleWild } from './wild';
import { TapMarks3D } from './tap-marks';
import { HeldRing3D } from './held-ring-3d';
import { FirstRing3D } from './first-ring-3d';
import { Footfall } from '../render/footfall';
import type { EmoteShape } from '../render/sprites/emote';
import type { SceneStager } from '../render/scene-stage';
import { frameKey } from '../render/sprites/animations';
import { emoteFor } from '../render/world-view';
import { chaseLook } from '../render/ambient-look';
import { Ambient3D } from './ambient-3d';
import { emoteFocused, emoteScale } from '../render/emote-size';
import { UI } from '../config/tuning';
import type { PoseName, Rigged } from './art/species';
import type { Floor } from '../sim/dungeon';
import { gaitOf } from '../sim/soul-gait';
import { Glances } from '../render/glances';
import type { Interaction, Location, Nubbin, Vec2, World } from '../sim/types';
import { keeperLook, openingLooks, takePool, type Look } from './creature-pool';
import { keeperLoadoutFromGear, nubbinLoadoutFromGear } from './armor-slots';
import { LookCache } from './look-cache';
import { Crowd, crowdFor, type CrowdOptions, type Figure } from './crowd';
import { vectorEmotes } from './emote-vector';
import { EmoteSprings } from '../render/emote-spring';
import { EMOTE_SPRING, SWIM_STYLE } from '../config/tuning-look';
import { swimStyle } from '../render/swim-style';
import { cocoonPulse } from '../render/sprites/cocoon';
import { graceVeil } from '../render/grace-veil';
import {
  landBeatFor,
  PET_BEAT_BURST,
  PetBeats,
  petBeatFor,
  type PetBeatPose,
} from '../render/pet-reactions';
import { QuadCloud } from './quad-particles';
import { gaitTime } from './gait';
import { standAt } from './hollow-dress-path';
import { WATER_LEVEL, groveHeight } from './terrain';
import { FERN_STONE, GRACE, GROVE3D, LIFECYCLE, READ3D, SIM, THROW } from '../config/tuning';
import { EYE_TRACK, HELD_REACT, SHADOW_LOOK } from '../config/tuning';
import { BondGlow } from './bond-glow';
import {
  heldEmote,
  heldMood,
  heldStyle,
  isHeld,
  type HeldMood,
  type HeldStyle,
} from '../render/held-mood';
import { crackLevel, eggWobble, updateCracks } from './egg-crack';
import { updateEggFoot } from './egg-foot';
import { eggAntics } from '../render/egg-antics';
import { gagAt, travelGagAt } from '../render/gag-play';
import { SPLAT, splatAmount } from '../render/splat'; /* Lane E r10, R0299 */
import { cocoonShake, revealTurn } from '../render/evolve-reveal';
import { rarityOf } from '../render/rarity';
import { shroomHopY } from '../sim/behavior';
import { flightY } from '../sim/flight';
import { signatureAt } from '../render/signature';
import type { SignatureFx } from './signature-fx';
import type { CryTears } from './cry-tears';
import { bandedEmote, emoteBand } from '../render/emote-band';
import { idleActAt, noteActDoodle } from '../render/idle-acts';
import { PERFORM } from '../config/tuning';
import { noteJumpToyWorld } from './jump-toys';
import { HopCourse3D } from './hop-course-3d';
import { FernCairn3D } from './fern-cairn-3d';
import { isMerged } from '../sim/partners';
import { MergedGlow } from './glow';
import { memorialFlower, updateMemorials } from './memorial';
import { Dresser } from './dress';
import { ItemKit, placeStand, shellKey } from './item-kit';
import { moodOf } from '../sim/needs';
import { KEEPER_HAND_FROM_ELBOW } from './art/keeper-spec';
import { stagedSeat } from './npc-accessories';
import { keeperFlight } from '../sim/flight-zones';
import { poseRig } from './stage-pose3d';
import {
  keeperDip,
  keeperFooting,
  keeperGliding,
  keeperMantle,
  keeperRoll,
  keeperRunningNow,
} from '../sim/keeper';
import { RUN_ARMS } from '../config/tuning-more/move-keeper-ui';
import { GlideWings } from './glide-wings';
import { WadeRipple } from './wade-ripple';
import { sitWithBeat, towardKeeper } from '../render/sit-with';
import { quipBeat } from '../render/evolve-quip';
import { keeperIdlePose } from '../sim/keeper-idle';
import { runFloor } from '../sim/dungeon';
import { nubbinsHere } from '../sim/nubbin-home';
import { regionShown } from '../sim/region-gardens';
import { noteDue, performLook } from '../render/perform-look';
import { poseOfState, visualStateFor } from '../render-common/visual-state';
import { HidePeek, isPeeking } from '../render-common/hide-peek';
import { Perform3D } from './perform-3d';
import { chatClip, chatHop } from '../render/chat-look';
import { emoteMotion } from '../render/emote-mood';

/**
 * Everything that moves in the 3D Grove: the Nubbins and the Keeper as pooled rigs,
 * eggs and cocoons as simple shells, items as small props, the emote ball over each
 * head, the highlight ring under the thing under the pointer, and tap sparkles.
 * Positions are interpolated between sim steps, as the pixel view does.
 */
interface Snapshot {
  pos: Vec2;
  y: number;
}

interface Actor {
  key: string;
  rig: Rigged | null;
  /** The egg or cocoon shell shown instead of a rig for those stages. */
  shell: THREE.Mesh | null;
  /** The last day: the faint cocoon round a Nubbin in its window (render/grace-veil.ts). */
  veil?: THREE.Mesh | null;
  /** The look still being sculpted, and the soft stand-in shown until it is ready. */
  look: Look | null;
  stand: THREE.Mesh | null;
  /** While thrown: when the flight began and how long it should last, for the tumble. */
  flight: { startMs: number; totalMs: number } | null;
  /** The ring spreading on the water around a swimmer. */
  ripple: THREE.Mesh | null;
  /** R0355: the sit-with lean (0..1) and its Zs or snore bubble, this frame. */
  swLean?: number;
  /** R0354: the after-card turn this frame (radians). */
  quipTurn?: number;
  swEmote?: EmoteShape | null;
  /** LOOK-62: the landing turn laid on the rig's yaw this frame, taken off the next. */
  revealYaw?: number;
  /** FUN-04: the emote of the gag playing this frame, or null. */
  gagEmote?: EmoteShape | null;
  /** FUN-09: the pet-action beat playing this frame, or null. */
  beat: PetBeatPose | null;
  /** The scale a squash or pop was laid over this frame, put back before the next. */
  squash: { o: THREE.Object3D; base: THREE.Vector3 } | null;
  prev: Snapshot;
  pose: PoseName;
  emote: THREE.Sprite;
  /** The emote frame showing (Shadow sheet prefix, shape, flip frame), or '' for none. */
  emoteKey: string;
  /** Round 5: the look-cache stamp and rig the Dresser last dressed for. */
  dressStamp?: number;
  dressRig?: Rigged | null;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * How far a body in the pond sinks, as a fraction of its scale (the sculpt is about 3
 * units tall): a swimmer to the shoulders, a wader (no stroke yet) only to the belly.
 */
const GROVE3D_WADE = 0.6;

/**
 * Sim behaviour and handling, mapped to the species format's poses, by the pixel view's
 * rule (`clipFor`): crying and a low or hungry mood at rest are sad, the reactions get
 * their own body, a thrown body tumbles, a flyer flaps as it moves and a swimmer strokes
 * (any other Nubbin in the pond wades, which is the walk).
 */
export function poseFor(n: Nubbin, moving: boolean, petted: boolean): PoseName {
  // R0455 (TECH-13, r12-d3): through the state both renderers share (render-common).
  return poseOfState(visualStateFor(n, moving, petted));
}

interface KeeperSlot {
  key: string;
  look: Look;
  rig: Rigged | null;
  stand: THREE.Mesh | null;
}

/** The tap sparkles' colour. */
const SPARK = new THREE.Color('#fff2a8');
/** LOOK-50: the pose for each way of being held. */
const HELD_POSE3D: Record<HeldMood, PoseName> = { hug: 'love', dangle: 'idle', flail: 'surprised' };

/**
 * LOOK-50: the dangle swings the legs (±15°) and the flail beats arms and legs fast, laid on
 * after the pose (which sets those bones afresh every frame, so nothing builds up).
 */
function heldSwing(rig: Rigged, mood: HeldMood, t: number): void {
  if (mood === 'hug') return;
  const b = rig.bones;
  const flail = mood === 'flail';
  const w = t * Math.PI * 2 * (flail ? HELD_REACT.flailHz : HELD_REACT.dangleHz);
  const leg = flail ? 0.5 : HELD_REACT.dangleSwing;
  if (b.legL) b.legL.rotation.x += Math.sin(w) * leg;
  if (b.legR) b.legR.rotation.x -= Math.sin(w) * leg;
  if (flail) {
    if (b.armL) b.armL.rotation.z += 0.4 + Math.sin(w + 1) * 0.6;
    if (b.armR) b.armR.rotation.z -= 0.4 + Math.sin(w + 2) * 0.6;
  }
}

/**
 * R0551 (lane A r9): a hug's personality, after the pose: a cheerful one kicks its legs, a
 * shy one holds its arms stiff at its sides, a lazy one hangs limp, arms and legs down.
 */
function heldStyleSwing(rig: Rigged, style: HeldStyle, t: number, calm: boolean): void {
  const b = rig.bones;
  if (style === 'kick') {
    const k = calm ? 0 : Math.sin(t * Math.PI * 2 * HELD_REACT.dangleHz * 1.5) * 0.35;
    if (b.legL) b.legL.rotation.x += k;
    if (b.legR) b.legR.rotation.x -= k;
  } else if (style === 'stiff') {
    if (b.armL) b.armL.rotation.z -= 0.5;
    if (b.armR) b.armR.rotation.z += 0.5;
  } else {
    if (b.armL) b.armL.rotation.z -= 0.9;
    if (b.armR) b.armR.rotation.z += 0.9;
    if (b.head) b.head.rotation.x += 0.35;
  }
}

/** LOOK-64: a wary Shadow Nubbin's head low and arms tucked, over the idle or walk pose. */
function waryPosture(rig: Rigged): void {
  const b = rig.bones;
  if (b.head) b.head.rotation.x += SHADOW_LOOK.headDrop;
  if (b.armL) b.armL.rotation.z -= SHADOW_LOOK.armsIn;
  if (b.armR) b.armR.rotation.z += SHADOW_LOOK.armsIn;
}

/** LOOK-52: the poses whose eyes follow the Keeper (not asleep, dizzy, crying or swimming). */
const GLANCE_POSES: ReadonlySet<PoseName> = new Set<PoseName>(['idle', 'walk', 'happy', 'eat']);

export class Actors {
  readonly group = new THREE.Group();
  readonly pool = takePool();
  private readonly nubbins = new Map<string, Actor>();
  private readonly items = new Map<
    string,
    { mesh: THREE.Object3D; lift: number; prev: Snapshot }
  >();
  private readonly memorials = new Map<string, THREE.Group>();
  private keeper: KeeperSlot | null = null;
  /** The crowd's figure list, refilled every frame. */
  private readonly figures: Figure[] = [];
  /** The co-op partner's Keeper, while co-op is on, and where it was at the last step. */
  private keeper2: KeeperSlot | null = null;
  private keeper2Prev: Vec2 | null = null;
  /** Eggs, cocoons, items and stand-ins, with their geometry and materials shared. */
  readonly kit = new ItemKit();
  /** Hats, scarves and glasses on the Chao line's rigs. */
  private readonly dresser = new Dresser();
  /** Round 5: each Nubbin's look, worked out once per change of the world (`look-cache.ts`). */
  readonly looks = new LookCache();
  /** The world of the last frame, so the loading bar can count every Nubbin to be drawn. */
  private world: World | null = null;
  private keeperPrev: Vec2 = { x: 0, z: 0 };
  private keeperPrevY = 0;
  /**
   * The Keeper's height off what it stands over this frame (a jump, MOVE-10), and that
   * surface's height, so each foot can still follow the ground under it.
   */
  private keeperLift = 0;
  private keeperFeet = 0;
  /**
   * The share of the Keeper's own fine step drawn this frame (MOVE-15), set by game.ts;
   * null draws the Keeper on the sim step's alpha like everyone else.
   */
  keeperAlpha: number | null = null;
  private keeperMoving = false;
  /** MOVE-21: when the Keeper last landed, and its body's scale before this frame's squash. */
  private keeperLandAt = -Infinity;
  private keeperLandDur: number = JUMP.landSquashMs * 2;
  private keeperSquash: { o: THREE.Object3D; base: THREE.Vector3 } | null = null;
  private readonly emoteMats = new Map<string, THREE.SpriteMaterial>();
  /** LOOK-16: each Nubbin's emote ball on its spring. */
  private readonly emoteSprings = new EmoteSprings();
  /** FUN-09: each Nubbin's pet-action beat. */
  private readonly petBeats = new PetBeats();
  // R0321: where a hider is drawn, behind its cover from the camera.
  private readonly hidePeek = new HidePeek();
  /** R0580 (lane A r11): glances at what happens nearby, and a look point per Nubbin. */
  private readonly glances = new Glances();
  private readonly glanceAts = new Map<string, THREE.Vector3>();
  /** Reaction bubbles (heart, !, ?, spiral) by Nubbin id, shown over the ball until expiry. */
  private readonly bubbles = new Map<string, { shape: EmoteShape; untilMs: number }>();
  /** A short squash (landing) or pop (hatch, evolve, rebirth) by Nubbin id. */
  private readonly pops = new Map<string, { kind: 'squash' | 'pop' | 'splat'; startMs: number }>();
  private readonly highlight: THREE.Mesh;
  /** The last-day veil's material, made on first use and shared (one flicker for all). */
  private veilMat: THREE.MeshBasicMaterial | null = null;
  /** MOVE-27: the glide's leaf wings. */
  private readonly wings: GlideWings;
  private readonly wadeRipple: WadeRipple;
  /** MOVE-44: the tap walk's footprint dots and target ring. */
  private readonly tapMarks: TapMarks3D;
  /** TECH-02: the ring under a held Nubbin and the ease down after a place. */
  private readonly heldRing: HeldRing3D;
  private readonly firstRing: FirstRing3D;
  /** MOVE-46: footstep sounds by surface (3D draws no prints). */
  private readonly footfall = new Footfall();
  private readonly glow: MergedGlow;
  /** LOOK-64: the bonded Shadow Nubbins' warm rims. */
  private readonly bondGlow: BondGlow;
  /** LOOK-58: the legendary ones' gold halos. */
  private readonly rarityGlow: BondGlow;
  private highlightId: string | null = null;
  /** For a highlighted thing that is not a Nubbin or an item: where it is now, and how wide. */
  private highlightSpot: (() => { x: number; z: number; r: number } | null) | null = null;
  private readonly sparks: Array<{ p: THREE.Vector3; v: THREE.Vector3; born: number }> = [];
  private readonly sparkCloud: QuadCloud;
  private readonly tmp = new THREE.Vector3();
  private readonly tmp2 = new THREE.Vector3();
  private readonly tmp3 = new THREE.Vector3();
  private readonly tmpQ = new THREE.Quaternion();
  /** Where the scene is and the Hollow floor, if any: the crowd depends on both. */
  location: Location = 'grove';
  floor: Floor | null = null;
  private readonly crowd: Crowd;
  /** Story holds and the lantern posts, set by the scene (see staging.ts, crowd.ts). */
  crowdOptions: CrowdOptions = {};
  /**
   * Ground height for feet: the terrain in the Grove (set by the scene), flat elsewhere, and
   * underground the Hollow floor's terraces, basin and crossings (`standAt`, item 19), so
   * the Keeper, the party, strays and wild creatures stand on the floor the rock is built on.
   */
  get ground(): (x: number, z: number) => number {
    const f = this.floor;
    if (this.location !== 'dungeon' || !f) return this.baseGround;
    if (this.caveFloor !== f) {
      this.caveFloor = f;
      this.caveGround = (x, z) => standAt(f, x, z);
    }
    return this.caveGround;
  }
  set ground(fn: (x: number, z: number) => number) {
    this.baseGround = fn;
  }
  private baseGround: (x: number, z: number) => number = () => 0;
  private caveFloor: Floor | null = null;
  private caveGround: (x: number, z: number) => number = () => 0;

  /** MOVE-63: the hop course's flags and ghost. */
  private readonly hopCourse: HopCourse3D;
  /** R0313: Fern's cairn by the signpost. */
  private readonly fernCairn: FernCairn3D;

  /** R0525 (lane A r10): performance props, rising notes and crayon doodles. */
  private readonly perform3d: Perform3D;
  private readonly ambient3d: Ambient3D;
  private readonly performRight = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    this.group.name = 'actors';
    this.perform3d = new Perform3D(
      this.group,
      () => this.emoteMats.get(frameKey('note', 'front', 0)),
      (x, z) => this.ground(x, z),
    );
    this.ambient3d = new Ambient3D(this.group, (x, z) => this.ground(x, z));
    this.crowd = new Crowd(
      this.group,
      this.pool,
      (look) => this.standIn(look),
      () => this.emoteMats.get(frameKey('question', 'front', 0)),
    );
    // The emote ball frames: the plain set and the Shadow's plum one, one sprite material
    // per frame.
    for (const shadow of [false, true]) this.addEmoteSheet(shadow);
    this.tapMarks = new TapMarks3D(this.group, () =>
      this.emoteMats.get(frameKey('question', 'front', 0)),
    );
    this.heldRing = new HeldRing3D(this.group);
    this.firstRing = new FirstRing3D(this.group);
    this.hopCourse = new HopCourse3D(this.group);
    this.fernCairn = new FernCairn3D(this.group);
    this.highlight = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.72, 32),
      new THREE.MeshBasicMaterial({
        color: '#ffe680',
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.glow = new MergedGlow(this.group);
    this.bondGlow = new BondGlow(this.group);
    this.rarityGlow = new BondGlow(this.group);
    this.highlight.rotation.x = -Math.PI / 2;
    this.highlight.visible = false;
    this.group.add(this.highlight);
    this.sparkCloud = new QuadCloud(this.group, 96);
    this.wings = new GlideWings(this.group);
    this.wadeRipple = new WadeRipple(this.group);
  }

  /** Build the Keeper and the child first, so the opening seconds do not stall. */
  warm(world: World): void {
    this.warmed = true;
    this.world = world;
    this.pool.warm(openingLooks(world));
  }

  private warmed = false;

  /**
   * The opening build, for the loading bar: surfaces back (most of the wait) and figures
   * rigged. Done once the Keeper (both in co-op) and every Nubbin the world will draw here
   * stand as themselves, no stand-ins left. Nubbins are counted from the world, not from the
   * actors already made, so a frame that has not reached them yet (or one that just swapped
   * a look) does not count as finished. HOT-3: the crowd is not waited for; it stands in
   * and builds a rig a frame once the veil lifts (`Crowd.update` holds off while the pool
   * is in its loading burst).
   */
  loadState(): { progress: number; done: boolean } {
    const world = this.world;
    if (!this.warmed || !this.keeper || !world) return { progress: 0, done: false };
    const figures = [!!this.keeper.rig];
    if (world.coop.active && world.keeper2) figures.push(!!this.keeper2?.rig);
    for (const n of this.shownNubbins(world)) {
      const a = this.nubbins.get(n.id);
      figures.push(!!a && a.key === this.wantKey(n) && !!(a.rig || a.shell));
    }
    const rigged = figures.filter(Boolean).length;
    if (rigged === figures.length && this.pool.burst) this.pool.loaded();
    return {
      progress: this.pool.warmProgress * 0.85 + (rigged / figures.length) * 0.15,
      done: rigged === figures.length,
    };
  }

  snapshot(world: World): void {
    // The sim is about to step or apply commands: every cached look is stale.
    this.looks.invalidate();
    for (const n of world.nubbins) {
      const a = this.nubbins.get(n.id);
      if (a) {
        a.prev.pos.x = n.pos.x;
        a.prev.pos.z = n.pos.z;
        a.prev.y = n.y;
      }
    }
    for (const i of world.items) {
      const v = this.items.get(i.id);
      if (v) {
        v.prev.pos.x = i.pos.x;
        v.prev.pos.z = i.pos.z;
        v.prev.y = i.y;
      }
    }
    this.snapshotKeeper(world);
    const k2 = world.coop.active ? world.keeper2 : null;
    this.keeper2Prev = k2 ? { x: k2.pos.x, z: k2.pos.z } : null;
  }

  /** A story scene's drawn spot for the Keeper (render/scene-stage.ts), or null. */
  keeperHold: Vec2 | null = null;
  /** A story scene's drawn spots for cast Nubbins, by id, or null. */
  nubbinHolds: ReadonlyMap<string, Vec2> | null = null;
  /** R0412: photo mode's subjects (spot, facing, pose, face, gaze), or null (`photo-cam.ts`). */
  photo: ReadonlyMap<string, PhotoSubject> | null = null;
  /** K5, K40: the story stager, for walk-ons' facing and pose and the partner's reactions. */
  stager: SceneStager | null = null;
  /** A story scene's drawn facing for the held Keeper (H7), or null for the sim's. */
  keeperFace: number | null = null;
  /** The Keeper's drawn heading, turned toward the sim's at `facingTurnDegPerS`. */
  private keeperTurn: number | null = null;

  /** Call right before each of the Keeper's own fine steps (MOVE-15). */
  snapshotKeeper(world: World): void {
    this.keeperPrev.x = world.keeper.pos.x;
    this.keeperPrev.z = world.keeper.pos.z;
    this.keeperPrevY = world.keeper.y;
  }

  keeperDrawPos(world: World, alpha: number): Vec2 {
    if (this.keeperHold) return { x: this.keeperHold.x, z: this.keeperHold.z };
    const a = this.keeperAlpha ?? alpha;
    return {
      x: lerp(this.keeperPrev.x, world.keeper.pos.x, a),
      z: lerp(this.keeperPrev.z, world.keeper.pos.z, a),
    };
  }

  /**
   * Ring the thing under the pointer, as the pixel view haloes every pick: Nubbins and
   * items here, memorials and the crowd here too, anything else through `spot` (the
   * scene's finder for props, plants, stairs, chests and loot).
   */
  setHighlight(
    hit: { kind: string; id: string } | null,
    spot: (() => { x: number; z: number; r: number } | null) | null = null,
  ): void {
    this.highlightId = hit && (hit.kind === 'nubbin' || hit.kind === 'item') ? hit.id : null;
    const id = hit?.id ?? '';
    const memorial = hit?.kind === 'memorial' ? this.memorials.get(id) : undefined;
    this.highlightSpot = this.highlightId
      ? null
      : memorial
        ? () => ({ x: memorial.position.x, z: memorial.position.z, r: 0.35 })
        : hit && ['npc', 'wild', 'stray'].includes(hit.kind)
          ? () => this.crowd.spot(id)
          : hit?.kind === 'building' && id === 'host'
            ? () => this.crowd.spot(id)
            : spot;
  }

  /** R0585: ambient sprites and puddles the last frame drew (debug panel). */
  get ambientDrawn(): number {
    return this.ambient3d.drawn;
  }

  /** Reduced motion: the tap sparkle is three glints that hold still (the scene sets it). */
  calm = false;
  /** R0585: set by the frame governor; hides the ambient critters first. */
  shedAmbient = false;
  /**
   * Round 3: the frame governor's CPU step 5 sets this; a Nubbin whose rig it calls light
   * (drawn as a stand-in or an impostor) is updated every other frame, half of them each frame.
   */
  thin: ((root: THREE.Object3D) => boolean) | null = null;
  private thinTick = 0;
  /** Lane E r9, R0410 (LOOK-44): the signature beats' particles (set by the scene). */
  sigFx: SignatureFx | null = null;
  /** LOOK-21 (lane E r10): the crying Nubbins' tear streams, set by the scene. */
  cryFx: CryTears | null = null;
  /** R0549: draw emote balls big this frame (far zoom or Big mood bubbles). */
  emoteBig = false;

  sparkle(x: number, z: number, y: number, nowMs: number): void {
    const n = this.calm ? 3 : 8;
    for (let i = 0; i < n && this.sparks.length < 96; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = this.calm ? 0.18 : 0;
      const k = this.calm ? 0 : 1;
      this.sparks.push({
        p: new THREE.Vector3(x + Math.cos(a) * r, this.ground(x, z) + y, z + Math.sin(a) * r),
        v: new THREE.Vector3(
          Math.cos(a) * 0.9 * k,
          (1.4 + (i % 3) * 0.3) * k,
          Math.sin(a) * 0.9 * k,
        ),
        born: nowMs,
      });
    }
  }

  /** What a ray passes through first: a Nubbin, an item, a memorial or the crowd. */
  pick(ray: THREE.Ray): {
    kind: 'nubbin' | 'item' | 'memorial' | 'npc' | 'wild' | 'stray' | 'building' | 'storyProp';
    id: string;
    d: number;
  } | null {
    const sphere = new THREE.Sphere();
    type Hit = {
      kind: 'nubbin' | 'item' | 'memorial' | 'npc' | 'wild' | 'stray' | 'building' | 'storyProp';
      id: string;
      d: number;
    };
    let best: Hit | null = null;
    const test = (kind: Hit['kind'], id: string, o: THREE.Object3D, r: number, lift: number) => {
      sphere.center.copy(o.position);
      sphere.center.y += lift;
      sphere.radius = r;
      if (!ray.intersectSphere(sphere, this.tmp)) return;
      const d = this.tmp.distanceTo(ray.origin);
      if (!best || d < best.d) best = { kind, id, d };
    };
    for (const [id, a] of this.nubbins) {
      const o = a.rig?.group ?? a.shell ?? a.stand;
      if (!o) continue;
      const r = a.rig
        ? Math.max(
            0.55,
            ((a.rig.group.userData.footprint as number) ?? 0.4) * a.rig.group.scale.x * 1.4,
          )
        : 0.5;
      test('nubbin', id, o, r, a.rig ? 0.6 : 0.4);
    }
    for (const [id, i] of this.items) test('item', id, i.mesh, 0.4, 0.1);
    for (const [id, m] of this.memorials)
      test('memorial', id, m, 0.45, READ3D.memorial.height * 0.75);
    const fd = this.fernCairn.pick(ray, this.tmp);
    const fb = best as Hit | null;
    if (fd !== null && (!fb || fd < fb.d)) best = { kind: 'storyProp', id: FERN_STONE.id, d: fd };
    const c = this.crowd.pick(ray);
    const b = best as Hit | null;
    if (c && c.kind !== 'ambient' && (!b || c.d < b.d)) return { kind: c.kind, id: c.id, d: c.d };
    return b;
  }

  private addEmoteSheet(shadow: boolean): void {
    // Vector frames (art pass 2), keyed as the pixel sheet's frames are.
    for (const [key, tex] of vectorEmotes(shadow)) {
      const [shape, f] = key.split(':') as [EmoteShape, string];
      // Alpha-tested, so only the ball itself writes depth: the clear rest of the quad must
      // not hide additive layers drawn after it (the lamp's disc, glows, fog) in a dark square.
      const mat = new THREE.SpriteMaterial({
        map: tex,
        depthTest: true,
        fog: false,
        alphaTest: 0.5,
      });
      this.emoteMats.set(`${shadow ? 'shadow:' : ''}${frameKey(shape, 'front', Number(f))}`, mat);
    }
  }

  /** R0580 (lane A r11): the point a Nubbin glances at (eyes and head), or null. */
  private glanceOf(n: Nubbin, world: World, nowMs: number): THREE.Vector3 | null {
    const p = this.glances.at(n, world, nowMs);
    if (!p) return null;
    let v = this.glanceAts.get(n.id);
    if (!v) this.glanceAts.set(n.id, (v = new THREE.Vector3()));
    return v.set(p.x, this.ground(p.x, p.z) + 0.5, p.z);
  }

  /** FUN-09: a pet action landed; its beat plays from the Nubbin's next frame. */
  petBeat(id: string, action: Interaction, ok: boolean, nowMs: number): void {
    this.petBeats.queue(id, action, ok, nowMs);
  }

  /** R0536: a favourite or disliked fruit was eaten; its beat plays from the next frame. */
  tasteBeat(id: string, taste: 'yum' | 'bleh', nowMs: number): void {
    this.petBeats.queueKind(id, taste, nowMs);
  }

  /** R0551: a pet or a throw's landing, played by personality. */
  handledBeat(id: string, what: 'petted' | 'landed', nowMs: number): void {
    this.petBeats.queueKind(id, what === 'petted' ? petBeatFor : landBeatFor, nowMs);
  }

  /** Lane A r8: the scene's particle hook for the idle looks' bursts (puddles, fireflies). */
  beatBurst: ((kind: 'heart' | 'dust' | 'sparkle' | 'note', x: number, z: number) => void) | null =
    null;

  /** A reaction bubble over a Nubbin until `untilMs` (the pixel view's rule and timing). */
  react(id: string, shape: EmoteShape, untilMs: number): void {
    this.bubbles.set(id, { shape, untilMs });
  }

  private ensureNubbin(n: Nubbin): Actor {
    const want = this.wantKey(n);
    let a = this.nubbins.get(n.id);
    if (a && a.key !== want) {
      this.drop(n.id);
      a = undefined;
    }
    if (a) return a;
    const emote = new THREE.Sprite(this.emoteMats.get(frameKey('ball', 'front', 0)));
    emote.scale.setScalar(0.5);
    emote.visible = false;
    this.group.add(emote);
    const actor: Actor = {
      key: want,
      rig: null,
      shell: null,
      look: null,
      stand: null,
      flight: null,
      ripple: null,
      squash: null,
      beat: null,
      prev: { pos: { x: n.pos.x, z: n.pos.z }, y: n.y },
      pose: 'idle',
      emote,
      emoteKey: '',
    };
    if (n.stage === 'egg' || n.stage === 'cocoon') {
      actor.shell = this.kit.shell(n);
      this.group.add(actor.shell);
    } else {
      actor.look = this.looks.look(n);
      this.tryRig(actor);
    }
    this.nubbins.set(n.id, actor);
    return actor;
  }

  /** What a Nubbin is drawn as: its shell (by family, colour and cocoon kind) or its look. */
  private wantKey(n: Nubbin): string {
    return n.stage === 'egg' || n.stage === 'cocoon' ? shellKey(n) : this.looks.look(n).key;
  }

  /** A stand-in sized to a look: a low, warm shimmer on the grass (see `ItemKit.stand`). */
  standIn(look: Look): THREE.Mesh {
    const m = this.kit.stand(look.height);
    this.group.add(m);
    return m;
  }

  /** Swap a Nubbin's stand-in for its rig once the pool can build it. */
  private tryRig(a: Actor): void {
    if (a.rig || !a.look) return;
    const rig = this.pool.acquire(a.look);
    if (!rig) {
      a.stand ??= this.standIn(a.look);
      return;
    }
    a.rig = rig;
    a.look = null;
    a.stand?.removeFromParent();
    a.stand = null;
    a.pose = 'idle';
    rig.ground = this.ground;
    rig.setPose('idle');
    this.group.add(rig.group);
  }

  /**
   * A thrown Nubbin rolls once about its side axis over the flight, so it is upright
   * again as it lands. The flight time comes from the sim's launch speed and height; the
   * rig re-poses the body every frame, so the roll is laid on after `animate`.
   */
  private tumble(a: Actor, n: Nubbin, o: THREE.Object3D, nowMs: number): void {
    if (n.behavior.state !== 'thrown') {
      a.flight = null;
      return;
    }
    if (!a.flight) {
      const g = THROW.gravity;
      const vy = n.vel.y;
      const totalS = (vy + Math.sqrt(vy * vy + 2 * g * Math.max(0, n.y))) / g;
      a.flight = { startMs: nowMs, totalMs: Math.max(200, totalS * 1000) };
    }
    const k = Math.min(1, (nowMs - a.flight.startMs) / a.flight.totalMs);
    o.rotateX(k * Math.PI * 2);
  }

  // One ring and one material for every swimmer: the swell runs on the shared clock, so
  // every ripple fades in step and the opacity can be set once.
  private readonly rippleGeo = new THREE.RingGeometry(0.42, 0.5, 32);
  private readonly rippleMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    depthWrite: false,
  });

  /** A ring that swells and fades on the water around a swimmer. */
  private ripple(a: Actor, on: boolean, x: number, z: number, t: number): void {
    if (!on) {
      if (a.ripple) a.ripple.visible = false;
      return;
    }
    if (!a.ripple) {
      a.ripple = new THREE.Mesh(this.rippleGeo, this.rippleMat);
      a.ripple.rotation.x = -Math.PI / 2;
      this.group.add(a.ripple);
    }
    const k = (t * 0.8) % 1;
    a.ripple.visible = true;
    a.ripple.position.set(x, WATER_LEVEL + 0.02, z);
    a.ripple.scale.setScalar(0.8 + k * 1.2);
    this.rippleMat.opacity = 0.5 * (1 - k);
  }

  /** The floor under the Keeper's feet (a bench top, the deck), drawn this frame. */
  keeperFeetY(): number {
    return this.keeperFeet;
  }

  /** MOVE-21: the Keeper touched down (its body squashes for a beat). */
  keeperLanded(nowMs: number, fall = 0): void {
    this.keeperLandAt = nowMs;
    // A long fall lands with a slower plop (MOVE-25).
    this.keeperLandDur =
      fall > KEEPER_JUMP_FX.plopFall ? KEEPER_JUMP_FX.plopMs : JUMP.landSquashMs * 2;
  }

  /** Start a squash (a landing flattens) or a pop (a hatch or evolution stretches up). */
  pop(id: string, kind: 'squash' | 'pop' | 'splat', nowMs: number): void {
    this.pops.set(id, { kind, startMs: nowMs });
  }

  /**
   * Lay the squash or pop over a body's scale, with the pixel view's timing and amounts.
   * The rig's origin is at its feet, so the body squashes onto the ground.
   */
  private squash(a: Actor, id: string, o: THREE.Object3D, nowMs: number, adult = false): void {
    const p = this.pops.get(id);
    if (!p) return;
    // LOOK-66: an evolution's pop (the only pop an adult gets) also grows the body from the
    // child's 0.8 parts scale up to full over the longer pop.
    const grow = p.kind === 'pop' && adult;
    const dur = p.kind === 'squash' ? 260 : p.kind === 'splat' ? SPLAT.ms : grow ? 900 : 420;
    const t = (nowMs - p.startMs) / dur;
    if (t >= 1 || t < 0) {
      if (t >= 1) this.pops.delete(id);
      return;
    }
    const s = Math.sin(Math.PI * t);
    // R0299 (lane E r10): a splat goes wide and flat against the trunk, then springs back.
    const k = p.kind === 'splat' ? splatAmount(t) : 0;
    const sw =
      p.kind === 'splat'
        ? 1 + (SPLAT.wide - 1) * k
        : p.kind === 'squash'
          ? 1 + 0.22 * s
          : 1 - 0.1 * s;
    const sh =
      p.kind === 'splat'
        ? 1 - (1 - SPLAT.flat) * k
        : p.kind === 'squash'
          ? 1 - 0.22 * s
          : 1 + 0.28 * s;
    a.squash = { o, base: o.scale.clone() };
    o.scale.set(a.squash.base.x * sw, a.squash.base.y * sh, a.squash.base.z * sw);
    if (grow) o.scale.multiplyScalar(0.8 + 0.2 * (1 - (1 - t) * (1 - t)));
  }

  private unsquash(a: Actor): void {
    if (!a.squash) return;
    a.squash.o.scale.copy(a.squash.base);
    a.squash = null;
  }

  /** A Nubbin's feet and the top of its head in world space, for bursts round it. */
  nubbinSpot(id: string): { feet: THREE.Vector3; head: THREE.Vector3 } | null {
    const a = this.nubbins.get(id);
    const o = a?.rig?.group ?? a?.shell ?? a?.stand;
    if (!a || !o) return null;
    const feet = new THREE.Vector3(
      o.position.x,
      this.ground(o.position.x, o.position.z),
      o.position.z,
    );
    const head = a.rig?.bones.head;
    if (head) return { feet, head: head.getWorldPosition(new THREE.Vector3()) };
    return { feet, head: feet.clone().setY(o.position.y + 0.45) };
  }

  /** Which way a Nubbin's face points, flat on the ground (its head bone's forward). */
  nubbinFront(id: string): THREE.Vector3 | null {
    const head = this.nubbins.get(id)?.rig?.bones.head;
    if (!head) return null;
    const d = head.getWorldDirection(new THREE.Vector3()).setY(0);
    return d.lengthSq() > 1e-6 ? d.normalize() : null;
  }

  /* Lane E r9 */
  /** R0441: the Keeper's feet, head and facing, for the photo mode's "With me" selfie. */
  keeperSpot(): { feet: THREE.Vector3; head: THREE.Vector3; front: THREE.Vector3 | null } | null {
    const o = this.keeper?.rig?.group ?? this.keeper?.stand;
    if (!o) return null;
    const feet = new THREE.Vector3(
      o.position.x,
      this.ground(o.position.x, o.position.z),
      o.position.z,
    );
    const head = this.keeper?.rig?.bones.head;
    const top = head ? head.getWorldPosition(new THREE.Vector3()) : feet.clone().setY(feet.y + 1.4);
    const d = head ? head.getWorldDirection(new THREE.Vector3()).setY(0) : null;
    return { feet, head: top, front: d && d.lengthSq() > 1e-6 ? d.normalize() : null };
  }

  /** Where an item is drawn, or null once it is gone. */
  itemPosition(id: string): THREE.Vector3 | null {
    return this.items.get(id)?.mesh.position.clone() ?? null;
  }

  /** Where the Keeper stands (its last snapshot). */
  keeperPosition(): Vec2 {
    return { x: this.keeperPrev.x, z: this.keeperPrev.z };
  }

  /** Where a Nubbin is drawn, for bursts at its feet. */
  nubbinPosition(id: string): Vec2 | null {
    const a = this.nubbins.get(id);
    const o = a?.rig?.group ?? a?.shell ?? a?.stand;
    return o ? { x: o.position.x, z: o.position.z } : null;
  }

  /** The Nubbins drawn here: none on a visit, the party in the Hollow, else all. */
  private shownNubbins(world: World): World['nubbins'] {
    if (this.location.startsWith('visit:')) return [];
    // R0121: in a drawn region only the partners that came along.
    if (this.location.startsWith('region:')) return regionShown(world);
    const run = this.location === 'dungeon' ? world.dungeon : null;
    // Lane C r10 agent D (R0594): a line's Nubbin that stayed in its place is drawn only there.
    return run ? world.nubbins.filter((n) => run.party.includes(n.id)) : nubbinsHere(world);
  }

  private drop(id: string): void {
    const a = this.nubbins.get(id);
    if (!a) return;
    this.unsquash(a);
    if (a.rig) {
      this.dresser.strip(a.rig);
      this.pool.release(a.key, a.rig);
    }
    a.stand?.removeFromParent();
    a.ripple?.removeFromParent();
    a.veil?.removeFromParent();
    if (a.shell) {
      // R0081 (R13 d1): the egg's crack line goes with it (its geometry was left undisposed).
      updateCracks(a.shell, 0);
      this.kit.release(a.shell);
    }
    a.emote.removeFromParent();
    this.nubbins.delete(id);
  }

  /** The last day: a faint cocoon flickers round the Nubbin, all of them in step. */
  private veil(a: Actor, n: Nubbin, x: number, y: number, z: number, nowMs: number): void {
    const v = graceVeil(n, nowMs, this.calm);
    if (v <= 0) {
      a.veil?.removeFromParent();
      a.veil = null;
      return;
    }
    this.veilMat ??= new THREE.MeshBasicMaterial({
      color: GRACE.veilColour,
      transparent: true,
      depthWrite: false,
    });
    if (!a.veil) {
      a.veil = new THREE.Mesh(this.kit.cocoonGeo(), this.veilMat);
      a.veil.scale.setScalar(GRACE.veilScale);
      a.veil.renderOrder = 2;
      this.group.add(a.veil);
    }
    this.veilMat.opacity = v;
    a.veil.position.set(x, y + 0.5 * GRACE.veilScale, z);
  }

  /**
   * The ground under the Keeper. In the pond (which the sim only allows with the Swim
   * perk) the Keeper wades: it stands on the bed, at most `wadeDepth` under the water.
   */
  private keeperGround(x: number, z: number): number {
    // In the Grove the Keeper stands where the sim stands it (MOVE-10/12/13): on the
    // bridge deck, on a bench, sunk to the stream bed. The jump is the rig's
    // `lift` (MOVE-21), so the contact shadow stays down on this floor and shrinks.
    if (this.location === 'grove' && this.world)
      return keeperFooting(this.world, x, z, this.keeperFeet + this.keeperLift).y;
    return this.ground(x, z);
  }

  /** LOOK-52: where the Keeper's face is this frame. */
  private readonly glanceAt = new THREE.Vector3();

  /** Where the Keeper's stroking hand is, in world space (a fresh vector). */
  private keeperHand(rig: Rigged | null, keeper: World['keeper']): THREE.Vector3 {
    const elbow = rig?.bones.elbowR;
    if (elbow) {
      elbow.getWorldPosition(this.tmp);
      const off = this.tmp2.copy(KEEPER_HAND_FROM_ELBOW).multiply(elbow.getWorldScale(this.tmp3));
      off.applyQuaternion(elbow.getWorldQuaternion(this.tmpQ));
      return this.tmp.add(off).clone();
    }
    const gy = this.ground(keeper.pos.x, keeper.pos.z);
    return new THREE.Vector3(
      keeper.pos.x + Math.sin(keeper.facing) * 0.5,
      gy + 1.0,
      keeper.pos.z + Math.cos(keeper.facing) * 0.5,
    );
  }

  /**
   * A Keeper's slot for a look: its rig once the pool can build it, the stand-in until
   * then. Switching looks (another trainer, or the alignment crossing a side) keeps the
   * old rig on screen until the new one is ready.
   */
  private fitKeeper(k: KeeperSlot | null, look: Look): KeeperSlot {
    if (k && k.key === look.key && k.rig) return k;
    const rig = this.pool.acquire(look);
    if (rig) {
      if (k?.rig) this.pool.release(k.key, k.rig);
      k?.stand?.removeFromParent();
      rig.ground = (x, z) => this.keeperGround(x, z);
      rig.setPose('idle');
      rig.group.userData.pose = 'idle';
      this.group.add(rig.group);
      return { key: look.key, look, rig, stand: null };
    }
    return k ?? { key: look.key, look, rig: null, stand: this.standIn(look) };
  }

  private ensureKeeper(world: World): Rigged | null {
    this.keeper = this.fitKeeper(this.keeper, keeperLook(world.keeper, world.trainer));
    this.keeper.rig?.setEquipment?.(keeperLoadoutFromGear(world.gear));
    return this.keeper.rig;
  }

  /** Give a Keeper slot back: its rig to the pool, its stand-in out of the scene. */
  private dropKeeper(k: KeeperSlot | null): null {
    if (k?.rig) k.rig.armSwingScale = 1;
    if (k?.rig) this.pool.release(k.key, k.rig);
    k?.stand?.removeFromParent();
    return null;
  }

  /** Pose, place and animate a Keeper's rig (or set its stand-in on the ground). */
  private driveKeeper(
    k: KeeperSlot,
    pose: PoseName,
    p: Vec2,
    facing: number,
    t: number,
    dt: number,
    lift = 0,
  ): void {
    const rig = k.rig;
    if (rig) {
      rig.lift = lift;
      if (pose !== (rig.group.userData.pose as PoseName | undefined)) {
        rig.group.userData.pose = pose;
        rig.setPose(pose);
      }
      rig.group.position.set(p.x, this.keeperGround(p.x, p.z) + lift, p.z);
      rig.face(facing);
      rig.animate(gaitTime(rig, p.x, p.z, t, dt, pose === 'walk'));
      // MOVE-41: walking up a hill the Keeper leans into it (forward), a little back going down.
      if (pose === 'walk' && lift === 0 && this.location === 'grove') {
        const r = KEEPER_SLOPE.probe;
        const dx = Math.sin(facing) * r;
        const dz = Math.cos(facing) * r;
        const rise = hillHeight(p.x + dx, p.z + dz) - hillHeight(p.x, p.z);
        rig.group.rotation.x += Math.atan2(rise, r) * KEEPER_SLOPE.lean;
      }
    } else if (k.stand) placeStand(k.stand, p.x, this.ground(p.x, p.z), p.z, t);
  }

  /**
   * MOVE-21: the Keeper's rig stretches tall on the way up and squashes for a beat on
   * landing (1.1 / 0.92), about its feet. None under reduced motion.
   */
  private squashKeeper(
    keeper: World['keeper'],
    nowMs: number,
    mantle: number | null,
    roll: number | null,
  ): void {
    const o = this.keeper?.rig?.group;
    if (!o || this.calm || this.keeperHold) return;
    const fx = KEEPER_JUMP_FX;
    const land = (nowMs - this.keeperLandAt) / this.keeperLandDur;
    let sh = 1;
    // A mantle (MOVE-50) tucks the body down and up again as it climbs over the lip.
    if (mantle !== null) sh = 1 - (1 - fx.rigSquash) * Math.sin(Math.PI * mantle);
    // A roll (MOVE-64) tucks the body into a ball and out again.
    else if (roll !== null) sh = 1 - ROLL.tuck * Math.sin(Math.PI * roll);
    else if (land >= 0 && land < 1) sh = 1 - (1 - fx.rigSquash) * Math.sin(Math.PI * land);
    else if (!keeper.grounded && keeper.vy > fx.apexVy)
      sh = 1 + (fx.rigStretch - 1) * Math.min(1, keeper.vy / 6);
    if (sh === 1) return;
    const sw = 1 / Math.sqrt(sh);
    this.keeperSquash = { o, base: o.scale.clone() };
    o.scale.set(o.scale.x * sw, o.scale.y * sh, o.scale.z * sw);
  }

  /**
   * The co-op partner's Keeper, as the pixel view draws it: its trainer's look, walking
   * while its stick is held, interpolated between steps like the first. Released when
   * co-op ends.
   */
  private updateKeeper2(world: World, alpha: number, t: number, dt: number): void {
    const k2 = world.coop.active ? world.keeper2 : null;
    if (!k2) {
      this.keeper2 = this.dropKeeper(this.keeper2);
      return;
    }
    this.keeper2 = this.fitKeeper(this.keeper2, keeperLook(k2, world.coop.trainer));
    const prev = this.keeper2Prev ?? k2.pos;
    const p = { x: lerp(prev.x, k2.pos.x, alpha), z: lerp(prev.z, k2.pos.z, alpha) };
    const moving = k2.input.x !== 0 || k2.input.z !== 0;
    // MOVE-54: its own height (a jump, a bench), as a lift over the ground it is drawn on.
    const lift = k2.y - this.keeperGround(p.x, p.z);
    this.driveKeeper(this.keeper2, moving ? 'walk' : 'idle', p, k2.facing, t, dt, lift);
  }

  update(world: World, alpha: number, nowMs: number, dt: number, cameraPos: THREE.Vector3): void {
    const t = nowMs / 1000;
    const keeper = world.keeper;
    this.world = world;
    this.looks.frame(world);
    noteJumpToyWorld(world, this.calm);
    this.heldRing.update(world, nowMs, this.calm, this.ground);
    this.firstRing.update(world, nowMs, this.calm, this.ground);
    this.hopCourse.update(world, alpha, nowMs, this.calm);
    this.fernCairn.update(world, this.ground);
    this.pool.frame();
    // The Keeper first: when it and a hatchling are both waiting, the Keeper is built.
    const rig = this.ensureKeeper(world);
    const petting = keeper.intent?.kind === 'pet' ? keeper.intent.nubbinId : null;
    // The hand the petted Nubbin looks at: the Keeper's right hand when the rig is up,
    // else a point at chest height in front of the Keeper.
    const hand = this.keeperHand(rig, keeper);
    // LOOK-52: the Keeper's face, which awake Nubbins within range follow with their eyes.
    const head = rig?.bones.head;
    if (head) head.getWorldPosition(this.glanceAt);
    else
      this.glanceAt.set(keeper.pos.x, this.ground(keeper.pos.x, keeper.pos.z) + 1.4, keeper.pos.z);
    let petted = false;
    // Visitors, wild ones, the Hollow's strays and the story places' grey Nubbins.
    this.crowd.update(
      crowdFor(world, this.location, this.floor, nowMs, this.crowdOptions, this.figures),
      this.ground,
      t,
      dt,
    );

    // Nubbins. On a visit the Keeper's own stay at home, as do the items; in the Hollow
    // only the party comes along, as in the pixel view (the rest stay in the Grove).
    const away = this.location.startsWith('visit:');
    const live = new Set<string>();
    const thin = this.thin;
    let thinIx = this.thinTick++;
    for (const n of this.shownNubbins(world)) {
      live.add(n.id);
      const a = this.ensureNubbin(n);
      // Round 3, under load only: a far one (a stand-in or impostor) keeps last frame's pose.
      if (thin && a.rig && !a.squash && !a.revealYaw && thin(a.rig.group) && thinIx++ & 1) continue;
      this.unsquash(a);
      if (a.revealYaw && a.rig) {
        a.rig.group.rotation.y -= a.revealYaw;
        a.revealYaw = 0;
      }
      this.tryRig(a);
      // A scene that seats Moss or Sable on a mark draws them there (scene-stage.ts).
      const ph = this.photo?.get(n.id);
      const held = ph ?? this.nubbinHolds?.get(n.id);
      const bx = held?.x ?? lerp(a.prev.pos.x, n.pos.x, alpha);
      const bz = held?.z ?? lerp(a.prev.pos.z, n.pos.z, alpha);
      // R0321: a hider is seated behind its cover as the camera sees it (drawn only).
      const peek =
        held || !a.rig || n.stage === 'egg' || n.stage === 'cocoon'
          ? null
          : this.hidePeek.place(world, n, cameraPos, bx, bz, nowMs, this.calm);
      const x = peek?.x ?? bx;
      const z = peek?.z ?? bz;
      // LOOK-24: a strong flier on a flight leg flies (drawn only, sim/flight.ts).
      const fly = held ? null : flightY(n, world.timeMs - (1 - alpha) * SIM.stepMs);
      // LOOK-44: an idle favourite plays its signature beat (render/signature.ts).
      const sig =
        held || fly || n.stage === 'egg' || n.stage === 'cocoon'
          ? null
          : signatureAt(n.id, n.species, nowMs, this.calm);
      // MOVE-57: a Nubbin at play on a spring mushroom bounces on its cap (drawn only).
      const y = Math.max(
        lerp(a.prev.y, n.y, alpha) +
          (shroomHopY(world, n, world.timeMs - (1 - alpha) * SIM.stepMs) ?? 0) +
          (fly?.y ?? 0),
        this.heldRing.ring.lowerY(n.id, nowMs),
      );
      const gy = this.ground(x, z);
      const o = a.rig?.group ?? a.shell ?? a.stand!;
      // R0525 (lane A r10): a lesson performance's look (render/perform-look.ts).
      const perfMs = world.timeMs - (1 - alpha) * SIM.stepMs;
      // R0421 (LOOK-51, lane E r10): a content idle Nubbin's garden idle act (render/idle-acts.ts),
      // drawn through the performance look (prop, notes, spin, hop) and its own pose below.
      const actMood = moodOf(n);
      const act =
        !held &&
        a.rig &&
        !fly &&
        !sig &&
        poseFor(n, Math.hypot(n.pos.x - a.prev.pos.x, n.pos.z - a.prev.pos.z) > 0.004, false) ===
          'idle'
          ? idleActAt(n, nowMs, actMood === 'content' || actMood === 'happy', keeper.pos, this.calm)
          : null;
      if (act) noteActDoodle(n, act, world.timeMs, PERFORM.doodleKinds);
      const perf =
        held || !a.rig
          ? null
          : (performLook(n, perfMs, this.calm) ??
            chaseLook(n, perfMs, this.calm) ??
            act?.perf ??
            null);
      if (perf) {
        // Camera-right on the ground, from the camera toward this Nubbin.
        const fx = x - cameraPos.x;
        const fz = z - cameraPos.z;
        const fl = Math.hypot(fx, fz) || 1;
        this.performRight.set(-fz / fl, 0, fx / fl);
      }
      const moving = Math.hypot(n.pos.x - a.prev.pos.x, n.pos.z - a.prev.pos.z) > 0.004;
      if (a.rig) {
        const near = Math.hypot(keeper.pos.x - n.pos.x, keeper.pos.z - n.pos.z) < 1.5;
        // M6 and K1: the scene seats Moss in the sit pose (awake, no Zzz); K6 and K7 turn
        // the head to the speaker and play the line's gesture (package a1).
        const cue = poseRig(a.rig, n.id);
        let pose =
          stagedSeat.id === n.id
            ? 'sit'
            : cue && !moving
              ? cue
              : poseFor(n, moving, petting === n.id && near);
        // K5, K40: a walk-on walks to its mark; the partner at the Keeper's side holds the
        // line's mood (happy, sad, surprised) and otherwise stands.
        const st = held ? this.stager : null;
        if (st && st.partner?.id === n.id)
          pose = st.walking.has(n.id) ? 'walk' : (st.partnerPose() ?? 'idle');
        else if (st?.walking.has(n.id)) pose = 'walk';
        // R0355: sitting with the Keeper, it nods off on the Keeper's foot.
        const sw = sitWithBeat(world, n, world.timeMs);
        if (sw?.doze) pose = 'sleep';
        // R0354: after the evolution card, the look, the turn, the wobble and the sit.
        const qb = held ? null : quipBeat(n.id, nowMs, this.calm);
        if (qb) pose = qb.phase === 'wobble' ? 'dizzy' : qb.phase === 'sit' ? 'sit' : 'idle';
        a.quipTurn = qb?.turn ?? 0;
        a.swLean = sw?.lean ?? 0;
        a.swEmote = sw?.doze ? (sw.bubble > 0 ? 'ball' : 'zz') : null;
        // FUN-09: a pet action's own beat over the sim's reaction (its pose; scale below).
        this.petBeats.calm = this.calm;
        this.petBeats.keeper = keeper.pos;
        const beat = this.petBeats.frame(n, nowMs);
        if (beat?.pose3d && !held) pose = beat.pose3d;
        a.beat = beat;
        if (beat?.fresh && this.beatBurst) {
          const k = PET_BEAT_BURST[beat.kind];
          if (k) this.beatBurst(k, n.pos.x, n.pos.z);
        }
        // LOOK-50: held, it hugs (love), dangles (idle) or flails (surprised) by affection;
        // the dangle's and flail's limb swing goes on after the pose below.
        const hm =
          isHeld(n) && pose === 'pet' && petting !== n.id ? heldMood(n, keeper.alignment) : null;
        if (hm) pose = HELD_POSE3D[hm];
        // R0551 (lane A r9): a hug by personality (kick, stiff, noodle), laid on below.
        const hs = hm ? heldStyle(n, hm) : null;
        if (hs === 'noodle') pose = 'idle';
        if (fly) pose = 'flap';
        const sigOn = !!sig && pose === 'idle';
        if (sigOn) pose = sig!.pose3d;
        // FUN-04: a content idle Nubbin plays its personality's gag (render/gag-play.ts).
        const mood = moodOf(n);
        const gag =
          !sigOn && !held && pose === 'idle'
            ? gagAt(n, nowMs, mood === 'content' || mood === 'happy')
            : !sigOn && !held && pose === 'walk'
              ? travelGagAt(n, nowMs) /* R0293 (lane E r10): a roll, a float */
              : null;
        if (gag) pose = gag.look.pose3d;
        // R0421 (lane E r10): the idle act's pose, while the body would stand idle.
        else if (act && !sigOn && pose === 'idle') pose = act.pose3d;
        // R0540 (lane A r10): a chatter speaks with the happy pose, listens idle, hugs.
        const cc = held ? null : chatClip(n, world.timeMs - (1 - alpha) * SIM.stepMs);
        if (cc) pose = cc;
        if (ph?.pose) pose = ph.pose;
        a.gagEmote = gag && gag.look.emote !== 'none' ? gag.look.emote : null;
        /* Lane E r10 */ if (!gag && act && act.emote !== 'none' && pose === act.pose3d)
          a.gagEmote = act.emote;
        a.rig.glide = fly?.phase === 'glide';
        // R0570 (lane A r11): the walk's roll by personality (a march barely rolls).
        a.rig.waddleScale = gaitOf(n).waddle;
        a.rig.setEquipment?.(nubbinLoadoutFromGear(n, world.gear));
        if (pose !== a.pose) {
          a.pose = pose;
          a.rig.setPose(pose);
        }
        // In the pond: a swimmer with the stroke sinks to the shoulders, feet free of the
        // bed; any other Nubbin wades, sunk only to the belly.
        const inWater = n.behavior.state === 'swim' && groveHeight(x, z) < WATER_LEVEL - 0.15;
        // LOOK-23: the stroke and how deep it sits come from the Swim level; in the
        // shallows, too shallow to swim, the body wades on its walk.
        const style = swimStyle(n);
        a.rig.swimStyle = style;
        if (pose === 'swim' && !inWater) {
          pose = moving ? 'walk' : 'idle';
          if (pose !== a.pose) {
            a.pose = pose;
            a.rig.setPose(pose);
          }
        }
        const sink = inWater
          ? o.scale.y * (pose === 'swim' ? SWIM_STYLE.sink[style] : GROVE3D_WADE)
          : 0;
        o.position.set(x, gy + y - sink, z);
        // R0355: the lean toward the Keeper's shoulder.
        if (a.swLean) {
          const dir = towardKeeper(world, n);
          o.position.x += dir.x * 0.12 * a.swLean;
          o.position.z += dir.z * 0.12 * a.swLean;
        }
        const footY = gy + y - sink;
        // A body in the water stands on a flat floor at its sunk height; a held or thrown
        // body is lifted off the real ground so its shadow blob stays down there under it.
        a.rig.ground = inWater ? () => footY : this.ground;
        a.rig.lift = inWater ? 0 : Math.max(0, y);
        // LOOK-37: an Eternal floats a hand's breadth off the ground with a slow bob.
        if (n.eternal && !inWater && !held) a.rig.lift += 0.05 + Math.sin(t * 1.3) * 0.015;
        if (sigOn) a.rig.lift += Math.max(0, sig!.dy);
        /* Lane E r9 */ if (sigOn && sig!.burst)
          this.sigFx?.play(n.id, sig!, this.nubbinSpot(n.id), nowMs, this.calm);
        /* Lane E r10 */ if (pose === 'cry' && this.cryFx)
          this.cryFx.play(n.id, this.nubbinSpot(n.id), this.nubbinFront(n.id), nowMs, this.calm);
        a.rig.face(
          ph
            ? ph.yaw
            : peek
              ? Math.atan2(cameraPos.x - x, cameraPos.z - z)
              : ((held && this.stager?.faces.get(n.id)) ?? n.facing),
        );
        a.rig.lookAt = ph
          ? ph.look
          : pose === 'pet'
            ? hand
            : peek && isPeeking(n)
              ? this.glanceAt
              : GLANCE_POSES.has(pose) &&
                  Math.hypot(keeper.pos.x - n.pos.x, keeper.pos.z - n.pos.z) < EYE_TRACK.range
                ? this.glanceAt
                : this.glanceOf(n, world, nowMs);
        a.rig.faceOverride = ph?.face ?? null;
        if (n.behavior.state === 'pet' && near) petted = true;
        // Round 5: dressing reads only the Nubbin and the rainbow step, like its look.
        if (a.dressStamp !== this.looks.stamp || a.dressRig !== a.rig) {
          this.dresser.update(a.rig, n);
          a.dressStamp = this.looks.stamp;
          a.dressRig = a.rig;
        }
        a.rig.animate(gaitTime(a.rig, x, z, t, dt, pose === 'walk', inWater ? 0.6 : 1));
        if (hm) heldSwing(a.rig, hm, t);
        if (hs) heldStyleSwing(a.rig, hs, t, this.calm);
        if (ph?.wave) photoWave(a.rig, t, this.calm);
        // LOOK-62: a newly evolved form spins one turn as it lands (put back next frame).
        const pp = this.pops.get(n.id);
        const turn =
          (a.quipTurn ?? 0) +
          (perf?.turn ?? 0) +
          (n.stage === 'adult' && pp?.kind === 'pop'
            ? revealTurn(pp.startMs, nowMs, this.calm)
            : 0);
        if (turn) {
          o.rotation.y += turn;
          a.revealYaw = turn;
        }
        if (n.shadow && !n.bond && n.species === 'chao' && (pose === 'idle' || pose === 'walk'))
          waryPosture(a.rig);
        this.tumble(a, n, o, nowMs);
        this.ripple(a, inWater, x, z, (t * 1250) / SWIM_STYLE.strokeMs[style]);
        this.veil(a, n, x, footY, z, nowMs);
      } else if (a.stand) {
        placeStand(a.stand, x, gy + y, z, t);
      } else if (a.shell) {
        o.position.set(x, gy + ((o.userData.half as number | undefined) ?? 0.46) + y, z);
        if (n.stage === 'egg') {
          // LOOK-63: a shaken egg rocks and squashes; cracks run round it near hatching.
          const wob = eggWobble(n, world.timeMs, nowMs, x);
          // R0351: its own wobble now and then, a hop near the end, the foot on a third shake.
          const ant = eggAntics(n, world.timeMs, nowMs, x * 997, this.calm);
          o.rotation.z = wob.rz + ant.wobble * 0.14;
          o.position.y += ant.hop;
          updateEggFoot(a.shell, ant.foot);
          if (wob.squash !== 1) {
            if (!a.squash) a.squash = { o, base: o.scale.clone() };
            o.scale.y *= wob.squash;
            o.scale.x *= 2 - wob.squash;
            o.scale.z *= 2 - wob.squash;
          }
          updateCracks(a.shell, crackLevel(n), n.id, nowMs, this.calm);
        } else {
          updateCracks(a.shell, 0);
          updateEggFoot(a.shell, false);
          o.rotation.y = t * 0.4;
          // LOOK-62: the evolving cocoon shakes through its last 1.2 s.
          o.rotation.z = cocoonShake(n, nowMs) * 0.12;
          // LOOK-25: the cocoon breathes, 1 to 1.03 at 0.8 Hz.
          o.scale.setScalar(cocoonPulse(nowMs));
          // As the pixel cocoon: a departing one fades as it closes, a rebirth one shimmers.
          (a.shell.material as THREE.MeshPhysicalMaterial).opacity =
            n.cocoonKind === 'depart'
              ? 1 - Math.min(1, n.stageMs / LIFECYCLE.cocoonMs) * 0.85
              : n.cocoonKind === 'rebirth'
                ? 0.85 + 0.15 * Math.sin(nowMs / 150)
                : 1;
        }
      }
      this.squash(a, n.id, o, nowMs, n.stage === 'adult');
      if (a.beat && a.rig) {
        // FUN-09: the beat's squash and nudge, put back next frame with the other squashes.
        if (!a.squash) a.squash = { o, base: o.scale.clone() };
        o.scale.x *= a.beat.sw;
        o.scale.y *= a.beat.sh;
        o.scale.z *= a.beat.sw;
        o.position.y += a.beat.dy * 0.9;
        o.position.x += a.beat.dx * 0.9;
      }
      // R0540 (lane A r10): the laugh at the end of a chat bounces.
      if (a.rig) o.position.y += chatHop(n, perfMs, this.calm) * 0.6;
      // R0525 (lane A r10): the performance's squash, sway and hop, the prop and the notes.
      if (perf) {
        if (!a.squash) a.squash = { o, base: o.scale.clone() };
        o.scale.x *= perf.sw;
        o.scale.y *= perf.sh;
        o.scale.z *= perf.sw;
        o.position.y += perf.dy;
        o.position.x += this.performRight.x * perf.dx;
        o.position.z += this.performRight.z * perf.dx;
      }
      this.perform3d.nubbin(
        n.id,
        perf,
        o.position.x,
        o.position.y,
        o.position.z,
        this.performRight,
        a.squash ? a.squash.base.y : o.scale.y,
        !!perf && noteDue(n.id, perf, perfMs, n.behavior.sinceMs),
        nowMs,
      );
      const tall = a.rig ? (a.look?.height ?? GROVE3D.nubbinHeight) : 0.9;
      this.glow.set(n.id, isMerged(world, n.id), o.position, tall, nowMs);
      // LOOK-58: a legendary one (jewel, glass, Eternal) carries a soft gold halo that breathes.
      this.rarityGlow.set(
        n.id,
        a.rig && n.stage !== 'egg' && rarityOf(n) === 'legendary'
          ? // An Eternal's glow is steady (R0404); the others breathe, unless calm.
            0.22 + (this.calm || n.eternal ? 0 : 0.1 * Math.sin(nowMs / 600))
          : 0,
        o.position,
        tall,
        '#fff3a6',
      );
      // LOOK-64: a bonded Shadow Nubbin's warm rim, growing with its trust.
      this.bondGlow.set(
        n.id,
        n.shadow && n.bond && a.rig
          ? SHADOW_LOOK.rimMin + ((SHADOW_LOOK.rimMax - SHADOW_LOOK.rimMin) * n.trust) / 100
          : 0,
        o.position,
        tall,
      );
      // The emote ball over the head: the same choice the pixel view makes, a reaction
      // bubble over it for a moment, two frames flipping every 400 ms, plum for a Shadow.
      let bubble = this.bubbles.get(n.id);
      if (bubble && nowMs >= bubble.untilMs) {
        this.bubbles.delete(n.id);
        bubble = undefined;
      }
      const shape: EmoteShape =
        n.stage === 'egg' || n.stage === 'cocoon'
          ? 'none'
          : (bubble?.shape ??
            (held && this.stager?.partner?.id === n.id ? this.stager.partnerEmote() : null) ??
            heldEmote(n, keeper.alignment) ??
            a.gagEmote ??
            a.swEmote ??
            emoteFor(n, world));
      // R0548 (lane A r10): a happy ball bobs quicker and higher, a sad one droops and slows.
      const em = emoteMotion(n, nowMs, this.calm);
      const flip = Math.floor(nowMs / em.flipMs) % 2;
      /* Lane E r10 */ const band = emoteBand(n);
      const key =
        shape === 'none'
          ? ''
          : `${n.shadow ? 'shadow:' : ''}${frameKey(bandedEmote(shape, band), 'front', flip)}`;
      if (key !== a.emoteKey) {
        a.emoteKey = key;
        const mat = key ? this.emoteMats.get(key) : undefined;
        a.emote.visible = !!mat;
        if (mat) a.emote.material = mat;
      }
      if (a.emote.visible) {
        const head = a.rig?.bones.head;
        if (head) {
          head.getWorldPosition(this.tmp);
          // Over the top of the creature, never inside it: the head bone sits low in the
          // head, and 0.48 above it left the ball buried (the depth test hid it).
          const top = Math.max(this.tmp.y + 0.48, gy + y + tall + 0.3);
          // LOOK-16: the ball trails an anchor over the swept-back point on a soft spring,
          // squashing on a landing and popping when its shape changes.
          const back = EMOTE_SPRING.back3d;
          const pop = this.pops.get(n.id);
          const ball = this.emoteSprings.step(
            n.id,
            this.tmp.x - Math.sin(n.facing) * back,
            top + Math.sin(t * 2) * 0.03 + em.dy * 0.5,
            this.tmp.z - Math.cos(n.facing) * back,
            shape,
            nowMs,
            EMOTE_SPRING.clamp3d,
            0,
            pop?.kind === 'squash' ? pop.startMs : null,
            !this.calm,
          );
          // R0548: during a morph the old shape squashes away before the new one pops in.
          const drawn = `${n.shadow ? 'shadow:' : ''}${frameKey(bandedEmote(ball.shape, band), 'front', flip)}`;
          if (drawn !== a.emoteKey) {
            const mat = this.emoteMats.get(drawn);
            if (mat) {
              a.emote.material = mat;
              a.emoteKey = drawn;
            }
          }
          a.emote.position.set(ball.x, ball.y, ball.z);
          // R0549: bigger at the far zoom; a fresh reaction bubble pops to 2×.
          const es = emoteScale(
            this.emoteBig || emoteFocused(n.id),
            bubble ? nowMs - (bubble.untilMs - UI.bubbleMs) : null,
            this.calm,
          );
          a.emote.position.y += (es - 1) * 0.25;
          a.emote.scale.set(0.5 * ball.sx * es, 0.5 * ball.sy * es, 1);
        } else a.emote.position.set(x, gy + y + 1.2, z);
      }
    }
    for (const id of [...this.nubbins.keys()]) if (!live.has(id)) this.drop(id);
    for (const id of [...this.pops.keys()]) if (!live.has(id)) this.pops.delete(id);
    this.looks.prune(live);
    this.glow.keep(live);
    this.bondGlow.keep(live);
    this.rarityGlow.keep(live);
    this.emoteSprings.keep(live);
    this.perform3d.finish(world, this.location === 'grove', live, nowMs);
    this.ambient3d.burst = this.beatBurst;
    this.ambient3d.frame(world, this.location === 'grove', nowMs, this.calm, this.shedAmbient);

    // The Keeper.
    if (this.keeperSquash) {
      this.keeperSquash.o.scale.copy(this.keeperSquash.base);
      this.keeperSquash = null;
    }
    const kp = this.keeperDrawPos(world, alpha);
    // The jump's height over whatever the Keeper is over, on the Keeper's own clock.
    if (this.keeperHold) this.keeperLift = 0;
    else {
      const ky = lerp(this.keeperPrevY, keeper.y, this.keeperAlpha ?? alpha);
      // R11 d7: in a drawn region the feet stand on its own ground (its terraces), never the Grove's.
      this.keeperFeet = runFloor(world)
        ? 0
        : world.location.startsWith('region:')
          ? this.ground(kp.x, kp.z)
          : keeperFooting(world, kp.x, kp.z, ky).y;
      this.keeperLift = Math.max(0, ky - this.keeperFeet);
      // MOVE-65: a pond dip sinks the rig under the water and back.
      const dip = keeperDip(world);
      if (dip !== null) this.keeperLift -= POND_DIP.depth * Math.sin(Math.PI * dip);
    }
    const kMoving =
      Math.hypot(keeper.pos.x - this.keeperPrev.x, keeper.pos.z - this.keeperPrev.z) > 0.004 ||
      !!this.stager?.walking.has('you');
    this.keeperMoving = kMoving;
    // The Keeper strokes for as long as the Nubbin at its feet holds the pet state.
    // K1, K6, K7, K39 (package a1): the stage's pose, head turn and gesture for the Keeper.
    const kCue = this.keeper?.rig ? poseRig(this.keeper.rig, 'keeper') : null;
    // R0085: on a Nubbin's back the Keeper sits, smaller and raised (render/ride-pose.ts).
    const kRide = this.keeperHold ? null : ridePose(world, nowMs, kMoving, this.calm);
    const kPose: PoseName = kRide?.sits
      ? 'sit'
      : keeper.carrying
        ? 'carry'
        : petted
          ? 'pet'
          : this.keeperMoving
            ? 'walk'
            : (kCue ?? keeperIdle3d(world) ?? 'idle');
    // The Keeper turns to a new heading at a brisk rate rather than snapping (MOVE-20); a
    // staged facing is set at once.
    const want = this.keeperFace ?? keeper.facing;
    const turn = ((KEEPER_ACCEL.facingTurnDegPerS * Math.PI) / 180) * dt;
    const from = this.keeperFace !== null || this.keeperTurn === null ? want : this.keeperTurn;
    const d = Math.atan2(Math.sin(want - from), Math.cos(want - from));
    this.keeperTurn = Math.abs(d) <= turn ? want : from + Math.sign(d) * turn;
    const kAt = kRide ? { x: kp.x + kRide.dx, z: kp.z + kRide.dz } : kp;
    // R0042 (lane A r10): running, the arms swing wider.
    const kRig = this.keeper?.rig;
    if (kRig) kRig.armSwingScale = kPose === 'walk' && keeperRunningNow(world) ? RUN_ARMS.swing : 1;
    this.driveKeeper(
      this.keeper!,
      kPose,
      kAt,
      this.keeperTurn,
      t,
      dt,
      this.keeperLift + (kRide?.lift ?? 0),
    );
    rideScale(this.keeper?.rig?.group, kRide?.scale ?? 1);
    this.squashKeeper(keeper, nowMs, keeperMantle(world), keeperRoll(world));
    // MOVE-27: leaf wings while the Fly perk's glide holds the fall.
    const ky3 = this.keeperGround(kp.x, kp.z) + this.keeperLift;
    const flying = keeperGliding(world) || keeperFlight(world) !== null; // R0109
    this.wings.update(flying, kp.x, ky3, kp.z, this.keeperTurn, t, this.calm);
    if (this.location === 'grove') rustleWild(kp.x, kp.z, this.keeperMoving, nowMs, this.calm);
    this.tapMarks.update(world, nowMs, this.calm);
    this.footfall.step(world, kp.x, kp.z);
    // R0001: rings round the knees while the Keeper wades the stream.
    const wading =
      this.location === 'grove' &&
      this.keeperMoving &&
      this.keeperLift < 0.05 &&
      this.keeperFeet < WATER_LEVEL - 0.05;
    this.wadeRipple.update(wading, kp.x, kp.z, nowMs, this.calm);
    this.updateKeeper2(world, alpha, t, dt);
    // Stand-ins shimmer while they wait.
    this.kit.pulseStands(t);

    // Items, by the pixel view's rule: the Grove shows everything but notebooks, the story
    // places show only their notebooks, and the Hollow Below and visits show none.
    const liveItems = new Set<string>();
    const home = this.location === 'grove';
    const story =
      !home && !away && this.location !== 'dungeon' && !this.location.startsWith('region:');
    for (const i of world.items.filter((it) =>
      home ? it.kind !== 'notebook' : story && it.kind === 'notebook',
    )) {
      liveItems.add(i.id);
      let v = this.items.get(i.id);
      if (!v) {
        v = { ...this.kit.item(i), prev: { pos: { x: i.pos.x, z: i.pos.z }, y: i.y } };
        this.group.add(v.mesh);
        this.items.set(i.id, v);
      }
      const x = lerp(v.prev.pos.x, i.pos.x, alpha);
      const z = lerp(v.prev.pos.z, i.pos.z, alpha);
      v.mesh.position.set(x, this.ground(x, z) + v.lift + lerp(v.prev.y, i.y, alpha), z);
      // R0574: the rope turns while two skip.
      if (i.toy === 'skippingRope') {
        const rope = v.mesh.getObjectByName('rope');
        if (rope) rope.rotation.x = (rockTilt(i, world.timeMs) + 1) * Math.PI * 0.5;
      }
      // R0574: the seesaw's plank rocks while two Nubbins play on it.
      if (i.toy === 'seesaw') {
        const plank = v.mesh.getObjectByName('plank');
        if (plank) plank.rotation.z = rockTilt(i, world.timeMs) * 0.25;
      }
    }
    for (const [id, v] of [...this.items]) {
      if (liveItems.has(id)) continue;
      this.kit.release(v.mesh);
      this.items.delete(id);
    }

    // Memorial flowers on the hill: only in the Grove (as the pixel view draws them), and
    // removed when their memorial is gone (a reset or an imported save).
    const memorials = this.location === 'grove' ? world.memorials : [];
    for (const m of memorials) {
      // The campaigns without a hill keep their flowers on a mark of their own (N7).
      const spot = memorialSpot(world, m);
      const have = this.memorials.get(m.id);
      if (have) {
        have.position.set(spot.x, this.ground(spot.x, spot.z), spot.z);
        continue;
      }
      const g = memorialFlower();
      g.position.set(spot.x, this.ground(spot.x, spot.z), spot.z);
      this.group.add(g);
      this.memorials.set(m.id, g);
    }
    const liveMemorials = new Set(memorials.map((m) => m.id));
    for (const [id, g] of [...this.memorials]) {
      if (liveMemorials.has(id)) continue;
      // Geometry and materials are shared by every flower (memorial.ts): nothing to free.
      g.removeFromParent();
      this.memorials.delete(id);
    }
    updateMemorials(this.memorials.values(), cameraPos, t);

    // The highlight ring.
    const hl = this.highlightId;
    const target = hl
      ? (this.nubbins.get(hl)?.rig?.group ??
        this.nubbins.get(hl)?.shell ??
        this.nubbins.get(hl)?.stand ??
        this.items.get(hl)?.mesh)
      : null;
    // The ring is sized for a Nubbin; anything else scales it to its own reach.
    const spot = target
      ? { x: target.position.x, z: target.position.z, r: 0 }
      : (this.highlightSpot?.() ?? null);
    this.highlight.visible = !!spot;
    if (spot) {
      this.highlight.position.set(spot.x, this.ground(spot.x, spot.z) + 0.04, spot.z);
      const k = spot.r ? Math.min(GROVE3D.highlightMaxScale, Math.max(0.6, spot.r / 0.6)) : 1;
      this.highlight.scale.setScalar(k);
      (this.highlight.material as THREE.MeshBasicMaterial).opacity = 0.6 + Math.sin(t * 6) * 0.25;
    }

    // Sparkles.
    let n = 0;
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i]!;
      if (nowMs - s.born > 700) {
        this.sparks.splice(i, 1);
        continue;
      }
      if (!this.calm) {
        s.v.y -= 3.2 * dt;
        s.p.addScaledVector(s.v, dt);
      }
      const fade = 1 - (nowMs - s.born) / 700;
      this.sparkCloud.set(s.p.x, s.p.y, s.p.z, SPARK, Math.min(1, fade * 1.6), 0.3, 'star', {
        rot: (this.calm ? 0 : (nowMs - s.born) / 300) + n++,
        additive: true,
      });
    }
    this.sparkCloud.flush();
    void cameraPos;
  }

  /** Creatures pushing the grass: positions and footprints, nearest to the camera first. */
  /** Every creature that parts the grass: its ground position and radius, with no allocation. */
  forEachPusher(fn: (x: number, z: number, r: number) => void): void {
    const keeper = (k: KeeperSlot | null) => {
      if (!k?.rig) return;
      const g = k.rig.group;
      fn(g.position.x, g.position.z, ((g.userData.footprint as number) ?? 0.4) * g.scale.x * 1.6);
    };
    keeper(this.keeper);
    keeper(this.keeper2);
    this.crowd.forEachPosition(fn);
    for (const a of this.nubbins.values()) {
      if (!a.rig) continue;
      const g = a.rig.group;
      fn(g.position.x, g.position.z, ((g.userData.footprint as number) ?? 0.35) * g.scale.x * 1.6);
    }
  }

  dispose(): void {
    this.perform3d.dispose();
    this.ambient3d.dispose();
    for (const id of [...this.nubbins.keys()]) this.drop(id);
    this.keeper = this.dropKeeper(this.keeper);
    this.keeper2 = this.dropKeeper(this.keeper2);
    for (const v of this.items.values()) this.kit.release(v.mesh);
    this.items.clear();
    for (const g of this.memorials.values()) {
      g.removeFromParent();
      g.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
    }
    this.memorials.clear();
    this.crowd.dispose();
    this.glow.dispose();
    this.bondGlow.keep(new Set());
    this.rarityGlow.keep(new Set());
    this.pool.dispose();
    this.dresser.dispose();
    this.kit.dispose();
    this.rippleGeo.dispose();
    this.wadeRipple.dispose();
    this.rippleMat.dispose();
    this.heldRing.dispose();
    this.firstRing.dispose();
    this.highlight.geometry.dispose();
    (this.highlight.material as THREE.Material).dispose();
    this.sparkCloud.dispose();
    for (const m of this.emoteMats.values()) {
      m.map?.dispose();
      m.dispose();
    }
    this.group.removeFromParent();
  }
}

/** R0352: the idle Keeper's pose in Full 3D: the letter held up to read, or sitting down. */
function keeperIdle3d(world: World): PoseName | null {
  const p = keeperIdlePose(world);
  return p === 'sit' ? 'sit' : p === 'letter' ? 'itemGet' : null;
}
