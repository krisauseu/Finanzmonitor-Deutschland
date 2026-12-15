#!/usr/bin/python3
"""Compare 120 s normal production operation and 600 s of real FLV reception."""
import csv
import datetime as dt
import fcntl
import gzip
import json
import os
from pathlib import Path
import re
import signal
import socket
import statistics
import subprocess as sp
import sys
import threading
import time

UNIT="finmon-stream@test.service"
CG=Path("/sys/fs/cgroup/system.slice")/UNIT
ROOT=Path("/var/lib/finmon-stream-check")
PRIVATE=Path("/var/lib/private/finmon-cast-test")
HEALTH="https://finmon.feichti.dev/api/health"
NCPU=os.cpu_count()
HZ=os.sysconf("SC_CLK_TCK")
PAGE=os.sysconf("SC_PAGE_SIZE")
NS=1_000_000_000

def iso(ns=None):
    if ns is None:
        ns=time.time_ns()
    return dt.datetime.fromtimestamp(ns/NS,dt.timezone.utc).isoformat(timespec="microseconds")

def command(args,timeout=10):
    return sp.check_output(args,timeout=timeout,text=True).strip()

def save(path,data):
    temp=path.with_suffix(".tmp")
    temp.write_text(json.dumps(data,ensure_ascii=False,indent=2,sort_keys=True)+"\n")
    temp.replace(path)

def until(at):
    while True:
        t=at-time.monotonic_ns()
        if t<=0:
            return
        time.sleep(t/NS)

def inspect_services():
    ids=command(["docker","ps","-q"]).splitlines()
    fmt="{{.Name}} {{.State.Running}} {{.State.StartedAt}} {{.RestartCount}} {{if .State.Health}}{{.State.Health.Status}}{{else}}-{{end}}"
    containers=command(["docker","inspect","--format",fmt,*ids]).splitlines() if ids else []
    running=command(["systemctl","list-units","--type=service","--state=running","--no-pager","--no-legend"])
    failed=command(["systemctl","list-units","--failed","--no-pager","--no-legend"])
    return dict(utc=iso(),containers=sorted(containers),
                running=sorted(i.split()[0] for i in running.splitlines() if i.strip()),
                failed=[x.lstrip("● ").split()[0] for x in failed.splitlines() if x.strip()])

def health():
    t=time.monotonic_ns()
    item=dict(utc=iso(),ok=False)
    try:
        # Same local TLS virtual host as Chromium. No DNS, exports or proxy traffic.
        body=command(["curl","--noproxy","*","-fsS","--max-time","2","--resolve",
                      "finmon.feichti.dev:443:127.0.0.1",HEALTH],timeout=3)
        info=json.loads(body)
        item.update(ok=info.get("status")=="ok" and not info.get("warnings"),
                    sources=info.get("sources"),warnings=len(info.get("warnings") or []))
    except Exception as e:
        item["error"]=type(e).__name__
    item["ms"]=round((time.monotonic_ns()-t)/1e6,3)
    return item

def numbers(path,keys=None):
    val={}
    with open(path) as f:
        for line in f:
            k,v,*rest=line.split()
            k=k.rstrip(":")
            if keys is None or k in keys:
                val[k]=int(v)
    return val

def process_list(members):
    rows={}
    for entry in os.scandir("/proc"):
        if not entry.name.isdigit():
            continue
        pid=int(entry.name)
        try:
            with open(entry.path+"/stat","rb") as f:
                data=f.read()
            txt,_,stats=data.rpartition(b") ")
            rest=stats.split()
            start=int(rest[19])
            label=txt.partition(b"(")[2].decode("utf-8","replace")
            label=re.sub(r'[^A-Za-z0-9._+/@(): -]','?',label)
            if label and label[0] in "=+-@":
                label="_"+label
            role="host"
            if pid==os.getpid():
                role="monitor"
            if pid in members:
                role="other-stream"
                if label in ("ffmpeg","Xvfb"):
                    role=label
                elif "chrom" in label:
                    role="Chromium"
                elif label.startswith("python"):
                    role="receiver" if b"/receiver.py" in Path(entry.path+"/cmdline").read_bytes() else "supervisor"
            rows[pid,start]=(label,role,int(rest[11]),int(rest[12]),max(0,int(rest[21])*PAGE))
        except (OSError,ValueError,IndexError):
            continue
    return rows

