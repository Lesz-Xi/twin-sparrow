# Live Plan — precommit audit

2026-11-01. **Verdict: source candidate suitable for a draft PR; native acceptance remains open.** This is author self-review, not independent approval.

## Findings, severity ordered

### High — required rendering helpers were outside the Git candidate (resolved)

`packages/coding-agent/src/modes/interactive/components/planning-field.ts` imports `renderActivityPng` from the TUI package; the card also needs `planningStripSuffix`. The shared checkout supplied those through pre-existing uncommitted infrastructure. Replaying only the Plan delta onto `3c273b2043fd186b08acc57568772c23f69ec5e6` failed the native-frame test with `renderActivityPng is not a function`.

**Resolution:** include the two directly required, reviewed shared modules (`activity-image-raster.ts`, with its existing MIT attribution, and `live-activity-image.ts`) and only the necessary root exports as explicit prerequisites. No dreaming/grinding/blossom component, renderer rewrite, companion-routing work, dependency manifest or lockfile change is imported. The new Plan frame test passes against the committed TUI renderer with these helpers; the broader dirty `tui.ts` is not required for that tested sequence.

Source: expert-engineer / code-quality-skill. Assumption: supported by isolated replay. Claim: observed test failure, then observed passing control. This was also the deliberate attack on the claim that the previously published workspace patch was already a self-contained Git patch; that claim did not survive.

### Low — Plan card import ordering (resolved)

Scoped Biome checking found a new organize-imports error in `plan-aperture.ts`. Reordered only those imports in the source and isolated candidate. No production behavior was changed by this audit.

### Medium — native visual/input acceptance is not established (open)

The frame test runs the real TUI emitter with a capture terminal, not a native compositor or physical keyboard. Existing raster timing, PNG contact sheets and protocol checks do not establish smoothness, GPU cost, keyboard latency, or correct retirement on every host. Keep the PR draft until an operator checks an actual fresh Plan turn, completion, interruption, close/reopen, resize, pause and reduced motion on the intended host.

Source: code-quality-skill. Assumption: native behavior is unknown. Claim: verification boundary, not a reproduced native defect.

## Scope and preservation

The PR candidate is derived from committed base `3c273b2`, not from the entire shared checkout. Plan hunks in the mixed `interactive-mode.ts` and `agent-session.ts` were extracted against the pre-task source snapshot. The three concurrent routing-display lines are excluded; the other companion's source remains intact. The new private lifecycle, the approval busy/empty guard, card changes, two new acceptance-test files and the existing footer fixture adjustment are included.

The source candidate contains two required pre-existing shared helper modules as explicitly reviewed prerequisites. Their history is not represented as newly invented Plan code. Their inclusion does not import the separate activity UI work that consumes them.

Commit/push use a separate worktree and branch, leaving the shared branch, index, personal material, nested repositories, installed dist files and active session alone. Historical audit/study/runtime receipts are retained as historical evidence; their mixed-checkout source hashes are not claimed to identify the clean PR candidate. `precommit-verification.json` records the new candidate and test evidence separately.

## Checks

| Check | Result |
| --- | --- |
| Candidate root `tsgo --noEmit` | Pass |
| Complete coding-agent source suite | **108 files / 1,014 tests pass** |
| Complete agent source suite | **6 files / 27 tests pass** |
| Complete AI source suite | **5 files / 41 tests pass** |
| Plan-specific regression subset | **2 files / 16 tests pass**, also included in the full run |
| New modules, helper prerequisites, exports, new tests and source-verification config | Scoped Biome pass |
| Patch whitespace and explicitly selected file scope | Checked before commit |

Standalone golden tests were run with inherited `AURELIAN_EMBEDDED_TERMINAL`, `AURELIAN_EVENT_BRIDGE` and `AURELIAN_TERMINAL_IMAGES` removed **only from the test subprocess**. The Plan tests explicitly select embedded/image and fallback profiles internally. No assertions, goldens or tests were skipped/rewritten to get green.

An early private harness used both `/tmp` and `/private/tmp` module identities; its theme mocks consequently failed. Canonicalizing the candidate root fixed that harness error. The retained portable [source-test config](plan-live-integration-2026-11-01-evidence/source-tests.config.mts) uses canonical paths and explicit source aliases so existing dist output cannot mask the patch.

A first isolated run also exposed this machine's ancestor-only tokenizer resolution. The final candidate instead uses a private **js-tiktoken 1.0.21** fixture, materialized from the existing npm cache and SHA-512-verified against the committed lockfile, with the already installed matching base64-js 1.5.1. No network fetch, dependency/package script or shared node_modules change was used. Other already installed dependencies are reused; this is not a complete fresh `npm ci` or production-build claim.

**Lint boundary:** whole-file inspection of the two large mixed session/interactive modules is not lint-clean. The pre-change committed interactive source reproduces nine `noControlCharactersInRegex` errors and one unrelated placeholder-format error; inherited any/non-null warnings also remain. The new card import error is fixed. No rule is disabled and no new any type or suppression is added. Root typecheck and the complete affected source suites pass; whole-repository lint/release readiness is not claimed.

## What the audit did not expand

- Core approval now rejects busy/empty input, but does not certify a supplied document's semantic completeness.
- Selected-document identity, durable comment storage and full cross-session interrupted-draft recovery remain separate findings from the original architecture audit.
- The successful settlement test uses the production controller methods and a controlled idle promise. The existing Agent contract still owns actual run settlement. Epoch checks fence old callbacks; this is not a formal concurrency proof.
- No runtime republish, active-session restart, native host build, provider request, personal configuration edit or merge is performed by the precommit pass.

## Reproduce

With the repository's declared dependencies available:

```sh
node_modules/.bin/tsgo --noEmit
env -u AURELIAN_EMBEDDED_TERMINAL -u AURELIAN_EVENT_BRIDGE -u AURELIAN_TERMINAL_IMAGES \
  node_modules/.bin/vitest run \
  --config docs/patches/plan-live-integration-2026-11-01-evidence/source-tests.config.mts \
  --maxWorkers=4
```

Use the same absolute config path with `--root <repo>/packages/agent` or `--root <repo>/packages/ai` for those complete suites. No private absolute tokenizer alias is embedded in the committed config.

**Next:** review the task-only draft PR and run native acceptance before treating it as ready to merge.
