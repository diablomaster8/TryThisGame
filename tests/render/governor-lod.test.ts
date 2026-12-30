import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CreatureLod } from '../../src/render3d/lod';

function makeRig(z: number, triCount = 120): THREE.Group {
  const root = new THREE.Group();
  root.position.set(0, 0, z);
  const pos = new Float32Array(triCount * 9);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 1);
  const body = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
  body.castShadow = true;
  const hull = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
  hull.userData.hull = true;
  root.add(body, hull);
  root.updateMatrixWorld(true);
  return root;
}

describe('CreatureLod single-pass frustum and triangle cap', () => {
  it('culls out-of-frustum rigs into dormant and enforces fullTrisCap nearest-first', () => {
    const lod = new CreatureLod();
    lod.fullTrisCap = 500;
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
    camera.position.set(0, 0, 12);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();

    const nearRig = makeRig(6, 120); // depth 6, ~360 tris (body + shadow + hull)
    const midRig = makeRig(4, 120); // depth 8, would exceed 500 tris
    const behindRig = makeRig(40, 120); // behind camera -> dormant

    lod.update([midRig, behindRig, nearRig], camera, 0, 800);

    expect(lod.inView).toBe(2);
    expect(lod.dormant).toEqual([behindRig]);
    expect(lod.cappedCount).toBe(1);
  });
});
