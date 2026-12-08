import type { EntityPickerOption } from '../components/EntityPicker';
import { ALL_GEYSER_MAP, ALL_MATERIAL_MAP } from '../data/activeCatalog';
import { calculateGeyserMetrics } from '../data/geysers';
import type { EcoConverterSpec } from '../data/wikiGraph';
import type {
  BuildingRecipe,
  CritterSpec,
  GeyserInstance,
  GeyserSpec,
  MaterialItem,
  WikiGraphNode,
} from '../types/oni';
import {
  getBuildingDisplay,
  getCritterDisplay,
  getDlcMeta,
  getGeyserDisplay,
  getPlantDisplay,
} from './entityDisplay';
import type { EntityIconCategory } from './entityIcons';

export function buildBuildingPickerOptions(
  buildings: BuildingRecipe[],
  grouped = true,
): EntityPickerOption[] {
  const ordered = grouped
    ? [
        ...buildings.filter((b) => Boolean(b.logisticsSpec)),
        ...buildings.filter((b) => !b.logisticsSpec && b.category === 'thermal_phase'),
        ...buildings.filter((b) => !b.logisticsSpec && b.category !== 'thermal_phase'),
      ]
    : buildings;

  return ordered.map((b) => {
    const disp = getBuildingDisplay(b);
    const matKeywords = [
      ...b.inputs.map((i) => ALL_MATERIAL_MAP[i.materialId]?.name || i.materialId),
      ...b.outputs.map((o) => ALL_MATERIAL_MAP[o.materialId]?.name || o.materialId),
    ].join(' ');
    const group = grouped
      ? b.logisticsSpec
        ? '传输 / 泵 / 辅助'
        : b.category === 'thermal_phase'
          ? '热力相变 / 裂解'
          : '常规工业 / 电力 / 制氧'
      : undefined;
    return {
      value: b.id,
      label: disp.name,
      badge: disp.dlcShort,
      badgeColor: disp.dlcColor,
      subtitle: disp.purpose,
      group,
      iconCategory: 'building',
      iconEntityId: b.machineGroup || b.id,
      iconKey: b.iconKey,
      accentColor: disp.dlcColor,
      searchText: `${disp.name} ${b.name} ${b.enName} ${b.id} ${disp.dlcShort} ${disp.purpose} ${b.modSubmodule || ''} ${matKeywords}`,
    };
  });
}

export function buildCritterPickerOptions(critters: CritterSpec[]): EntityPickerOption[] {
  return critters.map((c) => {
    const disp = getCritterDisplay(c);
    const matKeywords = [
      ...c.diets.flatMap((d) => [
        d.label,
        d.input ? ALL_MATERIAL_MAP[d.input.materialId]?.name || d.input.materialId : '',
        ...d.outputs.map((o) => ALL_MATERIAL_MAP[o.materialId]?.name || o.materialId),
      ]),
      ...(c.shearingOutputs || []).map((s) => ALL_MATERIAL_MAP[s.materialId]?.name || s.materialId),
    ].join(' ');
    return {
      value: c.id,
      label: disp.name,
      badge: disp.dlcShort,
      badgeColor: disp.dlcColor,
      subtitle: disp.purpose,
      group: c.isAquatic ? '水生小动物' : '陆生 / 飞行小动物',
      iconCategory: 'critter',
      iconEntityId: c.id,
      iconKey: c.iconKey,
      accentColor: disp.dlcColor,
      searchText: `${disp.name} ${c.name} ${c.enName} ${c.id} ${disp.dlcShort} ${disp.purpose} ${matKeywords}`,
    };
  });
}

export function buildPlantPickerOptions(plants: EcoConverterSpec[]): EntityPickerOption[] {
  return plants.map((p) => {
    const disp = getPlantDisplay(p);
    const matKeywords = [
      ...p.inputs.map((i) => ALL_MATERIAL_MAP[i.materialId]?.name || i.materialId),
      ...p.outputs.map((o) => ALL_MATERIAL_MAP[o.materialId]?.name || o.materialId),
    ].join(' ');
    return {
      value: p.id,
      label: disp.name,
      badge: disp.dlcShort,
      badgeColor: disp.dlcColor,
      subtitle: disp.purpose,
      iconCategory: 'plant',
      iconEntityId: p.id,
      iconKey: p.iconKey,
      accentColor: disp.dlcColor,
      searchText: `${disp.name} ${p.name} ${p.enName} ${p.id} ${disp.dlcShort} ${disp.purpose} ${matKeywords}`,
    };
  });
}

