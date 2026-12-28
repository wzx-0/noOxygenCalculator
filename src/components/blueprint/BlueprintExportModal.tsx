import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  FolderOpen,
  Gamepad2,
  Image as ImageIcon,
  Save,
  Share2,
  Upload,
  X,
} from 'lucide-react';
import type {
  BlueprintBomRow,
  BlueprintBuildingDef,
  BlueprintDocument,
  BlueprintOverlay,
  ConduitLayerType,
} from '../../types/blueprint';
import type { ResolvedTheme } from '../../types/oni';
import {
  type BlueprintsV2ExportOptions,
  type BlueprintsV2ImportReport,
  exportToBlueprintsV2ClipboardString,
  exportToBlueprintsV2Json,
  importFromBlueprintsV2,
  isBlueprintsV2Payload,
  parseBlueprintsV2Payload,
} from '../../utils/blueprint/blueprintsV2Codec';
import {
  supportsLocalBlueprintDirAccess,
  writeLocalBlueprintFile,
} from '../../utils/blueprint/localBlueprintDir';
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

export type BlueprintExportModalTab = 'png' | 'share' | 'mod';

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
  initialTab?: BlueprintExportModalTab;
  /** Optional connected local ONI blueprints/ directory handle (desktop Web only) */
  localDirHandle?: FileSystemDirectoryHandle | null;
  onLocalDirSaved?: (relPath: string) => void;
  onRequestConnectLocalDir?: () => void;
}

const DEFAULT_CONDUIT_FLAGS: Record<ConduitLayerType, boolean> = {
  liquid: true,
  gas: true,
  power: true,
  automation: true,
  conveyor: true,
};

