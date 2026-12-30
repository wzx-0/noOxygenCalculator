import React from 'react';
import { AlertTriangle, Bug, Eye, EyeOff, Flame, Gauge, Package, Truck, Zap } from 'lucide-react';
import { ALL_MATERIAL_MAP as MATERIAL_MAP } from '../../../data/activeCatalog';
import type { BuildingRecipe, DlcId, TimeUnit, UserCustomModule } from '../../../types/oni';
import { formatFoodDualHint, formatMassShort, formatRate } from '../../../utils/calculations';
import {
  type PlasmaSmeltPlan,
  type WorkbenchAnalysis,
  computePlasmaSmeltPlan,
  formatFlowOutputTemp,
} from '../../../utils/workbenchCalc';
import { CoolingAnalysisCard } from '../../CoolingAnalysisCard';
import { EntityIcon } from '../../EntityIcon';
import { FoodProcessingPanel } from '../../FoodProcessingPanel';
import { SapTreeFoodSummaryCard } from '../../SapTreeFoodSummaryCard';

export interface MobileProductionBalanceTabProps {
  activeModule: UserCustomModule;
  activeBuildingMap: Record<string, BuildingRecipe>;
  analysis: WorkbenchAnalysis;
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
  basicFoodDupesFed: number;
  moduleProducedMaterials: Record<string, number>;
  hideCoolingCard: boolean;
  onToggleHideCoolingCard: () => void;
  hideTransportEstimator: boolean;
  onToggleHideTransportEstimator: () => void;
  showFullIoAndBom: boolean;
  onToggleShowFullIoAndBom: () => void;
  showMachineDetails?: boolean;
  pipeWireFactor: number;
  onChangePipeWireFactor: (factor: number) => void;
  onQuickAddPlantFromFood: (plantId: string, count: number, wild: boolean) => void;
  onChangeCoolingTargetTempC: (tempC: number) => void;
  onAddCoolingTurbines: (targetCount: number, exactCount: number) => void;
  onAddCoolingAquatuners: (targetCount: number, exactCount: number) => void;
  onApplyPlasmaSmelt: (plan: PlasmaSmeltPlan) => void;
  onAddMissingLogistics: () => void;
}

