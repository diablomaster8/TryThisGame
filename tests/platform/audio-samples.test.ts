import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DIGI_SFX_IDS,
  SOUND_TO_SAMPLE,
  playLayeredSample,
  playSampleById,
  resetAudioSamplesForTest,
  setSampleBufferForTest,
} from '../../src/platform/audio-samples';

const origFetch = globalThis.fetch;

function makeMockCtx(decodeImpl?: () => Promise<AudioBuffer>) {
  const started: number[] = [];
  const gains: number[] = [];
  const ctx = {
    createBufferSource: () => ({
      buffer: null as AudioBuffer | null,
      connect: () => {},
      start: () => started.push(1),
    }),
    createGain: () => ({
      gain: {
        set value(v: number) {
          gains.push(v);
        },
        get value() {
          return gains[gains.length - 1] ?? 1;
        },
      },
      connect: () => {},
    }),
    decodeAudioData: decodeImpl ?? (async () => ({ duration: 0.25 }) as AudioBuffer),
  } as unknown as BaseAudioContext;
  const dest = {} as AudioNode;
  return { ctx, dest, started, gains };
}

afterEach(() => {
  globalThis.fetch = origFetch;
  vi.unstubAllGlobals();
});

describe('audio-samples lazy WAV SFX bank (v6)', () => {
  it('matches every clip id in public/audio/digi-sfx/manifest.json (30/30)', () => {
    const raw = readFileSync(
      new URL('../../public/audio/digi-sfx/manifest.json', import.meta.url),
      'utf8',
    );
    const manifest = JSON.parse(raw) as { sfx: Array<{ id: string }> };
    const manifestIds = manifest.sfx.map((s) => s.id);
    expect(DIGI_SFX_IDS).toHaveLength(30);
    expect([...DIGI_SFX_IDS].sort()).toEqual([...manifestIds].sort());
    for (const clipId of Object.values(SOUND_TO_SAMPLE)) {
      expect(manifestIds).toContain(clipId);
    }
  });

  it('deduplicates lazy fetch and plays cached AudioBuffer immediately on next trigger', async () => {
    const calls: string[] = [];
    globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
      calls.push(String(url));
      return {
        ok: true,
        arrayBuffer: async () => new ArrayBuffer(16),
      } as Response;
    });
    const { ctx, dest, started, gains } = makeMockCtx();

    // First two calls deduplicate to one fetch and return false (synth plays cleanly).
    expect(playLayeredSample('hatch', ctx, dest, 0.36)).toBe(false);
    expect(playLayeredSample('hatch', ctx, dest, 0.36)).toBe(false);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(calls).toEqual(['/audio/digi-sfx/egg_hatch.wav']);

    // Once decoded, subsequent calls play immediately with clamped gain.
    expect(playLayeredSample('hatch', ctx, dest, 0.36)).toBe(true);
    expect(started.length).toBe(1);
    expect(gains[0]).toBeCloseTo(0.36, 3);
    resetAudioSamplesForTest(ctx);
  });

  it('handles HTTP 404 gracefully without throwing and bypasses OfflineAudioContext', async () => {
    globalThis.fetch = vi.fn(async () => ({ ok: false }) as Response);
    const { ctx, dest } = makeMockCtx();
    expect(playSampleById('atk_fire', ctx, dest)).toBe(false);
    await Promise.resolve();
    await Promise.resolve();
    expect(playSampleById('atk_fire', ctx, dest)).toBe(false);

    // Explicit test injection still works.
    setSampleBufferForTest(ctx, 'atk_fire', { duration: 0.3 } as AudioBuffer);
    expect(playSampleById('atk_fire', ctx, dest)).toBe(true);
    resetAudioSamplesForTest(ctx);

    class MockOffline {}
    vi.stubGlobal('OfflineAudioContext', MockOffline);
    const offCtx = new MockOffline() as unknown as BaseAudioContext;
    expect(playLayeredSample('win', offCtx, dest)).toBe(false);
  });
});
