# Context usage fix — scoped runtime publication

## Disposition

Chief authorized the scoped rebuild/publication and fresh-resume verification after the source patch. The reviewed fix is now installed in emitted runtime files. **Fresh offline process acceptance and 48 installed-runtime focused tests pass. The original interactive TUI was not restarted.**

The live activation boundary is explicit: the app switched from the affected `reverse-engineer`/`rea` tab back to the current Twin-Sparrow tab between inspection and a read-only `/session` action. No quit, kill, restart or user prompt was sent. Rather than risk terminating the wrong session, live activation was stopped at that boundary.

Private evidence: `/tmp/twin-context-publish.M4IgNl`; pointer `/tmp/twin-context-publish-current.txt`.
Source patch: `docs/patches/context-usage-validity-fix.md`.
Stake: author build/publication verification; no independent acceptance or live backend trial.

## Build and bounded assembly

- Built coding-agent TypeScript in a private mirrored workspace with `tsgo`, existing build config and `--noEmitOnError`.
- The initial isolated build could not resolve `js-tiktoken`. Reused the existing home-directory installation through a private package-local link; no dependency installation or upgrade occurred. This is the running checkout's dependency environment, not a complete clean install.
- Built the four affected modules from the pre-patch source as a control. **All 16 corresponding installed JS/declaration/map artifacts matched byte-for-byte.** This rules out unrelated pre-existing source/runtime drift for the selected modules under this compiler setup.
- Reassembled preserved installed outputs with only the patch's generated artifacts. Only **12 artifacts changed**, across compaction, agent-session, extension types and interactive mode; four other artifacts emitted identical bytes and were not replaced.
- Preserved all unrelated emitted modules, themes, native assets and Draw outputs. No root build, Draw asset regeneration or output deletion.
- Published via hash-guarded per-file atomic replacement with original modes and rollback backups. This is not a cross-file atomic swap. Before hashes were rechecked before replacement, after hashes afterward.

The source/manifest hashes match the previously tested source patch. Publication does not change or commit its source files.

## Acceptance

| Check | Result |
| --- | --- |
| Private after-patch TypeScript build | Pass |
| Pre-patch emission versus installed control | **16/16 byte-identical** |
| Staged emitted runtime focused suites | **6 files / 48 tests pass** |
| Installed emitted runtime focused suites | **6 files / 48 tests pass** |
| Fresh Node process importing staged emitted JS | Pass |
| Fresh Node process importing installed emitted JS | Pass |
| Private copy of recorded session opened through SessionManager | **120 messages rehydrated; copy bytes unchanged** |
| Fresh registry with user override | Sol 6.1 **500,000**; Sol 6 **272,000** |
| Replayed zero-usage completion and continue | **221,328 → 221,330**, not 0/2 |
| Real compaction boundary with no fresh usage | Remains unknown |
| Later measured response | 224,234 |
| Immediate model/budget switch | New denominator visible without waiting for cache expiry |

The focused suites cover context validity, caching, compaction circuit breaking, compaction context construction, Sol override contracts and footer behavior. Resolver receipts show emitted `/dist/` modules, not source-loader substitution.

Fresh-resume testing opened an unchanged **private copy of the audit snapshot**, not the original live file. It verifies session rehydration and installed code behavior, not the original interactive process's active module set. Request execution was not started. The private Node network guard journals show no denied network events; the guard is bounded instrumentation, not an OS/native/subprocess sandbox.

## Live UI inspection boundary

Used local Computer Use to inspect the 2O41 window and select the `rea` sidebar entry. The viewport showed the corresponding reverse-engineer transcript, prior `Operation aborted`, `? ctx`, gpt-6.1-sol and a `working` status. That did not establish a safely idle target.

The subsequent read-only `/session` action returned the Twin-Sparrow window, and readback showed the current task's session information. Target continuity was therefore not trustworthy enough for `/quit`. No live restart was attempted. Do not describe the private-copy test as activation of the affected TUI.

## Preservation and rollback

Captured **1,825 files**: **1,813 unchanged**, precisely the **12 authorized runtime artifacts changed**. Source/test files, captured personal models/settings/MCP configuration, file modes, Git HEAD and the empty real index remain unchanged. The affected original session file was not programmatically opened or rewritten for resume testing. No commit, push, PR operation, live model request, capacity increase or new automatic retry.

`publication-candidate.json` and `publication-receipt.json` enumerate exact paths and before/after hashes. Backups are in the private evidence `backup/` tree. Rollback must first check that installed bytes still match the recorded published hashes, then restore only those paths and modes; never restore the whole working checkout or personal config.

The source patch's inherited lint/release limitations and unresolved `Operation aborted` cause remain unchanged. Publication does not establish backend acceptance above an earlier budget, fix cancellation, or make the 500k override apply to gpt-6-sol.

## Activate in the intended session

When the affected session is idle, quit **that session** with `/quit`, then resume it from its own shell:

```bash
cd /Users/lesz/Developer/reverse-engineer
twin-sparrow --resume 6d956537-8db8-43d8-8b13-6e9eb7cad640
```

Do not start a second writer against the same session while the old process is active. A fresh process is needed to load changed JavaScript; ordinary resource/model reload does not prove code replacement in an already-running Node process.

After resuming, use `/session`. The new **Context accounting** line confirms the updated renderer path. Select `openai-codex/gpt-6.1-sol` through the existing picker if the intended budget is the scoped 500k override; `gpt-6-sol` legitimately remains a different 272k model in this configuration. Confirm the actual denominator before interpreting percentages. No test message is required just to inspect these local diagnostics.
