# Digital Monster 200-Asset Pack (`tools/digi-assets/`)

Local, zero-network Blender 5.x + Python asset pipeline for the 70-species Ver.1–Ver.5 Digimon line in **Grove** (`TryThisGame`).

## Included Assets (200 Media Files)
| Category | Count | Location | Manifest |
| --- | ---: | --- | --- |
| Rigged & Animated 3D Creatures (`.glb`) | 70 | `public/models/<id>.glb` | `public/models/manifest.json` |
| 25-Frame Multi-Angle 2D Sprite Sheets (`.png` + `.json`) | 70 | `public/sprites/<id>.{png,json}` | `public/sprites/manifest.json` |
| 3D Digimon Props (Eggs, Crests, Digivices, Care/World `.glb`) | 30 | `public/models/props/<id>.glb` | `public/models/props/manifest.json` |
| Synthesized Digital-Pet SFX Clips (`.wav`, 22.05 kHz 16-bit PCM) | 30 | `public/audio/digi-sfx/<id>.wav` | `public/audio/digi-sfx/manifest.json` |
| **Total Media Assets** | **200** | | |

## Contracts Satisfied
- **3D Creatures (`src/render3d/glb-art.ts`):** Y-up glTF 2.0 binary (`.glb`), feet resting on `y = 0`, facing `+Z`, canonical named limb nodes (`body`, `head`, `armL`, `armR`, `legL`, `legR`), and 4 embedded NLA animations (`idle`, `walk`, `happy`, `sleep`).
- **2D Sprite Sheets (`src/render/sprites/sprite-source.ts`):** `320×320` transparent PNG (`5` angles × `5` poses: `idle:0`, `idle:1`, `walk:0`, `happy:0`, `sleep:0`), crisp 1 px canonical outline, feet anchored on row `61`, paired with `<id>.json`.

## Regenerating / Validating Locally
```powershell
# 1. Rebuild all 70 creature GLBs + 70 sprite sheets (local Blender, no network)
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b -P tools/digi-assets/build_digi_creatures.py

# 2. Rebuild all 30 3D props
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b -P tools/digi-assets/build_digi_props.py

# 3. Rebuild all 30 SFX WAV clips
& "C:\Program Files\Blender Foundation\Blender 5.3\5.3\python\bin\python.exe" tools/digi-assets/build_digi_sfx.py

# 4. Validate all 200 media assets & contracts
node tools/digi-assets/validate_assets.mjs
```
