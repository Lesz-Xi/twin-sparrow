# Ctrl+O — quiet work lists, effects, and runtime qualification

**2026-11-02.** Chief authorized direct integration, then runtime rebuild, commit, and push. This document records the bounded precommit result. Commit/push identity is recorded separately after publication; the verified tree does not pretend to contain its own future commit hash.

## What the operator gets

Ctrl+O leads with an approved plan's unfinished steps or an explicitly declared companion list. Own lists are labelled `own list`; approved steps are labelled `approved plan`. A completion mark is the companion's claim, never proof that checks passed or permission to execute an approved plan.

- One short step per row, one progress count, emphasis on the current step.
- Captured Changed/Checked/Read/Ran receipts open only with Enter; another Enter on a receipt uses the existing result reader. A new active step does not open receipts automatically.
- Failed checks/commands remain visible on completed steps, in collapsed live state, and in the header when their row is off-screen. Very narrow views prioritize a failure marker over a navigation hint.
- One small footer: `↑↓ select · Enter details · Esc`, shortened for narrow terminals.
- No declared list means the retained operations index, not fabricated tasks. Its presentation now uses filename/purpose rows, commands behind Enter, a compact count/failure alert, and one small footer. Pinning, latest-group selection, failed-item navigation, original tool IDs, mouse hit testing, remapped toggles, and composer drafts remain intact.

The core change adds separate schema-1 own-list events without changing legacy digest-bound events. Newer human approval wins, with approval winning timestamp ties; an unfinished approved plan cannot be replaced by an own list. Attribution follows assistant tool-call order, not tool-result arrival. Latest completed checks determine their outcome; `git diff` and `git status` are executions, not checks. Writes do not invent diff counts. Unassigned work remains separately inspectable, and superseded-list effects are not relabelled as new work. No `p` promotion or implicit list reset was introduced.

## Publication boundary

The shared checkout was deliberately **not** the commit candidate. The locked scratch candidate starts from `fa9a30b` on `feat/tui-folio-quiet` and contains only the 20 source/test files in the [candidate manifest](ctrl-o-shipping-evidence/candidate.json), this document, the manifest, and its [source verification configuration](ctrl-o-shipping-evidence/source-tests.config.mts).

Three mixed source modules received only their task-owned member/import/helper deltas. The mixed `tool-operation-row.test.ts` contributes only the four owned classifier cases; unrelated catalog/fetch presentation tests remain local. The public sanitizer export is reused instead of requiring an uncommitted helper file. The disk-session frame test selects a real persistent manager through a one-use factory spy during harness construction; persistence and replay themselves remain real, and no uncommitted test-harness option is required.

Unrelated source, tests, routing/provider changes, skills, personal material, archives, local runtime state, `node_modules`, and `dist` are excluded. Historical shared-source/runtime receipts and raw logs remain local observations, not the committed source-identity manifest. Existing working files are not reset or replaced to manufacture the candidate.

## Verified clean candidate

All six workspaces with test suites were checked against candidate-local source aliases, not the dirty checkout's installed workspace implementations:

| Workspace | Files | Passed |
| --- | ---: | ---: |
| coding-agent | 121 | 1,177 |
| ai | 5 | 41 |
| agent | 6 | 27 |
| conversation-kernel | 12 | 67 |
| voice-host-gateway | 6 | 35 |
| ana-gateway | 1 | 15 |
| **Total** | **151** | **1,362** |

- Candidate root strict typecheck: passed.
- Strict Biome: 17 source/test files plus the verification config passed. Three mixed source files retain precisely their committed baseline diagnostics, with no added diagnostic fingerprints: AgentSession 0 errors/13 warnings; ToolExecution 0/25; InteractiveMode 9/5. This is not a whole-repository Biome-green claim.
- The cached `js-tiktoken` 1.0.21 archive matches the committed lockfile SHA-512 integrity; all 32 extracted regular files were compared. No network fetch or package installation was used for dependencies.
- Both ordinary and remapped Ctrl+O paths preserve captured-result identity and never submit a composer draft. Duplicate-row hit testing, held-list completion, narrow widths, unassigned failures, hidden failures, and passing-retry behavior have regression coverage.

