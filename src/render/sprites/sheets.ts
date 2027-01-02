import { CanvasTexture } from 'three';
import { buildShinyGlintSheet } from './shiny-glint';
import { RADIANT_PX } from '../../config/tuning';
import { nubbinArtId } from './stage-art';
import { radiantColors } from './radiant-sign';
import type { KeeperAlignment, Nubbin } from '../../sim/types';
import { ALL_PART_SLOTS, partSteps } from './part-size';
import { childLean, leanStep } from './child-hint';
import { birthmarkKey, birthmarkOf } from '../birthmark';
import { beltOf } from '../belt';
import { handSheetFor, isRegisteredHandSheet, loadHandSheets } from './sprite-source';
import { sheetFromImage, type SpriteSheet } from './atlas';
import {
  adultColors,
  buildChaoSheet,
  CHILD_MOON,
  CHILD_MOON_FAINT,
  CHILD_NEUTRAL,
  CHILD_SUN,
  CHILD_SUN_FAINT,
  CHARACTER_LOOKS,
  eternalColors,
  lookOf,
  NO_PARTS,
  secondColors,
  shadowColors,
  variantColors,
  type ChaoColors,
  type ChaoLook,
} from './chao';
import { speciesOf } from '../../sim/species';
import { isJewel } from '../../sim/nubbin';
import { costumeOf, wornExtras } from '../../sim/wear';
import { buildCreatureSheet } from './creature';
import { buildEggSheet } from './egg';
import { buildCocoonFor, cocoonKey } from './cocoon';
import { speciesArt } from './species-art';
import { buildEmoteSheet } from './emote';
import { keeperOutfit, trainerLook } from '../keeper-look';
import { C } from './palette';
import { buildGrandchildSheet, buildKeeperSheet } from './keeper';
import { npcLookOf, WEATHERED } from '../../config/npc-looks';
import { buildPaintedProps } from '../paint/decor';
import { buildDungeonProps } from '../paint/dungeon';
import { buildPaintedScenery } from '../paint/scenery';
import { SHEET_CACHE } from '../../config/tuning-px';
import { FRAME_LOG } from '../../config/tuning-more/perf-tiers';
import { FRAME_WORK } from '../../platform/frame-spikes';
import { dyeToken, rainbowStep } from './rainbow-dye';

/**
 * C6: a copy of `src` through a stone-grey ramp. Every pixel keeps its lightness and loses
 * its hue (a touch of moss green stays in the mid tones), and about one pixel in eight is a
 * lichen speckle, placed by a fixed hash so the sheet is the same every build.
 */
function weatherSheet(src: SpriteSheet): SpriteSheet {
  const from = src.texture.image as HTMLCanvasElement;
  const canvas = document.createElement('canvas');
  canvas.width = from.width;
  canvas.height = from.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return src;
  ctx.drawImage(from, 0, 0);
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if ((d[i + 3] ?? 0) === 0) continue;
    const r = d[i] ?? 0;
    const g = d[i + 1] ?? 0;
    const b = d[i + 2] ?? 0;
    const l = r * 0.3 + g * 0.59 + b * 0.11;
    const px = i >> 2;
    const h = ((px * 2654435761) >>> 0) % 97;
    const speck = h < 12 ? -16 : h < 20 ? 12 : 0;
    const k = Math.max(0, Math.min(255, l * 0.92 + 14 + speck));
    d[i] = k * 0.93;
    d[i + 1] = k * 0.99;
    d[i + 2] = k * 0.9;
  }
  ctx.putImageData(img, 0, 0);
  const map: Record<string, [number, number, number, number]> = {};
  for (const [key, r] of src.frames) map[key] = [r.x, r.y, r.w, r.h];
  return sheetFromImage(canvas, map, src.cellW, src.cellH);
}

/**
 * Sprite sheets are generated on demand and cached by a style key, so Nubbins of the
 * same look share one texture. Hand-drawn sheets can later be registered under the
 * same keys through `register`.
 */
/**
 * LOOK-49: a child's palette by how far it leans (`childLean`): neutral, then a faint step,
 * then the full Sun or Moon child past halfway.
 */
function childLookId(alignment: number): string {
  const lean = childLean(alignment);
  if (lean.band === 'sun') return `sun${leanStep(lean, 2)}`;
  if (lean.band === 'moon') return `moon${leanStep(lean, 2)}`;
  return 'neutral';
}

