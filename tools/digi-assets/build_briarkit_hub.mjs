#!/usr/bin/env node
/* global process, Buffer, console, fetch, AbortSignal, setTimeout */
/**
 * Hub-orchestrated high-craft Grove character builder for `fluffkit` ("Briarkit").
 *
 * Quality targets:
 *  - Spriglet.blend botanical plush charm (directional fur coat, sprout leaf crown,
 *    3-seed cream chest bib emblem, warm rounded paw pads, plush two-tone brush tail)
 *  - Rimekin II (Grove-art-2) sculpted multi-layer Bezier fur locks, front & reverse
 *    shoulder/back mantle seam coverage, almond multi-layer eyes + blink/sleep lids,
 *    articulated jaw + mouth interior + tongue + fangs, matte fur vs. glossy wet surfaces,
 *    and 6 grounded seamless loop animations (`idle`, `walk`, `happy`, `sleep`, `attack`, `swim`).
 *
 * Hub delegation:
 *  1. Pulls Stillroom GPU-generated directional fur relief from RenderFarm Hub (:8373)
 *     and blends a seamless 512x512 brushed-fiber PNG + 128x128 fine-grain PNG.
 *  2. Builds self-contained `fluffkit.glb` (<= 32,000 tris, <= 2 MiB, Y-up, feet at y=0, +Z).
 *  3. Stages `fluffkit.glb` into TryThisGame via Hub Game Bridge (`/api/game-bridge/upload`),
 *     triggers Hub headless Blender 25-frame sprite sheet bake (`/api/game-bridge/blender/run`),
 *     and validates full repo contracts (`/api/game-bridge/validate`).
 *  4. Submits parallel Cycles render jobs across all 3 Flamenco GPU workers
 *     (`Don-Juan` OptiX, `Prodigy` CUDA, `God` CUDA).
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORKTREE_ROOT = path.resolve(__dirname, '../..');
const MAIN_REPO = path.resolve(WORKTREE_ROOT, '../../TryThisGame');
const requireMain = createRequire(path.join(MAIN_REPO, 'package.json'));
const T = requireMain('three');

const HUB_URL = process.env.RENDERFARM_URL || 'http://127.0.0.1:8373';
const FLAMENCO_URL = process.env.FLAMENCO_URL || 'http://127.0.0.1:8080';
const TARGET_ID = process.env.HUB_TARGET_ID || 'trythisgame-briarkit';
const BLENDER_EXE = 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe';
const MAGICK_EXE = 'C:/Program Files/ImageMagick-7.1.2-Q16-HDRI/magick.exe';

const { sin, cos, PI, abs } = Math;
const tau = 2 * PI;

async function hubApi(method, route, body) {
  const headers = { Origin: HUB_URL };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${HUB_URL}${route}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(120000),
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  if (!res.ok) throw new Error(`Hub ${route} HTTP ${res.status}: ${data.error || text}`);
  return data;
}

/**
 * Fetch the latest Hub Stillroom GPU fur texture (`project === 'Briarkit'`) and convert it
 * via ImageMagick into a raw 512x512 single-channel normalized luminance buffer so we can
 * blend GPU-synthesized organic variation with crisp tileable brushed-fur strands.
 */
async function fetchHubFurRelief(size, scratchDir) {
  try {
    const gal = await hubApi('GET', '/api/gallery');
    const hit = (gal.items || []).find(
      (it) => it.source === 'stillroom' && (it.project === 'Briarkit' || /fur|directional/i.test(it.prompt || '')),
    );
    if (!hit || !hit.url) return null;
    const imgRes = await fetch(`${HUB_URL}${hit.url}`, { signal: AbortSignal.timeout(30000) });
    if (!imgRes.ok) return null;
    const pngPath = path.join(scratchDir, 'hub_stillroom_fur.png');
    const rawPath = path.join(scratchDir, 'hub_stillroom_fur.gray');
    fs.writeFileSync(pngPath, Buffer.from(await imgRes.arrayBuffer()));
    if (fs.existsSync(MAGICK_EXE)) {
      execFileSync(MAGICK_EXE, [
        pngPath,
        '-colorspace', 'Gray',
        '-resize', `${size}x${size}!`,
        '-blur', '0x0.8',
        '-contrast-stretch', '2%x2%',
        '-depth', '8',
        `GRAY:${rawPath}`,
      ], { windowsHide: true });
      const buf = fs.readFileSync(rawPath);
      if (buf.length === size * size) {
        console.log(`[Hub Stillroom] Blended GPU fur fiber relief from ${hit.workerName} (${hit.name})`);
        return buf;
      }
    }
  } catch (err) {
    console.warn(`[Hub Stillroom] Falling back to procedural-only fiber buffer: ${err.message}`);
  }
  return null;
}

function encodeGrayPng(size, pixels) {
  const raw = Buffer.alloc((size + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size + 1)] = 0;
    pixels.copy(raw, y * (size + 1) + 1, y * size, (y + 1) * size);
  }
  const be = (x) => {
    const b = Buffer.alloc(4);
    b.writeUInt32BE(x >>> 0);
    return b;
  };
  const chunk = (tag, payload) => {
    const body = Buffer.concat([Buffer.from(tag), payload]);
    return Buffer.concat([be(payload.length), body, be(zlib.crc32(body))]);
  };
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([be(size), be(size), Buffer.from([8, 0, 0, 0, 0])])),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function buildFurAndGrainTextures(hubRelief512) {
  let seed = 7391;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

  function makeMap(size, fiber, hubBuf) {
    const pixels = Buffer.alloc(size * size, 232);
    for (let i = 0; i < size * size; i++) {
      const base = 219 + Math.floor(rnd() * 26);
      if (hubBuf) {
        // Blend 22% normalized Hub Stillroom GPU organic fur variation around neutral 228
        const gpuVal = 192 + Math.round((hubBuf[i] / 255) * 60);
        pixels[i] = Math.max(175, Math.min(255, Math.round(base * 0.78 + gpuVal * 0.22)));
      } else {
        pixels[i] = base;
      }
    }
    function brush(x, y, w, h, shade, lean) {
      for (let j = 0; j < h; j++) {
        const t = j / h;
        const u = x + lean * t + sin(t * PI) * h * 0.052;
        const rad = w * (1 - t) ** 0.68;
        for (let a = Math.floor(u - rad); a <= u + rad; a++) {
          const strength = Math.max(0, 1 - abs(a - u) / (rad + 0.42)) * (1 - t * 0.42);
          const idx = (((Math.floor(y + j) % size) + size) % size) * size + (((a % size) + size) % size);
          pixels[idx] = Math.max(0, Math.min(255, Math.round(pixels[idx] * (1 - strength) + shade * strength)));
        }
      }
    }
    if (fiber) {
      for (let i = 0; i < 1850; i++) {
        const x = rnd() * size;
        const y = rnd() * size;
        const h = 22 + rnd() * 56;
        const lean = h * (0.18 * sin((x * tau * 3) / size) + 0.13 * sin((y * tau * 2) / size) + 0.2 * (rnd() - 0.5));
        const shade = 148 + 107 * rnd();
        brush(x, y, 5.5 + rnd() * 7.5, h, shade, lean);
        for (let j = 0; j < 15; j++) {
          brush(
            x + 15 * rnd() - 7.5,
            y + 12 * rnd(),
            0.42 + rnd() * 1.32,
            h * (0.46 + rnd() * 0.56),
            Math.min(255, shade - 44 + 112 * rnd()),
            lean * (0.75 + 0.42 * rnd()),
          );
        }
      }
    }
    return encodeGrayPng(size, pixels);
  }

  return {
    furPng: makeMap(512, true, hubRelief512),
    grainPng: makeMap(128, false, null),
  };
}

