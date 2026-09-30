# Language-aware tool bodies: Gruvbox-inspired code colors

## Approved decision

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
