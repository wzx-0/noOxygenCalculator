import React from 'react';
import { Bug, Factory, GitFork, Repeat, SlidersHorizontal } from 'lucide-react';
import type { NavTab } from '@oni-src/types/oni';

interface MobileBottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  configOpen: boolean;
  onOpenConfig: () => void;
  deficitCount: number;
}

const PRIMARY_TABS: Array<{
  id: NavTab;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'wiki_graph', label: '导图', icon: GitFork },
  { id: 'production', label: '配比', icon: Factory },
  { id: 'ranching', label: '种养', icon: Bug },
  { id: 'material_loop', label: '总账', icon: Repeat },
];

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectTab,
  configOpen,
  onOpenConfig,
  deficitCount,
}) => {
  const isSecondaryActive = activeTab === 'geyser_calc' || activeTab === 'reference';

  return (
    <nav
      aria-label="主导航栏"
      className="lg:hidden fixed inset-x-0 bottom-0 z-30 border-t border-oni-border bg-oni-bg/95 backdrop-blur-md pb-safe-hb"
    >
      <div className="grid grid-cols-5 h-[52px]">
        {PRIMARY_TABS.map((item) => {
          const Icon = item.icon;
          const active = !configOpen && activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors ${
                active
                  ? 'text-oni-oxygen font-semibold'
                  : 'text-oni-text-muted active:text-oni-text-strong'
              }`}
            >
              <span className="relative inline-flex items-center justify-center">
                <Icon className="w-[18px] h-[18px]" />
                {item.id === 'material_loop' && deficitCount > 0 && (
                  <span
                    className="absolute -top-1.5 -right-3 text-[10px] font-mono tabular-nums font-bold text-oni-heat leading-none"
                    aria-label={`${deficitCount} 项赤字`}
                  >
                    {deficitCount > 9 ? '9+' : deficitCount}
                  </span>
                )}
              </span>
              <span className="text-[11px] leading-none">{item.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onOpenConfig}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors ${
            configOpen || isSecondaryActive
              ? 'text-oni-oxygen font-semibold'
              : 'text-oni-text-muted active:text-oni-text-strong'
          }`}
        >
          <SlidersHorizontal className="w-[18px] h-[18px]" />
          <span className="text-[11px] leading-none">
            {activeTab === 'geyser_calc'
              ? '喷泉'
              : activeTab === 'reference'
                ? '速查'
                : '更多'}
          </span>
        </button>
      </div>
    </nav>
  );
};
