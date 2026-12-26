/**
 * LOOK-71 (R0439): where a species' Pixel art comes from. Every species is `generated` (drawn
 * in code) unless `public/sprites/manifest.json` lists it, in which case its sheet
 * (`public/sprites/<id>.json` plus the image it names) replaces the hatched forms' frames.
 * Eggs and cocoons stay generated.
 *
 * v5 Lazy On-Demand Loading: `loadHandSheets(base)` fetches ONLY `sprites/manifest.json`
 * (1 tiny ~3 KB request instead of fetching all 251 JSONs + 251 PNGs = 502 requests / 13.5 MB
 * at cold boot!). Each individual species sheet is fetched lazily the first time
 * `handSheetFor(species)` or `prefetchHandSheet(species)` asks for it, deduplicated in flight,
 * while the generated art stands in seamlessly until it lands.
 */
import { DRAWN_ANGLES } from './angles';
import { CLIPS, CLIP_NAMES, frameKey } from './animations';
import { sheetFromImage, type SpriteSheet } from './atlas';

export type SpriteSource =
  | { kind: 'generated' }
  | { kind: 'sheet'; url: string; frameMap: Record<string, FrameTuple> };

export type FrameTuple = [number, number, number, number];

/** A species sheet file: the image beside it, the cell size and its frames by key. */
export interface SheetFile {
  image: string;
  cell: [number, number];
  frames: Record<string, FrameTuple>;
}

const HAND = new Map<string, SpriteSheet>();
const EXPLICIT = new Set<string>();
const inFlight = new Set<string>();
const failed = new Set<string>();
let listed: Set<string> | null = null;
let baseUrl = '/';
let loading: Promise<void> | null = null;

/** For tests and dev tooling: set the sprite manifest ids without fetching `manifest.json`. */
export function setSpriteManifest(ids: readonly string[] | null, base = '/'): void {
  baseUrl = base;
  listed = ids ? new Set(ids) : null;
  loading = ids ? Promise.resolve() : null;
  inFlight.clear();
  failed.clear();
}

/** The hand-drawn sheet for a species, once loaded; undefined triggers a lazy fetch if listed. */
export function handSheetFor(species: string): SpriteSheet | undefined {
  const hit = HAND.get(species);
  if (hit) return hit;
  if (
    listed?.has(species) &&
    !inFlight.has(species) &&
    !failed.has(species) &&
    typeof fetch === 'function' &&
    typeof document !== 'undefined'
  ) {
    void loadOne(baseUrl, species);
  }
  return undefined;
}

/** Explicitly prefetch one listed species sheet on demand (never rejects). */
export function prefetchHandSheet(species: string): Promise<void> {
  if (HAND.has(species) || !listed?.has(species) || inFlight.has(species) || failed.has(species)) {
    return Promise.resolve();
  }
  if (typeof fetch !== 'function' || typeof document === 'undefined') return Promise.resolve();
  return loadOne(baseUrl, species);
}

/** Where a species' art comes from right now. */
export function spriteSourceOf(species: string): SpriteSource['kind'] {
  return HAND.has(species) ? 'sheet' : 'generated';
}

/** For tests and tools: register a sheet as if it had loaded. */
export function registerHandSheet(species: string, sheet: SpriteSheet | null): void {
  if (sheet) {
    HAND.set(species, sheet);
    EXPLICIT.add(species);
  } else {
    HAND.delete(species);
    EXPLICIT.delete(species);
  }
}

/** True when a sheet was explicitly registered via `registerHandSheet` (not manifest-loaded). */
export function isRegisteredHandSheet(species: string): boolean {
  return EXPLICIT.has(species);
}

/**
 * Fill the clips a sheet leaves out, so every frame the views ask for exists: a missing
 * frame borrows the same clip's first frame at that angle, then the idle frame at that
 * angle, then the front idle, then whatever the sheet has first. Pure, for the tests.
 */
export function completeFrameMap(frames: Record<string, FrameTuple>): Record<string, FrameTuple> {
  const out: Record<string, FrameTuple> = { ...frames };
  const first = Object.values(frames)[0];
  if (!first) return out;
  for (const clip of CLIP_NAMES)
    for (const angle of DRAWN_ANGLES)
      for (let i = 0; i < CLIPS[clip].frames; i++) {
        const k = frameKey(clip, angle, i);
        out[k] ??=
          frames[frameKey(clip, angle, 0)] ??
          frames[frameKey('idle', angle, 0)] ??
          frames[frameKey('idle', 'front', 0)] ??
          first;
      }
  return out;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`sprite image ${url}`));
    img.src = url;
  });
}

async function loadOne(base: string, id: string): Promise<void> {
  inFlight.add(id);
  try {
    const res = await fetch(`${base}sprites/${encodeURIComponent(id)}.json`);
    if (!res.ok) {
      failed.add(id);
      return;
    }
    const file = (await res.json()) as Partial<SheetFile>;
    if (!file.image || !file.frames || !Array.isArray(file.cell)) {
      failed.add(id);
      return;
    }
    const img = await loadImage(`${base}sprites/${file.image}`);
    HAND.set(id, sheetFromImage(img, completeFrameMap(file.frames), file.cell[0], file.cell[1]));
  } catch {
    failed.add(id);
  } finally {
    inFlight.delete(id);
  }
}

/** Read only `sprites/manifest.json` once; individual species sheets load lazily on demand. */
export function loadHandSheets(base: string): Promise<void> {
  baseUrl = base;
  if (typeof fetch !== 'function') return Promise.resolve();
  loading ??= (async () => {
    try {
      const res = await fetch(`${base}sprites/manifest.json`);
      if (!res.ok) {
        listed = new Set();
        return;
      }
      const m = (await res.json()) as { species?: unknown };
      const ids = Array.isArray(m.species) ? m.species.filter((x) => typeof x === 'string') : [];
      listed = new Set(ids as string[]);
    } catch {
      listed = new Set();
    }
  })();
  return loading;
}
