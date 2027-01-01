import { BATTLE_CLIP_ANGLES, CLIPS, frameKey, isBattleClip, type ClipName } from './animations';
import { DRAWN_ANGLES, type DrawnAngle } from './angles';
import { AtlasBuilder, type SpriteSheet } from './atlas';
import { drawHat, HELD_POSES, poseFor, shadedBlob, type ChaoPose } from './chao';
import {
  drawKitBody,
  drawKitExtras,
  kitAnchors,
  quadOf,
  type KitExtra,
  type KitPlan,
  type QuadOpts,
} from './creature-kit-quad';
import {
  drawGas,
  drawGen1b,
  drawSeahorseBody,
  drawHeads,
  headScale,
  headSlots,
  headTall,
  GHOST_LIFT,
  type Gen1bPart,
  type HeadSlot,
  type HeadsSpec,
} from './creature-gen1b';
import {
  drawSerpentBody,
  serpentBodyAnchors,
  serpentLayout,
  type SerpentLayout,
  type SerpentOpts,
} from './creature-serpent';
import { C, lightOf, shadeOf } from './palette';
import { PixelCanvas, PX } from './pixel-canvas';
import { DINO_LEAN_PX } from '../../config/tuning-more/look-creature-fx';
import { drawExtras, type Extra } from './creature-extras';
import {
  bigHas,
  drawBigClaw,
  drawBigTail,
  drawBigWings,
  drawNeck,
  drawWhiskers,
  headroomPx,
  neckPx,
  type BigPart,
} from './creature-big';
import { birdAnchors, drawBirdBody, type BirdOpts } from './creature-bird';

/**
 * A generic chibi creature drawer for the non-Chao families. Every species is a body
 * plan plus a handful of parametric features and a palette, so dozens of species share
 * one drawer and still read as themselves at 32 px: colour, silhouette, ears, tail,
 * crest, wings and markings carry the likeness. Frames are 32×32 with feet on row 30, or
 * 48×48 with feet on row 46 for a big final form (`grid: 48`, LOOK-43).
 */
export type BodyPlan =
  'round' | 'biped' | 'tall' | 'shell' | 'serpent' | 'slug' | 'stalk' | 'bird' | KitPlan;

export type Ears =
  'none' | 'tallPointed' | 'round' | 'roundBig' | 'prongs' | 'horns' | 'fins' | 'catTips' | 'stubs';
export type Tail =
  | 'none'
  | 'lightning'
  | 'lightningCurl'
  | 'curl'
  | 'ball'
  | 'stub'
  | 'spiky'
  | 'flame'
  | 'long'
  | 'club';
export type Crest =
  | 'none'
  | 'horn'
  | 'helmet'
  | 'flame'
  | 'hair'
  | 'forelock'
  | 'spikesTop'
  | 'petals'
  | 'dome'
  | 'shellTop'
  | 'bow'
  | 'antenna'
  | 'twinHorns';
export type Wings = 'none' | 'small' | 'bat' | 'feather';
export type Arms = 'stub' | 'long' | 'claws' | 'boxing' | 'none' | 'metal' | 'tentacles';
export type Legs = 'stub' | 'long' | 'none';
export type Eyes = 'dot' | 'big' | 'angry' | 'cute' | 'stalk' | 'closed';
export type CreatureMark =
  'cheeks' | 'belly' | 'stripes' | 'star' | 'spots' | 'eyeMask' | 'chest' | 'zigzag';

export interface CreaturePalette {
  body: number;
  shade: number;
  belly: number;
  accent: number;
  accent2: number;
  eye: number;
  outline: number;
}

export interface CreatureSpec {
  plan: BodyPlan;
  /** 0.8 small baby … 1.25 big final form. */
  size: number;
  colors: CreaturePalette;
  /** Signature parts the base kit lacks (creature-extras.ts), drawn by both renderers. */
  addons?: readonly Extra[];
  ears: Ears;
  tail: Tail;
  crest: Crest;
  wings: Wings;
  arms: Arms;
  legs: Legs;
  eyes: Eyes;
  /** The 3D iris colour where it is part of the likeness (Agumon green, Gengar red); the eye colour otherwise. */
  irisColor?: string;
  /** The pupil's shape: round (default) or a narrow upright slit (the snakes, Charmander's line). */
  pupil?: 'round' | 'slit';
  /** Width over the plan's default, body and (more gently) head: a squat Gengar, a vast Snorlax. */
  girth?: number;
  marks: CreatureMark[];
  /** Extra head and body pieces from the digital-line kit (creature-kit-quad.ts). */
  extras?: readonly KitExtra[];
  /** Extra parts for the later first-generation pocket species (`creature-gen1b.ts`). */
  gen1b?: Gen1bPart[];
  /** More than one head, all drawn alike (`creature-gen1b.ts`, `HeadsSpec`). */
  heads?: HeadsSpec;
  /** The serpent plan's body chain (`creature-serpent.ts`, LOOK-05). */
  serpent?: SerpentOpts;
  /** The quad plan's stance, legs, neck and muzzle (`creature-kit-quad.ts`, LOOK-06). */
  quad?: QuadOpts;
  /** The bird plan's wing edge and tail (`creature-bird.ts`, LOOK-39). */
  bird?: BirdOpts;
  /** LOOK-45: moves by hopping (the in-training blobs): the walk clip squashes and lifts, no legs. */
  move?: 'hop';
  /**
   * LOOK-43 (R0409): the design grid. 32 (default) for everyone; 48 gives a big final form
   * (size ≥ CREATURE_GRID_MIN_SIZE) half again the pixels, rasterised at the same 2× (96 px).
   * Body anchors scale by grid/32; feature drawers keep their pixel offsets, so the extra room
   * is for extra parts. Babies stay at 32 so the size difference itself tells the story.
   */
  grid?: 32 | 48;
  /** Parts only a grid-48 form draws (`creature-big.ts`): a long neck, big wings, a thick tail. */
  big?: BigPart[];
}

export const CREATURE_SIZE = 32;
/** The big grid (LOOK-43) and the smallest `size` allowed to use it. */
export const CREATURE_GRID_BIG = 48;
export const CREATURE_GRID_MIN_SIZE = 1.15;

