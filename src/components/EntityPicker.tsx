import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { EntityIcon } from './EntityIcon';
import type { EntityIconCategory } from '../utils/entityIcons';
import { usePlatformMode } from '../utils/platformMode';

export interface PickerAutoAlignPlan {
  kind: 'deficit' | 'available';
  /** Suggested physical entity count (buildings / critters / plants) */
  suggestedCount: number;
  /** Suggested operating efficiency / uptime percent (1..100, used by buildings) */
  suggestedUptimePercent?: number;
  /** Auto-duty direction for workbench buildings ('demand' for deficit, 'supply' for available) */
  autoDutyBasis?: 'supply' | 'demand';
  /** Target materialId driving auto-duty alignment (when applicable) */
  autoDutyMaterialId?: string;
  /** Optional matched fuel materialId for buildings with fuelOptions */
  matchedFuelId?: string;
  /** Concise alignment preview text, e.g. '2台·94%' / '4只' / '8株' */
  summaryLabel: string;
}

export interface EntityPickerOption {
  value: string;
  label: string;
  /** Quiet source / DLC / domain text shown inline (never boxed pill clutter) */
  badge?: string;
  badgeColor?: string;
  /** Optional right-aligned quiet tabular text (e.g. conversion ratio or module supply marker) */
  rightTag?: string;
  rightTagColor?: string;
  /** Subtle surface highlight for context-prioritized rows (e.g. deficit producers or available-input consumers) */
  highlight?: boolean;
  /** Semantic tint when highlight is true (defaults to 'bio') */
  highlightTone?: 'bio' | 'heat' | 'oxygen';
  /** Render subtitle in tabular monospace font for rate/ratio comparisons */
  subtitleMono?: boolean;
  /** Hidden when search is empty; surfaces only when user searches (for direct shortcut jumping) */
  searchOnly?: boolean;
  /** Concise second-line summary (recipe IO, temp/rate, diet, etc.) */
  subtitle?: string;
  /** Optional group header & quick-filter category */
  group?: string;
  /** Compact label for the horizontal filter tab when group header is longer */
  groupShortLabel?: string;
  /** Semantic accent tone for pinned recommendation groups & filter tabs */
  groupTone?: 'bio' | 'heat' | 'oxygen';
  /** Deduplication key applied while searching in 'all' view so recommended + regular clones don't repeat */
  dedupeKey?: string;
  /** Key identifying a collapsed multi-recipe/multi-diet parent option (suppressed during material search when child recipe hits match) */
  searchParentKey?: string;
  /** Parent key that this searchOnly child recipe/fuel/diet shortcut belongs to */
  searchChildOfKey?: string;
  /** Name-only search text for a collapsed parent (if query matches this, parent stays visible alongside child recipes) */
  primarySearchText?: string;
  /** Auto-aligned count/efficiency plan attached to recommended options */
  autoAlign?: PickerAutoAlignPlan;
  iconCategory: EntityIconCategory;
  iconEntityId: string;
  iconKey?: string;
  accentColor?: string;
  /** Pre-joined search text (Chinese name, English name, ID, IO material names) */
  searchText?: string;
}

interface EntityPickerProps {
  options: EntityPickerOption[];
  value: string;
  onChange: (nextValue: string) => void;
  title?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  ariaLabel?: string;
  /** Optional accent ring / border color token for active focus */
  accentClass?: string;
  /** Force mobile or desktop mode when hosted inside a dedicated workspace shell */
  mode?: 'auto' | 'mobile' | 'desktop';
  /** Sleeker inline trigger button for per-card switchers (popover/sheet remains full searchable) */
  compact?: boolean;
  /** Optional minimum desktop popover width in px (defaults to 340) */
  popoverMinWidth?: number;
  /** Optional maximum desktop popover width in px (defaults to 480) */
  popoverMaxWidth?: number;
  className?: string;
  disabled?: boolean;
}

