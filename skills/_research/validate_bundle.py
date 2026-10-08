#!/usr/bin/env python3
"""Bounded offline v2 record consistency; never proof/evidence authentication.

No network, command execution, compilation or mutation. Content identity,
current support, and formal artifact identity are deliberately separate.
"""
from __future__ import annotations

import argparse
from dataclasses import dataclass
from datetime import datetime
import hashlib
import heapq
import json
import math
import os
from pathlib import Path, PurePosixPath
import re
import stat

ALGORITHM = 'claim-dag-sha256-v2'
KINDS = {'definition', 'source_reported', 'mathematical_assertion', 'empirical_result', 'hypothesis', 'position'}
WORDING = {'definition', 'reported', 'proposed', 'conditional', 'observed', 'proof_gap', 'proved', 'formally_checked'}
DIMENSIONS = {'citation', 'latex_build', 'argument_review', 'formal_build', 'comparator', 'correspondence', 'empirical', 'novelty', 'independent_review'}
FORMAL_DIMENSIONS = {'formal_build', 'comparator', 'correspondence'}
OUTCOMES = {'not_run', 'pass', 'fail', 'timeout', 'unavailable'}
PAPER_TYPES = {'mathematical', 'empirical', 'causal', 'architecture', 'theory', 'review', 'position'}
SOURCE_STATUSES = {'author_reported', 'source_checked', 'proposal', 'unknown', 'corrected', 'withdrawn'}
HASH = re.compile(r'^[a-f0-9]{64}$')
Record = dict[str, object]


@dataclass(frozen=True)
class Limits:
    max_input_bytes: int = 4 * 1024 * 1024
    max_text_bytes: int = 64 * 1024
    max_values: int = 200_000
    max_json_depth: int = 24
    max_claims: int = 4096
    max_sources: int = 4096
    max_receipts: int = 16384
    max_edges: int = 16384
    max_depth: int = 512
    max_log_bytes: int = 8 * 1024 * 1024
    max_total_log_bytes: int = 64 * 1024 * 1024


DEFAULT_LIMITS = Limits()


@dataclass(frozen=True)
class ValidationResult:
    mode: str
    errors: tuple[str, ...]
    warnings: tuple[str, ...]
    support: tuple[tuple[str, str], ...] = ()

    @property
    def evidence_files_checked(self) -> bool:
        """Whether evidence checks were requested, not whether they succeeded."""
        return self.mode == 'records_and_evidence_files'

    def to_dict(self) -> dict[str, object]:
        return {'scope': 'structural_consistency_only', 'validation_mode': self.mode,
                'fingerprint_algorithm': ALGORITHM,
                'evidence_files_checked': self.evidence_files_checked,
                'errors': list(self.errors), 'warnings': list(self.warnings),
                'support': dict(self.support)}


@dataclass(frozen=True)
class Bundle:
    claims: dict[str, Record]
    sources: dict[str, Record]
    receipts: tuple[Record, ...]
    order: tuple[str, ...]


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _encode(data: object) -> bytes:
    return json.dumps(data, sort_keys=True, ensure_ascii=False, allow_nan=False,
                      separators=(',', ':')).encode('utf-8')


def _text(value: object) -> bool:
    return isinstance(value, str) and bool(value.strip())


def _enum(value: object, choices: set[str]) -> bool:
    return isinstance(value, str) and value in choices


def _digest(value: object) -> bool:
    return isinstance(value, str) and HASH.fullmatch(value) is not None


def _strings(value: object, unique: bool = False) -> bool:
    return isinstance(value, list) and all(_text(v) for v in value) and (not unique or len(set(value)) == len(value))


def _record(value: object) -> Record | None:
    if not isinstance(value, dict) or not all(isinstance(k, str) for k in value):
        return None
    return value


def _fields(value: object, required: set[str], optional: set[str], label: str, errors: list[str]) -> Record | None:
    record = _record(value)
    if record is None:
        errors.append(f'{label}: expected object'); return None
    missing, extra = required - record.keys(), record.keys() - required - optional
    if missing:
        errors.append(f'{label}: missing fields {", ".join(sorted(missing))}')
    if extra:
        errors.append(f'{label}: unknown fields {", ".join(sorted(extra))}')
    return record


