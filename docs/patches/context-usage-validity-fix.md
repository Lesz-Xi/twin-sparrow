# Context usage validity and model-selection coherence

## Delivery and scope

Chief authorized a robust patch after the Sol context audit and a `/session` screenshot showing **200,151 / 272,000 (73.6%)** with **gpt-6-sol** selected. That confirms the displayed denominator for that selection; it does not establish that the differently scoped gpt-6.1-sol override never worked.

**Source patch complete and verified offline; not published to the running TUI.** No capacity setting was increased, no personal models/settings were changed, no session file was edited, and no provider request, rebuild, restart, commit or push was performed. This does not claim to fix the separately observed `Operation aborted` symptom.

Base: `32a8987ff9b41a05fa62f2e068e2a1fb5106c7ab`.
Private evidence and exact task-only patch: `/tmp/twin-context-fix.HN2LgX` (`manifest.json`, `task-only.patch`).
Pointer: `/tmp/twin-context-fix-current.txt`.

Stake: author implementation and self-review, not independent acceptance.

## Changes

### 1. Shared usable-usage selection

`packages/coding-agent/src/core/compaction/compaction.ts`

- Zero/missing terminal usage no longer replaces a usable positive baseline.
- Non-finite, negative, fractional or unsafe token fields are refused as measurements.
- Positive usage components remain usable when `totalTokens` is zero.
- Aborted/error messages remain excluded from measurement selection.
- Message selection respects the latest compaction-summary boundary. Retained pre-compaction messages are identified by their timestamps and cannot resurrect stale usage merely because they appear after the summary in the rebuilt array.
- Entry-based usage lookup stops at the latest compaction entry.
- Unmeasured trailing visible content still contributes estimates. Counts are not simply frozen at the old baseline.

The same estimator serves pressure guards and session display. This closes the reproduced 0/2-token underestimate rather than only masking the footer.

### 2. Honest post-compaction reporting and cache keys

`packages/coding-agent/src/core/agent-session.ts`

- The session display reuses the shared selector instead of stopping its own search at the latest successful-looking zero-usage completion.
- With no usable post-compaction measurement, `tokens` and `percent` remain null. Unknown is not turned into zero or a stale pre-compaction count.
- Cached usage is keyed by active model reference and context-window value in addition to the existing time bound. Same-model metadata reselection immediately invalidates the old denominator.
- Scoped model views/cycling resolve through current registry metadata; retained scope objects are not treated as permanent metadata authority.

`InteractiveMode.getModelCandidates()` now refreshes the registry before the scoped-model path too. This is an explicit selection/discovery path, not automatic background rewriting of an active session's budget. It does not change the provider's actual capacity.

Direct `setModel` still honors explicitly supplied model objects. An initial implementation re-resolved every incoming object, but the existing external-registry override regression correctly caught that it would discard an intentional override. That behavior was removed; the narrower scoped-selection fix passed the original contract.

### 3. Accounting provenance

`packages/coding-agent/src/core/extensions/types.ts`, `packages/coding-agent/src/modes/interactive/interactive-mode.ts`

Optional `ContextUsage.source` distinguishes `usage-plus-estimate`, `estimated`, and `unknown`. `/session` explains the source of the count in an additional accounting line. Existing callers can continue to use the original fields; the compact footer remains unchanged.

`usage-plus-estimate` is deliberately not called exact/current backend measurement: tools, injected request material, images and retained reasoning content can make message-level estimates incomplete. This patch does not pretend to tokenize an uncaptured complete request.

## Reproduction and tests

New `context-usage-validity.test.ts`: **20 cases**, including zero/missing/corrupt usage, valid component fallback, aborted/error exclusion, multiple compaction boundaries, invalid timestamps, retained recent messages, trailing-content accounting, pressure checks, unknown state, cached denominator changes and scoped registry refresh.

The existing Sol override regression is strengthened to require updated context metadata **inside** the 500 ms usage-cache interval instead of waiting for expiry. Its explicit caller-supplied override contract remains tested.

