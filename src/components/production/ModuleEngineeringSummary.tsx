import React from 'react';
import {
  AlertTriangle,
  BookOpen,
  Bug,
  Eye,
  EyeOff,
  Flame,
  Gauge,
  Network,
  Package,
  Plus,
  Truck,
  Zap,
} from 'lucide-react';
import { ALL_MATERIAL_MAP as MATERIAL_MAP } from '../../data/activeCatalog';
import type {
  BuildingRecipe,
  DlcId,
  StochasticYieldMode,
  TimeUnit,
  UserCustomModule,
} from '../../types/oni';
import { formatFoodDualHint, formatMassShort, formatRate } from '../../utils/calculations';
import {
  type PlasmaSmeltPlan,
  type WorkbenchAnalysis,
  computePlasmaSmeltPlan,
  formatFlowOutputTemp,
} from '../../utils/workbenchCalc';
import { CoolingAnalysisCard } from '../CoolingAnalysisCard';
import { EntityIcon } from '../EntityIcon';
import { FoodProcessingPanel } from '../FoodProcessingPanel';
import { SapTreeFoodSummaryCard } from '../SapTreeFoodSummaryCard';

export interface ModuleEngineeringSummaryProps {
  activeModule: UserCustomModule;
  activeDomMeta: { label: string; accent: string };
  activeBuildingMap: Record<string, BuildingRecipe>;
  analysis: WorkbenchAnalysis;
  unitCount: number;
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
  stochasticYieldMode: StochasticYieldMode;
  moduleProducedMaterials: Record<string, number>;
  pipeWireFactor: number;
  onChangePipeWireFactor: (val: number) => void;
  hideCoolingCard: boolean;
  onToggleHideCoolingCard: () => void;
  hideTransportPanel: boolean;
  onToggleHideTransportPanel: () => void;
  showFullIoAndBom: boolean;
  onToggleShowFullIoAndBom: () => void;
  showMachineDetails?: boolean;
  onOpenModuleInGraph: (moduleId: string) => void;
  onOpenTemplatesDrawer: () => void;
  onQuickAddPlantFromFood: (plantId: string, count: number, wild: boolean) => void;
  onChangeCoolingTargetTempC: (tempC: number) => void;
  onAddCoolingTurbines: (targetCount: number, exactCount: number) => void;
  onAddCoolingAquatuners: (targetCount: number, exactCount: number) => void;
  onApplyPlasmaSmelt: (plan: PlasmaSmeltPlan) => void;
  onAddMissingLogistics: () => void;
}

