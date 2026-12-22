import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Droplets,
  Download,
  Eye,
  EyeOff,
  FolderPlus,
  GitMerge,
  Leaf,
  Plus,
  Sparkles,
  Sprout,
  Trash2,
  Utensils,
  Wrench,
} from 'lucide-react';
import { CRITTERS, CRITTER_MAP, FOOD_RECIPES } from '../data/critters';
import { ALL_MATERIAL_MAP as MATERIAL_MAP } from '../data/activeCatalog';
import { EcoConverterSpec, WIKI_PLANTS, WIKI_PLANT_MAP } from '../data/plants';
import {
  DlcId,
  ExtraCritterDietSlot,
  IncubationBoostMode,
  PlantCritterBoost,
  PlantEntry,
  RanchEntry,
  ResolvedEggOutputMode,
  SeaquineMilkMode,
  TimeUnit,
} from '../types/oni';
import {
  applyCritterByproductProcessing,
  computeCritterEggAndSpaceMetrics,
  computeCritterMetabolismMult,
  computeReverseRanchPlan,
  formatRate,
  getCritterEffectivePreyKcal,
  getLivePreyExcessRatePerBreeder,
  getRequiredLivePreyHeadsPerPredatorUnit,
  LIVE_PREY_GROUP_META,
  resolveCritterDietsAndLivePredation,
  resolvePreferredPreyCritterId,
  type CritterEggAndSpaceMetrics,
} from '../utils/calculations';
import {
  HAPPINESS_BONUS_OPTIONS,
  OMELETTE_HEAT_TEMP_C,
  STORAGE_BIN_INACTIVATE_CYCLES,
  getEggModeShortLabel,
  getSeaquineMilkModeLabel,
} from '../utils/critterLifecycle';
import {
  getCritterEnvSpec,
  getEffectivePlantEnvSpec,
  isWildOnlyPlant,
} from '../data/envSpecs';
import { SHARED_CATALOG } from '../data/sharedCatalog';
import {
  PLANT_CRITTER_BOOST_OPTIONS,
  canPlantUseFlowerPot,
  computePlantEffectiveRates,
} from '../utils/plantGrowth';
import { getCritterDisplay, getPlantDisplay } from '../utils/entityDisplay';
import {
  buildCritterPickerOptions,
  buildPlantPickerOptions,
  buildRanchingPickerContext,
  resolveEffectivePickerValue,
  resolvePickerAddPlan,
} from '../utils/entityPickerOptions';
import { EntityIcon } from './EntityIcon';
import { EntityLabel } from './EntityLabel';
import { EntityPicker } from './EntityPicker';
import { EnvSpecLine } from './EnvSpecLine';
import { FoodProcessingPanel } from './FoodProcessingPanel';
import { NumericInput } from './NumericInput';
import { PlantMutationSelector } from './PlantMutationSelector';
import { RanchingReverseResultPanel } from './ranching/RanchingReverseResultPanel';
import { useDisplayPrefs } from '../utils/uiPrefs';

interface RanchingModuleProps {
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
  /** Independent draft workspace ranches (plannerRanches), isolated from colony ledger */
  ranches: RanchEntry[];
  onChangeRanches: (next: RanchEntry[]) => void;
  /** Independent draft workspace plants (plannerPlants), isolated from colony ledger */
  plants: PlantEntry[];
  onChangePlants: (next: PlantEntry[]) => void;
  activeMapName: string;
  ledgerRanchCount: number;
  ledgerPlantCount: number;
  onMergeDraftToLedger: (
    draftRanches: RanchEntry[],
    draftPlants: PlantEntry[],
  ) => {
    ranchesAdded: number;
    ranchesUpdated: number;
    plantsAdded: number;
    plantsUpdated: number;
  };
  onLoadDraftFromLedger: () => { ranchCount: number; plantCount: number };
  onJumpToLedger: () => void;
  activeCustomModuleName: string;
  onPushRanchToCurrentModule: (ranches: RanchEntry[], plants: PlantEntry[]) => string | null;
  onCreateModuleFromRanch: (ranches: RanchEntry[], plants: PlantEntry[]) => string | null;
  onJumpToWorkbench: () => void;
}

interface PlantOutputCandidate {
  plant: EcoConverterSpec;
  amountPerCycle: number;
}

interface CritterFeedCandidate {
  critterId: string;
  critterName: string;
  dietId: string;
  amountPerCycle: number;
  dlc: DlcId;
  isAquatic: boolean;
  isLiveGrazing?: boolean;
  domesticPerCritter?: number;
  wildPerCritter?: number;
}

interface MixQuickPreset {
  id: string;
  label: string;
  dlcRequired: DlcId[];
  ranches: Omit<RanchEntry, 'instanceId'>[];
  plants: Omit<PlantEntry, 'instanceId'>[];
}

const MIX_QUICK_PRESETS: MixQuickPreset[] = [
  {
    id: 'mix_seaquine_clampum',
    label: '海马 ×2 + 巨钳蚌 ×1 (珍珠 1:2 闭环)',
    dlcRequired: ['base', 'aquatic'],
    ranches: [
      {
        critterId: 'seaquine',
        dietId: 'pearl_seaquine',
        count: 2,
        tameHappy: true,
        aquaticGroomed: true,
        plantMode: 'domestic',
      },
    ],
    plants: [{ plantId: 'plant_clampum', count: 1, wild: false }],
  },
  {
    id: 'mix_beakon_starnacle_coral',
    label: '灯喙鱼 ×2 + 藤壶星 ×1 + 烟囱珊瑚 ×2 (1:2:2 珊瑚礁制氧)',
    dlcRequired: ['base', 'aquatic'],
    ranches: [
      {
        critterId: 'beakon',
        dietId: 'phosphorite_beakon',
        count: 2,
        tameHappy: true,
        aquaticGroomed: true,
        plantMode: 'domestic',
      },
    ],
    plants: [
      { plantId: 'plant_starnacle', count: 1, wild: false },
      { plantId: 'plant_flue_coral', count: 2, wild: false },
    ],
  },
  {
    id: 'mix_orehull_kelp',
    label: '矿甲龟 ×4 + 塔藻 ×4 (海苔产铁矿 + 污染泥)',
    dlcRequired: ['base', 'aquatic'],
    ranches: [
      {
        critterId: 'orehull',
        dietId: 'nori_orehull',
        count: 4,
        tameHappy: true,
        aquaticGroomed: true,
        plantMode: 'domestic',
      },
    ],
    plants: [{ plantId: 'plant_aquatic_kelp', count: 4, wild: false }],
  },
  {
    id: 'mix_glosquid_tublia',
    label: '彩斑鱿 ×2 + 管虫 ×4 (2株养1只 · 深渊晶石)',
    dlcRequired: ['base', 'aquatic'],
    ranches: [
      {
        critterId: 'glo_squid',
        dietId: 'tublia_glo_squid',
        count: 2,
        tameHappy: true,
        aquaticGroomed: true,
        plantMode: 'domestic',
      },
    ],
    plants: [{ plantId: 'plant_tublia', count: 4, wild: false }],
  },
  {
    id: 'mix_seal_bonbon',
    label: '栓角海豹 ×2 + 糖心树 ×1 (花蜜 1:2 闭环)',
    dlcRequired: ['base', 'frosty'],
    ranches: [
      {
        critterId: 'spigot_seal',
        dietId: 'nectar_seal',
        count: 2,
        tameHappy: true,
        aquaticGroomed: false,
        plantMode: 'domestic',
      },
    ],
    plants: [{ plantId: 'plant_bonbon_tree', count: 1, wild: false }],
  },
  {
    id: 'mix_rhex_dartle_dew',
    label: '霸王鹦 ×4 + 逸蜥 ×15 + 露珠藤 ×30 (活体捕食·净产浓盐冰)',
    dlcRequired: ['base', 'prehistoric'],
    ranches: [
      {
        critterId: 'rhex',
        dietId: 'live_dartle_rhex',
        count: 4,
        tameHappy: true,
        aquaticGroomed: false,
        plantMode: 'domestic',
        eggMode: 'hatch_drown',
        preferredPreyCritterId: 'dartle',
      },
      {
        critterId: 'dartle',
        dietId: 'dew_dartle',
        count: 15,
        tameHappy: true,
        aquaticGroomed: false,
        plantMode: 'domestic',
        eggMode: 'hatch_live_prey',
      },
    ],
    plants: [{ plantId: 'plant_dewdripper', count: 30, wild: false }],
  },
  {
    id: 'mix_jawbo_pacu',
    label: '颚鱼 ×2 + 帕库鱼 ×5 (活体捕食·产铁锈闭环)',
    dlcRequired: ['base', 'prehistoric'],
    ranches: [
      {
        critterId: 'jawbo',
        dietId: 'live_pacu_jawbo',
        count: 2,
        tameHappy: true,
        aquaticGroomed: true,
        plantMode: 'domestic',
        eggMode: 'hatch_starve',
        preferredPreyCritterId: 'pacu',
      },
      {
        critterId: 'pacu',
        dietId: 'algae_pacu',
        count: 5,
        tameHappy: true,
        aquaticGroomed: true,
        plantMode: 'domestic',
        eggMode: 'hatch_live_prey',
      },
    ],
    plants: [],
  },
];

function shortName(full: string): string {
  return full.split('(')[0].trim();
}

