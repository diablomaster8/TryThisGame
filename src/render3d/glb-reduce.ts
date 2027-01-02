import { MeshoptSimplifier as opt } from 'meshoptimizer/simplifier';

export interface Job {
  indices: Uint32Array;
  positions: Float32Array;
  targets: number[];
}

export async function simplify(job: Job) {
  await opt.ready;
  const { indices, positions, targets } = job;
  // Keep original vertex IDs so UVs, weights, morph targets and normals remain aligned.
  let best = indices;
  return targets.map((target, i) => {
    if (target >= indices.length) return null;
    const [out] = opt.simplify(
      indices,
      positions,
      3,
      target,
      [0.002, 0.005, 0.012, 0.025, 0.05][i]!,
      ['LockBorder'],
    );
    // Avoid replacing a distant silhouette for a negligible reduction in draw cost.
    if (out.length >= 3 && out.length < best.length * 0.95) best = out;
    return best === indices ? null : best;
  });
}
