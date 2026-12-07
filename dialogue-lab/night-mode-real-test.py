#!/usr/bin/env python3
import concurrent.futures,importlib.util,json
from pathlib import Path
spec=importlib.util.spec_from_file_location('headless_checks',Path(__file__).with_name('headless-real-file-test.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
try:
 sources=[(m.sources[0],6),(m.stereo,None)]
 snapshots={};jobs=[]
 for source,gain in sources:
  info=m.probe(source);audio=next(s for s in info['streams'] if s['codec_type']=='audio')
  snapshots[source]=m.sha(source);vh=m.video_hash(source)
  jobs.append((source,info,audio,vh,gain,True))
 with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
  for result in pool.map(lambda args:m.test_mix(*args),jobs): pass
 for source,checksum in snapshots.items(): assert m.sha(source)==checksum
 m.report['status']='passed';m.report['nightMode']='passed on full surround and stereo movies'
except Exception as e:
 m.report['status']='failed';m.report['failures'].append(str(e));raise
finally: m.checkpoint()
print(json.dumps(m.report,indent=2))
