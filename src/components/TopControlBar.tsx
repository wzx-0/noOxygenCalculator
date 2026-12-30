import React, { useState, useRef, useEffect } from 'react';
import {
  ChevronDown,
  Download,
  Globe2,
  Menu,
  Check,
  Clock,
  Sun,
  Moon,
  Monitor,
  Cog,
  SlidersHorizontal,
  Package,
  Plus,
  Pencil,
  Trash2,
  Cloud,
  CloudOff,
  CloudUpload,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import { DLC_LIST } from '../data/dlcs';
import { type CloudSyncUiState, formatSyncClockTime } from '../shell/cloudSync';
import { ColonyMapProfile, DlcId, ThemePreference, TimeUnit } from '../types/oni';
import { useDisplayPrefs } from '../utils/uiPrefs';

interface TopControlBarProps {
  enabledDlcs: DlcId[];
  onToggleDlc: (dlc: DlcId) => void;
  timeUnit: TimeUnit;
  onChangeTimeUnit: (unit: TimeUnit) => void;
  themePref: ThemePreference;
  onChangeThemePref: (pref: ThemePreference) => void;
  maps: ColonyMapProfile[];
  activeMapId: string;
  onSwitchMap: (mapId: string) => void;
  onCreateMap: (name: string) => void;
  onRenameMap: (mapId: string, name: string) => void;
  onDeleteMap: (mapId: string) => void;
  onOpenExportModal: (tab: 'markdown' | 'json') => void;
  onToggleMobileNav: () => void;
  cloudSync?: CloudSyncUiState;
  onOpenCloudConflict?: () => void;
}

type OpenMenu = 'dlc' | 'display' | 'map' | null;

const QUICK_ASTEROID_NAMES = ['类地主星', '沼泽副星', '油质星', '寒霜星', '水生星', '辐射星'];

export const TopControlBar: React.FC<TopControlBarProps> = ({
  enabledDlcs,
  onToggleDlc,
  timeUnit,
  onChangeTimeUnit,
  themePref,
  onChangeThemePref,
  maps,
  activeMapId,
  onSwitchMap,
  onCreateMap,
  onRenameMap,
  onDeleteMap,
  onOpenExportModal,
  onToggleMobileNav,
  cloudSync,
  onOpenCloudConflict,
}) => {
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [newMapName, setNewMapName] = useState('');
  const [editingMapId, setEditingMapId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const prefs = useDisplayPrefs();
  const activeMap = maps.find((m) => m.id === activeMapId) || maps[0];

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
        className="flex items-center justify-between gap-3 px-4 py-2 lg:px-5"
      >
        {/* Zone 1: Mobile Nav Trigger + Clean Single-Line Brand Wordmark */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onToggleMobileNav}
            aria-label="切换导航菜单"
            className="inline-flex lg:hidden items-center justify-center w-8 h-8 rounded-md border border-oni-border bg-oni-surface text-oni-text-body hover:border-oni-oxygen hover:text-oni-text-strong transition-colors"
          >
            <Menu className="w-4 h-4" />
          </button>
          <span className="text-sm font-bold tracking-tight text-oni-text-strong whitespace-nowrap shrink-0">
            缺氧 ONI 规划器
          </span>
        </div>

        {/* Zone 2: Essential Workspace Controls (DLC Popover · Display Options · Time Unit) */}
        <div className="flex items-center gap-1.5 min-w-0">
          {/* DLC & Mod Selector Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleMenu('dlc')}
              className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                openMenu === 'dlc'
                  ? 'border-oni-oxygen bg-oni-surface text-oni-text-strong'
                  : irEnabled
                    ? 'border-oni-mod/55 bg-oni-mod/8 text-oni-mod'
                    : 'border-oni-border bg-oni-surface text-oni-text-body hover:border-oni-border-strong hover:text-oni-text-strong'
              }`}
            >
              <Package className="w-3.5 h-3.5 shrink-0" />
              <span className="font-mono tabular-nums">
                {enabledOfficialCount}/{officialDlcs.length} DLC
              </span>
              {irEnabled && <span className="font-semibold">· 工业革命</span>}
              <ChevronDown className="w-3.5 h-3.5 text-oni-text-muted" />
            </button>

            {openMenu === 'dlc' && (
              <div className="absolute left-0 mt-1.5 w-84 max-w-[calc(100vw-1rem)] rounded-xl border border-oni-border bg-oni-surface shadow-xl z-50 divide-y divide-oni-border">
                <div className="px-3.5 py-2.5">
                  <div className="text-ui font-semibold text-oni-text-strong">版本与 DLC 开关</div>
                  <div className="text-xs text-oni-text-muted mt-0.5">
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
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-left transition-colors ${
                          active
                            ? 'bg-oni-bg text-oni-text-strong'
                            : 'text-oni-text-muted hover:bg-oni-surface-hover hover:text-oni-text-strong'
                        } ${dlc.locked ? 'cursor-default opacity-85' : 'cursor-pointer'}`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-ui font-medium">
                            <span
                              className="inline-block w-2 h-2 rounded-xs shrink-0"
                              style={{
                                backgroundColor: active ? dlc.accentColor : 'var(--oni-text-subtle)',
                              }}
                            />
                            <span className="truncate">{dlc.name}</span>
                          </div>
                          <div className="text-xs text-oni-text-subtle truncate pl-4 mt-0.5">
                            {dlc.description}
                          </div>
                        </div>
                        <span className="shrink-0 text-xs font-mono">
                          {dlc.locked ? (
                            <span className="text-oni-text-subtle">必选</span>
                          ) : active ? (
                            <Check className="w-4 h-4 text-oni-bio" />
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
                    <div className="px-2.5 py-1 text-xs font-medium text-oni-text-muted">
                      可选扩展模组 (MOD)
                    </div>
                    {modPacks.map((mod) => {
                      const active = enabledDlcs.includes(mod.id);
                      return (
                        <button
                          key={mod.id}
                          type="button"
                          onClick={() => onToggleDlc(mod.id)}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-left transition-colors ${
                            active
                              ? 'bg-oni-mod/15 text-oni-mod'
                              : 'text-oni-text-body hover:bg-oni-surface-hover'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-ui font-semibold">
                              <Cog className="w-4 h-4 shrink-0" />
                              <span className="truncate">{mod.name}</span>
                            </div>
                            <div className="text-xs text-oni-text-subtle truncate mt-0.5">
                              {mod.description}
                            </div>
                          </div>
                          {active ? (
                            <Check className="w-4 h-4 shrink-0" />
                          ) : (
                            <span className="text-xs text-oni-text-subtle shrink-0">关</span>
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
              className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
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
              <div className="absolute right-0 mt-1.5 w-84 rounded-xl border border-oni-border bg-oni-surface shadow-xl z-50 divide-y divide-oni-border">
                <div className="p-3 space-y-2">
                  <div className="text-ui font-semibold text-oni-text-strong">界面信息密度</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => prefs.applyPreset('focused')}
                      className={`h-8 px-2.5 rounded-md border text-xs font-medium transition-colors ${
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
                      className={`h-8 px-2.5 rounded-md border text-xs font-medium transition-colors ${
                        prefs.enabledExtraCount === prefs.totalExtraCount
                          ? 'border-oni-bio bg-oni-bio/15 text-oni-bio'
                          : 'border-oni-border bg-oni-bg text-oni-text-body hover:text-oni-text-strong'
                      }`}
                    >
                      全量明细
                    </button>
                  </div>
                </div>

                <div className="p-3 space-y-2.5 text-ui">
                  <div className="text-xs font-medium text-oni-text-muted">
                    按需开启次要信息与辅助面板
                  </div>

                  <label className="flex items-start justify-between gap-3 cursor-pointer">
                    <div>
                      <div className="text-oni-text-strong font-medium">环境温压与生态说明</div>
                      <div className="text-xs text-oni-text-subtle">
                        动物/植物卡片中的温度、气压与版本备注
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={prefs.showEnvSpecs}
                      onChange={(e) => prefs.setShowEnvSpecs(e.target.checked)}
                      className="mt-0.5 accent-[#00D2FF] w-4 h-4 shrink-0"
                    />
                  </label>

                  <label className="flex items-start justify-between gap-3 cursor-pointer">
                    <div>
                      <div className="text-oni-text-strong font-medium">功率波动、热量与高级规则</div>
                      <div className="text-xs text-oni-text-subtle">
                        展开设备峰谷功耗、产物温度、动物孵化加速与加工选项
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={prefs.showMachineDetails}
                      onChange={(e) => prefs.setShowMachineDetails(e.target.checked)}
                      className="mt-0.5 accent-[#00D2FF] w-4 h-4 shrink-0"
                    />
                  </label>

                  <label className="flex items-start justify-between gap-3 cursor-pointer">
                    <div>
                      <div className="text-oni-text-strong font-medium">配套传输机器预估</div>
                      <div className="text-xs text-oni-text-subtle">
                        工作台内气泵/水泵/清扫器数量与运行效率估算
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={!prefs.hideTransportEstimator}
                      onChange={(e) => prefs.setHideTransportEstimator(!e.target.checked)}
                      className="mt-0.5 accent-[#00D2FF] w-4 h-4 shrink-0"
                    />
                  </label>

                  <label className="flex items-start justify-between gap-3 cursor-pointer">
                    <div>
                      <div className="text-oni-text-strong font-medium">食物后续加工配方</div>
                      <div className="text-xs text-oni-text-subtle">
                        肉/蛋自动换算烤肉串、煎蛋卷与配料缺口
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={!prefs.hideFoodProcessing}
                      onChange={(e) => prefs.setHideFoodProcessing(!e.target.checked)}
                      className="mt-0.5 accent-[#00D2FF] w-4 h-4 shrink-0"
                    />
                  </label>

                  <label className="flex items-start justify-between gap-3 cursor-pointer">
                    <div>
                      <div className="text-oni-text-strong font-medium">全链路明细表与建造清单 BOM</div>
                      <div className="text-xs text-oni-text-subtle">
                        默认折叠，突出显示核心外部输入与最终净产出
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={prefs.showFullIoAndBom}
                      onChange={(e) => prefs.setShowFullIoAndBom(e.target.checked)}
                      className="mt-0.5 accent-[#00D2FF] w-4 h-4 shrink-0"
                    />
                  </label>

                  <label className="flex items-start justify-between gap-3 cursor-pointer pt-2 border-t border-oni-border">
                    <div>
                      <div className="text-oni-text-strong font-medium">侧边栏实时殖民地总览</div>
                      <div className="text-xs text-oni-text-subtle">
                        在左侧导航底部常驻显示电力、热量与赤字
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={prefs.showSidebarSummary}
                      onChange={(e) => prefs.setShowSidebarSummary(e.target.checked)}
                      className="mt-0.5 accent-[#00D2FF] w-4 h-4 shrink-0"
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
            className="hidden sm:inline-flex items-center h-8 rounded-md border border-oni-border bg-oni-surface p-0.5"
          >
            <button
              type="button"
              onClick={() => onChangeTimeUnit('kg_per_cycle')}
              className={`inline-flex items-center gap-1 h-full px-2 rounded-sm text-xs font-mono transition-colors whitespace-nowrap shrink-0 ${
                timeUnit === 'kg_per_cycle'
                  ? 'bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                  : 'text-oni-text-muted hover:text-oni-text-strong'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              kg/周期
            </button>
            <button
              type="button"
              onClick={() => onChangeTimeUnit('g_per_sec')}
              className={`inline-flex items-center h-full px-2 rounded-sm text-xs font-mono transition-colors whitespace-nowrap shrink-0 ${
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
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onChangeThemePref(nextTheme)}
            title={themeTitle}
            aria-label={themeTitle}
            className="inline-flex items-center justify-center w-8 h-8 rounded-md border border-oni-border bg-oni-surface text-oni-text-muted hover:text-oni-text-strong hover:border-oni-border-strong transition-colors shrink-0"
          >
            <ThemeIcon className="w-3.5 h-3.5" />
          </button>

          {/* Multi-Map / Planetoid Switcher Dropdown */}
          <div className="relative hidden md:block">
            <button
              type="button"
              onClick={() => toggleMenu('map')}
              className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                openMenu === 'map'
                  ? 'border-oni-oxygen bg-oni-surface text-oni-text-strong'
                  : 'border-oni-border bg-oni-surface hover:border-oni-border-strong text-oni-text'
              }`}
              title="切换或管理不同地图/星球（每个地图拥有独立的人口、建筑、种养与间歇泉总账）"
            >
              <Globe2 className="w-3.5 h-3.5 text-oni-oxygen" />
              <span className="max-w-[120px] truncate">
                地图: {activeMap ? activeMap.name : '主星'}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-oni-text-muted" />
            </button>

            {openMenu === 'map' && (
              <div className="absolute right-0 mt-1.5 w-88 rounded-xl border border-oni-border bg-oni-surface shadow-xl z-50 divide-y divide-oni-border">
                <div className="px-3.5 py-2.5 text-xs text-oni-text-muted">
                  多地图 / 星球切换（每张地图独立统计人口、建筑、种养与间歇泉）
                </div>
                <div className="py-1 max-h-64 overflow-y-auto divide-y divide-oni-border/50">
                  {maps.map((m) => {
                    const isCurrent = m.id === activeMapId;
                    const pop = (m.duplicants?.normalCount || 0) + (m.duplicants?.bionicCount || 0);
                    return (
                      <div
                        key={m.id}
                        className={`px-3.5 py-2 flex items-center justify-between gap-2 transition-colors ${
                          isCurrent ? 'bg-oni-oxygen/10' : 'hover:bg-oni-surface-hover'
                        }`}
                      >
                        {editingMapId === m.id ? (
                          <div className="flex items-center gap-1.5 flex-1">
                            <input
                              type="text"
                              value={editingName}
                              onChange={(e) => setEditingName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && editingName.trim()) {
                                  onRenameMap(m.id, editingName.trim());
                                  setEditingMapId(null);
                                }
                              }}
                              className="flex-1 min-w-0 h-8 rounded-md border border-oni-oxygen bg-oni-bg px-2.5 text-ui text-oni-text-strong focus:outline-none"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (editingName.trim()) onRenameMap(m.id, editingName.trim());
                                setEditingMapId(null);
                              }}
                              className="h-8 px-2.5 rounded-md bg-oni-oxygen text-xs font-semibold text-oni-on-accent"
                            >
                              保存
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onSwitchMap(m.id);
                                setOpenMenu(null);
                              }}
                              className="flex-1 min-w-0 text-left"
                            >
                              <div className="flex items-center gap-1.5">
                                {isCurrent && <Check className="w-4 h-4 text-oni-oxygen shrink-0" />}
                                <span
                                  className={`text-ui font-semibold truncate ${
                                    isCurrent ? 'text-oni-oxygen' : 'text-oni-text-strong'
                                  }`}
                                >
                                  {m.name}
                                </span>
                              </div>
                              <div className="text-xs font-mono text-oni-text-subtle mt-0.5 tabular-nums">
                                人口 {pop} · 建筑 {m.buildings?.length || 0} · 动植物{' '}
                                {(m.ranches?.length || 0) + (m.plants?.length || 0)} · 泉{' '}
                                {m.geysers?.length || 0}
                              </div>
                            </button>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMapId(m.id);
                                  setEditingName(m.name);
                                }}
                                title="重命名此地图"
                                className="inline-flex items-center justify-center w-8 h-8 rounded-md text-oni-text-subtle hover:text-oni-text-strong hover:bg-oni-bg"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              {maps.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteMap(m.id)}
                                  title="删除此地图"
                                  className="inline-flex items-center justify-center w-8 h-8 rounded-md text-oni-text-subtle hover:text-oni-heat hover:bg-oni-bg"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="p-3 space-y-2 bg-oni-bg/40">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={newMapName}
                      onChange={(e) => setNewMapName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && newMapName.trim()) {
                          onCreateMap(newMapName.trim());
                          setNewMapName('');
                          setOpenMenu(null);
                        }
                      }}
                      placeholder="输入新地图/星球名..."
                      className="flex-1 min-w-0 h-8 rounded-md border border-oni-border bg-oni-bg px-2.5 text-ui text-oni-text-strong placeholder:text-oni-text-subtle focus:outline-none focus:border-oni-oxygen"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onCreateMap(newMapName.trim() || `星球 #${maps.length + 1}`);
                        setNewMapName('');
                        setOpenMenu(null);
                      }}
                      className="inline-flex items-center gap-1 h-8 px-3 rounded-md bg-oni-oxygen hover:bg-oni-oxygen-hover text-xs font-semibold text-oni-on-accent shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      新建
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_ASTEROID_NAMES.map((presetName) => (
                      <button
                        key={presetName}
                        type="button"
                        onClick={() => {
                          onCreateMap(presetName);
                          setOpenMenu(null);
                        }}
                        className="px-2 py-1 rounded-md border border-oni-border bg-oni-surface hover:border-oni-oxygen text-xs text-oni-text-muted hover:text-oni-text-strong"
                      >
                        + {presetName}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {cloudSync && cloudSync.status !== 'disabled' && (() => {
            const timeTag = formatSyncClockTime(cloudSync.lastSyncedAt);
            const isSyncing = cloudSync.status === 'syncing';
            const isConflict = cloudSync.status === 'conflict';
            const isSynced = cloudSync.status === 'synced';
            const isPending = cloudSync.status === 'pending' || cloudSync.status === 'error';
            const isOffline =
              cloudSync.status === 'unauthenticated' || cloudSync.status === 'unsupported';
            const label = isSyncing
              ? '同步中'
              : isConflict
                ? '同步冲突'
                : isSynced
                  ? '已云同步'
                  : isPending
                    ? '待同步'
                    : cloudSync.status === 'unauthenticated'
                      ? '未登录'
                      : '仅本地';
            const title = isConflict
              ? '检测到手机端与 PC 端存在不同存档，点击选择保留版本'
              : cloudSync.errorMessage
                ? `${cloudSync.errorMessage}（点击重试）`
                : isSynced
                  ? `黑盒账号云存档已同步${timeTag ? `（${timeTag}）` : ''}，点击立即检查更新`
                  : isOffline
                    ? '当前仅保存在本机；登录小黑盒客户端后自动跨端同步'
                    : '点击立即与小黑盒云端同步';
            return (
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => {
                  if (isConflict && onOpenCloudConflict) {
                    onOpenCloudConflict();
                  } else {
                    cloudSync.onSyncNow();
                  }
                }}
                title={title}
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-75 ${
                  isConflict
                    ? 'border-amber-400/70 bg-amber-500/15 text-amber-400 hover:bg-amber-500/20'
                    : isSynced
                      ? 'border-oni-bio/45 bg-oni-bio/10 text-oni-bio hover:border-oni-bio'
                      : isPending
                        ? 'border-oni-oxygen/50 bg-oni-oxygen/10 text-oni-oxygen hover:border-oni-oxygen'
                        : 'border-oni-border bg-oni-surface text-oni-text-muted hover:border-oni-border-strong hover:text-oni-text-strong'
                }`}
              >
                {isSyncing ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : isConflict ? (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                ) : isSynced ? (
                  <Cloud className="w-3.5 h-3.5 shrink-0" />
                ) : isPending ? (
                  <CloudUpload className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <CloudOff className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{label}</span>
              </button>
            );
          })()}

          <button
            type="button"
            onClick={() => onOpenExportModal('markdown')}
            title="导出 Markdown 配比报告或导入/导出 JSON"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-oni-oxygen hover:bg-oni-oxygen-hover text-xs font-semibold text-oni-on-accent transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>导出 / 配置</span>
          </button>
        </div>
      </div>
    </header>
  );
};
