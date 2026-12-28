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
DECOMP_IR = os.path.join(ROOT, "scratch", "decomp_ir")
BP_CAT = os.path.join(ROOT, "src", "data", "blueprintCatalog.ts")
BP_EXTRA = os.path.join(ROOT, "src", "data", "blueprintExtraBuildings.ts")
SHARED_CAT = os.path.join(ROOT, "shared", "catalog.json")
OUT_SPRITES = os.path.join(ROOT, "scratch", "icon-staging", "bp-sprites")
OUT_TILES = os.path.join(ROOT, "scratch", "icon-staging", "bp-tiles")

# Prefab ID aliases where shared/catalog.json uses a normalized name vs C# decomp_ir ID
IR_PREFAB_ALIASES = {
    "ChlorineCompressor": "Chemical_ChlorineCompressor",
    "CarbonRecycler": "Chemical_Co2Recycler",
    "ThermalDesalinator": "Chemical_ThermalDesalinator",
    "PropaneReformer": "Chemical_PropaneReformer",
    "SourWaterStripper": "Chemical_SourWaterStripper",
    "SyngasRefinery": "Chemical_SyngasRefinery",
    "ElectricSteamBoiler": "Chemical_ElectricBoiler",
    "SoilMixer": "Chemical_SoilMixer",
    "EcoFriendlyBiodieselGenerator": "Biochemistry_BiodieselGenerator",
    "RefinedCarbonGenerator": "CustomSolidGenerator",
    "SmallPetroleumGenerator": "CustomPetroleumGenerator",
    "SmallGasGenerator": "CustomMethaneGenerator",
    "SmallLiquidReservoirDefault": "SmallLiquidReservoirDefault",
    "SmallGasReservoirDefault": "SmallGasReservoirDefault",
}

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
    "SmallLiquidReservoirDefault": "small_liquid_reservoir",
    "SmallGasReservoirDefault": "small_gas_reservoir",
    "MedLiquidReservoir": "medium_Liquid_reservoir",
    "MedGasReservoir": "medium_gas_reservoir",
    "HightechSmallFridge": "simple_techfridge",
    "HightechBigFridge": "blue_advanced_fridge",
    "Chemical_SelectiveArcFurnace": "arc_smelter",
    "HPA_InBox": "hpa_rail_inbox",
    "FlocculationSifter": "flocculation_sifter",
    "EthanolPolymerPress": "ethanol_polymer_press",
    "RadfuelPelletPress": "radfuel_press",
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
    dims = {}
    cs_files = []
    if os.path.isdir(DECOMP):
        for fn in os.listdir(DECOMP):
            if fn.endswith("Config.cs"):
                cs_files.append(os.path.join(DECOMP, fn))
    if os.path.isdir(DECOMP_IR):
        for root_dir, _, files in os.walk(DECOMP_IR):
            for fn in files:
                if fn.endswith("Config.cs"):
                    cs_files.append(os.path.join(root_dir, fn))

    for fp in cs_files:
        txt = open(fp, encoding="utf-8", errors="ignore").read()
        if "IBuildingConfig" not in txt or "CreateBuildingDef" not in txt:
            continue
        m = re.search(r'(?:public\s+(?:const|static)\s+string\s+|static\s+string\s+)?ID\s*=\s*"([^"]+)"', txt)
        bid = m.group(1) if m else None
        if not bid:
            m2 = re.search(r'BuildingTemplates\.CreateBuildingDef\(\s*"([^"]+)"', txt)
            bid = m2.group(1) if m2 else None
        if not bid:
            continue
        # Parse dimensions from BuildingTemplates.CreateBuildingDef(id, w, h, kanim, ...)
        mc = re.search(r"BuildingTemplates\.CreateBuildingDef\((.*?)\);", txt, re.S)
        ka = None
        if mc:
            args = [a.strip() for a in mc.group(1).split(",")]
            if len(args) >= 4:
                def _res_int(tok):
                    if tok.isdigit():
                        return int(tok)
                    mi = re.search(rf"\b{re.escape(tok)}\s*=\s*(\d+)", txt)
                    return int(mi.group(1)) if mi else None
                dw, dh = _res_int(args[1]), _res_int(args[2])
                if dw and dh:
                    dims[bid] = (dw, dh)
                ktok = args[3]
                if ktok.startswith('"') and ktok.endswith('_kanim"'):
                    ka = ktok.strip('"')[:-6]
                else:
                    mk = re.search(rf'\b{re.escape(ktok)}\s*=\s*"([A-Za-z0-9_]+)_kanim"', txt)
                    if mk:
                        ka = mk.group(1)
            if not ka:
                m3 = re.search(r'"([A-Za-z0-9_]+)_kanim"', mc.group(1))
                if m3:
                    ka = m3.group(1)
        if not ka:
            mc2 = re.search(r'CreateBase\w+\([^;]*?"([A-Za-z0-9_]+)_kanim"', txt, re.S)
            if mc2:
                ka = mc2.group(1)
        if not ka:
            for m4 in re.finditer(r'"([A-Za-z0-9_]+)_kanim"', txt):
                cand = m4.group(1)
                if cand.startswith("anim_interacts_") or cand == "door_internal":
                    continue
                ka = cand
                break
        if ka:
            mapping[bid] = ka
    return mapping, dims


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
        items[gid] = (gp, w, h, False)

    # 4. Industrial Revolution MOD buildings from shared/catalog.json
    for b in cat.get("industrialRev", {}).get("buildings", []):
        gid = b.get("machineGroup") or b["id"]
        gp = b.get("gamePrefabId")
        if not gp or gid in items:
            continue
        dm = re.search(r"(\d+)\s*[×xX]\s*(\d+)", b.get("note") or "")
        nw, nh = (int(dm.group(1)), int(dm.group(2))) if dm else (3, 3)
        w, h = geo_sizes.get(gid, geo_sizes.get(b["id"], (nw, nh)))
        items[gid] = (gp, w, h, True)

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


