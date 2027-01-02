import { streamTier } from './glb-stream';
import * as THREE from 'three';
import { CAVE_MOUTH } from '../config/grove-layout';
import { GROVE, GROVE3D } from '../config/tuning';
import { TOON } from './art/creatures';
import { clonePropArt, propArtFor } from './prop-art';
import { WATER_LEVEL } from './terrain';
import { addOutlines } from './toon-outline';

/**
 * v5 Live 3D Showcase Props: brings curated Blender-crafted, emissive-accented
 * `.glb` props (`public/models/props/*.glb`) into the live 3D Grove around the pond,
 * cottage, school, dojo, cave mouth, windmill and hills.
 *
 * - Streams lazily at most **1 prop per frame** so initial load & frame times stay flat.
 * - Night-glow props softly intensify their emissive materials with `darkness`.
 * - Water lilypads gently bob on `WATER_LEVEL` (held still when `reduceMotion` is true).
 * - Disposes all cloned geometries and materials cleanly on scene teardown.
 */

export interface GlbPropPlacement {
  id: string;
  x: number;
  z: number;
  yaw: number;
  scale: number;
  yOffset?: number;
  water?: boolean;
  nightGlow?: boolean;
  bobPhase?: number;
}

/** Curated, collision-safe placements anchored to the Grove's canonical landmarks. */
export function groveGlbPlacements(): GlbPropPlacement[] {
  const { cottage, school, dojo, well, windmill } = GROVE.buildings;
  const pond = GROVE.pond;
  return [
    // Pond & Shore (8)
    {
      id: 'pond_lilypad_bloom',
      x: pond.x - 1.9,
      z: pond.z - 1.1,
      yaw: 0.4,
      scale: 1.05,
      water: true,
      bobPhase: 0.0,
    },
    {
      id: 'pond_lilypad_bloom',
      x: pond.x + 2.0,
      z: pond.z + 1.2,
      yaw: 1.8,
      scale: 0.92,
      water: true,
      bobPhase: 1.7,
    },
    {
      id: 'pond_lilypad_bloom',
      x: pond.x + 0.5,
      z: pond.z - 2.3,
      yaw: 3.1,
      scale: 0.85,
      water: true,
      bobPhase: 3.4,
    },
    { id: 'friendship_fountain', x: well.x - 2.1, z: well.z - 2.2, yaw: 0.25, scale: 1.15 },
    {
      id: 'glow_mushroom_cluster',
      x: pond.x - 4.4,
      z: pond.z - 4.1,
      yaw: 0.9,
      scale: 1.1,
      nightGlow: true,
    },
    {
      id: 'pond_crystal_bloom',
      x: pond.x - 3.3,
      z: pond.z + 2.4,
      yaw: 0.6,
      scale: 1.0,
      nightGlow: true,
    },
    {
      id: 'marsh_glow_reeds',
      x: pond.x + 4.4,
      z: pond.z + 3.2,
      yaw: -0.7,
      scale: 1.05,
      nightGlow: true,
    },
    {
      id: 'spring_stone_shrine',
      x: pond.x + 5.6,
      z: pond.z - 2.6,
      yaw: -1.1,
      scale: 1.05,
      nightGlow: true,
    },

    // Cottage Cozy Lawn (7)
    { id: 'mailbox_birdhouse', x: cottage.x + 3.1, z: cottage.z + 2.6, yaw: 0.2, scale: 1.1 },
    { id: 'tea_table_set', x: cottage.x - 3.6, z: cottage.z + 3.2, yaw: 0.5, scale: 1.15 },
    { id: 'garden_bench', x: cottage.x + 2.8, z: cottage.z + 3.8, yaw: -0.35, scale: 1.15 },
    { id: 'cozy_nest_bed', x: cottage.x - 3.9, z: cottage.z + 0.2, yaw: 0.4, scale: 1.1 },
    {
      id: 'berry_sun',
      x: cottage.x + 3.4,
      z: cottage.z + 0.4,
      yaw: 0.0,
      scale: 0.72,
      nightGlow: true,
    },
    {
      id: 'honey_jar',
      x: cottage.x - 3.46,
      z: cottage.z + 3.28,
      yOffset: 0.54,
      yaw: 0.8,
      scale: 0.42,
    },
    {
      id: 'grove_fern_cluster',
      x: cottage.x + 3.6,
      z: cottage.z - 2.4,
      yaw: -0.3,
      scale: 1.05,
      nightGlow: true,
    },

    // School & Knowledge Nook (5)
    { id: 'star_telescope', x: school.x + 3.1, z: school.z + 2.2, yaw: -0.6, scale: 1.15 },
    { id: 'ancient_bookshelf', x: school.x - 2.9, z: school.z + 2.3, yaw: 0.35, scale: 1.0 },
    { id: 'keeper_bell', x: school.x + 3.0, z: school.z - 0.6, yaw: 0.1, scale: 1.05 },
    { id: 'wooden_signpost', x: school.x + 0.2, z: school.z + 3.6, yaw: -0.25, scale: 1.1 },
    {
      id: 'meadow_sun_dial',
      x: school.x - 3.3,
      z: school.z - 0.8,
      yaw: 0.45,
      scale: 1.05,
      nightGlow: true,
    },

    // Dojo & Arena Front (5)
    {
      id: 'arena_banner_sun',
      x: dojo.x - 3.8,
      z: dojo.z + 2.9,
      yaw: -0.3,
      scale: 1.15,
      nightGlow: true,
    },
    {
      id: 'arena_banner_moon',
      x: dojo.x + 1.8,
      z: dojo.z + 3.5,
      yaw: 0.25,
      scale: 1.15,
      nightGlow: true,
    },
    { id: 'sparring_dummy', x: dojo.x - 4.4, z: dojo.z + 0.2, yaw: -0.8, scale: 1.15 },
    {
      id: 'champion_pedestal',
      x: dojo.x - 1.2,
      z: dojo.z + 4.1,
      yaw: 0.0,
      scale: 1.1,
      nightGlow: true,
    },
    {
      id: 'hollow_ember_altar',
      x: dojo.x + 4.6,
      z: dojo.z + 1.6,
      yaw: -0.45,
      scale: 1.1,
      nightGlow: true,
    },

    // Cave Mouth, Windmill & Hills (7)
    {
      id: 'hollow_rune_gate',
      x: CAVE_MOUTH.x + 2.2,
      z: CAVE_MOUTH.z + 0.1,
      yaw: Math.PI / 2,
      scale: 1.1,
      nightGlow: true,
    },
    {
      id: 'ancient_brazier',
      x: CAVE_MOUTH.x + 1.8,
      z: CAVE_MOUTH.z - 2.0,
      yaw: 0.0,
      scale: 1.15,
      nightGlow: true,
    },
    {
      id: 'crystal_geode',
      x: windmill.x + 2.9,
      z: windmill.z + 1.8,
      yaw: 0.7,
      scale: 1.2,
      nightGlow: true,
    },
    {
      id: 'ridge_signal_beacon',
      x: windmill.x - 3.2,
      z: windmill.z + 2.4,
      yaw: -0.4,
      scale: 1.05,
      nightGlow: true,
    },
    {
      id: 'sun_obelisk',
      x: GROVE.hills[0].x + 4.2,
      z: GROVE.hills[0].z - 3.6,
      yaw: 0.4,
      scale: 1.25,
      nightGlow: true,
    },
    {
      id: 'moon_obelisk',
      x: GROVE.hills[1].x - 5.2,
      z: GROVE.hills[1].z + 3.2,
      yaw: -0.5,
      scale: 1.25,
      nightGlow: true,
    },
    {
      id: 'ridge_ember_vein',
      x: GROVE.hills[3].x - 3.6,
      z: GROVE.hills[3].z + 3.2,
      yaw: -0.55,
      scale: 1.15,
      nightGlow: true,
    },

    // Seasonal trees, paths, pond crossing & Hollow threshold (10)
    { id: 'lantern_post', x: cottage.x + 1.4, z: cottage.z + 4.4, yaw: 0.1, scale: 1.05, nightGlow: true },
    { id: 'lantern_post', x: school.x - 1.2, z: school.z + 4.1, yaw: -0.2, scale: 1.05, nightGlow: true },
    { id: 'market_stall_canopy', x: school.x - 4.6, z: school.z + 3.6, yaw: 0.45, scale: 1.1 },
    { id: 'stone_bridge_arch', x: pond.x + 3.6, z: pond.z + 0.4, yaw: 0.35, scale: 1.0 },
    { id: 'rain_puddle_stepping_stones', x: pond.x - 2.8, z: pond.z + 3.6, yaw: 0.2, scale: 1.05 },
    { id: 'autumn_maple_tree', x: GROVE.hills[0].x - 4.2, z: GROVE.hills[0].z + 3.8, yaw: 0.6, scale: 1.15 },
    { id: 'cherry_blossom_tree', x: GROVE.hills[2].x + 5.2, z: GROVE.hills[2].z + 4.4, yaw: -0.5, scale: 1.15 },
    { id: 'frost_pine_tree', x: GROVE.hills[1].x + 4.5, z: GROVE.hills[1].z - 3.4, yaw: 0.3, scale: 1.15 },
    { id: 'moss_boulder', x: GROVE.hills[3].x + 3.8, z: GROVE.hills[3].z - 2.6, yaw: 1.1, scale: 1.1 },
    { id: 'stalagmite_spire', x: CAVE_MOUTH.x - 2.8, z: CAVE_MOUTH.z - 1.8, yaw: 0.2, scale: 1.0 },
    { id: 'treasure_chest_gold', x: CAVE_MOUTH.x - 2.2, z: CAVE_MOUTH.z + 2.6, yaw: -0.4, scale: 0.95 },
  ];
}

