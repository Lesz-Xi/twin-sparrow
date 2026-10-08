"""Isolated audit regressions: each negative has a valid positive control."""
from __future__ import annotations
import copy
from dataclasses import replace
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest import mock
from fixture_tools import contract, fixture, claim, edge, add_source, source_claim, add_receipt, proved_bundle, formal_bundle, LOG, MODULE_PATH


class SupportTests(unittest.TestCase):
    def assert_error(self, data, fragment):
        result = contract.validate_records(data)
        self.assertTrue(any(fragment in e for e in result.errors), result.errors)

    def test_valid_completed_dependency_chain(self):
        data = fixture([claim('L', 'proved'), claim('P', 'proved', [edge('L')])])
        add_receipt(data, 'L'); add_receipt(data, 'P')
        self.assertEqual(contract.validate_records(data).errors, ())

    def test_failed_necessary_review_revokes_previously_valid_parent(self):
        data=fixture([claim('L','proved'),claim('P','proved',[edge('L')])])
        r=add_receipt(data,'L'); add_receipt(data,'P')
        self.assertEqual(contract.validate_records(data).errors,())
        before=contract.claim_fingerprint(data,'P'); r['outcome']='fail'
        self.assertEqual(before,contract.claim_fingerprint(data,'P'))
        self.assert_error(data,'claim P: necessary dependency L')

    def test_open_necessary_lemma_blocks_parent(self):
        data = fixture([claim('L', 'proof_gap'), claim('P', 'proved', [edge('L')])])
        data['claims'][0]['gaps'] = ['Missing necessary argument.']
        add_receipt(data, 'P')
        self.assert_error(data, 'claim P: necessary dependency L')

    def test_transitive_gap_blocks_completion(self):
        data = fixture([claim('A','proof_gap'), claim('B','reported',[edge('A')]), claim('P','proved',[edge('B')])])
        add_receipt(data, 'P')
        self.assert_error(data, 'claim P: necessary dependency B')

    def test_background_does_not_require_our_independent_proof(self):
        data = fixture([source_claim(), claim('P','proved',[edge('L','background',rationale='Attributed prior theorem used as background, not our proof.')])]); add_source(data); add_receipt(data,'P')
        self.assertEqual(contract.validate_records(data).errors, ())

    def test_failed_background_review_revokes_parent_without_content_change(self):
        data = fixture([source_claim(), claim('P','proved',[edge('L','background',rationale='Attributed prior theorem.')])]); add_source(data)
        r = add_receipt(data,'L'); add_receipt(data,'P')
        before = contract.claim_fingerprint(data,'P')
        self.assertEqual(contract.validate_records(data).errors, ())
        r['outcome'] = 'fail'
        self.assertEqual(before, contract.claim_fingerprint(data,'P'))
        self.assert_error(data, 'claim P: background dependency L')

    def test_open_background_dependency_cannot_hide_gap(self):
        data = fixture([source_claim(), claim('P','proved',[edge('L','background',rationale='Known source, but actually unresolved.')])]); add_source(data)
        data['claims'][0]['gaps']=['Known gap in necessary source argument.']; add_receipt(data,'P')
        self.assert_error(data, 'claim P: background dependency L')

    def test_background_cannot_relabel_unsupported_own_lemma(self):
        data=fixture([claim('L'),claim('P','proved',[edge('L','background',rationale='Attempted relabeling.')])]); add_receipt(data,'P')
        self.assert_error(data, 'claim P: background dependency L')

    def test_withdrawn_source_cannot_be_accepted_background(self):
        data=fixture([source_claim(),claim('P','proved',[edge('L','background',rationale='Previously accepted source.')])]); add_source(data)
        data['sources'][0]['status']='withdrawn'; add_receipt(data,'P')
        self.assert_error(data, 'claim P: background dependency L')

    def test_explicit_assumption_only_allows_conditional_wording(self):
        parent=claim('P','conditional',[edge('L','assumption',assumption='Assume L explicitly.')]); parent['assumptions']=['Assume L explicitly.']
        data=fixture([claim('L','proof_gap'),parent])
        self.assertEqual(contract.validate_records(data).errors, ())
        parent['wording']='proved'
        self.assert_error(data,'assumption edges require conditional wording')

    def test_assumption_text_must_be_declared(self):
        parent=claim('P','conditional',[edge('L','assumption',assumption='Not declared.')])
        self.assert_error(fixture([claim('L'),parent]),'assumption edge must name a declared assumption')

    def test_new_current_review_supersedes_history_without_erasing_it(self):
        data=fixture([source_claim(),claim('P','proved',[edge('L','background',rationale='Source reviewed.')])]); add_source(data)
        old=add_receipt(data,'L',outcome='fail',current=False); add_receipt(data,'L'); add_receipt(data,'P')
        self.assertEqual(contract.validate_records(data).errors, ())
        self.assertEqual(old['outcome'],'fail'); self.assertEqual(len(data['receipts']),3)


