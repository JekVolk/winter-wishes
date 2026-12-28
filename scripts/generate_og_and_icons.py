#!/usr/bin/env python3
"""Generate crisp OG social preview banner (1200x630), favicons, Apple Touch icon,
and PWA icons directly from Winter Wishes' real transparent sprites.
"""

from __future__ import annotations

import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
ASSETS = PUBLIC / "assets"
FONTS = Path(r"C:\Windows\Fonts")


def load_font(candidates: list[str], size: int) -> ImageFont.FreeTypeFont:
    for name in candidates:
        p = FONTS / name
        if p.exists():
            return ImageFont.truetype(str(p), size=size)
    return ImageFont.load_default()  # type: ignore[return-value]


def make_gradient(w: int, h: int, stops: list[tuple[float, tuple[int, int, int]]]) -> Image.Image:
    img = Image.new("RGBA", (w, h))
    px = img.load()
    for y in range(h):
        t = y / max(1, h - 1)
        for i in range(len(stops) - 1):
            t0, c0 = stops[i]
            t1, c1 = stops[i + 1]
            if t0 <= t <= t1:
                u = (t - t0) / max(1e-6, t1 - t0)
                r = int(c0[0] + (c1[0] - c0[0]) * u)
                g = int(c0[1] + (c1[1] - c0[1]) * u)
                b = int(c0[2] + (c1[2] - c0[2]) * u)
                for x in range(w):
                    px[x, y] = (r, g, b, 255)
                break
    return img


