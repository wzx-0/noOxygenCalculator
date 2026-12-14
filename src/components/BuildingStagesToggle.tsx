import React from 'react';
import { Check } from 'lucide-react';
import { BuildingRecipe } from '../types/oni';
import { resolveEnabledStageIds, toggleBuildingStageId } from '../utils/calculations';

interface BuildingStagesToggleProps {
  recipe: BuildingRecipe;
  enabledStages?: string[];
  onChange: (nextEnabledStages: string[]) => void;
  compact?: boolean;
  touchFriendly?: boolean;
}

/**
 * Per-card independent stage toggle switches for multi-stage buildings
 * (e.g., Multi-Stage Raw Gas Refinery, Multi-Stage Crude Oil Refinery, built-in gas filters).
 */
export const BuildingStagesToggle: React.FC<BuildingStagesToggleProps> = ({
  recipe,
  enabledStages,
  onChange,
  compact = false,
  touchFriendly = false,
}) => {
  if (!recipe.stages || recipe.stages.length === 0) return null;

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
