import React, { useRef, useState } from 'react';
import { Check, ClipboardPaste, Copy, Download, FileUp, Upload, X } from 'lucide-react';

interface ExportImportModalProps {
  open: boolean;
  initialTab: 'markdown' | 'json';
  markdownReport: string;
  jsonConfig: string;
  blueprintShareCode?: string;
  onImportJson: (
    raw: string,
  ) => { ok: boolean; error?: string } | Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
  /** Optional platform clipboard writer (e.g. Heybox hbSDK.device.setClipboard or Capacitor Clipboard) */
  onCopyText?: (text: string) => Promise<boolean>;
  /** Optional platform clipboard reader (e.g. Capacitor Clipboard.read) */
  onReadClipboard?: () => Promise<string | null>;
  /** Optional platform file exporter (e.g. Capacitor Filesystem + Share sheet on Android) */
  onExportFile?: (filename: string, content: string) => Promise<boolean>;
  /** Optional label override for the JSON file export button */
  exportFileLabel?: string;
  /** Hide file download button in restricted mobile WebView environments when desired */
  hideFileDownload?: boolean;
}

function fallbackExecCopy(text: string): boolean {
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', 'true');
    el.style.position = 'fixed';
    el.style.top = '-9999px';
    el.style.left = '-9999px';
    document.body.appendChild(el);
    el.focus();
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export const ExportImportModal: React.FC<ExportImportModalProps> = ({
  open,
  initialTab,
  markdownReport,
  jsonConfig,
  blueprintShareCode,
  onImportJson,
  onClose,
  onCopyText,
  onReadClipboard,
  onExportFile,
  exportFileLabel = '下载文件',
  hideFileDownload = false,
}) => {
  const [tab, setTab] = useState<'markdown' | 'json'>(initialTab);
  const [copied, setCopied] = useState<'none' | 'main' | 'share'>('none');
  const [copyNote, setCopyNote] = useState<string | null>(null);
  const [importText, setImportText] = useState('');
  const [importFeedback, setImportFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(
    null,
  );
  const exportTextareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setTab(initialTab);
    setImportFeedback(null);
    setCopyNote(null);
  }, [initialTab, open]);

  if (!open) return null;

  const handleCopy = async (text: string, kind: 'main' | 'share' = 'main') => {
    let ok = false;
    if (onCopyText) {
      try {
        ok = await onCopyText(text);
      } catch {
        ok = false;
      }
    }
    if (!ok && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        ok = true;
      } catch {
        ok = false;
      }
    }
    if (!ok) {
      ok = fallbackExecCopy(text);
    }

    if (ok) {
      setCopied(kind);
      setCopyNote(null);
      setTimeout(() => setCopied('none'), 1800);
    } else {
      setCopied('none');
      setCopyNote('当前环境限制自动剪贴板，已为你选中下方文本，请长按复制。');
      if (exportTextareaRef.current) {
        exportTextareaRef.current.focus();
        exportTextareaRef.current.select();
      }
    }
  };

  const handleDownloadJson = async () => {
    const filename = `oni-u60-colony-config-${new Date().toISOString().slice(0, 10)}.json`;
    if (onExportFile) {
      try {
        const handled = await onExportFile(filename, jsonConfig);
        if (handled) {
          setCopyNote(null);
          return;
        }
      } catch {
        // Fall through to standard browser download
      }
    }
    const blob = new Blob([jsonConfig], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePasteFromClipboard = async () => {
    let text: string | null = null;
    if (onReadClipboard) {
      try {
        text = await onReadClipboard();
      } catch {
        text = null;
      }
    }
    if (!text && navigator.clipboard?.readText) {
      try {
        text = await navigator.clipboard.readText();
      } catch {
        text = null;
      }
    }
    if (text && text.trim()) {
      setImportText(text.trim());
      setImportFeedback({
        type: 'ok',
        msg: '已从剪贴板填入内容，请点击「应用导入配置」生效。',
      });
    } else {
      setImportFeedback({
        type: 'err',
        msg: '剪贴板为空或当前环境不允许自动读取，请直接长按输入框粘贴。',
      });
    }
  };

  const handleSelectJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const content = await file.text();
      if (!content.trim()) {
        setImportFeedback({ type: 'err', msg: '所选文件内容为空。' });
        return;
      }
      const res = await onImportJson(content);
      if (res.ok) {
        setImportText('');
        setImportFeedback({
          type: 'ok',
          msg: `已从文件「${file.name}」成功导入配置并重新计算。`,
        });
      } else {
        setImportText(content);
        setImportFeedback({
          type: 'err',
          msg: res.error || '所选 JSON 文件格式解析失败，请检查内容。',
        });
      }
    } catch {
      setImportFeedback({ type: 'err', msg: '读取所选文件失败，请重试。' });
    }
  };

  const handleRunImport = async () => {
    if (!importText.trim()) {
      setImportFeedback({ type: 'err', msg: '请先粘贴配置 JSON 或 ONI1:/ONI2: 蓝图分享码。' });
      return;
    }
    const res = await onImportJson(importText);
    if (res.ok) {
      setImportFeedback({ type: 'ok', msg: '殖民地配置已成功导入并重新计算。' });
      setImportText('');
    } else {
      setImportFeedback({ type: 'err', msg: res.error || 'JSON 格式解析失败，请检查内容。' });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="导出报告与配置管理"
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-t-2xl sm:rounded-xl border border-oni-border bg-oni-surface shadow-2xl overflow-hidden pb-safe-hb sm:pb-0"
      >
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-oni-border shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('markdown')}
              className={`min-h-[36px] px-3 py-1.5 rounded-md text-ui font-semibold transition-colors whitespace-nowrap ${
                tab === 'markdown'
                  ? 'bg-oni-oxygen/15 text-oni-oxygen'
                  : 'text-oni-text-muted hover:text-oni-text-strong'
              }`}
            >
              Markdown 报告
            </button>
            <button
              type="button"
              onClick={() => setTab('json')}
              className={`min-h-[36px] px-3 py-1.5 rounded-md text-ui font-semibold transition-colors whitespace-nowrap ${
                tab === 'json'
                  ? 'bg-oni-oxygen/15 text-oni-oxygen'
                  : 'text-oni-text-muted hover:text-oni-text-strong'
              }`}
            >
              JSON 互通导入/导出
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭窗口"
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-md text-oni-text-muted hover:text-oni-text-strong hover:bg-oni-surface-hover"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
          {copyNote && (
            <div className="px-3 py-2 rounded-md border border-oni-power/40 bg-oni-power/10 text-xs text-oni-power">
              {copyNote}
            </div>
          )}

          {tab === 'markdown' ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-oni-text-muted">
                  可直接复制粘贴至小黑盒社区帖、Wiki 或玩家群分享当前殖民地数值方案。
                </p>
                <button
                  type="button"
                  onClick={() => handleCopy(markdownReport, 'main')}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-oni-bio text-oni-on-accent text-ui font-semibold hover:bg-oni-bio-hover transition-colors whitespace-nowrap shrink-0"
                >
                  {copied === 'main' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copied === 'main' ? '已复制' : '复制 Markdown'}
                </button>
              </div>
              <textarea
                ref={exportTextareaRef}
                readOnly
                value={markdownReport}
                rows={13}
                className="w-full rounded-md border border-oni-border bg-oni-bg p-3 font-mono text-xs text-oni-text-body focus:outline-none focus:border-oni-oxygen"
              />
            </>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-ui font-semibold text-oni-text-strong">
                    当前殖民地配置 JSON（与网页端 / 游戏内 Mod 互通）
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(jsonConfig, 'main')}
                      className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-oni-border bg-oni-bg text-xs text-oni-text hover:border-oni-oxygen whitespace-nowrap"
                    >
                      {copied === 'main' ? (
                        <Check className="w-3.5 h-3.5 text-oni-bio" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copied === 'main' ? '已复制' : '复制 JSON'}
                    </button>
                    {blueprintShareCode && (
                      <button
                        type="button"
                        onClick={() => handleCopy(blueprintShareCode, 'share')}
                        title="复制单行紧凑蓝图分享码（ONI1:...），适合在评论区或聊天框快速粘贴"
                        className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-oni-bio/40 bg-oni-bio/10 text-xs font-medium text-oni-bio hover:bg-oni-bio/18 whitespace-nowrap"
                      >
                        {copied === 'share' ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copied === 'share' ? '已复制分享码' : '复制分享码'}
                      </button>
                    )}
                    {!hideFileDownload && (
                      <button
                        type="button"
                        onClick={() => void handleDownloadJson()}
                        className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-oni-oxygen text-oni-on-accent text-xs font-semibold hover:bg-oni-oxygen-hover whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {exportFileLabel}
                      </button>
                    )}
                  </div>
                </div>
                <textarea
                  ref={exportTextareaRef}
                  readOnly
                  value={jsonConfig}
                  rows={5}
                  className="w-full rounded-md border border-oni-border bg-oni-bg p-2.5 font-mono text-xs text-oni-text-muted focus:outline-none"
                />
              </div>

              <div className="space-y-2 pt-3 border-t border-oni-border">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-ui font-semibold text-oni-text-strong">
                    导入配置 JSON 或分享码 (ONI1:)
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handlePasteFromClipboard()}
                      className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-oni-border bg-oni-bg text-xs text-oni-text hover:border-oni-oxygen whitespace-nowrap"
                    >
                      <ClipboardPaste className="w-3.5 h-3.5" />
                      从剪贴板粘贴
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-oni-border bg-oni-bg text-xs text-oni-text hover:border-oni-oxygen whitespace-nowrap"
                    >
                      <FileUp className="w-3.5 h-3.5" />
                      从文件导入
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json,application/json,text/plain"
                      onChange={(e) => void handleSelectJsonFile(e)}
                      className="hidden"
                    />
                  </div>
                </div>
                <textarea
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder="在此粘贴网页端、小黑盒、游戏内 Mod 导出的配置 JSON，或单行 ONI1: 蓝图分享码..."
                  rows={5}
                  className="w-full rounded-md border border-oni-border bg-oni-bg p-2.5 font-mono text-xs text-oni-text-strong placeholder-oni-text-subtle focus:outline-none focus:border-oni-oxygen"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs">
                    {importFeedback && (
                      <span
                        className={
                          importFeedback.type === 'ok' ? 'text-oni-bio' : 'text-oni-heat'
                        }
                      >
                        {importFeedback.msg}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleRunImport}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-oni-bio text-oni-on-accent text-ui font-semibold hover:bg-oni-bio-hover transition-colors whitespace-nowrap shrink-0"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    应用导入配置
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
