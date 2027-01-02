import { CanvasTexture, NearestFilter, SRGBColorSpace } from 'three';
import { C } from './sprites/palette';
import { PixelCanvas } from './sprites/pixel-canvas';

/** 8×8 two-tone grass tile, repeated across the ground. Fixed pattern, no randomness. */
export function makeGrassTexture(tilePx: number, repeat: number): CanvasTexture {
  const pc = new PixelCanvas(tilePx, tilePx);
  pc.rect(0, 0, tilePx, tilePx, C.grass);
  const blades: Array<[number, number]> = [
    [1, 2],
    [5, 1],
    [3, 5],
    [6, 6],
    [0, 7],
  ];
  for (const [x, y] of blades) pc.px(x % tilePx, y % tilePx, C.leaf);
  pc.px(2, 3, C.sprout);
  const texture = pc.toTexture({ repeat: true });
  texture.repeat.set(repeat, repeat);
  return texture;
}

/** Water: blue with crisp, delicate ripple crests and sparkle glints; the scene scrolls it slowly. */
export function makeWaterTexture(tilePx: number, repeat: number): CanvasTexture {
  const pc = new PixelCanvas(tilePx, tilePx);
  pc.rect(0, 0, tilePx, tilePx, C.water);
  // Subtle depth dapple + crisp lit wave crests (no heavy dark ovals).
  pc.thinLine(0, 2, 2.5, 2, C.shallows);
  pc.dot(1, 1.5, C.skyLight);
  pc.dot(2.5, 2.5, C.skyDeep);
  pc.thinLine(4.5, 6, 7, 6, C.shallows);
  pc.dot(5.5, 5.5, C.skyLight);
  pc.dot(6.5, 6.5, C.skyDeep);
  pc.dot(3, 5, C.shallows);
  pc.dot(7, 1, C.shallows);
  const texture = pc.toTexture({ repeat: true });
  texture.repeat.set(repeat, repeat);
  return texture;
}

/** Waterfall: smooth vertical stream streaks with crisp foam highlights. */
export function makeWaterfallTexture(w: number, h: number): CanvasTexture {
  const pc = new PixelCanvas(w, h);
  pc.rect(0, 0, w, h, C.water);
  for (let x = 0; x < w; x += 3) {
    for (let y = 0; y < h; y++) {
      if ((y + x) % 6 < 3) pc.px(x, y, C.shallows);
      if ((y + x * 2) % 8 === 0) pc.px(x + 1, y, C.skyDeep);
    }
    pc.px(x + 1, (x * 2) % h, C.skyLight);
  }
  const texture = pc.toTexture({ repeat: true });
  texture.repeat.set(1, 1);
  return texture;
}

/** Hill rock with grass: a slightly different green so hills read as separate shapes. */
export function makeHillTexture(tilePx: number, repeat: number): CanvasTexture {
  const pc = new PixelCanvas(tilePx, tilePx);
  pc.rect(0, 0, tilePx, tilePx, C.leaf);
  pc.px(1, 1, C.grass);
  pc.px(4, 3, C.grass);
  pc.px(6, 6, C.forest);
  pc.px(2, 6, C.grass);
  const texture = pc.toTexture({ repeat: true });
  texture.repeat.set(repeat, repeat);
  return texture;
}

/** Leaves: a dense two-tone cluster pattern so canopies read as foliage, not plastic. */
export function makeLeafTexture(tilePx: number, repeat: number): CanvasTexture {
  const pc = new PixelCanvas(tilePx, tilePx);
  pc.rect(0, 0, tilePx, tilePx, C.leafLight);
  const clusters: Array<[number, number, number]> = [
    [2, 2, C.sprout],
    [3, 2, C.sprout],
    [2, 3, C.leaf],
    [6, 5, C.leaf],
    [7, 5, C.sprout],
    [5, 1, C.forest],
    [1, 6, C.forest],
    [4, 6, C.forest],
    [7, 2, C.leafDeep],
    [0, 4, C.leafDeep],
    [5, 7, C.leafDeep],
  ];
  for (const [x, y, c] of clusters) pc.px(x % tilePx, y % tilePx, c);
  const texture = pc.toTexture({ repeat: true });
  texture.repeat.set(repeat, repeat);
  return texture;
}