- Final new regression suite against unpatched HEAD source: **16 failures / 4 passes**.
- Same suite against patched source: **20 passes**.
- Earlier fixture failures included an incorrect test call to a nonexistent Agent method; that fixture was corrected before the final before/after control. Do not count those setup failures as proof of a product defect.

Private recorded-session replay uses the frozen audit prefix without executing its messages or decoding/printing its thinking signatures:

| Point | Patched estimate/display |
| --- | --- |
| Immediately after real compaction | No usable usage baseline; display unknown |
| Before zero-usage completion | 221,328 |
| Zero-usage completion | **221,328**, not 0 |
| User `continue` | **221,330**, not 2 |
| Next measured response | 224,234 |
| Following SVG result and aborted attempt | 224,331 |

The original complete provider requests are not available; these are last-valid-usage-plus-message estimates, not reconstructed exact backend tokenization.

## Verification

| Check | Result |
| --- | --- |
| Isolated HEAD-derived coding-agent full suite | **90 files / 758 tests pass** |
| Working checkout coding-agent full suite, serial and alone | **113 files / 1,113 tests pass** |
| Candidate AI full suite | **5 files / 41 tests pass** |
| Candidate agent full suite | **6 files / 27 tests pass** |
| Working root tsc | Pass |
| Candidate root tsgo | Pass |
| Candidate strict affected closure | Pass |
| Compaction implementation and two touched test files, warnings-as-errors lint | **3 files clean** |
| Whole touched-file lint, before versus after | Same **10 errors / 39 warnings / 1 info** inherited in large session/types/UI files; no added diagnostics |
| Exact six-path task patch against fresh HEAD archive | Applies; replay matches candidate bytes |
| Private recorded-session replay under Vitest | Pass; no network events beyond guard initialization |

The larger workspace has unrelated tests/features absent from HEAD. These suite counts are intentionally separate. Both environments reuse installed dependencies; the isolated candidate resolves tokenizer 1.0.21 through the prior private offline fixture. This is not a complete fresh workspace install certification.

One final working run performed alongside candidate/compiler checks timed out in the **unchanged** grinding-image crop test at its existing 5-second limit. A subsequent complete working run, serial and alone, passed all 1,113 cases. The failing log is retained; no test or timeout was weakened. Contention is a plausible explanation, not a proved universal cause.

An initial direct `tsx` replay completed its assertions but exited 43 because the private guard rejected three socket-connect attempts. Their destinations were not captured, so this is not labeled a verified external/provider call or an established loader-IPC cause. Replay was moved to the already-used Vitest source harness, where it passed without denied/allowed network operations. Both logs remain inspectable. The Node guard is not an OS/native/subprocess sandbox.

## Abort boundary and activation

The screenshot's `Operation aborted` is not proved to be a context-overflow error. The inspected Codex path distinguishes `aborted` by the request signal state. The available records do not identify who signaled cancellation. Changing models leaves the shared harness, session, tools and cancellation path in place; that observation does not uniquely implicate either model.

This patch neither suppresses cancellation nor retries a cancelled request. Privacy-minimized cancellation/terminal-event diagnostics and any live reproduction remain separate follow-up work. Complete request-component metering is likewise deferred; it should not be invented from character counts.

The existing 500k override remains scoped to **openai-codex/gpt-6.1-sol**, not **gpt-6-sol**. No automatic global override or live mid-turn model replacement was introduced. After a separately authorized runtime rebuild/publication and fresh process/resume, explicitly choose the intended model and inspect `/session`; confirm the denominator rather than assuming metadata activation.

## Preservation

The task captured 1,361 pre-existing files. **1,356 remain unchanged; five expected existing source/test paths changed.** One new regression file was created. This report and the subsequent delivery receipt are additional artifacts.

The `extensions/types.ts` working file already contained unrelated schema-dialect changes. The task-only patch is extracted from its retained before-copy and excludes that work. Do not stage whole mixed files later. Personal config hashes are compared to this task's baseline, not an older audit baseline; captured emitted runtime files remain unchanged. Git HEAD and index remain unchanged and empty respectively.

**Next reasonable move:** separately authorize the runtime rebuild/publication and activation step. Until then the running TUI still uses its old emitted code. Do not present the source tests as a live symptom fix or as evidence that backend capacity increased.