def snap(streaming):
    snap_ns=time.monotonic_ns()
    utc_ns=time.time_ns()
    cpus=[]
    with open("/proc/stat") as f:
        for line in f:
            if not line.startswith("cpu"):
                break
            cpus.append(list(map(int,line.split()[1:9])))
    net={}
    for line in Path("/proc/net/dev").read_text().splitlines()[2:]:
        dev,counters=line.split(":")
        dev=dev.strip()
        if dev in ("eth0","lo"):
            ar=list(map(int,counters.split()))
            for field,i in (("rx",0),("tx",8),("rx_packets",1),("tx_packets",9),
                            ("rx_err",2),("tx_err",10),("rx_drop",3),("tx_drop",11)):
                net[dev+"_"+field]=ar[i]
    mem=numbers("/proc/meminfo",{"MemTotal","MemAvailable","SwapTotal","SwapFree","Cached","AnonPages"})
    vm=numbers("/proc/vmstat",{"pswpin","pswpout","oom_kill","pgmajfault"})
    system={"used_mib":(mem["MemTotal"]-mem["MemAvailable"])/1024,
            "avail_mib":mem["MemAvailable"]/1024,"swap_used_mib":(mem["SwapTotal"]-mem["SwapFree"])/1024,
            "anon_mib":mem["AnonPages"]/1024,"cached_mib":mem["Cached"]/1024}
    for name,value in zip(("load1","load5","load15"),os.getloadavg()):
        system[name]=value
    for target,kind in [("cpu","some"),("memory","full"),("io","full")]:
        line=next(k for k in Path("/proc/pressure/"+target).read_text().splitlines() if k.startswith(kind+" "))
        system[target+"_psi_"+kind+"_avg10"]=float(line.split()[1].split("=")[1])
    cg={}
    members=set()
    if streaming:
        try:
            members=set(map(int,(CG/"cgroup.procs").read_text().split()))
            cg=numbers(CG/"cpu.stat",{"usage_usec","user_usec","system_usec","nr_periods","nr_throttled","throttled_usec"})
            events=numbers(CG/"memory.events")
            memcg=numbers(CG/"memory.stat",{"anon","file","shmem","kernel"})
            for field in ("memory.current","memory.peak","memory.swap.current","pids.current"):
                cg[field]=int((CG/field).read_text())
            cg.update({"events_"+k:v for k,v in events.items() if k in ("high","max","oom","oom_kill")})
            cg.update({"mem_"+k:v for k,v in memcg.items()})
        except FileNotFoundError:
            if not cg:
                raise RuntimeError("Stream cgroup disappeared")
            raise
    pids=process_list(members)
    return dict(mono=snap_ns,utc=utc_ns,cpu=cpus,net=net,vm=vm,system=system,cg=cg,pids=pids,
                scan_ms=(time.monotonic_ns()-snap_ns)/1e6)

def diff(now,prev):
    return {k:x-prev.get(k,0) for k,x in now.items()}

def interval(prev,now,seq,zero):
    sec=(now["mono"]-prev["mono"])/NS
    row={"sec":seq,"utc":iso(now["utc"]),"interval_s":sec,
         "sampling_offset_ms":(now["mono"]-zero-seq*NS)/1e6,"scan_ms":now["scan_ms"]}
    for index,(last,current) in enumerate(zip(prev["cpu"],now["cpu"])):
        delta=[a-b for a,b in zip(current,last)]
        divisor=sum(delta)
        tag="cpu" if index==0 else f"cpu{index-1}"
        row[tag+"_active_pct"]=100*sum(delta[k] for k in [0,1,2,5,6])/divisor
        row[tag+"_steal_pct"]=100*delta[7]/divisor
        if index==0:
            for k,raw in zip(("usr","nice","sys","idle","iowait","irq","softirq","steal"),delta):
                row[tag+"_"+k+"_ticks"]=raw
                row[tag+"_"+k+"_pct"]=100*raw/divisor
    row.update(now["system"])
    row.update(diff(now["vm"],prev["vm"]))
    row.update(diff(now["net"],prev["net"]))
    if now["cg"]:
        cg=now["cg"]
        changed=diff(cg,prev["cg"])
        row["stream_cpu_pct_core"]=changed["usage_usec"]/(sec*10000)
        row["stream_cpu_pct_host"]=row["stream_cpu_pct_core"]/NCPU
        for key in ("usage_usec","user_usec","system_usec","nr_periods","nr_throttled","throttled_usec"):
            row["cg_"+key]=changed[key]
        for key in ("memory.current","memory.peak","memory.swap.current","mem_anon","mem_file","mem_shmem","mem_kernel"):
            row["cg_"+key.replace(".","_")+"_mib"]=cg[key]/1048576
        row["cg_tasks"]=cg["pids.current"]
        for key in ("high","max","oom","oom_kill"):
            row["cg_events_"+key]=changed["events_"+key]
    return row

