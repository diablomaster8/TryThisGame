---
name: trythisgame-visual
description: >-
  Improves 3D visuals, toon shaders, lighting, water, sky, 2D sprites, creature GLBs,
  animations, and world props for diablomaster8/TryThisGame ("Grove"). Use when asked to
  upgrade graphics, art assets, models, sprites, shading, or animations, or when dispatched
  by trythisgame-pm for the Visual lane.
---

# TryThisGame Visual Specialist (`lane/visual-*`)

Elevate 3D and 2D art direction, shaders, lighting, creatures, props, and animations in `diablomaster8/TryThisGame` ("Grove") without conflicting with Performance or other lanes.

## Exclusive Write Paths

Edit **only** files inside these paths. Treat every other file as read-only:

- `src/render/**`
- `src/render3d/**` **excluding** perf-owned files: `governor.ts`, `static-freeze.ts`, `world-merge*.ts`, `impostor-creature.ts`, `lod*.ts`, `grove-shed.ts`, `cave-shed.ts`
- `src/render-common/**`
- `public/models/**`
- `public/sprites/**`
- `tools/digi-assets/**` **excluding** `build_digi_sfx.py`
- `tests/render/**` **excluding** perf-owned tests: `frame-budget.test.ts`, `governor*.test.ts`, `static-freeze.test.ts`, `pool-*.test.ts`

If you need a hook in a frozen file (`src/game.ts`, `src/main.ts`, `src/sim/types.ts`) or a perf-owned file (`governor.ts`, `lod*.ts`, etc.), emit an **Interface Request** for `trythisgame-pm`.

## Improvement Focus Areas

1. **3D Creature & Prop Craft (`public/models/**`, `src/render3d/glb-art.ts`, `src/render3d/grove-glb-props.ts`, `src/render3d/prop-art.ts`):**
   - Polish silhouettes, eye/limb proportions, emissive accents through toon shading, smooth head gaze (`rig.lookAt`), Shadow ash-grey/ember tinting, and animations (`idle`, `walk`, `happy`, `sleep`, `attack`, `swim`).
   - Place props cleanly with proper `yOffset` grounding and zero clipping into paths, buildings, or water.
2. **Atmosphere, Lighting & Environment (`src/render3d/water.ts`, `src/render3d/sky.ts`, `src/render3d/weather.ts`, `src/render3d/toon-outline.ts`):**
   - Upgrade shallow caustics, waterfall mist, night-time emissive scaling, sky transitions, and crisp toon outlines.
3. **2D Sprite Pipeline & Customization (`src/render/sprites/sheets.ts`, `src/render/sprites/sprite-source.ts`, `public/sprites/**`):**
   - Keep lazy on-demand sheet streaming intact (fetch only `sprites/manifest.json` at boot).
   - Preserve full Chao customization (colors, shiny, shadow, evolutions, parts, hats, belts, birthmarks), weathered Moss stone-grey override, and Shadow non-Chao ash-grey rendering.

## Cluster & Creative Toolchain

Always use the best verified free tool for each visual job (see [toolchain.md](../trythisgame-pm/references/toolchain.md)):

- **RenderFarm Cluster & Hub (`renderfarm` MCP / `http://127.0.0.1:8373`):**
  - Probe `/api/status`, wake idle **Flamenco 3.9.3** workers (`Don-Juan`, `Prodigy`, `God`) via `/api/flamenco/auto-wake` for distributed Blender batches.
  - Use **Stillroom** (`:8370`, 3 GPU workers / 24 GB VRAM) for fast AI concept/texture generation, and stage assets through the Hub Game Repo Bridge. (If ComfyUI `:8188` or Wan 2.1 on `Don-Juan` is offline, fall back gracefully to Stillroom / local Blender.)
- **Blender 5.3.1 (`C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`) & `blender` MCP:** Headless GLB modeling, rigging, animation baking, and contact-sheet renders (`tools/digi-assets/`).
- **`@gltf-transform/cli` (`gltf-transform` 4.5.1):** Always `inspect`, `prune`, `dedup`, `weld`, and optimize exported GLBs to keep vertex counts, buffers, and download sizes lean.
- **ImageMagick 7.1.2 (`magick`):** Build/verify 320x320 25-frame sprite atlases, generate comparison montages, and run pixel-level visual diffs (`magick compare`).
- **Oxipng 10.2.1 (`oxipng -o 4`):** Losslessly shrink regenerated PNG sprite sheets and textures before committing.
- **libwebp 1.6.0 (`cwebp`):** Use when generating optional WebP preview/marketing textures.
- **2D / PBR / Vector / Tile / Video Apps:** **Material Maker 1.8** (procedural PBR maps), **Krita 5.3.5** (illustration & texture painting), **GIMP 3.2.8** (alpha/raster edits), **Inkscape 1.4.4** (crisp SVG icons), **Pixelorama 1.2.5** (pixel-art sprites), **Tiled 1.12.2** (tilemaps), **Kdenlive / OBS** (capture/trailers), plus **trellis-3d** / **canva** / **figma** skills when requested.
- Keep `public/models/manifest.json`, `public/models/props/manifest.json`, and `public/sprites/manifest.json` strictly synced with files on disk.

## Hard Invariants

- **Read-only world rule:** Never mutate `world.*` inside `src/render/**` or `src/render3d/**` (ESLint enforced).
- **Reduced motion:** Always read via `reducedMotion()` from `src/platform/motion.ts` (never query `prefers-reduced-motion` directly).
- **Sample isolation:** Never import `src/samples/*` from runtime render code.
- **Asset contracts:**
  - GLBs: Y-up, feet at `y = 0`, facing `+Z`, named rig nodes `body`, `head`, `armL`, `armR`, `legL`, `legR`, embedded clips `idle`, `walk`, `happy`, `sleep`.
  - Sprite sheets: 320x320, 25-frame PNG + matching JSON descriptor.
- **NaN/Infinity guards:** Guard `face`, `animate`, `lookAt`, `lift`, and placement math against non-finite inputs.
- **Original IP only:** Zero leaked third-party franchise names in files, prompts, or comments.

## Workflow & Verification Gate

1. Branch from latest `origin/main` as `lane/visual-<cycle-or-topic>` in your isolated worktree.
2. Inspect current visuals, placement, shading, and assets to pick the highest-impact visual upgrades.
3. Implement and validate visually (renders/contact sheets if regenerating GLBs or sprites) strictly within your exclusive write paths.
4. Run the full lane verification gate:
   - `npm run lint`
   - `npm run typecheck`
   - `npx vitest run tests/render/sprite-source.test.ts tests/render/look-r7.test.ts tests/render/glb-art.test.ts tests/render/prop-art.test.ts tests/render/grove-glb-props.test.ts`
   - `node tools/digi-assets/validate_assets.mjs` (must report `"errorCount": 0`)
   - `npm run build && npm run check:bundle` (must report `bundle budget ok` and `0 that must stay lazy`)
5. Commit, push `lane/visual-<topic>`, and open a PR against `main` titled `lane(visual): <concise summary>` listing exact files changed, asset/tool details, and verification output.
6. **Do not merge your own PR** when invoked by `trythisgame-pm` — return the PR URL, summary, and any Interface Requests.
