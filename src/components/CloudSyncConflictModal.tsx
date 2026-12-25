import React from 'react';
import { Cloud, CloudDownload, CloudUpload, HardDrive, X } from 'lucide-react';
import {
  type CloudSyncConflictInfo,
  formatSyncDateTime,
} from '../shell/cloudSync';

interface CloudSyncConflictModalProps {
  conflict: CloudSyncConflictInfo;
  busy?: boolean;
  onChooseRemote: () => void;
  onChooseLocal: () => void;
  onDismiss: () => void;
}

export const CloudSyncConflictModal: React.FC<CloudSyncConflictModalProps> = ({
  conflict,
  busy = false,
  onChooseRemote,
  onChooseLocal,
  onDismiss,
}) => {
  const { localSummary, remoteSummary } = conflict;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloud-sync-conflict-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-oni-border bg-oni-surface shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-4 py-3.5 border-b border-oni-border">
          <div className="flex items-center gap-2 min-w-0">
            <Cloud className="w-4 h-4 text-amber-400 shrink-0" />
            <h2
              id="cloud-sync-conflict-title"
              className="text-sm font-bold text-oni-text-strong truncate"
            >
              发现两端不同存档，请选择保留版本
            </h2>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onDismiss}
            aria-label="稍后处理"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-oni-text-muted hover:text-oni-text-strong hover:bg-oni-surface-hover disabled:opacity-50 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs text-oni-text-body">
          <p className="leading-relaxed text-oni-text-muted">
            当前设备与小黑盒云端存在各自独立的修改。为避免误覆盖你的规划数据，请确认要保留哪一份：
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-oni-oxygen/40 bg-oni-oxygen/8 p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-oni-oxygen">
                <Cloud className="w-3.5 h-3.5 shrink-0" />
                <span>云端存档（其他设备）</span>
              </div>
              <div className="text-[11px] font-mono text-oni-text-subtle">
                更新：{formatSyncDateTime(remoteSummary.updatedAt)}
              </div>
              <div className="text-[11px] text-oni-text-body tabular-nums">
                地图 {remoteSummary.mapCount} · 模块 {remoteSummary.moduleCount} · 建筑{' '}
                {remoteSummary.buildingCount} · 蓝图 {remoteSummary.blueprintCount}
              </div>
            </div>

            <div className="rounded-xl border border-oni-border bg-oni-bg p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-oni-text-strong">
                <HardDrive className="w-3.5 h-3.5 shrink-0" />
                <span>本机当前存档</span>
              </div>
              <div className="text-[11px] font-mono text-oni-text-subtle">
                更新：{formatSyncDateTime(localSummary.updatedAt)}
              </div>
              <div className="text-[11px] text-oni-text-body tabular-nums">
                地图 {localSummary.mapCount} · 模块 {localSummary.moduleCount} · 建筑{' '}
                {localSummary.buildingCount} · 蓝图 {localSummary.blueprintCount}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={onChooseRemote}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[42px] px-3 py-2 rounded-xl bg-oni-oxygen hover:bg-oni-oxygen-hover text-xs font-semibold text-oni-on-accent disabled:opacity-50 transition-colors"
            >
              <CloudDownload className="w-4 h-4 shrink-0" />
              <span>使用云端存档（覆盖本机）</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onChooseLocal}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[42px] px-3 py-2 rounded-xl border border-oni-border bg-oni-bg hover:border-oni-oxygen text-xs font-semibold text-oni-text-strong disabled:opacity-50 transition-colors"
            >
              <CloudUpload className="w-4 h-4 shrink-0" />
              <span>保留本机存档并覆盖云端</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onDismiss}
              className="w-full inline-flex items-center justify-center min-h-[36px] px-3 py-1.5 rounded-lg text-xs text-oni-text-muted hover:text-oni-text-strong disabled:opacity-50"
            >
              稍后决定（暂不同步）
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
