import { FLIGHT_SPOTS } from '../sim/flight-zones';
import { CANOPY_CUT, FLIGHT_ZONES } from '../config/tuning-more/world-camera-terrain';
import { regionCameraFor } from '../config/region-camera';
import { regionOf } from '../sim/regions';
import { openSky } from '../render/cave-bands';
import { viewportSize } from '../platform/viewport';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { GROVE3D, READ3D, SHADOW_MERGE, UI } from '../config/tuning';
import { POOL_LOOKS } from '../config/tuning-more/perf-view-cache';
import {
  PERF_BUDGET,
  WORLD_LOD,
  WORLD_MEM,
  WORLD_SURVEY,
  WORLD_TIER,
  tierForRes,
  type DeviceTier,
} from '../config/tuning-world';
import { KEEPER_JUMP_FX } from '../config/tuning-move';
import { KEEPER_POOF } from '../config/tuning-more/move-keeper-ui';
import { WATER_LEVEL } from '../sim/terrain';
import { CAMERA_FOLLOW } from '../config/tuning-sim';
import type { OrbitCamera } from '../render/camera';
import { actLookOf, bandFor, bandForFloor } from '../render/cave-bands';
import { daylightAt, type Daylight } from '../render/daylight';
import { bubbleFor } from '../render/sprites/emote';
import { bigBubbles } from '../render/emote-size';
import { applyViewShift, NO_SHIFT, type ViewShift } from '../render/view-shift';
import { Picker } from '../render/picker';
import type { TargetSize } from '../render/pipeline';
import { CLAMP, PUSHERS, type Tex } from './art/aaa-kit';
import type { Floor } from '../sim/dungeon';
import { townUnlocks } from '../sim/town';
import type { Location, Nubbin, SimEvent, Vec2, WeatherKind, World } from '../sim/types';
import { Actors } from './actors';
import type { CreaturePool } from './creature-pool';
import { pickSculptRes, qualityForRes } from './sculpt-res';
import { Bursts } from './bursts';
import { occludeDepthKey, syncOcclude } from './building-kit';
import { ShadowCache } from './shadow-cache';
import { poofBursts, POOF3D } from './foe-poof-3d';
import { GearPop3D } from './hollow-gear-pop';
import { HollowR9a3D } from './hollow-r9a-3d';
import { crackWarmObject } from './egg-crack';
import { uniqueStandIns } from './compile-unique';
import { NearestPushers } from './near-pushers';
import { PARTICLE_TIME } from './quad-particles';
import { SnowSlideFx } from '../render/snow-slide-fx';
import { SLIDE_FX } from '../config/tuning-r16d1';
import { FinishPass } from './finish-pass';
import { caveShed } from './cave-shed';
import { GroveShed } from './grove-shed';
import { GovMemory } from '../platform/gov-memory';
import { GOV_MEMORY, TIER_BUDGET, type PerfTier } from '../config/tuning-more/perf-tiers';
import { DofPass } from './dof-pass';
import { applyPhotoCam, type PhotoCam, type PhotoSubject } from './photo-cam';
import { Turntable } from './turntable-3d';
import { FrameGovernor } from './governor';
import { LampPool, type LampSource } from './lamp-pool';
import { setOutlines } from './toon-outline';
import { CrownFade } from './crowns';
import { SignatureFx } from './signature-fx';
import { CryTears } from './cry-tears';
import { CreatureImpostors } from './impostor-creature';
import { CreatureLod } from './lod';
import { TerrainChunks } from './chunks';
import { setGroveBackSource } from './region-grove-source';
import { RegionHost3d, snapShadow } from './region-host';
import { nearestChild, occluders } from './occluders';
import { Garden, useBuildingKit } from './garden';
import { Halo } from './halo';
import { Hollow } from './hollow';
import { buildGroveProps, buildGroveTrees, type GroveProps } from './props';
import { GroveGlbProps } from './grove-glb-props';
import { FarTrees } from './far-trees';
import { GroveTextures } from './grove-textures';
import { GroveSky } from './sky';
import { StorySets } from './story-sets';
import { fitShot3d, fovFor, safeNdc } from './fit-shot';
import {
  clearYaw,
  type FitPoint,
  SceneStager,
  speaksAsKeeper,
  stageObstacles,
  yawSteps,
} from '../render/scene-stage';
import { safeRect, viewRect, type ScreenRect } from '../render/stage-api';
import { LOOK_STATE } from '../config/npc-looks';
import { stageHides } from '../config/stage-sets';
import { STAGE2 } from '../config/tuning-more/campaign2-staging';
import { STAGE4 } from '../config/tuning-more/campaign4-fit-shots';
import { StageBuildings3d } from './stage-buildings-3d';
import { Dressings3d } from './dressings';
import { Village } from './village';
import { VillageSquare } from './village-square';
import { GroveWeather } from './weather';
import { VisitSet } from './visit';
import { buildGroveTerrain, groveHeight, standHeight, type GroveTerrain } from './terrain';
import { regionGround } from '../sim/region-walk';
import { HillClear } from './hill-clear';
import { buildGroveWater, type GroveWater } from './water';
import { ShadowMerge } from './shadow-merge';
import { WorldMerge, mergeWanted } from './world-merge';
import { StaticFreezer, freezeWanted } from './static-freeze';
import { GrovePuddles } from './puddles';
import { AmbientLife3d } from './ambient';
import { RegionLife3d } from './region-life';
import { RegionMarks3d } from './region-marks';
import { ambientAwake } from '../render/ambient-life';

/** R0118: scratch point for the snow slide spray. */
const SLIDE_AT = new THREE.Vector3();

/** R0094: the haze a drawn region's fog spell blends the scene's fog colour toward. */
const FOG_WHITE = new THREE.Color('#e8eef2');

export { prewarmCreatures } from './prewarm';

/**
 * The full-3D Grove: the same sim and the same OrbitCamera controls as the pixel
 * scene, drawn as a lit heightfield world with a Lakitu camera behind the Keeper.
 * The Game drives it through the members the pixel WorldView has (snapshot, update,
 * pick, events) plus `render`; nothing in the sim knows which scene is on.
 *
 * The camera: the orbit yaw and zoom index come from the OrbitCamera (so the 45°
 * snaps, the keys and the on-screen buttons all keep working); this scene turns them
 * into a perspective camera that trails the Keeper and never dips under the ground.
 */
/**
 * The light sets a frame can be drawn with: the Grove by day (sun and sky only), the Grove
 * with its night lamps (the lamp pool's point lights), the Hollow Below (the torch lamps)
 * and every other place (none). Each set takes its own programs for every lit material, so
 * each is linked before it is drawn.
 */
type LightSet = 'grove' | 'groveNight' | 'cave' | 'plain';

/** HOT-3 (load time): the background linking's numbers, in `GROVE3D.boot`. */
const GROVE3D_LINK_MS = GROVE3D.boot.linkMs;
const GROVE3D_LINK_PACK = GROVE3D.boot.linkPack;
const GROVE3D_OPEN_AFTER_MS = GROVE3D.boot.openAfterMs;

/** Burst shapes, after the pixel view's numbers (3D sparkles live a little longer). */
const BURST = {
  dizzy: { spread: 0.4, speed: 0.2, rise: 0.1, lifeMs: 600 },
  hatch: { spread: 0.5, speed: 1.4, rise: 1.2, lifeMs: 900 },
  evolve: { spread: 0.8, speed: 1.8, rise: 1.6, lifeMs: 1300 },
  evolvePetals: { spread: 0.6, speed: 1.0, rise: 1.0, lifeMs: 1600 },
  eternal: { spread: 1.2, speed: 1.2, rise: 2.0, lifeMs: 2200 },
  cocoon: { spread: 0.5, speed: 0.6, rise: 0.5, lifeMs: 1200 },
  crumbs: { spread: 0.15, speed: 0.6, rise: 0.3, lifeMs: 450 },
  collected: { spread: 0.2, speed: 0.6, rise: 0.8, lifeMs: 500 },
  eggDust: { spread: 0.2, speed: 0.5, rise: 0.3, lifeMs: 400 },
};

class Picker3d extends Picker {
  constructor(
    canvas: HTMLCanvasElement,
    private readonly ground: () => (x: number, z: number) => number,
  ) {
    super(canvas);
  }

  /** Where a tap lands on the terrain: the ray is marched against the heightfield. */
  override groundPoint(clientX: number, clientY: number, camera: THREE.Camera): Vec2 | null {
    const flat = super.groundPoint(clientX, clientY, camera);
    if (!flat) return null;
    const ray = this.rayFrom(clientX, clientY, camera);
    const h = this.ground();
    const p = new THREE.Vector3();
    let last = 0;
    for (let d = 0.5; d < 120; d += 0.5) {
      ray.at(d, p);
      const dy = p.y - h(p.x, p.z);
      if (dy < 0) {
        // Refine between the last point above and this one below.
        const t = last / (last - dy);
        ray.at(d - 0.5 + 0.5 * t, p);
        return { x: p.x, z: p.z };
      }
      last = dy;
    }
    return flat;
  }
}

/** What a tap can land on in 3D: the pick kinds the input knows from the pixel view. */
export interface Pick3d {
  kind:
    | 'nubbin'
    | 'item'
    | 'npc'
    | 'wild'
    | 'stray'
    | 'memorial'
    | 'decor'
    | 'building'
    | 'plant'
    | 'stairs'
    | 'chest'
    | 'loot'
    | 'storyProp';
  id: string;
}

type Particles = 'full' | 'light' | 'off';

/**
 * Where the camera wants to be: on the player's orbit, framing a key moment's Nubbin, or
 * framing a story scene's speakers. `x`, `z` is the look point; `points` who is in shot.
 */
interface Shot {
  kind: 'orbit' | 'focus' | 'stage';
  x: number;
  z: number;
  yaw: number;
  pitchDeg: number;
  distance: number;
  points: FitPoint[];
  /** How far above the ground the camera looks, over the usual height. */
  lookUp: number;
  /** H4: framed inside the HUD-safe area already (no lift clear of the dialogue box). */
  fitted?: boolean;
}

/** Mix two shots (H5's push-in): look point, yaw the short way round, pitch, distance. */
function mixShot(a: Shot, b: Shot, t: number): Shot {
  const dyaw = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
  return {
    ...b,
    x: THREE.MathUtils.lerp(a.x, b.x, t),
    z: THREE.MathUtils.lerp(a.z, b.z, t),
    yaw: a.yaw + dyaw * t,
    pitchDeg: THREE.MathUtils.lerp(a.pitchDeg, b.pitchDeg, t),
    distance: THREE.MathUtils.lerp(a.distance, b.distance, t),
    lookUp: THREE.MathUtils.lerp(a.lookUp, b.lookUp, t),
    fitted: t < 0.5 ? a.fitted === true : b.fitted === true,
  };
}

/** The events whose Nubbin the camera turns to (review 2026-10-21, bug 10). */
const FOCUS_EVENTS = new Set<SimEvent['kind']>([
  'hatched',
  'evolved',
  'secondEvolved',
  'speciesGrew',
  'cocoonStarted',
  'reborn',
  'eternal',
]);

/** The grade's saturation (rain takes `GROVE3D.rain.saturation`). */
const GRADE_SATURATION = 1.15;
/** Bloom's HDR threshold above ground: above the lit scene, or the frame washes white. */
const BLOOM_THRESHOLD = 2.8;
/** Dev builds with `?nolod` skip the WORLD-09/12 culling, for the perf probe's before row. */
const NO_LOD = import.meta.env.DEV && new URLSearchParams(location.search).has('nolod');

