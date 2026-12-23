#!/bin/sh
# Installs the rgb-themes skill, the rgb-theme command, RGB Studio and the two user services
# for the current user. Safe to run again. It does NOT install lianli-linux, OpenRGB, ffmpeg,
# bubblewrap or python-pyusb (see README), and it does not copy themes: their device ids are
# from another PC. Read docs/ADAPTING.md before the first `rgb-theme apply`.
set -eu
here=$(cd "$(dirname "$0")" && pwd)

mkdir -p ~/.claude/skills ~/.local/bin ~/.config/rgb-themes/themes ~/.config/systemd/user
cp -r "$here/skill/rgb-themes" ~/.claude/skills/
chmod +x ~/.claude/skills/rgb-themes/scripts/*
ln -sf ~/.claude/skills/rgb-themes/scripts/rgb-theme ~/.local/bin/rgb-theme
install -m 755 "$here/bin/case-max-temp" ~/.local/bin/case-max-temp

mkdir -p ~/rgb-studio
cp -r "$here/studio/." ~/rgb-studio/
[ -d ~/rgb-studio/.venv ] || python3 -m venv ~/rgb-studio/.venv
~/rgb-studio/.venv/bin/pip install -q -r ~/rgb-studio/requirements.txt
# The theme maker downloads source video with yt-dlp; RGB Studio expects it at tools/yt-dlp.
[ -e ~/rgb-studio/tools/yt-dlp ] || { command -v yt-dlp >/dev/null && ln -s "$(command -v yt-dlp)" ~/rgb-studio/tools/yt-dlp; } || true

cp "$here/systemd/ram-rgb.service" "$here/systemd/rgb-studio.service" ~/.config/systemd/user/
systemctl --user daemon-reload
echo "Installed. Next: edit the hardware ids (docs/ADAPTING.md), then:"
echo "  systemctl --user enable --now lianli-daemon ram-rgb rgb-studio"
