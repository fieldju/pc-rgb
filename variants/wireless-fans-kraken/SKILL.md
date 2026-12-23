---
name: rgb-themes
description: Lighting themes on everett-desktop (Everett's PC) — 5 Lian Li UNI FAN CL V2 Wireless fans (lian-li-linux system daemon), NZXT Kraken 2024 Elite screen (liquidctl), Corsair RAM / MSI board / RTX 5080 FE (OpenRGB). Use when asked to change this PC's colors, effects, AIO screen picture, make/switch/save a theme, or when its lights or fans look wrong. Driven by fieldju over ssh; the kid has no UI for it.
---

# RGB themes on everett-desktop (set up 2026-12-19)

```
rgb-theme list | current | show NAME
rgb-theme apply NAME        # fans + Kraken screen + RAM/board/GPU
rgb-theme save NAME -d ".." # snapshot live fan lighting into a theme (keeps kraken/openrgb parts)
rgb-theme openrgb           # re-apply RAM/board/GPU (+ fan fade) only
rgb-theme boot              # openrgb + Kraken screen again (rgb-theme-boot.service does this at boot)
python3 scripts/lianli_ipc.py METHOD ['{json}']   # raw daemon call, writes auto-guarded
```
Run as `fieldju` (passwordless sudo is used for liquidctl and openrgb). Themes: `~fieldju/.config/rgb-themes/themes/`, media: `~fieldju/Pictures/<theme>/`. Layout is in `rgb-theme --help`.

## Hardware
| Thing | How | Notes |
|---|---|---|
| 5 fans, UNI FAN CL V2 Wireless | `lianli-daemon-system.service` (user `lianli`, socket `/run/lianli/lianli-daemon.sock`, config `/var/lib/lianli/config.json`) | 3 RF groups bound to this PC's SL V3 dongle: `wireless:46:80:aa:88:19:e1` (1 fan), `wireless:53:80:aa:88:19:e1` (2), `wireless:b8:9a:f4:e5:66:e1` (2). 24 LEDs a fan. Regions `Center` and `Outer` (the `regions` list is what shows; Static takes one color per fan). Which group sits where in the case is not known yet. |
| AIO NZXT Kraken 2024 Elite (1e71:3012) | `sudo liquidctl set lcd screen gif\|static FILE`, `brightness N`, `orientation N` | round 640x640 screen; **the AIO is mounted sideways (rotated 90 degrees counter-clockwise), so every picture must be rotated 90 degrees counter-clockwise in the file itself (`magick IN -coalesce -rotate -90 +repage OUT`; top of the picture ends up on the left of the file), with `orientation` left at 0** (an unrotated file shows with its top pointing right; confirmed by dad 2026-12-21; keep an `-upright` copy of the source next to it); it does NOT keep the GIF across a restart (seen 2026-12-20, back to the stock display), so the boot service uploads it again. It also loses it across sleep (S3), and the daemon re-sends its config on resume (fan fade lost): `rgb-theme-resume.service` (WantedBy=suspend.target, added 2026-12-21) runs `rgb-theme boot` 8 s after every resume. Pump/fan header are driven by the kernel `nzxt-kraken3` driver + BIOS, leave them. |
| Kraken light ring (around the screen) | OpenRGB `"NZXT Kraken 2024 ELITE Series RGB"`, theme key `openrgb.kraken_ring` | must be `-m static` (direct mode is ignored; static confirmed working by the user). liquidctl 1.16 has no color channel for this model |
| RAM Corsair Vengeance RGB DDR5 x2 | OpenRGB `-d 0`, `-d 1` | direct mode, lost at power-off, hence the boot service |
| Motherboard | OpenRGB `"MSI MYSTIC LIGHT"` | |
| GPU | OpenRGB `"NVIDIA GeForce RTX 5080 FE"` | |

## Rules and gotchas
- **Never `BindAllWireless`.** This dongle also hears dad's desktop over the air: 3 `UNI FAN SL-INF V3 Wireless LCD` groups and a `Strimer Plus Wireless`. They must stay unbound here. Bind/unbind only by MAC (`BindWirelessDevice {"mac": ...}`).
- **Bound fans take their speed from the daemon.** With no `fans`/`fan_curves` in the config they stop (seen 2026-12-19, fixed within minutes). Current: one curve `Case` on CPU temp (k10temp), 40 % floor, on all three groups. Themes never touch it; after any config surgery check `GetTelemetry` `fan_rpms`.
- Never turn on the daemon's OpenRGB server (`rgb.openrgb_server`).
- Nothing may pop up on the kid's screen. The Lian Li GUI menu entry is hidden for user `everett`.
- `lianli-linux` is an AUR package installed with `pacman -U` from dad's desktop build (no yay here), so the daily update does not update it. To update: copy the new `~/.cache/yay/lianli-linux/*.pkg.tar.zst` from fieldju-desktop and `pacman -U`.
- Review before calling a theme done: check `GetRgbCapabilities` for allowed modes/colors, look at a frame of any screen media before upload, apply, read `journalctl -u lianli-daemon-system` for warnings (the `invalid address ... rx=254` lines are dad's unbound devices, harmless), check fan RPMs, then ask how it looks on the real hardware and iterate.

## Themes
- `charizard`: fan centres breathe orange (255,70,0) (Breathing, speed 1; Mixing looked like fast spinning/flashing, user rejected it), red (255,0,0) outer rings, orange RAM/board/GPU/AIO ring, pixel-art Charizard sprite GIF on black on the Kraken (`~/Pictures/charizard/charizard-sprite.gif`, 640x640, 19 frames, picked by dad from Tenor 2026-12-21, white background swapped to black, sprite kept at native size for crisp pixels). The earlier 3D-looking Charmander GIF (`charmander-black.gif`, black-background version of `charmander.gif`; dad found it "eh") is still there. The earlier pixel-fire loop is still at `~/Pictures/charizard/flame.gif` if he wants it back: set `kraken.path` to it and re-apply.

## Pump (2026-12-19)
The Kraken pump sat near 35 % while the CPU hit 93 C during Steam shader compilation (coolant 40 C). Set a steeper liquid-temp profile, stored on the device: `sudo liquidctl set pump speed 25 60 32 70 36 85 40 100`. CPU fell to about 72 C under the same load. Not part of themes. Unknown whether `liquidctl initialize` earlier that day had changed the pump behaviour.

## Soft fan breathing (2026-12-19)
User rejected Mixing (fast spinning/flashing) and Breathing (pulses to black). All built-in CL modes are chases or fade to black, so a theme can carry `lianli.fade` = `{"center": [RGB_A, RGB_B], "outer": RGB, "dim": 0.35, "frames": 80, "interval_ms": 50}`: `rgb-theme` uploads it with `SetRgbFrames` and the fans loop it themselves (centre glides A to B and dims by `dim`, outer steady, or with `outer_dim` it pulses in opposite phase: brightest while the centre is dimmest, for depth; user asked for this). Per fan: LEDs 0-7 centre, 8-23 outer. The upload is lost whenever the daemon re-sends its config, so `rgb-theme apply` and the boot service (`rgb-theme boot`, ordered after the daemon) upload it again; after a manual daemon restart run `sudo systemctl start rgb-theme-boot`. The theme's `regions` hold the steady fallback look.
