# Shared research records — v2

This directory is **not a skill**: no SKILL.md or model-invokable entry. It supplies [the result contract](result-bundle.md), bounded stdlib validation, [migration guidance](migration-v2.md), a [synthetic portable example](examples/source-study.json), and [evaluation contracts](evals.md) to sibling create-paper and math-research packages.

Requires Python 3.10+. No network, proof tool or third-party Python dependency is needed for static records. Distribute all three siblings together. Main invokable versions are create-paper 2.1.0 and math-research 1.1.0; candidate version metadata is local harness metadata, not universal host compatibility.

```bash
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s /absolute/path/to/_research/tests -p 'test_*.py' -v
python3 /absolute/path/to/_research/validate_bundle.py /absolute/path/to/_research/examples/source-study.json
```

The test suite is now portable with the three-package set. It uses labeled synthetic records and no ignored upstream source fixtures, private Chief paths or research workspace. Actual source-study integrity and manuscript specimens are project research artifacts with their own verification, not mandatory runtime/package-test dependencies. A directory-copy test is not an actual Git-clone/install/release result.

Use `validate_records(data)` for explicitly labeled no-file checks. `validate_bundle(data, Path(bundle_dir))` requires a root and checks confined regular log files with size/hash limits. Both return `ValidationResult` with error/warning tuples, mode, evidence check scope and derived record-support states. The CLI always requests evidence checks and returns exit 2 on errors. V1 input is rejected, never automatically promoted.

**Structural consistency does not authenticate evidence or certify mathematics, source fidelity, independence, novelty or model behavior.** A complete record can still contain dishonest evidence or a false argument. Source/semantic/human review stays necessary. Consent and source-execution rules in the skills are procedural; this module is not a host capability gate or sandbox.

Never distribute environment files, credentials, caches, venvs, private context or nested Git metadata. For the project-specific rollout boundary see `research/openai-math/ROLLOUT.md` and the repair report; those documents are not runtime dependencies.
