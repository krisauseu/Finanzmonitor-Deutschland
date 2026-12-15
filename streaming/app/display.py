"""Private X11 display and Chromium. DevTools pipe, never a TCP debug port."""
import json
import os
from pathlib import Path
import secrets
import select
import subprocess as sp
import time

URL = "https://finmon.feichti.dev/stream"
DISPLAY = ":187"
# With no WM Chromium reserves a one-pixel outer margin. Capture only the verified viewport.
SCREEN = "1921x1081"
CHROME = "/usr/lib/chromium/chromium"
SNAP = r"""(() => {
 let s=document.querySelector('main.broadcast .stage'), t=document.querySelector('.ticker-track'),
     r=s?.getBoundingClientRect(), a=t?.getAnimations()[0];
 return {
 url:location.href, visible:document.visibilityState, ready:document.readyState,
 size:[innerWidth,innerHeight], dpr:window.devicePixelRatio, fonts:document.fonts.status,
 bounds:r?[r.x,r.y,r.width,r.height]:null,
 scene:s?.dataset.scene??null, sub:s?.dataset.subscene??null,
 warning:document.querySelector('.tv-warning')?.innerText??'',
 time:document.querySelector('.tv-clock')?.innerText??'',
 animations:document.getAnimations().filter(x=>x.playState==='running').length,
 ticker_ms:a?.currentTime??null, ticker_x:t?new DOMMatrix(getComputedStyle(t).transform).m41:null,
 nav_ms:Math.round(performance.now()), reduced:matchMedia('(prefers-reduced-motion: reduce)').matches
 };
})()"""

def complete(row):
    return (row.get("url")==URL and row.get("ready")=="complete" and row.get("visible")=="visible"
        and row.get("size")==[1920,1080] and row.get("bounds")==[0,0,1920,1080]
        and row.get("dpr")==1 and row.get("scene") and row.get("fonts")=="loaded"
        and row.get("animations",0)>0 and row.get("ticker_ms") is not None
        and not row.get("reduced") and any(k.isdigit() for k in row.get("time","")))

def stop(p):
    if p is None or p.poll() is not None:
        return
    p.terminate()
    try:
        p.wait(1.3)
    except sp.TimeoutExpired:
        p.kill()
        p.wait()

