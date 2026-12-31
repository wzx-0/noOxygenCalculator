import React, { useMemo, useState } from 'react';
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
  PencilRuler,
  Plus,
  Redo2,
  Sprout,
  Trash2,
  Truck,
  Undo2,
  Wrench,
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
} from '../data/activeCatalog';
import { CRITTERS, CRITTER_MAP } from '../data/critters';
import { DLC_LIST, SUPPORT_TOOLS } from '../data/dlcs';
import {
  calculateGeyserMetrics,
  createDefaultGeyserInstance,
} from '../data/geysers';
import { MODULE_DOMAIN_META } from '../data/modules';
import { EcoConverterSpec, WIKI_PLANTS, WIKI_PLANT_MAP } from '../data/plants';
import { useDisplayPrefs } from '../utils/uiPrefs';
import {
  AutoDutyBasis,
  BuildingEntry,
  ColonyModuleLink,
  DlcId,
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
} from '../types/oni';
import type { LinkModuleToColonyResult } from '../utils/ledgerSanitizer';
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
  resolveBuildingEffectiveRecipe,
  resolvePreferredPreyCritterId,
} from '../utils/calculations';
import {
  buildCrittersByFeedMaterial,
  buildCrittersByLivePlantId,
  buildPlantsByOutputMaterial,
  resolveLivePlantSpec,
} from '../utils/calc/ecoIndexes';
import { BuildingFuelSelector } from './BuildingFuelSelector';
import { BuildingMultiRecipePanel } from './BuildingMultiRecipePanel';
import { BuildingRecipeSelector } from './BuildingRecipeSelector';
import { BuildingStagesToggle } from './BuildingStagesToggle';
import { BuildingStochasticTable } from './BuildingStochasticTable';
import { MineProcessorQuickBar } from './MineProcessorQuickBar';
import { StochasticYieldModeSwitch } from './StochasticYieldModeSwitch';
import {
  getEggModeShortLabel,
  getHappinessBonusOptions,
  getSeaquineMilkModeLabel,
} from '../utils/critterLifecycle';
import {
  getBuildingDisplay,
  getCritterDisplay,
  getGeyserDisplay,
  getPlantDisplay,
} from '../utils/entityDisplay';
import {
  buildBuildingPickerOptions,
  buildCritterPickerOptions,
  buildGeyserPickerOptions,
  buildMaterialPickerOptions,
  buildPlantPickerOptions,
  buildWorkbenchPickerContext,
  resolveEffectivePickerValue,
  resolvePickerAddPlan,
} from '../utils/entityPickerOptions';
import {
  appendBuildingRecipeSlot,
  getBuildingSlots,
  hasMultipleRecipeSlots,
  pickSmartNextRecipeId,
  scaleBuildingCountResolvingOverload,
} from '../utils/recipeGrouping';
import { EntityPicker } from './EntityPicker';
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
import { EntityIcon } from './EntityIcon';
import { EntityLabel } from './EntityLabel';
import { EnvSpecLine } from './EnvSpecLine';
import { NumericInput } from './NumericInput';
import { PlantMutationSelector } from './PlantMutationSelector';
import { ReverseBalancerPanel } from './ReverseBalancerPanel';
import { ModuleEngineeringSummary } from './production/ModuleEngineeringSummary';
import { ReferenceTemplatesDrawer } from './production/ReferenceTemplatesDrawer';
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
} from '../utils/workbenchCalc';
import { hasParallelStages } from '../utils/calc/recipeResolver';

interface ProductionPlannerModuleProps {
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
  onOpenModuleInGraph: (id: string) => void;
  onOpenModuleInBlueprint?: (id: string) => void;
  linkedBlueprintName?: string | null;
  linkedBlueprintSummary?: {
    name: string;
    width: number;
    height: number;
    diffCount: number;
  } | null;
  includedModules?: ColonyModuleLink[];
  onLinkModuleToColony?: (moduleId: string, requiredDlcs: DlcId[]) => LinkModuleToColonyResult | null;
  onJumpToLedger?: () => void;
  onImportModuleToColony: (
    entries: BuildingEntry[],
    requiredDlcs: DlcId[],
    extra?: { ranches?: RanchEntry[]; geysers?: GeyserInstance[] },
  ) => void;
}

const DOMAIN_META_MAP = Object.fromEntries(
  MODULE_DOMAIN_META.map((d) => [d.id, d]),
) as Record<ModuleDomain, (typeof MODULE_DOMAIN_META)[number]>;

