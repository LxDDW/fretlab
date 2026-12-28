#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""FretLab 原创示例曲生成器（无版权风险，可复现）

生成：
  demo/audio.mp3          8 小节合成伴奏（含与谱面一致的旋律）
  demo/rows/row-0N.png    4 张逐行六线谱（每行 2 小节）
  demo/project.js         内置示例项目配置

运行： python tools/make_demo.py
依赖： Pillow、imageio-ffmpeg（仅用于 wav→mp3），其余均为标准库。
"""
import os, math, wave, array, json, subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEMO = os.path.join(ROOT, "demo")
ROWS = os.path.join(DEMO, "rows")
os.makedirs(ROWS, exist_ok=True)

BPM = 90
BPB = 4
BARS = 8
SPB = 60.0 / BPM
ROW_W, ROW_H = 1200, 200
BARS_PER_ROW = 2
TUNING = [40, 45, 50, 55, 59, 64]      # 6→1 弦
STRING_NAME = ["E", "A", "D", "G", "B", "e"]
NOTE = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]

# (弦序 0=6弦, 品位) —— A 小调五声第 1 把位，8 小节 × 4 拍
PHRASE = [
    (0,5),(0,8),(1,5),(1,7),   (2,5),(2,7),(3,5),(3,7),
    (4,5),(4,8),(5,5),(5,8),   (5,8),(5,5),(4,8),(4,5),
    (3,7),(3,5),(2,7),(2,5),   (1,7),(1,5),(0,8),(0,5),
    (2,7),(3,5),(3,7),(4,5),   (4,8),(3,7),(2,7),(0,5),
]
assert len(PHRASE) == BARS * BPB

def hz(midi): return 440.0 * (2.0 ** ((midi - 69) / 12.0))
def name(midi): return NOTE[midi % 12] + str(midi // 12 - 1)

# ---------- 1. 谱面行图 ----------
def draw_row(k, phrase):
    from PIL import Image, ImageDraw, ImageFont
    im = Image.new("RGB", (ROW_W, ROW_H), "white")
    d = ImageDraw.Draw(im)
    try:
        f_num = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 17)
        f_big = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 15)
        f_s = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 12)
    except OSError:
        f_num = f_big = f_s = ImageFont.load_default()
    y0, dy = 72, 15
    for i in range(6):                                   # 六条弦线
        d.line([(0, y0 + i*dy), (ROW_W, y0 + i*dy)], fill=(43,48,56), width=2)
    for b in range(BARS_PER_ROW + 1):                    # 小节线
        x = b * (ROW_W // BARS_PER_ROW)
        d.line([(x, y0-4), (x, y0+5*dy+4)], fill=(43,48,56), width=2)
    bw = ROW_W // BARS_PER_ROW
    d.text((10, 12), "A minor pentatonic - Box 1   |   q = %d  (FretLab original demo)" % BPM, font=f_big, fill=(60,70,85))
    for b in range(BARS_PER_ROW):
        d.text((b*bw + 10, 38), "bar %d" % (k*BARS_PER_ROW + b + 1), font=f_s, fill=(140,148,162))
    for idx in range(BARS_PER_ROW * BPB):
        s, f = phrase[k*BARS_PER_ROW*BPB + idx]
        bar, beat = divmod(idx, BPB)
        x = bar*bw + (beat + 0.5)/BPB*bw
        y = y0 + (5-s)*dy
        d.rectangle((x-12, y-10, x+12, y+10), fill="white")
        d.text((x, y), str(f), font=f_num, fill=(20,24,30), anchor="mm")
        d.line([(x, y0+5*dy+7), (x, y0+5*dy+12)], fill=(190,196,205), width=1)
    d.text((ROW_W-16, ROW_H-22), "P%d L1" % (k+1), font=f_s, fill=(170,177,190), anchor="ra")
    out = os.path.join(ROWS, "row-%02d.png" % (k+1))
    im.save(out, optimize=True)
    return out

for k in range(BARS // BARS_PER_ROW):
    print("row", draw_row(k, PHRASE))

# ---------- 2. 合成伴奏 ----------
SR = 44100
total = BARS * BPB * SPB + 0.8
buf = array.array("f", [0.0]) * int(total * SR)

def add(t0, dur, freq, gain, wave_fn):
    n = int(dur * SR); start = int(t0 * SR)
    for i in range(n):
        if start+i >= len(buf): break
        buf[start+i] += gain * wave_fn(i / SR, freq, dur)

def pluck(t, freq):
    def fn(x, f, d):
        env = math.exp(-4.2*x) * (1 - math.exp(-160*x))
        return env * (math.sin(2*math.pi*f*x) + 0.34*math.sin(4*math.pi*f*x) + 0.12*math.sin(6*math.pi*f*x))
    add(t, min(0.62, SPB*1.05), freq, 0.20, fn)

def bass(t, freq):
    def fn(x, f, d):
        env = math.exp(-1.8*x) * (1-math.exp(-80*x))
        return env * math.sin(2*math.pi*f*x)
    add(t, SPB*3.6, freq, 0.10, fn)

def kick(t):
    def fn(x, f, d):
        return math.exp(-26*x) * math.sin(2*math.pi*(90-45*x)*x)
    add(t, 0.16, 0, 0.10, fn)

def hat(t, g):
    def fn(x, f, d):
        return math.exp(-60*x) * (math.sin(x*91321.3)*0.5 + math.sin(x*53717.7)*0.5)
    add(t, 0.05, 0, g, fn)

for i, (s, f) in enumerate(PHRASE):
    t = i * SPB
    pluck(t, hz(TUNING[s] + f))
    if i % BPB == 0:
        bass(t, hz(45))                                  # A2 根音
        kick(t)
    if i % BPB == 2: kick(t)
    hat(t, 0.014)
    hat(t + SPB/2, 0.008)

# 轻微软限幅
for i in range(len(buf)):
    v = buf[i]
    buf[i] = max(-0.95, min(0.95, v))

wav = os.path.join(DEMO, "_demo.wav")
with wave.open(wav, "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    a = array.array("h", [int(v*32767) for v in buf])
    w.writeframes(a.tobytes())

mp3 = os.path.join(DEMO, "audio.mp3")
try:
    import imageio_ffmpeg
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    subprocess.run([ff, "-y", "-hide_banner", "-loglevel", "error", "-i", wav,
                    "-codec:a", "libmp3lame", "-b:a", "128k", mp3], check=True)
    os.remove(wav)
except Exception as e:
    print("mp3 转换失败，保留 wav：", e)
    os.replace(wav, os.path.join(DEMO, "audio.wav"))
    mp3 = "demo/audio.wav"
print("audio ->", mp3)

# ---------- 3. 项目配置 ----------
audio_rel = "demo/audio.mp3" if os.path.isfile(os.path.join(DEMO, "audio.mp3")) else "demo/audio.wav"
proj = {
    "id": "demo", "title": "A 小调五声 · 把位练习", "artist": "FretLab 原创示例",
    "bpm": BPM, "beatsPerBar": BPB, "offset": 0,
    "realBars": BARS, "spatialBars": BARS,
    "rowW": ROW_W, "rowH": ROW_H, "gap": 36, "pageW": ROW_W,
    "audio": audio_rel,
    "rows": [{"img": "demo/rows/row-%02d.png" % (k+1), "lines": [0, 600, 1200],
              "bars": BARS_PER_ROW, "page": k+1, "sys": 1, "y0": 0}
             for k in range(BARS // BARS_PER_ROW)],
    "pages": [], "segments": [{"bar": 0, "bpm": BPM}],
    "note": "原创示例曲：8 小节 A 小调五声音阶第 1 把位上下行，90 BPM 匀速，用来体验跟练/校准与扒谱闭环。"
}
js = "/* 由 tools/make_demo.py 生成 */\nwindow.FretLab = window.FretLab || {};\nwindow.FretLab.DEMO_PROJECT = " + json.dumps(proj, ensure_ascii=False, indent=2) + ";\n"
open(os.path.join(DEMO, "project.js"), "w", encoding="utf-8").write(js)
print("project.js written; bars=%d rows=%d duration=%.2fs" % (BARS, len(proj["rows"]), total-0.8))
