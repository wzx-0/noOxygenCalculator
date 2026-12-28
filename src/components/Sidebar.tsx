import React from 'react';
import {
  Activity,
  Atom,
  Bug,
  Boxes,
  Droplets,
  Network,
  PencilRuler,
  Thermometer,
  X,
} from 'lucide-react';
import { NavTab } from '../types/oni';
import { useDisplayPrefs } from '../utils/uiPrefs';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onPrefetchTab?: (tab: NavTab) => void;
  netPowerW: number;
  netHeatKdtu: number;
  deficitCount: number;
  enabledDlcCount: number;
  industrialRevEnabled?: boolean;
  desktopCollapsed?: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'wiki_graph',
    label: '关系导图',
    desc: '点选入模 · 热力相变/裂解 · 正逆反推',
    icon: Network,
  },
  {
    id: 'production',
    label: '模块工作台',
    desc: '自由新建/保存 · 工业/养殖/种植/混养',
    icon: Boxes,
  },
  {
    id: 'blueprint',
    label: '蓝图设计',
    desc: '6层网格画布 · 水门液池 · 房间养殖 · 4kW电网',
    icon: PencilRuler,
  },
  {
    id: 'ranching',
    label: '动植物养殖',
    desc: '61种动物 · 40种植物 · 环境与水生梳理',
    icon: Bug,
  },
  {
    id: 'geyser_calc',
    label: '间歇泉计算',
    desc: '全版本泉/火山 · 调谐增产与涡轮潜能',
    icon: Droplets,
  },
  {
    id: 'nuclear_calc',
    label: '核电设计',
    desc: '限流水热电反算 · 蒸汽机与浓缩铀方案',
    icon: Atom,
  },
  {
    id: 'material_loop',
    label: '基地总账',
    desc: '汇总模块/养殖/间歇泉/人口赤字',
    icon: Activity,
  },
  {
    id: 'reference',
    label: '数据与自检',
    desc: '建筑/动物/植物/泉/物质 · 对比与自检',
    icon: Thermometer,
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  onPrefetchTab,
  netPowerW,
  netHeatKdtu,
  deficitCount,
  enabledDlcCount,
  industrialRevEnabled = false,
  desktopCollapsed = false,
  mobileOpen,
  onCloseMobile,
}) => {
  const { showSidebarSummary } = useDisplayPrefs();

  const renderSidebarBody = (collapsed: boolean) => (
    <div
      className={`flex flex-col h-full bg-oni-bg border-r border-oni-border shrink-0 transition-[width] duration-150 ${
        collapsed ? 'w-14' : 'w-48'
      }`}
    >
      {!collapsed && (
        <div className="flex items-center justify-between px-3.5 py-2.5 lg:hidden border-b border-oni-border">
          <span className="text-sm font-semibold text-oni-text-strong">功能导航</span>
          <button
            type="button"
            onClick={onCloseMobile}
            className="p-1.5 rounded text-oni-text-muted hover:text-oni-text-strong"
            aria-label="关闭导航"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <nav
        className={`flex-1 overflow-y-auto py-2.5 space-y-0.5 ${collapsed ? 'px-1.5' : 'px-2'}`}
        aria-label="主模块导航"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              title={collapsed ? `${item.label} — ${item.desc}` : item.desc}
              aria-label={item.label}
              onMouseEnter={() => onPrefetchTab?.(item.id)}
              onFocus={() => onPrefetchTab?.(item.id)}
              onClick={() => {
                onSelectTab(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center rounded-md transition-colors border ${
                collapsed
                  ? 'justify-center px-0 py-2'
                  : 'gap-2.5 px-2.5 py-2 text-left'
              } ${
                active
                  ? 'bg-oni-surface border-oni-oxygen/45 text-oni-text-strong font-semibold'
                  : 'bg-transparent border-transparent text-oni-text-muted hover:bg-oni-surface/60 hover:text-oni-text-strong font-medium'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  active ? 'text-oni-oxygen' : 'text-oni-text-subtle'
                }`}
              />
              {!collapsed && (
                <span className="text-ui whitespace-nowrap truncate">
                  {item.label}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Optional Live Colony Summary Readout (hidden in compact icon rail) */}
      {showSidebarSummary && !collapsed && (
        <div className="px-3.5 py-3 border-t border-oni-border space-y-2">
          <div className="text-xs font-semibold text-oni-text-subtle">基地实时总览</div>
          <div className="space-y-1.5 font-mono text-xs tabular-nums">
            <div className="flex items-center justify-between">
              <span className="text-oni-text-muted font-sans">净电力</span>
              <span
                className={
                  netPowerW >= 0
                    ? 'text-oni-power font-semibold'
                    : 'text-oni-heat font-semibold'
                }
              >
                {netPowerW >= 0 ? '+' : ''}
                {Math.round(netPowerW).toLocaleString('en-US')} W
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-oni-text-muted font-sans">净热量</span>
              <span
                className={
                  netHeatKdtu > 50
                    ? 'text-oni-heat font-semibold'
                    : 'text-oni-text font-semibold'
                }
              >
                {netHeatKdtu >= 0 ? '+' : ''}
                {netHeatKdtu.toFixed(1)} kDTU
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-oni-text-muted font-sans">赤字项</span>
              <span
                className={
                  deficitCount > 0
                    ? 'text-oni-heat font-semibold'
                    : 'text-oni-bio font-semibold'
                }
              >
                {deficitCount > 0 ? `${deficitCount} 项短缺` : '平衡'}
              </span>
            </div>
            {industrialRevEnabled && (
              <div className="pt-1.5 border-t border-oni-border/70 text-xs text-oni-mod font-sans">
                {enabledDlcCount}/6 DLC · 工业革命已启
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      <aside className="hidden lg:flex h-full shrink-0 overflow-hidden">
        {renderSidebarBody(desktopCollapsed)}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{renderSidebarBody(false)}</div>
        </div>
      )}
    </>
  );
};
