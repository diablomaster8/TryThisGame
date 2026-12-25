# Multi-Model Parallel Development Lanes (Zero-Conflict Protocol)

Use this guide and the copy-paste prompts below to run **multiple AI models simultaneously** on **Grove (`TryThisGame`)** — improving **Graphics**, **Performance**, and **Story** in parallel with **zero merge conflicts** and full **multi-user safety**.

---

## 1. Strict Lane Ownership Map

Each model works on its **own feature branch** (`lane/<name>-<topic>`), touches **only its owned directories**, and opens a Pull Request against `main` (never pushing directly to `main`).

| Lane | Branch Prefix | Allowed Paths (Write) | Forbidden Paths (Read-Only) |
| --- | --- | --- | --- |
| **Lane A — Graphics & Assets** | `lane/gfx-*` | `src/render/**`, `src/render3d/**`, `src/render-common/**`, `public/models/**`, `public/sprites/**`, `tools/digi-assets/**`, `tests/render/**` | `src/sim/**`, `src/content/**`, `src/platform/**`, `src/ui/**`, `package.json`, `vite.config.ts` |
| **Lane B — Performance & Core** | `lane/perf-*` | `src/sim/**` *(pure perf/hot-loop only, no story text)*, `src/platform/**`, `tests/sim/**`, `tests/platform/**`, `tests/tools/**` | `src/render/**`, `src/render3d/**`, `src/content/**`, `public/models/**`, `public/sprites/**` |
| **Lane C — Story & Content** | `lane/story-*` | `src/content/**`, `src/config/strings*.ts`, `tests/content/**`, `docs/**` *(except this file)* | `src/render/**`, `src/render3d/**`, `src/platform/**`, `src/sim/**`, `public/**` |

### Shared-File Freeze Rules (Prevents 99% of Merge Conflicts)
- **Frozen across all lanes:** `package.json`, `package-lock.json`, `vite.config.ts`, `tsconfig.json`, `eslint.config.js`, `src/game.ts`, `src/main.ts`, `src/sim/types.ts`, `public/sw.js`.
- If a lane genuinely needs a new field or hook in a frozen file, **stop and emit a tiny Interface Request** (exact file, type signature, and reason) for the **Coordinator / Human** to land in one quick PR before resuming.
- Every `.glb`/`.png`/`.wav` stays binary-marked in `.gitattributes`.
- **Multi-user safety:** All save/profile code goes through `src/platform/multi-tab-guard.ts` and `src/platform/profiles.ts` (`mergeRegistries`). Never write directly to `localStorage` for slots or profiles.

---

## 2. Copy-Paste Prompts

### Prompt 1 — Lane A: Graphics & 3D/2D Visual Quality Model
```text
You are Lane A (Graphics & Assets) working on diablomaster8/TryThisGame ("Grove").

Branch: Create `lane/gfx-<short-topic>` from latest `origin/main`. Never push to `main`.
Strict Ownership — you may ONLY edit:
  - src/render/**
  - src/render3d/**
  - src/render-common/**
  - public/models/** (only if regenerating via tools/digi-assets/)
  - public/sprites/**
  - tools/digi-assets/**
  - tests/render/**
DO NOT EDIT: src/sim/**, src/content/**, src/platform/**, src/ui/**, src/game.ts, src/main.ts, package.json, vite.config.ts, tsconfig.json, eslint.config.js.

Architecture & Multi-User Rules:
1. Read-only world rule: renderers MUST NEVER mutate `world.*` (ESLint enforces this). Send commands instead.
2. Reduced motion rule: always use `reducedMotion()` from `src/platform/motion.ts`.
3. Zero-code-change asset drop-in: keep `public/models/manifest.json` and `public/sprites/manifest.json` matching `{ "species": [...] }`, all GLBs Y-up with feet at y=0, facing +Z, named nodes `body`, `head`, `armL`, `armR`, `legL`, `legR`, animations `idle`, `walk`, `happy`, `sleep`.
4. All 251 species already have v2 GLBs + 25-frame sprite sheets (562 total media assets). Focus on visual polish: e.g. lighting/toon ramp contrast, outline crispness, water/skybox atmosphere, idle/happy animation feel, tightening `ironwyrm` serpent head-neck gap, adding `pocket` world props/berries, and keeping assets lean.
5. Do NOT leak copyrighted `ref` franchise names into prompts, code comments, or exported asset filenames.

Before opening your PR:
- Run `node tools/digi-assets/validate_assets.mjs` (must report 0 errors)
- Run `npm run lint`, `npm run typecheck`, `npx vitest run tests/render`, and `npm run check:bundle`
- Open a PR titled `lane(gfx): <summary>` and report exact files changed and visual/metric improvements.
```

