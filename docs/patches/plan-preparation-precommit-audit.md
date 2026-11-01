# Plan preparation — scoped precommit audit

> Historical audit of the mascot/Cycling implementation committed as `6bea6a1`. Chief subsequently requested its removal. See [Plan — plain document, no motion](plan-static-simplification.md) for the current UI; the findings and hashes below retain their original historical scope.

## Verdict

**Two low-severity defects reproduced and fixed. No remaining blocker was found in the bounded portable patch.** This is an author self-audit, not an independent approval or physical-terminal certification.

Task type: Audit · Mode: Strict · Claim ceiling: descriptive facts and bounded inference.

Goal: audit the approved mascot/Cycling Plan integration, preserve unrelated work, and publish a tested commit to the existing Plan branch. Artifacts: the nine source/test paths enumerated in `candidate-manifest.json`, immutable visual references and this audit's evidence. Out of scope: unrelated shared-checkout changes, provider/routing repairs, personal files, dependency installation, generated runtime commits and physical compositor acceptance.

## Findings and repairs

### Low — working-frame cache reused at the start of the success exit [Fact, fixed]

`packages/coding-agent/src/modes/interactive/components/planning-field.ts:379–384`

The normal frame and first frozen-exit frame could share the same elapsed/exit cache buckets. The first fade frame therefore reused the full-brightness working PNG instead of applying its exit opacity. This did not postpone review eligibility, but made the visual handoff inconsistent.

**Fix:** include the exit-state discriminator in the raster cache key. The regression checks that first-exit pixels differ from working pixels and that a new run restores its initial frame. It failed before the fix in both source and installed-runtime checks.

### Low — text-only fallback advertised an inactive Pause key [Fact, fixed]

`packages/coding-agent/src/modes/interactive/components/plan-aperture.ts:1458–1467`

The footer always listed Pause although the input handler enables it only for an active graphical motion surface. On unsupported hosts this was a dead affordance.

**Fix:** list motion Pause/Resume only when the existing motion-enabled state permits it. Draft inspection, Stop, Close and the approval explanation remain available. The regression failed before the fix in both source and installed-runtime checks.

## Ownership / portability attack [Fact]

The shared checkout is not the publication candidate. Copying its entire Interactive module or TUI index would absorb unrelated artifact/composer, routing and graphical-loader work.

The candidate starts at the existing remote Plan head `b792ff77335475ad1f44284d3fa3af88d29f5054`, with committed target-base `63b50539afb8c6382434c9e38605be142f5b0023` merged in before testing. This retains the already-published startup/greeting/frame-test changes without importing dirty working files.

The actual Plan delta contains:
- Plan aperture, planning geometry and backwards-compatible optional rectangle raster support;
- three qualified Interactive methods and the single cancellation-reset operation inside `handleEvent`;
- **one** TUI index type export, not the shared checkout's unrelated Dreaming/Grinding/startup exports;
- four behavior/raster/transport tests, plus immutable reference fixtures.

The pre-task versions of the full modules and three controller methods were compared with the clean Plan base before applying the delta. Existing formatting outside owned operations was retained. See `scope-projection.json`.

**Publication cut:** commit the coherent source/test patch, active/frozen references, a browser verification receipt and this audit's focused evidence. Do not publish the entire shared working snapshot, private historical logs/archives, runtime `dist`, local state or personal material. Earlier complete local integration observations remain local; they are not current committed-source identity manifests.

## Verification

All six workspaces that declare a test script were tested through candidate-local source aliases (not the dirty checkout's installed workspace modules):

| Workspace | Files | Passed |
|---|---:|---:|
| coding-agent | 109 | 1,048 |
| ai | 5 | 41 |
| agent | 6 | 27 |
| conversation-kernel | 12 | 67 |
| voice-host-gateway | 6 | 35 |
| ana-gateway | 1 | 15 |
| **Total** | **139** | **1,233** |

- Candidate repository strict typecheck: **pass**.
- Strict scoped Biome for seven source/test paths: **pass**. Existing mixed-file diagnostics remain **5 → 5** (aperture) and **16 → 16** (Interactive), with no additions.
- Shared source focused checks: **75 pass**. Fresh installed-runtime regression cohort after the audit fixes: **15 files / 262 pass**.
- Both new regressions failed against the pre-fix source and installed runtime, then passed after repair; the failing probes are retained.
- The locked `js-tiktoken` **1.0.21** cache was checked against its lockfile SHA-512 archive integrity and **32 extracted regular files**, then reused only for candidate resolution. No network fetch or package installation. The shared runtime's ancestor resolution was not changed.
- Eight existing runtime outputs for the two repaired modules were refreshed with baseline-AST and tested-source identity guards; **1,625 other outputs stayed byte-identical**. No active process was restarted.

Evidence is under `docs/patches/plan-preparation-precommit-audit-evidence/`. The workspace source config and recorded commands make the clean source checks reproducible after dependencies are available; cached dependency paths are verification context, not a new project dependency convention.

## Assumptions and remaining boundaries

| Assumption | Status | Consequence |
|---|---|---|
| Existing Plan branch is the correct publication target | Supported by the task arc and remote-head readback | Extend it without a force push or moving the shared working branch |
| Owned changes can be isolated from the dirty checkout | Supported by base/member comparisons and clean tests | Do not stage entire mixed working files |
| Generated motion is illustrative, not progress or approval | Supported by code, guards and tests | Ready remains distinct from correctness and approval |
| Automated image/transport tests establish physical smoothness | **Unknown; not claimed** | A fresh-process operator/compositor check remains necessary |
| Very short terminal panes are fully supported | **Not established** | The inherited 16-row minimum remains a known boundary |

The large shared checkout had four known unrelated full-suite failures before this audit. The clean publication candidate is green; that is not a claim that all other shared work is repaired. Pixel construction timing is not end-to-end compositor/input latency. No delegation or independent review was available, and no merge or native-acceptance approval is implied by committing/pushing.

## Publication contract

Commit only the enumerated task files in the isolated candidate after final staged-diff and integrity checks. Push by ordinary fast-forward to `fix/plan-review-lifecycle-2026-11-01`, then read the remote SHA back. Do not force push, stage the shared dirty tree, install packages, commit runtime output or restart this session. The post-push receipt is local bookkeeping, separate from this precommit artifact.