def render_best_raw(bd, tex, els, prefer_vmode=0):
    cands = []
    for vm in (0, 1):
        im, bd_, ar_ = render_raw_frame(bd, tex, els, vmode=vm)
        if im:
            cands.append((bd_, -ar_, 0 if vm == prefer_vmode else 1, vm, im))
    if not cands:
        return None
    cands.sort(key=lambda x: (x[0], x[1], x[2]))
    return cands[0][4]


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


def collect_geyser_sprites():
    """Collect (bp_id, kanim_name, width, height, is_ir, fallback_icon_file) for all geysers & OilWell."""
    # Exact kanims verified against scratch/decomp_latest/GeyserGenericConfig.cs,
    # UnderwaterVentConfig.cs, SmallReefGeyserConfig.cs, OilWellConfig.cs, and IR ModGeysers.cs.
    export_dir = os.path.join(ROOT, "scratch", "ONI_Icons_Export", "all_by_prefab", "geyser")
    specs = [
        ("geyser_cool_steam_vent", "geyser_gas_steam", 2, 4, "GeyserGeneric_steam.png"),
        ("geyser_steam_vent", "geyser_gas_steam_hot", 2, 4, "GeyserGeneric_hot_steam.png"),
        ("geyser_water_geyser", "geyser_liquid_water_hot", 4, 2, "GeyserGeneric_hot_water.png"),
        ("geyser_cool_slush_geyser", "geyser_liquid_water_slush", 4, 2, "GeyserGeneric_slush_water.png"),
        ("geyser_cool_salt_slush_geyser", "geyser_liquid_salt_water_cool_slush", 4, 2, "GeyserGeneric_slush_salt_water.png"),
        ("geyser_polluted_water_vent", "geyser_liquid_water_filthy", 4, 2, "GeyserGeneric_filthy_water.png"),
        ("geyser_salt_water_geyser", "geyser_liquid_salt_water", 4, 2, "GeyserGeneric_salt_water.png"),
        ("geyser_natural_gas_geyser", "geyser_gas_methane", 2, 4, "GeyserGeneric_methane.png"),
        ("geyser_hydrogen_vent", "geyser_gas_hydrogen_hot", 2, 4, "GeyserGeneric_hot_hydrogen.png"),
        ("geyser_chlorine_gas_vent", "geyser_gas_chlorine", 2, 4, "GeyserGeneric_chlorine_gas.png"),
        ("geyser_cool_chlorine_gas_vent", "geyser_gas_chlorine", 2, 4, "GeyserGeneric_chlorine_gas_cool.png"),
        ("geyser_co2_vent", "geyser_gas_co2_hot", 2, 4, "GeyserGeneric_hot_co2.png"),
        ("geyser_co2_geyser", "geyser_liquid_co2", 4, 2, "GeyserGeneric_liquid_co2.png"),
        ("geyser_hot_po2_vent", "geyser_gas_po2_hot", 2, 4, "GeyserGeneric_hot_po2.png"),
        ("geyser_infectious_po2_vent", "geyser_gas_po2_slimy", 2, 4, "GeyserGeneric_slimy_po2.png"),
        ("geyser_leaky_oil_fissure", "geyser_liquid_oil", 4, 2, "GeyserGeneric_oil_drip.png"),
        ("geyser_sulfur_geyser", "geyser_liquid_sulfur", 4, 2, "GeyserGeneric_liquid_sulfur.png"),
        ("geyser_minor_volcano", "geyser_molten_volcano_small", 3, 3, "GeyserGeneric_small_volcano.png"),
        ("geyser_major_volcano", "geyser_molten_volcano_big", 3, 3, "GeyserGeneric_big_volcano.png"),
        ("geyser_copper_volcano", "geyser_molten_copper", 3, 3, "GeyserGeneric_molten_copper.png"),
        ("geyser_iron_volcano", "geyser_molten_iron", 3, 3, "GeyserGeneric_molten_iron.png"),
        ("geyser_gold_volcano", "geyser_molten_gold", 3, 3, "GeyserGeneric_molten_gold.png"),
        ("geyser_aluminum_volcano", "geyser_molten_aluminum", 3, 3, "GeyserGeneric_molten_aluminum.png"),
        ("geyser_cobalt_volcano", "geyser_molten_cobalt", 3, 3, "GeyserGeneric_molten_cobalt.png"),
        ("geyser_tungsten_volcano", "geyser_molten_tungsten", 3, 3, "GeyserGeneric_molten_tungsten.png"),
        ("geyser_niobium_volcano", "geyser_molten_niobium", 3, 3, "GeyserGeneric_molten_niobium.png"),
        ("geyser_nickel_volcano", "geyser_molten_iron", 3, 3, "GeyserGeneric_molten_iron.png"),
        ("geyser_polluted_brine_vent", "geyser_liquid_murkybrine", 4, 2, "GeyserGeneric_murky_brine.png"),
        ("geyser_thermal_gas_fissure", "underwater_vent", 4, 4, None),
        ("geyser_tidal_spring", "geyser_reef", 3, 2, None),
        ("oil_well_deposit", "geyser_side_oil", 4, 2, "OilWell.png"),
        ("metal_volcano", "geyser_molten_copper", 3, 3, "GeyserGeneric_molten_copper.png"),
        ("geyser_ir_liquid_ammonia_geyser", "IR:geyser_ammonia", 4, 2, "GeyserGeneric_AmmoniaGeyser.png"),
        ("geyser_ir_nitrogen_vent", "IR:vent_hot_nitrogen", 2, 4, "GeyserGeneric_NitrogenVent.png"),
        ("geyser_ir_molten_salt_geyser", "IR:geyser_molten_salt", 4, 2, "GeyserGeneric_MoltenSaltGeyser.png"),
        ("geyser_ir_sulfuric_acid_geyser", "IR:geyser_sulfuric_acid", 4, 2, "GeyserGeneric_SourWaterGeyser.png"),
        ("geyser_ir_toxic_slurry_geyser", "IR:geyser_ammonium_water", 4, 2, "GeyserGeneric_AmmoniumWaterGeyser.png"),
        ("geyser_ir_deep_mineral_deposit", "IR:geyser_phosphorus", 3, 3, "GeyserGeneric_PhosphorusGeyser.png"),
    ]
    out = {}
    for bp_id, kname, w, h, fb in specs:
        fb_path = os.path.join(export_dir, fb) if fb else None
        out[bp_id] = (kname, w, h, kname.startswith("IR:"), fb_path)
    return out


