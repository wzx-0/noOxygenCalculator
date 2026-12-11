import React from 'react';
import { StochasticYieldMode } from '../types/oni';

interface StochasticYieldModeSwitchProps {
  mode: StochasticYieldMode;
  onChange: (next: StochasticYieldMode) => void;
  compact?: boolean;
  touchFriendly?: boolean;
  label?: string;
}

const MODE_OPTIONS: Array<{
  id: StochasticYieldMode;
  label: string;
  title: string;
  activeClass: string;
}> = [
  {
    id: 'conservative',
    label: '保守',
    title: '保守下限：按随机矿业产出下限估算，检验下游防断料基线',
    activeClass: 'bg-oni-power/15 text-oni-power font-semibold',
  },
  {
    id: 'expected',
    label: '期望',
    title: '数学期望（默认）：按长期多批次平均期望值配平',
    activeClass: 'bg-oni-oxygen/15 text-oni-oxygen font-semibold',
  },
  {
    id: 'optimistic',
    label: '乐观',
    title: '乐观上限：按高产波动上限估算，用于预留仓储与轨道吞吐',
    activeClass: 'bg-oni-bio/15 text-oni-bio font-semibold',
  },
];

/**
 * 3-tier estimation switcher for stochastic Industrial Revolution mining outputs
 * (Conservative / Expected / Optimistic). Clean segmented control, single-line labels.
 */
export const StochasticYieldModeSwitch: React.FC<StochasticYieldModeSwitchProps> = ({
  mode,
  onChange,
  compact = false,
  touchFriendly = false,
  label = '随机产出',
}) => {
  return (
    <div className="inline-flex items-center gap-1.5 shrink-0">
      {!compact && (
        <span className="text-[11px] text-oni-text-muted whitespace-nowrap shrink-0">
          {label}
        </span>
      )}
      <div
        role="group"
        aria-label="随机矿业产出估算档位"
        className="inline-flex items-center rounded border border-oni-border bg-oni-surface p-0.5"
      >
        {MODE_OPTIONS.map((opt) => {
          const active = mode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              title={opt.title}
              onClick={() => onChange(opt.id)}
              className={`rounded-xs font-mono transition-colors whitespace-nowrap shrink-0 ${
                touchFriendly
                  ? 'min-h-[36px] px-3 py-1.5 text-xs'
                  : compact
                    ? 'px-2 py-0.5 text-[11px]'
                    : 'px-2.5 py-1 text-xs'
              } ${
                active
                  ? opt.activeClass
                  : 'text-oni-text-muted hover:text-oni-text-strong'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
