import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCustomModuleAnalysis,
  createBlankCustomModule,
  createCustomModuleFromTemplate,
  registerModuleContributor,
  unregisterModuleContributor,
} from '../src/utils/workbenchCalc';
import { PRODUCTION_MODULES } from '../src/data/modules';
import {
  ensureContentPackLoaded,
  isContentPackLoaded,
  registerExternalContentPack,
  unregisterExternalContentPack,
} from '../src/data/contentPackRegistry';
import { getActiveBuildingMap, getBuildingRecipeGroupInfo } from '../src/data/activeCatalog';
import { createDefaultGeyserInstance } from '../src/data/geysers';
import { solveReverseProductionChain } from '../src/utils/reverseBalance';
import {
  BLUEPRINT_SHARE_PREFIX,
  decodeBlueprintShareCode,
  encodeBlueprintShareCode,
  migrateRawColonyPayload,
  parsePlannerImportText,
} from '../src/shell/stateMigrations';
import { resolveEntityIcon } from '../src/utils/entityIcons';
import type { ContentPackDocument } from '../src/data/sharedCatalog';
import type { DlcId } from '../src/types/oni';

test('1. Workbench 6-stage pipeline produces converged analysis across all 4 domain templates', () => {
  const domains = ['industrial', 'ranching', 'farming', 'hybrid'] as const;
  for (const domain of domains) {
    const tpl = PRODUCTION_MODULES.find((m) => m.domain === domain);
    assert.ok(tpl, `Expected a built-in template for domain ${domain}`);
    const mod = createCustomModuleFromTemplate(tpl);
    const dlcs: DlcId[] = tpl.dlcRequired.includes('base')
      ? [...tpl.dlcRequired]
      : ['base', ...tpl.dlcRequired];
    const res = computeCustomModuleAnalysis(mod, 1.0, dlcs);
    assert.equal(res.solverDiagnostics.converged, true, `${tpl.id} should converge`);
    assert.ok(res.allRows.length > 0, `${tpl.id} should have material flow rows`);
    assert.ok(res.wireTier.label.length > 0, `${tpl.id} should resolve wire tier`);
  }
});

test('2. Multi-slot shared physical machine caps combined raw duty > 100% proportionally', () => {
  const mod = createBlankCustomModule('industrial', 'Multi-Slot Overload Test');
  mod.buildings = [
    {
      instanceId: 'ref-1',
      buildingId: 'metal_refinery_steel',
      count: 1,
      uptimePercent: 70,
      supportEnabled: false,
      supportStacks: 1,
      extraRecipes: [{ slotId: 'slot-iron-1', buildingId: 'metal_refinery_iron', uptimePercent: 80 }],
    },
  ];
  const res = computeCustomModuleAnalysis(mod, 1.0, ['base']);
  const det = res.buildingDetails['ref-1'];
  assert.ok(det, 'Expected BuildingRuntimeDetail for ref-1');
  assert.equal(det.overloaded, true, 'Combined 150% raw demand must flag overloaded');
  assert.ok(
    Math.abs((det.rawTotalDemandPct ?? 0) - 150) < 0.01,
    `Expected rawTotalDemandPct ~150, got ${det.rawTotalDemandPct}`,
  );
  assert.ok(
    Math.abs(det.effectiveDutyPct - 100) < 0.05,
    `Expected effectiveDutyPct capped at 100, got ${det.effectiveDutyPct}`,
  );
  assert.equal(det.recommendedCount, 2, 'Recommended count for 150% should be 2');
});

