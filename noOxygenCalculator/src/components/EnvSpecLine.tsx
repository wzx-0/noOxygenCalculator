import React from 'react';
import { CULTIVATION_LABELS, formatTempRange } from '../data/envSpecs';
import { EntityEnvironmentSpec } from '../types/oni';

interface EnvSpecLineProps {
  spec?: EntityEnvironmentSpec;
  compact?: boolean;
  showNote?: boolean;
  className?: string;
}

/**
 * Zero-pill inline environmental metadata readout for plants & critters.
 * Renders temperature range, medium, light/pressure, space, and cultivation mode
 * separated by clean typographic middots.
 */
export const EnvSpecLine: React.FC<EnvSpecLineProps> = ({
  spec,
  compact = false,
  showNote = false,
  className = '',
}) => {
  if (!spec) return null;
  const cult = CULTIVATION_LABELS[spec.cultivationType];

  return (
    <div className={`text-[11px] leading-snug text-oni-text-muted ${className}`}>
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
        <span className="font-mono tabular-nums text-oni-text">
          {formatTempRange(spec.minTempC, spec.maxTempC)}
        </span>
        <span className="text-oni-text-subtle">·</span>
        <span>{spec.medium}</span>
        {!compact && spec.pressureNote && (
          <>
            <span className="text-oni-text-subtle">·</span>
            <span className="font-mono tabular-nums">{spec.pressureNote}</span>
          </>
        )}
        {spec.lightLux && spec.lightLux !== '无要求' && (
          <>
            <span className="text-oni-text-subtle">·</span>
            <span className="text-oni-power">{spec.lightLux}</span>
          </>
        )}
        {!compact && (
          <>
            <span className="text-oni-text-subtle">·</span>
            <span>{spec.tileOrSpace}</span>
          </>
        )}
        <span className="text-oni-text-subtle">·</span>
        <span className="font-medium" style={{ color: cult.color }}>
          {cult.label}
        </span>
      </div>
      {showNote && spec.specialNote && (
        <div className="text-[11px] text-oni-text-subtle mt-0.5">{spec.specialNote}</div>
      )}
    </div>
  );
};
