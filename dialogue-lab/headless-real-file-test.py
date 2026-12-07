#!/usr/bin/env python3
"""Headless stability checks using the native app's shared dialogue core and shipped FFmpeg."""
from pathlib import Path
import hashlib,json,os,re,subprocess,time
root=Path(__file__).resolve().parent.parent
folder=root/'dialogue-lab/headless-results'; folder.mkdir(exist_ok=True)
ffmpeg=Path('/Applications/Frame Player DE.app/Contents/Resources/ffmpeg')
helper=root/'dialogue-lab/headless-tools/runner'
media=Path.home()/'Library/Caches/app.frameplayer/torrents'
sources=[next(media.glob('Eternity*/*.mkv')), next(media.glob('www.UIndex*/*.mkv'))]
stereo=next(media.glob('Begin Again*/*.mp4'))
env=dict(os.environ,DYLD_LIBRARY_PATH=str(Path('/Applications/Frame Player DE.app/Contents/Resources/lib')))
report=json.loads((folder/'report.json').read_text()) if (folder/'report.json').exists() else {'sources':[],'runs':[]}
report['failures']=[]
report.pop('status',None)

def call(args,timeout=600):
 r=subprocess.run(list(map(str,args)),capture_output=True,text=True,env=env,timeout=timeout)
 if r.returncode: raise RuntimeError(r.stderr[-3000:] or r.stdout[-3000:])
 return r

def probe(p):
 return json.loads(call(['ffprobe','-v','error','-show_streams','-show_format','-of','json',p]).stdout)

def sha(p):
 h=hashlib.sha256()
 with p.open('rb') as f:
  while data:=f.read(8*1024*1024): h.update(data)
 return h.hexdigest()

def video_hash(p):
 return call([ffmpeg,'-v','error','-i',p,'-map','0:v:0','-c','copy','-f','hash','-hash','sha256','-']).stdout.strip()

def seconds(stream):
 d=stream.get('duration') or stream.get('tags',{}).get('DURATION')
 if not d: return None
 if ':' in d:
  h,m,s=map(float,d.split(':'));return h*3600+m*60+s
 return float(d)