function childLook(alignment: number): { id: string; colors: ChaoColors } {
  const lean = childLean(alignment);
  const step = leanStep(lean, 2);
  if (lean.band === 'sun')
    return { id: `sun${step}`, colors: step > 1 ? CHILD_SUN : CHILD_SUN_FAINT };
  if (lean.band === 'moon')
    return { id: `moon${step}`, colors: step > 1 ? CHILD_MOON : CHILD_MOON_FAINT };
  return { id: 'neutral', colors: CHILD_NEUTRAL };
}

function dyeKey(d: string | null | undefined, rs: number): string {
  return dyeToken(d, rs) ?? '-';
}

/**
 * True only for a completely uncustomized neutral baby Chao, where the static manifest-loaded
 * `chao.png` sheet accurately represents the creature without erasing player customization.
 */
function isPlainNeutralChildChao(n: Nubbin): boolean {
  if (n.species !== 'chao' || n.stage !== 'child') return false;
  if (n.eggColor !== 'plain' || n.shiny || n.heirloom || n.tone || n.shadow || n.finish)
    return false;
  if (n.hat || n.scarf || n.glasses || n.hatDye || (n.wear && wornExtras(n).length > 0))
    return false;
  if (n.rebirths > 0 || beltOf(n) > 0 || birthmarkKey(birthmarkOf(n))) return false;
  if (ALL_PART_SLOTS.some((s) => Boolean(n.parts[s]))) return false;
  return childLean(n.alignment).band === 'neutral';
}

/** R0413: a costume recolours the body, shade and belly roles. */
function costumeColors(colors: ChaoColors, n: Nubbin): ChaoColors {
  const c = costumeOf(n)?.costume;
  if (!c) return colors;
  return {
    ...colors,
    body: C[c.body],
    shade: C[c.shade],
    belly: c.belly ? C[c.belly] : colors.belly,
  };
}

/** HOT load time: the stand-in a streamed sheet returns before it is baked (no frames). */
const EMPTY_PARTS = ALL_PART_SLOTS.map(() => '-').join(',');
let emptySheet: SpriteSheet | null = null;
function streamingStandIn(): SpriteSheet {
  if (!emptySheet) {
    emptySheet = {
      // Never drawn (it has no frames), so it needs no image.
      texture: new CanvasTexture(null as unknown as HTMLCanvasElement),
      width: 1,
      height: 1,
      frames: new Map(),
      cellW: 1,
      cellH: 1,
      // Shared and never cached: nothing may dispose it.
      dispose: () => undefined,
    };
  }
  return emptySheet;
}

export class SheetCache {
  private readonly sheets = new Map<string, { sheet: SpriteSheet; usedMs: number }>();
  private readonly overrides = new Map<string, SpriteSheet>();
  /** Conservative lower bound on `usedMs` in `sheets` so `evict` skips $O(N \log N)$ work when nothing is stale. */
  private minUsedMs = Infinity;
  /** HOT load time: inside `streamed`, and the first frame (`FRAME_WORK.frame`) it ran in. */
  private streaming = false;
  private streamFirstFrame = -1;
  /** TECH-31: the sheet each Nubbin was last drawn with, and its key, for deferred bakes. */
  private readonly lastFor = new Map<string, { key: string; sheet: SpriteSheet }>();

  /**
   * @param now  the clock eviction reads (a test hands in its own).
   * @param limits  how many sheets to keep, and how long a drawn sheet is safe.
   */
  constructor(
    private readonly now: () => number = () => performance.now(),
    private readonly limits: { maxSheets: number; idleMs: number } = SHEET_CACHE,
  ) {
    // LOOK-71: look for hand-drawn sheets once per page; the generator covers until then.
    void loadHandSheets(import.meta.env.BASE_URL ?? '/');
  }

  register(key: string, sheet: SpriteSheet): void {
    this.overrides.set(key, sheet);
  }

  get(key: string, build: () => SpriteSheet): SpriteSheet {
    const o = this.overrides.get(key);
    if (o) return o;
    const now = this.now();
    const hit = this.sheets.get(key);
    if (hit) {
      hit.usedMs = now;
      return hit.sheet;
    }
    if (this.streaming && !this.mayStream()) return streamingStandIn();
    // TECH-31: bakes are timed into the frame log, which names them in a long frame.
    const t0 = performance.now();
    // A sheet built from other sheets builds them in full.
    const streaming = this.streaming;
    this.streaming = false;
    let sheet: SpriteSheet;
    try {
      sheet = build();
    } finally {
      this.streaming = streaming;
    }
    FRAME_WORK.bakes++;
    FRAME_WORK.bakeMs += performance.now() - t0;
    this.sheets.set(key, { sheet, usedMs: now });
    if (now < this.minUsedMs) this.minUsedMs = now;
    if (this.sheets.size > this.limits.maxSheets) this.evict(now);
    return sheet;
  }