def _measure(data: object, limits: Limits) -> None:
    """Bound even Python API input before JSON serialization or graph traversal."""
    stack = [(data, 0)]; count = 0; text_bytes = 0
    while stack:
        value, depth = stack.pop(); count += 1
        if count > limits.max_values:
            raise ValueError('JSON value limit exceeded')
        if depth > limits.max_json_depth:
            raise ValueError('JSON nesting limit exceeded')
        if type(value) is dict:
            if not all(type(k) is str for k in value):
                raise ValueError('JSON object keys must be strings')
            if len(value) > limits.max_values:
                raise ValueError('JSON value limit exceeded')
            stack.extend((k, depth + 1) for k in value)
            stack.extend((v, depth + 1) for v in value.values())
        elif type(value) is list:
            if len(value) > limits.max_values:
                raise ValueError('JSON value limit exceeded')
            stack.extend((v, depth + 1) for v in value)
        elif type(value) is str:
            size = len(value.encode('utf-8')); text_bytes += size
            if size > limits.max_text_bytes:
                raise ValueError('text byte limit exceeded')
            if text_bytes > limits.max_input_bytes:
                raise ValueError('input byte limit exceeded')
        elif value is not None and type(value) not in (bool, int, float):
            raise ValueError('unsupported non-JSON value')
        elif isinstance(value, float) and not math.isfinite(value):
            raise ValueError('non-finite JSON number')
    size = 0
    for chunk in json.JSONEncoder(ensure_ascii=False, allow_nan=False, separators=(',', ':')).iterencode(data):
        size += len(chunk.encode('utf-8'))
        if size > limits.max_input_bytes:
            raise ValueError('input byte limit exceeded')


def _safe_relative(value: object) -> bool:
    if not _text(value):
        return False
    assert isinstance(value, str)
    path = PurePosixPath(value)
    return not (path.is_absolute() or '..' in path.parts or '\\' in value or '\x00' in value or re.match(r'^[A-Za-z]:', value))


def _timestamp(value: object) -> bool:
    if not isinstance(value, str):
        return False
    try:
        return datetime.fromisoformat(value.replace('Z', '+00:00')).utcoffset() is not None
    except ValueError:
        return False


def _formal_shape(value: object, label: str, errors: list[str]) -> None:
    fields = {'target', 'solution', 'dependencies', 'toolchain', 'configuration', 'permitted_axioms', 'enabled_checkers'}
    formal = _fields(value, fields, set(), label, errors)
    if formal is None:
        return
    for name in ('target', 'solution', 'dependencies', 'toolchain', 'configuration'):
        required = {'address', 'sha256'} | ({'role'} if name in ('target', 'solution') else set())
        artifact = _fields(formal.get(name), required, set(), f'{label} {name}', errors)
        if artifact is not None:
            if not _text(artifact.get('address')) or not _digest(artifact.get('sha256')):
                errors.append(f'{label} {name}: address and SHA-256 string digest required')
            if name in ('target', 'solution') and artifact.get('role') != ('challenge' if name == 'target' else 'solution'):
                errors.append(f'{label} {name}: incorrect artifact role')
    if not _strings(formal.get('permitted_axioms'), True):
        errors.append(f'{label}: permitted_axioms must be a unique string list')
    elif 'sorryAx' in formal['permitted_axioms']:
        errors.append(f'{label}: sorryAx cannot be a permitted completion axiom')
    if not _strings(formal.get('enabled_checkers'), True) or not formal.get('enabled_checkers'):
        errors.append(f'{label}: enabled_checkers must be a nonempty unique string list')


