import copy, importlib.util, pathlib, tempfile, unittest
from test_import_blender import run_row, ImportTests
spec=importlib.util.spec_from_file_location('compare',pathlib.Path(__file__).with_name('compare-blender-versions.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class CompareTests(unittest.TestCase):
    def test_versions_separate_and_gpu_fields(self):
        with tempfile.TemporaryDirectory() as d:
            p=pathlib.Path(d)/'a.zip'; a=run_row(1); b=run_row(2,scores=(10,20,30)); g=run_row(3,'OPTIX')
            for x in b['data']: x['blender_version']['version']='4.4.0'
            ImportTests().archive(p,[a,b,g]); r=m.scan(p,['4.5.0','4.4.0'],minimum=1); self.assertFalse(r['activationAllowed']);self.assertEqual(r['aggregates']['4.5.0']['summary']['accepted'],2);self.assertEqual(r['aggregates']['4.4.0']['rows'][0]['median'],60);self.assertEqual(r['deviceFields'],{'name':3,'type':3})
    def test_bad_license_duplicate_ids(self):
        with tempfile.TemporaryDirectory() as d:
            p=pathlib.Path(d)/'a.zip';ImportTests().archive(p,[run_row()],False);self.assertRaises(ValueError,m.scan,p,['4.5.0']);ImportTests().archive(p,[run_row(),run_row()]);self.assertRaises(ValueError,m.scan,p,['4.5.0'])
if __name__=='__main__':unittest.main()