def measure(folder,name,seconds,start_ns=None):
    streaming=name=="stream"
    check=folder/(name+"-health.jsonl")
    tests=[]
    thread=None
    def audit(i):
        check_result=health()
        check_result["sec"]=i
        with check.open("a") as sink:
            sink.write(json.dumps(check_result)+"\n")
        tests.append(check_result)
    rows=[]
    roles={}
    sums={}
    prev=snap(streaming)
    zero=start_ns or prev["mono"]
    save(folder/(name+"-start.json"),{k:v for k,v in prev.items() if k!="pids"})
    print(iso(),name,"start",seconds,"s",flush=True)
    with (folder/(name+"-system.csv")).open("x",buffering=1) as system, \
          gzip.open(folder/(name+"-pids.csv.gz"),"xt",compresslevel=2) as raw:
        pw=csv.writer(raw)
        pw.writerow(["sec","pid","start_ticks","comm","role","user_ticks","sys_ticks","pct_one_cpu","rss_kib"])
        for i in range(1,seconds+1):
            if (i-1)%15==0:
                thread=threading.Thread(target=audit,args=(i-1,),daemon=True)
                thread.start()
            until(zero+i*NS)
            now=snap(streaming)
            row=interval(prev,now,i,zero)
            elapsed=row["interval_s"]
            for key,info in now["pids"].items():
                label,role,user,kernel,rss=info
                old=prev["pids"].get(key)
                if old:
                    u=user-old[2]
                    s=kernel-old[3]
                    if role=="host" and (old[1]!="host" or key in roles):
                        role=roles.get(key,old[1])
                else:
                    u,s=user,kernel
                if role!="host":
                    roles[key]=role
                pct=(u+s)/HZ/elapsed*100
                if not rss and not (u+s) and role=="host":
                    continue
                pw.writerow([i,key[0],key[1],label,role,u,s,round(pct,5),rss//1024])
                if key not in sums:
                    sums[key]=[label,role,0,0,0,0.0,0,0]
                value=sums[key]
                value[0]=label
                value[2]+=u
                value[3]+=s
                value[4]+=1
                value[5]=max(value[5],pct)
                value[6]+=rss
                value[7]=max(value[7],rss)
            if i==1:
                writer=csv.DictWriter(system,fieldnames=row.keys())
                writer.writeheader()
            writer.writerow({k:round(v,6) if isinstance(v,float) else v for k,v in row.items()})
            rows.append(row)
            if row["oom_kill"] or row.get("cg_events_oom",0) or row["avail_mib"]<1536:
                raise RuntimeError("Memory safety threshold")
            if len(tests)>1 and all(not t["ok"] or t["ms"]>1500 for t in tests[-2:]):
                raise RuntimeError("Two failed health checks or high latency")
            if streaming and i%15==0 and i<seconds:
                for service in ("caddy.service","docker.service","pocketbase.service","pocketbase3.service","pocketbase-zahlenruhe.service"):
                    if command(["systemctl","is-active",service],timeout=1.5)!="active":
                        raise RuntimeError("Production unit no longer active")
            if i%30==0 or i==seconds:
                last=rows[-30:]
                print(iso(),name,i,"CPU %.2f %% / steal %.3f %% / available %.1f MiB / load %.2f / stream %.1f %% of one CPU"%
                      (statistics.mean(x["cpu_active_pct"] for x in last),statistics.mean(x["cpu_steal_pct"] for x in last),
                       row["avail_mib"],row["load1"],statistics.mean(x.get("stream_cpu_pct_core",0.) for x in last)),flush=True)
            prev=now
    if thread:
        thread.join(4)
    if len(tests)!=(seconds+14)//15:
        raise RuntimeError("Incomplete health samples")
    save(folder/(name+"-end.json"),{k:v for k,v in prev.items() if k!="pids"})
    dur=sum(x["interval_s"] for x in rows)
    with (folder/(name+"-processes.csv")).open("x") as f:
        w=csv.writer(f)
        w.writerow(["pid","start_ticks","comm","role","samples","user_s","sys_s","mean_pct_core_window",
                    "mean_pct_host_window","peak_pct_core_1s","mean_rss_mib_observed","peak_rss_mib"])
        for key,(label,role,u,s,n,peak,totalmem,peakmem) in sorted(sums.items(),key=lambda z:-sum(z[1][2:4])):
            pct=(u+s)*100/HZ/dur
            w.writerow([key[0],key[1],label,role,n,u/HZ,s/HZ,round(pct,6),round(pct/NCPU,6),
                        round(peak,5),round(totalmem/n/1048576,3),round(peakmem/1048576,3)])
    return rows

def main(test_only=False):
    if socket.gethostname()!="feichti-app":
        raise RuntimeError("Wrong server")
    os.umask(0o077)
    ROOT.mkdir(mode=0o700,parents=True,exist_ok=True)
    lock=(ROOT/".lock").open("a")
    fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    suffix=dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    folder=ROOT/(("selfcheck-" if test_only else "run-")+suffix)
    folder.mkdir(mode=0o700)
    print("directory",folder,flush=True)
    info=dict(host=socket.gethostname(),start=iso(),ncpu=NCPU,hz=HZ,page=PAGE,local_receiver=True,
              guard="app/guard.py",baseline=120,stream=600)
    save(folder/"run.json",info)
    production=inspect_services()
    save(folder/"services-before.json",production)
    if test_only:
        measure(folder,"idle",3)
        print("Sensor check complete")
        return
    for mode in ("local","test","probe"):
        if command(["systemctl","show",f"finmon-stream@{mode}.service","-p","ActiveState","--value"])!="inactive":
            raise RuntimeError("Another instance is active")
    if not health()["ok"] or any(x.endswith("unhealthy") for x in production["containers"]):
        raise RuntimeError("Production not ready")
    idle=measure(folder,"idle",120)
    last=idle[-15:]
    if (min(x["avail_mib"] for x in last)<2560 or statistics.mean(x["cpu_active_pct"]+x["cpu_steal_pct"] for x in last)>28
            or last[-1]["load1"]>3.6 or max(x["cpu_steal_pct"] for x in last)>12):
        raise RuntimeError("Not enough resources after baseline")
    try:
        sp.run(["systemctl","start",UNIT],timeout=15,check=True)
        invocation=command(["systemctl","show",UNIT,"--value","-p","InvocationID"])
        if not re.fullmatch(r"[a-f0-9]{32}",invocation):
            raise RuntimeError("No matching service invocation")
        path=PRIVATE/invocation
        info.update(invocation=invocation,receiver=str(path))
        save(folder/"run.json",info)
        deadline=time.monotonic()+25
        while not (path/"start.json").is_file():
            if time.monotonic()>deadline or not CG.exists():
                raise RuntimeError("Receiver not ready")
            time.sleep(.005)
        first=json.loads((path/"start.json").read_text())
        zero=first["start_mono_ns"]
        if not 0<=time.monotonic_ns()-zero<NS:
            raise RuntimeError("Invalid receiver time")
        rows=measure(folder,"stream",600,zero)
        deadline=time.monotonic()+9
        while time.monotonic()<deadline and CG.exists():
            time.sleep(.15)
        result=command(["systemctl","show",UNIT,"-p","Result","-p","ActiveState","-p","ExecMainStatus",
                    "-p","CPUUsageNSec","-p","MemoryPeak","-p","IPIngressBytes","-p","IPEgressBytes",
                    "-p","ExecMainStartTimestamp","-p","ExecMainExitTimestamp"])
        (folder/"systemd.txt").write_text(result+"\n")
        if "ActiveState=inactive" not in result or "Result=success" not in result:
            raise RuntimeError(result)
        final=json.loads((path/"receiver.json").read_text())
        if final["frames"]!=18000 or final["bad_pts"] or not (path/"result.json").is_file():
            raise RuntimeError("Receiver did not confirm the entire run")
        info.update(end=iso(),complete=True)
        print(iso(),"COMPLETE",final["frames"],final["flv_bytes"])
    finally:
        sp.run(["systemctl","stop",UNIT],timeout=10,check=False)
        save(folder/"services-after.json",inspect_services())
        save(folder/"run.json",info)
        print(iso(),"Test service stopped")
    lock.close()

if __name__=="__main__":
    if len(sys.argv)!=2 or sys.argv[1] not in ("--selfcheck","--measure"):
        sys.exit("Run once with --selfcheck or --measure")
    signal.signal(signal.SIGTERM,lambda *_:sys.exit(1))
    main(sys.argv[1]=="--selfcheck")
