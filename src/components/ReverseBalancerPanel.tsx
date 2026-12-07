import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  GitBranch,
  PlusCircle,
  Replace,
  RotateCcw,
  X,
} from 'lucide-react';
import { ALL_MATERIAL_MAP } from '../data/activeCatalog';
import {
  BuildingEntry,
  DlcId,
  ModuleCritterItem,
  ModulePlantItem,
  TimeUnit,
} from '../types/oni';
import { formatRate } from '../utils/calculations';
import {
  buildModuleEntitiesFromReverseResult,
  getProducerSearchIndex,
  getProducibleMaterialIds,
  solveReverseProductionChain,
} from '../utils/reverseBalance';
import { NumericInput } from './NumericInput';

interface ReverseBalancerPanelProps {
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
  onApplyToModule: (
    mode: 'replace' | 'append',
    payload: {
      buildings: BuildingEntry[];
      critters: ModuleCritterItem[];
      plants: ModulePlantItem[];
      summaryNote: string;
    },
  ) => void;
  onClose?: () => void;
}

const QUICK_TARGETS: Array<{
  label: string;
  materialId: string;
  amountPerCycle: number;
  dlcRequired?: DlcId;
}> = [
  { label: '氧气 1,200 kg/c', materialId: 'oxygen', amountPerCycle: 1200 },
  { label: '钢 1,500 kg/c', materialId: 'steel', amountPerCycle: 1500 },
  { label: '塑料 300 kg/c', materialId: 'plastic', amountPerCycle: 300 },
  { label: '胶合板 400 kg/c', materialId: 'plywood', amountPerCycle: 400 },
  { label: '陶瓷 1,500 kg/c', materialId: 'ceramic', amountPerCycle: 1500 },
  { label: '导热质 1,500 kg/c', materialId: 'thermium', amountPerCycle: 1500 },
  { label: '液态氧 600 kg/c', materialId: 'liquid_oxygen', amountPerCycle: 600 },
  { label: '鱼子酱 60 kg/c', materialId: 'caviar', amountPerCycle: 60, dlcRequired: 'aquatic' },
  { label: '橡胶 300 kg/c', materialId: 'rubber', amountPerCycle: 300, dlcRequired: 'aquatic' },
  { label: '人造纤维 12 份/c (工业革命)', materialId: 'rayon_fiber', amountPerCycle: 12, dlcRequired: 'industrial_rev' },
  { label: '复合碳纤维 3,000 kg/c (工业革命)', materialId: 'carbon_fiber', amountPerCycle: 3000, dlcRequired: 'industrial_rev' },
  { label: '硝酸 720 kg/c (工业革命)', materialId: 'nitric_acid', amountPerCycle: 720, dlcRequired: 'industrial_rev' },
  { label: '生物柴油 1,020 kg/c (工业革命)', materialId: 'biodiesel', amountPerCycle: 1020, dlcRequired: 'industrial_rev' },
  { label: '高品位金属砂 1,050 kg/c (工业革命)', materialId: 'high_grade_metallic_sand', amountPerCycle: 1050, dlcRequired: 'industrial_rev' },
];