export function generateBriarkitGlb(outFile, hubRelief512 = null) {
  const g = {
    asset: { version: '2.0', generator: 'RenderFarm Hub • Grove Briarkit (Grove-art-2)' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [],
    meshes: [],
    materials: [],
    animations: [],
    accessors: [],
    bufferViews: [],
    images: [],
    textures: [{ source: 0 }, { source: 1 }],
    extensionsUsed: ['KHR_materials_specular'],
  };

  const bin = [];
  let offset = 0;

  function pushBuffer(buf) {
    const pad = Buffer.alloc((4 - (buf.length % 4)) % 4);
    const viewIdx = g.bufferViews.length;
    g.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: buf.length });
    bin.push(buf, pad);
    offset += buf.length + pad.length;
    return viewIdx;
  }

  function pack(data, type, isIndex = false) {
    const arr = isIndex ? new Uint16Array(data) : new Float32Array(data);
    const buf = Buffer.from(arr.buffer);
    const dims = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[type];
    const acc = {
      bufferView: pushBuffer(buf),
      componentType: isIndex ? 5123 : 5126,
      type,
      count: data.length / dims,
    };
    if (!isIndex) {
      acc.min = Array(dims).fill(Infinity);
      acc.max = Array(dims).fill(-Infinity);
      for (let i = 0; i < data.length; i++) {
        const v = data[i];
        if (!Number.isFinite(v)) throw new Error(`Non-finite ${type} at ${i}`);
        const d = i % dims;
        if (v < acc.min[d]) acc.min[d] = v;
        if (v > acc.max[d]) acc.max[d] = v;
      }
    }
    return g.accessors.push(acc) - 1;
  }

  const { furPng, grainPng } = buildFurAndGrainTextures(hubRelief512);
  g.images.push(
    { bufferView: pushBuffer(furPng), mimeType: 'image/png', name: 'Hub directional brushed fur' },
    { bufferView: pushBuffer(grainPng), mimeType: 'image/png', name: 'Matte fine surface grain' },
  );

  // Palette: Sylvan Fox-Kit "Briarkit" (Spriglet emerald/cream botanicals + Rimekin warm russet/umbral contrast)
  const palette = [
    '#fcf2dc', // 0: Plush warm cream-ivory (chest bib, muzzle, ear tufts, tail tip) [FUR]
    '#182a34', // 1: Deep forest-umbral undercoat & stockings [FUR]
    '#1f1525', // 2: Glossy obsidian eye lash / pupil / wet button nose [SHINE]
    '#d86832', // 3: Rich toasted chestnut-russet primary coat [FUR]
    '#f6b942', // 4: Honey-amber gold iris ring / botanical seed / cuff ring [DETAIL]
    '#49e3be', // 5: Dew-jade crystal highlight & forehead diamond [SHINE]
    '#17786a', // 6: Deep sylvan-emerald ruff / leaf crown / mantle mid-tier [FUR]
    '#fffdf5', // 7: Crisp eye sclera & primary catchlight [SHINE]
    '#f18c72', // 8: Warm peach inner ear pinna [DETAIL]
    '#66cf86', // 9: Fresh sprout-leaf green crown blade & Spriglet chest seed [FUR]
    '#24584c', // 10: Deep moss shadow leaf base [FUR]
    '#ffe49c', // 11: Warm secondary eye catchlight [SHINE]
    '#344856', // 12: Soft slate paw pad cushions & nose bridge highlight [DETAIL]
    '#f2974c', // 13: Warm apricot-amber cheek mask & toe fur [FUR]
    '#87dfd0', // 14: Pale frost-mint collar tips & mantle highlights [FUR]
    '#e87e58', // 15: Soft cinnamon ear-cup transition [FUR]
    '#299e66', // 16: Vibrant emerald outer iris & whisker pore accent [SHINE]
    '#3c1623', // 17: Deep maroon mouth cavity [DETAIL]
    '#f27c79', // 18: Rose tongue [SHINE]
    '#f3ebd6', // 19: Smooth ivory fangs & claws [SHINE]
  ];

  const furIndices = new Set([0, 1, 3, 6, 9, 10, 13, 14, 15]);
  const shineIndices = new Set([2, 5, 7, 11, 16, 18, 19]);

  palette.forEach((hex, i) => {
    const fluffy = furIndices.has(i);
    const shine = shineIndices.has(i);
    const rgb = new T.Color(hex).toArray().map((x) => Math.min(1, x * (fluffy ? 1.15 : 1.07)));
    g.materials.push({
      name: `${fluffy ? 'BrushedFur' : shine ? 'GlossDetail' : 'MatteDetail'}_${i}`,
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorFactor: [...rgb, 1],
        baseColorTexture: { index: fluffy ? 0 : 1 },
        roughnessFactor: fluffy ? 0.99 : shine ? 0.34 : 0.78,
        metallicFactor: 0,
      },
      extensions: {
        KHR_materials_specular: {
          specularFactor: fluffy ? 0.025 : shine ? 0.58 : 0.12,
        },
      },
    });
  });

  const batches = {};
  const ids = {};
  function node(name, parent = null, translation = [0, 0, 0]) {
    const idx = g.nodes.push({ name, translation }) - 1;
    ids[name] = idx;
    if (parent !== null) (g.nodes[parent].children ??= []).push(idx);
    return idx;
  }

  function surface(nodeId, matIdx, uSteps, vSteps, fn, reverse = false) {
    const group = (batches[nodeId] ??= {});
    const prim = (group[matIdx] ??= { pos: [], ind: [] });
    const base = prim.pos.length / 3;
    for (let j = 0; j <= vSteps; j++) {
      for (let i = 0; i < uSteps; i++) {
        const pt = fn((i * tau) / uSteps, j / vSteps);
        prim.pos.push(pt[0], pt[1], pt[2]);
        if (j < vSteps) {
          const a = base + j * uSteps + i;
          const b = base + j * uSteps + ((i + 1) % uSteps);
          if (reverse) prim.ind.push(a, b, a + uSteps, b, b + uSteps, a + uSteps);
          else prim.ind.push(a, a + uSteps, b, b, a + uSteps, b + uSteps);
        }
      }
    }
  }

  const sp = (x, k) => Math.sign(x) * abs(x) ** k;

  function oval(nodeId, col, x, y, z, w, h, d, rotZ = 0, k = 1, n = 14, m = 9, taper = 0, rotX = 0) {
    const cz = cos(rotZ), sz = sin(rotZ);
    const cx = cos(rotX), sx = sin(rotX);
    surface(nodeId, col, n, m, (a, t) => {
      const f = (t - 0.5) * PI;
      const X0 = w * sp(cos(f) * cos(a), k) * (1 - taper * sin(f));
      const Y0 = h * sp(sin(f), k);
      const Z0 = d * sp(cos(f) * sin(a), k) * (1 - 0.35 * taper * sin(f));
      const X1 = X0 * cz - Y0 * sz;
      const Y1 = Y0 * cz + X0 * sz;
      const Y2 = Y1 * cx - Z0 * sx;
      const Z2 = Z0 * cx + Y1 * sx;
      return [x + X1, y + Y2, z + Z2];
    });
  }

  function tube(nodeId, col, points, radiusFn, n = 10) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    const steps = points.length * 3;
    const frames = curve.computeFrenetFrames(steps, false);
    surface(
      nodeId,
      col,
      n,
      steps,
      (a, t) => {
        const j = Math.min(steps, Math.round(t * steps));
        const q = curve.getPointAt(t);
        const rad = typeof radiusFn === 'number' ? radiusFn : radiusFn(t);
        return q
          .addScaledVector(frames.normals[j], rad * cos(a))
          .addScaledVector(frames.binormals[j], rad * sin(a))
          .toArray();
      },
      true,
    );
  }

  // Sculpted quadratic-Bezier tapered fur lock / botanical leaf blade with raised mid-ridge
  function plume(nodeId, col, a, b, c, w, d, steps = 8, n = 9) {
    surface(nodeId, col, n, steps, (q, t) => {
      const u = 1 - t;
      const p = [
        a[0] * u * u + 2 * b[0] * t * u + c[0] * t * t,
        a[1] * u * u + 2 * b[1] * t * u + c[1] * t * t,
        a[2] * u * u + 2 * b[2] * t * u + c[2] * t * t,
      ];
      const dx = u * (b[0] - a[0]) + t * (c[0] - b[0]);
      const dy = u * (b[1] - a[1]) + t * (c[1] - b[1]);
      const len = Math.hypot(dx, dy) || 1;
      const r = (0.52 + 0.69 * sin(t ** 0.75 * PI)) * (1 - t) ** 0.5;
      const X = w * cos(q) * r;
      const Z = d * sp(sin(q), 0.8) * r;
      return [p[0] + (X * dy) / len, p[1] - (X * dx) / len, p[2] + Z];
    });
  }

  // ---- Rig Hierarchy (strictly matches Grove contract: body, head, armL, armR, legL, legR) ----
  const root = node('Briarkit');
  const body = node('body', root, [0, 0.605, 0]);
  const head = node('head', body, [0, 0.535, 0.05]);
  const face = node('expression', head, [0, 0.005, 0.286]);
  const tail = node('brush', body, [0, -0.112, -0.202]);
  const crown = node('crown', head, [0, 0.278, 0.055]);

  // ---- Torso, Cream Plush Belly Bib & Spriglet 3-Seed Botanical Emblem ----
  oval(body, 1, 0, 0.004, 0, 0.288, 0.352, 0.242, 0, 0.93, 22, 15, 0.11);
  oval(body, 3, 0, 0.085, -0.045, 0.268, 0.265, 0.224, 0, 0.92, 18, 12, 0.08);
  oval(body, 6, 0, 0.048, 0.118, 0.228, 0.256, 0.148, 0, 0.93, 18, 13);
  oval(body, 0, 0, 0.036, 0.184, 0.184, 0.232, 0.109, 0, 0.88, 20, 13);
  // Spriglet-inspired 3-seed botanical emblem nestled on the lower cream belly bib
  plume(body, 6, [0, 0.015, 0.278], [0, -0.032, 0.294], [0, -0.086, 0.276], 0.032, 0.018, 6, 8);
  for (const s of [-1, 1]) {
    plume(body, 4, [s * 0.034, -0.015, 0.272], [s * 0.068, -0.052, 0.282], [s * 0.084, -0.094, 0.264], 0.024, 0.015, 6, 8);
  }

  // ---- Head, Cheek Mask & Forehead Dew-Jade Blaze ----
  oval(head, 3, 0, 0.032, 0, 0.358, 0.312, 0.31, 0, 0.91, 28, 18, 0.06);
  oval(head, 13, 0, -0.062, 0.126, 0.332, 0.209, 0.195, 0, 0.89, 24, 13);
  oval(head, 0, 0, -0.096, 0.204, 0.214, 0.106, 0.114, 0, 0.9, 18, 10);
  // Sculpted jade dewdrop diamond on forehead
  plume(head, 5, [0, 0.212, 0.268], [0, 0.155, 0.312], [0, 0.088, 0.316], 0.036, 0.019, 6, 8);
  plume(head, 14, [0, 0.216, 0.266], [0, 0.248, 0.246], [0, 0.274, 0.216], 0.026, 0.015, 5, 7);

  // ---- Botanical Sprout & Golden Fur Crown (Spriglet + Rimekin synthesis) ----
  plume(crown, 4, [-0.088, -0.015, 0.01], [0.004, 0.128, 0.04], [0.098, 0.118, -0.038], 0.068, 0.064, 7, 8);
  plume(crown, 13, [-0.048, 0.008, 0.068], [0.082, 0.085, 0.052], [0.152, 0.055, -0.035], 0.058, 0.058, 7, 8);
  for (const s of [-1, 1]) {
    plume(crown, 9, [s * 0.018, 0.012, -0.01], [s * 0.135, 0.155, -0.035], [s * 0.245, 0.195, -0.115], 0.066, 0.026, 8, 10);
    plume(crown, 6, [s * 0.012, 0.004, -0.028], [s * 0.095, 0.105, -0.075], [s * 0.175, 0.128, -0.165], 0.052, 0.022, 7, 8);
  }

  // ---- Multi-Tier Neck Scarf, Collar Ruff & Shoulder Base ----
  oval(body, 6, 0, 0.276, -0.034, 0.384, 0.164, 0.312, 0, 0.88, 22, 12);
  oval(body, 14, 0, 0.245, 0.008, 0.372, 0.122, 0.32, 0, 0.86, 22, 12);
  oval(body, 0, 0, 0.24, 0.024, 0.38, 0.105, 0.315, 0, 0.9, 22, 12);

  // ---- Symmetric Ears, Cheek Whiskers, Almond Eyes, Mantle & Limbs ----
  for (const s of [-1, 1]) {
    // Tall swept lynx/fox ears with layered outer guard fur, emerald trim, peach pinna, cream tufts & tip streamers
    const ear = node(`ear${s}`, head, [s * 0.214, 0.194, -0.02]);
    plume(ear, 1, [0, 0, 0], [0.14 * s, 0.114, -0.01], [s * 0.232, 0.382, -0.052], 0.138, 0.078, 12, 14);
    plume(ear, 6, [0, 0, 0.02], [0.132 * s, 0.122, 0.008], [s * 0.208, 0.342, -0.026], 0.122, 0.08, 11, 12);
    plume(ear, 8, [0.016 * s, 0.018, 0.08], [0.118 * s, 0.114, 0.078], [0.186 * s, 0.274, 0.025], 0.078, 0.04, 8, 9);
    plume(ear, 0, [0.014 * s, 0.024, 0.103], [0.082 * s, 0.094, 0.102], [0.136 * s, 0.182, 0.096], 0.05, 0.018, 7, 8);
    plume(ear, 1, [0.172 * s, 0.272, -0.012], [0.23 * s, 0.386, -0.064], [0.228 * s, 0.462, -0.136], 0.029, 0.017, 7, 8);
    plume(ear, 6, [0.184 * s, 0.26, -0.022], [0.252 * s, 0.324, -0.084], [0.274 * s, 0.388, -0.104], 0.024, 0.017, 6, 8);

    // 3-tier swept cheek whisker locks + temple guard tufts
    for (let j = 0; j < 3; j++) {
      const h = 0.058 - j * 0.06;
      const x = 0.236 + 0.012 * j;
      plume(
        head,
        [6, 14, 0][j],
        [s * x, h, 0.076],
        [s * (0.412 - j * 0.028), h - 0.028, 0.14],
        [s * (0.502 - j * 0.036), h + 0.068 - j * 0.074, 0.03],
        0.086,
        0.074,
        8,
        9,
      );
    }
    plume(head, 1, [s * 0.114, 0.232, 0.15], [s * 0.18, 0.154, 0.236], [s * 0.244, 0.114, 0.21], 0.038, 0.018, 6, 8);
    plume(head, 3, [s * 0.2, 0.21, 0.132], [s * 0.24, 0.148, 0.2], [s * 0.276, 0.128, 0.15], 0.026, 0.015, 6, 8);

    // Multi-layered almond eyes (lash socket, sclera, emerald outer iris, honey-gold inner iris, pupil, twin catchlights)
    const ang = 0.23 * s;
    oval(face, 2, s * 0.145, 0.017, -0.021, 0.105, 0.101, 0.051, ang, 0.85, 20, 12);
    oval(face, 7, s * 0.144, 0.009, -0.014, 0.091, 0.085, 0.053, ang, 0.91, 18, 12);
    oval(face, 16, s * 0.128, 0.01, 0.008, 0.068, 0.079, 0.041, ang, 0.97, 18, 11);
    oval(face, 4, s * 0.127, 0.024, 0.016, 0.058, 0.062, 0.038, ang, 0.95, 16, 10);
    oval(face, 2, s * 0.126, 0.021, 0.035, 0.03, 0.068, 0.028, 0, 0.86, 16, 10);
    oval(face, 7, s * 0.126 - 0.018, 0.053, 0.061, 0.02, 0.023, 0.009, 0, 1, 10, 8);
    oval(face, 11, s * 0.126 + 0.024, -0.022, 0.054, 0.011, 0.009, 0.005, 0, 1, 8, 6);

    // Expressive sculpted brow plume
    plume(head, 1, [s * 0.056, 0.094, 0.298], [s * 0.128, 0.116, 0.308], [s * 0.264, 0.146, 0.238], 0.025, 0.016, 7, 8);

    // Cream muzzle cheek puff, 3 whisker pore dots & upper ivory fang
    oval(head, 0, s * 0.059, -0.092, 0.303, 0.088, 0.051, 0.065, 0, 0.93, 14, 10);
    for (let j = 0; j < 3; j++) {
      oval(head, 3, s * (0.085 + 0.021 * j), -0.095 + 0.009 * (j % 2), 0.364 - j * 0.006, 0.0055, 0.0055, 0.005, 0, 1, 7, 5);
    }
    plume(head, 19, [s * 0.08, -0.123, 0.362], [s * 0.082, -0.151, 0.371], [s * 0.072, -0.179, 0.371], 0.016, 0.013, 6, 8);

    // Layered outer shoulder & back mantle swept over shoulder seams
    for (let j = 0; j < 3; j++) {
      const y = 0.342 - 0.068 * j;
      plume(
        body,
        [1, 6, 14][j],
        [s * 0.19, y, -0.096],
        [s * 0.402, y - 0.016, -0.11],
        [s * (0.538 - 0.02 * j), y - 0.11, -0.16],
        0.112,
        0.148,
        8,
        9,
      );
    }
    // Front chest ruff main locks
    for (let j = 0; j < 3; j++) {
      const x = 0.07 + 0.092 * j;
      plume(
        body,
        j === 2 ? 14 : 0,
        [s * x, 0.254, 0.22 - 0.02 * j],
        [s * (x + 0.034), 0.162 + 0.028 * j, 0.298 - 0.042 * j],
        [s * (x + 0.082), 0.058 + 0.058 * j, 0.268 - 0.026 * j],
        0.071,
        0.062,
        7,
        8,
      );
    }

    // ---- Forelimbs (`armL` on +X, `armR` on -X) with Dew-Crystal Wrist Cuffs, Digits & Claws ----
    const arm = node(s > 0 ? 'armL' : 'armR', body, [s * 0.314, 0.16, 0.018]);
    const leg = node(s > 0 ? 'legL' : 'legR', root, [s * 0.166, 0.34, 0]);

    oval(arm, 3, s * 0.036, -0.128, 0.013, 0.105, 0.208, 0.106, s * 0.24, 0.94, 14, 9);
    oval(arm, 1, s * 0.088, -0.258, 0.054, 0.144, 0.175, 0.15, s * 0.29, 0.89, 14, 9);
    oval(arm, 6, s * 0.089, -0.248, 0.072, 0.146, 0.108, 0.144, s * 0.26, 0.86, 14, 9);
    oval(arm, 4, s * 0.082, -0.212, 0.062, 0.136, 0.028, 0.136, s * 0.25, 0.88, 14, 7);
    plume(arm, 5, [s * 0.08, -0.276, 0.184], [s * 0.088, -0.218, 0.232], [s * 0.058, -0.118, 0.166], 0.052, 0.022, 6, 8);
    oval(arm, 1, s * 0.124, -0.37, 0.104, 0.141, 0.129, 0.139, s * 0.25, 0.9, 14, 9);
    for (let k = -1; k <= 1; k++) {
      const x = s * (0.118 + k * 0.076);
      oval(arm, 12, x, -0.399, 0.167, 0.052, 0.076, 0.062, s * 0.18, 0.95, 10, 7);
      plume(arm, 19, [x, -0.42, 0.183], [x + 0.012 * s, -0.47, 0.239], [x, -0.514, 0.239], 0.031, 0.037, 6, 8);
    }

    // ---- Hind Legs (`legL`, `legR`) Grounded at y = 0 with Ankle Ruff, 3 Plush Toe Beans & Claws ----
    oval(leg, 1, 0, -0.071, 0, 0.128, 0.188, 0.131, 0, 0.95, 14, 9);
    oval(leg, 6, 0, -0.167, 0.008, 0.148, 0.066, 0.155, 0, 0.82, 14, 9);
    oval(leg, 3, 0, -0.211, 0.038, 0.143, 0.095, 0.17, 0, 0.89, 16, 11);
    oval(leg, 1, 0, -0.266, 0.065, 0.158, 0.071, 0.189, 0, 0.75, 16, 10);
    for (let k = -1; k <= 1; k++) {
      oval(leg, 13, k * 0.086, -0.249, 0.171, 0.067, 0.078, 0.082, 0, 0.85, 10, 7);
      oval(leg, 19, k * 0.086, -0.275, 0.228, 0.034, 0.033, 0.051, 0, 0.89, 9, 6);
    }
  }

  // ---- Closed Eyelids (`closedLids`) & Articulated Jaw + Mouth Interior (`jaw`, `mouthInterior`) ----
  const lids = node('closedLids', head, [0, 0.005, 0.292]);
  for (const s of [-1, 1]) {
    tube(
      lids,
      2,
      [
        [s * 0.056, 0.009, 0.02],
        [s * 0.129, -0.016, 0.014],
        [s * 0.211, 0.024, -0.017],
      ],
      (t) => 0.013 * sin(PI * t) ** 0.53,
      6,
    );
  }

  const jaw = node('jaw', head, [0, -0.123, 0.254]);
  const gape = node('mouthInterior', head, [0, -0.12, 0.335]);
  oval(gape, 17, 0, -0.055, 0.002, 0.112, 0.064, 0.026, 0, 0.81, 18, 11);
  oval(jaw, 0, 0, -0.039, 0.043, 0.122, 0.041, 0.065, 0, 0.87, 16, 10);
  oval(jaw, 17, 0, -0.016, 0.072, 0.108, 0.015, 0.038, 0, 0.91, 14, 8);
  oval(jaw, 18, 0, -0.006, 0.088, 0.074, 0.013, 0.031, 0, 0.86, 14, 8);

  // ---- Secondary Micro Fur Locks (Collar Bib, Cheek Whisker Fringe & Forehead Brow Locks) ----
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const x = s * (0.03 + 0.042 * i);
      const y = 0.248 + 0.015 * i;
      plume(
        body,
        i % 3 === 2 ? 14 : 0,
        [x, y, 0.272 - 0.013 * i],
        [x * 1.19, y - 0.064, 0.386 - 0.022 * i],
        [x * 1.37, y - 0.206 + 0.013 * i, 0.332 - 0.019 * i],
        0.046,
        0.042,
        5,
        6,
      );
    }
    for (let i = 0; i < 5; i++) {
      const x = s * (0.196 + 0.022 * i);
      const y = -0.027 - i * 0.025;
      plume(
        head,
        i % 2 ? 14 : 0,
        [x, y, 0.202 - 0.015 * i],
        [x + s * 0.092, y - 0.007, 0.22 - 0.014 * i],
        [x + s * (0.145 - 0.009 * i), y - 0.09, 0.132 - 0.011 * i],
        0.037,
        0.038,
        5,
        6,
      );
    }
    for (let i = 0; i < 3; i++) {
      plume(
        head,
        i === 1 ? 13 : 3,
        [s * (0.06 + i * 0.05), 0.248, 0.134],
        [s * (0.09 + i * 0.048), 0.186, 0.235],
        [s * (0.097 + i * 0.06), 0.128, 0.265 - 0.019 * i],
        0.033,
        0.024,
        5,
        6,
      );
    }
  }

  // ---- Glossy Wet Button Nose & Specular Highlight ----
  oval(head, 2, 0, -0.071, 0.368, 0.046, 0.033, 0.026, 0, 0.8, 16, 10, -0.4);
  oval(head, 12, 0, -0.058, 0.39, 0.027, 0.007, 0.006, 0, 1, 10, 6);

  // ---- Lush 4-Tier Plumed Sylvan Fox Tail (`brush`) ----
  tube(
    tail,
    3,
    [
      [0, 0, 0],
      [0.14, -0.085, -0.215],
      [0.34, 0.045, -0.355],
      [0.46, 0.265, -0.42],
    ],
    (t) => 0.076 + 0.046 * sin(t * PI * 0.85),
    12,
  );
  plume(tail, 3, [0.16, -0.07, -0.21], [0.39, 0.06, -0.38], [0.48, 0.27, -0.44], 0.142, 0.132, 8, 10);
  plume(tail, 6, [0.34, 0.035, -0.345], [0.54, 0.24, -0.42], [0.57, 0.47, -0.36], 0.148, 0.136, 9, 10);
  plume(tail, 4, [0.44, 0.185, -0.395], [0.56, 0.36, -0.38], [0.53, 0.56, -0.335], 0.132, 0.122, 8, 9);
  plume(tail, 0, [0.47, 0.315, -0.375], [0.58, 0.495, -0.325], [0.46, 0.685, -0.275], 0.116, 0.108, 8, 10);
  for (const s of [-1, 1]) {
    plume(tail, 14, [0.41 + s * 0.04, 0.22, -0.38], [0.52 + s * 0.09, 0.39, -0.35], [0.46 + s * 0.06, 0.58, -0.3], 0.074, 0.068, 7, 8);
  }

  // ---- Reverse-View Back Mantle & Nape Guard Plumes (Zero Exposed Shoulder/Neck Seams) ----
  for (const s of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const x = 0.052 + j * 0.096;
      plume(
        body,
        [14, 6, 9][j],
        [s * x, 0.332, -0.214 + j * 0.025],
        [s * (x + 0.034), 0.198, -0.382 + j * 0.023],
        [s * (x + 0.108), 0.068 + j * 0.035, -0.264 + j * 0.024],
        0.08,
        0.054,
        7,
        8,
      );
    }
    plume(head, 3, [s * 0.052, 0.236, -0.126], [s * 0.118, 0.172, -0.286], [s * 0.154, 0.056, -0.274], 0.048, 0.026, 7, 8);
    plume(head, 13, [s * 0.134, 0.208, -0.142], [s * 0.174, 0.168, -0.256], [s * 0.214, 0.1, -0.24], 0.036, 0.022, 7, 8);
  }
  plume(body, 0, [0, 0.328, -0.216], [0, 0.21, -0.396], [0, 0.038, -0.288], 0.078, 0.058, 7, 8);

  // ---- Pack Meshes with Smooth Vertex Normals & Directional Fur UV Projection ----
  let totalTriangles = 0;
  for (const [nodeKey, group] of Object.entries(batches)) {
    const nodeIdx = Number(nodeKey);
    const primitives = [];
    for (const [matKey, { pos, ind }] of Object.entries(group)) {
      const geom = new T.BufferGeometry();
      geom.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geom.setIndex(ind);
      geom.computeVertexNormals();
      const uv = [];
      const uScale = nodeIdx === head ? 1.15 : 1.58;
      for (let i = 0; i < pos.length; i += 3) {
        const x = pos[i], y = pos[i + 1], z = pos[i + 2];
        uv.push((x + 0.62 * z) * uScale, (-y + 0.25 * z - 0.21 * x * x) * 1.34);
      }
      totalTriangles += ind.length / 3;
      primitives.push({
        material: Number(matKey),
        indices: pack(ind, 'SCALAR', true),
        attributes: {
          TEXCOORD_0: pack(uv, 'VEC2'),
          POSITION: pack(pos, 'VEC3'),
          NORMAL: pack(geom.attributes.normal.array, 'VEC3'),
        },
      });
    }
    g.nodes[nodeIdx].mesh = g.meshes.push({ primitives }) - 1;
  }

  // ---- Analytical Foot-Contact Floor Solver (`y = 0` grounding across rotations) ----
  const contact = (legNode, pitchAngle) => {
    let minY = Infinity;
    const cp = cos(pitchAngle), spn = sin(pitchAngle);
    for (const { pos } of Object.values(batches[legNode])) {
      for (let j = 1; j < pos.length; j += 3) {
        const yRot = pos[j] * cp - pos[j + 1] * spn;
        if (yRot < minY) minY = yRot;
      }
    }
    return -minY - 0.34;
  };

  // Shift rest-pose leg Y so rest pose itself is strictly grounded at y = 0.000
  const restOffset = contact(ids.legL, 0);
  g.nodes[ids.legL].translation[1] += restOffset;
  g.nodes[ids.legR].translation[1] += restOffset;

  // ---- All 6 Seamless Loop Animations (`idle`, `walk`, `happy`, `sleep`, `attack`, `swim`) ----
  const clipDurations = { idle: 2.8, walk: 1.04, happy: 1.54, sleep: 3.6, attack: 1.14, swim: 1.8 };
  const N = 48;

  for (const [name, duration] of Object.entries(clipDurations)) {
    const anim = { name, channels: [], samplers: [] };
    const timeAcc = pack(Array.from({ length: N + 1 }, (_, i) => (i / N) * duration), 'SCALAR');
    const tracks = {};

    for (let i = 0; i <= N; i++) {
      // Exact periodic seam: i === N evaluates identical phase to i === 0 where periodic
      const t = i / N;
      const a = t * tau;
      const b = sin(a);
      const c = cos(a);
      const hit = Math.exp(-((t - 0.48) ** 2) / 0.006) * sin(PI * t) ** 2;
      const wind = Math.exp(-((t - 0.25) ** 2) / 0.008) * sin(PI * t);
      const jump = Math.max(0, sin(a - 0.4)) ** 1.4;

      const key = (n, prop, vals) => (tracks[`${n}:${prop}`] ??= []).push(...vals);
      const rot = (n, x = 0, y = 0, z = 0) =>
        key(n, 'rotation', new T.Quaternion().setFromEuler(new T.Euler(x, y, z)).toArray());
      const move = (n, dx, dy, dz) =>
        key(
          n,
          'translation',
          g.nodes[n].translation.map((v, k) => v + [dx, dy, dz][k]),
        );

      const idle = name === 'idle';
      const walk = name === 'walk';
      const happy = name === 'happy';
      const sleep = name === 'sleep';
      const attack = name === 'attack';
      const swim = name === 'swim';

      // Blink & closed sleep lids
      const blinkPulse = Math.exp(-((t - 0.73) ** 2) / 0.0006) * sin(PI * t) ** 2;
      const blink = sleep ? 0.001 : happy ? 0.94 - 0.42 * jump : attack ? 1 - 0.44 * hit : 1 - 0.95 * blinkPulse;
      key(face, 'scale', [1, blink, sleep ? 0.001 : 1]);
      key(lids, 'scale', sleep ? [1, 1, 1] : [0.001, 0.001, 0.001]);

      // Articulated jaw & mouth interior breathing / cheering / attack roar
      const open = idle
        ? 0.11 + 0.075 * (1 - c)
        : walk
          ? 0.25 + 0.11 * sin(2 * a)
          : happy
            ? 0.34 + 0.58 * jump
            : sleep
              ? 0.015 + 0.03 * (1 - c)
              : attack
                ? 0.08 + 0.92 * hit
                : 0.15 + 0.16 * (1 - c);
      rot(jaw, open * 0.74, 0, 0);
      key(gape, 'scale', [0.91 + 0.09 * open, 0.23 + 0.65 * open, 1]);

      // Botanical crown gentle secondary follow-through
      rot(crown, 0.08 * sin(a - 0.5) + (attack ? -0.22 * hit : 0), 0, 0.06 * cos(a - 0.4));

      // Root & torso weight, tail brush follow-through
      const bounce = happy ? 0.24 * jump : swim ? 0.11 + 0.045 * b : 0;
      rot(
        tail,
        0.13 * c,
        swim ? 0.44 * b : happy ? 0.33 * sin(2 * a) : 0.28 * b,
        sleep ? 0.52 : happy ? 0.26 + 0.08 * c : 0.11 * c,
      );
      move(root, 0, bounce, attack ? 0.27 * hit - 0.065 * wind : 0);
      move(
        body,
        walk ? 0.036 * c : 0,
        sleep ? -0.038 + 0.015 * b : walk ? 0.028 * b * b : happy ? 0.024 * b : attack ? -0.054 * wind : 0.018 * b,
        0,
      );
      rot(
        body,
        swim ? 0.71 + 0.1 * c : sleep ? 0.19 + 0.044 * c : attack ? 0.26 * hit - 0.15 * wind : 0.032 * b,
        walk ? 0.12 * b : attack ? 0.72 * wind - 0.68 * hit : idle ? 0.16 * b : 0,
        happy ? 0.16 * b : walk ? -0.06 * c : sleep ? 0.15 : 0.028 * c,
      );
      rot(
        head,
        swim ? -0.55 : sleep ? 0.1 : happy ? -0.19 * jump : attack ? -0.19 * hit : 0.046 * b,
        attack ? 0.5 * hit - 0.43 * wind : idle ? 0.18 * sin(a + 0.3) : 0,
        idle ? 0.095 * sin(a + 0.9) : sleep ? 0.16 : 0,
      );

      for (const s of [-1, 1]) {
        const arm = s > 0 ? ids.armL : ids.armR;
        const leg = s > 0 ? ids.legL : ids.legR;
        const step = s * b;
        const lift = Math.max(0, step);
        rot(
          arm,
          walk
            ? 0.58 * step
            : swim
              ? 1.18 + 0.8 * step
              : attack
                ? s > 0
                  ? -1.64 * hit - 0.42 * wind
                  : 0.6 * hit - 0.52 * wind
                : happy
                  ? -0.44
                  : idle
                    ? -0.08 * c
                    : 0,
          swim ? s * 0.35 * c : 0,
          s *
            (happy
              ? 1.76 * jump + 0.19
              : swim
                ? 0.68 + 0.56 * step
                : attack
                  ? 0.46 * wind
                  : idle
                    ? 0.1 + 0.085 * b
                    : sleep
                      ? -0.15
                      : 0.1),
        );
        const theta = walk ? -0.54 * s * c : attack ? -0.34 * s * hit : sleep ? -0.39 : 0;
        rot(
          leg,
          swim ? 0.86 + 0.44 * step : happy ? 0.48 * jump * s : theta,
          0,
          happy ? 0.22 * s * jump : 0,
        );
        const footDelta = contact(leg, theta) - restOffset;
        move(leg, 0, (walk ? 0.08 * lift : 0) + (swim ? 0 : footDelta), 0);
        rot(
          ids[`ear${s}`],
          0.11 * sin(a - 0.7) + (attack ? 0.52 * hit : 0),
          s * 0.086 * c,
          s *
            (sleep
              ? -0.48 + 0.036 * b
              : happy
                ? 0.32 * sin(2 * a)
                : walk
                  ? 0.125 * sin(2 * a - 0.5)
                  : 0.104 * sin(a - 0.6)),
        );
      }
    }

    for (const [trackKey, data] of Object.entries(tracks)) {
      const [nodeId, targetPath] = trackKey.split(':');
      const samplerIdx =
        anim.samplers.push({
          input: timeAcc,
          output: pack(data, targetPath === 'rotation' ? 'VEC4' : 'VEC3'),
          interpolation: 'LINEAR',
        }) - 1;
      anim.channels.push({ target: { node: Number(nodeId), path: targetPath }, sampler: samplerIdx });
    }
    g.animations.push(anim);
  }

  g.buffers = [{ byteLength: offset }];
  let jsonBuf = Buffer.from(JSON.stringify(g));
  jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc((4 - (jsonBuf.length % 4)) % 4, 0x20)]);
  const u32 = (...vals) => Buffer.from(new Uint32Array(vals).buffer);
  const glb = Buffer.concat([
    u32(0x46546c67, 2, 28 + jsonBuf.length + offset, jsonBuf.length, 0x4e4f534a),
    jsonBuf,
    u32(offset, 0x004e4942),
    ...bin,
  ]);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, glb);
  return { bytes: glb.length, triangles: Math.round(totalTriangles), materials: g.materials.length, animations: g.animations.map((a) => a.name) };
}

