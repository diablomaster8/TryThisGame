import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  handSheetFor,
  loadHandSheets,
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
});
