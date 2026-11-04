# 08 · Verification

A plate is finished when the checks run to zero **and** the critic pass finds nothing. Checks catch faults; they don't prove taste.

## The checks

| Command | Proves |
|---|---|
| `node <build>.mjs --audit` | Paraline geometry: every part supported, no interlocks, true depth order (`audit passed` per scene) |
| `node standard/verify.mjs <page.html> --shots` | For every sheet: arch-lint at 1440 and at 390, the line-end check, a capture into `standard/shots/` (plus `<id>-lines.png` with any floating end ringed) |
| `node kit/arch-lint.mjs <page> --select '[data-sheet="ID"]' --width 390 --json` | The standard, measured in the page |
| `node tests/run.mjs` | The lint itself: the clean fixture passes, and each of twelve broken fixtures fails only its own check |

### arch-lint's twelve checks

1. **Pen tiers:** at least three weights, heaviest ≥ 3× lightest (an underlay counts as half its stroke).
2. **One accent:** saturated hue families inside the drawings ≤ 1, unless the sheet declares `data-palette`.
3. **No blur or halo.**
4. **Title block:** with a sheet number; every drawing titled.
5. **Leaders land on their part:** each `.arch-dot[data-target]` lies inside a fill of that part.
6. **Leaders do not cross.**
7. **Dimensions are whole:** every extension line meets a dimension line.
8. **Free ends are conventional:** only extension, break, grid, section-cut, ground and ray lines.
9. **Layer order:** ground, shadow and stipple under every solid; people above the ground.
10. **No inline stroke widths.**
11. **Text floor:** smallest rendered text ≥ 6.5 px at the viewport tested. Run at 390.
12. **No horizontal overflow.**

What it can't see: occlusion (a dot inside its part but hidden behind another), colour inside `color-mix()` values, whether the view was the right choice. That's what the critic pass is for.

## A live plate: test the extremes

The rest state is one state. Drive the input to its minimum, middle and maximum and check each one:

```js
// actions.json for engine/browser/drive.mjs
[["wait", 500],
 ["eval", "window.__daylight(30).alt"], ["lines", null, "[data-sheet=\"A-201\"]", {}],
 ["eval", "(archLint)({ select: '[data-sheet=\"A-201\"]' })"],
 ["eval", "window.__daylight(70).alt"], ["lines", null, "[data-sheet=\"A-201\"]", {}],
 ["shot", "standard/shots/A-201-sun70.png", "[data-sheet=\"A-201\"]"]]
```

Inline arch-lint's function by `archLint.toString()` (it is exported from `kit/arch-lint.mjs`). A plate should expose one test hook (`window.__daylight`) that sets the input the way the control does.

## The critic pass

At 1440 and at 390, at 1× and at 4×, at rest and at the extremes:

1. **Two seconds.** Can you name the view, the subject, the scale and where to look?
2. **Depth.** Do the weights read as near and far, cut and uncut? Is the profile clearly the heaviest line around the subject?
3. **One accent.** Is the colour on the one thing, and nowhere else but its leaders?
4. **Keys.** Are the leaders short, uncrossed, and on their parts, with keys close to the object in aligned columns?
5. **Junctions at 4×.** Do corners meet, hatches end on edges, dimensions close?
6. **White space.** Is the empty space deliberate, with drawings sized to their cells and nothing stranded?
7. **Truth.** Is every number from the model, and does the caption say what is not modelled?
8. **Family.** Does it sit beside `examples/daylight/a-201.html`, the specimen and the Paper inspirations as one family?

Then the house gates: the rest state is complete without motion, controls are keyboard-reachable with designed focus, reduced motion is instant, and the page's ship checklist passes.
