import React from 'react';
import { UnifiedEntityDisplay } from '../utils/entityDisplay';
import { EntityIcon } from './EntityIcon';

interface EntityLabelProps {
  display: UnifiedEntityDisplay;
  /** Optional custom name override (e.g. user-renamed geyser label) */
  nameOverride?: string;
  /** 'sm' (32px icon) for rows, 'md' (44px icon) for card headers, 'lg' (56px icon) for detail panels */
  size?: 'sm' | 'md' | 'lg';
  /** Optional explicit icon pixel box size override */
  iconSize?: 20 | 24 | 28 | 32 | 36 | 40 | 44 | 48 | 56;
  /** Hide purpose subtitle if caller renders custom inline metadata */
  hidePurpose?: boolean;
  /** Hide icon when rendering inside ultra-narrow cells */
  hideIcon?: boolean;
  className?: string;
}

/**
 * Unified entity title across all tabs (Ranching, Module Designer, Geyser Calculator, Material Loop, Wiki Graph):
 *   [Icon] [DLC] 规范中文名  用途小字
 */
export const EntityLabel: React.FC<EntityLabelProps> = ({
  display,
  nameOverride,
  size = 'sm',
  iconSize,
  hidePurpose = false,
  hideIcon = false,
  className = '',
}) => {
  const nameText = nameOverride || display.name;
  const resolvedIconSize = iconSize ?? (size === 'lg' ? 56 : size === 'md' ? 44 : 32);
  return (
    <span className={`inline-flex items-center gap-2 min-w-0 ${className}`}>
      {!hideIcon && display.entityType && display.entityId && (
        <span className="shrink-0 flex items-center">
          <EntityIcon
            category={display.entityType}
            entityId={display.entityId}
            iconKey={display.iconKey}
            name={nameText}
            accentColor={display.dlcColor}
            size={resolvedIconSize}
          />
        </span>
      )}
      <span className="inline-flex items-baseline flex-wrap gap-x-1.5 gap-y-0.5 min-w-0">
        <span
          className="text-xs font-medium leading-none shrink-0"
          style={{ color: display.dlcColor }}
        >
          {display.dlcShort}
        </span>
        <span aria-hidden="true" className="text-xs text-oni-text-subtle">
          ·
        </span>
        <span
          className={
            size === 'lg'
              ? 'text-base font-bold text-oni-text-strong leading-snug'
              : size === 'md'
                ? 'text-sm font-semibold text-oni-text-strong leading-snug'
                : 'text-sm font-semibold text-oni-text-strong leading-snug'
          }
        >
          {nameText}
        </span>
        {!hidePurpose && display.purpose && (
          <span className="text-xs font-normal text-oni-text-subtle leading-snug">
            {display.purpose}
          </span>
        )}
      </span>
    </span>
  );
};
