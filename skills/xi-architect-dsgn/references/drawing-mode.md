# Drawing mode — the v2.0.0 drawing standard (optional mode)

**Scope.** This file applies only when [`SKILL.md`](../SKILL.md) §7 admits drawing mode: the content
is a drawing (a plan, section, elevation, axonometric, exploded view, detail or material board that
explains something), or Chief asks for a plate. It never governs photographic imagery, image art
direction or page layout. Its constraints (pen tiers, poché, title blocks, scale bars, the three
drawing type roles, the paper theme, the single accent family and its "Never" list, including no
gradients, no blur and no second accent) stay inside this mode.

**Provenance.** Everything between the two markers below is the body of the installed
`SKILL.md` v2.0.0 (lines 7–198; file sha256 `3445ab572d39e0b9d48e7263b5f7fad30e538d1c627f8d829d3a43a0fbe937f8`),
moved here verbatim. The candidate check compares it byte for byte with that source.

**Reading the verbatim text.**
- Its paths (`standard/specimen.html`, `references/02-projections.md`, `kit/arch-lint.mjs` …) are
  relative to the skill root, as they were in the original `SKILL.md`.
- Its Files table abbreviates the eight drawing references with an ellipsis. In this candidate they are, exactly:
  [`references/01-drawing-language.md`](01-drawing-language.md), [`references/02-projections.md`](02-projections.md),
  [`references/03-symbols-annotation.md`](03-symbols-annotation.md), [`references/04-sheets-boards.md`](04-sheets-boards.md),
  [`references/05-material-palette.md`](05-material-palette.md), [`references/06-inspiration-register.md`](06-inspiration-register.md),
  [`references/07-engine.md`](07-engine.md) and [`references/08-verify.md`](08-verify.md).
- Where it says "Paper", it means the Paper file *Interior Design*, which is learning material. It is
  not the active inspiration board ([`boards/README.md`](../boards/README.md)).
- Its heading "# XI Architect Design (v2.0)" is kept as provenance; the skill's current contract is
  [`SKILL.md`](../SKILL.md).

<!-- BEGIN VERBATIM: SKILL.md v2.0.0 lines 7-198 -->
# XI Architect Design (v2.0)

The direction comes from the Paper file *Interior Design* and its five pages: Fundamentals, Three-Dimension, Boards Design, Texture Design System, Inspirations. Its language is the architect's: drafting discipline, poché, measured views, one decisive colour, and a sheet that tells you what you are looking at.

## The one idea

**A figure is a plate: one sheet of a drawing set, drawn to an office standard.** The reader should know in two seconds which view it is, what the subject is, how big it is and where to look, and at 4× the construction should still hold. Depth is never soft shading. It is drafting:

- **The pen.** cut › profile › edge › detail › surface.
- **Mass.** Poché for what is cut, a ground to stand on, a flat shadow.
- **Value in three steps.** White faces, one shade side, one meaningful face.
- **Ghosting.** Context is drawn but not discussed.
- **One colour moment.** The accent goes on the single thing the figure is about.
- **Words stay keyed.** Numbers in the drawing, words in the key list.

**Start every figure by opening `standard/specimen.html`.** It is the standard, drawn by the kit it documents (sheets S-00 to S-08). **`examples/daylight/a-201.html`** is the bar for a finished plate: a section and a cutaway isometric of a room, with the sun's altitude moving the light through both, every number true. Paper stays the inspiration archive. Re-open it only to extend the standard, and record what was taken in `references/06-inspiration-register.md`.

## 1 · Admission — HARD STOP, as in xi-frontend-design-pro §0.8

Fires when a brief asks for an explanatory figure, an isometric or axonometric illustration, a technical drawing, or a live diagram. Ask once, bundled with the §0 direction question when both are open:

1. **Subject or furniture?** A subject-grade figure (a hero, the product object, an explainer that carries the thesis) earns a plate. A decorative card-sized illustration stays on System W wireframe cards (xi-frontend-design-pro §0.8, xi-base-motion-system §4.5).
2. **Direction fit.**
   - *Native:* architectural, interior and material; technical and spec-sheet; editorial-technical.
   - *Elsewhere* (luxury, playful, handcrafted): one sentence of argument, or the plate ships as a still in the page's own ink.
3. **Size it before starting.**
   - *Plate:* one or two drawings. This is the default and needs no permission.
   - *Sheet:* two or three drawings plus details. Name it.
   - *Set:* several sheets or boards. Give an estimate and get Chief's yes first.
4. **Motion temperament.** Pick one and record it in brief line 5:
   - **Still plate** (default).
   - **Input-driven.** One native control moves the model, as in A-201.
   - **Explode / assemble scrub.** Position-driven, along the travel lines.
   - **Section-cut sweep.** The cut plane slides and the poché follows it.
   - **Layer peel.** Finish layers lift off.
   - **Plan ↔ axo crossfade.** Between two pre-built drawings, never a re-projection.

   All of them are scheduled by xi-base-motion-system: no private rAF, instant under reduced motion.

## 2 · Workflow

Most of the quality is decided before any geometry.

1. **Truth first.** Write the model as a small pure module (A-201: `daylight-model.mjs`) and drive every readout, count and value from it. Prefer real geometry to illustration. When the drawing is illustrative, say so and mark it **NTS**. A scale bar appears only when the units are real.
2. **Choose the view by what must be revealed** (`references/02-projections.md`). At most two drawings per plate.

   | View | Reveals |
   |---|---|
   | Plan | Where things are |
   | Section | Heights, what is cut, how light or air moves through |
   | Elevation | A face |
   | Isometric, dimetric, trimetric | 3D relationships, measurable |
   | Plan oblique | A true plan lifted |
   | Cutaway | An interior; the near walls come down in poché |
   | Exploded axonometric | Assembly and order |
   | Detail | A junction |

   Set the angles explicitly: true iso is 35.264°, and the engine's 30° default is a 2:1 dimetric.
3. **Find the object.** If the idea is abstract, give it a body an architect would draw: a room, a wall assembly, a stair, a sample board, a piece of joinery. Draw it once; let the views explain it.
4. **Assign the pen** (`references/01-drawing-language.md`). List what is cut, the profile, the edges, the details, the surface, what is hidden or above, the centre lines and the context. A plate needs at least three tiers at a heavy:light span of 3:1 or more.
5. **Mass and value.**
   - Poché the cut.
   - Seat the subject on a ground.
   - Ghost the context.
   - Spend the accent on one thing: the light, the program, the lifted part, the variable.
   - A material plate declares `data-palette` and gives up the single accent (`references/05-material-palette.md`).
6. **Scale.** A person, a scale bar, or the one dimension that matters.
7. **Annotate** (`references/03-symbols-annotation.md`). At most six keys per drawing, built with `keyedLeaders()`. Dots sit inside their parts, keys stand in aligned columns close to the object, and leaders never cross. When drawings share parts, use one keynote list for the sheet. Bubbles, tags, numbers and dimensions are the only words in a drawing.
8. **Sheet** (`references/04-sheets-boards.md`).
   - Use `sheet()` with a grid (single, multi, anchored or modular).
   - Every drawing gets a title (number bubble, name, scale), and the sheet gets a title block.
   - Notes hold the key list, the live control and the truth caption.
9. **Build.**
   - Orthographic views are authored in 2D with `view2d` (y up for sections and elevations, `flipY:false` for world plans).
   - Paraline views go on the engine through `bridge(k).scene(A, P)` (`references/07-engine.md`).
   - Never use inline stroke widths.
10. **Make it live, only if admitted.** One native control, readouts from the model, no idle loop. Moving geometry comes from **one function shared by the build and the page** (A-201 `live.mjs`), so the rest state and the live state cannot disagree.
11. **Verify like a critic** (§5). Read every PNG, at rest and at the extremes of the input.

