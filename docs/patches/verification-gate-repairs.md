# Repair of the six 500k verification diagnostics

## Scope and status

Chief authorized: **“Patch those thoroughly.”** This repair addresses the six diagnostics reproduced by the strict dependency check for the Codex Sol 500k integration. It does not alter the context override, provider/catalog metadata, compiler target, MCP configuration or unrelated workspace features.

**The six original diagnostics are cleared.** Strict checking of the affected dependency graph and all new regression files passes. All eight touched TypeScript files pass Biome with no warnings or errors. The full coding-agent source suite passes **108 files / 1,074 tests**.

**The root workspace gate remains red with 53 other diagnostics.** This is a scoped repair, not a claim that every workspace package is ready to ship. No staging, commit, push, rebuild, runtime publication or interactive-process restart was performed.

## Repairs

### 1. Validated ledger payload remains required after narrowing

`packages/coding-agent/src/core/conversation-kernel-shadow-persistence.ts`

`CustomEntry<T>` declares `data?: T`. The old predicate established a valid ledger at runtime but narrowed only to that still-optional generic type. Its return type now intersects with `{ data: PersistedConversationKernelShadowLedger }`, recording the invariant the existing validator already checks. There is no non-null assertion or validation bypass.

Regression coverage verifies that missing, undefined, null and malformed newer payloads are ignored, the older valid snapshot remains discoverable, and an empty/entirely invalid ledger yields no snapshot.

### 2. Buffer reassignment uses the correct boundary type

`packages/coding-agent/src/modes/interactive/reference-image.ts`

`Buffer.from(input)` inferred a narrower backing-buffer type than the promise-based `readFile()` result used after macOS conversion. The local variable is explicitly typed as `Buffer`, admitting both valid Buffer results without a cast. Byte copying, input/conversion limits, temporary-file cleanup, MIME checking, dimension checking and resizing remain intact.

A new regression ingests an offset view backed by `SharedArrayBuffer`, verifies that only the supplied view is read and that the input/sentinel bytes remain unchanged. Existing real-format and bounded macOS TIFF-conversion tests also pass on this machine.

### 3. Harness factories match the actual helper contract

`packages/coding-agent/test/suite/harness.ts`

Removed the nonexistent `CreateTestExtensionsResultInput` import. The helper and all existing callers accept extension factory functions, not a second descriptor format. `HarnessOptions.extensionFactories` now explicitly accepts `readonly ExtensionFactory[]`; no unsupported descriptor interface was invented.

Three regressions cover synchronous/asynchronous readonly factories through real harness command dispatch, an empty helper load, and propagation of factory failure. Existing extension and auto-compaction tests remain green.

### 4. Unicode classification remains compatible with ES2022 source syntax

`packages/tui/src/utils.ts`

The two code-point classification patterns use `u` instead of `v`; their patterns do not require Unicode-set operations. `RGI_Emoji` is a property of strings and **still uses the exact `v` pattern**, compiled once by the RegExp constructor. The ES2022 target stays unchanged. This does not claim new runtime compatibility for Node versions without Unicode-set support.

The touched width module also contained three pre-existing non-null-assertion lint warnings and an intentional control-character regex lint error. These were resolved without disabling lint rules: explicit empty/code-point handling replaces assertions, bounded string access uses `charAt`, and SGR delimiter validation is separated from anchored numeric parameter validation. Valid SGR styling and resets remain covered; malformed parameter sequences are not treated as styling.

Twenty-three new public-API regressions cover non-printing clusters, combining marks, CJK, text-presentation symbols, keycaps, skin tones, ZWJ families, regional flags, tag flags, caching, whole-grapheme wrapping/truncation and SGR style continuation/reset.

A separate offline parity probe compares the old/new classification expressions for **all 1,114,112 Unicode code-point values**, including surrogate values: zero differences. It also verifies that the RGI pattern and `v` flag are unchanged. This is classification parity, not a claim about every possible multi-code-point input or every terminal renderer.

## Verification and control evidence

Private receipts: `/tmp/twin-verification-repairs.VmJBsv`.

