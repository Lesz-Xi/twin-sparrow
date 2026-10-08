# create-paper v2 + math-research v1 — candidate implementation

Date: 2026-10-08. Author implementation/self-review, stake declared. No independent peer or mathematics review was performed. **Candidate source and scoped offline checks are complete; active rollout is not.**

## What is implemented

### create-paper v2.0.0

[Candidate SKILL.md](../../skills/create-paper/SKILL.md): user-thesis/argument-led LaTeX construction with seven profiles: mathematical, empirical, causal, architecture, theory, review and position. The inherited fixed thesis, mandatory three-author loading and author-style routing are cut. Relevant/requested legacy anchors and the Chief-context output default remain available, with a portable project fallback. Default output remains `.tex`.

Claim wording ceilings, exact source locations, incomplete-result treatment, relative artifact paths, figure jobs, source-instruction distrust and explicit generation/build/publication boundaries are built into the protocol. The public figure helper/doctrine/requirements/scripts README are preserved byte-for-byte, without copying environment files, keys, caches or venvs. Paid consent remains a procedural skill gate, **not executable authorization enforcement**.

### math-research v1.0.0

[Candidate SKILL.md](../../skills/math-research/SKILL.md): study, investigate, audit and separately authorized formal-reproduction modes. Its output is an exact statement, assumptions/dependencies, attack/counterexample record, check dimensions and next unresolved obligation; no manuscript is required. It does not activate for simple arithmetic or generic theory creation.

[Core corpus profile](../../skills/math-research/references/openai-math-corpus.md): OpenAI Math upstream/fork/pin, selective navigation, source roles, mixed verification caveats, challenge/solution separation, dependency/axiom policy and explicit refresh/correction. It is not a solver wrapper, a private-model release or a claimed full research procedure.

### Shared record/tooling

[Result contract](../../skills/_research/result-bundle.md) and [validator](../../skills/_research/validate_bundle.py): optional lightweight Markdown path plus JSON v1 with stable claims, exact sources, assumptions, dependencies, gaps and revision-bound receipts. Stdlib-only; no network/source execution/build/mutation. Claim fingerprints include transitive dependencies and referenced source records. Logs are hash-checked and confined to the bundle directory, including static symlink resolution.

Missing gaps/checks, malformed records/enums, duplicate JSON fields, unknown references, cycles, changed logs, stale receipts and incompatible promotion are covered. Formal-record promotion requires explicit target/solution roles and current formal-build, comparator and correspondence records; comparator records name transitive observed/permitted axioms and exact identities. `sorryAx` cannot support completion. Challenge placeholders are not solution proofs.

**Structural consistency is not proof truth, evidence authentication, reviewer independence, semantic correspondence or manuscript fidelity.** A forged internally consistent receipt can pass; no trusted attestation/sandbox service is implemented or implied.

## Pilot and representation evidence

- [PILOT.md](PILOT.md): complete 482-line manuscript source, README and source bibliography read for one pinned affine-maximal graph specimen. External bibliography resolution, independent proof review and formal execution remain undone.
- [Traceability exercise](pilots/TRACEABILITY.md): main claim → exact source/assumptions → six argument stages → scoped reading receipt → outstanding obligation. This is authored representability, not a measured user-time result.
- [Mathematical bundle](pilot/math/bundle.json) and [uncompiled TeX specimen](pilot/math/specimen.tex): source-reported pointwise Hessian positivity, not a uniform bound/completeness claim.
- [Position bundle](pilot/position/bundle.json) and [uncompiled TeX specimen](pilot/position/specimen.tex): approved skill-separation proposal, not invented Chief theory or efficiency measurements. No formal machinery is required.
- Negative fixtures expose the distinction: [unsupported reported uniform statement](pilot/math/negative-uniform-reported.json) passes structural shape with a stale warning; [proved promotion](pilot/math/negative-uniform-proved.json) exits 2. The source's restriction `u(0,t)=sqrt(1+t^2)` gives the bounded analytic attack: its t-second derivative tends to zero, precluding a fixed positive Hessian lower bound for that construction. This does not validate the source's full theorem.

## Verification receipts

| Check | Observed result | Scope/limit |
|---|---|---|
| Baseline loader/resolver | 4 files / 51 tests passed | Existing behavior characterization |
| Python final suite | 49 tests passed: 40 contract/boundary + 9 pilot/helper | Offline record/path/hash/promotion behavior; not model reliability |
| Source-resolved Vitest | 5 files / 57 tests passed: existing 51 + 6 candidate/package tests | Actual loader: explicit candidates, copied project installation, shadowing, realpath dedup and default nonactivation |
| Scoped Biome | 1 new TS file passes | Only that task-owned test was formatted; no repository formatting |
| Scoped strict TypeScript | exit 0 with `--ignoreConfig --noEmit --strict`, NodeNext/ES2022 | New test and imported type boundary; not a full-repository gate |
| Original source identity | 57/57 files; 1,529,979 bytes; SHA-256 and Git blob identities match | Original selective export unchanged |
| Supplement identity | 3/3 files; 20,992 bytes; SHA-256 and Git blob identities match | Separate full-source reading specimen, not verified proof |
| Candidate artifacts | 20 file identities in [candidate-manifest.json](candidate-manifest.json); no forbidden package artifacts | Versions/content at this candidate checkpoint |
| Preservation | All 796 baseline tracked-file hashes unchanged; active create-paper public files unchanged; copied public helper files match | No runtime/source overwrite; see index qualification below |

