import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  canWriteSlot,
  isSlotSuperseded,
  onSlotConflict,
  releaseSlotLease,
  resetMultiTabGuardForTests,
} from '../../src/platform/multi-tab-guard';
import { mergeRegistries, type Profile } from '../../src/platform/profiles';
import {
  clearSave,
  readSave,
  setSaveSlot,
  slotKey,
  writeSave,
  type SaveSlot,
} from '../../src/platform/storage';
import { serialize } from '../../src/sim/save';
import { createWorld } from '../../src/sim/world';

const SLOT: SaveSlot = { mode: 'free', index: 1 };
const SAVE_A = serialize(createWorld(1, 0), 1_000);
const SAVE_B = serialize(createWorld(2, 0), 2_000);

function fakeStorage(): Map<string, string> {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() {
      return store.size;
    },
  });
  return store;
}

beforeEach(() => {
  fakeStorage();
  resetMultiTabGuardForTests('tab-a');
  setSaveSlot(SLOT);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('multi-tab save write fencing', () => {
  it('allows sequential reads and writes from the same tab', () => {
    expect(readSave()).toBeNull();
    expect(writeSave(SAVE_A)).toBe(true);
    expect(writeSave(SAVE_B)).toBe(true);
    expect(readSave()).toBe(SAVE_B);
  });

  it('refuses a stale tab write after another tab saves a newer revision', () => {
    const key = slotKey(SLOT);
    // Tab A writes rev 1
    expect(writeSave(SAVE_A)).toBe(true);
    expect(canWriteSlot(key)).toBe(true);

    // Tab B takes over, reads rev 1, and writes rev 2
    resetMultiTabGuardForTests('tab-b');
    expect(readSave()).toBe(SAVE_A);
    expect(writeSave(SAVE_B)).toBe(true);

    // Simulate Tab A still holding stale local knowledge (rev < 2)
    resetMultiTabGuardForTests('tab-a');
    expect(isSlotSuperseded(key)).toBe(true);
    expect(writeSave(SAVE_A)).toBe(false);
    // Tab B's newer save remains intact!
    expect(readSave()).toBe(SAVE_B);
    // After re-reading (re-claiming), Tab A can write again cleanly
    expect(canWriteSlot(key)).toBe(true);
    expect(writeSave(SAVE_A)).toBe(true);
    clearSave();
    releaseSlotLease(key);
  });

  it('supports subscribing and unsubscribing from conflict listeners safely', () => {
    const stop = onSlotConflict(() => undefined);
    expect(typeof stop).toBe('function');
    stop();
  });
});

describe('mergeRegistries (concurrent profile safety)', () => {
  it('preserves profiles added concurrently in another tab without clobbering', () => {
    const p1: Profile = { id: 'p1', kind: 'keeper', name: 'Keeper', avatar: '🧑‍🌾' };
    const k1: Profile = { id: 'k1', kind: 'child', name: 'Kid', avatar: '🌱' };
    const p2: Profile = { id: 'p2', kind: 'keeper', name: 'Alice', avatar: '🦊' };
    const p3: Profile = { id: 'p3', kind: 'keeper', name: 'Bob', avatar: '🐻' };

    const merged = mergeRegistries(
      { profiles: [p1, k1, p2], deleted: [] },
      { profiles: [{ ...p1, name: 'Main Keeper' }, k1, p3], deleted: [] },
    );

    const ids = merged.profiles.map((p) => p.id);
    expect(ids).toContain('p1');
    expect(ids).toContain('k1');
    expect(ids).toContain('p2');
    expect(ids).toContain('p3');
    expect(merged.profiles.find((p) => p.id === 'p1')?.name).toBe('Main Keeper');
  });
});
