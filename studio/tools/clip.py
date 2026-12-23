#!/usr/bin/env python3
"""Make and check clips for the PC's screens.

  clip.py make SRC OUTDIR NAME --crop W:H:X:Y [--mode loop|xf|pp|still] [--ss S] [--t S] [--slow F]
      NAME starts with aio- (2288x1080), screen- (1920x480) or fan1-..fan8- (400x400).
      loop = as is, xf = end crossfades into start, pp = forward then backward, still = one PNG frame.
  clip.py sheet DIR OUT.png     contact sheet of every clip + motion, peak and loop-jump scores
      (motion: aim for 0-4; a peak far above the motion score is usually a scene cut or flash; loopjump: under ~5)
"""
import argparse, os, re, subprocess
SIZE = {"aio": (2288, 1080), "screen": (1920, 480)}


def ff(*a): subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-y", *map(str, a)], check=True)


def duration(f):
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f],
                                capture_output=True, text=True, check=True).stdout)


def make(src, outdir, name, crop, mode="loop", ss=0, t=None, slow=1.0):
    w, h = SIZE.get(name.split("-")[0], (400, 400))
    vf = f"crop={crop},scale={w}:{h}:flags=lanczos,setsar=1"
    if mode == "still":
        out = os.path.join(outdir, name + ".png")
        ff("-ss", ss, "-i", src, "-frames:v", 1, "-vf", vf, out)
        return out
    out = os.path.join(outdir, name + ".mp4")
    t = t or duration(src) - ss - .05
    pre, L = f"[0:v]setpts=(PTS-STARTPTS)*{slow},fps=24,{vf}", t * slow
    if mode == "loop": g = pre + "[v]"
    elif mode == "pp": g = pre + ",split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1[v]"
    else:
        f = min(.8, L / 4)
        g = (pre + f",split[p][q];[p]trim=start={f},setpts=PTS-STARTPTS,fps=24[a];[q]trim=end={f+.05},setpts=PTS-STARTPTS,"
             f"fps=24[b];[a][b]xfade=duration={f}:offset={L-2*f-.05:.3f}[v]")
    ff("-ss", ss, "-t", t, "-i", src, "-filter_complex", g, "-map", "[v]", "-an", "-c:v", "libx264", "-preset", "slow",
       "-crf", 13, "-pix_fmt", "yuv420p", "-movflags", "+faststart", out)
    return out


def sheet(d, out):
    from PIL import Image, ImageChops, ImageStat
    diff = lambda a, b: ImageStat.Stat(ImageChops.difference(a, b)).mean[0]
    page = Image.new("RGB", (1640, 1640 + 370))
    for p in sorted(os.listdir(d)):
        if not re.match(r"(aio|screen|fan\d)-.*\.(mp4|png)$", p): continue
        k = p.split("-")[0]
        w, h = {"aio": (1640, 774), "screen": (1640, 410)}.get(k, (400, 400))
        raw = subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-i", os.path.join(d, p), "-vf", f"fps=12,scale={w}:{h}", "-f", "rawvideo",
                              "-pix_fmt", "rgb24", "-"], capture_output=True).stdout
        q = w * h * 3
        fr = [Image.frombytes("RGB", (w, h), raw[i*q:(i+1)*q]) for i in range(len(raw) // q)]
        g = [x.convert("L").resize((200, max(1, 200*h//w))) for x in fr]
        m = [diff(a, b) for a, b in zip(g, g[1:])] or [0]
        print(f"{p:36} {len(fr)/12:5.1f}s motion {sum(m)/len(m):5.2f} peak {max(m):5.1f} loopjump {diff(g[-1], g[0]):5.1f}")
        im = fr[len(fr)//3]
        if k.startswith("fan"):
            i = int(k[3]) - 1; page.paste(im, (i % 4 * 410, i // 4 * 410))
        else: page.paste(im, (0, 1235 if k == "aio" else 820))
    page.save(out)


if __name__ == "__main__":
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    s = a.add_subparsers(dest="c", required=True)
    m = s.add_parser("make"); m.add_argument("src"); m.add_argument("outdir"); m.add_argument("name"); m.add_argument("--crop", required=True)
    m.add_argument("--mode", default="loop", choices=["loop", "xf", "pp", "still"]); m.add_argument("--ss", type=float, default=0)
    m.add_argument("--t", type=float); m.add_argument("--slow", type=float, default=1)
    x = s.add_parser("sheet"); x.add_argument("dir"); x.add_argument("out")
    o = a.parse_args()
    if o.c == "make": print(make(o.src, o.outdir, o.name, o.crop, o.mode, o.ss, o.t, o.slow))
    else: sheet(o.dir, o.out)
