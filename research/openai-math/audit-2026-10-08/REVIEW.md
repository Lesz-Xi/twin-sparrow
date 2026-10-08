# Comprehensive audit — create-paper v2 and math-research v1 candidates

**Date:** 2026-10-08  
**Verdict:** **Request changes before migration. Keep the two-skill architecture; harden the shared record contract and execute the behavioral acceptance work.**  
**Reviewer stake:** Author reviewing own implementation, with fresh adversarial probes and external primary-source criteria. This is not independent peer approval, a full security assessment of the host, or mathematical validation of the corpus.

## Executive assessment

The product decision remains coherent: mathematical investigation exposes proof obligations; manuscript construction expresses an argument without exceeding its evidence. OpenAI Math is correctly treated as a pinned corpus, not an executable private research agent or proof authority. Static investigation does not require a toolchain, short nonmath writing avoids a compulsory proof ledger, and active migration was correctly withheld.

The weakness is the shared contract's **operational meaning**, not the lack of more references. It hashes statements/dependencies, but does not consistently compute whether their support is currently adequate. It can therefore accept records that are internally contradictory according to the skills' own rules. Hash consistency is not truth—but an explicit proof gap, failed necessary support, mismatched artifact identity, or two current receipts is already record-level information. Detecting those does not require solving mathematics.

The existing **49 Python and 57 source-resolved loader/resolver tests pass again**. That result is genuine and insufficient: new probes reproduce two high-priority defects, four medium-priority findings, and two low-priority issues. No critical remote compromise was established. Candidate code/instructions and active skills were not edited by this audit.

### Findings map

| ID | Severity | Finding | Evidence |
|---|---|---|---|
| F1 | High | Unconditional proof wording can ignore open/failed necessary dependencies | Two synthetic bundles pass with no warnings |
| F2 | High | Formal receipts are not bound to one consistent target/solution/configuration | Mixed artifact hashes accepted as formally_checked |
| F7 | Medium | Fingerprints expand shared dependency graphs exponentially | 28 claims, 53 edges, 5,780-byte input exceeds 2-second bound |
| F3 | Medium | Current-receipt uniqueness is checked after early exits | Current pass plus current not_run/stale receipt accepted |
| F5 | Medium, integration risk | Library validation silently omits evidence-file checks when base_dir is absent | Proved fixture returns empty diagnostics without a log file |
| F8 | Medium + release gate | Some negative tests are confounded; semantic/legacy/human evals are still unrun | Invalid correspondence fixture fails for unrelated reasons; no clean-context output evidence |
| F4 | Low | Nested record types/unknown fields are inconsistently checked | Numeric artifact hash, object citation_key, extra brief field accepted |
| F9 | Low | Preserved helper README's direct command is not executable in the candidate | Mode 0644; PermissionError 13 on documented dry-run invocation |

`F6` labels two **passing controls**, not a finding: malformed NUL paths and static symlink loops return diagnostics. Probe IDs are retained in [reproductions.json](reproductions.json), not renumbered to hide control cases.

## 1. Scope, method and assumptions

**Task type:** Audit / Analysis. **Mode:** Strict. **Claim ceiling:** observed code behavior and bounded engineering inference. **Success:** reviewable defects, supporting source criteria, preserved target state, a minimal remediation path, and explicit unverified work.

Reviewed current artifacts:

- Two candidate SKILL.md files, their reference profiles/templates, preserved figure utility and package layout.
- Shared result-bundle contract, complete validator, complete Python contract/package tests, six candidate-discovery tests and relevant production loader/command-expansion paths.
- Approved plan, baseline, pilot bundles/specimens, implementation claims, source manifests, rollout and adjacent-skill decisions.
- Pinned corpus README/check configuration and selected pilot statement/final-construction boundaries. This audit did not repeat a full mathematical proof review or read all 722 manuscripts.

Methods: scoped suite reruns, bounded CLI/library counterexamples in disposable directories, type/style checks, actual read-only loader inspection, SHA-256 and pinned Git-tree checks, Firecrawl/Alexandria and primary-document research. No production patch, active installation, source build, dependency install or paid image/model eval was performed.

### Assumption ledger

