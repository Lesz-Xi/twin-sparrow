# TUI line-legibility integration

## Product decision

Keep the existing terminal-native composer and startup register. Make the input boundary reliably visible without raising the emphasis of transcript dividers or changing native font rendering.

- Inherited representation: one shared quiet hairline for decorative separators and an actionable input boundary.
- Lived transformation: the operator can locate the composer without searching for its outline.
- Real object: the composer boundary, not a replacement chat layout.
- Cut: no startup redesign, glow, animation, heavy box glyphs, global font-smoothing change, or native overlay.
- Tradeoff: a clearer input boundary receives more visual attention. Terminal anti-aliasing can still soften a geometrically thin stroke.

## Evidence and limits

- The composer emits `╭─╮`, `│`, and `╰─╯`; startup branches use `borderAccent` independently.
- Tungsten declares hairline `#5b5a54`. A pre-existing **uncommitted workspace-only** adjustment changes the shared hairline to `#4c4b45` when both `AURELIAN_EMBEDDED_TERMINAL=1` and `AURELIAN_TERMINAL_MAIN_VIEW_THEME=black` are present. That earlier adjustment is preserved locally and excluded from this publication; the composer change does not require it.
- Correction: the integration process has the embedded marker but no main-view hint. The existing override is not established as the cause of the active session's appearance.
- Aurelian_v2 has custom box-drawing code and separate font rendering. Saved preferences are not proof of live session geometry or a renderer defect.
- A baseline desktop observation captured the running 2O41 window. It was displaying another project/session; no input was sent and no workspace, settings, font, or process was changed.

## Structured plan and done contracts

1. **Reconcile and baseline**: read existing mailbox handoffs and current source; preserve unrelated work. Inspect live host read-only. Done when the boundaries and uncertain causal claims are recorded.
2. **Scoped integration**: introduce optional `composerBorder`, defaulting to `borderMuted` for existing themes. Built-in dark/Tungsten in embedded Aurelian use a neutral `#7c7b73` input boundary; custom themes and standalone/light themes retain their authored styling. Done when both top/editor and bottom/footer share the role and all geometry is unchanged.
3. **Diagnostic**: deliver a non-interactive ANSI sample with ordinary text, historical/shared hairlines, current composer strokes, rounded corners, and startup junctions. Done when the same command can be run in different hosts without changing terminal modes or settings.
4. **Verification**: add source-level regressions, run focused and full coding-agent source suites, strict package TypeScript, scoped lint, detector, and diff checks. Inspect generated actual-ANSI samples. Done when results and gaps are recorded below.
5. **Activation/acceptance**: rebuild coding-agent only after explicit authorization, then open a fresh TUI process. Chief subsequently authorized the coding-agent build; it succeeded and compiled styling was verified. No app/session restart was performed. The live process does not hot-load edited TypeScript.

## Acceptance

At normal viewing scale the composer outline is continuous and easy to locate, while startup rails and transcript hierarchy remain unchanged. Narrow layouts, source controls, draft/history/caret, footer state, and mouse hit regions retain their behavior. Compare the diagnostic in 2041 and another terminal at comparable font size/display scale; only pursue a host renderer change if that isolates a reproducible host-only defect.

## Verification results

Source integration and authorized coding-agent build complete; fresh-process activation and live visual acceptance are pending.

