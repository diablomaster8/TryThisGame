/** Seeded branching hatch cracks and egg motion. */
import * as THREE from 'three';
import { EGG } from '../config/tuning';
import type { Nubbin } from '../sim/types';
import { crackStage, type CrackStage } from '../render/egg-crack-stage';

const CRACK_MAT = new THREE.LineBasicMaterial({ vertexColors: true, toneMapped: false });
const sparkMat = new THREE.PointsMaterial({ color: 0xffde78, size: 0.034, toneMapped: false });
export function crackLevel(n: Pick<Nubbin, 'hatchRemainingMs'>): CrackStage {
  return crackStage(n);
}
export function crackWarmObject(): THREE.Line {
  const geo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(),
    new THREE.Vector3(0, 0.1, 0),
  ]);
  geo.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1], 3));
  return new THREE.LineSegments(geo, CRACK_MAT);
}
type Fracture = {
  seed: string;
  level: CrackStage;
  start: number;
  first: number;
  line: THREE.LineSegments;
  sparks: THREE.Points;
  origin: THREE.Vector3;
};
const networks = new WeakMap<THREE.Mesh, Fracture>();
const dark = new THREE.Color('#341b2a'),
  light = new THREE.Color('#ffe184');
// Use a local sequence. A new egg gets its own pattern without touching simulation RNG.
function grow(shell: THREE.Mesh, seed: string, stage: number) {
  let state = 2166136261;
  for (const ch of seed + '/' + stage) state = Math.imul(state ^ ch.charCodeAt(0), 16777619);
  const rand = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const proxy = new THREE.Mesh(shell.geometry, shell.material);
  const ray = new THREE.Raycaster();
  shell.geometry.computeBoundingBox();
  const box = shell.geometry.boundingBox!;
  const half = (box.max.y - box.min.y) * 0.5;
  const radius = Math.max(box.max.x, box.max.z) * 2;
  const pts: THREE.Vector3[] = [];
  function surface(a: number, h: number) {
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    ray.set(new THREE.Vector3(radius * dir.x, h * half, radius * dir.z), dir.clone().negate());
    const hit = ray.intersectObject(proxy, false)[0];
    if (!hit) return new THREE.Vector3(0, h * half, 0);
    return hit.point.addScaledVector(dir, 0.002);
  }
  const azimuth = Math.PI / 2 + (stage - 1) * 2.4 + (rand() - 0.5) * 0.75;
  const latitude = (stage === 1 ? 0 : stage % 2 ? 0.35 : -0.32) + (rand() - 0.5) * 0.43;
  const origin = surface(azimuth, latitude);
  function branch(
    a: number,
    h: number,
    heading: number,
    length: number,
    steps: number,
    fork: boolean,
  ) {
    let last = surface(a, h);
    for (let j = 0; j < steps; j++) {
      const turn = heading + (rand() - 0.5) * 1.25;
      const da = length * Math.cos(turn),
        dh = length * 0.76 * Math.sin(turn);
      const next = Math.max(-0.91, Math.min(0.91, h + dh));
      for (let i = 1; i <= 3; i++) {
        const p = surface(a + (da * i) / 3, h + ((next - h) * i) / 3);
        pts.push(last, p);
        last = p;
      }
      a += da;
      h = next;
      if (fork && j === 2)
        branch(
          a,
          h,
          heading + (rand() > 0.5 ? 1 : -1) * (0.7 + rand() * 0.58),
          length * 0.67,
          3,
          false,
        );
      if (Math.abs(h) > 0.89) break;
    }
  }
  const spokes = stage === 1 ? 4 : 5;
  for (let j = 0; j < spokes; j++)
    branch(
      azimuth,
      latitude,
      (j * Math.PI * 2) / spokes + rand() * 0.43,
      0.085 + rand() * 0.059,
      4 + stage,
      j % 2 === 0,
    );
  return { pts, origin };
}
/** Reveal one growing network at each shake. Existing branches stay in place. */
export function updateCracks(
  shell: THREE.Mesh,
  level: CrackStage,
  identity: string | number = shell.uuid,
  now = 0,
  calm = false,
): void {
  const seed = String(identity);
  let net = networks.get(shell);
  if (net && (net.seed !== seed || net.level > level || !level)) {
    net.line.removeFromParent();
    net.line.geometry.dispose();
    net.sparks.geometry.dispose();
    networks.delete(shell);
    net = undefined;
  }
  if (!level) return;
  if (!net) {
    const line = new THREE.LineSegments(new THREE.BufferGeometry(), CRACK_MAT);
    const sparks = new THREE.Points(new THREE.BufferGeometry(), sparkMat);
    sparks.frustumCulled = false;
    sparks.geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(new Float32Array(36), 3),
    );
    line.add(sparks);
    shell.add(line);
    net = { seed, level: 0, start: now, line, sparks, first: 0, origin: new THREE.Vector3() };
    networks.set(shell, net);
  }
  if (net.level !== level) {
    const old = net.line.geometry.getAttribute('position');
    const positions: number[] = old ? Array.from(old.array) : [];
    for (let stage = net.level + 1; stage <= level; stage++) {
      const { pts, origin } = grow(shell, seed, stage);
      net.origin.copy(origin);
      net.first = positions.length / 3;
      for (const p of pts) positions.push(p.x, p.y, p.z);
    }
    net.line.geometry.dispose();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute(
      'color',
      new THREE.Float32BufferAttribute(new Float32Array(positions.length), 3),
    );
    net.line.geometry = geo;
    net.start = now;
    net.level = level;
  }
  const t = calm || now === 0 ? 1 : Math.min(1, Math.max(0, (now - net.start) / 650));
  const geo = net.line.geometry;
  if (t === 1 && geo.drawRange.count === geo.getAttribute('position').count && !net.sparks.visible)
    return;
  const colors = geo.getAttribute('color');
  const count = net.first + 2 * Math.ceil(((colors.count - net.first) * Math.min(1, t * 1.52)) / 2);
  geo.setDrawRange(0, count);
  for (let i = 0; i < count; i++) {
    const age = t - ((i - net.first) / Math.max(1, colors.count - net.first)) * 0.63;
    const intensity = i < net.first ? 0 : Math.max(0, 1 - 3 * age);
    colors.setXYZ(
      i,
      dark.r + (light.r - dark.r) * intensity,
      dark.g + (light.g - dark.g) * intensity,
      dark.b + (light.b - dark.b) * intensity,
    );
  }
  colors.needsUpdate = true;
  net.sparks.visible = t < 1;
  if (t < 1) {
    const points = net.sparks.geometry.getAttribute('position');
    for (let i = 0; i < points.count; i++) {
      const a = i * 2.4,
        r = t * (0.16 + 0.06 * (i % 4)),
        p = net.origin;
      points.setXYZ(
        i,
        p.x * (1 + t * 0.25) + r * Math.cos(a),
        p.y + t * (0.36 + 0.07 * (i % 3)) - 0.48 * t * t,
        p.z * (1 + t * 0.25) + r * Math.sin(a),
      );
    }
    points.needsUpdate = true;
  }
}

/** Wobble about the base of the egg. */
export function eggWobble(
  n: Pick<Nubbin, 'lastShakeMs' | 'hatchRemainingMs'>,
  simMs: number,
  nowMs: number,
  phase: number,
): { rz: number; squash: number } {
  if (simMs - n.lastShakeMs < EGG.shakeCooldownMs * 2) {
    const w = Math.sin((nowMs / 90) * Math.PI);
    return { rz: w * 0.28, squash: 1 - Math.abs(w) * 0.08 };
  }
  if (n.hatchRemainingMs < EGG.hatchMs * 0.5 && Math.floor(nowMs / 700) % 6 === 0)
    return { rz: Math.sin((nowMs / 120) * Math.PI) * 0.16, squash: 1 };
  return { rz: Math.sin(nowMs / 455 + phase) * 0.06, squash: 1 };
}
