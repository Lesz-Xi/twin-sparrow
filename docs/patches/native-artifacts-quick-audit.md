# Native artifacts: quick pre-commit audit

## Verdict and scope

**The bounded native source/static milestone is ready for a source commit after the fixes below. This is not approval of active HTML/JavaScript rendering or runtime publication.** Chief explicitly requested this audit, then commit and push.

Strict author audit: the same seat implemented and reviewed the feature; no independent reviewer verdict is claimed. Scope: native store/tool, SDK registration, source inspection/export, shelf, composer admission/acceptance, bundled `/artifact` skill, source-verification configuration and native regression/painted-frame evidence. Out of scope: unrelated routing, providers, computer-use, planning, session-library and mascot work in the shared dirty checkout; personal material; installed runtime/build/deployment; exhaustive adversarial or cross-platform certification.

## Findings, severity ordered

### High — SDK reconstruction discarded native read-only policy and store configuration — fixed

**Fact.** `createAgentSession` selected supplied built-ins by name and rebuilt their definitions. A read-only factory's `artifact` therefore became writable. A supplied `NativeArtifactStore` was also replaced by the SDK default. Two new synthetic-provider regressions failed before correction: one actually created a record in the read-only SDK session; the other observed the wrong store identity.

**Fix:** factory-owned, frozen configuration is retained by tool identity. SDK construction recovers the native read-only/store settings and passes them to the ordinary runtime registry. Producing session/entry provenance is still rebound from the actual `SessionManager`, not a caller's origin callback. Unknown copied/custom native tool objects in the built-in SDK option fail closed instead of silently losing their policy. Reload reconstructs the same read-only definition.

Commit-candidate references: `packages/coding-agent/src/core/tools/artifact.ts:169`, `packages/coding-agent/src/core/sdk.ts:418`, `packages/coding-agent/src/core/agent-session.ts:4615`. Tests: `native-artifacts-runtime.test.ts`, SDK read-only/reload and configured-store/provenance cases.

**Tradeoff:** this preserves native configuration without changing the generic SDK contract for every supplied tool. Native built-in options must use the supported factories; this is not an operating-system sandbox against trusted extensions.

### Medium — public TUI stop did not revoke the source inspector — fixed

**Fact from source inspection.** Graceful Ctrl-C shutdown awaited inspector closure, but public `InteractiveMode.stop()` did not. An embedding process could stop the TUI while leaving its loopback source listener/capabilities alive.

**Fix:** public stop revokes and closes the inspector and clears its owner reference. Host closure synchronously revokes pages, marks the host closed, and prevents an in-flight startup or subsequent open from repopulating capabilities. Closure failure gets an explicit diagnostic. A source read that resumes after stop/shutdown cannot create a new inspector. Regressions exercise public stop, closed-host reuse, concurrent startup/close and a deferred selector read.

Commit-candidate references: `packages/coding-agent/src/core/native-artifacts/preview.ts:100`, `packages/coding-agent/src/modes/interactive/interactive-mode.ts:13856`. Tests: `native-artifacts-flow.test.ts`.

### Medium — whole-file staging would include unrelated pending systems — avoided

**Fact.** The shared checkout contains extensive unrelated edits, including the same `AgentSession`, resource-loader and interactive-mode files. Passing tests in that tree was not sufficient evidence for an isolated commit.

**Action:** reconstruct only native integration hunks on base `63b50539afb8c6382434c9e38605be142f5b0023` in a detached worktree. Exclude Pinterest registration, companion routing v2, planning lifecycle, session-library integration, theme/mascot changes, unrelated tests, local handoffs and runtime state. The candidate's entire coding-agent source suite and full workspace tests pass. Commit uses that reviewed patch, not whole shared-file contents. Installed dependencies were borrowed locally; no installation or native CLI build was needed.

## Assumption register

| Assumption | Status | Boundary |
|---|---|---|
| Runtime provenance comes from the active session | Supported by real SDK/session dispatch regressions | Caller origin is not adopted by SDK rebinding |
| Read-only native policy survives SDK construction and reload | Supported after correction; failed beforehand | Not a blanket restriction on trusted custom extensions or shell tools |
| A pinned revision is not silently advanced | Supported by store, digest and submission tests | Same-user direct filesystem mutation is not an OS isolation claim |
| Private inspection closes through application lifecycle | Supported for tested shutdown/stop/startup-close paths | Not a browser-process or system-wide network certificate |
| Source aliases test this candidate rather than shared emitted JS | Supported by explicit workspace source aliases and `.js` → `.ts` resolution | Existing installed dependencies were reused |
| Real-font quality / active renderer / other OS behavior is accepted | Unknown; not claimed | Remains human or separately qualified work |

## Overclaim and maintainability checks

- The skill and documentation explicitly say **inert source inspection**, not interactive preview or a qualified script sandbox.
- Native records and reviewable-plan approvals remain separate. Save does not attach, execute, publish or promote durable memory.
- Normal queue/transcript acceptance, not preparation or provider success, owns source consumption. Failure before acceptance retains the draft/source; accepted data is not silently attached to a later draft.
- Store lease release moves the nonempty lease to its owner-specific path before deletion. Six rounds of separate OS-process contention exercise one save/one stale-head conflict; this is empirical coverage, not a formal concurrency proof.
- Residual maintainability costs: filesystem lease protocol, one acceptance callback, and native factory identity metadata require focused regressions. No new provider, attachment queue or authoritative shelf cache was introduced.

## Verification

On the isolated candidate:

- **1,059 tests / 111 files passed** with `vitest run --config packages/coding-agent/vitest.source.config.ts --maxWorkers=4` and workspace AI/agent/TUI source resolution.
- **1,244 full workspace tests passed**, six test-bearing workspaces, via `npm test`.
- Root `tsgo --noEmit` passed.
- New native modules/tests pass Biome. The shared-file check retains nine control-character-regex errors in the existing Aurelian control handler, which is byte-identical to base. Existing warnings are not presented as new-feature findings. No new formatter failures remain in the candidate.
- `git diff --check` and explicit patch/path review pass.
- The shared dirty working tree separately passes **117 focused tests** after the audit fixes. Its earlier three full-suite failures remain a separate cohort, not a failure waived in the isolated candidate.

Machine-readable counts and source identities: `native-artifacts-audit-evidence.json`. Raw logs, dependency symlinks and the detached verification worktree stay local. No assertion/golden was weakened to force passing tests. Painted frames are synthetic real-component evidence, not Chief's real-font acceptance.

## Publication boundary

The authorized Git publication is the reviewed native source/static change on `feat/tui-folio-quiet`. It does not rebuild, install or restart Twin-Sparrow, publish a package, open a real provider session, make a paid probe, or declare the unrelated dirty checkout release-ready. Active rendering and real-TUI acceptance remain open.