/** A spec's design grid in design pixels: the frame is grid×grid, feet on row grid−2. */
export function gridOf(spec: Pick<CreatureSpec, 'grid'>): number {
  return spec.grid ?? CREATURE_SIZE;
}

/**
 * The anchor frame for a grid: `k` scales body radii and anchor offsets, `mid` is the centre
 * column and `u` rounds an offset to whole design pixels. At grid 32, k is exactly 1 and every
 * expression reduces to the original constants, so existing sheets stay pixel-identical.
 */
export interface GridFrame {
  k: number;
  mid: number;
  feet: number;
  u: (n: number) => number;
}

/**
 * How many physical pixels a sheet's cells stand taller than the standard 32-grid frame (0
 * for every Chao and 32-grid sheet): views lift the emote ball by this much over a big form.
 */
export function tallFramePx(cellH: number): number {
  return Math.max(0, cellH - CREATURE_SIZE * PX);
}

export function gridFrame(spec: Pick<CreatureSpec, 'grid'>): GridFrame {
  const g = gridOf(spec);
  const k = g / CREATURE_SIZE;
  return { k, mid: g / 2, feet: g - 2, u: (n: number) => Math.round(n * k) };
}

export interface Anchors {
  headCx: number;
  headCy: number;
  headRx: number;
  headRy: number;
  bodyCx: number;
  bodyCy: number;
  bodyRx: number;
  bodyRy: number;
  feetY: number;
  /** Which side is "back" for one-sided features (tail, crest sweep). */
  dir: 1 | -1;
  /** Face visible, and how far toward the side (0 front … 1 side). */
  face: number;
  back: boolean;
  plan: BodyPlan;
  /** Every head of a many-headed species, the main one (at headCx, headCy) first. */
  heads?: HeadSlot[];
  /** The serpent plan's discs and head, already laid out for this angle and step. */
  serpent?: SerpentLayout;
}

function anchors(angle: DrawnAngle, pose: ChaoPose, spec: CreatureSpec): Anchors {
  const g = gridFrame(spec);
  const { k, u } = g;
  const s = spec.size * k;
  // Ghosts ride above the ground row; the world's shadow stays on the ground under them.
  const feetY = g.feet + pose.lift * k - (spec.gen1b?.includes('float') ? GHOST_LIFT * k : 0);
  const face = angle === 'front' ? 0 : angle === 'frontQuarter' ? 0.5 : angle === 'side' ? 1 : 0;
  const back = angle === 'back' || angle === 'backQuarter';
  const dir: 1 | -1 = -1;
  const base0 = { angle, feetY, face, back, dir, k, mid: g.mid, u };
  let headRx = Math.round(7 * s);
  let headRy = Math.round(6.5 * s * pose.squash);
  let bodyRx = Math.round(5.5 * s);
  let bodyRy = Math.round(5 * s * pose.squash);
  let headCy: number;
  let bodyCy: number;
  switch (spec.plan) {
    case 'quad':
    case 'fish':
      return kitAnchors(spec.plan, spec, pose, base0);
    case 'bird':
      return birdAnchors(spec, pose, base0);
    case 'round':
      headRx = Math.round(9 * s);
      headRy = Math.round(8.5 * s * pose.squash);
      bodyRx = 0;
      bodyRy = 0;
      headCy = feetY - headRy - (spec.legs === 'none' ? 0 : u(2)) + pose.headDrop;
      bodyCy = headCy + headRy - u(2);
      break;
    case 'tall':
      headRx = Math.round(6 * s);
      headRy = Math.round(5 * s * pose.squash);
      bodyRx = Math.round(6.5 * s);
      bodyRy = Math.round(8 * s * pose.squash);
      // A long neck (grid 48): the torso gives up height, the head keeps its place.
      bodyRy -= neckPx(spec) + headroomPx(spec);
      bodyCy = feetY - bodyRy + u(1) - (spec.legs === 'none' ? 0 : u(1));
      headCy = bodyCy - bodyRy - headRy + u(3) + pose.headDrop - 2 * neckPx(spec);
      break;
    case 'shell':
      headRx = Math.round(8 * s);
      headRy = Math.round(6 * s * pose.squash);
      bodyRx = 0;
      bodyRy = 0;
      headCy = feetY - headRy - u(1) + pose.headDrop;
      bodyCy = feetY - u(1);
      break;
    case 'serpent': {
      // The body chain sets the head and body anchors; see creature-serpent.ts.
      const l = serpentLayout(
        face,
        back,
        spec,
        feetY,
        pose.squash,
        pose.headDrop,
        pose.step ?? 0,
        g,
      );
      const b = serpentBodyAnchors(l);
      return {
        headCx: Math.round(l.headCx),
        headCy: Math.round(l.headCy),
        headRx: l.headRx,
        headRy: l.headRy,
        ...b,
        feetY,
        dir,
        face,
        back,
        plan: spec.plan,
        serpent: l,
      };
    }
    case 'slug':
      headRx = Math.round(9 * s);
      headRy = Math.round(5 * s * pose.squash);
      bodyRx = 0;
      bodyRy = 0;
      headCy = feetY - headRy + pose.headDrop;
      bodyCy = feetY;
      break;
    case 'stalk':
      headRx = Math.round(6.5 * s);
      headRy = Math.round(5.5 * s * pose.squash);
      bodyRx = Math.round(2.5 * s);
      bodyRy = Math.round(7 * s);
      bodyCy = feetY - bodyRy;
      headCy = bodyCy - bodyRy - headRy + u(3) + pose.headDrop;
      break;
    default: {
      // biped
      bodyCy =
        feetY - bodyRy + u(1) - (spec.legs === 'long' ? u(4) : spec.legs === 'none' ? 0 : u(1));
      headCy = bodyCy - bodyRy - headRy + u(3) + pose.headDrop;
    }
  }
  if (spec.girth) {
    bodyRx = Math.round(bodyRx * spec.girth);
    headRx = Math.round(headRx * (1 + (spec.girth - 1) * 0.6));
  }
  const headCx = g.mid + (angle === 'side' ? -u(1) : 0);
  const many = spec.heads && spec.heads.count > 1 ? spec.heads : null;
  if (many) {
    // Equal heads: shrink the main one to the shared size; the slots then place it.
    const k = headScale(many);
    headRx = Math.round(headRx * k);
    const tall = headTall(many);
    headRy = Math.round(tall ? headRx * tall * pose.squash : headRy * k);
    if (bodyRx === 0) headCy = feetY - headRy - (spec.legs === 'none' ? 0 : u(2)) + pose.headDrop;
  }
  const base: Anchors = {
    headCx,
    headCy,
    headRx,
    headRy,
    bodyCx: g.mid,
    bodyCy,
    bodyRx,
    bodyRy,
    feetY,
    dir,
    face,
    back,
    plan: spec.plan,
  };
  if (!many) return base;
  const heads = headSlots(base, many);
  const main = heads[0]!;
  return { ...base, headCx: main.x, headCy: main.y, heads };
}

