import { Rng } from '../../sim/rng';
import { frameKey } from '../sprites/animations';
import type { SpriteSheet } from '../sprites/atlas';
import { RasterAtlas } from './atlas';
import { stamp } from './buildings';
import { fbm, ridged, vnoise } from './noise';
import { bush, LEAF, rock } from './props';
import { PAIR_TOY_FRAMES } from './toys-pair';
import { hex, mix, Raster, rimObjects, shade, type RGB } from './raster';

/**
 * Painted props: everything small that sits on the grass. Items, toys, placed garden
 * pieces, ground dressing, orchard trees and crop rows by stage, the memorial flower.
 * Painted at 32 texels per world unit, which is the sprite batch's native scale, so a
 * frame's width in texels is its width on the ground in units.
 */
const PPU = 32;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

function begin(w: number, h: number): Raster {
  const r = new Raster(w, h, null);
  r.tracking = true;
  return r;
}

function finish(r: Raster): Raster {
  r.tracking = false;
  rimObjects(r);
  return r;
}

/** A noise-edged blob of one material, shaded from the upper left. */
function blob(
  r: Raster,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  light: RGB,
  dark: RGB,
  salt: number,
): void {
  for (let y = Math.floor(cy - ry - 2); y <= cy + ry + 2; y++) {
    for (let x = Math.floor(cx - rx - 2); x <= cx + rx + 2; x++) {
      const a = Math.atan2((y - cy) / ry, (x - cx) / rx);
      const disp = (fbm(Math.cos(a) * 2 + salt, Math.sin(a) * 2, 2, salt) - 0.5) * 0.4;
      const d = Math.hypot((x - cx) / rx, (y - cy) / ry) - disp;
      if (d > 1) continue;
      const lit = clamp01(
        0.65 -
          ((x - cx) / rx) * 0.25 -
          ((y - cy) / ry) * 0.4 +
          (fbm(x / 3, y / 3, 2, salt + 1) - 0.5) * 0.5,
      );
      r.set(x, y, mix(dark, light, lit));
    }
  }
}

// ---------------------------------------------------------------- items

function fruit(tint: [RGB, RGB] = [hex('#ff9a3a'), hex('#b5461f')]): Raster {
  const r = begin(PPU, PPU);
  blob(r, 16, 19, 9, 9, tint[0], tint[1], 3);
  r.ellipse(12.5, 15, 3, 2, mix(tint[0], hex('#ffffff'), 0.55), 0.85);
  r.line(16, 10, 17, 5, hex('#4a2e18'));
  r.line(16, 10, 17.5, 5, hex('#6e4525'));
  r.ellipse(19.5, 6, 3, 1.6, hex('#4a9c42'));
  r.set(18.5, 5.5, hex('#8fd262'));
  return finish(r);
}

const FLAVOUR_TINTS: Record<string, [RGB, RGB]> = {
  swim: [hex('#5ab0f0'), hex('#1f4f8f')],
  fly: [hex('#bfe0ff'), hex('#5a8ac8')],
  run: [hex('#ffe066'), hex('#c98a1a')],
  power: [hex('#ff6b8a'), hex('#8a1f3a')],
  stamina: [hex('#7cc4a4'), hex('#2f6b5a')],
  sun: [hex('#fff1b8'), hex('#e0b84a')],
  moon: [hex('#c9a0ff'), hex('#5b3a8f')],
};

function flower(): Raster {
  const r = begin(PPU, PPU);
  r.line(16, 30, 16, 16, hex('#2f6f32'));
  r.line(17, 30, 17, 16, hex('#4a9c42'));
  r.ellipse(12, 25, 4, 1.6, hex('#3f8f3c'));
  r.ellipse(20.5, 22, 4, 1.6, hex('#4a9c42'));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    r.ellipse(
      16 + Math.cos(a) * 5,
      12 + Math.sin(a) * 5,
      3.4,
      2.6,
      i % 2 ? hex('#ffd4e6') : hex('#ffb3d1'),
    );
  }
  r.disc(16, 12, 2.6, hex('#ffe066'));
  r.set(15, 11, hex('#fff6c0'));
  return finish(r);
}

function ball(): Raster {
  const r = begin(PPU, PPU);
  blob(r, 16, 18, 10, 10, hex('#f4f0e8'), hex('#9a8aa8'), 5);
  for (let y = 8; y <= 28; y++) {
    for (let x = 6; x <= 26; x++) {
      const d = Math.hypot((x - 16) / 10, (y - 18) / 10);
      if (d > 1) continue;
      const band = Math.sin((x - 16) * 0.35 + (y - 18) * 0.2) > 0.55;
      if (band)
        r.set(
          x,
          y,
          mix(hex('#e04a6a'), hex('#ff8ab0'), clamp01(0.6 - (x - 16) / 20 - (y - 18) / 20)),
        );
    }
  }
  r.ellipse(12, 13, 3, 2, hex('#ffffff'), 0.7);
  return finish(r);
}

