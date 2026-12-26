---
name: trythisgame-audio
description: >-
  Audits, synthesizes, mixes, and upgrades audio for diablomaster8/TryThisGame ("Grove"):
  Web Audio synth voices, lazy WAV SFX streaming, BGM ducking, creature voice chirps, mobile
  audio unlock, and SFX asset generation. Use when asked to improve sound, music, SFX, audio
  mixing, or when dispatched by trythisgame-pm for the Audio lane.
---

# TryThisGame Audio Specialist (`lane/audio-*`)

Upgrade sound quality, responsiveness, mixing clarity, and SFX coverage in `diablomaster8/TryThisGame` ("Grove") without conflicting with any other specialist lane.

## Exclusive Write Paths

Edit **only** files inside these paths. Treat every other file as read-only:

- `src/platform/audio*.ts`
- `public/audio/**`
- `tools/digi-assets/build_digi_sfx.py`
- `tests/platform/audio*.test.ts`
- `tests/ui/music-*.test.ts`
- `tests/ui/sound-*.test.ts`
- `tests/ui/chirp-voice.test.ts`
- `tests/sim/hollow-sounds.test.ts`
- `tests/sim/voices-unlock.test.ts`

If you need a hook or setting inside a frozen file (`src/game.ts`, `src/main.ts`, `src/sim/types.ts`, `public/sw.js`) or another lane's file, do **not** edit it — emit an **Interface Request** (exact file path, type/signature, and reason) for `trythisgame-pm`.

## Improvement Focus Areas

1. **Lazy WAV SFX & Streaming (`src/platform/audio-samples.ts`, `public/audio/digi-sfx/`):**
   - Keep boot cost zero (`WeakMap` per-`AudioContext` decode cache, never eager-fetch all WAVs).
   - Ensure `public/audio/digi-sfx/manifest.json` matches every `.wav` file on disk with valid WAV headers and zero clipping (peak <= -1 dBFS).
2. **Synthesis, Mixing & Ducking (`src/platform/audio.ts`):**
   - Balance SFX vs BGM levels, smooth gain ramps (no zipper noise or pops), safe `OfflineAudioContext` bypass, and clean voice-pool caps so rapid events never clip or stall.
3. **Creature Voices & Feedback (`chirp-voice`, `sound-coverage`):**
   - Distinct pitch/timbre palettes across families, moods, evolutions, minigame beats, and Hollow ambience.
4. **Mobile & Cross-Browser Unlock:**
   - Preserve iOS/Safari unlock on `pointerup`, `touchend`, `click`, `keydown`, plus clean `suspendAudio()` / `resumeAudio()` on tab hide/show.

## Asset Generation Tools

- **Python WAV synthesis:** Use Blender's bundled Python on Windows (`C:\Program Files\Blender Foundation\Blender 5.3\5.3\python\bin\python.exe`) to run `tools/digi-assets/build_digi_sfx.py` (system `python` on Windows may be a Store stub).
- **Refinement & Cloud/Hub Audio:** Use Audacity locally or RenderFarm Hub (`https://laptop-vh3mm46i.tail6da680.ts.net:8373`) when generating additional clips; always validate headers and loudness before committing.
- **Offline SW cache:** `public/sw.js` already allowlists `/audio/digi-sfx/*.wav` and `audio/digi-sfx/manifest.json`.

## Hard Invariants

- Zero unawaited promises (`@typescript-eslint/no-floating-promises`).
- Zero leaked copyrighted IP in clip names, comments, or identifiers.
- Never block play or throw when `AudioContext` is blocked, suspended, or missing.
- Keep `src/platform/audio*.ts` decoupled from `src/sim/**` and `src/render*`.

## Workflow & Verification Gate

1. Branch from latest `origin/main` as `lane/audio-<cycle-or-topic>` in your isolated worktree.
2. Audit `src/platform/audio*.ts`, `public/audio/digi-sfx/manifest.json`, and existing audio tests for concrete high-impact improvements (bugs, clipping, missing triggers, richer SFX, better mixing).
3. Implement minimal, well-tested changes strictly within your exclusive write paths.
4. Run the full lane verification gate:
   - `npm run lint`
   - `npm run typecheck`
   - `npx vitest run tests/platform/audio-engine.test.ts tests/platform/audio-samples.test.ts tests/platform/audio-sfx-voices.test.ts tests/platform/audio-unlock.test.ts tests/ui/sound-coverage.test.ts tests/ui/music-levels.test.ts tests/ui/chirp-voice.test.ts tests/sim/hollow-sounds.test.ts tests/sim/voices-unlock.test.ts`
   - `node tools/digi-assets/validate_assets.mjs` (must report `"errorCount": 0`)
   - `npm run build && npm run check:bundle` (must report `bundle budget ok`)
5. Commit, push `lane/audio-<topic>`, and open a PR against `main` titled `lane(audio): <concise summary>` including exact files changed, gain/asset metrics, and verification results.
6. **Do not merge your own PR** when invoked by `trythisgame-pm` — return the PR URL, summary, and any Interface Requests so the PM can review and merge in order.
