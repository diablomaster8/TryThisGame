import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DIGI_SFX_IDS,
  HOLLOW_CUE_TO_SAMPLE,
  SOUND_TO_SAMPLE,
  playHollowSample,
  playLayeredSample,
  playSampleById,
  resetAudioSamplesForTest,
  setSampleBufferForTest,
} from '../../src/platform/audio-samples';

const origFetch = globalThis.fetch;

function makeMockCtx(decodeImpl?: () => Promise<AudioBuffer>) {
  const started: number[] = [];
  const gains: number[] = [];
  const sources: Array<{ onended: (() => void) | null; disconnect: () => void }> = [];
  const ctx = {
    currentTime: 0,
    createBufferSource: () => {
      const src = {
        buffer: null as AudioBuffer | null,
        onended: null as (() => void) | null,
        connect: () => {},
        disconnect: () => {},
        start: () => started.push(1),
      };
      sources.push(src);
      return src;
    },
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
      disconnect: () => {},
    }),
    decodeAudioData: decodeImpl ?? (async () => ({ duration: 0.25 }) as AudioBuffer),
  } as unknown as BaseAudioContext & { currentTime: number };
  const dest = {} as AudioNode;
  return { ctx, dest, started, gains, sources };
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

  it('enforces 60ms per-clip cooldown, caps concurrent voices at 8, and maps Hollow cues', () => {
    const manifest = JSON.parse(
      readFileSync(new URL('../../public/audio/digi-sfx/manifest.json', import.meta.url), 'utf8'),
    ) as { sfx: Array<{ id: string }> };
    const manifestIds = manifest.sfx.map((s) => s.id);
    for (const clipId of Object.values(HOLLOW_CUE_TO_SAMPLE)) {
      expect(manifestIds).toContain(clipId);
    }

    const { ctx, dest, started, sources } = makeMockCtx();
    for (const id of ['atk_claw', 'atk_dark', 'portal_warp', 'heal_chime', 'level_up', 'clean_sparkle', 'train_hit', 'atk_metal', 'egg_hatch']) {
      setSampleBufferForTest(ctx, id, { duration: 0.2 } as AudioBuffer);
    }

    // Cooldown: second trigger of same clip within 60ms is skipped; after 60ms it plays.
    ctx.currentTime = 1.0;
    expect(playSampleById('atk_claw', ctx, dest)).toBe(true);
    ctx.currentTime = 1.02;
    expect(playSampleById('atk_claw', ctx, dest)).toBe(false);
    ctx.currentTime = 1.07;
    expect(playSampleById('atk_claw', ctx, dest)).toBe(true);
    expect(started).toHaveLength(2);

    // Concurrent voice cap: 8 total active voices allowed; 9th is skipped until one ends.
    const clips = ['atk_dark', 'portal_warp', 'heal_chime', 'level_up', 'clean_sparkle', 'train_hit'];
    for (const id of clips) {
      expect(playSampleById(id, ctx, dest)).toBe(true);
    }
    expect(started).toHaveLength(8);
    expect(playSampleById('atk_metal', ctx, dest)).toBe(false);

    // Ending one voice frees a slot.
    sources[0]!.onended?.();
    expect(playSampleById('atk_metal', ctx, dest)).toBe(true);
    expect(started).toHaveLength(9);

    // Hollow cue mapping works for boss:* and named cues.
    sources[1]!.onended?.();
    ctx.currentTime = 1.2;
    expect(playHollowSample('boss:2', ctx, dest)).toBe(true);
    sources[2]!.onended?.();
    expect(playHollowSample('waypoint', ctx, dest)).toBe(true);
    expect(playHollowSample('notice', ctx, dest)).toBe(false);
    resetAudioSamplesForTest(ctx);
  });

  it('maps hmm to care_call and clamps optional playbackRate', () => {
    expect(SOUND_TO_SAMPLE.hmm).toBe('care_call');
    const rates: number[] = [];
    const ctx = {
      currentTime: 0,
      createBufferSource: () => ({
        buffer: null as AudioBuffer | null,
        playbackRate: {
          set value(v: number) {
            rates.push(v);
          },
          get value() {
            return rates[rates.length - 1] ?? 1;
          },
        },
        onended: null as (() => void) | null,
        connect: () => {},
        disconnect: () => {},
        start: () => {},
      }),
      createGain: () => ({
        gain: { value: 1 },
        connect: () => {},
        disconnect: () => {},
      }),
    } as unknown as BaseAudioContext;
    const dest = {} as AudioNode;
    setSampleBufferForTest(ctx, 'care_call', { duration: 0.2 } as AudioBuffer);
    expect(playSampleById('care_call', ctx, dest, 0.4, 5)).toBe(true);
    expect(rates).toEqual([2]);

    // Varied-pitch samples (pet, chirp, eggHey) stay within [0.96, 1.04].
    setSampleBufferForTest(ctx, 'heal_chime', { duration: 0.2 } as AudioBuffer);
    expect(playLayeredSample('pet', ctx, dest)).toBe(true);
    const petRate = rates.at(-1)!;
    expect(petRate).toBeGreaterThanOrEqual(0.96);
    expect(petRate).toBeLessThanOrEqual(1.04);
    resetAudioSamplesForTest(ctx);
  });
});
