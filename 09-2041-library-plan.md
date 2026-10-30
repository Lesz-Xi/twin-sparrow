# 09 — 2041 Library: find an arc, remember it, resume it, let it go

**Date:** 2026-10-30 · **Status:** plan, awaiting Chief's approval. No code yet.
**Repos:**
- `~/Developer/Twin-Sparrow` (`packages/coding-agent`) owns the arcs and their record;
- `~/Developer/Aurelian_v2` (2041) owns the surface and the tabs.

**Concept boards:** Paper `2041 Design › Tab Stye Design` → *Library · arcs* and *Library · Tidy*. They are a **sketch, not a spec**. Chief: "Don't ideally copy the style from Paper, some of it are slop." §3 says what is kept and what is cut.

---

## 1. Decision

- **Today (fact):**
  - The sidebar's search icon posts `openSearch`. That reaches `PseudoTerminal workspaceRailViewDidRequestSearch:` and then iTerm2's Open Quickly (`PseudoTerminal.m:10762`).
  - Open Quickly lists live processes (pid, shell, directory, a screen preview).
  - What Chief wants back is a past *conversation with the Twin*, an arc. Arcs live in `/resume` inside the TUI. `/resume` opens on "Current Folder" (often empty) and names arcs by their first words ("Hey", "/wake-up").
- **Product soul:** *every conversation with the Twin, findable by what it was about, resumable in one move, and safe to let go of.*
- **Representation:** a Library of arcs. It is a place that takes over the main column, not a launcher floating over the terminal.
  - Each arc carries its own recall: goal, where it left off, files changed, and Chief's note.
  - Resume is the one primary action.
- **Store (measured 2026-10-30):**
  - 1,705 sessions, 7.42 GB;
  - 556 under 8 KB (1.68 MB in total);
  - 58 over 20 MB that have been idle for 30+ days (3.45 GB);
  - 31 sessions from the last 7 days.
- **Ownership:**
  - Twin-Sparrow writes and maintains a **library index** and is the only code that changes sessions (through `twin-sparrow library …`).
  - 2041 reads the index, draws the Library and launches tabs. It never parses session files.

## 2. Taste rules for this surface

Each rule has a source. Each one changes something concrete.

| Rule | Source | What it does here |
|---|---|---|
| **Space separates; lines don't.** | TUI threshold loop (`Creative Loop Notebook/Loops/twin-sparrow-tui-threshold-folio-quiet-loop.md`) | No rules between rows, no boxed fields, no chips, no cards. Groups are separated by space. |
| **Ink first; one signal colour.** | same loop; 2041 sidebar tokens | Monochrome `--sb-*` ink. The only colour is the sidebar's existing live mark, on arcs open in a tab. No new accent. |
| **A label must add something.** | same loop | No caps eyebrows over obvious content. No sentences explaining a field. A count is shown only where it decides something. |
| **Show only what is true.** | same loop; `Principles.md` "The record is product when trust is product" | Recall is extracted and never generated, and its source stays visible as one quiet word. Key hints are real bindings. A missing index is never shown as an empty library. |
| **Minimalism must preserve consequence.** | `Principles.md` 2026-06-04 | Removing an arc can always be undone, and nothing is ever unlinked. Hit areas stay ≥ the sidebar's `--sb-hit-w`×`--sb-hit-h`. Rest-state text stays ≥ `--sb-ink-secondary`. |
| **Subtraction preserves the truthful route.** | `Principles.md` 2026-10-01 | Cut attention demands (filters, banners, counts), never provenance or the way back. |
| **What covers, replaces.** | 2041 `docs/plans/2026-10-29-minimal-direction.md`; `iTermRootTerminalView.m:12216` | The Library lives in the sidecar's child window, expanded, replacing the terminal column (alpha 0). It never floats over the Metal terminal. |
| **The threshold gives way.** | TUI threshold loop | Esc returns exactly where Chief was: same tab, focus, sidecar mode and width. |

