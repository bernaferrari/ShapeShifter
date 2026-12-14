"""Render from the repository root with uv. See README.md."""

import shutil
import math
import re
import subprocess
import sys
from pathlib import Path
from functools import lru_cache
import skia as s
import numpy as np
from score import soundtrack

work = Path("/tmp/pathfilm")
work.mkdir(exist_ok=True)
blue = 0xFF2563EB
ink = 0xFF11151D
white = 0xFFFFFFFF
ice = 0xFFEAF2FF
lime = 0xFFCEFF73
sample = s.SamplingOptions(s.FilterMode.kLinear)
logo = s.Image.open("docs/pathshift-icon.png")
sans = s.Typeface("Helvetica Neue", s.FontStyle.Bold())
regular = s.Typeface("Helvetica Neue", s.FontStyle.Normal())
mono = s.Typeface("Menlo", s.FontStyle.Normal())


def sat(x):
    return max(0, min(1, x))


def ease(x):
    x = sat(x)
    return x * x * x * (10 + x * (-15 + 6 * x))


def out(x):
    return 1 - (1 - sat(x)) ** 4


def mix(a, b, q):
    return a + (b - a) * q


def pen(color, a=1, w=0):
    p = s.Paint(Color=color, AntiAlias=True, Alphaf=sat(a))
    if w:
        p.setStyle(s.Paint.kStroke_Style)
        p.setStrokeWidth(w)
        p.setStrokeJoin(s.Paint.kRound_Join)
    return p


def box(x, y, w, h, col, a=1, r=0, stroke=0):
    c.drawRoundRect(s.Rect.MakeXYWH(x, y, w, h), r, r, pen(col, a, stroke))


def line(x, y, u, v, col, a=1, w=1):
    c.drawLine(x, y, u, v, pen(col, a, w))


def label(txt, x, y, size, col=ink, a=1, font=sans, align=0):
    f = s.Font(font, size)
    f.setSubpixel(True)
    f.setHinting(s.FontHinting.kNone)
    f.setLinearMetrics(True)
    gap = -size * 0.052 if font == sans else 0
    x -= align * (f.measureText(txt) + gap * (len(txt) - 1))
    for ch in txt:
        c.drawString(ch, x, y, f, pen(col, a))
        x += f.measureText(ch) + gap


def title(txt, x, y, size, col, q):
    c.save()
    c.clipRect(s.Rect.MakeXYWH(x - 30, y - size, 1200, size * 1.23))
    label(txt, x, y + size * 1.25 * (1 - out(q)), size, col)
    c.restore()


def picture(im, x, y, w, h, a=1):
    c.drawImageRect(im, s.Rect.MakeXYWH(x, y, w, h), sample, pen(white, a))


@lru_cache(6)
def shot(i):
    return s.Image.open(str(work / "shots" / f"{i}.png")).makeRasterImage()


# Paths are authored as corresponding pairs of M/L/C commands in the starter file.
src = Path("lib/store/defaultWorkspace.ts").read_text()
pairs = re.findall(r'from: "([^"]+)",\s*to: "([^"]+)"', src)


def numbers(st):
    return np.array([float(v) for v in st.split() if v[0].isdigit()])


parts = [(re.findall("[MLC]", a), numbers(a), numbers(b)) for a, b in pairs]


def glyph(kind, x, y, unit, q, col, a=1, nodes=0):
    c.save()
    c.translate(x, y)
    c.scale(unit, unit)
    c.translate(-12, -12)
    for ops, start, end in (parts[:2], parts[2:5], parts[5:])[kind]:
        coords = iter(start + (end - start) * q)
        path = s.Path()
        for op in ops:
            {"M": path.moveTo, "L": path.lineTo, "C": path.cubicTo}[op](
                *[next(coords) for _ in range(6 if op == "C" else 2)]
            )
        path.close()
        c.drawPath(path, pen(col, a))
        if nodes:
            b = path.getBounds()
            c.drawRect(b, pen(0xFF68ADFF, nodes, 2 / unit))
            for u in (b.left(), b.right()):
                for v in (b.top(), b.bottom()):
                    box(u - 7 / unit, v - 7 / unit, 14 / unit, 14 / unit, white, nodes)
                    box(
                        u - 7 / unit,
                        v - 7 / unit,
                        14 / unit,
                        14 / unit,
                        blue,
                        nodes,
                        0,
                        2 / unit,
                    )
    c.restore()


