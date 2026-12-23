"""Extract real 16-state (4x4 NESW) ONI conduit/wire/ribbon/rail atlases
for the Blueprint Designer Canvas.

Bitmask layout (matching src/types/blueprint.ts DIR_N=1, DIR_E=2, DIR_S=4, DIR_W=8):
  col = mask & 3       (0..3)
  row = (mask >> 2)&3  (0..3)
Each cell is 64x64 px inside a 256x256 RGBA WebP.

Usage:
  python scripts/icon-extract/extract_bp_conduits.py
"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from PIL import Image
import extract_icons as E
import kanim

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(ROOT, "scratch", "icon-staging", "bp-conduits")

CONDUIT_KANIMS = {
    "liquid_pipe": "utilities_liquid",
    "insulated_liquid_pipe": "utilities_liquid_insulated",
    "radiant_liquid_pipe": "utilities_liquid_radiant",
    "gas_pipe": "utilities_gas",
    "insulated_gas_pipe": "utilities_gas_insulated",
    "radiant_gas_pipe": "utilities_gas_radiant",
    "wire_1kw": "utilities_electric",
    "wire_2kw": "utilities_electric_conduct",
    "wire_4kw_insulated": "utilities_electric_rubber",
    "heavi_20kw": "utilities_electric_insulated",
    "heavi_50kw": "utilities_electric_conduct_hiwatt",
    "logic_wire": "logic_wires",
    "logic_ribbon": "logic_ribbon",
    "conveyor_rail": "utilities_conveyor",
}

DIR_N, DIR_E, DIR_S, DIR_W = 1, 2, 4, 8


def mask_to_anim_candidates(mask):
    letters = []
    if mask & DIR_W:
        letters.append("L")
    if mask & DIR_E:
        letters.append("R")
    if mask & DIR_N:
        letters.append("U")
    if mask & DIR_S:
        letters.append("D")
    if not letters:
        return ["None", "none", "off", "idle"]
    return ["".join(letters)]


def xf(m, x, y):
    a, b, c, d, tx, ty = m
    return (a * x + c * y + tx, b * x + d * y + ty)


def get_frame_bounds(bd, els):
    minx = miny = 1e9
    maxx = maxy = -1e9
    for img_h, idx_, layer, flags, col, m, order in els:
        fr = bd["symbols"].get(img_h)
        if not fr:
            continue
        nm = bd["names"].get(img_h, "")
        if nm.split("/")[-1].lower().startswith(("snapto", "tag")):
            continue
        cand = [f for f in fr if f[0] <= idx_]
        f = cand[-1] if cand else fr[0]
        _, bidx, px, py, w, h, u1, v1, u2, v2 = f
        if w <= 0 or h <= 0:
            continue
        for sx in (-1, 1):
            for sy in (-1, 1):
                x, y = xf(m, px + sx * w / 2, py + sy * h / 2)
                minx = min(minx, x)
                maxx = max(maxx, x)
                miny = min(miny, y)
                maxy = max(maxy, y)
    return minx, miny, maxx, maxy


def render_in_world_box(bd, textures, els, world_box, vmode=1, out_px=64):
    minx, miny, maxx, maxy = world_box
    W = max(1, int(round(maxx - minx)))
    H = max(1, int(round(maxy - miny)))
    quads = []
    for elem_i, (img_h, idx_, layer, flags, col, m, order) in enumerate(els):
        fr = bd["symbols"].get(img_h)
        if not fr:
            continue
        nm = bd["names"].get(img_h, "")
        if nm.split("/")[-1].lower().startswith(("snapto", "tag")):
            continue
        cand = [f for f in fr if f[0] <= idx_]
        f = cand[-1] if cand else fr[0]
        if idx_ >= 0 and not any(x[0] == idx_ for x in fr):
            f = cand[-1] if cand else fr[0]
        _, bidx, px, py, w, h, u1, v1, u2, v2 = f
        if bidx >= len(textures) or w <= 0 or h <= 0:
            continue
        quads.append((order, elem_i, textures[bidx], px, py, w, h, u1, v1, u2, v2, m, col))
    if not quads:
        return None, 1e9, 0

    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    border = 0
    area = 0
    # Klei ANIM v5 elements are front-to-back; draw back-to-front
    for q in sorted(quads, key=lambda q: (-q[0], -q[1])):
        _, _, tex, px, py, w, h, u1, v1, u2, v2, m, col = q
        TW, TH = tex.size
        if vmode == 0:
            box = (
                int(round(u1 * TW)),
                int(round((1 - v2) * TH)),
                int(round(u2 * TW)),
                int(round((1 - v1) * TH)),
            )
        else:
            box = (
                int(round(u1 * TW)),
                int(round(v1 * TH)),
                int(round(u2 * TW)),
                int(round(v2 * TH)),
            )
        box = (max(0, box[0]), max(0, box[1]), min(TW, box[2]), min(TH, box[3]))
        if box[2] <= box[0] or box[3] <= box[1]:
            continue
        crop = tex.crop(box)
        al = crop.split()[3].point(lambda v: 255 if v > 40 else 0)
        cw_, ch_ = al.size
        if cw_ > 2 and ch_ > 2:
            for strip in (
                al.crop((0, 0, cw_, 1)),
                al.crop((0, ch_ - 1, cw_, ch_)),
                al.crop((0, 0, 1, ch_)),
                al.crop((cw_ - 1, 0, cw_, ch_)),
            ):
                border += sum(1 for v in strip.getdata() if v)
            area += sum(1 for v in al.getdata() if v)
        cw, ch = crop.size
        a, b, c, d, tx, ty = m
        sx_, sy_ = w / cw, h / ch
        lx0, ly0 = px - w / 2, py - h / 2
        A = a * sx_
        B = c * sy_
        C = a * lx0 + c * ly0 + tx - minx
        D = b * sx_
        E_ = d * sy_
        F = b * lx0 + d * ly0 + ty - miny
        det = A * E_ - B * D
        if abs(det) < 1e-9:
            continue
        ia, ib = E_ / det, -B / det
        ida, ide = -D / det, A / det
        ic = -(ia * C + ib * F)
        idf = -(ida * C + ide * F)
        tmp = crop.transform(
            (W, H), Image.AFFINE, (ia, ib, ic, ida, ide, idf), resample=Image.BILINEAR
        )
        r_, g_, b_, a_ = col
        if (r_, g_, b_, a_) != (1.0, 1.0, 1.0, 1.0):
            px_ = tmp.split()
            tmp = Image.merge(
                "RGBA",
                (
                    px_[0].point(lambda v: int(v * r_)),
                    px_[1].point(lambda v: int(v * g_)),
                    px_[2].point(lambda v: int(v * b_)),
                    px_[3].point(lambda v: int(v * a_)),
                ),
            )
        canvas = Image.alpha_composite(canvas, tmp)
    return canvas.resize((out_px, out_px), Image.LANCZOS), border, area


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    idx = E.Index()
    idx.add_game()
    cell_px = 64
    saved = 0

    for variant, kname in CONDUIT_KANIMS.items():
        if kname not in idx.k:
            print(f"MISSING {variant} -> {kname}")
            continue
        b, a, tex = idx.load(kname)
        bd = kanim.parse_build(b)
        an = kanim.parse_anim(a)

        # Determine exact 1-tile world box from LRUD (full 4-way cross spans exact 1 tile!)
        lrud = an.get("LRUD")
        if not lrud or not lrud[0][1]:
            print(f"MISSING LRUD in {variant} ({kname})")
            continue
        x0, y0, x1, y1 = get_frame_bounds(bd, lrud[0][1])
        cx = (x0 + x1) / 2
        cy = (y0 + y1) / 2
        # Some pipes have tiny round caps protruding past exact 200px grid; keep exact square span
        span = max(x1 - x0, y1 - y0, 200.0)
        # If LRUD span is very close to 200..220 (exact ONI 1-tile conduits), clamp to exact 200px centered
        # so connected pipes touch flush at cell edges with zero gap!
        world_span = 200.0 if 180.0 <= span <= 240.0 else span
        world_box = (cx - world_span / 2, cy - world_span / 2, cx + world_span / 2, cy + world_span / 2)

        # Pick vmode using LRUD once per conduit
        _, bd0, ar0 = render_in_world_box(bd, tex, lrud[0][1], world_box, vmode=0, out_px=cell_px)
        _, bd1, ar1 = render_in_world_box(bd, tex, lrud[0][1], world_box, vmode=1, out_px=cell_px)
        best_vm = 0 if (bd0, -ar0) < (bd1, -ar1) else 1

        atlas = Image.new("RGBA", (cell_px * 4, cell_px * 4), (0, 0, 0, 0))
        ok_states = 0
        for mask in range(16):
            els = None
            for nm in mask_to_anim_candidates(mask):
                if nm in an and an[nm] and an[nm][0][1]:
                    els = an[nm][0][1]
                    break
            if els is None:
                continue
            cell, _, _ = render_in_world_box(bd, tex, els, world_box, vmode=best_vm, out_px=cell_px)
            if cell:
                col = mask & 3
                row = (mask >> 2) & 3
                atlas.paste(cell, (col * cell_px, row * cell_px))
                ok_states += 1

        out_path = os.path.join(OUT_DIR, f"{variant}.webp")
        atlas.save(out_path, "WEBP", quality=86, method=4)
        kb = os.path.getsize(out_path) / 1024
        print(f"  OK {variant:24s} ({kname:34s}) states={ok_states:2d}/16 span={span:5.1f} vm={best_vm} size={kb:5.1f}KB")
        saved += 1

    total_kb = sum(os.path.getsize(os.path.join(OUT_DIR, f)) for f in os.listdir(OUT_DIR)) / 1024
    print(f"\nSaved {saved}/{len(CONDUIT_KANIMS)} conduit atlases ({total_kb:.1f} KB total) -> {OUT_DIR}")


if __name__ == "__main__":
    main()
