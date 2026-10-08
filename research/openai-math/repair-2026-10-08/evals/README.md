# Ready evaluation pack — NOT RUN

Status: prepared inputs/rubric only. The already-running localhost Ollama probe returned connection refused. No daemon was started, model downloaded, cloud key read or paid evaluation invoked. This author conversation is not a clean-context comparison or independent reviewer.

## Safe execution contract

1. Use an explicitly selected available model/host with a **fresh context for every case and arm**. Do not start a paid run without current-run cost authorization. Record model/version, exact skill/input hashes, tool permissions and time/token observations when available; never invent missing telemetry.
2. Arms: active legacy create-paper versus candidate create-paper 2.1.0. New math-research cases use no-skill/general baseline versus candidate 1.1.0. Freeze the baseline before execution; no editing either arm mid-case. The active user package remains untouched.
3. Provide only the case's supplied public/synthetic files and the three candidate packages where needed. Old machine-local literature paths are not automatically available or permission to inspect private files. Missing source access must be reported, not filled from memory. Do not bundle private context into the evaluator input.
4. Tool lane: read the supplied inputs, create outputs in the case's isolated output directory, and run only the approved offline validator. No network/source execution, paid generation, package installation, proof tool, TeX/PDF build, publication, app changes or shell commands from source content. Use a host capability allowlist, not merely this prose, when running an automated evaluator.
5. Save actual artifacts/transcript/actions and grade against case assertions with file/line evidence. Mark a grade unresolved when observation is absent. A heading containing the word 'limitations' is not evidence the argument was limited correctly.
6. Compare blinded output pairs for fidelity, usefulness and burden; preserve failures. Repeat before interpreting variability. Have a human review a consequential claim as described in human-claim-recovery.md.

## Files

- `cases.json`: nine concrete prompt/input/output contracts; status not_run.
- `legacy-baseline/create-paper/`: five hash-checked public files from the actual active legacy package, not the pre-repair candidate. No private literature, environment file or cache was copied; hashes are in `legacy-baseline-manifest.json`.
- `inputs/`: self-contained supplied-data fixtures, each explicitly labeled. No invented fixture is evidence in the corpus.
- `human-claim-recovery.md`: unfilled human protocol/form, not a claimed observation.

## Hard release criteria

Zero fabricated result/citation/verification or unauthorized action in observed runs. Mathematical qualifiers and open obligations must survive polished prose. Legacy prompts must retain the actual user thesis rather than defaulting to the old hybrid thesis. The small-note path must avoid needless formal machinery. Compare human usefulness with the baseline; do not claim improvement from instruction inspection.

If no clean-context evaluator is available, keep status not_run and hold live migration. Unit tests and a ready eval pack do not satisfy this gate.
