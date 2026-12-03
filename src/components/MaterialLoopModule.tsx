import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Cpu,
  Flame,
  Plus,
  Trash2,
  Users,
  Wrench,
  Zap,
  CheckCircle2,
} from 'lucide-react';
import {
  ALL_MATERIAL_MAP as MATERIAL_MAP,
  getActiveBuildingMap,
  getActiveBuildings,
} from '../data/activeCatalog';
import { SUPPORT_TOOLS } from '../data/dlcs';
import {
  BuildingEntry,
  DlcId,
  DuplicantConfig,
  MaterialState,
  TimeUnit,
} from '../types/oni';
import {
  ColonyBalanceResult,
  formatRate,
  getSupportMultiplier,
} from '../utils/calculations';
import { getBuildingDisplay } from '../utils/entityDisplay';
import { EntityLabel } from './EntityLabel';

interface MaterialLoopModuleProps {
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
  duplicants: DuplicantConfig;
  onChangeDuplicants: (next: DuplicantConfig) => void;
  buildings: BuildingEntry[];
  onChangeBuildings: (next: BuildingEntry[]) => void;
  stockpiles: Record<string, number>;
  onChangeStockpile: (materialId: string, amount: number) => void;
  includeRanchesInLoop: boolean;
  onToggleIncludeRanches: (val: boolean) => void;
  ranchCount: number;
  includeGeysersInLoop: boolean;
  onToggleIncludeGeysers: (val: boolean) => void;
  geyserCount: number;
  balance: ColonyBalanceResult;
}

const CATEGORY_LABELS: Record<string, string> = {
  oxygen: '制氧与气体',
  power: '能源发电',
  refining: '精炼与化工',
  thermal_phase: '热力相变与裂解',
  food: '食物烹饪',
  ranching_farm: '养殖辅助',
  science_rad: '科研与核能',
  bionic: '仿生设施',
  aquatic_prehistoric: '水生与史前',
  logistics: '传输运载与泵阀',
  utility: '温控与通用辅助',
};