export const ModuleEngineeringSummary: React.FC<ModuleEngineeringSummaryProps> = React.memo(
  ({
    activeModule,
    activeDomMeta,
    activeBuildingMap,
    analysis,
    unitCount,
    enabledDlcs,
    timeUnit,
    stochasticYieldMode,
    moduleProducedMaterials,
    pipeWireFactor,
    onChangePipeWireFactor,
    hideCoolingCard,
    onToggleHideCoolingCard,
    hideTransportPanel,
    onToggleHideTransportPanel,
    showFullIoAndBom,
    onToggleShowFullIoAndBom,
    showMachineDetails = false,
    onOpenModuleInGraph,
    onOpenTemplatesDrawer,
    onQuickAddPlantFromFood,
    onChangeCoolingTargetTempC,
    onAddCoolingTurbines,
    onAddCoolingAquatuners,
    onApplyPlasmaSmelt,
    onAddMissingLogistics,
  }) => {
    const plasmaSmeltPlan = computePlasmaSmeltPlan(analysis, enabledDlcs);
    const basicDupesFed =
      ((moduleProducedMaterials.meat || 0) * 2000 +
        (moduleProducedMaterials.pacu_fillet || 0) * 1600 +
        (moduleProducedMaterials.shellfish_meat || 0) * 1600 +
        (moduleProducedMaterials.prehistoric_pacu_fillet || 0) * ((4 * 2800) / 6) +
        (moduleProducedMaterials.tough_meat || 0) * ((3.2 * 5000) / 6) +
        (moduleProducedMaterials.squid_meat || 0) * 800 +
        (moduleProducedMaterials.raw_egg || 0) * 1600 +
        (moduleProducedMaterials.omelette || 0) * 2800) /
      1000;

    return (
      <div className="xl:col-span-5 space-y-4">
        {/* Active Module Summary Header: Power Envelope + Wire Tier + Heat */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-lg border border-oni-border bg-oni-surface p-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-oni-text-muted">
              <span>模块平均净电力与耗电范围</span>
              <Zap className="w-3.5 h-3.5 text-oni-power" />
            </div>
            <div
              className={`text-2xl font-mono font-bold tabular-nums ${
                analysis.netPowerW >= 0 ? 'text-oni-power' : 'text-oni-heat'
              }`}
            >
              {analysis.netPowerW >= 0 ? '+' : ''}
              {Math.round(analysis.netPowerW).toLocaleString('en-US')} W
              <span className="text-xs font-normal text-oni-text-muted ml-1.5">均值</span>
            </div>
            <div className="text-xs font-mono text-oni-text-body tabular-nums">
              耗电范围：<strong className="text-oni-text-strong">{Math.round(analysis.powerConsumedMinW)}</strong> ~{' '}
              <strong className="text-oni-power">{Math.round(analysis.powerConsumedW)}</strong> (均) ~{' '}
              <strong className="text-oni-heat">{Math.round(analysis.powerConsumedPeakW)} W</strong> (峰值)
            </div>
            <div className="text-xs font-mono text-oni-text-subtle tabular-nums flex flex-wrap items-center gap-x-2">
              <span>发电 {Math.round(analysis.powerProducedW)} W</span>
              <span>·</span>
              <span style={{ color: analysis.wireTier.color }}>
                建议：{analysis.wireTier.label}
              </span>
              {analysis.potentialTurbineW > 5 && (
                <span>· 泉热潜能 +{Math.round(analysis.potentialTurbineW)}W</span>
              )}
            </div>
            {analysis.wireTier.needTransformerHint && (
              <div className="text-xs text-oni-power flex items-center gap-1 pt-0.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>峰值超 2kW 但均耗较低，建议加变压器分路或错峰定时避免烧线</span>
              </div>
            )}
          </div>

          <div className="rounded-lg border border-oni-border bg-oni-surface p-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-oni-text-muted">
              <span>模块净热量（含泵/清扫与间歇泉）</span>
              <Flame className="w-3.5 h-3.5 text-oni-heat" />
            </div>
            <div className="text-2xl font-mono font-bold tabular-nums text-oni-text-strong">
              {analysis.netHeatKdtu >= 0 ? '+' : ''}
              {analysis.netHeatKdtu.toFixed(1)}
              <span className="text-xs font-normal text-oni-text-muted ml-1.5">kDTU/s</span>
            </div>
            <div className="text-xs text-oni-text-subtle">
              <span style={{ color: activeDomMeta.accent }}>{activeDomMeta.label}</span> · 1台水冷机删热 585 kDTU/s
            </div>
            {analysis.netHeatKdtu > 10 && (
              <div className="text-xs font-mono text-oni-text-muted tabular-nums">
                预估配套水冷机使用率：
                <strong className="text-oni-oxygen ml-1">
                  {Math.min(100, (analysis.netHeatKdtu / 585.06) * 100).toFixed(1)}%
                </strong>{' '}
                (均耗 {Math.round(Math.min(1, analysis.netHeatKdtu / 585.06) * 1200)} W)
              </div>
            )}
            {analysis.coolingAnalysis.totalHeatKdtu > 1 && (
              <div className="text-xs font-mono text-oni-heat tabular-nums">
                高温出料降温至 {analysis.coolingAnalysis.targetTempC}°C：
                <strong className="ml-1">{analysis.coolingAnalysis.totalHeatKdtu.toFixed(1)} kDTU/s</strong>
                {analysis.coolingAnalysis.recommendedTurbines > 0
                  ? ` · 建议 ${analysis.coolingAnalysis.recommendedTurbines} 台蒸汽机`
                  : ''}
              </div>
            )}
          </div>
        </div>

        {(analysis.solverDiagnostics.damped || !analysis.solverDiagnostics.converged) && (
          <div className="rounded-lg border border-oni-power/40 bg-oni-power/10 px-3.5 py-2 text-xs text-oni-power flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>
                {!analysis.solverDiagnostics.converged
                  ? `多级闭环自动使用率在 ${analysis.solverDiagnostics.iterations} 轮后仍存在 ${analysis.solverDiagnostics.maxResidualPct.toFixed(2)}% 残差，建议锁定其中 1 台机器为固定稼动率。`
                  : `检测到双向闭环震荡（${analysis.solverDiagnostics.oscillatingSlotKeys.length} 个槽位），已自动启用阻尼收敛（${analysis.solverDiagnostics.iterations} 轮，残差 ${analysis.solverDiagnostics.maxResidualPct.toFixed(2)}%）。`}
              </span>
            </span>
          </div>
        )}

        {unitCount === 0 ? (
          <section className="rounded-md border border-dashed border-oni-border bg-oni-surface/40 p-10 text-center space-y-3">
            <div className="text-sm font-semibold text-oni-text-strong">
              这是一个空白自定义模块，完全由你自由搭建
            </div>
            <p className="text-xs text-oni-text-muted max-w-md mx-auto leading-relaxed">
              在左侧添加任意机器、热力相变/裂解工艺、小动物、植物或地热调谐间歇泉，或者点击「在关系导图中编辑」从全 Wiki 导图里直接双击挑选节点加入。
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => onOpenModuleInGraph(activeModule.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-oni-bio text-oni-on-accent text-xs font-bold"
              >
                <Network className="w-3.5 h-3.5" />
                去关系导图点选节点搭模块
              </button>
              <button
                type="button"
                onClick={onOpenTemplatesDrawer}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-oni-border bg-oni-bg text-oni-text-body hover:text-oni-text-strong text-xs"
              >
                <BookOpen className="w-3.5 h-3.5" />
                或从参考模板复制起步
              </button>
            </div>
          </section>
        ) : (
          <>
            {/* PRIORITY 1: Net Inputs vs Net Outputs + Internal Flows */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-lg border border-oni-heat/30 bg-oni-surface p-3.5">
                <div className="text-ui font-semibold text-oni-heat mb-2.5">
                  需要外部输入的原料 ({analysis.netInputs.length})
                </div>
                {analysis.netInputs.length === 0 ? (
                  <div className="text-xs text-oni-bio">零外部原料输入（完全自给）</div>
                ) : (
                  <div className="space-y-1.5 font-mono text-xs tabular-nums">
                    {analysis.netInputs.map((f) => {
                      const dualHint = formatFoodDualHint(
                        f.materialId,
                        f.net,
                        timeUnit,
                        analysis.sapTreeFoodConsumptions,
                      );
                      return (
                        <div key={f.materialId} className="space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-2 min-w-0 font-sans text-ui text-oni-text-body">
                              <EntityIcon
                                category="material"
                                entityId={f.materialId}
                                name={MATERIAL_MAP[f.materialId]?.name || f.materialId}
                                size={24}
                              />
                              <span className="truncate">
                                {MATERIAL_MAP[f.materialId]?.name || f.materialId}
                              </span>
                            </span>
                            <span className="text-oni-heat shrink-0">
                              {formatRate(f.net, f.materialId, timeUnit, true)}
                            </span>
                          </div>
                          {dualHint && (
                            <div className="pl-8 text-[11px] font-mono tabular-nums text-oni-text-subtle">
                              {dualHint}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-oni-bio/30 bg-oni-surface p-3.5">
                <div className="text-ui font-semibold text-oni-bio mb-2.5">
                  模块最终净产出 ({analysis.netOutputs.length})
                </div>
                {analysis.netOutputs.length === 0 ? (
                  <div className="text-xs text-oni-text-subtle">暂无净盈余产出</div>
                ) : (
                  <div className="space-y-1.5 font-mono text-xs tabular-nums">
                    {analysis.netOutputs.map((f) => {
                      const tempInfo = showMachineDetails ? formatFlowOutputTemp(f) : null;
                      return (
                      <div key={f.materialId} className="space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 min-w-0 font-sans text-ui text-oni-text-body">
                            <EntityIcon
                              category="material"
                              entityId={f.materialId}
                              name={MATERIAL_MAP[f.materialId]?.name || f.materialId}
                              size={24}
                            />
                            <span className="truncate">
                              {MATERIAL_MAP[f.materialId]?.name || f.materialId}
                            </span>
                            {tempInfo && (
                              <span
                                title={tempInfo.title}
                                className={`px-1.5 py-0.5 rounded border font-mono text-[11px] leading-none tabular-nums whitespace-nowrap shrink-0 ${tempInfo.badgeClass}`}
                              >
                                {tempInfo.label}
                              </span>
                            )}
                          </span>
                          <span className="text-oni-bio shrink-0">
                            {formatRate(f.net, f.materialId, timeUnit, true)}
                          </span>
                        </div>
                        {f.hasStochasticSource &&
                          f.minProduced !== undefined &&
                          f.maxProduced !== undefined && (
                            <div className="pl-8 text-xs font-mono tabular-nums text-oni-text-subtle">
                              区间 {formatRate(f.minProduced, f.materialId, timeUnit)} ~{' '}
                              {formatRate(f.maxProduced, f.materialId, timeUnit)}
                              {f.expectedProduced !== undefined &&
                                stochasticYieldMode !== 'expected' && (
                                  <span>
                                    {' '}
                                    · 期望 {formatRate(f.expectedProduced, f.materialId, timeUnit)}
                                  </span>
                                )}
                            </div>
                          )}
                        {(() => {
                          const dualHint = formatFoodDualHint(
                            f.materialId,
                            f.net,
                            timeUnit,
                            analysis.sapTreeFoodConsumptions,
                          );
                          return dualHint ? (
                            <div className="pl-8 text-[11px] font-mono tabular-nums text-oni-text-subtle">
                              {dualHint}
                            </div>
                          ) : null;
                        })()}
                      </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {analysis.sapTreeFoodConsumptions.length > 0 && (
              <SapTreeFoodSummaryCard
                rows={analysis.sapTreeFoodConsumptions}
                timeUnit={timeUnit}
              />
            )}

            {(analysis.internalFlows.length > 0 ||
              analysis.liveGrazingLoops.length > 0 ||
              analysis.livePredationLoops.length > 0) && (
              <div className="rounded-lg border border-oni-oxygen/30 bg-oni-surface p-3.5 space-y-2">
                <div className="text-ui font-semibold text-oni-oxygen">
                  模块内部自循环 / 动植物生态流转 (
                  {analysis.internalFlows.length +
                    analysis.liveGrazingLoops.length +
                    analysis.livePredationLoops.length}
                  )
                </div>
                {analysis.internalFlows.length > 0 && (
                  <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs font-mono tabular-nums">
                    {analysis.internalFlows.map((f) => {
                      const kindTag =
                        f.loopKind === 'eat_harvest'
                          ? { label: '吃产出', cls: 'text-oni-bio' }
                          : f.loopKind === 'fertilize_plant'
                            ? { label: '排泄供植', cls: 'text-oni-mod' }
                            : { label: '闭环', cls: 'text-oni-oxygen' };
                      const tempInfo = showMachineDetails ? formatFlowOutputTemp(f) : null;
                      return (
                        <span key={f.materialId} className="inline-flex items-center gap-1.5 text-oni-text-muted">
                          <EntityIcon
                            category="material"
                            entityId={f.materialId}
                            name={MATERIAL_MAP[f.materialId]?.name || f.materialId}
                            size={24}
                          />
                          <span className={`font-sans font-semibold ${kindTag.cls}`}>
                            {kindTag.label} ·
                          </span>
                          <span className="font-sans text-oni-text-body">
                            {MATERIAL_MAP[f.materialId]?.name || f.materialId}
                          </span>
                          {tempInfo && (
                            <span
                              title={tempInfo.title}
                              className={`px-1.5 py-0.5 rounded border font-mono text-[11px] leading-none tabular-nums whitespace-nowrap shrink-0 ${tempInfo.badgeClass}`}
                            >
                              {tempInfo.label}
                            </span>
                          )}
                          <strong className="text-oni-oxygen">
                            ⇄ {formatRate(f.internalUsed, f.materialId, timeUnit)}
                          </strong>
                          {f.loopNote && (
                            <span className="font-sans text-xs text-oni-text-subtle">
                              ({f.loopNote})
                            </span>
                          )}
                        </span>
                      );
                    })}
                  </div>
                )}
                {analysis.liveGrazingLoops.length > 0 && (
                  <div className="pt-2 border-t border-oni-border/60 space-y-1 text-xs">
                    {analysis.liveGrazingLoops.map((g, idx) => (
                      <div
                        key={`${g.critterId}-${g.plantId}-${idx}`}
                        className="flex flex-wrap items-center gap-x-2 text-oni-text-body"
                      >
                        <span className="font-semibold text-oni-power">啃成熟度 ·</span>
                        <span>
                          {g.critterName} ×{g.critterCount} 直接啃食活体「{g.plantName}」(
                          {g.wildMode ? '野生' : '培育'})
                        </span>
                        <span
                          className={`font-mono tabular-nums ${
                            g.satisfied ? 'text-oni-bio' : 'text-oni-heat'
                          }`}
                        >
                          已配 {g.installedPlants} / 需 {g.requiredPlants} 株
                          {g.satisfied
                            ? ' (已满足)'
                            : ` (差 ${Math.max(0, g.requiredPlants - g.installedPlants)} 株)`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {analysis.livePredationLoops.length > 0 && (
                  <div className="pt-2 border-t border-oni-border/60 space-y-1 text-xs">
                    {analysis.livePredationLoops.map((lp, idx) => (
                      <div
                        key={`${lp.predatorUid}-${lp.preferredPreyCritterId}-${idx}`}
                        className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-oni-text-body"
                      >
                        <span className="font-semibold text-oni-heat">活体捕食 ·</span>
                        <span>
                          {lp.predatorName} ×{lp.predatorCount}
                          {lp.predatorDietShare < 0.999 && (
                            <span className="text-oni-text-subtle ml-1">
                              ({Math.round(lp.predatorDietShare * 100)}% 食谱占比)
                            </span>
                          )}{' '}
                          捕食活体「{lp.preferredPreyName}」
                        </span>
                        <span
                          className={`font-mono tabular-nums ${
                            lp.satisfied ? 'text-oni-bio' : 'text-oni-heat'
                          }`}
                        >
                          已供 {lp.suppliedHeadsPerCycle.toFixed(2)} / 需{' '}
                          {lp.requiredHeadsPerCycle.toFixed(2)} 只/周期
                          {lp.satisfied
                            ? ' (已闭环)'
                            : ` (缺 ${lp.deficitHeadsPerCycle.toFixed(2)} 只/c · 建议补 +${lp.suggestedExtraBreeders} 只${lp.preferredPreyName})`}
                        </span>
                        {lp.eggBufferCount > 0.05 && (
                          <span className="text-oni-text-subtle font-mono tabular-nums">
                            · 孵化区在孵约 {lp.eggBufferCount.toFixed(1)} 枚蛋
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* PRIORITY 2: Critter Summary & Food Processing */}
            {(analysis.critterSummary.totalCritters > 0 || activeModule.plants.length > 0) && (
              <div className="space-y-3">
                {analysis.critterSummary.totalCritters > 0 && (
                  <div className="rounded-lg border border-oni-border bg-oni-surface px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <Bug className="w-4 h-4 text-oni-bio shrink-0" />
                      <span className="text-ui font-semibold text-oni-text-strong">
                        模块养殖空间与蛋肉汇总
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums text-xs text-oni-text-muted">
                      <span>
                        总空间 <strong className="text-oni-oxygen">{analysis.critterSummary.totalTilesNeeded}</strong> 格 ({analysis.critterSummary.totalStables96} 间96格畜舍)
                      </span>
                      <span>
                        总产蛋 <strong className="text-oni-power">{analysis.critterSummary.totalEggsPerCycle.toFixed(2)}</strong> 枚/周期
                      </span>
                      {basicDupesFed > 0.001 && (
                        <span>
                          基础可供给 <strong className="text-oni-bio">{basicDupesFed.toFixed(1)}</strong> 人
                        </span>
                      )}
                      {analysis.critterSummary.eggShellKgPerCycle > 0 && (
                        <span>
                          蛋壳 <strong className="text-oni-text">{analysis.critterSummary.eggShellKgPerCycle.toFixed(2)}</strong> kg/周期
                        </span>
                      )}
                    </div>
                  </div>
                )}

                <FoodProcessingPanel
                  enabledDlcs={enabledDlcs}
                  availableMaterials={moduleProducedMaterials}
                  onQuickAddPlant={onQuickAddPlantFromFood}
                  contextLabel={activeModule.name}
                />
              </div>
            )}

            {/* High-Temperature Output & Steam Chamber Cooling Analysis Card */}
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
              />
            )}

            {/* OPTIONAL: Logistics & Utility Auto-Estimator Panel */}
            {analysis.logistics.channels.some((c) => c.status !== 'not_needed') && (
              <section className="rounded-lg border border-oni-border bg-oni-surface p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Truck className="w-4 h-4 text-oni-oxygen shrink-0" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-ui font-semibold text-oni-text-strong">
                          配套传输机器预估（气泵/水泵/清扫器）
                        </h3>
                        {hideTransportPanel && (
                          <span className="text-xs font-mono tabular-nums text-oni-text-muted">
                            · 含传输均 {Math.round(analysis.logistics.totalWithRecAvgConsumedW)}W / 峰 {Math.round(analysis.logistics.totalWithRecPeakConsumedW)}W
                          </span>
                        )}
                      </div>
                      {!hideTransportPanel && (
                        <p className="text-xs text-oni-text-muted font-mono tabular-nums">
                          总传输：气 {formatRate(analysis.logistics.gasFlowKgPerCycle, 'oxygen', timeUnit)} · 液{' '}
                          {formatRate(analysis.logistics.liquidFlowKgPerCycle, 'water', timeUnit)} · 固{' '}
                          {formatRate(analysis.logistics.solidTotalKgPerCycle, 'coal', timeUnit)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!hideTransportPanel && analysis.logistics.hasMissingOrUnderpowered && (
                      <button
                        type="button"
                        onClick={onAddMissingLogistics}
                        className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md bg-oni-oxygen hover:bg-oni-oxygen-hover text-xs font-semibold text-oni-on-accent transition-colors whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        补齐推荐传输
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onToggleHideTransportPanel}
                      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-oni-border bg-oni-bg text-xs text-oni-text-muted hover:text-oni-text-strong transition-colors whitespace-nowrap shrink-0"
                    >
                      {hideTransportPanel ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{hideTransportPanel ? '展开' : '收起'}</span>
                    </button>
                  </div>
                </div>

                {!hideTransportPanel && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                                ? `已配 ${ch.installedCount} 台 · 运力不足 (+${ch.missingCount})`
                                : `未配 · 推荐 ${ch.recommendedCount} 台`;
                          return (
                            <div
                              key={ch.id}
                              className="rounded-md border border-oni-border bg-oni-bg p-3 space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-semibold text-oni-text-strong">{ch.label}</span>
                                <span
                                  className="text-xs font-mono font-semibold"
                                  style={{ color: statusColor }}
                                >
                                  {statusText}
                                </span>
                              </div>

                              <div className="text-xs text-oni-text-muted flex flex-wrap items-center justify-between gap-1">
                                <span>
                                  推荐：<strong className="text-oni-text-strong">{ch.recommendedCount}× {recBld?.name}</strong>
                                </span>
                                <span className="font-mono text-oni-oxygen tabular-nums">
                                  流量 {formatRate(ch.flowKgPerCycle, ch.topMaterials[0]?.materialId || 'water', timeUnit)}
                                </span>
                              </div>

                              <div className="space-y-1">
                                <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                                  <span className="text-oni-text-muted inline-flex items-center gap-1">
                                    <Gauge className="w-3.5 h-3.5 text-oni-oxygen" />
                                    预估使用率：
                                    <strong
                                      className={
                                        ch.estimatedDutyPct > 100
                                          ? 'text-oni-heat'
                                          : 'text-oni-text-strong'
                                      }
                                    >
                                      {ch.estimatedDutyPct.toFixed(1)}%
                                    </strong>
                                  </span>
                                  <span className="text-oni-text-subtle">
                                    波动 {ch.dutyRangePct[0]}%~{ch.dutyRangePct[1]}%
                                  </span>
                                </div>
                                <div className="h-1.5 rounded bg-oni-border overflow-hidden">
                                  <div
                                    className="h-full transition-all"
                                    style={{
                                      width: `${clampedBar}%`,
                                      backgroundColor:
                                        ch.estimatedDutyPct > 100 ? '#FF4B4B' : '#00D2FF',
                                    }}
                                  />
                                </div>
                              </div>

                              <div className="flex items-center justify-between text-xs font-mono tabular-nums pt-0.5">
                                <span className="text-oni-power">
                                  均耗 {Math.round(ch.avgPowerW)} W
                                </span>
                                <span className="text-oni-text-muted">
                                  范围 0 ~ {Math.round(ch.peakPowerW)} W
                                </span>
                              </div>

                              {ch.topMaterials.length > 0 && (
                                <div className="text-xs text-oni-text-subtle truncate">
                                  主要介质：
                                  {ch.topMaterials
                                    .map((tm) => MATERIAL_MAP[tm.materialId]?.name || tm.materialId)
                                    .join('、')}
                                </div>
                              )}
                            </div>
                          );
                        })}
                    </div>

                    {analysis.logistics.hasMissingOrUnderpowered && (
                      <div className="rounded-md border border-oni-power/30 bg-oni-power/8 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
                        <span className="text-oni-power">
                          若补齐全部推荐传输：额外均耗 +{Math.round(analysis.logistics.missingExtraAvgW)} W · 额外峰值 +
                          {Math.round(analysis.logistics.missingExtraPeakW)} W
                        </span>
                        <span className="text-oni-text-strong">
                          含传输总耗电：均 {Math.round(analysis.logistics.totalWithRecAvgConsumedW)} W / 峰{' '}
                          {Math.round(analysis.logistics.totalWithRecPeakConsumedW)} W
                        </span>
                      </div>
                    )}
                  </>
                )}
              </section>
            )}

            {/* OPTIONAL: Full I/O Material Table & Construction BOM */}
            <section className="rounded-lg border border-oni-border bg-oni-surface overflow-hidden">
              <div className="px-4 py-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Package className="w-4 h-4 text-oni-oxygen shrink-0" />
                  <h3 className="text-ui font-semibold text-oni-text-strong">
                    全链路明细表 ({analysis.allRows.length}种) 与 建造清单 BOM ({analysis.bom.length}项)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={onToggleShowFullIoAndBom}
                  className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-oni-border bg-oni-bg text-xs text-oni-text-muted hover:text-oni-text-strong transition-colors whitespace-nowrap shrink-0"
                >
                  {showFullIoAndBom ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showFullIoAndBom ? '收起' : '展开'}</span>
                </button>
              </div>

              {showFullIoAndBom && (
                <div className="border-t border-oni-border divide-y divide-oni-border">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-oni-border bg-oni-surface-alt text-xs font-medium text-oni-text-muted">
                          <th className="py-2 px-3">物质</th>
                          <th className="py-2 px-2.5 text-right">总消耗</th>
                          <th className="py-2 px-2.5 text-right">总产出</th>
                          <th className="py-2 px-3 text-right">净流量</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-oni-border/70 font-mono tabular-nums">
                        {analysis.allRows.map((r) => {
                          const tempInfo =
                            showMachineDetails && r.produced > 0 ? formatFlowOutputTemp(r) : null;
                          const consumedDual =
                            r.consumed > 0
                              ? formatFoodDualHint(
                                  r.materialId,
                                  r.consumed,
                                  timeUnit,
                                  analysis.sapTreeFoodConsumptions,
                                )
                              : null;
                          const netDual =
                            Math.abs(r.net) > 0.001
                              ? formatFoodDualHint(
                                  r.materialId,
                                  r.net,
                                  timeUnit,
                                  analysis.sapTreeFoodConsumptions,
                                )
                              : null;
                          return (
                          <tr key={r.materialId} className="hover:bg-oni-surface-hover">
                            <td className="py-1.5 px-3 font-sans text-xs font-medium text-oni-text-strong">
                              <div className="flex items-center gap-2">
                                <EntityIcon
                                  category="material"
                                  entityId={r.materialId}
                                  name={MATERIAL_MAP[r.materialId]?.name || r.materialId}
                                  size={20}
                                />
                                <span className="truncate">{MATERIAL_MAP[r.materialId]?.name || r.materialId}</span>
                                {tempInfo && (
                                  <span
                                    title={tempInfo.title}
                                    className={`px-1.5 py-0.5 rounded border font-mono text-[11px] leading-none tabular-nums whitespace-nowrap shrink-0 ${tempInfo.badgeClass}`}
                                  >
                                    {tempInfo.label}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-1.5 px-2.5 text-right text-oni-text-body whitespace-nowrap">
                              <div>{r.consumed > 0 ? formatRate(r.consumed, r.materialId, timeUnit) : '—'}</div>
                              {consumedDual && (
                                <div className="text-[11px] text-oni-text-subtle">{consumedDual}</div>
                              )}
                            </td>
                            <td className="py-1.5 px-2.5 text-right text-oni-bio whitespace-nowrap">
                              {r.produced > 0 ? formatRate(r.produced, r.materialId, timeUnit) : '—'}
                            </td>
                            <td
                              className={`py-1.5 px-3 text-right font-semibold whitespace-nowrap ${
                                r.net < -0.001
                                  ? 'text-oni-heat'
                                  : r.net > 0.001
                                    ? 'text-oni-bio'
                                    : 'text-oni-text-muted'
                              }`}
                            >
                              <div>{formatRate(r.net, r.materialId, timeUnit, true)}</div>
                              {netDual && (
                                <div className="text-[11px] font-normal text-oni-text-subtle">{netDual}</div>
                              )}
                            </td>
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {analysis.bom.length > 0 && (
                    <div className="p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <h4 className="text-ui font-semibold text-oni-text-strong">建造材料总清单 (BOM)</h4>
                        {activeModule.extraBom.length > 0 && (
                          <div className="flex items-center gap-2 text-xs">
                            <span className="text-oni-text-muted">管线冗余</span>
                            <select
                              value={pipeWireFactor}
                              onChange={(e) => onChangePipeWireFactor(Number(e.target.value))}
                              className="h-7 rounded-md border border-oni-border bg-oni-bg px-2 font-mono text-xs text-oni-text-strong"
                            >
                              <option value={0.5}>0.5×</option>
                              <option value={1}>1.0×</option>
                              <option value={1.5}>1.5×</option>
                            </select>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {analysis.bom.map((b) => {
                          const mat = MATERIAL_MAP[b.materialId];
                          const isUnit = mat?.unitType === 'unit';
                          return (
                            <div
                              key={b.materialId}
                              className="rounded-md border border-oni-border bg-oni-bg px-2.5 py-2"
                            >
                              <div className="text-xs text-oni-text-muted truncate">
                                {mat?.name || b.materialId}
                              </div>
                              <div className="mt-0.5 font-mono text-ui font-semibold text-oni-text-strong tabular-nums">
                                {isUnit ? `${Math.ceil(b.amountKg)} 个` : formatMassShort(b.amountKg)}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    );
  },
);

ModuleEngineeringSummary.displayName = 'ModuleEngineeringSummary';
