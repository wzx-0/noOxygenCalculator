import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  Copy,
  FlipHorizontal2,
  Home,
  RotateCw,
  Trash2,
  Zap,
} from 'lucide-react';
import { getActiveMaterialMap, getBuildingRecipeGroupInfo } from '../../data/activeCatalog';
import { WIRE_TIER_SPECS, getBlueprintLiquidMaterials } from '../../data/blueprintCatalog';
import { CRITTERS, CRITTER_MAP } from '../../data/critters';
import type {
  BlueprintBomRow,
  BlueprintBuildingDef,
  BlueprintBuildingInstance,
  BlueprintDocument,
  BlueprintLiquidCell,
  LiquidFillLevel,
} from '../../types/blueprint';
import type { DlcId, TimeUnit, UserCustomModule } from '../../types/oni';
import type { BlueprintPowerAnalysis } from '../../utils/blueprint/powerAnalyzer';
import {
  type BlueprintRoomAnalysis,
  computeCritterRoomCapacity,
} from '../../utils/blueprint/roomAnalyzer';
import type { BlueprintWorkbenchSyncResult } from '../../utils/blueprint/workbenchSync';
import { formatRate } from '../../utils/calculations';

type InspectorTab = 'props' | 'calc' | 'rooms_power' | 'bom';

