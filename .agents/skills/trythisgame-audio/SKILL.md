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

## Asset Generation & Mastering Toolchain

Always use the best verified free tool for each audio job (see [toolchain.md](../trythisgame-pm/references/toolchain.md)):

- **Python WAV synthesis:** Run `tools/digi-assets/build_digi_sfx.py` via Blender's bundled Python (`C:\Program Files\Blender Foundation\Blender 5.3\5.3\python\bin\python.exe`) or `uv run` (never rely on the Windows Store `python.exe` stub). Use `uv` for DSP/MIDI packages (`numpy`, `scipy`, `mido`) when crafting richer SFX.
- **FFmpeg 9.1 / ffprobe 9.1:** Inspect sample rate/channels/duration (`ffprobe`) and apply broadcast loudness normalization (`ffmpeg -af loudnorm=I=-16:TP=-1.5:LRA=11`), clean fades, and compression.
- **SoX 14.4.2 (`sox`):** Trim dead silence, normalize peaks (`norm -1`), apply pitch/reverb variations, and crossfade seamless ambient loops.
- **LMMS 1.2.2 (`C:\Program Files\LMMS\lmms.exe`):** Compose and headless-render cozy BGM loops, fanfares, and stingers (`lmms.exe --render track.mmpz -o out.wav`).
- **Audacity 4 (`C:\Program Files\Audacity 4\bin\Audacity4.exe`):** Manual waveform inspection/cleanup when needed.
- **Hub Audio Burst:** Probe RenderFarm Hub (`http://127.0.0.1:8373/api/status`) for AI audio generation when local synth isn't enough (respecting local-first budget caps).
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
