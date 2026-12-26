import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BoxGeometry,
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  type MeshPhysicalMaterial,
} from 'three';
import { TOON } from '../../src/render3d/art/creatures';
import {
  clonePropArt,
  propArtFor,
  propManifest,
  setPropArt,
  setPropManifest,
} from '../../src/render3d/prop-art';

const origFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = origFetch;
  setPropManifest(null);
});

describe('prop art loader (v4)', () => {
  it('filters manifest entries by category cleanly', () => {
    setPropManifest([
      { id: 'lantern_post', category: 'nature', file: 'lantern_post.glb' },
      { id: 'arena_banner_sun', category: 'arena', file: 'arena_banner_sun.glb' },
      { id: 'berry_sun', category: 'berry', file: 'berry_sun.glb' },
    ]);
    expect(propManifest()?.length).toBe(3);
    expect(propManifest('arena')).toEqual([
      { id: 'arena_banner_sun', category: 'arena', file: 'arena_banner_sun.glb' },
    ]);
    expect(propArtFor('missing_prop')).toBe('none');
  });

  it('clones props with independent geometry and preserves emissive in toon mode', () => {
    const src = new Group();
    const geom = new BoxGeometry(0.2, 0.2, 0.2);
    const mat = new MeshStandardMaterial({
      color: new Color('#38bdf8'),
      emissive: new Color('#22d3ee'),
      emissiveIntensity: 0.95,
    });
    src.add(new Mesh(geom, mat));
    setPropManifest([{ id: 'hollow_rune_gate', category: 'hollow', file: 'hollow_rune_gate.glb' }]);
    setPropArt('hollow_rune_gate', { scene: src });

    const cached = propArtFor('hollow_rune_gate');
    expect(cached).not.toBe('pending');
    expect(cached).not.toBe('none');

    const prevToon = TOON.on;
    TOON.on = true;
    try {
      const cloned = clonePropArt(cached as { scene: Group }, 'gate-instance');
      expect(cloned.name).toBe('gate-instance');
      let clonedMesh: Mesh | null = null;
      cloned.traverse((o) => {
        if ((o as Mesh).isMesh) clonedMesh = o as Mesh;
      });
      expect(clonedMesh).not.toBeNull();
      expect(clonedMesh!.geometry).not.toBe(geom);
      const phys = clonedMesh!.material as MeshPhysicalMaterial;
      expect(phys.emissive.getHexString()).toBe('22d3ee');
      expect(phys.emissiveIntensity).toBeCloseTo(0.95, 3);
    } finally {
      TOON.on = prevToon;
    }
  });

  it('throttles concurrent prop GLB fetches to at most 4 in flight', async () => {
    const resolvers: Array<() => void> = [];
    let active = 0;
    let peak = 0;
    globalThis.fetch = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          active++;
          peak = Math.max(peak, active);
          resolvers.push(() => {
            active--;
            resolve({ ok: false } as Response);
          });
        }),
    );

    const list = Array.from({ length: 8 }, (_, i) => ({
      id: `p${i}`,
      category: 'nature',
      file: `p${i}.glb`,
    }));
    setPropManifest(list);
    for (const p of list) expect(propArtFor(p.id)).toBe('pending');
    expect(peak).toBe(4);
    expect(propArtFor('   ')).toBe('none');

    // Drain all 8 queued requests and verify peak stayed <= 4.
    while (resolvers.length > 0) {
      resolvers.shift()!();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    }
    expect(peak).toBe(4);
    expect(active).toBe(0);
  });
});
