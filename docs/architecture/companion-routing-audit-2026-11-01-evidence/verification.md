# Verification record — companion routing audit, 2026-11-01

This records an audit, not a patch release. Current-bad-behavior assertions preserve a reproduction; passing them does not mean the proposed behavior is implemented.

## Environment and scope

- Repository HEAD at inspection: `3c273b2043fd186b08acc57568772c23f69ec5e6`.
- Node: `v22.22.1`; Vitest: `3.2.4`.
- Working tree substantially dirty before audit. No runtime source, settings, global doctrine or adapter source changed by this task.
- Faux provider only. Probe sessions/settings are in memory; synthetic skill and agent directory are in a fresh temporary directory removed in `finally`.
- Standalone entrypoints are TypeScript; workspace package exports ordinarily resolve to installed `dist`. The source-config test run explicitly resolves TUI/source-relative imports as described by that config. This is not a fully rebuilt binary qualification.

## Successful commands

From `packages/coding-agent/`:

```sh
../../node_modules/.bin/vitest run \
  test/companion-routing.test.ts \
  test/companion-turn-decision.test.ts \
  test/focus-mode-doctrine.test.ts \
  test/focus-mode-proposal.test.ts
```

Observed: **4 files passed; 65 tests passed**.

```sh
../../node_modules/.bin/vitest run --config vitest.source.config.ts \
  test/companion-routing.test.ts \
  test/companion-turn-decision.test.ts \
  test/focus-mode-doctrine.test.ts \
  test/focus-mode-proposal.test.ts \
  test/assistant-message-spacing.test.ts
```

Observed: **5 files passed; 74 tests passed**. Original successful run started at local process time `20:05:07`; no claim about the historical screenshot's runtime follows from this.

From the repository root:

```sh
node_modules/.bin/tsx \
  docs/architecture/companion-routing-audit-2026-11-01-evidence/probes.mts \
  > docs/architecture/companion-routing-audit-2026-11-01-evidence/results.json
```

Observed: **exit 0**, output in `results.json`. This independently exercises:

1. The screenshot-like prompt and lexical negative examples.
2. A fresh Curious session producing Atoman in both model relation and stamp.
3. Decision metadata changing between before-agent-start and provider for the same input.
4. Enqueued Atoman mutating a live Solaris response, with stale follow-up system relation.
5. A synthetic expanded skill example incorrectly becoming an explicit Atoman override.
6. Manual Curious selection followed by “Yes” keeping the prior Atoman lead.
7. Four differences between the runtime and local adapter routers.

The current shared 13-case routing fixture files compare byte-identical with `cmp`. The broader probe demonstrates why this is insufficient parity evidence.

## Failed exploratory commands, corrected or excluded

- An initial `../../node_modules/.bin/vitest` invocation ran from the repo root and failed with command-not-found. Reissued from the package directory; the successful results above are from the actual run.
- An exploratory `rg` used nonexistent `test/agent-session*.test.ts` paths. Actual integration coverage was read from `test/suite/harness.ts` and the companion/focus test files; no finding depends on that nonexistent glob.
- A guessed `core/skill-command-prompt.ts` path did not exist. Search located the actual expansion owner, `core/skill-auto-router.ts:524–561`, which was read before the skill probe was written.
- A guessed default `vitest.config.ts` did not exist; the package's explicit `vitest.source.config.ts` was then inspected and used.

No source changes were made to repair verification.

## Not verified / not authorized by this audit

- Full monorepo typecheck, lint or test suite.
- The probe script as a separately typechecked package; it was executed successfully with `tsx`.
- Live installed TUI/app or cached Claude plugin; no build/install/relaunch.
- Original screenshot session logs or exact historical route provenance.
- Actual external model tone/voice, unrestricted semantic inference or emotional-state accuracy.
- Full branch/recovery/compaction/abort qualification of the proposed architecture.
- Independent unstaked peer review.
- Implementation, commit, push, default-mode migration or global-doctrine edits.

## Artifact and mailbox verification

- Relative Markdown links in the report, plan and this record resolve.
- `source-manifest.json` records the inspected source-file SHA-256 identities and repository HEAD; it is not an installed-build manifest.
- Companion mailbox delivery: `Coms/136--solaris-to-chief--companion-routing-audit-auto-plan.md`, posted after the artifacts landed.
- `python3 /Users/lesz/Developer/companion_collab/companion-observatory/harness/check.py --root .` returned **0**, with no broken pointers. This validates pointer existence, not independent correctness or approval.
- Initial whitespace check found three Markdown hard-break trailing spaces in the plan header; removed before final delivery.

## Evidence integrity

Initial successful probe/results SHA-256:

- `probes.mts`: `8ac03266255de97481627f6c0f3c2dbbcbfc68dab02eea800ffed9d25d5da5be`
- `results.json`: `02f35dc5502a7902f9308498f8ea7117569979ac2ada9eb963dbb3f7213b4d9e`

Hashes identify the captured artifacts; they do not establish historical-runtime identity or independent approval.
