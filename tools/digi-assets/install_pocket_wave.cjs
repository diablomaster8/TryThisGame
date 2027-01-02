'use strict';

const fs = require('fs');
const path = require('path');

const startIdx = Number(process.argv[2] ?? 0);
const endIdx = Number(process.argv[3] ?? 50);

const srcDir = 'C:\\Users\\Port-o-screen\\Documents\\ChatGPT\\Local LLM\\Director\\grovepocket\\models';
const allSpecs = require('C:\\Users\\Port-o-screen\\Documents\\ChatGPT\\Local LLM\\Director\\grovepocket\\specs-pocket.json');
const specs = allSpecs.slice(startIdx, endIdx);
const dstDir = path.resolve(__dirname, '../..', 'public/models');
const manifestPath = path.join(dstDir, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

const mapTiers = [
  ['basic', ''],
  ['uncommon', '_uncommon'],
  ['rare', '_rare'],
  ['mythical', '_legendary'],
];

const addedIds = [];
for (const s of specs) {
  for (const [srcSuffix, dstSuffix] of mapTiers) {
    const src = path.join(srcDir, `${s.id}_${srcSuffix}.glb`);
    const dstId = `${s.id}${dstSuffix}`;
    const dst = path.join(dstDir, `${dstId}.glb`);
    if (!fs.existsSync(src)) throw new Error(`Missing ${src}`);
    fs.copyFileSync(src, dst);
    if (!manifest.species.includes(dstId)) {
      manifest.species.push(dstId);
      addedIds.push(dstId);
    }
  }
}

fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(JSON.stringify({ copied: specs.length * 4, addedManifestEntries: addedIds.length, totalSpecies: manifest.species.length }));