- Full coding-agent source suite: **87 files / 686 tests passed** via `node_modules/.bin/vitest run --config packages/coding-agent/vitest.source.config.ts`.
- New coverage: 17 composer-legibility tests and 9 diagnostic tests. Cases cover embedded dark/Tungsten, absent versus black host hints, standalone/light themes, legacy and explicitly styled custom themes (including a builtin display name), direct extension-theme construction, 256-colour fallback, unchanged geometry, startup role preservation, and SGR-only diagnostic output.
- Focused standalone-environment check before the final diagnostic refinements: **5 files / 62 tests passed**.
- Strict TUI and coding-agent no-emit checks passed. The diagnostic also passed strict no-emit checking through a temporary config extending the package config.
- Scoped Biome checks passed on four fully owned component/script/test files; theme formatting/import checking passed. Full-file theme lint still reports two pre-existing terminal-control regex errors, present in HEAD at lines 1139–1140; they were not swept into this change.
- `git diff --check` passed. Impeccable's mechanical detector returned `[]`; this is not a terminal-rasterization test.
- The initial new composer tests recorded 12 failures / 4 passes before implementation. One failure concerned the expected ANSI reset for an explicitly empty custom colour; that assertion was corrected to the existing reset contract.
- Generated ANSI samples were exercised in standalone Tungsten, embedded-black Tungsten and narrow light. A two-panel SF Mono raster of the actual ANSI output was visually inspected at `/tmp/twin-line-sample.png`. It is a source-colour/shape specimen, **not** a 2041 screenshot or a renderer sharpness certificate.
- Mailbox contents remained hash-stable through implementation and verification. Solo implementation/self-review; no independent reviewer is claimed.
- Publication validation: an isolated worktree based on remote `feat/compact-transcript-navigation` at `5711225` contains only the seven task files. Its full coding-agent source suite passed **80 files / 636 tests**, with coding-agent/TUI strict checks, scoped lint/formatting and diff checks passing. It reused installed dependencies, including `js-tiktoken` 1.0.20 from the home-level installation and built dependency SDKs needed by the extension-loader smoke test. Those links are test setup only, not committed. The remote base's undeclared tokenizer dependency remains a pre-existing clean-install limitation; no fresh-install claim or unrelated manifest fix is made.

Nominal `#7c7b73` boundary contrast is approximately 4.51:1 against `#0f0f0f`, 3.92:1 against dark's `#1e1e1e` input fill, and 3.11:1 against Tungsten's `#30302d` input fill. These calculations describe authored colours, not antialiased edge-pixel contrast.

## Diagnostic usage

From the repository root, run the **same command in both terminal hosts** to hold the emitted bytes/palette constant:

```sh
node_modules/.bin/tsx packages/coding-agent/scripts/diagnose-terminal-lines.ts \
  --embedded --main-view black --theme tungsten --columns 80
```

`--standalone` selects the unadjusted standalone palette. `--theme light --columns 24` exercises the light/narrow sample; light samples use their authored input background, not a forced black band. Flags affect only the diagnostic child process. The sample uses the source theme and shared composer border builders, plus illustrative junctions in the actual startup colour role. It imports presentation code, not the agent's interactive runtime. Output contains text and SGR styling only: no clears, cursor movement, mouse/input-mode negotiation, provider calls, or persisted settings changes. Invalid/conflicting flags fail without a rendered sample.

## Theme compatibility and activation

`colors.composerBorder` is optional. Legacy JSON and directly constructed extension themes inherit `borderMuted`; an explicit hex, palette index, variable alias, or empty/default colour is preserved. The automatic neutral adjustment applies only to the actual cached builtin dark/Tungsten palettes with `AURELIAN_EMBEDDED_TERMINAL=1`, not custom themes whose display name happens to match. The editor-theme border callback and shared card top/rails/bottom use this role; startup and transcript roles are untouched.

Chief authorized `npm run build --workspace @twin-sparrow/coding-agent`; it succeeded. Direct Node assertions against the compiled theme/card modules confirmed the embedded Tungsten composer colour across top/rails/bottom/editor callbacks, unchanged shared dividers, embedded light and standalone Tungsten fallbacks, and source/dist parity for dark/Tungsten/light JSON palettes.

No Aurelian_v2 code, profile, font, anti-aliasing setting, app rebuild, or session restart was changed. Publication is limited to composer-role wiring/policy, its regressions, the diagnostic, and this plan. Unrelated local work—including the two prior unpublished commits and earlier shared-black-pane adjustment in `theme.ts`—is excluded. The black-pane regression checks shared-role preservation without depending on that workspace-only adjustment.

Start a fresh Twin-Sparrow process to load the rebuilt coding-agent artifacts; no TUI API change or 2041 rebuild is needed for this patch. Compare the diagnostic before considering a host renderer intervention. Rollback is the task-local composer-role wiring/policy, not a global palette or renderer reset.