class Screen:
    def __init__(self):
        self.chromium = self.xvfb = self.session = None
        self.counter = 0
        self.buffer = bytearray()

    def start(self):
        for d in (os.environ["HOME"],os.environ["XDG_RUNTIME_DIR"]):
            Path(d).mkdir(mode=0o700,exist_ok=True)
        os.environ.update(DISPLAY=DISPLAY, XAUTHORITY="/tmp/home/.Xauthority", DBUS_SESSION_BUS_ADDRESS="disabled:")
        Path(os.environ["XAUTHORITY"]).touch(mode=0o600)
        # Cookie via stdin keeps it out of process arguments.
        sp.run(["xauth","-q"],input=f"add {DISPLAY} MIT-MAGIC-COOKIE-1 {secrets.token_hex(16)}\n",
               text=True,check=True)
        Path("/tmp/.X11-unix").mkdir(mode=0o700,exist_ok=True)
        self.xvfb = sp.Popen(["Xvfb", DISPLAY, "-screen","0",SCREEN+"x24","-nolisten","tcp",
                   "-auth",os.environ["XAUTHORITY"],"-noreset","-dpi","96","-nocursor","-s","0","-fakescreenfps","60"],
                   stdin=sp.DEVNULL)
        for _ in range(60):
            if self.xvfb.poll() is not None:
                raise RuntimeError("Xvfb did not start")
            if Path("/tmp/.X11-unix/X"+DISPLAY[1:]).exists() and sp.run(
                    ["xdpyinfo"],stdout=sp.DEVNULL,stderr=sp.DEVNULL,timeout=2).returncode==0:
                break
            time.sleep(.05)
        else:
            raise TimeoutError("Xvfb")
        args = [CHROME,"--remote-debugging-pipe","--user-data-dir=/tmp/chrome",
           "--disk-cache-size=16777216","--disable-gpu","--disable-gpu-compositing","--disable-software-rasterizer","--force-color-profile=srgb","--ozone-platform=x11",
           "--log-level=3","--disable-sync","--disable-extensions","--disable-default-apps","--disable-component-update",
           "--no-first-run","--no-default-browser-check","--disable-search-engine-choice-screen",
           "--disable-crash-reporter","--disable-breakpad","--password-store=basic","--no-proxy-server",
           "--disable-features=Translate,MediaRouter,OptimizationHints,AutofillServerCommunication",
           "--disable-background-networking","--disable-backgrounding-occluded-windows",
           "--disable-renderer-backgrounding","--disable-background-timer-throttling",
           "--host-resolver-rules=MAP finmon.feichti.dev 127.0.0.1, MAP * ~NOTFOUND",
           "--mute-audio","--force-device-scale-factor=1","--lang=de-DE",
           "--window-size=1920,1080","--window-position=0,0","--kiosk","about:blank"]
        self.chromium=sp.Popen(["/bin/sh","-c",'exec "$@" 3<&0 4>&1 </dev/null >/dev/null',"cdp",*args],
                               stdin=sp.PIPE,stdout=sp.PIPE,bufsize=0)
        print("Chromium",self.call("Browser.getVersion")["product"])
        for _ in range(40):
            targets=[x for x in self.call("Target.getTargets")["targetInfos"] if x["type"]=="page"]
            if targets:
                break
            time.sleep(.05)
        if not targets:
            raise RuntimeError("Browser did not create a page")
        self.session=self.call("Target.attachToTarget",targetId=targets[0]["targetId"],flatten=True)["sessionId"]
        self.call("Page.enable")
        response=self.call("Page.navigate",url=URL)
        if response.get("errorText"):
            raise RuntimeError(response["errorText"])
        end=time.monotonic()+14
        last={}
        while time.monotonic()<end:
            time.sleep(.15)
            try:
                last=self.snapshot()
            except ValueError:
                continue
            if complete(last):
                # Browser-local compositing hint only. All animations and data remain native.
                self.call("Runtime.evaluate",expression="""(()=>{const el=document.createElement('style');
                          el.textContent='.stage .hub {will-change: transform}';
                          document.head.append(el)})()""")
                time.sleep(.8)
                check=self.snapshot()
                if complete(check) and check["ticker_ms"]>last["ticker_ms"] and check["ticker_x"]!=last["ticker_x"]:
                    print("ready",json.dumps(check,ensure_ascii=False))
                    return check
        raise RuntimeError(f"No valid animated broadcast: {last}")

    def call(self,method,**params):
        self.counter+=1
        data={"method":method,"params":params,"id":self.counter}
        if self.session:
            data["sessionId"]=self.session
        self.chromium.stdin.write(json.dumps(data).encode()+b"\0")
        end=time.monotonic()+5
        while True:
            while b"\0" in self.buffer:
                record,_,self.buffer=self.buffer.partition(b"\0")
                msg=json.loads(record)
                if msg.get("id")!=self.counter:
                    continue
                if "error" in msg:
                    raise ValueError(msg["error"])
                return msg["result"]
            remaining=end-time.monotonic()
            if remaining<=0 or not select.select([self.chromium.stdout],[],[],remaining)[0]:
                raise TimeoutError("CDP "+method)
            payload=os.read(self.chromium.stdout.fileno(),65536)
            if not payload:
                raise RuntimeError("Chromium closed CDP")
            self.buffer.extend(payload)
            if len(self.buffer)>32*1024*1024:
                raise ValueError("CDP message too long")

    def snapshot(self):
        return self.call("Runtime.evaluate",expression=SNAP,returnByValue=True)["result"].get("value",{})

    def close(self):
        stop(self.chromium)
        stop(self.xvfb)
