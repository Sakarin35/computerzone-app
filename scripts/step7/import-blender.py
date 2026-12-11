#!/usr/bin/env python3
"""Offline ZIP -> review-only cohort aggregates. Python 3.10+ standard library."""
import argparse, collections, hashlib, json, math, pathlib, re, statistics, zipfile
SCENES={'classroom','junkshop','monster'}
BACKENDS={'CPU','CUDA','OPTIX','HIP','ONEAPI','METAL'}
def sha(path):
    h=hashlib.sha256()
    with open(path,'rb') as f:
        for b in iter(lambda:f.read(1024*1024),b''): h.update(b)
    return h.hexdigest()
def canonical(x): return json.dumps(x,sort_keys=True,ensure_ascii=False,separators=(',',':'))
def positive(x): return type(x) in (int,float) and math.isfinite(x) and x>0
def clean(x): return isinstance(x,str) and 0<len(x)<=256 and x==x.strip() and not any(ord(c)<32 for c in x)
def checksum(x): return isinstance(x,str) and re.fullmatch('[0-9a-f]{64}',x) is not None
def version_of(row):
    try:
        v={x['blender_version']['version'] for x in row['data']}
        return next(iter(v)) if len(v)==1 and all(isinstance(x,str) for x in v) else None
    except (KeyError,TypeError,AttributeError): return None
def submission(row,version,os):
    if row.get('schema_version')!='v4': return None,'schema'
    if len(row['data'])!=3: return None,'incomplete-or-extra-scenes'
    try:
        scenes={}; device=None; cohort=None; threads=None
        for x in row['data']:
            s=x['scene']; name=s['label']; stats=x['stats']; si=x['system_info']; di=x['device_info']; bv=x['blender_version']; bs=x['benchmark_script']
            if name not in SCENES or name in scenes: return None,'scene-set'
            if si['system']!=os: return None,'os'
            if bv['version']!=version or not all(checksum(c) for c in (bv['checksum'],bs['checksum'],s['checksum'])): return None,'version-or-checksum'
            backend=di['device_type']; devs=di['compute_devices']
            if backend not in BACKENDS or not isinstance(devs,list) or not devs or any(d['type']!=backend or not clean(d['name']) for d in devs): return None,'device'
            names={d['name'] for d in devs}
            if len(names)!=1 or (backend!='CPU' and len(devs)!=1): return None,'multiple-devices'
            t=None
            if backend=='CPU':
                t=di['num_cpu_threads']
                if si['num_cpu_sockets']!=1 or type(t) is not int or t<=0 or t!=si['num_cpu_threads']: return None,'cpu-socket-or-thread-count'
            d=('cpu' if backend=='CPU' else 'vga',next(iter(names)))
            c=(version,os,backend,bv['checksum'],bs['checksum'],stats['time_limit'],si['bitness'])
            if not positive(stats['time_limit']) or not positive(stats['samples_per_minute']) or si['bitness']!='64bit': return None,'invalid-score-or-configuration'
            if device is not None and (d!=device or c!=cohort or t!=threads): return None,'mixed-device-or-cohort'
            device,cohort,threads=d,c,t; scenes[name]=(s['checksum'],stats['samples_per_minute'])
        if set(scenes)!=SCENES: return None,'scene-set'
        meta=dict(zip(('version','os','backend','blenderChecksum','scriptChecksum','timeLimit','bitness'),cohort)); meta['sceneChecksums']={s:scenes[s][0] for s in sorted(SCENES)}
        score=sum(scenes[s][1] for s in sorted(SCENES))
        if not positive(score): return None,'invalid-score-or-configuration'
        return (meta,device,threads,score),None
    except (KeyError,TypeError,ValueError,AttributeError,OverflowError): return None,'invalid-record'
def convert(archive,version,os,minimum):
    before=sha(archive); versions=collections.Counter(); rejected=collections.Counter(); groups=collections.defaultdict(list); cohorts={}; ids=set(); total=accepted=selected=0
    with zipfile.ZipFile(archive) as z:
        files=[i for i in z.infolist() if i.filename.endswith('.jsonl')]
        if len(files)!=1 or len(z.namelist())!=len(set(z.namelist())): raise ValueError('Expected one JSONL and unique entries')
        readme=z.read('README.txt'); lic=z.read('LICENSE.txt')
        if b'Creative Commons 0' not in readme or b'CC0 1.0 Universal' not in lic: raise ValueError('CC0 declaration not found')
        info=files[0]
        with z.open(info) as f:
            for line in f:
                total+=1; row=json.loads(line)
                if not isinstance(row,dict) or not clean(row.get('id')) or row['id'] in ids: raise ValueError(f'Invalid or duplicate submission ID at line {total}')
                ids.add(row['id']); v=version_of(row); versions[v or 'unknown-or-mixed']+=1
                if v!=version: continue
                selected+=1; result,reason=submission(row,version,os)
                if reason: rejected[reason]+=1; continue
                meta,(slot,name),threads,score=result; cid=hashlib.sha256(canonical(meta).encode()).hexdigest(); cohorts[cid]=meta
                groups[(cid,slot,name,threads)].append(score); accepted+=1
    if sha(archive)!=before: raise ValueError('Archive changed during processing')
    if not selected or not accepted: raise ValueError('No valid submissions for selected version and OS')
    rows=[]
    for (cid,slot,name,threads),values in sorted(groups.items()):
        rows.append({'cohortId':cid,'slot':slot,'deviceName':name,'cpuThreads':threads,'sampleCount':len(values),'median':statistics.median(values),'min':min(values),'max':max(values),'meetsMinimum':len(values)>=minimum})
    return {'format':'computerzone-blender-staging-v1','activationAllowed':False,'source':{'archiveSha256':before,'entry':info.filename,'uncompressedBytes':info.file_size,'license':'CC0-1.0','licenseSha256':hashlib.sha256(lic).hexdigest(),'url':'https://opendata.blender.org/download/'},'selection':{'version':version,'os':os,'minimumSamples':minimum},'summary':{'totalSubmissions':total,'versions':dict(versions.most_common()),'selectedVersionSubmissions':selected,'accepted':accepted,'rejected':dict(rejected),'aggregateRows':len(rows),'rowsMeetingMinimum':sum(r['meetsMinimum'] for r in rows)},'cohorts':cohorts,'rows':rows}
def main():
    p=argparse.ArgumentParser(description=__doc__); p.add_argument('--archive',required=True,type=pathlib.Path); p.add_argument('--version',required=True); p.add_argument('--os',required=True,choices=['Windows','Linux','Darwin']); p.add_argument('--min-samples',type=int,default=5); p.add_argument('--output',required=True,type=pathlib.Path); a=p.parse_args()
    if not 1<=a.min_samples<=10000 or not re.fullmatch(r'\d+\.\d+\.\d+(?: LTS)?',a.version): p.error('Invalid minimum or version')
    if a.output.exists(): p.error('Output exists')
    out=convert(a.archive,a.version,a.os,a.min_samples)
    with a.output.open('x',encoding='utf-8') as f: json.dump(out,f,ensure_ascii=False,indent=2,allow_nan=False); f.write('\n')
    print(json.dumps(out['summary'],ensure_ascii=False,indent=2))
if __name__=='__main__': main()
