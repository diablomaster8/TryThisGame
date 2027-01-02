import { BEACON_LANDMARKS } from '../config/region-extras-r11d6';
import type { RegionId } from '../config/regions';
import type { GlbPropPlacement } from './grove-glb-props';

/**
 * Curated, story-fitting 3D GLB prop placements for each outer region in Full 3D,
 * anchored around each region's canonical landmark (`BEACON_LANDMARKS`) or arrival hub
 * so every area has gallery-sourced environment dressing without obstructing paths.
 */
export function regionGlbPlacements(id: RegionId): GlbPropPlacement[] {
  const b = id === 'little-grove' ? undefined : BEACON_LANDMARKS[id]?.at;
  const lx = b?.x ?? 0;
  const lz = b?.z ?? 0;

  switch (id) {
    case 'wood':
      return [
        { id: 'autumn_maple_tree', x: lx - 4.5, z: lz + 3.2, yaw: 0.4, scale: 1.2 },
        { id: 'cherry_blossom_tree', x: lx + 4.8, z: lz + 2.6, yaw: -0.6, scale: 1.15 },
        { id: 'grove_fern_cluster', x: lx - 2.6, z: lz + 4.4, yaw: 0.8, scale: 1.1, nightGlow: true },
        { id: 'glow_mushroom_cluster', x: lx + 2.8, z: lz + 4.2, yaw: -0.4, scale: 1.1, nightGlow: true },
        { id: 'moss_boulder', x: lx - 5.2, z: lz - 2.4, yaw: 1.2, scale: 1.15 },
        { id: 'wooden_signpost', x: lx + 0.4, z: lz + 5.8, yaw: 0.1, scale: 1.1 },
      ];
    case 'shore':
      return [
        { id: 'pond_lilypad_bloom', x: lx - 6.0, z: lz + 4.5, yaw: 0.3, scale: 1.1, water: true, bobPhase: 0.5 },
        { id: 'marsh_glow_reeds', x: lx - 4.2, z: lz + 3.8, yaw: 0.7, scale: 1.1, nightGlow: true },
        { id: 'rain_puddle_stepping_stones', x: lx - 2.4, z: lz + 5.2, yaw: -0.3, scale: 1.1 },
        { id: 'stone_bridge_arch', x: lx + 4.0, z: lz + 5.0, yaw: 0.25, scale: 1.05 },
        { id: 'spring_stone_shrine', x: lx - 5.5, z: lz - 3.0, yaw: 0.9, scale: 1.1, nightGlow: true },
        { id: 'lantern_post', x: lx + 2.5, z: lz + 4.4, yaw: -0.2, scale: 1.05, nightGlow: true },
      ];
    case 'sunlands':
      return [
        { id: 'sun_obelisk', x: lx - 4.2, z: lz + 3.5, yaw: 0.3, scale: 1.25, nightGlow: true },
        { id: 'meadow_sun_dial', x: lx + 3.8, z: lz + 3.8, yaw: -0.2, scale: 1.15, nightGlow: true },
        { id: 'arena_banner_sun', x: lx - 2.8, z: lz + 5.4, yaw: 0.2, scale: 1.15, nightGlow: true },
        { id: 'arena_banner_sun', x: lx + 2.8, z: lz + 5.4, yaw: -0.2, scale: 1.15, nightGlow: true },
        { id: 'friendship_fountain', x: lx, z: lz + 6.8, yaw: 0.0, scale: 1.15 },
      ];
    case 'moonlands':
      return [
        { id: 'moon_obelisk', x: lx - 4.2, z: lz + 3.5, yaw: 0.3, scale: 1.25, nightGlow: true },
        { id: 'crystal_geode', x: lx + 4.0, z: lz + 3.6, yaw: -0.4, scale: 1.2, nightGlow: true },
        { id: 'arena_banner_moon', x: lx - 2.8, z: lz + 5.4, yaw: 0.2, scale: 1.15, nightGlow: true },
        { id: 'arena_banner_moon', x: lx + 2.8, z: lz + 5.4, yaw: -0.2, scale: 1.15, nightGlow: true },
        { id: 'pond_crystal_bloom', x: lx, z: lz + 6.6, yaw: 0.5, scale: 1.1, nightGlow: true },
      ];
    case 'ruins':
      return [
        { id: 'hollow_rune_gate', x: lx, z: lz + 5.2, yaw: 0.0, scale: 1.15, nightGlow: true },
        { id: 'ancient_brazier', x: lx - 3.2, z: lz + 4.8, yaw: 0.2, scale: 1.15, nightGlow: true },
        { id: 'ancient_brazier', x: lx + 3.2, z: lz + 4.8, yaw: -0.2, scale: 1.15, nightGlow: true },
        { id: 'ancient_bookshelf', x: lx - 4.6, z: lz + 2.2, yaw: 0.5, scale: 1.05 },
        { id: 'spring_stone_shrine', x: lx + 4.6, z: lz + 2.4, yaw: -0.5, scale: 1.1, nightGlow: true },
      ];
    case 'ridge':
      return [
        { id: 'ridge_signal_beacon', x: lx - 3.8, z: lz + 3.6, yaw: 0.3, scale: 1.15, nightGlow: true },
        { id: 'ridge_ember_vein', x: lx + 4.2, z: lz + 3.2, yaw: -0.5, scale: 1.15, nightGlow: true },
        { id: 'hollow_ember_altar', x: lx, z: lz + 5.5, yaw: 0.0, scale: 1.1, nightGlow: true },
        { id: 'stalagmite_spire', x: lx - 5.0, z: lz - 2.0, yaw: 0.7, scale: 1.15 },
        { id: 'frost_pine_tree', x: lx + 5.2, z: lz - 2.4, yaw: -0.4, scale: 1.15 },
      ];
    case 'lane':
      return [
        { id: 'mailbox_birdhouse', x: -3.2, z: 3.4, yaw: 0.25, scale: 1.1 },
        { id: 'garden_bench', x: 3.4, z: 3.2, yaw: -0.35, scale: 1.1 },
        { id: 'lantern_post', x: -2.6, z: -3.8, yaw: 0.1, scale: 1.05, nightGlow: true },
        { id: 'market_stall_canopy', x: 4.5, z: -4.0, yaw: -0.4, scale: 1.05 },
        { id: 'wooden_signpost', x: 0.0, z: 5.5, yaw: 0.0, scale: 1.05 },
      ];
    default:
      return [];
  }
}