function notebook(): Raster {
  const r = begin(PPU, PPU);
  for (let y = 10; y < 26; y++) {
    for (let x = 7; x < 25; x++) {
      let c = mix(hex('#7a4f2d'), hex('#a0703a'), vnoise(x / 4, y / 4, 7));
      if (x < 10) c = shade(c, 0.7);
      r.set(x, y + (x - 7) * 0.08, c);
    }
  }
  r.rect(11, 12, 12, 1, hex('#f3e2b6'));
  r.rect(11, 15, 12, 1, hex('#f3e2b6'));
  r.rect(11, 18, 12, 1, hex('#f3e2b6'));
  r.rect(13, 20, 6, 1, hex('#5a3a1f'));
  return finish(r);
}

function radio(): Raster {
  const r = begin(PPU, PPU);
  r.rect(6, 12, 20, 14, hex('#b5461f'));
  for (let y = 12; y < 26; y++)
    for (let x = 6; x < 26; x++)
      r.set(x, y, shade(r.get(x, y), 0.85 + fbm(x / 3, y / 3, 2, 9) * 0.3));
  r.rect(8, 14, 8, 8, hex('#2a2030'));
  r.disc(12, 18, 3, hex('#4a4a56'));
  r.disc(12, 18, 1.3, hex('#1a1624'));
  r.rect(18, 15, 6, 2, hex('#f3e2b6'));
  r.rect(18, 19, 6, 2, hex('#f3e2b6'));
  r.disc(21, 23.5, 1.4, hex('#e0b84a'));
  r.line(22, 12, 28, 2, hex('#4a4a56'));
  r.set(28, 2, hex('#ffffff'));
  r.rect(7, 25, 18, 1, hex('#5a2a12'));
  return finish(r);
}

function blocks(): Raster {
  const r = begin(PPU, PPU);
  const cube = (x: number, y: number, c: RGB) => {
    r.rect(x, y, 10, 10, c);
    r.rect(x, y, 10, 2, shade(c, 1.3));
    r.rect(x, y, 2, 10, shade(c, 1.15));
    r.rect(x + 8, y, 2, 10, shade(c, 0.7));
    r.rect(x, y + 8, 10, 2, shade(c, 0.6));
    r.rect(x + 4, y + 4, 2, 2, shade(c, 0.5));
  };
  cube(4, 18, hex('#e04a6a'));
  cube(16, 18, hex('#3a6ea8'));
  cube(10, 8, hex('#f2d34c'));
  return finish(r);
}

function mirror(): Raster {
  const r = begin(PPU, PPU);
  r.rect(13, 24, 6, 5, hex('#7a4f2d'));
  r.rect(10, 28, 12, 2, hex('#5a3a1f'));
  for (let y = 4; y <= 24; y++) {
    for (let x = 6; x <= 26; x++) {
      const d = Math.hypot((x - 16) / 9, (y - 14) / 11);
      if (d > 1) continue;
      if (d > 0.82) r.set(x, y, mix(hex('#c9944a'), hex('#f3d088'), vnoise(x / 3, y / 3, 11)));
      else
        r.set(
          x,
          y,
          mix(hex('#7fb0e0'), hex('#e8f6ff'), clamp01(0.4 - (x - 16) / 18 - (y - 14) / 22)),
        );
    }
  }
  r.line(11, 10, 14, 6, hex('#ffffff'));
  return finish(r);
}

function tv(): Raster {
  const r = begin(PPU, PPU);
  r.rect(4, 9, 24, 17, hex('#3a3346'));
  for (let y = 9; y < 26; y++)
    for (let x = 4; x < 28; x++)
      r.set(x, y, shade(r.get(x, y), 0.85 + fbm(x / 3, y / 3, 2, 12) * 0.3));
  r.rect(6, 11, 16, 13, hex('#1f3a6e'));
  for (let y = 11; y < 24; y++)
    for (let x = 6; x < 22; x++)
      r.set(x, y, mix(hex('#1f3a6e'), hex('#9ad0ff'), fbm(x / 3, y / 2, 2, 13) * 0.8), 0.9);
  r.rect(7, 12, 8, 3, hex('#dff2ff'), 0.6);
  r.disc(25, 14, 1.4, hex('#e0b84a'));
  r.disc(25, 19, 1.4, hex('#e04a3a'));
  r.rect(8, 26, 16, 3, hex('#2a2030'));
  r.line(10, 9, 6, 2, hex('#4a4a56'));
  r.line(20, 9, 24, 2, hex('#4a4a56'));
  return finish(r);
}