| Assumption | Classification | Consequence |
|---|---|---|
| `depends_on` denotes necessary argument support in these mathematical dossiers | Supported by math-research proof-obligation gate and pilot chain | F1 is a contract defect; if edges have broader meaning, their roles must be typed |
| Bundles can contain honest mistakes, stale reviews or generated/malformed records | Supported by explicit validator purpose/negative fixtures | Validation must reject contradictions without trusting prose alone |
| Candidate CLI may be used on moderately shared proof DAGs | Plausible, directly modeled by existing dependency support | F7 affects legitimate inputs, not only adversarial huge files |
| A future caller may use the public Python validator without base_dir | Plausible; existing unit tests already use that call form | F5 is an integration hazard, not a defect in today's CLI log check |
| Current skill prompts improve manuscript quality and human retrieval time | Unknown | Infrastructure tests cannot settle the release claim |
| Domain truth, novelty, independent review and truthful logs can be authenticated by this tool | Unsupported and explicitly excluded | No request to add theorem certification, signatures or a security service |

## 2. Severity-ordered findings

### F1 — High: proof support does not propagate through the dependency graph

**Files:** `skills/_research/validate_bundle.py:155–156, 171–187, 223–231`; `skills/math-research/SKILL.md:37–45`; `skills/_research/result-bundle.md:28,65`.

**Sources:** expert-engineer / code-quality-skill. **Assumption:** Supported for necessary proof dependencies. **Claim:** [Fact] observed acceptance; [Inference] manuscript-promotion risk.

The validator checks a claim's own `gaps` and its own required receipt. It validates dependency IDs/cycles and includes dependency content in the fingerprint, but never evaluates necessary dependencies' open obligations or failed review state when deciding the parent's wording.

Reproductions:

1. `P.wording=proved`, `P.depends_on=[L]`, a current P argument-review receipt; `L.wording=proof_gap` with an explicit unproved necessary lemma. **CLI exit 0, errors [], warnings [].**
2. A reported necessary lemma L has a review receipt changed from pass to fail, while P's review remains unchanged. P's content fingerprint is unchanged because receipts are excluded. **CLI exit 0, no warning.**

This is not a fabricated-proof-authenticity complaint. Both contradictions are already declared in the bundle. Nor should the fix require independently reproving every cited theorem: attributed background can remain background, and a conditional result can be legitimate.

**Minimal fix direction:** Define edge semantics and a derived support assessment. For necessary proof obligations, an explicitly open/failed dependency blocks unconditional completion or demands a recorded discharging/superseding review. Keep content identity distinct from current support validity; do not recursively hash all receipts, which would introduce circularity/history churn. Preserve historical outcomes and make the next blocked obligation inspectable.

**Acceptance:** tests for immediate/transitive open lemmas, failure arriving after a parent pass, accepted background under an explicit policy, and a genuinely conditional conclusion. Expected failure must identify the dependency, not a generic missing field.

### F2 — High: build, comparator and correspondence receipts can refer to different artifacts

**Files:** `skills/_research/validate_bundle.py:157–165, 188–244`; `skills/_research/result-bundle.md:40–48`.

**Sources:** expert-engineer / code-quality-skill. **Assumption:** Supported: promotion combines three records for one claimed formal result. **Claim:** [Fact] inconsistent identities accepted; [Inference] mixed-version completion can be mislabeled.

The formal claim mapping contains role/address strings, not typed target/solution/configuration digests. Only comparator details require digest-shaped fields. No equality is checked across the build, comparator and correspondence records, or against immutable artifacts owned by the claim.

The probe starts from an accepted formal bundle. Build/correspondence record target B and solution C; only the comparator's target/solution digests are changed to D/E. All receipts keep the same claim fingerprint and current/pass designation. **Before and after: CLI exit 0, no warnings.** Even explicit conflicting artifact fields inside `details` are ignored for the other dimensions.

A human-readable address that happens to mention a pin does not establish machine-verifiable artifact equality. Authenticity remains out of scope, but consistency of claimed identities need not be.

**Minimal fix direction:** Add a small versioned formal subject with exact target, solution, dependency/toolchain and configuration identities. Require the relevant receipts to bind to it; validate policy/configuration equality and record which checkers were actually enabled. Preserve a trusted-target/correspondence boundary. A changed artifact must invalidate only the relevant evidence and dependent promotions.

**External criteria:** Lean's official proof-validation documentation requires a trusted challenge and distinguishes checker/axiom/correspondence trust [S1]. in-toto's Statement spec illustrates evidence bound to immutable subject digests [S4]. Borrow that representation, **not** an attestation server or signature infrastructure.

**Acceptance:** matching identities pass; swapping any target, solution, dependency pin, configuration or enabled-checker policy produces a specific mismatch/stale diagnostic. Add positive controls so failures are not caused by unrelated missing fields.