  /**
   * HOT (load time): a sheet the Grove can do without for a frame or two: scenery, props,
   * the cast, visitors and wild creatures. A baked sheet comes back as ever. An unbaked one
   * bakes only on a frame after the first that has baked nothing yet; otherwise `get` hands
   * back an empty stand-in (no frames, so those sprites are skipped this frame) and it bakes
   * on a later frame. A cold start used to bake every sheet in its first frame (17 s at 4x
   * CPU); now the Keeper and the Nubbins come first and the rest streams in a sheet a frame.
   * Only the world view's own draw uses this: one-shot drawings always get the real sheet.
   */
  streamed(get: (sheets: SheetCache) => SpriteSheet): SpriteSheet {
    if (this.streamFirstFrame < 0) this.streamFirstFrame = FRAME_WORK.frame;
    this.streaming = true;
    try {
      return get(this);
    } finally {
      this.streaming = false;
    }
  }

  /**
   * HOT (load time): for a drawing with a cache of its own (the village square), the same
   * turn `streamed` gives a sheet: true when it may bake this frame, and then it counts as
   * this frame's bake.
   */
  claimStreamTurn(): boolean {
    if (this.streamFirstFrame < 0) this.streamFirstFrame = FRAME_WORK.frame;
    if (!this.mayStream()) return false;
    FRAME_WORK.bakes++;
    return true;
  }

  private mayStream(): boolean {
    return FRAME_WORK.frame !== this.streamFirstFrame && FRAME_WORK.bakes < FRAME_LOG.bakesPerFrame;
  }

  /** Whether `key` is baked (or overridden) already. */
  has(key: string): boolean {
    return this.overrides.has(key) || this.sheets.has(key);
  }

  /** R0585: the soul sheets (perform, ambient) baked so far, for the debug panel. */
  soulSheets(): { sheets: number; frames: number } {
    let sheets = 0;
    let frames = 0;
    for (const [k, v] of this.sheets) {
      if (!k.startsWith('soul:')) continue;
      sheets++;
      frames += v.sheet.frames.size;
    }
    return { sheets, frames };
  }

  /** How many generated sheets are held (for tests and the debug panel). */
  get size(): number {
    return this.sheets.size;
  }

  /**
   * Drop the least recently used sheets, disposing their textures, until the cache is back
   * under its limit (every hat, dye or part change used to leave a sheet behind for good).
   * Sheets drawn in the last `idleMs` stay, so a frame that needs many cannot thrash; a
   * dropped sheet is simply rebuilt the next time something asks for it.
   */
  private evict(now: number): void {
    if (now - this.minUsedMs < this.limits.idleMs) return;
    const stale: Array<[string, { sheet: SpriteSheet; usedMs: number }]> = [];
    for (const entry of this.sheets) {
      if (now - entry[1].usedMs >= this.limits.idleMs) stale.push(entry);
    }
    if (stale.length > 0) {
      stale.sort((a, b) => a[1].usedMs - b[1].usedMs);
      for (const [key, e] of stale) {
        if (this.sheets.size <= this.limits.maxSheets) break;
        this.sheets.delete(key);
        e.sheet.dispose();
      }
    }
    let min = Infinity;
    for (const e of this.sheets.values()) if (e.usedMs < min) min = e.usedMs;
    this.minUsedMs = min;
  }

  /**
   * The style key a Nubbin renders with right now. C6: a weathered Nubbin (Moss while he is
   * "the grey shape") adds a `~weathered` variant key, a grey-ramp copy of its own sheet.
   */
  static nubbinKey(n: Nubbin): string {
    const base = SheetCache.baseKey(n);
    return WEATHERED.ids.has(n.id) && n.stage !== 'egg' && n.stage !== 'cocoon'
      ? `${base}~weathered`
      : base;
  }

