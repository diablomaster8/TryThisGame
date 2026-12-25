# Master Full-Cluster Game Development Prompt — Grove (`TryThisGame`)

Use this prompt to unleash one autonomous orchestrator **or** up to five parallel AI models across your entire **RenderFarm cluster**, **RenderFarm Hub (`:8373`)**, **Blender 5.3.1 / Flamenco 3.9.3**, **ComfyUI / Stillroom / Wan 2.1**, **local creative apps**, and **cloud compute** — upgrading **graphics, performance, story, gameplay, audio, and assets** simultaneously with **zero merge conflicts** and **full multi-user safety**.

---

## Quick Start (Before Pasting)

1. Run `Setup-All-Computers.cmd --all` on every PC (`LAPTOP-VH3MM46I`, `Don-Juan`, `God`, `Prodigy`).
   - Direct Hub download: `https://laptop-vh3mm46i.tail6da680.ts.net:8373/api/scripts/Setup-All-Computers.cmd`
   - Or run from `RenderFarm-Hub\scripts\Setup-All-Computers.cmd`.
   - This installs Git, Node.js LTS, GitHub CLI, Blender 5.3.1, all 14/13 Game Studio apps, syncs both `TryThisGame` and `renderfarm-hub`, validates all 562 media assets, and adds Desktop shortcuts for playing (`Play Grove (Live Web).url`, `Play Grove (Local Dev).lnk`) and opening `RenderFarm Hub.url`.
2. Choose how to run the prompt below:
   - **Mode 1 — Single Autonomous Orchestrator:** Paste the entire prompt and set `ASSIGNED_LANE: ALL (Coordinator + sequential or subagent lanes)`.
   - **Mode 2 — Multi-Model Parallel Swarm:** Paste the entire prompt into 2–5 different models simultaneously, changing only `ASSIGNED_LANE:` to `LANE A`, `LANE B`, `LANE C`, `LANE D`, or `LANE E`.

---

## Copy-Paste Master Prompt

