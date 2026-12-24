---
name: rgb-themes
description: Create, switch, tweak and save whole-PC lighting themes on this CachyOS desktop — Lian Li fans/AIO/screens (RGB + LCD GIFs via the lian-li-linux daemon), Strimer, and RAM/motherboard/GPU (OpenRGB). Use when the user asks to change colors, effects, LCD/fan-screen GIFs, make a new theme (e.g. "make a synthwave/Halloween/Christmas theme"), switch or save themes, or when lighting/LCDs look wrong.
---

# RGB themes

A **theme** = every light and screen in the PC: Lian Li RGB devices, the 10 LCD screens' media, and the OpenRGB colors for RAM, motherboard and GPU. Fan speeds/curves are never part of a theme.

Tools (in `scripts/`, `rgb-theme` is also on PATH via `~/.local/bin/rgb-theme`):

```
rgb-theme list | current | show NAME
rgb-theme save NAME -d "description"   # snapshot what's on the PC now
rgb-theme apply NAME                    # switch everything; backs up config to ~/.config/rgb-themes/last-config-before-apply.json
rgb-theme openrgb                       # re-apply RAM/mobo/GPU of the active theme
python3 scripts/lianli_ipc.py METHOD ['{json params}']   # raw daemon call; writes auto-wrapped in Guarded
```

Theme files: `~/.config/rgb-themes/themes/NAME.json`. Active name: `~/.config/rgb-themes/active`. At login `ram-rgb.service` (user) waits for `/dev/i2c-1` access, then runs `rgb-theme openrgb`; the Lian Li daemon restores its own saved config itself.

## Workflow for a new theme

1. Agree on a palette with the user (2–3 colors as RGB). Ask for vibe/references if it's vague; offer to preview.
2. Start from the closest existing theme: `rgb-theme show vaporwave`. Copy it to the new name.
3. Edit colors/effects/GIF paths (layout below). For each RGB device check allowed modes with `GetRgbCapabilities` (`supported_modes`, `supported_scopes`, `zones`); modes differ per device.
4. GIFs: put them in `~/Pictures/<theme>/`. Fit to the panel (sizes below); `ffmpeg` is installed (e.g. `ffmpeg -i in.gif -vf "scale=400:400:force_original_aspect_ratio=increase,crop=400:400" out.gif`). Look at a frame before using it. Prefer loops under ~10 MB.
5. **Peer review the draft** (section below) and make one round of fixes. Do this for every new theme and every big rework, before the user sees it.
6. `rgb-theme apply NAME`, ask the user how it looks on the real hardware, iterate. Once happy: `rgb-theme save NAME -d "..."` (captures exactly what is live, including tweaks made directly through the daemon).
7. To go back: `rgb-theme apply <previous>`.

Quick preview of a single change without editing a file: `GetConfig` → modify → `SetConfig {"config": cfg}`, then `rgb-theme save` if keeping it. Always edit the full config; never `SetLcdMedia` (see gotchas).

## Peer review (designer + fan)

The user's question for every theme: **do the colors and pictures really speak true to the game / show / emotion?** A draft made by one agent tends to come out generic ("red gamer PC"), so two independent reviewers look at it before it is called done (user asked for this 2026-12-14; it reshaped `horde` and `dandadan`).

1. Make a contact sheet of the 10 clips (`python3 ~/rgb-studio/tools/clip.py sheet DIR OUT.png`), and keep any sheets of alternative shots you made while picking.
2. Start two sub-agents **in the same message** so they run side by side and don't see each other's answer:
   - **Designer**: "a senior lighting and motion designer (color theory, stage lighting, physical RGB LED installations, small-display motion design)". Judges palette, contrast between the three fan regions, how the colors sit next to the pictures, crops, motion, loops, repeats.
   - **Fan**: a devoted, opinionated fan of this exact subject, written specifically (for Horde: "a Horde-for-life WoW player since vanilla who knows the lore deeply"). For a game use a gamer; for a show, a viewer who knows every season; for a child's theme, the child it is for. Judges whether it is authentic, on-lore, instantly recognisable, and what iconic thing is missing.
