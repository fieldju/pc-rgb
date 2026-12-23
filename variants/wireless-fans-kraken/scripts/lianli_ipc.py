#!/usr/bin/env python3
"""Tiny client for the lian-li-linux system daemon (lianli-daemon-system.service) (newline-delimited JSON over a Unix socket).

Library:  from lianli_ipc import call;  call("GetConfig")  /  call("SetConfig", {"config": cfg})
CLI:      lianli_ipc.py GetConfig
          lianli_ipc.py SetRgbConfig '{"...": ...}'

Write requests are wrapped in {"method":"Guarded","params":{"guard":...,"request":...}} automatically,
using the daemon's own version/protocol/instance id from GetDaemonInfo (the daemon refuses unguarded writes).
"""
import json
import os
import socket
import sys

SOCK = os.environ.get("LIANLI_SOCK", "/run/lianli/lianli-daemon.sock")

# Requests the daemon treats as read-only (no guard needed). Anything else gets guarded.
READ_ONLY = {
    "GetDaemonInfo", "GetConfig", "ListDevices", "GetRgbCapabilities", "GetTelemetry",
    "ListSensors", "GetZoneColors", "GetWirelessOperation", "GetStartupImageStatus",
}


def _send(req, timeout=10):
    s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    s.settimeout(timeout)
    s.connect(SOCK)
    s.sendall(json.dumps(req).encode() + b"\n")
    s.shutdown(socket.SHUT_WR)
    buf = b""
    while not buf.endswith(b"\n"):
        chunk = s.recv(1 << 20)
        if not chunk:
            break
        buf += chunk
    s.close()
    resp = json.loads(buf)
    if resp.get("status") != "ok":
        raise RuntimeError(f"{req.get('method')}: {resp.get('message', resp)}")
    return resp.get("data")


def call(method, params=None):
    req = {"method": method}
    if params is not None:
        req["params"] = params
    if method not in READ_ONLY:
        info = _send({"method": "GetDaemonInfo"})
        req = {"method": "Guarded", "params": {
            "guard": {"client_version": info["version"],
                      "protocol_version": info["protocol_version"],
                      "instance_id": info["instance_id"]},
            "request": req}}
    return _send(req)


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    params = json.loads(sys.argv[2]) if len(sys.argv) > 2 else None
    print(json.dumps(call(sys.argv[1], params), indent=2))