def editor(i, x, y, scale):
    picture(shot(i), x - 1068 * scale, y - 528 * scale, 2160 * scale, 1350 * scale)


def opening(t):
    c.clear(white)
    z = ease((t - 4.38) / 1.14)
    x = mix(1380, 949.2, z)
    y = mix(540, 475.2, z)
    u = mix(42, 26.2125, z)
    if t >= 4.38:
        editor(0, x, y, u / 29.125)
        box(0, 0, 1920, 1080, white, 1 - ease((t - 4.38) / 0.47))
    c.save()
    if z:
        box(
            x - 11.4 * u,
            y - 11.4 * u,
            22.8 * u,
            22.8 * u,
            white,
            1 - ease((t - 4.72) / 0.36),
        )
    a = 1 - ease((t - 4.72) / 0.36)
    for j in range(-12, 13):
        k = 0.13 if j % 4 == 0 else 0.056
        for v in [0, 1]:
            c.save()
            c.translate(x, y)
            c.rotate(v * 90)
            line(j * u, -12 * u, j * u, 12 * u, ink, k * a)
            c.restore()
    for i, j in [(-1, -1), (-1, 1), (1, -1), (1, 1)]:
        h = x + i * 12 * u
        v = y + j * 12 * u
        line(h - 10, v, h + 10, v, ink, 0.52 * a, 2)
        line(h, v - 10, h, v + 10, ink, 0.52 * a, 2)
    q = ease((t - 2.17) / 0.87) - ease((t - 3.6) / 0.82)
    fill = ease((t - 1.24) / 0.49)
    swap = ease((t - 3.48) / 0.72)
    if swap < 1:
        glyph(
            0,
            x,
            y - 780 * swap,
            u * (1 - swap),
            1 if swap else q,
            blue,
            fill * a * (1 - swap),
            (1 - ease((t - 1.78) / 0.33)) * fill,
        )
    if swap:
        glyph(2, x, y + 260 * (1 - swap), u * swap, 0, blue, a * swap)
    points = [(-4, -7), (7, 0), (-4, 7), (-4, -7)]
    for i in range(3):
        p = out((t - 0.04 - i * 0.42) / 0.54)
        h, v = points[i]
        next_x, next_y = points[i + 1]
        ax = x + h * u
        ay = y + v * u
        bx = x + mix(h, next_x, p) * u
        by = y + mix(v, next_y, p) * u
        if t >= i * 0.42 and fill < 1:
            line(ax, ay, bx, by, blue, 1 - fill, 6)
            for px, py in [(ax, ay), (bx, by)]:
                box(px - 12, py - 12, 24, 24, white, 1 - fill)
                box(px - 12, py - 12, 24, 24, blue, 1 - fill, 2, 5)
            if t < (i + 1) * 0.42 + 0.04:
                c.drawCircle(bx, by, 35, pen(blue, 0.13))
    c.restore()
    c.save()
    c.translate(-900 * ease((t - 4.18) / 0.62), 0)
    picture(logo, 109, 73, 86, 86)
    label("Pathshift", 209, 136, 57)
    for i, words in enumerate([("Draw", "vectors."), ("Make them", "move.")]):
        local = t - i * 2
        if local < 0 or local > 2.55:
            continue
        c.save()
        c.clipRect(s.Rect.MakeXYWH(0, 252, 880, 550))
        c.translate(0, -760 * ease((local - 1.73) / 0.39) if not i else 0)
        title(words[0], 110, 504, 191 if not i else 141, ink, local / 0.6)
        title(words[1], 110, 695, 191, blue, (local - 0.16) / 0.6)
        c.restore()
    label(f"{round(1000 * q):04d} ms", 116, 968, 31, ink, 1, mono)
    line(316, 957, 756, 957, ink, 0.2, 3)
    line(316, 957, 316 + 440 * q, 957, blue, 1, 5)
    c.save()
    c.translate(316 + 440 * q, 957)
    c.rotate(45)
    box(-10, -10, 20, 20, blue)
    c.restore()
    c.restore()