export const EntityPicker: React.FC<EntityPickerProps> = ({
  options,
  value,
  onChange,
  title = '选择项目',
  placeholder = '点击选择...',
  searchPlaceholder = '搜索名称、英文或原料/产出...',
  ariaLabel,
  accentClass = 'focus:border-oni-oxygen',
  mode = 'auto',
  compact = false,
  popoverMinWidth = 340,
  popoverMaxWidth = 480,
  className = '',
  disabled = false,
}) => {
  const detectedMode = usePlatformMode();
  const isMobile = mode === 'auto' ? detectedMode === 'mobile' : mode === 'mobile';

  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [activeGroup, setActiveGroup] = useState<string>('__all__');
  const [highlightIdx, setHighlightIdx] = useState<number>(0);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [popoverPos, setPopoverPos] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
    maxHeight: number;
    flipped: boolean;
  }>({ top: 0, left: 0, width: popoverMinWidth, maxHeight: 380, flipped: false });

  const defaultVisibleOptions = useMemo(
    () => options.filter((o) => !o.searchOnly),
    [options],
  );

  const indexedOptions = useMemo(
    () =>
      options.map((opt) => ({
        opt,
        hay: (
          opt.searchText ||
          `${opt.label} ${opt.badge || ''} ${opt.subtitle || ''} ${opt.value}`
        ).toLowerCase(),
        primaryHay: (opt.primarySearchText || opt.label).toLowerCase(),
      })),
    [options],
  );

  const selectedOption = useMemo(
    () =>
      defaultVisibleOptions.find((o) => o.value === value) ||
      options.find((o) => o.value === value) ||
      defaultVisibleOptions[0] ||
      options[0] ||
      null,
    [options, defaultVisibleOptions, value],
  );

  const groupMeta = useMemo(() => {
    const map = new Map<
      string,
      { name: string; shortLabel: string; count: number; tone?: 'bio' | 'heat' | 'oxygen' }
    >();
    for (const o of defaultVisibleOptions) {
      if (!o.group) continue;
      const existing = map.get(o.group);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(o.group, {
          name: o.group,
          shortLabel: o.groupShortLabel || o.group,
          count: 1,
          tone: o.groupTone,
        });
      }
    }
    return Array.from(map.values());
  }, [defaultVisibleOptions]);

  const groupToneMap = useMemo(() => {
    const map = new Map<string, 'bio' | 'heat' | 'oxygen' | undefined>();
    for (const g of groupMeta) {
      map.set(g.name, g.tone);
    }
    return map;
  }, [groupMeta]);

  const uniqueVisibleCount = useMemo(() => {
    const seen = new Set<string>();
    for (const o of defaultVisibleOptions) {
      seen.add(o.dedupeKey || o.value);
    }
    return seen.size;
  }, [defaultVisibleOptions]);

  const groups = useMemo(() => groupMeta.map((g) => g.name), [groupMeta]);

  const filteredOptions = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const matchesAll = (text: string) => {
      for (let t = 0; t < tokens.length; t++) {
        if (!text.includes(tokens[t])) return false;
      }
      return true;
    };

    // Pass 1: when searching, find collapsed parents that have matching specific child recipes/diets
    const matchedParentsWithChildren = tokens.length > 0 ? new Set<string>() : null;
    if (matchedParentsWithChildren) {
      for (let i = 0; i < indexedOptions.length; i++) {
        const { opt: o, hay } = indexedOptions[i];
        if (!o.searchOnly || !o.searchChildOfKey) continue;
        if (matchesAll(hay)) {
          matchedParentsWithChildren.add(o.searchChildOfKey);
        }
      }
    }

    const out: EntityPickerOption[] = [];
    const seenSearchKeys = tokens.length > 0 && activeGroup === '__all__' ? new Set<string>() : null;
    for (let i = 0; i < indexedOptions.length; i++) {
      const { opt: o, hay, primaryHay } = indexedOptions[i];
      if (tokens.length === 0 && o.searchOnly) continue;
      if (tokens.length === 0 && activeGroup !== '__all__' && o.group !== activeGroup) continue;
      if (tokens.length > 0 && activeGroup !== '__all__' && !o.searchOnly && o.group !== activeGroup) continue;
      if (tokens.length === 0 || matchesAll(hay)) {
        // When user searched for a material/ingredient (not the machine's own name), hide the generic
        // collapsed machine row so selecting a hit always auto-locks the exact matched recipe/diet.
        if (
          matchedParentsWithChildren &&
          o.searchParentKey &&
          matchedParentsWithChildren.has(o.searchParentKey) &&
          !matchesAll(primaryHay)
        ) {
          continue;
        }
        if (seenSearchKeys && o.dedupeKey) {
          if (seenSearchKeys.has(o.dedupeKey)) continue;
          seenSearchKeys.add(o.dedupeKey);
        }
        out.push(o);
      }
    }
    return out;
  }, [indexedOptions, deferredSearch, activeGroup]);

  const groupedList = useMemo(() => {
    const hasSearchShortcuts =
      deferredSearch.trim().length > 0 && filteredOptions.some((o) => o.searchOnly && o.group);
    if (!hasSearchShortcuts && (groups.length <= 1 || activeGroup !== '__all__')) {
      return [{ group: '', items: filteredOptions }];
    }
    const map = new Map<string, EntityPickerOption[]>();
    for (const item of filteredOptions) {
      const g = item.group || (hasSearchShortcuts ? '合并产物路线' : '其他');
      const arr = map.get(g) || [];
      arr.push(item);
      map.set(g, arr);
    }
    return Array.from(map.entries()).map(([group, items]) => ({ group, items }));
  }, [filteredOptions, groups, activeGroup, deferredSearch]);

  // Reset transient filters when opened
  useEffect(() => {
    if (!open) return;
    setSearch('');
    setActiveGroup('__all__');
    const idx = defaultVisibleOptions.findIndex((o) => o.value === value);
    setHighlightIdx(idx >= 0 ? idx : 0);

    if (!isMobile) {
      const updatePosition = () => {
        const el = triggerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const desiredWidth = Math.min(
          Math.max(rect.width, popoverMinWidth),
          Math.min(popoverMaxWidth, vw - 24),
        );
        const spaceBelow = Math.max(0, vh - rect.bottom - 14);
        const spaceAbove = Math.max(0, rect.top - 14);
        const headerHeight = groups.length > 1 ? 88 : 56;
        const estimatedHeight = Math.min(400, headerHeight + Math.max(1, options.length) * 60);
        const flipThreshold = Math.min(250, estimatedHeight);
        const flipped = spaceBelow < flipThreshold && spaceAbove > spaceBelow;
        const availSpace = flipped ? spaceAbove : spaceBelow;
        const maxHeight = Math.max(140, Math.min(400, availSpace - 6));
        let left = rect.left;
        if (left + desiredWidth > vw - 12) {
          left = Math.max(12, vw - desiredWidth - 12);
        }
        if (flipped) {
          const bottom = Math.max(12, vh - rect.top + 6);
          setPopoverPos({ bottom, left, width: desiredWidth, maxHeight, flipped: true });
        } else {
          const top = Math.min(vh - 132, rect.bottom + 6);
          setPopoverPos({ top, left, width: desiredWidth, maxHeight, flipped: false });
        }
      };
      updatePosition();
      window.addEventListener('resize', updatePosition);
      window.addEventListener('scroll', updatePosition, true);
      const focusTimer = window.setTimeout(() => searchInputRef.current?.focus(), 20);
      return () => {
        window.removeEventListener('resize', updatePosition);
        window.removeEventListener('scroll', updatePosition, true);
        window.clearTimeout(focusTimer);
      };
    }

    // Lock body scroll on mobile sheet
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open, isMobile, defaultVisibleOptions, groups.length, value, popoverMinWidth, popoverMaxWidth]);

  // Close desktop popover on outside click / Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (!isMobile) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setHighlightIdx((i) => Math.min(filteredOptions.length - 1, i + 1));
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          setHighlightIdx((i) => Math.max(0, i - 1));
        } else if (e.key === 'Enter' && filteredOptions[highlightIdx]) {
          e.preventDefault();
          onChange(filteredOptions[highlightIdx].value);
          setOpen(false);
        }
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (isMobile) return;
      const target = e.target as Node;
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        triggerRef.current &&
        !triggerRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open, isMobile, filteredOptions, highlightIdx, onChange]);

  const handleSelect = (val: string) => {
    onChange(val);
    setOpen(false);
  };

  const renderOptionRow = (opt: EntityPickerOption, flatIdx: number, mobileRow: boolean) => {
    const selected = opt.value === value;
    const highlighted = !mobileRow && flatIdx === highlightIdx;
    return (
      <button
        key={opt.value}
        type="button"
        role="option"
        aria-selected={selected}
        onMouseEnter={() => {
          if (!mobileRow) setHighlightIdx(flatIdx);
        }}
        onClick={() => handleSelect(opt.value)}
        className={`w-full flex items-center gap-2.5 text-left transition-colors ${
          mobileRow ? 'px-3.5 py-2.5 min-h-[56px]' : 'px-3 py-2.5'
        } ${
          selected
            ? 'bg-oni-oxygen/12 text-oni-text-strong'
            : highlighted
              ? 'bg-oni-surface-hover text-oni-text-strong'
              : opt.highlight
                ? opt.highlightTone === 'heat'
                  ? 'bg-oni-heat/6 text-oni-text-body hover:bg-oni-heat/12'
                  : opt.highlightTone === 'oxygen'
                    ? 'bg-oni-oxygen/6 text-oni-text-body hover:bg-oni-oxygen/12'
                    : 'bg-oni-bio/6 text-oni-text-body hover:bg-oni-bio/12'
                : 'text-oni-text-body hover:bg-oni-surface-hover'
        }`}
      >
        <EntityIcon
          category={opt.iconCategory}
          entityId={opt.iconEntityId}
          iconKey={opt.iconKey}
          name={opt.label}
          accentColor={opt.accentColor}
          size={mobileRow ? 36 : 28}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`font-semibold truncate ${
                  mobileRow ? 'text-sm' : 'text-ui'
                } ${selected ? 'text-oni-oxygen' : 'text-oni-text-strong'}`}
              >
                {opt.label}
              </span>
              {opt.badge && (
                <span
                  className="shrink-0 truncate text-xs"
                  style={{ color: opt.badgeColor || 'var(--oni-text-subtle)' }}
                >
                  · {opt.badge}
                </span>
              )}
            </div>
            {opt.rightTag && (
              <span
                className="shrink-0 font-mono tabular-nums font-medium whitespace-nowrap text-xs"
                style={{ color: opt.rightTagColor || 'var(--oni-bio)' }}
              >
                {opt.rightTag}
              </span>
            )}
          </div>
          {opt.subtitle && (
            <div
              className={`truncate text-oni-text-subtle mt-0.5 text-xs ${
                opt.subtitleMono ? 'font-mono tabular-nums' : ''
              }`}
            >
              {opt.subtitle}
            </div>
          )}
        </div>
        {selected && <Check className="w-4 h-4 text-oni-oxygen shrink-0" />}
      </button>
    );
  };

  let runningIdx = 0;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel || title}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center justify-between gap-1.5 rounded-md border border-oni-border bg-oni-surface text-left transition-colors hover:border-oni-border-strong focus:outline-none disabled:opacity-50 min-w-0 ${
          compact
            ? isMobile
              ? 'px-2.5 py-1.5 min-h-[40px] rounded-lg'
              : 'px-2 h-7'
            : isMobile
              ? 'px-3 py-2 min-h-[44px] rounded-lg'
              : 'px-2.5 py-1.5 min-h-[34px]'
        } ${accentClass} ${className}`}
      >
        {selectedOption ? (
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <EntityIcon
              category={selectedOption.iconCategory}
              entityId={selectedOption.iconEntityId}
              iconKey={selectedOption.iconKey}
              name={selectedOption.label}
              accentColor={selectedOption.accentColor}
              size={compact ? (isMobile ? 24 : 20) : isMobile ? 28 : 24}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`font-semibold text-oni-text-strong truncate ${
                    compact ? (isMobile ? 'text-ui' : 'text-xs') : isMobile ? 'text-sm' : 'text-ui'
                  }`}
                >
                  {selectedOption.label}
                </span>
                {!compact && selectedOption.badge && (
                  <span
                    className="shrink-0 truncate text-xs"
                    style={{ color: selectedOption.badgeColor || 'var(--oni-text-subtle)' }}
                  >
                    · {selectedOption.badge}
                  </span>
                )}
              </div>
              {!compact && selectedOption.subtitle && (
                <div className="truncate text-oni-text-subtle leading-snug text-xs mt-0.5">
                  {selectedOption.subtitle}
                </div>
              )}
            </div>
          </div>
        ) : (
          <span className="text-ui text-oni-text-subtle truncate">{placeholder}</span>
        )}
        <ChevronDown
          className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-oni-text-subtle shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Mobile Bottom Sheet Portal */}
      {open &&
        isMobile &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[130] flex items-end bg-black/55 backdrop-blur-[2px]"
            onClick={() => setOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={title}
              className="w-full h-[78dvh] max-h-[680px] rounded-t-2xl border-t border-oni-border bg-oni-surface shadow-2xl flex flex-col overflow-hidden pb-safe-hb"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Drag Handle + Header */}
              <div className="shrink-0 px-4 pt-2.5 pb-3 border-b border-oni-border space-y-2.5">
                <div className="w-10 h-1 rounded-full bg-oni-border-strong mx-auto" />
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-oni-text-strong truncate">
                    {title}
                    <span className="ml-2 text-xs font-mono font-normal text-oni-text-subtle tabular-nums">
                      {filteredOptions.length} 项
                    </span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="关闭选择抽屉"
                    className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-oni-text-muted active:bg-oni-surface-hover"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Full-width Search Input */}
                <div className="relative">
                  <Search className="w-4 h-4 text-oni-text-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={searchPlaceholder}
                    className="w-full h-10 rounded-lg border border-oni-border bg-oni-bg pl-9 pr-9 text-sm text-oni-text-strong placeholder:text-oni-text-subtle focus:outline-none focus:border-oni-oxygen"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      aria-label="清空搜索"
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-oni-text-subtle"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Group Quick-Filter Bar */}
                {groupMeta.length > 1 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 -mx-1 px-1">
                    <button
                      type="button"
                      onClick={() => setActiveGroup('__all__')}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 border transition-colors tabular-nums ${
                        activeGroup === '__all__'
                          ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen font-semibold'
                          : 'border-oni-border bg-oni-bg text-oni-text-muted'
                      }`}
                    >
                      全部 ({uniqueVisibleCount})
                    </button>
                    {groupMeta.map((g) => {
                      const isActive = activeGroup === g.name;
                      const toneCls =
                        g.tone === 'heat'
                          ? isActive
                            ? 'border-oni-heat bg-oni-heat/14 text-oni-heat font-semibold'
                            : 'border-oni-heat/35 bg-oni-heat/6 text-oni-heat'
                          : g.tone === 'bio'
                            ? isActive
                              ? 'border-oni-bio bg-oni-bio/14 text-oni-bio font-semibold'
                              : 'border-oni-bio/35 bg-oni-bio/6 text-oni-bio'
                            : isActive
                              ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen font-semibold'
                              : 'border-oni-border bg-oni-bg text-oni-text-muted';
                      return (
                        <button
                          key={g.name}
                          type="button"
                          onClick={() => setActiveGroup(g.name)}
                          className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 border transition-colors tabular-nums ${toneCls}`}
                        >
                          {g.shortLabel}
                          {g.tone ? ` ${g.count}` : ''}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Scrollable Options List */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain divide-y divide-oni-border/60">
                {filteredOptions.length === 0 ? (
                  <div className="py-12 px-4 text-center space-y-2">
                    <div className="text-sm text-oni-text-muted">没有匹配的条目</div>
                    <button
                      type="button"
                      onClick={() => {
                        setSearch('');
                        setActiveGroup('__all__');
                      }}
                      className="px-3.5 py-1.5 rounded-md border border-oni-border bg-oni-bg text-xs text-oni-oxygen font-medium"
                    >
                      重置筛选条件
                    </button>
                  </div>
                ) : (
                  groupedList.map((sec) => {
                    const secTone = sec.group ? groupToneMap.get(sec.group) : undefined;
                    const headerToneCls =
                      secTone === 'heat'
                        ? 'text-oni-heat border-oni-heat/25'
                        : secTone === 'bio'
                          ? 'text-oni-bio border-oni-bio/25'
                          : 'text-oni-text-muted border-oni-border/70';
                    return (
                      <div key={sec.group || '__default__'}>
                        {sec.group && (
                          <div
                            className={`sticky top-0 z-10 bg-oni-surface-alt/95 backdrop-blur-xs px-3.5 py-1.5 text-xs font-semibold border-b tabular-nums ${headerToneCls}`}
                          >
                            {sec.group} ({sec.items.length})
                          </div>
                        )}
                        <div className="divide-y divide-oni-border/50">
                          {sec.items.map((opt) => {
                            const idx = runningIdx++;
                            return renderOptionRow(opt, idx, true);
                          })}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Desktop & Heybox PC Anchored Search Popover Portal */}
      {open &&
        !isMobile &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="listbox"
            aria-label={title}
            style={{
              position: 'fixed',
              ...(popoverPos.flipped
                ? { bottom: `${popoverPos.bottom ?? 12}px` }
                : { top: `${popoverPos.top ?? 0}px` }),
              left: `${popoverPos.left}px`,
              width: `${popoverPos.width}px`,
              maxHeight: `${popoverPos.maxHeight}px`,
            }}
            className="z-[130] rounded-xl border border-oni-border-strong bg-oni-surface shadow-xl flex flex-col overflow-hidden"
          >
            {/* Sticky Search + Group Filter Header */}
            <div className="shrink-0 p-2.5 border-b border-oni-border bg-oni-surface-alt space-y-2">
              <div className="relative">
                <Search className="w-4 h-4 text-oni-text-subtle absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setHighlightIdx(0);
                  }}
                  placeholder={searchPlaceholder}
                  className="w-full h-9 rounded-md border border-oni-border bg-oni-bg pl-8 pr-8 text-ui text-oni-text-strong placeholder:text-oni-text-subtle focus:outline-none focus:border-oni-oxygen"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="清空搜索"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-oni-text-subtle hover:text-oni-text-strong"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {groupMeta.length > 1 && (
                <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveGroup('__all__');
                      setHighlightIdx(0);
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs whitespace-nowrap shrink-0 transition-colors ${
                      activeGroup === '__all__'
                        ? 'bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                        : 'text-oni-text-muted hover:text-oni-text-strong'
                    }`}
                  >
                    全部
                  </button>
                  {groupMeta.map((g) => {
                    const isActive = activeGroup === g.name;
                    const toneCls =
                      g.tone === 'heat'
                        ? isActive
                          ? 'bg-oni-heat/18 text-oni-heat font-semibold'
                          : 'bg-oni-heat/8 text-oni-heat hover:bg-oni-heat/14'
                        : g.tone === 'bio'
                          ? isActive
                            ? 'bg-oni-bio/18 text-oni-bio font-semibold'
                            : 'bg-oni-bio/8 text-oni-bio hover:bg-oni-bio/14'
                          : isActive
                            ? 'bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                            : 'text-oni-text-muted hover:text-oni-text-strong';
                    return (
                      <button
                        key={g.name}
                        type="button"
                        onClick={() => {
                          setActiveGroup(g.name);
                          setHighlightIdx(0);
                        }}
                        className={`px-2.5 py-1 rounded-md text-xs whitespace-nowrap shrink-0 transition-colors tabular-nums ${toneCls}`}
                      >
                        {g.shortLabel}
                        {g.tone ? ` ${g.count}` : ''}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Scrollable Options */}
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-oni-border/40">
              {filteredOptions.length === 0 ? (
                <div className="py-6 px-3 text-center text-ui text-oni-text-muted">
                  未找到匹配项
                </div>
              ) : (
                groupedList.map((sec) => {
                  const secTone = sec.group ? groupToneMap.get(sec.group) : undefined;
                  const headerToneCls =
                    secTone === 'heat'
                      ? 'text-oni-heat border-oni-heat/25'
                      : secTone === 'bio'
                        ? 'text-oni-bio border-oni-bio/25'
                        : 'text-oni-text-subtle border-oni-border/60';
                  return (
                    <div key={sec.group || '__default__'}>
                      {sec.group && (
                        <div
                          className={`sticky top-0 z-10 bg-oni-surface-alt/95 px-3 py-1.5 text-xs font-semibold border-b tabular-nums ${headerToneCls}`}
                        >
                          {sec.group} ({sec.items.length})
                        </div>
                      )}
                      <div className="divide-y divide-oni-border/30">
                        {sec.items.map((opt) => {
                          const idx = runningIdx++;
                          return renderOptionRow(opt, idx, false);
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};
