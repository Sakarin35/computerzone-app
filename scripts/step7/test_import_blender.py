"""Separate stdlib Python regression tests for the ZIP converter."""
import copy, importlib.util, json, pathlib, tempfile, unittest, zipfile
spec=importlib.util.spec_from_file_location('import_blender',pathlib.Path(__file__).with_name('import-blender.py')); m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def run_row(i=1,backend='CPU',scores=(1,2,3)):
    data=[]
    for n,score in zip(sorted(m.SCENES),scores):
        data.append({'scene':{'label':n,'checksum':'a'*64},'stats':{'samples_per_minute':score,'time_limit':30},'system_info':{'system':'Windows','bitness':'64bit','num_cpu_sockets':1,'num_cpu_threads':12},'device_info':{'device_type':backend,'num_cpu_threads':12,'compute_devices':[{'name':'AMD Ryzen 5 7500F' if backend=='CPU' else 'NVIDIA GeForce RTX 3060','type':backend}]},'blender_version':{'version':'4.5.0','checksum':'b'*64},'benchmark_script':{'checksum':'c'*64}})
    return {'id':str(i),'schema_version':'v4','data':data}
class ImportTests(unittest.TestCase):
    def test_complete_run_sum(self):
        v,reason=m.submission(run_row(),'4.5.0','Windows');self.assertIsNone(reason);self.assertEqual(v[-1],6)
    def test_incomplete_duplicate_and_invalid_score(self):
        a=run_row();a['data'].pop();self.assertIsNotNone(m.submission(a,'4.5.0','Windows')[1]);a=run_row();a['data'][1]['scene']['label']=a['data'][0]['scene']['label'];self.assertIsNotNone(m.submission(a,'4.5.0','Windows')[1]);a=run_row(scores=(1,0,3));self.assertIsNotNone(m.submission(a,'4.5.0','Windows')[1])
    def test_mixed_cohort_and_multiple_gpu(self):
        a=run_row();a['data'][1]['benchmark_script']['checksum']='d'*64;self.assertIsNotNone(m.submission(a,'4.5.0','Windows')[1]);a=run_row(backend='OPTIX');a['data'][0]['device_info']['compute_devices']*=2;self.assertIsNotNone(m.submission(a,'4.5.0','Windows')[1])
    def test_cpu_socket_and_threads(self):
        a=run_row();a['data'][0]['system_info']['num_cpu_sockets']=2;self.assertIsNotNone(m.submission(a,'4.5.0','Windows')[1]);a=run_row();a['data'][0]['device_info']['num_cpu_threads']=6;self.assertIsNotNone(m.submission(a,'4.5.0','Windows')[1])
    def archive(self,p,rows,license=True):
        with zipfile.ZipFile(p,'w') as z:
            z.writestr('README.txt','Creative Commons 0' if license else 'unknown');z.writestr('LICENSE.txt','CC0 1.0 Universal');z.writestr('data.jsonl','\n'.join(map(json.dumps,rows))+'\n')
    def test_stream_aggregate_median_of_sums_and_cohort_separation(self):
        with tempfile.TemporaryDirectory() as d:
            p=pathlib.Path(d)/'a.zip';a=run_row(1,scores=(100,1,1));b=run_row(2,scores=(1,100,1));c=run_row(3,scores=(1,1,100));g=run_row(4,'OPTIX');self.archive(p,[a,b,c,g]);out=m.convert(p,'4.5.0','Windows',3);self.assertEqual(out['summary']['accepted'],4);self.assertEqual(len(out['cohorts']),2);cpu=next(r for r in out['rows'] if r['slot']=='cpu');self.assertEqual(cpu['median'],102);self.assertTrue(cpu['meetsMinimum']);self.assertFalse(out['activationAllowed'])
    def test_duplicate_and_license_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            p=pathlib.Path(d)/'a.zip';self.archive(p,[run_row(),run_row()]);self.assertRaises(ValueError,m.convert,p,'4.5.0','Windows',1);self.archive(p,[run_row()],False);self.assertRaises(ValueError,m.convert,p,'4.5.0','Windows',1)
if __name__=='__main__':unittest.main()
