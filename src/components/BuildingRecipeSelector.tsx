import React, { useMemo } from 'react';
import { Plus } from 'lucide-react';
import { ALL_MATERIAL_MAP, BuildingRecipeGroupInfo } from '../data/activeCatalog';
import type { TimeUnit } from '../types/oni';
import {
  buildOutputRecipeClusters,
  resolveClusterForBuilding,
} from '../utils/recipeGrouping';
import { EntityPicker, EntityPickerOption } from './EntityPicker';

interface BuildingRecipeSelectorProps {
  recipeGroup: BuildingRecipeGroupInfo;
  value: string;
  onChange: (nextBuildingId: string) => void;
  /** Materials currently produced/supplied inside the active module/workbench for priority highlighting */
  availableInputIds?: ReadonlySet<string>;
  /** Active display unit for tabular I/O rate comparisons */
  timeUnit?: TimeUnit;
  mode?: 'auto' | 'mobile' | 'desktop';
  compact?: boolean;
  /** Show inline "配方" / "原料" labels (defaults to true) */
  showLabels?: boolean;
  /** Optional handler to add another concurrent recipe slot on the same physical machine */
  onAddExtraRecipe?: () => void;
  addExtraLabel?: string;
  className?: string;
}

const DIRECT_PREFIX = '__direct__:';

/**
 * Unified two-tier building recipe selector:
 * - Tier 1 (配方/产物): merges sibling recipes sharing the same output material signature into
 *   a single clean option, while supporting direct raw-material search shortcuts in 1 click.
 * - Tier 2 (原料/入口): shown inline alongside Tier 1 whenever the chosen output has 2+ input
 *   routes, displaying each input's own icon, tabular I/O rates, conversion ratio, and
 *   highlighting/prioritizing inputs already supplied in the current module.
 */
