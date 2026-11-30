import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Search } from 'lucide-react';
import { DLC_LIST } from '../data/dlcs';
import { MATERIALS } from '../data/materials';
import { DlcId, MaterialState } from '../types/oni';

interface MaterialReferenceModuleProps {
  enabledDlcs: DlcId[];
}

type SortKey = 'name' | 'freezeTemp' | 'boilTemp' | 'shc' | 'tc';

export const MaterialReferenceModule: React.FC<MaterialReferenceModuleProps> = ({
  enabledDlcs,
}) => {
  const [query, setQuery] = useState('');
  const [stateFilter, setStateFilter] = useState<'all' | MaterialState>('all');
  const [respectGlobalDlc, setRespectGlobalDlc] = useState(true);
  const [sortKey, setSortKey] = useState<SortKey>('shc');
  const [sortAsc, setSortAsc] = useState(false);

  const dlcNameMap = useMemo(
    () => Object.fromEntries(DLC_LIST.map((d) => [d.id, d.shortName])),
    [],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return MATERIALS.filter((m) => {
      if (respectGlobalDlc && !enabledDlcs.includes(m.dlc)) return false;
      if (stateFilter !== 'all' && m.state !== stateFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.enName.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        (m.note && m.note.toLowerCase().includes(q)) ||
        (m.boilProduct && m.boilProduct.toLowerCase().includes(q)) ||
        (m.freezeProduct && m.freezeProduct.toLowerCase().includes(q))
      );
    }).sort((a, b) => {
      let diff = 0;
      if (sortKey === 'name') {
        diff = a.name.localeCompare(b.name, 'zh-CN');
      } else {
        const av = a[sortKey] ?? -9999;
        const bv = b[sortKey] ?? -9999;
        diff = av - bv;
      }
      return sortAsc ? diff : -diff;
    });
  }, [query, stateFilter, respectGlobalDlc, enabledDlcs, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((prev) => !prev);
    else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-white tracking-tight">
          物质属性与相变速查表
        </h1>
        <p className="text-xs text-[#8A99B2] mt-1">
          快速查询胶合板、生物柴油、润滑油、壳灰岩、珍珠、汞、核废料等全版本物质的冰点/熔点、沸点、比热容 (SHC)、导热率 (TC) 及相变产物。
        </p>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="rounded-md border border-[#2C3545] bg-[#1E242E] p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索物质名称、英文名或相变产物（如 壳灰岩 / 胶合板 / 汞 / 生物柴油）..."
            className="w-full rounded border border-[#2C3545] bg-[#14181F] pl-8 pr-3 py-2 text-xs text-white placeholder-[#5B6B82] focus:outline-none focus:border-[#00D2FF]"
          />
        </div>

        <div className="inline-flex items-center gap-1 rounded border border-[#2C3545] bg-[#14181F] p-0.5">
          {(
            [
              ['all', '全部'],
              ['gas', '气体'],
              ['liquid', '液体'],
              ['solid', '固体'],
              ['special', '能源/特殊'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setStateFilter(id)}
              className={`px-2.5 py-1 rounded-xs text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                stateFilter === id
                  ? 'bg-[#00D2FF]/15 text-[#00D2FF]'
                  : 'text-[#8A99B2] hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-1.5 text-xs text-[#94A3B8] cursor-pointer whitespace-nowrap shrink-0">
          <input
            type="checkbox"
            checked={respectGlobalDlc}
            onChange={(e) => setRespectGlobalDlc(e.target.checked)}
            className="accent-[#00D2FF]"
          />
          <span>仅显示已勾选 DLC ({filtered.length})</span>
        </label>
      </div>

      {/* Reference Table */}
      <div className="rounded-md border border-[#2C3545] bg-[#1E242E] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#2C3545] bg-[#181D26] text-[11px] font-medium text-[#8A99B2]">
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-white"
                  >
                    物质名称 / 版本
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('freezeTemp')}
                    className="inline-flex items-center gap-1 hover:text-white"
                  >
                    凝固 / 液化点
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('boilTemp')}
                    className="inline-flex items-center gap-1 hover:text-white"
                  >
                    熔点 / 沸点
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('shc')}
                    className="inline-flex items-center gap-1 hover:text-white"
                  >
                    比热容 SHC
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('tc')}
                    className="inline-flex items-center gap-1 hover:text-white"
                  >
                    导热率 TC
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4">相变产物与工程特性</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262F3D]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#7B8AA3]">
                    未找到匹配的物质，请尝试清除筛选条件或取消“仅显示已勾选 DLC”。
                  </td>
                </tr>
              ) : (
                filtered.map((m) => (
                  <tr key={m.id} className="hover:bg-[#252C38] transition-colors">
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-white">{m.name}</div>
                      <div className="text-[11px] text-[#7B8AA3]">
                        {m.enName} · {dlcNameMap[m.dlc]}
                      </div>
                    </td>

                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {m.freezeTemp !== null ? (
                        <div>
                          <div className="text-[#00D2FF]">{m.freezeTemp.toFixed(1)} °C</div>
                          {m.freezeProduct && (
                            <div className="text-[11px] font-sans text-[#7B8AA3]">
                              → {m.freezeProduct}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-[#526075]">—</span>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {m.boilTemp !== null ? (
                        <div>
                          <div className="text-[#FF4B4B]">{m.boilTemp.toFixed(1)} °C</div>
                          {m.boilProduct && (
                            <div className="text-[11px] font-sans text-[#7B8AA3]">
                              → {m.boilProduct}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-[#526075]">—</span>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <span
                        className={
                          m.shc >= 4.0
                            ? 'text-[#00E676] font-semibold'
                            : m.shc > 0
                              ? 'text-[#E6EDF5]'
                              : 'text-[#526075]'
                        }
                      >
                        {m.shc > 0 ? m.shc.toFixed(3) : '—'}
                      </span>
                    </td>

                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <span
                        className={
                          m.tc >= 20
                            ? 'text-[#FFD600] font-semibold'
                            : m.tc > 0
                              ? 'text-[#CBD5E1]'
                              : 'text-[#526075]'
                        }
                      >
                        {m.tc > 0 ? m.tc.toFixed(3) : '—'}
                      </span>
                    </td>

                    <td className="py-2.5 px-4 text-[#94A3B8] max-w-md leading-snug">
                      {m.note || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
