"""One private local output. Only 'test' creates a bounded local receiver."""
import json
import os
from pathlib import Path
import socket
import subprocess as sp
import sys
import threading
import time

sys.path.insert(0,"/usr/local/lib/finmon")
from display import Screen, DISPLAY, complete, stop
from guard import Guard
from receiver import atomic

def cmdline(port,folder=None):
    cmd=["ffmpeg","-hide_banner","-nostdin","-nostats","-loglevel","info" if folder else "warning",
          "-progress","pipe:1","-stats_period","1","-filter_threads","1",
          "-thread_queue_size","5","-f","x11grab","-framerate","30","-video_size","1920x1080",
          "-draw_mouse","0","-probesize","32","-fpsprobesize","0","-i",DISPLAY+".0+0,0",
          "-an","-map","0:v:0","-vf","scale=out_color_matrix=bt709:out_range=tv:flags=fast_bilinear,format=yuv420p",
          "-r:v","30","-fps_mode:v","cfr","-c:v","libx264","-preset","ultrafast",
          "-tune","zerolatency","-threads:v","2","-pix_fmt","yuv420p","-g","60","-keyint_min","60",
          "-sc_threshold","0","-bf","0","-color_range","tv","-colorspace","bt709",
          "-color_primaries","bt709","-color_trc","bt709",
          "-b:v","6795k","-minrate:v","6795k","-maxrate:v","6795k","-bufsize:v","13590k",
          "-x264-params","nal-hrd=cbr:force-cfr=1:vbv-init=1"]
    if folder:
        cmd+=["-frames:v","18000","-t","600","-stats_enc_pre",str(folder/"enc_pre.csv"),
              "-stats_enc_pre_fmt","{n},{ni},{pts},{ptsi},{tbi},{ti}"]
    cmd+=["-flush_packets","1","-flvflags","no_duration_filesize","-f","flv",
          "tcp://127.0.0.1:"+str(port)+"?tcp_nodelay=1&timeout=5000000"]
    return cmd

def finished(proc):
    return os.waitid(os.P_PID,proc.pid,os.WEXITED|os.WNOHANG|os.WNOWAIT) is not None

def reap(proc):
    _,status,usage=os.wait4(proc.pid,0)
    proc.returncode=os.waitstatus_to_exitcode(status)
    return dict(pid=proc.pid,code=proc.returncode,cpu_s=usage.ru_utime+usage.ru_stime,
                user_s=usage.ru_utime,sys_s=usage.ru_stime,peak_rss_kib=usage.ru_maxrss)

class Progress:
    def __init__(self):
        self.last={}
        self.last_seen=time.monotonic()
    def read(self,stdout,folder):
        current={}
        log=(folder/"progress.jsonl").open("x",buffering=1) if folder else None
        try:
            for line in stdout:
                key,sep,val=line.strip().partition("=")
                if sep:
                    current[key]=val.strip()
                if key=="progress":
                    self.last_seen=time.monotonic()
                    current["mono_ns"]=time.monotonic_ns()
                    self.last=current
                    if log:
                        log.write(json.dumps(current)+"\n")
                    current={}
        finally:
            if log:
                log.close()