// ---------------------------------------------------------------- dressing

function tuft(): Raster {
  const r = begin(PPU, PPU);
  const rng = new Rng(21);
  for (let i = 0; i < 14; i++) {
    const x = 10 + rng.float(0, 12);
    const h = 5 + rng.float(0, 9);
    const c = mix(hex('#357f36'), hex('#8fd262'), rng.next());
    r.line(x, 30, x + rng.float(-3, 3), 30 - h, c);
  }
  return finish(r);
}

function daisy(): Raster {
  const r = begin(PPU, PPU);
  const rng = new Rng(22);
  for (let k = 0; k < 3; k++) {
    const x = 9 + k * 7 + rng.float(-1, 1);
    const y = 22 + rng.float(-6, 4);
    r.line(x, 30, x, y, hex('#3f8f3c'));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      r.ellipse(x + Math.cos(a) * 2.6, y + Math.sin(a) * 2.6, 1.8, 1.4, hex('#ffffff'));
    }
    r.disc(x, y, 1.6, hex('#ffe066'));
  }
  return finish(r);
}

function bluebell(): Raster {
  const r = begin(PPU, PPU);
  const rng = new Rng(23);
  for (let k = 0; k < 3; k++) {
    const x = 10 + k * 6 + rng.float(-1, 1);
    const top = 12 + rng.float(-4, 4);
    r.line(x, 30, x + 1.5, top, hex('#3f8f3c'));
    for (let b = 0; b < 3; b++) {
      const y = top + 4 + b * 5;
      r.ellipse(
        x + 1.5 + (b % 2 ? 2 : -2),
        y,
        2.2,
        2.8,
        mix(hex('#5b3a8f'), hex('#c9a0ff'), 0.4 + b * 0.2),
      );
      r.set(x + 1.5 + (b % 2 ? 2 : -2) - 1, y - 1, hex('#e0d0ff'));
    }
  }
  return finish(r);
}

function pebble(): Raster {
  const r = begin(PPU, 20);
  rock(r, 11, 12, 7, 4, 31);
  rock(r, 23, 13, 5, 3, 32);
  return finish(r);
}

function mushroom(): Raster {
  const r = begin(PPU, PPU);
  const cap = (x: number, y: number, rx: number, ry: number, salt: number) => {
    r.rect(x - 2, y, 4, 9, hex('#f3e2b6'));
    r.rect(x - 2, y, 1, 9, hex('#c9ad7c'));
    blob(r, x, y, rx, ry, hex('#ff6b5a'), hex('#8a1f2a'), salt);
    r.set(x - rx * 0.4, y - ry * 0.3, hex('#fff6f0'));
    r.set(x + rx * 0.3, y + ry * 0.2, hex('#fff6f0'));
    r.set(x + 1, y - ry * 0.5, hex('#fff6f0'));
  };
  cap(12, 18, 8, 5, 41);
  cap(23, 22, 5, 3.5, 42);
  return finish(r);
}

function stump(): Raster {
  const r = begin(PPU, PPU);
  for (let y = 14; y < 29; y++) {
    for (let x = 7; x < 25; x++) {
      const edge = Math.abs(x - 16) / 9;
      if (edge > 1 + (vnoise(y / 4, 0, 43) - 0.5) * 0.15) continue;
      r.set(
        x,
        y,
        shade(
          mix(hex('#4a2e18'), hex('#8a5a32'), ridged(x / 4, y / 3, 2, 44)),
          0.7 + (1 - edge) * 0.4,
        ),
      );
    }
  }
  for (let y = 9; y <= 19; y++) {
    for (let x = 6; x <= 26; x++) {
      const d = Math.hypot((x - 16) / 10, (y - 14) / 5);
      if (d > 1) continue;
      r.set(x, y, mix(hex('#d9a76a'), hex('#8a5a32'), Math.abs(Math.sin(d * 11)) * 0.6 + 0.1));
    }
  }
  r.ellipse(22, 26, 4, 2, hex('#4f8a3a'), 0.7);
  return finish(r);
}

function sign(): Raster {
  const r = begin(PPU, PPU);
  for (let i = 0; i < 18; i++)
    stamp(
      r,
      16 + (vnoise(i / 6, 3, 45) - 0.5) * 1.2,
      30 - i,
      1.4,
      mix(hex('#4a2e18'), hex('#8a5a32'), ridged(16, i / 3, 2, 46)),
    );
  for (let y = 6; y < 18; y++) {
    for (let x = 5; x < 27; x++) {
      r.set(x, y, mix(hex('#c9944a'), hex('#e3c48b'), ridged(x / 5, y / 2, 2, 47)));
    }
  }
  r.rect(4, 5, 24, 1, hex('#4a3018'));
  r.rect(4, 18, 24, 1, hex('#4a3018'));
  r.rect(4, 5, 1, 14, hex('#4a3018'));
  r.rect(27, 5, 1, 14, hex('#4a3018'));
  r.rect(8, 9, 10, 1, hex('#5a3a1f'));
  r.rect(8, 12, 14, 1, hex('#5a3a1f'));
  r.rect(8, 15, 7, 1, hex('#5a3a1f'));
  return finish(r);
}

