"""Portable package and no-network helper checks, not model evaluations."""
from __future__ import annotations
import copy
import importlib.util
import io
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
from fixture_tools import contract, fixture, source_claim, add_source

SKILLS = Path(__file__).resolve().parents[2]
HELPER = SKILLS / 'create-paper/scripts/generate_openai_figure.py'
EXAMPLE = SKILLS / '_research/examples/source-study.json'


class PackageTests(unittest.TestCase):
    def test_shipped_example_is_explicitly_synthetic_and_not_proof(self):
        data=contract.load_json(EXAMPLE)
        self.assertIn('Synthetic',data['brief']['contribution'])
        self.assertEqual(contract.validate_bundle(data,EXAMPLE.parent).errors,())
        self.assertEqual(data['receipts'],[])
        self.assertTrue(all(c['wording']=='reported' for c in data['claims']))

    def test_false_reported_wording_is_not_semantically_certified(self):
        data=fixture([source_claim('C1')]); add_source(data)
        data['claims'][0]['statement']='DELIBERATELY FALSE semantic fixture: all reported claims are true.'
        self.assertEqual(contract.validate_records(data).errors,())
        self.assertEqual(dict(contract.validate_records(data).support)['C1'],'attributed')

    def test_nonmath_position_needs_no_formal_receipts(self):
        data=fixture(); data['brief']['paper_type']='position'; data['claims'][0].update(kind='position',wording='proposed')
        self.assertEqual(contract.validate_records(data).errors,())

    def test_validation_never_mutates_example(self):
        data=contract.load_json(EXAMPLE); before=copy.deepcopy(data)
        contract.validate_bundle(data,EXAMPLE.parent)
        self.assertEqual(data,before)

    def test_three_sibling_copy_has_no_research_workspace_dependency(self):
        with tempfile.TemporaryDirectory() as td:
            base=Path(td)
            for name in ('_research','create-paper','math-research'):
                shutil.copytree(SKILLS/name,base/name,ignore=shutil.ignore_patterns('__pycache__','*.pyc'))
            self.assertFalse((base/'research').exists())
            result=subprocess.run([sys.executable,str(base/'_research/validate_bundle.py'),str(base/'_research/examples/source-study.json')],capture_output=True,text=True,timeout=4,check=False,env={**os.environ,'PYTHONDONTWRITEBYTECODE':'1'})
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
            self.assertTrue(json.loads(result.stdout)['evidence_files_checked'])

    def test_relative_markdown_links_resolve_within_package_set(self):
        for name in ('_research','create-paper','math-research'):
            for path in (SKILLS/name).rglob('*.md'):
                for target in re.findall(r'\[[^\]]*\]\(([^)]+)\)',path.read_text()):
                    if '://' not in target and not target.startswith('#'):
                        self.assertTrue((path.parent/target.split('#')[0]).exists(),f'{path}: {target}')

    def test_no_private_or_cache_artifacts_in_candidates(self):
        for name in ('_research','create-paper','math-research'):
            for path in (SKILLS/name).rglob('*'):
                self.assertNotIn(path.name,('.env','.env.local','.venv','.git','.DS_Store'))
                self.assertNotEqual(path.suffix,'.pyc')


class FigureDryRunTests(unittest.TestCase):
    def helper(self):
        spec=importlib.util.spec_from_file_location('paper_figure_helper',HELPER)
        assert spec is not None and spec.loader is not None
        module=importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
        return module

    def test_dry_run_never_loads_environment_or_writes_image(self):
        helper=self.helper()
        with tempfile.TemporaryDirectory() as td:
            output=Path(td)/'preview.png'
            args=[str(HELPER),'--prompt','Exact relations','--output',str(output),'--env-file',str(Path(td)/'missing.env'),'--dry-run']
            with patch.object(sys,'argv',args),patch.object(helper,'load_env_file',side_effect=AssertionError('env loading forbidden')) as loader,patch.dict(sys.modules,{'openai':None}),patch('sys.stdout',new_callable=io.StringIO):
                helper.main(); loader.assert_not_called()
            self.assertFalse(output.exists()); self.assertIn('Dry run: True',(Path(td)/'figure_log.md').read_text())

    def test_missing_prompt_fails_before_image_client(self):
        helper=self.helper()
        with tempfile.TemporaryDirectory() as td:
            with patch.object(sys,'argv',[str(HELPER),'--output',str(Path(td)/'preview.png'),'--dry-run']),patch.dict(sys.modules,{'openai':None}):
                with self.assertRaises(SystemExit): helper.main()
            self.assertEqual(list(Path(td).iterdir()),[])

    def test_documented_python_invocation_works_without_executable_mode(self):
        readme=(HELPER.parent/'README.md').read_text()
        self.assertNotRegex(readme,r'(?m)^scripts/generate_openai_figure.py')
        self.assertIn('python3 scripts/generate_openai_figure.py',readme)
        with tempfile.TemporaryDirectory() as td:
            output=Path(td)/'preview.png'
            run=subprocess.run([sys.executable,str(HELPER),'--prompt','Synthetic preview','--output',str(output),'--dry-run'],capture_output=True,text=True,timeout=4,check=False,env={'PATH':os.defpath,'PYTHONDONTWRITEBYTECODE':'1'})
            self.assertEqual(run.returncode,0,run.stderr); self.assertFalse(output.exists())
            self.assertIn('Dry run: True',(Path(td)/'figure_log.md').read_text())


if __name__=='__main__': unittest.main()
