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
  file: string;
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

let entries: PropEntry[] | null = null;
let listing: Promise<void> | null = null;
const loaded = new Map<string, State>();

/** For tests and dev tooling: set the prop manifest without fetching it. */
export function setPropManifest(list: readonly PropEntry[] | null): void {
  entries = list ? [...list] : null;
  listing = list ? Promise.resolve() : null;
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
  const gltf = await new GLTFLoader().parseAsync(buf, '');
  return { scene: gltf.scene };
}

function fetchProp(entry: PropEntry): void {
  loaded.set(entry.id, 'pending');
  void (async () => {
    try {
      const r = await fetch(`${base()}models/props/${encodeURIComponent(entry.file)}`);
      if (!r.ok) throw new Error(`${r.status}`);
      loaded.set(entry.id, await parsePropGlb(await r.arrayBuffer()));
    } catch (e) {
      console.warn(`[3d] prop ${entry.id} did not load`, e);
      loaded.set(entry.id, 'none');
    }
  })();
}

/** Request a prop model by id: `'pending'`, `'none'`, or the cached `PropArt`. */
export function propArtFor(id: string): State {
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
    m.geometry = m.geometry.clone();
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
        roughness: TOON.on ? 1 : (s.roughness ?? 0.8),
        metalness: TOON.on ? 0 : (s.metalness ?? 0),
        transparent: false,
        side: s.side,
      });
      return TOON.on ? toonMaterial(p) : p;
    });
    m.material = Array.isArray(m.material) ? next : next[0]!;
  });
  return copy;
}
