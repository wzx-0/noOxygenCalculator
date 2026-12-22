import { ALL_BUILDING_MAP } from '../../data/activeCatalog';
import { calculateGeyserMetrics, createDefaultGeyserInstance } from '../../data/geysers';
import type {
  BuildingEntry,
  ModuleDomain,
  ProductionModuleTemplate,
  UserCustomModule,
} from '../../types/oni';
import type { WorkbenchAnalysis } from './types';

const DOMAIN_DEFAULT_PREFIX: Record<ModuleDomain, string> = {
  industrial: '新建工业模块',
  ranching: '新建养殖模块',
  farming: '新建种植模块',
  hybrid: '新建混合养种模块',
};

export function createBlankCustomModule(
  domain: ModuleDomain = 'industrial',
  customName?: string,
): UserCustomModule {
  return {
    id: `umod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: customName || DOMAIN_DEFAULT_PREFIX[domain],
    domain,
    notes: '',
    updatedAt: new Date().toISOString(),
    buildings: [],
    critters: [],
    plants: [],
    geysers: [],
    extraBom: [],
    presetFlows: [],
  };
}

export function createCustomModuleFromTemplate(
  tpl: ProductionModuleTemplate,
  nameSuffix = '',
): UserCustomModule {
  const ts = Date.now();
  return {
    id: `umod-${ts}-${Math.random().toString(36).slice(2, 6)}`,
    name: `${tpl.name}${nameSuffix}`,
    domain: tpl.domain,
    notes: `${tpl.description}\n${(tpl.ratioAdvice || []).map((r) => `• ${r}`).join('\n')}`,
    updatedAt: new Date().toISOString(),
    buildings: tpl.buildings.map((b, idx) => ({
      instanceId: `ub-${ts}-${idx}-${b.buildingId}`,
      buildingId: b.buildingId,
      count: b.count,
      uptimePercent: b.uptimePercent,
      supportEnabled: Boolean(b.supportEnabled),
      supportStacks: b.supportStacks || 1,
    })),
    critters: (tpl.critters || []).map((c, idx) => ({
      uid: `uc-${ts}-${idx}-${c.critterId}`,
      critterId: c.critterId,
      dietId: c.dietId,
      count: c.count,
      tameHappy: c.tameHappy ?? true,
      aquaticGroomed: c.aquaticGroomed ?? true,
      happinessBonus: c.happinessBonus,
      eggMode: c.eggMode ?? 'hatch_meat',
      incubationBoost: c.incubationBoost,
      seaquineMilkMode: c.seaquineMilkMode,
      processingOptions: c.processingOptions ? { ...c.processingOptions } : undefined,
      preferredPreyCritterId: c.preferredPreyCritterId,
      extraDiets: c.extraDiets ? c.extraDiets.map((ex) => ({ ...ex })) : undefined,
    })),
    plants: (tpl.plants || []).map((p, idx) => ({
      uid: `up-${ts}-${idx}-${p.plantId}`,
      plantId: p.plantId,
      count: p.count,
      wild: Boolean(p.wild),
      flowerPot: p.flowerPot,
      critterBoost: p.critterBoost,
      farmerTouch: p.farmerTouch,
      mutation: p.mutation,
      preferredPreyCritterId: p.preferredPreyCritterId,
    })),
    geysers: (tpl.defaultGeysers || []).map((g) => {
      const inst = createDefaultGeyserInstance(g.geyserId, g.label, g.geotunerCount || 0);
      return { ...inst, count: Math.max(1, g.count) };
    }),
    extraBom: (tpl.extraBom || []).map((e) => ({ ...e })),
    presetFlows: [],
  };
}

export function duplicateCustomModule(mod: UserCustomModule): UserCustomModule {
  const ts = Date.now();
  return {
    ...mod,
    id: `umod-${ts}-${Math.random().toString(36).slice(2, 6)}`,
    name: `${mod.name} (副本)`,
    updatedAt: new Date().toISOString(),
    buildings: mod.buildings.map((b, i) => ({
      ...b,
      instanceId: `ub-${ts}-${i}`,
      extraRecipes: b.extraRecipes ? b.extraRecipes.map((s) => ({ ...s })) : undefined,
    })),
    critters: mod.critters.map((c, i) => ({
      ...c,
      uid: `uc-${ts}-${i}`,
      processingOptions: c.processingOptions ? { ...c.processingOptions } : undefined,
      extraDiets: c.extraDiets ? c.extraDiets.map((ex) => ({ ...ex })) : undefined,
    })),
    plants: mod.plants.map((p, i) => ({ ...p, uid: `up-${ts}-${i}` })),
    geysers: mod.geysers.map((g, i) => ({ ...g, instanceId: `ug-${ts}-${i}` })),
    extraBom: mod.extraBom.map((e) => ({ ...e })),
    presetFlows: (mod.presetFlows || []).map((pf, i) => ({ ...pf, id: `pf-${ts}-${i}` })),
  };
}

/**
 * Detect whether a module has an open steam source (e.g. Steam Vent, Cool Steam Vent,
 * geotuned boiling water/salt-water geyser, steam boiler, or preset steam input)
 * so adding Steam Turbines should condense steam into 95°C water in the balance.
 */
export function hasOpenSteamSourceInModule(mod: UserCustomModule): boolean {
  for (const g of mod.geysers || []) {
    const m = calculateGeyserMetrics(g);
    if (m?.effectiveOutputs.some((o) => o.materialId === 'steam' && o.amountPerCycle > 0.001)) {
      return true;
    }
  }
  for (const b of mod.buildings || []) {
    if (b.count <= 0) continue;
    const ids = [b.buildingId, ...(b.extraRecipes || []).map((s) => s.buildingId)];
    for (const id of ids) {
      const r = ALL_BUILDING_MAP[id];
      if (r?.outputs.some((o) => o.materialId === 'steam' && o.amountPerCycle > 0.001)) {
        return true;
      }
    }
  }
  for (const pf of mod.presetFlows || []) {
    if (pf.direction === 'input' && pf.materialId === 'steam' && pf.amountPerCycle > 0) {
      return true;
    }
  }
  return false;
}

/**
 * Add or top-up Steam Turbines (open-steam condensing when module produces steam,
 * or closed-loop chamber otherwise) or Thermo Aquatuners into a module
 * based on its coolingAnalysis recommendation without duplicating entries.
 */
export function applyCoolingEquipmentToModule(
  mod: UserCustomModule,
  kind: 'steam_turbine' | 'thermo_aquatuner',
  targetCount: number,
  exactRatioCount?: number,
  preferOpenSteamTurbine?: boolean,
): UserCustomModule {
  const desired = Math.max(1, Math.ceil(targetCount));
  const turbineIds = new Set([
    'steam_turbine_closed_loop',
    'steam_turbine',
    'steam_condenser_cycle',
  ]);
  const useOpenSteam =
    kind === 'steam_turbine' && (preferOpenSteamTurbine ?? hasOpenSteamSourceInModule(mod));

  const matching = mod.buildings.filter((b) =>
    kind === 'steam_turbine' ? turbineIds.has(b.buildingId) : b.buildingId === 'thermo_aquatuner',
  );
  const currentTotal = matching.reduce((s, b) => s + Math.max(0, b.count), 0);
  if (desired <= currentTotal) return mod;

  const delta = desired - currentTotal;
  const dutyPct =
    exactRatioCount && exactRatioCount > 0
      ? Math.max(5, Math.min(100, Math.round((exactRatioCount / desired) * 100)))
      : kind === 'steam_turbine'
        ? 100
        : 50;

  if (matching.length > 0) {
    const preferred =
      (kind === 'steam_turbine'
        ? useOpenSteam
          ? matching.find(
              (b) => b.buildingId === 'steam_turbine' || b.buildingId === 'steam_condenser_cycle',
            )
          : matching.find((b) => b.buildingId === 'steam_turbine_closed_loop')
        : matching[0]) || matching[0];
    return {
      ...mod,
      updatedAt: new Date().toISOString(),
      buildings: mod.buildings.map((b) =>
        b.instanceId === preferred.instanceId ? { ...b, count: b.count + delta } : b,
      ),
    };
  }

  const buildingId =
    kind === 'steam_turbine'
      ? useOpenSteam
        ? 'steam_turbine'
        : 'steam_turbine_closed_loop'
      : 'thermo_aquatuner';
  const newEntry: BuildingEntry = {
    instanceId: `ub-cool-${Date.now()}-${kind}-${Math.random().toString(36).slice(2, 5)}`,
    buildingId,
    count: desired,
    uptimePercent: dutyPct,
    autoDutyFromFlow: useOpenSteam,
    ...(useOpenSteam ? { autoDutyBasis: 'supply' as const, autoDutyMaterialId: 'steam' } : {}),
    supportEnabled: false,
    supportStacks: 1,
  };

  return {
    ...mod,
    updatedAt: new Date().toISOString(),
    buildings: [...mod.buildings, newEntry],
  };
}

/** Build BuildingEntry list for all missing/underpowered logistics channels so user can 1-click add them */
export function buildMissingLogisticsEntries(analysis: WorkbenchAnalysis): BuildingEntry[] {
  const ts = Date.now();
  const entries: BuildingEntry[] = [];
  for (const ch of analysis.logistics.channels) {
    if (ch.missingCount <= 0) continue;
    const r = ALL_BUILDING_MAP[ch.recommendedBuildingId];
    if (!r) continue;
    entries.push({
      instanceId: `ub-log-${ts}-${ch.id}-${Math.random().toString(36).slice(2, 5)}`,
      buildingId: r.id,
      count: ch.missingCount,
      uptimePercent: Math.max(
        5,
        Math.min(100, Math.round(ch.estimatedDutyPct || r.defaultUptime * 100)),
      ),
      autoDutyFromFlow: true,
      supportEnabled: false,
      supportStacks: 1,
    });
  }
  return entries;
}

export function getCustomModuleUnitCount(mod: UserCustomModule): number {
  return (
    mod.buildings.length +
    mod.critters.length +
    mod.plants.length +
    mod.geysers.length
  );
}

export function getCustomModuleNodeCountMap(mod: UserCustomModule): Map<string, number> {
  const m = new Map<string, number>();
  for (const b of mod.buildings) {
    const nid = `bld:${b.buildingId}`;
    m.set(nid, (m.get(nid) || 0) + b.count);
  }
  for (const c of mod.critters) {
    const nid = `crt:${c.critterId}`;
    m.set(nid, (m.get(nid) || 0) + c.count);
  }
  for (const p of mod.plants) {
    const nid = `plt:${p.plantId}`;
    m.set(nid, (m.get(nid) || 0) + p.count);
  }
  for (const g of mod.geysers) {
    const nid = `gey:${g.geyserId}`;
    m.set(nid, (m.get(nid) || 0) + g.count);
  }
  return m;
}