/** Bark: vertical grain in two browns. */
export function makeBarkTexture(w: number, h: number): CanvasTexture {
  const pc = new PixelCanvas(w, h);
  pc.rect(0, 0, w, h, C.bark);
  for (let x = 0; x < w; x += 2) {
    for (let y = 0; y < h; y++) {
      if ((x + y * 3) % 7 < 2) pc.px(x, y, C.darkBark);
      if ((x * 5 + y) % 11 === 0) pc.px(x + 1, y, C.wood);
    }
  }
  const texture = pc.toTexture({ repeat: true });
  texture.repeat.set(2, 1);
  return texture;
}

/** Stone: grey with a few darker flecks and a lighter top. */
export function makeStoneTexture(): CanvasTexture {
  const pc = new PixelCanvas(8, 8);
  pc.rect(0, 0, 8, 8, C.greyLight);
  pc.px(1, 5, C.greyDeep);
  pc.px(5, 2, C.greyDeep);
  pc.px(6, 6, C.greyDeep);
  pc.px(3, 3, C.lilacGrey);
  pc.px(2, 0, C.pale);
  pc.px(6, 1, C.pale);
  const texture = pc.toTexture({ repeat: true });
  texture.repeat.set(2, 2);
  return texture;
}

/** A vertical sky gradient with a few pixel clouds, used as the scene background. */
export function makeSkyTexture(top: string, bottom: string, clouds: boolean): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, top);
  grad.addColorStop(1, bottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (clouds) {
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (const [x, y, w] of [
      [4, 18, 14],
      [30, 10, 18],
      [48, 26, 12],
      [18, 34, 10],
    ] as const) {
      ctx.fillRect(x, y, w, 3);
      ctx.fillRect(x + 3, y - 2, w - 6, 2);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Cliff face: bold staggered stone blocks, deep crevices, moss tufts, and a lush overhanging grass lip. */
export function makeCliffTexture(): CanvasTexture {
  const pc = new PixelCanvas(24, 16);
  pc.rect(0, 0, 24, 16, C.darkPlum);
  // Staggered stone blocks across 3 courses for clear top-down readability.
  for (let row = 0; row < 3; row++) {
    const y0 = 2 + row * 5;
    const off = (row % 2) * 4;
    for (let col = 0; col < 3; col++) {
      const x0 = (col * 8 + off) % 24;
      const bw = 7;
      const bh = row === 2 ? 4 : 4;
      for (let dx = 0; dx < bw; dx++) {
        const px = (x0 + dx) % 24;
        pc.rect(px, y0, 1, bh, row === 0 ? C.lilacGrey : row === 1 ? C.dusk : C.greyDeep);
        pc.px(px, y0, row === 0 ? C.greyLight : C.lilacGrey);
        if (dx === 0 && row < 2) pc.px(px, y0, C.pale);
        pc.px(px, y0 + bh - 1, C.plum);
      }
    }
  }
  // Vertical rock fissures and moss clusters.
  pc.thinLine(5, 2, 6, 8, C.ink);
  pc.thinLine(16, 6, 15, 15, C.ink);
  pc.disc(10, 3, 1.1, C.forest);
  pc.disc(21, 11.5, 1.1, C.forest);
  pc.disc(3, 13.5, 1.1, C.leafDeep);
  // Bold overhanging grass lip along the top.
  pc.rect(0, 0, 24, 2, C.leaf);
  pc.thinLine(0, 0, 11, 0, C.sprout);
  pc.thinLine(14, 0, 23, 0, C.leafLight);
  for (let x = 0; x < 24; x += 3) {
    pc.dot(x, 2, C.forest);
    pc.dot(x + 0.5, 2.5, C.deepGreen);
    if (x % 6 === 0) pc.dot(x + 1, 1.5, C.leafLight);
  }
  const texture = pc.toTexture({ repeat: true });
  return texture;
}

/** The pond and stream: a 16×16 tile with crisp caustic crests and gentle depth, scrolled slowly. */
export function makeWaterTexture16(repeat: number): CanvasTexture {
  const pc = new PixelCanvas(16, 16);
  pc.rect(0, 0, 16, 16, C.water);
  // Gentle depth bands in skyDeep (soft contrast, no heavy dark ovals).
  pc.thinLine(2, 4, 6, 4, C.skyDeep);
  pc.thinLine(3, 5, 5, 5, C.skyDeep);
  pc.thinLine(10, 11, 14, 11, C.skyDeep);
  pc.thinLine(11, 12, 13, 12, C.skyDeep);
  // Crests: crisp lit wave arcs with subtle skyDeep troughs under each.
  const crest = (x: number, y: number, len: number) => {
    pc.thinLine(x, y + 0.5, x + 1, y, C.shallows);
    pc.thinLine(x + 1, y, x + len - 1, y, C.shallows);
    pc.thinLine(x + len - 1, y, x + len, y + 0.5, C.shallows);
    pc.dot(x + 1.5, y - 0.5, C.skyLight);
    pc.thinLine(x + 0.5, y + 1, x + len - 0.5, y + 1, C.skyDeep);
  };
  crest(1, 2, 4.5);
  crest(9, 6, 4.5);
  crest(3, 10, 3.5);
  crest(11, 14, 3.5);
  crest(6, 7, 3);
  pc.dot(14, 2, C.skyLight);
  pc.dot(1, 13, C.skyLight);
  const texture = pc.toTexture({ repeat: true });
  texture.repeat.set(repeat, repeat);
  return texture;
}

/** Glints that drift the other way over the water, mostly transparent. */
export function makeWaterGlintTexture(repeat: number): CanvasTexture {
  const pc = new PixelCanvas(16, 16);
  pc.thinLine(2, 3, 5, 3, C.white);
  pc.dot(6, 2.5, C.pale);
  pc.thinLine(10, 9, 13, 9, C.white);
  pc.dot(9, 9.5, C.pale);
  pc.dot(4, 12, C.white);
  pc.dot(13, 14, C.white);
  pc.thinLine(7, 13, 9, 13, C.pale);
  const texture = pc.toTexture({ repeat: true });
  texture.repeat.set(repeat, repeat);
  return texture;
}

/** Grass for the hill tops: clustered 3-tone foliage patches, tufts, and wildflowers. */
export function makeGrassTopTexture(repeat: number): CanvasTexture {
  const pc = new PixelCanvas(16, 16);
  pc.rect(0, 0, 16, 16, C.grass);
  pc.ellipse(5, 5, 4.5, 3, C.leaf);
  pc.ellipse(4, 4, 2.5, 1.5, C.forest);
  pc.ellipse(12, 12, 4, 2.5, C.leafLight);
  pc.ellipse(11.5, 11.5, 2, 1.2, C.sprout);
  const tufts: Array<[number, number, number]> = [
    [1, 2, C.leafLight],
    [6, 1, C.forest],
    [11, 3, C.sprout],
    [14, 7, C.leafLight],
    [3, 8, C.forest],
    [8, 9, C.leafLight],
    [1, 13, C.sprout],
    [6, 14, C.forest],
    [12, 15, C.leafLight],
    [9, 5, C.sprout],
  ];
  for (const [x, y, c] of tufts) {
    pc.dot(x, y + 0.5, c);
    pc.dot(x + 0.5, y, c);
    pc.dot(x + 1, y + 0.5, c);
  }
  // Crisp 4-petal wildflower clusters.
  for (const [fx, fy, petal] of [
    [4, 11, C.white],
    [13, 5, C.sunLight],
  ] as const) {
    pc.dot(fx, fy, C.sunYellow);
    pc.dot(fx - 0.5, fy, petal);
    pc.dot(fx + 0.5, fy, petal);
    pc.dot(fx, fy - 0.5, petal);
    pc.dot(fx, fy + 0.5, C.forest);
  }
  const texture = pc.toTexture({ repeat: true });
  texture.repeat.set(repeat, repeat);
  return texture;
}

/** Plank bridge, top-down: boards across with lit edges, two rails along the sides. */
export function makeBridgeTexture(): CanvasTexture {
  const pc = new PixelCanvas(16, 24);
  pc.rect(0, 0, 16, 24, C.wood);
  for (let y = 0; y < 24; y += 3) {
    pc.rect(0, y, 16, 1, C.bark);
    pc.thinLine(2, y + 1, 13, y + 1, C.sand);
    pc.dot(2.5, y + 1.5, C.darkBark);
    pc.dot(13, y + 1.5, C.darkBark);
  }
  pc.rect(0, 0, 2, 24, C.bark);
  pc.rect(14, 0, 2, 24, C.bark);
  pc.thinLine(0.5, 0, 0.5, 24, C.sandLight);
  pc.thinLine(14.5, 0, 14.5, 24, C.sandLight);
  return pc.toTexture();
}