function reed(): Raster {
  const r = begin(PPU, 44);
  const rng = new Rng(48);
  for (let i = 0; i < 5; i++) {
    const x = 9 + i * 3.5 + rng.float(-1, 1);
    const h = 22 + rng.float(0, 16);
    r.line(x, 42, x + rng.float(-3, 3), 42 - h, hex('#3a6b2a'));
    r.ellipse(x + rng.float(-1, 1), 42 - h, 1.3, 3.5, hex('#6b4a2a'));
  }
  return finish(r);
}

function tallgrass(): Raster {
  const r = begin(PPU, PPU);
  const rng = new Rng(49);
  for (let i = 0; i < 22; i++) {
    const x = 6 + rng.float(0, 20);
    const h = 10 + rng.float(0, 18);
    const c = mix(hex('#27602c'), hex('#8fd262'), rng.next());
    r.line(x, 30, x + rng.float(-5, 5), 30 - h, c);
  }
  return finish(r);
}

function lily(): Raster {
  const r = begin(PPU, 20);
  for (let y = 3; y <= 16; y++) {
    for (let x = 3; x <= 29; x++) {
      const rr = Math.hypot((x - 16) / 13, (y - 10) / 6) + (fbm(x / 4, y / 3, 2, 50) - 0.5) * 0.3;
      if (rr > 1 || (x > 20 && Math.abs(y - 10) < 1.5 + (x - 20) * 0.3)) continue;
      r.set(
        x,
        y,
        mix(
          hex('#2f7a33'),
          hex('#8fd262'),
          clamp01(0.5 - (x - 16) / 30 - (y - 10) / 14 + (fbm(x / 3, y / 3, 2, 51) - 0.5) * 0.4),
        ),
      );
    }
  }
  r.disc(12, 8, 2, hex('#ffb3d1'));
  r.set(11, 7, hex('#ffffff'));
  return finish(r);
}

// ---------------------------------------------------------------- placed pieces

function fence(): Raster {
  const r = begin(PPU, PPU);
  for (const px of [8, 24]) {
    for (let i = 0; i < 20; i++) {
      stamp(
        r,
        px + (vnoise(i / 6, px, 52) - 0.5) * 1.2,
        30 - i,
        1.6,
        mix(hex('#6a4525'), hex('#d9a76a'), ridged(px / 3, i / 5, 2, 53) * 0.8 - i / 60),
      );
    }
  }
  for (const ry of [15, 23]) {
    for (let x = 4; x < 28; x++) {
      const g = ridged(x / 5, ry / 2, 2, 54);
      r.set(x, ry + Math.sin((x / 24) * Math.PI) * 0.8, mix(hex('#8a5a32'), hex('#e0b070'), g));
      r.set(x, ry + 1 + Math.sin((x / 24) * Math.PI) * 0.8, mix(hex('#6a4525'), hex('#b4884a'), g));
    }
  }
  return finish(r);
}

function flowerbed(): Raster {
  const r = begin(40, 26);
  const rng = new Rng(55);
  for (let y = 10; y < 24; y++) {
    for (let x = 2; x < 38; x++) {
      const edge = x < 4 || x > 35 || y > 21;
      r.set(
        x,
        y,
        edge ? hex('#5a3a1f') : mix(hex('#3a2616'), hex('#6e4a2a'), fbm(x / 4, y / 4, 2, 56)),
      );
    }
  }
  for (let i = 0; i < 16; i++) {
    const x = 5 + rng.float(0, 30);
    const y = 8 + rng.float(0, 11);
    r.line(x, y + 4, x, y, hex('#3f8f3c'));
    r.disc(
      x,
      y - 1,
      1.8,
      [hex('#ff8ab0'), hex('#ffe066'), hex('#ffffff'), hex('#c9a0ff'), hex('#ff6b5a')][i % 5]!,
    );
    r.set(x - 0.5, y - 1.5, hex('#fff6f0'), 0.7);
  }
  return finish(r);
}