export const MobileProductionBalanceTab: React.FC<MobileProductionBalanceTabProps> = React.memo(
  ({
    activeModule,
    activeBuildingMap,
    analysis,
    enabledDlcs,
    timeUnit,
    basicFoodDupesFed,
    moduleProducedMaterials,
    hideCoolingCard,
    onToggleHideCoolingCard,
    hideTransportEstimator,
    onToggleHideTransportEstimator,
    showFullIoAndBom,
    onToggleShowFullIoAndBom,
    showMachineDetails = false,
    pipeWireFactor,
    onChangePipeWireFactor,
    onQuickAddPlantFromFood,
    onChangeCoolingTargetTempC,
    onAddCoolingTurbines,
    onAddCoolingAquatuners,
    onApplyPlasmaSmelt,
    onAddMissingLogistics,
  }) => {
    const plasmaSmeltPlan = computePlasmaSmeltPlan(analysis, enabledDlcs);

    return (
      <div className="space-y-3">
        {/* 2x2 Power / Heat KPI Grid */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-oni-border bg-oni-surface p-3">
            <div className="flex items-center gap-1 text-xs text-oni-text-subtle">
              <Zap className="w-3.5 h-3.5 text-oni-power" />
              平均净电力
            </div>
            <div
              className={`text-lg font-mono font-bold tabular-nums mt-1 ${
                analysis.netPowerW >= 0 ? 'text-oni-bio' : 'text-oni-power'
              }`}
            >
              {analysis.netPowerW >= 0 ? '+' : ''}
              {Math.round(analysis.netPowerW)} W
            </div>
            <div className="text-xs font-mono text-oni-text-subtle tabular-nums mt-0.5">
              峰值耗电 {Math.round(analysis.powerConsumedPeakW)} W
            </div>
          </div>

          <div className="rounded-xl border border-oni-border bg-oni-surface p-3">
            <div className="flex items-center gap-1 text-xs text-oni-text-subtle">
              <Flame className="w-3.5 h-3.5 text-oni-heat" />
              净热量负荷
            </div>
            <div
              className={`text-lg font-mono font-bold tabular-nums mt-1 ${
                analysis.netHeatKdtu > 0 ? 'text-oni-heat' : 'text-oni-oxygen'
              }`}
            >
              {analysis.netHeatKdtu >= 0 ? '+' : ''}
              {analysis.netHeatKdtu.toFixed(1)} kDTU/s
            </div>
            <div className="text-xs text-oni-text-subtle mt-0.5 truncate">
              线缆建议：{analysis.wireTier.label}
            </div>
            {analysis.coolingAnalysis.totalHeatKdtu > 1 && (
              <div className="text-xs font-mono text-oni-warm tabular-nums mt-0.5 truncate">
                出料降温 +{analysis.coolingAnalysis.totalHeatKdtu.toFixed(0)} kDTU/s (≈
                {analysis.coolingAnalysis.recommendedTurbines} 蒸汽机)
              </div>
            )}
          </div>
        </div>

        {(analysis.solverDiagnostics.damped || !analysis.solverDiagnostics.converged) && (
          <div className="rounded-xl border border-oni-power/40 bg-oni-power/10 px-3 py-2 text-xs text-oni-power flex items-start gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span className="leading-snug">
              {!analysis.solverDiagnostics.converged
                ? `闭环自动配平 ${analysis.solverDiagnostics.iterations} 轮后残差 ${analysis.solverDiagnostics.maxResidualPct.toFixed(2)}%，建议固定其中 1 台运行效率。`
                : `已对双向闭环自动阻尼收敛（${analysis.solverDiagnostics.iterations} 轮，残差 ${analysis.solverDiagnostics.maxResidualPct.toFixed(2)}%）。`}
            </span>
          </div>
        )}

        {/* Net Inputs */}
        <section className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-oni-heat">净输入消耗（需外部供应）</h3>
            <span className="text-xs font-mono text-oni-text-subtle">
              {analysis.netInputs.length} 项
            </span>
          </div>
          {analysis.netInputs.length === 0 ? (
            <div className="text-xs text-oni-bio py-1">零外部原料输入（完全自给）</div>
          ) : (
            <div className="divide-y divide-oni-border/60">
              {analysis.netInputs.map((row) => {
                const dualHint = formatFoodDualHint(
                  row.materialId,
                  row.net,
                  timeUnit,
                  analysis.sapTreeFoodConsumptions,
                );
                return (
                  <div key={row.materialId} className="py-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <EntityIcon
                        category="material"
                        entityId={row.materialId}
                        iconKey={MATERIAL_MAP[row.materialId]?.iconKey}
                        name={MATERIAL_MAP[row.materialId]?.name || row.materialId}
                        size={28}
                      />
                      <span className="text-sm font-medium text-oni-text-strong truncate">
                        {MATERIAL_MAP[row.materialId]?.name || row.materialId}
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-mono font-bold text-oni-heat tabular-nums">
                        -{formatRate(Math.abs(row.net), row.materialId, timeUnit)}
                      </div>
                      {dualHint && (
                        <div className="text-[11px] font-mono text-oni-text-subtle tabular-nums">
                          {dualHint}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Net Outputs */}
        <section className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-oni-bio">净产出盈余</h3>
            <span className="text-xs font-mono text-oni-text-subtle">
              {analysis.netOutputs.length} 项
            </span>
          </div>
          {analysis.netOutputs.length === 0 ? (
            <div className="text-xs text-oni-text-subtle py-1">暂无净产出</div>
          ) : (
            <div className="divide-y divide-oni-border/60">
              {analysis.netOutputs.map((row) => {
                const tempInfo = showMachineDetails ? formatFlowOutputTemp(row) : null;
                return (
                <div key={row.materialId} className="py-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <EntityIcon
                      category="material"
                      entityId={row.materialId}
                      iconKey={MATERIAL_MAP[row.materialId]?.iconKey}
                      name={MATERIAL_MAP[row.materialId]?.name || row.materialId}
                      size={28}
                    />
                    <span className="text-sm font-medium text-oni-text-strong truncate">
                      {MATERIAL_MAP[row.materialId]?.name || row.materialId}
                    </span>
                    {tempInfo && (
                      <span
                        title={tempInfo.title}
                        className={`px-1.5 py-0.5 rounded border font-mono text-[11px] leading-none tabular-nums whitespace-nowrap shrink-0 ${tempInfo.badgeClass}`}
                      >
                        {tempInfo.label}
                      </span>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-mono font-bold text-oni-bio tabular-nums">
                      +{formatRate(row.net, row.materialId, timeUnit)}
                    </div>
                    {row.hasStochasticSource &&
                      row.minProduced !== undefined &&
                      row.maxProduced !== undefined &&
                      Math.abs(row.maxProduced - row.minProduced) > 0.001 && (
                        <div className="text-xs font-mono text-oni-text-subtle tabular-nums">
                          产区间 {formatRate(row.minProduced, row.materialId, timeUnit)}~
                          {formatRate(row.maxProduced, row.materialId, timeUnit)}
                        </div>
                      )}
                    {(() => {
                      const dualHint = formatFoodDualHint(
                        row.materialId,
                        row.net,
                        timeUnit,
                        analysis.sapTreeFoodConsumptions,
                      );
                      return dualHint ? (
                        <div className="text-[11px] font-mono text-oni-text-subtle tabular-nums">
                          {dualHint}
                        </div>
                      ) : null;
                    })()}
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </section>

        {analysis.sapTreeFoodConsumptions.length > 0 && (
          <SapTreeFoodSummaryCard
            rows={analysis.sapTreeFoodConsumptions}
            timeUnit={timeUnit}
            compact
          />
        )}

        {/* Internal Self-Loop, Live Grazing & Live Predation Flows */}
        {(analysis.internalFlows.length > 0 ||
          analysis.liveGrazingLoops.length > 0 ||
          analysis.livePredationLoops.length > 0) && (
          <section className="rounded-xl border border-oni-oxygen/35 bg-oni-surface p-3.5 space-y-2">
            <h3 className="text-xs font-bold text-oni-oxygen">
              模块内部自循环 / 动植物生态流转 (
              {analysis.internalFlows.length +
                analysis.liveGrazingLoops.length +
                analysis.livePredationLoops.length}
              )
            </h3>
            {analysis.internalFlows.length > 0 && (
              <div className="space-y-1.5 text-xs">
                {analysis.internalFlows.map((f) => {
                  const kindTag =
                    f.loopKind === 'eat_harvest'
                      ? { label: '吃产出 ·', cls: 'text-oni-bio' }
                      : f.loopKind === 'fertilize_plant'
                        ? { label: '排泄供植 ·', cls: 'text-oni-teal' }
                        : { label: '内循环 ·', cls: 'text-oni-oxygen' };
                  const tempInfo = showMachineDetails ? formatFlowOutputTemp(f) : null;
                  return (
                    <div
                      key={f.materialId}
                      className="flex flex-wrap items-center justify-between gap-1 text-oni-text-body"
                    >
                      <span className="inline-flex items-center gap-1.5 flex-wrap">
                        <span>
                          <span className={`font-semibold mr-1 ${kindTag.cls}`}>{kindTag.label}</span>
                          {MATERIAL_MAP[f.materialId]?.name || f.materialId}
                        </span>
                        {tempInfo && (
                          <span
                            title={tempInfo.title}
                            className={`px-1.5 py-0.5 rounded border font-mono text-[11px] leading-none tabular-nums whitespace-nowrap ${tempInfo.badgeClass}`}
                          >
                            {tempInfo.label}
                          </span>
                        )}
                      </span>
                      <span className="font-mono tabular-nums text-oni-oxygen">
                        闭环 {formatRate(f.internalUsed, f.materialId, timeUnit)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
            {analysis.liveGrazingLoops.length > 0 && (
              <div className="pt-1.5 border-t border-oni-border/60 space-y-1 text-xs">
                {analysis.liveGrazingLoops.map((g, idx) => (
                  <div
                    key={`${g.critterId}-${g.plantId}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-1 text-oni-text-body"
                  >
                    <span>
                      <span className="font-semibold text-oni-power mr-1">啃活体 ·</span>
                      {g.critterName}×{g.critterCount} → {g.plantName}({g.wildMode ? '野' : '培'})
                    </span>
                    <span
                      className={`font-mono tabular-nums ${
                        g.satisfied ? 'text-oni-bio' : 'text-oni-heat'
                      }`}
                    >
                      {g.installedPlants}/{g.requiredPlants}株
                    </span>
                  </div>
                ))}
              </div>
            )}
            {analysis.livePredationLoops.length > 0 && (
              <div className="pt-1.5 border-t border-oni-border/60 space-y-1 text-xs">
                {analysis.livePredationLoops.map((lp, idx) => (
                  <div
                    key={`${lp.predatorUid}-${lp.preyGroup}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-1 text-oni-text-body"
                  >
                    <span className="min-w-0">
                      <span className="font-semibold text-oni-power mr-1">活体捕食 ·</span>
                      {lp.predatorName}×{lp.predatorCount} → {lp.preferredPreyName}
                      {lp.eggBufferCount > 0.05 && (
                        <span className="text-oni-text-subtle ml-1">
                          (孵蛋房≈{lp.eggBufferCount.toFixed(1)}枚)
                        </span>
                      )}
                    </span>
                    <span
                      className={`font-mono tabular-nums shrink-0 ${
                        lp.satisfied ? 'text-oni-bio' : 'text-oni-heat'
                      }`}
                    >
                      {lp.suppliedHeadsPerCycle.toFixed(2)}/{lp.requiredHeadsPerCycle.toFixed(2)} 只/c
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Critter Summary & Food Processing Panel */}
        {(analysis.critterSummary.totalCritters > 0 || activeModule.plants.length > 0) && (
          <div className="space-y-3">
            {analysis.critterSummary.totalCritters > 0 && (
              <section className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-sm font-bold text-oni-text-strong">
                  <Bug className="w-4 h-4 text-oni-bio" />
                  模块养殖空间与蛋肉汇总
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg border border-oni-border bg-oni-bg p-2">
                    <div className="text-xs text-oni-text-subtle">畜舍空间</div>
                    <div className="text-sm font-mono font-bold text-oni-oxygen tabular-nums mt-0.5">
                      {analysis.critterSummary.totalStables96} 间
                    </div>
                    <div className="text-xs font-mono text-oni-text-subtle">
                      {analysis.critterSummary.totalTilesNeeded} 格
                    </div>
                  </div>
                  <div className="rounded-lg border border-oni-border bg-oni-bg p-2">
                    <div className="text-xs text-oni-text-subtle">总产蛋</div>
                    <div className="text-sm font-mono font-bold text-oni-power tabular-nums mt-0.5">
                      {analysis.critterSummary.totalEggsPerCycle.toFixed(2)}
                    </div>
                    <div className="text-xs text-oni-text-subtle">枚/周期</div>
                  </div>
                  <div className="rounded-lg border border-oni-border bg-oni-bg p-2">
                    <div className="text-xs text-oni-text-subtle">基础可供给</div>
                    <div className="text-sm font-mono font-bold text-oni-bio tabular-nums mt-0.5">
                      {basicFoodDupesFed.toFixed(1)} 人
                    </div>
                    <div className="text-xs text-oni-text-subtle">烤肉/煎蛋</div>
                  </div>
                </div>
              </section>
            )}

            <FoodProcessingPanel
              enabledDlcs={enabledDlcs}
              availableMaterials={moduleProducedMaterials}
              onQuickAddPlant={onQuickAddPlantFromFood}
              contextLabel={activeModule.name}
            />
          </div>
        )}

        {/* Steam Chamber Cooling Analysis Card */}
        {(analysis.coolingAnalysis.hasHotSources || plasmaSmeltPlan) && (
          <CoolingAnalysisCard
            analysis={analysis.coolingAnalysis}
            timeUnit={timeUnit}
            onChangeTargetTempC={onChangeCoolingTargetTempC}
            onAddTurbines={onAddCoolingTurbines}
            onAddAquatuners={onAddCoolingAquatuners}
            plasmaSmeltPlan={plasmaSmeltPlan}
            onApplyPlasmaSmelt={onApplyPlasmaSmelt}
            hidden={hideCoolingCard}
            onToggleHidden={onToggleHideCoolingCard}
            touchFriendly
          />
        )}

        {/* Full Transport Estimator Panel */}
        {analysis.logistics.channels.some((c) => c.status !== 'not_needed') && (
          <section className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-oni-text-strong flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-oni-oxygen shrink-0" />
                  <span className="truncate">配套传输机器预估</span>
                </h3>
                <div className="text-xs font-mono text-oni-text-muted tabular-nums mt-0.5">
                  含传输均 {Math.round(analysis.logistics.totalWithRecAvgConsumedW)}W · 峰{' '}
                  {Math.round(analysis.logistics.totalWithRecPeakConsumedW)}W
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleHideTransportEstimator}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-oni-border bg-oni-bg text-xs text-oni-text-muted shrink-0"
              >
                {hideTransportEstimator ? (
                  <Eye className="w-3.5 h-3.5" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5" />
                )}
                <span>{hideTransportEstimator ? '展开' : '折叠'}</span>
              </button>
            </div>

            {analysis.logistics.hasMissingOrUnderpowered && (
              <div className="rounded-lg border border-oni-power/40 bg-oni-power/10 p-2.5 flex items-center justify-between gap-2">
                <div className="text-xs text-oni-power">
                  缺少配套泵阀/清扫器（预计 +{Math.round(analysis.logistics.missingExtraAvgW)} W）
                </div>
                <button
                  type="button"
                  onClick={onAddMissingLogistics}
                  className="px-2.5 py-1.5 rounded-lg bg-oni-power text-oni-on-accent text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  + 补齐传输
                </button>
              </div>
            )}

            {!hideTransportEstimator && (
              <div className="space-y-2">
                {analysis.logistics.channels
                  .filter((c) => c.status !== 'not_needed')
                  .map((ch) => {
                    const recBld = activeBuildingMap[ch.recommendedBuildingId];
                    const clampedBar = Math.min(100, Math.max(0, ch.estimatedDutyPct));
                    const statusColor =
                      ch.status === 'ok'
                        ? '#00E676'
                        : ch.status === 'underpowered'
                          ? '#FF4B4B'
                          : '#FFD600';
                    const statusText =
                      ch.status === 'ok'
                        ? `已配 ${ch.installedCount} 台`
                        : ch.status === 'underpowered'
                          ? `已配 ${ch.installedCount} 台 (+${ch.missingCount})`
                          : `推荐 ${ch.recommendedCount} 台`;
                    return (
                      <div
                        key={ch.id}
                        className="rounded-lg border border-oni-border bg-oni-bg p-2.5 space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-oni-text-strong">{ch.label}</span>
                          <span
                            className="text-xs font-mono font-semibold"
                            style={{ color: statusColor }}
                          >
                            {statusText}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-xs text-oni-text-muted">
                          <span>
                            推荐 {ch.recommendedCount}× {recBld?.name}
                          </span>
                          <span className="font-mono text-oni-oxygen tabular-nums">
                            {formatRate(
                              ch.flowKgPerCycle,
                              ch.topMaterials[0]?.materialId || 'water',
                              timeUnit,
                            )}
                          </span>
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                            <span className="text-oni-text-muted inline-flex items-center gap-1">
                              <Gauge className="w-3 h-3 text-oni-oxygen" />
                              使用率 {ch.estimatedDutyPct.toFixed(1)}%
                            </span>
                            <span className="text-oni-power">
                              均 {Math.round(ch.avgPowerW)}W / 峰 {Math.round(ch.peakPowerW)}W
                            </span>
                          </div>
                          <div className="h-1.5 rounded bg-oni-border overflow-hidden">
                            <div
                              className="h-full"
                              style={{
                                width: `${clampedBar}%`,
                                backgroundColor:
                                  ch.estimatedDutyPct > 100 ? '#FF4B4B' : '#00D2FF',
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </section>
        )}

        {/* Full I/O Breakdown & Construction BOM */}
        {(analysis.allRows.length > 0 || analysis.bom.length > 0) && (
          <section className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-oni-text-strong flex items-center gap-1.5">
                <Package className="w-4 h-4 text-oni-oxygen" />
                全链路明细与建造清单 (BOM)
              </h3>
              <button
                type="button"
                onClick={onToggleShowFullIoAndBom}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-oni-border bg-oni-bg text-xs text-oni-text-muted shrink-0"
              >
                {showFullIoAndBom ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showFullIoAndBom ? '折叠' : '展开'}</span>
              </button>
            </div>

            {!showFullIoAndBom ? (
              <div className="text-xs text-oni-text-muted">
                含 {analysis.allRows.length} 项全链路物质收支明细、{analysis.bom.length}{' '}
                项建造材料（点击展开或切换「全量明细」查看）
              </div>
            ) : (
              <div className="space-y-3">
                {analysis.allRows.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-oni-text-body">
                      全链路物质收支明细 ({analysis.allRows.length})
                    </div>
                    <div className="divide-y divide-oni-border/60 rounded-lg border border-oni-border bg-oni-bg/50 px-2.5">
                      {analysis.allRows.map((row) => {
                        const tempInfo =
                          showMachineDetails && row.produced > 0 ? formatFlowOutputTemp(row) : null;
                        const dualHint = formatFoodDualHint(
                          row.materialId,
                          Math.abs(row.net) > 1e-4 ? row.net : row.consumed,
                          timeUnit,
                          analysis.sapTreeFoodConsumptions,
                        );
                        return (
                        <div
                          key={row.materialId}
                          className="py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-medium text-oni-text-strong truncate">
                                {MATERIAL_MAP[row.materialId]?.name || row.materialId}
                              </span>
                              {tempInfo && (
                                <span
                                  title={tempInfo.title}
                                  className={`px-1.5 py-0.5 rounded border font-mono text-[11px] leading-none tabular-nums whitespace-nowrap shrink-0 ${tempInfo.badgeClass}`}
                                >
                                  {tempInfo.label}
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-mono text-oni-text-subtle tabular-nums">
                              产 {formatRate(row.produced, row.materialId, timeUnit)} · 耗{' '}
                              {formatRate(row.consumed, row.materialId, timeUnit)}
                            </div>
                            {dualHint && (
                              <div className="text-[11px] font-mono text-oni-text-subtle tabular-nums">
                                {dualHint}
                              </div>
                            )}
                          </div>
                          <span
                            className={`font-mono font-bold tabular-nums shrink-0 ${
                              row.net > 1e-4
                                ? 'text-oni-bio'
                                : row.net < -1e-4
                                  ? 'text-oni-heat'
                                  : 'text-oni-oxygen'
                            }`}
                          >
                            {Math.abs(row.net) <= 1e-4
                              ? '平衡'
                              : formatRate(row.net, row.materialId, timeUnit, true)}
                          </span>
                        </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {analysis.bom.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-semibold text-oni-text-body">
                        建造材料清单 (BOM)
                      </div>
                      <div className="inline-flex rounded-lg border border-oni-border bg-oni-bg p-0.5 text-xs font-mono">
                        {[1.0, 1.2, 1.35].map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => onChangePipeWireFactor(f)}
                            className={`px-2 py-0.5 rounded-md ${
                              pipeWireFactor === f
                                ? 'bg-oni-oxygen/20 text-oni-oxygen font-semibold'
                                : 'text-oni-text-muted'
                            }`}
                          >
                            ×{f}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {analysis.bom.map((item) => (
                        <div
                          key={item.materialId}
                          className="rounded-lg border border-oni-border bg-oni-bg p-2.5 flex items-center gap-2"
                        >
                          <EntityIcon
                            category="material"
                            entityId={item.materialId}
                            iconKey={MATERIAL_MAP[item.materialId]?.iconKey}
                            name={MATERIAL_MAP[item.materialId]?.name || item.materialId}
                            size={28}
                          />
                          <div className="min-w-0">
                            <div className="text-xs text-oni-text-muted truncate">
                              {MATERIAL_MAP[item.materialId]?.name || item.materialId}
                            </div>
                            <div className="text-sm font-mono font-bold text-oni-text-strong tabular-nums">
                              {formatMassShort(item.amountKg)}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    );
  },
);

MobileProductionBalanceTab.displayName = 'MobileProductionBalanceTab';