def _receipt_shape(receipt: Record, errors: list[str]) -> None:
    label = f'receipt {receipt.get("id")}'
    common = {'id', 'claim_id', 'fingerprint_algorithm', 'claim_fingerprint', 'dimension', 'outcome', 'current'}
    outcome, dimension = receipt.get('outcome'), receipt.get('dimension')
    required = common | ({'reason'} if outcome == 'not_run' else {'checker', 'tool_version', 'command', 'scope', 'checked_at', 'environment', 'log', 'log_sha256'})
    optional: set[str] = set()
    if outcome != 'not_run' and _enum(dimension, FORMAL_DIMENSIONS):
        required.add('formal_fingerprint')
        if dimension == 'comparator':
            if outcome == 'pass': required.add('details')
            else: optional.add('details')
    _fields(receipt, required, optional, label, errors)
    if not _text(receipt.get('claim_id')) or receipt.get('fingerprint_algorithm') != ALGORITHM or not _digest(receipt.get('claim_fingerprint')):
        errors.append(f'{label}: v2 claim identity required')
    if not _enum(dimension, DIMENSIONS) or not _enum(outcome, OUTCOMES) or type(receipt.get('current')) is not bool:
        errors.append(f'{label}: invalid dimension, outcome or current flag')
    if outcome == 'not_run':
        if not _text(receipt.get('reason')): errors.append(f'{label}: not_run reason required')
        return
    if not all(_text(receipt.get(k)) for k in ('checker', 'tool_version', 'command', 'scope', 'environment')):
        errors.append(f'{label}: executed/attempted check provenance required')
    if not _timestamp(receipt.get('checked_at')):
        errors.append(f'{label}: checked_at must include an ISO timestamp timezone')
    if not _safe_relative(receipt.get('log')) or not _digest(receipt.get('log_sha256')):
        errors.append(f'{label}: confined log path and SHA-256 string digest required')
    if _enum(dimension, FORMAL_DIMENSIONS) and not _digest(receipt.get('formal_fingerprint')):
        errors.append(f'{label}: formal subject digest required')
    if 'details' in receipt:
        details = _fields(receipt['details'], {'dependency_scope', 'observed_axioms', 'checkers_run'}, set(), label+' details', errors)
        if details is not None and (details.get('dependency_scope') != 'transitive' or not _strings(details.get('observed_axioms'), True) or not _strings(details.get('checkers_run'), True)):
            errors.append(f'{label}: transitive axiom/checkers_run details required')


