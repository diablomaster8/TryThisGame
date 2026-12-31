import { afterEach, describe, expect, it } from 'vitest';
import {
  dropLive,
  forgetLive,
  preloadLive,
  resolveLive,
  setLiveSavesOn,
  writeLive,
} from '../../src/platform/live-store';
import { memoryKv, setKvBackend } from '../../src/platform/idb';

const KEY = 'grove.save.free.live-test';
const saveJson = (savedAtWallMs: number, tag: string): string =>
  JSON.stringify({ savedAtWallMs, world: { tag } });

afterEach(() => {
  forgetLive(KEY);
  dropLive(KEY);
  setKvBackend(null);
  setLiveSavesOn(null);
});

describe('live-store multi-tab cache invalidation (v7)', () => {
  it('returns the pending local write when localStorage still holds an older save', async () => {
    setKvBackend(memoryKv());
    setLiveSavesOn(true);
    const older = saveJson(1_000, 'old');
    const newer = saveJson(2_000, 'local');
    await writeLive(KEY, newer, () => undefined);
    expect(resolveLive(KEY, older)).toBe(newer);
  });

  it('invalidates stale in-memory cache when another tab writes a strictly newer inline save', async () => {
    setKvBackend(memoryKv());
    setLiveSavesOn(true);
    const mine = saveJson(1_000, 'tab-a');
    const theirs = saveJson(5_000, 'tab-b');
    await writeLive(KEY, mine, () => undefined);
    expect(resolveLive(KEY, theirs)).toBe(theirs);
    // Once invalidated, subsequent reads with the newer raw value stay fresh.
    expect(resolveLive(KEY, theirs)).toBe(theirs);
  });

  it('invalidates stale in-memory cache when another tab writes a strictly newer LiveStub pointer', async () => {
    setKvBackend(memoryKv());
    setLiveSavesOn(true);
    const mine = saveJson(1_000, 'tab-a');
    const newerStub = JSON.stringify({ idb: KEY, savedAtWallMs: 9_000, bytes: 1_200_000 });
    await writeLive(KEY, mine, () => undefined);
    // Stale copy must NOT be returned; raw pointer passes through so it cannot silently overwrite.
    expect(resolveLive(KEY, newerStub)).toBe(newerStub);
  });
});

describe('live-store parallel preloadLive', () => {
  it('fetches multiple pointed-at saves concurrently without letting one error block others', async () => {
    const base = memoryKv();
    let inFlight = 0;
    let peak = 0;
    const keys = [`${KEY}.1`, `${KEY}.2`, `${KEY}.3`, `${KEY}.4`];
    await base.put('live', keys[0]!, saveJson(1_000, 's1'));
    await base.put('live', keys[2]!, saveJson(3_000, 's3'));
    await base.put('live', keys[3]!, saveJson(4_000, 's4'));
    setKvBackend({
      ...base,
      get: async (store, key) => {
        inFlight++;
        peak = Math.max(peak, inFlight);
        await Promise.resolve();
        inFlight--;
        if (key === keys[1]) throw new Error('simulated IDB read failure');
        return base.get(store, key);
      },
    });
    const entries = keys.map((k, i) => ({
      key: k,
      raw: JSON.stringify({ idb: k, savedAtWallMs: (i + 1) * 1000, bytes: 900_000 }),
    }));
    const found = await preloadLive(entries);
    expect(found).toBe(3);
    expect(peak).toBeGreaterThan(1);
    expect(resolveLive(keys[0]!, entries[0]!.raw)).toBe(saveJson(1_000, 's1'));
    expect(resolveLive(keys[2]!, entries[2]!.raw)).toBe(saveJson(3_000, 's3'));
    expect(resolveLive(keys[3]!, entries[3]!.raw)).toBe(saveJson(4_000, 's4'));
    for (const k of keys) forgetLive(k);
  });
});