const CONDUIT_LAYER_LABELS: Array<{ id: ConduitLayerType; label: string }> = [
  { id: 'liquid', label: '水管' },
  { id: 'gas', label: '气管' },
  { id: 'power', label: '电线' },
  { id: 'automation', label: '自控' },
  { id: 'conveyor', label: '轨道' },
];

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
  initialTab = 'png',
  localDirHandle = null,
  onLocalDirSaved,
  onRequestConnectLocalDir,
}) => {
  const [modalTab, setModalTab] = useState<BlueprintExportModalTab>(initialTab);
  const [exportMode, setExportMode] = useState<BlueprintExportMode>('multi_sheet');
  const [pngUrl, setPngUrl] = useState<string>('');
  const [shareCode, setShareCode] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [spriteTick, setSpriteTick] = useState(0);

  // Blueprints Expanded (BlueprintsV2) Export Options
  const [v2IncludeBuildings, setV2IncludeBuildings] = useState(true);
  const [v2IncludeTiles, setV2IncludeTiles] = useState(true);
  const [v2IncludeBackwalls, setV2IncludeBackwalls] = useState(true);
  const [v2IncludeConduits, setV2IncludeConduits] = useState<Record<ConduitLayerType, boolean>>(DEFAULT_CONDUIT_FLAGS);
  const [v2IncludeSettings, setV2IncludeSettings] = useState(true);
  const [v2IncludeElementNotes, setV2IncludeElementNotes] = useState(true); // Default ON per user preference
  const [v2IncludeTextNotes, setV2IncludeTextNotes] = useState(true);
  const [v2IncludeGeyserNotes, setV2IncludeGeyserNotes] = useState(true);
  const [v2GenerateDigs, setV2GenerateDigs] = useState(false);
  const [v2Copied, setV2Copied] = useState(false);
  const [v2ExportError, setV2ExportError] = useState<string | null>(null);
  const [v2SaveStatus, setV2SaveStatus] = useState<string | null>(null);

  // Blueprints Expanded Import State
  const [v2ImportText, setV2ImportText] = useState('');
  const [v2PreserveMod, setV2PreserveMod] = useState(false); // Default SKIP per user preference
  const [v2ImportError, setV2ImportError] = useState<string | null>(null);
  const [v2ImportReport, setV2ImportReport] = useState<BlueprintsV2ImportReport | null>(null);
  const [v2PendingDocs, setV2PendingDocs] = useState<Array<{ doc: BlueprintDocument; report: BlueprintsV2ImportReport }>>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const canUseDirAccess = !hideFileDownload && supportsLocalBlueprintDirAccess();

  useEffect(() => {
    if (open) {
      setModalTab(initialTab);
      setV2ExportError(null);
      setV2SaveStatus(null);
      setV2ImportError(null);
      setV2ImportReport(null);
      setV2PendingDocs([]);
    }
  }, [open, initialTab]);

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

  const v2ExportOptions: BlueprintsV2ExportOptions = useMemo(
    () => ({
      includeBuildings: v2IncludeBuildings,
      includeTiles: v2IncludeTiles,
      includeBackwalls: v2IncludeBackwalls,
      includeConduits: v2IncludeConduits,
      includeBuildingSettings: v2IncludeSettings,
      includeElementNotes: v2IncludeElementNotes,
      includeTextNotes: v2IncludeTextNotes,
      includeGeyserNotes: v2IncludeGeyserNotes,
      generateDigCommands: v2GenerateDigs,
      includeImportedDigCommands: true,
      preserveModBuildings: true,
    }),
    [
      v2IncludeBuildings,
      v2IncludeTiles,
      v2IncludeBackwalls,
      v2IncludeConduits,
      v2IncludeSettings,
      v2IncludeElementNotes,
      v2IncludeTextNotes,
      v2IncludeGeyserNotes,
      v2GenerateDigs,
    ],
  );

  const v2ExportSummary = useMemo(() => {
    const obj = exportToBlueprintsV2Json(doc, defMap, v2ExportOptions);
    const notes = obj.worldNotes ?? [];
    const elNotes = notes.filter((n) => n.type === 1).length;
    const txtNotes = notes.filter((n) => n.type === 0).length;
    return {
      entries: obj.buildings?.length ?? 0,
      elNotes,
      txtNotes,
      digs: obj.digcommands?.length ?? 0,
    };
  }, [doc, defMap, v2ExportOptions]);

  if (!open) return null;

  const copyHelper = async (text: string) =>
    onCopyText
      ? onCopyText(text)
      : navigator.clipboard
          ?.writeText(text)
          .then(() => true)
          .catch(() => false);

  const readClipboardHelper = async (): Promise<string | null> => {
    if (onReadClipboard) return onReadClipboard();
    try {
      return await navigator.clipboard.readText();
    } catch {
      return null;
    }
  };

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
    const ok = await copyHelper(shareCode);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handlePasteClipboard = async () => {
    const txt = await readClipboardHelper();
    if (txt) {
      setImportText(txt);
      setImportError(null);
    } else {
      setImportError('浏览器禁止自动读取剪贴板，请直接按 Ctrl+V 粘贴。');
    }
  };

  const handleImport = async () => {
    const trimmed = importText.trim();
    if (isBlueprintsV2Payload(trimmed)) {
      try {
        const parsed = await parseBlueprintsV2Payload(trimmed);
        const { doc: imported } = importFromBlueprintsV2(parsed, defMap, {
          preserveModBuildings: v2PreserveMod,
        });
        setImportError(null);
        setImportText('');
        onImportBlueprint(imported);
        onClose();
        return;
      } catch (e) {
        setImportError(e instanceof Error ? e.message : 'BlueprintsV2 格式解析失败。');
        return;
      }
    }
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

  const handleSyncOverlayToExport = () => {
    if (activeOverlay === 'all' || activeOverlay === 'room' || activeOverlay === 'gas_env') {
      setV2IncludeBuildings(true);
      setV2IncludeTiles(true);
      setV2IncludeBackwalls(true);
      setV2IncludeConduits({ ...DEFAULT_CONDUIT_FLAGS });
      setV2IncludeElementNotes(true);
      setV2IncludeTextNotes(true);
      return;
    }
    setV2IncludeBuildings(false);
    setV2IncludeTiles(false);
    setV2IncludeBackwalls(false);
    setV2IncludeElementNotes(false);
    setV2IncludeTextNotes(false);
    setV2IncludeConduits({
      liquid: activeOverlay === 'liquid',
      gas: activeOverlay === 'gas',
      power: activeOverlay === 'power',
      automation: activeOverlay === 'automation',
      conveyor: activeOverlay === 'conveyor',
    });
  };

  const handleCopyV2Clipboard = async () => {
    setV2ExportError(null);
    setV2SaveStatus(null);
    try {
      const code = await exportToBlueprintsV2ClipboardString(doc, defMap, v2ExportOptions);
      const ok = await copyHelper(code);
      if (ok) {
        setV2Copied(true);
        window.setTimeout(() => setV2Copied(false), 2000);
      } else {
        setV2ExportError('剪贴板写入失败，请尝试下载 .blueprint 文件。');
      }
    } catch (e) {
      setV2ExportError(e instanceof Error ? e.message : '导出失败。');
    }
  };

  const handleDownloadV2File = () => {
    setV2ExportError(null);
    setV2SaveStatus(null);
    const jsonObj = exportToBlueprintsV2Json(doc, defMap, v2ExportOptions);
    const text = JSON.stringify(jsonObj, null, 2);
    const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = (doc.name || 'blueprint').replace(/[\\/:*?"<>|]/g, '_');
    a.href = url;
    a.download = `${safeName}.blueprint`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleSaveToLocalDir = async () => {
    if (!localDirHandle) return;
    setV2ExportError(null);
    setV2SaveStatus(null);
    try {
      const jsonObj = exportToBlueprintsV2Json(doc, defMap, v2ExportOptions);
      const text = JSON.stringify(jsonObj, null, 2);
      const { relPath } = await writeLocalBlueprintFile(localDirHandle, {
        folder: doc.folder,
        name: doc.name,
        jsonText: text,
      });
      setV2SaveStatus(`已写入 ${relPath}，游戏内 Blueprints Expanded 将自动热重载！`);
      onLocalDirSaved?.(relPath);
    } catch (e) {
      setV2ExportError(e instanceof Error ? e.message : '写入本地蓝图目录失败。');
    }
  };

  const handlePasteV2Clipboard = async () => {
    const txt = await readClipboardHelper();
    if (txt) {
      setV2ImportText(txt);
      setV2ImportError(null);
      setV2ImportReport(null);
    } else {
      setV2ImportError('浏览器禁止自动读取剪贴板，请按 Ctrl+V 粘贴。');
    }
  };

  const handleParseV2Text = async () => {
    setV2ImportError(null);
    setV2ImportReport(null);
    setV2PendingDocs([]);
    try {
      const parsed = await parseBlueprintsV2Payload(v2ImportText);
      const res = importFromBlueprintsV2(parsed, defMap, {
        preserveModBuildings: v2PreserveMod,
      });
      setV2ImportReport(res.report);
      setV2PendingDocs([res]);
    } catch (e) {
      setV2ImportError(e instanceof Error ? e.message : '解析 Blueprints Expanded 蓝图失败。');
    }
  };

  const handlePickV2Files = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;
    setV2ImportError(null);
    setV2ImportReport(null);
    const parsedBatch: Array<{ doc: BlueprintDocument; report: BlueprintsV2ImportReport }> = [];
    const errors: string[] = [];
    for (const file of files) {
      try {
        const text = await file.text();
        const json = await parseBlueprintsV2Payload(text);
        const fallbackName = file.name.replace(/\.(blueprint|json)$/i, '');
        const res = importFromBlueprintsV2(json, defMap, {
          preserveModBuildings: v2PreserveMod,
          fallbackName,
        });
        parsedBatch.push(res);
      } catch (err) {
        errors.push(`${file.name}: ${err instanceof Error ? err.message : '格式错误'}`);
      }
    }
    if (parsedBatch.length === 1) {
      setV2ImportReport(parsedBatch[0].report);
    }
    setV2PendingDocs(parsedBatch);
    if (errors.length > 0) {
      setV2ImportError(errors.join('；'));
    }
  };

  const handleConfirmV2Import = () => {
    if (v2PendingDocs.length === 0) return;
    for (const item of v2PendingDocs) {
      onImportBlueprint(item.doc);
    }
    setV2PendingDocs([]);
    setV2ImportText('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90dvh] rounded-xl border border-oni-border bg-oni-surface shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-oni-border">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0">
            <h2 className="text-sm font-bold text-oni-text-strong whitespace-nowrap">
              蓝图导出与互通
            </h2>
            <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-oni-bg border border-oni-border overflow-x-auto max-w-full">
              <button
                type="button"
                onClick={() => setModalTab('mod')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs transition-colors whitespace-nowrap ${
                  modalTab === 'mod'
                    ? 'bg-oni-surface text-oni-oxygen font-semibold'
                    : 'text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
                <span>游戏蓝图 Mod</span>
              </button>
              <button
                type="button"
                onClick={() => setModalTab('png')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs transition-colors whitespace-nowrap ${
                  modalTab === 'png'
                    ? 'bg-oni-surface text-oni-text-strong font-semibold'
                    : 'text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                <span>PNG 图纸</span>
              </button>
              <button
                type="button"
                onClick={() => setModalTab('share')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs transition-colors whitespace-nowrap ${
                  modalTab === 'share'
                    ? 'bg-oni-surface text-oni-text-strong font-semibold'
                    : 'text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                <Share2 className="w-3.5 h-3.5 shrink-0" />
                <span>分享码</span>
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
          {modalTab === 'mod' && (
            <div className="space-y-4">
              {/* Export section */}
              <div className="rounded-lg border border-oni-border bg-oni-bg/50 p-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-oni-text-strong">
                      导出到游戏 · Blueprints Expanded (BlueprintsV2 v3)
                    </div>
                    <div className="text-[11px] text-oni-text-subtle mt-0.5 font-mono tabular-nums">
                      预计输出 {v2ExportSummary.entries} 条建筑/管线
                      {v2ExportSummary.elNotes > 0 ? ` · ${v2ExportSummary.elNotes} 个气液元素便签` : ''}
                      {v2ExportSummary.txtNotes > 0 ? ` · ${v2ExportSummary.txtNotes} 个文字便签` : ''}
                      {v2ExportSummary.digs > 0 ? ` · ${v2ExportSummary.digs} 个挖空` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSyncOverlayToExport}
                    className="px-2 py-1 rounded border border-oni-border bg-oni-surface text-[11px] text-oni-text-muted hover:text-oni-oxygen hover:border-oni-oxygen"
                  >
                    同步当前视图图层
                  </button>
                </div>

                {/* Layer filter chips */}
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {[
                    { label: '建筑', checked: v2IncludeBuildings, toggle: () => setV2IncludeBuildings((v) => !v) },
                    { label: '砖墙/门', checked: v2IncludeTiles, toggle: () => setV2IncludeTiles((v) => !v) },
                    { label: '背景墙', checked: v2IncludeBackwalls, toggle: () => setV2IncludeBackwalls((v) => !v) },
                    ...CONDUIT_LAYER_LABELS.map((c) => ({
                      label: c.label,
                      checked: v2IncludeConduits[c.id],
                      toggle: () =>
                        setV2IncludeConduits((prev) => ({ ...prev, [c.id]: !prev[c.id] })),
                    })),
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={item.toggle}
                      className={`px-2 py-0.5 rounded border transition-colors ${
                        item.checked
                          ? 'border-oni-oxygen/70 bg-oni-oxygen/12 text-oni-oxygen font-semibold'
                          : 'border-oni-border bg-oni-surface text-oni-text-subtle'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-oni-text-body">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={v2IncludeSettings}
                      onChange={(e) => setV2IncludeSettings(e.target.checked)}
                    />
                    <span>导出建筑参数设置（阈值/阀/定时器/装载器与存储筛选）</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={v2IncludeElementNotes}
                      onChange={(e) => setV2IncludeElementNotes(e.target.checked)}
                    />
                    <span>气液格导出为元素便签 (ElementNote)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={v2IncludeTextNotes}
                      onChange={(e) => setV2IncludeTextNotes(e.target.checked)}
                    />
                    <span>文字备注导出为游戏便签 (TextNote)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={v2IncludeGeyserNotes}
                      onChange={(e) => setV2IncludeGeyserNotes(e.target.checked)}
                    />
                    <span>为间歇泉生成喷口定位便签 (TextNote)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={v2GenerateDigs}
                      onChange={(e) => setV2GenerateDigs(e.target.checked)}
                    />
                    <span>为气液空腔生成挖空指令 (digcommands)</span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleCopyV2Clipboard()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-oni-oxygen text-oni-on-accent text-xs font-semibold hover:bg-oni-oxygen-hover transition-colors"
                  >
                    {v2Copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{v2Copied ? '已复制游戏蓝图码' : '复制游戏剪贴板蓝图码'}</span>
                  </button>

                  {!hideFileDownload && (
                    <button
                      type="button"
                      onClick={handleDownloadV2File}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-oni-border bg-oni-surface text-xs font-semibold text-oni-text-strong hover:border-oni-oxygen hover:text-oni-oxygen transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>下载 .blueprint 文件</span>
                    </button>
                  )}

                  {canUseDirAccess &&
                    (localDirHandle ? (
                      <button
                        type="button"
                        onClick={() => void handleSaveToLocalDir()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-oni-bio text-oni-on-accent text-xs font-semibold hover:bg-oni-bio-hover transition-colors"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>直接保存到游戏目录</span>
                      </button>
                    ) : (
                      onRequestConnectLocalDir && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onRequestConnectLocalDir();
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-oni-border bg-oni-surface text-xs text-oni-text-muted hover:border-oni-oxygen hover:text-oni-oxygen transition-colors"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          <span>关联本地 blueprints/ 目录</span>
                        </button>
                      )
                    ))}
                </div>

                {v2SaveStatus && <div className="text-xs text-oni-bio">{v2SaveStatus}</div>}
                {v2ExportError && <div className="text-xs text-oni-heat">{v2ExportError}</div>}
                <div className="text-[11px] text-oni-text-subtle">
                  游戏内使用方法：开启 <b>Blueprints Expanded</b> 后，点「剪贴板导入新蓝图」即可；或将 <code>.blueprint</code> 放入 <code>Documents\Klei\OxygenNotIncluded\blueprints\</code>，游戏无需重启会自动热重载。
                </div>
              </div>

              {/* Import section */}
              <div className="rounded-lg border border-oni-border bg-oni-bg/50 p-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-oni-text-strong">
                    从游戏导入 · Blueprints Expanded 蓝图
                  </span>
                  <div className="flex items-center gap-1.5">
                    {!hideFileDownload && (
                      <>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".blueprint,.json"
                          multiple
                          className="hidden"
                          onChange={(e) => void handlePickV2Files(e)}
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-oni-border bg-oni-surface text-xs text-oni-text-strong hover:border-oni-oxygen hover:text-oni-oxygen"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>选择 .blueprint 文件</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => void handlePasteV2Clipboard()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-oni-border bg-oni-surface text-xs text-oni-text-muted hover:text-oni-oxygen"
                    >
                      <ClipboardPaste className="w-3.5 h-3.5" />
                      <span>读取剪贴板</span>
                    </button>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-oni-text-body cursor-pointer">
                  <input
                    type="checkbox"
                    checked={v2PreserveMod}
                    onChange={(e) => setV2PreserveMod(e.target.checked)}
                  />
                  <span>保留未知/第三方 Mod 建筑为虚线占位块（默认跳过，仅导入原版与 DLC 建筑）</span>
                </label>

                <textarea
                  rows={3}
                  value={v2ImportText}
                  onChange={(e) => {
                    setV2ImportText(e.target.value);
                    setV2ImportError(null);
                    setV2ImportReport(null);
                    setV2PendingDocs([]);
                  }}
                  placeholder="粘贴游戏中导出的蓝图字符串（Base64）或 .blueprint JSON 内容，然后点击下方解析预览…"
                  className="w-full p-2.5 rounded-lg border border-oni-border bg-oni-surface font-mono text-[11px] text-oni-text placeholder:text-oni-text-subtle"
                />

                {v2ImportError && <div className="text-xs text-oni-heat">{v2ImportError}</div>}

                {v2ImportReport && (
                  <div className="rounded-md border border-oni-oxygen/40 bg-oni-oxygen/8 p-2.5 space-y-1.5 text-xs">
                    <div className="font-semibold text-oni-text-strong">
                      已解析「{v2ImportReport.friendlyName}」（v{v2ImportReport.version} · {v2ImportReport.width}×{v2ImportReport.height}）
                    </div>
                    <div className="text-[11px] text-oni-text-body font-mono tabular-nums">
                      建筑 {v2ImportReport.matchedBuildings} · 管线 {v2ImportReport.matchedConduits} · 背景墙 {v2ImportReport.matchedBackwalls} · 参数 {v2ImportReport.appliedSettingsCount} · 元素便签 {v2ImportReport.importedElementNotes} · 文字便签 {v2ImportReport.importedTextNotes}
                    </div>
                    {v2ImportReport.skippedModBuildings.length > 0 && (
                      <div className="flex items-start gap-1.5 text-[11px] text-amber-400">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>
                          已跳过第三方 Mod 建筑：
                          {v2ImportReport.skippedModBuildings
                            .slice(0, 8)
                            .map((m) => `${m.prefabId}(${m.count})`)
                            .join('、')}
                          {v2ImportReport.skippedModBuildings.length > 8 ? ' 等' : ''}
                        </span>
                      </div>
                    )}
                    {v2ImportReport.preservedModBuildings.length > 0 && (
                      <div className="text-[11px] text-violet-300">
                        已保留占位 Mod 建筑：
                        {v2ImportReport.preservedModBuildings
                          .slice(0, 8)
                          .map((m) => `${m.prefabId}(${m.count})`)
                          .join('、')}
                      </div>
                    )}
                  </div>
                )}

                {v2PendingDocs.length > 1 && (
                  <div className="rounded-md border border-oni-oxygen/40 bg-oni-oxygen/8 p-2.5 text-xs text-oni-text-strong">
                    已就绪批量导入 <b>{v2PendingDocs.length}</b> 份蓝图文件。
                  </div>
                )}

                <div className="flex items-center justify-end gap-2">
                  {v2ImportText.trim() && v2PendingDocs.length === 0 && (
                    <button
                      type="button"
                      onClick={() => void handleParseV2Text()}
                      className="px-3.5 py-1.5 rounded-md border border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen text-xs font-semibold hover:bg-oni-oxygen/20"
                    >
                      解析预览
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={v2PendingDocs.length === 0}
                    onClick={handleConfirmV2Import}
                    className="px-4 py-1.5 rounded-md bg-oni-bio text-oni-on-accent text-xs font-semibold hover:bg-oni-bio-hover disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {v2PendingDocs.length > 1
                      ? `确认导入全部 ${v2PendingDocs.length} 份蓝图`
                      : '确认导入为新蓝图'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {modalTab === 'png' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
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
                      当前宿主环境支持长按上方高清图纸保存，或切换至「分享码 / 游戏蓝图 Mod」复制。
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {modalTab === 'share' && (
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
                    导入蓝图分享码（自动识别 ONIBP2 / ONIBP1 / BlueprintsV2）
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
                  placeholder="粘贴 ONIBP2:... 分享码、JSON 或游戏 Blueprints Expanded 蓝图字符串"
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
