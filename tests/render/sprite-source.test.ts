import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  handSheetFor,
  isRegisteredHandSheet,
  loadHandSheets,
  prefetchHandSheet,
  registerHandSheet,
  setSpriteManifest,
  spriteSourceOf,
} from '../../src/render/sprites/sprite-source';
import type { SpriteSheet } from '../../src/render/sprites/atlas';

const origFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = origFetch;
  setSpriteManifest(null);
  registerHandSheet('zapling', null);
  registerHandSheet('blazepup', null);
  vi.unstubAllGlobals();
});

describe('sprite-source lazy on-demand loader (v5)', () => {
  it('fetches only sprites/manifest.json during boot instead of all 251 sheets', async () => {
    const calls: string[] = [];
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      calls.push(String(url));
      return {
        ok: true,
        json: async () => ({ species: ['zapling', 'blazepup', 'ironwyrm'] }),
      } as Response;
    });

    await loadHandSheets('/game/');
    expect(calls).toEqual(['/game/sprites/manifest.json']);
    expect(spriteSourceOf('zapling')).toBe('generated');
  });

  it('fetches an individual listed species lazily once when requested, skipping unlisted ids', async () => {
    const calls: string[] = [];
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      calls.push(String(url));
      return {
        ok: false,
        json: async () => ({}),
      } as Response;
    });
    vi.stubGlobal('document', {});
    setSpriteManifest(['zapling'], '/');

    // Unlisted species triggers zero network requests.
    expect(handSheetFor('not-a-species')).toBeUndefined();
    expect(calls).toEqual([]);

    // Repeated calls for a listed species deduplicate to exactly one fetch.
    expect(handSheetFor('zapling')).toBeUndefined();
    expect(handSheetFor('zapling')).toBeUndefined();
    await Promise.resolve();
    await Promise.resolve();
    expect(calls).toEqual(['/sprites/zapling.json']);
  });

  it('keeps registerHandSheet and spriteSourceOf backward compatible', () => {
    const fake = { cellW: 64, cellH: 64, frames: new Map() } as unknown as SpriteSheet;
    registerHandSheet('blazepup', fake);
    expect(spriteSourceOf('blazepup')).toBe('sheet');
    expect(handSheetFor('blazepup')).toBe(fake);
    registerHandSheet('blazepup', null);
    expect(spriteSourceOf('blazepup')).toBe('generated');
  });

  it('preserves weathered grey-ramp sheets even when a hand sheet is registered', async () => {
    const { WEATHERED } = await import('../../src/config/npc-looks');
    const { SheetCache } = await import('../../src/render/sprites/sheets');
    const { createEgg } = await import('../../src/sim/nubbin');
    const { Rng } = await import('../../src/sim/rng');
    const n = createEgg('w', { x: 0, z: 0 }, Rng.fromSeed(9));
    n.stage = 'child';
    const fake = {
      cellW: 64,
      cellH: 64,
      frames: new Map(),
      texture: { image: null },
      dispose: () => {},
    } as unknown as SpriteSheet;
    registerHandSheet(n.species, fake);
    const weatheredIds = WEATHERED.ids as Set<string>;
    weatheredIds.add(n.id);
    try {
      expect(SheetCache.nubbinKey(n).endsWith('~weathered')).toBe(true);
      expect(spriteSourceOf(n.species)).toBe('sheet');
    } finally {
      weatheredIds.delete(n.id);
      registerHandSheet(n.species, null);
    }
  });

  it('guards manifest-loaded chao and shadow species sheets while keeping explicit registrations (v7)', async () => {
    const { SheetCache } = await import('../../src/render/sprites/sheets');
    const { createEgg } = await import('../../src/sim/nubbin');
    const { Rng } = await import('../../src/sim/rng');
    const { birthmarkOf, birthmarkKey } = await import('../../src/render/birthmark');

    // Fake Image that succeeds immediately so prefetchHandSheet populates HAND (not EXPLICIT).
    class FakeImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      width = 64;
      height = 64;
      set src(_v: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal('Image', FakeImage);
    vi.stubGlobal('document', {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({ imageSmoothingEnabled: false, drawImage: () => {} }),
      }),
    });
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        image: 'mock.png',
        cell: [64, 64],
        frames: { 'idle:front:0': [0, 0, 64, 64] },
      }),
    })) as unknown as typeof fetch;

    setSpriteManifest(['chao', 'zapling'], '/');
    await prefetchHandSheet('chao');
    await prefetchHandSheet('zapling');

    expect(spriteSourceOf('chao')).toBe('sheet');
    expect(isRegisteredHandSheet('chao')).toBe(false);
    expect(spriteSourceOf('zapling')).toBe('sheet');
    expect(isRegisteredHandSheet('zapling')).toBe(false);

    const procedural = {
      cellW: 32,
      cellH: 32,
      frames: new Map(),
      texture: { image: null },
      dispose: () => {},
    } as unknown as SpriteSheet;
    const cache = new SheetCache(() => 0);
    // Avoid calling HTMLCanvasElement generators in Node: return sentinel whenever fallback runs.
    cache.get = () => procedural;

    // Pick a seed whose deterministic birthmark key is empty for the plain neutral baby case.
    let plainSeed = 1;
    let plainChao = createEgg('p', { x: 0, z: 0 }, Rng.fromSeed(plainSeed));
    while (birthmarkKey(birthmarkOf(plainChao)) && plainSeed < 200) {
      plainSeed++;
      plainChao = createEgg('p', { x: 0, z: 0 }, Rng.fromSeed(plainSeed));
    }
    plainChao.stage = 'child';
    plainChao.eggColor = 'plain';
    plainChao.alignment = 0;

    try {
      // Uncustomized neutral baby Chao uses the manifest hand sheet.
      if (!birthmarkKey(birthmarkOf(plainChao))) {
        expect(cache.forNubbin(plainChao)).not.toBe(procedural);
      }

      // Every customized Chao must fall back to procedural rendering instead of plain chao.png.
      const adult = {
        ...plainChao,
        stage: 'adult' as const,
        form: {
          band: 'sun' as const,
          type: 'fly' as const,
          second: null,
          leanAtEvolution: { swim: 0, fly: 1, run: 0, power: 0, normal: 0 },
        },
      };
      const hatted = { ...plainChao, hat: 'crown' };
      const colored = { ...plainChao, eggColor: 'red' as const };
      const shadowChao = { ...plainChao, shadow: true };
      const sunLean = { ...plainChao, alignment: 0.9 };
      const belted = {
        ...plainChao,
        karateRecord: { beltHistory: [{ belt: 1, atMs: 1 }], step: 0 },
      };
      const parted = { ...plainChao, parts: { ...plainChao.parts, ears: 'bunny' } };

      for (const variant of [adult, hatted, colored, shadowChao, sunLean, belted, parted]) {
        expect(cache.forNubbin(variant)).toBe(procedural);
      }

      // Explicit registerHandSheet still overrides even customized Chao (look-r7 contract).
      const explicitFake = { ...procedural, cellW: 99 } as unknown as SpriteSheet;
      registerHandSheet('chao', explicitFake);
      expect(isRegisteredHandSheet('chao')).toBe(true);
      expect(cache.forNubbin(hatted)).toBe(explicitFake);
      registerHandSheet('chao', null);
      expect(isRegisteredHandSheet('chao')).toBe(false);

      // Fixed non-Chao species uses manifest hand sheet when normal, procedural when Shadow.
      const zapNormal = { ...createEgg('z', { x: 0, z: 0 }, Rng.fromSeed(2)), species: 'zapling', stage: 'child' as const };
      const zapShadow = { ...zapNormal, shadow: true };
      expect(cache.forNubbin(zapNormal)).not.toBe(procedural);
      expect(cache.forNubbin(zapShadow)).toBe(procedural);

      // Explicit registration overrides Shadow too.
      registerHandSheet('zapling', explicitFake);
      expect(cache.forNubbin(zapShadow)).toBe(explicitFake);
    } finally {
      registerHandSheet('chao', null);
      registerHandSheet('zapling', null);
    }
  });
});
