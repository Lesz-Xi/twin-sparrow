# 02 · Projections — choose the view by what must be revealed

Sources: Paper › Three-Dimension (*Technical drawing types*, *Isometric drawings*, *Technical drawing illustration*, *Technical perspective diagram*, *Software design layers*), Fundamentals (*Types of drawings*: plans, RCPs, furniture and finish plans, elevations, details), Inspirations (sections, the exploded program axo). Specimen: S-03.

"The choice of angle will emphasize certain parts of the object; choosing the correct angle and projection method is essential to the success of the drawing as a communicative tool."

## The matrix

| View | Reveals | Pick it when | Author it with |
|---|---|---|---|
| **Plan** (cut about 1.2 m above the floor; for objects, just above the subject's mid-height) | Adjacency, layout, circulation, where things sit relative to each other | The idea is *where*: a layout, a light's pool, a route | 2D, `view2d({ flipY: false })` in world plan coordinates |
| **Reflected ceiling plan** | What is overhead: fixtures, heights | Lighting, ceilings, anything hung | 2D, with a legend |
| **Section** | Heights, what is cut, inside against outside, levels | The idea is vertical: stacking, a cavity, a raumplan | 2D, y up; poché cut; earth band; the surfaces beyond in edge or detail |
| **Elevation** | The composition of a face | The idea is a facade, a cabinet front, a proportion | 2D, y up; silhouette in `profile`, ground line in `cut` (free ends) |
| **Detail** (1:10 to 1:1) | A junction: how it is made | Fabrication, layers, an interface | 2D; hatch the cut materials; a key list of the layers |
| **Isometric** 45° / 35.264° | Three equal axes, measurable | A neutral 3D overview; cutaways of rooms | `VIEWS.iso` |
| **Dimetric** 45° / 30° | Two equal axes, a calmer top (the engine's default) | Objects on a table; small assemblies | `VIEWS.dimetric` |
| **Trimetric** 30° or 60° / 30° | One long side favoured | Long objects, a facade with depth | `VIEWS.trimetric`, `VIEWS.trimetricLong` |
| **Plan oblique** 45° or 30°, s = 1 | A true plan lifted, verticals full length | Interiors from above; plan-based reading | `VIEWS.planOblique45` (paraline wrapper) |
| **Exploded axonometric** | Assembly, order, what is inside | Layers, a lid, a stack, a program lifted out of a building | iso or dimetric, with `move` + `order`, travel lines |
| **Perspective** | Experience, eye level | Drawing mode: rarely, for mood | Not in the kit. For images, perspective is the normal camera; see [`references/11-composition.md`](11-composition.md) |

**At most two drawings per plate.** Pair the view that tells the truth with the view that shows the experience. A plan beside an axo says *where* and *what*. A section beside a cutaway says *how* and *what it is like* — A-201 pairs Section A (the rays at their true angle, dimensioned) with a cutaway isometric (the light on the floor).

## Paraline on the engine

```js
import * as k from "engine/core/iso-kit.mjs"; import * as A from "engine/core/audit.mjs"; import * as a from "kit/arch-kit.mjs";
const B = a.bridge(k);
const P = k.fitProjection(points3, W, H, { pad: 40, ...a.VIEWS.iso });
const S = B.scene(A, P, { order: [] });                  // order lists exploded pieces
S.slab("wall.north", plan, z, h, { className, faces: [[pts3, "accent"]], inner, isSubject, move, piece });
S.cylinder("post", cx, cy, r, z, h, { ... });
S.part(name, centre, paths, auditShape, options);       // lathe bodies, prisms (G.solidOf, G.prismOf)
const body = S.render({ ground: B.groundPlane(...) + B.castShadow(...) + travel, over: leaders + people });
```

- **Angles are explicit.** The engine's default (45°, 30°) is a 2:1 dimetric. True isometric is 35.264°.
- **Cutaway.** Take the near walls (the ones facing the viewer) down to a stated height and give their tops a `poche` face. Cut low enough that nothing the drawing is about hides behind them: in A-201 the near walls stop at 400, so the sunlit patch stays visible down to the lowest sun.
- **Grounding.** Parts with `z = 0` are grounded automatically. Everything else must be held by contact, because the audit's support check fails a loose part.
- **Plan oblique.** It equals the orthographic camera at elevation `atan(1/s)` followed by a y-stretch of `√(1+s²)`. Depth order, the audit and the line check stay valid. `paraline()` in `standard/common.mjs` does this; text and keys go in `overScreen`, after the stretch.
- **Scale in a paraline view** is `B.unitPx(P, [1, 0, 0])` (it uses `axisVector`), never `P.scale`.

## Exploded axonometric

"Key to the exploded axonometric drawing is the ability for the eye to reconstitute the complete object. Dashed lines are added to indicate the direction and length to which the drawing has been taken apart."

- Record the moved part **at rest**, with `move: [0, 0, lift]` and its piece in `order`. The audit checks rest, apart and the explode frames. Draw it apart.
- Lift by about 0.4–0.8× the part's own height: far enough to read inside, close enough to reassemble.
- **Travel lines** run from the point where the part bears at rest to the same point apart. Draw them **under** the parts (in the ground string) so the moved part covers their upper ends. Don't start them at corners that hang in air.
- The lifted part is usually the accent (`arch-accent`): it is what the drawing is about.

## Orthographic in 2D

```js
const fit = a.fit2d([minX, minY, maxX, maxY], W, H, pad, { flipY: false });  // plan, y down = world y
const V = a.view2d(fit);
V.poche([ring, ...]); V.shape(points, "edge", { part, fill: "solid" | "tone" | "none" }); V.rect(...); V.circle(...);
V.hatch(points, "ah-concrete", "cut"); V.door(hinge, width, closedDeg, openDeg); V.dim(a, b, offsetPx, "2700");
```

- **Plans are painted low to high.** Draw by top height: the deck, then the mat, then the bases, then the things on them. Things cut by the plane are `poche`; things above it are `outline(..., "hidden")`.
- **Sections:** poché for everything the plane passes through, including earth below the ground. The surfaces beyond are edge or detail, and openings seen through are `fill: "tone"`.
- **Elevations:** the silhouette closed in `profile`; the ground line in `cut` with `role: "ground"` free ends; a person at the ground.
- **Dimension offset sign:** positive offsets go to the right-hand normal of a→b *on screen* (below a left-to-right line, left of a top-to-bottom line). Check every dimension on the capture.
- **Text floor:** text in a drawing should be at least 6.5 × viewBoxWidth ÷ 322 user units. For example, at least 7.3 for a 360-wide drawing.