export const RanchingModule: React.FC<RanchingModuleProps> = ({
  enabledDlcs,
  timeUnit,
  ranches,
  onChangeRanches,
  plants,
  onChangePlants,
  activeMapName,
  ledgerRanchCount,
  ledgerPlantCount,
  onMergeDraftToLedger,
  onLoadDraftFromLedger,
  onJumpToLedger,
  activeCustomModuleName,
  onPushRanchToCurrentModule,
  onCreateModuleFromRanch,
  onJumpToWorkbench,
}) => {
  const [mode, setMode] = useState<'forward' | 'reverse'>('forward');
  const [selectedCritterId, setSelectedCritterId] = useState<string>('stone_hatch');
  const [selectedPlantId, setSelectedPlantId] = useState<string>('plant_clampum');
  const [selectedSupplierByCritter, setSelectedSupplierByCritter] = useState<
    Record<string, string>
  >({});
  const [expandedTimelineById, setExpandedTimelineById] = useState<Record<string, boolean>>({});
  const [expandedAdvancedById, setExpandedAdvancedById] = useState<Record<string, boolean>>({});
  const [hiddenFeedableByPlantId, setHiddenFeedableByPlantId] = useState<Record<string, boolean>>(
    {},
  );
  const [hiddenCompanionByKey, setHiddenCompanionByKey] = useState<Record<string, boolean>>({});
  const toggleHiddenCompanion = (key: string) =>
    setHiddenCompanionByKey((prev) => ({ ...prev, [key]: !prev[key] }));
  const [showQuickPresets, setShowQuickPresets] = useState<boolean>(false);
  const [actionToast, setActionToast] = useState<{
    text: string;
    target?: 'workbench' | 'ledger';
  } | null>(null);
  const { showEnvSpecs, showMachineDetails } = useDisplayPrefs();

  // Reverse planner state
  const [targetDupes, setTargetDupes] = useState<number>(12);
  const [selectedRecipeId, setSelectedRecipeId] = useState<string>('barbeque');
  const [reverseAquaticGroomed, setReverseAquaticGroomed] = useState<boolean>(true);

  const availableCritters = useMemo(
    () => CRITTERS.filter((c) => enabledDlcs.includes(c.dlc)),
    [enabledDlcs],
  );

  const availablePlants = useMemo(
    () => WIKI_PLANTS.filter((p) => enabledDlcs.includes(p.dlc)),
    [enabledDlcs],
  );

  const availableRecipes = useMemo(
    () => FOOD_RECIPES.filter((r) => enabledDlcs.includes(r.dlc)),
    [enabledDlcs],
  );

  const effectiveRecipeId = availableRecipes.some((r) => r.id === selectedRecipeId)
    ? selectedRecipeId
    : availableRecipes[0]?.id || 'barbeque';

  // Index enabled plants by their output materialId (for automatic Critter -> Plant ratio matching!)
  const plantsByOutputMaterial = useMemo(() => {
    const map = new Map<string, PlantOutputCandidate[]>();
    for (const p of availablePlants) {
      for (const out of p.outputs) {
        if (out.amountPerCycle <= 0) continue;
        const list = map.get(out.materialId) || [];
        list.push({ plant: p, amountPerCycle: out.amountPerCycle });
        map.set(out.materialId, list);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => b.amountPerCycle - a.amountPerCycle);
    }
    return map;
  }, [availablePlants]);

  // Resolve a critter diet's livePlant specification to its canonical EcoConverterSpec in WIKI_PLANTS
  const resolveLivePlantSpec = (
    lp?: { plantId?: string; plantName: string; enPlantName: string },
  ): EcoConverterSpec | undefined => {
    if (!lp) return undefined;
    if (lp.plantId && WIKI_PLANT_MAP[lp.plantId]) return WIKI_PLANT_MAP[lp.plantId];
    return WIKI_PLANTS.find((p) => {
      const pClean = p.name.split('(')[0].trim();
      return (
        p.name.includes(lp.plantName) ||
        lp.plantName.includes(pClean) ||
        p.enName.toLowerCase().includes(lp.enPlantName.toLowerCase())
      );
    });
  };

  // Index enabled critters by the feed materialId they eat (for reverse Plant -> Critter capacity hint!)
  const crittersByFeedMaterial = useMemo(() => {
    const map = new Map<string, CritterFeedCandidate[]>();
    for (const c of availableCritters) {
      for (const d of c.diets) {
        if (d.dlc && !enabledDlcs.includes(d.dlc)) continue;
        if (!d.input || d.input.amountPerCycle <= 0) continue;
        const list = map.get(d.input.materialId) || [];
        list.push({
          critterId: c.id,
          critterName: shortName(c.name),
          dietId: d.id,
          amountPerCycle: d.input.amountPerCycle,
          dlc: c.dlc,
          isAquatic: c.isAquatic,
        });
        map.set(d.input.materialId, list);
      }
    }
    return map;
  }, [availableCritters]);

  // Index enabled critters by the live plantId they graze directly (e.g. Drecko -> Balm Lily / Pincha / Mealwood)
  const crittersByLivePlantId = useMemo(() => {
    const map = new Map<string, CritterFeedCandidate[]>();
    for (const c of availableCritters) {
      for (const d of c.diets) {
        if (!d.livePlant || d.livePlant.domesticPerCritter <= 0) continue;
        const ps = resolveLivePlantSpec(d.livePlant);
        if (!ps) continue;
        const list = map.get(ps.id) || [];
        list.push({
          critterId: c.id,
          critterName: shortName(c.name),
          dietId: d.id,
          amountPerCycle: d.livePlant.domesticPerCritter,
          dlc: c.dlc,
          isAquatic: c.isAquatic,
          isLiveGrazing: true,
          domesticPerCritter: d.livePlant.domesticPerCritter,
          wildPerCritter: d.livePlant.wildPerCritter,
        });
        map.set(ps.id, list);
      }
    }
    return map;
  }, [availableCritters]);

  const upsertMatchingPlant = (
    plantId: string,
    count: number,
    wild: boolean,
    opts?: { flowerPot?: boolean; keepExistingBoosts?: boolean },
  ) => {
    const targetCount = Math.max(1, Math.ceil(count));
    const wildOnly = isWildOnlyPlant(plantId);
    const effectiveWild = wildOnly || wild;
    const effectiveFlowerPot = !effectiveWild && Boolean(opts?.flowerPot);

    const existing = plants.find((p) => p.plantId === plantId);
    if (existing) {
      onChangePlants(
        plants.map((p) =>
          p.instanceId === existing.instanceId
            ? opts?.keepExistingBoosts
              ? { ...p, count: targetCount }
              : {
                  ...p,
                  wild: effectiveWild,
                  flowerPot: effectiveFlowerPot,
                  farmerTouch: effectiveWild ? false : p.farmerTouch,
                  count: targetCount,
                }
            : p,
        ),
      );
      return;
    }
    onChangePlants([
      {
        instanceId: `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        plantId,
        count: targetCount,
        wild: effectiveWild,
        flowerPot: effectiveFlowerPot,
      },
      ...plants,
    ]);
  };

  const addDeltaMatchingPlant = (plantId: string, addCount: number, defaultWild = false) => {
    const delta = Math.max(1, Math.ceil(addCount));
    const existing = plants.find((p) => p.plantId === plantId);
    if (existing) {
      onChangePlants(
        plants.map((p) =>
          p.instanceId === existing.instanceId ? { ...p, count: p.count + delta } : p,
        ),
      );
      return;
    }
    onChangePlants([
      {
        instanceId: `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        plantId,
        count: delta,
        wild: defaultWild,
      },
      ...plants,
    ]);
  };

  const upsertMatchingCritter = (
    cand: CritterFeedCandidate,
    count: number,
    plantMode: 'domestic' | 'wild' = 'domestic',
  ) => {
    const targetCount = Math.max(1, Math.floor(count));
    const existing = ranches.find(
      (r) => r.critterId === cand.critterId && r.dietId === cand.dietId,
    );
    if (existing) {
      onChangeRanches(
        ranches.map((r) =>
          r.instanceId === existing.instanceId
            ? { ...r, count: targetCount, plantMode: cand.isLiveGrazing ? plantMode : r.plantMode }
            : r,
        ),
      );
      return;
    }
    onChangeRanches([
      {
        instanceId: `r-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        critterId: cand.critterId,
        dietId: cand.dietId,
        count: targetCount,
        tameHappy: true,
        aquaticGroomed: cand.isAquatic,
        plantMode,
      },
      ...ranches,
    ]);
  };

  const upsertLivePreyRanch = (preyCritterId: string, neededHeadsPerCycle: number) => {
    const preySpec = CRITTER_MAP[preyCritterId];
    if (!preySpec || neededHeadsPerCycle <= 1e-6) return;
    const existing =
      ranches.find((r) => r.critterId === preyCritterId && r.eggMode === 'hatch_live_prey') ||
      ranches.find((r) => r.critterId === preyCritterId);
    const perBreeder = getLivePreyExcessRatePerBreeder(preyCritterId, {
      tameHappy: existing ? existing.tameHappy : true,
      aquaticGroomed: existing ? existing.aquaticGroomed : preySpec.isAquatic,
      happinessBonus: existing?.happinessBonus ?? 0,
      seaquineMilkMode: existing?.seaquineMilkMode,
    });
    if (perBreeder <= 1e-6) return;
    const targetCount = Math.max(1, Math.ceil(neededHeadsPerCycle / perBreeder - 1e-6));
    if (existing) {
      onChangeRanches(
        ranches.map((r) =>
          r.instanceId === existing.instanceId
            ? { ...r, eggMode: 'hatch_live_prey', count: Math.max(r.count, targetCount) }
            : r,
        ),
      );
      return;
    }
    const defaultDiet =
      preySpec.diets.find((d) => !d.dlc || enabledDlcs.includes(d.dlc)) || preySpec.diets[0];
    onChangeRanches([
      {
        instanceId: `r-prey-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        critterId: preySpec.id,
        dietId: defaultDiet?.id || '',
        count: targetCount,
        tameHappy: true,
        aquaticGroomed: preySpec.isAquatic,
        plantMode: 'domestic',
        eggMode: 'hatch_live_prey',
      },
      ...ranches,
    ]);
  };

  const handleLoadMixQuickPreset = (preset: MixQuickPreset) => {
    const ts = Date.now();
    onChangeRanches(
      preset.ranches.map((r, i) => ({
        ...r,
        instanceId: `r-mix-${ts}-${i}`,
      })),
    );
    onChangePlants(
      preset.plants.map((p, i) => ({
        ...p,
        instanceId: `p-mix-${ts}-${i}`,
      })),
    );
  };

  const updateRanch = (instanceId: string, patch: Partial<RanchEntry>) => {
    onChangeRanches(
      ranches.map((r) => (r.instanceId === instanceId ? { ...r, ...patch } : r)),
    );
  };

  const removeRanch = (instanceId: string) => {
    onChangeRanches(ranches.filter((r) => r.instanceId !== instanceId));
  };

  const updatePlant = (instanceId: string, patch: Partial<PlantEntry>) => {
    onChangePlants(
      plants.map((p) => (p.instanceId === instanceId ? { ...p, ...patch } : p)),
    );
  };

  const removePlant = (instanceId: string) => {
    onChangePlants(plants.filter((p) => p.instanceId !== instanceId));
  };

  // Forward aggregate summary (Critters + Planted Crops + Internal Co-Cultivation Balance!)
  const forwardSummary = useMemo(() => {
    const critterInputs: Record<string, number> = {};
    const critterOutputs: Record<string, number> = {};
    const plantInputs: Record<string, number> = {};
    const plantOutputs: Record<string, number> = {};

    const livePlants: Array<{
      critterName: string;
      plantId?: string;
      plantName: string;
      count: number;
      domesticCount: number;
      wildCount: number;
      installedCount: number;
      mode: 'domestic' | 'wild';
      fertNote?: string;
    }> = [];

    const plantedCountById: Record<string, number> = {};
    let totalStables = 0;
    let totalCritterTiles = 0;
    let totalEggsPerCycle = 0;
    let totalKcalRawMeat = 0;
    let totalDomesticPlants = 0;
    let totalWildPlants = 0;

    const getMeatKcalPerKg = (meatMatId: string): number =>
      meatMatId === 'pacu_fillet' || meatMatId === 'shellfish_meat'
        ? 1600
        : meatMatId === 'prehistoric_pacu_fillet'
          ? (4 * 2800) / 6
          : meatMatId === 'tough_meat'
            ? (3.2 * 5000) / 6
            : meatMatId === 'squid_meat'
              ? 800
              : 2000;

    // 1. Planted Crops FIRST so internal material supply is ready for multi-diet deduction
    const spacedOutEnabled = enabledDlcs.includes('spaced_out');
    let totalMutatedPlants = 0;
    let hasExuberantGerms = false;
    const baselineProd = new Map<string, number>();
    const baselineCons = new Map<string, number>();
    const addBaseProd = (matId: string, amount: number) => {
      if (amount > 1e-6) {
        baselineProd.set(matId, (baselineProd.get(matId) || 0) + amount);
      }
    };
    const addBaseCons = (matId: string, amount: number) => {
      if (amount > 1e-6) {
        baselineCons.set(matId, (baselineCons.get(matId) || 0) + amount);
      }
    };

    const predatoryPlantInputs: Array<{
      uid: string;
      plantId: string;
      count: number;
      wild: boolean;
      flowerPot?: boolean;
      critterBoost?: PlantCritterBoost;
      farmerTouch?: boolean;
      mutation?: PlantEntry['mutation'];
      preferredPreyCritterId?: string;
    }> = [];

    for (const p of plants) {
      const spec = WIKI_PLANT_MAP[p.plantId];
      if (!spec || !enabledDlcs.includes(spec.dlc) || p.count <= 0) continue;
      plantedCountById[p.plantId] = (plantedCountById[p.plantId] || 0) + p.count;
      const rates = computePlantEffectiveRates(spec, {
        count: p.count,
        wild: p.wild,
        flowerPot: p.flowerPot,
        critterBoost: p.critterBoost,
        farmerTouch: p.farmerTouch,
        mutation: p.mutation,
        spacedOutEnabled,
      });
      if (rates.effectiveWild) totalWildPlants += p.count;
      else totalDomesticPlants += p.count;
      if (rates.mutation !== 'original') {
        totalMutatedPlants += p.count;
        if (rates.mutation === 'rottenHeaps') hasExuberantGerms = true;
      }

      for (const inp of rates.inputs) {
        plantInputs[inp.materialId] = (plantInputs[inp.materialId] || 0) + inp.amountPerCycle;
        addBaseCons(inp.materialId, inp.amountPerCycle);
      }
      for (const out of rates.outputs) {
        plantOutputs[out.materialId] = (plantOutputs[out.materialId] || 0) + out.amountPerCycle;
        addBaseProd(out.materialId, out.amountPerCycle);
      }
      if (spec.livePrey) {
        predatoryPlantInputs.push({
          uid: p.instanceId,
          plantId: p.plantId,
          count: p.count,
          wild: p.wild,
          flowerPot: p.flowerPot,
          critterBoost: p.critterBoost,
          farmerTouch: p.farmerTouch,
          mutation: p.mutation,
          preferredPreyCritterId: p.preferredPreyCritterId,
        });
      }
    }

    // 2. Precompute Critter Metrics & Fixed Internal Supply (for multi-diet & live-prey matching)
    const activeRanches: Array<{
      entry: RanchEntry;
      spec: (typeof CRITTER_MAP)[string];
      mult: number;
      metrics: CritterEggAndSpaceMetrics;
    }> = [];
    const critterMetricsMap: Record<string, CritterEggAndSpaceMetrics> = {};

    for (const r of ranches) {
      const c = CRITTER_MAP[r.critterId];
      if (!c || !enabledDlcs.includes(c.dlc) || r.count <= 0) continue;
      const mult = computeCritterMetabolismMult(c.isAquatic, r.tameHappy, r.aquaticGroomed);
      const metrics = computeCritterEggAndSpaceMetrics(
        c,
        r.count,
        r.tameHappy,
        r.aquaticGroomed,
        r.eggMode,
        r.incubationBoost,
        r.seaquineMilkMode,
        r.happinessBonus,
      );
      activeRanches.push({ entry: r, spec: c, mult, metrics });
      critterMetricsMap[r.instanceId] = metrics;

      // Seed internal supply with fixed critter lifecycle outputs (meat, raw egg, shearing, shells, death drops)
      if (metrics.meatKgPerCycle > 0) {
        addBaseProd(metrics.meatMaterialId, metrics.meatKgPerCycle);
      }
      if (metrics.rawEggKgPerCycle > 0) {
        addBaseProd(
          metrics.eggMode === 'bin_heat_omelette' ? 'omelette' : 'raw_egg',
          metrics.rawEggKgPerCycle,
        );
      }
      const fixedRaw: Array<{ materialId: string; amountPerCycle: number; sourceTag: string }> = [];
      if (metrics.starvationPassiveOutput && metrics.starvationPassiveOutput.amountPerCycle > 0) {
        fixedRaw.push({
          materialId: metrics.starvationPassiveOutput.materialId,
          amountPerCycle: metrics.starvationPassiveOutput.amountPerCycle,
          sourceTag: c.name,
        });
      }
      if (c.shearingOutputs) {
        for (const sh of c.shearingOutputs) {
          if (c.id === 'seaquine' && sh.materialId === 'ovolene') {
            if (metrics.seaquineOvoleneKgPerCycle > 0) {
              fixedRaw.push({
                materialId: 'ovolene',
                amountPerCycle: metrics.seaquineOvoleneKgPerCycle,
                sourceTag: c.name,
              });
            }
          } else {
            fixedRaw.push({
              materialId: sh.materialId,
              amountPerCycle: sh.amountPerCycle * r.count * mult,
              sourceTag: c.name,
            });
          }
        }
      }
      if (metrics.eggShellKgPerCycle > 0) {
        fixedRaw.push({
          materialId: 'egg_shell',
          amountPerCycle: metrics.eggShellKgPerCycle,
          sourceTag: c.name,
        });
      }
      for (const bonus of metrics.crackBonusOutputs) {
        fixedRaw.push({
          materialId: bonus.materialId,
          amountPerCycle: bonus.amountPerCycle,
          sourceTag: c.name,
        });
      }
      for (const drop of metrics.deathDropOutputs) {
        fixedRaw.push({
          materialId: drop.materialId,
          amountPerCycle: drop.amountPerCycle,
          sourceTag: c.name,
        });
      }
      const fixedProc = applyCritterByproductProcessing(fixedRaw, r.processingOptions);
      for (const inp of fixedProc.extraInputs) addBaseCons(inp.materialId, inp.amountPerCycle);
      for (const out of fixedProc.finalOutputs) addBaseProd(out.materialId, out.amountPerCycle);

      // Deterministic single-diet inputs/outputs match stage1StaticEntities & colonyBalance
      const primaryDiet = c.diets.find((d) => d.id === r.dietId) || c.diets[0];
      const hasExtras = Boolean(
        primaryDiet &&
          r.extraDiets &&
          r.extraDiets.some((ex) => ex && ex.dietId && ex.dietId !== primaryDiet.id),
      );
      if (primaryDiet && !hasExtras) {
        if (primaryDiet.input) {
          addBaseCons(primaryDiet.input.materialId, primaryDiet.input.amountPerCycle * r.count * mult);
        }
        const dietRaw = primaryDiet.outputs.map((out) => ({
          materialId: out.materialId,
          amountPerCycle: out.amountPerCycle * r.count * mult,
          sourceTag: c.name,
        }));
        if (dietRaw.length > 0) {
          const dietProc = applyCritterByproductProcessing(dietRaw, r.processingOptions);
          for (const inp of dietProc.extraInputs) addBaseCons(inp.materialId, inp.amountPerCycle);
          for (const out of dietProc.finalOutputs) addBaseProd(out.materialId, out.amountPerCycle);
        }
      }
    }

    const availableInternalMaterialSupply = new Map<string, number>();
    for (const [matId, prodAmt] of baselineProd.entries()) {
      const netAvail = Math.max(0, prodAmt - (baselineCons.get(matId) || 0));
      if (netAvail > 1e-6) {
        availableInternalMaterialSupply.set(matId, netAvail);
      }
    }

    const predationResult = resolveCritterDietsAndLivePredation({
      critters: activeRanches.map(({ entry: r }) => ({
        uid: r.instanceId,
        critterId: r.critterId,
        dietId: r.dietId,
        count: r.count,
        tameHappy: r.tameHappy,
        aquaticGroomed: r.aquaticGroomed,
        eggMode: r.eggMode,
        incubationBoost: r.incubationBoost,
        seaquineMilkMode: r.seaquineMilkMode,
        happinessBonus: r.happinessBonus,
        preferredPreyCritterId: r.preferredPreyCritterId,
        extraDiets: r.extraDiets,
      })),
      critterMetrics: critterMetricsMap,
      plants: predatoryPlantInputs,
      availableInternalMaterialSupply,
      spacedOutEnabled,
    });

    // 3. Emit Resolved Critter Flows (Multi-Diet + Fixed Lifecycle + Live-Prey Overflow Meat)
    for (const { entry: r, spec: c, mult, metrics } of activeRanches) {
      const breakdown = predationResult.dietBreakdowns[r.instanceId];
      const fallbackDiet = c.diets.find((d) => d.id === r.dietId) || c.diets[0];
      const resolvedSlots = breakdown?.slots || [
        {
          slotIndex: 0,
          dietId: fallbackDiet.id,
          diet: fallbackDiet,
          isPrimary: true,
          share: 1,
          effectiveScale: r.count * mult,
          preferredPreyCritterId: r.preferredPreyCritterId,
        },
      ];

      totalStables += metrics.roomsNeeded96;
      totalCritterTiles += metrics.totalTilesNeeded;
      totalEggsPerCycle += metrics.totalEggsPerCycle;

      const rawByproducts: Array<{ materialId: string; amountPerCycle: number; sourceTag: string }> =
        [];

      for (const slot of resolvedSlots) {
        if (slot.effectiveScale <= 1e-6) continue;
        const diet = slot.diet;
        if (diet.input) {
          critterInputs[diet.input.materialId] =
            (critterInputs[diet.input.materialId] || 0) +
            diet.input.amountPerCycle * slot.effectiveScale;
        }
        if (diet.livePlant) {
          const lpSpec = resolveLivePlantSpec(diet.livePlant);
          const domesticCount = Math.ceil(
            diet.livePlant.domesticPerCritter * slot.effectiveScale - 1e-6,
          );
          const wildCount = Math.ceil(diet.livePlant.wildPerCritter * slot.effectiveScale - 1e-6);
          const plantCount = r.plantMode === 'domestic' ? domesticCount : wildCount;
          const installedCount = lpSpec ? plantedCountById[lpSpec.id] || 0 : 0;
          const shortfallCount = Math.max(0, plantCount - installedCount);

          let fertNote: string | undefined;
          if (r.plantMode === 'domestic' && diet.livePlant.plantFertilizer) {
            if (shortfallCount > 0) {
              const fertTotal = diet.livePlant.plantFertilizer.amountPerCycle * shortfallCount;
              critterInputs[diet.livePlant.plantFertilizer.materialId] =
                (critterInputs[diet.livePlant.plantFertilizer.materialId] || 0) + fertTotal;
              const fm = MATERIAL_MAP[diet.livePlant.plantFertilizer.materialId];
              fertNote = `未配部分需施肥 ${fm?.name || diet.livePlant.plantFertilizer.materialId} ${formatRate(
                fertTotal,
                diet.livePlant.plantFertilizer.materialId,
                timeUnit,
              )}`;
            } else {
              fertNote = '肥料已计入种植清单';
            }
          }
          livePlants.push({
            critterName: shortName(c.name),
            plantId: lpSpec?.id,
            plantName: diet.livePlant.plantName,
            count: plantCount,
            domesticCount,
            wildCount,
            installedCount,
            mode: r.plantMode,
            fertNote,
          });
        }
        const outMult = slot.outputMultiplier ?? 1;
        for (const out of diet.outputs) {
          rawByproducts.push({
            materialId: out.materialId,
            amountPerCycle: out.amountPerCycle * slot.effectiveScale * outMult,
            sourceTag: c.name,
          });
        }
      }

      if (metrics.meatKgPerCycle > 0) {
        critterOutputs[metrics.meatMaterialId] =
          (critterOutputs[metrics.meatMaterialId] || 0) + metrics.meatKgPerCycle;
        totalKcalRawMeat += metrics.meatKgPerCycle * getMeatKcalPerKg(metrics.meatMaterialId);
      }
      if (metrics.rawEggKgPerCycle > 0) {
        const isAutoOmelette = metrics.eggMode === 'bin_heat_omelette';
        const eggMatKey = isAutoOmelette ? 'omelette' : 'raw_egg';
        critterOutputs[eggMatKey] = (critterOutputs[eggMatKey] || 0) + metrics.rawEggKgPerCycle;
        totalKcalRawMeat += metrics.rawEggKgPerCycle * (isAutoOmelette ? 2800 : 1600);
      }

      if (metrics.starvationPassiveOutput && metrics.starvationPassiveOutput.amountPerCycle > 0) {
        rawByproducts.push({
          materialId: metrics.starvationPassiveOutput.materialId,
          amountPerCycle: metrics.starvationPassiveOutput.amountPerCycle,
          sourceTag: `${c.name}散养区活体(约${Math.round(metrics.starvationLiveCount)}只)`,
        });
      }
      if (c.shearingOutputs) {
        for (const sh of c.shearingOutputs) {
          if (c.id === 'seaquine' && sh.materialId === 'ovolene') {
            if (metrics.seaquineOvoleneKgPerCycle > 0) {
              rawByproducts.push({
                materialId: 'ovolene',
                amountPerCycle: metrics.seaquineOvoleneKgPerCycle,
                sourceTag: `${c.name}抽卵浆`,
              });
            }
            continue;
          }
          rawByproducts.push({
            materialId: sh.materialId,
            amountPerCycle: sh.amountPerCycle * r.count * mult,
            sourceTag: c.name,
          });
        }
      }
      if (metrics.eggShellKgPerCycle > 0) {
        rawByproducts.push({
          materialId: 'egg_shell',
          amountPerCycle: metrics.eggShellKgPerCycle,
          sourceTag: c.name,
        });
      }
      for (const bonus of metrics.crackBonusOutputs) {
        if (bonus.amountPerCycle > 0) {
          rawByproducts.push({
            materialId: bonus.materialId,
            amountPerCycle: bonus.amountPerCycle,
            sourceTag: `${c.name}敲蛋副产`,
          });
        }
      }
      for (const drop of metrics.deathDropOutputs) {
        if (drop.amountPerCycle > 0) {
          rawByproducts.push({
            materialId: drop.materialId,
            amountPerCycle: drop.amountPerCycle,
            sourceTag: `${c.name}死亡掉落`,
          });
        }
      }

      const processed = applyCritterByproductProcessing(rawByproducts, r.processingOptions);
      for (const inp of processed.extraInputs) {
        critterInputs[inp.materialId] =
          (critterInputs[inp.materialId] || 0) + inp.amountPerCycle;
      }
      for (const out of processed.finalOutputs) {
        critterOutputs[out.materialId] =
          (critterOutputs[out.materialId] || 0) + out.amountPerCycle;
      }
    }

    // 3b. Unconsumed live-prey overflow converts to starvation dead meat (no double counting!)
    for (const flow of predationResult.overflowMeatFlows) {
      if (flow.amountPerCycle > 1e-6) {
        critterOutputs[flow.materialId] =
          (critterOutputs[flow.materialId] || 0) + flow.amountPerCycle;
        totalKcalRawMeat += flow.amountPerCycle * getMeatKcalPerKg(flow.materialId);
      }
    }

    // 4. Combine & Net Internal Loops
    const allMatIds = new Set<string>([
      ...Object.keys(critterInputs),
      ...Object.keys(critterOutputs),
      ...Object.keys(plantInputs),
      ...Object.keys(plantOutputs),
    ]);

    const sharedLoops: Array<{
      materialId: string;
      produced: number;
      consumed: number;
      net: number;
      internalMatched: number;
      directionLabel: string;
      suggestedPlant?: PlantOutputCandidate;
      existingPlantEntry?: PlantEntry;
    }> = [];

    const missingPlantSupplies: Array<{
      materialId: string;
      requiredPerCycle: number;
      bestPlant: PlantOutputCandidate;
      domesticCount: number;
      wildCount: number;
    }> = [];

    const netInputs: Array<[string, number]> = [];
    const netOutputs: Array<[string, number]> = [];

    for (const matId of allMatIds) {
      const cIn = critterInputs[matId] || 0;
      const cOut = critterOutputs[matId] || 0;
      const pIn = plantInputs[matId] || 0;
      const pOut = plantOutputs[matId] || 0;

      const totalProduced = cOut + pOut;
      const totalConsumed = cIn + pIn;
      const net = totalProduced - totalConsumed;
      const internalMatched = Math.min(totalProduced, totalConsumed);

      if (totalProduced > 0 && totalConsumed > 0) {
        const directionLabel =
          pOut > 0 && cIn > 0
            ? '植物供给 → 小动物消耗'
            : cOut > 0 && pIn > 0
              ? '小动物产出 → 植物施肥'
              : '内部互供';
        const candidates = plantsByOutputMaterial.get(matId);
        const existingPlantEntry = plants.find((p) => {
          const spec = WIKI_PLANT_MAP[p.plantId];
          return Boolean(spec && spec.outputs.some((o) => o.materialId === matId));
        });
        sharedLoops.push({
          materialId: matId,
          produced: totalProduced,
          consumed: totalConsumed,
          net,
          internalMatched,
          directionLabel,
          suggestedPlant: candidates?.[0],
          existingPlantEntry,
        });
      } else if (cIn > 0 && pOut === 0) {
        // Critter consumes a material that a plant CAN produce, but no plant has been added yet!
        const candidates = plantsByOutputMaterial.get(matId);
        if (candidates && candidates.length > 0) {
          const best = candidates[0];
          missingPlantSupplies.push({
            materialId: matId,
            requiredPerCycle: cIn,
            bestPlant: best,
            domesticCount: Math.ceil(cIn / best.amountPerCycle),
            wildCount: Math.ceil(cIn / (best.amountPerCycle * 0.25)),
          });
        }
      }

      if (net < -1e-4) {
        netInputs.push([matId, Math.abs(net)]);
      } else if (net > 1e-4) {
        netOutputs.push([matId, net]);
      }
    }

    sharedLoops.sort((a, b) => a.net - b.net);
    netInputs.sort((a, b) => b[1] - a[1]);
    netOutputs.sort((a, b) => b[1] - a[1]);

    const totalProducedByMaterial: Record<string, number> = {};
    for (const matId of allMatIds) {
      const produced = (critterOutputs[matId] || 0) + (plantOutputs[matId] || 0);
      if (produced > 0) totalProducedByMaterial[matId] = produced;
    }

    return {
      plantInputs,
      plantOutputs,
      critterInputs,
      critterOutputs,
      totalProducedByMaterial,
      sharedLoops,
      missingPlantSupplies,
      netInputs,
      netOutputs,
      livePlants,
      livePredationLoops: predationResult.livePredationLoops,
      dietBreakdowns: predationResult.dietBreakdowns,
      preySupplyStatuses: predationResult.preySupplyStatuses,
      totalStables,
      totalCritterTiles,
      totalEggsPerCycle,
      totalDomesticPlants,
      totalWildPlants,
      totalMutatedPlants,
      hasExuberantGerms,
      estimatedDuplicantsFed: totalKcalRawMeat / 1000,
    };
  }, [ranches, plants, enabledDlcs, timeUnit, plantsByOutputMaterial]);

  const ranchingPickerContext = useMemo(
    () =>
      buildRanchingPickerContext({
        critterInputs: forwardSummary.critterInputs,
        critterOutputs: forwardSummary.critterOutputs,
        plantInputs: forwardSummary.plantInputs,
        plantOutputs: forwardSummary.plantOutputs,
        livePlants: forwardSummary.livePlants,
        plants,
        enabledDlcs,
      }),
    [forwardSummary, plants, enabledDlcs],
  );

  const critterPickerOptions = useMemo(
    () => buildCritterPickerOptions(availableCritters, ranchingPickerContext),
    [availableCritters, ranchingPickerContext],
  );

  const plantPickerOptions = useMemo(
    () => buildPlantPickerOptions(availablePlants, ranchingPickerContext),
    [availablePlants, ranchingPickerContext],
  );

  const effectiveCritterId = resolveEffectivePickerValue(
    selectedCritterId,
    critterPickerOptions,
    availableCritters[0]?.id || 'stone_hatch',
  );

  const effectivePlantId = resolveEffectivePickerValue(
    selectedPlantId,
    plantPickerOptions,
    availablePlants[0]?.id || 'plant_mealwood',
  );

  const handleAddRanch = () => {
    const plan = resolvePickerAddPlan(effectiveCritterId, critterPickerOptions);
    const critter = CRITTER_MAP[plan.entityId];
    if (!critter) return;
    const matchedDiet =
      plan.matchedDietId && critter.diets.some((d) => d.id === plan.matchedDietId)
        ? plan.matchedDietId
        : critter.diets[0].id;
    const maxPerStable = Math.floor(96 / critter.tilesPerCritter);
    const newEntry: RanchEntry = {
      instanceId: `r-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      critterId: critter.id,
      dietId: matchedDiet,
      count: plan.autoAlign?.suggestedCount ?? maxPerStable,
      tameHappy: true,
      aquaticGroomed: critter.isAquatic,
      plantMode: 'domestic',
    };
    onChangeRanches([newEntry, ...ranches]);
  };

  const handleAddPlant = () => {
    const plan = resolvePickerAddPlan(effectivePlantId, plantPickerOptions);
    const spec = WIKI_PLANT_MAP[plan.entityId];
    if (!spec) return;
    const newEntry: PlantEntry = {
      instanceId: `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      plantId: spec.id,
      count: plan.autoAlign?.suggestedCount ?? 4,
      wild: isWildOnlyPlant(spec.id),
    };
    onChangePlants([newEntry, ...plants]);
  };

  const reversePlan = useMemo(
    () => computeReverseRanchPlan(targetDupes, effectiveRecipeId, reverseAquaticGroomed),
    [targetDupes, effectiveRecipeId, reverseAquaticGroomed],
  );

  const visibleQuickPresets = useMemo(
    () => MIX_QUICK_PRESETS.filter((p) => p.dlcRequired.every((d) => enabledDlcs.includes(d))),
    [enabledDlcs],
  );

  return (
    <div className="space-y-6">
      {/* Header & Mode Switcher */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-oni-text-strong tracking-tight">
            动植物养殖配比
          </h1>
          <p className="text-xs text-oni-text-muted mt-0.5">
            核算全版本小动物与植物混养闭环、空间畜舍及蛋肉产出。
          </p>
        </div>

        <div className="inline-flex items-center rounded-md border border-oni-border bg-oni-surface p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setMode('forward')}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              mode === 'forward'
                ? 'bg-oni-bio/15 text-oni-bio'
                : 'text-oni-text-muted hover:text-oni-text-strong'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            动植物混养配比
          </button>
          <button
            type="button"
            onClick={() => setMode('reverse')}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              mode === 'reverse'
                ? 'bg-oni-oxygen/15 text-oni-oxygen'
                : 'text-oni-text-muted hover:text-oni-text-strong'
            }`}
          >
            <Utensils className="w-3.5 h-3.5" />
            逆向供养配比
          </button>
        </div>
      </div>

      {/* Independent Draft Workspace & Handoff Bar (Parity with C# Mod PlannerRanches/PlannerPlants) */}
      <div className="rounded-lg border border-oni-border bg-oni-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-oni-text-strong">
              独立种养草稿区
            </span>
            <span className="text-xs font-mono text-oni-oxygen">
              本页试算与清空不影响「{activeMapName}」基地总账
            </span>
          </div>
          <div className="text-xs text-oni-text-subtle font-mono tabular-nums">
            草稿区：{ranches.length} 组动物 / {plants.length} 组植物 · 当前总账：{ledgerRanchCount} 组动物 / {ledgerPlantCount} 组植物
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={ranches.length === 0 && plants.length === 0}
            onClick={() => {
              const res = onMergeDraftToLedger(ranches, plants);
              const totalTouched =
                res.ranchesAdded + res.ranchesUpdated + res.plantsAdded + res.plantsUpdated;
              if (totalTouched > 0) {
                setActionToast({
                  text: `已合并入「${activeMapName}」总账（动物 +${res.ranchesAdded} / 更新 ${res.ranchesUpdated}，植物 +${res.plantsAdded} / 更新 ${res.plantsUpdated}），已保留原有总账条目`,
                  target: 'ledger',
                });
              } else {
                setActionToast({
                  text: '草稿区暂无有效数量可合并入总账。',
                });
              }
            }}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-oni-bio hover:bg-oni-bio-hover disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-oni-on-accent transition-colors whitespace-nowrap shrink-0"
          >
            <GitMerge className="w-3.5 h-3.5" />
            合并入总账
          </button>
          <button
            type="button"
            disabled={ledgerRanchCount === 0 && ledgerPlantCount === 0}
            onClick={() => {
              const loaded = onLoadDraftFromLedger();
              setActionToast({
                text: `已从「${activeMapName}」总账载入 ${loaded.ranchCount} 组动物与 ${loaded.plantCount} 组植物到草稿区（独立副本）`,
              });
            }}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-oni-border bg-oni-bg hover:border-oni-oxygen text-oni-text-body hover:text-oni-text-strong disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            从总账载入
          </button>
          <button
            type="button"
            disabled={ranches.length === 0 && plants.length === 0}
            onClick={() => {
              const targetName = onPushRanchToCurrentModule(ranches, plants);
              if (targetName) {
                setActionToast({
                  text: `已按当前规则追加 ${ranches.length} 组小动物与 ${plants.length} 组植物至「${targetName}」`,
                  target: 'workbench',
                });
              }
            }}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-oni-oxygen/50 bg-oni-oxygen/10 text-oni-oxygen hover:bg-oni-oxygen/20 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <Wrench className="w-3.5 h-3.5" />
            追加到模块 ({activeCustomModuleName})
          </button>
          <button
            type="button"
            disabled={ranches.length === 0 && plants.length === 0}
            onClick={() => {
              const createdName = onCreateModuleFromRanch(ranches, plants);
              if (createdName) {
                setActionToast({
                  text: `已新建独立养殖模块「${createdName}」（含全部食谱/蛋肉/孵化/海马抽卵规则）`,
                  target: 'workbench',
                });
              }
            }}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-oni-bio/50 bg-oni-bio/10 text-oni-bio hover:bg-oni-bio/20 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            新建养殖模块
          </button>
          <button
            type="button"
            disabled={ranches.length === 0 && plants.length === 0}
            onClick={() => {
              onChangeRanches([]);
              onChangePlants([]);
              setActionToast({
                text: `已清空种养草稿区（「${activeMapName}」基地总账未受影响）`,
              });
            }}
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-oni-border bg-oni-bg hover:border-oni-heat/60 text-oni-text-muted hover:text-oni-heat disabled:opacity-40 disabled:cursor-not-allowed text-xs transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            清空草稿
          </button>
        </div>
      </div>

      {actionToast && (
        <div className="rounded-lg border border-oni-bio/40 bg-oni-bio/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-oni-text-strong">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-oni-bio shrink-0" />
            {actionToast.text}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {actionToast.target === 'workbench' && (
              <button
                type="button"
                onClick={onJumpToWorkbench}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-oni-bio text-oni-on-accent font-semibold hover:bg-oni-bio-hover whitespace-nowrap"
              >
                前往模块工作台
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            {actionToast.target === 'ledger' && (
              <button
                type="button"
                onClick={onJumpToLedger}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-oni-bio text-oni-on-accent font-semibold hover:bg-oni-bio-hover whitespace-nowrap"
              >
                前往基地总账
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setActionToast(null)}
              className="text-oni-text-muted hover:text-oni-text-strong text-xs px-1.5"
            >
              关闭
            </button>
          </div>
        </div>
      )}

      {mode === 'forward' ? (
        <div className="space-y-4">
          {/* Collapsible Classic Co-Cultivation Presets */}
          {visibleQuickPresets.length > 0 && (
            <div className="rounded-lg border border-oni-border bg-oni-surface-alt px-3.5 py-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowQuickPresets((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-oni-text-body hover:text-oni-text-strong font-medium"
                >
                  <Sparkles className="w-3.5 h-3.5 text-oni-oxygen" />
                  <span>经典混养一键套用 ({visibleQuickPresets.length})</span>
                  {showQuickPresets ? (
                    <ChevronUp className="w-3.5 h-3.5 text-oni-text-muted" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-oni-text-muted" />
                  )}
                </button>
                {!showQuickPresets && (
                  <span className="text-xs text-oni-text-subtle truncate hidden sm:inline">
                    海马+巨钳蚌 · 灯喙鱼+藤壶星 · 缓螺等闭环方案
                  </span>
                )}
              </div>
              {showQuickPresets && (
                <div className="flex flex-wrap items-center gap-2 mt-2.5 pt-2 border-t border-oni-border">
                  {visibleQuickPresets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        handleLoadMixQuickPreset(preset);
                        setShowQuickPresets(false);
                      }}
                      className="h-7 px-2.5 rounded-md border border-oni-border bg-oni-bg hover:border-oni-bio/60 hover:text-oni-bio text-xs text-oni-text-body transition-colors whitespace-nowrap"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Left: Critter Roster + Plant Cultivation Roster */}
            <div className="xl:col-span-7 space-y-5">
              {/* 1. Critter Roster */}
              <div className="rounded-lg border border-oni-border bg-oni-surface p-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-oni-text-strong">
                    小动物养殖清单 ({ranches.length})
                  </h2>
                </div>

                <div className="flex items-center gap-2">
                  <EntityPicker
                    mode="desktop"
                    options={critterPickerOptions}
                    value={effectiveCritterId}
                    onChange={setSelectedCritterId}
                    title="选择养殖小动物"
                    searchPlaceholder="搜动物名称、饲料或产出（如 海马、哈奇、壁虎）..."
                    ariaLabel="选择小动物"
                    accentClass="focus:border-oni-bio"
                    className="flex-1 min-w-0"
                  />
                  <button
                    type="button"
                    onClick={handleAddRanch}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-oni-bio hover:bg-oni-bio-hover text-xs font-semibold text-oni-on-accent transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    添加畜舍群
                  </button>
                </div>

                {ranches.length === 0 ? (
                  <div className="py-8 text-center text-xs text-oni-text-subtle border border-dashed border-oni-border rounded-md">
                    尚未添加小动物。从上方列表选择海马、灯喙鱼、树鼠鱼或哈奇开始配比。
                  </div>
                ) : (
                  <div className="divide-y divide-oni-border">
                    {ranches.map((r) => {
                      const critter = CRITTER_MAP[r.critterId];
                      if (!critter) return null;
                      const dlcOn = enabledDlcs.includes(critter.dlc);
                      const diet = critter.diets.find((d) => d.id === r.dietId) || critter.diets[0];
                      const mult = computeCritterMetabolismMult(
                        critter.isAquatic,
                        r.tameHappy,
                        r.aquaticGroomed,
                      );
                      const metrics = computeCritterEggAndSpaceMetrics(
                        critter,
                        r.count,
                        r.tameHappy,
                        r.aquaticGroomed,
                        r.eggMode,
                        r.incubationBoost,
                        r.seaquineMilkMode,
                        r.happinessBonus,
                      );
                      const advOpen =
                        expandedAdvancedById[r.instanceId] !== undefined
                          ? expandedAdvancedById[r.instanceId]
                          : showMachineDetails;
                      const toggleAdv = () =>
                        setExpandedAdvancedById((prev) => ({
                          ...prev,
                          [r.instanceId]: !(
                            prev[r.instanceId] !== undefined
                              ? prev[r.instanceId]
                              : showMachineDetails
                          ),
                        }));

                      const dietBreakdown = forwardSummary.dietBreakdowns[r.instanceId];
                      const preySupply = forwardSummary.preySupplyStatuses[r.instanceId];
                      const primarySlot = dietBreakdown?.slots[0];
                      const primaryShare = primarySlot ? primarySlot.share : 1;
                      const effectivePrimaryScale = primarySlot
                        ? primarySlot.effectiveScale
                        : r.count * mult;

                      // Automatic Plant Supplier Lookup for this critter's feed material!
                      const feedMatId = diet.input?.materialId;
                      const feedRequired = diet.input
                        ? diet.input.amountPerCycle * effectivePrimaryScale
                        : 0;
                      const plantSuppliers = feedMatId
                        ? plantsByOutputMaterial.get(feedMatId) || []
                        : [];
                      const chosenSupplierId = selectedSupplierByCritter[r.instanceId];
                      const activeSupplier =
                        plantSuppliers.find((s) => s.plant.id === chosenSupplierId) ||
                        plantSuppliers[0];

                      const exactDomestic = activeSupplier
                        ? feedRequired / activeSupplier.amountPerCycle
                        : 0;
                      const exactWild = activeSupplier
                        ? feedRequired / (activeSupplier.amountPerCycle * 0.25)
                        : 0;
                      const currentPlantedSupply = feedMatId
                        ? forwardSummary.plantOutputs[feedMatId] || 0
                        : 0;

                      return (
                        <div
                          key={r.instanceId}
                          className={`py-4 space-y-3 ${!dlcOn ? 'opacity-40' : ''}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <EntityLabel display={getCritterDisplay(critter)} size="md" iconSize={48} />
                              </div>
                              <div className="text-xs text-oni-text-subtle font-mono tabular-nums mt-1">
                                需空间 <strong className="text-oni-text">{metrics.tilesPerCritter}</strong> 格/只 (共{' '}
                                <strong className="text-oni-oxygen">{metrics.totalTilesNeeded}</strong> 格 ·{' '}
                                <strong className="text-oni-oxygen">{metrics.roomsNeeded96}</strong> 间96格畜舍，上限{' '}
                                {metrics.maxPer96Room} 只/间)
                              </div>
                              <div className="text-xs text-oni-text-muted font-mono tabular-nums mt-0.5">
                                {metrics.eggIntervalCycles !== null ? (
                                  <>
                                    总幸福 <strong className="text-oni-bio">+{metrics.totalHappiness}</strong> · 成体繁殖度{' '}
                                    <strong className="text-oni-power">
                                      {metrics.adultFertilityPctPerCycle.toFixed(1)}%/c
                                    </strong>{' '}
                                    (全周期均产每 <strong className="text-oni-power">{metrics.eggIntervalCycles.toFixed(1)}</strong> c/枚) · 本群共{' '}
                                    <strong className="text-oni-power">{metrics.totalEggsPerCycle.toFixed(2)}</strong> 枚/周期 (单蛋 {metrics.eggMassKg} kg)
                                  </>
                                ) : (
                                  <span>产蛋周期：该生物不产蛋（无蛋肉产出）</span>
                                )}
                              </div>
                              {showEnvSpecs && (
                                <EnvSpecLine
                                  spec={getCritterEnvSpec(critter.id)}
                                  className="mt-1"
                                />
                              )}
                              {showEnvSpecs && critter.u60Note && (
                                <p className="text-xs text-oni-bio mt-1 leading-relaxed">
                                  {critter.u60Note}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => removeRanch(r.instanceId)}
                              aria-label={`移除 ${critter.name}`}
                              className="p-1 text-oni-text-subtle hover:text-oni-heat"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          {/* Controls */}
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center text-xs">
                            <div className="sm:col-span-3 flex items-center gap-1.5">
                              <span className="text-oni-text-muted shrink-0">数量</span>
                              <NumericInput
                                min={1}
                                max={200}
                                defaultValue={1}
                                value={r.count}
                                onChange={(val) => updateRanch(r.instanceId, { count: val })}
                                ariaLabel={`${critter.name}数量`}
                                className="w-full h-8 rounded-md border border-oni-border bg-oni-bg px-2.5 font-mono text-ui text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-bio"
                              />
                            </div>

                            <div className="sm:col-span-9">
                              <select
                                value={diet.id}
                                onChange={(e) => {
                                  const nextDietId = e.target.value;
                                  const nextExtras = (r.extraDiets || []).filter(
                                    (ed) => ed.dietId !== nextDietId,
                                  );
                                  updateRanch(r.instanceId, {
                                    dietId: nextDietId,
                                    extraDiets: nextExtras.length > 0 ? nextExtras : undefined,
                                  });
                                }}
                                className="w-full h-8 rounded-md border border-oni-border bg-oni-bg px-2.5 text-ui text-oni-text-strong focus:outline-none focus:border-oni-bio"
                              >
                                {critter.diets
                                  .filter((d) => !d.dlc || enabledDlcs.includes(d.dlc) || d.id === r.dietId)
                                  .map((d) => (
                                  <option key={d.id} value={d.id}>
                                    {d.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          {/* Multi-Diet (+ 吃内部循环): auto-deduct secondary diets from internal supply */}
                          {(() => {
                            const eligibleDiets = critter.diets.filter(
                              (d) => !d.dlc || enabledDlcs.includes(d.dlc),
                            );
                            if (eligibleDiets.length <= 1) return null;
                            const existingExtras = r.extraDiets || [];
                            const usedIds = new Set<string>([
                              diet.id,
                              ...existingExtras.map((ed) => ed.dietId),
                            ]);
                            const addableDiets = eligibleDiets.filter((d) => !usedIds.has(d.id));
                            return (
                              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                {existingExtras.length > 0 && (
                                  <span className="text-[11px] font-mono tabular-nums text-oni-text-muted px-1.5 py-0.5 rounded bg-oni-bg border border-oni-border">
                                    主食 {Math.round(primaryShare * 100)}%
                                  </span>
                                )}
                                {existingExtras.map((ed) => {
                                  const extraSpec = critter.diets.find((d) => d.id === ed.dietId);
                                  const slot = dietBreakdown?.slots.find(
                                    (s) => !s.isPrimary && s.dietId === ed.dietId,
                                  );
                                  const pct = Math.round((slot?.share ?? 0) * 100);
                                  return (
                                    <span
                                      key={ed.dietId}
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono tabular-nums ${
                                        pct > 0
                                          ? 'border-oni-bio/45 bg-oni-bio/10 text-oni-bio'
                                          : 'border-oni-border bg-oni-bg text-oni-text-subtle'
                                      }`}
                                      title="次食谱优先消耗本群内部产出的同类物料，并自动从主食谱需求中扣减"
                                    >
                                      <span className="font-sans">
                                        {extraSpec ? extraSpec.label.split('(')[0].trim() : ed.dietId}
                                      </span>
                                      <span>{pct}%</span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const nextExtras = existingExtras.filter(
                                            (x) => x.dietId !== ed.dietId,
                                          );
                                          updateRanch(r.instanceId, {
                                            extraDiets: nextExtras.length > 0 ? nextExtras : undefined,
                                          });
                                        }}
                                        aria-label={`移除次食谱 ${extraSpec?.label || ed.dietId}`}
                                        className="ml-0.5 text-oni-text-subtle hover:text-oni-heat leading-none"
                                      >
                                        ×
                                      </button>
                                    </span>
                                  );
                                })}
                                {addableDiets.length > 0 && (
                                  <select
                                    value=""
                                    aria-label="添加内部循环次食谱"
                                    onChange={(e) => {
                                      const picked = e.target.value;
                                      if (!picked) return;
                                      const nextExtras: ExtraCritterDietSlot[] = [
                                        ...existingExtras,
                                        { dietId: picked },
                                      ];
                                      updateRanch(r.instanceId, { extraDiets: nextExtras });
                                    }}
                                    className="h-6 rounded border border-dashed border-oni-border hover:border-oni-bio/60 bg-oni-bg px-1.5 text-[11px] text-oni-text-muted focus:outline-none focus:border-oni-bio"
                                  >
                                    <option value="">+ 吃内部循环</option>
                                    {addableDiets.map((d) => (
                                      <option key={d.id} value={d.id}>
                                        {d.label}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </div>
                            );
                          })()}

                          {/* State Toggles */}
                          <div className="flex flex-wrap items-center gap-3.5 text-xs text-oni-text-body">
                            <label className="inline-flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={r.tameHappy}
                                onChange={(e) =>
                                  updateRanch(r.instanceId, { tameHappy: e.target.checked })
                                }
                                className="accent-[#00E676]"
                              />
                              <span>驯化快乐 (100% 代谢)</span>
                            </label>

                            {critter.isAquatic && (
                              <label className="inline-flex items-center gap-1.5 cursor-pointer text-oni-oxygen">
                                <input
                                  type="checkbox"
                                  checked={r.aquaticGroomed}
                                  disabled={!r.tameHappy}
                                  onChange={(e) =>
                                    updateRanch(r.instanceId, {
                                      aquaticGroomed: e.target.checked,
                                    })
                                  }
                                  className="accent-[#00D2FF]"
                                />
                                <Droplets className="w-3.5 h-3.5" />
                                <span>启用 U60 水生梳理站</span>
                              </label>
                            )}

                            {metrics.eggShellKgPerCycle > 0 && (
                              <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs text-oni-text-body">
                                <input
                                  type="checkbox"
                                  checked={r.processingOptions?.egg_shell === 'egg_shell_to_lime'}
                                  onChange={(e) => {
                                    const nextOpts = { ...(r.processingOptions || {}) };
                                    if (e.target.checked) nextOpts.egg_shell = 'egg_shell_to_lime';
                                    else delete nextOpts.egg_shell;
                                    updateRanch(r.instanceId, { processingOptions: nextOpts });
                                  }}
                                  className="accent-[#00D2FF]"
                                />
                                <span>蛋壳磨石灰</span>
                              </label>
                            )}

                            {diet.livePlant && (
                              <div className="inline-flex items-center gap-1">
                                <Leaf className="w-3.5 h-3.5 text-oni-bio" />
                                <button
                                  type="button"
                                  onClick={() => updateRanch(r.instanceId, { plantMode: 'domestic' })}
                                  className={`h-7 px-2 rounded text-xs ${
                                    r.plantMode === 'domestic'
                                      ? 'bg-oni-bio/20 text-oni-bio'
                                      : 'text-oni-text-muted hover:text-oni-text-strong'
                                  }`}
                                >
                                  培育株 (
                                  {Math.ceil(diet.livePlant.domesticPerCritter * r.count * mult - 1e-6)})
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updateRanch(r.instanceId, { plantMode: 'wild' })}
                                  className={`h-7 px-2 rounded text-xs ${
                                    r.plantMode === 'wild'
                                      ? 'bg-oni-bio/20 text-oni-bio'
                                      : 'text-oni-text-muted hover:text-oni-text-strong'
                                  }`}
                                >
                                  野生株 (
                                  {Math.ceil(diet.livePlant.wildPerCritter * r.count * mult - 1e-6)})
                                </button>
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={toggleAdv}
                              className="ml-auto h-7 inline-flex items-center gap-1 px-2.5 rounded-md border border-oni-border bg-oni-bg text-xs text-oni-text-muted hover:text-oni-text-strong transition-colors whitespace-nowrap shrink-0"
                            >
                              {advOpen ? (
                                <>
                                  <EyeOff className="w-3.5 h-3.5" />
                                  隐藏选项
                                </>
                              ) : (
                                <>
                                  <Eye className="w-3.5 h-3.5" />
                                  展开选项
                                </>
                              )}
                            </button>
                          </div>

                          {/* Automatic Live-Grazing Plant Pairing Bar (with hide/expand) */}
                          {diet.livePlant &&
                            (() => {
                              const liveSpec = resolveLivePlantSpec(diet.livePlant);
                              if (!liveSpec) return null;
                              const companionKey = `live:${r.instanceId}`;
                              const isHidden = Boolean(hiddenCompanionByKey[companionKey]);
                              const lpWildOnly = isWildOnlyPlant(liveSpec.id);
                              const lpCanPot = canPlantUseFlowerPot(liveSpec);
                              const exactLiveDom =
                                diet.livePlant.domesticPerCritter * effectivePrimaryScale;
                              const exactLiveWild =
                                diet.livePlant.wildPerCritter * effectivePrimaryScale;
                              const reqDom = Math.max(1, Math.ceil(exactLiveDom - 1e-6));
                              const reqWild = Math.max(1, Math.ceil(exactLiveWild - 1e-6));
                              const existingLive = plants.find((p) => p.plantId === liveSpec.id);
                              const existingLiveCount = plants
                                .filter((p) => p.plantId === liveSpec.id)
                                .reduce((s, p) => s + p.count, 0);
                              const existingGrowthSpeed = existingLive
                                ? computePlantEffectiveRates(liveSpec, {
                                    count: 1,
                                    wild: existingLive.wild,
                                    flowerPot: existingLive.flowerPot,
                                    critterBoost: existingLive.critterBoost,
                                    farmerTouch: existingLive.farmerTouch,
                                    mutation: existingLive.mutation,
                                    spacedOutEnabled: enabledDlcs.includes('spaced_out'),
                                  }).harvestFrequencyMultiplier
                                : 0;
                              const hasCustomLiveSpeed =
                                Boolean(existingLive) &&
                                existingGrowthSpeed > 0 &&
                                Math.abs(existingGrowthSpeed - 1.0) > 1e-4 &&
                                Math.abs(existingGrowthSpeed - 0.25) > 1e-4;
                              const reqBoosted =
                                hasCustomLiveSpeed && existingGrowthSpeed > 0
                                  ? Math.max(1, Math.ceil(exactLiveDom / existingGrowthSpeed - 1e-6))
                                  : 0;

                              if (isHidden) {
                                return (
                                  <div className="rounded-md border border-oni-border bg-oni-surface-alt px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                                    <span className="text-oni-text-muted">
                                      活体啃食配套：{shortName(liveSpec.name)}（已隐藏）
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => toggleHiddenCompanion(companionKey)}
                                      className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-oxygen hover:border-oni-oxygen/60 transition-colors shrink-0"
                                    >
                                      <Eye className="w-3 h-3" />
                                      展开
                                    </button>
                                  </div>
                                );
                              }

                              return (
                                <div className="rounded-md border border-oni-border bg-oni-surface-alt p-2.5 space-y-1.5 text-xs">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5 flex-wrap text-oni-text-body">
                                      <Sprout className="w-3.5 h-3.5 text-oni-power shrink-0" />
                                      <span>
                                        活体啃食配套：
                                        <strong className="text-oni-bio">
                                          {shortName(liveSpec.name)}
                                        </strong>
                                      </span>
                                      <span className="font-mono tabular-nums text-oni-text-muted">
                                        {lpWildOnly ? (
                                          <>
                                            仅野生需 <strong className="text-oni-power">{exactLiveWild.toFixed(2)}</strong> 株 (建 {reqWild})
                                          </>
                                        ) : (
                                          <>
                                            培育 <strong className="text-oni-bio">{exactLiveDom.toFixed(2)}</strong> 株 (建 {reqDom}) / 野生 <strong className="text-oni-oxygen">{exactLiveWild.toFixed(2)}</strong> 株 (建 {reqWild})
                                          </>
                                        )}
                                      </span>
                                      {existingLiveCount > 0 && (
                                        <span className="font-mono text-oni-text-body">
                                          · 已种 {existingLiveCount} 株
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                      {lpWildOnly ? (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            upsertMatchingPlant(liveSpec.id, reqWild, true, { flowerPot: false });
                                            updateRanch(r.instanceId, { plantMode: 'wild' });
                                          }}
                                          className="h-7 px-2.5 rounded-md bg-oni-power/15 border border-oni-power/50 text-oni-power hover:bg-oni-power/25 font-medium whitespace-nowrap transition-colors"
                                        >
                                          + 一键配齐野生 ({reqWild}株)
                                        </button>
                                      ) : (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              upsertMatchingPlant(liveSpec.id, reqDom, false, { flowerPot: false });
                                              updateRanch(r.instanceId, { plantMode: 'domestic' });
                                            }}
                                            className="h-7 px-2.5 rounded-md bg-oni-bio/15 border border-oni-bio/50 text-oni-bio hover:bg-oni-bio/25 font-medium whitespace-nowrap transition-colors"
                                          >
                                            + 一键配齐培育 ({reqDom}株)
                                          </button>
                                          {lpCanPot && (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                upsertMatchingPlant(liveSpec.id, reqDom, false, { flowerPot: true });
                                                updateRanch(r.instanceId, { plantMode: 'domestic' });
                                              }}
                                              title="以花盆白嫖模式配齐（免固体肥料且保持 100% 培育生长速度）"
                                              className="h-7 px-2.5 rounded-md bg-oni-teal/15 border border-oni-teal/50 text-oni-teal hover:bg-oni-teal/25 font-medium whitespace-nowrap transition-colors"
                                            >
                                              + 花盆白嫖 ({reqDom}株)
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => {
                                              upsertMatchingPlant(liveSpec.id, reqWild, true, { flowerPot: false });
                                              updateRanch(r.instanceId, { plantMode: 'wild' });
                                            }}
                                            className="h-7 px-2.5 rounded-md bg-oni-oxygen/10 border border-oni-oxygen/45 text-oni-oxygen hover:bg-oni-oxygen/20 font-medium whitespace-nowrap transition-colors"
                                          >
                                            + 野生零肥 ({reqWild}株)
                                          </button>
                                        </>
                                      )}
                                      {hasCustomLiveSpeed && reqBoosted > 0 && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            upsertMatchingPlant(liveSpec.id, reqBoosted, false, { keepExistingBoosts: true });
                                            updateRanch(r.instanceId, { plantMode: existingLive?.wild ? 'wild' : 'domestic' });
                                          }}
                                          title="保留当前植物的花盆/授粉/微肥加成并调整株数以刚好配平"
                                          className="h-7 px-2.5 rounded-md bg-oni-power/15 border border-oni-power/50 text-oni-power hover:bg-oni-power/25 font-medium whitespace-nowrap transition-colors"
                                        >
                                          按当前加成配平 ({reqBoosted}株)
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => toggleHiddenCompanion(companionKey)}
                                        aria-label="隐藏活体啃食配套"
                                        className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-text-muted hover:text-oni-text-strong transition-colors shrink-0"
                                      >
                                        <EyeOff className="w-3 h-3" />
                                        隐藏
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              );
                            })()}

                          {/* Automatic Live-Prey Predation Pairing Bar (Rhex / Jawbo etc., with hide/expand) */}
                          {diet.livePrey &&
                            effectivePrimaryScale > 1e-6 &&
                            (() => {
                              const lp = diet.livePrey;
                              const companionKey = `prey:${r.instanceId}`;
                              const isHidden = Boolean(hiddenCompanionByKey[companionKey]);
                              const chosenPreyId = resolvePreferredPreyCritterId(
                                lp,
                                r.preferredPreyCritterId,
                              );
                              const preySpec = CRITTER_MAP[chosenPreyId];
                              const compatiblePrey = lp.compatiblePreyIds
                                .map((id) => CRITTER_MAP[id])
                                .filter(
                                  (c): c is NonNullable<typeof c> =>
                                    Boolean(c) &&
                                    (enabledDlcs.includes(c.dlc) || c.id === chosenPreyId),
                                );
                              const loopRow = forwardSummary.livePredationLoops.find(
                                (row) => row.predatorUid === r.instanceId,
                              );
                              const reqHeads =
                                loopRow?.requiredHeadsPerCycle ??
                                getRequiredLivePreyHeadsPerPredatorUnit(lp, chosenPreyId) *
                                  effectivePrimaryScale;
                              const suppliedHeads = loopRow?.suppliedHeadsPerCycle ?? 0;
                              const deficitHeads = loopRow?.deficitHeadsPerCycle ?? reqHeads;
                              const satisfied = loopRow?.satisfied ?? false;
                              const perBreeder = getLivePreyExcessRatePerBreeder(chosenPreyId);
                              const totalBreeders =
                                loopRow?.totalRecommendedBreeders ??
                                (perBreeder > 1e-6 ? Math.ceil(reqHeads / perBreeder - 1e-6) : 0);
                              const preyKcal = preySpec ? getCritterEffectivePreyKcal(lp, chosenPreyId) : 0;

                              if (isHidden) {
                                return (
                                  <div className="rounded-md border border-oni-power/35 bg-oni-power/5 px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                                    <span className="text-oni-text-muted">
                                      活体捕食配套：{preySpec ? shortName(preySpec.name) : chosenPreyId}（需 {reqHeads.toFixed(2)} 只/c · 已隐藏）
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => toggleHiddenCompanion(companionKey)}
                                      className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-oxygen hover:border-oni-oxygen/60 transition-colors shrink-0"
                                    >
                                      <Eye className="w-3 h-3" />
                                      展开
                                    </button>
                                  </div>
                                );
                              }

                              return (
                                <div className="rounded-md border border-oni-power/40 bg-oni-power/5 p-2.5 space-y-2 text-xs">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5 flex-wrap text-oni-text-body">
                                      <Utensils className="w-3.5 h-3.5 text-oni-power shrink-0" />
                                      <span className="font-medium text-oni-text-strong">
                                        活体捕食配套：
                                      </span>
                                      <select
                                        value={chosenPreyId}
                                        onChange={(e) =>
                                          updateRanch(r.instanceId, {
                                            preferredPreyCritterId: e.target.value,
                                          })
                                        }
                                        aria-label="选择活体猎物物种"
                                        className="h-7 rounded-md border border-oni-border bg-oni-bg px-2 text-xs text-oni-power focus:outline-none focus:border-oni-power"
                                      >
                                        {compatiblePrey.map((pc) => {
                                          const k = getCritterEffectivePreyKcal(lp, pc.id);
                                          const babyTag = lp.babyOnlyPreyIds?.includes(pc.id)
                                            ? ' · 仅幼体'
                                            : '';
                                          return (
                                            <option key={pc.id} value={pc.id}>
                                              {shortName(pc.name)}
                                              {babyTag}
                                              {lp.consumptionUnit === 'kcal' && k > 0
                                                ? ` (${k} kcal/只)`
                                                : ''}
                                            </option>
                                          );
                                        })}
                                      </select>
                                      <span className="font-mono tabular-nums text-oni-text-muted">
                                        需 <strong className="text-oni-power">{reqHeads.toFixed(2)}</strong> 只/c
                                        {lp.consumptionUnit === 'kcal' && preyKcal > 0
                                          ? ` (${Math.round(reqHeads * preyKcal)} kcal/c)`
                                          : ''}
                                      </span>
                                      <span
                                        className={`font-mono tabular-nums ${
                                          satisfied ? 'text-oni-bio' : 'text-oni-heat'
                                        }`}
                                      >
                                        · 已供 {suppliedHeads.toFixed(2)} 只/c
                                        {satisfied
                                          ? ' (已满足)'
                                          : ` (缺 ${deficitHeads.toFixed(2)})`}
                                      </span>
                                      {loopRow && loopRow.eggBufferCount > 0.05 && (
                                        <span className="font-mono tabular-nums text-oni-text-subtle">
                                          · 孵蛋房常驻约 {loopRow.eggBufferCount.toFixed(1)} 枚蛋
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                      {totalBreeders > 0 && (
                                        <button
                                          type="button"
                                          onClick={() => upsertLivePreyRanch(chosenPreyId, reqHeads)}
                                          className="h-7 px-2.5 rounded-md bg-oni-power/15 border border-oni-power/50 text-oni-power hover:bg-oni-power/25 font-medium whitespace-nowrap transition-colors"
                                        >
                                          + 一键补足 {totalBreeders} 只
                                          {preySpec ? shortName(preySpec.name) : chosenPreyId}
                                        </button>
                                      )}
                                      {chosenPreyId === 'dartle' &&
                                        totalBreeders > 0 &&
                                        WIKI_PLANT_MAP['plant_dewdripper'] && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              upsertMatchingPlant(
                                                'plant_dewdripper',
                                                totalBreeders * 2,
                                                false,
                                              )
                                            }
                                            title="按每只逸蜥配 2 株培育露珠藤一键配齐露滴供给"
                                            className="h-7 px-2.5 rounded-md bg-oni-bio/15 border border-oni-bio/50 text-oni-bio hover:bg-oni-bio/25 font-medium whitespace-nowrap transition-colors"
                                          >
                                            + 配套露珠藤 ({totalBreeders * 2}株)
                                          </button>
                                        )}
                                      <button
                                        type="button"
                                        onClick={() => toggleHiddenCompanion(companionKey)}
                                        aria-label="隐藏活体捕食配套"
                                        className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-text-muted hover:text-oni-text-strong transition-colors shrink-0"
                                      >
                                        <EyeOff className="w-3 h-3" />
                                        隐藏
                                      </button>
                                    </div>
                                  </div>
                                  {loopRow && (loopRow.overkillDeadMeatKgPerKill > 1e-4 || loopRow.isBabyOnlyPreferredPrey || (r.extraDiets?.length || 0) > 0) && (
                                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-oni-heat/90 pt-1 border-t border-oni-power/20">
                                      {loopRow.isBabyOnlyPreferredPrey && (
                                        <span>注意：仅幼体可被活体捕食，成体不满足食谱。</span>
                                      )}
                                      {loopRow.overkillDeadMeatKgPerKill > 1e-4 && (
                                        <span className="font-mono tabular-nums">
                                          整只击杀溢出掉死肉 {loopRow.overkillDeadMeatKgPerKill.toFixed(2)} kg/只 · 均摊排泄×{Math.round(loopRow.effectiveOutputMultiplier * 100)}%
                                        </span>
                                      )}
                                      {(r.extraDiets?.length || 0) > 0 && (
                                        <span>游戏内活体优先于死肉，如需先消耗自产硬肉请限流活体投放量。</span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })()}

                          {/* 5-Mode Egg Disposal & Incubation Boost & Seaquine Ovolene Controls */}
                          {advOpen && metrics.canLayEggs && (
                            <div className="rounded-md border border-oni-border bg-oni-bg/60 p-2.5 space-y-2 text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-oni-text-muted shrink-0">蛋处理方式：</span>
                                  <div className="inline-flex flex-wrap items-center rounded-md border border-oni-border bg-oni-bg p-0.5 gap-0.5">
                                    {(
                                      [
                                        { id: 'hatch_drown', label: '孵化淹死产肉' },
                                        { id: 'hatch_starve', label: '孵化饿死产肉' },
                                        { id: 'hatch_live_prey', label: '自然孵化作活体饲料' },
                                        { id: 'bin_heat_omelette', label: '箱子失活+加热煎蛋' },
                                        { id: 'crack_grill_omelette', label: '敲蛋桌+烤炉' },
                                      ] as Array<{ id: ResolvedEggOutputMode; label: string }>
                                    ).map((opt) => {
                                      const active = metrics.eggMode === opt.id;
                                      const invalidDrown =
                                        opt.id === 'hatch_drown' && !metrics.lifecycle.canDrown;
                                      return (
                                        <button
                                          key={opt.id}
                                          type="button"
                                          onClick={() =>
                                            updateRanch(r.instanceId, { eggMode: opt.id })
                                          }
                                          title={
                                            invalidDrown
                                              ? metrics.lifecycle.nonDrownReason
                                              : opt.id === 'hatch_live_prey'
                                                ? '多余蛋送往隔离孵蛋房自然孵化供捕食者（霸王鹦/颚鱼/露饵花）捕食，溢出未吃部分自动转饿死产肉'
                                                : opt.id === 'bin_heat_omelette'
                                                  ? `多余蛋放入储存箱 ${STORAGE_BIN_INACTIVATE_CYCLES} 周期自然失活(-10%/c)为生蛋，环境 >${OMELETTE_HEAT_TEMP_C}℃ 零电自动熟为煎蛋`
                                                  : undefined
                                          }
                                          className={`h-7 px-2 rounded transition-colors whitespace-nowrap shrink-0 ${
                                            active
                                              ? invalidDrown
                                                ? 'bg-oni-heat/20 text-oni-heat font-semibold'
                                                : opt.id === 'hatch_live_prey'
                                                  ? 'bg-oni-power/25 text-oni-power font-semibold'
                                                  : opt.id === 'bin_heat_omelette' ||
                                                      opt.id === 'crack_grill_omelette'
                                                    ? 'bg-oni-bio/20 text-oni-bio font-semibold'
                                                    : 'bg-oni-power/20 text-oni-power font-semibold'
                                              : invalidDrown
                                                ? 'text-oni-text-subtle line-through hover:text-oni-heat'
                                                : 'text-oni-text-muted hover:text-oni-text-strong'
                                          }`}
                                        >
                                          {opt.label}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  {r.tameHappy && (!critter.isAquatic || r.aquaticGroomed) && (
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-oni-text-muted shrink-0">幸福度/直饮器：</span>
                                      <select
                                        value={metrics.happinessBonus}
                                        onChange={(e) =>
                                          updateRanch(r.instanceId, {
                                            happinessBonus: Number(e.target.value),
                                          })
                                        }
                                        aria-label="幸福度加成（直饮器/公寓）"
                                        className="h-7 rounded-md border border-oni-bio/50 bg-oni-bg px-2 text-xs text-oni-bio focus:outline-none focus:border-oni-bio"
                                      >
                                        {HAPPINESS_BONUS_OPTIONS.map((opt) => (
                                          <option key={opt.bonus} value={opt.bonus}>
                                            {opt.label}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                  )}

                                  <div className="flex items-center gap-1.5">
                                    <span className="text-oni-text-muted shrink-0">孵化速率：</span>
                                    <select
                                      value={metrics.incubationBoost}
                                      onChange={(e) =>
                                        updateRanch(r.instanceId, {
                                          incubationBoost: e.target.value as IncubationBoostMode,
                                        })
                                      }
                                      aria-label="孵化速率"
                                      className="h-7 rounded-md border border-oni-border bg-oni-bg px-2 text-xs text-oni-text-strong focus:outline-none focus:border-oni-oxygen"
                                    >
                                      <option value="natural">自然孵化 1× ({metrics.lifecycle.incubationCycles}c)</option>
                                      <option value="cuddle_pip">
                                        毛绒树鼠 2× ({(metrics.lifecycle.incubationCycles / 2).toFixed(1)}c)
                                      </option>
                                      <option value="incubator_lullaby">
                                        摇篮曲孵化器 5× ({(metrics.lifecycle.incubationCycles / 5).toFixed(1)}c)
                                      </option>
                                    </select>
                                  </div>
                                </div>
                              </div>

                              {metrics.eggMode === 'hatch_live_prey' && (
                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-oni-power/40 bg-oni-power/10 px-2.5 py-1.5 text-xs">
                                  <span className="text-oni-text-body">
                                    隔离孵蛋房常驻待孵蛋约{' '}
                                    <strong className="font-mono text-oni-power">
                                      {metrics.livePreyEggBufferCount.toFixed(1)}
                                    </strong>{' '}
                                    枚 · 稳定提供活体{' '}
                                    <strong className="font-mono text-oni-power">
                                      {metrics.livePreyHeadsPerCycle.toFixed(2)}
                                    </strong>{' '}
                                    只/c
                                    {preySupply && (
                                      <>
                                        {' '}· 已捕食{' '}
                                        <strong className="font-mono text-oni-bio">
                                          {preySupply.consumedHeadsPerCycle.toFixed(2)}
                                        </strong>{' '}
                                        只/c
                                        {preySupply.overflowHeadsPerCycle > 1e-4 && (
                                          <>
                                            {' '}· 溢出{' '}
                                            <strong className="font-mono text-oni-oxygen">
                                              {preySupply.overflowHeadsPerCycle.toFixed(2)}
                                            </strong>{' '}
                                            只/c 自动转饿死产肉
                                          </>
                                        )}
                                      </>
                                    )}
                                  </span>
                                </div>
                              )}

                              {metrics.starvationPassiveOutput && (
                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-oni-bio/40 bg-oni-bio/10 px-2.5 py-1.5 text-xs">
                                  <span className="text-oni-text-body">
                                    散养饿死区峰值约{' '}
                                    <strong className="font-mono text-oni-bio">
                                      {Math.round(metrics.starvationTotalPeakCount)}
                                    </strong>{' '}
                                    只（活体 {Math.round(metrics.starvationLiveCount)} 只 + 待孵蛋{' '}
                                    {Math.round(metrics.starvationEggBufferCount)} 枚）· 活体额外分泌{' '}
                                    <strong className="text-oni-bio">
                                      {MATERIAL_MAP[metrics.starvationPassiveOutput.materialId]?.name ||
                                        metrics.starvationPassiveOutput.materialId}
                                    </strong>
                                  </span>
                                  <span className="font-mono tabular-nums font-semibold text-oni-bio">
                                    +
                                    {formatRate(
                                      metrics.starvationPassiveOutput.amountPerCycle,
                                      metrics.starvationPassiveOutput.materialId,
                                      timeUnit,
                                    )}
                                  </span>
                                </div>
                              )}

                              {metrics.drownBlockedWarning && (
                                <div className="flex items-start gap-1.5 rounded-md border border-oni-heat/45 bg-oni-heat/10 px-2.5 py-1.5 text-oni-heat">
                                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                  <span>
                                    不可淹死提醒：{metrics.lifecycle.nonDrownReason}。建议切换为「孵化饿死产肉」或「箱子失活+加热煎蛋」。
                                  </span>
                                </div>
                              )}

                              {/* Seaquine special -50% fertility milking control */}
                              {critter.id === 'seaquine' && (
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-oni-border">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-oni-oxygen font-medium shrink-0">
                                      海马抽卵浆规则 (≥75%繁育抽100kg并扣50%)：
                                    </span>
                                    <div className="inline-flex flex-wrap items-center rounded-md border border-oni-border bg-oni-bg p-0.5 gap-0.5">
                                      {(['none', 'sustain_milk', 'full_milk'] as SeaquineMilkMode[]).map(
                                        (mMode) => (
                                          <button
                                            key={mMode}
                                            type="button"
                                            onClick={() =>
                                              updateRanch(r.instanceId, {
                                                seaquineMilkMode: mMode,
                                              })
                                            }
                                            className={`h-7 px-2 rounded transition-colors whitespace-nowrap shrink-0 ${
                                              metrics.seaquineMilkMode === mMode
                                                ? 'bg-oni-oxygen/20 text-oni-oxygen font-semibold'
                                                : 'text-oni-text-muted hover:text-oni-text-strong'
                                            }`}
                                          >
                                            {getSeaquineMilkModeLabel(mMode)}
                                          </button>
                                        ),
                                      )}
                                    </div>
                                  </div>
                                  <span className="font-mono tabular-nums text-oni-oxygen">
                                    卵浆 +{formatRate(metrics.seaquineOvoleneKgPerCycle, 'ovolene', timeUnit)}
                                  </span>
                                </div>
                              )}

                              {/* Steady-state replacement vs excess + single-egg startup summary */}
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-oni-border">
                                <div className="font-mono tabular-nums text-oni-text-muted flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                                  <span>
                                    寿命 {metrics.lifecycle.lifespanCycles}c (幼{metrics.lifecycle.babyCycles}c)
                                  </span>
                                  <span>
                                    补种留蛋 <strong className="text-oni-text-strong">{metrics.replacementEggsPerCycle.toFixed(3)}</strong> 枚/c
                                  </span>
                                  <span>
                                    多余蛋 <strong className="text-oni-bio">{metrics.excessEggsPerCycle.toFixed(3)}</strong> 枚/c
                                  </span>
                                  <span className="inline-flex items-center gap-1 text-oni-oxygen">
                                    <Clock className="w-3.5 h-3.5" />
                                    {metrics.startup.steadyStateCycle !== null
                                      ? `单蛋起步稳态：第 ${metrics.startup.steadyStateCycle} 周期`
                                      : metrics.startup.blockedBySeaquineFullMilk
                                        ? '满负荷抽卵浆无法自繁（需种池）'
                                        : '当前产蛋率无法自扩繁'}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedTimelineById((prev) => ({
                                      ...prev,
                                      [r.instanceId]: !prev[r.instanceId],
                                    }))
                                  }
                                  className="inline-flex items-center gap-1 text-oni-oxygen hover:underline whitespace-nowrap shrink-0"
                                >
                                  {expandedTimelineById[r.instanceId] ? (
                                    <>
                                      收起爬坡明细
                                      <ChevronUp className="w-3.5 h-3.5" />
                                    </>
                                  ) : (
                                    <>
                                      展开单蛋起步与稳态明细
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    </>
                                  )}
                                </button>
                              </div>

                              {/* Collapsible Startup-to-Steady-State Breakdown */}
                              {expandedTimelineById[r.instanceId] && (
                                <div className="mt-1.5 rounded-md border border-oni-border bg-oni-surface p-2.5 space-y-2 text-xs">
                                  {metrics.startup.reasonIfBlocked && (
                                    <div className="text-oni-power">
                                      说明：{metrics.startup.reasonIfBlocked}
                                    </div>
                                  )}
                                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono tabular-nums">
                                    <div className="rounded-md bg-oni-bg px-2.5 py-1.5 border border-oni-border">
                                      <div className="text-xs font-sans text-oni-text-subtle">首只成体</div>
                                      <div className="text-oni-text-strong font-semibold">
                                        {metrics.startup.firstAdultCycle !== null
                                          ? `第 ${metrics.startup.firstAdultCycle} c`
                                          : '—'}
                                      </div>
                                    </div>
                                    <div className="rounded-md bg-oni-bg px-2.5 py-1.5 border border-oni-border">
                                      <div className="text-xs font-sans text-oni-text-subtle">首枚后代蛋</div>
                                      <div className="text-oni-text-strong font-semibold">
                                        {metrics.startup.firstOffspringEggCycle !== null
                                          ? `第 ${metrics.startup.firstOffspringEggCycle} c`
                                          : '—'}
                                      </div>
                                    </div>
                                    <div className="rounded-md bg-oni-bg px-2.5 py-1.5 border border-oni-border">
                                      <div className="text-xs font-sans text-oni-text-subtle">
                                        满编目标 {r.count} 只
                                      </div>
                                      <div className="text-oni-bio font-semibold">
                                        {metrics.startup.targetAdultsReachedCycle !== null
                                          ? `第 ${metrics.startup.targetAdultsReachedCycle} c`
                                          : '—'}
                                      </div>
                                    </div>
                                    <div className="rounded-md bg-oni-bg px-2.5 py-1.5 border border-oni-border">
                                      <div className="text-xs font-sans text-oni-text-subtle">稳定产出周期</div>
                                      <div className="text-oni-oxygen font-semibold">
                                        {metrics.startup.steadyStateCycle !== null
                                          ? `第 ${metrics.startup.steadyStateCycle} c`
                                          : '—'}
                                      </div>
                                    </div>
                                  </div>

                                  {metrics.startup.stages.length > 0 && (
                                    <div className="space-y-1">
                                      {metrics.startup.stages.map((st, sIdx) => (
                                        <div
                                          key={`${st.label}-${sIdx}`}
                                          className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums"
                                        >
                                          <span className="font-sans text-oni-text-body">
                                            {sIdx + 1}. {st.label}
                                          </span>
                                          <span className="text-oni-text-subtle">
                                            c{st.startCycle} → c{st.endCycle} ({st.note})
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-oni-text-subtle pt-1 border-t border-oni-border font-mono tabular-nums">
                                    <span>爬坡中途老死补种：{metrics.startup.oldAgeDeathsDuringRamp} 次</span>
                                    <span>
                                      多余蛋处置延迟：+{metrics.startup.disposalLagCycles} 周期
                                    </span>
                                    {metrics.eggMode === 'hatch_starve' && (
                                      <span className="text-oni-power">
                                        稳态饿死房滞留幼体：约 {metrics.startup.starvingBufferCritters} 只
                                      </span>
                                    )}
                                    {metrics.eggMode === 'bin_heat_omelette' && (
                                      <span className="text-oni-bio">
                                        稳态箱内失活滞留蛋：约 {metrics.startup.binBufferEggs} 枚 (≥{OMELETTE_HEAT_TEMP_C}℃自熟煎蛋 {Math.round(metrics.autoHeatedOmeletteKcalPerCycle).toLocaleString('en-US')} kcal/c)
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                          {!advOpen && metrics.drownBlockedWarning && (
                            <div className="flex items-start gap-1.5 rounded-md border border-oni-heat/45 bg-oni-heat/10 px-2.5 py-1.5 text-xs text-oni-heat">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>
                                不可淹死提醒：{metrics.lifecycle.nonDrownReason}。建议展开选项切换为「孵化饿死产肉」或「箱子失活+加热煎蛋」。
                              </span>
                            </div>
                          )}

                          {/* Critter-Specific Downstream Byproduct Processing Controls (controlled by advOpen) */}
                          {advOpen && (() => {
                            const rawByproducts: Array<{
                              materialId: string;
                              amountPerCycle: number;
                              sourceTag: string;
                            }> = [];
                            for (const o of diet.outputs) {
                              rawByproducts.push({
                                materialId: o.materialId,
                                amountPerCycle: o.amountPerCycle * r.count * mult,
                                sourceTag: critter.name,
                              });
                            }
                            if (
                              metrics.starvationPassiveOutput &&
                              metrics.starvationPassiveOutput.amountPerCycle > 0
                            ) {
                              rawByproducts.push({
                                materialId: metrics.starvationPassiveOutput.materialId,
                                amountPerCycle: metrics.starvationPassiveOutput.amountPerCycle,
                                sourceTag: `${critter.name}散养区活体`,
                              });
                            }
                            if (critter.shearingOutputs) {
                              for (const s of critter.shearingOutputs) {
                                if (critter.id === 'seaquine' && s.materialId === 'ovolene') {
                                  if (metrics.seaquineOvoleneKgPerCycle > 0) {
                                    rawByproducts.push({
                                      materialId: 'ovolene',
                                      amountPerCycle: metrics.seaquineOvoleneKgPerCycle,
                                      sourceTag: critter.name,
                                    });
                                  }
                                  continue;
                                }
                                rawByproducts.push({
                                  materialId: s.materialId,
                                  amountPerCycle: s.amountPerCycle * r.count * mult,
                                  sourceTag: critter.name,
                                });
                              }
                            }
                            const procRes = applyCritterByproductProcessing(
                              rawByproducts,
                              r.processingOptions,
                            );
                            const specificGroups = procRes.processableGroups.filter(
                              (g) => g.inputMaterialId !== 'egg_shell',
                            );
                            if (specificGroups.length === 0) return null;
                            return (
                              <div className="border-l-2 border-oni-oxygen/50 pl-3 py-1 space-y-1.5 text-xs">
                                <div className="text-oni-text-muted font-medium">
                                  特定产出后续加工：
                                </div>
                                {specificGroups.map((grp) => {
                                  const rawMatName =
                                    MATERIAL_MAP[grp.inputMaterialId]?.name || grp.inputMaterialId;
                                  const activeId = grp.activeProcessor?.id || 'raw';
                                  return (
                                    <div
                                      key={grp.inputMaterialId}
                                      className="flex flex-wrap items-center gap-1.5"
                                    >
                                      <span className="text-oni-text-body font-mono tabular-nums shrink-0">
                                        {rawMatName} ({grp.rawAmountPerCycle.toFixed(1)} kg/周期)：
                                      </span>
                                      <div className="inline-flex flex-wrap items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const nextOpts = { ...(r.processingOptions || {}) };
                                            delete nextOpts[grp.inputMaterialId];
                                            updateRanch(r.instanceId, {
                                              processingOptions: nextOpts,
                                            });
                                          }}
                                          className={`h-7 px-2 rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                                            activeId === 'raw'
                                              ? 'border-oni-text-muted bg-oni-border text-oni-text-strong font-semibold'
                                              : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                                          }`}
                                        >
                                          保留原产
                                        </button>
                                        {grp.processors.map((proc) => {
                                          const isActive = activeId === proc.id;
                                          return (
                                            <button
                                              key={proc.id}
                                              type="button"
                                              onClick={() => {
                                                const nextOpts = {
                                                  ...(r.processingOptions || {}),
                                                  [grp.inputMaterialId]: proc.id,
                                                };
                                                updateRanch(r.instanceId, {
                                                  processingOptions: nextOpts,
                                                });
                                              }}
                                              title={proc.note}
                                              className={`h-7 px-2 rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                                                isActive
                                                  ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                                                  : 'border-oni-border bg-oni-bg text-oni-text-muted hover:border-oni-oxygen/50 hover:text-oni-text-strong'
                                              }`}
                                            >
                                              {proc.label}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            );
                          })()}

                          {/* Automatic Plant-Supply Pairing Recommendation (with hide/expand) */}
                          {activeSupplier &&
                            feedMatId &&
                            feedRequired > 0 &&
                            (() => {
                              const companionKey = `harvest:${r.instanceId}`;
                              const isHidden = Boolean(hiddenCompanionByKey[companionKey]);
                              if (isHidden) {
                                return (
                                  <div className="rounded-md border border-oni-border bg-oni-surface-alt px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                                    <span className="text-oni-text-muted">
                                      配套种植供料：{shortName(activeSupplier.plant.name)} →{' '}
                                      {MATERIAL_MAP[feedMatId]?.name || feedMatId}（已隐藏）
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => toggleHiddenCompanion(companionKey)}
                                      className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-oxygen hover:border-oni-oxygen/60 transition-colors shrink-0"
                                    >
                                      <Eye className="w-3 h-3" />
                                      展开
                                    </button>
                                  </div>
                                );
                              }
                              return (
                            <div className="rounded-md border border-oni-border bg-oni-surface-alt p-2.5 space-y-2 text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 flex-wrap text-oni-text-body">
                                  <Sprout className="w-3.5 h-3.5 text-oni-bio shrink-0" />
                                  <span>
                                    配套种植供料：本群消耗{' '}
                                    <strong className="text-oni-text-strong">
                                      {MATERIAL_MAP[feedMatId]?.name || feedMatId}
                                    </strong>{' '}
                                    <span className="font-mono text-oni-warm">
                                      {formatRate(feedRequired, feedMatId, timeUnit)}
                                    </span>
                                  </span>
                                  {plantSuppliers.length > 1 ? (
                                    <select
                                      value={activeSupplier.plant.id}
                                      onChange={(e) =>
                                        setSelectedSupplierByCritter((prev) => ({
                                          ...prev,
                                          [r.instanceId]: e.target.value,
                                        }))
                                      }
                                      aria-label="选择配套产料植物"
                                      className="h-7 rounded-md border border-oni-border bg-oni-bg-deep px-2 text-xs text-oni-bio focus:outline-none"
                                    >
                                      {plantSuppliers.map((sup) => (
                                        <option key={sup.plant.id} value={sup.plant.id}>
                                          {shortName(sup.plant.name)} (
                                          {formatRate(sup.amountPerCycle, feedMatId, timeUnit)}/株)
                                        </option>
                                      ))}
                                    </select>
                                  ) : (
                                    <span className="text-oni-bio font-semibold">
                                      ← {shortName(activeSupplier.plant.name)} (
                                      {formatRate(activeSupplier.amountPerCycle, feedMatId, timeUnit)}
                                      /株)
                                    </span>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => toggleHiddenCompanion(companionKey)}
                                  aria-label="隐藏配套种植供料"
                                  className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-text-muted hover:text-oni-text-strong transition-colors shrink-0"
                                >
                                  <EyeOff className="w-3 h-3" />
                                  隐藏
                                </button>
                              </div>

                              {(() => {
                                const supPlant = activeSupplier.plant;
                                const supWildOnly = isWildOnlyPlant(supPlant.id);
                                const supCanPot = canPlantUseFlowerPot(supPlant);
                                const existingPlant = plants.find((p) => p.plantId === supPlant.id);
                                const existingPerPlantRate = existingPlant
                                  ? computePlantEffectiveRates(supPlant, {
                                      count: 1,
                                      wild: existingPlant.wild,
                                      flowerPot: existingPlant.flowerPot,
                                      critterBoost: existingPlant.critterBoost,
                                      farmerTouch: existingPlant.farmerTouch,
                                      mutation: existingPlant.mutation,
                                      spacedOutEnabled: enabledDlcs.includes('spaced_out'),
                                    }).outputs.find((o) => o.materialId === feedMatId)
                                      ?.amountPerCycle || 0
                                  : 0;
                                const existingHasCustomRate =
                                  Boolean(existingPlant) &&
                                  existingPerPlantRate > 0 &&
                                  Math.abs(existingPerPlantRate - activeSupplier.amountPerCycle) >
                                    1e-4 &&
                                  Math.abs(
                                    existingPerPlantRate - activeSupplier.amountPerCycle * 0.25,
                                  ) > 1e-4;
                                const exactExistingBoosted =
                                  existingHasCustomRate && existingPerPlantRate > 0
                                    ? feedRequired / existingPerPlantRate
                                    : 0;

                                return (
                                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-oni-border">
                                    <div className="font-mono tabular-nums text-oni-text-muted">
                                      {supWildOnly ? (
                                        <>
                                          仅野生精确需{' '}
                                          <strong className="text-oni-power">
                                            {exactDomestic.toFixed(2)}
                                          </strong>{' '}
                                          株（建 {Math.ceil(exactDomestic)} 株）
                                        </>
                                      ) : (
                                        <>
                                          精确需：培育{' '}
                                          <strong className="text-oni-bio">
                                            {exactDomestic.toFixed(2)}
                                          </strong>{' '}
                                          株（建 {Math.ceil(exactDomestic)} 株） / 野生{' '}
                                          <strong className="text-oni-oxygen">
                                            {exactWild.toFixed(2)}
                                          </strong>{' '}
                                          株（建 {Math.ceil(exactWild)} 株）
                                        </>
                                      )}
                                      {currentPlantedSupply > 0 && (
                                        <span className="ml-2 text-oni-text-body">
                                          · 已种产出{' '}
                                          {formatRate(currentPlantedSupply, feedMatId, timeUnit)}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                      {supWildOnly ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            upsertMatchingPlant(
                                              supPlant.id,
                                              Math.ceil(exactDomestic),
                                              true,
                                            )
                                          }
                                          className="h-7 px-2.5 rounded-md bg-oni-power/15 border border-oni-power/50 text-oni-power hover:bg-oni-power/25 font-medium whitespace-nowrap transition-colors"
                                        >
                                          + 一键配齐野生 ({Math.ceil(exactDomestic)}株)
                                        </button>
                                      ) : (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              upsertMatchingPlant(
                                                supPlant.id,
                                                Math.ceil(exactDomestic),
                                                false,
                                                { flowerPot: false },
                                              )
                                            }
                                            className="h-7 px-2.5 rounded-md bg-oni-bio/15 border border-oni-bio/50 text-oni-bio hover:bg-oni-bio/25 font-medium whitespace-nowrap transition-colors"
                                          >
                                            + 一键配齐培育 ({Math.ceil(exactDomestic)}株)
                                          </button>
                                          {supCanPot && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                upsertMatchingPlant(
                                                  supPlant.id,
                                                  Math.ceil(exactDomestic),
                                                  false,
                                                  { flowerPot: true },
                                                )
                                              }
                                              title="以花盆白嫖模式配齐（免固体肥料且保持 100% 培育生长速度）"
                                              className="h-7 px-2.5 rounded-md bg-oni-teal/15 border border-oni-teal/50 text-oni-teal hover:bg-oni-teal/25 font-medium whitespace-nowrap transition-colors"
                                            >
                                              + 花盆白嫖 ({Math.ceil(exactDomestic)}株)
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() =>
                                              upsertMatchingPlant(
                                                supPlant.id,
                                                Math.ceil(exactWild),
                                                true,
                                                { flowerPot: false },
                                              )
                                            }
                                            className="h-7 px-2.5 rounded-md bg-oni-oxygen/10 border border-oni-oxygen/45 text-oni-oxygen hover:bg-oni-oxygen/20 font-medium whitespace-nowrap transition-colors"
                                          >
                                            + 野生零肥 ({Math.ceil(exactWild)}株)
                                          </button>
                                        </>
                                      )}
                                      {existingHasCustomRate && exactExistingBoosted > 0 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            upsertMatchingPlant(
                                              supPlant.id,
                                              Math.ceil(exactExistingBoosted),
                                              false,
                                              { keepExistingBoosts: true },
                                            )
                                          }
                                          title="保留当前植物的花盆/授粉/微肥加成并调整株数以刚好配平"
                                          className="h-7 px-2.5 rounded-md bg-oni-power/15 border border-oni-power/50 text-oni-power hover:bg-oni-power/25 font-medium whitespace-nowrap transition-colors"
                                        >
                                          按当前加成配平 ({Math.ceil(exactExistingBoosted)}株)
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })()}
                            </div>
                              );
                            })()}

                          {/* Quick Metrics Line (reflects active egg mode, multi-diet & byproduct processing) */}
                          {(() => {
                            const resolvedSlots = dietBreakdown?.slots || [
                              {
                                slotIndex: 0,
                                dietId: diet.id,
                                diet,
                                isPrimary: true,
                                share: 1,
                                effectiveScale: r.count * mult,
                                preferredPreyCritterId: r.preferredPreyCritterId,
                              },
                            ];
                            const rawByproducts: Array<{
                              materialId: string;
                              amountPerCycle: number;
                              sourceTag: string;
                            }> = [];
                            for (const slot of resolvedSlots) {
                              if (slot.effectiveScale <= 1e-6) continue;
                              for (const o of slot.diet.outputs) {
                                rawByproducts.push({
                                  materialId: o.materialId,
                                  amountPerCycle: o.amountPerCycle * slot.effectiveScale,
                                  sourceTag: '排泄',
                                });
                              }
                            }
                            if (
                              metrics.starvationPassiveOutput &&
                              metrics.starvationPassiveOutput.amountPerCycle > 0
                            ) {
                              rawByproducts.push({
                                materialId: metrics.starvationPassiveOutput.materialId,
                                amountPerCycle: metrics.starvationPassiveOutput.amountPerCycle,
                                sourceTag: '散养活体',
                              });
                            }
                            if (critter.shearingOutputs) {
                              for (const s of critter.shearingOutputs) {
                                if (critter.id === 'seaquine' && s.materialId === 'ovolene') {
                                  if (metrics.seaquineOvoleneKgPerCycle > 0) {
                                    rawByproducts.push({
                                      materialId: 'ovolene',
                                      amountPerCycle: metrics.seaquineOvoleneKgPerCycle,
                                      sourceTag: '修剪/挤取',
                                    });
                                  }
                                  continue;
                                }
                                rawByproducts.push({
                                  materialId: s.materialId,
                                  amountPerCycle: s.amountPerCycle * r.count * mult,
                                  sourceTag: '修剪/挤取',
                                });
                              }
                            }
                            if (metrics.eggShellKgPerCycle > 0) {
                              rawByproducts.push({
                                materialId: 'egg_shell',
                                amountPerCycle: metrics.eggShellKgPerCycle,
                                sourceTag:
                                  metrics.eggMode === 'bin_heat_omelette' ||
                                  metrics.eggMode === 'crack_grill_omelette'
                                    ? '失活/敲蛋+补种'
                                    : '孵化',
                              });
                            }
                            for (const bonus of metrics.crackBonusOutputs) {
                              if (bonus.amountPerCycle > 0) {
                                rawByproducts.push({
                                  materialId: bonus.materialId,
                                  amountPerCycle: bonus.amountPerCycle,
                                  sourceTag: '敲蛋副产',
                                });
                              }
                            }
                            const procRes = applyCritterByproductProcessing(
                              rawByproducts,
                              r.processingOptions,
                            );
                            const isOmeletteMode =
                              metrics.eggMode === 'bin_heat_omelette' ||
                              metrics.eggMode === 'crack_grill_omelette';
                            const isLivePreyMode = metrics.eggMode === 'hatch_live_prey';
                            return (
                              <div className="text-xs font-mono tabular-nums text-oni-text-muted flex flex-wrap gap-x-4 gap-y-1">
                                {resolvedSlots.map((slot) => {
                                  if (slot.effectiveScale <= 1e-6) return null;
                                  const sDiet = slot.diet;
                                  const pctTag =
                                    resolvedSlots.filter((x) => x.effectiveScale > 1e-6).length > 1
                                      ? `(${Math.round(slot.share * 100)}%)`
                                      : '';
                                  if (sDiet.input) {
                                    return (
                                      <span
                                        key={`din-${slot.dietId}`}
                                        className={
                                          slot.isPrimary
                                            ? 'text-oni-heat font-medium'
                                            : 'text-oni-oxygen font-medium'
                                        }
                                      >
                                        -耗 {MATERIAL_MAP[sDiet.input.materialId]?.name || sDiet.input.materialId}
                                        {pctTag}:{' '}
                                        {formatRate(
                                          sDiet.input.amountPerCycle * slot.effectiveScale,
                                          sDiet.input.materialId,
                                          timeUnit,
                                        )}
                                      </span>
                                    );
                                  }
                                  if (sDiet.livePrey) {
                                    const preyId = resolvePreferredPreyCritterId(
                                      sDiet.livePrey,
                                      slot.preferredPreyCritterId,
                                    );
                                    const pSpec = CRITTER_MAP[preyId];
                                    const heads =
                                      getRequiredLivePreyHeadsPerPredatorUnit(
                                        sDiet.livePrey,
                                        preyId,
                                      ) * slot.effectiveScale;
                                    return (
                                      <span
                                        key={`dprey-${slot.dietId}`}
                                        className="text-oni-power font-medium"
                                      >
                                        -捕食活体 {pSpec ? shortName(pSpec.name) : preyId}
                                        {pctTag}: {heads.toFixed(2)} 只/c
                                      </span>
                                    );
                                  }
                                  if (sDiet.livePlant) {
                                    return (
                                      <span
                                        key={`dlp-${slot.dietId}`}
                                        className="text-oni-heat/90 font-medium"
                                      >
                                        -啃 {sDiet.livePlant.plantName}
                                        {pctTag}{' '}
                                        {(
                                          (r.plantMode === 'wild'
                                            ? sDiet.livePlant.wildPerCritter
                                            : sDiet.livePlant.domesticPerCritter) *
                                          slot.effectiveScale
                                        ).toFixed(1)}{' '}
                                        株({r.plantMode === 'wild' ? '野' : '培'})
                                      </span>
                                    );
                                  }
                                  return null;
                                })}
                                {metrics.canLayEggs && isLivePreyMode && (
                                  <>
                                    <span className="text-oni-power font-medium">
                                      +供活体饲料: {metrics.livePreyHeadsPerCycle.toFixed(2)} 只/c
                                    </span>
                                    {preySupply && preySupply.overflowMeatKgPerCycle > 1e-6 && (
                                      <span className="text-oni-oxygen">
                                        +溢出饿死{MATERIAL_MAP[preySupply.overflowMeatMaterialId]?.name || '肉'}:{' '}
                                        {formatRate(
                                          preySupply.overflowMeatKgPerCycle,
                                          preySupply.overflowMeatMaterialId,
                                          timeUnit,
                                        )}
                                      </span>
                                    )}
                                    {metrics.replacementMeatKgPerCycle > 1e-6 && (
                                      <span className="text-oni-text-body">
                                        +老死补种{MATERIAL_MAP[metrics.meatMaterialId]?.name || '肉'}:{' '}
                                        {formatRate(
                                          metrics.replacementMeatKgPerCycle,
                                          metrics.meatMaterialId,
                                          timeUnit,
                                        )}
                                      </span>
                                    )}
                                  </>
                                )}
                                {metrics.canLayEggs && !isOmeletteMode && !isLivePreyMode && (
                                  <>
                                    {metrics.meatKgPerCycle > 0 && (
                                      <span className="text-oni-power">
                                        +{getEggModeShortLabel(metrics.eggMode)}
                                        ({MATERIAL_MAP[metrics.meatMaterialId]?.name || '肉'}):{' '}
                                        {formatRate(metrics.meatKgPerCycle, metrics.meatMaterialId, timeUnit)}
                                      </span>
                                    )}
                                    {metrics.crackRawEggKgPerCycle > 0 && (
                                      <span className="text-oni-text-subtle">
                                        (若多余蛋做煎蛋: +{metrics.crackRawEggKgPerCycle.toFixed(2)} kg生蛋)
                                      </span>
                                    )}
                                  </>
                                )}
                                {metrics.canLayEggs && isOmeletteMode && (
                                  <>
                                    <span className="text-oni-bio">
                                      +{metrics.eggMode === 'bin_heat_omelette' ? '箱子失活生蛋' : '敲蛋生蛋'}:{' '}
                                      {formatRate(metrics.rawEggKgPerCycle, 'raw_egg', timeUnit)}
                                    </span>
                                    {metrics.meatKgPerCycle > 0 && (
                                      <span className="text-oni-power">
                                        +老死补种{MATERIAL_MAP[metrics.meatMaterialId]?.name || '肉'}:{' '}
                                        {formatRate(metrics.meatKgPerCycle, metrics.meatMaterialId, timeUnit)}
                                      </span>
                                    )}
                                  </>
                                )}
                                {procRes.extraInputs.map((inp, idx) => (
                                  <span key={`ein-${inp.materialId}-${idx}`} className="text-oni-warm">
                                    -加工耗 {MATERIAL_MAP[inp.materialId]?.name || inp.materialId}:{' '}
                                    {formatRate(inp.amountPerCycle, inp.materialId, timeUnit)}
                                  </span>
                                ))}
                                {procRes.finalOutputs.map((out, idx) => {
                                  const m = MATERIAL_MAP[out.materialId];
                                  const cls = out.fromProcessor
                                    ? 'text-oni-oxygen'
                                    : out.materialId === 'egg_shell'
                                      ? 'text-oni-text-body'
                                      : out.sourceTag === '修剪/挤取'
                                        ? 'text-oni-power'
                                        : 'text-oni-bio';
                                  return (
                                    <span key={`out-${out.materialId}-${idx}`} className={cls}>
                                      +{out.fromProcessor ? '加工产 ' : ''}
                                      {m?.name || out.materialId}:{' '}
                                      {formatRate(out.amountPerCycle, out.materialId, timeUnit)}
                                    </span>
                                  );
                                })}
                              </div>
                            );
                          })()}
                          {showEnvSpecs && (diet.livePlant?.note || diet.environmentNote) && (
                            <div className="text-xs text-oni-text-subtle">
                              注：{diet.livePlant?.note || diet.environmentNote}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 2. Plant Cultivation Roster (40 All-DLC Plants with Critter Pairing!) */}
              <div className="rounded-lg border border-oni-border bg-oni-surface p-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sprout className="w-4 h-4 text-oni-bio" />
                    <h2 className="text-sm font-semibold text-oni-text-strong">
                      种植植物清单 ({plants.length})
                    </h2>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <EntityPicker
                    mode="desktop"
                    options={plantPickerOptions}
                    value={effectivePlantId}
                    onChange={setSelectedPlantId}
                    title="选择种植植物"
                    searchPlaceholder="搜植物名称或产出（如 巨钳蚌、珍珠、冰霜小麦）..."
                    ariaLabel="选择种植植物"
                    accentClass="focus:border-oni-bio"
                    className="flex-1 min-w-0"
                  />
                  <button
                    type="button"
                    onClick={handleAddPlant}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-oni-oxygen hover:bg-oni-oxygen-hover text-xs font-semibold text-oni-on-accent transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    添加种植植物
                  </button>
                </div>

                {plants.length === 0 ? (
                  <div className="py-8 text-center text-xs text-oni-text-subtle border border-dashed border-oni-border rounded-md">
                    尚未添加种植植物。可从上方手动选择（如巨钳蚌、藤壶星、塔藻、管虫、糖心树），或直接在上方小动物卡片中点击「一键配齐」自动加入！
                  </div>
                ) : (
                  <div className="divide-y divide-oni-border">
                    {plants.map((p) => {
                      const spec = WIKI_PLANT_MAP[p.plantId];
                      if (!spec) return null;
                      const dlcOn = enabledDlcs.includes(spec.dlc);
                      const spacedOutEnabled = enabledDlcs.includes('spaced_out');
                      const rates = computePlantEffectiveRates(spec, {
                        count: p.count,
                        wild: p.wild,
                        flowerPot: p.flowerPot,
                        critterBoost: p.critterBoost,
                        farmerTouch: p.farmerTouch,
                        mutation: p.mutation,
                        spacedOutEnabled,
                      });
                      const plantEnv = getEffectivePlantEnvSpec(
                        p.plantId,
                        p.mutation,
                        spacedOutEnabled,
                      );
                      const speedPct = Math.round(rates.growthSpeedFraction * 100);
                      const rawKcalPerCycle = rates.outputs.reduce(
                        (sum, out) =>
                          sum +
                          out.amountPerCycle *
                            (SHARED_CATALOG.foodEnergyByMaterial?.[out.materialId]?.kcalPerUnit || 0),
                        0,
                      );

                      // Reverse capacity hints: live-grazing critters (e.g. Drecko/Glossy Drecko/Pip/Moo) + harvest-feed critters
                      const feedableCritters: Array<{
                        cand: CritterFeedCandidate;
                        matName: string;
                        supportedCount: number;
                        isLive?: boolean;
                      }> = [];
                      const seenFeedKeys = new Set<string>();

                      // 1. Live grazing critters (eat plant maturity directly)
                      const liveConsumers = crittersByLivePlantId.get(spec.id) || [];
                      for (const cand of liveConsumers) {
                        const key = `${cand.critterId}:${cand.dietId}`;
                        if (seenFeedKeys.has(key)) continue;
                        seenFeedKeys.add(key);
                        const domPerC = cand.domesticPerCritter || cand.amountPerCycle;
                        const wildPerC = cand.wildPerCritter || domPerC * 4;
                        const supportedCount =
                          rates.effectiveWild &&
                          !p.critterBoost &&
                          rates.mutation === 'original'
                            ? p.count / wildPerC
                            : (p.count * rates.harvestFrequencyMultiplier) / domPerC;
                        if (supportedCount > 0) {
                          feedableCritters.push({
                            cand,
                            matName: '啃活体',
                            supportedCount,
                            isLive: true,
                          });
                        }
                      }

                      // 2. Harvest output feed critters
                      for (const out of rates.outputs) {
                        const consumers = crittersByFeedMaterial.get(out.materialId) || [];
                        for (const cand of consumers) {
                          const key = `${cand.critterId}:${cand.dietId}`;
                          if (seenFeedKeys.has(key)) continue;
                          seenFeedKeys.add(key);
                          feedableCritters.push({
                            cand,
                            matName: MATERIAL_MAP[out.materialId]?.name || out.materialId,
                            supportedCount: out.amountPerCycle / cand.amountPerCycle,
                            isLive: false,
                          });
                        }
                      }

                      return (
                        <div
                          key={p.instanceId}
                          className={`py-4 space-y-2.5 ${!dlcOn ? 'opacity-40' : ''}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <EntityLabel display={getPlantDisplay(spec)} size="md" iconSize={48} />
                                <span
                                  className={`font-mono text-xs font-semibold tabular-nums ${
                                    speedPct > 100
                                      ? 'text-oni-power'
                                      : rates.effectiveFlowerPot
                                        ? 'text-oni-bio'
                                        : 'text-oni-text-muted'
                                  }`}
                                >
                                  生长速率 {speedPct}% · {rates.effectiveGrowthCycles.toFixed(1)} 周期/熟
                                </span>
                                {rates.mutation !== 'original' && (
                                  <span className="font-mono text-xs font-semibold tabular-nums text-oni-rad">
                                    变异·{rates.mutationSpec.name} (产出×{rates.outputMultiplier.toFixed(2)})
                                  </span>
                                )}
                              </div>
                              {showEnvSpecs && <EnvSpecLine spec={plantEnv} className="mt-1" />}
                              {showEnvSpecs && (
                                <p className="text-xs text-oni-text-muted mt-1 leading-relaxed">
                                  {spec.note}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => removePlant(p.instanceId)}
                              aria-label={`移除 ${spec.name}`}
                              className="p-1 text-oni-text-subtle hover:text-oni-heat"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          {/* Count & Cultivation Mode Controls (Domestic / Flower Pot Trick / Wild) */}
                          <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs">
                            <div className="flex items-center gap-1.5">
                              <span className="text-oni-text-muted">株数</span>
                              <NumericInput
                                min={1}
                                max={500}
                                defaultValue={1}
                                value={p.count}
                                onChange={(val) => updatePlant(p.instanceId, { count: val })}
                                ariaLabel={`${spec.name}株数`}
                                className="w-20 h-8 rounded-md border border-oni-border bg-oni-bg px-2.5 font-mono text-ui text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-bio"
                              />
                              <span className="text-oni-text-subtle">株</span>
                            </div>

                            {rates.wildOnly ? (
                              <span className="text-xs font-medium text-oni-power">
                                仅野生采集 · 不可人工施肥 (自然砖原生口径)
                              </span>
                            ) : (
                              <div className="inline-flex items-center rounded-md border border-oni-border bg-oni-bg p-0.5 text-xs">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updatePlant(p.instanceId, { wild: false, flowerPot: false })
                                  }
                                  className={`h-7 px-2.5 rounded font-medium transition-colors whitespace-nowrap shrink-0 ${
                                    !rates.effectiveWild && !rates.effectiveFlowerPot
                                      ? 'bg-oni-bio/20 text-oni-bio'
                                      : 'text-oni-text-muted hover:text-oni-text-strong'
                                  }`}
                                >
                                  人工培育 (100%)
                                </button>
                                {rates.canFlowerPot && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updatePlant(p.instanceId, { wild: false, flowerPot: true })
                                    }
                                    title="花盆白嫖：仅限纯固体施肥（无液体灌溉）植物，免去固体肥料且保持 100% 培育生长速度"
                                    className={`h-7 px-2.5 rounded font-medium transition-colors whitespace-nowrap shrink-0 ${
                                      rates.effectiveFlowerPot
                                        ? 'bg-oni-teal/20 text-oni-teal'
                                        : 'text-oni-text-muted hover:text-oni-text-strong'
                                    }`}
                                  >
                                    花盆白嫖 (免固肥)
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    updatePlant(p.instanceId, {
                                      wild: true,
                                      flowerPot: false,
                                      farmerTouch: false,
                                    })
                                  }
                                  className={`h-7 px-2.5 rounded font-medium transition-colors whitespace-nowrap shrink-0 ${
                                    rates.effectiveWild
                                      ? 'bg-oni-oxygen/20 text-oni-oxygen'
                                      : 'text-oni-text-muted hover:text-oni-text-strong'
                                  }`}
                                >
                                  野生零肥 (25%)
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Growth Boosts: Critter Pollination + Farm Station Farmer's Touch */}
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <label className="inline-flex items-center gap-1.5 text-oni-text-muted">
                              <span className="whitespace-nowrap">授粉加速</span>
                              <select
                                value={rates.critterBoost}
                                onChange={(e) =>
                                  updatePlant(p.instanceId, {
                                    critterBoost: e.target.value as PlantCritterBoost,
                                  })
                                }
                                aria-label={`${spec.name}小动物授粉加速`}
                                className="h-7 rounded-md border border-oni-border bg-oni-bg px-2 text-xs text-oni-text-strong focus:outline-none focus:border-oni-bio"
                              >
                                {PLANT_CRITTER_BOOST_OPTIONS.map((opt) => (
                                  <option key={opt.id} value={opt.id}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </label>

                            {!rates.effectiveWild && (
                              <button
                                type="button"
                                onClick={() =>
                                  updatePlant(p.instanceId, {
                                    farmerTouch: !rates.effectiveFarmerTouch,
                                  })
                                }
                                title="农业站微肥（温室房间）：每株消耗 5 kg/周期 肥料，提供 +100% 生长速度（与授粉加速加算）"
                                className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                                  rates.effectiveFarmerTouch
                                    ? 'border-oni-power/60 bg-oni-power/15 text-oni-power'
                                    : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                                }`}
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>
                                  农业站微肥 +100%
                                  {rates.effectiveFarmerTouch ? ' (已开启 · -5kg肥料/株)' : ''}
                                </span>
                              </button>
                            )}

                            <PlantMutationSelector
                              plantId={p.plantId}
                              mutation={p.mutation}
                              enabledDlcs={enabledDlcs}
                              onChange={(nextMutation) =>
                                updatePlant(p.instanceId, { mutation: nextMutation })
                              }
                            />
                          </div>

                          {/* Plant Inputs & Outputs Readout */}
                          <div className="text-xs font-mono tabular-nums flex flex-wrap gap-x-4 gap-y-1">
                            {rates.wildOnly ? (
                              <span className="text-oni-power">仅野生采集 · 零肥零水</span>
                            ) : rates.effectiveWild ? (
                              <span className="text-oni-oxygen">野生零肥无肥料/灌溉消耗</span>
                            ) : rates.effectiveFlowerPot && rates.inputs.length === 0 ? (
                              <span className="text-oni-teal">花盆白嫖 · 免固体肥料 (100% 基础生长)</span>
                            ) : rates.inputs.length === 0 ? (
                              <span className="text-oni-text-subtle">无直接施肥消耗（依赖环境/捕食）</span>
                            ) : (
                              <>
                                {rates.effectiveFlowerPot && (
                                  <span className="text-oni-teal">花盆免固肥</span>
                                )}
                                {rates.inputs.map((inp) => (
                                  <span key={inp.materialId} className="text-oni-warm">
                                    -耗 {MATERIAL_MAP[inp.materialId]?.name || inp.materialId}:{' '}
                                    {formatRate(inp.amountPerCycle, inp.materialId, timeUnit)}
                                  </span>
                                ))}
                              </>
                            )}
                            {rates.outputs.map((out) => (
                              <span key={out.materialId} className="text-oni-bio">
                                +产 {MATERIAL_MAP[out.materialId]?.name || out.materialId}:{' '}
                                {formatRate(out.amountPerCycle, out.materialId, timeUnit)}
                              </span>
                            ))}
                            {rawKcalPerCycle > 0 && (
                              <span className="text-oni-power">
                                ≈ {Math.round(rawKcalPerCycle).toLocaleString('zh-CN')} 千卡/周期
                              </span>
                            )}
                          </div>

                          {/* Predatory Plant Live-Prey Pairing Bar (e.g. Lura Plant -> Gnit, with hide/expand) */}
                          {spec.livePrey &&
                            (() => {
                              const lp = spec.livePrey;
                              const companionKey = `plantPrey:${p.instanceId}`;
                              const isHidden = Boolean(hiddenCompanionByKey[companionKey]);
                              const chosenPreyId = resolvePreferredPreyCritterId(
                                lp,
                                p.preferredPreyCritterId,
                              );
                              const preySpec = CRITTER_MAP[chosenPreyId];
                              const compatiblePrey = lp.compatiblePreyIds
                                .map((id) => CRITTER_MAP[id])
                                .filter(
                                  (c): c is NonNullable<typeof c> =>
                                    Boolean(c) &&
                                    (enabledDlcs.includes(c.dlc) || c.id === chosenPreyId),
                                );
                              const loopRow = forwardSummary.livePredationLoops.find(
                                (row) => row.predatorUid === p.instanceId,
                              );
                              const reqHeads =
                                loopRow?.requiredHeadsPerCycle ??
                                lp.amountPerCycle * p.count * rates.harvestFrequencyMultiplier;
                              const suppliedHeads = loopRow?.suppliedHeadsPerCycle ?? 0;
                              const deficitHeads = loopRow?.deficitHeadsPerCycle ?? reqHeads;
                              const satisfied = loopRow?.satisfied ?? false;
                              const perBreeder = getLivePreyExcessRatePerBreeder(chosenPreyId);
                              const totalBreeders =
                                loopRow?.totalRecommendedBreeders ??
                                (perBreeder > 1e-6 ? Math.ceil(reqHeads / perBreeder - 1e-6) : 0);

                              if (isHidden) {
                                return (
                                  <div className="rounded-lg border border-oni-power/35 bg-oni-power/5 px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                                    <span className="text-oni-text-muted">
                                      活体捕食配套：{preySpec ? shortName(preySpec.name) : chosenPreyId}（需 {reqHeads.toFixed(2)} 只/c · 已隐藏）
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => toggleHiddenCompanion(companionKey)}
                                      className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-oxygen hover:border-oni-oxygen/60 transition-colors shrink-0"
                                    >
                                      <Eye className="w-3 h-3" />
                                      展开
                                    </button>
                                  </div>
                                );
                              }

                              return (
                                <div className="rounded-lg border border-oni-power/40 bg-oni-power/5 px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                                  <div className="flex items-center gap-1.5 flex-wrap text-oni-text-body">
                                    <Utensils className="w-3.5 h-3.5 text-oni-power shrink-0" />
                                    <span className="font-medium text-oni-text-strong">
                                      活体猎物配套：
                                    </span>
                                    <select
                                      value={chosenPreyId}
                                      onChange={(e) =>
                                        updatePlant(p.instanceId, {
                                          preferredPreyCritterId: e.target.value,
                                        })
                                      }
                                      aria-label="选择捕食植物活体猎物"
                                      className="h-7 rounded-md border border-oni-border bg-oni-bg px-2 text-xs text-oni-power focus:outline-none focus:border-oni-power"
                                    >
                                      {compatiblePrey.map((pc) => (
                                        <option key={pc.id} value={pc.id}>
                                          {shortName(pc.name)}
                                        </option>
                                      ))}
                                    </select>
                                    <span className="font-mono tabular-nums text-oni-text-muted">
                                      需 <strong className="text-oni-power">{reqHeads.toFixed(2)}</strong> 只/c
                                    </span>
                                    <span
                                      className={`font-mono tabular-nums ${
                                        satisfied ? 'text-oni-bio' : 'text-oni-heat'
                                      }`}
                                    >
                                      · 已供 {suppliedHeads.toFixed(2)} 只/c
                                      {satisfied ? ' (已满足)' : ` (缺 ${deficitHeads.toFixed(2)})`}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {totalBreeders > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => upsertLivePreyRanch(chosenPreyId, reqHeads)}
                                        className="h-7 px-2.5 rounded-md bg-oni-power/15 border border-oni-power/50 text-oni-power hover:bg-oni-power/25 font-medium whitespace-nowrap transition-colors"
                                      >
                                        + 一键补足 {totalBreeders} 只
                                        {preySpec ? shortName(preySpec.name) : chosenPreyId}
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => toggleHiddenCompanion(companionKey)}
                                      aria-label="隐藏植物活体捕食配套"
                                      className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-text-muted hover:text-oni-text-strong transition-colors shrink-0"
                                    >
                                      <EyeOff className="w-3 h-3" />
                                      隐藏
                                    </button>
                                  </div>
                                </div>
                              );
                            })()}

                          {/* Reverse Plant -> Critter Feed Capacity Hint (Vertical list + hide/expand) */}
                          {feedableCritters.length > 0 && (() => {
                            const isHidden = Boolean(hiddenFeedableByPlantId[p.instanceId]);
                            const visibleFeedable = feedableCritters.slice(0, 6);
                            const toggleHidden = () =>
                              setHiddenFeedableByPlantId((prev) => ({
                                ...prev,
                                [p.instanceId]: !prev[p.instanceId],
                              }));

                            if (isHidden) {
                              return (
                                <div className="rounded-lg border border-oni-border/70 bg-oni-bg/50 px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                                  <span className="text-oni-text-muted">
                                    可稳定供养（已隐藏 · {visibleFeedable.length} 种动物）
                                  </span>
                                  <button
                                    type="button"
                                    onClick={toggleHidden}
                                    className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-oxygen hover:border-oni-oxygen/60 transition-colors shrink-0"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    展开
                                  </button>
                                </div>
                              );
                            }

                            return (
                              <div className="rounded-lg border border-oni-border/70 bg-oni-bg/50 px-2.5 py-2 space-y-1.5 text-xs">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-oni-text-subtle font-medium">
                                    可稳定供养（{visibleFeedable.length} 种动物）：
                                  </span>
                                  <button
                                    type="button"
                                    onClick={toggleHidden}
                                    aria-label="隐藏可稳定供养"
                                    className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-text-muted hover:text-oni-text-strong hover:border-oni-border-strong transition-colors shrink-0"
                                  >
                                    <EyeOff className="w-3 h-3" />
                                    隐藏
                                  </button>
                                </div>
                                <div className="divide-y divide-oni-border/60">
                                  {visibleFeedable.map((item) => {
                                    const wholeCount = Math.floor(item.supportedCount);
                                    const canFullOne = wholeCount >= 1;
                                    const assignCount = canFullOne ? wholeCount : 1;
                                    return (
                                      <div
                                        key={`${item.cand.critterId}-${item.cand.dietId}`}
                                        className="flex items-center justify-between gap-2 py-1.5 first:pt-0.5 last:pb-0"
                                      >
                                        <div className="min-w-0 flex items-center gap-1.5 flex-wrap text-oni-text-body">
                                          <strong className="text-oni-text-strong">
                                            {item.cand.critterName}
                                          </strong>
                                          {item.isLive && (
                                            <span className="text-xs text-oni-power">· 啃活体</span>
                                          )}
                                          <span
                                            className={`font-mono tabular-nums ${
                                              canFullOne ? 'text-oni-bio' : 'text-oni-text-muted'
                                            }`}
                                          >
                                            {item.supportedCount.toFixed(1)} 只
                                          </span>
                                          {!canFullOne && (
                                            <span className="text-[11px] text-oni-text-subtle">
                                              (不足 1 只)
                                            </span>
                                          )}
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            upsertMatchingCritter(
                                              item.cand,
                                              assignCount,
                                              rates.effectiveWild ? 'wild' : 'domestic',
                                            )
                                          }
                                          title={
                                            canFullOne
                                              ? `一键配置 ${wholeCount} 只${item.cand.critterName}`
                                              : `当前产量仅够 ${item.supportedCount.toFixed(1)} 只，仍可先配 1 只并按缺口补株数`
                                          }
                                          className={`h-7 px-2.5 rounded-md border text-xs whitespace-nowrap shrink-0 transition-colors ${
                                            canFullOne
                                              ? 'border-oni-border bg-oni-surface hover:border-oni-bio/60 text-oni-bio'
                                              : 'border-oni-border/80 bg-oni-surface/70 hover:border-oni-power/60 text-oni-text-muted hover:text-oni-power'
                                          }`}
                                        >
                                          {canFullOne ? `按此配 ${wholeCount} 只` : '仍配 1 只'}
                                        </button>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Unified Co-Cultivation Ratio & Net Supply/Yield Panel */}
            <div className="xl:col-span-5 space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg border border-oni-border bg-oni-surface p-3.5">
                  <div className="text-xs text-oni-text-muted">畜舍空间与产蛋</div>
                  <div className="mt-1 text-xl font-mono font-bold tabular-nums text-oni-oxygen">
                    {forwardSummary.totalStables}
                    <span className="text-xs font-normal text-oni-text-muted ml-1">间</span>
                  </div>
                  <div className="text-xs font-mono text-oni-text-subtle mt-0.5 tabular-nums">
                    共 {forwardSummary.totalCritterTiles} 格 · {forwardSummary.totalEggsPerCycle.toFixed(2)} 枚蛋/周期
                  </div>
                </div>
                <div className="rounded-lg border border-oni-border bg-oni-surface p-3.5">
                  <div className="text-xs text-oni-text-muted">种植总株数</div>
                  <div className="mt-1 text-xl font-mono font-bold tabular-nums text-oni-bio">
                    {forwardSummary.totalDomesticPlants + forwardSummary.totalWildPlants}
                    <span className="text-xs font-normal text-oni-text-muted ml-1">株</span>
                  </div>
                  {(forwardSummary.totalDomesticPlants > 0 ||
                    forwardSummary.totalWildPlants > 0) && (
                    <div className="text-xs font-mono text-oni-text-subtle mt-0.5">
                      培育 {forwardSummary.totalDomesticPlants} · 野生{' '}
                      {forwardSummary.totalWildPlants}
                      {forwardSummary.totalMutatedPlants > 0 && (
                        <span className="text-oni-rad">
                          {' '}· 变异 {forwardSummary.totalMutatedPlants}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <div className="rounded-lg border border-oni-border bg-oni-surface p-3.5">
                  <div className="text-xs text-oni-text-muted">基础烤肉串/煎蛋可养活</div>
                  <div className="mt-1 text-xl font-mono font-bold tabular-nums text-oni-power">
                    {forwardSummary.estimatedDuplicantsFed.toFixed(1)}
                    <span className="text-xs font-normal text-oni-text-muted ml-1">人</span>
                  </div>
                  <div className="text-xs text-oni-text-subtle mt-0.5">
                    下方可切换高阶料理配方
                  </div>
                </div>
              </div>

              {forwardSummary.hasExuberantGerms && (
                <div className="rounded-md border border-oni-heat/35 bg-oni-heat/10 px-3 py-2 text-xs text-oni-heat flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    当前含<strong>旺盛 (Exuberant)</strong> 变异作物：每次收获附带 10,000 食物中毒病菌及 4 kg 腐烂物，建议经烹饪加热杀菌或氯气库消毒。
                  </span>
                </div>
              )}

              {/* Downstream Food Processing Chain Simulator */}
              {(ranches.length > 0 || plants.length > 0) && (
                <FoodProcessingPanel
                  enabledDlcs={enabledDlcs}
                  availableMaterials={forwardSummary.totalProducedByMaterial}
                  onQuickAddPlant={(plantId, count, wild) =>
                    upsertMatchingPlant(plantId, count, wild)
                  }
                  contextLabel="当前混养群"
                />
              )}

              {/* Critter <-> Plant Co-Cultivation Loop Verification */}
              {(forwardSummary.sharedLoops.length > 0 ||
                forwardSummary.livePlants.length > 0 ||
                forwardSummary.livePredationLoops.length > 0 ||
                forwardSummary.missingPlantSupplies.length > 0) && (
                <div className="rounded-lg border border-oni-border bg-oni-surface p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h3 className="text-sm font-semibold text-oni-text-strong flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-oni-bio" />
                      <span>动植物混养供需闭环核对</span>
                    </h3>
                    <span className="text-xs text-oni-text-subtle">区分 吃产出 / 啃成熟度 / 活体捕食</span>
                  </div>

                  {forwardSummary.sharedLoops.length > 0 && (
                    <div className="divide-y divide-oni-border text-xs">
                      {forwardSummary.sharedLoops.map((loop) => {
                        const matName = MATERIAL_MAP[loop.materialId]?.name || loop.materialId;
                        const balanced = Math.abs(loop.net) < 1e-3;
                        const deficit = loop.net < -1e-3;
                        const deficitAbs = Math.abs(loop.net);
                        const loopBadge = loop.directionLabel.startsWith('植物供给')
                          ? { text: '吃产出 ·', cls: 'text-oni-bio' }
                          : loop.directionLabel.startsWith('小动物产出')
                            ? { text: '排泄供植 ·', cls: 'text-oni-mod' }
                            : { text: '闭环 ·', cls: 'text-oni-oxygen' };
                        const existingPlantSpec = loop.existingPlantEntry
                          ? WIKI_PLANT_MAP[loop.existingPlantEntry.plantId]
                          : undefined;
                        const perPlantRate =
                          loop.existingPlantEntry && existingPlantSpec
                            ? computePlantEffectiveRates(existingPlantSpec, {
                                count: 1,
                                wild: loop.existingPlantEntry.wild,
                                flowerPot: loop.existingPlantEntry.flowerPot,
                                critterBoost: loop.existingPlantEntry.critterBoost,
                                farmerTouch: loop.existingPlantEntry.farmerTouch,
                                mutation: loop.existingPlantEntry.mutation,
                                spacedOutEnabled: enabledDlcs.includes('spaced_out'),
                              }).outputs.find((o) => o.materialId === loop.materialId)
                                ?.amountPerCycle || 0
                            : loop.suggestedPlant?.amountPerCycle || 0;
                        const addNeeded =
                          deficit && perPlantRate > 0 ? Math.ceil(deficitAbs / perPlantRate) : 0;
                        const targetPlantId =
                          loop.existingPlantEntry?.plantId || loop.suggestedPlant?.plant.id;

                        return (
                          <div key={loop.materialId} className="py-2.5 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={`font-semibold ${loopBadge.cls}`}>{loopBadge.text}</span>
                                <span className="text-ui font-semibold text-oni-text-strong">{matName}</span>
                                <span className="text-xs text-oni-text-subtle">
                                  ({loop.directionLabel})
                                </span>
                              </div>
                              <span
                                className={`font-mono font-semibold tabular-nums ${
                                  balanced
                                    ? 'text-oni-bio'
                                    : deficit
                                      ? 'text-oni-heat'
                                      : 'text-oni-oxygen'
                                }`}
                              >
                                {balanced
                                  ? '精准配平'
                                  : deficit
                                    ? `缺口 -${formatRate(deficitAbs, loop.materialId, timeUnit)}`
                                    : `富余 +${formatRate(loop.net, loop.materialId, timeUnit)}`}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-oni-text-muted">
                              <span>
                                产 +{formatRate(loop.produced, loop.materialId, timeUnit)} · 耗 -
                                {formatRate(loop.consumed, loop.materialId, timeUnit)}
                              </span>
                              {deficit && targetPlantId && addNeeded > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    addDeltaMatchingPlant(
                                      targetPlantId,
                                      addNeeded,
                                      loop.existingPlantEntry?.wild ?? false,
                                    )
                                  }
                                  className="font-sans h-7 px-2.5 rounded-md bg-oni-bio/15 border border-oni-bio/50 text-oni-bio hover:bg-oni-bio/25 font-medium"
                                >
                                  + 一键补足 {addNeeded} 株
                                  {shortName(WIKI_PLANT_MAP[targetPlantId]?.name || '')}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {forwardSummary.livePlants.length > 0 && (
                    <div className="pt-2 border-t border-oni-border space-y-1.5 text-xs">
                      {forwardSummary.livePlants.map((lp, idx) => {
                        const satisfied = lp.installedCount >= lp.count;
                        const missing = Math.max(0, lp.count - lp.installedCount);
                        return (
                          <div key={`${lp.critterName}-${lp.plantName}-${idx}`} className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-oni-power">啃成熟度 ·</span>
                              <span className="text-oni-text-strong font-medium">
                                {lp.critterName} → 活体「{lp.plantName}」
                              </span>
                              <span className="text-xs text-oni-text-subtle">
                                ({lp.mode === 'domestic' ? '培育' : '野生'} · 直接啃食生长进度)
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`font-mono text-xs tabular-nums ${satisfied ? 'text-oni-bio' : 'text-oni-power'}`}>
                                已配 {lp.installedCount} / 需 {lp.count} 株
                                {lp.fertNote ? ` · ${lp.fertNote}` : ''}
                              </span>
                              {!satisfied && lp.plantId && missing > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    upsertMatchingPlant(
                                      lp.plantId!,
                                      lp.mode === 'wild' ? lp.wildCount : lp.domesticCount,
                                      lp.mode === 'wild',
                                    )
                                  }
                                  className="h-7 px-2 rounded-md bg-oni-bio/15 border border-oni-bio/50 text-xs text-oni-bio hover:bg-oni-bio/25 font-medium whitespace-nowrap"
                                >
                                  + 配齐{lp.mode === 'wild' ? '野生' : '培育'} ({lp.count}株)
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {forwardSummary.livePredationLoops.length > 0 && (
                    <div className="pt-2 border-t border-oni-border space-y-1.5 text-xs">
                      {forwardSummary.livePredationLoops.map((lp, idx) => (
                        <div
                          key={`${lp.predatorUid}-${lp.preyGroup}-${idx}`}
                          className="flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-oni-power">活体捕食 ·</span>
                            <span className="text-oni-text-strong font-medium">
                              {lp.predatorName} → {lp.preferredPreyName}
                            </span>
                            <span className="text-xs text-oni-text-subtle">
                              ({LIVE_PREY_GROUP_META[lp.preyGroup].shortLabel}
                              {lp.eggBufferCount > 0.05
                                ? ` · 孵蛋房常驻约 ${lp.eggBufferCount.toFixed(1)} 枚蛋`
                                : ''}
                              )
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`font-mono text-xs tabular-nums ${
                                lp.satisfied ? 'text-oni-bio' : 'text-oni-heat'
                              }`}
                            >
                              已供 {lp.suppliedHeadsPerCycle.toFixed(2)} / 需{' '}
                              {lp.requiredHeadsPerCycle.toFixed(2)} 只/c
                            </span>
                            {!lp.satisfied && lp.totalRecommendedBreeders > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  upsertLivePreyRanch(
                                    lp.preferredPreyCritterId,
                                    lp.requiredHeadsPerCycle,
                                  )
                                }
                                className="h-7 px-2 rounded-md bg-oni-power/15 border border-oni-power/50 text-xs text-oni-power hover:bg-oni-power/25 font-medium whitespace-nowrap"
                              >
                                + 补足 {lp.preferredPreyName} ({lp.totalRecommendedBreeders}只)
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {forwardSummary.missingPlantSupplies.length > 0 && (
                    <div className="pt-2 border-t border-oni-border space-y-2">
                      <div className="text-xs font-semibold text-oni-power">
                        待配套的植物饲料（尚未加入种植清单）
                      </div>
                      {forwardSummary.missingPlantSupplies.map((miss) => {
                        const missWildOnly = isWildOnlyPlant(miss.bestPlant.plant.id);
                        const missCanPot = canPlantUseFlowerPot(miss.bestPlant.plant);
                        return (
                          <div
                            key={miss.materialId}
                            className="rounded-md border border-oni-border bg-oni-bg p-2.5 space-y-1.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-oni-text-body">
                                需{' '}
                                <strong className="text-oni-text-strong">
                                  {MATERIAL_MAP[miss.materialId]?.name || miss.materialId}
                                </strong>{' '}
                                <span className="font-mono text-oni-warm">
                                  {formatRate(miss.requiredPerCycle, miss.materialId, timeUnit)}
                                </span>
                              </span>
                              <span className="text-oni-bio font-medium">
                                可种 {shortName(miss.bestPlant.plant.name)}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono text-oni-text-muted">
                                {missWildOnly
                                  ? `仅野生 ${miss.domesticCount} 株`
                                  : `培育 ${miss.domesticCount} 株 / 野生 ${miss.wildCount} 株`}
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {missWildOnly ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      upsertMatchingPlant(
                                        miss.bestPlant.plant.id,
                                        miss.domesticCount,
                                        true,
                                      )
                                    }
                                    className="h-7 px-2.5 rounded-md bg-oni-power/15 border border-oni-power/50 text-oni-power hover:bg-oni-power/25 font-medium whitespace-nowrap"
                                  >
                                    + 野生 ×{miss.domesticCount}
                                  </button>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        upsertMatchingPlant(
                                          miss.bestPlant.plant.id,
                                          miss.domesticCount,
                                          false,
                                          { flowerPot: false },
                                        )
                                      }
                                      className="h-7 px-2.5 rounded-md bg-oni-bio/15 border border-oni-bio/50 text-oni-bio hover:bg-oni-bio/25 font-medium whitespace-nowrap"
                                    >
                                      + 培育 ×{miss.domesticCount}
                                    </button>
                                    {missCanPot && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          upsertMatchingPlant(
                                            miss.bestPlant.plant.id,
                                            miss.domesticCount,
                                            false,
                                            { flowerPot: true },
                                          )
                                        }
                                        title="以花盆白嫖模式加入种植清单（免固体肥料且 100% 培育生长速度）"
                                        className="h-7 px-2.5 rounded-md bg-oni-teal/15 border border-oni-teal/50 text-oni-teal hover:bg-oni-teal/25 font-medium whitespace-nowrap"
                                      >
                                        + 花盆白嫖 ×{miss.domesticCount}
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        upsertMatchingPlant(
                                          miss.bestPlant.plant.id,
                                          miss.wildCount,
                                          true,
                                          { flowerPot: false },
                                        )
                                      }
                                      className="h-7 px-2.5 rounded-md bg-oni-oxygen/10 border border-oni-oxygen/45 text-oni-oxygen hover:bg-oni-oxygen/20 font-medium whitespace-nowrap"
                                    >
                                      + 野生 ×{miss.wildCount}
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Live Plant Grazing Requirements */}
              {forwardSummary.livePlants.length > 0 && (
                <div className="rounded-lg border border-oni-border bg-oni-surface p-4 space-y-2.5">
                  <h3 className="text-sm font-semibold text-oni-text-strong">活体植物啃食配比（畜舍内直啃）</h3>
                  <div className="divide-y divide-oni-border text-xs">
                    {forwardSummary.livePlants.map((p, i) => (
                      <div key={i} className="py-2 flex items-center justify-between gap-2">
                        <div>
                          <span className="text-oni-text-strong font-medium">{p.plantName}</span>
                          <span className="text-oni-text-subtle ml-1.5">
                            ({p.critterName} · {p.mode === 'domestic' ? '人工培育' : '野生零肥'})
                          </span>
                          {p.fertNote && (
                            <div className="text-xs text-oni-text-muted mt-0.5">{p.fertNote}</div>
                          )}
                        </div>
                        <span className="font-mono font-semibold text-oni-bio tabular-nums whitespace-nowrap">
                          {p.count} 株
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Unified External Net Feed & Total Yields */}
              <div className="rounded-lg border border-oni-border bg-oni-surface p-4 space-y-4">
                <div>
                  <h3 className="text-xs font-semibold text-oni-heat mb-2">
                    外部净消耗（已扣除动植物内部自给）
                  </h3>
                  {forwardSummary.netInputs.length === 0 ? (
                    <p className="text-xs text-oni-text-subtle">无外部饲料/肥料消耗（纯野生或完全闭环）。</p>
                  ) : (
                    <div className="space-y-1.5 text-xs font-mono tabular-nums">
                      {forwardSummary.netInputs.map(([matId, amt]) => (
                        <div key={matId} className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 min-w-0 font-sans text-oni-text-body">
                            <EntityIcon
                              category="material"
                              entityId={matId}
                              name={MATERIAL_MAP[matId]?.name || matId}
                              size={24}
                            />
                            <span className="truncate">{MATERIAL_MAP[matId]?.name || matId}</span>
                          </span>
                          <span className="text-oni-heat shrink-0">-{formatRate(amt, matId, timeUnit)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-oni-border">
                  <h3 className="text-xs font-semibold text-oni-bio mb-2">
                    外部净产出（肉类、作物与副产物）
                  </h3>
                  {forwardSummary.netOutputs.length === 0 ? (
                    <p className="text-xs text-oni-text-subtle">暂无净产出数据。</p>
                  ) : (
                    <div className="space-y-1.5 text-xs font-mono tabular-nums">
                      {forwardSummary.netOutputs.map(([matId, amt]) => (
                        <div key={matId} className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 min-w-0 font-sans text-oni-text-body">
                            <EntityIcon
                              category="material"
                              entityId={matId}
                              name={MATERIAL_MAP[matId]?.name || matId}
                              size={24}
                            />
                            <span className="truncate">{MATERIAL_MAP[matId]?.name || matId}</span>
                          </span>
                          <span className="text-oni-bio shrink-0">+{formatRate(amt, matId, timeUnit)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* REVERSE RANCHING SOLVER */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 rounded-lg border border-oni-border bg-oni-surface p-5 space-y-5">
            <h2 className="text-sm font-semibold text-oni-text-strong">设定食物供养目标</h2>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label className="text-oni-text-muted">目标普通复制人数量</label>
                <span className="font-mono font-bold text-oni-oxygen tabular-nums">
                  {targetDupes} 名 ({(targetDupes * 1000).toLocaleString('en-US')} kcal/周期)
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={60}
                value={targetDupes}
                onChange={(e) => setTargetDupes(Number(e.target.value))}
                className="w-full accent-[#00D2FF]"
              />
              <div className="flex items-center gap-2">
                <NumericInput
                  min={1}
                  max={200}
                  defaultValue={12}
                  value={targetDupes}
                  onChange={setTargetDupes}
                  ariaLabel="目标普通复制人数量"
                  className="w-24 h-8 rounded-md border border-oni-border bg-oni-bg px-2.5 font-mono text-ui text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-oxygen"
                />
                <span className="text-xs text-oni-text-subtle">
                  （仿生人消耗能量块，无需计入此项）
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs text-oni-text-muted">
                选择主食料理配方 ({availableRecipes.length} 种)
              </label>
              <EntityPicker
                title="选择主食料理配方"
                searchPlaceholder="搜索料理名、英文名、食材或设备（如：浆果糕、烤肉串、炸薯条）..."
                value={effectiveRecipeId}
                options={availableRecipes.map((rec) => {
                  const qStr = rec.quality >= 0 ? `+${rec.quality}` : `${rec.quality}`;
                  const pMat = MATERIAL_MAP[rec.primaryMaterialId];
                  return {
                    value: rec.id,
                    label: `${rec.name} (${qStr})`,
                    subtitle: `${rec.kcalPerUnit} kcal · ${rec.cookedIn} · ${rec.ingredientsSummary}`,
                    badge: `${rec.kcalPerUnit} kcal`,
                    group: rec.recommendedCritterId
                      ? '肉蛋与海鲜料理'
                      : rec.recommendedPlantId
                        ? '植物与素食料理'
                        : '应急料理',
                    iconCategory: 'material' as const,
                    iconEntityId: rec.iconKey ? rec.id : rec.primaryMaterialId,
                    iconKey: rec.iconKey || pMat?.iconKey,
                    keywords: `${rec.enName || ''} ${rec.cookedIn} ${rec.ingredientsSummary} ${pMat?.name || ''}`,
                  };
                })}
                onChange={setSelectedRecipeId}
                className="w-full"
              />
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {['barbeque', 'berry_sludge', 'pepper_bread', 'mushroom_wrap', 'frost_burger', 'squash_fries', 'smoked_dino_meat']
                  .map((id) => availableRecipes.find((r) => r.id === id))
                  .filter((r): r is NonNullable<typeof r> => Boolean(r))
                  .map((rec) => (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => setSelectedRecipeId(rec.id)}
                      className={`h-7 px-2.5 rounded-md text-xs border transition-colors ${
                        rec.id === effectiveRecipeId
                          ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                          : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                      }`}
                    >
                      {rec.name.split('(')[0].trim()}
                    </button>
                  ))}
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-oni-oxygen cursor-pointer">
              <input
                type="checkbox"
                checked={reverseAquaticGroomed}
                onChange={(e) => setReverseAquaticGroomed(e.target.checked)}
                className="accent-[#00D2FF]"
              />
              <span>水生生物启用 U60 水生梳理站（满额产卵效率）</span>
            </label>
          </div>

          {/* Reverse Output */}
          <RanchingReverseResultPanel
            reversePlan={reversePlan}
            timeUnit={timeUnit}
            onApplyPlanToDraft={(plan) => {
              const ts = Date.now();
              if (plan.requiredCritters.length > 0) {
                const nextRanches = [...ranches];
                plan.requiredCritters.forEach((c, idx) => {
                  const spec = CRITTER_MAP[c.critterId];
                  if (!spec) return;
                  const existIdx = nextRanches.findIndex(
                    (r) => r.critterId === c.critterId && r.dietId === c.dietId,
                  );
                  if (existIdx >= 0) {
                    nextRanches[existIdx] = {
                      ...nextRanches[existIdx],
                      count: Math.max(nextRanches[existIdx].count, c.count),
                      eggMode: c.eggMode,
                    };
                  } else {
                    nextRanches.unshift({
                      instanceId: `rn-rev-${ts}-${idx}`,
                      critterId: spec.id,
                      dietId: c.dietId || spec.diets[0]?.id || '',
                      count: c.count,
                      tameHappy: true,
                      aquaticGroomed: spec.isAquatic && reverseAquaticGroomed,
                      plantMode: 'domestic',
                      eggMode: c.eggMode,
                    });
                  }
                });
                onChangeRanches(nextRanches);
              }
              if (plan.requiredPlants.length > 0) {
                const nextPlants = [...plants];
                plan.requiredPlants.forEach((p, idx) => {
                  const wild = p.isWildOnly;
                  const count = wild ? p.wildCount : p.domesticCount;
                  const existIdx = nextPlants.findIndex(
                    (pl) => pl.plantId === p.plantId && pl.wild === wild,
                  );
                  if (existIdx >= 0) {
                    nextPlants[existIdx] = {
                      ...nextPlants[existIdx],
                      count: Math.max(nextPlants[existIdx].count, count),
                    };
                  } else {
                    nextPlants.unshift({
                      instanceId: `pl-rev-${ts}-${idx}`,
                      plantId: p.plantId,
                      count,
                      wild,
                    });
                  }
                });
                onChangePlants(nextPlants);
              }
              setMode('forward');
              setActionToast({
                text: `已按 ${plan.targetDupes} 人「${plan.recipeName}」一键配齐 ${plan.requiredCritters.length} 种动物 + ${plan.requiredPlants.length} 种植物到种养草稿区`,
              });
            }}
          />
        </div>
      )}
    </div>
  );
};