3. Give both the same brief; they know nothing else:
   - the owner's question above, and "be candid: if something is wrong, say so and give the replacement";
   - **review only**: no file edits, no `rgb-theme`, no daemon calls;
   - the hardware in plain words (8 fans in 3 groups, each with blades / border lines / edge glow and a 400x400 screen; pump screen 2288x1080 with a ring; wide screen 1920x480 with a ring; light cable; 2 memory sticks of 8 lights; board and GPU stay off);
   - LED facts: they emit light, so no black, brown or metal; dark colors are just dim; pale pastels look white; orange drifts to yellow when green is too high;
   - the draft palette as RGB per part, the effect per part, and which picture is on which screen;
   - absolute paths of the contact sheet(s) to look at with Read (they may sample pixel colors with ffmpeg / PIL, printing only);
   - the house rules (calm motion 0-4, no flashing, no cuts, sharp real sources, no text or watermarks) and which other themes exist, so this one stays distinct;
   - ask for: a verdict, then a numbered list of concrete changes (exact RGB values, which screen gets which shot instead), most important first.
4. Decide: apply what both agree on and anything that fixes a real mistake; where they disagree, the fan wins on what is shown and the designer wins on how it is lit. Re-cut clips and re-check the sheet yourself. One round only, unless a reviewer found something broken.
5. Tell the user in two or three lines what the reviewers changed.

## Theme file layout

```json
{
  "name": "vaporwave", "description": "...",
  "lianli": {
    "rgb_devices": [ /* full rgb.devices entries from the daemon config, matched by device_id */ ],
    "lcds": { "<serial>": {"type": "gif", "path": "...", "orientation": 90.0, "rgb": null, "fps": null, "framing": {"fit": "cover", "zoom": 1.0, "offset_x": 0.0, "offset_y": 0.0}} }
  },
  "openrgb": { "ram": ["FF0096", "...8 hex colors, one per LED, both sticks"], "motherboard": "off", "gpu": "000000" }
}
```

RGB device entry: `{"device_id", "mb_rgb_sync": false, "zones": [{"zone_index", "effect": {...}, "swap_lr", "swap_tb"}], "regions": [{"effect": {...,"scope": "Outer|Inner|Center|All"}, "flip": false}]}`.
Effect: `{"mode": "Static", "colors": [[r,g,b],...], "speed": 0-4, "brightness": 0-4, "direction": "Clockwise", "scope": "All", "disabled": false}`.
On the fan controllers the **`regions` list is what the fans show** (one entry per scope: Outer, Inner, Center); keep `zones` consistent with it.
Fans are UNI FAN SL-INF V3 LCD. Physical mapping (user-verified 2026-12-14 with a red/green/blue test): **Center = fan blades**, **Inner = the border lines (outer fan line + outer edge line)**, **Outer = the inner glow on the outer edge**. The names are counterintuitive, so describe parts to the user by these physical names. Static/Breathing accept one color per fan (`per_fan_colors`, max_colors = fan count), so each fan in a chain can differ.

## Hardware map