def main():
    ir_only = "--ir-only" in sys.argv
    geysers_only = "--geysers-only" in sys.argv
    os.makedirs(OUT_SPRITES, exist_ok=True)
    saved_tiles = [] if (ir_only or geysers_only) else extract_tile_atlases()

    print("Loading ONI game + DLC + IR MOD kanim index...", flush=True)
    idx = E.Index()
    if not ir_only:
        idx.add_game()
    if os.path.isdir(E.IRMOD):
        idx.add_mod()
    print(f"Indexed {len(idx.k)} kanims", flush=True)

    decomp_map, decomp_dims = parse_decomp_kanims()
    items = collect_geyser_sprites() if geysers_only else collect_blueprint_buildings()
    print(f"Total {'geyser/deposit' if geysers_only else 'blueprint building'} entries collected: {len(items)}")

    saved_sprites = {}
    missed = []
    kanim_cache = {}  # kname -> (bd, an, tex)

    def resolve_kanim_key(kname_raw, prefab_raw, prefer_ir=False):
        cands = []
        if kname_raw:
            cands.append(kname_raw)
        cands.append(prefab_raw)
        for cand in cands:
            if not cand:
                continue
            cl = cand.lower()
            cl_norm = re.sub(r"[^a-z0-9]", "", cl)
            # Prefer IR: prefixed keys when prefer_ir=True
            keys_ordered = sorted(
                idx.k.keys(),
                key=lambda k: (0 if (prefer_ir and k.startswith("IR:")) else 1, k),
            )
            for k in keys_ordered:
                bare = k[3:] if k.startswith("IR:") else k
                if bare.lower() == cl:
                    return k
            for k in keys_ordered:
                bare = k[3:] if k.startswith("IR:") else k
                if re.sub(r"[^a-z0-9]", "", bare.lower()) == cl_norm:
                    return k
        return None

    for bp_id, entry in sorted(items.items()):
        fb_path = None
        if len(entry) == 5:
            prefab, w, h, is_ir, fb_path = entry
        elif len(entry) == 4:
            prefab, w, h, is_ir = entry
        else:
            prefab, w, h = entry
            is_ir = False
        if ir_only and not is_ir:
            continue
        if bp_id in saved_tiles:
            continue

        resolved_prefab = IR_PREFAB_ALIASES.get(prefab, prefab)
        if not geysers_only and resolved_prefab in decomp_dims:
            w, h = decomp_dims[resolved_prefab]
        kname_raw = (
            (prefab[3:] if prefab.startswith("IR:") else prefab)
            if geysers_only
            else (
                KANIM_OVERRIDES.get(prefab)
                or KANIM_OVERRIDES.get(resolved_prefab)
                or decomp_map.get(resolved_prefab)
                or decomp_map.get(prefab)
            )
        )
        kname = resolve_kanim_key(kname_raw, resolved_prefab, prefer_ir=is_ir)

        if not kname or kname not in idx.k:
            if geysers_only and fb_path and os.path.isfile(fb_path):
                im = Image.open(fb_path).convert("RGBA")
                bb = im.getbbox()
                if bb:
                    im = im.crop(bb)
                max_w = max(56, min(256, w * 56))
                max_h = max(56, min(256, h * 56))
                scale = min(max_w / im.width, max_h / im.height, 1.0)
                nw = max(1, int(round(im.width * scale)))
                nh = max(1, int(round(im.height * scale)))
                if (nw, nh) != im.size:
                    im = im.resize((nw, nh), Image.LANCZOS)
                im.save(os.path.join(OUT_SPRITES, f"{bp_id}.png"), "PNG")
                saved_sprites[bp_id] = [nw, nh]
                continue
            missed.append((bp_id, prefab, kname_raw))
            continue

        try:
            if kname not in kanim_cache:
                b, a, tex = idx.load(kname)
                kanim_cache[kname] = (kanim.parse_build(b), kanim.parse_anim(a), tex)
            bd, an, tex = kanim_cache[kname]
            pref_list = (
                ["inactive", "off", "idle", "idle_loop", "ui"]
                if geysers_only
                else ANIM_PREF_WORLD
            )
            pick = next(
                (n for n in pref_list if n in an and an[n] and an[n][0][1]), None
            )
            if not pick:
                pick = next((n for n, fr in an.items() if fr and fr[0][1]), None)
            if not pick:
                missed.append((bp_id, prefab, f"{kname}:no_anim"))
                continue

            im = render_best_raw(bd, tex, an[pick][0][1], prefer_vmode=1 if kname.startswith("IR:") else 0)
            if not im:
                missed.append((bp_id, prefab, f"{kname}:empty_frame"))
                continue

            if bp_id == "geyser_nickel_volcano":
                r, g, b_, a_ = im.split()
                r = r.point(lambda v: int(min(255, v * 0.86)))
                g = g.point(lambda v: int(min(255, v * 1.05)))
                b_ = b_.point(lambda v: int(min(255, v * 0.98)))
                im = Image.merge("RGBA", (r, g, b_, a_))

            # Scale keeping exact real aspect ratio (~56px/tile, capped 256px max side for tall/wide IR machines)
            max_w = max(56, min(256, w * 56))
            max_h = max(56, min(256, h * 56))
            scale = min(max_w / im.width, max_h / im.height, 1.0)
            if im.width * scale < 44 and im.height * scale < 44:
                scale = min(max_w / im.width, max_h / im.height)
            nw = max(1, int(round(im.width * scale)))
            nh = max(1, int(round(im.height * scale)))
            if (nw, nh) != im.size:
                im = im.resize((nw, nh), Image.LANCZOS)

            out_path = os.path.join(OUT_SPRITES, f"{bp_id}.png")
            im.save(out_path, "PNG")
            saved_sprites[bp_id] = [nw, nh]
        except Exception as exc:
            missed.append((bp_id, prefab, f"{kname}:err={exc}"))

    if not ir_only and not geysers_only:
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
    print(f"Saved {len(saved_sprites)} real-frame sprites ({sz_sprites / 1024:.1f} KB)")
    print(f"Missed ({len(missed)}):")
    for m in missed[:40]:
        print(" ", m)


if __name__ == "__main__":
    main()
