#!/usr/bin/env python3
"""Offline one-pass comparison; no scores merged between versions or cohorts."""
import argparse, collections, hashlib, importlib.util, json, pathlib, statistics, zipfile
spec=importlib.util.spec_from_file_location('intake',pathlib.Path(__file__).with_name('import-blender.py'))
intake=importlib.util.module_from_spec(spec); spec.loader.exec_module(intake)

def scan(archive, versions, os='Windows', minimum=5):
    before=intake.sha(archive); groups=collections.defaultdict(list); cohorts={}; counts=collections.Counter(); rejects=collections.defaultdict(collections.Counter); device_fields=collections.Counter(); system_device_fields=collections.Counter(); total=0; ids=set()
    with zipfile.ZipFile(archive) as z:
        files=[i for i in z.infolist() if i.filename.endswith('.jsonl')]
        if len(files)!=1 or len(z.namelist())!=len(set(z.namelist())): raise ValueError('Invalid archive')
        lic=z.read('LICENSE.txt'); readme=z.read('README.txt')
        if b'Creative Commons 0' not in readme or b'CC0 1.0 Universal' not in lic: raise ValueError('CC0 declaration missing')
        info=files[0]
        with z.open(info) as f:
            for line in f:
                total+=1; row=json.loads(line)
                if not isinstance(row,dict) or not intake.clean(row.get('id')) or row['id'] in ids: raise ValueError(f'Invalid or duplicate ID: {total}')
                ids.add(row['id']); v=intake.version_of(row); counts[v or 'unknown-or-mixed']+=1
                if v not in versions: continue
                result,reason=intake.submission(row,v,os)
                if reason: rejects[v][reason]+=1; continue
                meta,(slot,name),threads,score=result; cid=hashlib.sha256(intake.canonical(meta).encode()).hexdigest(); cohorts[cid]=meta; groups[(cid,slot,name,threads)].append(score)
                if slot=='vga':
                    for scene in row['data']:
                        for d in scene['device_info']['compute_devices']: device_fields.update(d.keys())
                        for d in scene['system_info'].get('devices',[]):
                            if isinstance(d,dict) and d.get('type')!='CPU': system_device_fields.update(d.keys())
    if intake.sha(archive)!=before: raise ValueError('Archive changed')
    out={}
    for v in versions:
        rows=[]; cs={k:m for k,m in cohorts.items() if m['version']==v}
        for (cid,slot,name,threads),values in sorted(groups.items()):
            if cid not in cs: continue
            rows.append(dict(cohortId=cid,slot=slot,deviceName=name,cpuThreads=threads,sampleCount=len(values),median=statistics.median(values),min=min(values),max=max(values),meetsMinimum=len(values)>=minimum))
        out[v]=dict(format='computerzone-blender-staging-v1',activationAllowed=False,source=dict(archiveSha256=before,entry=info.filename,uncompressedBytes=info.file_size,license='CC0-1.0',licenseSha256=hashlib.sha256(lic).hexdigest(),url='https://opendata.blender.org/download/'),selection=dict(version=v,os=os,minimumSamples=minimum),summary=dict(totalSubmissions=total,versions=dict(counts.most_common()),selectedVersionSubmissions=counts[v],accepted=sum(r['sampleCount'] for r in rows),rejected=dict(rejects[v]),aggregateRows=len(rows),rowsMeetingMinimum=sum(r['meetsMinimum'] for r in rows)),cohorts=cs,rows=rows)
    return dict(format='computerzone-blender-version-comparison-v1',activationAllowed=False,deviceFields=dict(device_fields),systemDeviceFields=dict(system_device_fields),aggregates=out)

def main():
    p=argparse.ArgumentParser(description=__doc__); p.add_argument('--archive',required=True,type=pathlib.Path);p.add_argument('--versions',nargs='+',required=True);p.add_argument('--output',required=True,type=pathlib.Path); a=p.parse_args()
    if a.output.exists() or len(set(a.versions))!=len(a.versions): p.error('Output exists or duplicate version')
    out=scan(a.archive,a.versions)
    with a.output.open('x',encoding='utf-8') as f: json.dump(out,f,ensure_ascii=False,indent=2,allow_nan=False); f.write('\n')
    print(json.dumps({v:d['summary']['accepted'] for v,d in out['aggregates'].items()}))
if __name__=='__main__': main()