## 3 · The standard, short form

- **Pens, in screen px, non-scaling.**

  | Pen | Width | Notes |
  |---|---|---|
  | cut | 2.6 | Poché is outlined with it |
  | profile | 2.0 | `profileUnderlay` |
  | edge | 0.9 | |
  | detail | 0.6 | |
  | surface | 0.4 | |
  | ghost | 0.5 | Grey |
  | hidden | 0.6 | Dashed 4 · 3 |
  | center | 0.4 | Chain |
  | dim | 0.4 | |
  | leader | 0.6 | Accent |
  | travel | 0.6 | Accent, dashed |
  | ray | 0.6 | Accent |

  The tiers keep the drafting *order*, not its absolute widths. Every tier scales by 0.8 below 640 px.
- **Profile, not outline.** The subject's silhouette comes from its fills stroked heavy and painted first. Every part keeps an edge-weight outline of its own, and interior box corners are drawn (`interiorEdges`).
- **Value has three steps.** White faces, the side away from the light in one grey, one face that means something in the accent. Poché is ink. No gradient anywhere.
- **Ground.** A flat ground tone with seeded stipple. A flat shadow only where a sun is part of the drawing's truth or a fixed 45° convention; never both, never blurred. A person stands on the ground for scale.
- **Context.** Ghost-grey lines on white, drawn behind and never annotated.
- **Cutaway.** Near walls come down to a stated height with poché tops ("Near walls cut at 400"), so the interior reads without losing the room's edge.
- **Exploded.** Parts are recorded at rest and drawn apart. Travel lines run from where a part bears to the same point apart, are drawn under the parts, and stay short enough for the eye to reassemble the object.
- **Colour.** Paper theme by default: white sheet on a `#F1F1F1` field, ink `#111`. One accent family:
  - **signal** `#E5481C` / fill `#F8B898`
  - **navy** `#093A72` / tint `#BEC9DB`
  - **terracotta** `#A4540F` / tan `#E1B187`

  The `ink` theme is for dark bands; `navy` is a single-ink plate.
- **Type, three roles.**
  - Title: Avenir Next Condensed 600, caps, +0.06em.
  - Label: Helvetica Neue 12.5.
  - Caption: 12, ink 3.

  Inside XI pages these map onto the page's own type roles. Drawing text must render at ≥ 6.5 px at 390 px wide, which means at least about 6.5 × viewBoxWidth ÷ 322 user units.
- **Lines resolve.** Every line ends on a stroke, a dot or a fill. Only extension, break, grid, section-cut, ground and sun-ray lines may end in air, and their role says so.
- **Never:** blur or halo, one weight everywhere, near-equal tone ramps, corner labels around an empty box, monospace labels, floating labels, crossing leaders, decorative RGB channels, gradients, a second accent without a declared palette.

## 4 · Contracts

**Theme.**
- A figure never brings a second palette. Map arch tokens onto the page's surface, ink and accent variables (xi-frontend-design-pro §2.3) by overriding `--arch-*`; never fork the CSS.
- Light or dark follows the page band: `data-arch="paper"` on paper bands, `"ink"` on dark bands. Ship both only when the page bands.

**Truth.**
- Every number on the plate comes from the host product's real model module, named in the brief.
- An illustrative model says so in its caption, and the plate says NTS.
- Previews and abstractions are labelled honestly.

**Delivery.**
- `archPage` and the specimen are development artifacts. In XI delivery a plate ships as integrated source: static markup from a server component plus one small client module that writes attributes on refs, or a vendored SVG inside the approved route.
- Vendor this skill's `engine/` (with its LICENSE), `kit/arch.css` and `kit/arch-kit.mjs`. Never load them from a CDN at runtime.
- The figure joins the host's frame authority and scroller: no private rAF chain.
- In a serializable-document product, figures are an adjacent lane, never a document layer.

