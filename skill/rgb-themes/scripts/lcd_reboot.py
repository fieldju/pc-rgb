#!/usr/bin/env python3
"""Reboot the fan LCDs of one Flex chain via its wired receiver (vendor RebootLcd, 0x17).

  lcd_reboot.py A [B C]    A = radiator, B = exhaust, C = bottom (several share one daemon restart)

For screens that are on USB but hung (daemon log: "writing Flex layer reset").
Stops lianli-daemon (it owns the USB interface) and always starts it again.
"""
import subprocess
import sys
import time

import usb.core
import usb.util

CHAINS = {"A": "10-2.4.1.2.4", "B": "10-2.4.2.1.4", "C": "10-6.4"}


def systemctl(verb):
    subprocess.run(["systemctl", "--user", verb, "lianli-daemon"], check=True)


def reboot(port):
    bus, ports = port.split("-")
    path = tuple(int(p) for p in ports.split("."))
    dev = usb.core.find(idVendor=0x43A8, idProduct=0x0104,
                        custom_match=lambda d: d.bus == int(bus) and d.port_numbers == path)
    if dev is None:
        sys.exit(f"no Flex LCD receiver at {port}")
    usb.util.claim_interface(dev, 0)
    try:
        dev.write(0x01, bytes([0x17]) + bytes(63), 1000)
        ack = bytes(dev.read(0x81, 64, 2000))
    finally:
        usb.util.dispose_resources(dev)
    if ack[:1] not in (b"\x17", b"\x15"):
        sys.exit(f"unexpected reply: {ack.hex()}")
    print(f"LCD reboot acknowledged by {port}: {ack[:4].hex()}")


if __name__ == "__main__":
    chains = [a.upper() for a in sys.argv[1:]]
    if not chains or any(c not in CHAINS for c in chains):
        sys.exit(__doc__)
    failed = []
    systemctl("stop")
    try:
        for c in chains:
            try:
                reboot(CHAINS[c])
            except (SystemExit, Exception) as e:  # keep going: the other chains may still work
                failed.append(f"{c}: {e}")
        time.sleep(8)  # let the screens re-enumerate
    finally:
        systemctl("start")
    if failed:
        sys.exit("; ".join(failed))