test('3. Stage 2 flow solver converges on bidirectional closed loop with adaptive damping when needed', () => {
  // Construct a tightly coupled closed loop: Electrolyzer (demand on oxygen) + Water Sieve (supply)
  // + Hydrogen Generator (supply on H2) + Carbon Skimmer / Polluted Water recycle
  const mod = createBlankCustomModule('industrial', 'Bidirectional Loop');
  mod.presetFlows = [
    { id: 'pf-o2', direction: 'output', materialId: 'oxygen', amountPerCycle: 532.8 },
  ];
  mod.buildings = [
    {
      instanceId: 'el-1',
      buildingId: 'electrolyzer',
      count: 1,
      uptimePercent: 100,
      autoDutyFromFlow: true,
      autoDutyBasis: 'demand',
      autoDutyMaterialId: 'oxygen',
      supportEnabled: false,
      supportStacks: 1,
    },
    {
      instanceId: 'h2-1',
      buildingId: 'hydrogen_generator',
      count: 2,
      uptimePercent: 100,
      autoDutyFromFlow: true,
      autoDutyBasis: 'supply',
      supportEnabled: false,
      supportStacks: 1,
    },
    {
      instanceId: 'ws-1',
      buildingId: 'water_sieve',
      count: 1,
      uptimePercent: 100,
      autoDutyFromFlow: true,
      autoDutyBasis: 'demand',
      supportEnabled: false,
      supportStacks: 1,
    },
  ];
  const res = computeCustomModuleAnalysis(mod, 1.0, ['base']);
  assert.equal(res.solverDiagnostics.converged, true, 'Bidirectional loop must converge');
  assert.ok(
    res.solverDiagnostics.maxResidualPct < 0.01,
    `Residual should be < 0.01%, got ${res.solverDiagnostics.maxResidualPct}`,
  );
  assert.ok(Math.abs(res.buildingDetails['el-1'].effectiveDutyPct - 100) < 0.1);
  assert.ok(Math.abs(res.buildingDetails['h2-1'].effectiveDutyPct - 56) < 0.2);
  assert.ok(Math.abs(res.buildingDetails['ws-1'].effectiveDutyPct - 20) < 0.2);
});

test('4. Stage 5 pre-thermal incremental cache reuses Stages 1-4 & 6 when only coolingTargetTempC changes', () => {
  const mod = createBlankCustomModule('industrial', 'Thermal Cache Test');
  mod.coolingTargetTempC = 35;
  mod.buildings = [
    {
      instanceId: 'ref-cool',
      buildingId: 'metal_refinery_steel',
      count: 1,
      uptimePercent: 50,
      supportEnabled: false,
      supportStacks: 1,
    },
  ];
  const geyser = createDefaultGeyserInstance('cool_steam_vent');
  mod.geysers = [geyser];

  const res35 = computeCustomModuleAnalysis(mod, 1.0, ['base']);
  // Mutate only coolingTargetTempC on a shallow clone preserving entity array references
  const mod20 = { ...mod, coolingTargetTempC: 20 };
  const res20 = computeCustomModuleAnalysis(mod20, 1.0, ['base']);

  // Pre-thermal summary & diagnostics must remain identical (cache hit on Stages 1-4 & 6)
  assert.strictEqual(res20.netInputs, res35.netInputs, 'Pre-thermal netInputs reference should be reused');
  assert.strictEqual(res20.bom, res35.bom, 'Pre-thermal BOM reference should be reused');
  // Stage 5 cooling analysis must recompute with higher load at 20°C vs 35°C
  assert.equal(res20.coolingAnalysis.targetTempC, 20);
  assert.ok(
    res20.coolingAnalysis.totalHeatKdtu > res35.coolingAnalysis.totalHeatKdtu,
    'Cooling heat load at 20°C must exceed load at 35°C',
  );
});

test('5. ContentPackRegistry lazily loads industrial_rev and supports dynamic external packs', async () => {
  const loaded = await ensureContentPackLoaded('industrial_rev');
  assert.ok(loaded, 'industrial_rev pack should load');
  assert.equal(isContentPackLoaded('industrial_rev'), true);
  const irMap = getActiveBuildingMap(['base', 'industrial_rev']);
  assert.ok(irMap['ir_arc_furnace_steel'], 'IR building should be active after pack load');

  // Verify SSOT machineGroups indexing
  const grp = getBuildingRecipeGroupInfo('metal_refinery_steel', ['base']);
  assert.ok(grp && grp.groupId === 'metal_refinery', 'SSOT machineGroup should resolve');

  // Register and unregister a synthetic external mod pack dynamically
  const syntheticPack: ContentPackDocument = {
    schemaVersion: 'ONI-ContentPack-1.0',
    packId: 'test_custom_pack',
    displayName: 'Test External Pack',
    materials: [
      {
        id: 'test_unobtainium',
        name: '测试奇异矿',
        enName: 'Test Unobtainium',
        state: 'solid',
        dlc: 'base',
        shc: 1.0,
        tc: 10.0,
        freezeTemp: null,
        boilTemp: null,
        category: '测试',
        note: 'synthetic test material',
      },
    ],
    buildings: [
      {
        id: 'test_unobtainium_maker',
        name: '奇异矿合成机',
        enName: 'Unobtainium Maker',
        category: 'refining',
        dlc: 'base',
        powerW: 240,
        heatKdtu: 4,
        defaultUptime: 1,
        inputs: [{ materialId: 'water', amountPerCycle: 100 }],
        outputs: [{ materialId: 'test_unobtainium', amountPerCycle: 50 }],
        construction: [{ materialId: 'steel', amountKg: 200 }],
      },
    ],
  };

  registerExternalContentPack(syntheticPack);
  const activeWithCustom = getActiveBuildingMap(['base']);
  assert.ok(activeWithCustom['test_unobtainium_maker'], 'Dynamic external pack building should appear');

  const removed = unregisterExternalContentPack('test_custom_pack');
  assert.equal(removed, true);
  const activeAfterRemove = getActiveBuildingMap(['base']);
  assert.equal(activeAfterRemove['test_unobtainium_maker'], undefined, 'Unregistered pack building should vanish');
});