## 3. From the Paper concept: kept and cut

**Kept:**
- the list-and-reading-pane split;
- recall in every row;
- goal, where it left off, files and note in the reading pane;
- Resume as the single primary action;
- the two kinds of weight in Tidy (nothing to come back to; heavy and idle).

**Cut:**

| Paper had | Why it goes | Instead |
|---|---|---|
| Filter chips (All · project · Named · Open now) | chrome that restates navigation 2041 already has | **Scope comes from the sidebar.** While the Library is open, clicking a project in the sidebar scopes the list; click again or Esc to clear. "Open now" is the live mark. |
| Grey-filled search field, note field and file chips | boxes doing the job of space | The search is the page's first line of type. The note is inline text. Files are plain mono lines. |
| Header "Tidy" pill with counts | a permanent attention demand | One quiet line at the end of the list, shown only when there is something to tidy. |
| Project · size on every row | per-row noise that rarely decides anything | Rows show title, recall and age. Project and size appear in the reading pane, and size in Tidy. |
| Caps eyebrows ("TODAY", "WHERE IT LEFT OFF") and helper sentences ("only you write this", "from your first prompt") | labels that add little | Day groups in plain secondary words. Provenance is one quiet word after the section ("Goal · first prompt"). |
| 26 px semibold title | louder than the sidebar's own scale | A 20/26 title at the sidebar's `--sb-strong-weight` (500). |
| A new "Library ⌘L" nav item | a destination before it has earned one | The search icon is the entry Chief asked for, plus a menu item (§5.3). |
| Checkboxes in Tidy | form controls for a selection | A selection band and a count, the same grammar as the list. |
| "Earlier · 1,598 more" | announces scale instead of showing it | A virtualized list that simply scrolls. |
| Orange "open · 3m" | a new accent | The sidebar's existing live mark. |
| "Move to Trash" | macOS Trash can't be reliably undone from code | **Remove**, with a real undo (§4.3). |

## 4. Twin-Sparrow: the library (owner of truth)

### 4.1 The index

- **Module:** `packages/coding-agent/src/core/session-library.ts`.
  - `buildArcRecall` moves from `modes/interactive/components/arc-recall.ts` to `core/`, so the start screen and the Library share one rule.
- **File:** `~/.twin-sparrow/agent/session-library.json`, `{ version: 1, generatedAt, entries }`.
  - Written atomically (temp file + rename) under an exclusive lockfile, because several TUIs write to it. A writer retries for up to 2 s, then defers to the next turn. It never blocks a turn.
- **Entry, version 1:**

```ts
type ArcKind = "arc" | "greeting" | "command-only" | "empty";
interface LibraryEntry {
  id: string; path: string; cwd: string; project: string;
  name?: string;                // session_info, latest
  created: string; modified: string; sizeBytes: number; mtimeMs: number;
  prompts: number; kind: ArcKind;
  recall: {
    goal?: string;
    goalSource?: "compaction" | "first-prompt" | "opening-command";
    lastAsk?: string; lastReply?: string; files: string[];   // successful edits/writes only
  };
  note?: string;                // Chief's, from a `library-note` custom entry
  searchText: string;           // first lines of every user prompt, capped at 4 KB
  removedAt?: string;           // set while it sits in the holding folder
}
```

- **Building it:**
  - Each session is read as a **stream** (line by line), with constant memory. The largest file is 413 MB.
  - A refresh re-reads only files whose `(sizeBytes, mtimeMs)` changed, and drops entries whose file is gone.
- **Kind is decided by content, not size.** An arc that changed files is always `arc`, then:
  - `empty`: no user prompt.
  - `command-only`: opened by a custom message, with no prompt after it.
  - `greeting`: at most 2 prompts, each 3 words or fewer, matching a small greeting list ("hey", "hi", "hey chief", …).
  - `arc`: everything else.
  - The 556 "tiny" count was a **size proxy**. The real Tidy numbers come from `kind`.

### 4.2 The CLI

