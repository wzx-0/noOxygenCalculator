import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  Droplets,
  Leaf,
  Plus,
  Search,
  Sparkles,
  Sprout,
  Trash2,
  Utensils,
} from 'lucide-react';
import { CRITTERS, CRITTER_MAP, FOOD_RECIPES } from '../data/critters';
import { DLC_LIST } from '../data/dlcs';
import { ALL_MATERIAL_MAP as MATERIAL_MAP } from '../data/activeCatalog';
import { EcoConverterSpec, WIKI_PLANTS, WIKI_PLANT_MAP } from '../data/wikiGraph';
import { DlcId, PlantEntry, RanchEntry, TimeUnit } from '../types/oni';
import {
  applyCritterByproductProcessing,
  computeCritterEggAndSpaceMetrics,
  computeCritterMetabolismMult,
  computeReverseRanchPlan,
  formatRate,
} from '../utils/calculations';
import {
  getCritterEnvSpec,
  getPlantEnvSpec,
  getPlantOutputMultiplier,
  isWildOnlyPlant,
} from '../data/envSpecs';
import { getCritterDisplay, getPlantDisplay } from '../utils/entityDisplay';
import { EntityLabel } from './EntityLabel';
import { EnvSpecLine } from './EnvSpecLine';
import { FoodProcessingPanel } from './FoodProcessingPanel';

