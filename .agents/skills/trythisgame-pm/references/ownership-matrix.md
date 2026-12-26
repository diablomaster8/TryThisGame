# TryThisGame Zero-Conflict Lane Ownership Matrix

Every file in `diablomaster8/TryThisGame` belongs to **at most one** lane. All 5 specialist lanes are strictly pairwise disjoint so they can run in parallel sub-sessions and merge cleanly with zero file conflicts.

| Skill | Branch Prefix | Exclusive Write Paths | Explicitly Excluded (Owned Elsewhere) | Merge Order |
| --- | --- | --- | --- | --- |
| `trythisgame-performance` | `lane/perf-*` | `src/platform/**` (non-audio), `src/render3d/governor.ts`, `src/render3d/static-freeze.ts`, `src/render3d/world-merge*.ts`, `src/render3d/impostor-creature.ts`, `src/render3d/lod*.ts`, `src/render3d/grove-shed.ts`, `src/render3d/cave-shed.ts`, `public/sw.js`, `tests/platform/**` (non-audio), `tests/render/frame-budget.test.ts`, `tests/render/governor*.test.ts`, `tests/render/static-freeze.test.ts`, `tests/render/pool-*.test.ts`, `tests/tools/**`, `tests/e2e/**` | `src/platform/audio*.ts`, `tests/platform/audio*.test.ts` (`audio`) | **1st** |
| `trythisgame-story` | `lane/story-*` | `src/content/**`, `src/config/strings*.ts`, `tests/content/**`, `tests/sim/story-*.test.ts`, `tests/sim/side-stor*.test.ts`, `tests/sim/campaign*.test.ts`, `tests/sim/choice-payoffs.test.ts`, `docs/**` | `docs/MULTI_MODEL_LANES.md`, `docs/MASTER_FULL_CLUSTER_PROMPT.md` (shared docs / `pm`) | **2nd** |
| `trythisgame-audio` | `lane/audio-*` | `src/platform/audio*.ts`, `public/audio/**`, `tools/digi-assets/build_digi_sfx.py`, `tests/platform/audio*.test.ts`, `tests/ui/music-*.test.ts`, `tests/ui/sound-*.test.ts`, `tests/ui/chirp-voice.test.ts`, `tests/sim/hollow-sounds.test.ts`, `tests/sim/voices-unlock.test.ts` | Everything else | **3rd** |
| `trythisgame-gameplay` | `lane/gameplay-*` | `src/sim/**` (non-`types.ts`), `src/minigames/**`, `src/ui/**`, `src/input/**`, `src/config/tuning*.ts`, `src/config/cosmetics.ts`, `src/config/edu.ts`, `tests/sim/**` (remaining), `tests/ui/**` (remaining), `tests/minigames/**` | `src/sim/types.ts` (`pm`); `story-*`, `side-stor*`, `campaign*`, `choice-payoffs` (`story`); `hollow-sounds`, `voices-unlock`, `music-*`, `sound-*`, `chirp-voice` (`audio`) | **4th** |
| `trythisgame-visual` | `lane/visual-*` | `src/render/**`, `src/render3d/**` (non-perf), `src/render-common/**`, `public/models/**`, `public/sprites/**`, `tools/digi-assets/**` (non-SFX), `tests/render/**` (non-perf) | Perf-owned `render3d/` & `tests/render/` files (`performance`); `tools/digi-assets/build_digi_sfx.py` (`audio`) | **5th** |
| `trythisgame-pm` | `lane/pm-*` | `src/game.ts`, `src/main.ts`, `src/sim/types.ts`, `package.json`, `package-lock.json`, `vite.config.ts`, `tsconfig.json`, `eslint.config.js`, `.github/workflows/**`, `.agents/skills/**`, `docs/MULTI_MODEL_LANES.md`, `docs/MASTER_FULL_CLUSTER_PROMPT.md` | All 5 specialist lanes (PM reviews & merges, never mixes specialist work into contract PRs) | **Pre / Post** |

## PR Review Checklist (Run by `trythisgame-pm` Before Every Merge)

- [ ] `gh.cmd pr diff <n> --name-only`: every file is inside the PR's exclusive write paths.
- [ ] Zero file path overlap across all concurrently open specialist PRs.
- [ ] `gh.cmd pr checks <n>`: `lint-types-content`, `build-bundle`, `perf`, `test (1–6)`, and `test-tokyo (1–3)` are green.
- [ ] Multi-user safety preserved (`multi-tab-guard.ts`, `mergeRegistries()`, no global session singletons).
- [ ] Read-only world rule respected (`src/render*` never mutates `world.*`).
- [ ] `reducedMotion()` read through `src/platform/motion.ts` only.
- [ ] `src/sim/**` remains deterministic (no `Math.random()`, DOM globals, Three.js, or local timezone).
- [ ] Asset validator (`node tools/digi-assets/validate_assets.mjs`) reports `errorCount: 0` when assets changed.
- [ ] Original IP only (no third-party franchise leaks).
- [ ] `Deploy to GitHub Pages` passes on `main` after the final merge and `https://diablomaster8.github.io/TryThisGame/` serves HTTP 200.

## Interface Request Format

When a specialist lane needs a change outside its exclusive write paths, it appends this block to its PR description and stops editing the outside file:

```markdown
### Interface Request for `trythisgame-pm`
- **Target file:** `src/sim/types.ts` (or `src/game.ts`, etc.)
- **Proposed change:** Exact type/signature/hook name and brief diff.
- **Reason:** Which lane feature needs it and how fallback behaves until wired.
```
