import * as THREE from 'three';
import { meshTier } from './glb-lod';

interface Bundle {
  id: string;
  tier: number;
  load: (tier: number) => Promise<THREE.Object3D>;
  ready: Map<number, THREE.Mesh[]>;
  pending: Set<number>;
  failed: Set<number>;
  used: Map<number, number>;
  members: Set<WeakRef<Copy>>;
  counts: Map<number, number>;
}
const sources = new WeakMap<THREE.Object3D, Bundle>();
type Copy = {
  bundle: Bundle;
  meshes: THREE.Mesh[];
  tier: number;
  desired: number;
  frames: number;
  original: number;
  cost: number;
};
const copies = new WeakMap<THREE.Object3D, Copy>();
const textures = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap'] as const;
function parts(source: THREE.Object3D) {
  const result: THREE.Mesh[] = [];
  source.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) result.push(o as THREE.Mesh);
  });
  return result;
}
function triangles(meshes: THREE.Mesh[]) {
  return meshes.reduce(
    (n, m) => n + (m.geometry.index?.count ?? m.geometry.attributes.position!.count) / 3,
    0,
  );
}
export function registerBundle(
  source: THREE.Object3D,
  id: string,
  tier: number,
  load: Bundle['load'],
) {
  sources.set(source, {
    id,
    tier,
    load,
    ready: new Map([[tier, parts(source)]]),
    pending: new Set(),
    failed: new Set(),
    used: new Map(),
    members: new Set(),
    counts: new Map([[tier, triangles(parts(source))]]),
  });
}
export function isStreamSource(source: THREE.Object3D) {
  return sources.has(source);
}
export function bindBundle(root: THREE.Object3D, source: THREE.Object3D, model: THREE.Object3D) {
  const bundle = sources.get(source);
  if (!bundle) return false;
  const meshes = parts(model),
    original = triangles(meshes);
  // The baked geometry is immutable. Pose and material state remain instance-local.
  const base = bundle.ready.get(bundle.tier)!;
  for (let i = 0; i < meshes.length; i++) meshes[i]!.geometry = base[i]!.geometry;
  copies.set(root, {
    bundle,
    meshes,
    tier: bundle.tier,
    desired: -1,
    frames: 0,
    original,
    cost: original,
  });
  bundle.members.add(new WeakRef(copies.get(root)!));
  return true;
}
export function hasBundle(root: THREE.Object3D) {
  return copies.has(root);
}
const scheduled = new WeakSet<Bundle>();
function scheduleRelease(bundle: Bundle) {
  if (scheduled.has(bundle)) return;
  scheduled.add(bundle);
  setTimeout(() => {
    scheduled.delete(bundle);
    releaseCold(bundle);
  }, 16000);
}
function releaseCold(bundle: Bundle) {
  for (const member of bundle.members) if (!member.deref()) bundle.members.delete(member);
  for (const [tier, time] of bundle.used) {
    if (tier === bundle.tier) continue;
    if (performance.now() - time < 15000) {
      scheduleRelease(bundle);
      continue;
    }
    let active = false;
    for (const ref of bundle.members) {
      if (ref.deref()?.tier === tier) {
        active = true;
        break;
      }
    }
    if (active) continue;
    for (const mesh of bundle.ready.get(tier) ?? []) {
      mesh.geometry.dispose();
      const mat = mesh.material as THREE.MeshStandardMaterial;
      for (const key of textures) mat[key]?.dispose();
      mat.dispose();
    }
    bundle.ready.delete(tier);
    bundle.used.delete(tier);
  }
}
function request(bundle: Bundle, tier: number) {
  if (bundle.ready.has(tier) || bundle.pending.size || bundle.failed.has(tier)) return;
  bundle.pending.add(tier);
  void bundle
    .load(tier)
    .then((source) => {
      const next = parts(source),
        base = bundle.ready.get(bundle.tier)!;
      if (
        next.length !== base.length ||
        next.some((m, i) => {
          const other = base[i]!;
          if (
            m.name !== other.name ||
            m.type !== other.type ||
            Array.isArray(m.material) ||
            Array.isArray(other.material) ||
            m.material.name !== other.material.name
          )
            return true;
          if ((m as THREE.SkinnedMesh).isSkinnedMesh) {
            const a = (m as THREE.SkinnedMesh).skeleton.bones,
              b = (other as THREE.SkinnedMesh).skeleton.bones;
            if (a.length !== b.length || a.some((bone, j) => bone.name !== b[j]!.name)) return true;
          }
          return false;
        })
      )
        throw Error('Incompatible Grove LOD');
      bundle.ready.set(tier, next);
      bundle.counts.set(tier, triangles(next));
      bundle.used.set(tier, performance.now());
      scheduleRelease(bundle);
    })
    .catch((e) => {
      bundle.failed.add(tier);
      console.warn('Using resident level', bundle.id, tier, e);
    })
    .finally(() => bundle.pending.delete(tier));
}
export function streamCost(root: THREE.Object3D, total: number) {
  const c = copies.get(root);
  return c ? Math.ceil((total * c.cost) / c.original) : total;
}
export function streamTier(root: THREE.Object3D, px: number, pressure: number, capped: boolean) {
  const c = copies.get(root);
  if (!c) return false;
  const bundle = c.bundle;
  const normal = pressure < 0 ? bundle.tier : meshTier(px, c.desired, pressure);
  const tier = capped ? 4 : normal;
  c.cost = bundle.counts.get(normal) ?? c.original;
  if (tier !== c.desired) {
    c.desired = tier;
    c.frames = 0;
  }
  if (tier === c.tier) return true;
  const incoming = bundle.ready.get(tier);
  if (!incoming) {
    // A pan or a transient governor change should not download a multi-MB upgrade.
    const stableFrames = tier < bundle.tier ? 24 : 4;
    if (++c.frames >= stableFrames) request(bundle, tier);
    return true;
  }
  for (let i = 0; i < c.meshes.length; i++) {
    const mesh = c.meshes[i]!,
      src = incoming[i]!,
      prev = mesh.geometry;
    const mat = mesh.material as THREE.MeshPhysicalMaterial,
      from = src.material as THREE.MeshStandardMaterial;
    mesh.geometry = src.geometry;
    for (const child of mesh.children)
      if ((child as THREE.Mesh).geometry === prev) (child as THREE.Mesh).geometry = mesh.geometry;
    if (prev !== bundle.ready.get(c.tier)![i]!.geometry) prev.dispose();
    for (const key of textures) {
      if (!!mat[key] !== !!from[key]) mat.needsUpdate = true;
      mat[key] = from[key] ?? null;
    }
  }
  if (c.tier !== bundle.tier) {
    bundle.used.set(c.tier, performance.now());
    scheduleRelease(bundle);
  }
  c.tier = tier;
  return true;
}
