"""Offline contract tests. A passing record is never a proof certificate."""
from __future__ import annotations

import copy
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

MODULE_PATH = Path(__file__).resolve().parents[1] / "validate_bundle.py"
spec = importlib.util.spec_from_file_location("result_contract", MODULE_PATH)
assert spec is not None and spec.loader is not None
contract = importlib.util.module_from_spec(spec)
spec.loader.exec_module(contract)


def fixture() -> dict[str, object]:
    return {
        "schema_version": 1,
        "brief": {"question": "What does this source actually assert?", "paper_type": "mathematical", "contribution": "Source study, not our new theorem."},
        "sources": [{"id": "S1", "address": "https://example.org/pinned/source", "revision": "v1", "status": "author_reported", "inspected": "Theorem 1 and stated exclusions"}],
        "claims": [{"id": "C1", "revision": 1, "kind": "source_reported", "statement": "Pointwise positivity, not uniform positivity.", "wording": "reported", "assumptions": ["pointwise, not uniform"], "source_ids": ["S1"], "depends_on": [], "gaps": ["Independent proof review not performed."]}],
        "receipts": [],
    }


def add_receipt(data: dict[str, object], dimension: str, outcome: str = "pass") -> None:
    receipts = data["receipts"]
    assert isinstance(receipts, list)
    receipts.append({"id": f"R{len(receipts) + 1}", "claim_id": "C1", "claim_fingerprint": contract.claim_fingerprint(data, "C1"), "dimension": dimension, "outcome": outcome, "current": True, "checker": "fixture self-check, not independent", "tool_version": "fixture-v1", "command": "offline fixture", "scope": "Synthetic record consistency only", "log": "check.txt", "log_sha256": contract.sha256_bytes(b"synthetic receipt\n")})