// ---------- feature drawers ----------

function drawEars(pc: PixelCanvas, a: Anchors, spec: CreatureSpec): void {
  const col = spec.colors;
  const top = a.headCy - a.headRy;
  const lx = a.headCx - a.headRx + 2;
  const rx = a.headCx + a.headRx - 2;
  const both: Array<[number, number]> =
    a.face >= 1
      ? [[a.headCx - 2, top]]
      : [
          [lx, top + 1],
          [rx, top + 1],
        ];
  for (const [x, y] of both) {
    switch (spec.ears) {
      case 'tallPointed':
        pc.tri(x - 3, y + 2, x + 3, y + 2, x + (x < a.headCx ? -3 : 3), y - 9, col.body);
        pc.tri(
          x + (x < a.headCx ? -2 : 2),
          y - 5,
          x + (x < a.headCx ? -3 : 3),
          y - 9,
          x + (x < a.headCx ? -1 : 1),
          y - 7,
          col.outline,
        );
        break;
      case 'round':
        pc.disc(x, y - 1, 2.6, col.body);
        pc.px(x, y - 1, col.belly);
        break;
      case 'roundBig':
        pc.disc(x + (x < a.headCx ? -2 : 2), y - 2, 3.6, col.body);
        pc.disc(x + (x < a.headCx ? -2 : 2), y - 2, 1.8, col.belly);
        break;
      case 'prongs':
        pc.rect(x - 1, y - 7, 2, 8, col.accent);
        pc.rect(x - 2, y - 8, 4, 2, col.accent);
        break;
      case 'horns':
        pc.tri(x - 2, y + 2, x + 2, y + 2, x + (x < a.headCx ? -4 : 4), y - 6, col.accent);
        break;
      case 'fins':
        pc.tri(x - 1, y + 3, x + 1, y + 3, x + (x < a.headCx ? -5 : 5), y - 4, col.accent);
        pc.px(x + (x < a.headCx ? -3 : 3), y - 2, col.accent2);
        break;
      case 'catTips':
        pc.tri(x - 2, y + 2, x + 2, y + 2, x, y - 4, col.body);
        break;
      case 'stubs':
        pc.disc(x, y - 1, 1.6, col.body);
        break;
      default:
        break;
    }
  }
}

function drawCrest(pc: PixelCanvas, a: Anchors, spec: CreatureSpec): void {
  const col = spec.colors;
  const top = a.headCy - a.headRy;
  const cx = a.headCx;
  switch (spec.crest) {
    case 'horn':
      pc.tri(cx - 2, top + 2, cx + 2, top + 2, cx + 1, top - 7, col.accent2);
      break;
    case 'helmet':
      shadedBlob(
        pc,
        cx,
        top + 2,
        a.headRx - 1,
        4,
        col.accent2,
        shadeOf(col.accent2),
        lightOf(col.accent2),
      );
      pc.tri(cx - 2, top + 1, cx + 2, top + 1, cx, top - 6, col.accent);
      pc.px(cx, top - 4, lightOf(col.accent));
      pc.px(cx - a.headRx + 3, top + 3, col.outline);
      pc.px(cx + a.headRx - 3, top + 3, col.outline);
      break;
    case 'flame':
      pc.tri(cx - 4, top + 2, cx + 4, top + 2, cx, top - 7, col.accent);
      pc.tri(cx - 2, top + 1, cx + 2, top + 1, cx + 1, top - 4, col.accent2);
      pc.px(cx + 3, top - 3, col.accent);
      pc.px(cx - 3, top - 2, col.accent);
      break;
    case 'hair':
      shadedBlob(pc, cx, top + 2, a.headRx, 4, col.accent, shadeOf(col.accent), lightOf(col.accent));
      pc.rect(cx - a.headRx, top + 2, 3, a.headRy + 4, col.accent);
      pc.rect(cx + a.headRx - 3, top + 2, 3, a.headRy + 4, col.accent);
      pc.px(cx - 2, top - 1, col.accent2);
      break;
    case 'forelock':
      shadedBlob(pc, cx + 1, top + 1, 2.5, 2.5, col.body, col.shade, lightOf(col.body));
      pc.px(cx + 3, top - 1, col.body);
      pc.px(cx + 4, top - 2, lightOf(col.body));
      break;
    case 'spikesTop':
      for (const dx of [-4, 0, 4])
        pc.tri(cx + dx - 2, top + 2, cx + dx + 2, top + 2, cx + dx, top - 4, col.accent);
      break;
    case 'petals':
      for (const dx of [-6, -3, 0, 3, 6]) {
        pc.line(cx, top + 2, cx + dx, top - 5 + Math.abs(dx) / 2, col.accent);
        pc.disc(cx + dx, top - 5 + Math.abs(dx) / 2, 1.4, col.accent2);
      }
      break;
    case 'dome':
      shadedBlob(pc, cx, top + 3, a.headRx, 5, col.accent2, shadeOf(col.accent2), lightOf(col.accent2));
      pc.px(cx - 3, top + 2, col.accent);
      pc.px(cx + 3, top + 2, col.accent);
      break;
    case 'shellTop':
      for (const dx of [-5, -2, 1, 4])
        pc.tri(cx + dx - 2, top + 3, cx + dx + 2, top + 3, cx + dx, top - 1, col.belly);
      break;
    case 'bow':
      shadedBlob(pc, cx - 2, top, 1.6, 1.6, col.accent, shadeOf(col.accent), lightOf(col.accent));
      shadedBlob(pc, cx + 2, top, 1.6, 1.6, col.accent, shadeOf(col.accent), lightOf(col.accent));
      pc.px(cx, top, col.accent2);
      break;
    case 'antenna':
      pc.line(cx, top + 1, cx + 2, top - 5, col.body);
      pc.disc(cx + 2, top - 5, 1.2, col.accent);
      break;
    case 'twinHorns':
      pc.tri(cx - 5, top + 2, cx - 2, top + 2, cx - 6, top - 5, col.accent2);
      pc.tri(cx + 2, top + 2, cx + 5, top + 2, cx + 6, top - 5, col.accent2);
      break;
    default:
      break;
  }
}

