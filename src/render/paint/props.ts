import { Rng } from '../../sim/rng';
import { groundShadow, stamp } from './buildings';
import { fbm, ridged, vnoise } from './noise';
import { hex, mix, Raster, shade, type RGB } from './raster';

/**
 * Painted props: trees that grow by recursive branching with noise-cut canopies,
 * bushes, rocks, logs, fence posts, lantern posts and the well. Each paints into a
 * raster whose mask becomes the sprite's alpha.
 */
export const LEAF: RGB[] = [
  '#1b4322',
  '#27602c',
  '#357f36',
  '#4a9c42',
  '#68b94f',
  '#8fd262',
  '#b9e884',
].map(hex);

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

interface Branch {
  x: number;
  y: number;
  angle: number;
  len: number;
  width: number;
  depth: number;
}

/** A tree: branches from the seed, then leaf clouds hung on the twigs. `size` scales everything. */
export function tree(
  r: Raster,
  rng: Rng,
  x: number,
  base: number,
  size: number,
  tones = LEAF,
): void {
  groundShadow(r, x + 2, base - 2, Math.round(18 * size), Math.round(5 * size), Math.round(x + base));
  const tips: Array<[number, number, number]> = [];
  const twigs: Array<[number, number, number, number]> = [];
  const queue: Branch[] = [
    {
      x,
      y: base,
      angle: -Math.PI / 2 + rng.float(-0.08, 0.08),
      len: 38 * size,
      width: 5.2 * size,
      depth: 0,
    },
  ];
  while (queue.length > 0) {
    const b = queue.shift()!;
    const segs = 6;
    let cx = b.x;
    let cy = b.y;
    let ang = b.angle;
    for (let i = 0; i < segs; i++) {
      ang += rng.float(-0.12, 0.12) + (fbm(cx / 20, cy / 20, 2, 22) - 0.5) * 0.25;
      const nx = cx + Math.cos(ang) * (b.len / segs);
      const ny = cy + Math.sin(ang) * (b.len / segs);
      const w = Math.max(0.6, b.width * (1 - (i / segs) * 0.35));
      const n = Math.ceil(Math.hypot(nx - cx, ny - cy));
      for (let k = 0; k <= n; k++) {
        const px = cx + ((nx - cx) * k) / n;
        const py = cy + ((ny - cy) * k) / n;
        const bark = ridged(px / 6, py / 6, 3, 23);
        const lit = Math.cos(ang + Math.PI / 2) * 0.5 + 0.5;
        const c = mix(mix(hex('#3b2414'), hex('#7a4f2d'), bark), hex('#9a6a3c'), lit * 0.35);
        stamp(r, px, py, w, c);
        if (w > 1.5) r.set(px - w * 0.6, py, shade(c, 0.7), 0.6);
      }
      cx = nx;
      cy = ny;
    }
    if (b.depth >= 5 || b.width < 0.8) {
      tips.push([cx, cy, b.depth]);
      continue;
    }
    twigs.push([cx, cy, b.width, b.depth]);
    const kids = b.depth < 2 ? 2 + (rng.chance(0.5) ? 1 : 0) : 2;
    for (let k = 0; k < kids; k++) {
      const spread = 0.35 + rng.float(0, 0.45);
      const dir = kids === 2 ? (k === 0 ? -spread : spread) : (k - 1) * spread;
      queue.push({
        x: cx,
        y: cy,
        angle: ang + dir + rng.float(-0.1, 0.1),
        len: b.len * rng.float(0.62, 0.8),
        width: b.width * rng.float(0.55, 0.72),
        depth: b.depth + 1,
      });
    }
  }
  const cloud = [
    ...tips.map(([tx, ty]) => [tx, ty, 16 * size] as const),
    ...twigs.filter((t) => t[3] >= 3).map(([tx, ty]) => [tx, ty, 11 * size] as const),
  ];
  const minY = Math.min(...cloud.map((c) => c[1]));
  const maxY = Math.max(...cloud.map((c) => c[1]));
  // Pass 1: cohesive volumetric foliage mass (no Swiss-cheese gaps inside the crown).
  for (const [cx, cy, rad] of cloud) {
    const dabs = Math.round(rad * rad * 1.15);
    for (let i = 0; i < dabs; i++) {
      const a = rng.float(0, Math.PI * 2);
      const d = Math.sqrt(rng.float(0, 1)) * rad;
      const px = cx + Math.cos(a) * d;
      const py = cy + Math.sin(a) * d * 0.88;
      if (d / rad > 0.78 + (fbm(px / 9, py / 9, 3, 24) - 0.5) * 0.35) continue;
      const height = 1 - (py - minY) / Math.max(1, maxY - minY);
      const lightness = clamp01(
        0.16 +
          height * 0.48 +
          (fbm(px / 6, py / 6, 2, 25) - 0.5) * 0.45 -
          (Math.cos(a) * d) / (rad * 3.5),
      );
      const k = Math.min(tones.length - 1, Math.floor(lightness * tones.length));
      r.ellipse(px, py, 1.8 + rng.float(0, 0.9), 1.5 + rng.float(0, 0.5), tones[k]!, 0.95);
    }
  }
  // Pass 2: crisp top-left sunlit leaf clusters so the crown reads as rounded 3D lobes.
  for (const [cx, cy, rad] of cloud) {
    const hx = cx - rad * 0.2;
    const hy = cy - rad * 0.24;
    const hRad = rad * 0.65;
    const clusters = Math.round(hRad * hRad * 0.45);
    for (let i = 0; i < clusters; i++) {
      const a = rng.float(0, Math.PI * 2);
      const d = Math.sqrt(rng.float(0, 1)) * hRad;
      const px = hx + Math.cos(a) * d;
      const py = hy + Math.sin(a) * d * 0.85;
      if (d / hRad > 0.74 + (fbm(px / 7, py / 7, 2, 26) - 0.5) * 0.32) continue;
      const height = 1 - (py - minY) / Math.max(1, maxY - minY);
      const lightness = clamp01(
        0.48 +
          height * 0.46 +
          (fbm(px / 5, py / 5, 2, 29) - 0.5) * 0.35 -
          (Math.cos(a) * d) / (hRad * 4),
      );
      const k = Math.min(tones.length - 1, Math.max(2, Math.floor(lightness * tones.length)));
      r.ellipse(px, py, 1.5 + rng.float(0, 0.7), 1.2 + rng.float(0, 0.4), tones[k]!, 0.95);
    }
  }
}

