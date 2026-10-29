# 07 — TUI threshold: "Folio, quiet" implementation plan

**Date:** 2026-10-30 · **Chosen board:** Paper `2041 Design` → TUI → **09 · Folio, quiet**
**Supersedes:** the "open questions" in `06-tui-threshold-redesign-handoff.md` §6 (Chief chose).
**Repo:** `packages/coding-agent` + `packages/tui` · branch `feat/compact-transcript-navigation` (dirty tree: stage by path only; never `git add -A`).

---

## 1. Product decision (think-different)

- **Inherited representation:** a welcome splash. A brand banner, a tips list (GET STARTED) and a session tree (SESSION: cwd, model, `user@host`).
- **Real object of design:** the *threshold*, meaning the moment of re-entry.
- **Product soul:** *the opening screen shows who you are with, the thought you carry in, and where you left off; then it gives way to the prompt.*
- **Representation:**
  - a running head: pixel sparrow, version and cwd;
  - a greeting and one quote with its author;
  - the recent arcs (real sessions, with real ages);
  - a full-width prompt band, with a one-line footer under it.
- **Cuts:**
  - GET STARTED tips;
  - the SESSION tree;
  - `user@host`;
  - the gauge row (board 07 → 09);
  - the branch in the running head;
  - the model in two places at rest;
  - "ready" and "auto" in the footer at rest.
- **Preserved:** every operational signal still appears when it is *not* at rest. Working, compacting, review, error, stale context, and any autonomy posture other than the default stay visible.
- **Tradeoffs:**
  - A first-time user loses the tips, so `/hotkeys` and the slash list carry onboarding.
  - The sparrow costs 5 rows.
  - The recent-arcs list depends on the session store (it is hidden when the store is empty).
- **Acceptance (behavioural):**
  - On a fresh start in a project with past sessions, a stranger can say who greets them, what the quote is, which arc they were last in and how long ago, without reading any help.
  - In a project with no sessions, nothing fake appears.

## 2. Truth rules (code-quality: correctness first)

