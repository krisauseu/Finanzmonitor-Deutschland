#!/usr/bin/python3
"""Offline verification of the bytes actually received. No network or browser."""
from pathlib import Path
import subprocess as sp
import os,json,csv,hashlib,time,statistics,sys

root=Path("/var/lib/finmon-cast-proof")
dest=root/os.environ["INVOCATION_ID"]
dest.mkdir(mode=0o700)
os.chdir(dest)
def run(*args,stdout=None):
    sp.run(list(args),check=True,stdout=stdout,stdin=sp.DEVNULL)
def delta(p):
    rows=[list(map(str.strip,l.split(','))) for l in p.read_text().splitlines() if l.strip() and not l.startswith('#')]
    assert len(rows)==18000
    adjacent=[]
    longest=1
    current=1
    for i,r in enumerate(rows):
        if i and rows[i-1][5]==r[5]:
            current+=1
            adjacent.append(i)
            longest=max(current,longest)
        else:
            current=1
    return dict(count=len(rows),same=len(adjacent),longest=longest,
                repeated=adjacent[:200],timebase=[x for x in p.read_text().splitlines() if x.startswith("#tb")])
print("Proof",dest,flush=True)
input_path=Path("/var/lib/finmon-cast-test")/sys.argv[1]/"received.flv"
with open(input_path,"rb") as f:
    fingerprint=hashlib.file_digest(f,"sha256").hexdigest()
Path("received.sha256").write_text(fingerprint+"  received.flv\n")
with open("ffprobe.json","w") as out:
    run("ffprobe","-v","error","-count_packets","-show_entries",
        "stream=codec_name,codec_type,profile,level,width,height,pix_fmt,color_range,color_space,color_transfer,color_primaries,r_frame_rate,avg_frame_rate,time_base,nb_read_packets,start_time,bit_rate:format=format_name,duration,start_time,size,bit_rate","-of","json",str(input_path),stdout=out)
streams=json.load(open("ffprobe.json"))["streams"]
s=streams[0]
assert len(streams)==1 and (s["width"],s["height"],s["codec_name"],s["r_frame_rate"],s["nb_read_packets"])==(1920,1080,"h264","30/1","18000")
print("ffprobe",s,flush=True)
# Ensure all 18,000 pictures decode. Analyze actual consecutive pixels, no fps conversion.
run("ffmpeg","-v","error","-nostdin","-xerror","-threads:v","1","-filter_complex_threads","1",
    "-i",str(input_path),"-filter_complex",
    "[0:v]split=3[v][tr][tm];[tr]crop=1520:54:320:1016,extractplanes=y[t];[tm]crop=1520:54:320:1016,tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=motion.txt[m]",
    "-map","[v]","-c:v","rawvideo","-threads:v","1","-fps_mode","passthrough","-f","framecrc","full.crc",
    "-map","[t]","-c:v","rawvideo","-threads:v","1","-fps_mode","passthrough","-f","framehash","-hash","sha256","ticker.sha256",
    "-map","[m]","-fps_mode","passthrough","-f","null","-")
data=dict(decoded=delta(Path("full.crc")),ticker=delta(Path("ticker.sha256")))
motion=[float(s.partition('=')[2]) for s in open("motion.txt") if s.startswith('lavfi.signalstats.YAVG=')]
assert len(motion)==17999
data.update(motion_min=min(motion),motion_median=statistics.median(motion),
            motion_lt_01=sum(s<0.1 for s in motion),motion_lt_05=sum(s<0.5 for s in motion))
Path("decode.json").write_text(json.dumps(data,indent=2)+"\n")
print("Decoded",len(motion)+1,"full repeats",data["decoded"]["same"],"ticker repeats",data["ticker"]["same"],flush=True)
# Preserve actual encoded keyframes and packets. Concatenate only complete GOPs.
# First two keyframes, then six seconds across each main transition.
sections=[(0,4),(176,182),(296,302),(416,422),(536,542),(596,600)]
n=0
keyframes=[]
with open(input_path,"rb") as source, open("excerpts.flv","xb") as clip:
    clip.write(source.read(13))
    original=0
    while True:
        hdr=source.read(11)
        if not hdr:
            break
        size=int.from_bytes(hdr[1:4],"big")
        buf=source.read(size+4)
        assert len(buf)==size+4
        if hdr[0]!=9 or buf[1]==0:
            assert original==0
            clip.write(hdr+buf)
            continue
        if buf[1]==2:
            continue
        assert buf[1]==1 and buf[2:5]==bytes(3)
        if any(start*30<=original<end*30 for start,end in sections):
            if buf[0]>>4==1:
                keyframes.append(n)
            assert n%60!=0 or keyframes[-1]==n
            stamp=round(n*1000/30)
            clip.write(hdr[:4]+stamp.to_bytes(3,"big")+b"\0"+hdr[8:]+buf)
            n+=1
        original+=1
assert n==960 and original==18000
run("ffmpeg","-v","error","-nostdin","-i","excerpts.flv","-map","0:v","-an","-c:v","copy","-movflags","+faststart","Finanzmonitor-Ausschnitt.mp4")
run("ffmpeg","-v","error","-nostdin","-xerror","-threads:v","1","-i","Finanzmonitor-Ausschnitt.mp4","-map","0:v:0","-f","null","-")
with open("sample.json","w") as out:
    run("ffprobe","-v","error","-count_packets","-show_entries",
        "stream=codec_name,width,height,avg_frame_rate,nb_read_packets:format=duration,size","-of","json","Finanzmonitor-Ausschnitt.mp4",stdout=out)
info=json.load(open("sample.json"))
assert int(info["streams"][0]["nb_read_packets"])==n
print("Excerpt validated",info,flush=True)
run("ffmpeg","-v","error","-nostdin","-threads:v","1","-filter_threads","1","-i","Finanzmonitor-Ausschnitt.mp4",
    "-vf",r"select='eq(n,60)+eq(n,255)+eq(n,435)+eq(n,615)+eq(n,795)+eq(n,950)',scale=640:360,tile=2x3",
    "-frames:v","1","-threads:v","1","-q:v","2","overview.jpg")
print("OK",flush=True)