class ArtifactTests(unittest.TestCase):
    def test_matching_formal_subject_is_accepted(self):
        self.assertEqual(contract.validate_records(formal_bundle()).errors, ())

    def test_each_formal_dimension_requires_matching_subject(self):
        for dimension in ('formal_build','comparator','correspondence'):
            with self.subTest(dimension=dimension):
                data=formal_bundle(); r=next(r for r in data['receipts'] if r['dimension']==dimension); r['formal_fingerprint']='f'*64
                result=contract.validate_records(data)
                self.assertTrue(any('formal subject mismatch' in e for e in result.errors),result.errors)

    def test_each_formal_artifact_change_invalidates_receipts(self):
        for key in ('target','solution','dependencies','toolchain','configuration'):
            with self.subTest(artifact=key):
                data=formal_bundle(); before=contract.claim_fingerprint(data,'C1'); data['claims'][0]['formal'][key]['sha256']='f'*64
                self.assertNotEqual(before,contract.claim_fingerprint(data,'C1'))
                self.assertTrue(contract.validate_records(data).errors)

    def test_checker_policy_is_bound_and_observed_exactly(self):
        data=formal_bundle(); r=next(r for r in data['receipts'] if r['dimension']=='comparator'); r['details']['checkers_run'].append('nanoda')
        self.assertTrue(any('checkers_run' in e for e in contract.validate_records(data).errors))

    def test_failed_correspondence_has_one_specific_error(self):
        data=formal_bundle(); data['receipts'][2]['outcome']='fail'
        self.assertEqual(contract.validate_records(data).errors,('claim C1: wording needs current passing correspondence receipt',))

    def test_disallowed_axiom_has_specific_error(self):
        data=formal_bundle(); data['receipts'][1]['details']['observed_axioms']=['sorryAx']
        self.assertTrue(any('unpermitted' in e for e in contract.validate_records(data).errors))

    def test_reported_wording_cannot_hide_inconsistent_passing_comparator(self):
        data=formal_bundle(); data['claims'][0]['wording']='reported'
        data['receipts'][1]['details']['observed_axioms']=['sorryAx']
        self.assertTrue(any('unpermitted' in e for e in contract.validate_records(data).errors))

    def test_history_remains_historical_after_formal_subject_change(self):
        data=formal_bundle()
        for r in data['receipts']: r['current']=False
        data['claims'][0]['wording']='reported'; data['claims'][0]['formal']['target']['sha256']='f'*64
        result=contract.validate_records(data)
        self.assertEqual(result.errors, ()); self.assertTrue(any('stale' in w for w in result.warnings))


class ReceiptSelectionTests(unittest.TestCase):
    def test_every_second_current_outcome_rejected(self):
        for outcome in ('not_run','pass','fail','timeout','unavailable'):
            for stale in (False,True):
                with self.subTest(outcome=outcome,stale=stale):
                    data=proved_bundle(); r=add_receipt(data,outcome=outcome)
                    if stale: r['claim_fingerprint']='f'*64
                    errors=contract.validate_records(data).errors
                    self.assertTrue(any('multiple current receipts' in e for e in errors),errors)

    def test_single_not_run_does_not_promote(self):
        data=fixture([claim(wording='proved')]); add_receipt(data,outcome='not_run')
        self.assertTrue(any('current passing argument_review' in e for e in contract.validate_records(data).errors))

    def test_stale_pass_does_not_promote(self):
        data=proved_bundle(); data['claims'][0]['statement']='Stronger statement'
        result=contract.validate_records(data)
        self.assertTrue(result.errors); self.assertTrue(any('stale' in w for w in result.warnings))

    def test_wording_change_does_not_require_resigning_content(self):
        data=proved_bundle(); before=contract.claim_fingerprint(data,'C1'); data['claims'][0]['wording']='reported'
        self.assertEqual(before,contract.claim_fingerprint(data,'C1'))


