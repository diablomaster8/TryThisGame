import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GrovePuddles } from '../../src/render3d/puddles';
import { buildGroveWater } from '../../src/render3d/water';
import { createWorld } from '../../src/sim/world';

describe('3D water and puddles visual polish', () => {
  it('GrovePuddles builds UVs and shader uniforms, dims with light, and freezes ripples under reduced motion', () => {
    const parent = new THREE.Group();
    const puddles = new GrovePuddles(parent, () => 0);

    expect(puddles.mesh.name).toBe('grove-puddles');
    expect(puddles.mesh.geometry.getAttribute('position')).toBeDefined();
    expect(puddles.mesh.geometry.getAttribute('uv')).toBeDefined();
    expect(puddles.material).toBeInstanceOf(THREE.ShaderMaterial);

    const world = createWorld(1, 0);
    world.location = 'grove';
    world.weather.kind = 'clear';
    puddles.update(world, 3.5, false, 0.9);
    expect(puddles.mesh.visible).toBe(false);

    world.weather.kind = 'rain';
    world.weather.intensity = 0.8;
    puddles.update(world, 4.2, false, 0.65);
    expect(puddles.mesh.visible).toBe(true);
    expect(puddles.material.uniforms.uFill!.value).toBeCloseTo(0.88, 5);
    expect(puddles.material.uniforms.uTime!.value).toBeCloseTo(4.2, 5);
    expect(puddles.material.uniforms.uLight!.value).toBeCloseTo(0.65, 5);

    puddles.update(world, 9.0, true, 0.5);
    expect(puddles.material.uniforms.uTime!.value).toBe(0);

    puddles.update(world, Number.NaN, false, Number.POSITIVE_INFINITY);
    expect(puddles.material.uniforms.uTime!.value).toBe(0);
    expect(puddles.material.uniforms.uLight!.value).toBe(1);
  });

  it('buildGroveWater uses soft-edged foam shader and guards non-finite clock values', () => {
    const parent = new THREE.Group();
    const water = buildGroveWater(parent);
    const sun = new THREE.DirectionalLight('#fff6e4', 2.0);
    sun.position.set(10, 20, 10);
    const hemi = new THREE.HemisphereLight('#cfe0ff', '#3a5a2a', 0.7);

    expect(water.materials).toHaveLength(2);
    expect(water.fall).toBeInstanceOf(THREE.ShaderMaterial);
    expect(water.foam).toBeInstanceOf(THREE.ShaderMaterial);
    expect(water.foam.fragmentShader).toContain('smoothstep');

    water.update(2.5, sun, hemi);
    expect(water.foam.uniforms.uTime!.value).toBeCloseTo(2.5, 5);
    expect(water.foam.uniforms.uLight!.value).toBeGreaterThan(0.3);

    water.update(Number.NaN, sun, hemi);
    expect(water.foam.uniforms.uTime!.value).toBe(0);
  });
});
