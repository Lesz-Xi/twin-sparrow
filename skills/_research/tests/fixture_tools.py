"""Explicitly synthetic records shared by isolated contract tests."""
from __future__ import annotations
import importlib.util
from pathlib import Path
import sys

MODULE_PATH = Path(__file__).resolve().parents[1] / 'validate_bundle.py'
spec = importlib.util.spec_from_file_location('research_contract_v2', MODULE_PATH)
assert spec is not None and spec.loader is not None
contract = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = contract
spec.loader.exec_module(contract)
ALGORITHM = 'claim-dag-sha256-v2'
LOG = b'Synthetic fixture, not mathematical verification.\n'


def claim(cid='C1', wording='reported', dependencies=None):
    return {'id': cid, 'revision': 1, 'kind': 'mathematical_assertion',
            'statement': 'Synthetic statement '+cid, 'wording': wording,
            'assumptions': [], 'source_ids': [], 'depends_on': dependencies or [], 'gaps': []}


def edge(cid, role='necessary', **extra):
    return {'claim_id': cid, 'role': role, **extra}


def fixture(claims=None):
    return {'schema_version': 2, 'fingerprint_algorithm': ALGORITHM,
            'brief': {'question': 'Synthetic audit question?', 'contribution': 'Record test only.', 'paper_type': 'mathematical'},
            'sources': [], 'claims': claims if claims is not None else [claim()], 'receipts': []}


def source_claim(cid='L'):
    c = claim(cid); c['kind'] = 'source_reported'; c['source_ids'] = ['S1']
    return c


def add_source(data):
    data['sources'].append({'id': 'S1', 'address': 'https://example.invalid/pinned', 'revision': 'fixture-v1', 'status': 'author_reported', 'inspected': 'Synthetic theorem statement; not an actual source.'})


def formal_subject():
    def artifact(name, digit):
        return {'address': 'fixture:'+name, 'sha256': digit*64}
    return {'target': {'role': 'challenge', **artifact('target', 'a')},
            'solution': {'role': 'solution', **artifact('solution', 'b')},
            'dependencies': artifact('dependencies', 'c'),
            'toolchain': artifact('toolchain', 'd'),
            'configuration': artifact('configuration', 'e'),
            'permitted_axioms': ['propext', 'Quot.sound', 'Classical.choice'],
            'enabled_checkers': ['lean_kernel']}


def add_receipt(data, cid='C1', dimension='argument_review', outcome='pass', current=True):
    receipt = {'id': 'R'+str(len(data['receipts'])+1), 'claim_id': cid,
               'fingerprint_algorithm': ALGORITHM, 'claim_fingerprint': contract.claim_fingerprint(data, cid),
               'dimension': dimension, 'outcome': outcome, 'current': current}
    if outcome == 'not_run':
        receipt['reason'] = 'Synthetic test: not executed.'
    else:
        receipt.update({'checker': 'Synthetic author fixture', 'tool_version': 'fixture-only',
                        'command': 'No proof command executed', 'scope': 'Synthetic record behavior only',
                        'checked_at': '2026-10-08T00:00:00Z', 'environment': 'Synthetic offline fixture',
                        'log': 'check.txt', 'log_sha256': contract.sha256_bytes(LOG)})
        if dimension in {'formal_build', 'comparator', 'correspondence'}:
            formal = next(c for c in data['claims'] if c['id'] == cid)['formal']
            receipt['formal_fingerprint'] = contract.formal_fingerprint(formal)
            if dimension == 'comparator':
                receipt['details'] = {'dependency_scope': 'transitive', 'observed_axioms': ['propext'], 'checkers_run': ['lean_kernel']}
    data['receipts'].append(receipt)
    return receipt


def proved_bundle():
    data = fixture([claim(wording='proved')]); add_receipt(data)
    return data


def formal_bundle():
    c = claim(wording='formally_checked'); c['formal'] = formal_subject()
    data = fixture([c])
    for dimension in ('formal_build', 'comparator', 'correspondence'):
        add_receipt(data, dimension=dimension)
    return data