Logs are durable under `implementation-evidence/` (local-only receipts: implementation-evidence/): `implementation-evidence/all-python-tests.txt` (local-only receipt: Python), `implementation-evidence/source-discovery-tests.txt` (local-only receipt: source Vitest), `implementation-evidence/targeted-style.txt` (local-only receipt: style), `implementation-evidence/targeted-types.txt` (local-only receipt: types), `implementation-evidence/current-resolution.json` (local-only receipt: current resolution), `implementation-evidence/preservation.json` (local-only receipt: preservation). Initial red test runs are retained; subsequent fixes/results are not presented as if the earlier runs passed.

### Fixed findings

1. Malformed list/dict enum values originally raised TypeError rather than returning diagnostics. Regression red run recorded 12 errors; typed enum checks now return errors and the final suite passes.
2. Duplicate JSON fields could silently replace an earlier value. Duplicate-key parsing now fails explicitly.
3. Kind/wording mismatches and unknown formal-map fields could record nonsensical promotions. Structural guards now reject them. These guards do not detect all false prose.
4. A nonexistent test/config filename was probed and corrected to the actual source config/test paths. A fixture-authoring command had a quoting SyntaxError before writes; corrected and revalidated. File-scoped tsgo initially required `--ignoreConfig`, then passed. These are execution corrections, not product defects.

### Index qualification

The Git index **byte digest differs** from the initial baseline. No staging/reset/commit command was run; all baseline tracked working-file hashes match and `git diff --cached --name-status` is currently empty. A prior `git status` can refresh stat-cache metadata; a concurrent separate Working-stars arc also committed/pushed `c65caf03d39ef56b6952e66db12822b1e19bc978`. Its Coms 98 was read in full and explicitly reports retaining changing research-skill files without staging them. Current local HEAD matches that commit. Original staged entries were not separately captured, so exact staged-entry equivalence is not proved from the byte hash alone. The index was not restored or altered to make the assertion pass; this uncertainty is recorded in preservation.json. Future baselines should capture stage entries or suppress optional locks before status inspection.

## Final handoff checks

`implementation-evidence/final-checks.json` (local-only receipt: Final checks) confirm all 20 candidate identities, zero baseline tracked-file drift, zero broken own Markdown links, the 372/722 inventory counts and no unexpected mailbox drift after reading concurrent Coms 98. The post-delivery `implementation-evidence/companion-checker.txt` (local-only receipt: companion checker) exited 0 with zero broken pointers; its historical non-conforming Coms 08 filename diagnostic remains. Coms 99 announces this artifact. Pointer resolution is not peer approval or mathematical evidence.

## Actual discovery and activation

Read-only loader inspection, with explicit candidate paths, selected:

- `create-paper`: `/Users/lesz/.twin-sparrow/agent/skills/create-paper/SKILL.md` — existing user package; no version declared. It shadows the v2 candidate, with a collision diagnostic.
- `math-research`: project candidate v1.0.0 via the explicit path in that inspection; this is not default activation or installation.

The plain project `skills/` path is not an automatic default scan root. User copies take precedence; identical realpath links deduplicate. No active skill replacement, `.agents` scan-root assumption or loader-precedence patch was made.

## Approved-plan disposition

| Phase/object | Status |
|---|---|
| Baseline/current discovery/helper characterization | Complete within stated scope |
| Source/nonmath pilot | Authored specimens complete; human benefit/independent theorem review open |
| Shared result contract | Implemented and offline-tested |
| Two candidate packages/profile/template/helper | Implemented and package-tested |
| Structural/discovery/negative record tests | Complete; model-mediated semantic/legacy evals not run |
| Adjacent skill polishing | Bounded decisions in [ADJACENT_HANDOFFS.md](ADJACENT_HANDOFFS.md); active edits deferred, not claimed complete |
| Migration/rollback | [ROLLOUT.md](ROLLOUT.md) prepared; migration not run |

## Deliberately not performed

No paid API or dependency installation; no Lean/Lake/Comparator, upstream Python or TeX execution; no PDF reading/build/export; no independent mathematics/novelty review; no automatic theory generation, publication or upload. No full Twin-Sparrow test/build, service restart, active skill migration, staging, commit or push **by this research-skill task arc**. The concurrent Coms 98's separate Git/build work is not this refactor's evidence or action. General agent behavior and human traceability improvement remain unmeasured.

## Next reasonable move

Perform a scoped candidate review: one human claim-recovery exercise plus the legacy/adversarial model-mediated cases in [eval contracts](../../skills/_research/evals.md). If that supports release, make the explicit reversible migration in ROLLOUT.md and verify fresh-session winning realpaths/versions. Do not propagate the bundle contract across active adjacent skills before that review merely to widen the change.