export function bush(r: Raster, rng: Rng, x: number, base: number, s = 1, tones = LEAF): void {
  groundShadow(r, x + 1, base - 1, Math.round(16 * s), Math.round(4 * s), Math.round(x + 17));
  for (let i = 0; i < 1600 * s; i++) {
    const a = rng.float(0, Math.PI * 2);
    const d = Math.sqrt(rng.float(0, 1)) * 22 * s;
    const px = x + Math.cos(a) * d;
    const py = base - 11 * s + Math.sin(a) * d * 0.6;
    if (d / (22 * s) > 0.78 + (fbm(px / 8, py / 8, 3, 27) - 0.5) * 0.36) continue;
    const lightness = clamp01(
      0.38 -
        (Math.sin(a) * d) / (28 * s) -
        (Math.cos(a) * d) / (50 * s) +
        (fbm(px / 5, py / 5, 2, 28) - 0.5) * 0.48,
    );
    const k = Math.min(tones.length - 1, Math.floor(lightness * tones.length));
    r.ellipse(px, py, 1.6 + rng.float(0, 0.7), 1.2 + rng.float(0, 0.4), tones[k]!, 0.95);
  }
  for (let i = 0; i < 6; i++) {
    const px = x + rng.float(-16, 16) * s;
    const py = base - 12 * s + rng.float(-8, 4) * s;
    r.disc(px, py, 1.5, hex('#e04a6a'));
    r.set(px - 1, py - 1, hex('#ff9ab8'));
  }
}

