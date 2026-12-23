"""Extract authentic vanilla ONI overlay port icons from sharedassets0.assets
into public/bp-ports/*.webp (64x64 RGBA, pre-tinted with crisp outer frame).

Source sprites in sharedassets0.assets:
  - input                   -> liquid_in / gas_in / conveyor_in (white frame & down arrow)
  - output                  -> liquid_out / gas_out / conveyor_out (green frame & up arrow)
  - electrical_disconnected -> power_in (amber frame), power_out (green frame), power_joint (orange frame)
  - logicInput              -> logic_in (red frame & 4-prong socket)
  - logicOutput             -> logic_out (green frame & 4-prong plug)
  - logicResetUpdate        -> logic_reset (red frame & reset arrow socket)
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Tuple

import numpy as np
from PIL import Image, ImageDraw
import UnityPy

REPO_ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = Path(r"C:\Program Files (x86)\Steam\steamapps\common\OxygenNotIncluded\OxygenNotIncluded_Data")
OUT_DIR = REPO_ROOT / "scratch" / "icon-staging" / "bp-ports"

OUT_SIZE = 64
BORDER_PX = 4
# Source sprites include an outer ~5% transparent/black margin; crop to inner glyph face.
CROP_INSET_FRAC = 0.08


def render_tinted_port(
    src_rgba: Image.Image,
    fg_rgb: Tuple[int, int, int],
    border_rgb: Tuple[int, int, int],
    invert_fg_bg: bool = False,
) -> Image.Image:
    """Tint a black/white ONI port mask onto a crisp black inner square with a single colored border."""
    canvas = Image.new("RGBA", (OUT_SIZE, OUT_SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)

    # Single crisp outer colored frame
    draw.rectangle([0, 0, OUT_SIZE - 1, OUT_SIZE - 1], fill=border_rgb + (255,))
    # Inner black plate
    inner_size = OUT_SIZE - BORDER_PX * 2

    sw, sh = src_rgba.size
    ix = max(1, int(round(sw * CROP_INSET_FRAC)))
    iy = max(1, int(round(sh * CROP_INSET_FRAC)))
    cropped = src_rgba.crop((ix, iy, sw - ix, sh - iy))
    resized = cropped.resize((inner_size, inner_size), Image.Resampling.LANCZOS)
    arr = np.array(resized, dtype=np.float32)

    lum = (0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]) / 255.0
    alpha = arr[:, :, 3] / 255.0
    if invert_fg_bg:
        lum = 1.0 - lum

    # Mix opaque black (#080A0C) -> fg_rgb based on sprite luminance * alpha
    t = np.clip(lum * alpha, 0.0, 1.0)[..., None]
    bg_col = np.array([8.0, 10.0, 12.0], dtype=np.float32)
    fg_col = np.array(fg_rgb, dtype=np.float32)
    rgb = bg_col * (1.0 - t) + fg_col * t
    out_arr = np.zeros((inner_size, inner_size, 4), dtype=np.uint8)
    out_arr[:, :, :3] = np.clip(rgb, 0, 255).astype(np.uint8)
    out_arr[:, :, 3] = 255

    inner_img = Image.fromarray(out_arr, mode="RGBA")
    canvas.paste(inner_img, (BORDER_PX, BORDER_PX))
    return canvas


def main() -> None:
    assets_path = DATA_DIR / "sharedassets0.assets"
    if not assets_path.exists():
        raise SystemExit(f"Missing ONI assets file: {assets_path}")

    OUT_DIR.mkdir(parents=True, exist_ok=True)

    wanted = {
        "input",
        "output",
        "electrical_disconnected",
        "logicInput",
        "logicOutput",
        "logicResetUpdate",
    }
    sprites: dict[str, Image.Image] = {}
    env = UnityPy.load(str(assets_path))
    for obj in env.objects:
        if obj.type.name == "Sprite":
            name = obj.peek_name() or ""
            if name in wanted:
                sprites[name] = obj.read().image.convert("RGBA")

    missing = wanted - set(sprites.keys())
    if missing:
        raise SystemExit(f"Missing expected ONI port sprites: {sorted(missing)}")

    # Authentic vanilla ONI port color palette
    WHITE = (255, 255, 255)
    GREEN = (74, 224, 122)     # ONI output green
    RED = (242, 85, 85)        # ONI logic red (input/reset)
    AMBER = (250, 204, 21)     # ONI power input yellow
    ORANGE = (251, 146, 60)    # ONI joint plate orange

    outputs = [
        ("in", sprites["input"], WHITE, WHITE),
        ("out", sprites["output"], GREEN, GREEN),
        ("power_in", sprites["electrical_disconnected"], AMBER, AMBER),
        ("power_out", sprites["electrical_disconnected"], GREEN, GREEN),
        ("power_joint", sprites["electrical_disconnected"], ORANGE, ORANGE),
        ("logic_in", sprites["logicInput"], RED, RED),
        ("logic_out", sprites["logicOutput"], GREEN, GREEN),
        ("logic_reset", sprites["logicResetUpdate"], RED, RED),
    ]

    total_bytes = 0
    for key, img, fg, border in outputs:
        rendered = render_tinted_port(img, fg, border)
        out_path = OUT_DIR / f"{key}.webp"
        rendered.save(out_path, format="WEBP", quality=92, method=6)
        size = out_path.stat().st_size
        total_bytes += size
        print(f"wrote {out_path.relative_to(REPO_ROOT)} ({size} B)")

    print(f"Total: {len(outputs)} port icons, {total_bytes / 1024:.1f} KB")


if __name__ == "__main__":
    main()
