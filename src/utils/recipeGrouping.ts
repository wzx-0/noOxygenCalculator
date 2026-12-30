import {
  ALL_MATERIAL_MAP,
  BuildingRecipeGroupInfo,
} from '../data/activeCatalog';
import { getBuildingDisplay } from './entityDisplay';
import type {
  AutoDutyBasis,
  BuildingEntry,
  BuildingRecipe,
  BuildingRecipeSlot,
  BuildingStageRuntimeConfig,
  TimeUnit,
} from '../types/oni';
import { formatRate } from './calculations';

/**
 * Strip redundant trailing "(input -> output)" or "（input -> output）" from recipeLabel
 * so the picker title stays crisp and never repeats the subtitle.
 */
export function stripRedundantIoSuffix(rawLabel: string): string {
  const trimmed = (rawLabel || '').trim();
  if (!trimmed) return '';
  // Remove trailing parenthetical containing → or ->
  const stripped = trimmed.replace(/\s*[（(][^()（）]*(?:→|->)[^()（）]*[)）]\s*$/u, '').trim();
  return stripped || trimmed;
}

/**
 * Determine whether sibling recipes sharing the same output signature should be merged
 * into a single Output Cluster (Tier 1 = Output, Tier 2 = Input).
 *
 * Guardrails:
 * - Must have >= 2 sibling recipes sharing the output signature.
 * - Must produce at least 1 real physical material (excludes empty-output apothecary/loom/suit forge/spice grinder).
 * - Excludes cooking recipes whose only output is abstract `food_kcal` (or `food_kcal + carbon_dioxide` on smokers),
 *   since distinct dishes (BBQ, Frost Burger, Grubfruit Preserve) are different products, not same-output inputs.
 */
export function shouldMergeOutputCluster(buildings: BuildingRecipe[]): boolean {
  if (buildings.length < 2) return false;
  const first = buildings[0];
  if (!first || !first.outputs || first.outputs.length === 0) return false;

  const outIds = first.outputs.map((o) => o.materialId);
  const onlyFoodKcal = outIds.every((id) => id === 'food_kcal' || id === 'carbon_dioxide');
  if (onlyFoodKcal && outIds.includes('food_kcal')) return false;
  if (first.category === 'food' && outIds.includes('food_kcal')) return false;

  return true;
}

function getOutputSignature(b: BuildingRecipe): string {
  if (!b.outputs || b.outputs.length === 0) return '';
  const ids = Array.from(new Set(b.outputs.map((o) => o.materialId))).sort();
  return ids.join('+');
}

function formatPowerShort(powerW: number, category: BuildingRecipe['category']): string {
  if (powerW < 0) return `发电 +${Math.abs(powerW)}W`;
  if (powerW > 0) return `${powerW}W`;
  if (category === 'thermal_phase') return '相变';
  return '0W';
}

function formatPowerRange(buildings: BuildingRecipe[]): string {
  const powers = Array.from(new Set(buildings.map((b) => b.powerW)));
  if (powers.length === 1) {
    return formatPowerShort(powers[0], buildings[0].category);
  }
  const minP = Math.min(...powers);
  const maxP = Math.max(...powers);
  if (maxP <= 0) {
    return `发电 +${Math.abs(maxP)}~${Math.abs(minP)}W`;
  }
  if (minP >= 0) {
    return `${minP}~${maxP}W`;
  }
  return `${minP}~${maxP}W`;
}

function isMassMaterial(materialId: string): boolean {
  const mat = ALL_MATERIAL_MAP[materialId];
  return !mat?.unitType || mat.unitType === 'mass';
}

function formatCompactAmount(
  amountPerCycle: number,
  materialId: string,
  timeUnit: TimeUnit,
): string {
  return formatRate(amountPerCycle, materialId, timeUnit, false)
    .replace(/\/周期$/u, '')
    .replace(/\/s$/u, '');
}

export interface RecipeInputRoute {
  buildingId: string;
  building: BuildingRecipe;
  /** Clean short input label (distinguishing input highlighted first) */
  inputLabel: string;
  /** Clean short recipe label (with redundant IO suffix stripped) */
  cleanRecipeLabel: string;
  /** Material ID used for the route icon (prefers distinguishing input material!) */
  inputIconMatId?: string;
  /** Optional explicit iconKey override (e.g. cooked dish icon for Experiment 52B foodSpec) */
  inputIconKey?: string;
  /** Tabular I/O rate comparison string respecting active timeUnit */
  ioRateSummary: string;
  /** Optional primary output/input mass conversion ratio badge text (e.g. "主产 6.30×" or "得率 50%") */
  ratioText?: string;
  /** Power & DLC compact metadata */
  powerTag: string;
  dlcShort: string;
  dlcColor: string;
  /** True when at least one distinguishing/primary input is supplied in the current module */
  isModuleSupplied: boolean;
  /** Names of inputs currently supplied in the module */
  suppliedMaterialNames: string[];
  /** Pre-joined lowercase-friendly search haystack */
  searchText: string;
}

