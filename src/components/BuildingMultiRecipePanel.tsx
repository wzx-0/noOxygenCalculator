import React from 'react';
import { AlertTriangle, Plus, X } from 'lucide-react';
import { ALL_MATERIAL_MAP, BuildingRecipeGroupInfo } from '../data/activeCatalog';
import type {
  AutoDutyBasis,
  BuildingEntry,
  BuildingRecipe,
  StochasticYieldMode,
  TimeUnit,
} from '../types/oni';
import {
  formatRate,
  normalizeLegacyBuildingEntry,
  resolveBuildingEffectiveRecipe,
} from '../utils/calculations';
import {
  appendBuildingRecipeSlot,
  getBuildingSlots,
  patchBuildingSlot,
  pickSmartNextRecipeId,
  removeBuildingRecipeSlot,
  scaleBuildingCountResolvingOverload,
} from '../utils/recipeGrouping';
import {
  BuildingPowerDutyDetail,
  MAX_UNLIMITED_PHASE_DUTY_PCT,
  clampBuildingDutyPct,
  formatDutyPct,
  isUnlimitedPhaseChangeRecipe,
  resolveEffectiveAutoDutyBasis,
  resolveEffectiveAutoDutyMaterialId,
} from '../utils/workbenchCalc';
import { BuildingFuelSelector } from './BuildingFuelSelector';
import { BuildingRecipeSelector } from './BuildingRecipeSelector';
import { BuildingStagesToggle } from './BuildingStagesToggle';
import { NumericInput } from './NumericInput';
import { ResponsiveSelect } from './ResponsiveSelect';

interface BuildingMultiRecipePanelProps {
  entry: BuildingEntry;
  recipeGroup: BuildingRecipeGroupInfo;
  activeBuildingMap: Record<string, BuildingRecipe>;
  detail?: BuildingPowerDutyDetail;
  availableInputIds?: ReadonlySet<string>;
  timeUnit: TimeUnit;
  stochasticYieldMode: StochasticYieldMode;
  supportMultiplier: number;
  /** Enable per-slot auto-duty (true in Module Workbench, false in Colony Ledger standalone buildings) */
  enableAutoDuty?: boolean;
  mode?: 'desktop' | 'mobile';
  onUpdateEntry: (updater: (cur: BuildingEntry) => BuildingEntry) => void;
}

/**
 * Clean hairline-divided concurrent recipe slot list for a single physical machine
 * running 2+ recipes simultaneously (additive efficiency, shared BOM & peak power,
 * proportional overload capping with one-click count scaling).
 */
