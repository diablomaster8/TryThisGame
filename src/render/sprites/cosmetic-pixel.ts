import { cosmetic, eggshellColour, type CosmeticColour, type PxOp } from '../../config/cosmetics';
import type { DrawnAngle } from './angles';
import { eggPalette } from './egg-palette';
import type { SpriteLayout } from './layout';
import { C, lightOf, shadeOf } from './palette';
import type { PixelCanvas } from './pixel-canvas';

/**
 * Draws a registry wearable (`config/cosmetics.ts`) from its pixel shape list, so a new hat
 * needs no drawing code. Layers: `behind` is the back slot seen from the front (drawn
 * before the body, which hides its middle), `body` goes over the body (the swim ring), and
 * `over` is the hat pass: the hat, face and neck slots, and the back slot seen from behind.
 */
export type CosmeticLayer = 'behind' | 'body' | 'over';

const BACK_VIEW = new Set<DrawnAngle>(['back', 'backQuarter']);

/** Which layer a slot draws in, for one angle. */
function layerOf(slot: string, angle: DrawnAngle): CosmeticLayer {
  if (slot === 'back') return BACK_VIEW.has(angle) ? 'over' : 'behind';
  if (slot === 'body') return 'body';
  return 'over';
}

/** True when `id` is a registry wearable this drawer draws (not a hand-drawn one). */
export function drawsCosmetic(id: string): boolean {
  const c = cosmetic(id);
  return !!c && !c.bespoke && !!c.px;
}

export function drawCosmetic(
  pc: PixelCanvas,
  angle: DrawnAngle,
  L: SpriteLayout,
  id: string,
  layer: CosmeticLayer,
): void {
  const c = cosmetic(id);
  // R0413: a costume's head parts (antennae, hood, helmet) go on in the hat pass.
  if (c?.slot === 'body' && c.head && layer === 'over') {
    const side = angle === 'side' ? -1 : 0;
    const col = (k: CosmeticColour): number => C[k as keyof typeof C];
    for (const op of c.head) drawOp(pc, op, L.headCx + side, L.headCy - L.headRy, col);
  }
  if (!c || c.bespoke || !c.px || layerOf(c.slot, angle) !== layer) return;
  if (c.slot === 'face' && BACK_VIEW.has(angle)) return; // the face is not seen from behind
  const ops = BACK_VIEW.has(angle)
    ? (c.pxBack ?? c.px)
    : angle === 'side' && c.pxSide
      ? c.pxSide
      : c.px;
  const side = angle === 'side' ? -1 : 0;
  // R0400: a face item is drawn around both eyes (at -4 and +4); the side view has the one
  // eye at +4 and the three-quarter view eyes at -1 and +5, so it keeps the right half there.
  const faceOps =
    c.slot === 'face' &&
    !(angle === 'side' && c.pxSide) &&
    (angle === 'side' || angle === 'frontQuarter');
  const [ax, ay] =
    c.slot === 'hat'
      ? [L.headCx + side, L.headCy - L.headRy]
      : c.slot === 'face'
        ? [L.headCx + (angle === 'frontQuarter' ? 1 : 0), L.headCy]
        : c.slot === 'neck'
          ? [L.headCx, L.headCy + L.headRy]
          : [L.bodyCx, L.bodyCy];
  const shell = eggshellColour(id);
  const egg = shell ? eggPalette(shell) : null;
  const col = (k: CosmeticColour): number => {
    if (k.startsWith('egg.')) {
      const pal = egg ?? eggPalette('plain');
      return pal[k.slice(4) as 'shell' | 'shade' | 'cap' | 'spot'];
    }
    return C[k as keyof typeof C];
  };
  for (const op of ops)
    if (!faceOps || angle !== 'side' || opCx(op) >= 1) drawOp(pc, op, ax, ay, col);
}

/** An op's centre x, for keeping the right half of a face item in the side view. */
function opCx(op: PxOp): number {
  switch (op[0]) {
    case 'rect':
      return op[1] + op[3] / 2;
    case 'line':
      return (op[1] + op[3]) / 2;
    case 'tri':
      return (op[1] + op[3] + op[5]) / 3;
    default:
      return op[1];
  }
}

function shadedEllipse(
  pc: PixelCanvas,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  base: number,
): void {
  const shade = shadeOf(base);
  const deep = shadeOf(shade);
  const light = lightOf(base);
  pc.ellipse(cx, cy, rx, ry, deep);
  if (rx >= 1.5 && ry >= 1.5)
    pc.ellipse(cx - 0.35, cy - 0.35, Math.max(0.5, rx - 0.45), Math.max(0.5, ry - 0.45), shade);
  if (rx >= 1.2 && ry >= 1.2)
    pc.ellipse(cx - 0.55, cy - 0.55, Math.max(0.5, rx - 0.9), Math.max(0.5, ry - 0.9), base);
  if (rx >= 2.8 && ry >= 2.2) {
    pc.ellipse(
      cx - rx * 0.34,
      cy - ry * 0.34,
      Math.max(0.8, rx * 0.28),
      Math.max(0.6, ry * 0.24),
      light,
    );
    if (rx >= 3.5 && ry >= 2.5) pc.px(cx - rx * 0.38, cy - ry * 0.38, lightOf(light));
  } else if (rx >= 1.5 && ry >= 1.5) {
    pc.px(cx - rx * 0.3, cy - ry * 0.3, light);
  }
}

function shadedRect(pc: PixelCanvas, x: number, y: number, w: number, h: number, base: number): void {
  pc.rect(x, y, w, h, base);
  const shade = shadeOf(base);
  const light = lightOf(base);
  pc.line(x + 1, y + h - 1, x + w - 1, y + h - 1, shade);
  pc.line(x + w - 1, y + 1, x + w - 1, y + h - 1, shade);
  pc.line(x, y, x + Math.max(1, w - 2), y, light);
  pc.line(x, y, x, y + Math.max(1, h - 2), light);
  if (w >= 6 && h >= 5) pc.px(x + 1, y + 1, lightOf(light));
}

function drawOp(
  pc: PixelCanvas,
  op: PxOp,
  x: number,
  y: number,
  col: (k: CosmeticColour) => number,
): void {
  switch (op[0]) {
    case 'ellipse': {
      const base = col(op[5]);
      if (op[3] >= 2 && op[4] >= 1.5) shadedEllipse(pc, x + op[1], y + op[2], op[3], op[4], base);
      else pc.ellipse(x + op[1], y + op[2], op[3], op[4], base);
      return;
    }
    case 'rect': {
      const base = col(op[5]);
      if (op[3] >= 4 && op[4] >= 3) shadedRect(pc, x + op[1], y + op[2], op[3], op[4], base);
      else pc.rect(x + op[1], y + op[2], op[3], op[4], base);
      return;
    }
    case 'tri':
      pc.tri(x + op[1], y + op[2], x + op[3], y + op[4], x + op[5], y + op[6], col(op[7]));
      return;
    case 'disc': {
      const base = col(op[4]);
      if (op[3] >= 1.5) shadedEllipse(pc, x + op[1], y + op[2], op[3], op[3], base);
      else pc.disc(x + op[1], y + op[2], op[3], base);
      return;
    }
    case 'px':
      pc.px(x + op[1], y + op[2], col(op[3]));
      return;
    case 'line':
      pc.line(x + op[1], y + op[2], x + op[3], y + op[4], col(op[5]));
      return;
  }
}