function bench(): Raster {
  const r = begin(44, 30);
  for (const px of [8, 36]) {
    for (let i = 0; i < 12; i++)
      stamp(r, px, 28 - i, 1.4, mix(hex('#4a2e18'), hex('#8a5a32'), ridged(px, i / 3, 2, 57)));
  }
  for (const [y, h] of [
    [14, 3],
    [18, 3],
  ] as const) {
    for (let x = 3; x < 41; x++) {
      for (let yy = 0; yy < h; yy++)
        r.set(
          x,
          y + yy,
          shade(
            mix(hex('#8a5a32'), hex('#d9a76a'), ridged(x / 5, (y + yy) / 2, 2, 58)),
            yy === h - 1 ? 0.7 : 1,
          ),
        );
    }
  }
  for (let x = 6; x < 38; x++)
    for (let yy = 0; yy < 3; yy++)
      r.set(
        x,
        8 + yy,
        shade(mix(hex('#8a5a32'), hex('#d9a76a'), ridged(x / 5, yy, 2, 59)), yy === 2 ? 0.7 : 1),
      );
  for (const px of [9, 35]) r.rect(px, 8, 2, 7, hex('#5a3a1f'));
  return finish(r);
}

function statue(): Raster {
  const r = begin(32, 50);
  for (let y = 38; y < 49; y++) {
    for (let x = 5; x < 27; x++) {
      const edge = ridged(x / 3, y / 3, 2, 60) > 0.84;
      r.set(
        x,
        y,
        edge
          ? hex('#45454f')
          : mix(hex('#8f8f9a'), hex('#c6c6d0'), vnoise(Math.floor(x / 6), Math.floor(y / 4), 61)),
      );
    }
  }
  r.rect(3, 37, 26, 2, hex('#b4b4bf'));
  // A little Nubbin in stone.
  const stone = (x: number, y: number, rx: number, ry: number) =>
    blob(r, x, y, rx, ry, hex('#d0d0d8'), hex('#6f6f7a'), 62);
  stone(16, 28, 7, 7);
  stone(16, 16, 7, 7);
  r.ellipse(16, 8, 3, 2.6, hex('#d0d0d8'));
  r.disc(16, 4, 1.8, hex('#d0d0d8'));
  r.set(13, 15, hex('#45454f'));
  r.set(19, 15, hex('#45454f'));
  r.ellipse(9, 29, 2, 3, hex('#b4b4bf'));
  r.ellipse(23, 29, 2, 3, hex('#b4b4bf'));
  return finish(r);
}

function pathTile(): Raster {
  const r = begin(PPU, PPU);
  for (let y = 4; y < 28; y++) {
    for (let x = 4; x < 28; x++) {
      const d = Math.hypot((x - 16) / 12, (y - 16) / 12) + (fbm(x / 4, y / 4, 2, 63) - 0.5) * 0.4;
      if (d > 1) continue;
      let c = mix(hex('#7a7a88'), hex('#c2c2cc'), fbm(x / 5, y / 5, 2, 64));
      if (ridged(x / 4, y / 4, 2, 65) > 0.85) c = shade(c, 0.6);
      if (d > 0.9) c = shade(c, 0.75);
      r.set(x, y, c);
    }
  }
  return finish(r);
}

function lanternSmall(): Raster {
  const r = begin(PPU, 40);
  for (let i = 0; i < 24; i++)
    stamp(r, 16 + (vnoise(i / 8, 9, 66) - 0.5) * 1.2, 38 - i, 1.1, hex('#2a2030'));
  r.rect(11, 8, 10, 8, hex('#3a2a30'));
  r.rect(12, 9, 8, 6, hex('#fff1b8'));
  r.tri(9, 8, 23, 8, 16, 3, hex('#2a2030'));
  r.rect(13, 16, 6, 1, hex('#2a2030'));
  return finish(r);
}

function rockPile(): Raster {
  const r = begin(44, 34);
  rock(r, 14, 22, 11, 8, 71);
  rock(r, 30, 24, 10, 7, 72);
  rock(r, 22, 13, 9, 7, 73);
  return finish(r);
}

function thicket(): Raster {
  const r = begin(64, 44);
  bush(
    r,
    new Rng(74),
    32,
    40,
    1.2,
    LEAF.map((c) => shade(c, 0.78)),
  );
  return finish(r);
}

// ---------------------------------------------------------------- plants by stage