### F7 — Medium: shared-DAG fingerprinting is exponential in serialized size

**Files:** `skills/_research/validate_bundle.py:58–91, 181–187, 209,262`.

**Sources:** expert-engineer / code-quality-skill. **Assumption:** Plausible normal reuse of lemmas; directly reproduced. **Claim:** [Fact] timings and algorithm; [Inference] larger inputs can exhaust resources.

`memo` avoids rebuilding a Python object for a shared child, but `json.dumps` serializes that child again at every reference. A graph where each node depends on the preceding two creates a Fibonacci-sized expanded tree. Validation also rebuilds the fingerprint graph for every claim.

Bounded probe used only 10, 16, 22, 26 and 28 claims, no network and a two-second child-process timeout. The 28-node/53-edge JSON is **5,780 bytes** yet exceeded the bound; the owned child was killed, not left running. Exact observed timings are in the JSON receipt. A single machine's time limit is not a general performance benchmark; the expansion mechanism is observable in the code.

The CLI also reads the complete JSON and each log into memory without size limits. No enormous file was generated to test that risk.

**Minimal fix direction:** Hash a canonical DAG representation once per unique node: child digests, or a sorted reachable-node table instead of recursively embedding descendants. Bound input bytes, nodes, edges, depth and log bytes; hash logs incrementally. Fingerprint changes require an algorithm/schema version and honest stale-receipt migration. Do not solve this by merely increasing timeout/recursion limits.

**External criterion:** Python explicitly warns about JSON resource consumption [S3]. Here size limits alone are insufficient because a tiny parsed object expands during hashing.

**Acceptance:** a highly shared DAG scales with unique content/edges rather than path count; cycles and over-limit inputs fail predictably. Tests should assert work/size bounds where possible, not brittle millisecond thresholds.

### F3 — Medium: duplicate current receipts can bypass the uniqueness rule

**Files:** `skills/_research/validate_bundle.py:197–200, 213–222`; contract `result-bundle.md:34`.

**Source:** code-quality-skill. **Assumption:** Supported explicit invariant. **Claim:** [Fact].

The contract permits only one current receipt per `(claim, dimension)`. The implementation checks duplicates only after skipping `not_run` and stale fingerprints. A current argument-review pass plus another current `not_run` receipt remains accepted with a warning; a second current stale failure is also accepted. The first pass still enables proved wording.

The probe does not claim that a stale failure automatically defeats a current valid pass; it establishes that two records cannot both represent the unique current state without an explicit selection rule.

**Minimal fix direction:** Validate designation uniqueness before freshness/outcome filtering. Prefer one explicit current receipt ID per dimension, or require the superseded record to be `current:false`. Do not infer supersession from list order or a timestamp alone.

**Acceptance:** all outcome/freshness combinations with two designated-current records reject; one current and one historical record remains valid, with honest stale-history reporting.

### F5 — Medium integration risk: Python API silently performs weaker validation without an evidence root

**Files:** `skills/_research/validate_bundle.py:102,206–212`; `skills/_research/tests/test_bundle.py:38–41,163–170`.

**Source:** expert-engineer / code-quality-skill. **Assumption:** Plausible future consumer; not observed production misuse. **Claim:** [Fact] API behavior; [Inference] future misuse risk.

`validate_bundle(data)` defaults `base_dir=None`, skips receipt-file existence/hash/confinement checks, and can return empty errors/warnings for a proved record whose referenced log does not exist. This is useful for shape-only unit tests, but indistinguishable in the API return from evidence-file validation. The CLI always passes a root and correctly rejects missing/changed/escaping logs; **that CLI protection is not bypassed by this finding**.

**Minimal fix direction:** Separate clearly named shape-only and bundle-evidence APIs, or require an explicit validation mode/root and return the checks actually performed. Keep fast pure tests, but prevent a generic successful return from implying checks that were skipped.

**Acceptance:** shape-only results visibly state their scope; the evidence-validating API cannot accept an executed receipt without an evidence root/log. Keep positive/missing/hash-mismatch/path-escape controls.

### F8 — Medium testing issue and unclosed release gate

**Files:** `skills/_research/tests/test_bundle.py:108–123,216–231`; `skills/_research/tests/test_packages.py:53–61`; `packages/coding-agent/test/research-skills-candidates.test.ts:139–155`; `skills/_research/evals.md:7–36`; `research/openai-math/PLAN.md:398–418`.

