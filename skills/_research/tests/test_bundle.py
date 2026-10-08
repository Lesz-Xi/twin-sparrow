"""Inherited validation boundaries adapted to v2; no theorem certification."""
from __future__ import annotations
import copy
from dataclasses import replace
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from fixture_tools import contract, fixture, claim, edge, source_claim, add_source, add_receipt, proved_bundle, formal_bundle, formal_subject, LOG, MODULE_PATH


class BundleTests(unittest.TestCase):
    def invalid(self, data, fragment):
        errors = contract.validate_records(data).errors
        self.assertTrue(any(fragment in error for error in errors), errors)

    def test_valid_reported_claim_does_not_require_a_proof(self):
        data=fixture([source_claim('C1')]); add_source(data)
        self.assertEqual(contract.validate_records(data).errors,())

    def test_not_an_object(self):
        self.invalid([], 'bundle: expected object')

    def test_schema_version_boolean_is_not_integer(self):
        data=fixture(); data['schema_version']=True
        self.invalid(data,'schema_version must be integer 2')

    def test_unknown_field_rejected(self):
        data=fixture(); data['verified']=True
        self.invalid(data,'unknown fields verified')

    def test_required_fields(self):
        for key in ('brief','claims','sources','receipts','fingerprint_algorithm'):
            with self.subTest(key=key):
                data=fixture(); del data[key]; self.invalid(data,'missing fields')

    def test_malformed_records_are_diagnostics_not_crashes(self):
        for key in ('claims','sources','receipts'):
            with self.subTest(key=key):
                data=fixture(); data[key]=[None,'bad',{'id':[]}]
                self.invalid(data,'record with nonempty string id')

    def test_duplicate_claim(self):
        data=fixture(); data['claims'].append(copy.deepcopy(data['claims'][0]))
        self.invalid(data,'claims: duplicate id C1')

    def test_duplicate_source(self):
        data=fixture([source_claim()]); add_source(data); data['sources'].append(copy.deepcopy(data['sources'][0]))
        self.invalid(data,'sources: duplicate id S1')

    def test_unknown_source(self):
        data=fixture(); data['claims'][0]['source_ids']=['missing']
        self.invalid(data,'unknown source missing')

    def test_unknown_dependency(self):
        data=fixture([claim(dependencies=[edge('missing')])])
        self.invalid(data,'unknown dependency missing')

    def test_self_dependency(self):
        self.invalid(fixture([claim(dependencies=[edge('C1')])]),'cyclic claim dependencies')

    def test_indirect_cycle(self):
        self.invalid(fixture([claim('A',dependencies=[edge('B')]),claim('B',dependencies=[edge('A')])]),'cyclic claim dependencies')

    def test_duplicate_dependency_role_cannot_change_meaning(self):
        data=fixture([claim('A'),claim('B',dependencies=[edge('A'),edge('A','background',rationale='Duplicate with different role.')])])
        self.invalid(data,'duplicate dependency A')

    def test_wording_enum(self):
        data=fixture(); data['claims'][0]['wording']='consensus'
        self.invalid(data,'unsupported kind or wording')

    def test_reported_source_result_requires_source(self):
        data=fixture([source_claim()]); data['claims'][0]['source_ids']=[]
        self.invalid(data,'source_reported needs source_ids')

    def test_own_gap_prevents_proved_wording(self):
        data=proved_bundle(); data['claims'][0]['gaps']=['Unresolved argument.']
        data['receipts'][0]['claim_fingerprint']=contract.claim_fingerprint(data,'C1')
        self.invalid(data,'open gaps prohibit unconditional completion')

    def test_latex_build_does_not_authorize_proved_wording(self):
        data=fixture([claim(wording='proved')]); add_receipt(data,dimension='latex_build')
        self.assertEqual(contract.validate_records(data).errors,('claim C1: wording needs current passing argument_review receipt',))

    def test_empirical_examples_do_not_authorize_proof(self):
        data=fixture([claim(wording='proved')]); add_receipt(data,dimension='empirical')
        self.assertEqual(contract.validate_records(data).errors,('claim C1: wording needs current passing argument_review receipt',))

    def test_formal_build_alone_does_not_authorize_completion(self):
        data=formal_bundle(); data['receipts']=data['receipts'][:1]
        self.assertEqual(set(contract.validate_records(data).errors),{'claim C1: wording needs current passing comparator receipt','claim C1: wording needs current passing correspondence receipt'})

    def test_stale_after_assumption_change(self):
        data=fixture(); add_receipt(data); data['claims'][0]['assumptions']=['Stronger premise.']
        result=contract.validate_records(data)
        self.assertEqual(result.errors,()); self.assertTrue(any('stale' in w for w in result.warnings))

    def test_source_revision_changes_fingerprint(self):
        data=fixture([source_claim('C1')]); add_source(data)
        before=contract.claim_fingerprint(data,'C1'); data['sources'][0]['revision']='v2'
        self.assertNotEqual(before,contract.claim_fingerprint(data,'C1'))

    def test_transitive_content_changes_fingerprint(self):
        data=fixture([claim('A'),claim('B',dependencies=[edge('A')]),claim('P',dependencies=[edge('B')])])
        before=contract.claim_fingerprint(data,'P'); data['claims'][0]['statement']='Changed leaf'
        self.assertNotEqual(before,contract.claim_fingerprint(data,'P'))

    def test_history_and_receipts_do_not_change_content(self):
        data=fixture(); before=contract.claim_fingerprint(data,'C1'); add_receipt(data); data['history']=['Recorded historical review.']
        self.assertEqual(before,contract.claim_fingerprint(data,'C1'))

    def test_record_order_does_not_change_content_identity(self):
        data=fixture([claim('A'),claim('B'),claim('P',dependencies=[edge('A'),edge('B')])])
        before=contract.claim_fingerprint(data,'P'); data['claims'][2]['depends_on'].reverse(); data['claims'].reverse()
        self.assertEqual(before,contract.claim_fingerprint(data,'P'))

    def test_unknown_receipt_claim(self):
        data=proved_bundle(); data['receipts'][0]['claim_id']='missing'
        self.invalid(data,'unknown claim')

    def test_duplicate_receipt(self):
        data=proved_bundle(); data['receipts'].append(copy.deepcopy(data['receipts'][0]))
        self.invalid(data,'receipts: duplicate id')

    def test_required_executed_receipt_provenance(self):
        for key in ('checker','scope','tool_version','log','log_sha256','command','checked_at','environment'):
            with self.subTest(key=key):
                data=proved_bundle(); del data['receipts'][0][key]; self.invalid(data,'missing fields '+key)

    def test_receipt_path_cannot_escape(self):
        for path in ('../outside','/tmp/outside','C:\\outside','check\x00.txt'):
            data=proved_bundle(); data['receipts'][0]['log']=path
            self.invalid(data,'confined log path')

    def test_symlink_escape_and_loop_rejected(self):
        with tempfile.TemporaryDirectory() as td,tempfile.TemporaryDirectory() as outside:
            base=Path(td); external=Path(outside)/'file.txt'; external.write_bytes(LOG)
            data=proved_bundle(); (base/'check.txt').symlink_to(external)
            self.assertTrue(any('escaped log' in e for e in contract.validate_bundle(data,base).errors))
            (base/'check.txt').unlink(); (base/'check.txt').symlink_to('loop'); (base/'loop').symlink_to('check.txt')
            self.assertTrue(contract.validate_bundle(data,base).errors)

    def test_internal_symlink_to_regular_log_is_allowed(self):
        with tempfile.TemporaryDirectory() as td:
            base=Path(td); (base/'real.txt').write_bytes(LOG); (base/'check.txt').symlink_to('real.txt')
            self.assertEqual(contract.validate_bundle(proved_bundle(),base).errors,())

    def test_cli_bad_duplicate_and_non_json_values(self):
        with tempfile.TemporaryDirectory() as td:
            path=Path(td)/'input.json'
            duplicate=json.dumps(fixture()).replace('"schema_version": 2','"schema_version": 2, "schema_version": 2')
            for content in ('{bad',duplicate,'{"schema_version": NaN}'):
                path.write_text(content)
                run=subprocess.run([sys.executable,str(MODULE_PATH),str(path)],capture_output=True,text=True,timeout=3,check=False)
                self.assertEqual(run.returncode,2); self.assertTrue(json.loads(run.stdout)['errors']); self.assertNotIn('Traceback',run.stderr)

    def test_cli_missing_file(self):
        with tempfile.TemporaryDirectory() as td:
            run=subprocess.run([sys.executable,str(MODULE_PATH),str(Path(td)/'missing.json')],capture_output=True,text=True,timeout=3,check=False)
            self.assertEqual(run.returncode,2); self.assertTrue(json.loads(run.stdout)['errors'])

    def test_malformed_enum_values_do_not_crash(self):
        for group,field in (('brief','paper_type'),('sources','status'),('claims','kind'),('claims','wording'),('receipts','dimension'),('receipts','outcome')):
            for value in ([],{},None,True,3):
                data=proved_bundle(); add_source(data)
                record=data[group] if group=='brief' else data[group][0]; record[field]=value
                self.assertTrue(contract.validate_records(data).errors,(group,field,value))

    def test_kind_wording_mismatch(self):
        for kind,wording in (('position','proved'),('hypothesis','formally_checked'),('mathematical_assertion','observed'),('position','definition')):
            data=fixture(); data['claims'][0].update(kind=kind,wording=wording)
            self.assertTrue(contract.validate_records(data).errors)

    def test_target_placeholder_is_not_solution_axiom(self):
        data=formal_bundle(); data['claims'][0]['formal']['target']['address']='fixture:challenge-with-sorry'; data['receipts']=[]
        for dim in ('formal_build','comparator','correspondence'): add_receipt(data,dimension=dim)
        self.assertEqual(contract.validate_records(data).errors,())
        data['claims'][0]['formal']['target']['role']='solution'
        self.invalid(data,'incorrect artifact role')

    def test_unknown_formal_fields_rejected(self):
        data=formal_bundle(); data['claims'][0]['formal']['verified']=True
        self.invalid(data,'unknown fields verified')

    def test_sorry_cannot_be_permitted_policy(self):
        data=formal_bundle(); data['claims'][0]['formal']['permitted_axioms'].append('sorryAx')
        self.invalid(data,'sorryAx cannot be a permitted')

    def test_timestamp_requires_timezone(self):
        data=proved_bundle(); data['receipts'][0]['checked_at']='2026-10-08T00:00:00'
        self.invalid(data,'checked_at must include')

    def test_not_run_has_no_hidden_executable_receipt_fields(self):
        data=fixture(); r=add_receipt(data,outcome='not_run'); r['log']='../ignored-secret'
        self.invalid(data,'unknown fields log')

    def test_library_rejects_nonfinite_and_cyclic_python_objects(self):
        data=fixture(); data['brief']['question']=float('nan'); self.invalid(data,'non-finite JSON')
        data=fixture(); data['history']=[data]; self.invalid(data,'JSON nesting limit')

    def test_no_input_mutation(self):
        data=proved_bundle(); before=copy.deepcopy(data); contract.validate_records(data)
        self.assertEqual(data,before)

    def test_fifo_input_or_receipt_never_blocks(self):
        if not hasattr(os,'mkfifo'): self.skipTest('POSIX FIFO unavailable')
        with tempfile.TemporaryDirectory() as td:
            base=Path(td); os.mkfifo(base/'fifo')
            run=subprocess.run([sys.executable,str(MODULE_PATH),str(base/'fifo')],capture_output=True,text=True,timeout=3,check=False)
            self.assertEqual(run.returncode,2); self.assertIn('regular file',run.stdout)
            data=proved_bundle(); data['receipts'][0]['log']='fifo'
            self.assertTrue(any('regular file' in e for e in contract.validate_bundle(data,base).errors))


if __name__=='__main__': unittest.main()
