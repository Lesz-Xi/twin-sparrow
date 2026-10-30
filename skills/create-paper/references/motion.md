# Motion: four gestures that mean something

*v1.0, 2026-10-28, a draft for Chief's G2 review. Implemented in `templates/edition.js`, plain JavaScript using the Web Animations API, with no library and nothing loaded from the web. Checked by `scripts/qa_motion.mjs`.*

**The rule:** motion may only say what the still exhibit already says, and the still exhibit loses nothing. It appears in the HTML edition only. Print shows final states. Reduced motion shows the same end states at once. Without the script, every exhibit is complete.

## The four gestures

| Gesture | What it says | Trigger | Form | Time |
|---|---|---|---|---|
| **Linked highlight** | "This row and this mark are the same datum" | Hovering or focusing any keyed mark, a data row or a table row | The exhibit dims every other keyed mark to 28% and other rows to 45%; the readout shows *value, then label* | 140 ms |
| **View change** | "This changed; the frame held" | A view button (2024 ↔ 2026; share ↔ index) | Views stack in one grid cell, so the frame keeps its height. Marks with the same key move and resize from where they were (FLIP, transform only); everything else cross-fades. | 320 ms |
| **Table re-sort and filter** | "Same rows, new order" | A sort button in the header; a filter button | Rows travel to their new places (FLIP translateY); rows coming back fade in; rows filtered out leave | 240 ms |
| **Arrival** (opt-in, once) | "Measured from zero" | An exhibit with `"motion": {"arrive": true}` first scrolling into view | Bars grow from the baseline (scaleX); lines draw; staggered by at most 280 ms; never replays; skipped if the exhibit is already in view at load, so there is no flash | 560 ms |

Easing for all four is `cubic-bezier(0,0,0,1)`, groundwork's ease: fast out and soft landing, with no bounce or overshoot.

**Outside the exhibits, one gesture:** the theme switch's thumb slides 16px from the sun to the moon in 320ms while the track, the reference, holds: "the theme changed". It runs only when the switch is pressed, never on load, and under reduced motion it jumps ([visual-system.md](visual-system.md) §8).

**Not motion:** the outline rail marks the section in view by lighting its numeral in the accent, and the exhibit in view in ink (`aria-current`), as the reader scrolls. That is state, so it has no animation and reduced motion doesn't affect it.

## The readout: what hover and focus say

The readout has its own full-width row, right-aligned, under the units and key, so its sentence stays on one line. It reserves that line, so the chart never jumps. The specimen's 124 sentences are at most 584px wide; only phones wrap them, onto two reserved lines. Before any hover it shows "Hover or focus a mark to read it" ("Tap…" on touch screens).

It leads with a value in mono, then one sentence written by the build (`readouts()` in `exhibits.py`). The sentence says what the datum is, where or when, and the comparison the exhibit's claim is about:

| Chart | Value · sentence (specimen) |
|---|---|
| Bar | `44.0%` · Sector C, 2026: highest of 8; 10.5 points above Sector F |
| Dot | `41%` · Source 3 (survey): Highly exposed 19%, Exposed 41%; 22 points apart |
| Dot, one series, log axis | `4,300 min` · Post: Median wait 4,300 min; highest of 5, 17.9× Email |
| Dumbbell | `+17 min` · Task 4 · approval: Stated 5 min, Experienced 22 min (4.4×) |
| 100% bar | `12% automated` · Group A: Augmented 58%, Mixed 30%, Automated 12% |
| Line | `2023` · Region 2 25%, All regions 15%; Region 2 is 10 points above All regions |
| Heat cell / row | `3` · Sector A · Augment: 3 of Sector A's 6 workflows / Sector A: 6 workflows; most often Augment (3) |
| Schematic | `Step 2 of 5` · Name the binding constraint: what limits the result |

**How it works:**
- **Units come from the spec:** `"unit": "%"` or `" min"`, per exhibit or per view. A percent difference is said in points.
- **Line charts answer by year.** A hover column per year draws a crosshair and a point on every series. In small multiples the same year is marked in every panel, and on the data table's row for that year.
- **Labels, ticks and rules never take the pointer,** so pointing at a label reads its row.
- **Screen readers:** the readout is announced on keyboard focus only, not on every pointer move.
- **The data table** behind every chart holds every field of every view and panel. Its rows carry the same readouts.

## Cut, with reasons

- **Numbers counting up:** the in-between values are false values a reader can catch mid-flight.
- **Scroll-pinned scenes and scrollytelling:** they break scanning and reference reading, and print can't show them.
- **Looping, pulsing or decorative hover effects on charts:** they say nothing.
- **Animating every exhibit on arrival:** arrival is reserved for charts where the baseline is the point, and Chief decides at G2 whether to keep it.
- **Morphing line paths between views:** paths cross-fade instead, because interpolating a path invents intermediate shapes. End dots still move.

## Rules for every gesture

1. **Reduced motion** (`prefers-reduced-motion: reduce`): the script checks the media query before every animation and applies end states at once. The stylesheet also zeroes CSS transitions.
2. **No information exists only in motion.** Every value is on the chart, in its data table, or both.
3. **Print** hides the controls and shows final states. An exhibit with `"print": "all-states"` prints every view, labelled.
4. **Labels are untrusted text.** The readout uses `textContent` only.
5. **Theme** (Auto, Light, Dark) is remembered per viewer in `localStorage`, guarded with try/catch. With storage blocked, the page still follows the system setting.

## Verification

`node scripts/qa_motion.mjs <page.html> [--out receipt.json]` drives headless Chrome over the DevTools protocol, the way groundwork's `qa-browser.mjs` does. It runs at 390px, with motion and then with reduced motion, and checks:
- no horizontal overflow;
- arrival animates once, or not at all under reduced motion;
- hover links exactly one datum across chart and table, and the readout shows a value;
- keyboard focus links like hover;
- a view button switches every panel, and the frame's height holds;
- view changes, sorts and filters animate with motion on and don't animate with reduced motion;
- sorting keeps the same rows and reverses their order;
- filters show only matching rows, and "All" restores them;
- in print media, controls are hidden, wide charts are used, and all-states exhibits show every view;
- no console errors.

On a paper without a feature (no bar, dot or segment mark, no chart with a data table, no labelled chart), its check is skipped, and the receipt lists each skip with its reason. The specimen passed 39 of 39 on 2026-10-28, with nothing skipped. These checks prove behaviour, not taste: whether each motion *reads* as its meaning is Chief's call at G2.
