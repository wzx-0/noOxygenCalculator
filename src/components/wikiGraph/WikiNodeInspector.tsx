import React from 'react';
import { Crosshair, ExternalLink, Plus } from 'lucide-react';
import type { BuildingRecipe, TimeUnit, WikiGraphEdge, WikiGraphNode } from '../../types/oni';
import { formatRate } from '../../utils/calculations';
import { resolveWikiNodeIconMeta } from '../../utils/entityIcons';
import { EntityIcon } from '../EntityIcon';
import { NODE_STYLE } from './graphGeometry';

export interface WikiNodeInspectorProps {
  selectedNode: WikiGraphNode;
  selectedIncoming: WikiGraphEdge[];
  selectedOutgoing: WikiGraphEdge[];
  nodeMap: Map<string, WikiGraphNode>;
  activeBuildingMap: Record<string, BuildingRecipe>;
  timeUnit: TimeUnit;
  workbenchCountMap: Map<string, number>;
  onSelectNeighborNode: (targetId: string, targetNode: WikiGraphNode | undefined) => void;
  onAddNodeToWorkbench: (node: WikiGraphNode) => void;
  onReRootMindMap: (nodeId: string) => void;
  onDeepTraceNode: (node: WikiGraphNode) => void;
  onSetAsDesignerTarget: (node: WikiGraphNode, direction: 'upstream' | 'downstream') => void;
}

