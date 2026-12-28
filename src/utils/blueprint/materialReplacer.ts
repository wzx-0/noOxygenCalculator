import {
  isMaterialAllowedForCategory,
  patchBuildingSlotMaterial,
  resolveBuildingConstruction,
  resolveConduitConstruction,
  resolveEffectivePrimaryMaterialId,
  resolveEffectiveSlotMaterialId,
} from '../../data/blueprintConstruction';
import type {
  BlueprintBuildingDef,
  BlueprintDocument,
  ConduitLayerType,
  OniBuildMaterialCategory,
} from '../../types/blueprint';
import type { MaterialItem } from '../../types/oni';
import { ALL_CONDUIT_LAYERS, getEffectiveDimensions } from './geometry';

export interface BlueprintMaterialUsageRow {
  materialId: string;
  name: string;
  massKg: number;
  buildingCount: number;
  conduitCount: number;
  backwallCount: number;
  /** Categories using this material (helps decide which target materials are compatible) */
  categories: OniBuildMaterialCategory[];
  /** Per-building-def breakdown for BlueprintsV2-style Advanced Material Overrides */
  byDef: Array<{
    defId: string;
    defName: string;
    count: number;
    massKg: number;
    category: OniBuildMaterialCategory;
  }>;
}

export interface BlueprintBuildingListRow {
  defId: string;
  name: string;
  count: number;
  width: number;
  height: number;
  category: string;
  uids: string[];
  isModPlaceholder?: boolean;
}

export function collectBlueprintMaterialUsage(
  doc: BlueprintDocument,
  defMap: Record<string, BlueprintBuildingDef>,
  matMap: Record<string, MaterialItem>,
): BlueprintMaterialUsageRow[] {
  interface Acc {
    massKg: number;
    buildingCount: number;
    conduitCount: number;
    backwallCount: number;
    categories: Set<OniBuildMaterialCategory>;
    byDef: Map<
      string,
      { defName: string; count: number; massKg: number; category: OniBuildMaterialCategory }
    >;
  }
  const map = new Map<string, Acc>();
  const ensure = (matId: string): Acc => {
    let a = map.get(matId);
    if (!a) {
      a = {
        massKg: 0,
        buildingCount: 0,
        conduitCount: 0,
        backwallCount: 0,
        categories: new Set(),
        byDef: new Map(),
      };
      map.set(matId, a);
    }
    return a;
  };

  for (const inst of doc.buildings) {
    if (inst.modPrefabId) continue;
    const def = defMap[inst.defId];
    if (!def) continue;
    const resolved = resolveBuildingConstruction(def);
    if (resolved.materialCategory === 'none' || resolved.constructionSlots.length === 0) continue;
    resolved.constructionSlots.forEach((slot, idx) => {
      const effMat = resolveEffectiveSlotMaterialId(inst, idx, slot);
      if (!effMat) return;
      const acc = ensure(effMat);
      acc.massKg += slot.massKg;
      acc.buildingCount++;
      acc.categories.add(slot.category);
      const prev = acc.byDef.get(def.id);
      if (prev) {
        prev.count++;
        prev.massKg += slot.massKg;
      } else {
        acc.byDef.set(def.id, {
          defName: def.name,
          count: 1,
          massKg: slot.massKg,
          category: slot.category,
        });
      }
    });
  }

  for (const bw of Object.values(doc.backwalls)) {
    const isGlass = bw.defId === 'glass_drywall';
    const cat: OniBuildMaterialCategory = isGlass ? 'glass' : 'raw_mineral';
    const matId = bw.materialId || (isGlass ? 'glass' : 'igneous_rock');
    const acc = ensure(matId);
    acc.massKg += bw.defId === 'tempshift_plate' ? 800 : 400;
    acc.backwallCount++;
    acc.categories.add(cat);
  }

  for (const layer of ALL_CONDUIT_LAYERS) {
    const cells = doc.conduits[layer];
    if (!cells) continue;
    for (const c of Object.values(cells)) {
      const spec = resolveConduitConstruction(c.variant);
      const primary = spec.slots[0];
      if (!primary) continue;
      const effMat = resolveEffectivePrimaryMaterialId(
        c.materialId,
        primary.category,
        primary.defaultMaterialId,
      );
      if (!effMat) continue;
      const acc = ensure(effMat);
      acc.massKg += primary.massKg;
      acc.conduitCount++;
      acc.categories.add(primary.category);
    }
  }

  return Array.from(map.entries())
    .map(([materialId, acc]) => ({
      materialId,
      name: matMap[materialId]?.name || materialId,
      massKg: acc.massKg,
      buildingCount: acc.buildingCount,
      conduitCount: acc.conduitCount,
      backwallCount: acc.backwallCount,
      categories: Array.from(acc.categories),
      byDef: Array.from(acc.byDef.entries())
        .map(([defId, v]) => ({ defId, ...v }))
        .sort((a, b) => b.massKg - a.massKg),
    }))
    .sort((a, b) => b.massKg - a.massKg);
}

export interface GlobalMaterialReplaceParams {
  fromMaterialId: string;
  toMaterialId: string;
  /** Optional: restrict replacement to a specific building defId (Advanced Material Override) */
  onlyDefId?: string;
  includeConduits?: boolean;
  includeBackwalls?: boolean;
}

export interface GlobalMaterialReplaceResult {
  doc: BlueprintDocument;
  replacedBuildings: number;
  replacedConduits: number;
  replacedBackwalls: number;
  skippedIncompatible: number;
  totalReplaced: number;
}

/**
 * BlueprintsV2-style global material switcher covering buildings, backwalls, and all 5 conduit layers,
 * strictly enforcing ONI material category compatibility.
 */
