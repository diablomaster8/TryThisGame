import * as THREE from 'three';
import type { Job } from './glb-reduce';

const budgets = [150000, 80000, 32000, 12000, 4000];
const thresholds = [520, 260, 120, 54];
export function meshTier(px: number, previous: number, pressure: number) {
  let tier = 0;
  for (const [i, limit] of thresholds.entries()) {
    const band = previous < 0 ? 1 : previous <= i ? 0.88 : 1.12;
    if (px < limit * band) tier++;
  }
  return Math.max(tier, Math.min(4, pressure));
}

type Levels = (Uint32Array | null)[];
interface Part {
  source: THREE.BufferGeometry;
  levels?: Levels;
  original: Uint32Array;
  targets: number[];
}
interface Instance {
  meshes: { part: Part; geo: THREE.BufferGeometry; active: Uint32Array }[];
  tier: number;
  total: number;
  desired: number;
  activeTier: number;
  revision: number;
}
const library = new WeakMap<THREE.Object3D, Part[]>();
const instances = new WeakMap<THREE.Object3D, Instance>();
const queue: Part[] = [];
let worker: Worker | undefined;
let disabled = false;
let revision = 0;

// One worker, one primitive in flight. Avoid copying an entire crowd into the worker queue.
function pump() {
  const part = queue[0];
  if (!part) {
    worker?.terminate();
    worker = undefined;
    return;
  }
  const fallback = () => {
    disabled = true;
    queue.length = 0;
    worker?.terminate();
    worker = undefined;
  };
  try {
    worker ??= new Worker(new URL('./glb-lod.worker.ts', import.meta.url), { type: 'module' });
    worker.onerror = fallback;
    worker.onmessage = ({ data }: MessageEvent<Levels | null>) => {
      if (data) {
        part.levels = data;
        revision++;
      }
      queue.shift();
      pump();
    };
    const p = part.source.attributes.position!;
    const positions = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      positions[i * 3] = p.getX(i);
      positions[i * 3 + 1] = p.getY(i);
      positions[i * 3 + 2] = p.getZ(i);
    }
    const indices = part.original.slice();
    worker.postMessage({ indices, positions, targets: part.targets } satisfies Job, [
      indices.buffer,
      positions.buffer,
    ]);
  } catch {
    fallback();
  }
}

export function registerGlb(root: THREE.Object3D, source: THREE.Object3D, model: THREE.Object3D) {
  if (disabled || typeof Worker === 'undefined') return;
  let parts = library.get(source);
  if (!parts) {
    const all: Part[] = [];
    source.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      const g = (o as THREE.Mesh).geometry;
      const original = g.index
        ? new Uint32Array(g.index.array)
        : Uint32Array.from({ length: g.attributes.position!.count }, (_, i) => i);
      all.push({ source: g, original, targets: [] });
    });
    const total = all.reduce((n, p) => n + p.original.length / 3, 0);
    const idle = !queue.length;
    for (const part of all) {
      const n = part.original.length;
      // Keep tiny features intact. GLTFLoader normally splits materials into primitives.
      if (
        total <= 4000 ||
        n < 192 ||
        part.source.groups.length ||
        part.source.drawRange.count !== Infinity
      )
        continue;
      part.targets = budgets.map((b) => Math.max(48, Math.floor((b * n) / (3 * total)) * 3));
      queue.push(part);
    }
    library.set(source, all);
    parts = all;
    if (idle && queue.length) pump();
  }
  let i = 0;
  const state: Instance = {
    meshes: [],
    tier: -1,
    total: 0,
    desired: 0,
    activeTier: -1,
    revision: -1,
  };
  model.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh) return;
    const part = parts![i++]!;
    state.total += part.original.length;
    if (!part.targets.length) return;
    const geo = (o as THREE.Mesh).geometry;
    if (!geo.index) geo.setIndex(new THREE.BufferAttribute(part.original.slice(), 1));
    state.meshes.push({ part, geo, active: part.original });
  });
  state.desired = state.total;
  if (state.meshes.length) instances.set(root, state);
}

export function selectGlb(root: THREE.Object3D, px: number, pressure: number, capped = false) {
  const state = instances.get(root);
  if (!state) return false;
  // Measure the uncapped cost separately. Otherwise a reduced rig wins back its
  // budget on the next frame, and continually flips between the two levels.
  const desired = pressure < 0 ? -1 : meshTier(px, state.tier, pressure);
  const tier = capped ? 4 : desired;
  if (state.revision === revision && state.tier === desired && state.activeTier === tier)
    return true;
  state.tier = desired;
  state.revision = revision;
  state.activeTier = tier;
  state.desired = state.total;
  for (const m of state.meshes) {
    const normal = m.part.levels?.[desired] ?? m.part.original;
    state.desired += normal.length - m.part.original.length;
    const next = m.part.levels?.[tier] ?? m.part.original;
    if (m.active === next) continue;
    const index = m.geo.index!;
    index.array.set(next);
    index.clearUpdateRanges();
    index.addUpdateRange(0, next.length);
    index.needsUpdate = true;
    m.geo.setDrawRange(0, next === m.part.original ? Infinity : next.length);
    m.active = next;
  }
  return true;
}

export function glbCost(root: THREE.Object3D, full: number) {
  const state = instances.get(root);
  return state ? Math.ceil((full * state.desired) / state.total) : full;
}
