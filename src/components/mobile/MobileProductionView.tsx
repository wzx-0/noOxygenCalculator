import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Bug,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Droplets,
  Eye,
  EyeOff,
  Flame,
  Gauge,
  GitBranch,
  LayoutGrid,
  Network,
  Package,
  Plus,
  Redo2,
  Sprout,
  Trash2,
  Truck,
  Undo2,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  ALL_GEYSER_MAP as GEYSER_MAP,
  ALL_MATERIAL_MAP as MATERIAL_MAP,
  getActiveBuildingMap,
  getActiveBuildings,
  getActiveGeysers,
  getActiveMaterials,
  getActiveProductionModules,
  getBuildingRecipeGroupInfo,
} from '../../data/activeCatalog';
import { CRITTERS, CRITTER_MAP } from '../../data/critters';
import { SUPPORT_TOOLS } from '../../data/dlcs';
import {
  getCritterEnvSpec,
  getEffectivePlantEnvSpec,
  isWildOnlyPlant,
} from '../../data/envSpecs';
import { calculateGeyserMetrics, createDefaultGeyserInstance } from '../../data/geysers';
import { MODULE_DOMAIN_META } from '../../data/modules';
import { EcoConverterSpec, WIKI_PLANTS, WIKI_PLANT_MAP } from '../../data/plants';
import { SHARED_CATALOG } from '../../data/sharedCatalog';
import type {
  AutoDutyBasis,
  BuildingEntry,
  ColonyModuleLink,
  DlcId,
  ExtraCritterDietSlot,
  FissureStageMode,
  GeyserInstance,
  IncubationBoostMode,
  ModuleCritterItem,
  ModuleDomain,
  ModulePlantItem,
  ModulePresetFlow,
  PlantCritterBoost,
  PresetFlowDirection,
  ProductionModuleTemplate,
  RanchEntry,
  ResolvedEggOutputMode,
  SeaquineMilkMode,
  StochasticYieldMode,
  TimeUnit,
  UserCustomModule,
} from '../../types/oni';
import {
  computeCritterMetabolismMult,
  computePlantLivePreyHeadsPerCycle,
  formatMassShort,
  formatRate,
  getCritterEffectivePreyKcal,
  getLivePreyExcessRatePerBreeder,
  getPlantLivePreySpawnerForCritter,
  getPlantSpawnedLivePreySpec,
  getRequiredLivePreyHeadsPerPredatorUnit,
  getSupportMultiplier,
  isStochasticBuilding,
  resolveBuildingEffectiveRecipe,
  resolvePreferredPreyCritterId,
} from '../../utils/calculations';
import {
  buildCrittersByFeedMaterial,
  buildCrittersByLivePlantId,
  buildPlantsByOutputMaterial,
  resolveLivePlantSpec,
} from '../../utils/calc/ecoIndexes';
import {
  getEggModeShortLabel,
  getHappinessBonusOptions,
  getSeaquineMilkModeLabel,
} from '../../utils/critterLifecycle';
import {
  getBuildingDisplay,
  getCritterDisplay,
  getGeyserDisplay,
  getPlantDisplay,
} from '../../utils/entityDisplay';
import {
  buildBuildingPickerOptions,
  buildCritterPickerOptions,
  buildGeyserPickerOptions,
  buildMaterialPickerOptions,
  buildPlantPickerOptions,
  buildWorkbenchPickerContext,
  resolveEffectivePickerValue,
  resolvePickerAddPlan,
} from '../../utils/entityPickerOptions';
import {
  appendBuildingRecipeSlot,
  getBuildingSlots,
  hasMultipleRecipeSlots,
  pickSmartNextRecipeId,
  scaleBuildingCountResolvingOverload,
} from '../../utils/recipeGrouping';
import {
  PLANT_CRITTER_BOOST_OPTIONS,
  canPlantUseFlowerPot,
  computePlantEffectiveRates,
} from '../../utils/plantGrowth';
import {
  type LinkModuleToColonyResult,
  makeUniqueInstanceId,
} from '../../utils/ledgerSanitizer';
import { useDisplayPrefs } from '../../utils/uiPrefs';
import {
  DEFAULT_PIPE_WIRE_FACTOR,
  MAX_UNLIMITED_PHASE_DUTY_PCT,
  MineProcessorPlan,
  PlasmaSmeltPlan,
  PresetUnitCandidate,
  PresetUnitKind,
  applyCoolingEquipmentToModule,
  applyMineProcessorPlanToModule,
  applyPlasmaSmeltingToModule,
  buildMissingLogisticsEntries,
  computeCustomModuleAnalysis,
  computeMineProcessorPlan,
  getMineProcessorKindForBuilding,
  createBlankCustomModule,
  createCustomModuleFromTemplate,
  displayToPresetAmount,
  duplicateCustomModule,
  findPresetFlowCandidates,
  formatAvgPowerW,
  formatDutyPct,
  getCustomModuleUnitCount,
  getPresetUnitLabel,
  isUnlimitedPhaseChangeRecipe,
  presetAmountToDisplay,
  resolveEffectiveAutoDutyBasis,
  resolveEffectiveAutoDutyMaterialId,
  roundDutyPctForInput,
} from '../../utils/workbenchCalc';
import { hasParallelStages } from '../../utils/calc/recipeResolver';
import { BuildingFuelSelector } from '../BuildingFuelSelector';
import { BuildingMultiRecipePanel } from '../BuildingMultiRecipePanel';
import { BuildingRecipeSelector } from '../BuildingRecipeSelector';
import { BuildingStagesToggle } from '../BuildingStagesToggle';
import { BuildingStochasticTable } from '../BuildingStochasticTable';
import { MineProcessorQuickBar } from '../MineProcessorQuickBar';
import { EntityIcon } from '../EntityIcon';
import { EntityPicker } from '../EntityPicker';
import { EnvSpecLine } from '../EnvSpecLine';
import { NumericInput } from '../NumericInput';
import { PlantMutationSelector } from '../PlantMutationSelector';
import { ResponsiveSelect, type ResponsiveSelectOption } from '../ResponsiveSelect';
import { ReverseBalancerPanel } from '../ReverseBalancerPanel';
import { StochasticYieldModeSwitch } from '../StochasticYieldModeSwitch';
import { MobileProductionBalanceTab } from './production/MobileProductionBalanceTab';

interface MobileProductionViewProps {
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
  stochasticYieldMode?: StochasticYieldMode;
  onChangeStochasticYieldMode?: (mode: StochasticYieldMode) => void;
  analyzedGeysers: GeyserInstance[];
  customModules: UserCustomModule[];
  activeCustomModuleId: string;
  onChangeCustomModules: (next: UserCustomModule[]) => void;
  onSelectCustomModule: (id: string) => void;
  canUndoModules?: boolean;
  canRedoModules?: boolean;
  onUndoModules?: () => void;
  onRedoModules?: () => void;
  contentPackVersion?: number;
  onImportModuleToColony: (
    entries: BuildingEntry[],
    requiredDlcs: DlcId[],
    extra?: { ranches?: RanchEntry[]; geysers?: GeyserInstance[] },
  ) => void;
  includedModules?: ColonyModuleLink[];
  onLinkModuleToColony?: (
    moduleId: string,
    requiredDlcs: DlcId[],
  ) => LinkModuleToColonyResult | null;
  onJumpToLedger?: () => void;
  onOpenModuleInGraph?: (moduleId: string) => void;
  linkedBlueprint?: { id: string; name: string; width: number; height: number } | null;
  onOpenBlueprint?: (blueprintId: string) => void;
}

const DOMAIN_META_MAP = Object.fromEntries(
  MODULE_DOMAIN_META.map((d) => [d.id, d]),
) as Record<ModuleDomain, (typeof MODULE_DOMAIN_META)[number]>;