  private static partsKey(n: Nubbin): string {
    const steps = partSteps(n);
    let out = '';
    for (let i = 0; i < ALL_PART_SLOTS.length; i++) {
      const s = ALL_PART_SLOTS[i]!;
      const id = n.parts[s];
      out += (i > 0 ? ',' : '') + (id ? `${id}@${steps[s] ?? 1}` : '-');
    }
    return out;
  }

  private static baseKey(n: Nubbin): string {
    if (n.stage === 'egg') return `egg:${n.eggColor}:${n.species}`;
    if (n.stage === 'cocoon') return cocoonKey(n);
    const sh = n.shadow ? (n.bond ? 'shb' : 'sh') : '-';
    if (n.species !== 'chao') return `species:${nubbinArtId(n)}:${sh}`;
    // Each filled slot carries its size step (LOOK-36): a level crossing a step redraws.
    let hasParts = false;
    for (let i = 0; i < ALL_PART_SLOTS.length; i++) {
      if (n.parts[ALL_PART_SLOTS[i]!]) {
        hasParts = true;
        break;
      }
    }
    const parts = hasParts ? SheetCache.partsKey(n) : EMPTY_PARTS;
    const hat = n.hat ?? '-';
    const extras = n.wear ? wornExtras(n) : null;
    const wear =
      !extras || extras.length === 0 ? '-' : extras.length === 1 ? extras[0]! : extras.join('+');
    // R0427: the rainbow dye's token carries the ring step, so the sheet re-bakes as it drifts.
    const hasRainbow =
      n.scarf === 'rainbow' ||
      n.hatDye === 'rainbow' ||
      (n.stage === 'adult' && (n.wingDye === 'rainbow' || n.crownDye === 'rainbow'));
    const rs = hasRainbow ? rainbowStep() : 0;
    const acc = `${wear}:${dyeKey(n.scarf, rs)}:${n.glasses ? 'g' : '-'}:${dyeKey(n.hatDye, rs)}:${n.stage === 'adult' ? `${dyeKey(n.wingDye, rs)}.${dyeKey(n.crownDye, rs)}` : '-'}`;
    const shiny = n.shiny || n.heirloom;
    const variant = `${n.eggColor}:${shiny ? 's' : '-'}:${n.tone ?? '-'}:${sh}:${acc}:${n.finish ?? '-'}:r${Math.min(4, n.rebirths)}:m${birthmarkKey(birthmarkOf(n))}:b${beltOf(n)}`;
    if (n.stage === 'adult' && n.form) {
      if (n.eternal) return `eternal:${n.eternal}:${parts}:${hat}:${variant}`;
      return `adult:${n.form.band}:${n.form.type}:${n.form.second ?? '-'}${n.form.radiant ? ':R' : ''}:${parts}:${hat}:${variant}`;
    }
    return `child:${childLookId(n.alignment)}:${parts}:${hat}:${variant}`;
  }

  /**
   * `defer` (the world view's per-frame draw, TECH-31): once this frame has baked
   * `FRAME_LOG.bakesPerFrame` sheets, a Nubbin whose look just changed keeps its last sheet
   * for a frame or two instead of adding another bake to the same frame. One-shot drawings
   * (portraits, photos) never defer.
   */
  forNubbin(n: Nubbin, defer = false): SpriteSheet {
    if (!defer) return this.nubbinSheet(n);
    const key = SheetCache.nubbinKey(n);
    const last = this.lastFor.get(n.id);
    if (
      last &&
      last.key !== key &&
      !this.has(key) &&
      FRAME_WORK.bakes >= FRAME_LOG.bakesPerFrame
    ) {
      const hit = this.sheets.get(last.key);
      if (hit) {
        // Keep the last sheet alive (fresh for eviction) until the new one is baked.
        hit.usedMs = this.now();
        return last.sheet;
      }
    }
    const sheet = this.nubbinSheet(n, key);
    if (sheet !== emptySheet && (!last || last.key !== key || last.sheet !== sheet)) {
      this.lastFor.set(n.id, { key, sheet });
    }
    return sheet;
  }

