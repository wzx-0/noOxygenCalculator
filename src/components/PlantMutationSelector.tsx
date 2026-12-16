import React, { useMemo, useRef } from 'react';
import { Radiation } from 'lucide-react';
import { MUTATED_PLANT_OPTIONS, PLANT_MUTATION_MAP } from '../data/plants';
import { DlcId, PlantMutationId } from '../types/oni';
import { canPlantMutate } from '../utils/plantGrowth';
import { usePlatformMode } from '../utils/platformMode';
import { ResponsiveSelect, ResponsiveSelectOption } from './ResponsiveSelect';

interface PlantMutationSelectorProps {
  plantId: string;
  mutation?: PlantMutationId;
  enabledDlcs: DlcId[];
  onChange: (nextMutation: PlantMutationId | undefined) => void;
  compact?: boolean;
  mode?: 'auto' | 'mobile' | 'desktop';
  className?: string;
}

const DEFAULT_MUTATION: PlantMutationId = 'rottenHeaps';

/**
 * Normal vs Mutated plant selector (Spaced Out! DLC).
 * - Hidden for non-mutatable plants (trees, Wheezewort, Oxyfern, Saturn Critter Trap, etc.)
 * - Hidden when Spaced Out! is disabled (or displays a subtle read-only notice if a saved mutation exists)
 * - Uses a segmented toggle (普通 | 变异) + ResponsiveSelect for all 10 official Wiki mutations.
 */
export const PlantMutationSelector: React.FC<PlantMutationSelectorProps> = ({
  plantId,
  mutation,
  enabledDlcs,
  onChange,
  compact = false,
  mode = 'auto',
  className = '',
}) => {
  const detectedMode = usePlatformMode();
  const isMobile = mode === 'auto' ? detectedMode === 'mobile' : mode === 'mobile';
  const lastMutatedRef = useRef<PlantMutationId>(
    mutation && mutation !== 'original' && PLANT_MUTATION_MAP[mutation]
      ? mutation
      : DEFAULT_MUTATION,
  );

  const selectOptions = useMemo<ResponsiveSelectOption[]>(
    () =>
      MUTATED_PLANT_OPTIONS.map((spec) => ({
        value: spec.id,
        label: isMobile ? `${spec.name} (${spec.enName})` : `${spec.name} · ${spec.shortSummary}`,
        description: `${spec.shortSummary} · 需 ≥${spec.minRadiationRads} 拉德/周期`,
        searchText: `${spec.name} ${spec.enName} ${spec.id} ${spec.shortSummary}`,
      })),
    [isMobile],
  );

  if (!canPlantMutate({ id: plantId })) {
    return null;
  }

  const spacedOutEnabled = enabledDlcs.includes('spaced_out');
  const validSavedMutation =
    mutation && mutation !== 'original' && PLANT_MUTATION_MAP[mutation] ? mutation : undefined;

  if (validSavedMutation) {
    lastMutatedRef.current = validSavedMutation;
  }

  if (!spacedOutEnabled) {
    if (!validSavedMutation) return null;
    const savedSpec = PLANT_MUTATION_MAP[validSavedMutation];
    return (
      <span
        className={`inline-flex items-center gap-1 text-[11px] text-oni-text-subtle ${className}`}
        title="开启眼冒金星 (Spaced Out!) DLC 后该变异属性与产出将自动生效"
      >
        <Radiation className="w-3 h-3 shrink-0 opacity-70" />
        <span>已设变异「{savedSpec.name}」(需开启眼冒金星生效)</span>
      </span>
    );
  }

  const isMutated = Boolean(validSavedMutation);
  const activeMutation: PlantMutationId = validSavedMutation || lastMutatedRef.current;

  const btnBase = isMobile
    ? 'px-2.5 min-h-[38px] text-xs font-medium transition-colors'
    : compact
      ? 'px-1.5 py-0.5 text-[11px] font-medium transition-colors'
      : 'px-2 py-1 text-xs font-medium transition-colors';

  return (
    <div
      className={`inline-flex flex-wrap items-center gap-1.5 min-w-0 ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        role="group"
        aria-label="植物品系"
        className="inline-flex items-center rounded border border-oni-border bg-oni-bg overflow-hidden shrink-0"
      >
        <button
          type="button"
          onClick={() => onChange(undefined)}
          className={`${btnBase} ${
            !isMutated
              ? 'bg-oni-surface-hover text-oni-text-strong'
              : 'text-oni-text-muted hover:text-oni-text'
          }`}
        >
          普通
        </button>
        <button
          type="button"
          onClick={() => {
            if (!isMutated) {
              onChange(lastMutatedRef.current || DEFAULT_MUTATION);
            }
          }}
          className={`${btnBase} inline-flex items-center gap-1 border-l border-oni-border ${
            isMutated
              ? 'bg-oni-rad/15 text-oni-rad'
              : 'text-oni-text-muted hover:text-oni-rad'
          }`}
          title="眼冒金星 (Spaced Out!) 辐射变异株"
        >
          <Radiation className="w-3 h-3 shrink-0" />
          <span>变异</span>
        </button>
      </div>

      {isMutated && (
        <ResponsiveSelect
          options={selectOptions}
          value={activeMutation}
          onChange={(val) => {
            const next = val as PlantMutationId;
            lastMutatedRef.current = next;
            onChange(next);
          }}
          title="选择植物变异类型"
          ariaLabel="植物变异类型"
          mode={mode}
          searchable={false}
          className={
            isMobile
              ? 'flex-1 min-w-[140px] max-w-full border-oni-rad/40 text-oni-rad'
              : compact
                ? 'rounded border border-oni-rad/40 bg-oni-bg px-1.5 py-0.5 text-[11px] text-oni-rad focus:outline-none focus:border-oni-rad max-w-[230px]'
                : 'rounded border border-oni-rad/40 bg-oni-bg px-2 py-1 text-xs text-oni-rad focus:outline-none focus:border-oni-rad max-w-[260px]'
          }
        />
      )}
    </div>
  );
};