| Element | Source | When absent |
|---|---|---|
| Sparrow | `~/ts-art/pixel_sparrow.png` decoded once into a 14×10 grid; drawn with half-blocks (`▀▄█`) in theme colours | n/a, text only (no Kitty/iTerm payloads, so it is safe in Aurelian embedded mode) |
| Version | `VERSION` (`src/config.ts`) | n/a |
| cwd | `sessionManager.getCwd()` with `~` compaction | n/a |
| Greeting | local hour: morning (5–11), afternoon (12–17), evening (otherwise) + "Chief" (the companion's established address) | n/a |
| Quote | `threshold-quotes.ts`: `{ text, author }[]`, picked by local day so it is stable within a day | the list is never empty (a test enforces this) |
| Recent arcs | `SessionManager.list(cwd, sessionDir)` (already warmed at startup), excluding the current session; top 3; `name ?? firstMessage`; age from `modified` | section hidden; no placeholder rows |

## 3. Phases (each one ships alone: lint + targeted vitest before the next)

| # | Surface | Files | Verification |
|---|---|---|---|
| **P1** | Start screen | `interactive-mode.ts` (`StartupBannerComponent`, `renderMinimalStartupBanner`), new `components/threshold-sparrow.ts`, new `components/threshold-quotes.ts` | `startup-banner.test.ts` rewritten: greeting, quote + author, version, cwd, arcs shown/hidden, no `GET STARTED` / `SESSION` / `user@host`, no image escapes, every line ≤ width at 40/80/160 |
| **P2** | Footer line | `components/footer.ts` | `footer-presentation.test.ts`: at rest the line is `model · level · N% ctx` + `~ autonomy`; exceptional state words and non-default posture still show; width-safe at 24/48/90 |
| **P3** | Prompt band | `composer-card.ts`, `custom-editor.ts` | composer tests (`composer-*.test.ts`, `resumed-composer-layout.test.ts`) |
| **P4** | Slash list row grammar | `tui/src/components/select-list.ts` (opt-in theme hooks only; other pickers unchanged), `tui/src/components/editor.ts` | `tui-slash-command-cursor.test.ts` + new select-list grammar test; `requiresStructuralRender = false` kept |
| **P5** | Settings "calibration" | `tui/src/components/settings-list.ts`, `components/settings-selector.ts` (sections + glyph values) | new settings grouping test |
| **P6** | Threshold interaction | resume an arc from the start screen (`↵` on an empty prompt / arrow selection), `?` for keys | needs Chief's sign-off on keystroke semantics before building |

### Known deviations from the board, held for truth

- **Footer hint:** it shows `/hotkeys`, not `? keys`, until P6 adds a real `?` binding.
- **Arcs:** no `▸` selection or `↵` key cap until P6 makes them actionable. The rows are a list, not a menu.
- **Slash key caps (P4):** only where a real keybinding exists.

## 4. Progress

| Phase | State | Evidence |
|---|---|---|
| P1 Start screen | **done, uncommitted** | `startup-banner.test.ts` 11/11, `terminal-line-diagnostic.test.ts` 9/9; `tsgo --noEmit` clean; biome diagnostics in `interactive-mode.ts` identical to the pre-edit baseline |
| P2 Footer line | **done, uncommitted** | `footer-presentation`, `quiet-prompt`, `resumed-composer-layout`, `context-aperture`: 79/79 across the six touched suites |
| Full `coding-agent` suite | 1176 passed, 2 failed | both failures are outside this change: `research-skills-candidates` (expects create-paper 2.1.0; the skill is 3.x) and `grinding-image` (activity-image module, not touched) |
| P3 Prompt band | **done, uncommitted** | `quiet-prompt` 30/30, `resumed-composer-layout` 2/2 (xterm emulation at 168/80/32 columns: band surface from column 0, footer untinted, one left edge for the aperture, the prompt and the footer), `context-aperture` 20/20 (mouse routing through the band inset), `composer-legibility` 17/17; full suite 1175 passed, 3 failed: the two above plus `mcp-lifecycle`, which passes 3/3 alone and does not touch the composer |
| P4 Slash list | **done, uncommitted** | new `slash-ledger.test.ts` 7/7 (it failed against the old list): title row with count and position, one column per field, right-aligned hints, selected row on the selection band edge to edge, width-safe at 1–80, non-ledger pickers byte-for-byte as before, hint passes through autocomplete, band surface restored after the selected row; full suite 1182 passed, 3 failed (the out-of-scope two plus a `grinding-image` raster case that passes alone) |
| Build | tui + coding-agent `dist/` rebuilt after P4 | `COMMANDS` in `tui/dist/components/editor.js`; `SLASH_COMMAND_KEYBINDINGS` in `coding-agent/dist/.../interactive-mode.js` |
| Revision R1 (live feedback) | **done, uncommitted** | Chief saw the live build: the band was too tall and the mark too big. The band is now one quiet row, the prompt, one quiet row (Codex). The head is a 3-row mark top-left with name and version, model with effort, and cwd beside it (Claude Code). Full suite 1185 passed, 2 failed (the out-of-scope pair); tui and coding-agent `dist/` rebuilt |
| P5 Settings calibration | **done, uncommitted** | new `settings-calibration.test.ts` 5/5: title row with real keys, section grouping in section order, switch/level/choice values, selected row edge to edge, width-safe at 1–120, cycling still reports through the same callbacks, non-calibration lists unchanged, every built setting in exactly one section; full suite 1190 passed, 2 failed (the out-of-scope pair); tui + coding-agent `dist/` rebuilt |
| P6 Threshold interaction | **done, uncommitted** | Chief approved both keys. New `start-screen-keys.test.ts` 5/5 (selected thread band, marker and ↵; arrows wrap; Enter resumes the chosen session path; nothing selectable without paths; ? opens the key list; arrows and Enter untouched once the start screen is gone). Footer hint is now `? keys`, with the yield order under test. Full suite 1196 passed, 2 failed (the out-of-scope pair); tui + coding-agent `dist/` rebuilt |

**P1 notes**
- The arc list comes from one startup read shared with the history-picker warm-up. Later start screens (after `/new`) read the store fresh.
- Arcs exclude the current session and empty sessions.
- The title is the session name, falling back to its first message.

**P3 notes**
- The centred rounded card is gone at every width. The band runs edge to edge in `editorSurfaceBg`:
  - a quiet edge row carrying the real context shortcut hint, right-aligned;
  - the aperture rows;
  - the prompt rows;
  - a quiet row below.
- The footer sits under the band on the terminal background, at the same inset (2 columns, or 1 under 40).
- The card helpers (`cardGeometry`, `cardTopBorder`, `cardRail`, `cardBottomBorder`) are replaced by `bandInset`, `bandRow` and `bandEdgeRow`. They were internal; the package's public index never exported them.
- `scripts/diagnose-terminal-lines.ts` samples the band now.

**P4 notes**
- `SelectList` gains an opt-in `ledger` layout. Only the slash menu (`SLASH_COMMAND_SELECT_LIST_LAYOUT`) turns it on; every other picker renders unchanged.
- New optional fields:
  - `SelectItem.hint` (and the same on `AutocompleteItem` and `SlashCommand`);
  - four theme hooks: `selectedRow`, `selectedPrimary`, `primary`, `hint`.
- Hints come only from real bindings, through `SLASH_COMMAND_KEYBINDINGS`: model → ctrl+l, and new, resume and tree when bound.
- `bandRow` re-asserts the band surface after any inner background reset.
- **Test note:** coding-agent tests resolve `@twin-sparrow/tui` through `tui/dist`, so tui changes need `npm --workspace @twin-sparrow/tui run build` before those tests see them.

**R1 notes**
- **Height came from three stacked sources:**
  - the band's own edge row (with the f6 hint);
  - the aperture's always-on `+ Add reference … Send` row;
  - `inputBarMinHeight: 3`.
- **Now:**
  - the band owns exactly one quiet row above and below, with `inputBarMinHeight: 1`;
  - the aperture renders only while it isn't `idle` (open, sources attached, or a notice), matching the handoff's cut;
  - the f6 hint moved to the footer;
  - footer hints yield one at a time: `/hotkeys`, then reference, then autonomy.
- **Mark:**
  - an 11×6-pixel sparrow (3 rows), left-aligned at the band inset rather than centred;
  - beside it: bold `Twin-Sparrow` + dim version, then `model.name with <level> effort`, then cwd;
  - no rule;
  - on terminals too narrow for it, the mark drops and the lines stay.
- **Model shown twice at rest:** the start-screen identity line and the footer. The footer persists through the session; the start screen goes once you send.

**P5 notes**
- `SettingsList` gains an opt-in `calibration` mode. The settings selector is its only user in the repo; the tui export stays backward compatible.
- New optional `SettingItem.section` and `SettingItem.display`, typed as a discriminated union of switch, level (with scale) and choice.
- Four theme hooks: `selectedRow`, `selectedLabel`, `section`, `title`.
- `SETTINGS_SECTIONS` places the 19 settings under COMPANION, INPUT, CONTEXT, INTERFACE and IMAGES.
- The selector's two border lines are gone; a blank row sets the sheet apart.
- The title row names only keys that exist: "type to search · ↵ change · esc". The board's "d reset" has no binding, so it is not shown.
- Level bars count steps truthfully (scale length − 1). Autocomplete (10/15/20) therefore has 2 bars, not the board's 3.

**P6 notes**
- **Where the keys live:** `onEmptyEditorKey` → `tryStartScreenKey`, which runs before the plan-aperture key.
- **`?`:** matched through `parseKey` (`?` or `shift+/`); opens `/hotkeys` from any empty prompt.
- **Arrows and Enter:** only while the start screen is mounted and its threads carry a session path. Enter calls the same `handleResumeSession` as `/resume`.
- **Tradeoff:** after `/new` mid-process, ↑ on the empty start screen picks a thread rather than recalling history (a fresh launch has no history yet). Typing anything returns the arrows to the editor.
- `/hotkeys` lists both new keys.

**Fix F1 (2026-10-30): resumed /wake-up session "would not scroll up"**
- **Cause, from the session file:** the session opens on a hidden `custom_message` (`wake-up`, `display: false`), then assistant turns whose thinking is hidden, then tool rows, then the abort. Replay rendered only the tool rows, so the whole transcript fit on one screen; scrolling worked, there was simply nothing above. The live "Restoring wake-up context" marker is never replayed.
- **Fix:**
  - `renderSessionContext` (replay only) draws a one-line "◫ Woke up · /wake-up · roots + continuity" for the hidden opening;
  - `SessionInfo.openingCustomType` names prompt-less sessions, so the start screen lists `/wake-up` instead of "(no messages)".
- **Tests:** `wake-up-replay.test.ts` 2/2 (both fail on the old code).

**Feature R2 (2026-10-30): thread lifecycle, five threads, recall on →**
- **Decision (think-different):**
  - The real object is the re-entry decision.
  - Threads belong to the threshold: shown before you commit, dismissed at the first `agent_start` (prompt or `/wake-up`). `/clear` reopens a fresh threshold with a re-read list.
  - → opens a recall card built only from the thread's record.
  - **Cut:** model-written summaries (token cost and latency at decision time; they could invent an objective).
- **Recall** (`arc-recall.ts`, pure `buildArcRecall` + async `readArcRecall`):
  - goal: a compaction's `## Goal`, else the first prompt of four or more words, else the first prompt, else `/command`;
  - last: latest ask → first line of the latest reply;
  - files: last three files changed by edit/write;
  - the number of prompts.
- **Keys:**
  - → opens the recall and ← closes it;
  - with it open, ↑/↓ carry it to the next thread;
  - the selected row shows `→  ↵`, or `←  ↵` while open;
  - `/hotkeys` documents all of them.
- **Tests:** `arc-recall.test.ts` 8/8; full suite 1208 passed, 2 failed (the out-of-scope pair).

**P2 note:** at narrow widths the model yields before the context percentage, so pressure colour always survives.

## 5. Rollback

- Pre-edit copies of every touched dirty file go in the session scratchpad (`plan-backup/`).
- Each phase is a separate, reviewable diff.
- Nothing is committed without Chief's request.
