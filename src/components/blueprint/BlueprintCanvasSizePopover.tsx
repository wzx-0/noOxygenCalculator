import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  X,
} from 'lucide-react';
import type { BlueprintBuildingDef, BlueprintDocument } from '../../types/blueprint';
import {
  BLUEPRINT_MAX_HEIGHT,
  BLUEPRINT_MAX_WIDTH,
  BLUEPRINT_MIN_HEIGHT,
  BLUEPRINT_MIN_WIDTH,
  type BlueprintResizeMargins,
  resizeBlueprintByMargins,
  resizeBlueprintToSize,
} from '../../utils/blueprint/geometry';

interface BlueprintCanvasSizePopoverProps {
  open: boolean;
  onClose: () => void;
  doc: BlueprintDocument;
  defMap: Record<string, BlueprintBuildingDef>;
  onApplyMargins: (margins: BlueprintResizeMargins) => void;
  onApplyExactSize: (width: number, height: number) => void;
  onTrimToContent?: () => void;
}

const SIZE_PRESETS: Array<{ label: string; width: number; height: number }> = [
  { label: '标准 36×24', width: 36, height: 24 },
  { label: '中型 64×40', width: 64, height: 40 },
  { label: '大型 96×64', width: 96, height: 64 },
  { label: '基地 128×80', width: 128, height: 80 },
];