function treeStage(stage: number): Raster {
  const size = 32 + stage * 16;
  const r = begin(size, size);
  const cx = size / 2;
  const base = size - 3;
  if (stage === 0) {
    r.ellipse(cx, base - 1, 6, 2.5, hex('#4a2e18'));
    r.line(cx, base - 2, cx, base - 8, hex('#3f8f3c'));
    r.ellipse(cx - 2, base - 9, 2.5, 1.8, hex('#8fd262'));
    r.ellipse(cx + 2, base - 8, 2.5, 1.8, hex('#68b94f'));
    return finish(r);
  }
  const trunkH = 8 + stage * 6;
  for (let i = 0; i < trunkH; i++) {
    stamp(
      r,
      cx + (vnoise(i / 6, 1, 75) - 0.5) * 1.5,
      base - i,
      1 + stage * 0.6,
      mix(hex('#4a2e18'), hex('#8a5a32'), ridged(cx, i / 3, 2, 76)),
    );
  }
  const rng = new Rng(77 + stage);
  const rad = 7 + stage * 5;
  for (let i = 0; i < rad * rad * 1.6; i++) {
    const a = rng.float(0, Math.PI * 2);
    const d = Math.sqrt(rng.float(0, 1)) * rad;
    const px = cx + Math.cos(a) * d;
    const py = base - trunkH - rad * 0.3 + Math.sin(a) * d * 0.85;
    if (fbm(px / 6, py / 6, 2, 78) < 0.38 + (d / rad) * 0.3) continue;
    const lightness = clamp01(
      0.4 -
        (Math.sin(a) * d) / (rad * 1.6) -
        (Math.cos(a) * d) / (rad * 3) +
        (fbm(px / 3, py / 3, 2, 79) - 0.5) * 0.7,
    );
    const k = Math.min(LEAF.length - 1, Math.floor(lightness * LEAF.length));
    r.ellipse(px, py, 1.2 + rng.float(0, 0.6), 1, LEAF[k]!, 0.9);
  }
  if (stage === 3) {
    for (let i = 0; i < 5; i++) {
      const a = rng.float(0, Math.PI * 2);
      const d = rng.float(rad * 0.3, rad * 0.8);
      r.disc(
        cx + Math.cos(a) * d,
        base - trunkH - rad * 0.3 + Math.sin(a) * d * 0.85,
        2,
        hex('#ff9a3a'),
      );
    }
  }
  return finish(r);
}

function cropStage(stage: number): Raster {
  const r = begin(PPU, PPU);
  // Timber border frame around the crop bed.
  r.rect(2, 21, 28, 9, hex('#4a2e18'));
  r.rect(2, 21, 28, 1, hex('#b4864c'));
  r.rect(2, 29, 28, 1, hex('#2e1b0d'));
  // Deeply furrowed soil ridges inside the timber frame.
  for (let y = 22; y < 29; y++) {
    const ridge = (y - 22) % 3 === 1;
    const trough = (y - 22) % 3 === 0;
    for (let x = 3; x < 29; x++) {
      let c = mix(hex('#3a2616'), hex('#6e4a2a'), fbm(x / 4, y / 4, 2, 80));
      if (ridge) c = mix(c, hex('#8a5e36'), 0.45);
      if (trough) c = shade(c, 0.72);
      r.set(x, y, c);
    }
  }
  for (const x of [8, 16, 24]) {
    if (stage === 0) {
      r.set(x, 23, hex('#e3c48b'));
      r.set(x + 1, 24, hex('#c49e5e'));
      continue;
    }
    const h = 4 + stage * 4;
    // Grounded 3 px leafy sprout rosette at the stem base.
    r.set(x - 1, 23, hex('#357f36'));
    r.set(x + 1, 23, hex('#357f36'));
    r.set(x, 22, hex('#68b94f'));
    r.line(x, 23, x, 23 - h, hex('#4a9c42'));
    if (stage === 1) {
      r.set(x - 1, 23 - h, hex('#8fd262'));
      r.set(x + 1, 23 - h, hex('#68b94f'));
    }
    if (stage >= 2) {
      r.ellipse(x - 2.5, 23 - h * 0.5, 2.5, 1.4, hex('#8fd262'));
      r.ellipse(x + 2.5, 23 - h * 0.7, 2.5, 1.4, hex('#68b94f'));
      r.set(x - 2, 22 - h * 0.5, hex('#b9e884'));
    }
    if (stage === 3) {
      r.disc(x, 22 - h, 2.5, hex('#ff9a3a'));
      r.set(x - 1, 21 - h, hex('#fff1b8'));
      r.set(x, 20 - h, hex('#4a9c42'));
    }
  }
  return finish(r);
}

// ---------------------------------------------------------------- the side stories' props

const WOOD: [RGB, RGB] = [hex('#8a5a32'), hex('#d9a76a')];
const PLANK_DARK = hex('#4a2e18');

/** Horizontal planks with a grain, shaded a little darker toward the bottom. */
function planks(r: Raster, x: number, y: number, w: number, h: number, salt: number): void {
  for (let yy = 0; yy < h; yy++) {
    for (let xx = 0; xx < w; xx++) {
      const seam = yy % 6 === 5;
      const c = mix(WOOD[0], WOOD[1], ridged((x + xx) / 7, (y + yy) / 3, 2, salt));
      r.set(x + xx, y + yy, seam ? shade(c, 0.6) : shade(c, 1 - (yy / h) * 0.25));
    }
  }
}

