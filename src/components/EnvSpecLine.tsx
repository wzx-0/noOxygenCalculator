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
const MUTATION_TAG_TONES: Record<
  NonNullable<NonNullable<EntityEnvironmentSpec['mutationTags']>[number]['tone']>,
  string
> = {
  rad: 'text-oni-rad',
  bio: 'text-oni-bio',
  power: 'text-oni-power',
  heat: 'text-oni-heat',
  muted: 'text-oni-text-subtle',
};

export const EnvSpecLine: React.FC<EnvSpecLineProps> = ({
  spec,
  compact = false,
  showNote = false,
  className = '',
}) => {
  if (!spec) return null;
  const cult = CULTIVATION_LABELS[spec.cultivationType];

  return (
    <div className={`text-xs leading-relaxed text-oni-text-muted ${className}`}>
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
        {spec.radiationNote && (
          <>
            <span className="text-oni-text-subtle">·</span>
            <span className="font-mono tabular-nums font-medium text-oni-rad">
              辐射 {spec.radiationNote}
            </span>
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
      {spec.mutationTags && spec.mutationTags.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] mt-0.5">
          {spec.mutationTags.map((tag, idx) => (
            <React.Fragment key={`${tag.label}-${idx}`}>
              {idx > 0 && <span className="text-oni-text-subtle">·</span>}
              <span className={MUTATION_TAG_TONES[tag.tone ?? 'muted']}>{tag.label}</span>
            </React.Fragment>
          ))}
        </div>
      )}
      {showNote && spec.specialNote && (
        <div className="text-xs text-oni-text-subtle mt-0.5">{spec.specialNote}</div>
      )}
    </div>
  );
};