class BundleTests(unittest.TestCase):
    def errors(self, data: object) -> list[str]:
        errors, _ = contract.validate_bundle(data)
        return errors

    def test_valid_reported_claim_does_not_require_a_proof(self) -> None:
        self.assertEqual(self.errors(fixture()), [])

    def test_not_an_object(self) -> None:
        self.assertTrue(self.errors([]))

    def test_schema_version_boolean_is_not_integer_version(self) -> None:
        d = fixture(); d["schema_version"] = True
        self.assertTrue(self.errors(d))

    def test_unknown_field_rejected(self) -> None:
        d = fixture(); d["verified"] = True
        self.assertTrue(self.errors(d))

    def test_required_fields(self) -> None:
        for key in ("brief", "sources", "claims", "receipts"):
            with self.subTest(key=key):
                d = fixture(); del d[key]
                self.assertTrue(self.errors(d))

    def test_malformed_record_is_reported_not_crash(self) -> None:
        for key in ("sources", "claims", "receipts"):
            d = fixture(); d[key] = [None, "bad", {"id": []}]
            self.assertTrue(self.errors(d))

    def test_duplicate_claim(self) -> None:
        d = fixture(); d["claims"].append(copy.deepcopy(d["claims"][0]))
        self.assertTrue(self.errors(d))

    def test_duplicate_source(self) -> None:
        d = fixture(); d["sources"].append(copy.deepcopy(d["sources"][0]))
        self.assertTrue(self.errors(d))

    def test_unknown_source(self) -> None:
        d = fixture(); d["claims"][0]["source_ids"] = ["missing"]
        self.assertTrue(self.errors(d))

    def test_unknown_dependency(self) -> None:
        d = fixture(); d["claims"][0]["depends_on"] = ["missing"]
        self.assertTrue(self.errors(d))

    def test_self_dependency(self) -> None:
        d = fixture(); d["claims"][0]["depends_on"] = ["C1"]
        self.assertTrue(self.errors(d))

    def test_indirect_dependency_cycle(self) -> None:
        d = fixture(); c = copy.deepcopy(d["claims"][0]); c["id"] = "C2"
        d["claims"][0]["depends_on"] = ["C2"]; c["depends_on"] = ["C1"]; d["claims"].append(c)
        self.assertTrue(self.errors(d))

    def test_wording_enum(self) -> None:
        d = fixture(); d["claims"][0]["wording"] = "consensus"
        self.assertTrue(self.errors(d))

    def test_reported_claim_requires_source(self) -> None:
        d = fixture(); d["claims"][0]["source_ids"] = []
        self.assertTrue(self.errors(d))

    def test_missing_lemma_prevents_proved_wording(self) -> None:
        d = fixture(); d["claims"][0]["wording"] = "proved"
        add_receipt(d, "argument_review")
        self.assertTrue(self.errors(d))

    def test_latex_build_does_not_authorize_proved_wording(self) -> None:
        d = fixture(); d["claims"][0]["wording"] = "proved"; d["claims"][0]["gaps"] = []
        add_receipt(d, "latex_build")
        self.assertTrue(self.errors(d))

    def test_empirical_examples_do_not_authorize_proved_wording(self) -> None:
        d = fixture(); d["claims"][0]["wording"] = "proved"; d["claims"][0]["gaps"] = []
        add_receipt(d, "empirical")
        self.assertTrue(self.errors(d))

    def test_formal_build_alone_does_not_authorize_verified(self) -> None:
        d = fixture(); d["claims"][0]["wording"] = "formally_checked"; d["claims"][0]["gaps"] = []
        add_receipt(d, "formal_build")
        self.assertTrue(self.errors(d))

    def test_correspondence_mismatch_rejects_promotion(self) -> None:
        d = fixture(); d["claims"][0]["wording"] = "formally_checked"; d["claims"][0]["gaps"] = []
        for dimension in ("formal_build", "comparator", "correspondence"):
            add_receipt(d, dimension, "fail" if dimension == "correspondence" else "pass")
        self.assertTrue(self.errors(d))

    def test_stale_receipt_after_assumption_change(self) -> None:
        d = fixture(); add_receipt(d, "argument_review")
        d["claims"][0]["assumptions"] = ["uniformly positive"]
        errors, warnings = contract.validate_bundle(d)
        self.assertFalse(errors); self.assertTrue(any("stale" in w for w in warnings))

    def test_stale_receipt_cannot_promote_claim(self) -> None:
        d = fixture(); d["claims"][0]["wording"] = "proved"; d["claims"][0]["gaps"] = []
        add_receipt(d, "argument_review"); d["claims"][0]["statement"] = "Stronger statement"
        self.assertTrue(self.errors(d))

    def test_source_revision_changes_fingerprint(self) -> None:
        d = fixture(); old = contract.claim_fingerprint(d, "C1"); d["sources"][0]["revision"] = "v2"
        self.assertNotEqual(old, contract.claim_fingerprint(d, "C1"))

    def test_transitive_dependency_changes_fingerprint(self) -> None:
        d = fixture(); c = copy.deepcopy(d["claims"][0]); c["id"] = "C2"; d["claims"].append(c)
        d["claims"][0]["depends_on"] = ["C2"]; old = contract.claim_fingerprint(d, "C1")
        c["assumptions"] = ["changed"]
        self.assertNotEqual(old, contract.claim_fingerprint(d, "C1"))

    def test_history_and_receipts_do_not_change_semantic_fingerprint(self) -> None:
        d = fixture(); old = contract.claim_fingerprint(d, "C1"); add_receipt(d, "latex_build"); d["history"] = ["Record a correction without changing this claim."]
        self.assertEqual(old, contract.claim_fingerprint(d, "C1"))

    def test_unknown_receipt_claim(self) -> None:
        d = fixture(); add_receipt(d, "argument_review"); d["receipts"][0]["claim_id"] = "missing"
        self.assertTrue(self.errors(d))

    def test_duplicate_receipt(self) -> None:
        d = fixture(); add_receipt(d, "argument_review"); d["receipts"].append(copy.deepcopy(d["receipts"][0]))
        self.assertTrue(self.errors(d))

    def test_missing_receipt_provenance(self) -> None:
        for field in ("checker", "scope", "tool_version", "log", "log_sha256", "command"):
            d = fixture(); add_receipt(d, "argument_review"); del d["receipts"][0][field]
            self.assertTrue(self.errors(d), field)

    def test_receipt_log_is_checked_when_bundle_root_supplied(self) -> None:
        d = fixture(); add_receipt(d, "argument_review")
        with tempfile.TemporaryDirectory() as td:
            root = Path(td); self.assertTrue(contract.validate_bundle(d, root)[0])
            (root / "check.txt").write_bytes(b"synthetic receipt\n")
            self.assertFalse(contract.validate_bundle(d, root)[0])
            (root / "check.txt").write_text("changed")
            self.assertTrue(contract.validate_bundle(d, root)[0])

    def test_receipt_path_cannot_escape(self) -> None:
        for path in ("../outside.txt", "/tmp/outside.txt"):
            d = fixture(); add_receipt(d, "argument_review"); d["receipts"][0]["log"] = path
            self.assertTrue(self.errors(d))

    def test_symlink_receipt_escape(self) -> None:
        d = fixture(); add_receipt(d, "argument_review")
        with tempfile.TemporaryDirectory() as td, tempfile.TemporaryDirectory() as outside:
            root = Path(td); p = Path(outside) / "check.txt"; p.write_bytes(b"synthetic receipt\n")
            (root / "check.txt").symlink_to(p)
            self.assertTrue(contract.validate_bundle(d, root)[0])

    def test_cli_handles_bad_json(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / "bad.json"; p.write_text("{bad")
            run = subprocess.run([sys.executable, str(MODULE_PATH), str(p)], capture_output=True, text=True, check=False)
            self.assertEqual(run.returncode, 2); self.assertIn("errors", json.loads(run.stdout))

    def test_cli_is_structural_not_proof_success(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / "bundle.json"; p.write_text(json.dumps(fixture()))
            run = subprocess.run([sys.executable, str(MODULE_PATH), str(p)], capture_output=True, text=True, check=False)
            self.assertEqual(run.returncode, 0); self.assertEqual(json.loads(run.stdout)["scope"], "structural_consistency_only")


class MalformedBoundaryTests(unittest.TestCase):
    def test_malformed_enum_values_do_not_crash(self) -> None:
        paths = (("brief", "paper_type"), ("sources", "status"), ("claims", "kind"), ("claims", "wording"), ("receipts", "dimension"), ("receipts", "outcome"))
        for group, field in paths:
            for value in ([], {}, None, True, 3):
                with self.subTest(group=group, field=field, value=value):
                    d = fixture(); add_receipt(d, "argument_review")
                    record = d[group] if group == "brief" else d[group][0]
                    record[field] = value
                    self.assertTrue(contract.validate_bundle(d)[0])

    def test_kind_cannot_silently_become_proof_or_observation(self) -> None:
        for kind, wording in (("position", "proved"), ("hypothesis", "formally_checked"), ("mathematical_assertion", "observed"), ("position", "definition")):
            d = fixture(); d["claims"][0]["kind"] = kind; d["claims"][0]["wording"] = wording; d["claims"][0]["gaps"] = []
            add_receipt(d, "argument_review")
            self.assertTrue(contract.validate_bundle(d)[0])

    def test_multiple_current_receipts_rejected(self) -> None:
        d = fixture(); add_receipt(d, "argument_review"); add_receipt(d, "argument_review", "fail")
        self.assertTrue(contract.validate_bundle(d)[0])

    def test_readable_formal_record_is_not_proof_authentication(self) -> None:
        d = fixture(); c = d["claims"][0]; c["wording"] = "formally_checked"; c["gaps"] = []
        c["formal"] = {"target": {"role": "challenge", "address": "fixture target with intentional placeholder"}, "solution": {"role": "solution", "address": "fixture solution"}, "permitted_axioms": ["propext", "Quot.sound", "Classical.choice"]}
        for dim in ("formal_build", "comparator", "correspondence"):
            add_receipt(d, dim)
        d["receipts"][1]["details"] = {"dependency_scope": "transitive", "observed_axioms": ["propext"], "config_sha256": "a" * 64, "target_sha256": "b" * 64, "solution_sha256": "c" * 64}
        self.assertEqual(contract.validate_bundle(d)[0], [])
        d["receipts"][1]["details"]["observed_axioms"] = ["sorryAx"]
        self.assertTrue(contract.validate_bundle(d)[0])
        d["receipts"][1]["details"]["observed_axioms"] = ["extraAxiom"]
        self.assertTrue(contract.validate_bundle(d)[0])

    def test_target_placeholder_is_not_solution_axiom(self) -> None:
        d = fixture(); c = d["claims"][0]
        c["formal"] = {"target": {"role": "challenge", "address": "target.lean contains sorry"}, "solution": {"role": "solution", "address": "solution.lean"}, "permitted_axioms": ["propext"]}
        self.assertEqual(contract.validate_bundle(d)[0], [])
        c["formal"]["target"]["role"] = "solution"
        self.assertTrue(contract.validate_bundle(d)[0])

    def test_unknown_formal_fields_rejected(self) -> None:
        d = fixture(); d["claims"][0]["formal"] = {"target": {"role": "challenge", "address": "target"}, "solution": {"role": "solution", "address": "solution"}, "permitted_axioms": [], "verified": True}
        self.assertTrue(contract.validate_bundle(d)[0])

    def test_cli_rejects_duplicate_keys_and_non_json_constants(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            path = Path(td) / "input.json"
            duplicate = json.dumps(fixture()).replace('"schema_version": 1', '"schema_version": 1, "schema_version": 1')
            for content in (duplicate, '{"schema_version": NaN}'):
                path.write_text(content)
                run = subprocess.run([sys.executable, str(MODULE_PATH), str(path)], capture_output=True, text=True, check=False)
                self.assertEqual(run.returncode, 2)
                self.assertTrue(json.loads(run.stdout)["errors"])
                self.assertNotIn("Traceback", run.stderr)

    def test_missing_file_is_diagnostic(self) -> None:
        run = subprocess.run([sys.executable, str(MODULE_PATH), "/nonexistent/fixture.json"], capture_output=True, text=True, check=False)
        self.assertEqual(run.returncode, 2)
        self.assertTrue(json.loads(run.stdout)["errors"])


if __name__ == "__main__":
    unittest.main()