function drawTail(pc: PixelCanvas, a: Anchors, spec: CreatureSpec, behind: boolean): void {
  const col = spec.colors;
  // Tails show behind the body from the front and in front from the back.
  if (behind === a.back) return;
  let x = a.back ? a.bodyCx + 1 : a.face >= 1 ? a.bodyCx - a.bodyRx - 1 : a.bodyCx + a.bodyRx - 1;
  let y = (a.plan === 'round' ? a.headCy + 2 : a.bodyCy) + 1;
  // LOOK-06: a quad's tail leaves the rump high (a dog's, a fox's) or low (a rat's, a slowpoke's).
  if (a.plan === 'quad')
    y = a.bodyCy + Math.round(a.bodyRy * (quadOf(spec).tailSet === 'low' ? 0.4 : -0.5));
  // LOOK-10: a round baby's flame curls out past the big head, so it shows from the front.
  if (spec.tail === 'flame' && a.plan === 'round' && a.face < 1 && !a.back) {
    x = a.headCx + a.headRx - 2;
    y = a.headCy + a.headRy - 1;
  }
  const d: 1 | -1 = a.face >= 1 ? -1 : 1;
  if (bigHas(spec, 'bigTail')) {
    drawBigTail(pc, a, spec, x, y, d);
    return;
  }
  switch (spec.tail) {
    case 'lightning': {
      const bx1 = x + d * 3 - (d < 0 ? 4 : 0);
      const bx2 = x + d * 5 - (d < 0 ? 3 : 0);
      pc.line(x, y, x + d * 3, y - 2, col.accent2);
      pc.rect(bx1, y - 7, 5, 5, col.accent2);
      pc.line(bx1, y - 7, bx1 + 3, y - 7, lightOf(col.accent2));
      pc.line(bx1 + 1, y - 3, bx1 + 4, y - 3, shadeOf(col.accent2));
      pc.rect(bx2, y - 10, 4, 4, col.accent2);
      pc.px(bx2, y - 10, lightOf(col.accent2));
      pc.px(x + d * 2, y - 1, col.outline);
      break;
    }
    case 'lightningCurl':
      pc.line(x, y, x + d * 6, y - 3, col.outline);
      pc.line(x + d * 6, y - 3, x + d * 7, y - 9, col.outline);
      shadedBlob(
        pc,
        x + d * 7,
        y - 10,
        2.5,
        2.5,
        col.accent2,
        shadeOf(col.accent2),
        lightOf(col.accent2),
      );
      pc.px(x + d * 7, y - 10, col.outline);
      break;
    case 'curl':
      pc.line(x, y, x + d * 3, y - 1, col.body);
      shadedBlob(pc, x + d * 4, y - 3, 1.8, 1.8, col.body, col.shade, lightOf(col.body));
      break;
    case 'ball':
      pc.line(x, y - 1, x + d * 4, y - 6, col.outline);
      shadedBlob(pc, x + d * 5, y - 8, 3.2, 3.2, col.body, col.shade, col.belly);
      pc.px(x + d * 4, y - 9, C.white);
      break;
    case 'stub':
      pc.tri(x, y - 2, x, y + 2, x + d * 4, y, col.body);
      break;
    case 'spiky':
      pc.line(x, y, x + d * 7, y - 2, col.body);
      for (let i = 1; i <= 6; i += 2) pc.px(x + d * i, y - 1, col.outline);
      pc.tri(x + d * 6, y - 4, x + d * 6, y, x + d * 9, y - 2, col.body);
      break;
    case 'flame':
      pc.line(x, y, x + d * 4, y - 3, col.body);
      pc.tri(x + d * 3, y - 1, x + d * 6, y - 1, x + d * 5, y - 8, col.accent);
      pc.px(x + d * 5, y - 5, col.accent2);
      break;
    case 'long':
      pc.line(x, y, x + d * 5, y + 1, col.body);
      pc.line(x + d * 5, y + 1, x + d * 9, y - 1, col.body);
      pc.px(x + d * 9, y - 1, col.shade);
      break;
    case 'club':
      pc.line(x, y, x + d * 5, y - 1, col.body);
      shadedBlob(pc, x + d * 6, y - 1, 2.2, 2.2, col.shade, shadeOf(col.shade), col.body);
      break;
    default:
      break;
  }
}