| Thing | device_id / serial | Notes |
|---|---|---|
| Fan chain A, 3 fans (CPU radiator) | RGB `hid:43a8:0104:10-2.4.1.2.4`; LCDs `hid:1cbe:a019:10-2.4.1.2.1..3` | LCD orientation 180 |
| Fan chain B, 2 fans (exhaust) | RGB `hid:43a8:0104:10-2.4.2.1.4`; LCDs `hid:1cbe:a019:10-2.4.2.1.1..2` | orientation 0 |
| Fan chain C, 3 fans (bottom, GPU intake) | RGB `hid:43a8:0104:10-6.4`; LCDs `hid:1cbe:a019:10-6.1..3` | orientation 90 (user asked for the 90° turn) |
| Fan LCDs | — | 400×400 |
| AIO HydroShift II OLED Curve | LCD `hid:1cbe:a068:10-2.4.1.3.2.2` (1080×2288, orientation 90); ring `hid:0416:8051:10-2.4.1.3.2.3` | ring: only 35 of its 45 LEDs physically exist |
| Universal Screen 8.8" | LCD `hid:1cbe:a088:10-2.4.2.2.2` (480×1920, orientation 90 → shows wide); ring `hid:0416:8050:10-2.4.2.2.3` (60 LEDs) | |
| Strimer Plus Wireless | `wireless:3c:d1:07:f5:17:e1` | via SL V3 dongle; the `wireless-unbound:*` fan entries are the same fans seen over RF — leave them unbound so fans stay wired |
| RAM KLEVV ×2 (ENE DRAM) | OpenRGB `-d 0`, `-d 1`, 8 LEDs each | |
| Motherboard Aura | OpenRGB `"ASUS ROG CROSSHAIR X870E DARK HERO"` | user wants it **off**. Polymo logo panel is NOT software-controllable (BIOS only) |
| GPU RTX 5090 FE | OpenRGB `"NVIDIA GeForce RTX 5090 FE"` | white-only; `000000` = off (user's choice) |

Current themes: `horde` — WoW: red (255,0,0) blades, ember (255,40,0) blades on bottom chain C, gold (255,110,0) Inner, dim red Outer (brightness 1); slow Twinkle; media in `~/Pictures/horde/` are mp4/png (LCD `type` can be `video` or `image`, better quality than gif). User wants sharp sources and calm motion on the LCDs. `dandadan` (v2) — blades follow each fan's screen: curse red (255,0,20) / psychic teal (0,240,180) / Evil Eye purple (140,0,255), opposing-color borders, dim edge; Strimer Tide; mp4 clips cut from the 4K openings in `~/Pictures/dandadan/source/`; old GIFs in `v1/`. User loves the AIO opening dance: keep it. Rebuilt 2026-12-14 from HD sources (palettes and lineups: `rgb-theme show NAME`): `cyberpunk`, `arcane`, `hollow-knight` (deliberately dimmest, white/blue blades, red borders), `vaporwave` (TRUE vaporwave: pink/aqua/lavender, busts, CRT, floating e), `synthwave` (the sunset/grid/neon look; user wants the two kept distinct), `hello-kitty` (for the user's daughter; must show real Hello Kitty/Sanrio characters, not lookalikes; no flashing). Old JSONs in `~/.config/rgb-themes/backup-v1/`, old media in each theme's `v1/`. Build scripts in `~/Pictures/theme-tools/` (`lib.py` make()/sheet(), `themes.py` build(); paths still point to a session scratchpad, so fix `SP`/`sys.path`/`CUT` before reuse). Clip targets: H.264 mp4 crf 13 at panel size, mean frame diff <= ~4, crossfade or ping-pong loops, png stills for flashy shots.

## Gotchas

