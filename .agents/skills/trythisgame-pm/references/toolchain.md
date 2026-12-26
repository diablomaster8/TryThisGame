# TryThisGame Verified Toolchain & Cluster Connections

Every specialist skill uses these **verified free / open-source tools and live cluster connections**. Before running a cycle, `trythisgame-pm` checks cluster health and passes online endpoints to the sub-sessions.

## Live Cluster & Service Connections

| Service | Endpoint / MCP | Role |
| --- | --- | --- |
| **RenderFarm Hub** | `http://127.0.0.1:8373` / `https://laptop-vh3mm46i.tail6da680.ts.net:8373` (MCP: `renderfarm`) | Control plane, Game Repo Bridge (`/api/game-bridge/*`), cloud burst routing, auto-wake |
| **Stillroom (3 GPU Workers, 24 GB VRAM)** | `http://127.0.0.1:8370` (`Don-Juan` RTX 4060 Ti, `Prodigy` GTX 1080, `God` GTX 1070) | Fast local AI image/texture/concept generation |
| **Flamenco 3.9.3** | `http://127.0.0.1:8080` (3 awake workers: `Don-Juan`, `Prodigy`, `God`) | Distributed headless Blender 5.3.1 batch renders |
| **Shared Storage** | `R:\StillroomStyles\`, `R:\outputs\` | Checkpoints, LoRAs, workflows, rendered outputs |
| **GitHub CLI (`gh.cmd`)** | `C:\Users\Port-o-screen\.gemini\config\plugins\github\skills\github\scripts\gh.cmd` | Authenticated as `diablomaster8` (PRs, CI/E2E, Pages deploys) |

## Verified Local Software & CLIs (This Controller PC)

> **PowerShell tip:** If a fresh install is not yet visible in `$env:Path`, reload it via:
> `$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')`

| Tool | Version | Exact Path / Command | Primary Lanes |
| --- | --- | --- | --- |
| **Blender** | 5.3.1 | `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe` (Python: `...\5.3\python\bin\python.exe`) | Visual, Audio (Python WAV synth) |
| **@gltf-transform/cli** | 4.5.1 | `gltf-transform` | Visual, Performance (GLB inspect/prune/dedup/optimize) |
| **ImageMagick** | 7.1.2-38 Q16-HDRI | `C:\Program Files\ImageMagick-7.1.2-Q16-HDRI\magick.exe` (`magick`) | Visual, Performance (sprite sheets, montages, diffs) |
| **Oxipng** | 10.2.1 | `oxipng` (`%LOCALAPPDATA%\Microsoft\WinGet\Packages\Shssoichiro.Oxipng_*\...\oxipng.exe`) | Visual, Performance (lossless PNG shrinking) |
| **libwebp (`cwebp`)** | 1.6.0 | `cwebp` (`%LOCALAPPDATA%\Microsoft\WinGet\Packages\Google.Libwebp_*\...\bin\cwebp.exe`) | Visual, Performance (WebP conversion) |
| **Material Maker** | 1.8 | `%LOCALAPPDATA%\Microsoft\WinGet\Packages\RodZill4.MaterialMaker_*\material_maker_1_8_windows\material_maker.exe` | Visual (procedural PBR textures) |
| **Krita** | 5.3.5 | `C:\Program Files\Krita (x64)\bin\krita.exe` | Visual (2D illustration, texture painting) |
| **GIMP** | 3.2.8 | `%LOCALAPPDATA%\Programs\GIMP 3\bin\gimp-3.exe` | Visual (raster edits, alpha masks) |
| **Inkscape** | 1.4.4 | `C:\Program Files\Inkscape\bin\inkscape.exe` | Visual (SVG vector UI icons & emblems) |
| **Pixelorama** | 1.2.5 | Winget-installed (`OramaInteractive.Pixelorama`) | Visual (pixel-art sprites & animation) |
| **Tiled** | 1.12.2 | `C:\Program Files\Tiled\tiled.exe` | Visual, Gameplay (tilemap/floor prototyping) |
| **Godot Engine** | 4.8 | `%LOCALAPPDATA%\Microsoft\WinGet\Packages\GodotEngine.GodotEngine_*\Godot_v4.8-stable_win64.exe` | Gameplay, Visual (prototyping/scene checks) |
| **FFmpeg / ffprobe** | 9.1 | `ffmpeg`, `ffprobe` | Audio, Visual (loudness, fades, audio/video checks) |
| **SoX** | 14.4.2 | `sox` (`%LOCALAPPDATA%\Microsoft\WinGet\Packages\ChrisBagwell.SoX_*\sox-14.4.2\sox.exe`) | Audio (DSP, trim, loop crossfade, mastering) |
| **LMMS** | 1.2.2 | `C:\Program Files\LMMS\lmms.exe` (`--render` CLI) | Audio (BGM loops, stingers, jingles) |
| **Audacity** | 4.0.2 | `C:\Program Files\Audacity 4\bin\Audacity4.exe` | Audio (manual waveform editing/noise cleanup) |
| **Playwright Chromium** | v1148 | `%LOCALAPPDATA%\ms-playwright\chromium-1148` (`npm run test:e2e`) | Performance, Gameplay, Visual (E2E, smoke, visual diffs) |
| **Lighthouse CLI** | 13.9.1 | `lighthouse` | Performance (Core Web Vitals, PWA, a11y audits) |
| **cspell** | 10.7.0 | `cspell` | Story (spell-check & custom IP/terminology guard) |
| **uv** | 0.14.0 | `uv` (Python runner & package manager; avoid Windows Store `python.exe` stub) | Audio, Story, Gameplay (readability, DSP, balance sims) |
| **Kdenlive / OBS** | 26.12.0 | `%LOCALAPPDATA%\Programs\Kdenlive\bin\kdenlive.exe`, `C:\Program Files\OBS-Studio\bin\64bit\obs64.exe` | Visual / Marketing (trailers, captures) |

## Optional / Remote Notes
- **Wan 2.1 Video & ComfyUI (`:8188`):** Run on `Don-Juan` when started via the Hub setup (`video.online` / `comfyOnline` reported offline at last probe — probe `/api/status` first and fall back to Stillroom/local tools if offline).
- **Cloud Burst:** Hub routing policy is `local-first-burst` ($25/mo cap, $0 spent); use local GPU workers first.
- **Installed MCP / Plugin integrations:** `renderfarm` MCP, `github` plugin (`gh.cmd`), `blender` MCP, `trellis-3d` skill, `canva`, `figma`, `runway`, `supabase`.
