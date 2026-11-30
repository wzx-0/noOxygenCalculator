import React, { useState, useRef, useEffect } from 'react';
import {
  ChevronDown,
  Download,
  FileText,
  Layers,
  Menu,
  Check,
  Clock,
} from 'lucide-react';
import { DLC_LIST } from '../data/dlcs';
import { COLONY_PRESETS } from '../data/presets';
import { ColonyPreset, DlcId, TimeUnit } from '../types/oni';

interface TopControlBarProps {
  enabledDlcs: DlcId[];
  onToggleDlc: (dlc: DlcId) => void;
  timeUnit: TimeUnit;
  onChangeTimeUnit: (unit: TimeUnit) => void;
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

  return (
    <header className="sticky top-0 z-30 border-b border-[#2C3545] bg-[#14181F]/95 backdrop-blur-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 lg:px-6">
        {/* Left: Mobile Menu + Brand Wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleMobileNav}
            aria-label="切换导航菜单"
            className="inline-flex lg:hidden items-center justify-center w-9 h-9 rounded-md border border-[#2C3545] bg-[#1E242E] text-[#CBD5E1] hover:border-[#00D2FF] hover:text-white transition-colors"
          >
            <Menu className="w-4 h-4" />
          </button>
          <div className="flex items-baseline gap-2.5 whitespace-nowrap shrink-0">
            <span className="text-base font-bold tracking-tight text-white">
              缺氧 ONI U60 规划器
            </span>
            <span className="hidden xl:inline text-xs text-[#8A99B2] font-mono">
              全 DLC 数值引擎
            </span>
          </div>
        </div>

        {/* Center: DLC Filter Switch Group */}
        <div
          role="group"
          aria-label="版本与 DLC 过滤器"
          className="flex items-center gap-1.5 overflow-x-auto py-0.5 max-w-full"
        >
          {DLC_LIST.map((dlc) => {
            const active = enabledDlcs.includes(dlc.id);
            return (
              <button
                key={dlc.id}
                type="button"
                title={dlc.description}
                onClick={() => !dlc.locked && onToggleDlc(dlc.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                  active
                    ? 'bg-[#1E242E] text-white border-[#3B475C]'
                    : 'bg-[#14181F] text-[#64748B] border-[#232B38] hover:text-[#CBD5E1] hover:border-[#334155]'
                } ${dlc.locked ? 'cursor-default' : 'cursor-pointer'}`}
              >
                <span
                  className="inline-block w-1.5 h-1.5 rounded-xs shrink-0"
                  style={{ backgroundColor: active ? dlc.accentColor : '#475569' }}
                />
                <span>{dlc.shortName}</span>
                {active && !dlc.locked && <Check className="w-3 h-3 text-[#94A3B8]" />}
              </button>
            );
          })}
        </div>

        {/* Right: Global Time Unit + Presets + Export */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Global Time Unit Switcher */}
          <div
            role="group"
            aria-label="全局时间单位"
            className="inline-flex items-center rounded border border-[#2C3545] bg-[#1E242E] p-0.5"
          >
            <button
              type="button"
              onClick={() => onChangeTimeUnit('kg_per_cycle')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xs text-xs font-mono transition-colors whitespace-nowrap shrink-0 ${
                timeUnit === 'kg_per_cycle'
                  ? 'bg-[#00D2FF]/15 text-[#00D2FF] font-semibold'
                  : 'text-[#8A99B2] hover:text-white'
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
                  ? 'bg-[#00D2FF]/15 text-[#00D2FF] font-semibold'
                  : 'text-[#8A99B2] hover:text-white'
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#2C3545] bg-[#1E242E] hover:border-[#00D2FF]/70 text-xs font-medium text-[#E6EDF5] transition-colors whitespace-nowrap shrink-0"
            >
              <Layers className="w-3.5 h-3.5 text-[#00D2FF]" />
              <span className="max-w-[120px] truncate">
                {activePresetName ? activePresetName : '预设殖民地'}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[#8A99B2]" />
            </button>

            {presetOpen && (
              <div className="absolute right-0 mt-1.5 w-80 rounded-md border border-[#2C3545] bg-[#1E242E] shadow-xl z-50 divide-y divide-[#2C3545]">
                <div className="px-3 py-2 text-xs text-[#8A99B2]">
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
                      className="w-full text-left px-3 py-2.5 hover:bg-[#252C38] transition-colors"
                    >
                      <div className="text-xs font-semibold text-white">{preset.name}</div>
                      <div className="text-[11px] text-[#8A99B2] mt-0.5 leading-snug">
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
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-[#2C3545] bg-[#1E242E] hover:border-[#00E676]/70 text-xs font-medium text-[#E6EDF5] transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5 text-[#00E676]" />
            报告
          </button>
          <button
            type="button"
            onClick={() => onOpenExportModal('json')}
            title="导出或导入 JSON 配置"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#00D2FF] hover:bg-[#33DBFF] text-xs font-semibold text-[#0B1117] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            导入/导出
          </button>
        </div>
      </div>
    </header>
  );
};