/** A layer nothing is put on: the sun's shadow camera looks at it underground. */
const EMPTY_LAYER = 31;
export class Grove3dScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  /** HOT-1: where the aimed-at point sits on screen while the stats sheet is open. */
  viewShift: ViewShift = NO_SHIFT;
  readonly pickables: THREE.Object3D[] = [];
  private size: TargetSize = { width: 1, height: 1, scale: 1 };
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly grade: FinishPass;
  /** The HDR clamp ahead of bloom; the finish pass clamps on its own when bloom is off. */
  private readonly clamp: ShaderPass;
  /** K21: depth of field for the close and over-the-shoulder story shots (render3d/dof-pass.ts). */
  private readonly dof: DofPass;
  /** The night lights, and the lit lanterns and windows they may go to. */
  private readonly lamps: LampPool;
  private lampSources: LampSource[] = [];
  /** Lowers the render scale while frames run slow (review C, item 6). */
  readonly governor: FrameGovernor;
  /** The pixel ratio each composer was last sized at; the minigame stage shares the renderer. */
  private readonly composerRatio = new WeakMap<EffectComposer, number>();
  private shadowTick = 0;
  /** Whether the hour wants bloom, and the governor's CPU savings as last applied. */
  private bloomWanted = false;
  private cpuApplied = 0;
  /** Whether the Hollow's shed list has dropped bloom (`cave-shed.ts`). */
  private bloomShed = false;
  /** TECH-52: the device tier's start settings (`applyTier`). */
  private tierFx: (typeof TIER_BUDGET)[PerfTier]['three'] = TIER_BUDGET.high.three;
  /** TECH-52: the Grove's own shed list above ground, and what it has dropped. */
  private readonly groveShed = new GroveShed();
  private groveShedStart = 0;
  private shedCave = false;
  private particlesShed = false;
  private groveBloomShed = false;
  private shadowShed = false;
  /** The Grove shed list's `shadowRate` step: the sun's shadow redrawn every second frame. */
  private shadowRateShed = false;
  /** R0094: the haze and rain share a drawn region's own sky asks for (the game sets it). */
  readonly regionSky = { fog: 0, intensity: 0 };
  private readonly puddles: GrovePuddles;
  private readonly ambient: AmbientLife3d;
  private readonly regionLife: RegionLife3d;
  private readonly regionMarks: RegionMarks3d;

  /** R0128: birds, butterflies and fish shadows round the Keeper, by day in the dry. */
  private updateAmbient(world: World): void {
    const [, d, , weather, particles] = this.dayArgs ?? [
      12,
      daylightAt(12),
      'grove',
      'clear',
      'full',
    ];
    const onGrove = world.location === 'grove';
    this.ambient.update(
      world,
      this.camPos,
      this.time.value,
      ambientAwake(d.phase, weather),
      this.phoneSized,
      this.reduceMotion,
      particles === 'off' || this.staging.exclusive,
      onGrove ? (x, z) => Math.max(groveHeight(x, z), WATER_LEVEL) : () => 0,
    );
  }

  private get phoneSized(): boolean {
    return Math.min(viewportSize().w, viewportSize().h) < WORLD_LOD.phoneMaxPx;
  }

  /** A shed step changed something `setDaylight` decides: re-run it next frame. */
  private dayDirty = false;
  private readonly smaa: SMAAPass;
  private readonly govMemory = new GovMemory(GOV_MEMORY.key3d);
  /**
   * Underground the sun's shadow pass draws nothing (`GROVE3D.cave.light.sunShadow`): its
   * camera looks at an empty layer, the map is cleared once and then left alone. The
   * programs keep their shadow sampling, so going down the stairs links nothing new.
   */
  private caveShadowOff = false;
  /** Phone headroom: still scenery casts its sun shadow in one merged draw (lane D r8). */
  private shadowMerge!: ShadowMerge;
  /** Round 5: the still scenery drawn per program in a few calls; `enabled` is the switch. */
  readonly worldMerge: WorldMerge;
  /** Round 3: skip instanced draws with no instances (an A/B switch; always on). */
  skipEmptyDraws = true;
  /** Round 3: the distant decor hidden for the render at the governor's CPU step 5, or null. */
  private decor: THREE.Object3D[] | null = null;
  private readonly decorShown: boolean[] = [];

  /** The distant decor the governor's last CPU step leaves out (`GROVE3D.governor.decor`). */
  private findDecor(): THREE.Object3D[] {
    const names = new Set<string>(GROVE3D.governor.decor);
    const out: THREE.Object3D[] = [];
    this.scene.traverse((o) => {
      if (names.has(o.name)) out.push(o);
    });
    return out;
  }

  /** Round 2: leave dormant rigs out of the render walk (an A/B and kill switch). */
  skipDormant = true;
  /** Scratch: the creature group's children minus this frame's dormant rigs. */
  private readonly awakeKids: THREE.Object3D[] = [];
  /** Round 2: the sun's shadow map drawn from a cached static layer plus the movers. */
  readonly shadowCache: ShadowCache;
  private caveShadowCleared = false;
  private sunShadowMask = 0;
  private readonly sky: GroveSky;
  private readonly time = { value: 0 };
  /** The sky fill's ground colour, put back when the Hollow's warm bounce is left. */
  private readonly hemiGround = new THREE.Color();
  /** The cave's background, reused so a relight makes no colour. */
  private readonly caveBg = new THREE.Color();
  private readonly tex: Tex;
  private readonly textures: GroveTextures;
  private readonly terrain: GroveTerrain;
  /** Whether the scene's programs are linked; until then `render` draws nothing. */
  private compiled = false;
  private compiling = false;
  /** Light sets whose programs are linked, and the compiles under way (see `warm`). */
  private readonly warmed = new Set<LightSet>();
  private readonly warms = new Map<LightSet, Promise<void>>();
  /**
   * HOT-3: links that wait for the veil to lift (the other light sets' warm-ups and the
   * other sets of each new rig or dressing), then run a few milliseconds a frame (`pumpLinks`)
   * so no frame stalls on a whole set. `opened` is set once the veil lifts (`loadState`).
   */
  private readonly links: Array<{
    set: LightSet;
    run: () => Promise<unknown>;
    done: (p: Promise<unknown>) => void;
  }> = [];
  private opened = false;
  /** When `loadState` was last asked; nobody asking any more means the veil is gone. */
  private askedMs = 0;
  /** How long `render` has held the last frame for a place still linking, and the dimming. */
  private holdMs = 0;
  private fade = 0;
  private lastRenderMs = 0;
  /** HOT-2: when the actor tree was last scanned, and the materials already pre-linked. */
  private actorsCheckMs = 0;
  private readonly prelinked = new WeakSet<THREE.Material>();
  private readonly world3d = new THREE.Group();
  private readonly props: GroveProps;
  /** v5: 24 curated Blender-crafted showcase GLB props streamed 1 per frame. */
  private readonly glbProps: GroveGlbProps;
  /** The square's stalls and the path's fence posts. */
  private readonly village: Village;
  /** R0095: the village square at the lane's end. */
  private readonly villageSquare: VillageSquare;
  private readonly water: GroveWater;
  private readonly actors: Actors;
  /** r11-d3: still scenery skips its matrix work (`static-freeze.ts`). */
  readonly freezer: StaticFreezer | null;
  /** R0456 (lane D r10): the creature pool's sizes, for the debug panel's memory line. */
  get poolCounts(): CreaturePool['counts'] {
    return this.actors.pool.counts;
  }
  private readonly dungeonFloor: THREE.Mesh;
  /** A neighbour's Grove, dressed, for `visit:<trainer>`. */
  private readonly visit: VisitSet;
  /** The story Hollow and Corvin's garden, dressed as in the pixel view. */
  private readonly story: StorySets;
  private readonly bursts: Bursts;
  /** Lane B r8 (R0163): a found piece's rarity shape pops over the Keeper. */
  private readonly gearPop: GearPop3D;
  /** Lane B r9 (a): light ring, guide prints, acorn portal (R0190, R0208, R0150). */
  private readonly r9a: HollowR9a3D;
  private readonly garden: Garden;
  private readonly hollow: Hollow;
  private readonly halo: Halo;
  private highlightKey = '';
  private floor: Floor | null = null;
  private groveKind: World['grove'] = 'main';
  private lastWorld: World | null = null;
  /** Camera shake in world units, decaying; set by `landed` and `treeShaken`. */
  private shakeAmount = 0;
  private shakeSeed = 0;
  private pendingShake = 0;
  /** Rain, snow, fireflies and falling leaves. */
  private readonly weather: GroveWeather;
  private treesBuilt = false;
  /** Round 4: far trees drawn in shared batches (see far-trees.ts). */
  farTrees: FarTrees | null = null;
  /** R0073: the orbit is at the survey zoom this frame. */
  private surveyNow = false;
  private readonly treeAt = new Map<string, Vec2>();
  private readonly crowns = new CrownFade();
  private readonly holeSize = new THREE.Vector2();
  private readonly holeNdc = new THREE.Vector3();
  /** The Keeper's middle and head, which the crowns keep clear of (see crowns.ts). */
  private readonly keeperMarks = [new THREE.Vector3(), new THREE.Vector3()];
  private location: Location = 'grove';
  private lit = new Set<string>();
  private lampsOn = false;
  private readonly camPos = new THREE.Vector3(0, 6, 12);
  private readonly camTarget = new THREE.Vector3(0, 1, 0);
  /** When the Keeper last landed, and the nod the camera target carries now (MOVE-23). */
  private landDipAt = -Infinity;
  private lastDip = 0;
  /** MOVE-26: extra look height while the Keeper stands on a rock (set by the game). */
  perchLift = 0;
  /** MOVE-52: the orbit's tilt and pull-in round hills (hill-clear.ts). */
  private readonly hillClear = new HillClear();
  private readonly dofSpot = new THREE.Vector3();
  private readonly raycaster = new THREE.Raycaster();
  private lastMs = 0;
  /** R0118: the snow slide's swish and spray. */
  private readonly slideFx = new SnowSlideFx();
  /** Frame times, for the report: the last 120 frames' render durations in ms. */
  readonly frameMs: number[] = [];
  /** WORLD-14: the device tier, from the sculpt grid (`setSculptRes`); caps the grass. */
  tier: DeviceTier = 'desktop';
  /** WORLD-03/12: creature shadow casting and outline hulls under the draw budget. */
  readonly creatureLod = new CreatureLod();
  /** R0091: a twinkle over each findable collectible near the Keeper (the Game calls it). */
  glint(points: ReadonlyArray<{ x: number; z: number }>, nowMs: number): void {
    if (this.location !== 'grove') return;
    for (const p of points) {
      const at = new THREE.Vector3(p.x, standHeight(p.x, p.z) + 0.35, p.z);
      this.bursts.burst(
        'sparkle',
        at,
        2,
        { spread: 0.25, speed: 0.2, rise: 0.4, lifeMs: 900 },
        nowMs,
      );
    }
  }

  /** R0074: cut the camera on the next frame (a fast-travel trip). */
  private travelCut = false;
  private readonly onHidden = (): void => {
    if (!document.hidden) return;
    this.actors.pool.trim();
    this.regions.trim(); // R11 lane D (WORLD-15): drop cached chunks beyond the live ring
  };
  /** R11 lane D: drawn regions beyond the Grove (`region-host.ts`). */
  readonly regions: RegionHost3d;
  /** R11 lane D (WORLD-68): link a region's programs for the light set it is drawn in. */
  private compileRegion(o: THREE.Object3D): Promise<unknown> {
    // Its textures go up now too, so the iris's frame uploads nothing.
    o.traverse((m) => {
      const map = ((m as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined)?.map;
      if (map) this.renderer.initTexture(map);
    });
    return Promise.all([this.warm('plain', true), this.compileAs('plain', [o])]);
  }
  /** WORLD-09: the ground's index cut to the chunks in view. */
  readonly terrainChunks = new TerrainChunks();
  /** WORLD-09 (R12 lane D): the grass chunks, for the debug panel's World line. */
  get grassChunks(): { live: number; kept: number } {
    return this.props.grass.chunks;
  }
  /** WORLD-03: the last 120 frames' draw calls and triangles, for the perf probe. */
  readonly frameGeo: Array<[number, number]> = [];
  /** Frames drawn since boot, so the probe can wait for fresh ones after a teleport. */
  geoFrames = 0;
  /** Story scenes: who is framed, who holds still, the hour asked for (staging.ts). */
  private readonly staging = new SceneStager();

  /** K48: the story stager this view follows (the stage inspector reads it). */
  /** WORLD-03: the geometry level every LOD consumer reads (0 = full detail, up to 3). */
  get lodBias(): number {
    return this.governor.geoLevel;
  }

  /** WORLD-03: the draw budget this device is held to (phone-sized viewports get the small one). */
  get perfBudget(): { calls: number; tris: number } {
    return Math.min(viewportSize().w, viewportSize().h) < WORLD_LOD.phoneMaxPx
      ? PERF_BUDGET.phone
      : PERF_BUDGET.desktop;
  }

  /**
   * WORLD-03: read the frame's calls and triangles after it is drawn and let the governor
   * move the geometry level, then apply it. The grass is the first consumer: its tufts thin
   * per level (`WORLD_LOD.grass`); a re-pour (a season or a tile change) is noticed by its
   * count changing under us, and becomes the new full count.
   */
  private budgetGeometry(): void {
    const info = this.renderer.info.render;
    this.governor.sampleGeometry(info.calls, info.triangles, this.perfBudget);
    this.frameGeo.push([info.calls, info.triangles]);
    this.geoFrames++;
    if (this.frameGeo.length > 120) this.frameGeo.shift();
    if (!this.props.grass.ready) return;
    const share = (WORLD_LOD.grass[this.governor.geoLevel] ?? 1) * WORLD_TIER.grass[this.tier];
    for (const m of this.props.grass.meshes) {
      const d = m.userData as { full?: number; geoCount?: number };
      if (m.count !== d.geoCount) d.full = m.count;
      const want = Math.floor((d.full ?? m.count) * share);
      if (m.count !== want) m.count = want;
      d.geoCount = want;
    }
  }

  get storyStager(): SceneStager {
    return this.staging;
  }
  /** Who speaks the dialogue line on screen (the game sets it); always framed (C5). */
  storySpeaker: string | null = null;
  /** The dialogue's line index in the scene (the game sets it); H5 pushes in after line 0. */
  storyLine = 0;
  /** The dressings' buildings API (campaign graphics 2): list, hide, thin. */
  private readonly buildings3d: StageBuildings3d;
  /** A camera to try fitted shots with (H4), and the last fit, kept while nothing changes. */
  private readonly fitCam = new THREE.PerspectiveCamera();
  private fitCache: { key: string; x: number; z: number; distance: number } | null = null;
  /** The points the last fit kept (K3), for the stage inspector (K48). */
  fitKept: FitPoint[] = [];
  /** The last story shot before H5's push-in, which the push eases from. */
  private prePush: Shot | null = null;
  /** K9: the exchange the last shot cut to ('speaker|listener'), and a cut due this frame. */
  private reverseKey = '';
  private reverseCut = false;
  /** K48: the last reverse shot's yaw, or null, for the stage inspector. */
  reverseYaw: number | null = null;
  private safe: { atMs: number; rect: ScreenRect; view: ScreenRect } | null = null;
  /** The campaign-graphics packages' story dressing (render3d/dressings.ts). */
  private readonly dressings = new Dressings3d();
  /** Lamp-pool sources the dressings borrow this frame. */
  private readonly dressLamps: LampSource[] = [];
  /** The daylight the frame is lit with, staged hour included, for the dressings. */
  private drawnDay: Daylight = daylightAt(12);
  /** The Nubbin a key moment is about (hatch, evolution, cocoon, rebirth), until when. */
  private focus: { id: string; untilMs: number } | null = null;
  /** 0 on the player's orbit, 1 on a framed shot; eased between. */
  private blend = 0;
  private lastShot: Shot | null = null;
  /** The framed shot's turn off the player's yaw, eased; WASD follows it (`cameraRig`). */
  private yawOffset = 0;
  private readonly subjectMarks = [new THREE.Vector3(), new THREE.Vector3()];
  /** Per-frame scratch (review 2026-10-24: these were made fresh every frame). */
  private readonly camWant = new THREE.Vector3();
  private readonly camTargets: THREE.Vector3[] = [];
  private readonly stageMarks = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private readonly nearPushers = new NearestPushers(PUSHERS);
  /** The last daylight the game set, to light a story scene's hour over it at once. */
  private dayArgs: [number, Daylight, Location, WeatherKind, Particles] | null = null;
  /** The player's reduced-motion choice as the game resolves it; the minigames read it. */
  reduceMotion = false;

  /**
   * PERF: the canvas's CSS height for the creature LOD, kept by a ResizeObserver (its callback
   * runs with layout clean) instead of a `clientHeight` read that forced layout every frame.
   */
  private canvasCssH = 0;
  private readonly canvasSizer =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => (this.canvasCssH = this.canvas.clientHeight));

  constructor(readonly canvas: HTMLCanvasElement) {
    this.canvasCssH = canvas.clientHeight;
    this.canvasSizer?.observe(canvas);
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    // The building occluders' box uniforms go to the shaders flat, refreshed once per render
    // call rather than flattened again on every draw (`syncOcclude`).
    const draw = this.renderer.render.bind(this.renderer);
    this.renderer.render = (scene, camera) => {
      syncOcclude();
      draw(scene, camera);
    };
    // Round 3: an instanced draw with no instances draws nothing, but three still picks its
    // program and uploads its uniforms first. The Grove keeps about ten such meshes in the
    // scene (ambient life, region marks, glints, idle particle pools), so they are skipped
    // before any of that.
    const direct = this.renderer.renderBufferDirect.bind(this.renderer);
    this.renderer.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
      if (!this.skipEmptyDraws) return direct(camera, scene, geometry, material, object, group);
      if (
        (object as THREE.InstancedMesh).isInstancedMesh &&
        (object as THREE.InstancedMesh).count === 0
      )
        return;
      const ig = geometry as THREE.InstancedBufferGeometry;
      if (ig.isInstancedBufferGeometry && ig.instanceCount === 0) return;
      direct(camera, scene, geometry, material, object, group);
    };
    this.governor = new FrameGovernor(window.devicePixelRatio);
    this.renderer.setPixelRatio(this.governor.ratio);
    // Count every composer pass, reset once per frame in `render` (review C, item 19).
    this.renderer.info.autoReset = false;
    // The page CSS scales the pixel mode's low-res canvas with nearest-neighbour; the 3D
    // backing store stops at 1.5x, so on a 2x or 3x phone that would turn edges to blocks.
    canvas.style.imageRendering = 'auto';
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.62;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.camera = new THREE.PerspectiveCamera(GROVE3D.fovDeg, 16 / 9, GROVE3D.near, GROVE3D.far);
    this.sky = new GroveSky(this.renderer, this.scene);
    this.hemiGround.copy(this.sky.hemi.groundColor);
    // Painted in workers while the scene boots; the veil waits for them (`loadState`).
    this.textures = new GroveTextures((t) => this.renderer.initTexture(t));
    this.tex = this.textures.tex;
    this.scene.add(this.world3d);
    // Installed first, so the shadow merge's per-pass slicing runs before it looks.
    this.shadowCache = new ShadowCache(this.renderer, () => [this.actors.group], occludeDepthKey);
    this.shadowMerge = new ShadowMerge(this.world3d, this.renderer);
    this.worldMerge = new WorldMerge(this.world3d, this.scene, this.renderer);
    this.worldMerge.enabled = mergeWanted();
    // Sampled in a worker too; the mesh is in place at once and filled when it lands.
    this.terrain = buildGroveTerrain(this.world3d, this.tex, this.time);
    this.terrain.mesh.userData.pick = { kind: 'ground', id: 'ground' };
    setGroveBackSource({
      mesh: this.terrain.mesh,
      index: () => this.terrainChunks.fullIndex(this.terrain.mesh),
    });
    this.pickables.push(this.terrain.mesh);
    this.props = buildGroveProps(this.world3d, this.tex, this.time);
    this.glbProps = new GroveGlbProps(this.world3d, groveHeight);
    this.pickables.push(...this.props.pickables);
    this.lamps = new LampPool(this.world3d, GROVE3D.nightLamps);
    this.village = new Village(this.world3d, this.tex, groveHeight);
    this.villageSquare = new VillageSquare(this.world3d, this.tex, groveHeight, this.pickables);
    this.weather = new GroveWeather(this.scene, this.world3d);
    this.puddles = new GrovePuddles(this.world3d, groveHeight);
    this.ambient = new AmbientLife3d(this.scene);
    this.regionLife = new RegionLife3d(this.scene);
    this.regionMarks = new RegionMarks3d(this.scene);
    this.water = buildGroveWater(this.world3d);
    this.actors = new Actors(this.scene);
    this.freezer = freezeWanted()
      ? new StaticFreezer(
          this.scene,
          (o) => o === this.actors.group || o === this.glbProps.group,
          2000,
          new URLSearchParams(location.search).has('debug'),
        )
      : null;
    // Lane A r8: the idle looks' bursts (puddle splashes, fireflies, a harrumph's puff).
    this.actors.beatBurst = (kind, x, z) =>
      this.bursts.burst(
        kind === 'note' ? 'sparkle' : kind,
        new THREE.Vector3(x, standHeight(x, z) + (kind === 'dust' ? 0.05 : 0.9), z),
        kind === 'dust' ? 5 : 2,
        { spread: kind === 'sparkle' ? 0.9 : 0.3, speed: 0.5, rise: 0.4, lifeMs: 700 },
        this.lastMs,
      );
    // Compile against the composer's target: the game draws into it (linear, no tone
    // mapping), and programs compiled for the canvas would not be the ones it uses.
    // A rig compiles for the light set it is shown in and for every set already linked,
    // so walking into the Hollow Below with it does not stall either.
    this.actors.pool.compile = (o) => this.compilePiece(o);
    this.creatureLod.compile = this.actors.pool.compile;
    this.creatureLod.impostors = new CreatureImpostors(this.scene);
    // R0081: a hidden tab gives back the spare rigs and coarse surfaces (iOS kills hungry ones).
    document.addEventListener('visibilitychange', this.onHidden);
    const pool = this.actors.pool;
    this.creatureLod.low = {
      state: (key, res) => pool.lowState(key, res),
      surface: (key, part) => pool.lowSurface(key, part),
    };
    this.actors.ground = standHeight;
    // The lantern posts thin like trunks when in the way, and NPCs are drawn clear of them.
    for (const l of this.props.lanterns)
      this.crowns.addPillar(l.materials, l.foot, l.height, READ3D.post.r);
    this.actors.crowdOptions = {
      posts: this.props.lanterns.map((l) => ({ x: l.x, z: l.z })),
      holds: this.staging.holds,
      faces: this.staging.faces,
      walking: this.staging.walking,
      // An exclusive stage draws only its cast (campaign graphics C3, C4).
      only: () => (this.staging.exclusive || LOOK_STATE.tale ? this.staging.castIds : null),
    };
    this.bursts = new Bursts(this.scene);
    this.gearPop = new GearPop3D(this.scene);
    this.r9a = new HollowR9a3D(this.scene);
    /* Lane E r9 */ this.actors.sigFx = new SignatureFx(this.bursts);
    /* Lane E r10 */ this.actors.cryFx = new CryTears(this.bursts);
    // The garden's and the story's buildings wear the Grove's building kit (bug 15).
    useBuildingKit(this.tex);
    this.garden = new Garden(this.world3d);
    this.hollow = new Hollow(this.scene, this.tex, this.sky);
    this.halo = new Halo(this.scene);
    // Underground: a plain dark floor, until the Hollow gets its own 3D rooms.
    this.dungeonFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80),
      new THREE.MeshStandardMaterial({ color: '#2a2630', roughness: 0.95 }),
    );
    this.dungeonFloor.rotation.x = -Math.PI / 2;
    this.dungeonFloor.receiveShadow = true;
    this.dungeonFloor.visible = false;
    this.dungeonFloor.userData.pick = { kind: 'ground', id: 'ground' };
    this.scene.add(this.dungeonFloor);
    this.pickables.push(this.dungeonFloor);
    this.regions = new RegionHost3d(this.scene, (o) => this.compileRegion(o));
    this.visit = new VisitSet(this.scene, this.tex, this.pickables);
    this.story = new StorySets(this.scene, this.tex, this.pickables);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.dof = DofPass.install(this.composer, this.camera);
    this.clamp = new ShaderPass(CLAMP);
    this.clamp.enabled = false;
    this.composer.addPass(this.clamp);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.35, 0.4, BLOOM_THRESHOLD);
    this.bloom.enabled = false;
    this.composer.addPass(this.bloom);
    // Underground, bloom is the last effect shed before the render scale (`cave-shed.ts`).
    caveShed.register({
      name: 'bloom',
      apply: (shed) => {
        this.bloomShed = shed;
        this.bloom.enabled = this.bloomWanted && this.cpuApplied < 2 && !shed;
        this.clamp.enabled = this.bloom.enabled;
      },
    });
    // Tone mapping, the sRGB encode and the grade in one draw (they were three).
    this.grade = new FinishPass(GRADE_SATURATION);
    this.composer.addPass(this.grade);
    this.smaa = new SMAAPass();
    this.composer.addPass(this.smaa);
    // TECH-52: the Grove's shed list (particles, shadow redraw rate, SMAA, bloom, shadows).
    this.groveShed.register({
      name: 'shadowRate',
      apply: (shed) => (this.shadowRateShed = shed),
    });
    this.groveShed.register({
      name: 'smaa',
      apply: (shed) => (this.smaa.enabled = this.tierFx.smaa && !shed),
    });
    for (const name of ['particles', 'bloom', 'shadows'] as const) {
      this.groveShed.register({
        name,
        apply: (shed) => {
          if (name === 'particles') this.particlesShed = shed;
          else if (name === 'bloom') this.groveBloomShed = shed;
          else this.shadowShed = shed;
          this.dayDirty = true;
        },
      });
    }
    this.buildings3d = new StageBuildings3d(this.pickables, () => this.garden.buildings());
    this.buildings3d.discover();
    this.dressings.build({
      scene: this.scene,
      world3d: this.world3d,
      tex: this.tex,
      pickables: this.pickables,
      lamps: this.dressLamps,
      lampsOn: () => this.lampsOn,
      reduceMotion: () => this.reduceMotion,
      time: this.time,
      compile: (o) => this.compilePiece(o),
      buildings: this.buildings3d,
      camera: this.camera,
      safeRect,
    });
  }

  /** The painted surfaces and the creature pool, shared with the Full 3D minigames (G17). */
  get sharedTex(): Tex {
    return this.tex;
  }

  get pool(): CreaturePool {
    return this.actors.pool;
  }

  /** What the debug panel reads: the backing-store size, at the device's ratio. */
  get currentSize(): TargetSize {
    return this.size;
  }

  /** The camera the input casts rays from, with the orbit's yaw for key directions. */
  cameraRig(orbit: OrbitCamera): { readonly currentYaw: number; readonly camera: THREE.Camera } {
    const cam = this.camera;
    // Keys move the Keeper relative to the view on screen, framed shots included.
    const offset = () => this.yawOffset;
    return {
      get currentYaw() {
        return orbit.currentYaw + offset();
      },
      camera: cam,
    };
  }

  picker(canvas: HTMLCanvasElement): Picker {
    return new Picker3d(canvas, () => (this.location === 'grove' ? standHeight : () => 0));
  }

  lanternStates(): Array<{ id: string; x: number; z: number; lit: boolean }> {
    return this.props.lanterns.map((l) => ({
      id: l.id,
      x: l.x,
      z: l.z,
      lit: this.lampsOn || this.lit.has(l.id),
    }));
  }

  setLit(ids: Set<string>): void {
    this.lit = ids;
  }

  setDungeon(f: Floor | null, depth = 1): void {
    this.floor = f;
    this.hollow.set(f, depth);
    this.actors.floor = f;
    // A new floor may sit in a new depth band: relight now, not at the next daylight tick.
    if (this.dayArgs && this.location === 'dungeon') this.setDaylight(...this.dayArgs);
  }

  setDaylight(
    hour: number,
    d: Daylight,
    place: Location,
    weather: WeatherKind,
    particles: Particles,
  ): void {
    this.dayArgs = [hour, d, place, weather, particles];
    // A story scene that names its hour is lit at it (render/scene-stage.ts: stage.hour,
    // else its narration); the clock resumes after. Caves have no sky to stage.
    // R0412: photo mode's time-of-day slider, when no scene names its own hour.
    const staged = this.staging.hour ?? this.photoHour;
    if (staged !== null) {
      hour = staged;
      d = daylightAt(staged);
    }
    this.drawnDay = d;
    const grove = place === 'grove';
    this.location = place;
    this.actors.location = place;
    // An exclusive stage (campaign graphics C3, C4) hides the Grove's whole world.
    this.world3d.visible = grove && !this.staging.exclusive;
    // A neighbour's Grove and the two story places get their dressed sets; anywhere else
    // off the home ground keeps the plain floor.
    const visiting = place.startsWith('visit:') ? place.slice('visit:'.length) : null;
    this.visit.show(visiting, this.tex);
    this.story.show(place);
    // An act's camp and fields are a Hollow floor under the open sky (lane B, R0147).
    const cave = (place === 'dungeon' && !openSky(this.floor)) || place === 'hollow';
    this.dungeonFloor.visible =
      !grove &&
      !visiting &&
      !this.story.showing &&
      !(place === 'dungeon' && this.floor) &&
      !place.startsWith('region:');
    this.actors.ground = grove ? standHeight : regionGround(place);
    // R0094: a drawn region wears its own sky (rain, snow, fog), the Grove's sim weather aside.
    const reg = place.startsWith('region:');
    this.sky.set(hour, d, grove || reg ? weather : 'clear', this.camTarget);
    if (reg && this.regionSky.fog > 0) {
      this.sky.fog.density *= 1 + this.regionSky.fog * 3;
      this.sky.fog.color.lerp(FOG_WHITE, this.regionSky.fog * 0.7);
    }
    // Underground there is no sky: a mid-tone vault, a cool fill, the torches.
    this.sky.sky.visible = !cave;
    // R0190: an act's caves wear its look over the depth band, and tint the Keeper's lamp.
    const band =
      place === 'dungeon'
        ? bandForFloor(this.floor, this.lastWorld?.dungeon?.depth ?? 1)
        : bandFor(1);
    this.hollow.lamps.keeperColor.set(
      (place === 'dungeon' && actLookOf(this.floor)?.lamp) || GROVE3D.cave.light.keeper.color,
    );
    if (cave) {
      // The cave light rig (Hollow recommendations items 2, 3, 8 and 21): the floor's depth
      // band colours a cool-over-warm fill, a coloured key and a mid-tone fog the distance
      // fades into, never black. Deeper floors dim, down to `depthFloor` of full.
      const light = place === 'dungeon' ? this.hollow.light : 0.6;
      const c = GROVE3D.cave.light;
      const k = c.depthFloor + (1 - c.depthFloor) * light;
      this.caveBg.set(band.background);
      this.scene.background = this.caveBg;
      this.scene.environmentIntensity = c.env * k;
      this.sky.sun.intensity = c.key * k;
      this.sky.sun.color.set(band.key);
      this.sky.hemi.intensity = c.hemi * k;
      this.sky.hemi.color.set(band.hemiSky);
      this.sky.hemi.groundColor.set(band.hemiGround);
      this.sky.fog.color.set(band.background);
      this.sky.fog.density = c.fogDensity;
      this.hollow.lamps.torchColor.set(band.torch);
    }
    // Underground the governor sheds the cave list before any sharpness; above ground the
    // Grove's own list (TECH-52), against the governor's own targets.
    this.shedCave = cave;
    if (cave) this.governor.setShedSteps(caveShed.steps, 'cave');
    else
      this.governor.setShedSteps(
        this.groveShed.steps,
        'grove',
        GROVE3D.governor,
        this.groveShedStart,
      );
    caveShed.apply(cave ? this.governor.shedLevel : 0);
    this.groveShed.apply(cave ? 0 : this.governor.shedLevel);
    this.dayDirty = false;
    // The creatures keep their contact shadows; the cave's sun shadow was a second draw of
    // every caster (about 150 calls in the great chamber) for a key light no one can see.
    // TECH-52: above ground the shed list's last step clears it the same way.
    const shadowOff = (cave && !GROVE3D.cave.light.sunShadow) || (!cave && this.shadowShed);
    if (shadowOff !== this.caveShadowOff) {
      this.caveShadowOff = shadowOff;
      this.caveShadowCleared = false;
      const layers = this.sky.sun.shadow.camera.layers;
      if (shadowOff) this.sunShadowMask = layers.mask;
      layers.mask = shadowOff ? 1 << EMPTY_LAYER : this.sunShadowMask;
    }
    if (!cave) {
      this.scene.background = null;
      this.sky.hemi.groundColor.copy(this.hemiGround);
    }
    const elevation = this.sky.elevationDeg;
    // Bloom at dusk and night above ground, and always underground, whatever the hour (item
    // 3). The governor may still hold it off on a device short of CPU (`governRenderScale`).
    const c = GROVE3D.cave.light;
    // TECH-52: a tier without bloom never wakes it; the Grove's shed list may hold it off.
    this.bloomWanted =
      (cave || elevation < GROVE3D.bloomBelowDeg) &&
      this.tierFx.bloom &&
      (cave || !this.groveBloomShed);
    this.bloom.enabled = this.bloomWanted && this.cpuApplied < 2 && !this.bloomShed;
    this.clamp.enabled = this.bloom.enabled;
    this.bloom.strength = cave ? c.bloom : elevation < -2 ? 0.25 : 0.35;
    this.bloom.threshold = cave ? c.bloomThreshold : BLOOM_THRESHOLD;
    this.renderer.toneMappingExposure = cave
      ? c.exposure
      : elevation < -2
        ? 0.6
        : elevation < GROVE3D.bloomBelowDeg
          ? 0.75
          : 0.68;
    this.grade.uniforms.uTint!.value.set(
      cave
        ? band.grade
        : elevation < -2
          ? '#c8d4ff'
          : elevation < GROVE3D.bloomBelowDeg
            ? '#fff2e2'
            : '#ffffff',
    );
    // Under rock: a stronger radial vignette and a darker top edge (item 21).
    const a = GROVE3D.cave.atmos;
    this.grade.uniforms.uVignette!.value = cave ? a.vignette : a.groundVignette;
    this.grade.uniforms.uTop!.value = cave ? a.top : 0;
    this.grade.uniforms.uTopFrom!.value = a.topFrom;
    // The Sun and Moon Groves are recolours, as in the pixel mode (cream and lavender on
    // the lit materials); here a grade over the whole frame. Corvin's rows are drained.
    // The Sun and Moon tints shift hue and keep luminance, held back on the grass (M15).
    const hue =
      grove && !this.staging.exclusive && this.groveKind === 'sun'
        ? GROVE3D.groveTint.sun
        : grove && !this.staging.exclusive && this.groveKind === 'moon'
          ? GROVE3D.groveTint.moon
          : '#ffffff';
    (this.grade.uniforms.uHue!.value as THREE.Color).set(hue);
    if (place === 'corvin')
      (this.grade.uniforms.uTint!.value as THREE.Color).multiply(
        new THREE.Color(GROVE3D.groveTint.corvin),
      );
    // Lamps come on with the pixel scene's rule: dusk, night, or a lit campaign lantern.
    this.lampsOn = d.lanterns || d.darkness > 0.5;
    // The glass glows on every lit lamp; the few point lights go to the nearest (`update`).
    const sources: LampSource[] = [];
    const at = (p: THREE.Vector3) => ({ x: p.x, y: p.y, z: p.z });
    for (const l of this.props.lanterns) {
      const on = this.lampsOn || this.lit.has(l.id);
      l.glass.emissiveIntensity = on ? 2.2 : 0;
      if (on)
        sources.push({ ...at(l.light), color: '#ffb347', intensity: 5, distance: 10, decay: 1.4 });
    }
    this.props.windows.material.emissiveIntensity = this.lampsOn ? 2.5 : 0;
    // The pools of lamplight on the ground come with the lamps (one additive mesh).
    this.props.spills.visible = this.lampsOn;
    (this.props.spills.material as THREE.MeshBasicMaterial).opacity = d.darkness > 0.5 ? 0.7 : 0.45;
    if (this.lampsOn) {
      for (const w of this.props.windows.lights)
        sources.push({ ...at(w), color: '#ffb347', intensity: 4, distance: 9, decay: 1.6 });
    }
    this.lampSources = sources;
    // TECH-52: the tier's light particles, or the Grove's first shed step.
    const light = this.tierFx.particles === 'light' || (!cave && this.particlesShed);
    this.weather.intensity = reg ? this.regionSky.intensity : null;
    this.weather.set(
      grove,
      place,
      weather,
      d,
      light && particles === 'full' ? 'light' : particles,
      reg,
    );
    // Rain cools the grade a touch (it used to grey it to a wash; art pass 2) and snow
    // brightens and cools it, as the pixel post pass.
    const wet = (grove || reg) && weather === 'rain';
    this.grade.uniforms.uSaturation!.value = wet ? GROVE3D.rain.saturation : GRADE_SATURATION;
    if (wet)
      (this.grade.uniforms.uTint!.value as THREE.Color).multiply(
        new THREE.Color(...GROVE3D.rain.tint),
      );
    else if (grove && weather === 'snow')
      (this.grade.uniforms.uTint!.value as THREE.Color).multiply(new THREE.Color(1.04, 1.06, 1.12));
  }

  snapshot(world: World): void {
    this.actors.snapshot(world);
  }

  snapshotKeeper(world: World): void {
    this.actors.snapshotKeeper(world);
  }

  set keeperAlpha(a: number | null) {
    this.actors.keeperAlpha = a;
  }

  keeperDrawPos(world: World, alpha: number): Vec2 {
    return this.actors.keeperDrawPos(world, alpha);
  }

  /**
   * Sim events, by the pixel view's `burstFor`: leaves from a shaken tree, dust where a
   * Nubbin lands, sparkles for a hatch, an evolution, a rebirth, Eternal, a cocoon and a
   * find, hearts for love, crumbs for a meal; the squash and pop; the shake; and reaction
   * bubbles. Heights are fractions of the body (feet to head), since 3D Nubbins vary.
   */
  onEvents(events: SimEvent[]): void {
    const ground = this.location === 'grove' ? standHeight : () => 0;
    const now = this.lastMs;
    const b = this.bursts;
    /** A point up a Nubbin's body: 0 at the feet, 1 at the head. */
    const up = (id: string, k: number): THREE.Vector3 | null => {
      const s = this.actors.nubbinSpot(id);
      return s ? s.feet.lerp(s.head, k) : null;
    };
    for (const e of events) {
      if (e.kind === 'travelled') this.travelCut = true;
      // R0157 (lane B r10): a beaten pack poofs and runs home (`foe-poof-3d.ts`).
      if (e.kind === 'packBeaten') POOF3D.heardBeaten(e.packId, e, now);
      // R0025 (lane A r10): a splash-down puffs: a cloud over the water, sparkles ashore.
      if (e.kind === 'keeperPoofed') {
        if (this.reduceMotion) continue;
        const n = KEEPER_POOF.puffs;
        const life = KEEPER_POOF.cloudMs;
        const from = new THREE.Vector3(e.from.x, WATER_LEVEL + 0.25, e.from.z);
        b.burst('dust', from, n, { spread: 0.4, speed: 0.7, rise: 0.4, lifeMs: life }, now);
        const to = new THREE.Vector3(e.to.x, ground(e.to.x, e.to.z) + 0.4, e.to.z);
        b.burst('sparkle', to, n, { spread: 0.3, speed: 0.5, rise: 0.3, lifeMs: life }, now);
        continue;
      }
      if (e.kind === 'partnerPopped') {
        // R0048: a small pop where the lost partner left, sparkles where it lands.
        if (this.reduceMotion) continue;
        const from = new THREE.Vector3(e.from.x, ground(e.from.x, e.from.z) + 0.3, e.from.z);
        b.burst('dust', from, 5, { spread: 0.3, speed: 0.5, rise: 0.3, lifeMs: 450 }, now);
        const to = new THREE.Vector3(e.to.x, ground(e.to.x, e.to.z) + 0.4, e.to.z);
        b.burst('sparkle', to, 4, { spread: 0.2, speed: 0.3, rise: 0.3, lifeMs: 450 }, now);
        continue;
      }
      if (e.kind === 'gearFound') this.gearPop.push(e.item.rarity, now);
      if (e.kind === 'portalReturned') this.r9a.portalReturned(now);
      if (FOCUS_EVENTS.has(e.kind) && 'nubbinId' in e && this.location !== 'dungeon')
        this.focus = { id: e.nubbinId, untilMs: now + READ3D.focus.ms };
      // The Keeper's landing nods the camera a touch (MOVE-23), never under reduced motion.
      if (e.kind === 'keeperLanded' && !this.reduceMotion) this.landDipAt = now;
      if (e.kind === 'keeperLanded' || e.kind === 'keeperJumped') {
        // MOVE-21: the body squashes on landing; a ring of dust (or, for a double jump, a
        // puff of sparkles) at the feet. Reduced motion keeps the frames, drops the bits.
        if (e.kind === 'keeperLanded') this.actors.keeperLanded(now, e.fall);
        if (this.reduceMotion || (e.kind === 'keeperJumped' && !e.air)) continue;
        const p = this.actors.keeperPosition();
        const at = new THREE.Vector3(p.x, this.actors.keeperFeetY() + 0.05, p.z);
        const fx = KEEPER_JUMP_FX;
        if (e.kind === 'keeperLanded')
          b.burst(
            'dust',
            at,
            fx.ringQuads,
            { spread: 0.35, speed: 1.1, rise: 0.15, lifeMs: fx.ringMs },
            now,
          );
        else
          b.burst(
            'sparkle',
            at,
            fx.airSparkles,
            { spread: 0.25, speed: 0.5, rise: -0.3, lifeMs: 420 },
            now,
          );

        continue;
      }
      // R0551 (lane A r8): a pet and a throw's landing play out by personality.
      if (e.kind === 'petted' || e.kind === 'landed')
        this.actors.handledBeat(e.nubbinId, e.kind, now);
      // R0299 (lane E r10): a throw into a trunk splats flat against it.
      if (e.kind === 'bonked' && e.thrown) this.actors.pop(e.nubbinId, 'splat', now);
      if (e.kind === 'landed') this.actors.pop(e.nubbinId, 'squash', now);
      else if (e.kind === 'hatched' || e.kind === 'evolved' || e.kind === 'reborn')
        this.actors.pop(e.nubbinId, 'pop', now);
      if (e.kind === 'dungeonFound' || e.kind === 'chestOpened') {
        const p =
          e.kind === 'dungeonFound' && e.by
            ? this.actors.nubbinPosition(e.by)
            : this.actors.keeperPosition();
        if (p) this.sparkle(p.x, p.z);
        continue;
      }
      if (e.kind === 'treeShaken') {
        const tree = this.treeAt.get(e.treeId);
        if (!tree) continue;
        const at = new THREE.Vector3(tree.x, ground(tree.x, tree.z) + GROVE3D.treeCrown, tree.z);
        const o = { spread: 1.4, speed: 0.6, rise: -0.2, lifeMs: 4000 };
        this.bursts.burst('leaf', at, 10, o, this.lastMs);
        this.bursts.burst('petal', at, 4, { ...o, spread: 1.2, speed: 0.5 }, this.lastMs);
        this.pendingShake = Math.max(this.pendingShake, GROVE3D.shake.tree);
      } else if (e.kind === 'strayFed' && e.ok && e.pos) {
        // R0326: a fed stray goes shy-delighted: a small ring of hearts where it stood.
        const at = new THREE.Vector3(e.pos.x, ground(e.pos.x, e.pos.z) + 0.7, e.pos.z);
        this.bursts.burst(
          'heart',
          at,
          5,
          { spread: 0.35, speed: 0.1, rise: 0.6, lifeMs: 1200 },
          this.lastMs,
        );
      } else if (e.kind === 'landed') {
        const p = this.actors.nubbinPosition(e.nubbinId);
        if (!p) continue;
        const at = new THREE.Vector3(p.x, ground(p.x, p.z) + 0.05, p.z);
        this.bursts.burst(
          'dust',
          at,
          8,
          { spread: 0.3, speed: 1.4, rise: 0.6, lifeMs: 600 },
          this.lastMs,
        );
        this.pendingShake = Math.max(this.pendingShake, GROVE3D.shake.landed);
      } else if (e.kind === 'fruitTaste') {
        // R0536 (lane A r8): a favourite or disliked fruit plays its own beat.
        this.actors.tasteBeat(e.nubbinId, e.taste, this.lastMs);
      } else if (e.kind === 'highFiveRefused') {
        // R0532 (lane A r8): a grumpy refusal huffs.
        this.actors.react(e.nubbinId, 'puff', this.lastMs + UI.bubbleMs);
      } else if (e.kind === 'interacted') {
        // FUN-09 (lane E): each pet action plays its own beat.
        this.actors.petBeat(e.nubbinId, e.action, e.ok, this.lastMs);
      } else if (e.kind === 'reaction') {
        this.actors.react(
          e.nubbinId,
          e.calm ? 'star' : bubbleFor(e.reaction),
          this.lastMs + UI.bubbleMs,
        );
        const head = up(e.nubbinId, 1.05);
        if (!head) continue;
        if (e.reaction === 'love')
          b.burst('heart', head, 3, { spread: 0.3, speed: 0.1, rise: 0.6, lifeMs: 1100 }, now);
        else if (e.reaction === 'dizzy')
          b.burst('sparkle', head.setY(head.y + 0.2), 3, BURST.dizzy, now);
      } else if (e.kind === 'hatched' || e.kind === 'reborn' || e.kind === 'speciesGrew') {
        const at = up(e.nubbinId, 0.4);
        if (at) b.burst('sparkle', at, 14, BURST.hatch, now);
      } else if (e.kind === 'evolved' || e.kind === 'secondEvolved') {
        const at = up(e.nubbinId, 0.5);
        if (!at) continue;
        b.burst('sparkle', at, 24, BURST.evolve, now);
        b.burst('petal', at.setY(at.y + 0.4), 8, BURST.evolvePetals, now);
      } else if (e.kind === 'eternal') {
        const at = up(e.nubbinId, 0.3);
        if (at) b.burst('sparkle', at, 40, BURST.eternal, now);
      } else if (e.kind === 'cocoonStarted') {
        const at = up(e.nubbinId, 0.4);
        if (at) b.burst('sparkle', at, 8, BURST.cocoon, now);
      } else if (e.kind === 'ate') {
        const at = up(e.nubbinId, 0.6);
        if (at) b.burst('crumb', at, 4, BURST.crumbs, now);
      } else if (e.kind === 'collected') {
        const at = this.actors.itemPosition(e.itemId);
        if (at) b.burst('sparkle', at.setY(at.y + 0.3), 5, BURST.collected, now);
      } else if (e.kind === 'eggShaken') {
        const at = up(e.nubbinId, 0);
        if (at) b.burst('dust', at.setY(at.y + 0.05), 2, BURST.eggDust, now);
      }
    }
  }

  setHighlight(hit: { kind: string; id: string } | null): void {
    const key = hit ? `${hit.kind}:${hit.id}` : '';
    if (key === this.highlightKey) return;
    this.highlightKey = key;
    if (!hit || hit.kind === 'ground') {
      this.halo.show('', []);
      this.actors.setHighlight(null);
      return;
    }
    const { kind, id } = hit;
    // Still props (buildings, lanterns, decor, trees) get the pixel view's rim; everything
    // else gets the ground ring, which follows it.
    const parts = this.pickables.filter((o) => {
      const p = o.userData.pick as { kind: string; id: string } | undefined;
      return p?.kind === kind && p.id === id && o.visible && o !== this.terrain.mesh;
    });
    if (parts.length) {
      this.world3d.traverse((o) => {
        const h = o.userData.halo as { kind: string; id: string } | undefined;
        if (h?.kind === kind && h.id === id) parts.push(o);
      });
      this.halo.show(key, parts);
      this.actors.setHighlight(null);
      return;
    }
    this.halo.show('', []);
    this.actors.setHighlight(hit, () => this.garden.spot(kind, id) ?? this.hollow.spot(kind, id));
  }

  sparkle(x: number, z: number, y = 0.4): void {
    this.actors.sparkle(x, z, y, this.lastMs);
  }

  /**
   * A snapshot of a Nubbin in the 3D Grove for photo mode (review 2026-10-21, bug 19): the
   * camera steps in to frame it, one frame is drawn and copied out of the canvas in the same
   * task (so no preserved drawing buffer is needed), and the view is put back and drawn
   * again. `w` × `h` is the picture's size and shape; null when the Nubbin is not drawn.
   */
  portrait(id: string, w: number, h: number): HTMLCanvasElement | null {
    const spot = this.actors.nubbinSpot(id);
    if (!spot || !this.compiled) return null;
    const cam = this.camera;
    const pos = cam.position.clone();
    const quat = cam.quaternion.clone();
    const look = spot.feet.clone().lerp(spot.head, 0.75);
    const tall = Math.max(0.5, spot.head.y - spot.feet.y);
    // From the side the view already looks from, a little above, close enough that the
    // Nubbin fills the middle of the picture.
    // From in front of its face, turned a little toward where the view already looks
    // from, so the picture shows the Nubbin and not its back.
    const side = pos.clone().sub(look).setY(0);
    if (side.lengthSq() < 1e-6) side.set(0, 0, 1);
    side.normalize();
    const front = this.actors.nubbinFront(id);
    const dir = front ? front.multiplyScalar(2).add(side).normalize() : side;
    const dist = tall * 4.5 + 2;
    cam.position
      .copy(look)
      .addScaledVector(dir, dist)
      .setY(look.y + dist * 0.45);
    cam.lookAt(look);
    this.composer.render();
    const src = this.renderer.domElement;
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    if (ctx) {
      // The middle of the frame at the picture's shape.
      const k = Math.min(src.width / w, src.height / h);
      const sw = w * k;
      const sh = h * k;
      ctx.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, w, h);
    }
    cam.position.copy(pos);
    cam.quaternion.copy(quat);
    this.composer.render();
    return ctx ? out : null;
  }

  /* Lane E r9 */
  /**
   * R0441: the "With me" selfie, the Keeper from in front with the Nubbin in its arms (the
   * carry pose), framed from the chest up, in the same one-frame way as `portrait`.
   */
  selfie(w: number, h: number): HTMLCanvasElement | null {
    const spot = this.actors.keeperSpot();
    if (!spot || !this.compiled) return null;
    const cam = this.camera;
    const pos = cam.position.clone();
    const quat = cam.quaternion.clone();
    const look = spot.feet.clone().lerp(spot.head, 0.62);
    const tall = Math.max(0.8, spot.head.y - spot.feet.y);
    const side = pos.clone().sub(look).setY(0);
    if (side.lengthSq() < 1e-6) side.set(0, 0, 1);
    side.normalize();
    const dir = spot.front ? spot.front.clone().multiplyScalar(3).add(side).normalize() : side;
    const dist = tall * 2.4 + 1.2;
    cam.position
      .copy(look)
      .addScaledVector(dir, dist)
      .setY(look.y + dist * 0.2);
    cam.lookAt(look);
    this.composer.render();
    const src = this.renderer.domElement;
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    if (ctx) {
      const k = Math.min(src.width / w, src.height / h);
      const sw = w * k;
      const sh = h * k;
      ctx.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, w, h);
    }
    cam.position.copy(pos);
    cam.quaternion.copy(quat);
    this.composer.render();
    return ctx ? out : null;
  }

  /* R0412 (LOOK-56): the photo mode's hooks; the state lives in `ui/photo-3d.ts`. */
  /** The free photo camera, laid over the Grove's each frame while set. */
  photo: PhotoCam | null = null;
  /** The posed subjects, drawn while `photo` is set. */
  photoSubjects = new Map<string, PhotoSubject>();
  private photoHour: number | null = null;
  private turntableKit: Turntable | null = null;

  /** Where a Nubbin stands and its head, for framing (null when it is not drawn). */
  photoSpot(id: string): { feet: THREE.Vector3; head: THREE.Vector3 } | null {
    return this.actors.nubbinSpot(id);
  }

  /** The Grove camera's orbit yaw and its look point, for the photo camera to start from. */
  photoStart(): { yaw: number; target: THREE.Vector3 } {
    const d = this.camera.position.clone().sub(this.camTarget);
    return { yaw: Math.atan2(d.x, d.z), target: this.camTarget.clone() };
  }

  /** Ground height in the place shown. */
  groundAt(x: number, z: number): number {
    return this.location === 'grove' ? standHeight(x, z) : 0;
  }

  get dofAvailable(): boolean {
    return this.dof.available;
  }

  /** Light the view at `hour` (0–24) while photo mode holds it; null gives the clock back. */
  setPhotoHour(hour: number | null): void {
    if (hour === this.photoHour) return;
    this.photoHour = hour;
    if (this.dayArgs) this.setDaylight(...this.dayArgs);
  }

  /** Creature outlines on or off for photo mode; null hands them back to the governor. */
  setPhotoOutlines(on: boolean | null): void {
    setOutlines(on ?? this.cpuApplied < 1);
  }

  /**
   * The photo: one frame drawn at `scale` device pixels per CSS pixel (2× by default, the
   * longer side capped), copied out in the same task, then the canvas put back at its own
   * ratio and drawn again, as `portrait` does.
   */
  photoShot(scale: number, maxSide: number): HTMLCanvasElement | null {
    if (!this.compiled) return null;
    const css = this.renderer.getSize(new THREE.Vector2());
    const k = Math.min(scale, maxSide / Math.max(1, css.x, css.y));
    const was = this.renderer.getPixelRatio();
    this.renderer.setPixelRatio(k);
    this.composer.setPixelRatio(k);
    let out: HTMLCanvasElement | null;
    try {
      this.composer.render();
      const src = this.renderer.domElement;
      out = document.createElement('canvas');
      out.width = src.width;
      out.height = src.height;
      const ctx = out.getContext('2d');
      if (ctx) ctx.drawImage(src, 0, 0);
      else out = null;
    } finally {
      this.renderer.setPixelRatio(was);
      this.composer.setPixelRatio(was);
      this.composerRatio.set(this.composer, was);
      this.composer.render();
    }
    return out;
  }

  /**
   * R0411: the collection book's 3D figure: a strip of `TURNTABLE3D.frames` angles drawn
   * offscreen once per look and cached (`turntable-3d.ts`), never per frame.
   */
  turntable(n: Nubbin): Promise<HTMLCanvasElement | null> {
    this.turntableKit ??= new Turntable(this.renderer, this.actors.pool);
    return this.turntableKit.strip(n);
  }

  /** Creatures under a screen point (NDC), nearest first. */
  pick(ndcX: number, ndcY: number): Pick3d | null {
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const ray = this.raycaster.ray;
    const hits = [
      this.actors.pick(ray),
      this.garden.pick(ray),
      this.hollow.pick(ray, this.lastWorld?.dungeon ?? null),
    ].filter((h): h is NonNullable<typeof h> => !!h);
    hits.sort((a, b) => a.d - b.d);
    const h = hits[0];
    return h ? { kind: h.kind, id: h.id } : null;
  }

  /**
   * The sculpt grid for this device, as the torso resolution the save picked
   * (`settings.sculptRes`); every surface scales by the same share of its authored grid.
   * Set before the first `update`, which starts the build.
   */
  setSculptRes(res: number): void {
    this.actors.pool.quality = qualityForRes(res);
    this.tier = tierForRes(res);
    this.actors.pool.spareCap = WORLD_MEM.poolSpares[this.tier];
    this.actors.pool.lookCap = POOL_LOOKS[this.tier]; // R0456 (lane D r10)
    this.creatureLod.fullTrisCap = WORLD_LOD.creature.fullTris[this.tier];
    // Round 5: a phone draws a narrower sun shadow box (a portrait view is narrow, and every
    // caster inside the box is drawn again into the shadow map).
    const sc = this.sky.sun.shadow.camera;
    const half = WORLD_LOD.shadowHalf[this.tier];
    sc.left = sc.bottom = -half;
    sc.right = sc.top = half;
    // And a shallower one: the sun sits 60 u out (`sky.ts`), so casters far beyond the Keeper
    // only throw shadows farther still, outside the box.
    sc.far = WORLD_LOD.shadowFar[this.tier];
    // Casters more than 60 - near units up-sun of the Keeper (a low sun reaches far) only matter
    // for the longest evening shadows; a phone leaves them out.
    sc.near = WORLD_LOD.shadowNear[this.tier];
    sc.updateProjectionMatrix();
    this.shadowMerge.enabled = SHADOW_MERGE.tiers[this.tier];
  }

  /** First run on a device: time a small march and pick the grid (see `sculpt-res.ts`). */
  pickSculptRes(): number {
    // Dev builds (and `?e2e` loads, for the perf harness) take `?sculptRes=64` so a desktop
    // probe can build what a phone would.
    const q = new URLSearchParams(location.search);
    const forced = import.meta.env.DEV || q.has('e2e') ? Number(q.get('sculptRes')) : 0;
    return forced > 0 ? forced : pickSculptRes();
  }

  /** Start the opening creatures before the first frame (the frame builds the trees too). */
  prewarm(world: World): void {
    this.actors.warm(world);
  }

  /** How far the opening build has got, for the loading bar. */
  loadState(): { progress: number; done: boolean } {
    this.askedMs = performance.now();
    const a = this.actors.loadState();
    const done =
      a.done &&
      this.textures.done &&
      this.terrain.ready &&
      this.props.grass.ready &&
      this.sky.ready &&
      this.compiled;
    if (done) this.open();
    return {
      progress: a.progress * 0.8 + this.textures.progress * 0.15 + (this.compiled ? 0.05 : 0),
      done,
    };
  }

  /**
   * HOT-3: the veil is lifting (or lifted by its safety window). The crowd now builds at the
   * pool's one-rig-a-frame pace, and the other places' light sets link in the background, a
   * slice a frame: in the Grove the other half of the day first (HOT-2: the lamps coming on
   * must not stall), then the Hollow Below, then the plain set.
   */
  private open(): void {
    if (this.opened) return;
    this.opened = true;
    if (this.actors.pool.burst) this.actors.pool.loaded();
    const night = this.lamps.on;
    const order: LightSet[] = this.world3d.visible
      ? [night ? 'grove' : 'groveNight', 'cave', 'plain', night ? 'groveNight' : 'grove']
      : ['cave', 'plain', 'grove', 'groveNight'];
    for (const set of order) {
      // A set the opening frame linked already needs only the egg crack's line.
      if (this.warmed.has(set)) {
        if (set === 'grove' || set === 'groveNight') void this.queueAs(set, [crackWarmObject()]);
      } else void this.warm(set);
    }
  }

  /** Build the trees once the world is known, so taps reach the sim's tree ids. */
  private ensureTrees(world: World): void {
    if (this.treesBuilt) return;
    this.treesBuilt = true;
    for (const t of world.trees) this.treeAt.set(t.id, { x: t.pos.x, z: t.pos.z });
    const trees = buildGroveTrees(this.world3d, this.tex, world.trees, this.pickables, this.time);
    for (const t of trees) this.crowns.add(t);
    this.farTrees = new FarTrees(this.world3d, trees, this.time);
    this.shadowMerge.addLod(
      this.farTrees.lodMeshes,
      this.farTrees.standIns,
      this.farTrees.shadowCrown,
    );
    this.actors.warm(world);
  }

  /**
   * The shot this frame wants. A key moment: look mostly at the Nubbin, closer and lower,
   * from its side of the Keeper and a little off the line between them, so the Nubbin
   * stands in front and the Keeper beside it, never in the way; the turn is capped so the
   * view never swings round wholesale. A story scene: the Keeper and the speakers present,
   * the distance opening with how far apart they stand. Otherwise the player's orbit.
   */
  private shot(world: World, orbit: OrbitCamera): Shot {
    const base: Shot = {
      kind: 'orbit',
      x: orbit.target.x,
      z: orbit.target.z,
      yaw: orbit.currentYaw,
      pitchDeg: GROVE3D.pitchDeg,
      distance: orbit.survey
        ? WORLD_SURVEY.distance3d
        : (GROVE3D.distance[orbit.currentZoomIndex] ?? GROVE3D.distance[0]),
      points: [],
      lookUp: 0,
    };
    const f = READ3D.focus;
    const focus = this.focus;
    const subject =
      focus && this.lastMs < focus.untilMs && this.location !== 'dungeon'
        ? this.actors.nubbinPosition(focus.id)
        : null;
    if (!subject) this.focus = null;
    if (subject) {
      const k = orbit.target;
      const dx = subject.x - k.x;
      const dz = subject.z - k.z;
      let yaw = orbit.currentYaw;
      if (Math.hypot(dx, dz) > 0.3) {
        const line = Math.atan2(dx, dz);
        const turn = (a: number) => Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw));
        const a = turn(line + f.sideRad);
        const b = turn(line - f.sideRad);
        const d = Math.abs(a) < Math.abs(b) ? a : b;
        yaw += THREE.MathUtils.clamp(d, -f.maxTurnRad, f.maxTurnRad);
      }
      return {
        kind: 'focus',
        x: THREE.MathUtils.lerp(k.x, subject.x, f.towardSubject),
        z: THREE.MathUtils.lerp(k.z, subject.z, f.towardSubject),
        yaw,
        pitchDeg: f.pitchDeg,
        // A phone held upright frames the pair from further back, or one falls off the side.
        distance: Math.min(base.distance, f.distance * (this.camera.aspect < 1 ? 1.3 : 1)),
        points: [subject],
        // Looking a little over the Nubbin puts it low on screen, clear of the evolution
        // or hatch card the HUD shows in the middle.
        lookUp: f.lookUp,
      };
    }
    if (!this.staging.active) return base;
    return this.stageShot(world, base);
  }

  /**
   * A story scene's shot (H8): `two` (the default) frames the Keeper and the speakers;
   * `wide` stands back; `establish` dollies in to the wide shot over 2 s (a cut under
   * reduced motion); `close` frames the speaker on the near zoom; `over` looks past the
   * Keeper's shoulder at the speaker. `stage.shot.yaw` sets the side (radians, world).
   * The lift clear of the dialogue box is applied in `update`.
   */
  private stageShot(world: World, base: Shot): Shot {
    const st = this.staging;
    const kind = st.shotKind() ?? 'two';
    // H5: the push-in after the first line eases from the first shot (a cut under reduced
    // motion). The first shot is worked out first, so the pushed shot's facings stand.
    const first = st.stage.shot?.kind;
    const t =
      st.pushedMs !== null && first && first !== kind && !this.reduceMotion
        ? THREE.MathUtils.clamp((this.lastMs - st.pushedMs) / (STAGE2.pushS * 1000), 0, 1)
        : 1;
    let shot = this.stageShotFor(world, base, kind);
    // The shot held before the push is the one to ease from (its framing has changed since).
    if (st.pushedMs === null) this.prePush = shot;
    else if (t < 1 && this.prePush)
      shot = mixShot(this.prePush, shot, THREE.MathUtils.smootherstep(t, 0, 1));
    // K9: two speakers alternating cut to an over-the-shoulder of the listener, both cuts
    // from the same side of the pair's line (the 180-degree rule).
    const rv = STAGE4.reverse;
    const rev = st.reverse(world, base.yaw, rv.sideRad);
    const revKey = rev ? `${rev.speaker}|${rev.listener}` : '';
    if (revKey !== this.reverseKey) {
      this.reverseKey = revKey;
      this.reverseCut = true;
    }
    this.reverseYaw = rev ? rev.yaw : null;
    if (rev) {
      const s = READ3D.stage;
      shot = {
        ...shot,
        x: THREE.MathUtils.lerp(rev.from.x, rev.at.x, rv.toward),
        z: THREE.MathUtils.lerp(rev.from.z, rev.at.z, rv.toward),
        yaw: rev.yaw,
        distance: s.overDistance * (this.camera.aspect < 1 ? 1.25 : 1),
        pitchDeg: s.overPitchDeg,
        points: [rev.from, { ...rev.at, speaker: true }],
        fitted: false,
      };
    }
    // K15: a grave moment pushes in slowly over 2 s (straight to the end under reduced motion).
    if (st.grave && shot.kind === 'stage') {
      const g = STAGE4.grave;
      const t = this.reduceMotion
        ? 1
        : THREE.MathUtils.clamp((this.lastMs - st.startedMs) / (g.pushS * 1000), 0, 1);
      shot = {
        ...shot,
        distance:
          shot.distance * THREE.MathUtils.lerp(1, g.pushK, THREE.MathUtils.smootherstep(t, 0, 1)),
      };
    }
    // Review fix 3: whoever speaks the line on screen stands inside the HUD-safe area; a shot
    // that leaves them out is fitted again round its points and the speaker.
    const spk = this.speakerSpot(world);
    if (spk && shot.kind === 'stage' && !this.inSafe(shot, spk)) {
      const pts: FitPoint[] = [...shot.points, { ...spk, speaker: true }];
      const f = this.fitShot(pts, shot.yaw, shot.pitchDeg, (x, z) =>
        this.location === 'grove' ? standHeight(x, z) : 0,
      );
      shot = { ...shot, ...f, points: pts, fitted: true };
    }
    // A phone held upright: never pull out to the whole map, unless the shot is fitted.
    if (shot.kind === 'stage' && this.camera.aspect < 1 && !shot.fitted)
      shot.distance = Math.min(shot.distance, READ3D.stage.portraitMaxDistance);
    return shot;
  }

  /** Where whoever speaks the line on screen is drawn, or null (the narrator, the Keeper). */
  /** K21: how far the speaker stands from the lens (else the shot's focus point). */
  private dofFocus(world: World): number {
    const spk = this.speakerSpot(world);
    if (!spk) return this.camera.position.distanceTo(this.camTarget);
    const y = (this.location === 'grove' ? standHeight(spk.x, spk.z) : 0) + GROVE3D.lookHeight;
    return this.camera.position.distanceTo(this.dofSpot.set(spk.x, y, spk.z));
  }

  private speakerSpot(world: World): Vec2 | null {
    const who = this.staging.speaker;
    if (!who || who === 'narrator' || speaksAsKeeper(world, who, this.staging.stage)) return null;
    return this.staging.spotOf(world, who);
  }

  /** Whether `p` (feet and head) falls inside the HUD-safe area seen from `shot`. */
  private inSafe(shot: Shot, p: Vec2): boolean {
    const { rect, view } = this.safeArea();
    const cam = this.fitCam;
    cam.fov = this.camera.fov;
    cam.aspect = this.camera.aspect;
    cam.near = this.camera.near;
    cam.far = this.camera.far;
    cam.updateProjectionMatrix();
    const pitch = THREE.MathUtils.degToRad(shot.pitchDeg);
    const ground = (x: number, z: number) => (this.location === 'grove' ? standHeight(x, z) : 0);
    const ty = ground(shot.x, shot.z) + GROVE3D.lookHeight + shot.lookUp;
    let x = shot.x;
    let z = shot.z;
    if (!shot.fitted) {
      // The lift clear of the dialogue box that `update` applies.
      const visH = 2 * shot.distance * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
      const g = (READ3D.stage.boxLift * visH) / Math.max(0.2, Math.sin(pitch));
      x += Math.sin(shot.yaw) * g;
      z += Math.cos(shot.yaw) * g;
    }
    cam.position.set(
      x + Math.sin(shot.yaw) * Math.cos(pitch) * shot.distance,
      ty + Math.sin(pitch) * shot.distance,
      z + Math.cos(shot.yaw) * Math.cos(pitch) * shot.distance,
    );
    cam.lookAt(x, ty, z);
    cam.updateMatrixWorld();
    const x0 = ((rect.x - view.x) / view.w) * 2 - 1;
    const x1 = ((rect.x + rect.w - view.x) / view.w) * 2 - 1;
    const y1 = 1 - ((rect.y - view.y) / view.h) * 2;
    const y0 = 1 - ((rect.y + rect.h - view.y) / view.h) * 2;
    const g = ground(p.x, p.z);
    for (const h of [0.1, 1.6]) {
      const v = new THREE.Vector3(p.x, g + h, p.z).project(cam);
      if (v.z > 1 || v.x < x0 || v.x > x1 || v.y < y0 || v.y > y1) return false;
    }
    return true;
  }

  /** The HUD-safe rect and the view, read from the DOM at most four times a second. */
  private safeArea(): { rect: ScreenRect; view: ScreenRect } {
    if (!this.safe || this.lastMs - this.safe.atMs > 250 || this.lastMs < this.safe.atMs)
      this.safe = { atMs: this.lastMs, rect: safeRect(), view: viewRect() };
    return this.safe;
  }

  /**
   * H4, K3: the look point and distance that fit `points` inside the HUD-safe area at this
   * yaw and pitch (`fitShot3d` in fit-shot.ts, weighted). Kept while the points, the angles
   * and the safe area stay the same; the points it kept are on `fitKept` for the inspector.
   */
  private fitShot(
    points: FitPoint[],
    yaw: number,
    pitchDeg: number,
    ground: (x: number, z: number) => number,
  ): { x: number; z: number; distance: number } {
    const { rect, view } = this.safeArea();
    const safe = safeNdc(rect, view);
    const key = [
      ...points.map((p) => `${p.x.toFixed(2)},${p.z.toFixed(2)},${p.w ?? 1},${p.speaker ? 1 : 0}`),
      yaw.toFixed(3),
      pitchDeg,
      this.camera.aspect.toFixed(3),
      safe.sx0.toFixed(3),
      safe.sx1.toFixed(3),
      safe.sy0.toFixed(3),
      safe.sy1.toFixed(3),
    ].join('|');
    if (this.fitCache?.key === key) return this.fitCache;
    const f = fitShot3d(points, yaw, pitchDeg, this.camera, safe, ground, this.fitCam, view.h);
    this.fitCache = { key, x: f.x, z: f.z, distance: f.distance };
    this.fitKept = f.kept;
    return this.fitCache;
  }

  /**
   * Who a shot frames. On a phone held upright, a cast spread too wide for the capped
   * distance is narrowed: first without the Keeper (a two-shot on the speakers), then to
   * whoever speaks now and the one nearest them.
   */
  private framedPoints(world: World, points: Vec2[]): Vec2[] {
    if (this.camera.aspect >= 1 || points.length < 3) return points;
    const s = READ3D.stage;
    const fits = (pts: Vec2[]) => {
      const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
      const cz = pts.reduce((a, p) => a + p.z, 0) / pts.length;
      const spread = Math.max(...pts.map((p) => Math.hypot(p.x - cx, p.z - cz)));
      return spread <= s.portraitSpread;
    };
    if (fits(points)) return points;
    const speakers = points.slice(1);
    if (fits(speakers)) return speakers;
    const who = this.staging.speaker;
    const now = who && who !== 'narrator' ? this.staging.spotOf(world, who) : null;
    const a = now ?? speakers[0]!;
    const others = points.filter((p) => p !== a && (p.x !== a.x || p.z !== a.z));
    others.sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z));
    return others[0] ? [a, others[0]] : [a];
  }

  private stageShotFor(world: World, base: Shot, kind: string): Shot {
    const st = this.staging.stage.shot;
    const all = this.staging.frame(world);
    if (all.length < 2 && !st) return base;
    const points = this.framedPoints(world, this.staging.subjects(world));
    const s = READ3D.stage;
    const cx = points.reduce((a, p) => a + p.x, 0) / points.length;
    const cz = points.reduce((a, p) => a + p.z, 0) / points.length;
    const spread = Math.max(...points.map((p) => Math.hypot(p.x - cx, p.z - cz)));
    const two: Shot = {
      ...base,
      kind: 'stage',
      x: cx,
      z: cz,
      yaw: st?.yaw ?? base.yaw,
      // A phone held upright sees less across: stand back by how much narrower it is.
      distance: Math.max(
        s.minDistance,
        (spread * s.spreadK) / Math.min(1, Math.max(0.5, this.camera.aspect)) + 4,
      ),
      points,
    };
    const k = all[0]!;
    // Whoever speaks the line on screen comes first, then the shot's own focus.
    const now = this.speakerSpot(world);
    const who = st?.focus?.[0];
    const focusSpot =
      who && who !== 'narrator' && !speaksAsKeeper(world, who, this.staging.stage)
        ? this.staging.spotOf(world, who)
        : null;
    const sp = now ?? focusSpot ?? all[1] ?? k;
    const portrait = this.camera.aspect < 1 ? 1.25 : 1;
    // Review fix 2: of the 45° steps from the player's yaw, the one that sees the cast past
    // the houses (the nearest step that hides fewest).
    const wideKind = kind === 'establish' || kind === 'wide';
    const pitchR = THREE.MathUtils.degToRad(base.pitchDeg + (wideKind ? 6 : 0));
    const obstacles = stageObstacles(world, (id) => this.buildings3d.isHidden(id));
    const seen = now ? [...points, now] : points;
    const clear = (cands: number[]) =>
      clearYaw(cands, seen, { x: cx, z: cz }, pitchR, two.distance, obstacles);
    if (st?.yaw === undefined) two.yaw = clear(yawSteps(base.yaw));
    // H4: an establishing or wide shot fits its focus inside the HUD-safe area.
    const fit =
      (kind === 'establish' || kind === 'wide') && (st?.fit ?? true)
        ? this.fitShot(points, two.yaw, base.pitchDeg + 6, (x, z) =>
            this.location === 'grove' ? standHeight(x, z) : 0,
          )
        : null;
    // H7: a two-shot of the Keeper and one speaker is framed from the side, and both turn
    // a little to the camera, so both faces show three-quarter.
    let side: number | null = null;
    if (kind === 'two' && st?.yaw === undefined && sp !== k) {
      const line = Math.atan2(sp.x - k.x, sp.z - k.z);
      const turn = (a: number) =>
        Math.abs(Math.atan2(Math.sin(a - base.yaw), Math.cos(a - base.yaw)));
      const a = line + STAGE2.twoSideRad;
      const b = line - STAGE2.twoSideRad;
      // The fallback steps never look along the pair's line: one would stand in front of
      // the other (Marigold behind the Keeper, Dawn & Dusk ch6; campaign graphics 3).
      const steps = yawSteps(two.yaw).filter((y) => Math.abs(Math.sin(y - line)) > 0.5);
      side = turn(a) < turn(b) ? clear([a, b, ...steps]) : clear([b, a, ...steps]);
    }
    this.staging.turnFaces(side, side === null ? 0 : STAGE2.faceTurnRad);
    switch (kind) {
      case 'wide':
        if (fit) return { ...two, ...fit, pitchDeg: base.pitchDeg + 6, fitted: true };
        return { ...two, distance: two.distance * s.wideK, pitchDeg: base.pitchDeg + 6 };
      case 'establish': {
        const t = this.reduceMotion
          ? 1
          : THREE.MathUtils.clamp((this.lastMs - this.staging.startedMs) / s.establishMs, 0, 1);
        const e = 1 - (1 - t) ** 3;
        const wide = fit ? fit.distance : two.distance * s.wideK;
        return {
          ...two,
          ...(fit ? { x: fit.x, z: fit.z, fitted: true } : {}),
          distance: wide * THREE.MathUtils.lerp(s.establishFrom, 1, e),
          pitchDeg: base.pitchDeg + 6,
        };
      }
      case 'close':
        return {
          ...two,
          x: THREE.MathUtils.lerp(k.x, sp.x, s.closeToward),
          z: THREE.MathUtils.lerp(k.z, sp.z, s.closeToward),
          distance: (GROVE3D.distance[GROVE3D.distance.length - 1] ?? 8.5) * portrait,
          points: [k, sp],
        };
      case 'over': {
        // Behind the Keeper on the line from the speaker, a little round to one side.
        const line = Math.atan2(k.x - sp.x, k.z - sp.z) + s.overSideRad;
        return {
          ...two,
          x: THREE.MathUtils.lerp(k.x, sp.x, 0.6),
          z: THREE.MathUtils.lerp(k.z, sp.z, 0.6),
          yaw: st?.yaw ?? line,
          distance: s.overDistance * portrait,
          pitchDeg: s.overPitchDeg,
          points: [k, sp],
        };
      }
      default:
        return side === null ? two : { ...two, yaw: side };
    }
  }

  /** R0109: when the flying zones near the Keeper last sent up their leaves. */
  private flightPuffAt = 0;
  private readonly flightPuff = new THREE.Vector3();

  /** R0109: a few leaves rise over each flying zone near the Keeper, now and then. */
  private puffFlightZones(world: World): void {
    if (this.lastMs - this.flightPuffAt < 450) return;
    this.flightPuffAt = this.lastMs;
    const k = world.keeper.pos;
    const near = FLIGHT_ZONES.showWithin;
    for (const z of FLIGHT_SPOTS) {
      if (Math.abs(z.at.x - k.x) > near || Math.abs(z.at.z - k.z) > near) continue;
      this.flightPuff.set(z.at.x, standHeight(z.at.x, z.at.z) + 0.2, z.at.z);
      const rise = z.kind === 'updraft' ? 1.4 : 0.6;
      this.bursts.burst(
        'leaf',
        this.flightPuff,
        2,
        { spread: 0.3, speed: 0.2, rise, lifeMs: 1400 },
        this.lastMs,
      );
    }
  }

  update(world: World, orbit: OrbitCamera, alpha: number, nowMs: number): void {
    // HOT-1: the selected Nubbin sits in the clear part of the screen (the sheet's shift).
    applyViewShift(this.camera, this.viewShift);
    // Never negative: a clock that steps back (a resumed tab, a hand-driven frame) would
    // turn the eased camera into NaN, and NaN never recovers.
    const dt = this.lastMs === 0 ? 0 : Math.max(0, Math.min(0.1, (nowMs - this.lastMs) / 1000));
    this.lastMs = nowMs;
    this.time.value = nowMs / 1000;
    this.freezer?.tick(dt * 1000); // first, while the scene is as last drawn
    this.village.update(townUnlocks(world));
    this.ensureTrees(world);
    this.groveKind = world.grove;
    this.lastWorld = world;
    this.actors.photo = this.photo ? this.photoSubjects : null;
    this.actors.update(world, alpha, nowMs, dt, this.camPos);
    const home = this.location === 'grove';
    if (home) this.puffFlightZones(world);
    this.villageSquare.update(world, home);
    this.garden.update(world, standHeight, nowMs, home);
    this.glbProps.update(this.time.value, this.drawnDay.darkness, home, this.reduceMotion);
    const run = this.location === 'dungeon' ? world.dungeon : null;
    // Last frame's camera is close enough to judge which walls stand in the way.
    const party = run
      ? world.nubbins.filter((n) => run.party.includes(n.id)).map((n) => n.pos)
      : [];
    this.hollow.lamps.reduceMotion = this.reduceMotion;
    this.bursts.calm = this.reduceMotion;
    this.actors.calm = this.reduceMotion;
    // R0549 (lane A r8): mood bubbles read on a phone at the far zoom, or when set big.
    this.actors.emoteBig = orbit.currentZoomIndex === 0 || bigBubbles(world);
    this.hollow.update(run, world.keeper.pos, nowMs / 1000, this.camPos, party);

    // The Lakitu camera: orbit the Keeper at the snapped yaw, eased, never underground.
    // A key moment frames its Nubbin instead, and a story scene its speakers (bugs 10, 11).
    const ground = this.location === 'grove' ? standHeight : regionGround(this.location);
    // Reduced motion: the camera cuts to where it is going instead of gliding there.
    // R0074: after a fast-travel trip the camera cuts to the new place behind the iris.
    const snap = dt === 0 || this.reduceMotion || this.travelCut;
    this.travelCut = false;
    // A story scene cuts in at once: the render pauses behind the dialogue box soon after.
    this.staging.speaker = this.storySpeaker;
    const stageCut = this.staging.update(world, nowMs);
    this.staging.noteLine(this.storyLine, nowMs, this.storySpeaker);
    if (stageCut) {
      // Campaign graphics 2: sets build late, so look again; a set hides the Grove-only
      // buildings and an exclusive stage hides the world (`setDaylight`) and every building.
      this.buildings3d.discover();
      // R0605 (lane C r10 agent A): and a questline region's set, while the Keeper is in it.
      this.buildings3d.stageHidden = new Set([
        ...stageHides(this.staging.stage),
        ...this.staging.regionHides(),
      ]);
      this.buildings3d.stageHidesAll = this.staging.exclusive;
      this.fitCache = null;
      this.fitKept = [];
      this.prePush = null;
    }
    this.actors.keeperHold = this.staging.active ? this.staging.keeperHold : null;
    this.actors.nubbinHolds = this.staging.active ? this.staging.nubbinHolds : null;
    this.actors.stager = this.staging.active ? this.staging : null;
    this.reverseCut = false;
    const shot = this.shot(world, orbit);
    // K9: a speaker change in an exchange is a cut, like a new scene.
    const cut = stageCut || this.reverseCut;
    const ease = (rate: number) => (snap ? 1 : 1 - Math.exp(-rate * dt));
    if (stageCut) {
      if (this.dayArgs) this.setDaylight(...this.dayArgs);
      this.blend = shot.kind === 'stage' ? 1 : this.blend;
    }
    const goal = shot.kind === 'orbit' ? 0 : 1;
    this.blend += (goal - this.blend) * ease(3);
    if (Math.abs(this.blend - goal) < 0.001) this.blend = goal;
    if (shot.kind !== 'orbit') this.lastShot = shot;
    const b = this.blend;
    const s = this.lastShot ?? shot;
    let dyaw = 0;
    if (b > 0) {
      // Turn the shortest way to the shot's yaw, as an offset over the player's own yaw.
      dyaw = Math.atan2(Math.sin(s.yaw - orbit.currentYaw), Math.cos(s.yaw - orbit.currentYaw));
    }
    this.yawOffset += (dyaw * b - this.yawOffset) * (cut ? 1 : ease(4));
    const tx = THREE.MathUtils.lerp(orbit.target.x, s.x, b);
    const tz = THREE.MathUtils.lerp(orbit.target.z, s.z, b);
    const ty = ground(tx, tz) + GROVE3D.lookHeight + s.lookUp * b + this.perchLift * (1 - b);
    this.camTarget.x = tx;
    this.camTarget.z = tz;
    this.camTarget.y += (ty - this.camTarget.y) * (snap || cut ? 1 : 1 - Math.exp(-6 * dt));
    const dipT = (this.lastMs - this.landDipAt) / CAMERA_FOLLOW.landDipMs;
    const dip = dipT >= 0 && dipT < 1 ? CAMERA_FOLLOW.landDip * Math.sin(dipT * Math.PI) : 0;
    this.camTarget.y -= dip - this.lastDip;
    this.lastDip = dip;
    const yaw = orbit.currentYaw + this.yawOffset;
    this.surveyNow = orbit.survey;
    // R0125: the region's preset (the caves keep the Hollow's own, `config/region-camera.ts`).
    const rcam = regionCameraFor(regionOf(this.location));
    const basePitch = rcam.pitchDeg3d ?? GROVE3D.pitchDeg;
    const baseDist =
      (orbit.survey
        ? WORLD_SURVEY.distance3d
        : (GROVE3D.distance[orbit.currentZoomIndex] ?? GROVE3D.distance[0])) *
      (rcam.distanceK3d ?? 1);
    const pitch0 = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(basePitch, s.pitchDeg, b));
    const dist0 = THREE.MathUtils.lerp(baseDist, s.distance, b);
    // MOVE-52: a hill between the camera and the Keeper tilts the orbit up or pulls it in;
    // staged shots frame themselves, so their share of the blend takes none of it.
    const hc = this.hillClear;
    hc.update(
      this.camTarget,
      yaw,
      pitch0,
      dist0,
      groveHeight,
      dt,
      this.location === 'grove' && b < 1,
    );
    const pitch = pitch0 + hc.lift * (1 - b);
    const dist = dist0 * (1 - (1 - hc.k) * (1 - b));
    if (s.kind === 'stage' && b > 0 && !s.fitted) {
      // H8: the dialogue box covers the bottom of the frame, so slide the rig toward the
      // camera along the ground until the subjects sit `boxLift` of the frame higher.
      const visH = 2 * dist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
      const g = ((READ3D.stage.boxLift * visH) / Math.max(0.2, Math.sin(pitch))) * b;
      this.camTarget.x += Math.sin(yaw) * g;
      this.camTarget.z += Math.cos(yaw) * g;
    }
    const want = this.camWant.set(
      this.camTarget.x + Math.sin(yaw) * Math.cos(pitch) * dist,
      this.camTarget.y + Math.sin(pitch) * dist,
      this.camTarget.z + Math.cos(yaw) * Math.cos(pitch) * dist,
    );
    const k = 1 - Math.exp(-9 * dt);
    this.camPos.lerp(want, snap || cut ? 1 : k);
    this.dressLamps.length = 0;
    this.dressings.update(world, this.staging.stage, this.drawnDay, dt);
    this.buildings3d.apply();
    this.actors.keeperFace = this.staging.keeperFaceNow(world, orbit.currentYaw + this.yawOffset);
    this.lamps.place(
      this.dressLamps.length > 0 ? [...this.lampSources, ...this.dressLamps] : this.lampSources,
      this.camTarget,
    );
    const floor = (this.location === 'grove' ? groveHeight(this.camPos.x, this.camPos.z) : 0) + 0.9;
    if (this.camPos.y < floor) this.camPos.y = floor;
    // Shake: the same rule as the pixel camera (the Settings switch), in 3D units.
    if (this.pendingShake > 0) {
      // Reduced motion holds the camera still whatever the shake switch says (as in Pixel).
      if (world.settings.screenShake && !this.reduceMotion)
        this.shakeAmount = Math.max(this.shakeAmount, this.pendingShake);
      this.pendingShake = 0;
    }
    this.camera.position.copy(this.camPos);
    if (this.shakeAmount > 0.001) {
      this.shakeSeed += 1;
      this.camera.position.x += Math.sin(this.shakeSeed * 12.9898) * this.shakeAmount;
      this.camera.position.y += Math.cos(this.shakeSeed * 78.233) * this.shakeAmount * 0.6;
      this.shakeAmount *= Math.exp(-12 * dt);
    } else this.shakeAmount = 0;
    this.camera.lookAt(this.camTarget);
    // R0412: photo mode's free camera over the Grove's own (`photo-cam.ts`).
    const pc = this.photo;
    if (pc) applyPhotoCam(this.camera, pc, ground);
    // K21: the close and over-the-shoulder shots blur what is past the speaker.
    this.dof.setShot(
      pc
        ? pc.dof
        : this.staging.active &&
            (this.staging.shotKind() === 'close' ||
              this.staging.shotKind() === 'over' ||
              this.reverseYaw !== null),
      pc ? pc.dist : this.dofFocus(world),
      dt,
      this.reduceMotion,
    );
    // What the crowns, trunks and lantern posts keep clear of: the Keeper's middle and head
    // (the orbit target), and the focused Nubbin or the speakers, when there are any.
    const [mid, head] = this.keeperMarks as [THREE.Vector3, THREE.Vector3];
    const kp = orbit.target;
    mid.set(kp.x, ground(kp.x, kp.z) + GROVE3D.lookHeight, kp.z);
    head.copy(mid).setY(mid.y + 0.7);
    const targets = this.camTargets;
    targets.length = 0;
    targets.push(mid, head);
    const subject = this.focus ? this.actors.nubbinSpot(this.focus.id) : null;
    const [sFeet, sHead] = this.subjectMarks as [THREE.Vector3, THREE.Vector3];
    if (subject) {
      sFeet.copy(subject.feet).lerp(subject.head, 0.35);
      sHead.copy(subject.head);
      targets.push(sFeet, sHead);
    } else if (shot.kind === 'stage') {
      for (let i = 1; i < Math.min(4, shot.points.length); i++) {
        const p = shot.points[i]!;
        targets.push(this.stageMarks[i - 1]!.set(p.x, ground(p.x, p.z) + GROVE3D.lookHeight, p.z));
      }
    }
    // The crowns thin only in a circle round the Keeper on screen (see crowns.ts), and
    // round the focused Nubbin too.
    const buf = this.renderer.getDrawingBufferSize(this.holeSize);
    const onScreen = this.holeNdc.copy(mid).lerp(head, 0.5).project(this.camera);
    // R0125: a wood (`canopyCut`) opens a wider hole, so no crown ever covers the Keeper.
    const canopyK = regionCameraFor(regionOf(this.location)).canopyCut ? CANOPY_CUT.holeK3d : 1;
    CrownFade.setHole(
      (onScreen.x * 0.5 + 0.5) * buf.x,
      (onScreen.y * 0.5 + 0.5) * buf.y,
      buf.y * GROVE3D.crownFade.holeRadius * canopyK,
    );
    if (subject) {
      const at = this.holeNdc.copy(sFeet).lerp(sHead, 0.5).project(this.camera);
      CrownFade.setHole2(
        (at.x * 0.5 + 0.5) * buf.x,
        (at.y * 0.5 + 0.5) * buf.y,
        buf.y * GROVE3D.crownFade.holeRadius,
      );
    } else CrownFade.setHole2(0, 0, 0);
    this.crowns.update(this.camera.position, targets, dt);
    this.farTrees?.update(this.camera, targets);
    this.props.farLanterns.update(this.camera, targets, this.lampsOn);
    // R0018: houses, the windmill, the shed and stalls thin out too, and the Keeper shows through.
    const hidden = occluders.update(this.camera.position, targets, 2, dt, this.reduceMotion);
    occluders.ghost(hidden, hidden ? nearestChild(this.actors.group, kp.x, kp.z, 0.5) : null);
    if (this.location.startsWith('visit:'))
      this.visit.crowns.update(this.camera.position, this.keeperMarks, dt);
    this.halo.update(this.time.value);
    poofBursts(this.bursts, nowMs); /* Lane B r10, R0157 */
    this.bursts.update(nowMs, dt, ground);
    this.gearPop.update(
      nowMs,
      this.actors.keeperPosition(),
      this.actors.keeperFeetY(),
      this.reduceMotion,
    );
    this.r9a.update(world, nowMs, this.actors.keeperPosition(), this.reduceMotion, standHeight);
    // R0118: snow off the Keeper's feet while sliding (a scratch vector, no per-frame allocation).
    if (this.slideFx.tick(world, nowMs)) {
      const kp = this.actors.keeperPosition();
      SLIDE_AT.set(kp.x, this.actors.keeperFeetY() + 0.1, kp.z);
      this.bursts.burst(
        'dust',
        SLIDE_AT,
        SLIDE_FX.count,
        { spread: 0.25, speed: 0.8, rise: 0.3, lifeMs: 480 },
        nowMs,
        SLIDE_FX.colour,
      );
    }

    // Grass parting under the creatures nearest the camera.
    this.nearPushers.begin(this.camPos.x, this.camPos.z);
    this.actors.forEachPusher(this.nearPushers.offer);
    this.nearPushers.end();
    this.props.blades.rotation.z += dt * 0.6;
    const animT = this.reduceMotion ? 0 : this.time.value;
    this.water.update(animT, this.sky.sun, this.sky.hemi);
    this.sky.tick(animT);
    // R11 lane D: drawn regions (streamed chunks, loaded and seamless borders), and the sun's
    // shadow box held on the Keeper and snapped to its texel grid (WORLD-56).
    this.regions.frame(world, world.keeper.pos, this.time.value, this.reduceMotion, this.camPos);
    if (!this.shedCave) snapShadow(this.sky.sun, this.camTarget);
    PARTICLE_TIME.value = this.time.value;
    this.weather.update(world, this.treeAt.values(), dt, this.time.value, this.camTarget);
    const puddleLight = THREE.MathUtils.clamp(
      this.sky.sun.intensity * 0.22 + this.sky.hemi.intensity * 0.75,
      0.3,
      1.1,
    );
    this.puddles.update(world, animT, this.reduceMotion, puddleLight);
    this.updateAmbient(world);
    this.regionLife.update(world, this.time.value, this.reduceMotion);
    this.regionMarks.update(world, this.time.value, this.reduceMotion);
  }

  render(): void {
    if (!this.compiled) {
      this.compileScene();
      return;
    }
    const t0 = performance.now();
    const interval = t0 - (this.lastRenderMs || t0);
    const dt = Math.min(100, interval);
    this.lastRenderMs = t0;
    // HOT-3: nobody has asked for the load state in a while (a veil lifted by its safety
    // window, or a host with no veil): open all the same.
    if (!this.opened && t0 - this.askedMs > GROVE3D_OPEN_AFTER_MS) this.open();
    this.pumpLinks(t0);
    // A place whose light set is not linked yet (the first trip down the stairs, if the
    // background warm-up has not finished): keep the last frame up, dim it after a beat,
    // and draw again once the programs are ready, rather than stall on linking them.
    const set = this.lightSet();
    const hold = !this.warmed.has(set);
    if (hold) void this.warm(set, true);
    this.holdMs = hold ? this.holdMs + dt : 0;
    const { delayMs, ms } = GROVE3D.placeFade;
    const step = dt / ms;
    this.fade =
      hold && this.holdMs > delayMs ? Math.min(1, this.fade + step) : Math.max(0, this.fade - step);
    this.canvas.style.filter = this.fade > 0 ? `brightness(${(1 - this.fade).toFixed(3)})` : '';
    if (hold) return;
    this.prelinkActors(t0);
    if (this.world3d.visible) this.shadowMerge.update(t0);
    this.governRenderScale(this.composer, interval);
    this.dof.tick(interval);
    if (!NO_LOD) {
      this.terrainChunks.update(this.terrain.mesh, this.camera);
      // WORLD-09 (R12 lane D): the grass packed to its chunks in view; a repack is a new
      // full count for the governor's thinning.
      this.props.grass.chunks.frozen = this.terrainChunks.frozen;
      if (this.props.grass.chunks.update(this.camera, GROVE3D.grassFade.to)) {
        for (const m of this.props.grass.meshes) {
          const d = m.userData as { full?: number; geoCount?: number };
          d.full = m.count;
          d.geoCount = -1;
        }
      }
      this.creatureLod.update(
        this.actors.group.children.filter((c) => !(c as THREE.Mesh).isMesh),
        this.camera,
        // At the stand-in step every hull goes too (level 3), as in a busy Grove.
        this.governor.cpuLevel >= GROVE3D.governor.cpuStandIns
          ? Math.max(3, this.governor.geoLevel)
          : this.governor.geoLevel,
        this.canvasSizer ? this.canvasCssH : this.canvas.clientHeight,
      );
    }
    // One reset per frame with `autoReset` off, so the debug panel sums every composer pass.
    this.renderer.info.reset();
    // R0079: the far creatures' cells, after the reset so their draws count in the frame.
    const imp = NO_LOD ? null : this.creatureLod.impostors;
    if (imp) {
      // Fewer cell redraws at the survey zoom and on phones (round 4 merge: phone calls).
      imp.perFrame = this.surveyNow
        ? WORLD_SURVEY.impostorPerFrame
        : this.tier === 'desktop'
          ? WORLD_LOD.creature.impostor.perFrame
          : // Round 5: a phone redraws a far cell every other frame (far poses at 1.9 fps).
            this.geoFrames % 2 === 0
            ? WORLD_LOD.creature.impostor.perFramePhone
            : 0;
      imp.render(this.renderer, this.scene, this.camera);
    }
    // Round 2: rigs wholly outside the view and its shadow reach (`CreatureLod.dormant`) sit out
    // the frame's matrix update and culling walk; they draw nothing and cast nothing either way.
    // Their matrices are rebuilt the first frame they are back (every rig part recomposes).
    const group = this.actors.group;
    const all = group.children;
    const dormant = NO_LOD ? null : this.creatureLod.dormant;
    // Round 4: so do the rigs drawn as impostors: their meshes sit on the impostor's park layer
    // (nothing of them is in the main pass or its shadow), and the impostor brings a rig's
    // matrices up to date itself when it redraws its cell.
    const parked = imp && imp.count > 0 ? imp : null;
    if (this.skipDormant && (dormant?.length || parked)) {
      const awake = this.awakeKids;
      awake.length = 0;
      for (const c of all) if (!dormant?.includes(c) && !parked?.has(c)) awake.push(c);
      group.children = awake;
    }
    // Round 3, the governor's CPU step 5: the distant decor sits out the frame.
    const decor = this.decor;
    const shown = this.decorShown;
    if (decor)
      for (let i = 0; i < decor.length; i++) {
        shown[i] = decor[i]!.visible;
        decor[i]!.visible = false;
      }
    try {
      this.composer.render();
    } finally {
      group.children = all;
      if (decor) for (let i = 0; i < decor.length; i++) decor[i]!.visible = shown[i]!;
    }
    this.budgetGeometry();
    this.frameMs.push(performance.now() - t0);
    if (this.frameMs.length > 120) this.frameMs.shift();
  }

  /**
   * Link every program the Grove needs before its first frame, without blocking: with
   * KHR_parallel_shader_compile the driver compiles in the background while the page
   * keeps running, where a first `render` stalled on the whole set. The first call comes
   * after the first `update`, so the trees are in. Compiled against the composer's
   * target, where the scene is drawn (as for the creatures, see the constructor).
   */
  private compileScene(): void {
    if (this.compiling) return;
    this.compiling = true;
    // The post chain's full-screen materials too, bloom's included (it wakes at golden
    // hour). Each draws into one of the composer's targets; the last pass also draws to
    // the screen, which takes its own program, so its materials compile both ways.
    // The composer's own full-screen triangle (position and uv, no normals): the
    // attributes are part of a program's key.
    const quad = new THREE.BufferGeometry();
    quad.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3),
    );
    quad.setAttribute('uv', new THREE.Float32BufferAttribute([0, 2, 0, 0, 2, 0], 2));
    const post = new THREE.Scene();
    const screen = new THREE.Scene();
    const passes = this.composer.passes;
    for (const pass of passes)
      for (const v of Object.values(pass) as unknown[])
        for (const m of Array.isArray(v) ? (v as unknown[]) : [v])
          if (m instanceof THREE.Material) {
            post.add(new THREE.Mesh(quad, m));
            if (pass === passes[passes.length - 1]) screen.add(new THREE.Mesh(quad, m));
          }
    const prev = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.composer.readBuffer);
    // HOT-3: one stand-in per material and layout (`compile-unique.ts`), same programs.
    const done = [
      ...uniqueStandIns([this.scene]).map((o) =>
        this.renderer.compileAsync(o, this.camera, this.scene),
      ),
      this.renderer.compileAsync(post, this.camera),
    ];
    this.renderer.setRenderTarget(null);
    done.push(this.renderer.compileAsync(screen, this.camera));
    this.renderer.setRenderTarget(prev);
    void Promise.all(done)
      .catch((err: unknown) => {
        // A program that will not link in the background still gets its chance in the
        // first frame; the Grove must open either way, never wait on this for ever.
        console.warn('Grove: shader warm-up failed.', err);
      })
      .then(() => {
        quad.dispose();
        this.compiled = true;
        this.warmed.add(this.lightSet());
        // The other places' sets link in the background once the veil lifts (`open`).
      });
  }

  /**
   * The light sets a new rig or dressing compiles for: the one it is shown in, every set
   * already linked, and in the Grove both day and night. HOT-2: a rig made at boot, before
   * the background warm-up reached the night set, used to link its night programs on the
   * first frame after the lamps came on, a 0.2–0.6 s stall.
   */
  private compileSets(): Set<LightSet> {
    const sets = new Set<LightSet>([this.lightSet(), ...this.warmed, ...this.warms.keys()]);
    if (this.world3d.visible) {
      sets.add('grove');
      sets.add('groveNight');
    }
    return sets;
  }

  /**
   * Link a new rig or dressing for every set in `compileSets`. three compiles only what is
   * visible, and a pooled rig (or a part shown later, like a held pose or a night-only
   * window) is often hidden when it arrives: so its hidden parts are shown for the call,
   * which links synchronously, and put back straight after. HOT-2: they used to link on
   * the first frame they were drawn in each light set.
   */
  private compilePiece(o: THREE.Object3D): Promise<unknown> {
    // HOT-3: hidden parts need no showing, as three's compile walks every child and the
    // stand-ins (`compile-unique.ts`) are made from all of them. The set on screen links now
    // (the promise); the others wait for the veil and then link a slice a frame. A piece
    // already in the scene before the opening compile is covered by that compile.
    const now = this.lightSet();
    const packs = uniqueStandIns([o]);
    const first =
      !this.compiling && this.inScene(o) ? Promise.resolve() : this.linkAs(now, packs, true);
    for (const set of this.compileSets())
      if (set !== now) void this.enqueue(set, () => this.linkAs(set, packs, true));
    return first;
  }

  private inScene(o: THREE.Object3D): boolean {
    for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p === this.scene) return true;
    return false;
  }

  /** HOT-3: run `run` for `set` once the veil is up, in its turn (see `pumpLinks`). */
  private enqueue(set: LightSet, run: () => Promise<unknown>): Promise<unknown> {
    return new Promise((done) => this.links.push({ set, run, done }));
  }

  /** HOT-3: run queued links for a few milliseconds (none before the veil lifts). */
  private pumpLinks(t0: number): void {
    if (!this.opened) return;
    while (this.links.length && performance.now() - t0 < GROVE3D_LINK_MS) this.runLink(0);
  }

  private runLink(i: number): void {
    const [job] = this.links.splice(i, 1);
    if (!job) return;
    let p: Promise<unknown>;
    try {
      p = job.run();
    } catch (err) {
      p = Promise.reject(err);
    }
    job.done(p);
  }

  /** HOT-3: run every queued link for `set` now (a place on screen is waiting for it). */
  private rush(set: LightSet): void {
    const mine = this.links.filter((j) => j.set === set);
    for (const job of mine) this.runLink(this.links.indexOf(job));
  }

  /** HOT-3: `compileAs` spread over the frames, in packs of `GROVE3D_LINK_PACK` stand-ins. */
  private queueAs(set: LightSet, objects: THREE.Object3D[]): Promise<unknown> {
    const packs = uniqueStandIns(objects, GROVE3D_LINK_PACK);
    return Promise.all(
      packs.map((pack, i) => this.enqueue(set, () => this.linkAs(set, [pack], false, i === 0))),
    );
  }

  /**
   * HOT-2: NPC rigs, dress items and hatchlings join the actor tree after their own
   * compile, and their programs for the other light set used to link on the frame night
   * fell (or day broke). Once a second the tree is scanned for materials not linked yet,
   * and only the figures that hold one are linked for both Grove sets in the background.
   * (Re-linking the whole tree whenever it changed cost ~0.1 s a second with 8 Nubbins
   * swapping detail levels.)
   */
  private prelinkActors(now: number): void {
    if (now - this.actorsCheckMs < 1000 || !this.world3d.visible) return;
    this.actorsCheckMs = now;
    for (const root of this.actors.group.children) {
      let fresh = false;
      root.traverse((o) => {
        const m = (o as THREE.Mesh).material;
        if (!fresh && m)
          for (const x of Array.isArray(m) ? m : [m]) if (!this.prelinked.has(x)) fresh = true;
      });
      if (!fresh) continue;
      root.traverse((o) => {
        const m = (o as THREE.Mesh).material;
        if (m) for (const x of Array.isArray(m) ? m : [m]) this.prelinked.add(x);
      });
      void this.compilePiece(root).catch(() => undefined);
    }
  }

  /** The light set the scene is in right now (see `LightSet`). */
  private lightSet(): LightSet {
    if (this.world3d.visible) return this.lamps.on ? 'groveNight' : 'grove';
    return this.hollow.lit ? 'cave' : 'plain';
  }

  /**
   * Compile `objects` as they would be drawn with `set`'s lights, without blocking: the
   * Grove's lanterns sit in `world3d`, so hiding it drops them; the lamps are switched in
   * for the cave. Both are put back before this returns, so no frame sees the change.
   */
  private compileAs(set: LightSet, objects: THREE.Object3D[], impostor = false): Promise<unknown> {
    return this.linkAs(set, uniqueStandIns(objects), impostor);
  }

  /** `compileAs` for objects already cut to stand-ins; `shadows` adds the shadow samples. */
  private linkAs(
    set: LightSet,
    objects: THREE.Object3D[],
    impostor: boolean,
    shadows = true,
  ): Promise<unknown> {
    const shown = this.world3d.visible;
    this.world3d.visible = set === 'grove' || set === 'groveNight';
    const prev = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.composer.readBuffer);
    const fog = this.scene.fog;
    try {
      return this.lamps.withOn(set === 'groveNight', () =>
        this.hollow.withLamps(set === 'cave', () => {
          const done = objects.map((o) => this.renderer.compileAsync(o, this.camera, this.scene));
          // The shadow pass draws its depth with no fog.
          this.scene.fog = null;
          // HOT-2: so do the far creatures' impostor cells, a program of their own each.
          if (impostor)
            for (const o of objects)
              done.push(this.renderer.compileAsync(o, this.camera, this.scene));
          if (shadows)
            done.push(
              this.renderer.compileAsync(this.hollow.shadowSamples, this.camera, this.scene),
            );
          return Promise.all(done);
        }),
      );
    } finally {
      this.scene.fog = fog;
      this.renderer.setRenderTarget(prev);
      this.world3d.visible = shown;
    }
  }

  /**
   * Link `set`'s programs for everything it can show; once per set. HOT-3: in the
   * background a slice a frame after the veil lifts; `rush` (a place on screen is waiting)
   * links it, or what is left of it, at once.
   */
  private warm(set: LightSet, rush = false): Promise<void> {
    let p = this.warms.get(set);
    if (p && rush) this.rush(set);
    if (!p) {
      // Off the home ground the Grove's own props are hidden, so they are left out.
      const objects =
        set === 'grove' || set === 'groveNight'
          ? [this.scene, crackWarmObject()]
          : this.scene.children.filter((c) => c !== this.world3d);
      // A failed warm-up still counts as warm: the first frame compiles what is left, where
      // waiting would hold the place dark for good.
      p = (rush ? this.compileAs(set, objects) : this.queueAs(set, objects)).then(
        () => void this.warmed.add(set),
        (err: unknown) => {
          console.warn('Grove: shader warm-up failed.', err);
          this.warmed.add(set);
        },
      );
      this.warms.set(set, p);
    }
    return p;
  }

  /** R0585: ambient critters and puddles drawn last frame (debug panel). */
  get ambientDrawn(): number {
    return this.actors.ambientDrawn;
  }

  /**
   * Feed the governor one frame interval and apply its render scale to the renderer and to
   * `composer` (the Grove's, or a minigame stage's on the same renderer).
   */
  governRenderScale(composer: EffectComposer, intervalMs: number): void {
    const r = this.governor.sample(intervalMs);
    caveShed.apply(this.shedCave ? this.governor.shedLevel : 0);
    this.groveShed.apply(this.shedCave ? 0 : this.governor.shedLevel);
    if (this.dayDirty && this.dayArgs) this.setDaylight(...this.dayArgs);
    // TECH-52: keep where it settles for the next boot on this device.
    const settled = { ...this.governor.settled };
    if (!this.shedCave) this.groveShedStart = settled.shed;
    this.govMemory.note(settled, performance.now());
    if (r !== null) {
      this.renderer.setPixelRatio(r);
      const css = this.renderer.getSize(new THREE.Vector2());
      this.size = { width: Math.round(css.x * r), height: Math.round(css.y * r), scale: 1 / r };
    }
    // The CPU savings, cheapest to lose first: the creature outlines (a second draw of every
    // outlined part), then the second grass pass and the dusk bloom's passes, then most of
    // the shadow redraws. None of them changes a program, so a step never stalls.
    const level = this.governor.cpuLevel;
    this.actors.shedAmbient = this.governor.shedAmbient;
    if (level !== this.cpuApplied) {
      this.cpuApplied = level;
      setOutlines(level < 1);
      const second = this.props.grass.meshes[1];
      if (second) second.visible = level < 2;
      this.bloom.enabled = this.bloomWanted && level < 2 && !this.bloomShed;
      this.clamp.enabled = this.bloom.enabled;
      // Round 3: far creatures updated every other frame, and the distant decor left out.
      const lite = level >= GROVE3D.governor.cpuThin;
      this.actors.thin = lite ? (root) => this.creatureLod.lite(root) : null;
      this.decor = lite ? this.findDecor() : null;
      // Round 3: nearer creatures as their stand-ins (which still walk).
      this.creatureLod.proxyFrom =
        level >= GROVE3D.governor.cpuStandIns
          ? GROVE3D.governor.proxyFromUnderLoad
          : WORLD_LOD.creature.proxyFrom;
    }
    // Under strain the sun's shadow map is redrawn every second frame (every fourth at the
    // last CPU step): it is a second draw of every caster, and a frame late is not visible
    // at that frame rate.
    const shadows = this.renderer.shadowMap;
    const strained =
      this.governor.ratio < this.governor.maxRatio ||
      level > 0 ||
      this.governor.geoLevel > 0 ||
      (!this.shedCave && this.shadowRateShed);
    if (this.caveShadowOff) {
      // Underground: clear the map once (nothing is on its layer), then never redraw it.
      shadows.autoUpdate = false;
      if (!this.caveShadowCleared) shadows.needsUpdate = this.caveShadowCleared = true;
    } else {
      shadows.autoUpdate = !strained;
      if (strained) shadows.needsUpdate = (this.shadowTick++ & (level >= 3 ? 3 : 1)) === 0;
    }
    const pr = this.renderer.getPixelRatio();
    if (this.composerRatio.get(composer) !== pr) {
      composer.setPixelRatio(pr);
      this.composerRatio.set(composer, pr);
    }
  }

  /**
   * TECH-52: start at the device tier's settings (`TIER_BUDGET[tier].three`) and where the last
   * session on this device settled. Call before the first frame: the shadow filter is part of
   * every lit program, so it must be set before anything links.
   */
  applyTier(tier: PerfTier): void {
    const fx = TIER_BUDGET[tier].three;
    this.tierFx = fx;
    const sm = this.renderer.shadowMap;
    sm.enabled = fx.shadows !== 'off';
    sm.type = fx.shadows === 'basic' ? THREE.BasicShadowMap : THREE.PCFShadowMap;
    this.smaa.enabled = fx.smaa && !this.groveShed.sheds('smaa');
    this.governor.capRatio(fx.ratio);
    const mem = this.govMemory.read();
    if (mem) {
      this.governor.restore({ ratio: mem.ratio ?? NaN, cpu: mem.cpu ?? NaN, shed: 0 });
      this.groveShedStart = Math.max(0, Math.round(mem.shed ?? 0));
    }
    this.renderer.setPixelRatio(this.governor.ratio);
    if (this.dayArgs) this.setDaylight(...this.dayArgs);
  }

  resize(width: number, height: number): TargetSize {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.fov = fovFor(w / h);
    this.camera.updateProjectionMatrix();
    const pr = this.renderer.getPixelRatio();
    this.size = { width: Math.round(w * pr), height: Math.round(h * pr), scale: 1 / pr };
    return this.size;
  }

  dispose(): void {
    setGroveBackSource(null);
    this.shadowCache.dispose();
    this.canvasSizer?.disconnect();
    this.dressings.dispose();
    document.removeEventListener('visibilitychange', this.onHidden);
    this.creatureLod.impostors?.dispose();
    this.actors.dispose();
    this.glbProps.dispose();
    this.bursts.dispose();
    this.gearPop.dispose();
    this.r9a.dispose();
    this.sky.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
