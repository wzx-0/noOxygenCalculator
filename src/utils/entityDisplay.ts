import { ALL_MATERIAL_MAP } from '../data/activeCatalog';
import { DLC_LIST } from '../data/dlcs';
import type { EcoConverterSpec } from '../data/wikiGraph';
import { BuildingRecipe, CritterSpec, DlcId, GeyserSpec } from '../types/oni';
import type { EntityIconCategory } from './entityIcons';

export interface UnifiedEntityDisplay {
  dlc: DlcId;
  dlcShort: string;
  dlcColor: string;
  /** Clean canonical Chinese name without trailing English or purpose parens */
  name: string;
  /** Concise purpose / role subtitle (用途小字) */
  purpose: string;
  /** Standardized <select> <option> string: "[DLC] 名称 · 用途" */
  optionLabel: string;
  /** Unified icon metadata for <EntityIcon /> */
  entityType?: EntityIconCategory;
  entityId?: string;
  iconKey?: string;
}

const DLC_COMPACT_LABELS: Record<DlcId, string> = {
  base: '本体',
  spaced_out: '眼冒金星',
  frosty: '寒霜',
  bionic: '仿生',
  prehistoric: '史前',
  aquatic: '水生',
  industrial_rev: '工业革命',
};

const DLC_COLOR_MAP: Record<DlcId, string> = Object.fromEntries(
  DLC_LIST.map((d) => [d.id, d.accentColor]),
) as Record<DlcId, string>;

export function getDlcMeta(dlc: DlcId): { short: string; color: string } {
  return {
    short: DLC_COMPACT_LABELS[dlc] || dlc,
    color: DLC_COLOR_MAP[dlc] || '#00D2FF',
  };
}

/**
 * Split a raw Chinese name such as:
 * - "海马 (Seaquine · 提取卵浆产鱼子酱)" -> { cleanName: "海马", parenPurpose: "提取卵浆产鱼子酱" }
 * - "米虱木 (Mealwood)" -> { cleanName: "米虱木", parenPurpose: "" }
 * - "乔木树 (培育)" -> { cleanName: "乔木树", parenPurpose: "" }
 * - "海洋钻机 / 深海钻机 (破除深海热气裂缝硫堵塞)" -> { cleanName: "海洋钻机 / 深海钻机", parenPurpose: "破除深海热气裂缝硫堵塞" }
 */