def _parse(data: object, limits: Limits) -> tuple[Bundle | None, list[str]]:
    errors: list[str] = []
    try:
        _measure(data, limits)
    except (ValueError, UnicodeError, RecursionError) as exc:
        return None, [str(exc)]
    root = _fields(data, {'schema_version', 'fingerprint_algorithm', 'brief', 'sources', 'claims', 'receipts'}, {'history'}, 'bundle', errors)
    if root is None:
        return None, errors
    if type(root.get('schema_version')) is not int or root['schema_version'] != 2:
        errors.append('schema_version must be integer 2; v1 requires explicit draft migration and revalidation, never receipt promotion')
    if root.get('fingerprint_algorithm') != ALGORITHM:
        errors.append(f'fingerprint_algorithm must be {ALGORITHM}')
    brief = _fields(root.get('brief'), {'question', 'contribution', 'paper_type'}, set(), 'brief', errors)
    if brief is not None and (not _text(brief.get('question')) or not _text(brief.get('contribution')) or not _enum(brief.get('paper_type'), PAPER_TYPES)):
        errors.append('brief: nonempty question/contribution and supported paper_type required')
    if 'history' in root and not _strings(root['history']):
        errors.append('history: expected string list')
    groups: dict[str, dict[str, Record]] = {}
    for name, maximum in (('claims', limits.max_claims), ('sources', limits.max_sources), ('receipts', limits.max_receipts)):
        records = root.get(name); index: dict[str, Record] = {}; groups[name] = index
        if not isinstance(records, list):
            errors.append(f'{name}: expected list of records'); continue
        if len(records) > maximum:
            errors.append(f'{name}: {name[:-1]} limit exceeded'); continue
        for value in records:
            record = _record(value)
            if record is None or not _text(record.get('id')):
                errors.append(f'{name}: record with nonempty string id required'); continue
            key = str(record['id'])
            if key in index: errors.append(f'{name}: duplicate id {key}')
            index[key] = record
    if not groups['claims']:
        errors.append('at least one claim required')
    for key, source in groups['sources'].items():
        _fields(source, {'id', 'address', 'revision', 'status', 'inspected'}, {'citation_key'}, f'source {key}', errors)
        if not all(_text(source.get(k)) for k in ('address', 'revision', 'inspected')) or not _enum(source.get('status'), SOURCE_STATUSES):
            errors.append(f'source {key}: invalid provenance/status')
        if 'citation_key' in source and not _text(source['citation_key']):
            errors.append(f'source {key}: citation_key must be nonempty text')
    edge_count = 0
    for key, claim in groups['claims'].items():
        _fields(claim, {'id', 'revision', 'kind', 'statement', 'wording', 'assumptions', 'source_ids', 'depends_on', 'gaps'}, {'formal'}, f'claim {key}', errors)
        if type(claim.get('revision')) is not int or claim['revision'] < 1 or not _text(claim.get('statement')):
            errors.append(f'claim {key}: positive revision and statement required')
        if not _enum(claim.get('kind'), KINDS) or not _enum(claim.get('wording'), WORDING):
            errors.append(f'claim {key}: unsupported kind or wording')
        if claim.get('wording') in ('proved', 'formally_checked') and claim.get('kind') not in ('mathematical_assertion', 'source_reported'):
            errors.append(f'claim {key}: proof wording requires mathematical/source-result kind')
        if claim.get('wording') == 'observed' and claim.get('kind') != 'empirical_result':
            errors.append(f'claim {key}: observed wording requires empirical_result kind')
        if claim.get('wording') == 'definition' and claim.get('kind') != 'definition':
            errors.append(f'claim {key}: definition wording requires definition kind')
        for field in ('assumptions', 'source_ids', 'gaps'):
            if not _strings(claim.get(field), True): errors.append(f'claim {key}: {field} must be a unique string list')
        if claim.get('kind') == 'source_reported' and not claim.get('source_ids'):
            errors.append(f'claim {key}: source_reported needs source_ids')
        if 'formal' in claim: _formal_shape(claim['formal'], f'claim {key} formal', errors)
        deps = claim.get('depends_on')
        if not isinstance(deps, list):
            errors.append(f'claim {key}: depends_on must be typed edge list'); continue
        edge_count += len(deps); seen: set[str] = set()
        for value in deps:
            edge = _record(value); role = edge.get('role') if edge is not None else None
            extra = {'rationale'} if role == 'background' else {'assumption'} if role == 'assumption' else set()
            edge = _fields(value, {'claim_id', 'role'} | extra, set(), f'claim {key} dependency', errors)
            if edge is None: continue
            if not _text(edge.get('claim_id')) or not _enum(role, {'necessary', 'background', 'assumption'}):
                errors.append(f'claim {key}: invalid dependency identity/role'); continue
            dep = str(edge['claim_id'])
            if dep in seen: errors.append(f'claim {key}: duplicate dependency {dep}')
            seen.add(dep)
            if role == 'background' and not _text(edge.get('rationale')):
                errors.append(f'claim {key}: background rationale required')
            if role == 'assumption':
                if claim.get('wording') != 'conditional': errors.append(f'claim {key}: assumption edges require conditional wording')
                if not _text(edge.get('assumption')) or not isinstance(claim.get('assumptions'), list) or edge.get('assumption') not in claim['assumptions']:
                    errors.append(f'claim {key}: assumption edge must name a declared assumption')
    if edge_count > limits.max_edges: errors.append('dependency edge limit exceeded')
    for receipt in groups['receipts'].values(): _receipt_shape(receipt, errors)
    if errors:
        return None, errors
    claims, sources = groups['claims'], groups['sources']
    for key, claim in claims.items():
        for sid in claim['source_ids']:
            if sid not in sources: errors.append(f'claim {key}: unknown source {sid}')
        for edge in claim['depends_on']:
            if edge['claim_id'] not in claims: errors.append(f'claim {key}: unknown dependency {edge["claim_id"]}')
    for receipt in groups['receipts'].values():
        if receipt['claim_id'] not in claims: errors.append(f'receipt {receipt["id"]}: unknown claim')
    if errors:
        return None, errors
    remaining = {k: len(c['depends_on']) for k, c in claims.items()}
    parents: dict[str, list[str]] = {k: [] for k in claims}
    for key, claim in claims.items():
        for edge in claim['depends_on']: parents[edge['claim_id']].append(key)
    ready = [k for k, count in remaining.items() if count == 0]; heapq.heapify(ready)
    order: list[str] = []; depths: dict[str, int] = {}
    while ready:
        key = heapq.heappop(ready); order.append(key)
        depths[key] = 1 + max((depths[e['claim_id']] for e in claims[key]['depends_on']), default=0)
        if depths[key] > limits.max_depth:
            return None, ['dependency depth limit exceeded']
        for parent in parents[key]:
            remaining[parent] -= 1
            if remaining[parent] == 0: heapq.heappush(ready, parent)
    if len(order) != len(claims):
        return None, ['cyclic claim dependencies']
    return Bundle(claims, sources, tuple(groups['receipts'].values()), tuple(order)), []


