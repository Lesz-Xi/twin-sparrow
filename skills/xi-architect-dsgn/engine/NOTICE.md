# engine/ — notice

This engine is derived from an MIT-licensed isometric SVG kit (see `LICENSE`, © 2026 Ryan), taken at commit `454a0ef` on 2026-10-15 and owned here from then on.

Changes from the source:
- Kept only the projection, solids, lathe/tube, audit and headless-browser modules (`core/`, `browser/`).
- Removed the card and legend builders (`plateHtml`, its swatches), the page shell (`pageHtml`), and the halo (`solidSvg({ halo })`, `haloOf`).
- `ISO_CSS` reduced to structure, with paper defaults at zero specificity. The dark default theme, the four-tone ramp, the halo, the colour tones and the card styles are gone; the look is `kit/arch.css`.
- CSS custom properties renamed to `--engine-*`.

The LICENSE file must travel with any vendored copy of this folder.
