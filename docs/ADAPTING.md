# Making this work on another PC

Everything here was written for one desktop, so device ids are hard-coded. The quickest route is to
install the skill, open Claude Code and say: *"Read ~/.claude/skills/rgb-themes/SKILL.md and adapt it
to this PC's hardware."* The steps it (or you) will go through:

1. **Install the open source parts** (Arch/CachyOS names): `lianli-linux` (AUR, from
   <https://github.com/sgtaziz/lian-li-linux>), `openrgb`, `ffmpeg`, `bubblewrap`, `python-pyusb`,
   optionally `yt-dlp`. Start the daemon: `systemctl --user enable --now lianli-daemon`.
2. **List what the daemon sees**: `python3 scripts/lianli_ipc.py ListDevices` and
   `GetRgbCapabilities`. Note each RGB `device_id`, each LCD `serial`, and the modes/scopes per device.
3. **List what OpenRGB sees**: `openrgb --noautoconnect -l`. Disable every Lian Li detector in
   `~/.config/OpenRGB/OpenRGB.json` so OpenRGB and the daemon never fight over the same USB device.
4. **Edit the constants** to your ids:
   - `skill/rgb-themes/scripts/rgb-theme`: `RAM_DEVICES`, `MOTHERBOARD`, `GPU`, `CHAIN_LCDS`
   - `skill/rgb-themes/scripts/lcd_reboot.py`: `CHAINS` (USB port paths of the fan controllers)
   - `studio/server.py`: `GROUPS`, `SCREENS`, `STRIMER`
   - `studio/static/case.js`: the case drawing, if your layout differs
   - `SKILL.md`: the hardware map table and the gotchas that are specific to this PC
5. **Find out which part is which**: set one region red, one green, one blue and look. On these fans
   the region names are misleading (Center = blades, Inner = border lines, Outer = edge glow).
6. **Make the first theme** by setting things up once (Lian Li GUI or the daemon), then
   `rgb-theme save first -d "..."`. From then on copy and edit theme files.
7. In RGB Studio run **Check fan positions** once, so pictures land on the fan you expect.

The themes in `themes/` are examples of the file format. Their media is not in this repo (large, and
mostly clips from shows and games), so applying them as-is leaves the screens unchanged.

`variants/wireless-fans-kraken/` is the same idea already adapted to a second PC with very different
parts (wireless fans on a system-wide daemon, an NZXT Kraken screen through liquidctl, a custom
frame-by-frame fan fade). Compare the two `rgb-theme` scripts to see what changes and what stays.
