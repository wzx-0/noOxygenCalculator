import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Droplets,
  LayoutGrid,
  PanelLeft,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import {
  BLUEPRINT_CATEGORY_META,
  CONDUIT_VARIANTS_BY_LAYER,
  CONDUIT_VARIANT_SPECS,
  VANILLA_PLANORDER_INDEX,
  getBlueprintGasMaterials,
  getBlueprintLiquidMaterials,
  getGasVisualStyle,
  getLiquidVisualStyle,
} from '../../data/blueprintCatalog';
import { CRITTERS } from '../../data/critters';
import { WIKI_PLANTS } from '../../data/plants';
import type {
  BlueprintBuildingDef,
  BlueprintCategory,
  BlueprintPaletteShortcutItem,
  ConduitLayerType,
  ConduitVariantId,
  LiquidFillLevel,
} from '../../types/blueprint';
import type { DlcId } from '../../types/oni';
import type { BlueprintPendingChecklistItem } from '../../utils/blueprint/workbenchSync';
import {
  HANGING_ONLY_PLANT_IDS,
  getPlantFootprint,
} from '../../utils/blueprint/plantRegistry';
import rawBpAtlasMap from '../../../shared/runtime/bp-atlas-map.json';
import { EntityIcon } from '../EntityIcon';
import { NumericInput } from '../NumericInput';

const BP_STRUCT_ATLAS = rawBpAtlasMap as unknown as {
  structSheet: { url: string; w: number; h: number; cellPx: number };
  conduits: Record<string, [number, number]>;
};

export type LiquidLockStampKind = 't_lock' | 'step_lock';

const HANGING_PLANT_IDS = HANGING_ONLY_PLANT_IDS;

export function getPaletteShortcutKey(item: BlueprintPaletteShortcutItem): string {
  switch (item.kind) {
    case 'building':
      return `b:${item.defId}`;
    case 'conduit':
      return `c:${item.variant}`;
    case 'liquid':
      return `l:${item.materialId}`;
    case 'gas':
      return `g:${item.materialId}`;
  }
}

interface BlueprintPaletteProps {
  catalog: BlueprintBuildingDef[];
  enabledDlcs: DlcId[];
  activeCategory: BlueprintCategory;
  onChangeCategory: (cat: BlueprintCategory) => void;
  selectedDefId: string | null;
  onSelectBuilding: (def: BlueprintBuildingDef) => void;
  selectedConduitVariant: ConduitVariantId | null;
  onSelectConduit: (variant: ConduitVariantId, layer: ConduitLayerType) => void;
  selectedLiquidMaterialId: string;
  selectedLiquidMassKg: number;
  selectedLiquidFillLevel: LiquidFillLevel;
  isLiquidToolActive: boolean;
  onSelectLiquidBrush: (materialId: string, massKg: number, fillLevel: LiquidFillLevel) => void;
  onTriggerLiquidStamp: (kind: LiquidLockStampKind) => void;
  selectedGasMaterialId: string;
  selectedGasMassKg: number;
  isGasToolActive: boolean;
  onSelectGasBrush: (materialId: string, massKg: number) => void;
  selectedPlantId: string | null;
  plantWildMode?: boolean;
  onTogglePlantWildMode?: (wild: boolean) => void;
  onSelectPlant: (plantId: string, hanging: boolean) => void;
  selectedCritterId: string | null;
  onSelectCritter: (critterId: string) => void;
  pendingChecklist: BlueprintPendingChecklistItem[];
  linkedModuleName?: string | null;
  workbenchDiffCount?: number;
  onOpenCalcSync?: () => void;
  onJumpSelectChecklistDef: (defId: string) => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  favorites?: BlueprintPaletteShortcutItem[];
  recents?: BlueprintPaletteShortcutItem[];
  onToggleFavorite?: (item: BlueprintPaletteShortcutItem) => void;
  onActivateShortcut?: (item: BlueprintPaletteShortcutItem) => void;
  autoPlaceNeutronium?: boolean;
  onToggleAutoPlaceNeutronium?: (next: boolean) => void;
  showGeyserSpouts?: boolean;
  onToggleShowGeyserSpouts?: (next: boolean) => void;
  layoutMode?: 'sidebar' | 'vanilla';
  onChangeLayoutMode?: (mode: 'sidebar' | 'vanilla') => void;
  /** Rendered directly to the right of the 3×3 grid panel in vanilla layout mode */
  vanillaDetailNode?: React.ReactNode;
  vanillaPanelSize?: {
    width: number;
    gridHeight: number;
    checklistHeight: number;
    recentsHeight: number;
  };
  onChangeVanillaPanelSize?: (next: {
    width: number;
    gridHeight: number;
    checklistHeight: number;
    recentsHeight: number;
  }) => void;
}


/** Colloquial Chinese & English aliases so beginners find core buildings naturally */
const SEARCH_ALIASES: Record<string, string[]> = {
  auto_sweeper: ['运载器', '清扫器', '机械臂', '自动施肥', '搬运', 'sweeper'],
  conveyor_loader: ['运载器', '装载器', '装货器', '运送', 'loader'],
  conveyor_chute: ['运载器', '滑槽', '排口', '轨道口', 'chute'],
  conveyor_receptacle: ['运载器', '存放器', '卸货器', 'receptacle'],
  storage_bin: ['储物箱', '箱子', '存泥土', '仓库', 'storage'],
  smart_storage_bin: ['智能储物箱', '储物箱', '箱子'],
  farm_tile: ['农耕砖', '农田砖', '种植砖', '土培', 'farm'],
  hydroponic_tile: ['农耕砖', '农田砖', '水培', '灌溉砖', 'hydroponic'],
  planter_box: ['农耕', '花盆', '种植'],
  pneumatic_door: ['门', '水门', '普通门', '动物门', 'door'],
  manual_airlock: ['门', '水门', '气闸', '手动门', 'airlock'],
  mechanized_airlock: ['门', '自动门', '机械门', '气闸'],
  thermo_aquatuner: ['液冷', '液冷机', '冷却机', '温控', 'aquatuner'],
  liquid_tepidizer: ['加热棒', '加热器', '温控', 'tepidizer'],
  space_heater: ['加热器', '暖气', '温控'],
  liquid_pump: ['抽水泵', '抽水', '水泵', '液体泵', '液泵', 'pump'],
  mini_liquid_pump: ['迷你水泵', '迷你液体泵', '迷你液泵', '小水泵', '小液泵'],
  gas_pump: ['抽气泵', '抽气', '气泵', '气体泵', 'pump'],
  mini_gas_pump: ['迷你气泵', '迷你气体泵', '小气泵'],
  gas_valve: ['气体节流阀', '气体节流器', '节流阀', '节流器', '调气阀', '机械过滤'],
  liquid_valve: ['液体节流阀', '液体节流器', '节流阀', '节流器', '调液阀', '控流阀'],
  liquid_limit_valve: ['液体计量阀', '计量阀', '限量阀', '节流'],
  gas_limit_valve: ['气体计量阀', '计量阀', '限量阀', '节流'],
  solid_limit_valve: ['轨道计量阀', '固体计量阀', '计量阀', '限量阀'],
  gas_filter: ['气筛', '气体过滤器', '过滤气'],
  liquid_filter: ['液筛', '液体过滤器', '过滤液'],
  solid_filter: ['固筛', '固体过滤器', '轨道筛选'],
  electrolyzer: ['制氧', '电解水', '高压制氧', 'electrolyzer'],
  hydrogen_generator: ['氢发', '氢气发电', '发电机'],
  smart_battery: ['电池', '智电', '储能'],
  thermo_sensor: ['温感', '温度开关', '温控传感器'],
  liquid_pipe_temp_sensor: ['液温传感器', '管道温感', '水温传感器'],
  atmo_sensor: ['气压', '气感', '气压开关'],
  hydro_sensor: ['液压', '水压', '液压开关'],
  critter_sensor: ['动物传感器', '小动物计数', '畜牧传感器'],
  timer_sensor: ['定时器', '计时器', '周期传感器'],
  buffer_gate: ['缓冲', '延时门'],
  filter_gate: ['过滤', '延时门'],
  logic_switch: ['开关', '自动化开关', '手动开关'],
  steam_turbine: ['蒸汽机', '汽轮机', '发电', 'turbine'],
  power_transformer: ['变压器', '大变', '供电'],
  power_transformer_small: ['小变', '变压器', '供电'],
  polymer_press: ['塑料', '压塑', '塑料机', '石油制塑料', 'polymer', 'plastic'],
  oil_refinery: ['分馏', '石化', '焦油', '精炼', '原油', '石油', 'refinery'],
  liquid_reservoir: ['储罐', '液罐', '油罐', '储液', 'reservoir', 'tank'],
  gas_reservoir: ['储罐', '气罐', '储气', 'reservoir', 'tank'],
  ir_small_liquid_reservoir: ['储罐', '液罐', '油罐', '小液罐', 'reservoir', 'tank'],
  ir_small_gas_reservoir: ['储罐', '气罐', '小气罐', 'reservoir', 'tank'],
  ir_large_liquid_reservoir: ['储罐', '液罐', '油罐', '中液罐', 'reservoir', 'tank'],
  ir_large_gas_reservoir: ['储罐', '气罐', '中气罐', 'reservoir', 'tank'],
  ir_oil_cracker: ['分馏', '石化', '焦油', '精炼', '裂解', '原油', '石油', '工业革命'],
  ir_crude_oil_refinery_staged: ['分馏', '石化', '焦油', '精炼', '多级', '原油', '石油', '工业革命'],
  ir_naphtha_reformer: ['分馏', '石化', '重整', '石脑油', '石油', '工业革命'],
  ir_raw_gas_refinery: ['石化', '脱硫', '高硫', '天然气', '工业革命'],
  ir_bioplastic_extruder: ['塑料', '石化', '生物塑料', '工业革命'],
  ir_custom_petroleum_generator: ['燃油', '石油发电', '发电', '工业革命'],
  geyser_cool_steam_vent: ['低温蒸汽', '小蒸汽', '水泉', 'steam'],
  geyser_steam_vent: ['高温蒸汽', '大蒸汽', 'steam'],
  geyser_water_geyser: ['清水泉', '热水泉', '水泉', 'water'],
  geyser_cool_slush_geyser: ['低温泥浆', '冷污水', '冷污泉', 'slush'],
  geyser_cool_salt_slush_geyser: ['低温盐泥', '冷浓盐', '盐泥泉', 'brine'],
  geyser_polluted_water_vent: ['污水泉', '污染水泉', 'pwater'],
  geyser_salt_water_geyser: ['盐水泉', 'salt'],
  geyser_natural_gas_geyser: ['天然气', '甲烷', 'methane'],
  geyser_hydrogen_vent: ['氢气喷孔', '氢泉', 'hydrogen'],
  geyser_copper_volcano: ['铜火山', '铜火', 'copper'],
  geyser_iron_volcano: ['铁火山', '铁火', 'iron'],
  geyser_gold_volcano: ['金火山', '金火', 'gold'],
  geyser_aluminum_volcano: ['铝火山', '铝火', 'aluminum'],
  geyser_cobalt_volcano: ['钴火山', '钴火', 'cobalt'],
  geyser_tungsten_volcano: ['钨火山', '钨火', 'tungsten'],
  geyser_niobium_volcano: ['铌火山', '铌火', 'niobium'],
  geyser_nickel_volcano: ['镍火山', '镍火', 'nickel'],
  oil_well_deposit: ['储油石', '油井', '油田', 'oilwell'],
  geyser_thermal_gas_fissure: ['深海热气', '热气裂缝', '天然气', '甲烷', '硫', '硫磺', '水生', 'underwater'],
  geyser_tidal_spring: ['潮汐泉', 'reef'],
  geyser_ir_phosphorus_geyser: ['液磷', '液态磷', '磷泉', 'phosphorus', '工业革命'],
  geyser_ir_hot_mercury_gas_vent: ['汞气', '汞蒸气', '水银', 'mercury', '工业革命'],
  geyser_ir_raw_gas_vent: ['原料天然气', '未精炼天然气', '天然气', 'rawgas', '工业革命'],
  geyser_ir_sulfuric_acid_geyser: ['酸水', '含硫污水', 'sourwater', '工业革命'],
  geyser_ir_toxic_slurry_geyser: ['氨水', 'ammonium', '工业革命'],
  geyser_ir_nitrogen_vent: ['氮气', '高温氮气', 'nitrogen', '工业革命'],
};

/** Colloquial aliases for conduits/wires/pipes so searching "自动化线"/"电线"/"水管"/"轨道" hits the wire first */
const CONDUIT_SEARCH_ALIASES: Partial<Record<ConduitVariantId, string[]>> = {
  logic_wire: ['自动化线', '信号线', '自控线', '逻辑线', '红绿线'],
  logic_ribbon: ['自动化排线', '信号排线', '自控排线', '四线排线', '排线'],
  wire_1kw: ['电线', '导线', '普通电线', '1kw电线', '1kw'],
  wire_2kw: ['电线', '导线', '导电线', '2kw电线', '2kw'],
  wire_4kw_insulated: ['电线', '4kw电线', '4kw', '绝缘电线', '橡胶线'],
  heavi_20kw: ['电线', '粗电线', '高压线', '20kw', '高负荷导线'],
  heavi_50kw: ['电线', '粗电线', '高压导线', '50kw', '高负荷导电线'],
  liquid_pipe: ['水管', '液管', '液体管', '普通水管'],
  insulated_liquid_pipe: ['隔热水管', '保温水管', '隔热液管'],
  radiant_liquid_pipe: ['导热水管', '散热水管', '导热液管'],
  hp_liquid_pipe: ['高压水管', '高压液管', '高压液体管', '工业革命'],
  hp_radiant_liquid_pipe: ['高压导热水管', '高压导热液管', '高压散热水管', '工业革命'],
  gas_pipe: ['气管', '气体管', '普通气管'],
  insulated_gas_pipe: ['隔热气管', '保温气管'],
  radiant_gas_pipe: ['导热气管', '散热气管'],
  hp_gas_pipe: ['高压气管', '高压气体管', '工业革命'],
  hp_radiant_gas_pipe: ['高压导热气管', '高压散热气管', '工业革命'],
  conveyor_rail: ['轨道', '运输轨道', '传送带'],
  logistic_rail: ['轨道', '物流轨道', '轻型轨道', '工业革命'],
  hpa_solid_rail: ['轨道', '重型轨道', '高压轨道', '工业革命'],
  hpa_solid_rail_insulated: ['轨道', '隔热重型轨道', '隔热重轨', '重型轨道', '工业革命'],
};

