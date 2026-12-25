import React, { useEffect, useState } from 'react';
import { Check, ClipboardPaste, Copy, Download, Image as ImageIcon, Share2, X } from 'lucide-react';
import type {
  BlueprintBomRow,
  BlueprintBuildingDef,
  BlueprintDocument,
  BlueprintOverlay,
} from '../../types/blueprint';
import type { ResolvedTheme } from '../../types/oni';
import {
  type BlueprintExportMode,
  renderBlueprintToPngDataUrl,
} from '../../utils/blueprint/pngExporter';
import type { BlueprintPowerAnalysis } from '../../utils/blueprint/powerAnalyzer';
import type { BlueprintRoomAnalysis } from '../../utils/blueprint/roomAnalyzer';
import {
  decodeSingleBlueprintShareCodeAsync,
  encodeSingleBlueprintShareCode,
  encodeSingleBlueprintShareCodeAsync,
} from '../../utils/blueprint/shareCode';

interface BlueprintExportModalProps {
  open: boolean;
  onClose: () => void;
  doc: BlueprintDocument;
  defMap: Record<string, BlueprintBuildingDef>;
  activeOverlay: BlueprintOverlay;
  theme: ResolvedTheme;
  roomAnalysis: BlueprintRoomAnalysis;
  powerAnalysis: BlueprintPowerAnalysis;
  bomRows: BlueprintBomRow[];
  netPowerW: number;
  netHeatKdtu: number;
  onImportBlueprint: (bp: BlueprintDocument) => void;
  onCopyText?: (text: string) => Promise<boolean>;
  onReadClipboard?: () => Promise<string | null>;
  hideFileDownload?: boolean;
}

