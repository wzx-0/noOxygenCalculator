import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bug,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  FolderPlus,
  GitMerge,
  Plus,
  Sprout,
  Trash2,
  Utensils,
} from 'lucide-react';
import { ALL_MATERIAL_MAP as MATERIAL_MAP } from '../../data/activeCatalog';
import { CRITTERS, CRITTER_MAP, FOOD_RECIPES } from '../../data/critters';
import { WIKI_PLANTS, WIKI_PLANT_MAP } from '../../data/wikiGraph';
import type {
  DlcId,
  IncubationBoostMode,
  PlantCritterBoost,
  PlantEntry,
  RanchEntry,
  ResolvedEggOutputMode,
  SeaquineMilkMode,
  TimeUnit,
} from '../../types/oni';
import {
  applyCritterByproductProcessing,
  computeCritterEggAndSpaceMetrics,
  computeCritterMetabolismMult,
  computeReverseRanchPlan,
  formatRate,
} from '../../utils/calculations';
import {
  HAPPINESS_BONUS_OPTIONS,
  getEggModeShortLabel,
  getSeaquineMilkModeLabel,
} from '../../utils/critterLifecycle';
import { getCritterDisplay, getPlantDisplay } from '../../utils/entityDisplay';
import {
  buildCritterPickerOptions,
  buildPlantPickerOptions,
} from '../../utils/entityPickerOptions';
import {
  PLANT_CRITTER_BOOST_OPTIONS,
  computePlantEffectiveRates,
} from '../../utils/plantGrowth';
import { EntityIcon } from '../EntityIcon';
import { EntityPicker } from '../EntityPicker';
import { NumericInput } from '../NumericInput';
import { ResponsiveSelect } from '../ResponsiveSelect';

interface MobileRanchingViewProps {
  enabledDlcs: DlcId[];
  timeUnit: TimeUnit;
  ranches: RanchEntry[];
  onChangeRanches: (next: RanchEntry[]) => void;
  plants: PlantEntry[];
  onChangePlants: (next: PlantEntry[]) => void;
  activeMapName: string;
  ledgerRanchCount: number;
  ledgerPlantCount: number;
  onMergeDraftToLedger: (
    draftRanches: RanchEntry[],
    draftPlants: PlantEntry[],
  ) => {
    ranchesAdded: number;
    ranchesUpdated: number;
    plantsAdded: number;
    plantsUpdated: number;
  };
  onLoadDraftFromLedger: () => { ranchCount: number; plantCount: number };
  onJumpToLedger: () => void;
  activeCustomModuleName: string;
  onPushRanchToCurrentModule: (ranches: RanchEntry[], plants: PlantEntry[]) => string | null;
  onJumpToWorkbench: () => void;
}