  /** `known`: the key `forNubbin` already built this frame (PERF: built once, not twice). */
  private nubbinSheet(n: Nubbin, known?: string): SpriteSheet {
    const key = known ?? SheetCache.nubbinKey(n);
    // v6: keep weathered stone-grey look (Moss) ahead of any colored hand-drawn sheet!
    if (key.endsWith('~weathered')) {
      return this.get(key, () => weatherSheet(this.forNubbin({ ...n, id: `${n.id}~plain` })));
    }
    // LOOK-71: a species (or its evolved/radiant art id) with a hand-drawn sheet uses it once hatched.
    // v7: keep Chao customization & Shadow non-Chao ash-grey/ember sprites intact unless explicitly registered.
    if (n.stage !== 'egg' && n.stage !== 'cocoon') {
      if (n.species === 'chao') {
        if (isRegisteredHandSheet('chao') || isPlainNeutralChildChao(n)) {
          const hand = handSheetFor('chao');
          if (hand) return hand;
        }
      } else {
        const artId = nubbinArtId(n);
        if (!n.shadow || isRegisteredHandSheet(artId) || isRegisteredHandSheet(n.species)) {
          const hand =
            handSheetFor(artId) ?? (artId !== n.species ? handSheetFor(n.species) : undefined);
          if (hand) return hand;
        }
      }
    }
    const override = this.overrides.get(key);
    if (override) return override;
    const hit = this.sheets.get(key);
    if (hit) {
      hit.usedMs = this.now();
      return hit.sheet;
    }
    return this.get(key, () => {
      // A jewel Nubbin wears the gem finish, unless a Shadow's grey or a character look covers it.
      const gem = isJewel(n.eggColor) && !n.shadow && !(n.hat && CHARACTER_LOOKS[n.hat]);
      // Accessories ride on top of whichever look the Nubbin has.
      const build = (look: ChaoLook): SpriteSheet =>
        buildChaoSheet({
          ...look,
          colors: n.shadow ? look.colors : costumeColors(look.colors, n),
          partSteps: partSteps(n),
          gem,
          finish: n.shadow ? null : (n.finish ?? null),
          scarf: n.scarf ?? null,
          glasses: !!n.glasses,
          wear: wornExtras(n),
          hatDye: n.hatDye ?? null,
          wingDye: n.stage === 'adult' ? (n.wingDye ?? null) : null,
          crownDye: n.stage === 'adult' ? (n.crownDye ?? null) : null,
          rainbowStep: rainbowStep(),
          stars: Math.min(4, n.rebirths),
          wary: n.shadow && !n.bond,
          mark: birthmarkOf(n),
          belt: beltOf(n),
        });
      const family = speciesOf(n.species).family;
      if (n.stage === 'egg') return buildEggSheet(n.eggColor, family);
      if (n.stage === 'cocoon') return buildCocoonFor(n);
      // Other families use the generic creature drawer; their look is the species.
      const art = family !== 'chao' ? speciesArt(nubbinArtId(n)) : undefined;
      if (art) {
        if (!n.shadow) return buildCreatureSheet(art, n.hat);
        // Shadow: ash-grey coat and an ember eye, whatever the species.
        return buildCreatureSheet(
          {
            ...art,
            colors: {
              ...art.colors,
              body: C.dusk,
              shade: C.darkPlum,
              belly: C.lilacGrey,
              accent: C.plum,
              accent2: C.violet,
              eye: C.ember,
              outline: C.ink,
            },
          },
          n.hat,
        );
      }
      const tone = (c: ChaoColors): ChaoColors => (n.shadow ? shadowColors(c, n.bond) : c);
      // A character look replaces the palette and adds its accessory as the hat.
      const look = n.hat ? CHARACTER_LOOKS[n.hat] : undefined;
      if (n.stage === 'adult' && n.form) {
        if (n.eternal) {
          const colors =
            look?.colors ??
            variantColors(
              eternalColors(n.eternal),
              n.eggColor,
              n.shiny || n.heirloom,
              n.tone,
              n.eternal,
            );
          return build(
            lookOf(
              tone(colors),
              'normal',
              null,
              { ...n.parts },
              // LOOK-37: every Eternal carries great wings now (the Moon's are its bat wings).
              true,
              n.hat,
              n.shiny || n.heirloom,
              n.eternal,
            ),
          );
        }
        const colors =
          look?.colors ??
          variantColors(
            // A second evolution blends its colours toward the second type, as in 3D.
            n.form.second
              ? secondColors(n.form.band, n.form.type, n.form.second)
              : adultColors(n.form.band, n.form.type),
            n.eggColor,
            n.shiny || n.heirloom,
            n.tone,
            n.form.band,
          );
        const adult = lookOf(
          tone(n.form.radiant && !look ? radiantColors(colors, n.form.band) : colors),
          n.form.type,
          n.form.second,
          { ...n.parts },
          false,
          n.hat,
          n.shiny || n.heirloom,
          n.form.band,
        );
        // Lane F r11 (EVO): the Chaos-tier stage: great wings and the band's signature.
        if (n.form.radiant)
          adult.shape = {
            ...adult.shape,
            radiantBand: n.form.band,
            wingScale: Math.max(adult.shape.wingScale, RADIANT_PX.wingScale),
          };
        return build(adult);
      }
      const hint = childLean(n.alignment).band;
      const base = childLook(n.alignment).colors;
      const colors =
        look?.colors ?? variantColors(base, n.eggColor, n.shiny || n.heirloom, n.tone, hint);
      return build(
        lookOf(tone(colors), null, null, { ...n.parts }, false, n.hat, n.shiny || n.heirloom),
      );
    });
  }

