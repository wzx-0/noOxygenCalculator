import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Copy,
  Crosshair,
  FlipHorizontal2,
  Home,
  Network,
  RotateCw,
  Trash2,
  Zap,
} from 'lucide-react';
import { getActiveMaterialMap, getBuildingRecipeGroupInfo } from '../../data/activeCatalog';
import {
  WIRE_TIER_SPECS,
  getBlueprintGasMaterials,
  getBlueprintLiquidMaterials,
} from '../../data/blueprintCatalog';
import { CRITTERS, CRITTER_MAP } from '../../data/critters';
import { WIKI_PLANTS } from '../../data/plants';
import type {
  BlueprintBomRow,
  BlueprintBuildingDef,
  BlueprintBuildingInstance,
  BlueprintConnectivityAudit,
  BlueprintCritterInstance,
  BlueprintDocument,
  BlueprintGasCell,
  BlueprintLiquidCell,
  BlueprintNoteColor,
  BlueprintNoteInstance,
  BlueprintOverlay,
  BlueprintPlantInstance,
  BlueprintSelectedCellEntity,
  ConduitLayerType,
  LiquidFillLevel,
} from '../../types/blueprint';
import { BLUEPRINT_NOTE_COLOR_STYLES } from '../../utils/blueprint/canvasRenderer';
import type { DlcId, TimeUnit, UserCustomModule } from '../../types/oni';
import type { BlueprintPowerAnalysis } from '../../utils/blueprint/powerAnalyzer';
import {
  type BlueprintRoomAnalysis,
  computeCritterRoomCapacity,
} from '../../utils/blueprint/roomAnalyzer';
import type { BlueprintWorkbenchSyncResult } from '../../utils/blueprint/workbenchSync';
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
  onRotateSelected: () => void;
  onFlipSelected: () => void;
  onMirrorSelectionInPlace?: () => void;
  onCopySelectionAsRegion?: () => void;
  onDeleteSelected: () => void;
  onUpdateLiquidCell: (key: string, patch: Partial<BlueprintLiquidCell>) => void;
  onDeleteLiquidCell: (key: string) => void;
  onUpdateGasCell?: (key: string, patch: Partial<BlueprintGasCell>) => void;
  onDeleteGasCell?: (key: string) => void;
  onUpdatePlant?: (uid: string, patch: Partial<BlueprintPlantInstance>) => void;
  onDeletePlant?: (uid: string) => void;
  onUpdateCritter?: (uid: string, patch: Partial<BlueprintCritterInstance>) => void;
  onDeleteCritter?: (uid: string) => void;
  onUpdateNote?: (uid: string, patch: Partial<BlueprintNoteInstance>) => void;
  onDeleteNote?: (uid: string) => void;
  onUpdateDocMeta: (patch: Partial<BlueprintDocument>) => void;
  onResizeCanvas?: (width: number, height: number) => void;
  onSetRoomCritterPref: (anchorKey: string, critterId: string) => void;
  roomAnalysis: BlueprintRoomAnalysis;
  powerAnalysis: BlueprintPowerAnalysis;
  connectivityAudit?: BlueprintConnectivityAudit;
  highlightedCircuitIndex?: number | null;
  onSelectCircuit?: (circuitIndex: number | null) => void;
  onFocusCoordinate?: (x: number, y: number, overlay?: BlueprintOverlay, label?: string) => void;
  workbenchSync: BlueprintWorkbenchSyncResult;
  customModules: UserCustomModule[];
  onLinkModule: (moduleId: string | null) => void;
  onSyncToLinkedModule: () => void;
  onSaveAsNewModule: () => void;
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