export function splitEntityNameAndParen(
  rawName: string,
  enName?: string,
): { cleanName: string; parenPurpose: string } {
  const match = rawName.match(/^([^(（]+?)\s*[（(](.+)[）)]\s*$/);
  if (!match) {
    return { cleanName: rawName.trim(), parenPurpose: '' };
  }
  const cleanName = match[1].trim();
  let inside = match[2].trim();

  // Strip redundant cultivation tag baked into plant name
  if (inside === '培育' || inside === '野生') {
    return { cleanName, parenPurpose: '' };
  }

  // Strip leading English name (e.g. "Seaquine · 提取卵浆产鱼子酱" -> "提取卵浆产鱼子酱")
  if (enName) {
    const escaped = enName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const enPrefixRe = new RegExp(`^${escaped}\\s*(?:[·•/\\-–—,:]\\s*)?`, 'i');
    inside = inside.replace(enPrefixRe, '').trim();
  }
  // If remaining text is pure ASCII / English label (e.g. "Mealwood" or "Spindly Grubfruit"), drop it as purpose
  if (!/[\u4e00-\u9fa5]/.test(inside)) {
    inside = '';
  }

  return { cleanName, parenPurpose: inside };
}

function matName(id: string): string {
  return ALL_MATERIAL_MAP[id]?.name || id;
}

export function getCritterDisplay(spec: CritterSpec): UnifiedEntityDisplay {
  const { short, color } = getDlcMeta(spec.dlc);
  const { cleanName, parenPurpose } = splitEntityNameAndParen(spec.name, spec.enName);

  // Build concise purpose if parens didn't specify one
  let purpose = parenPurpose;
  if (!purpose) {
    const outNames = new Set<string>();
    for (const sh of spec.shearingOutputs || []) {
      outNames.add(matName(sh.materialId));
    }
    for (const d of spec.diets.slice(0, 2)) {
      for (const o of d.outputs) {
        outNames.add(matName(o.materialId));
      }
    }
    const parts: string[] = [];
    if (outNames.size > 0) {
      parts.push(`产${Array.from(outNames).slice(0, 2).join('/')}`);
    } else if (spec.meatKgPerDeath > 0) {
      parts.push(`产${matName(spec.meatType)}`);
    }
    if (spec.isAquatic) {
      parts.push('水生');
    }
    purpose = parts.join(' · ') || '养殖小动物';
  }

  // Append concise egg interval hint in dropdown? Keep purpose crisp and uniform
  const optionLabel = purpose ? `[${short}] ${cleanName} · ${purpose}` : `[${short}] ${cleanName}`;
  return {
    dlc: spec.dlc,
    dlcShort: short,
    dlcColor: color,
    name: cleanName,
    purpose,
    optionLabel,
    entityType: 'critter',
    entityId: spec.id,
    iconKey: spec.iconKey,
  };
}

export function getPlantDisplay(spec: EcoConverterSpec): UnifiedEntityDisplay {
  const { short, color } = getDlcMeta(spec.dlc);
  const { cleanName, parenPurpose } = splitEntityNameAndParen(spec.name, spec.enName);

  const outList = spec.outputs
    .filter((o) => o.materialId !== 'plant_husk' || spec.outputs.length === 1)
    .slice(0, 2)
    .map((o) => matName(o.materialId));
  const inList = spec.inputs.slice(0, 2).map((i) => matName(i.materialId));

  let purpose = parenPurpose;
  if (!purpose) {
    if (outList.length > 0 && inList.length > 0) {
      purpose = `耗${inList.join('/')} → 产${outList.join('/')}`;
    } else if (outList.length > 0) {
      purpose = `产${outList.join('/')}`;
    } else {
      purpose = spec.category;
    }
  } else if (outList.length > 0 && !outList.some((o) => purpose.includes(o))) {
    purpose = `${purpose} · 产${outList[0]}`;
  }

  const optionLabel = purpose ? `[${short}] ${cleanName} · ${purpose}` : `[${short}] ${cleanName}`;
  return {
    dlc: spec.dlc,
    dlcShort: short,
    dlcColor: color,
    name: cleanName,
    purpose,
    optionLabel,
    entityType: 'plant',
    entityId: spec.id,
    iconKey: spec.iconKey,
  };
}

export function getBuildingDisplay(spec: BuildingRecipe): UnifiedEntityDisplay {
  const { short, color } = getDlcMeta(spec.dlc);
  const { cleanName, parenPurpose } = splitEntityNameAndParen(spec.name, spec.enName);

  const powerTag =
    spec.powerW < 0
      ? `发电 ${Math.abs(spec.powerW)}W`
      : spec.powerW === 0
        ? '0W'
        : `${spec.powerW}W`;

  let roleDesc = parenPurpose;
  if (!roleDesc) {
    if (spec.logisticsSpec?.capacityLabel) {
      roleDesc = spec.logisticsSpec.capacityLabel;
    } else if (spec.outputs.length > 0) {
      const outs = spec.outputs.slice(0, 2).map((o) => matName(o.materialId));
      roleDesc = `产${outs.join('/')}`;
    } else if (spec.inputs.length > 0) {
      const ins = spec.inputs.slice(0, 2).map((i) => matName(i.materialId));
      roleDesc = `耗${ins.join('/')}`;
    }
  }

  const basePurpose = roleDesc ? `${roleDesc} · ${powerTag}` : powerTag;
  const purpose = spec.vanillaOverrideSummary
    ? `${basePurpose} · 工业革命已改写`
    : spec.modSubmodule
      ? `${spec.modSubmodule} · ${basePurpose}`
      : basePurpose;
  const optionLabel = `[${short}] ${cleanName} · ${purpose}`;
  return {
    dlc: spec.dlc,
    dlcShort: short,
    dlcColor: color,
    name: cleanName,
    purpose,
    optionLabel,
    entityType: 'building',
    entityId: spec.machineGroup || spec.id,
    iconKey: spec.iconKey,
  };
}

export function getGeyserDisplay(spec: GeyserSpec): UnifiedEntityDisplay {
  const { short, color } = getDlcMeta(spec.dlc);
  const { cleanName } = splitEntityNameAndParen(spec.name, spec.enName);
  const mainMat = matName(spec.outputMaterialId);

  let purpose: string;
  if (spec.twoStageDrill) {
    const secMat = matName(spec.twoStageDrill.drillOutputMaterialId);
    purpose = `${spec.outputTempC}°C · 两段：产${mainMat} + ${spec.twoStageDrill.drillBuildingName}破除产${secMat}`;
  } else {
    purpose = `${spec.outputTempC}°C · 产${mainMat}`;
  }

  const optionLabel = `[${short}] ${cleanName} · ${purpose}`;
  return {
    dlc: spec.dlc,
    dlcShort: short,
    dlcColor: color,
    name: cleanName,
    purpose,
    optionLabel,
    entityType: 'geyser',
    entityId: spec.id,
    iconKey: spec.iconKey,
  };
}