export const ReverseBalancerPanel: React.FC<ReverseBalancerPanelProps> = ({
  enabledDlcs,
  timeUnit,
  onApplyToModule,
  onClose,
}) => {
  const [targetMaterialId, setTargetMaterialId] = useState<string>('oxygen');
  const [matSearch, setMatSearch] = useState<string>('');
  const [targetAmountPerCycle, setTargetAmountPerCycle] = useState<number>(1200);
  const [maxDepth, setMaxDepth] = useState<number>(2);
  const [roundUp, setRoundUp] = useState<boolean>(true);
  const [expandMode, setExpandMode] = useState<'primary_only' | 'all'>('primary_only');
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [appliedHint, setAppliedHint] = useState<string | null>(null);

  const producibleIds = useMemo(
    () => getProducibleMaterialIds(enabledDlcs),
    [enabledDlcs],
  );

  const producerSearchIndex = useMemo(
    () => getProducerSearchIndex(enabledDlcs),
    [enabledDlcs],
  );

  const filteredMaterialIds = useMemo(() => {
    const q = matSearch.trim().toLowerCase();
    if (!q) return producibleIds;
    return producibleIds.filter((id) => {
      const m = ALL_MATERIAL_MAP[id];
      return (
        id.toLowerCase().includes(q) ||
        (m?.name || '').toLowerCase().includes(q) ||
        (m?.enName || '').toLowerCase().includes(q) ||
        (m?.note || '').toLowerCase().includes(q) ||
        (producerSearchIndex[id] || '').includes(q)
      );
    });
  }, [producibleIds, producerSearchIndex, matSearch]);

  const hasNoSearchMatch = matSearch.trim().length > 0 && filteredMaterialIds.length === 0;

  const effectiveTargetId = filteredMaterialIds.includes(targetMaterialId)
    ? targetMaterialId
    : filteredMaterialIds[0] || targetMaterialId || 'oxygen';

  const handleSelectTargetMaterial = (nextId: string) => {
    const prevUnit = ALL_MATERIAL_MAP[effectiveTargetId]?.unitType || 'mass';
    const nextUnit = ALL_MATERIAL_MAP[nextId]?.unitType || 'mass';
    setTargetMaterialId(nextId);
    if (prevUnit !== nextUnit) {
      if (nextUnit === 'unit') setTargetAmountPerCycle(12);
      else if (nextUnit === 'kcal') setTargetAmountPerCycle(4000);
      else setTargetAmountPerCycle(600);
    }
    setOverrides({});
    setAppliedHint(null);
  };

  const targetMat = ALL_MATERIAL_MAP[effectiveTargetId];
  const isMassTarget = !targetMat?.unitType || targetMat.unitType === 'mass';

  // Display input value in active timeUnit (g/s vs kg/cycle) for mass materials
  const displayInputValue =
    isMassTarget && timeUnit === 'g_per_sec'
      ? Number(((targetAmountPerCycle * 1000) / 600).toFixed(1))
      : targetAmountPerCycle;

  const handleRateInputChange = (rawVal: number) => {
    const v = Math.max(0.1, rawVal || 0.1);
    if (isMassTarget && timeUnit === 'g_per_sec') {
      setTargetAmountPerCycle(Number(((v * 600) / 1000).toFixed(2)));
    } else {
      setTargetAmountPerCycle(v);
    }
    setAppliedHint(null);
  };

  const result = useMemo(
    () =>
      solveReverseProductionChain({
        targetMaterialId: effectiveTargetId,
        targetAmountPerCycle,
        maxDepth,
        enabledDlcs,
        producerOverrides: overrides,
        roundUp,
        expandMode,
      }),
    [effectiveTargetId, targetAmountPerCycle, maxDepth, enabledDlcs, overrides, roundUp, expandMode],
  );

  const handleApply = (mode: 'replace' | 'append') => {
    const payload = buildModuleEntitiesFromReverseResult(result);
    const matName = ALL_MATERIAL_MAP[effectiveTargetId]?.name || effectiveTargetId;
    const summaryNote = `逆向配平：目标 ${matName} ${formatRate(targetAmountPerCycle, effectiveTargetId, timeUnit)}（${maxDepth}层反推）`;
    onApplyToModule(mode, { ...payload, summaryNote });
    setAppliedHint(
      mode === 'replace'
        ? `已覆盖写入当前模块（${payload.buildings.length} 建筑 / ${payload.critters.length} 动物 / ${payload.plants.length} 植物）`
        : `已追加到当前模块（+${payload.buildings.length} 建筑 / +${payload.critters.length} 动物 / +${payload.plants.length} 植物）`,
    );
  };

  const handleReset = () => {
    setOverrides({});
    setAppliedHint(null);
  };

  return (
    <div className="rounded-md border border-oni-oxygen/50 bg-oni-surface-alt overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-oni-border bg-oni-bg flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <GitBranch className="w-4 h-4 text-oni-oxygen" />
          <div>
            <h3 className="text-sm font-semibold text-oni-text-strong">
              一键多层逆向配平引擎（建筑 + 小动物 + 植物混合求解）
            </h3>
            <p className="text-[11px] text-oni-text-muted">
              输入目标产物与速率，自动展开 1~4 层上游产线并防止循环死锁；可逐层切换任意产出路线后一键写入工作台。
            </p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-oni-text-muted hover:text-oni-text-strong"
            aria-label="收起逆向配平"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="p-4 space-y-4">
        {/* Quick Targets */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="text-oni-text-subtle mr-1">常用目标：</span>
          {QUICK_TARGETS.filter(
            (q) => !q.dlcRequired || enabledDlcs.includes(q.dlcRequired),
          ).map((q) => (
            <button
              key={q.materialId}
              type="button"
              onClick={() => {
                setMatSearch('');
                setTargetMaterialId(q.materialId);
                setTargetAmountPerCycle(q.amountPerCycle);
                setOverrides({});
                setAppliedHint(null);
              }}
              className={`px-2 py-1 rounded border transition-colors whitespace-nowrap shrink-0 ${
                effectiveTargetId === q.materialId
                  ? 'border-oni-oxygen/60 bg-oni-oxygen/15 text-oni-oxygen'
                  : 'border-oni-border bg-oni-bg text-oni-text-body hover:border-oni-oxygen/40'
              }`}
            >
              {q.label}
            </button>
          ))}
        </div>

        {/* Control Row */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end text-xs">
          <div className="md:col-span-2">
            <label className="block text-[11px] text-oni-text-muted mb-1">
              筛选目标物质
              {matSearch.trim() && (
                <span className="ml-1 text-oni-oxygen font-mono">({filteredMaterialIds.length})</span>
              )}
            </label>
            <input
              type="text"
              value={matSearch}
              onChange={(e) => setMatSearch(e.target.value)}
              placeholder="如 人造纤维/液氧/钢..."
              className="w-full rounded border border-oni-border bg-oni-bg px-2.5 py-1.5 text-xs text-oni-text-strong placeholder-oni-text-subtle focus:outline-none focus:border-oni-oxygen"
            />
          </div>

          <div className="md:col-span-3">
            <label className="block text-[11px] text-oni-text-muted mb-1">目标产物</label>
            {hasNoSearchMatch ? (
              <div className="flex items-center justify-between gap-2 rounded border border-oni-power/50 bg-oni-power/10 px-2.5 py-1.5 text-[11px] text-oni-power">
                <span className="truncate">未找到匹配“{matSearch.trim()}”</span>
                <button
                  type="button"
                  onClick={() => setMatSearch('')}
                  className="underline shrink-0 hover:text-oni-text-strong"
                >
                  清空
                </button>
              </div>
            ) : (
              <select
                value={effectiveTargetId}
                onChange={(e) => handleSelectTargetMaterial(e.target.value)}
                className="w-full rounded border border-oni-border bg-oni-bg px-2.5 py-1.5 text-xs text-oni-text-strong focus:outline-none focus:border-oni-oxygen"
              >
                {filteredMaterialIds.map((id) => (
                  <option key={id} value={id}>
                    {ALL_MATERIAL_MAP[id]?.name || id} ({ALL_MATERIAL_MAP[id]?.enName || id})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="md:col-span-3">
            <label className="block text-[11px] text-oni-text-muted mb-1">
              目标产出速率 ({isMassTarget && timeUnit === 'g_per_sec' ? 'g/s' : targetMat?.unitType === 'kcal' ? 'kcal/周期' : targetMat?.unitType === 'unit' ? '份/周期' : 'kg/周期'})
            </label>
            <NumericInput
              min={0.1}
              step={isMassTarget && timeUnit === 'g_per_sec' ? 50 : targetMat?.unitType === 'unit' ? 1 : 10}
              allowDecimal
              defaultValue={isMassTarget && timeUnit === 'g_per_sec' ? 1000 : targetMat?.unitType === 'unit' ? 12 : 600}
              value={displayInputValue}
              onChange={handleRateInputChange}
              ariaLabel="目标产出速率"
              className="w-full rounded border border-oni-border bg-oni-bg px-2.5 py-1.5 font-mono text-xs text-oni-text-strong tabular-nums focus:outline-none focus:border-oni-oxygen"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-[11px] text-oni-text-muted mb-1">上游反推深度</label>
            <div className="inline-flex w-full rounded border border-oni-border bg-oni-bg p-0.5">
              {[1, 2, 3, 4].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setMaxDepth(d)}
                  className={`flex-1 py-1 rounded-xs text-[11px] font-medium whitespace-nowrap ${
                    maxDepth === d ? 'bg-oni-oxygen/20 text-oni-oxygen' : 'text-oni-text-muted hover:text-oni-text-strong'
                  }`}
                >
                  {d}层
                </button>
              ))}
            </div>
          </div>

          <div className="md:col-span-2">
            <label className="block text-[11px] text-oni-text-muted mb-1">上游展开策略</label>
            <div className="inline-flex w-full rounded border border-oni-border bg-oni-bg p-0.5">
              <button
                type="button"
                onClick={() => setExpandMode('primary_only')}
                title="每层仅展开 1 条核心上游产线，其余副原料默认外部输入（可下方单独展开）"
                className={`flex-1 py-1 rounded-xs text-[11px] font-medium whitespace-nowrap ${
                  expandMode === 'primary_only' ? 'bg-oni-oxygen/20 text-oni-oxygen' : 'text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                仅主链内部
              </button>
              <button
                type="button"
                onClick={() => setExpandMode('all')}
                title="自动展开全部可生产的上游原料"
                className={`flex-1 py-1 rounded-xs text-[11px] font-medium whitespace-nowrap ${
                  expandMode === 'all' ? 'bg-oni-bio/20 text-oni-bio' : 'text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                全原料展开
              </button>
            </div>
          </div>

          <div className="md:col-span-12 flex flex-wrap items-center justify-between gap-2 text-[11px] text-oni-text-muted pt-0.5">
            <span>
              {expandMode === 'primary_only'
                ? '当前为「仅主链内部」：每层默认只展开 1 条主原料产线，其余配料保留外部输入，你可在下表按需将任意原料切为内部或外部。'
                : '当前为「全原料展开」：展开深度内所有可生产的原料均自动反推。'}
            </span>
            <div className="inline-flex items-center gap-1.5">
              <span className="text-oni-text-subtle">取整：</span>
              <div className="inline-flex rounded border border-oni-border bg-oni-bg p-0.5">
                <button
                  type="button"
                  onClick={() => setRoundUp(true)}
                  className={`px-2 py-0.5 rounded-xs text-[11px] font-medium whitespace-nowrap ${
                    roundUp ? 'bg-oni-bio/20 text-oni-bio' : 'text-oni-text-muted hover:text-oni-text-strong'
                  }`}
                >
                  向上取整
                </button>
                <button
                  type="button"
                  onClick={() => setRoundUp(false)}
                  className={`px-2 py-0.5 rounded-xs text-[11px] font-medium whitespace-nowrap ${
                    !roundUp ? 'bg-oni-power/20 text-oni-power' : 'text-oni-text-muted hover:text-oni-text-strong'
                  }`}
                >
                  精确小数
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Multi-Tier Dependency Tree Table */}
        <div className="rounded border border-oni-border bg-oni-bg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-oni-border bg-oni-surface-alt text-[11px] text-oni-text-muted">
                  <th className="py-2 px-3">层级与需求物质</th>
                  <th className="py-2 px-3 text-right">需求速率</th>
                  <th className="py-2 px-3">产出方案（可逐层切换）</th>
                  <th className="py-2 px-3 text-right">计算数量</th>
                  <th className="py-2 px-3 text-right">实际产出</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-oni-border">
                {result.steps.map((step) => {
                  const matName = ALL_MATERIAL_MAP[step.materialId]?.name || step.materialId;
                  const indentPx = (step.depth - 1) * 18;
                  return (
                    <tr key={step.stepId} className="hover:bg-oni-surface transition-colors">
                      <td className="py-2 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5" style={{ paddingLeft: indentPx }}>
                          {step.depth > 1 && (
                            <ArrowDownRight className="w-3 h-3 text-oni-text-subtle shrink-0" />
                          )}
                          <span className="font-mono text-[10px] text-oni-text-subtle">L{step.depth}</span>
                          <span className="font-medium text-oni-text-strong">{matName}</span>
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-oni-text-body whitespace-nowrap">
                        {formatRate(step.requiredPerCycle, step.materialId, timeUnit)}
                      </td>
                      <td className="py-2 px-3">
                        {step.candidates.length === 0 ? (
                          <span className="text-oni-text-subtle">外部原料直接供给（无上游配方）</span>
                        ) : step.stoppedReason === 'cycle_guard' ? (
                          <span className="text-oni-power">检测到闭环引用 · 改为外部补料</span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <select
                              value={step.selectedKey}
                              onChange={(e) => {
                                const nextKey = e.target.value;
                                setOverrides((prev) => ({ ...prev, [step.materialId]: nextKey }));
                                setAppliedHint(null);
                              }}
                              aria-label={`选择 ${matName} 产出方案`}
                              className="w-full max-w-xs rounded border border-oni-border bg-oni-surface px-2 py-1 text-[11px] text-oni-text-strong focus:outline-none focus:border-oni-oxygen"
                            >
                              {step.depth > 1 && (
                                <option value="__external__">
                                  {step.stoppedReason === 'max_depth'
                                    ? '外部原料直接供给（已达默认深度，可选下方配方继续展开）'
                                    : '外部原料直接供给（不内部生产）'}
                                </option>
                              )}
                              {step.candidates.map((cand) => (
                                <option key={cand.key} value={cand.key}>
                                  {cand.label} ({formatRate(cand.outputPerUnitPerCycle, step.materialId, timeUnit)}/{cand.unitLabel})
                                </option>
                              ))}
                            </select>
                            {step.depth > 1 && step.selectedProducer && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOverrides((prev) => ({ ...prev, [step.materialId]: '__external__' }));
                                  setAppliedHint(null);
                                }}
                                className="px-1.5 py-0.5 rounded border border-oni-border text-[10px] text-oni-text-muted hover:text-oni-power hover:border-oni-power/50 whitespace-nowrap"
                              >
                                切外部
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {step.selectedProducer ? (
                          <span>
                            <strong className="text-oni-bio">
                              {step.appliedUnits} {step.selectedProducer.unitLabel}
                            </strong>
                            {roundUp && Math.abs(step.appliedUnits - step.exactUnits) > 0.02 && (
                              <span className="text-oni-text-subtle text-[10px] ml-1">
                                (理论 {step.exactUnits.toFixed(2)})
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="text-oni-text-subtle">—</span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {step.selectedProducer ? (
                          <span className="text-oni-oxygen">
                            {formatRate(step.actualOutputPerCycle, step.materialId, timeUnit)}
                          </span>
                        ) : (
                          <span className="text-oni-text-subtle">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Aggregated Summary & Write Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-oni-border">
          <div className="space-y-1 text-[11px]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums">
              <span className="text-oni-text-muted font-sans">合并设备/生物：</span>
              <span className="text-oni-text-strong font-semibold">{result.aggregatedUnits.length} 类</span>
              <span className="text-oni-text-subtle">·</span>
              <span className={result.netPowerW >= 0 ? 'text-oni-bio' : 'text-oni-power'}>
                净电力 {result.netPowerW >= 0 ? '+' : ''}
                {Math.round(result.netPowerW)} W
              </span>
              <span className="text-oni-text-subtle">·</span>
              <span className="text-oni-text-body">
                净热量 {result.netHeatKdtu >= 0 ? '+' : ''}
                {result.netHeatKdtu.toFixed(1)} kDTU/s
              </span>
              {result.totalCritterTiles > 0 && (
                <>
                  <span className="text-oni-text-subtle">·</span>
                  <span className="text-oni-oxygen">畜舍空间 {result.totalCritterTiles} 格</span>
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-oni-text-muted">
              <span>
                需外部原料：
                {result.externalInputs.length === 0
                  ? '无'
                  : result.externalInputs
                      .slice(0, 5)
                      .map(
                        (e) =>
                          `${ALL_MATERIAL_MAP[e.materialId]?.name || e.materialId} ${formatRate(e.amountPerCycle, e.materialId, timeUnit)}`,
                      )
                      .join(' · ')}
              </span>
            </div>
            {appliedHint && (
              <div className="text-oni-bio font-medium">{appliedHint}</div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-oni-border bg-oni-bg hover:border-oni-text-subtle text-xs text-oni-text-body whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              重置路线
            </button>
            <button
              type="button"
              disabled={result.aggregatedUnits.length === 0}
              onClick={() => handleApply('append')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-oni-oxygen/60 bg-oni-oxygen/10 hover:bg-oni-oxygen/20 text-xs font-semibold text-oni-oxygen disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              追加到当前模块
            </button>
            <button
              type="button"
              disabled={result.aggregatedUnits.length === 0}
              onClick={() => handleApply('replace')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-oni-oxygen hover:bg-oni-oxygen-hover text-xs font-semibold text-oni-on-accent disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Replace className="w-3.5 h-3.5" />
              覆盖写入当前模块
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
