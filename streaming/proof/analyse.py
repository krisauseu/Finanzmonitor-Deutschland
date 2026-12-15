import json, csv, gzip, statistics as stats, math, sys, os, hashlib
from pathlib import Path
from datetime import datetime,timezone
def read(path):
    return json.loads(Path(path).read_text())
def series(path):
    return [json.loads(k) for k in Path(path).read_text().splitlines() if k.strip()]
def table(path):
    with open(path,newline="") as f: return list(csv.DictReader(f))
def perc(xs,p):
    return sorted(xs)[math.ceil(len(xs)*p/100)-1]
def dist(a):
    s=[float(x) for x in a]
    return dict(mean=stats.mean(s),median=stats.median(s),min=min(s),max=max(s),p95=perc(s,95),p99=perc(s,99),total=sum(s),last=s[-1])
def aggregate(r):
    totals={k:sum(float(x["cpu_"+k+"_ticks"]) for x in r) for k in ('usr','nice','sys','idle','iowait','irq','softirq','steal')}
    weighted={k:100*v/sum(totals.values()) for k,v in totals.items()}
    weighted['active']=sum(weighted[k] for k in ('usr','nice','sys','irq','softirq'))
    vals={k:dist(x[k] for x in r) for k in r[0] if k!='utc'}
    vals.update(weighted=weighted)
    return vals
def metrics(folder,kind):
    rows=table(folder/(kind+"-system.csv"))
    results=aggregate(rows)
    health=series(folder/(kind+"-health.jsonl"))
    results['health_ms']=dist([x['ms'] for x in health])
    results['checks']=len(health)
    results['health_ok']=sum(x['ok'] for x in health)
    procs=table(folder/(kind+"-processes.csv"))
    results["components"]={}
    for p in procs:
        results["components"][p["role"]]=results["components"].get(p["role"],0)+float(p["mean_pct_core_window"])
    return results,rows,procs

