# Exhibit doctrine: the unit that carries a claim

*v1.0, 2026-10-28. The genre's information anatomy is in [genre-atlas.md](genre-atlas.md) §3; the look is in [visual-system.md](visual-system.md); motion in [motion.md](motion.md). The enforcing authority is `validate_spec()` in `scripts/exhibits.py`, and the build refuses what it rejects. This file explains the rules and adds the ones only an author can keep.*

## 1. What an exhibit is

An exhibit is a numbered unit that carries **one claim**: a figure, a table or a schematic. Someone who reads only the exhibits (title, claim, units, source line) should be able to follow the argument.

- It lives in `exhibits/<id>.json`, with its data in a CSV, and is placed once in `paper.md` with `::: {.exhibit #<id>} :::`.
- The build numbers figures and tables separately, in reading order. Write `[](#<id>)` in the text to cite one; the build writes "Figure 3" or "Table 1".
- If an exhibit needs two claim sentences, it is two exhibits.

## 2. The five statuses

Every exhibit carries one status, shown in words and with a shape (never colour alone). The status says how far the exhibit can be trusted. The claim says what the data shows; the title or a note says whose data it is.

| Status | Meaning | Who may set it |
|---|---|---|
| `verified` | Each value was checked against its source at a named location, or computed by us from data we hold with the computation recorded | Only after the source gate has read that location. A source register entry or a data column says where each value comes from. |
| `claimed` | Values as a source reports them, read at a named location but not checked against that source's data or method | The default for published estimates. The text attributes them ("Source 3 reports…"). |
| `proposed` | Our own authored proposal: hypotheses, candidate records, a framework's content. An argument to test, not evidence. | Added 2026-10-28 in the first pilot, where a paper's hypothesis table and workflow atlas were neither evidence nor made-up values. The rows say what would test them. |
| `illustrative` | Hypothetical or synthetic values that show a form or a mechanism. Never evidence. | Always for made-up data. The title or note says so ("specimen data", "synthetic"). |
| `schematic` | No data: a method, a sequence or a structure | Schematics only. They cannot be key findings. |

Rules:
- **Status is copied, never assumed.** Copy it from the source register or the claim ledger. Status never upgrades in transit: see [groundwork-bridge.md](groundwork-bridge.md) §3.
- **The status follows the weakest value,** in the order `verified`, `claimed`, `proposed`, `illustrative`. An exhibit that mixes verified and claimed values is `claimed`, and one that adds our own proposals to reported values is `proposed`. Its notes say which is which.
- **Hover and the data table never change a status.** They show the same values.
- **A `proposed` exhibit says what would test it.** Its notes name the observation or check that could confirm or reject the rows, as the paper's text does.

## 3. The spec

Required fields are enforced by the build; the rest are optional. The nine specs in `examples/specimen/exhibits/` show every form.

| Field | Meaning |
|---|---|
| `id` | A lowercase slug, equal to the file name and the anchor (`ex-clocks`) |
| `kind` | `figure`, `table` or `schematic` |
| `status` | §2 |
| `title` | What is shown, where and when: place, period and population belong here |
| `claim` | One sentence the data supports at its status |
| `units` | The units line: required for every figure, on the exhibit, on every panel or on every view |
| `data` | The CSV path, relative to the spec (`../data/clocks.csv`). Required for figures and tables. |
| `sources` | One or more source lines. "Authors' calculations based on…" and "Original figure for this paper" are sources; silence is not. |
| `notes` | Definitions and method notes, one line each |
| `chart` | One chart: `type` plus its fields (§4). Or use `views` or `panels` instead. |
| `views` | Alternate states of one exhibit (`id`, `label`, `chart`, optional `units` and `unit`). One shows at a time, in the same frame. |
| `panels` | Small multiples (`title`, `chart`, optional `units`). Set `share_scale: true` when the panels must be compared. |
| `unit` | The readout's unit (`"%"`, `" min"`). A percent difference is read out in points. |
| `key` | `true` puts the exhibit in the key-findings strip (§6) |
| `short` | The outline's short title |
| `print` | `default-state`, or `all-states` when another view carries part of the claim |
| `motion` | `{"arrive": true}` only when "measured from zero" is the point ([motion.md](motion.md)) |
| `label` | Overrides the build's label, for example "Box 1" |
| Table fields | `row_key` (the column that identifies a row); `columns` (`field`, `label`, optional `bar`, `decimals`, `chip`, `numeric`); `sort` (`field`, `dir`); `filters` (`field`, `label`). A column with the same value in every row is said once, in a note; the build advises it. |