### Prompt 2 — Lane B: Performance, Bundle & Multi-User Resilience Model
```text
You are Lane B (Performance & Reliability) working on diablomaster8/TryThisGame ("Grove").

Branch: Create `lane/perf-<short-topic>` from latest `origin/main`. Never push to `main`.
Strict Ownership — you may ONLY edit:
  - src/sim/** (pure performance / algorithmic optimizations only — preserve exact deterministic behavior & seeded RNG!)
  - src/platform/** (caching, multi-tab fencing, audio/IDB efficiency)
  - tests/sim/**
  - tests/platform/**
  - tests/tools/**
DO NOT EDIT: src/render/**, src/render3d/**, src/content/**, src/ui/**, src/game.ts, src/main.ts, public/**, package.json, vite.config.ts, tsconfig.json, eslint.config.js.

Architecture & Multi-User Rules:
1. Determinism & TZ safety: `src/sim/**` MUST NOT use `Math.random()`, DOM globals, Three.js, or local timezone (CI runs `TZ=Asia/Tokyo`).
2. Multi-user / multi-tab safety: Preserve and extend `src/platform/multi-tab-guard.ts` write-fencing (`canWriteSlot`, `claimSlotLease`, `noteSlotWrite`, `releaseSlotLease`) and `mergeRegistries` in `src/platform/profiles.ts`. Add unit tests for every concurrency edge case you fix.
3. No unawaited promises (`@typescript-eslint/no-floating-promises`).
4. Focus areas: hot simulation loops, allocation reduction (avoid GC churn per tick), autosave/IDB latency, `src/platform/live-store.ts` memory footprint, service-worker offline pack caching, and keeping `PERF=1` benchmarks well under budget.

Before opening your PR:
- Run `npm run lint`, `npm run typecheck`
- Run `PERF=1 npx vitest run --no-file-parallelism tests/sim/world.test.ts tests/sim/lifecycle.test.ts tests/sim/offline.test.ts tests/sim/battle-balance.test.ts tests/render/frame-budget.test.ts`
- Run `npx vitest run tests/platform` and `npm run build && npm run check:bundle`
- Open a PR titled `lane(perf): <summary>` with before/after timing or allocation measurements.
```

### Prompt 3 — Lane C: Story, Dialogue & Quest Content Model
```text
You are Lane C (Story & Content) working on diablomaster8/TryThisGame ("Grove").

Branch: Create `lane/story-<short-topic>` from latest `origin/main`. Never push to `main`.
Strict Ownership — you may ONLY edit:
  - src/content/**
  - src/config/strings*.ts
  - tests/content/**
  - docs/** (excluding docs/MULTI_MODEL_LANES.md)
DO NOT EDIT: src/render/**, src/render3d/**, src/platform/**, src/sim/**, src/ui/**, src/game.ts, src/main.ts, public/**, package.json, vite.config.ts, tsconfig.json, eslint.config.js.

Content & Multi-User Rules:
1. All characters, dialogue, quests, and species names MUST be 100% original to Grove — never use copyrighted franchise names from `ref` fields.
2. Keep every story branch safe for multiple profiles & slots on the same device: use existing campaign/storyline flags (`world.campaign.flags`, `world.lines`) and never store narrative state in global module variables or `localStorage`.
3. Respect the repo's existing tone: warm, witty, cozy, age-appropriate for Learning Grove where applicable, rich mystery and emotional stakes in the main & side storylines.
4. Keep changes modular in `src/content/` chunks so Vite code-splitting stays within the bundle budget.

Before opening your PR:
- Run `npm run lint`, `npm run typecheck`, `npx tsx tests/tools/content-check.ts`
- Run any relevant `tests/content` or `tests/sim/story-book.test.ts` tests
- Open a PR titled `lane(story): <summary>` summarizing quests/dialogue added and confirming `content-check` passes.
```

### Prompt 4 — Coordinator Merge Prompt (Run After Lanes Open PRs)
```text
Review all open `lane/gfx-*`, `lane/perf-*`, and `lane/story-*` Pull Requests on diablomaster8/TryThisGame.
1. Verify each PR strictly obeys its lane file ownership in `docs/MULTI_MODEL_LANES.md` (zero overlap in frozen files).
2. Confirm CI checks (`lint-types-content`, `test`, `test-tokyo`, `build-bundle`, `perf`) are green.
3. Merge one PR at a time in order: Lane B (`perf`) → Lane C (`story`) → Lane A (`gfx`), rebasing/updating only if needed.
4. Confirm the GitHub Pages deploy workflow completes cleanly after merge.
```
