import React from 'react';
import { Check } from 'lucide-react';
import { ALL_MATERIAL_MAP } from '../data/activeCatalog';
import type {
  AutoDutyBasis,
  BuildingEntry,
  BuildingRecipe,
  BuildingStageRuntimeConfig,
  BuildingStageSpec,
} from '../types/oni';
import {
  resolveBuildingStageConfigs,
  resolveEnabledStageIds,
  toggleBuildingStageId,
} from '../utils/calculations';
import type { BuildingSlotDutyDetail } from '../utils/workbench/types';
import { NumericInput } from './NumericInput';
import { ResponsiveSelect } from './ResponsiveSelect';

interface BuildingStagesToggleProps {
  recipe: BuildingRecipe;
  enabledStages?: string[];
  onChange: (nextEnabledStages: string[]) => void;
  /** Optional full entry for parallel per-stage uptime/auto-duty mode */
  entry?: Pick<
    BuildingEntry,
    | 'enabledStages'
    | 'stageConfigs'
    | 'uptimePercent'
    | 'autoDutyFromFlow'
    | 'autoDutyBasis'
    | 'autoDutyMaterialId'
  >;
  /** Optional resolved per-stage solver details from Workbench Stage 3 */
  slotDetails?: BuildingSlotDutyDetail[];
  /** Optional overall machine efficiency = max(enabled stage duties) */
  overallEffectiveDutyPct?: number;
  /** Enable per-stage auto-duty solver controls (disable in standalone Colony Ledger which has no solver) */
  enableAutoDuty?: boolean;
  /** When provided, upgrades UI to full parallel per-stage 0-100% / auto controls */
  onChangeStageConfigs?: (
    nextStageConfigs: Record<string, BuildingStageRuntimeConfig>,
    nextEnabledStages: string[],
  ) => void;
  compact?: boolean;
  touchFriendly?: boolean;
}

function fmtDuty(val: number): string {
  if (!Number.isFinite(val)) return '0';
  if (Math.abs(val - Math.round(val)) < 0.05) return String(Math.round(val));
  return val.toFixed(1);
}

function getDefaultStageBasis(st: BuildingStageSpec): AutoDutyBasis {
  return st.inputs.length > 0 ? 'supply' : 'demand';
}

/**
 * Per-card stage controls for parallel multi-stage buildings
 * (e.g., Multi-Stage Raw Gas / Crude Oil Refineries, Algae/Slime/Coral cultivators with built-in filters).
 * Supports both simple toggle chips (legacy) and independent per-stage 0–100% / auto-duty rows
 * where overall physical machine duty = max(enabled stages).
 */