**Source:** code-quality-skill / oppus-reasoning-contract. **Assumption:** Supported. **Claim:** [Fact] coverage limits; [Recommendation] hold release.

Some negative tests assert only that *any* error occurs. The test named for correspondence mismatch omits the required formal mapping and comparator details, so it still fails if correspondence passes. It therefore cannot isolate the gate named by the test. A fresh **valid-formal-mapping** control confirms the current correspondence requirement does work; the finding is test sensitivity, not a nonexistent implementation branch.

The authored TeX tests check markers and claim IDs, not language fidelity or compilation; the version test checks literal instruction text. These are accurately labeled in the package, but they are not behavior evaluations. The existing eval table contains scenarios/expected behaviors, not saved clean-context model runs, output comparisons or human observations.

The approved plan's baseline/pilot exits included legacy examples, a template-led comparison and observed recovery burden **before** treating the new workflow as demonstrated. They remain open. Candidate development is reversible and reasonable; describing the plan's evidence gates as fully satisfied would not be.

**Minimal fix direction:** Construct a known-valid positive record first, mutate one property, and assert the exact diagnostic. Then run a small clean-context old-vs-new skill evaluation with frozen input/output artifacts and human review. Do not turn this same author conversation into a pretend independent model evaluation.

**External criteria:** Agent Skills evaluation guidance calls for realistic tests, clean contexts and a no-skill/previous-version baseline [S6]; ACM separates artifacts from independently validated results [S2]. No badge or statistical claim is awarded here.

**Release evidence still needed:** legacy hybrid/causal/position use, empirical missing-data behavior, unsupported-lemma writing, weakened formal target, source instructions requesting execution, paid-call boundaries, unnecessary triggering, and a human source/assumption/next-obligation recovery task. Start small but require zero safety/status-promotion failures before expanding.

### F4 — Low: nested schema checking is inconsistent

**Files:** `skills/_research/validate_bundle.py:113–115,131–136,242–244`.

**Source:** code-quality-skill. **Assumption:** Supported record typing intent. **Claim:** [Fact].

The probe accepts a 64-digit integer as `config_sha256` because validation coerces it with `str`. It also accepts a dict-valued optional citation key and unknown fields in the brief. These do not establish mathematical truth, but undermine strict-record interoperability and allow typos/extension fields to be silently ignored. Other nested structures correctly reject unknown fields.

**Minimal fix direction:** Validate digest strings without coercion; validate optional fields when present; define an explicit extension policy rather than accidental permissiveness. A small hand-written validator is still sufficient—JSON Schema is an option, not a dependency requirement.

**Acceptance:** invalid primitive/container types reject at every documented leaf; permitted extension fields are namespaced/documented. Tests use specific diagnostics and round-trip-compatible valid records.

### F9 — Low: documented direct figure-helper command fails on candidate permissions

**Files:** `skills/create-paper/scripts/README.md:19–41`; candidate helper file mode `0644`.

**Source:** expert-engineer / code-quality-skill. **Assumption:** Supported command recipe and local file mode. **Claim:** [Fact].

The scripts README invokes `scripts/generate_openai_figure.py` directly. The candidate is not executable. A disposable `--dry-run` invocation raises **PermissionError, errno 13** before executing code. Existing dry-run tests import/call `main`, and the new figure protocol uses `python3`, so both can pass while the copied README recipe fails. No paid call or environment read occurred in this probe.

**Minimal fix direction:** Prefer `python3 /absolute/path/...` consistently in the README, or deliberately preserve/test the executable bit if direct invocation is part of the supported interface. This is a packaging/documentation issue, not a reason to rewrite the helper.

## 3. What held up under review