test('6. ModuleContributor extensibility hook injects custom flows/power/heat and cleans up', () => {
  const hookId = 'test-custom-contributor';
  registerModuleContributor(hookId, () => ({
    outputs: [{ materialId: 'oxygen', amountPerCycle: 120 }],
    powerConsumedW: 100,
    heatKdtu: 5,
  }));

  try {
    const mod = createBlankCustomModule('industrial', 'Contributor Test');
    const res = computeCustomModuleAnalysis(mod, 1.0, ['base']);
    const o2 = res.netOutputs.find((r) => r.materialId === 'oxygen');
    assert.ok(o2 && Math.abs(o2.net - 120) < 0.01, 'Contributor oxygen output should appear');
    assert.ok(Math.abs(res.powerConsumedW - 100) < 0.01, 'Contributor power should be added');
  } finally {
    unregisterModuleContributor(hookId);
  }
});

test('7. Reverse balancer uses SSOT preferredProducers/naturalLeafMaterials and reports closed-loop feedback', () => {
  const res = solveReverseProductionChain({
    targetMaterialId: 'oxygen',
    targetAmountPerCycle: 532.8,
    enabledDlcs: ['base'],
    maxDepth: 2,
    roundUp: true,
  });
  assert.ok(
    res.aggregatedUnits.some((u) => u.candidate.entityId === 'electrolyzer'),
    'SSOT preferred producer for oxygen should select electrolyzer',
  );
  // Water is a naturalLeafMaterial in SSOT, so at depth 1 it should stop as external by default
  const waterStep = res.steps.find((s) => s.materialId === 'water');
  assert.ok(waterStep && waterStep.stoppedReason === 'external', 'water should stop as natural leaf');
  assert.ok(Array.isArray(res.loopFeedbackRows), 'loopFeedbackRows array should always be populated');
});

test('8. State migrations (v1.0 -> v1.2) and ONI1: blueprint share code round-trip losslessly', () => {
  const legacyV10 = {
    version: 'ONI-U60-Planner-1.0',
    enabledDlcs: ['spaced_out', 'spaced_out'],
    duplicants: { normalCount: 12 },
    customModules: [{ id: 'm1', name: '旧模块', domain: 'industrial', buildings: [] }],
  };

  const migrated = migrateRawColonyPayload(legacyV10);
  assert.equal(migrated.migratedFrom, 'ONI-U60-Planner-1.0');
  assert.ok(migrated.warnings.length > 0, 'v1.0 migration should record an info warning');
  assert.deepEqual(migrated.payload.enabledDlcs, ['base', 'spaced_out']);
  assert.equal(migrated.payload.stochasticYieldMode, 'expected');
  assert.ok(Array.isArray(migrated.payload.plants));
  assert.ok(Array.isArray(migrated.payload.customModules?.[0]?.presetFlows));

  const code = encodeBlueprintShareCode(legacyV10);
  assert.ok(code.startsWith(BLUEPRINT_SHARE_PREFIX), 'Share code must start with ONI1:');
  const decoded = decodeBlueprintShareCode(code);
  assert.deepEqual(decoded, legacyV10, 'Decoded share code must match original payload');

  const parsedShare = parsePlannerImportText(code);
  assert.equal(parsedShare.ok, true);
  if (parsedShare.ok) {
    assert.equal(parsedShare.format, 'share_code');
    assert.deepEqual(parsedShare.data, legacyV10);
  }
});

test('9. Compact icons-index.json resolves entity icon URLs correctly', () => {
  const waterIcon = resolveEntityIcon('material', 'water');
  assert.equal(waterIcon.status, 'ready');
  assert.ok(
    waterIcon.url && (waterIcon.url.includes('water.webp') || waterIcon.url.includes('water.png')),
    `Expected resolved water icon URL, got ${waterIcon.url}`,
  );
  const missingIcon = resolveEntityIcon('material', '__nonexistent_material_id__');
  assert.equal(missingIcon.url, null, 'Unknown entity should gracefully return null');
  assert.equal(missingIcon.status, 'placeholder');
});
