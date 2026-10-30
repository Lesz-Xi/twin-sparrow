# Original star-like Working motion restored

Chief's final direction supersedes the dotted-contour treatment and the paused spinner/solid-shape plan: recover the original Working animation itself. The exact reference was recovered from commit `7ab2a95`, `packages/tui/src/components/thinking-morph-frames.ts`.

## Restored behavior

```text
✶ ✷ ✸ ✹ ✺ ✹ ✸ ✷ → ⬡ ⬢ ⬡ ⬡ → ◎ ⊙ ∘ · → repeat
```

- All **16 historical frames**, in their original order, at **110ms** per frame: a **1.76s** loop.
- One terminal column throughout; Working returns two columns left from the rejected three-cell treatment. No diamond, circle/triangle/square holds, custom dotted construction or bitmap callback is inserted.
- Existing Working foreground shimmer, glyph foreground pulse, effective 440ms ellipsis, interruption hint, narrow/multiline wrapping and live-line patch behavior are retained. This recovers the historical frame sequence/cadence, not every historical formatter/theme implementation.
- Compaction separately returns to the original default **80ms** TUI spinner and authored accent glyph/muted message ink: `⠋ ⠙ ⠹ ⠸ ⠼ ⠴ ⠦ ⠧ ⠇ ⠏`. Manual/threshold/overflow labels, Escape cancellation/restoration and the prior single-owner retirement safeguard remain.
- Historical outline/compaction constants remain compatibility exports; the active Working and compaction bindings do not select the rejected contour treatment.

The paused mixed-clock scheduler was removed. Loader source is byte-identical to the pre-attempt snapshot; the owned unused spinner module was backed up privately and removed with an exact-content guard. No new timer or rendering dependency is needed. Native source/binaries, producer resize safeguards and static/transcript image support were not modified.

## Verification and publication

Solo author verification, not independent approval:

- Full source suite: **98 files / 902 tests passed**.
- Qualified mixed runtime: **12 files / 216 tests passed**.
- Actual published workspace runtime: **12 files / 216 tests passed**, including exact frames, period, one-cell layout, ellipsis, stop/cleanup, input, mouse, resize, compaction cancellation and historical image controls.
- Direct comparison against the retrieved committed array confirms all 16 candidate frames and the 110ms interval. Both isolated package builds pass; scoped strict ES2024 frame checking and scoped formatting/lint pass. Existing whole-file lint/format/export-order debt is not claimed cleared.
- Working workload controls retain **30 text callbacks versus 150 graphic callbacks per 3.3s**, zero active activity-image payloads and text submitted bytes below 10% of either historical bitmap control. These are producer submission controls, not physical keyboard/PTY/GPU latency measurements.
- Exactly **seven** bounded output files were published with backups and precondition hashes. Other **1,532** recorded output hashes and shared staging were unchanged. The Loader/index outputs did not need publication.

No app/server/session restart, migration, native install/replacement, preference/permission change, dependency install, lockfile change, staging, commit or push occurred. Unrelated dirty source and previous mailbox entries were preserved.

## Visual/activation boundary

An offscreen Menlo/system-fallback preview was inspected at enlarged and normal status sizes. It confirms visible starbursts, hexagons and rings in that font path, **not live terminal motion, font coverage on every host or perceived native smoothness**.

Finish disposition: **recapture**. Existing Node processes do not hot-reload the emitted modules. The restored animation is ready for the next fresh workspace TUI launch; current sessions are left untouched. A rebuilt-native-app trial still requires proven preference/session isolation.

Private evidence pointer: `/tmp/twin-original-stars-current.txt`. Build/test logs, historical array verification, discarded paused source, font preview, publication manifest and output backups stay outside Git. This note supersedes the active treatment in `tui-dotted-activity-glyphs.md` / Coms 96, while retaining that earlier evidence rather than rewriting it.

## Git preservation scope

The publication record above predates the Git backup. The committed base already contained the original sixteen star frames; the pending source also mixed text shimmer support with earlier bitmap experiments. The preservation commit therefore isolates the text-only support rather than staging those entire mixed files.

- Ten explicit source, test and documentation paths; no generated output, native binaries/patches, private evidence, personal files, runtime state, theme redesign or lockfile changes.
- Loader formatters share the existing text tick and receive the available width. Resize formatting does not advance that clock, unary formatters remain compatible, and repeated `start()` calls cannot introduce a second timer. No bitmap API or faster image scheduler is added to the committed Loader.
- Working retains its original frames, shimmer, glyph pulse and ellipsis. Compaction keeps the default spinner and retires the prior status owner. Historical compatibility tables remain inactive in these production bindings.
- A clean candidate was reconstructed from `HEAD` plus only the proposed blobs. Required dependency/package builds passed without installing dependencies or changing compiler policy. Full candidate source verification: **82 files / 680 tests passed**; focused source and built-TUI verification: **4 files / 63 tests passed** each; expanded built-TUI/input/mouse/image-layout regressions: **10 files / 124 tests passed**. Scoped strict ES2024 frame checking and seven-file formatting/lint also passed. The earlier 98-file workspace result includes additional uncommitted work and is not a claim about this isolated commit.
- Earlier bitmap implementations, their extra tests and all unrelated dirty work remain local and unstaged. Partial staging preserves the existing worktree bytes; it does not strip those implementations out of the running workspace. The earlier dotted-treatment document and Coms entries remain workspace history, not dependencies of this commit.

This is solo author verification, not independent approval or live native motion acceptance. Committing and pushing do not restart the app or activate existing sessions. Preservation evidence is private at `/tmp/twin-star-commit-current.txt`.