export interface OutputRecipeCluster {
  clusterKey: string;
  isMerged: boolean;
  /** Primary display title in Tier 1 selector */
  outputLabel: string;
  /** Quiet subtitle shown below title in Tier 1 selector */
  subtitle: string;
  /** Material ID for Tier 1 icon */
  iconMatId?: string;
  /** Compact inline metadata (DLC · power · N种原料) */
  badge: string;
  badgeColor: string;
  /** True if any route in this cluster uses an input already available in the module */
  hasModuleSuppliedRoute: boolean;
  /** Default landing buildingId when user picks this cluster (module-supplied route preferred) */
  defaultBuildingId: string;
  /** All input routes belonging to this cluster (module-supplied routes floated to top) */
  routes: RecipeInputRoute[];
  /** Search text aggregating cluster label + all child route inputs/outputs/names */
  searchText: string;
}

/**
 * Group sibling recipes in a BuildingRecipeGroupInfo into Tier-1 Output Clusters
 * and Tier-2 Input Routes, with clean deduplicated labels, I/O rate comparisons,
 * conversion ratios, and module-supply highlighting.
 */
export function buildOutputRecipeClusters(
  recipeGroup: BuildingRecipeGroupInfo,
  availableInputIds?: ReadonlySet<string>,
  timeUnit: TimeUnit = 'kg_per_cycle',
): OutputRecipeCluster[] {
  const bySig = new Map<string, typeof recipeGroup.options>();
  const orderedKeys: string[] = [];

  for (const opt of recipeGroup.options) {
    const sig = getOutputSignature(opt.building);
    const key = sig || `noout:${opt.buildingId}`;
    if (!bySig.has(key)) {
      bySig.set(key, []);
      orderedKeys.push(key);
    }
    bySig.get(key)!.push(opt);
  }

  const unitSuffix = timeUnit === 'g_per_sec' ? '/s' : '/周期';
  const clusters: OutputRecipeCluster[] = [];

  for (const key of orderedKeys) {
    const groupOpts = bySig.get(key)!;
    const buildings = groupOpts.map((o) => o.building);
    const mergeable = !key.startsWith('noout:') && shouldMergeOutputCluster(buildings);

    // If not mergeable, emit each option as its own single-route cluster
    const chunks = mergeable ? [groupOpts] : groupOpts.map((o) => [o]);

    for (const chunk of chunks) {
      const isMerged = chunk.length >= 2;
      const chunkBuildings = chunk.map((c) => c.building);

      // Compute shared inputs across all routes in a merged cluster so we can highlight distinguishing inputs
      const inputFreq = new Map<string, number>();
      if (isMerged) {
        for (const b of chunkBuildings) {
          const fuelSet = new Set((b.fuelOptions || []).map((f) => f.materialId));
          const hasFuel = Boolean(b.fuelOptions && b.fuelOptions.length > 1);
          const uniqueIns = new Set(
            b.inputs
              .filter((i) => !(hasFuel && fuelSet.has(i.materialId)))
              .map((i) => i.materialId),
          );
          for (const mId of uniqueIns) {
            inputFreq.set(mId, (inputFreq.get(mId) || 0) + 1);
          }
        }
      }

      const routes: RecipeInputRoute[] = chunk.map((opt) => {
        const b = opt.building;
        const disp = getBuildingDisplay(b);
        const fuelMatSet = new Set((b.fuelOptions || []).map((f) => f.materialId));
        const hasFuelOptions = Boolean(b.fuelOptions && b.fuelOptions.length > 1);
        const visibleInputs = b.inputs.filter(
          (i) => !(hasFuelOptions && fuelMatSet.has(i.materialId)),
        );

        const distinguishingInputs = isMerged
          ? visibleInputs.filter((i) => (inputFreq.get(i.materialId) || 0) < chunk.length)
          : visibleInputs;
        const primaryInput = distinguishingInputs[0] || visibleInputs[0];

        const cleanRecipeLabel = stripRedundantIoSuffix(opt.recipeLabel);
        const inputLabelParts = (
          distinguishingInputs.length > 0 ? distinguishingInputs : visibleInputs
        ).map((i) => ALL_MATERIAL_MAP[i.materialId]?.name || i.materialId);
        if (hasFuelOptions && inputLabelParts.length === 0) {
          inputLabelParts.push('可选燃料');
        }
        const inputLabel = b.foodSpec
          ? b.foodSpec.foodName
          : inputLabelParts.length > 0
            ? inputLabelParts.join(' + ')
            : cleanRecipeLabel || b.name;

        // Build full I/O rate summary in tabular units
        let ioRateSummary = '';
        if (b.foodSpec) {
          const massAmt = formatCompactAmount(b.foodSpec.massKgPerCycle, 'bristle_berry', timeUnit);
          const kcalAmt = `${Math.round(b.foodSpec.kcalPerCycle).toLocaleString('en-US')} kcal`;
          const primaryOut = b.outputs[0];
          const sapAmt = primaryOut
            ? formatCompactAmount(primaryOut.amountPerCycle, primaryOut.materialId, timeUnit)
            : '0';
          ioRateSummary = `${massAmt} (${kcalAmt}/c) → 树液 ${sapAmt} (${unitSuffix})`;
        } else {
          const inRateParts = visibleInputs.map((i) => {
            const mName = ALL_MATERIAL_MAP[i.materialId]?.name || i.materialId;
            const amt = formatCompactAmount(i.amountPerCycle, i.materialId, timeUnit);
            return `${mName} ${amt}`;
          });
          if (hasFuelOptions) {
            inRateParts.push('可选燃料');
          }
          const outRateParts = b.outputs.map((o) => {
            const mName = ALL_MATERIAL_MAP[o.materialId]?.name || o.materialId;
            const amt = formatCompactAmount(o.amountPerCycle, o.materialId, timeUnit);
            return `${mName} ${amt}`;
          });

          if (inRateParts.length > 0 && outRateParts.length > 0) {
            ioRateSummary = `${inRateParts.join(' + ')} → ${outRateParts.join(' + ')} (${unitSuffix})`;
          } else if (inRateParts.length > 0) {
            ioRateSummary = `耗 ${inRateParts.join(' + ')} (${unitSuffix})`;
          } else if (outRateParts.length > 0) {
            ioRateSummary = `产 ${outRateParts.join(' + ')} (${unitSuffix})`;
          } else {
            ioRateSummary = disp.purpose || b.name;
          }
        }

        // Compute primary output / primary distinguishing input mass conversion ratio
        let ratioText: string | undefined;
        const primaryOut = b.outputs[0];
        if (b.foodSpec && primaryOut) {
          const sapAmt = formatCompactAmount(primaryOut.amountPerCycle, primaryOut.materialId, timeUnit);
          ratioText = `${b.foodSpec.kcalPerKg.toLocaleString('en-US')} kcal/kg · 产 ${sapAmt}`;
        } else if (
          primaryInput &&
          primaryOut &&
          primaryInput.amountPerCycle > 0 &&
          primaryOut.amountPerCycle > 0 &&
          isMassMaterial(primaryInput.materialId) &&
          isMassMaterial(primaryOut.materialId)
        ) {
          const ratio = primaryOut.amountPerCycle / primaryInput.amountPerCycle;
          const outName = ALL_MATERIAL_MAP[primaryOut.materialId]?.name || '';
          const shortOut = outName.length <= 4 ? outName : '主产';
          if (ratio >= 1.05) {
            ratioText = `${shortOut} ${ratio.toFixed(ratio >= 10 ? 1 : 2)}×`;
          } else {
            ratioText = `${shortOut} ${Math.round(ratio * 100)}%`;
          }
        }

        // Check module-supplied inputs (prefer distinguishing inputs when merged so shared water/clay doesn't false-highlight all routes)
        const checkInputs =
          distinguishingInputs.length > 0 ? distinguishingInputs : visibleInputs;
        const suppliedNames: string[] = [];
        if (availableInputIds && availableInputIds.size > 0) {
          for (const inp of checkInputs) {
            if (availableInputIds.has(inp.materialId)) {
              suppliedNames.push(ALL_MATERIAL_MAP[inp.materialId]?.name || inp.materialId);
            }
          }
        }

        const powerTag = formatPowerShort(b.powerW, b.category);

        const searchParts = [
          cleanRecipeLabel,
          opt.recipeLabel,
          inputLabel,
          b.foodSpec?.foodName || '',
          b.foodSpec?.enFoodName || '',
          b.foodSpec ? `${b.foodSpec.kcalPerKg} kcal 食物 树液` : '',
          b.name,
          b.enName,
          b.id,
          disp.dlcShort,
          b.note || '',
          ...b.inputs.flatMap((i) => {
            const m = ALL_MATERIAL_MAP[i.materialId];
            return m ? [m.name, m.enName, m.id] : [i.materialId];
          }),
          ...(b.fuelOptions || []).flatMap((f) => {
            const m = ALL_MATERIAL_MAP[f.materialId];
            return m ? [f.label || '', m.name, m.enName, m.id] : [f.label || '', f.materialId];
          }),
          ...b.outputs.flatMap((o) => {
            const m = ALL_MATERIAL_MAP[o.materialId];
            return m ? [m.name, m.enName, m.id] : [o.materialId];
          }),
        ].join(' ');

        return {
          buildingId: opt.buildingId,
          building: b,
          inputLabel,
          cleanRecipeLabel: cleanRecipeLabel || inputLabel,
          inputIconMatId: primaryInput?.materialId || primaryOut?.materialId,
          inputIconKey: b.foodSpec?.iconKey,
          ioRateSummary,
          ratioText,
          powerTag,
          dlcShort: disp.dlcShort,
          dlcColor: disp.dlcColor,
          isModuleSupplied: suppliedNames.length > 0,
          suppliedMaterialNames: suppliedNames,
          searchText: searchParts,
        };
      });

      // Float module-supplied routes to the top while preserving original order within each group
      routes.sort((a, b) => {
        if (a.isModuleSupplied !== b.isModuleSupplied) {
          return a.isModuleSupplied ? -1 : 1;
        }
        return 0;
      });

      const firstB = chunkBuildings[0];
      const firstDisp = getBuildingDisplay(firstB);
      const outNames = firstB.outputs.map(
        (o) => ALL_MATERIAL_MAP[o.materialId]?.name || o.materialId,
      );

      let outputLabel: string;
      let subtitle: string;
      let badge: string;

      if (isMerged) {
        outputLabel = outNames.join(' + ');
        const previewInputs = routes
          .slice(0, 4)
          .map((r) => r.inputLabel)
          .join(' / ');
        const ellipsis = routes.length > 4 ? ` 等 ${routes.length} 种原料` : '';
        subtitle = `可选原料：${previewInputs}${ellipsis}`;
        const dlcSet = Array.from(new Set(routes.map((r) => r.dlcShort)));
        const dlcTag = dlcSet.length === 1 ? dlcSet[0] : `${dlcSet[0]}等`;
        badge = `${dlcTag} · ${formatPowerRange(chunkBuildings)} · ${routes.length}种原料`;
      } else {
        const only = routes[0];
        // For single-route recipes, keep crisp cleaned recipeLabel (never repeating IO)
        outputLabel = only.cleanRecipeLabel || outNames.join(' + ') || firstB.name;
        subtitle = only.ioRateSummary;
        badge = `${only.dlcShort} · ${only.powerTag}`;
      }

      const iconMatId =
        firstB.category === 'thermal_phase' || firstB.powerW < 0
          ? isMerged
            ? firstB.outputs[0]?.materialId || firstB.inputs[0]?.materialId
            : firstB.inputs[0]?.materialId || firstB.outputs[0]?.materialId
          : firstB.outputs[0]?.materialId || firstB.inputs[0]?.materialId;

      const hasModuleSuppliedRoute = routes.some((r) => r.isModuleSupplied);

      clusters.push({
        clusterKey: isMerged ? `out:${key}` : `single:${chunk[0].buildingId}`,
        isMerged,
        outputLabel,
        subtitle,
        iconMatId,
        badge,
        badgeColor: firstDisp.dlcColor,
        hasModuleSuppliedRoute,
        defaultBuildingId: routes[0].buildingId,
        routes,
        searchText: [outputLabel, subtitle, ...routes.map((r) => r.searchText)].join(' '),
      });
    }
  }

  return clusters;
}