**Budget.**
- One plate per page section and at most one per viewport.
- If a plate is the page's signature gesture (brief line 2), the rest of the page goes quiet around it.
- A plate consumes the §3.1 composition budget like any shelf piece.
- WebGL inside a drawing is admitted only through xi-three-system.

## 5 · Verification

Run each check to zero, and read the PNGs: a passing check is not taste.

```
node <build>.mjs --audit                              # geometry audit: "audit passed" for every paraline scene
node standard/verify.mjs <page.html> --shots          # per sheet: arch-lint @1440 and @390, line ends, capture
node kit/arch-lint.mjs <page.html> --select '[data-sheet="A-201"]' --width 390
node tests/run.mjs                                    # proves arch-lint still catches each failure it claims to
```

A live plate is also checked at the extremes of its input. A-201 exposes `window.__daylight(alt)`; drive `engine/browser/drive.mjs` with `eval` + `lines` at the minimum, middle and maximum (`references/08-verify.md`).

Critic pass, both widths, 1× and 4×. Ask each question:

- Can you name the view type, the subject and the scale in two seconds?
- Do the weights read as depth?
- Is there exactly one accent?
- Is every leader short, uncrossed, and landing on its part?
- Does every junction resolve at 4×?
- Is the white space deliberate?
- Does the plate sit beside `examples/daylight` and the Paper inspirations as one family?

Then the house gates: the rest state is complete without motion, controls are keyboard-reachable with designed focus, there is no horizontal overflow, and the page's ship checklist (xi-frontend-design-pro §7) passes.

## Files

| Path | Role |
|---|---|
| `standard/specimen.html` | **The standard**: S-00 index · S-01 pens · S-02 value and mass · S-03 projections · S-04 symbols · S-05 annotation and type · S-06 hatch and material · S-07 palettes · S-08 sheets and boards. Rebuild with `node standard/build.mjs --audit` |
| `examples/daylight/` | Plate A-201: `daylight-model.mjs` (the truth), `live.mjs` (the moving geometry), `build.mjs`, `a-201.html` |
| `kit/arch.css` | The standard as CSS: tokens, pens, themes, accents, engine-class mapping, sheet layout |
| `kit/arch-kit.mjs` | `pen` `outline` `glyph` `swatch` `text` · `view2d` `fit2d` (2D drawing, poché, hatch, doors, dims) · symbols (`gridLine` `sectionMarker` `elevationTag` `roomTag` `northArrow` `scaleBar` `breakLine` `leader` `keyedLeaders` `hatchDefs` `personAt`) · `bridge(k)` (`scene`, `profileUnderlay`, `interiorEdges`, `face`, `groundPlane`, `castShadow`, `travel`, `person`, `planOblique`, `VIEWS`) · sheet HTML (`drawing` `legend` `titleBlock` `sheet`) |
| `kit/arch-page.mjs` | Node-only page shell for development plates |
| `kit/arch-lint.mjs` | Twelve in-page checks of the standard |
| `engine/core/` | The paraline engine: camera and solids (`iso-kit`), turned and swept bodies (`lathe`, `tube`), the recorder and geometry audit (`audit`) |
| `engine/browser/` | Headless Chrome: `drive` (scripted actions), `capture`, `lines` + `line-ends` (the line-end check) |
| `standard/verify.mjs` | Lint at both widths, line ends and captures for every sheet on a page |
| `tests/` | Fixture plates: one clean, twelve broken, each failing its own named check |
| `references/01…08` | Drawing language · projections · symbols and annotation · sheets and boards · colour, material and hatch · inspiration register · engine · verification |

## Paired skills

| Skill | Role |
|---|---|
| `xi-frontend-design-pro` | Direction, gate discipline, budgets; admits the plate |
| **`xi-architect-dsgn`** (this file) | The drawing standard, its kit, engine, contracts and verification |
| `xi-base-motion-system` | Motion scheduling, resilience, System W for lightweight cards |
| `xi-three-system` | Admission of WebGL |
<!-- END VERBATIM -->
