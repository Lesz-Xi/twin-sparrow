# Shared research records

This directory is **not a skill** and has no `SKILL.md`. It supplies [the v1 result contract](result-bundle.md), a stdlib-only read-only JSON validator and [evaluation contracts](evals.md) to sibling `create-paper` and `math-research` packages.

Requires Python 3.10+ (`Path.is_relative_to`, modern union annotations). No third-party Python dependency, network or proof tool is required for static dossier work.

```bash
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s skills/_research/tests -p 'test_*.py' -v
python3 skills/_research/validate_bundle.py research/openai-math/pilot/math/bundle.json
```

Run tests from the project source checkout: authored pilot tests intentionally reference project fixtures. The validator itself is portable with the package and reads a supplied bundle directory. Installed/distributed skill runtime does not require the research workspace or tests.

Machine scope is `structural_consistency_only`. CLI exit 0 does not authenticate records, prove source fidelity, validate mathematics, certify independent review, or enforce paid/execution consent. CLI exit 2 is a record/error diagnostic. Warnings are part of the result, not decorations to ignore.

Distribute all three sibling directories together; `_research` contains no invokable skill frontmatter. Do not copy local environment files, credentials, venvs, caches or Git metadata into packages. See the project's `research/openai-math/ROLLOUT.md` for the staged migration boundary.
