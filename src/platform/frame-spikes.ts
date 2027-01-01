/**
 * HOT-2: a cheap frame-time log for finding frame-rate spikes. The game loop laps each part
 * of a frame (input, sim, events, camera, scene update, draw, save). The time between two
 * frame starts is the earlier frame's own callback plus the gap after it, which is what the
 * browser spent outside our callback (layout, paint, GPU uploads, garbage collection, other
 * tasks), so a long interval is charged to the frame before it. Long frames keep their
 * breakdown so a probe or the debug panel can name the cause, not just the number.
 */

export type FrameSection = 'input' | 'sim' | 'events' | 'camera' | 'update' | 'draw' | 'save';

/**
 * TECH-31: work that happens inside a section or between frames, counted where it happens
 * (sprite-sheet bakes in `render/sprites/sheets.ts`, the HUD refresh in `ui/hud.ts`) and
 * charged to the frame the log is on. Plain numbers, reset each frame: no garbage.
 */
export const FRAME_WORK = { frame: 0, bakes: 0, bakeMs: 0, hudMs: 0 };

export interface FrameWork {
  readonly bakes: number;
  readonly bakeMs: number;
  readonly hudMs: number;
}

export interface FrameSpike {
  /** Wall time from this frame's start to the next one's, in ms. */
  readonly deltaMs: number;
  /** Time inside our frame callback, in ms. */
  readonly tickMs: number;
  /** Time after it before the next frame started (browser work, GC, other tasks). */
  readonly outsideMs: number;
  readonly sections: Readonly<Partial<Record<FrameSection, number>>>;
  /** performance.now() at the frame's start. */
  readonly atMs: number;
  /** Sim steps run in the frame. */
  readonly steps: number;
  /** TECH-31: sheet bakes and HUD refresh time charged to the frame. */
  readonly work: FrameWork;
}

export interface FrameSummary {
  readonly frames: number;
  readonly p50: number;
  readonly p95: number;
  readonly p99: number;
  readonly worst: number;
  /** Frames longer than `longMs`. */
  readonly long: number;
}

/** Frames kept for the percentiles: about a minute at 60 fps. */
const RING = 4096;
/** Spikes kept with their breakdown, the longest first. */
const KEEP = 40;

const SECTIONS: readonly FrameSection[] = [
  'input',
  'sim',
  'events',
  'camera',
  'update',
  'draw',
  'save',
];
const SECTION_INDEX: Record<FrameSection, number> = {
  input: 0,
  sim: 1,
  events: 2,
  camera: 3,
  update: 4,
  draw: 5,
  save: 6,
};

export class FrameSpikes {
  /** A frame longer than this keeps its breakdown (two missed 60 Hz frames). */
  longMs = 34;
  private readonly deltas = new Float32Array(RING);
  private count = 0;
  private head = 0;
  private lastStart = 0;
  private lastEnd = 0;
  private start = 0;
  private mark = 0;
  private steps = 0;
  private readonly cur = new Float64Array(SECTIONS.length);
  private curMask = 0;
  /**
   * The last finished frame, charged with the interval that ends at the next start. Kept in
   * reused typed arrays: the log itself must not make garbage or mutate object shapes every frame.
   */
  private prevTick = -1;
  private prevSteps = 0;
  private readonly prevSections = new Float64Array(SECTIONS.length);
  private prevMask = 0;
  readonly spikes: FrameSpike[] = [];

  begin(now = performance.now()): void {
    if (this.prevTick >= 0 && this.lastStart > 0) {
      const delta = now - this.lastStart;
      this.deltas[this.head] = delta;
      this.head = (this.head + 1) % RING;
      this.count = Math.min(RING, this.count + 1);
      if (delta > this.longMs) {
        const sections: Partial<Record<FrameSection, number>> = {};
        for (let i = 0; i < SECTIONS.length; i++) {
          if (this.prevMask & (1 << i)) sections[SECTIONS[i]!] = this.prevSections[i]!;
        }
        this.keep({
          deltaMs: delta,
          tickMs: this.prevTick,
          outsideMs: Math.max(0, now - this.lastEnd),
          sections,
          atMs: this.lastStart,
          steps: this.prevSteps,
          work: { bakes: FRAME_WORK.bakes, bakeMs: FRAME_WORK.bakeMs, hudMs: FRAME_WORK.hudMs },
        });
      }
    }
    FRAME_WORK.frame++;
    FRAME_WORK.bakes = 0;
    FRAME_WORK.bakeMs = 0;
    FRAME_WORK.hudMs = 0;
    this.start = now;
    this.mark = now;
    this.steps = 0;
    this.cur.fill(0);
    this.curMask = 0;
  }

  /** Charge the time since the last lap to `section`. */
  lap(section: FrameSection, now = performance.now()): void {
    const idx = SECTION_INDEX[section];
    this.cur[idx] = this.cur[idx]! + (now - this.mark);
    this.curMask |= 1 << idx;
    this.mark = now;
  }

  noteSteps(n: number): void {
    this.steps += n;
  }

  end(now = performance.now()): void {
    this.prevTick = now - this.start;
    this.prevSteps = this.steps;
    this.prevSections.set(this.cur);
    this.prevMask = this.curMask;
    this.lastStart = this.start;
    this.lastEnd = now;
  }

  /** A pause (hidden tab, catch-up) is not a spike: the next frame starts a fresh delta. */
  rest(): void {
    this.lastStart = 0;
    this.prevTick = -1;
  }

  private keep(s: FrameSpike): void {
    if (this.spikes.length >= KEEP && s.deltaMs <= this.spikes[this.spikes.length - 1]!.deltaMs)
      return;
    this.spikes.push(s);
    this.spikes.sort((a, b) => b.deltaMs - a.deltaMs);
    if (this.spikes.length > KEEP) this.spikes.length = KEEP;
  }

  reset(): void {
    this.count = 0;
    this.head = 0;
    this.lastStart = 0;
    this.spikes.length = 0;
  }

  /**
   * Percentiles over the kept frames, or (TECH-31) only the latest ones adding up to
   * `windowMs` of wall time, so the panel shows the last ten seconds, not the last minute.
   */
  summary(windowMs = Infinity): FrameSummary {
    const all: number[] = [];
    let sum = 0;
    for (let i = 0; i < this.count && sum < windowMs; i++) {
      const d = this.deltas[(this.head - 1 - i + RING) % RING]!;
      all.push(d);
      sum += d;
    }
    const n = all.length;
    const xs = all.sort((a, b) => a - b);
    const at = (q: number) => (n ? xs[Math.min(n - 1, Math.floor(q * n))]! : 0);
    let long = 0;
    for (const x of xs) if (x > this.longMs) long++;
    return {
      frames: n,
      p50: at(0.5),
      p95: at(0.95),
      p99: at(0.99),
      worst: n ? xs[n - 1]! : 0,
      long,
    };
  }
}
