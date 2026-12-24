import React, { useEffect, useRef, useState } from 'react';

export interface NumericInputProps {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Fallback value committed on blur when input is empty or invalid (defaults to min ?? 0) */
  defaultValue?: number;
  /** Allow decimal values (defaults to false unless step is fractional) */
  allowDecimal?: boolean;
  /** Allow negative values (defaults to min !== undefined && min < 0) */
  allowNegative?: boolean;
  /** Commit changes only on blur / Enter / Arrow keys instead of every keystroke */
  commitOnBlurOnly?: boolean;
  /** Format displayed value when not focused */
  formatValue?: (val: number) => string;
  className?: string;
  placeholder?: string;
  disabled?: boolean;
  title?: string;
  ariaLabel?: string;
  'aria-label'?: string;
}

function defaultFormat(val: number): string {
  if (!Number.isFinite(val)) return '0';
  // Avoid floating point noise like 0.30000000000000004
  return String(Number(val.toFixed(6)));
}

/**
 * Ergonomic numeric input that allows users to fully clear/backspace text while editing,
 * commits valid numbers immediately, and snaps empty/invalid/out-of-range values to a safe
 * default or [min, max] bound on blur or Enter (Escape cancels edit).
 */
export const NumericInput: React.FC<NumericInputProps> = ({
  value,
  onChange,
  min,
  max,
  step,
  defaultValue,
  allowDecimal,
  allowNegative,
  commitOnBlurOnly = false,
  formatValue = defaultFormat,
  className = '',
  placeholder,
  disabled = false,
  title,
  ariaLabel: ariaLabelProp,
  'aria-label': ariaLabelAttr,
}) => {
  const ariaLabel = ariaLabelProp ?? ariaLabelAttr;
  const isDecimal = allowDecimal ?? (step !== undefined && !Number.isInteger(step));
  const isNegativeAllowed = allowNegative ?? (min !== undefined && min < 0);
  const fallbackVal = defaultValue ?? (min !== undefined ? min : 0);

  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState<string>(() => formatValue(value));
  const inputRef = useRef<HTMLInputElement>(null);
  const valueOnFocusRef = useRef<number>(value);

  // Sync external value changes when not actively typing
  useEffect(() => {
    if (!focused) {
      setDraft(formatValue(value));
    }
  }, [value, focused, formatValue]);

  const clampValue = (num: number): number => {
    let clamped = num;
    if (!isDecimal) {
      clamped = Math.round(clamped);
    }
    if (min !== undefined && clamped < min) clamped = min;
    if (max !== undefined && clamped > max) clamped = max;
    return clamped;
  };

  const commitDraft = (rawText: string) => {
    const trimmed = rawText.trim();
    let safe: number;
    if (trimmed === '' || trimmed === '-' || trimmed === '.' || trimmed === '-.') {
      safe = clampValue(fallbackVal);
    } else {
      const parsed = Number(trimmed);
      safe = Number.isFinite(parsed) ? clampValue(parsed) : clampValue(fallbackVal);
    }
    setDraft(formatValue(safe));
    if (Math.abs(safe - value) > 1e-9) {
      onChange(safe);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;

    // Allow empty string or intermediate typing states freely
    if (raw === '') {
      setDraft('');
      return;
    }

    // Build permissive pattern matching only valid numeric characters
    const pattern = isDecimal
      ? isNegativeAllowed
        ? /^-?\d*\.?\d*$/
        : /^\d*\.?\d*$/
      : isNegativeAllowed
        ? /^-?\d*$/
        : /^\d*$/;

    if (!pattern.test(raw)) {
      return;
    }

    setDraft(raw);

    if (commitOnBlurOnly) {
      return;
    }

    // If the draft is already a complete valid number within range, emit live updates
    if (raw === '-' || raw === '.' || raw === '-.' || raw.endsWith('.')) {
      return;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;

    // Only live-commit if it passes min/max so typing "10" when min=5 doesn't jump "1" -> "5"
    if (min !== undefined && parsed < min) return;
    if (max !== undefined && parsed > max) return;

    onChange(isDecimal ? parsed : Math.round(parsed));
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    valueOnFocusRef.current = value;
    setFocused(true);
    setDraft(formatValue(value));
    // Optional convenience: keep cursor natural, do not break mobile selection
    void e;
  };

  const handleBlur = () => {
    setFocused(false);
    commitDraft(draft);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      commitDraft(draft);
      inputRef.current?.blur();
    } else if (e.key === 'Escape') {
      const prev = valueOnFocusRef.current;
      setDraft(formatValue(prev));
      setFocused(false);
      if (Math.abs(prev - value) > 1e-9) {
        onChange(prev);
      }
      inputRef.current?.blur();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const delta = (step ?? 1) * (e.key === 'ArrowUp' ? 1 : -1);
      const base = Number.isFinite(Number(draft)) && draft.trim() !== '' ? Number(draft) : value;
      const next = clampValue(Number((base + delta).toFixed(6)));
      onChange(next);
      setDraft(formatValue(next));
    }
  };

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode={isDecimal ? 'decimal' : 'numeric'}
      value={focused ? draft : formatValue(value)}
      onChange={handleChange}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      placeholder={placeholder}
      disabled={disabled}
      title={title}
      aria-label={ariaLabel}
      className={className}
    />
  );
};