/**
 * Find the OutputRecipeCluster and RecipeInputRoute matching a given buildingId.
 */
export function resolveClusterForBuilding(
  clusters: OutputRecipeCluster[],
  buildingId: string,
): { cluster: OutputRecipeCluster | null; route: RecipeInputRoute | null } {
  for (const cluster of clusters) {
    const route = cluster.routes.find((r) => r.buildingId === buildingId);
    if (route) return { cluster, route };
  }
  const fallbackCluster = clusters[0] || null;
  return {
    cluster: fallbackCluster,
    route: fallbackCluster?.routes[0] || null,
  };
}

/**
 * Pick the smartest unused sibling recipe when adding an extra recipe slot to a physical machine:
 * 1. Prefer an unused sibling recipe whose primary input is already supplied in the module.
 * 2. Otherwise pick the first unused sibling recipe in the same output cluster (for multi-input mixing).
 * 3. Otherwise pick the first unused sibling recipe in the machineGroup.
 */
export function pickSmartNextRecipeId(
  recipeGroup: BuildingRecipeGroupInfo,
  existingBuildingIds: string[],
  availableInputIds?: ReadonlySet<string>,
): string | null {
  const used = new Set(existingBuildingIds);
  const unused = recipeGroup.options.filter((o) => !used.has(o.buildingId));
  if (unused.length === 0) {
    return recipeGroup.options[0]?.buildingId || null;
  }

  if (availableInputIds && availableInputIds.size > 0) {
    const clusters = buildOutputRecipeClusters(recipeGroup, availableInputIds);
    for (const c of clusters) {
      for (const r of c.routes) {
        if (!used.has(r.buildingId) && r.isModuleSupplied) {
          return r.buildingId;
        }
      }
    }
  }

  // Prefer same output cluster as primary recipe if another input route is free
  const primaryId = existingBuildingIds[0];
  if (primaryId) {
    const primaryOpt = recipeGroup.options.find((o) => o.buildingId === primaryId);
    if (primaryOpt) {
      const primarySig = getOutputSignature(primaryOpt.building);
      if (primarySig) {
        const sameOutUnused = unused.find((o) => getOutputSignature(o.building) === primarySig);
        if (sameOutUnused) return sameOutUnused.buildingId;
      }
    }
  }

  return unused[0].buildingId;
}

