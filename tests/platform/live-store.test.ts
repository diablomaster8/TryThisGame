import { afterEach, describe, expect, it } from 'vitest';
import {
  dropLive,
  forgetLive,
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
