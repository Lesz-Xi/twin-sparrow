# 08 — TUI plan card: "Folio, wet" implementation plan

**Date:** 2026-10-30 · **Chosen board:** Paper `2041 Design` → Twin-Sparrow Plan UI → **D · Folio, wet** (A's page and margin, C's wet line)
**Audit it answers:** raw markdown in one ink; the plan's shape invisible; five chrome layers (box, crest, header, scrollbar, phase block); the title said twice; a one-cell corner orbit as the only sign of life; fixed-height padding.
**Repo:** `packages/coding-agent` · branch `feat/tui-folio-quiet` (dirty shared tree: stage by path only).

---

## 1. Product decision

- **Real object of design:** the moment a plan arrives and is judged, not a modal box.
- **Product soul:** *a plan arrives as a typeset page whose shape you can see at a glance, written where you're looking, and approvable only once it's whole.*
- **Representation:** a header line (`plan  <title>` … state), a margin index of § sections beside a typeset page, and a footer whose keys arrive with the last line.
- **Cuts:**
  - the box and its rails;
  - the `< >` crest;
  - the `▤ PLAN` header (the plan's own H1 becomes the title, shown once);
  - the scrollbar (the lit margin shows where you are);
  - the footer Phase TODO block (phases are on the page, and the margin has `☰ N phases`);
  - the corner orbit;
  - the blank padding rows.
- **Writing gesture:** the block being written is pale ("wet") and settles to the page's own ink when the next block begins. After 1.5 s with no text the header says `waiting`, not `writing`. No caret, no spinner.
- **Tradeoffs:**
  - Read mode shows typeset markdown, not raw; `e` (edit) still shows the raw text.
  - The margin costs about 26 columns, and is dropped on narrow terminals.
  - The wet tone is derived from the theme's ink and dim (no new token), so it exists only in truecolor.
- **Acceptance (behavioural):** a stranger watching a plan stream can say which section is being written and whether the model is writing or paused, and cannot approve before the end.

## 2. Truth rules

| Element | Source | When absent |
|---|---|---|
| Title | the plan's first line when it is an H1 (`# Plan: X` → `X`) | `plan` alone |
| § entries | headings at the plan's shallowest section level (below the title) | no margin entries; the page still reads |
| `☰ N phases` | `parsePlanPhaseLedger` (a real Phase TODO ledger) | no phases entry |
| Lit entry | writing: the section the pen is in; whole: the sections in view | nothing lit |
| `writing` / `waiting` | the time since the last streamed text (1.5 s) | n/a |
| Wet tone | `dim + 0.35 × (dim − text)` from the active theme, truecolor only, and only if it stays distinct from secondary | A's caret `▍` on the line being written |
| Keys | the existing a/e/s/c/q bindings | while writing, the footer says approval opens when the page is whole |

## 3. Phases

| # | Surface | Verification |
|---|---|---|
| **P1** | Layout: no box; header with title and state; margin index; typeset page (headings ink and bold, prose secondary, `–` lists, `[ ]` boxes, H1 hidden on the page); footer keys only when whole; edit and comment modes on the new geometry (click hit-box, pan); legacy status glyphs dropped | `plan-aperture-wrap.test.ts` kept (wrap, follow-tail, width); new `plan-aperture-folio.test.ts`: no box glyphs, title once, §-index and lit entry, counts, keys gated, narrow drops the margin, edit and comment still work, every line ≤ width at 60/80/120/190 |
| **P2** | Wet ink: tail block wet; settles over 320 ms in 80 ms steps (ease-out); `waiting` after 1.5 s; caret fallback in 256-colour or low contrast; one timer that renders only while something changes | the same test file with an injected clock: wet RGB on the tail, settled RGB after 320 ms, `waiting §n` after 1.5 s, caret in 256-colour |
| **P3** | Live check in the TUI with Chief; revisions recorded here | Chief runs a `/plan` turn |

### Open

- There is no reduced-motion setting in the app yet. When one exists, the settle should be instant under it.

## 4. Progress

| Phase | State | Evidence |
|---|---|---|
| P1 | done | `plan-aperture.ts` rewritten around the page (edit and comment input unchanged); `plan-aperture-folio.test.ts` (15 layout tests); the two old footer tests in `plan-aperture-wrap.test.ts` replaced (they asserted the removed phase block) |
| P2 | done | wet ink, four-step drying, `waiting` after 1.5 s, caret fallback, one self-stopping timer; 6 clocked tests. The wet tone is derived from the theme (light `#938d83`), so there is no new token. `tsgo` clean; full coding-agent suite 1234 passed, 2 failed (the known `research-skills-candidates` create-paper version and `grinding-image` gutter, both unrelated); dist rebuilt |
| P3 | in progress | Chief's live `/plan` turn ("Critical Thinking in the Age of AI", 8 sections) |
| R1 | done | Chief: "click Phase 1, Phase 2… it's not ideal to use the up and down arrow", and "can I scroll down too?". Margin entries are now targets: a click brings the section's heading to the top (the last section stops where the page ends); hovering paints the entry in ink; `1`–`9` open §1–§9 and the footer names them (`1–8 section`). The wheel already routes to the card through the TUI (`scrollBy`, mouse reporting on in 2041); a real-TUI test now proves both the wheel and the click. 5 new tests; full suite 1239 passed, 2 failed (the same known pair); dist rebuilt |
| R3 | done | Chief: "I can't still scroll down and click those Phases". **Cause (fact, from 2041's own state via AppleScript):** the TUI's session (`/dev/ttys040`) had `mouseReportingMode=-1`, i.e. reporting off, with `showingAlternateScreen=1`. Only `tws` sets `PI_TUI_ALT_SCREEN=1`, so the TUI had launched with the Aurelian flags and enabled reporting; something outside the TUI switched it off later. 2041 only exempts its own rail-launched agent tabs from iTerm's shell heuristics (stuck-mouse detector, host-change reset); a tab where `tws` is typed is a shell tab (inference: one of those fired). With reporting off, no wheel or click reaches the TUI; arrow keys still work, and the unit tests passed because they inject events. The plan card's quick frames never trigger the TUI's slow-paint re-assert. **Proof:** re-sending `?1000h ?1006h` to the tty turned 2041's mode back to `0`. **Fix:** the card asks for mouse reports when it opens and on any input (at most once a second), through `TUI.reassertMouseReporting()`. 1 new test; full suite 1251 passed, 3 failed (the known pair plus `mcp-lifecycle`, which passes alone twice); dist rebuilt. **Known limit:** the hover ink needs motion reports, which the TUI enables only for the scroll ruler, so hover doesn't show in 2041; clicks and the wheel don't need it |
| R4 | done | Chief (work-backward): "when the plan fully finished, the scroll and click won't work. It only works when I use first the up and down arrow." **Underweighted fact:** a key press cures it, and R3 made input re-ask for mouse reports, so reporting is on at open and off by the time the plan is whole; the card asked once, before the moment that breaks it. **Bad frame:** find and stop whatever switches it off (2041 shell-tab heuristics, a reset in some process's output, the MCP child 2041 reported as the foreground job: too many actors, none under the TUI's control). **Representation:** mouse reporting is shared terminal state, and the card must keep it on while it is open, not ask once. **Fix:** forced re-ask when the plan becomes whole, a one-second keepalive while the card is open (cleared on close; asks are throttled to one a second), plus R3's open and input asks. 1 new test (fake timers: asks at finish, keepalive, stops on dispose); full suite 1250 passed, 2 failed (the known pair); both packages rebuilt. **Not yet known:** which actor switches it off; a 2041 mode poller during one plan turn would name it if it matters |
| R5 | done | **Root cause found, by measurement.** A poller logged 2041's `mouseReportingMode` for the TUI's session every 0.5 s through one plan turn: `3` (motion on, scroll ruler showing) → `-1` at 13:59:42, `3` at 13:59:44, `-1` at 13:59:50, off for 37 s through the end of the plan, then `0` at 14:00:27 on Chief's key press. The MCP children and the foreground job never changed at the flips. 2041, like iTerm2, keeps one mouse mode, and resetting any of 1000/1002/1003 sets it to none (`VT100Terminal.m`). The TUI dropped motion with a bare `ESC[?1003l` when the ruler hid (the exclusive plan card hides it), so 2041 lost wheel and click reporting entirely; xterm would have kept 1000. **Fix at the source** (`packages/tui/src/terminal.ts` `setMouseMotionReporting(false)`): write `?1003l?1000h?1006h`. This fixes the transcript's wheel after the ruler hides too. The card's one-second keepalive from R4 is removed (it hedged against an actor that turned out to be the TUI); the event-driven asks (open, plan whole, input) stay. Test in `terminal-mouse-pointer.test.ts` (fails on the old bare write). Full suite 1251 passed, 2 failed (the known pair); both packages rebuilt |
| R2 | done | Chief: "Yes, do that too thoroughly", about the three items seen in his live plan. **(1) The margin says a number once:** a heading's own number (`Phase 1:`, `Step 2 —`, `3.`, `4)`) is dropped from its § entry when it equals the § number, and kept when it differs (`§2  Phase 1: Setup` after a `Context` section). Only the ledger heading itself (`Phase TODO Ledger` / `Phases`) is the ☰ entry; before this, any "Phase…" heading was swallowed when a ledger existed. The margin widens to 30 columns, and the page keeps a ~70-column measure. **(2) Space separates:** blank lines, `---` rules and fences become one breath, never a run, never at the top or bottom; every heading gets a breath above it, so a jump lands on the heading; code keeps its own blank lines. **(3) Inline markdown is typeset:** `**bold**`, `*italic*`/`_italic_`, `***both***` and `~~struck~~` render as terminal styles without their marks; code spans and `\*` escapes stay literal; links and images show their text; globs, `2 * 3` and snake_case are untouched; a style that crosses a wrap is reopened on the next row and closed at each row's end. The typeset body is cached per body, shared by the page and the margin. 9 new tests (41 in the two plan files); `tsgo` clean; full suite 1248 passed, 2 failed (the same known pair); dist rebuilt |