// ============================================================================
// Multi-Recipe Slot Helpers for Physical Machines (Primary + extraRecipes[])
// ============================================================================

export interface NormalizedBuildingSlot {
  /** 'primary' for index 0, or slot.slotId for extraRecipes */
  slotId: string;
  isPrimary: boolean;
  index: number;
  buildingId: string;
  uptimePercent: number;
  autoDutyFromFlow?: boolean;
  autoDutyBasis?: AutoDutyBasis;
  autoDutyMaterialId?: string | null;
  enabledStages?: string[];
  stageConfigs?: Record<string, BuildingStageRuntimeConfig>;
  selectedFuelId?: string;
}

/**
 * Expand a BuildingEntry into its ordered list of recipe slots (index 0 = primary, 1..N = extraRecipes).
 */
export function getBuildingSlots(entry: BuildingEntry): NormalizedBuildingSlot[] {
  const slots: NormalizedBuildingSlot[] = [
    {
      slotId: 'primary',
      isPrimary: true,
      index: 0,
      buildingId: entry.buildingId,
      uptimePercent: entry.uptimePercent,
      autoDutyFromFlow: entry.autoDutyFromFlow,
      autoDutyBasis: entry.autoDutyBasis,
      autoDutyMaterialId: entry.autoDutyMaterialId,
      enabledStages: entry.enabledStages,
      stageConfigs: entry.stageConfigs,
      selectedFuelId: entry.selectedFuelId,
    },
  ];
  if (entry.extraRecipes && entry.extraRecipes.length > 0) {
    entry.extraRecipes.forEach((extra, idx) => {
      slots.push({
        slotId: extra.slotId || `extra_${idx + 1}`,
        isPrimary: false,
        index: idx + 1,
        buildingId: extra.buildingId,
        uptimePercent: extra.uptimePercent,
        autoDutyFromFlow: extra.autoDutyFromFlow,
        autoDutyBasis: extra.autoDutyBasis,
        autoDutyMaterialId: extra.autoDutyMaterialId,
        enabledStages: extra.enabledStages,
        stageConfigs: extra.stageConfigs,
        selectedFuelId: extra.selectedFuelId,
      });
    });
  }
  return slots;
}

