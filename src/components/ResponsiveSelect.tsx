import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, X } from 'lucide-react';
import { usePlatformMode } from '../utils/platformMode';

export interface ResponsiveSelectOption {
  value: string;
  label: string;
  description?: string;
  group?: string;
  disabled?: boolean;
}

interface ResponsiveSelectProps {
  options: ResponsiveSelectOption[];
  value: string;
  onChange: (nextValue: string) => void;
  title?: string;
  ariaLabel?: string;
  className?: string;
  /** Force mobile sheet or desktop native select when inside a dedicated shell */
  mode?: 'auto' | 'mobile' | 'desktop';
  disabled?: boolean;
}

/**
 * Dual-mode short parameter selector:
 * - Desktop & Heybox PC: renders lightweight native <select> (identical to classic Web UX)
 * - Mobile: renders themed trigger button opening a clean Portal Bottom Action Sheet
 *   with full untruncated labels and 48px touch targets.
 */
export const ResponsiveSelect: React.FC<ResponsiveSelectProps> = ({
  options,
  value,
  onChange,
  title = '请选择',
  ariaLabel,
  className = '',
  mode = 'auto',
  disabled = false,
}) => {
  const detectedMode = usePlatformMode();
  const isMobile = mode === 'auto' ? detectedMode === 'mobile' : mode === 'mobile';
  const [open, setOpen] = useState(false);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) || options[0] || null,
    [options, value],
  );

  useEffect(() => {
    if (!open || !isMobile) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, isMobile]);

  if (!isMobile) {
    const groups = Array.from(new Set(options.map((o) => o.group).filter(Boolean))) as string[];
    return (
      <select
        value={value}
        disabled={disabled}
        aria-label={ariaLabel || title}
        onChange={(e) => onChange(e.target.value)}
        className={
          className ||
          'rounded border border-oni-border bg-oni-bg px-2 py-1 text-xs text-oni-text-strong focus:outline-none focus:border-oni-oxygen'
        }
      >
        {groups.length > 0
          ? groups.map((g) => (
              <optgroup key={g} label={g}>
                {options
                  .filter((o) => o.group === g)
                  .map((o) => (
                    <option key={o.value} value={o.value} disabled={o.disabled}>
                      {o.label}
                    </option>
                  ))}
              </optgroup>
            ))
          : options.map((o) => (
              <option key={o.value} value={o.value} disabled={o.disabled}>
                {o.label}
              </option>
            ))}
      </select>
    );
  }

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel || title}
        onClick={() => setOpen(true)}
        className={`inline-flex items-center justify-between gap-1.5 rounded-md border border-oni-border bg-oni-bg px-2.5 py-2 min-h-[38px] text-left text-xs text-oni-text-strong active:bg-oni-surface-hover disabled:opacity-50 min-w-0 ${className}`}
      >
        <span className="truncate">{selectedOption?.label || title}</span>
        <ChevronDown className="w-3.5 h-3.5 text-oni-text-subtle shrink-0" />
      </button>

      {open &&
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
              className="w-full max-h-[68dvh] rounded-t-2xl border-t border-oni-border bg-oni-surface shadow-2xl flex flex-col overflow-hidden pb-safe-hb"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 px-4 pt-2.5 pb-3 border-b border-oni-border">
                <div className="w-10 h-1 rounded-full bg-oni-border-strong mx-auto mb-2.5" />
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-oni-text-strong truncate">{title}</h3>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="关闭选项单"
                    className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-oni-text-muted active:bg-oni-surface-hover"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain divide-y divide-oni-border/60">
                {options.map((opt) => {
                  const active = opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={opt.disabled}
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-3 px-4 py-3 min-h-[48px] text-left transition-colors disabled:opacity-40 ${
                        active
                          ? 'bg-oni-oxygen/12 text-oni-oxygen font-semibold'
                          : 'text-oni-text-strong active:bg-oni-surface-hover'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-sm leading-snug">{opt.label}</div>
                        {opt.description && (
                          <div className="text-xs text-oni-text-subtle mt-0.5 leading-snug">
                            {opt.description}
                          </div>
                        )}
                      </div>
                      {active && <Check className="w-4 h-4 text-oni-oxygen shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};
