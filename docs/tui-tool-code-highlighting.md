# Language-aware tool bodies

## Current palette: monochrome (2026-10-01)

Chief requested restoration of the quiet monochrome code appearance. The Gruvbox-inspired token colors below are **historical**, not the current default.

- All nine syntax roles now share one existing neutral foreground in `dark`, `tungsten`, `aurelian-dark`, `light`, `mercury`, and `silver`. Tungsten uses its original tool-output `mutedInk` (`#b8b3aa`). Light uses its existing code-block `softInk`, because its old tool-output gray measures only 4.45:1 against the nominal card surface.
- Only the nine syntax values change. Headers, paths, surfaces, composer, diff addition/removal markers and status colors are unchanged. Amber and custom theme files remain untouched; explicit custom syntax palettes still work.
- The language-aware Read/Write/Edit renderer, Bash command styling, Markdown code handling, multiline lexical state, sanitization, wrapping and raw paging remain intact. This restores the appearance, not the older renderer. Shared syntax roles also make Bash commands and Markdown code blocks monochrome.
- The cut is multicolor token emphasis. The tradeoff is less color-based syntax distinction, while meaningful change/status colors and all reader operations remain available.
- Regression tests use an explicit colored **custom test fixture** so neutral defaults cannot hide broken tokenization, receipt/log boundaries or multiline diff handling. Built-in palette tests separately check monochrome rendering in truecolor and 256-color modes.

### Monochrome verification and activation

- Full current-workspace coding-agent source suite: **89 files / 729 tests passed**. Strict coding-agent, TUI and modified-test/preview TypeScript checks pass; scoped palette/test lint and format checks and `git diff --check` pass.
- Isolated publication suite: **80 files / 653 tests passed**, based on the already-published Gruvbox commit `f99d24dd181448e716dc6b2645fcbd041388c9dc`. Isolated coding-agent/TUI and modified-test/preview strict checks and scoped quality checks pass. Validation reuses installed dependencies and compiled dependency SDKs; the baseline's undeclared `js-tiktoken` is linked from the existing home installation for tests only. No clean-install verification or dependency fix is claimed, and none of these temporary links are committed.
- Direct Node assertions using existing compiled `dist` reader modules pass for neutral Read/Write/Edit/Bash code, retained diff markers, all six palettes in truecolor/256-color, and exact before/after plain text and wrapping at **32, 60, 90 and 120 columns**. Each palette changes exactly the nine syntax values; every non-syntax field mechanically matches the pre-restoration snapshot. All syntax roles meet **4.5:1** against the selected nominal reading surfaces; native wallpaper and glyph rasterization are not certified.
- [Monochrome before/after preview](previews/tool-code-monochrome-before-after.png): inspected raster of the actual compiled reader output on nominal Tungsten/Light surfaces, **not a live 2041 screenshot**. Isolated publication source rendering matches those compiled before/after ANSI frames exactly in both themes, so the preview represents this branch without unrelated local styling. The historical Gruvbox image below is retained as history. Syntax color changes; headers, rails, receipts and diff gutters retain their roles.
- The installed `twin-sparrow` launcher resolves to this checkout's `dist/cli.js`; the `tws` wrapper also selects that CLI by default. Fresh Node inspection of compiled `getThemesDir()` resolves this checkout's **source** palette directory. Thus a fresh process picks up monochrome **without a build** in this installation. No build or running-session restart was performed.
- Built-in JSON palettes are cached for the life of a process (`theme.ts`, `getBuiltinThemes()`). An already-running session retains its loaded palette; switching away and back does not reread those assets. Open a fresh session, or resume the existing conversation in a fresh process, to activate the change safely.
- **Packaging boundary:** the `dist` JSON copies still contain the previously built Gruvbox values. A dist-only installation or release requires the normal authorized build/asset refresh; this task does not claim those copies are synchronized.
- Self-review only; no independent reviewer or live native-session acceptance is claimed. Existing mailbox messages and the original Git index were checked unchanged. No running-session restart, native-host change or composer change was performed.

