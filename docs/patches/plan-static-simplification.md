# Plan — plain document, no motion

Status: source implementation and scoped local-runtime publication complete. A fresh TUI process is required; the active session was not restarted or hot-reloaded. Chief's latest instruction supersedes the approved mascot/Indexing/Tilling/Weaving direction and its earlier receipts; those remain historical evidence, not the current UI contract.

## Contract

- Show the Folio document directly, including the live read-only draft; no separate preparation scene or draft-toggle detour.
- Static Planning status while the run is active/settling. Keep successful-idle readiness, approval guards, retained interrupted/failed drafts, Stop and Close.
- Remove the Plan field, mascot, Cycling mark, phase legend, fade-out, pause control and all Plan-owned frame/text-drying timers.
- Keep normal content-driven updates, explicit scrolling, margin navigation, editing/commenting once eligible, and other features' image/raster infrastructure.

Chosen: remove the renderer and its clock entirely. Rejected: permanently pause/reduce motion, which would leave the illustration, its controls and unnecessary image path in place. Tradeoff: no decorative activity cue; the live document and lifecycle status carry the state.

## Implementation and verification

`plan-aperture.ts` now renders the Folio page directly. The obsolete `planning-field.ts` source and its four emitted outputs are removed, not paused or hidden. Generic solid-raster coverage was retained in `activity-solid-raster.test.ts`; shared raster/image infrastructure and startup art were not changed.

`plan-static.test.ts` reproduced both old-contract failures before the change (text-only draft detour and image-capable image emission). A subsequent live-scroll regression exposed the leftover preparation-only scroll guard; that was removed before publication. Static frame/color, zero card-owned animation timers, live scrolling without forced tail-follow, Escape/Close, Stop/abort failure, late-event fencing and review eligibility are covered.

| Check | Result |
|---|---|
| Focused source, seven files | **90 passed** |
| Private composed runtime, seven files | **90 passed** |
| Published runtime, seven files in a fresh test process | **90 passed** |
| Repository `tsgo --noEmit` | **Passed** |
| Changed test files, strict Biome | **Passed** |
| Existing card lint | Same five non-null-assertion warnings in AST-identical helpers |
| Controlled full coding-agent source | **1,630 passed / 5 failed / 1 skipped** |
| Pre-change controls | The same five failures reproduced with task-start Plan source |
| Fresh staged and installed CLI imports | **0.65.0** |

The five existing failures are Aurelian stop-wiring source shape, standalone Grinding gutter placement, research-skill candidate version, and the startup diagnostic at 80 and 160 columns. One parallel attempt additionally failed an MCP progress timing case; it passed in the controlled full run. A standalone TUI-suite attempt found no tests; the real TUI transport and owned-image repaint checks are in the seven-file coding-agent cohort. No whole-repository-green claim.

## Runtime and preservation boundary

Four Plan card outputs were replaced and four obsolete motion-module outputs removed. All **1,625 unowned runtime outputs** were byte-identical around publication. The publisher checked task-start installed ASTs, tested a private runtime candidate, guarded source/output identities, used per-file atomic replacement and conditional rollback, and rejected unowned imports of the deleted motion module. This is not batch-atomic activation or hot reload.

Shared HEAD and staged index stayed unchanged. The implementation/runtime step performed no commit, push, dependency installation, broad rebuild or active-session restart. Other source/runtime work was not absorbed or reverted. Normal content-driven rendering/coalescing remains; this cut removes the card's animation clock, not network or input scheduling elsewhere.

Self-verification by the implementation author; no independent approval or physical terminal acceptance claimed. The inherited 16-row minimum and other features' motion remain out of scope. Source identities, test logs and publication details are in [the evidence directory](plan-static-simplification-evidence/) and [verification record](plan-static-simplification-evidence/verification.json).

## Commit qualification

Chief subsequently authorized commit and push. The exact removal was reconstructed in an isolated worktree on previous Plan commit `6bea6a1`; all six task-start source/test files matched that commit byte-for-byte. Uncommitted main-tree work was not copied or merged.

The clean candidate passed **1,219 tests across 140 files in six source workspaces**, repository typechecking and strict changed-test lint. This is separate from the prior shared-checkout results above, whose five existing failures remain out of scope. `verification.json` preserves the pre-commit implementation snapshot; its Git fields describe that earlier step. See [commit verification](plan-static-simplification-evidence/commit-verification.json) for commands, results and log digests. Raw test logs remain local and are excluded from Git.

The old full mascot-integration receipt remains local historical material and is not introduced by this commit. Generated runtime files, correspondence and unrelated working changes are excluded. No package installation, runtime rebuild, active-session restart or merge into the shared working branch is part of Git publication.