function drawWings(
  pc: PixelCanvas,
  a: Anchors,
  spec: CreatureSpec,
  pose: ChaoPose,
  behind: boolean,
): void {
  if (spec.wings === 'none' || spec.plan === 'bird') return;
  if (bigHas(spec, 'wingBones')) {
    drawBigWings(pc, a, spec, pose.wings === 1 ? 3 : 0, behind);
    return;
  }
  if (behind === a.back) return;
  const col = spec.colors;
  const raise = pose.wings === 1 ? 3 : 0;
  const y = a.headCy + a.headRy - 2 - raise;
  const size = spec.wings === 'bat' ? 7 : spec.wings === 'feather' ? 6 : 4;
  const wing = (cx: number, d: 1 | -1) => {
    if (spec.wings === 'bat') {
      pc.tri(cx, y + 2, cx + d * size, y - size, cx + d * (size + 2), y + 3, col.accent2);
      pc.line(cx + d * 2, y, cx + d * (size + 1), y + 2, col.outline);
    } else if (spec.wings === 'feather') {
      pc.tri(cx, y + 2, cx + d * size, y - size + 1, cx + d * (size + 2), y + 2, col.belly);
      pc.line(cx + d * 2, y + 1, cx + d * (size + 1), y + 1, col.accent);
    } else {
      pc.tri(cx, y + 2, cx + d * size, y - size, cx + d * (size + 1), y + 2, col.belly);
    }
  };
  if (a.face >= 1) wing(a.headCx - a.headRx + 1, -1);
  else if (a.back) {
    wing(a.headCx - 2, -1);
    wing(a.headCx + 2, 1);
  } else {
    wing(a.headCx - a.headRx + 1, -1);
    wing(a.headCx + a.headRx - 1, 1);
  }
}

function drawArmsLegs(pc: PixelCanvas, a: Anchors, spec: CreatureSpec, pose: ChaoPose): void {
  const col = spec.colors;
  if (spec.legs !== 'none' && !pose.waterline) {
    const yTop = a.bodyCy + a.bodyRy - 2;
    const len = spec.legs === 'long' ? 6 : 2;
    const step = pose.legs === 'stepA' ? -1 : pose.legs === 'stepB' ? 1 : 0;
    const spread = a.face >= 1 ? 2 : 4;
    for (const d of [-1, 1] as const) {
      const lx = a.bodyCx + d * spread - 1;
      const dy = pose.legs === 'tucked' ? 0 : step * d;
      pc.rect(lx, yTop, 2, len + 1 + dy, col.shade);
      pc.ellipse(lx + 1, a.feetY + dy, 2.5, 1.5, col.body);
    }
  }
  if (spec.arms === 'none') return;
  const sy = a.bodyCy - a.bodyRy + 2;
  const posePick = pose.arms;
  const hand = (sx: number, d: 1 | -1) => {
    let hx = sx + d * 2;
    let hy = sy + 3;
    if (posePick === 'up') {
      hx = sx + d * 3;
      hy = sy - 5;
    } else if (posePick === 'out') {
      hx = sx + d * 4;
      hy = sy;
    } else if (posePick === 'swingA') hy = sy + 1;
    else if (posePick === 'swingB') hy = sy + 4;
    // LOOK-08: a single metal arm (MetalGreymon): the creature's own left, on screen right
    // from the front, is a big steel fist; the other is a clawed arm.
    const one = spec.extras?.includes('metalArm');
    if (one && d === (a.back ? -1 : 1)) {
      pc.line(sx, sy, hx, hy, C.lilacGrey);
      pc.line(sx, sy + 1, hx, hy + 1, C.dusk);
      shadedBlob(pc, hx + d, hy, 3.2, 3.2, C.lilacGrey, C.dusk, C.pale, C.greyDeep);
      pc.px(hx + d - 1, hy - 1, C.white);
      pc.tri(hx, hy + 2, hx + d * 2, hy + 2, hx + d * 3, hy + 5, C.pale);
      return;
    }
    switch (one ? 'claws' : spec.arms) {
      case 'long':
        pc.line(sx, sy, hx + d, hy + 2, col.body);
        shadedBlob(pc, hx + d, hy + 2, 1.6, 1.6, col.body, col.shade, lightOf(col.body));
        break;
      case 'claws':
        if (bigHas(spec, 'clawArms')) {
          drawBigClaw(pc, a, spec, sx, sy, hx, hy, d);
          break;
        }
        pc.line(sx, sy, hx, hy, col.body);
        pc.tri(hx - 1, hy, hx + 1, hy, hx + d * 3, hy + 3, col.accent2);
        pc.tri(hx - 1, hy - 1, hx + 1, hy - 1, hx + d * 3, hy - 3, col.accent2);
        break;
      case 'boxing':
        pc.line(sx, sy, hx, hy, col.body);
        shadedBlob(pc, hx + d, hy, 2.4, 2.4, col.accent, shadeOf(col.accent), lightOf(col.accent));
        break;
      case 'metal':
        pc.line(sx, sy, hx, hy, col.body);
        shadedBlob(pc, hx + d, hy, 2.6, 2.6, C.lilacGrey, C.dusk, C.pale, C.greyDeep);
        pc.px(hx + d - 1, hy - 1, C.white);
        break;
      case 'tentacles':
        for (let i = 0; i < 2; i++)
          pc.line(sx, sy + i * 2, hx + d * (2 + i), hy + 3 + i, col.shade);
        break;
      default:
        pc.line(sx, sy, hx, hy, col.shade);
        pc.disc(hx, hy, 1.5, col.body);
    }
  };
  if (a.face >= 1) hand(a.bodyCx + 2, 1);
  else {
    hand(a.bodyCx - a.bodyRx + 1, -1);
    hand(a.bodyCx + a.bodyRx - 1, 1);
  }
}

