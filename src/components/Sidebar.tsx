import React from 'react';
import {
  Activity,
  Bug,
  Boxes,
  Droplets,
  Network,
  Thermometer,
  X,
} from 'lucide-react';
import { NavTab } from '../types/oni';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  netPowerW: number;
  netHeatKdtu: number;
  deficitCount: number;
  enabledDlcCount: number;
  industrialRevEnabled?: boolean;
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
    label: '模块设计与关系导图',
    desc: '点选入模 · 热力相变/裂解 · 正逆反推',
    icon: Network,
  },
  {
    id: 'production',
    label: '自定义模块工作台',
    desc: '自由新建/保存 · 工业/养殖/种植/混养',
    icon: Boxes,
  },
  {
    id: 'geyser_calc',
    label: '间歇泉与地热调谐',
    desc: '29种泉/火山 · 0~5台调谐增产与涡轮',
    icon: Droplets,
  },
  {
    id: 'ranching',
    label: '动植物养殖配比',
    desc: '61种动物 · 40种植物 · 环境与水生梳理',
    icon: Bug,
  },
  {
    id: 'material_loop',
    label: '综合收支平衡表',
    desc: '汇总模块/养殖/间歇泉/人口赤字',
    icon: Activity,
  },
  {
    id: 'reference',
    label: '全量数据与自检中心',
    desc: '建筑/动物/植物/泉/物质 · 对比与自检',
    icon: Thermometer,
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  netPowerW,
  netHeatKdtu,
  deficitCount,
  enabledDlcCount,
  industrialRevEnabled = false,
  mobileOpen,
  onCloseMobile,
}) => {
  const sidebarBody = (
    <div className="flex flex-col h-full bg-oni-bg border-r border-oni-border w-64 shrink-0">
      <div className="flex items-center justify-between px-4 py-3 lg:hidden border-b border-oni-border">
        <span className="text-sm font-semibold text-oni-text-strong">核心模块导航</span>
        <button
          type="button"
          onClick={onCloseMobile}
          className="p-1.5 rounded text-oni-text-muted hover:text-oni-text-strong"
          aria-label="关闭导航"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1.5" aria-label="主模块导航">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                onCloseMobile();
              }}
              className={`w-full text-left px-3 py-2.5 rounded-md transition-colors border ${
                active
                  ? 'bg-oni-surface border-oni-oxygen/50 text-oni-text-strong'
                  : 'bg-transparent border-transparent text-oni-text-muted hover:bg-oni-surface/60 hover:text-oni-text-strong'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-oni-oxygen' : 'text-oni-text-subtle'
                  }`}
                />
                <span className="text-sm font-semibold whitespace-nowrap truncate">
                  {item.label}
                </span>
              </div>
              <div className="pl-6.5 mt-0.5 text-[11px] text-oni-text-subtle truncate">
                {item.desc}
              </div>
            </button>
          );
        })}
      </nav>

      {/* Live Colony Summary Readout */}
      <div className="p-4 border-t border-oni-border space-y-3">
        <div className="text-xs font-medium text-oni-text-muted">实时殖民地总览</div>
        <div className="space-y-2.5 font-mono text-xs tabular-nums">
          <div className="flex items-center justify-between">
            <span className="text-oni-text-muted font-sans">净电力负载</span>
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
            <span className="text-oni-text-muted font-sans">净热通量</span>
            <span
              className={
                netHeatKdtu > 50
                  ? 'text-oni-heat font-semibold'
                  : 'text-oni-text font-semibold'
              }
            >
              {netHeatKdtu >= 0 ? '+' : ''}
              {netHeatKdtu.toFixed(1)} kDTU/s
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-oni-text-muted font-sans">赤字预警项</span>
            <span
              className={
                deficitCount > 0
                  ? 'text-oni-heat font-semibold'
                  : 'text-oni-bio font-semibold'
              }
            >
              {deficitCount > 0 ? `${deficitCount} 项短缺` : '无赤字'}
            </span>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-oni-border/70">
            <span className="text-oni-text-muted font-sans">已启用扩展包</span>
            <span className="text-oni-oxygen">
              {enabledDlcCount} / 6
              {industrialRevEnabled && (
                <span className="text-oni-mod ml-1">+ 工业革命</span>
              )}
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block sticky top-[53px] h-[calc(100vh-53px)]">
        {sidebarBody}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarBody}</div>
        </div>
      )}
    </>
  );
};
