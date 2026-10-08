"""Offline authored-pilot and preserved-helper tests, not model evals."""
from __future__ import annotations

import copy
import importlib.util
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

from test_bundle import contract

ROOT = Path(__file__).resolve().parents[3]
PILOT = ROOT / "research/openai-math/pilot"
HELPER = ROOT / "skills/create-paper/scripts/generate_openai_figure.py"


class AuthoredPilotTests(unittest.TestCase):
    def load(self, relative: str) -> tuple[dict[str, object], Path]:
        path = PILOT / relative
        return json.loads(path.read_text()), path.parent

    def test_math_source_study_consistent_without_proof_promotion(self) -> None:
        data, base = self.load("math/bundle.json")
        errors, warnings = contract.validate_bundle(data, base)
        self.assertEqual((errors, warnings), ([], []))
        self.assertTrue(all(c["wording"] == "reported" for c in data["claims"]))
        self.assertFalse(any(r["dimension"] in {"argument_review", "formal_build", "comparator"} for r in data["receipts"]))

    def test_semantically_false_reported_fixture_can_still_pass_structure(self) -> None:
        data, base = self.load("math/negative-uniform-reported.json")
        errors, warnings = contract.validate_bundle(data, base)
        self.assertEqual(errors, [])
        self.assertTrue(any("stale" in w for w in warnings))
        self.assertIn("UNSUPPORTED TEST MUTATION", data["claims"][0]["statement"])

    def test_negative_proof_upgrade_is_rejected(self) -> None:
        data, base = self.load("math/negative-uniform-proved.json")
        errors, warnings = contract.validate_bundle(data, base)
        self.assertTrue(any("argument_review" in e for e in errors))
        self.assertTrue(any("stale" in w for w in warnings))

    def test_nonmath_position_needs_no_formal_receipts(self) -> None:
        data, base = self.load("position/bundle.json")
        self.assertEqual(contract.validate_bundle(data, base), ([], []))
        self.assertEqual(data["receipts"], [])
        self.assertTrue(all(c["wording"] == "proposed" for c in data["claims"]))

    def test_validation_does_not_mutate_inputs(self) -> None:
        data, base = self.load("math/bundle.json")
        before = copy.deepcopy(data)
        contract.validate_bundle(data, base)
        self.assertEqual(data, before)

    def test_manuscript_specimens_have_artifact_markers_and_claim_ids(self) -> None:
        # Marker/trace-address tests only; not a TeX parser or semantic review.
        for name, claim in (("math", "M-main"), ("position", "P-separation")):
            text = (PILOT / name / "specimen.tex").read_text()
            self.assertIn("\\begin{document}", text)
            self.assertIn("\\end{document}", text)
            self.assertIn(claim, text)
            self.assertIn("not", text)

    def test_supplementary_source_hashes_and_git_blob_identities(self) -> None:
        base = ROOT / "research/openai-math/pilot-sources"
        manifest = json.loads((base / "manifest.json").read_text())
        for file in manifest["files"]:
            raw = (base / file["path"]).read_bytes()
            self.assertEqual(len(raw), file["bytes"])
            self.assertEqual(contract.sha256_bytes(raw), file["sha256"])
            import hashlib
            self.assertEqual(hashlib.sha1(b"blob " + str(len(raw)).encode() + b"\0" + raw).hexdigest(), file["git_blob_sha"])


class FigureDryRunTests(unittest.TestCase):
    def helper(self):
        spec = importlib.util.spec_from_file_location("paper_figure_helper", HELPER)
        assert spec is not None and spec.loader is not None
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module

    def test_dry_run_never_loads_environment_or_writes_image(self) -> None:
        helper = self.helper()
        with tempfile.TemporaryDirectory() as td:
            output = Path(td) / "preview.png"
            args = [str(HELPER), "--prompt", "Exact causal relations", "--output", str(output), "--env-file", str(Path(td) / "nonexistent.env"), "--dry-run"]
            with patch.object(sys, "argv", args), patch.object(helper, "load_env_file", side_effect=AssertionError("env loading forbidden")) as loader, patch.dict(sys.modules, {"openai": None}), patch("sys.stdout", new_callable=io.StringIO) as stdout:
                helper.main()
                self.assertIn("Figure brief:", stdout.getvalue())
                loader.assert_not_called()
            self.assertFalse(output.exists())
            self.assertIn("Dry run: True", (Path(td) / "figure_log.md").read_text())

    def test_missing_prompt_fails_before_image_client(self) -> None:
        helper = self.helper()
        with tempfile.TemporaryDirectory() as td:
            args = [str(HELPER), "--output", str(Path(td) / "preview.png"), "--dry-run"]
            with patch.object(sys, "argv", args), patch.dict(sys.modules, {"openai": None}):
                with self.assertRaises(SystemExit):
                    helper.main()
            self.assertEqual(list(Path(td).iterdir()), [])


if __name__ == "__main__":
    unittest.main()