def workspace(t):
    # Magnify both sides of the same capture to keep the field and anchor in view.
    focus = ease((t - 5.56) / 0.82) - ease((t - 8.06) / 0.85)
    if t < 8.91:
        drag = ease((t - 6.52) / 0.83) - ease((t - 7.64) / 0.76)
        step = round(40 * drag)
        im = shot(f"panel{step}")
        scale = mix(0.9, 1.37, focus)
        x = mix(949.2, 551, focus)
        y = mix(475.2, 553, focus)
        picture(im, x - 1068 * scale, y - 528 * scale, 2160 * scale, 1350 * scale)
        zoom = mix(0.9, 2.04, focus)
        left = 1920 - 384 * zoom
        top = mix(0, -134, focus)
        c.save()
        c.clipRect(s.Rect.MakeXYWH(left, 0, 1920 - left, 1080))
        picture(im, 1920 - 2160 * zoom, top, 2160 * zoom, 1350 * zoom)
        c.restore()
        away = 1 - ease((t - 5.89) / 0.6) + ease((t - 8.4) / 0.43)
        if away < 1:
            c.save()
            c.translate(
                1920 - (60 - step) * 1.5 * zoom - 245 * away,
                top + 373.5 * zoom + 235 * away + 12,
            )
            c.scale(0.72 * (1 - away), 0.72 * (1 - away))
            pointer()
            c.restore()
        return
    i = round(120 * sat((t - 8.92) / 1.82))
    z = ease((t - 10.89) / 1.11)
    editor(i, 949.2 + 10.8 * z, 475.2 + 64.8 * z, 0.9 + 1.96 * z)


def montage(t):
    c.clear(blue)
    pull = ease((t - 10.39) / 1.22)
    d = mix(1458, 374, pull) - ease((t - 11.8) / 2) * 52
    c.save()
    c.translate(960, 540)
    c.rotate(-11 * pull + 16 * ease((t - 11.8) / 2))
    for j in range(-3, 4):
        for i in range(-4, 5):
            x = i * d
            y = j * d
            if abs(x) > 1380 or abs(y) > 940:
                continue
            h = (i - j + 2) % 3
            local = t - 10.04 - 0.072 * (i + 2 * j)
            q = (
                ease(local / 0.74)
                - ease((local - 1.48) / 0.73)
                + ease((local - 2.5) / 0.71)
            )
            if h == 2:
                q = 1 - q
            col = [white, lime, 0xFF9CCAFF][(i + j * 2) % 3]
            box(x - d / 2, y - d / 2, d, d, white, 0.14 * pull, 0, 1.3)
            glyph(
                h,
                x,
                y,
                d / 17.5 * (1 - 0.13 * pull + 0.1 * math.sin(q * math.pi)),
                q,
                col,
            )
    c.restore()


def export(t):
    c.clear(ice)
    switch = ease((t - 16.58) / 0.54)
    c.drawCircle(1215, 520, 1500 * switch, pen(lime))
    enter = out((t - 13.88) / 0.68)
    cx = 960
    cy = 636 + 570 * (1 - enter)
    scale = 0.92 + 0.055 * enter + 0.045 * switch + 0.028 * ease((t - 17.45) / 0.76)
    c.save()
    c.translate(cx, cy)
    c.scale(scale, scale)
    bounds = s.Rect.MakeXYWH(-540, -352, 1080, 704)
    shadow = pen(ink, 0.22)
    shadow.setMaskFilter(s.MaskFilter.MakeBlur(s.BlurStyle.kNormal_BlurStyle, 29))
    c.drawRoundRect(s.Rect.MakeXYWH(-530, -328, 1060, 700), 25, 25, shadow)
    c.clipRRect(s.RRect.MakeRectXY(bounds, 24, 24), True)
    picture(shot("lottie" if t < 16.78 else "export"), -1080, -675, 2160, 1350)
    c.restore()
    c.save()
    c.clipRect(s.Rect.MakeXYWH(0, 25, 1920, 212))
    for n, txt in enumerate(["Export to Lottie.", "Export to Android."]):
        label(
            txt,
            960,
            190 + 210 * (1 - enter) + 230 * (n - switch),
            149,
            ink,
            1,
            sans,
            0.5,
        )
    c.restore()
    hover = ease((t - 14.19) / 0.55)
    move = ease((t - 16.39) / 0.41)
    click = ease((t - 17.05) / 0.78)
    x = cx + (261 + 506 * (1 - hover) + 162 * click) * scale
    y = cy + (-120 + 550 * (1 - hover) - 70 * move + 498 * click) * scale
    pulse = sum(math.sin(math.pi * sat((t - start) / 0.26)) for start in [16.66, 17.79])
    c.save()
    c.translate(x, y)
    c.scale(0.8 - 0.18 * pulse, 0.8 - 0.18 * pulse)
    pointer()
    c.restore()


