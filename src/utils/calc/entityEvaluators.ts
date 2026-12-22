import type { BuildingRecipe, CritterSpec } from '../../types/oni';
import { clampBuildingDutyPct, isUnlimitedPhaseChangeRecipe } from '../workbench/types';
import type { CritterEggAndSpaceMetrics } from './critterMetrics';

export interface RawCritterByproduct {
  materialId: string;
  amountPerCycle: number;
  sourceTag: string;
}

export interface CritterFixedByproductLabelOptions {
  starvationTag?: (critterName: string, liveCount: number) => string;
  seaquineOvoleneTag?: (critterName: string) => string;
  shearingTag?: (critterName: string) => string;
  eggShellTag?: (critterName: string, eggMode: CritterEggAndSpaceMetrics['eggMode']) => string;
  crackBonusTag?: (critterName: string) => string;
  deathDropTag?: (critterName: string) => string;
}

/**
 * Shared primitive for collecting all non-diet fixed lifecycle byproducts of a critter
 * (starvation passive drops, shearing/milking, egg shells, crack bonuses, death drops).
 * Reused across ColonyBalance, Workbench Stage 1, and Ranching Forward Summary.
 */
export function collectCritterFixedByproducts(
  spec: CritterSpec,
  metrics: CritterEggAndSpaceMetrics,
  scale: number,
  labels?: CritterFixedByproductLabelOptions,
): RawCritterByproduct[] {
  const fixedRaw: RawCritterByproduct[] = [];

  if (metrics.starvationPassiveOutput && metrics.starvationPassiveOutput.amountPerCycle > 0) {
    fixedRaw.push({
      materialId: metrics.starvationPassiveOutput.materialId,
      amountPerCycle: metrics.starvationPassiveOutput.amountPerCycle,
      sourceTag: labels?.starvationTag
        ? labels.starvationTag(spec.name, metrics.starvationLiveCount)
        : `${spec.name}散养区活体(约${Math.round(metrics.starvationLiveCount)}只)`,
    });
  }

  if (spec.shearingOutputs) {
    for (const sh of spec.shearingOutputs) {
      if (spec.id === 'seaquine' && sh.materialId === 'ovolene') {
        if (metrics.seaquineOvoleneKgPerCycle > 0) {
          fixedRaw.push({
            materialId: 'ovolene',
            amountPerCycle: metrics.seaquineOvoleneKgPerCycle,
            sourceTag: labels?.seaquineOvoleneTag
              ? labels.seaquineOvoleneTag(spec.name)
              : `${spec.name}抽卵浆`,
          });
        }
        continue;
      }
      fixedRaw.push({
        materialId: sh.materialId,
        amountPerCycle: sh.amountPerCycle * scale,
        sourceTag: labels?.shearingTag ? labels.shearingTag(spec.name) : spec.name,
      });
    }
  }

  if (metrics.eggShellKgPerCycle > 0) {
    fixedRaw.push({
      materialId: 'egg_shell',
      amountPerCycle: metrics.eggShellKgPerCycle,
      sourceTag: labels?.eggShellTag
        ? labels.eggShellTag(spec.name, metrics.eggMode)
        : spec.name,
    });
  }

  for (const bonus of metrics.crackBonusOutputs) {
    if (bonus.amountPerCycle > 0) {
      fixedRaw.push({
        materialId: bonus.materialId,
        amountPerCycle: bonus.amountPerCycle,
        sourceTag: labels?.crackBonusTag ? labels.crackBonusTag(spec.name) : `${spec.name}敲蛋副产`,
      });
    }
  }

  for (const drop of metrics.deathDropOutputs) {
    if (drop.amountPerCycle > 0) {
      fixedRaw.push({
        materialId: drop.materialId,
        amountPerCycle: drop.amountPerCycle,
        sourceTag: labels?.deathDropTag ? labels.deathDropTag(spec.name) : `${spec.name}死亡掉落`,
      });
    }
  }

  return fixedRaw;
}

export interface BuildingOverloadResolution {
  allUnlimited: boolean;
  rawPcts: number[];
  totalRawPct: number;
  overloadScale: number;
}

/**
 * Shared primitive for computing joint multi-slot duty clamping and overload scaling
 * on a physical building hosting a primary recipe plus optional extraRecipes.
 */
export function resolveBuildingOverloadScale(
  slots: Array<{ uptimePercent: number; recipe: BuildingRecipe }>,
): BuildingOverloadResolution {
  const allUnlimited = slots.every((item) => isUnlimitedPhaseChangeRecipe(item.recipe));
  const rawPcts = slots.map((item) => clampBuildingDutyPct(item.uptimePercent, item.recipe));
  const totalRawPct = rawPcts.reduce((acc, v) => acc + v, 0);
  const overloadScale = !allUnlimited && totalRawPct > 100 ? 100 / totalRawPct : 1;
  return { allUnlimited, rawPcts, totalRawPct, overloadScale };
}