/** A plank with a grain, shaded on its bottom row. */
function plank(r: Raster, x: number, y: number, w: number, h: number, salt: number): void {
  for (let xx = 0; xx < w; xx++)
    for (let yy = 0; yy < h; yy++)
      r.set(
        x + xx,
        y + yy,
        shade(mix(WOOD[0], WOOD[1], ridged((x + xx) / 4, yy, 2, salt)), yy === h - 1 ? 0.7 : 1),
      );
}

/** Roof shingles in dark wood, one darker course every fifth row. */
function shingle(r: Raster, x: number, y: number, salt: number): void {
  const c = mix(hex('#4a3a2a'), hex('#7a6248'), ridged(x / 6, y / 3, 2, salt));
  r.set(x, y, shade(c, y % 5 === 4 ? 0.65 : 1));
}

function trowel(): Raster {
  const r = begin(22, 22);
  // The handle, worn pale; the blade, dull steel with a bright edge.
  for (let i = 0; i < 9; i++)
    stamp(r, 5 + i * 0.7, 18 - i * 1.1, 1.3, mix(PLANK_DARK, WOOD[1], i / 9));
  r.tri(10, 9, 20, 4, 17, 14, hex('#8f8f9a'));
  r.line(20, 4, 17, 14, hex('#d8d8e0'));
  r.set(12, 9, hex('#45454f'));
  return finish(r);
}

function register(): Raster {
  const r = begin(26, 20);
  r.rect(2, 6, 22, 12, hex('#2f4a3a'));
  r.rect(4, 4, 20, 12, hex('#3d6a4e'));
  r.rect(5, 16, 18, 2, hex('#f1e6c8'));
  r.rect(6, 8, 10, 1, hex('#f1e6c8'));
  r.rect(6, 10, 7, 1, hex('#f1e6c8'));
  r.rect(21, 4, 2, 12, hex('#c94f3d'));
  return finish(r);
}

function handLantern(): Raster {
  const r = begin(18, 30);
  stamp(r, 9, 27, 1.2, hex('#2a2030'));
  for (let i = 0; i < 20; i++) stamp(r, 9, 26 - i, 0.9, hex('#2a2030'));
  r.rect(4, 6, 10, 10, hex('#3a2a30'));
  r.rect(5, 7, 8, 8, hex('#fff1b8'));
  r.disc(9, 11, 2, hex('#ffd27a'));
  r.tri(2, 6, 16, 6, 9, 1, hex('#2a2030'));
  r.rect(6, 16, 6, 1, hex('#2a2030'));
  return finish(r);
}

function flatStone(): Raster {
  const r = begin(44, 18);
  blob(r, 22, 11, 19, 5, hex('#c6c6d0'), hex('#6f6f7a'), 90);
  for (let x = 8; x < 36; x += 5) r.set(x, 9 + (x % 3), hex('#8f8f9a'));
  return finish(r);
}

/** R0313 (FUN-24): Fern's stone, a round grey pebble with two dots for eyes. */
function fernStone(): Raster {
  const r = begin(16, 12);
  blob(r, 8, 7, 7, 4, hex('#c9c4b8'), hex('#6f6a60'), 93);
  r.set(6, 6, hex('#2a2030'));
  r.set(10, 6, hex('#2a2030'));
  return finish(r);
}

function gardenDoor(): Raster {
  const r = begin(64, 52);
  // Two stretches of the Old Wall, and an arched door between them.
  for (const x0 of [0, 42]) {
    for (let y = 8; y < 50; y++) {
      for (let x = x0; x < x0 + 22; x++) {
        const edge = ridged(x / 4, y / 3, 2, 91) > 0.82;
        const tone = vnoise(Math.floor(x / 7), Math.floor(y / 5), 92);
        r.set(x, y, edge ? hex('#45454f') : mix(hex('#8f8f9a'), hex('#c6c6d0'), tone));
      }
    }
  }
  r.rect(0, 6, 64, 3, hex('#b4b4bf'));
  for (let y = 16; y < 50; y++) {
    for (let x = 23; x < 41; x++) {
      const dy = y - 24;
      if (dy < 0 && Math.hypot(x - 32, dy * 1.1) > 9) continue;
      const seam = (x - 23) % 6 === 5 ? 0.7 : 0;
      r.set(x, y, mix(WOOD[0], PLANK_DARK, seam + (y / 50) * 0.3));
    }
  }
  r.rect(26, 22, 12, 1, hex('#2a2030'));
  r.rect(26, 40, 12, 1, hex('#2a2030'));
  r.disc(37, 33, 1.4, hex('#2a2030'));
  return finish(r);
}