/** Priority order for frequently used buildings inside busy categories (e.g. 物流) */
const CATEGORY_PRIORITY_ORDER: Partial<Record<BlueprintCategory, string[]>> = {
  shipping: [
    'auto_sweeper',
    'conveyor_loader',
    'conveyor_chute',
    'storage_bin',
    'smart_storage_bin',
    'conveyor_bridge',
    'conveyor_receptacle',
    'solid_filter',
    'solid_limit_valve',
    'auto_dispenser',
  ],
  ranching_farm: [
    'farm_tile',
    'hydroponic_tile',
    'planter_box',
    'farm_station',
    'grooming_station',
    'critter_drop_off',
    'critter_pickup',
    'critter_feeder',
  ],
};

const CATEGORY_TO_CONDUIT_LAYER: Partial<Record<BlueprintCategory, ConduitLayerType>> = {
  plumbing: 'liquid',
  ventilation: 'gas',
  power: 'power',
  automation: 'automation',
  shipping: 'conveyor',
};

const BUILD_RULE_LABEL: Record<string, string> = {
  OnFloor: '落地',
  OnCeiling: '吊顶',
  OnWall: '贴墙',
  OnBackWall: '背景墙',
  Tile: '砖块/门',
  Backwall: '背景',
  Anywhere: '任意',
  InCorner: '角落',
  OnFloorOrWall: '地/墙',
  OnFoundationRotatable: '贴地/墙',
  BuildingAttachPoint: '附着点',
  NotInTiles: '非实心格',
  Conduit: '管线',
  WireBridge: '电线桥',
  LogicBridge: '信号桥',
  HighWattBridgeTile: '接合板',
  WallFloor: '靠墙落地',
  NoLiquidConduitAtOrigin: '导热桥',
  OnFloorOrBuildingAttachPoint: '地/堆叠',
  OnRocketEnvelope: '火箭舱壁',
};

const LIQUID_MASS_PRESETS: Array<{ label: string; massKg: number; fillLevel: LiquidFillLevel }> = [
  { label: '滴液水门 30g', massKg: 0.03, fillLevel: 'drop' },
  { label: '门封 300kg', massKg: 300, fillLevel: 'half' },
  { label: '满格液池 1t', massKg: 1000, fillLevel: 'full' },
];

const GAS_MASS_PRESETS: Array<{ label: string; massKg: number }> = [
  { label: '500g', massKg: 0.5 },
  { label: '1.8kg', massKg: 1.8 },
  { label: '2kg', massKg: 2 },
  { label: '20kg', massKg: 20 },
];

function getConduitThumbStyle(variant: ConduitVariantId, thumbPx = 28): React.CSSProperties | undefined {
  const pos = BP_STRUCT_ATLAS.conduits[variant];
  if (!pos) return undefined;
  const ss = BP_STRUCT_ATLAS.structSheet;
  const scale = thumbPx / ss.cellPx;
  return {
    backgroundImage: `url(./${ss.url.replace(/^\/+/, '')})`,
    backgroundSize: `${ss.w * scale}px ${ss.h * scale}px`,
    backgroundPosition: `${-(pos[0] + 2 * ss.cellPx) * scale}px ${-(pos[1] + 2 * ss.cellPx) * scale}px`,
    backgroundRepeat: 'no-repeat',
  };
}

