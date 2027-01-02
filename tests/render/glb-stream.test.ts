import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { registerBundle, bindBundle, streamTier } from '../../src/render3d/glb-stream';
import { setMotion, motionStep } from '../../src/render3d/lod-motion';
import { Occluders } from '../../src/render3d/occluders';
it('switches two copies independently with one request and restores the pooled mesh', async () => {
  const mesh = () => new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial());
  const source = mesh(),
    a = mesh(),
    b = mesh(),
    high = mesh();
  const load = vi.fn(async () => high);
  registerBundle(source, 'test', 3, load);
  bindBundle(a, source, a);
  bindBundle(b, source, b);
  for (let i = 0; i < 26; i++) {
    if (i === 10) expect(load).not.toHaveBeenCalled();
    streamTier(a, 800, 0, false);
    streamTier(b, 800, 0, false);
  }
  await Promise.resolve();
  expect(load).toHaveBeenCalledTimes(1);
  streamTier(a, 800, 0, false);
  expect(a.geometry).toBe(high.geometry);
  expect(b.geometry).toBe(source.geometry);
  streamTier(a, Infinity, -1, false);
  expect(a.geometry).toBe(source.geometry);
});
it('throttles distant rest but preserves contact and action clips', () => {
  const root = new THREE.Group();
  setMotion(root, 40, 2);
  expect(motionStep(root, 'idle')).toBeGreaterThan(0.05);
  for (const pose of ['attack', 'walk', 'swim', 'happy']) expect(motionStep(root, pose)).toBe(0);
  setMotion(root, 900, 0);
  expect(motionStep(root, 'idle')).toBe(0);
});
it('culls only fully covered subjects while a wall is opaque', () => {
  const boxes = new Occluders();
  const eye = new THREE.Vector3(0, 2, 8),
    target = new THREE.Vector3(0, 2, -8);
  boxes.add('house', 0, 0, 3, 1, 0, 5, 4);
  expect(boxes.coversSphere(eye, target, 1)).toBe(true);
  expect(boxes.coversSphere(eye, target.clone().setX(6), 1)).toBe(false);
  expect(boxes.coversSphere(eye, target.clone().setZ(5), 1)).toBe(false);
  boxes.update(eye, [target], 1, 1, true);
  expect(boxes.coversSphere(eye, target, 1)).toBe(false);
});
