"""Pack/unpack ONI entity icons and Blueprint Designer sprites into compact lossless WebP atlases.

Outputs (all <= 2048x2048, even-pixel aligned, 2px transparent gap, lossless WebP for zero generational loss):
  - public/a/i0.webp, i1.webp, i2.webp    (96x96 entity icons, 20x20=400 slots per sheet)
  - public/a/bp0.webp, bp1.webp           (shelf-packed real-frame blueprint building sprites)
  - public/a/bps.webp                     (12 auto-tiles + 14 conduits + 8 port icons)
  - shared/atlas-slots.json               (SSOT slot index + precomputed opaque trim boxes)
  - shared/runtime/bp-atlas-map.json      (compact coordinate map bundled with blueprint-studio)

Usage:
  python scripts/pack_atlases.py --pack-from-dirs [--src-root public]
  python scripts/pack_atlases.py --unpack scratch/unpacked-assets
  python scripts/pack_atlases.py --add scratch/icon-staging
  (optional: pass --lossy-quality 85 only if you explicitly want lossy output)
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import tempfile
from pathlib import Path
from typing import Dict, List, Tuple

from PIL import Image

REPO_ROOT = Path(__file__).resolve().parents[1]
OUT_ATLAS_DIR = REPO_ROOT / "public" / "a"
SHARED_SLOTS_PATH = REPO_ROOT / "shared" / "atlas-slots.json"
BP_ATLAS_MAP_PATH = REPO_ROOT / "shared" / "runtime" / "bp-atlas-map.json"

MAX_SHEET_DIM = 2048
ICON_CELL = 96
ICON_PAD = 2
ICON_STRIDE = ICON_CELL + ICON_PAD  # 98 (even)
ICON_COLS = 20                      # 20 * 98 = 1960 <= 2048
ICON_MAX_ROWS = 20                  # 20 * 98 = 1960 <= 2048
ICON_SLOTS_PER_SHEET = ICON_COLS * ICON_MAX_ROWS  # 400

STRUCT_COLS = 6
STRUCT_TILE_PX = 256
STRUCT_PAD = 2
STRUCT_STRIDE = STRUCT_TILE_PX + STRUCT_PAD  # 258 (even)
STRUCT_PORT_PX = 64
STRUCT_PORT_STRIDE = STRUCT_PORT_PX + STRUCT_PAD  # 66 (even)

BP_PAD = 2
CATEGORIES = ("buildings", "critters", "geysers", "materials", "plants")


def even_up(n: int) -> int:
    return n if n % 2 == 0 else n + 1


def compute_opaque_trim(im: Image.Image, alpha_threshold: int = 180) -> List[int]:
    """Compute tight opaque bounding box [x, y, w, h] matching canvasRenderer.ts."""
    rgba = im.convert("RGBA")
    w, h = rgba.size
    alpha = rgba.getchannel("A")
    mask = alpha.point(lambda a: 255 if a >= alpha_threshold else 0)
    bbox = mask.getbbox()
    if not bbox:
        return [0, 0, w, h]
    x0, y0, x1, y1 = bbox
    return [int(x0), int(y0), int(x1 - x0), int(y1 - y0)]


def load_rgba(path: Path) -> Image.Image:
    with Image.open(path) as im:
        return im.convert("RGBA")


def file_short_hash(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()[:8]


def save_webp(im: Image.Image, out_path: Path, quality: int | None) -> int:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    if quality is None:
        # Lossless WebP: pixel-exact round-trips across repeated --add cycles (quality=100 = max compression effort)
        im.save(out_path, format="WEBP", lossless=True, quality=100, method=6)
    else:
        im.save(out_path, format="WEBP", quality=quality, method=6, alpha_quality=100)
    return out_path.stat().st_size


def pack_entity_icons(icons_root: Path, out_dir: Path, quality: int | None) -> Dict:
    entries: List[Tuple[str, Path]] = []
    for folder in CATEGORIES:
        d = icons_root / folder
        if not d.is_dir():
            continue
        # Prefer .webp if both .webp and .png share the same base
        by_base: Dict[str, Path] = {}
        for f in sorted(d.iterdir()):
            if not f.is_file() or f.suffix.lower() not in (".webp", ".png"):
                continue
            base = f.stem
            if base not in by_base or f.suffix.lower() == ".webp":
                by_base[base] = f
        for base in sorted(by_base):
            entries.append((f"{folder}/{base}", by_base[base]))

    entries.sort(key=lambda item: item[0])
    if not entries:
        raise RuntimeError(f"No entity icons found under {icons_root}")

    total = len(entries)
    sheet_count = (total + ICON_SLOTS_PER_SHEET - 1) // ICON_SLOTS_PER_SHEET
    sheets_meta: List[Dict] = []
    slots: Dict[str, int] = {}
    trims: Dict[str, List[int]] = {}
    total_bytes = 0

    for s_idx in range(sheet_count):
        chunk = entries[s_idx * ICON_SLOTS_PER_SHEET : (s_idx + 1) * ICON_SLOTS_PER_SHEET]
        rows = (len(chunk) + ICON_COLS - 1) // ICON_COLS
        sheet_w = ICON_COLS * ICON_STRIDE
        sheet_h = rows * ICON_STRIDE
        sheet = Image.new("RGBA", (sheet_w, sheet_h), (0, 0, 0, 0))

        for local_idx, (key, src_path) in enumerate(chunk):
            im = load_rgba(src_path)
            if im.size != (ICON_CELL, ICON_CELL):
                im = im.resize((ICON_CELL, ICON_CELL), Image.Resampling.LANCZOS)
            col = local_idx % ICON_COLS
            row = local_idx // ICON_COLS
            ox = col * ICON_STRIDE
            oy = row * ICON_STRIDE
            sheet.paste(im, (ox, oy))
            slots[key] = s_idx * ICON_SLOTS_PER_SHEET + local_idx
            trim = compute_opaque_trim(im)
            # Only record non-default trims to keep metadata compact
            if trim != [0, 0, ICON_CELL, ICON_CELL]:
                trims[key] = trim

        fname = f"i{s_idx}.webp"
        sz = save_webp(sheet, out_dir / fname, quality)
        total_bytes += sz
        sheets_meta.append({
            "url": f"a/{fname}",
            "w": sheet_w,
            "h": sheet_h,
            "rows": rows,
            "v": file_short_hash(out_dir / fname),
        })
        print(f"  [icons] {fname}: {sheet_w}x{sheet_h}, {len(chunk)} icons, {sz/1024:.1f} KB")

    print(f"  [icons] TOTAL: {total} icons -> {sheet_count} sheets, {total_bytes/1024:.1f} KB")
    return {
        "schemaVersion": "ONI-Atlas-Slots-1.0",
        "cellSize": ICON_CELL,
        "pad": ICON_PAD,
        "stride": ICON_STRIDE,
        "cols": ICON_COLS,
        "maxRows": ICON_MAX_ROWS,
        "slotsPerSheet": ICON_SLOTS_PER_SHEET,
        "sheets": sheets_meta,
        "slots": slots,
        "trims": trims,
    }


def pack_bp_sprites(bp_sprites_dir: Path, out_dir: Path, quality: int | None) -> Tuple[List[Dict], Dict[str, List[int]]]:
    items: List[Tuple[str, Image.Image, int, int]] = []
    if bp_sprites_dir.is_dir():
        for f in sorted(bp_sprites_dir.iterdir()):
            if not f.is_file() or f.suffix.lower() not in (".webp", ".png"):
                continue
            im = load_rgba(f)
            w, h = im.size
            if w > MAX_SHEET_DIM - BP_PAD * 2 or h > MAX_SHEET_DIM - BP_PAD * 2:
                raise RuntimeError(f"Blueprint sprite exceeds max sheet dim: {f.name} ({w}x{h})")
            items.append((f.stem, im, w, h))

    # Shelf pack sorted by height desc, width desc, id asc (deterministic)
    items.sort(key=lambda t: (-t[3], -t[2], t[0]))

    pages: List[Tuple[int, int, List[Tuple[str, Image.Image, int, int, int, int]]]] = []
    idx = 0
    while idx < len(items):
        placed: List[Tuple[str, Image.Image, int, int, int, int]] = []
        x = BP_PAD
        y = BP_PAD
        row_h = 0
        max_x = 0
        max_y = 0
        while idx < len(items):
            sid, im, w, h = items[idx]
            if x + w + BP_PAD > MAX_SHEET_DIM:
                x = BP_PAD
                y = even_up(y + row_h + BP_PAD)
                row_h = 0
            if y + h + BP_PAD > MAX_SHEET_DIM:
                break
            placed.append((sid, im, x, y, w, h))
            max_x = max(max_x, x + w + BP_PAD)
            max_y = max(max_y, y + h + BP_PAD)
            x = even_up(x + w + BP_PAD)
            row_h = max(row_h, h)
            idx += 1
        pages.append((even_up(max_x), even_up(max_y), placed))

    sheets_meta: List[Dict] = []
    sprites_map: Dict[str, List[int]] = {}
    total_bytes = 0

    for s_idx, (pw, ph, placed) in enumerate(pages):
        sheet = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
        for sid, im, ox, oy, w, h in placed:
            sheet.paste(im, (ox, oy))
            sprites_map[sid] = [s_idx, ox, oy, w, h]
        fname = f"bp{s_idx}.webp"
        sz = save_webp(sheet, out_dir / fname, quality)
        total_bytes += sz
        sheets_meta.append({"url": f"a/{fname}", "w": pw, "h": ph, "v": file_short_hash(out_dir / fname)})
        print(f"  [bp-sprites] {fname}: {pw}x{ph}, {len(placed)} sprites, {sz/1024:.1f} KB")

    print(f"  [bp-sprites] TOTAL: {len(items)} sprites -> {len(pages)} sheets, {total_bytes/1024:.1f} KB")
    return sheets_meta, dict(sorted(sprites_map.items()))


def pack_bp_struct(
    tiles_dir: Path,
    conduits_dir: Path,
    ports_dir: Path,
    out_dir: Path,
    quality: int | None,
) -> Tuple[Dict, Dict[str, List[int]], Dict[str, List[int]], Dict[str, List[int]]]:
    tile_files = sorted(f for f in tiles_dir.iterdir() if f.is_file() and f.suffix.lower() in (".webp", ".png")) if tiles_dir.is_dir() else []
    conduit_files = sorted(f for f in conduits_dir.iterdir() if f.is_file() and f.suffix.lower() in (".webp", ".png")) if conduits_dir.is_dir() else []
    port_files = sorted(f for f in ports_dir.iterdir() if f.is_file() and f.suffix.lower() in (".webp", ".png")) if ports_dir.is_dir() else []

    big_items = [("tile", f) for f in tile_files] + [("conduit", f) for f in conduit_files]
    total_big = len(big_items)
    # Place port icons (64x64) right after the last big item on the last row if space allows, else add a row
    rem_in_last_row = (STRUCT_COLS - (total_big % STRUCT_COLS)) % STRUCT_COLS
    ports_per_big_row = (rem_in_last_row * STRUCT_STRIDE) // STRUCT_PORT_STRIDE
    big_rows = (total_big + STRUCT_COLS - 1) // STRUCT_COLS
    if len(port_files) <= ports_per_big_row and rem_in_last_row > 0:
        sheet_rows_h = big_rows * STRUCT_STRIDE
        port_start_x = (total_big % STRUCT_COLS) * STRUCT_STRIDE
        port_start_y = (big_rows - 1) * STRUCT_STRIDE
    else:
        sheet_rows_h = big_rows * STRUCT_STRIDE + even_up(STRUCT_PORT_STRIDE)
        port_start_x = 0
        port_start_y = big_rows * STRUCT_STRIDE

    sheet_w = STRUCT_COLS * STRUCT_STRIDE
    sheet_h = even_up(sheet_rows_h)
    if sheet_w > MAX_SHEET_DIM or sheet_h > MAX_SHEET_DIM:
        raise RuntimeError(f"Struct atlas exceeded {MAX_SHEET_DIM}: {sheet_w}x{sheet_h}")

    sheet = Image.new("RGBA", (sheet_w, sheet_h), (0, 0, 0, 0))
    tiles_map: Dict[str, List[int]] = {}
    conduits_map: Dict[str, List[int]] = {}
    ports_map: Dict[str, List[int]] = {}

    for i, (kind, f) in enumerate(big_items):
        im = load_rgba(f)
        if im.size != (STRUCT_TILE_PX, STRUCT_TILE_PX):
            raise RuntimeError(f"Expected {STRUCT_TILE_PX}x{STRUCT_TILE_PX} for {f.name}, got {im.size}")
        col = i % STRUCT_COLS
        row = i // STRUCT_COLS
        ox = col * STRUCT_STRIDE
        oy = row * STRUCT_STRIDE
        sheet.paste(im, (ox, oy))
        if kind == "tile":
            tiles_map[f.stem] = [ox, oy]
        else:
            conduits_map[f.stem] = [ox, oy]

    px = port_start_x
    py = port_start_y
    for f in port_files:
        im = load_rgba(f)
        w, h = im.size
        if px + w + STRUCT_PAD > sheet_w:
            px = 0
            py = even_up(py + STRUCT_PORT_STRIDE)
        sheet.paste(im, (px, py))
        ports_map[f.stem] = [px, py, w, h]
        px = even_up(px + w + STRUCT_PAD)

    fname = "bps.webp"
    sz = save_webp(sheet, out_dir / fname, quality)
    print(
        f"  [bp-struct] {fname}: {sheet_w}x{sheet_h}, "
        f"{len(tile_files)} tiles + {len(conduit_files)} conduits + {len(port_files)} ports, {sz/1024:.1f} KB"
    )
    return (
        {
            "url": f"a/{fname}",
            "w": sheet_w,
            "h": sheet_h,
            "v": file_short_hash(out_dir / fname),
            "tilePx": STRUCT_TILE_PX,
            "cellPx": STRUCT_TILE_PX // 4,
        },
        dict(sorted(tiles_map.items())),
        dict(sorted(conduits_map.items())),
        dict(sorted(ports_map.items())),
    )


def pack_from_dirs(src_root: Path, quality: int | None) -> None:
    mode_label = "lossless WebP" if quality is None else f"lossy WebP q={quality}"
    print(f"[pack_atlases] Packing from {src_root} ({mode_label})...")
    with tempfile.TemporaryDirectory() as tmp:
        tmp_out = Path(tmp) / "a"
        tmp_out.mkdir(parents=True, exist_ok=True)

        slots_doc = pack_entity_icons(src_root / "icons", tmp_out, quality)
        bp_sheets, bp_sprites = pack_bp_sprites(src_root / "bp-sprites", tmp_out, quality)
        bp_struct, bp_tiles, bp_conduits, bp_ports = pack_bp_struct(
            src_root / "bp-tiles",
            src_root / "bp-conduits",
            src_root / "bp-ports",
            tmp_out,
            quality,
        )

        # Clean old atlas files and replace atomically
        if OUT_ATLAS_DIR.exists():
            shutil.rmtree(OUT_ATLAS_DIR)
        OUT_ATLAS_DIR.mkdir(parents=True, exist_ok=True)
        for f in tmp_out.iterdir():
            shutil.copy2(f, OUT_ATLAS_DIR / f.name)

    SHARED_SLOTS_PATH.parent.mkdir(parents=True, exist_ok=True)
    SHARED_SLOTS_PATH.write_text(json.dumps(slots_doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    bp_map_doc = {
        "schemaVersion": "ONI-BP-Atlas-1.0",
        "sheets": bp_sheets,
        "structSheet": bp_struct,
        "sprites": bp_sprites,
        "tiles": bp_tiles,
        "conduits": bp_conduits,
        "ports": bp_ports,
    }
    BP_ATLAS_MAP_PATH.parent.mkdir(parents=True, exist_ok=True)
    BP_ATLAS_MAP_PATH.write_text(json.dumps(bp_map_doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    print(
        f"[pack_atlases] Done! public/a/ ({len(list(OUT_ATLAS_DIR.iterdir()))} files) | "
        f"atlas-slots.json ({SHARED_SLOTS_PATH.stat().st_size/1024:.1f} KB) | "
        f"bp-atlas-map.json ({BP_ATLAS_MAP_PATH.stat().st_size/1024:.1f} KB)"
    )


def unpack_to_dir(target_dir: Path) -> None:
    if not SHARED_SLOTS_PATH.is_file() or not BP_ATLAS_MAP_PATH.is_file():
        raise RuntimeError("Missing shared/atlas-slots.json or shared/runtime/bp-atlas-map.json")

    slots_doc = json.loads(SHARED_SLOTS_PATH.read_text(encoding="utf-8"))
    cell = slots_doc["cellSize"]
    stride = slots_doc["stride"]
    cols = slots_doc["cols"]
    per_sheet = slots_doc["slotsPerSheet"]

    icon_sheets = [load_rgba(REPO_ROOT / "public" / s["url"]) for s in slots_doc["sheets"]]
    count_icons = 0
    for key, idx in slots_doc["slots"].items():
        s_idx = idx // per_sheet
        local = idx % per_sheet
        col = local % cols
        row = local // cols
        ox, oy = col * stride, row * stride
        crop = icon_sheets[s_idx].crop((ox, oy, ox + cell, oy + cell))
        out_p = target_dir / "icons" / f"{key}.png"
        out_p.parent.mkdir(parents=True, exist_ok=True)
        crop.save(out_p, format="PNG")
        count_icons += 1

    bp_doc = json.loads(BP_ATLAS_MAP_PATH.read_text(encoding="utf-8"))
    bp_sheets = [load_rgba(REPO_ROOT / "public" / s["url"]) for s in bp_doc["sheets"]]
    count_bp = 0
    for sid, (s_idx, ox, oy, w, h) in bp_doc["sprites"].items():
        crop = bp_sheets[s_idx].crop((ox, oy, ox + w, oy + h))
        out_p = target_dir / "bp-sprites" / f"{sid}.png"
        out_p.parent.mkdir(parents=True, exist_ok=True)
        crop.save(out_p, format="PNG")
        count_bp += 1

    st = bp_doc["structSheet"]
    st_img = load_rgba(REPO_ROOT / "public" / st["url"])
    tile_px = st["tilePx"]
    for tid, (ox, oy) in bp_doc["tiles"].items():
        out_p = target_dir / "bp-tiles" / f"{tid}.png"
        out_p.parent.mkdir(parents=True, exist_ok=True)
        st_img.crop((ox, oy, ox + tile_px, oy + tile_px)).save(out_p, format="PNG")
    for cid, (ox, oy) in bp_doc["conduits"].items():
        out_p = target_dir / "bp-conduits" / f"{cid}.png"
        out_p.parent.mkdir(parents=True, exist_ok=True)
        st_img.crop((ox, oy, ox + tile_px, oy + tile_px)).save(out_p, format="PNG")
    for pid, (ox, oy, w, h) in bp_doc["ports"].items():
        out_p = target_dir / "bp-ports" / f"{pid}.png"
        out_p.parent.mkdir(parents=True, exist_ok=True)
        st_img.crop((ox, oy, ox + w, oy + h)).save(out_p, format="PNG")

    print(
        f"[pack_atlases] Unpacked {count_icons} icons, {count_bp} bp-sprites, "
        f"{len(bp_doc['tiles'])} tiles, {len(bp_doc['conduits'])} conduits, "
        f"{len(bp_doc['ports'])} ports -> {target_dir}"
    )


def add_from_staging(staging_dir: Path, quality: int | None) -> None:
    if not staging_dir.is_dir():
        raise RuntimeError(f"Staging directory does not exist: {staging_dir}")
    with tempfile.TemporaryDirectory() as tmp:
        merged = Path(tmp) / "merged"
        unpack_to_dir(merged)
        # Overlay new/updated images (prefer incoming over unpacked .png by deleting same stem first)
        overlaid = 0
        for sub in ("icons", "bp-sprites", "bp-tiles", "bp-conduits", "bp-ports"):
            s_dir = staging_dir / sub
            if not s_dir.is_dir():
                continue
            for src_file in s_dir.rglob("*"):
                if not src_file.is_file() or src_file.suffix.lower() not in (".webp", ".png"):
                    continue
                rel = src_file.relative_to(s_dir)
                dst_dir = merged / sub / rel.parent
                dst_dir.mkdir(parents=True, exist_ok=True)
                for ext in (".png", ".webp"):
                    old = dst_dir / f"{src_file.stem}{ext}"
                    if old.exists():
                        old.unlink()
                shutil.copy2(src_file, dst_dir / src_file.name)
                overlaid += 1
        print(f"[pack_atlases] Overlaid {overlaid} files from {staging_dir}")
        pack_from_dirs(merged, quality)


def main() -> None:
    parser = argparse.ArgumentParser(description="Pack/unpack ONI lossless WebP sprite atlases")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--pack-from-dirs", action="store_true", help="Pack loose assets under --src-root into public/a/")
    group.add_argument("--unpack", type=Path, help="Extract current atlases into loose PNGs at target dir")
    group.add_argument("--add", type=Path, help="Overlay new/updated images from staging dir and repack")
    parser.add_argument("--src-root", type=Path, default=REPO_ROOT / "public", help="Source root for --pack-from-dirs")
    parser.add_argument(
        "--lossy-quality",
        type=int,
        default=None,
        help="Optional lossy WebP quality (1-100). Omit to use lossless WebP (recommended default).",
    )
    args = parser.parse_args()

    if args.pack_from_dirs:
        pack_from_dirs(args.src_root.resolve(), args.lossy_quality)
    elif args.unpack:
        unpack_to_dir(args.unpack.resolve())
    elif args.add:
        add_from_staging(args.add.resolve(), args.lossy_quality)


if __name__ == "__main__":
    main()
