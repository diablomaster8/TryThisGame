import { describe, expect, it } from 'vitest';
import { FRAME_WORK, FrameSpikes } from '../../src/platform/frame-spikes';

describe('FrameSpikes', () => {
  it('records frame percentiles and isolates long spikes with section breakdowns', () => {
    const log = new FrameSpikes();
    log.longMs = 30;

    // Frame 0: 10 ms work, 16 ms total delta (no spike)
    log.begin(100);
    log.lap('input', 102);
    log.lap('sim', 105);
    log.lap('draw', 110);
    log.noteSteps(1);
    log.end(110);

    // Frame 1: 12 ms work, 45 ms total delta (spike!)
    log.begin(116);
    log.lap('input', 118);
    log.lap('sim', 123);
    log.lap('draw', 128);
    log.noteSteps(2);
    FRAME_WORK.bakes = 1;
    FRAME_WORK.bakeMs = 4.5;
    FRAME_WORK.hudMs = 1.2;
    log.end(128);

    // Frame 2: closes frame 1
    log.begin(161);
    log.end(170);

    const summary = log.summary();
    expect(summary.frames).toBe(2);
    expect(summary.long).toBe(1);
    expect(summary.worst).toBe(45);
    expect(summary.p50).toBe(45);

    expect(log.spikes).toHaveLength(1);
    const spike = log.spikes[0]!;
    expect(spike.deltaMs).toBe(45);
    expect(spike.tickMs).toBe(12);
    expect(spike.outsideMs).toBe(33);
    expect(spike.steps).toBe(2);
    expect(spike.sections).toEqual({ input: 2, sim: 5, draw: 5 });
    expect(spike.work).toEqual({ bakes: 1, bakeMs: 4.5, hudMs: 1.2 });
  });

  it('accumulates repeated laps in the same section and resets between frames', () => {
    const log = new FrameSpikes();
    log.longMs = 20;

    log.begin(100);
    log.lap('sim', 103);
    log.lap('draw', 105);
    log.lap('sim', 109);
    log.end(109);

    log.begin(130);
    log.lap('input', 132);
    log.end(132);

    log.begin(160);
    log.end(165);

    expect(log.spikes).toHaveLength(2);
    const first = log.spikes.find((s) => s.atMs === 100)!;
    const second = log.spikes.find((s) => s.atMs === 130)!;
    expect(first.sections).toEqual({ sim: 7, draw: 2 });
    expect(second.sections).toEqual({ input: 2 });
  });

  it('ignores pauses after rest() and resets cleanly', () => {
    const log = new FrameSpikes();
    log.begin(0);
    log.end(10);
    log.rest();
    log.begin(5000);
    log.end(5010);
    expect(log.summary().frames).toBe(0);
    expect(log.spikes).toHaveLength(0);

    log.begin(5016);
    log.end(5026);
    expect(log.summary().frames).toBe(1);
    log.reset();
    expect(log.summary().frames).toBe(0);
  });
});