const COMMON_BUILD_MATERIALS = [
  'igneous_rock',
  'granite',
  'sandstone',
  'ceramic',
  'obsidian',
  'copper_ore',
  'gold_amalgam',
  'iron_ore',
  'refined_metal',
  'steel',
  'aluminum',
  'lead',
  'plastic',
  'glass',
  'diamond',
  'thermium',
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
  onRotateSelected,
  onFlipSelected,
  onMirrorSelectionInPlace,
  onCopySelectionAsRegion,
  onDeleteSelected,
  onUpdateLiquidCell,
  onDeleteLiquidCell,
  onUpdateGasCell,
  onDeleteGasCell,
  onUpdatePlant,
  onDeletePlant,
  onUpdateCritter,
  onDeleteCritter,
  onUpdateNote,
  onDeleteNote,
  onUpdateDocMeta,
  onResizeCanvas,
  onSetRoomCritterPref,
  roomAnalysis,
  powerAnalysis,
  connectivityAudit,
  highlightedCircuitIndex = null,
  onSelectCircuit,
  onFocusCoordinate,
  workbenchSync,
  customModules,
  onLinkModule,
  onSyncToLinkedModule,
  onSaveAsNewModule,
  onOpenWorkbenchModule,
  onCopyText,
  activeTab,
  onChangeTab,
}) => {
  const [internalTab, setInternalTab] = useState<InspectorTab>('rooms_power');
  const [copiedBom, setCopiedBom] = useState(false);
  const [auditLayerFilter, setAuditLayerFilter] = useState<'all' | ConduitLayerType>('all');
  const [batchMatChoice, setBatchMatChoice] = useState('');

  const tab = activeTab ?? internalTab;
  const setTab = onChangeTab ?? setInternalTab;

  const matMap = useMemo(() => getActiveMaterialMap(enabledDlcs), [enabledDlcs]);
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

  const handleCopyBom = async () => {
    const lines = [
      `# ${doc.name} — 材料清单 (BOM)`,
      ...workbenchSync.bomRows.map((r) => `- ${r.name}: ${formatMass(r.massKg)}`),
    ].join('\n');
    const ok = onCopyText
      ? await onCopyText(lines)
      : await navigator.clipboard
          ?.writeText(lines)
          .then(() => true)
          .catch(() => false);
    if (ok) {
      setCopiedBom(true);
      window.setTimeout(() => setCopiedBom(false), 1800);
    }
  };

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
    (connectivityAudit ? connectivityAudit.totalCount > 0 : false);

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
                      批量替换建造材质（同步更新 BOM）
                    </label>
                    <select
                      value={batchMatChoice}
                      onChange={(e) => {
                        const matId = e.target.value;
                        if (!matId) return;
                        onBatchUpdateBuildings(
                          new Set(multiSelection.map((b) => b.uid)),
                          { materialId: matId },
                        );
                        setBatchMatChoice('');
                      }}
                      className="w-full px-2 py-1.5 rounded border border-oni-border bg-oni-bg text-xs text-oni-text"
                    >
                      <option value="">选择材质立即应用到全部 {multiSelection.length} 项…</option>
                      {COMMON_BUILD_MATERIALS.map((mid) => (
                        <option key={mid} value={mid}>
                          {matMap[mid]?.name || mid}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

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

                {/* Multi-Recipe Switcher for Catalog Buildings */}
                {selectedRecipeGroup && (
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-oni-text-subtle">
                      工作台联动配方（切换后实时更新产耗）
                    </label>
                    <select
                      value={
                        selectedBuilding.catalogBuildingId || selectedDef.catalogBuildingId || ''
                      }
                      onChange={(e) =>
                        onUpdateBuilding(selectedBuilding.uid, {
                          catalogBuildingId: e.target.value,
                        })
                      }
                      className="w-full px-2 py-1.5 rounded border border-oni-border bg-oni-bg text-xs text-oni-text"
                    >
                      {selectedRecipeGroup.options.map((opt) => (
                        <option key={opt.buildingId} value={opt.buildingId}>
                          {opt.recipeLabel}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Construction Material */}
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-oni-text-subtle">
                    建造材质（计入工程 BOM）
                  </label>
                  <select
                    value={
                      selectedBuilding.materialId || selectedDef.defaultMaterialId || 'copper_ore'
                    }
                    onChange={(e) =>
                      onUpdateBuilding(selectedBuilding.uid, { materialId: e.target.value })
                    }
                    className="w-full px-2 py-1.5 rounded border border-oni-border bg-oni-bg text-xs text-oni-text"
                  >
                    {COMMON_BUILD_MATERIALS.map((mid) => (
                      <option key={mid} value={mid}>
                        {matMap[mid]?.name || mid}
                      </option>
                    ))}
                  </select>
                </div>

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
                  <button
                    type="button"
                    onClick={() => onDeleteLiquidCell(effectiveLiquidKey)}
                    title="删除液体格"
                    className="p-1.5 rounded border border-oni-border hover:border-oni-heat text-oni-text-muted hover:text-oni-heat"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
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
            ) : selectedPlant ? (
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

                <div className="space-y-2">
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
              <div className="flex items-center justify-between">
                <span className="font-semibold text-oni-text-strong flex items-center gap-1.5">
                  <ArrowRightLeft className="w-3.5 h-3.5 text-oni-oxygen" />
                  工作台双向联动
                </span>
                <span className="font-mono tabular-nums text-[11px] text-oni-text-subtle">
                  {workbenchSync.catalogMachineCount} 台生产设备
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
                    绑定：{m.name} ({m.buildings.length} 项建筑)
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-1.5">
                {doc.linkedModuleId ? (
                  <button
                    type="button"
                    onClick={onSyncToLinkedModule}
                    className="px-2.5 py-1.5 rounded bg-oni-oxygen text-oni-on-accent font-semibold hover:bg-oni-oxygen-hover transition-colors"
                  >
                    同步写回工作台
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onSaveAsNewModule}
                    className="px-2.5 py-1.5 rounded bg-oni-oxygen text-oni-on-accent font-semibold hover:bg-oni-oxygen-hover transition-colors"
                  >
                    存为工作台模块
                  </button>
                )}
                {doc.linkedModuleId ? (
                  <button
                    type="button"
                    onClick={() => onOpenWorkbenchModule(doc.linkedModuleId!)}
                    className="px-2.5 py-1.5 rounded border border-oni-border bg-oni-bg text-oni-text-strong hover:border-oni-oxygen transition-colors"
                  >
                    去工作台精调
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onSaveAsNewModule}
                    disabled={workbenchSync.catalogMachineCount === 0}
                    className="px-2.5 py-1.5 rounded border border-oni-border bg-oni-bg text-oni-text-muted disabled:opacity-40"
                  >
                    自动建表核算
                  </button>
                )}
              </div>
            </div>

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

            {/* Net Material Flows */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-oni-text-subtle">
                实时物质净收支（六阶段引擎）
              </div>
              {activeFlows.length === 0 ? (
                <div className="py-4 text-center text-oni-text-subtle">
                  画布中暂无具备配方的生产设备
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

                        {/* Critter Ranching Capacity Estimator */}
                        <div
                          className="pt-1.5 border-t border-oni-border/60 space-y-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-oni-text-muted shrink-0">
                              养殖物种试算
                            </span>
                            <select
                              value={assignedCritterId}
                              onChange={(e) =>
                                onSetRoomCritterPref(room.anchorKey, e.target.value)
                              }
                              className="flex-1 max-w-[155px] px-1.5 py-0.5 rounded border border-oni-border bg-oni-surface text-[11px] text-oni-text"
                            >
                              {activeCritters.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name} ({c.tilesPerCritter}格{c.isAquatic ? '水' : ''})
                                </option>
                              ))}
                            </select>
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

              {powerAnalysis.circuits.length === 0 ? (
                <div className="p-2.5 rounded-lg border border-oni-border bg-oni-bg/40 text-oni-text-subtle">
                  尚未铺设电线。支持 1kW / 2kW / 4kW 绝缘导线 / 20kW / 50kW 五档自动过载与混线诊断。
                </div>
              ) : (
                <div className="space-y-1.5">
                  {powerAnalysis.circuits.map((c) => {
                    const isHighlighted = highlightedCircuitIndex === c.index;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          const next = isHighlighted ? null : c.index;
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
              (
                [
                  { key: 'building', title: '生产与功能设备' },
                  { key: 'structure', title: '墙砖、门与背景墙' },
                  { key: 'conduit', title: '5 层管线、线缆与桥梁' },
                  { key: 'liquid', title: '水门与液池液体' },
                ] as const
              ).map((sec) => {
                const rows = groupedBom[sec.key];
                if (rows.length === 0) return null;
                return (
                  <div key={sec.key} className="space-y-1">
                    <div className="text-[11px] font-semibold text-oni-text-subtle">
                      {sec.title}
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
              })
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
