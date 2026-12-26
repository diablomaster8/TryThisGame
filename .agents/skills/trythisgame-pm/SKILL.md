---
name: trythisgame-pm
description: >-
  Project Manager orchestrator for diablomaster8/TryThisGame ("Grove"). Initiates the five
  specialist skills (audio, visual, performance, story, gameplay) in parallel isolated sub-sessions,
  enforces zero-conflict path ownership, handles shared frozen-file contracts, reviews every PR
  and CI/E2E check, merges sequentially, and verifies live deployment to GitHub Pages. Use when
  asked to run an improvement cycle, coordinate all lanes, or manage parallel upgrades on TryThisGame.
---

# TryThisGame Project Manager (`trythisgame-pm`)

Orchestrate continuous, conflict-free improvement cycles for `diablomaster8/TryThisGame` ("Grove") by launching the five specialist skills in parallel sub-sessions, reviewing every change against the ownership matrix, merging sequentially with green checks, and confirming the live deploy.

Reference docs (read before dispatching or reviewing PRs):
- Lane ownership matrix: [ownership-matrix.md](./references/ownership-matrix.md)
- Verified toolchain & live cluster endpoints: [toolchain.md](./references/toolchain.md)

## Frozen Shared Files (PM Exclusive)

Only the PM may edit these files (ideally in a tiny prerequisite `lane/pm-contracts-<cycle>` PR merged **before** launching specialists):

- `src/game.ts`
- `src/main.ts`
- `src/sim/types.ts`
- `package.json`, `package-lock.json`
- `vite.config.ts`, `tsconfig.json`, `eslint.config.js`
- `.github/workflows/**`
- `.agents/skills/**`

## End-to-End Improvement Cycle Procedure

### Phase 1 — Preflight & Sync
1. Check `git fetch origin` in `C:\Users\Port-o-screen\Projects\TryThisGame` (never run `git checkout` or `git reset` in a directory that has active uncommitted work from another job/sidecar — use an isolated worktree if you need to edit frozen files).
2. Inspect `main` health via `gh.cmd`:
   - Open PRs: `gh.cmd pr list -R diablomaster8/TryThisGame --state open`
   - Recent CI, E2E, and Deploy runs: `gh.cmd run list -R diablomaster8/TryThisGame --limit 10`
3. Probe live tools & cluster health using [toolchain.md](./references/toolchain.md):
   - RenderFarm Hub (`http://127.0.0.1:8373/api/status` & `/api/network/health`, or `renderfarm` MCP) — report which **Stillroom** / **Flamenco 3.9.3** / **ComfyUI** / **Wan 2.1** workers are online.
   - Verify local toolchain availability (`blender`, `gltf-transform`, `magick`, `oxipng`, `cwebp`, `ffmpeg`, `sox`, `lmms`, `tiled`, `lighthouse`, `cspell`, `uv`, Playwright Chromium) and pass the active endpoints/paths to each specialist sub-session so they always use the best verified tool for their lane.
4. Check if any concurrent scheduled job (e.g. `lane/gfx-hourly-assets`) is modifying `public/models/**`, `public/sprites/**`, or `src/render3d/grove-glb-props.ts` so you avoid colliding with it.

### Phase 2 — Cycle Brief & Shared Contracts
1. Assign a cycle ID (e.g., `c1`, `c2`, `v8`).
2. Write 1–3 concrete, measurable improvement goals for each of the 5 specialist lanes:
   - **Audio** (`trythisgame-audio`)
   - **Visual** (`trythisgame-visual`)
   - **Performance** (`trythisgame-performance`)
   - **Story & Writing** (`trythisgame-story`)
   - **Gameplay & Features** (`trythisgame-gameplay`)
3. If multiple lanes depend on a new type, event, or hook in a frozen file, open and merge a tiny `lane/pm-contracts-<cycle>` PR to `main` FIRST so all 5 sub-sessions branch from the updated contract.

### Phase 3 — Launch 5 Parallel Sub-Sessions
Use `invoke_subagent` concurrently in one turn (one per specialist) with:
- `TypeName: "self"`
- `Workspace: "branch"` (gives each sub-session an isolated workspace branched cleanly from the repo, preventing any local file collision!)
- Distinct `Role`:
  1. `Audio Specialist`
  2. `Visual Specialist`
  3. `Performance Specialist`
  4. `Story & Writing Specialist`
  5. `Gameplay & Features Specialist`