export const BuildingStagesToggle: React.FC<BuildingStagesToggleProps> = ({
  recipe,
  enabledStages,
  onChange,
  entry,
  slotDetails,
  overallEffectiveDutyPct,
  enableAutoDuty = true,
  onChangeStageConfigs,
  compact = false,
  touchFriendly = false,
}) => {
  if (!recipe.stages || recipe.stages.length === 0) return null;

  // Upgraded parallel per-stage controls (0-100% manual or auto-duty per stage, overall = max)
  if (onChangeStageConfigs) {
    const configs = resolveBuildingStageConfigs(recipe, entry ?? { enabledStages, uptimePercent: 100 });
    const detailByStageId = new Map<string, BuildingSlotDutyDetail>();
    for (const sd of slotDetails || []) {
      if (sd.stageId) detailByStageId.set(sd.stageId, sd);
    }

    const emitUpdate = (
      stageId: string,
      patch: Partial<BuildingStageRuntimeConfig>,
    ) => {
      const next: Record<string, BuildingStageRuntimeConfig> = { ...configs };
      const cur = next[stageId] || {
        enabled: true,
        uptimePercent: 100,
        autoDutyFromFlow: false,
      };
      next[stageId] = { ...cur, ...patch };
      const nextEnabled = (recipe.stages || [])
        .filter((s) => next[s.id]?.enabled)
        .map((s) => s.id);
      onChangeStageConfigs(next, nextEnabled);
    };

    const computedMaxPct =
      overallEffectiveDutyPct !== undefined
        ? overallEffectiveDutyPct
        : Math.max(
            0,
            ...(recipe.stages || []).map((st) => {
              const cfg = configs[st.id];
              if (!cfg?.enabled) return 0;
              const sd = detailByStageId.get(st.id);
              return sd ? sd.effectiveDutyPct : cfg.uptimePercent;
            }),
          );
    const anyOverloaded = (slotDetails || []).some(
      (sd) => sd.isParallelStage && sd.rawDemandPct > 100.5,
    );

    return (
      <div
        className={`space-y-1.5 ${
          compact ? '' : 'mt-2 pt-2 border-t border-oni-border/60'
        }`}
        data-testid="parallel-stages-panel"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-oni-text-subtle">
            {enableAutoDuty
              ? '并行多阶段（各阶段独立 0–100% / 自动）'
              : '并行多阶段（各阶段独立 0–100%）'}
          </span>
          <span
            data-testid="parallel-stages-max-duty"
            title="游戏内任一阶段启用时整机按铭牌满载功率运行，平均功耗与发热按各启用阶段最大效率折算"
            className={`inline-flex items-center px-1.5 py-0.5 rounded font-mono text-[11px] font-semibold tabular-nums ${
              anyOverloaded
                ? 'bg-oni-heat/15 text-oni-heat'
                : 'bg-oni-bio/12 text-oni-bio'
            }`}
          >
            整机效率(取最大) {fmtDuty(computedMaxPct)}%
          </span>
        </div>

        <div className="space-y-1">
          {recipe.stages.map((st) => {
            const cfg = configs[st.id] || {
              enabled: st.defaultEnabled !== false,
              uptimePercent: 100,
              autoDutyFromFlow: false,
            };
            const sd = detailByStageId.get(st.id);
            const active = cfg.enabled;
            const isAuto = enableAutoDuty && Boolean(cfg.autoDutyFromFlow);
            const basis: AutoDutyBasis = cfg.autoDutyBasis || getDefaultStageBasis(st);
            const canSwitchBasis = st.inputs.length > 0 && st.outputs.length > 0;
            const candidateMats = basis === 'supply' ? st.inputs : st.outputs;
            const label = st.shortLabel || st.name;
            const limMatName = sd?.limitingMaterialId
              ? ALL_MATERIAL_MAP[sd.limitingMaterialId]?.name || sd.limitingMaterialId
              : null;
            const stageOverloaded = Boolean(sd && sd.rawDemandPct > 100.5);
            const tooltip = [st.name, st.note].filter(Boolean).join(' · ');

            return (
              <div
                key={st.id}
                className={`flex flex-wrap items-center gap-1.5 rounded-md border px-2 py-1 transition-colors ${
                  active
                    ? 'border-oni-border/80 bg-oni-surface/90'
                    : 'border-oni-border/40 bg-oni-surface/40 opacity-65'
                }`}
              >
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={active}
                  title={tooltip}
                  data-testid={`stage-toggle-${st.id}`}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    emitUpdate(st.id, { enabled: !active });
                  }}
                  className={`inline-flex items-center gap-1.5 font-medium transition-colors whitespace-nowrap shrink-0 ${
                    touchFriendly ? 'min-h-[34px] text-ui' : 'h-6 text-xs'
                  } ${
                    active
                      ? 'text-oni-text-strong'
                      : 'text-oni-text-subtle line-through'
                  }`}
                >
                  <span
                    className={`inline-flex items-center justify-center rounded-xs border w-3.5 h-3.5 shrink-0 ${
                      active
                        ? 'border-oni-bio bg-oni-bio text-oni-bg'
                        : 'border-oni-border bg-transparent'
                    }`}
                  >
                    {active && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                  </span>
                  <span>{label}</span>
                </button>

                {active && (
                  <div className="flex flex-wrap items-center gap-1.5 ml-auto">
                    {enableAutoDuty && (
                      <button
                        type="button"
                        data-testid={`stage-auto-${st.id}`}
                        title={
                          isAuto
                            ? '点击切回手动 0–100% 运行效率'
                            : '点击开启自动效率（按输入或按输出自动求解）'
                        }
                        onClick={(ev) => {
                          ev.stopPropagation();
                          emitUpdate(st.id, {
                            autoDutyFromFlow: !isAuto,
                            autoDutyBasis: cfg.autoDutyBasis || getDefaultStageBasis(st),
                          });
                        }}
                        className={`inline-flex items-center justify-center rounded border text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                          touchFriendly ? 'min-h-[32px] px-2.5' : 'h-6 px-1.5'
                        } ${
                          isAuto
                            ? 'border-oni-oxygen/70 bg-oni-oxygen/12 text-oni-oxygen'
                            : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                        }`}
                      >
                        {isAuto ? '自动%' : '手动%'}
                      </button>
                    )}

                    {isAuto ? (
                      <>
                        {canSwitchBasis && (
                          <button
                            type="button"
                            data-testid={`stage-basis-${st.id}`}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              const nextBasis: AutoDutyBasis =
                                basis === 'supply' ? 'demand' : 'supply';
                              emitUpdate(st.id, {
                                autoDutyBasis: nextBasis,
                                autoDutyMaterialId: null,
                              });
                            }}
                            className={`inline-flex items-center justify-center rounded border border-oni-border/70 bg-oni-bg text-[11px] text-oni-text-muted hover:text-oni-text-strong whitespace-nowrap shrink-0 ${
                              touchFriendly ? 'min-h-[32px] px-2' : 'h-6 px-1.5'
                            }`}
                          >
                            {basis === 'supply' ? '按输入' : '按输出'}
                          </button>
                        )}
                        {candidateMats.length > 1 && (
                          <ResponsiveSelect
                            mode={touchFriendly ? 'mobile' : 'auto'}
                            title={`${label} · 自动效率目标物质`}
                            ariaLabel={`${label}自动效率目标物质`}
                            value={cfg.autoDutyMaterialId || ''}
                            onChange={(nextVal) =>
                              emitUpdate(st.id, {
                                autoDutyMaterialId: nextVal || null,
                              })
                            }
                            options={[
                              {
                                value: '',
                                label: basis === 'demand' ? '全部输出' : '全部输入',
                              },
                              ...candidateMats.map((m) => ({
                                value: m.materialId,
                                label: `仅「${ALL_MATERIAL_MAP[m.materialId]?.name || m.materialId}」`,
                              })),
                            ]}
                            className={`rounded border border-oni-border/70 bg-oni-bg text-[11px] text-oni-text-strong px-1.5 ${
                              touchFriendly ? 'min-h-[32px]' : 'h-6'
                            }`}
                          />
                        )}
                        <span
                          data-testid={`stage-eff-${st.id}`}
                          className={`inline-flex items-center px-1.5 rounded font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap ${
                            touchFriendly ? 'min-h-[32px]' : 'h-6'
                          } ${
                            stageOverloaded
                              ? 'bg-oni-heat/15 text-oni-heat'
                              : 'bg-oni-oxygen/12 text-oni-oxygen'
                          }`}
                        >
                          {sd ? `${fmtDuty(sd.effectiveDutyPct)}%` : '计算中'}
                          {stageOverloaded && sd
                            ? ` (需${fmtDuty(sd.rawDemandPct)}%)`
                            : limMatName
                              ? ` · ${limMatName}`
                              : ''}
                        </span>
                      </>
                    ) : (
                      <div className="inline-flex items-center gap-1">
                        <NumericInput
                          min={0}
                          max={100}
                          step={5}
                          defaultValue={100}
                          allowDecimal
                          value={cfg.uptimePercent}
                          onChange={(val) =>
                            emitUpdate(st.id, {
                              autoDutyFromFlow: false,
                              uptimePercent: val,
                            })
                          }
                          ariaLabel={`${label}运行效率`}
                          className={`${
                            touchFriendly ? 'w-16 h-8 text-sm' : 'w-14 h-6 text-xs'
                          } rounded border border-oni-border bg-oni-bg px-1.5 font-mono text-oni-text-strong tabular-nums`}
                        />
                        <span className="text-[11px] text-oni-text-subtle">%</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Legacy compact toggle-chip mode (used in read-lightweight contexts)
  const activeSet = new Set(resolveEnabledStageIds(recipe, { enabledStages }));

  return (
    <div
      className={`flex flex-wrap items-center gap-2 ${
        compact ? '' : 'mt-2 pt-2 border-t border-oni-border/60'
      }`}
    >
      <span className="text-xs font-medium text-oni-text-subtle shrink-0">运行阶段</span>
      {recipe.stages.map((st) => {
        const active = activeSet.has(st.id);
        const label = st.shortLabel || st.name;
        const tooltip = [
          st.name,
          st.note,
          st.powerW ? `阶段功耗 ${st.powerW > 0 ? `${st.powerW}W` : `发电 +${Math.abs(st.powerW)}W`}` : null,
        ]
          .filter(Boolean)
          .join(' · ');

        return (
          <button
            key={st.id}
            type="button"
            role="checkbox"
            aria-checked={active}
            title={tooltip}
            onClick={(ev) => {
              ev.stopPropagation();
              onChange(toggleBuildingStageId(recipe, { enabledStages }, st.id));
            }}
            className={`inline-flex items-center gap-1.5 border font-medium transition-colors whitespace-nowrap shrink-0 ${
              touchFriendly
                ? 'min-h-[40px] px-3 py-1.5 rounded-lg text-ui'
                : 'h-7 px-2.5 rounded-md text-xs'
            } ${
              active
                ? 'border-oni-bio/70 bg-oni-bio/12 text-oni-bio'
                : 'border-oni-border bg-oni-surface text-oni-text-subtle hover:text-oni-text-strong line-through decoration-oni-text-subtle/50'
            }`}
          >
            <span
              className={`inline-flex items-center justify-center rounded-xs border w-3.5 h-3.5 ${
                active
                  ? 'border-oni-bio bg-oni-bio text-oni-bg'
                  : 'border-oni-border bg-transparent'
              }`}
            >
              {active && <Check className="w-2.5 h-2.5 stroke-[3]" />}
            </span>
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
};
