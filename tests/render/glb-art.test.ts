import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  AnimationClip,
  BoxGeometry,
  BufferGeometry,
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  NumberKeyframeTrack,
  Vector3,
  type MeshPhysicalMaterial,
} from 'three';

// R0439 (LOOK-71): an `art:<id>` look resolves a .glb first and falls back to the sculpt.
// The sculpt side is mocked; the model is the tiny fixture from tests/tools/make-test-glb.ts.
let sculpted = 0;
vi.mock('../../src/render3d/art/species', async (orig) => ({
  ...(await orig<typeof import('../../src/render3d/art/species')>()),
  buildSpecies: () => {
    sculpted++;
    return { group: new Group() };
  },
}));
vi.mock('../../src/render3d/looks', () => ({ specForKey: () => ({}), tintMods: () => [] }));
vi.mock('../../src/render3d/toon-outline', () => ({ addOutlines: () => {} }));

const glb = await import('../../src/render3d/glb-art');
const { TOON } = await import('../../src/render3d/art/creatures');
const { CreaturePool } = await import('../../src/render3d/creature-pool');

function fixture(): ArrayBuffer {
  const b = readFileSync(new URL('../fixtures/test-figure.glb', import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
}

function pool() {
  const p = new CreaturePool();
  (p as unknown as { farm: unknown }).farm = {
    surfaces: () => Promise.resolve([new BufferGeometry()]),
    surfaceCount: () => 1,
    forget: () => {},
    dispose: () => {},
    holdWrites: false,
    saveSoon: () => {},
  };
  p.burst = true;
  return p;
}

describe('glb art (R0439)', () => {
  it('reads the species id from an art look key', () => {
    expect(glb.glbArtId('art:zapling')).toBe('zapling');
    expect(glb.glbArtId('art:zapling~shiny~egg:blue')).toBe('zapling');
    expect(glb.glbArtId('variant:child')).toBeNull();
  });

  it('parses the fixture into a scene with named nodes', async () => {
    const art = await glb.parseGlb(fixture());
    const names: string[] = [];
    art.scene.traverse((o) => names.push(o.name));
    expect(names).toEqual(expect.arrayContaining(['head', 'armL', 'armR', 'body']));
  });

  it('builds a listed species from its model, with bones, and poses it', async () => {
    const art = await glb.parseGlb(fixture());
    glb.setGlbManifest(['zapling']);
    glb.setGlbArt('zapling', art);
    const before = sculpted;
    const p = pool();
    p.frame();
    const rig = p.acquire({ key: 'art:zapling', height: 1.2 });
    expect(rig).not.toBeNull();
    expect(sculpted).toBe(before);
    expect(rig!.bones.head).toBeDefined();
    expect(rig!.group.scale.x).toBeGreaterThan(0);
    rig!.setPose('walk');
    rig!.face(1);
    for (let t = 0; t < 1; t += 0.1) rig!.animate(t);
    expect(Number.isFinite(rig!.group.rotation.y)).toBe(true);
    // Its own copy of the geometry, so the pool may free it alone.
    let shared = false;
    art.scene.traverse((o) => {
      const m = o as Mesh;
      rig!.group.traverse((r) => {
        if (m.isMesh && (r as Mesh).geometry === m.geometry) shared = true;
      });
    });
    expect(shared).toBe(false);
  });

  it('preserves emissive color and intensity even when TOON mode is enabled', () => {
    const scene = new Group();
    const glowMat = new MeshStandardMaterial({
      color: new Color('#ff9933'),
      emissive: new Color('#ff5500'),
      emissiveIntensity: 0.65,
    });
    const mesh = new Mesh(new BoxGeometry(0.2, 0.2, 0.2), glowMat);
    scene.add(mesh);
    const prevToon = TOON.on;
    TOON.on = true;
    try {
      const rig = glb.glbRig({ scene, clips: [] }, 'art:embertest');
      let found: MeshPhysicalMaterial | null = null;
      rig.group.traverse((o) => {
        if ((o as Mesh).isMesh) found = (o as Mesh).material as MeshPhysicalMaterial;
      });
      expect(found).not.toBeNull();
      expect(found!.emissive.getHexString()).toBe('ff5500');
      expect(found!.emissiveIntensity).toBeCloseTo(0.65, 3);
    } finally {
      TOON.on = prevToon;
    }
  });

  it('rotates the head bone smoothly toward rig.lookAt within clamped bounds', () => {
    const scene = new Group();
    const head = new Group();
    head.name = 'head';
    scene.add(head);
    const rig = glb.glbRig({ scene, clips: [] }, 'art:gazetest');
    rig.animate(0);
    rig.lookAt = new Vector3(10, 5, 1);
    for (let t = 0.05; t <= 1.2; t += 0.05) rig.animate(t);
    const h = rig.bones.head!;
    expect(h.rotation.y).toBeGreaterThan(0.3);
    expect(h.rotation.y).toBeLessThanOrEqual(0.551);
    expect(h.rotation.x).toBeLessThan(-0.1);
    expect(h.rotation.x).toBeGreaterThanOrEqual(-0.321);
    // Returning lookAt to null eases the head back toward rest.
    rig.lookAt = null;
    const peaked = Math.abs(h.rotation.y);
    for (let t = 1.25; t <= 2.4; t += 0.05) rig.animate(t);
    expect(Math.abs(h.rotation.y)).toBeLessThan(peaked * 0.15);
  });

  it('resolves smart pose aliases and playback speeds without throwing', () => {
    const dummyTrack = () => new NumberKeyframeTrack('.position[y]', [0, 1], [0, 0.1]);
    const clips = [
      new AnimationClip('idle', 1, [dummyTrack()]),
      new AnimationClip('walk', 1, [dummyTrack()]),
      new AnimationClip('happy', 1, [dummyTrack()]),
      new AnimationClip('sleep', 1, [dummyTrack()]),
    ];
    expect(glb.resolveGlbClip(clips, 'walk')).toMatchObject({
      clip: expect.objectContaining({ name: 'walk' }),
      speed: 1.0,
    });
    expect(glb.resolveGlbClip(clips, 'run')).toMatchObject({
      clip: expect.objectContaining({ name: 'walk' }),
      speed: 1.45,
    });
    expect(glb.resolveGlbClip(clips, 'love')).toMatchObject({
      clip: expect.objectContaining({ name: 'happy' }),
      speed: 1.0,
    });
    expect(glb.resolveGlbClip(clips, 'sit')).toMatchObject({
      clip: expect.objectContaining({ name: 'sleep' }),
      speed: 0.65,
    });
    expect(glb.resolveGlbClip(clips, 'mysteryPose')).toMatchObject({
      clip: expect.objectContaining({ name: 'idle' }),
      speed: 1.0,
    });
  });

  it('sculpts as before when the manifest does not list the species', async () => {
    glb.setGlbManifest([]);
    expect(glb.glbFor('art:zapling')).toBe('none');
    const before = sculpted;
    const p = pool();
    p.frame();
    expect(p.acquire({ key: 'art:zapling', height: 1 })).toBeNull();
    await Promise.resolve();
    await Promise.resolve();
    p.frame();
    expect(p.acquire({ key: 'art:zapling', height: 1 })).not.toBeNull();
    expect(sculpted).toBe(before + 1);
  });

  it('falls back to the sculpt when a listed model fails to load', () => {
    glb.setGlbManifest(['zapling']);
    glb.setGlbArt('zapling', null);
    expect(glb.glbFor('art:zapling')).toBe('none');
    expect(glb.glbFor('variant:child')).toBe('none');
  });

  it('ignores NaN/Infinity inputs to face, animate, lookAt, and lift', () => {
    const scene = new Group();
    const head = new Group();
    head.name = 'head';
    scene.add(head);
    const rig = glb.glbRig({ scene, clips: [] }, 'art:nantest');
    rig.face(0.5);
    rig.animate(0.1);
    const yBefore = rig.group.position.y;
    const yawBefore = rig.group.rotation.y;
    rig.face(Number.NaN);
    rig.lookAt = new Vector3(Number.NaN, Number.POSITIVE_INFINITY, 0);
    rig.lift = Number.NaN;
    rig.animate(Number.NaN);
    rig.animate(0.2);
    expect(Number.isFinite(rig.group.rotation.y)).toBe(true);
    expect(rig.group.rotation.y).toBeCloseTo(yawBefore, 5);
    expect(rig.group.position.y).toBeCloseTo(yBefore, 5);
    expect(Number.isFinite(rig.bones.head!.rotation.y)).toBe(true);
    expect(Number.isFinite(rig.bones.head!.rotation.x)).toBe(true);
  });

  it('tints Shadow GLB rigs ash-grey with ember emissive without mutating the source scene', () => {
    const scene = new Group();
    const mat = new MeshStandardMaterial({
      color: new Color('#33cc66'),
      emissive: new Color('#00aaff'),
      emissiveIntensity: 0.9,
    });
    scene.add(new Mesh(new BoxGeometry(0.2, 0.2, 0.2), mat));

    const normalRig = glb.glbRig({ scene, clips: [] }, 'art:agumon');
    const shadowRig = glb.glbRig({ scene, clips: [] }, 'art:agumon~shadow');

    let normalMat: MeshPhysicalMaterial | null = null;
    let shadowMat: MeshPhysicalMaterial | null = null;
    normalRig.group.traverse((o) => {
      if ((o as Mesh).isMesh) normalMat = (o as Mesh).material as MeshPhysicalMaterial;
    });
    shadowRig.group.traverse((o) => {
      if ((o as Mesh).isMesh) shadowMat = (o as Mesh).material as MeshPhysicalMaterial;
    });

    expect(normalMat!.color.getHexString()).toBe('33cc66');
    expect(normalMat!.emissive.getHexString()).toBe('00aaff');
    expect(shadowMat!.color.getHexString()).not.toBe('33cc66');
    // Cool ash-grey: blue channel stays slightly above red/green, saturation sharply reduced.
    expect(shadowMat!.color.b).toBeGreaterThan(shadowMat!.color.g);
    expect(shadowMat!.emissive.getHexString()).toBe('e04a2b');
    expect(shadowMat!.emissiveIntensity).toBeCloseTo(0.9, 3);
    // Source scene material must remain untouched.
    expect(mat.color.getHexString()).toBe('33cc66');
    expect(mat.emissive.getHexString()).toBe('00aaff');
  });

  it('skips metaball marching in warm() for listed GLB species', () => {
    let surfaceCountCalls = 0;
    let surfacesCalls = 0;
    glb.setGlbManifest(['zapling']);
    glb.setGlbArt('zapling', { scene: new Group(), clips: [] });
    const p = new CreaturePool();
    (p as unknown as { farm: unknown }).farm = {
      surfaces: () => {
        surfacesCalls++;
        return Promise.resolve([new BufferGeometry()]);
      },
      surfaceCount: () => {
        surfaceCountCalls++;
        return 1;
      },
      forget: () => {},
      dispose: () => {},
      holdWrites: false,
      saveSoon: () => {},
    };
    p.warm([{ key: 'art:zapling', height: 1 }]);
    expect(surfaceCountCalls).toBe(0);
    expect(surfacesCalls).toBe(0);
  });

  it('resolves 4-rarity GLB variants when listed and falls back to base id otherwise', () => {
    glb.setGlbManifest(['peltpup', 'peltpup_uncommon', 'peltpup_rare', 'peltpup_legendary', 'zapling']);
    expect(glb.glbArtId('art:peltpup')).toBe('peltpup');
    expect(glb.glbArtId('art:peltpup~rarity:uncommon')).toBe('peltpup_uncommon');
    expect(glb.glbArtId('art:peltpup~rarity:rare~shadow')).toBe('peltpup_rare');
    expect(glb.glbArtId('art:peltpup~rarity:legendary')).toBe('peltpup_legendary');
    expect(glb.glbArtId('art:zapling~rarity:rare')).toBe('zapling');
  });
});