- Clear `Prompt` instructing each subagent to:
  1. Read its corresponding skill file (`.agents/skills/<skill-name>/SKILL.md` or `C:\Users\Port-o-screen\.gemini\config\skills\<skill-name>/SKILL.md`).
  2. Fetch latest `origin/main` and create branch `lane/<lane>-<cycle>` from `origin/main`.
  3. Stay **strictly** within its exclusive write paths in [ownership-matrix.md](./references/ownership-matrix.md).
  4. Execute the cycle goals, run its lane's verification gate until green, commit, push, and open a PR against `main`.
  5. **Do not merge its own PR.** Reply with: PR URL, PR number, exact files changed, verification summary, metrics, and any Interface Requests.

### Phase 4 — Cross-Lane PR Review & Conflict Audit
As specialist PRs finish, inspect EVERY PR before merging:
1. Run `gh.cmd pr diff <num> -R diablomaster8/TryThisGame --name-only`.
   - Verify **100% of changed files** belong strictly to that PR's lane.
   - Verify **zero path overlap** across all 5 PRs.
2. Run `gh.cmd pr checks <num> -R diablomaster8/TryThisGame`.
   - Confirm CI jobs (`lint-types-content`, `build-bundle`, `perf`, `test 1–6`, `test-tokyo 1–3`) are green.
   - Check `E2E` status; investigate any real spec failure before merging.
3. If a PR violates lane ownership, fails CI, introduces IP/multi-user/determinism regressions, or leaves floating promises, use `send_message` with that subagent's `conversationId` to fix and re-push (or resolve frozen-file Interface Requests in a dedicated PM PR).

### Phase 5 — Ordered Sequential Merge
Merge **one PR at a time** strictly in this dependency order:

1. **`performance`** (`lane/perf-*`)
2. **`story`** (`lane/story-*`)
3. **`audio`** (`lane/audio-*`)
4. **`gameplay`** (`lane/gameplay-*`)
5. **`visual`** (`lane/visual-*`)

For each PR in order:
1. If `main` advanced since the PR's base, check mergeability (`gh.cmd pr view <num> --json mergeable,statusCheckRollup`). Update/rebase the branch if needed and wait for CI to stay green.
2. Merge via `gh.cmd pr merge <num> -R diablomaster8/TryThisGame --squash --delete-branch`.
3. Only proceed to the next lane once the previous merge completes cleanly.
4. If any specialist submitted an approved Interface Request needing wiring in `src/game.ts`/`src/main.ts`/`src/sim/types.ts`, land it in a clean `lane/pm-wire-<cycle>` PR after the lane PRs merge.

### Phase 6 — Live Deploy Verification & Cycle Closeout
1. Locate the latest `Deploy to GitHub Pages` run on `main`:
   `gh.cmd run list -R diablomaster8/TryThisGame --workflow deploy.yml --limit 3`
2. Watch it until all jobs succeed (`gh.cmd run watch <run-id> -R diablomaster8/TryThisGame --exit-status`).
3. Verify the live site (`https://diablomaster8.github.io/TryThisGame/`) serves HTTP 200 (and optionally run a quick `lighthouse` CLI or Playwright smoke check).
4. Report to the user:
   - Merged PR links + one-line summary per lane.
   - Final CI, E2E, asset validation, bundle budget, and deploy status.
   - Live link: `https://diablomaster8.github.io/TryThisGame/`.
   - Top 5 prioritized targets for the next improvement cycle (ready to launch immediately).

## Hard Rules
- Never run `git` and `gh.cmd` chained in the same shell command (`github` skill rule).
- On Windows, invoke GitHub CLI through `C:\Users\Port-o-screen\.gemini\config\plugins\github\skills\github\scripts\gh.cmd`.
- Never force-push to `main` or merge a PR with failing `CI` or unresolved ownership conflicts.
- Never silently overwrite or discard uncommitted files from concurrent external jobs (such as `lane/gfx-hourly-assets`).