interface BlueprintInspectorProps {
  doc: BlueprintDocument;
  defMap: Record<string, BlueprintBuildingDef>;
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
  selectedBuilding: BlueprintBuildingInstance | null;
  selectedLiquidKey: string | null;
  selectedRoomAnchor: string | null;
  onSelectRoomAnchor: (anchor: string | null) => void;
  onUpdateBuilding: (uid: string, patch: Partial<BlueprintBuildingInstance>) => void;
  onRotateSelected: () => void;
  onFlipSelected: () => void;
  onDeleteSelected: () => void;
  onUpdateLiquidCell: (key: string, patch: Partial<BlueprintLiquidCell>) => void;
  onDeleteLiquidCell: (key: string) => void;
  onUpdateDocMeta: (patch: Partial<BlueprintDocument>) => void;
  onSetRoomCritterPref: (anchorKey: string, critterId: string) => void;
  roomAnalysis: BlueprintRoomAnalysis;
  powerAnalysis: BlueprintPowerAnalysis;
  workbenchSync: BlueprintWorkbenchSyncResult;
  customModules: UserCustomModule[];
  onLinkModule: (moduleId: string | null) => void;
  onSyncToLinkedModule: () => void;
  onSaveAsNewModule: () => void;
  onOpenWorkbenchModule: (moduleId: string) => void;
  onCopyText?: (text: string) => Promise<boolean>;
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
  selectedLiquidKey,
  selectedRoomAnchor,
  onSelectRoomAnchor,
  onUpdateBuilding,
  onRotateSelected,
  onFlipSelected,
  onDeleteSelected,
  onUpdateLiquidCell,
  onDeleteLiquidCell,
  onUpdateDocMeta,
  onSetRoomCritterPref,
  roomAnalysis,
  powerAnalysis,
  workbenchSync,
  customModules,
  onLinkModule,
  onSyncToLinkedModule,
  onSaveAsNewModule,
  onOpenWorkbenchModule,
  onCopyText,
}) => {
  const [tab, setTab] = useState<InspectorTab>('rooms_power');
  const [copiedBom, setCopiedBom] = useState(false);

  const matMap = useMemo(() => getActiveMaterialMap(enabledDlcs), [enabledDlcs]);
  const liquidMaterials = useMemo(() => getBlueprintLiquidMaterials(enabledDlcs), [enabledDlcs]);
  const enabledDlcSet = useMemo(() => new Set(enabledDlcs), [enabledDlcs]);
  const activeCritters = useMemo(
    () => CRITTERS.filter((c) => enabledDlcSet.has(c.dlc)),
    [enabledDlcSet],
  );

  const selectedDef = selectedBuilding ? defMap[selectedBuilding.defId] : null;
  const selectedRecipeGroup = useMemo(() => {
    if (!selectedBuilding || !selectedDef) return null;
    const bid = selectedBuilding.catalogBuildingId || selectedDef.catalogBuildingId;
    if (!bid) return null;
    return getBuildingRecipeGroupInfo(bid, enabledDlcs);
  }, [selectedBuilding, selectedDef, enabledDlcs]);

  const selectedLiquid = selectedLiquidKey ? doc.liquids[selectedLiquidKey] : null;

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

  return (
    <aside className="w-[310px] shrink-0 h-full min-h-0 flex flex-col border-l border-oni-border bg-oni-surface overflow-hidden">
      {/* Segmented Inspector Tabs */}
      <div className="grid grid-cols-4 gap-1 p-1.5 border-b border-oni-border bg-oni-bg/60 shrink-0">
        {(
          [
            { id: 'props', label: '属性' },
            { id: 'calc', label: '核算' },
            { id: 'rooms_power', label: '房间/电' },
            { id: 'bom', label: 'BOM' },
          ] as Array<{ id: InspectorTab; label: string }>
        ).map((t) => {
          const active = tab === t.id;
          const hasAlert =
            t.id === 'rooms_power' &&
            (powerAnalysis.overloadedCircuitCount > 0 ||
              roomAnalysis.rooms.some((r) => r.isOversized));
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
              {hasAlert ? ' !' : ''}
            </button>
          );
        })}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-4 text-xs">
        {/* TAB 1: Selected Object / Blueprint Properties */}
        {tab === 'props' && (
          <>
            {selectedBuilding && selectedDef ? (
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
            ) : selectedLiquid && selectedLiquidKey ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-oni-border">
                  <div>
                    <div className="text-sm font-bold text-oni-text-strong">
                      液体格 · {matMap[selectedLiquid.materialId]?.name || selectedLiquid.materialId}
                    </div>
                    <div className="text-[11px] font-mono text-oni-text-subtle">
                      坐标 ({selectedLiquidKey})
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteLiquidCell(selectedLiquidKey)}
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
                      onUpdateLiquidCell(selectedLiquidKey, { materialId: e.target.value })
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
                  <input
                    type="number"
                    min={0.001}
                    max={10000}
                    step="any"
                    value={selectedLiquid.massKg}
                    onChange={(e) => {
                      const v = Math.max(0.001, Number(e.target.value) || 100);
                      const lv: LiquidFillLevel = v < 5 ? 'drop' : v < 500 ? 'half' : 'full';
                      onUpdateLiquidCell(selectedLiquidKey, { massKg: v, fillLevel: lv });
                    }}
                    className="w-full px-2 py-1.5 font-mono tabular-nums rounded border border-oni-border bg-oni-bg text-xs text-oni-text"
                  />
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
                    <label className="block text-[11px] text-oni-text-subtle">网格宽度 (格)</label>
                    <input
                      type="number"
                      min={12}
                      max={100}
                      value={doc.width}
                      onChange={(e) =>
                        onUpdateDocMeta({
                          width: Math.max(12, Math.min(100, Number(e.target.value) || 36)),
                        })
                      }
                      className="w-full px-2 py-1.5 font-mono tabular-nums rounded border border-oni-border bg-oni-bg text-xs text-oni-text"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] text-oni-text-subtle">网格高度 (格)</label>
                    <input
                      type="number"
                      min={10}
                      max={72}
                      value={doc.height}
                      onChange={(e) =>
                        onUpdateDocMeta({
                          height: Math.max(10, Math.min(72, Number(e.target.value) || 24)),
                        })
                      }
                      className="w-full px-2 py-1.5 font-mono tabular-nums rounded border border-oni-border bg-oni-bg text-xs text-oni-text"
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
                <div className="pt-2 border-t border-oni-border/70 text-[11px] text-oni-text-subtle leading-relaxed">
                  提示：点击画布中任意建筑或液体格可编辑属性；按 <span className="font-mono">R</span> 旋转、<span className="font-mono">F</span> 翻转、<span className="font-mono">Space+拖拽</span> 平移。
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

        {/* TAB 3: Room Space & Ranching Capacity + 5-Tier Power Circuits */}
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
                    const defaultCritter =
                      room.maxLiquidPoolTiles >= 8 ? 'pacu' : 'hatch';
                    const assignedCritterId =
                      doc.roomCritterPrefs?.[room.anchorKey] || defaultCritter;
                    const critterSpec = CRITTER_MAP[assignedCritterId] || activeCritters[0];
                    const cap = critterSpec
                      ? computeCritterRoomCapacity(room, critterSpec)
                      : null;

                    return (
                      <div
                        key={room.id}
                        onClick={() => onSelectRoomAnchor(isSel ? null : room.anchorKey)}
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
                  {powerAnalysis.circuits.length} 条独立回路
                </span>
              </div>

              {powerAnalysis.circuits.length === 0 ? (
                <div className="p-2.5 rounded-lg border border-oni-border bg-oni-bg/40 text-oni-text-subtle">
                  尚未铺设电线。支持 1kW / 2kW / 4kW 绝缘导线 / 20kW / 50kW 五档自动过载与混线诊断。
                </div>
              ) : (
                <div className="space-y-1.5">
                  {powerAnalysis.circuits.map((c) => (
                    <div
                      key={c.id}
                      className={`p-2.5 rounded-lg border space-y-1 ${
                        c.isOverloaded
                          ? 'border-oni-heat/70 bg-oni-heat/8'
                          : c.hasMixedWireBottleneck
                            ? 'border-oni-power/60 bg-oni-power/8'
                            : 'border-oni-border bg-oni-bg/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-oni-text-strong">
                          回路 #{c.index} · {WIRE_TIER_SPECS[c.minTier].shortName}
                        </span>
                        <span
                          className={`font-mono tabular-nums font-bold ${
                            c.isOverloaded ? 'text-oni-heat' : 'text-oni-power'
                          }`}
                        >
                          {Math.round(c.peakLoadW)} / {c.minWireCapW.toLocaleString('en-US')} W
                        </span>
                      </div>
                      <div className="text-[11px] text-oni-text-subtle font-mono tabular-nums">
                        发电 {Math.round(c.generationW)} W · 导线 {c.wireCount} 格
                        {c.transformerCapW !== null ? ` · 变压器输出 ${c.transformerCapW} W` : ''}
                      </div>
                      {c.warningText && (
                        <div className="flex items-start gap-1.5 text-[11px] text-oni-heat leading-snug pt-0.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{c.warningText}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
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