`twin-sparrow library <verb>` prints JSON with `--json`, and reports progress on stderr. It is non-interactive.

| Verb | Contract |
|---|---|
| `index [--full]` | Refreshes the index (incremental by default). |
| `list [--query q] [--project p] [--kind k]` | For tests and debugging; 2041 reads the file directly. |
| `rename <id> <name>` | Appends `session_info` (the existing `appendSessionInfo`). |
| `note <id> <text>` | Appends a `custom` entry, `customType: "library-note"`. The note lives in the session itself and survives any index rebuild. |
| `remove <id…>` | Moves files into the holding folder. **Refuses a live session.** Never unlinks. |
| `restore <id…>` | Moves them back. |
| `purge [--older-than 30d]` | Moves expired held files to the macOS Trash with `/usr/bin/trash`. If that fails, the file is kept and the failure reported. Never unlinks. |

- **Why a live session is refused:** each running TUI writes `<session>.live` containing its pid. A pid that is still alive means the session is live.

### 4.3 Remove, honestly

- **Holding folder:** `~/.twin-sparrow/agent/sessions-removed/`, on the same volume, so a move is an instant rename and undo is a rename back.
- **The UI words:**
  - "Removed · Undo";
  - in Tidy's footnote: "Kept 30 days, then moved to the Trash."
  - The UI never says "Trash" for something that hasn't gone there.
- **`/resume`'s own delete** keeps its existing behaviour (trash, else unlink). Moving `/resume` onto this contract is §7 P3's call, raised with Chief before changing it.

### 4.4 TUI wiring

- **Index:**
  - At turn end (`agent_end`), the TUI updates its own entry off the render path, debounced.
  - It refreshes again on session switch and on `/new`.
- **Announcing the session:** in a 2041 host, the TUI sets `OSC 1337 SetUserVar=twinSparrowSession=<base64 path>` on start and on session switch, and clears it on exit. 2041 already handles `SetUserVar` (`VT100Terminal.m:4326`).
- **Readers:** the start screen's threads and `/resume` read the index (fast path), and fall back to the current scan when the index is missing.

## 5. 2041: the Library surface (owner of presentation)

### 5.1 Host

- **Entry point:** `workspaceRailViewDidRequestSearch:` opens the Library. Open Quickly stays on ⌘⇧O; verify the binding is untouched.
- **Where it lives:** in the **sidecar's child window**, as a new content mode `library`.
  - Always expanded, so the existing rule replaces the terminal column (alpha 0, focus kept).
  - The sidecar's mode chrome is hidden while the Library is shown.
  - Esc restores the previous sidecar mode, width, expansion and first responder.
- **Web view:** `sources/Browser/Library/library.{html,ts,css}`, compiled with tsc like `sidebar.ts`.
  - **One token authority:** the sidebar's `:root`/`[data-theme]` blocks move to `sources/Browser/Shared/tokens.css`, imported by both. This is a refactor with no visual change; screenshot the sidebar in all four themes before and after.