def analyse(folder,proof):
    meta=read(folder/"run.json")
    assert meta["complete"]
    rec=Path(meta["receiver"])
    idle,ir,ip=metrics(folder,"idle")
    stream,sr,sp=metrics(folder,"stream")
    assert (len(ir),len(sr))==(120,600)
    rx=read(rec/"receiver.json")
    rr=table(rec/"received.csv")
    fp=read(proof/"ffprobe.json")
    decode=read(proof/"decode.json")
    ff=read(rec/"result.json")
    start=rx["start_mono_ns"]
    packets=len(rr)
    assert packets==rx["frames"]==int(ff["progress"]["frame"])==int(fp["streams"][0]["nb_read_packets"])==decode["decoded"]["count"]==18000
    assert rx["flv_bytes"]==int(fp["format"]["size"])==int(ff["progress"]["total_size"])
    assert rx["avc_bytes"]==sum(int(x["avc_bytes"]) for x in rr)
    assert not rx["bad_pts"] and rx["deadline_mono_ns"]-start==600*10**9
    assert all(int(x["index"])==i and int(x["pts_ms"])==round(i/30*1000) for i,x in enumerate(rr))
    assert [i for i,x in enumerate(rr) if int(x["keyframe"])==1]==list(range(0,18000,60))
    enc=list(csv.reader((rec/"enc_pre.csv").open()))
    assert len(enc)==packets
    assert all(int(r[0])==int(r[2])==i and r[4]=="1/1000000" for i,r in enumerate(enc))
    arrival=[int(r["arrival_us"])/1000 for r in rr]
    ticks=[int(r[3])/1000 for r in enc]
    inputs=[int(r[1]) for r in enc]
    def deltas(x): return [r-l for r,l in zip(x[1:],x[:-1])]
    d=dist(deltas(arrival))
    td=dist(deltas(ticks))
    front=read(rec/"setup.json")
    timing=dict(rx_ms=d,source_ms=td,rx_wall_fps=(packets-1)*1000/(arrival[-1]-arrival[0]),
        source_wall_fps=(packets-1)*1000/(ticks[-1]-ticks[0]),rx_gaps_over_67ms=sum(x>200/3 for x in deltas(arrival)),
        source_gaps_over_67ms=sum(x>200/3 for x in deltas(ticks)),input_discontinuities=sum(x!=1 for x in deltas(inputs)),
        input_missing=sum(max(0,x-1) for x in deltas(inputs)),input_reused=sum(x==0 for x in deltas(inputs)),
        first_input=inputs[0],last_input=inputs[-1],encoder_to_first_ms=(start-front["launch_ns"])/1e6,
        lost=int(ff["progress"]["drop_frames"]),duplicates=int(ff["progress"]["dup_frames"]))
    # Count received pictures by 1 second of media time, independent of TCP burst timing.
    bandwidth=[sum(int(r["avc_bytes"])+20 for r in rr[i:i+30])*8/1000 for i in range(0,len(rr),30)]
    timeline=[x for x in series(rec/"browser.jsonl") if start<=x["mono_ns"]<start+600_000_000_000]
    changes=[]
    for r in timeline:
        sec=(r["mono_ns"]-start)/1e9
        if not changes or (r["scene"],r["sub"])!=(changes[-1]["scene"],changes[-1]["sub"]):
            changes.append(dict(sec=sec,scene=r["scene"],sub=r["sub"],animation_count=r["animations"]))
    scope=[]
    current=0
    for i,r in enumerate(sr):
        while current+1<len(changes) and changes[current+1]["sec"]<=i+1:
            current+=1
        scope.append(changes[current]["scene"])
    scenes=[]
    for name in dict.fromkeys(scope):
        selected=[x for i,x in enumerate(sr) if scope[i]==name]
        scenes.append(dict(scene=name,n=len(selected),t0=scope.index(name),
            cpu=dist(float(x["cpu_active_pct"]) for x in selected),
            stream=dist(float(x["stream_cpu_pct_core"]) for x in selected),
            mem=dist(float(x["cg_memory_current_mib"]) for x in selected)))
    browser=dict(changes=changes,scenes=scenes,samples=len(timeline),
        viewport_ok=sum(int(x['size']==[1920,1080] and x.get('bounds')==[0,0,1920,1080]) for x in timeline),
        warnings=sum(bool(x['warning']) for x in timeline),same_ticker=sum(a['ticker_x']==b['ticker_x'] for a,b in zip(timeline,timeline[1:])),
        same_clock=sum(a['time']==b['time'] for a,b in zip(timeline,timeline[1:])),
        invisible=sum(x["visible"]!="visible" for x in timeline))
    programs=series(rec/"progress.jsonl")
    valid=[r for r in programs if int(r["frame"])>=300]
    progress=dict(samples=len(programs),after_10_s=dist(float(x["fps"]) for x in valid),
        speed_after_10_s=dist(float(x["speed"].strip().removesuffix("x")) for x in valid))
    sizes=dict(total=rx["flv_bytes"],avc=rx["avc_bytes"],flv_overhead=rx["flv_bytes"]-rx["avc_bytes"],
        output_kbps=rx["flv_bytes"]*8/600000,video_kbps=rx["avc_bytes"]*8/600000,
        media_kbps_by_sec_excluding_config=dist(bandwidth),
        mb10=rx["flv_bytes"]/1e6,gb_hour=rx["flv_bytes"]*6/1e9,gb_day=rx["flv_bytes"]*144/1e9,
        tb30=rx["flv_bytes"]*4320/1e12,ffmpeg_kbps=float(ff['progress']['bitrate'].split('k')[0]))
    before=read(folder/"services-before.json")
    after=read(folder/"services-after.json")
    cpu_data=[float(x["cpu_active_pct"]) for x in sr]
    production=dict(unchanged_containers=before["containers"]==after["containers"],containers=len(before["containers"]),
        healthy_containers=sum(x.endswith(" healthy") for x in before["containers"]),
        before_failed=before["failed"],after_failed=after["failed"],
        running_disappeared=sorted(set(before['running'])-set(after['running'])))
    proc_names={x["pid"]:x["component"] for x in table(folder/"stream-roles.csv")} if (folder/"stream-roles.csv").exists() else {}
    per_pid=[dict(**x,name=proc_names.get(x['pid'],x['comm'])) for x in sp if x['role'] not in ('host','monitor')]
    for phase in (idle,stream):
        phase["real_seconds"]=phase["interval_s"]["total"]
        for dev in ("eth0","lo"):
            for key in ("rx","tx"):
                component=dev+"_"+key
                phase[component]["kbps"]=phase[component]["total"]*8/1000/phase["real_seconds"]
    stream["cpuquota_hit_pct"]=100*stream["cg_nr_throttled"]["total"]/stream["cg_nr_periods"]["total"]
    stream["over60_seconds"]=sum(v>60 for v in cpu_data)
    stream["over75_seconds"]=sum(v>75 for v in cpu_data)
    out={"idle":idle,"stream":stream,"rx":rx,"ff":ff,"probe":fp,"decoded":decode,"timing":timing,
         "browser":browser,"sizes":sizes,"progress":progress,"production":production,"pids":per_pid}
    (folder/"analysis.json").write_text(json.dumps(out,indent=2,ensure_ascii=False)+"\n")
    with (folder/"by-second.csv").open("w") as data:
        w=csv.writer(data)
        w.writerow(["second","scene","cpu_host_pct","stream_pct_core","mem_avail_mib","load1","steal_pct","media_kbps_no_header","frames"])
        for i,r in enumerate(sr):
            w.writerow([i+1,scope[i],r["cpu_active_pct"],r["stream_cpu_pct_core"],r["avail_mib"],r["load1"],r["cpu_steal_pct"],round(bandwidth[i],3),len(rr[i*30:(i+1)*30])])
    print("verified",packets,"video packets",sizes["output_kbps"],"kb/s",rx["observed_ns"]/1e9,"s")
    return out
if __name__=="__main__":
    analyse(Path(sys.argv[1]),Path(sys.argv[2]))

