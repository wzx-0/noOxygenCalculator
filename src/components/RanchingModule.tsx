import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Droplets,
  Leaf,
  Plus,
  Trash2,
  Utensils,
} from 'lucide-react';
import { CRITTERS, CRITTER_MAP, FOOD_RECIPES } from '../data/critters';
import { DLC_LIST } from '../data/dlcs';
import { MATERIAL_MAP } from '../data/materials';
import { DlcId, RanchEntry, TimeUnit } from '../types/oni';
import {
  computeCritterMetabolismMult,
  computeEggsPerCycle,
  computeReverseRanchPlan,
  formatRate,
} from '../utils/calculations';

interface RanchingModuleProps {
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
  ranches: RanchEntry[];
  onChangeRanches: (next: RanchEntry[]) => void;
}

export const RanchingModule: React.FC<RanchingModuleProps> = ({
  enabledDlcs,
  timeUnit,
  ranches,
  onChangeRanches,
}) => {
  const [mode, setMode] = useState<'forward' | 'reverse'>('forward');
  const [selectedCritterId, setSelectedCritterId] = useState<string>('stone_hatch');

  // Reverse planner state
  const [targetDupes, setTargetDupes] = useState<number>(12);
  const [selectedRecipeId, setSelectedRecipeId] = useState<string>('barbeque');
  const [reverseAquaticGroomed, setReverseAquaticGroomed] = useState<boolean>(true);

  const availableCritters = useMemo(
    () => CRITTERS.filter((c) => enabledDlcs.includes(c.dlc)),
    [enabledDlcs],
  );

  const availableRecipes = useMemo(
    () => FOOD_RECIPES.filter((r) => enabledDlcs.includes(r.dlc)),
    [enabledDlcs],
  );

  const effectiveCritterId = availableCritters.some((c) => c.id === selectedCritterId)
    ? selectedCritterId
    : availableCritters[0]?.id || 'stone_hatch';

  const effectiveRecipeId = availableRecipes.some((r) => r.id === selectedRecipeId)
    ? selectedRecipeId
    : availableRecipes[0]?.id || 'barbeque';

  const handleAddRanch = () => {
    const critter = CRITTER_MAP[effectiveCritterId];
    if (!critter) return;
    const maxPerStable = Math.floor(96 / critter.tilesPerCritter);
    const newEntry: RanchEntry = {
      instanceId: `r-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      critterId: critter.id,
      dietId: critter.diets[0].id,
      count: maxPerStable,
      tameHappy: true,
      aquaticGroomed: critter.isAquatic,
      plantMode: 'domestic',
    };
    onChangeRanches([newEntry, ...ranches]);
  };

  const updateRanch = (instanceId: string, patch: Partial<RanchEntry>) => {
    onChangeRanches(
      ranches.map((r) => (r.instanceId === instanceId ? { ...r, ...patch } : r)),
    );
  };

  const removeRanch = (instanceId: string) => {
    onChangeRanches(ranches.filter((r) => r.instanceId !== instanceId));
  };

  // Forward aggregate summary
  const forwardSummary = useMemo(() => {
    const inputs: Record<string, number> = {};
    const outputs: Record<string, number> = {};
    const livePlants: Array<{
      critterName: string;
      plantName: string;
      count: number;
      mode: 'domestic' | 'wild';
      fertNote?: string;
    }> = [];
    let totalStables = 0;
    let totalKcalRawMeat = 0;

    for (const r of ranches) {
      const c = CRITTER_MAP[r.critterId];
      if (!c || !enabledDlcs.includes(c.dlc) || r.count <= 0) continue;
      const diet = c.diets.find((d) => d.id === r.dietId) || c.diets[0];
      const mult = computeCritterMetabolismMult(c.isAquatic, r.tameHappy, r.aquaticGroomed);
      const eggs = computeEggsPerCycle(c, r.tameHappy, r.aquaticGroomed) * r.count;
      const maxPerRoom = Math.max(1, Math.floor(96 / c.tilesPerCritter));
      totalStables += Math.ceil(r.count / maxPerRoom);

      if (diet.input) {
        inputs[diet.input.materialId] =
          (inputs[diet.input.materialId] || 0) + diet.input.amountPerCycle * r.count * mult;
      }

      if (diet.livePlant) {
        const plantCount = Math.ceil(
          (r.plantMode === 'domestic'
            ? diet.livePlant.domesticPerCritter
            : diet.livePlant.wildPerCritter) *
            r.count *
            mult,
        );
        let fertNote: string | undefined;
        if (r.plantMode === 'domestic' && diet.livePlant.plantFertilizer) {
          const fertTotal = diet.livePlant.plantFertilizer.amountPerCycle * plantCount;
          inputs[diet.livePlant.plantFertilizer.materialId] =
            (inputs[diet.livePlant.plantFertilizer.materialId] || 0) + fertTotal;
          const fm = MATERIAL_MAP[diet.livePlant.plantFertilizer.materialId];
          fertNote = `需施肥 ${fm?.name || diet.livePlant.plantFertilizer.materialId} ${formatRate(
            fertTotal,
            diet.livePlant.plantFertilizer.materialId,
            timeUnit,
          )}`;
        }
        livePlants.push({
          critterName: c.name,
          plantName: diet.livePlant.plantName,
          count: plantCount,
          mode: r.plantMode,
          fertNote,
        });
      }

      for (const out of diet.outputs) {
        outputs[out.materialId] =
          (outputs[out.materialId] || 0) + out.amountPerCycle * r.count * mult;
      }
      if (c.shearingOutputs) {
        for (const sh of c.shearingOutputs) {
          outputs[sh.materialId] =
            (outputs[sh.materialId] || 0) + sh.amountPerCycle * r.count * mult;
        }
      }
      if (eggs > 0 && c.meatKgPerDeath > 0) {
        const meatId =
          c.meatType === 'pacu_fillet'
            ? 'pacu_fillet'
            : c.meatType === 'tough_meat'
              ? 'tough_meat'
              : 'meat';
        const meatKg = eggs * c.meatKgPerDeath;
        outputs[meatId] = (outputs[meatId] || 0) + meatKg;
        // Cooked meat roughly 2000 kcal/kg (BBQ), 1600 kcal/kg (Cooked Fish), 2500 kcal/kg (Smoked Dino Meat)
        const kcalPerKg = meatId === 'pacu_fillet' ? 1600 : meatId === 'tough_meat' ? 2500 : 2000;
        totalKcalRawMeat += meatKg * kcalPerKg;
      }
      if (eggs > 0 && c.eggShellKgPerEgg > 0) {
        outputs['egg_shell'] = (outputs['egg_shell'] || 0) + eggs * c.eggShellKgPerEgg;
      }
    }

    return {
      inputs: Object.entries(inputs).sort((a, b) => b[1] - a[1]),
      outputs: Object.entries(outputs).sort((a, b) => b[1] - a[1]),
      livePlants,
      totalStables,
      estimatedDuplicantsFed: totalKcalRawMeat / 1000,
    };
  }, [ranches, enabledDlcs, timeUnit]);

  const reversePlan = useMemo(
    () => computeReverseRanchPlan(targetDupes, effectiveRecipeId, reverseAquaticGroomed),
    [targetDupes, effectiveRecipeId, reverseAquaticGroomed],
  );

  const dlcNameMap = useMemo(
    () => Object.fromEntries(DLC_LIST.map((d) => [d.id, d.shortName])),
    [],
  );

  return (
    <div className="space-y-6">
      {/* Header & Mode Switcher */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">
            养殖消耗与动植物混养配比
          </h1>
          <p className="text-xs text-[#8A99B2] mt-1">
            内置全 DLC 小动物（含 U60 水生树鼠鱼 Merpip、魁梧海牛、碎晶狐鹿、CO2 产藻叶块兽）及全版本水生梳理站数值。
          </p>
        </div>

        <div className="inline-flex items-center rounded border border-[#2C3545] bg-[#1E242E] p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setMode('forward')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xs text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              mode === 'forward'
                ? 'bg-[#00E676]/15 text-[#00E676]'
                : 'text-[#8A99B2] hover:text-white'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            正向养殖计算
          </button>
          <button
            type="button"
            onClick={() => setMode('reverse')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xs text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              mode === 'reverse'
                ? 'bg-[#00D2FF]/15 text-[#00D2FF]'
                : 'text-[#8A99B2] hover:text-white'
            }`}
          >
            <Utensils className="w-3.5 h-3.5" />
            逆向供养配比
          </button>
        </div>
      </div>

      {mode === 'forward' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left: Critter Roster */}
          <div className="xl:col-span-7 rounded-md border border-[#2C3545] bg-[#1E242E] p-4 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={effectiveCritterId}
                onChange={(e) => setSelectedCritterId(e.target.value)}
                aria-label="选择小动物"
                className="flex-1 min-w-[200px] rounded border border-[#2C3545] bg-[#14181F] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#00E676]"
              >
                {availableCritters.map((c) => (
                  <option key={c.id} value={c.id}>
                    [{dlcNameMap[c.dlc]}] {c.name} ({c.enName})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAddRanch}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-[#00E676] hover:bg-[#33EB91] text-xs font-semibold text-[#0B1117] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                添加畜舍群
              </button>
            </div>

            {ranches.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#7B8AA3] border border-dashed border-[#2C3545] rounded">
                尚未添加小动物。从上方列表选择哈奇、滑鳞壁虎、帕库鱼或 U60 树鼠鱼开始计算。
              </div>
            ) : (
              <div className="divide-y divide-[#2C3545]">
                {ranches.map((r) => {
                  const critter = CRITTER_MAP[r.critterId];
                  if (!critter) return null;
                  const dlcOn = enabledDlcs.includes(critter.dlc);
                  const diet = critter.diets.find((d) => d.id === r.dietId) || critter.diets[0];
                  const mult = computeCritterMetabolismMult(
                    critter.isAquatic,
                    r.tameHappy,
                    r.aquaticGroomed,
                  );
                  const eggsPerCycle =
                    computeEggsPerCycle(critter, r.tameHappy, r.aquaticGroomed) * r.count;
                  const maxRoom = Math.floor(96 / critter.tilesPerCritter);
                  const roomsNeeded = Math.ceil(r.count / Math.max(1, maxRoom));

                  return (
                    <div
                      key={r.instanceId}
                      className={`py-4 space-y-3 ${!dlcOn ? 'opacity-40' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-white">
                              {critter.name}
                            </span>
                            <span className="text-xs text-[#7B8AA3]">
                              {dlcNameMap[critter.dlc]} · {critter.tilesPerCritter} 格/只 · 96 格畜舍需{' '}
                              <strong className="font-mono text-[#00D2FF]">{roomsNeeded}</strong> 间
                            </span>
                          </div>
                          {critter.u60Note && (
                            <p className="text-[11px] text-[#00E676] mt-1 leading-relaxed">
                              {critter.u60Note}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeRanch(r.instanceId)}
                          aria-label={`移除 ${critter.name}`}
                          className="p-1 text-[#64748B] hover:text-[#FF4B4B]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Controls */}
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center text-xs">
                        <div className="sm:col-span-3 flex items-center gap-1.5">
                          <span className="text-[#8A99B2] shrink-0">数量</span>
                          <input
                            type="number"
                            min={1}
                            max={200}
                            value={r.count}
                            onChange={(e) =>
                              updateRanch(r.instanceId, {
                                count: Math.max(1, Number(e.target.value) || 1),
                              })
                            }
                            className="w-full rounded border border-[#2C3545] bg-[#14181F] px-2.5 py-1.5 font-mono text-xs text-white tabular-nums focus:outline-none focus:border-[#00E676]"
                          />
                        </div>

                        <div className="sm:col-span-9">
                          <select
                            value={diet.id}
                            onChange={(e) =>
                              updateRanch(r.instanceId, { dietId: e.target.value })
                            }
                            className="w-full rounded border border-[#2C3545] bg-[#14181F] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#00E676]"
                          >
                            {critter.diets.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* State Toggles */}
                      <div className="flex flex-wrap items-center gap-4 text-xs text-[#CBD5E1]">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={r.tameHappy}
                            onChange={(e) =>
                              updateRanch(r.instanceId, { tameHappy: e.target.checked })
                            }
                            className="accent-[#00E676]"
                          />
                          <span>驯化快乐 (100% 代谢)</span>
                        </label>

                        {critter.isAquatic && (
                          <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#00D2FF]">
                            <input
                              type="checkbox"
                              checked={r.aquaticGroomed}
                              disabled={!r.tameHappy}
                              onChange={(e) =>
                                updateRanch(r.instanceId, {
                                  aquaticGroomed: e.target.checked,
                                })
                              }
                              className="accent-[#00D2FF]"
                            />
                            <Droplets className="w-3.5 h-3.5" />
                            <span>启用 U60 水生梳理站</span>
                          </label>
                        )}

                        {diet.livePlant && (
                          <div className="inline-flex items-center gap-1 ml-auto">
                            <Leaf className="w-3.5 h-3.5 text-[#00E676]" />
                            <button
                              type="button"
                              onClick={() => updateRanch(r.instanceId, { plantMode: 'domestic' })}
                              className={`px-2 py-0.5 rounded-xs text-[11px] ${
                                r.plantMode === 'domestic'
                                  ? 'bg-[#00E676]/20 text-[#00E676]'
                                  : 'text-[#8A99B2] hover:text-white'
                              }`}
                            >
                              培育株 (
                              {Math.ceil(diet.livePlant.domesticPerCritter * r.count * mult)})
                            </button>
                            <button
                              type="button"
                              onClick={() => updateRanch(r.instanceId, { plantMode: 'wild' })}
                              className={`px-2 py-0.5 rounded-xs text-[11px] ${
                                r.plantMode === 'wild'
                                  ? 'bg-[#00E676]/20 text-[#00E676]'
                                  : 'text-[#8A99B2] hover:text-white'
                              }`}
                            >
                              野生株 (
                              {Math.ceil(diet.livePlant.wildPerCritter * r.count * mult)})
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Quick Metrics Line */}
                      <div className="text-[11px] font-mono tabular-nums text-[#8A99B2] flex flex-wrap gap-x-4 gap-y-1">
                        <span>产卵: {eggsPerCycle.toFixed(2)} 枚/周期</span>
                        {critter.meatKgPerDeath > 0 && (
                          <span className="text-[#E6EDF5]">
                            产肉: {(eggsPerCycle * critter.meatKgPerDeath).toFixed(2)} kg/周期
                          </span>
                        )}
                        {diet.outputs.map((o) => {
                          const m = MATERIAL_MAP[o.materialId];
                          return (
                            <span key={o.materialId} className="text-[#00E676]">
                              +{m?.name}: {formatRate(o.amountPerCycle * r.count * mult, o.materialId, timeUnit)}
                            </span>
                          );
                        })}
                        {critter.shearingOutputs?.map((s) => {
                          const m = MATERIAL_MAP[s.materialId];
                          return (
                            <span key={s.materialId} className="text-[#FFD600]">
                              +修剪/挤取 {m?.name}:{' '}
                              {formatRate(s.amountPerCycle * r.count * mult, s.materialId, timeUnit)}
                            </span>
                          );
                        })}
                      </div>
                      {(diet.livePlant?.note || diet.environmentNote) && (
                        <div className="text-[11px] text-[#7B8AA3]">
                          注：{diet.livePlant?.note || diet.environmentNote}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Aggregated Ranch Supply & Yield Panel */}
          <div className="xl:col-span-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-md border border-[#2C3545] bg-[#1E242E] p-4">
                <div className="text-xs text-[#8A99B2]">合计 96 格标准畜舍</div>
                <div className="mt-1.5 text-2xl font-mono font-bold tabular-nums text-[#00D2FF]">
                  {forwardSummary.totalStables}
                  <span className="text-xs font-normal text-[#8A99B2] ml-1.5">间</span>
                </div>
              </div>
              <div className="rounded-md border border-[#2C3545] bg-[#1E242E] p-4">
                <div className="text-xs text-[#8A99B2]">烤肉/烤鱼可养活</div>
                <div className="mt-1.5 text-2xl font-mono font-bold tabular-nums text-[#00E676]">
                  {forwardSummary.estimatedDuplicantsFed.toFixed(1)}
                  <span className="text-xs font-normal text-[#8A99B2] ml-1.5">名普通人</span>
                </div>
              </div>
            </div>

            {/* Live Plant Grazing Requirements */}
            {forwardSummary.livePlants.length > 0 && (
              <div className="rounded-md border border-[#2C3545] bg-[#1E242E] p-4 space-y-2.5">
                <h3 className="text-xs font-semibold text-white">活体植物啃食/种植配比</h3>
                <div className="divide-y divide-[#2C3545] text-xs">
                  {forwardSummary.livePlants.map((p, i) => (
                    <div key={i} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <span className="text-white font-medium">{p.plantName}</span>
                        <span className="text-[#7B8AA3] ml-1.5">
                          ({p.critterName} · {p.mode === 'domestic' ? '人工培育' : '野生零肥'})
                        </span>
                        {p.fertNote && (
                          <div className="text-[11px] text-[#8A99B2] mt-0.5">{p.fertNote}</div>
                        )}
                      </div>
                      <span className="font-mono font-semibold text-[#00E676] tabular-nums whitespace-nowrap">
                        {p.count} 株
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Total Feed & Total Yields */}
            <div className="rounded-md border border-[#2C3545] bg-[#1E242E] p-4 space-y-4">
              <div>
                <h3 className="text-xs font-semibold text-[#FF4B4B] mb-2">总饲料与肥料消耗</h3>
                {forwardSummary.inputs.length === 0 ? (
                  <p className="text-xs text-[#64748B]">无直接饲料/肥料消耗（纯野生或零肥循环）。</p>
                ) : (
                  <div className="space-y-1.5 text-xs font-mono tabular-nums">
                    {forwardSummary.inputs.map(([matId, amt]) => (
                      <div key={matId} className="flex items-center justify-between">
                        <span className="font-sans text-[#CBD5E1]">
                          {MATERIAL_MAP[matId]?.name || matId}
                        </span>
                        <span className="text-[#FF4B4B]">-{formatRate(amt, matId, timeUnit)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-[#2C3545]">
                <h3 className="text-xs font-semibold text-[#00E676] mb-2">总肉类与副产物产出</h3>
                {forwardSummary.outputs.length === 0 ? (
                  <p className="text-xs text-[#64748B]">暂无产出数据。</p>
                ) : (
                  <div className="space-y-1.5 text-xs font-mono tabular-nums">
                    {forwardSummary.outputs.map(([matId, amt]) => (
                      <div key={matId} className="flex items-center justify-between">
                        <span className="font-sans text-[#CBD5E1]">
                          {MATERIAL_MAP[matId]?.name || matId}
                        </span>
                        <span className="text-[#00E676]">+{formatRate(amt, matId, timeUnit)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* REVERSE RANCHING SOLVER */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 rounded-md border border-[#2C3545] bg-[#1E242E] p-5 space-y-5">
            <h2 className="text-sm font-semibold text-white">设定食物供养目标</h2>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label className="text-[#94A3B8]">目标普通复制人数量</label>
                <span className="font-mono font-bold text-[#00D2FF] tabular-nums">
                  {targetDupes} 名 ({(targetDupes * 1000).toLocaleString('en-US')} kcal/周期)
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={60}
                value={targetDupes}
                onChange={(e) => setTargetDupes(Number(e.target.value))}
                className="w-full accent-[#00D2FF]"
              />
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={targetDupes}
                  onChange={(e) => setTargetDupes(Math.max(1, Number(e.target.value) || 1))}
                  className="w-24 rounded border border-[#2C3545] bg-[#14181F] px-2.5 py-1.5 font-mono text-xs text-white tabular-nums focus:outline-none focus:border-[#00D2FF]"
                />
                <span className="text-[11px] text-[#7B8AA3]">
                  （仿生人消耗能量块，无需计入此项）
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs text-[#94A3B8]">选择主食料理配方</label>
              <div className="space-y-1.5">
                {availableRecipes.map((rec) => {
                  const active = rec.id === effectiveRecipeId;
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => setSelectedRecipeId(rec.id)}
                      className={`w-full text-left px-3 py-2.5 rounded border transition-colors ${
                        active
                          ? 'bg-[#14181F] border-[#00D2FF] text-white'
                          : 'bg-[#14181F]/40 border-[#2C3545] text-[#CBD5E1] hover:border-[#3E4A5F]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold">{rec.name}</span>
                        <span className="font-mono text-[#FFD600]">
                          +{rec.quality} 品质 · {rec.kcalPerUnit} kcal/份
                        </span>
                      </div>
                      <div className="text-[11px] text-[#7B8AA3] mt-0.5">
                        {rec.ingredientsSummary} · {rec.cookedIn}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[#00D2FF] cursor-pointer">
              <input
                type="checkbox"
                checked={reverseAquaticGroomed}
                onChange={(e) => setReverseAquaticGroomed(e.target.checked)}
                className="accent-[#00D2FF]"
              />
              <span>水生生物启用 U60 水生梳理站（满额产卵效率）</span>
            </label>
          </div>

          {/* Reverse Output */}
          <div className="lg:col-span-7 rounded-md border border-[#2C3545] bg-[#1E242E] p-5 space-y-5">
            {reversePlan ? (
              <>
                <div className="flex items-baseline justify-between border-b border-[#2C3545] pb-3">
                  <div>
                    <h2 className="text-base font-bold text-white">
                      逆向推算方案：{reversePlan.recipeName}
                    </h2>
                    <p className="text-xs text-[#8A99B2] mt-0.5">
                      稳定供养 {reversePlan.targetDupes} 名普通复制人（每日需{' '}
                      {reversePlan.totalKcalPerCycle.toLocaleString('en-US')} kcal / 原料肉{' '}
                      {reversePlan.rawMeatKgPerCycle.toFixed(1)} kg/周期）
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded border border-[#2C3545] bg-[#14181F] p-3.5">
                    <div className="text-xs text-[#8A99B2]">所需核心动物</div>
                    <div className="mt-1.5 text-2xl font-mono font-bold text-[#00E676] tabular-nums">
                      {reversePlan.critterCount}
                      <span className="text-xs font-normal text-[#8A99B2] ml-1.5">
                        只 {reversePlan.critterName}
                      </span>
                    </div>
                  </div>
                  <div className="rounded border border-[#2C3545] bg-[#14181F] p-3.5">
                    <div className="text-xs text-[#8A99B2]">标准 96 格畜舍</div>
                    <div className="mt-1.5 text-2xl font-mono font-bold text-[#00D2FF] tabular-nums">
                      {reversePlan.stablesCount96Tile}
                      <span className="text-xs font-normal text-[#8A99B2] ml-1.5">
                        间 (每间 {reversePlan.maxPerStable} 只)
                      </span>
                    </div>
                  </div>
                  <div className="rounded border border-[#2C3545] bg-[#14181F] p-3.5">
                    <div className="text-xs text-[#8A99B2]">每日肉类原料</div>
                    <div className="mt-1.5 text-2xl font-mono font-bold text-white tabular-nums">
                      {reversePlan.rawMeatKgPerCycle.toFixed(1)}
                      <span className="text-xs font-normal text-[#8A99B2] ml-1.5">kg/周期</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between py-2 border-b border-[#2C3545]">
                    <span className="text-[#8A99B2]">饲料供应链需求</span>
                    <span className="font-mono text-white">{reversePlan.feedSummary}</span>
                  </div>

                  {reversePlan.livePlantName && (
                    <div className="flex items-center justify-between py-2 border-b border-[#2C3545]">
                      <span className="text-[#8A99B2]">配套活体啃食植物 ({reversePlan.livePlantName})</span>
                      <span className="font-mono text-[#00E676]">
                        培育 {reversePlan.livePlantDomestic} 株 / 野生 {reversePlan.livePlantWild} 株
                      </span>
                    </div>
                  )}

                  <div className="pt-1">
                    <div className="text-[#8A99B2] mb-2">同步收获的副产物红利</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono tabular-nums">
                      {reversePlan.byproducts.map((bp) => (
                        <div
                          key={bp.materialId}
                          className="flex items-center justify-between px-3 py-2 rounded bg-[#14181F] border border-[#2C3545]"
                        >
                          <span className="font-sans text-[#CBD5E1]">
                            {MATERIAL_MAP[bp.materialId]?.name || bp.materialId}
                          </span>
                          <span className="text-[#00E676]">
                            +{formatRate(bp.amountPerCycle, bp.materialId, timeUnit)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {reversePlan.note && (
                    <p className="text-[11px] text-[#94A3B8] pt-2 leading-relaxed">
                      规划建议：{reversePlan.note}
                    </p>
                  )}
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
