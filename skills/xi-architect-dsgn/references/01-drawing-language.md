# 01 · Drawing language — pens, mass, value

Sources: Paper › Fundamentals (*Drawing convention page*, *Kitchen floor plan*, *Kitchen technical drawing*), Three-Dimension (*Technical drawing types*, *Isometric drawings*), Inspirations. Specimen: S-01, S-02.

## The pen table

Drafting sets hierarchy by line weight: "the walls that are cut are the most heavily rendered; furniture and built-ins are lighter; hidden elements are dashed." Screen tiers keep the *order* and a heavy:light span of at least 3:1. They do not keep absolute widths, because lines under 0.4 px vanish on a screen. All strokes are `vector-effect: non-scaling-stroke`, so a tier has the same width at every figure size. Below 640 px every tier scales by 0.8 (`--pen-k`).

| Pen | px | Drafting | Use |
|---|---|---|---|
| `cut` | 2.6 | 0.05″ · 1.27 mm | Section cuts, the poché outline, the ground line in elevation and section |
| `profile` | 2.0 | 0.03″ · 0.76 mm | The subject's silhouette, elevation silhouettes, a board's edge |
| `edge` | 0.9 | 0.014″ · 0.36 mm | Part and object edges, interior box corners, top front creases |
| `detail` | 0.6 | 0.007″ · 0.18 mm | Furniture, hardware, seams, symbols |
| `surface` | 0.4 | 0.003″ · 0.08 mm | Hatch, texture, ticks, dimension and extension lines |
| `hidden` | 0.6, dashed 4 · 3 | — | Objects above the cut or hidden from view |
| `center` | 0.4, chain 12 · 3 · 2 · 3 | — | Grids and centre lines |
| `ghost` | 0.5, ghost grey | — | Context drawn but not discussed |
| `leader` | 0.6, accent | — | Keyed leaders |
| `travel` | 0.6, accent, dashed 3 · 3 | — | Exploded axonometric: the direction and length of the move |

Write lines with `pen(d, tier, { role })`. A closed shape is `outline(d, tier)`, which is not line-checked because it has no ends. A filled symbol mark (tick, pointer, needle) is `glyph(d)`, never a line. A pen-table sample is `swatch(d, tier)`. **Never write `stroke-width` inline**: it beats the CSS and arch-lint fails it.

## How the engine's classes map onto the pens (arch.css)

- `.iso-solid > .iso-edge` (each part's own outline) is `edge`, in ink.
- `.iso-crease` (the top front edges) is `edge`, in ink 2.
- `.iso-bevel` is `surface`.
- Inner engine lines map by tone: `hi`/`mid` to detail, `lo`/`faint` to surface in ink 3.
- The engine sorts side faces into four light buckets; the standard collapses them to **three values**: bucket 0 is `--arch-shade-b` (the side in shadow), bucket 1 is `--arch-shade-a`, and buckets 2–3 and the top are white. A ramp of near-equal tones reads as mush; three decisive values read as form.

### Depth comes from three moves, not from shading

1. **Profile underlay.** `bridge(k).scene(...)` paints the subject's fills stroked at twice the profile width *before* the parts. The parts' own fills cover the inner half, so only the outer silhouette survives. This is the drafting "profile line". Parts marked `isSubject: false` (context, ghosts) get none.
2. **Interior edges.** `extrude` draws a vertical only where face visibility flips. `interiorEdges()` adds the corner between two visible faces; tangent edges on rounded corners are skipped, as drafting does.
3. **One meaningful face.** `face(points3, P, kind)` paints one face's own polygon:
   - `accent`: the face that carries meaning
   - `shade`
   - `wash`: an accent tint, for a floor or a zone
   - `poche`: a cut surface

   CSS cannot reach a single side face, because the engine merges sides into shade buckets.

## Roles for solids (pass as `className`)

| Class | Effect |
|---|---|
| (none) | Subject: white faces, edge outline, profile underlay |
| `arch-minor` | Hardware and small parts: detail-weight outline |
| `arch-ghost` | Context: white, ghost-grey hairline, never annotated |
| `arch-poche` | A cut volume in ink |
| `arch-accent` | The one thing: accent fill, accent edges (the lifted roof, the variable lamp) |
| `arch-flat` | No shade side (diagrams only) |

## Mass and ground

- **Poché.** What the cut passes through is filled with ink and outlined with the cut pen (`view2d().poche`, `arch-poche`). It is the heaviest value on the plate. In sections, earth is poché too: a heavy band under the ground line.
- **Ground.** `groundPlane(shape, z, P, { stipple })`: a flat `--arch-ground` tone with seeded stipple. It is drawn first, under everything.
- **Shadow.** `castShadow(volumes, P)`: the hull of each volume's base and top, displaced along a 45° sun opposite the lit faces (light from `(-sinA, cosA)`, so shadows fall along `(sinA, -cosA)`). A flat tone, never blurred.
- **People.** `person(feet3, P, { height: 170 })` in paraline views, `personAt([x, y], H)` in 2D. A flat grey silhouette facing the viewer, standing on the ground layer. Leave it out of tabletop miniatures that are NTS.

## Value discipline

White faces, one shade side, one meaningful face. That is the whole ramp. Tone that does not mean something (a gradient, a gloss, a tinted shade family) is noise. The references reach depth with a heavy profile and a single rust face, or with black poché and white everything else. Copy that restraint.