/** A rock: a blob displaced by ridged noise, 4-plane faceted shading, mossy below. */
export function rock(r: Raster, x: number, y: number, rx: number, ry: number, salt: number): void {
  for (let yy = -ry - 4; yy <= ry + 4; yy++) {
    for (let xx = -rx - 4; xx <= rx + 4; xx++) {
      const a = Math.atan2(yy / ry, xx / rx);
      const disp = (fbm(Math.cos(a) * 2 + salt, Math.sin(a) * 2, 3, salt) - 0.5) * 0.55;
      const rr = Math.hypot(xx / rx, yy / ry) - disp;
      if (rr > 1) continue;
      const crease = ridged(xx / 5 + salt, yy / 5, 3, salt + 1);
      // 4-plane faceted shading: top-left sunlit, upper-mid, lower-mid, cool shadow base.
      const litRaw = clamp01(0.62 - (xx / rx) * 0.34 - (yy / ry) * 0.48);
      const plane = litRaw > 0.72 ? 1.0 : litRaw > 0.48 ? 0.68 : litRaw > 0.25 ? 0.36 : 0.1;
      let c = mix(hex('#444056'), hex('#b4aebf'), plane);
      if (crease > 0.78) c = mix(c, hex('#2b2440'), 0.65);
      if (fbm(xx / 4, yy / 4, 2, salt + 2) > 0.6 && yy > 0) c = mix(c, hex('#4f8a3a'), 0.58);
      r.set(x + xx, y + yy, c);
    }
  }
}

/** A fallen log with bark grain and a cut end. */
export function log(r: Raster, x: number, y: number, len: number, salt: number): void {
  const rad = 6;
  for (let yy = -rad; yy <= rad; yy++) {
    for (let xx = 0; xx <= len; xx++) {
      const bend = Math.sin((xx / len) * Math.PI) * 1.5;
      const edge = Math.abs(yy - bend) / rad;
      if (edge > 1 + (vnoise(xx / 6, 0, salt) - 0.5) * 0.2) continue;
      const g = ridged(xx / 5, yy / 2, 2, salt + 1);
      let c = mix(hex('#4a2e18'), hex('#8a5a32'), g);
      c = shade(c, 0.7 + (1 - edge) * 0.4);
      if (fbm(xx / 5, yy / 3, 2, salt + 2) > 0.68 && yy > 0) c = mix(c, hex('#5f8a3a'), 0.5);
      r.set(x + xx, y + yy, c);
    }
  }
  for (let yy = -rad + 1; yy <= rad - 1; yy++) {
    for (let xx = 0; xx <= 4; xx++) {
      const d = Math.hypot(xx / 4, yy / (rad - 1));
      if (d > 1) continue;
      r.set(
        x + len + xx,
        y + yy,
        mix(hex('#d9a76a'), hex('#8a5a32'), Math.abs(Math.sin(d * 9)) * 0.5),
      );
    }
  }
  // Small shelf fungi and heartwood center dot on the cut end.
  r.set(x + len + 2, y, hex('#6a4525'));
  for (const fx of [x + Math.round(len * 0.32), x + Math.round(len * 0.68)]) {
    r.rect(fx - 2, y - 3, 4, 2, hex('#efe6d2'));
    r.set(fx - 1, y - 3, hex('#fff6e8'));
  }
}

export function fencePost(r: Raster, rng: Rng, x: number, base: number): void {
  const lean = rng.float(-1.5, 1.5);
  for (let i = 0; i < 22; i++) {
    const g = ridged(x / 3, (base - i) / 5, 2, 51);
    stamp(
      r,
      x + (lean * i) / 22,
      base - i,
      2,
      mix(hex('#6a4525'), hex('#d9a76a'), g * 0.8 - i / 60),
    );
  }
  // Crisp sunlit top cap and grounded base shadow on the fence post.
  r.rect(Math.round(x + lean) - 1, base - 23, 3, 1, hex('#f0cc8e'));
  r.ellipse(x, base, 3, 1, hex('#24481f'), 0.45);
  // A short rail stub each side, so posts in a row read as a fence.
  for (const ry of [base - 15, base - 7]) {
    for (let xx = -7; xx <= 7; xx++) {
      const g = ridged((x + xx) / 5, ry / 2, 2, 52);
      r.set(x + xx, ry, mix(hex('#8a5a32'), hex('#e0b070'), g));
      r.set(x + xx, ry + 1, mix(hex('#6a4525'), hex('#b4884a'), g));
    }
  }
}

