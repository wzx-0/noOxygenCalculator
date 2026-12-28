import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Infinity as InfinityIcon,
  Minus,
  Pause,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  ALL_MATERIAL_MAP,
  type BuildingRecipeGroupInfo,
  getActiveBuildingMap,
} from '../../data/activeCatalog';
import {
  buildOutputRecipeClusters,
  resolveClusterForBuilding,
} from '../../utils/recipeGrouping';
import { computeRecipeQueueWeights } from '../../utils/blueprint/workbenchSync';
import type { BlueprintRecipeQueueItem } from '../../types/blueprint';
import type { DlcId, TimeUnit } from '../../types/oni';
import { EntityIcon } from '../EntityIcon';

interface BlueprintRecipeQueuePanelProps {
  recipeGroup: BuildingRecipeGroupInfo;
  catalogBuildingId: string;
  recipeQueue?: BlueprintRecipeQueueItem[];
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
  onChange: (patch: {
    catalogBuildingId?: string;
    recipeQueue?: BlueprintRecipeQueueItem[];
  }) => void;
}

function makeQueueId(): string {
  return `rq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * ONI ComplexFabricator-style Recipe Queue Panel for the Blueprint Inspector:
 * 1. Product-first grouping (reusing Workbench's buildOutputRecipeClusters)
 * 2. Supports multiple concurrent/queued recipes per machine
 * 3. Per-recipe production target: Loop Forever (∞) or Fixed Count (N 次 with +/-)
 */
export const BlueprintRecipeQueuePanel: React.FC<BlueprintRecipeQueuePanelProps> = ({
  recipeGroup,
  catalogBuildingId,
  recipeQueue,
  enabledDlcs,
  timeUnit,
  onChange,
}) => {
  const activeBuildingMap = useMemo(() => getActiveBuildingMap(enabledDlcs), [enabledDlcs]);
  const clusters = useMemo(
    () => buildOutputRecipeClusters(recipeGroup, undefined, timeUnit),
    [recipeGroup, timeUnit],
  );

  const effectiveQueue = useMemo<BlueprintRecipeQueueItem[]>(() => {
    if (recipeQueue && recipeQueue.length > 0) return recipeQueue;
    const fallbackId = catalogBuildingId || recipeGroup.options[0]?.buildingId || '';
    if (!fallbackId) return [];
    return [
      {
        id: 'default',
        catalogBuildingId: fallbackId,
        mode: 'forever',
        count: 1,
        enabled: true,
      },
    ];
  }, [recipeQueue, catalogBuildingId, recipeGroup.options]);

  const primaryCluster = useMemo(
    () => resolveClusterForBuilding(clusters, effectiveQueue[0]?.catalogBuildingId || catalogBuildingId).cluster,
    [clusters, effectiveQueue, catalogBuildingId],
  );

  const [expandedClusterKey, setExpandedClusterKey] = useState<string>(
    () => primaryCluster?.clusterKey || clusters[0]?.clusterKey || '',
  );
  const [showPicker, setShowPicker] = useState<boolean>(clusters.length > 1 || effectiveQueue.length <= 1);

  const weights = useMemo(
    () => computeRecipeQueueWeights(effectiveQueue, activeBuildingMap),
    [effectiveQueue, activeBuildingMap],
  );
  const weightById = useMemo(() => {
    const map = new Map<string, number>();
    for (const w of weights) map.set(w.id, w.share);
    return map;
  }, [weights]);

  const queueByBuildingId = useMemo(() => {
    const map = new Map<string, BlueprintRecipeQueueItem>();
    for (const item of effectiveQueue) {
      if (!map.has(item.catalogBuildingId)) {
        map.set(item.catalogBuildingId, item);
      }
    }
    return map;
  }, [effectiveQueue]);

  const commitQueue = (nextQueue: BlueprintRecipeQueueItem[]) => {
    const firstEnabled = nextQueue.find((i) => i.enabled !== false) || nextQueue[0];
    onChange({
      catalogBuildingId: firstEnabled?.catalogBuildingId || catalogBuildingId,
      recipeQueue: nextQueue,
    });
  };

  const handleAddOrFocusRecipe = (buildingId: string, mode: 'forever' | 'count' = 'forever') => {
    const existingIdx = effectiveQueue.findIndex((i) => i.catalogBuildingId === buildingId);
    if (existingIdx >= 0) {
      const existing = effectiveQueue[existingIdx];
      const next = effectiveQueue.map((item, idx) =>
        idx === existingIdx
          ? {
              ...item,
              enabled: true,
              count: item.mode === 'count' ? Math.max(1, (item.count || 1) + 1) : item.count,
            }
          : item,
      );
      commitQueue(existing.enabled === false || existing.mode === 'count' ? next : effectiveQueue);
      return;
    }
    const nextItem: BlueprintRecipeQueueItem = {
      id: makeQueueId(),
      catalogBuildingId: buildingId,
      mode,
      count: 1,
      enabled: true,
    };
    const normalizedCurrent = effectiveQueue.map((i) =>
      i.id === 'default' ? { ...i, id: makeQueueId() } : i,
    );
    commitQueue([...normalizedCurrent, nextItem]);
  };

  const handleReplaceSingleWithRecipe = (buildingId: string) => {
    const first = effectiveQueue[0];
    if (effectiveQueue.length <= 1) {
      commitQueue([
        {
          id: first?.id && first.id !== 'default' ? first.id : makeQueueId(),
          catalogBuildingId: buildingId,
          mode: first?.mode ?? 'forever',
          count: first?.count ?? 1,
          enabled: true,
        },
      ]);
    } else {
      handleAddOrFocusRecipe(buildingId, 'forever');
    }
  };

  const handleUpdateItem = (id: string, patch: Partial<BlueprintRecipeQueueItem>) => {
    const next = effectiveQueue.map((item) => {
      const normalizedId = item.id === 'default' ? 'default' : item.id;
      if (normalizedId !== id) return item;
      return {
        ...item,
        id: item.id === 'default' ? makeQueueId() : item.id,
        ...patch,
      };
    });
    commitQueue(next);
  };

  const handleRemoveItem = (id: string) => {
    if (effectiveQueue.length <= 1) return;
    const next = effectiveQueue.filter((item) => item.id !== id);
    if (next.length > 0) commitQueue(next);
  };

  const activeClusterKey = clusters.some((c) => c.clusterKey === expandedClusterKey)
    ? expandedClusterKey
    : primaryCluster?.clusterKey || clusters[0]?.clusterKey || '';

  return (
    <div
      data-testid="bp-recipe-queue-panel"
      className="rounded-lg border border-oni-border bg-oni-bg/40 overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 border-b border-oni-border/70 bg-oni-bg/70">
        <span className="text-[11px] font-semibold text-oni-text-strong">
          工作台联动配方队列（{effectiveQueue.filter((i) => i.enabled !== false).length} 项启用）
        </span>
        <button
          type="button"
          onClick={() => setShowPicker((v) => !v)}
          className="inline-flex items-center gap-0.5 text-[10px] font-medium text-oni-oxygen hover:underline whitespace-nowrap"
        >
          {showPicker ? (
            <>
              <ChevronDown className="w-3 h-3" />
              <span>收起配方库</span>
            </>
          ) : (
            <>
              <ChevronRight className="w-3 h-3" />
              <span>+ 添加/切换配方</span>
            </>
          )}
        </button>
      </div>

      {/* 1. Active Production Queue */}
      <div className="divide-y divide-oni-border/60">
        {effectiveQueue.map((item) => {
          const b = activeBuildingMap[item.catalogBuildingId];
          if (!b) return null;
          const isEnabled = item.enabled !== false;
          const share = weightById.get(item.id) ?? 0;
          const { cluster, route } = resolveClusterForBuilding(clusters, item.catalogBuildingId);
          const displayTitle = cluster?.isMerged
            ? `${cluster.outputLabel}`
            : route?.cleanRecipeLabel || b.recipeLabel || b.name;
          const inputMat = route?.inputIconMatId ? ALL_MATERIAL_MAP[route.inputIconMatId] : undefined;

          return (
            <div
              key={item.id}
              data-testid={`bp-queue-item-${item.catalogBuildingId}`}
              className={`p-2 space-y-1.5 transition-opacity ${
                isEnabled ? 'bg-oni-surface/60' : 'bg-oni-bg/40 opacity-55'
              }`}
            >
              <div className="flex items-start justify-between gap-1.5">
                <div className="flex items-start gap-1.5 min-w-0">
                  <EntityIcon
                    category={cluster?.iconMatId || inputMat ? 'material' : 'building'}
                    entityId={cluster?.iconMatId || inputMat?.id || b.machineGroup || b.id}
                    name={displayTitle}
                    size={24}
                    className="shrink-0 mt-0.5 rounded"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 flex-wrap">
                      <span className="text-[11px] font-semibold text-oni-text-strong truncate">
                        {displayTitle}
                      </span>
                      {cluster?.isMerged && route && (
                        <span className="px-1 py-0 rounded text-[9px] bg-oni-oxygen/10 border border-oni-oxygen/30 text-oni-oxygen font-medium">
                          {route.inputLabel}
                        </span>
                      )}
                    </div>
                    {route && (
                      <div className="text-[10px] font-mono tabular-nums text-oni-text-muted leading-snug">
                        {route.ioRateSummary}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleUpdateItem(item.id, { enabled: !isEnabled })}
                    title={isEnabled ? '暂停此配方' : '启用此配方'}
                    className="p-1 rounded hover:bg-oni-surface-hover text-oni-text-muted hover:text-oni-oxygen"
                  >
                    {isEnabled ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  </button>
                  {effectiveQueue.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item.id)}
                      title="移除此配方"
                      className="p-1 rounded hover:bg-oni-heat/15 text-oni-text-muted hover:text-oni-heat"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* Production target: Forever (∞) vs Fixed Count (N 次) */}
              <div className="flex items-center justify-between gap-1.5 flex-wrap">
                <div className="inline-flex items-center rounded border border-oni-border bg-oni-bg overflow-hidden">
                  <button
                    type="button"
                    data-testid={`bp-queue-forever-${item.catalogBuildingId}`}
                    onClick={() => handleUpdateItem(item.id, { mode: 'forever' })}
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                      item.mode === 'forever'
                        ? 'bg-oni-oxygen/20 text-oni-oxygen font-semibold'
                        : 'text-oni-text-muted hover:text-oni-text-strong'
                    }`}
                    title="持续循环生产"
                  >
                    <InfinityIcon className="w-3 h-3" />
                    <span>循环</span>
                  </button>
                  <button
                    type="button"
                    data-testid={`bp-queue-count-mode-${item.catalogBuildingId}`}
                    onClick={() =>
                      handleUpdateItem(item.id, {
                        mode: 'count',
                        count: Math.max(1, item.count || 1),
                      })
                    }
                    className={`px-1.5 py-0.5 text-[10px] font-medium border-l border-oni-border transition-colors ${
                      item.mode === 'count'
                        ? 'bg-amber-500/20 text-amber-300 font-semibold'
                        : 'text-oni-text-muted hover:text-oni-text-strong'
                    }`}
                    title="指定生产目标次数"
                  >
                    定次
                  </button>
                </div>

                {item.mode === 'count' ? (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateItem(item.id, {
                          count: Math.max(1, (item.count || 1) - 1),
                        })
                      }
                      className="p-0.5 rounded border border-oni-border bg-oni-bg hover:border-oni-oxygen text-oni-text-muted hover:text-oni-oxygen"
                      title="减少 1 次"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={999}
                      value={item.count || 1}
                      onChange={(e) => {
                        const v = Math.max(1, Math.min(999, Math.round(Number(e.target.value) || 1)));
                        handleUpdateItem(item.id, { count: v });
                      }}
                      className="w-11 px-1 py-0.5 text-center rounded border border-oni-border bg-oni-bg text-[11px] font-mono tabular-nums text-oni-text-strong"
                    />
                    <span className="text-[10px] text-oni-text-muted">次</span>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateItem(item.id, {
                          count: Math.min(999, (item.count || 1) + 1),
                        })
                      }
                      className="p-0.5 rounded border border-oni-border bg-oni-bg hover:border-oni-oxygen text-oni-text-muted hover:text-oni-oxygen"
                      title="增加 1 次"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateItem(item.id, {
                          count: Math.min(999, (item.count || 1) + 5),
                        })
                      }
                      className="px-1 py-0.5 rounded border border-oni-border bg-oni-bg hover:border-oni-oxygen text-[9px] font-mono text-oni-text-muted hover:text-oni-oxygen"
                      title="增加 5 次"
                    >
                      +5
                    </button>
                  </div>
                ) : (
                  <span className="text-[10px] font-mono tabular-nums text-oni-text-subtle">
                    {isEnabled ? `联动占比 ${Math.round(share * 100)}%` : '已暂停'}
                  </span>
                )}
              </div>
              {item.mode === 'count' && isEnabled && (
                <div className="text-[10px] font-mono tabular-nums text-amber-300/90">
                  目标：{item.count || 1} 次 · 工作台联动占比 {Math.round(share * 100)}%
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* 2. Product-Grouped Recipe Library */}
      {showPicker && (
        <div className="border-t border-oni-border/80 bg-oni-bg/60 p-2 space-y-2">
          <div className="text-[10px] font-semibold text-oni-text-subtle">
            按产物分组选择（点「加入」可并行多配方）
          </div>

          {/* Tier 1: Product Cluster Chips */}
          {clusters.length > 1 && (
            <div className="flex flex-wrap gap-1">
              {clusters.map((c) => {
                const isActive = c.clusterKey === activeClusterKey;
                const queuedCount = c.routes.filter((r) => queueByBuildingId.has(r.buildingId)).length;
                return (
                  <button
                    key={c.clusterKey}
                    type="button"
                    data-testid={`bp-product-group-${c.clusterKey}`}
                    onClick={() => setExpandedClusterKey(c.clusterKey)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] transition-colors ${
                      isActive
                        ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                        : 'border-oni-border bg-oni-surface text-oni-text-body hover:border-oni-oxygen/50'
                    }`}
                  >
                    {c.iconMatId && (
                      <EntityIcon
                        category="material"
                        entityId={c.iconMatId}
                        name={c.outputLabel}
                        size={20}
                        className="shrink-0 scale-75 -mx-0.5"
                      />
                    )}
                    <span className="truncate max-w-[110px]">{c.outputLabel}</span>
                    {c.isMerged && (
                      <span className="text-[9px] font-mono opacity-75">({c.routes.length})</span>
                    )}
                    {queuedCount > 0 && (
                      <span className="w-1.5 h-1.5 rounded-full bg-oni-bio shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Tier 2: Routes under the selected Product Cluster */}
          {(() => {
            const activeCluster = clusters.find((c) => c.clusterKey === activeClusterKey) || clusters[0];
            if (!activeCluster) return null;
            return (
              <div className="space-y-1 max-h-52 overflow-y-auto pr-0.5">
                {activeCluster.routes.map((r) => {
                  const queued = queueByBuildingId.get(r.buildingId);
                  const inMat = r.inputIconMatId ? ALL_MATERIAL_MAP[r.inputIconMatId] : undefined;
                  return (
                    <div
                      key={r.buildingId}
                      className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-md border text-[11px] ${
                        queued
                          ? 'border-oni-bio/45 bg-oni-bio/10'
                          : 'border-oni-border/70 bg-oni-surface/75'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleReplaceSingleWithRecipe(r.buildingId)}
                        className="flex items-center gap-1.5 min-w-0 flex-1 text-left"
                        title={effectiveQueue.length <= 1 ? '切换为该配方' : '加入配方队列'}
                      >
                        <EntityIcon
                          category={r.inputIconKey || inMat ? 'material' : 'building'}
                          entityId={inMat ? inMat.id : r.building.machineGroup || r.buildingId}
                          name={r.inputLabel}
                          size={20}
                          className="shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1">
                            <span className="font-medium text-oni-text-strong truncate">
                              {r.inputLabel}
                            </span>
                            {r.dlcShort && r.dlcShort !== '本体' && (
                              <span className="text-[9px] px-1 rounded bg-oni-bg border border-oni-border text-oni-text-subtle shrink-0">
                                {r.dlcShort}
                              </span>
                            )}
                          </div>
                          <div className="text-[9px] font-mono tabular-nums text-oni-text-muted truncate">
                            {r.ioRateSummary}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        data-testid={`bp-add-recipe-${r.buildingId}`}
                        onClick={() => handleAddOrFocusRecipe(r.buildingId, 'forever')}
                        className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[10px] font-medium shrink-0 whitespace-nowrap transition-colors ${
                          queued
                            ? 'border-oni-bio/60 bg-oni-bio/15 text-oni-bio'
                            : 'border-oni-border bg-oni-bg text-oni-text-body hover:border-oni-oxygen hover:text-oni-oxygen'
                        }`}
                        title={queued ? '已在队列中' : '添加至多配方队列'}
                      >
                        <Plus className="w-3 h-3" />
                        <span>{queued ? '已在队列' : '加入'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
};
