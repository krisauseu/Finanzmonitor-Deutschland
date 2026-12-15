#!/usr/bin/python3
import importlib.util
import os
import pathlib
import sys
import time
from unittest.mock import patch
path=pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(path/"app"))
sys.path.insert(0,str(path/"bin"))
import guard
import measure
for code in ("high","steal","pressure","memory"):
    g=guard.Guard()
    data={"high":[65,10,24,1,0,0,0,0],"steal":[0,0,0,80,0,0,0,20],
          "pressure":[0,0,0,100,0,0,0,0],"memory":[0,0,0,100,0,0,0,0]}[code]
    g.last=[0]*8
    try:
        with patch.dict(os.environ,STATE_DIRECTORY="/opt/finmon-stream"), \
             patch("guard.cpu",lambda:[a+b for a,b in zip(g.last,data)]), \
             patch("guard.avail",lambda:1024 if code=="memory" else 5000), \
             patch("guard.pressure",lambda what,kind:3 if code=="pressure" and what=="memory" else 0):
            for i in range(1,7):
                g.evaluate()
    except RuntimeError as err:
        assert i=={"high":3,"steal":5,"pressure":2,"memory":1}[code],err
        print("PASS",code,"at",i,"s",err)
    else:
        raise AssertionError(code)
measure.CG=pathlib.Path("/sys/fs/cgroup/system.slice/finmon-stream@probe.service")
if measure.CG.exists():
    a=measure.snap(True)
    time.sleep(.25)
    b=measure.snap(True)
    print("Probe roles",sorted({p[1] for p in b["pids"].values()}))
    print("Cgroup fields",b["cg"])
    row=measure.interval(a,b,1,a["mono"])
    print("CPU",row["cpu_active_pct"],row["stream_cpu_pct_core"])
