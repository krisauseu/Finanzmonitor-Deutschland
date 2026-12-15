"""One loopback-only FLV sink. Count AVC access units, byte lengths and arrival times."""
import json
import os
from pathlib import Path
import socket
import sys
import time

def atomic(path,report):
    tmp=path.with_suffix(".tmp")
    tmp.write_text(json.dumps(report,indent=2,sort_keys=True)+"\n")
    tmp.replace(path)

def until_ns(end):
    while True:
        rest=(end-time.monotonic_ns())/1e9
        if rest<=0:
            return
        time.sleep(rest)

def receive(sock,folder,seconds):
    if sock.getsockname()[0]!="127.0.0.1":
        raise RuntimeError("Not loopback")
    sock.settimeout(8)
    conn,peer=sock.accept()
    sock.close()
    if peer[0]!="127.0.0.1":
        raise RuntimeError("Unexpected peer")
    report={"receiver_pid":os.getpid(),"local_port":conn.getsockname()[1],
        "peer":peer[0],"target_seconds":seconds}
    count=bad=video=keys=total=sync=0
    start=end=pts0=last=pts=0
    conn.settimeout(6)
    with conn,conn.makefile("rb",buffering=131072) as src, \
            (folder/"received.flv").open("xb",buffering=262144) as out, \
            (folder/"received.csv").open("x",buffering=65536) as frames:
        frames.write("index,pts_ms,arrival_us,avc_bytes,keyframe,cumulative_flv_bytes\n")
        head=src.read(13)
        if len(head)!=13 or head[:3]!=b"FLV" or head[4]!=1 or int.from_bytes(head[5:9],"big")!=9:
            raise RuntimeError("Expected video-only FLV")
        out.write(head)
        total+=len(head)
        while True:
            if end:
                remaining=(end-time.monotonic_ns())/1e9
                if remaining<=0:
                    break
                if remaining<6.0:
                    conn.settimeout(max(.001,remaining))
            try:
                hdr=src.read(11)
                if not hdr:
                    break
                if len(hdr)!=11:
                    raise RuntimeError("Truncated FLV header")
                length=int.from_bytes(hdr[1:4],"big")
                if length>4*1024*1024 or total>560_000_000:
                    raise RuntimeError("Recording limit")
                data=src.read(length+4)
            except TimeoutError:
                if end and time.monotonic_ns()>=end:
                    break
                raise
            at=time.monotonic_ns()
            if len(data)!=length+4 or int.from_bytes(data[-4:],"big")!=length+11:
                raise RuntimeError("Broken FLV tag")
            out.write(hdr)
            out.write(data)
            total+=length+15
            if hdr[0]==8:
                raise RuntimeError("Unexpected audio")
            if hdr[0]==9 and data[1]==1:
                if (data[0]&15)!=7:
                    raise RuntimeError("Expected H.264")
                dts=(hdr[7]<<24)+int.from_bytes(hdr[4:7],"big")
                pts=dts+int.from_bytes(data[2:5],"big",signed=True)
                if not count:
                    start=at
                    end=start+seconds*1_000_000_000
                    pts0=pts
                    report.update(start_mono_ns=start,start_utc_ns=time.time_ns()-(time.monotonic_ns()-start),
                                  deadline_mono_ns=end,first_pts_ms=pts0)
                    atomic(folder/"start.json",report)
                if pts-pts0!=round(count*1000/30):
                    bad+=1
                last=at
                k=int(data[0]>>4==1)
                keys+=k
                video+=length-5
                frames.write(f"{count},{pts},{(at-start)//1000},{length-5},{k},{total}\n")
                count+=1
                if count%30==0:
                    frames.flush()
            if total-sync>=8*1024**2:
                # Sequential temporary recording. Keep its file cache out of RAM measurements.
                out.flush()
                os.fdatasync(out.fileno())
                os.posix_fadvise(out.fileno(),sync,total-sync,os.POSIX_FADV_DONTNEED)
                sync=total
        eos=time.monotonic_ns()
        out.flush()
        if total!=out.tell():
            raise RuntimeError("Byte count differs")
        if not count:
            raise RuntimeError("Empty FLV stream")
        if count==30*seconds:
            # Frame 17999 remains on screen until the 600.000 s boundary.
            until_ns(end)
        closed=time.monotonic_ns()
    report.update(frames=count,keyframes=keys,bad_pts=bad,last_pts_ms=pts,flv_bytes=total,
                  avc_bytes=video,last_arrival_ns=last-start,end_of_input_ns=eos-start,
                  observed_ns=closed-start,deadline_error_ns=closed-end,
                  media_seconds=round((pts-pts0)/1000+1/30,3))
    atomic(folder/"receiver.json",report)
    print("receiver",json.dumps(report),flush=True)
    if count!=seconds*30 or bad or pts0!=0:
        raise RuntimeError("Timebase or frame count incorrect")

if __name__=="__main__":
    receive(socket.socket(fileno=int(sys.argv[1])),Path(sys.argv[2]),600)