function drawFace(pc: PixelCanvas, a: Anchors, spec: CreatureSpec, pose: ChaoPose): void {
  if (a.back) return;
  const col = spec.colors;
  const ey = a.headCy + (spec.plan === 'round' ? 0 : 1);
  const slit = spec.pupil === 'slit';
  const eyeAt = (cx: number, narrow: boolean) => {
    if (pose.eyes === 'closed' || spec.eyes === 'closed') {
      pc.line(cx - 1, ey + 1, cx + 1, ey + 1, col.eye);
      return;
    }
    if (pose.eyes === 'happy') {
      pc.px(cx - 1, ey + 1, col.eye);
      pc.px(cx, ey, col.eye);
      pc.px(cx + 1, ey + 1, col.eye);
      return;
    }
    if (pose.eyes === 'dizzy') {
      pc.px(cx - 1, ey - 1, col.eye);
      pc.px(cx + 1, ey + 1, col.eye);
      pc.px(cx + 1, ey - 1, col.eye);
      pc.px(cx - 1, ey + 1, col.eye);
      return;
    }
    switch (spec.eyes) {
      case 'big': {
        const rx = narrow ? 1 : 1.6;
        const ry = pose.eyes === 'half' ? 1.5 : 2.4;
        pc.ellipse(cx, ey, rx, ry, col.eye);
        // Iris, pupil and two glints on the fine grid.
        pc.ellipse(cx + 0.15, ey + 0.6, rx * 0.6, ry * 0.55, shadeOf(col.accent));
        pc.ellipse(cx + 0.15, ey + 0.8, rx * (slit ? 0.12 : 0.3), ry * (slit ? 0.5 : 0.3), col.eye);
        pc.ellipse(cx - (narrow ? 0.2 : 0.6), ey - 1.2, narrow ? 0.4 : 0.55, 0.7, C.white);
        pc.dot(cx + 0.5, ey + 1.1, C.white);
        break;
      }
      case 'cute': {
        const rx = narrow ? 0.9 : 1.3;
        pc.ellipse(cx, ey, rx, 1.8, col.eye);
        pc.ellipse(cx + 0.1, ey + 0.5, rx * 0.55, 1.0, shadeOf(col.accent));
        if (slit) pc.ellipse(cx + 0.1, ey + 0.5, 0.15, 0.85, col.eye);
        pc.ellipse(cx - 0.4, ey - 0.9, 0.45, 0.6, C.white);
        break;
      }
      case 'angry': {
        // A narrowed eye under a slanted brow, with an iris and a hard glint.
        const rx = narrow ? 1.1 : 1.7;
        pc.ellipse(cx, ey + 0.5, rx, 1.4, col.eye);
        pc.ellipse(cx + 0.2, ey + 0.7, rx * 0.55, 0.9, shadeOf(col.accent));
        pc.ellipse(cx + 0.2, ey + 0.8, rx * (slit ? 0.1 : 0.25), slit ? 0.8 : 0.5, col.eye);
        pc.dot(cx - 0.6, ey, C.white);
        pc.thinLine(cx - rx - 0.5, ey - 0.6, cx + rx * 0.6, ey - 1.6, col.outline);
        break;
      }
      case 'stalk':
        pc.line(cx, ey - 2, cx + (cx < a.headCx ? -1 : 1), ey - 6, col.body);
        pc.disc(cx + (cx < a.headCx ? -1 : 1), ey - 7, 1.6, C.white);
        pc.px(cx + (cx < a.headCx ? -1 : 1), ey - 7, col.eye);
        break;
      default:
        // Dot eyes: a small bead with a glint.
        pc.ellipse(cx + 0.5, ey + 1, 0.8, 1.1, col.eye);
        pc.dot(cx + 0.2, ey + 0.4, C.white);
    }
  };
  const spread = Math.round(a.headRx * 0.55);
  if (a.face >= 1) eyeAt(a.headCx + spread - 1, true);
  else if (a.face > 0) {
    eyeAt(a.headCx - 1, false);
    eyeAt(a.headCx + spread + 1, true);
  } else {
    eyeAt(a.headCx - spread, false);
    eyeAt(a.headCx + spread, false);
  }
  // Mouth.
  const mx = a.headCx + (a.face > 0 ? 2 : 0);
  const my = ey + 4;
  switch (pose.mouth) {
    case 'open':
      pc.rect(mx - 1, my, 3, 2, col.eye);
      break;
    case 'sad':
      pc.px(mx - 1, my + 1, col.eye);
      pc.px(mx, my, col.eye);
      pc.px(mx + 1, my + 1, col.eye);
      break;
    case 'flat':
      pc.px(mx - 1, my, col.eye);
      pc.px(mx, my, col.eye);
      break;
    case 'none':
      break;
    default:
      pc.px(mx - 1, my, col.eye);
      pc.px(mx + 1, my, col.eye);
      pc.px(mx, my + 1, col.eye);
  }
  if (spec.marks.includes('cheeks')) {
    pc.disc(a.headCx - spread - 2, ey + 3, 1.3, col.accent);
    if (a.face < 1) pc.disc(a.headCx + spread + 2, ey + 3, 1.3, col.accent);
  }
}

function drawMarks(pc: PixelCanvas, a: Anchors, spec: CreatureSpec): void {
  const col = spec.colors;
  const bodyTop = a.bodyCy - a.bodyRy;
  for (const m of spec.marks) {
    switch (m) {
      case 'belly':
        if (!a.back)
          pc.ellipse(
            a.bodyCx + (a.face > 0 ? 1 : 0),
            a.bodyCy + 1,
            Math.max(2, a.bodyRx - 2),
            Math.max(2, a.bodyRy - 2),
            col.belly,
          );
        break;
      case 'chest':
        if (!a.back)
          pc.ellipse(a.headCx, a.headCy + a.headRy - 2, Math.max(2, a.headRx - 3), 2.5, col.belly);
        break;
      case 'stripes':
        if (a.plan === 'quad') {
          // LOOK-39: tiger stripes on a four-legged body are short slashes down the flank and
          // back, not rings; from the front they stay off the head standing over the chest.
          for (let x = a.bodyCx - a.bodyRx + 2; x < a.bodyCx + a.bodyRx - 1; x += 3) {
            if (a.face < 1 && Math.abs(x - a.headCx) <= a.headRx) continue;
            pc.line(x, bodyTop + 1, x + 1, bodyTop + 3, col.outline);
          }
          break;
        }
        for (let y = bodyTop + 2; y < a.bodyCy + a.bodyRy - 1; y += 3) {
          pc.line(a.bodyCx - a.bodyRx + 1, y, a.bodyCx + a.bodyRx - 1, y, col.outline);
        }
        break;
      case 'zigzag':
        for (let y = a.headCy - 2; y < a.headCy + a.headRy - 1; y += 3) {
          pc.line(a.headCx - a.headRx + 2, y, a.headCx + a.headRx - 2, y + 1, col.accent);
        }
        break;
      case 'star':
        if (!a.back) {
          pc.px(a.headCx - 3, a.headCy + 3, col.accent);
          pc.px(a.headCx + 3, a.headCy + 2, col.accent2);
          pc.px(a.headCx, a.headCy + 5, col.accent);
        }
        break;
      case 'spots':
        // R0405: the seed line wears dark-green blotches, not single dots.
        if (spec.addons?.some((e) => e.kind === 'bulb' || e.kind === 'bud' || e.kind === 'bloom')) {
          for (const [dx, dy, r] of [
            [-4, -3, 1.6],
            [4, -1, 1.4],
            [-1, 4, 1.4],
            [3, 4, 1],
          ] as const)
            if (!a.back || dy < 3)
              pc.disc(a.headCx + dx * (a.face >= 1 ? 0.5 : 1), a.headCy + dy, r, C.forest);
          break;
        }
        pc.px(a.headCx - 3, a.headCy - 3, col.shade);
        pc.px(a.headCx + 4, a.headCy - 1, col.shade);
        pc.px(a.headCx + 1, a.headCy + 4, col.shade);
        break;
      case 'eyeMask':
        if (!a.back)
          pc.rect(a.headCx - a.headRx + 2, a.headCy - 1, a.headRx * 2 - 3, 3, col.accent);
        break;
      default:
        break;
    }
  }
}

