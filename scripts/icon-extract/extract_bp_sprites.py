"""Extract real in-world ONI kanim building frames and 4x4 auto-tiling wall atlases
for the Blueprint Designer Canvas.

Outputs:
  - public/bp-tiles/<id>.webp       (256x256 4x4 auto-tile atlas, exact Klei layout)
  - public/bp-sprites/<id>.webp     (real aspect-ratio off/idle/closed kanim frame)
  - public/bp-sprites/manifest.json (compact index so client never 404s)

Usage:
  python scripts/icon-extract/extract_bp_sprites.py
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(__file__))
import UnityPy
from PIL import Image
import extract_icons as E
import kanim

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DECOMP = os.path.join(ROOT, "scratch", "decomp_latest")
BP_CAT = os.path.join(ROOT, "src", "data", "blueprintCatalog.ts")
BP_EXTRA = os.path.join(ROOT, "src", "data", "blueprintExtraBuildings.ts")
SHARED_CAT = os.path.join(ROOT, "shared", "catalog.json")
OUT_SPRITES = os.path.join(ROOT, "scratch", "icon-staging", "bp-sprites")
OUT_TILES = os.path.join(ROOT, "scratch", "icon-staging", "bp-tiles")

TILE_ATLAS_MAP = {
    "tile": "tiles_solid",
    "insulated_tile": "tiles_insulated",
    "metal_tile": "tiles_metal",
    "window_tile": "tiles_glass",
    "mesh_tile": "tiles_mesh",
    "airflow_tile": "tiles_gasmembrane",
    "bunker_tile": "tiles_bunker",
    "snow_tile": "tiles_snow",
    "wood_tile": "tiles_wood",
    "rubber_tile": "tiles_rubber",
    "plastic_tile": "tiles_plastic",
    "carpet_tile": "tiles_carpet",
}

# Exact fallback/override kanim names where decomp uses variables or base classes
KANIM_OVERRIDES = {
    "SteamTurbine2": "steamturbine2",
    "Battery": "batterysm",
    "BatteryMedium": "batterymed",
    "BatterySmart": "smartbattery",
    "SolidTransferArm": "conveyor_transferarm",
    "LiquidConduitElementSensor": "liquid_element_sensor",
    "LiquidConduitDiseaseSensor": "liquid_germs_sensor",
    "LiquidConduitTemperatureSensor": "liquid_temperature_sensor",
    "GasConduitElementSensor": "gas_element_sensor",
    "GasConduitDiseaseSensor": "gas_germs_sensor",
    "GasConduitTemperatureSensor": "gas_temperature_sensor",
    "SolidConduitElementSensor": "conveyor_element_sensor",
    "SolidConduitDiseaseSensor": "conveyor_germs_sensor",
    "SolidConduitTemperatureSensor": "conveyor_temperature_sensor",
    "LogicGateNOT": "logic_not",
    "LogicGateAND": "logic_and",
    "LogicGateOR": "logic_or",
    "LogicGateBUFFER": "logic_buffer",
    "LogicGateFILTER": "logic_filter",
    "LogicGateXOR": "logic_xor",
    "LogicGateMultiplexer": "logic_multiplexer",
    "LogicGateDemultiplexer": "logic_demultiplexer",
    "ModularLaunchpadPortLiquid": "conduit_port_liquid_loader",
    "ModularLaunchpadPortLiquidUnloader": "conduit_port_liquid_unloader",
    "ModularLaunchpadPortGas": "conduit_port_gas_loader",
    "ModularLaunchpadPortGasUnloader": "conduit_port_gas_unloader",
    "ModularLaunchpadPortSolid": "conduit_port_solid_loader",
    "ModularLaunchpadPortSolidUnloader": "conduit_port_solid_unloader",
    "CosmicResearchCenter": "research_center2",
    "DLC1CosmicResearchCenter": "research_space",
    "ResearchCenter": "research_center",
    "AdvancedResearchCenter": "research_center2",
    "NuclearResearchCenter": "material_research_centre",
    "WireBridge": "utilityelectricbridge",
    "WireRefinedBridge": "utilityelectricbridgeconductive",
    "WireRubberBridge": "utilityelectricbridgerubber",
    "WireBridgeHighWattage": "heavywatttile",
    "WireRefinedBridgeHighWattage": "heavywatttile_conductive",
    "LogicPowerRelay": "switchpowershutoff",
    "Switch": "switchpower",
    "LogicWireBridge": "logic_bridge",
    "LogicRibbonBridge": "logic_ribbon_bridge",
    "LiquidConduitBridge": "utilityliquidbridge",
    "GasConduitBridge": "utilitygasbridge",
    "SolidConduitBridge": "utilities_conveyorbridge",
    "LiquidVent": "ventliquid",
    "GasVent": "ventgas",
    "GasVentHighPressure": "ventgas_powered",
    "SapTree": "gravitas_sap_tree",
    "SolidVent": "conveyer_dropper",
    "TravelTube": "travel_tube",
    "TravelTubeEntrance": "tube_launcher",
    "TravelTubeWallBridge": "tube_tile_bridge",
    "ExteriorWall": "walls",
    "GlassExteriorWall": "walls_glass",
    "ThermalBlock": "thermalblock",
    "PixelPack": "pixel_pack",
    "Ladder": "ladder",
    "LadderFast": "ladder_plastic",
    "FirePole": "firepole",
}

ANIM_PREF_WORLD = [
    "off",
    "closed",
    "idle",
    "idle_loop",
    "on",
    "working_loop",
    "working",
    "inactive",
    "open",
    "ui",
]


def parse_decomp_kanims():
    mapping = {}
    for fn in os.listdir(DECOMP):
        if not fn.endswith("Config.cs"):
            continue
        txt = open(os.path.join(DECOMP, fn), encoding="utf-8", errors="ignore").read()
        if "IBuildingConfig" not in txt or "CreateBuildingDef" not in txt:
            continue
        m = re.search(r'public\s+(?:const|static)\s+string\s+ID\s*=\s*"([^"]+)"', txt)
        bid = m.group(1) if m else None
        if not bid:
            m2 = re.search(r'BuildingTemplates\.CreateBuildingDef\(\s*"([^"]+)"', txt)
            bid = m2.group(1) if m2 else None
        if not bid:
            continue
        # Look specifically in CreateBuildingDef or CreateBase*
        ka = None
        mc = re.search(r"CreateBuildingDef\((.*?)\);", txt, re.S)
        if mc:
            m3 = re.search(r'"([A-Za-z0-9_]+)_kanim"', mc.group(1))
            if m3:
                ka = m3.group(1)
        if not ka:
            mc2 = re.search(r'CreateBase\w+\([^;]*?"([A-Za-z0-9_]+)_kanim"', txt, re.S)
            if mc2:
                ka = mc2.group(1)
        if not ka:
            # Exclude SoundEventVolumeCache & anim_interacts_*
            for m4 in re.finditer(r'"([A-Za-z0-9_]+)_kanim"', txt):
                cand = m4.group(1)
                if cand.startswith("anim_interacts_") or cand == "door_internal":
                    continue
                ka = cand
                break
        if ka:
            mapping[bid] = ka
    return mapping


def collect_blueprint_buildings():
    """Collect (id, gamePrefabId, width, height) for every physical blueprint building."""
    items = {}

    # 1. STRUCTURAL_AND_UTILITY_DEFS from blueprintCatalog.ts
    bp_txt = open(BP_CAT, encoding="utf-8").read()
    sb = bp_txt[
        bp_txt.index("export const STRUCTURAL_AND_UTILITY_DEFS") : bp_txt.index(
            "interface CatalogGeometryOverride"
        )
    ]
    for blk in re.findall(r"\{\s*id:\s*'([^']+)'(.*?)\n  \},", sb, re.S):
        bid, body = blk
        gp = re.search(r"gamePrefabId:\s*'([^']+)'", body)
        mw = re.search(r"width:\s*(\d+)", body)
        mh = re.search(r"height:\s*(\d+)", body)
        if gp:
            items[bid] = (
                gp.group(1),
                int(mw.group(1)) if mw else 1,
                int(mh.group(1)) if mh else 1,
            )

    # 2. EXTRA_BLUEPRINT_BUILDING_DEFS from blueprintExtraBuildings.ts
    ext_txt = open(BP_EXTRA, encoding="utf-8").read()
    for blk in re.findall(r'\{\s*id:\s*"([^"]+)"(.*?)\n  \},', ext_txt, re.S):
        bid, body = blk
        gp = re.search(r'gamePrefabId:\s*"([^"]+)"', body)
        mw = re.search(r"width:\s*(\d+)", body)
        mh = re.search(r"height:\s*(\d+)", body)
        if gp and bid not in items:
            items[bid] = (
                gp.group(1),
                int(mw.group(1)) if mw else 1,
                int(mh.group(1)) if mh else 1,
            )

    # 3. shared/catalog.json unique machineGroups + CATALOG_GEOMETRY_SPECS sizes
    geo_block = bp_txt[
        bp_txt.index("export const CATALOG_GEOMETRY_SPECS") : bp_txt.index(
            "function mapCatalogCategoryToBlueprintCategory"
        )
    ]
    geo_sizes = {}
    for m in re.finditer(
        r"^\s{2}'?([a-zA-Z0-9_]+)'?:\s*\{(.*?)\n  \},", geo_block, re.M | re.S
    ):
        gid, body = m.group(1), m.group(2)
        mw = re.search(r"width:\s*(\d+)", body)
        mh = re.search(r"height:\s*(\d+)", body)
        if mw and mh:
            geo_sizes[gid] = (int(mw.group(1)), int(mh.group(1)))

    cat = json.load(open(SHARED_CAT, encoding="utf-8"))
    for b in cat["buildings"]:
        gid = b.get("machineGroup") or b["id"]
        gp = b.get("gamePrefabId")
        if not gp or gid in items:
            continue
        w, h = geo_sizes.get(gid, geo_sizes.get(b["id"], (2, 2)))
        items[gid] = (gp, w, h)

    return items


def render_raw_frame(bd, textures, frame_els, vmode=0):
    quads = []
    for elem_i, (img, idx_, layer, flags, col, m, order) in enumerate(frame_els):
        fr = bd["symbols"].get(img)
        if not fr:
            continue
        nm = bd["names"].get(img, "")
        low = nm.split("/")[-1].lower()
        if low.startswith(("snapto", "tag")):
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

    def xf(m, x, y):
        a, b, c, d, tx, ty = m
        return (a * x + c * y + tx, b * x + d * y + ty)

    minx = miny = 1e9
    maxx = maxy = -1e9
    for q in quads:
        _, _, _, px, py, w, h, _, _, _, _, m, _ = q
        for sx in (-1, 1):
            for sy in (-1, 1):
                x, y = xf(m, px + sx * w / 2, py + sy * h / 2)
                minx, maxx = min(minx, x), max(maxx, x)
                miny, maxy = min(miny, y), max(maxy, y)
    W = max(1, int(maxx - minx + 2))
    H = max(1, int(maxy - miny + 2))
    if W * H > 4096 * 4096:
        return None, 1e9, 0

    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    border = 0
    area = 0
    # Klei ANIM v5 elements are ordered front-to-back (index 0 = frontmost); draw back-to-front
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
        C = a * lx0 + c * ly0 + tx - minx + 1
        D = b * sx_
        E = d * sy_
        F = b * lx0 + d * ly0 + ty - miny + 1
        det = A * E - B * D
        if abs(det) < 1e-9:
            continue
        ia, ib = E / det, -B / det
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
    bb = canvas.getbbox()
    if not bb:
        return None, 1e9, 0
    return canvas.crop(bb), border, area


def render_best_raw(bd, tex, els):
    cands = []
    for vm in (0, 1):
        im, bd_, ar_ = render_raw_frame(bd, tex, els, vmode=vm)
        if im:
            cands.append((bd_, -ar_, vm, im))
    if not cands:
        return None
    cands.sort(key=lambda x: (x[0], x[1]))
    return cands[0][3]


def extract_tile_atlases():
    os.makedirs(OUT_TILES, exist_ok=True)
    needed = set(TILE_ATLAS_MAP.values())
    found = {}

    files = ["sharedassets0.assets", "resources.assets", "sharedassets2.assets"]
    sa = os.path.join(E.GAME, "StreamingAssets")
    files += [
        "StreamingAssets/" + f
        for f in sorted(os.listdir(sa))
        if f.endswith("_bundle") and not f.startswith("hires")
    ]
    for f in files:
        if len(found) == len(needed):
            break
        fp = os.path.join(E.GAME, f)
        if not os.path.exists(fp):
            continue
        env = UnityPy.load(fp)
        for o in env.objects:
            if o.type.name != "Texture2D":
                continue
            r = o.read()
            nm = r.m_Name
            if nm in needed and nm not in found:
                img = r.image.convert("RGBA")
                # Exact 4x4 ONI auto-tile grid is top-left (0, 0, 832, 832) of 1024x1024.
                # Resize each 208x208 cell INDEPENDENTLY to 64x64 so Lanczos never bleeds
                # dark/solid border pixels across adjacent empty-air tile cells!
                if img.size[0] >= 832 and img.size[1] >= 832:
                    grid = Image.new("RGBA", (256, 256), (0, 0, 0, 0))
                    for r in range(4):
                        for c in range(4):
                            cell = img.crop((c * 208, r * 208, (c + 1) * 208, (r + 1) * 208))
                            cell_r = cell.resize((64, 64), Image.LANCZOS)
                            grid.paste(cell_r, (c * 64, r * 64))
                else:
                    grid = img.resize((256, 256), Image.LANCZOS)
                found[nm] = grid

    saved = []
    for bp_id, atlas_name in TILE_ATLAS_MAP.items():
        if atlas_name in found:
            out_path = os.path.join(OUT_TILES, f"{bp_id}.webp")
            found[atlas_name].save(out_path, "WEBP", quality=86, method=4)
            saved.append(bp_id)
        else:
            print(f"  [tile atlas missing] {bp_id} -> {atlas_name}")
    print(f"Extracted {len(saved)}/{len(TILE_ATLAS_MAP)} tile atlases -> {OUT_TILES}")
    return saved


def main():
    os.makedirs(OUT_SPRITES, exist_ok=True)
    saved_tiles = extract_tile_atlases()

    print("Loading ONI game + DLC kanim index...")
    idx = E.Index()
    idx.add_game()
    print(f"Indexed {len(idx.k)} kanims")

    decomp_map = parse_decomp_kanims()
    items = collect_blueprint_buildings()
    print(f"Total blueprint buildings collected: {len(items)}")

    saved_sprites = {}
    missed = []
    kanim_cache = {}  # kname -> (bd, an, tex)

    for bp_id, (prefab, w, h) in sorted(items.items()):
        if bp_id in saved_tiles:
            continue
        kname = KANIM_OVERRIDES.get(prefab) or decomp_map.get(prefab)
        if not kname or kname not in idx.k:
            # Try exact case-insensitive or stripped match
            if kname:
                kl = kname.lower()
                hit = next((k for k in idx.k if k.lower() == kl), None)
                if hit:
                    kname = hit
        if not kname or kname not in idx.k:
            # Fallback fuzzy from prefab name
            pl = re.sub(r"[^a-z0-9]", "", prefab.lower())
            hit = next(
                (k for k in idx.k if re.sub(r"[^a-z0-9]", "", k.lower()) == pl), None
            )
            if hit:
                kname = hit

        if not kname or kname not in idx.k:
            missed.append((bp_id, prefab, kname))
            continue

        try:
            if kname not in kanim_cache:
                b, a, tex = idx.load(kname)
                kanim_cache[kname] = (kanim.parse_build(b), kanim.parse_anim(a), tex)
            bd, an, tex = kanim_cache[kname]
            pick = next(
                (n for n in ANIM_PREF_WORLD if n in an and an[n] and an[n][0][1]), None
            )
            if not pick:
                pick = next((n for n, fr in an.items() if fr and fr[0][1]), None)
            if not pick:
                missed.append((bp_id, prefab, f"{kname}:no_anim"))
                continue

            im = render_best_raw(bd, tex, an[pick][0][1])
            if not im:
                missed.append((bp_id, prefab, f"{kname}:empty_frame"))
                continue

            # Scale keeping exact real aspect ratio (~52px/tile, capped 224px max side)
            max_w = max(52, min(224, w * 56))
            max_h = max(52, min(224, h * 56))
            # If kanim frame is wider/taller than box (e.g. Auto-Sweeper raised arm), allow slight extra room
            scale = min(max_w / im.width, max_h / im.height, 1.0)
            if im.width * scale < 40 and im.height * scale < 40:
                scale = min(max_w / im.width, max_h / im.height)
            nw = max(1, int(round(im.width * scale)))
            nh = max(1, int(round(im.height * scale)))
            if (nw, nh) != im.size:
                im = im.resize((nw, nh), Image.LANCZOS)

            out_path = os.path.join(OUT_SPRITES, f"{bp_id}.webp")
            im.save(out_path, "WEBP", quality=80, method=4)
            saved_sprites[bp_id] = [nw, nh]
        except Exception as exc:
            missed.append((bp_id, prefab, f"{kname}:err={exc}"))

    manifest = {
        "tiles": sorted(saved_tiles),
        "sprites": saved_sprites,
    }
    manifest_path = os.path.join(OUT_SPRITES, "manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, separators=(",", ":"))

    sz_sprites = sum(
        os.path.getsize(os.path.join(OUT_SPRITES, fn))
        for fn in os.listdir(OUT_SPRITES)
    )
    sz_tiles = sum(
        os.path.getsize(os.path.join(OUT_TILES, fn)) for fn in os.listdir(OUT_TILES)
    )
    print(f"Saved {len(saved_sprites)} real-frame sprites ({sz_sprites / 1024:.1f} KB)")
    print(f"Saved {len(saved_tiles)} auto-tile atlases ({sz_tiles / 1024:.1f} KB)")
    print(f"Total added asset size: {(sz_sprites + sz_tiles) / 1024:.1f} KB")
    print(f"Missed ({len(missed)}):")
    for m in missed[:40]:
        print(" ", m)


if __name__ == "__main__":
    main()
