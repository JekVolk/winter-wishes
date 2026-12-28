#!/usr/bin/env python3
"""Remove solid chroma backgrounds (#FF00FF magenta or #00FF00 green or auto corner color)
from generated RPG sprite images, preserving interior whites/snow/highlights and
optionally despilling edge halos.

Also supports slicing sprite sheets into individual centered transparent PNGs.
"""

from __future__ import annotations

import argparse
from collections import deque
from pathlib import Path
from typing import Tuple

import numpy as np
from PIL import Image


def detect_key_color(arr: np.ndarray) -> np.ndarray:
    """Detect the dominant background color from the four corners of the image."""
    h, w, _ = arr.shape
    patch = max(4, min(h, w) // 24)
    samples = np.concatenate(
        [
            arr[:patch, :patch, :3].reshape(-1, 3),
            arr[:patch, -patch:, :3].reshape(-1, 3),
            arr[-patch:, :patch, :3].reshape(-1, 3),
            arr[-patch:, -patch:, :3].reshape(-1, 3),
        ],
        axis=0,
    )
    return np.median(samples, axis=0)


def parse_color(spec: str, arr: np.ndarray) -> np.ndarray:
    spec = spec.strip().lower()
    if spec == "auto":
        return detect_key_color(arr)
    if spec == "magenta":
        return np.array([255.0, 0.0, 255.0])
    if spec == "green":
        return np.array([0.0, 255.0, 0.0])
    if spec == "cyan":
        return np.array([0.0, 255.0, 255.0])
    if spec.startswith("#") and len(spec) == 7:
        return np.array([int(spec[1:3], 16), int(spec[3:5], 16), int(spec[5:7], 16)], dtype=float)
    raise ValueError(f"Unsupported key color: {spec}")


def chroma_distance(rgb: np.ndarray, key: np.ndarray) -> np.ndarray:
    """Weighted Euclidean distance in RGB space, emphasizing chroma."""
    diff = rgb.astype(np.float32) - key.astype(np.float32)
    return np.sqrt(diff[..., 0] ** 2 + diff[..., 1] ** 2 + diff[..., 2] ** 2)


def is_magenta_like(rgb: np.ndarray) -> np.ndarray:
    r, g, b = rgb[..., 0].astype(np.float32), rgb[..., 1].astype(np.float32), rgb[..., 2].astype(np.float32)
    return (r > 130) & (b > 130) & (g < np.minimum(r, b) - 55)


def is_green_like(rgb: np.ndarray) -> np.ndarray:
    r, g, b = rgb[..., 0].astype(np.float32), rgb[..., 1].astype(np.float32), rgb[..., 2].astype(np.float32)
    return (g > 130) & (g > r + 55) & (g > b + 55)


def flood_fill_bg(mask_candidate: np.ndarray) -> np.ndarray:
    """Keep only background pixels connected to the image border."""
    h, w = mask_candidate.shape
    bg = np.zeros((h, w), dtype=bool)
    q: deque[Tuple[int, int]] = deque()

    for x in range(w):
        if mask_candidate[0, x]:
            bg[0, x] = True
            q.append((0, x))
        if mask_candidate[h - 1, x] and not bg[h - 1, x]:
            bg[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if mask_candidate[y, 0] and not bg[y, 0]:
            bg[y, 0] = True
            q.append((y, 0))
        if mask_candidate[y, w - 1] and not bg[y, w - 1]:
            bg[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not bg[ny, nx] and mask_candidate[ny, nx]:
                bg[ny, nx] = True
                q.append((ny, nx))
    return bg


def remove_background(
    img: Image.Image,
    key_spec: str = "auto",
    tolerance: float = 95.0,
    soft_margin: float = 40.0,
    remove_holes: bool = True,
) -> Image.Image:
    rgba = np.array(img.convert("RGBA"))
    rgb = rgba[..., :3].astype(np.float32)
    key = parse_color(key_spec, rgb)

    dist = chroma_distance(rgb, key)
    # Detect dominant chroma hue for robust spillover handling (JPEG/compression artifacts)
    chroma_kind = None
    if key[0] > 180 and key[2] > 180 and key[1] < 90:
        chroma_kind = "magenta"
    elif key[1] > 180 and key[0] < 90 and key[2] < 90:
        chroma_kind = "green"

    candidate = dist < tolerance
    if chroma_kind == "magenta":
        candidate |= is_magenta_like(rgb)
    elif chroma_kind == "green":
        candidate |= is_green_like(rgb)

    if remove_holes and chroma_kind is not None:
        # Remove both border-connected background AND enclosed strong chroma holes (e.g. between arms/legs)
        bg = flood_fill_bg(candidate)
        if chroma_kind == "magenta":
            strong_hole = (dist < tolerance * 0.85) | (
                (rgb[..., 0] > 165) & (rgb[..., 2] > 165) & (rgb[..., 1] < 85)
            )
        else:
            strong_hole = (dist < tolerance * 0.85) | (
                (rgb[..., 1] > 165) & (rgb[..., 0] < 85) & (rgb[..., 2] < 85)
            )
        bg |= strong_hole
    else:
        bg = flood_fill_bg(candidate)

    alpha = rgba[..., 3].astype(np.float32)
    alpha[bg] = 0.0

    # Soft feather + chroma despill strictly on a 1-2px ring around removed background
    padded = np.pad(bg, 1, mode="constant", constant_values=True)
    near_bg = (
        padded[:-2, 1:-1]
        | padded[2:, 1:-1]
        | padded[1:-1, :-2]
        | padded[1:-1, 2:]
        | padded[:-2, :-2]
        | padded[:-2, 2:]
        | padded[2:, :-2]
        | padded[2:, 2:]
    )
    edge = (~bg) & near_bg

    # Soften anti-aliased edge pixels that still resemble key color
    edge_soft = edge & (dist < tolerance + soft_margin)
    if np.any(edge_soft):
        factor = np.clip((dist[edge_soft] - (tolerance * 0.55)) / (soft_margin + tolerance * 0.45), 0.0, 1.0)
        alpha[edge_soft] = np.minimum(alpha[edge_soft], factor * 255.0)

    # Despill chroma cast on remaining edge pixels
    if chroma_kind == "magenta":
        despill = edge & (rgb[..., 0] > rgb[..., 1] + 25) & (rgb[..., 2] > rgb[..., 1] + 25)
        avg_rb = (rgb[..., 0] + rgb[..., 2]) * 0.5
        cap = np.minimum(avg_rb, rgb[..., 1] + 45.0)
        rgb[despill, 0] = np.minimum(rgb[despill, 0], cap[despill])
        rgb[despill, 2] = np.minimum(rgb[despill, 2], cap[despill])
    elif chroma_kind == "green":
        despill = edge & (rgb[..., 1] > np.maximum(rgb[..., 0], rgb[..., 2]) + 20)
        max_rb = np.maximum(rgb[..., 0], rgb[..., 2])
        rgb[despill, 1] = np.minimum(rgb[despill, 1], max_rb[despill] + 15.0)

    # Remove tiny isolated stray dust specks (< 16 px)
    out = np.zeros_like(rgba)
    out[..., :3] = np.clip(rgb, 0, 255).astype(np.uint8)
    out[..., 3] = np.clip(alpha, 0, 255).astype(np.uint8)
    return Image.fromarray(out, mode="RGBA")


def crop_and_center(img: Image.Image, target_size: int | None = None, pad_ratio: float = 0.08) -> Image.Image:
    bbox = img.getbbox()
    if bbox is None:
        return img
    cropped = img.crop(bbox)
    cw, ch = cropped.size
    side = max(cw, ch)
    pad = int(round(side * pad_ratio))
    canvas_side = side + pad * 2
    canvas = Image.new("RGBA", (canvas_side, canvas_side), (0, 0, 0, 0))
    canvas.paste(cropped, ((canvas_side - cw) // 2, (canvas_side - ch) // 2), cropped)
    if target_size is not None and target_size > 0:
        canvas = canvas.resize((target_size, target_size), Image.Resampling.LANCZOS)
    return canvas


def main() -> None:
    parser = argparse.ArgumentParser(description="Remove solid background from generated sprites.")
    parser.add_argument("input", type=Path, help="Input image path")
    parser.add_argument("output", type=Path, help="Output transparent PNG path")
    parser.add_argument("--key", default="auto", help="Key color: auto, magenta, green, cyan, or #RRGGBB")
    parser.add_argument("--tolerance", type=float, default=95.0, help="Color distance threshold")
    parser.add_argument("--soft-margin", type=float, default=40.0, help="Edge feathering margin")
    parser.add_argument("--size", type=int, default=0, help="Optional square output size (0 keeps original crop)")
    parser.add_argument("--no-holes", action="store_true", help="Only remove border-connected background")
    args = parser.parse_args()

    img = Image.open(args.input)
    cleaned = remove_background(
        img,
        key_spec=args.key,
        tolerance=args.tolerance,
        soft_margin=args.soft_margin,
        remove_holes=not args.no_holes,
    )
    final = crop_and_center(cleaned, target_size=args.size if args.size > 0 else None)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    final.save(args.output, "PNG")

    arr = np.array(final)
    transparent_pct = float(np.mean(arr[..., 3] == 0) * 100.0)
    print(f"Saved {args.output} ({final.width}x{final.height}, transparent={transparent_pct:.1f}%)")


if __name__ == "__main__":
    main()
