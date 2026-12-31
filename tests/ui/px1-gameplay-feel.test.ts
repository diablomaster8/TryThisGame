import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Command } from '../../src/sim/types';

type Listener = (e: unknown) => void;

function fakeSurface() {
  const on = new Map<string, Listener[]>();
  return {
    on,
    style: { cursor: '' },
    addEventListener: (t: string, f: Listener) => on.set(t, [...(on.get(t) ?? []), f]),
    setPointerCapture: () => undefined,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 800 }),
    dispatchEvent: () => true,
    emit(t: string, e: object) {
      for (const f of on.get(t) ?? []) f(e);
    },
  };
}

describe('px1 Pixel Mode input feel', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', {
      addEventListener: () => undefined,
      setTimeout: (f: () => void, ms: number) => setTimeout(f, ms),
      clearTimeout: (t: number) => clearTimeout(t),
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('sets hover cursor for grabbable nubbins, interactive targets, placing, and clears on leave', async () => {
    const { GameInput } = await import('../../src/input/game-input');
    const surface = fakeSurface();
    let currentHit: { kind: string; id: string; ground: { x: number; z: number } } | null = null;
    let placing: { mode: 'decor'; kind: 'fence' } | null = null;
    let grabbable = true;
    const host = {
      camera: { currentYaw: 0, camera: {} },
      picker: { pick: () => currentHit },
      pickables: () => [],
      pickSprite: () => null,
      canGrab: () => grabbable,
      placing: () => placing,
      send: () => undefined,
      onSelect: () => undefined,
    };
    new GameInput(surface as unknown as HTMLElement, host as never);

    const move = (x: number, y: number) =>
      surface.emit('pointermove', {
        pointerId: 1,
        pointerType: 'mouse',
        isPrimary: true,
        clientX: x,
        clientY: y,
        buttons: 0,
      });

    vi.advanceTimersByTime(60);
    currentHit = { kind: 'nubbin', id: 'n1', ground: { x: 0, z: 0 } };
    move(10, 10);
    expect(surface.style.cursor).toBe('grab');

    vi.advanceTimersByTime(60);
    grabbable = false;
    move(12, 10);
    expect(surface.style.cursor).toBe('pointer');

    vi.advanceTimersByTime(60);
    currentHit = { kind: 'building', id: 'shop', ground: { x: 0, z: 0 } };
    move(14, 10);
    expect(surface.style.cursor).toBe('pointer');

    vi.advanceTimersByTime(60);
    currentHit = { kind: 'ground', id: 'ground', ground: { x: 0, z: 0 } };
    move(16, 10);
    expect(surface.style.cursor).toBe('');

    vi.advanceTimersByTime(60);
    placing = { mode: 'decor', kind: 'fence' };
    move(18, 10);
    expect(surface.style.cursor).toBe('crosshair');

    surface.emit('pointerleave', { pointerId: 1, pointerType: 'mouse', buttons: 0 });
    expect(surface.style.cursor).toBe('');
  });

  it('forgives slight wobble on non-draggable targets without loosening ground taps', async () => {
    const { GameInput } = await import('../../src/input/game-input');
    const surface = fakeSurface();
    const sent: Command[] = [];
    let currentHit: { kind: string; id: string; ground: { x: number; z: number } } = {
      kind: 'item',
      id: 'i1',
      ground: { x: 0, z: 0 },
    };
    const host = {
      camera: { currentYaw: 0, camera: {} },
      picker: { pick: () => currentHit },
      pickables: () => [],
      pickSprite: () => null,
      canGrab: () => true,
      send: (c: Command) => sent.push(c),
      onSelect: () => undefined,
    };
    new GameInput(surface as unknown as HTMLElement, host as never);

    // 8 px mouse wobble on an item (dragThresholdPx is 6) still collects it.
    surface.emit('pointerdown', {
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true,
      clientX: 100,
      clientY: 100,
      buttons: 1,
    });
    vi.advanceTimersByTime(80);
    surface.emit('pointerup', {
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true,
      clientX: 108,
      clientY: 100,
      buttons: 0,
    });
    expect(sent.map((c) => c.kind)).toContain('collect');

    // Same 8 px mouse wobble on open ground does NOT trigger a ground walk.
    sent.length = 0;
    currentHit = { kind: 'ground', id: 'ground', ground: { x: 1, z: 1 } };
    surface.emit('pointerdown', {
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true,
      clientX: 100,
      clientY: 100,
      buttons: 1,
    });
    vi.advanceTimersByTime(80);
    surface.emit('pointerup', {
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true,
      clientX: 108,
      clientY: 100,
      buttons: 0,
    });
    expect(sent).toEqual([]);
  });
});
