import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { glbCost, meshTier, registerGlb, selectGlb } from '../../src/render3d/glb-lod';
import { simplify, type Job } from '../../src/render3d/glb-reduce';
import { CreatureLod } from '../../src/render3d/lod';

it('uses projected size, hysteresis and device pressure', () => {
  expect([800, 400, 180, 90, 24].map((px) => meshTier(px, -1, 0))).toEqual([0, 1, 2, 3, 4]);
  expect(meshTier(119, 2, 0)).toBe(2);
  expect(meshTier(121, 3, 0)).toBe(3);
  expect(meshTier(800, 0, 3)).toBe(3);
});

it('shares simplification, preserves vertex attributes and restores pooled rigs', async () => {
  let jobs = 0;
  let done: Promise<void> | undefined;
  class TestWorker {
    onmessage!: (message: { data: unknown }) => void;
    postMessage(job: Job) {
      jobs++;
      done = simplify(job).then((data) => this.onmessage({ data }));
    }
    terminate() {}
  }
  vi.stubGlobal('Worker', TestWorker);
  try {
    const source = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 300, 300));
    const a = new THREE.Mesh(source.geometry.clone());
    const b = new THREE.Mesh(source.geometry.clone());
    const uv = a.geometry.attributes.uv;
    registerGlb(a, source, a);
    registerGlb(b, source, b);
    await done;
    expect(jobs).toBe(1);
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 500);
    camera.position.z = 60;
    camera.updateMatrixWorld();
    const controller = new CreatureLod();
    controller.update([a], camera, 0, 720);
    expect(a.geometry.drawRange.count).toBeLessThan(15000);
    expect(glbCost(a, 180000)).toBeLessThan(5000);
    expect(b.geometry.drawRange.count).toBe(Infinity);
    expect(a.geometry.attributes.uv).toBe(uv);
    selectGlb(b, 800, 0);
    expect(b.geometry.drawRange.count).toBeGreaterThan(a.geometry.drawRange.count);
    controller.restoreAll();
    expect(a.geometry.drawRange.count).toBe(Infinity);
    expect(a.geometry.index!.array.every((v, i) => v === source.geometry.index!.array[i])).toBe(
      true,
    );
  } finally {
    vi.unstubAllGlobals();
  }
});
