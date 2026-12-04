import React, { useState, useRef, useEffect } from 'react';
import {
  ChevronDown,
  Download,
  Layers,
  Menu,
  Check,
  Clock,
  Sun,
  Moon,
  Monitor,
  Cog,
  SlidersHorizontal,
  Package,
} from 'lucide-react';
import { DLC_LIST } from '../data/dlcs';
import { COLONY_PRESETS } from '../data/presets';
import { ColonyPreset, DlcId, ThemePreference, TimeUnit } from '../types/oni';
import { useDisplayPrefs } from '../utils/uiPrefs';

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

type OpenMenu = 'dlc' | 'display' | 'preset' | null;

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
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const prefs = useDisplayPrefs();

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const officialDlcs = DLC_LIST.filter((d) => !d.isMod);
  const modPacks = DLC_LIST.filter((d) => d.isMod);
  const enabledOfficialCount = officialDlcs.filter((d) => enabledDlcs.includes(d.id)).length;
  const irEnabled = enabledDlcs.includes('industrial_rev');

  const toggleMenu = (target: Exclude<OpenMenu, null>) => {
    setOpenMenu((prev) => (prev === target ? null : target));
  };

  const displaySummaryLabel =
    prefs.enabledExtraCount === 0
      ? '精简视图'
      : prefs.enabledExtraCount === prefs.totalExtraCount
        ? '全量明细'
        : `显示 (${prefs.enabledExtraCount}/${prefs.totalExtraCount})`;

  const nextTheme: ThemePreference =
    themePref === 'system' ? 'light' : themePref === 'light' ? 'dark' : 'system';
  const ThemeIcon = themePref === 'light' ? Sun : themePref === 'dark' ? Moon : Monitor;
  const themeTitle =
    themePref === 'system'
      ? '主题：跟随系统（点击切换浅色）'
      : themePref === 'light'
        ? '主题：浅色图纸（点击切换深色）'
        : '主题：深色控制室（点击跟随系统）';

  return (
    <header className="shrink-0 z-30 border-b border-oni-border bg-oni-bg/95 backdrop-blur-sm transition-colors duration-150">
      <div
        ref={menuContainerRef}
        className="flex items-center justify-between gap-4 px-4 py-2.5 lg:px-6"
      >
        {/* Zone 1: Mobile Nav Trigger + Clean Single-Line Brand Wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleMobileNav}
            aria-label="切换导航菜单"
            className="inline-flex lg:hidden items-center justify-center w-9 h-9 rounded-md border border-oni-border bg-oni-surface text-oni-text-body hover:border-oni-oxygen hover:text-oni-text-strong transition-colors"
          >
            <Menu className="w-4 h-4" />
          </button>
          <span className="text-base font-bold tracking-tight text-oni-text-strong whitespace-nowrap shrink-0">
            缺氧 ONI 规划器
          </span>
        </div>

        {/* Zone 2: Essential Workspace Controls (DLC Popover · Display Options · Time Unit) */}
        <div className="flex items-center gap-2 min-w-0">
          {/* DLC & Mod Selector Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleMenu('dlc')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                openMenu === 'dlc'
                  ? 'border-oni-oxygen bg-oni-surface text-oni-text-strong'
                  : irEnabled
                    ? 'border-oni-mod/60 bg-oni-mod/10 text-oni-mod'
                    : 'border-oni-border bg-oni-surface text-oni-text-body hover:border-oni-border-strong hover:text-oni-text-strong'
              }`}
            >
              <Package className="w-3.5 h-3.5 shrink-0" />
              <span className="font-mono tabular-nums">
                {enabledOfficialCount}/{officialDlcs.length} DLC
              </span>
              {irEnabled && <span className="text-[11px] font-semibold">· 工业革命</span>}
              <ChevronDown className="w-3.5 h-3.5 text-oni-text-muted" />
            </button>

            {openMenu === 'dlc' && (
              <div className="absolute left-0 sm:right-0 sm:left-auto mt-1.5 w-80 rounded-md border border-oni-border bg-oni-surface shadow-xl z-50 divide-y divide-oni-border">
                <div className="px-3.5 py-2.5">
                  <div className="text-xs font-semibold text-oni-text-strong">版本与 DLC 开关</div>
                  <div className="text-[11px] text-oni-text-muted mt-0.5">
                    仅加载已勾选版本的建筑、动物、植物与间歇泉
                  </div>
                </div>
                <div className="p-2 space-y-1">
                  {officialDlcs.map((dlc) => {
                    const active = enabledDlcs.includes(dlc.id);
                    return (
                      <button
                        key={dlc.id}
                        type="button"
                        disabled={dlc.locked}
                        onClick={() => !dlc.locked && onToggleDlc(dlc.id)}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded text-left transition-colors ${
                          active
                            ? 'bg-oni-bg text-oni-text-strong'
                            : 'text-oni-text-muted hover:bg-oni-surface-hover hover:text-oni-text-strong'
                        } ${dlc.locked ? 'cursor-default opacity-85' : 'cursor-pointer'}`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs font-medium">
                            <span
                              className="inline-block w-2 h-2 rounded-xs shrink-0"
                              style={{
                                backgroundColor: active ? dlc.accentColor : 'var(--oni-text-subtle)',
                              }}
                            />
                            <span className="truncate">{dlc.name}</span>
                          </div>
                          <div className="text-[11px] text-oni-text-subtle truncate pl-4 mt-0.5">
                            {dlc.description}
                          </div>
                        </div>
                        <span className="shrink-0 text-[11px] font-mono">
                          {dlc.locked ? (
                            <span className="text-oni-text-subtle">必选</span>
                          ) : active ? (
                            <Check className="w-3.5 h-3.5 text-oni-bio" />
                          ) : (
                            <span className="text-oni-text-subtle">关</span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {modPacks.length > 0 && (
                  <div className="p-2 space-y-1">
                    <div className="px-2.5 py-1 text-[11px] font-medium text-oni-text-muted">
                      可选扩展模组 (MOD)
                    </div>
                    {modPacks.map((mod) => {
                      const active = enabledDlcs.includes(mod.id);
                      return (
                        <button
                          key={mod.id}
                          type="button"
                          onClick={() => onToggleDlc(mod.id)}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded text-left transition-colors ${
                            active
                              ? 'bg-oni-mod/15 text-oni-mod'
                              : 'text-oni-text-body hover:bg-oni-surface-hover'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-semibold">
                              <Cog className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{mod.name}</span>
                            </div>
                            <div className="text-[11px] text-oni-text-subtle truncate mt-0.5">
                              {mod.description}
                            </div>
                          </div>
                          {active ? (
                            <Check className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <span className="text-[11px] text-oni-text-subtle shrink-0">关</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Display Density & Optional Panels Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleMenu('display')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                openMenu === 'display'
                  ? 'border-oni-oxygen bg-oni-surface text-oni-text-strong'
                  : 'border-oni-border bg-oni-surface text-oni-text-body hover:border-oni-border-strong hover:text-oni-text-strong'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-oni-oxygen shrink-0" />
              <span>{displaySummaryLabel}</span>
              <ChevronDown className="w-3.5 h-3.5 text-oni-text-muted" />
            </button>

            {openMenu === 'display' && (
              <div className="absolute right-0 mt-1.5 w-80 rounded-md border border-oni-border bg-oni-surface shadow-xl z-50 divide-y divide-oni-border">
                <div className="p-3 space-y-2">
                  <div className="text-xs font-semibold text-oni-text-strong">界面信息密度</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => prefs.applyPreset('focused')}
                      className={`px-2.5 py-1.5 rounded border text-xs font-medium transition-colors ${
                        prefs.enabledExtraCount === 0
                          ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen'
                          : 'border-oni-border bg-oni-bg text-oni-text-body hover:text-oni-text-strong'
                      }`}
                    >
                      精简聚焦（推荐）
                    </button>
                    <button
                      type="button"
                      onClick={() => prefs.applyPreset('detailed')}
                      className={`px-2.5 py-1.5 rounded border text-xs font-medium transition-colors ${
                        prefs.enabledExtraCount === prefs.totalExtraCount
                          ? 'border-oni-bio bg-oni-bio/15 text-oni-bio'
                          : 'border-oni-border bg-oni-bg text-oni-text-body hover:text-oni-text-strong'
                      }`}
                    >
                      全量明细
                    </button>
                  </div>
                </div>

                <div className="p-3 space-y-2.5 text-xs">
                  <div className="text-[11px] font-medium text-oni-text-muted">
                    按需开启次要信息与辅助面板
                  </div>

                  <label className="flex items-start justify-between gap-3 cursor-pointer">
                    <div>
                      <div className="text-oni-text-strong font-medium">环境温压与生态说明</div>
                      <div className="text-[11px] text-oni-text-subtle">
                        动物/植物卡片中的温度、气压与版本备注
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={prefs.showEnvSpecs}
                      onChange={(e) => prefs.setShowEnvSpecs(e.target.checked)}
                      className="mt-0.5 accent-[#00D2FF] w-3.5 h-3.5 shrink-0"
                    />
                  </label>

                  <label className="flex items-start justify-between gap-3 cursor-pointer">
                    <div>
                      <div className="text-oni-text-strong font-medium">功率波动、热量与高级规则</div>
                      <div className="text-[11px] text-oni-text-subtle">
                        展开设备峰谷功耗、动物孵化加速与加工选项
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={prefs.showMachineDetails}
                      onChange={(e) => prefs.setShowMachineDetails(e.target.checked)}
                      className="mt-0.5 accent-[#00D2FF] w-3.5 h-3.5 shrink-0"
                    />
                  </label>

                  <label className="flex items-start justify-between gap-3 cursor-pointer">
                    <div>
                      <div className="text-oni-text-strong font-medium">配套传输机器预估</div>
                      <div className="text-[11px] text-oni-text-subtle">
                        工作台内气泵/水泵/清扫器数量与使用率估算
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={!prefs.hideTransportEstimator}
                      onChange={(e) => prefs.setHideTransportEstimator(!e.target.checked)}
                      className="mt-0.5 accent-[#00D2FF] w-3.5 h-3.5 shrink-0"
                    />
                  </label>

                  <label className="flex items-start justify-between gap-3 cursor-pointer">
                    <div>
                      <div className="text-oni-text-strong font-medium">食物后续加工配方</div>
                      <div className="text-[11px] text-oni-text-subtle">
                        生肉/蛋自动换算烤肉串、煎蛋卷与配料缺口
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={!prefs.hideFoodProcessing}
                      onChange={(e) => prefs.setHideFoodProcessing(!e.target.checked)}
                      className="mt-0.5 accent-[#00D2FF] w-3.5 h-3.5 shrink-0"
                    />
                  </label>

                  <label className="flex items-start justify-between gap-3 cursor-pointer">
                    <div>
                      <div className="text-oni-text-strong font-medium">全链路明细表与建造清单 BOM</div>
                      <div className="text-[11px] text-oni-text-subtle">
                        默认折叠，突出显示核心外部输入与最终净产出
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={prefs.showFullIoAndBom}
                      onChange={(e) => prefs.setShowFullIoAndBom(e.target.checked)}
                      className="mt-0.5 accent-[#00D2FF] w-3.5 h-3.5 shrink-0"
                    />
                  </label>

                  <label className="flex items-start justify-between gap-3 cursor-pointer pt-2 border-t border-oni-border">
                    <div>
                      <div className="text-oni-text-strong font-medium">侧边栏实时殖民地总览</div>
                      <div className="text-[11px] text-oni-text-subtle">
                        在左侧导航底部常驻显示电力、热量与赤字
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={prefs.showSidebarSummary}
                      onChange={(e) => prefs.setShowSidebarSummary(e.target.checked)}
                      className="mt-0.5 accent-[#00D2FF] w-3.5 h-3.5 shrink-0"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Global Time Unit Switcher */}
          <div
            role="group"
            aria-label="全局时间单位"
            className="hidden sm:inline-flex items-center rounded border border-oni-border bg-oni-surface p-0.5"
          >
            <button
              type="button"
              onClick={() => onChangeTimeUnit('kg_per_cycle')}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-xs text-xs font-mono transition-colors whitespace-nowrap shrink-0 ${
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
              className={`px-2 py-1 rounded-xs text-xs font-mono transition-colors whitespace-nowrap shrink-0 ${
                timeUnit === 'g_per_sec'
                  ? 'bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                  : 'text-oni-text-muted hover:text-oni-text-strong'
              }`}
            >
              g/秒
            </button>
          </div>
        </div>

        {/* Zone 3: Theme + Presets + Primary Action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onChangeThemePref(nextTheme)}
            title={themeTitle}
            aria-label={themeTitle}
            className="inline-flex items-center justify-center w-8 h-8 rounded border border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-text-strong hover:border-oni-border-strong transition-colors shrink-0"
          >
            <ThemeIcon className="w-4 h-4" />
          </button>

          {/* Preset Dropdown */}
          <div className="relative hidden md:block">
            <button
              type="button"
              onClick={() => toggleMenu('preset')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                openMenu === 'preset'
                  ? 'border-oni-oxygen bg-oni-surface text-oni-text-strong'
                  : 'border-oni-border bg-oni-surface hover:border-oni-border-strong text-oni-text'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-oni-oxygen" />
              <span className="max-w-[100px] truncate">
                {activePresetName ? activePresetName : '殖民地预设'}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-oni-text-muted" />
            </button>

            {openMenu === 'preset' && (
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
                        setOpenMenu(null);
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

          <button
            type="button"
            onClick={() => onOpenExportModal('markdown')}
            title="导出 Markdown 配比报告或导入/导出 JSON"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-oni-oxygen hover:bg-oni-oxygen-hover text-xs font-semibold text-oni-on-accent transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>导出 / 配置</span>
          </button>
        </div>
      </div>
    </header>
  );
};
