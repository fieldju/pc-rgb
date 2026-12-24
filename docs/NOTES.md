# Field notes

Things that cost time. The skill's SKILL.md has the full list; these are the ones worth knowing first.

## Lian Li daemon (lianli-linux)
- Runs as a **user** service; socket `/run/user/$UID/lianli-daemon.sock`, newline-delimited JSON.
  Writes must be wrapped in `Guarded` with a guard built from `GetDaemonInfo` (`lianli_ipc.py` does it).
- Never turn on its OpenRGB SDK server (`rgb.openrgb_server`): while on, it ignores its own saved RGB.
- `SetLcdMedia` matches by an internal id, not `serial`, and appends duplicates. Change screens by
  editing the whole config: `GetConfig` -> modify -> `SetConfig`.
- After a reload, devices can be missing ("interface busy"): restart the daemon.
- Command temperature sensors need `temp_command` set; the `cmd` inside `temp_source` alone is ignored
  and the curve falls back to 100 %.

## Fan screens that freeze
- A fan LCD showing an old theme's picture is hung firmware, not a bad theme. Log line:
  `h264 stream error: writing Flex layer reset`. Reboots, daemon restarts and `usbreset` don't clear it.
- `lcd_reboot.py A|B|C` sends the vendor LCD reboot (0x17) through the chain's controller.
  `rgb-theme apply` now does this by itself for every chain whose media changed.
- Standard-blade and reverse-blade fans ship different LCD firmware lines. Don't cross-flash.
  Flashing needs L-Connect 3 on real Windows.

## OpenRGB
- Disable all Lian Li detectors so it leaves those devices to the daemon. OpenRGB rewrites its config
  after detection; recheck after updates.
- Always `--noautoconnect`. `openrgb` exits 0 even when a device is missing, so parse its output.
- RAM colors failing at login is the `/dev/i2c-*` uaccess ACL arriving late; `ram-rgb.service` waits.
- The ASUS Polymo logo panel is not software-controllable (BIOS only). The 5090 FE is white-only.

## Fan curves (same daemon, never part of a theme)
- CPU radiator fans and pump stay on the motherboard headers (`__mb_sync__`, BIOS curve).
- Bottom intake follows GPU temperature; rear exhaust follows `case-max-temp` (hotter of CPU and GPU).
  See `examples/lianli-fan-curves.json`.

## Two PCs in one house
- Wireless Lian Li dongles hear each other's devices; they show up as `wireless-unbound:*`.
  Never `BindAllWireless`; bind by MAC only.

## Clips for the screens
- Sizes: fans 400x400, AIO 2288x1080, wide screen 1920x480. H.264 mp4, crf 13, 24 fps.
- Calm motion reads best: mean frame difference 0-4, no cuts, no jump at the loop
  (`studio/tools/clip.py sheet` scores all three). Pale pastels look white on LEDs.

## Peer review of new themes
- One agent alone tends to make a generic theme. Two independent sub-agents review every draft: a senior
  lighting/motion designer and a devoted fan of the exact subject (a gamer for a game). They get the palette,
  the picture lineup and the contact sheet, may not change anything, and return numbered fixes.
- The fan wins on what is shown, the designer wins on how it is lit. One round of fixes.
- The brief is in the skill's SKILL.md ("Peer review"); RGB Studio's theme maker runs the same step inside its sandbox.