function drawBody(pc: PixelCanvas, a: Anchors, spec: CreatureSpec, pose: ChaoPose): void {
  const col = spec.colors;
  const blob = (cx: number, cy: number, rx: number, ry: number) => {
    shadedBlob(pc, cx, cy, rx, ry, col.body, col.shade, lightOf(col.body), shadeOf(col.shade));
  };
  switch (spec.plan) {
    case 'quad':
    case 'fish':
      drawKitBody(pc, a, spec, pose);
      return;
    case 'bird':
      drawBirdBody(pc, a, spec, pose);
      return;
    case 'shell': {
      // Legs or tentacles under a domed shell, face below the rim.
      if (!pose.waterline) {
        for (const dx of [-5, -2, 1, 4])
          pc.line(
            a.headCx + dx,
            a.feetY - 3,
            a.headCx + dx + (dx < 0 ? -1 : 1),
            a.feetY,
            col.shade,
          );
      }
      shadedBlob(pc, a.headCx, a.headCy + 2, a.headRx - 1, 3, col.body, col.shade, lightOf(col.body));
      shadedBlob(
        pc,
        a.headCx,
        a.headCy - 1,
        a.headRx,
        a.headRy,
        col.accent,
        col.accent2,
        lightOf(col.accent),
        shadeOf(col.accent2),
      );
      if (spec.marks.includes('spots'))
        shadedBlob(
          pc,
          a.headCx,
          a.headCy - 1,
          a.headRx - 4,
          a.headRy - 4,
          col.accent2,
          shadeOf(col.accent2),
          col.accent,
        );
      return;
    }
    case 'serpent':
      if (a.serpent) drawSerpentBody(pc, a, spec, a.serpent, blob);
      return;
    case 'slug': {
      blob(a.headCx, a.headCy, a.headRx, a.headRy);
      pc.ellipse(a.headCx, a.headCy + a.headRy - 1, a.headRx, 1.5, col.shade);
      return;
    }
    case 'stalk': {
      if (spec.gen1b?.includes('seahorse')) {
        drawSeahorseBody(pc, a, spec);
        blob(a.headCx, a.headCy, a.headRx, a.headRy);
        return;
      }
      pc.rect(a.bodyCx - a.bodyRx, a.bodyCy - a.bodyRy, a.bodyRx * 2, a.bodyRy * 2, col.shade);
      pc.rect(
        a.bodyCx - a.bodyRx + 1,
        a.bodyCy - a.bodyRy,
        a.bodyRx * 2 - 2,
        a.bodyRy * 2,
        col.body,
      );
      pc.line(
        a.bodyCx - a.bodyRx + 1,
        a.bodyCy - a.bodyRy,
        a.bodyCx - a.bodyRx + 1,
        a.bodyCy + a.bodyRy - 1,
        lightOf(col.body),
      );
      pc.ellipse(a.bodyCx, a.feetY - 1, a.bodyRx + 3, 2, col.shade);
      blob(a.headCx, a.headCy, a.headRx, a.headRy);
      return;
    }
    default: {
      if (!pose.waterline) blob(a.bodyCx, a.bodyCy, a.bodyRx, a.bodyRy);
      else if (a.bodyRx > 0) pc.ellipse(a.bodyCx, a.bodyCy - 1, a.bodyRx, 2, col.body);
      blob(a.headCx, a.headCy, a.headRx, a.headRy);
    }
  }
}

/**
 * The Greymon line (a long snout under a skull helmet, or SkullGreymon's ribs) leans forward
 * over its legs; Charizard's snout alone does not. The 3D side reads the same test.
 */
export function leansForward(spec: CreatureSpec): boolean {
  const x = spec.extras ?? [];
  return x.includes('dinoSnout') && (x.includes('skullHelmet') || x.includes('ribs'));
}

/**
 * R0377: the Pixel lean. The 3D figure shears everything above the hips forward by
 * DINO_LEAN_DEG; a 32 px frame cannot take the full slope, so rows above the hips slide
 * toward the face (+x in the side and front quarter views) by `DINO_LEAN_PX.slope` design pixels per row (the full share from the
 * side, half from the quarter views including the back quarter, none head-on or from behind), in whole design pixels so the art stays
 * crisp, capped so the snout stays in the frame. The legs and feet stay planted.
 */
function leanPixels(pc: PixelCanvas, a: Anchors, angle: DrawnAngle): void {
  // The back quarter is drawn turned toward +x too (as the Keeper's lean reads it), so the
  // head goes the same way as in the front quarter, by half the side lean.
  const share = a.face >= 1 ? 1 : a.face > 0 || angle === 'backQuarter' ? 0.5 : 0;
  if (share === 0) return;
  const hip = a.bodyCy + Math.round(a.bodyRy * 0.4);
  const { width, data } = pc;
  for (let y = 0; y < hip; y++) {
    const n = Math.min(DINO_LEAN_PX.max, Math.round((hip - y) * DINO_LEAN_PX.slope * share));
    if (n === 0) continue;
    const by = n * PX;
    for (let r = y * PX; r < (y + 1) * PX; r++) {
      const row = data.slice(r * width, (r + 1) * width);
      for (let x = 0; x < width; x++) {
        const from = x - by;
        data[r * width + x] = from >= 0 && from < width ? row[from]! : 0;
      }
    }
  }
}

