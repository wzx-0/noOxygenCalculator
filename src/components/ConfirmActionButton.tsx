import React, { useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';

interface ConfirmActionButtonProps {
  label: string;
  confirmLabel?: string;
  onConfirm: () => void;
  disabled?: boolean;
  touchFriendly?: boolean;
  variant?: 'subtle' | 'danger';
  ariaLabel?: string;
  className?: string;
}

/**
 * Two-step inline confirmation button that works reliably across Web iframes
 * and Heybox MiniApp hosts without browser native window.confirm dialogs.
 */
export const ConfirmActionButton: React.FC<ConfirmActionButtonProps> = ({
  label,
  confirmLabel = '确认清空？',
  onConfirm,
  disabled = false,
  touchFriendly = false,
  variant = 'subtle',
  ariaLabel,
  className = '',
}) => {
  const [armed, setArmed] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (disabled && armed) {
      setArmed(false);
    }
  }, [disabled, armed]);

  const handleClick = () => {
    if (disabled) return;
    if (!armed) {
      setArmed(true);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        setArmed(false);
        timerRef.current = null;
      }, 3200);
      return;
    }
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setArmed(false);
    onConfirm();
  };

  const sizeClass = touchFriendly
    ? 'min-h-[36px] px-2.5 text-xs rounded-lg'
    : 'h-7 px-2 text-xs rounded-md';

  const toneClass = armed
    ? 'border-oni-heat bg-oni-heat text-oni-on-accent font-semibold'
    : variant === 'danger'
      ? 'border-oni-heat/45 bg-oni-heat/10 text-oni-heat hover:bg-oni-heat/15 font-medium'
      : 'border-oni-border bg-oni-bg text-oni-text-muted hover:border-oni-heat/50 hover:text-oni-heat font-medium';

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={handleClick}
      aria-label={ariaLabel || (armed ? confirmLabel : label)}
      className={`inline-flex items-center justify-center gap-1 border transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 disabled:pointer-events-none ${sizeClass} ${toneClass} ${className}`}
    >
      <Trash2 className="w-3.5 h-3.5 shrink-0" />
      <span>{armed ? confirmLabel : label}</span>
    </button>
  );
};
