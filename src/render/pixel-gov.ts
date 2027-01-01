import { GOV_MEMORY, PIXEL_GOV, RENDER } from '../config/tuning';
import { GovMemory } from '../platform/gov-memory';
import { FrameGovernor } from '../render3d/governor';

/**
 * TECH-53: the Pixel renderer's frame governor. It is the Full 3D governor with no render
 * scale to move (the pixel frame is already low-res) and a Pixel shed list instead
 * (`PIXEL_GOV.order`): full particles to light, the wind's sway, the weather overlay, then the
 * frame height 540 → 432. A step is taken after a run of slow frames and given back, latest
 * first, after a long run of easy ones. The level is kept per device (`grove.govpx`).
 */
export type PixelShedName = (typeof PIXEL_GOV.order)[number];

const SHED_INDEX = Object.fromEntries(PIXEL_GOV.order.map((name, i) => [name, i])) as Record<
  PixelShedName,
  number
>;

export class PixelGovernor {
  private readonly gov = new FrameGovernor(0);
  private readonly memory: GovMemory | null;
  private notedShed: number;
  private lastNoteMs = -Infinity;

  /** `remember` false for tests: no storage. */
  constructor(remember = true) {
    this.memory = remember ? new GovMemory(GOV_MEMORY.keyPx) : null;
    const start = Math.round(this.memory?.read()?.shed ?? 0);
    this.gov.setShedSteps(PIXEL_GOV.order.length, 'pixel', PIXEL_GOV, start);
    this.notedShed = this.gov.shedLevel;
  }

  /** Hold at full quality for deterministic visual tests. */
  pin(): void {
    this.gov.pin();
  }

  get level(): number {
    return this.gov.shedLevel;
  }

  sheds(name: PixelShedName): boolean {
    return SHED_INDEX[name] < this.gov.shedLevel;
  }

  /** The frame height to draw at now. */
  get targetHeight(): number {
    return this.sheds('height') ? PIXEL_GOV.smallHeight : RENDER.targetHeight;
  }

  /** The particle density to draw with, given the player's choice. */
  particles<T extends 'full' | 'light' | 'off'>(chosen: T): T | 'light' {
    return chosen === 'full' && this.sheds('particles') ? 'light' : chosen;
  }

  /** Feed one frame interval; true when the shed level changed. */
  sample(intervalMs: number, nowMs: number): boolean {
    const was = this.gov.shedLevel;
    this.gov.sample(intervalMs);
    const level = this.gov.shedLevel;
    if (this.memory && level !== this.notedShed && nowMs - this.lastNoteMs >= GOV_MEMORY.everyMs) {
      this.memory.note({ shed: level }, nowMs);
      this.notedShed = level;
      this.lastNoteMs = nowMs;
    }
    return level !== was;
  }
}
