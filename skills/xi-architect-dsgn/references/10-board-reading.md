# 10 · Reading the active board

The active board ([`boards/README.md`](../boards/README.md)) supplies the architecture: spatial
organisation, form, camera habits, scale, material and light. It is inspiration, not measured building
information, approved artwork or permission to reuse its images.

## 1 · Access

- Use Paper MCP, read-only: list the page's nodes, then open each image's fill (`get_fill_image`) one at
  a time. Check for comments (`list_comment_threads`) in case Chief annotated the board.
- Record the resolution the tool returned. Do not assume it is the original size.
- Nothing is written back to Paper, and Paper's image generation is not used unless Chief asks.
- **If Paper is unreachable,** say so and ask Chief for the smallest export: the image files, or a PDF
  of the page. Never infer the board's contents from its link, its title, its layer names or an overview
  capture. The register ([`boards/2026-10-16-architectural-design.md`](../boards/2026-10-16-architectural-design.md))
  is an index for citing images; it does not replace reading them.

## 2 · Which images a brief reads

- The board as a whole is Chief's selection. For a brief, propose the subset that fits its purpose and
  slot, with a one-line reason for each image and for each obvious candidate left out.
- The subset is marked *proposed* until Chief confirms it; once confirmed, it becomes the brief's selection.
- Read every image in the subset at full size for this brief, even if the register already describes it.

## 3 · The per-image record: four axes, kept separate

| Axis | Record what is visible |
|---|---|
| Spatial organisation | Volumes, thresholds, enclosure, through-views, structure and rhythm, ground and water planes, how inside meets outside. A single facade does not reveal a plan: write "not inferable" rather than guessing |
| Camera and composition | Height, distance, level or tilt, frontal or oblique, framing, balance, depth layers, focal point, negative space, the frame's aspect |
| Scale | What sets size: people, furniture, doors, steps, trees; building, room or detail scale |
| Material and light | Surfaces as they appear, colour and value, contrast, light source, direction and time, weather, built-in lighting |

Keep **observed** and **interpretation** in separate lines. Material names read from images of about
1.3k px are visual readings, not identifications; say so once per record.

## 4 · Evidence classes

Every brief carries these four columns ([`SKILL.md`](../SKILL.md) §2, step 4):

| Class | Is | Example |
|---|---|---|
| Observed | Seen in a named board image or measured on the page, with its source | "Thin flat roof slab, deep overhang: B-16 Modern glass house" |
| Chief's stated preference | Chief's words, quoted and dated | "spacious, wide and cinematic, with a contemporary architectural feeling" (Chief, 2026-10-16) |
| Interpretation | A reading or judgement that connects evidence to the brief | "Horizontal bands suit a wide slot whose first view ends at about 51–67% of the image height" |
| Invented | Anything made up for the brief: site, dimensions, sun position, project details | "Late-afternoon sun from camera-left (invented)" |

Invented items are never presented as facts, measurements or promises.

## 5 · Counting across the board

Counting how often something appears is an observation and may be recorded. **Frequency is not a
justification.** A recurring element (a pool, timber, a colour) is used when the brief's purpose,
selected images or layout support it, and it may recur across briefs on that basis. A rare element is
equally usable when its basis is there.

## 6 · Forms that also appeared in superseded sources

[`boards/source-status.md`](../boards/source-status.md) excludes sources, not forms. A form that also
appeared in a superseded screenshot (a repeated portal, a vault, a column rhythm) is used when an active
board image or Chief's direction for the brief supports it, and the brief cites that basis. It is never
justified by the superseded source itself, and never avoided merely because it appeared there.
