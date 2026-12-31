import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Copy,
  Crosshair,
  FlipHorizontal2,
  Home,
  Info,
  Network,
  Rocket,
  RotateCw,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  getActiveBuildingMap,
  getActiveMaterialMap,
  getBuildingRecipeGroupInfo,
} from '../../data/activeCatalog';
import {
  CONDUIT_VARIANT_SPECS,
  WIRE_TIER_SPECS,
  getBlueprintGasMaterials,
  getBlueprintLiquidMaterials,
} from '../../data/blueprintCatalog';
import {
  BATCH_MATERIAL_GROUPS,
  ONI_MATERIAL_CATEGORY_META,
  getSelectableMaterialsForCategory,
  isMaterialAllowedForCategory,
  patchBuildingSlotMaterial,
  resolveBuildingConstruction,
  resolveConduitConstruction,
  resolveEffectivePrimaryMaterialId,
  resolveEffectiveSlotMaterialId,
} from '../../data/blueprintConstruction';
import { getBuildingDisplay } from '../../utils/entityDisplay';
import type { BlueprintRocketAnalysis } from '../../utils/blueprint/rocketAnalyzer';
import { CRITTERS, CRITTER_MAP } from '../../data/critters';
import { GEYSER_MAP } from '../../data/geysers';
import { WIKI_PLANTS } from '../../data/plants';
import {
  extractAutomationSetpointTag,
  formatAutomationSettingNote,
  mergeAutomationSettingWithNote,
  getAutomationControlSpec,
  parseAutomationSetting,
} from '../../utils/blueprint/automationSettings';
import type {
  BlueprintBomRow,
  BlueprintBuildingDef,
  BlueprintBuildingInstance,
  BlueprintConduitCell,
  BlueprintConnectivityAudit,
  BlueprintCritterInstance,
  BlueprintDocument,
  BlueprintGasCell,
  BlueprintLiquidCell,
  BlueprintNoteColor,
  BlueprintNoteInstance,
  BlueprintNoteSymbol,
  BlueprintOverlay,
  BlueprintPlantInstance,
  BlueprintSelectedCellEntity,
  ConduitLayerType,
  ConduitVariantId,
  LiquidFillLevel,
} from '../../types/blueprint';
import {
  BLUEPRINT_NOTE_COLOR_STYLES,
  BLUEPRINT_NOTE_SYMBOL_LABELS,
} from '../../utils/blueprint/canvasRenderer';
import {
  collectBlueprintBuildingList,
  collectBlueprintMaterialUsage,
  replaceBlueprintMaterialGlobally,
} from '../../utils/blueprint/materialReplacer';
import {
  findPlanterForPlant,
  formatSeedTagZh,
  getCompatibleSeedsForPlanter,
  getPlanterSpec,
  getSeedDisplayName,
  getSeedEntryBySeedId,
  getSeedEntryByWebPlantId,
  isSeedNativelyCompatible,
  PLANT_SEED_CATALOG,
  resolveEffectivePlanterSeed,
} from '../../utils/blueprint/plantRegistry';
import type { DlcId, GeyserInstance, TimeUnit, UserCustomModule } from '../../types/oni';
import { BlueprintGeyserBindPanel } from './BlueprintGeyserBindPanel';
import { BlueprintRecipeQueuePanel } from './BlueprintRecipeQueuePanel';
import { BlueprintStorageFilterPanel } from './BlueprintStorageFilterPanel';
import {
  hasAutomatableComponent,
  isTreeFilterableBuilding,
} from '../../utils/blueprint/storageFilterCatalog';
import type { BlueprintPowerAnalysis } from '../../utils/blueprint/powerAnalyzer';
import {
  type BlueprintRoomAnalysis,
  computeCritterRoomCapacity,
} from '../../utils/blueprint/roomAnalyzer';
import type {
  BlueprintWorkbenchDiffResult,
  BlueprintWorkbenchSyncResult,
} from '../../utils/blueprint/workbenchSync';
import {
  BLUEPRINT_MAX_HEIGHT,
  BLUEPRINT_MAX_WIDTH,
  BLUEPRINT_MIN_HEIGHT,
  BLUEPRINT_MIN_WIDTH,
  getEffectiveDimensions,
} from '../../utils/blueprint/geometry';
import { formatRate } from '../../utils/calculations';
import { NumericInput } from '../NumericInput';

export type InspectorTab = 'props' | 'calc' | 'rooms_power' | 'bom';

interface BlueprintInspectorProps {
  doc: BlueprintDocument;
  defMap: Record<string, BlueprintBuildingDef>;
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
  selectedBuilding: BlueprintBuildingInstance | null;
  selectedBuildings?: BlueprintBuildingInstance[];
  selectedLiquidKey: string | null;
  selectedCellEntity?: BlueprintSelectedCellEntity | null;
  selectedRoomAnchor: string | null;
  onSelectRoomAnchor: (anchor: string | null) => void;
  onUpdateBuilding: (uid: string, patch: Partial<BlueprintBuildingInstance>) => void;
  onBatchUpdateBuildings?: (uids: Set<string>, patch: Partial<BlueprintBuildingInstance>) => void;
  onSetPlanterSeed?: (
    uid: string,
    seedId: string | undefined,
    opts?: { autoReplacePlant?: boolean },
  ) => void;
  onBatchSetPlanterSeed?: (uids: Set<string>, seedId: string | undefined) => void;
  onRotateSelected: () => void;
  onFlipSelected: () => void;
  onMirrorSelectionInPlace?: () => void;
  onCopySelectionAsRegion?: () => void;
  onReuseSelectedEntity?: () => void;
  onStartCopySettings?: (sourceUid: string) => void;
  onDeleteSelected: () => void;
  onUpdateLiquidCell: (key: string, patch: Partial<BlueprintLiquidCell>) => void;
  onDeleteLiquidCell: (key: string) => void;
  onUpdateGasCell?: (key: string, patch: Partial<BlueprintGasCell>) => void;
  onDeleteGasCell?: (key: string) => void;
  onUpdateConduitCell?: (
    layer: ConduitLayerType,
    key: string,
    patch: Partial<BlueprintConduitCell>,
    applyToConnected?: boolean,
  ) => void;
  onDeleteConduitCell?: (layer: ConduitLayerType, key: string) => void;
  onUpdatePlant?: (uid: string, patch: Partial<BlueprintPlantInstance>) => void;
  onDeletePlant?: (uid: string) => void;
  onUpdateCritter?: (uid: string, patch: Partial<BlueprintCritterInstance>) => void;
  onDeleteCritter?: (uid: string) => void;
  onUpdateNote?: (uid: string, patch: Partial<BlueprintNoteInstance>) => void;
  onDeleteNote?: (uid: string) => void;
  onUpdateDocMeta: (patch: Partial<BlueprintDocument>) => void;
  onReplaceDoc?: (next: BlueprintDocument, notice?: string) => void;
  onSaveMaterialVariant?: (next: BlueprintDocument) => void;
  onSelectUids?: (uids: Set<string>) => void;
  noteOpacity?: number;
  onChangeNoteOpacity?: (opacity: number) => void;
  onResizeCanvas?: (width: number, height: number) => void;
  onSetRoomCritterPref: (anchorKey: string, critterId: string) => void;
  roomAnalysis: BlueprintRoomAnalysis;
  powerAnalysis: BlueprintPowerAnalysis;
  connectivityAudit?: BlueprintConnectivityAudit;
  rocketAnalysis?: BlueprintRocketAnalysis;
  highlightedCircuitIndex?: number | null;
  onSelectCircuit?: (circuitIndex: number | null) => void;
  onFocusCoordinate?: (x: number, y: number, overlay?: BlueprintOverlay, label?: string) => void;
  workbenchSync: BlueprintWorkbenchSyncResult;
  workbenchDiff?: BlueprintWorkbenchDiffResult | null;
  customModules: UserCustomModule[];
  availableGeysers?: Array<{ instance: GeyserInstance; sourceLabel: string }>;
  onLinkModule: (moduleId: string | null) => void;
  onSyncToLinkedModule: () => void;
  onSyncAndOpenLinkedModule?: () => void;
  onSaveAsNewModule: () => void;
  onSaveAndOpenWorkbench?: () => void;
  onOpenWorkbenchModule: (moduleId: string) => void;
  onCopyText?: (text: string) => Promise<boolean>;
  activeTab?: InspectorTab;
  onChangeTab?: (tab: InspectorTab) => void;
}

const PORT_LABEL: Record<string, string> = {
  liquid_in: '进液(白)',
  liquid_out: '出液(绿)',
  gas_in: '进气(白)',
  gas_out: '出气(绿)',
  power_in: '电输入',
  power_out: '电输出',
  power_joint: '穿墙电接点',
  logic_in: '信号输入',
  logic_out: '信号输出',
  logic_reset: '复位信号',
  conveyor_in: '轨道入(白)',
  conveyor_out: '轨道出(绿)',
};

const LAYER_SHORT_LABEL: Record<ConduitLayerType, string> = {
  liquid: '液体',
  gas: '气体',
  power: '电力',
  automation: '信号',
  conveyor: '轨道',
};

const BOM_SECTION_META: Array<{
  key: BlueprintBomRow['category'];
  title: string;
}> = [
  { key: 'building', title: '生产与功能设备' },
  { key: 'structure', title: '墙砖、门与背景墙' },
  { key: 'conduit', title: '5 层管线、线缆与桥梁' },
  { key: 'liquid', title: '水门与液池液体' },
];

function formatMass(kg: number): string {
  if (kg >= 1000) return `${(kg / 1000).toFixed(2)} t`;
  if (kg < 1) return `${Math.round(kg * 1000)} g`;
  return `${Math.round(kg).toLocaleString('en-US')} kg`;
}