export const BuildingMultiRecipePanel: React.FC<BuildingMultiRecipePanelProps> = ({
  entry,
  recipeGroup,
  activeBuildingMap,
  detail,
  availableInputIds,
  timeUnit,
  stochasticYieldMode,
  supportMultiplier,
  enableAutoDuty = true,
  mode = 'desktop',
  onUpdateEntry,
}) => {
  const slots = getBuildingSlots(entry);
  const isMobile = mode === 'mobile';

  // Compute summary overload metrics (fall back to direct manual sum when `detail` is not provided, e.g. Colony Ledger)
  const resolvedSlotRecipes = slots.map((s) => {
    const norm = normalizeLegacyBuildingEntry(s);
    const rawR = activeBuildingMap[norm.buildingId];
    return (rawR && resolveBuildingEffectiveRecipe(rawR, norm, stochasticYieldMode)) || rawR;
  });
  const allUnlimited =
    detail?.isUnlimitedPhaseChange ??
    (resolvedSlotRecipes.length > 0 &&
      resolvedSlotRecipes.every((r) => isUnlimitedPhaseChangeRecipe(r)));
  const manualSumPct = slots.reduce(
    (acc, s, idx) => acc + clampBuildingDutyPct(s.uptimePercent, resolvedSlotRecipes[idx]),
    0,
  );
  const rawTotalDemandPct = detail?.rawTotalDemandPct ?? manualSumPct;
  const effectiveTotalPct =
    detail?.effectiveDutyPct ?? (allUnlimited ? manualSumPct : Math.min(100, manualSumPct));
  const isOverloaded = detail ? detail.overloaded : !allUnlimited && rawTotalDemandPct > 100.5;
  const overloadScale =
    detail?.overloadScale ??
    (!allUnlimited && rawTotalDemandPct > 100 ? 100 / rawTotalDemandPct : 1);
  const recommendedCount =
    detail?.recommendedCount ??
    (isOverloaded
      ? Math.max(entry.count + 1, Math.ceil((entry.count * rawTotalDemandPct) / 100 - 1e-6))
      : entry.count);

  const handleAddSlot = () => {
    const existingIds = slots.map((s) => s.buildingId);
    const nextId = pickSmartNextRecipeId(recipeGroup, existingIds, availableInputIds);
    if (!nextId) return;
    const nextRecipe = activeBuildingMap[nextId];
    const hasSuppliedInput =
      Boolean(availableInputIds && availableInputIds.size > 0 && nextRecipe) &&
      nextRecipe!.inputs.some((i) => availableInputIds!.has(i.materialId));
    const useAuto = enableAutoDuty && hasSuppliedInput;
    const remainingPct = Math.max(10, Math.min(50, Math.round(100 - effectiveTotalPct)));
    const nextBasis = nextRecipe
      ? resolveEffectiveAutoDutyBasis({ autoDutyBasis: undefined }, nextRecipe)
      : null;

    onUpdateEntry((cur) =>
      appendBuildingRecipeSlot(cur, {
        buildingId: nextId,
        uptimePercent: remainingPct,
        autoDutyFromFlow: useAuto,
        autoDutyBasis: nextBasis ?? undefined,
        autoDutyMaterialId: null,
      }),
    );
  };

  return (
    <div className="space-y-2">
      {/* Proportional Overload Cap Alert + One-Click Scale */}
      {isOverloaded && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-oni-heat/45 bg-oni-heat/10 px-2.5 py-1.5 text-xs text-oni-heat">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>
              多配方需求合计{' '}
              <span className="font-mono tabular-nums font-bold">
                {formatDutyPct(rawTotalDemandPct)}%
              </span>{' '}
              超出单台上限，已按{' '}
              <span className="font-mono tabular-nums font-semibold">
                {Math.round(overloadScale * 100)}%
              </span>{' '}
              等比限产至 100%
            </span>
          </span>
          <button
            type="button"
            onClick={() =>
              onUpdateEntry((cur) => scaleBuildingCountResolvingOverload(cur, recommendedCount))
            }
            className={`bg-oni-heat/20 hover:bg-oni-heat/35 text-oni-text-strong font-mono tabular-nums font-semibold transition-colors whitespace-nowrap shrink-0 ${
              isMobile ? 'min-h-[40px] px-3 rounded-lg text-ui' : 'h-7 px-2.5 rounded-md text-xs'
            }`}
          >
            一键补至 {recommendedCount} 台
          </button>
        </div>
      )}

      {/* Per-Slot Cards (crisp subtle surface matching single-recipe body) */}
      <div className="space-y-1.5">
        {slots.map((slot) => {
          const normSlot = normalizeLegacyBuildingEntry(slot);
          const rawSlotRecipe = activeBuildingMap[normSlot.buildingId];
          const slotRecipe =
            (rawSlotRecipe &&
              resolveBuildingEffectiveRecipe(rawSlotRecipe, normSlot, stochasticYieldMode)) ||
            rawSlotRecipe;
          if (!rawSlotRecipe || !slotRecipe) return null;

          const slotDetail = detail?.slotDetails?.find((sd) => sd.slotIndex === slot.index);
          const slotUnlimited = isUnlimitedPhaseChangeRecipe(slotRecipe);
          const slotClampedPct = clampBuildingDutyPct(slot.uptimePercent, slotRecipe);
          const slotRawPct = slotDetail?.rawDemandPct ?? slotClampedPct;
          const slotEffPct = slotDetail?.effectiveDutyPct ?? slotClampedPct * overloadScale;
          const slotAutoActive = Boolean(enableAutoDuty && slotDetail?.autoDutyActive);
          const slotCanAuto =
            enableAutoDuty && (slotRecipe.inputs.length > 0 || slotRecipe.outputs.length > 0);
          const slotBasis = resolveEffectiveAutoDutyBasis(slot, slotRecipe);
          const slotTargetMat = resolveEffectiveAutoDutyMaterialId(slot, slotBasis, slotRecipe);
          const basisMats =
            slotBasis === 'demand'
              ? Array.from(new Set(slotRecipe.outputs.map((o) => o.materialId)))
              : Array.from(new Set(slotRecipe.inputs.map((i) => i.materialId)));

          const slotFlowScale = entry.count * (slotEffPct / 100) * supportMultiplier;
          const slotSubIndent = isMobile ? '' : 'pl-6';

          const slotControls = (
            <div className="flex items-center gap-1.5 shrink-0">
              {slotCanAuto && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateEntry((cur) =>
                      patchBuildingSlot(cur, slot.index, {
                        autoDutyFromFlow: !slot.autoDutyFromFlow,
                        autoDutyBasis:
                          slot.autoDutyBasis ??
                          (slotRecipe.inputs.length > 0 ? 'supply' : 'demand'),
                      }),
                    )
                  }
                  className={`inline-flex items-center justify-center border font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isMobile ? 'h-8 px-2.5 rounded-lg text-xs' : 'h-7 px-2 rounded-md text-xs'
                  } ${
                    slot.autoDutyFromFlow
                      ? 'border-oni-oxygen/70 bg-oni-oxygen/12 text-oni-oxygen'
                      : 'border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-text-strong'
                  }`}
                >
                  {slot.autoDutyFromFlow ? '自动%' : '手动%'}
                </button>
              )}

              {slotAutoActive ? (
                <span
                  className={`inline-flex items-center justify-center border font-mono tabular-nums font-medium whitespace-nowrap ${
                    isMobile ? 'h-8 px-2.5 rounded-lg text-xs' : 'h-7 px-2 rounded-md text-xs'
                  } ${
                    isOverloaded
                      ? 'border-oni-heat/50 bg-oni-heat/10 text-oni-heat'
                      : 'border-oni-oxygen/40 bg-oni-oxygen/10 text-oni-oxygen'
                  }`}
                  title={
                    isOverloaded
                      ? `原始需求 ${formatDutyPct(slotRawPct)}% → 限产后实际 ${formatDutyPct(slotEffPct)}%`
                      : undefined
                  }
                >
                  {formatDutyPct(slotEffPct)}%
                  {isOverloaded && (
                    <span className="text-xs opacity-80">
                      /{formatDutyPct(slotRawPct)}%
                    </span>
                  )}
                </span>
              ) : (
                <div className="inline-flex items-center gap-1">
                  <NumericInput
                    min={0}
                    max={slotUnlimited ? MAX_UNLIMITED_PHASE_DUTY_PCT : 100}
                    step={5}
                    defaultValue={50}
                    allowDecimal
                    value={slot.uptimePercent}
                    onChange={(val) =>
                      onUpdateEntry((cur) =>
                        patchBuildingSlot(cur, slot.index, {
                          autoDutyFromFlow: false,
                          uptimePercent: val,
                        }),
                      )
                    }
                    ariaLabel={`配方 #${slot.index + 1} ${slotUnlimited ? '倍率' : '效率'}`}
                    className={`border border-oni-border bg-oni-surface font-mono text-oni-text-strong tabular-nums ${
                      isMobile
                        ? `${slotUnlimited ? 'w-16' : 'w-14'} h-8 px-2 rounded-lg text-xs text-center`
                        : `${slotUnlimited ? 'w-16' : 'w-14'} h-7 px-2 rounded-md text-xs`
                    }`}
                  />
                  <span className="text-xs text-oni-text-subtle">%</span>
                  {isOverloaded && (
                    <span className="text-xs font-mono tabular-nums text-oni-heat whitespace-nowrap">
                      →{formatDutyPct(slotEffPct)}%
                    </span>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  onUpdateEntry((cur) => removeBuildingRecipeSlot(cur, slot.index))
                }
                aria-label={`移除配方 #${slot.index + 1}`}
                title="移除该条配方"
                className={`inline-flex items-center justify-center text-oni-text-subtle hover:text-oni-heat hover:bg-oni-surface-hover transition-colors ${
                  isMobile ? 'w-8 h-8 rounded-lg' : 'w-7 h-7 rounded-md'
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );

          const recipeSelectorNode = (
            <BuildingRecipeSelector
              recipeGroup={recipeGroup}
              value={slot.buildingId}
              availableInputIds={availableInputIds}
              timeUnit={timeUnit}
              mode={mode}
              compact
              showLabels
              onChange={(nextBuildingId) => {
                const nextRec = activeBuildingMap[nextBuildingId];
                const nextBasis = resolveEffectiveAutoDutyBasis(slot, nextRec);
                const nextMat = resolveEffectiveAutoDutyMaterialId(slot, nextBasis, nextRec);
                onUpdateEntry((cur) =>
                  patchBuildingSlot(cur, slot.index, {
                    buildingId: nextBuildingId,
                    enabledStages: undefined,
                    selectedFuelId: undefined,
                    autoDutyBasis: nextBasis ?? undefined,
                    autoDutyMaterialId: nextMat,
                  }),
                );
              }}
              className="flex-1 min-w-0"
            />
          );

          return (
            <div
              key={slot.slotId}
              className={`rounded-lg border border-oni-border/65 bg-oni-surface-alt/75 ${
                isMobile ? 'p-2.5 space-y-2' : 'rounded-md px-2.5 py-2 space-y-1.5'
              }`}
            >
              {isMobile ? (
                <>
                  {/* Mobile Slot Header Bar: #N on left, Auto/Duty/Remove neatly aligned on right */}
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-oni-border/50">
                    <span className="font-mono text-xs font-semibold text-oni-text-strong tabular-nums">
                      配方 #{slot.index + 1}
                    </span>
                    {slotControls}
                  </div>
                  {/* Mobile Full-Width Product/Input Selectors */}
                  {recipeSelectorNode}
                </>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {/* Desktop Slot Index + Two-Tier Product/Input Selector */}
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
                    <span className="font-mono text-xs font-medium text-oni-text-subtle tabular-nums shrink-0 w-5">
                      #{slot.index + 1}
                    </span>
                    {recipeSelectorNode}
                  </div>
                  {slotControls}
                </div>
              )}

              {/* Unified Per-Slot Auto-Duty Basis Toolbar (matches single-recipe card) */}
              {enableAutoDuty && slot.autoDutyFromFlow && slotCanAuto && slotBasis && (
                <div className={`${slotSubIndent} flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs`}>
                  <span className="text-oni-text-subtle whitespace-nowrap">效率依据</span>
                  <div className="inline-flex rounded-md border border-oni-border bg-oni-surface overflow-hidden">
                    {slotRecipe.inputs.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateEntry((cur) =>
                            patchBuildingSlot(cur, slot.index, {
                              autoDutyBasis: 'supply' as AutoDutyBasis,
                              autoDutyMaterialId: null,
                            }),
                          )
                        }
                        className={`transition-colors whitespace-nowrap ${
                          isMobile ? 'h-8 px-2.5 text-xs' : 'h-6 px-2 text-xs'
                        } ${
                          slotBasis === 'supply'
                            ? 'bg-oni-oxygen/18 text-oni-oxygen font-semibold'
                            : 'text-oni-text-muted hover:text-oni-text-strong'
                        }`}
                      >
                        按输入
                      </button>
                    )}
                    {slotRecipe.outputs.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateEntry((cur) =>
                            patchBuildingSlot(cur, slot.index, {
                              autoDutyBasis: 'demand' as AutoDutyBasis,
                              autoDutyMaterialId: null,
                            }),
                          )
                        }
                        className={`transition-colors whitespace-nowrap ${
                          isMobile ? 'h-8 px-2.5 text-xs' : 'h-6 px-2 text-xs'
                        } ${slotRecipe.inputs.length > 0 ? 'border-l border-oni-border' : ''} ${
                          slotBasis === 'demand'
                            ? 'bg-oni-bio/18 text-oni-bio font-semibold'
                            : 'text-oni-text-muted hover:text-oni-text-strong'
                        }`}
                      >
                        按输出
                      </button>
                    )}
                  </div>
                  {basisMats.length > 1 && (
                    <ResponsiveSelect
                      mode={isMobile ? 'mobile' : 'desktop'}
                      title={`配方 #${slot.index + 1} 自动效率目标物质`}
                      ariaLabel={`配方 #${slot.index + 1} 自动效率目标物质`}
                      value={slotTargetMat || ''}
                      options={[
                        {
                          value: '',
                          label: slotBasis === 'demand' ? '全部输出' : '全部输入',
                        },
                        ...basisMats.map((mId) => ({
                          value: mId,
                          label: `仅「${ALL_MATERIAL_MAP[mId]?.name || mId}」`,
                        })),
                      ]}
                      onChange={(val) =>
                        onUpdateEntry((cur) =>
                          patchBuildingSlot(cur, slot.index, {
                            autoDutyMaterialId: val || null,
                          }),
                        )
                      }
                      className={
                        isMobile
                          ? 'flex-1 min-w-[104px] max-w-full'
                          : 'h-[26px] rounded-md border border-oni-border bg-oni-surface px-2 text-xs text-oni-text-body max-w-[168px]'
                      }
                    />
                  )}
                  {slotDetail?.limitingMaterialId && (
                    <span className="text-oni-text-subtle whitespace-nowrap">
                      锚定「
                      {ALL_MATERIAL_MAP[slotDetail.limitingMaterialId]?.name ||
                        slotDetail.limitingMaterialId}
                      」
                    </span>
                  )}
                </div>
              )}

              {/* Optional Per-Slot Fuel & Stages */}
              {rawSlotRecipe.fuelOptions && rawSlotRecipe.fuelOptions.length > 1 && (
                <div className={slotSubIndent}>
                  <BuildingFuelSelector
                    recipe={rawSlotRecipe}
                    selectedFuelId={slot.selectedFuelId}
                    touchFriendly={isMobile}
                    onChange={(nextFuelId) =>
                      onUpdateEntry((cur) =>
                        patchBuildingSlot(cur, slot.index, { selectedFuelId: nextFuelId }),
                      )
                    }
                  />
                </div>
              )}
              {rawSlotRecipe.stages && rawSlotRecipe.stages.length > 0 && (
                <div className={slotSubIndent}>
                  <BuildingStagesToggle
                    recipe={rawSlotRecipe}
                    enabledStages={slot.enabledStages}
                    touchFriendly={isMobile}
                    compact
                    onChange={(nextStages) =>
                      onUpdateEntry((cur) =>
                        patchBuildingSlot(cur, slot.index, { enabledStages: nextStages }),
                      )
                    }
                  />
                </div>
              )}

              {/* Per-Slot Live Tabular I/O Line */}
              {(slotRecipe.inputs.length > 0 || slotRecipe.outputs.length > 0) && (
                <div
                  className={`${slotSubIndent} pt-1.5 border-t border-oni-border/50 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-mono tabular-nums`}
                >
                  {slotRecipe.inputs.map((inp) => (
                    <span key={`in_${inp.materialId}`} className="text-oni-heat/95">
                      -耗 {ALL_MATERIAL_MAP[inp.materialId]?.name || inp.materialId}{' '}
                      {formatRate(inp.amountPerCycle * slotFlowScale, inp.materialId, timeUnit)}
                    </span>
                  ))}
                  {slotRecipe.outputs.map((out) => (
                    <span key={`out_${out.materialId}`} className="text-oni-bio">
                      +产 {ALL_MATERIAL_MAP[out.materialId]?.name || out.materialId}{' '}
                      {formatRate(out.amountPerCycle * slotFlowScale, out.materialId, timeUnit)}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Compact "+ Add Concurrent Recipe" Action */}
      <div className={isMobile ? 'flex' : 'flex items-center justify-end'}>
        <button
          type="button"
          onClick={handleAddSlot}
          className={`inline-flex items-center justify-center gap-1 border border-dashed border-oni-border-strong bg-oni-surface text-oni-text-muted hover:text-oni-oxygen hover:border-oni-oxygen/60 transition-colors whitespace-nowrap shrink-0 font-medium ${
            isMobile ? 'w-full min-h-[38px] px-3 rounded-lg text-xs' : 'h-7 px-2.5 rounded-md text-xs'
          }`}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>添加同机配方</span>
        </button>
      </div>
    </div>
  );
};
