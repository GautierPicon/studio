# Elaris Studio

Elaris Studio is a client-side procedural artwork editor built with React, TypeScript, WebGL 2 and Canvas 2D. It has six seeded generators (Midnight, Lunar, Eclipse, Solar, Horizon and Light Leak), curated presets, a parameter inspector, editable layers and typography, local design storage, and PNG, JPEG, WebP and editable JSON export.

## Run it

```sh
npm install
npm run dev
```

WebGL 2 is required for artwork previews and exports. Designs and imported image assets stay in the browser's IndexedDB; the app does not call a server or an image-generation service.

## Project map

- `src/core/shaders/artwork.ts` contains the shared WebGL 2 shader for the generator families; `src/core/shaders/eclipse.ts` contains Eclipse's shape, tonal and grain passes.
- `src/core/renderer/renderer.ts` owns shader compilation, uniform updates, thumbnail rendering and GPU cleanup.
- `src/core/generators/` defines the parameter schemas, generator descriptions and curated presets used by the inspector.
- `src/core/random/` contains the seeded PRNG and composition-led variation generation.
- `src/core/export/` composites layers with Canvas 2D and renders large artwork in consistent-coordinate tiles.
- `src/store/editorStore.ts` contains editor state, undo history and deterministic parameter randomisation.
- `src/features/persistence/` validates versioned designs and stores them in IndexedDB.
- `src/app/` and `src/styles/` contain the editor UI and its shared visual tokens.

`node scripts/verify-tiling.mjs` renders 4K both in one pass and through the tiled exporter and diffs them pixel by pixel. `node scripts/render-analogue.mjs <generator> [--wide]` exports review sheets, detail crops and a 3840 × 2160 render.

To add a generator, add its defaults, parameter definitions and presets to `src/core/generators/index.ts`, then implement its branch in the shared GLSL shader. Reuse existing parameter kinds so the inspector can render the controls automatically.

## Generator versions

Midnight, Lunar and Solar were redesigned. The originals are kept as hidden `midnight-v1`, `lunar-v1` and `solar-v1` generators (`src/core/generators/legacy.ts`, `src/core/shaders/legacy.ts`), with their original parameters and shader path. Designs saved without a `generatorVersion` migrate onto them when loaded, so their artwork does not change. New documents are stamped `generatorVersion: 2`.

## Paper

Paper (`src/core/shaders/paper.ts`) is a blank procedural stock: pigment drift, seeded cellulose fibres, a multi-scale height field lit with restrained diffuse light, clustered pulp density, sparse inclusions, optional folds and ageing. Material space is 1/1500 of the canvas height, so preview, export and any aspect ratio show the same sheet. Any Paper stock can also sit beneath another generator via **Layers → Paper background** (a `texture` layer with a `paper-*` source); ink artwork multiplies into it, light-on-dark artwork uses Screen.

Rendering limitations: fibres are limited to a 3×3 neighbour search, so fibres longer than about one cell are clipped; very large exports are slow on software GL (4K takes tens of seconds under SwiftShader); the strong tooth/relief settings drift towards a rough-cast look; Lunar still uses its own paper, which has not been migrated.

## Checks

```sh
npm run build
npm test
npm run test:e2e
```

The browser tests use Chromium's SwiftShader WebGL implementation so they can run in CI without a dedicated GPU.

For artwork review, start Vite on port 4173, then run the contact-sheet renderer:

```sh
npm run dev -- --host 127.0.0.1 --port 4173
npm run art:review
```

It saves editor-free PNG contact sheets for all built-in presets at square and 16:9 sizes, plus six parameter variations and six same-settings seed studies per generator, under `art-review/`.

For the Eclipse renderer stages, start Vite on port 4173 and run:

```sh
npm run art:eclipse
```

This writes 1600 × 1600 geometry, smooth-gradient, grain and final composite PNGs, plus two full-pixel detail crops, to `art-review/eclipse/`.

To render the six art-directed Eclipse compositions and a labeled contact sheet:

```sh
npm run art:eclipse:options
```

The editor-free 1600 × 1600 outputs are saved under `art-review/eclipse/options/`.

For the controlled Near Orbit tonal and texture comparison, run `npm run art:eclipse:comparison`. It writes six 1600 × 1600 variants, matching detail crops, and a labeled contact sheet to `art-review/eclipse/comparison/`. The combined treatment is used by the live renderer and image exports.

The built-in **Near Orbit Range Study** preset preserves the earlier tonal-range experiment. The current Near Orbit composition uses the combined treatment, with independent position, direction, falloff and intensity controls for each disc. Grain is monochromatic and weighted toward tonal transitions; the shared non-Eclipse and analogue finishes use the same black- and highlight-preserving approach. A rendered cross-generator grain check is saved in `art-review/grain-refinement/`.

## Current limits

- Imported fonts are not yet supported. The bundled local typefaces are Manrope and DM Mono.
- Custom preset management (save, rename, favorite, import and export) is not yet exposed; the built-in preset library and variation browser are available.
- Texture layers are represented in the layer model but do not yet have a dedicated drawing pass. Paper texture and grain are part of the Lunar generator instead.
- Eclipse geometry is adjusted through generator controls; direct manipulation currently applies to regular shape, text and image layers.
- Image layers can be composited as artwork, but image-to-effect conversion is future work.
- Tiled WebGL rendering avoids GPU framebuffer limits, while the final Canvas 2D output still depends on the browser's available memory. Allocation failures are surfaced in the export dialog.
- Performance has not yet been benchmarked across a range of desktop GPUs.
