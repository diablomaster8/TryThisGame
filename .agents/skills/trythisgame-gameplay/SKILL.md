---
name: trythisgame-gameplay
description: >-
  Improves core gameplay loops, creature-raising mechanics, evolution, battles, races,
  expeditions, minigames, HUD/UI ergonomics, input feel, and tuning balance for
  diablomaster8/TryThisGame ("Grove"). Use when asked to add or tune gameplay features,
  minigames, balance, UI/UX, or controls, or when dispatched by trythisgame-pm for the
  Gameplay & Features lane.
---

# TryThisGame Gameplay & Features Specialist (`lane/gameplay-*`)

Make `diablomaster8/TryThisGame` ("Grove") deeper, juicier, fairer, and more intuitive across the core care loop, minigames, battles, expeditions, races, UI sheets, and controls.

## Exclusive Write Paths

Edit **only** files inside these paths. Treat every other file as read-only:

- `src/sim/**` **excluding** `src/sim/types.ts`
- `src/minigames/**`
- `src/ui/**`
- `src/input/**`
- `src/config/tuning*.ts`
- `src/config/cosmetics.ts`
- `src/config/edu.ts`
- `tests/sim/**` **excluding** story/audio tests: `story-*.test.ts`, `side-stor*.test.ts`, `campaign*.test.ts`, `choice-payoffs.test.ts`, `hollow-sounds.test.ts`, `voices-unlock.test.ts`
- `tests/ui/**` **excluding** audio tests: `music-*.test.ts`, `sound-*.test.ts`, `chirp-voice.test.ts`
- `tests/minigames/**`

If you need a new field on `World` or `Nubbin` in `src/sim/types.ts`, a hook in `src/game.ts`/`src/main.ts`, a new SFX cue, or a new renderer effect, emit an **Interface Request** for `trythisgame-pm`.

## Improvement Focus Areas

1. **Core Loop & Progression (`src/sim/**`, `src/config/tuning*.ts`):**
   - Tighten creature care pacing, mood feedback, evolution readability, fusion/rebirth payoffs, Hollow dungeon risk-reward, race/battle fairness, and offline catch-up balance.
2. **Minigames (`src/minigames/**`):**
   - Sharpen responsiveness, visual/timing telegraphing, win/loss clarity, and reward balance.
3. **HUD, Sheets & Accessibility (`src/ui/**`, `src/input/**`):**
   - Keep mobile touch targets >= 44x44 px (`375x812` portrait), keyboard navigation clean, focus rings visible, and dialogs/sheets crisp without clipping or scroll traps.
   - Respect `reducedMotion()` from `src/platform/motion.ts`.

## Hard Invariants

- **Pure, deterministic `src/sim/**`:**
  - **NO** `Math.random()` (use seeded `Rng` from `src/sim/rng.ts`).
  - **NO** DOM globals (`window`, `document`, `navigator`, `localStorage`, `sessionStorage`, `requestAnimationFrame`).
  - **NO** imports from `three`, `render`, `render3d`, `ui`, `input`, `platform`, `minigames`, or `game`.
  - **Timezone-safe:** Must pass under `TZ=Asia/Tokyo` as well as `UTC`.
- **Save Compatibility:** Never break loading existing saves; treat optional new fields gracefully and keep world snapshots deterministic.
- **No Unawaited Promises:** Satisfy `@typescript-eslint/no-floating-promises` and `@typescript-eslint/no-misused-promises`.
- **Original IP Only:** Zero leaked third-party franchise names.

## Gameplay, Balance & UX Toolchain

Always use the best verified free tools for gameplay tuning and verification (see [toolchain.md](../trythisgame-pm/references/toolchain.md)):

- **Local Playwright Chromium (`%LOCALAPPDATA%\ms-playwright\chromium-1148`):** Run interactive UI/accessibility/mobile smoke tests (`npm run smoke:kids`, `npm run smoke:mobile`, `npm run smoke:a11y` with `axe-core`, and `npm run test:visual`).
- **Tiled 1.12.2 (`C:\Program Files\Tiled\tiled.exe`):** Prototype region maps, obstacle clearance, and Hollow dungeon room layouts before translating coordinates into `src/sim/**`.
- **Godot 4.8 (`Godot_v4.8-stable_win64.exe`):** Available for rapid 2D/3D mechanic prototyping when exploring major new minigames or camera interactions.
- **`uv` Python / Vitest:** Run Monte Carlo balance simulations and seeded multi-thousand-tick runs to verify fairness, progression pacing, and zero `NaN` states under both `UTC` and `TZ=Asia/Tokyo`.

## Workflow & Verification Gate

1. Branch from latest `origin/main` as `lane/gameplay-<cycle-or-topic>` in your isolated worktree.
2. Audit player friction, balance gaps, edge-case bugs, or high-value feature polish inside your owned paths.
3. Implement cleanly with targeted unit tests (covering edge cases and determinism).
4. Run the full lane verification gate:
   - `npm run lint`
   - `npm run typecheck`
   - `npx vitest run --project unit`
   - `npx vitest run tests/sim/save-unified-r11.test.ts` (when touching save-adjacent sim state)
   - `npm run build && npm run check:bundle` (confirm eager bundle stays lean)
   - When modifying UI/mobile layouts or Learning Grove flows: run `npm run smoke:mobile`, `npm run smoke:a11y`, or `npm run smoke:kids` with local Playwright Chromium.
5. Commit, push `lane/gameplay-<topic>`, and open a PR against `main` titled `lane(gameplay): <concise summary>` listing exact features/fixes, balance rationale, and test output.
6. **Do not merge your own PR** when invoked by `trythisgame-pm` — return the PR URL, summary, and any Interface Requests.
