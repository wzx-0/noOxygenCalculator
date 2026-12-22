import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bug,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  EyeOff,
  FolderPlus,
  GitMerge,
  Plus,
  Sprout,
  Trash2,
} from 'lucide-react';
import { ALL_MATERIAL_MAP as MATERIAL_MAP } from '../../data/activeCatalog';
import { CRITTERS, CRITTER_MAP } from '../../data/critters';
import {
  getCritterEnvSpec,
  getEffectivePlantEnvSpec,
  isWildOnlyPlant,
} from '../../data/envSpecs';
import { EcoConverterSpec, WIKI_PLANTS, WIKI_PLANT_MAP } from '../../data/plants';
import { SHARED_CATALOG } from '../../data/sharedCatalog';
import type {
  DlcId,
  ExtraCritterDietSlot,
  IncubationBoostMode,
  PlantCritterBoost,
  PlantEntry,
  RanchEntry,
  ResolvedEggOutputMode,
  SeaquineMilkMode,
  TimeUnit,
} from '../../types/oni';
import {
  applyCritterByproductProcessing,
  computeCritterEggAndSpaceMetrics,
  computeCritterMetabolismMult,
  formatRate,
  getCritterEffectivePreyKcal,
  getLivePreyExcessRatePerBreeder,
  getRequiredLivePreyHeadsPerPredatorUnit,
  resolveCritterDietsAndLivePredation,
  resolvePreferredPreyCritterId,
  type CritterEggAndSpaceMetrics,
} from '../../utils/calculations';
import {
  HAPPINESS_BONUS_OPTIONS,
  getEggModeShortLabel,
  getSeaquineMilkModeLabel,
} from '../../utils/critterLifecycle';
import { getCritterDisplay, getPlantDisplay } from '../../utils/entityDisplay';
import {
  buildCritterPickerOptions,
  buildPlantPickerOptions,
  buildRanchingPickerContext,
  resolveEffectivePickerValue,
  resolvePickerAddPlan,
} from '../../utils/entityPickerOptions';
import {
  PLANT_CRITTER_BOOST_OPTIONS,
  canPlantUseFlowerPot,
  computePlantEffectiveRates,
} from '../../utils/plantGrowth';
import { useDisplayPrefs } from '../../utils/uiPrefs';
import { EntityIcon } from '../EntityIcon';
import { EntityPicker } from '../EntityPicker';
import { EnvSpecLine } from '../EnvSpecLine';
import { FoodProcessingPanel } from '../FoodProcessingPanel';
import { NumericInput } from '../NumericInput';
import { PlantMutationSelector } from '../PlantMutationSelector';
import { ResponsiveSelect } from '../ResponsiveSelect';

interface MobileRanchingViewProps {
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
  ranches: RanchEntry[];
  onChangeRanches: (next: RanchEntry[]) => void;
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
  onCreateModuleFromRanch?: (ranches: RanchEntry[], plants: PlantEntry[]) => string | null;
  onJumpToWorkbench: () => void;
}