def add_radial_glow(base: Image.Image, cx: int, cy: int, radius: int, color: tuple[int, int, int], max_alpha: int) -> None:
    overlay = Image.new("RGBA", base.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    steps = 18
    for i in range(steps, 0, -1):
        r = int(radius * (i / steps))
        a = int(max_alpha * ((1 - (i - 1) / steps) ** 1.7))
        d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(color[0], color[1], color[2], a))
    overlay = overlay.filter(ImageFilter.GaussianBlur(radius=max(4, radius // 9)))
    base.alpha_composite(overlay)


def paste_sprite_with_shadow(
    canvas: Image.Image,
    sprite_path: Path,
    cx: int,
    bottom_y: int,
    target_h: int,
    shadow_alpha: int = 80,
) -> None:
    sp = Image.open(sprite_path).convert("RGBA")
    bbox = sp.getbbox()
    if bbox:
        sp = sp.crop(bbox)
    scale = target_h / max(1, sp.height)
    nw = max(1, int(sp.width * scale))
    nh = max(1, int(sp.height * scale))
    sp = sp.resize((nw, nh), Image.Resampling.LANCZOS)

    # Soft grounded contact shadow
    sh = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    rx = int(nw * 0.42)
    ry = max(8, int(nh * 0.085))
    sd.ellipse((cx - rx, bottom_y - ry, cx + rx, bottom_y + ry), fill=(22, 46, 70, shadow_alpha))
    sh = sh.filter(ImageFilter.GaussianBlur(radius=8))
    canvas.alpha_composite(sh)

    canvas.alpha_composite(sp, (cx - nw // 2, bottom_y - nh))


def generate_og_preview() -> None:
    W, H = 1200, 630
    bg = make_gradient(
        W,
        H,
        [
            (0.0, (164, 200, 230)),
            (0.50, (214, 232, 246)),
            (0.76, (242, 232, 214)),
            (1.0, (248, 236, 216)),
        ],
    )

    # Warm golden sun glow behind the birthday tree + cool northern highlight on top-left
    add_radial_glow(bg, 945, 360, 340, (255, 210, 128), 110)
    add_radial_glow(bg, 220, 90, 300, (175, 220, 252), 95)

    # Soft rolling snow hill silhouettes along the bottom
    hills = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    hd = ImageDraw.Draw(hills)
    hd.ellipse((-180, 465, 920, 820), fill=(205, 224, 239, 210))
    hd.ellipse((520, 445, 1420, 820), fill=(224, 236, 246, 235))
    hd.ellipse((-100, 520, 1340, 880), fill=(238, 245, 251, 255))
    bg.alpha_composite(hills)

    # Gentle snowflakes & subtle golden bokeh specks (white-zero RGB prevents dark blur halos!)
    rng = random.Random(2026)
    snow = Image.new("RGBA", (W, H), (255, 255, 255, 0))
    sd = ImageDraw.Draw(snow)
    for _ in range(88):
        x = rng.randint(0, W)
        y = rng.randint(0, H - 80)
        r = rng.choice([1, 2, 2, 3, 4])
        a = rng.randint(105, 225)
        sd.ellipse((x - r, y - r, x + r, y + r), fill=(255, 255, 255, a))
    bokeh = Image.new("RGBA", (W, H), (255, 228, 152, 0))
    bd = ImageDraw.Draw(bokeh)
    for _ in range(18):
        x = rng.randint(680, W - 20)
        y = rng.randint(60, 470)
        r = rng.randint(3, 8)
        bd.ellipse((x - r, y - r, x + r, y + r), fill=(255, 228, 152, rng.randint(60, 125)))
    bg.alpha_composite(snow.filter(ImageFilter.GaussianBlur(radius=0.8)))
    bg.alpha_composite(bokeh.filter(ImageFilter.GaussianBlur(radius=1.2)))

    # Real game artwork on the right side (clean breathing room around Maksym's snowboard!)
    paste_sprite_with_shadow(bg, ASSETS / "props" / "birthday_tree.png", 965, 558, 438, shadow_alpha=72)
    paste_sprite_with_shadow(bg, ASSETS / "characters" / "hero_maksym.png", 778, 566, 232, shadow_alpha=88)
    paste_sprite_with_shadow(bg, ASSETS / "items" / "gift.png", 882, 582, 82, shadow_alpha=82)
    paste_sprite_with_shadow(bg, ASSETS / "items" / "gift.png", 1090, 584, 78, shadow_alpha=78)
    paste_sprite_with_shadow(bg, ASSETS / "items" / "star.png", 1082, 225, 58, shadow_alpha=0)
    paste_sprite_with_shadow(bg, ASSETS / "items" / "golden_keyboard.png", 1020, 594, 54, shadow_alpha=60)

    # Crisp editorial typography on the left
    d = ImageDraw.Draw(bg)
    f_title = load_font(["georgiab.ttf", "cambriab.ttf", "timesbd.ttf"], 88)
    f_sub = load_font(["georgiab.ttf", "cambriab.ttf", "calibrib.ttf"], 33)
    f_desc = load_font(["segoeui.ttf", "calibri.ttf", "arial.ttf"], 25)
    f_pill = load_font(["segoeuib.ttf", "calibrib.ttf", "arialbd.ttf"], 21)

    # Subtle accent rule above title
    d.rounded_rectangle((78, 124, 158, 131), radius=4, fill=(212, 130, 42, 255))

    d.text((74, 146), "Winter Wishes", font=f_title, fill=(22, 46, 69, 255))
    d.text((78, 256), "Святкова пригода для Максима", font=f_sub, fill=(15, 76, 129, 255))
    d.text(
        (78, 322),
        "Зимовий ліс на сноуборді, квести, бос Сесія\nта 220 озвучених побажань на День народження.",
        font=f_desc,
        fill=(44, 76, 107, 255),
        spacing=10,
    )

    # Feature pills (subtle pearl-white hairline badges, zero heavy outlines!)
    pills = ["220 побажань", "349 реплік", "5 зимових зон"]
    px = 78
    py = 442
    for label in pills:
        bbox = d.textbbox((0, 0), label, font=f_pill)
        tw = bbox[2] - bbox[0]
        pw = tw + 32
        ph = 42
        d.rounded_rectangle(
            (px, py, px + pw, py + ph),
            radius=21,
            fill=(247, 251, 254, 240),
            outline=(168, 192, 214, 255),
            width=1,
        )
        d.text((px + 16, py + 9), label, font=f_pill, fill=(22, 46, 69, 255))
        px += pw + 12

    # Crisp subtle frame border (light frosted hairline)
    d.rectangle((0, 0, W - 1, H - 1), outline=(182, 206, 226, 255), width=2)

    out = PUBLIC / "og-preview.png"
    bg.convert("RGB").save(out, format="PNG", optimize=True)
    print(f"Saved {out} ({out.stat().st_size // 1024} KB)")


def generate_icon_square(size: int, rounded: bool = True) -> Image.Image:
    base = make_gradient(
        size,
        size,
        [
            (0.0, (176, 210, 236)),
            (0.6, (218, 236, 248)),
            (1.0, (246, 233, 210)),
        ],
    )
    add_radial_glow(base, size // 2, int(size * 0.56), int(size * 0.45), (255, 214, 136), 120)

    # Subtle soft snow dot accents (no dark blur halos!)
    if size >= 128:
        sp_layer = Image.new("RGBA", (size, size), (255, 255, 255, 0))
        sd_sp = ImageDraw.Draw(sp_layer)
        for fx, fy, fr in [(0.19, 0.22, 0.022), (0.81, 0.2, 0.02), (0.78, 0.34, 0.013), (0.22, 0.37, 0.014)]:
            r = max(2, int(size * fr))
            cx, cy = int(size * fx), int(size * fy)
            sd_sp.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(255, 255, 255, 195))
        base.alpha_composite(sp_layer.filter(ImageFilter.GaussianBlur(radius=max(1, size // 180))))

    # Center real game gift box sprite!
    gift = Image.open(ASSETS / "items" / "gift.png").convert("RGBA")
    bbox = gift.getbbox()
    if bbox:
        gift = gift.crop(bbox)
    target = int(size * 0.68)
    scale = target / max(gift.width, gift.height)
    nw, nh = max(1, int(gift.width * scale)), max(1, int(gift.height * scale))
    gift = gift.resize((nw, nh), Image.Resampling.LANCZOS)

    # Soft shadow under gift
    sh = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    sd.ellipse(
        (int(size * 0.22), int(size * 0.78), int(size * 0.78), int(size * 0.9)),
        fill=(22, 46, 70, 75),
    )
    sh = sh.filter(ImageFilter.GaussianBlur(radius=max(2, size // 28)))
    base.alpha_composite(sh)
    base.alpha_composite(gift, ((size - nw) // 2, int(size * 0.85) - nh))

    if rounded and size >= 64:
        mask = Image.new("L", (size, size), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius=int(size * 0.22), fill=255)
        out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        out.paste(base, (0, 0), mask)
        return out
    return base


def main() -> None:
    generate_og_preview()

    icon_512 = generate_icon_square(512, rounded=True)
    icon_512.save(PUBLIC / "icon-512.png", format="PNG", optimize=True)

    icon_192 = generate_icon_square(192, rounded=True)
    icon_192.save(PUBLIC / "icon-192.png", format="PNG", optimize=True)

    # Apple Touch Icon must be opaque square (iOS rounds it itself!)
    apple = generate_icon_square(180, rounded=False).convert("RGB")
    apple.save(PUBLIC / "apple-touch-icon.png", format="PNG", optimize=True)

    fav_32 = generate_icon_square(32, rounded=True)
    fav_32.save(PUBLIC / "favicon-32x32.png", format="PNG", optimize=True)

    fav_16 = generate_icon_square(16, rounded=False)
    fav_16.save(PUBLIC / "favicon-16x16.png", format="PNG", optimize=True)

    fav_48 = generate_icon_square(48, rounded=True)
    fav_48.save(PUBLIC / "favicon.ico", format="ICO", sizes=[(16, 16), (32, 32), (48, 48)])

    print("Saved favicon.ico, favicon-16x16.png, favicon-32x32.png, apple-touch-icon.png, icon-192.png, icon-512.png")


if __name__ == "__main__":
    main()