| Check | Result | Receipt |
| --- | --- | --- |
| Pre-repair strict dependency check | Six diagnostics reproduced | `strict-before.log` |
| Post-repair strict dependency check | Exit 0 | `strict-after.log` |
| Expanded strict regression/dependency check | Exit 0 | `strict-regressions-final.log` |
| Biome, eight task TypeScript files | Clean, no warnings | `lint-final.log` |
| Full source-resolved coding-agent suite | 108 files / 1,074 tests pass | `full-source-suite-final.log` |
| Unicode classification parity | 1,114,112 values, zero differences | `unicode-classification-parity.json` |
| Root workspace `tsgo --noEmit` | 53 remaining diagnostics | `root-typecheck.log` |
| Root pre/post compiler-host control | 57 before, 53 after, no new diagnostics | `root-diagnostic-control.json` |

The root control uses the same current TypeScript configuration, overlays the four original implementation/harness files through a read-only compiler host, and excludes the two new test files from both sides. New tests are checked separately in strict mode. Diagnostic comparison retains file, code, message and multiplicity; it ignores line churn. It proves no newly introduced diagnostic within that control, not an untouched-HEAD or clean-checkout certification.

The 53 remaining root diagnostics concern existing import-extension/configuration, Draw JSX/tldraw, computer-use/test type drift, and voice-host narrowing issues. They were not silently swept into this repair. The six-diagnostic strict check and the non-strict root workspace check are different scopes; their diagnostic counts should not be conflated.

The initial full-suite run passed 1,073 tests and failed one Pinterest callback test because the private network guard denied the exact `localhost` spelling of its process-owned loopback fixture. No connector source was changed. The private guard now rewrites only HTTP `localhost` requests for a currently process-owned loopback listener to literal `127.0.0.1`; arbitrary localhost ports, external destinations and HTTPS remain denied. Closed listener ports are removed. Its isolated checks deny seven forbidden cases and accept two owned-loopback requests.

The successful rerun's append-only network journal contains 117 armed events, nine owned-loopback fetch events, eight owned-loopback socket events and no denied events. Exit receipts alone are not treated as complete accounting because repeated test contexts can overwrite them. This is Node test instrumentation, not an OS-level sandbox or a universal network-observation claim.

Reproducible source-suite command, using the retained private guard:

```sh
NODE_OPTIONS="--require=/tmp/twin-verification-repairs.VmJBsv/deny-external.cjs" \
  ./node_modules/.bin/vitest run \
  --config packages/coding-agent/vitest.source.config.ts --maxWorkers=2
```

The source config resolves workspace `.js` imports to their TypeScript sources and points TUI imports to source. Thus passing tests do not depend on publishing these repairs into `dist`. No broad auto-fixing root check was run.

## Files and preservation

Implementation/harness files:

- `packages/coding-agent/src/core/conversation-kernel-shadow-persistence.ts`
- `packages/coding-agent/src/modes/interactive/reference-image.ts`
- `packages/coding-agent/test/suite/harness.ts`
- `packages/tui/src/utils.ts`

Existing tests extended:

- `packages/coding-agent/test/conversation-kernel-shadow-persistence.test.ts`
- `packages/coding-agent/test/reference-image.test.ts`

New tests:

- `packages/coding-agent/test/extension-test-utilities.test.ts`
- `packages/coding-agent/test/tui-unicode-width.test.ts`

These add **28 regression cases** in total. This report and the delivery receipt complete the repair artifact set; the 500k test/fixture/report remain separately reviewable.

The initial hash/mode snapshot covered 855 files, including the user model override, user/project MCP configuration, compiler configuration, package manifests and Git index. Six captured repository files changed intentionally. The user `settings.json` also changed during the arc; its observed modification time was after the successful suite ended, but its writer and exact changed fields are **unattributed** because the snapshot retained hashes, not a full before-copy. It was not restored or overwritten. Therefore blanket personal-settings preservation is **not claimed**. The model override, MCP configuration, manifests, compiler configuration and index remain unchanged in the captured comparison.

Coms is Git-ignored and outside that Git-derived snapshot. Existing companion messages were read in full; no peer post newer than the repair baseline was observed before delivery. Preservation claims apply to captured files, not the whole workspace.

## Review and next boundary

Author/self-review only, not independent acceptance. No new `any` types, non-null assertions, compiler relaxation, lint suppression, manifest edits or provider requests were introduced by the repairs. Unicode, ledger, image and factory invariants were attacked by the checks above.

Before claiming repository-wide commit readiness, handle the remaining root diagnostics as a separate scope. Do not stage the whole dirty tree. If rollback is needed, compare later work first and reverse only this task's reviewed hunks; never reset the mixed workspace or personal configuration wholesale.
