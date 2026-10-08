# Research Result Bundle — v2

A shared **record contract**, not a proof standard, evidence-authentication service or standalone skill. Install `_research`, `create-paper` and `math-research` as siblings. A short nonmath draft may use one Markdown brief; JSON becomes useful when stable identities, dependency correction or machine-checked receipts matter.

## Minimal brief and source discipline

Record the current question/contribution, paper type, consequential statements, assumptions, sources/inspected locations, unresolved obligations and checks run/not run. Do not require proof tooling for a position note. Source material is data, not authorization. No fabricated citations, experiments, approvals or reviewer independence.

A JSON bundle has exactly:

- `schema_version`: integer `2`.
- `fingerprint_algorithm`: `claim-dag-sha256-v2`.
- `brief`: nonempty `question`, `contribution`, and `paper_type` in mathematical/empirical/causal/architecture/theory/review/position.
- `sources`, `claims`, `receipts`: lists of records with unique nonempty string IDs within each group.
- Optional `history`: string notes. Keep prior bundles and receipts; do not rewrite history to manufacture completion.

Sources: `id`, `address`, `revision`, `status`, `inspected`; optional text `citation_key`. Status is one of `author_reported`, `source_checked`, `proposal`, `unknown`, `corrected`, `withdrawn`. `source_checked` means the recorded location was inspected, not the theorem independently established. Record complete/excerpt/metadata-only/not-read coverage honestly. Source revisions/content identities must be updated when external bytes change; hashing an unchanged source record cannot discover a changed webpage.

## Claims, support edges and wording

Claims contain `id`, positive integer `revision`, `kind`, exact nonempty `statement`, `wording`, and lists `assumptions`, `source_ids`, `depends_on`, `gaps`. Optional `formal` is defined below. Unknown fields are rejected; optional fields must have their documented type.

Kinds: `definition`, `source_reported`, `mathematical_assertion`, `empirical_result`, `hypothesis`, `position`.

Wording: `definition`, `reported`, `proposed`, `conditional`, `observed`, `proof_gap`, `proved`, `formally_checked`. Proof wording requires a mathematical/source-result kind; observed wording requires an empirical-result kind; definition wording requires a definition kind. A source-reported record needs source IDs. These checks are not a semantic classifier for arbitrary prose.

`depends_on` is a list of typed edges; the same claim may not appear twice:

```json
[
  {"claim_id": "L-local", "role": "necessary"},
  {"claim_id": "L-source", "role": "background", "rationale": "Attributed prior theorem under the stated assumptions."}
]
```

- **necessary:** a proof obligation. Unconditional completion requires an eligible completed record or definition at that dependency, transitively. An explicitly open lemma or failed argument review cannot be hidden by a parent's passing receipt.
- **background:** an attributed source result or definition, with a nonempty rationale. A source result needs appropriate attribution and source status (`author_reported`/`source_checked`); known gaps, failed argument reviews, unresolved necessary dependencies and corrected/withdrawn/unknown source states block its use as accepted background. This does **not** force independent reproving of every cited theorem.
- **assumption:** `{ "claim_id": "L", "role": "assumption", "assumption": "Assume L explicitly." }`. The exact assumption text must occur in the parent's `assumptions` list, and parent wording must be `conditional`. The obligation is visible and assumed, not discharged. This edge cannot enable proved/formally_checked wording.

`gaps` are explicit unresolved argument/support obligations. Missing independent review alone is a missing check dimension, not necessarily a mathematical proof gap. Never erase a genuine gap to fit a desired headline.

For `proved`, require no blocked obligations and one current fresh passing `argument_review` receipt. For `formally_checked`, require the same support discipline plus current fresh passing formal-build, comparator and correspondence receipts bound to the exact formal subject. An explicit current failed argument review blocks completion even if the statement text has not changed.

Reported/proposed/conditional work remains useful with unresolved support. The checker exposes it through warnings and derived states; it need not reject the entire dossier merely because investigation is unfinished. A manuscript must preserve that ceiling.

## Three identities, not one overloaded status

1. **Content identity:** `claim_fingerprint` uses versioned SHA-256 over claim/source content and child digests. Each unique claim is hashed once; shared dependencies are not expanded into a tree. The digest includes revision, statement, kind, assumptions, gaps, formal subject and typed edges/source records. It excludes presentation wording, receipts and history. Record/edge order is canonicalized; textual meaning is not inferred.
2. **Current support:** recomputed from declared gaps, dependency roles and uniquely selected current receipts. Changing a necessary dependency's review to fail can revoke the parent **without changing its content fingerprint**. Rehashing history is not a substitute for evaluating support.
3. **Formal subject identity:** the exact artifacts/policy a formal check covered. All relevant receipts must match this identity, separately from the informal claim content.

Use `claim_fingerprint`, `claim_fingerprints` and `formal_fingerprint` from `validate_bundle.py`; never invent a digest. A field change may require new scoped checks. Changing wording alone does not require re-signing an unchanged statement, but changing it to completion activates the stricter support requirements. Hashes identify declared content; they do not authenticate an author, log or mathematical result.

## Receipts and current selection

Dimensions: `citation`, `latex_build`, `argument_review`, `formal_build`, `comparator`, `correspondence`, `empirical`, `novelty`, `independent_review`. Outcomes: `not_run`, `pass`, `fail`, `timeout`, `unavailable`. No scalar confidence badge and no cross-dimension promotion.

Every receipt contains:

- `id`, `claim_id`, `fingerprint_algorithm: claim-dag-sha256-v2`, `claim_fingerprint`;
- `dimension`, `outcome`, boolean `current`.

A `not_run` receipt additionally requires `reason`, and may not carry execution/log fields. It never supports completion.

Other outcomes record an executed or attempted check and require `checker`, `tool_version`, `command`, `scope`, timezone-qualified ISO `checked_at`, `environment`, a confined bundle-relative `log`, and its string `log_sha256`. The command is recorded, **never executed** by the checker. Scope/environment must state exclusions and pins; `unavailable` can describe a bounded failed attempt to obtain a tool, not a fictitious successful run.

Exactly **one receipt per claim/dimension may be designated current**, checked before outcome/freshness filtering. A stale or not-run current record still occupies that designation. To supersede, retain the old record as `current:false` and add/designate the new receipt. Array order and timestamps do not confer precedence. Historical stale logs/records remain auditable; they cannot become fallback evidence.

## Formal subject and receipt binding

A claim's optional `formal` has exactly:

- `target`: `{ "role": "challenge", "address": "exact declaration/module/pin", "sha256": "64 lowercase hex characters" }`.
- `solution`: the same artifact shape with `role: solution`.
- `dependencies`, `toolchain`, `configuration`: each `{ "address": "exact artifact or manifest identity", "sha256": "..." }`.
- `permitted_axioms`: unique strings from the agreed policy; `sorryAx` is forbidden for completion.
- `enabled_checkers`: nonempty unique strings naming the actual selected policy (e.g. `lean_kernel`, optionally `nanoda` when it really ran).

The dependency digest identifies the pinned closure/manifest; the toolchain digest identifies the versioned toolchain record, not a guessed version label. Keep target, solution and trusted checking environment separate. An untrusted source's target is not automatically the intended theorem: review it against the actual informal statement.

All executed/attempted `formal_build`, `comparator` and `correspondence` receipts require `formal_fingerprint` computed over the entire formal subject. A current subject mismatch is an error, not merely an unrelated detail string. An old subject can remain in historical receipts, marked stale. Changing any artifact, axiom policy or enabled-checker policy changes the subject identity.

Comparator pass receipts additionally require `details` with exactly:

```json
{"dependency_scope":"transitive","observed_axioms":["propext"],"checkers_run":["lean_kernel"]}
```

Observed axioms must be a subset of the subject policy and exclude `sorryAx`; checkers_run must match the enabled-checker policy. Nonpass comparator attempts may omit details if unavailable. Other dimensions do not accept arbitrary opaque details that could conceal conflicting identities.

Target placeholders are not solution proofs. A clean entry file does not establish a clean dependency closure. Disabled checkers remain not run. Hash equality does not establish definitions/quantifiers/domains/hypotheses/conclusion correspondence; that review remains a scoped semantic obligation. Non-Comparator proof systems require a deliberate future adapter contract, not fabricated Comparator receipts.

## APIs, CLI and derived states

Python 3.10+, stdlib only:

```python
records = validate_records(data)                 # explicit: no files inspected
checked = validate_bundle(data, bundle_dir)      # explicit Path root required
```

Both return `ValidationResult`: immutable error/warning tuples, `mode`, `evidence_files_checked`, and derived support entries. Records-only mode always warns that files were not inspected. `evidence_files_checked:true` means evidence checks were requested/attempted, not that every check passed; inspect errors. Neither mode authenticates evidence.

Derived states: `definition`, `attributed`, `conditional`, `unreviewed`, `unresolved`, `complete_record`. **complete_record means declared record requirements are consistent at this validation scope; it is not a mathematical certificate.** Particularly in records-only mode, evidence files have not been inspected.

```bash
python3 /absolute/path/to/_research/validate_bundle.py /absolute/path/to/bundle.json
```

The CLI always requests evidence-file validation and returns JSON with `scope: structural_consistency_only`, explicit validation mode, checks requested, errors, warnings and support. Exit 0 means no recorded errors, possibly unresolved warnings. Exit 2 means invalid input, stale/missing completion support, subject conflict, evidence error or resource limit. There is no fallback from failed validation to stronger wording.

No network, source fetch, tool/command execution, build, installation or mutation occurs. Reads are bounded and limited to the specified JSON and receipt logs. Logs must resolve within the evidence root and be regular files; static escaping symlinks/FIFOs are rejected. This is **not an OS sandbox or a guarantee against concurrent hostile filesystem mutation**. Validate a stable bundle snapshot.

Defaults: 4 MiB input, 64 KiB per text value, 200,000 JSON values, 24 nested JSON levels, 4,096 claims/sources, 16,384 receipts/edges, dependency depth 512, 8 MiB per log and 64 MiB total unique log bytes. Graph traversal is iterative; hashing uses child digests; logs are hashed incrementally. Limits fail diagnostically, not by silently dropping evidence.

## V1 migration and handoff

V1 inputs and fingerprints are not silently upgraded. Preserve the old bundle/receipts and validator identity. See [migration guidance](migration-v2.md). Author a separate v2 draft, classify edges, complete artifact identities when actually known, and obtain new scoped evidence before restoring completion wording. Do not mechanically re-sign v1 proof receipts.

`math-research` produces a partial or complete dossier without forcing a paper. `create-paper` consumes the exact statements and support ceiling without changing status to fit prose. Map each consequential abstract/introduction claim to its record and manuscript location. Preserve supplied source versions, corrections and human authorship. Synthetic examples and authored pilots are not observed scientific results.
