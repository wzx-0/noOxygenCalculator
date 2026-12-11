import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { EntityIcon } from './EntityIcon';
import type { EntityIconCategory } from '../utils/entityIcons';
import { usePlatformMode } from '../utils/platformMode';

export interface EntityPickerOption {
  value: string;
  label: string;
  /** Quiet source / DLC / domain text shown inline (never boxed pill clutter) */
  badge?: string;
  badgeColor?: string;
  /** Concise second-line summary (recipe IO, temp/rate, diet, etc.) */
  subtitle?: string;
  /** Optional group header & quick-filter category */
  group?: string;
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
  className = '',
  disabled = false,
}) => {
  const detectedMode = usePlatformMode();
  const isMobile = mode === 'auto' ? detectedMode === 'mobile' : mode === 'mobile';

  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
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
  }>({ top: 0, left: 0, width: 340, maxHeight: 360, flipped: false });

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) || options[0] || null,
    [options, value],
  );

  const groups = useMemo(() => {
    const seen: string[] = [];
    for (const o of options) {
      if (o.group && !seen.includes(o.group)) {
        seen.push(o.group);
      }
    }
    return seen;
  }, [options]);

  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return options.filter((o) => {
      if (activeGroup !== '__all__' && o.group !== activeGroup) return false;
      if (!q) return true;
      const hay = (
        o.searchText ||
        `${o.label} ${o.badge || ''} ${o.subtitle || ''} ${o.value}`
      ).toLowerCase();
      return hay.includes(q);
    });
  }, [options, search, activeGroup]);

  const groupedList = useMemo(() => {
    if (groups.length <= 1 || activeGroup !== '__all__') {
      return [{ group: '', items: filteredOptions }];
    }
    const map = new Map<string, EntityPickerOption[]>();
    for (const item of filteredOptions) {
      const g = item.group || '其他';
      const arr = map.get(g) || [];
      arr.push(item);
      map.set(g, arr);
    }
    return Array.from(map.entries()).map(([group, items]) => ({ group, items }));
  }, [filteredOptions, groups, activeGroup]);

  // Reset transient filters when opened
  useEffect(() => {
    if (!open) return;
    setSearch('');
    setActiveGroup('__all__');
    const idx = options.findIndex((o) => o.value === value);
    setHighlightIdx(idx >= 0 ? idx : 0);

    if (!isMobile) {
      const updatePosition = () => {
        const el = triggerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const desiredWidth = Math.min(Math.max(rect.width, 340), Math.min(480, vw - 24));
        const spaceBelow = Math.max(0, vh - rect.bottom - 14);
        const spaceAbove = Math.max(0, rect.top - 14);
        const headerHeight = groups.length > 1 ? 82 : 52;
        const estimatedHeight = Math.min(380, headerHeight + Math.max(1, options.length) * 56);
        const flipThreshold = Math.min(240, estimatedHeight);
        const flipped = spaceBelow < flipThreshold && spaceAbove > spaceBelow;
        const availSpace = flipped ? spaceAbove : spaceBelow;
        const maxHeight = Math.max(120, Math.min(380, availSpace - 6));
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
  }, [open, isMobile, options, groups.length, value]);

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
          mobileRow ? 'px-3.5 py-2.5 min-h-[54px]' : 'px-3 py-2'
        } ${
          selected
            ? 'bg-oni-oxygen/12 text-oni-text-strong'
            : highlighted
              ? 'bg-oni-surface-hover text-oni-text-strong'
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
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`font-semibold truncate ${
                mobileRow ? 'text-sm' : 'text-xs'
              } ${selected ? 'text-oni-oxygen' : 'text-oni-text-strong'}`}
            >
              {opt.label}
            </span>
            {opt.badge && (
              <span
                className={`shrink-0 truncate ${mobileRow ? 'text-xs' : 'text-[11px]'}`}
                style={{ color: opt.badgeColor || 'var(--oni-text-subtle)' }}
              >
                · {opt.badge}
              </span>
            )}
          </div>
          {opt.subtitle && (
            <div
              className={`truncate text-oni-text-subtle mt-0.5 ${
                mobileRow ? 'text-xs' : 'text-[11px]'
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
        className={`flex items-center justify-between gap-1.5 rounded-md border border-oni-border bg-oni-bg text-left transition-colors hover:border-oni-border-strong focus:outline-none disabled:opacity-50 min-w-0 ${
          compact
            ? isMobile
              ? 'px-2.5 py-1.5 min-h-[40px]'
              : 'px-2 py-0.5 min-h-[28px]'
            : isMobile
              ? 'px-2.5 py-2 min-h-[44px]'
              : 'px-2.5 py-1.5 min-h-[36px]'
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
                    compact
                      ? isMobile
                        ? 'text-xs'
                        : 'text-[11px]'
                      : isMobile
                        ? 'text-sm'
                        : 'text-xs'
                  }`}
                >
                  {selectedOption.label}
                </span>
                {!compact && selectedOption.badge && (
                  <span
                    className={`shrink-0 truncate ${isMobile ? 'text-xs' : 'text-[11px]'}`}
                    style={{ color: selectedOption.badgeColor || 'var(--oni-text-subtle)' }}
                  >
                    · {selectedOption.badge}
                  </span>
                )}
              </div>
              {!compact && selectedOption.subtitle && (
                <div
                  className={`truncate text-oni-text-subtle leading-tight ${
                    isMobile ? 'text-xs mt-0.5' : 'text-[10px]'
                  }`}
                >
                  {selectedOption.subtitle}
                </div>
              )}
            </div>
          </div>
        ) : (
          <span className="text-xs text-oni-text-subtle truncate">{placeholder}</span>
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
                {groups.length > 1 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 -mx-1 px-1">
                    <button
                      type="button"
                      onClick={() => setActiveGroup('__all__')}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                        activeGroup === '__all__'
                          ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen font-semibold'
                          : 'border-oni-border bg-oni-bg text-oni-text-muted'
                      }`}
                    >
                      全部 ({options.length})
                    </button>
                    {groups.map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setActiveGroup(g)}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                          activeGroup === g
                            ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen font-semibold'
                            : 'border-oni-border bg-oni-bg text-oni-text-muted'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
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
                  groupedList.map((sec) => (
                    <div key={sec.group || '__default__'}>
                      {sec.group && (
                        <div className="sticky top-0 z-10 bg-oni-surface-alt/95 backdrop-blur-xs px-3.5 py-1.5 text-xs font-semibold text-oni-text-muted border-b border-oni-border/70">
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
                  ))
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
            className="z-[130] rounded-lg border border-oni-border-strong bg-oni-surface shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Sticky Search + Group Filter Header */}
            <div className="shrink-0 p-2 border-b border-oni-border bg-oni-surface-alt space-y-1.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-oni-text-subtle absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setHighlightIdx(0);
                  }}
                  placeholder={searchPlaceholder}
                  className="w-full h-8 rounded border border-oni-border bg-oni-bg pl-8 pr-7 text-xs text-oni-text-strong placeholder:text-oni-text-subtle focus:outline-none focus:border-oni-oxygen"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="清空搜索"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-oni-text-subtle hover:text-oni-text-strong"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {groups.length > 1 && (
                <div className="flex items-center gap-1 overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveGroup('__all__');
                      setHighlightIdx(0);
                    }}
                    className={`px-2 py-0.5 rounded text-[11px] whitespace-nowrap shrink-0 transition-colors ${
                      activeGroup === '__all__'
                        ? 'bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                        : 'text-oni-text-muted hover:text-oni-text-strong'
                    }`}
                  >
                    全部
                  </button>
                  {groups.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => {
                        setActiveGroup(g);
                        setHighlightIdx(0);
                      }}
                      className={`px-2 py-0.5 rounded text-[11px] whitespace-nowrap shrink-0 transition-colors ${
                        activeGroup === g
                          ? 'bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                          : 'text-oni-text-muted hover:text-oni-text-strong'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Scrollable Options */}
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-oni-border/40">
              {filteredOptions.length === 0 ? (
                <div className="py-6 px-3 text-center text-xs text-oni-text-muted">
                  未找到匹配项
                </div>
              ) : (
                groupedList.map((sec) => (
                  <div key={sec.group || '__default__'}>
                    {sec.group && (
                      <div className="sticky top-0 z-10 bg-oni-surface-alt/95 px-3 py-1 text-[11px] font-semibold text-oni-text-subtle border-b border-oni-border/60">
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
                ))
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};
