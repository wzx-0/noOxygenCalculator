import React, { useState, useRef, useEffect } from 'react';
import {
  ChevronDown,
  Download,
  FileText,
  Layers,
  Menu,
  Check,
  Clock,
  Sun,
  Moon,
  Monitor,
  Cog,
} from 'lucide-react';
import { DLC_LIST } from '../data/dlcs';
import { COLONY_PRESETS } from '../data/presets';
import { ColonyPreset, DlcId, ThemePreference, TimeUnit } from '../types/oni';

interface TopControlBarProps {
  enabledDlcs: DlcId[];
  onToggleDlc: (dlc: DlcId) => void;
  timeUnit: TimeUnit;
  onChangeTimeUnit: (unit: TimeUnit) => void;
  themePref: ThemePreference;
  onChangeThemePref: (pref: ThemePreference) => void;
  onLoadPreset: (preset: ColonyPreset) => void;
  onOpenExportModal: (tab: 'markdown' | 'json') => void;
  onToggleMobileNav: () => void;
  activePresetName: string | null;
}

export const TopControlBar: React.FC<TopControlBarProps> = ({
  enabledDlcs,
  onToggleDlc,
  timeUnit,
  onChangeTimeUnit,
  themePref,
  onChangeThemePref,
  onLoadPreset,
  onOpenExportModal,
  onToggleMobileNav,
  activePresetName,
}) => {
  const [presetOpen, setPresetOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setPresetOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const officialDlcs = DLC_LIST.filter((d) => !d.isMod);
  const modPacks = DLC_LIST.filter((d) => d.isMod);

  return (
    <header className="sticky top-0 z-30 border-b border-oni-border bg-oni-bg/95 backdrop-blur-sm transition-colors duration-150">
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 lg:px-6">
        {/* Left: Mobile Menu + Brand Wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleMobileNav}
            aria-label="切换导航菜单"
            className="inline-flex lg:hidden items-center justify-center w-9 h-9 rounded-md border border-oni-border bg-oni-surface text-oni-text-body hover:border-oni-oxygen hover:text-oni-text-strong transition-colors"
          >
            <Menu className="w-4 h-4" />
          </button>
          <div className="flex items-baseline gap-2.5 whitespace-nowrap shrink-0">
            <span className="text-base font-bold tracking-tight text-oni-text-strong">
              缺氧 ONI U60 规划器
            </span>
            <span className="hidden 2xl:inline text-xs text-oni-text-muted font-mono">
              全 DLC + 模组数值引擎
            </span>
          </div>
        </div>

        {/* Center: Official DLC + Community Mod Switch Group */}
        <div
          role="group"
          aria-label="版本、DLC 与模组过滤器"
          className="flex items-center gap-1.5 overflow-x-auto py-0.5 max-w-full"
        >
          {officialDlcs.map((dlc) => {
            const active = enabledDlcs.includes(dlc.id);
            return (
              <button
                key={dlc.id}
                type="button"
                title={dlc.description}
                onClick={() => !dlc.locked && onToggleDlc(dlc.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                  active
                    ? 'bg-oni-surface text-oni-text-strong border-oni-border-strong'
                    : 'bg-oni-bg text-oni-text-subtle border-oni-border hover:text-oni-text-body hover:border-oni-border-strong'
                } ${dlc.locked ? 'cursor-default' : 'cursor-pointer'}`}
              >
                <span
                  className="inline-block w-1.5 h-1.5 rounded-xs shrink-0"
                  style={{ backgroundColor: active ? dlc.accentColor : 'var(--oni-text-subtle)' }}
                />
                <span>{dlc.shortName}</span>
                {active && !dlc.locked && <Check className="w-3 h-3 text-oni-text-muted" />}
              </button>
            );
          })}

          {modPacks.length > 0 && (
            <span className="h-4 w-px bg-oni-border mx-1 shrink-0" aria-hidden="true" />
          )}

          {modPacks.map((mod) => {
            const active = enabledDlcs.includes(mod.id);
            return (
              <button
                key={mod.id}
                type="button"
                title={mod.description}
                onClick={() => onToggleDlc(mod.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 border cursor-pointer ${
                  active
                    ? 'bg-oni-mod/15 text-oni-mod border-oni-mod/60 font-semibold'
                    : 'bg-oni-bg text-oni-text-subtle border-oni-border hover:text-oni-mod hover:border-oni-mod/45'
                }`}
              >
                <Cog className="w-3.5 h-3.5 shrink-0" />
                <span>{mod.shortName}</span>
                <span className="text-[10px] font-mono opacity-80">MOD</span>
                {active && <Check className="w-3 h-3" />}
              </button>
            );
          })}
        </div>

        {/* Right: Theme Switcher + Global Time Unit + Presets + Export */}
        <div className="flex items-center gap-2 shrink-0">
          {/* 3-State Industrial Theme Switcher (System / Light / Dark) */}
          <div
            role="group"
            aria-label="配色主题方案"
            className="inline-flex items-center rounded border border-oni-border bg-oni-surface p-0.5"
          >
            {(
              [
                { id: 'system' as ThemePreference, label: '系统', title: '跟随系统浅色/深色', icon: Monitor },
                { id: 'light' as ThemePreference, label: '浅色', title: '工业图纸浅色主题', icon: Sun },
                { id: 'dark' as ThemePreference, label: '深色', title: '控制室深色主题', icon: Moon },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = themePref === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.title}
                  aria-label={opt.title}
                  onClick={() => onChangeThemePref(opt.id)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-xs text-xs transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                      : 'text-oni-text-muted hover:text-oni-text-strong'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Global Time Unit Switcher */}
          <div
            role="group"
            aria-label="全局时间单位"
            className="inline-flex items-center rounded border border-oni-border bg-oni-surface p-0.5"
          >
            <button
              type="button"
              onClick={() => onChangeTimeUnit('kg_per_cycle')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xs text-xs font-mono transition-colors whitespace-nowrap shrink-0 ${
                timeUnit === 'kg_per_cycle'
                  ? 'bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                  : 'text-oni-text-muted hover:text-oni-text-strong'
              }`}
            >
              <Clock className="w-3 h-3" />
              kg/周期
            </button>
            <button
              type="button"
              onClick={() => onChangeTimeUnit('g_per_sec')}
              className={`px-2.5 py-1 rounded-xs text-xs font-mono transition-colors whitespace-nowrap shrink-0 ${
                timeUnit === 'g_per_sec'
                  ? 'bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                  : 'text-oni-text-muted hover:text-oni-text-strong'
              }`}
            >
              g/秒
            </button>
          </div>

          {/* Preset Dropdown */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setPresetOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-oni-border bg-oni-surface hover:border-oni-oxygen/70 text-xs font-medium text-oni-text transition-colors whitespace-nowrap shrink-0"
            >
              <Layers className="w-3.5 h-3.5 text-oni-oxygen" />
              <span className="max-w-[110px] truncate">
                {activePresetName ? activePresetName : '预设殖民地'}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-oni-text-muted" />
            </button>

            {presetOpen && (
              <div className="absolute right-0 mt-1.5 w-80 rounded-md border border-oni-border bg-oni-surface shadow-xl z-50 divide-y divide-oni-border">
                <div className="px-3 py-2 text-xs text-oni-text-muted">
                  一键加载殖民地方案（自动同步对应 DLC 与库存）
                </div>
                <div className="py-1">
                  {COLONY_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        onLoadPreset(preset);
                        setPresetOpen(false);
                      }}
                      className="w-full text-left px-3 py-2.5 hover:bg-oni-surface-hover transition-colors"
                    >
                      <div className="text-xs font-semibold text-oni-text-strong">{preset.name}</div>
                      <div className="text-[11px] text-oni-text-muted mt-0.5 leading-snug">
                        {preset.subtitle}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Markdown Report & JSON Export/Import */}
          <button
            type="button"
            onClick={() => onOpenExportModal('markdown')}
            title="复制 Markdown 配比报告"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-oni-border bg-oni-surface hover:border-oni-bio/70 text-xs font-medium text-oni-text transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5 text-oni-bio" />
            报告
          </button>
          <button
            type="button"
            onClick={() => onOpenExportModal('json')}
            title="导出或导入 JSON 配置"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-oni-oxygen hover:bg-oni-oxygen-hover text-xs font-semibold text-oni-on-accent transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            导入/导出
          </button>
        </div>
      </div>
    </header>
  );
};
