# 05 · Colour, material and hatch

*Drawing mode ([`references/drawing-mode.md`](drawing-mode.md)), plus reasoning vocabulary. Nothing here is a default or a limit for page imagery: the themes, the single accent family and the hatch apply to drawings only, and the material palettes are vocabulary a brief may draw on, not defaults.*

Sources: Paper › Texture Design System (nine material boards with "Magic Swatches" frames, *Texture and color*), Inspirations (accent hexes sampled from the source PNGs on 2026-10-15), Fundamentals (*Characteristics of pattern*, *Flooring patterns*, *Effects of patterns*). Specimen: S-06, S-07.

## Themes (`data-arch`)

| Token | paper (default) | ink (dark band) | navy (single ink) |
|---|---|---|---|
| `--arch-field` (page) | `#F1F1F1` | `#0A0A0A` | `#F1F1F1` |
| `--arch-sheet` | `#FFFFFF` | `#121212` | `#FFFFFF` |
| `--arch-ink` (cut, poché, titles) | `#111111` | `#EEEEEE` | `#093A72` |
| `--arch-ink-2` / `-3` | `#3B3B3B` / `#707070` | `#BDBDBD` / `#868686` | `#24528A` / `#6C87AD` |
| `--arch-ghost` | `#B9B9B9` | `#474747` | `#B4C2D6` |
| `--arch-shade-a` / `-b` | `#ECECEC` / `#DADADA` | `#1C1C1C` / `#232323` | `#EEF2F7` / `#DFE6EF` |
| `--arch-ground` / `--arch-shadow` | `#F4F4F4` / `#E1E1E1` | `#181818` / `#0D0D0D` | `#F3F6FA` / `#E2E8F1` |

In the ink theme, mass stays the strongest value, so poché turns light. Pure white sheet with a neutral field is right: these are drawings, not stationery. Don't tint the sheet warm.

## Accent families (`data-accent`): one per plate

| Family | Stroke | Fill | Wash | Source |
|---|---|---|---|---|
| `signal` (default) | `#E5481C` | `#F8B898` | `#FDECE0` | Inspirations › *Building with structures* (the lifted program volume) |
| `navy` | `#093A72` | `#BEC9DB` | `#E7ECF3` | Inspirations › *Müller House diagram* (poché and the raumplan tint) |
| `terracotta` | `#A4540F` | `#E1B187` | `#F6E9DC` | Three-Dimension › *Technical drawing types* (the cube faces and angle wedges) |

The accent goes on **one** thing: the variable, the program, the lifted part, the zone. Leaders and keys reuse it at detail weight. arch-lint counts saturated hue families inside the drawings and fails above one.

## Material palettes (the plate declares `data-palette` and gives up the single accent)

Hex values come from the Paper swatch frames, dark to light. The last value of each is the board's sheet white.

| Board | Hex |
|---|---|
| Paper and vinyl | `#7C4532 #5F565C #E0A585 #D1D7E3 #FDF9F5` |
| Wood and cork | `#432418 #66331E #864A2E #C98E6A #E1E8EC #FEFDFD` |
| Glass | `#121316 #94B3B7 #CED7D5 #FEFEFE` |
| Clay and tile | `#161C1F #342B22 #A84527 #C2AD98 #D9DEE1 #F5F2F0` |
| Stone | `#756B50 #9A8856 #ADA07E #D6DBDA #F9F8F6` |
| Metal | `#372217 #765F47 #535F6D #B39D81 #D5DBD5 #FBFBF9` |
| Composite | `#7E7456 #8B8F56 #A49D86 #FD572F #E3E7EA #FCFBFB` |
| Neutral board | `#4B2C1E #845A3E #BBA07B #DEEAE8 #FEFEFE` |
| Dark board | `#17181A #342B24 #685643 #B69775 #FDFDFD` |

- **White, neutral, dark.** "Color value has a direct effect on how a material translates its visual or tactile qualities." On a white palette, texture carries the room; in a dark one, it becomes sheen.
- **Pair contrasts:** rough with smooth, opaque with translucent, matte with reflective.
- **Sample boards** (S-07): samples proportional to their use, overlapped, numbered, with a key list. Draw the mount as the subject: board edge in `profile`, bevel in `detail`, samples in `surface`, a flat offset shadow. Clean edges. "Strands of hot glue… undermine the effectiveness of a presentation."

## Hatch (`hatchDefs(prefix, { s })`, referenced as `url(#prefix-name)`)

`diag` (general section) · `steel` · `earth` · `concrete` · `insulation` (batt loops) · `wood` · `stone` · `glass` · `gwb` · flooring bonds `running`, `stacked`, `basket`, `herringbone`.

- Hatch is texture: surface pen, never louder than the cut. A cut material is outlined with `cut` or `edge`, and the hatch fills it.
- Hatch only where a material is cut or where a finish plan names it. Elsewhere a material is a key, not a pattern.
- Patterns live in user units, so they scale with the drawing; their strokes are not non-scaling. For a cavity-sized pattern, make a local set: `hatchDefs("wd", { s: cavityPx / 1.6 })` (the S-06 wall detail).
- Pattern scale changes perceived size: "a pattern with a small repeat may appear as a solid color from across the room." Check hatch at 4×.
