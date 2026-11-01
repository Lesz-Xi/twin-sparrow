# Companion routing v2 — integrated into the main TUI and installed runtime

2026-11-01. Chief explicitly requested completion in the main Twin-Sparrow TUI after the source/runtime distinction was disclosed. Source implementation, installed runtime activation and Git publication are separate boundaries. Author implementation/self-review; no independent approval or default-branch merge is claimed.

## Delivered behavior

- Deliberate Curious remains Solaris-led for ordinary grammar edits. A manual reassertion takes effect at the next consumed input rather than relabeling a reply already in flight.
- Auto is opt-in, chooses one concrete work mode and exposes selected/effective work in the actual picker, command/status and footer. It grants no execution permissions or spend.
- Authored intent is separated from expanded skills and supporting extension text. Request preparation, prompt relation, extension getter and assistant metadata share one frozen decision; queueing does not mutate the in-flight response.
- Versioned session routing/control records cover branch/fork/compaction/retry recovery. Existing defaults are unchanged.
- Auto's effective mode now refreshes transcript presentation at UI event boundaries, not just its footer. A new regression first failed with Curious remaining active after Reading was consumed, then passed with the minimal display synchronization.

## Frame gate correction

The earlier six golden-frame failures were caused by inherited `AURELIAN_EMBEDDED_TERMINAL` / `AURELIAN_EVENT_BRIDGE` flags, not an established rendering regression. That isolation condition was already documented in Coms/135 and the composer-width report; the earlier routing audit missed it.

A neutral-host control passed **1,045 tests** without editing snapshots. The standalone golden fixtures now explicitly set their host profile and restore it after each case; two separate embedded/standalone Auto cases retain embedded coverage. With that fixture correction and the display regression, the exact task-only candidate passes **108 files / 1,048 tests**, with ambient host flags still inherited by the runner. No test is skipped and no golden frame was updated.

## Verification

| Gate | Result |
|---|---|
| Exact task-only coding-agent source candidate | **108 files / 1,048 pass** |
| Agent source suite | **7 files / 28 pass** |
| Candidate root TypeScript | Pass |
| Owned policy/generator/regression strict Biome check | Pass |
| Canonical/adapter generated-byte check | Pass |
| Initial composed emitted routing/TUI suite | **10 files / 152 pass** |
| Rebased emitted routing + existing Plan/TUI suite | **18 files / 275 pass** |
| Published installed runtime, same combined suite | **18 files / 275 pass** |
| Fresh global launcher metadata | `0.65.0`; resolves to the updated workspace `dist/cli.js` |
| Guarded publication/rollback probe | All **51 artifacts** forward-published and restored on a disposable mirror |

The runtime configuration resolves workspace execution to `/dist/` and rejects workspace `/src/*.ts` fallback. Module-load journals confirm **zero TypeScript runtime fallbacks** in final staged and installed runs. The first staging configuration was hardened for macOS `/tmp` and `/var` realpaths before relying on this claim. Once that guard was effective, the incomplete staging package exposed 15 missing-doctrine failures; copying the unchanged packaged doctrine resources corrected the fixture, not production assertions. Those earlier diagnostics remain in the private evidence directory.

The broader dirty working tree is not claimed green: the separately documented Grinding, research-skill and terminal-diagnostic baseline failures are outside this task-only commit. Candidate verification is deliberately distinguished from that broader tree.

## Fresh terminal-process acceptance

A real Node CLI was launched in a dedicated tmux terminal, first from the composed stage and then from the actual installed workspace path. A local faux provider supplied synthetic responses; model tools and ambient extension/skill discovery were disabled. A network-denial preload blocked TCP/fetch access. The successful fixture used an allowlisted environment and synthetic HOME/agent directory, not Chief's account/defaults.

Observed in the actual TUI:

1. Staged Curious grammar request: Solaris header, Curious effective work and matching decision ID.
2. Installed Auto reading request: Solaris header and `auto · reading focus`.
3. Installed Auto implementation request: Atoman header and `auto · ship focus`.
4. `/focus-mode status`: selected Auto, effective Ship, rationale and policy version 2.
5. A real SGR click on the footer opened the six-choice picker. Selecting Curious with the picker and submitting another grammar edit restored Solaris/Curious after Auto/Ship.