### Scoped publication

Chief authorized commit and push after approving the local restoration. Publication target: `fix/monochrome-tool-code`, one follow-up commit above the already-published `feat/gruvbox-tool-code-highlighting` tip `f99d24dd181448e716dc6b2645fcbd041388c9dc`. Exactly **10 task paths**: six built-in palettes, two regression files, this document and the monochrome preview. All production/test preimages match that published base byte-for-byte; unrelated original-workspace commits and dirty changes are excluded. No merge into main or running-session activation is part of publication.

Temporary verification evidence is retained at `/var/folders/fg/41nnqq515td4lj4c4b26m6580000gn/T/twin-monochrome-tynhdrbv/` (local source-suite/type-check logs, runtime assertions, captured pre-restoration palettes and preview inputs) and `/var/folders/fg/41nnqq515td4lj4c4b26m6580000gn/T/twin-monochrome-publish-6r0m8949/` (isolated validation and publication logs).

## Historical Gruvbox integration: approved decision

Make source structure easier to scan inside Read/Write/Edit, while retaining the quiet existing tool interface. The object of design is the **code-bearing region of captured tool data**, not the tool label or whole terminal skin.

Use the existing `cli-highlight` engine and syntax roles. Do not add another highlighter, global UI recolor, theme selector, opaque code cards, or native-host changes. The cost is that tokenization will not be pixel-identical to Conductor or a TextMate/Shiki implementation.

