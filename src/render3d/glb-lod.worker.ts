import { simplify, type Job } from './glb-reduce';

self.onmessage = async ({ data }: MessageEvent<Job>) => {
  try {
    const levels = await simplify(data);
    const transfer = new Set<ArrayBuffer>();
    for (const level of levels) if (level) transfer.add(level.buffer as ArrayBuffer);
    self.postMessage(levels, { transfer: [...transfer] });
  } catch {
    self.postMessage(null);
  }
};
