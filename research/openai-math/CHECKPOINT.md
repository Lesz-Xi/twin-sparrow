# Research skills — review-branch candidate checkpoint

**Status: migration held; behavioral evaluation pending.**

This checkpoint preserves create-paper **2.1.0**, math-research **1.1.0** and the shared research-result contract **v2**, plus the audit, repair, source fixtures and prepared evaluation inputs. It is not an installation, release, independently verified mathematical result, or evidence that the model-mediated/human acceptance gates passed.

## Commit scope

- The three candidate packages and their portable tests/examples.
- The dedicated coding-agent candidate-discovery test; no production loader, router, dependency manifest or lockfile changes.
- Task-owned planning/audit/repair documents, curated fixtures, exact source manifests and selected byte-preserved source files.
- Public historical candidate/legacy snapshots used for regression/baseline comparison.

The immutable source reference is OpenAI Math commit `adc7f1241b42e322a6451854ab7e4b4c146bf78a`. All 57 original exported files and three supplementary source files are included and hash-checked. Their `build/` paths contain manuscript source, not generated build output; only explicit manifest-listed source paths are admitted despite the parent's broad ignore rule. Apache-2.0 license texts are preserved. The pinned upstream tree contains root and Lean LICENSE files and no NOTICE file. Upstream text is unchanged; our derived dossiers and instructions are separate.

## Local-only exclusions

Local `Coms/` mailbox state, preservation/index/whole-checkout baseline snapshots, actual-host discovery snapshots, raw run logs, caches, environment files, Finder metadata and temporary dependencies are deliberately excluded. Test evidence here consists of the recorded scoped results below, task reports and portable tests; it is not a raw log archive.

Historical report links to excluded receipts are marked as local-only in this checkpoint. Those packaging-only link edits do not change the candidate code, upstream sources, original test outcomes or the user's working-tree files. The original local run artifacts remain in the working checkout. Historical statements such as “no commit/push performed” describe their original task phase; this document records the later authorized candidate-checkpoint phase.

Reading logs explicitly referenced by supplied research-result fixtures and synthetic evaluation inputs are part of those fixtures, not operational runtime logs. No private literature, credentials or local environment was bundled with the public legacy skill files.

## Isolated qualification

The exact candidate files were copied by an explicit allowlist onto the committed base in a separate review worktree. The active checkout's unrelated modifications were not copied.

- Current Python suite: **87 passed**.
- Frozen v1 Python baseline: **49 passed**.
- Source-resolved coding-agent skill/discovery/resolver tests: **5 files / 58 passed**.
- Dedicated TypeScript test: scoped strict type checking and Biome passed.
- Active package manifest identities and all 60 exported-source identities checked.
- Full repository tests, runtime builds and behavioral/human evaluations are not claimed.
- Candidate code passes the staged whitespace check. The full source snapshot retains upstream trailing whitespace/blank lines and intentional Markdown hard breaks rather than changing byte-pinned reference files merely to silence `git diff --check`.

**Dependency qualification:** the first broader TypeScript run passed 39 tests but failed to collect two suites because the committed base imports `js-tiktoken` without declaring it in the coding-agent package. The ordinary checkout resolves this from a home-level installation. Reusing that existing **js-tiktoken 1.0.20** in the isolated test worktree allowed all 58 tests to pass. No package installation or dependency/lockfile change was made, and no dependency directory is committed. This pre-existing reproducible-install debt is not a research-skill fix and remains open.

## Release gates

The active user create-paper remains untouched. The new mathematical skill is not activated merely by adding project files. The nine prepared cases and human claim-recovery worksheet remain **not_run**. Complete those observations before the reversible migration described in ROLLOUT.md.

The review branch is a backup and inspectable candidate checkpoint, not a claim that the release gates are closed.
