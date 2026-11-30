import React, { useState } from 'react';
import { Check, Copy, Download, Upload, X } from 'lucide-react';

interface ExportImportModalProps {
  open: boolean;
  initialTab: 'markdown' | 'json';
  markdownReport: string;
  jsonConfig: string;
  onImportJson: (raw: string) => { ok: boolean; error?: string };
  onClose: () => void;
}

export const ExportImportModal: React.FC<ExportImportModalProps> = ({
  open,
  initialTab,
  markdownReport,
  jsonConfig,
  onImportJson,
  onClose,
}) => {
  const [tab, setTab] = useState<'markdown' | 'json'>(initialTab);
  const [copied, setCopied] = useState(false);
  const [importText, setImportText] = useState('');
  const [importFeedback, setImportFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(
    null,
  );

  React.useEffect(() => {
    setTab(initialTab);
    setImportFeedback(null);
  }, [initialTab, open]);

  if (!open) return null;

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([jsonConfig], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `oni-u60-colony-config-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunImport = () => {
    if (!importText.trim()) {
      setImportFeedback({ type: 'err', msg: '请先粘贴配置 JSON 内容。' });
      return;
    }
    const res = onImportJson(importText);
    if (res.ok) {
      setImportFeedback({ type: 'ok', msg: '殖民地配置已成功导入并重新计算。' });
      setImportText('');
    } else {
      setImportFeedback({ type: 'err', msg: res.error || 'JSON 格式解析失败，请检查内容。' });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="导出报告与配置管理"
        className="w-full max-w-2xl rounded-lg border border-[#2C3545] bg-[#1E242E] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#2C3545]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('markdown')}
              className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
                tab === 'markdown'
                  ? 'bg-[#00D2FF]/15 text-[#00D2FF]'
                  : 'text-[#8A99B2] hover:text-white'
              }`}
            >
              Markdown 配比报告
            </button>
            <button
              type="button"
              onClick={() => setTab('json')}
              className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
                tab === 'json'
                  ? 'bg-[#00D2FF]/15 text-[#00D2FF]'
                  : 'text-[#8A99B2] hover:text-white'
              }`}
            >
              JSON 导出 / 导入
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭窗口"
            className="p-1.5 rounded text-[#8A99B2] hover:text-white hover:bg-[#252C38]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {tab === 'markdown' ? (
            <>
              <div className="flex items-center justify-between">
                <p className="text-xs text-[#94A3B8]">
                  可直接复制粘贴至 GitHub Issue、Wiki 或玩家社区分享当前殖民地数值方案。
                </p>
                <button
                  type="button"
                  onClick={() => handleCopy(markdownReport)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#00E676] text-[#0B1117] text-xs font-semibold hover:bg-[#33EB91] transition-colors whitespace-nowrap shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? '已复制' : '复制 Markdown'}
                </button>
              </div>
              <textarea
                readOnly
                value={markdownReport}
                rows={15}
                className="w-full rounded border border-[#2C3545] bg-[#14181F] p-3 font-mono text-xs text-[#CBD5E1] focus:outline-none focus:border-[#00D2FF]"
              />
            </>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">当前殖民地配置 JSON</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(jsonConfig)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#2C3545] bg-[#14181F] text-xs text-[#E6EDF5] hover:border-[#00D2FF]"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-[#00E676]" /> : <Copy className="w-3.5 h-3.5" />}
                      {copied ? '已复制' : '复制 JSON'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadJson}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#00D2FF] text-[#0B1117] text-xs font-semibold hover:bg-[#33DBFF]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      下载文件
                    </button>
                  </div>
                </div>
                <textarea
                  readOnly
                  value={jsonConfig}
                  rows={6}
                  className="w-full rounded border border-[#2C3545] bg-[#14181F] p-2.5 font-mono text-[11px] text-[#94A3B8] focus:outline-none"
                />
              </div>

              <div className="space-y-2 pt-3 border-t border-[#2C3545]">
                <span className="text-xs font-semibold text-white">导入配置 JSON</span>
                <textarea
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder="在此粘贴之前导出的殖民地配置 JSON..."
                  rows={5}
                  className="w-full rounded border border-[#2C3545] bg-[#14181F] p-2.5 font-mono text-xs text-white placeholder-[#526075] focus:outline-none focus:border-[#00D2FF]"
                />
                <div className="flex items-center justify-between gap-3">
                  <div className="text-xs">
                    {importFeedback && (
                      <span
                        className={
                          importFeedback.type === 'ok' ? 'text-[#00E676]' : 'text-[#FF4B4B]'
                        }
                      >
                        {importFeedback.msg}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleRunImport}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#00E676] text-[#0B1117] text-xs font-semibold hover:bg-[#33EB91] transition-colors whitespace-nowrap shrink-0"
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
