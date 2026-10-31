# Composer width ownership — runtime rebuilt, session restart pending

Date: 2026-10-31
Scope: the prompt band's asymmetric right clearance. Preserve appearance, transcript navigation, input semantics, native-host configuration and authentication.

## Cause and correction

The viewport reserves four columns for checkpoint navigation before rendering the root component tree. Previously that transcript budget was also imposed on the editor, widgets below it and footer. A component-level full-width band cannot recover columns its parent never allocated.

`TUI.addChild(component, { fullWidth: true })` now opts root-level controls into the terminal width. Ordinary children retain the transcript width. Container rendering still uses one cached tree walk; no compensating left margin, palette change, or extra transcript re-render was added.

InteractiveMode opts its trailing control region into that allocation: operation dock, prompt spacer, editor container, widgets below the editor, and footer. Replacing an editor inside its container inherits the allocation. Extension footers and restoration of the built-in footer retain it.

Height measurement in ViewportBottomSpacer and checkpoint-anchor traversal use the same allocation as painting. The viewport cache records full-width row ranges alongside its logical frame. Checkpoint ticks, hover previews, classic scrollbar cells and return-to-live chrome do not paint over those rows. Non-exclusive overlay compositing preserves the wider base line instead of truncating it to the transcript budget.

The explicit cut is global gutter ownership: navigation space belongs to transcript rows, not every terminal control. Tradeoff: mixed-width frames require row ownership metadata and common width resolution for measurement and anchor traversal; those contracts are covered by regression tests.

## Task-owned source edits

- `packages/tui/src/tui.ts`: root child width allocation, cached row ownership, matching anchor geometry, navigation protection, overlay paint bounds.
- `packages/coding-agent/src/modes/interactive/interactive-mode.ts`: full-width control registration, matching filler measurement, extension-footer replacement.
- `packages/coding-agent/test/tui-composer-width.test.ts`: 20 new regressions, including the actual CustomEditor, FooterComponent, ContextAperture and headless xterm output.

Both production source files already contained unrelated uncommitted changes before this task. Do not stage or revert their entire diffs as this patch.

## Verification

- Red-before-green reproduction: the new tests initially demonstrated 96-column prompt/footer output in a 100-column terminal, the 72-column threshold mismatch, and navigation overlap on short viewports.
- Focused source suite: **12 files / 187 tests passed**. Includes the 20 new tests plus repaint, resize transaction, prompt, theme/band, context aperture, footer, input freeze, mouse debris, operations navigation, transcript ridge and host scroll coverage.
- Headless physical terminal: all 100 input-row cells carry the same RGB background, including the formerly unallocated rightmost cells; the hardware caret is at the expected row and column for a draft that only fits with the corrected width.
- Coverage includes Unicode/multiline drafts, widths 1/3/12/40/71/72/100, widening/narrowing, cached scroll and return to live, replacement controls, reference-header and footer-focus hit targets, checkpoint anchor traversal, tiny viewports, classic scrollbar, and exclusive/non-exclusive overlays.
- Root strict TypeScript and both TUI/coding-agent package no-emit checks passed.
- New test file Biome check passed. Source lint passes with the existing terminal-control-regex rule excluded; full-file lint/format is not claimed clean. Existing unrelated diagnostics were not reformatted or suppressed in production files.
- Impeccable mechanical detector: `[]`. `git diff --check` passed.

Full source-resolution suite: **137 files passed, 3 failed, 1 skipped; 1465 tests passed, 9 failed, 1 skipped**. The nine failures are the same six frame-proof snapshots, two terminal-line-diagnostic checks and one research-skill version check reproduced with the unchanged TUI runtime. This is an unresolved repository verification gate, not a green full-suite result. No golden snapshots or unrelated research/start-screen behavior were changed to force it green.

Local logs (ephemeral, outside Git):
- `/tmp/twin-composer-focused-tests.log`
- `/tmp/twin-composer-source-tests-final.log`
- `/tmp/twin-composer-baseline-tests.log`
- `/tmp/twin-composer-source-lint.log`

## Runtime publication — explicitly authorized

After the source patch report, Chief explicitly requested: “Rebuilt it now”. Both package builds completed successfully, in dependency order:

1. `npm run build --workspace @twin-sparrow/tui`
2. `npm run build --workspace @twin-sparrow/coding-agent`

This rebuild includes the current dirty source state of those packages, as disclosed before authorization; it is not a task-only cherry-pick. The prior runtime was archived at `/tmp/twin-composer-rebuild.EsvloZ/runtime-before.tar.gz` before either build.

Post-build verification:
- The installed `twin-sparrow` launcher resolves to this workspace's rebuilt `packages/coding-agent/dist/cli.js`; its TUI dependency resolves to rebuilt `packages/tui/dist/index.js`.
- `twin-sparrow --version` succeeds (`0.65.0`).
- A direct emitted-runtime probe confirms a 96-column transcript and 100-column control in a 100-column terminal, with emitted InteractiveMode registrations for the full-width editor and footer.
- The same 12 focused test files / 187 tests pass against the rebuilt TUI package, including the 20 composer regressions and headless-terminal proof. Log: `/tmp/twin-composer-rebuilt-tests.log`.

The rebuild did not restart any running TUI or modify the native host; Git publication is a separate step. Existing sessions retain loaded modules; restart Twin-Sparrow to load the rebuilt renderer. Native Aurelian pixel confirmation remains pending after restart. The nine baseline full-suite failures above are not claimed resolved by this rebuild.

## Commit isolation verification

Chief subsequently requested a commit and push. The commit candidate was constructed from committed base `7ee288b` plus only the composer-owned changes: 20 TUI hunks, four InteractiveMode hunks, the new regression file, and this note. Unrelated startup/session-library, image/repaint, loader, provider, configuration and research changes are excluded. The installed runtime remains the broader authorized rebuild described above; the source commit is deliberately narrower.

Verification ran in a detached temporary worktree. Third-party dependencies were shared, but all Twin-Sparrow workspace package imports were redirected to that candidate's own source, not the installed dirty emitted runtime.

- Full candidate coding-agent suite: **106 files / 998 tests passed**, including all 20 composer regressions; no exclusions, snapshot updates or skipped failing tests.
- Both package strict no-emit checks and root strict TypeScript passed.
- New regression file Biome and candidate whitespace checks passed.
- The first candidate run reproduced six snapshot failures. Their cause was inherited `AURELIAN_EMBEDDED_TERMINAL=1` and `AURELIAN_EVENT_BRIDGE=1`, which made standalone golden fixtures use full embedded-terminal width. Clearing just those process-local flags restored all six snapshots without editing their expected output. Embedded behavior remains explicitly covered by the composer and viewport tests' own environment fixtures.
- The other three dirty-workspace failures concern source/skill material outside this candidate; they are not present in the clean committed file set and have not been repaired or swept into this commit.

The green candidate command used the temporary source-alias config under `/tmp/twin-composer-commit-path`'s worktree and `env -u AURELIAN_EMBEDDED_TERMINAL -u AURELIAN_EVENT_BRIDGE ... vitest run --config vitest.candidate.config.ts`. Logs remain beside the temporary candidate as `candidate-full-tests-neutral-host.log`, `candidate-typecheck.log` and `candidate-frame-neutral-host.log`.

Author/self-review stake: this is a solo implementation and self-review, not independent peer approval. The commit candidate is green; dirty-workspace suite results and real-host visual acceptance remain separate limitations.
