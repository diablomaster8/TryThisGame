import { describe, expect, it } from 'vitest';
import { BoxGeometry, Color, Group, Mesh, MeshStandardMaterial } from 'three';
import { GroveGlbProps, groveGlbPlacements } from '../../src/render3d/grove-glb-props';
import { setPropArt, setPropManifest } from '../../src/render3d/prop-art';

function makePropScene(emissiveHex?: string, intensity = 0.8): Group {
  const g = new Group();
  const mat = new MeshStandardMaterial({
    color: new Color('#ffffff'),
    emissive: emissiveHex ? new Color(emissiveHex) : new Color(0x000000),
    emissiveIntensity: emissiveHex ? intensity : 0,
  });
  g.add(new Mesh(new BoxGeometry(0.2, 0.2, 0.2), mat));
  return g;
}

describe('GroveGlbProps live showcase props (v5)', () => {
  it('defines curated placements with finite coordinates and non-empty ids', () => {
    const list = groveGlbPlacements();
    expect(list.length).toBeGreaterThanOrEqual(24);
    const ids = new Set(list.map((p) => p.id));
    expect(ids.has('pond_crystal_bloom')).toBe(true);
    expect(ids.has('ridge_signal_beacon')).toBe(true);
    expect(ids.has('meadow_sun_dial')).toBe(true);
    expect(ids.has('marsh_glow_reeds')).toBe(true);
    expect(ids.has('ridge_ember_vein')).toBe(true);
    expect(ids.has('grove_fern_cluster')).toBe(true);
    expect(ids.has('spring_stone_shrine')).toBe(true);
    expect(ids.has('hollow_ember_altar')).toBe(true);
    for (const p of list) {
      expect(p.id.length).toBeGreaterThan(0);
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.z)).toBe(true);
      expect(Number.isFinite(p.scale)).toBe(true);
      expect(p.scale).toBeGreaterThan(0);
    }
  });

  it('streams at most 1 prop per frame and boosts nightGlow emissive with darkness', () => {
    setPropManifest([
      { id: 'lantern_a', category: 'nature', file: 'lantern_a.glb' },
      { id: 'lantern_b', category: 'nature', file: 'lantern_b.glb' },
    ]);
    setPropArt('lantern_a', { scene: makePropScene('#fbbf24', 0.6) });
    setPropArt('lantern_b', { scene: makePropScene('#38bdf8', 0.8) });

    const root = new Group();
    const mgr = new GroveGlbProps(root, () => 0.5, [
      { id: 'lantern_a', x: 1, z: 2, yaw: 0, scale: 1, nightGlow: true },
      { id: 'lantern_b', x: 3, z: 4, yaw: 0, scale: 1, nightGlow: true },
    ]);

    // Frame 1: mounts exactly 1 prop.
    mgr.update(0, 0, true, false);
    expect(mgr.mounted).toBe(1);
    expect(mgr.glowMaterials.length).toBe(1);
    expect(mgr.glowMaterials[0]!.mat.emissiveIntensity).toBeCloseTo(0.6, 3);

    // Frame 2: mounts second prop and boosts emissive for darkness=1.
    mgr.update(0.1, 1, true, false);
    expect(mgr.mounted).toBe(2);
    expect(mgr.glowMaterials.length).toBe(2);
    expect(mgr.glowMaterials[0]!.mat.emissiveIntensity).toBeCloseTo(0.6 * 2.35, 3);
    expect(mgr.glowMaterials[1]!.mat.emissiveIntensity).toBeCloseTo(0.8 * 2.35, 3);

    mgr.dispose();
    expect(mgr.mounted).toBe(0);
    expect(mgr.group.children.length).toBe(0);
  });

  it('bobs floating water props only when reduceMotion is false and hides when invisible', () => {
    setPropManifest([{ id: 'pond_pad', category: 'nature', file: 'pond_pad.glb' }]);
    setPropArt('pond_pad', { scene: makePropScene() });

    const root = new Group();
    const mgr = new GroveGlbProps(root, () => 0, [
      { id: 'pond_pad', x: 7, z: 6, yaw: 0, scale: 1, water: true, bobPhase: 0 },
    ]);

    mgr.update(0, 0, true, false);
    const pad = mgr.group.children[0]!;
    const y0 = pad.position.y;

    mgr.update(1.1, 0, true, false);
    expect(pad.position.y).not.toBeCloseTo(y0, 4);

    // Reduced motion returns to rest height.
    mgr.update(1.1, 0, true, true);
    expect(pad.position.y).toBeCloseTo(y0, 5);

    mgr.update(2.0, 0, false, false);
    expect(mgr.group.visible).toBe(false);
    mgr.dispose();
  });

  it('elevates tabletop props with yOffset and keeps ground-level props collision-free', () => {
    const list = groveGlbPlacements();
    const groundOnly = list.filter((p) => !p.yOffset);
    for (let i = 0; i < groundOnly.length; i++) {
      for (let j = i + 1; j < groundOnly.length; j++) {
        const a = groundOnly[i]!;
        const b = groundOnly[j]!;
        expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.id} vs ${b.id}`).toBeGreaterThanOrEqual(0.5);
      }
    }
    setPropManifest([{ id: 'honey_jar', category: 'berry', file: 'honey_jar.glb' }]);
    setPropArt('honey_jar', { scene: makePropScene() });
    const root = new Group();
    const mgr = new GroveGlbProps(root, () => 1.0, [
      { id: 'honey_jar', x: 0, z: 0, yOffset: 0.54, yaw: 0, scale: 0.42 },
    ]);
    mgr.update(0, 0, true, false);
    expect(mgr.group.children[0]!.position.y).toBeCloseTo(1.54, 4);
    mgr.dispose();
  });
});