export const MobileRanchingView: React.FC<MobileRanchingViewProps> = ({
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
  const { showEnvSpecs, showMachineDetails } = useDisplayPrefs();

  const [subTab, setSubTab] = useState<'critters' | 'plants' | 'summary'>('critters');
  const [selectedCritterId, setSelectedCritterId] = useState('stone_hatch');
  const [selectedPlantId, setSelectedPlantId] = useState('plant_clampum');
  const [expandedAdv, setExpandedAdv] = useState<Record<string, boolean>>({});
  const [expandedTimeline, setExpandedTimeline] = useState<Record<string, boolean>>({});
  const [hiddenCompanion, setHiddenCompanion] = useState<Record<string, boolean>>({});
  const [selectedSupplierByCritter, setSelectedSupplierByCritter] = useState<
    Record<string, string>
  >({});
  const [toast, setToast] = useState<{ text: string; action?: 'ledger' | 'workbench' } | null>(
    null,
  );

  const toggleCompanionHidden = (key: string) => {
    setHiddenCompanion((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const availableCritters = useMemo(
    () => CRITTERS.filter((c) => enabledDlcs.includes(c.dlc)),
    [enabledDlcs],
  );
  const availablePlants = useMemo(
    () => WIKI_PLANTS.filter((p) => enabledDlcs.includes(p.dlc)),
    [enabledDlcs],
  );

  const shortName = (name: string) => name.split('(')[0].trim();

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

  // Plant suppliers lookup by output materialId for one-tap pairing
  const plantsByOutputMaterial = useMemo(() => {
    const map = new Map<string, Array<{ plant: EcoConverterSpec; amountPerCycle: number }>>();
    for (const p of availablePlants) {
      for (const o of p.outputs) {
        if (o.amountPerCycle <= 0) continue;
        const arr = map.get(o.materialId) || [];
        arr.push({ plant: p, amountPerCycle: o.amountPerCycle });
        map.set(o.materialId, arr);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => b.amountPerCycle - a.amountPerCycle);
    }
    return map;
  }, [availablePlants]);

  const crittersByFeedMaterial = useMemo(() => {
    const map = new Map<
      string,
      Array<{
        critterId: string;
        critterName: string;
        dietId: string;
        amountPerCycle: number;
        isAquatic: boolean;
      }>
    >();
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
          isAquatic: c.isAquatic,
        });
        map.set(d.input.materialId, list);
      }
    }
    return map;
  }, [availableCritters]);

  const crittersByLivePlantId = useMemo(() => {
    const map = new Map<
      string,
      Array<{
        critterId: string;
        critterName: string;
        dietId: string;
        domesticPerCritter: number;
        wildPerCritter: number;
        isAquatic: boolean;
      }>
    >();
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
          domesticPerCritter: d.livePlant.domesticPerCritter,
          wildPerCritter: d.livePlant.wildPerCritter,
          isAquatic: c.isAquatic,
        });
        map.set(ps.id, list);
      }
    }
    return map;
  }, [availableCritters]);

  // Aggregate combined net material IO, loops, food kcal, & live-grazing checks (matches Desktop RanchingModule)
  const summary = useMemo(() => {
    const critterInputs: Record<string, number> = {};
    const critterOutputs: Record<string, number> = {};
    const plantInputs: Record<string, number> = {};
    const plantOutputs: Record<string, number> = {};

    const livePlants: Array<{
      critterName: string;
      plantName: string;
      plantId?: string;
      exactDomestic: number;
      exactWild: number;
      mode: 'domestic' | 'wild';
      installedCount: number;
      requiredCount: number;
    }> = [];

    let totalCritters = 0;
    let totalTiles = 0;
    let totalEggs = 0;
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

    const spacedOutEnabled = enabledDlcs.includes('spaced_out');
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
      const rates = computePlantEffectiveRates(spec, {
        ...p,
        spacedOutEnabled,
      });
      if (rates.mutation === 'rottenHeaps') {
        hasExuberantGerms = true;
      }
      if (rates.effectiveWild) totalWildPlants += p.count;
      else totalDomesticPlants += p.count;
      for (const inp of rates.inputs) {
        plantInputs[inp.materialId] = (plantInputs[inp.materialId] || 0) + inp.amountPerCycle;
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

    const activeRanches: Array<{
      entry: RanchEntry;
      spec: (typeof CRITTER_MAP)[string];
      mult: number;
      metrics: CritterEggAndSpaceMetrics;
    }> = [];
    const critterMetricsMap: Record<string, CritterEggAndSpaceMetrics> = {};

    for (const r of ranches) {
      const spec = CRITTER_MAP[r.critterId];
      if (!spec || !enabledDlcs.includes(spec.dlc) || r.count <= 0) continue;
      const mult = computeCritterMetabolismMult(spec.isAquatic, r.tameHappy, r.aquaticGroomed);
      const metrics = computeCritterEggAndSpaceMetrics(
        spec,
        r.count,
        r.tameHappy,
        r.aquaticGroomed,
        r.eggMode,
        r.incubationBoost,
        r.seaquineMilkMode,
        r.happinessBonus,
      );
      activeRanches.push({ entry: r, spec, mult, metrics });
      critterMetricsMap[r.instanceId] = metrics;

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
          sourceTag: spec.name,
        });
      }
      for (const sh of spec.shearingOutputs || []) {
        if (spec.id === 'seaquine' && sh.materialId === 'ovolene') {
          if (metrics.seaquineOvoleneKgPerCycle > 0) {
            fixedRaw.push({
              materialId: 'ovolene',
              amountPerCycle: metrics.seaquineOvoleneKgPerCycle,
              sourceTag: spec.name,
            });
          }
        } else {
          fixedRaw.push({
            materialId: sh.materialId,
            amountPerCycle: sh.amountPerCycle * r.count * mult,
            sourceTag: spec.name,
          });
        }
      }
      if (metrics.eggShellKgPerCycle > 0) {
        fixedRaw.push({
          materialId: 'egg_shell',
          amountPerCycle: metrics.eggShellKgPerCycle,
          sourceTag: spec.name,
        });
      }
      for (const bonus of metrics.crackBonusOutputs) {
        fixedRaw.push({
          materialId: bonus.materialId,
          amountPerCycle: bonus.amountPerCycle,
          sourceTag: spec.name,
        });
      }
      for (const drop of metrics.deathDropOutputs) {
        fixedRaw.push({
          materialId: drop.materialId,
          amountPerCycle: drop.amountPerCycle,
          sourceTag: spec.name,
        });
      }
      const fixedProc = applyCritterByproductProcessing(fixedRaw, r.processingOptions);
      for (const inp of fixedProc.extraInputs) addBaseCons(inp.materialId, inp.amountPerCycle);
      for (const out of fixedProc.finalOutputs) addBaseProd(out.materialId, out.amountPerCycle);

      const primaryDiet = spec.diets.find((d) => d.id === r.dietId) || spec.diets[0];
      const hasExtras = Boolean(
        primaryDiet &&
          r.extraDiets &&
          r.extraDiets.some((ex) => ex && ex.dietId && ex.dietId !== primaryDiet.id),
      );
      if (primaryDiet && !hasExtras) {
        if (primaryDiet.input) {
          addBaseCons(primaryDiet.input.materialId, primaryDiet.input.amountPerCycle * r.count * mult);
        }
        const dietRaw = (primaryDiet.outputs || []).map((out) => ({
          materialId: out.materialId,
          amountPerCycle: out.amountPerCycle * r.count * mult,
          sourceTag: spec.name,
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

    for (const { entry: r, spec, mult, metrics } of activeRanches) {
      totalCritters += r.count;
      totalTiles += r.count * spec.tilesPerCritter;
      totalEggs += metrics.totalEggsPerCycle;

      const breakdown = predationResult.dietBreakdowns[r.instanceId];
      const fallbackDiet = spec.diets.find((d) => d.id === r.dietId) || spec.diets[0];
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

      const rawOutputs: Array<{ materialId: string; amountPerCycle: number; sourceTag: string }> =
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
          const mode = r.plantMode || 'domestic';
          const exactDomestic = diet.livePlant.domesticPerCritter * slot.effectiveScale;
          const exactWild = diet.livePlant.wildPerCritter * slot.effectiveScale;
          const liveSpec = resolveLivePlantSpec(diet.livePlant);
          const installed = liveSpec
            ? plants
                .filter((p) => p.plantId === liveSpec.id)
                .reduce((s, p) => s + p.count, 0)
            : 0;
          livePlants.push({
            critterName: shortName(spec.name),
            plantName: diet.livePlant.plantName,
            plantId: liveSpec?.id,
            exactDomestic,
            exactWild,
            mode,
            installedCount: installed,
            requiredCount: Math.ceil(mode === 'wild' ? exactWild : exactDomestic),
          });
        }
        const outMult = slot.outputMultiplier ?? 1;
        for (const out of diet.outputs) {
          rawOutputs.push({
            materialId: out.materialId,
            amountPerCycle: out.amountPerCycle * slot.effectiveScale * outMult,
            sourceTag: spec.name,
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

      if (
        metrics.starvationPassiveOutput &&
        metrics.starvationPassiveOutput.amountPerCycle > 0
      ) {
        rawOutputs.push({
          materialId: metrics.starvationPassiveOutput.materialId,
          amountPerCycle: metrics.starvationPassiveOutput.amountPerCycle,
          sourceTag: `${spec.name}散养`,
        });
      }
      for (const sh of spec.shearingOutputs || []) {
        if (spec.id === 'seaquine' && sh.materialId === 'ovolene') {
          if (metrics.seaquineOvoleneKgPerCycle > 0) {
            rawOutputs.push({
              materialId: 'ovolene',
              amountPerCycle: metrics.seaquineOvoleneKgPerCycle,
              sourceTag: `${spec.name}抽卵浆`,
            });
          }
          continue;
        }
        rawOutputs.push({
          materialId: sh.materialId,
          amountPerCycle: sh.amountPerCycle * r.count * mult,
          sourceTag: `${spec.name}修剪`,
        });
      }
      if (metrics.eggShellKgPerCycle > 0) {
        rawOutputs.push({
          materialId: 'egg_shell',
          amountPerCycle: metrics.eggShellKgPerCycle,
          sourceTag: `${spec.name}蛋壳`,
        });
      }
      for (const bonus of metrics.crackBonusOutputs) {
        if (bonus.amountPerCycle > 0) {
          rawOutputs.push({
            materialId: bonus.materialId,
            amountPerCycle: bonus.amountPerCycle,
            sourceTag: `${spec.name}敲蛋副产`,
          });
        }
      }
      for (const drop of metrics.deathDropOutputs) {
        if (drop.amountPerCycle > 0) {
          rawOutputs.push({
            materialId: drop.materialId,
            amountPerCycle: drop.amountPerCycle,
            sourceTag: `${spec.name}死亡掉落`,
          });
        }
      }

      const processed = applyCritterByproductProcessing(rawOutputs, r.processingOptions);
      for (const ex of processed.extraInputs) {
        critterInputs[ex.materialId] = (critterInputs[ex.materialId] || 0) + ex.amountPerCycle;
      }
      for (const fo of processed.finalOutputs) {
        critterOutputs[fo.materialId] = (critterOutputs[fo.materialId] || 0) + fo.amountPerCycle;
      }
    }

    // Overflow unconsumed live prey -> starvation dead meat (zero double-counting!)
    for (const flow of predationResult.overflowMeatFlows) {
      if (flow.amountPerCycle > 1e-6) {
        critterOutputs[flow.materialId] =
          (critterOutputs[flow.materialId] || 0) + flow.amountPerCycle;
        totalKcalRawMeat += flow.amountPerCycle * getMeatKcalPerKg(flow.materialId);
      }
    }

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
      suggestedPlant?: { plant: EcoConverterSpec; amountPerCycle: number };
    }> = [];

    const missingPlantSupplies: Array<{
      materialId: string;
      requiredPerCycle: number;
      bestPlant: { plant: EcoConverterSpec; amountPerCycle: number };
      domesticCount: number;
      wildCount: number;
    }> = [];

    const deficits: Array<{ materialId: string; net: number }> = [];
    const surpluses: Array<{ materialId: string; net: number }> = [];
    const totalProducedByMaterial: Record<string, number> = {};

    for (const matId of allMatIds) {
      const cIn = critterInputs[matId] || 0;
      const cOut = critterOutputs[matId] || 0;
      const pIn = plantInputs[matId] || 0;
      const pOut = plantOutputs[matId] || 0;

      const totalProduced = cOut + pOut;
      const totalConsumed = cIn + pIn;
      const net = totalProduced - totalConsumed;
      const internalMatched = Math.min(totalProduced, totalConsumed);

      if (totalProduced > 0) totalProducedByMaterial[matId] = totalProduced;

      if (totalProduced > 0 && totalConsumed > 0) {
        const directionLabel =
          pOut > 0 && cIn > 0
            ? '植物供给 → 小动物消耗'
            : cOut > 0 && pIn > 0
              ? '小动物排泄 → 植物施肥'
              : '内部自循环';
        const candidates = plantsByOutputMaterial.get(matId);
        sharedLoops.push({
          materialId: matId,
          produced: totalProduced,
          consumed: totalConsumed,
          net,
          internalMatched,
          directionLabel,
          suggestedPlant: candidates?.[0],
        });
      } else if (cIn > 0 && pOut === 0) {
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
        deficits.push({ materialId: matId, net });
      } else if (net > 1e-4) {
        surpluses.push({ materialId: matId, net });
      }
    }

    deficits.sort((a, b) => a.net - b.net);
    surpluses.sort((a, b) => b.net - a.net);
    sharedLoops.sort((a, b) => a.net - b.net);

    return {
      critterInputs,
      critterOutputs,
      plantInputs,
      plantOutputs,
      totalProducedByMaterial,
      sharedLoops,
      missingPlantSupplies,
      livePlants,
      livePredationLoops: predationResult.livePredationLoops,
      dietBreakdowns: predationResult.dietBreakdowns,
      preySupplyStatuses: predationResult.preySupplyStatuses,
      totalCritters,
      totalTiles,
      totalStables96: Math.ceil(totalTiles / 96),
      totalEggs,
      totalDomesticPlants,
      totalWildPlants,
      totalPlants: totalDomesticPlants + totalWildPlants,
      hasExuberantGerms,
      estimatedDuplicantsFed: totalKcalRawMeat / 1000,
      deficits,
      surpluses,
    };
  }, [ranches, plants, enabledDlcs, plantsByOutputMaterial]);

  const ranchingPickerContext = useMemo(
    () =>
      buildRanchingPickerContext({
        critterInputs: summary.critterInputs,
        critterOutputs: summary.critterOutputs,
        plantInputs: summary.plantInputs,
        plantOutputs: summary.plantOutputs,
        livePlants: summary.livePlants.map((lp) => ({
          critterName: lp.critterName,
          plantId: lp.plantId,
          count: lp.requiredCount,
          installedCount: lp.installedCount,
        })),
        plants,
        enabledDlcs,
      }),
    [summary, plants, enabledDlcs],
  );

  const critterOptions = useMemo(
    () => buildCritterPickerOptions(availableCritters, ranchingPickerContext),
    [availableCritters, ranchingPickerContext],
  );
  const plantOptions = useMemo(
    () => buildPlantPickerOptions(availablePlants, ranchingPickerContext),
    [availablePlants, ranchingPickerContext],
  );

  const effectiveCritterId = resolveEffectivePickerValue(
    selectedCritterId,
    critterOptions,
    availableCritters[0]?.id || 'stone_hatch',
  );
  const effectivePlantId = resolveEffectivePickerValue(
    selectedPlantId,
    plantOptions,
    availablePlants[0]?.id || 'plant_mealwood',
  );

  const flash = (text: string, action?: 'ledger' | 'workbench') => {
    setToast({ text, action });
    window.setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 3200);
  };

  const handleAddCritter = () => {
    const plan = resolvePickerAddPlan(effectiveCritterId, critterOptions);
    const spec = CRITTER_MAP[plan.entityId];
    if (!spec) return;
    const matchedDiet =
      plan.matchedDietId && spec.diets.some((d) => d.id === plan.matchedDietId)
        ? plan.matchedDietId
        : spec.diets[0]?.id || '';
    const defaultCount = Math.max(1, Math.min(8, Math.floor(96 / (spec.tilesPerCritter || 12))));
    const fresh: RanchEntry = {
      instanceId: `mr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      critterId: spec.id,
      dietId: matchedDiet,
      count: plan.autoAlign?.suggestedCount ?? defaultCount,
      tameHappy: true,
      aquaticGroomed: spec.isAquatic,
      plantMode: 'domestic',
      eggMode: 'hatch_meat',
      seaquineMilkMode: spec.id === 'seaquine' ? 'sustain_milk' : undefined,
    };
    onChangeRanches([fresh, ...ranches]);
  };

  const handleAddPlant = () => {
    const plan = resolvePickerAddPlan(effectivePlantId, plantOptions);
    const spec = WIKI_PLANT_MAP[plan.entityId];
    if (!spec) return;
    const fresh: PlantEntry = {
      instanceId: `mp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      plantId: spec.id,
      count: plan.autoAlign?.suggestedCount ?? 4,
      wild: isWildOnlyPlant(spec.id),
    };
    onChangePlants([fresh, ...plants]);
  };

  const upsertMatchingPlant = (
    plantId: string,
    count: number,
    wild: boolean,
    opts?: { flowerPot?: boolean; keepExistingBoosts?: boolean },
  ) => {
    const spec = WIKI_PLANT_MAP[plantId];
    if (!spec) return;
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
                  count: targetCount,
                  wild: effectiveWild,
                  flowerPot: effectiveFlowerPot,
                  farmerTouch: effectiveWild ? false : p.farmerTouch,
                }
            : p,
        ),
      );
    } else {
      onChangePlants([
        {
          instanceId: `mp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          plantId,
          count: targetCount,
          wild: effectiveWild,
          flowerPot: effectiveFlowerPot,
        },
        ...plants,
      ]);
    }
    flash(`已配齐 ${shortName(spec.name)} ×${targetCount} 株`);
  };

  const addDeltaMatchingPlant = (plantId: string, addCount: number, defaultWild = false) => {
    const spec = WIKI_PLANT_MAP[plantId];
    const delta = Math.max(1, Math.ceil(addCount));
    const existing = plants.find((p) => p.plantId === plantId);
    if (existing) {
      onChangePlants(
        plants.map((p) =>
          p.instanceId === existing.instanceId ? { ...p, count: p.count + delta } : p,
        ),
      );
    } else {
      onChangePlants([
        {
          instanceId: `mp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          plantId,
          count: delta,
          wild: isWildOnlyPlant(plantId) || defaultWild,
        },
        ...plants,
      ]);
    }
    if (spec) flash(`已补种 ${shortName(spec.name)} +${delta} 株`);
  };

  const upsertMatchingCritter = (
    critterId: string,
    dietId: string,
    count: number,
    isAquatic: boolean,
    plantMode: 'domestic' | 'wild' = 'domestic',
  ) => {
    const spec = CRITTER_MAP[critterId];
    const targetCount = Math.max(1, Math.floor(count));
    const existing = ranches.find((r) => r.critterId === critterId && r.dietId === dietId);
    if (existing) {
      onChangeRanches(
        ranches.map((r) =>
          r.instanceId === existing.instanceId ? { ...r, count: targetCount, plantMode } : r,
        ),
      );
    } else {
      onChangeRanches([
        {
          instanceId: `mr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          critterId,
          dietId,
          count: targetCount,
          tameHappy: true,
          aquaticGroomed: isAquatic,
          plantMode,
        },
        ...ranches,
      ]);
    }
    if (spec) flash(`已配齐 ${shortName(spec.name)} ×${targetCount} 只`);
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
      flash(`已配齐 ${shortName(preySpec.name)} ×${targetCount} 只（活体饲料）`);
      return;
    }
    const defaultDiet =
      preySpec.diets.find((d) => !d.dlc || enabledDlcs.includes(d.dlc)) || preySpec.diets[0];
    onChangeRanches([
      {
        instanceId: `mr-prey-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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
    flash(`已新增猎物畜舍：${shortName(preySpec.name)} ×${targetCount} 只`);
  };

  return (
    <div className="space-y-3 pb-4">
      {/* Draft Isolation Action Bar */}
      <section className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-2.5">
        <div className="text-xs text-oni-text-muted leading-relaxed">
          独立草稿区（不影响总账）· 总账现有 {ledgerRanchCount} 动物 / {ledgerPlantCount} 植物
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              const res = onMergeDraftToLedger(ranches, plants);
              flash(
                `已合并入「${activeMapName}」(+${res.ranchesAdded}动物 / +${res.plantsAdded}植物)`,
                'ledger',
              );
            }}
            className="min-h-[40px] rounded-lg bg-oni-bio text-oni-on-accent text-xs font-semibold flex items-center justify-center gap-1 px-2"
          >
            <GitMerge className="w-3.5 h-3.5 shrink-0" />
            并入总账
          </button>
          <button
            type="button"
            onClick={() => {
              const name = onPushRanchToCurrentModule(ranches, plants);
              if (name) flash(`已推入模块「${name}」`, 'workbench');
            }}
            title={activeCustomModuleName}
            className="min-h-[40px] rounded-lg border border-oni-oxygen/50 bg-oni-oxygen/10 text-oni-oxygen text-xs font-semibold flex items-center justify-center gap-1 px-2"
          >
            <FolderPlus className="w-3.5 h-3.5 shrink-0" />
            推入当前模块
          </button>
          {onCreateModuleFromRanch && (
            <button
              type="button"
              onClick={() => {
                const name = onCreateModuleFromRanch(ranches, plants);
                if (name) flash(`已新建模块「${name}」`, 'workbench');
              }}
              className="min-h-[40px] rounded-lg border border-oni-teal/50 bg-oni-teal/10 text-oni-teal text-xs font-semibold flex items-center justify-center gap-1 px-2"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              新建独立模块
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const res = onLoadDraftFromLedger();
              flash(`已从总账载入 ${res.ranchCount} 动物 / ${res.plantCount} 植物`);
            }}
            className="min-h-[40px] rounded-lg border border-oni-border bg-oni-bg text-oni-text-strong text-xs font-semibold flex items-center justify-center gap-1 px-2"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            载入总账
          </button>
        </div>
      </section>

      {toast && (
        <div className="rounded-lg border border-oni-bio/40 bg-oni-bio/10 px-3 py-2 text-xs font-medium text-oni-bio flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 min-w-0 truncate">
            <Check className="w-4 h-4 shrink-0" />
            {toast.text}
          </span>
          {toast.action && (
            <button
              type="button"
              onClick={toast.action === 'ledger' ? onJumpToLedger : onJumpToWorkbench}
              className="shrink-0 underline font-semibold"
            >
              前往查看
            </button>
          )}
        </div>
      )}

      {/* 3-Segment Tabs */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl border border-oni-border bg-oni-surface">
        {[
          { id: 'critters' as const, label: `养殖 (${ranches.length})` },
          { id: 'plants' as const, label: `种植 (${plants.length})` },
          { id: 'summary' as const, label: '收支/食谱' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
              subTab === t.id ? 'bg-oni-bio text-oni-on-accent' : 'text-oni-text-muted'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Critters */}
      {subTab === 'critters' && (
        <div className="space-y-3">
          <div className="rounded-xl border border-oni-border bg-oni-surface p-3 flex items-center gap-2">
            <EntityPicker
              mode="mobile"
              options={critterOptions}
              value={effectiveCritterId}
              onChange={setSelectedCritterId}
              title="选择养殖小动物"
              searchPlaceholder="搜哈奇、海马、毛鳞壁虎、发光虫..."
              className="flex-1 min-w-0"
            />
            <button
              type="button"
              onClick={handleAddCritter}
              className="min-h-[44px] px-3.5 rounded-lg bg-oni-bio text-oni-on-accent text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1"
            >
              <Plus className="w-4 h-4" />
              加动物
            </button>
          </div>

          {ranches.length === 0 ? (
            <div className="rounded-xl border border-dashed border-oni-border bg-oni-surface p-6 text-center text-xs text-oni-text-subtle">
              暂无养殖小动物，可从上方选择添加。
            </div>
          ) : (
            <div className="space-y-2.5">
              {ranches.map((r) => {
                const spec = CRITTER_MAP[r.critterId];
                if (!spec) return null;
                const disp = getCritterDisplay(spec);
                const diet = spec.diets.find((d) => d.id === r.dietId) || spec.diets[0];
                const mult = computeCritterMetabolismMult(
                  spec.isAquatic,
                  r.tameHappy,
                  r.aquaticGroomed,
                );
                const metrics = computeCritterEggAndSpaceMetrics(
                  spec,
                  r.count,
                  r.tameHappy,
                  r.aquaticGroomed,
                  r.eggMode,
                  r.incubationBoost,
                  r.seaquineMilkMode,
                  r.happinessBonus,
                );
                const advOpen =
                  expandedAdv[r.instanceId] !== undefined
                    ? expandedAdv[r.instanceId]
                    : showMachineDetails;
                const toggleAdv = () =>
                  setExpandedAdv((prev) => ({
                    ...prev,
                    [r.instanceId]: !(
                      prev[r.instanceId] !== undefined
                        ? prev[r.instanceId]
                        : showMachineDetails
                    ),
                  }));
                const timelineOpen = Boolean(expandedTimeline[r.instanceId]);
                const patchR = (patch: Partial<RanchEntry>) =>
                  onChangeRanches(
                    ranches.map((x) => (x.instanceId === r.instanceId ? { ...x, ...patch } : x)),
                  );

                const dietBreakdown = summary.dietBreakdowns[r.instanceId];
                const preySupply = summary.preySupplyStatuses[r.instanceId];
                const primarySlot = dietBreakdown?.slots[0];
                const primaryShare = primarySlot ? primarySlot.share : 1;
                const effectivePrimaryScale = primarySlot
                  ? primarySlot.effectiveScale
                  : r.count * mult;

                // Compute byproduct processing groups
                const resolvedSlots = dietBreakdown?.slots || [
                  {
                    slotIndex: 0,
                    dietId: diet?.id || r.dietId,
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
                  if (!slot.diet || slot.effectiveScale <= 1e-6) continue;
                  const outMult = slot.outputMultiplier ?? 1;
                  for (const o of slot.diet.outputs || []) {
                    rawByproducts.push({
                      materialId: o.materialId,
                      amountPerCycle: o.amountPerCycle * slot.effectiveScale * outMult,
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
                for (const sh of spec.shearingOutputs || []) {
                  if (spec.id === 'seaquine' && sh.materialId === 'ovolene') {
                    if (metrics.seaquineOvoleneKgPerCycle > 0) {
                      rawByproducts.push({
                        materialId: 'ovolene',
                        amountPerCycle: metrics.seaquineOvoleneKgPerCycle,
                        sourceTag: '抽卵浆',
                      });
                    }
                    continue;
                  }
                  rawByproducts.push({
                    materialId: sh.materialId,
                    amountPerCycle: sh.amountPerCycle * r.count * mult,
                    sourceTag: '修剪/挤取',
                  });
                }
                if (metrics.eggShellKgPerCycle > 0) {
                  rawByproducts.push({
                    materialId: 'egg_shell',
                    amountPerCycle: metrics.eggShellKgPerCycle,
                    sourceTag: '蛋壳',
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
                const procRes = applyCritterByproductProcessing(rawByproducts, r.processingOptions);
                const specificGroups = procRes.processableGroups.filter(
                  (g) => g.inputMaterialId !== 'egg_shell',
                );

                // Companion plant pairing (harvest feed & live grazing)
                const feedMatId = diet?.input?.materialId;
                const feedRequired = diet?.input
                  ? diet.input.amountPerCycle * effectivePrimaryScale
                  : 0;
                const plantSuppliers = feedMatId ? plantsByOutputMaterial.get(feedMatId) || [] : [];
                const chosenSupplierId = selectedSupplierByCritter[r.instanceId];
                const activeSupplier =
                  plantSuppliers.find((s) => s.plant.id === chosenSupplierId) || plantSuppliers[0];

                return (
                  <div
                    key={r.instanceId}
                    className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <EntityIcon
                        category="critter"
                        entityId={r.critterId}
                        iconKey={spec.iconKey}
                        name={disp.name}
                        accentColor={disp.dlcColor}
                        size={48}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-oni-text-strong">{disp.name}</div>
                        <div className="text-xs text-oni-text-subtle mt-0.5 tabular-nums">
                          {spec.tilesPerCritter}格/只 · 共 {r.count * spec.tilesPerCritter} 格 ·{' '}
                          {metrics.totalEggsPerCycle.toFixed(2)} 蛋/周期
                        </div>
                      </div>
                      <NumericInput
                        min={1}
                        max={200}
                        defaultValue={1}
                        value={r.count}
                        onChange={(val) => patchR({ count: val })}
                        ariaLabel={`${disp.name}只数`}
                        className="w-14 h-9 rounded-lg border border-oni-border bg-oni-bg px-2 font-mono text-sm font-bold text-center text-oni-text-strong tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onChangeRanches(ranches.filter((x) => x.instanceId !== r.instanceId))
                        }
                        aria-label={`移除${disp.name}`}
                        className="p-2 text-oni-text-subtle active:text-oni-heat"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {showEnvSpecs && <EnvSpecLine spec={getCritterEnvSpec(r.critterId)} compact />}

                    <ResponsiveSelect
                      mode="mobile"
                      title={`${disp.name} 食谱路线`}
                      value={r.dietId}
                      options={spec.diets
                        .filter((d) => !d.dlc || enabledDlcs.includes(d.dlc) || d.id === r.dietId)
                        .map((d) => ({ value: d.id, label: d.label }))}
                      onChange={(v) => {
                        const nextExtras = (r.extraDiets || []).filter((ed) => ed.dietId !== v);
                        patchR({
                          dietId: v,
                          extraDiets: nextExtras.length > 0 ? nextExtras : undefined,
                        });
                      }}
                      className="w-full"
                    />

                    {/* Multi-Diet (+ 吃内部循环) */}
                    {(() => {
                      const eligibleDiets = spec.diets.filter(
                        (d) => !d.dlc || enabledDlcs.includes(d.dlc),
                      );
                      if (eligibleDiets.length <= 1) return null;
                      const existingExtras = r.extraDiets || [];
                      const usedIds = new Set<string>([
                        r.dietId,
                        ...existingExtras.map((ed) => ed.dietId),
                      ]);
                      const addableDiets = eligibleDiets.filter((d) => !usedIds.has(d.id));
                      return (
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          {existingExtras.length > 0 && (
                            <span className="font-mono tabular-nums text-oni-text-muted px-2 py-0.5 rounded-md bg-oni-bg border border-oni-border">
                              主食 {Math.round(primaryShare * 100)}%
                            </span>
                          )}
                          {existingExtras.map((ed) => {
                            const extraSpec = spec.diets.find((d) => d.id === ed.dietId);
                            const slot = dietBreakdown?.slots.find(
                              (s) => !s.isPrimary && s.dietId === ed.dietId,
                            );
                            const pct = Math.round((slot?.share ?? 0) * 100);
                            return (
                              <span
                                key={ed.dietId}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono tabular-nums ${
                                  pct > 0
                                    ? 'border-oni-bio/45 bg-oni-bio/10 text-oni-bio'
                                    : 'border-oni-border bg-oni-bg text-oni-text-subtle'
                                }`}
                              >
                                <span className="font-sans truncate max-w-[140px]">
                                  {extraSpec ? extraSpec.label.split('(')[0].trim() : ed.dietId}
                                </span>
                                <span>{pct}%</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextExtras = existingExtras.filter(
                                      (x) => x.dietId !== ed.dietId,
                                    );
                                    patchR({
                                      extraDiets: nextExtras.length > 0 ? nextExtras : undefined,
                                    });
                                  }}
                                  aria-label="移除次食谱"
                                  className="px-0.5 text-oni-text-subtle active:text-oni-heat"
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
                                patchR({ extraDiets: nextExtras });
                              }}
                              className="h-7 rounded-md border border-dashed border-oni-border bg-oni-bg px-2 text-xs text-oni-text-muted max-w-full"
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

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => patchR({ tameHappy: !r.tameHappy })}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                          r.tameHappy
                            ? 'border-oni-bio bg-oni-bio/12 text-oni-bio'
                            : 'border-oni-border bg-oni-bg text-oni-text-muted'
                        }`}
                      >
                        {r.tameHappy ? '驯化快乐' : '野生'}
                      </button>
                      {spec.isAquatic && (
                        <button
                          type="button"
                          onClick={() => patchR({ aquaticGroomed: !r.aquaticGroomed })}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                            r.aquaticGroomed
                              ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen'
                              : 'border-oni-border bg-oni-bg text-oni-text-muted'
                          }`}
                        >
                          水生梳理
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={toggleAdv}
                        className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-oni-border bg-oni-bg text-xs text-oni-text-muted active:text-oni-text-strong"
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

                    {metrics.drownBlockedWarning && (
                      <div className="flex items-start gap-1.5 rounded-lg border border-oni-heat/45 bg-oni-heat/10 px-2.5 py-2 text-xs text-oni-heat">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>
                          不可淹死提醒：{metrics.lifecycle.nonDrownReason}。建议切换为「孵化饿死产肉」或「箱子失活+加热煎蛋」。
                        </span>
                      </div>
                    )}

                    {metrics.starvationPassiveOutput && (
                      <div className="rounded-lg border border-oni-bio/35 bg-oni-bio/10 px-2.5 py-1.5 text-xs flex flex-wrap items-center justify-between gap-1">
                        <span className="text-oni-text-body">
                          散养饿死区峰值约{' '}
                          <strong className="font-mono text-oni-bio">
                            {Math.round(metrics.starvationTotalPeakCount)}
                          </strong>{' '}
                          只 · 额外产{' '}
                          {MATERIAL_MAP[metrics.starvationPassiveOutput.materialId]?.name ||
                            metrics.starvationPassiveOutput.materialId}
                        </span>
                        <span className="font-mono font-semibold text-oni-bio">
                          +
                          {formatRate(
                            metrics.starvationPassiveOutput.amountPerCycle,
                            metrics.starvationPassiveOutput.materialId,
                            timeUnit,
                          )}
                        </span>
                      </div>
                    )}

                    {advOpen && (
                      <div className="space-y-2 pt-2 border-t border-oni-border/60">
                        <ResponsiveSelect
                          mode="mobile"
                          title="幸福度加成"
                          value={String(r.happinessBonus ?? 0)}
                          options={HAPPINESS_BONUS_OPTIONS.map((o) => ({
                            value: String(o.bonus),
                            label: o.label,
                          }))}
                          onChange={(v) => patchR({ happinessBonus: Number(v) })}
                          className="w-full"
                        />
                        {metrics.canLayEggs && (
                          <>
                            <ResponsiveSelect
                              mode="mobile"
                              title="蛋处理模式"
                              value={metrics.eggMode}
                              options={(
                                [
                                  'hatch_drown',
                                  'hatch_starve',
                                  'hatch_live_prey',
                                  'bin_heat_omelette',
                                  'crack_grill_omelette',
                                ] as ResolvedEggOutputMode[]
                              ).map((m) => ({ value: m, label: getEggModeShortLabel(m) }))}
                              onChange={(v) => patchR({ eggMode: v as ResolvedEggOutputMode })}
                              className="w-full"
                            />
                            <ResponsiveSelect
                              mode="mobile"
                              title="孵化加速"
                              value={r.incubationBoost || 'natural'}
                              options={[
                                { value: 'natural', label: '自然孵化 (1×)' },
                                { value: 'cuddle_pip', label: '毛绒树鼠 (2×)' },
                                { value: 'incubator_lullaby', label: '通电孵化器 (5×)' },
                              ]}
                              onChange={(v) => patchR({ incubationBoost: v as IncubationBoostMode })}
                              className="w-full"
                            />
                          </>
                        )}
                        {spec.id === 'seaquine' && (
                          <ResponsiveSelect
                            mode="mobile"
                            title="海马抽卵浆"
                            value={r.seaquineMilkMode || 'sustain_milk'}
                            options={(
                              ['none', 'sustain_milk', 'full_milk'] as SeaquineMilkMode[]
                            ).map((m) => ({ value: m, label: getSeaquineMilkModeLabel(m) }))}
                            onChange={(v) => patchR({ seaquineMilkMode: v as SeaquineMilkMode })}
                            className="w-full"
                          />
                        )}

                        {metrics.eggShellKgPerCycle > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const nextOpts = { ...(r.processingOptions || {}) };
                              if (nextOpts.egg_shell === 'egg_shell_to_lime') {
                                delete nextOpts.egg_shell;
                              } else {
                                nextOpts.egg_shell = 'egg_shell_to_lime';
                              }
                              patchR({ processingOptions: nextOpts });
                            }}
                            className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                              r.processingOptions?.egg_shell === 'egg_shell_to_lime'
                                ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen'
                                : 'border-oni-border bg-oni-bg text-oni-text-muted'
                            }`}
                          >
                            {r.processingOptions?.egg_shell === 'egg_shell_to_lime'
                              ? '✓ 蛋壳磨石灰已开启'
                              : '蛋壳磨石灰'}
                          </button>
                        )}

                        {specificGroups.length > 0 && (
                          <div className="rounded-lg border border-oni-border/80 bg-oni-bg/60 p-2.5 space-y-2 text-xs">
                            {specificGroups.map((grp) => {
                              const rawMatName =
                                MATERIAL_MAP[grp.inputMaterialId]?.name || grp.inputMaterialId;
                              const activeId = grp.activeProcessor?.id || 'raw';
                              return (
                                <div key={grp.inputMaterialId} className="space-y-1.5">
                                  <div className="text-oni-text-muted font-mono tabular-nums">
                                    {rawMatName} ({grp.rawAmountPerCycle.toFixed(1)}kg/c) 后续加工：
                                  </div>
                                  <div className="flex flex-wrap gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const nextOpts = { ...(r.processingOptions || {}) };
                                        delete nextOpts[grp.inputMaterialId];
                                        patchR({ processingOptions: nextOpts });
                                      }}
                                      className={`px-2.5 py-1 rounded-md border text-xs ${
                                        activeId === 'raw'
                                          ? 'border-oni-text-muted bg-oni-border text-oni-text-strong font-semibold'
                                          : 'border-oni-border bg-oni-bg text-oni-text-muted'
                                      }`}
                                    >
                                      原产
                                    </button>
                                    {grp.processors.map((proc) => (
                                      <button
                                        key={proc.id}
                                        type="button"
                                        onClick={() =>
                                          patchR({
                                            processingOptions: {
                                              ...(r.processingOptions || {}),
                                              [grp.inputMaterialId]: proc.id,
                                            },
                                          })
                                        }
                                        className={`px-2.5 py-1 rounded-md border text-xs ${
                                          activeId === proc.id
                                            ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                                            : 'border-oni-border bg-oni-bg text-oni-text-muted'
                                        }`}
                                      >
                                        {proc.label}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Single-Egg Startup Timeline */}
                        {metrics.canLayEggs && metrics.startup.steadyStateCycle !== null && (
                          <div className="rounded-lg border border-oni-border bg-oni-bg/60 p-2.5 space-y-2 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-oni-oxygen font-semibold">
                                单蛋起步稳态：第 {metrics.startup.steadyStateCycle} 周期
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedTimeline((prev) => ({
                                    ...prev,
                                    [r.instanceId]: !prev[r.instanceId],
                                  }))
                                }
                                className="text-xs text-oni-text-muted underline"
                              >
                                {timelineOpen ? '收起节点' : '展开推演'}
                              </button>
                            </div>
                            <div className="text-xs font-mono tabular-nums text-oni-text-muted flex flex-wrap gap-x-3 gap-y-0.5">
                              <span>寿命 {metrics.lifecycle.lifespanCycles}c</span>
                              <span>补种留蛋 {metrics.replacementEggsPerCycle.toFixed(2)}/c</span>
                              <span>多余蛋 {metrics.excessEggsPerCycle.toFixed(2)}/c</span>
                            </div>
                            {timelineOpen && metrics.startup.stages.length > 0 && (
                              <div className="pt-1.5 border-t border-oni-border/60 space-y-1 text-xs">
                                {metrics.startup.stages.map((st, sIdx) => (
                                  <div
                                    key={`${st.label}-${sIdx}`}
                                    className="flex items-center justify-between gap-2"
                                  >
                                    <span className="text-oni-text-body truncate">
                                      {sIdx + 1}. {st.label}
                                    </span>
                                    <span className="font-mono text-oni-text-subtle shrink-0">
                                      c{st.startCycle}→c{st.endCycle}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Always-Visible Live-Prey Predation Pairing (with hide/expand) */}
                    {diet?.livePrey && effectivePrimaryScale > 1e-6 && (() => {
                      const lp = diet.livePrey;
                      const preyCompKey = `prey:${r.instanceId}`;
                      const chosenPreyId = resolvePreferredPreyCritterId(
                        lp,
                        r.preferredPreyCritterId,
                      );
                      const preySpec = CRITTER_MAP[chosenPreyId];
                      const compatiblePrey = lp.compatiblePreyIds
                        .map((id) => CRITTER_MAP[id])
                        .filter(
                          (x): x is NonNullable<typeof x> =>
                            Boolean(x) &&
                            (enabledDlcs.includes(x.dlc) || x.id === chosenPreyId),
                        );
                      const loopRow = summary.livePredationLoops.find(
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

                      if (hiddenCompanion[preyCompKey]) {
                        return (
                          <div className="rounded-lg border border-oni-power/35 bg-oni-power/5 px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 text-oni-text-muted truncate">
                              <Bug className="w-3.5 h-3.5 text-oni-power shrink-0" />
                              活体捕食配套：{preySpec ? shortName(preySpec.name) : chosenPreyId}（已隐藏）
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleCompanionHidden(preyCompKey)}
                              className="inline-flex items-center gap-1 px-2 py-1 min-h-[32px] rounded-md border border-oni-border bg-oni-surface text-xs font-medium text-oni-oxygen shrink-0"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              展开
                            </button>
                          </div>
                        );
                      }

                      return (
                        <div className="rounded-lg border border-oni-power/40 bg-oni-power/5 p-2.5 space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-oni-power">
                              活体捕食配套（需 {reqHeads.toFixed(2)} 只/c）
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleCompanionHidden(preyCompKey)}
                              aria-label="隐藏活体捕食配套"
                              className="inline-flex items-center gap-1 px-2 py-0.5 min-h-[28px] rounded-md border border-oni-border bg-oni-surface text-xs text-oni-text-muted shrink-0"
                            >
                              <EyeOff className="w-3 h-3" />
                              隐藏
                            </button>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={chosenPreyId}
                              onChange={(e) =>
                                patchR({ preferredPreyCritterId: e.target.value })
                              }
                              aria-label="选择活体猎物物种"
                              className="h-8 rounded-md border border-oni-border bg-oni-bg px-2 text-xs text-oni-power max-w-full"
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
                                      ? ` (${k} kcal)`
                                      : ''}
                                  </option>
                                );
                              })}
                            </select>
                            <span
                              className={`font-mono tabular-nums ${
                                satisfied ? 'text-oni-bio' : 'text-oni-heat'
                              }`}
                            >
                              已供 {suppliedHeads.toFixed(2)} 只/c
                              {satisfied ? ' (已满足)' : ` (缺 ${deficitHeads.toFixed(2)})`}
                            </span>
                            {loopRow && loopRow.eggBufferCount > 0.05 && (
                              <span className="font-mono tabular-nums text-oni-text-subtle">
                                孵蛋房≈{loopRow.eggBufferCount.toFixed(1)}枚
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {totalBreeders > 0 && (
                              <button
                                type="button"
                                onClick={() => upsertLivePreyRanch(chosenPreyId, reqHeads)}
                                className="px-2.5 py-1.5 rounded-md bg-oni-power/15 border border-oni-power/50 text-oni-power font-medium text-xs"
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
                                  className="px-2.5 py-1.5 rounded-md bg-oni-bio/15 border border-oni-bio/50 text-oni-bio font-medium text-xs"
                                >
                                  + 配套露珠藤 ({totalBreeders * 2}株)
                                </button>
                              )}
                          </div>
                          {loopRow && (loopRow.overkillDeadMeatKgPerKill > 1e-4 || loopRow.isBabyOnlyPreferredPrey || (r.extraDiets?.length || 0) > 0) && (
                            <div className="text-[11px] text-oni-heat/90 space-y-0.5 pt-1 border-t border-oni-power/20">
                              {loopRow.isBabyOnlyPreferredPrey && (
                                <div>注意：仅幼体可被活体捕食，成体不满足食谱。</div>
                              )}
                              {loopRow.overkillDeadMeatKgPerKill > 1e-4 && (
                                <div className="font-mono tabular-nums">
                                  整只击杀溢出掉死肉 {loopRow.overkillDeadMeatKgPerKill.toFixed(2)} kg/只 · 均摊排泄×{Math.round(loopRow.effectiveOutputMultiplier * 100)}%
                                </div>
                              )}
                              {(r.extraDiets?.length || 0) > 0 && (
                                <div>游戏内活体优先于死肉，先吃自产硬肉需限流活体投放。</div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Always-Visible Harvested-Crop Companion Plant Pairing */}
                    {activeSupplier && feedMatId && feedRequired > 0 && (() => {
                      const supPlant = activeSupplier.plant;
                      const supWildOnly = isWildOnlyPlant(supPlant.id);
                      const supCanPot = canPlantUseFlowerPot(supPlant);
                      const exactDomestic = feedRequired / activeSupplier.amountPerCycle;
                      const exactWild = supWildOnly
                        ? exactDomestic
                        : feedRequired / (activeSupplier.amountPerCycle * 0.25);
                      const currentPlantedSupply = summary.plantOutputs[feedMatId] || 0;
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
                          }).outputs.find((o) => o.materialId === feedMatId)?.amountPerCycle || 0
                        : 0;
                      const existingHasCustomRate =
                        Boolean(existingPlant) &&
                        existingPerPlantRate > 0 &&
                        Math.abs(existingPerPlantRate - activeSupplier.amountPerCycle) > 1e-4 &&
                        Math.abs(existingPerPlantRate - activeSupplier.amountPerCycle * 0.25) >
                          1e-4;
                      const exactExistingBoosted =
                        existingHasCustomRate && existingPerPlantRate > 0
                          ? feedRequired / existingPerPlantRate
                          : 0;

                      const harvestCompKey = `harvest:${r.instanceId}`;
                      if (hiddenCompanion[harvestCompKey]) {
                        return (
                          <div className="rounded-lg border border-oni-border/70 bg-oni-bg/50 px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 text-oni-text-muted truncate">
                              <Sprout className="w-3.5 h-3.5 text-oni-bio shrink-0" />
                              配套植物（已隐藏）
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleCompanionHidden(harvestCompKey)}
                              className="inline-flex items-center gap-1 px-2 py-1 min-h-[32px] rounded-md border border-oni-border bg-oni-surface text-xs font-medium text-oni-oxygen shrink-0"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              展开
                            </button>
                          </div>
                        );
                      }

                      return (
                        <div className="rounded-lg border border-oni-border bg-oni-bg/70 p-2.5 space-y-2 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5 text-oni-text-body min-w-0">
                              <Sprout className="w-3.5 h-3.5 text-oni-bio shrink-0" />
                              <span>
                                配套种植：耗{' '}
                                <strong className="text-oni-text-strong">
                                  {MATERIAL_MAP[feedMatId]?.name || feedMatId}
                                </strong>{' '}
                                <span className="font-mono text-oni-warm tabular-nums">
                                  {formatRate(feedRequired, feedMatId, timeUnit)}
                                </span>
                              </span>
                              {plantSuppliers.length === 1 && (
                                <span className="text-oni-bio font-semibold">
                                  ← {shortName(supPlant.name)}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleCompanionHidden(harvestCompKey)}
                              aria-label="隐藏配套植物模块"
                              className="inline-flex items-center gap-1 px-2 py-1 min-h-[30px] rounded-md border border-oni-border bg-oni-surface text-xs text-oni-text-muted shrink-0"
                            >
                              <EyeOff className="w-3 h-3" />
                              隐藏
                            </button>
                          </div>

                          {plantSuppliers.length > 1 && (
                            <ResponsiveSelect
                              mode="mobile"
                              title="选择配套产料植物"
                              value={supPlant.id}
                              options={plantSuppliers.map((sup) => ({
                                value: sup.plant.id,
                                label: `${shortName(sup.plant.name)} (${formatRate(
                                  sup.amountPerCycle,
                                  feedMatId,
                                  timeUnit,
                                )}/株)`,
                              }))}
                              onChange={(val) =>
                                setSelectedSupplierByCritter((prev) => ({
                                  ...prev,
                                  [r.instanceId]: val,
                                }))
                              }
                              className="w-full"
                            />
                          )}

                          <div className="text-xs font-mono tabular-nums text-oni-text-muted flex flex-wrap gap-x-2">
                            {supWildOnly ? (
                              <span>
                                仅野生需 <strong className="text-oni-power">{exactDomestic.toFixed(1)}</strong> 株 (建 {Math.ceil(exactDomestic)})
                              </span>
                            ) : (
                              <span>
                                培育 <strong className="text-oni-bio">{exactDomestic.toFixed(1)}</strong> 株 (建 {Math.ceil(exactDomestic)}) · 野生{' '}
                                <strong className="text-oni-oxygen">{exactWild.toFixed(1)}</strong> 株 (建 {Math.ceil(exactWild)})
                              </span>
                            )}
                            {currentPlantedSupply > 0 && (
                              <span className="text-oni-text-body">
                                · 已种产 {formatRate(currentPlantedSupply, feedMatId, timeUnit)}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-1.5 pt-1 border-t border-oni-border/60">
                            {supWildOnly ? (
                              <button
                                type="button"
                                onClick={() =>
                                  upsertMatchingPlant(supPlant.id, Math.ceil(exactDomestic), true)
                                }
                                className="px-2.5 py-1.5 rounded-md bg-oni-power/15 border border-oni-power/50 text-oni-power font-medium text-xs"
                              >
                                + 配齐野生 ({Math.ceil(exactDomestic)}株)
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
                                  className="px-2.5 py-1.5 rounded-md bg-oni-bio/15 border border-oni-bio/50 text-oni-bio font-medium text-xs"
                                >
                                  + 配齐培育 ({Math.ceil(exactDomestic)}株)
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
                                    className="px-2.5 py-1.5 rounded-md bg-oni-teal/15 border border-oni-teal/50 text-oni-teal font-medium text-xs"
                                  >
                                    + 花盆白嫖 ({Math.ceil(exactDomestic)}株)
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    upsertMatchingPlant(supPlant.id, Math.ceil(exactWild), true, {
                                      flowerPot: false,
                                    })
                                  }
                                  className="px-2.5 py-1.5 rounded-md bg-oni-oxygen/12 border border-oni-oxygen/45 text-oni-oxygen font-medium text-xs"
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
                                className="px-2.5 py-1.5 rounded-md bg-oni-power/15 border border-oni-power/50 text-oni-power font-medium text-xs"
                              >
                                按当前加成配平 ({Math.ceil(exactExistingBoosted)}株)
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Always-Visible Live-Grazing Companion Plant Pairing */}
                    {diet?.livePlant && (() => {
                      const liveSpec = resolveLivePlantSpec(diet.livePlant);
                      const reqDomExact = diet.livePlant.domesticPerCritter * r.count * mult;
                      const reqWildExact = diet.livePlant.wildPerCritter * r.count * mult;
                      const reqDom = Math.ceil(reqDomExact);
                      const reqWild = Math.ceil(reqWildExact);
                      const liveWildOnly = liveSpec ? isWildOnlyPlant(liveSpec.id) : false;
                      const liveCanPot = liveSpec ? canPlantUseFlowerPot(liveSpec) : false;
                      const existingLive = liveSpec
                        ? plants.find((p) => p.plantId === liveSpec.id)
                        : undefined;
                      const existingLiveRates =
                        existingLive && liveSpec
                          ? computePlantEffectiveRates(liveSpec, {
                              ...existingLive,
                              spacedOutEnabled: enabledDlcs.includes('spaced_out'),
                            })
                          : null;
                      const hasCustomLiveSpeed =
                        Boolean(existingLiveRates) &&
                        existingLiveRates!.harvestFrequencyMultiplier > 0 &&
                        Math.abs(existingLiveRates!.harvestFrequencyMultiplier - 1) > 1e-4 &&
                        Math.abs(existingLiveRates!.harvestFrequencyMultiplier - 0.25) > 1e-4;
                      const reqBoosted =
                        hasCustomLiveSpeed && existingLiveRates
                          ? Math.ceil(reqDomExact / existingLiveRates.harvestFrequencyMultiplier)
                          : 0;

                      const liveCompKey = `live:${r.instanceId}`;
                      if (hiddenCompanion[liveCompKey]) {
                        return (
                          <div className="rounded-lg border border-oni-border/70 bg-oni-bg/50 px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 text-oni-text-muted truncate">
                              <Sprout className="w-3.5 h-3.5 text-oni-bio shrink-0" />
                              畜舍活体直啃：{diet.livePlant.plantName}（已隐藏）
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleCompanionHidden(liveCompKey)}
                              className="inline-flex items-center gap-1 px-2 py-1 min-h-[32px] rounded-md border border-oni-border bg-oni-surface text-xs font-medium text-oni-oxygen shrink-0"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              展开
                            </button>
                          </div>
                        );
                      }

                      return (
                        <div className="rounded-lg border border-oni-border bg-oni-bg/70 p-2.5 space-y-2 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="inline-flex items-center gap-1 text-oni-bio font-semibold min-w-0 truncate">
                              <Sprout className="w-3.5 h-3.5 shrink-0" />
                              畜舍活体直啃：{diet.livePlant.plantName}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <div className="inline-flex rounded-md border border-oni-border bg-oni-surface p-0.5 text-xs">
                                <button
                                  type="button"
                                  onClick={() => patchR({ plantMode: 'domestic' })}
                                  className={`px-2 py-0.5 rounded-xs ${
                                    (r.plantMode || 'domestic') === 'domestic'
                                      ? 'bg-oni-bio/20 text-oni-bio font-semibold'
                                      : 'text-oni-text-muted'
                                  }`}
                                >
                                  培育
                                </button>
                                <button
                                  type="button"
                                  onClick={() => patchR({ plantMode: 'wild' })}
                                  className={`px-2 py-0.5 rounded-xs ${
                                    r.plantMode === 'wild'
                                      ? 'bg-oni-oxygen/20 text-oni-oxygen font-semibold'
                                      : 'text-oni-text-muted'
                                  }`}
                                >
                                  野生
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => toggleCompanionHidden(liveCompKey)}
                                aria-label="隐藏活体直啃配套植物模块"
                                className="inline-flex items-center gap-1 px-2 py-1 min-h-[28px] rounded-md border border-oni-border bg-oni-surface text-xs text-oni-text-muted"
                              >
                                <EyeOff className="w-3 h-3" />
                                隐藏
                              </button>
                            </div>
                          </div>

                          <div className="text-xs font-mono tabular-nums text-oni-text-muted">
                            培育需 <strong className="text-oni-bio">{reqDomExact.toFixed(1)}</strong> 株 (建 {reqDom}) · 野生需{' '}
                            <strong className="text-oni-oxygen">{reqWildExact.toFixed(1)}</strong> 株 (建 {reqWild})
                            {existingLive && ` · 已配 ${existingLive.count} 株`}
                          </div>

                          {liveSpec && (
                            <div className="flex flex-wrap gap-1.5 pt-1 border-t border-oni-border/60">
                              {liveWildOnly ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    upsertMatchingPlant(liveSpec.id, reqWild, true);
                                    patchR({ plantMode: 'wild' });
                                  }}
                                  className="px-2.5 py-1.5 rounded-md bg-oni-power/15 border border-oni-power/50 text-oni-power font-medium text-xs"
                                >
                                  + 配齐野生 ({reqWild}株)
                                </button>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      upsertMatchingPlant(liveSpec.id, reqDom, false, {
                                        flowerPot: false,
                                      });
                                      patchR({ plantMode: 'domestic' });
                                    }}
                                    className="px-2.5 py-1.5 rounded-md bg-oni-bio/15 border border-oni-bio/50 text-oni-bio font-medium text-xs"
                                  >
                                    + 配齐培育 ({reqDom}株)
                                  </button>
                                  {liveCanPot && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        upsertMatchingPlant(liveSpec.id, reqDom, false, {
                                          flowerPot: true,
                                        });
                                        patchR({ plantMode: 'domestic' });
                                      }}
                                      className="px-2.5 py-1.5 rounded-md bg-oni-teal/15 border border-oni-teal/50 text-oni-teal font-medium text-xs"
                                    >
                                      + 花盆白嫖 ({reqDom}株)
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      upsertMatchingPlant(liveSpec.id, reqWild, true, {
                                        flowerPot: false,
                                      });
                                      patchR({ plantMode: 'wild' });
                                    }}
                                    className="px-2.5 py-1.5 rounded-md bg-oni-oxygen/12 border border-oni-oxygen/45 text-oni-oxygen font-medium text-xs"
                                  >
                                    + 野生零肥 ({reqWild}株)
                                  </button>
                                </>
                              )}
                              {hasCustomLiveSpeed && reqBoosted > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    upsertMatchingPlant(liveSpec.id, reqBoosted, false, {
                                      keepExistingBoosts: true,
                                    });
                                    patchR({
                                      plantMode: existingLive?.wild ? 'wild' : 'domestic',
                                    });
                                  }}
                                  className="px-2.5 py-1.5 rounded-md bg-oni-power/15 border border-oni-power/50 text-oni-power font-medium text-xs"
                                >
                                  按当前加成配平 ({reqBoosted}株)
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Quick Output Metrics */}
                    <div className="text-xs font-mono tabular-nums text-oni-text-muted flex flex-wrap gap-x-3 gap-y-1">
                      {resolvedSlots.map((slot) => {
                        if (!slot.diet || slot.effectiveScale <= 1e-6) return null;
                        const activeSlotsCount = resolvedSlots.filter(
                          (x) => x.effectiveScale > 1e-6,
                        ).length;
                        const pctTag =
                          activeSlotsCount > 1 ? `(${Math.round(slot.share * 100)}%)` : '';
                        if (slot.diet.input) {
                          return (
                            <span
                              key={`mrdin-${slot.dietId}`}
                              className={
                                slot.isPrimary
                                  ? 'text-oni-heat font-medium'
                                  : 'text-oni-oxygen font-medium'
                              }
                            >
                              -耗 {MATERIAL_MAP[slot.diet.input.materialId]?.name || slot.diet.input.materialId}
                              {pctTag}{' '}
                              {formatRate(
                                slot.diet.input.amountPerCycle * slot.effectiveScale,
                                slot.diet.input.materialId,
                                timeUnit,
                              )}
                            </span>
                          );
                        }
                        if (slot.diet.livePrey) {
                          const preyId = resolvePreferredPreyCritterId(
                            slot.diet.livePrey,
                            slot.preferredPreyCritterId,
                          );
                          const pSpec = CRITTER_MAP[preyId];
                          const heads =
                            getRequiredLivePreyHeadsPerPredatorUnit(
                              slot.diet.livePrey,
                              preyId,
                            ) * slot.effectiveScale;
                          return (
                            <span
                              key={`mrdprey-${slot.dietId}`}
                              className="text-oni-power font-medium"
                            >
                              -捕食 {pSpec ? shortName(pSpec.name) : preyId}
                              {pctTag} {heads.toFixed(2)}只/c
                            </span>
                          );
                        }
                        if (slot.diet.livePlant) {
                          return (
                            <span
                              key={`mrdlp-${slot.dietId}`}
                              className="text-oni-heat/90 font-medium"
                            >
                              -啃 {slot.diet.livePlant.plantName}
                              {pctTag}{' '}
                              {(
                                (r.plantMode === 'wild'
                                  ? slot.diet.livePlant.wildPerCritter
                                  : slot.diet.livePlant.domesticPerCritter) *
                                slot.effectiveScale
                              ).toFixed(1)}{' '}
                              株({r.plantMode === 'wild' ? '野' : '培'})
                            </span>
                          );
                        }
                        return null;
                      })}
                      {metrics.canLayEggs && metrics.eggMode === 'hatch_live_prey' && (
                        <>
                          <span className="text-oni-power font-medium">
                            +活体饲料 {metrics.livePreyHeadsPerCycle.toFixed(2)}只/c
                            {metrics.livePreyEggBufferCount > 0.05
                              ? ` (孵蛋≈${metrics.livePreyEggBufferCount.toFixed(1)}枚)`
                              : ''}
                          </span>
                          {preySupply && preySupply.overflowMeatKgPerCycle > 1e-6 && (
                            <span className="text-oni-oxygen">
                              +溢出饿死肉{' '}
                              {formatRate(
                                preySupply.overflowMeatKgPerCycle,
                                preySupply.overflowMeatMaterialId,
                                timeUnit,
                              )}
                            </span>
                          )}
                          {metrics.replacementMeatKgPerCycle > 1e-6 && (
                            <span className="text-oni-text-body">
                              +老死肉{' '}
                              {formatRate(
                                metrics.replacementMeatKgPerCycle,
                                metrics.meatMaterialId,
                                timeUnit,
                              )}
                            </span>
                          )}
                        </>
                      )}
                      {metrics.canLayEggs &&
                        metrics.eggMode !== 'hatch_live_prey' &&
                        metrics.meatKgPerCycle > 0 && (
                        <span className="text-oni-power">
                          +{MATERIAL_MAP[metrics.meatMaterialId]?.name || '肉'}{' '}
                          {formatRate(metrics.meatKgPerCycle, metrics.meatMaterialId, timeUnit)}
                        </span>
                      )}
                      {metrics.canLayEggs && metrics.rawEggKgPerCycle > 0 && (
                        <span className="text-oni-bio">
                          +生蛋 {formatRate(metrics.rawEggKgPerCycle, 'raw_egg', timeUnit)}
                        </span>
                      )}
                      {procRes.extraInputs.map((inp, idx) => (
                        <span key={`ein-${idx}`} className="text-oni-warm">
                          -加工耗 {MATERIAL_MAP[inp.materialId]?.name || inp.materialId}{' '}
                          {formatRate(inp.amountPerCycle, inp.materialId, timeUnit)}
                        </span>
                      ))}
                      {procRes.finalOutputs.map((out, idx) => (
                        <span
                          key={`out-${idx}`}
                          className={out.fromProcessor ? 'text-oni-oxygen' : 'text-oni-bio'}
                        >
                          +{out.fromProcessor ? '加工产 ' : ''}
                          {MATERIAL_MAP[out.materialId]?.name || out.materialId}{' '}
                          {formatRate(out.amountPerCycle, out.materialId, timeUnit)}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Plants */}
      {subTab === 'plants' && (
        <div className="space-y-3">
          <div className="rounded-xl border border-oni-border bg-oni-surface p-3 flex items-center gap-2">
            <EntityPicker
              mode="mobile"
              options={plantOptions}
              value={effectivePlantId}
              onChange={setSelectedPlantId}
              title="选择种植植物"
              searchPlaceholder="搜巨钳蚌、冰霜小麦、乔木树、胡椒藤..."
              className="flex-1 min-w-0"
            />
            <button
              type="button"
              onClick={handleAddPlant}
              className="min-h-[44px] px-3.5 rounded-lg bg-oni-oxygen text-oni-on-accent text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1"
            >
              <Plus className="w-4 h-4" />
              加植物
            </button>
          </div>

          {summary.hasExuberantGerms && (
            <div className="rounded-xl border border-oni-power/40 bg-oni-power/10 px-3 py-2 text-xs text-oni-power flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                含「旺盛」变异植物：每次收获额外产出 4 kg 腐烂物，且作物附带 10,000 食物中毒病菌，建议经烹饪/氯气消毒后食用。
              </span>
            </div>
          )}

          {plants.length === 0 ? (
            <div className="rounded-xl border border-dashed border-oni-border bg-oni-surface p-6 text-center text-xs text-oni-text-subtle">
              暂无种植植物，可从上方添加或在动物卡片里点击「+ 配齐培育 / 花盆 / 野生」。
            </div>
          ) : (
            <div className="space-y-2.5">
              {plants.map((p) => {
                const spec = WIKI_PLANT_MAP[p.plantId];
                if (!spec) return null;
                const disp = getPlantDisplay(spec);
                const spacedOutEnabled = enabledDlcs.includes('spaced_out');
                const rates = computePlantEffectiveRates(spec, {
                  ...p,
                  spacedOutEnabled,
                });
                const rawKcalPerCycle = rates.outputs.reduce(
                  (sum, out) =>
                    sum +
                    (SHARED_CATALOG.foodEnergyByMaterial?.[out.materialId]?.kcalPerUnit || 0) *
                      out.amountPerCycle,
                  0,
                );
                const patchP = (patch: Partial<PlantEntry>) =>
                  onChangePlants(
                    plants.map((x) => (x.instanceId === p.instanceId ? { ...x, ...patch } : x)),
                  );

                // Reverse Plant -> Critter feed capacity
                const feedable: Array<{
                  critterId: string;
                  critterName: string;
                  dietId: string;
                  isAquatic: boolean;
                  isLive: boolean;
                  supportedCount: number;
                }> = [];
                const seen = new Set<string>();
                for (const lg of crittersByLivePlantId.get(p.plantId) || []) {
                  const supported =
                    (p.count * rates.harvestFrequencyMultiplier) / lg.domesticPerCritter;
                  if (supported > 0.05) {
                    const k = `${lg.critterId}:${lg.dietId}`;
                    if (!seen.has(k)) {
                      seen.add(k);
                      feedable.push({
                        critterId: lg.critterId,
                        critterName: lg.critterName,
                        dietId: lg.dietId,
                        isAquatic: lg.isAquatic,
                        isLive: true,
                        supportedCount: supported,
                      });
                    }
                  }
                }
                for (const out of rates.outputs) {
                  for (const cf of crittersByFeedMaterial.get(out.materialId) || []) {
                    const supported = out.amountPerCycle / cf.amountPerCycle;
                    if (supported > 0.05) {
                      const k = `${cf.critterId}:${cf.dietId}`;
                      if (!seen.has(k)) {
                        seen.add(k);
                        feedable.push({
                          critterId: cf.critterId,
                          critterName: cf.critterName,
                          dietId: cf.dietId,
                          isAquatic: cf.isAquatic,
                          isLive: false,
                          supportedCount: supported,
                        });
                      }
                    }
                  }
                }
                feedable.sort((a, b) => b.supportedCount - a.supportedCount);

                return (
                  <div
                    key={p.instanceId}
                    className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <EntityIcon
                        category="plant"
                        entityId={p.plantId}
                        iconKey={spec.iconKey}
                        name={disp.name}
                        accentColor={disp.dlcColor}
                        size={44}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-oni-text-strong">{disp.name}</div>
                        <div className="text-xs text-oni-text-subtle mt-0.5">{disp.purpose}</div>
                      </div>
                      <NumericInput
                        min={1}
                        max={500}
                        defaultValue={1}
                        value={p.count}
                        onChange={(val) => patchP({ count: val })}
                        ariaLabel={`${disp.name}株数`}
                        className="w-14 h-9 rounded-lg border border-oni-border bg-oni-bg px-2 font-mono text-sm font-bold text-center text-oni-text-strong tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onChangePlants(plants.filter((x) => x.instanceId !== p.instanceId))
                        }
                        aria-label={`移除${disp.name}`}
                        className="p-2 text-oni-text-subtle active:text-oni-heat"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {showEnvSpecs && (
                      <EnvSpecLine
                        spec={getEffectivePlantEnvSpec(p.plantId, p.mutation, spacedOutEnabled)}
                        compact
                      />
                    )}

                    <PlantMutationSelector
                      mode="mobile"
                      plantId={p.plantId}
                      mutation={p.mutation}
                      enabledDlcs={enabledDlcs}
                      onChange={(nextMutation) => patchP({ mutation: nextMutation })}
                      className="w-full"
                    />

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {rates.wildOnly ? (
                        <span className="text-xs font-medium text-oni-power">
                          仅野生采集 · 零肥零水
                        </span>
                      ) : (
                        <div className="inline-flex rounded-lg border border-oni-border bg-oni-bg p-0.5 text-xs">
                          <button
                            type="button"
                            onClick={() => patchP({ wild: false, flowerPot: false })}
                            className={`px-2.5 py-1 rounded-md font-medium ${
                              !rates.effectiveWild && !rates.effectiveFlowerPot
                                ? 'bg-oni-bio/20 text-oni-bio'
                                : 'text-oni-text-muted'
                            }`}
                          >
                            培育
                          </button>
                          {rates.canFlowerPot && (
                            <button
                              type="button"
                              onClick={() => patchP({ wild: false, flowerPot: true })}
                              className={`px-2.5 py-1 rounded-md font-medium ${
                                rates.effectiveFlowerPot
                                  ? 'bg-oni-teal/20 text-oni-teal'
                                  : 'text-oni-text-muted'
                              }`}
                            >
                              花盆白嫖
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              patchP({ wild: true, flowerPot: false, farmerTouch: false })
                            }
                            className={`px-2.5 py-1 rounded-md font-medium ${
                              rates.effectiveWild
                                ? 'bg-oni-oxygen/20 text-oni-oxygen'
                                : 'text-oni-text-muted'
                            }`}
                          >
                            野生25%
                          </button>
                        </div>
                      )}
                      {!rates.effectiveWild && (
                        <button
                          type="button"
                          onClick={() => patchP({ farmerTouch: !rates.effectiveFarmerTouch })}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium ${
                            rates.effectiveFarmerTouch
                              ? 'border-oni-power bg-oni-power/12 text-oni-power'
                              : 'border-oni-border bg-oni-bg text-oni-text-muted'
                          }`}
                        >
                          微肥+100%
                        </button>
                      )}
                    </div>

                    <ResponsiveSelect
                      mode="mobile"
                      title="授粉加速"
                      value={rates.critterBoost}
                      options={PLANT_CRITTER_BOOST_OPTIONS.map((o) => ({
                        value: o.id,
                        label: o.shortLabel,
                      }))}
                      onChange={(v) => patchP({ critterBoost: v as PlantCritterBoost })}
                      className="w-full"
                    />

                    {/* Plant I/O Readout */}
                    <div className="text-xs font-mono tabular-nums flex flex-wrap gap-x-3 gap-y-1">
                      {rates.wildOnly ? (
                        <span className="text-oni-power">仅野生采集 · 零肥零水</span>
                      ) : rates.effectiveWild ? (
                        <span className="text-oni-oxygen">野生零肥无肥料/灌溉消耗</span>
                      ) : (
                        rates.inputs.map((inp) => (
                          <span key={inp.materialId} className="text-oni-warm">
                            -耗 {MATERIAL_MAP[inp.materialId]?.name || inp.materialId}{' '}
                            {formatRate(inp.amountPerCycle, inp.materialId, timeUnit)}
                          </span>
                        ))
                      )}
                      {rates.outputs.map((out) => (
                        <span key={out.materialId} className="text-oni-bio">
                          +产 {MATERIAL_MAP[out.materialId]?.name || out.materialId}{' '}
                          {formatRate(out.amountPerCycle, out.materialId, timeUnit)}
                        </span>
                      ))}
                      {rates.effectiveGrowthCycles !== undefined && (
                        <span className="text-oni-text-subtle">
                          周期 {Number(rates.effectiveGrowthCycles.toFixed(2))}
                        </span>
                      )}
                      {rawKcalPerCycle > 0 && (
                        <span className="text-oni-bio">
                          生食 {Math.round(rawKcalPerCycle).toLocaleString()} 千卡/周期
                        </span>
                      )}
                    </div>

                    {/* Predatory Plant Live-Prey Pairing (e.g. Lura Plant -> Gnit, with hide/expand) */}
                    {spec.livePrey && (() => {
                      const lp = spec.livePrey;
                      const plantPreyKey = `plantPrey:${p.instanceId}`;
                      const chosenPreyId = resolvePreferredPreyCritterId(
                        lp,
                        p.preferredPreyCritterId,
                      );
                      const preySpec = CRITTER_MAP[chosenPreyId];
                      const compatiblePrey = lp.compatiblePreyIds
                        .map((id) => CRITTER_MAP[id])
                        .filter(
                          (x): x is NonNullable<typeof x> =>
                            Boolean(x) &&
                            (enabledDlcs.includes(x.dlc) || x.id === chosenPreyId),
                        );
                      const loopRow = summary.livePredationLoops.find(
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

                      if (hiddenCompanion[plantPreyKey]) {
                        return (
                          <div className="rounded-lg border border-oni-power/35 bg-oni-power/5 px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 text-oni-text-muted truncate">
                              <Bug className="w-3.5 h-3.5 text-oni-power shrink-0" />
                              活体捕食配套：{preySpec ? shortName(preySpec.name) : chosenPreyId}（已隐藏）
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleCompanionHidden(plantPreyKey)}
                              className="inline-flex items-center gap-1 px-2 py-1 min-h-[32px] rounded-md border border-oni-border bg-oni-surface text-xs font-medium text-oni-oxygen shrink-0"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              展开
                            </button>
                          </div>
                        );
                      }

                      return (
                        <div className="rounded-lg border border-oni-power/40 bg-oni-power/5 p-2.5 space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-oni-power">
                              活体猎物配套（需 {reqHeads.toFixed(2)} 只/c）
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleCompanionHidden(plantPreyKey)}
                              aria-label="隐藏植物活体捕食配套"
                              className="inline-flex items-center gap-1 px-2 py-0.5 min-h-[28px] rounded-md border border-oni-border bg-oni-surface text-xs text-oni-text-muted shrink-0"
                            >
                              <EyeOff className="w-3 h-3" />
                              隐藏
                            </button>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={chosenPreyId}
                              onChange={(e) =>
                                patchP({ preferredPreyCritterId: e.target.value })
                              }
                              aria-label="选择捕食植物活体猎物"
                              className="h-8 rounded-md border border-oni-border bg-oni-bg px-2 text-xs text-oni-power max-w-full"
                            >
                              {compatiblePrey.map((pc) => (
                                <option key={pc.id} value={pc.id}>
                                  {shortName(pc.name)}
                                </option>
                              ))}
                            </select>
                            <span
                              className={`font-mono tabular-nums ${
                                satisfied ? 'text-oni-bio' : 'text-oni-heat'
                              }`}
                            >
                              已供 {suppliedHeads.toFixed(2)} 只/c
                              {satisfied ? ' (已满足)' : ` (缺 ${deficitHeads.toFixed(2)})`}
                            </span>
                          </div>
                          {totalBreeders > 0 && (
                            <button
                              type="button"
                              onClick={() => upsertLivePreyRanch(chosenPreyId, reqHeads)}
                              className="px-2.5 py-1.5 rounded-md bg-oni-power/15 border border-oni-power/50 text-oni-power font-medium text-xs"
                            >
                              + 一键补足 {totalBreeders} 只
                              {preySpec ? shortName(preySpec.name) : chosenPreyId}
                            </button>
                          )}
                        </div>
                      );
                    })()}

                    {/* Reverse Plant -> Critter 1-Click Pairing (with manual hide/expand) */}
                    {feedable.length > 0 && (() => {
                      const plantCompKey = `plant:${p.instanceId}`;
                      if (hiddenCompanion[plantCompKey]) {
                        return (
                          <div className="rounded-lg border border-oni-border/70 bg-oni-bg/50 px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 text-oni-text-muted truncate">
                              <Bug className="w-3.5 h-3.5 text-oni-power shrink-0" />
                              配套动物供养（已隐藏）
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleCompanionHidden(plantCompKey)}
                              className="inline-flex items-center gap-1 px-2 py-1 min-h-[32px] rounded-md border border-oni-border bg-oni-surface text-xs font-medium text-oni-oxygen shrink-0"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              展开
                            </button>
                          </div>
                        );
                      }
                      return (
                        <div className="rounded-lg border border-oni-border/70 bg-oni-bg/60 p-2 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-xs text-oni-text-subtle">
                              可稳定供养（一键配动物）：
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleCompanionHidden(plantCompKey)}
                              aria-label="隐藏配套动物模块"
                              className="inline-flex items-center gap-1 px-2 py-0.5 min-h-[28px] rounded-md border border-oni-border bg-oni-surface text-xs text-oni-text-muted shrink-0"
                            >
                              <EyeOff className="w-3 h-3" />
                              隐藏
                            </button>
                          </div>
                          <div className="divide-y divide-oni-border/60">
                            {feedable.slice(0, 6).map((item) => {
                              const wholeCount = Math.floor(item.supportedCount);
                              const canFullOne = wholeCount >= 1;
                              const assignCount = canFullOne ? wholeCount : 1;
                              return (
                                <div
                                  key={`${item.critterId}-${item.dietId}`}
                                  className="flex items-center justify-between gap-2 py-1.5 first:pt-0.5 last:pb-0"
                                >
                                  <div className="min-w-0 flex items-center gap-1.5 flex-wrap text-oni-text-body">
                                    <span className="font-semibold text-oni-text-strong">
                                      {item.critterName}
                                    </span>
                                    {item.isLive && (
                                      <span className="text-oni-power">· 啃活体</span>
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
                                        item.critterId,
                                        item.dietId,
                                        assignCount,
                                        item.isAquatic,
                                        rates.effectiveWild ? 'wild' : 'domestic',
                                      )
                                    }
                                    className={`px-2.5 py-1 min-h-[32px] rounded-md border text-xs font-medium whitespace-nowrap shrink-0 ${
                                      canFullOne
                                        ? 'border-oni-bio/40 bg-oni-bio/10 text-oni-bio'
                                        : 'border-oni-border bg-oni-surface text-oni-text-muted'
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
      )}

      {/* TAB 3: Summary, Basic Supply, Food Processing, Loops & Reverse Calculator */}
      {subTab === 'summary' && (
        <div className="space-y-3">
          {/* 3-Column KPI Grid matching Desktop RanchingModule */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-oni-border bg-oni-surface p-2.5">
              <div className="text-xs text-oni-text-subtle">畜舍与产蛋</div>
              <div className="text-base font-mono font-bold text-oni-oxygen tabular-nums mt-0.5">
                {summary.totalStables96} 间
              </div>
              <div className="text-xs font-mono text-oni-text-subtle tabular-nums">
                {summary.totalCritters}只 · {summary.totalEggs.toFixed(1)}蛋
              </div>
            </div>
            <div className="rounded-xl border border-oni-border bg-oni-surface p-2.5">
              <div className="text-xs text-oni-text-subtle">种植总株数</div>
              <div className="text-base font-mono font-bold text-oni-bio tabular-nums mt-0.5">
                {summary.totalPlants} 株
              </div>
              <div className="text-xs font-mono text-oni-text-subtle tabular-nums">
                培{summary.totalDomesticPlants} · 野{summary.totalWildPlants}
              </div>
            </div>
            <div className="rounded-xl border border-oni-border bg-oni-surface p-2.5">
              <div className="text-xs text-oni-text-subtle">基础可供给</div>
              <div className="text-base font-mono font-bold text-oni-power tabular-nums mt-0.5">
                {summary.estimatedDuplicantsFed.toFixed(1)} 人
              </div>
              <div className="text-xs text-oni-text-subtle">烤肉串/煎蛋</div>
            </div>
          </div>

          {/* Downstream Food Processing Recipes Panel */}
          {(ranches.length > 0 || plants.length > 0) && (
            <FoodProcessingPanel
              enabledDlcs={enabledDlcs}
              availableMaterials={summary.totalProducedByMaterial}
              onQuickAddPlant={(plantId, count, wild) => upsertMatchingPlant(plantId, count, wild)}
              contextLabel="当前混养群"
            />
          )}

          {/* Co-Cultivation Loop Verification */}
          {(summary.sharedLoops.length > 0 ||
            summary.livePlants.length > 0 ||
            summary.livePredationLoops.length > 0 ||
            summary.missingPlantSupplies.length > 0) && (
            <section className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-2.5">
              <h3 className="text-sm font-bold text-oni-text-strong flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-oni-bio" />
                动植物混养供需闭环核对
              </h3>

              {summary.sharedLoops.length > 0 && (
                <div className="divide-y divide-oni-border/60 text-xs">
                  {summary.sharedLoops.map((loop) => {
                    const matName = MATERIAL_MAP[loop.materialId]?.name || loop.materialId;
                    const deficit = loop.net < -1e-3;
                    const deficitPlants =
                      deficit && loop.suggestedPlant
                        ? Math.ceil(Math.abs(loop.net) / loop.suggestedPlant.amountPerCycle)
                        : 0;
                    return (
                      <div key={loop.materialId} className="py-2 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-oni-text-strong">
                            {matName}{' '}
                            <span className="text-xs font-normal text-oni-text-subtle">
                              ({loop.directionLabel})
                            </span>
                          </span>
                          <span
                            className={`font-mono font-semibold tabular-nums ${
                              deficit ? 'text-oni-heat' : 'text-oni-bio'
                            }`}
                          >
                            {deficit
                              ? `缺 ${formatRate(Math.abs(loop.net), loop.materialId, timeUnit)}`
                              : '已闭环'}
                          </span>
                        </div>
                        {deficit && loop.suggestedPlant && deficitPlants > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              addDeltaMatchingPlant(loop.suggestedPlant!.plant.id, deficitPlants)
                            }
                            className="px-2.5 py-1 rounded-md border border-oni-bio/50 bg-oni-bio/12 text-oni-bio text-xs font-medium"
                          >
                            + 一键补足 {deficitPlants} 株{shortName(loop.suggestedPlant.plant.name)}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {summary.livePlants.length > 0 && (
                <div className="space-y-1.5 pt-1.5 border-t border-oni-border/60 text-xs">
                  {summary.livePlants.map((lp, idx) => (
                    <div
                      key={`${lp.critterName}-${lp.plantName}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-1.5"
                    >
                      <span className="text-oni-text-body">
                        <span className="text-oni-power font-semibold mr-1">啃活体 ·</span>
                        {lp.critterName} → {lp.plantName} ({lp.installedCount}/{lp.requiredCount}株)
                      </span>
                      {lp.plantId && lp.installedCount < lp.requiredCount && (
                        <button
                          type="button"
                          onClick={() =>
                            upsertMatchingPlant(
                              lp.plantId!,
                              lp.requiredCount,
                              lp.mode === 'wild',
                            )
                          }
                          className="px-2 py-1 rounded-md border border-oni-bio/50 bg-oni-bio/12 text-oni-bio text-xs font-medium"
                        >
                          + 配齐 {lp.requiredCount}株
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {summary.livePredationLoops.length > 0 && (
                <div className="space-y-1.5 pt-1.5 border-t border-oni-border/60 text-xs">
                  {summary.livePredationLoops.map((lp, idx) => (
                    <div
                      key={`${lp.predatorUid}-${lp.preyGroup}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-1.5"
                    >
                      <span className="text-oni-text-body">
                        <span className="text-oni-power font-semibold mr-1">活体捕食 ·</span>
                        {lp.predatorName} → {lp.preferredPreyName} ({lp.suppliedHeadsPerCycle.toFixed(2)}/
                        {lp.requiredHeadsPerCycle.toFixed(2)} 只/c)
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
                          className="px-2 py-1 rounded-md border border-oni-power/50 bg-oni-power/12 text-oni-power text-xs font-medium"
                        >
                          + 补足 {lp.preferredPreyName} ({lp.totalRecommendedBreeders}只)
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {summary.missingPlantSupplies.length > 0 && (
                <div className="space-y-2 pt-1.5 border-t border-oni-border/60 text-xs">
                  <div className="text-xs font-semibold text-oni-power">
                    未配齐的饲料植物（一键配齐）：
                  </div>
                  {summary.missingPlantSupplies.map((miss) => (
                    <div
                      key={miss.materialId}
                      className="rounded-lg border border-oni-border bg-oni-bg p-2 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-oni-text-strong">
                          缺 {MATERIAL_MAP[miss.materialId]?.name || miss.materialId} (
                          {formatRate(miss.requiredPerCycle, miss.materialId, timeUnit)})
                        </span>
                        <span className="text-oni-bio text-xs">
                          {shortName(miss.bestPlant.plant.name)}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            upsertMatchingPlant(miss.bestPlant.plant.id, miss.domesticCount, false)
                          }
                          className="px-2 py-1 rounded-md bg-oni-bio/15 border border-oni-bio/50 text-oni-bio font-medium text-xs"
                        >
                          + 培育 {miss.domesticCount}株
                        </button>
                        {canPlantUseFlowerPot(miss.bestPlant.plant) && (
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
                            className="px-2 py-1 rounded-md bg-oni-teal/15 border border-oni-teal/50 text-oni-teal font-medium text-xs"
                          >
                            + 花盆 {miss.domesticCount}株
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            upsertMatchingPlant(miss.bestPlant.plant.id, miss.wildCount, true)
                          }
                          className="px-2 py-1 rounded-md bg-oni-oxygen/12 border border-oni-oxygen/45 text-oni-oxygen font-medium text-xs"
                        >
                          + 野生 {miss.wildCount}株
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          <section className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-2.5">
            <h3 className="text-sm font-bold text-oni-heat">种养净消耗</h3>
            {summary.deficits.length === 0 ? (
              <div className="text-xs text-oni-text-subtle">暂无净消耗</div>
            ) : (
              <div className="divide-y divide-oni-border/60">
                {summary.deficits.map((row) => (
                  <div key={row.materialId} className="py-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <EntityIcon
                        category="material"
                        entityId={row.materialId}
                        iconKey={MATERIAL_MAP[row.materialId]?.iconKey}
                        name={MATERIAL_MAP[row.materialId]?.name || row.materialId}
                        size={28}
                      />
                      <span className="text-sm text-oni-text-strong truncate">
                        {MATERIAL_MAP[row.materialId]?.name || row.materialId}
                      </span>
                    </div>
                    <span className="text-sm font-mono font-bold text-oni-heat tabular-nums shrink-0">
                      -{formatRate(Math.abs(row.net), row.materialId, timeUnit)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-2.5">
            <h3 className="text-sm font-bold text-oni-bio">种养净产出</h3>
            {summary.surpluses.length === 0 ? (
              <div className="text-xs text-oni-text-subtle">暂无净产出</div>
            ) : (
              <div className="divide-y divide-oni-border/60">
                {summary.surpluses.map((row) => (
                  <div key={row.materialId} className="py-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <EntityIcon
                        category="material"
                        entityId={row.materialId}
                        iconKey={MATERIAL_MAP[row.materialId]?.iconKey}
                        name={MATERIAL_MAP[row.materialId]?.name || row.materialId}
                        size={28}
                      />
                      <span className="text-sm text-oni-text-strong truncate">
                        {MATERIAL_MAP[row.materialId]?.name || row.materialId}
                      </span>
                    </div>
                    <span className="text-sm font-mono font-bold text-oni-bio tabular-nums shrink-0">
                      +{formatRate(row.net, row.materialId, timeUnit)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
