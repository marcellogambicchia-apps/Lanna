#!/usr/bin/env python3
"""Server temporaneo del laboratorio. Scambia solo offerte/risposte WebRTC."""
import argparse, base64, json, os, re, subprocess, tempfile, threading, time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

rooms = {}
lock = threading.Lock()
token = re.compile(r"[a-f0-9]{24}").fullmatch
MAX = 60000
TTL = 3600

class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass
    def reply(self, status, payload):
        data = json.dumps(payload, separators=(",", ":")).encode()
        self.send_response(status)
        self.send_header("Content-Type","application/json")
        self.send_header("Cache-Control","no-store")
        self.send_header("Content-Length",str(len(data)))
        self.end_headers()
        self.wfile.write(data)
    def do_GET(self):
        if self.path == "/__lanna_wifi/status":
            return self.reply(200, {"lab": True, "qr": True})
        if self.path.startswith("/manutenzione/"):
            return self.send_error(404)
        return super().do_GET()
    def do_POST(self):
        if self.path != "/__lanna_wifi/room":
            return self.reply(404, {"error":"endpoint"})
        host = self.headers.get("Host", "")
        if self.headers.get("Origin") != "http://" + host or host != self.server.allowed_host:
            return self.reply(403, {"error":"origin"})
        try:
            n = int(self.headers.get("Content-Length", "0"))
            if not 0 < n <= MAX:
                return self.reply(413, {"error":"size"})
            d = json.loads(self.rfile.read(n))
            if not isinstance(d,dict):
                raise ValueError()
            op, code, role, key, instance = (d.get(k) for k in ("op","code","role","key","instance"))
            if not all(isinstance(s,str) and token(s) for s in (code,key,instance)) or role not in ("a","b"):
                raise ValueError()
            if op not in ("create","join","poll","offer","answer","leave"):
                raise ValueError()
        except (ValueError,TypeError):
            return self.reply(400, {"error":"format"})
        with lock:
            status, body = update(op,code,role,key,instance,d)
        if op == "create" and status == 200:
            try:
                link = f"http://{self.server.allowed_host}/#lanna-wifi-qr={code}"
                png = subprocess.check_output([self.server.qr_executable, link], timeout=3)
                body["qr"] = base64.b64encode(png).decode("ascii")
            except (subprocess.SubprocessError,OSError):
                pass
        return self.reply(status, body)

def update(op, code, role, key, instance, d):
    now = time.monotonic()
    for c in list(rooms):
        if rooms[c]["touch"] + TTL < now:
            del rooms[c]
    r = rooms.get(code)
    if op == "create":
        if r or role != "a" or len(rooms) >= 20:
            return 409, {"error":"room"}
        r = rooms[code] = {"a":key,"b":"","ia":"","ib":"","touch":now,"expires":now+300,"ta":0,"tb":0,"offer":None,"answer":None,"rev":0}
    if not r:
        return 404, {"error":"room"}
    if op == "join" and not r["b"] and role == "b":
        if r["expires"] < now:
            return 410, {"error":"expired"}
        r["b"] = key
    if r[role] != key or not key:
        return 403, {"error":"peer"}
    r["touch"] = now
    if op == "leave":
        if role == "a":
            del rooms[code]
        else:
            r.update(b="", ib="", tb=0, offer=None, answer=None, expires=0)
        return 200, {}
    inst_field, seen_field = "i"+role, "t"+role
    if r[inst_field] != instance:
        r.update(offer=None, answer=None)
        r[inst_field] = instance
    r[seen_field] = now
    if op in ("offer","answer"):
        sdp = d.get("sdp")
        if not isinstance(sdp,str) or not sdp.startswith("v=0"):
            return 400, {"error":"sdp"}
        if op == "offer" and role == "a" and d.get("remote") == r["ib"] and r["ib"]:
            r.update(offer=sdp, answer=None, rev=r["rev"]+1)
        elif op == "answer" and role == "b" and d.get("rev") == r["rev"] and r["offer"]:
            r["answer"] = sdp
        else:
            return 409, {"error":"stale"}
    peer = "b" if role == "a" else "a"
    return 200, {"remote":r["i"+peer] if now-r["t"+peer] < 12 else "",
                 "offer":r["offer"],"answer":r["answer"],"rev":r["rev"]}

if __name__ == "__main__":
    p=argparse.ArgumentParser(description="Avvia Lanna Web in modalità prova Wi-Fi, solo movimenti fittizi.")
    p.add_argument("--ip",default="127.0.0.1",help="Per usare due telefoni: IP Wi-Fi del Mac, solo su una rete fidata")
    p.add_argument("--port",default=19057,type=int)
    p.add_argument("--minutes",default=45,type=int,choices=range(5,121),metavar="5–120")
    o=p.parse_args()
    import ipaddress
    ip=ipaddress.IPv4Address(o.ip)
    if not (ip.is_loopback or any(ip in ipaddress.ip_network(n) for n in ("10.0.0.0/8","172.16.0.0/12","192.168.0.0/16"))):
        p.error("Usa soltanto l'indirizzo locale IPv4 del Mac.")
    os.chdir(Path(__file__).resolve().parents[1])
    with tempfile.TemporaryDirectory(prefix="lanna-qr-") as tmp, ThreadingHTTPServer((str(ip),o.port),Handler) as server:
        qr_source = Path(__file__).with_name("qr-lanna.swift")
        server.qr_executable = os.path.join(tmp,"qr-lanna")
        subprocess.run(["/usr/bin/swiftc",str(qr_source),"-o",server.qr_executable],check=True)
        server.allowed_host=f"{ip}:{o.port}"
        print(f"Lanna: http://{server.allowed_host}/ — solo dati fittizi",flush=True)
        stop=threading.Timer(o.minutes*60,server.shutdown)
        stop.daemon=True
        stop.start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            stop.cancel()