export const BlueprintCanvasSizePopover: React.FC<BlueprintCanvasSizePopoverProps> = ({
  open,
  onClose,
  doc,
  defMap,
  onApplyMargins,
  onApplyExactSize,
  onTrimToContent,
}) => {
  const [targetW, setTargetW] = useState<string>(String(doc.width));
  const [targetH, setTargetH] = useState<string>(String(doc.height));
  const [pendingConfirm, setPendingConfirm] = useState<{
    clippedCount: number;
    label: string;
    run: () => void;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setTargetW(String(doc.width));
      setTargetH(String(doc.height));
      setPendingConfirm(null);
    }
  }, [open, doc.width, doc.height]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        !containerRef.current.parentElement?.contains(target)
      ) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    const tid = window.setTimeout(() => {
      document.addEventListener('mousedown', onPointerDown);
      window.addEventListener('keydown', onKeyDown, true);
    }, 0);
    return () => {
      window.clearTimeout(tid);
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, onClose]);

  const parsedW = useMemo(() => {
    const trimmed = targetW.trim();
    if (!trimmed) return null;
    const n = Math.round(Number(trimmed));
    if (!Number.isFinite(n)) return null;
    return Math.max(BLUEPRINT_MIN_WIDTH, Math.min(BLUEPRINT_MAX_WIDTH, n));
  }, [targetW]);

  const parsedH = useMemo(() => {
    const trimmed = targetH.trim();
    if (!trimmed) return null;
    const n = Math.round(Number(trimmed));
    if (!Number.isFinite(n)) return null;
    return Math.max(BLUEPRINT_MIN_HEIGHT, Math.min(BLUEPRINT_MAX_HEIGHT, n));
  }, [targetH]);

  if (!open) return null;

  const tryMargins = (margins: BlueprintResizeMargins, label: string) => {
    const preview = resizeBlueprintByMargins(doc, margins, defMap);
    if (!preview.changed) return;
    if (preview.clippedCount > 0) {
      setPendingConfirm({
        clippedCount: preview.clippedCount,
        label,
        run: () => {
          onApplyMargins(margins);
          setPendingConfirm(null);
        },
      });
      return;
    }
    setPendingConfirm(null);
    onApplyMargins(margins);
  };

  const tryExactSize = (w: number, h: number) => {
    const safeW = Math.max(BLUEPRINT_MIN_WIDTH, Math.min(BLUEPRINT_MAX_WIDTH, Math.round(w)));
    const safeH = Math.max(BLUEPRINT_MIN_HEIGHT, Math.min(BLUEPRINT_MAX_HEIGHT, Math.round(h)));
    const preview = resizeBlueprintToSize(doc, safeW, safeH, defMap);
    if (!preview.changed) return;
    if (preview.clippedCount > 0) {
      setPendingConfirm({
        clippedCount: preview.clippedCount,
        label: `调整为 ${safeW}×${safeH}`,
        run: () => {
          onApplyExactSize(safeW, safeH);
          setPendingConfirm(null);
          onClose();
        },
      });
      return;
    }
    setPendingConfirm(null);
    onApplyExactSize(safeW, safeH);
    onClose();
  };

  const dirRows: Array<{
    key: keyof BlueprintResizeMargins;
    label: string;
    icon: React.ReactNode;
    canExpand: boolean;
    canShrink: boolean;
  }> = [
    {
      key: 'addTop',
      label: '上方',
      icon: <ArrowUp className="w-3 h-3" />,
      canExpand: doc.height < BLUEPRINT_MAX_HEIGHT,
      canShrink: doc.height > BLUEPRINT_MIN_HEIGHT,
    },
    {
      key: 'addBottom',
      label: '下方',
      icon: <ArrowDown className="w-3 h-3" />,
      canExpand: doc.height < BLUEPRINT_MAX_HEIGHT,
      canShrink: doc.height > BLUEPRINT_MIN_HEIGHT,
    },
    {
      key: 'addLeft',
      label: '左侧',
      icon: <ArrowLeft className="w-3 h-3" />,
      canExpand: doc.width < BLUEPRINT_MAX_WIDTH,
      canShrink: doc.width > BLUEPRINT_MIN_WIDTH,
    },
    {
      key: 'addRight',
      label: '右侧',
      icon: <ArrowRight className="w-3 h-3" />,
      canExpand: doc.width < BLUEPRINT_MAX_WIDTH,
      canShrink: doc.width > BLUEPRINT_MIN_WIDTH,
    },
  ];

  return (
    <div
      ref={containerRef}
      className="absolute left-0 top-full mt-1 z-30 w-80 rounded-lg border border-oni-border bg-oni-surface shadow-xl p-3 space-y-3 text-xs"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between border-b border-oni-border pb-2">
        <div>
          <div className="font-semibold text-oni-text-strong">画布尺寸与四向扩边</div>
          <div className="text-[11px] font-mono tabular-nums text-oni-text-subtle">
            当前 {doc.width}×{doc.height} 格 · 上限 {BLUEPRINT_MAX_WIDTH}×{BLUEPRINT_MAX_HEIGHT}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭画布尺寸设置"
          className="p-1 rounded text-oni-text-muted hover:text-oni-text-strong hover:bg-oni-surface-hover"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 4-Side Directional Expand/Trim */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[11px] font-semibold text-oni-text-subtle">
            四向快捷扩边（画布外缘也可直接拖/点 +）
          </div>
          {onTrimToContent && (
            <button
              type="button"
              onClick={() => {
                onTrimToContent();
                onClose();
              }}
              title="裁去四周多余空白（每侧保留 1 格安全边距，不会裁剪已有建筑）"
              className="px-1.5 py-0.5 rounded border border-oni-border bg-oni-bg text-[10px] font-medium text-oni-oxygen hover:border-oni-oxygen hover:bg-oni-oxygen/10 whitespace-nowrap shrink-0"
            >
              紧缩空边
            </button>
          )}
        </div>
        <div className="space-y-1">
          {dirRows.map((row) => (
            <div key={row.key} className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1 text-oni-text-body w-12 shrink-0">
                {row.icon}
                <span>{row.label}</span>
              </span>
              <div className="flex items-center gap-1 flex-1 justify-end">
                <button
                  type="button"
                  disabled={!row.canShrink}
                  onClick={() => tryMargins({ [row.key]: -4 }, `${row.label}裁去 4 格`)}
                  className="px-1.5 py-1 rounded border border-oni-border bg-oni-bg text-[11px] font-mono text-oni-text-body hover:border-oni-heat hover:text-oni-heat disabled:opacity-35"
                >
                  -4
                </button>
                {[4, 8, 16].map((delta) => (
                  <button
                    key={delta}
                    type="button"
                    disabled={!row.canExpand}
                    onClick={() => tryMargins({ [row.key]: delta }, `${row.label}扩充 +${delta} 格`)}
                    className="px-2 py-1 rounded border border-oni-border bg-oni-bg text-[11px] font-mono text-oni-text-strong hover:border-oni-oxygen hover:text-oni-oxygen disabled:opacity-35"
                  >
                    +{delta}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Exact Width x Height Inputs */}
      <div className="space-y-2 pt-2 border-t border-oni-border">
        <div className="text-[11px] font-semibold text-oni-text-subtle">自定义目标宽高（向右下扩缩）</div>
        <div className="flex items-end gap-2">
          <label className="flex-1 space-y-1">
            <span className="block text-[10px] text-oni-text-subtle">
              宽度 ({BLUEPRINT_MIN_WIDTH}-{BLUEPRINT_MAX_WIDTH})
            </span>
            <input
              type="text"
              inputMode="numeric"
              value={targetW}
              onChange={(e) => {
                if (/^\d*$/.test(e.target.value)) setTargetW(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && parsedW !== null && parsedH !== null) {
                  tryExactSize(parsedW, parsedH);
                } else if (e.key === 'Escape') {
                  onClose();
                }
              }}
              className="w-full px-2 py-1 rounded border border-oni-border bg-oni-bg font-mono tabular-nums text-xs text-oni-text focus:outline-none focus:border-oni-oxygen"
            />
          </label>
          <span className="pb-1.5 text-oni-text-subtle font-mono">×</span>
          <label className="flex-1 space-y-1">
            <span className="block text-[10px] text-oni-text-subtle">
              高度 ({BLUEPRINT_MIN_HEIGHT}-{BLUEPRINT_MAX_HEIGHT})
            </span>
            <input
              type="text"
              inputMode="numeric"
              value={targetH}
              onChange={(e) => {
                if (/^\d*$/.test(e.target.value)) setTargetH(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && parsedW !== null && parsedH !== null) {
                  tryExactSize(parsedW, parsedH);
                } else if (e.key === 'Escape') {
                  onClose();
                }
              }}
              className="w-full px-2 py-1 rounded border border-oni-border bg-oni-bg font-mono tabular-nums text-xs text-oni-text focus:outline-none focus:border-oni-oxygen"
            />
          </label>
          <button
            type="button"
            disabled={
              parsedW === null ||
              parsedH === null ||
              (parsedW === doc.width && parsedH === doc.height)
            }
            onClick={() => {
              if (parsedW !== null && parsedH !== null) tryExactSize(parsedW, parsedH);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-oni-oxygen text-oni-on-accent font-semibold hover:bg-oni-oxygen-hover disabled:opacity-40 shrink-0"
          >
            <Check className="w-3 h-3" />
            <span>应用</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1">
          {SIZE_PRESETS.map((p) => {
            const isCurrent = doc.width === p.width && doc.height === p.height;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => tryExactSize(p.width, p.height)}
                className={`px-2 py-1 rounded border text-[11px] font-mono transition-colors ${
                  isCurrent
                    ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen font-semibold'
                    : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong hover:border-oni-oxygen'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Safe Clipping Guard Confirmation */}
      {pendingConfirm && (
        <div className="p-2.5 rounded-md border border-oni-heat/50 bg-oni-heat/10 space-y-2">
          <div className="flex items-start gap-1.5 text-[11px] text-oni-heat">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              「{pendingConfirm.label}」会裁掉边界外的 {pendingConfirm.clippedCount} 个对象（操作后仍可 Ctrl+Z 撤销）。
            </span>
          </div>
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setPendingConfirm(null)}
              className="px-2 py-1 rounded border border-oni-border bg-oni-surface text-[11px] text-oni-text-muted hover:text-oni-text-strong"
            >
              取消
            </button>
            <button
              type="button"
              onClick={pendingConfirm.run}
              className="px-2 py-1 rounded bg-oni-heat text-white text-[11px] font-semibold hover:opacity-90"
            >
              确认裁剪
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