The installed run records **three completed synthetic provider responses**; prompt policy, extension decision and assistant stamp IDs agree in all three. Initial scripted grammar keystrokes during installed-process startup did not produce a logged call and are not counted. The later picker/manual-grammar case is verified. The earlier staged run independently records the initial Curious grammar case.

These are actual terminal-process/click-handler proofs, not a native Aurelian compositor/font certification, physical keyboard test, independent review or real-model voice-quality trial. Synthetic missing-skill warnings were expected because the fixture deliberately loaded no user skills. Background network attempts were denied, not silently counted as absent. The first scratch launch inherited host bootstrap variables; it was discarded, its copied bootstrap material removed without retaining credentials/history, and successful acceptance rerun with `env -i`. No personal bootstrap content is in committed evidence.

## Runtime publication and concurrent-work preservation

Private before/after compilation used the package `tsgo` compiler for AI, Agent and coding-agent, with no root/workspace build, dependency installation, asset regeneration or default/auth migration.

The first before-control reproduced **all 64 selected installed artifacts**. Before publication another authorized task updated four shared session/UI JS/map outputs for Plan lifecycle. The pre-write guard refused the routing publication with **zero writes**. That refusal was not bypassed.

The update was then rebased using a qualified class-member projection:

- Each routing-owned pre-task member matched its installed emitted AST before replacement. The overlapping UI event handler received only the effective-focus synchronization prelude, retaining its Plan lifecycle body.
- **226 unowned AgentSession members and 471 unowned InteractiveMode members** were preserved, including the busy/empty approval guards and Plan run lifecycle. Two obsolete focus helpers were removed after qualifying their original ASTs.
- Non-overlapping imports/members remained unchanged. Shared source files were not rolled back or overwritten to make the runtime match a stale snapshot.
- **20 unowned Plan runtime artifacts** remain byte-identical to that task's published receipt. The four shared outputs preserve Plan members and were retested with the Plan/TUI suite.
- Compatibility source maps embed their generated JavaScript input. They do not falsely claim that the entire newer, mixed working-tree TypeScript file was emitted.

Published exactly **51 routing runtime artifacts: 43 existing replacements and eight new policy/state outputs**. Thirteen selected artifacts were byte-identical and left alone. A fresh preservation baseline covered **2,413 source/runtime/configuration files**; only those 43 existing owned outputs changed, with **zero unexpected drift**. The eight new files were explicitly inventoried.

Publication is dependency-first, guarded per-file replacement with backups and fsync, **not an atomic cross-package swap**. No active TUI process was restarted. The already-running conversation retains its loaded code; a fresh launch loads the verified v2 runtime.

## Git boundary

Source publication is a task-only branch based on `3c273b2` / `feat/tui-folio-quiet`; unrelated dirty source, Plan changes, runtime artifacts, personal files and nested gitlinks are excluded. The main repository's default `main` branch is not automatically merged. The earlier request to commit/push and create a PR remains the authority for that separate action; exact branch/commit/PR results are recorded in the delivery message after completion.

## Evidence and rollback

- [Publication hashes, preservation, Plan-member proof and installed CLI receipt](companion-routing-v2-evidence/runtime-publication.json)
- [Final test summary](companion-routing-v2-evidence/main-integration-tests.txt)
- [Test-log identities](companion-routing-v2-evidence/main-integration-log-identities.json)
- [Installed Auto/Reading frame](companion-routing-v2-evidence/installed-auto-reading.txt)
- [Installed Auto/Ship frame](companion-routing-v2-evidence/installed-auto-ship.txt)
- [Actual footer-click picker](companion-routing-v2-evidence/installed-picker.txt)
- [Manual Curious reassertion frame](companion-routing-v2-evidence/installed-manual-reassert.txt)

Private reconstruction/backups: the path in `runtime-publication.json`; retained pointer `/tmp/twin-routing-main-publish-path`. Rollback is available through that workspace's `publish-runtime.py` with `ROLLBACK_ROUTING_RUNTIME=1`, only after checking the published hashes and any subsequent work. The guard refuses newer after-byte drift; do not restore the older pre-Plan checkpoint. The actual publication has not been rolled back.

All owned acceptance tmux sessions were closed after capture. No live model, paid retrieval, active-session restart, native-host replacement, independent review or automatic merge occurred.