function chair(): Raster {
  const r = begin(22, 32);
  for (const px of [5, 16]) for (let i = 0; i < 10; i++) stamp(r, px, 30 - i, 1, PLANK_DARK);
  plank(r, 3, 19, 16, 3, 93);
  for (const x0 of [4, 15])
    for (let y = 4; y < 19; y++)
      for (let x = x0; x < x0 + 3; x++) r.set(x, y, mix(WOOD[0], WOOD[1], ridged(x, y / 4, 2, 94)));
  r.rect(4, 7, 14, 2, shade(WOOD[1], 0.9));
  r.rect(4, 12, 14, 2, shade(WOOD[1], 0.9));
  return finish(r);
}

function shed(): Raster {
  const r = begin(64, 60);
  planks(r, 4, 20, 56, 38, 96);
  // A lean-to roof, a door, and the window the frost writes on.
  for (let x = 0; x < 64; x++) {
    const top = 14 - Math.floor(x / 9);
    for (let y = top; y < top + 7; y++) shingle(r, x, y, 97);
  }
  r.rect(40, 32, 12, 26, PLANK_DARK);
  r.rect(42, 34, 8, 22, mix(WOOD[0], PLANK_DARK, 0.5));
  r.set(48, 46, hex('#2a2030'));
  r.rect(12, 30, 14, 12, hex('#2a2030'));
  r.rect(13, 31, 12, 10, hex('#cfe3ef'));
  r.rect(18, 31, 1, 10, hex('#2a2030'));
  r.rect(13, 36, 12, 1, hex('#2a2030'));
  return finish(r);
}

function barn(): Raster {
  const r = begin(96, 86);
  planks(r, 6, 34, 84, 50, 98);
  // A gable roof in dark shingles, a wide door and a loft hatch.
  for (let y = 4; y < 36; y++) {
    const half = Math.floor(((y - 4) / 32) * 46) + 4;
    for (let x = 48 - half; x < 48 + half; x++) shingle(r, x, y, 99);
  }
  r.rect(36, 50, 24, 34, PLANK_DARK);
  r.rect(38, 52, 9, 32, mix(WOOD[0], PLANK_DARK, 0.5));
  r.rect(49, 52, 9, 32, mix(WOOD[0], PLANK_DARK, 0.5));
  r.rect(44, 16, 8, 10, PLANK_DARK);
  r.rect(45, 17, 6, 8, mix(WOOD[0], PLANK_DARK, 0.4));
  return finish(r);
}

function shelf(): Raster {
  const r = begin(28, 20);
  plank(r, 2, 12, 24, 3, 100);
  r.tri(4, 15, 10, 15, 4, 19, PLANK_DARK);
  r.tri(18, 15, 24, 15, 24, 19, PLANK_DARK);
  // Hazel's lantern, a shell and a pebble on the Sunrise Shelf.
  r.rect(5, 5, 6, 7, hex('#3a2a30'));
  r.rect(6, 6, 4, 5, hex('#fff1b8'));
  r.ellipse(17, 10, 3, 2, hex('#f1e6c8'));
  r.disc(23, 10, 1.6, hex('#8f8f9a'));
  return finish(r);
}

export function buildPaintedProps(): SpriteSheet {
  const atlas = new RasterAtlas(2048);
  const add = (key: string, raster: Raster) => atlas.add(frameKey(key, 'front', 0), raster);
  add('fruit', fruit());
  for (const [f, tint] of Object.entries(FLAVOUR_TINTS)) add(`fruit-${f}`, fruit(tint));
  add('flower', flower());
  add('toy', ball());
  add('notebook', notebook());
  add('radio', radio());
  add('blocks', blocks());
  add('mirror', mirror());
  add('tv', tv());
  for (const [k, paint] of Object.entries(PAIR_TOY_FRAMES)) add(k, paint());
  add('tuft', tuft());
  add('daisy', daisy());
  add('bluebell', bluebell());
  add('pebble', pebble());
  add('mushroom', mushroom());
  add('stump', stump());
  add('sign', sign());
  add('reed', reed());
  add('tallgrass', tallgrass());
  add('lily', lily());
  add('fence', fence());
  add('flowerbed', flowerbed());
  add('bench', bench());
  add('statue', statue());
  add('pathTile', pathTile());
  add('lanternSmall', lanternSmall());
  add('rockPile', rockPile());
  add('thicket', thicket());
  for (let s = 0; s < 4; s++) {
    add(`treeStage${s}`, treeStage(s));
    add(`cropStage${s}`, cropStage(s));
  }
  add('prop-trowel', trowel());
  add('prop-register', register());
  add('prop-handLantern', handLantern());
  add('prop-flatStone', flatStone());
  add('prop-fernStone', fernStone());
  add('prop-gardenDoor', gardenDoor());
  add('prop-oldBench', bench());
  add('prop-chair', chair());
  add('prop-shed', shed());
  add('prop-barn', barn());
  add('prop-shelf', shelf());
  return atlas.build();
}
