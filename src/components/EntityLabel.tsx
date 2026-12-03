import React from 'react';
import { UnifiedEntityDisplay } from '../utils/entityDisplay';

interface EntityLabelProps {
  display: UnifiedEntityDisplay;
  /** Optional custom name override (e.g. user-renamed geyser label) */
  nameOverride?: string;
  /** 'sm' for compact workbench/module rows, 'md' for primary card headers */
  size?: 'sm' | 'md';
  /** Hide purpose subtitle if caller renders custom inline metadata */
  hidePurpose?: boolean;
  className?: string;
}

/**
 * Unified entity title across all tabs (Ranching, Module Designer, Geyser Calculator, Material Loop, Wiki Graph):
 *   [DLC] 规范中文名  用途小字
 */
export const EntityLabel: React.FC<EntityLabelProps> = ({
  display,
  nameOverride,
  size = 'sm',
  hidePurpose = false,
  className = '',
}) => {
  const nameText = nameOverride || display.name;
  return (
    <span className={`inline-flex items-baseline flex-wrap gap-x-1.5 gap-y-0.5 min-w-0 ${className}`}>
      <span
        className="inline-flex items-center px-1.5 py-0.5 rounded-xs text-[10px] font-medium leading-none shrink-0 border"
        style={{
          color: display.dlcColor,
          borderColor: `${display.dlcColor}55`,
          backgroundColor: `${display.dlcColor}16`,
        }}
      >
        {display.dlcShort}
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