def pointer():
    cursor = (
        s.Path()
        .moveTo(0, 0)
        .lineTo(16, 65)
        .lineTo(30, 46)
        .lineTo(47, 73)
        .lineTo(59, 65)
        .lineTo(42, 39)
        .lineTo(66, 35)
        .close()
    )
    c.drawPath(cursor, pen(ink, 1, 7))
    c.drawPath(cursor, pen(white))


def outro(t):
    c.clear(white)
    p = out((t - 16.89) / 0.8)
    c.save()
    c.translate(960, 510 - 72 * out((t - 17.4) / 0.7))
    c.scale(0.86 + 0.14 * p, 0.86 + 0.14 * p)
    picture(logo, -647, -172, 343, 343, p)
    label("Pathshift", -274, 98, 259, ink, p)
    c.restore()
    q = out((t - 17.48) / 0.74)
    label(
        "Draw vectors. Make them move.",
        960,
        707 + 38 * (1 - q),
        66,
        ink,
        q,
        regular,
        0.5,
    )


def draw(t):
    c.save()
    if t < 5.52:
        opening(t)
    elif t < 12:
        workspace(t)
    elif t < 15.94:
        montage(t - 2)
    elif t < 21:
        export(t - 2)
    else:
        outro(t - 4)
    c.restore()
    for start, col in [(15.94, ice), (21, blue)]:
        if abs(t - start) < 0.44:
            c.save()
            c.translate(960, 540)
            c.rotate(-12)
            x = -1190 + 2380 * ease((t - start + 0.44) / 0.44)
            x2 = -1190 + 2380 * ease((t - start) / 0.44)
            box(x2, -950, x - x2, 1900, col)
            c.restore()


surface = s.Surface(1920, 1080)
c = surface.getCanvas()
if __name__ == "__main__":
    if sys.argv[1:] == ["poster"]:
        opening(1.74)
        box(0, 0, 862, 1080, white)
        picture(logo, 104, 71, 103, 103)
        label("Pathshift", 221, 146, 67)
        label("Draw", 108, 390, 177, ink)
        label("vectors.", 108, 569, 177, ink)
        label("Make them", 108, 748, 147, blue)
        # Match the visible gap above “Make them” despite the lowercase letter height.
        label("move.", 108, 916, 177, blue)
        surface.makeImageSnapshot().save("promo/Pathshift-cover.png", s.kPNG)
    elif len(sys.argv) > 1:
        for arg in sys.argv[1:]:
            draw(float(arg))
            surface.makeImageSnapshot().save(str(work / (arg + ".png")), s.kPNG)
    else:
        soundtrack(work / "score.wav")
        with subprocess.Popen(
            [
                "ffmpeg",
                "-loglevel",
                "error",
                "-y",
                "-f",
                "rawvideo",
                "-pix_fmt",
                "rgba",
                "-s",
                "1920x1080",
                "-r",
                "60",
                "-i",
                "-",
                "-i",
                str(work / "score.wav"),
                "-vf",
                "scale=out_color_matrix=bt709,format=yuv420p",
                "-colorspace",
                "bt709",
                "-color_trc",
                "bt709",
                "-color_primaries",
                "bt709",
                "-c:v",
                "libx264",
                "-preset",
                "fast",
                "-crf",
                "15",
                "-c:a",
                "aac",
                "-b:a",
                "256k",
                "-movflags",
                "+faststart",
                str(work / "render.mp4"),
            ],
            stdin=subprocess.PIPE,
        ) as proc:
            for frame in range(1440):
                draw(frame / 60)
                proc.stdin.write(
                    surface.makeImageSnapshot().toarray(
                        colorType=s.ColorType.kRGBA_8888_ColorType
                    )
                )
        if proc.returncode:
            sys.exit(proc.returncode)
        shutil.move(work / "render.mp4", "promo/Pathshift.mp4")
