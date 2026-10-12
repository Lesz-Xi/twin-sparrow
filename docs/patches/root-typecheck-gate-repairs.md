# Root TypeScript gate repairs

## Scope and result

Chief authorized this separate scope with **“Proceed on it”**, following delivery of the six-diagnostic repair in `docs/patches/verification-gate-repairs.md`.

The remaining **53 root TypeScript diagnostics are cleared**. Both `tsgo --noEmit` and `tsc --noEmit` pass under the actual root configuration. A strict private check covering all affected TypeScript files and their dependencies also passes, as does the voice gateway's existing strict/exact-optional/indexed-access package check.

Four source-resolved suites pass **127 files / 1,184 tests**:

| Package | Files | Tests |
| --- | --- | --- |
| coding-agent | 110 | 1,086 |
| voice-host-gateway | 6 | 35 |
| ai | 5 | 36 |
| agent | 6 | 27 |

No staging, commit, push, build/publication, browser interaction, process restart, live model-provider trial, dependency installation or personal-configuration edit was performed.

**This clears the root compiler gate, not the entire release pipeline.** Scoped Biome checking succeeds with no errors but reports **29 pre-existing non-null-assertion warnings** in `tui-repaint.test.ts`; the untouched before-copy reports exactly the same warnings and no errors. A warnings-as-errors run therefore remains blocked by that existing debt. No suppressions or lint-policy relaxation were introduced. The mutating root `npm run check` command was not run; its other package/browser/Web UI stages are not certified by this report.

## Root causes and repairs

### Source-check configuration, not emit configuration

`tsconfig.json` now declares `allowImportingTsExtensions: true` and `jsx: "react-jsx"` alongside its existing `noEmit: true`. The checker covers tests that intentionally import source `.ts` files and Draw `.tsx` modules; it previously prohibited both syntaxes. Draw's existing esbuild pipeline already uses automatic JSX, so the checker now agrees with that pipeline.

These flags are **root-check-only**. The ES2022 target and existing strictness settings are unchanged. The shared base configuration and package emit configurations are unchanged; no failing files were excluded. This does not authorize emitting raw TypeScript import paths or certify package build/publication.

Five new compiler-contract tests verify root no-emit/TypeScript-import/JSX/ES2022 settings and ensure source-only import permission does not leak into the AI, agent, coding-agent or TUI emit configurations.

### Draw custom shape registration matches the installed SDK

`packages/coding-agent/src/core/draw/shapes/ui-button-shape.tsx`

The installed `StyleProp.defineEnum` generic takes a readonly values tuple, not its string-element union. Its generic now receives `typeof UI_BUTTON_VARIANTS`, preserving exact validation rather than widening to string.

The installed SDK derives shape and box-tool unions from `TLGlobalShapePropsMap`. The module augments the public `@tldraw/tlschema` map with `"ui-button": UiButtonProps`, then derives `TLUiButtonShape` through `TLShape<"ui-button">`. The tool keeps its literal shape identifier with `as const`. No SDK files, dependency versions or generic constraints were weakened.

Persisted identifiers remain `ui-button` and `twin:ui-button-variant`; defaults and schema/migration scaffolding are unchanged. Seven new tests verify those identifiers/defaults, all four valid variants, rejection of invalid variants, and precise inclusion in the SDK shape union. This is schema/type compatibility and offline validation, not a live browser or IndexedDB migration acceptance test.

### Voice failure branches retain rejection behavior

`packages/voice-host-gateway/src/websocket-server.ts`

Four failed-result branches now use `ok === false` instead of a negation. This preserves their behavior for the boolean-discriminated result contract and permits narrowing under both the existing non-strict root profile and the strict package profile. The result discriminants are returned by the trusted validator/trust core, not taken directly from an unvalidated network packet.

No protocol validators, authentication requirements, phase transitions, cryptographic logic, frame limits, error responses, deadlines or close paths were changed. The full gateway suite, including 14 loopback TLS/WebSocket server tests, passes. No deployed-gateway or general security certification is claimed.

### Tests use the actual current contracts

- `computer-use-browser-observe.test.ts`: assert and narrow the real `browser_page` discriminant before accessing browser-specific fields. Native details are not cast to browser details.
- `context-aperture.test.ts`: assert an admitted text source before reading text-specific data; image/text distinctions stay intact.
- `hardening-preflight-budget.test.ts`: use the existing valid `analysis` step and explicitly assert its logged value rather than inventing the unsupported `act` enum member.
- `host-scroll-profile.test.ts`, `tui-input-freeze.test.ts`, `tui-slash-command-cursor.test.ts`: use current SelectListTheme keys (`selectedPrefix`, `selectedText`, `description`, `scrollInfo`, `noMatch`) instead of obsolete fixture fields.
- `tool-row-click.test.ts`: validate the real `ThoughtRowComponent` with `instanceof`; remove incompatible structural casts and associated `as never` workarounds.
- `tui-mouse-debris.test.ts`: the probe adds its own input method; it no longer claims an override absent from `Text`.
- `tui-repaint.test.ts`: annotate marker fixtures with `ViewportRidgeMarker[]`, whose `root` flag is optional. For painted-frame hit testing, construct a genuine Container over the same child components rather than passing TUI's incompatible private input handler as a Component.

