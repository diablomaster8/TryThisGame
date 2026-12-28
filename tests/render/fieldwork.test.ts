import { it, expect } from 'vitest';
import * as T from 'three';
import { glbRig } from '../../src/render3d/glb-art';
import { TOON, toonMaterial } from '../../src/render3d/art/creatures';

it('keeps a different skeleton for each instance and preserves GLB detail maps', () => {
  const scene = new T.Group();
  const body = new T.Bone();
  body.name = 'body';
  const source = new T.MeshStandardMaterial({
    normalMap: new T.Texture(),
    roughnessMap: new T.Texture(),
    metalnessMap: new T.Texture(),
    roughness: 0.73,
    metalness: 0.22,
  });
  const mesh = new T.SkinnedMesh(new T.BufferGeometry(), source);
  mesh.name = 'testSkin';
  scene.add(body, mesh);
  mesh.bind(new T.Skeleton([body]));
  const saved = TOON.on;
  try {
    TOON.on = true;
    const copy = () =>
      glbRig({ scene, clips: [] }, 'test').group.getObjectByName('testSkin') as T.SkinnedMesh;
    const a = copy(),
      b = copy();
    expect(a.skeleton.bones[0]).not.toBe(body);
    expect(a.skeleton.bones[0]).not.toBe(b.skeleton.bones[0]);
    const m = a.material as T.MeshPhysicalMaterial;
    expect(m.normalMap).toBe(source.normalMap);
    expect(m.roughnessMap).toBe(source.roughnessMap);
    expect(m.metalnessMap).toBe(source.metalnessMap);
    expect(m.roughness).toBe(0.73);
    expect(m.metalness).toBe(0.22);
    expect(m.customProgramCacheKey()).not.toEqual(
      toonMaterial(new T.MeshPhysicalMaterial()).customProgramCacheKey(),
    );
  } finally {
    TOON.on = saved;
  }
});