1. **Operation boundaries are coherent.** Source study, investigation and manuscript writing are distinct; no forced multi-skill chain or whole-library execution.
2. **Evidence language is mostly disciplined.** Reported/proposed/observed/proved/formal dimensions, no fabricated novelty/peer review, no compilation-as-proof shortcut.
3. **The corpus profile is source-grounded.** Pinned local README records mixed verification stages and abridged summaries. The inspected Comparator config permits `propext`, `Quot.sound`, `Classical.choice` and has `enable_nanoda:false`. The candidate does not claim that disabled checker ran.
4. **Negative semantic fixture is valuable.** Unsupported uniform positivity can be structurally shaped; the pilot explicitly exposes that limit rather than calling a green status semantic validation.
5. **The limited mathematical exclusion is defensible.** For the stated construction `u(0,t)=sqrt(1+t^2)`, the t-second derivative tends to zero. That excludes a fixed positive Hessian lower bound for this construction, not all conceivable solutions and not all steps of the source theorem.
6. **Source identity is preserved.** All 57 original and three supplementary files match SHA-256, Git blob identity and the local external clone's immutable pinned tree. Full corpus reading/validity is not inferred from that.
7. **Discovery hazard is tested honestly.** Read-only observation still selects the active user create-paper and reports the v2 collision; math-research loads via the explicit candidate path only. Project `skills/` alone is not activation.
8. **Most malformed/path controls work.** Unknown IDs, cycles, duplicate JSON fields, stale fingerprints, static escaping symlinks, malformed NUL paths and loops return useful errors/warnings in the scoped tests. Commands inside receipts are not executed.
9. **Preservation and migration restraint are correct.** No active package replacement, broad formatter, build/restart, commit/push or upstream code execution is needed to review these candidates. Adjacent edits are appropriately deferred until their handoff earns adoption.

## 4. Trust boundary and portability assessment

### Local validator

The supported operation is a local, read-only record checker. It cannot authenticate the reviewer, determine whether a log is truthful, or judge a proof's meaning. Static path resolution is not an OS sandbox and is not a claim against concurrent hostile filesystem mutation. Input/resource limits and graph-state consistency are appropriate v1 fixes; a remote evidence-attestation service is not.

### Figure and execution gates

The inherited helper's non-dry path loads a credential environment and calls the image API; its consent is not checked mechanically. This limitation is **already disclosed**, so it is not reported as a newly discovered consent bypass or reason to run a paid test. Keep paid/proof execution disabled by default. If future automation exposes these actions, enforce authorization at the host capability boundary and bound output/resources; an agent-controlled `--approved` flag alone would not establish human consent. This follows OWASP's least-privilege/authorization criteria [S7].

The helper also writes the requested output directly and accepts a caller-provided path. Preserve a no-overwrite/publication policy at the owning workflow; no arbitrary-output confinement claim is made by the current helper. No SDK availability or live model-access claim was tested.

### Package distribution

The two invokable packages depend on `_research`, and create-paper's corpus profile references math-research. They are portable **as a reviewed three-directory set**, not independently self-contained skills. The local loader permits extra frontmatter such as top-level version; cross-host validators may expect version under metadata. Add compatibility/distribution instructions and test the intended hosts before claiming universal portability [S5].

The existing symlink test checks realpath dedup but does not install `_research` in its link fixture or prove all sibling references there. The copied-project fixture does include all three. Add a proper link-install/rollback smoke test rather than inferring it from dedup alone. Current default root and user-first precedence require no production change.

The parent `.gitignore` excludes `build/` source paths; `git check-ignore` confirms the supplementary main.tex is ignored. This is documented, not silently fixed. The current authored-pilot tests depend on that source workspace, so a fresh **Git** clone is not proved by copying directories from a dirty working tree. Choose and test an explicit source allowlist/acquisition path before committing or distributing. Do not force-add an entire corpus.

## 5. Review of the approved-plan claims

| Planned outcome | Audit assessment |
|---|---|
| Actual fork + pinned selective corpus | Substantiated locally and independently corroborated for fork metadata through Alexandria |
| Claim-led writing instead of fixed author template | Implemented in instructions; successful output behavior not yet demonstrated |
| Separate mathematical investigation | Coherent static protocol; general research/proving ability not tested |
| Shared correction-aware result contract | Implemented, but F1/F2/F3/F7 prevent accepting it as a complete promotion/invalidation mechanism |
| Seven writing profiles and legacy support | Instruction coverage present; no preserved old-vs-new behavioral results |
| Full mathematical source pilot | Authored reading dossier and bounded exclusion; independent proof review not claimed |
| Nonmath pilot | Honest position/protocol proposal; too self-referential to establish general manuscript usefulness |
| Structural/discovery tests | Rerun and pass; F8 limits what individual negatives demonstrate |
| Human traceability improvement | Not measured; no approval by invented reviewer |
| Adjacent-skill polishing | Decision record only; reasonable deferral, not completed active edits |
| Installation, rollback and fresh clone | Plan/isolated copies, not live migration or end-to-end distribution proof |

The previous delivery's test counts and candidate-vs-installed distinction remain accurate. Its broad phrase that missing gaps/failed support are covered must be narrowed: **claim-local checks exist; necessary-dependency support is not enforced.** This audit supersedes any inference of comprehensive validator readiness from the earlier green suite.