/**
 * Draw one frame of a species into a fresh grid×grid canvas (32×32 unless the spec asks for
 * the big grid), wearing `hat` when given (LOOK-61).
 */
export function drawCreature(
  angle: DrawnAngle,
  pose: ChaoPose,
  spec: CreatureSpec,
  hat: string | null = null,
): PixelCanvas {
  const pc = new PixelCanvas(gridOf(spec), gridOf(spec));
  const a = anchors(angle, pose, spec);
  drawExtras(pc, a, spec, pose, true);
  drawWings(pc, a, spec, pose, true);
  drawTail(pc, a, spec, true);
  drawKitExtras(pc, a, spec, true);
  drawGen1b(pc, a, spec, pose, 'behind');
  const face = (at: Anchors, sub: CreatureSpec) => drawFace(pc, at, sub, pose);
  drawHeads(pc, a, spec, pose, false, face);
  if (spec.plan === 'biped' || spec.plan === 'tall' || spec.plan === 'round')
    drawArmsLegs(pc, a, spec, pose);
  drawNeck(pc, a, spec);
  drawBody(pc, a, spec, pose);
  drawMarks(pc, a, spec);
  drawGen1b(pc, a, spec, pose, 'mid');
  drawEars(pc, a, spec);
  drawCrest(pc, a, spec);
  drawFace(pc, a, spec, pose);
  if (bigHas(spec, 'whiskers')) drawWhiskers(pc, a, spec);
  drawKitExtras(pc, a, spec, false);
  drawWings(pc, a, spec, pose, false);
  drawTail(pc, a, spec, false);
  drawGen1b(pc, a, spec, pose, 'front');
  drawHeads(pc, a, spec, pose, true, face);
  drawExtras(pc, a, spec, pose, false);
  // LOOK-61: the shop hats sit on any line's head, from the same anchors as the Chao's.
  if (hat && !hat.startsWith('look-') && !pose.waterline)
    drawHat(pc, angle, { ...a, legLength: 0 }, hat);
  if (pose.waterline) {
    const { u } = gridFrame(spec);
    pc.line(a.headCx - u(8), a.bodyCy - 1, a.headCx + u(8), a.bodyCy - 1, C.shallows);
  }
  // The love pose's rosy cheeks, on the face side of the head.
  if (pose.blush && angle !== 'back' && angle !== 'backQuarter') {
    const cy = a.headCy + 2;
    if (angle !== 'side') pc.ellipse(a.headCx - a.headRx + 2.2, cy, 1.1, 0.65, C.blush);
    pc.ellipse(a.headCx + a.headRx - 2.2, cy, 1.1, 0.65, C.blush);
  }
  if (leansForward(spec)) leanPixels(pc, a, angle);
  pc.finish(spec.colors.outline, [spec.colors.eye, C.white]);
  drawGas(pc, a, spec);
  return pose.spin ? pc.rotatedQuarter(pose.spin) : pc;
}

/** LOOK-45: a hopper's walk, six frames: landed flat, crouch, up, apex, falling, touching down. */
const HOP_FRAMES: readonly { lift: number; squash: number }[] = [
  { lift: 0, squash: 0.8 },
  { lift: -1, squash: 0.95 },
  { lift: -3, squash: 1.12 },
  { lift: -3, squash: 1.1 },
  { lift: -2, squash: 1.02 },
  { lift: 0, squash: 0.88 },
];

function clipPose(spec: CreatureSpec, clip: ClipName, f: number): ChaoPose {
  const pose = poseFor(clip, f);
  if (clip !== 'walk' || spec.move !== 'hop') return pose;
  const h = HOP_FRAMES[f % HOP_FRAMES.length]!;
  return { ...pose, ...h, legs: 'tucked', arms: 'down', rock: 0 };
}

/** Every clip at every drawn angle, baked into one sheet, with the same keys as the Chao. */
export function buildCreatureSheet(spec: CreatureSpec, hat: string | null = null): SpriteSheet {
  // Each sheet has one cell size; a big-grid species gets 96 px cells on its own sheet, and
  // the mega-atlas shelf-packs sheets of any size side by side (LOOK-43).
  const atlas = new AtlasBuilder(gridOf(spec), gridOf(spec), 10);
  for (const clip of Object.keys(CLIPS) as ClipName[]) {
    for (const angle of isBattleClip(clip) ? BATTLE_CLIP_ANGLES : DRAWN_ANGLES) {
      for (let f = 0; f < CLIPS[clip].frames; f++) {
        atlas.add(
          frameKey(clip, angle, f),
          drawCreature(angle, clipPose(spec, clip, f), spec, hat),
        );
      }
    }
  }
  const base = poseFor('idle', 0);
  for (const angle of DRAWN_ANGLES) {
    atlas.add(
      frameKey('dizzy', angle, 0),
      drawCreature(angle, { ...base, eyes: 'dizzy', mouth: 'sad', headDrop: 1 }, spec, hat),
    );
    atlas.add(
      frameKey('surprised', angle, 0),
      drawCreature(
        angle,
        { ...base, eyes: 'wide', mouth: 'open', lift: -1, arms: 'up' },
        spec,
        hat,
      ),
    );
    atlas.add(
      frameKey('held', angle, 0),
      drawCreature(
        angle,
        { ...base, eyes: 'wide', mouth: 'flat', legs: 'tucked', arms: 'out' },
        spec,
        hat,
      ),
    );
    // LOOK-50: held by affection: a hug, a two-frame dangle, a two-frame flail.
    for (const [name, f, pose] of HELD_POSES)
      atlas.add(frameKey(name, angle, f), drawCreature(angle, pose, spec, hat));
  }
  return atlas.build();
}
