# Grove Complete 251-Species v2 Asset Pack (`tools/digi-assets/`)

Local, zero-network Blender 5.x + Python asset pipeline delivering **100% coverage** of all **251 canonical species** (`70 digi` + `180 pocket` + `1 chao`) plus 30 3D props and 30 SFX clips (**562 total media assets**).

## Included Assets (562 Media Files)
| Category | Count | Location | Manifest |
| --- | ---: | --- | --- |
| Rigged & Animated 3D Species (`.glb`, v2) | 251 | `public/models/<id>.glb` | `public/models/manifest.json` |
| 25-Frame Multi-Angle 2D Sprite Sheets (`.png` + `.json`, v2) | 251 | `public/sprites/<id>.{png,json}` | `public/sprites/manifest.json` |
| 3D Digimon Props (Eggs, Crests, Digivices, Care/World `.glb`) | 30 | `public/models/props/<id>.glb` | `public/models/props/manifest.json` |
| Synthesized Digital-Pet SFX Clips (`.wav`, 22.05 kHz 16-bit PCM) | 30 | `public/audio/digi-sfx/<id>.wav` | `public/audio/digi-sfx/manifest.json` |
| **Total Media Assets** | **562** | | |

## What's New in v2
- Expanded coverage from 70 Digimon species → **all 251 species (100%)**: `70 digi` + `180 pocket` + `1 chao`.
- Higher-detail smooth-shaded geometry (20-segment torso/head), specular eye catchlights, cute cheek blush, and crisp angry brow ridges.
- All 12 body plans (`chao`, `biped`, `tall`, `round`, `shell`, `slug`, `stalk`, `insect`, `quad` with `toad`/`horse`/`seal` stances, `fish`, `bird`, `serpent` with plated/spike options).
- Sculpted signature 3D addons (`bulb`, `bud`, `bloom`, `backShell`, `cannons`, `flameMane`, `foxTails`, `butterflyWings`, `angelWings`, `coin`, `crown`, `skullHelmet`, `pouchEgg`, `magnets`, `scythes`, `lightning`/`lightningCurl` tails, etc.).

## Regenerating / Validating Locally
```powershell
# 1. Extract all 251 canonical species specs (zero ref franchise names leaked)
node tools/digi-assets/extract_all_251_specs.mjs --out all251_specs.json

# 2. Rebuild all 251 creature GLBs + 251 sprite sheets locally in Blender 5.3.1 (zero network)
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b -P tools/digi-assets/build_all_species_v2.py -- --specs all251_specs.json --repo .

# 3. Rebuild all 30 3D props
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b -P tools/digi-assets/build_digi_props.py

# 4. Rebuild all 30 SFX WAV clips
& "C:\Program Files\Blender Foundation\Blender 5.3\5.3\python\bin\python.exe" tools/digi-assets/build_digi_sfx.py

# 5. Validate all 562 media assets & contracts
node tools/digi-assets/validate_assets.mjs
```
