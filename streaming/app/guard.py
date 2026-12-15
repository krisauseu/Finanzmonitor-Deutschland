"""Protect the production host. Hard cgroup limits in the unit also apply."""
from pathlib import Path
import os
import shutil
import signal
import threading
import time

def cpu():
    with open("/proc/stat") as f:
        return list(map(int,f.readline().split()[1:9]))

def avail():
    with open("/proc/meminfo") as f:
        return int(next(line for line in f if line.startswith("MemAvailable:")).split()[1])//1024

def pressure(name,kind):
    with open("/proc/pressure/"+name) as f:
        return float(next(line for line in f if line.startswith(kind+" ")).split()[1].split("=")[1])

def preflight():
    if avail()<2560 or os.getloadavg()[0]>3.6 or pressure("memory","full")>=1:
        raise RuntimeError("Insufficient reserve (memory, load or PSI)")
    if shutil.disk_usage(os.environ['STATE_DIRECTORY']).free<6*1024**3:
        raise RuntimeError("Disk reserve below 6 GiB")

class Guard:
    def __init__(self):
        self.stopped=threading.Event()
        self.streak={}
        self.last=cpu()

    def check(self,code,over,seconds):
        self.streak[code]=(self.streak.get(code,0)+1) if over else 0
        if self.streak[code]>=seconds:
            raise RuntimeError(code)

    def evaluate(self):
        now=cpu()
        delta=[a-b for a,b in zip(now,self.last)]
        self.last=now
        total=max(1,sum(delta))
        used=100-100*delta[3]/total
        stolen=100*delta[7]/total
        if avail()<1536:
            raise RuntimeError("MemAvailable < 1536 MiB")
        if shutil.disk_usage(os.environ["STATE_DIRECTORY"]).free<5*1024**3:
            raise RuntimeError("Disk reserve below 5 GiB")
        self.check("non-idle >=98% for 3s",used>=98,3)
        self.check("non-idle >=92% for 5s",used>=92,5)
        self.check("steal >=15% for 5s",stolen>=15,5)
        self.check("load1 >=6 for 15s",os.getloadavg()[0]>=6.0,15)
        self.check("memory full avg10 >=2%",pressure("memory","full")>=2,2)
        self.check("IO full avg10 >=15%",pressure("io","full")>=15,3)
        self.check("CPU some avg10 >=65%",pressure("cpu","some")>=65,5)

    def watch(self):
        try:
            while not self.stopped.wait(1):
                self.evaluate()
        except BaseException as e:
            print("SAFETY STOP",str(e),flush=True)
            os.kill(os.getpid(),signal.SIGTERM)

    def start(self):
        preflight()
        threading.Thread(target=self.watch,daemon=True,name="protection").start()