interface GlowEntry {
  mat: THREE.MeshPhysicalMaterial;
  base: number;
}

interface FloatEntry {
  obj: THREE.Object3D;
  baseY: number;
  phase: number;
}

export class GroveGlbProps {
  readonly group = new THREE.Group();
  private readonly placements: GlbPropPlacement[];
  private readonly done: boolean[];
  private readonly glows: GlowEntry[] = [];
  private readonly floats: FloatEntry[] = [];
  private mountedCount = 0;
  private lastDarkness = -1;

  constructor(
    parent: THREE.Object3D,
    private readonly ground: (x: number, z: number) => number,
    placements: GlbPropPlacement[] = groveGlbPlacements(),
  ) {
    this.group.name = 'grove-glb-props';
    parent.add(this.group);
    this.placements = placements;
    this.done = placements.map(() => false);
  }

  get mounted(): number {
    return this.mountedCount;
  }

  get glowMaterials(): readonly GlowEntry[] {
    return this.glows;
  }

  private readonly streamed = new Map<THREE.Object3D, THREE.Sphere>();
  update(
    timeSec: number,
    darkness: number,
    visible: boolean,
    reduceMotion: boolean,
    camera?: THREE.PerspectiveCamera,
    height = 720,
    pressure = 0,
  ): void {
    this.group.visible = visible;
    if (!visible) return;

    // Lazy 1-prop-per-frame streaming so boot and camera sweeps stay buttery smooth.
    let mountedThisFrame = false;
    for (let i = 0; i < this.placements.length; i++) {
      if (this.done[i]) continue;
      const p = this.placements[i]!;
      const art = propArtFor(p.id);
      if (art === 'pending') continue;
      if (art === 'none') {
        this.done[i] = true;
        continue;
      }
      if (mountedThisFrame) break;
      this.mount(p, art);
      this.done[i] = true;
      this.mountedCount++;
      mountedThisFrame = true;
    }

    if (camera && this.streamed.size) {
      const focal = height * camera.projectionMatrix.elements[5]!;
      for (const [obj, sphere] of this.streamed) {
        const px =
          (sphere.radius * focal) / Math.max(0.1, camera.position.distanceTo(sphere.center));
        streamTier(obj, px, pressure, false);
      }
    }
    // Update night-glow emissive intensity when darkness shifts or a new prop arrives.
    if (mountedThisFrame || Math.abs(darkness - this.lastDarkness) > 0.01) {
      this.lastDarkness = darkness;
      const gain = 1 + Math.max(0, darkness) * 1.35;
      for (const g of this.glows) {
        g.mat.emissiveIntensity = g.base * gain;
      }
    }

    // Gentle pond bobbing (static when reduced motion is enabled).
    for (const f of this.floats) {
      f.obj.position.y = reduceMotion
        ? f.baseY
        : f.baseY + Math.sin(timeSec * 1.4 + f.phase) * 0.025;
    }
  }