  /** The grey Nubbins of the Hollow and Corvin's garden. */
  ambientShadow(): SpriteSheet {
    return this.get('ambient:shadow', () => buildChaoSheet(lookOf(shadowColors(CHILD_NEUTRAL))));
  }

  /** R0417: a race rival from another family, in its own art (the Chao rival look if it has none). */
  rivalSpecies(id: string, band: 'sun' | 'moon' | 'neutral', type: string): SpriteSheet {
    const art = speciesArt(id);
    return art
      ? this.get(`rival:art:${id}`, () => buildCreatureSheet(art, null))
      : this.rival(band, type);
  }

  /** A generic adult look for race rivals. */
  rival(band: 'sun' | 'moon' | 'neutral', type: string): SpriteSheet {
    return this.get(`rival:${band}:${type}`, () =>
      buildChaoSheet(
        lookOf(
          adultColors(band, type),
          type as 'swim' | 'fly' | 'run' | 'power' | 'normal',
          null,
          NO_PARTS,
          false,
          null,
          false,
          band,
        ),
      ),
    );
  }

  /**
   * A Keeper sheet. With a side it is the player's (or the co-op partner's) avatar: Hazel's
   * grandchild in the chosen trainer's outfit with the Sun or Moon trim (`keeperOutfit`,
   * the colour rule both renderers share). Without one it is the plain trainer look, for visitors, NPCs,
   * dialogue portraits and the trainer picker.
   */
  keeper(trainerId: string, side?: KeeperAlignment): SpriteSheet {
    if (!side)
      return this.get(`keeper:${trainerId}`, () =>
        // R0366 (lane E r10): Byte's sheet carries his undone-lace frames too.
        buildKeeperSheet(trainerLook(trainerId), npcLookOf(trainerId), false, trainerId === 'byte'),
      );
    // The player is Hazel's grandchild, never a copy of the trainer whose role they took:
    // their own face and hair, in that role's outfit with the side's trim (fix 2026-10-25).
    return this.get(`keeper:${trainerId}:${side}:grandchild`, () =>
      buildGrandchildSheet(keeperOutfit(trainerId, side)),
    );
  }

  /** A species sprite with no Nubbin behind it: wild visitors and neighbours' pets. */
  species(id: string): SpriteSheet {
    return this.get(`species:${id}`, () => {
      const art = speciesArt(id);
      return art ? buildCreatureSheet(art) : buildChaoSheet(lookOf(CHILD_NEUTRAL));
    });
  }

  props(): SpriteSheet {
    return this.get('props', () => buildPaintedProps());
  }

  /** Torches, crystals, the chest, stair markers and loot of the Hollow Below. */
  dungeon(): SpriteSheet {
    return this.get('dungeon', () => buildDungeonProps());
  }

  /** Trees, bushes and buildings. */
  scenery(): SpriteSheet {
    return this.get('scenery', () => buildPaintedScenery());
  }

  /** The emote ball; Shadow Nubbins carry a dark one. */
  emotes(shadow = false): SpriteSheet {
    return this.get(shadow ? 'emotes:shadow' : 'emotes', () =>
      buildEmoteSheet(shadow ? C.plum : undefined),
    );
  }

  /** The shiny sweep over the head, one small sheet per head size (LOOK-30). */
  shinyGlint(grow: number): SpriteSheet {
    return this.get(`shiny-glint:${grow}`, () => buildShinyGlintSheet(grow));
  }

  dispose(): void {
    for (const e of this.sheets.values()) e.sheet.dispose();
    this.sheets.clear();
    this.minUsedMs = Infinity;
  }
}
