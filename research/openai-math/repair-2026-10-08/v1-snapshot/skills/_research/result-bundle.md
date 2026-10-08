# Research Result Bundle — v1

This is a shared **record contract**, not a standalone skill or proof standard. Install `_research`, `create-paper` and `math-research` as sibling packages when using their shared tooling. Markdown is the human working view; JSON is optional until stable identities, dependencies or check receipts need machine validation.

## Minimum working brief

For a short nonmath draft, record in one Markdown file: question, proposed contribution, intended paper type, major claims, exact sources/inspected locations, assumptions, limitations and checks run/not run. Do not require theorem tooling or JSON for a position note. Unsupported material remains proposed or openly incomplete.

For mathematical work or reusable handoffs, use `bundle.json`:

- `schema_version`: integer `1`.
- `brief`: `question`, `contribution`, `paper_type` (mathematical, empirical, causal, architecture, theory, review, position).
- `sources`: records with unique `id`, exact `address`, `revision`, `status`, `inspected`; optional `citation_key`.
- `claims`: records with unique `id`, positive integer `revision`, `kind`, exact `statement`, `wording`, string lists `assumptions`, `source_ids`, `depends_on`, `gaps`.
- `receipts`: unique check records; an empty list truthfully means no recorded checks.
- Optional `history`: correction/supersession notes as strings. Retain old records; do not erase the history to make a run look complete.

### Source status

`author_reported`, `source_checked`, `proposal`, `unknown`, `corrected`, `withdrawn`. `source_checked` means the stated source location was inspected, not its scientific claims independently established. `inspected` must distinguish complete reading, excerpt reading, metadata-only or not-read. No filename-derived reading claim.

### Claim kind and permitted language

`definition`, `source_reported`, `mathematical_assertion`, `empirical_result`, `hypothesis`, `position`.

`wording`: `definition`, `reported`, `proposed`, `conditional`, `observed`, `proof_gap`, `proved`, `formally_checked`.

The wording is a **manuscript ceiling**. Source-reported results remain attributed. Observations are bounded by the experiment. A conjecture/proposal is not a theorem. 'Proved' requires no open gaps and a current argument-review receipt; 'formally_checked' requires no open gaps plus current formal-build, comparator and statement-correspondence receipts with explicit formal mappings. Neither means novel, peer-reviewed, independently reviewed, or universal consensus.

## Independent verification dimensions

`citation`, `latex_build`, `argument_review`, `formal_build`, `comparator`, `correspondence`, `empirical`, `novelty`, `independent_review`. No scalar confidence badge. Outcomes: `not_run`, `pass`, `fail`, `timeout`, `unavailable`. Absence of a receipt is not a pass.

Executed receipts name `id`, `claim_id`, `claim_fingerprint`, `dimension`, `outcome`, boolean `current`, `checker`, `tool_version`, `command`, `scope`, bundle-relative `log` and its `log_sha256`. Include timestamps/environment pins in the log. Explain what was tested and what was excluded. `not_run` cannot support a promotion. Only one receipt per dimension can be designated current for a claim; historical receipts remain with `current: false`.

`claim_fingerprint` is SHA-256 over exact claim content, transitive claim dependencies and referenced source records/revisions, using the bundled canonical function. Do not manually invent it. Any change to these inputs invalidates old receipts. Changed external source bytes must first be reflected in their source revision/content identity; a hash of an unchanged record cannot discover a changed web page by magic.

## Formal artifact roles

Optional claim `formal` contains:

- `target`: `{ "role": "challenge", "address": "exact target statement/module/pin" }`.
- `solution`: `{ "role": "solution", "address": "exact candidate declaration/module/pin" }`.
- `permitted_axioms`: an explicit list derived from the agreed checking configuration.

Comparator pass receipts additionally contain `details` with `dependency_scope: "transitive"`, `observed_axioms`, and `config_sha256`, `target_sha256`, `solution_sha256`. `sorryAx` and extra solution/dependency axioms cannot support a completion claim. Target/challenge placeholders are not solution proofs; the validator never runs Lean or naively rejects a challenge file containing `sorry`.

Statement-correspondence review must compare definitions, quantifiers, domain, assumptions and conclusion against the informal claim. A weakened target does not validate the stronger prose. This is a semantic review, not a hash comparison. Non-Comparator proof systems need a future explicit adapter contract; do not fabricate Comparator receipts for them.

## Offline checker

```bash
python3 /absolute/path/to/skills/_research/validate_bundle.py /absolute/path/to/bundle.json
```

Exit `0`: recorded structure/relations are consistent, possibly with stale/not-run warnings. Exit `2`: invalid input, missing evidence file/hash, incompatible promotion or other structural failure. Logs are confined to the bundle directory, including symlink resolution. The CLI reads only the supplied JSON and referenced receipt logs; it does not fetch sources, execute commands, compile TeX or install tools.

**A green validator result is not proof correctness, evidence authenticity, claim truth, source authority, reviewer independence or manuscript fidelity.** A dishonest author can forge internally consistent records and logs. Semantic/source review and human judgment remain necessary. The tool provides no host-enforced agent execution gate.

## Handoff and correction

1. Preserve stable claim IDs and exact source addresses.
2. Map each abstract/headline contribution to claim IDs and allowed wording.
3. Record assumptions before dependent results.
4. When source/claim/dependency content changes, retain the old receipt as history and obtain a new scoped check; otherwise report stale/unresolved.
5. `create-paper` consumes the bundle without changing a status to fit the desired story.
6. `math-research` produces partial dossiers without being forced to claim closure or write a manuscript.

Use the real user's material. Fixtures, synthetic objections and hypothetical examples must be labeled; never insert them into a literature ledger as observed research.
