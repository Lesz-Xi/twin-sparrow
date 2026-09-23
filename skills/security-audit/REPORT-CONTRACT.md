# Security-audit report contract (schema 1)

The report is an inspectable evidence index, **not** an authority for execution or an attestation. Parent/reviewer writes it outside the target. Never ingest a target-controlled JSON file as trusted audit state. `validate-report.mjs` enforces this contract's structural invariants; it cannot verify source claims, reviewer independence, sandbox strength, or the truth of observations.

```json
{
  "schema_version": 1,
  "run": {
    "id": "run-001",
    "target": "/absolute/path/to/repo",
    "source_ref": "commit-or-archive-id + dirty/clean",
    "scope": ["relative/path"],
    "mode": "focused",
    "status": "partial",
    "execution": "static-only",
    "independent_review": false,
    "limitations": ["No OS-enforced target-execution sandbox available"]
  },
  "coverage": [
    {
      "id": "unit-001",
      "surface": "tool dispatcher",
      "boundary": "model argument to final executor",
      "status": "blocked",
      "evidence_refs": ["src/dispatcher.ts:70-85"],
      "gap": "Runtime behavior not measured in an isolated fixture"
    }
  ],
  "findings": [
    {
      "id": "lead-001",
      "coverage_id": "unit-001",
      "originator": "hunter-01",
      "status": "needs_validation",
      "title": "Potential final-argument drift",
      "boundary": {
        "attacker": "lower-trust model output",
        "entry": "tool argument",
        "control": "final executor authorization",
        "affected": "host resource",
        "result": "unknown"
      },
      "source_refs": ["src/dispatcher.ts:70-85"],
      "evidence_refs": ["source trace 1"],
      "severity": null,
      "blocking_fact": "Whether a post-validation hook can mutate the final object",
      "review": null,
      "minimal_fix": null
    }
  ]
}
```

Allowed run modes: `focused`, `full`. Allowed run statuses: `complete`, `partial`, `blocked`. Allowed execution postures: `static-only`, `sandboxed-local`. Coverage statuses: `covered`, `partial`, `blocked`, `out_of_scope`. Finding statuses: `confirmed`, `needs_validation`, `rejected`.

A **confirmed** finding must have a non-empty source and evidence trace, a concrete result (not `unknown`), impact-calibrated severity (`critical`, `high`, `medium`, `low`, `informational`), a minimal fix, `blocking_fact: null`, a verified independent review with a reviewer identifier distinct from `originator`, and `run.execution: sandboxed-local`. The report writer must still independently check that the claimed sandbox and observed result were real; distinct strings are not proof of independent people or processes.

A **needs_validation** lead has no severity, a precise blocking fact, no confirmed result and no minimal fix claimed as validated. A **rejected** lead has no severity, states the falsifying result in `blocking_fact`, and retains its source/evidence trail. A `complete` run has no blocked/partial in-scope coverage or unresolved leads; full mode also requires independent review. A `complete` focused run means only that its explicitly named focus was resolved—not that the repository is secure.

Every finding references an existing coverage unit. `out_of_scope` is never a finding's coverage unit. Coverage evidence must be nonempty for `covered` units. Each `partial` or `blocked` unit states the gap; `out_of_scope` states its exclusion. `zero confirmed` is not a safety result. The validator rejects duplicate IDs and contradictory states but deliberately does not parse or preserve private source bodies or hashes.

Run locally on a trusted report file:

```sh
node skills/security-audit/validate-report.mjs /path/to/findings.json
node --test skills/security-audit/validate-report.test.mjs
```

Do not execute this validator on unreviewed target-controlled input inside a privileged process. It validates format, not the target's behavior. Reports with incomplete evidence must remain `partial` or `blocked`; no UI or downstream importer should turn those states into `passed`.