def main(mode):
    if mode not in ("probe","test","local"):
        raise ValueError("Use probe, test or local")
    lock=socket.socket(socket.AF_UNIX)
    lock.bind("\0finmon-stream-instance-lock")
    g=Guard()
    g.start()
    base=Path(os.environ["STATE_DIRECTORY"])
    out=None
    if mode=="test":
        out=base/os.environ["INVOCATION_ID"]
        out.mkdir(mode=0o700)
    screen=Screen()
    reader=enc=errfile=trace=None
    progress=Progress()
    try:
        initial=screen.start()
        if initial["warning"]:
            raise RuntimeError("Broadcast source reports a warning")
        if mode=="probe":
            # Offline single-frame check using the exact test encoder and pixel conversion.
            pic=base/"screen.flv"
            image=cmdline(0)
            image[image.index("-progress"):image.index("-progress")+2]=[]
            image[-1:]=["-frames:v","1","-y",str(pic)]
            sp.run(image,check=True,timeout=8)
            sp.run(["ffmpeg","-v","error","-nostdin","-i",str(pic),
                    "-frames:v","1","-threads:v","1","-y",str(base/"screen.png")],check=True,timeout=6)
            return
        if mode=="test":
            listener=socket.socket(socket.AF_INET,socket.SOCK_STREAM)
            listener.bind(("127.0.0.1",0))
            listener.listen(1)
            port=listener.getsockname()[1]
            reader=sp.Popen([sys.executable,"-I","-B","-u","/usr/local/lib/finmon/receiver.py",
                str(listener.fileno()),str(out)],pass_fds=(listener.fileno(),),stdin=sp.DEVNULL)
            listener.close()
            errfile=(out/"ffmpeg.log").open("x")
            trace=(out/"browser.jsonl").open("x",buffering=1)
        else:
            # Local mode requires an existing, private listener. No server or auto-restart.
            port=16081
        encoder_cmd=cmdline(port,out)
        before=time.monotonic_ns()
        enc=sp.Popen(encoder_cmd,stdin=sp.DEVNULL,stdout=sp.PIPE,stderr=errfile,text=True,bufsize=1)
        thread=threading.Thread(target=progress.read,args=(enc.stdout,out),daemon=True,name="ffmpeg-stats")
        thread.start()
        if out:
            atomic(out/"setup.json",dict(version=1,ffmpeg=encoder_cmd,launch_ns=before,initial=initial,
                pids=dict(chromium=screen.chromium.pid,xvfb=screen.xvfb.pid,ffmpeg=enc.pid,
                    receiver=reader.pid,supervisor=os.getpid())))
        prev_scene=prev_clock=prev_ticker=None
        bad=stall=clock_stall=0
        next_inspect=time.monotonic()
        while True:
            if finished(enc):
                if not reader:
                    raise RuntimeError("Local output ended")
                break
            if reader and finished(reader):
                if time.monotonic_ns()-before<599_000_000_000:
                    raise RuntimeError("Receiver ended early")
            if screen.chromium.poll() is not None or screen.xvfb.poll() is not None:
                raise RuntimeError("Display process exited")
            if time.monotonic()-progress.last_seen>9:
                raise RuntimeError("No encoder progress")
            if time.monotonic()>=next_inspect:
                row=screen.snapshot()
                row["mono_ns"]=time.monotonic_ns()
                if trace:
                    trace.write(json.dumps(row,ensure_ascii=False)+"\n")
                if (row.get("scene"),row.get("sub"))!=prev_scene:
                    prev_scene=(row.get("scene"),row.get("sub"))
                    print("scene",*prev_scene,"navigation ms",row.get("nav_ms"))
                bad=bad+1 if not complete(row) or row.get("warning") else 0
                stall=stall+1 if row.get("ticker_x")==prev_ticker else 0
                clock_stall=clock_stall+1 if row.get("time")==prev_clock else 0
                prev_ticker,prev_clock=row.get("ticker_x"),row.get("time")
                if bad>=3 or stall>=4 or clock_stall>=5:
                    raise RuntimeError("Broadcast missing, warning or stalled")
                next_inspect+=1
                if next_inspect<time.monotonic():
                    next_inspect=time.monotonic()+1
            time.sleep(.045)
        enc_end=time.monotonic_ns()
        thread.join(timeout=2)
        while not finished(reader):
            if time.monotonic_ns()-before>603_000_000_000:
                raise TimeoutError("Receiver")
            time.sleep(.01)
        # Keep process accounting visible across the last sample.
        time.sleep(.15)
        result={"ffmpeg":reap(enc),"receiver":reap(reader),"progress":progress.last,
                "ffmpeg_exit_observed_ns":enc_end,"completed_mono_ns":time.monotonic_ns()}
        atomic(out/"result.json",result)
        print("final",json.dumps(result))
        if (result["ffmpeg"]["code"] or result["receiver"]["code"] or
            progress.last.get("progress")!="end" or int(progress.last.get("frame","0"))!=18000):
            raise RuntimeError("Incomplete test")
    finally:
        for p in (enc,reader):
            stop(p)
        screen.close()
        if errfile:
            errfile.close()
        if trace:
            trace.close()
        g.stopped.set()
        lock.close()

if __name__=="__main__":
    main(sys.argv[1])
