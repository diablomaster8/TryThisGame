#!/usr/bin/env node
/* global console, process */
/**
 * Extracts all 251 canonical species specs (70 digi + 180 pocket + 1 chao)
 * with resolved hex PALETTE colors and anatomy/addon recipes from TryThisGame.
 *
 * Writes JSON specs to --out <path> (defaults to ./all251_specs.json).
 * Zero copyrighted `ref` names are leaked into generated assets or manifests.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..', '..');

let outArg = path.join(__dirname, 'all251_specs.json');
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--out' && argv[i + 1]) {
    outArg = path.resolve(argv[i + 1]);
    i++;
  }
}

const paletteSrc = fs.readFileSync(path.join(REPO, 'src/render/sprites/palette.ts'), 'utf8');
const spFiles = [
  'src/sim/species.ts',
  'src/sim/species-digi2.ts',
  'src/sim/species-gen1a.ts',
  'src/sim/species-gen1b.ts',
  'src/sim/species-r11.ts',
];

// 1. Parse PALETTE array and C enum
const paletteArr = [...paletteSrc.matchAll(/'(#[0-9a-fA-F]{6})'/g)].map((m) => m[1]);
const C = {};
const cBlock = paletteSrc.match(/export const C = \{([\s\S]*?)\} as const;/)[1];
for (const m of cBlock.matchAll(/([a-zA-Z0-9_]+):\s*(\d+)/g)) {
  C[m[1]] = Number(m[2]);
}
const hex = (v) => {
  if (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)) return v;
  if (typeof v === 'number' && paletteArr[v]) return paletteArr[v];
  return '#ffffff';
};

// 2. Parse all 251 species metadata entries
const metaMap = new Map();
for (const rel of spFiles) {
  const src = fs.readFileSync(path.join(REPO, rel), 'utf8');
  for (const m of src.matchAll(
    /\{\s*id:\s*'([^']+)'\s*,\s*family:\s*'([^']+)'\s*,\s*ref:\s*'([^']+)'\s*,\s*stage:\s*'([^']+)'\s*,\s*type:\s*'([^']+)'/g,
  )) {
    metaMap.set(m[1], { id: m[1], family: m[2], stage: m[4], type: m[5] });
  }
  for (const m of src.matchAll(/\b([PD])\(\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*'([^']+)'/g)) {
    metaMap.set(m[2], {
      id: m[2],
      family: m[1] === 'D' ? 'digi' : 'pocket',
      stage: m[4],
      type: m[5],
    });
  }
}

// 3. Sandbox helpers for evaluating pure art recipe files
const pal = (body, shade, belly, accent, accent2, eye = C.ink, outline = C.darkPlum) => ({
  body: hex(body),
  shade: hex(shade),
  belly: hex(belly),
  accent: hex(accent),
  accent2: hex(accent2),
  eye: hex(eye),
  outline: hex(outline),
});
const base = {
  plan: 'biped',
  size: 1,
  ears: 'none',
  tail: 'none',
  crest: 'none',
  wings: 'none',
  arms: 'stub',
  legs: 'stub',
  eyes: 'dot',
  marks: [],
  extras: [],
  addons: [],
};
const spec = (colors, over = {}) => ({ ...base, colors, ...over });
const blobby = (colors, over = {}) =>
  spec(colors, { plan: 'round', size: 0.78, legs: 'none', arms: 'none', eyes: 'big', move: 'hop', ...over });
const insect = (colors, over = {}) =>
  spec(colors, { plan: 'insect', size: 1.2, wings: 'bat', arms: 'claws', legs: 'long', eyes: 'angry', ...over });
const ex = (kind, c1, c2, n) => ({
  kind,
  ...(c1 !== undefined ? { color: hex(c1) } : {}),
  ...(c2 !== undefined ? { color2: hex(c2) } : {}),
  ...(n !== undefined ? { n } : {}),
});

function evalArtFile(rel, exportName, extraHeader = '') {
  let src = fs.readFileSync(path.join(REPO, rel), 'utf8');
  // Extract from first local palette/const block down to closing `};` of export object
  const expIdx = src.indexOf(`export const ${exportName}`);
  if (expIdx < 0) throw new Error(`Missing export ${exportName} in ${rel}`);
  let body = src.slice(expIdx);
  // Trim trailing functions / exports after the object literal
  const endMatch = body.match(/\n\};\s*(\r?\n|$)/);
  if (!endMatch) throw new Error(`Could not find end of ${exportName} in ${rel}`);
  body = body.slice(0, endMatch.index + 3);
  body = body.replace(new RegExp(`export const ${exportName}[^=]*=\\s*`), 'return ');
  // Remove TypeScript `as const` and spread references to other art files
  body = body
    .replace(/\s+as const/g, '')
    .replace(/^\s*\.\.\.(DIGI2_ART|GEN1B_ART|SPECIES_ART_GEN1A|R11_ART),\s*$/gm, '');
  // Extract local const declarations above export (palettes, ORB, FISH)
  const headPart = src.slice(0, expIdx);
  const localConsts = [];
  for (const line of headPart.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (/^const\s+(?!pal\b|base\b|spec\b|blobby\b|insect\b)[A-Z0-9_]+\s*=/.test(trimmed)) {
      localConsts.push(trimmed.replace(/\s+as const/g, ''));
    }
  }
  const code = `${extraHeader}\n${localConsts.join('\n')}\n${body}`;
  return new Function('C', 'pal', 'spec', 'blobby', 'insect', 'ex', code)(C, pal, spec, blobby, insect, ex);
}

const art1 = evalArtFile('src/render/sprites/species-art.ts', 'SPECIES_ART');
const artDigi2 = evalArtFile('src/render/sprites/species-art-digi2.ts', 'DIGI2_ART');
const artGen1a = evalArtFile('src/render/sprites/species-art-gen1a.ts', 'SPECIES_ART_GEN1A');
const artGen1b = evalArtFile('src/render/sprites/species-art-gen1b.ts', 'GEN1B_ART');
const artR11 = evalArtFile('src/render/sprites/species-art-r11.ts', 'R11_ART');

const allArt = { ...art1, ...artDigi2, ...artGen1a, ...artGen1b, ...artR11 };

// Dedicated canonical spec for Chao (original Grove mascot)
allArt.chao = {
  plan: 'chao',
  size: 0.92,
  ears: 'none',
  tail: 'ball',
  crest: 'none',
  wings: 'small',
  arms: 'stub',
  legs: 'stub',
  eyes: 'cute',
  marks: ['belly', 'cheeks'],
  extras: [],
  addons: [],
  colors: {
    body: '#7dd3fc',
    shade: '#38bdf8',
    belly: '#fff7ed',
    accent: '#fde047',
    accent2: '#bae6fd',
    eye: '#1d4ed8',
    outline: '#2b2440',
  },
};

const out = [];
const missing = [];
for (const [id, meta] of metaMap.entries()) {
  const a = allArt[id];
  if (!a) {
    missing.push(id);
    continue;
  }
  // Normalize colors + addons
  const colors = { ...a.colors };
  const addons = Array.isArray(a.addons) ? a.addons : [];
  out.push({
    id,
    family: meta.family,
    stage: meta.stage,
    type: meta.type,
    plan: a.plan || 'biped',
    size: typeof a.size === 'number' ? a.size : 1.0,
    ears: a.ears || 'none',
    tail: a.tail || 'none',
    crest: a.crest || 'none',
    wings: a.wings || 'none',
    arms: a.arms || 'stub',
    legs: a.legs || 'stub',
    eyes: a.eyes || 'dot',
    irisColor: typeof a.irisColor === 'number' ? hex(a.irisColor) : (a.irisColor || undefined),
    marks: Array.isArray(a.marks) ? a.marks : [],
    extras: Array.isArray(a.extras) ? a.extras : [],
    addons,
    gen1b: Array.isArray(a.gen1b) ? a.gen1b : [],
    big: Array.isArray(a.big) ? a.big : [],
    quad: a.quad || null,
    serpent: a.serpent || null,
    bird: a.bird || null,
    heads: a.heads || null,
    colors,
  });
}

if (missing.length > 0) {
  console.error(`Missing art specs (${missing.length}):`, missing.join(', '));
  process.exit(1);
}

fs.mkdirSync(path.dirname(outArg), { recursive: true });
fs.writeFileSync(outArg, JSON.stringify(out, null, 2));

const countsByFamily = {};
const plans = {};
for (const sp of out) {
  countsByFamily[sp.family] = (countsByFamily[sp.family] || 0) + 1;
  plans[sp.plan] = (plans[sp.plan] || 0) + 1;
}
console.log(JSON.stringify({ total: out.length, outPath: outArg, countsByFamily, plans }, null, 2));
