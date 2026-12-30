import {
  getActiveBuildingMap,
  getActiveBuildings,
  getActiveGeyserMap,
  getActiveGeysers,
  getActiveMaterialMap,
  getActiveMaterials,
  getActiveProductionModules,
} from '../data/activeCatalog';
import {
  CRITTERS,
  CRITTER_BYPRODUCT_PROCESSORS,
  CRITTER_MAP,
  FOOD_RECIPES,
} from '../data/critters';
import { CRITTER_ENV_SPECS, PLANT_ENV_SPECS } from '../data/envSpecs';
import { calculateGeyserMetrics, createDefaultGeyserInstance } from '../data/geysers';
import { IR_INTENTIONAL_NON_MASS_BUILDINGS } from '../data/industrialRevolution';
import { WIKI_PLANTS, WIKI_PLANT_MAP } from '../data/plants';
import { DlcId } from '../types/oni';
import { CRITTER_LIFECYCLE_MAP } from './critterLifecycle';
import { computeCustomModuleAnalysis, createCustomModuleFromTemplate } from './workbenchCalc';

export type AuditSeverity = 'pass' | 'info' | 'warn' | 'error';

export type AuditDomainId =
  | 'buildings'
  | 'critters'
  | 'plants'
  | 'geysers'
  | 'recipes_modules';

export interface AuditFinding {
  id: string;
  domain: AuditDomainId;
  entityId: string;
  entityName: string;
  severity: AuditSeverity;
  rule: string;
  detail: string;
}

export interface AuditDomainSummary {
  domain: AuditDomainId;
  label: string;
  totalEntities: number;
  passCount: number;
  infoCount: number;
  warnCount: number;
  errorCount: number;
  findings: AuditFinding[];
}

export interface FullAuditReport {
  generatedAt: string;
  totalEntities: number;
  totalChecks: number;
  passCount: number;
  infoCount: number;
  warnCount: number;
  errorCount: number;
  domains: AuditDomainSummary[];
}

/**
 * Buildings whose inputs/outputs intentionally do not conserve total kg mass
 * (e.g., fuel combustion, thermal/power/kcal/unit/radbolt outputs, partial extraction/dissolution).
 */
const INTENTIONAL_NON_MASS_BUILDINGS = new Set<string>([
  'oxygen_diffuser', // 550 g/s algae -> 500 g/s O2
  'carbon_skimmer', // 1000 water + 300 CO2 -> 1000 pwater
  'water_sieve', // 5000 pwater + 1000 sand -> 5000 water + 200 pdirt
  'water_sieve_regolith', // 5000 pwater + 1000 regolith -> 5000 water + 200 pdirt
  'hydrogen_generator', // fuel burned for power
  'coal_generator', // 1000 coal -> 20 CO2 + power
  'natural_gas_generator', // 90 NG -> 67.5 pwater + 22.5 CO2 (conserved, listed safely)
  'petroleum_generator', // 2000 pet -> 750 pwater + 500 CO2
  'petroleum_generator_ethanol', // 2000 ethanol -> 750 pwater + 500 CO2
  'petroleum_generator_biodiesel', // 2000 biodiesel -> 750 pwater + 500 CO2
  'oil_refinery', // 10 kg crude -> 5 kg pet + 90 g NG
  'polymer_press', // 833.33 g pet -> 500 g plastic + 8.33 steam + 8.33 CO2
  'polymer_press_nectar', // 833.33 g nectar -> 500 g plastic + 8.33 steam + 8.33 CO2
  'polymer_press_resin', // 833.33 g resin -> 500 g plastic + 8.33 steam + 8.33 CO2
  'kiln_carbon', // 125 coal -> 100 refined carbon
  'kiln_carbon_wood', // 200 wood -> 100 refined carbon
  'kiln_carbon_plywood', // 200 plywood -> 100 refined carbon
  'kiln_carbon_gum_wood', // 200 gum_wood -> 100 refined carbon
  'kiln_carbon_peat', // 300 peat -> 100 refined carbon
  'kiln_ceramic', // 100 clay + 25 coal -> 100 ceramic
  'kiln_ceramic_plywood', // 100 clay + 25 plywood -> 100 ceramic
  'kiln_ceramic_peat', // 100 clay + 25 peat -> 100 ceramic
  'glass_forge', // 100 sand -> 25 molten glass
  'wood_heater', // 250 g/s wood -> 20 g/s CO2 + heat
  'wood_burner', // 1200 g/s wood -> 170 g/s CO2 + power
  'wood_burner_plywood', // 1200 g/s plywood -> 170 g/s CO2 + power
  'wood_burner_gum_wood', // 1200 g/s gum_wood -> 170 g/s CO2 + power
  'mercury_ceiling_light', // consumes liquid mercury for light
  'peat_burner', // 1000 peat -> 200 pwater + 40 CO2 + power
  'oil_well', // 1000 water -> 3333.33 crude + 33.33 NG (subsurface extraction)
  'oxylite_refinery', // 600 O2 + 3 gold -> 600 oxylite (gold catalyst consumed)
  'bleach_stone_hopper', // 450 salt + 7.5 gold -> 150 bleach + 300 sand (gold catalyst consumed)
  'sublimation_station', // 1000 pdirt -> 660 PO2
  'algae_terrarium', // 30 algae + 300 water + 0.33 CO2 -> 40 O2 + 290 pwater
  'gunk_extractor', // 50% oil recovery
  'coquina_pearl_press', // 300 coquina + 120 salt_water -> 180 pearl + 90 lime + 30 sand (water wash)
  'marine_drill', // 10 diamond drill bit -> 500 sulfur extracted from fissure
  'super_computer', // consumes water for research points
  'materials_study_terminal', // consumes radbolts for research points
  'radbolt_generator', // ambient radiation -> radbolts
  'power_bank_charger', // power -> charged power banks
  'crafting_table_metal_power_bank', // ore -> metal power banks
  'crafting_table_uranium_power_bank', // uranium ore -> uranium power banks
  'molecular_forge_atomic_power_bank', // enriched uranium -> self-charging atomic power bank
  'ice_kettle', // 2400 ice + 24 wood -> 2400 water + 3.36 CO2
  'aetn', // 10 g/s hydrogen burned for -80 kDTU/s cooling
  'experiment_52b', // kcal -> resin
  'diamond_press', // carbon + radbolts -> diamond
  'molecular_forge_insulation', // includes 1 unit reed_fiber
  'molecular_forge_insulation_feather', // includes 1 unit feather_fiber
  'plant_pulverizer_brackene', // grain units + water -> brackene
  'plant_pulverizer_latex', // MilkPressConfig DLC5: 100 kg PalmWood -> 50 kg Latex (50% yield)
  'lavatory', // 5 water -> 11.7 pwater (net +6.7 kg dupe waste)
  'outhouse', // 13 dirt -> 6.7 pdirt
  'dehydrator', // 12 NG + 28.8 plastic -> 3 CO2 + 14.4 water + dehydrated food packs (2.4 batches/c @ 250s)
  'radiation_lamp', // 10 uranium_ore -> 5 depleted_uranium + directional rads
  ...IR_INTENTIONAL_NON_MASS_BUILDINGS,
]);