export const BlueprintInspector: React.FC<BlueprintInspectorProps> = ({
  doc,
  defMap,
  enabledDlcs,
  timeUnit,
  selectedBuilding,
  selectedBuildings,
  selectedLiquidKey,
  selectedCellEntity,
  selectedRoomAnchor,
  onSelectRoomAnchor,
  onUpdateBuilding,
  onBatchUpdateBuildings,
  onSetPlanterSeed,
  onBatchSetPlanterSeed,
  onRotateSelected,
  onFlipSelected,
  onMirrorSelectionInPlace,
  onCopySelectionAsRegion,
  onReuseSelectedEntity,
  onStartCopySettings,
  onDeleteSelected,
  onUpdateLiquidCell,
  onDeleteLiquidCell,
  onUpdateGasCell,
  onDeleteGasCell,
  onUpdateConduitCell,
  onDeleteConduitCell,
  onUpdatePlant,
  onDeletePlant,
  onUpdateCritter,
  onDeleteCritter,
  onUpdateNote,
  onDeleteNote,
  onUpdateDocMeta,
  onReplaceDoc,
  onSaveMaterialVariant,
  onSelectUids,
  noteOpacity = 1,
  onChangeNoteOpacity,
  onResizeCanvas,
  onSetRoomCritterPref,
  roomAnalysis,
  powerAnalysis,
  connectivityAudit,
  rocketAnalysis,
  highlightedCircuitIndex = null,
  onSelectCircuit,
  onFocusCoordinate,
  workbenchSync,
  workbenchDiff = null,
  customModules,
  availableGeysers = [],
  onLinkModule,
  onSyncToLinkedModule,
  onSyncAndOpenLinkedModule,
  onSaveAsNewModule,
  onSaveAndOpenWorkbench,
  onOpenWorkbenchModule,
  onCopyText,
  activeTab,
  onChangeTab,
}) => {
  const [internalTab, setInternalTab] = useState<InspectorTab>('rooms_power');
  const [copiedBom, setCopiedBom] = useState(false);
  const [expandedRanchRooms, setExpandedRanchRooms] = useState<Record<string, boolean>>({});
  const [auditLayerFilter, setAuditLayerFilter] = useState<'all' | ConduitLayerType>('all');
  const [batchMatChoice, setBatchMatChoice] = useState('');
  const [batchMatNotice, setBatchMatNotice] = useState<string | null>(null);
  const [batchSeedChoice, setBatchSeedChoice] = useState('');
  const [showAllSeedsInPicker, setShowAllSeedsInPicker] = useState(false);
  const [globalSwapExpanded, setGlobalSwapExpanded] = useState<string | null>(null);
  const [globalSwapDrafts, setGlobalSwapDrafts] = useState<Record<string, string>>({});
  const [globalSwapNotice, setGlobalSwapNotice] = useState<string | null>(null);
  const [showBuildingList, setShowBuildingList] = useState(false);

  const tab = activeTab ?? internalTab;
  const setTab = onChangeTab ?? setInternalTab;

  const matMap = useMemo(() => getActiveMaterialMap(enabledDlcs), [enabledDlcs]);
  const activeBuildingMap = useMemo(() => getActiveBuildingMap(enabledDlcs), [enabledDlcs]);
  const liquidMaterials = useMemo(() => getBlueprintLiquidMaterials(enabledDlcs), [enabledDlcs]);
  const gasMaterials = useMemo(() => getBlueprintGasMaterials(enabledDlcs), [enabledDlcs]);
  const enabledDlcSet = useMemo(() => new Set(enabledDlcs), [enabledDlcs]);
  const activeCritters = useMemo(
    () => CRITTERS.filter((c) => enabledDlcSet.has(c.dlc)),
    [enabledDlcSet],
  );
  const plantNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of WIKI_PLANTS) map[p.id] = p.name;
    return map;
  }, []);

  const multiSelection = selectedBuildings && selectedBuildings.length > 1 ? selectedBuildings : null;
  const multiSelectionMeta = useMemo(() => {
    if (!multiSelection) return null;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const counts = new Map<string, { name: string; count: number }>();
    for (const b of multiSelection) {
      const def = defMap[b.defId];
      if (!def) continue;
      const fp = getEffectiveDimensions(def, b.rotation);
      minX = Math.min(minX, b.x);
      minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + fp.width - 1);
      maxY = Math.max(maxY, b.y + fp.height - 1);
      const prev = counts.get(def.id);
      if (prev) prev.count += 1;
      else counts.set(def.id, { name: def.name, count: 1 });
    }
    return {
      width: Number.isFinite(minX) ? maxX - minX + 1 : 0,
      height: Number.isFinite(minY) ? maxY - minY + 1 : 0,
      breakdown: Array.from(counts.values()).sort((a, b) => b.count - a.count),
    };
  }, [multiSelection, defMap]);

  const selectedDef = !multiSelection && selectedBuilding ? defMap[selectedBuilding.defId] : null;
  const selectedRecipeGroup = useMemo(() => {
    if (!selectedBuilding || !selectedDef) return null;
    const bid = selectedBuilding.catalogBuildingId || selectedDef.catalogBuildingId;
    if (!bid) return null;
    return getBuildingRecipeGroupInfo(bid, enabledDlcs);
  }, [selectedBuilding, selectedDef, enabledDlcs]);

  const effectiveLiquidKey =
    selectedCellEntity?.kind === 'liquid' ? selectedCellEntity.key : selectedLiquidKey;
  const selectedLiquid = effectiveLiquidKey ? doc.liquids[effectiveLiquidKey] : null;
  const selectedGasKey = selectedCellEntity?.kind === 'gas' ? selectedCellEntity.key : null;
  const selectedGas = selectedGasKey ? doc.gases?.[selectedGasKey] ?? null : null;
  const selectedPlant =
    selectedCellEntity?.kind === 'plant'
      ? (doc.plants ?? []).find((p) => p.uid === selectedCellEntity.uid) ?? null
      : null;
  const selectedCritter =
    selectedCellEntity?.kind === 'critter'
      ? (doc.critters ?? []).find((c) => c.uid === selectedCellEntity.uid) ?? null
      : null;
  const selectedNote =
    selectedCellEntity?.kind === 'note'
      ? (doc.notes ?? []).find((n) => n.uid === selectedCellEntity.uid) ?? null
      : null;

  const activeFlows = useMemo(() => {
    return workbenchSync.analysis.allRows
      .filter((r) => Math.abs(r.net) > 0.001 || r.produced > 0.001)
      .slice(0, 14);
  }, [workbenchSync.analysis.allRows]);

  const groupedBom = useMemo(() => {
    const groups: Record<BlueprintBomRow['category'], BlueprintBomRow[]> = {
      structure: [],
      building: [],
      conduit: [],
      liquid: [],
    };
    for (const r of workbenchSync.bomRows) {
      groups[r.category].push(r);
    }
    return groups;
  }, [workbenchSync.bomRows]);

  const bomTotals = useMemo(() => {
    let buildMassKg = 0;
    let liquidMassKg = 0;
    for (const r of workbenchSync.bomRows) {
      if (r.category === 'liquid') liquidMassKg += r.massKg;
      else buildMassKg += r.massKg;
    }
    return { buildMassKg, liquidMassKg };
  }, [workbenchSync.bomRows]);

  const handleCopyBom = async () => {
    const lines: string[] = [`# ${doc.name} — 全量建造材料清单 (BOM)`];
    for (const sec of BOM_SECTION_META) {
      const rows = groupedBom[sec.key];
      if (rows.length === 0) continue;
      const subTotal = rows.reduce((s, r) => s + r.massKg, 0);
      lines.push(`\n## ${sec.title}（小计 ${formatMass(subTotal)}）`);
      for (const r of rows) {
        lines.push(`- ${r.name}: ${formatMass(r.massKg)}`);
      }
    }
    const text = lines.join('\n');
    const ok = onCopyText
      ? await onCopyText(text)
      : await navigator.clipboard
          ?.writeText(text)
          .then(() => true)
          .catch(() => false);
    if (ok) {
      setCopiedBom(true);
      window.setTimeout(() => setCopiedBom(false), 1800);
    }
  };

  const filteredAuditIssues = useMemo(() => {
    if (!connectivityAudit) return [];
    if (auditLayerFilter === 'all') return connectivityAudit.issues;
    return connectivityAudit.issues.filter((i) => i.layer === auditLayerFilter);
  }, [connectivityAudit, auditLayerFilter]);

  const auditActiveLayers = useMemo(() => {
    if (!connectivityAudit) return [];
    return (['liquid', 'gas', 'power', 'automation', 'conveyor'] as ConduitLayerType[]).filter(
      (layer) => connectivityAudit.countsByLayer[layer] > 0,
    );
  }, [connectivityAudit]);

  const hasDiagnosticAlert =
    powerAnalysis.overloadedCircuitCount > 0 ||
    roomAnalysis.rooms.some((r) => r.isOversized) ||
    (connectivityAudit ? connectivityAudit.totalCount > 0 : false) ||
    (rocketAnalysis ? rocketAnalysis.issueCount > 0 : false);

  return (
    <aside className="w-[310px] shrink-0 h-full min-h-0 flex flex-col border-l border-oni-border bg-oni-surface overflow-hidden">
      {/* Segmented Inspector Tabs */}
      <div className="grid grid-cols-4 gap-1 p-1.5 border-b border-oni-border bg-oni-bg/60 shrink-0">
        {(
          [
            { id: 'props', label: '属性' },
            { id: 'calc', label: '核算' },
            { id: 'rooms_power', label: '诊断' },
            { id: 'bom', label: 'BOM' },
          ] as Array<{ id: InspectorTab; label: string }>
        ).map((t) => {
          const active = tab === t.id;
          const hasAlert = t.id === 'rooms_power' && hasDiagnosticAlert;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-2 py-1.5 text-xs rounded-md transition-colors whitespace-nowrap ${
                active
                  ? 'bg-oni-surface text-oni-text-strong font-semibold border border-oni-border'
                  : 'text-oni-text-muted hover:text-oni-text-strong'
              }`}
            >
              {t.label}
              {hasAlert ? (
                <span className="ml-0.5 text-oni-heat font-bold">!</span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-4 text-xs">
        {/* TAB 1: Selected Object / Multi-Selection / Blueprint Properties */}
        {tab === 'props' && (
          <>
            {multiSelection && multiSelectionMeta ? (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2 pb-2 border-b border-oni-border">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-oni-text-strong">
                      已框选 {multiSelection.length} 个建筑
                    </div>
                    <div className="text-[11px] text-oni-text-subtle font-mono tabular-nums mt-0.5">
                      包围盒 {multiSelectionMeta.width}×{multiSelectionMeta.height} 格 · 方向键可微调
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {onMirrorSelectionInPlace && (
                    <button
                      type="button"
                      onClick={onMirrorSelectionInPlace}
                      className="flex items-center justify-center gap-1 px-2 py-1.5 rounded border border-oni-border bg-oni-bg text-oni-text-strong hover:border-oni-oxygen hover:text-oni-oxygen transition-colors whitespace-nowrap"
                    >
                      <FlipHorizontal2 className="w-3.5 h-3.5 shrink-0" />
                      <span>镜像</span>
                    </button>
                  )}
                  {onCopySelectionAsRegion && (
                    <button
                      type="button"
                      onClick={onCopySelectionAsRegion}
                      className="flex items-center justify-center gap-1 px-2 py-1.5 rounded border border-oni-border bg-oni-bg text-oni-text-strong hover:border-oni-oxygen hover:text-oni-oxygen transition-colors whitespace-nowrap"
                    >
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                      <span>复制选区</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onDeleteSelected}
                    className="flex items-center justify-center gap-1 px-2 py-1.5 rounded border border-oni-border bg-oni-bg text-oni-heat hover:border-oni-heat transition-colors whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>删除</span>
                  </button>
                </div>

                {onBatchUpdateBuildings && (
                  <div className="space-y-1 pt-1">
                    <label className="block text-[11px] font-semibold text-oni-text-subtle">
                      批量替换建造材质（仅应用于兼容材质类别的建筑）
                    </label>
                    <select
                      value={batchMatChoice}
                      onChange={(e) => {
                        const matId = e.target.value;
                        if (!matId) return;
                        const compatibleUids = multiSelection
                          .filter((b) => {
                            const d = defMap[b.defId];
                            if (!d) return false;
                            const resolved = resolveBuildingConstruction(d);
                            return isMaterialAllowedForCategory(matId, resolved.materialCategory);
                          })
                          .map((b) => b.uid);
                        const matName = matMap[matId]?.name || matId;
                        if (compatibleUids.length > 0) {
                          onBatchUpdateBuildings(new Set(compatibleUids), { materialId: matId });
                          setBatchMatNotice(
                            compatibleUids.length === multiSelection.length
                              ? `已为全部 ${compatibleUids.length} 项应用「${matName}」`
                              : `已为 ${compatibleUids.length}/${multiSelection.length} 项兼容建筑应用「${matName}」（已跳过不同材质大类）`,
                          );
                        } else {
                          setBatchMatNotice(
                            `选区内没有支持「${matName}」的建筑，未做改动`,
                          );
                        }
                        setBatchMatChoice('');
                      }}
                      className="w-full px-2 py-1.5 rounded border border-oni-border bg-oni-bg text-xs text-oni-text"
                    >
                      <option value="">选择材质并应用到兼容建筑（共 {multiSelection.length} 项）…</option>
                      {BATCH_MATERIAL_GROUPS.map((group) => {
                        const available = group.materialIds.filter((mid) => Boolean(matMap[mid]));
                        if (available.length === 0) return null;
                        return (
                          <optgroup key={group.label} label={group.label}>
                            {available.map((mid) => (
                              <option key={`${group.label}-${mid}`} value={mid}>
                                {matMap[mid]?.name || mid}
                              </option>
                            ))}
                          </optgroup>
                        );
                      })}
                    </select>
                    {batchMatNotice && (
                      <div className="text-[11px] text-oni-oxygen leading-snug">{batchMatNotice}</div>
                    )}
                  </div>
                )}

                {onBatchUpdateBuildings && (() => {
                  const filterableItems = multiSelection.filter((b) =>
                    isTreeFilterableBuilding(b.defId),
                  );
                  if (filterableItems.length === 0) return null;
                  const first = filterableItems[0];
                  return (
                    <BlueprintStorageFilterPanel
                      defIds={filterableItems.map((b) => b.defId)}
                      enabledDlcs={enabledDlcs}
                      selectedTags={first.storageFilterTags ?? []}
                      automationOnly={first.automationOnly}
                      onlyFetchMarkedItems={first.onlyFetchMarkedItems}
                      isBatchMode
                      onChange={(patch) => {
                        if (
                          patch.automationOnly !== undefined &&
                          filterableItems.some((b) => !hasAutomatableComponent(b.defId))
                        ) {
                          const { automationOnly, ...rest } = patch;
                          if (Object.keys(rest).length > 0) {
                            onBatchUpdateBuildings(
                              new Set(filterableItems.map((b) => b.uid)),
                              rest,
                            );
                          }
                          const autoUids = new Set(
                            filterableItems
                              .filter((b) => hasAutomatableComponent(b.defId))
                              .map((b) => b.uid),
                          );
                          if (autoUids.size > 0) {
                            onBatchUpdateBuildings(autoUids, { automationOnly });
                          }
                          return;
                        }
                        onBatchUpdateBuildings(
                          new Set(filterableItems.map((b) => b.uid)),
                          patch,
                        );
                      }}
                    />
                  );
                })()}

                {onBatchSetPlanterSeed && (() => {
                  const planterItems = multiSelection.filter((b) => Boolean(getPlanterSpec(b.defId)));
                  if (planterItems.length === 0) return null;
                  const firstDefId = planterItems[0].defId;
                  const firstRot = planterItems[0].rotation;
                  const seedOpts = getCompatibleSeedsForPlanter(firstDefId, firstRot, true);
                  const nativeOpts = seedOpts.filter((o) => o.native);
                  const otherOpts = seedOpts.filter((o) => !o.native);
                  return (
                    <div className="space-y-1 pt-1">
                      <label className="block text-[11px] font-semibold text-oni-bio">
                        批量种植植物（共 {planterItems.length} 个种植位）
                      </label>
                      <select
                        value={batchSeedChoice}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (!val) return;
                          onBatchSetPlanterSeed(
                            new Set(planterItems.map((b) => b.uid)),
                            val === '__CLEAR__' ? undefined : val,
                          );
                          setBatchSeedChoice('');
                        }}
                        className="w-full px-2 py-1.5 rounded border border-oni-border bg-oni-bg text-xs text-oni-text"
                      >
                        <option value="">选择植物并批量应用到种植位…</option>
                        <option value="__CLEAR__">清空已选植物</option>
                        {nativeOpts.length > 0 && (
                          <optgroup label="原生兼容">
                            {nativeOpts.map((o) => (
                              <option key={o.entry.seedId} value={o.entry.seedId}>
                                {getSeedDisplayName(o.entry.seedId)} ({o.entry.seedTags.map(formatSeedTagZh).join('/')})
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {otherOpts.length > 0 && (
                          <optgroup label="全部其他植物（花盆白嫖 / 跨类）">
                            {otherOpts.map((o) => (
                              <option key={o.entry.seedId} value={o.entry.seedId}>
                                {getSeedDisplayName(o.entry.seedId)}
                                {o.entry.direction === 'Bottom' ? ' [倒挂]' : ''}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    </div>
                  );
                })()}

                <div className="space-y-1 pt-2 border-t border-oni-border/70">
                  <div className="text-[11px] font-semibold text-oni-text-subtle">选区构成明细</div>
                  <div className="divide-y divide-oni-border/60 border border-oni-border rounded-lg overflow-hidden max-h-48 overflow-y-auto">
                    {multiSelectionMeta.breakdown.map((row) => (
                      <div
                        key={row.name}
                        className="flex items-center justify-between px-2.5 py-1.5 bg-oni-bg/40"
                      >
                        <span className="text-oni-text-body truncate pr-2">{row.name}</span>
                        <span className="font-mono tabular-nums font-semibold text-oni-text-strong shrink-0">
                          ×{row.count}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : selectedBuilding && selectedBuilding.modPrefabId ? (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2 pb-2 border-b border-oni-border">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-violet-300 truncate">
                      [Mod] {selectedBuilding.modPrefabId}
                    </div>
                    <div className="text-[11px] text-oni-text-subtle font-mono tabular-nums mt-0.5">
                      坐标 ({selectedBuilding.x}, {selectedBuilding.y}) · 第三方 Mod 建筑占位
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onDeleteSelected}
                    title="删除占位块"
                    className="p-1.5 rounded border border-oni-border hover:border-oni-heat text-oni-text-muted hover:text-oni-heat"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="text-[11px] text-oni-text-body leading-relaxed">
                  此建筑来自第三方 Mod，已保留原始 Prefab、朝向、材质 Hash 与 <code>buildingData</code>；导出回 Blueprints Expanded <code>.blueprint</code> 时将原样还原。
                </div>
                {selectedBuilding.modOriginal?.buildingData &&
                  selectedBuilding.modOriginal.buildingData.length > 0 && (
                    <pre className="p-2 rounded border border-oni-border bg-oni-bg text-[10px] font-mono text-oni-text-muted overflow-auto max-h-48">
                      {JSON.stringify(selectedBuilding.modOriginal.buildingData, null, 2)}
                    </pre>
                  )}
              </div>
            ) : selectedBuilding && selectedDef ? (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2 pb-2 border-b border-oni-border">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-oni-text-strong truncate">
                      {selectedDef.name}
                    </div>
                    <div className="text-[11px] text-oni-text-subtle font-mono tabular-nums mt-0.5">
                      {selectedDef.width}×{selectedDef.height} 格 · 坐标 ({selectedBuilding.x},{' '}
                      {selectedBuilding.y}) · 旋转 {selectedBuilding.rotation}°
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {onStartCopySettings && (
                      <button
                        type="button"
                        data-testid="bp-inspector-copy-settings"
                        onClick={() => onStartCopySettings(selectedBuilding.uid)}
                        title="复制设置（含建造材料、配方队列与参数）"
                        className="p-1.5 rounded border border-oni-border hover:border-oni-oxygen text-oni-text-muted hover:text-oni-oxygen"
                      >
                        <ClipboardCopy className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {selectedDef.rotatable && (
                      <button
                        type="button"
                        onClick={onRotateSelected}
                        title="旋转 (R)"
                        className="p-1.5 rounded border border-oni-border hover:border-oni-oxygen text-oni-text-muted hover:text-oni-oxygen"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {selectedDef.flippable && (
                      <button
                        type="button"
                        onClick={onFlipSelected}
                        title="水平翻转 (F)"
                        className="p-1.5 rounded border border-oni-border hover:border-oni-oxygen text-oni-text-muted hover:text-oni-oxygen"
                      >
                        <FlipHorizontal2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onDeleteSelected}
                      title="删除 (Del)"
                      className="p-1.5 rounded border border-oni-border hover:border-oni-heat text-oni-text-muted hover:text-oni-heat"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Building Purpose / Usage Info */}
                {(() => {
                  const catId = selectedBuilding.catalogBuildingId || selectedDef.catalogBuildingId;
                  const catSpec = catId ? activeBuildingMap[catId] : undefined;
                  const disp = catSpec ? getBuildingDisplay(catSpec) : null;
                  const parts: string[] = [];
                  if (disp?.purpose) parts.push(disp.purpose);
                  if (selectedDef.note && !parts.some((p) => p.includes(selectedDef.note!))) {
                    parts.push(selectedDef.note);
                  }
                  if (parts.length === 0) {
                    if (selectedDef.isSolidTile) parts.push('实心结构砖块，可用于封闭房间与隔断液气。');
                    else if (selectedDef.objectLayer === 'door') parts.push('可通行的房间门禁 / 气闸隔断结构。');
                    else if (selectedDef.isBridge) parts.push('跨越同层管线/线缆而不相交连接的桥梁。');
                  }
                  const powerW = selectedDef.powerW ?? catSpec?.powerW ?? 0;
                  const heatKdtu = catSpec?.heatKdtu ?? 0;
                  if (parts.length === 0 && powerW === 0 && heatKdtu === 0) return null;
                  return (
                    <div className="flex items-start gap-1.5 px-2.5 py-1.5 rounded-lg border border-oni-border/70 bg-oni-bg/50 text-[11px] leading-relaxed text-oni-text-body">
                      <Info className="w-3.5 h-3.5 text-oni-oxygen shrink-0 mt-0.5" />
                      <div className="min-w-0 space-y-0.5">
                        {parts.length > 0 && <div>{parts.join(' · ')}</div>}
                        {(powerW !== 0 || heatKdtu !== 0) && (
                          <div className="flex flex-wrap gap-x-2 text-[10px] font-mono tabular-nums text-oni-text-muted">
                            {powerW !== 0 && (
                              <span className={powerW < 0 ? 'text-oni-bio' : 'text-amber-400'}>
                                {powerW < 0 ? `发电 +${Math.abs(powerW)}W` : `耗电 ${powerW}W`}
                              </span>
                            )}
                            {heatKdtu !== 0 && (
                              <span className={heatKdtu < 0 ? 'text-oni-oxygen' : 'text-oni-heat'}>
                                {heatKdtu > 0 ? `+${heatKdtu}` : heatKdtu} kDTU/s
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Conveyor Loader / Storage Bin TreeFilterable & Automatable Sync Panel */}
                {isTreeFilterableBuilding(selectedDef.id) && (
                  <BlueprintStorageFilterPanel
                    defIds={[selectedDef.id]}
                    enabledDlcs={enabledDlcs}
                    selectedTags={selectedBuilding.storageFilterTags ?? []}
                    automationOnly={selectedBuilding.automationOnly}
                    onlyFetchMarkedItems={selectedBuilding.onlyFetchMarkedItems}
                    onChange={(patch) => onUpdateBuilding(selectedBuilding.uid, patch)}
                  />
                )}

                {/* Geyser / Volcano / Oil Reservoir Spout Info & Instance Binding */}
                {(Boolean(selectedDef.geyserId) ||
                  selectedDef.id === 'metal_volcano' ||
                  selectedDef.id === 'oil_well_deposit') && (
                  <BlueprintGeyserBindPanel
                    inst={selectedBuilding}
                    def={selectedDef}
                    availableGeysers={availableGeysers}
                    matMap={matMap}
                    onBind={(boundId) =>
                      onUpdateBuilding(selectedBuilding.uid, {
                        boundGeyserInstanceId: boundId,
                      })
                    }
                  />
                )}

                {/* Automation / Sensor / Valve / Gate / Battery Structured Settings */}
                {(() => {
                  const ctrlSpec = getAutomationControlSpec(selectedDef.id);
                  if (!ctrlSpec) return null;
                  const parsed = parseAutomationSetting(selectedDef.id, selectedBuilding.note);
                  const liveTag = extractAutomationSetpointTag(selectedDef, selectedBuilding.note);
                  const applyStructured = (nextState: Parameters<typeof formatAutomationSettingNote>[1]) => {
                    const nextNote = mergeAutomationSettingWithNote(selectedDef.id, nextState, selectedBuilding.note);
                    onUpdateBuilding(selectedBuilding.uid, { note: nextNote || undefined });
                  };
                  return (
                    <div
                      data-testid="bp-automation-settings-panel"
                      className="rounded-lg border border-oni-oxygen/35 bg-oni-oxygen/5 p-2.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-oni-oxygen">
                          {ctrlSpec.title}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            data-testid="bp-setpoint-preview"
                            className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold border ${
                              liveTag
                                ? 'bg-slate-900/90 text-yellow-200 border-amber-400/70'
                                : 'bg-oni-bg text-oni-text-subtle border-oni-border'
                            }`}
                          >
                            {liveTag ? `画布: ${liveTag}` : '画布: 未设置'}
                          </span>
                          {selectedBuilding.note && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateBuilding(selectedBuilding.uid, { note: undefined })
                              }
                              className="text-[10px] text-oni-text-muted hover:text-oni-heat transition-colors"
                              title="清除此设备的参数标注"
                            >
                              清除
                            </button>
                          )}
                        </div>
                      </div>

                      {ctrlSpec.kind === 'threshold' && (
                        <div className="space-y-1.5">
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              data-testid="bp-setting-op-lt"
                              onClick={() =>
                                applyStructured({
                                  op: '<',
                                  value: parsed.value ?? ctrlSpec.defaultValue ?? 0,
                                })
                              }
                              className={`px-2 py-1 rounded border text-[11px] font-medium transition-colors ${
                                (parsed.op ?? ctrlSpec.defaultOp) === '<'
                                  ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen'
                                  : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                              }`}
                            >
                              低于 (&lt;) 激活
                            </button>
                            <button
                              type="button"
                              data-testid="bp-setting-op-gt"
                              onClick={() =>
                                applyStructured({
                                  op: '>',
                                  value: parsed.value ?? ctrlSpec.defaultValue ?? 0,
                                })
                              }
                              className={`px-2 py-1 rounded border text-[11px] font-medium transition-colors ${
                                (parsed.op ?? ctrlSpec.defaultOp) === '>'
                                  ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen'
                                  : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                              }`}
                            >
                              高于 (&gt;) 激活
                            </button>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              data-testid="bp-setting-value"
                              min={ctrlSpec.min}
                              max={ctrlSpec.max}
                              step={ctrlSpec.step ?? 1}
                              placeholder={String(ctrlSpec.defaultValue ?? 0)}
                              value={selectedBuilding.note ? (parsed.value ?? '') : ''}
                              onChange={(e) => {
                                if (e.target.value === '') {
                                  onUpdateBuilding(selectedBuilding.uid, { note: undefined });
                                  return;
                                }
                                const v = Number(e.target.value);
                                if (Number.isFinite(v)) {
                                  applyStructured({
                                    op: parsed.op ?? ctrlSpec.defaultOp ?? '<',
                                    value: v,
                                  });
                                }
                              }}
                              className="flex-1 min-w-0 px-2 py-1 rounded border border-oni-border bg-oni-bg text-xs font-mono text-oni-text focus:outline-none focus:border-oni-oxygen"
                            />
                            {ctrlSpec.unit && (
                              <span className="text-xs font-mono text-oni-text-muted shrink-0">
                                {ctrlSpec.unit}
                              </span>
                            )}
                          </div>
                          {ctrlSpec.presets && ctrlSpec.presets.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {ctrlSpec.presets.map((pv) => (
                                <button
                                  key={pv}
                                  type="button"
                                  onClick={() =>
                                    applyStructured({
                                      op: parsed.op ?? ctrlSpec.defaultOp ?? '<',
                                      value: pv,
                                    })
                                  }
                                  className="px-1.5 py-0.5 rounded border border-oni-border bg-oni-bg hover:border-oni-oxygen text-[10px] font-mono text-oni-text-body hover:text-oni-oxygen transition-colors"
                                >
                                  {pv}
                                  {ctrlSpec.unit || ''}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {ctrlSpec.kind === 'valve' && (
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              data-testid="bp-setting-value"
                              min={ctrlSpec.min ?? 0}
                              max={ctrlSpec.max ?? 10000}
                              step={ctrlSpec.step ?? 1}
                              placeholder={String(ctrlSpec.defaultValue ?? 1)}
                              value={selectedBuilding.note ? (parsed.value ?? '') : ''}
                              onChange={(e) => {
                                if (e.target.value === '') {
                                  onUpdateBuilding(selectedBuilding.uid, { note: undefined });
                                  return;
                                }
                                const v = Number(e.target.value);
                                if (Number.isFinite(v)) {
                                  applyStructured({
                                    value: Math.max(ctrlSpec.min ?? 0, Math.min(ctrlSpec.max ?? 10000, v)),
                                  });
                                }
                              }}
                              className="flex-1 min-w-0 px-2 py-1 rounded border border-oni-border bg-oni-bg text-xs font-mono text-oni-text focus:outline-none focus:border-oni-oxygen"
                            />
                            <span className="text-xs font-mono text-oni-text-muted shrink-0">
                              g/s
                            </span>
                          </div>
                          <input
                            type="range"
                            min={ctrlSpec.min ?? 0}
                            max={ctrlSpec.max ?? 10000}
                            step={ctrlSpec.max && ctrlSpec.max > 1000 ? 50 : 1}
                            value={parsed.value ?? ctrlSpec.defaultValue ?? 1}
                            onChange={(e) => applyStructured({ value: Number(e.target.value) })}
                            className="w-full accent-oni-oxygen h-1.5"
                          />
                          {ctrlSpec.presets && (
                            <div className="flex flex-wrap gap-1">
                              {ctrlSpec.presets.map((pv) => (
                                <button
                                  key={pv}
                                  type="button"
                                  onClick={() => applyStructured({ value: pv })}
                                  className="px-1.5 py-0.5 rounded border border-oni-border bg-oni-bg hover:border-oni-oxygen text-[10px] font-mono text-oni-text-body hover:text-oni-oxygen transition-colors"
                                >
                                  {pv >= 1000 && pv % 1000 === 0 ? `${pv / 1000}kg/s` : `${pv}g/s`}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {ctrlSpec.kind === 'meter' && (
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              data-testid="bp-setting-value"
                              min={ctrlSpec.min ?? 0}
                              max={ctrlSpec.max ?? 500}
                              step={ctrlSpec.step ?? 1}
                              placeholder={String(ctrlSpec.defaultValue ?? 1)}
                              value={selectedBuilding.note ? (parsed.value ?? '') : ''}
                              onChange={(e) => {
                                if (e.target.value === '') {
                                  onUpdateBuilding(selectedBuilding.uid, { note: undefined });
                                  return;
                                }
                                const v = Number(e.target.value);
                                if (Number.isFinite(v)) {
                                  applyStructured({
                                    value: Math.max(ctrlSpec.min ?? 0, Math.min(ctrlSpec.max ?? 500, v)),
                                  });
                                }
                              }}
                              className="flex-1 min-w-0 px-2 py-1 rounded border border-oni-border bg-oni-bg text-xs font-mono text-oni-text focus:outline-none focus:border-oni-oxygen"
                            />
                            <span className="text-xs font-mono text-oni-text-muted shrink-0">
                              {ctrlSpec.unit || 'kg'}
                            </span>
                          </div>
                          {ctrlSpec.presets && (
                            <div className="flex flex-wrap gap-1">
                              {ctrlSpec.presets.map((pv) => (
                                <button
                                  key={pv}
                                  type="button"
                                  onClick={() => applyStructured({ value: pv })}
                                  className="px-1.5 py-0.5 rounded border border-oni-border bg-oni-bg hover:border-oni-oxygen text-[10px] font-mono text-oni-text-body hover:text-oni-oxygen transition-colors"
                                >
                                  {pv}
                                  {ctrlSpec.unit || 'kg'}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {ctrlSpec.kind === 'timer' && (
                        <div className="space-y-1.5">
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                applyStructured({
                                  greenDuration: parsed.greenDuration ?? 5,
                                  redDuration: parsed.redDuration ?? 5,
                                  timerUnit: 's',
                                })
                              }
                              className={`px-2 py-1 rounded border text-[11px] font-medium ${
                                (parsed.timerUnit ?? 's') === 's'
                                  ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen'
                                  : 'border-oni-border bg-oni-bg text-oni-text-muted'
                              }`}
                            >
                              按秒 (s)
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                applyStructured({
                                  greenDuration: parsed.greenDuration ?? 0.1,
                                  redDuration: parsed.redDuration ?? 0.9,
                                  timerUnit: 'c',
                                })
                              }
                              className={`px-2 py-1 rounded border text-[11px] font-medium ${
                                parsed.timerUnit === 'c'
                                  ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen'
                                  : 'border-oni-border bg-oni-bg text-oni-text-muted'
                              }`}
                            >
                              按周期 (c)
                            </button>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <label className="space-y-0.5">
                              <span className="text-[10px] text-oni-bio font-medium">绿灯时长</span>
                              <input
                                type="number"
                                data-testid="bp-setting-green"
                                min={0.01}
                                step={parsed.timerUnit === 'c' ? 0.1 : 1}
                                placeholder="5"
                                value={selectedBuilding.note ? (parsed.greenDuration ?? '') : ''}
                                onChange={(e) => {
                                  const v = Number(e.target.value);
                                  if (Number.isFinite(v) && v > 0) {
                                    applyStructured({
                                      greenDuration: v,
                                      redDuration: parsed.redDuration ?? 5,
                                      timerUnit: parsed.timerUnit ?? 's',
                                    });
                                  }
                                }}
                                className="w-full px-2 py-1 rounded border border-oni-border bg-oni-bg text-xs font-mono text-oni-text focus:outline-none focus:border-oni-oxygen"
                              />
                            </label>
                            <label className="space-y-0.5">
                              <span className="text-[10px] text-oni-heat font-medium">红灯时长</span>
                              <input
                                type="number"
                                data-testid="bp-setting-red"
                                min={0.01}
                                step={parsed.timerUnit === 'c' ? 0.1 : 1}
                                placeholder="5"
                                value={selectedBuilding.note ? (parsed.redDuration ?? '') : ''}
                                onChange={(e) => {
                                  const v = Number(e.target.value);
                                  if (Number.isFinite(v) && v > 0) {
                                    applyStructured({
                                      greenDuration: parsed.greenDuration ?? 5,
                                      redDuration: v,
                                      timerUnit: parsed.timerUnit ?? 's',
                                    });
                                  }
                                }}
                                className="w-full px-2 py-1 rounded border border-oni-border bg-oni-bg text-xs font-mono text-oni-text focus:outline-none focus:border-oni-oxygen"
                              />
                            </label>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {[
                              { label: '绿3s/红12s', g: 3, r: 12, u: 's' as const },
                              { label: '绿5s/红5s', g: 5, r: 5, u: 's' as const },
                              { label: '绿1s/红100s', g: 1, r: 100, u: 's' as const },
                              { label: '0.01/9.99周', g: 0.01, r: 9.99, u: 'c' as const },
                            ].map((tp) => (
                              <button
                                key={tp.label}
                                type="button"
                                onClick={() =>
                                  applyStructured({
                                    greenDuration: tp.g,
                                    redDuration: tp.r,
                                    timerUnit: tp.u,
                                  })
                                }
                                className="px-1.5 py-0.5 rounded border border-oni-border bg-oni-bg hover:border-oni-oxygen text-[10px] font-mono text-oni-text-body hover:text-oni-oxygen transition-colors"
                              >
                                {tp.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {ctrlSpec.kind === 'delay' && (
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              data-testid="bp-setting-value"
                              min={ctrlSpec.min ?? 0.1}
                              max={ctrlSpec.max ?? 200}
                              step={ctrlSpec.step ?? 0.5}
                              placeholder={String(ctrlSpec.defaultValue ?? 5)}
                              value={selectedBuilding.note ? (parsed.value ?? '') : ''}
                              onChange={(e) => {
                                if (e.target.value === '') {
                                  onUpdateBuilding(selectedBuilding.uid, { note: undefined });
                                  return;
                                }
                                const v = Number(e.target.value);
                                if (Number.isFinite(v) && v > 0) {
                                  const minDelay = ctrlSpec.min ?? 0.1;
                                  const maxDelay = ctrlSpec.max ?? 200;
                                  applyStructured({ value: Math.max(minDelay, Math.min(maxDelay, v)) });
                                }
                              }}
                              className="flex-1 min-w-0 px-2 py-1 rounded border border-oni-border bg-oni-bg text-xs font-mono text-oni-text focus:outline-none focus:border-oni-oxygen"
                            />
                            <span className="text-xs font-mono text-oni-text-muted shrink-0">秒 (s)</span>
                          </div>
                          {ctrlSpec.presets && (
                            <div className="flex flex-wrap gap-1">
                              {ctrlSpec.presets.map((pv) => (
                                <button
                                  key={pv}
                                  type="button"
                                  onClick={() => applyStructured({ value: pv })}
                                  className="px-1.5 py-0.5 rounded border border-oni-border bg-oni-bg hover:border-oni-oxygen text-[10px] font-mono text-oni-text-body hover:text-oni-oxygen"
                                >
                                  {pv}s
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {ctrlSpec.kind === 'element' && (
                        <div className="space-y-1.5">
                          <input
                            type="text"
                            data-testid="bp-setting-element"
                            maxLength={12}
                            placeholder="输入元素名，如：氢气、氧气、水"
                            value={parsed.elementName ?? ''}
                            onChange={(e) => applyStructured({ elementName: e.target.value })}
                            className="w-full px-2 py-1 rounded border border-oni-border bg-oni-bg text-xs text-oni-text focus:outline-none focus:border-oni-oxygen"
                          />
                          {ctrlSpec.quickElements && (
                            <div className="flex flex-wrap gap-1">
                              {ctrlSpec.quickElements.map((el) => (
                                <button
                                  key={el}
                                  type="button"
                                  onClick={() => applyStructured({ elementName: el })}
                                  className={`px-1.5 py-0.5 rounded border text-[10px] transition-colors ${
                                    parsed.elementName === el
                                      ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                                      : 'border-oni-border bg-oni-bg text-oni-text-body hover:border-oni-oxygen'
                                  }`}
                                >
                                  {el}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {ctrlSpec.kind === 'switch' && (
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => applyStructured({ switchOn: true })}
                            className={`px-2 py-1.5 rounded border text-xs font-medium ${
                              parsed.switchOn !== false
                                ? 'border-oni-bio bg-oni-bio/15 text-oni-bio'
                                : 'border-oni-border bg-oni-bg text-oni-text-muted'
                            }`}
                          >
                            绿灯（开启）
                          </button>
                          <button
                            type="button"
                            onClick={() => applyStructured({ switchOn: false })}
                            className={`px-2 py-1.5 rounded border text-xs font-medium ${
                              parsed.switchOn === false
                                ? 'border-oni-heat bg-oni-heat/15 text-oni-heat'
                                : 'border-oni-border bg-oni-bg text-oni-text-muted'
                            }`}
                          >
                            红灯（关闭）
                          </button>
                        </div>
                      )}

                      {ctrlSpec.kind === 'battery' && (
                        <div className="space-y-1.5">
                          <div className="grid grid-cols-2 gap-1.5">
                            <label className="space-y-0.5">
                              <span className="text-[10px] text-oni-text-muted">低阈值 (%)</span>
                              <input
                                type="number"
                                data-testid="bp-setting-low"
                                min={0}
                                max={100}
                                step={5}
                                placeholder="30"
                                value={selectedBuilding.note ? (parsed.lowPct ?? '') : ''}
                                onChange={(e) => {
                                  if (e.target.value === '') {
                                    onUpdateBuilding(selectedBuilding.uid, { note: undefined });
                                    return;
                                  }
                                  const v = Number(e.target.value);
                                  if (Number.isFinite(v)) {
                                    const clamped = Math.round(Math.max(0, Math.min(100, v)));
                                    applyStructured({
                                      lowPct: clamped,
                                      highPct: Math.max(clamped, parsed.highPct ?? 90),
                                    });
                                  }
                                }}
                                className="w-full px-2 py-1 rounded border border-oni-border bg-oni-bg text-xs font-mono text-oni-text focus:outline-none focus:border-oni-oxygen"
                              />
                            </label>
                            <label className="space-y-0.5">
                              <span className="text-[10px] text-oni-text-muted">高阈值 (%)</span>
                              <input
                                type="number"
                                data-testid="bp-setting-high"
                                min={0}
                                max={100}
                                step={5}
                                placeholder="90"
                                value={selectedBuilding.note ? (parsed.highPct ?? '') : ''}
                                onChange={(e) => {
                                  if (e.target.value === '') {
                                    onUpdateBuilding(selectedBuilding.uid, { note: undefined });
                                    return;
                                  }
                                  const v = Number(e.target.value);
                                  if (Number.isFinite(v)) {
                                    const clamped = Math.round(Math.max(0, Math.min(100, v)));
                                    applyStructured({
                                      lowPct: Math.min(clamped, parsed.lowPct ?? 30),
                                      highPct: clamped,
                                    });
                                  }
                                }}
                                className="w-full px-2 py-1 rounded border border-oni-border bg-oni-bg text-xs font-mono text-oni-text focus:outline-none focus:border-oni-oxygen"
                              />
                            </label>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {[
                              { low: 20, high: 90 },
                              { low: 30, high: 90 },
                              { low: 50, high: 95 },
                              { low: 85, high: 97 },
                            ].map((bp) => (
                              <button
                                key={`${bp.low}-${bp.high}`}
                                type="button"
                                onClick={() => applyStructured({ lowPct: bp.low, highPct: bp.high })}
                                className="px-1.5 py-0.5 rounded border border-oni-border bg-oni-bg hover:border-oni-oxygen text-[10px] font-mono text-oni-text-body hover:text-oni-oxygen transition-colors"
                              >
                                {bp.low}~{bp.high}%
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="pt-1 border-t border-oni-border/50 space-y-0.5">
                        <label className="block text-[10px] text-oni-text-subtle">
                          参数文本 / 备注（实时同步画布胶囊）
                        </label>
                        <input
                          type="text"
                          data-testid="bp-setting-note"
                          maxLength={80}
                          placeholder="如：低于 25°C / 限流 1g/s / 绿3s/红12s"
                          value={selectedBuilding.note || ''}
                          onChange={(e) =>
                            onUpdateBuilding(selectedBuilding.uid, {
                              note: e.target.value || undefined,
                            })
                          }
                          className="w-full px-2 py-1 rounded border border-oni-border bg-oni-bg text-[11px] text-oni-text focus:outline-none focus:border-oni-oxygen"
                        />
                      </div>
                    </div>
                  );
                })()}

                {/* Planter / Farm Tile / Flower Vase Seed Selector (2-way synced with canvas & BlueprintsV2) */}
                {onSetPlanterSeed && (() => {
                  const pSpec = getPlanterSpec(selectedDef.id);
                  if (!pSpec) return null;
                  const effective = resolveEffectivePlanterSeed(doc, selectedBuilding, selectedDef);
                  const curSeedId = effective?.seedId ?? '';
                  const curEntry = curSeedId ? getSeedEntryBySeedId(curSeedId) : null;
                  const compat = curEntry
                    ? isSeedNativelyCompatible(selectedDef.id, selectedBuilding.rotation, curEntry)
                    : null;
                  const showAll =
                    showAllSeedsInPicker ||
                    Boolean(pSpec.supportsFlowerPotTrick) ||
                    Boolean(curEntry && compat && (!compat.ok || compat.isTrick));
                  const seedOpts = getCompatibleSeedsForPlanter(
                    selectedDef.id,
                    selectedBuilding.rotation,
                    showAll,
                  );
                  const nativeOpts = seedOpts.filter((o) => o.native);
                  const extraOpts = seedOpts.filter((o) => !o.native);
                  return (
                    <div
                      data-testid="bp-planter-seed-panel"
                      className="rounded-lg border border-oni-bio/40 bg-oni-bio/5 p-2.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-oni-bio">
                          种植作物 / 种子（同步画布与 Mod）
                        </span>
                        {curSeedId && (
                          <button
                            type="button"
                            onClick={() => onSetPlanterSeed(selectedBuilding.uid, undefined)}
                            className="text-[10px] text-oni-text-muted hover:text-oni-heat transition-colors"
                          >
                            清除
                          </button>
                        )}
                      </div>
                      <select
                        data-testid="bp-planter-seed-select"
                        value={curSeedId}
                        onChange={(e) =>
                          onSetPlanterSeed(
                            selectedBuilding.uid,
                            e.target.value || undefined,
                          )
                        }
                        className="w-full px-2 py-1.5 rounded border border-oni-border bg-oni-bg text-xs text-oni-text"
                      >
                        <option value="">（未种植）</option>
                        {curSeedId && !curEntry && (
                          <option value={curSeedId}>
                            [未收录] {curSeedId}
                          </option>
                        )}
                        {nativeOpts.length > 0 && (
                          <optgroup
                            label={`原生兼容（${pSpec.allowedTags.map(formatSeedTagZh).join('/')}${
                              pSpec.supportsFlipV
                                ? selectedBuilding.rotation === 180
                                  ? ' · 倒挂'
                                  : ' · 直立'
                                : ''
                            }）`}
                          >
                            {nativeOpts.map((o) => (
                              <option key={o.entry.seedId} value={o.entry.seedId}>
                                {getSeedDisplayName(o.entry.seedId)}
                                {o.entry.isDecorOnly ? ' · 装饰' : ''}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {extraOpts.length > 0 && (
                          <optgroup label="其他植物（花盆白嫖 / 跨类预览）">
                            {extraOpts.map((o) => (
                              <option key={o.entry.seedId} value={o.entry.seedId}>
                                {getSeedDisplayName(o.entry.seedId)}
                                {o.entry.direction === 'Bottom' ? ' [倒挂]' : ''}
                                {o.entry.seedTags.includes('WaterSeed') ? ' [水生]' : ''}
                                {o.entry.seedTags.includes('LargeSeed') ? ' [大型]' : ''}
                                {o.entry.seedTags.includes('BackwallSeed') ? ' [背景]' : ''}
                                {o.entry.isDecorOnly ? ' [装饰]' : ''}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                      <div className="flex items-center justify-between gap-2 text-[10px] text-oni-text-muted">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={showAll}
                            onChange={(e) => setShowAllSeedsInPicker(e.target.checked)}
                            className="rounded border-oni-border"
                          />
                          <span>显示全部植物</span>
                        </label>
                        {curSeedId && (
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedBuilding.autoReplacePlant)}
                              onChange={(e) =>
                                onSetPlanterSeed(selectedBuilding.uid, curSeedId, {
                                  autoReplacePlant: e.target.checked,
                                })
                              }
                              className="rounded border-oni-border"
                            />
                            <span>自动补种</span>
                          </label>
                        )}
                      </div>
                      {curSeedId && (
                        <div className="text-[10px] leading-snug space-y-0.5">
                          <div className="font-mono text-oni-text-subtle">
                            Mod 种子：{curSeedId}
                            {selectedBuilding.plantedFilterTag
                              ? ` · ${selectedBuilding.plantedFilterTag}`
                              : ''}
                          </div>
                          {compat && (!compat.ok || compat.isTrick) && compat.reason && (
                            <div className={compat.ok ? 'text-oni-caution' : 'text-oni-heat'}>
                              {compat.reason}
                            </div>
                          )}
                          {curEntry?.isDecorOnly && (
                            <div className="text-pink-300">
                              装饰植物已以花标同步显示在画布，不计入生产工作台消耗。
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Multi-Recipe Product-Grouped Queue Panel (ONI ComplexFabricator style) */}
                {selectedRecipeGroup && (
                  <BlueprintRecipeQueuePanel
                    recipeGroup={selectedRecipeGroup}
                    catalogBuildingId={
                      selectedBuilding.catalogBuildingId || selectedDef.catalogBuildingId || ''
                    }
                    recipeQueue={selectedBuilding.recipeQueue}
                    enabledDlcs={enabledDlcs}
                    timeUnit={timeUnit}
                    onChange={(patch) => onUpdateBuilding(selectedBuilding.uid, patch)}
                  />
                )}

                {/* Construction Recipe & Material (ALL slots editable: primary + secondary/tertiary) */}
                {(() => {
                  const resolved = resolveBuildingConstruction(selectedDef);
                  if (resolved.constructionSlots.length === 0 || resolved.materialCategory === 'none') {
                    return (
                      <div className="space-y-1">
                        <div className="text-[11px] font-semibold text-oni-text-subtle">
                          建造配方与材质
                        </div>
                        <div className="px-2.5 py-1.5 rounded border border-oni-border/70 bg-oni-bg/50 text-[11px] text-oni-text-muted">
                          自然地貌 / POI（无需建造材料，不计入工程 BOM）
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-[11px] font-semibold text-oni-text-subtle">
                          建造材质（计入工程 BOM · 全槽位可换）
                        </label>
                        {resolved.buildCostKg > 0 && (
                          <span className="font-mono tabular-nums text-[10px] text-oni-text-muted shrink-0">
                            总重 {formatMass(resolved.buildCostKg)}
                          </span>
                        )}
                      </div>
                      <div className="space-y-1.5">
                        {resolved.constructionSlots.map((slot, idx) => {
                          const catMeta = ONI_MATERIAL_CATEGORY_META[slot.category];
                          const selectableIds = getSelectableMaterialsForCategory(
                            slot.category,
                            enabledDlcs,
                            slot.defaultMaterialId,
                          );
                          const effectiveMatId = resolveEffectiveSlotMaterialId(
                            selectedBuilding,
                            idx,
                            slot,
                          );
                          const amountLabel =
                            slot.category === 'fiber' && slot.unitCount
                              ? `${slot.unitCount} ${slot.unitLabel || '单位'}`
                              : formatMass(slot.massKg);
                          return (
                            <div
                              key={`${slot.category}-${idx}`}
                              className="rounded-md border border-oni-border/80 bg-oni-bg/45 p-1.5 space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2 text-[10px]">
                                <span className="font-semibold text-oni-text-body">
                                  {idx === 0 ? '主材料' : `材料 ${idx + 1}`} · {catMeta.label}
                                </span>
                                <span className="font-mono tabular-nums text-oni-text-strong shrink-0">
                                  {amountLabel}
                                  {slot.unitCount && slot.unitLabel && slot.category !== 'fiber'
                                    ? ` (${slot.unitCount}${slot.unitLabel})`
                                    : ''}
                                </span>
                              </div>
                              <select
                                data-testid={`bp-inspector-slot-mat-${idx}`}
                                value={effectiveMatId}
                                disabled={selectableIds.length <= 1}
                                onChange={(e) => {
                                  const patch = patchBuildingSlotMaterial(
                                    selectedBuilding,
                                    resolved.constructionSlots,
                                    idx,
                                    e.target.value,
                                  );
                                  onUpdateBuilding(selectedBuilding.uid, patch);
                                }}
                                className="w-full px-2 py-1 rounded border border-oni-border bg-oni-surface text-xs text-oni-text disabled:opacity-75"
                              >
                                {selectableIds.map((mid) => (
                                  <option key={mid} value={mid}>
                                    {matMap[mid]?.name || mid}
                                    {mid === slot.defaultMaterialId ? '（默认）' : ''}
                                  </option>
                                ))}
                              </select>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* Door Open/Auto State */}
                {selectedDef.objectLayer === 'door' && (
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-oni-text-subtle">
                      门状态（蓝图标记）
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateBuilding(selectedBuilding.uid, { isOpen: undefined })
                        }
                        className={`px-2 py-1.5 rounded border text-xs font-medium transition-colors ${
                          !selectedBuilding.isOpen
                            ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen'
                            : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                        }`}
                      >
                        默认 / 自动
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateBuilding(selectedBuilding.uid, { isOpen: true })
                        }
                        className={`px-2 py-1.5 rounded border text-xs font-medium transition-colors ${
                          selectedBuilding.isOpen
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                        }`}
                      >
                        保持开启
                      </button>
                    </div>
                  </div>
                )}

                {/* Ports & Engineering Specs */}
                <div className="space-y-1.5 pt-2 border-t border-oni-border/70">
                  <div className="text-[11px] font-semibold text-oni-text-subtle">
                    真实占位与端口规范
                  </div>
                  <div className="text-xs text-oni-text-muted space-y-1">
                    <div>
                      建造规则：<span className="text-oni-text-strong">{selectedDef.buildRule}</span>
                      {selectedDef.solidOffsets && selectedDef.solidOffsets.length > 0 && (
                        <span> · 含 {selectedDef.solidOffsets.length} 格实心底座</span>
                      )}
                    </div>
                    {selectedDef.gamePrefabId && (
                      <div className="font-mono text-[11px] text-oni-text-subtle">
                        Prefab: {selectedDef.gamePrefabId}
                      </div>
                    )}
                    {selectedDef.sweepRadius && (
                      <div className="text-oni-oxygen">
                        有效抓取范围：{selectedDef.sweepRadius * 2 + 1}×
                        {selectedDef.sweepRadius * 2 + 1} 格
                      </div>
                    )}
                    {selectedDef.ports.length > 0 && (
                      <div className="pt-1 space-y-0.5">
                        {selectedDef.ports.map((p, idx) => (
                          <div
                            key={`${p.kind}-${idx}`}
                            className="flex items-center justify-between font-mono text-[11px]"
                          >
                            <span className="text-oni-text-body">
                              {PORT_LABEL[p.kind] || p.kind}
                              {p.label ? ` · ${p.label}` : ''}
                            </span>
                            <span className="text-oni-text-subtle">
                              ({p.dx}, {p.dy})
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : selectedLiquid && effectiveLiquidKey ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-oni-border">
                  <div>
                    <div className="text-sm font-bold text-oni-text-strong">
                      液体格 · {matMap[selectedLiquid.materialId]?.name || selectedLiquid.materialId}
                    </div>
                    <div className="text-[11px] font-mono text-oni-text-subtle">
                      坐标 ({effectiveLiquidKey})
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {onReuseSelectedEntity && (
                      <button
                        type="button"
                        onClick={onReuseSelectedEntity}
                        title="复用该液体画笔继续铺设 (Ctrl+D)"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-oni-border hover:border-oni-oxygen text-oni-text-body hover:text-oni-oxygen text-[11px]"
                      >
                        <Copy className="w-3 h-3" />
                        <span>复用</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteLiquidCell(effectiveLiquidKey)}
                      title="删除液体格"
                      className="p-1.5 rounded border border-oni-border hover:border-oni-heat text-oni-text-muted hover:text-oni-heat"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-oni-text-subtle">
                    液体类型
                  </label>
                  <select
                    value={selectedLiquid.materialId}
                    onChange={(e) =>
                      onUpdateLiquidCell(effectiveLiquidKey, { materialId: e.target.value })
                    }
                    className="w-full px-2 py-1.5 rounded border border-oni-border bg-oni-bg text-xs text-oni-text"
                  >
                    {liquidMaterials.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-oni-text-subtle">
                    单格质量 (kg)
                  </label>
                  <NumericInput
                    value={selectedLiquid.massKg}
                    min={0.001}
                    max={10000}
                    step={10}
                    allowDecimal
                    defaultValue={100}
                    onChange={(v) => {
                      const lv: LiquidFillLevel = v < 5 ? 'drop' : v < 500 ? 'half' : 'full';
                      onUpdateLiquidCell(effectiveLiquidKey, { massKg: v, fillLevel: lv });
                    }}
                    aria-label="单格液体质量 (kg)"
                    className="w-full px-2 py-1.5 font-mono tabular-nums rounded border border-oni-border bg-oni-bg text-xs text-oni-text focus:outline-none focus:border-oni-oxygen"
                  />
                </div>
              </div>
            ) : selectedGas && selectedGasKey ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-oni-border">
                  <div>
                    <div className="text-sm font-bold text-oni-text-strong">
                      气体格 · {matMap[selectedGas.materialId]?.name || selectedGas.materialId}
                    </div>
                    <div className="text-[11px] font-mono text-oni-text-subtle">
                      坐标 ({selectedGasKey})
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {onReuseSelectedEntity && (
                      <button
                        type="button"
                        onClick={onReuseSelectedEntity}
                        title="复用该气体画笔继续铺设 (Ctrl+D)"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-oni-border hover:border-oni-oxygen text-oni-text-body hover:text-oni-oxygen text-[11px]"
                      >
                        <Copy className="w-3 h-3" />
                        <span>复用</span>
                      </button>
                    )}
                    {onDeleteGasCell && (
                      <button
                        type="button"
                        onClick={() => onDeleteGasCell(selectedGasKey)}
                        title="删除气体格"
                        className="p-1.5 rounded border border-oni-border hover:border-oni-heat text-oni-text-muted hover:text-oni-heat"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-oni-text-subtle">
                    气体介质
                  </label>
                  <select
                    value={selectedGas.materialId}
                    onChange={(e) =>
                      onUpdateGasCell?.(selectedGasKey, { materialId: e.target.value })
                    }
                    className="w-full px-2 py-1.5 rounded border border-oni-border bg-oni-bg text-xs text-oni-text"
                  >
                    {gasMaterials.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-oni-text-subtle">
                    单格质量 (kg)
                  </label>
                  <NumericInput
                    value={selectedGas.massKg}
                    min={0.01}
                    max={10000}
                    step={0.5}
                    allowDecimal
                    defaultValue={1.5}
                    onChange={(v) => onUpdateGasCell?.(selectedGasKey, { massKg: v })}
                    aria-label="单格气体质量 (kg)"
                    className="w-full px-2 py-1.5 font-mono tabular-nums rounded border border-oni-border bg-oni-bg text-xs text-oni-text focus:outline-none focus:border-oni-oxygen"
                  />
                </div>
              </div>
            ) : selectedCellEntity?.kind === 'conduit' &&
                doc.conduits[selectedCellEntity.layer]?.[selectedCellEntity.key] ? (() => {
                const cLayer = selectedCellEntity.layer;
                const cKey = selectedCellEntity.key;
                const cCell = doc.conduits[cLayer][cKey];
                const cSpec = CONDUIT_VARIANT_SPECS[cCell.variant];
                const layerVariants = (Object.keys(CONDUIT_VARIANT_SPECS) as ConduitVariantId[]).filter(
                  (vid) => CONDUIT_VARIANT_SPECS[vid].layer === cLayer,
                );
                const cRes = resolveConduitConstruction(cCell.variant);
                const primarySlot = cRes.slots[0];
                const selectableMatIds = primarySlot
                  ? getSelectableMaterialsForCategory(
                      primarySlot.category,
                      enabledDlcs,
                      primarySlot.defaultMaterialId,
                    )
                  : [];
                const effectiveMatId = primarySlot
                  ? resolveEffectivePrimaryMaterialId(
                      cCell.materialId,
                      primarySlot.category,
                      primarySlot.defaultMaterialId,
                    )
                  : cCell.materialId;
                const layerLabelMap: Record<ConduitLayerType, string> = {
                  liquid: '液体管道',
                  gas: '气体管道',
                  power: '电力线缆',
                  automation: '自动化信号',
                  conveyor: '运输轨道',
                };
                return (
                  <div className="space-y-3" data-testid="bp-selected-conduit-panel">
                    <div className="flex items-center justify-between pb-2 border-b border-oni-border">
                      <div>
                        <div className="text-sm font-bold text-oni-text-strong">
                          {cSpec?.name || cCell.variant}
                        </div>
                        <div className="text-[11px] font-mono text-oni-text-subtle">
                          {layerLabelMap[cLayer]} · 坐标 ({cKey})
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        {onReuseSelectedEntity && (
                          <button
                            type="button"
                            onClick={onReuseSelectedEntity}
                            title="复用该管线（含类型与材质）连续铺设 (Ctrl+D)"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-oni-border hover:border-oni-oxygen text-oni-text-body hover:text-oni-oxygen text-[11px]"
                          >
                            <Copy className="w-3 h-3" />
                            <span>复用</span>
                          </button>
                        )}
                        {onDeleteConduitCell && (
                          <button
                            type="button"
                            onClick={() => onDeleteConduitCell(cLayer, cKey)}
                            title="删除该格管线 (Del)"
                            className="p-1.5 rounded border border-oni-border hover:border-oni-heat text-oni-text-muted hover:text-oni-heat"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-semibold text-oni-text-subtle">
                        管线类型
                      </label>
                      <select
                        value={cCell.variant}
                        onChange={(e) =>
                          onUpdateConduitCell?.(cLayer, cKey, {
                            variant: e.target.value as ConduitVariantId,
                          })
                        }
                        className="w-full px-2 py-1.5 rounded border border-oni-border bg-oni-bg text-xs text-oni-text"
                      >
                        {layerVariants.map((vid) => (
                          <option key={vid} value={vid}>
                            {CONDUIT_VARIANT_SPECS[vid].name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {primarySlot && selectableMatIds.length > 0 && (
                      <div className="space-y-1">
                        <label className="block text-[11px] font-semibold text-oni-text-subtle">
                          建造材质（{ONI_MATERIAL_CATEGORY_META[primarySlot.category].label}）
                        </label>
                        <select
                          value={effectiveMatId || ''}
                          onChange={(e) =>
                            onUpdateConduitCell?.(cLayer, cKey, {
                              materialId: e.target.value,
                            })
                          }
                          className="w-full px-2 py-1.5 rounded border border-oni-border bg-oni-bg text-xs text-oni-text"
                        >
                          {selectableMatIds.map((mid) => (
                            <option key={mid} value={mid}>
                              {matMap[mid]?.name || mid}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {onUpdateConduitCell && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateConduitCell(
                            cLayer,
                            cKey,
                            {
                              variant: cCell.variant,
                              materialId: effectiveMatId,
                            },
                            true,
                          )
                        }
                        className="w-full px-2.5 py-1.5 rounded border border-oni-oxygen/40 bg-oni-oxygen/10 hover:bg-oni-oxygen/20 text-oni-oxygen text-[11px] font-medium transition-colors"
                      >
                        将当前类型与材质应用到整条连通管线
                      </button>
                    )}
                  </div>
                );
              })() : selectedPlant ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-oni-border">
                  <div>
                    <div className="text-sm font-bold text-oni-text-strong">
                      植物 · {plantNameMap[selectedPlant.plantId] || selectedPlant.plantId}
                    </div>
                    <div className="text-[11px] font-mono text-oni-text-subtle">
                      坐标 ({selectedPlant.x}, {selectedPlant.y})
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {onReuseSelectedEntity && (
                      <button
                        type="button"
                        onClick={onReuseSelectedEntity}
                        title="复用该植物（含野生/倒挂状态）连续放置 (Ctrl+D)"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-oni-border hover:border-oni-oxygen text-oni-text-body hover:text-oni-oxygen text-[11px]"
                      >
                        <Copy className="w-3 h-3" />
                        <span>复用</span>
                      </button>
                    )}
                    {onDeletePlant && (
                      <button
                        type="button"
                        onClick={() => onDeletePlant(selectedPlant.uid)}
                        title="移除植物"
                        className="p-1.5 rounded border border-oni-border hover:border-oni-heat text-oni-text-muted hover:text-oni-heat"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  {onUpdatePlant && (
                    <div className="space-y-1">
                      <label className="block text-[11px] font-semibold text-oni-text-subtle">
                        植物种类（同步至下方/所属种植地）
                      </label>
                      <select
                        value={selectedPlant.plantId}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          const nextEntry = getSeedEntryByWebPlantId(nextId);
                          onUpdatePlant(selectedPlant.uid, {
                            plantId: nextId,
                            hanging: nextEntry ? nextEntry.direction === 'Bottom' || undefined : selectedPlant.hanging,
                          });
                        }}
                        className="w-full px-2 py-1.5 rounded border border-oni-border bg-oni-bg text-xs text-oni-text"
                      >
                        {PLANT_SEED_CATALOG.filter((e) => Boolean(e.webPlantId)).map((e) => (
                          <option key={e.webPlantId!} value={e.webPlantId!}>
                            {getSeedDisplayName(e.seedId)}
                            {e.direction === 'Bottom' ? ' [倒挂]' : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {(() => {
                    const linkedPlanter = findPlanterForPlant(doc, selectedPlant);
                    if (!linkedPlanter) return null;
                    const pDef = defMap[linkedPlanter.defId];
                    return (
                      <div className="px-2 py-1 rounded border border-oni-bio/35 bg-oni-bio/5 text-[10px] text-oni-bio">
                        已关联种植地：{pDef?.name || linkedPlanter.defId} ({linkedPlanter.x},{' '}
                        {linkedPlanter.y})，导出蓝图 Mod 时自动写入种子订单
                      </div>
                    );
                  })()}
                  <label className="flex items-center gap-2 cursor-pointer text-oni-text-body">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedPlant.wild)}
                      onChange={(e) =>
                        onUpdatePlant?.(selectedPlant.uid, { wild: e.target.checked })
                      }
                      className="rounded border-oni-border"
                    />
                    <span>野生种植（树鼠自然种植预览标记）</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-oni-text-body">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedPlant.hanging)}
                      onChange={(e) =>
                        onUpdatePlant?.(selectedPlant.uid, { hanging: e.target.checked })
                      }
                      className="rounded border-oni-border"
                    />
                    <span>吊顶倒挂生长</span>
                  </label>
                </div>
              </div>
            ) : selectedCritter ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-oni-border">
                  <div>
                    <div className="text-sm font-bold text-oni-text-strong">
                      小动物 · {CRITTER_MAP[selectedCritter.critterId]?.name || selectedCritter.critterId}
                    </div>
                    <div className="text-[11px] font-mono text-oni-text-subtle">
                      坐标 ({selectedCritter.x}, {selectedCritter.y}) · 朝向{' '}
                      {selectedCritter.flippedX ? '左' : '右'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {onReuseSelectedEntity && (
                      <button
                        type="button"
                        onClick={onReuseSelectedEntity}
                        title="复用该小动物连续放置 (Ctrl+D)"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-oni-border hover:border-oni-oxygen text-oni-text-body hover:text-oni-oxygen text-[11px]"
                      >
                        <Copy className="w-3 h-3" />
                        <span>复用</span>
                      </button>
                    )}
                    {onUpdateCritter && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateCritter(selectedCritter.uid, {
                            flippedX: !selectedCritter.flippedX,
                          })
                        }
                        title="翻转朝向 (F)"
                        className="p-1.5 rounded border border-oni-border hover:border-oni-oxygen text-oni-text-muted hover:text-oni-oxygen"
                      >
                        <FlipHorizontal2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {onDeleteCritter && (
                      <button
                        type="button"
                        onClick={() => onDeleteCritter(selectedCritter.uid)}
                        title="移除小动物"
                        className="p-1.5 rounded border border-oni-border hover:border-oni-heat text-oni-text-muted hover:text-oni-heat"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                {CRITTER_MAP[selectedCritter.critterId] && (
                  <div className="text-[11px] text-oni-text-subtle">
                    空间需求：每只{' '}
                    <span className="font-mono text-oni-text-strong">
                      {CRITTER_MAP[selectedCritter.critterId].tilesPerCritter}
                    </span>{' '}
                    格{CRITTER_MAP[selectedCritter.critterId].isAquatic ? '水体' : '房间空间'}
                  </div>
                )}
              </div>
            ) : selectedNote ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-oni-border">
                  <div>
                    <div className="text-sm font-bold text-oni-text-strong">画布备注标签</div>
                    <div className="text-[11px] font-mono text-oni-text-subtle">
                      锚点坐标 ({selectedNote.x}, {selectedNote.y})
                    </div>
                  </div>
                  {onDeleteNote && (
                    <button
                      type="button"
                      onClick={() => onDeleteNote(selectedNote.uid)}
                      title="删除备注标签"
                      className="p-1.5 rounded border border-oni-border hover:border-oni-heat text-oni-text-muted hover:text-oni-heat"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-oni-text-subtle">
                    标题（可选，导出至游戏 TextNote.title）
                  </label>
                  <input
                    type="text"
                    maxLength={48}
                    value={selectedNote.title || ''}
                    onChange={(e) =>
                      onUpdateNote?.(selectedNote.uid, { title: e.target.value || undefined })
                    }
                    placeholder="例如：水门要点 / 温控阈值"
                    className="w-full px-2.5 py-1.5 rounded border border-oni-border bg-oni-bg text-xs text-oni-text focus:outline-none focus:border-oni-oxygen"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-oni-text-subtle">
                    备注内容（最多 3 行，支持换行）
                  </label>
                  <textarea
                    rows={3}
                    maxLength={120}
                    value={selectedNote.text}
                    onChange={(e) => onUpdateNote?.(selectedNote.uid, { text: e.target.value })}
                    placeholder="输入工程备注，如：温控阈值 > 25°C、双液各 30g…"
                    className="w-full px-2.5 py-1.5 rounded border border-oni-border bg-oni-bg text-xs text-oni-text focus:outline-none focus:border-oni-oxygen resize-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-oni-text-subtle">
                    图标符号（同步游戏 TextNote.symbol）
                  </label>
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => onUpdateNote?.(selectedNote.uid, { symbol: undefined })}
                      className={`px-2 py-0.5 rounded border text-[11px] ${
                        !selectedNote.symbol
                          ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen font-semibold'
                          : 'border-oni-border bg-oni-bg text-oni-text-muted'
                      }`}
                    >
                      无
                    </button>
                    {(Object.keys(BLUEPRINT_NOTE_SYMBOL_LABELS) as BlueprintNoteSymbol[]).map((sym) => {
                      const active = selectedNote.symbol === sym;
                      return (
                        <button
                          key={sym}
                          type="button"
                          onClick={() => onUpdateNote?.(selectedNote.uid, { symbol: sym })}
                          className={`w-6 h-6 inline-flex items-center justify-center rounded border text-xs ${
                            active
                              ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-bold'
                              : 'border-oni-border bg-oni-bg text-oni-text-body hover:border-oni-oxygen'
                          }`}
                        >
                          {BLUEPRINT_NOTE_SYMBOL_LABELS[sym]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-oni-text-subtle">
                    标签配色
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(Object.keys(BLUEPRINT_NOTE_COLOR_STYLES) as BlueprintNoteColor[]).map((ck) => {
                      const st = BLUEPRINT_NOTE_COLOR_STYLES[ck];
                      const active = (selectedNote.color || 'amber') === ck;
                      return (
                        <button
                          key={ck}
                          type="button"
                          onClick={() => onUpdateNote?.(selectedNote.uid, { color: ck })}
                          title={st.label}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] transition-colors ${
                            active
                              ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-text-strong font-semibold'
                              : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                          }`}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: st.dot }}
                          />
                          <span>{st.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="text-[11px] text-oni-text-subtle">
                  提示：在选择模式下可直接拖拽备注移动位置，或双击画布标签快速就地编辑。
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="text-xs font-semibold text-oni-text-strong">画布与蓝图设置</div>
                <div className="space-y-1">
                  <label className="block text-[11px] text-oni-text-subtle">蓝图名称</label>
                  <input
                    type="text"
                    value={doc.name}
                    onChange={(e) => onUpdateDocMeta({ name: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded border border-oni-border bg-oni-bg text-xs text-oni-text"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] text-oni-text-subtle">
                    文件夹分类（与游戏 blueprints/ 子目录对应）
                  </label>
                  <input
                    type="text"
                    value={doc.folder || ''}
                    onChange={(e) => onUpdateDocMeta({ folder: e.target.value.trim() || undefined })}
                    placeholder="留空为主文件夹，如：制氧 / 畜牧 / 大叔"
                    className="w-full px-2.5 py-1.5 rounded border border-oni-border bg-oni-bg text-xs text-oni-text placeholder:text-oni-text-subtle"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] text-oni-text-subtle">蓝图描述（同步 userdesc）</label>
                  <textarea
                    rows={2}
                    value={doc.description || ''}
                    onChange={(e) => onUpdateDocMeta({ description: e.target.value || undefined })}
                    placeholder="记录模块产出、建造前提或运行要点…"
                    className="w-full px-2.5 py-1.5 rounded border border-oni-border bg-oni-bg text-xs text-oni-text placeholder:text-oni-text-subtle resize-none"
                  />
                </div>
                {onChangeNoteOpacity && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-oni-text-subtle">
                      <span>画布便签透明度</span>
                      <span className="font-mono tabular-nums">{Math.round(noteOpacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={1}
                      step={0.05}
                      value={noteOpacity}
                      onChange={(e) => onChangeNoteOpacity(Number(e.target.value))}
                      className="w-full accent-oni-oxygen"
                    />
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="block text-[11px] text-oni-text-subtle">
                      网格宽度 ({BLUEPRINT_MIN_WIDTH}-{BLUEPRINT_MAX_WIDTH})
                    </label>
                    <NumericInput
                      value={doc.width}
                      min={BLUEPRINT_MIN_WIDTH}
                      max={BLUEPRINT_MAX_WIDTH}
                      defaultValue={doc.width}
                      commitOnBlurOnly
                      onChange={(nextW) => {
                        if (onResizeCanvas) onResizeCanvas(nextW, doc.height);
                        else onUpdateDocMeta({ width: nextW });
                      }}
                      aria-label="网格宽度"
                      className="w-full px-2 py-1.5 font-mono tabular-nums rounded border border-oni-border bg-oni-bg text-xs text-oni-text focus:outline-none focus:border-oni-oxygen"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] text-oni-text-subtle">
                      网格高度 ({BLUEPRINT_MIN_HEIGHT}-{BLUEPRINT_MAX_HEIGHT})
                    </label>
                    <NumericInput
                      value={doc.height}
                      min={BLUEPRINT_MIN_HEIGHT}
                      max={BLUEPRINT_MAX_HEIGHT}
                      defaultValue={doc.height}
                      commitOnBlurOnly
                      onChange={(nextH) => {
                        if (onResizeCanvas) onResizeCanvas(doc.width, nextH);
                        else onUpdateDocMeta({ height: nextH });
                      }}
                      aria-label="网格高度"
                      className="w-full px-2 py-1.5 font-mono tabular-nums rounded border border-oni-border bg-oni-bg text-xs text-oni-text focus:outline-none focus:border-oni-oxygen"
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 pt-1 cursor-pointer text-oni-text-body">
                  <input
                    type="checkbox"
                    checked={doc.liquidLockEnclosesRoom !== false}
                    onChange={(e) =>
                      onUpdateDocMeta({ liquidLockEnclosesRoom: e.target.checked })
                    }
                    className="rounded border-oni-border"
                  />
                  <span>将水门液体封口计为房间密闭边界</span>
                </label>
                <div className="pt-2 border-t border-oni-border/70 text-[11px] text-oni-text-subtle leading-relaxed space-y-1">
                  <div>
                    点击任意建筑、液气格或动植物可即时编辑；框选后支持批量换材质、镜像与方向键微调。
                  </div>
                  <div>
                    高效键位：<span className="font-mono">Shift+拖拽</span> 矩形铺砖/框选擦除 ·{' '}
                    <span className="font-mono">Tab</span> 切管线折向 ·{' '}
                    <span className="font-mono">M</span> 测距 ·{' '}
                    <span className="font-mono">?</span> 快捷键速查。
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* TAB 2: Live 6-Stage Workbench Sync & Balance */}
        {tab === 'calc' && (
          <div className="space-y-3">
            {/* Bidirectional Module Link */}
            <div className="space-y-2 pb-3 border-b border-oni-border">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-oni-text-strong flex items-center gap-1.5">
                  <ArrowRightLeft className="w-3.5 h-3.5 text-oni-oxygen" />
                  工作台双向联动
                </span>
                <span className="px-1.5 py-0.5 rounded bg-oni-bg border border-oni-border text-[10px] font-medium text-oni-text-muted">
                  {workbenchSync.inferredDomain === 'hybrid'
                    ? '混合养种'
                    : workbenchSync.inferredDomain === 'ranching'
                      ? '养殖模块'
                      : workbenchSync.inferredDomain === 'farming'
                        ? '种植模块'
                        : '工业模块'}
                </span>
              </div>

              {/* Recognized Entity Counter Bar */}
              <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums text-[11px]">
                <span className="px-1.5 py-0.5 rounded bg-oni-bg border border-oni-border text-oni-text-body">
                  {workbenchSync.catalogMachineCount} 机
                </span>
                <span className="px-1.5 py-0.5 rounded bg-oni-bg border border-oni-border text-oni-text-body">
                  {workbenchSync.critterCount} 兽
                </span>
                <span className="px-1.5 py-0.5 rounded bg-oni-bg border border-oni-border text-oni-text-body">
                  {workbenchSync.plantCount} 植
                </span>
                <span className="px-1.5 py-0.5 rounded bg-oni-bg border border-oni-border text-oni-text-body">
                  {workbenchSync.geyserCount} 泉
                </span>
              </div>

              <select
                value={doc.linkedModuleId || ''}
                onChange={(e) => onLinkModule(e.target.value || null)}
                className="w-full px-2 py-1.5 rounded border border-oni-border bg-oni-bg text-xs text-oni-text"
              >
                <option value="">独立蓝图（未绑定工作台模块）</option>
                {customModules.map((m) => (
                  <option key={m.id} value={m.id}>
                    绑定：{m.name} ({m.buildings.length}机/{m.critters.length}兽/{m.plants.length}植)
                  </option>
                ))}
              </select>
              {/* Live Blueprint vs Workbench Diff Preview */}
              {doc.linkedModuleId && workbenchDiff && (
                workbenchDiff.isSynced ? (
                  <div className="px-2 py-1.5 rounded-md border border-oni-bio/40 bg-oni-bio/10 text-[11px] text-oni-bio flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>画布与工作台实体已完全同步（保留已调配方/利用率）</span>
                  </div>
                ) : (
                  <div className="p-2 rounded-md border border-oni-power/45 bg-oni-power/10 space-y-1.5">
                    <div className="flex items-center justify-between gap-1 text-[11px]">
                      <span className="font-semibold text-oni-power flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>与工作台存在 {workbenchDiff.totalDiffItems} 项数量差异</span>
                      </span>
                      <span className="text-[10px] text-oni-text-subtle">写回保留配方</span>
                    </div>
                    <div className="max-h-28 overflow-y-auto space-y-1 pr-0.5">
                      {workbenchDiff.items.map((item) => {
                        const kindTag =
                          item.kind === 'plant'
                            ? '植'
                            : item.kind === 'critter'
                              ? '兽'
                              : item.kind === 'geyser'
                                ? '泉'
                                : '机';
                        const isAdd = item.delta > 0;
                        return (
                          <div
                            key={item.key}
                            className="flex items-center justify-between gap-1.5 text-[11px] bg-oni-surface/80 rounded px-1.5 py-0.5 border border-oni-border/60"
                          >
                            <span className="truncate flex items-center gap-1 text-oni-text-body">
                              <span className="px-1 rounded text-[9px] font-semibold bg-oni-bg border border-oni-border text-oni-text-subtle shrink-0">
                                {kindTag}
                              </span>
                              <span className="truncate">{item.name}</span>
                            </span>
                            <span className="font-mono tabular-nums text-[10px] shrink-0 flex items-center gap-1">
                              <span className="text-oni-text-subtle">
                                {item.workbenchCount}→{item.blueprintCount}
                              </span>
                              <span
                                className={`font-bold ${
                                  isAdd ? 'text-oni-bio' : 'text-oni-heat'
                                }`}
                              >
                                {isAdd ? `+${item.delta}` : item.delta}
                              </span>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )
              )}

              <div className="grid grid-cols-2 gap-1.5">
                {doc.linkedModuleId ? (
                  workbenchDiff && !workbenchDiff.isSynced ? (
                    <>
                      <button
                        type="button"
                        onClick={onSyncToLinkedModule}
                        disabled={workbenchSync.totalRecognizedCount === 0}
                        className="px-2.5 py-1.5 rounded border border-oni-oxygen/60 bg-oni-oxygen/10 text-oni-oxygen font-semibold hover:bg-oni-oxygen/20 transition-colors disabled:opacity-40"
                      >
                        仅写回工作台
                      </button>
                      <button
                        type="button"
                        onClick={() => (onSyncAndOpenLinkedModule ?? onSyncToLinkedModule)()}
                        disabled={workbenchSync.totalRecognizedCount === 0}
                        className="px-2.5 py-1.5 rounded bg-oni-oxygen text-oni-on-accent font-semibold hover:bg-oni-oxygen-hover transition-colors disabled:opacity-40"
                      >
                        同步并去工作台
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={onSyncToLinkedModule}
                        disabled={workbenchSync.totalRecognizedCount === 0}
                        className="px-2.5 py-1.5 rounded border border-oni-border bg-oni-bg text-oni-text-strong hover:border-oni-oxygen transition-colors disabled:opacity-40"
                      >
                        重新写回
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenWorkbenchModule(doc.linkedModuleId!)}
                        className="px-2.5 py-1.5 rounded bg-oni-oxygen text-oni-on-accent font-semibold hover:bg-oni-oxygen-hover transition-colors"
                      >
                        去工作台精调
                      </button>
                    </>
                  )
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={onSaveAsNewModule}
                      disabled={workbenchSync.totalRecognizedCount === 0}
                      className="px-2.5 py-1.5 rounded border border-oni-oxygen/60 bg-oni-oxygen/10 text-oni-oxygen font-semibold hover:bg-oni-oxygen/20 transition-colors disabled:opacity-40"
                    >
                      存为工作台模块
                    </button>
                    <button
                      type="button"
                      onClick={() => (onSaveAndOpenWorkbench ?? onSaveAsNewModule)()}
                      disabled={workbenchSync.totalRecognizedCount === 0}
                      className="px-2.5 py-1.5 rounded bg-oni-oxygen text-oni-on-accent font-semibold hover:bg-oni-oxygen-hover transition-colors disabled:opacity-40"
                    >
                      存为模块并精调
                    </button>
                  </>
                )}
              </div>
              {doc.linkedModuleId && workbenchDiff && !workbenchDiff.isSynced && (
                <button
                  type="button"
                  onClick={() => onOpenWorkbenchModule(doc.linkedModuleId!)}
                  className="w-full text-center text-[11px] text-oni-text-muted hover:text-oni-oxygen underline underline-offset-2 transition-colors"
                >
                  不覆写，直接跳转工作台查看
                </button>
              )}
            </div>

            {/* Smart Context Inferences */}
            {workbenchSync.inferences.length > 0 && (
              <div className="p-2 rounded-lg border border-oni-oxygen/35 bg-oni-oxygen/8 space-y-1">
                <div className="text-[11px] font-semibold text-oni-oxygen">智能识别与配方推断</div>
                <div className="flex flex-wrap gap-1">
                  {workbenchSync.inferences.map((inf) => (
                    <span
                      key={inf.id}
                      title={inf.detail}
                      className="px-1.5 py-0.5 rounded bg-oni-surface border border-oni-oxygen/30 text-[10px] text-oni-text-strong"
                    >
                      {inf.label}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* DLC-Skipped Warning */}
            {workbenchSync.skippedItems.length > 0 && (
              <div className="p-2 rounded-lg border border-oni-warm/45 bg-oni-warm/10 space-y-1 text-[11px]">
                <div className="font-semibold text-oni-warm flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>部分画布实体因未开启对应 DLC 被跳过</span>
                </div>
                <div className="text-oni-text-body space-y-0.5">
                  {workbenchSync.skippedItems.map((sk) => (
                    <div key={`${sk.kind}-${sk.id}-${sk.reason}`} className="flex justify-between gap-2">
                      <span className="truncate">
                        {sk.name} ×{sk.count}
                      </span>
                      <span className="text-oni-text-subtle shrink-0">
                        {sk.reason === 'dlc_disabled' && sk.requiredDlc
                          ? `需开启 ${sk.requiredDlc}`
                          : '未匹配词条'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Power & Heat Telemetry */}
            <div className="grid grid-cols-2 gap-2">
              <div className="p-2.5 rounded-lg border border-oni-border bg-oni-bg/60">
                <div className="text-[11px] text-oni-text-subtle">稳态净电力</div>
                <div
                  className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
                    workbenchSync.analysis.netPowerW >= 0 ? 'text-oni-power' : 'text-oni-heat'
                  }`}
                >
                  {workbenchSync.analysis.netPowerW >= 0 ? '+' : ''}
                  {Math.round(workbenchSync.analysis.netPowerW)} W
                </div>
                {workbenchSync.auxiliaryPowerW !== 0 && (
                  <div className="text-[10px] text-oni-text-subtle mt-0.5 font-mono tabular-nums">
                    另含辅助设施 {workbenchSync.auxiliaryPowerW > 0 ? '-' : '+'}
                    {Math.abs(Math.round(workbenchSync.auxiliaryPowerW))} W
                  </div>
                )}
              </div>
              <div className="p-2.5 rounded-lg border border-oni-border bg-oni-bg/60">
                <div className="text-[11px] text-oni-text-subtle">设备净产热</div>
                <div className="text-base font-bold font-mono tabular-nums text-oni-text-strong mt-0.5">
                  {workbenchSync.analysis.netHeatKdtu >= 0 ? '+' : ''}
                  {workbenchSync.analysis.netHeatKdtu.toFixed(1)}{' '}
                  <span className="text-[10px] font-normal text-oni-text-subtle">kDTU/s</span>
                </div>
              </div>
            </div>

            {/* Recognized Entities Breakdown */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-oni-text-subtle">
                已识别工作台实体清单（同步后写入模块）
              </div>
              {workbenchSync.totalRecognizedCount === 0 ? (
                <div className="p-3 rounded-lg border border-oni-border bg-oni-bg/40 text-center text-oni-text-subtle leading-relaxed">
                  画布中暂无可识别的生产设备、植物、小动物或火山/间歇泉。放置任意实体后即可实时核算。
                </div>
              ) : (
                <div className="divide-y divide-oni-border/60 border border-oni-border rounded-lg overflow-hidden bg-oni-bg/40">
                  {workbenchSync.syntheticModule.buildings.map((b) => (
                    <div
                      key={b.instanceId}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5"
                    >
                      <span className="truncate text-oni-text-body">
                        <span className="inline-block mr-1 px-1 rounded bg-oni-surface border border-oni-border text-[10px] text-oni-text-subtle">
                          机
                        </span>
                        {activeBuildingMap[b.buildingId]?.name || b.buildingId}
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-oni-text-strong shrink-0">
                        ×{b.count}
                      </span>
                    </div>
                  ))}
                  {workbenchSync.syntheticModule.critters.map((c) => {
                    const spec = CRITTER_MAP[c.critterId];
                    const diet = spec?.diets.find((d) => d.id === c.dietId);
                    return (
                      <div
                        key={c.uid}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-oni-text-body">
                            <span className="inline-block mr-1 px-1 rounded bg-oni-bio/15 border border-oni-bio/35 text-[10px] text-oni-bio">
                              兽
                            </span>
                            {spec?.name || c.critterId}
                          </div>
                          {diet && (
                            <div className="text-[10px] text-oni-text-subtle truncate pl-5">
                              食谱：{diet.label}
                            </div>
                          )}
                        </div>
                        <span className="font-mono tabular-nums font-semibold text-oni-bio shrink-0">
                          ×{c.count}
                        </span>
                      </div>
                    );
                  })}
                  {workbenchSync.syntheticModule.plants.map((p) => {
                    const tags: string[] = [];
                    if (p.wild) tags.push('野生');
                    if (p.flowerPot) tags.push('花盆');
                    if (p.farmerTouch) tags.push('微肥+100%');
                    if (p.critterBoost === 'grubgrub') tags.push('果虫+50%');
                    else if (p.critterBoost === 'mimika') tags.push('拟芽+25%');
                    else if (p.critterBoost === 'sweetle') tags.push('甜素+5%');
                    return (
                      <div
                        key={p.uid}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-oni-text-body">
                            <span className="inline-block mr-1 px-1 rounded bg-emerald-500/15 border border-emerald-500/35 text-[10px] text-emerald-600 dark:text-emerald-400">
                              植
                            </span>
                            {plantNameMap[p.plantId] || p.plantId}
                          </div>
                          {tags.length > 0 && (
                            <div className="text-[10px] text-oni-text-subtle truncate pl-5">
                              {tags.join(' · ')}
                            </div>
                          )}
                        </div>
                        <span className="font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                          ×{p.count}
                        </span>
                      </div>
                    );
                  })}
                  {workbenchSync.syntheticModule.geysers.map((g) => (
                    <div
                      key={g.instanceId}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5"
                    >
                      <span className="truncate text-oni-text-body">
                        <span className="inline-block mr-1 px-1 rounded bg-oni-heat/15 border border-oni-heat/35 text-[10px] text-oni-heat">
                          泉
                        </span>
                        {GEYSER_MAP[g.geyserId]?.name || g.customLabel || g.geyserId}
                        {(g.geotunerCount || 0) > 0 ? ` (调谐×${g.geotunerCount})` : ''}
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-oni-heat shrink-0">
                        ×{g.count}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Net Material Flows */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-oni-text-subtle">
                实时物质净收支（六阶段引擎）
              </div>
              {activeFlows.length === 0 ? (
                <div className="py-3 px-2 text-center text-oni-text-subtle rounded-lg border border-oni-border/60 bg-oni-bg/30">
                  {workbenchSync.totalRecognizedCount === 0
                    ? '画布中暂无可核算的生产设备或动植物'
                    : '已识别实体当前为纯电力/温控闭环，无外部净物质收支'}
                </div>
              ) : (
                <div className="divide-y divide-oni-border/60 border border-oni-border rounded-lg overflow-hidden">
                  {activeFlows.map((row) => (
                    <div
                      key={row.materialId}
                      className="flex items-center justify-between px-2.5 py-1.5 bg-oni-bg/40"
                    >
                      <span className="text-oni-text-body truncate pr-2">
                        {matMap[row.materialId]?.name || row.materialId}
                      </span>
                      <span
                        className={`font-mono tabular-nums font-semibold shrink-0 ${
                          row.net > 0.001
                            ? 'text-oni-bio'
                            : row.net < -0.001
                              ? 'text-oni-heat'
                              : 'text-oni-text-muted'
                        }`}
                      >
                        {formatRate(row.net, row.materialId, timeUnit, true)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Non-catalog Auxiliary / Support Facilities */}
            {workbenchSync.auxiliaryBuildings.length > 0 && (
              <div className="space-y-1">
                <div className="text-[11px] font-semibold text-oni-text-subtle">
                  已检测辅助设施（非配方设施，仅作提示）
                </div>
                <div className="p-2 rounded-lg border border-oni-border/70 bg-oni-bg/30 space-y-1 text-[11px] text-oni-text-muted">
                  {workbenchSync.auxiliaryBuildings.map((aux) => (
                    <div key={aux.defId} className="flex items-center justify-between gap-2">
                      <span className="truncate" title={aux.roleNote}>
                        {aux.name} ×{aux.count}
                      </span>
                      <span className="font-mono tabular-nums shrink-0 text-oni-text-subtle">
                        {aux.powerW !== 0
                          ? `${aux.powerW > 0 ? '-' : '+'}${Math.abs(aux.powerW)} W`
                          : '辅助'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: Room Space + 5-Tier Power Circuits + Connectivity Audit */}
        {tab === 'rooms_power' && (
          <div className="space-y-4">
            {/* Enclosed Rooms & Critter Capacity */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-oni-text-strong flex items-center gap-1.5">
                  <Home className="w-3.5 h-3.5 text-oni-bio" />
                  房间空间与养殖容量 (F11)
                </span>
                <span className="font-mono tabular-nums text-[11px] text-oni-text-subtle">
                  {roomAnalysis.rooms.length} 间密闭
                </span>
              </div>

              {roomAnalysis.rooms.length === 0 ? (
                <div className="p-3 rounded-lg border border-oni-border bg-oni-bg/40 text-oni-text-subtle leading-relaxed">
                  尚未检测到密闭围合房间。使用砖块、透气/网格砖、气动门或水门围合出封闭空间后，即可在此查看精确格数与动物养殖上限。
                </div>
              ) : (
                <div className="space-y-2">
                  {roomAnalysis.rooms.map((room, idx) => {
                    const isSel = selectedRoomAnchor === room.anchorKey;
                    const defaultCritter = room.maxLiquidPoolTiles >= 8 ? 'pacu' : 'hatch';
                    const assignedCritterId =
                      doc.roomCritterPrefs?.[room.anchorKey] || defaultCritter;
                    const critterSpec = CRITTER_MAP[assignedCritterId] || activeCritters[0];
                    const cap = critterSpec
                      ? computeCritterRoomCapacity(room, critterSpec)
                      : null;

                    return (
                      <div
                        key={room.id}
                        onClick={() => {
                          onSelectRoomAnchor(isSel ? null : room.anchorKey);
                          if (!isSel) {
                            onFocusCoordinate?.(
                              room.centerX,
                              room.centerY,
                              'room',
                              room.roomTypeName,
                            );
                          }
                        }}
                        className={`p-2.5 rounded-lg border cursor-pointer transition-colors space-y-2 ${
                          isSel
                            ? 'border-oni-oxygen bg-oni-oxygen/8'
                            : 'border-oni-border bg-oni-bg/50 hover:border-oni-border-strong'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-semibold text-oni-text-strong truncate">
                            #{idx + 1} {room.roomTypeName}
                          </div>
                          <span
                            className={`font-mono tabular-nums font-bold shrink-0 ${
                              room.isOversized ? 'text-oni-heat' : 'text-oni-oxygen'
                            }`}
                          >
                            {room.tileCount} 格
                            {room.maxRecommendedTiles ? ` / ${room.maxRecommendedTiles}` : ''}
                          </span>
                        </div>
                        <div className="text-[11px] text-oni-text-subtle font-mono tabular-nums">
                          包围盒 {room.width}×{room.height}
                          {room.maxLiquidPoolTiles > 0
                            ? ` · 连续液池 ${room.maxLiquidPoolTiles} 格`
                            : ''}
                        </div>

                        {/* Critter Ranching Capacity Estimator: auto-expanded for stables/aquatic pools/rooms with critters, collapsible for industrial rooms */}
                        {(() => {
                          const isRanchRoom =
                            room.roomType === 'stable' ||
                            room.maxLiquidPoolTiles >= 8 ||
                            Boolean(doc.roomCritterPrefs?.[room.anchorKey]) ||
                            (doc.critters || []).some(
                              (c) =>
                                c.x >= room.minX &&
                                c.x <= room.maxX &&
                                c.y >= room.minY &&
                                c.y <= room.maxY,
                            );
                          const showRanchCalc = isRanchRoom || Boolean(expandedRanchRooms[room.anchorKey]);
                          if (!showRanchCalc) {
                            return (
                              <div
                                className="pt-1 border-t border-oni-border/40 flex items-center justify-between"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <span className="text-[10px] text-oni-text-subtle">
                                  非畜舍房间（按需展开养殖试算）
                                </span>
                                <button
                                  type="button"
                                  data-testid={`bp-room-ranch-toggle-${idx}`}
                                  onClick={() =>
                                    setExpandedRanchRooms((prev) => ({
                                      ...prev,
                                      [room.anchorKey]: true,
                                    }))
                                  }
                                  className="text-[10px] text-oni-oxygen hover:underline shrink-0"
                                >
                                  养殖试算 ▸
                                </button>
                              </div>
                            );
                          }
                          return (
                            <div
                              className="pt-1.5 border-t border-oni-border/60 space-y-1.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] text-oni-text-muted shrink-0">
                                  养殖物种试算
                                </span>
                                <div className="flex items-center gap-1 flex-1 justify-end">
                                  <select
                                    value={assignedCritterId}
                                    onChange={(e) =>
                                      onSetRoomCritterPref(room.anchorKey, e.target.value)
                                    }
                                    className="flex-1 max-w-[145px] px-1.5 py-0.5 rounded border border-oni-border bg-oni-surface text-[11px] text-oni-text"
                                  >
                                    {activeCritters.map((c) => (
                                      <option key={c.id} value={c.id}>
                                        {c.name} ({c.tilesPerCritter}格{c.isAquatic ? '水' : ''})
                                      </option>
                                    ))}
                                  </select>
                                  {!isRanchRoom && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedRanchRooms((prev) => ({
                                          ...prev,
                                          [room.anchorKey]: false,
                                        }))
                                      }
                                      className="text-[10px] text-oni-text-subtle hover:text-oni-text-strong px-0.5"
                                      title="收起养殖试算"
                                    >
                                      收起
                                    </button>
                                  )}
                                </div>
                              </div>
                              {cap && (
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="text-oni-text-subtle">{cap.basisLabel}</span>
                                  <span className="font-mono tabular-nums font-bold text-oni-bio">
                                    满载 {cap.maxCritters} 只
                                  </span>
                                </div>
                              )}
                              {cap && cap.advisories.length > 0 && (
                                <div className="text-[11px] text-oni-warm leading-snug">
                                  {cap.advisories[0]}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Liquid Pool Summary */}
              {roomAnalysis.totalLiquidTiles > 0 && (
                <div className="p-2.5 rounded-lg border border-oni-border bg-oni-bg/40 space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-oni-text-strong">
                    <span>液体水门与液池统计</span>
                    <span className="font-mono tabular-nums text-oni-oxygen">
                      {roomAnalysis.totalLiquidTiles} 格 ·{' '}
                      {formatMass(roomAnalysis.totalLiquidMassKg)}
                    </span>
                  </div>
                  <div className="text-[11px] text-oni-text-subtle">
                    共检测到 {roomAnalysis.liquidPools.length} 处独立液池/水门区域
                  </div>
                </div>
              )}
            </div>

            {/* 5-Tier Power Circuit Diagnostics */}
            <div className="space-y-2 pt-3 border-t border-oni-border">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-oni-text-strong flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-oni-power" />
                  5 档电网回路诊断
                </span>
                <span className="font-mono tabular-nums text-[11px] text-oni-text-subtle">
                  {powerAnalysis.circuits.length} 条 · 点选高亮
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <div className="p-2 rounded-lg border border-oni-border bg-oni-bg/60">
                  <div className="text-[10px] text-oni-text-subtle">回路最大耗电</div>
                  <div
                    className={`font-mono tabular-nums text-sm font-bold ${
                      powerAnalysis.overloadedCircuitCount > 0 ? 'text-oni-heat' : 'text-oni-power'
                    }`}
                  >
                    {Math.round(powerAnalysis.totalPeakLoadW).toLocaleString('en-US')} W
                  </div>
                </div>
                <div className="p-2 rounded-lg border border-oni-border bg-oni-bg/60">
                  <div className="text-[10px] text-oni-text-subtle">回路最大发电</div>
                  <div className="font-mono tabular-nums text-sm font-bold text-emerald-500">
                    {Math.round(powerAnalysis.totalGenerationW).toLocaleString('en-US')} W
                  </div>
                </div>
              </div>

              {powerAnalysis.circuits.length === 0 ? (
                <div className="p-2.5 rounded-lg border border-oni-border bg-oni-bg/40 text-oni-text-subtle">
                  尚未铺设电线。支持 1kW / 2kW / 4kW 绝缘导线 / 20kW / 50kW 五档自动过载与混线诊断。
                </div>
              ) : (
                <div className="space-y-1.5">
                  {powerAnalysis.circuits.map((c) => {
                    const circuitZeroIdx = c.index - 1;
                    const isHighlighted = highlightedCircuitIndex === circuitZeroIdx;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          const next = isHighlighted ? null : circuitZeroIdx;
                          onSelectCircuit?.(next);
                          if (next !== null && c.cells.length > 0) {
                            const avgX =
                              c.cells.reduce((s, cell) => s + cell.x, 0) / c.cells.length;
                            const avgY =
                              c.cells.reduce((s, cell) => s + cell.y, 0) / c.cells.length;
                            onFocusCoordinate?.(avgX, avgY, 'power', `回路 #${c.index}`);
                          }
                        }}
                        className={`w-full text-left p-2.5 rounded-lg border transition-colors space-y-1 ${
                          isHighlighted
                            ? 'border-oni-oxygen bg-oni-oxygen/10'
                            : c.isOverloaded
                              ? 'border-oni-heat/70 bg-oni-heat/8 hover:border-oni-heat'
                              : c.hasMixedWireBottleneck
                                ? 'border-oni-power/60 bg-oni-power/8 hover:border-oni-power'
                                : 'border-oni-border bg-oni-bg/50 hover:border-oni-oxygen/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-oni-text-strong truncate">
                            回路 #{c.index} · {WIRE_TIER_SPECS[c.minTier].shortName}
                          </span>
                          <span
                            className={`font-mono tabular-nums font-bold shrink-0 ${
                              c.isOverloaded ? 'text-oni-heat' : 'text-oni-power'
                            }`}
                          >
                            {Math.round(c.peakLoadW)} / {c.minWireCapW.toLocaleString('en-US')} W
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-oni-text-subtle font-mono tabular-nums">
                          <span>
                            发电 {Math.round(c.generationW)} W · 导线 {c.wireCount} 格
                            {c.transformerCapW !== null ? ` · 变 ${c.transformerCapW}W` : ''}
                          </span>
                          {isHighlighted && (
                            <span className="text-oni-oxygen font-sans font-semibold">已高亮</span>
                          )}
                        </div>
                        {c.warningText && (
                          <div className="flex items-start gap-1.5 text-[11px] text-oni-heat leading-snug pt-0.5">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{c.warningText}</span>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Vanilla Spaced Out! Rocket Assembly Diagnostics */}
            {rocketAnalysis && rocketAnalysis.rockets.length > 0 && (
              <div className="space-y-2 pt-3 border-t border-oni-border">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-oni-text-strong flex items-center gap-1.5">
                    <Rocket className="w-3.5 h-3.5 text-oni-oxygen" />
                    火箭装配体检
                  </span>
                  <span
                    className={`font-mono tabular-nums text-[11px] ${
                      rocketAnalysis.issueCount > 0 ? 'text-oni-heat font-semibold' : 'text-oni-bio'
                    }`}
                  >
                    {rocketAnalysis.issueCount > 0
                      ? `${rocketAnalysis.issueCount} 项待核查`
                      : '发射就绪'}
                  </span>
                </div>

                <div className="space-y-2">
                  {rocketAnalysis.rockets.map((r, idx) => {
                    const pct = Math.min(100, Math.round((r.totalHeight / Math.max(1, r.maxHeight)) * 100));
                    const chips = [
                      { label: '发射台', ok: r.hasLaunchPad, req: true },
                      { label: '引擎', ok: r.engineCount === 1, req: true },
                      { label: '指挥舱', ok: r.hasCommand, req: true },
                      { label: '鼻锥', ok: r.hasNosecone, req: true },
                      ...(r.needsFuelTank ? [{ label: '燃料舱', ok: r.hasFuelTank, req: true }] : []),
                      ...(r.needsOxidizerTank ? [{ label: '氧化剂舱', ok: r.hasOxidizerTank, req: true }] : []),
                    ];
                    return (
                      <div
                        key={r.id}
                        className={`p-2 rounded-lg border space-y-1.5 ${
                          r.isValid
                            ? 'border-oni-border bg-oni-bg/40'
                            : 'border-oni-heat/45 bg-oni-heat/5'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onFocusCoordinate?.(
                              r.anchorX,
                              r.anchorY,
                              undefined,
                              r.engineName ? `${r.engineName}火箭` : `火箭 #${idx + 1}`,
                            )
                          }
                          className="w-full flex items-center justify-between gap-2 text-left"
                        >
                          <span className="font-semibold text-oni-text-strong truncate">
                            火箭 #{idx + 1} · {r.engineName || '未装引擎'}
                          </span>
                          <span
                            className={`font-mono tabular-nums text-[11px] shrink-0 ${
                              r.isHeightExceeded ? 'text-oni-heat font-semibold' : 'text-oni-text-muted'
                            }`}
                          >
                            {r.totalHeight}/{r.maxHeight} 格
                          </span>
                        </button>
                        <div className="h-1.5 w-full rounded-full bg-oni-bg overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              r.isHeightExceeded ? 'bg-oni-heat' : r.isValid ? 'bg-oni-bio' : 'bg-oni-oxygen'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {chips.map((c) => (
                            <span
                              key={c.label}
                              className={`px-1.5 py-0.5 rounded text-[10px] border ${
                                c.ok
                                  ? 'border-oni-bio/40 bg-oni-bio/10 text-oni-bio'
                                  : 'border-oni-heat/50 bg-oni-heat/10 text-oni-heat font-semibold'
                              }`}
                            >
                              {c.ok ? '✓' : '缺'} {c.label}
                            </span>
                          ))}
                        </div>
                        {r.issues.length > 0 && (
                          <div className="space-y-1 pt-0.5">
                            {r.issues.map((issue) => (
                              <button
                                key={issue.id}
                                type="button"
                                onClick={() =>
                                  onFocusCoordinate?.(issue.x, issue.y, undefined, issue.title)
                                }
                                className="w-full text-left text-[11px] leading-snug text-oni-text-muted hover:text-oni-text-strong flex items-start gap-1"
                              >
                                <AlertTriangle
                                  className={`w-3 h-3 shrink-0 mt-0.5 ${
                                    issue.severity === 'error' ? 'text-oni-heat' : 'text-oni-warm'
                                  }`}
                                />
                                <span>{issue.message}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Static 5-Layer Port & Network Connectivity Auditor */}
            {connectivityAudit && (
              <div className="space-y-2 pt-3 border-t border-oni-border">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-oni-text-strong flex items-center gap-1.5">
                    <Network className="w-3.5 h-3.5 text-oni-oxygen" />
                    管口与管网连通巡检
                  </span>
                  <span
                    className={`font-mono tabular-nums text-[11px] ${
                      connectivityAudit.totalCount > 0 ? 'text-oni-warm font-semibold' : 'text-oni-bio'
                    }`}
                  >
                    {connectivityAudit.totalCount > 0
                      ? `${connectivityAudit.totalCount} 项待核查`
                      : '全部连通'}
                  </span>
                </div>

                {connectivityAudit.totalCount === 0 ? (
                  <div className="p-2.5 rounded-lg border border-oni-border bg-oni-bg/40 flex items-center gap-2 text-oni-bio">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span className="text-oni-text-muted">
                      未发现悬空管口、重叠接口或无源/无出口管网。
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {auditActiveLayers.length > 1 && (
                      <div className="flex flex-wrap gap-1">
                        <button
                          type="button"
                          onClick={() => setAuditLayerFilter('all')}
                          className={`px-2 py-0.5 rounded border text-[11px] transition-colors ${
                            auditLayerFilter === 'all'
                              ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen font-semibold'
                              : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                          }`}
                        >
                          全部 ({connectivityAudit.totalCount})
                        </button>
                        {auditActiveLayers.map((layer) => (
                          <button
                            key={layer}
                            type="button"
                            onClick={() => setAuditLayerFilter(layer)}
                            className={`px-2 py-0.5 rounded border text-[11px] transition-colors ${
                              auditLayerFilter === layer
                                ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen font-semibold'
                                : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                            }`}
                          >
                            {LAYER_SHORT_LABEL[layer]} ({connectivityAudit.countsByLayer[layer]})
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
                      {filteredAuditIssues.map((issue) => (
                        <button
                          key={issue.id}
                          type="button"
                          onClick={() =>
                            onFocusCoordinate?.(issue.x, issue.y, issue.layer, issue.title)
                          }
                          className={`w-full text-left p-2 rounded-lg border transition-colors space-y-0.5 ${
                            issue.severity === 'error'
                              ? 'border-oni-heat/55 bg-oni-heat/6 hover:border-oni-heat'
                              : 'border-oni-border bg-oni-bg/50 hover:border-oni-oxygen/60'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`font-semibold truncate ${
                                issue.severity === 'error'
                                  ? 'text-oni-heat'
                                  : 'text-oni-text-strong'
                              }`}
                            >
                              {issue.title}
                            </span>
                            <span className="inline-flex items-center gap-0.5 font-mono tabular-nums text-[10px] text-oni-text-subtle shrink-0">
                              <Crosshair className="w-3 h-3 text-oni-oxygen" />
                              ({issue.x},{issue.y})
                            </span>
                          </div>
                          <div className="text-[11px] text-oni-text-muted leading-snug">
                            [{LAYER_SHORT_LABEL[issue.layer]}] {issue.message}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: Full Engineering BOM */}
        {tab === 'bom' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-oni-text-strong">
                全量建造材料清单（含液池）
              </span>
              <button
                type="button"
                onClick={() => void handleCopyBom()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-oni-border bg-oni-bg text-[11px] text-oni-text-muted hover:text-oni-oxygen"
              >
                {copiedBom ? <Check className="w-3 h-3 text-oni-bio" /> : <Copy className="w-3 h-3" />}
                <span>{copiedBom ? '已复制' : '复制 BOM'}</span>
              </button>
            </div>

            {workbenchSync.bomRows.length === 0 ? (
              <div className="py-6 text-center text-oni-text-subtle">暂无材料统计</div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="px-2.5 py-1.5 rounded-lg border border-oni-border bg-oni-bg/50">
                    <div className="text-[10px] text-oni-text-subtle">建造材料总计</div>
                    <div className="font-mono tabular-nums font-semibold text-oni-text-strong">
                      {formatMass(bomTotals.buildMassKg)}
                    </div>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg border border-oni-border bg-oni-bg/50">
                    <div className="text-[10px] text-oni-text-subtle">水门与液池液体</div>
                    <div className="font-mono tabular-nums font-semibold text-oni-oxygen">
                      {formatMass(bomTotals.liquidMassKg)}
                    </div>
                  </div>
                </div>
                {BOM_SECTION_META.map((sec) => {
                  const rows = groupedBom[sec.key];
                  if (rows.length === 0) return null;
                  const subTotal = rows.reduce((s, r) => s + r.massKg, 0);
                  return (
                    <div key={sec.key} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-oni-text-subtle">
                        <span>{sec.title}</span>
                        <span className="font-mono tabular-nums font-normal">
                          {formatMass(subTotal)}
                        </span>
                      </div>
                      <div className="divide-y divide-oni-border/60 border border-oni-border rounded-lg overflow-hidden">
                        {rows.map((r) => (
                          <div
                            key={`${r.category}-${r.materialId}`}
                            className="flex items-center justify-between px-2.5 py-1.5 bg-oni-bg/40"
                          >
                            <span className="text-oni-text-body truncate pr-2">{r.name}</span>
                            <span className="font-mono tabular-nums font-semibold text-oni-text-strong shrink-0">
                              {formatMass(r.massKg)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}

                {/* BlueprintsV2-style Global Material Switcher + Per-Building Overrides */}
                {onReplaceDoc && (() => {
                  const usageRows = collectBlueprintMaterialUsage(doc, defMap, matMap);
                  if (usageRows.length === 0) return null;
                  return (
                    <div className="pt-3 border-t border-oni-border space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-oni-text-strong">
                          全局一键换材（含建筑/背景墙/管线）
                        </span>
                      </div>
                      {globalSwapNotice && (
                        <div className="text-[11px] text-oni-oxygen leading-snug">{globalSwapNotice}</div>
                      )}
                      <div className="space-y-1.5">
                        {usageRows.map((u) => {
                          const compatibleMats = new Set<string>();
                          for (const cat of u.categories) {
                            for (const mid of getSelectableMaterialsForCategory(cat, enabledDlcs)) {
                              compatibleMats.add(mid);
                            }
                          }
                          const opts = Array.from(compatibleMats).filter((id) => id !== u.materialId);
                          const draftKey = `g:${u.materialId}`;
                          const chosenTarget = globalSwapDrafts[draftKey] || '';
                          const isExp = globalSwapExpanded === u.materialId;

                          const applySwap = (toMatId: string, onlyDefId?: string, asCopy = false) => {
                            if (!toMatId) return;
                            const res = replaceBlueprintMaterialGlobally(doc, defMap, {
                              fromMaterialId: u.materialId,
                              toMaterialId: toMatId,
                              onlyDefId,
                            });
                            if (res.totalReplaced === 0) {
                              setGlobalSwapNotice('未匹配到兼容的替换对象');
                              return;
                            }
                            const toName = matMap[toMatId]?.name || toMatId;
                            if (asCopy && onSaveMaterialVariant) {
                              onSaveMaterialVariant({
                                ...res.doc,
                                id: `bp-mat-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                                name: `${doc.name} (${toName}版)`,
                                updatedAt: Date.now(),
                              });
                              setGlobalSwapNotice(`已另存新副本「${doc.name} (${toName}版)」`);
                            } else {
                              onReplaceDoc(
                                res.doc,
                                `已替换 ${res.totalReplaced} 项（${u.name} → ${toName}）`,
                              );
                              setGlobalSwapNotice(
                                `已将 ${res.totalReplaced} 项（建筑 ${res.replacedBuildings} / 管线 ${res.replacedConduits} / 墙 ${res.replacedBackwalls}）替换为 ${toName}` +
                                  (res.skippedIncompatible > 0 ? `，跳过 ${res.skippedIncompatible} 项不兼容` : ''),
                              );
                            }
                            setGlobalSwapDrafts((prev) => ({ ...prev, [onlyDefId ? `d:${u.materialId}:${onlyDefId}` : draftKey]: '' }));
                          };

                          return (
                            <div
                              key={u.materialId}
                              className="rounded-lg border border-oni-border bg-oni-bg/40 p-2 space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <span className="font-semibold text-oni-text-strong">{u.name}</span>
                                  <span className="ml-1.5 font-mono text-[10px] text-oni-text-subtle">
                                    {formatMass(u.massKg)}
                                  </span>
                                </div>
                                {u.byDef.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setGlobalSwapExpanded(isExp ? null : u.materialId)}
                                    className="text-[10px] text-oni-oxygen hover:underline shrink-0"
                                  >
                                    {isExp ? '收起细分' : `按建筑细分 (${u.byDef.length})`}
                                  </button>
                                )}
                              </div>
                              <div className="flex items-center gap-1">
                                <select
                                  value={chosenTarget}
                                  onChange={(e) =>
                                    setGlobalSwapDrafts((prev) => ({ ...prev, [draftKey]: e.target.value }))
                                  }
                                  className="flex-1 min-w-0 px-1.5 py-1 rounded border border-oni-border bg-oni-surface text-[11px] text-oni-text"
                                >
                                  <option value="">替换为…</option>
                                  {opts.map((mid) => (
                                    <option key={mid} value={mid}>
                                      {matMap[mid]?.name || mid}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  disabled={!chosenTarget}
                                  onClick={() => applySwap(chosenTarget, undefined, false)}
                                  className="px-2 py-1 rounded bg-oni-oxygen text-oni-on-accent text-[10px] font-semibold disabled:opacity-40 shrink-0"
                                >
                                  替换
                                </button>
                                {onSaveMaterialVariant && (
                                  <button
                                    type="button"
                                    disabled={!chosenTarget}
                                    title="另存为新材质副本"
                                    onClick={() => applySwap(chosenTarget, undefined, true)}
                                    className="px-1.5 py-1 rounded border border-oni-border bg-oni-surface text-[10px] text-oni-text-muted hover:text-oni-oxygen disabled:opacity-40 shrink-0"
                                  >
                                    副本
                                  </button>
                                )}
                              </div>
                              {isExp && (
                                <div className="pt-1.5 border-t border-oni-border/60 space-y-1">
                                  {u.byDef.map((bd) => {
                                    const dk = `d:${u.materialId}:${bd.defId}`;
                                    const defOpts = getSelectableMaterialsForCategory(
                                      bd.category,
                                      enabledDlcs,
                                    ).filter((mid) => mid !== u.materialId);
                                    return (
                                      <div key={bd.defId} className="flex items-center gap-1 text-[10px]">
                                        <span className="truncate flex-1 text-oni-text-body">
                                          {bd.defName} ×{bd.count}
                                        </span>
                                        <select
                                          value={globalSwapDrafts[dk] || ''}
                                          onChange={(e) => applySwap(e.target.value, bd.defId, false)}
                                          className="w-24 px-1 py-0.5 rounded border border-oni-border bg-oni-surface text-[10px] text-oni-text"
                                        >
                                          <option value="">单类替换</option>
                                          {defOpts.map((mid) => (
                                            <option key={mid} value={mid}>
                                              {matMap[mid]?.name || mid}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* BlueprintsV2-style Clickable Building List */}
                {(() => {
                  const bList = collectBlueprintBuildingList(doc, defMap);
                  if (bList.length === 0) return null;
                  return (
                    <div className="pt-3 border-t border-oni-border space-y-1.5">
                      <button
                        type="button"
                        onClick={() => setShowBuildingList((v) => !v)}
                        className="w-full flex items-center justify-between text-[11px] font-bold text-oni-text-strong"
                      >
                        <span>建筑构成清单 ({doc.buildings.length} 个实例)</span>
                        <span className="text-[10px] font-normal text-oni-oxygen">
                          {showBuildingList ? '收起' : '展开'}
                        </span>
                      </button>
                      {showBuildingList && (
                        <div className="divide-y divide-oni-border/60 border border-oni-border rounded-lg overflow-hidden max-h-60 overflow-y-auto">
                          {bList.map((row) => (
                            <button
                              key={row.defId}
                              type="button"
                              onClick={() => onSelectUids?.(new Set(row.uids))}
                              title="点击一键全选画布中所有此类建筑"
                              className="w-full flex items-center justify-between px-2.5 py-1.5 bg-oni-bg/40 hover:bg-oni-surface-hover text-left transition-colors"
                            >
                              <span
                                className={`truncate pr-2 ${
                                  row.isModPlaceholder ? 'text-violet-300' : 'text-oni-text-body'
                                }`}
                              >
                                {row.name}
                              </span>
                              <span className="font-mono tabular-nums font-semibold text-oni-text-strong shrink-0">
                                ×{row.count}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
