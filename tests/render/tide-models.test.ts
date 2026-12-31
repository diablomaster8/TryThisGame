import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createEgg } from '../../src/sim/nubbin';
import { Rng } from '../../src/sim/rng';
import { nubbinLook } from '../../src/render3d/creature-pool';
import { glbArtId } from '../../src/render3d/glb-art';
import { tideSpecies } from '../../src/render3d/tide-models';

it('resolves all four Grove rarities to registered Tide models with six clips', () => {
  const manifest = JSON.parse(readFileSync('public/models/manifest.json', 'utf8'));
  expect(tideSpecies.size).toBe(25);
  for (const species of tideSpecies) {
    const n = createEgg('n1', { x: 0, z: 0 }, Rng.fromSeed(3));
    Object.assign(n, {
      species,
      stage: 'adult',
      eggColor: 'plain',
      tone: null,
      shiny: false,
      heirloom: false,
      eternal: null,
      finish: null,
      form: null,
    });
    for (const [suffix, change] of [
      ['', {}],
      ['_uncommon', { tone: 'red' }],
      ['_rare', { shiny: true }],
      ['_mythical', { finish: 'glass' }],
    ] as const) {
      Object.assign(n, change);
      const id = glbArtId(nubbinLook(n).key);
      expect(id).toBe(species + suffix);
      expect(manifest.species).toContain(id);
      const b = readFileSync('public/models/' + id + '.glb');
      expect(b.readUInt32LE(8)).toBe(b.length);
      const model = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
      expect(model.animations.map((a: { name: string }) => a.name).sort()).toEqual([
        'attack',
        'happy',
        'idle',
        'sleep',
        'swim',
        'walk',
      ]);
    }
  }
});
