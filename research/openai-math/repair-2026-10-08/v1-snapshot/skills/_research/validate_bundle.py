#!/usr/bin/env python3
"""Offline result-record consistency checks; never mathematical certification.

No network, source execution, document compilation or mutation. Receipts remain
untrusted assertions: hashes detect revision drift, not forged evidence.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import re

KINDS = {"definition", "source_reported", "mathematical_assertion", "empirical_result", "hypothesis", "position"}
WORDING = {"definition", "reported", "proposed", "conditional", "observed", "proof_gap", "proved", "formally_checked"}
DIMENSIONS = {"citation", "latex_build", "argument_review", "formal_build", "comparator", "correspondence", "empirical", "novelty", "independent_review"}
OUTCOMES = {"not_run", "pass", "fail", "timeout", "unavailable"}
PAPER_TYPES = {"mathematical", "empirical", "causal", "architecture", "theory", "review", "position"}
HASH = re.compile(r"^[a-f0-9]{64}$")


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _text(value: object) -> bool:
    return isinstance(value, str) and bool(value.strip())


def _enum(value: object, choices: set[str]) -> bool:
    return isinstance(value, str) and value in choices


def _strings(value: object) -> bool:
    return isinstance(value, list) and all(_text(x) for x in value)


def _record(value: object) -> dict[str, object] | None:
    if not isinstance(value, dict) or not all(isinstance(k, str) for k in value):
        return None
    return dict(value)


def _records(value: object) -> list[dict[str, object]]:
    if not isinstance(value, list):
        raise ValueError("expected a list of records")
    records = [_record(v) for v in value]
    if any(r is None for r in records):
        raise ValueError("expected object records with string keys")
    return [r for r in records if r is not None]


def _index(records: list[dict[str, object]]) -> dict[str, dict[str, object]]:
    return {str(r["id"]): r for r in records}


def claim_fingerprint(bundle: object, claim_id: str) -> str:
    """Hash semantic claim/dependency/source content, excluding check history."""
    root = _record(bundle)
    if root is None:
        raise ValueError("bundle must be an object")
    claims = _index(_records(root.get("claims")))
    sources = _index(_records(root.get("sources")))
    visiting: set[str] = set()
    memo: dict[str, object] = {}

    def payload(key: str) -> object:
        if key in visiting:
            raise ValueError("cyclic claim dependencies")
        if key not in claims:
            raise ValueError(f"unknown claim {key}")
        if key in memo:
            return memo[key]
        visiting.add(key)
        claim = claims[key]
        source_ids, dependencies = claim.get("source_ids"), claim.get("depends_on")
        if not _strings(source_ids) or not _strings(dependencies):
            raise ValueError("invalid claim references")
        assert isinstance(source_ids, list) and isinstance(dependencies, list)
        node = {
            "claim": claim,
            "sources": [sources[str(k)] for k in sorted(source_ids)],
            "dependencies": [payload(str(k)) for k in sorted(dependencies)],
        }
        visiting.remove(key)
        memo[key] = node
        return node

    content = {"schema_version": root.get("schema_version"), "claim": payload(claim_id)}
    return sha256_bytes(json.dumps(content, sort_keys=True, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode())


def _safe_relative(value: object) -> bool:
    if not _text(value):
        return False
    assert isinstance(value, str)
    path = PurePosixPath(value)
    return not path.is_absolute() and ".." not in path.parts and "\\" not in value and not re.match(r"^[A-Za-z]:", value)


def validate_bundle(data: object, base_dir: Path | None = None) -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []
    root = _record(data)
    if root is None:
        return ["bundle must be an object"], warnings
    allowed = {"schema_version", "brief", "sources", "claims", "receipts", "history"}
    if set(root) - allowed:
        errors.append("unknown bundle fields: " + ", ".join(sorted(set(root) - allowed)))
    if type(root.get("schema_version")) is not int or root.get("schema_version") != 1:
        errors.append("schema_version must be integer 1")
    brief = _record(root.get("brief"))
    if brief is None or not all(_text(brief.get(k)) for k in ("question", "contribution")) or not _enum(brief.get("paper_type"), PAPER_TYPES):
        errors.append("brief requires question, contribution and supported paper_type")
    if "history" in root and not _strings(root["history"]):
        errors.append("history must be a list of nonempty strings")
    groups: dict[str, list[dict[str, object]]] = {}
    for name in ("sources", "claims", "receipts"):
        try:
            groups[name] = _records(root.get(name))
        except ValueError as exc:
            errors.append(f"{name}: {exc}"); groups[name] = []
        ids = [r.get("id") for r in groups[name]]
        if not all(_text(x) for x in ids):
            errors.append(f"{name}: every record needs a nonempty string id")
        elif len(set(ids)) != len(ids):
            errors.append(f"{name}: duplicate ids")
    if not groups["claims"]:
        errors.append("at least one claim is required")
    source_fields = {"id", "address", "revision", "status", "inspected", "citation_key"}
    for source in groups["sources"]:
        if set(source) - source_fields or not all(_text(source.get(k)) for k in ("address", "revision", "status", "inspected")):
            errors.append(f"source {source.get('id')}: invalid fields or missing provenance")
        if not _enum(source.get("status"), {"author_reported", "source_checked", "proposal", "unknown", "corrected", "withdrawn"}):
            errors.append(f"source {source.get('id')}: unsupported status")
    claim_fields = {"id", "revision", "kind", "statement", "wording", "assumptions", "source_ids", "depends_on", "gaps", "formal"}
    for claim in groups["claims"]:
        key = claim.get("id")
        if set(claim) - claim_fields or not _text(claim.get("statement")) or type(claim.get("revision")) is not int or int(claim.get("revision", 0)) < 1:
            errors.append(f"claim {key}: invalid fields, statement or revision")
        if not _enum(claim.get("kind"), KINDS) or not _enum(claim.get("wording"), WORDING):
            errors.append(f"claim {key}: unsupported kind or wording")
        if claim.get("wording") in ("proved", "formally_checked") and claim.get("kind") not in ("mathematical_assertion", "source_reported"):
            errors.append(f"claim {key}: proof wording requires a mathematical/source-result kind")
        if claim.get("wording") == "observed" and claim.get("kind") != "empirical_result":
            errors.append(f"claim {key}: observed wording requires an empirical_result kind")
        if claim.get("wording") == "definition" and claim.get("kind") != "definition":
            errors.append(f"claim {key}: definition wording requires a definition kind")
        for field in ("assumptions", "source_ids", "depends_on", "gaps"):
            if not _strings(claim.get(field)):
                errors.append(f"claim {key}: {field} must be a string list")
        if claim.get("kind") == "source_reported" and not claim.get("source_ids"):
            errors.append(f"claim {key}: source_reported needs a source")
        if claim.get("wording") in ("proved", "formally_checked") and claim.get("gaps"):
            errors.append(f"claim {key}: open gaps prohibit proved/formally_checked wording")
        if "formal" in claim:
            formal = _record(claim["formal"])
            if formal is None or set(formal) - {"target", "solution", "permitted_axioms"} or not _strings(formal.get("permitted_axioms")):
                errors.append(f"claim {key}: formal mapping requires permitted_axioms")
            else:
                for field, role in (("target", "challenge"), ("solution", "solution")):
                    record = _record(formal.get(field))
                    if record is None or set(record) - {"role", "address"} or record.get("role") != role or not _text(record.get("address")):
                        errors.append(f"claim {key}: explicit {role} role/address required")
                if "sorryAx" in formal["permitted_axioms"]:
                    errors.append(f"claim {key}: sorryAx cannot be an allowed proof-completion axiom")
    # Return malformed shape diagnostics before indexing or hashing untrusted data.
    if errors:
        return errors, warnings
    claims, sources = _index(groups["claims"]), _index(groups["sources"])
    for key, claim in claims.items():
        for field, index in (("source_ids", sources), ("depends_on", claims)):
            refs = claim[field]
            assert isinstance(refs, list)
            if len(set(refs)) != len(refs):
                errors.append(f"claim {key}: duplicate {field}")
            for ref in refs:
                if ref not in index:
                    errors.append(f"claim {key}: unknown {field} {ref}")
    fingerprints: dict[str, str] = {}
    if not errors:
        for key in claims:
            try:
                fingerprints[key] = claim_fingerprint(root, key)
            except (ValueError, KeyError, RecursionError) as exc:
                errors.append(f"claim {key}: fingerprint/dependency error: {exc}")
    receipt_fields = {"id", "claim_id", "claim_fingerprint", "dimension", "outcome", "current", "checker", "tool_version", "command", "scope", "log", "log_sha256", "details"}
    active: dict[str, dict[str, dict[str, object]]] = {key: {} for key in claims}
    for receipt in groups["receipts"]:
        rid, key = receipt.get("id"), receipt.get("claim_id")
        if set(receipt) - receipt_fields or not isinstance(key, str) or key not in claims:
            errors.append(f"receipt {rid}: unknown fields or claim"); continue
        dimension, outcome = receipt.get("dimension"), receipt.get("outcome")
        if not _enum(dimension, DIMENSIONS) or not _enum(outcome, OUTCOMES) or type(receipt.get("current")) is not bool:
            errors.append(f"receipt {rid}: invalid dimension, outcome or current flag"); continue
        if outcome == "not_run":
            if receipt.get("current"):
                warnings.append(f"receipt {rid}: not_run is not evidence")
            continue
        provenance = ("checker", "tool_version", "command", "scope", "log")
        if not all(_text(receipt.get(k)) for k in provenance) or not HASH.fullmatch(str(receipt.get("log_sha256", ""))):
            errors.append(f"receipt {rid}: executed checks need complete provenance and log hash"); continue
        if not _safe_relative(receipt.get("log")):
            errors.append(f"receipt {rid}: log must be a bundle-relative confined path"); continue
        if base_dir is not None:
            try:
                base = base_dir.resolve(); path = (base / str(receipt["log"])).resolve()
                if not path.is_relative_to(base) or not path.is_file() or sha256_bytes(path.read_bytes()) != receipt["log_sha256"]:
                    errors.append(f"receipt {rid}: missing, escaped or changed log"); continue
            except (OSError, RuntimeError) as exc:
                errors.append(f"receipt {rid}: cannot read confined log: {exc}"); continue
        fingerprint = receipt.get("claim_fingerprint")
        if not HASH.fullmatch(str(fingerprint or "")):
            errors.append(f"receipt {rid}: valid claim_fingerprint required"); continue
        if fingerprint != fingerprints.get(key):
            warnings.append(f"receipt {rid}: stale; never counts as current evidence"); continue
        if receipt["current"]:
            assert isinstance(dimension, str)
            if dimension in active[key]:
                errors.append(f"claim {key}: multiple current receipts for {dimension}")
            active[key][dimension] = receipt
    for key, claim in claims.items():
        required = {"argument_review"} if claim["wording"] == "proved" else set()
        if claim["wording"] == "formally_checked":
            required = {"formal_build", "comparator", "correspondence"}
            if "formal" not in claim:
                errors.append(f"claim {key}: formally_checked needs explicit target/solution mapping")
        for dimension in required:
            if active[key].get(dimension, {}).get("outcome") != "pass":
                errors.append(f"claim {key}: wording needs current passing {dimension} receipt")
        comparator = active[key].get("comparator", {})
        if comparator.get("outcome") == "pass":
            details = _record(comparator.get("details")); formal = _record(claim.get("formal"))
            if details is None or formal is None or details.get("dependency_scope") != "transitive" or not _strings(details.get("observed_axioms")):
                errors.append(f"claim {key}: comparator pass needs transitive axiom/config details")
            else:
                observed, permitted = details["observed_axioms"], formal["permitted_axioms"]
                assert isinstance(observed, list) and isinstance(permitted, list)
                if "sorryAx" in observed or not set(observed).issubset(set(permitted)):
                    errors.append(f"claim {key}: unpermitted solution/dependency axiom")
                for field in ("config_sha256", "target_sha256", "solution_sha256"):
                    if not HASH.fullmatch(str(details.get(field, ""))):
                        errors.append(f"claim {key}: comparator needs {field}")
    return errors, warnings


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("bundle", type=Path)
    args = parser.parse_args()
    try:
        def reject_constant(value: str) -> object:
            raise ValueError(f"Non-JSON numeric constant: {value}")
        def unique_keys(pairs: list[tuple[str, object]]) -> dict[str, object]:
            record: dict[str, object] = {}
            for key, value in pairs:
                if key in record:
                    raise ValueError(f"Duplicate JSON field: {key}")
                record[key] = value
            return record
        data = json.loads(args.bundle.read_text(encoding="utf-8"), parse_constant=reject_constant, object_pairs_hook=unique_keys)
        errors, warnings = validate_bundle(data, args.bundle.parent)
    except (OSError, UnicodeError, ValueError, RecursionError) as exc:
        errors, warnings = [f"Cannot validate bundle: {exc}"], []
    print(json.dumps({"scope": "structural_consistency_only", "errors": errors, "warnings": warnings}, indent=2))
    return 2 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
