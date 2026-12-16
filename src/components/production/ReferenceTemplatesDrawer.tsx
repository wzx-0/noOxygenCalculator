import React from 'react';
import { MODULE_DOMAIN_META } from '../../data/modules';
import type { DlcId, ModuleDomain, ProductionModuleTemplate } from '../../types/oni';

const DOMAIN_META_MAP = Object.fromEntries(
  MODULE_DOMAIN_META.map((d) => [d.id, d]),
) as Record<ModuleDomain, (typeof MODULE_DOMAIN_META)[number]>;

export interface ReferenceTemplatesDrawerProps {
  open: boolean;
  enabledDlcs: DlcId[];
  dlcNameMap: Record<string, string>;
  activeTemplatesCount: number;
  filteredTemplates: ProductionModuleTemplate[];
  templateDomainFilter: ModuleDomain | 'all';
  onChangeTemplateDomainFilter: (domain: ModuleDomain | 'all') => void;
  onCloneTemplate: (tpl: ProductionModuleTemplate) => void;
}

export const ReferenceTemplatesDrawer: React.FC<ReferenceTemplatesDrawerProps> = React.memo(
  ({
    open,
    enabledDlcs,
    dlcNameMap,
    activeTemplatesCount,
    filteredTemplates,
    templateDomainFilter,
    onChangeTemplateDomainFilter,
    onCloneTemplate,
  }) => {
    if (!open) return null;
    return (
      <section className="rounded-lg border border-oni-power/40 bg-oni-surface-alt p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-oni-power">
              参考蓝图模板（可选：点击任意模板将复制为你的独立自定义模块进行魔改）
            </h2>
            <p className="text-xs text-oni-text-muted mt-0.5">
              不会覆盖你已设计的模块，仅作为起步灵感参考。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 text-xs">
            <button
              type="button"
              onClick={() => onChangeTemplateDomainFilter('all')}
              className={`h-7 px-2.5 rounded-md border ${
                templateDomainFilter === 'all'
                  ? 'border-oni-power bg-oni-power/15 text-oni-power font-medium'
                  : 'border-oni-border text-oni-text-muted hover:text-oni-text-strong'
              }`}
            >
              全部 ({activeTemplatesCount})
            </button>
            {MODULE_DOMAIN_META.map((dom) => (
              <button
                key={dom.id}
                type="button"
                onClick={() => onChangeTemplateDomainFilter(dom.id)}
                className={`h-7 px-2.5 rounded-md border ${
                  templateDomainFilter === dom.id
                    ? 'border-oni-power bg-oni-power/15 text-oni-power font-medium'
                    : 'border-oni-border text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                {dom.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
          {filteredTemplates.map((tpl) => {
            const domMeta = DOMAIN_META_MAP[tpl.domain];
            const missingDlc = tpl.dlcRequired.some((d) => !enabledDlcs.includes(d));
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onCloneTemplate(tpl)}
                className="text-left rounded-md border border-oni-border bg-oni-bg hover:border-oni-power p-3 transition-colors"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span style={{ color: domMeta.accent }} className="font-medium">
                    {domMeta.label}
                  </span>
                  <span className="text-oni-text-subtle">
                    {tpl.dlcRequired.map((d) => dlcNameMap[d]).join(' + ')}
                    {missingDlc && <span className="text-oni-power ml-1">(预览)</span>}
                  </span>
                </div>
                <div className="mt-1 text-ui font-semibold text-oni-text-strong truncate">
                  {tpl.name}
                </div>
                <div className="mt-0.5 text-xs text-oni-text-muted truncate">{tpl.subtitle}</div>
                <div className="mt-1.5 text-xs text-oni-power font-medium">
                  + 复制为我的自定义模块
                </div>
              </button>
            );
          })}
        </div>
      </section>
    );
  },
);

ReferenceTemplatesDrawer.displayName = 'ReferenceTemplatesDrawer';
