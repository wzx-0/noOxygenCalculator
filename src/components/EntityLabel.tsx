import React from 'react';
import { UnifiedEntityDisplay } from '../utils/entityDisplay';
import { EntityIcon } from './EntityIcon';

interface EntityLabelProps {
  display: UnifiedEntityDisplay;
  /** Optional custom name override (e.g. user-renamed geyser label) */
  nameOverride?: string;
  /** 'sm' for compact workbench/module rows, 'md' for primary card headers */
  size?: 'sm' | 'md';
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
  hidePurpose = false,
  hideIcon = false,
  className = '',
}) => {
  const nameText = nameOverride || display.name;
  return (
    <span className={`inline-flex items-center flex-wrap gap-x-1.5 gap-y-0.5 min-w-0 ${className}`}>
      {!hideIcon && display.entityType && display.entityId && (
        <EntityIcon
          category={display.entityType}
          entityId={display.entityId}
          iconKey={display.iconKey}
          name={nameText}
          accentColor={display.dlcColor}
          size={size === 'md' ? 24 : 20}
        />
      )}
      <span
        className="text-[11px] font-medium leading-none shrink-0"
        style={{ color: display.dlcColor }}
      >
        {display.dlcShort}
      </span>
      <span aria-hidden="true" className="text-[11px] text-oni-text-subtle">
        ·
      </span>
      <span
        className={
          size === 'md'
            ? 'text-sm font-semibold text-oni-text-strong'
            : 'text-xs font-semibold text-oni-text-strong'
        }
      >
        {nameText}
      </span>
      {!hidePurpose && display.purpose && (
        <span className="text-[11px] font-normal text-oni-text-muted leading-snug">
          {display.purpose}
        </span>
      )}
    </span>
  );
};
