import React from 'react';
import { Check, Copy } from 'lucide-react';

export interface WikiCodeExportDrawerProps {
  exportFormat: 'none' | 'mermaid' | 'dot';
  exportText: string;
  copiedFlag: boolean;
  onCopy: () => void;
}

export const WikiCodeExportDrawer: React.FC<WikiCodeExportDrawerProps> = React.memo(
  ({ exportFormat, exportText, copiedFlag, onCopy }) => {
    if (exportFormat === 'none') return null;
    return (
      <div className="rounded-lg border border-oni-border bg-oni-surface p-3.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-ui font-semibold text-oni-text-strong">
            {exportFormat === 'mermaid'
              ? 'Mermaid 关系导图源码（可直接粘贴至 Obsidian / Notion / GitHub）'
              : 'Graphviz DOT 外置导图源码'}
          </span>
          <button
            type="button"
            onClick={onCopy}
            className="inline-flex items-center gap-1 h-8 px-3 rounded-md bg-oni-oxygen text-oni-on-accent text-xs font-semibold"
          >
            {copiedFlag ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedFlag ? '已复制' : '复制代码'}</span>
          </button>
        </div>
        <textarea
          readOnly
          value={exportText}
          rows={7}
          className="w-full rounded-md border border-oni-border bg-oni-bg p-2.5 font-mono text-xs text-oni-text-body focus:outline-none"
        />
      </div>
    );
  },
);

WikiCodeExportDrawer.displayName = 'WikiCodeExportDrawer';
