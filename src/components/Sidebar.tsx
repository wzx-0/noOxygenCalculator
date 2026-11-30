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
    desc: '26种泉/火山 · 0~5台调谐增产与涡轮',
    icon: Droplets,
  },
  {
    id: 'ranching',
    label: '动植物养殖配比',
    desc: '52种动物变种 · 活体植物 · 水生梳理站',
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
    label: '物质相变速查表',
    desc: '金属/矿石/冰沸点 · 比热容 · 导热率',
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
  mobileOpen,
  onCloseMobile,
}) => {
  const sidebarBody = (
    <div className="flex flex-col h-full bg-[#14181F] border-r border-[#2C3545] w-64 shrink-0">
      <div className="flex items-center justify-between px-4 py-3 lg:hidden border-b border-[#2C3545]">
        <span className="text-sm font-semibold text-white">核心模块导航</span>
        <button
          type="button"
          onClick={onCloseMobile}
          className="p-1.5 rounded text-[#8A99B2] hover:text-white"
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
                  ? 'bg-[#1E242E] border-[#00D2FF]/50 text-white'
                  : 'bg-transparent border-transparent text-[#94A3B8] hover:bg-[#1E242E]/60 hover:text-white'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-[#00D2FF]' : 'text-[#64748B]'
                  }`}
                />
                <span className="text-sm font-semibold whitespace-nowrap truncate">
                  {item.label}
                </span>
              </div>
              <div className="pl-6.5 mt-0.5 text-[11px] text-[#7B8AA3] truncate">
                {item.desc}
              </div>
            </button>
          );
        })}
      </nav>

      {/* Live Colony Summary Readout */}
      <div className="p-4 border-t border-[#2C3545] space-y-3">
        <div className="text-xs font-medium text-[#8A99B2]">实时殖民地总览</div>
        <div className="space-y-2.5 font-mono text-xs tabular-nums">
          <div className="flex items-center justify-between">
            <span className="text-[#8A99B2] font-sans">净电力负载</span>
            <span
              className={
                netPowerW >= 0
                  ? 'text-[#FFD600] font-semibold'
                  : 'text-[#FF4B4B] font-semibold'
              }
            >
              {netPowerW >= 0 ? '+' : ''}
              {Math.round(netPowerW).toLocaleString('en-US')} W
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#8A99B2] font-sans">净热通量</span>
            <span
              className={
                netHeatKdtu > 50
                  ? 'text-[#FF4B4B] font-semibold'
                  : 'text-[#E6EDF5] font-semibold'
              }
            >
              {netHeatKdtu >= 0 ? '+' : ''}
              {netHeatKdtu.toFixed(1)} kDTU/s
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#8A99B2] font-sans">赤字预警项</span>
            <span
              className={
                deficitCount > 0
                  ? 'text-[#FF4B4B] font-semibold'
                  : 'text-[#00E676] font-semibold'
              }
            >
              {deficitCount > 0 ? `${deficitCount} 项短缺` : '无赤字'}
            </span>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-[#2C3545]/70">
            <span className="text-[#8A99B2] font-sans">已启用扩展包</span>
            <span className="text-[#00D2FF]">{enabledDlcCount} / 6</span>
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
