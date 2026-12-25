#!/usr/bin/env node
/* global console, process */
/**
 * Validates all 592+ v3 media assets in TryThisGame (100% of all 251 species!):
 *  - 251 rigged/animated 3D creature GLBs (public/models/<id>.glb)
 *  - 251 multi-angle 2D sprite sheets + JSON descriptors (public/sprites/<id>.{png,json})
 *  - 60 3D world & Grove props (public/models/props/<id>.glb)
 *  - 30 synthesized SFX clips (public/audio/digi-sfx/<id>.wav)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..', '..');

function parseGlbJson(buf) {
  if (buf.length < 20) throw new Error('GLB too short');
  const magic = buf.readUInt32LE(0);
  if (magic !== 0x46546c67) throw new Error('Invalid GLB magic: 0x' + magic.toString(16));
  const chunkLen = buf.readUInt32LE(12);
  const chunkType = buf.readUInt32LE(16);
  if (chunkType !== 0x4e4f534a) throw new Error('First GLB chunk is not JSON');
  return JSON.parse(buf.subarray(20, 20 + chunkLen).toString('utf8'));
}

function countEmissiveMaterials(j) {
  let n = 0;
  for (const m of j.materials || []) {
    const ef = m.emissiveFactor;
    if (Array.isArray(ef) && (ef[0] > 0.01 || ef[1] > 0.01 || ef[2] > 0.01)) n++;
  }
  return n;
}

const errors = [];
let totalBytes = 0;
let bonusAttackAnims = 0;
let bonusSwimAnims = 0;
let emissiveCreatureMats = 0;
let emissivePropMats = 0;

// 1. Creature GLBs (251/251 species)
const modelManifest = JSON.parse(
  fs.readFileSync(path.join(root, 'public/models/manifest.json'), 'utf8'),
);
const creatureIds = Array.isArray(modelManifest)
  ? modelManifest
  : modelManifest.species || modelManifest.ids || [];
const glbFiles = fs.readdirSync(path.join(root, 'public/models')).filter((f) => f.endsWith('.glb'));
const reqNodes = ['body', 'head', 'armL', 'armR', 'legL', 'legR'];
const reqAnims = ['idle', 'walk', 'happy', 'sleep'];
let creatureBytes = 0;

for (const id of creatureIds) {
  const fp = path.join(root, 'public/models', `${id}.glb`);
  if (!fs.existsSync(fp)) {
    errors.push(`Missing creature GLB: ${id}`);
    continue;
  }
  const buf = fs.readFileSync(fp);
  creatureBytes += buf.length;
  try {
    const j = parseGlbJson(buf);
    const nodeNames = new Set((j.nodes || []).map((n) => n.name));
    const animNames = new Set((j.animations || []).map((a) => a.name));
    for (const rn of reqNodes) {
      if (!nodeNames.has(rn)) errors.push(`${id}.glb missing required node '${rn}'`);
    }
    for (const ra of reqAnims) {
      if (!animNames.has(ra)) errors.push(`${id}.glb missing required animation '${ra}'`);
    }
    if (animNames.has('attack')) bonusAttackAnims++;
    if (animNames.has('swim')) bonusSwimAnims++;
    emissiveCreatureMats += countEmissiveMaterials(j);
    if (!j.meshes || j.meshes.length === 0) errors.push(`${id}.glb has no meshes`);
  } catch (e) {
    errors.push(`${id}.glb invalid: ${e.message}`);
  }
}
totalBytes += creatureBytes;

// 2. Sprite PNGs + JSONs (251/251 species)
const spriteManifest = JSON.parse(
  fs.readFileSync(path.join(root, 'public/sprites/manifest.json'), 'utf8'),
);
const spriteIds = Array.isArray(spriteManifest)
  ? spriteManifest
  : spriteManifest.species || spriteManifest.ids || [];
const pngFiles = fs.readdirSync(path.join(root, 'public/sprites')).filter((f) => f.endsWith('.png'));
const jsonFiles = fs
  .readdirSync(path.join(root, 'public/sprites'))
  .filter((f) => f.endsWith('.json') && f !== 'manifest.json');
let spriteBytes = 0;

for (const id of spriteIds) {
  const pngPath = path.join(root, 'public/sprites', `${id}.png`);
  const jsonPath = path.join(root, 'public/sprites', `${id}.json`);
  if (!fs.existsSync(pngPath)) {
    errors.push(`Missing sprite PNG: ${id}`);
    continue;
  }
  if (!fs.existsSync(jsonPath)) {
    errors.push(`Missing sprite JSON: ${id}`);
    continue;
  }
  const pbuf = fs.readFileSync(pngPath);
  spriteBytes += pbuf.length;
  if (pbuf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
    errors.push(`${id}.png invalid PNG header`);
  }
  const w = pbuf.readUInt32BE(16);
  const h = pbuf.readUInt32BE(20);
  if (w !== 320 || h !== 320) errors.push(`${id}.png unexpected dimensions ${w}x${h}`);
  const sj = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  spriteBytes += fs.statSync(jsonPath).size;
  const frameCount = Object.keys(sj.frames || {}).length;
  if (frameCount !== 25) errors.push(`${id}.json expected 25 frames, got ${frameCount}`);
}
totalBytes += spriteBytes;

// 3. Props GLBs (60)
const propManifest = JSON.parse(
  fs.readFileSync(path.join(root, 'public/models/props/manifest.json'), 'utf8'),
);
const propItems = Array.isArray(propManifest)
  ? propManifest
  : propManifest.props || propManifest.items || propManifest.ids || [];
const propGlbFiles = fs
  .readdirSync(path.join(root, 'public/models/props'))
  .filter((f) => f.endsWith('.glb'));
let propBytes = 0;

for (const entry of propItems) {
  const id = typeof entry === 'string' ? entry : entry.id;
  const fp = path.join(root, 'public/models/props', `${id}.glb`);
  if (!fs.existsSync(fp)) {
    errors.push(`Missing prop GLB: ${id}`);
    continue;
  }
  const buf = fs.readFileSync(fp);
  propBytes += buf.length;
  try {
    const j = parseGlbJson(buf);
    emissivePropMats += countEmissiveMaterials(j);
    if (!j.meshes || j.meshes.length === 0) errors.push(`prop ${id}.glb has no meshes`);
  } catch (e) {
    errors.push(`prop ${id}.glb invalid: ${e.message}`);
  }
}
totalBytes += propBytes;

// 4. SFX WAVs (30)
const sfxManifest = JSON.parse(
  fs.readFileSync(path.join(root, 'public/audio/digi-sfx/manifest.json'), 'utf8'),
);
const sfxItems = Array.isArray(sfxManifest)
  ? sfxManifest
  : sfxManifest.sfx || sfxManifest.clips || sfxManifest.sounds || sfxManifest.items || [];
const wavFiles = fs
  .readdirSync(path.join(root, 'public/audio/digi-sfx'))
  .filter((f) => f.endsWith('.wav'));
let sfxBytes = 0;

for (const entry of sfxItems) {
  const id = typeof entry === 'string' ? entry : entry.id;
  const fp = path.join(root, 'public/audio/digi-sfx', `${id}.wav`);
  if (!fs.existsSync(fp)) {
    errors.push(`Missing SFX WAV: ${id}`);
    continue;
  }
  const buf = fs.readFileSync(fp);
  sfxBytes += buf.length;
  if (
    buf.subarray(0, 4).toString('ascii') !== 'RIFF' ||
    buf.subarray(8, 12).toString('ascii') !== 'WAVE'
  ) {
    errors.push(`${id}.wav invalid RIFF/WAVE header`);
  }
  if (buf.length < 1000) errors.push(`${id}.wav suspiciously short (${buf.length} bytes)`);
}
totalBytes += sfxBytes;

const totalMediaAssets = glbFiles.length + pngFiles.length + propGlbFiles.length + wavFiles.length;
const summary = {
  counts: {
    creatureGlbs: glbFiles.length,
    manifestCreatures: creatureIds.length,
    spritePngs: pngFiles.length,
    spriteJsons: jsonFiles.length,
    manifestSprites: spriteIds.length,
    propGlbs: propGlbFiles.length,
    manifestProps: propItems.length,
    sfxWavs: wavFiles.length,
    manifestSfx: sfxItems.length,
    totalMediaAssets,
  },
  v3Features: {
    bonusAttackAnims,
    bonusSwimAnims,
    emissiveCreatureMats,
    emissivePropMats,
  },
  sizesMB: {
    creatureGlbs: +(creatureBytes / 1048576).toFixed(2),
    spritesAndJson: +(spriteBytes / 1048576).toFixed(2),
    propGlbs: +(propBytes / 1048576).toFixed(2),
    sfxWavs: +(sfxBytes / 1048576).toFixed(2),
    total: +(totalBytes / 1048576).toFixed(2),
  },
  errorCount: errors.length,
  sampleErrors: errors.slice(0, 20),
};

console.log(JSON.stringify(summary, null, 2));
if (
  errors.length > 0 ||
  glbFiles.length !== creatureIds.length ||
  pngFiles.length !== spriteIds.length ||
  propGlbFiles.length !== propItems.length ||
  totalMediaAssets < 592
) {
  process.exit(1);
}