export const MobileProductionView: React.FC<MobileProductionViewProps> = ({
  enabledDlcs,
  timeUnit,
  stochasticYieldMode = 'expected',
  onChangeStochasticYieldMode,
  analyzedGeysers,
  customModules,
  activeCustomModuleId,
  onChangeCustomModules,
  onSelectCustomModule,
  canUndoModules = false,
  canRedoModules = false,
  onUndoModules,
  onRedoModules,
  contentPackVersion = 0,
  onImportModuleToColony,
  includedModules = [],
  onLinkModuleToColony,
  onJumpToLedger,
  onOpenModuleInGraph,
  linkedBlueprint = null,
  onOpenBlueprint,
}) => {
  const {
    showEnvSpecs,
    showMachineDetails,
    hideTransportEstimator,
    setHideTransportEstimator,
    showFullIoAndBom,
    setShowFullIoAndBom,
  } = useDisplayPrefs();

  const [subTab, setSubTab] = useState<'units' | 'balance'>('units');
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [reverseOpen, setReverseOpen] = useState(false);
  const [templateFilter, setTemplateFilter] = useState<'all' | ModuleDomain>('all');
  const [pushedToast, setPushedToast] = useState<{ text: string; action?: 'ledger' } | null>(null);
  const [expandedAdv, setExpandedAdv] = useState<Record<string, boolean>>({});
  const [selectedSupplierByCritter, setSelectedSupplierByCritter] = useState<
    Record<string, string>
  >({});
  const [hiddenCompanion, setHiddenCompanion] = useState<Record<string, boolean>>({});
  const toggleCompanionHidden = (key: string) =>
    setHiddenCompanion((prev) => ({ ...prev, [key]: !prev[key] }));
  const [pipeWireFactor, setPipeWireFactor] = useState<number>(DEFAULT_PIPE_WIRE_FACTOR);
  const [hideCoolingCard, setHideCoolingCard] = useState<boolean>(false);

  const [addBuildingId, setAddBuildingId] = useState('electrolyzer');
  const [addCritterId, setAddCritterId] = useState('stone_hatch');
  const [addPlantId, setAddPlantId] = useState('plant_sleet_wheat');
  const [addGeyserChoice, setAddGeyserChoice] = useState('wiki:salt_water_geyser');
  const [presetSectionHidden, setPresetSectionHidden] = useState(true);
  const [presetFilterHidden, setPresetFilterHidden] = useState(false);
  const [addPresetDir, setAddPresetDir] = useState<PresetFlowDirection>('input');
  const [addPresetMatId, setAddPresetMatId] = useState('polluted_water');
  const [addPresetDisplayVal, setAddPresetDisplayVal] = useState<number>(600);
  const [selectedFilterPresetId, setSelectedFilterPresetId] = useState<string>('');
  const [presetFilterKind, setPresetFilterKind] = useState<'all' | PresetUnitKind>('all');
  const [presetFilterSearch, setPresetFilterSearch] = useState<string>('');

  const activeBuildings = useMemo(
    () => getActiveBuildings(enabledDlcs),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enabledDlcs, contentPackVersion],
  );
  const activeBuildingMap = useMemo(
    () => getActiveBuildingMap(enabledDlcs),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enabledDlcs, contentPackVersion],
  );
  const activeMaterials = useMemo(
    () => getActiveMaterials(enabledDlcs).filter((m) => enabledDlcs.includes(m.dlc)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enabledDlcs, contentPackVersion],
  );
  const activeGeysers = useMemo(
    () => getActiveGeysers(enabledDlcs),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enabledDlcs, contentPackVersion],
  );
  const activeTemplates = useMemo(
    () => getActiveProductionModules(enabledDlcs),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enabledDlcs, contentPackVersion],
  );
  const availableCritters = useMemo(
    () => CRITTERS.filter((c) => enabledDlcs.includes(c.dlc)),
    [enabledDlcs],
  );
  const availablePlants = useMemo(
    () => WIKI_PLANTS.filter((p) => enabledDlcs.includes(p.dlc)),
    [enabledDlcs],
  );

  const activeModule = useMemo(
    () => customModules.find((m) => m.id === activeCustomModuleId) || customModules[0],
    [customModules, activeCustomModuleId],
  );

  const analysis = useMemo(
    () =>
      activeModule
        ? computeCustomModuleAnalysis(activeModule, pipeWireFactor, enabledDlcs, stochasticYieldMode)
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeModule, pipeWireFactor, enabledDlcs, stochasticYieldMode, contentPackVersion],
  );

  const workbenchPickerContext = useMemo(
    () =>
      analysis && activeModule
        ? buildWorkbenchPickerContext({
            flows: analysis.allRows,
            presetFlows: activeModule.presetFlows,
            critters: activeModule.critters,
            plants: activeModule.plants,
            enabledDlcs,
          })
        : undefined,
    [analysis, activeModule, enabledDlcs],
  );

  const buildingOptions = useMemo(
    () => buildBuildingPickerOptions(activeBuildings, true, true, workbenchPickerContext),
    [activeBuildings, workbenchPickerContext],
  );
  const effectiveAddBuildingId = resolveEffectivePickerValue(
    addBuildingId,
    buildingOptions,
    activeBuildings[0]?.id || 'electrolyzer',
  );
  const materialOptions = useMemo(
    () => buildMaterialPickerOptions(activeMaterials),
    [activeMaterials],
  );
  const critterOptions = useMemo(
    () => buildCritterPickerOptions(availableCritters, workbenchPickerContext),
    [availableCritters, workbenchPickerContext],
  );
  const effectiveAddCritterId = resolveEffectivePickerValue(
    addCritterId,
    critterOptions,
    availableCritters[0]?.id || '',
  );
  const plantOptions = useMemo(
    () => buildPlantPickerOptions(availablePlants, workbenchPickerContext),
    [availablePlants, workbenchPickerContext],
  );
  const effectiveAddPlantId = resolveEffectivePickerValue(
    addPlantId,
    plantOptions,
    availablePlants[0]?.id || '',
  );
  const geyserOptions = useMemo(
    () => buildGeyserPickerOptions(activeGeysers, analyzedGeysers, true),
    [activeGeysers, analyzedGeysers],
  );

  const plantsByOutputMaterial = useMemo(
    () => buildPlantsByOutputMaterial(availablePlants),
    [availablePlants],
  );
  const crittersByFeedMaterial = useMemo(
    () => buildCrittersByFeedMaterial(availableCritters, enabledDlcs),
    [availableCritters, enabledDlcs],
  );
  const crittersByLivePlantId = useMemo(
    () => buildCrittersByLivePlantId(availableCritters, enabledDlcs),
    [availableCritters, enabledDlcs],
  );

  const moduleSuppliedMaterialIds = useMemo(() => {
    const s = new Set<string>();
    if (!analysis || !activeModule) return s;
    for (const row of analysis.allRows) {
      if (row.produced > 0.001) s.add(row.materialId);
    }
    for (const pf of activeModule.presetFlows || []) {
      if (pf.direction === 'input' && pf.amountPerCycle > 0) s.add(pf.materialId);
    }
    return s;
  }, [analysis, activeModule]);

  const spacedOutEnabled = enabledDlcs.includes('spaced_out');

  const modulePlantOutputs = useMemo(() => {
    const map: Record<string, number> = {};
    if (!activeModule) return map;
    for (const p of activeModule.plants) {
      const spec = WIKI_PLANT_MAP[p.plantId];
      if (!spec || p.count <= 0) continue;
      const rates = computePlantEffectiveRates(spec, {
        count: p.count,
        wild: p.wild,
        flowerPot: p.flowerPot,
        critterBoost: p.critterBoost,
        farmerTouch: p.farmerTouch,
        mutation: p.mutation,
        spacedOutEnabled,
      });
      for (const out of rates.outputs) {
        map[out.materialId] = (map[out.materialId] || 0) + out.amountPerCycle;
      }
    }
    return map;
  }, [activeModule, spacedOutEnabled]);

  const moduleProducedMaterials = useMemo(() => {
    const map: Record<string, number> = {};
    if (!analysis) return map;
    for (const row of analysis.allRows) {
      if (row.produced > 0) map[row.materialId] = row.produced;
    }
    for (const pf of activeModule?.presetFlows || []) {
      if (pf.direction === 'input' && pf.amountPerCycle > 0) {
        map[pf.materialId] = (map[pf.materialId] || 0) + pf.amountPerCycle;
      }
    }
    return map;
  }, [analysis, activeModule]);

  const effectiveAddPresetMatId = activeMaterials.some((m) => m.id === addPresetMatId)
    ? addPresetMatId
    : activeMaterials[0]?.id || 'water';
  const activePresetFlows = activeModule?.presetFlows || [];
  const activeFilterPreset: ModulePresetFlow | null = useMemo(() => {
    if (activePresetFlows.length === 0) return null;
    return (
      activePresetFlows.find((pf) => pf.id === selectedFilterPresetId) ||
      activePresetFlows[activePresetFlows.length - 1]
    );
  }, [activePresetFlows, selectedFilterPresetId]);

  const filterTargetDir: PresetFlowDirection = activeFilterPreset
    ? activeFilterPreset.direction
    : addPresetDir;
  const filterTargetMatId: string = activeFilterPreset
    ? activeFilterPreset.materialId
    : effectiveAddPresetMatId;
  const filterTargetAmountPerCycle: number = activeFilterPreset
    ? activeFilterPreset.amountPerCycle
    : displayToPresetAmount(addPresetDisplayVal, effectiveAddPresetMatId, timeUnit);

  const presetCandidatesAll = useMemo(
    () =>
      presetSectionHidden
        ? []
        : findPresetFlowCandidates(
            filterTargetDir,
            filterTargetMatId,
            filterTargetAmountPerCycle,
            enabledDlcs,
          ),
    [
      presetSectionHidden,
      filterTargetDir,
      filterTargetMatId,
      filterTargetAmountPerCycle,
      enabledDlcs,
    ],
  );

  const presetCandidateCounts = useMemo(() => {
    let building = 0;
    let critter = 0;
    let plant = 0;
    for (const c of presetCandidatesAll) {
      if (c.kind === 'building') building++;
      else if (c.kind === 'critter') critter++;
      else plant++;
    }
    return { all: presetCandidatesAll.length, building, critter, plant };
  }, [presetCandidatesAll]);

  const filteredPresetCandidates = useMemo(() => {
    const q = presetFilterSearch.trim().toLowerCase();
    return presetCandidatesAll.filter((c) => {
      if (presetFilterKind !== 'all' && c.kind !== presetFilterKind) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.subtitle.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q)
      );
    });
  }, [presetCandidatesAll, presetFilterKind, presetFilterSearch]);

  const basicFoodDupesFed = useMemo(() => {
    return (
      ((moduleProducedMaterials.meat || 0) * 2000 +
        (moduleProducedMaterials.pacu_fillet || 0) * 1600 +
        (moduleProducedMaterials.shellfish_meat || 0) * 1600 +
        (moduleProducedMaterials.prehistoric_pacu_fillet || 0) * ((4 * 2800) / 6) +
        (moduleProducedMaterials.tough_meat || 0) * ((3.2 * 5000) / 6) +
        (moduleProducedMaterials.squid_meat || 0) * 800 +
        (moduleProducedMaterials.raw_egg || 0) * 1600 +
        (moduleProducedMaterials.omelette || 0) * 2800) /
      1000
    );
  }, [moduleProducedMaterials]);

  const moduleSelectOptions = useMemo<ResponsiveSelectOption[]>(
    () =>
      customModules.map((m) => ({
        value: m.id,
        label: m.name,
        description: `${DOMAIN_META_MAP[m.domain]?.label || '模块'} · ${m.buildings.length}机 · ${m.critters.length}养 · ${m.plants.length}植 · ${m.geysers.length}泉`,
      })),
    [customModules],
  );

  const domainOptions = useMemo<ResponsiveSelectOption[]>(
    () => MODULE_DOMAIN_META.map((d) => ({ value: d.id, label: d.label })),
    [],
  );

  const currentModuleLink = useMemo(
    () => (activeModule ? includedModules.find((l) => l.moduleId === activeModule.id) : undefined),
    [includedModules, activeModule],
  );

  if (!activeModule || !analysis) return null;

  const flash = (msg: string, action?: 'ledger') => {
    setPushedToast({ text: msg, action });
    window.setTimeout(
      () => setPushedToast((cur) => (cur?.text === msg ? null : cur)),
      action ? 4000 : 2400,
    );
  };

  const patchActiveModule = (updater: (cur: UserCustomModule) => UserCustomModule) => {
    onChangeCustomModules(
      customModules.map((m) =>
        m.id === activeModule.id
          ? { ...updater(m), updatedAt: new Date().toISOString() }
          : m,
      ),
    );
  };

  const handleAddPresetFlow = () => {
    const matId = effectiveAddPresetMatId;
    if (!matId) return;
    const canonicalAmount = displayToPresetAmount(addPresetDisplayVal, matId, timeUnit);
    if (canonicalAmount <= 0) return;
    const newId = `pf-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    patchActiveModule((cur) => ({
      ...cur,
      presetFlows: [
        ...(cur.presetFlows || []),
        {
          id: newId,
          direction: addPresetDir,
          materialId: matId,
          amountPerCycle: canonicalAmount,
        },
      ],
    }));
    setSelectedFilterPresetId(newId);
    const matName = MATERIAL_MAP[matId]?.name || matId;
    flash(`已添加${addPresetDir === 'input' ? '预设输入' : '目标输出'}：${matName}`);
  };

  const handleAddPresetCandidate = (cand: PresetUnitCandidate) => {
    const ts = Date.now();
    const rand = Math.random().toString(36).slice(2, 5);
    if (cand.kind === 'building') {
      const recipe = activeBuildingMap[cand.id];
      if (!recipe) return;
      const basis: AutoDutyBasis = filterTargetDir === 'input' ? 'supply' : 'demand';
      patchActiveModule((cur) => ({
        ...cur,
        buildings: [
          ...cur.buildings,
          {
            instanceId: `ub-${ts}-${rand}`,
            buildingId: recipe.id,
            count: cand.suggestedCount,
            uptimePercent: Math.round(recipe.defaultUptime * 100),
            autoDutyFromFlow: true,
            autoDutyBasis: basis,
            autoDutyMaterialId: cand.isMultiIoForDirection ? filterTargetMatId : undefined,
            supportEnabled: false,
            supportStacks: 1,
          },
        ],
      }));
      flash(`已加入建筑：${recipe.name} ×${cand.suggestedCount}`);
      return;
    }
    if (cand.kind === 'critter') {
      const spec = CRITTER_MAP[cand.id];
      if (!spec) return;
      patchActiveModule((cur) => ({
        ...cur,
        critters: [
          ...cur.critters,
          {
            uid: `uc-${ts}-${rand}`,
            critterId: spec.id,
            dietId: cand.dietId || spec.diets[0]?.id || '',
            count: cand.suggestedCount,
            tameHappy: true,
            aquaticGroomed: spec.isAquatic,
            eggMode: 'hatch_meat',
          },
        ],
      }));
      flash(`已加入动物：${spec.name} ×${cand.suggestedCount}`);
      return;
    }
    const pSpec = WIKI_PLANT_MAP[cand.id];
    if (!pSpec) return;
    patchActiveModule((cur) => ({
      ...cur,
      plants: [
        ...cur.plants,
        {
          uid: `up-${ts}-${rand}`,
          plantId: pSpec.id,
          count: cand.suggestedCount,
          wild: Boolean(cand.wildOnly),
        },
      ],
    }));
    flash(`已加入植物：${pSpec.name} ×${cand.suggestedCount}`);
  };

  const upsertMatchingPlantInModule = (
    plantId: string,
    count: number,
    mode: { wild: boolean; flowerPot?: boolean; keepExistingBoosts?: boolean },
  ) => {
    const spec = WIKI_PLANT_MAP[plantId];
    if (!spec) return;
    const targetCount = Math.max(1, Math.ceil(count));
    const wildOnly = isWildOnlyPlant(plantId);
    const effectiveWild = wildOnly || mode.wild;
    const effectiveFlowerPot = !effectiveWild && Boolean(mode.flowerPot);

    patchActiveModule((cur) => {
      const existing = cur.plants.find((p) => p.plantId === plantId);
      if (existing) {
        return {
          ...cur,
          plants: cur.plants.map((p) =>
            p.uid === existing.uid
              ? mode.keepExistingBoosts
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
        };
      }
      return {
        ...cur,
        plants: [
          ...cur.plants,
          {
            uid: `up-match-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            plantId,
            count: targetCount,
            wild: effectiveWild,
            flowerPot: effectiveFlowerPot,
          },
        ],
      };
    });
    flash(`已配齐 ${spec.name.split('(')[0].trim()} ×${targetCount} 株`);
  };

  const upsertMatchingCritterInModule = (
    critterId: string,
    dietId: string,
    count: number,
    isAquatic: boolean,
    plantMode: 'domestic' | 'wild' = 'domestic',
  ) => {
    const spec = CRITTER_MAP[critterId];
    const targetCount = Math.max(1, Math.floor(count));
    patchActiveModule((cur) => {
      const existing = cur.critters.find(
        (c) => c.critterId === critterId && c.dietId === dietId,
      );
      if (existing) {
        return {
          ...cur,
          critters: cur.critters.map((c) =>
            c.uid === existing.uid ? { ...c, count: targetCount, plantMode } : c,
          ),
        };
      }
      return {
        ...cur,
        critters: [
          ...cur.critters,
          {
            uid: `uc-match-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            critterId,
            dietId,
            count: targetCount,
            tameHappy: true,
            aquaticGroomed: isAquatic,
            plantMode,
          },
        ],
      };
    });
    if (spec) flash(`已配齐 ${spec.name.split('(')[0].trim()} ×${targetCount} 只`);
  };

  const handleQuickAddPlantFromFood = (plantId: string, count: number, wild: boolean) => {
    const spec = WIKI_PLANT_MAP[plantId];
    if (!spec || count <= 0) return;
    patchActiveModule((cur) => {
      const idx = cur.plants.findIndex((p) => p.plantId === plantId && p.wild === wild);
      if (idx >= 0) {
        return {
          ...cur,
          plants: cur.plants.map((p, i) => (i === idx ? { ...p, count: p.count + count } : p)),
        };
      }
      return {
        ...cur,
        plants: [
          ...cur.plants,
          {
            uid: `up-food-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            plantId,
            count,
            wild,
          },
        ],
      };
    });
    flash(`已补种 ${spec.name.split('(')[0].trim()} +${count} 株`);
  };

  const handleCreateBlank = () => {
    const fresh = createBlankCustomModule('industrial', `新建模块 #${customModules.length + 1}`);
    onChangeCustomModules([fresh, ...customModules]);
    onSelectCustomModule(fresh.id);
    flash('已新建空白模块');
  };

  const handleDuplicate = () => {
    const dup = duplicateCustomModule(activeModule);
    onChangeCustomModules([dup, ...customModules]);
    onSelectCustomModule(dup.id);
    flash('已复制当前模块');
  };

  const handleDelete = () => {
    if (customModules.length <= 1) return;
    const next = customModules.filter((m) => m.id !== activeModule.id);
    onChangeCustomModules(next);
    onSelectCustomModule(next[0].id);
  };

  const handleLoadTemplate = (tpl: ProductionModuleTemplate) => {
    const created = createCustomModuleFromTemplate(tpl);
    onChangeCustomModules([created, ...customModules]);
    onSelectCustomModule(created.id);
    setTemplatesOpen(false);
    flash(`已导入模板「${tpl.name}」`);
  };

  const handlePushToColony = () => {
    if (onLinkModuleToColony) {
      const res = onLinkModuleToColony(activeModule.id, analysis.requiredDlcs);
      if (!res) return;
      if (res.status === 'already_linked') {
        flash(
          `「${activeModule.name}」已在总账中（×${Number(res.copies.toFixed(1))} 套），不会重复累加`,
          'ledger',
        );
      } else if (res.status === 'reenabled') {
        flash(
          `已重新启用「${activeModule.name}」并入总账（×${Number(res.copies.toFixed(1))} 套）`,
          'ledger',
        );
      } else {
        flash('已按模块关联并入总账（×1 套，含建筑/动植物/间歇泉）', 'ledger');
      }
      return;
    }

    const clonedBuildings = activeModule.buildings.map((b) => {
      const detail = analysis.buildingDetails[b.instanceId];
      const freshId = makeUniqueInstanceId('mb-imp');
      if (detail?.slotDetails && detail.slotDetails.length > 1 && b.extraRecipes && b.extraRecipes.length > 0) {
        const primarySlot = detail.slotDetails[0];
        return {
          ...b,
          instanceId: freshId,
          autoDutyFromFlow: false,
          uptimePercent: roundDutyPctForInput(primarySlot.effectiveDutyPct),
          extraRecipes: b.extraRecipes.map((slot, sIdx) => {
            const sd = detail.slotDetails?.[sIdx + 1];
            return {
              ...slot,
              autoDutyFromFlow: false,
              uptimePercent: sd ? roundDutyPctForInput(sd.effectiveDutyPct) : slot.uptimePercent,
            };
          }),
        };
      }
      return {
        ...b,
        instanceId: freshId,
        uptimePercent: detail?.autoDutyActive
          ? roundDutyPctForInput(detail.effectiveDutyPct)
          : b.uptimePercent,
      };
    });
    const ranches: RanchEntry[] = activeModule.critters.map((c) => ({
      instanceId: makeUniqueInstanceId('rm'),
      critterId: c.critterId,
      dietId: c.dietId,
      count: c.count,
      tameHappy: c.tameHappy,
      aquaticGroomed: c.aquaticGroomed,
      plantMode: 'domestic',
      eggMode: c.eggMode,
      incubationBoost: c.incubationBoost,
      seaquineMilkMode: c.seaquineMilkMode,
      happinessBonus: c.happinessBonus,
      processingOptions: c.processingOptions,
      preferredPreyCritterId: c.preferredPreyCritterId,
      extraDiets: c.extraDiets?.map((d) => ({ ...d })),
    }));
    const clonedGeysers: GeyserInstance[] = activeModule.geysers.map((g) => ({
      ...g,
      instanceId: makeUniqueInstanceId('gm'),
    }));
    onImportModuleToColony(clonedBuildings, analysis.requiredDlcs, {
      ranches,
      geysers: clonedGeysers,
    });
    flash('已并入当前基地总账', 'ledger');
  };

  const handleAddBuilding = () => {
    const plan = resolvePickerAddPlan(effectiveAddBuildingId, buildingOptions);
    const recipe = plan.entityId ? activeBuildingMap[plan.entityId] : undefined;
    if (!recipe) return;
    const align = plan.autoAlign;
    const entry: BuildingEntry = {
      instanceId: `mb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      buildingId: recipe.id,
      count: align?.suggestedCount ?? 1,
      uptimePercent: align?.suggestedUptimePercent ?? Math.round((recipe.defaultUptime || 1) * 100),
      ...(align?.autoDutyBasis
        ? {
            autoDutyFromFlow: true,
            autoDutyBasis: align.autoDutyBasis,
            ...(align.autoDutyMaterialId ? { autoDutyMaterialId: align.autoDutyMaterialId } : {}),
          }
        : {}),
      ...(plan.matchedFuelId || align?.matchedFuelId
        ? { selectedFuelId: plan.matchedFuelId || align?.matchedFuelId }
        : {}),
      supportEnabled: false,
      supportStacks: 1,
    };
    patchActiveModule((cur) => ({ ...cur, buildings: [...cur.buildings, entry] }));
  };

  const handleAddCritter = () => {
    const plan = resolvePickerAddPlan(effectiveAddCritterId, critterOptions);
    const spec =
      availableCritters.find((c) => c.id === plan.entityId) ||
      availableCritters[0] ||
      CRITTERS[0];
    if (!spec) return;
    const matchedDiet =
      plan.matchedDietId && spec.diets.some((d) => d.id === plan.matchedDietId)
        ? plan.matchedDietId
        : spec.diets[0]?.id || '';
    const defaultCount = Math.max(1, Math.min(8, Math.floor(96 / (spec.tilesPerCritter || 12))));
    const item: ModuleCritterItem = {
      uid: `mc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      critterId: spec.id,
      dietId: matchedDiet,
      count: plan.autoAlign?.suggestedCount ?? defaultCount,
      tameHappy: true,
      aquaticGroomed: spec.isAquatic,
      eggMode: 'hatch_meat',
      seaquineMilkMode: spec.id === 'seaquine' ? 'sustain_milk' : undefined,
    };
    patchActiveModule((cur) => ({ ...cur, critters: [...cur.critters, item] }));
  };

  const handleAddPlant = () => {
    const plan = resolvePickerAddPlan(effectiveAddPlantId, plantOptions);
    const spec =
      availablePlants.find((p) => p.id === plan.entityId) ||
      availablePlants[0] ||
      WIKI_PLANTS[0];
    if (!spec) return;
    const item: ModulePlantItem = {
      uid: `mp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      plantId: spec.id,
      count: plan.autoAlign?.suggestedCount ?? 4,
      wild: isWildOnlyPlant(spec.id),
    };
    patchActiveModule((cur) => ({ ...cur, plants: [...cur.plants, item] }));
  };

  const upsertLivePreyCritterInModule = (preyCritterId: string, neededHeadsPerCycle: number) => {
    if (neededHeadsPerCycle <= 1e-6) return;
    const plantSpawner = getPlantLivePreySpawnerForCritter(preyCritterId);
    if (plantSpawner) {
      const plantSpec = WIKI_PLANT_MAP[plantSpawner.plantId];
      const existingPlant =
        activeModule.plants.find((x) => x.plantId === plantSpawner.plantId && !x.wild) ||
        activeModule.plants.find((x) => x.plantId === plantSpawner.plantId);
      const perPlant = existingPlant
        ? computePlantLivePreyHeadsPerCycle(
            { ...existingPlant, count: 1 },
            enabledDlcs.includes('spaced_out'),
          )
        : plantSpawner.headsPerHarvest / plantSpawner.baseGrowthCycles;
      if (perPlant <= 1e-6) return;
      const targetCount = Math.max(1, Math.ceil(neededHeadsPerCycle / perPlant - 1e-6));
      const pName = plantSpec?.name.split('(')[0].trim() || plantSpawner.plantId;
      if (existingPlant) {
        patchActiveModule((cur) => ({
          ...cur,
          plants: cur.plants.map((x) =>
            x.uid === existingPlant.uid ? { ...x, count: Math.max(x.count, targetCount) } : x,
          ),
        }));
        flash(`已配齐 ${pName} ×${targetCount}（产活体猎物）`);
      } else {
        patchActiveModule((cur) => ({
          ...cur,
          plants: [
            ...cur.plants,
            {
              uid: `mp-prey-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              plantId: plantSpawner.plantId,
              count: targetCount,
              wild: false,
            },
          ],
        }));
        flash(`已新增活体猎物宿主植物：${pName} ×${targetCount}`);
      }
      return;
    }

    const preySpec = CRITTER_MAP[preyCritterId];
    if (!preySpec) return;
    const existing =
      activeModule.critters.find(
        (x) => x.critterId === preyCritterId && x.eggMode === 'hatch_live_prey',
      ) || activeModule.critters.find((x) => x.critterId === preyCritterId);
    const perBreeder = getLivePreyExcessRatePerBreeder(preyCritterId, {
      tameHappy: existing ? existing.tameHappy : true,
      aquaticGroomed: existing ? existing.aquaticGroomed : preySpec.isAquatic,
      happinessBonus: existing?.happinessBonus ?? 0,
      seaquineMilkMode: existing?.seaquineMilkMode,
    });
    if (perBreeder <= 1e-6) return;
    const targetCount = Math.max(1, Math.ceil(neededHeadsPerCycle / perBreeder - 1e-6));
    if (existing) {
      patchActiveModule((cur) => ({
        ...cur,
        critters: cur.critters.map((x) =>
          x.uid === existing.uid
            ? { ...x, eggMode: 'hatch_live_prey', count: Math.max(x.count, targetCount) }
            : x,
        ),
      }));
      flash(`已配齐 ${preySpec.name.split('(')[0].trim()} ×${targetCount}（自然孵化活体饲料）`);
      return;
    }
    const defaultDiet =
      preySpec.diets.find((d) => !d.dlc || enabledDlcs.includes(d.dlc)) || preySpec.diets[0];
    const item: ModuleCritterItem = {
      uid: `mc-prey-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      critterId: preySpec.id,
      dietId: defaultDiet?.id || '',
      count: targetCount,
      tameHappy: true,
      aquaticGroomed: preySpec.isAquatic,
      eggMode: 'hatch_live_prey',
      seaquineMilkMode: preySpec.id === 'seaquine' ? 'sustain_milk' : undefined,
    };
    patchActiveModule((cur) => ({ ...cur, critters: [...cur.critters, item] }));
    flash(`已新增猎物畜舍：${preySpec.name.split('(')[0].trim()} ×${targetCount}`);
  };

  const handleAddGeyser = () => {
    let inst: GeyserInstance | null = null;
    if (addGeyserChoice.startsWith('user:')) {
      const uid = addGeyserChoice.slice(5);
      const found = analyzedGeysers.find((g) => g.instanceId === uid);
      if (found) inst = { ...found, instanceId: `mg-${Date.now()}-${uid}` };
    } else {
      const gid = addGeyserChoice.startsWith('wiki:')
        ? addGeyserChoice.slice(5)
        : addGeyserChoice;
      if (GEYSER_MAP[gid]) inst = createDefaultGeyserInstance(gid);
    }
    if (!inst) return;
    patchActiveModule((cur) => ({ ...cur, geysers: [...cur.geysers, inst!] }));
  };

  const handleAddMissingLogistics = () => {
    const missing = buildMissingLogisticsEntries(analysis);
    if (missing.length > 0) {
      patchActiveModule((cur) => ({
        ...cur,
        buildings: [...cur.buildings, ...missing],
      }));
      flash(`已自动补齐 ${missing.length} 组传输设备`);
    }
  };

  const handleChangeCoolingTargetTempC = (tempC: number) => {
    patchActiveModule((cur) => ({ ...cur, coolingTargetTempC: tempC }));
  };

  const handleAddCoolingTurbines = (targetCount: number, exactRatioCount?: number) => {
    const isOpenSteam = Boolean(analysis.coolingAnalysis.hasOpenSteamSource);
    patchActiveModule((cur) =>
      applyCoolingEquipmentToModule(cur, 'steam_turbine', targetCount, exactRatioCount, isOpenSteam),
    );
    flash(
      isOpenSteam
        ? `已按蒸汽供给补齐吸蒸汽产水涡轮机至 ${targetCount} 台（自动匹配流量）`
        : `已按蒸汽室需求补齐闭环蒸汽涡轮机至 ${targetCount} 台`,
    );
  };

  const handleAddCoolingAquatuners = (targetCount: number, exactRatioCount?: number) => {
    patchActiveModule((cur) =>
      applyCoolingEquipmentToModule(cur, 'thermo_aquatuner', targetCount, exactRatioCount),
    );
    flash(`已补齐液冷机至 ${targetCount} 台`);
  };

  const handleApplyPlasmaSmelt = (plan: PlasmaSmeltPlan) => {
    patchActiveModule((cur) => applyPlasmaSmeltingToModule(cur, plan));
    flash(`已一键添加 ${plan.items.length} 项等离子熔炉矿石熔炼配方`);
  };

  const handleApplyMineProcessorPlan = (plan: MineProcessorPlan) => {
    patchActiveModule((cur) => applyMineProcessorPlanToModule(cur, plan));
    flash(
      `已按矿井产物自动配齐 ${plan.items.length} 项「${plan.label}」（总使用率 ${plan.totalDutyPct.toFixed(1)}%）`,
    );
  };

  const filteredTemplates =
    templateFilter === 'all'
      ? activeTemplates
      : activeTemplates.filter((t) => t.domain === templateFilter);

  const unitCount = getCustomModuleUnitCount(activeModule);
  const shortPlantName = (name: string) => name.split('(')[0].trim();

  return (
    <div className="space-y-3 pb-16">
      {/* Module Switcher & Quick Action Bar */}
      <section className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-2.5">
        <div className="flex items-center gap-2">
          <ResponsiveSelect
            mode="mobile"
            title="选择或切换自定义模块"
            value={activeModule.id}
            options={moduleSelectOptions}
            onChange={onSelectCustomModule}
            className="flex-1 min-w-0"
          />
          <button
            type="button"
            onClick={handleDuplicate}
            aria-label="复制当前模块"
            className="w-10 h-10 shrink-0 rounded-lg border border-oni-border bg-oni-bg flex items-center justify-center text-oni-text-muted active:bg-oni-surface-hover"
          >
            <Copy className="w-4 h-4" />
          </button>
          {customModules.length > 1 && (
            <button
              type="button"
              onClick={handleDelete}
              aria-label="删除当前模块"
              className="w-10 h-10 shrink-0 rounded-lg border border-oni-border bg-oni-bg flex items-center justify-center text-oni-text-muted active:text-oni-heat"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleCreateBlank}
            className="min-h-[40px] rounded-lg bg-oni-bio text-oni-on-accent text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            新建空白模块
          </button>
          <button
            type="button"
            onClick={() => setTemplatesOpen(true)}
            className="min-h-[40px] rounded-lg border border-oni-border bg-oni-bg text-xs font-semibold text-oni-text-strong flex items-center justify-center gap-1.5"
          >
            <BookOpen className="w-3.5 h-3.5 text-oni-oxygen" />
            参考模板 ({activeTemplates.length})
          </button>
          <button
            type="button"
            onClick={() => setReverseOpen(true)}
            className="min-h-[40px] rounded-lg border border-oni-border bg-oni-bg text-xs font-semibold text-oni-text-strong flex items-center justify-center gap-1.5"
          >
            <GitBranch className="w-3.5 h-3.5 text-oni-bio" />
            一键逆向配平
          </button>
          <button
            type="button"
            onClick={handlePushToColony}
            disabled={unitCount === 0}
            className={`min-h-[40px] px-2 rounded-lg disabled:opacity-40 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              currentModuleLink?.enabled
                ? 'border border-oni-bio/50 bg-oni-bio/15 text-oni-bio'
                : 'bg-oni-oxygen text-oni-on-accent'
            }`}
          >
            {currentModuleLink?.enabled ? (
              <>
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  已并入 (×{Number(currentModuleLink.copies.toFixed(1))}套)
                </span>
              </>
            ) : currentModuleLink && !currentModuleLink.enabled ? (
              <>
                <span className="truncate">重新启用并入</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </>
            ) : (
              <>
                <span className="truncate">并入总账</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2">
          {(onUndoModules || onRedoModules) && (
            <div className="inline-flex items-center rounded-lg border border-oni-border bg-oni-bg p-0.5 shrink-0">
              <button
                type="button"
                onClick={onUndoModules}
                disabled={!canUndoModules}
                aria-label="撤销改动"
                className="inline-flex items-center justify-center w-9 h-9 rounded-md text-oni-text-body active:bg-oni-surface-hover disabled:opacity-35 disabled:pointer-events-none"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onRedoModules}
                disabled={!canRedoModules}
                aria-label="重做改动"
                className="inline-flex items-center justify-center w-9 h-9 rounded-md text-oni-text-body active:bg-oni-surface-hover disabled:opacity-35 disabled:pointer-events-none"
              >
                <Redo2 className="w-4 h-4" />
              </button>
            </div>
          )}
          {onOpenModuleInGraph && (
            <button
              type="button"
              onClick={() => onOpenModuleInGraph(activeModule.id)}
              className="flex-1 min-w-0 min-h-[38px] px-2 rounded-lg border border-oni-oxygen/40 bg-oni-oxygen/8 text-oni-oxygen text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
            >
              <Network className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {linkedBlueprint && onOpenBlueprint ? '去导图查看' : '在关系导图中查看/点选节点'}
              </span>
            </button>
          )}
          {linkedBlueprint && onOpenBlueprint && (
            <button
              type="button"
              onClick={() => onOpenBlueprint(linkedBlueprint.id)}
              title={`跳转至关联蓝图「${linkedBlueprint.name}」(${linkedBlueprint.width}×${linkedBlueprint.height})`}
              className="flex-1 min-w-0 min-h-[38px] px-2 rounded-lg border border-oni-oxygen/40 bg-oni-oxygen/8 text-oni-oxygen text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
            >
              <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">去蓝图查看</span>
            </button>
          )}
        </div>
      </section>

      {pushedToast && (
        <div className="rounded-lg border border-oni-bio/40 bg-oni-bio/10 px-3 py-2 text-xs font-medium text-oni-bio flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Check className="w-4 h-4 shrink-0" />
            <span className="leading-snug">{pushedToast.text}</span>
          </div>
          {pushedToast.action === 'ledger' && onJumpToLedger && (
            <button
              type="button"
              onClick={onJumpToLedger}
              className="shrink-0 px-2 py-1 rounded-md bg-oni-bio/20 text-oni-bio font-semibold whitespace-nowrap"
            >
              前往总账 →
            </button>
          )}
        </div>
      )}

      {onChangeStochasticYieldMode && analysis.hasStochasticBuildings && (
        <div className="rounded-xl border border-oni-border bg-oni-surface px-3 py-2 flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-oni-text-muted whitespace-nowrap">
            随机矿业产出
          </span>
          <StochasticYieldModeSwitch
            mode={stochasticYieldMode}
            onChange={onChangeStochasticYieldMode}
            compact
            touchFriendly
          />
        </div>
      )}

      {/* 2-Segment Tabs */}
      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl border border-oni-border bg-oni-surface">
        <button
          type="button"
          onClick={() => setSubTab('units')}
          className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
            subTab === 'units'
              ? 'bg-oni-oxygen text-oni-on-accent'
              : 'text-oni-text-muted'
          }`}
        >
          组装单元 ({unitCount})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('balance')}
          className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
            subTab === 'balance'
              ? 'bg-oni-oxygen text-oni-on-accent'
              : 'text-oni-text-muted'
          }`}
        >
          净收支与清单 ({analysis.netInputs.length} 缺口)
        </button>
      </div>

      {/* TAB 1: Assemble Units */}
      {subTab === 'units' && (
        <div className="space-y-3">
          {/* Module Title & Domain */}
          <div className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-2">
            <div className="grid grid-cols-12 gap-2">
              <input
                type="text"
                value={activeModule.name}
                onChange={(e) => patchActiveModule((cur) => ({ ...cur, name: e.target.value }))}
                aria-label="模块名称"
                placeholder="输入模块名称..."
                className="col-span-8 h-10 rounded-lg border border-oni-border bg-oni-bg px-3 text-sm font-semibold text-oni-text-strong focus:outline-none focus:border-oni-oxygen"
              />
              <div className="col-span-4">
                <ResponsiveSelect
                  mode="mobile"
                  title="模块分类"
                  value={activeModule.domain}
                  options={domainOptions}
                  onChange={(v) =>
                    patchActiveModule((cur) => ({ ...cur, domain: v as ModuleDomain }))
                  }
                  className="w-full"
                />
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-oni-border/60">
              <span className="text-xs text-oni-text-subtle truncate">
                预设外部输入 / 目标输出
                {activePresetFlows.length > 0 ? ` (${activePresetFlows.length} 条生效)` : ''}
              </span>
              <button
                type="button"
                onClick={() => setPresetSectionHidden((v) => !v)}
                className={`min-h-[32px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                  !presetSectionHidden
                    ? 'border-oni-power/50 bg-oni-power/10 text-oni-power'
                    : 'border-oni-border bg-oni-bg text-oni-text-muted active:text-oni-text-strong'
                }`}
              >
                {presetSectionHidden ? (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    <span>显示预设栏</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>隐藏预设栏</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* 0. Preset External Input / Target Output & Hideable Related Units Filter Bar */}
          {!presetSectionHidden && (
          <section className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <h3 className="text-sm font-bold text-oni-text-strong truncate">
                  预设外部输入 / 目标输出
                </h3>
                <span className="text-xs font-mono text-oni-text-subtle shrink-0">
                  {activePresetFlows.length} 条
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPresetSectionHidden(true)}
                className="min-h-[32px] px-2.5 rounded-lg border border-oni-border bg-oni-bg text-xs text-oni-text-muted active:text-oni-text-strong inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <EyeOff className="w-3.5 h-3.5" />
                <span>隐藏此栏</span>
              </button>
            </div>

            <p className="text-xs text-oni-text-subtle leading-relaxed">
              作为外部边界目标驱动自动效率、功耗与进度；最终净收支与总账仍按真实建筑/动植物核算。
            </p>

                {/* Direction toggle + Material Picker + Amount + Add */}
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg border border-oni-border bg-oni-bg">
                    <button
                      type="button"
                      onClick={() => setAddPresetDir('input')}
                      className={`min-h-[36px] rounded-md text-xs font-semibold transition-colors ${
                        addPresetDir === 'input'
                          ? 'bg-oni-power/20 text-oni-power border border-oni-power/40'
                          : 'text-oni-text-muted border border-transparent'
                      }`}
                    >
                      预设输入 (外部供给)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddPresetDir('output')}
                      className={`min-h-[36px] rounded-md text-xs font-semibold transition-colors ${
                        addPresetDir === 'output'
                          ? 'bg-oni-bio/20 text-oni-bio border border-oni-bio/40'
                          : 'text-oni-text-muted border border-transparent'
                      }`}
                    >
                      目标输出 (外部需求)
                    </button>
                  </div>

                  <EntityPicker
                    mode="mobile"
                    options={materialOptions}
                    value={effectiveAddPresetMatId}
                    onChange={setAddPresetMatId}
                    title="选择预设物质"
                    searchPlaceholder="搜物质（污染水、氧气、煤炭、石油）..."
                    className="w-full"
                  />

                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5 flex-1 min-w-0">
                      <NumericInput
                        min={0}
                        max={1000000000}
                        step={timeUnit === 'g_per_sec' ? 50 : 10}
                        allowDecimal
                        value={addPresetDisplayVal}
                        onChange={setAddPresetDisplayVal}
                        className="flex-1 min-w-0 h-10 rounded-lg border border-oni-border bg-oni-bg px-2.5 text-sm font-mono text-oni-text-strong text-right"
                      />
                      <span className="text-xs font-mono text-oni-text-subtle whitespace-nowrap shrink-0">
                        {getPresetUnitLabel(effectiveAddPresetMatId, timeUnit)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddPresetFlow}
                      className="min-h-[40px] px-3.5 rounded-lg bg-oni-oxygen text-oni-on-accent text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1"
                    >
                      <Plus className="w-4 h-4" />
                      添加预设
                    </button>
                  </div>
                </div>

                {/* Active Presets List */}
                {activePresetFlows.length > 0 && (
                  <div className="divide-y divide-oni-border/70 rounded-lg border border-oni-border bg-oni-bg/40">
                    {activePresetFlows.map((pf) => {
                      const mat = MATERIAL_MAP[pf.materialId];
                      const st = analysis.presetFlowStatuses.find((x) => x.id === pf.id);
                      const isIn = pf.direction === 'input';
                      const isSelected = activeFilterPreset?.id === pf.id;
                      const unitLabel = getPresetUnitLabel(pf.materialId, timeUnit);
                      const displayAmt = presetAmountToDisplay(
                        pf.amountPerCycle,
                        pf.materialId,
                        timeUnit,
                      );
                      const actualFmt = formatRate(st?.actualPerCycle || 0, pf.materialId, timeUnit);
                      const remAbsFmt = formatRate(
                        Math.abs(st?.remainingPerCycle || 0),
                        pf.materialId,
                        timeUnit,
                      );
                      const statusText = !st
                        ? ''
                        : isIn
                          ? st.status === 'met'
                            ? `已消化 ${actualFmt} · 已消化完`
                            : st.status === 'under'
                              ? `已消化 ${actualFmt} · 剩余未消化 ${remAbsFmt}`
                              : `已消耗 ${actualFmt} · 超出预设 ${remAbsFmt}`
                          : st.status === 'met'
                            ? `已产出 ${actualFmt} · 已达标`
                            : st.status === 'under'
                              ? `已产出 ${actualFmt} · 仍缺口 ${remAbsFmt}`
                              : `已产出 ${actualFmt} · 超产 +${remAbsFmt}`;
                      const statusColorClass =
                        st?.status === 'met'
                          ? 'border-oni-bio/40 bg-oni-bio/10 text-oni-bio'
                          : st?.status === 'over'
                            ? isIn
                              ? 'border-oni-heat/40 bg-oni-heat/10 text-oni-heat'
                              : 'border-oni-oxygen/40 bg-oni-oxygen/10 text-oni-oxygen'
                            : 'border-oni-power/40 bg-oni-power/10 text-oni-power';

                      return (
                        <div
                          key={pf.id}
                          className={`p-2.5 space-y-1.5 ${isSelected ? 'bg-oni-oxygen/5' : ''}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                              <span
                                className={`px-1.5 py-0.5 rounded-md border text-xs font-semibold shrink-0 ${
                                  isIn
                                    ? 'border-oni-power/40 bg-oni-power/10 text-oni-power'
                                    : 'border-oni-bio/40 bg-oni-bio/10 text-oni-bio'
                                }`}
                              >
                                {isIn ? '入' : '出'}
                              </span>
                              <EntityIcon
                                category="material"
                                entityId={pf.materialId}
                                iconKey={mat?.iconKey}
                                name={mat?.name || pf.materialId}
                                size={20}
                              />
                              <span className="text-xs font-semibold text-oni-text-strong truncate">
                                {mat?.name || pf.materialId}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedFilterPresetId(pf.id);
                                  setPresetFilterHidden(false);
                                }}
                                className={`min-h-[30px] px-2 rounded-md border text-xs whitespace-nowrap ${
                                  isSelected && !presetFilterHidden
                                    ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                                    : 'border-oni-border bg-oni-surface text-oni-text-muted'
                                }`}
                              >
                                筛选
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  patchActiveModule((cur) => ({
                                    ...cur,
                                    presetFlows: (cur.presetFlows || []).filter(
                                      (x) => x.id !== pf.id,
                                    ),
                                  }))
                                }
                                aria-label="删除此预设"
                                className="w-8 h-8 rounded-md border border-oni-border bg-oni-surface flex items-center justify-center text-oni-text-subtle active:text-oni-heat"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <NumericInput
                              min={0}
                              max={1000000000}
                              step={timeUnit === 'g_per_sec' ? 50 : 10}
                              allowDecimal
                              value={displayAmt}
                              onChange={(val) => {
                                const nextCanonical = displayToPresetAmount(
                                  val,
                                  pf.materialId,
                                  timeUnit,
                                );
                                patchActiveModule((cur) => ({
                                  ...cur,
                                  presetFlows: (cur.presetFlows || []).map((x) =>
                                    x.id === pf.id ? { ...x, amountPerCycle: nextCanonical } : x,
                                  ),
                                }));
                              }}
                              className="w-20 h-8 rounded-md border border-oni-border bg-oni-bg px-2 text-xs font-mono text-oni-text-strong text-right"
                            />
                            <span className="text-xs font-mono text-oni-text-subtle">
                              {unitLabel}
                            </span>
                            {statusText && (
                              <span
                                className={`px-1.5 py-0.5 rounded-md border text-xs font-mono ${statusColorClass}`}
                              >
                                {statusText}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Independently Hideable Related Units Filter Bar (Buildings + Critters + Plants) */}
                <div className="rounded-lg border border-oni-border bg-oni-bg/50 p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-oni-text-strong truncate">
                        关联单位筛选栏 ({presetCandidateCounts.all})
                      </div>
                      <div className="text-xs text-oni-text-subtle truncate">
                        {filterTargetDir === 'input' ? '消耗' : '产出'}「
                        {MATERIAL_MAP[filterTargetMatId]?.name || filterTargetMatId}」的建筑 / 动物 / 植物
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPresetFilterHidden((v) => !v)}
                      className="min-h-[32px] px-2.5 rounded-lg border border-oni-border bg-oni-surface text-xs text-oni-text-muted active:text-oni-text-strong inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      {presetFilterHidden ? (
                        <>
                          <Eye className="w-3 h-3" />
                          <span>展开</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3 h-3" />
                          <span>隐藏</span>
                        </>
                      )}
                    </button>
                  </div>

                  {!presetFilterHidden && (
                    <>
                      <div className="grid grid-cols-4 gap-1">
                        {(
                          [
                            { id: 'all', label: `全部 ${presetCandidateCounts.all}` },
                            { id: 'building', label: `建筑 ${presetCandidateCounts.building}` },
                            { id: 'critter', label: `动物 ${presetCandidateCounts.critter}` },
                            { id: 'plant', label: `植物 ${presetCandidateCounts.plant}` },
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setPresetFilterKind(tab.id)}
                            className={`min-h-[32px] px-1 rounded-md border text-xs transition-colors whitespace-nowrap ${
                              presetFilterKind === tab.id
                                ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                                : 'border-oni-border bg-oni-surface text-oni-text-muted'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>

                      {presetCandidatesAll.length > 6 && (
                        <input
                          type="text"
                          value={presetFilterSearch}
                          onChange={(e) => setPresetFilterSearch(e.target.value)}
                          placeholder="快速筛选名称..."
                          className="w-full h-8 rounded-md border border-oni-border bg-oni-surface px-2.5 text-xs text-oni-text-body placeholder-oni-text-subtle focus:outline-none focus:border-oni-oxygen"
                        />
                      )}

                      {filteredPresetCandidates.length === 0 ? (
                        <div className="text-xs text-oni-text-subtle py-2 text-center">
                          当前启用的 DLC / 分类下暂无匹配单位。
                        </div>
                      ) : (
                        <div className="space-y-1.5 max-h-56 overflow-y-auto">
                          {filteredPresetCandidates.map((cand) => {
                            const kindBadge =
                              cand.kind === 'building'
                                ? {
                                    text: '建筑',
                                    cls: 'border-oni-oxygen/40 bg-oni-oxygen/10 text-oni-oxygen',
                                    unit: '台',
                                  }
                                : cand.kind === 'critter'
                                  ? {
                                      text: '动物',
                                      cls: 'border-oni-power/40 bg-oni-power/10 text-oni-power',
                                      unit: '只',
                                    }
                                  : {
                                      text: '植物',
                                      cls: 'border-oni-bio/40 bg-oni-bio/10 text-oni-bio',
                                      unit: '株',
                                    };
                            return (
                              <div
                                key={cand.key}
                                className="rounded-lg border border-oni-border bg-oni-surface p-2 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span
                                      className={`px-1 rounded border text-xs font-medium shrink-0 ${kindBadge.cls}`}
                                    >
                                      {kindBadge.text}
                                    </span>
                                    <EntityIcon
                                      category={cand.kind}
                                      entityId={cand.id}
                                      name={cand.name}
                                      size={20}
                                    />
                                    <span className="text-xs font-semibold text-oni-text-strong truncate">
                                      {cand.name}
                                    </span>
                                  </div>
                                  <div className="text-xs text-oni-text-subtle truncate">
                                    {cand.subtitle}
                                  </div>
                                  <div className="text-xs font-mono text-oni-text-muted">
                                    单{kindBadge.unit}
                                    {filterTargetDir === 'input' ? '耗' : '产'}{' '}
                                    {formatRate(cand.ratePerUnitPerCycle, filterTargetMatId, timeUnit)}
                                    {filterTargetAmountPerCycle > 0 && (
                                      <span className="text-oni-oxygen ml-1.5">
                                        建议 ×{cand.suggestedCount}
                                        {kindBadge.unit}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => handleAddPresetCandidate(cand)}
                                  className="min-h-[34px] px-2.5 rounded-lg border border-oni-oxygen/50 bg-oni-oxygen/10 text-oni-oxygen text-xs font-semibold whitespace-nowrap shrink-0"
                                >
                                  + 加入
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </div>
          </section>
          )}

          {/* 1. Buildings */}
          <section className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-oni-text-strong flex items-center gap-1.5">
                <Wrench className="w-4 h-4 text-oni-oxygen" />
                工业设备与相变
              </h3>
              <span className="text-xs font-mono text-oni-text-subtle">
                {activeModule.buildings.length} 组
              </span>
            </div>

            <div className="flex items-center gap-2">
              <EntityPicker
                mode="mobile"
                options={buildingOptions}
                value={effectiveAddBuildingId}
                onChange={setAddBuildingId}
                title="选择设备、泵阀或相变工艺"
                searchPlaceholder="搜净水器、电解器、气泵、精炼器..."
                className="flex-1 min-w-0"
              />
              <button
                type="button"
                onClick={handleAddBuilding}
                className="min-h-[44px] px-3.5 rounded-lg bg-oni-oxygen text-oni-on-accent text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                加设备
              </button>
            </div>

            {(() => {
              const procKind = getMineProcessorKindForBuilding(effectiveAddBuildingId);
              if (!procKind) return null;
              const minePlan = computeMineProcessorPlan(
                activeModule,
                analysis,
                enabledDlcs,
                procKind,
                stochasticYieldMode,
              );
              if (!minePlan) return null;
              return (
                <MineProcessorQuickBar
                  plan={minePlan}
                  timeUnit={timeUnit}
                  onApply={handleApplyMineProcessorPlan}
                  touchFriendly
                />
              );
            })()}

            {activeModule.buildings.length > 0 && (
              <div className="divide-y divide-oni-border/70">
                {activeModule.buildings.map((entry) => {
                  const r = activeBuildingMap[entry.buildingId];
                  if (!r) return null;
                  const effR = resolveBuildingEffectiveRecipe(r, entry, stochasticYieldMode) ?? r;
                  const disp = getBuildingDisplay(r);
                  const detail = analysis.buildingDetails[entry.instanceId];
                  const groupInfo = getBuildingRecipeGroupInfo(r.id, enabledDlcs);
                  const sup = r.supportCategory ? SUPPORT_TOOLS[r.supportCategory] : null;
                  const mult = getSupportMultiplier(entry);
                  const isLogisticsAuto = Boolean(
                    r.logisticsSpec &&
                      r.logisticsSpec.medium !== 'control' &&
                      ['pump', 'loader', 'sweeper', 'filter', 'shutoff', 'cooling'].includes(
                        r.logisticsSpec.role,
                      ),
                  );
                  const isClosedTurbineAuto = r.id === 'steam_turbine_closed_loop';
                  const isFlowAutoCapable =
                    !r.logisticsSpec && (effR.inputs.length > 0 || effR.outputs.length > 0);
                  const canAutoDuty = isLogisticsAuto || isClosedTurbineAuto || isFlowAutoCapable;
                  const effectiveBasis = resolveEffectiveAutoDutyBasis(entry, effR);
                  const effectiveTargetMatId = resolveEffectiveAutoDutyMaterialId(
                    entry,
                    effectiveBasis,
                    effR,
                  );
                  const uniqueBasisMats = Array.from(
                    new Set(
                      (effectiveBasis === 'demand' ? effR.outputs : effR.inputs).map(
                        (io) => io.materialId,
                      ),
                    ),
                  );
                  const limMatName = detail?.limitingMaterialId
                    ? MATERIAL_MAP[detail.limitingMaterialId]?.name || detail.limitingMaterialId
                    : null;
                  const isMultiRecipe = Boolean(groupInfo && hasMultipleRecipeSlots(entry));
                  const slots = isMultiRecipe ? getBuildingSlots(entry) : [];
                  const handleAddExtra =
                    groupInfo && !r.logisticsSpec
                      ? () => {
                          const existingIds = getBuildingSlots(entry).map((s) => s.buildingId);
                          const nextId = pickSmartNextRecipeId(
                            groupInfo,
                            existingIds,
                            moduleSuppliedMaterialIds,
                          );
                          if (!nextId) return;
                          const nextRecipe = activeBuildingMap[nextId];
                          const hasSupplied =
                            Boolean(nextRecipe) &&
                            nextRecipe.inputs.some((i) =>
                              moduleSuppliedMaterialIds.has(i.materialId),
                            );
                          const baseDuty = detail?.effectiveDutyPct ?? entry.uptimePercent;
                          const remPct = Math.max(10, Math.min(50, Math.round(100 - baseDuty)));
                          const nextBasis = nextRecipe
                            ? resolveEffectiveAutoDutyBasis({ autoDutyBasis: undefined }, nextRecipe)
                            : null;
                          patchActiveModule((cur) => ({
                            ...cur,
                            buildings: cur.buildings.map((x) =>
                              x.instanceId === entry.instanceId
                                ? appendBuildingRecipeSlot(x, {
                                    buildingId: nextId,
                                    uptimePercent: hasSupplied ? 100 : remPct,
                                    autoDutyFromFlow: hasSupplied,
                                    autoDutyBasis: nextBasis ?? undefined,
                                  })
                                : x,
                            ),
                          }));
                        }
                      : undefined;
                  return (
                    <div key={entry.instanceId} className="py-3 space-y-2.5">
                      <div className="flex items-start gap-2.5">
                        <EntityIcon
                          category="building"
                          entityId={r.machineGroup || r.id}
                          iconKey={r.iconKey}
                          name={disp.name}
                          accentColor={disp.dlcColor}
                          size={44}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold text-oni-text-strong leading-snug flex flex-wrap items-center gap-1.5">
                            <span>{disp.name}</span>
                            {isMultiRecipe && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-oni-oxygen/12 text-xs font-medium text-oni-oxygen tabular-nums leading-none">
                                多配方并行 ({slots.length})
                              </span>
                            )}
                            {!isMultiRecipe && r.outputTempC !== undefined && r.outputTempC >= 60 && (
                              <span className="text-xs font-mono font-semibold text-oni-heat tabular-nums">
                                出料 {Math.round(r.outputTempC)}°C
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-oni-text-subtle mt-0.5">
                            <span style={{ color: disp.dlcColor }}>{disp.dlcShort}</span> ·{' '}
                            {disp.purpose}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              buildings: cur.buildings.filter(
                                (x) => x.instanceId !== entry.instanceId,
                              ),
                            }))
                          }
                          aria-label={`移除${disp.name}`}
                          className="p-2 text-oni-text-subtle active:text-oni-heat"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {!isMultiRecipe && groupInfo && groupInfo.options.length > 1 && (
                        <BuildingRecipeSelector
                          mode="mobile"
                          compact
                          recipeGroup={groupInfo}
                          value={entry.buildingId}
                          availableInputIds={moduleSuppliedMaterialIds}
                          timeUnit={timeUnit}
                          onChange={(nextId) => {
                            const nextRecipe = activeBuildingMap[nextId];
                            patchActiveModule((cur) => ({
                              ...cur,
                              buildings: cur.buildings.map((x) => {
                                if (x.instanceId !== entry.instanceId) return x;
                                const nextBasis = resolveEffectiveAutoDutyBasis(x, nextRecipe);
                                const nextMat = resolveEffectiveAutoDutyMaterialId(
                                  x,
                                  nextBasis,
                                  nextRecipe,
                                );
                                return {
                                  ...x,
                                  buildingId: nextId,
                                  enabledStages: undefined,
                                  stageConfigs: undefined,
                                  autoDutyBasis: nextBasis ?? undefined,
                                  autoDutyMaterialId: nextMat,
                                };
                              }),
                            }));
                          }}
                          onAddExtraRecipe={handleAddExtra}
                          className="w-full"
                        />
                      )}

                      {!isMultiRecipe && r.fuelOptions && r.fuelOptions.length > 1 && (
                        <BuildingFuelSelector
                          recipe={r}
                          selectedFuelId={entry.selectedFuelId}
                          touchFriendly
                          onChange={(nextFuelId) =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              buildings: cur.buildings.map((x) =>
                                x.instanceId === entry.instanceId
                                  ? { ...x, selectedFuelId: nextFuelId }
                                  : x,
                              ),
                            }))
                          }
                        />
                      )}

                      {!isMultiRecipe && r.stages && r.stages.length > 0 && (
                        <BuildingStagesToggle
                          recipe={r}
                          enabledStages={entry.enabledStages}
                          entry={entry}
                          slotDetails={detail?.slotDetails}
                          overallEffectiveDutyPct={detail?.effectiveDutyPct}
                          touchFriendly
                          onChange={(nextStages) =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              buildings: cur.buildings.map((x) =>
                                x.instanceId === entry.instanceId
                                  ? { ...x, enabledStages: nextStages }
                                  : x,
                              ),
                            }))
                          }
                          onChangeStageConfigs={(nextStageConfigs, nextEnabledStages) =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              buildings: cur.buildings.map((x) =>
                                x.instanceId === entry.instanceId
                                  ? {
                                      ...x,
                                      stageConfigs: nextStageConfigs,
                                      enabledStages: nextEnabledStages,
                                      autoDutyFromFlow: false,
                                    }
                                  : x,
                              ),
                            }))
                          }
                        />
                      )}

                      {!isMultiRecipe && isStochasticBuilding(r) && (
                        <BuildingStochasticTable
                          recipe={r}
                          yieldMode={stochasticYieldMode}
                          timeUnit={timeUnit}
                          flowScale={
                            entry.count *
                            ((detail ? detail.effectiveDutyPct : entry.uptimePercent) / 100) *
                            mult
                          }
                          autoDutyTargetMaterialId={
                            entry.autoDutyFromFlow && effectiveBasis === 'demand'
                              ? effectiveTargetMatId
                              : undefined
                          }
                          touchFriendly
                        />
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex items-center justify-between gap-2 rounded-lg border border-oni-border bg-oni-bg px-2.5 py-1.5 text-xs">
                          <span className="text-oni-text-muted">数量</span>
                          <NumericInput
                            min={1}
                            max={200}
                            defaultValue={1}
                            value={entry.count}
                            onChange={(val) =>
                              patchActiveModule((cur) => ({
                                ...cur,
                                buildings: cur.buildings.map((x) =>
                                  x.instanceId === entry.instanceId ? { ...x, count: val } : x,
                                ),
                              }))
                            }
                            ariaLabel={`${disp.name}数量`}
                            className="w-16 text-right font-mono text-sm font-bold text-oni-text-strong bg-transparent focus:outline-none tabular-nums"
                          />
                        </label>
                        {isMultiRecipe || (r.stages && r.stages.length > 0) ? (
                          <div
                            className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-mono tabular-nums ${
                              detail?.overloaded
                                ? 'border-oni-heat/50 bg-oni-heat/10 text-oni-heat font-semibold'
                                : 'border-oni-oxygen/35 bg-oni-oxygen/10 text-oni-oxygen'
                            }`}
                          >
                            <span>
                              {detail?.overloaded
                                ? '超载'
                                : r.stages && r.stages.length > 0 && !isMultiRecipe
                                  ? '整机'
                                  : '合计'}
                            </span>
                            <span className="text-sm font-bold">
                              {formatDutyPct(
                                detail?.overloaded
                                  ? (detail.rawTotalDemandPct ?? 100)
                                  : (detail?.effectiveDutyPct ?? 0),
                              )}
                              %
                            </span>
                          </div>
                        ) : (
                          <label className="flex items-center justify-between gap-2 rounded-lg border border-oni-border bg-oni-bg px-2.5 py-1.5 text-xs">
                            <span
                              className={
                                entry.autoDutyFromFlow
                                  ? 'text-oni-oxygen font-medium'
                                  : 'text-oni-text-muted'
                              }
                            >
                              {entry.autoDutyFromFlow
                                ? '自动%'
                                : (detail?.isUnlimitedPhaseChange ??
                                    isUnlimitedPhaseChangeRecipe(effR))
                                  ? '倍率%'
                                  : '效率%'}
                            </span>
                            <NumericInput
                              min={0}
                              max={
                                (detail?.isUnlimitedPhaseChange ??
                                isUnlimitedPhaseChangeRecipe(effR))
                                  ? MAX_UNLIMITED_PHASE_DUTY_PCT
                                  : 100
                              }
                              defaultValue={100}
                              allowDecimal
                              value={
                                entry.autoDutyFromFlow && detail
                                  ? roundDutyPctForInput(detail.effectiveDutyPct)
                                  : entry.uptimePercent
                              }
                              onChange={(val) =>
                                patchActiveModule((cur) => ({
                                  ...cur,
                                  buildings: cur.buildings.map((x) =>
                                    x.instanceId === entry.instanceId
                                      ? { ...x, uptimePercent: val, autoDutyFromFlow: false }
                                      : x,
                                  ),
                                }))
                              }
                              ariaLabel={
                                (detail?.isUnlimitedPhaseChange ??
                                isUnlimitedPhaseChangeRecipe(effR))
                                  ? `${disp.name}相变倍率`
                                  : `${disp.name}运行效率`
                              }
                              className="w-16 text-right font-mono text-sm font-bold text-oni-text-strong bg-transparent focus:outline-none tabular-nums"
                            />
                          </label>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                        {!isMultiRecipe && !(!r.logisticsSpec && hasParallelStages(r)) && canAutoDuty && (
                          <button
                            type="button"
                            onClick={() =>
                              patchActiveModule((cur) => ({
                                ...cur,
                                buildings: cur.buildings.map((x) =>
                                  x.instanceId === entry.instanceId
                                    ? {
                                        ...x,
                                        autoDutyFromFlow: !x.autoDutyFromFlow,
                                        autoDutyBasis:
                                          x.autoDutyBasis ??
                                          (effR.inputs.length > 0 ? 'supply' : 'demand'),
                                        uptimePercent:
                                          x.autoDutyFromFlow && detail
                                            ? roundDutyPctForInput(detail.effectiveDutyPct)
                                            : x.uptimePercent,
                                      }
                                    : x,
                                ),
                              }))
                            }
                            className={`px-2.5 py-1 rounded-lg border font-medium ${
                              entry.autoDutyFromFlow
                                ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen'
                                : 'border-oni-border bg-oni-bg text-oni-text-muted'
                            }`}
                          >
                            {entry.autoDutyFromFlow ? '自动效率 · 开' : '自动效率 · 关'}
                          </button>
                        )}
                        {!isMultiRecipe && detail?.overloaded && (() => {
                          const pct = Math.round(detail.flowSuggestedDutyPct || 0);
                          const recCount =
                            detail.recommendedCount ??
                            Math.max(
                              Math.ceil(entry.count) + 1,
                              Math.ceil(
                                entry.count * ((detail.flowSuggestedDutyPct || 100) / 100) - 1e-6,
                              ),
                            );
                          const kindLabel =
                            detail.autoDutyMode === 'supply' || detail.autoDutyMode === 'demand'
                              ? '产能不足'
                              : '运力不足';
                          return (
                            <button
                              type="button"
                              onClick={() =>
                                patchActiveModule((cur) => ({
                                  ...cur,
                                  buildings: cur.buildings.map((x) =>
                                    x.instanceId === entry.instanceId
                                      ? scaleBuildingCountResolvingOverload(x, recCount)
                                      : x,
                                  ),
                                }))
                              }
                              className="px-2 py-1 rounded-lg border border-oni-heat/40 bg-oni-heat/15 text-oni-heat font-mono text-xs"
                            >
                              ⚠ {kindLabel} {pct}% · 补至{recCount}台
                            </button>
                          );
                        })()}
                        {sup && (
                          <button
                            type="button"
                            onClick={() =>
                              patchActiveModule((cur) => ({
                                ...cur,
                                buildings: cur.buildings.map((x) =>
                                  x.instanceId === entry.instanceId
                                    ? { ...x, supportEnabled: !x.supportEnabled }
                                    : x,
                                ),
                              }))
                            }
                            className={`px-2.5 py-1 rounded-lg border font-medium ${
                              entry.supportEnabled
                                ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen'
                                : 'border-oni-border bg-oni-bg text-oni-text-muted'
                            }`}
                          >
                            {sup.name} +{Math.round(sup.speedBonusPerUnit * 100)}%
                          </button>
                        )}
                        {detail && (
                          <span
                            className={`font-mono text-oni-text-muted tabular-nums ${sup ? 'ml-auto' : ''}`}
                          >
                            {detail.isGenerator ? '均发 ' : '均耗 '}
                            {formatAvgPowerW(Math.abs(detail.avgPowerW))} W
                            {showMachineDetails && (
                              <>
                                {' '}
                                (峰 {Math.round(Math.abs(detail.peakPowerW))}W) ·{' '}
                                {detail.effectiveHeatKdtu >= 0 ? '+' : ''}
                                {detail.effectiveHeatKdtu.toFixed(2)} kDTU/s
                              </>
                            )}
                          </span>
                        )}
                      </div>

                      {isMultiRecipe && groupInfo && (
                        <BuildingMultiRecipePanel
                          entry={entry}
                          recipeGroup={groupInfo}
                          activeBuildingMap={activeBuildingMap}
                          detail={detail}
                          availableInputIds={moduleSuppliedMaterialIds}
                          timeUnit={timeUnit}
                          stochasticYieldMode={stochasticYieldMode}
                          supportMultiplier={mult}
                          enableAutoDuty
                          mode="mobile"
                          onUpdateEntry={(updater) =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              buildings: cur.buildings.map((x) =>
                                x.instanceId === entry.instanceId ? updater(x) : x,
                              ),
                            }))
                          }
                        />
                      )}

                      {!isMultiRecipe &&
                        !(!r.logisticsSpec && hasParallelStages(r)) &&
                        entry.autoDutyFromFlow &&
                        isFlowAutoCapable &&
                        effectiveBasis && (
                        <div className="pt-1.5 border-t border-oni-border/60 space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-xs text-oni-text-subtle">
                              效率依据
                              {limMatName
                                ? ` · 锚定「${limMatName}」${
                                    detail ? ` ${formatDutyPct(detail.effectiveDutyPct)}%` : ''
                                  }`
                                : ''}
                            </span>
                            <div className="inline-flex rounded-md border border-oni-border bg-oni-bg overflow-hidden">
                              {effR.inputs.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    patchActiveModule((cur) => ({
                                      ...cur,
                                      buildings: cur.buildings.map((x) =>
                                        x.instanceId === entry.instanceId
                                          ? {
                                              ...x,
                                              autoDutyBasis: 'supply' as AutoDutyBasis,
                                              autoDutyMaterialId: null,
                                            }
                                          : x,
                                      ),
                                    }))
                                  }
                                  className={`px-3 min-h-[34px] text-xs transition-colors whitespace-nowrap ${
                                    effectiveBasis === 'supply'
                                      ? 'bg-oni-oxygen/18 text-oni-oxygen font-semibold'
                                      : 'text-oni-text-muted'
                                  }`}
                                >
                                  按输入
                                </button>
                              )}
                              {effR.outputs.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    patchActiveModule((cur) => ({
                                      ...cur,
                                      buildings: cur.buildings.map((x) =>
                                        x.instanceId === entry.instanceId
                                          ? {
                                              ...x,
                                              autoDutyBasis: 'demand' as AutoDutyBasis,
                                              autoDutyMaterialId: null,
                                            }
                                          : x,
                                      ),
                                    }))
                                  }
                                  className={`px-3 min-h-[34px] text-xs transition-colors whitespace-nowrap ${
                                    effR.inputs.length > 0 ? 'border-l border-oni-border' : ''
                                  } ${
                                    effectiveBasis === 'demand'
                                      ? 'bg-oni-bio/18 text-oni-bio font-semibold'
                                      : 'text-oni-text-muted'
                                  }`}
                                >
                                  按输出
                                </button>
                              )}
                            </div>
                          </div>
                          {uniqueBasisMats.length > 1 && (
                            <ResponsiveSelect
                              mode="mobile"
                              title={`选择「${disp.name}」自动效率目标物质`}
                              value={effectiveTargetMatId || ''}
                              options={[
                                {
                                  value: '',
                                  label:
                                    effectiveBasis === 'demand' ? '全部输出' : '全部输入',
                                },
                                ...uniqueBasisMats.map((matId) => ({
                                  value: matId,
                                  label: `仅「${MATERIAL_MAP[matId]?.name || matId}」`,
                                })),
                              ]}
                              onChange={(val) =>
                                patchActiveModule((cur) => ({
                                  ...cur,
                                  buildings: cur.buildings.map((x) =>
                                    x.instanceId === entry.instanceId
                                      ? { ...x, autoDutyMaterialId: val || null }
                                      : x,
                                  ),
                                }))
                              }
                              className="w-full"
                            />
                          )}
                        </div>
                      )}

                      {!isMultiRecipe && showMachineDetails && (effR.inputs.length > 0 || effR.outputs.length > 0) && (
                        <div className="pt-1 text-xs font-mono tabular-nums flex flex-wrap items-center gap-x-3 gap-y-1">
                          {effR.inputs.map((inp) => {
                            const eff =
                              inp.amountPerCycle *
                              entry.count *
                              ((detail ? detail.effectiveDutyPct : entry.uptimePercent) / 100) *
                              mult;
                            return (
                              <span key={inp.materialId} className="text-oni-heat/95">
                                -耗 {MATERIAL_MAP[inp.materialId]?.name || inp.materialId}{' '}
                                {formatRate(eff, inp.materialId, timeUnit)}
                              </span>
                            );
                          })}
                          {effR.outputs.map((out) => {
                            const eff =
                              out.amountPerCycle *
                              entry.count *
                              ((detail ? detail.effectiveDutyPct : entry.uptimePercent) / 100) *
                              mult;
                            return (
                              <span key={out.materialId} className="text-oni-bio">
                                +产 {MATERIAL_MAP[out.materialId]?.name || out.materialId}{' '}
                                {formatRate(eff, out.materialId, timeUnit)}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 2. Critters */}
          <section className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-oni-text-strong flex items-center gap-1.5">
                <Bug className="w-4 h-4 text-oni-bio" />
                养殖小动物
              </h3>
              <span className="text-xs font-mono text-oni-text-subtle tabular-nums">
                {analysis.critterSummary.totalCritters} 只 · {analysis.critterSummary.totalStables96}{' '}
                间
              </span>
            </div>

            <div className="flex items-center gap-2">
              <EntityPicker
                mode="mobile"
                options={critterOptions}
                value={effectiveAddCritterId}
                onChange={setAddCritterId}
                title="选择养殖小动物"
                searchPlaceholder="搜哈奇、海马、毛鳞壁虎、帕库..."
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

            {activeModule.critters.length > 0 && (
              <div className="divide-y divide-oni-border/70">
                {activeModule.critters.map((c) => {
                  const spec = CRITTER_MAP[c.critterId];
                  if (!spec) return null;
                  const disp = getCritterDisplay(spec);
                  const diet = spec.diets.find((d) => d.id === c.dietId) || spec.diets[0];
                  const metrics = analysis.critterSummary.perCritter[c.uid];
                  const procRes = analysis.critterSummary.perCritterProcessing[c.uid];
                  const advOpen =
                    expandedAdv[c.uid] !== undefined ? expandedAdv[c.uid] : showMachineDetails;
                  const toggleAdv = () =>
                    setExpandedAdv((prev) => ({
                      ...prev,
                      [c.uid]: !(prev[c.uid] !== undefined ? prev[c.uid] : showMachineDetails),
                    }));
                  const patchC = (patch: Partial<ModuleCritterItem>) =>
                    patchActiveModule((cur) => ({
                      ...cur,
                      critters: cur.critters.map((x) => (x.uid === c.uid ? { ...x, ...patch } : x)),
                    }));

                  const mult = computeCritterMetabolismMult(
                    spec.isAquatic,
                    c.tameHappy,
                    c.aquaticGroomed,
                  );
                  const dietBreakdown = analysis.critterSummary.perCritterDietBreakdown?.[c.uid];
                  const preySupply = analysis.critterSummary.perCritterLivePrey?.[c.uid];
                  const primarySlot = dietBreakdown?.slots[0];
                  const primaryShare = primarySlot ? primarySlot.share : 1;
                  const effectivePrimaryScale = primarySlot
                    ? primarySlot.effectiveScale
                    : c.count * mult;
                  const feedMatId = diet?.input?.materialId;
                  const feedRequired = diet?.input
                    ? diet.input.amountPerCycle * effectivePrimaryScale
                    : 0;
                  const plantSuppliers = feedMatId
                    ? plantsByOutputMaterial.get(feedMatId) || []
                    : [];
                  const chosenSupplierId = selectedSupplierByCritter[c.uid];
                  const activeSupplier =
                    plantSuppliers.find((s) => s.plant.id === chosenSupplierId) ||
                    plantSuppliers[0];
                  const hasHarvestPairing = Boolean(activeSupplier && feedMatId && feedRequired > 0);
                  const hasLivePlant = Boolean(diet?.livePlant);
                  const hasLivePrey = Boolean(diet?.livePrey && effectivePrimaryScale > 1e-6);
                  const specificGroups = (procRes?.processableGroups || []).filter(
                    (g) => g.inputMaterialId !== 'egg_shell',
                  );

                  return (
                    <div key={c.uid} className="py-3 space-y-2.5">
                      <div className="flex items-start gap-2.5">
                        <EntityIcon
                          category="critter"
                          entityId={c.critterId}
                          iconKey={spec.iconKey}
                          name={disp.name}
                          accentColor={disp.dlcColor}
                          size={44}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold text-oni-text-strong">
                            {disp.name}
                          </div>
                          <div className="text-xs text-oni-text-subtle mt-0.5 tabular-nums">
                            {spec.tilesPerCritter} 格/只 · 共 {c.count * spec.tilesPerCritter} 格
                            {metrics && metrics.totalEggsPerCycle > 0
                              ? ` · ${metrics.totalEggsPerCycle.toFixed(2)} 蛋/周期`
                              : ''}
                          </div>
                        </div>
                        <NumericInput
                          min={1}
                          max={200}
                          defaultValue={1}
                          value={c.count}
                          onChange={(val) => patchC({ count: val })}
                          ariaLabel={`${disp.name}数量`}
                          className="w-14 h-9 rounded-lg border border-oni-border bg-oni-bg px-2 font-mono text-sm font-bold text-center text-oni-text-strong tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              critters: cur.critters.filter((x) => x.uid !== c.uid),
                            }))
                          }
                          aria-label={`移除${disp.name}`}
                          className="p-2 text-oni-text-subtle active:text-oni-heat"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {showEnvSpecs && <EnvSpecLine spec={getCritterEnvSpec(c.critterId)} compact />}

                      <ResponsiveSelect
                        mode="mobile"
                        title={`${disp.name} 食谱路线`}
                        value={c.dietId}
                        options={spec.diets
                          .filter((d) => !d.dlc || enabledDlcs.includes(d.dlc) || d.id === c.dietId)
                          .map((d) => ({ value: d.id, label: d.label }))}
                        onChange={(v) => {
                          const nextExtras = (c.extraDiets || []).filter((ed) => ed.dietId !== v);
                          patchC({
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
                        const existingExtras = c.extraDiets || [];
                        const usedIds = new Set<string>([
                          c.dietId,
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
                                      patchC({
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
                              <ResponsiveSelect
                                mode="mobile"
                                title="添加内部循环次食谱"
                                ariaLabel="添加内部循环次食谱"
                                placeholder="+ 吃内部循环"
                                value=""
                                options={addableDiets.map((d) => ({
                                  value: d.id,
                                  label: d.label.split('(')[0].trim(),
                                  description: d.label,
                                  searchText: `${d.label} ${d.id}`,
                                }))}
                                onChange={(picked) => {
                                  if (!picked) return;
                                  const nextExtras: ExtraCritterDietSlot[] = [
                                    ...existingExtras,
                                    { dietId: picked },
                                  ];
                                  patchC({ extraDiets: nextExtras });
                                }}
                                className="border-dashed text-oni-text-muted max-w-full"
                              />
                            )}
                          </div>
                        );
                      })()}

                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => patchC({ tameHappy: !c.tameHappy })}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                            c.tameHappy
                              ? 'border-oni-bio bg-oni-bio/12 text-oni-bio'
                              : 'border-oni-border bg-oni-bg text-oni-text-muted'
                          }`}
                        >
                          {c.tameHappy ? '驯化快乐' : '野生/未梳理'}
                        </button>
                        {spec.isAquatic && (
                          <button
                            type="button"
                            onClick={() => patchC({ aquaticGroomed: !c.aquaticGroomed })}
                            className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                              c.aquaticGroomed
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

                      {advOpen && (
                        <div className="space-y-2 pt-2 border-t border-oni-border/60">
                          <ResponsiveSelect
                            mode="mobile"
                            title="幸福度加成"
                            value={String(c.happinessBonus ?? 0)}
                            options={getHappinessBonusOptions(spec.id).map((o) => ({
                              value: String(o.bonus),
                              label: o.label,
                            }))}
                            onChange={(v) => patchC({ happinessBonus: Number(v) })}
                            className="w-full"
                          />
                          {metrics?.canLayEggs && (
                            <>
                              <ResponsiveSelect
                                mode="mobile"
                                title="多余蛋处理方式"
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
                                onChange={(v) => patchC({ eggMode: v as ResolvedEggOutputMode })}
                                className="w-full"
                              />
                              <ResponsiveSelect
                                mode="mobile"
                                title="孵化加速方式"
                                value={c.incubationBoost || 'natural'}
                                options={[
                                  { value: 'natural', label: '自然地面孵化 (1×)' },
                                  { value: 'cuddle_pip', label: '毛绒树鼠拥抱 (2×)' },
                                  { value: 'incubator_lullaby', label: '通电孵化器摇篮曲 (5×)' },
                                ]}
                                onChange={(v) =>
                                  patchC({ incubationBoost: v as IncubationBoostMode })
                                }
                                className="w-full"
                              />
                            </>
                          )}
                          {spec.id === 'seaquine' && (
                            <ResponsiveSelect
                              mode="mobile"
                              title="海马抽卵浆策略"
                              value={c.seaquineMilkMode || 'sustain_milk'}
                              options={(
                                ['none', 'sustain_milk', 'full_milk'] as SeaquineMilkMode[]
                              ).map((m) => ({ value: m, label: getSeaquineMilkModeLabel(m) }))}
                              onChange={(v) => patchC({ seaquineMilkMode: v as SeaquineMilkMode })}
                              className="w-full"
                            />
                          )}

                          {/* Egg shell -> Lime toggle */}
                          {metrics && metrics.eggShellKgPerCycle > 0 && (
                            <div className="flex items-center gap-2 flex-wrap">
                              <button
                                type="button"
                                onClick={() => {
                                  const nextOpts = { ...(c.processingOptions || {}) };
                                  if (nextOpts.egg_shell === 'egg_shell_to_lime') {
                                    delete nextOpts.egg_shell;
                                  } else {
                                    nextOpts.egg_shell = 'egg_shell_to_lime';
                                  }
                                  patchC({ processingOptions: nextOpts });
                                }}
                                className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                                  c.processingOptions?.egg_shell === 'egg_shell_to_lime'
                                    ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen'
                                    : 'border-oni-border bg-oni-bg text-oni-text-muted'
                                }`}
                              >
                                {c.processingOptions?.egg_shell === 'egg_shell_to_lime'
                                  ? '✓ 蛋壳自动磨石灰'
                                  : '蛋壳磨石灰'}
                              </button>
                            </div>
                          )}

                          {/* Specific byproduct processing groups */}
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
                                          const nextOpts = { ...(c.processingOptions || {}) };
                                          delete nextOpts[grp.inputMaterialId];
                                          patchC({ processingOptions: nextOpts });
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
                                            patchC({
                                              processingOptions: {
                                                ...(c.processingOptions || {}),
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
                        </div>
                      )}

                      {/* Always-Visible Critter -> Plant / Live-Prey Pairing */}
                      {(hasHarvestPairing || hasLivePlant || hasLivePrey) && (
                        <div className="space-y-2">
                          {hasLivePrey && diet?.livePrey && (() => {
                            const lp = diet.livePrey;
                            const preyCompKey = `prey:${c.uid}`;
                            const chosenPreyId = resolvePreferredPreyCritterId(
                              lp,
                              c.preferredPreyCritterId,
                            );
                            const preySpec = CRITTER_MAP[chosenPreyId];
                            const compatiblePrey = lp.compatiblePreyIds
                              .map((id) => CRITTER_MAP[id])
                              .filter(
                                (x): x is NonNullable<typeof x> =>
                                  Boolean(x) &&
                                  (enabledDlcs.includes(x.dlc) || x.id === chosenPreyId),
                              );
                            const loopRow = analysis.livePredationLoops.find(
                              (row) => row.predatorUid === c.uid,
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
                                    活体捕食配套：{preySpec?.name.split('(')[0].trim() || chosenPreyId}（已隐藏）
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
                                  <ResponsiveSelect
                                    mode="mobile"
                                    title="选择活体猎物物种"
                                    ariaLabel="选择活体猎物物种"
                                    value={chosenPreyId}
                                    searchPlaceholder="搜索猎物名称..."
                                    options={compatiblePrey.map((pc) => {
                                      const k = getCritterEffectivePreyKcal(lp, pc.id);
                                      const isBabyOnly = !!lp.babyOnlyPreyIds?.includes(pc.id);
                                      const shortLabel = pc.name.split('(')[0].trim();
                                      const descParts: string[] = [];
                                      if (isBabyOnly) descParts.push('仅幼体（成体不吃）');
                                      if (lp.consumptionUnit === 'kcal' && k > 0) {
                                        descParts.push(`${k} kcal`);
                                      }
                                      return {
                                        value: pc.id,
                                        label: `${shortLabel}${isBabyOnly ? ' · 仅幼体' : ''}${
                                          lp.consumptionUnit === 'kcal' && k > 0
                                            ? ` (${k} kcal)`
                                            : ''
                                        }`,
                                        description:
                                          descParts.length > 0 ? descParts.join(' · ') : undefined,
                                        searchText: `${pc.name} ${pc.enName || ''} ${pc.id}${
                                          isBabyOnly ? ' 仅幼体 baby' : ''
                                        }`,
                                        icon: (
                                          <EntityIcon
                                            category="critter"
                                            entityId={pc.id}
                                            name={shortLabel}
                                            size={20}
                                          />
                                        ),
                                      };
                                    })}
                                    onChange={(nextPreyId) =>
                                      patchC({ preferredPreyCritterId: nextPreyId })
                                    }
                                    className="text-oni-power max-w-full flex-1 min-w-[160px]"
                                  />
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
                                      onClick={() =>
                                        upsertLivePreyCritterInModule(chosenPreyId, reqHeads)
                                      }
                                      className="px-2.5 py-1.5 rounded-md bg-oni-power/15 border border-oni-power/50 text-oni-power font-medium text-xs"
                                    >
                                      + 一键补足 {totalBreeders} 只
                                      {preySpec?.name.split('(')[0].trim() || chosenPreyId}
                                    </button>
                                  )}
                                  {chosenPreyId === 'dartle' &&
                                    totalBreeders > 0 &&
                                    WIKI_PLANT_MAP['plant_dewdripper'] && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          upsertMatchingPlantInModule(
                                            'plant_dewdripper',
                                            totalBreeders * 2,
                                            { wild: false, flowerPot: false },
                                          )
                                        }
                                        className="px-2.5 py-1.5 rounded-md bg-oni-bio/15 border border-oni-bio/50 text-oni-bio font-medium text-xs"
                                      >
                                        + 配套露珠藤 ({totalBreeders * 2}株)
                                      </button>
                                    )}
                                </div>
                                {loopRow && (loopRow.overkillDeadMeatKgPerKill > 1e-4 || loopRow.isBabyOnlyPreferredPrey || (c.extraDiets?.length || 0) > 0) && (
                                  <div className="text-[11px] text-oni-heat/90 space-y-0.5 pt-1 border-t border-oni-power/20">
                                    {loopRow.isBabyOnlyPreferredPrey && (
                                      <div>注意：仅幼体可被活体捕食，成体不满足食谱。</div>
                                    )}
                                    {loopRow.overkillDeadMeatKgPerKill > 1e-4 && (
                                      <div className="font-mono tabular-nums">
                                        整只击杀溢出掉死肉 {loopRow.overkillDeadMeatKgPerKill.toFixed(2)} kg/只 · 均摊排泄×{Math.round(loopRow.effectiveOutputMultiplier * 100)}%
                                      </div>
                                    )}
                                    {(c.extraDiets?.length || 0) > 0 && (
                                      <div>游戏内活体优先于死肉，先吃自产硬肉需限流活体投放。</div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                          {hasHarvestPairing && activeSupplier && feedMatId && (() => {
                            const supPlant = activeSupplier.plant;
                            const supWildOnly = isWildOnlyPlant(supPlant.id);
                            const supCanPot = canPlantUseFlowerPot(supPlant);
                            const exactDomestic = feedRequired / activeSupplier.amountPerCycle;
                            const exactWild = supWildOnly
                              ? exactDomestic
                              : feedRequired / (activeSupplier.amountPerCycle * 0.25);
                            const currentPlantedSupply = modulePlantOutputs[feedMatId] || 0;
                            const gap = feedRequired - currentPlantedSupply;
                            const isBalanced = gap <= 1e-3;

                            const existingModPlant = activeModule.plants.find(
                              (mp) => mp.plantId === supPlant.id,
                            );
                            const existingPerPlantRate = existingModPlant
                              ? computePlantEffectiveRates(supPlant, {
                                  count: 1,
                                  wild: existingModPlant.wild,
                                  flowerPot: existingModPlant.flowerPot,
                                  critterBoost: existingModPlant.critterBoost,
                                  farmerTouch: existingModPlant.farmerTouch,
                                  mutation: existingModPlant.mutation,
                                  spacedOutEnabled,
                                }).outputs.find((o) => o.materialId === feedMatId)
                                  ?.amountPerCycle || 0
                              : 0;
                            const existingHasCustomRate =
                              Boolean(existingModPlant) &&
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

                            const harvestCompKey = `harvest:${c.uid}`;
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
                                        ← {shortPlantName(supPlant.name)}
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
                                      label: `${shortPlantName(sup.plant.name)} (${formatRate(
                                        sup.amountPerCycle,
                                        feedMatId,
                                        timeUnit,
                                      )}/株)`,
                                    }))}
                                    onChange={(val) =>
                                      setSelectedSupplierByCritter((prev) => ({
                                        ...prev,
                                        [c.uid]: val,
                                      }))
                                    }
                                    className="w-full"
                                  />
                                )}

                                <div className="text-xs font-mono tabular-nums text-oni-text-muted flex flex-wrap gap-x-2 gap-y-0.5">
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
                                    <span className={isBalanced ? 'text-oni-bio' : 'text-oni-power'}>
                                      · 已产 {formatRate(currentPlantedSupply, feedMatId, timeUnit)}
                                      {isBalanced ? ' (已配平)' : ` (缺 ${formatRate(gap, feedMatId, timeUnit)})`}
                                    </span>
                                  )}
                                </div>

                                <div className="flex flex-wrap gap-1.5 pt-1 border-t border-oni-border/60">
                                  {supWildOnly ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        upsertMatchingPlantInModule(
                                          supPlant.id,
                                          Math.ceil(exactDomestic),
                                          { wild: true },
                                        )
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
                                          upsertMatchingPlantInModule(
                                            supPlant.id,
                                            Math.ceil(exactDomestic),
                                            { wild: false, flowerPot: false },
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
                                            upsertMatchingPlantInModule(
                                              supPlant.id,
                                              Math.ceil(exactDomestic),
                                              { wild: false, flowerPot: true },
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
                                          upsertMatchingPlantInModule(
                                            supPlant.id,
                                            Math.ceil(exactWild),
                                            { wild: true, flowerPot: false },
                                          )
                                        }
                                        className="px-2.5 py-1.5 rounded-md bg-oni-oxygen/12 border border-oni-oxygen/45 text-oni-oxygen font-medium text-xs"
                                      >
                                        + 野生 ({Math.ceil(exactWild)}株)
                                      </button>
                                    </>
                                  )}
                                  {existingHasCustomRate && exactExistingBoosted > 0 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        upsertMatchingPlantInModule(
                                          supPlant.id,
                                          Math.ceil(exactExistingBoosted),
                                          { wild: false, keepExistingBoosts: true },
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

                          {hasLivePlant && diet?.livePlant && (() => {
                            const liveSpec = resolveLivePlantSpec(diet.livePlant);
                            const reqDomExact = diet.livePlant.domesticPerCritter * c.count * mult;
                            const reqWildExact = diet.livePlant.wildPerCritter * c.count * mult;
                            const reqDom = Math.ceil(reqDomExact);
                            const reqWild = Math.ceil(reqWildExact);
                            const liveWildOnly = liveSpec ? isWildOnlyPlant(liveSpec.id) : false;
                            const liveCanPot = liveSpec ? canPlantUseFlowerPot(liveSpec) : false;
                            const existingLive = liveSpec
                              ? activeModule.plants.find((mp) => mp.plantId === liveSpec.id)
                              : undefined;
                            const existingLiveRates =
                              existingLive && liveSpec
                                ? computePlantEffectiveRates(liveSpec, {
                                    count: existingLive.count,
                                    wild: existingLive.wild,
                                    flowerPot: existingLive.flowerPot,
                                    critterBoost: existingLive.critterBoost,
                                    farmerTouch: existingLive.farmerTouch,
                                    mutation: existingLive.mutation,
                                    spacedOutEnabled,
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

                            const liveCompKey = `live:${c.uid}`;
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
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-oni-text-body min-w-0">
                                    <span className="inline-flex items-center gap-1 text-oni-bio font-semibold">
                                      <Sprout className="w-3.5 h-3.5 shrink-0" />
                                      畜舍活体直啃：{diet.livePlant.plantName}
                                    </span>
                                    {existingLive && (
                                      <span className="font-mono text-xs text-oni-text-muted">
                                        (已配 {existingLive.count} 株)
                                      </span>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => toggleCompanionHidden(liveCompKey)}
                                    aria-label="隐藏活体直啃配套植物模块"
                                    className="inline-flex items-center gap-1 px-2 py-1 min-h-[30px] rounded-md border border-oni-border bg-oni-surface text-xs text-oni-text-muted shrink-0"
                                  >
                                    <EyeOff className="w-3 h-3" />
                                    隐藏
                                  </button>
                                </div>
                                <div className="text-xs font-mono tabular-nums text-oni-text-muted">
                                  培育需 <strong className="text-oni-bio">{reqDomExact.toFixed(1)}</strong> 株 (建 {reqDom}) · 野生需{' '}
                                  <strong className="text-oni-oxygen">{reqWildExact.toFixed(1)}</strong> 株 (建 {reqWild})
                                </div>
                                {liveSpec && (
                                  <div className="flex flex-wrap gap-1.5 pt-1 border-t border-oni-border/60">
                                    {liveWildOnly ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          upsertMatchingPlantInModule(liveSpec.id, reqWild, { wild: true });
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
                                            upsertMatchingPlantInModule(liveSpec.id, reqDom, {
                                              wild: false,
                                              flowerPot: false,
                                            });
                                          }}
                                          className="px-2.5 py-1.5 rounded-md bg-oni-bio/15 border border-oni-bio/50 text-oni-bio font-medium text-xs"
                                        >
                                          + 配齐培育 ({reqDom}株)
                                        </button>
                                        {liveCanPot && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              upsertMatchingPlantInModule(liveSpec.id, reqDom, {
                                                wild: false,
                                                flowerPot: true,
                                              });
                                            }}
                                            className="px-2.5 py-1.5 rounded-md bg-oni-teal/15 border border-oni-teal/50 text-oni-teal font-medium text-xs"
                                          >
                                            + 花盆白嫖 ({reqDom}株)
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => {
                                            upsertMatchingPlantInModule(liveSpec.id, reqWild, {
                                              wild: true,
                                              flowerPot: false,
                                            });
                                          }}
                                          className="px-2.5 py-1.5 rounded-md bg-oni-oxygen/12 border border-oni-oxygen/45 text-oni-oxygen font-medium text-xs"
                                        >
                                          + 野生 ({reqWild}株)
                                        </button>
                                      </>
                                    )}
                                    {hasCustomLiveSpeed && reqBoosted > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          upsertMatchingPlantInModule(liveSpec.id, reqBoosted, {
                                            wild: false,
                                            keepExistingBoosts: true,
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
                        </div>
                      )}

                      {/* Quick Metrics Readout */}
                      {metrics && (
                        <div className="text-xs leading-relaxed font-mono tabular-nums text-oni-text-muted flex flex-wrap gap-x-2.5 gap-y-1">
                          {(dietBreakdown?.slots || [
                            {
                              slotIndex: 0,
                              dietId: diet?.id || c.dietId,
                              diet,
                              isPrimary: true,
                              share: 1,
                              effectiveScale: c.count * mult,
                              preferredPreyCritterId: c.preferredPreyCritterId,
                            },
                          ]).map((slot) => {
                            if (!slot.diet || slot.effectiveScale <= 1e-6) return null;
                            const activeSlotsCount = (dietBreakdown?.slots || []).filter(
                              (x) => x.effectiveScale > 1e-6,
                            ).length;
                            const pctTag =
                              activeSlotsCount > 1 ? `(${Math.round(slot.share * 100)}%)` : '';
                            if (slot.diet.input) {
                              return (
                                <span
                                  key={`mdin-${slot.dietId}`}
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
                                  key={`mdprey-${slot.dietId}`}
                                  className="text-oni-power font-medium"
                                >
                                  -捕食 {pSpec ? pSpec.name.split('(')[0].trim() : preyId}
                                  {pctTag} {heads.toFixed(2)}只/c
                                </span>
                              );
                            }
                            if (slot.diet.livePlant) {
                              return (
                                <span
                                  key={`mdlp-${slot.dietId}`}
                                  className="text-oni-heat/90 font-medium"
                                >
                                  -啃 {slot.diet.livePlant.plantName}
                                  {pctTag}{' '}
                                  {(
                                    slot.diet.livePlant.domesticPerCritter * slot.effectiveScale
                                  ).toFixed(1)}{' '}
                                  株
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
                            metrics.eggMode !== 'bin_heat_omelette' &&
                            metrics.eggMode !== 'crack_grill_omelette' &&
                            metrics.meatKgPerCycle > 0 && (
                              <span className="text-oni-power">
                                +{getEggModeShortLabel(metrics.eggMode)}(
                                {MATERIAL_MAP[metrics.meatMaterialId]?.name || '肉'}){' '}
                                {formatRate(metrics.meatKgPerCycle, metrics.meatMaterialId, timeUnit)}
                              </span>
                            )}
                          {metrics.canLayEggs &&
                            (metrics.eggMode === 'bin_heat_omelette' ||
                              metrics.eggMode === 'crack_grill_omelette') && (
                              <>
                                <span className="text-oni-bio">
                                  +{metrics.eggMode === 'bin_heat_omelette' ? '箱子失活生蛋' : '敲蛋生蛋'}{' '}
                                  {formatRate(metrics.rawEggKgPerCycle, 'raw_egg', timeUnit)}
                                </span>
                                {metrics.meatKgPerCycle > 0 && (
                                  <span className="text-oni-power">
                                    +老死补种肉{' '}
                                    {formatRate(metrics.meatKgPerCycle, metrics.meatMaterialId, timeUnit)}
                                  </span>
                                )}
                              </>
                            )}
                          {metrics.canLayEggs && (
                            <span className="text-oni-text-subtle">
                              幸福+{metrics.totalHappiness} ({metrics.adultFertilityPctPerCycle.toFixed(0)}%/c)
                            </span>
                          )}
                          {metrics.starvationPassiveOutput && (
                            <span className="text-oni-bio">
                              散养≈{Math.round(metrics.starvationTotalPeakCount)}只 (+
                              {MATERIAL_MAP[metrics.starvationPassiveOutput.materialId]?.name ||
                                metrics.starvationPassiveOutput.materialId}{' '}
                              {formatRate(
                                metrics.starvationPassiveOutput.amountPerCycle,
                                metrics.starvationPassiveOutput.materialId,
                                timeUnit,
                              )}
                              )
                            </span>
                          )}
                          {metrics.startup.steadyStateCycle !== null && (
                            <span className="text-oni-oxygen">
                              单蛋稳态 c{metrics.startup.steadyStateCycle}
                            </span>
                          )}
                          {metrics.drownBlockedWarning && (
                            <span className="text-oni-heat font-sans font-semibold inline-flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" />
                              不可淹死，请改用饿死或煎蛋
                            </span>
                          )}
                          {(procRes?.extraInputs || []).map((inp, idx) => (
                            <span key={`ein-${idx}`} className="text-oni-warm">
                              -加工耗 {MATERIAL_MAP[inp.materialId]?.name || inp.materialId}{' '}
                              {formatRate(inp.amountPerCycle, inp.materialId, timeUnit)}
                            </span>
                          ))}
                          {(procRes?.finalOutputs || []).map((out, idx) => (
                            <span
                              key={`out-${idx}`}
                              className={out.fromProcessor ? 'text-oni-oxygen' : 'text-oni-text-body'}
                            >
                              +{MATERIAL_MAP[out.materialId]?.name || out.materialId}{' '}
                              {formatRate(out.amountPerCycle, out.materialId, timeUnit)}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 3. Plants */}
          <section className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-oni-text-strong flex items-center gap-1.5">
                <Sprout className="w-4 h-4 text-oni-teal" />
                种植植物
              </h3>
              <span className="text-xs font-mono text-oni-text-subtle">
                {activeModule.plants.reduce((s, p) => s + p.count, 0)} 株
              </span>
            </div>

            <div className="flex items-center gap-2">
              <EntityPicker
                mode="mobile"
                options={plantOptions}
                value={effectiveAddPlantId}
                onChange={setAddPlantId}
                title="选择种植植物"
                searchPlaceholder="搜冰霜小麦、巨钳蚌、乔木树..."
                className="flex-1 min-w-0"
              />
              <button
                type="button"
                onClick={handleAddPlant}
                className="min-h-[44px] px-3.5 rounded-lg bg-oni-teal text-oni-on-accent text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                加植物
              </button>
            </div>

            {activeModule.plants.length > 0 && (
              <div className="divide-y divide-oni-border/70">
                {activeModule.plants.map((p) => {
                  const spec = WIKI_PLANT_MAP[p.plantId];
                  if (!spec) return null;
                  const disp = getPlantDisplay(spec);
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
                  const patchP = (patch: Partial<ModulePlantItem>) =>
                    patchActiveModule((cur) => ({
                      ...cur,
                      plants: cur.plants.map((x) => (x.uid === p.uid ? { ...x, ...patch } : x)),
                    }));

                  // Reverse Plant -> Critter capacity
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
                    <div key={p.uid} className="py-3 space-y-2.5">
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
                            patchActiveModule((cur) => {
                              const idx = cur.plants.findIndex((x) => x.uid === p.uid);
                              const cloned = {
                                ...p,
                                uid: `mp-dup-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                              };
                              const nextPlants = [...cur.plants];
                              nextPlants.splice(idx >= 0 ? idx + 1 : nextPlants.length, 0, cloned);
                              return { ...cur, plants: nextPlants };
                            })
                          }
                          aria-label={`复用${disp.name}`}
                          className="p-2 text-oni-text-subtle active:text-oni-oxygen"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              plants: cur.plants.filter((x) => x.uid !== p.uid),
                            }))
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
                        title="小动物授粉加速"
                        value={rates.critterBoost}
                        options={PLANT_CRITTER_BOOST_OPTIONS.map((o) => ({
                          value: o.id,
                          label: o.shortLabel,
                        }))}
                        onChange={(v) => patchP({ critterBoost: v as PlantCritterBoost })}
                        className="w-full"
                      />

                      {/* Plant Effective I/O Readout */}
                      <div className="text-xs font-mono tabular-nums flex flex-wrap gap-x-3 gap-y-1">
                        {rates.wildOnly ? (
                          <span className="text-oni-power">仅野生采集 · 零肥零水</span>
                        ) : rates.effectiveWild ? (
                          <span className="text-oni-oxygen">野生零肥无肥料消耗</span>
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
                        {(() => {
                          const spawner = getPlantSpawnedLivePreySpec(spec.id);
                          if (!spawner) return null;
                          const heads = computePlantLivePreyHeadsPerCycle(
                            p,
                            enabledDlcs.includes('spaced_out'),
                          );
                          if (heads <= 1e-6) return null;
                          const cName =
                            CRITTER_MAP[spawner.critterId]?.name.split('(')[0].trim() ||
                            spawner.critterId;
                          return (
                            <span className="text-oni-bio">
                              +产 活体{cName} {heads.toFixed(2)} 只/周期
                            </span>
                          );
                        })()}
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
                        const plantPreyKey = `plantPrey:${p.uid}`;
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
                        const loopRow = analysis.livePredationLoops.find(
                          (row) => row.predatorUid === p.uid,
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
                                活体捕食配套：{preySpec?.name.split('(')[0].trim() || chosenPreyId}（已隐藏）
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
                              <ResponsiveSelect
                                mode="mobile"
                                title="选择捕食植物活体猎物"
                                ariaLabel="选择捕食植物活体猎物"
                                value={chosenPreyId}
                                searchPlaceholder="搜索猎物名称..."
                                options={compatiblePrey.map((pc) => {
                                  const shortLabel = pc.name.split('(')[0].trim();
                                  return {
                                    value: pc.id,
                                    label: shortLabel,
                                    searchText: `${pc.name} ${pc.enName || ''} ${pc.id}`,
                                    icon: (
                                      <EntityIcon
                                        category="critter"
                                        entityId={pc.id}
                                        name={shortLabel}
                                        size={20}
                                      />
                                    ),
                                  };
                                })}
                                onChange={(nextPreyId) =>
                                  patchP({ preferredPreyCritterId: nextPreyId })
                                }
                                className="text-oni-power max-w-full flex-1 min-w-[140px]"
                              />
                              <span
                                className={`font-mono tabular-nums ${
                                  satisfied ? 'text-oni-bio' : 'text-oni-heat'
                                }`}
                              >
                                已供 {suppliedHeads.toFixed(2)} 只/c
                                {satisfied ? ' (已满足)' : ` (缺 ${deficitHeads.toFixed(2)})`}
                              </span>
                            </div>
                            {totalBreeders > 0 && (() => {
                              const plantSpawner = getPlantLivePreySpawnerForCritter(chosenPreyId);
                              const sourcePlantName = plantSpawner
                                ? WIKI_PLANT_MAP[plantSpawner.plantId]?.name.split('(')[0].trim() ||
                                  plantSpawner.plantId
                                : null;
                              return (
                                <button
                                  type="button"
                                  onClick={() =>
                                    upsertLivePreyCritterInModule(chosenPreyId, reqHeads)
                                  }
                                  className="px-2.5 py-1.5 rounded-md bg-oni-power/15 border border-oni-power/50 text-oni-power font-medium text-xs"
                                >
                                  + 一键补足 {totalBreeders}{' '}
                                  {sourcePlantName
                                    ? `株${sourcePlantName}`
                                    : `只${preySpec?.name.split('(')[0].trim() || chosenPreyId}`}
                                </button>
                              );
                            })()}
                          </div>
                        );
                      })()}

                      {/* Reverse Plant -> Critter 1-Click Pairing (with manual hide/expand) */}
                      {feedable.length > 0 && (() => {
                        const plantCompKey = `plant:${p.uid}`;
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
                                当前株数可稳定供养（一键配动物）：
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
                              {feedable.slice(0, 5).map((item) => {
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
                                        upsertMatchingCritterInModule(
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
          </section>

          {/* 4. Geysers */}
          <section className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-oni-text-strong flex items-center gap-1.5">
                <Droplets className="w-4 h-4 text-oni-mod" />
                间歇泉 / 火山供源
              </h3>
              <span className="text-xs font-mono text-oni-text-subtle">
                {activeModule.geysers.length} 组
              </span>
            </div>

            <div className="flex items-center gap-2">
              <EntityPicker
                mode="mobile"
                options={geyserOptions}
                value={addGeyserChoice}
                onChange={setAddGeyserChoice}
                title="选择要接入模块的间歇泉或火山"
                searchPlaceholder="搜盐水泉、天然气、铁火山..."
                className="flex-1 min-w-0"
              />
              <button
                type="button"
                onClick={handleAddGeyser}
                className="min-h-[44px] px-3.5 rounded-lg bg-oni-mod text-oni-on-accent text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                接入泉源
              </button>
            </div>

            {activeModule.geysers.length > 0 && (
              <div className="divide-y divide-oni-border/70">
                {activeModule.geysers.map((g) => {
                  const spec = GEYSER_MAP[g.geyserId];
                  const m = calculateGeyserMetrics(g);
                  if (!spec || !m) return null;
                  const disp = getGeyserDisplay(spec);
                  const patchG = (patch: Partial<GeyserInstance>) =>
                    patchActiveModule((cur) => ({
                      ...cur,
                      geysers: cur.geysers.map((x) =>
                        x.instanceId === g.instanceId ? { ...x, ...patch } : x,
                      ),
                    }));
                  return (
                    <div key={g.instanceId} className="py-3 space-y-2.5">
                      <div className="flex items-start gap-2.5">
                        <EntityIcon
                          category="geyser"
                          entityId={g.geyserId}
                          iconKey={spec.iconKey}
                          name={g.customLabel || disp.name}
                          accentColor={disp.dlcColor}
                          size={44}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold text-oni-text-strong truncate">
                            {g.customLabel || disp.name}
                          </div>
                          <div className="text-xs font-mono text-oni-mod tabular-nums mt-0.5">
                            均产 {formatRate(m.overallKgPerCycle, spec.outputMaterialId, timeUnit)}{' '}
                            · {Math.round(m.tunedTempC)}°C
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              geysers: cur.geysers.filter((x) => x.instanceId !== g.instanceId),
                            }))
                          }
                          aria-label="移除间歇泉"
                          className="p-2 text-oni-text-subtle active:text-oni-heat"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-oni-text-muted">地质调谐仪：</span>
                        <div className="inline-flex items-center gap-1">
                          {[0, 1, 2, 3, 4, 5].map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => patchG({ geotunerCount: n })}
                              className={`w-8 h-8 rounded-lg border font-mono text-xs font-semibold ${
                                (g.geotunerCount || 0) === n
                                  ? 'border-oni-mod bg-oni-mod text-oni-on-accent'
                                  : 'border-oni-border bg-oni-bg text-oni-text-muted'
                              }`}
                            >
                              {n}
                            </button>
                          ))}
                        </div>
                      </div>

                      {spec.twoStageDrill && (
                        <ResponsiveSelect
                          mode="mobile"
                          title="两段裂缝运行模式"
                          value={g.fissureStageMode || 'dual_cycle'}
                          options={[
                            { value: 'dual_cycle', label: '完整双段循环（产气 + 钻硫）' },
                            { value: 'gas_only', label: '仅第一阶段喷气' },
                            { value: 'drill_sulfur_only', label: '仅第二阶段钻硫' },
                          ]}
                          onChange={(v) => patchG({ fissureStageMode: v as FissureStageMode })}
                          className="w-full"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: Net Balance, Food Processing, Transport Estimator & BOM */}
      {subTab === 'balance' && (
        <MobileProductionBalanceTab
          activeModule={activeModule}
          activeBuildingMap={activeBuildingMap}
          analysis={analysis}
          enabledDlcs={enabledDlcs}
          timeUnit={timeUnit}
          basicFoodDupesFed={basicFoodDupesFed}
          moduleProducedMaterials={moduleProducedMaterials}
          hideCoolingCard={hideCoolingCard}
          onToggleHideCoolingCard={() => setHideCoolingCard((v) => !v)}
          hideTransportEstimator={hideTransportEstimator}
          onToggleHideTransportEstimator={() => setHideTransportEstimator((v) => !v)}
          showFullIoAndBom={showFullIoAndBom}
          onToggleShowFullIoAndBom={() => setShowFullIoAndBom((v) => !v)}
          showMachineDetails={showMachineDetails}
          pipeWireFactor={pipeWireFactor}
          onChangePipeWireFactor={setPipeWireFactor}
          onQuickAddPlantFromFood={handleQuickAddPlantFromFood}
          onChangeCoolingTargetTempC={handleChangeCoolingTargetTempC}
          onAddCoolingTurbines={handleAddCoolingTurbines}
          onAddCoolingAquatuners={handleAddCoolingAquatuners}
          onApplyPlasmaSmelt={handleApplyPlasmaSmelt}
          onAddMissingLogistics={handleAddMissingLogistics}
        />
      )}

      {/* Persistent Compact Balance Bar on Tab 1 */}
      {subTab === 'units' && (
        <button
          type="button"
          onClick={() => setSubTab('balance')}
          className="sticky bottom-2 w-full rounded-xl border border-oni-border-strong bg-oni-surface/95 backdrop-blur-xs shadow-lg px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
        >
          <div className="flex items-center gap-3 font-mono font-semibold tabular-nums min-w-0">
            <span className={analysis.netPowerW >= 0 ? 'text-oni-bio' : 'text-oni-power'}>
              电 {analysis.netPowerW >= 0 ? '+' : ''}
              {Math.round(analysis.netPowerW)}W
            </span>
            <span className={analysis.netHeatKdtu > 0 ? 'text-oni-heat' : 'text-oni-oxygen'}>
              热 {analysis.netHeatKdtu >= 0 ? '+' : ''}
              {analysis.netHeatKdtu.toFixed(1)}k
            </span>
            <span className="text-oni-text-muted">缺 {analysis.netInputs.length}</span>
            {basicFoodDupesFed > 0.01 && (
              <span className="text-oni-bio">供 {basicFoodDupesFed.toFixed(1)}人</span>
            )}
          </div>
          <span className="text-oni-oxygen font-semibold shrink-0 flex items-center gap-0.5">
            看收支
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>
      )}

      {/* Templates Bottom Sheet */}
      {templatesOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[105] flex items-end bg-black/55 backdrop-blur-[2px]"
            onClick={() => setTemplatesOpen(false)}
          >
            <div
              className="w-full h-[80dvh] rounded-t-2xl border-t border-oni-border bg-oni-surface flex flex-col overflow-hidden pb-safe-hb"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 px-4 pt-3 pb-2.5 border-b border-oni-border space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-oni-text-strong">
                    经典模块参考模板库 ({filteredTemplates.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setTemplatesOpen(false)}
                    aria-label="关闭模板库"
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-oni-text-muted"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {(['all', 'industrial', 'ranching', 'farming', 'hybrid'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setTemplateFilter(k)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border ${
                        templateFilter === k
                          ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen'
                          : 'border-oni-border bg-oni-bg text-oni-text-muted'
                      }`}
                    >
                      {k === 'all' ? '全部' : DOMAIN_META_MAP[k].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
                {filteredTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="rounded-xl border border-oni-border bg-oni-bg p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-oni-text-strong">{tpl.name}</div>
                        <div className="text-xs text-oni-text-muted mt-0.5">{tpl.subtitle}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleLoadTemplate(tpl)}
                        className="px-3 py-1.5 rounded-lg bg-oni-oxygen text-oni-on-accent text-xs font-semibold shrink-0"
                      >
                        导入
                      </button>
                    </div>
                    <p className="text-xs text-oni-text-subtle leading-relaxed">
                      {tpl.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Reverse Balancer Bottom Sheet */}
      {reverseOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[105] flex items-end bg-black/55 backdrop-blur-[2px]"
            onClick={() => setReverseOpen(false)}
          >
            <div
              className="w-full h-[85dvh] rounded-t-2xl border-t border-oni-border bg-oni-surface flex flex-col overflow-hidden pb-safe-hb"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 px-4 py-3 border-b border-oni-border flex items-center justify-between">
                <h3 className="text-base font-bold text-oni-text-strong">一键逆向产线配平</h3>
                <button
                  type="button"
                  onClick={() => setReverseOpen(false)}
                  aria-label="关闭逆向配平"
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-oni-text-muted"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto p-3">
                <ReverseBalancerPanel
                  enabledDlcs={enabledDlcs}
                  timeUnit={timeUnit}
                  onApplyToModule={(mode, payload) => {
                    patchActiveModule((cur) => ({
                      ...cur,
                      notes: payload.summaryNote,
                      buildings:
                        mode === 'replace'
                          ? payload.buildings
                          : [...cur.buildings, ...payload.buildings],
                      critters:
                        mode === 'replace'
                          ? payload.critters
                          : [...cur.critters, ...payload.critters],
                      plants:
                        mode === 'replace' ? payload.plants : [...cur.plants, ...payload.plants],
                    }));
                    setReverseOpen(false);
                    flash(mode === 'replace' ? '已替换当前模块单元' : '已追加到当前模块');
                  }}
                />
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