export const BlueprintExportModal: React.FC<BlueprintExportModalProps> = ({
  open,
  onClose,
  doc,
  defMap,
  activeOverlay,
  theme,
  roomAnalysis,
  powerAnalysis,
  bomRows,
  netPowerW,
  netHeatKdtu,
  onImportBlueprint,
  onCopyText,
  onReadClipboard,
  hideFileDownload = false,
}) => {
  const [modalTab, setModalTab] = useState<'png' | 'share'>('png');
  const [exportMode, setExportMode] = useState<BlueprintExportMode>('multi_sheet');
  const [pngUrl, setPngUrl] = useState<string>('');
  const [shareCode, setShareCode] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [spriteTick, setSpriteTick] = useState(0);

  useEffect(() => {
    if (!open) return;
    if (modalTab === 'png') {
      const url = renderBlueprintToPngDataUrl({
        doc,
        defMap,
        activeOverlay,
        mode: exportMode,
        theme,
        roomAnalysis,
        powerAnalysis,
        bomRows,
        netPowerW,
        netHeatKdtu,
        onSpriteLoaded: () => setSpriteTick((t) => t + 1),
      });
      setPngUrl(url);
    }
  }, [
    open,
    modalTab,
    exportMode,
    doc,
    defMap,
    activeOverlay,
    theme,
    roomAnalysis,
    powerAnalysis,
    bomRows,
    netPowerW,
    netHeatKdtu,
    spriteTick,
  ]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setShareCode(encodeSingleBlueprintShareCode(doc));
    void encodeSingleBlueprintShareCodeAsync(doc).then((code) => {
      if (!cancelled) setShareCode(code);
    });
    return () => {
      cancelled = true;
    };
  }, [open, doc]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  if (!open) return null;

  const handleDownloadPng = () => {
    if (!pngUrl) return;
    const a = document.createElement('a');
    a.href = pngUrl;
    const safeName = doc.name.replace(/[\\/:*?"<>|]/g, '_');
    a.download = `${safeName}_${exportMode === 'multi_sheet' ? '工程总图' : activeOverlay}.png`;
    a.click();
  };

  const handleCopyShareCode = async () => {
    if (!shareCode) return;
    const ok = onCopyText
      ? await onCopyText(shareCode)
      : await navigator.clipboard
          ?.writeText(shareCode)
          .then(() => true)
          .catch(() => false);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handlePasteClipboard = async () => {
    if (onReadClipboard) {
      const txt = await onReadClipboard();
      if (txt) {
        setImportText(txt);
        setImportError(null);
      }
      return;
    }
    try {
      const txt = await navigator.clipboard.readText();
      if (txt) {
        setImportText(txt);
        setImportError(null);
      }
    } catch {
      setImportError('浏览器禁止自动读取剪贴板，请直接按 Ctrl+V 粘贴。');
    }
  };

  const handleImport = async () => {
    const res = await decodeSingleBlueprintShareCodeAsync(importText);
    if (!res.ok) {
      setImportError(res.error);
      return;
    }
    setImportError(null);
    setImportText('');
    onImportBlueprint(res.blueprint);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[88dvh] rounded-xl border border-oni-border bg-oni-surface shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-oni-border">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-bold text-oni-text-strong">蓝图图纸导出与分享码</h2>
            <div className="flex items-center gap-1 p-0.5 rounded-md bg-oni-bg border border-oni-border">
              <button
                type="button"
                onClick={() => setModalTab('png')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-colors ${
                  modalTab === 'png'
                    ? 'bg-oni-surface text-oni-text-strong font-semibold'
                    : 'text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>导出 PNG 图纸</span>
              </button>
              <button
                type="button"
                onClick={() => setModalTab('share')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-colors ${
                  modalTab === 'share'
                    ? 'bg-oni-surface text-oni-text-strong font-semibold'
                    : 'text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>分享码导入/导出</span>
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="p-1.5 rounded text-oni-text-muted hover:text-oni-text-strong hover:bg-oni-surface-hover"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {modalTab === 'png' ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setExportMode('multi_sheet')}
                    className={`px-3 py-1.5 rounded-md border text-xs transition-colors ${
                      exportMode === 'multi_sheet'
                        ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen font-semibold'
                        : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                    }`}
                  >
                    多视图工程蓝图总图（主图 + 分层小图 + BOM）
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportMode('single')}
                    className={`px-3 py-1.5 rounded-md border text-xs transition-colors ${
                      exportMode === 'single'
                        ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen font-semibold'
                        : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                    }`}
                  >
                    仅当前视图高清图
                  </button>
                </div>

                {!hideFileDownload && (
                  <button
                    type="button"
                    onClick={handleDownloadPng}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-oni-oxygen text-oni-on-accent text-xs font-semibold hover:bg-oni-oxygen-hover transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>下载 PNG</span>
                  </button>
                )}
              </div>

              {pngUrl && (
                <div className="rounded-lg border border-oni-border bg-oni-bg p-2 overflow-auto max-h-[58dvh]">
                  <img
                    src={pngUrl}
                    alt={`${doc.name} 蓝图导出预览`}
                    className="max-w-full h-auto mx-auto rounded"
                  />
                  {hideFileDownload && (
                    <div className="mt-2 text-center text-xs text-oni-text-subtle">
                      当前宿主环境支持长按上方高清图纸保存，或切换至「分享码」复制给好友。
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-oni-text-strong">
                    当前蓝图压缩分享码（{shareCode.startsWith('ONIBP2:') ? 'ONIBP2 压缩' : 'ONIBP1'}）
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyShareCode()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-oni-oxygen text-oni-on-accent text-xs font-semibold hover:bg-oni-oxygen-hover"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? '已复制分享码' : '复制分享码'}</span>
                  </button>
                </div>
                <textarea
                  readOnly
                  rows={4}
                  value={shareCode}
                  className="w-full p-2.5 rounded-lg border border-oni-border bg-oni-bg font-mono text-[11px] text-oni-text-body break-all"
                />
              </div>

              <div className="space-y-2 pt-3 border-t border-oni-border">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-oni-text-strong">
                    导入他人蓝图分享码（ONIBP2: / ONIBP1: / JSON）
                  </span>
                  <button
                    type="button"
                    onClick={() => void handlePasteClipboard()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-oni-border bg-oni-bg text-xs text-oni-text-muted hover:text-oni-oxygen"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5" />
                    <span>读取剪贴板</span>
                  </button>
                </div>
                <textarea
                  rows={4}
                  value={importText}
                  onChange={(e) => {
                    setImportText(e.target.value);
                    setImportError(null);
                  }}
                  placeholder="粘贴 ONIBP2:... 蓝图分享码或 JSON 后点击下方导入"
                  className="w-full p-2.5 rounded-lg border border-oni-border bg-oni-bg font-mono text-[11px] text-oni-text placeholder:text-oni-text-subtle"
                />
                {importError && <div className="text-xs text-oni-heat">{importError}</div>}
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => void handleImport()}
                    className="px-4 py-1.5 rounded-md bg-oni-bio text-oni-on-accent text-xs font-semibold hover:bg-oni-bio-hover"
                  >
                    导入为新蓝图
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
