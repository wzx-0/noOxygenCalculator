import React, { useState } from 'react';
import {
  BookOpen,
  Check,
  Clock,
  Cog,
  Download,
  Flame,
  Globe2,
  Monitor,
  Moon,
  Pencil,
  Plus,
  SlidersHorizontal,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { DLC_LIST } from '@oni-src/data/dlcs';
import type {
  ColonyMapProfile,
  DlcId,
  NavTab,
  ThemePreference,
  TimeUnit,
} from '@oni-src/types/oni';
import { useDisplayPrefs } from '@oni-src/utils/uiPrefs';
import type { HeyboxSessionState } from '../sdk/heyboxBridge';

interface MobileConfigSheetProps {
  open: boolean;
  onClose: () => void;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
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
  onRenameMap: (mapId: string, newName: string) => void;
  onDeleteMap: (mapId: string) => void;
  onOpenExportModal: (tab: 'markdown' | 'json') => void;
  session: HeyboxSessionState;
}

const QUICK_ASTEROID_NAMES = ['类地主星', '沼泽副星', '油质星', '寒霜星', '水生星'];

export const MobileConfigSheet: React.FC<MobileConfigSheetProps> = ({
  open,
  onClose,
  activeTab,
  onSelectTab,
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
  session,
}) => {
  const [newMapName, setNewMapName] = useState('');
  const [editingMapId, setEditingMapId] = useState<string | null>(null);
  const [editingMapName, setEditingMapName] = useState('');
  const prefs = useDisplayPrefs();

  if (!open) return null;

  const officialDlcs = DLC_LIST.filter((d) => !d.isMod);
  const modPacks = DLC_LIST.filter((d) => d.isMod);

  const handleJumpSecondary = (tab: NavTab) => {
    onSelectTab(tab);
    onClose();
  };

  return (
    <div
      className="lg:hidden fixed inset-0 z-50 flex items-end bg-black/60 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-h-[86vh] rounded-t-2xl border-t border-oni-border bg-oni-surface shadow-2xl flex flex-col overflow-hidden pb-safe-hb"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag Handle & Header */}
        <div className="shrink-0 pt-2 pb-2.5 px-4 border-b border-oni-border">
          <div className="w-10 h-1 rounded-full bg-oni-border-strong mx-auto mb-2.5" />
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-oni-text-strong">更多模块与全局配置</h2>
              <p className="text-[11px] text-oni-text-subtle mt-0.5">
                {session.isHeyboxHost ? '小黑盒工坊宿主' : '本地预览模式'} ·{' '}
                {session.isLoggedIn ? '黑盒账号独立存档' : '游客本地存档'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭配置面板"
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-oni-text-muted active:bg-oni-surface-hover"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Sheet Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
          {/* 1. Secondary Functional Modules */}
          <section className="space-y-2">
            <div className="text-xs font-semibold text-oni-text-muted">扩展工具模块</div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleJumpSecondary('geyser_calc')}
                className={`flex items-center gap-2.5 px-3 py-3 rounded-lg border text-left min-h-[52px] transition-colors ${
                  activeTab === 'geyser_calc'
                    ? 'border-oni-oxygen bg-oni-oxygen/10 text-oni-oxygen'
                    : 'border-oni-border bg-oni-bg text-oni-text-strong'
                }`}
              >
                <Flame className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">间歇泉计算</div>
                  <div className="text-[10px] text-oni-text-subtle truncate">火山均产与配比</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleJumpSecondary('reference')}
                className={`flex items-center gap-2.5 px-3 py-3 rounded-lg border text-left min-h-[52px] transition-colors ${
                  activeTab === 'reference'
                    ? 'border-oni-oxygen bg-oni-oxygen/10 text-oni-oxygen'
                    : 'border-oni-border bg-oni-bg text-oni-text-strong'
                }`}
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">参数速查库</div>
                  <div className="text-[10px] text-oni-text-subtle truncate">相变热容与导热</div>
                </div>
              </button>
            </div>
          </section>

          {/* 2. Export / Import Actions */}
          <section className="space-y-2">
            <div className="text-xs font-semibold text-oni-text-muted">报告与配置迁移</div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenExportModal('markdown');
                }}
                className="flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] rounded-lg bg-oni-oxygen text-xs font-semibold text-oni-on-accent"
              >
                <Download className="w-4 h-4" />
                <span>导出配比报告</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenExportModal('json');
                }}
                className="flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] rounded-lg border border-oni-border bg-oni-bg text-xs font-semibold text-oni-text-strong"
              >
                <span>导入 / 导出 JSON</span>
              </button>
            </div>
          </section>

          {/* 3. Unit, Theme, Density */}
          <section className="space-y-3">
            <div className="text-xs font-semibold text-oni-text-muted">显示与计量单位</div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onChangeTimeUnit('kg_per_cycle')}
                className={`flex items-center justify-center gap-1.5 min-h-[44px] rounded-lg border text-xs font-mono ${
                  timeUnit === 'kg_per_cycle'
                    ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                    : 'border-oni-border bg-oni-bg text-oni-text-body'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                kg / 周期
              </button>
              <button
                type="button"
                onClick={() => onChangeTimeUnit('g_per_sec')}
                className={`flex items-center justify-center gap-1.5 min-h-[44px] rounded-lg border text-xs font-mono ${
                  timeUnit === 'g_per_sec'
                    ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                    : 'border-oni-border bg-oni-bg text-oni-text-body'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                g / 秒
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'system', label: '跟随系统', icon: Monitor },
                  { id: 'light', label: '浅色图纸', icon: Sun },
                  { id: 'dark', label: '深色控制', icon: Moon },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = themePref === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeThemePref(item.id)}
                    className={`flex items-center justify-center gap-1.5 min-h-[44px] rounded-lg border text-xs ${
                      active
                        ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                        : 'border-oni-border bg-oni-bg text-oni-text-body'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => prefs.applyPreset('focused')}
                className={`flex items-center justify-center gap-1.5 min-h-[44px] rounded-lg border text-xs ${
                  prefs.enabledExtraCount === 0
                    ? 'border-oni-oxygen bg-oni-oxygen/15 text-oni-oxygen font-semibold'
                    : 'border-oni-border bg-oni-bg text-oni-text-body'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>精简视图（推荐）</span>
              </button>
              <button
                type="button"
                onClick={() => prefs.applyPreset('detailed')}
                className={`flex items-center justify-center gap-1.5 min-h-[44px] rounded-lg border text-xs ${
                  prefs.enabledExtraCount === prefs.totalExtraCount
                    ? 'border-oni-bio bg-oni-bio/15 text-oni-bio font-semibold'
                    : 'border-oni-border bg-oni-bg text-oni-text-body'
                }`}
              >
                <span>全量参数明细</span>
              </button>
            </div>
          </section>

          {/* 4. Multi-Map / Asteroid Switcher */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-oni-text-muted flex items-center gap-1.5">
                <Globe2 className="w-3.5 h-3.5 text-oni-oxygen" />
                多地图 / 星球总账
              </span>
              <span className="text-[11px] font-mono tabular-nums text-oni-text-subtle">
                共 {maps.length} 张地图
              </span>
            </div>

            <div className="space-y-1.5">
              {maps.map((m) => {
                const isCurrent = m.id === activeMapId;
                const isEditing = editingMapId === m.id;
                const pop = (m.duplicants?.normalCount || 0) + (m.duplicants?.bionicCount || 0);
                return (
                  <div
                    key={m.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border ${
                      isCurrent
                        ? 'border-oni-oxygen bg-oni-oxygen/10'
                        : 'border-oni-border bg-oni-bg'
                    }`}
                  >
                    {isEditing ? (
                      <div className="flex-1 flex items-center gap-1.5 min-w-0">
                        <input
                          type="text"
                          value={editingMapName}
                          onChange={(e) => setEditingMapName(e.target.value)}
                          autoFocus
                          className="flex-1 min-w-0 h-9 rounded-md border border-oni-oxygen bg-oni-surface px-2.5 text-xs text-oni-text-strong focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const trimmed = editingMapName.trim();
                            if (trimmed) onRenameMap(m.id, trimmed);
                            setEditingMapId(null);
                          }}
                          className="inline-flex items-center justify-center w-9 h-9 rounded-md bg-oni-oxygen text-oni-on-accent shrink-0"
                          aria-label="保存名称"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingMapId(null)}
                          className="inline-flex items-center justify-center w-9 h-9 rounded-md border border-oni-border text-oni-text-muted shrink-0"
                          aria-label="取消重命名"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onSwitchMap(m.id);
                            onClose();
                          }}
                          className="flex-1 min-w-0 text-left"
                        >
                          <div className="flex items-center gap-1.5">
                            {isCurrent && <Check className="w-3.5 h-3.5 text-oni-oxygen shrink-0" />}
                            <span className="text-xs font-semibold text-oni-text-strong truncate">
                              {m.name}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-oni-text-subtle mt-0.5">
                            人口 {pop} · 建筑 {m.buildings?.length || 0} · 泉 {m.geysers?.length || 0}
                          </div>
                        </button>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMapId(m.id);
                              setEditingMapName(m.name);
                            }}
                            aria-label={`重命名 ${m.name}`}
                            className="inline-flex items-center justify-center w-9 h-9 rounded-md text-oni-text-subtle active:text-oni-oxygen"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {maps.length > 1 && (
                            <button
                              type="button"
                              onClick={() => onDeleteMap(m.id)}
                              aria-label={`删除 ${m.name}`}
                              className="inline-flex items-center justify-center w-9 h-9 rounded-md text-oni-text-subtle active:text-oni-heat"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newMapName}
                onChange={(e) => setNewMapName(e.target.value)}
                placeholder="输入新星球名..."
                className="flex-1 min-w-0 h-11 rounded-lg border border-oni-border bg-oni-bg px-3 text-xs text-oni-text-strong placeholder:text-oni-text-subtle focus:outline-none focus:border-oni-oxygen"
              />
              <button
                type="button"
                onClick={() => {
                  onCreateMap(newMapName.trim() || `星球 #${maps.length + 1}`);
                  setNewMapName('');
                }}
                className="inline-flex items-center gap-1 h-11 px-3.5 rounded-lg bg-oni-oxygen text-xs font-semibold text-oni-on-accent shrink-0"
              >
                <Plus className="w-4 h-4" />
                新建
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_ASTEROID_NAMES.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onCreateMap(preset)}
                  className="px-2.5 py-1.5 rounded-md border border-oni-border bg-oni-bg text-[11px] text-oni-text-muted active:border-oni-oxygen active:text-oni-text-strong"
                >
                  + {preset}
                </button>
              ))}
            </div>
          </section>

          {/* 5. DLC & Mod Toggles */}
          <section className="space-y-2">
            <div className="text-xs font-semibold text-oni-text-muted">版本 DLC 与扩展模组</div>
            <div className="space-y-1.5">
              {officialDlcs.map((dlc) => {
                const active = enabledDlcs.includes(dlc.id);
                return (
                  <button
                    key={dlc.id}
                    type="button"
                    disabled={dlc.locked}
                    onClick={() => !dlc.locked && onToggleDlc(dlc.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 min-h-[46px] rounded-lg border text-left ${
                      active
                        ? 'border-oni-border-strong bg-oni-bg text-oni-text-strong'
                        : 'border-oni-border/70 bg-oni-surface text-oni-text-muted'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="inline-block w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{
                          backgroundColor: active ? dlc.accentColor : 'var(--oni-text-subtle)',
                        }}
                      />
                      <span className="text-xs font-medium truncate">{dlc.name}</span>
                    </div>
                    <span className="text-[11px] font-mono shrink-0">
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

              {modPacks.map((mod) => {
                const active = enabledDlcs.includes(mod.id);
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => onToggleDlc(mod.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 min-h-[48px] rounded-lg border text-left ${
                      active
                        ? 'border-oni-mod/60 bg-oni-mod/12 text-oni-mod'
                        : 'border-oni-border bg-oni-bg text-oni-text-body'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Cog className="w-4 h-4 shrink-0" />
                      <span className="text-xs font-semibold truncate">{mod.name}</span>
                    </div>
                    {active ? (
                      <Check className="w-4 h-4 shrink-0" />
                    ) : (
                      <span className="text-[11px] text-oni-text-subtle shrink-0">关</span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