export function runFullDataAudit(enabledDlcs?: DlcId[]): FullAuditReport {
  const BUILDINGS = getActiveBuildings(enabledDlcs);
  const BUILDING_MAP = getActiveBuildingMap(enabledDlcs);
  const MATERIALS = getActiveMaterials(enabledDlcs);
  const MATERIAL_MAP = getActiveMaterialMap(enabledDlcs);
  const GEYSERS = getActiveGeysers(enabledDlcs);
  const GEYSER_MAP = getActiveGeyserMap(enabledDlcs);
  const PRODUCTION_MODULES = getActiveProductionModules(enabledDlcs);

  const isMassMaterial = (materialId: string): boolean => {
    const mat = MATERIAL_MAP[materialId];
    if (!mat) return false;
    return !mat.unitType || mat.unitType === 'mass';
  };

  const buildingFindings: AuditFinding[] = [];
  const critterFindings: AuditFinding[] = [];
  const plantFindings: AuditFinding[] = [];
  const geyserFindings: AuditFinding[] = [];
  const recipeModuleFindings: AuditFinding[] = [];

  // ======================== 1. BUILDINGS AUDIT ========================
  for (const b of BUILDINGS) {
    let hasIssue = false;

    // 1a. Material reference integrity
    const allRefs = [
      ...(b.inputs ?? []).map((x) => ({ id: x.materialId, role: '输入' })),
      ...(b.outputs ?? []).map((x) => ({ id: x.materialId, role: '输出' })),
      ...(b.construction ?? []).map((x) => ({ id: x.materialId, role: '建造材料' })),
    ];
    for (const ref of allRefs) {
      if (!MATERIAL_MAP[ref.id]) {
        hasIssue = true;
        buildingFindings.push({
          id: `bld-ref-${b.id}-${ref.id}`,
          domain: 'buildings',
          entityId: b.id,
          entityName: b.name,
          severity: 'error',
          rule: '物质引用缺失',
          detail: `${ref.role} 引用了未定义物质 ID: ${ref.id}`,
        });
      }
    }

    // 1b. Non-negative rate & uptime sanity
    if (b.defaultUptime < 0 || b.defaultUptime > 1) {
      hasIssue = true;
      buildingFindings.push({
        id: `bld-uptime-${b.id}`,
        domain: 'buildings',
        entityId: b.id,
        entityName: b.name,
        severity: 'error',
        rule: '默认运行效率越界',
        detail: `defaultUptime=${b.defaultUptime}，应在 [0, 1] 区间`,
      });
    }
    for (const flow of [...b.inputs, ...b.outputs]) {
      if (flow.amountPerCycle <= 0 || !Number.isFinite(flow.amountPerCycle)) {
        hasIssue = true;
        buildingFindings.push({
          id: `bld-flow-${b.id}-${flow.materialId}`,
          domain: 'buildings',
          entityId: b.id,
          entityName: b.name,
          severity: 'error',
          rule: '流量数值非法',
          detail: `${flow.materialId} 流量为 ${flow.amountPerCycle}`,
        });
      }
    }

    // 1c. Mass conservation inspection (only when both inputs & outputs are pure mass materials)
    if (b.inputs.length > 0 && b.outputs.length > 0) {
      const allMass =
        b.inputs.every((i) => isMassMaterial(i.materialId)) &&
        b.outputs.every((o) => isMassMaterial(o.materialId));
      if (allMass) {
        const inSum = b.inputs.reduce((s, i) => s + i.amountPerCycle, 0);
        const outSum = b.outputs.reduce((s, o) => s + o.amountPerCycle, 0);
        const relDiff = Math.abs(inSum - outSum) / Math.max(inSum, outSum, 1e-6);
        if (relDiff > 0.015) {
          if (INTENTIONAL_NON_MASS_BUILDINGS.has(b.id) || b.machineGroup === 'experiment_52b') {
            buildingFindings.push({
              id: `bld-mass-info-${b.id}`,
              domain: 'buildings',
              entityId: b.id,
              entityName: b.name,
              severity: 'info',
              rule: '游戏机制非守恒转换',
              detail: `输入 ${inSum.toFixed(1)} kg/周期 → 输出 ${outSum.toFixed(1)} kg/周期（符合 ONI 燃烧/精炼/提纯官方比率）`,
            });
          } else {
            hasIssue = true;
            buildingFindings.push({
              id: `bld-mass-warn-${b.id}`,
              domain: 'buildings',
              entityId: b.id,
              entityName: b.name,
              severity: 'warn',
              rule: '质量差异常核查',
              detail: `输入总质量 ${inSum.toFixed(2)} kg/周期 vs 输出总质量 ${outSum.toFixed(2)} kg/周期（差值 ${(relDiff * 100).toFixed(1)}%）`,
            });
          }
        }
      }
    }

    if (!hasIssue) {
      buildingFindings.push({
        id: `bld-ok-${b.id}`,
        domain: 'buildings',
        entityId: b.id,
        entityName: b.name,
        severity: 'pass',
        rule: '建筑配方校验通过',
        detail: `${b.inputs.length} 项输入 · ${b.outputs.length} 项输出 · 电力 ${b.powerW} W · 热通量 ${b.heatKdtu} kDTU/s`,
      });
    }
  }

  // ======================== 2. CRITTERS AUDIT ========================
  for (const c of CRITTERS) {
    let hasIssue = false;

    // 2a. Environment spec coverage
    const env = CRITTER_ENV_SPECS[c.id];
    if (!env) {
      hasIssue = true;
      critterFindings.push({
        id: `crt-env-${c.id}`,
        domain: 'critters',
        entityId: c.id,
        entityName: c.name,
        severity: 'error',
        rule: '缺少环境条件数据',
        detail: `CRITTER_ENV_SPECS 中未配置 ${c.id}`,
      });
    } else if (env.minTempC >= env.maxTempC) {
      hasIssue = true;
      critterFindings.push({
        id: `crt-temp-${c.id}`,
        domain: 'critters',
        entityId: c.id,
        entityName: c.name,
        severity: 'error',
        rule: '温度区间非法',
        detail: `minTempC=${env.minTempC} >= maxTempC=${env.maxTempC}`,
      });
    }

    // 2a-bis. Lifecycle spec coverage (incubation / juvenile / lifespan / drownability)
    const lifeSpec = CRITTER_LIFECYCLE_MAP[c.id];
    const expectsEggIncubation = c.eggsPerCycleHappy > 0;
    if (!lifeSpec) {
      hasIssue = true;
      critterFindings.push({
        id: `crt-life-${c.id}`,
        domain: 'critters',
        entityId: c.id,
        entityName: c.name,
        severity: 'error',
        rule: '缺少生命周期参数',
        detail: `CRITTER_LIFECYCLE_MAP 中未配置 ${c.id}`,
      });
    } else if (
      (expectsEggIncubation && lifeSpec.incubationCycles <= 0) ||
      lifeSpec.incubationCycles < 0 ||
      lifeSpec.babyCycles < 0 ||
      lifeSpec.lifespanCycles <= lifeSpec.babyCycles
    ) {
      hasIssue = true;
      critterFindings.push({
        id: `crt-life-val-${c.id}`,
        domain: 'critters',
        entityId: c.id,
        entityName: c.name,
        severity: 'error',
        rule: '生命周期数值非法',
        detail: `孵化=${lifeSpec.incubationCycles}c, 幼年=${lifeSpec.babyCycles}c, 寿命=${lifeSpec.lifespanCycles}c`,
      });
    }

    // 2b. Egg interval sanity (happy vs wild ratio === 10x except Gnit 4.5/2.0 and non-egg-laying 0/0)
    if (c.eggsPerCycleHappy === 0 && c.eggsPerCycleWild === 0) {
      if (
        c.eggShellKgPerEgg !== 0 ||
        (c.rawEggKgPerEgg ?? 0) !== 0 ||
        (c.crackEggShellKgPerEgg ?? 0) !== 0 ||
        (c.crackRawEggKgPerEgg ?? 0) !== 0
      ) {
        hasIssue = true;
        critterFindings.push({
          id: `crt-noegg-${c.id}`,
          domain: 'critters',
          entityId: c.id,
          entityName: c.name,
          severity: 'error',
          rule: '不产蛋动物蛋壳/生蛋非零',
          detail: `产蛋率为 0 但 eggShellKgPerEgg=${c.eggShellKgPerEgg}, rawEggKgPerEgg=${c.rawEggKgPerEgg ?? 0}, crackEggShell=${c.crackEggShellKgPerEgg ?? 0}, crackRawEgg=${c.crackRawEggKgPerEgg ?? 0}`,
        });
      }
    } else if (c.eggsPerCycleHappy > 0 && c.eggsPerCycleWild > 0) {
      const ratio = c.eggsPerCycleHappy / c.eggsPerCycleWild;
      const isGnit = c.id === 'gnit';
      if (!isGnit && Math.abs(ratio - 10) > 0.05) {
        hasIssue = true;
        critterFindings.push({
          id: `crt-eggratio-${c.id}`,
          domain: 'critters',
          entityId: c.id,
          entityName: c.name,
          severity: 'warn',
          rule: '产蛋倍率非标准 10×',
          detail: `满幸福 ${(1 / c.eggsPerCycleHappy).toFixed(1)}c vs 野生 ${(1 / c.eggsPerCycleWild).toFixed(1)}c (倍率 ${ratio.toFixed(2)}×)`,
        });
      }
    } else {
      hasIssue = true;
      critterFindings.push({
        id: `crt-eggmismatch-${c.id}`,
        domain: 'critters',
        entityId: c.id,
        entityName: c.name,
        severity: 'error',
        rule: '产蛋字段不对称',
        detail: `eggsPerCycleHappy=${c.eggsPerCycleHappy}, eggsPerCycleWild=${c.eggsPerCycleWild}`,
      });
    }

    // 2c. Material references in diets & shearing
    for (const d of c.diets) {
      if (d.input && !MATERIAL_MAP[d.input.materialId]) {
        hasIssue = true;
        critterFindings.push({
          id: `crt-diet-in-${c.id}-${d.id}`,
          domain: 'critters',
          entityId: c.id,
          entityName: c.name,
          severity: 'error',
          rule: '食谱输入物质缺失',
          detail: `食谱 ${d.id} 引用未知物质 ${d.input.materialId}`,
        });
      }
      if (d.livePlant?.plantFertilizer && !MATERIAL_MAP[d.livePlant.plantFertilizer.materialId]) {
        hasIssue = true;
        critterFindings.push({
          id: `crt-diet-fert-${c.id}-${d.id}`,
          domain: 'critters',
          entityId: c.id,
          entityName: c.name,
          severity: 'error',
          rule: '活体植物肥料物质缺失',
          detail: `食谱 ${d.id} 肥料引用未知物质 ${d.livePlant.plantFertilizer.materialId}`,
        });
      }
      for (const out of d.outputs) {
        if (!MATERIAL_MAP[out.materialId]) {
          hasIssue = true;
          critterFindings.push({
            id: `crt-diet-out-${c.id}-${d.id}-${out.materialId}`,
            domain: 'critters',
            entityId: c.id,
            entityName: c.name,
            severity: 'error',
            rule: '食谱产物物质缺失',
            detail: `食谱 ${d.id} 引用未知物质 ${out.materialId}`,
          });
        }
      }
    }
    for (const sh of c.shearingOutputs || []) {
      if (!MATERIAL_MAP[sh.materialId]) {
        hasIssue = true;
        critterFindings.push({
          id: `crt-shear-${c.id}-${sh.materialId}`,
          domain: 'critters',
          entityId: c.id,
          entityName: c.name,
          severity: 'error',
          rule: '修剪产物物质缺失',
          detail: `修剪产出引用未知物质 ${sh.materialId}`,
        });
      }
    }

    if (!hasIssue) {
      const eggDesc =
        c.eggsPerCycleHappy > 0
          ? `满幸福 ${(1 / c.eggsPerCycleHappy).toFixed(1)}c / 野生 ${(1 / c.eggsPerCycleWild).toFixed(1)}c`
          : '不产蛋';
      critterFindings.push({
        id: `crt-ok-${c.id}`,
        domain: 'critters',
        entityId: c.id,
        entityName: c.name,
        severity: 'pass',
        rule: '小动物参数与环境校验通过',
        detail: `${c.tilesPerCritter} 格/只 · ${eggDesc} · ${c.diets.length} 组食谱`,
      });
    }
  }

  // ======================== 3. PLANTS AUDIT ========================
  for (const p of WIKI_PLANTS) {
    let hasIssue = false;
    const env = PLANT_ENV_SPECS[p.id];

    if (!env) {
      hasIssue = true;
      plantFindings.push({
        id: `plt-env-${p.id}`,
        domain: 'plants',
        entityId: p.id,
        entityName: p.name,
        severity: 'error',
        rule: '缺少植物环境数据',
        detail: `PLANT_ENV_SPECS 中未配置 ${p.id}`,
      });
    } else {
      if (env.minTempC >= env.maxTempC) {
        hasIssue = true;
        plantFindings.push({
          id: `plt-temp-${p.id}`,
          domain: 'plants',
          entityId: p.id,
          entityName: p.name,
          severity: 'error',
          rule: '生长温度区间非法',
          detail: `minTempC=${env.minTempC} >= maxTempC=${env.maxTempC}`,
        });
      }
      if (env.cultivationType === 'wild_only' && p.inputs.length > 0) {
        hasIssue = true;
        plantFindings.push({
          id: `plt-wildonly-${p.id}`,
          domain: 'plants',
          entityId: p.id,
          entityName: p.name,
          severity: 'error',
          rule: '仅野生植物不应配置肥料消耗',
          detail: `标记为 wild_only 但存在 ${p.inputs.length} 项输入`,
        });
      }
    }

    for (const inp of p.inputs) {
      if (!MATERIAL_MAP[inp.materialId]) {
        hasIssue = true;
        plantFindings.push({
          id: `plt-in-${p.id}-${inp.materialId}`,
          domain: 'plants',
          entityId: p.id,
          entityName: p.name,
          severity: 'error',
          rule: '植物施肥引用缺失',
          detail: `输入引用未知物质 ${inp.materialId}`,
        });
      }
    }
    for (const out of p.outputs) {
      if (!MATERIAL_MAP[out.materialId]) {
        hasIssue = true;
        plantFindings.push({
          id: `plt-out-${p.id}-${out.materialId}`,
          domain: 'plants',
          entityId: p.id,
          entityName: p.name,
          severity: 'error',
          rule: '植物产物引用缺失',
          detail: `输出引用未知物质 ${out.materialId}`,
        });
      }
    }

    if (!hasIssue) {
      plantFindings.push({
        id: `plt-ok-${p.id}`,
        domain: 'plants',
        entityId: p.id,
        entityName: p.name,
        severity: 'pass',
        rule: '植物配方与环境校验通过',
        detail: `${env ? `${env.minTempC}~${env.maxTempC}°C · ${env.cultivationType}` : ''} · ${p.inputs.length} 输入 / ${p.outputs.length} 输出`,
      });
    }
  }

  // ======================== 4. GEYSERS AUDIT ========================
  for (const g of GEYSERS) {
    let hasIssue = false;

    if (!MATERIAL_MAP[g.outputMaterialId]) {
      hasIssue = true;
      geyserFindings.push({
        id: `gey-mat-${g.id}`,
        domain: 'geysers',
        entityId: g.id,
        entityName: g.name,
        severity: 'error',
        rule: '产物物质引用缺失',
        detail: `outputMaterialId=${g.outputMaterialId} 未定义`,
      });
    }
    if (
      g.defaultEruptionDurationSec <= 0 ||
      g.defaultEruptionPeriodSec <= 0 ||
      g.defaultEruptionDurationSec > g.defaultEruptionPeriodSec
    ) {
      hasIssue = true;
      geyserFindings.push({
        id: `gey-erupt-${g.id}`,
        domain: 'geysers',
        entityId: g.id,
        entityName: g.name,
        severity: 'error',
        rule: '喷发周期比越界',
        detail: `${g.defaultEruptionDurationSec}s / ${g.defaultEruptionPeriodSec}s`,
      });
    }
    if (
      g.defaultActiveCycles <= 0 ||
      g.defaultTotalPeriodCycles <= 0 ||
      g.defaultActiveCycles > g.defaultTotalPeriodCycles
    ) {
      hasIssue = true;
      geyserFindings.push({
        id: `gey-active-${g.id}`,
        domain: 'geysers',
        entityId: g.id,
        entityName: g.name,
        severity: 'error',
        rule: '活跃期占比越界',
        detail: `${g.defaultActiveCycles}c / ${g.defaultTotalPeriodCycles}c`,
      });
    }
    if (g.twoStageDrill) {
      if (!MATERIAL_MAP[g.twoStageDrill.drillOutputMaterialId]) {
        hasIssue = true;
        geyserFindings.push({
          id: `gey-drill-out-${g.id}`,
          domain: 'geysers',
          entityId: g.id,
          entityName: g.name,
          severity: 'error',
          rule: '二段钻机产物缺失',
          detail: `drillOutputMaterialId=${g.twoStageDrill.drillOutputMaterialId}`,
        });
      }
      if (!MATERIAL_MAP[g.twoStageDrill.drillInputMaterialId]) {
        hasIssue = true;
        geyserFindings.push({
          id: `gey-drill-in-${g.id}`,
          domain: 'geysers',
          entityId: g.id,
          entityName: g.name,
          severity: 'error',
          rule: '二段钻机耗材缺失',
          detail: `drillInputMaterialId=${g.twoStageDrill.drillInputMaterialId}`,
        });
      }
    }

    const sampleInst = createDefaultGeyserInstance(g.id);
    const metrics = calculateGeyserMetrics(sampleInst);
    if (!hasIssue && metrics) {
      geyserFindings.push({
        id: `gey-ok-${g.id}`,
        domain: 'geysers',
        entityId: g.id,
        entityName: g.name,
        severity: 'pass',
        rule: '间歇泉参数校验通过',
        detail: `默认全周期均值 ${metrics.overallAvgGs.toFixed(1)} g/s (${metrics.overallKgPerCycle.toFixed(1)} kg/周期) · ${g.outputTempC}°C${g.twoStageDrill ? ' · 支持两段钻机破除' : ''}`,
      });
    }
  }

  // ======================== 5. FOOD RECIPES, PROCESSORS & PRESET MODULES ========================
  for (const r of FOOD_RECIPES) {
    let hasIssue = false;
    if (r.recommendedCritterId && !CRITTER_MAP[r.recommendedCritterId]) {
      hasIssue = true;
      recipeModuleFindings.push({
        id: `food-crt-${r.id}`,
        domain: 'recipes_modules',
        entityId: r.id,
        entityName: `食谱 · ${r.name}`,
        severity: 'error',
        rule: '推荐动物引用缺失',
        detail: `recommendedCritterId=${r.recommendedCritterId}`,
      });
    }
    if (r.recommendedPlantId && !WIKI_PLANT_MAP[r.recommendedPlantId]) {
      hasIssue = true;
      recipeModuleFindings.push({
        id: `food-plt-${r.id}`,
        domain: 'recipes_modules',
        entityId: r.id,
        entityName: `食谱 · ${r.name}`,
        severity: 'error',
        rule: '推荐植物引用缺失',
        detail: `recommendedPlantId=${r.recommendedPlantId}`,
      });
    }
    if (!r.recommendedCritterId && !r.recommendedPlantId && !r.buildingId) {
      hasIssue = true;
      recipeModuleFindings.push({
        id: `food-src-${r.id}`,
        domain: 'recipes_modules',
        entityId: r.id,
        entityName: `食谱 · ${r.name}`,
        severity: 'error',
        rule: '主料来源缺失',
        detail: '需至少配置 recommendedCritterId、recommendedPlantId 或 buildingId',
      });
    }
    if (!MATERIAL_MAP[r.primaryMaterialId]) {
      hasIssue = true;
      recipeModuleFindings.push({
        id: `food-prim-${r.id}`,
        domain: 'recipes_modules',
        entityId: r.id,
        entityName: `食谱 · ${r.name}`,
        severity: 'error',
        rule: '主料物质引用缺失',
        detail: `primaryMaterialId=${r.primaryMaterialId}`,
      });
    }
    for (const ing of r.otherIngredients) {
      if (!MATERIAL_MAP[ing.materialId]) {
        hasIssue = true;
        recipeModuleFindings.push({
          id: `food-ing-${r.id}-${ing.materialId}`,
          domain: 'recipes_modules',
          entityId: r.id,
          entityName: `食谱 · ${r.name}`,
          severity: 'error',
          rule: '配料物质引用缺失',
          detail: `otherIngredients 引用未知物质 ${ing.materialId}`,
        });
      }
      if (ing.suggestedPlantId && !WIKI_PLANT_MAP[ing.suggestedPlantId]) {
        hasIssue = true;
        recipeModuleFindings.push({
          id: `food-splt-${r.id}-${ing.suggestedPlantId}`,
          domain: 'recipes_modules',
          entityId: r.id,
          entityName: `食谱 · ${r.name}`,
          severity: 'error',
          rule: '建议植物引用缺失',
          detail: `suggestedPlantId=${ing.suggestedPlantId}`,
        });
      }
      if (ing.suggestedCritterId && !CRITTER_MAP[ing.suggestedCritterId]) {
        hasIssue = true;
        recipeModuleFindings.push({
          id: `food-scrt-${r.id}-${ing.suggestedCritterId}`,
          domain: 'recipes_modules',
          entityId: r.id,
          entityName: `食谱 · ${r.name}`,
          severity: 'error',
          rule: '建议动物引用缺失',
          detail: `suggestedCritterId=${ing.suggestedCritterId}`,
        });
      }
    }
    if (!hasIssue) {
      const unitLabel = r.primaryUnitLabel || 'kg';
      recipeModuleFindings.push({
        id: `food-ok-${r.id}`,
        domain: 'recipes_modules',
        entityId: r.id,
        entityName: `食谱 · ${r.name}`,
        severity: 'pass',
        rule: '食谱引用与热量口径校验通过',
        detail: `${r.kcalPerUnit} kcal (${r.quality >= 0 ? `+${r.quality}` : r.quality}) · 主料 ${r.primaryAmountPerUnit} ${unitLabel} ${MATERIAL_MAP[r.primaryMaterialId]?.name}`,
      });
    }
  }

  for (const proc of CRITTER_BYPRODUCT_PROCESSORS) {
    let hasIssue = false;
    if (!MATERIAL_MAP[proc.inputMaterialId]) {
      hasIssue = true;
      recipeModuleFindings.push({
        id: `proc-in-${proc.id}`,
        domain: 'recipes_modules',
        entityId: proc.id,
        entityName: `副产加工 · ${proc.label}`,
        severity: 'error',
        rule: '加工原料引用缺失',
        detail: `inputMaterialId=${proc.inputMaterialId}`,
      });
    }
    for (const out of proc.outputsPerKg) {
      if (!MATERIAL_MAP[out.materialId]) {
        hasIssue = true;
        recipeModuleFindings.push({
          id: `proc-out-${proc.id}-${out.materialId}`,
          domain: 'recipes_modules',
          entityId: proc.id,
          entityName: `副产加工 · ${proc.label}`,
          severity: 'error',
          rule: '加工产物引用缺失',
          detail: `output=${out.materialId}`,
        });
      }
    }
    const outSum = proc.outputsPerKg.reduce((s, o) => s + o.ratio, 0);
    if (!hasIssue && Math.abs(outSum - 1.0) > 0.02) {
      recipeModuleFindings.push({
        id: `proc-ratio-${proc.id}`,
        domain: 'recipes_modules',
        entityId: proc.id,
        entityName: `副产加工 · ${proc.label}`,
        severity: 'info',
        rule: '非 1:1 质量比例说明',
        detail: `输出总比率 ${(outSum * 100).toFixed(1)}%`,
      });
    } else if (!hasIssue) {
      recipeModuleFindings.push({
        id: `proc-ok-${proc.id}`,
        domain: 'recipes_modules',
        entityId: proc.id,
        entityName: `副产加工 · ${proc.label}`,
        severity: 'pass',
        rule: '副产分离比率守恒 (100%)',
        detail: `${MATERIAL_MAP[proc.inputMaterialId]?.name} → ${proc.outputsPerKg.map((o) => `${MATERIAL_MAP[o.materialId]?.name} ${(o.ratio * 100).toFixed(0)}%`).join(' + ')}`,
      });
    }
  }

  for (const mod of PRODUCTION_MODULES) {
    if (enabledDlcs && mod.dlcRequired.some((d) => !enabledDlcs.includes(d))) {
      continue;
    }
    let hasIssue = false;
    for (const b of mod.buildings) {
      if (!BUILDING_MAP[b.buildingId]) {
        hasIssue = true;
        recipeModuleFindings.push({
          id: `mod-bld-${mod.id}-${b.buildingId}`,
          domain: 'recipes_modules',
          entityId: mod.id,
          entityName: `预设模块 · ${mod.name}`,
          severity: 'error',
          rule: '预设建筑引用缺失',
          detail: `buildingId=${b.buildingId}`,
        });
      }
    }
    for (const c of mod.critters || []) {
      const spec = CRITTER_MAP[c.critterId];
      if (!spec) {
        hasIssue = true;
        recipeModuleFindings.push({
          id: `mod-crt-${mod.id}-${c.critterId}`,
          domain: 'recipes_modules',
          entityId: mod.id,
          entityName: `预设模块 · ${mod.name}`,
          severity: 'error',
          rule: '预设动物引用缺失',
          detail: `critterId=${c.critterId}`,
        });
      } else if (!spec.diets.some((d) => d.id === c.dietId)) {
        hasIssue = true;
        recipeModuleFindings.push({
          id: `mod-diet-${mod.id}-${c.critterId}`,
          domain: 'recipes_modules',
          entityId: mod.id,
          entityName: `预设模块 · ${mod.name}`,
          severity: 'error',
          rule: '预设动物食谱不匹配',
          detail: `${c.critterId} 不存在食谱 ${c.dietId}`,
        });
      }
    }
    for (const p of mod.plants || []) {
      if (!WIKI_PLANT_MAP[p.plantId]) {
        hasIssue = true;
        recipeModuleFindings.push({
          id: `mod-plt-${mod.id}-${p.plantId}`,
          domain: 'recipes_modules',
          entityId: mod.id,
          entityName: `预设模块 · ${mod.name}`,
          severity: 'error',
          rule: '预设植物引用缺失',
          detail: `plantId=${p.plantId}`,
        });
      }
    }
    for (const g of mod.defaultGeysers || []) {
      if (!GEYSER_MAP[g.geyserId]) {
        hasIssue = true;
        recipeModuleFindings.push({
          id: `mod-gey-${mod.id}-${g.geyserId}`,
          domain: 'recipes_modules',
          entityId: mod.id,
          entityName: `预设模块 · ${mod.name}`,
          severity: 'error',
          rule: '预设间歇泉引用缺失',
          detail: `geyserId=${g.geyserId}`,
        });
      }
    }
    if (!hasIssue) {
      const custom = createCustomModuleFromTemplate(mod);
      const analysis = computeCustomModuleAnalysis(custom, 1.0, enabledDlcs);
      recipeModuleFindings.push({
        id: `mod-ok-${mod.id}`,
        domain: 'recipes_modules',
        entityId: mod.id,
        entityName: `预设模块 · ${mod.name}`,
        severity: 'pass',
        rule: '预设模块引用与收支仿真通过',
        detail: `净电力 ${analysis.netPowerW >= 0 ? '+' : ''}${Math.round(analysis.netPowerW)} W · 净输入 ${analysis.netInputs.length} 项 · 净输出 ${analysis.netOutputs.length} 项`,
      });
    }
  }

  // Build domain summaries
  const makeDomainSummary = (
    domain: AuditDomainId,
    label: string,
    totalEntities: number,
    findings: AuditFinding[],
  ): AuditDomainSummary => ({
    domain,
    label,
    totalEntities,
    passCount: findings.filter((f) => f.severity === 'pass').length,
    infoCount: findings.filter((f) => f.severity === 'info').length,
    warnCount: findings.filter((f) => f.severity === 'warn').length,
    errorCount: findings.filter((f) => f.severity === 'error').length,
    findings,
  });

  const domains: AuditDomainSummary[] = [
    makeDomainSummary('buildings', `建筑配方 (${BUILDINGS.length})`, BUILDINGS.length, buildingFindings),
    makeDomainSummary('critters', `小动物 (${CRITTERS.length})`, CRITTERS.length, critterFindings),
    makeDomainSummary('plants', `植物 (${WIKI_PLANTS.length})`, WIKI_PLANTS.length, plantFindings),
    makeDomainSummary('geysers', `间歇泉与火山 (${GEYSERS.length})`, GEYSERS.length, geyserFindings),
    makeDomainSummary(
      'recipes_modules',
      `食谱 / 副产 / 预设模块 (${FOOD_RECIPES.length + CRITTER_BYPRODUCT_PROCESSORS.length + PRODUCTION_MODULES.length})`,
      FOOD_RECIPES.length + CRITTER_BYPRODUCT_PROCESSORS.length + PRODUCTION_MODULES.length,
      recipeModuleFindings,
    ),
  ];

  const allFindings = domains.flatMap((d) => d.findings);

  return {
    generatedAt: new Date().toISOString(),
    totalEntities:
      BUILDINGS.length +
      CRITTERS.length +
      WIKI_PLANTS.length +
      GEYSERS.length +
      MATERIALS.length +
      FOOD_RECIPES.length +
      PRODUCTION_MODULES.length,
    totalChecks: allFindings.length,
    passCount: allFindings.filter((f) => f.severity === 'pass').length,
    infoCount: allFindings.filter((f) => f.severity === 'info').length,
    warnCount: allFindings.filter((f) => f.severity === 'warn').length,
    errorCount: allFindings.filter((f) => f.severity === 'error').length,
    domains,
  };
}
