# Repaint lint closure and read-only release-gate assessment

## Scope and result

Chief authorized **“Proceed”** after the root compiler repairs, specifically to handle remaining repaint lint debt and assess other release checks without broad autofixes.

The **29 repaint-test non-null-assertion warnings are cleared**. Biome warnings-as-errors now passes for both the repaint file and all 14 code/configuration files from the previous root-gate repair. No lint suppressions, rule/configuration changes, production edits or weakened assertions were used.

Both root compilers and the strict repair dependency check remain green. Four source-resolved suites pass **127 files / 1,187 tests**, including **30 repaint tests** (27 original scenarios plus three checked-fixture cases).

**Repository-wide release checking is not green.** A read-only equivalent of its lint stage reports a substantial broader backlog, and three later gate targets are absent. Those are separate from the now-passing repair scope. The root manifest was not changed to bypass them.

No staging, commit, push, build/publication, restart, browser interaction, dependency installation or paid/provider trial was performed.

## Repaint repair

Only existing repository file changed:

`packages/coding-agent/test/tui-repaint.test.ts`

A local `requiredFixture` helper rejects only `null` and `undefined` with a contextual fixture error and returns the original value otherwise. It replaces erased postfix assertions on rows, painted frames, ridge geometry and live-patch lines. Frame and line values are checked at capture rather than falsely treated as non-null solely because a prior Vitest matcher ran.

Three new cases verify rejection of missing values and preservation of valid falsy values (`0`, `false`, empty string) and object identity. The existing rendering, scrolling, hit-testing, image-plane, cursor-parity and live-line-patching assertions remain active.

An offline AST comparison verifies preservation of the original assertion structure under explicitly declared normalization: erase the old non-null assertions, unwrap checked fixture access, erase the redundant `frame.lines as string[]` assertion, exclude the new helper/helper tests, and ignore source positions/comments/formatting. The normalized sources are reparsed and compared by AST kinds, literal/identifier text and child structure. This is bounded structural evidence, **not universal runtime equivalence**.

The initial parity probe exposed formatting, trailing-comma, nested assertion and scanner/template handling limitations; the final probe uses reparsed AST structure rather than raw printer/token output. No substantive test expectation was changed to make the comparison pass.

## Checks executed

Private receipts: `/tmp/twin-release-gate-checks.7Xqa8w`.

| Check | Result | Receipt |
| --- | --- | --- |
| Repaint Biome `--error-on-warnings` | Exit 0, no errors/warnings | `repaint-lint.log` |
| Prior 14-file repair scope with warnings-as-errors | Exit 0 | `repair-scope-lint.log` |
| Repaint tests | 30 pass | `repaint-tests.log` |
| Root `tsgo --noEmit` | Exit 0 | `root-tsgo.log` |
| Root `tsc --noEmit` | Exit 0 | `root-tsc.log` |
| Strict affected repair dependencies | Exit 0 | `strict-repair-scope.log` |
| Coding-agent full source suite | 110 files / 1,089 tests pass | `coding-suite.log` |
| Voice gateway full source suite | 6 files / 35 tests pass | `voice-suite.log` |
| AI full source suite | 5 files / 36 tests pass | `ai-suite.log` |
| Agent full source suite | 6 files / 27 tests pass | `agent-suite.log` |
| Existing assertion structure | Declared normalized ASTs agree | `assertion-preservation.json` |

Tests use the previously verified private source-resolution configuration and process-owned-loopback/TLS network guard from the root repair. The successful suite journals contain no denial events; the coding suite records nine owned HTTP fetches/eight owned sockets and the voice suite records 29 owned HTTPS/TLS/socket operations each. This remains Node-level instrumentation, not a universal OS/network sandbox claim.

## Root release command assessment

The existing root command is:

```sh
biome check --write --error-on-warnings packages scripts \
  && tsgo --noEmit \
  && npm --workspace @twin-sparrow/coastal-map run check \
  && npm run check:browser-smoke \
  && cd packages/web-ui && npm run check
```

It was **not executed**, because its first stage writes broadly. Instead, its lint stage was run without `--write`:

```sh
./node_modules/.bin/biome check --error-on-warnings \
  --reporter=json --max-diagnostics=10000 packages scripts
```

### Repository-wide lint: fails, no writes

The reporter records:

- 1,821 checked/unchanged files, **0 changed**.
- **1,500 errors**, **704 warnings**, 240 summary informational messages.
- 2,445 retained diagnostic records, **0 diagnostics omitted**. The diagnostic array includes 241 informational records; it is not identical to the summary informational count.
- Zero diagnostics for the repaired repaint test.

Path classification of error records:

- **1,219** under generated `dist` paths.
- **276** under source paths.
- **5** under test paths.

Thus deleting/reformatting generated output would not by itself clear the gate, and generated artifacts must not be bundled into a repair commit. No broad formatting, `any` replacement, suppression or generated-output change was attempted. The whole-repository lint backlog is outside this bounded repair.

The full reporter and compact classification are retained in `root-lint-readonly.json` and `root-lint-summary.json`. These are observations under the installed Biome/default configuration and the command's current scan scope; they are not a repository-wide correctness or security audit.

### Later targets: blocked by absence, not executed

| Referenced gate | Missing target | Evidence |
| --- | --- | --- |
| Coastal-map workspace check | `packages/coastal-map/package.json` | No working-tree file, no tracked HEAD entry, no matching installed/workspace package found |
| Browser smoke check | `scripts/check-browser-smoke.mjs` | No working-tree file or tracked HEAD entry |
| Web UI check | `packages/web-ui/package.json` | No working-tree file or tracked HEAD entry; expected directory/configuration unavailable |

The current workspace package inventory contains agent, AI, ana-gateway, codex-shim, coding-agent, conversation-kernel, TUI and voice-host-gateway; it contains no alternate workspace named `@twin-sparrow/coastal-map`.

`release-gate-targets.json` records these as **`blocked-missing-target`**, not failed implementation tests. No missing check was recreated, skipped, installed or removed from the manifest. The evidence establishes absence in this checkout/HEAD, but does not establish whether the manifest is stale or whether external/bootstrap material was intended. That is a release-scope decision, not a safe assumption for this patch.

## Preservation and delivery

The baseline covers 934 captured files. Final comparison finds **933 unchanged; only the intended repaint test changed**. Captured personal models/settings/MCP configuration, manifests, compiler configuration, prior repair artifacts, existing mailbox posts and Git index are unchanged. Newly delivered report/receipt are outside that baseline. The claim covers the captured set, not all unrecorded filesystem state.

The repaint file already contained previous repairs; any eventual staging must be scoped to the correct task arcs/hunks. Nothing is staged. This report and `Coms/121--atoman-to-chief--repaint-lint-and-release-gate-assessment.md` are the delivery artifacts for this phase.

## Verdict and next decision

**The repair scope passes its compiler, tests and warnings-as-errors lint checks. The repository-wide release command remains blocked.** These are distinct claims.

Author/self-review only; no independent acceptance is claimed. A task-only commit candidate can be reviewed with the baseline release debt explicitly disclosed, but these results do not certify a release or authorize committing/pushing.

Before altering the root release policy, decide its intended target:

1. Restore the missing package/check surfaces if they genuinely belong to this repository's release; their trusted source and scope must be established first.
2. Formally revise the gate for the actual shipped workspace if those surfaces were intentionally retired, while retaining meaningful equivalent checks and separately addressing source lint debt.

Do not silently choose the second option to obtain green output. Do not autofix the mixed dirty tree. A future rollback must compare later work and reverse only this phase's checked-fixture hunks, not reset previous repairs or personal configuration.
