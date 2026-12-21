import React from 'react';
import { Utensils } from 'lucide-react';
import type { TimeUnit } from '../types/oni';
import { formatRate } from '../utils/calculations';
import type { SapTreeFoodConsumptionRow } from '../utils/workbench/types';
import { EntityIcon } from './EntityIcon';

interface SapTreeFoodSummaryCardProps {
  rows: SapTreeFoodConsumptionRow[];
  timeUnit: TimeUnit;
  compact?: boolean;
}

/**
 * Displays per-food mass (kg/cycle or g/s) and calorie (kcal/cycle) consumption
 * alongside sap (resin) output for Experiment 52B installations.
 */
export const SapTreeFoodSummaryCard: React.FC<SapTreeFoodSummaryCardProps> = ({
  rows,
  timeUnit,
  compact = false,
}) => {
  if (!rows || rows.length === 0) return null;

  const totalMassKg = rows.reduce((s, r) => s + r.massKgPerCycle, 0);
  const totalKcal = rows.reduce((s, r) => s + r.kcalPerCycle, 0);
  const totalSapKg = rows.reduce((s, r) => s + r.sapKgPerCycle, 0);

  return (
    <section
      className={`${
        compact ? 'rounded-xl p-3' : 'rounded-lg p-3.5'
      } border border-oni-bio/30 bg-oni-surface space-y-2`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-ui font-semibold text-oni-text-strong">
          <Utensils className="w-3.5 h-3.5 text-oni-bio shrink-0" />
          <span>实验体 52B 喂食消耗统计</span>
        </div>
        <div className="text-xs font-mono tabular-nums text-oni-text-muted">
          合计{' '}
          <strong className="text-oni-heat">
            {formatRate(totalMassKg, 'bristle_berry', timeUnit)}
          </strong>{' '}
          ·{' '}
          <strong className="text-oni-power">
            {Math.round(totalKcal).toLocaleString('en-US')} kcal/周期
          </strong>{' '}
          →{' '}
          <strong className="text-oni-bio">
            +{formatRate(totalSapKg, 'resin', timeUnit)} 树液
          </strong>
        </div>
      </div>

      <div className="divide-y divide-oni-border/60">
        {rows.map((row) => (
          <div
            key={row.buildingId}
            className="py-1.5 first:pt-0.5 last:pb-0 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <EntityIcon
                category="material"
                entityId={row.materialId}
                iconKey={row.iconKey}
                name={row.foodName}
                size={compact ? 20 : 24}
              />
              <div className="min-w-0">
                <span className="font-medium text-oni-text-strong truncate">{row.foodName}</span>
                <span className="ml-1.5 font-mono text-oni-text-subtle tabular-nums">
                  {row.kcalPerKg.toLocaleString('en-US')} kcal/kg
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono tabular-nums text-right ml-auto">
              <span className="text-oni-heat font-semibold">
                -{formatRate(row.massKgPerCycle, 'bristle_berry', timeUnit)}
              </span>
              <span className="text-oni-power">
                -{Math.round(row.kcalPerCycle).toLocaleString('en-US')} kcal/周期
              </span>
              <span className="text-oni-bio">
                → +{formatRate(row.sapKgPerCycle, 'resin', timeUnit)} 树液
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
