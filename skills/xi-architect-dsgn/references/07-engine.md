# 07 · The paraline engine (`engine/`)

The engine draws parallel projections of solids and proves their geometry. The drawing standard (`kit/`) decides how they look. 2D drawings — plans, sections, elevations, details — never need the engine: author them with `view2d`.

```
engine/core/iso-kit.mjs   camera (iso, depthOf, towardViewer, axisVector, fitProjection), solids (slabOf, cylinder,
                          extrude, roundedPlan, ringOf, circleRing), surface marks (planOutline, sideSeam, knurl,
                          radialTicks, ring, sideArc, coil, topTicks), emitters (solidSvg, lineSvg, dotsSvg, wireSvg,
                          faceTextSvg, figureSvg), translateAlong, ISO_CSS (structure only; the look is arch.css)
engine/core/lathe.mjs     turned and swept bodies along any axis (frameAlong, solidOf, prismOf, lathe, bandsOf …)
engine/core/tube.mjs      pipes and cables as depth-sortable chunks
engine/core/audit.mjs     recorder, settle (true depth order by ray-cast), the --audit checks (support, clearance,
                          depth order, interlocks …), shape constructors (slab, cylinder, disc, prism, box)
engine/browser/drive.mjs  headless Chrome, scripted: wait, eval, move, click, key, shot, lines
engine/browser/capture.mjs  screenshots of a selector, at a width, at 1× or zoomed
engine/browser/lines.mjs + line-ends.mjs   the line-end check
engine/LICENSE            MIT; the engine's origin and changes are in engine/NOTICE.md
```

## Use it through `bridge(k).scene(A, P)`

```js
import * as k from "../engine/core/iso-kit.mjs";
import * as A from "../engine/core/audit.mjs";
import * as a from "../kit/arch-kit.mjs";
const B = a.bridge(k);
const P = k.fitProjection(points3, W, H, { pad: 44, ...a.VIEWS.iso });
const S = B.scene(A, P, { order: ["roof"] });             // pieces drawn apart (exploded)
S.slab(name, plan, z, h, { className, faces, inner, isSubject, move, piece, steps, bevel });
S.cylinder(name, cx, cy, r, z, h, { ... });
S.part(name, centre, paths, auditShape, options);          // lathe bodies and prisms
const body = S.render({ ground, over });                   // ground first, then the profile underlay, parts, over
```

What the scene does for you:

- **Records every part's true shape.** The audit's stand-in check fails a drawn shape that the recorded shape doesn't cover.
- **Settles depth order** by ray-casting every overlapping pair, at rest and apart, then sorts the parts.
- **Runs the audit on `--audit`.** Every scene must end with `audit passed`.
- **Paints the profile underlay** under the subject parts.
- **Grounds parts at z = 0** (and below). Everything else must be held by contact: the support check fails a loose part. Floating is a fault unless the part is exploded (`move` + `order`).

## Rules learned the hard way

- **Angles.** Use the presets. The engine's default (45°, 30°) is a 2:1 dimetric, not an isometric.
- **Scale.** One world unit is `unitPx(P, [1, 0, 0])` on screen, never `P.scale`.
- **No inline stroke widths, ever.** They beat the pens. arch-lint fails them.
- **Annotation lives in its own layer** (`over`), never inside a recorded part's markup. Leaders, ghost copies and underlays inside a part trip the stand-in check.
- **The line-end check** reads `path.iso-line` in the selected element only. Always pass `--select '[data-sheet="…"]'` and a tall `--height`, because ends outside the viewport can't be tested under a fill.
- **Faces CSS can't reach.** The engine merges side faces into shade buckets, so a single meaningful face is drawn with `B.face(points3, P, kind)` as part of its solid's `inner`. It then sorts with its solid, and walls and furniture cover it correctly (A-201's sunlit patch).
- **Moving parts of a live plate** are attributes on refs (`data-live`), recomputed by one geometry function shared with the build. The projection is linear: pass the origin and the three axis vectors (`iso([1,0,0]) − iso([0,0,0])` …) to the page instead of the engine.
- **Plan oblique** is the orthographic camera at `atan(1/s)` stretched by `√(1+s²)` in y (`B.planOblique`, `B.obliqueGroup`). Depth order and the checks are unchanged; put text after the stretch.
- **Hatch inside `<pattern>`** must not be non-scaling (arch.css sets `vector-effect:none`). Check it at 4×.
