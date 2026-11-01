# Plan lifecycle and horizontal field — source integrated, scoped runtime published

2026-11-01. Chief approved live integration of the Indexing → Tilling → Indexing → Weaving study and its 250 ms completion handoff.

**Subsequent source/Git review:** see [the precommit audit](plan-live-precommit-audit-2026-11-01.md) for the task-only candidate, explicit rendering prerequisites, fresh full-suite results, and draft-PR boundary. The runtime publication and test counts below describe the earlier shared-workspace integration, not the later clean-base candidate.

## Delivered behavior

- The first Indexing pass scans top-to-bottom; the second scans left-to-right. Tilling and Weaving use the same stable point field. The native geometry is checked against the authored HTML at phase and handoff samples.
- The field occupies a fixed lower-page footprint above the action row, up to 76 columns by six terminal rows. It does not replace the generic Working animation elsewhere.
- Plan review eligibility is independent of message completion and text drying. A structured `message_end`, including `toolUse`, no longer enables approve/edit/revise/comment during the active run.
- A detached idle continuation checks the run token and terminal outcome. Successful settlement enables review; abort/error/length outcomes retain an unfinished draft. Close/reopen does not promote an interrupted draft. A stale completion cannot settle a newer run.
- Completion freezes and fades/settles the field over 250 ms while `Ready for review` and review keys appear immediately. Interruption skips the success gesture; restart cancels an old exit.
- Core approval rejects busy runs and empty bodies before recording a judgment. This is a narrow defense, not a new security sandbox or a universal semantic-completeness validator.
- `m` pauses/resumes the field while it is active. `TWIN_SPARROW_REDUCED_MOTION=1` keeps it static and skips its exit; this is an explicit terminal setting, not automatic detection of a desktop accessibility preference. The package `.env.example` documents it without claiming that file is loaded automatically.
- The graphic uses the existing owned, one-row iTerm2 image transport. Unsupported image protocols, non-truecolor themes or invalid cell geometry keep text status and review gating without the graphic. Kitty-specific rendering was not added.

## Files and boundaries

| File | Change |
|---|---|
| `packages/coding-agent/src/modes/interactive/plan-review-lifecycle.ts` | Run token and explicit review phases |
| `.../components/planning-field.ts` | Approved geometry, bounded clock state, raster strips and finite exit |
| `.../components/plan-aperture.ts` | Controller-owned eligibility, lower footprint, shared card timer, pause/fallback |
| `.../interactive-mode.ts` | Lifecycle wiring, idle settlement, interrupted reopening and approval guard |
| `packages/coding-agent/src/core/agent-session.ts` | Busy/empty approval rejection only |
| `packages/tui/src/live-activity-image.ts`, `index.ts` | Explicit Plan-strip ownership name/helper and export |
| `packages/coding-agent/test/plan-review-lifecycle.test.ts` | 15 lifecycle, geometry, transport and control tests |
| `packages/coding-agent/test/plan-native-frame.test.ts` | Actual TUI emitter with a capture terminal: field retirement and no global clear during handoff |
| `packages/coding-agent/test/footer-presentation.test.ts` | Existing approval-gate fixture now supplies a settled Plan lifecycle |

The frame test is a terminal-protocol test, not a native compositor or physical keyboard test. The compiled raster [contact sheet](plan-live-integration-2026-11-01-evidence/terminal-field-contact-sheet.png) is also not a screenshot of a real running Plan turn.

The original audit's separate document-identity and durable-comment findings remain. This integration does not replace heuristic message capture with a durable selected-artifact protocol, persist review comments, or implement complete cross-session draft recovery. The earlier characterization probes in `docs/architecture/plan-mode-audit-2026-11-01-evidence/lifecycle.test.ts` describe the old defects; they are historical evidence, not the acceptance suite for the repair.

## Verification

| Gate | Result |
|---|---|
| Root `tsgo --noEmit` | Pass |
| Strict ES2022 checks of the two new production modules | Pass |
| Biome checks of new owned modules/tests | Pass |
| Full coding-agent source run, four workers | **1,536 pass, 4 fail, 1 skip** across 145 files |
| Exact pre-task-source control for the remaining failure files | Same four named failures reproduced |
| Other six workspace suites | **254 pass** |
| Staged compiled runtime, Plan/TUI/input/image group | **9 files / 131 pass** |
| Published workspace runtime, same group | **9 files / 131 pass** |
| Direct Node import of staged InteractiveMode/AgentSession | Pass |
| Fresh CLI `--version` | `0.65.0` |