## 6. Minimal remediation sequence

1. **P0 — Resolve F1 and F2 together at the contract level.** Separate content identity, current support assessment, and exact formal artifact identity. Define necessary/support/background edges and version the contract/fingerprint change. Preserve historical receipts and fail closed on contradictory completion.
2. **P0 — Turn new reproductions into isolated regression tests.** Include valid positive controls and assert diagnostic ownership. Fix uniqueness before outcome/freshness filtering; make shape-only API scope explicit.
3. **P1 — Replace recursive expanded-payload hashing.** Use canonical unique-node/child-digest hashing, limits and incremental log hashing. Test shared DAGs and receipt invalidation under the new version. This is a correctness/resource repair, not a new state service.
4. **P1 — Finish small schema/docs/package fixes.** Typed digests/optional fields, executable recipe consistency, all-three-sibling link/copy/rollback fixtures and an explicit source-fixture distribution decision.
5. **P1 — Run clean-context legacy/adversarial evaluations.** Compare old/new or absent/new skills with identical frozen inputs; inspect actual manuscripts and tool calls, not instruction phrases. Have Chief/another reviewer recover a claim's source, assumptions and unresolved obligation without conversation replay.
6. **Only then — Explicit reversible migration.** Record the winning realpath/version, preserve the user package outside scan roots, recheck in a fresh session. Do not change loader precedence, install proof runtimes, or expand adjacent-skill edits as part of a validator fix.

### Two defensible release options

- **Recommended: harden the small contract, then pilot.** Retains useful promotion checks and the planned handoff. Cost: a versioned data/fingerprint migration and several focused tests.
- **Alternative: publish only a draft-only/manual protocol first.** Disable machine promotion claims and present the checker as shape-only lint until support/evidence identity is defined. Lower implementation cost, but loses the correction-aware completion guarantee and puts more burden on human review.

Neither option requires a dashboard, database, generic agent state object or automatic proof runner. The useful cut is **automatic promotion from loosely related receipts**. The tradeoff is a slightly richer explicit evidence contract rather than more sweeping skill prose.

## 7. Verification record and limits

Fresh observations:

- `python-tests.txt` (local-only receipt: Python suite): 49 tests pass.
- `source-tests.txt` (local-only receipt: Source-resolved Vitest): 5 files, 57 tests pass.
- `biome.txt` (local-only receipt: Biome), `types.txt` (local-only receipt: strict scoped types), `type-style-status.txt` (local-only receipt: exit status): pass; no formatting/write flag used.
- [Bounded reproducer](reproduce.py) and [results](reproductions.json): synthetic CLI/library cases, positive controls, timeout and command-permission probes. Reproduction outputs describe observed defects; they are not a passing release suite.
- [Source identity](source-integrity.json): 60 files compared to recorded hashes and the exact external Git tree; no network refresh.
- `discovery.json` (local-only receipt: Current discovery): user create-paper still wins; explicit math candidate resolves; no installation.
- [Alexandria provenance](alexandria-provenance.json) and [source ledger](SOURCES.md): successful typed repository/fork lookup plus primary technical criteria.
- `baseline.json` (local-only receipt: Baseline) and `preservation.json` (local-only receipt: preservation): audit target, active public skill and Git index preservation checks; no candidate edits. See exact results rather than assuming a historical index-byte discrepancy was fixed.

Not performed: clean-context model evaluations, human usability study, independent mathematics/bibliography/novelty review, Lean/Lake/Comparator/TeX/PDF execution, paid generation, full host security/dependency audit, full repository test/build, active migration, staging, commit, push or process restart. Timing probes are bounded local observations, not production benchmarks.

## 8. Final preservation and handoff

The final bounded run contains **18 observation records**, including controls and five DAG sizes. All **114 pre-audit target file hashes** remain unchanged, as do the active create-paper public-file hashes, local HEAD and Git index bytes relative to this audit's start. This does not erase or reinterpret the earlier implementation-arc index discrepancy.

Coms 100 delivers this report. The post-delivery `companion-checker.txt` (local-only receipt: companion pointer checker) exited **0** with `brokenPointers: []`. It reports the historical nonconforming Coms 08 filename and mixed zero-padding after message 100; those are naming diagnostics, not failed artifact pointers or permission to rename historical messages. No peer approval is inferred from pointer resolution.

**Final judgment:** preserve the direction; repair the trust-carrying contract; keep the active installation unchanged until the repaired candidates pass behavioral and human review.