- **Data:**
  - Native code reads the index **off the main thread** (a 2041 rule since PR #14).
  - It posts entries to the web view once, then patches them through a `DispatchSource` watch on the index file.
- **Open tabs:** native code collects `user.twinSparrowSession` from its `PTYSession`s and posts the set of live paths, updated when that variable changes.
- **Actions** (native, off the main thread, with timeouts):

| Action | What happens |
|---|---|
| Resume | Live → select that tab. Not live → `workspaceRailLaunchInDirectory:cwd command:"tws --session <quoted path>"`, an agent tab, so mouse reporting and the env contract come for free. |
| Rename / note / remove / restore | Spawn the CLI and show its result inline. The index watch updates the list. |
| Missing CLI | The path comes from user default `NoSyncAurelianTwinSparrowCLI`, else `command -v twin-sparrow` in a login shell, resolved once. If it's missing, the Library says so and shows the path it tried. |

### 5.2 Layout

- **The whole space right of the rail is two panes on one ground, with no divider:**
  - The **list** is `clamp(360px, 32%, 440px)` wide.
  - The **reading pane** is `1fr` and its text never runs wider than 640 px.
  - A 48 px gutter separates them.
- **The list:**
  - **Line one:** the search input, 15/20, no box, placeholder "Search arcs". On the right, the count (`--sb-ink-muted`, tabular numerals).
  - **Rows**, 52 px, two lines:
    - title 13/18 `--sb-ink` (`500` when selected);
    - recall 12/16 `--sb-ink-secondary`, one line with an ellipsis;
    - age on the right, 12, tabular;
    - a 14 px left slot for the live mark.
  - **Selection** is the `--sb-selected` band with an 8 px radius, the sidebar's own row grammar. Hover is `--sb-hover`.
  - **Day groups:** "Today", "Earlier this week", "October", … in 12/16 `--sb-ink-muted`, with 16 px of space above each.
  - **Quiet kinds** (`greeting`, `command-only`, `empty`) are set in `--sb-ink-muted`. Their recall line reads "No prompt" or "Greeting only".
  - **After the last group,** only when there are candidates: "556 arcs hold nothing · Tidy" (secondary, clickable).
- **The reading pane:**
  - folder in mono 11.5 muted;
  - title 20/26 at weight 500;
  - one facts line, 12 secondary: `Today 13:48 → 14:12 · 9 prompts · 1.2 MB`;
  - then sections 24 px apart, each a 12 secondary word with an optional provenance word, then its content:
    - **Goal · first prompt** (or `· compaction`), 14/21 ink;
    - **Left off**, two lines with a secondary speaker word: You / Twin;
    - **Files**: mono 12, at most 5, then "and N more";
    - **Note**: inline editable text. "Add a note" in muted when empty. It saves on ↵ or blur.
  - **Actions,** one line at the foot:
    - **Resume ↵** in ink at weight 500 (a text button with the hover band);
    - then secondary words: Rename ⌘R · Reveal · Remove ⌘⌫.
- **Motion:**
  - selection is instant;
  - a removed row collapses over 160 ms, ease-out;
  - under reduced motion, the end state appears at once.
- **Themes:** light, dark, Graphite and Carbon all come from the same `data-theme` source as the sidebar. Parity is checked in all four.

### 5.3 Interaction

These are real bindings only, and each one is listed in the menu item's tooltip.

| Input | Does |
|---|---|
| Typing | Filters as you type. Words are ANDed across title, goal, prompts, note, files and project. `"phrase"` matches exactly. There is no regex syntax in the UI. |
| ↑ / ↓ · click | Select |
| ↵ · double-click | Resume, or switch to the arc's tab when it is open |
| ⌘R | Rename inline |
| N | Edit the note |
| ⌘⌫ | Remove, with an undo line for 6 s (⌘Z also undoes) |
| Sidebar project click | Scope to that project; click again or Esc to clear |
| Esc | Clear the scope or query, then leave the Library |
| Menu | View › Library… (shortcut to choose after checking ⌘⇧L is free) |

### 5.4 States

- **Each state is designed, and none pretends.**

| State | What it says |
|---|---|
| Building | `Reading 412 of 1,705 arcs`, with real progress from the CLI's stderr. The list fills as entries arrive. |
| No index yet | Builds it, so a missing index never shows as an empty library. |
| Stale (the watch failed or the CLI errored) | `Updated 3 days ago · refresh` |
| No match | `No arc mentions "x".` Search reads titles, goals, prompts, notes and files. |
| CLI missing or failed | One line naming the path or command and its error. |
| Removed | `Removed "Hey" · Undo` |

### 5.5 Tidy

- **What it is:** the same list, filtered to candidates, with two groups.
- **The two groups:**
  - **Nothing to come back to** (`empty`, `greeting`, `command-only`) is pre-selected.
  - **Heavy and idle** (> 20 MB and idle ≥ 30 days) starts unselected, sorted by size, with size shown.
- **Footer line:** `Remove 556 arcs · 1.7 MB`, plus the footnote "Kept 30 days, then moved to the Trash."
- **Selection:** a band, with space to toggle. Esc cancels. One undo restores the whole batch.

## 6. Engineering notes

- **Performance:**
  - First full index ≤ 120 s on the real store, with progress.
  - Refreshing one changed session ≤ 200 ms.
  - Index file ≤ 5 MB.
  - Library open → first rows ≤ 300 ms from a warm index.
  - The list renders only visible rows.
- **Safety:**
  - The CLI never unlinks.
  - Writers hold the lock.
  - Live sessions are refused.
  - Tests use temporary session directories only, never `~/.twin-sparrow`.
- **2041 rules:**
  - No main-thread waits.
  - Never `NSRectFill(dirtyRect)` in new views.
  - Don't rebuild while 2041 is running from the Development output.
  - Building or compiling in Xcode only with authorization (AGENTS.md).

## 7. Phases

Each phase ships alone and is verified before the next.

| # | Repo | Work | Verification |
|---|---|---|---|
| **P1** | Twin-Sparrow | `core/session-library.ts`: the entry, kinds, the streaming builder, the atomic and locked index, incremental refresh. `buildArcRecall` moves to `core/`. | Fixture tests: compaction goal; greeting-only; command-only; a failed edit that doesn't count; a 50 MB streamed fixture; two concurrent writers; a deleted file dropped. A dry run on the real store, read-only and writing to a temp index: time, size and kind counts. |
| **P2** | Twin-Sparrow | `twin-sparrow library` verbs; the holding folder; restore; purge with `/usr/bin/trash`; notes as entries; the live guard | Temp-dir tests for every verb, including refusing a live session and purge keeping the file when `trash` fails. |
| **P3** | Twin-Sparrow | TUI: per-turn entry update; `SetUserVar` announce and clear; the start screen and `/resume` read the index with a fallback scan | Targeted tests; full suite; live check that `/resume` no longer shows "Loading 248/252" |
| **P4** | 2041 | The `library` sidecar mode (expanded, replacing the column); the search icon rewired; Esc restores; shared `tokens.css`; the index read off the main thread | Before/after sidebar screenshots in all four themes; Open Quickly still on ⌘⇧O; the health probe shows no main-thread regression; tsc and node tests. Build only when authorized. |
| **P5** | 2041 | The Library UI (§5.2–5.4): virtualized list, reading pane, search, sidebar scope, resume or focus, rename, note, remove with undo, all states | Node tests for search, grouping, selection and state reduction; a manual pass in all four themes with Chief |
| **P6** | both | Tidy (§5.5) from `kind`; batch remove and undo; the purge schedule | Tests; real counts shown before any action |
| **P7** | — | Live use with Chief; revisions recorded here | Chief |

## 8. Acceptance

From the search icon, Chief can do all of this without touching the terminal:
1. **Find by topic:** find a week-old arc by its *topic*, not its first word.
2. **Recall without opening:** say what an arc was for without opening it.
3. **Resume in one keystroke:** resume it with ↵, into the right folder, or into the tab where it's already open.
4. **Tidy safely:** remove the arcs that hold nothing in one reviewed step, with a working Undo.
5. **Speed:** all of it with first rows within 300 ms on a warm index over ~1,700 arcs.

## 9. Tradeoffs

| Decision | Cost |
|---|---|
| A separate index | A second copy that can drift. It is bounded by per-turn updates, the `(size, mtime)` refresh, and visible staleness. |
| 2041 ↔ Twin-Sparrow contract | Versioned (`version: 1`). 2041 refuses a newer major version with a clear line, rather than guessing. |
| Extracted recall only | Plainer than a written summary. Chief's note fills the gap. Generated summaries are out of v1; if they are ever added, they are labelled as generated. |
| Holding folder before the Trash | A visible folder of 30-day-old arcs, in exchange for an undo that really works. |
| Open Quickly loses the icon | It keeps ⌘⇧O. |

## 10. Chief's calls before P1

Taken as proposed on Chief's "Proceed" (2026-10-30):
1. **Holding period:** 30 days, then the Trash.
2. **Shortcut:** none beyond the search icon for now.
3. **`/resume`'s delete:** it adopts remove-with-undo in P3.

## 11. Progress

| Phase | State | Evidence |
|---|---|---|
| P1 | done | **`core/session-library.ts`:** the entry; content-based `kind`; streaming `buildLibraryEntry`; an atomic, locked index; `refreshLibrary` (re-reads only changed files, drops vanished ones, merges with concurrent writers by freshness); `updateLibraryEntry`. **`core/arc-recall.ts`:** the recall rule as a streaming `ArcRecallReader`, with `goalSource`; the old path re-exports it. **`session-manager.ts`:** `entryActivityTime` is shared, so the library and listing agree on age. **Tests:** `session-library.test.ts`, 15 tests. They cover a real `SessionManager` file, a 20 MB streamed session, a corrupt index, a newer index never overwritten, stale and live locks, and concurrent writers. The merge-rule test fails when the rule is broken (negative control run). Full suite: 1,266 passed, 2 failed (the known pair); `tsgo` clean. **Real store** (read-only; index written to the scratchpad): 1,705 sessions in **17.6 s**, 0 unreadable, index **1.98 MB**. Kinds: 1,394 arc, 136 greeting, 175 command-only, 0 empty. |

### P1 findings that change later phases

- **Tidy numbers (§5.5):** "Nothing to come back to" is **311 arcs, 18.1 MB**. The 556 / 1.7 MB on the Paper board came from a size proxy. **Rule added:** an arc that changed files is always `arc`, so a `/wake-up` that went on to edit files is never offered for removal.
- **Memory:** single session lines reach **92 MB** (a conversation-kernel shadow-ledger custom entry) and 86 MB (tool output).
  - The full build needs **256–384 MB of live heap**: it completes under `--max-old-space-size=384` and runs out of memory at 256. Uncapped, RSS drifts to ~1 GB.
  - Large custom entries other than a library note are now skipped before parsing.
  - **P4:** 2041 runs `library index` with `NODE_OPTIONS=--max-old-space-size=512`.
- **P3 changes shape:** after a turn, the TUI must **not** re-read its own session file, which can be hundreds of MB. It builds its entry from the entries already in memory (the same `ArcRecallReader`, fed from the `SessionManager`).
- **Names are rare:** only 2 of 1,705 sessions are named, so titles lean on the recalled goal. Rename (⌘R) is how a title gets better.

| Phase | State | Evidence |
|---|---|---|
| P2 | done | **`core/session-library-actions.ts`:** `renameArc`, `noteArc`, `removeArcs`, `restoreArcs`, `purgeRemoved`, and the live marker (`markSessionLive`, `clearSessionLive`, `liveSessionPid`). **`cli/library-command.ts`:** `library index · list · rename · note · remove · restore · purge`, `--json`, exit codes 0 / 1 / 2; one dispatch hunk in `main.ts`. **`session-library.ts`:** scans the holding folder (`removedAt` from the sidecar, else ctime); `patchLibraryIndex`; `listRemovedArcs`. **Tests:** `session-library-actions.test.ts`, 13 tests in temp dirs; stand-in Trash scripts, so no test reaches Chief's Trash. Negative controls: each guard (live, no-overwrite, Trash failure keeps the file, real-path containment, torn last line, stale index) was broken on purpose, and its test failed. Full suite: 1,278 passed, 2 failed (the known pair), plus one MCP timing flake that passes alone (3/3). `tsgo` clean. The CLI was run through `main` on a scratch agent folder; the real store was not touched. |
| P3 | built; live check pending | **`modes/interactive/session-library-link.ts`:** `SessionLibraryLink` writes `<session>.live` while a session is open and clears only its own; announces it to 2041 (`OSC 1337 SetUserVar=twinSparrowSession=<base64 path>`, cleared by `SetUserVar=twinSparrowSession`, per `PTYSession.m:15812`); writes its entry 750 ms after each turn **from memory**, folding only the new entries, and never from the file. On a switch it writes the left session's pending turn, then lets go. Shutdown waits ≤ 500 ms for the last write. **Listings:** `listLibraryEntries` refreshes (≤ 25 changed files read; the open session never read) and serves the start screen and `/resume`; else they fall back to the old scan. **`/resume`:** delete becomes **Remove** (to the holding folder), with **ctrl+z** to undo, latest first. A session open in another tab is refused. Rename of the open session goes through its own manager; rename of another uses `renameArc`. A failed rename is shown instead of rejecting unhandled. **Core:** `LibraryEntryReader` (one fold for stream and memory); `messages` and `parentSessionPath` in the entry; `refreshLibrary` gains `maxBuild` / `skipBuild` and skips the write when nothing changed. **Tests:** `session-library-link.test.ts`, 13 tests; the open session's file is made unreadable to prove it is never read. Nine negative controls each fail their test. Full suite: 1,292 passed, 2 failed (the known pair); `tsgo` clean. **Real store, read-only** (index in the scratchpad): `/resume`'s project scope, 252 arcs, **4,387 ms and 1.1 GB RSS** by the old scan, **53 ms** from the index; all 1,705 arcs in **42 ms**. Index 2.0 MB: parse 2 ms, stringify 4 ms per turn. |
| P4–P7 | not started | |

### P2 decisions made in the code

- **Rename and note append from outside, not through `SessionManager.open`:** `open` can rewrite the whole file (migrations). The append reads back from the end to the last line that parses (a crash can leave a torn line), chains to it as SessionManager would, starts on a line of its own, and uses a full UUID (the file's other ids are not read). Memory follows the last line, not the file.
- **The sidecar keeps only `{ at }`.** The holding folder mirrors `sessions/<folder>/<file>.jsonl`, so restore needs no stored path, and nothing restores to a path read from a file.
- **The holding folder sits beside whatever sessions folder is given** (`removedDirFor`), so a test or a custom sessions folder can never pair with the real one.
- **A patch never creates or repairs the index.** A missing or corrupt index is left for `library index` to build whole; patching it would publish a one-arc library. The action still happens and reports `indexWritten: false`. `updateLibraryEntry` follows the same rule, so in P3 a TUI turn no longer bootstraps an index.
- **Refs:** a path or an id (a unique prefix will do). Every target must be a regular `<folder>/<file>.jsonl` in one of the two folders, compared by real path. An index entry whose id disagrees with the file's header is refused as stale.
- **Purge counts a file as gone only when the Trash command succeeded and the file left the holding folder.** Anything else keeps the file and its sidecar and reports why.

### After P3: residual risk

- **The live guard covers only TUIs on the new build.** A tab started before it writes no marker, so the CLI and `/resume` cannot see it as open. Relaunch the tabs after the build.
- **The TUI never builds the whole index.** Until `twin-sparrow library index` has run once (`NODE_OPTIONS=--max-old-space-size=512`, about 17 s), `/resume` and the start screen fall back to the old scan. P4's 2041 refresh takes this over.
- **`/resume` reads differently from the index:** titles are the recalled goal (not the first words), and search covers the prompts' first lines, the last reply and the note, not every message.
- **A session open in two tabs:** the second does not write from memory while the first holds the marker. When the first closes, the second's memory lacks what the first appended, so the entry can miss it until the file is read again. Two writers on one session already break its chain; this is not new.
- **Not moved yet:** the `--resume` picker shown before the TUI starts still scans and deletes the old way. `/resume` rename of a session outside the library folder keeps the old path.
- **`remove` says "held"; nothing purges on a schedule yet.** Purge runs when asked; the schedule is P6.
