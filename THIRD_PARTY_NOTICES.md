# Third-party notices

vonhac bundles the following third-party material. The offline build (`apps/web/dist/index.html`) contains the fonts, the Bravura outlines and React; everything else listed is used by parked builds, by the API, or while developing.

## Fonts and glyphs (SIL Open Font License 1.1)

The full license text is in [licenses/OFL-1.1.txt](licenses/OFL-1.1.txt) (the Bravura copy; the OFL text is the same for every font below).

| Material | Where | Copyright |
|---|---|---|
| **Bravura** glyph outlines (G clef, rests, flags, accidentals, time-signature digits) | `packages/core/src/notation/glyphPaths.ts` | Copyright © Steinberg Media Technologies GmbH (http://www.steinberg.net/), with Reserved Font Name "Bravura". License: SIL OFL 1.1. Only vector outlines were copied into source code; no font file is shipped. |
| **Be Vietnam Pro** (woff2, Latin and Vietnamese subsets, via `@fontsource/be-vietnam-pro`) | `apps/web/src/shared/styles/fonts.css` | Copyright 2021 The Be Vietnam Pro Project Authors (https://github.com/bettergui/BeVietnamPro). SIL OFL 1.1. |
| **Quicksand** (woff2, Latin and Vietnamese subsets, via `@fontsource/quicksand`) | `apps/web/src/shared/styles/fonts.css` | Copyright 2019 The Quicksand Project Authors (https://github.com/andrew-paglinawan/QuicksandFamily.git), with Reserved Font Name "Quicksand". SIL OFL 1.1. |

## Code libraries

| Library | License | Used in |
|---|---|---|
| React, React DOM | MIT | web app (bundled in the offline file) |
| Tailwind CSS | MIT | web app styles (build time) |
| lucide-react | ISC (some icons MIT, from Feather) | parked notebook and platform screens only; not in the classroom tool |
| Hono | MIT | `apps/api` (server only) |
| Vite, Vitest, Playwright, Biome, dependency-cruiser, TypeScript and other dev tools | MIT / Apache-2.0 | development only, not shipped |

## Project-made material

- Sounds: all synthesised with Web Audio at runtime. No samples.
- Icons (`packages/ui-icons`): drawn for this project as code.
- Raster art (`apps/web/src/shared/assets`, `art/`): generated with Google Gemini (image model) from prompts in `art/PROMPTS.md`, no third-party clip art. Check Google's terms for AI-generated output before redistributing.
- Songs in the "Bài mẫu" library are public-domain melodies; see the credit of each piece in the app (☰ > Thông tin).