export function lanternPost(r: Raster, x: number, base: number, lit: boolean): void {
  if (lit) {
    const was = r.tracking;
    r.tracking = false;
    r.disc(x, base - 34, 8, hex('#ffe07a'), 0.22);
    r.tracking = was;
  }
  // Crisp straight iron post with a subtle highlight edge and base plinth.
  r.rect(x - 2, base - 3, 5, 3, hex('#2b2440'));
  r.rect(x - 1, base - 32, 3, 30, hex('#2b2440'));
  r.rect(x - 1, base - 32, 1, 29, hex('#4a4063'));
  // Cross-arm bracket under the lantern housing.
  r.rect(x - 4, base - 30, 9, 2, hex('#2b2440'));
  r.rect(x - 5, base - 39, 11, 10, hex('#2b2440'));
  // Lit: a bright glass with a white core and a flame bead. Out: dull cold glass with a
  // dark wick (H3), so a lamp that has gone out reads as out by shape and brightness.
  r.rect(x - 4, base - 38, 9, 8, lit ? hex('#fff1b8') : hex('#7d869c'));
  if (lit) {
    r.rect(x - 2, base - 37, 5, 6, hex('#fffbe6'));
    r.rect(x - 1, base - 36, 3, 3, hex('#ffd25a'));
  } else {
    r.rect(x, base - 37, 1, 5, hex('#3a3646'));
  }
  r.tri(x - 7, base - 39, x + 8, base - 39, x + 0.5, base - 45, hex('#2b2440'));
  r.rect(x, base - 46, 1, 2, hex('#4a4063'));
}

export function well(r: Raster, x: number, y: number): void {
  groundShadow(r, x + 3, y + 3, 22, 5, 53);
  for (let yy = -14; yy <= 4; yy++) {
    for (let xx = -17; xx <= 17; xx++) {
      const a = Math.atan2(yy / 7, xx / 16);
      const disp = (fbm(Math.cos(a) * 2 + 3, Math.sin(a) * 2, 2, 54) - 0.5) * 0.3;
      const rr = Math.hypot(xx / 16, (yy + 4) / 7) - disp;
      if (rr > 1) continue;
      const inner = Math.hypot(xx / 10, (yy + 6) / 4);
      if (inner < 1) {
        r.set(x + xx, y + yy, mix(hex('#121a30'), hex('#2b3f6a'), fbm(xx / 4, yy / 4, 2, 55)));
        continue;
      }
      const cell = Math.floor((xx + 40) / 6) + Math.floor((yy + 20) / 4) * 13;
      const edge = ridged(xx / 3, yy / 3, 2, 56) > 0.8;
      let c = mix(hex('#6f6f7a'), hex('#b4b4bf'), vnoise(cell, 4, 57));
      if (edge) c = hex('#45454f');
      if (yy > 0) c = shade(c, 0.75);
      if (yy > 1 && fbm(xx / 3, yy / 3, 2, 62) > 0.64) c = mix(c, hex('#4f8a3a'), 0.55);
      r.set(x + xx, y + yy, c);
    }
  }
  // Water specular glint inside the well basin.
  r.set(x - 3, y - 6, hex('#9fd8f5'));
  r.set(x - 2, y - 6, hex('#dff4ff'));
  for (const px of [x - 12, x + 10]) {
    for (let i = 0; i < 28; i++) {
      stamp(
        r,
        px + (vnoise(i / 9, px, 58) - 0.5) * 1.5,
        y - 8 - i,
        1.4,
        mix(hex('#4a2e18'), hex('#8a5a32'), ridged(px, i / 3, 2, 59)),
      );
    }
  }
  for (let y2 = y - 42; y2 < y - 28; y2++) {
    const half = 4 + ((y2 - (y - 42)) / 14) * 16;
    for (let x2 = x - half; x2 <= x + half; x2++) {
      const g = fbm(x2 / 3, y2 / 2, 2, 60);
      r.set(
        x2,
        y2 + (vnoise(x2 / 6, 7, 61) - 0.5) * 2,
        mix(hex('#8a3a2a'), hex('#d9674f'), g * (x2 < x ? 1 : 0.6)),
      );
    }
  }
  r.rect(x - 1, y - 30, 2, 14, hex('#4a3018'));
  r.rect(x - 4, y - 18, 8, 6, hex('#8a5a32'));
  r.rect(x - 4, y - 18, 8, 1, hex('#d9a76a'));
  r.rect(x - 4, y - 15, 8, 1, hex('#3a3a46'));
}
