#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""生成宣传素材的辅助图：12 色色板、12 张截图的拼版预览、1920 宽导出。"""
import json
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = r"D:\4e KCC\promo"
SHOTS = os.path.join(ROOT, "screenshots")
PAL = json.load(open(os.path.join(ROOT, "palette", "palette.json"), encoding="utf-8"))
ITEMS = PAL["items"]

FONT_DIR = r"C:\Windows\Fonts"
def font(*names, size=40):
    for name in names:
        p = os.path.join(FONT_DIR, name)
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()

# ---------- 1) 12 色色板（16:9，3840×2160） ----------
W, H = 3840, 2160
img = Image.new("RGB", (W, H), "#fafafc")
d = ImageDraw.Draw(img)

f_title = font("msyhbd.ttc", size=104)
f_sub = font("msyh.ttc", size=48)
f_num = font("msyhbd.ttc", size=44)
f_name = font("msyhbd.ttc", size=56)
f_hex = font("msyhbd.ttc", size=40)
f_tok = font("msyh.ttc", size=34)
f_foot = font("msyh.ttc", size=34)

d.text((170, 108), "4E NEXT · 全局取色种子 12 色", font=f_title, fill="#1b1b1f")
d.text((172, 246), "HCT 色轮 12 等分（起点 210°，步长 30°）· 色度 45 · 色调 50 · TonalSpot 明色方案", font=f_sub, fill="#49454f")

COLS, ROWS = 4, 3
CARD_W, CARD_H = 840, 430
GAP_X, GAP_Y = 55, 62
X0 = (W - (COLS * CARD_W + (COLS - 1) * GAP_X)) // 2
Y0 = 400

for i, it in enumerate(ITEMS):
    cx = X0 + (i % COLS) * (CARD_W + GAP_X)
    cy = Y0 + (i // COLS) * (CARD_H + GAP_Y)
    seed, primary = it["seed"], it["roles"]["primary"]
    d.rounded_rectangle([cx, cy, cx + CARD_W, cy + CARD_H], radius=30, fill="#ffffff", outline="#dcdce4", width=3)
    # 大色块：种子色
    d.rounded_rectangle([cx + 28, cy + 52, cx + 298, cy + 322], radius=22, fill=seed)
    # 窄条：该种子在界面里的主色
    d.rounded_rectangle([cx + 322, cy + 52, cx + 402, cy + 322], radius=14, fill=primary)
    # 文本
    d.text((cx + 432, cy + 66), f"{it['index']:02d}", font=f_num, fill="#8a8894")
    d.text((cx + 432, cy + 122), it["label"], font=f_name, fill="#1b1b1f")
    d.text((cx + 432, cy + 212), "种子", font=f_tok, fill="#5a5864")
    d.text((cx + 516, cy + 210), seed.upper(), font=f_hex, fill="#1b1b1f")
    d.text((cx + 432, cy + 272), "主色", font=f_tok, fill="#5a5864")
    d.text((cx + 516, cy + 270), primary.upper(), font=f_hex, fill="#49454f")

d.text((170, 2035), "每张截图对应一个种子色；左块为种子色本身，右条为该种子经 TonalSpot 明色方案生成的主色（界面中实际使用的强调色）。", font=f_foot, fill="#5a5864")
img.save(os.path.join(ROOT, "palette", "palette-12.png"), optimize=True)
print("palette sheet:", img.size)

# ---------- 2) 拼版预览（4×3，每格 16:9） ----------
TW, TH = 960, 540
GAP, PAD, HEAD = 24, 40, 110
cw, ch = 4 * TW + 5 * GAP, 3 * TH + 4 * GAP + HEAD + PAD
sheet = Image.new("RGB", (cw, ch), "#eeedf2")
ds = ImageDraw.Draw(sheet)
ds.text((PAD, 30), "4E NEXT · 12 页面 × 12 种子色（拼版预览）", font=font("msyhbd.ttc", size=44), fill="#1b1b1f")
for i, it in enumerate(ITEMS):
    fn = os.path.join(SHOTS, f"{it['index']:02d}-{it['en']}.png")
    shot = Image.open(fn).convert("RGB").resize((TW, TH), Image.LANCZOS)
    x = GAP + (i % 4) * (TW + GAP)
    y = HEAD + GAP + (i // 4) * (TH + GAP)
    sheet.paste(shot, (x, y))
    ds.rectangle([x, y, x + TW - 1, y + TH - 1], outline="#cfcfd6", width=2)
    dtag = ImageDraw.Draw(sheet)
    dtag.rounded_rectangle([x + 12, y + 12, x + 168, y + 54], radius=10, fill=it["seed"])
    dtag.text((x + 24, y + 19), f"{it['index']:02d} {it['label']}", font=font("msyhbd.ttc", size=24), fill="#ffffff")
sheet.save(os.path.join(ROOT, "contact-sheet.png"), optimize=True)
print("contact sheet:", sheet.size)

# ---------- 4) 无标签色条（方便直接拖进设计软件取色） ----------
strip = Image.new("RGB", (3840, 480), "#ffffff")
sdr = ImageDraw.Draw(strip)
bw = 3840 // 12
for i, it in enumerate(ITEMS):
    sdr.rectangle([i * bw, 0, (i + 1) * bw - 1, 479], fill=it["seed"])
strip.save(os.path.join(ROOT, "palette", "palette-strip.png"), optimize=True)
print("palette strip:", strip.size)

# ---------- 3) 1920×1080 导出 ----------
out1x = os.path.join(ROOT, "screenshots-1920")
os.makedirs(out1x, exist_ok=True)
for it in ITEMS:
    fn = os.path.join(SHOTS, f"{it['index']:02d}-{it['en']}.png")
    im = Image.open(fn).convert("RGB").resize((1920, 1080), Image.LANCZOS)
    im.save(os.path.join(out1x, f"{it['index']:02d}-{it['en']}.png"), optimize=True)
print("1920 exports:", len(ITEMS))

