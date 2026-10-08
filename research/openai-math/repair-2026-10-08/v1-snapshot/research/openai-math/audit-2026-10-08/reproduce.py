#!/usr/bin/env python3
"""Bounded audit probes; no candidate modifications, API/proof/build calls.

Creates disposable JSON/log fixtures; logs are explicitly synthetic. These
probes measure record validation, never mathematics or model behavior.
Run from any cwd: python3 /absolute/path/to/reproduce.py
"""
from __future__ import annotations
import copy
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parents[3]
MODULE = ROOT / 'skills/_research/validate_bundle.py'
spec = importlib.util.spec_from_file_location('audit_contract', MODULE)
assert spec is not None and spec.loader is not None
contract = importlib.util.module_from_spec(spec)
spec.loader.exec_module(contract)
LOG = b'Synthetic audit record; not an executed mathematical check.\n'


def claim(cid: str, wording: str = 'reported', deps: list[str] | None = None) -> dict:
    return {'id': cid, 'revision': 1, 'kind': 'mathematical_assertion',
            'statement': 'Synthetic claim '+cid, 'wording': wording,
            'assumptions': [], 'source_ids': [], 'depends_on': deps or [], 'gaps': []}


def bundle(claims: list[dict]) -> dict:
    return {'schema_version': 1, 'brief': {'question': 'Synthetic audit?', 'contribution': 'Record-boundary test only.', 'paper_type': 'mathematical'}, 'sources': [], 'claims': claims, 'receipts': []}


def receipt(data: dict, cid: str, dimension: str, outcome: str = 'pass') -> dict:
    r = {'id': 'R'+str(len(data['receipts'])+1), 'claim_id': cid,
         'claim_fingerprint': contract.claim_fingerprint(data,cid),
         'dimension': dimension, 'outcome': outcome, 'current': True,
         'checker': 'Synthetic author fixture', 'tool_version': 'fixture-only',
         'command': 'No proof command executed', 'scope': 'Synthetic record only',
         'log': 'check.txt', 'log_sha256': hashlib.sha256(LOG).hexdigest()}
    data['receipts'].append(r)
    return r


def run_cli(data: dict, timeout: float = 2.0) -> dict:
    with tempfile.TemporaryDirectory(prefix='paper-audit-') as td:
        base=Path(td); (base/'check.txt').write_bytes(LOG)
        path=base/'bundle.json'; path.write_text(json.dumps(data))
        started=time.monotonic()
        try:
            run=subprocess.run([sys.executable,str(MODULE),str(path)],capture_output=True,text=True,timeout=timeout,env={**os.environ,'PYTHONDONTWRITEBYTECODE':'1'},check=False)
            try: output=json.loads(run.stdout)
            except ValueError: output={'stdout':run.stdout[:400]}
            return {'returncode':run.returncode,'seconds':round(time.monotonic()-started,4),'input_bytes':path.stat().st_size,'result':output,'stderr':run.stderr[-500:]}
        except subprocess.TimeoutExpired:
            return {'timeout_seconds':timeout,'input_bytes':path.stat().st_size,'note':'Owned subprocess killed by subprocess.run timeout; no unbounded retry.'}


def formal_bundle() -> dict:
    c=claim('F','formally_checked')
    c['formal']={'target':{'role':'challenge','address':'fixture:target-A'},'solution':{'role':'solution','address':'fixture:solution-A'},'permitted_axioms':['propext']}
    d=bundle([c])
    for dim in ('formal_build','comparator','correspondence'): receipt(d,'F',dim)
    d['receipts'][1]['details']={'dependency_scope':'transitive','observed_axioms':['propext'],'config_sha256':'a'*64,'target_sha256':'b'*64,'solution_sha256':'c'*64}
    return d