Remaining baseline failures: Grinding gutter padding; research-skill candidate-version expectation; terminal-line diagnostic at 80 and 160 columns. Six golden-frame failures seen in an earlier run were not present in the final run or its contemporaneous pre-task control; no snapshot was edited by this task. A routing concurrency test timed out under an earlier combined run, passed alone, and passed in the final complete source run. Do not report the whole repository as green.

The initial fixture-only failure in the footer test was fixed by providing the new settled lifecycle; the native status-wiring test was preserved by keeping the existing status report first in the `agent_start` branch. No unrelated production behavior was changed to hide test failures.

**Test side effect:** the repository's existing codex-shim `pretest` script invokes its local build. That ran as part of the six-workspace test command. It was not part of the 24-output Plan publication, and no shim hook, application, or session was restarted. No dependency installation or real model request was performed.

See [test-summary.txt](plan-live-integration-2026-11-01-evidence/test-summary.txt), [runtime-publication.json](plan-live-integration-2026-11-01-evidence/runtime-publication.json) and [compiled-render-probe.json](plan-live-integration-2026-11-01-evidence/compiled-render-probe.json).

## Runtime publication scope

A full rebuild would have activated unrelated pending routing source. Instead:

1. Each changed Plan member's **pre-task emitted AST matched the installed runtime member**.
2. Those members were emitted into an isolated copy of the existing runtime; 474 unrelated InteractiveMode members and 242 unrelated AgentSession members were retained. Only the added lifecycle import and private implementation were introduced. Existing public declaration contracts for those two classes were preserved.
3. The other existing changed modules matched their installed pre-task AST in full, so they were emitted normally; the two new modules were emitted with declarations. Source maps for the qualified-member projection embed its generated compatibility input, not a false claim that the whole current source file was published.
4. The staged runtime was tested against the existing dependencies. Its missing parent-level `js-tiktoken` lookup was linked read-only to the already installed package for isolation; nothing was installed.
5. Exactly **24 Plan/TUI JS/declaration/map outputs** were explicitly published with pre-write hash checks and backups. **1,601 other outputs** in the coding-agent/TUI dist trees were hash-verified unchanged during publication.
6. A final freshness check of Coms/138–139 found three companion-owned routing-display lines added concurrently inside the same `handleEvent` member. Whole-member projection had included them. They were removed from the Plan runtime projection, **left intact in source**, and both staged and published 131-test gates were rerun successfully. `scopeCorrection` in the publication receipt retains the intermediate and corrected hashes. The correction changed only the interactive JS/map; all other outputs were checked unchanged. This is why member-level baseline matching alone is not sufficient ownership proof when two tasks touch the same method.

The routing publication must compose onto the corrected Plan runtime rather than overwrite it with a pre-Plan whole module. Original rollback backups must also be hash-guarded; do not restore them over a later companion publication.

This is a deliberately scoped compatibility publication, not a full monorepo release or activation of the pending routing v2 work. Publication uses dependency-first, per-file replacement, not an atomic package-directory swap. The receipt records exact hashes and the backup location. Existing modules already loaded in a running process do not hot-reload.

Private reconstruction/rollback workspace: `/var/folders/fg/41nnqq515td4lj4c4b26m6580000gn/T/plan-live-integration-ohi_9nly`; pointer: `/tmp/plan-live-integration-current.txt`. The temporary workspace is not a durable deployment store; retain its backup if a later rollback may be needed.

## Rendering budget and remaining acceptance

The native field is capped at a 50 ms sampling cadence (20 Hz), rather than the browser study's approximately 30 Hz. One card timer drives ink and field updates; the field itself owns no timer. Theme text ink is used, with transparent antialiased PNG strips and an explicitly recognized transport name. Disposal stops the card timer; successful handoff retires the image rows through ordinary row replacement rather than a full-screen clear.

A 60-frame compiled render probe measured median ~1.83 ms, p95 ~2.62 ms and maximum ~6.83 ms for raster/frame construction on this machine. Mean image-row output was ~15.2 KB per sampled full field, maximum ~21.1 KB; differential output may omit unchanged rows, but actual terminal bandwidth was not profiled. These figures do not establish native GPU performance, input latency or perceived smoothness.

**To observe the integration:** start a fresh workspace TUI process on the supported image host and open a real Plan turn. The current conversation/session was not restarted. Native visual/input acceptance remains outstanding; no claim is made that the already-running process has adopted the new modules.

Stake: sole author implementation and verification. No independent peer approval, native host replacement, settings migration, commit or push.
