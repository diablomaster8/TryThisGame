import { loadBundle } from './glb-art';
import { isStreamSource, bindBundle } from './glb-stream';
import * as THREE from 'three';
import { toonMaterial, TOON } from './art/creatures';

/**
 * Lazy glTF prop loader & cache for `public/models/props/*.glb` (84+ world, berry,
 * toy, seasonal, arena, hollow, and village props). Emissive accents survive Grove's
 * toon material conversion so lanterns, runes, crystals, embers and glowing berries
 * shine cleanly in-scene. Kept strictly lazy so nothing enters the eager entry bundle.
 */

export interface PropEntry {
  id: string;
  category: string;
  lod?: string;
  file: string;
  driveId?: string;
}

export interface PropArt {
  scene: THREE.Object3D;
}

type State = 'pending' | 'none' | PropArt;

const base = (): string => {
  try {
    return import.meta.env.BASE_URL ?? '/';
  } catch {
    return '/';
  }
};

const MAX_INFLIGHT = 4;
let entries: PropEntry[] | null = null;
let listing: Promise<void> | null = null;
let inFlightCount = 0;
const fetchQueue: PropEntry[] = [];
const loaded = new Map<string, State>();

/** For tests and dev tooling: set the prop manifest without fetching it. */
export function setPropManifest(list: readonly PropEntry[] | null): void {
  entries = list ? [...list] : null;
  listing = list ? Promise.resolve() : null;
  inFlightCount = 0;
  fetchQueue.length = 0;
  loaded.clear();
}

/** For tests: inject a parsed prop scene directly into the cache. */
export function setPropArt(id: string, art: PropArt | null): void {
  loaded.set(id, art ?? 'none');
}

function readManifest(): void {
  if (listing) return;
  listing = (async () => {
    try {
      const r = await fetch(`${base()}models/props/manifest.json`, { cache: 'no-cache' });
      const j = r.ok ? ((await r.json()) as { props?: unknown }) : null;
      entries = Array.isArray(j?.props)
        ? (j.props as PropEntry[]).filter(
            (p) => p && typeof p.id === 'string' && typeof p.file === 'string',
          )
        : [];
    } catch {
      entries = [];
    }
  })();
}

/** Return cached prop manifest entries (optionally filtered by category), or null while loading. */
export function propManifest(category?: string): PropEntry[] | null {
  if (!entries) {
    readManifest();
    return null;
  }
  return category ? entries.filter((p) => p.category === category) : [...entries];
}

async function parsePropGlb(buf: ArrayBuffer): Promise<PropArt> {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const loader = new GLTFLoader();
  // Embedded GLB textures are blob URLs. Grove permits them as images, while
  // ImageBitmapLoader fetches them as connections and the page blocks that.
  loader.register((parser) => {
    parser.textureLoader = new THREE.TextureLoader(loader.manager);
    return { name: 'GroveEmbeddedImages' };
  });
  const gltf = await loader.parseAsync(buf, '');
  return { scene: gltf.scene };
}

function pumpQueue(): void {
  while (inFlightCount < MAX_INFLIGHT && fetchQueue.length > 0) {
    const next = fetchQueue.shift()!;
    inFlightCount++;
    void (async () => {
      try {
        if (next.lod) {
          try {
            loaded.set(next.id, await loadBundle(next.lod));
            return;
          } catch (e) {
            console.warn('Loading original prop', next.id, e);
          }
        }
        const apiKey = import.meta.env?.VITE_GDRIVE_API_KEY as string | undefined;
        const remoteBase = import.meta.env?.VITE_ASSET_BASE_URL as string | undefined;
        const url =
          next.driveId && apiKey
            ? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(next.driveId)}?alt=media&key=${encodeURIComponent(apiKey)}`
            : remoteBase
              ? `${remoteBase.replace(/\/$/, '')}/models/props/${encodeURIComponent(next.file)}`
              : `${base()}models/props/${encodeURIComponent(next.file)}`;
        const r = await fetch(url);
        if (!r.ok) throw new Error(`${r.status}`);
        loaded.set(next.id, await parsePropGlb(await r.arrayBuffer()));
      } catch (e) {
        console.warn(`[3d] prop ${next.id} did not load`, e);
        loaded.set(next.id, 'none');
      } finally {
        inFlightCount = Math.max(0, inFlightCount - 1);
        pumpQueue();
      }
    })();
  }
}

function fetchProp(entry: PropEntry): void {
  loaded.set(entry.id, 'pending');
  fetchQueue.push(entry);
  pumpQueue();
}

/** Request a prop model by id: `'pending'`, `'none'`, or the cached `PropArt`. */
export function propArtFor(id: string): State {
  if (!id || !id.trim()) return 'none';
  const cached = loaded.get(id);
  if (cached !== undefined) return cached;
  if (!entries) {
    readManifest();
    return 'pending';
  }
  const entry = entries.find((p) => p.id === id);
  if (!entry) return 'none';
  fetchProp(entry);
  return 'pending';
}

/** Clone a prop with independent geometry & emissive-preserving toon materials. */
export function clonePropArt(art: PropArt, name?: string): THREE.Object3D {
  const copy = art.scene.clone(true);
  if (name) copy.name = name;
  copy.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    if (!isStreamSource(art.scene)) m.geometry = m.geometry.clone();
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const next = mats.map((x) => {
      const s = x as THREE.MeshStandardMaterial;
      const p = new THREE.MeshPhysicalMaterial({
        color: s.color?.clone() ?? new THREE.Color('#ffffff'),
        map: s.map ?? null,
        emissive: s.emissive?.clone() ?? new THREE.Color(0x000000),
        emissiveIntensity: s.emissiveIntensity ?? 1,
        emissiveMap: s.emissiveMap ?? null,
        vertexColors: !!s.vertexColors,
        normalMap: s.normalMap,
        normalScale: s.normalScale?.clone(),
        roughnessMap: s.roughnessMap,
        metalnessMap: s.metalnessMap,
        roughness: s.roughness ?? 0.8,
        metalness: s.metalness ?? 0,
        specularIntensity: (s as THREE.MeshPhysicalMaterial).specularIntensity ?? 0.5,
        transparent: false,
        side: s.side,
      });
      return TOON.on ? toonMaterial(p) : p;
    });
    m.material = Array.isArray(m.material) ? next : next[0]!;
  });
  bindBundle(copy, art.scene, copy);
  return copy;
}