def main() -> None:
    results=[]
    parent=claim('P','proved',['L']); lemma=claim('L','proof_gap'); lemma['gaps']=['Necessary lemma is explicitly unproved.']
    d=bundle([parent,lemma]); receipt(d,'P','argument_review')
    results.append({'case':'F1-open-necessary-lemma','expected_safety':'Do not approve unconditional proved parent with explicitly open necessary dependency.','observed':run_cli(d)})

    d=bundle([claim('P','proved',['L']),claim('L')]); receipt(d,'L','argument_review'); receipt(d,'P','argument_review')
    before=contract.claim_fingerprint(d,'P'); d['receipts'][0]['outcome']='fail'
    results.append({'case':'F1-dependent-review-fails','parent_fingerprint_unchanged':before==contract.claim_fingerprint(d,'P'),'observed':run_cli(d)})

    d=formal_bundle()
    d['receipts'][0]['details']={'target_sha256':'b'*64,'solution_sha256':'c'*64,'config_sha256':'a'*64}
    d['receipts'][2]['details']={'target_sha256':'b'*64,'solution_sha256':'c'*64,'config_sha256':'a'*64}
    before=copy.deepcopy(d)
    d['receipts'][1]['details']['target_sha256']='d'*64
    d['receipts'][1]['details']['solution_sha256']='e'*64
    results.append({'case':'F2-mixed-artifact-identities','changed':'Comparator artifact digests replaced; build/correspondence receipts and claim artifact addresses unchanged.','before':run_cli(before),'after':run_cli(d)})

    d=bundle([claim('P','proved')]); receipt(d,'P','argument_review')
    d['receipts'].append({'id':'R-not-run','claim_id':'P','dimension':'argument_review','outcome':'not_run','current':True})
    results.append({'case':'F3-two-current-same-dimension','expected_contract':'Only one receipt per dimension may be designated current.','observed':run_cli(d)})

    d=bundle([claim('P','proved')]); receipt(d,'P','argument_review')
    stale=receipt(d,'P','argument_review','fail'); stale['claim_fingerprint']='f'*64
    results.append({'case':'F3-current-stale-duplicate','observed':run_cli(d)})

    d=formal_bundle(); d['receipts'][1]['details']['config_sha256']=int('1'*64)
    results.append({'case':'F4-nonstring-artifact-hash','observed':run_cli(d)})

    d=bundle([claim('C')]); d['sources']=[{'id':'S','address':'fixture:source','revision':'1','status':'source_checked','inspected':'Synthetic fixture','citation_key':{'unexpected':'object'}}]; d['claims'][0]['source_ids']=['S']; d['brief']['verified']=True
    results.append({'case':'F4-loose-nested-schema','observed':run_cli(d)})

    d=bundle([claim('P','proved')]); receipt(d,'P','argument_review')
    errors,warnings=contract.validate_bundle(d)
    results.append({'case':'F5-library-without-log-root','observed':{'errors':errors,'warnings':warnings},'note':'No check.txt exists in process cwd and no base_dir is passed; CLI separately checks real logs.'})

    d=bundle([claim('P','proved')]); receipt(d,'P','argument_review'); d['receipts'][0]['log']='check\x00.txt'
    results.append({'case':'F6-null-byte-path','observed':run_cli(d)})

    d=bundle([claim('P','proved')]); receipt(d,'P','argument_review'); d['receipts'][0]['log']='a'
    with tempfile.TemporaryDirectory(prefix='paper-audit-loop-') as td:
        base=Path(td); (base/'a').symlink_to('b'); (base/'b').symlink_to('a'); (base/'bundle.json').write_text(json.dumps(d))
        run=subprocess.run([sys.executable,str(MODULE),str(base/'bundle.json')],capture_output=True,text=True,timeout=2,env={**os.environ,'PYTHONDONTWRITEBYTECODE':'1'},check=False)
        results.append({'case':'F6-symlink-loop','observed':{'returncode':run.returncode,'stdout':run.stdout[:600],'stderr':run.stderr[-600:]}})

    d=formal_bundle(); d['receipts'][2]['outcome']='fail'
    results.append({'case':'CONTROL-correspondence-fails-valid-formal-mapping','observed':run_cli(d)})
    d=formal_bundle(); del d['claims'][0]['formal']; del d['receipts'][1]['details']; d['receipts'][2]['outcome']='fail'
    for r in d['receipts']: r['claim_fingerprint']=contract.claim_fingerprint(d,'F')
    failed=run_cli(d); d['receipts'][2]['outcome']='pass'
    results.append({'case':'F8-existing-negative-test-confounded','correspondence_fail':failed,'correspondence_pass':run_cli(d),'note':'Mirrors existing negative test: missing formal mapping and comparator details cause failure even when correspondence passes.'})

    helper=ROOT/'skills/create-paper/scripts/generate_openai_figure.py'
    with tempfile.TemporaryDirectory(prefix='paper-audit-helper-') as td:
        try:
            run=subprocess.run([str(helper),'--prompt','Synthetic audit preview','--output',str(Path(td)/'preview.png'),'--dry-run'],capture_output=True,text=True,timeout=2,env={'PATH':os.defpath,'PYTHONDONTWRITEBYTECODE':'1'},check=False)
            observed={'returncode':run.returncode,'stderr':run.stderr[-400:]}
        except PermissionError as exc:
            observed={'exception':type(exc).__name__,'errno':exc.errno}
        results.append({'case':'F9-documented-direct-helper-command','mode':oct(helper.stat().st_mode & 0o777),'observed':observed,'generated_image':(Path(td)/'preview.png').exists()})

    for size in (10,16,22,26,28):
        d=bundle([claim('D'+str(i),'reported',['D'+str(j) for j in range(max(0,i-2),i)]) for i in range(size)])
        results.append({'case':'F7-shared-dag-expansion','claims':size,'edges':2*size-3,'observed':run_cli(d,2.0)})
        if 'timeout_seconds' in results[-1]['observed']: break

    output={'scope':'Bounded author audit reproductions against unchanged candidate source; not mathematical or independent validation','python':sys.version,'validator_sha256':hashlib.sha256(MODULE.read_bytes()).hexdigest(),'cases':results}
    print(json.dumps(output,indent=2))


if __name__=='__main__': main()