export const BuildingRecipeSelector: React.FC<BuildingRecipeSelectorProps> = ({
  recipeGroup,
  value,
  onChange,
  availableInputIds,
  timeUnit = 'kg_per_cycle',
  mode = 'auto',
  compact = true,
  showLabels = true,
  onAddExtraRecipe,
  addExtraLabel = '加配方',
  className = '',
}) => {
  const clusters = useMemo(
    () => buildOutputRecipeClusters(recipeGroup, availableInputIds, timeUnit),
    [recipeGroup, availableInputIds, timeUnit],
  );

  const { cluster: activeCluster, route: activeRoute } = useMemo(
    () => resolveClusterForBuilding(clusters, value),
    [clusters, value],
  );

  // Tier 1 options: merged output clusters + searchOnly direct raw-material shortcuts
  const tier1Options = useMemo<EntityPickerOption[]>(() => {
    const primaryOpts: EntityPickerOption[] = clusters.map((c) => {
      const iconMat = c.iconMatId ? ALL_MATERIAL_MAP[c.iconMatId] : undefined;
      const firstB = c.routes[0]?.building;
      return {
        value: c.clusterKey,
        label: c.outputLabel,
        badge: c.badge,
        badgeColor: c.badgeColor,
        rightTag: c.hasModuleSuppliedRoute ? '模块有原料' : undefined,
        rightTagColor: 'var(--oni-bio)',
        highlight: c.hasModuleSuppliedRoute,
        subtitle: c.subtitle,
        subtitleMono: !c.isMerged,
        iconCategory: iconMat ? 'material' : 'building',
        iconEntityId: iconMat ? iconMat.id : firstB?.machineGroup || firstB?.id || c.defaultBuildingId,
        iconKey: iconMat ? iconMat.iconKey : firstB?.iconKey,
        accentColor: c.badgeColor,
        searchText: c.searchText,
      };
    });

    // Direct-jump shortcuts surfaced ONLY when user types a search query (e.g. "汗甜玉米" / "泥炭")
    const directShortcuts: EntityPickerOption[] = [];
    for (const c of clusters) {
      if (!c.isMerged) continue;
      for (const r of c.routes) {
        const inMat = r.inputIconMatId ? ALL_MATERIAL_MAP[r.inputIconMatId] : undefined;
        directShortcuts.push({
          value: `${DIRECT_PREFIX}${r.buildingId}`,
          label: `${r.inputLabel} → ${c.outputLabel}`,
          badge: r.ratioText ? `${r.dlcShort} · ${r.ratioText}` : `${r.dlcShort} · ${r.powerTag}`,
          badgeColor: r.dlcColor,
          rightTag: r.isModuleSupplied ? '模块已有' : r.ratioText,
          rightTagColor: r.isModuleSupplied ? 'var(--oni-bio)' : 'var(--oni-text-muted)',
          highlight: r.isModuleSupplied,
          subtitle: r.ioRateSummary,
          subtitleMono: true,
          searchOnly: true,
          group: '直达指定原料配方',
          iconCategory: r.inputIconKey || inMat ? 'material' : 'building',
          iconEntityId: inMat ? inMat.id : r.building.machineGroup || r.buildingId,
          iconKey: r.inputIconKey || (inMat ? inMat.iconKey : r.building.iconKey),
          accentColor: r.dlcColor,
          searchText: r.searchText,
        });
      }
    }

    return [...directShortcuts, ...primaryOpts];
  }, [clusters]);

  // Tier 2 options: individual input routes inside the currently selected merged output cluster
  const tier2Options = useMemo<EntityPickerOption[]>(() => {
    if (!activeCluster || !activeCluster.isMerged) return [];
    return activeCluster.routes.map((r) => {
      const inMat = r.inputIconMatId ? ALL_MATERIAL_MAP[r.inputIconMatId] : undefined;
      const badgeParts = [r.powerTag];
      if (r.isModuleSupplied && r.ratioText) {
        badgeParts.unshift(r.ratioText);
      }
      return {
        value: r.buildingId,
        label: r.inputLabel,
        badge: badgeParts.join(' · '),
        badgeColor: r.dlcColor,
        rightTag: r.isModuleSupplied ? '模块已有' : r.ratioText,
        rightTagColor: r.isModuleSupplied ? 'var(--oni-bio)' : 'var(--oni-oxygen)',
        highlight: r.isModuleSupplied,
        subtitle: r.ioRateSummary,
        subtitleMono: true,
        iconCategory: r.inputIconKey || inMat ? 'material' : 'building',
        iconEntityId: inMat ? inMat.id : r.building.machineGroup || r.buildingId,
        iconKey: r.inputIconKey || (inMat ? inMat.iconKey : r.building.iconKey),
        accentColor: r.dlcColor,
        searchText: r.searchText,
      };
    });
  }, [activeCluster]);

  const handleTier1Change = (selectedVal: string) => {
    if (selectedVal.startsWith(DIRECT_PREFIX)) {
      const directBuildingId = selectedVal.slice(DIRECT_PREFIX.length);
      onChange(directBuildingId);
      return;
    }
    const targetCluster = clusters.find((c) => c.clusterKey === selectedVal);
    if (!targetCluster) return;
    // Stay on current route if already inside this cluster; otherwise jump to best default (module-supplied first)
    if (targetCluster.routes.some((r) => r.buildingId === value)) return;
    onChange(targetCluster.defaultBuildingId);
  };

  if (!activeCluster) return null;

  const isMobileMode = mode === 'mobile';
  const isFoodSelector = Boolean(activeRoute?.building.foodSpec);
  const hideRedundantTier1 = clusters.length === 1 && activeCluster.isMerged;
  const tier2Label = isFoodSelector ? '食物' : '原料';
  const tier2Title = isFoodSelector
    ? `选择喂食食物 (${activeCluster.routes.length}种)`
    : `选择「${activeCluster.outputLabel}」原料入口 (${activeCluster.routes.length}种)`;
  const tier2Placeholder = isFoodSelector
    ? '搜食物名称（浆果糕、烤肉串、蘑菇乳蛋饼、米虱）或对比树液产出...'
    : '搜原料名称或对比产出效率...';

  if (isMobileMode) {
    return (
      <div className={`flex flex-col gap-1.5 w-full min-w-0 ${className}`}>
        {/* Tier 1: Product / Output Selector (hidden when machine only has 1 merged output cluster) */}
        {!hideRedundantTier1 && (
          <div className="flex items-center gap-2 w-full min-w-0">
            {showLabels && (
              <span className="w-8 text-xs font-medium text-oni-text-subtle shrink-0 whitespace-nowrap">
                {activeCluster.isMerged ? '产物' : '配方'}
              </span>
            )}
            <EntityPicker
              mode={mode}
              compact={compact}
              popoverMinWidth={460}
              popoverMaxWidth={580}
              options={tier1Options}
              value={activeCluster.clusterKey}
              onChange={handleTier1Change}
              title={`切换「${recipeGroup.machineName}」产物 / 配方`}
              searchPlaceholder="搜产物或直接输原料名（如汗甜玉米、泥炭）..."
              ariaLabel={`${recipeGroup.machineName} 产物与配方切换`}
              className="flex-1 min-w-0"
            />
          </div>
        )}

        {/* Tier 2: Input / Food Selector (Full-width mobile row) */}
        {activeCluster.isMerged && activeRoute && (
          <div className="flex items-center gap-2 w-full min-w-0">
            {showLabels && (
              <span
                className={`w-8 text-xs shrink-0 whitespace-nowrap ${
                  activeRoute.isModuleSupplied
                    ? 'text-oni-bio font-semibold'
                    : 'font-medium text-oni-text-subtle'
                }`}
              >
                {tier2Label}
              </span>
            )}
            <EntityPicker
              mode={mode}
              compact={compact}
              popoverMinWidth={460}
              popoverMaxWidth={580}
              options={tier2Options}
              value={activeRoute.buildingId}
              onChange={onChange}
              title={tier2Title}
              searchPlaceholder={tier2Placeholder}
              ariaLabel={`${activeCluster.outputLabel} ${tier2Label}切换`}
              accentClass={
                activeRoute.isModuleSupplied
                  ? 'border-oni-bio/50 focus:border-oni-bio'
                  : 'focus:border-oni-oxygen'
              }
              className="flex-1 min-w-0"
            />
          </div>
        )}

        {/* Optional "+ Add Concurrent Recipe" Action */}
        {onAddExtraRecipe && (
          <button
            type="button"
            onClick={onAddExtraRecipe}
            title={`在同一台「${recipeGroup.machineName}」上追加并行配方（效率相加，共享台数与建材）`}
            className="inline-flex items-center justify-center gap-1 min-h-[38px] px-3 rounded-lg border border-dashed border-oni-border-strong bg-oni-surface text-xs font-medium text-oni-text-muted hover:text-oni-oxygen hover:border-oni-oxygen/60 transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{addExtraLabel}</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className={`flex flex-wrap items-center gap-2 min-w-0 ${className}`}>
      {/* Tier 1: Product / Output Selector (hidden when machine only has 1 merged output cluster) */}
      {!hideRedundantTier1 && (
        <div className="flex items-center gap-1.5 min-w-0 flex-1 basis-[156px] max-w-[260px]">
          {showLabels && (
            <span className="text-xs font-medium text-oni-text-subtle shrink-0 whitespace-nowrap">
              {activeCluster.isMerged ? '产物' : '配方'}
            </span>
          )}
          <EntityPicker
            mode={mode}
            compact={compact}
            popoverMinWidth={460}
            popoverMaxWidth={580}
            options={tier1Options}
            value={activeCluster.clusterKey}
            onChange={handleTier1Change}
            title={`切换「${recipeGroup.machineName}」产物 / 配方`}
            searchPlaceholder="搜产物或直接输原料名（如汗甜玉米、泥炭）..."
            ariaLabel={`${recipeGroup.machineName} 产物与配方切换`}
            className="w-full min-w-[120px]"
          />
        </div>
      )}

      {/* Tier 2: Input / Food Selector (only when output cluster has 2+ input routes) */}
      {activeCluster.isMerged && activeRoute && (
        <div
          className={`flex items-center gap-1.5 min-w-0 flex-1 ${
            hideRedundantTier1 ? 'basis-[220px] max-w-[340px]' : 'basis-[132px] max-w-[220px]'
          }`}
        >
          {showLabels && (
            <span
              className={`text-xs shrink-0 whitespace-nowrap ${
                activeRoute.isModuleSupplied ? 'text-oni-bio font-semibold' : 'font-medium text-oni-text-subtle'
              }`}
            >
              {tier2Label}
            </span>
          )}
          <EntityPicker
            mode={mode}
            compact={compact}
            popoverMinWidth={460}
            popoverMaxWidth={580}
            options={tier2Options}
            value={activeRoute.buildingId}
            onChange={onChange}
            title={tier2Title}
            searchPlaceholder={tier2Placeholder}
            ariaLabel={`${activeCluster.outputLabel} ${tier2Label}切换`}
            accentClass={
              activeRoute.isModuleSupplied ? 'border-oni-bio/50 focus:border-oni-bio' : 'focus:border-oni-oxygen'
            }
            className="w-full min-w-[104px]"
          />
        </div>
      )}

      {/* Optional "+ Add Concurrent Recipe" Action */}
      {onAddExtraRecipe && (
        <button
          type="button"
          onClick={onAddExtraRecipe}
          title={`在同一台「${recipeGroup.machineName}」上追加并行配方（效率相加，共享台数与建材）`}
          className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-dashed border-oni-border-strong bg-oni-surface text-oni-text-muted hover:text-oni-oxygen hover:border-oni-oxygen/60 transition-colors whitespace-nowrap shrink-0 font-medium text-xs"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{addExtraLabel}</span>
        </button>
      )}
    </div>
  );
};