export function buildGeyserPickerOptions(
  wikiGeysers: GeyserSpec[],
  analyzedGeysers: GeyserInstance[] = [],
  prefixValues = false,
): EntityPickerOption[] {
  const result: EntityPickerOption[] = [];

  if (prefixValues && analyzedGeysers.length > 0) {
    for (const ag of analyzedGeysers) {
      const spec = ALL_GEYSER_MAP[ag.geyserId];
      const m = calculateGeyserMetrics(ag);
      const outMat = spec ? ALL_MATERIAL_MAP[spec.outputMaterialId]?.name || spec.outputMaterialId : '';
      result.push({
        value: `user:${ag.instanceId}`,
        label: ag.customLabel,
        badge: '已分析',
        badgeColor: 'var(--oni-oxygen)',
        subtitle: m
          ? `${m.overallAvgGs.toFixed(0)} g/s · ${outMat}${m.geotunerCount > 0 ? ` · 调谐×${m.geotunerCount}` : ''}`
          : outMat,
        group: '已分析的间歇泉',
        iconCategory: 'geyser',
        iconEntityId: ag.geyserId,
        iconKey: spec?.iconKey,
        accentColor: 'var(--oni-oxygen)',
        searchText: `${ag.customLabel} ${spec?.name || ''} ${spec?.enName || ''} ${outMat} 已分析`,
      });
    }
  }

  for (const g of wikiGeysers) {
    const disp = getGeyserDisplay(g);
    const outMat = ALL_MATERIAL_MAP[g.outputMaterialId]?.name || g.outputMaterialId;
    result.push({
      value: prefixValues ? `wiki:${g.id}` : g.id,
      label: disp.name,
      badge: disp.dlcShort,
      badgeColor: disp.dlcColor,
      subtitle: disp.purpose,
      group: prefixValues && analyzedGeysers.length > 0 ? 'Wiki 标准间歇泉与火山' : undefined,
      iconCategory: 'geyser',
      iconEntityId: g.id,
      iconKey: g.iconKey,
      accentColor: disp.dlcColor,
      searchText: `${disp.name} ${g.name} ${g.enName} ${g.id} ${disp.dlcShort} ${disp.purpose} ${outMat}`,
    });
  }

  return result;
}

const MATERIAL_STATE_GROUP: Record<MaterialItem['state'], string> = {
  gas: '气体',
  liquid: '液体',
  solid: '固体 / 矿石 / 食物',
  special: '特殊 / 能源',
};

export function buildMaterialPickerOptions(
  materials: MaterialItem[],
  searchIndexById?: Record<string, string>,
): EntityPickerOption[] {
  return materials.map((m) => {
    const group = MATERIAL_STATE_GROUP[m.state] || '物质';
    const extraSearch = searchIndexById?.[m.id] || '';
    return {
      value: m.id,
      label: m.name,
      badge: group.split(' ')[0],
      badgeColor: 'var(--oni-oxygen)',
      subtitle: m.enName,
      group,
      iconCategory: 'material',
      iconEntityId: m.id,
      iconKey: m.iconKey,
      accentColor: 'var(--oni-oxygen)',
      searchText: `${m.name} ${m.enName} ${m.id} ${group} ${m.note || ''} ${extraSearch}`,
    };
  });
}

const WIKI_NODE_GROUP_META: Record<
  WikiGraphNode['type'],
  { label: string; iconCategory: EntityIconCategory; color: string }
> = {
  building: { label: '机器建筑', iconCategory: 'building', color: 'var(--oni-power)' },
  critter: { label: '养殖动物', iconCategory: 'critter', color: 'var(--oni-bio)' },
  plant: { label: '种植植物', iconCategory: 'plant', color: 'var(--oni-teal)' },
  geyser: { label: '间歇泉 / 火山', iconCategory: 'geyser', color: 'var(--oni-mod)' },
  material: { label: '物质 / 矿石', iconCategory: 'material', color: 'var(--oni-oxygen)' },
};

export function buildWikiNodePickerOptions(
  nodes: WikiGraphNode[],
  buildingMap?: Record<string, BuildingRecipe>,
): EntityPickerOption[] {
  return nodes.map((n) => {
    const typeMeta = WIKI_NODE_GROUP_META[n.type];
    const dlcMeta = getDlcMeta(n.dlc);
    const rawId = n.id.includes(':') ? n.id.slice(n.id.indexOf(':') + 1) : n.id;
    const bld = n.type === 'building' && buildingMap ? buildingMap[rawId] : undefined;
    return {
      value: n.id,
      label: n.label,
      badge: dlcMeta.short,
      badgeColor: dlcMeta.color,
      subtitle: n.wikiNote || n.enLabel,
      group: typeMeta.label,
      iconCategory: typeMeta.iconCategory,
      iconEntityId: bld?.machineGroup || rawId,
      iconKey: bld?.iconKey,
      accentColor: typeMeta.color,
      searchText: `${n.label} ${n.enLabel} ${n.id} ${dlcMeta.short} ${typeMeta.label} ${n.wikiNote || ''}`,
    };
  });
}