def _fingerprints(bundle: Bundle) -> dict[str, str]:
    sources = {k: sha256_bytes(_encode(v)) for k, v in bundle.sources.items()}
    result: dict[str, str] = {}
    for key in bundle.order:
        claim = bundle.claims[key]
        content = {k: v for k, v in claim.items() if k not in ('wording', 'depends_on', 'source_ids')}
        node = {'algorithm': ALGORITHM, 'content': content,
                'sources': {sid: sources[sid] for sid in sorted(claim['source_ids'])},
                'dependencies': [{'edge': edge, 'digest': result[edge['claim_id']]} for edge in sorted(claim['depends_on'], key=lambda e: e['claim_id'])]}
        result[key] = sha256_bytes(_encode(node))
    return result


def claim_fingerprints(data: object, *, limits: Limits = DEFAULT_LIMITS) -> dict[str, str]:
    parsed, errors = _parse(data, limits)
    if parsed is None: raise ValueError('; '.join(errors))
    return _fingerprints(parsed)


def claim_fingerprint(data: object, claim_id: str, *, limits: Limits = DEFAULT_LIMITS) -> str:
    fingerprints = claim_fingerprints(data, limits=limits)
    if claim_id not in fingerprints: raise ValueError(f'unknown claim {claim_id}')
    return fingerprints[claim_id]


def formal_fingerprint(formal: object) -> str:
    errors: list[str] = []
    _measure(formal, DEFAULT_LIMITS)
    _formal_shape(formal, 'formal subject', errors)
    if errors: raise ValueError('; '.join(errors))
    return sha256_bytes(_encode({'algorithm': 'formal-subject-sha256-v2', 'subject': formal}))


def _read_regular(path: Path, maximum: int, label: str) -> tuple[str, int]:
    """Incremental digest with regular-file and byte checks; never follow a final symlink."""
    flags = os.O_RDONLY | getattr(os, 'O_NONBLOCK', 0) | getattr(os, 'O_NOFOLLOW', 0)
    fd = os.open(path, flags)
    with os.fdopen(fd, 'rb') as stream:
        info = os.fstat(stream.fileno())
        if not stat.S_ISREG(info.st_mode): raise ValueError(f'{label}: regular file required')
        if info.st_size > maximum: raise ValueError(f'{label} byte limit exceeded')
        digest = hashlib.sha256(); size = 0
        while chunk := stream.read(min(65536, maximum - size + 1)):
            size += len(chunk)
            if size > maximum: raise ValueError(f'{label} byte limit exceeded')
            digest.update(chunk)
    return digest.hexdigest(), size