export const WikiNodeInspector: React.FC<WikiNodeInspectorProps> = React.memo(
  ({
    selectedNode,
    selectedIncoming,
    selectedOutgoing,
    nodeMap,
    activeBuildingMap,
    timeUnit,
    workbenchCountMap,
    onSelectNeighborNode,
    onAddNodeToWorkbench,
    onReRootMindMap,
    onDeepTraceNode,
    onSetAsDesignerTarget,
  }) => {
    const selIcon = resolveWikiNodeIconMeta(selectedNode, activeBuildingMap);

    return (
      <section className="rounded-lg border border-oni-border bg-oni-surface p-4 space-y-3 overflow-hidden">
        {/* Header: Entity icon + Name + compact Wiki external link */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <EntityIcon
              category={selIcon.category}
              entityId={selIcon.entityId}
              iconKey={selIcon.iconKey}
              name={selectedNode.label}
              accentColor={NODE_STYLE[selectedNode.type].accent}
              size={48}
              className="mt-0.5 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className="text-xs font-semibold"
                  style={{ color: NODE_STYLE[selectedNode.type].accent }}
                >
                  {NODE_STYLE[selectedNode.type].label}
                </span>
                <span className="text-sm font-bold text-oni-text-strong break-words">
                  {selectedNode.label}
                </span>
                <span className="text-xs font-mono text-oni-text-subtle break-all">
                  {selectedNode.enLabel}
                </span>
              </div>
              {selectedNode.wikiNote && (
                <p className="text-xs text-oni-text-muted mt-1 leading-relaxed break-words">
                  {selectedNode.wikiNote}
                </p>
              )}
            </div>
          </div>

          {selectedNode.wikiUrl && (
            <a
              href={selectedNode.wikiUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-oni-border text-xs text-oni-text-muted hover:text-oni-text-strong whitespace-nowrap shrink-0"
              title="打开 Wiki 词条"
            >
              <span>Wiki</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        {/* Core Input / Output Rates */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-2.5 border-t border-oni-border">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-oni-oxygen mb-1.5">
              上游来源 / 消耗原料 ({selectedIncoming.length})
            </div>
            {selectedIncoming.length === 0 ? (
              <div className="text-oni-text-subtle">原始开采 / 自然资源 / 起点源头</div>
            ) : (
              <ul className="space-y-1.5 font-mono tabular-nums max-h-36 overflow-y-auto pr-1">
                {selectedIncoming.map((e) => {
                  const src = nodeMap.get(e.source);
                  const srcIcon = src ? resolveWikiNodeIconMeta(src, activeBuildingMap) : null;
                  return (
                    <li
                      key={e.id}
                      className="flex items-center justify-between gap-2 text-oni-text-body min-w-0"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectNeighborNode(e.source, src)}
                        title={
                          src?.type === 'material'
                            ? '点击在导图中展开该物质并探查其用途与其他来源'
                            : '点击聚焦并展开该节点'
                        }
                        className="inline-flex items-center gap-2 min-w-0 font-sans text-left hover:text-oni-oxygen"
                      >
                        {src && srcIcon && (
                          <EntityIcon
                            category={srcIcon.category}
                            entityId={srcIcon.entityId}
                            iconKey={srcIcon.iconKey}
                            name={src.label}
                            accentColor={NODE_STYLE[src.type].accent}
                            size={24}
                          />
                        )}
                        <span className="truncate">{src?.label || e.source}</span>
                      </button>
                      <span className="text-oni-oxygen shrink-0">
                        {e.note || formatRate(e.ratePerCycle, e.materialId, timeUnit)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="min-w-0">
            <div className="text-xs font-semibold text-oni-bio mb-1.5">
              下游去向 / 可转化产物 ({selectedOutgoing.length})
            </div>
            {selectedOutgoing.length === 0 ? (
              <div className="text-oni-text-subtle">终端产品 / 建筑材料</div>
            ) : (
              <ul className="space-y-1.5 font-mono tabular-nums max-h-36 overflow-y-auto pr-1">
                {selectedOutgoing.map((e) => {
                  const tgt = nodeMap.get(e.target);
                  const tgtIcon = tgt ? resolveWikiNodeIconMeta(tgt, activeBuildingMap) : null;
                  return (
                    <li
                      key={e.id}
                      className="flex items-center justify-between gap-2 text-oni-text-body min-w-0"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectNeighborNode(e.target, tgt)}
                        title={
                          tgt?.type === 'material'
                            ? '点击在导图中展开该产物/副产物并探查其用途与其他来源'
                            : '点击聚焦并展开该节点'
                        }
                        className="inline-flex items-center gap-2 min-w-0 font-sans text-left hover:text-oni-bio"
                      >
                        {tgt && tgtIcon && (
                          <EntityIcon
                            category={tgtIcon.category}
                            entityId={tgtIcon.entityId}
                            iconKey={tgtIcon.iconKey}
                            name={tgt.label}
                            accentColor={NODE_STYLE[tgt.type].accent}
                            size={24}
                          />
                        )}
                        <span className="truncate">{tgt?.label || e.target}</span>
                      </button>
                      <span className="text-oni-bio shrink-0">
                        {e.note || formatRate(e.ratePerCycle, e.materialId, timeUnit)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Action Block */}
        <div className="pt-2.5 border-t border-oni-border flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
          {selectedNode.type !== 'material' && (
            <button
              type="button"
              onClick={() => onAddNodeToWorkbench(selectedNode)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-md bg-oni-bio hover:bg-oni-bio-hover text-oni-on-accent text-ui font-bold whitespace-nowrap transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {workbenchCountMap.has(selectedNode.id)
                  ? `模块 +1 (已入 ${workbenchCountMap.get(selectedNode.id)})`
                  : '加入模块计算'}
              </span>
            </button>
          )}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => onReRootMindMap(selectedNode.id)}
              className="inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-md border border-oni-mod/60 bg-oni-mod/15 text-oni-mod-soft hover:bg-oni-mod/25 text-xs font-medium whitespace-nowrap"
              title="以该节点为中心生成全新思维导图（同时展示其用途与其他来源）"
            >
              <Crosshair className="w-3.5 h-3.5 shrink-0" />
              <span>以此为中心</span>
            </button>
            <button
              type="button"
              onClick={() => onDeepTraceNode(selectedNode)}
              className="inline-flex items-center justify-center h-8 px-2.5 rounded-md border border-oni-border bg-oni-bg text-oni-text-body hover:text-oni-text-strong text-xs font-medium whitespace-nowrap"
              title="以该节点为中心展开 4 跳（2级深链）全库关联导图"
            >
              深挖链路 (4跳)
            </button>
            <button
              type="button"
              onClick={() => onSetAsDesignerTarget(selectedNode, 'upstream')}
              className="inline-flex items-center justify-center h-8 px-2.5 rounded-md border border-oni-oxygen/50 bg-oni-oxygen/10 text-oni-oxygen hover:bg-oni-oxygen/20 text-xs font-medium whitespace-nowrap"
            >
              我要产出它
            </button>
            <button
              type="button"
              onClick={() => onSetAsDesignerTarget(selectedNode, 'downstream')}
              className="inline-flex items-center justify-center h-8 px-2.5 rounded-md border border-oni-bio/50 bg-oni-bio/10 text-oni-bio hover:bg-oni-bio/20 text-xs font-medium whitespace-nowrap"
            >
              我有它做输入
            </button>
          </div>
        </div>
      </section>
    );
  },
);

WikiNodeInspector.displayName = 'WikiNodeInspector';