export const ProductionPlannerModule: React.FC<ProductionPlannerModuleProps> = ({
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
  onOpenModuleInGraph,
  onOpenModuleInBlueprint,
  linkedBlueprintName = null,
  linkedBlueprintSummary = null,
  includedModules = [],
  onLinkModuleToColony,
  onJumpToLedger,
  onImportModuleToColony,
}) => {
  const [domainFilter, setDomainFilter] = useState<'all' | ModuleDomain>('all');
  const [mobileModuleGridOpen, setMobileModuleGridOpen] = useState<boolean>(false);
  const [showTemplatesDrawer, setShowTemplatesDrawer] = useState<boolean>(false);
  const [showReverseBalancer, setShowReverseBalancer] = useState<boolean>(false);
  const [templateDomainFilter, setTemplateDomainFilter] = useState<'all' | ModuleDomain>('all');

  const [addGeyserChoice, setAddGeyserChoice] = useState<string>('wiki:salt_water_geyser');
  const [addBuildingId, setAddBuildingId] = useState<string>('electrolyzer');
  const [addCritterId, setAddCritterId] = useState<string>('stone_hatch');
  const [addPlantId, setAddPlantId] = useState<string>('plant_sleet_wheat');
  const [presetSectionHidden, setPresetSectionHidden] = useState<boolean>(true);
  const [presetFilterHidden, setPresetFilterHidden] = useState<boolean>(false);
  const [addPresetDir, setAddPresetDir] = useState<PresetFlowDirection>('input');
  const [addPresetMatId, setAddPresetMatId] = useState<string>('polluted_water');
  const [addPresetDisplayVal, setAddPresetDisplayVal] = useState<number>(600);
  const [selectedFilterPresetId, setSelectedFilterPresetId] = useState<string>('');
  const [presetFilterKind, setPresetFilterKind] = useState<'all' | PresetUnitKind>('all');
  const [presetFilterSearch, setPresetFilterSearch] = useState<string>('');
  const [pipeWireFactor, setPipeWireFactor] = useState<number>(DEFAULT_PIPE_WIRE_FACTOR);
  const [pushedBanner, setPushedBanner] = useState<string | null>(null);
  const [hideCoolingCard, setHideCoolingCard] = useState<boolean>(false);
  const [expandedCritterAdv, setExpandedCritterAdv] = useState<Record<string, boolean>>({});
  const [hiddenFeedableByPlantUid, setHiddenFeedableByPlantUid] = useState<Record<string, boolean>>(
    {},
  );
  const [hiddenCompanionByKey, setHiddenCompanionByKey] = useState<Record<string, boolean>>({});
  const toggleCompanionHidden = (key: string) =>
    setHiddenCompanionByKey((prev) => ({ ...prev, [key]: !prev[key] }));
  const [selectedSupplierByCritter, setSelectedSupplierByCritter] = useState<
    Record<string, string>
  >({});
  const {
    showEnvSpecs,
    showMachineDetails,
    hideTransportEstimator: hideTransportPanel,
    setHideTransportEstimator: setHideTransportPanel,
    showFullIoAndBom,
    setShowFullIoAndBom,
  } = useDisplayPrefs();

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

  const activeModule = useMemo(() => {
    return (
      customModules.find((m) => m.id === activeCustomModuleId) ||
      customModules[0] ||
      createBlankCustomModule('industrial', '我的自定义模块 #1')
    );
  }, [customModules, activeCustomModuleId]);

  const filteredMyModules = useMemo(() => {
    if (domainFilter === 'all') return customModules;
    return customModules.filter((m) => m.domain === domainFilter);
  }, [customModules, domainFilter]);

  const filteredRefTemplates = useMemo(() => {
    if (templateDomainFilter === 'all') return activeTemplates;
    return activeTemplates.filter((t) => t.domain === templateDomainFilter);
  }, [templateDomainFilter, activeTemplates]);

  const patchActiveModule = (updater: (cur: UserCustomModule) => UserCustomModule) => {
    const exists = customModules.some((m) => m.id === activeModule.id);
    if (!exists) {
      const nextMod = updater(activeModule);
      onChangeCustomModules([nextMod, ...customModules]);
      onSelectCustomModule(nextMod.id);
      return;
    }
    onChangeCustomModules(
      customModules.map((m) =>
        m.id === activeModule.id
          ? { ...updater(m), updatedAt: new Date().toISOString() }
          : m,
      ),
    );
  };

  const handleCreateBlank = (domain?: ModuleDomain) => {
    const dom = domain || (domainFilter === 'all' ? 'industrial' : domainFilter);
    const sameDomainCount = customModules.filter((m) => m.domain === dom).length + 1;
    const label = DOMAIN_META_MAP[dom].label;
    const created = createBlankCustomModule(dom, `我的${label} #${sameDomainCount}`);
    onChangeCustomModules([created, ...customModules]);
    onSelectCustomModule(created.id);
    setShowTemplatesDrawer(false);
    setPushedBanner(null);
  };

  const handleCloneFromTemplate = (tpl: ProductionModuleTemplate) => {
    const cloned = createCustomModuleFromTemplate(tpl, ' (自定义)');
    onChangeCustomModules([cloned, ...customModules]);
    onSelectCustomModule(cloned.id);
    setShowTemplatesDrawer(false);
    setPushedBanner(null);
  };

  const handleApplyReverseBalance = (
    mode: 'replace' | 'append',
    payload: {
      buildings: BuildingEntry[];
      critters: ModuleCritterItem[];
      plants: ModulePlantItem[];
      summaryNote: string;
    },
  ) => {
    patchActiveModule((cur) => {
      const noteLine = `[逆向配平] ${payload.summaryNote}`;
      const nextNotes = cur.notes ? `${cur.notes}\n${noteLine}` : noteLine;

      if (mode === 'replace') {
        return {
          ...cur,
          buildings: payload.buildings,
          critters: payload.critters,
          plants: payload.plants,
          notes: nextNotes,
        };
      }

      const nextBuildings = [...cur.buildings];
      for (const incoming of payload.buildings) {
        const idx = nextBuildings.findIndex(
          (b) =>
            b.buildingId === incoming.buildingId &&
            Math.abs((b.uptimePercent ?? 100) - (incoming.uptimePercent ?? 100)) < 0.01 &&
            !b.autoDutyFromFlow,
        );
        if (idx >= 0) {
          nextBuildings[idx] = {
            ...nextBuildings[idx],
            count: Number((nextBuildings[idx].count + incoming.count).toFixed(3)),
          };
        } else {
          nextBuildings.push(incoming);
        }
      }

      const nextCritters = [...cur.critters];
      for (const incoming of payload.critters) {
        const idx = nextCritters.findIndex(
          (c) =>
            c.critterId === incoming.critterId &&
            c.dietId === incoming.dietId &&
            Boolean(c.tameHappy) === Boolean(incoming.tameHappy) &&
            Boolean(c.aquaticGroomed) === Boolean(incoming.aquaticGroomed),
        );
        if (idx >= 0) {
          nextCritters[idx] = {
            ...nextCritters[idx],
            count: Number((nextCritters[idx].count + incoming.count).toFixed(3)),
          };
        } else {
          nextCritters.push(incoming);
        }
      }

      const nextPlants = [...cur.plants];
      for (const incoming of payload.plants) {
        const idx = nextPlants.findIndex(
          (p) => p.plantId === incoming.plantId && Boolean(p.wild) === Boolean(incoming.wild),
        );
        if (idx >= 0) {
          nextPlants[idx] = {
            ...nextPlants[idx],
            count: Number((nextPlants[idx].count + incoming.count).toFixed(3)),
          };
        } else {
          nextPlants.push(incoming);
        }
      }

      return {
        ...cur,
        buildings: nextBuildings,
        critters: nextCritters,
        plants: nextPlants,
        notes: nextNotes,
      };
    });
    setShowReverseBalancer(false);
    setPushedBanner(null);
  };

  const handleDuplicateModule = (mod: UserCustomModule) => {
    const copy = duplicateCustomModule(mod);
    onChangeCustomModules([copy, ...customModules]);
    onSelectCustomModule(copy.id);
  };

  const handleDeleteModule = (id: string) => {
    const remaining = customModules.filter((m) => m.id !== id);
    if (remaining.length === 0) {
      const fresh = createBlankCustomModule('industrial', '我的自定义模块 #1');
      onChangeCustomModules([fresh]);
      onSelectCustomModule(fresh.id);
      return;
    }
    onChangeCustomModules(remaining);
    if (activeCustomModuleId === id) {
      onSelectCustomModule(remaining[0].id);
    }
  };

  const analysis = useMemo(
    () =>
      computeCustomModuleAnalysis(
        activeModule,
        pipeWireFactor,
        enabledDlcs,
        stochasticYieldMode,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeModule, pipeWireFactor, enabledDlcs, stochasticYieldMode, contentPackVersion],
  );

  const workbenchPickerContext = useMemo(
    () =>
      buildWorkbenchPickerContext({
        flows: analysis.allRows,
        presetFlows: activeModule.presetFlows,
        critters: activeModule.critters,
        plants: activeModule.plants,
        enabledDlcs,
      }),
    [analysis.allRows, activeModule.presetFlows, activeModule.critters, activeModule.plants, enabledDlcs],
  );

  const buildingPickerOptions = useMemo(
    () => buildBuildingPickerOptions(activeBuildings, true, true, workbenchPickerContext),
    [activeBuildings, workbenchPickerContext],
  );
  const materialPickerOptions = useMemo(
    () => buildMaterialPickerOptions(activeMaterials),
    [activeMaterials],
  );
  const critterPickerOptions = useMemo(
    () => buildCritterPickerOptions(availableCritters, workbenchPickerContext),
    [availableCritters, workbenchPickerContext],
  );
  const plantPickerOptions = useMemo(
    () => buildPlantPickerOptions(availablePlants, workbenchPickerContext),
    [availablePlants, workbenchPickerContext],
  );
  const geyserPickerOptions = useMemo(
    () => buildGeyserPickerOptions(activeGeysers, analyzedGeysers, true),
    [activeGeysers, analyzedGeysers],
  );

  const effectiveAddBuildingId = resolveEffectivePickerValue(
    addBuildingId,
    buildingPickerOptions,
    activeBuildings[0]?.id || '',
  );
  const effectiveAddPresetMatId = activeMaterials.some((m) => m.id === addPresetMatId)
    ? addPresetMatId
    : activeMaterials[0]?.id || 'water';
  const effectiveAddCritterId = resolveEffectivePickerValue(
    addCritterId,
    critterPickerOptions,
    availableCritters[0]?.id || '',
  );
  const effectiveAddPlantId = resolveEffectivePickerValue(
    addPlantId,
    plantPickerOptions,
    availablePlants[0]?.id || '',
  );

  const activePresetFlows = activeModule.presetFlows || [];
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
    [presetSectionHidden, filterTargetDir, filterTargetMatId, filterTargetAmountPerCycle, enabledDlcs],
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
  };

  const handleAddBuilding = () => {
    const plan = resolvePickerAddPlan(effectiveAddBuildingId, buildingPickerOptions);
    const recipe = activeBuildingMap[plan.entityId];
    if (!recipe) return;
    const isLogisticsAuto = Boolean(
      recipe.logisticsSpec &&
        ['pump', 'loader', 'sweeper', 'filter', 'shutoff', 'cooling'].includes(
          recipe.logisticsSpec.role,
        ),
    );
    const isUnlimitedPhase = isUnlimitedPhaseChangeRecipe(recipe);
    const align = plan.autoAlign;
    // Automatically follow upstream supply for unlimited phase-change scenes or when upstream exists
    let autoSupplyMatch = isUnlimitedPhase;
    if (!align && !autoSupplyMatch && !recipe.logisticsSpec && recipe.inputs.length > 0) {
      let minSupplyRatio: number | null = null;
      for (const inp of recipe.inputs) {
        const produced = moduleProducedMaterials[inp.materialId] || 0;
        if (produced > 1e-6 && inp.amountPerCycle > 0) {
          const ratio = produced / inp.amountPerCycle;
          if (minSupplyRatio === null || ratio < minSupplyRatio) {
            minSupplyRatio = ratio;
          }
        }
      }
      if (minSupplyRatio !== null && minSupplyRatio > 0) {
        autoSupplyMatch = true;
      }
    }
    patchActiveModule((cur) => ({
      ...cur,
      buildings: [
        ...cur.buildings,
        {
          instanceId: `ub-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          buildingId: recipe.id,
          count: align?.suggestedCount ?? 1,
          uptimePercent: align?.suggestedUptimePercent ?? Math.round(recipe.defaultUptime * 100),
          autoDutyFromFlow: align
            ? isLogisticsAuto || Boolean(align.autoDutyBasis)
            : isLogisticsAuto || autoSupplyMatch,
          ...(align?.autoDutyBasis ? { autoDutyBasis: align.autoDutyBasis } : {}),
          ...(align?.autoDutyMaterialId ? { autoDutyMaterialId: align.autoDutyMaterialId } : {}),
          ...(plan.matchedFuelId || align?.matchedFuelId
            ? { selectedFuelId: plan.matchedFuelId || align?.matchedFuelId }
            : {}),
          supportEnabled: false,
          supportStacks: 1,
        },
      ],
    }));
  };

  const handleAddMissingLogistics = () => {
    const missing = buildMissingLogisticsEntries(analysis);
    if (missing.length === 0) return;
    patchActiveModule((cur) => {
      const nextBuildings = [...cur.buildings];
      for (const m of missing) {
        const idx = nextBuildings.findIndex((b) => b.buildingId === m.buildingId);
        if (idx >= 0) {
          nextBuildings[idx] = {
            ...nextBuildings[idx],
            count: nextBuildings[idx].count + m.count,
            autoDutyFromFlow: true,
          };
        } else {
          nextBuildings.push(m);
        }
      }
      return { ...cur, buildings: nextBuildings };
    });
  };

  const handleChangeCoolingTargetTempC = (nextTempC: number) => {
    patchActiveModule((cur) => ({
      ...cur,
      coolingTargetTempC: Math.max(0, Math.min(300, nextTempC)),
    }));
  };

  const handleAddCoolingTurbines = (targetCount: number, exactCount: number) => {
    patchActiveModule((cur) =>
      applyCoolingEquipmentToModule(
        cur,
        'steam_turbine',
        targetCount,
        exactCount,
        analysis.coolingAnalysis.hasOpenSteamSource,
      ),
    );
  };

  const handleAddCoolingAquatuners = (targetCount: number, exactCount: number) => {
    patchActiveModule((cur) =>
      applyCoolingEquipmentToModule(cur, 'thermo_aquatuner', targetCount, exactCount),
    );
  };

  const handleApplyPlasmaSmelt = (plan: PlasmaSmeltPlan) => {
    patchActiveModule((cur) => applyPlasmaSmeltingToModule(cur, plan));
  };

  const handleApplyMineProcessorPlan = (plan: MineProcessorPlan) => {
    patchActiveModule((cur) => applyMineProcessorPlanToModule(cur, plan));
  };

  const handleAddCritter = () => {
    const plan = resolvePickerAddPlan(effectiveAddCritterId, critterPickerOptions);
    const spec = CRITTER_MAP[plan.entityId];
    if (!spec) return;
    const matchedDiet =
      plan.matchedDietId && spec.diets.some((d) => d.id === plan.matchedDietId)
        ? plan.matchedDietId
        : spec.diets[0]?.id || '';
    const defaultCount = Math.max(1, Math.min(8, Math.floor(96 / Math.max(1, spec.tilesPerCritter))));
    patchActiveModule((cur) => ({
      ...cur,
      critters: [
        ...cur.critters,
        {
          uid: `uc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          critterId: spec.id,
          dietId: matchedDiet,
          count: plan.autoAlign?.suggestedCount ?? defaultCount,
          tameHappy: true,
          aquaticGroomed: spec.isAquatic,
          eggMode: 'hatch_meat',
        },
      ],
    }));
  };

  const handleAddPlant = () => {
    const plan = resolvePickerAddPlan(effectiveAddPlantId, plantPickerOptions);
    const spec = WIKI_PLANT_MAP[plan.entityId];
    if (!spec) return;
    patchActiveModule((cur) => ({
      ...cur,
      plants: [
        ...cur.plants,
        {
          uid: `up-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          plantId: spec.id,
          count: plan.autoAlign?.suggestedCount ?? 6,
          wild: isWildOnlyPlant(spec.id),
        },
      ],
    }));
  };

  // Index enabled plants by output materialId for Critter -> Plant pairing & balancing
  const plantsByOutputMaterial = useMemo(
    () => buildPlantsByOutputMaterial(WIKI_PLANTS.filter((p) => enabledDlcs.includes(p.dlc))),
    [enabledDlcs],
  );

  // Total current output of each material from plants already inside the active module
  const modulePlantOutputs = useMemo(() => {
    const spacedOutEnabled = enabledDlcs.includes('spaced_out');
    const outMap: Record<string, number> = {};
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
        outMap[out.materialId] = (outMap[out.materialId] || 0) + out.amountPerCycle;
      }
    }
    return outMap;
  }, [activeModule.plants, enabledDlcs]);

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
  };

  const crittersByFeedMaterial = useMemo(
    () => buildCrittersByFeedMaterial(availableCritters, enabledDlcs),
    [availableCritters, enabledDlcs],
  );

  const crittersByLivePlantId = useMemo(
    () => buildCrittersByLivePlantId(availableCritters, enabledDlcs),
    [availableCritters, enabledDlcs],
  );

  const upsertMatchingCritterInModule = (
    critterId: string,
    dietId: string,
    count: number,
    isAquatic: boolean,
    _plantMode: 'domestic' | 'wild' = 'domestic',
  ) => {
    void _plantMode;
    const targetCount = Math.max(1, Math.floor(count));
    patchActiveModule((cur) => {
      const existing = cur.critters.find(
        (c) => c.critterId === critterId && c.dietId === dietId,
      );
      if (existing) {
        return {
          ...cur,
          critters: cur.critters.map((c) =>
            c.uid === existing.uid ? { ...c, count: targetCount } : c,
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
          },
        ],
      };
    });
  };

  const upsertLivePreyCritterInModule = (
    preyCritterId: string,
    deltaOrMinCount: number,
    mode: 'add' | 'set' = 'add',
  ) => {
    const safeCount = Math.max(1, Math.ceil(deltaOrMinCount));
    const plantSpawner = getPlantLivePreySpawnerForCritter(preyCritterId);
    if (plantSpawner) {
      patchActiveModule((cur) => {
        const existingPlant = cur.plants.find(
          (x) => x.plantId === plantSpawner.plantId && !x.wild,
        ) || cur.plants.find((x) => x.plantId === plantSpawner.plantId);
        if (existingPlant) {
          const nextCount =
            mode === 'add'
              ? existingPlant.count + safeCount
              : Math.max(existingPlant.count, safeCount);
          return {
            ...cur,
            plants: cur.plants.map((x) =>
              x.uid === existingPlant.uid ? { ...x, count: nextCount } : x,
            ),
          };
        }
        return {
          ...cur,
          plants: [
            ...cur.plants,
            {
              uid: `up-prey-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              plantId: plantSpawner.plantId,
              count: safeCount,
              wild: false,
            },
          ],
        };
      });
      return;
    }

    const preySpec = CRITTER_MAP[preyCritterId];
    if (!preySpec) return;
    patchActiveModule((cur) => {
      const existing =
        cur.critters.find((x) => x.critterId === preyCritterId && x.eggMode === 'hatch_live_prey') ||
        cur.critters.find((x) => x.critterId === preyCritterId);
      if (existing) {
        const nextCount =
          mode === 'add' ? existing.count + safeCount : Math.max(existing.count, safeCount);
        return {
          ...cur,
          critters: cur.critters.map((x) =>
            x.uid === existing.uid
              ? {
                  ...x,
                  count: nextCount,
                  tameHappy: true,
                  aquaticGroomed: preySpec.isAquatic ? true : x.aquaticGroomed,
                  eggMode: 'hatch_live_prey',
                }
              : x,
          ),
        };
      }
      return {
        ...cur,
        critters: [
          ...cur.critters,
          {
            uid: `uc-prey-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            critterId: preySpec.id,
            dietId: preySpec.diets[0]?.id || '',
            count: safeCount,
            tameHappy: true,
            aquaticGroomed: preySpec.isAquatic,
            eggMode: 'hatch_live_prey',
          },
        ],
      };
    });
  };

  const handleQuickAddPlantFromFood = (plantId: string, count: number, wild: boolean) => {
    const spec = WIKI_PLANT_MAP[plantId];
    if (!spec || count <= 0) return;
    patchActiveModule((cur) => {
      const idx = cur.plants.findIndex((p) => p.plantId === plantId && p.wild === wild);
      if (idx >= 0) {
        return {
          ...cur,
          plants: cur.plants.map((p, i) =>
            i === idx ? { ...p, count: p.count + count } : p,
          ),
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
  };

  const handleAddGeyserToModule = () => {
    let added: GeyserInstance | null = null;
    if (addGeyserChoice.startsWith('user:')) {
      const instId = addGeyserChoice.slice(5);
      const found = analyzedGeysers.find((g) => g.instanceId === instId);
      if (found) {
        added = {
          ...found,
          instanceId: `ug-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        };
      }
    } else {
      const specId = addGeyserChoice.replace(/^wiki:/, '');
      added = createDefaultGeyserInstance(specId);
    }
    if (!added) return;
    patchActiveModule((cur) => ({
      ...cur,
      geysers: [...cur.geysers, added!],
    }));
  };

  const dlcNameMap = useMemo(
    () => Object.fromEntries(DLC_LIST.map((d) => [d.id, d.shortName])),
    [],
  );

  const moduleProducedMaterials = useMemo(() => {
    const map: Record<string, number> = {};
    for (const row of analysis.allRows) {
      if (row.produced > 0) map[row.materialId] = row.produced;
    }
    for (const pf of activeModule.presetFlows || []) {
      if (pf.direction === 'input' && pf.amountPerCycle > 0) {
        map[pf.materialId] = (map[pf.materialId] || 0) + pf.amountPerCycle;
      }
    }
    return map;
  }, [analysis.allRows, activeModule.presetFlows]);

  const moduleSuppliedMaterialIds = useMemo(
    () => new Set(Object.keys(moduleProducedMaterials)),
    [moduleProducedMaterials],
  );

  const currentModuleLink = useMemo(
    () => includedModules.find((l) => l.moduleId === activeModule.id) || null,
    [includedModules, activeModule.id],
  );

  const showBanner = (msg: string) => {
    setPushedBanner(msg);
    window.setTimeout(() => setPushedBanner((cur) => (cur === msg ? null : cur)), 3200);
  };

  const handlePushToColony = () => {
    if (onLinkModuleToColony) {
      const res = onLinkModuleToColony(activeModule.id, analysis.requiredDlcs);
      if (!res) return;
      if (res.status === 'added') {
        showBanner(`已按模块关联并入总账：「${res.moduleName}」×1套`);
      } else if (res.status === 'reenabled') {
        showBanner(`已在总账重新启用模块：「${res.moduleName}」（×${res.copies}套）`);
      } else {
        showBanner(`「${res.moduleName}」已在总账中（×${res.copies}套），可在总账调套数或移出`);
      }
      return;
    }

    const clonedBuildings = activeModule.buildings.map((b, i) => {
      const detail = analysis.buildingDetails[b.instanceId];
      if (detail?.slotDetails && detail.slotDetails.length > 1 && b.extraRecipes && b.extraRecipes.length > 0) {
        const primarySlot = detail.slotDetails[0];
        return {
          ...b,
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
          instanceId: `imp-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
        };
      }
      return {
        ...b,
        uptimePercent: detail?.autoDutyActive
          ? roundDutyPctForInput(detail.effectiveDutyPct)
          : b.uptimePercent,
        instanceId: `imp-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
      };
    });
    const clonedRanches: RanchEntry[] = activeModule.critters.map((c, i) => ({
      instanceId: `imp-r-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
      critterId: c.critterId,
      dietId: c.dietId,
      count: c.count,
      tameHappy: c.tameHappy,
      aquaticGroomed: c.aquaticGroomed,
      happinessBonus: c.happinessBonus,
      plantMode: 'domestic',
      eggMode: c.eggMode ?? 'hatch_meat',
      incubationBoost: c.incubationBoost,
      seaquineMilkMode: c.seaquineMilkMode,
      processingOptions: c.processingOptions ? { ...c.processingOptions } : undefined,
    }));
    const clonedGeysers = activeModule.geysers.map((g, i) => ({
      ...g,
      instanceId: `imp-g-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
    }));
    if (
      clonedBuildings.length === 0 &&
      clonedRanches.length === 0 &&
      clonedGeysers.length === 0
    ) {
      return;
    }
    onImportModuleToColony(clonedBuildings, analysis.requiredDlcs, {
      ranches: clonedRanches,
      geysers: clonedGeysers,
    });
    showBanner('已并入综合收支表');
  };

  const unitCount = getCustomModuleUnitCount(activeModule);
  const activeDomMeta = DOMAIN_META_MAP[activeModule.domain];

  return (
    <div className="space-y-5">
      {/* Header + Primary Create Blank Button */}
      <div className="flex flex-col lg:flex-row lg:flex-wrap lg:items-end justify-between gap-4">
        <div className="min-w-[240px]">
          <h1 className="text-xl font-bold text-oni-text-strong tracking-tight">
            自定义模块工作台
          </h1>
          <p className="text-xs text-oni-text-muted mt-0.5">
            自由组合机器、动物、植物与间歇泉，实时核算净收支与电力平衡。
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          {(onUndoModules || onRedoModules) && (
            <div className="col-span-2 sm:col-span-1 inline-flex items-center rounded-md border border-oni-border bg-oni-surface p-0.5 shrink-0">
              <button
                type="button"
                onClick={onUndoModules}
                disabled={!canUndoModules}
                title="撤销模块改动 (Ctrl+Z)"
                aria-label="撤销模块改动"
                className="inline-flex items-center justify-center w-8 h-8 rounded-sm text-oni-text-body hover:text-oni-text-strong hover:bg-oni-surface-hover disabled:opacity-35 disabled:pointer-events-none transition-colors"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onRedoModules}
                disabled={!canRedoModules}
                title="重做模块改动 (Ctrl+Shift+Z)"
                aria-label="重做模块改动"
                className="inline-flex items-center justify-center w-8 h-8 rounded-sm text-oni-text-body hover:text-oni-text-strong hover:bg-oni-surface-hover disabled:opacity-35 disabled:pointer-events-none transition-colors"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => handleCreateBlank()}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-md bg-oni-bio hover:bg-oni-bio-hover text-ui font-bold text-oni-on-accent transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>新建空白模块</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowReverseBalancer((v) => !v);
              setShowTemplatesDrawer(false);
            }}
            className={`inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-md border text-ui font-medium transition-colors whitespace-nowrap shrink-0 ${
              showReverseBalancer
                ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen'
                : 'border-oni-border bg-oni-surface text-oni-text-body hover:text-oni-text-strong hover:border-oni-border-strong'
            }`}
          >
            <GitBranch className="w-3.5 h-3.5" />
            <span>一键逆向配平</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowTemplatesDrawer((v) => !v);
              setShowReverseBalancer(false);
            }}
            className={`inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-md border text-ui font-medium transition-colors whitespace-nowrap shrink-0 ${
              showTemplatesDrawer
                ? 'border-oni-power bg-oni-power/15 text-oni-power'
                : 'border-oni-border bg-oni-surface text-oni-text-body hover:text-oni-text-strong hover:border-oni-border-strong'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>参考模板库 ({activeTemplates.length})</span>
          </button>

          <button
            type="button"
            onClick={handlePushToColony}
            disabled={unitCount === 0}
            className={`inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-md disabled:opacity-40 text-ui font-semibold transition-colors whitespace-nowrap shrink-0 ${
              currentModuleLink?.enabled
                ? 'border border-oni-bio/50 bg-oni-bio/15 text-oni-bio hover:bg-oni-bio/22'
                : 'bg-oni-oxygen hover:bg-oni-oxygen-hover text-oni-on-accent'
            }`}
          >
            {currentModuleLink?.enabled ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>已并入总账 (×{Number(currentModuleLink.copies.toFixed(1))}套)</span>
              </>
            ) : currentModuleLink && !currentModuleLink.enabled ? (
              <>
                <span>重新启用并入</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            ) : (
              <>
                <span>并入综合收支表</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </div>
      </div>

      {pushedBanner && (
        <div className="rounded-lg border border-oni-bio/40 bg-oni-bio/10 px-3.5 py-2 text-xs font-medium text-oni-bio flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <Check className="w-4 h-4 shrink-0" />
            <span className="truncate">{pushedBanner}</span>
          </span>
          {onJumpToLedger && (
            <button
              type="button"
              onClick={onJumpToLedger}
              className="shrink-0 underline font-semibold hover:opacity-80"
            >
              前往总账管理 →
            </button>
          )}
        </div>
      )}

      {/* Collapsible Multi-tier Reverse Production Balancer */}
      {showReverseBalancer && (
        <ReverseBalancerPanel
          enabledDlcs={enabledDlcs}
          timeUnit={timeUnit}
          onApplyToModule={handleApplyReverseBalance}
          onClose={() => setShowReverseBalancer(false)}
        />
      )}

      {/* Collapsible Optional Reference Templates Drawer (Clone into My Modules) */}
      <ReferenceTemplatesDrawer
        open={showTemplatesDrawer}
        enabledDlcs={enabledDlcs}
        dlcNameMap={dlcNameMap}
        activeTemplatesCount={activeTemplates.length}
        filteredTemplates={filteredRefTemplates}
        templateDomainFilter={templateDomainFilter}
        onChangeTemplateDomainFilter={setTemplateDomainFilter}
        onCloneTemplate={handleCloneFromTemplate}
      />

      {/* Sleek Single-Line Domain Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 rounded-md border border-oni-border bg-oni-surface p-1 overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setDomainFilter('all')}
            className={`inline-flex items-center gap-1.5 h-7 px-3 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              domainFilter === 'all'
                ? 'bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                : 'text-oni-text-muted hover:text-oni-text-strong'
            }`}
          >
            <span>全部模块</span>
            <span className="font-mono text-xs opacity-80">{customModules.length}</span>
          </button>

          {MODULE_DOMAIN_META.map((dom) => {
            const count = customModules.filter((m) => m.domain === dom.id).length;
            const active = domainFilter === dom.id;
            return (
              <button
                key={dom.id}
                type="button"
                title={dom.desc}
                onClick={() => setDomainFilter(dom.id)}
                className={`inline-flex items-center gap-1.5 h-7 px-3 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-oni-bg text-oni-text-strong font-semibold'
                    : 'text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                <span style={active ? { color: dom.accent } : undefined}>{dom.label}</span>
                <span className="font-mono text-xs opacity-80">{count}</span>
              </button>
            );
          })}
        </div>
        {onChangeStochasticYieldMode && analysis.hasStochasticBuildings && (
          <StochasticYieldModeSwitch
            mode={stochasticYieldMode}
            onChange={onChangeStochasticYieldMode}
          />
        )}
      </div>

      {/* My Saved Custom Modules: Mobile Dropdown + Optional 2-Col Grid */}
      <div className="md:hidden rounded-lg border border-oni-border bg-oni-surface p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex items-center gap-1.5 text-xs">
            <span style={{ color: activeDomMeta.accent }} className="font-semibold shrink-0">
              {activeDomMeta.label}
            </span>
            <span className="text-oni-text-subtle">·</span>
            <span className="font-mono text-oni-text-subtle tabular-nums truncate">
              {unitCount === 0
                ? '空白模块'
                : `${activeModule.buildings.length}机 · ${activeModule.critters.length}兽 · ${activeModule.plants.length}植 · ${activeModule.geysers.length}泉`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileModuleGridOpen((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-oni-border bg-oni-bg text-xs text-oni-text-body shrink-0 whitespace-nowrap"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>{mobileModuleGridOpen ? '收起列表' : `全部 (${filteredMyModules.length})`}</span>
            {mobileModuleGridOpen ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        {filteredMyModules.length > 0 ? (
          <div className="flex items-center gap-2">
            <select
              aria-label="切换当前自定义模块"
              value={
                filteredMyModules.some((m) => m.id === activeModule.id)
                  ? activeModule.id
                  : filteredMyModules[0].id
              }
              onChange={(e) => {
                onSelectCustomModule(e.target.value);
                setPushedBanner(null);
              }}
              className="flex-1 min-w-0 rounded-md border border-oni-border-strong bg-oni-bg px-3 py-2 text-sm font-semibold text-oni-text-strong focus:outline-none focus:border-oni-oxygen"
            >
              {filteredMyModules.map((mod) => {
                const modUnits = getCustomModuleUnitCount(mod);
                const summary =
                  modUnits === 0
                    ? '空白'
                    : `${mod.buildings.length}机 ${mod.critters.length}兽 ${mod.plants.length}植 ${mod.geysers.length}泉`;
                return (
                  <option key={mod.id} value={mod.id}>
                    [{DOMAIN_META_MAP[mod.domain].label.replace('模块', '')}] {mod.name} ({summary})
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              title="复制当前模块副本"
              aria-label="复制当前模块副本"
              onClick={() => handleDuplicateModule(activeModule)}
              className="inline-flex items-center justify-center w-10 h-10 rounded-md border border-oni-border bg-oni-bg text-oni-text-muted active:text-oni-text-strong shrink-0"
            >
              <Copy className="w-4 h-4" />
            </button>
            <button
              type="button"
              title="删除当前模块"
              aria-label="删除当前模块"
              onClick={() => handleDeleteModule(activeModule.id)}
              className="inline-flex items-center justify-center w-10 h-10 rounded-md border border-oni-border bg-oni-bg text-oni-text-muted active:text-oni-heat shrink-0"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => handleCreateBlank()}
            className="w-full rounded-md border border-dashed border-oni-border bg-oni-bg/60 px-3 py-2.5 text-xs text-oni-text-muted inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>
              当前分类暂无模块，点击新建
              {domainFilter === 'all' ? '空白模块' : DOMAIN_META_MAP[domainFilter].label}
            </span>
          </button>
        )}

        {mobileModuleGridOpen && (
          <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-oni-border">
            {filteredMyModules.map((mod) => {
              const active = mod.id === activeModule.id;
              const domMeta = DOMAIN_META_MAP[mod.domain];
              const modUnits = getCustomModuleUnitCount(mod);
              return (
                <div
                  key={mod.id}
                  style={active ? { borderColor: domMeta.accent } : undefined}
                  className={`rounded-md border px-3 py-2.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-oni-surface text-oni-text-strong ring-1 ring-inset ring-oni-border/30'
                      : 'bg-oni-surface-alt border-oni-border text-oni-text-body'
                  }`}
                  onClick={() => {
                    onSelectCustomModule(mod.id);
                    setPushedBanner(null);
                    setMobileModuleGridOpen(false);
                  }}
                >
                  <div className="flex items-center justify-between gap-1 text-xs">
                    <span style={{ color: domMeta.accent }} className="font-semibold truncate">
                      {domMeta.label}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        title="复制副本"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDuplicateModule(mod);
                        }}
                        className="p-1 text-oni-text-subtle active:text-oni-text-strong"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="删除模块"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteModule(mod.id);
                        }}
                        className="p-1 text-oni-text-subtle active:text-oni-heat"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-1 text-ui font-semibold text-oni-text-strong truncate">
                    {mod.name}
                  </div>
                  <div className="mt-0.5 text-xs font-mono text-oni-text-subtle tabular-nums truncate">
                    {modUnits === 0
                      ? '空白模块'
                      : `${mod.buildings.length}机 · ${mod.critters.length}兽 · ${mod.plants.length}植 · ${mod.geysers.length}泉`}
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              onClick={() => {
                handleCreateBlank();
                setMobileModuleGridOpen(false);
              }}
              className="rounded-md border border-dashed border-oni-border hover:border-oni-bio bg-oni-bg/60 px-3 py-3 text-xs text-oni-text-muted hover:text-oni-bio transition-colors inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>
                新建{domainFilter === 'all' ? '空白模块' : DOMAIN_META_MAP[domainFilter].label}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* My Saved Custom Modules Strip (Desktop / Tablet Symmetric Grid) */}
      <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
        {filteredMyModules.map((mod) => {
          const active = mod.id === activeModule.id;
          const domMeta = DOMAIN_META_MAP[mod.domain];
          const modUnits = getCustomModuleUnitCount(mod);
          return (
            <div
              key={mod.id}
              style={active ? { borderColor: domMeta.accent } : undefined}
              className={`rounded-md border px-3 py-2.5 transition-colors cursor-pointer ${
                active
                  ? 'bg-oni-surface text-oni-text-strong'
                  : 'bg-oni-surface-alt border-oni-border text-oni-text-body hover:border-oni-border-strong'
              }`}
              onClick={() => {
                onSelectCustomModule(mod.id);
                setPushedBanner(null);
              }}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span style={{ color: domMeta.accent }} className="font-semibold">
                  {domMeta.label}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="复制副本"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDuplicateModule(mod);
                    }}
                    className="p-0.5 text-oni-text-subtle hover:text-oni-text-strong"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="删除模块"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteModule(mod.id);
                    }}
                    className="p-0.5 text-oni-text-subtle hover:text-oni-heat"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="mt-1 text-ui font-semibold text-oni-text-strong truncate">{mod.name}</div>
              <div className="mt-0.5 text-xs font-mono text-oni-text-subtle tabular-nums">
                {modUnits === 0
                  ? '空白模块（待添加单元）'
                  : `${mod.buildings.length}机 · ${mod.critters.length}兽 · ${mod.plants.length}植 · ${mod.geysers.length}泉`}
              </div>
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => handleCreateBlank()}
          className="rounded-lg border border-dashed border-oni-border hover:border-oni-bio bg-oni-bg/60 px-4 py-3 text-ui text-oni-text-muted hover:text-oni-bio transition-colors inline-flex items-center justify-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>
            新建{domainFilter === 'all' ? '空白模块' : DOMAIN_META_MAP[domainFilter].label}
          </span>
        </button>
      </div>

      {/* Active Custom Module Editor */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT: Editable Metadata + 4 Free-Form Entity Builders */}
        <div className="xl:col-span-7 space-y-4">
          {/* Editable Module Identity & Notes Card */}
          <section className="rounded-lg border border-oni-border bg-oni-surface p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex-1 min-w-[200px]">
                <label className="block text-xs text-oni-text-subtle mb-1">
                  自定义模块名称（实时自动保存）
                </label>
                <input
                  type="text"
                  value={activeModule.name}
                  onChange={(e) =>
                    patchActiveModule((cur) => ({ ...cur, name: e.target.value }))
                  }
                  placeholder="输入你的模块名称（如：盐水5调谐淡化发电站）"
                  className="w-full h-9 rounded-md border border-oni-border bg-oni-bg px-3 text-sm font-semibold text-oni-text-strong focus:outline-none focus:border-oni-bio"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0 pt-5">
                <button
                  type="button"
                  onClick={() => setPresetSectionHidden((v) => !v)}
                  className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-md border text-xs font-medium whitespace-nowrap transition-colors ${
                    !presetSectionHidden
                      ? 'border-oni-power/50 bg-oni-power/10 text-oni-power hover:bg-oni-power/20'
                      : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong hover:border-oni-border-strong'
                  }`}
                >
                  {presetSectionHidden ? (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>
                        预设输入输出{activePresetFlows.length > 0 ? ` (${activePresetFlows.length})` : ''}
                      </span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>
                        隐藏预设栏{activePresetFlows.length > 0 ? ` (${activePresetFlows.length})` : ''}
                      </span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenModuleInGraph(activeModule.id)}
                  className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-oni-oxygen/50 bg-oni-oxygen/10 hover:bg-oni-oxygen/20 text-oni-oxygen text-xs font-medium whitespace-nowrap"
                >
                  <Network className="w-3.5 h-3.5" />
                  <span>在关系导图中编辑</span>
                </button>
                {onOpenModuleInBlueprint && (() => {
                  const bpName = linkedBlueprintSummary?.name || linkedBlueprintName;
                  const bpDiffCount = linkedBlueprintSummary?.diffCount ?? 0;
                  const bpSizeText = linkedBlueprintSummary
                    ? `（${linkedBlueprintSummary.width}×${linkedBlueprintSummary.height}）`
                    : '';
                  const hasDiff = Boolean(bpName) && bpDiffCount > 0;
                  return (
                    <button
                      type="button"
                      onClick={() => onOpenModuleInBlueprint(activeModule.id)}
                      title={
                        bpName
                          ? hasDiff
                            ? `跳转至关联蓝图「${bpName}」${bpSizeText}：画布与当前工作台存在 ${bpDiffCount} 项数量差异`
                            : `跳转至关联蓝图「${bpName}」${bpSizeText}：已与当前工作台实体同步`
                          : '为当前模块新建空白蓝图画布，并在左侧生成工作台待摆清单'
                      }
                      className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border text-xs font-medium whitespace-nowrap transition-colors ${
                        hasDiff
                          ? 'border-oni-power/60 bg-oni-power/10 hover:bg-oni-power/20 text-oni-power'
                          : 'border-oni-bio/50 bg-oni-bio/10 hover:bg-oni-bio/20 text-oni-bio'
                      }`}
                    >
                      <PencilRuler className="w-3.5 h-3.5 shrink-0" />
                      <span>{bpName ? '打开关联蓝图' : '新建蓝图画布'}</span>
                      {bpName && (
                        <span
                          className={`px-1.5 py-0.5 rounded-full font-mono tabular-nums text-[10px] font-bold ${
                            hasDiff
                              ? 'bg-oni-power/20 text-oni-power'
                              : 'bg-oni-bio/20 text-oni-bio'
                          }`}
                        >
                          {hasDiff ? `差异 ${bpDiffCount}` : '已同步'}
                        </span>
                      )}
                    </button>
                  );
                })()}
                <button
                  type="button"
                  onClick={() =>
                    patchActiveModule((cur) => ({
                      ...cur,
                      buildings: [],
                      critters: [],
                      plants: [],
                      geysers: [],
                      extraBom: [],
                    }))
                  }
                  className="h-8 px-2.5 rounded-md border border-oni-border text-xs text-oni-text-muted hover:text-oni-heat hover:border-oni-heat/50 whitespace-nowrap"
                >
                  清空单元
                </button>
              </div>
            </div>

            {/* Domain Switcher */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-oni-text-muted mr-1">模块类型：</span>
              {MODULE_DOMAIN_META.map((dom) => {
                const active = activeModule.domain === dom.id;
                return (
                  <button
                    key={dom.id}
                    type="button"
                    onClick={() =>
                      patchActiveModule((cur) => ({ ...cur, domain: dom.id }))
                    }
                    style={active ? { borderColor: dom.accent, color: dom.accent } : undefined}
                    className={`h-7 px-2.5 rounded-md border text-xs transition-colors ${
                      active
                        ? 'bg-oni-bg font-semibold'
                        : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                    }`}
                  >
                    {dom.label}
                  </button>
                );
              })}
            </div>

            {/* Editable Notes */}
            <div>
              <label className="block text-xs text-oni-text-subtle mb-1">
                设计笔记 / 管线温控思路（可选）
              </label>
              <textarea
                rows={2}
                value={activeModule.notes}
                onChange={(e) =>
                  patchActiveModule((cur) => ({ ...cur, notes: e.target.value }))
                }
                placeholder="记录你的设计思路、温度控制条件、自动化阈值或房间尺寸..."
                className="w-full rounded-md border border-oni-border bg-oni-bg px-3 py-1.5 text-ui text-oni-text-body placeholder-oni-text-subtle focus:outline-none focus:border-oni-oxygen"
              />
            </div>
          </section>

          {/* 0. Preset External Input / Target Output & Hideable Related Units Filter Bar */}
          {!presetSectionHidden && (
          <section className="rounded-lg border border-oni-border bg-oni-surface p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-sm font-semibold text-oni-text-strong">
                  预设外部输入 / 目标输出
                </h2>
                <span className="text-xs font-mono text-oni-text-subtle">
                  {activePresetFlows.length} 条
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPresetSectionHidden(true)}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-oni-border bg-oni-bg text-xs text-oni-text-muted hover:text-oni-text-strong hover:border-oni-border-strong transition-colors whitespace-nowrap shrink-0"
              >
                <EyeOff className="w-3.5 h-3.5" />
                <span>隐藏此栏</span>
              </button>
            </div>

            <p className="text-xs text-oni-text-subtle leading-relaxed">
              作为外部边界目标驱动下方设备自动效率、功耗分析并追踪达标进度；最终模块净收支与基地总账仍按真实建筑/动植物核算。
            </p>

                {/* Add Preset Form */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-md border border-oni-border bg-oni-bg p-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setAddPresetDir('input')}
                      className={`h-7 px-2.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                        addPresetDir === 'input'
                          ? 'bg-oni-power/20 text-oni-power border border-oni-power/40'
                          : 'text-oni-text-muted hover:text-oni-text-strong border border-transparent'
                      }`}
                    >
                      预设输入
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddPresetDir('output')}
                      className={`h-7 px-2.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                        addPresetDir === 'output'
                          ? 'bg-oni-bio/20 text-oni-bio border border-oni-bio/40'
                          : 'text-oni-text-muted hover:text-oni-text-strong border border-transparent'
                      }`}
                    >
                      目标输出
                    </button>
                  </div>

                  <EntityPicker
                    mode="desktop"
                    options={materialPickerOptions}
                    value={effectiveAddPresetMatId}
                    onChange={setAddPresetMatId}
                    title="选择预设物质"
                    searchPlaceholder="搜物质（污染水、氧气、煤炭、石油、食物）..."
                    ariaLabel="选择预设外部输入或目标输出的物质"
                    accentClass="focus:border-oni-oxygen"
                    className="flex-1 min-w-[180px]"
                  />

                  <div className="inline-flex items-center gap-1 shrink-0">
                    <NumericInput
                      min={0}
                      max={1000000000}
                      step={timeUnit === 'g_per_sec' ? 50 : 10}
                      allowDecimal
                      value={addPresetDisplayVal}
                      onChange={setAddPresetDisplayVal}
                      className="w-24 h-8 rounded-md border border-oni-border bg-oni-bg px-2 text-ui font-mono text-oni-text-strong text-right"
                    />
                    <span className="text-xs font-mono text-oni-text-subtle whitespace-nowrap">
                      {getPresetUnitLabel(effectiveAddPresetMatId, timeUnit)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddPresetFlow}
                    className="inline-flex items-center gap-1 h-8 px-3 rounded-md border border-oni-oxygen/60 bg-oni-oxygen/10 text-oni-oxygen hover:bg-oni-oxygen/20 text-ui font-medium whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    添加预设
                  </button>
                </div>

                {/* Active Presets List */}
                {activePresetFlows.length > 0 && (
                  <div className="divide-y divide-oni-border rounded border border-oni-border bg-oni-bg/40">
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
                          className={`px-3 py-2 flex flex-wrap items-center justify-between gap-2 transition-colors ${
                            isSelected ? 'bg-oni-oxygen/5' : ''
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <span
                              className={`px-2 py-0.5 rounded-md border text-xs font-semibold shrink-0 ${
                                isIn
                                  ? 'border-oni-power/40 bg-oni-power/10 text-oni-power'
                                  : 'border-oni-bio/40 bg-oni-bio/10 text-oni-bio'
                              }`}
                            >
                              {isIn ? '预设输入' : '目标输出'}
                            </span>
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              <EntityIcon
                                category="material"
                                entityId={pf.materialId}
                                iconKey={mat?.iconKey}
                                name={mat?.name || pf.materialId}
                                size={20}
                              />
                              <span className="text-ui font-medium text-oni-text-strong truncate">
                                {mat?.name || pf.materialId}
                              </span>
                            </span>
                            <div className="inline-flex items-center gap-1">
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
                                className="w-20 h-7 rounded-md border border-oni-border bg-oni-bg px-2 text-xs font-mono text-oni-text-strong text-right"
                              />
                              <span className="text-xs font-mono text-oni-text-subtle">
                                {unitLabel}
                              </span>
                            </div>
                            {statusText && (
                              <span
                                className={`px-2 py-0.5 rounded-md border text-xs font-mono ${statusColorClass}`}
                              >
                                {statusText}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedFilterPresetId(pf.id);
                                setPresetFilterHidden(false);
                              }}
                              className={`h-7 px-2.5 rounded-md border text-xs transition-colors whitespace-nowrap ${
                                isSelected && !presetFilterHidden
                                  ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-medium'
                                  : 'border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-text-strong'
                              }`}
                            >
                              筛选单位
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                patchActiveModule((cur) => ({
                                  ...cur,
                                  presetFlows: (cur.presetFlows || []).filter((x) => x.id !== pf.id),
                                }))
                              }
                              title="删除此预设"
                              className="p-1.5 rounded-md text-oni-text-subtle hover:text-oni-heat hover:bg-oni-heat/10 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Independently Hideable Related Units Filter Bar (Buildings + Critters + Plants) */}
                <div className="rounded-md border border-oni-border bg-oni-bg/50 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0 text-xs">
                      <span className="font-semibold text-oni-text-strong">
                        关联单位筛选栏
                      </span>
                      <span className="text-xs text-oni-text-subtle">
                        · {filterTargetDir === 'input' ? '消耗' : '产出'}「
                        {MATERIAL_MAP[filterTargetMatId]?.name || filterTargetMatId}」的建筑 / 动物 / 植物
                      </span>
                      <span className="text-xs font-mono text-oni-text-subtle">
                        ({presetCandidateCounts.all} 项)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPresetFilterHidden((v) => !v)}
                      className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-text-muted hover:text-oni-text-strong transition-colors whitespace-nowrap shrink-0"
                    >
                      {presetFilterHidden ? (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>展开筛选栏</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>隐藏筛选栏</span>
                        </>
                      )}
                    </button>
                  </div>

                  {!presetFilterHidden && (
                    <>
                      {/* Switch between multiple presets + Kind Filter Tabs */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1">
                          {(
                            [
                              { id: 'all', label: `全部 (${presetCandidateCounts.all})` },
                              { id: 'building', label: `建筑 (${presetCandidateCounts.building})` },
                              { id: 'critter', label: `动物 (${presetCandidateCounts.critter})` },
                              { id: 'plant', label: `植物 (${presetCandidateCounts.plant})` },
                            ] as const
                          ).map((tab) => (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setPresetFilterKind(tab.id)}
                              className={`h-7 px-2.5 rounded-md border text-xs transition-colors whitespace-nowrap ${
                                presetFilterKind === tab.id
                                  ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-medium'
                                  : 'border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-text-strong'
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
                            className="w-40 h-7 rounded-md border border-oni-border bg-oni-surface px-2.5 text-xs text-oni-text-body placeholder-oni-text-subtle focus:outline-none focus:border-oni-oxygen"
                          />
                        )}
                      </div>

                      {filteredPresetCandidates.length === 0 ? (
                        <div className="text-xs text-oni-text-subtle py-2 text-center">
                          当前启用的 DLC / 分类下暂无{filterTargetDir === 'input' ? '消耗' : '产出'}「
                          {MATERIAL_MAP[filterTargetMatId]?.name || filterTargetMatId}」的单位。
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-0.5">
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
                            const existingCount =
                              cand.kind === 'building'
                                ? activeModule.buildings
                                    .filter((b) => b.buildingId === cand.id)
                                    .reduce((s, b) => s + b.count, 0)
                                : cand.kind === 'critter'
                                  ? activeModule.critters
                                      .filter(
                                        (c) =>
                                          c.critterId === cand.id &&
                                          (!cand.dietId || c.dietId === cand.dietId),
                                      )
                                      .reduce((s, c) => s + c.count, 0)
                                  : activeModule.plants
                                      .filter((p) => p.plantId === cand.id)
                                      .reduce((s, p) => s + p.count, 0);

                            return (
                              <div
                                key={cand.key}
                                className="rounded-md border border-oni-border bg-oni-surface px-2.5 py-2 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span
                                      className={`px-1.5 py-0.5 rounded border text-xs font-medium shrink-0 ${kindBadge.cls}`}
                                    >
                                      {kindBadge.text}
                                    </span>
                                    <EntityIcon
                                      category={cand.kind}
                                      entityId={cand.id}
                                      name={cand.name}
                                      size={20}
                                    />
                                    <span className="text-ui font-medium text-oni-text-strong truncate">
                                      {cand.name}
                                    </span>
                                    {existingCount > 0 && (
                                      <span className="text-xs font-mono text-oni-bio shrink-0">
                                        已有×{existingCount}
                                      </span>
                                    )}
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
                                  className="h-7 px-2.5 rounded-md border border-oni-oxygen/50 bg-oni-oxygen/10 text-oni-oxygen hover:bg-oni-oxygen/20 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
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

          {/* 1. Buildings & Thermal Phase-Change / Cracking */}
          <section className="rounded-lg border border-oni-border bg-oni-surface p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-oni-text-strong">
                机器建筑与热力相变 / 裂解工艺
              </h2>
              <div className="flex items-center gap-2">
                {activeModule.buildings.some((b) => {
                  const r = activeBuildingMap[b.buildingId];
                  const d = analysis.buildingDetails[b.instanceId];
                  return (
                    r &&
                    !r.logisticsSpec &&
                    r.inputs.length > 0 &&
                    !b.autoDutyFromFlow &&
                    d?.flowSuggestedDutyPct !== null &&
                    d?.flowSuggestedDutyPct !== undefined
                  );
                }) && (
                  <button
                    type="button"
                    onClick={() =>
                      patchActiveModule((cur) => ({
                        ...cur,
                        buildings: cur.buildings.map((b) => {
                          const r = activeBuildingMap[b.buildingId];
                          const d = analysis.buildingDetails[b.instanceId];
                          if (
                            r &&
                            !r.logisticsSpec &&
                            r.inputs.length > 0 &&
                            d?.flowSuggestedDutyPct !== null &&
                            d?.flowSuggestedDutyPct !== undefined
                          ) {
                            return { ...b, autoDutyFromFlow: true };
                          }
                          return b;
                        }),
                      }))
                    }
                    title="将所有消耗模块内已有产出的加工设备切换为自动计算运行效率"
                    className="h-7 px-2.5 rounded-md border border-oni-oxygen/50 bg-oni-oxygen/10 text-oni-oxygen hover:bg-oni-oxygen/20 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                  >
                    按模块产出自动算效率
                  </button>
                )}
                <span className="text-xs font-mono text-oni-text-subtle">
                  {activeModule.buildings.length} 组
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <EntityPicker
                mode="desktop"
                options={buildingPickerOptions}
                value={effectiveAddBuildingId}
                onChange={setAddBuildingId}
                title="选择设备、传输机器或相变工艺"
                searchPlaceholder="搜设备或原料/产出（净水器、气泵、精炼器、相变）..."
                ariaLabel="选择要添加的设备、传输机器或相变工艺"
                accentClass="focus:border-oni-oxygen"
                className="flex-1 min-w-0"
              />
              <button
                type="button"
                onClick={handleAddBuilding}
                className="inline-flex items-center gap-1 px-3 py-2 rounded border border-oni-oxygen/60 bg-oni-oxygen/10 text-oni-oxygen hover:bg-oni-oxygen/20 text-xs font-medium whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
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
                />
              );
            })()}

            {activeModule.buildings.length > 0 && (
              <div className="divide-y divide-oni-border">
                {activeModule.buildings.map((entry) => {
                  const rawR = activeBuildingMap[entry.buildingId];
                  if (!rawR) return null;
                  const r =
                    resolveBuildingEffectiveRecipe(rawR, entry, stochasticYieldMode) || rawR;
                  const sup = r.supportCategory ? SUPPORT_TOOLS[r.supportCategory] : null;
                  const mult = getSupportMultiplier(entry);
                  const detail = analysis.buildingDetails[entry.instanceId];
                  const isLogisticsAuto = Boolean(
                    r.logisticsSpec &&
                      r.logisticsSpec.medium !== 'control' &&
                      ['pump', 'loader', 'sweeper', 'filter', 'shutoff', 'cooling'].includes(
                        r.logisticsSpec.role,
                      ),
                  );
                  const isClosedTurbineAuto = r.id === 'steam_turbine_closed_loop';
                  const isFlowAutoCapable =
                    !r.logisticsSpec && (r.inputs.length > 0 || r.outputs.length > 0);
                  const canAutoDuty = isLogisticsAuto || isClosedTurbineAuto || isFlowAutoCapable;
                  const effectiveBasis = resolveEffectiveAutoDutyBasis(entry, r);
                  const effectiveTargetMatId = resolveEffectiveAutoDutyMaterialId(
                    entry,
                    effectiveBasis,
                    r,
                  );
                  const basisIoList =
                    effectiveBasis === 'demand' ? r.outputs : r.inputs;
                  const uniqueBasisMats = Array.from(
                    new Set(basisIoList.map((io) => io.materialId)),
                  );
                  const limMatName = detail?.limitingMaterialId
                    ? MATERIAL_MAP[detail.limitingMaterialId]?.name || detail.limitingMaterialId
                    : null;
                  const recipeGroup = getBuildingRecipeGroupInfo(entry.buildingId, enabledDlcs);
                  const isMultiRecipe = Boolean(recipeGroup && hasMultipleRecipeSlots(entry));
                  const slots = isMultiRecipe ? getBuildingSlots(entry) : [];
                  const handleAddExtraRecipe =
                    recipeGroup && !r.logisticsSpec
                      ? () => {
                          const existingIds = getBuildingSlots(entry).map((s) => s.buildingId);
                          const nextId = pickSmartNextRecipeId(
                            recipeGroup,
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
                            buildings: cur.buildings.map((b) =>
                              b.instanceId === entry.instanceId
                                ? appendBuildingRecipeSlot(b, {
                                    buildingId: nextId,
                                    uptimePercent: hasSupplied ? 100 : remPct,
                                    autoDutyFromFlow: hasSupplied,
                                    autoDutyBasis: nextBasis ?? undefined,
                                  })
                                : b,
                            ),
                          }));
                        }
                      : undefined;
                  const hasSingleRecipeBody =
                    !isMultiRecipe &&
                    Boolean(
                      recipeGroup ||
                        (rawR.fuelOptions && rawR.fuelOptions.length > 1) ||
                        (rawR.stages && rawR.stages.length > 0) ||
                        Boolean(rawR.stochasticMeta) ||
                        (entry.autoDutyFromFlow && isFlowAutoCapable && effectiveBasis) ||
                        (showMachineDetails && (r.inputs.length > 0 || r.outputs.length > 0)),
                    );

                  return (
                    <div
                      key={entry.instanceId}
                      className="py-3 space-y-2 text-ui"
                    >
                      {/* Row 1: Unified Card Header (Left: Icon + Title + Tags | Right: Count + Efficiency + Actions) */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="min-w-0 flex-1 flex items-center flex-wrap gap-x-2 gap-y-1">
                          <EntityLabel display={getBuildingDisplay(r)} size="sm" iconSize={32} />
                          {isMultiRecipe && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-oni-oxygen/12 text-xs font-medium text-oni-oxygen tabular-nums leading-none">
                              多配方并行 ({slots.length})
                            </span>
                          )}
                          {r.category === 'thermal_phase' && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-oni-mod/12 text-xs font-medium text-oni-mod leading-none">
                              热力相变
                            </span>
                          )}
                          {r.logisticsSpec && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-oni-oxygen/10 text-xs font-medium text-oni-oxygen leading-none">
                              传输/辅助
                            </span>
                          )}
                          {r.vanillaOverrideSummary && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-oni-mod/12 text-xs font-medium text-oni-mod leading-none">
                              工业革命改写
                            </span>
                          )}
                          {r.requiresAllPipes && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-oni-power/12 text-xs font-medium text-oni-power leading-none">
                              需全管道连通
                            </span>
                          )}
                          {!isMultiRecipe && (() => {
                            const maxOutTemp = Math.max(
                              r.outputTempC ?? -999,
                              ...r.outputs.map((o) => o.outputTempC ?? -999),
                            );
                            return maxOutTemp >= 60 ? (
                              <span
                                title="高温出料默认温度（可在右侧蒸汽室降温分析卡中调整降温目标温度）"
                                className="inline-flex items-center px-1.5 py-0.5 rounded bg-oni-heat/10 text-xs font-mono tabular-nums text-oni-heat leading-none"
                              >
                                出料 {Math.round(maxOutTemp)}°C
                              </span>
                            ) : null;
                          })()}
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
                            const explain =
                              detail.autoDutyMode === 'supply'
                                ? `上游原料供给量达到当前满载处理能力的 ${pct}%（单台最多处理 100%），建议增配至 ${recCount} 台以完全消化原料`
                                : detail.autoDutyMode === 'demand'
                                  ? `下游消耗需求达到当前满载产出的 ${pct}%（单台最多产出 100%），建议增配至 ${recCount} 台以满足全部消耗`
                                  : `模块对应物流/温控流量达到当前满载运力的 ${pct}%，建议增配至 ${recCount} 台避免管线堵塞`;
                            return (
                              <span
                                title={explain}
                                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-oni-heat/12 border border-oni-heat/40 text-xs font-mono text-oni-heat"
                              >
                                <span>
                                  ⚠ {kindLabel} ({pct}% · 建议 {recCount} 台)
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    patchActiveModule((cur) => ({
                                      ...cur,
                                      buildings: cur.buildings.map((b) =>
                                        b.instanceId === entry.instanceId
                                          ? scaleBuildingCountResolvingOverload(b, recCount)
                                          : b,
                                      ),
                                    }));
                                  }}
                                  className="px-1.5 py-0.5 rounded-sm bg-oni-heat/20 hover:bg-oni-heat/35 text-oni-text-strong font-semibold"
                                  title={`一键将数量增配至 ${recCount} 台`}
                                >
                                  补至{recCount}台
                                </button>
                              </span>
                            );
                          })()}
                        </div>

                        {/* Right Controls (uniform h-7) */}
                        <div className="flex flex-wrap items-center justify-end sm:justify-start gap-1.5 shrink-0">
                          <NumericInput
                            min={1}
                            max={200}
                            defaultValue={1}
                            value={entry.count}
                            onChange={(val) =>
                              patchActiveModule((cur) => ({
                                ...cur,
                                buildings: cur.buildings.map((b) =>
                                  b.instanceId === entry.instanceId
                                    ? { ...b, count: val }
                                    : b,
                                ),
                              }))
                            }
                            ariaLabel={`${r.name}数量`}
                            className="w-14 h-7 rounded-md border border-oni-border bg-oni-surface px-2 font-mono text-xs text-oni-text-strong tabular-nums"
                          />
                          <span className="text-xs text-oni-text-subtle">台</span>

                          {isMultiRecipe || (rawR.stages && rawR.stages.length > 0) ? (
                            <span
                              data-testid="machine-overall-duty"
                              className={`inline-flex items-center justify-center min-w-[74px] h-7 rounded-md border px-2 font-mono text-xs font-medium tabular-nums whitespace-nowrap ${
                                detail?.overloaded
                                  ? 'border-oni-heat/50 bg-oni-heat/10 text-oni-heat font-semibold'
                                  : 'border-oni-oxygen/40 bg-oni-oxygen/10 text-oni-oxygen'
                              }`}
                              title={
                                rawR.stages && rawR.stages.length > 0 && !isMultiRecipe
                                  ? detail?.overloaded
                                    ? `单阶段最大需求 ${formatDutyPct(detail.rawTotalDemandPct ?? 100)}%，建议增加设备台数`
                                    : `并行多阶段整机效率取各启用阶段最大值：${formatDutyPct(detail?.effectiveDutyPct ?? 0)}%`
                                  : detail?.overloaded
                                    ? `多配方需求合计 ${formatDutyPct(detail.rawTotalDemandPct ?? 100)}%，已按比例限产至 100%`
                                    : `多配方合计效率 ${formatDutyPct(detail?.effectiveDutyPct ?? 0)}%`
                              }
                            >
                              {detail?.overloaded
                                ? `超载 ${formatDutyPct(detail.rawTotalDemandPct ?? 100)}%`
                                : rawR.stages && rawR.stages.length > 0 && !isMultiRecipe
                                  ? `整机 ${formatDutyPct(detail?.effectiveDutyPct ?? 0)}%`
                                  : `合计 ${formatDutyPct(detail?.effectiveDutyPct ?? 0)}%`}
                            </span>
                          ) : (
                            <>
                              {canAutoDuty && (
                                <button
                                  type="button"
                                  title={
                                    isClosedTurbineAuto
                                      ? '开启后将按蒸汽室实际热负荷（液温调节器排热 + 精炼冷却液热 + 火山/间歇泉可提取热）自动推算蒸汽涡轮机发电与删热效率'
                                      : isLogisticsAuto
                                        ? '开启后将根据本模块实际气体/液体/固体/制冷负荷自动推算运行效率与平均功耗'
                                        : '开启后可选择按输入或按输出自动计算运行效率'
                                  }
                                  onClick={() =>
                                    patchActiveModule((cur) => ({
                                      ...cur,
                                      buildings: cur.buildings.map((b) =>
                                        b.instanceId === entry.instanceId
                                          ? {
                                              ...b,
                                              autoDutyFromFlow: !b.autoDutyFromFlow,
                                              autoDutyBasis:
                                                b.autoDutyBasis ??
                                                detail?.autoDutyBasis ??
                                                (r.inputs.length > 0 ? 'supply' : 'demand'),
                                            }
                                          : b,
                                      ),
                                    }))
                                  }
                                  className={`inline-flex items-center justify-center h-7 px-2 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                                    entry.autoDutyFromFlow
                                      ? 'border-oni-oxygen/70 bg-oni-oxygen/12 text-oni-oxygen'
                                      : isFlowAutoCapable &&
                                          detail?.flowSuggestedDutyPct !== null &&
                                          detail?.flowSuggestedDutyPct !== undefined
                                        ? 'border-oni-oxygen/50 text-oni-oxygen hover:bg-oni-oxygen/10'
                                        : 'border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-text-strong'
                                  }`}
                                >
                                  {entry.autoDutyFromFlow
                                    ? '自动%'
                                    : isFlowAutoCapable &&
                                        detail?.flowSuggestedDutyPct !== null &&
                                        detail?.flowSuggestedDutyPct !== undefined
                                      ? `${
                                          detail.autoDutyBasis === 'demand' || r.inputs.length === 0
                                            ? '按输出'
                                            : '按输入'
                                        } ${formatDutyPct(
                                          detail.isUnlimitedPhaseChange
                                            ? detail.flowSuggestedDutyPct
                                            : Math.min(100, detail.flowSuggestedDutyPct),
                                        )}%`
                                      : '手动%'}
                                </button>
                              )}

                              {detail?.autoDutyActive ? (
                                <span className="inline-flex items-center justify-center min-w-[54px] h-7 rounded-md border border-oni-oxygen/40 bg-oni-oxygen/10 px-2 font-mono text-xs font-medium text-oni-oxygen tabular-nums whitespace-nowrap">
                                  {formatDutyPct(detail.effectiveDutyPct)}%
                                </span>
                              ) : (
                                <>
                                  <NumericInput
                                    min={0}
                                    max={
                                      (detail?.isUnlimitedPhaseChange ??
                                      isUnlimitedPhaseChangeRecipe(r))
                                        ? MAX_UNLIMITED_PHASE_DUTY_PCT
                                        : 100
                                    }
                                    step={5}
                                    defaultValue={100}
                                    allowDecimal
                                    value={entry.uptimePercent}
                                    onChange={(val) =>
                                      patchActiveModule((cur) => ({
                                        ...cur,
                                        buildings: cur.buildings.map((b) =>
                                          b.instanceId === entry.instanceId
                                            ? {
                                                ...b,
                                                autoDutyFromFlow: false,
                                                uptimePercent: val,
                                              }
                                            : b,
                                        ),
                                      }))
                                    }
                                    ariaLabel={
                                      (detail?.isUnlimitedPhaseChange ??
                                      isUnlimitedPhaseChangeRecipe(r))
                                        ? `${r.name}相变倍率`
                                        : `${r.name}运行效率`
                                    }
                                    className={`${
                                      (detail?.isUnlimitedPhaseChange ??
                                      isUnlimitedPhaseChangeRecipe(r))
                                        ? 'w-16'
                                        : 'w-14'
                                    } h-7 rounded-md border border-oni-border bg-oni-surface px-2 font-mono text-xs text-oni-text-strong tabular-nums`}
                                  />
                                  <span className="text-xs text-oni-text-subtle">%</span>
                                </>
                              )}
                            </>
                          )}

                          {sup && (
                            <button
                              type="button"
                              title={`切换 ${sup.name}`}
                              onClick={() =>
                                patchActiveModule((cur) => ({
                                  ...cur,
                                  buildings: cur.buildings.map((b) =>
                                    b.instanceId === entry.instanceId
                                      ? { ...b, supportEnabled: !b.supportEnabled }
                                      : b,
                                  ),
                                }))
                              }
                              className={`inline-flex items-center justify-center w-7 h-7 rounded-md border transition-colors ${
                                entry.supportEnabled
                                  ? 'border-oni-bio bg-oni-bio/12 text-oni-bio'
                                  : 'border-oni-border text-oni-text-subtle hover:text-oni-text-strong'
                              }`}
                            >
                              <Wrench className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              patchActiveModule((cur) => ({
                                ...cur,
                                buildings: cur.buildings.filter(
                                  (b) => b.instanceId !== entry.instanceId,
                                ),
                              }))
                            }
                            aria-label="移除设备"
                            className="inline-flex items-center justify-center w-7 h-7 rounded-md text-oni-text-subtle hover:text-oni-heat hover:bg-oni-surface-hover transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Row 2: Full-Width Power / Heat / Status Telemetry (never squeezed by right controls, zero orphan dots) */}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-mono text-oni-text-subtle tabular-nums">
                        {isMultiRecipe ? (
                          <>
                            <span>
                              {detail
                                ? detail.avgPowerW < 0
                                  ? `均发 +${formatAvgPowerW(Math.abs(detail.avgPowerW))}W`
                                  : detail.peakPowerW === 0
                                    ? '0 W'
                                    : `均耗 ${formatAvgPowerW(detail.avgPowerW)}W`
                                : `额定 ${r.powerW}W`}
                              {showMachineDetails && detail && detail.peakPowerW > 0 && (
                                <span className="text-oni-power ml-1">
                                  (共用峰值 {Math.round(detail.peakPowerW)}W)
                                </span>
                              )}
                            </span>
                            {showMachineDetails && detail && Math.abs(detail.effectiveHeatKdtu) > 0.001 && (
                              <span>
                                合计均热 {Number(detail.effectiveHeatKdtu.toFixed(2))} kDTU/s
                              </span>
                            )}
                            {mult > 1 && <span>加速 ×{mult.toFixed(2)}</span>}
                          </>
                        ) : detail?.isUnlimitedPhaseChange ? (
                          <span className="text-oni-oxygen">
                            {detail.autoDutyActive
                              ? `相变直算（无速率上限）· ${
                                  detail.autoDutyMode === 'demand' ? '按输出' : '按输入'
                                }折算倍率 ${formatDutyPct(detail.effectiveDutyPct)}%`
                              : `相变直算（无速率上限）· 手动设定倍率 ${formatDutyPct(detail.effectiveDutyPct)}%`}
                          </span>
                        ) : (
                          <>
                            <span>
                              {r.powerW < 0
                                ? detail
                                  ? Math.abs(detail.avgPowerW - detail.peakPowerW) > 0.5
                                    ? `均发 +${formatAvgPowerW(detail.avgPowerW)}W (满载 ${Math.round(detail.peakPowerW)}W)`
                                    : `发电 +${formatAvgPowerW(detail.avgPowerW)}W`
                                  : `发电 +${Math.abs(r.powerW)}W`
                                : r.powerW === 0
                                  ? '0 W'
                                  : detail
                                    ? `均耗 ${formatAvgPowerW(detail.avgPowerW)}W`
                                    : `额定 ${r.powerW}W`}
                              {showMachineDetails && detail && r.powerW > 0 && (
                                <span className="text-oni-power ml-1">
                                  (额定 {r.powerW}W · 范围 {Math.round(detail.minPowerW)}~
                                  {Math.round(detail.peakPowerW)}W)
                                </span>
                              )}
                            </span>
                            {showMachineDetails && detail && r.logisticsSpec && detail.flowSuggestedDutyPct !== null && (
                              <span className="text-oni-text-muted">
                                运行效率 {formatDutyPct(detail.effectiveDutyPct)}% (波动{' '}
                                {detail.dutyRangePct[0]}%~{detail.dutyRangePct[1]}%)
                              </span>
                            )}
                            {detail && detail.autoDutyMode === 'supply' && (
                              <span className="text-oni-oxygen">
                                {limMatName
                                  ? `按输入「${limMatName}」自动 ${formatDutyPct(detail.effectiveDutyPct)}%`
                                  : '模块内暂无对应输入供给 (0%)'}
                              </span>
                            )}
                            {detail && detail.autoDutyMode === 'demand' && (
                              <span className="text-oni-bio">
                                {limMatName
                                  ? `按输出「${limMatName}」自动 ${formatDutyPct(detail.effectiveDutyPct)}%`
                                  : '模块内暂无对应输出需求 (0%)'}
                              </span>
                            )}
                            {detail &&
                              !detail.autoDutyActive &&
                              !r.logisticsSpec &&
                              detail.flowSuggestedDutyPct !== null && (
                                <span className="text-oni-power">
                                  {detail.autoDutyBasis === 'demand' ||
                                  (r.inputs.length === 0 && detail.demandSuggestedDutyPct !== null)
                                    ? `下游需产出 ${formatDutyPct(detail.flowSuggestedDutyPct)}%`
                                    : `上游可支持 ${formatDutyPct(detail.flowSuggestedDutyPct)}%`}
                                </span>
                              )}
                            {showMachineDetails && r.heatKdtu !== 0 && (
                              <span>
                                {detail && detail.effectiveDutyPct < 99.5
                                  ? `均热 ${Number(detail.effectiveHeatKdtu.toFixed(2))} kDTU/s (满载 ${r.heatKdtu})`
                                  : `产热 ${r.heatKdtu} kDTU/s`}
                              </span>
                            )}
                            {mult > 1 && <span>加速 ×{mult.toFixed(2)}</span>}
                          </>
                        )}
                      </div>

                      {showMachineDetails && r.vanillaOverrideSummary && (
                        <div className="text-xs text-oni-mod leading-snug">
                          模组改写：{r.vanillaOverrideSummary}
                        </div>
                      )}

                      {detail?.byproductConflictHint && (
                        <div className="rounded-md border border-oni-heat/50 bg-oni-heat/10 px-2.5 py-1.5 text-xs text-oni-heat leading-snug">
                          <strong>重复加工冲突：</strong>
                          {detail.byproductConflictHint}
                        </div>
                      )}

                      {/* Row 3: Full-Width Recipe Panel (Aligned visual grammar across multi-recipe & single-recipe) */}
                      {isMultiRecipe && recipeGroup && (
                        <BuildingMultiRecipePanel
                          entry={entry}
                          recipeGroup={recipeGroup}
                          activeBuildingMap={activeBuildingMap}
                          detail={detail}
                          availableInputIds={moduleSuppliedMaterialIds}
                          timeUnit={timeUnit}
                          stochasticYieldMode={stochasticYieldMode}
                          supportMultiplier={mult}
                          enableAutoDuty
                          mode="desktop"
                          onUpdateEntry={(updater) =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              buildings: cur.buildings.map((b) =>
                                b.instanceId === entry.instanceId ? updater(b) : b,
                              ),
                            }))
                          }
                        />
                      )}

                      {hasSingleRecipeBody && (
                        <div className="rounded-md border border-oni-border/65 bg-oni-surface-alt/75 px-2.5 py-2 space-y-1.5">
                          {recipeGroup && (
                            <BuildingRecipeSelector
                              mode="desktop"
                              compact
                              recipeGroup={recipeGroup}
                              value={entry.buildingId}
                              availableInputIds={moduleSuppliedMaterialIds}
                              timeUnit={timeUnit}
                              onChange={(nextBuildingId) => {
                                const nextRecipe = activeBuildingMap[nextBuildingId];
                                patchActiveModule((cur) => ({
                                  ...cur,
                                  buildings: cur.buildings.map((b) => {
                                    if (b.instanceId !== entry.instanceId) return b;
                                    const nextBasis = resolveEffectiveAutoDutyBasis(b, nextRecipe);
                                    const nextMat = resolveEffectiveAutoDutyMaterialId(
                                      b,
                                      nextBasis,
                                      nextRecipe,
                                    );
                                    return {
                                      ...b,
                                      buildingId: nextBuildingId,
                                      enabledStages: undefined,
                                      stageConfigs: undefined,
                                      autoDutyBasis: nextBasis ?? undefined,
                                      autoDutyMaterialId: nextMat,
                                    };
                                  }),
                                }));
                              }}
                              onAddExtraRecipe={handleAddExtraRecipe}
                            />
                          )}

                          {rawR.fuelOptions && rawR.fuelOptions.length > 1 && (
                            <BuildingFuelSelector
                              recipe={rawR}
                              selectedFuelId={entry.selectedFuelId}
                              onChange={(nextFuelId) =>
                                patchActiveModule((cur) => ({
                                  ...cur,
                                  buildings: cur.buildings.map((b) =>
                                    b.instanceId === entry.instanceId
                                      ? { ...b, selectedFuelId: nextFuelId }
                                      : b,
                                  ),
                                }))
                              }
                            />
                          )}

                          {rawR.stages && rawR.stages.length > 0 && (
                            <BuildingStagesToggle
                              recipe={rawR}
                              enabledStages={entry.enabledStages}
                              entry={entry}
                              slotDetails={detail?.slotDetails}
                              overallEffectiveDutyPct={detail?.effectiveDutyPct}
                              compact
                              onChange={(nextStages) =>
                                patchActiveModule((cur) => ({
                                  ...cur,
                                  buildings: cur.buildings.map((b) =>
                                    b.instanceId === entry.instanceId
                                      ? { ...b, enabledStages: nextStages }
                                      : b,
                                  ),
                                }))
                              }
                              onChangeStageConfigs={(nextStageConfigs, nextEnabledStages) =>
                                patchActiveModule((cur) => ({
                                  ...cur,
                                  buildings: cur.buildings.map((b) =>
                                    b.instanceId === entry.instanceId
                                      ? {
                                          ...b,
                                          stageConfigs: nextStageConfigs,
                                          enabledStages: nextEnabledStages,
                                          autoDutyFromFlow: false,
                                        }
                                      : b,
                                  ),
                                }))
                              }
                            />
                          )}

                          <BuildingStochasticTable
                            recipe={rawR}
                            yieldMode={stochasticYieldMode}
                            timeUnit={timeUnit}
                            compact
                            flowScale={
                              entry.count *
                              ((detail?.effectiveDutyPct ?? entry.uptimePercent) / 100) *
                              mult
                            }
                            autoDutyTargetMaterialId={
                              detail?.autoDutyMode === 'demand'
                                ? detail.autoDutyTargetMaterialId
                                : null
                            }
                          />

                          {!(!rawR.logisticsSpec && hasParallelStages(rawR)) &&
                            entry.autoDutyFromFlow &&
                            isFlowAutoCapable &&
                            effectiveBasis && (
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                              <span className="text-oni-text-subtle shrink-0 whitespace-nowrap">效率依据</span>
                              <div className="inline-flex rounded-md border border-oni-border bg-oni-surface overflow-hidden">
                                {r.inputs.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      patchActiveModule((cur) => ({
                                        ...cur,
                                        buildings: cur.buildings.map((b) =>
                                          b.instanceId === entry.instanceId
                                            ? {
                                                ...b,
                                                autoDutyBasis: 'supply' as AutoDutyBasis,
                                                autoDutyMaterialId: null,
                                              }
                                            : b,
                                        ),
                                      }))
                                    }
                                    className={`h-6 px-2 text-xs transition-colors whitespace-nowrap ${
                                      effectiveBasis === 'supply'
                                        ? 'bg-oni-oxygen/18 text-oni-oxygen font-semibold'
                                        : 'text-oni-text-muted hover:text-oni-text-strong'
                                    }`}
                                  >
                                    按输入
                                  </button>
                                )}
                                {r.outputs.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      patchActiveModule((cur) => ({
                                        ...cur,
                                        buildings: cur.buildings.map((b) =>
                                          b.instanceId === entry.instanceId
                                            ? {
                                                ...b,
                                                autoDutyBasis: 'demand' as AutoDutyBasis,
                                                autoDutyMaterialId: null,
                                              }
                                            : b,
                                        ),
                                      }))
                                    }
                                    className={`h-6 px-2 text-xs transition-colors whitespace-nowrap ${
                                      r.inputs.length > 0 ? 'border-l border-oni-border' : ''
                                    } ${
                                      effectiveBasis === 'demand'
                                        ? 'bg-oni-bio/18 text-oni-bio font-semibold'
                                        : 'text-oni-text-muted hover:text-oni-text-strong'
                                    }`}
                                  >
                                    按输出
                                  </button>
                                )}
                              </div>
                              {uniqueBasisMats.length > 1 ? (
                                <select
                                  aria-label={`${r.name} 自动效率目标物质`}
                                  value={effectiveTargetMatId || ''}
                                  onChange={(e) => {
                                    const nextMat = e.target.value || null;
                                    patchActiveModule((cur) => ({
                                      ...cur,
                                      buildings: cur.buildings.map((b) =>
                                        b.instanceId === entry.instanceId
                                          ? { ...b, autoDutyMaterialId: nextMat }
                                          : b,
                                      ),
                                    }));
                                  }}
                                  className="h-[26px] rounded-md border border-oni-border bg-oni-surface px-2 text-xs text-oni-text-body max-w-[172px]"
                                >
                                  <option value="">
                                    {effectiveBasis === 'demand' ? '全部输出' : '全部输入'}
                                  </option>
                                  {uniqueBasisMats.map((matId) => (
                                    <option key={matId} value={matId}>
                                      仅「{MATERIAL_MAP[matId]?.name || matId}」
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                uniqueBasisMats.length === 1 && (
                                  <span className="text-xs text-oni-text-subtle">
                                    锚定「{MATERIAL_MAP[uniqueBasisMats[0]]?.name || uniqueBasisMats[0]}」
                                  </span>
                                )
                              )}
                            </div>
                          )}

                          {showMachineDetails && (r.inputs.length > 0 || r.outputs.length > 0) && (
                            <div
                              className={`text-xs font-mono tabular-nums flex flex-wrap items-center gap-x-3 gap-y-0.5 ${
                                recipeGroup ||
                                (rawR.fuelOptions && rawR.fuelOptions.length > 1) ||
                                (rawR.stages && rawR.stages.length > 0) ||
                                Boolean(rawR.stochasticMeta) ||
                                (!(!rawR.logisticsSpec && hasParallelStages(rawR)) &&
                                  entry.autoDutyFromFlow &&
                                  isFlowAutoCapable &&
                                  effectiveBasis)
                                  ? 'pt-1.5 border-t border-oni-border/50'
                                  : ''
                              }`}
                            >
                              {r.inputs.map((inp) => {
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
                              {r.outputs.map((out) => {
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
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 2. Critters & Plants */}
          <section className="rounded-lg border border-oni-border bg-oni-surface p-4 space-y-4">
            {/* Critters */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bug className="w-4 h-4 text-oni-bio" />
                  <h3 className="text-sm font-semibold text-oni-text-strong">养殖小动物</h3>
                </div>
                <span className="text-xs font-mono text-oni-text-subtle tabular-nums">
                  {analysis.critterSummary.totalCritters} 只
                  {analysis.critterSummary.totalCritters > 0 && (
                    <>
                      {' '}· 共 {analysis.critterSummary.totalTilesNeeded} 格 ({analysis.critterSummary.totalStables96} 间)
                    </>
                  )}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <EntityPicker
                  mode="desktop"
                  options={critterPickerOptions}
                  value={effectiveAddCritterId}
                  onChange={setAddCritterId}
                  title="选择养殖小动物"
                  searchPlaceholder="搜动物名称、饲料或产出（哈奇、海马、毛鳞壁虎）..."
                  ariaLabel="向模块添加小动物"
                  accentClass="focus:border-oni-bio"
                  className="flex-1 min-w-0"
                />
                <button
                  type="button"
                  onClick={handleAddCritter}
                  className="inline-flex items-center gap-1 h-8 px-3 rounded-md border border-oni-bio/50 bg-oni-bio/10 text-oni-bio hover:bg-oni-bio/20 text-ui font-medium whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  加动物
                </button>
              </div>

              {activeModule.critters.length > 0 && (
                <div className="divide-y divide-oni-border">
                  {activeModule.critters.map((c) => {
                    const spec = CRITTER_MAP[c.critterId];
                    if (!spec) return null;
                    const diet = spec.diets.find((d) => d.id === c.dietId) || spec.diets[0];
                    const mult = computeCritterMetabolismMult(
                      spec.isAquatic,
                      c.tameHappy,
                      c.aquaticGroomed,
                    );
                    const metrics = analysis.critterSummary.perCritter[c.uid];
                    const advOpen =
                      expandedCritterAdv[c.uid] !== undefined
                        ? expandedCritterAdv[c.uid]
                        : showMachineDetails;
                    const toggleCritterAdv = () =>
                      setExpandedCritterAdv((prev) => ({
                        ...prev,
                        [c.uid]: !(prev[c.uid] !== undefined ? prev[c.uid] : showMachineDetails),
                      }));
                    return (
                      <div
                        key={c.uid}
                        className="py-3.5 sm:py-2.5 space-y-2.5 sm:space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <EntityLabel display={getCritterDisplay(spec)} size="sm" iconSize={40} />
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <NumericInput
                              min={1}
                              max={200}
                              defaultValue={1}
                              value={c.count}
                              onChange={(val) =>
                                patchActiveModule((cur) => ({
                                  ...cur,
                                  critters: cur.critters.map((x) =>
                                    x.uid === c.uid ? { ...x, count: val } : x,
                                  ),
                                }))
                              }
                              ariaLabel={`${spec.name}数量`}
                              className="w-14 rounded border border-oni-border bg-oni-bg px-1.5 py-1 font-mono text-xs text-oni-text-strong tabular-nums"
                            />
                            <span className="text-oni-text-subtle">只</span>
                            <button
                              type="button"
                              onClick={() =>
                                patchActiveModule((cur) => ({
                                  ...cur,
                                  critters: cur.critters.filter((x) => x.uid !== c.uid),
                                }))
                              }
                              aria-label={`移除${spec.name}`}
                              className="p-1.5 text-oni-text-subtle hover:text-oni-heat"
                            >
                              <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="min-w-0 space-y-2 sm:space-y-1.5">
                          <div className="space-y-1">
                            {showEnvSpecs && <EnvSpecLine spec={getCritterEnvSpec(spec.id)} compact />}
                            {metrics && (
                              <div className="text-xs leading-relaxed font-mono tabular-nums text-oni-text-subtle">
                                {metrics.tilesPerCritter} 格/只 · 共{' '}
                                <strong className="text-oni-oxygen">{metrics.totalTilesNeeded}</strong> 格 ({metrics.roomsNeeded96} 间96格畜舍)
                                {' · '}
                                {metrics.eggIntervalCycles !== null ? (
                                  <>
                                    每 <strong className="text-oni-power">{metrics.eggIntervalCycles.toFixed(1)}</strong> 周期/枚 (共{' '}
                                    {metrics.totalEggsPerCycle.toFixed(2)} 枚/周期)
                                  </>
                                ) : (
                                  '不产蛋'
                                )}
                              </div>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <select
                              value={c.dietId}
                              onChange={(e) =>
                                patchActiveModule((cur) => ({
                                  ...cur,
                                  critters: cur.critters.map((x) =>
                                    x.uid === c.uid ? { ...x, dietId: e.target.value } : x,
                                  ),
                                }))
                              }
                              className="h-7 rounded-md border border-oni-border bg-oni-bg px-2 text-xs text-oni-text-body max-w-full sm:max-w-[240px]"
                            >
                              {spec.diets.map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                patchActiveModule((cur) => ({
                                  ...cur,
                                  critters: cur.critters.map((x) =>
                                    x.uid === c.uid ? { ...x, tameHappy: !x.tameHappy } : x,
                                  ),
                                }))
                              }
                              className={`h-7 px-2 rounded-md border text-xs whitespace-nowrap shrink-0 ${
                                c.tameHappy
                                  ? 'border-oni-bio/60 bg-oni-bio/15 text-oni-bio font-medium'
                                  : 'border-oni-border text-oni-text-muted'
                              }`}
                            >
                              {c.tameHappy ? '驯化快乐' : '野生 25%'}
                            </button>
                            {spec.isAquatic && (
                              <button
                                type="button"
                                onClick={() =>
                                  patchActiveModule((cur) => ({
                                    ...cur,
                                    critters: cur.critters.map((x) =>
                                      x.uid === c.uid
                                        ? { ...x, aquaticGroomed: !x.aquaticGroomed }
                                        : x,
                                    ),
                                  }))
                                }
                                className={`h-7 px-2 rounded-md border text-xs whitespace-nowrap shrink-0 ${
                                  c.aquaticGroomed
                                    ? 'border-oni-oxygen/60 bg-oni-oxygen/15 text-oni-oxygen font-medium'
                                    : 'border-oni-border text-oni-text-muted'
                                }`}
                              >
                                {c.aquaticGroomed ? '水生梳理' : '未梳理'}
                              </button>
                            )}
                            {advOpen && metrics?.canLayEggs && (
                              <>
                                {c.tameHappy && (!spec.isAquatic || c.aquaticGroomed) && (
                                  <select
                                    value={metrics.happinessBonus}
                                    onChange={(e) =>
                                      patchActiveModule((cur) => ({
                                        ...cur,
                                        critters: cur.critters.map((x) =>
                                          x.uid === c.uid
                                            ? { ...x, happinessBonus: Number(e.target.value) }
                                            : x,
                                        ),
                                      }))
                                    }
                                    aria-label="幸福度加成"
                                    className="h-7 rounded-md border border-oni-bio/50 bg-oni-bg px-2 text-xs text-oni-bio"
                                  >
                                    {getHappinessBonusOptions(spec.id).map((opt) => (
                                      <option key={opt.bonus} value={opt.bonus}>
                                        {opt.shortLabel}
                                      </option>
                                    ))}
                                  </select>
                                )}
                                <select
                                  value={metrics.eggMode}
                                  onChange={(e) =>
                                    patchActiveModule((cur) => ({
                                      ...cur,
                                      critters: cur.critters.map((x) =>
                                        x.uid === c.uid
                                          ? { ...x, eggMode: e.target.value as ResolvedEggOutputMode }
                                          : x,
                                      ),
                                    }))
                                  }
                                  aria-label="蛋处理方式"
                                  className={`h-7 rounded-md border px-2 text-xs bg-oni-bg ${
                                    metrics.drownBlockedWarning
                                      ? 'border-oni-heat text-oni-heat'
                                      : metrics.eggMode === 'hatch_live_prey'
                                        ? 'border-oni-oxygen/60 text-oni-oxygen'
                                        : metrics.eggMode === 'bin_heat_omelette' ||
                                            metrics.eggMode === 'crack_grill_omelette'
                                          ? 'border-oni-bio/60 text-oni-bio'
                                          : 'border-oni-power/60 text-oni-power'
                                  }`}
                                >
                                  <option value="hatch_drown">
                                    {metrics.lifecycle.canDrown ? '孵化淹死产肉' : '孵化淹死 (水生/两栖无效!)'}
                                  </option>
                                  <option value="hatch_starve">孵化饿死产肉</option>
                                  <option value="hatch_live_prey">自然孵化作活体饲料</option>
                                  <option value="bin_heat_omelette">箱子失活+加热煎蛋</option>
                                  <option value="crack_grill_omelette">敲蛋桌+烤炉</option>
                                </select>
                                <select
                                  value={metrics.incubationBoost}
                                  onChange={(e) =>
                                    patchActiveModule((cur) => ({
                                      ...cur,
                                      critters: cur.critters.map((x) =>
                                        x.uid === c.uid
                                          ? {
                                              ...x,
                                              incubationBoost: e.target.value as IncubationBoostMode,
                                            }
                                          : x,
                                      ),
                                    }))
                                  }
                                  aria-label="孵化速率"
                                  className="h-7 rounded-md border border-oni-border bg-oni-bg px-2 text-xs text-oni-text-body"
                                >
                                  <option value="natural">自然孵 1×</option>
                                  <option value="cuddle_pip">树鼠 2×</option>
                                  <option value="incubator_lullaby">摇篮曲 5×</option>
                                </select>
                                {spec.id === 'seaquine' && (
                                  <select
                                    value={metrics.seaquineMilkMode}
                                    onChange={(e) =>
                                      patchActiveModule((cur) => ({
                                        ...cur,
                                        critters: cur.critters.map((x) =>
                                          x.uid === c.uid
                                            ? {
                                                ...x,
                                                seaquineMilkMode: e.target.value as SeaquineMilkMode,
                                              }
                                            : x,
                                        ),
                                      }))
                                    }
                                    aria-label="海马抽卵浆规则"
                                    className="h-7 rounded-md border border-oni-oxygen/60 bg-oni-bg px-2 text-xs text-oni-oxygen"
                                  >
                                    {(['none', 'sustain_milk', 'full_milk'] as SeaquineMilkMode[]).map(
                                      (mMode) => (
                                        <option key={mMode} value={mMode}>
                                          {getSeaquineMilkModeLabel(mMode)}
                                        </option>
                                      ),
                                    )}
                                  </select>
                                )}
                              </>
                            )}
                            {advOpen &&
                              metrics &&
                              metrics.eggShellKgPerCycle > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    patchActiveModule((cur) => ({
                                      ...cur,
                                      critters: cur.critters.map((x) => {
                                        if (x.uid !== c.uid) return x;
                                        const nextOpts = { ...(x.processingOptions || {}) };
                                        if (nextOpts.egg_shell === 'egg_shell_to_lime') {
                                          delete nextOpts.egg_shell;
                                        } else {
                                          nextOpts.egg_shell = 'egg_shell_to_lime';
                                        }
                                        return { ...x, processingOptions: nextOpts };
                                      }),
                                    }))
                                  }
                                  className={`h-7 px-2 rounded-md border text-xs whitespace-nowrap shrink-0 ${
                                    c.processingOptions?.egg_shell === 'egg_shell_to_lime'
                                      ? 'border-oni-oxygen/60 bg-oni-oxygen/15 text-oni-oxygen font-medium'
                                      : 'border-oni-border text-oni-text-muted hover:text-oni-text-strong'
                                  }`}
                                >
                                  {c.processingOptions?.egg_shell === 'egg_shell_to_lime'
                                    ? '蛋壳→石灰'
                                    : '蛋壳磨石灰'}
                                </button>
                              )}
                            <button
                              type="button"
                              onClick={toggleCritterAdv}
                              aria-expanded={advOpen}
                              className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-text-muted hover:text-oni-text-strong whitespace-nowrap shrink-0"
                            >
                              {advOpen ? (
                                <>
                                  <EyeOff className="w-3.5 h-3.5" />
                                  <span>隐藏选项</span>
                                </>
                              ) : (
                                <>
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>展开选项</span>
                                </>
                              )}
                            </button>
                            {spec.diets.length > 1 && (() => {
                              const usedIds = new Set<string>([
                                c.dietId,
                                ...(c.extraDiets || []).map((ex) => ex.dietId),
                              ]);
                              const unusedDiets = spec.diets.filter((d) => !usedIds.has(d.id));
                              if (unusedDiets.length === 0) return null;
                              const nextDiet =
                                unusedDiets.find((d) => d.id === 'tough_meat_rhex') ||
                                unusedDiets[0];
                              return (
                                <button
                                  type="button"
                                  title="添加附加食谱：优先消耗模块内部自循环产物，有余量时自动从主食方案扣减"
                                  onClick={() =>
                                    patchActiveModule((cur) => ({
                                      ...cur,
                                      critters: cur.critters.map((x) =>
                                        x.uid === c.uid
                                          ? {
                                              ...x,
                                              extraDiets: [
                                                ...(x.extraDiets || []),
                                                { dietId: nextDiet.id },
                                              ],
                                            }
                                          : x,
                                      ),
                                    }))
                                  }
                                  className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-oni-oxygen/45 bg-oni-oxygen/10 text-xs text-oni-oxygen hover:bg-oni-oxygen/20 whitespace-nowrap shrink-0"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>吃内部循环</span>
                                </button>
                              );
                            })()}
                          </div>

                          {/* Multi-Diet Internal Loop Auto-Deduction Slots */}
                          {(c.extraDiets?.length || 0) > 0 && (() => {
                            const breakdown =
                              analysis.critterSummary.perCritterDietBreakdown?.[c.uid];
                            return (
                              <div className="rounded-md border border-oni-oxygen/35 bg-oni-oxygen/5 px-2.5 py-2 space-y-1.5 text-xs">
                                <div className="flex flex-wrap items-center justify-between gap-1 text-oni-text-muted">
                                  <span className="font-medium text-oni-oxygen">
                                    多食谱内部循环自动扣减（主食兜底{' '}
                                    <strong className="font-mono tabular-nums">
                                      {Math.round((breakdown?.primaryShare ?? 1) * 100)}%
                                    </strong>
                                    ）
                                  </span>
                                  <span className="text-[11px] text-oni-text-subtle">
                                    附加食谱优先消耗模块内产物，再从主食中扣减
                                  </span>
                                </div>
                                {(c.extraDiets || []).map((ex, idx) => {
                                  const slot = breakdown?.slots.find(
                                    (s) => !s.isPrimary && s.dietId === ex.dietId,
                                  );
                                  const usedOther = new Set<string>([
                                    c.dietId,
                                    ...(c.extraDiets || [])
                                      .filter((_, i) => i !== idx)
                                      .map((e) => e.dietId),
                                  ]);
                                  const availOptions = spec.diets.filter(
                                    (d) => d.id === ex.dietId || !usedOther.has(d.id),
                                  );
                                  const sharePct = Math.round((slot?.share || 0) * 100);
                                  return (
                                    <div
                                      key={`${ex.dietId}-${idx}`}
                                      className="flex flex-wrap items-center justify-between gap-1.5"
                                    >
                                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                        <span className="text-[11px] font-mono text-oni-oxygen shrink-0">
                                          附加#{idx + 1}
                                        </span>
                                        <select
                                          value={ex.dietId}
                                          onChange={(e) =>
                                            patchActiveModule((cur) => ({
                                              ...cur,
                                              critters: cur.critters.map((x) => {
                                                if (x.uid !== c.uid) return x;
                                                const nextList = [...(x.extraDiets || [])];
                                                nextList[idx] = {
                                                  ...nextList[idx],
                                                  dietId: e.target.value,
                                                };
                                                return { ...x, extraDiets: nextList };
                                              }),
                                            }))
                                          }
                                          aria-label={`附加食谱 #${idx + 1}`}
                                          className="h-6 rounded border border-oni-border bg-oni-bg px-1.5 text-xs text-oni-text-body max-w-[210px]"
                                        >
                                          {availOptions.map((d) => (
                                            <option key={d.id} value={d.id}>
                                              {d.label}
                                            </option>
                                          ))}
                                        </select>
                                        <span
                                          className={`font-mono tabular-nums text-[11px] ${
                                            sharePct > 0 ? 'text-oni-bio' : 'text-oni-text-subtle'
                                          }`}
                                        >
                                          {sharePct > 0
                                            ? `已自消 ${sharePct}%${
                                                slot?.internalConsumedMaterialId &&
                                                slot.internalConsumedAmount
                                                  ? ` (${formatRate(slot.internalConsumedAmount, slot.internalConsumedMaterialId, timeUnit)})`
                                                  : slot?.internalConsumedPreyId &&
                                                      slot.internalConsumedAmount
                                                    ? ` (${slot.internalConsumedAmount.toFixed(2)}只/c)`
                                                    : ''
                                              }`
                                            : '模块内暂无可消耗余量 (0%)'}
                                        </span>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          patchActiveModule((cur) => ({
                                            ...cur,
                                            critters: cur.critters.map((x) => {
                                              if (x.uid !== c.uid) return x;
                                              const nextList = (x.extraDiets || []).filter(
                                                (_, i) => i !== idx,
                                              );
                                              return {
                                                ...x,
                                                extraDiets: nextList.length > 0 ? nextList : undefined,
                                              };
                                            }),
                                          }))
                                        }
                                        aria-label="移除附加食谱"
                                        className="px-1.5 py-0.5 rounded border border-oni-border text-[11px] text-oni-text-muted hover:text-oni-heat hover:border-oni-heat/50"
                                      >
                                        移除
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            );
                          })()}

                          {/* Critter-specific byproduct processing options */}
                          {advOpen && (() => {
                            const procRes = analysis.critterSummary.perCritterProcessing[c.uid];
                            const specificGroups = (procRes?.processableGroups || []).filter(
                              (g) => g.inputMaterialId !== 'egg_shell',
                            );
                            if (specificGroups.length === 0) return null;
                            return (
                              <div className="rounded-md border border-oni-border/80 bg-oni-bg/60 p-2.5 space-y-2 text-xs">
                                {specificGroups.map((grp) => {
                                  const rawMatName =
                                    MATERIAL_MAP[grp.inputMaterialId]?.name || grp.inputMaterialId;
                                  const activeId = grp.activeProcessor?.id || 'raw';
                                  return (
                                    <div
                                      key={grp.inputMaterialId}
                                      className="flex flex-wrap items-center gap-1.5 sm:gap-1"
                                    >
                                      <span className="text-oni-text-muted font-mono tabular-nums shrink-0">
                                        {rawMatName} ({grp.rawAmountPerCycle.toFixed(1)}kg):
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          patchActiveModule((cur) => ({
                                            ...cur,
                                            critters: cur.critters.map((x) => {
                                              if (x.uid !== c.uid) return x;
                                              const nextOpts = { ...(x.processingOptions || {}) };
                                              delete nextOpts[grp.inputMaterialId];
                                              return { ...x, processingOptions: nextOpts };
                                            }),
                                          }))
                                        }
                                        className={`px-1.5 py-0.5 rounded border whitespace-nowrap shrink-0 ${
                                          activeId === 'raw'
                                            ? 'border-oni-text-muted bg-oni-border text-oni-text-strong font-semibold'
                                            : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                                        }`}
                                      >
                                        原产
                                      </button>
                                      {grp.processors.map((proc) => (
                                        <button
                                          key={proc.id}
                                          type="button"
                                          title={proc.note}
                                          onClick={() =>
                                            patchActiveModule((cur) => ({
                                              ...cur,
                                              critters: cur.critters.map((x) => {
                                                if (x.uid !== c.uid) return x;
                                                return {
                                                  ...x,
                                                  processingOptions: {
                                                    ...(x.processingOptions || {}),
                                                    [grp.inputMaterialId]: proc.id,
                                                  },
                                                };
                                              }),
                                            }))
                                          }
                                          className={`px-1.5 py-0.5 rounded border whitespace-nowrap shrink-0 ${
                                            activeId === proc.id
                                              ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                                              : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                                          }`}
                                        >
                                          {proc.label}
                                        </button>
                                      ))}
                                    </div>
                                  );
                                })}
                              </div>
                            );
                          })()}

                          {/* Critter -> Plant & Live-Prey Pairing & One-Click Balancing (with Hide/Expand toggle) */}
                          {(() => {
                            const diet = spec.diets.find((d) => d.id === c.dietId) || spec.diets[0];
                            if (!diet) return null;
                            const mult = computeCritterMetabolismMult(
                              spec.isAquatic,
                              c.tameHappy,
                              c.aquaticGroomed,
                            );
                            const breakdown =
                              analysis.critterSummary.perCritterDietBreakdown?.[c.uid];
                            const primaryShare = breakdown?.primaryShare ?? 1;
                            const effPrimaryScale = c.count * mult * primaryShare;
                            const feedMatId = diet.input?.materialId;
                            const feedRequired = diet.input
                              ? diet.input.amountPerCycle * effPrimaryScale
                              : 0;
                            const plantSuppliers = feedMatId
                              ? plantsByOutputMaterial.get(feedMatId) || []
                              : [];
                            const chosenSupplierId = selectedSupplierByCritter[c.uid];
                            const activeSupplier =
                              plantSuppliers.find((s) => s.plant.id === chosenSupplierId) ||
                              plantSuppliers[0];

                            const hasHarvestPairing =
                              Boolean(activeSupplier && feedMatId && feedRequired > 0);
                            const hasLivePlant = Boolean(diet.livePlant);
                            const hasLivePrey = Boolean(diet.livePrey);
                            if (!hasHarvestPairing && !hasLivePlant && !hasLivePrey) return null;

                            const shortPlantName = (name: string) => name.split('(')[0].trim();

                            return (
                              <div className="space-y-1.5">
                                {hasHarvestPairing && activeSupplier && feedMatId && (() => {
                                  const hideKey = `harvest:${c.uid}`;
                                  const isHidden = Boolean(hiddenCompanionByKey[hideKey]);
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

                                  if (isHidden) {
                                    return (
                                      <div className="rounded-md border border-oni-border/70 bg-oni-bg/50 px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                                        <span className="text-oni-text-muted">
                                          配套种植：{shortPlantName(supPlant.name)}（已隐藏）
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => toggleCompanionHidden(hideKey)}
                                          className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-oxygen hover:border-oni-oxygen/60 transition-colors shrink-0"
                                        >
                                          <Eye className="w-3 h-3" />
                                          展开
                                        </button>
                                      </div>
                                    );
                                  }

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
                                        spacedOutEnabled: enabledDlcs.includes('spaced_out'),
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

                                  return (
                                    <div className="rounded-md border border-oni-border bg-oni-surface-alt p-2.5 space-y-2 text-xs">
                                      <div className="flex items-start justify-between gap-2">
                                        <div className="flex flex-wrap items-center gap-1.5 text-oni-text-body leading-relaxed min-w-0">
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
                                          {plantSuppliers.length > 1 ? (
                                            <select
                                              value={supPlant.id}
                                              onChange={(e) =>
                                                setSelectedSupplierByCritter((prev) => ({
                                                  ...prev,
                                                  [c.uid]: e.target.value,
                                                }))
                                              }
                                              aria-label="选择配套产料植物"
                                              className="h-7 rounded-md border border-oni-border bg-oni-bg px-2 text-xs text-oni-bio focus:outline-none"
                                            >
                                              {plantSuppliers.map((sup) => (
                                                <option key={sup.plant.id} value={sup.plant.id}>
                                                  {shortPlantName(sup.plant.name)} (
                                                  {formatRate(sup.amountPerCycle, feedMatId, timeUnit)}
                                                  /株)
                                                </option>
                                              ))}
                                            </select>
                                          ) : (
                                            <span className="text-oni-bio font-semibold">
                                              ← {shortPlantName(supPlant.name)} (
                                              {formatRate(
                                                activeSupplier.amountPerCycle,
                                                feedMatId,
                                                timeUnit,
                                              )}
                                              /株)
                                            </span>
                                          )}
                                          {currentPlantedSupply > 0 && (
                                            <span
                                              className={`font-mono tabular-nums ${
                                                isBalanced ? 'text-oni-bio' : 'text-oni-power'
                                              }`}
                                            >
                                              · 模块已产{' '}
                                              {formatRate(currentPlantedSupply, feedMatId, timeUnit)}
                                              {isBalanced
                                                ? ' (已配平)'
                                                : ` (缺 ${formatRate(gap, feedMatId, timeUnit)})`}
                                            </span>
                                          )}
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => toggleCompanionHidden(hideKey)}
                                          aria-label="隐藏配套种植"
                                          className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-text-muted hover:text-oni-text-strong hover:border-oni-border-strong transition-colors shrink-0"
                                        >
                                          <EyeOff className="w-3 h-3" />
                                          隐藏
                                        </button>
                                      </div>

                                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-oni-border">
                                        <div className="font-mono tabular-nums text-oni-text-muted">
                                          {supWildOnly ? (
                                            <>
                                              仅野生精确需{' '}
                                              <strong className="text-oni-power">
                                                {exactDomestic.toFixed(2)}
                                              </strong>{' '}
                                              株 (建 {Math.ceil(exactDomestic)} 株)
                                            </>
                                          ) : (
                                            <>
                                              培育{' '}
                                              <strong className="text-oni-bio">
                                                {exactDomestic.toFixed(2)}
                                              </strong>{' '}
                                              株 (建 {Math.ceil(exactDomestic)}) / 野生{' '}
                                              <strong className="text-oni-oxygen">
                                                {exactWild.toFixed(2)}
                                              </strong>{' '}
                                              株 (建 {Math.ceil(exactWild)})
                                            </>
                                          )}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-1 shrink-0">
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
                                              className="px-1.5 py-0.5 rounded bg-oni-power/15 border border-oni-power/50 text-oni-power hover:bg-oni-power/25 font-medium whitespace-nowrap transition-colors"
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
                                                className="px-1.5 py-0.5 rounded bg-oni-bio/15 border border-oni-bio/50 text-oni-bio hover:bg-oni-bio/25 font-medium whitespace-nowrap transition-colors"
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
                                                  title="以花盆白嫖模式加入模块（免固体肥料且保持 100% 生长速度）"
                                                  className="px-1.5 py-0.5 rounded bg-oni-teal/15 border border-oni-teal/50 text-oni-teal hover:bg-oni-teal/25 font-medium whitespace-nowrap transition-colors"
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
                                                className="px-1.5 py-0.5 rounded bg-oni-oxygen/10 border border-oni-oxygen/45 text-oni-oxygen hover:bg-oni-oxygen/20 font-medium whitespace-nowrap transition-colors"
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
                                              title="保留该植物当前的花盆/授粉/微肥加成并自动调整株数至刚好满足本群消耗"
                                              className="px-1.5 py-0.5 rounded bg-oni-power/15 border border-oni-power/50 text-oni-power hover:bg-oni-power/25 font-medium whitespace-nowrap transition-colors"
                                            >
                                              按当前加成配平 ({Math.ceil(exactExistingBoosted)}株)
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })()}

                                {hasLivePlant && diet.livePlant && (() => {
                                  const hideKey = `live:${c.uid}`;
                                  const isHidden = Boolean(hiddenCompanionByKey[hideKey]);
                                  if (isHidden) {
                                    return (
                                      <div className="rounded-md border border-oni-border/70 bg-oni-bg/50 px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                                        <span className="text-oni-text-muted">
                                          畜舍活体直啃：{diet.livePlant.plantName}（已隐藏）
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => toggleCompanionHidden(hideKey)}
                                          className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-oxygen hover:border-oni-oxygen/60 transition-colors shrink-0"
                                        >
                                          <Eye className="w-3 h-3" />
                                          展开
                                        </button>
                                      </div>
                                    );
                                  }

                                  const liveSpec = resolveLivePlantSpec(diet.livePlant);
                                  const reqDomExact = diet.livePlant.domesticPerCritter * effPrimaryScale;
                                  const reqWildExact = diet.livePlant.wildPerCritter * effPrimaryScale;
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

                                  return (
                                    <div className="rounded-md border border-oni-border bg-oni-surface-alt p-2.5 space-y-1.5 text-xs">
                                      <div className="flex items-start justify-between gap-2">
                                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-oni-text-body min-w-0">
                                          <span className="inline-flex items-center gap-1 text-oni-bio font-medium">
                                            <Sprout className="w-3 h-3 shrink-0" />
                                            畜舍活体直啃：{diet.livePlant.plantName}
                                          </span>
                                          <span className="font-mono tabular-nums text-oni-text-muted">
                                            培育需{' '}
                                            <strong className="text-oni-bio">{reqDomExact.toFixed(1)}</strong>{' '}
                                            株 (建 {reqDom}) · 野生需{' '}
                                            <strong className="text-oni-oxygen">{reqWildExact.toFixed(1)}</strong>{' '}
                                            株 (建 {reqWild})
                                          </span>
                                          {existingLive && existingLiveRates && (
                                            <span className="font-mono tabular-nums text-oni-text-body">
                                              · 模块已配 {existingLive.count} 株({existingLiveRates.modeLabel})
                                            </span>
                                          )}
                                          {diet.livePlant.plantFertilizer && (
                                            <span className="font-mono tabular-nums text-oni-warm">
                                              培育施肥{' '}
                                              {MATERIAL_MAP[diet.livePlant.plantFertilizer.materialId]
                                                ?.name || diet.livePlant.plantFertilizer.materialId}{' '}
                                              {formatRate(
                                                diet.livePlant.plantFertilizer.amountPerCycle * reqDom,
                                                diet.livePlant.plantFertilizer.materialId,
                                                timeUnit,
                                              )}
                                            </span>
                                          )}
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => toggleCompanionHidden(hideKey)}
                                          aria-label="隐藏畜舍活体直啃"
                                          className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-text-muted hover:text-oni-text-strong hover:border-oni-border-strong transition-colors shrink-0"
                                        >
                                          <EyeOff className="w-3 h-3" />
                                          隐藏
                                        </button>
                                      </div>

                                      {liveSpec && (
                                        <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-oni-border">
                                          {liveWildOnly ? (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                upsertMatchingPlantInModule(liveSpec.id, reqWild, { wild: true });
                                              }}
                                              className="px-1.5 py-0.5 rounded bg-oni-power/15 border border-oni-power/50 text-oni-power hover:bg-oni-power/25 font-medium whitespace-nowrap transition-colors"
                                            >
                                              + 配齐野生 ({reqWild}株)
                                            </button>
                                          ) : (
                                            <>
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  upsertMatchingPlantInModule(liveSpec.id, reqDom, { wild: false, flowerPot: false });
                                                }}
                                                className="px-1.5 py-0.5 rounded bg-oni-bio/15 border border-oni-bio/50 text-oni-bio hover:bg-oni-bio/25 font-medium whitespace-nowrap transition-colors"
                                              >
                                                + 配齐培育 ({reqDom}株)
                                              </button>
                                              {liveCanPot && (
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    upsertMatchingPlantInModule(liveSpec.id, reqDom, { wild: false, flowerPot: true });
                                                  }}
                                                  title="以花盆白嫖模式加入模块（免固体肥料且保持 100% 生长速度）"
                                                  className="px-1.5 py-0.5 rounded bg-oni-teal/15 border border-oni-teal/50 text-oni-teal hover:bg-oni-teal/25 font-medium whitespace-nowrap transition-colors"
                                                >
                                                  + 花盆白嫖 ({reqDom}株)
                                                </button>
                                              )}
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  upsertMatchingPlantInModule(liveSpec.id, reqWild, { wild: true, flowerPot: false });
                                                }}
                                                className="px-1.5 py-0.5 rounded bg-oni-oxygen/10 border border-oni-oxygen/45 text-oni-oxygen hover:bg-oni-oxygen/20 font-medium whitespace-nowrap transition-colors"
                                              >
                                                + 野生 ({reqWild}株)
                                              </button>
                                            </>
                                          )}
                                          {hasCustomLiveSpeed && reqBoosted > 0 && (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                upsertMatchingPlantInModule(liveSpec.id, reqBoosted, { wild: false, keepExistingBoosts: true });
                                              }}
                                              className="px-1.5 py-0.5 rounded bg-oni-power/15 border border-oni-power/50 text-oni-power hover:bg-oni-power/25 font-medium whitespace-nowrap transition-colors"
                                            >
                                              按当前加成配平 ({reqBoosted}株)
                                            </button>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })()}

                                {hasLivePrey && diet.livePrey && (() => {
                                  const lp = diet.livePrey;
                                  const hideKey = `prey:${c.uid}`;
                                  const isHidden = Boolean(hiddenCompanionByKey[hideKey]);
                                  const prefPreyId = resolvePreferredPreyCritterId(
                                    lp,
                                    c.preferredPreyCritterId,
                                  );
                                  const prefPreySpec = CRITTER_MAP[prefPreyId];
                                  const prefPreyName = prefPreySpec
                                    ? prefPreySpec.name.split('(')[0].trim()
                                    : prefPreyId;
                                  const loopRow = analysis.livePredationLoops.find(
                                    (row) => row.predatorUid === c.uid && row.predatorKind === 'critter',
                                  );
                                  const headsPerUnit = getRequiredLivePreyHeadsPerPredatorUnit(
                                    lp,
                                    prefPreyId,
                                  );
                                  const reqHeads =
                                    loopRow?.requiredHeadsPerCycle ??
                                    headsPerUnit * effPrimaryScale;
                                  const supHeads = loopRow?.suppliedHeadsPerCycle ?? 0;
                                  const deficit = loopRow?.deficitHeadsPerCycle ?? reqHeads;
                                  const satisfied = loopRow ? loopRow.satisfied : reqHeads <= 1e-4;
                                  const recExtra =
                                    loopRow?.suggestedExtraBreeders ??
                                    (() => {
                                      const rate = getLivePreyExcessRatePerBreeder(prefPreyId);
                                      return rate > 1e-6 ? Math.ceil(deficit / rate - 1e-6) : 0;
                                    })();
                                  const recTotal =
                                    loopRow?.totalRecommendedBreeders ??
                                    (() => {
                                      const rate = getLivePreyExcessRatePerBreeder(prefPreyId);
                                      return rate > 1e-6 ? Math.ceil(reqHeads / rate - 1e-6) : 0;
                                    })();
                                  const compatibleSpecs = lp.compatiblePreyIds
                                    .map((id) => CRITTER_MAP[id])
                                    .filter(
                                      (s): s is NonNullable<typeof s> =>
                                        Boolean(s) && enabledDlcs.includes(s.dlc),
                                    );

                                  if (isHidden) {
                                    return (
                                      <div className="rounded-md border border-oni-border/70 bg-oni-bg/50 px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                                        <span className="text-oni-text-muted">
                                          配套活体猎物：{prefPreyName}（已隐藏 · 需 {reqHeads.toFixed(2)} 只/c）
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => toggleCompanionHidden(hideKey)}
                                          className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-oxygen hover:border-oni-oxygen/60 transition-colors shrink-0"
                                        >
                                          <Eye className="w-3 h-3" />
                                          展开
                                        </button>
                                      </div>
                                    );
                                  }

                                  const existingNonPreyBreeders = activeModule.critters.find(
                                    (x) =>
                                      x.critterId === prefPreyId &&
                                      x.eggMode !== 'hatch_live_prey',
                                  );

                                  return (
                                    <div className="rounded-md border border-oni-heat/35 bg-oni-heat/5 p-2.5 space-y-2 text-xs">
                                      <div className="flex items-start justify-between gap-2">
                                        <div className="flex flex-wrap items-center gap-1.5 text-oni-text-body leading-relaxed min-w-0">
                                          <Bug className="w-3.5 h-3.5 text-oni-heat shrink-0" />
                                          <span className="font-medium text-oni-text-strong">
                                            活体捕食配套：
                                          </span>
                                          {compatibleSpecs.length > 1 ? (
                                            <select
                                              value={prefPreyId}
                                              onChange={(e) =>
                                                patchActiveModule((cur) => ({
                                                  ...cur,
                                                  critters: cur.critters.map((x) =>
                                                    x.uid === c.uid
                                                      ? { ...x, preferredPreyCritterId: e.target.value }
                                                      : x,
                                                  ),
                                                }))
                                              }
                                              aria-label="选择活体猎物物种"
                                              className="h-6 rounded border border-oni-border bg-oni-bg px-1.5 text-xs text-oni-oxygen"
                                            >
                                              {compatibleSpecs.map((ps) => {
                                                const kcal = getCritterEffectivePreyKcal(lp, ps.id);
                                                const babyTag = lp.babyOnlyPreyIds?.includes(ps.id)
                                                  ? ' · 仅幼体'
                                                  : '';
                                                return (
                                                  <option key={ps.id} value={ps.id}>
                                                    {ps.name.split('(')[0].trim()}
                                                    {babyTag}
                                                    {lp.consumptionUnit === 'kcal' && kcal > 0
                                                      ? ` (${Math.round(kcal)} kcal/只)`
                                                      : ''}
                                                  </option>
                                                );
                                              })}
                                            </select>
                                          ) : (
                                            <span className="font-semibold text-oni-oxygen">
                                              {prefPreyName}
                                            </span>
                                          )}
                                          <span
                                            className={`font-mono tabular-nums ${
                                              satisfied ? 'text-oni-bio' : 'text-oni-heat'
                                            }`}
                                          >
                                            已供 {supHeads.toFixed(2)} / 需 {reqHeads.toFixed(2)} 只/周期
                                            {satisfied
                                              ? ' (已闭环)'
                                              : ` (缺 ${deficit.toFixed(2)} 只/c)`}
                                          </span>
                                          {loopRow && loopRow.eggBufferCount > 0.05 && (
                                            <span className="text-[11px] font-mono tabular-nums text-oni-text-subtle">
                                              · 隔离孵化区约 {loopRow.eggBufferCount.toFixed(1)} 枚蛋
                                            </span>
                                          )}
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => toggleCompanionHidden(hideKey)}
                                          aria-label="隐藏活体捕食配套"
                                          className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-text-muted hover:text-oni-text-strong hover:border-oni-border-strong transition-colors shrink-0"
                                        >
                                          <EyeOff className="w-3 h-3" />
                                          隐藏
                                        </button>
                                      </div>

                                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-oni-border/70">
                                        <span className="font-mono tabular-nums text-oni-text-muted">
                                          满额推荐{' '}
                                          <strong className="text-oni-oxygen">{recTotal}</strong> 只
                                          {prefPreyName}（多余蛋自然孵化作活体饲料，溢出自动转饿死产肉）
                                        </span>
                                        <div className="flex flex-wrap items-center gap-1 shrink-0">
                                          {!satisfied && recExtra > 0 && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                upsertLivePreyCritterInModule(
                                                  prefPreyId,
                                                  existingNonPreyBreeders ? recTotal : recExtra,
                                                  existingNonPreyBreeders ? 'set' : 'add',
                                                )
                                              }
                                              className="px-2 py-0.5 rounded bg-oni-bio/15 border border-oni-bio/50 text-oni-bio hover:bg-oni-bio/25 font-medium whitespace-nowrap transition-colors"
                                            >
                                              {existingNonPreyBreeders
                                                ? `切换活体饲料并补至 ${recTotal} 只`
                                                : `+ 一键补足 ${recExtra} 只${prefPreyName}`}
                                            </button>
                                          )}
                                          {prefPreyId === 'dartle' && recTotal > 0 && (() => {
                                            const existingDew = activeModule.plants
                                              .filter((p) => p.plantId === 'plant_dewdripper')
                                              .reduce((s, p) => s + p.count, 0);
                                            const dartleCount = Math.max(
                                              recTotal,
                                              activeModule.critters
                                                .filter((x) => x.critterId === 'dartle')
                                                .reduce((s, x) => s + x.count, 0),
                                            );
                                            const needDew = dartleCount * 2;
                                            if (existingDew >= needDew) return null;
                                            return (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  upsertMatchingPlantInModule(
                                                    'plant_dewdripper',
                                                    needDew,
                                                    { wild: false, flowerPot: false },
                                                  )
                                                }
                                                className="px-2 py-0.5 rounded bg-oni-oxygen/10 border border-oni-oxygen/45 text-oni-oxygen hover:bg-oni-oxygen/20 font-medium whitespace-nowrap transition-colors"
                                              >
                                                + 配套露珠藤 ({needDew}株)
                                              </button>
                                            );
                                          })()}
                                        </div>
                                      </div>
                                      {loopRow && (loopRow.overkillDeadMeatKgPerKill > 1e-4 || loopRow.isBabyOnlyPreferredPrey || (c.extraDiets?.length || 0) > 0) && (
                                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-oni-heat/90 pt-1 border-t border-oni-heat/20">
                                          {loopRow.isBabyOnlyPreferredPrey && (
                                            <span>注意：仅幼体可被活体捕食，成体不满足食谱。</span>
                                          )}
                                          {loopRow.overkillDeadMeatKgPerKill > 1e-4 && (
                                            <span className="font-mono tabular-nums">
                                              整只击杀溢出掉死肉 {loopRow.overkillDeadMeatKgPerKill.toFixed(2)} kg/只 · 均摊排泄×{Math.round(loopRow.effectiveOutputMultiplier * 100)}%
                                            </span>
                                          )}
                                          {(c.extraDiets?.length || 0) > 0 && (
                                            <span>游戏内活体优先于死肉，如需先消耗自产硬肉请限流活体投放量。</span>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })()}
                              </div>
                            );
                          })()}

                          {metrics && (() => {
                            const breakdown =
                              analysis.critterSummary.perCritterDietBreakdown?.[c.uid];
                            const preyStatus =
                              analysis.critterSummary.perCritterLivePrey?.[c.uid];
                            const activeSlots = breakdown
                              ? breakdown.slots.filter((s) => s.effectiveScale > 1e-6)
                              : diet
                                ? [{ diet, effectiveScale: c.count * mult, isPrimary: true, share: 1 }]
                                : [];
                            return (
                              <div className="text-xs leading-relaxed font-mono tabular-nums text-oni-text-muted flex flex-wrap gap-x-2.5 gap-y-1">
                                {activeSlots.map((slot, sIdx) => {
                                  if (slot.diet.input && slot.diet.input.amountPerCycle > 0) {
                                    return (
                                      <span key={`din-${sIdx}`} className="text-oni-heat font-medium">
                                        -耗{' '}
                                        {MATERIAL_MAP[slot.diet.input.materialId]?.name ||
                                          slot.diet.input.materialId}{' '}
                                        {formatRate(
                                          slot.diet.input.amountPerCycle * slot.effectiveScale,
                                          slot.diet.input.materialId,
                                          timeUnit,
                                        )}
                                      </span>
                                    );
                                  }
                                  if (slot.diet.livePlant) {
                                    return (
                                      <span key={`dlp-${sIdx}`} className="text-oni-heat/90 font-medium">
                                        -啃 {slot.diet.livePlant.plantName}{' '}
                                        {(slot.diet.livePlant.domesticPerCritter * slot.effectiveScale).toFixed(1)}{' '}
                                        株
                                      </span>
                                    );
                                  }
                                  if (slot.diet.livePrey) {
                                    const prefId = resolvePreferredPreyCritterId(
                                      slot.diet.livePrey,
                                      c.preferredPreyCritterId,
                                    );
                                    const heads =
                                      getRequiredLivePreyHeadsPerPredatorUnit(
                                        slot.diet.livePrey,
                                        prefId,
                                      ) * slot.effectiveScale;
                                    const pName =
                                      CRITTER_MAP[prefId]?.name.split('(')[0].trim() || prefId;
                                    return (
                                      <span key={`dlprey-${sIdx}`} className="text-oni-heat font-medium">
                                        -捕食活体 {pName} {heads.toFixed(2)} 只/周期
                                      </span>
                                    );
                                  }
                                  return null;
                                })}
                                {metrics.canLayEggs &&
                                  metrics.eggMode === 'hatch_live_prey' && (
                                    <>
                                      <span className="text-oni-oxygen font-medium">
                                        +活体饲料 {metrics.livePreyHeadsPerCycle.toFixed(2)} 只/周期
                                        {preyStatus && (
                                          <>
                                            {' '}
                                            (已捕食 {preyStatus.consumedHeadsPerCycle.toFixed(2)} ·
                                            溢出 {preyStatus.overflowHeadsPerCycle.toFixed(2)})
                                          </>
                                        )}
                                      </span>
                                      {preyStatus && preyStatus.overflowMeatKgPerCycle > 1e-4 && (
                                        <span className="text-oni-power">
                                          +溢出饿死肉{' '}
                                          {formatRate(
                                            preyStatus.overflowMeatKgPerCycle,
                                            preyStatus.overflowMeatMaterialId,
                                            timeUnit,
                                          )}
                                        </span>
                                      )}
                                      {metrics.meatKgPerCycle > 0 && (
                                        <span className="text-oni-power">
                                          +老死补种肉{' '}
                                          {formatRate(
                                            metrics.meatKgPerCycle,
                                            metrics.meatMaterialId,
                                            timeUnit,
                                          )}
                                        </span>
                                      )}
                                      {metrics.livePreyEggBufferCount > 0.05 && (
                                        <span className="text-oni-text-subtle">
                                          隔离孵化区≈{metrics.livePreyEggBufferCount.toFixed(1)}枚蛋
                                        </span>
                                      )}
                                    </>
                                  )}
                                {metrics.canLayEggs &&
                                  metrics.eggMode !== 'hatch_live_prey' &&
                                  metrics.eggMode !== 'bin_heat_omelette' &&
                                  metrics.eggMode !== 'crack_grill_omelette' && (
                                    <>
                                      {metrics.meatKgPerCycle > 0 && (
                                        <span className="text-oni-power">
                                          +{getEggModeShortLabel(metrics.eggMode)}(
                                          {MATERIAL_MAP[metrics.meatMaterialId]?.name || '肉'}){' '}
                                          {formatRate(
                                            metrics.meatKgPerCycle,
                                            metrics.meatMaterialId,
                                            timeUnit,
                                          )}
                                        </span>
                                      )}
                                    </>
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
                                          {formatRate(
                                            metrics.meatKgPerCycle,
                                            metrics.meatMaterialId,
                                            timeUnit,
                                          )}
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
                                    散养区≈{Math.round(metrics.starvationTotalPeakCount)}只 (含散养
                                    {MATERIAL_MAP[metrics.starvationPassiveOutput.materialId]?.name ||
                                      metrics.starvationPassiveOutput.materialId}{' '}
                                    +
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
                                  <span className="text-oni-heat font-sans font-semibold">
                                    ⚠ 不可淹死，请改用饿死或煎蛋
                                  </span>
                                )}
                                {(analysis.critterSummary.perCritterProcessing[c.uid]?.extraInputs || []).map(
                                  (inp, idx) => (
                                    <span key={`ein-${idx}`} className="text-oni-warm">
                                      -加工耗 {MATERIAL_MAP[inp.materialId]?.name || inp.materialId}{' '}
                                      {formatRate(inp.amountPerCycle, inp.materialId, timeUnit)}
                                    </span>
                                  ),
                                )}
                                {(analysis.critterSummary.perCritterProcessing[c.uid]?.finalOutputs || []).map(
                                  (out, idx) => (
                                    <span
                                      key={`out-${idx}`}
                                      className={out.fromProcessor ? 'text-oni-oxygen' : 'text-oni-bio'}
                                    >
                                      +{MATERIAL_MAP[out.materialId]?.name || out.materialId}{' '}
                                      {formatRate(out.amountPerCycle, out.materialId, timeUnit)}
                                    </span>
                                  ),
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Plants */}
            <div className="space-y-2 pt-3 border-t border-oni-border">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sprout className="w-4 h-4 text-oni-teal" />
                  <h3 className="text-sm font-semibold text-oni-text-strong">种植植物</h3>
                </div>
                <span className="text-xs font-mono text-oni-text-subtle">
                  {activeModule.plants.reduce((s, p) => s + p.count, 0)} 株
                </span>
              </div>

              <div className="flex items-center gap-2">
                <EntityPicker
                  mode="desktop"
                  options={plantPickerOptions}
                  value={effectiveAddPlantId}
                  onChange={setAddPlantId}
                  title="选择种植植物"
                  searchPlaceholder="搜植物名称或产出（冰霜小麦、巨钳蚌、乔木树）..."
                  ariaLabel="向模块添加植物"
                  accentClass="focus:border-oni-teal"
                  className="flex-1 min-w-0"
                />
                <button
                  type="button"
                  onClick={handleAddPlant}
                  className="inline-flex items-center gap-1 h-8 px-3 rounded-md border border-oni-teal/50 bg-oni-teal/10 text-oni-teal hover:bg-oni-teal/20 text-ui font-medium whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  加植物
                </button>
              </div>

              {activeModule.plants.length > 0 && (
                <div className="divide-y divide-oni-border">
                  {activeModule.plants.map((p) => {
                    const spec = WIKI_PLANT_MAP[p.plantId];
                    if (!spec) return null;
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
                    const speedPct = Math.round(rates.growthSpeedFraction * 100);
                    const rawKcalPerCycle = rates.outputs.reduce(
                      (sum, out) =>
                        sum +
                        out.amountPerCycle *
                          (SHARED_CATALOG.foodEnergyByMaterial?.[out.materialId]?.kcalPerUnit || 0),
                      0,
                    );
                    const patchThisPlant = (patch: Partial<ModulePlantItem>) =>
                      patchActiveModule((cur) => ({
                        ...cur,
                        plants: cur.plants.map((x) => (x.uid === p.uid ? { ...x, ...patch } : x)),
                      }));

                    return (
                      <div
                        key={p.uid}
                        className="py-3 sm:py-2 space-y-2 sm:space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <EntityLabel display={getPlantDisplay(spec)} size="sm" iconSize={40} />
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <NumericInput
                              min={1}
                              max={500}
                              defaultValue={1}
                              value={p.count}
                              onChange={(val) => patchThisPlant({ count: val })}
                              ariaLabel={`${spec.name}株数`}
                              className="w-14 rounded border border-oni-border bg-oni-bg px-1.5 py-1 font-mono text-xs text-oni-text-strong tabular-nums"
                            />
                            <span className="text-oni-text-subtle">株</span>
                            <button
                              type="button"
                              onClick={() =>
                                patchActiveModule((cur) => {
                                  const idx = cur.plants.findIndex((x) => x.uid === p.uid);
                                  const cloned = {
                                    ...p,
                                    uid: `up-dup-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                                  };
                                  const nextPlants = [...cur.plants];
                                  nextPlants.splice(idx >= 0 ? idx + 1 : nextPlants.length, 0, cloned);
                                  return { ...cur, plants: nextPlants };
                                })
                              }
                              title="复用此植物配置新增一组（方便区分野生/培育或变异）"
                              aria-label={`复用${spec.name}`}
                              className="p-1.5 text-oni-text-subtle hover:text-oni-oxygen"
                            >
                              <Copy className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                patchActiveModule((cur) => ({
                                  ...cur,
                                  plants: cur.plants.filter((x) => x.uid !== p.uid),
                                }))
                              }
                              aria-label={`移除${spec.name}`}
                              className="p-1.5 text-oni-text-subtle hover:text-oni-heat"
                            >
                              <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="min-w-0 space-y-1.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {rates.wildOnly ? (
                              <span className="text-xs font-medium text-oni-power whitespace-nowrap shrink-0">
                                仅野生采集 · 零肥零水
                              </span>
                            ) : (
                              <div className="inline-flex items-center rounded-md border border-oni-border bg-oni-bg p-0.5 text-xs">
                                <button
                                  type="button"
                                  onClick={() => patchThisPlant({ wild: false, flowerPot: false })}
                                  className={`h-6 px-2 rounded whitespace-nowrap shrink-0 ${
                                    !rates.effectiveWild && !rates.effectiveFlowerPot
                                      ? 'bg-oni-bio/20 text-oni-bio font-medium'
                                      : 'text-oni-text-muted hover:text-oni-text-strong'
                                  }`}
                                >
                                  培育
                                </button>
                                {rates.canFlowerPot && (
                                  <button
                                    type="button"
                                    onClick={() => patchThisPlant({ wild: false, flowerPot: true })}
                                    title="花盆白嫖：免固体肥料且保持 100% 培育生长速度"
                                    className={`h-6 px-2 rounded whitespace-nowrap shrink-0 ${
                                      rates.effectiveFlowerPot
                                        ? 'bg-oni-teal/20 text-oni-teal font-medium'
                                        : 'text-oni-text-muted hover:text-oni-text-strong'
                                    }`}
                                  >
                                    花盆白嫖
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    patchThisPlant({
                                      wild: true,
                                      flowerPot: false,
                                      farmerTouch: false,
                                    })
                                  }
                                  className={`h-6 px-2 rounded whitespace-nowrap shrink-0 ${
                                    rates.effectiveWild
                                      ? 'bg-oni-oxygen/20 text-oni-oxygen font-medium'
                                      : 'text-oni-text-muted hover:text-oni-text-strong'
                                  }`}
                                >
                                  野生25%
                                </button>
                              </div>
                            )}

                            <select
                              value={rates.critterBoost}
                              onChange={(e) =>
                                patchThisPlant({
                                  critterBoost: e.target.value as PlantCritterBoost,
                                })
                              }
                              aria-label={`${spec.name}授粉加速`}
                              className="h-7 rounded-md border border-oni-border bg-oni-bg px-2 text-xs text-oni-text-strong focus:outline-none focus:border-oni-bio"
                            >
                              {PLANT_CRITTER_BOOST_OPTIONS.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.shortLabel}
                                </option>
                              ))}
                            </select>

                            {!rates.effectiveWild && (
                              <button
                                type="button"
                                onClick={() =>
                                  patchThisPlant({ farmerTouch: !rates.effectiveFarmerTouch })
                                }
                                title="农业站微肥：+100% 生长速度，消耗 5 kg/周期 肥料"
                                className={`h-7 px-2 rounded-md border text-xs whitespace-nowrap shrink-0 ${
                                  rates.effectiveFarmerTouch
                                    ? 'border-oni-power/60 bg-oni-power/15 text-oni-power font-medium'
                                    : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                                }`}
                              >
                                微肥+100%
                              </button>
                            )}

                            <PlantMutationSelector
                              plantId={p.plantId}
                              mutation={p.mutation}
                              enabledDlcs={enabledDlcs}
                              onChange={(nextMutation) =>
                                patchThisPlant({ mutation: nextMutation })
                              }
                              compact
                            />

                            <span className="font-mono text-[11px] text-oni-text-subtle tabular-nums whitespace-nowrap shrink-0">
                              {rates.effectiveGrowthCycles.toFixed(1)}周期/熟
                              {rates.mutation !== 'original' && (
                                <span className="text-oni-rad ml-1">
                                  (产出×{rates.outputMultiplier.toFixed(2)})
                                </span>
                              )}
                            </span>

                            {(speedPct !== (rates.effectiveWild ? 25 : 100) ||
                              rates.effectiveFlowerPot) && (
                              <span className="font-mono text-xs text-oni-bio tabular-nums whitespace-nowrap shrink-0">
                                {speedPct}%
                              </span>
                            )}
                          </div>

                          {/* Plant Effective Inputs & Outputs Readout */}
                          <div className="text-xs font-mono tabular-nums flex flex-wrap gap-x-3 gap-y-0.5">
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
                            {rawKcalPerCycle > 0 && (
                              <span className="text-oni-power">
                                ≈ {Math.round(rawKcalPerCycle).toLocaleString('zh-CN')} 千卡/周期
                              </span>
                            )}
                          </div>

                          {/* Predatory Plant -> Live Prey 1-Click Pairing (e.g. Lura Plant -> Gnit) */}
                          {spec.livePrey && (() => {
                            const lp = spec.livePrey;
                            const hideKey = `prey:${p.uid}`;
                            const isHidden = Boolean(hiddenCompanionByKey[hideKey]);
                            const prefPreyId = resolvePreferredPreyCritterId(
                              lp,
                              p.preferredPreyCritterId,
                            );
                            const prefPreySpec = CRITTER_MAP[prefPreyId];
                            const prefPreyName = prefPreySpec
                              ? prefPreySpec.name.split('(')[0].trim()
                              : prefPreyId;
                            const loopRow = analysis.livePredationLoops.find(
                              (row) => row.predatorUid === p.uid && row.predatorKind === 'plant',
                            );
                            const reqHeads =
                              loopRow?.requiredHeadsPerCycle ??
                              lp.amountPerCycle * p.count * rates.harvestFrequencyMultiplier;
                            const supHeads = loopRow?.suppliedHeadsPerCycle ?? 0;
                            const deficit = loopRow?.deficitHeadsPerCycle ?? reqHeads;
                            const satisfied = loopRow ? loopRow.satisfied : reqHeads <= 1e-4;
                            const recExtra =
                              loopRow?.suggestedExtraBreeders ??
                              (() => {
                                const rate = getLivePreyExcessRatePerBreeder(prefPreyId);
                                return rate > 1e-6 ? Math.ceil(deficit / rate - 1e-6) : 0;
                              })();
                            const recTotal =
                              loopRow?.totalRecommendedBreeders ??
                              (() => {
                                const rate = getLivePreyExcessRatePerBreeder(prefPreyId);
                                return rate > 1e-6 ? Math.ceil(reqHeads / rate - 1e-6) : 0;
                              })();
                            const compatibleSpecs = lp.compatiblePreyIds
                              .map((id) => CRITTER_MAP[id])
                              .filter(
                                (s): s is NonNullable<typeof s> =>
                                  Boolean(s) && enabledDlcs.includes(s.dlc),
                              );

                            if (isHidden) {
                              return (
                                <div className="rounded-md border border-oni-border/70 bg-oni-bg/50 px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                                  <span className="text-oni-text-muted">
                                    活体捕食配套：{prefPreyName}（已隐藏 · 需 {reqHeads.toFixed(2)} 只/c）
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => toggleCompanionHidden(hideKey)}
                                    className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-oxygen hover:border-oni-oxygen/60 transition-colors shrink-0"
                                  >
                                    <Eye className="w-3 h-3" />
                                    展开
                                  </button>
                                </div>
                              );
                            }

                            return (
                              <div className="rounded-md border border-oni-heat/35 bg-oni-heat/5 p-2.5 space-y-1.5 text-xs">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-1.5 text-oni-text-body min-w-0">
                                    <Bug className="w-3.5 h-3.5 text-oni-heat shrink-0" />
                                    <span className="font-medium text-oni-text-strong">
                                      活体飞行猎物配套：
                                    </span>
                                    {compatibleSpecs.length > 1 ? (
                                      <select
                                        value={prefPreyId}
                                        onChange={(e) =>
                                          patchThisPlant({ preferredPreyCritterId: e.target.value })
                                        }
                                        aria-label="选择捕食猎物物种"
                                        className="h-6 rounded border border-oni-border bg-oni-bg px-1.5 text-xs text-oni-oxygen"
                                      >
                                        {compatibleSpecs.map((ps) => (
                                          <option key={ps.id} value={ps.id}>
                                            {ps.name.split('(')[0].trim()}
                                          </option>
                                        ))}
                                      </select>
                                    ) : (
                                      <span className="font-semibold text-oni-oxygen">
                                        {prefPreyName}
                                      </span>
                                    )}
                                    <span
                                      className={`font-mono tabular-nums ${
                                        satisfied ? 'text-oni-bio' : 'text-oni-heat'
                                      }`}
                                    >
                                      已供 {supHeads.toFixed(2)} / 需 {reqHeads.toFixed(2)} 只/周期
                                      {satisfied ? ' (已闭环)' : ` (缺 ${deficit.toFixed(2)} 只/c)`}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => toggleCompanionHidden(hideKey)}
                                    aria-label="隐藏活体飞行猎物配套"
                                    className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-text-muted hover:text-oni-text-strong hover:border-oni-border-strong transition-colors shrink-0"
                                  >
                                    <EyeOff className="w-3 h-3" />
                                    隐藏
                                  </button>
                                </div>
                                {(() => {
                                  const plantSpawner = getPlantLivePreySpawnerForCritter(prefPreyId);
                                  const sourcePlantName = plantSpawner
                                    ? (WIKI_PLANT_MAP[plantSpawner.plantId]?.name
                                        .split('(')[0]
                                        .trim() || plantSpawner.plantId)
                                    : null;
                                  return (
                                    <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-oni-border/70">
                                      <span className="font-mono tabular-nums text-oni-text-muted">
                                        {sourcePlantName ? (
                                          <>
                                            满额推荐{' '}
                                            <strong className="text-oni-oxygen">{recTotal}</strong>{' '}
                                            株{sourcePlantName}（培育每{' '}
                                            {plantSpawner!.baseGrowthCycles} 周期产 1 只活体
                                            {prefPreyName}）
                                          </>
                                        ) : (
                                          <>
                                            满额推荐{' '}
                                            <strong className="text-oni-oxygen">{recTotal}</strong>{' '}
                                            只{prefPreyName}（自然孵化作活体饲料）
                                          </>
                                        )}
                                      </span>
                                      {!satisfied && recExtra > 0 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            upsertLivePreyCritterInModule(prefPreyId, recExtra, 'add')
                                          }
                                          className="px-2 py-0.5 rounded bg-oni-bio/15 border border-oni-bio/50 text-oni-bio hover:bg-oni-bio/25 font-medium whitespace-nowrap transition-colors"
                                        >
                                          + 一键补足 {recExtra}{' '}
                                          {sourcePlantName
                                            ? `株${sourcePlantName}`
                                            : `只${prefPreyName}`}
                                        </button>
                                      )}
                                    </div>
                                  );
                                })()}
                              </div>
                            );
                          })()}

                          {/* Reverse Plant -> Critter 1-Click Pairing */}
                          {(() => {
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
                            if (feedable.length === 0) return null;
                            feedable.sort((a, b) => b.supportedCount - a.supportedCount);
                            const visibleFeedable = feedable.slice(0, 5);
                            const isHidden = Boolean(hiddenFeedableByPlantUid[p.uid]);
                            const toggleHidden = () =>
                              setHiddenFeedableByPlantUid((prev) => ({
                                ...prev,
                                [p.uid]: !prev[p.uid],
                              }));

                            if (isHidden) {
                              return (
                                <div className="rounded-md border border-oni-border/70 bg-oni-bg/50 px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                                  <span className="text-oni-text-muted">
                                    可稳定供养（已隐藏 · {visibleFeedable.length} 种动物）
                                  </span>
                                  <button
                                    type="button"
                                    onClick={toggleHidden}
                                    className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-oxygen hover:border-oni-oxygen/60 transition-colors shrink-0"
                                  >
                                    <Eye className="w-3 h-3" />
                                    展开
                                  </button>
                                </div>
                              );
                            }

                            return (
                              <div className="rounded-md border border-oni-border/70 bg-oni-bg/50 px-2.5 py-2 space-y-1.5 text-xs">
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
                                        key={`${item.critterId}-${item.dietId}`}
                                        className="flex items-center justify-between gap-2 py-1.5 first:pt-0.5 last:pb-0"
                                      >
                                        <div className="min-w-0 flex items-center gap-1.5 flex-wrap text-oni-text-body">
                                          <strong className="text-oni-text-strong">
                                            {item.critterName}
                                          </strong>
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
                                          title={
                                            canFullOne
                                              ? `一键配置 ${wholeCount} 只${item.critterName}`
                                              : `当前产量仅够 ${item.supportedCount.toFixed(1)} 只，仍可先配 1 只并按缺口补株数`
                                          }
                                          className={`h-6 px-2 rounded-md border text-xs whitespace-nowrap shrink-0 transition-colors ${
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

                          {showEnvSpecs && (
                            <EnvSpecLine
                              spec={getEffectivePlantEnvSpec(p.plantId, p.mutation, spacedOutEnabled)}
                              compact
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* 3. Geysers / Volcanoes (with Geotuner 0..5) */}
          <section className="rounded-lg border border-oni-border bg-oni-surface p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Droplets className="w-4 h-4 text-oni-mod" />
                <h2 className="text-sm font-semibold text-oni-text-strong">
                  间歇泉 / 火山供源
                </h2>
              </div>
              <span className="text-xs font-mono text-oni-text-subtle">
                {activeModule.geysers.length} 组
              </span>
            </div>

            <div className="flex items-center gap-2">
              <EntityPicker
                mode="desktop"
                options={geyserPickerOptions}
                value={addGeyserChoice}
                onChange={setAddGeyserChoice}
                title="选择要接入模块的间歇泉或火山"
                searchPlaceholder="搜间歇泉、火山或产出物质（盐水泉、天然气、铁火山）..."
                ariaLabel="选择要接入模块的间歇泉或火山"
                accentClass="focus:border-oni-mod"
                className="flex-1 min-w-0"
              />
              <button
                type="button"
                onClick={handleAddGeyserToModule}
                className="inline-flex items-center gap-1 h-8 px-3 rounded-md border border-oni-mod/60 bg-oni-mod/12 text-oni-mod hover:bg-oni-mod/22 text-ui font-medium whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                接入泉源
              </button>
            </div>

            {activeModule.geysers.length > 0 && (
              <div className="divide-y divide-oni-border">
                {activeModule.geysers.map((g) => {
                  const spec = GEYSER_MAP[g.geyserId];
                  const m = calculateGeyserMetrics(g);
                  if (!spec || !m) return null;
                  return (
                    <div key={g.instanceId} className="py-3 sm:py-2.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 text-xs">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <EntityLabel
                            display={getGeyserDisplay(spec)}
                            nameOverride={g.customLabel}
                            size="sm"
                            iconSize={40}
                          />
                          <span className="text-xs font-mono text-oni-heat">
                            ·{' '}
                            {m.geotunerCount > 0
                              ? `${spec.outputTempC}°C→${m.tunedTempC}°C`
                              : `${spec.outputTempC}°C`}
                          </span>
                        </div>
                        <div className="text-xs font-mono tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          {m.overallKgPerCycle > 0 && (
                            <span className="text-oni-bio">
                              +{MATERIAL_MAP[spec.outputMaterialId]?.name}{' '}
                              {formatRate(m.overallKgPerCycle, spec.outputMaterialId, timeUnit)}
                            </span>
                          )}
                          {m.secondaryOutputMaterialId && m.secondaryOutputKgPerCycle > 0 && (
                            <span className="text-oni-power">
                              +钻破{MATERIAL_MAP[m.secondaryOutputMaterialId]?.name}{' '}
                              {formatRate(m.secondaryOutputKgPerCycle, m.secondaryOutputMaterialId, timeUnit)}
                            </span>
                          )}
                          {m.drillInputMaterialId && m.drillInputKgPerCycle > 0 && (
                            <span className="text-oni-warm">
                              -耗{MATERIAL_MAP[m.drillInputMaterialId]?.name}{' '}
                              {formatRate(m.drillInputKgPerCycle, m.drillInputMaterialId, timeUnit)}
                            </span>
                          )}
                          {m.drillAvgPowerW > 0 && (
                            <span className="text-oni-text-muted">
                              钻机均 -{m.drillAvgPowerW}W (峰 {m.drillPeakPowerW}W)
                            </span>
                          )}
                          {m.geotunerCount > 0 && m.geotunerConsumedKgPerCycle > 0 && (
                            <span className="text-oni-oxygen">
                              · 耗{MATERIAL_MAP[m.geotunerMaterialId]?.name}{' '}
                              {formatRate(m.geotunerConsumedKgPerCycle, m.geotunerMaterialId, timeUnit)} · -{m.geotunerPowerW}W
                            </span>
                          )}
                        </div>
                        {spec.twoStageDrill && (
                          <div className="inline-flex items-center rounded-md border border-oni-border bg-oni-bg p-0.5 text-xs">
                            {(
                              [
                                ['dual_cycle', '两段完整循环'],
                                ['gas_only', '仅第1段天然气'],
                                ['drill_sulfur_only', '仅第2段钻破产硫'],
                              ] as Array<[FissureStageMode, string]>
                            ).map(([modeId, modeLabel]) => {
                              const active = (m.fissureStageMode || 'dual_cycle') === modeId;
                              return (
                                <button
                                  key={modeId}
                                  type="button"
                                  onClick={() =>
                                    patchActiveModule((cur) => ({
                                      ...cur,
                                      geysers: cur.geysers.map((x) =>
                                        x.instanceId === g.instanceId
                                          ? { ...x, fissureStageMode: modeId }
                                          : x,
                                      ),
                                    }))
                                  }
                                  className={`h-6 px-2 rounded whitespace-nowrap transition-colors ${
                                    active
                                      ? 'bg-oni-bio/20 text-oni-bio font-semibold'
                                      : 'text-oni-text-muted hover:text-oni-text-strong'
                                  }`}
                                >
                                  {modeLabel}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-end sm:justify-start gap-1.5 shrink-0">
                        <select
                          value={g.geotunerCount || 0}
                          onChange={(e) =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              geysers: cur.geysers.map((x) =>
                                x.instanceId === g.instanceId
                                  ? { ...x, geotunerCount: Number(e.target.value) }
                                  : x,
                              ),
                            }))
                          }
                          aria-label="地质调谐仪数量"
                          className="h-8 rounded-md border border-oni-power/40 bg-oni-bg px-2 font-mono text-xs text-oni-power"
                        >
                          {[0, 1, 2, 3, 4, 5].map((n) => (
                            <option key={n} value={n}>
                              {n === 0 ? '调谐 0台' : `调谐 ${n}台 (+${n * 20}%)`}
                            </option>
                          ))}
                        </select>
                        <NumericInput
                          min={1}
                          max={20}
                          defaultValue={1}
                          value={g.count}
                          onChange={(val) =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              geysers: cur.geysers.map((x) =>
                                x.instanceId === g.instanceId ? { ...x, count: val } : x,
                              ),
                            }))
                          }
                          ariaLabel={`${g.customLabel}座数`}
                          className="w-14 h-8 rounded-md border border-oni-border bg-oni-bg px-2 font-mono text-ui text-oni-text-strong tabular-nums"
                        />
                        <span className="text-xs text-oni-text-subtle">座</span>
                        <button
                          type="button"
                          onClick={() =>
                            patchActiveModule((cur) => ({
                              ...cur,
                              geysers: cur.geysers.filter((x) => x.instanceId !== g.instanceId),
                            }))
                          }
                          aria-label="移除间歇泉"
                          className="p-1.5 text-oni-text-subtle hover:text-oni-heat"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* RIGHT: Real-Time Engineering Output (Power, Heat, Net Inputs/Outputs, Internal Flows, BOM) */}
        <ModuleEngineeringSummary
          activeModule={activeModule}
          activeDomMeta={activeDomMeta}
          activeBuildingMap={activeBuildingMap}
          analysis={analysis}
          unitCount={unitCount}
          enabledDlcs={enabledDlcs}
          timeUnit={timeUnit}
          stochasticYieldMode={stochasticYieldMode}
          moduleProducedMaterials={moduleProducedMaterials}
          pipeWireFactor={pipeWireFactor}
          onChangePipeWireFactor={setPipeWireFactor}
          hideCoolingCard={hideCoolingCard}
          onToggleHideCoolingCard={() => setHideCoolingCard((v) => !v)}
          hideTransportPanel={hideTransportPanel}
          onToggleHideTransportPanel={() => setHideTransportPanel((v) => !v)}
          showFullIoAndBom={showFullIoAndBom}
          onToggleShowFullIoAndBom={() => setShowFullIoAndBom((v) => !v)}
          showMachineDetails={showMachineDetails}
          onOpenModuleInGraph={onOpenModuleInGraph}
          onOpenTemplatesDrawer={() => setShowTemplatesDrawer(true)}
          onQuickAddPlantFromFood={handleQuickAddPlantFromFood}
          onChangeCoolingTargetTempC={handleChangeCoolingTargetTempC}
          onAddCoolingTurbines={handleAddCoolingTurbines}
          onAddCoolingAquatuners={handleAddCoolingAquatuners}
          onApplyPlasmaSmelt={handleApplyPlasmaSmelt}
          onAddMissingLogistics={handleAddMissingLogistics}
        />
      </div>
    </div>
  );
};