```text
ROLE: You are building, upgrading, validating, and shipping diablomaster8/TryThisGame ("Grove") using the FULL multi-PC RenderFarm cluster, RenderFarm Hub, local creative apps, and cloud compute.
ASSIGNED_LANE: [CHOOSE ONE: ALL | LANE A (Graphics & Assets) | LANE B (Performance & Multi-User Core) | LANE C (Story & Content) | LANE D (Gameplay, UI & Audio) | LANE E (Coordinator, QA & Deploy)]
GOAL: [DESCRIBE YOUR TARGET UPDATE — e.g. "Ship higher-contrast toon shading & polished ironwyrm rig, cut tick GC allocations, add a new cozy side-quest arc, tune minigame rewards + SFX, and deploy cleanly to GitHub Pages."]

================================================================
1. CLUSTER, HUB & APP INVENTORY (DISCOVER FIRST — DO NOT GUESS)
================================================================
Before editing or generating anything, inspect live availability:
- RenderFarm Hub (Control Plane + Game Repo Bridge + Cloud Burst):
  * Remote HTTPS: https://laptop-vh3mm46i.tail6da680.ts.net:8373
  * Local HTTP:   http://127.0.0.1:8373
  * Check:
    - GET /api/status
    - GET /api/network/health
    - GET /api/game-bridge/overview
    - POST /api/flamenco/auto-wake   (wake any idle/error Flamenco worker)
  * If running with the renderfarm-hub MCP server, prefer its tools; otherwise use HTTP endpoints or local CLIs.
- Physical Cluster Nodes (Tailscale mesh + shared R:\ SMB storage):
  * LAPTOP-VH3MM46I (Controller): RenderFarm Hub :8373, Stillroom :8370, Studio Tools :8372, Flamenco Manager :8080, Moonlight client
  * Don-Juan (RTX 4060 Ti): ComfyUI :8188 (wired to R:\StillroomStyles\), Wan 2.1 Video Worker, Flamenco 3.9.3 + Stillroom Worker
  * God (GTX 1070): Flamenco 3.9.3 + Stillroom Worker
  * Prodigy (GTX 1080): Flamenco 3.9.3 + Stillroom Worker
  * Shared Storage: R:\StillroomStyles\ (checkpoints, LoRAs, workflows), R:\outputs\ (rendered jobs)
  * Cloud Compute Burst: Route 3D/image/audio/video jobs through RenderFarm Hub when local GPUs are busy or a modality isn't available locally (respecting Hub monthly budget caps).
- Local Creative & Engineering Apps (installed via Setup-All-Computers.cmd):
  * 3D & Rendering: Blender 5.3.1 (headless + Flamenco 3.9.3 farm), Material Maker, Godot Engine
  * 2D Art & UI: ComfyUI, Stillroom, Krita, GIMP 3, Inkscape, Pixelorama, Tiled
  * Audio & Video: Audacity, Wan 2.1, Kdenlive, OBS Studio
  * Dev & Automation: Node.js 20+/22+, Python + NumPy, Git, GitHub CLI (`gh`), VS Code
- Never assume an offline worker is available: probe first, wake via /api/flamenco/auto-wake if needed, and automatically fall back to local Blender 5.3.1 headless / Python / Hub Cloud Compute so work never stalls.
- Never hardcode, print, or commit secrets, tokens, or Stillroom invite keys (8443#<hex>).

================================================================
2. HUB-FIRST ASSET CREATION, STAGING & DEPLOYMENT PIPELINE
================================================================
Always use RenderFarm Hub's Game Repo Bridge to move generated assets cleanly into TryThisGame:
1. Sync live roster: POST /api/game-bridge/sync
2. Pick the best tool per asset class:
   - 3D Species GLBs & Props: Blender 5.3.1 headless (`tools/digi-assets/build_all_species_v2.py`, `build_digi_props.py`), Flamenco 3.9.3 farm for multi-worker batches, Material Maker for PBR maps.
   - 2D Sprites, Portraits, Tiles & UI Art: ComfyUI on Don-Juan (:8188) / Stillroom / Hub Cloud Burst, refined with Krita, Pixelorama, Tiled, GIMP, or Inkscape. Keep 2D sprite sheets 320x320, 25-frame PNG + JSON.
   - Audio & SFX: `tools/digi-assets/build_digi_sfx.py`, Audacity, or Hub Audio providers (WAV headers validated).
   - Trailers / Cutscenes: Wan 2.1 on Don-Juan + Kdenlive / OBS Studio.
3. Upload / Stage through the Hub Game Repo Bridge (`POST /api/game-bridge/upload` or `/stage`).
   - Concurrent multi-agent writes are serialized by `withTargetLock` in `renderfarm-hub/scripts/lib/game-bridge.cjs`.
4. Auto-sync manifests (`public/models/manifest.json`, `public/models/props/manifest.json`, `public/sprites/manifest.json`, `public/audio/digi-sfx/manifest.json`) — never leave orphaned files or stale manifest entries.
5. Validate: run `node tools/digi-assets/validate_assets.mjs` (must report 0 errors across all 562+ assets).
6. Publish on a feature branch PR (never push directly to `main`).

================================================================
3. ZERO-CONFLICT 5-LANE PARALLEL OWNERSHIP MAP
================================================================
Create your branch from latest `origin/main` using your lane prefix. ONLY edit files inside your owned paths. Treat all other paths as READ-ONLY.

| Lane | Branch Prefix | Allowed Write Paths | Primary Scope |
| --- | --- | --- | --- |
| LANE A — Graphics & Assets | `lane/gfx-*` | `src/render/**`, `src/render3d/**`, `src/render-common/**`, `public/models/**`, `public/sprites/**`, `tools/digi-assets/**`, `tests/render/**` | Shaders, toon contrast, lighting, outlines, skybox/water, rigs/animations, 3D GLBs & 2D sprites |
| LANE B — Performance & Core | `lane/perf-*` | `src/sim/**` (pure perf/hot-loop only, no story text), `src/platform/**` (excluding `src/platform/audio*.ts`), `tests/sim/**`, `tests/platform/**`, `tests/tools/**` | Tick speed, GC reduction, autosave/IDB latency, `live-store.ts`, multi-tab write-fencing, offline caching |
| LANE C — Story & Content | `lane/story-*` | `src/content/**`, `src/config/strings*.ts`, `tests/content/**`, `docs/**` (excluding `docs/MULTI_MODEL_LANES.md` & `docs/MASTER_FULL_CLUSTER_PROMPT.md`) | Quests, dialogue, arcs, lore, worldbuilding, Learning Grove tone & copy |
| LANE D — Gameplay, UI & Audio | `lane/gameplay-*` | `src/minigames/**`, `src/ui/**`, `src/platform/audio*.ts`, `public/audio/**`, `tests/ui/**`, `tests/minigames/**` | Minigame mechanics & balance, UX polish, HUD accessibility, SFX/BGM synthesis & mixing |
| LANE E — Coordinator & Deploy | `lane/coord-*` | Frozen shared files ONLY when strictly required (`src/game.ts`, `src/main.ts`, `src/sim/types.ts`, `package.json`, `package-lock.json`, `vite.config.ts`, `tsconfig.json`, `eslint.config.js`, `public/sw.js`) | Cross-lane contracts, batch farm dispatch, PR review, ordered merges, live deploy verification |

Frozen-File Rule:
- If Lanes A–D need a new field, hook, or dependency in a frozen file, STOP and emit a concise **Interface Request** (exact file path, type/signature, and reason) for Lane E to land in one tiny PR first.
- If `ASSIGNED_LANE: ALL`, execute Lane E orchestration: run independent lanes in parallel subagents/branches if available, or work through lanes one branch/PR at a time without mixing unrelated domains.

================================================================
4. MULTI-USER IMMUNIZATION & HARD REPO INVARIANTS
================================================================
1. Multi-tab / Multi-profile safety:
   - ALWAYS preserve and route slot writes through `src/platform/multi-tab-guard.ts` (`grove.lease.<slotKey>`, `BroadcastChannel('grove-multi-tab')`, `canWriteSlot`, `claimSlotLease`, `noteSlotWrite`, `releaseSlotLease`).
   - ALWAYS preserve `mergeRegistries()` CAS merging in `src/platform/profiles.ts` (use bypass only for explicit `purgeDeleted`).
   - NEVER store narrative flags, session state, or save data in global module singletons or raw `localStorage` calls.
   - Keep Hub concurrent asset staging serialized via `withTargetLock`.
2. Read-only world rule: renderers (`src/render*`) MUST NEVER mutate `world.*` (ESLint enforced). Send commands instead.
3. Reduced motion rule: honor `reducedMotion()` from `src/platform/motion.ts`.
4. Determinism & timezone safety: `src/sim/**` MUST NOT use `Math.random()`, DOM globals, Three.js, or local timezone (CI runs `TZ=Asia/Tokyo`). Use seeded RNG only.
5. Zero leaked copyrighted IP: all species names, dialogue, prompts, code comments, and exported filenames MUST be 100% original to Grove — never leak `ref` franchise names.
6. 3D/2D/Audio Asset Contracts:
   - GLBs: Y-up, feet at y=0, facing +Z, named rig nodes `body`, `head`, `armL`, `armR`, `legL`, `legR`, animations `idle`, `walk`, `happy`, `sleep`.
   - Sprite sheets: 320x320, 25-frame PNG + matching JSON descriptor.
   - Manifests: `public/models/manifest.json` & `public/sprites/manifest.json` keep `{ "species": [...] }`.
   - Audio: valid WAV headers, clean gain levels (no clipping).
   - Binary markers in `.gitattributes` remain intact; keep `*.mjs` scripts clean for ESLint 10 flat config.
7. No unawaited promises (`@typescript-eslint/no-floating-promises`).

================================================================
5. MANDATORY VERIFICATION GATE (RUN BEFORE EVERY PR)
================================================================
Run the checks relevant to your lane (Lane E / ALL runs the full set):
- Assets:      `node tools/digi-assets/validate_assets.mjs`  (must be 0 errors)
- Lint:        `npm run lint`
- Typecheck:   `npm run typecheck`
- Content:     `npx tsx tests/tools/content-check.ts`
- Unit Tests:  `npm test`   (or scoped `npx vitest run <lane-tests>`)
- Perf Bench:  `PERF=1 npx vitest run --no-file-parallelism tests/sim/world.test.ts tests/sim/lifecycle.test.ts tests/sim/offline.test.ts tests/sim/battle-balance.test.ts tests/render/frame-budget.test.ts`
- Bundle:      `npm run build && npm run check:bundle`
(On RenderFarm-Hub changes, also run `node --test tests/*.test.cjs` and `tests/setup-smoke.ps1`.)

================================================================
6. END-TO-END AUTONOMOUS EXECUTION & DEPLOY LOOP
================================================================
1. Sync & Probe: pull latest `origin/main` for `TryThisGame` (and `renderfarm-hub` if needed), inspect `/api/status` & `/api/game-bridge/overview`, wake any offline Flamenco workers.
2. Plan: list the concrete improvements for your lane, which cluster nodes/apps/cloud tools will execute each job, and exact files you will touch (verify zero overlap with frozen/other-lane files).
3. Produce & Implement: dispatch Blender/Flamenco/ComfyUI/Stillroom/Wan/audio jobs first, implement code in parallel while renders run, stage and sync manifests through the Hub Bridge.
4. Verify: run the mandatory verification gate above; fix every error until green.
5. Open PR: commit cleanly on your `lane/<prefix>-<topic>` branch, push, and open a PR titled `lane(<prefix>): <concise summary>` listing exact files changed, cluster/app tools used, asset/perf metrics, and test output.
6. Coordinator Merge Order (Lane E):
   - Confirm each PR obeys strict lane ownership and CI checks (`lint-types-content`, `test`, `test-tokyo`, `perf`, `build-bundle`) are green.
   - Merge ONE PR at a time strictly in order:
     **Lane B (`perf`) -> Lane C (`story`) -> Lane D (`gameplay`) -> Lane A (`gfx`)**
   - Rebase/update only if needed. Note: `E2E` on GitHub runners has a pre-existing `vite preview` timeout — verify `CI` and `Deploy to GitHub Pages` specifically.
7. Confirm Live Deploy: wait for the `Deploy to GitHub Pages` workflow on `main` to succeed and report the live URL (`https://diablomaster8.github.io/TryThisGame/`), merged PR links, and final asset/test summary.
```

---

## Companion Docs
- Lane ownership quick-reference: [`docs/MULTI_MODEL_LANES.md`](MULTI_MODEL_LANES.md)
- Asset generator scripts & validator: [`tools/digi-assets/README.md`](../tools/digi-assets/README.md)