def _validate(data: object, base_dir: Path | None, mode: str, limits: Limits) -> ValidationResult:
    warnings = ['Evidence files not inspected; record-only validation.'] if mode == 'records_only' else []
    parsed, errors = _parse(data, limits)
    if parsed is None: return ValidationResult(mode, tuple(errors), tuple(warnings))
    fingerprints = _fingerprints(parsed)
    subjects = {k: formal_fingerprint(c['formal']) for k, c in parsed.claims.items() if 'formal' in c}
    designated: dict[tuple[str, str], list[Record]] = {}
    for r in parsed.receipts:
        if r['current']: designated.setdefault((r['claim_id'], r['dimension']), []).append(r)
    for (key, dimension), records in designated.items():
        if len(records) > 1: errors.append(f'claim {key}: multiple current receipts for {dimension}')
    active: dict[tuple[str, str], Record] = {}; total_bytes = 0
    log_cache: dict[Path, tuple[str, int]] = {}
    for r in parsed.receipts:
        key, rid, dimension = str(r['claim_id']), str(r['id']), str(r['dimension'])
        fresh = r['claim_fingerprint'] == fingerprints[key]
        if not fresh: warnings.append(f'receipt {rid}: stale claim content; not current evidence')
        if r['outcome'] == 'not_run':
            warnings.append(f'receipt {rid}: not_run is not evidence'); continue
        valid = fresh
        if dimension in FORMAL_DIMENSIONS and r['formal_fingerprint'] != subjects.get(key):
            if r['current']: errors.append(f'receipt {rid}: formal subject mismatch')
            else: warnings.append(f'receipt {rid}: stale historical formal subject')
            valid = False
        if base_dir is not None:
            try:
                base = base_dir.resolve(strict=True)
                if not base.is_dir(): raise ValueError('evidence root must be a directory')
                path = (base / str(r['log'])).resolve(strict=True)
                if not path.is_relative_to(base): raise ValueError('escaped log path')
                if path not in log_cache:
                    allowance = min(limits.max_log_bytes, limits.max_total_log_bytes - total_bytes)
                    label = 'total log' if allowance < limits.max_log_bytes else 'log'
                    digest, size = _read_regular(path, allowance, label)
                    total_bytes += size; log_cache[path] = (digest, size)
                if log_cache[path][0] != r['log_sha256']: raise ValueError('log hash mismatch')
            except (OSError, ValueError, RuntimeError) as exc:
                errors.append(f'receipt {rid}: {exc}'); valid = False
        if r['current'] and len(designated[(key, dimension)]) == 1 and valid:
            active[(key, dimension)] = r
    states: dict[str, str] = {}
    for key in parsed.order:
        claim = parsed.claims[key]; issues: list[str] = []
        closing = claim['wording'] in ('proved', 'formally_checked')
        if claim['gaps'] or claim['wording'] == 'proof_gap': issues.append('open gaps prohibit unconditional completion')
        current_argument = designated.get((key, 'argument_review'), [])
        if any(r['outcome'] == 'fail' for r in current_argument): issues.append('current argument review failed')
        required = ('argument_review',) if claim['wording'] == 'proved' else ('formal_build', 'comparator', 'correspondence') if claim['wording'] == 'formally_checked' else ()
        if claim['wording'] == 'formally_checked' and 'formal' not in claim:
            issues.append('formally_checked needs explicit formal subject')
        for dimension in required:
            if active.get((key, dimension), {}).get('outcome') != 'pass':
                issues.append(f'wording needs current passing {dimension} receipt')
        comparator = active.get((key, 'comparator'))
        if comparator and comparator['outcome'] == 'pass':
            formal = claim.get('formal'); details = comparator['details']
            policy_errors: list[str] = []
            if not isinstance(formal, dict):
                policy_errors.append('comparator needs explicit formal subject')
            else:
                if 'sorryAx' in details['observed_axioms'] or not set(details['observed_axioms']).issubset(set(formal['permitted_axioms'])):
                    policy_errors.append('unpermitted solution/dependency axiom')
                if set(details['checkers_run']) != set(formal['enabled_checkers']):
                    policy_errors.append('checkers_run differs from enabled checker policy')
            # An internally contradictory pass is invalid even for attributed work.
            # It also blocks this node from becoming a parent's background support.
            issues.extend(policy_errors)
            if not closing: errors.extend(f'claim {key}: {issue}' for issue in policy_errors)
        for edge in claim['depends_on']:
            dep, role = edge['claim_id'], edge['role']; state = states[dep]
            if role == 'necessary' and state not in ('definition', 'complete_record'):
                issues.append(f'necessary dependency {dep} is unresolved ({state})')
            elif role == 'background':
                child = parsed.claims[dep]
                eligible = state == 'definition' or (child['kind'] == 'source_reported' and state in ('attributed', 'complete_record'))
                if not eligible: issues.append(f'background dependency {dep} is not eligible ({state})')
            elif role == 'assumption':
                warnings.append(f'claim {key}: dependency {dep} is explicitly assumed, not discharged')
        source_ok = all(parsed.sources[sid]['status'] in ('author_reported', 'source_checked') for sid in claim['source_ids'])
        if claim['kind'] == 'source_reported' and not source_ok: issues.append('supporting source status requires review')
        if closing:
            errors.extend(f'claim {key}: {issue}' for issue in issues)
        elif issues:
            warnings.extend(f'claim {key}: {issue}' for issue in issues)
        if issues: states[key] = 'unresolved'
        elif closing: states[key] = 'complete_record'
        elif claim['kind'] == 'definition' and claim['wording'] == 'definition': states[key] = 'definition'
        elif claim['kind'] == 'source_reported' and claim['wording'] == 'reported': states[key] = 'attributed'
        elif claim['wording'] == 'conditional': states[key] = 'conditional'
        else: states[key] = 'unreviewed'
    return ValidationResult(mode, tuple(errors), tuple(warnings), tuple(sorted(states.items())))