export function hasMultipleRecipeSlots(entry: BuildingEntry): boolean {
  return Boolean(entry.extraRecipes && entry.extraRecipes.length > 0);
}

/**
 * Patch a specific slot (primary or extra) on a BuildingEntry cleanly without mutating the input.
 */
export function patchBuildingSlot(
  entry: BuildingEntry,
  slotIndex: number,
  patch: Partial<Omit<BuildingRecipeSlot, 'slotId'>>,
): BuildingEntry {
  if (slotIndex === 0) {
    return {
      ...entry,
      ...patch,
    };
  }
  const extras = entry.extraRecipes ? [...entry.extraRecipes] : [];
  const extraIdx = slotIndex - 1;
  if (extraIdx < 0 || extraIdx >= extras.length) return entry;
  extras[extraIdx] = {
    ...extras[extraIdx],
    ...patch,
  };
  return {
    ...entry,
    extraRecipes: extras,
  };
}

/**
 * Append a new recipe slot onto a physical BuildingEntry.
 */
export function appendBuildingRecipeSlot(
  entry: BuildingEntry,
  newSlot: Omit<BuildingRecipeSlot, 'slotId'> & { slotId?: string },
): BuildingEntry {
  const slotId =
    newSlot.slotId || `slot_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const extras = entry.extraRecipes ? [...entry.extraRecipes] : [];
  extras.push({
    slotId,
    buildingId: newSlot.buildingId,
    uptimePercent: newSlot.uptimePercent,
    autoDutyFromFlow: newSlot.autoDutyFromFlow,
    autoDutyBasis: newSlot.autoDutyBasis,
    autoDutyMaterialId: newSlot.autoDutyMaterialId,
    enabledStages: newSlot.enabledStages,
    stageConfigs: newSlot.stageConfigs,
    selectedFuelId: newSlot.selectedFuelId,
  });
  return {
    ...entry,
    extraRecipes: extras,
  };
}

/**
 * Remove a recipe slot from a BuildingEntry.
 * If slotIndex === 0 and extraRecipes exist, promotes extraRecipes[0] into the primary slot.
 */
export function removeBuildingRecipeSlot(entry: BuildingEntry, slotIndex: number): BuildingEntry {
  const extras = entry.extraRecipes ? [...entry.extraRecipes] : [];
  if (extras.length === 0) return entry;

  if (slotIndex === 0) {
    const [promoted, ...rest] = extras;
    return {
      ...entry,
      buildingId: promoted.buildingId,
      uptimePercent: promoted.uptimePercent,
      autoDutyFromFlow: promoted.autoDutyFromFlow,
      autoDutyBasis: promoted.autoDutyBasis,
      autoDutyMaterialId: promoted.autoDutyMaterialId,
      enabledStages: promoted.enabledStages,
      stageConfigs: promoted.stageConfigs,
      selectedFuelId: promoted.selectedFuelId,
      extraRecipes: rest.length > 0 ? rest : undefined,
    };
  }

  const extraIdx = slotIndex - 1;
  if (extraIdx < 0 || extraIdx >= extras.length) return entry;
  extras.splice(extraIdx, 1);
  return {
    ...entry,
    extraRecipes: extras.length > 0 ? extras : undefined,
  };
}

/**
 * When clicking one-click "补至 N 台" on an overloaded multi-recipe machine:
 * - Updates `count` to `nextCount`.
 * - Auto-duty slots automatically recalculate on the new count.
 * - Manual-duty slots scale their `uptimePercent` by `oldCount / nextCount` so total planned
 *   throughput stays constant while overload is immediately resolved!
 */
export function scaleBuildingCountResolvingOverload(
  entry: BuildingEntry,
  nextCount: number,
): BuildingEntry {
  const safeNext = Math.max(1, Math.round(nextCount));
  const oldCount = Math.max(1, entry.count || 1);
  if (!hasMultipleRecipeSlots(entry) || safeNext === oldCount) {
    return { ...entry, count: safeNext };
  }

  const ratio = oldCount / safeNext;
  const roundPct = (v: number) => {
    const clamped = Math.max(0, Math.min(100, v));
    return Math.round(clamped * 10) / 10;
  };

  const nextPrimaryUptime = entry.autoDutyFromFlow
    ? entry.uptimePercent
    : roundPct(entry.uptimePercent * ratio);

  const nextExtras = (entry.extraRecipes || []).map((slot) =>
    slot.autoDutyFromFlow
      ? slot
      : {
          ...slot,
          uptimePercent: roundPct(slot.uptimePercent * ratio),
        },
  );

  return {
    ...entry,
    count: safeNext,
    uptimePercent: nextPrimaryUptime,
    extraRecipes: nextExtras,
  };
}
