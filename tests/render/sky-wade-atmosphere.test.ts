import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SKY_FRAG, GroveSky, dawnCalm, goldenness } from '../../src/render3d/sky';
import { WadeRipple } from '../../src/render3d/wade-ripple';
import { GroveWeather } from '../../src/render3d/weather';
import { daylightAt } from '../../src/render/daylight';
import { createWorld } from '../../src/sim/world';

describe('sky dome atmosphere and starfield polish', () => {
  it('uses aspect-corrected star cells, two magnitude tiers, star tinting, and horizon scatter', () => {
    expect(SKY_FRAG).toContain('cosLat');
    expect(SKY_FRAG).toContain('starTint');
    expect(SKY_FRAG).toContain('horizonScatter');
    expect(SKY_FRAG).toContain('uSunColor * moonK * pow( sd, 10.0 )');
  });

  it('computes sun elevation, dawnCalm, and goldenness across the day-night cycle', () => {
    expect(GroveSky.elevationAt(12)).toBeGreaterThan(30);
    expect(GroveSky.elevationAt(0)).toBeLessThan(0);
    expect(dawnCalm(6)).toBeGreaterThan(0.5);
    expect(dawnCalm(12)).toBe(0);
    expect(goldenness(2)).toBeGreaterThan(0.5);
    expect(goldenness(50)).toBe(0);
  });
});

describe('3D WadeRipple soft concentric shader', () => {
  it('renders concentric soft-edged rings, respects reduced motion, and guards non-finite inputs', () => {
    const parent = new THREE.Group();
    const ripple = new WadeRipple(parent);

    expect(ripple.mesh.name).toBe('wade-ripple');
    expect(ripple.material).toBeInstanceOf(THREE.ShaderMaterial);
    expect(ripple.material.fragmentShader).toContain('outerR');
    expect(ripple.material.fragmentShader).toContain('innerR');

    ripple.update(false, 1, 2, 1000, false);
    expect(ripple.mesh.visible).toBe(false);

    ripple.update(true, 3.5, -2.5, 2000, false);
    expect(ripple.mesh.visible).toBe(true);
    expect(ripple.mesh.position.x).toBeCloseTo(3.5, 5);
    expect(ripple.mesh.position.z).toBeCloseTo(-2.5, 5);
    expect(ripple.material.uniforms.uCalm!.value).toBe(0);
    expect(ripple.material.uniforms.uOpacity!.value).toBeCloseTo(0.5, 5);

    ripple.update(true, 3.5, -2.5, 2200, true);
    expect(ripple.mesh.visible).toBe(true);
    expect(ripple.material.uniforms.uCalm!.value).toBe(1);
    expect(ripple.material.uniforms.uProgress!.value).toBe(0);

    ripple.update(true, Number.NaN, 0, 2300, false);
    expect(ripple.mesh.visible).toBe(false);

    ripple.update(true, 1, 2, Number.POSITIVE_INFINITY, false);
    expect(ripple.mesh.visible).toBe(false);

    ripple.dispose();
    expect(parent.children).toHaveLength(0);
  });
});

describe('3D weather fireflies and non-finite guards', () => {
  it('creates fireflies with palette variation and safely handles non-finite dt and camTarget', () => {
    const scene = new THREE.Scene();
    const home = new THREE.Group();
    const weather = new GroveWeather(scene, home);
    const world = createWorld(1, 0);
    world.location = 'grove';
    world.weather.kind = 'clear';
    world.settings.reducedMotion = 'off';

    const nightDaylight = daylightAt(0);
    weather.set(true, 'grove', 'clear', nightDaylight, 'full');

    const camTarget = new THREE.Vector3(Number.NaN, 0, Number.POSITIVE_INFINITY);
    expect(() => weather.update(world, [], Number.NaN, 10, camTarget)).not.toThrow();

    const fireflyMesh = scene.children.find(
      (c): c is THREE.Mesh => (c as THREE.Mesh).isMesh === true,
    );
    expect(fireflyMesh).toBeDefined();
    expect(fireflyMesh!.visible).toBe(true);
  });
});