def checkpoint(): (folder/'report.json').write_text(json.dumps(report,indent=2))
import concurrent.futures,threading
report_lock=threading.Lock()
def test_mix(source, info, audio, vh, gain, night=False):
 out=folder/f'{source.stem[:10]}-{gain}-night{int(night)}.mkv'
 assert not out.exists(),str(out)
 print('Native full-file export:',source.name,'gain',gain,flush=True)
 started=time.monotonic()
 result=json.loads(call([helper,ffmpeg,source,0,'off' if gain is None else gain,out,'1' if night else '0']).stdout)
 converted=probe(out); oa=next(s for s in converted['streams'] if s['codec_type']=='audio')
 sv=next(s for s in info['streams'] if s['codec_type']=='video'); ov=next(s for s in converted['streams'] if s['codec_type']=='video')
 assert oa['channels']==2 and oa['codec_name']=='aac'
 assert video_hash(out)==vh,'Video packet bytes changed'
 assert len([s for s in converted['streams'] if s['codec_type']=='subtitle'])==len([s for s in info['streams'] if s['codec_type']=='subtitle'])
 start_delta=(float(oa.get('start_time',0))-float(ov.get('start_time',0)))-(float(audio.get('start_time',0))-float(sv.get('start_time',0)))
 assert abs(start_delta)<.05,f'A/V start offset changed by {start_delta}'
 end_delta=None
 if all(seconds(s) is not None for s in (oa,ov,audio,sv)):
  end_delta=(seconds(oa)-seconds(ov))-(seconds(audio)-seconds(sv))
  assert abs(end_delta)<.1,f'A/V end offset changed by {end_delta}'
 # Complete decode and peak scan of the actual AAC output, without integer clamping.
 scan=call([ffmpeg,'-hide_banner','-nostats','-xerror','-i',out,'-map','0:a:0','-af','astats=metadata=0:reset=0','-f','null','-'])
 peaks=[float(v) for v in re.findall(r'Peak level dB: ([\-\d.]+)',scan.stderr)]
 peak=max(peaks)
 assert peak <= 0, f'AAC output exceeds full scale: {peak} dBFS at +{gain} dB'
 # AAC reconstruction can overshoot the pre-encode limiter. Report honestly.
 for pos in [0, float(info['format']['duration'])/2, max(0,float(info['format']['duration'])-5)]:
  call([ffmpeg,'-v','error','-xerror','-ss',pos,'-i',out,'-t','1','-map','0:v:0','-map','0:a:0','-f','null','-'])
 lra_metrics={}
 if night:
  from dialogue import audio_filter
  baseline=audio_filter(audio['channel_layout'],gain) if gain is not None else 'aformat=channel_layouts=stereo'
  def lra(p, graph):
   scan=call([ffmpeg,'-hide_banner','-nostats','-i',p,'-map','0:a:0','-af',graph+',ebur128=framelog=verbose','-f','null','-'])
   return float(re.findall(r'LRA:\s+([\d.]+) LU',scan.stderr)[-1])
  before_lra=lra(source,baseline); after_lra=lra(out,'anull')
  lra_metrics={'baselineLraLu':before_lra,'nightLraLu':after_lra}
  assert after_lra < before_lra, f'Night mode failed to reduce loudness range: {before_lra} -> {after_lra}'
 with report_lock:
  report['runs'].append(dict(source=source.name,gain=gain,nightMode=night,**lra_metrics,layout=result['layout'],prepareSeconds=result['elapsedSeconds'],
    totalCheckSeconds=time.monotonic()-started,stereo=True,videoPacketsIdentical=True,subtitlesPreserved=True,
    avStartChangeSeconds=start_delta,avEndChangeSeconds=end_delta,decodedPeakDbfs=peak,
    seeks='start/middle/end passed',fullOutputAudioDecode='passed'))
  checkpoint()
 out.unlink()

def run_checks():
 try:
  jobs=[]; source_hashes={}
  for source in sources:
   info=probe(source); audio=next(s for s in info['streams'] if s['codec_type']=='audio')
   assert audio['channels']==6
   before=sha(source); source_hashes[source]=before
   prior=next((s for s in report['sources'] if s['name']==source.name),None)
   if prior:
    assert prior['sha256']==before,'Original source changed between passes'
    vh=prior['videoPacketHash']
   else:
    vh=video_hash(source)
    print('Checking entire source audio:',source.name,flush=True)
    decoded=call([ffmpeg,'-v','error','-xerror','-i',source,'-map','0:a:0','-f','null','-'])
    assert not decoded.stderr.strip(),decoded.stderr[:1000]
    report['sources'].append({'name':source.name,'codec':audio['codec_name'],'layout':audio['channel_layout'],
       'durationSeconds':float(info['format']['duration']),'size':source.stat().st_size,'sha256':before,'videoPacketHash':vh,'fullAudioDecode':'passed'})
   for gain in ([0,6,12] if source==sources[0] else [6]):
    if any(r['source']==source.name and r['gain']==gain for r in report['runs']): continue
    jobs.append((source,info,audio,vh,gain))
  checkpoint()
  with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
   futures=[pool.submit(test_mix,*job) for job in jobs]
   for future in concurrent.futures.as_completed(futures): future.result()
  for source, before in source_hashes.items():
   assert sha(source)==before,'Original source changed'
   print('Original source unchanged:',source.name,flush=True)
  reject=folder/'stereo-must-not-exist.mkv'
  r=subprocess.run([str(helper),str(ffmpeg),str(stereo),'0','6',str(reject)],capture_output=True,text=True,env=env)
  assert r.returncode!=0 and not reject.exists(),'Stereo was not rejected'
  report['stereoRejection']='passed'
  report['status']='passed'
 except Exception as e:
  report['status']='failed';report['failures'].append(str(e));raise
 finally: checkpoint()
 print(json.dumps(report,indent=2),flush=True)

if __name__ == '__main__':
 run_checks()