interface RanchingModuleProps {
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
  ranches: RanchEntry[];
  onChangeRanches: (next: RanchEntry[]) => void;
  plants: PlantEntry[];
  onChangePlants: (next: PlantEntry[]) => void;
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
    label: '管嘴海豹 ×2 + 糖心树 ×1 (花蜜 1:2 闭环)',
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
}) => {
  const [mode, setMode] = useState<'forward' | 'reverse'>('forward');
  const [selectedCritterId, setSelectedCritterId] = useState<string>('stone_hatch');
  const [critterSearch, setCritterSearch] = useState<string>('');
  const [selectedPlantId, setSelectedPlantId] = useState<string>('plant_clampum');
  const [plantSearch, setPlantSearch] = useState<string>('');
  const [selectedSupplierByCritter, setSelectedSupplierByCritter] = useState<
    Record<string, string>
  >({});

  // Reverse planner state
  const [targetDupes, setTargetDupes] = useState<number>(12);
  const [selectedRecipeId, setSelectedRecipeId] = useState<string>('barbeque');
  const [reverseAquaticGroomed, setReverseAquaticGroomed] = useState<boolean>(true);

  const dlcNameMap = useMemo(
    () => Object.fromEntries(DLC_LIST.map((d) => [d.id, d.shortName])),
    [],
  );

  const availableCritters = useMemo(
    () => CRITTERS.filter((c) => enabledDlcs.includes(c.dlc)),
    [enabledDlcs],
  );

  const filteredCritters = useMemo(() => {
    const q = critterSearch.trim().toLowerCase();
    if (!q) return availableCritters;
    return availableCritters.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.enName.toLowerCase().includes(q) ||
        (dlcNameMap[c.dlc] || '').toLowerCase().includes(q),
    );
  }, [availableCritters, critterSearch, dlcNameMap]);

  const availablePlants = useMemo(
    () => WIKI_PLANTS.filter((p) => enabledDlcs.includes(p.dlc)),
    [enabledDlcs],
  );

  const filteredPlants = useMemo(() => {
    const q = plantSearch.trim().toLowerCase();
    if (!q) return availablePlants;
    return availablePlants.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.enName.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.outputs.some((o) =>
          (MATERIAL_MAP[o.materialId]?.name || o.materialId).toLowerCase().includes(q),
        ),
    );
  }, [availablePlants, plantSearch]);

  const availableRecipes = useMemo(
    () => FOOD_RECIPES.filter((r) => enabledDlcs.includes(r.dlc)),
    [enabledDlcs],
  );

  const effectiveCritterId = filteredCritters.some((c) => c.id === selectedCritterId)
    ? selectedCritterId
    : filteredCritters[0]?.id || availableCritters[0]?.id || 'stone_hatch';

  const effectivePlantId = filteredPlants.some((p) => p.id === selectedPlantId)
    ? selectedPlantId
    : filteredPlants[0]?.id || availablePlants[0]?.id || 'plant_mealwood';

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

  // Index enabled critters by the feed materialId they eat (for reverse Plant -> Critter capacity hint!)
  const crittersByFeedMaterial = useMemo(() => {
    const map = new Map<string, CritterFeedCandidate[]>();
    for (const c of availableCritters) {
      for (const d of c.diets) {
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

  const handleAddRanch = () => {
    const critter = CRITTER_MAP[effectiveCritterId];
    if (!critter) return;
    const maxPerStable = Math.floor(96 / critter.tilesPerCritter);
    const newEntry: RanchEntry = {
      instanceId: `r-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      critterId: critter.id,
      dietId: critter.diets[0].id,
      count: maxPerStable,
      tameHappy: true,
      aquaticGroomed: critter.isAquatic,
      plantMode: 'domestic',
    };
    onChangeRanches([newEntry, ...ranches]);
  };

  const handleAddPlant = () => {
    const spec = WIKI_PLANT_MAP[effectivePlantId];
    if (!spec) return;
    const newEntry: PlantEntry = {
      instanceId: `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      plantId: spec.id,
      count: 4,
      wild: isWildOnlyPlant(spec.id),
    };
    onChangePlants([newEntry, ...plants]);
  };

  const upsertMatchingPlant = (plantId: string, count: number, wild: boolean) => {
    const targetCount = Math.max(1, Math.ceil(count));
    const existing = plants.find((p) => p.plantId === plantId && p.wild === wild);
    if (existing) {
      onChangePlants(
        plants.map((p) =>
          p.instanceId === existing.instanceId ? { ...p, count: targetCount } : p,
        ),
      );
      return;
    }
    const samePlantOtherMode = plants.find((p) => p.plantId === plantId);
    if (samePlantOtherMode) {
      onChangePlants(
        plants.map((p) =>
          p.instanceId === samePlantOtherMode.instanceId
            ? { ...p, wild, count: targetCount }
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
        wild,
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

  const upsertMatchingCritter = (cand: CritterFeedCandidate, count: number) => {
    const targetCount = Math.max(1, Math.floor(count));
    const existing = ranches.find(
      (r) => r.critterId === cand.critterId && r.dietId === cand.dietId,
    );
    if (existing) {
      onChangeRanches(
        ranches.map((r) =>
          r.instanceId === existing.instanceId ? { ...r, count: targetCount } : r,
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
        plantMode: 'domestic',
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
      plantName: string;
      count: number;
      mode: 'domestic' | 'wild';
      fertNote?: string;
    }> = [];

    let totalStables = 0;
    let totalCritterTiles = 0;
    let totalEggsPerCycle = 0;
    let totalKcalRawMeat = 0;
    let totalDomesticPlants = 0;
    let totalWildPlants = 0;

    // 1. Critters
    for (const r of ranches) {
      const c = CRITTER_MAP[r.critterId];
      if (!c || !enabledDlcs.includes(c.dlc) || r.count <= 0) continue;
      const diet = c.diets.find((d) => d.id === r.dietId) || c.diets[0];
      const mult = computeCritterMetabolismMult(c.isAquatic, r.tameHappy, r.aquaticGroomed);
      const metrics = computeCritterEggAndSpaceMetrics(
        c,
        r.count,
        r.tameHappy,
        r.aquaticGroomed,
        r.eggMode,
      );
      totalStables += metrics.roomsNeeded96;
      totalCritterTiles += metrics.totalTilesNeeded;
      totalEggsPerCycle += metrics.totalEggsPerCycle;

      if (diet.input) {
        critterInputs[diet.input.materialId] =
          (critterInputs[diet.input.materialId] || 0) + diet.input.amountPerCycle * r.count * mult;
      }

      if (diet.livePlant) {
        const plantCount = Math.ceil(
          (r.plantMode === 'domestic'
            ? diet.livePlant.domesticPerCritter
            : diet.livePlant.wildPerCritter) *
            r.count *
            mult,
        );
        let fertNote: string | undefined;
        if (r.plantMode === 'domestic' && diet.livePlant.plantFertilizer) {
          const fertTotal = diet.livePlant.plantFertilizer.amountPerCycle * plantCount;
          critterInputs[diet.livePlant.plantFertilizer.materialId] =
            (critterInputs[diet.livePlant.plantFertilizer.materialId] || 0) + fertTotal;
          const fm = MATERIAL_MAP[diet.livePlant.plantFertilizer.materialId];
          fertNote = `需施肥 ${fm?.name || diet.livePlant.plantFertilizer.materialId} ${formatRate(
            fertTotal,
            diet.livePlant.plantFertilizer.materialId,
            timeUnit,
          )}`;
        }
        livePlants.push({
          critterName: shortName(c.name),
          plantName: diet.livePlant.plantName,
          count: plantCount,
          mode: r.plantMode,
          fertNote,
        });
      }

      if (metrics.meatKgPerCycle > 0) {
        critterOutputs[metrics.meatMaterialId] =
          (critterOutputs[metrics.meatMaterialId] || 0) + metrics.meatKgPerCycle;
        const kcalPerKg =
          metrics.meatMaterialId === 'pacu_fillet'
            ? 1600
            : metrics.meatMaterialId === 'tough_meat'
              ? 2400
              : 2000;
        totalKcalRawMeat += metrics.meatKgPerCycle * kcalPerKg;
      }
      if (metrics.rawEggKgPerCycle > 0) {
        critterOutputs['raw_egg'] =
          (critterOutputs['raw_egg'] || 0) + metrics.rawEggKgPerCycle;
        // 1 kg Raw Egg -> 2,800 kcal Omelette
        totalKcalRawMeat += metrics.rawEggKgPerCycle * 2800;
      }

      const rawByproducts: Array<{ materialId: string; amountPerCycle: number; sourceTag: string }> = [];
      for (const out of diet.outputs) {
        rawByproducts.push({
          materialId: out.materialId,
          amountPerCycle: out.amountPerCycle * r.count * mult,
          sourceTag: c.name,
        });
      }
      if (c.shearingOutputs) {
        for (const sh of c.shearingOutputs) {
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

    // 2. Planted Crops
    for (const p of plants) {
      const spec = WIKI_PLANT_MAP[p.plantId];
      if (!spec || !enabledDlcs.includes(spec.dlc) || p.count <= 0) continue;
      if (p.wild) totalWildPlants += p.count;
      else totalDomesticPlants += p.count;

      const mult = p.wild ? 0.25 : 1.0;
      if (!p.wild) {
        for (const inp of spec.inputs) {
          plantInputs[inp.materialId] =
            (plantInputs[inp.materialId] || 0) + inp.amountPerCycle * p.count;
        }
      }
      for (const out of spec.outputs) {
        plantOutputs[out.materialId] =
          (plantOutputs[out.materialId] || 0) + out.amountPerCycle * p.count * mult;
      }
    }

    // 3. Combine & Net Internal Loops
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
      plantOutputs,
      critterInputs,
      totalProducedByMaterial,
      sharedLoops,
      missingPlantSupplies,
      netInputs,
      netOutputs,
      livePlants,
      totalStables,
      totalCritterTiles,
      totalEggsPerCycle,
      totalDomesticPlants,
      totalWildPlants,
      estimatedDuplicantsFed: totalKcalRawMeat / 1000,
    };
  }, [ranches, plants, enabledDlcs, timeUnit, plantsByOutputMaterial]);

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
            养殖消耗与动植物混养配比
          </h1>
          <p className="text-xs text-oni-text-muted mt-1">
            支持 61 种全 DLC 小动物与 40 种植物混养配比：自动核算如「巨砗磲产珍珠 ↔ 海马兽吃珍珠」「星藤壶 ↔ 喙鱼 ↔ 烟道珊瑚」等精确株数与只数闭环。
          </p>
        </div>

        <div className="inline-flex items-center rounded border border-oni-border bg-oni-surface p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setMode('forward')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xs text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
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
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xs text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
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

      {mode === 'forward' ? (
        <div className="space-y-4">
          {/* Quick Co-Cultivation Examples Strip */}
          {visibleQuickPresets.length > 0 && (
            <div className="rounded-md border border-oni-border bg-oni-surface-alt px-3.5 py-2.5 flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 text-oni-text-muted font-medium shrink-0">
                <Sparkles className="w-3.5 h-3.5 text-oni-oxygen" />
                经典混养一键套用：
              </span>
              {visibleQuickPresets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleLoadMixQuickPreset(preset)}
                  className="px-2.5 py-1 rounded border border-oni-border bg-oni-bg hover:border-oni-bio/60 hover:text-oni-bio text-[11px] text-oni-text-body transition-colors whitespace-nowrap"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Left: Critter Roster + Plant Cultivation Roster */}
            <div className="xl:col-span-7 space-y-5">
              {/* 1. Critter Roster */}
              <div className="rounded-md border border-oni-border bg-oni-surface p-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-oni-text-strong">
                    小动物养殖清单 ({ranches.length})
                  </h2>
                  <div className="relative w-44">
                    <Search className="w-3.5 h-3.5 text-oni-text-subtle absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={critterSearch}
                      onChange={(e) => setCritterSearch(e.target.value)}
                      placeholder="筛选小动物（如 海马）"
                      className="w-full rounded border border-oni-border bg-oni-bg pl-7 pr-2.5 py-1 text-[11px] text-oni-text-strong placeholder-oni-text-subtle focus:outline-none focus:border-oni-bio"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={effectiveCritterId}
                    onChange={(e) => setSelectedCritterId(e.target.value)}
                    aria-label="选择小动物"
                    className="flex-1 min-w-[200px] rounded border border-oni-border bg-oni-bg px-3 py-2 text-xs text-oni-text-strong focus:outline-none focus:border-oni-bio"
                  >
                    {filteredCritters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {getCritterDisplay(c).optionLabel}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddRanch}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-oni-bio hover:bg-oni-bio-hover text-xs font-semibold text-oni-on-accent transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    添加畜舍群
                  </button>
                </div>

                {ranches.length === 0 ? (
                  <div className="py-8 text-center text-xs text-oni-text-subtle border border-dashed border-oni-border rounded">
                    尚未添加小动物。从上方列表选择海马兽、喙鱼、树鼠鱼或哈奇开始配比。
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
                      );

                      // Automatic Plant Supplier Lookup for this critter's feed material!
                      const feedMatId = diet.input?.materialId;
                      const feedRequired = diet.input
                        ? diet.input.amountPerCycle * r.count * mult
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
                                <EntityLabel display={getCritterDisplay(critter)} size="md" />
                              </div>
                              <div className="text-[11px] text-oni-text-subtle font-mono tabular-nums mt-1">
                                需空间 <strong className="text-oni-text">{metrics.tilesPerCritter}</strong> 格/只 (共{' '}
                                <strong className="text-oni-oxygen">{metrics.totalTilesNeeded}</strong> 格 ·{' '}
                                <strong className="text-oni-oxygen">{metrics.roomsNeeded96}</strong> 间96格畜舍，上限{' '}
                                {metrics.maxPer96Room} 只/间)
                              </div>
                              <div className="text-[11px] text-oni-text-muted font-mono tabular-nums mt-0.5">
                                {metrics.eggIntervalCycles !== null ? (
                                  <>
                                    产蛋周期：每 <strong className="text-oni-power">{metrics.eggIntervalCycles.toFixed(1)}</strong> 周期/枚
                                    <span className="text-oni-text-subtle">
                                      {' '}(满幸福 {Number((1 / critter.eggsPerCycleHappy).toFixed(1))} / 野生{' '}
                                      {Number((1 / critter.eggsPerCycleWild).toFixed(1))})
                                    </span>{' '}
                                    · 本群共{' '}
                                    <strong className="text-oni-power">{metrics.totalEggsPerCycle.toFixed(2)}</strong> 枚/周期 (单蛋 {metrics.eggMassKg} kg)
                                  </>
                                ) : (
                                  <span>产蛋周期：该生物不产蛋（无蛋肉产出）</span>
                                )}
                              </div>
                              <EnvSpecLine
                                spec={getCritterEnvSpec(critter.id)}
                                className="mt-1"
                              />
                              {critter.u60Note && (
                                <p className="text-[11px] text-oni-bio mt-1 leading-relaxed">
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
                              <input
                                type="number"
                                min={1}
                                max={200}
                                value={r.count}
                                onChange={(e) =>
                                  updateRanch(r.instanceId, {
                                    count: Math.max(1, Number(e.target.value) || 1),
                                  })
                                }
                                className="w-full rounded border border-oni-border bg-oni-bg px-2.5 py-1.5 font-mono text-xs text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-bio"
                              />
                            </div>

                            <div className="sm:col-span-9">
                              <select
                                value={diet.id}
                                onChange={(e) =>
                                  updateRanch(r.instanceId, { dietId: e.target.value })
                                }
                                className="w-full rounded border border-oni-border bg-oni-bg px-2.5 py-1.5 text-xs text-oni-text-strong focus:outline-none focus:border-oni-bio"
                              >
                                {critter.diets.map((d) => (
                                  <option key={d.id} value={d.id}>
                                    {d.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          {/* State Toggles */}
                          <div className="flex flex-wrap items-center gap-4 text-xs text-oni-text-body">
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

                            {metrics.canLayEggs && (
                              <div className="inline-flex items-center rounded border border-oni-border bg-oni-bg p-0.5 text-[11px]">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateRanch(r.instanceId, { eggMode: 'hatch_meat' })
                                  }
                                  className={`px-2 py-0.5 rounded-xs transition-colors whitespace-nowrap shrink-0 ${
                                    metrics.eggMode === 'hatch_meat'
                                      ? 'bg-oni-power/20 text-oni-power font-semibold'
                                      : 'text-oni-text-muted hover:text-oni-text-strong'
                                  }`}
                                >
                                  孵化产肉
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateRanch(r.instanceId, { eggMode: 'crack_egg' })
                                  }
                                  className={`px-2 py-0.5 rounded-xs transition-colors whitespace-nowrap shrink-0 ${
                                    metrics.eggMode === 'crack_egg'
                                      ? 'bg-oni-bio/20 text-oni-bio font-semibold'
                                      : 'text-oni-text-muted hover:text-oni-text-strong'
                                  }`}
                                >
                                  直接打蛋
                                </button>
                              </div>
                            )}

                            {metrics.eggShellKgPerCycle > 0 && (
                              <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] text-oni-text-body">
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
                              <div className="inline-flex items-center gap-1 ml-auto">
                                <Leaf className="w-3.5 h-3.5 text-oni-bio" />
                                <button
                                  type="button"
                                  onClick={() => updateRanch(r.instanceId, { plantMode: 'domestic' })}
                                  className={`px-2 py-0.5 rounded-xs text-[11px] ${
                                    r.plantMode === 'domestic'
                                      ? 'bg-oni-bio/20 text-oni-bio'
                                      : 'text-oni-text-muted hover:text-oni-text-strong'
                                  }`}
                                >
                                  培育株 (
                                  {Math.ceil(diet.livePlant.domesticPerCritter * r.count * mult)})
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updateRanch(r.instanceId, { plantMode: 'wild' })}
                                  className={`px-2 py-0.5 rounded-xs text-[11px] ${
                                    r.plantMode === 'wild'
                                      ? 'bg-oni-bio/20 text-oni-bio'
                                      : 'text-oni-text-muted hover:text-oni-text-strong'
                                  }`}
                                >
                                  野生株 (
                                  {Math.ceil(diet.livePlant.wildPerCritter * r.count * mult)})
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Critter-Specific Downstream Byproduct Processing Controls (Ovolene->Caviar, Brackene->Wax/Plastic, Coquina->Pearl/Lime, Shells, Mud, Slime, etc.) */}
                          {(() => {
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
                            if (critter.shearingOutputs) {
                              for (const s of critter.shearingOutputs) {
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
                              <div className="border-l-2 border-oni-oxygen/50 pl-3 py-1 space-y-1.5 text-[11px]">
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
                                          className={`px-2 py-0.5 rounded border transition-colors whitespace-nowrap shrink-0 ${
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
                                              className={`px-2 py-0.5 rounded border transition-colors whitespace-nowrap shrink-0 ${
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

                          {/* Automatic Plant-Supply Pairing Recommendation (e.g. 海马兽吃珍珠 -> 巨砗磲配比!) */}
                          {activeSupplier && feedMatId && feedRequired > 0 && (
                            <div className="rounded border border-oni-border bg-oni-surface-alt p-2.5 space-y-2 text-[11px]">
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
                                      className="rounded border border-oni-border bg-oni-bg-deep px-1.5 py-0.5 text-[11px] text-oni-bio focus:outline-none"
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
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-oni-border">
                                <div className="font-mono tabular-nums text-oni-text-muted">
                                  精确需：培育{' '}
                                  <strong className="text-oni-bio">
                                    {exactDomestic.toFixed(2)}
                                  </strong>{' '}
                                  株（建 {Math.ceil(exactDomestic)} 株） / 野生{' '}
                                  <strong className="text-oni-oxygen">
                                    {exactWild.toFixed(2)}
                                  </strong>{' '}
                                  株（建 {Math.ceil(exactWild)} 株）
                                  {currentPlantedSupply > 0 && (
                                    <span className="ml-2 text-oni-text-body">
                                      · 已种产出{' '}
                                      {formatRate(currentPlantedSupply, feedMatId, timeUnit)}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      upsertMatchingPlant(
                                        activeSupplier.plant.id,
                                        Math.ceil(exactDomestic),
                                        false,
                                      )
                                    }
                                    className="px-2 py-0.5 rounded bg-oni-bio/15 border border-oni-bio/50 text-oni-bio hover:bg-oni-bio/25 font-medium whitespace-nowrap transition-colors"
                                  >
                                    + 一键配齐培育 ({Math.ceil(exactDomestic)}株)
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      upsertMatchingPlant(
                                        activeSupplier.plant.id,
                                        Math.ceil(exactWild),
                                        true,
                                      )
                                    }
                                    className="px-2 py-0.5 rounded bg-oni-oxygen/10 border border-oni-oxygen/45 text-oni-oxygen hover:bg-oni-oxygen/20 font-medium whitespace-nowrap transition-colors"
                                  >
                                    + 野生零肥 ({Math.ceil(exactWild)}株)
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Quick Metrics Line (reflects active egg mode & byproduct processing) */}
                          {(() => {
                            const rawByproducts: Array<{
                              materialId: string;
                              amountPerCycle: number;
                              sourceTag: string;
                            }> = [];
                            for (const o of diet.outputs) {
                              rawByproducts.push({
                                materialId: o.materialId,
                                amountPerCycle: o.amountPerCycle * r.count * mult,
                                sourceTag: '排泄',
                              });
                            }
                            if (critter.shearingOutputs) {
                              for (const s of critter.shearingOutputs) {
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
                                sourceTag: metrics.eggMode === 'crack_egg' ? '敲蛋' : '孵化',
                              });
                            }
                            const procRes = applyCritterByproductProcessing(
                              rawByproducts,
                              r.processingOptions,
                            );
                            return (
                              <div className="text-[11px] font-mono tabular-nums text-oni-text-muted flex flex-wrap gap-x-4 gap-y-1">
                                {metrics.canLayEggs && metrics.eggMode === 'hatch_meat' && (
                                  <>
                                    {metrics.meatKgPerCycle > 0 && (
                                      <span className="text-oni-power">
                                        +孵化产{MATERIAL_MAP[metrics.meatMaterialId]?.name || '生肉'}:{' '}
                                        {formatRate(metrics.meatKgPerCycle, metrics.meatMaterialId, timeUnit)}
                                      </span>
                                    )}
                                    {metrics.crackRawEggKgPerCycle > 0 && (
                                      <span className="text-oni-text-subtle">
                                        (若打蛋: +{metrics.crackRawEggKgPerCycle.toFixed(2)} kg生蛋)
                                      </span>
                                    )}
                                  </>
                                )}
                                {metrics.canLayEggs && metrics.eggMode === 'crack_egg' && (
                                  <>
                                    <span className="text-oni-bio">
                                      +敲蛋生蛋: {formatRate(metrics.rawEggKgPerCycle, 'raw_egg', timeUnit)}
                                    </span>
                                    {metrics.hatchMeatKgPerCycle > 0 && (
                                      <span className="text-oni-text-subtle">
                                        (若孵化: +{metrics.hatchMeatKgPerCycle.toFixed(2)} kg肉)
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
                          {(diet.livePlant?.note || diet.environmentNote) && (
                            <div className="text-[11px] text-oni-text-subtle">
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
              <div className="rounded-md border border-oni-border bg-oni-surface p-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sprout className="w-4 h-4 text-oni-bio" />
                    <h2 className="text-sm font-semibold text-oni-text-strong">
                      种植植物清单 ({plants.length})
                    </h2>
                  </div>
                  <div className="relative w-48">
                    <Search className="w-3.5 h-3.5 text-oni-text-subtle absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={plantSearch}
                      onChange={(e) => setPlantSearch(e.target.value)}
                      placeholder="筛选植物或产物（如 巨砗磲/珍珠）"
                      className="w-full rounded border border-oni-border bg-oni-bg pl-7 pr-2.5 py-1 text-[11px] text-oni-text-strong placeholder-oni-text-subtle focus:outline-none focus:border-oni-bio"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={effectivePlantId}
                    onChange={(e) => setSelectedPlantId(e.target.value)}
                    aria-label="选择种植植物"
                    className="flex-1 min-w-[200px] rounded border border-oni-border bg-oni-bg px-3 py-2 text-xs text-oni-text-strong focus:outline-none focus:border-oni-bio"
                  >
                    {filteredPlants.map((p) => (
                      <option key={p.id} value={p.id}>
                        {getPlantDisplay(p).optionLabel}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddPlant}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-oni-oxygen hover:bg-oni-oxygen-hover text-xs font-semibold text-oni-on-accent transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    添加种植植物
                  </button>
                </div>

                {plants.length === 0 ? (
                  <div className="py-8 text-center text-xs text-oni-text-subtle border border-dashed border-oni-border rounded">
                    尚未添加种植植物。可从上方手动选择（如巨砗磲、星藤壶、高塔海带、管叶藻、糖心树），或直接在上方小动物卡片中点击「一键配齐」自动加入！
                  </div>
                ) : (
                  <div className="divide-y divide-oni-border">
                    {plants.map((p) => {
                      const spec = WIKI_PLANT_MAP[p.plantId];
                      if (!spec) return null;
                      const dlcOn = enabledDlcs.includes(spec.dlc);
                      const wildOnly = isWildOnlyPlant(p.plantId);
                      const effectiveWild = wildOnly || p.wild;
                      const mult = getPlantOutputMultiplier(p.plantId, p.wild);
                      const plantEnv = getPlantEnvSpec(p.plantId);

                      // Reverse capacity hints: which critters can be fed by this plant's primary output?
                      const feedableCritters: Array<{
                        cand: CritterFeedCandidate;
                        matName: string;
                        supportedCount: number;
                      }> = [];
                      for (const out of spec.outputs) {
                        const totalOut = out.amountPerCycle * p.count * mult;
                        const consumers = crittersByFeedMaterial.get(out.materialId) || [];
                        for (const cand of consumers.slice(0, 2)) {
                          feedableCritters.push({
                            cand,
                            matName: MATERIAL_MAP[out.materialId]?.name || out.materialId,
                            supportedCount: totalOut / cand.amountPerCycle,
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
                                <EntityLabel display={getPlantDisplay(spec)} size="md" />
                              </div>
                              <EnvSpecLine spec={plantEnv} className="mt-1" />
                              <p className="text-[11px] text-oni-text-muted mt-1 leading-relaxed">
                                {spec.note}
                              </p>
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

                          {/* Count & Domestic/Wild Controls */}
                          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                            <div className="flex items-center gap-1.5">
                              <span className="text-oni-text-muted">株数</span>
                              <input
                                type="number"
                                min={1}
                                max={500}
                                value={p.count}
                                onChange={(e) =>
                                  updatePlant(p.instanceId, {
                                    count: Math.max(1, Number(e.target.value) || 1),
                                  })
                                }
                                className="w-20 rounded border border-oni-border bg-oni-bg px-2.5 py-1.5 font-mono text-xs text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-bio"
                              />
                              <span className="text-oni-text-subtle">株</span>
                            </div>

                            {wildOnly ? (
                              <span className="text-[11px] font-medium text-oni-power">
                                仅野生采集 · 不可人工施肥 (自然砖原生口径)
                              </span>
                            ) : (
                              <div className="inline-flex items-center rounded border border-oni-border bg-oni-bg p-0.5 text-[11px]">
                                <button
                                  type="button"
                                  onClick={() => updatePlant(p.instanceId, { wild: false })}
                                  className={`px-2.5 py-1 rounded-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                                    !p.wild
                                      ? 'bg-oni-bio/20 text-oni-bio'
                                      : 'text-oni-text-muted hover:text-oni-text-strong'
                                  }`}
                                >
                                  人工培育 (100% 产率)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updatePlant(p.instanceId, { wild: true })}
                                  className={`px-2.5 py-1 rounded-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                                    p.wild
                                      ? 'bg-oni-oxygen/20 text-oni-oxygen'
                                      : 'text-oni-text-muted hover:text-oni-text-strong'
                                  }`}
                                >
                                  野生零肥 (25% 产率)
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Plant Inputs & Outputs Readout */}
                          <div className="text-[11px] font-mono tabular-nums flex flex-wrap gap-x-4 gap-y-1">
                            {wildOnly ? (
                              <span className="text-oni-power">仅野生采集 · 零肥零水</span>
                            ) : effectiveWild ? (
                              <span className="text-oni-oxygen">野生零肥无肥料/灌溉消耗</span>
                            ) : spec.inputs.length === 0 ? (
                              <span className="text-oni-text-subtle">无直接施肥消耗（依赖环境/捕食）</span>
                            ) : (
                              spec.inputs.map((inp) => (
                                <span key={inp.materialId} className="text-oni-warm">
                                  -耗 {MATERIAL_MAP[inp.materialId]?.name || inp.materialId}:{' '}
                                  {formatRate(inp.amountPerCycle * p.count, inp.materialId, timeUnit)}
                                </span>
                              ))
                            )}
                            {spec.outputs.map((out) => (
                              <span key={out.materialId} className="text-oni-bio">
                                +产 {MATERIAL_MAP[out.materialId]?.name || out.materialId}:{' '}
                                {formatRate(
                                  out.amountPerCycle * p.count * mult,
                                  out.materialId,
                                  timeUnit,
                                )}
                              </span>
                            ))}
                          </div>

                          {/* Reverse Plant -> Critter Feed Capacity Hint */}
                          {feedableCritters.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-oni-text-muted">
                              <span className="text-oni-text-subtle">可稳定供养：</span>
                              {feedableCritters.slice(0, 3).map((item) => (
                                <span
                                  key={`${item.cand.critterId}-${item.cand.dietId}`}
                                  className="inline-flex items-center gap-1.5 text-oni-text-body"
                                >
                                  <span>
                                    <strong className="text-oni-text-strong">{item.cand.critterName}</strong>{' '}
                                    <span className="font-mono text-oni-bio">
                                      {item.supportedCount.toFixed(1)} 只
                                    </span>
                                  </span>
                                  {item.supportedCount >= 1 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        upsertMatchingCritter(
                                          item.cand,
                                          Math.floor(item.supportedCount),
                                        )
                                      }
                                      className="px-1.5 py-0.5 rounded border border-oni-border bg-oni-bg hover:border-oni-bio/60 text-[10px] text-oni-bio"
                                    >
                                      按此配 {Math.floor(item.supportedCount)} 只
                                    </button>
                                  )}
                                </span>
                              ))}
                            </div>
                          )}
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
                <div className="rounded-md border border-oni-border bg-oni-surface p-3.5">
                  <div className="text-[11px] text-oni-text-muted">畜舍空间与产蛋</div>
                  <div className="mt-1 text-xl font-mono font-bold tabular-nums text-oni-oxygen">
                    {forwardSummary.totalStables}
                    <span className="text-xs font-normal text-oni-text-muted ml-1">间</span>
                  </div>
                  <div className="text-[10px] font-mono text-oni-text-subtle mt-0.5 tabular-nums">
                    共 {forwardSummary.totalCritterTiles} 格 · {forwardSummary.totalEggsPerCycle.toFixed(2)} 枚蛋/周期
                  </div>
                </div>
                <div className="rounded-md border border-oni-border bg-oni-surface p-3.5">
                  <div className="text-[11px] text-oni-text-muted">种植总株数</div>
                  <div className="mt-1 text-xl font-mono font-bold tabular-nums text-oni-bio">
                    {forwardSummary.totalDomesticPlants + forwardSummary.totalWildPlants}
                    <span className="text-xs font-normal text-oni-text-muted ml-1">株</span>
                  </div>
                  {(forwardSummary.totalDomesticPlants > 0 ||
                    forwardSummary.totalWildPlants > 0) && (
                    <div className="text-[10px] font-mono text-oni-text-subtle mt-0.5">
                      培育 {forwardSummary.totalDomesticPlants} · 野生{' '}
                      {forwardSummary.totalWildPlants}
                    </div>
                  )}
                </div>
                <div className="rounded-md border border-oni-border bg-oni-surface p-3.5">
                  <div className="text-[11px] text-oni-text-muted">基础烤肉/蛋可养活</div>
                  <div className="mt-1 text-xl font-mono font-bold tabular-nums text-oni-power">
                    {forwardSummary.estimatedDuplicantsFed.toFixed(1)}
                    <span className="text-xs font-normal text-oni-text-muted ml-1">人</span>
                  </div>
                  <div className="text-[10px] text-oni-text-subtle mt-0.5">
                    下方可切换高阶料理配方
                  </div>
                </div>
              </div>

              {/* Downstream Food Processing Chain Simulator */}
              {ranches.length > 0 && (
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
                forwardSummary.missingPlantSupplies.length > 0) && (
                <div className="rounded-md border border-oni-border bg-oni-surface p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-oni-text-strong flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-oni-bio" />
                      <span>动植物混养供需闭环核对</span>
                    </h3>
                    <span className="text-[11px] text-oni-text-subtle">自动抵消内部自给</span>
                  </div>

                  {forwardSummary.sharedLoops.length > 0 && (
                    <div className="divide-y divide-oni-border text-xs">
                      {forwardSummary.sharedLoops.map((loop) => {
                        const matName = MATERIAL_MAP[loop.materialId]?.name || loop.materialId;
                        const balanced = Math.abs(loop.net) < 1e-3;
                        const deficit = loop.net < -1e-3;
                        const deficitAbs = Math.abs(loop.net);
                        const perPlantRate = loop.existingPlantEntry
                          ? (WIKI_PLANT_MAP[loop.existingPlantEntry.plantId]?.outputs.find(
                              (o) => o.materialId === loop.materialId,
                            )?.amountPerCycle || 0) *
                            (loop.existingPlantEntry.wild ? 0.25 : 1.0)
                          : loop.suggestedPlant?.amountPerCycle || 0;
                        const addNeeded =
                          deficit && perPlantRate > 0 ? Math.ceil(deficitAbs / perPlantRate) : 0;
                        const targetPlantId =
                          loop.existingPlantEntry?.plantId || loop.suggestedPlant?.plant.id;

                        return (
                          <div key={loop.materialId} className="py-2.5 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold text-oni-text-strong">{matName}</span>
                                <span className="text-[11px] text-oni-text-subtle">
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
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-oni-text-muted">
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
                                  className="font-sans px-2 py-0.5 rounded bg-oni-bio/15 border border-oni-bio/50 text-oni-bio hover:bg-oni-bio/25 font-medium"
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

                  {forwardSummary.missingPlantSupplies.length > 0 && (
                    <div className="pt-2 border-t border-oni-border space-y-2">
                      <div className="text-[11px] font-semibold text-oni-power">
                        待配套的植物饲料（尚未加入种植清单）
                      </div>
                      {forwardSummary.missingPlantSupplies.map((miss) => (
                        <div
                          key={miss.materialId}
                          className="rounded border border-oni-border bg-oni-bg p-2.5 space-y-1.5 text-[11px]"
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
                              培育 {miss.domesticCount} 株 / 野生 {miss.wildCount} 株
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  upsertMatchingPlant(
                                    miss.bestPlant.plant.id,
                                    miss.domesticCount,
                                    false,
                                  )
                                }
                                className="px-2 py-0.5 rounded bg-oni-bio/15 border border-oni-bio/50 text-oni-bio hover:bg-oni-bio/25 font-medium"
                              >
                                + 培育 ×{miss.domesticCount}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  upsertMatchingPlant(
                                    miss.bestPlant.plant.id,
                                    miss.wildCount,
                                    true,
                                  )
                                }
                                className="px-2 py-0.5 rounded bg-oni-oxygen/10 border border-oni-oxygen/45 text-oni-oxygen hover:bg-oni-oxygen/20 font-medium"
                              >
                                + 野生 ×{miss.wildCount}
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Live Plant Grazing Requirements */}
              {forwardSummary.livePlants.length > 0 && (
                <div className="rounded-md border border-oni-border bg-oni-surface p-4 space-y-2.5">
                  <h3 className="text-xs font-semibold text-oni-text-strong">活体植物啃食配比（畜舍内直啃）</h3>
                  <div className="divide-y divide-oni-border text-xs">
                    {forwardSummary.livePlants.map((p, i) => (
                      <div key={i} className="py-2 flex items-center justify-between gap-2">
                        <div>
                          <span className="text-oni-text-strong font-medium">{p.plantName}</span>
                          <span className="text-oni-text-subtle ml-1.5">
                            ({p.critterName} · {p.mode === 'domestic' ? '人工培育' : '野生零肥'})
                          </span>
                          {p.fertNote && (
                            <div className="text-[11px] text-oni-text-muted mt-0.5">{p.fertNote}</div>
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
              <div className="rounded-md border border-oni-border bg-oni-surface p-4 space-y-4">
                <div>
                  <h3 className="text-xs font-semibold text-oni-heat mb-2">
                    外部净消耗（已扣除动植物内部自给）
                  </h3>
                  {forwardSummary.netInputs.length === 0 ? (
                    <p className="text-xs text-oni-text-subtle">无外部饲料/肥料消耗（纯野生或完全闭环）。</p>
                  ) : (
                    <div className="space-y-1.5 text-xs font-mono tabular-nums">
                      {forwardSummary.netInputs.map(([matId, amt]) => (
                        <div key={matId} className="flex items-center justify-between">
                          <span className="font-sans text-oni-text-body">
                            {MATERIAL_MAP[matId]?.name || matId}
                          </span>
                          <span className="text-oni-heat">-{formatRate(amt, matId, timeUnit)}</span>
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
                        <div key={matId} className="flex items-center justify-between">
                          <span className="font-sans text-oni-text-body">
                            {MATERIAL_MAP[matId]?.name || matId}
                          </span>
                          <span className="text-oni-bio">+{formatRate(amt, matId, timeUnit)}</span>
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
          <div className="lg:col-span-5 rounded-md border border-oni-border bg-oni-surface p-5 space-y-5">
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
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={targetDupes}
                  onChange={(e) => setTargetDupes(Math.max(1, Number(e.target.value) || 1))}
                  className="w-24 rounded border border-oni-border bg-oni-bg px-2.5 py-1.5 font-mono text-xs text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-oxygen"
                />
                <span className="text-[11px] text-oni-text-subtle">
                  （仿生人消耗能量块，无需计入此项）
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs text-oni-text-muted">选择主食料理配方</label>
              <div className="space-y-1.5">
                {availableRecipes.map((rec) => {
                  const active = rec.id === effectiveRecipeId;
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => setSelectedRecipeId(rec.id)}
                      className={`w-full text-left px-3 py-2.5 rounded border transition-colors ${
                        active
                          ? 'bg-oni-bg border-oni-oxygen text-oni-text-strong'
                          : 'bg-oni-bg/40 border-oni-border text-oni-text-body hover:border-oni-border-strong'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold">{rec.name}</span>
                        <span className="font-mono text-oni-power">
                          +{rec.quality} 品质 · {rec.kcalPerUnit} kcal/份
                        </span>
                      </div>
                      <div className="text-[11px] text-oni-text-subtle mt-0.5">
                        {rec.ingredientsSummary} · {rec.cookedIn}
                      </div>
                    </button>
                  );
                })}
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
          <div className="lg:col-span-7 rounded-md border border-oni-border bg-oni-surface p-5 space-y-5">
            {reversePlan ? (
              <>
                <div className="flex items-baseline justify-between border-b border-oni-border pb-3">
                  <div>
                    <h2 className="text-base font-bold text-oni-text-strong">
                      逆向推算方案：{reversePlan.recipeName}
                    </h2>
                    <p className="text-xs text-oni-text-muted mt-0.5">
                      稳定供养 {reversePlan.targetDupes} 名普通复制人（每日需{' '}
                      {reversePlan.totalKcalPerCycle.toLocaleString('en-US')} kcal ·{' '}
                      {reversePlan.portionsPerCycle.toFixed(2)} 份成品 · 需主料{' '}
                      {MATERIAL_MAP[reversePlan.primaryMaterialId]?.name || reversePlan.primaryMaterialId}{' '}
                      {reversePlan.rawMeatKgPerCycle.toFixed(2)} kg/周期）
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded border border-oni-border bg-oni-bg p-3.5">
                    <div className="text-xs text-oni-text-muted">所需核心动物</div>
                    <div className="mt-1.5 text-2xl font-mono font-bold text-oni-bio tabular-nums">
                      {reversePlan.critterCount}
                      <span className="text-xs font-normal text-oni-text-muted ml-1.5">
                        只 {reversePlan.critterName}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-oni-text-subtle mt-1 tabular-nums">
                      {reversePlan.eggIntervalCycles !== null
                        ? `每 ${reversePlan.eggIntervalCycles.toFixed(1)} 周期/枚 · 共 ${reversePlan.totalEggsPerCycle.toFixed(2)} 枚/周期`
                        : '非产蛋生物'}
                    </div>
                  </div>
                  <div className="rounded border border-oni-border bg-oni-bg p-3.5">
                    <div className="text-xs text-oni-text-muted">需要空间 / 96 格畜舍</div>
                    <div className="mt-1.5 text-2xl font-mono font-bold text-oni-oxygen tabular-nums">
                      {reversePlan.stablesCount96Tile}
                      <span className="text-xs font-normal text-oni-text-muted ml-1.5">
                        间 (每间 {reversePlan.maxPerStable} 只)
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-oni-text-subtle mt-1 tabular-nums">
                      共 {reversePlan.totalTilesNeeded} 格 ({reversePlan.tilesPerCritter} 格/只)
                    </div>
                  </div>
                  <div className="rounded border border-oni-border bg-oni-bg p-3.5">
                    <div className="text-xs text-oni-text-muted">
                      {reversePlan.eggMode === 'crack_egg' ? '每日生蛋原料 (打蛋)' : '每日肉类原料 (孵化)'}
                    </div>
                    <div className="mt-1.5 text-2xl font-mono font-bold text-oni-text-strong tabular-nums">
                      {reversePlan.rawMeatKgPerCycle.toFixed(2)}
                      <span className="text-xs font-normal text-oni-text-muted ml-1.5">kg/周期</span>
                    </div>
                    <div className="text-[11px] text-oni-text-subtle mt-1">
                      {reversePlan.eggMode === 'crack_egg' ? '敲蛋机 50% 生蛋 + 50% 蛋壳' : '孵化室产肉 + 100% 蛋壳'}
                    </div>
                  </div>
                </div>

                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between py-2 border-b border-oni-border">
                    <span className="text-oni-text-muted">饲料供应链需求</span>
                    <span className="font-mono text-oni-text-strong">{reversePlan.feedSummary}</span>
                  </div>

                  {reversePlan.livePlantName && (
                    <div className="flex items-center justify-between py-2 border-b border-oni-border">
                      <span className="text-oni-text-muted">
                        配套活体啃食植物 ({reversePlan.livePlantName})
                      </span>
                      <span className="font-mono text-oni-bio">
                        培育 {reversePlan.livePlantDomestic} 株 / 野生 {reversePlan.livePlantWild} 株
                      </span>
                    </div>
                  )}

                  {reversePlan.otherRecipeIngredients.length > 0 && (
                    <div className="pt-1">
                      <div className="text-oni-text-muted mb-2">
                        后续配方加工所需其他材料与燃料（供 {reversePlan.portionsPerCycle.toFixed(2)} 份/周期）
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono tabular-nums">
                        {reversePlan.otherRecipeIngredients.map((ing) => (
                          <div
                            key={ing.materialId}
                            className="flex items-center justify-between px-3 py-2 rounded bg-oni-bg border border-oni-border"
                          >
                            <span className="font-sans text-oni-text-body">
                              {MATERIAL_MAP[ing.materialId]?.name || ing.materialId}
                              {ing.intermediateLabel && (
                                <span className="text-[10px] text-oni-text-subtle ml-1">
                                  ({ing.intermediateLabel})
                                </span>
                              )}
                            </span>
                            <span className="text-oni-power whitespace-nowrap ml-2">
                              -{ing.requiredPerCycle.toFixed(2)} {ing.unitLabel}/周期
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-1">
                    <div className="text-oni-text-muted mb-2">同步收获的副产物红利</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono tabular-nums">
                      {reversePlan.byproducts.map((bp) => (
                        <div
                          key={bp.materialId}
                          className="flex items-center justify-between px-3 py-2 rounded bg-oni-bg border border-oni-border"
                        >
                          <span className="font-sans text-oni-text-body">
                            {MATERIAL_MAP[bp.materialId]?.name || bp.materialId}
                          </span>
                          <span className="text-oni-bio">
                            +{formatRate(bp.amountPerCycle, bp.materialId, timeUnit)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {reversePlan.note && (
                    <p className="text-[11px] text-oni-text-muted pt-2 leading-relaxed">
                      规划建议：{reversePlan.note}
                    </p>
                  )}
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