Reference: [original Gruvbox](https://github.com/morhetz/gruvbox) and its [configuration](https://github.com/morhetz/gruvbox/wiki/Configuration). This is an adapted palette, not an official Gruvbox port. Both supplied Conductor screenshots select “Gruvbox Dark”; the light-surface screenshot does not establish an authentic Gruvbox Light palette or reveal Conductor's underlying implementation.

## Implementation

- `components/tool-execution.ts` identifies one code-bearing range in sanitized captured text, with explicit language and code/diff/replacement kind. Receipts and command output stay outside that range. Native Read continuation footers and size-limit messages are not treated as file code.
- `components/tool-code-render.ts` adds presentation-only ANSI styling within the bounded excerpt. Diff markers and line numbers retain their change colors, with syntax applied to the code. Old/new streams are highlighted separately to maintain multiline lexical state; elided hunk gaps reset that state. Submitted replacements are not mistaken for numbered contextual diffs.
- `components/tool-reading-view.ts` preserves excerpt expansion, raw full-capture paging, controls, hit regions and background-free layout. Its cache observes the concrete current theme, not the stable cross-loader proxy.
- `theme/theme.ts` preserves multiline foreground spans across independently rendered lines, in truecolor and 256-color modes. The existing proxy API remains intact; `getCurrentTheme()` supplies concrete cache identity.
- Only nine `syntax*` roles change in each of `dark`, `tungsten`, `aurelian-dark`, `light`, `mercury`, and `silver`. All non-syntax fields remain unchanged. Amber and custom theme palettes are not overwritten; custom syntax values remain authoritative.
- Markdown reads retain their existing formatted excerpt/raw-capture distinction. Existing Markdown code blocks inherit the improved shared syntax roles and multiline handling.

The dark palette uses cream, coral, olive, aqua, ochre and rose. Light variants use separately composed deeper earth tones. Comments were tuned for legibility rather than copied from a low-contrast reference.

## Preview

[Before/after: dark and light](previews/tool-code-gruvbox-before-after.png)

The preview uses the actual source `ToolReadingView` renderer with representative fixtures: Swift reflecting the screenshot, plus explicitly synthetic JSON/Python examples and a Swift diff. It is a **source raster on nominal theme surfaces, not a live 2041 screenshot**. For publication, it was regenerated in the isolated worktree: the remote-baseline reading renderer supplies the before frame, and this task's renderer supplies the after frame. Both retain the remote base's non-syntax colors; the unrelated local black-pane hairline adjustment is excluded. Before/after plain text and geometry were checked for exact equality in both appearances. Visual inspection found the intended hierarchy retained: neutral headers/receipts, warm source structure, independently colored diff gutters.

Reproduce the current ANSI sample without rebuilding or changing the running session:

```sh
node_modules/.bin/tsx packages/coding-agent/scripts/preview-tool-code.ts --theme tungsten
node_modules/.bin/tsx packages/coding-agent/scripts/preview-tool-code.ts --theme light
```

The preview emits printable content and styling only, not terminal cursor/mode instructions. Widths are bounded to integer columns 32–160.

## Verification

- Full current-workspace coding-agent TypeScript-source suite: **89 files / 716 tests passed**.
- Isolated publication validation: **80 files / 640 tests passed** on remote `feat/compact-transcript-navigation` at `5711225`, with coding-agent/TUI strict checks and scoped lint/format checks passing. Test setup reused installed dependencies and built dependency SDKs; no such links or artifacts are committed. The remote base imports an undeclared `js-tiktoken` dependency, resolved from the existing home-level installation for these tests. This pre-existing clean-install limitation is not claimed fixed, and no fresh-install verification is claimed.
- New regressions: **30 tests** across tool rendering and palette files; existing tool-reading interaction tests also pass.
- Strict no-emit TypeScript checks pass for coding-agent, TUI, and the preview/new tests.
- Chief-authorized `npm run build --workspace @twin-sparrow/coding-agent` succeeded. Direct Node assertions against compiled `dist` modules pass for Read/Write/Edit/Bash code styling, neutral receipts/logs, multiline comment continuation, same-width theme-cache repaint and 256-color handling. All six built palette JSON files match their source copies. Launcher routing is verified: `twin-sparrow` resolves to this repository's `dist/cli.js`, and `tws` delegates to it.
- Scoped new-file/palette lint and formatting, existing-source formatting and `git diff --check` pass.
- All nine new syntax colors meet nominal **4.5:1** contrast against each selected built-in reading surface (page/card/cardSoft or canvas/panel/surface). This does not certify wallpaper-backed native rendering, antialiased glyph edges, or arbitrary custom themes.
- Attacked the claim that only source is highlighted: write receipts, Bash logs, failed reads/edits, native Read footers and size-limit messages remain plain in regressions. Captured data, indentation, Unicode, control-byte sanitization, explicit raw paging and unknown-language fallbacks are preserved.
- Multiline comment tests cover old/new diff separation, hunk-gap resets and independently colored continuation lines in truecolor/256-color. A giant known-language line is bounded before highlighting.

Solo implementation/self-review; no independent reviewer is claimed. Existing `tool-execution.ts` lint warnings and the two pre-existing control-character-regex errors in `theme.ts` are not reported as repaired. No new `any` declarations were introduced.

## Activation and limits

**Build complete; fresh-process activation and live visual acceptance remain pending.** Chief authorized the coding-agent build below; it completed successfully and the compiled behavior/assets were checked. The build reflects the current working tree, not an isolated publication commit. Publication is scoped to this integration on `feat/gruvbox-tool-code-highlighting`, based on the remote branch at `5711225`. The two unrelated unpublished Firecrawl/security commits and prior composer/shared-hairline changes are excluded. The original branch and dirty working tree remain in place; no running-session restart or native-host rebuild was performed.

Completed authorized build:

```sh
npm run build --workspace @twin-sparrow/coding-agent
```

Then open a fresh Twin-Sparrow session and check Swift/JSON/Python reads and writes, Edit markers, neutral Bash logs, comments, narrow wrapping and theme switching at native scale. Existing processes do not hot-load edited TypeScript. Built-in palette files may be loaded from source in some launch paths, but that is not proof the new renderer has activated.

Partial captures can begin inside an unknown lexical state; no omitted file data is fetched to invent that state. Full captured output intentionally remains a raw, bounded paged view, not an unbounded code editor. Grammar limitations, native wallpaper contrast and live visual acceptance remain honest boundaries.