Chart fields:
- `series` items: `field`, `label` and `role`: `accent` for the claim, `second`, or `context`.
- Bar options: `highlight` (category values), `sort` (`desc`, `asc` or `none`), `decimals`.
- Line options: `zero` (`false` lets the axis leave zero), `annotate` (`x` and `text`, at most one), `end_labels`.
- Dot and dumbbell option: `scale: "log"` for values that span orders of magnitude (§5).
- Dumbbell: `from` and `to` (`field` and `label`).
- Heat table: `row`, `col`, `row_label` and the `cols` order.
- Flow: `steps` (`id`, `label`, `note`, `emphasis`).

## 4. Choosing the form

Pick the form from the comparison the claim makes, not from the data's shape.

| The claim compares… | Form | Note |
|---|---|---|
| Sizes across categories | `bar` | Sorted; values at the bar tips; always from zero |
| Two values per category (two methods, two groups) | `dot` with two series | The gap is the claim; the readout states it |
| Before and after, or stated and experienced, per category | `dumbbell` | Open ring for "from", filled dot for "to"; the readout gives the change and the ratio |
| Change over time | `line` | The claim series in the accent; one annotation at most |
| The same change in several groups | `line` panels, `share_scale: true` | A 2 × 2 grid, not one tangle of lines |
| Parts of a whole | `stacked100` | Three parts at most; more parts means dots or panels |
| Counts by two attributes | `heat` | A real table; the cells carry their numbers |
| Rows a reader looks up, sorts or filters | `table` exhibit | Keep the evidence status column visible |
| A method or a sequence | `schematic` (`flow`) | Status `schematic`; never key |
| Values that span orders of magnitude (minutes and days, small and large firms) | `dot` with `scale: "log"` | Every tenfold step has the same width; the readout compares in ratios. Only when all values share one unit. |
| One number | No chart | Put it in the claim and the text |

**Not in the grammar yet:** maps, scatter plots, histograms and intervals. A log axis does not convert units: values in minutes and in working days need a conversion stated in the paper first. Adding a form means renderer code, tests and a [visual-system.md](visual-system.md) entry. Don't fake one form with another.

## 5. Honest drawing

**Enforced by the build:**
- Bars start at zero.
- A log axis is only for `dot` and `dumbbell` charts, needs positive values, and says "log" in its units line.
- At most two coloured series; a stacked bar has at most three parts.
- A highlight must be a category in the data.
- Every field named in a spec exists in the CSV, and numeric fields hold numbers.
- Every value printed on a chart appears in its data table (`check_edition.py`).

**The author's duty:**
- A line or dot axis that leaves zero (`"zero": false`) says so in its units line, as an index or a range does.
- Panels share a scale when they are compared. Different units mean different panels, each with its own units line.
- One annotation per chart, and only for a fact the claim needs (a rule change, a break in a series).
- The data behind an exhibit may be shown and printed. The rights check comes from the brief ([groundwork-bridge.md](groundwork-bridge.md) §2).
- Rounding happens once, in `decimals`, never in the CSV.

**Never drawn** (the grammar cannot draw them):
- dual axes;
- 3D;
- pies;
- smoothed lines over sparse points;
- a number on every point of a line;
- rainbow legends;
- images of data.

## 6. Key findings

- Mark three to five exhibits `"key": true`. The build stops at six and advises below three.
- They appear in the strip in reading order, each captioned by its claim. Each key exhibit links back to its tile.
- **Key means a finding.** A schematic cannot be key. A `proposed` exhibit can be, when its claim is a result of the paper's own analysis, such as a desk case; its status shows on the tile.
- A key claim over 110 characters crowds its tile; the build says so.

**Or the argument** (added 2026-10-28; Chief chooses between the two on the pilot). When the paper's contribution is a method, a framework or a position, findings are the wrong frame: such a paper has few results, and its main exhibit is often a schematic. Its front matter can carry an `argument` instead, and the strip becomes "The argument", in steps:
- **Three to five steps,** in the author's order, each `step` (its line) and `exhibit` (the exhibit that carries it). The build stops on fewer or more, on an exhibit not in the text, and on one exhibit used twice.
- **Write each step in the paper's own words,** such as the heading the exhibit sits under. The strip then adds no claim of its own: each tile shows the step, the exhibit's claim and its status.
- **A schematic may be a step,** because there it states the method, not a finding.
- **The heading says "argument", not "findings",** and each exhibit links back to its step ("↑ step 2").
- **With an `argument`, the build uses it;** `--strip key` builds the key findings instead, to compare the two.

## 7. Before an exhibit is done

Read the exhibit alone, as a policymaker would:
1. **Does the claim follow from what is drawn?** Read the CSV, not just the chart.
2. **Is the status the source register's status?** Do the notes say which values are which?
3. **Does every number the text quotes** from this exhibit match its data table?
4. **Do the title, units and source line** let it stand without the text?
5. **Would a colour-blind reader, or a black-and-white print,** lose anything? Identity is carried by labels, shape and words.

These checks are the author's. The build proves structure (§5); it cannot prove that a claim is true.