class EvidenceAndLimitsTests(unittest.TestCase):
    def test_library_requires_explicit_evidence_root(self):
        with self.assertRaises(TypeError): contract.validate_bundle(proved_bundle())

    def test_record_only_scope_is_explicit(self):
        result=contract.validate_records(proved_bundle())
        self.assertFalse(result.evidence_files_checked)
        self.assertEqual(result.mode,'records_only')
        self.assertTrue(any('not inspected' in w for w in result.warnings))

    def test_evidence_mode_checks_missing_valid_changed_log(self):
        data=proved_bundle()
        with tempfile.TemporaryDirectory() as td:
            base=Path(td)
            self.assertTrue(contract.validate_bundle(data,base).errors)
            (base/'check.txt').write_bytes(LOG)
            result=contract.validate_bundle(data,base)
            self.assertEqual(result.errors,()); self.assertTrue(result.evidence_files_checked)
            (base/'check.txt').write_bytes(b'changed')
            self.assertTrue(any('log hash mismatch' in e for e in contract.validate_bundle(data,base).errors))

    def test_graph_hashes_each_unique_node_once(self):
        data=fixture([claim('D'+str(i),'reported',[edge('D'+str(j)) for j in range(max(0,i-2),i)]) for i in range(200)])
        with mock.patch.object(contract,'sha256_bytes',wraps=contract.sha256_bytes) as hashing:
            fingerprints=contract.claim_fingerprints(data)
            self.assertEqual(len(fingerprints),200)
            self.assertEqual(hashing.call_count,200)

    def test_graph_limits_fail_with_specific_diagnostics(self):
        data=fixture([claim('A'),claim('B','reported',[edge('A')])])
        for field,value,fragment in (('max_claims',1,'claim limit'),('max_edges',0,'edge limit'),('max_depth',1,'dependency depth')):
            limits=replace(contract.DEFAULT_LIMITS,**{field:value})
            self.assertTrue(any(fragment in e for e in contract.validate_records(data,limits=limits).errors))

    def test_log_size_and_aggregate_budget_are_bounded(self):
        data=proved_bundle()
        with tempfile.TemporaryDirectory() as td:
            base=Path(td); (base/'check.txt').write_bytes(LOG)
            limits=replace(contract.DEFAULT_LIMITS,max_log_bytes=4)
            self.assertTrue(any('log byte limit' in e for e in contract.validate_bundle(data,base,limits=limits).errors))
            limits=replace(contract.DEFAULT_LIMITS,max_total_log_bytes=4)
            self.assertTrue(any('total log byte limit' in e for e in contract.validate_bundle(data,base,limits=limits).errors))

    def test_oversized_json_fails_before_schema_processing(self):
        data=fixture(); limits=replace(contract.DEFAULT_LIMITS,max_input_bytes=20)
        self.assertTrue(any('input byte limit' in e for e in contract.validate_records(data,limits=limits).errors))

    def test_digest_fields_do_not_coerce_numbers(self):
        data=formal_bundle(); data['claims'][0]['formal']['configuration']['sha256']=int('1'*64)
        self.assertTrue(any('digest' in e for e in contract.validate_records(data).errors))

    def test_citation_and_brief_unknown_fields_rejected(self):
        data=fixture([source_claim()]); add_source(data)
        data['sources'][0]['citation_key']={}; data['brief']['verified']=True
        errors=contract.validate_records(data).errors
        self.assertTrue(any('citation_key' in e for e in errors)); self.assertTrue(any('brief' in e for e in errors))

    def test_v1_is_explicitly_rejected_without_receipt_promotion(self):
        data=fixture(); data['schema_version']=1
        self.assertTrue(any('v1' in e and 'migration' in e for e in contract.validate_records(data).errors))

    def test_cli_reports_scope_and_does_not_mutate_input(self):
        with tempfile.TemporaryDirectory() as td:
            base=Path(td); data=proved_bundle(); path=base/'bundle.json'; path.write_text(json.dumps(data)); original=path.read_bytes(); (base/'check.txt').write_bytes(LOG)
            run=subprocess.run([sys.executable,str(MODULE_PATH),str(path)],text=True,capture_output=True,check=False,timeout=3)
            self.assertEqual(run.returncode,0,run.stdout+run.stderr)
            self.assertTrue(json.loads(run.stdout)['evidence_files_checked']); self.assertEqual(path.read_bytes(),original)


if __name__=='__main__': unittest.main()