Existing behavioral assertions remain active. Two pre-existing test-only control-character regex lint errors in the cursor tests were removed by an explicit suffix check and reuse of the existing ANSI stripping helper. Scoped formatting was applied only to the task's 14 code/configuration files; no broad autofix was run.

## Verification evidence

Private directory: `/tmp/twin-root-gate-repairs.jF9PsY`.

| Evidence | Meaning |
| --- | --- |
| `root-before.log` | Reproduced all 53 original root diagnostics |
| `root-tsgo-final.log`, `root-tsc-final.log` | Both actual root checks exit 0 |
| `strict-scope-final.log` | Affected source/test dependency graph passes with strict enabled |
| `voice-strict-final.log` | Existing gateway strict package check passes |
| `coding-suite-final.log`, `voice-suite-final.log` | Full post-format source suites pass |
| `ai-suite.log`, `agent-suite.log` | Full source suites pass |
| `lint-final.log` | Scoped lint: no errors, 29 baseline warnings |
| `repaint-lint-before.json` | Untouched repaint test copy has the same 29 warnings |
| `task-paths.json`, `baseline.json`, `preservation.json` | Scope and captured hash/mode comparison |
| `network-guard-verification.log`, network journals | Private guard checks and local-fixture observations |

The private Vite verification configuration composes the existing source-resolution plugin with explicit source aliases for AI, agent, TUI and conversation-kernel packages. Tests therefore exercise sources rather than assuming emitted `dist` files have been refreshed.

The private network guard denies external destinations and unknown local ports, permits only currently process-owned loopback listener ports, and revokes ports on close. For the gateway suite it permits TLS/HTTPS to those same literal-loopback owned ports. This addition is private test instrumentation only, not a change to application networking, MCP routing or paid-operation policy. Nine forbidden-destination probes are denied and two owned HTTP-loopback probes succeed; the gateway's TLS fixture then exercises the owned-TLS path. No denial events occurred in the successful suite journals. These are bounded Node-level observations, not an OS-level sandbox or proof against every possible native/subprocess network path.

## Files and preservation

The task comprises 12 existing-file edits:

1. `tsconfig.json`
2. `packages/coding-agent/src/core/draw/shapes/ui-button-shape.tsx`
3. `packages/voice-host-gateway/src/websocket-server.ts`
4. `packages/coding-agent/test/computer-use-browser-observe.test.ts`
5. `packages/coding-agent/test/context-aperture.test.ts`
6. `packages/coding-agent/test/hardening-preflight-budget.test.ts`
7. `packages/coding-agent/test/host-scroll-profile.test.ts`
8. `packages/coding-agent/test/tool-row-click.test.ts`
9. `packages/coding-agent/test/tui-input-freeze.test.ts`
10. `packages/coding-agent/test/tui-mouse-debris.test.ts`
11. `packages/coding-agent/test/tui-repaint.test.ts`
12. `packages/coding-agent/test/tui-slash-command-cursor.test.ts`

Two new regression files:

- `packages/coding-agent/test/ui-button-shape.test.ts`
- `packages/coding-agent/test/root-typecheck-contract.test.ts`

The before-snapshot covered 930 files, including the previous repair artifacts, all existing mailbox posts, user models/settings/MCP configuration, project MCP configuration, shared compiler configuration, manifests and Git index. Verification found **918 unchanged and only the 12 intended existing paths changed**. Newly added tests/report/receipt are outside that baseline. Preservation covers that captured set, not every uncaptured workspace file. No mixed worktree file was reset or restored over later work.

Several touched files already carried unrelated dirty changes. The root repairs must be reviewed against the task before-copies, not treated as ownership of each entire HEAD diff. The private evidence retains before-copies; personal configuration snapshots remain private and are not included in the delivery.

## Review and next boundary

This is author implementation and self-review, not independent acceptance. The alternatives rejected were excluding diagnostics, globally relaxing strictness, broadening SDK shapes to `any`, and concealing incompatible fixtures behind double assertions. The chosen repair aligns the existing representations: no-emit source-check configuration, SDK type-map registration, discriminated results and real component contracts.

Root type-checking is now green. Before making a full release-readiness claim, assess the remaining warnings-as-errors lint debt and other root-check stages without invoking broad autofixes. A future commit remains task-only, requires explicit staging/hunk review and must exclude personal configuration, generated output and unrelated changes. Rollback must compare later work and reverse only this scope's reviewed hunks; it must not reset the workspace wholesale.