def validate_records(data: object, *, limits: Limits = DEFAULT_LIMITS) -> ValidationResult:
    """Explicit records-only validation; log files are NOT inspected."""
    return _validate(data, None, 'records_only', limits)


def validate_bundle(data: object, base_dir: Path, *, limits: Limits = DEFAULT_LIMITS) -> ValidationResult:
    """Evidence validation requires an explicit directory; never silently skip it."""
    if not isinstance(base_dir, Path) or not base_dir.is_dir():
        return ValidationResult('records_and_evidence_files', ('evidence directory required',), ())
    return _validate(data, base_dir, 'records_and_evidence_files', limits)


def load_json(path: Path, *, limits: Limits = DEFAULT_LIMITS) -> object:
    def constant(value: str) -> object:
        raise ValueError(f'non-JSON numeric constant: {value}')
    def unique(pairs: list[tuple[str, object]]) -> Record:
        result: Record = {}
        for key, value in pairs:
            if key in result: raise ValueError(f'duplicate JSON field: {key}')
            result[key] = value
        return result
    flags = os.O_RDONLY | getattr(os, 'O_NONBLOCK', 0)
    fd = os.open(path, flags)
    with os.fdopen(fd, 'rb') as stream:
        if not stat.S_ISREG(os.fstat(stream.fileno()).st_mode): raise ValueError('input must be a regular file')
        raw = stream.read(limits.max_input_bytes + 1)
    if len(raw) > limits.max_input_bytes: raise ValueError('input byte limit exceeded')
    return json.loads(raw.decode('utf-8'), parse_constant=constant, object_pairs_hook=unique)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('bundle', type=Path)
    args = parser.parse_args()
    try:
        path = args.bundle.resolve(strict=True)
        result = validate_bundle(load_json(path), path.parent)
    except (OSError, ValueError, UnicodeError, RecursionError, RuntimeError) as exc:
        result = ValidationResult('records_and_evidence_files', (f'Cannot validate bundle: {exc}',), ())
    print(json.dumps(result.to_dict(), indent=2, ensure_ascii=True))
    return 2 if result.errors else 0


if __name__ == '__main__':
    raise SystemExit(main())