The shared checkout's earlier complete source suite had two inherited failures. They are not skipped or repaired here: those unrelated uncommitted tests/assets are not in the clean candidate. Every candidate suite is run in full, with no test exclusions introduced by this change.

## Runtime rebuild

A broad dirty-source build was avoided. The existing installed modules were matched against the pre-quiet source ASTs before emitting the two UI modules. Six unique runtime files were refreshed, with **1,891 other installed outputs byte-identical**. A later import-only portability repair requalified and refreshed only `plan-todo.js` and its map, preserving the other 1,895 outputs. Public declarations did not change in that second phase.

- Final staged compiled-runtime cohort: **21 files / 337 tests passed**.
- Final actual installed-runtime cohort: **21 files / 337 tests passed**.
- Workspace implementation-source fallback in those runtime runs: **0**, enforced by a rejecting resolver.
- Strict compiled public-API probes passed in stage and installed contexts (`skipLibCheck` enabled for dependency declarations).
- Actual global launcher resolves to this checkout and reports `0.65.0`; this feature does not bump the package version.
- Quiet Todo, disclosed receipts, and no-list index render through the real TUI/headless xterm at 160/100/60 columns: nine frames, no overflow. Fixtures are synthetic, not live-model or physical-terminal acceptance.
- Per-file atomic publication and guarded rollback were exercised on disposable mirrors, including preserving a simulated later writer. Publication is not a batch-atomic activation claim.
- The installed runtime's existing tokenizer 1.0.20 was reused. Its mismatch with the lockfile was not repaired by installation; clean candidate checks independently use the verified locked 1.0.21 cache.

Raw outputs, before-images, phase receipts, resolver audits, hashes, and rollback scripts live in the private task directory recorded in the local receipts. Temporary paths are not durable publication storage. No unchanged installed source maps were rewritten merely to silence warnings from relocating the private stage; actual installed runs produced no missing-source warnings.

### Counterevidence retained

The initial candidate checks exposed real portability/scope gaps: an uncommitted sanitizer dependency, an uncommitted harness option, and unrelated tests copied from a mixed file. Those dependencies were removed or properly isolated; assertions were not weakened. An initial verification setup lacked the conversation-kernel source alias; the source-only config now resolves all required workspaces locally. Biome's stdin mode returned source rather than JSON, so baseline diagnostics were obtained from temporary same-directory before-files, which were removed. All final checks use the corrected configuration and frozen candidate.

## Reproduce and activate

With dependencies available, run from the repository root:

```sh
node_modules/.bin/tsgo --noEmit
env -u AURELIAN_EMBEDDED_TERMINAL -u AURELIAN_EVENT_BRIDGE -u AURELIAN_TERMINAL_IMAGES \
  node_modules/.bin/vitest run \
  --config docs/architecture/ctrl-o-shipping-evidence/source-tests.config.mts --maxWorkers=4
for workspace in ai agent conversation-kernel voice-host-gateway ana-gateway; do
  CTRL_O_TEST_WORKSPACE="$workspace" node_modules/.bin/vitest run \
    --config docs/architecture/ctrl-o-shipping-evidence/source-tests.config.mts --maxWorkers=4
done
```

**Quit and relaunch the TUI process to load the already rebuilt runtime.** Opening another conversation in the same process does not reload its modules. No active process was restarted.

Rollback must first match the current output hashes in the latest local phase receipt. Reverse the import-only refresh before the earlier quiet-layout phase; never overwrite a later writer. Git publication uses an ordinary fast-forward push to the existing branch, never a force push. No package release, dependency installation, settings change, or independent/human acceptance is implied.

**Review:** author implementation and self-review, stake declared. The isolated tree, test gates, scope comparisons, and reproducible commands are evidence; they are not an independent approval or physical-terminal certification.