async function submitFlamencoClusterRenders(afterGlb, beforeGlb) {
  const farmDir = 'R:\\GroveBriarkit';
  fs.mkdirSync(farmDir, { recursive: true });

  const stagePy = path.join(__dirname, 'stage_briarkit_renders.py');
  execFileSync(
    BLENDER_EXE,
    ['-b', '--factory-startup', '--python-exit-code', '1', '-P', stagePy, '--', afterGlb, beforeGlb, farmDir],
    { windowsHide: true, stdio: 'inherit' },
  );

  // Worker tags & verified Hub performance.json devices (`Don-Juan`: OPTIX, `Prodigy`/`God`: CPU in Blender 5.3)
  const clusterJobs = [
    {
      key: 'sprite25',
      name: 'GroveBriarkit 25-Frame Cycles Sprite Bake (OptiX)',
      worker: 'Don-Juan',
      tag: '17cce4ba-bb55-4d34-a974-c3e859edb6ac',
      device: 'OPTIX',
      blendfile: 'R:\\GroveBriarkit\\briarkit_sprite25.blend',
      outDir: 'R:\\outputs\\GroveBriarkit\\Don-Juan\\sprite25',
      frames: '1-25',
    },
    {
      key: 'anims',
      name: 'GroveBriarkit 6-Clip Motion Proof (Prodigy)',
      worker: 'Prodigy',
      tag: 'b22f88c1-ea89-40d2-a6ec-a5341628d0da',
      device: 'CPU',
      blendfile: 'R:\\GroveBriarkit\\briarkit_anims.blend',
      outDir: 'R:\\outputs\\GroveBriarkit\\Prodigy\\anims',
      frames: '1-6',
    },
    {
      key: 'compare',
      name: 'GroveBriarkit Before-vs-After Proof (God)',
      worker: 'God',
      tag: '4cb47c74-fd8c-49c8-92df-dd0a095f88fb',
      device: 'CPU',
      blendfile: 'R:\\GroveBriarkit\\briarkit_compare.blend',
      outDir: 'R:\\outputs\\GroveBriarkit\\God\\compare',
      frames: '1',
    },
  ];

  const submitted = [];
  for (const cj of clusterJobs) {
    const payload = {
      name: cj.name,
      submitter_platform: 'windows',
      priority: 75,
      type: 'hub-cycles',
      worker_tag: cj.tag,
      metadata: { target_worker: cj.worker, quality: 'game', device: cj.device },
      settings: {
        blendfile: cj.blendfile,
        render_output_path: `${cj.outDir}\\######`,
        frames: cj.frames,
        quality: 'game',
        device: cj.device,
      },
    };
    const r = await fetch(`${FLAMENCO_URL}/api/v3/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30000),
    });
    if (!r.ok) throw new Error(`Flamenco submit ${cj.key} failed: HTTP ${r.status} ${await r.text()}`);
    const j = await r.json();
    console.log(`[Hub Flamenco] Dispatched ${cj.name} -> ${cj.worker} (job ${j.id})`);
    submitted.push({ ...cj, id: j.id });
  }
  return submitted;
}

async function waitForHubJobs(flamencoJobs, bakeJobId) {
  const pending = new Set(flamencoJobs.map((j) => j.id));
  let bakeDone = !bakeJobId;

  for (let tick = 0; tick < 90; tick++) {
    for (const fj of flamencoJobs) {
      if (!pending.has(fj.id)) continue;
      const st = await hubApi('GET', `/api/flamenco/job?id=${fj.id}`);
      const status = st.job?.status;
      if (status === 'completed') {
        console.log(`[Hub Flamenco] Completed ${fj.key} on ${fj.worker}!`);
        pending.delete(fj.id);
      } else if (status === 'failed' || status === 'canceled') {
        throw new Error(`Flamenco job ${fj.name} (${fj.id}) ${status}`);
      }
    }
    if (!bakeDone) {
      const bj = await hubApi('GET', '/api/game-bridge/jobs');
      const hit = (bj.jobs || []).find((x) => x.id === bakeJobId);
      if (hit && hit.state === 'Done') {
        console.log(`[Hub Game Bridge] Completed 25-frame sprite bake (${hit.label})`);
        bakeDone = true;
      } else if (hit && hit.state === 'Failed') {
        throw new Error(`Hub sprite bake failed: ${(hit.log || []).join(' | ')}`);
      }
    }
    if (pending.size === 0 && bakeDone) return;
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error(`Timed out waiting for Hub jobs (remaining Flamenco: ${[...pending].join(',')}, bakeDone=${bakeDone})`);
}

async function main() {
  const scratchDir = path.join(WORKTREE_ROOT, '.hub-scratch');
  fs.mkdirSync(scratchDir, { recursive: true });
  const beforeGlb = path.join(scratchDir, 'fluffkit_before.glb');
  if (!fs.existsSync(beforeGlb)) {
    const origBytes = execFileSync('git', ['-C', WORKTREE_ROOT, 'show', 'HEAD:public/models/fluffkit.glb'], {
      windowsHide: true,
      maxBuffer: 8 * 1024 * 1024,
    });
    fs.writeFileSync(beforeGlb, origBytes);
  }

  // 1. Pull Hub Stillroom GPU-synthesized fur fiber map
  const hubRelief = await fetchHubFurRelief(512, scratchDir);

  // 2. Generate Briarkit (`fluffkit.glb`)
  const stagedGlb = path.join(scratchDir, 'fluffkit.glb');
  const stats = generateBriarkitGlb(stagedGlb, hubRelief);
  console.log(`[Briarkit GLB] Built ${stats.triangles} triangles, ${(stats.bytes / 1024).toFixed(1)} KiB, clips=${stats.animations.join(',')}`);
  if (stats.triangles > 32000 || stats.bytes > 2097152) {
    throw new Error(`Exceeded Grove-art-2 budget: ${stats.triangles} tris, ${stats.bytes} bytes`);
  }

  // 3. Stage GLB into worktree via Hub Game Bridge upload + trigger Hub headless Blender sprite bake
  const b64 = fs.readFileSync(stagedGlb).toString('base64');
  const up = await hubApi('POST', '/api/game-bridge/upload', {
    targetId: TARGET_ID,
    filename: 'fluffkit.glb',
    assetId: 'fluffkit',
    category: 'models',
    dataBase64: b64,
  });
  console.log(`[Hub Game Bridge] Uploaded ${up.destRel} (${up.bytes} B), contract ok=${up.validation?.ok}`);
  if (!up.validation?.ok) throw new Error(`Hub contract validation failed: ${JSON.stringify(up.validation)}`);

  const bake = await hubApi('POST', '/api/game-bridge/blender/run', {
    targetId: TARGET_ID,
    recipe: 'bake-spritesheet',
    preset: 'grove5x5',
    assetId: 'fluffkit',
    inputSpec: { fromTarget: true, modelId: 'fluffkit' },
  });
  console.log(`[Hub Game Bridge] Started 25-frame sprite bake job ${bake.job.id}`);

  // 4. Submit parallel Cycles renders across all 3 Flamenco GPU workers (`Don-Juan`, `Prodigy`, `God`)
  const flamencoJobs = await submitFlamencoClusterRenders(
    path.join(WORKTREE_ROOT, 'public/models/fluffkit.glb'),
    beforeGlb,
  );

  // 5. Wait for all Hub GPU jobs + Hub Blender sprite metadata bake to complete
  await waitForHubJobs(flamencoJobs, bake.job.id);

  // 5b. Assemble Don-Juan's 25 full-color Cycles frames into crisp outlined 320x320 public/sprites/fluffkit.png
  const spriteFrames = Array.from({ length: 25 }, (_, i) =>
    `R:\\outputs\\GroveBriarkit\\Don-Juan\\sprite25\\${String(i + 1).padStart(6, '0')}.png`,
  );
  const spriteDest = path.join(WORKTREE_ROOT, 'public/sprites/fluffkit.png');
  execFileSync(
    MAGICK_EXE,
    [
      'montage',
      ...spriteFrames,
      '-tile', '5x5',
      '-geometry', '64x64+0+0',
      '-background', 'none',
      spriteDest,
    ],
    { windowsHide: true },
  );
  // Add crisp 1px dark toon outline around alpha silhouette so 2D Grove rendering pops cleanly
  execFileSync(
    MAGICK_EXE,
    [
      spriteDest,
      '(', '+clone', '-alpha', 'extract', '-morphology', 'EdgeOut', 'Diamond:1', '-background', '#1a1026', '-alpha', 'shape', ')',
      '+swap', '-compose', 'Over', '-composite',
      'PNG32:' + spriteDest,
    ],
    { windowsHide: true },
  );
  console.log('[Hub Flamenco -> Sprite] Assembled full-color 320x320 25-frame Cycles sprite atlas with toon outline');

  // 6. Run full Hub Game Bridge preflight validation across the entire target repo
  const val = await hubApi('POST', '/api/game-bridge/validate', { targetId: TARGET_ID });
  console.log(`[Hub Game Bridge] Full repo preflight ok=${val.report?.ok}, errors=${val.report?.errorCount}, checked=${val.report?.checked}`);
  if (!val.report?.ok) throw new Error(`Repo validation errors: ${JSON.stringify(val.report?.errors)}`);

  fs.rmSync(scratchDir, { recursive: true, force: true });
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
