# pc-rgb

How one Linux desktop (CachyOS) runs all of its lights and its ten little screens as named **themes**,
and lets Claude build new ones.

| Part | What it is | Ours or open source |
|---|---|---|
| [`lianli-linux`](https://github.com/sgtaziz/lian-li-linux) | Daemon for Lian Li fans, AIO, screens, Strimer; also fan curves | open source |
| [OpenRGB](https://openrgb.org) | RAM, motherboard and GPU lights | open source |
| ffmpeg, yt-dlp, bubblewrap, pyusb, FastAPI | clip cutting, source download, sandbox, USB, web server | open source |
| `skill/rgb-themes/` | Claude Code skill: hardware map, theme workflow, gotchas | ours |
| `skill/rgb-themes/scripts/rgb-theme` | CLI: `list`, `show`, `save`, `apply`, `openrgb` | ours |
| `skill/rgb-themes/scripts/lianli_ipc.py` | small client for the daemon's socket | ours |
| `skill/rgb-themes/scripts/lcd_reboot.py` | un-freezes hung fan screens over USB | ours |
| `studio/` | RGB Studio: local web app (127.0.0.1:7777) to browse, edit, try and generate themes | ours |
| peer review | every new theme is critiqued by two sub-agents, a lighting designer and a fan of the subject, before it is finished (see the skill's "Peer review" section) | ours |
| `systemd/` | `ram-rgb.service` (RAM colors at login), `rgb-studio.service` | ours |
| `bin/case-max-temp` | sensor script for the exhaust fan curve | ours |
| `themes/` | the 11 theme files (no media) | ours |
| `variants/wireless-fans-kraken/` | the same skill adapted to a second, very different PC | ours |

## Install

```sh
git clone git@github.com:fieldju/pc-rgb.git && cd pc-rgb
./install.sh
```

Then read [`docs/ADAPTING.md`](docs/ADAPTING.md): the device ids are from our PC and must be changed
to yours. [`docs/NOTES.md`](docs/NOTES.md) has the gotchas.

## Daily use

```sh
rgb-theme list
rgb-theme apply synthwave
rgb-theme save my-look -d "what it is"
```

Or open <http://127.0.0.1:7777>, or ask Claude Code: "make a Halloween theme".
