import React from 'react';
import { Flame } from 'lucide-react';
import { ALL_MATERIAL_MAP as MATERIAL_MAP } from '../data/activeCatalog';
import type { BuildingRecipe } from '../types/oni';
import { resolveSelectedFuelOption } from '../utils/calculations';
import { EntityIcon } from './EntityIcon';

interface BuildingFuelSelectorProps {
  recipe: BuildingRecipe;
  selectedFuelId?: string;
  onChange: (nextFuelId: string) => void;
  /** Larger touch targets for mobile cards */
  touchFriendly?: boolean;
  className?: string;
}

/**
 * Compact segmented fuel selector for buildings with independent fuel choices
 * (e.g. Mk II Asteroid Auger Drill: petroleum / biodiesel / ethanol).
 */
export const BuildingFuelSelector: React.FC<BuildingFuelSelectorProps> = ({
  recipe,
  selectedFuelId,
  onChange,
  touchFriendly = false,
  className = '',
}) => {
  const options = recipe.fuelOptions;
  if (!options || options.length <= 1) return null;

  const active = resolveSelectedFuelOption(recipe, { selectedFuelId }) || options[0];

  return (
    <div
      className={`flex flex-wrap items-center gap-1.5 ${className}`}
      role="group"
      aria-label={`选择${recipe.machineName || recipe.name}燃料`}
    >
      <span
        className={`inline-flex items-center gap-1 text-oni-text-subtle whitespace-nowrap shrink-0 ${
          touchFriendly ? 'text-xs' : 'text-[11px]'
        }`}
      >
        <Flame className={touchFriendly ? 'w-3.5 h-3.5 text-oni-warm' : 'w-3 h-3 text-oni-warm'} />
        燃料
      </span>
      <div className="inline-flex flex-wrap items-center gap-1">
        {options.map((opt) => {
          const isActive = opt.materialId === active.materialId;
          const mat = MATERIAL_MAP[opt.materialId];
          const label = opt.label || mat?.name || opt.materialId;
          return (
            <button
              key={opt.materialId}
              type="button"
              aria-pressed={isActive}
              onClick={() => onChange(opt.materialId)}
              className={`inline-flex items-center gap-1 rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                touchFriendly ? 'min-h-[36px] px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-[11px]'
              } ${
                isActive
                  ? 'border-oni-warm/70 bg-oni-warm/12 text-oni-warm font-semibold'
                  : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong hover:border-oni-border-strong'
              }`}
            >
              <EntityIcon
                category="material"
                entityId={opt.materialId}
                iconKey={mat?.iconKey}
                name={label}
                size={20}
              />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