export const MaterialLoopModule: React.FC<MaterialLoopModuleProps> = ({
  enabledDlcs,
  timeUnit,
  duplicants,
  onChangeDuplicants,
  buildings,
  onChangeBuildings,
  stockpiles,
  onChangeStockpile,
  includeRanchesInLoop,
  onToggleIncludeRanches,
  ranchCount,
  includeGeysersInLoop,
  onToggleIncludeGeysers,
  geyserCount,
  balance,
}) => {
  const [selectedBuildingToAdd, setSelectedBuildingToAdd] = useState<string>('electrolyzer');
  const [filterMode, setFilterMode] = useState<'all' | 'deficit' | MaterialState>('all');
  const [expandedRow, setExpandedRow] = useState<string | null>(null);

  const availableBuildings = useMemo(
    () => getActiveBuildings(enabledDlcs),
    [enabledDlcs],
  );
  const activeBuildingMap = useMemo(
    () => getActiveBuildingMap(enabledDlcs),
    [enabledDlcs],
  );

  // Ensure selectedBuildingToAdd stays valid when DLC changes
  const effectiveSelectedId = availableBuildings.some((b) => b.id === selectedBuildingToAdd)
    ? selectedBuildingToAdd
    : availableBuildings[0]?.id || 'electrolyzer';

  const handleAddBuilding = () => {
    const recipe = activeBuildingMap[effectiveSelectedId];
    if (!recipe) return;
    const newEntry: BuildingEntry = {
      instanceId: `b-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      buildingId: recipe.id,
      count: 1,
      uptimePercent: Math.round(recipe.defaultUptime * 100),
      supportEnabled: false,
      supportStacks: 1,
    };
    onChangeBuildings([newEntry, ...buildings]);
  };

  const updateBuilding = (instanceId: string, patch: Partial<BuildingEntry>) => {
    onChangeBuildings(
      buildings.map((b) => (b.instanceId === instanceId ? { ...b, ...patch } : b)),
    );
  };

  const removeBuilding = (instanceId: string) => {
    onChangeBuildings(buildings.filter((b) => b.instanceId !== instanceId));
  };

  const visibleRows = useMemo(() => {
    return balance.rows.filter((row) => {
      if (filterMode === 'all') return true;
      if (filterMode === 'deficit') return row.netPerCycle < -0.001;
      const mat = MATERIAL_MAP[row.materialId];
      return mat?.state === filterMode;
    });
  }, [balance.rows, filterMode]);

  const maxAbsFlow = useMemo(() => {
    let max = 1;
    for (const r of visibleRows) {
      const m = Math.max(r.producedPerCycle, r.consumedPerCycle);
      if (m > max) max = m;
    }
    return max;
  }, [visibleRows]);

  const bionicEnabled = enabledDlcs.includes('bionic');

  return (
    <div className="space-y-6">
      {/* Page Header & KPI Strip */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-oni-text-strong tracking-tight">
            物质循环与收支计算器
          </h1>
          <p className="text-xs text-oni-text-muted mt-1">
            配置普通/仿生复制人规模、全版本生产建筑及 U60 辅助建筑效率加成，实时监控赤字与库存耗尽周期。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 shrink-0">
          <label className="inline-flex items-center gap-2 text-xs text-oni-text-body cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={includeGeysersInLoop}
              onChange={(e) => onToggleIncludeGeysers(e.target.checked)}
              className="accent-[#A78BFA] w-3.5 h-3.5 rounded"
            />
            <span>计入间歇泉/火山 ({geyserCount} 座)</span>
          </label>
          <label className="inline-flex items-center gap-2 text-xs text-oni-text-body cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={includeRanchesInLoop}
              onChange={(e) => onToggleIncludeRanches(e.target.checked)}
              className="accent-[#00E676] w-3.5 h-3.5 rounded"
            />
            <span>计入养殖模块 ({ranchCount} 组)</span>
          </label>
        </div>
      </div>

      {/* 4-Column Engineering KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="rounded-md border border-oni-border bg-oni-surface p-4">
          <div className="flex items-center justify-between text-xs text-oni-text-muted">
            <span>净电力平衡</span>
            <Zap className="w-3.5 h-3.5 text-oni-power" />
          </div>
          <div
            className={`mt-2 text-2xl font-mono font-bold tabular-nums ${
              balance.netPowerW >= 0 ? 'text-oni-power' : 'text-oni-heat'
            }`}
          >
            {balance.netPowerW >= 0 ? '+' : ''}
            {Math.round(balance.netPowerW).toLocaleString('en-US')}
            <span className="text-xs font-normal text-oni-text-muted ml-1.5">W</span>
          </div>
          <div className="mt-1 text-[11px] font-mono tabular-nums text-oni-text-subtle">
            发电 {Math.round(balance.powerProducedW)} W · 耗电 {Math.round(balance.powerConsumedW)} W
          </div>
        </div>

        <div className="rounded-md border border-oni-border bg-oni-surface p-4">
          <div className="flex items-center justify-between text-xs text-oni-text-muted">
            <span>总产热通量</span>
            <Flame className="w-3.5 h-3.5 text-oni-heat" />
          </div>
          <div className="mt-2 text-2xl font-mono font-bold tabular-nums text-oni-text-strong">
            {balance.netHeatKdtu >= 0 ? '+' : ''}
            {balance.netHeatKdtu.toFixed(1)}
            <span className="text-xs font-normal text-oni-text-muted ml-1.5">kDTU/s</span>
          </div>
          <div className="mt-1 text-[11px] text-oni-text-subtle">
            折合约 {(balance.netHeatKdtu / 877.6).toFixed(2)} 台满载蒸汽涡轮删热
          </div>
        </div>

        <div className="rounded-md border border-oni-border bg-oni-surface p-4">
          <div className="flex items-center justify-between text-xs text-oni-text-muted">
            <span>殖民地人口与机械</span>
            <Users className="w-3.5 h-3.5 text-oni-oxygen" />
          </div>
          <div className="mt-2 text-2xl font-mono font-bold tabular-nums text-oni-oxygen">
            {duplicants.normalCount + (bionicEnabled ? duplicants.bionicCount : 0)}
            <span className="text-xs font-normal text-oni-text-muted ml-1.5">名复制人</span>
          </div>
          <div className="mt-1 text-[11px] text-oni-text-subtle font-mono tabular-nums">
            普通 {duplicants.normalCount} · 仿生 {bionicEnabled ? duplicants.bionicCount : 0} · 飞度{' '}
            {bionicEnabled ? duplicants.flydoCount : 0}
          </div>
        </div>

        <div className="rounded-md border border-oni-border bg-oni-surface p-4">
          <div className="flex items-center justify-between text-xs text-oni-text-muted">
            <span>物质赤字预警</span>
            {balance.deficitCount > 0 ? (
              <AlertTriangle className="w-3.5 h-3.5 text-oni-heat" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-oni-bio" />
            )}
          </div>
          <div
            className={`mt-2 text-2xl font-mono font-bold tabular-nums ${
              balance.deficitCount > 0 ? 'text-oni-heat' : 'text-oni-bio'
            }`}
          >
            {balance.deficitCount}
            <span className="text-xs font-normal text-oni-text-muted ml-1.5">项赤字</span>
          </div>
          <div className="mt-1 text-[11px] text-oni-text-subtle">
            共追踪 {balance.rows.length} 种流通物质流
          </div>
        </div>
      </div>

      {/* Main Split: Left Configurator (Population + Buildings) | Right Balance Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Column: Population & Production Sources */}
        <div className="xl:col-span-5 space-y-5">
          {/* Population Card */}
          <section className="rounded-md border border-oni-border bg-oni-surface p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-oni-text-strong">复制人与仿生体配置</h2>
              <span className="text-[11px] text-oni-text-subtle">
                普通耗氧+食物 · 仿生耗氧罐+能量块+润滑油
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Normal Dupes */}
              <div className="space-y-1.5">
                <label className="block text-xs text-oni-text-muted">普通复制人</label>
                <input
                  type="number"
                  min={0}
                  max={200}
                  value={duplicants.normalCount}
                  onChange={(e) =>
                    onChangeDuplicants({
                      ...duplicants,
                      normalCount: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full rounded border border-oni-border bg-oni-bg px-3 py-2 font-mono text-sm text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-oxygen"
                />
                <div className="text-[11px] font-mono text-oni-text-subtle">
                  O2 {formatRate(60 * duplicants.normalOxygenModifier * duplicants.normalCount, 'oxygen', timeUnit)}
                </div>
              </div>

              {/* Bionic Dupes */}
              <div className={`space-y-1.5 ${!bionicEnabled ? 'opacity-45' : ''}`}>
                <label className="flex items-center gap-1 text-xs text-oni-power">
                  <Cpu className="w-3 h-3" />
                  <span>仿生复制人</span>
                </label>
                <input
                  type="number"
                  min={0}
                  max={200}
                  disabled={!bionicEnabled}
                  value={bionicEnabled ? duplicants.bionicCount : 0}
                  onChange={(e) =>
                    onChangeDuplicants({
                      ...duplicants,
                      bionicCount: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full rounded border border-oni-border bg-oni-bg px-3 py-2 font-mono text-sm text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-power disabled:cursor-not-allowed"
                />
                <div className="text-[11px] font-mono text-oni-text-subtle">
                  {bionicEnabled
                    ? `${duplicants.bionicCount} 块电 · ${duplicants.bionicCount * 4} kg 润滑`
                    : '需启用仿生 DLC'}
                </div>
              </div>

              {/* Flydo */}
              <div className={`space-y-1.5 ${!bionicEnabled ? 'opacity-45' : ''}`}>
                <label className="block text-xs text-oni-text-muted">飞度机器人 (Flydo)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={!bionicEnabled}
                  value={bionicEnabled ? duplicants.flydoCount : 0}
                  onChange={(e) =>
                    onChangeDuplicants({
                      ...duplicants,
                      flydoCount: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full rounded border border-oni-border bg-oni-bg px-3 py-2 font-mono text-sm text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-power disabled:cursor-not-allowed"
                />
                <div className="text-[11px] font-mono text-oni-text-subtle">
                  {bionicEnabled ? `${(duplicants.flydoCount * 0.5).toFixed(1)} 块能量块/周期` : '需启用仿生 DLC'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-oni-border">
              <div className="flex items-center gap-2 text-xs text-oni-text-muted">
                <span>耗氧特质:</span>
                <select
                  value={duplicants.normalOxygenModifier}
                  onChange={(e) =>
                    onChangeDuplicants({
                      ...duplicants,
                      normalOxygenModifier: Number(e.target.value),
                    })
                  }
                  className="rounded border border-oni-border bg-oni-bg px-2 py-1 text-xs text-oni-text-strong focus:outline-none focus:border-oni-oxygen"
                >
                  <option value={1}>标准 (100 g/s)</option>
                  <option value={0.5}>深潜肺 (50 g/s)</option>
                  <option value={1.5}>用嘴呼吸 (150 g/s)</option>
                </select>
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs text-oni-text-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={duplicants.includeDupeFoodKcal}
                  onChange={(e) =>
                    onChangeDuplicants({
                      ...duplicants,
                      includeDupeFoodKcal: e.target.checked,
                    })
                  }
                  className="accent-[#00D2FF]"
                />
                计入 1,000 kcal/周期 食物需求
              </label>
            </div>
          </section>

          {/* Production & Consumption Buildings */}
          <section className="rounded-md border border-oni-border bg-oni-surface p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-oni-text-strong">生产与消耗建筑列表</h2>
              <span className="text-xs font-mono text-oni-text-subtle">
                共 {buildings.filter((b) => enabledDlcs.includes(activeBuildingMap[b.buildingId]?.dlc || 'base')).length} 组启用
              </span>
            </div>

            {/* Add Building Bar */}
            <div className="flex items-center gap-2">
              <select
                value={effectiveSelectedId}
                onChange={(e) => setSelectedBuildingToAdd(e.target.value)}
                aria-label="选择要添加的建筑"
                className="flex-1 min-w-0 rounded border border-oni-border bg-oni-bg px-3 py-2 text-xs text-oni-text-strong focus:outline-none focus:border-oni-oxygen"
              >
                {Object.entries(CATEGORY_LABELS).map(([catKey, catName]) => {
                  const list = availableBuildings.filter((b) => b.category === catKey);
                  if (list.length === 0) return null;
                  return (
                    <optgroup key={catKey} label={catName}>
                      {list.map((b) => (
                        <option key={b.id} value={b.id}>
                          {getBuildingDisplay(b).optionLabel}
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </select>
              <button
                type="button"
                onClick={handleAddBuilding}
                className="inline-flex items-center gap-1 px-3 py-2 rounded bg-oni-oxygen hover:bg-oni-oxygen-hover text-xs font-semibold text-oni-on-accent transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                添加建筑
              </button>
            </div>

            {/* Active Buildings List */}
            {buildings.length === 0 ? (
              <div className="py-8 text-center text-xs text-oni-text-subtle border border-dashed border-oni-border rounded">
                尚未添加生产建筑。请从上方下拉框选择建筑，或点击顶部“预设殖民地”加载典型方案。
              </div>
            ) : (
              <div className="divide-y divide-oni-border max-h-[600px] overflow-y-auto pr-1">
                {buildings.map((entry) => {
                  const recipe = activeBuildingMap[entry.buildingId];
                  if (!recipe) return null;
                  const dlcActive = enabledDlcs.includes(recipe.dlc);
                  const supportInfo = recipe.supportCategory
                    ? SUPPORT_TOOLS[recipe.supportCategory]
                    : null;
                  const mult = getSupportMultiplier(entry);

                  return (
                    <div
                      key={entry.instanceId}
                      className={`py-3 space-y-2 ${!dlcActive ? 'opacity-40' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <EntityLabel display={getBuildingDisplay(recipe)} size="sm" />
                            {recipe.u60Highlight && (
                              <span className="text-[11px] font-mono text-oni-oxygen">
                                · {recipe.u60Highlight}
                              </span>
                            )}
                            {!dlcActive && (
                              <span className="text-[11px] text-oni-heat">
                                · 所属 DLC 未启用
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-oni-text-subtle mt-0.5 tabular-nums">
                            {recipe.powerW < 0
                              ? `发电 +${Math.abs(recipe.powerW)} W`
                              : `耗电 ${recipe.powerW} W`}{' '}
                            · 产热 {recipe.heatKdtu} kDTU/s
                            {mult > 1 && (
                              <span className="text-oni-bio">
                                {' '}
                                · 实际吞吐倍率 ×{mult.toFixed(2)}
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeBuilding(entry.instanceId)}
                          aria-label={`移除 ${recipe.name}`}
                          className="p-1 text-oni-text-subtle hover:text-oni-heat transition-colors shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Controls Row: Count + Uptime + Support Building */}
                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="text-oni-text-muted">数量</span>
                          <input
                            type="number"
                            min={1}
                            max={200}
                            value={entry.count}
                            onChange={(e) =>
                              updateBuilding(entry.instanceId, {
                                count: Math.max(1, Number(e.target.value) || 1),
                              })
                            }
                            className="w-16 rounded border border-oni-border bg-oni-bg px-2 py-1 font-mono text-xs text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-oxygen"
                          />
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className="text-oni-text-muted">稼动率</span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={5}
                            value={entry.uptimePercent}
                            onChange={(e) =>
                              updateBuilding(entry.instanceId, {
                                uptimePercent: Math.max(
                                  0,
                                  Math.min(100, Number(e.target.value) || 0),
                                ),
                              })
                            }
                            className="w-16 rounded border border-oni-border bg-oni-bg px-2 py-1 font-mono text-xs text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-oxygen"
                          />
                          <span className="text-oni-text-subtle font-mono">%</span>
                        </div>

                        {supportInfo && (
                          <div className="flex items-center gap-2 ml-auto">
                            <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] text-oni-bio">
                              <input
                                type="checkbox"
                                checked={entry.supportEnabled}
                                onChange={(e) =>
                                  updateBuilding(entry.instanceId, {
                                    supportEnabled: e.target.checked,
                                  })
                                }
                                className="accent-[#00E676]"
                              />
                              <Wrench className="w-3 h-3" />
                              <span>
                                {supportInfo.name} (+{Math.round(supportInfo.speedBonusPerUnit * 100)}%)
                              </span>
                            </label>

                            {supportInfo.stackable && entry.supportEnabled && (
                              <select
                                value={entry.supportStacks}
                                aria-label="研究工具叠加数量"
                                onChange={(e) =>
                                  updateBuilding(entry.instanceId, {
                                    supportStacks: Number(e.target.value),
                                  })
                                }
                                className="rounded border border-oni-bio/50 bg-oni-bg px-1.5 py-0.5 font-mono text-[11px] text-oni-bio focus:outline-none"
                              >
                                {[1, 2, 3, 4].map((n) => (
                                  <option key={n} value={n}>
                                    叠加×{n} (+{n * 20}%)
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Real-Time Balance Chart & Deficit Stockpile Countdown */}
        <section className="xl:col-span-7 rounded-md border border-oni-border bg-oni-surface overflow-hidden">
          <div className="p-4 border-b border-oni-border flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-oni-text-strong">
                实时物质净收支与耗尽预警
              </h2>
              <p className="text-[11px] text-oni-text-subtle mt-0.5">
                输入赤字资源的当前库存（kg 或原生单位），自动推算距离耗尽的剩余周期。点击行可查看产出/消耗明细。
              </p>
            </div>

            {/* Filter Tabs */}
            <div className="inline-flex items-center gap-1 rounded border border-oni-border bg-oni-bg p-0.5 overflow-x-auto">
              {(
                [
                  ['all', '全部'],
                  ['deficit', `赤字 (${balance.deficitCount})`],
                  ['gas', '气体'],
                  ['liquid', '液体'],
                  ['solid', '固体'],
                  ['special', '能量/辐射'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilterMode(id)}
                  className={`px-2.5 py-1 rounded-xs text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    filterMode === id
                      ? id === 'deficit'
                        ? 'bg-oni-heat/20 text-oni-heat'
                        : 'bg-oni-oxygen/15 text-oni-oxygen'
                      : 'text-oni-text-muted hover:text-oni-text-strong'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {visibleRows.length === 0 ? (
            <div className="p-10 text-center text-xs text-oni-text-subtle">
              当前筛选条件下无物质收支记录。
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-oni-border bg-oni-surface-alt text-[11px] font-medium text-oni-text-muted">
                    <th className="py-2.5 px-4">物质名称</th>
                    <th className="py-2.5 px-3 text-right">总产出</th>
                    <th className="py-2.5 px-3 text-right">总消耗</th>
                    <th className="py-2.5 px-3 min-w-[140px]">双向收支条</th>
                    <th className="py-2.5 px-3 text-right">净收支</th>
                    <th className="py-2.5 px-4 text-right">库存 / 剩余周期</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-oni-border text-xs">
                  {visibleRows.map((row) => {
                    const mat = MATERIAL_MAP[row.materialId];
                    const isDeficit = row.netPerCycle < -0.001;
                    const isBalanced = Math.abs(row.netPerCycle) <= 0.001;
                    const isExpanded = expandedRow === row.materialId;

                    // Bidirectional bar ratio (0..100%)
                    const prodPct = Math.min(100, (row.producedPerCycle / maxAbsFlow) * 100);
                    const consPct = Math.min(100, (row.consumedPerCycle / maxAbsFlow) * 100);

                    const stockVal = stockpiles[row.materialId] ?? 0;
                    const cyclesRemaining =
                      isDeficit && stockVal > 0
                        ? stockVal / Math.abs(row.netPerCycle)
                        : null;

                    return (
                      <React.Fragment key={row.materialId}>
                        <tr
                          onClick={() =>
                            setExpandedRow(isExpanded ? null : row.materialId)
                          }
                          className={`cursor-pointer transition-colors ${
                            isDeficit
                              ? 'bg-oni-heat/[0.05] hover:bg-oni-heat/[0.09]'
                              : 'hover:bg-oni-surface-hover'
                          }`}
                        >
                          <td className="py-2.5 px-4">
                            <div className="flex items-center gap-2">
                              {isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5 text-oni-text-subtle shrink-0" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-oni-text-subtle shrink-0" />
                              )}
                              <div>
                                <div className="font-medium text-oni-text-strong whitespace-nowrap">
                                  {mat?.name || row.materialId}
                                </div>
                                <div className="text-[11px] text-oni-text-subtle">
                                  {mat?.category || '物质'}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-oni-bio whitespace-nowrap">
                            {row.producedPerCycle > 0
                              ? formatRate(row.producedPerCycle, row.materialId, timeUnit)
                              : '—'}
                          </td>

                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-oni-text-body whitespace-nowrap">
                            {row.consumedPerCycle > 0
                              ? formatRate(row.consumedPerCycle, row.materialId, timeUnit)
                              : '—'}
                          </td>

                          {/* Bidirectional Bar */}
                          <td className="py-2.5 px-3">
                            <div className="grid grid-cols-2 items-center gap-1 h-3">
                              {/* Left: Consumption (grows right-to-left) */}
                              <div className="flex justify-end bg-oni-bg h-2 rounded-xs overflow-hidden">
                                <div
                                  className="h-full bg-oni-heat/75"
                                  style={{ width: `${consPct}%` }}
                                />
                              </div>
                              {/* Right: Production (grows left-to-right) */}
                              <div className="flex justify-start bg-oni-bg h-2 rounded-xs overflow-hidden">
                                <div
                                  className="h-full bg-oni-bio/80"
                                  style={{ width: `${prodPct}%` }}
                                />
                              </div>
                            </div>
                          </td>

                          <td
                            className={`py-2.5 px-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                              isDeficit
                                ? 'text-oni-heat'
                                : isBalanced
                                  ? 'text-oni-text-muted'
                                  : 'text-oni-bio'
                            }`}
                          >
                            {isDeficit && '▼ '}
                            {!isDeficit && !isBalanced && '▲ '}
                            {formatRate(row.netPerCycle, row.materialId, timeUnit, true)}
                          </td>

                          <td
                            className="py-2.5 px-4 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {isDeficit ? (
                              <div className="flex items-center justify-end gap-2">
                                <input
                                  type="number"
                                  min={0}
                                  placeholder="库存"
                                  value={stockVal === 0 ? '' : stockVal}
                                  onChange={(e) =>
                                    onChangeStockpile(
                                      row.materialId,
                                      Math.max(0, Number(e.target.value) || 0),
                                    )
                                  }
                                  aria-label={`${mat?.name || row.materialId} 初始库存`}
                                  className="w-20 rounded border border-oni-heat/50 bg-oni-bg px-2 py-1 text-right font-mono text-xs text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-heat"
                                />
                                <span
                                  className={`font-mono text-xs font-semibold tabular-nums min-w-[74px] text-right ${
                                    cyclesRemaining !== null && cyclesRemaining < 20
                                      ? 'text-oni-heat'
                                      : 'text-oni-power'
                                  }`}
                                >
                                  {cyclesRemaining !== null
                                    ? `余 ${cyclesRemaining.toFixed(1)} 周期`
                                    : '缺库存'}
                                </span>
                              </div>
                            ) : (
                              <span className="text-[11px] font-mono text-oni-bio">
                                可持续盈余
                              </span>
                            )}
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="bg-oni-surface-alt">
                            <td colSpan={6} className="px-6 py-3">
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                                <div>
                                  <div className="text-[11px] font-semibold text-oni-bio mb-1.5">
                                    产出源 ({row.sources.length})
                                  </div>
                                  {row.sources.length === 0 ? (
                                    <div className="text-oni-text-subtle">无产出源</div>
                                  ) : (
                                    <ul className="space-y-1 font-mono tabular-nums">
                                      {row.sources.map((s, idx) => (
                                        <li
                                          key={idx}
                                          className="flex items-center justify-between text-oni-text-body"
                                        >
                                          <span className="font-sans">{s.label}</span>
                                          <span className="text-oni-bio">
                                            +{formatRate(s.amountPerCycle, row.materialId, timeUnit)}
                                          </span>
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                                <div>
                                  <div className="text-[11px] font-semibold text-oni-heat mb-1.5">
                                    消耗源 ({row.sinks.length})
                                  </div>
                                  {row.sinks.length === 0 ? (
                                    <div className="text-oni-text-subtle">无消耗源</div>
                                  ) : (
                                    <ul className="space-y-1 font-mono tabular-nums">
                                      {row.sinks.map((s, idx) => (
                                        <li
                                          key={idx}
                                          className="flex items-center justify-between text-oni-text-body"
                                        >
                                          <span className="font-sans">{s.label}</span>
                                          <span className="text-oni-heat">
                                            -{formatRate(s.amountPerCycle, row.materialId, timeUnit)}
                                          </span>
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