- Never turn on the daemon's OpenRGB SDK server (`rgb.openrgb_server`): while on, the daemon ignores its own saved RGB config.
- `SetLcdMedia` matches by internal device id, not `serial`, and appends duplicates — edit `lcds` via full `SetConfig`.
- After a daemon reload, devices may be missing ("interface busy"): `systemctl --user restart lianli-daemon`.
- **Fan screens stuck on an old theme's image** (seen 2026-12-14 on chain B, the exhaust pair; survived a reboot): the theme is fine, the LCD firmware is hung. Daemon log shows `LCD[n] h264 stream error: writing Flex layer reset` plus `Read after brightness failed: ... timed out` (n = 0-based position in config `lcds`; 5 and 6 = chain B). A warm reboot, daemon restart and `usbreset` do NOT clear it. Fix: `python3 scripts/lcd_reboot.py B` (A = radiator, B = exhaust, C = bottom), which sends the vendor LCD reboot (0x17) through that chain's controller; it stops and restarts the daemon itself. User confirmed it worked. The daemon (1.3.5) only does this itself when screens vanish from USB, not when they are present but hung. `LCD buffer did not drain` is a different message, also seen on other screens during theme switches. `rgb-theme apply` reports success even when a screen is hung, so check the log after applying.
- **Theme switches can hang fan screens** (mostly chain B; chain A once, 2026-12-14, with no distinguishing log line): after every `rgb-theme apply`, wait ~12 s, then run `python3 scripts/lcd_reboot.py` for A, B and C, ~14 s apart, then check the log.
- **Two fan models** (user, 2026-12-14): chain B = 2 standard-blade fans (exhaust); chains A + C = 6 reverse-blade fans (intake). Their LCDs report different firmware lines: B `lianli_fan_lcd_0001_2026073001` (USB product "SL INF FLEX LCD Screen 2026073001"), A + C "INF-FLEX-1.4", `lianli_fan_lcd_0002_0034`. The blade type probably explains the split (not confirmed by Lian Li). Only the B screens have been seen hanging.
- **LCD firmware updates**: no Linux flasher in lianli-linux 1.3.5; needs L-Connect 3 on real Windows (avoid a VM). Let its online updater pick files. Lian Li's public file `lianli_fan_lcd_0002_2026071601` is the `0002` line: never flash it onto chain B (`0001`). Receivers report 15; published is v18. Checked 2026-12-14: https://lian-li.com/l-connect3/l3_update_manually/
- OpenRGB: all Lian Li detectors are disabled in `~/.config/OpenRGB/OpenRGB.json` (OpenRGB rewrites that file after detection runs — recheck if Lian Li devices show up in OpenRGB). Always use `--noautoconnect`. `openrgb` exits 0 even when a device is missing; `rgb-theme openrgb` checks the output.
- RAM colors failing at login = `/dev/i2c-*` uaccess race; the service waits and retries. Check `journalctl --user -u ram-rgb -b`.
- Under the EAC kernel (default boot), kernel lockdown is on; OpenRGB I2C and the Lian Li HID devices still work (verified 2026-12-14).
- Fan curves live in the same daemon config (`fans`, `fan_curves`); `rgb-theme apply` leaves them alone — keep it that way.

## RGB Studio app (redesigned 2026-12-14)

- `~/rgb-studio` (git repo; FastAPI + plain JS; user unit `rgb-studio`, http://127.0.0.1:7777, this PC only). It imports `scripts/rgb-theme`, so switching, the shared lock (`~/.config/rgb-themes/.lock`) and screen restarts behave the same in the app and the CLI.
- `rgb-theme apply` now restarts the fan screens whose media changed (one daemon restart for all chains, about 25 s in total; `--no-reset` skips it). No need to run `lcd_reboot.py` by hand after a switch. `lcd_reboot.py` accepts several chains.
- `~/.config/rgb-themes/fan-map.json`: which LCD (`lcd`) and which color index (`led`) sits at each place. Radiator LCD order is REVERSED: user saw fan3's picture at the top, so .1 = bottom, .3 = top. Its color order is assumed to match; rear and bottom are unverified until `verified_at` is set by the app's "Check fan positions".
- Themes may have `title` and `tagline` (shown in the app). Clip tool: `~/rgb-studio/tools/clip.py` (make + contact sheet with motion scores).
- Fan drawing in `static/case.js` was measured from product photos of the UNI FAN SL-INF LCD FLEX 120.
- The app's "Make a new one" runs `claude -p` in a bubblewrap sandbox that can only write to `~/rgb-studio/staging/<name>`. It may start sub-agents and runs the peer review above before it finishes (added 2026-12-24).

## Everett's PC (set up 2026-12-19)

`ssh everett` has its own copy of this skill at `~/.claude/skills/rgb-themes` (different hardware: 5 UNI FAN CL V2 Wireless fans on a system-mode daemon, NZXT Kraken 2024 Elite screen via liquidctl, Corsair RAM / MSI board / 5080 FE via OpenRGB). Read `everett:~/.claude/skills/rgb-themes/SKILL.md` first, then drive it from here: `ssh everett rgb-theme list|apply NAME`. No UI for him yet (user's choice).
The two PCs hear each other's wireless Lian Li devices: this desktop lists Everett's three `UNI FAN CL V2 Wireless` groups as `wireless-unbound:*` (46:80:aa:88:19:e1, 53:80:aa:88:19:e1, b8:9a:f4:e5:66:e1). Never bind them here, and never use `BindAllWireless` on either PC.
