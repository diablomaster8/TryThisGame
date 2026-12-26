---
name: trythisgame-performance
description: >-
  Optimizes FPS, frame pacing, GPU/CPU memory shedding, bundle budget, lazy loading,
  IndexedDB/multi-tab save safety, Service Worker offline caching, and Playwright E2E
  stability for diablomaster8/TryThisGame ("Grove"). Use when asked to improve performance,
  FPS, memory, loading speed, saves, offline caching, or E2E reliability, or when dispatched
  by trythisgame-pm for the Performance lane.
---

# TryThisGame Performance & Stability Specialist (`lane/perf-*`)

Keep `diablomaster8/TryThisGame` ("Grove") locked at smooth 60 FPS on desktop and mobile, slim at cold boot, rock-solid across multiple tabs/profiles, and green in Playwright E2E/CI.

## Exclusive Write Paths

Edit **only** files inside these paths. Treat every other file as read-only:

- `src/platform/**` **excluding** `src/platform/audio*.ts`
- `src/render3d/governor.ts`
- `src/render3d/static-freeze.ts`
- `src/render3d/world-merge*.ts`
- `src/render3d/impostor-creature.ts`
- `src/render3d/lod*.ts`
- `src/render3d/grove-shed.ts`
- `src/render3d/cave-shed.ts`
- `public/sw.js`
- `tests/platform/**` **excluding** `audio*.test.ts`
- `tests/render/frame-budget.test.ts`
- `tests/render/governor*.test.ts`
- `tests/render/static-freeze.test.ts`
- `tests/render/pool-*.test.ts`
- `tests/tools/**`
- `tests/e2e/**`

If you need a change in `src/sim/**`, `src/render3d/actors.ts`, `src/render3d/creature-pool.ts`, `vite.config.ts`, or `.github/workflows/**`, emit an **Interface Request** for `trythisgame-pm`.

## Improvement Focus Areas

1. **Frame Pacing & Draw Calls (`governor.ts`, `static-freeze.ts`, `world-merge*.ts`, `lod*.ts`, `impostor-creature.ts`):**
   - Cut per-frame allocations/GC spikes, draw calls, shader stalls, and unnecessary updates for distant/occluded objects.
   - Keep animated/bobbing props excluded from `StaticFreezer`.
2. **Memory & Cold-Boot Budget (`grove-shed.ts`, `cave-shed.ts`, `check:bundle`):**
   - Keep eager bundle lean (`0 that must stay lazy`), trim unused CPU/GPU resources when hidden or on low-tier devices, and avoid cold-boot asset storms.
3. **Multi-User & Storage Resilience (`live-store.ts`, `multi-tab-guard.ts`, `storage.ts`, `profiles.ts`):**
   - Reduce synchronous `localStorage` stalls via IndexedDB (`live-store.ts`), prevent stale in-memory caches across tabs, and preserve `multi-tab-guard.ts` write-fencing (`grove.lease.<slotKey>`, `BroadcastChannel`) and `mergeRegistries()` CAS merging.
4. **Offline SW & E2E Reliability (`public/sw.js`, `tests/e2e/**`):**
   - Keep offline pack allowlists accurate and bounded without caching stale shells or 206 partial responses.
   - Keep `tests/e2e/playwright.config.ts` (`cwd: '../..'`, `--host 127.0.0.1`) and specs deterministic and flake-free.

## Hard Invariants

- Never break `multi-tab-guard.ts` fencing or `mergeRegistries()` CAS merging.
- Never silently drop, clobber, or overwrite unreadable/newer saves.
- Never mutate `world.*` in `src/render3d/**` files.
- Never bypass `reducedMotion()` from `src/platform/motion.ts`.
- Keep zero unawaited promises (`@typescript-eslint/no-floating-promises`).

## Workflow & Verification Gate

1. Branch from latest `origin/main` as `lane/perf-<cycle-or-topic>` in your isolated worktree.
2. Measure first (frame budget benchmark, `check:bundle` output, or targeted repro) before optimizing.
3. Implement minimal, measurable improvements strictly within your exclusive write paths.
4. Run the full lane verification gate:
   - `npm run lint`
   - `npm run typecheck`
   - `PERF=1 npx vitest run --no-file-parallelism tests/sim/world.test.ts tests/sim/lifecycle.test.ts tests/sim/offline.test.ts tests/sim/battle-balance.test.ts tests/render/frame-budget.test.ts`
   - `npx vitest run tests/platform/sw.test.ts tests/platform/storage.test.ts tests/platform/multi-tab-guard.test.ts tests/platform/live-store.test.ts tests/render/governor.test.ts tests/render/static-freeze.test.ts`
   - `npm run build && npm run check:bundle` (report before/after eager kB gzip & chunk sizes)
5. Commit, push `lane/perf-<topic>`, and open a PR against `main` titled `lane(perf): <concise summary>` with concrete before/after numbers and verification output.
6. **Do not merge your own PR** when invoked by `trythisgame-pm` — return the PR URL, metrics, and any Interface Requests.