  private mount(p: GlbPropPlacement, art: { scene: THREE.Object3D }): void {
    const was = { on: TOON.on, rim: TOON.rim, sky: TOON.sky };
    if (GROVE3D.toon.on) {
      Object.assign(TOON, { on: true, rim: GROVE3D.toon.rim, sky: GROVE3D.toon.sky });
    }
    let obj: THREE.Object3D;
    try {
      obj = clonePropArt(art, p.id);
    } finally {
      Object.assign(TOON, was);
    }

    const baseY = (p.water ? WATER_LEVEL + 0.01 : this.ground(p.x, p.z)) + (p.yOffset ?? 0);
    obj.position.set(p.x, baseY, p.z);
    obj.rotation.y = p.yaw;
    obj.scale.setScalar(p.scale);

    obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = !p.water;
      m.receiveShadow = false;
      if (p.nightGlow) {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) {
          const phys = mat as THREE.MeshPhysicalMaterial;
          if (
            phys.emissive &&
            (phys.emissive.r > 0.01 || phys.emissive.g > 0.01 || phys.emissive.b > 0.01)
          ) {
            this.glows.push({ mat: phys, base: phys.emissiveIntensity || 1 });
          }
        }
      }
    });

    if (GROVE3D.toon.on && !p.water) addOutlines(obj);
    if (p.water) this.floats.push({ obj, baseY, phase: p.bobPhase ?? 0 });
    this.group.add(obj);
    if (streamTier(obj, Infinity, -1, false))
      this.streamed.set(
        obj,
        new THREE.Box3().setFromObject(obj).getBoundingSphere(new THREE.Sphere()),
      );
  }

  dispose(): void {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) mat.dispose();
    });
    this.streamed.clear();
    this.group.clear();
    this.glows.length = 0;
    this.floats.length = 0;
    this.mountedCount = 0;
  }
}