export const MobileRanchingView: React.FC<MobileRanchingViewProps> = ({
  enabledDlcs,
  timeUnit,
  ranches,
  onChangeRanches,
  plants,
  onChangePlants,
  activeMapName,
  ledgerRanchCount,
  ledgerPlantCount,
  onMergeDraftToLedger,
  onLoadDraftFromLedger,
  onJumpToLedger,
  activeCustomModuleName,
  onPushRanchToCurrentModule,
  onJumpToWorkbench,
}) => {
  const [subTab, setSubTab] = useState<'critters' | 'plants' | 'summary'>('critters');
  const [selectedCritterId, setSelectedCritterId] = useState('stone_hatch');
  const [selectedPlantId, setSelectedPlantId] = useState('plant_clampum');
  const [expandedAdv, setExpandedAdv] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<{ text: string; action?: 'ledger' | 'workbench' } | null>(
    null,
  );

  // Reverse food calculator state
  const [targetDupes, setTargetDupes] = useState(12);
  const [selectedRecipeId, setSelectedRecipeId] = useState('barbeque');

  const availableCritters = useMemo(
    () => CRITTERS.filter((c) => enabledDlcs.includes(c.dlc)),
    [enabledDlcs],
  );
  const availablePlants = useMemo(
    () => WIKI_PLANTS.filter((p) => enabledDlcs.includes(p.dlc)),
    [enabledDlcs],
  );
  const availableRecipes = useMemo(
    () => FOOD_RECIPES.filter((r) => enabledDlcs.includes(r.dlc)),
    [enabledDlcs],
  );

  const critterOptions = useMemo(
    () => buildCritterPickerOptions(availableCritters),
    [availableCritters],
  );
  const plantOptions = useMemo(
    () => buildPlantPickerOptions(availablePlants),
    [availablePlants],
  );

  const effectiveCritterId = availableCritters.some((c) => c.id === selectedCritterId)
    ? selectedCritterId
    : availableCritters[0]?.id || 'stone_hatch';
  const effectivePlantId = availablePlants.some((p) => p.id === selectedPlantId)
    ? selectedPlantId
    : availablePlants[0]?.id || 'plant_mealwood';
  const effectiveRecipeId = availableRecipes.some((r) => r.id === selectedRecipeId)
    ? selectedRecipeId
    : availableRecipes[0]?.id || 'barbeque';

  // Aggregate combined net material IO across draft ranches + draft plants
  const summary = useMemo(() => {
    const netMap = new Map<string, number>();
    let totalCritters = 0;
    let totalTiles = 0;
    let totalEggs = 0;

    for (const r of ranches) {
      const spec = CRITTER_MAP[r.critterId];
      if (!spec || r.count <= 0) continue;
      totalCritters += r.count;
      totalTiles += r.count * spec.tilesPerCritter;
      const diet = spec.diets.find((d) => d.id === r.dietId) || spec.diets[0];
      const mult = computeCritterMetabolismMult(spec.isAquatic, r.tameHappy, r.aquaticGroomed);
      const metrics = computeCritterEggAndSpaceMetrics(
        spec,
        r.count,
        r.tameHappy,
        r.aquaticGroomed,
        r.eggMode,
        r.incubationBoost,
        r.seaquineMilkMode,
        r.happinessBonus,
      );
      totalEggs += metrics.totalEggsPerCycle;

      if (diet?.input) {
        const consumed = diet.input.amountPerCycle * mult * r.count;
        netMap.set(diet.input.materialId, (netMap.get(diet.input.materialId) || 0) - consumed);
      }

      const rawOutputs: Array<{ materialId: string; amountPerCycle: number; sourceTag: string }> = [];
      for (const out of diet?.outputs || []) {
        rawOutputs.push({
          materialId: out.materialId,
          amountPerCycle: out.amountPerCycle * mult * r.count,
          sourceTag: spec.name,
        });
      }
      for (const sh of spec.shearingOutputs || []) {
        if (r.tameHappy) {
          rawOutputs.push({
            materialId: sh.materialId,
            amountPerCycle: sh.amountPerCycle * r.count,
            sourceTag: `${spec.name}修剪`,
          });
        }
      }
      if (metrics.meatKgPerCycle > 0) {
        rawOutputs.push({
          materialId: spec.meatType,
          amountPerCycle: metrics.meatKgPerCycle,
          sourceTag: `${spec.name}产肉`,
        });
      }
      if (metrics.rawEggKgPerCycle > 0) {
        rawOutputs.push({
          materialId: 'raw_egg',
          amountPerCycle: metrics.rawEggKgPerCycle,
          sourceTag: `${spec.name}打蛋`,
        });
      }
      if (metrics.eggShellKgPerCycle > 0) {
        rawOutputs.push({
          materialId: 'egg_shell',
          amountPerCycle: metrics.eggShellKgPerCycle,
          sourceTag: `${spec.name}蛋壳`,
        });
      }

      const processed = applyCritterByproductProcessing(rawOutputs, r.processingOptions);
      for (const ex of processed.extraInputs) {
        netMap.set(ex.materialId, (netMap.get(ex.materialId) || 0) - ex.amountPerCycle);
      }
      for (const fo of processed.finalOutputs) {
        netMap.set(fo.materialId, (netMap.get(fo.materialId) || 0) + fo.amountPerCycle);
      }
    }

    let totalPlants = 0;
    for (const p of plants) {
      const spec = WIKI_PLANT_MAP[p.plantId];
      if (!spec || p.count <= 0) continue;
      totalPlants += p.count;
      const rates = computePlantEffectiveRates(spec, p);
      for (const inp of rates.inputs) {
        netMap.set(inp.materialId, (netMap.get(inp.materialId) || 0) - inp.amountPerCycle);
      }
      for (const out of rates.outputs) {
        netMap.set(out.materialId, (netMap.get(out.materialId) || 0) + out.amountPerCycle);
      }
    }

    const rows = Array.from(netMap.entries())
      .filter(([, v]) => Math.abs(v) > 0.001)
      .map(([materialId, net]) => ({ materialId, net }))
      .sort((a, b) => a.net - b.net);

    return {
      totalCritters,
      totalTiles,
      totalStables96: Math.ceil(totalTiles / 96),
      totalEggs,
      totalPlants,
      deficits: rows.filter((x) => x.net < 0),
      surpluses: rows.filter((x) => x.net > 0).reverse(),
    };
  }, [ranches, plants]);

  const reversePlan = useMemo(
    () => computeReverseRanchPlan(targetDupes, effectiveRecipeId, true),
    [targetDupes, effectiveRecipeId],
  );

  // Plant suppliers lookup by output materialId for one-tap pairing
  const plantsByOutput = useMemo(() => {
    const map = new Map<string, Array<{ plantId: string; perPlant: number }>>();
    for (const p of availablePlants) {
      for (const o of p.outputs) {
        if (o.amountPerCycle <= 0) continue;
        const arr = map.get(o.materialId) || [];
        arr.push({ plantId: p.id, perPlant: o.amountPerCycle });
        map.set(o.materialId, arr);
      }
    }
    return map;
  }, [availablePlants]);

  const flash = (text: string, action?: 'ledger' | 'workbench') => {
    setToast({ text, action });
    window.setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 3200);
  };

  const handleAddCritter = () => {
    const spec = CRITTER_MAP[effectiveCritterId];
    if (!spec) return;
    const fresh: RanchEntry = {
      instanceId: `mr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      critterId: spec.id,
      dietId: spec.diets[0]?.id || '',
      count: Math.max(1, Math.min(8, Math.floor(96 / (spec.tilesPerCritter || 12)))),
      tameHappy: true,
      aquaticGroomed: spec.isAquatic,
      plantMode: 'domestic',
      eggMode: 'hatch_meat',
      seaquineMilkMode: spec.id === 'seaquine' ? 'sustain_milk' : undefined,
    };
    onChangeRanches([fresh, ...ranches]);
  };

  const handleAddPlant = () => {
    const spec = WIKI_PLANT_MAP[effectivePlantId];
    if (!spec) return;
    const fresh: PlantEntry = {
      instanceId: `mp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      plantId: spec.id,
      count: 4,
      wild: false,
    };
    onChangePlants([fresh, ...plants]);
  };

  const handlePairPlant = (plantId: string, count: number, wild: boolean) => {
    const existing = plants.find((p) => p.plantId === plantId && p.wild === wild);
    if (existing) {
      onChangePlants(
        plants.map((p) =>
          p.instanceId === existing.instanceId ? { ...p, count: Math.max(p.count, count) } : p,
        ),
      );
    } else {
      onChangePlants([
        {
          instanceId: `mp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          plantId,
          count,
          wild,
        },
        ...plants,
      ]);
    }
    flash(`已配齐 ${count} 株${WIKI_PLANT_MAP[plantId]?.name || plantId}`);
  };

  return (
    <div className="space-y-3 pb-4">
      {/* Draft Isolation Action Bar */}
      <section className="rounded-xl border border-oni-border bg-oni-surface p-3 space-y-2.5">
        <div className="text-xs text-oni-text-muted leading-relaxed">
          独立草稿区（不影响总账）· 总账现有 {ledgerRanchCount} 动物 / {ledgerPlantCount} 植物
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => {
              const res = onMergeDraftToLedger(ranches, plants);
              flash(
                `已合并入「${activeMapName}」(+${res.ranchesAdded}动物 / +${res.plantsAdded}植物)`,
                'ledger',
              );
            }}
            className="min-h-[40px] rounded-lg bg-oni-bio text-oni-on-accent text-xs font-semibold flex items-center justify-center gap-1 px-2"
          >
            <GitMerge className="w-3.5 h-3.5 shrink-0" />
            并入总账
          </button>
          <button
            type="button"
            onClick={() => {
              const name = onPushRanchToCurrentModule(ranches, plants);
              if (name) flash(`已推入模块「${name}」`, 'workbench');
            }}
            title={activeCustomModuleName}
            className="min-h-[40px] rounded-lg border border-oni-oxygen/50 bg-oni-oxygen/10 text-oni-oxygen text-xs font-semibold flex items-center justify-center gap-1 px-2"
          >
            <FolderPlus className="w-3.5 h-3.5 shrink-0" />
            推入模块
          </button>
          <button
            type="button"
            onClick={() => {
              const res = onLoadDraftFromLedger();
              flash(`已从总账载入 ${res.ranchCount} 动物 / ${res.plantCount} 植物`);
            }}
            className="min-h-[40px] rounded-lg border border-oni-border bg-oni-bg text-oni-text-strong text-xs font-semibold flex items-center justify-center gap-1 px-2"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            载入总账
          </button>
        </div>
      </section>

      {toast && (
        <div className="rounded-lg border border-oni-bio/40 bg-oni-bio/10 px-3 py-2 text-xs font-medium text-oni-bio flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 min-w-0 truncate">
            <Check className="w-4 h-4 shrink-0" />
            {toast.text}
          </span>
          {toast.action && (
            <button
              type="button"
              onClick={toast.action === 'ledger' ? onJumpToLedger : onJumpToWorkbench}
              className="shrink-0 underline font-semibold"
            >
              前往查看
            </button>
          )}
        </div>
      )}

      {/* 3-Segment Tabs */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl border border-oni-border bg-oni-surface">
        {[
          { id: 'critters' as const, label: `养殖 (${ranches.length})` },
          { id: 'plants' as const, label: `种植 (${plants.length})` },
          { id: 'summary' as const, label: '收支/食谱' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
              subTab === t.id ? 'bg-oni-bio text-oni-on-accent' : 'text-oni-text-muted'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Critters */}
      {subTab === 'critters' && (
        <div className="space-y-3">
          <div className="rounded-xl border border-oni-border bg-oni-surface p-3 flex items-center gap-2">
            <EntityPicker
              mode="mobile"
              options={critterOptions}
              value={effectiveCritterId}
              onChange={setSelectedCritterId}
              title="选择养殖小动物"
              searchPlaceholder="搜哈奇、海马、毛鳞壁虎、发光虫..."
              className="flex-1 min-w-0"
            />
            <button
              type="button"
              onClick={handleAddCritter}
              className="min-h-[44px] px-3.5 rounded-lg bg-oni-bio text-oni-on-accent text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1"
            >
              <Plus className="w-4 h-4" />
              加动物
            </button>
          </div>

          {ranches.length === 0 ? (
            <div className="rounded-xl border border-dashed border-oni-border bg-oni-surface p-6 text-center text-xs text-oni-text-subtle">
              暂无养殖小动物，可从上方选择添加。
            </div>
          ) : (
            <div className="space-y-2.5">
              {ranches.map((r) => {
                const spec = CRITTER_MAP[r.critterId];
                if (!spec) return null;
                const disp = getCritterDisplay(spec);
                const diet = spec.diets.find((d) => d.id === r.dietId) || spec.diets[0];
                const mult = computeCritterMetabolismMult(
                  spec.isAquatic,
                  r.tameHappy,
                  r.aquaticGroomed,
                );
                const metrics = computeCritterEggAndSpaceMetrics(
                  spec,
                  r.count,
                  r.tameHappy,
                  r.aquaticGroomed,
                  r.eggMode,
                  r.incubationBoost,
                  r.seaquineMilkMode,
                  r.happinessBonus,
                );
                const advOpen = Boolean(expandedAdv[r.instanceId]);
                const patchR = (patch: Partial<RanchEntry>) =>
                  onChangeRanches(
                    ranches.map((x) => (x.instanceId === r.instanceId ? { ...x, ...patch } : x)),
                  );

                // Pairing suggestion
                const feedMatId = diet?.input?.materialId;
                const feedNeed = diet?.input ? diet.input.amountPerCycle * mult * r.count : 0;
                const supplier = feedMatId ? plantsByOutput.get(feedMatId)?.[0] : undefined;

                return (
                  <div
                    key={r.instanceId}
                    className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <EntityIcon
                        category="critter"
                        entityId={r.critterId}
                        iconKey={spec.iconKey}
                        name={disp.name}
                        accentColor={disp.dlcColor}
                        size={48}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-oni-text-strong">{disp.name}</div>
                        <div className="text-xs text-oni-text-subtle mt-0.5 tabular-nums">
                          {spec.tilesPerCritter}格/只 · 共 {r.count * spec.tilesPerCritter} 格 · {metrics.totalEggsPerCycle.toFixed(2)} 蛋/周期
                        </div>
                      </div>
                      <NumericInput
                        min={1}
                        max={200}
                        defaultValue={1}
                        value={r.count}
                        onChange={(val) => patchR({ count: val })}
                        ariaLabel={`${disp.name}只数`}
                        className="w-14 h-9 rounded-lg border border-oni-border bg-oni-bg px-2 font-mono text-sm font-bold text-center text-oni-text-strong tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onChangeRanches(ranches.filter((x) => x.instanceId !== r.instanceId))
                        }
                        aria-label={`移除${disp.name}`}
                        className="p-2 text-oni-text-subtle active:text-oni-heat"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <ResponsiveSelect
                      mode="mobile"
                      title={`${disp.name} 食谱路线`}
                      value={r.dietId}
                      options={spec.diets.map((d) => ({ value: d.id, label: d.label }))}
                      onChange={(v) => patchR({ dietId: v })}
                      className="w-full"
                    />

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => patchR({ tameHappy: !r.tameHappy })}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                          r.tameHappy
                            ? 'border-oni-bio bg-oni-bio/12 text-oni-bio'
                            : 'border-oni-border bg-oni-bg text-oni-text-muted'
                        }`}
                      >
                        {r.tameHappy ? '驯化快乐' : '野生'}
                      </button>
                      {spec.isAquatic && (
                        <button
                          type="button"
                          onClick={() => patchR({ aquaticGroomed: !r.aquaticGroomed })}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                            r.aquaticGroomed
                              ? 'border-oni-oxygen bg-oni-oxygen/12 text-oni-oxygen'
                              : 'border-oni-border bg-oni-bg text-oni-text-muted'
                          }`}
                        >
                          水生梳理
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedAdv((prev) => ({
                            ...prev,
                            [r.instanceId]: !prev[r.instanceId],
                          }))
                        }
                        className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-oni-border bg-oni-bg text-xs text-oni-text-muted"
                      >
                        {advOpen ? '收起参数' : '幸福/蛋处理'}
                        {advOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    {advOpen && (
                      <div className="space-y-2 pt-2 border-t border-oni-border/60">
                        <ResponsiveSelect
                          mode="mobile"
                          title="幸福度加成"
                          value={String(r.happinessBonus ?? 0)}
                          options={HAPPINESS_BONUS_OPTIONS.map((o) => ({
                            value: String(o.bonus),
                            label: o.label,
                          }))}
                          onChange={(v) => patchR({ happinessBonus: Number(v) })}
                          className="w-full"
                        />
                        <ResponsiveSelect
                          mode="mobile"
                          title="蛋处理模式"
                          value={metrics.eggMode}
                          options={(
                            [
                              'hatch_drown',
                              'hatch_starve',
                              'bin_heat_omelette',
                              'crack_grill_omelette',
                            ] as ResolvedEggOutputMode[]
                          ).map((m) => ({ value: m, label: getEggModeShortLabel(m) }))}
                          onChange={(v) => patchR({ eggMode: v as ResolvedEggOutputMode })}
                          className="w-full"
                        />
                        <ResponsiveSelect
                          mode="mobile"
                          title="孵化加速"
                          value={r.incubationBoost || 'natural'}
                          options={[
                            { value: 'natural', label: '自然孵化 (1×)' },
                            { value: 'cuddle_pip', label: '毛绒树鼠 (2×)' },
                            { value: 'incubator_lullaby', label: '通电孵化器 (5×)' },
                          ]}
                          onChange={(v) => patchR({ incubationBoost: v as IncubationBoostMode })}
                          className="w-full"
                        />
                        {spec.id === 'seaquine' && (
                          <ResponsiveSelect
                            mode="mobile"
                            title="海马抽卵浆"
                            value={r.seaquineMilkMode || 'sustain_milk'}
                            options={(['none', 'sustain_milk', 'full_milk'] as SeaquineMilkMode[]).map(
                              (m) => ({ value: m, label: getSeaquineMilkModeLabel(m) }),
                            )}
                            onChange={(v) => patchR({ seaquineMilkMode: v as SeaquineMilkMode })}
                            className="w-full"
                          />
                        )}
                      </div>
                    )}

                    {/* One-Tap Companion Plant Pairing */}
                    {supplier && feedNeed > 0 && (
                      <div className="rounded-lg border border-oni-border bg-oni-bg p-2.5 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-semibold text-oni-teal truncate">
                            配套种植：{WIKI_PLANT_MAP[supplier.plantId]?.name}
                          </div>
                          <div className="text-oni-text-subtle tabular-nums">
                            需 {formatRate(feedNeed, feedMatId || 'water', timeUnit)}（约 {Math.ceil(feedNeed / supplier.perPlant)} 株培育）
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handlePairPlant(
                              supplier.plantId,
                              Math.max(1, Math.ceil(feedNeed / supplier.perPlant)),
                              false,
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-oni-teal/15 text-oni-teal font-semibold shrink-0"
                        >
                          + 配齐
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Plants */}
      {subTab === 'plants' && (
        <div className="space-y-3">
          <div className="rounded-xl border border-oni-border bg-oni-surface p-3 flex items-center gap-2">
            <EntityPicker
              mode="mobile"
              options={plantOptions}
              value={effectivePlantId}
              onChange={setSelectedPlantId}
              title="选择种植植物"
              searchPlaceholder="搜巨钳蚌、冰霜小麦、乔木树、胡椒藤..."
              className="flex-1 min-w-0"
            />
            <button
              type="button"
              onClick={handleAddPlant}
              className="min-h-[44px] px-3.5 rounded-lg bg-oni-oxygen text-oni-on-accent text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1"
            >
              <Plus className="w-4 h-4" />
              加植物
            </button>
          </div>

          {plants.length === 0 ? (
            <div className="rounded-xl border border-dashed border-oni-border bg-oni-surface p-6 text-center text-xs text-oni-text-subtle">
              暂无种植植物，可从上方添加或在动物卡片里点击「+ 配齐」。
            </div>
          ) : (
            <div className="space-y-2.5">
              {plants.map((p) => {
                const spec = WIKI_PLANT_MAP[p.plantId];
                if (!spec) return null;
                const disp = getPlantDisplay(spec);
                const rates = computePlantEffectiveRates(spec, p);
                const patchP = (patch: Partial<PlantEntry>) =>
                  onChangePlants(
                    plants.map((x) => (x.instanceId === p.instanceId ? { ...x, ...patch } : x)),
                  );
                return (
                  <div
                    key={p.instanceId}
                    className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <EntityIcon
                        category="plant"
                        entityId={p.plantId}
                        iconKey={spec.iconKey}
                        name={disp.name}
                        accentColor={disp.dlcColor}
                        size={44}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-oni-text-strong">{disp.name}</div>
                        <div className="text-xs text-oni-text-subtle mt-0.5">{disp.purpose}</div>
                      </div>
                      <NumericInput
                        min={1}
                        max={500}
                        defaultValue={1}
                        value={p.count}
                        onChange={(val) => patchP({ count: val })}
                        ariaLabel={`${disp.name}株数`}
                        className="w-14 h-9 rounded-lg border border-oni-border bg-oni-bg px-2 font-mono text-sm font-bold text-center text-oni-text-strong tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onChangePlants(plants.filter((x) => x.instanceId !== p.instanceId))
                        }
                        aria-label={`移除${disp.name}`}
                        className="p-2 text-oni-text-subtle active:text-oni-heat"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {!rates.wildOnly && (
                        <div className="inline-flex rounded-lg border border-oni-border bg-oni-bg p-0.5 text-xs">
                          <button
                            type="button"
                            onClick={() => patchP({ wild: false, flowerPot: false })}
                            className={`px-2.5 py-1 rounded-md font-medium ${
                              !rates.effectiveWild && !rates.effectiveFlowerPot
                                ? 'bg-oni-bio/20 text-oni-bio'
                                : 'text-oni-text-muted'
                            }`}
                          >
                            培育
                          </button>
                          {rates.canFlowerPot && (
                            <button
                              type="button"
                              onClick={() => patchP({ wild: false, flowerPot: true })}
                              className={`px-2.5 py-1 rounded-md font-medium ${
                                rates.effectiveFlowerPot
                                  ? 'bg-oni-teal/20 text-oni-teal'
                                  : 'text-oni-text-muted'
                              }`}
                            >
                              花盆白嫖
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              patchP({ wild: true, flowerPot: false, farmerTouch: false })
                            }
                            className={`px-2.5 py-1 rounded-md font-medium ${
                              rates.effectiveWild
                                ? 'bg-oni-oxygen/20 text-oni-oxygen'
                                : 'text-oni-text-muted'
                            }`}
                          >
                            野生25%
                          </button>
                        </div>
                      )}
                      {!rates.effectiveWild && (
                        <button
                          type="button"
                          onClick={() => patchP({ farmerTouch: !rates.effectiveFarmerTouch })}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium ${
                            rates.effectiveFarmerTouch
                              ? 'border-oni-power bg-oni-power/12 text-oni-power'
                              : 'border-oni-border bg-oni-bg text-oni-text-muted'
                          }`}
                        >
                          微肥+100%
                        </button>
                      )}
                    </div>

                    <ResponsiveSelect
                      mode="mobile"
                      title="授粉加速"
                      value={rates.critterBoost}
                      options={PLANT_CRITTER_BOOST_OPTIONS.map((o) => ({
                        value: o.id,
                        label: o.shortLabel,
                      }))}
                      onChange={(v) => patchP({ critterBoost: v as PlantCritterBoost })}
                      className="w-full"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Net IO + Reverse Food Recipe Calculator */}
      {subTab === 'summary' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-oni-border bg-oni-surface p-3">
              <div className="text-xs text-oni-text-subtle flex items-center gap-1">
                <Bug className="w-3.5 h-3.5 text-oni-bio" />
                养殖规模
              </div>
              <div className="text-lg font-mono font-bold text-oni-text-strong tabular-nums mt-1">
                {summary.totalCritters} 只
              </div>
              <div className="text-xs text-oni-text-subtle tabular-nums">
                {summary.totalTiles} 格 ({summary.totalStables96} 间)
              </div>
            </div>
            <div className="rounded-xl border border-oni-border bg-oni-surface p-3">
              <div className="text-xs text-oni-text-subtle flex items-center gap-1">
                <Sprout className="w-3.5 h-3.5 text-oni-teal" />
                种植规模 / 产蛋
              </div>
              <div className="text-lg font-mono font-bold text-oni-text-strong tabular-nums mt-1">
                {summary.totalPlants} 株
              </div>
              <div className="text-xs text-oni-text-subtle tabular-nums">
                总产蛋 {summary.totalEggs.toFixed(2)} 枚/周期
              </div>
            </div>
          </div>

          <section className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-2.5">
            <h3 className="text-sm font-bold text-oni-heat">种养净消耗</h3>
            {summary.deficits.length === 0 ? (
              <div className="text-xs text-oni-text-subtle">暂无净消耗</div>
            ) : (
              <div className="divide-y divide-oni-border/60">
                {summary.deficits.map((row) => (
                  <div key={row.materialId} className="py-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <EntityIcon
                        category="material"
                        entityId={row.materialId}
                        iconKey={MATERIAL_MAP[row.materialId]?.iconKey}
                        name={MATERIAL_MAP[row.materialId]?.name || row.materialId}
                        size={28}
                      />
                      <span className="text-sm text-oni-text-strong truncate">
                        {MATERIAL_MAP[row.materialId]?.name || row.materialId}
                      </span>
                    </div>
                    <span className="text-sm font-mono font-bold text-oni-heat tabular-nums shrink-0">
                      -{formatRate(Math.abs(row.net), row.materialId, timeUnit)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-2.5">
            <h3 className="text-sm font-bold text-oni-bio">种养净产出</h3>
            {summary.surpluses.length === 0 ? (
              <div className="text-xs text-oni-text-subtle">暂无净产出</div>
            ) : (
              <div className="divide-y divide-oni-border/60">
                {summary.surpluses.map((row) => (
                  <div key={row.materialId} className="py-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <EntityIcon
                        category="material"
                        entityId={row.materialId}
                        iconKey={MATERIAL_MAP[row.materialId]?.iconKey}
                        name={MATERIAL_MAP[row.materialId]?.name || row.materialId}
                        size={28}
                      />
                      <span className="text-sm text-oni-text-strong truncate">
                        {MATERIAL_MAP[row.materialId]?.name || row.materialId}
                      </span>
                    </div>
                    <span className="text-sm font-mono font-bold text-oni-bio tabular-nums shrink-0">
                      +{formatRate(row.net, row.materialId, timeUnit)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Reverse Duplicant Food Calculator */}
          <section className="rounded-xl border border-oni-border bg-oni-surface p-3.5 space-y-3">
            <h3 className="text-sm font-bold text-oni-text-strong flex items-center gap-1.5">
              <Utensils className="w-4 h-4 text-oni-power" />
              按人口反推肉蛋养殖数
            </h3>

            <div className="grid grid-cols-12 gap-2 items-center">
              <label className="col-span-5 flex items-center justify-between gap-2 rounded-lg border border-oni-border bg-oni-bg px-2.5 py-2 text-xs">
                <span className="text-oni-text-muted">人数</span>
                <NumericInput
                  min={1}
                  max={200}
                  defaultValue={12}
                  value={targetDupes}
                  onChange={setTargetDupes}
                  ariaLabel="目标复制人数量"
                  className="w-12 text-right font-mono text-sm font-bold text-oni-text-strong bg-transparent focus:outline-none tabular-nums"
                />
              </label>
              <div className="col-span-7">
                <ResponsiveSelect
                  mode="mobile"
                  title="选择目标菜谱"
                  value={effectiveRecipeId}
                  options={availableRecipes.map((rec) => ({
                    value: rec.id,
                    label: `${rec.name} (+${rec.quality})`,
                    description: `${rec.kcalPerUnit} kcal · ${rec.cookedIn}`,
                  }))}
                  onChange={setSelectedRecipeId}
                  className="w-full"
                />
              </div>
            </div>

            {reversePlan && (
              <div className="rounded-lg border border-oni-border bg-oni-bg p-3 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-oni-text-muted">推荐动物</span>
                  <span className="font-bold text-oni-text-strong">
                    {reversePlan.critterName} × {reversePlan.critterCount} 只
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-oni-text-muted">需畜舍规模</span>
                  <span className="font-mono font-semibold text-oni-oxygen tabular-nums">
                    {reversePlan.stablesCount96Tile} 间标准 96 格畜舍
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-oni-text-muted">日需生肉/蛋</span>
                  <span className="font-mono font-semibold text-oni-bio tabular-nums">
                    {reversePlan.rawMeatKgPerCycle.toFixed(2)} kg/周期
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const recipe = availableRecipes.find((rec) => rec.id === effectiveRecipeId);
                    const spec =
                      (recipe ? CRITTER_MAP[recipe.recommendedCritterId] : undefined) ||
                      CRITTERS.find((c) => c.name === reversePlan.critterName);
                    if (!spec) return;
                    const fresh: RanchEntry = {
                      instanceId: `mr-rev-${Date.now()}`,
                      critterId: spec.id,
                      dietId: spec.diets[0]?.id || '',
                      count: reversePlan.critterCount,
                      tameHappy: true,
                      aquaticGroomed: spec.isAquatic,
                      plantMode: 'domestic',
                      eggMode: reversePlan.eggMode,
                    };
                    onChangeRanches([fresh, ...ranches]);
                    setSubTab('critters');
                    flash(`已按 ${targetDupes} 人食谱加入 ${spec.name} × ${reversePlan.critterCount}`);
                  }}
                  className="w-full mt-2 min-h-[38px] rounded-lg bg-oni-bio/15 text-oni-bio font-semibold flex items-center justify-center gap-1"
                >
                  加入养殖清单
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