export const BlueprintPalette: React.FC<BlueprintPaletteProps> = ({
  catalog,
  enabledDlcs,
  activeCategory,
  onChangeCategory,
  selectedDefId,
  onSelectBuilding,
  selectedConduitVariant,
  onSelectConduit,
  selectedLiquidMaterialId,
  selectedLiquidMassKg,
  selectedLiquidFillLevel,
  isLiquidToolActive,
  onSelectLiquidBrush,
  onTriggerLiquidStamp,
  selectedGasMaterialId,
  selectedGasMassKg,
  isGasToolActive,
  onSelectGasBrush,
  selectedPlantId,
  plantWildMode = false,
  onTogglePlantWildMode,
  onSelectPlant,
  selectedCritterId,
  onSelectCritter,
  pendingChecklist,
  linkedModuleName,
  workbenchDiffCount = 0,
  onOpenCalcSync,
  onJumpSelectChecklistDef,
  searchInputRef,
  favorites = [],
  recents = [],
  onToggleFavorite,
  onActivateShortcut,
  autoPlaceNeutronium = true,
  onToggleAutoPlaceNeutronium,
  showGeyserSpouts = true,
  onToggleShowGeyserSpouts,
  layoutMode = 'sidebar',
  onChangeLayoutMode,
  vanillaDetailNode,
  vanillaPanelSize,
  onChangeVanillaPanelSize,
}) => {
  const DEFAULT_VANILLA_SIZE = {
    width: 376,
    gridHeight: 296,
    checklistHeight: 144,
    recentsHeight: 168,
  };
  const clampVanillaSize = (s: {
    width: number;
    gridHeight: number;
    checklistHeight: number;
    recentsHeight: number;
  }) => ({
    width: Math.max(280, Math.min(760, Math.round(s.width))),
    gridHeight: Math.max(140, Math.min(620, Math.round(s.gridHeight))),
    checklistHeight: Math.max(72, Math.min(380, Math.round(s.checklistHeight))),
    recentsHeight: Math.max(80, Math.min(400, Math.round(s.recentsHeight))),
  });
  const [localVanillaSize, setLocalVanillaSize] = useState(
    () => vanillaPanelSize ?? DEFAULT_VANILLA_SIZE,
  );
  useEffect(() => {
    if (vanillaPanelSize) setLocalVanillaSize(vanillaPanelSize);
  }, [
    vanillaPanelSize?.width,
    vanillaPanelSize?.gridHeight,
    vanillaPanelSize?.checklistHeight,
    vanillaPanelSize?.recentsHeight,
  ]);

  const startVanillaResize = (
    e: React.PointerEvent,
    axes: { w?: boolean; gridH?: boolean; checkH?: boolean; recentsH?: boolean },
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const origin = { ...localVanillaSize };
    let latest = origin;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = startY - ev.clientY; // anchored bottom-left, dragging up increases height
      latest = clampVanillaSize({
        width: axes.w ? origin.width + dx : origin.width,
        gridHeight: axes.gridH ? origin.gridHeight + dy : origin.gridHeight,
        checklistHeight: axes.checkH ? origin.checklistHeight + dy : origin.checklistHeight,
        recentsHeight: axes.recentsH ? origin.recentsHeight + dy : origin.recentsHeight,
      });
      setLocalVanillaSize(latest);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      onChangeVanillaPanelSize?.(latest);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const resetVanillaSize = (part: 'w' | 'gridH' | 'checkH' | 'recentsH' | 'all') => {
    const next = {
      width: part === 'w' || part === 'all' ? DEFAULT_VANILLA_SIZE.width : localVanillaSize.width,
      gridHeight:
        part === 'gridH' || part === 'all' ? DEFAULT_VANILLA_SIZE.gridHeight : localVanillaSize.gridHeight,
      checklistHeight:
        part === 'checkH' || part === 'all'
          ? DEFAULT_VANILLA_SIZE.checklistHeight
          : localVanillaSize.checklistHeight,
      recentsHeight:
        part === 'recentsH' || part === 'all'
          ? DEFAULT_VANILLA_SIZE.recentsHeight
          : localVanillaSize.recentsHeight,
    };
    setLocalVanillaSize(next);
    onChangeVanillaPanelSize?.(next);
  };

  const [vanillaOpen, setVanillaOpen] = useState(true);
  const [query, setQuery] = useState('');
  const [showChecklist, setShowChecklist] = useState(true);
  const [showVanillaRecents, setShowVanillaRecents] = useState(true);
  const [ranchSubTab, setRanchSubTab] = useState<'buildings' | 'plants' | 'critters'>('buildings');
  const [fluidSubTab, setFluidSubTab] = useState<'liquid' | 'gas'>('liquid');

  // Auto-sync ranching_farm sub-tab when a plant or critter is selected via checklist or canvas
  useEffect(() => {
    if (activeCategory !== 'ranching_farm') return;
    if (selectedPlantId) {
      setRanchSubTab('plants');
    } else if (selectedCritterId) {
      setRanchSubTab('critters');
    } else if (selectedDefId) {
      setRanchSubTab('buildings');
    }
  }, [activeCategory, selectedPlantId, selectedCritterId, selectedDefId]);
  const [quickTab, setQuickTab] = useState<'recents' | 'favorites'>('recents');
  const [quickCollapsed, setQuickCollapsed] = useState(false);
  const [categoriesCollapsed, setCategoriesCollapsed] = useState(false);
  const [highlightedSearchIdx, setHighlightedSearchIdx] = useState(0);

  const enabledDlcSet = useMemo(() => new Set(enabledDlcs), [enabledDlcs]);
  const catalogMap = useMemo(() => {
    const map: Record<string, BlueprintBuildingDef> = {};
    for (const def of catalog) map[def.id] = def;
    return map;
  }, [catalog]);
  const liquids = useMemo(() => getBlueprintLiquidMaterials(enabledDlcs), [enabledDlcs]);
  const gases = useMemo(() => getBlueprintGasMaterials(enabledDlcs), [enabledDlcs]);
  const liquidMap = useMemo(() => {
    const map: Record<string, (typeof liquids)[number]> = {};
    for (const m of liquids) map[m.id] = m;
    return map;
  }, [liquids]);
  const gasMap = useMemo(() => {
    const map: Record<string, (typeof gases)[number]> = {};
    for (const m of gases) map[m.id] = m;
    return map;
  }, [gases]);

  const favoriteKeys = useMemo(() => {
    const s = new Set<string>();
    for (const item of favorites) s.add(getPaletteShortcutKey(item));
    return s;
  }, [favorites]);

  const trimmedQuery = query.trim();

  const filteredGases = useMemo(() => {
    const q = trimmedQuery.toLowerCase();
    if (!q) return gases;
    return gases.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.enName.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q),
    );
  }, [gases, trimmedQuery]);

  const filteredPlants = useMemo(() => {
    const q = trimmedQuery.toLowerCase();
    return WIKI_PLANTS.filter(
      (p) =>
        enabledDlcSet.has(p.dlc) &&
        (!q ||
          p.name.toLowerCase().includes(q) ||
          p.enName.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q)),
    );
  }, [enabledDlcSet, trimmedQuery]);

  const filteredCritters = useMemo(() => {
    const q = trimmedQuery.toLowerCase();
    return CRITTERS.filter(
      (c) =>
        enabledDlcSet.has(c.dlc) &&
        (!q ||
          c.name.toLowerCase().includes(q) ||
          c.enName.toLowerCase().includes(q) ||
          c.id.toLowerCase().includes(q)),
    );
  }, [enabledDlcSet, trimmedQuery]);

  const filteredBuildings = useMemo(() => {
    const q = trimmedQuery.toLowerCase();
    if (q) {
      if (q === '工业革命' || q === 'mod' || q === '模组') {
        return catalog.filter((d) => d.dlc === 'industrial_rev');
      }
      return catalog.filter((d) => {
        if (
          d.name.toLowerCase().includes(q) ||
          d.enName.toLowerCase().includes(q) ||
          d.id.toLowerCase().includes(q) ||
          (d.gamePrefabId && d.gamePrefabId.toLowerCase().includes(q)) ||
          (d.dlc === 'industrial_rev' && ('工业革命'.includes(q) || 'industrial'.includes(q)))
        ) {
          return true;
        }
        const aliases = SEARCH_ALIASES[d.id];
        return Boolean(
          aliases &&
            aliases.some((a) => {
              const lower = a.toLowerCase();
              return lower.includes(q) || (lower.length >= 2 && q.includes(lower));
            }),
        );
      });
    }
    const list = catalog.filter((d) => d.category === activeCategory);
    return [...list].sort((a, b) => {
      const ra = a.gamePrefabId ? (VANILLA_PLANORDER_INDEX[a.gamePrefabId] ?? 9999) : 9999;
      const rb = b.gamePrefabId ? (VANILLA_PLANORDER_INDEX[b.gamePrefabId] ?? 9999) : 9999;
      if (ra !== rb) return ra - rb;
      return 0;
    });
  }, [catalog, activeCategory, trimmedQuery]);

  const filteredLiquids = useMemo(() => {
    const q = trimmedQuery.toLowerCase();
    if (!q) return liquids;
    return liquids.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.enName.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q),
    );
  }, [liquids, trimmedQuery]);

  const conduitLayerForCat = CATEGORY_TO_CONDUIT_LAYER[activeCategory];
  const conduitVariants = useMemo(() => {
    const allowedDlcs = enabledDlcs ? new Set<DlcId>(['base', ...enabledDlcs]) : null;
    const isAllowed = (v: (typeof CONDUIT_VARIANT_SPECS)[ConduitVariantId]) =>
      !allowedDlcs || allowedDlcs.has(v.dlc);
    if (trimmedQuery) {
      const q = trimmedQuery.toLowerCase();
      return Object.values(CONDUIT_VARIANT_SPECS).filter((v) => {
        if (!isAllowed(v)) return false;
        if (
          v.name.toLowerCase().includes(q) ||
          v.enName.toLowerCase().includes(q) ||
          v.shortName.toLowerCase().includes(q)
        ) {
          return true;
        }
        const aliases = CONDUIT_SEARCH_ALIASES[v.id];
        return Boolean(
          aliases &&
            aliases.some((a) => {
              const lower = a.toLowerCase();
              return lower.includes(q) || (lower.length >= 2 && q.includes(lower));
            }),
        );
      });
    }
    if (!conduitLayerForCat) return [];
    return CONDUIT_VARIANTS_BY_LAYER[conduitLayerForCat]
      .map((id) => CONDUIT_VARIANT_SPECS[id])
      .filter(isAllowed);
  }, [conduitLayerForCat, trimmedQuery, enabledDlcs]);

  // Flat search result list for ArrowUp / ArrowDown / Enter keyboard navigation
  const searchEntries = useMemo(() => {
    if (!trimmedQuery) return [];
    const list: Array<{ key: string; activate: () => void }> = [];
    for (const spec of conduitVariants) {
      list.push({
        key: `conduit:${spec.id}`,
        activate: () => onSelectConduit(spec.id, spec.layer),
      });
    }
    for (const def of filteredBuildings) {
      list.push({
        key: `building:${def.id}`,
        activate: () => onSelectBuilding(def),
      });
    }
    for (const m of filteredLiquids) {
      list.push({
        key: `liquid:${m.id}`,
        activate: () => onSelectLiquidBrush(m.id, selectedLiquidMassKg, selectedLiquidFillLevel),
      });
    }
    for (const m of filteredGases) {
      list.push({
        key: `gas:${m.id}`,
        activate: () => onSelectGasBrush(m.id, selectedGasMassKg),
      });
    }
    for (const p of filteredPlants) {
      const isHanging = HANGING_PLANT_IDS.has(p.id);
      list.push({
        key: `plant:${p.id}`,
        activate: () => onSelectPlant(p.id, isHanging),
      });
    }
    for (const c of filteredCritters) {
      list.push({
        key: `critter:${c.id}`,
        activate: () => onSelectCritter(c.id),
      });
    }
    return list;
  }, [
    trimmedQuery,
    conduitVariants,
    filteredBuildings,
    filteredLiquids,
    filteredGases,
    filteredPlants,
    filteredCritters,
    onSelectConduit,
    onSelectBuilding,
    onSelectLiquidBrush,
    selectedLiquidMassKg,
    selectedLiquidFillLevel,
    onSelectGasBrush,
    selectedGasMassKg,
    onSelectPlant,
    onSelectCritter,
  ]);

  useEffect(() => {
    setHighlightedSearchIdx(0);
  }, [trimmedQuery]);

  const highlightedKey = trimmedQuery ? searchEntries[highlightedSearchIdx]?.key ?? null : null;

  const remainingTotal = pendingChecklist.reduce((s, i) => s + i.remainingCount, 0);

  const validRecents = useMemo(
    () =>
      recents.filter((item) => {
        if (item.kind === 'building') return Boolean(catalogMap[item.defId]);
        if (item.kind === 'conduit') return Boolean(CONDUIT_VARIANT_SPECS[item.variant]);
        if (item.kind === 'liquid') return Boolean(liquidMap[item.materialId]);
        if (item.kind === 'gas') return Boolean(gasMap[item.materialId]);
        return false;
      }),
    [recents, catalogMap, liquidMap, gasMap],
  );

  const validFavorites = useMemo(
    () =>
      favorites.filter((item) => {
        if (item.kind === 'building') return Boolean(catalogMap[item.defId]);
        if (item.kind === 'conduit') return Boolean(CONDUIT_VARIANT_SPECS[item.variant]);
        if (item.kind === 'liquid') return Boolean(liquidMap[item.materialId]);
        if (item.kind === 'gas') return Boolean(gasMap[item.materialId]);
        return false;
      }),
    [favorites, catalogMap, liquidMap, gasMap],
  );

  const visibleQuickItems = quickTab === 'favorites' ? validFavorites : validRecents;

  const hasQuickItems = favorites.length > 0 || recents.length > 0;

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setQuery('');
      e.currentTarget.blur();
      return;
    }
    if (!trimmedQuery || searchEntries.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedSearchIdx((prev) => (prev + 1) % searchEntries.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedSearchIdx((prev) => (prev - 1 + searchEntries.length) % searchEntries.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = searchEntries[highlightedSearchIdx] || searchEntries[0];
      if (target) {
        target.activate();
        e.currentTarget.blur();
      }
    }
  };

  const renderQuickChip = (item: BlueprintPaletteShortcutItem) => {
    const key = getPaletteShortcutKey(item);
    let label = '';
    let isActive = false;
    let leading: React.ReactNode = null;

    if (item.kind === 'building') {
      const def = catalogMap[item.defId];
      if (!def) return null;
      label = def.name;
      isActive = selectedDefId === def.id && !selectedConduitVariant && !isLiquidToolActive && !isGasToolActive;
      leading = (
        <EntityIcon
          category={def.geyserId ? 'geyser' : 'building'}
          entityId={def.geyserId || def.id}
          iconKey={def.iconKey}
          name={def.name}
          size={20}
        />
      );
    } else if (item.kind === 'conduit') {
      const spec = CONDUIT_VARIANT_SPECS[item.variant];
      if (!spec) return null;
      label = spec.shortName || spec.name;
      isActive = selectedConduitVariant === spec.id;
      leading = (
        <span
          aria-hidden="true"
          className="w-[18px] h-[18px] rounded shrink-0 border border-oni-border/60 bg-oni-bg"
          style={getConduitThumbStyle(spec.id, 18)}
        />
      );
    } else if (item.kind === 'liquid') {
      const m = liquidMap[item.materialId];
      if (!m) return null;
      const style = getLiquidVisualStyle(m.id);
      label = m.name;
      isActive = isLiquidToolActive && selectedLiquidMaterialId === m.id;
      leading = (
        <span
          className="w-3.5 h-3.5 rounded shrink-0 border border-white/30"
          style={{ background: `linear-gradient(180deg, ${style.surface} 0%, ${style.fill} 45%)` }}
        />
      );
    } else {
      const m = gasMap[item.materialId];
      if (!m) return null;
      const style = getGasVisualStyle(m.id);
      label = m.name;
      isActive = isGasToolActive && selectedGasMaterialId === m.id;
      leading = (
        <span
          className="w-3.5 h-3.5 rounded shrink-0 border"
          style={{ backgroundColor: style.fill, borderColor: style.stroke }}
        />
      );
    }

    return (
      <div
        key={key}
        className={`group flex items-center gap-1 rounded border transition-colors ${
          isActive
            ? 'bg-oni-oxygen/12 border-oni-oxygen/60 text-oni-text-strong'
            : 'bg-oni-bg/60 border-oni-border/70 hover:bg-oni-surface-hover text-oni-text-body'
        }`}
      >
        <button
          type="button"
          onClick={() => onActivateShortcut?.(item)}
          title={label}
          className="flex-1 min-w-0 flex items-center gap-1.5 px-1.5 py-1 text-left"
        >
          {leading}
          <span className="text-[11px] truncate">{label}</span>
        </button>
        {quickTab === 'favorites' && onToggleFavorite && (
          <button
            type="button"
            title="取消收藏"
            onClick={() => onToggleFavorite(item)}
            className="pr-1 text-oni-power opacity-70 hover:opacity-100 shrink-0"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>
    );
  };

  const renderFavoriteStar = (item: BlueprintPaletteShortcutItem) => {
    if (!onToggleFavorite) return null;
    const starred = favoriteKeys.has(getPaletteShortcutKey(item));
    return (
      <button
        type="button"
        title={starred ? '取消收藏' : '加入收藏'}
        onClick={() => onToggleFavorite(item)}
        className={`p-1.5 rounded transition-opacity shrink-0 ${
          starred
            ? 'text-oni-power opacity-100'
            : 'text-oni-text-subtle opacity-0 group-hover:opacity-80 hover:opacity-100 hover:text-oni-power'
        }`}
      >
        <Star className={`w-3.5 h-3.5 ${starred ? 'fill-current' : ''}`} />
      </button>
    );
  };

  const renderPendingChecklistRows = () =>
    pendingChecklist.map((item) => {
      const excess = Math.max(0, item.placedCount - item.requiredCount);
      const exactDone = item.remainingCount === 0 && excess === 0;
      const isSelected =
        item.kind === 'building' || item.kind === 'geyser'
          ? selectedDefId === item.defId
          : item.kind === 'plant'
            ? selectedPlantId === item.catalogBuildingId
            : selectedCritterId === item.catalogBuildingId;
      const kindBadge =
        item.kind === 'plant'
          ? '植'
          : item.kind === 'critter'
            ? '兽'
            : item.kind === 'geyser'
              ? '泉'
              : null;
      return (
        <button
          key={item.defId}
          type="button"
          onClick={() => onJumpSelectChecklistDef(item.defId)}
          className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded text-left text-xs transition-colors ${
            isSelected
              ? 'bg-oni-oxygen/15 text-oni-oxygen'
              : 'hover:bg-oni-surface-hover text-oni-text-body'
          }`}
        >
          <span className="truncate flex items-center gap-1.5">
            {exactDone && <Check className="w-3 h-3 text-oni-bio shrink-0" />}
            {kindBadge && (
              <span className="px-1 py-0 rounded text-[10px] font-semibold bg-oni-surface border border-oni-border text-oni-text-subtle shrink-0">
                {kindBadge}
              </span>
            )}
            <span className={exactDone ? 'line-through text-oni-text-subtle' : ''}>
              {item.name}
            </span>
          </span>
          <span className="font-mono tabular-nums text-[11px] shrink-0 flex items-center gap-1">
            {excess > 0 && (
              <span className="px-1 py-0 rounded bg-oni-power/15 text-oni-power text-[9px] font-bold">
                超+{excess}
              </span>
            )}
            <span className={exactDone ? 'text-oni-bio' : 'text-oni-power font-semibold'}>
              {item.placedCount}/{item.requiredCount}
            </span>
          </span>
        </button>
      );
    });

  if (layoutMode === 'vanilla') {
    const activeCatMeta = BLUEPRINT_CATEGORY_META.find((c) => c.id === activeCategory);
    const showVanillaGrid = vanillaOpen || Boolean(trimmedQuery);
    const showVanillaRow = showVanillaGrid || Boolean(vanillaDetailNode);
    const showConduitGrid = conduitVariants.length > 0;
    const showFluidGrid = !trimmedQuery && activeCategory === 'liquid_brush';
    const showRanchSubTabs = !trimmedQuery && activeCategory === 'ranching_farm';
    const showGeyserControls = !trimmedQuery && activeCategory === 'geysers';
    const showBuildingGrid =
      (Boolean(trimmedQuery) && filteredBuildings.length > 0) ||
      (!trimmedQuery && !showFluidGrid && (!showRanchSubTabs || ranchSubTab === 'buildings'));
    const showSearchLiquids = Boolean(trimmedQuery) && filteredLiquids.length > 0;
    const showSearchGases = Boolean(trimmedQuery) && filteredGases.length > 0;
    const showSearchPlants = Boolean(trimmedQuery) && filteredPlants.length > 0;
    const showSearchCritters = Boolean(trimmedQuery) && filteredCritters.length > 0;
    const showQuickCard = (validRecents.length > 0 || validFavorites.length > 0) && showVanillaRecents;
    const vanillaQuickItems = quickTab === 'favorites' ? validFavorites : validRecents;

    const renderTileFavoriteStar = (item: BlueprintPaletteShortcutItem) => {
      if (!onToggleFavorite) return null;
      const starred = favoriteKeys.has(getPaletteShortcutKey(item));
      return (
        <button
          type="button"
          title={starred ? '取消收藏' : '加入收藏'}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(item);
          }}
          className={`absolute top-0.5 left-0.5 p-0.5 rounded transition-opacity z-10 ${
            starred
              ? 'text-oni-power opacity-100'
              : 'text-oni-text-subtle opacity-0 group-hover:opacity-85 hover:opacity-100 hover:text-oni-power'
          }`}
        >
          <Star className={`w-2.5 h-2.5 ${starred ? 'fill-current' : ''}`} />
        </button>
      );
    };

    const renderBuildingMetaLine = (def: BlueprintBuildingDef) => {
      const hasLiqIn = def.ports.some((p) => p.kind === 'liquid_in');
      const hasLiqOut = def.ports.some((p) => p.kind === 'liquid_out');
      const hasGasIn = def.ports.some((p) => p.kind === 'gas_in');
      const hasGasOut = def.ports.some((p) => p.kind === 'gas_out');
      const hasConv = def.ports.some((p) => p.kind === 'conveyor_in' || p.kind === 'conveyor_out');
      const showPorts =
        def.ports.length > 0 &&
        !def.isBridge &&
        def.objectLayer === 'building' &&
        (hasLiqIn || hasLiqOut || hasGasIn || hasGasOut || hasConv);
      if (!showPorts && !def.powerW) return null;
      return (
        <div className="flex flex-wrap items-center justify-center gap-0.5 mt-0.5 text-[8px] leading-tight">
          {def.powerW ? (
            <span
              className={`px-0.5 rounded font-mono ${
                def.powerW > 0
                  ? 'bg-oni-power/15 text-oni-power'
                  : 'bg-oni-bio/15 text-oni-bio'
              }`}
            >
              {def.powerW > 0 ? `${def.powerW}W` : `+${Math.abs(def.powerW)}W`}
            </span>
          ) : null}
          {showPorts && (hasLiqIn || hasLiqOut) && (
            <span className="px-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-400">
              液{hasLiqIn ? '进' : ''}
              {hasLiqOut ? '出' : ''}
            </span>
          )}
          {showPorts && (hasGasIn || hasGasOut) && (
            <span className="px-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              气{hasGasIn ? '进' : ''}
              {hasGasOut ? '出' : ''}
            </span>
          )}
          {showPorts && hasConv && (
            <span className="px-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400">
              轨
            </span>
          )}
        </div>
      );
    };

    const renderPlantTile = (p: (typeof WIKI_PLANTS)[number]) => {
      const isHanging = HANGING_PLANT_IDS.has(p.id);
      const fp = getPlantFootprint(p.id);
      const active = selectedPlantId === p.id;
      const focused = highlightedKey === `plant:${p.id}`;
      const sizeText = `${fp.widthTiles}×${fp.heightTiles}`;
      const modeHint = plantWildMode
        ? isHanging
          ? '野生倒挂 · 贴自然土块下方'
          : '野生种植 · 贴自然土块上方'
        : isHanging
          ? '吊挂种植 · 贴 180° 倒置农田砖下方'
          : '直立种植 · 贴 0° 农田砖/种植箱上方';
      return (
        <button
          key={p.id}
          type="button"
          onClick={() => onSelectPlant(p.id, isHanging)}
          title={`${p.name} (${sizeText}) · ${modeHint}`}
          className={`relative flex flex-col items-center justify-center gap-0.5 p-1.5 rounded-lg border text-center min-h-[72px] transition-colors ${
            active
              ? 'border-oni-bio bg-oni-bio/15 text-oni-text-strong ring-1 ring-oni-bio/40'
              : focused
                ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-text-strong ring-1 ring-oni-oxygen/40'
                : 'border-oni-border/80 bg-oni-bg/55 hover:border-oni-bio/60 text-oni-text-body'
          }`}
        >
          <span className="absolute top-0.5 right-1 text-[8px] font-mono text-oni-text-subtle leading-none">
            {sizeText}
          </span>
          {isHanging && (
            <span className="absolute top-0.5 left-1 px-0.5 rounded text-[8px] bg-amber-500/15 text-amber-600 dark:text-amber-400 leading-tight">
              挂
            </span>
          )}
          <EntityIcon category="plant" entityId={p.id} name={p.name} size={28} />
          <span className="text-[10px] leading-tight line-clamp-2 w-full">{p.name}</span>
        </button>
      );
    };

    const renderCritterTile = (c: (typeof CRITTERS)[number]) => {
      const active = selectedCritterId === c.id;
      const focused = highlightedKey === `critter:${c.id}`;
      return (
        <button
          key={c.id}
          type="button"
          onClick={() => onSelectCritter(c.id)}
          title={`${c.name} · ${c.tilesPerCritter} 格${c.isAquatic ? '水' : '/只'}`}
          className={`flex flex-col items-center justify-center gap-0.5 p-1.5 rounded-lg border text-center min-h-[72px] transition-colors ${
            active
              ? 'border-oni-power bg-oni-power/15 text-oni-text-strong ring-1 ring-oni-power/40'
              : focused
                ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-text-strong ring-1 ring-oni-oxygen/40'
                : 'border-oni-border/80 bg-oni-bg/55 hover:border-oni-power/60 text-oni-text-body'
          }`}
        >
          <EntityIcon category="critter" entityId={c.id} name={c.name} size={28} />
          <span className="text-[10px] leading-tight line-clamp-2 w-full">{c.name}</span>
          <span className="text-[8px] font-mono tabular-nums text-oni-text-subtle leading-none">
            {c.tilesPerCritter}格{c.isAquatic ? '水' : '/只'}
          </span>
        </button>
      );
    };

    const renderLiquidTile = (m: (typeof liquids)[number]) => {
      const style = getLiquidVisualStyle(m.id);
      const active = isLiquidToolActive && selectedLiquidMaterialId === m.id;
      const focused = highlightedKey === `liquid:${m.id}`;
      const phaseHint = `${m.freezeTemp !== null ? `${m.freezeTemp}°C` : '—'} ~ ${m.boilTemp !== null ? `${m.boilTemp}°C` : '—'}`;
      return (
        <div
          key={m.id}
          className={`group relative flex flex-col items-center justify-center gap-0.5 p-1.5 rounded-lg border text-center min-h-[68px] transition-colors ${
            active
              ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-text-strong ring-1 ring-oni-oxygen/40'
              : focused
                ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-text-strong ring-1 ring-oni-oxygen/40'
                : 'border-oni-border/80 bg-oni-bg/55 hover:border-oni-oxygen/60 text-oni-text-body'
          }`}
        >
          {renderTileFavoriteStar({ kind: 'liquid', materialId: m.id })}
          <button
            type="button"
            onClick={() =>
              onSelectLiquidBrush(m.id, selectedLiquidMassKg, selectedLiquidFillLevel)
            }
            title={`${m.name} (${m.enName}) · ${phaseHint}`}
            className="w-full h-full flex flex-col items-center justify-center gap-0.5"
          >
            <span
              className="w-6 h-6 rounded border border-white/30"
              style={{
                background: `linear-gradient(180deg, ${style.surface} 0%, ${style.fill} 45%)`,
              }}
            />
            <span className="text-[10px] leading-tight line-clamp-2 w-full">{m.name}</span>
            <span className="text-[8px] font-mono tabular-nums text-oni-text-subtle leading-none truncate max-w-full">
              {phaseHint}
            </span>
          </button>
        </div>
      );
    };

    const renderGasTile = (m: (typeof gases)[number]) => {
      const style = getGasVisualStyle(m.id);
      const active = isGasToolActive && selectedGasMaterialId === m.id;
      const focused = highlightedKey === `gas:${m.id}`;
      const phaseHint = m.freezeTemp !== null ? `液化 ${m.freezeTemp}°C` : m.enName;
      return (
        <div
          key={m.id}
          className={`group relative flex flex-col items-center justify-center gap-0.5 p-1.5 rounded-lg border text-center min-h-[68px] transition-colors ${
            active
              ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-text-strong ring-1 ring-oni-oxygen/40'
              : focused
                ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-text-strong ring-1 ring-oni-oxygen/40'
                : 'border-oni-border/80 bg-oni-bg/55 hover:border-oni-oxygen/60 text-oni-text-body'
          }`}
        >
          {renderTileFavoriteStar({ kind: 'gas', materialId: m.id })}
          <button
            type="button"
            onClick={() => onSelectGasBrush(m.id, selectedGasMassKg)}
            title={`${m.name} (${m.enName}) · ${phaseHint}`}
            className="w-full h-full flex flex-col items-center justify-center gap-0.5"
          >
            <span
              className="w-6 h-6 rounded-full border"
              style={{
                background: `radial-gradient(circle at 35% 35%, ${style.mist} 0%, ${style.fill} 62%, ${style.stroke} 100%)`,
                borderColor: style.stroke,
              }}
            />
            <span className="text-[10px] leading-tight line-clamp-2 w-full">{m.name}</span>
            <span className="text-[8px] font-mono tabular-nums text-oni-text-subtle leading-none truncate max-w-full">
              {phaseHint}
            </span>
          </button>
        </div>
      );
    };

    const renderPlantWildSwitch = () =>
      onTogglePlantWildMode ? (
        <div className="grid grid-cols-2 gap-1 p-0.5 rounded-md border border-oni-border bg-oni-bg/70">
          <button
            type="button"
            onClick={() => onTogglePlantWildMode(false)}
            className={`py-1 rounded text-[11px] transition-colors ${
              !plantWildMode
                ? 'bg-oni-surface text-oni-bio font-semibold border border-oni-border'
                : 'text-oni-text-muted hover:text-oni-text-strong'
            }`}
          >
            驯化农田
          </button>
          <button
            type="button"
            onClick={() => onTogglePlantWildMode(true)}
            className={`py-1 rounded text-[11px] transition-colors ${
              plantWildMode
                ? 'bg-oni-surface text-amber-500 font-semibold border border-oni-border'
                : 'text-oni-text-muted hover:text-oni-text-strong'
            }`}
          >
            野生自然土
          </button>
        </div>
      ) : null;

    return (
      <div
        data-testid="bp-vanilla-palette"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute bottom-10 left-3 right-3 z-20 flex flex-col items-start gap-1.5 max-h-[calc(100%-52px)] pointer-events-none"
      >
        {/* Floating Workbench Pending Checklist above the grid (resizable) */}
        {pendingChecklist.length > 0 && showChecklist && (
          <div
            data-testid="bp-vanilla-checklist"
            style={{ width: localVanillaSize.width }}
            className="relative pointer-events-auto max-w-[calc(100vw-24px)] rounded-xl border border-oni-border bg-oni-surface/95 shadow-lg backdrop-blur-sm overflow-hidden flex flex-col shrink min-h-0"
          >
            {/* Resize handles: top edge (height), right edge (width), top-right corner (both) */}
            <div
              onPointerDown={(e) => startVanillaResize(e, { checkH: true })}
              onDoubleClick={() => resetVanillaSize('checkH')}
              title="上下拖拽调整清单高度（双击恢复默认）"
              className="absolute top-0 inset-x-3 h-1.5 cursor-ns-resize z-10 hover:bg-oni-oxygen/35 transition-colors"
            />
            <div
              onPointerDown={(e) => startVanillaResize(e, { w: true })}
              onDoubleClick={() => resetVanillaSize('w')}
              title="左右拖拽调整面板宽度（双击恢复默认）"
              className="absolute right-0 inset-y-3 w-1.5 cursor-ew-resize z-10 hover:bg-oni-oxygen/35 transition-colors"
            />
            <div
              onPointerDown={(e) => startVanillaResize(e, { w: true, checkH: true })}
              onDoubleClick={() => resetVanillaSize('all')}
              title="拖拽调整清单宽高（双击恢复默认）"
              className="absolute top-0 right-0 w-3.5 h-3.5 cursor-nesw-resize z-20 hover:bg-oni-oxygen/45 rounded-bl transition-colors"
            />
            <div className="px-2.5 py-1.5 border-b border-oni-border/80 bg-oni-bg/70 flex items-center justify-between gap-1.5 text-xs text-oni-text-strong shrink-0">
              <span className="font-semibold truncate flex-1 min-w-0">
                工作台待摆清单{linkedModuleName ? ` · ${linkedModuleName}` : ''}
              </span>
              <span className="font-mono tabular-nums text-[11px] text-oni-oxygen shrink-0">
                {remainingTotal > 0 ? `余 ${remainingTotal}` : '已摆齐'}
              </span>
              {onOpenCalcSync && (
                <button
                  type="button"
                  onClick={onOpenCalcSync}
                  title="打开右侧工作台联动与差异核算面板"
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border transition-colors shrink-0 ${
                    workbenchDiffCount > 0
                      ? 'border-oni-power/60 bg-oni-power/15 text-oni-power hover:bg-oni-power/25'
                      : 'border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-oxygen hover:border-oni-oxygen/50'
                  }`}
                >
                  {workbenchDiffCount > 0 ? '去同步' : '核算'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowChecklist(false)}
                title="隐藏待摆清单"
                className="p-0.5 rounded text-oni-text-muted hover:text-oni-text-strong hover:bg-oni-surface-hover shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div
              style={{ maxHeight: localVanillaSize.checklistHeight }}
              className="p-1.5 overflow-y-auto space-y-0.5"
            >
              {renderPendingChecklistRows()}
            </div>
          </div>
        )}

        {/* Floating Recently Used / Favorites grid right below Pending Checklist */}
        {showQuickCard && (
          <div
            data-testid="bp-vanilla-recents"
            style={{ width: localVanillaSize.width }}
            className="relative pointer-events-auto max-w-[calc(100vw-24px)] rounded-xl border border-oni-border bg-oni-surface/95 shadow-lg backdrop-blur-sm overflow-hidden flex flex-col shrink min-h-0"
          >
            <div
              onPointerDown={(e) => startVanillaResize(e, { recentsH: true })}
              onDoubleClick={() => resetVanillaSize('recentsH')}
              title="上下拖拽调整最近/收藏高度（双击恢复默认）"
              className="absolute top-0 inset-x-3 h-1.5 cursor-ns-resize z-10 hover:bg-oni-oxygen/35 transition-colors"
            />
            <div
              onPointerDown={(e) => startVanillaResize(e, { w: true })}
              onDoubleClick={() => resetVanillaSize('w')}
              title="左右拖拽调整面板宽度（双击恢复默认）"
              className="absolute right-0 inset-y-3 w-1.5 cursor-ew-resize z-10 hover:bg-oni-oxygen/35 transition-colors"
            />
            <div
              onPointerDown={(e) => startVanillaResize(e, { w: true, recentsH: true })}
              onDoubleClick={() => resetVanillaSize('all')}
              title="拖拽调整最近/收藏宽高（双击恢复默认）"
              className="absolute top-0 right-0 w-3.5 h-3.5 cursor-nesw-resize z-20 hover:bg-oni-oxygen/45 rounded-bl transition-colors"
            />
            <div className="px-2 py-1 border-b border-oni-border/80 bg-oni-bg/70 flex items-center justify-between gap-1.5 text-xs text-oni-text-strong shrink-0">
              <div className="flex items-center gap-1 min-w-0">
                <button
                  type="button"
                  onClick={() => setQuickTab('recents')}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] transition-colors whitespace-nowrap ${
                    quickTab === 'recents'
                      ? 'bg-oni-surface text-oni-oxygen font-semibold border border-oni-border'
                      : 'text-oni-text-muted hover:text-oni-text-strong'
                  }`}
                >
                  <Clock className="w-3 h-3 shrink-0" />
                  <span>最近</span>
                  <span className="font-mono tabular-nums text-[10px] opacity-80">
                    {validRecents.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setQuickTab('favorites')}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] transition-colors whitespace-nowrap ${
                    quickTab === 'favorites'
                      ? 'bg-oni-surface text-oni-power font-semibold border border-oni-border'
                      : 'text-oni-text-muted hover:text-oni-text-strong'
                  }`}
                >
                  <Star className="w-3 h-3 shrink-0" />
                  <span>收藏</span>
                  <span className="font-mono tabular-nums text-[10px] opacity-80">
                    {validFavorites.length}
                  </span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowVanillaRecents(false)}
                title="隐藏最近/收藏面板"
                className="p-0.5 rounded text-oni-text-muted hover:text-oni-text-strong hover:bg-oni-surface-hover shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div
              style={{ maxHeight: localVanillaSize.recentsHeight }}
              className="p-2 overflow-y-auto"
            >
              {vanillaQuickItems.length === 0 ? (
                <div className="py-3 text-center text-[11px] text-oni-text-subtle">
                  {quickTab === 'favorites'
                    ? '鼠标移到下方卡片左上角点星标即可收藏'
                    : '选取过的元件会自动记录于此'}
                </div>
              ) : (
                <div
                  className="grid gap-1.5"
                  style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(78px, 1fr))' }}
                >
                  {vanillaQuickItems.map((item) => {
                    const key = getPaletteShortcutKey(item);
                    let label = '';
                    let sizeHint: string | null = null;
                    let isActive = false;
                    let iconNode: React.ReactNode = null;
                    let activate = () => onActivateShortcut?.(item);

                    if (item.kind === 'building') {
                      const def = catalogMap[item.defId];
                      if (!def) return null;
                      label = def.name;
                      sizeHint = `${def.width}×${def.height}`;
                      isActive =
                        selectedDefId === def.id &&
                        !selectedConduitVariant &&
                        !isLiquidToolActive &&
                        !isGasToolActive;
                      iconNode = (
                        <EntityIcon
                          category={def.geyserId ? 'geyser' : 'building'}
                          entityId={def.geyserId || def.id}
                          iconKey={def.iconKey}
                          name={def.name}
                          accentColor={def.schematicColor}
                          size={32}
                        />
                      );
                      if (!onActivateShortcut) activate = () => onSelectBuilding(def);
                    } else if (item.kind === 'conduit') {
                      const spec = CONDUIT_VARIANT_SPECS[item.variant];
                      if (!spec) return null;
                      label = spec.shortName || spec.name;
                      isActive = selectedConduitVariant === spec.id;
                      const thumbStyle = getConduitThumbStyle(spec.id, 32);
                      iconNode = thumbStyle ? (
                        <span
                          className="w-8 h-8 rounded shrink-0 bg-no-repeat"
                          style={thumbStyle}
                        />
                      ) : (
                        <EntityIcon
                          category="building"
                          entityId={`conduit_${spec.id}`}
                          iconKey={`buildings/conduit_${spec.id}`}
                          name={spec.name}
                          accentColor={spec.color}
                          size={32}
                        />
                      );
                      if (!onActivateShortcut) {
                        activate = () => onSelectConduit(spec.id, spec.layer);
                      }
                    } else if (item.kind === 'liquid') {
                      const mat = liquidMap[item.materialId];
                      if (!mat) return null;
                      label = mat.name;
                      isActive = isLiquidToolActive && selectedLiquidMaterialId === mat.id;
                      const style = getLiquidVisualStyle(mat.id);
                      iconNode = (
                        <span
                          className="w-6 h-6 rounded border border-white/30"
                          style={{
                            background: `linear-gradient(180deg, ${style.surface} 0%, ${style.fill} 45%)`,
                          }}
                        />
                      );
                      if (!onActivateShortcut) {
                        activate = () =>
                          onSelectLiquidBrush(mat.id, selectedLiquidMassKg, selectedLiquidFillLevel);
                      }
                    } else {
                      const mat = gasMap[item.materialId];
                      if (!mat) return null;
                      label = mat.name;
                      isActive = isGasToolActive && selectedGasMaterialId === mat.id;
                      const style = getGasVisualStyle(mat.id);
                      iconNode = (
                        <span
                          className="w-6 h-6 rounded-full border"
                          style={{
                            background: `radial-gradient(circle at 35% 35%, ${style.mist} 0%, ${style.fill} 62%, ${style.stroke} 100%)`,
                            borderColor: style.stroke,
                          }}
                        />
                      );
                      if (!onActivateShortcut) {
                        activate = () => onSelectGasBrush(mat.id, selectedGasMassKg);
                      }
                    }

                    return (
                      <div
                        key={key}
                        className={`group relative flex flex-col items-center justify-center gap-1 p-1.5 rounded-lg border text-center transition-colors min-h-[70px] ${
                          isActive
                            ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-text-strong ring-1 ring-oni-oxygen/40'
                            : 'border-oni-border/80 bg-oni-bg/55 hover:border-oni-oxygen/60 hover:bg-oni-surface-hover text-oni-text-body'
                        }`}
                      >
                        {quickTab === 'favorites' && onToggleFavorite ? (
                          <button
                            type="button"
                            title="取消收藏"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleFavorite(item);
                            }}
                            className="absolute top-0.5 left-0.5 p-0.5 rounded text-oni-power opacity-80 hover:opacity-100 z-10"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        ) : (
                          renderTileFavoriteStar(item)
                        )}
                        <button
                          type="button"
                          onClick={activate}
                          title={sizeHint ? `${label} (${sizeHint})` : label}
                          className="w-full h-full flex flex-col items-center justify-center gap-1"
                        >
                          {sizeHint && (
                            <span className="absolute top-0.5 right-1 text-[9px] font-mono text-oni-text-subtle leading-none">
                              {sizeHint}
                            </span>
                          )}
                          {iconNode}
                          <span className="text-[10px] leading-tight font-medium line-clamp-2 w-full">
                            {label}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Top Row: Left Resizable Grid List + Right Build Detail Card */}
        {showVanillaRow && (
          <div className="flex items-end gap-2 max-w-full pointer-events-auto min-h-0">
            {/* Top-Left: resizable auto-column building picker */}
            {showVanillaGrid && (
            <div
              style={{ width: localVanillaSize.width }}
              className="relative max-w-[calc(100vw-24px)] rounded-xl border border-oni-border bg-oni-surface/95 shadow-xl backdrop-blur-sm overflow-hidden flex flex-col min-h-0"
            >
              {/* Resize handles: top edge (height), right edge (width), top-right corner (both) */}
              <div
                onPointerDown={(e) => startVanillaResize(e, { gridH: true })}
                onDoubleClick={() => resetVanillaSize('gridH')}
                title="上下拖拽调整列表高度（双击恢复默认）"
                className="absolute top-0 inset-x-3 h-1.5 cursor-ns-resize z-10 hover:bg-oni-oxygen/35 transition-colors"
              />
              <div
                onPointerDown={(e) => startVanillaResize(e, { w: true })}
                onDoubleClick={() => resetVanillaSize('w')}
                title="左右拖拽调整面板宽度（双击恢复默认）"
                className="absolute right-0 inset-y-3 w-1.5 cursor-ew-resize z-10 hover:bg-oni-oxygen/35 transition-colors"
              />
              <div
                onPointerDown={(e) => startVanillaResize(e, { w: true, gridH: true })}
                onDoubleClick={() => resetVanillaSize('all')}
                title="拖拽调整列表宽高（双击恢复默认）"
                className="absolute top-0 right-0 w-3.5 h-3.5 cursor-nesw-resize z-20 hover:bg-oni-oxygen/45 rounded-bl transition-colors"
              />
              {/* Compact Header with Search */}
              <div className="p-2 border-b border-oni-border bg-oni-bg/70 space-y-1.5 shrink-0">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-bold text-oni-text-strong truncate">
                    {trimmedQuery ? `搜索：${trimmedQuery}` : activeCatMeta?.label || '建筑列表'}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {(validRecents.length > 0 || validFavorites.length > 0) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!showVanillaRecents) {
                            setQuickTab('recents');
                            setShowVanillaRecents(true);
                          } else if (quickTab === 'recents') {
                            setShowVanillaRecents(false);
                          } else {
                            setQuickTab('recents');
                          }
                        }}
                        title="切换最近/收藏快捷面板"
                        className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[10px] font-semibold transition-colors ${
                          showVanillaRecents && quickTab === 'recents'
                            ? 'border-oni-oxygen/60 bg-oni-oxygen/15 text-oni-oxygen hover:bg-oni-oxygen/25'
                            : 'border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-text-strong'
                        }`}
                      >
                        <Clock className="w-2.5 h-2.5" />
                        <span>最近</span>
                      </button>
                    )}
                    {onToggleFavorite && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!showVanillaRecents) {
                            setQuickTab('favorites');
                            setShowVanillaRecents(true);
                          } else if (quickTab === 'favorites') {
                            setShowVanillaRecents(false);
                          } else {
                            setQuickTab('favorites');
                          }
                        }}
                        title="切换收藏面板"
                        className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[10px] font-semibold transition-colors ${
                          showVanillaRecents && quickTab === 'favorites'
                            ? 'border-oni-power/60 bg-oni-power/15 text-oni-power hover:bg-oni-power/25'
                            : 'border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-text-strong'
                        }`}
                      >
                        <Star className={`w-2.5 h-2.5 ${validFavorites.length > 0 ? 'fill-current' : ''}`} />
                        <span>{validFavorites.length > 0 ? validFavorites.length : '收藏'}</span>
                      </button>
                    )}
                    {pendingChecklist.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowChecklist((v) => !v)}
                        title={showChecklist ? '隐藏工作台待摆清单' : '显示工作台待摆清单'}
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold transition-colors ${
                          showChecklist
                            ? 'border-oni-oxygen/60 bg-oni-oxygen/15 text-oni-oxygen hover:bg-oni-oxygen/25'
                            : 'border-transparent bg-oni-warm/15 text-oni-warm hover:bg-oni-warm/25'
                        }`}
                      >
                        待摆 {remainingTotal > 0 ? remainingTotal : '齐'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        setVanillaOpen(false);
                      }}
                      title="收起九宫格面板"
                      className="p-0.5 rounded text-oni-text-muted hover:text-oni-text-strong hover:bg-oni-surface-hover"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-oni-text-subtle absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      if (!vanillaOpen) setVanillaOpen(true);
                    }}
                    onKeyDown={handleSearchKeyDown}
                    placeholder="搜建筑 / 导线 / 液气… ( / )"
                    className="w-full pl-7 pr-6 py-1 text-[11px] rounded-md border border-oni-border bg-oni-bg text-oni-text placeholder:text-oni-text-subtle focus:outline-none focus:border-oni-oxygen"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      title="清空搜索"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-oni-text-subtle hover:text-oni-text-strong"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {trimmedQuery && (
                  <div className="flex items-center justify-between gap-1 text-[10px] text-oni-text-subtle font-mono">
                    <span>
                      {searchEntries.length > 0
                        ? `匹配 ${searchEntries.length} 项 · ↑↓/Enter`
                        : '无匹配项'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      className="text-oni-oxygen hover:underline font-sans shrink-0"
                    >
                      返回分类
                    </button>
                  </div>
                )}

                {/* Contextual sub-tabs */}
                {showFluidGrid && (
                  <div className="grid grid-cols-2 gap-1">
                    {(['liquid', 'gas'] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setFluidSubTab(tab)}
                        className={`py-1 rounded text-[11px] font-medium border transition-colors ${
                          fluidSubTab === tab
                            ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen'
                            : 'border-oni-border bg-oni-bg/60 text-oni-text-muted hover:text-oni-text-strong'
                        }`}
                      >
                        {tab === 'liquid'
                          ? `液体 (${filteredLiquids.length})`
                          : `气体 (${filteredGases.length})`}
                      </button>
                    ))}
                  </div>
                )}
                {showRanchSubTabs && (
                  <div className="grid grid-cols-3 gap-1">
                    {([
                      { id: 'buildings', label: '建筑' },
                      { id: 'plants', label: `植物 ${filteredPlants.length}` },
                      { id: 'critters', label: `动物 ${filteredCritters.length}` },
                    ] as const).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setRanchSubTab(tab.id)}
                        className={`py-1 rounded text-[11px] font-medium border transition-colors ${
                          ranchSubTab === tab.id
                            ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen'
                            : 'border-oni-border bg-oni-bg/60 text-oni-text-muted hover:text-oni-text-strong'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                )}
                {showRanchSubTabs && ranchSubTab === 'plants' && renderPlantWildSwitch()}
              </div>

              {/* Auto-Column Grid Scrollable Body (resizable height) */}
              <div
                style={{ maxHeight: localVanillaSize.gridHeight }}
                className="p-2 overflow-y-auto space-y-2"
              >
                {/* Geyser Controls Bar (parity with sidebar mode) */}
                {showGeyserControls && (
                  <div className="rounded-lg border border-oni-border bg-oni-bg/60 p-2 space-y-1.5">
                    <div className="space-y-1 text-[11px] text-oni-text-body">
                      {onToggleAutoPlaceNeutronium && (
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={autoPlaceNeutronium}
                            onChange={(e) => onToggleAutoPlaceNeutronium(e.target.checked)}
                            className="rounded border-oni-border"
                          />
                          <span>放置时自动垫放 4 格中子质底座</span>
                        </label>
                      )}
                      {onToggleShowGeyserSpouts && (
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={showGeyserSpouts}
                            onChange={(e) => onToggleShowGeyserSpouts(e.target.checked)}
                            className="rounded border-oni-border"
                          />
                          <span>预览喷口格与附着点（超压参考）</span>
                        </label>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['neutronium', 'natural_tile'] as const).map((id) => {
                        const def = catalogMap[id];
                        if (!def) return null;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => onSelectBuilding(def)}
                            className={`px-2 py-1 rounded border text-[11px] transition-colors ${
                              selectedDefId === id
                                ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                                : 'border-oni-border bg-oni-surface text-oni-text-body hover:border-oni-oxygen'
                            }`}
                          >
                            {def.name}
                          </button>
                        );
                      })}
                    </div>
                    <div className="text-[10px] text-oni-text-subtle leading-snug">
                      提示：喷口坐标经游戏源码核验；导出蓝图 Mod 时自动跳过不可建造地貌，并可在喷口生成定位便签。
                    </div>
                  </div>
                )}

                {showConduitGrid && (
                  <div className="space-y-1">
                    {trimmedQuery && (
                      <div className="flex items-center justify-between text-[10px] text-oni-text-subtle">
                        <span className="font-semibold">管线与线缆</span>
                        <span className="font-mono tabular-nums">{conduitVariants.length} 项</span>
                      </div>
                    )}
                    <div
                      className="grid gap-1.5"
                      style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(78px, 1fr))' }}
                    >
                      {conduitVariants.map((spec) => {
                        const active = selectedConduitVariant === spec.id;
                        const focused = highlightedKey === `conduit:${spec.id}`;
                        const thumbStyle = getConduitThumbStyle(spec.id, 32);
                        const metaHint = spec.maxWatts
                          ? `${spec.maxWatts / 1000}kW`
                          : `${spec.massPerTileKg}kg/格`;
                        return (
                          <div
                            key={spec.id}
                            className={`group relative flex flex-col items-center justify-center gap-0.5 p-1.5 rounded-lg border text-center transition-colors min-h-[72px] ${
                              active
                                ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-text-strong ring-1 ring-oni-oxygen/40'
                                : focused
                                  ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-text-strong ring-1 ring-oni-oxygen/40'
                                  : 'border-oni-border/80 bg-oni-bg/55 hover:border-oni-oxygen/60 hover:bg-oni-surface-hover text-oni-text-body'
                            }`}
                          >
                            {renderTileFavoriteStar({
                              kind: 'conduit',
                              variant: spec.id,
                              layer: spec.layer,
                            })}
                            <button
                              type="button"
                              onClick={() => onSelectConduit(spec.id, spec.layer)}
                              title={`${spec.name} (${spec.enName}) · ${spec.maxWatts ? `上限 ${spec.maxWatts / 1000} kW · ` : ''}${spec.massPerTileKg} kg/格`}
                              className="w-full h-full flex flex-col items-center justify-center gap-0.5"
                            >
                              {thumbStyle ? (
                                <span
                                  className="w-8 h-8 rounded shrink-0 bg-no-repeat"
                                  style={thumbStyle}
                                />
                              ) : (
                                <EntityIcon
                                  category="building"
                                  entityId={`conduit_${spec.id}`}
                                  iconKey={`buildings/conduit_${spec.id}`}
                                  name={spec.name}
                                  accentColor={spec.color}
                                  size={32}
                                />
                              )}
                              <span className="text-[10px] leading-tight font-medium line-clamp-2 w-full">
                                {spec.shortName || spec.name}
                              </span>
                              <span className="text-[8px] font-mono tabular-nums text-oni-text-subtle leading-none">
                                {metaHint}
                              </span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {showBuildingGrid && filteredBuildings.length > 0 && (
                  <div className="space-y-1">
                    {trimmedQuery && (
                      <div className="flex items-center justify-between text-[10px] text-oni-text-subtle">
                        <span className="font-semibold">匹配建筑与元件</span>
                        <span className="font-mono tabular-nums">{filteredBuildings.length} 项</span>
                      </div>
                    )}
                    <div
                      className="grid gap-1.5"
                      style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(78px, 1fr))' }}
                    >
                      {filteredBuildings.map((def) => {
                        const active =
                          selectedDefId === def.id &&
                          !selectedConduitVariant &&
                          !isLiquidToolActive &&
                          !isGasToolActive;
                        const focused = highlightedKey === `building:${def.id}`;
                        const ruleLabel = BUILD_RULE_LABEL[def.buildRule] || def.buildRule;
                        const tooltip =
                          def.note ||
                          `${def.name} (${def.width}×${def.height} · ${ruleLabel}${
                            def.powerW
                              ? ` · ${def.powerW > 0 ? `${def.powerW}W` : `+${Math.abs(def.powerW)}W`}`
                              : ''
                          })`;
                        return (
                          <div
                            key={def.id}
                            className={`group relative flex flex-col items-center justify-center gap-0.5 p-1.5 rounded-lg border text-center transition-colors min-h-[76px] ${
                              active
                                ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-text-strong ring-1 ring-oni-oxygen/40'
                                : focused
                                  ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-text-strong ring-1 ring-oni-oxygen/40'
                                  : 'border-oni-border/80 bg-oni-bg/55 hover:border-oni-oxygen/60 hover:bg-oni-surface-hover text-oni-text-body'
                            }`}
                          >
                            {renderTileFavoriteStar({ kind: 'building', defId: def.id })}
                            <button
                              type="button"
                              onClick={() => onSelectBuilding(def)}
                              title={tooltip}
                              className="w-full h-full flex flex-col items-center justify-center gap-0.5"
                            >
                              <span className="absolute top-0.5 right-1 text-[8px] font-mono text-oni-text-subtle leading-none">
                                {def.width}×{def.height}
                              </span>
                              {def.dlc === 'industrial_rev' && (
                                <span className="absolute bottom-0.5 right-0.5 px-0.5 rounded text-[7px] font-bold bg-oni-mod/15 text-oni-mod border border-oni-mod/35 leading-tight">
                                  MOD
                                </span>
                              )}
                              <EntityIcon
                                category={def.geyserId ? 'geyser' : 'building'}
                                entityId={def.geyserId || def.id}
                                iconKey={def.iconKey}
                                name={def.name}
                                size={32}
                              />
                              <span className="text-[10px] leading-tight font-medium line-clamp-2 w-full">
                                {def.name}
                              </span>
                              {renderBuildingMetaLine(def)}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {showFluidGrid && fluidSubTab === 'liquid' && (
                  <div className="space-y-2">
                    <div className="space-y-1.5 rounded-lg border border-oni-border/70 bg-oni-bg/50 p-1.5">
                      <div className="grid grid-cols-3 gap-1">
                        {LIQUID_MASS_PRESETS.map((p) => {
                          const active =
                            isLiquidToolActive &&
                            selectedLiquidFillLevel === p.fillLevel &&
                            Math.abs(selectedLiquidMassKg - p.massKg) < 0.01;
                          return (
                            <button
                              key={p.label}
                              type="button"
                              onClick={() =>
                                onSelectLiquidBrush(selectedLiquidMaterialId, p.massKg, p.fillLevel)
                              }
                              className={`px-1 py-1 rounded text-[10px] border transition-colors ${
                                active
                                  ? 'bg-oni-oxygen/15 border-oni-oxygen text-oni-oxygen font-semibold'
                                  : 'bg-oni-surface border-oni-border text-oni-text-muted hover:text-oni-text-strong'
                              }`}
                            >
                              {p.label}
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onTriggerLiquidStamp('t_lock')}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-oni-border bg-oni-surface text-[10px] text-oni-text-body hover:border-oni-oxygen hover:text-oni-oxygen"
                          >
                            <Sparkles className="w-2.5 h-2.5" />
                            <span>T型水门</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onTriggerLiquidStamp('step_lock')}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-oni-border bg-oni-surface text-[10px] text-oni-text-body hover:border-oni-oxygen hover:text-oni-oxygen"
                          >
                            <Droplets className="w-2.5 h-2.5" />
                            <span>阶梯水门</span>
                          </button>
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-oni-text-muted">
                          <NumericInput
                            value={selectedLiquidMassKg}
                            min={0.001}
                            max={10000}
                            step={10}
                            allowDecimal
                            defaultValue={100}
                            onChange={(v) => {
                              const lv: LiquidFillLevel = v < 5 ? 'drop' : v < 500 ? 'half' : 'full';
                              onSelectLiquidBrush(selectedLiquidMaterialId, v, lv);
                            }}
                            aria-label="液体自定义单格质量 (kg)"
                            className="w-16 px-1.5 py-0.5 text-right font-mono tabular-nums text-[10px] rounded border border-oni-border bg-oni-surface text-oni-text focus:outline-none focus:border-oni-oxygen"
                          />
                          <span>kg</span>
                        </div>
                      </div>
                    </div>
                    <div
                      className="grid gap-1.5"
                      style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(78px, 1fr))' }}
                    >
                      {filteredLiquids.map(renderLiquidTile)}
                    </div>
                  </div>
                )}

                {showFluidGrid && fluidSubTab === 'gas' && (
                  <div className="space-y-2">
                    <div className="space-y-1.5 rounded-lg border border-oni-border/70 bg-oni-bg/50 p-1.5">
                      <div className="grid grid-cols-4 gap-1">
                        {GAS_MASS_PRESETS.map((p) => {
                          const active =
                            isGasToolActive && Math.abs(selectedGasMassKg - p.massKg) < 0.01;
                          return (
                            <button
                              key={p.label}
                              type="button"
                              onClick={() => onSelectGasBrush(selectedGasMaterialId, p.massKg)}
                              className={`px-1 py-1 rounded text-[10px] font-mono tabular-nums border transition-colors ${
                                active
                                  ? 'bg-oni-oxygen/15 border-oni-oxygen text-oni-oxygen font-semibold'
                                  : 'bg-oni-surface border-oni-border text-oni-text-muted hover:text-oni-text-strong'
                              }`}
                            >
                              {p.label}
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex items-center justify-end gap-1 text-[10px] text-oni-text-muted">
                        <span>单格</span>
                        <NumericInput
                          value={selectedGasMassKg}
                          min={0.01}
                          max={10000}
                          step={0.5}
                          allowDecimal
                          defaultValue={1.5}
                          onChange={(v) => onSelectGasBrush(selectedGasMaterialId, v)}
                          aria-label="气体单格质量 (kg)"
                          className="w-16 px-1.5 py-0.5 text-right font-mono tabular-nums text-[10px] rounded border border-oni-border bg-oni-surface text-oni-text focus:outline-none focus:border-oni-oxygen"
                        />
                        <span>kg</span>
                      </div>
                    </div>
                    <div
                      className="grid gap-1.5"
                      style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(78px, 1fr))' }}
                    >
                      {filteredGases.map(renderGasTile)}
                    </div>
                  </div>
                )}

                {showRanchSubTabs && ranchSubTab === 'plants' && (
                  <div
                    className="grid gap-1.5"
                    style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(78px, 1fr))' }}
                  >
                    {filteredPlants.map(renderPlantTile)}
                  </div>
                )}

                {showRanchSubTabs && ranchSubTab === 'critters' && (
                  <div
                    className="grid gap-1.5"
                    style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(78px, 1fr))' }}
                  >
                    {filteredCritters.map(renderCritterTile)}
                  </div>
                )}

                {/* Global search results: liquids, gases, plants, critters */}
                {showSearchLiquids && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-oni-text-subtle">
                      <span className="font-semibold">匹配液体笔刷</span>
                      <span className="font-mono tabular-nums">{filteredLiquids.length} 种</span>
                    </div>
                    <div
                      className="grid gap-1.5"
                      style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(78px, 1fr))' }}
                    >
                      {filteredLiquids.map(renderLiquidTile)}
                    </div>
                  </div>
                )}

                {showSearchGases && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-oni-text-subtle">
                      <span className="font-semibold">匹配气体笔刷</span>
                      <span className="font-mono tabular-nums">{filteredGases.length} 种</span>
                    </div>
                    <div
                      className="grid gap-1.5"
                      style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(78px, 1fr))' }}
                    >
                      {filteredGases.map(renderGasTile)}
                    </div>
                  </div>
                )}

                {showSearchPlants && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] text-oni-text-subtle">
                      <span className="font-semibold">匹配植物（点击放置 / 右键移除）</span>
                      <span className="font-mono tabular-nums">{filteredPlants.length} 种</span>
                    </div>
                    {renderPlantWildSwitch()}
                    <div
                      className="grid gap-1.5"
                      style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(78px, 1fr))' }}
                    >
                      {filteredPlants.map(renderPlantTile)}
                    </div>
                  </div>
                )}

                {showSearchCritters && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-oni-text-subtle">
                      <span className="font-semibold">匹配小动物</span>
                      <span className="font-mono tabular-nums">{filteredCritters.length} 种</span>
                    </div>
                    <div
                      className="grid gap-1.5"
                      style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(78px, 1fr))' }}
                    >
                      {filteredCritters.map(renderCritterTile)}
                    </div>
                  </div>
                )}

                {trimmedQuery && searchEntries.length === 0 && (
                  <div className="py-6 text-center text-[11px] text-oni-text-subtle">
                    未找到匹配 “{trimmedQuery}” 的建筑、管线、液体或生物
                  </div>
                )}
              </div>
            </div>
            )}

            {/* Top-Right: Selected Building Detail & Material Selector Card */}
            {vanillaDetailNode}
          </div>
        )}

        {/* Bottom Row: Compact Wrapping Category Bar (prevents overflow on small screens) */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1 p-1 rounded-xl border border-oni-border bg-oni-surface/95 shadow-lg backdrop-blur-sm max-w-full">
          {BLUEPRINT_CATEGORY_META.map((cat) => {
            const active = activeCategory === cat.id && vanillaOpen;
            return (
              <button
                key={cat.id}
                type="button"
                title={cat.label}
                onClick={() => {
                  if (activeCategory === cat.id && vanillaOpen && !trimmedQuery) {
                    setVanillaOpen(false);
                  } else {
                    setQuery('');
                    onChangeCategory(cat.id);
                    setVanillaOpen(true);
                  }
                }}
                className={`px-1.5 py-0.5 text-[11px] leading-snug rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-oni-oxygen/18 border-oni-oxygen/70 text-oni-oxygen font-semibold'
                    : 'bg-oni-bg/50 border-transparent text-oni-text-muted hover:text-oni-text-strong hover:bg-oni-surface-hover'
                }`}
              >
                {cat.shortLabel}
              </button>
            );
          })}
          {(validRecents.length > 0 || validFavorites.length > 0) && !showVanillaGrid && (
            <>
              <span className="w-px h-3.5 bg-oni-border mx-0.5 shrink-0" />
              <button
                type="button"
                onClick={() => setShowVanillaRecents((v) => !v)}
                title={showVanillaRecents ? '隐藏最近/收藏' : '显示最近/收藏'}
                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] leading-snug rounded-md border transition-colors whitespace-nowrap shrink-0 font-medium ${
                  showVanillaRecents
                    ? 'border-oni-oxygen/70 bg-oni-oxygen/15 text-oni-oxygen'
                    : 'border-oni-border bg-oni-bg/70 text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                <Clock className="w-3 h-3" />
                <span>常用</span>
              </button>
            </>
          )}
          {pendingChecklist.length > 0 && !showVanillaGrid && (
            <>
              <span className="w-px h-3.5 bg-oni-border mx-0.5 shrink-0" />
              <button
                type="button"
                onClick={() => setShowChecklist((v) => !v)}
                title={showChecklist ? '隐藏工作台待摆清单' : '显示工作台待摆清单'}
                className={`px-1.5 py-0.5 text-[11px] leading-snug rounded-md border transition-colors whitespace-nowrap shrink-0 font-medium ${
                  showChecklist
                    ? 'border-oni-oxygen/70 bg-oni-oxygen/15 text-oni-oxygen'
                    : 'border-oni-warm/50 bg-oni-warm/12 text-oni-warm hover:bg-oni-warm/20'
                }`}
              >
                待摆 {remainingTotal > 0 ? remainingTotal : '齐'}
              </button>
            </>
          )}
          {onChangeLayoutMode && (
            <>
              <span className="w-px h-3.5 bg-oni-border mx-0.5 shrink-0" />
              <button
                type="button"
                data-testid="bp-switch-to-sidebar"
                onClick={() => onChangeLayoutMode('sidebar')}
                title="切换回左侧栏布局"
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] leading-snug rounded-md border border-oni-border bg-oni-bg/70 text-oni-text-body hover:border-oni-oxygen hover:text-oni-oxygen transition-colors whitespace-nowrap shrink-0"
              >
                <PanelLeft className="w-3 h-3" />
                <span>侧栏</span>
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <aside className="w-[268px] shrink-0 h-full min-h-0 flex flex-col border-r border-oni-border bg-oni-surface overflow-hidden">
      {/* Search Bar */}
      <div className="p-2.5 border-b border-oni-border space-y-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-oni-text-subtle absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="搜建筑 / 导线 / 液气… ( / )"
              className="w-full pl-8 pr-7 py-1.5 text-xs rounded-md border border-oni-border bg-oni-bg text-oni-text placeholder:text-oni-text-subtle focus:outline-none focus:border-oni-oxygen"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                title="清空搜索 (Esc)"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-oni-text-subtle hover:text-oni-text-strong"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {onChangeLayoutMode && (
            <button
              type="button"
              data-testid="bp-switch-to-vanilla"
              onClick={() => onChangeLayoutMode('vanilla')}
              title="切换为原版底部建筑栏（九宫格 + 右侧详情）"
              className="inline-flex items-center gap-1 px-1.5 py-1.5 rounded-md border border-oni-border bg-oni-bg text-[10px] font-medium text-oni-text-muted hover:border-oni-oxygen hover:text-oni-oxygen transition-colors whitespace-nowrap shrink-0"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>原版</span>
            </button>
          )}
        </div>

        {trimmedQuery && (
          <div className="flex items-center justify-between gap-1 text-[10px] text-oni-text-subtle font-mono">
            <span>
              {searchEntries.length > 0 ? `匹配 ${searchEntries.length} 项 · ↑↓/Enter` : '无匹配项'}
            </span>
            <button
              type="button"
              data-testid="bp-clear-search"
              onClick={() => setQuery('')}
              className="text-oni-oxygen hover:underline font-sans shrink-0"
            >
              返回分类
            </button>
          </div>
        )}

        {/* Category Grid (collapsible to 1 compact row) */}
        {!trimmedQuery && (
          categoriesCollapsed ? (
            <div className="flex items-center gap-1">
              {(() => {
                const baseRow = BLUEPRINT_CATEGORY_META.slice(0, 3);
                const activeMeta = BLUEPRINT_CATEGORY_META.find((c) => c.id === activeCategory);
                const rowItems =
                  activeMeta && !baseRow.some((c) => c.id === activeMeta.id)
                    ? [activeMeta, ...baseRow.slice(0, 2)]
                    : baseRow;
                return rowItems.map((cat) => {
                  const active = activeCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      title={cat.label}
                      onClick={() => onChangeCategory(cat.id)}
                      className={`flex-1 min-w-0 px-1.5 py-1 text-[11px] rounded border transition-colors whitespace-nowrap truncate ${
                        active
                          ? 'bg-oni-oxygen/15 border-oni-oxygen/55 text-oni-oxygen font-semibold'
                          : 'bg-oni-bg/60 border-transparent text-oni-text-muted hover:text-oni-text-strong hover:bg-oni-surface-hover'
                      }`}
                    >
                      {cat.shortLabel}
                    </button>
                  );
                });
              })()}
              <button
                type="button"
                data-testid="bp-toggle-categories"
                onClick={() => setCategoriesCollapsed(false)}
                title={`展开全部分类（共 ${BLUEPRINT_CATEGORY_META.length} 类）`}
                className="inline-flex items-center justify-center gap-0.5 px-1.5 py-1 rounded border border-oni-border bg-oni-bg/80 text-[10px] text-oni-oxygen hover:border-oni-oxygen transition-colors whitespace-nowrap shrink-0"
              >
                <ChevronDown className="w-3 h-3" />
                <span>全部</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-1">
              {BLUEPRINT_CATEGORY_META.map((cat) => {
                const active = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    title={cat.label}
                    onClick={() => onChangeCategory(cat.id)}
                    className={`px-1.5 py-1 text-[11px] rounded border transition-colors whitespace-nowrap truncate ${
                      active
                        ? 'bg-oni-oxygen/15 border-oni-oxygen/55 text-oni-oxygen font-semibold'
                        : 'bg-oni-bg/60 border-transparent text-oni-text-muted hover:text-oni-text-strong hover:bg-oni-surface-hover'
                    }`}
                  >
                    {cat.shortLabel}
                  </button>
                );
              })}
              <button
                type="button"
                data-testid="bp-toggle-categories"
                onClick={() => setCategoriesCollapsed(true)}
                title="折叠分类栏（仅保留 1 行）"
                className="col-span-3 inline-flex items-center justify-center gap-1 px-1.5 py-1 text-[11px] rounded border border-oni-border/80 bg-oni-bg/40 text-oni-text-muted hover:text-oni-oxygen hover:border-oni-oxygen/50 transition-colors whitespace-nowrap"
              >
                <ChevronUp className="w-3 h-3" />
                <span>收起分类</span>
              </button>
            </div>
          )
        )}
      </div>

      {/* Collapsible Recents & Starred Favorites Strip */}
      {!trimmedQuery && hasQuickItems && (
        <div className="border-b border-oni-border bg-oni-bg/45 shrink-0">
          <div className="px-2 py-1.5 flex items-center justify-between gap-1">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setQuickTab('recents');
                  setQuickCollapsed(false);
                }}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] transition-colors whitespace-nowrap ${
                  quickTab === 'recents' && !quickCollapsed
                    ? 'bg-oni-surface text-oni-oxygen font-semibold border border-oni-border'
                    : 'text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                <Clock className="w-3 h-3" />
                <span>最近</span>
                <span className="font-mono tabular-nums text-[10px] opacity-80">
                  {recents.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuickTab('favorites');
                  setQuickCollapsed(false);
                }}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] transition-colors whitespace-nowrap ${
                  quickTab === 'favorites' && !quickCollapsed
                    ? 'bg-oni-surface text-oni-power font-semibold border border-oni-border'
                    : 'text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                <Star className="w-3 h-3" />
                <span>收藏</span>
                <span className="font-mono tabular-nums text-[10px] opacity-80">
                  {favorites.length}
                </span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setQuickCollapsed((v) => !v)}
              title={quickCollapsed ? '展开常用快捷区' : '折叠常用快捷区'}
              className="p-0.5 rounded text-oni-text-subtle hover:text-oni-text-strong"
            >
              {quickCollapsed ? (
                <ChevronRight className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
          {!quickCollapsed && (
            <div className="px-2 pb-2 max-h-40 overflow-y-auto">
              {visibleQuickItems.length === 0 ? (
                <div className="text-[11px] text-oni-text-subtle py-1 px-1">
                  {quickTab === 'favorites'
                    ? '点击下方元件右侧星标可置顶收藏'
                    : '选取过的元件会自动记录于此'}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1">{visibleQuickItems.map(renderQuickChip)}</div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Optional Workbench Pending Checklist */}
      {pendingChecklist.length > 0 && (
        <div className="border-b border-oni-border bg-oni-bg/50 shrink-0">
          <div className="px-2.5 py-1.5 flex items-center justify-between gap-1.5 text-xs text-oni-text-strong">
            <button
              type="button"
              onClick={() => setShowChecklist((v) => !v)}
              className="flex-1 min-w-0 flex items-center justify-between gap-1 text-left hover:text-oni-oxygen transition-colors"
            >
              <span className="font-semibold truncate">
                工作台待摆清单{linkedModuleName ? ` · ${linkedModuleName}` : ''}
              </span>
              <span className="font-mono tabular-nums text-[11px] text-oni-oxygen shrink-0">
                {remainingTotal > 0 ? `余 ${remainingTotal}` : '已摆齐'}
              </span>
            </button>
            {onOpenCalcSync && (
              <button
                type="button"
                onClick={onOpenCalcSync}
                title="打开右侧工作台联动与差异核算面板"
                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border transition-colors shrink-0 ${
                  workbenchDiffCount > 0
                    ? 'border-oni-power/60 bg-oni-power/15 text-oni-power hover:bg-oni-power/25'
                    : 'border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-oxygen hover:border-oni-oxygen/50'
                }`}
              >
                {workbenchDiffCount > 0 ? '去同步' : '核算'}
              </button>
            )}
          </div>
          {showChecklist && (
            <div className="px-2 pb-2 max-h-32 overflow-y-auto space-y-1">
              {renderPendingChecklistRows()}
            </div>
          )}
        </div>
      )}

      {/* Main Scrollable Palette Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-3">
        {/* Geyser category controls & quick natural foundation shortcuts */}
        {activeCategory === 'geysers' && !trimmedQuery && (
          <div className="rounded-lg border border-oni-border bg-oni-bg/60 p-2 space-y-2">
            <div className="space-y-1.5 text-[11px] text-oni-text-body">
              {onToggleAutoPlaceNeutronium && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoPlaceNeutronium}
                    onChange={(e) => onToggleAutoPlaceNeutronium(e.target.checked)}
                    className="rounded border-oni-border"
                  />
                  <span>放置时自动垫放 4 格中子质底座</span>
                </label>
              )}
              {onToggleShowGeyserSpouts && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showGeyserSpouts}
                    onChange={(e) => onToggleShowGeyserSpouts(e.target.checked)}
                    className="rounded border-oni-border"
                  />
                  <span>预览喷口格与附着点（超压参考）</span>
                </label>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(['neutronium', 'natural_tile'] as const).map((id) => {
                const def = catalogMap[id];
                if (!def) return null;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectBuilding(def)}
                    className={`px-2 py-1 rounded border text-[11px] transition-colors ${
                      selectedDefId === id
                        ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                        : 'border-oni-border bg-oni-surface text-oni-text-body hover:border-oni-oxygen'
                    }`}
                  >
                    {def.name}
                  </button>
                );
              })}
            </div>
            <div className="text-[10px] text-oni-text-subtle leading-snug">
              提示：喷口坐标经游戏源码核验；导出蓝图 Mod 时自动跳过不可建造地貌，并可在喷口生成定位便签。
            </div>
          </div>
        )}

        {/* Liquid & Gas Placement Brushes */}
        {activeCategory === 'liquid_brush' && !trimmedQuery && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-1 p-0.5 rounded-md border border-oni-border bg-oni-bg/70">
              <button
                type="button"
                onClick={() => setFluidSubTab('liquid')}
                className={`py-1 rounded text-[11px] transition-colors ${
                  fluidSubTab === 'liquid'
                    ? 'bg-oni-surface text-oni-oxygen font-semibold border border-oni-border'
                    : 'text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                液体 ({filteredLiquids.length})
              </button>
              <button
                type="button"
                onClick={() => setFluidSubTab('gas')}
                className={`py-1 rounded text-[11px] transition-colors ${
                  fluidSubTab === 'gas'
                    ? 'bg-oni-surface text-oni-oxygen font-semibold border border-oni-border'
                    : 'text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                气体 ({filteredGases.length})
              </button>
            </div>

            {fluidSubTab === 'gas' ? (
              <div className="space-y-2.5">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-oni-text-subtle">单格气压质量预设</div>
                  <div className="grid grid-cols-4 gap-1">
                    {GAS_MASS_PRESETS.map((p) => {
                      const active =
                        isGasToolActive && Math.abs(selectedGasMassKg - p.massKg) < 0.01;
                      return (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => onSelectGasBrush(selectedGasMaterialId, p.massKg)}
                          className={`px-1 py-1 rounded text-[11px] font-mono tabular-nums border transition-colors ${
                            active
                              ? 'bg-oni-oxygen/15 border-oni-oxygen text-oni-oxygen font-semibold'
                              : 'bg-oni-bg border-oni-border text-oni-text-muted hover:text-oni-text-strong'
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-oni-text-muted">自定义单格 kg</span>
                    <NumericInput
                      value={selectedGasMassKg}
                      min={0.01}
                      max={10000}
                      step={0.5}
                      allowDecimal
                      defaultValue={1.5}
                      onChange={(v) => onSelectGasBrush(selectedGasMaterialId, v)}
                      aria-label="气体单格质量 (kg)"
                      className="w-24 px-2 py-1 text-right font-mono tabular-nums text-xs rounded border border-oni-border bg-oni-bg text-oni-text focus:outline-none focus:border-oni-oxygen"
                    />
                  </div>
                </div>
                <div className="space-y-1 pt-1 border-t border-oni-border/70">
                  <div className="flex items-center justify-between text-[11px] text-oni-text-subtle">
                    <span className="font-semibold">可选气体（拖拽框选填充）</span>
                    <span className="font-mono tabular-nums">{filteredGases.length} 种</span>
                  </div>
                  {filteredGases.map((m) => {
                    const style = getGasVisualStyle(m.id);
                    const active = isGasToolActive && selectedGasMaterialId === m.id;
                    return (
                      <div
                        key={m.id}
                        className={`group flex items-center rounded-md border transition-colors ${
                          active
                            ? 'bg-oni-oxygen/12 border-oni-oxygen/60 text-oni-text-strong'
                            : 'bg-oni-bg/40 border-transparent hover:bg-oni-surface-hover text-oni-text-body'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectGasBrush(m.id, selectedGasMassKg)}
                          className="flex-1 min-w-0 flex items-center gap-2 px-2 py-1.5 text-left"
                        >
                          <span
                            className="w-5 h-5 rounded-full shrink-0 border"
                            style={{
                              background: `radial-gradient(circle at 35% 35%, ${style.mist} 0%, ${style.fill} 62%, ${style.stroke} 100%)`,
                              borderColor: style.stroke,
                            }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-medium truncate">{m.name}</div>
                            <div className="text-[11px] text-oni-text-subtle font-mono tabular-nums truncate">
                              {m.freezeTemp !== null ? `液化 ${m.freezeTemp}°C` : m.enName}
                            </div>
                          </div>
                        </button>
                        {renderFavoriteStar({ kind: 'gas', materialId: m.id })}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <>
                <div className="text-[11px] font-semibold text-oni-text-subtle">
                  水门印章（点选后跟随光标放置，F 翻转）
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onTriggerLiquidStamp('t_lock')}
                    title="进入光标跟随放置模式，按 F 水平镜像，左键落地"
                    className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-md border border-oni-border bg-oni-bg text-xs text-oni-text-strong hover:border-oni-oxygen hover:text-oni-oxygen transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>T 型水门</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onTriggerLiquidStamp('step_lock')}
                    title="进入光标跟随放置模式，按 F 水平镜像，左键落地"
                    className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-md border border-oni-border bg-oni-bg text-xs text-oni-text-strong hover:border-oni-oxygen hover:text-oni-oxygen transition-colors"
                  >
                    <Droplets className="w-3.5 h-3.5 shrink-0" />
                    <span>阶梯水门</span>
                  </button>
                </div>

                <div className="space-y-1.5 pt-1 border-t border-oni-border/70">
                  <div className="text-[11px] font-semibold text-oni-text-subtle">单格质量与液面档位</div>
                  <div className="grid grid-cols-3 gap-1">
                    {LIQUID_MASS_PRESETS.map((p) => {
                      const active =
                        isLiquidToolActive &&
                        selectedLiquidFillLevel === p.fillLevel &&
                        Math.abs(selectedLiquidMassKg - p.massKg) < 0.01;
                      return (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() =>
                            onSelectLiquidBrush(selectedLiquidMaterialId, p.massKg, p.fillLevel)
                          }
                          className={`px-1.5 py-1 rounded text-[11px] border transition-colors ${
                            active
                              ? 'bg-oni-oxygen/15 border-oni-oxygen text-oni-oxygen font-semibold'
                              : 'bg-oni-bg border-oni-border text-oni-text-muted hover:text-oni-text-strong'
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-oni-text-muted">自定义单格 kg</span>
                    <NumericInput
                      value={selectedLiquidMassKg}
                      min={0.001}
                      max={10000}
                      step={10}
                      allowDecimal
                      defaultValue={100}
                      onChange={(v) => {
                        const lv: LiquidFillLevel = v < 5 ? 'drop' : v < 500 ? 'half' : 'full';
                        onSelectLiquidBrush(selectedLiquidMaterialId, v, lv);
                      }}
                      aria-label="液体自定义单格质量 (kg)"
                      className="w-24 px-2 py-1 text-right font-mono tabular-nums text-xs rounded border border-oni-border bg-oni-bg text-oni-text focus:outline-none focus:border-oni-oxygen"
                    />
                  </div>
                </div>

                <div className="space-y-1 pt-1 border-t border-oni-border/70">
                  <div className="flex items-center justify-between text-[11px] text-oni-text-subtle">
                    <span className="font-semibold">可选液体介质（支持拖拽框选填池）</span>
                    <span className="font-mono tabular-nums">{filteredLiquids.length} 种</span>
                  </div>
                  <div className="space-y-1">
                    {filteredLiquids.map((m) => {
                      const style = getLiquidVisualStyle(m.id);
                      const active = isLiquidToolActive && selectedLiquidMaterialId === m.id;
                      return (
                        <div
                          key={m.id}
                          className={`group flex items-center rounded-md border transition-colors ${
                            active
                              ? 'bg-oni-oxygen/12 border-oni-oxygen/60 text-oni-text-strong'
                              : 'bg-oni-bg/40 border-transparent hover:bg-oni-surface-hover text-oni-text-body'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              onSelectLiquidBrush(
                                m.id,
                                selectedLiquidMassKg,
                                selectedLiquidFillLevel,
                              )
                            }
                            className="flex-1 min-w-0 flex items-center gap-2 px-2 py-1.5 text-left"
                          >
                            <span
                              className="w-5 h-5 rounded shrink-0 border border-oni-border/70 relative overflow-hidden bg-oni-bg/80"
                            >
                              <span
                                className="absolute inset-x-0 bottom-0 h-[72%]"
                                style={{
                                  background: `linear-gradient(180deg, ${style.surface} 0%, ${style.fill} 36%, ${style.deep} 100%)`,
                                }}
                              />
                              <span
                                className="absolute inset-x-0 top-[28%] h-[2px]"
                                style={{ backgroundColor: style.surface }}
                              />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-medium truncate">{m.name}</div>
                              <div className="text-[11px] text-oni-text-subtle font-mono tabular-nums truncate">
                                {m.freezeTemp !== null ? `${m.freezeTemp}°C` : '—'} ~{' '}
                                {m.boilTemp !== null ? `${m.boilTemp}°C` : '—'}
                              </div>
                            </div>
                          </button>
                          {renderFavoriteStar({ kind: 'liquid', materialId: m.id })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* Conduit / Pipe / 5-Tier Power Wire Brushes */}
        {conduitVariants.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-oni-text-subtle">
              管线与线缆（拖拽铺设，Tab 切换折向）
            </div>
            <div className="space-y-1">
              {conduitVariants.map((spec) => {
                const active = selectedConduitVariant === spec.id;
                const focused = highlightedKey === `conduit:${spec.id}`;
                return (
                  <div
                    key={spec.id}
                    className={`group flex items-center rounded-md border transition-colors ${
                      active
                        ? 'bg-oni-oxygen/12 border-oni-oxygen/60 text-oni-text-strong'
                        : focused
                          ? 'bg-oni-oxygen/10 border-oni-oxygen/50 text-oni-text-strong'
                          : 'bg-oni-bg/40 border-transparent hover:bg-oni-surface-hover text-oni-text-body'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectConduit(spec.id, spec.layer)}
                      className="flex-1 min-w-0 flex items-center gap-2 px-2 py-1.5 text-left"
                    >
                      {(() => {
                        const thumbStyle = getConduitThumbStyle(spec.id, 28);
                        return thumbStyle ? (
                          <span
                            aria-hidden="true"
                            className="w-7 h-7 rounded shrink-0 border border-oni-border/60 bg-oni-bg/80"
                            style={thumbStyle}
                          />
                        ) : (
                          <EntityIcon
                            category="building"
                            entityId={`conduit_${spec.id}`}
                            iconKey={`buildings/conduit_${spec.id}`}
                            name={spec.name}
                            accentColor={spec.color}
                            size={28}
                          />
                        );
                      })()}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium truncate">{spec.name}</div>
                        <div className="text-[11px] text-oni-text-subtle truncate">
                          {spec.maxWatts ? `上限 ${spec.maxWatts / 1000} kW · ` : ''}
                          {spec.massPerTileKg} kg/格
                        </div>
                      </div>
                    </button>
                    {renderFavoriteStar({
                      kind: 'conduit',
                      variant: spec.id,
                      layer: spec.layer,
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Building List (All Catalog + Structural + Ranching + Bridges + Logic) */}
        {((activeCategory !== 'liquid_brush' &&
          !(activeCategory === 'ranching_farm' && ranchSubTab !== 'buildings')) ||
          trimmedQuery) && (
          <div className="space-y-1.5">
            {activeCategory === 'ranching_farm' && !trimmedQuery && (
              <div className="grid grid-cols-3 gap-1 p-0.5 rounded-md border border-oni-border bg-oni-bg/70 mb-2">
                {(
                  [
                    { id: 'buildings', label: '建筑' },
                    { id: 'plants', label: `植物 ${filteredPlants.length}` },
                    { id: 'critters', label: `动物 ${filteredCritters.length}` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setRanchSubTab(t.id)}
                    className={`py-1 rounded text-[11px] transition-colors whitespace-nowrap ${
                      ranchSubTab === t.id
                        ? 'bg-oni-surface text-oni-oxygen font-semibold border border-oni-border'
                        : 'text-oni-text-muted hover:text-oni-text-strong'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between text-[11px] text-oni-text-subtle">
              <span className="font-semibold">
                {trimmedQuery ? '匹配建筑与元件' : '建筑与设备'}
              </span>
              <span className="font-mono tabular-nums">{filteredBuildings.length} 项</span>
            </div>
            {filteredBuildings.length === 0 ? (
              !trimmedQuery ? (
                <div className="py-6 text-center text-xs text-oni-text-subtle">
                  未找到匹配的建筑或元件
                </div>
              ) : null
            ) : (
              <div className="space-y-1">
                {filteredBuildings.map((def) => {
                  const active =
                    selectedDefId === def.id &&
                    !selectedConduitVariant &&
                    !isLiquidToolActive &&
                    !isGasToolActive;
                  const focused = highlightedKey === `building:${def.id}`;
                  return (
                    <div
                      key={def.id}
                      className={`group flex items-center rounded-md border transition-colors ${
                        active
                          ? 'bg-oni-oxygen/12 border-oni-oxygen/60 text-oni-text-strong'
                          : focused
                            ? 'bg-oni-oxygen/10 border-oni-oxygen/50 text-oni-text-strong'
                            : 'bg-oni-bg/40 border-transparent hover:bg-oni-surface-hover text-oni-text-body'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectBuilding(def)}
                        title={def.note || `${def.name} (${def.width}×${def.height})`}
                        className="flex-1 min-w-0 flex items-center gap-2 px-2 py-1.5 text-left"
                      >
                        <EntityIcon
                          category={def.geyserId ? 'geyser' : 'building'}
                          entityId={def.geyserId || def.id}
                          iconKey={def.iconKey}
                          name={def.name}
                          size={28}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="text-xs font-medium truncate">{def.name}</span>
                            {def.dlc === 'industrial_rev' && (
                              <span className="shrink-0 px-1 py-px rounded text-[9px] font-semibold bg-oni-mod/15 text-oni-mod border border-oni-mod/35 leading-tight">
                                MOD
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-oni-text-subtle font-mono tabular-nums truncate">
                            {def.width}×{def.height} · {BUILD_RULE_LABEL[def.buildRule] || def.buildRule}
                            {def.powerW
                              ? ` · ${def.powerW > 0 ? `${def.powerW}W` : `+${Math.abs(def.powerW)}W`}`
                              : ''}
                          </div>
                          {def.ports.length > 0 && !def.isBridge && def.objectLayer === 'building' && (() => {
                            const hasLiqIn = def.ports.some((p) => p.kind === 'liquid_in');
                            const hasLiqOut = def.ports.some((p) => p.kind === 'liquid_out');
                            const hasGasIn = def.ports.some((p) => p.kind === 'gas_in');
                            const hasGasOut = def.ports.some((p) => p.kind === 'gas_out');
                            const hasConv = def.ports.some((p) => p.kind === 'conveyor_in' || p.kind === 'conveyor_out');
                            if (!hasLiqIn && !hasLiqOut && !hasGasIn && !hasGasOut && !hasConv) return null;
                            return (
                              <div className="flex flex-wrap items-center gap-1 mt-0.5 text-[9px] leading-tight">
                                {(hasLiqIn || hasLiqOut) && (
                                  <span className="px-1 rounded bg-sky-500/12 text-sky-600 dark:text-sky-400">
                                    液{hasLiqIn ? '进' : ''}{hasLiqOut ? '出' : ''}
                                  </span>
                                )}
                                {(hasGasIn || hasGasOut) && (
                                  <span className="px-1 rounded bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                                    气{hasGasIn ? '进' : ''}{hasGasOut ? '出' : ''}
                                  </span>
                                )}
                                {hasConv && (
                                  <span className="px-1 rounded bg-amber-500/12 text-amber-600 dark:text-amber-400">
                                    轨
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      </button>
                      {renderFavoriteStar({ kind: 'building', defId: def.id })}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Ranching / Farming Sub-tabs when on plants or critters */}
        {activeCategory === 'ranching_farm' && ranchSubTab !== 'buildings' && !trimmedQuery && (
          <div className="grid grid-cols-3 gap-1 p-0.5 rounded-md border border-oni-border bg-oni-bg/70">
            {(
              [
                { id: 'buildings', label: '建筑' },
                { id: 'plants', label: `植物 ${filteredPlants.length}` },
                { id: 'critters', label: `动物 ${filteredCritters.length}` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setRanchSubTab(t.id)}
                className={`py-1 rounded text-[11px] transition-colors whitespace-nowrap ${
                  ranchSubTab === t.id
                    ? 'bg-oni-surface text-oni-oxygen font-semibold border border-oni-border'
                    : 'text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        {/* Matching Liquids & Gases inside global search */}
        {trimmedQuery && filteredLiquids.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-oni-text-subtle">
              <span className="font-semibold">匹配液体笔刷</span>
              <span className="font-mono tabular-nums">{filteredLiquids.length} 种</span>
            </div>
            <div className="space-y-1">
              {filteredLiquids.map((m) => {
                const style = getLiquidVisualStyle(m.id);
                const active = isLiquidToolActive && selectedLiquidMaterialId === m.id;
                const focused = highlightedKey === `liquid:${m.id}`;
                return (
                  <div
                    key={m.id}
                    className={`group flex items-center rounded-md border transition-colors ${
                      active
                        ? 'bg-oni-oxygen/12 border-oni-oxygen/60 text-oni-text-strong'
                        : focused
                          ? 'bg-oni-oxygen/10 border-oni-oxygen/50 text-oni-text-strong'
                          : 'bg-oni-bg/40 border-transparent hover:bg-oni-surface-hover text-oni-text-body'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onSelectLiquidBrush(m.id, selectedLiquidMassKg, selectedLiquidFillLevel)
                      }
                      className="flex-1 min-w-0 flex items-center gap-2 px-2 py-1.5 text-left"
                    >
                      <span
                        className="w-4 h-4 rounded shrink-0 border border-white/30"
                        style={{
                          background: `linear-gradient(180deg, ${style.surface} 0%, ${style.fill} 45%)`,
                        }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium truncate">{m.name}</div>
                        <div className="text-[11px] text-oni-text-subtle truncate">{m.enName}</div>
                      </div>
                    </button>
                    {renderFavoriteStar({ kind: 'liquid', materialId: m.id })}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {trimmedQuery && filteredGases.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-oni-text-subtle">
              <span className="font-semibold">匹配气体笔刷</span>
              <span className="font-mono tabular-nums">{filteredGases.length} 种</span>
            </div>
            <div className="space-y-1">
              {filteredGases.map((m) => {
                const style = getGasVisualStyle(m.id);
                const active = isGasToolActive && selectedGasMaterialId === m.id;
                const focused = highlightedKey === `gas:${m.id}`;
                return (
                  <div
                    key={m.id}
                    className={`group flex items-center rounded-md border transition-colors ${
                      active
                        ? 'bg-oni-oxygen/12 border-oni-oxygen/60 text-oni-text-strong'
                        : focused
                          ? 'bg-oni-oxygen/10 border-oni-oxygen/50 text-oni-text-strong'
                          : 'bg-oni-bg/40 border-transparent hover:bg-oni-surface-hover text-oni-text-body'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectGasBrush(m.id, selectedGasMassKg)}
                      className="flex-1 min-w-0 flex items-center gap-2 px-2 py-1.5 text-left"
                    >
                      <span
                        className="w-4 h-4 rounded shrink-0 border"
                        style={{ backgroundColor: style.fill, borderColor: style.stroke }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium truncate">{m.name}</div>
                        <div className="text-[11px] text-oni-text-subtle truncate">{m.enName}</div>
                      </div>
                    </button>
                    {renderFavoriteStar({ kind: 'gas', materialId: m.id })}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Plant Preview Brush List */}
        {((activeCategory === 'ranching_farm' && ranchSubTab === 'plants' && !trimmedQuery) ||
          (trimmedQuery && filteredPlants.length > 0)) && (
          <div className="space-y-1.5">
            {onTogglePlantWildMode && (
              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-md border border-oni-border bg-oni-bg/70">
                <button
                  type="button"
                  onClick={() => onTogglePlantWildMode(false)}
                  className={`py-1 rounded text-[11px] transition-colors ${
                    !plantWildMode
                      ? 'bg-oni-surface text-oni-bio font-semibold border border-oni-border'
                      : 'text-oni-text-muted hover:text-oni-text-strong'
                  }`}
                >
                  驯化农田
                </button>
                <button
                  type="button"
                  onClick={() => onTogglePlantWildMode(true)}
                  className={`py-1 rounded text-[11px] transition-colors ${
                    plantWildMode
                      ? 'bg-oni-surface text-amber-500 font-semibold border border-oni-border'
                      : 'text-oni-text-muted hover:text-oni-text-strong'
                  }`}
                >
                  野生自然土
                </button>
              </div>
            )}
            <div className="flex items-center justify-between text-[11px] text-oni-text-subtle">
              <span className="font-semibold">植物种植预览（点击放置 / 右键移除）</span>
              <span className="font-mono tabular-nums">{filteredPlants.length} 种</span>
            </div>
            <div className="space-y-1">
              {filteredPlants.map((p) => {
                const isHanging = HANGING_PLANT_IDS.has(p.id);
                const active = selectedPlantId === p.id;
                const focused = highlightedKey === `plant:${p.id}`;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectPlant(p.id, isHanging)}
                    className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md border text-left transition-colors ${
                      active
                        ? 'bg-oni-bio/15 border-oni-bio/60 text-oni-text-strong'
                        : focused
                          ? 'bg-oni-oxygen/10 border-oni-oxygen/50 text-oni-text-strong'
                          : 'bg-oni-bg/40 border-transparent hover:bg-oni-surface-hover text-oni-text-body'
                    }`}
                  >
                    <EntityIcon category="plant" entityId={p.id} name={p.name} size={28} />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium truncate">{p.name}</div>
                      <div className="text-[11px] text-oni-text-subtle truncate">
                        {plantWildMode
                          ? isHanging
                            ? '野生倒挂 · 贴自然土块下方'
                            : '野生种植 · 贴自然土块上方'
                          : isHanging
                            ? '吊挂种植 · 贴 180° 倒置农田砖下方'
                            : '直立种植 · 贴 0° 农田砖/种植箱上方'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Critter Preview Brush List */}
        {((activeCategory === 'ranching_farm' && ranchSubTab === 'critters' && !trimmedQuery) ||
          (trimmedQuery && filteredCritters.length > 0)) && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-oni-text-subtle">
              <span className="font-semibold">小动物预览（点击放置 / F翻转）</span>
              <span className="font-mono tabular-nums">{filteredCritters.length} 种</span>
            </div>
            <div className="space-y-1">
              {filteredCritters.map((c) => {
                const active = selectedCritterId === c.id;
                const focused = highlightedKey === `critter:${c.id}`;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectCritter(c.id)}
                    className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md border text-left transition-colors ${
                      active
                        ? 'bg-oni-power/15 border-oni-power/60 text-oni-text-strong'
                        : focused
                          ? 'bg-oni-oxygen/10 border-oni-oxygen/50 text-oni-text-strong'
                          : 'bg-oni-bg/40 border-transparent hover:bg-oni-surface-hover text-oni-text-body'
                    }`}
                  >
                    <EntityIcon category="critter" entityId={c.id} name={c.name} size={28} />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium truncate">{c.name}</div>
                      <div className="text-[11px] text-oni-text-subtle font-mono tabular-nums truncate">
                        {c.tilesPerCritter} 格{c.isAquatic ? '水' : '/只'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Empty global search fallback */}
        {trimmedQuery && searchEntries.length === 0 && (
          <div className="py-8 text-center text-xs text-oni-text-subtle">
            未找到匹配 “{trimmedQuery}” 的建筑、管线、液体或生物
          </div>
        )}
      </div>
    </aside>
  );
};
