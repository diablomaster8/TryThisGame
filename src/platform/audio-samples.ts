/**
 * v6 Lazy WAV SFX Bank: wires all 30 synthesized Digimon/Grove WAV clips in
 * `public/audio/digi-sfx/` into the live Web Audio engine with zero boot cost.
 *
 * - Decoded `AudioBuffer`s are cached per `AudioContext` in a `WeakMap` so closed
 *   or test contexts never leak memory.
 * - First trigger lazily fetches + decodes the clip while the existing procedural
 *   synth plays immediately with zero latency; subsequent triggers layer the crisp
 *   WAV sample cleanly onto `sfxBus`.
 * - No-ops on `OfflineAudioContext` or when `fetch` is unavailable so offline tests
 *   (`renderSoundOffline`) stay 100% deterministic.
 */
import type { SoundName } from './audio';

/** All 30 validated clips in `public/audio/digi-sfx/manifest.json`. */
export const DIGI_SFX_IDS = [
  'egg_wobble',
  'egg_hatch',
  'care_call',
  'feed_crunch',
  'feed_full',
  'sleep_chime',
  'wake_chirp',
  'clean_sparkle',
  'heal_chime',
  'happy_trill',
  'train_swing',
  'train_hit',
  'train_perfect',
  'digivolve_charge',
  'digivolve_rookie',
  'digivolve_champion',
  'digivolve_ultimate',
  'level_up',
  'atk_claw',
  'atk_fire',
  'atk_ice',
  'atk_thunder',
  'atk_water',
  'atk_wind',
  'atk_dark',
  'atk_holy',
  'atk_metal',
  'atk_poison',
  'battle_victory',
  'portal_warp',
] as const;

export type DigiSfxId = (typeof DIGI_SFX_IDS)[number];

/** Maps Grove's procedural sound names to layered WAV samples for richer feel. */
export const SOUND_TO_SAMPLE: Partial<Record<SoundName, DigiSfxId>> = {
  eggHey: 'egg_wobble',
  hatch: 'egg_hatch',
  munch: 'feed_crunch',
  nom: 'feed_crunch',
  burp: 'feed_full',
  yawn: 'sleep_chime',
  chirp: 'wake_chirp',
  sparkle: 'clean_sparkle',
  pet: 'heal_chime',
  cheer: 'happy_trill',
  giggle: 'happy_trill',
  swish: 'train_swing',
  whoosh: 'train_swing',
  hit: 'atk_claw',
  critHit: 'train_perfect',
  evolve: 'digivolve_champion',
  levelUp: 'level_up',
  win: 'battle_victory',
  fanfare: 'battle_victory',
  creak: 'portal_warp',
};

type CacheState = AudioBuffer | 'pending' | 'none';
const caches = new WeakMap<BaseAudioContext, Map<string, CacheState>>();

function baseUrl(): string {
  try {
    return import.meta.env.BASE_URL ?? '/';
  } catch {
    return '/';
  }
}

function getCache(ctx: BaseAudioContext): Map<string, CacheState> {
  let map = caches.get(ctx);
  if (!map) {
    map = new Map();
    caches.set(ctx, map);
  }
  return map;
}

function isOfflineContext(ctx: BaseAudioContext): boolean {
  return typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext;
}

function fetchSample(ctx: BaseAudioContext, clipId: string): void {
  const map = getCache(ctx);
  if (map.has(clipId)) return;
  map.set(clipId, 'pending');
  void (async () => {
    try {
      const res = await fetch(`${baseUrl()}audio/digi-sfx/${encodeURIComponent(clipId)}.wav`);
      if (!res.ok) {
        map.set(clipId, 'none');
        return;
      }
      const arr = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr);
      map.set(clipId, decoded);
    } catch {
      map.set(clipId, 'none');
    }
  })();
}

/** Play one of the 30 WAV SFX clips by id if cached; otherwise trigger lazy fetch. */
export function playSampleById(
  clipId: string,
  ctx: BaseAudioContext,
  dest: AudioNode | null,
  gain = 0.42,
): boolean {
  if (!dest || !clipId || typeof fetch !== 'function' || isOfflineContext(ctx)) return false;
  const map = getCache(ctx);
  const state = map.get(clipId);
  if (state === undefined) {
    fetchSample(ctx, clipId);
    return false;
  }
  if (state === 'pending' || state === 'none') return false;
  try {
    const src = ctx.createBufferSource();
    src.buffer = state;
    const g = ctx.createGain();
    g.gain.value = Math.max(0, Math.min(1, gain));
    src.connect(g);
    g.connect(dest);
    src.start();
    return true;
  } catch {
    return false;
  }
}

/** Layer a matching WAV sample onto a Grove procedural `SoundName` event. */
export function playLayeredSample(
  name: SoundName,
  ctx: BaseAudioContext,
  dest: AudioNode | null,
  gain = 0.36,
): boolean {
  const clipId = SOUND_TO_SAMPLE[name];
  if (!clipId) return false;
  return playSampleById(clipId, ctx, dest, gain);
}

/** For unit tests: inject a decoded buffer (or clear it) for a given AudioContext. */
export function setSampleBufferForTest(
  ctx: BaseAudioContext,
  clipId: string,
  buf: AudioBuffer | null,
): void {
  const map = getCache(ctx);
  if (buf) map.set(clipId, buf);
  else map.delete(clipId);
}

/** For unit tests: clear cached states for a given AudioContext. */
export function resetAudioSamplesForTest(ctx: BaseAudioContext): void {
  caches.delete(ctx);
}
