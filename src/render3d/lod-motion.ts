import type { Object3D } from 'three';
const cadence = new WeakMap<Object3D, number>();
export function setMotion(root: Object3D, px: number, level: number) {
  const hz = px === 0 ? 10 : px < 54 ? 15 : px < 120 ? 24 : px < 240 && level >= 2 ? 30 : 0;
  if (hz) cadence.set(root, 1 / hz);
  else cadence.delete(root);
}
export function motionStep(root: Object3D, pose: string) {
  if (/attack|happy|hurt|jump|swim|walk/.test(pose)) return 0;
  return (cadence.get(root) ?? 0) * 0.97;
}
