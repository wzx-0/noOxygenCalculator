import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Plus, Search, X } from 'lucide-react';
import type { DlcId } from '../../types/oni';
import {
  formatStorageTagZh,
  getStorageFilterGroups,
  getStorageFilterPresets,
  hasAutomatableComponent,
  supportsSweepOnlyToggle,
} from '../../utils/blueprint/storageFilterCatalog';

interface BlueprintStorageFilterPanelProps {
  /** Single defId or array of defIds (for multi-selection batch apply) */
  defIds: string[];
  enabledDlcs: DlcId[];
  selectedTags: string[];
  /** undefined means game default (for Conveyor Loader: true = auto-sweeper only) */
  automationOnly?: boolean;
  onlyFetchMarkedItems?: boolean;
  isBatchMode?: boolean;
  onChange: (patch: {
    storageFilterTags?: string[];
    automationOnly?: boolean;
    onlyFetchMarkedItems?: boolean;
  }) => void;
}

export const BlueprintStorageFilterPanel: React.FC<BlueprintStorageFilterPanelProps> = ({
  defIds,
  enabledDlcs,
  selectedTags,
  automationOnly,
  onlyFetchMarkedItems,
  isBatchMode = false,
  onChange,
}) => {
  const [search, setSearch] = useState('');
  const [customTag, setCustomTag] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  const groups = useMemo(() => getStorageFilterGroups(enabledDlcs), [enabledDlcs]);
  const presets = useMemo(() => getStorageFilterPresets(enabledDlcs), [enabledDlcs]);
  const showAutomatable = useMemo(
    () => defIds.some((id) => hasAutomatableComponent(id)),
    [defIds],
  );
  const showSweepOnly = useMemo(
    () => defIds.some((id) => supportsSweepOnlyToggle(id)),
    [defIds],
  );
  const isLoader = useMemo(
    () => defIds.some((id) => id === 'conveyor_loader' || id === 'ir_hp_conveyor_loader'),
    [defIds],
  );

  // For loader, game default automationOnly is true (only auto-sweeper);
  // for storage bin, game default automationOnly is false (duplicants can haul).
  const effectiveAutomationOnly = automationOnly ?? isLoader;
  const allowManualUse = !effectiveAutomationOnly;

  const selectedSet = useMemo(() => new Set(selectedTags), [selectedTags]);
  const q = search.trim().toLowerCase();

  const toggleTag = (tag: string) => {
    const next = new Set(selectedTags);
    if (next.has(tag)) next.delete(tag);
    else next.add(tag);
    const arr = Array.from(next);
    onChange({ storageFilterTags: arr.length > 0 ? arr : undefined });
  };

  const toggleGroupAll = (groupTags: string[]) => {
    const allSelected = groupTags.every((t) => selectedSet.has(t));
    const next = new Set(selectedTags);
    if (allSelected) {
      for (const t of groupTags) next.delete(t);
    } else {
      for (const t of groupTags) next.add(t);
    }
    const arr = Array.from(next);
    onChange({ storageFilterTags: arr.length > 0 ? arr : undefined });
  };

  const applyPreset = (tags: string[]) => {
    const next = Array.from(new Set(tags));
    onChange({ storageFilterTags: next.length > 0 ? next : undefined });
  };

  const handleAddCustomTag = () => {
    const clean = customTag.trim();
    if (!clean) return;
    if (!selectedSet.has(clean)) {
      onChange({ storageFilterTags: [...selectedTags, clean] });
    }
    setCustomTag('');
  };

  return (
    <div
      data-testid="bp-storage-filter-panel"
      className="rounded-lg border border-oni-bio/35 bg-oni-bio/5 p-2.5 space-y-2"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-oni-bio">
          {isBatchMode
            ? `批量物品筛选（${defIds.length} 个设备）`
            : isLoader
              ? '运输物品筛选（同步蓝图 Mod）'
              : '存储物品筛选（同步蓝图 Mod）'}
        </span>
        {selectedTags.length > 0 && (
          <button
            type="button"
            onClick={() => onChange({ storageFilterTags: undefined })}
            className="text-[10px] text-oni-text-muted hover:text-oni-heat transition-colors"
          >
            清空 ({selectedTags.length})
          </button>
        )}
      </div>

      {/* Automatable & Sweep Only toggles */}
      {(showAutomatable || showSweepOnly) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-oni-text-body">
          {showAutomatable && (
            <label className="flex items-center gap-1.5 cursor-pointer" title="对应游戏内 Automatable.automationOnly">
              <input
                type="checkbox"
                data-testid="bp-filter-allow-manual"
                checked={allowManualUse}
                onChange={(e) => onChange({ automationOnly: !e.target.checked })}
                className="rounded border-oni-border"
              />
              <span>允许人工搬运</span>
            </label>
          )}
          {showSweepOnly && (
            <label className="flex items-center gap-1.5 cursor-pointer" title="对应游戏内 Storage.onlyFetchMarkedItems">
              <input
                type="checkbox"
                data-testid="bp-filter-sweep-only"
                checked={Boolean(onlyFetchMarkedItems)}
                onChange={(e) => onChange({ onlyFetchMarkedItems: e.target.checked || undefined })}
                className="rounded border-oni-border"
              />
              <span>仅扫地</span>
            </label>
          )}
        </div>
      )}

      {/* Selected tags pills */}
      {selectedTags.length > 0 ? (
        <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto p-1.5 rounded border border-oni-border/70 bg-oni-bg/60">
          {selectedTags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-oni-bio/15 border border-oni-bio/40 text-[10px] text-oni-text-strong"
            >
              <span>{formatStorageTagZh(tag)}</span>
              <button
                type="button"
                onClick={() => toggleTag(tag)}
                className="hover:text-oni-heat"
                title={`移除 ${tag}`}
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          ))}
        </div>
      ) : (
        <div className="text-[10px] text-oni-text-subtle">
          未筛选物品（导出 Mod 时仅保留人工/扫地设置，不写入 TreeFilterable 过滤列表）。
        </div>
      )}

      {/* One-click presets */}
      <div className="flex flex-wrap gap-1">
        {presets.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => applyPreset(p.tags)}
            className="px-1.5 py-0.5 rounded border border-oni-border bg-oni-bg text-[10px] text-oni-text-body hover:border-oni-bio hover:text-oni-bio transition-colors"
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Search box */}
      <div className="relative">
        <Search className="w-3 h-3 text-oni-text-subtle absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          data-testid="bp-filter-search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="搜索物品名或 ONI Tag，如：铜 / Egg / Dirt"
          className="w-full pl-6 pr-6 py-1 rounded border border-oni-border bg-oni-bg text-[11px] text-oni-text placeholder:text-oni-text-subtle focus:outline-none focus:border-oni-bio"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 text-oni-text-subtle hover:text-oni-text-strong"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Grouped item checkbox tree */}
      <div className="max-h-48 overflow-y-auto space-y-1 pr-0.5">
        {groups.map((g) => {
          const items = q
            ? g.items.filter(
                (it) =>
                  it.nameZh.toLowerCase().includes(q) ||
                  it.tag.toLowerCase().includes(q) ||
                  (it.enName && it.enName.toLowerCase().includes(q)),
              )
            : g.items;
          if (items.length === 0) return null;
          const groupTags = g.items.map((it) => it.tag);
          const selectedCount = g.items.filter((it) => selectedSet.has(it.tag)).length;
          const isOpen = Boolean(q) || Boolean(expandedGroups[g.id]);
          const allChecked = selectedCount === g.items.length && g.items.length > 0;
          return (
            <div key={g.id} className="rounded border border-oni-border/60 bg-oni-bg/40 overflow-hidden">
              <div className="flex items-center justify-between gap-1 px-2 py-1 hover:bg-oni-surface-hover">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedGroups((prev) => ({ ...prev, [g.id]: !prev[g.id] }))
                  }
                  className="flex items-center gap-1 flex-1 min-w-0 text-left text-[11px] font-medium text-oni-text-strong"
                >
                  {isOpen ? (
                    <ChevronDown className="w-3 h-3 shrink-0 text-oni-text-subtle" />
                  ) : (
                    <ChevronRight className="w-3 h-3 shrink-0 text-oni-text-subtle" />
                  )}
                  <span className="truncate">{g.label}</span>
                  <span className="font-mono text-[10px] text-oni-text-subtle shrink-0">
                    {selectedCount > 0 ? `${selectedCount}/${g.items.length}` : g.items.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleGroupAll(groupTags)}
                  className={`px-1.5 py-0.5 rounded text-[10px] border transition-colors shrink-0 ${
                    allChecked
                      ? 'border-oni-bio/60 bg-oni-bio/15 text-oni-bio'
                      : 'border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-bio'
                  }`}
                >
                  {allChecked ? '取消' : '全选'}
                </button>
              </div>
              {isOpen && (
                <div className="px-2 pb-1.5 pt-1 border-t border-oni-border/40 grid grid-cols-2 gap-x-2 gap-y-1">
                  {items.map((it) => {
                    const checked = selectedSet.has(it.tag);
                    return (
                      <label
                        key={it.tag}
                        className="flex items-center gap-1.5 text-[10px] text-oni-text-body cursor-pointer min-w-0"
                        title={it.tag}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTag(it.tag)}
                          className="rounded border-oni-border shrink-0"
                        />
                        <span className="truncate">{it.nameZh}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Custom ONI Tag input for modded/unlisted items */}
      <div className="flex items-center gap-1 pt-0.5">
        <input
          type="text"
          value={customTag}
          onChange={(e) => setCustomTag(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAddCustomTag();
            }
          }}
          placeholder="自定义 ONI Tag（回车添加）"
          className="flex-1 min-w-0 px-2 py-1 rounded border border-oni-border bg-oni-bg font-mono text-[10px] text-oni-text placeholder:text-oni-text-subtle"
        />
        <button
          type="button"
          onClick={handleAddCustomTag}
          className="p-1 rounded border border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-bio hover:border-oni-bio"
          title="添加自定义 Tag"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