export function replaceBlueprintMaterialGlobally(
  doc: BlueprintDocument,
  defMap: Record<string, BlueprintBuildingDef>,
  params: GlobalMaterialReplaceParams,
): GlobalMaterialReplaceResult {
  const { fromMaterialId, toMaterialId, onlyDefId } = params;
  const includeConduits = params.includeConduits !== false && !onlyDefId;
  const includeBackwalls = params.includeBackwalls !== false && !onlyDefId;

  if (!fromMaterialId || !toMaterialId || fromMaterialId === toMaterialId) {
    return {
      doc,
      replacedBuildings: 0,
      replacedConduits: 0,
      replacedBackwalls: 0,
      skippedIncompatible: 0,
      totalReplaced: 0,
    };
  }

  let replacedBuildings = 0;
  let replacedConduits = 0;
  let replacedBackwalls = 0;
  let skippedIncompatible = 0;

  const buildings = doc.buildings.map((inst) => {
    if (inst.modPrefabId) return inst;
    const def = defMap[inst.defId];
    if (!def) return inst;
    if (onlyDefId && def.id !== onlyDefId) return inst;
    const resolved = resolveBuildingConstruction(def);
    if (resolved.materialCategory === 'none' || resolved.constructionSlots.length === 0) return inst;
    let nextInst = inst;
    let changedThis = false;
    for (let idx = 0; idx < resolved.constructionSlots.length; idx++) {
      const slot = resolved.constructionSlots[idx];
      const effMat = resolveEffectiveSlotMaterialId(nextInst, idx, slot);
      if (effMat !== fromMaterialId) continue;
      if (!isMaterialAllowedForCategory(toMaterialId, slot.category)) {
        skippedIncompatible++;
        continue;
      }
      const patch = patchBuildingSlotMaterial(nextInst, resolved.constructionSlots, idx, toMaterialId);
      nextInst = { ...nextInst, ...patch };
      changedThis = true;
    }
    if (changedThis) replacedBuildings++;
    return nextInst;
  });

  const backwalls = { ...doc.backwalls };
  if (includeBackwalls) {
    for (const [k, bw] of Object.entries(backwalls)) {
      const isGlass = bw.defId === 'glass_drywall';
      const cat: OniBuildMaterialCategory = isGlass ? 'glass' : 'raw_mineral';
      const effMat = bw.materialId || (isGlass ? 'glass' : 'igneous_rock');
      if (effMat !== fromMaterialId) continue;
      if (!isMaterialAllowedForCategory(toMaterialId, cat)) {
        skippedIncompatible++;
        continue;
      }
      backwalls[k] = { ...bw, materialId: toMaterialId };
      replacedBackwalls++;
    }
  }

  const conduits: BlueprintDocument['conduits'] = {
    liquid: { ...doc.conduits.liquid },
    gas: { ...doc.conduits.gas },
    power: { ...doc.conduits.power },
    automation: { ...doc.conduits.automation },
    conveyor: { ...doc.conduits.conveyor },
  };
  if (includeConduits) {
    for (const layer of ALL_CONDUIT_LAYERS as ConduitLayerType[]) {
      const layerMap = conduits[layer];
      for (const [k, c] of Object.entries(layerMap)) {
        const spec = resolveConduitConstruction(c.variant);
        const effMat = resolveEffectivePrimaryMaterialId(
          c.materialId,
          spec.materialCategory,
          spec.defaultMaterialId,
        );
        if (effMat !== fromMaterialId) continue;
        if (!isMaterialAllowedForCategory(toMaterialId, spec.materialCategory)) {
          skippedIncompatible++;
          continue;
        }
        layerMap[k] = { ...c, materialId: toMaterialId };
        replacedConduits++;
      }
    }
  }

  const totalReplaced = replacedBuildings + replacedConduits + replacedBackwalls;
  if (totalReplaced === 0) {
    return {
      doc,
      replacedBuildings,
      replacedConduits,
      replacedBackwalls,
      skippedIncompatible,
      totalReplaced: 0,
    };
  }

  return {
    doc: {
      ...doc,
      buildings,
      backwalls,
      conduits,
      updatedAt: Date.now(),
    },
    replacedBuildings,
    replacedConduits,
    replacedBackwalls,
    skippedIncompatible,
    totalReplaced,
  };
}

/** Collect BlueprintsV2-style clickable building list grouped by building type */
export function collectBlueprintBuildingList(
  doc: BlueprintDocument,
  defMap: Record<string, BlueprintBuildingDef>,
): BlueprintBuildingListRow[] {
  const map = new Map<string, BlueprintBuildingListRow>();
  for (const inst of doc.buildings) {
    const isMod = Boolean(inst.modPrefabId);
    const key = isMod ? `mod:${inst.modPrefabId}` : inst.defId;
    const prev = map.get(key);
    if (prev) {
      prev.count++;
      prev.uids.push(inst.uid);
      continue;
    }
    const def = defMap[inst.defId];
    if (isMod) {
      map.set(key, {
        defId: key,
        name: `[Mod] ${inst.modPrefabId}`,
        count: 1,
        width: inst.modOriginal?.width ?? 1,
        height: inst.modOriginal?.height ?? 1,
        category: 'mod',
        uids: [inst.uid],
        isModPlaceholder: true,
      });
    } else if (def) {
      const dims = getEffectiveDimensions(def, 0);
      map.set(key, {
        defId: def.id,
        name: def.name,
        count: 1,
        width: dims.width,
        height: dims.height,
        category: def.category,
        uids: [inst.uid],
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'));
}
