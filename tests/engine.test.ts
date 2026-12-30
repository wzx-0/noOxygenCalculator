import { formatAutomationSettingNote,
  mergeAutomationSettingWithNote, getAutomationControlSpec, parseAutomationSetting } from '../src/utils/blueprint/automationSettings';
import { analyzePipeFlow } from '../src/utils/blueprint/pipeFlowAnalyzer';
import {
  analyzeBlueprintRockets,
  ROCKET_ENGINE_SPECS,
} from '../src/utils/blueprint/rocketAnalyzer';
import { getMaterialBuildBonusInfo } from '../src/data/blueprintConstruction';
import {
  BLUEPRINT_CATEGORY_META,
  CONDUIT_VARIANTS_BY_LAYER,
  VANILLA_PLANORDER_INDEX,
} from '../src/data/blueprintCatalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCoolingEquipmentToModule,
  computeCustomModuleAnalysis,
  computeModuleCritterFoodKcal,
  computeWorkbenchAnalysis,
  createBlankCustomModule,
  createCustomModuleFromTemplate,
  DEFAULT_PIPE_WIRE_FACTOR,
  formatFlowOutputTemp,
  registerModuleContributor,
  unregisterModuleContributor,
} from '../src/utils/workbenchCalc';
import { computeColonyBalance } from '../src/utils/calc/colonyBalance';
import { buildWikiGraphDataset } from '../src/data/wikiGraph';
import { computeCritterEggAndSpaceMetrics, formatFoodDualHint } from '../src/utils/calculations';
import {
  buildPlantsByOutputMaterial,
  buildCrittersByFeedMaterial,
  buildCrittersByLivePlantId,
} from '../src/utils/calc/ecoIndexes';
import { computeRanchForwardSummary } from '../src/utils/calc/ranchForwardSummary';
import {
  REC_GROUP_AVAILABLE,
  REC_GROUP_DEFICIT,
  buildBuildingPickerOptions,
  buildColonyPickerContext,
  buildCritterPickerOptions,
  buildPlantPickerOptions,
  buildWorkbenchPickerContext,
  decodePickerSelection,
  resolveEffectivePickerValue,
  resolvePickerAddPlan,
} from '../src/utils/entityPickerOptions';
import { PRODUCTION_MODULES } from '../src/data/modules';
import {
  ensureContentPackLoaded,
  isContentPackLoaded,
  registerExternalContentPack,
  unregisterExternalContentPack,
} from '../src/data/contentPackRegistry';
import { getActiveBuildingMap, getBuildingRecipeGroupInfo } from '../src/data/activeCatalog';
import { createDefaultGeyserInstance, resolveGeyserPhaseOutputs } from '../src/data/geysers';
import { solveReverseProductionChain } from '../src/utils/reverseBalance';
import {
  BLUEPRINT_COMPRESSED_SHARE_PREFIX,
  BLUEPRINT_SHARE_PREFIX,
  decodeBlueprintShareCode,
  decodeBlueprintShareCodeAsync,
  encodeBlueprintShareCode,
  encodeBlueprintShareCodeAsync,
  migrateRawColonyPayload,
  parsePlannerImportText,
  parsePlannerImportTextAsync,
} from '../src/shell/stateMigrations';
import {
  createInitialModuleHistoryState,
  moduleHistoryReducer,
} from '../src/shell/moduleHistoryReducer';
import {
  CLOUD_CHUNK_MAX_BYTES,
  CLOUD_META_KEY,
  type CloudKvBackend,
  type CloudSyncPayload,
  classifyCloudSyncError,
  computeSyncContentHash,
  decideCloudSyncAction,
  readCloudSnapshot,
  splitUtf8String,
  utf8ByteLength,
  writeCloudSnapshot,
} from '../src/shell/cloudSync';
import { createDefaultColonyState } from '../src/shell/colonyState';
import fs from 'node:fs';
import path from 'node:path';
import bpAtlasMap from '../shared/runtime/bp-atlas-map.json';
import { ICONS_INDEX, resolveEntityIcon } from '../src/utils/entityIcons';
import { PLANT_MUTATIONS, WIKI_PLANTS, WIKI_PLANT_MAP } from '../src/data/plants';
import {
  CONDUIT_VARIANT_SPECS,
  getBlueprintCatalog,
  getBlueprintDefMap,
  WIRE_TIER_SPECS,
} from '../src/data/blueprintCatalog';
import {
  getSelectableMaterialsForCategory,
  isMaterialAllowedForCategory,
  patchBuildingSlotMaterial,
  resolveBuildingConstruction,
  resolveConduitConstruction,
  resolveEffectiveSlotMaterialId,
} from '../src/data/blueprintConstruction';
import {
  computeCopySettingsPatch,
  createDefaultCopyScope,
} from '../src/utils/blueprint/copySettings';
import {
  computeBlueprintBom,
  computeRecipeQueueWeights,
  extractWorkbenchEntitiesFromBlueprint,
} from '../src/utils/blueprint/workbenchSync';
import { BLUEPRINT_PRESETS } from '../src/data/blueprintPresets';
import {
  applyConduitPath,
  applyDeleteTarget,
  applyRegionPaste,
  batchEraseInRect,
  buildLiquidLockRegion,
  canPlaceGasAt,
  canPlaceLiquidAt,
  cellKey,
  collectConnectedConduitKeys,
  collectConnectedEdgesInRect,
  computeOrthogonalPath,
  computeRectCells,
  CONDUIT_OVERLAY_BUILDING_LAYERS,
  disconnectConduitEdge,
  disconnectConduitEdgesInRect,
  expandDocToCoverBounds,
  extractBlueprintRegion,
  findConnectedLayersAcrossEdge,
  getBlueprintContentBounds,
  getTransformedPorts,
  hitTestBuildingAt,
  mirrorBlueprintRegionHorizontal,
  mirrorBlueprintRegionVertical,
  mirrorSelectedBuildingsInPlace,
  nearestEdgeInCell,
  nudgeSelectedBuildings,
  OVERVIEW_HIT_LAYER_ORDER,
  rasterizeGridLine,
  resizeBlueprintByMargins,
  resizeBlueprintToSize,
  resolveDeleteTargetAtCell,
  rotateBlueprintRegion90,
  stripReplaceableWallTiles,
  trimBlueprintToContent,
  validateBuildingPlacement,
  validateCritterPlacement,
  validatePlantPlacement,
  validateRegionPaste,
} from '../src/utils/blueprint/geometry';
import { DIR_E, DIR_N, DIR_S, DIR_W } from '../src/types/blueprint';
import { analyzeBlueprintRooms, computeCritterRoomCapacity } from '../src/utils/blueprint/roomAnalyzer';
import {
  HANGING_ONLY_PLANT_IDS,
  applySeedToPlanterInDoc,
  findPlanterForPlant,
  getCompatibleSeedsForPlanter,
  getPlantFootprint,
  getPlantOccupiedCells,
  getPlantRadiationSpec,
  getSeedEntryBySeedId,
  isSeedNativelyCompatible,
} from '../src/utils/blueprint/plantRegistry';
import {
  computeAutoSweeperReachCells,
  computeLightCoverageCells,
  computeSweeperSolidCells,
  extractAutomationSetpointTag,
} from '../src/utils/blueprint/canvasRenderer';
import { analyzeBlueprintPower } from '../src/utils/blueprint/powerAnalyzer';
import { analyzeBlueprintConnectivity } from '../src/utils/blueprint/connectivityAnalyzer';
import {
  analyzeBlueprintWithWorkbench,
  buildPendingChecklistFromModule,
  buildSyncedWorkbenchModuleFromBlueprint,
  computeBlueprintWorkbenchDiff,
} from '../src/utils/blueprint/workbenchSync';
import {
  createBlankBlueprintDocument,
  decodeSingleBlueprintShareCodeAsync,
  encodeSingleBlueprintShareCodeAsync,
  sanitizeBlueprintDocument,
} from '../src/utils/blueprint/shareCode';
import {
  compressBlueprintsV2String,
  decompressBlueprintsV2String,
  exportToBlueprintsV2Json,
  importFromBlueprintsV2,
  isBlueprintsV2Payload,
  oniFlagsToWebConnections,
  oniOrientationToWeb,
  parseBlueprintsV2Payload,
  webConnectionsToOniFlags,
  webTransformToOniOrientation,
} from '../src/utils/blueprint/blueprintsV2Codec';
import {
  materialIdToSimHash,
  sdbmLower,
  simHashToMaterialId,
} from '../src/utils/blueprint/oniSimHash';
import {
  formatStorageFilterBadge,
  hasAutomatableComponent,
  parseTreeFilterableTags,
  serializeTreeFilterableTags,
  supportsSweepOnlyToggle,
} from '../src/utils/blueprint/storageFilterCatalog';
import {
  collectBlueprintBuildingList,
  collectBlueprintMaterialUsage,
  replaceBlueprintMaterialGlobally,
} from '../src/utils/blueprint/materialReplacer';
import { sanitizeLoadedColonyState } from '../src/shell/colonyState';
import { CRITTERS, CRITTER_MAP } from '../src/data/critters';
import { getEffectivePlantEnvSpec } from '../src/data/envSpecs';
import { canPlantMutate, computePlantEffectiveRates } from '../src/utils/plantGrowth';
import { mergeDraftIntoColonyLedger } from '../src/utils/ranchDraftMerge';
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

test('9. Compact icons-index.json resolves entity icon atlas rects and bp-atlas-map stays in bounds', () => {
  assert.equal(ICONS_INDEX.mode, 'atlas');
  assert.ok(ICONS_INDEX.sheets && ICONS_INDEX.sheets.length >= 1, 'Expected at least one entity icon atlas sheet');
  const waterIcon = resolveEntityIcon('material', 'water');
  assert.equal(waterIcon.status, 'ready');
  assert.ok(waterIcon.atlas, 'Expected atlas rect for water icon');
  assert.ok(
    waterIcon.url && /^\.\/a\/i\d+\.webp(?:\?v=[\w.-]+)?$/.test(waterIcon.url),
    `Expected atlas sheet URL like ./a/i0.webp, got ${waterIcon.url}`,
  );
  if (waterIcon.atlas) {
    assert.ok(waterIcon.atlas.x >= 0 && waterIcon.atlas.y >= 0);
    assert.ok(waterIcon.atlas.x + waterIcon.atlas.w <= waterIcon.atlas.sheetW);
    assert.ok(waterIcon.atlas.y + waterIcon.atlas.h <= waterIcon.atlas.sheetH);
  }
  const missingIcon = resolveEntityIcon('material', '__nonexistent_material_id__');
  assert.equal(missingIcon.url, null, 'Unknown entity should gracefully return null');
  assert.equal(missingIcon.atlas, undefined);
  assert.equal(missingIcon.status, 'placeholder');

  // Verify every blueprint sprite/tile/conduit/port rect stays within its sheet dimensions
  for (const [sid, entry] of Object.entries(bpAtlasMap.sprites)) {
    const [sIdx, x, y, w, h] = entry as [number, number, number, number, number];
    const sheet = bpAtlasMap.sheets[sIdx];
    assert.ok(sheet, `Blueprint sprite ${sid} references missing sheet ${sIdx}`);
    assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0, `Invalid rect for sprite ${sid}`);
    assert.ok(x + w <= sheet.w && y + h <= sheet.h, `Sprite ${sid} overflows ${sheet.url}`);
  }
  const ss = bpAtlasMap.structSheet;
  for (const [tid, [x, y]] of Object.entries(bpAtlasMap.tiles) as Array<[string, [number, number]]>) {
    assert.ok(x >= 0 && y >= 0 && x + ss.tilePx <= ss.w && y + ss.tilePx <= ss.h, `Tile ${tid} overflows ${ss.url}`);
  }
  for (const [cid, [x, y]] of Object.entries(bpAtlasMap.conduits) as Array<[string, [number, number]]>) {
    assert.ok(x >= 0 && y >= 0 && x + ss.tilePx <= ss.w && y + ss.tilePx <= ss.h, `Conduit ${cid} overflows ${ss.url}`);
  }
  for (const [pid, [x, y, w, h]] of Object.entries(bpAtlasMap.ports) as Array<[string, [number, number, number, number]]>) {
    assert.ok(x >= 0 && y >= 0 && x + w <= ss.w && y + h <= ss.h, `Port ${pid} overflows ${ss.url}`);
  }

  // Verify Web and Heybox public/a/ contain identical real WebP files (zero symlinks)
  const webAtlasDir = path.resolve(process.cwd(), 'public', 'a');
  const miniAtlasDir = path.resolve(process.cwd(), 'heybox-miniapp', 'public', 'a');
  const webFiles = fs.readdirSync(webAtlasDir).sort();
  assert.ok(webFiles.length >= 4 && webFiles.every((f) => f.endsWith('.webp')));
  if (fs.existsSync(miniAtlasDir)) {
    const miniFiles = fs.readdirSync(miniAtlasDir).sort();
    assert.deepEqual(miniFiles, webFiles, 'heybox-miniapp/public/a must match public/a');
    for (const f of miniFiles) {
      assert.equal(fs.lstatSync(path.join(miniAtlasDir, f)).isSymbolicLink(), false, `${f} must not be a symlink`);
    }
  }
});

test('10. Spaced Out! plant mutations cover all 10 Wiki variants with accurate yields, consumption, and Chinese units', () => {
  assert.equal(PLANT_MUTATIONS.length, 11, 'Expected original + 10 official Wiki mutations');

  const mealwood = WIKI_PLANT_MAP['plant_mealwood'];
  const blossom = WIKI_PLANT_MAP['plant_bristle_blossom'];
  const balmLily = WIKI_PLANT_MAP['plant_balm_lily'];
  const saltvine = WIKI_PLANT_MAP['plant_dasha_saltvine'];
  const arborTree = WIKI_PLANT_MAP['plant_arbor_tree'];
  assert.ok(mealwood && blossom && balmLily && saltvine && arborTree);

  // Wild + Exuberant (rottenHeaps): 0.25 * 4.0 = 1.0x speed, 0 fertilizer, +4 kg rot_pile per harvest (3 cycles)
  const wildExub = computePlantEffectiveRates(mealwood, {
    count: 3,
    wild: true,
    mutation: 'rottenHeaps',
    spacedOutEnabled: true,
  });
  assert.ok(Math.abs(wildExub.harvestFrequencyMultiplier - 1.0) < 1e-4);
  assert.equal(wildExub.inputs.length, 0);
  const rotPile = wildExub.outputs.find((o) => o.materialId === 'rot_pile');
  assert.ok(rotPile && Math.abs(rotPile.amountPerCycle - 4.0) < 1e-4, '3 wild exuberant mealwoods -> 4 kg/cycle rot_pile');
  assert.ok(wildExub.mutationSpec.germsNote?.includes('10,000'));

  // Domestic Exuberant (rottenHeaps): 4.0x speed, 1.5x fertilizer, forced dark (0 勒克斯)
  const domExub = computePlantEffectiveRates(mealwood, {
    count: 1,
    wild: false,
    mutation: 'rottenHeaps',
    spacedOutEnabled: true,
  });
  assert.ok(Math.abs(domExub.harvestFrequencyMultiplier - 4.0) < 1e-4);
  assert.ok(Math.abs((domExub.effectiveGrowthCycles ?? 0) - 0.75) < 1e-4);
  const domDirt = domExub.inputs.find((i) => i.materialId === 'dirt');
  assert.ok(domDirt && Math.abs(domDirt.amountPerCycle - 15.0) < 1e-4, 'Domestic exuberant dirt = 10 * 1.5 = 15 kg/cycle');

  // Superspecialized (extremelyTight): yield 2.0x, -80% temp width
  const superBlossom = computePlantEffectiveRates(blossom, {
    count: 1,
    wild: false,
    mutation: 'extremelyTight',
    spacedOutEnabled: true,
  });
  assert.ok(Math.abs(superBlossom.yieldFactor - 2.0) < 1e-4);
  const baseBerry = blossom.outputs.find((o) => o.materialId === 'bristle_berry')!.amountPerCycle;
  const superBerry = superBlossom.outputs.find((o) => o.materialId === 'bristle_berry')!.amountPerCycle;
  assert.ok(Math.abs(superBerry - baseBerry * 2.0) < 1e-4);

  // Licey (bonusLice): +1 meal_lice per harvest + gas absorption unaffected by fertilizerUsageMod
  const liceyLily = computePlantEffectiveRates(balmLily, {
    count: 12,
    wild: false,
    mutation: 'bonusLice',
    spacedOutEnabled: true,
  });
  const bonusLiceOut = liceyLily.outputs.find((o) => o.materialId === 'meal_lice');
  assert.ok(bonusLiceOut && Math.abs(bonusLiceOut.amountPerCycle - 1.0) < 1e-4, '12 licey balm lilies (12c) -> 1 meal_lice/cycle');

  const liceySaltvine = computePlantEffectiveRates(saltvine, {
    count: 1,
    wild: false,
    mutation: 'bonusLice',
    spacedOutEnabled: true,
  });
  const baseChlorine = saltvine.inputs.find((i) => i.materialId === 'chlorine')!.amountPerCycle;
  const baseSand = saltvine.inputs.find((i) => i.materialId === 'sand')!.amountPerCycle;
  const effChlorine = liceySaltvine.inputs.find((i) => i.materialId === 'chlorine')!.amountPerCycle;
  const effSand = liceySaltvine.inputs.find((i) => i.materialId === 'sand')!.amountPerCycle;
  assert.ok(Math.abs(effChlorine - baseChlorine) < 1e-4, 'Gas absorption must NOT scale by fertilizerUsageMod');
  assert.ok(Math.abs(effSand - baseSand * 1.25) < 1e-4, 'Solid fertilizer must scale by 1.25x for bonusLice');

  // Remaining mutations: Leafy, Wildish, Easygoing, Bountiful, Blooming, Juicy Fruits
  const leafy = computePlantEffectiveRates(mealwood, { count: 1, wild: false, mutation: 'sunnySpeed', spacedOutEnabled: true });
  assert.ok(Math.abs(leafy.harvestFrequencyMultiplier - 2.0) < 1e-4);
  const wildish = computePlantEffectiveRates(mealwood, { count: 1, wild: false, mutation: 'slowBurn', spacedOutEnabled: true });
  assert.ok(Math.abs((wildish.effectiveGrowthCycles ?? 0) - 13.5) < 1e-4);
  assert.ok(Math.abs(wildish.inputs[0].amountPerCycle - 1.0) < 1e-4);
  const easygoing = computePlantEffectiveRates(mealwood, { count: 1, wild: false, mutation: 'moderatelyLoose', spacedOutEnabled: true });
  assert.ok(Math.abs(easygoing.yieldFactor - 0.75) < 1e-4);
  assert.ok(Math.abs(easygoing.inputs[0].amountPerCycle - 5.0) < 1e-4);
  const bountiful = computePlantEffectiveRates(mealwood, { count: 1, wild: false, mutation: 'loadedWithFruit', spacedOutEnabled: true });
  assert.ok(Math.abs(bountiful.yieldFactor - 2.0) < 1e-4);
  assert.ok(Math.abs(bountiful.inputs[0].amountPerCycle - 12.0) < 1e-4);

  // Non-mutatable plant stays original
  assert.equal(canPlantMutate(arborTree), false);
  const arborAttempt = computePlantEffectiveRates(arborTree, {
    count: 1,
    wild: false,
    mutation: 'extremelyTight',
    spacedOutEnabled: true,
  });
  assert.equal(arborAttempt.mutation, 'original');

  // Dynamic Chinese env specs (拉德 / 勒克斯, zero English rad/Lux)
  const exubEnv = getEffectivePlantEnvSpec('plant_mealwood', 'rottenHeaps', true);
  assert.ok(exubEnv?.lightLux?.includes('0 勒克斯'), `Expected 0 勒克斯, got ${exubEnv?.lightLux}`);
  assert.ok(exubEnv?.radiationNote?.includes('250 拉德/周期'), `Expected 250 拉德/周期, got ${exubEnv?.radiationNote}`);
  assert.equal(/lux|rad/i.test(`${exubEnv?.lightLux || ''} ${exubEnv?.radiationNote || ''} ${(exubEnv?.mutationTags || []).map((t) => t.label).join(' ')}`), false);

  const leafyEnv = getEffectivePlantEnvSpec('plant_mealwood', 'sunnySpeed', true);
  assert.ok(leafyEnv?.lightLux?.includes('1,000 勒克斯'));
  const bountifulEnv = getEffectivePlantEnvSpec('plant_mealwood', 'loadedWithFruit', true);
  assert.ok(bountifulEnv?.lightLux?.includes('200 勒克斯'));
  assert.ok(bountifulEnv?.mutationTags?.some((t) => t.label.includes('采摘耗时')));
  const bloomEnv = getEffectivePlantEnvSpec('plant_mealwood', 'blooms', true);
  assert.ok(bloomEnv?.mutationTags?.some((t) => t.label.includes('装饰 +20')));
  const juicyEnv = getEffectivePlantEnvSpec('plant_mealwood', 'heavyFruit', true);
  assert.ok(juicyEnv?.mutationTags?.some((t) => t.label.includes('自动掉落')));

  const superEnv = getEffectivePlantEnvSpec('plant_bristle_blossom', 'extremelyTight', true);
  const baseEnv = getEffectivePlantEnvSpec('plant_bristle_blossom', 'original', true);
  assert.ok(superEnv && baseEnv);
  assert.ok(
    Math.abs((superEnv.maxTempC - superEnv.minTempC) - (baseEnv.maxTempC - baseEnv.minTempC) * 0.2) < 0.05,
    'Superspecialized must narrow temperature width by 80%',
  );
});

test('11. Plant mutations fall back cleanly when Spaced Out! DLC is disabled & stay distinct on ledger merge', () => {
  const mod = createBlankCustomModule('farming', 'DLC Gating Plant Mutation');
  mod.plants = [
    {
      uid: 'p1',
      plantId: 'plant_bristle_blossom',
      count: 2,
      wild: false,
      mutation: 'extremelyTight',
    },
  ];
  const withDlc = computeCustomModuleAnalysis(mod, 1.0, ['base', 'spaced_out']);
  const withoutDlc = computeCustomModuleAnalysis(mod, 1.0, ['base']);
  const berryWith = withDlc.netOutputs.find((r) => r.materialId === 'bristle_berry')?.net ?? 0;
  const berryWithout = withoutDlc.netOutputs.find((r) => r.materialId === 'bristle_berry')?.net ?? 0;
  assert.ok(Math.abs(berryWith - berryWithout * 2) < 1e-4, 'Spaced Out! disabled must fall back to normal yield');

  // Ranch draft merge must keep normal and mutated plants as separate entries
  const merged = mergeDraftIntoColonyLedger(
    [],
    [{ instanceId: 'l1', plantId: 'plant_mealwood', count: 5, wild: false }],
    [],
    [{ instanceId: 'd1', plantId: 'plant_mealwood', count: 3, wild: false, mutation: 'rottenHeaps' }],
  );
  assert.equal(merged.nextPlants.length, 2, 'Normal and mutated plants must not collapse into one row');
  assert.equal(merged.plantsAdded, 1);
  assert.equal(merged.nextPlants[1].mutation, 'rottenHeaps');
});

test('12. Steam Turbine picker deduplicates and open-steam cooling outputs 95°C water in net balance without double-counting heat', () => {
  // Picker should expose a single Steam Turbine entry defaulting to open-steam steam_turbine
  const activeBuildings = Object.values(getActiveBuildingMap(['base']));
  const pickerOptions = buildBuildingPickerOptions(activeBuildings);
  const turbineOptions = pickerOptions.filter((o) => o.label === '蒸汽涡轮机');
  assert.equal(turbineOptions.length, 1, 'Expected exactly 1 蒸汽涡轮机 entry in building picker');
  assert.equal(turbineOptions[0].value, 'steam_turbine', 'Default 蒸汽涡轮机 picker value must be steam_turbine');

  const groupInfo = getBuildingRecipeGroupInfo('steam_turbine', ['base']);
  assert.ok(groupInfo, 'steam_turbine should belong to a machineGroup');
  assert.deepEqual(
    groupInfo!.options.map((r) => r.buildingId),
    ['steam_turbine', 'steam_turbine_closed_loop'],
    'steam_turbine group should contain open-steam and closed-loop recipes only',
  );

  // 5x geotuned Salt Water Geyser (195°C -> steam + salt)
  const mod = createBlankCustomModule('industrial', '5x Geotuned Salt Water Geyser');
  mod.geysers = [createDefaultGeyserInstance('salt_water_geyser', '盐水泉', 5)];
  const before = computeCustomModuleAnalysis(mod, 1.0, ['base']);
  assert.equal(before.coolingAnalysis.hasOpenSteamSource, true);
  const steamBefore = before.netOutputs.find((r) => r.materialId === 'steam');
  const saltBefore = before.netOutputs.find((r) => r.materialId === 'salt');
  assert.ok(steamBefore && steamBefore.net > 3000, '5x geotuned salt water geyser should emit >3000 kg/c steam');
  assert.equal(steamBefore!.outputTempC, 195);
  assert.equal(saltBefore?.outputTempC, 195);

  // Clicking 1-click cooling Steam Turbine button should add open-steam steam_turbine with auto-duty
  const withTurbines = applyCoolingEquipmentToModule(
    mod,
    'steam_turbine',
    before.coolingAnalysis.recommendedTurbines,
    before.coolingAnalysis.exactTurbines,
    before.coolingAnalysis.hasOpenSteamSource,
  );
  assert.equal(withTurbines.buildings.length, 1);
  assert.equal(withTurbines.buildings[0].buildingId, 'steam_turbine');
  assert.equal(withTurbines.buildings[0].autoDutyFromFlow, true);

  const after = computeCustomModuleAnalysis(withTurbines, 1.0, ['base']);
  const waterAfter = after.netOutputs.find((r) => r.materialId === 'water');
  const steamNetAfter = after.netOutputs.find((r) => r.materialId === 'steam');
  const steamInternalAfter = after.internalFlows.find((r) => r.materialId === 'steam');
  assert.ok(waterAfter, 'Condensed water from Steam Turbine must appear in netOutputs');
  assert.ok(
    Math.abs(waterAfter!.net - steamBefore!.net) < 0.5,
    `Expected net water (~${steamBefore!.net}) to match consumed steam, got ${waterAfter!.net}`,
  );
  assert.equal(waterAfter!.outputTempC, 95, 'Steam Turbine water output temperature must be 95°C');
  assert.equal(steamNetAfter, undefined, 'Steam should be fully consumed internally');
  assert.ok(steamInternalAfter && Math.abs(steamInternalAfter.internalUsed - steamBefore!.net) < 0.5);
  // Cooling heat must NOT double-count 95°C water when steam is already accounted for
  assert.ok(
    Math.abs(after.coolingAnalysis.totalHeatKdtu - before.coolingAnalysis.totalHeatKdtu) < 0.5,
    `Cooling heat should remain stable (${before.coolingAnalysis.totalHeatKdtu} vs ${after.coolingAnalysis.totalHeatKdtu})`,
  );
  assert.equal(after.coolingAnalysis.recommendedTurbines, before.coolingAnalysis.recommendedTurbines);

  // Non-steam hot module (Iron Volcano) must still add closed-loop steam_turbine_closed_loop
  const volcanoMod = createBlankCustomModule('industrial', 'Iron Volcano Closed Loop');
  volcanoMod.geysers = [createDefaultGeyserInstance('iron_volcano', '铁火山', 0)];
  const volcanoAnalysis = computeCustomModuleAnalysis(volcanoMod, 1.0, ['base']);
  assert.equal(volcanoAnalysis.coolingAnalysis.hasOpenSteamSource, false);
  const volcanoWithTurbine = applyCoolingEquipmentToModule(
    volcanoMod,
    'steam_turbine',
    volcanoAnalysis.coolingAnalysis.recommendedTurbines,
    volcanoAnalysis.coolingAnalysis.exactTurbines,
    volcanoAnalysis.coolingAnalysis.hasOpenSteamSource,
  );
  assert.equal(volcanoWithTurbine.buildings[0].buildingId, 'steam_turbine_closed_loop');
  assert.equal(volcanoWithTurbine.buildings[0].autoDutyFromFlow, false);
});

test('13. WorkbenchFlowRow tracks single-source and multi-source weighted output temperatures', () => {
  const mod = createBlankCustomModule('industrial', 'Mixed Water Temp Test');
  // 1x Steam Turbine (1200 kg/c water @ 95°C) + 1x Cool Slush Geyser (polluted_water @ -10°C) + 1x Salt Water Geyser (salt_water @ 95°C) + 1x Water Geyser (water @ 95°C)
  mod.buildings = [
    {
      instanceId: 'st-1',
      buildingId: 'steam_turbine',
      count: 1,
      uptimePercent: 100,
      supportEnabled: false,
      supportStacks: 1,
    },
    {
      instanceId: 'ng-1',
      buildingId: 'natural_gas_generator',
      count: 1,
      uptimePercent: 100,
      supportEnabled: false,
      supportStacks: 1,
    },
  ];
  mod.geysers = [createDefaultGeyserInstance('cool_slush_geyser', '低温泥浆泉', 0)];
  const res = computeCustomModuleAnalysis(mod, 1.0, ['base']);

  const waterRow = res.netOutputs.find((r) => r.materialId === 'water');
  assert.equal(waterRow?.outputTempC, 95);
  assert.equal(formatFlowOutputTemp(waterRow!)?.label, '95°C');

  // Polluted Water comes from both Natural Gas Generator (40°C) and Cool Slush Geyser (-10°C)
  const pwaterRow = res.netOutputs.find((r) => r.materialId === 'polluted_water');
  assert.ok(pwaterRow && pwaterRow.outputTempC !== undefined);
  assert.equal(pwaterRow!.outputTempMinC, -10);
  assert.equal(pwaterRow!.outputTempMaxC, 40);
  assert.ok(pwaterRow!.outputTempC! > -10 && pwaterRow!.outputTempC! < 40, 'Weighted avg should lie strictly between -10°C and 40°C');
  assert.equal(formatFlowOutputTemp(pwaterRow!)?.label, '-10~40°C');

  // Low-temp fixed building (fertilizer_synthesizer: 50°C < 60°C threshold) must display 50°C
  // without spuriously triggering the high-temp steam chamber cooling card
  const warmMod = createBlankCustomModule('industrial', 'Warm Non-Hot Temp Test');
  warmMod.buildings = [
    {
      instanceId: 'fert-1',
      buildingId: 'fertilizer_synthesizer',
      count: 1,
      uptimePercent: 100,
      supportEnabled: false,
      supportStacks: 1,
    },
    {
      instanceId: 'sieve-1',
      buildingId: 'water_sieve',
      count: 1,
      uptimePercent: 100,
      supportEnabled: false,
      supportStacks: 1,
    },
  ];
  const warmRes = computeCustomModuleAnalysis(warmMod, 1.0, ['base']);
  assert.equal(warmRes.coolingAnalysis.hasHotSources, false);
  assert.equal(warmRes.coolingAnalysis.totalHeatKdtu, 0);
  const fertRow = warmRes.netOutputs.find((r) => r.materialId === 'fertilizer');
  assert.equal(fertRow?.outputTempC, 50);
  assert.equal(formatFlowOutputTemp(fertRow!)?.label, '50°C');

  // Non-fixed-temp physical mass material shows subtle '随温', while non-mass kcal returns null
  const pdirtRow = warmRes.netOutputs.find((r) => r.materialId === 'polluted_dirt');
  assert.equal(pdirtRow?.outputTempC, undefined);
  assert.equal(formatFlowOutputTemp(pdirtRow!)?.label, '随温');
  assert.equal(formatFlowOutputTemp({ materialId: 'food_kcal', produced: 1000 }), null);

  // Industrial Revolution natural_gas_generator override must preserve 110°C CO2 and 40°C pWater
  const irNgMod = createBlankCustomModule('industrial', 'IR Natural Gas Override Temp');
  irNgMod.buildings = [
    {
      instanceId: 'ir-ng-1',
      buildingId: 'natural_gas_generator',
      count: 1,
      uptimePercent: 100,
      supportEnabled: false,
      supportStacks: 1,
    },
  ];
  const irNgRes = computeCustomModuleAnalysis(irNgMod, 1.0, ['base', 'industrial_rev']);
  assert.equal(irNgRes.netOutputs.find((r) => r.materialId === 'carbon_dioxide')?.outputTempC, 110);
  assert.equal(irNgRes.netOutputs.find((r) => r.materialId === 'polluted_water')?.outputTempC, 40);
});

test('14. BWIKI-verified plant and critter production/consumption rates stay accurate', () => {
  // Plants (BWIKI Module:Data/Plants)
  const gasGrass = WIKI_PLANT_MAP['plant_gas_grass'];
  assert.equal(gasGrass.outputs.find((o) => o.materialId === 'plant_husk')?.amountPerCycle, 100);
  assert.equal(WIKI_PLANT_MAP['plant_mealwood'].outputs.find((o) => o.materialId === 'plant_husk')?.amountPerCycle, 4);
  assert.equal(WIKI_PLANT_MAP['plant_bristle_blossom'].outputs.find((o) => o.materialId === 'plant_husk')?.amountPerCycle, 8);
  assert.equal(WIKI_PLANT_MAP['plant_sleet_wheat'].outputs.find((o) => o.materialId === 'plant_husk'), undefined);
  assert.equal(WIKI_PLANT_MAP['plant_balm_lily'].outputs.find((o) => o.materialId === 'balm_lily_flower')?.amountPerCycle, 0.1667);
  assert.equal(WIKI_PLANT_MAP['plant_balm_lily'].outputs.find((o) => o.materialId === 'plant_husk')?.amountPerCycle, 2);
  assert.equal(WIKI_PLANT_MAP['plant_waterweed'].inputs.find((i) => i.materialId === 'bleach_stone'), undefined);
  assert.equal(WIKI_PLANT_MAP['plant_aquatic_kelp'].outputs.find((o) => o.materialId === 'nori')?.amountPerCycle, 26.67);
  assert.equal(WIKI_PLANT_MAP['plant_sodicane'].outputs.find((o) => o.materialId === 'food_kcal'), undefined);
  assert.equal(WIKI_PLANT_MAP['plant_sodicane'].outputs.find((o) => o.materialId === 'plant_husk')?.amountPerCycle, 0.5);

  // Critters (BWIKI Module:Data/Critters)
  const huskyMoo = CRITTER_MAP['husky_moo'];
  assert.equal(huskyMoo.shearingOutputs?.find((s) => s.materialId === 'biodiesel')?.amountPerCycle, 200);
  assert.equal(huskyMoo.diets[0].livePlant?.domesticPerCritter, 2);
  assert.equal(huskyMoo.diets[0].outputs.find((o) => o.materialId === 'carbon_dioxide')?.amountPerCycle, 10);

  const flox = CRITTER_MAP['flox'];
  assert.equal(flox.shearingOutputs?.find((s) => s.materialId === 'wood')?.amountPerCycle, 60);
  assert.equal(flox.diets[0].livePlant?.domesticPerCritter, 0.6);
  assert.equal(flox.diets[0].outputs.find((o) => o.materialId === 'dirt')?.amountPerCycle, 5);

  const bammoth = CRITTER_MAP['bammoth'];
  assert.equal(bammoth.diets[0].livePlant?.domesticPerCritter, 4);
  assert.equal(bammoth.diets[0].outputs.find((o) => o.materialId === 'clay')?.amountPerCycle, 22);
  assert.equal(bammoth.diets[0].outputs.find((o) => o.materialId === 'phosphorite')?.amountPerCycle, 8);

  const orehull = CRITTER_MAP['orehull'];
  assert.equal(orehull.shearingOutputs?.find((s) => s.materialId === 'iron_ore')?.amountPerCycle, 25);
  assert.equal(orehull.meatKgPerDeath, 6);

  const gloSquid = CRITTER_MAP['glo_squid'];
  assert.equal(gloSquid.diets[0].livePlant?.plantId, 'plant_tublia');
  assert.equal(gloSquid.diets[0].livePlant?.domesticPerCritter, 2);

  const rhex = CRITTER_MAP['rhex'];
  assert.equal(rhex.meatKgPerDeath, 5);
  assert.equal(rhex.diets.find((d) => d.id === 'dartle_meat_rhex')?.input?.amountPerCycle, 0.5);
});

test('15. Smart EntityPicker recommendations group missing sources & available materials and auto-lock recipe/diet', () => {
  const baseBuildings = Object.values(getActiveBuildingMap(['base']));
  const baseCritters = CRITTERS.filter((c) => c.dlc === 'base');
  const basePlants = WIKI_PLANTS.filter((p) => p.dlc === 'base');

  // 1. Empty context hides both pinned recommendation groups cleanly
  const emptyCtx = buildWorkbenchPickerContext({
    flows: [],
    critters: [],
    plants: [],
    enabledDlcs: ['base'],
  });
  const emptyBldOpts = buildBuildingPickerOptions(baseBuildings, true, true, emptyCtx);
  const emptyCrtOpts = buildCritterPickerOptions(baseCritters, emptyCtx);
  const emptyPltOpts = buildPlantPickerOptions(basePlants, emptyCtx);
  assert.equal(
    emptyBldOpts.some((o) => o.group === REC_GROUP_DEFICIT || o.group === REC_GROUP_AVAILABLE),
    false,
    'Empty context must not add recommendation groups to buildings',
  );
  assert.equal(
    emptyCrtOpts.some((o) => o.group === REC_GROUP_DEFICIT || o.group === REC_GROUP_AVAILABLE),
    false,
    'Empty context must not add recommendation groups to critters',
  );
  assert.equal(
    emptyPltOpts.some((o) => o.group === REC_GROUP_DEFICIT || o.group === REC_GROUP_AVAILABLE),
    false,
    'Empty context must not add recommendation groups to plants',
  );

  // 2. Context with deficit in oxygen + refined iron (multi-recipe Metal Refinery!) and surplus in polluted_water + dirt
  const ctx = buildColonyPickerContext({
    rows: [
      { materialId: 'oxygen', producedPerCycle: 0, consumedPerCycle: 600, netPerCycle: -600 },
      { materialId: 'iron', producedPerCycle: 0, consumedPerCycle: 200, netPerCycle: -200 },
      { materialId: 'polluted_water', producedPerCycle: 500, consumedPerCycle: 0, netPerCycle: 500 },
      { materialId: 'dirt', producedPerCycle: 300, consumedPerCycle: 0, netPerCycle: 300 },
    ],
    ranches: [
      {
        critterId: 'glossy_drecko',
        dietId: CRITTER_MAP['glossy_drecko'].diets[0].id,
        count: 4,
      },
    ],
    plants: [{ plantId: 'plant_balm_lily', count: 6 }],
    enabledDlcs: ['base'],
  });

  // Buildings: Electrolyzer in deficit group, Metal Refinery (iron recipe!) in deficit group, Water Sieve in available group
  const bldOpts = buildBuildingPickerOptions(baseBuildings, true, true, ctx);
  const bldDeficits = bldOpts.filter((o) => o.group === REC_GROUP_DEFICIT);
  const bldAvail = bldOpts.filter((o) => o.group === REC_GROUP_AVAILABLE);
  assert.ok(bldDeficits.length > 0, 'Expected deficit building recommendations');
  assert.ok(bldAvail.length > 0, 'Expected available-input building recommendations');
  assert.equal(bldOpts[0].group, REC_GROUP_DEFICIT, 'Deficit group must be pinned at top');

  const electrolyzerDef = bldDeficits.find(
    (o) => decodePickerSelection(o.value).entityId === 'electrolyzer',
  );
  assert.ok(electrolyzerDef, 'Electrolyzer should appear in deficit group for oxygen');
  const electrolyzerPlan = resolvePickerAddPlan(electrolyzerDef!.value, bldOpts);
  assert.ok(electrolyzerPlan.autoAlign, 'Electrolyzer deficit recommendation should carry autoAlign');
  assert.equal(electrolyzerPlan.autoAlign!.suggestedCount, 2, '600 kg/c O2 needs 2 electrolyzers (532.8 kg/c each)');
  assert.equal(electrolyzerPlan.autoAlign!.suggestedUptimePercent, 56, '2 electrolyzers align 600 kg/c O2 at 56% duty');
  assert.equal(electrolyzerPlan.autoAlign!.autoDutyBasis, 'demand');
  assert.equal(electrolyzerPlan.autoAlign!.autoDutyMaterialId, 'oxygen');
  assert.ok(electrolyzerDef!.subtitle?.includes('自动对齐'), 'Subtitle should preview auto-aligned count/efficiency');

  const ironRefineryRec = bldDeficits.find((o) => {
    const decoded = decodePickerSelection(o.value);
    const b = baseBuildings.find((x) => x.id === decoded.entityId);
    return Boolean(b && b.machineGroup === 'metal_refinery' && b.outputs.some((out) => out.materialId === 'iron'));
  });
  assert.ok(ironRefineryRec, 'Multi-recipe Metal Refinery iron recipe should surface in deficit group');
  assert.equal(
    decodePickerSelection(ironRefineryRec!.value).recommendationKind,
    'deficit',
  );

  const sieveAvail = bldAvail.find(
    (o) => decodePickerSelection(o.value).entityId === 'water_sieve',
  );
  assert.ok(sieveAvail, 'Water Sieve should appear in available group for polluted_water');
  const sievePlan = resolvePickerAddPlan(sieveAvail!.value, bldOpts);
  assert.ok(sievePlan.autoAlign, 'Water Sieve available recommendation should carry autoAlign');
  assert.equal(sievePlan.autoAlign!.suggestedCount, 1, '500 kg/c polluted water fits in 1 water sieve (3000 kg/c)');
  assert.equal(sievePlan.autoAlign!.suggestedUptimePercent, 17, '500/3000 polluted water aligns Water Sieve to 17% duty');
  assert.equal(sievePlan.autoAlign!.autoDutyBasis, 'supply');
  assert.equal(sievePlan.autoAlign!.autoDutyMaterialId, 'polluted_water');

  // Critters: Drecko grazing already-planted Balm Lily should surface in available group with exact dietId & count
  const crtOpts = buildCritterPickerOptions(baseCritters, ctx);
  const crtAvail = crtOpts.filter((o) => o.group === REC_GROUP_AVAILABLE);
  const dreckoLilyRec = crtAvail.find((o) => {
    const d = decodePickerSelection(o.value);
    return d.entityId === 'drecko' && Boolean(d.matchedDietId);
  });
  assert.ok(dreckoLilyRec, 'Drecko should surface in available group for planted Balm Lily');
  const dreckoPlan = resolvePickerAddPlan(dreckoLilyRec!.value, crtOpts);
  const dreckoDiet = CRITTER_MAP['drecko'].diets.find((d) => d.id === dreckoPlan.matchedDietId);
  assert.ok(
    dreckoDiet?.livePlant?.plantId === 'plant_balm_lily',
    'Decoded critter dietId must auto-lock the Balm Lily live-plant diet',
  );
  const expectedDreckoCount = Math.max(
    1,
    Math.floor(6 / (dreckoDiet!.livePlant!.domesticPerCritter || 1) + 1e-4),
  );
  assert.equal(
    dreckoPlan.autoAlign?.suggestedCount,
    expectedDreckoCount,
    'Drecko autoAlign count should match 6 planted Balm Lilies',
  );

  // Plants: Glossy Drecko needs Mealwood live plant -> Mealwood surfaces at top of deficit group with exact shortfall
  const pltOpts = buildPlantPickerOptions(basePlants, ctx);
  const pltDeficits = pltOpts.filter((o) => o.group === REC_GROUP_DEFICIT);
  const pltAvail = pltOpts.filter((o) => o.group === REC_GROUP_AVAILABLE);
  const mealwoodDef = pltDeficits.find(
    (o) => decodePickerSelection(o.value).entityId === 'plant_mealwood',
  );
  assert.ok(mealwoodDef, 'Mealwood should surface in plant deficit group for Glossy Drecko live grazing');
  const glossyMealDiet = CRITTER_MAP['glossy_drecko'].diets[0];
  const expectedMealwoodShortfall = Math.ceil((glossyMealDiet.livePlant?.domesticPerCritter || 0) * 4 - 1e-6);
  const mealwoodDefPlan = resolvePickerAddPlan(mealwoodDef!.value, pltOpts);
  assert.equal(
    mealwoodDefPlan.autoAlign?.suggestedCount,
    expectedMealwoodShortfall,
    'Mealwood deficit autoAlign count should match 4 Glossy Dreckos live-plant shortfall',
  );

  const mealwoodAvail = pltAvail.find(
    (o) => decodePickerSelection(o.value).entityId === 'plant_mealwood',
  );
  assert.ok(mealwoodAvail, 'Mealwood should surface in plant available group for surplus dirt');
  const mealwoodAvailPlan = resolvePickerAddPlan(mealwoodAvail!.value, pltOpts);
  assert.equal(
    mealwoodAvailPlan.autoAlign?.suggestedCount,
    30,
    '300 kg/c surplus dirt should auto-align Mealwood (10 kg/c) to 30 plants',
  );

  // Surplus-preferring alignment in workbench context: 1500 produced, 1000 consumed -> 500 net surplus
  const wbSurplusCtx = buildWorkbenchPickerContext({
    flows: [{ materialId: 'polluted_water', produced: 1500, consumed: 1000, net: 500 }],
    critters: [],
    plants: [],
    enabledDlcs: ['base'],
  });
  const wbBldOpts = buildBuildingPickerOptions(baseBuildings, true, true, wbSurplusCtx);
  const wbSieveAvail = wbBldOpts.find(
    (o) => o.group === REC_GROUP_AVAILABLE && decodePickerSelection(o.value).entityId === 'water_sieve',
  );
  assert.ok(wbSieveAvail, 'Water Sieve should appear in workbench available group');
  assert.equal(
    resolvePickerAddPlan(wbSieveAvail!.value, wbBldOpts).autoAlign?.suggestedUptimePercent,
    17,
    'Available alignment should target 500 kg/c net surplus (17%) rather than 1500 kg/c gross production (50%)',
  );

  // Fallback resolution when a recommended value disappears after deficit is resolved
  const resolvedAfterFix = resolveEffectivePickerValue(
    electrolyzerDef!.value,
    emptyBldOpts,
    'electrolyzer',
  );
  assert.equal(
    resolvedAfterFix,
    'electrolyzer',
    'Vanished recommendation value should smoothly fall back to regular entity option',
  );
});

test('16. Amber produces natural_resin (树脂) distinct from Experiment 52B resin (树液 -> isoresin)', async () => {
  await ensureContentPackLoaded('industrial_rev');
  const allDlcs = ['base', 'spaced_out', 'prehistoric', 'industrial_rev'] as const;
  const bldMap = getActiveBuildingMap([...allDlcs]);

  for (const bldId of ['amber_thermal_melter', 'emulsifier_amber_resin', 'ir_expeller_press_amber']) {
    const b = bldMap[bldId];
    assert.ok(b, `Expected building ${bldId} to exist`);
    assert.ok(
      b.outputs.some((o) => o.materialId === 'natural_resin'),
      `${bldId} should output natural_resin (树脂)`,
    );
    assert.ok(
      !b.outputs.some((o) => o.materialId === 'resin'),
      `${bldId} must NOT output resin (树液)`,
    );
  }

  for (const bldId of ['polymer_press_resin', 'plywood_press', 'natural_resin_carbon_boiler']) {
    const b = bldMap[bldId];
    assert.ok(b, `Expected building ${bldId} to exist`);
    assert.ok(
      b.inputs.some((i) => i.materialId === 'natural_resin'),
      `${bldId} should consume natural_resin (树脂)`,
    );
  }

  const natBoiler = bldMap['natural_resin_carbon_boiler'];
  assert.ok(natBoiler.outputs.some((o) => o.materialId === 'refined_carbon'));
  assert.ok(!natBoiler.outputs.some((o) => o.materialId === 'isoresin'));

  assert.ok(bldMap['experiment_52b'].outputs.some((o) => o.materialId === 'resin'));
  assert.ok(bldMap['resin_isoresin_boiler'].inputs.some((i) => i.materialId === 'resin'));
  assert.ok(bldMap['resin_isoresin_boiler'].outputs.some((o) => o.materialId === 'isoresin'));

  const isoChain = solveReverseProductionChain({
    targetMaterialId: 'isoresin',
    targetAmountPerCycle: 100,
    maxDepth: 5,
    enabledDlcs: ['base', 'spaced_out', 'prehistoric'],
  });
  const isoIds = isoChain.steps.map((s) => s.selectedKey);
  assert.ok(isoIds.includes('bld:experiment_52b'), 'isoresin reverse chain must use Experiment 52B');
  assert.ok(!isoIds.includes('bld:emulsifier_amber_resin'), 'isoresin reverse chain must NOT use Amber');

  const natChain = solveReverseProductionChain({
    targetMaterialId: 'natural_resin',
    targetAmountPerCycle: 150,
    maxDepth: 5,
    enabledDlcs: ['base', 'spaced_out', 'prehistoric'],
  });
  const natIds = natChain.steps.map((s) => s.selectedKey);
  assert.ok(
    natIds.includes('bld:emulsifier_amber_resin') || natIds.includes('bld:amber_thermal_melter'),
    'natural_resin reverse chain must use an Amber producer',
  );
  assert.ok(!natIds.includes('bld:experiment_52b'), 'natural_resin reverse chain must NOT use Experiment 52B');
});

test('17. Unlimited thermal phase-change recipes allow manual rate > 100% while normal machines stay capped at 100%', () => {
  const dlcs = ['base', 'spaced_out', 'prehistoric'] as const;
  const bldMap = getActiveBuildingMap([...dlcs]);
  const melter = bldMap['amber_thermal_melter'];
  const emulsifier = bldMap['emulsifier_amber_resin'];
  assert.ok(melter && emulsifier);

  const amberInBase = melter.inputs.find((i) => i.materialId === 'amber')!.amountPerCycle;
  const resinOutBase = melter.outputs.find((o) => o.materialId === 'natural_resin')!.amountPerCycle;
  const fossilOutBase = melter.outputs.find((o) => o.materialId === 'fossil')!.amountPerCycle;

  // 1) Workbench: manual 250% on amber_thermal_melter scales inputs & outputs 2.5x without clamping or overload
  const mod = createBlankCustomModule('industrial', 'Manual >100% Phase Change Test');
  mod.buildings = [
    {
      instanceId: 'amb-phase-1',
      buildingId: 'amber_thermal_melter',
      count: 1,
      uptimePercent: 250,
      autoDutyFromFlow: false,
      supportEnabled: false,
      supportStacks: 1,
    },
    {
      instanceId: 'norm-emul-1',
      buildingId: 'emulsifier_amber_resin',
      count: 1,
      uptimePercent: 250,
      autoDutyFromFlow: false,
      supportEnabled: false,
      supportStacks: 1,
    },
  ];
  const wb = computeCustomModuleAnalysis(mod, 1.0, [...dlcs]);

  const phaseDetail = wb.buildingDetails['amb-phase-1'];
  assert.equal(phaseDetail.isUnlimitedPhaseChange, true);
  assert.equal(phaseDetail.effectiveDutyPct, 250);
  assert.equal(phaseDetail.rawTotalDemandPct, 250);
  assert.equal(phaseDetail.overloaded, false);

  const normDetail = wb.buildingDetails['norm-emul-1'];
  assert.equal(normDetail.isUnlimitedPhaseChange, false);
  assert.equal(normDetail.effectiveDutyPct, 100, 'Normal rate-limited building must remain capped at 100%');

  const emulAmberBase = emulsifier.inputs.find((i) => i.materialId === 'amber')!.amountPerCycle;
  const emulResinBase = emulsifier.outputs.find((o) => o.materialId === 'natural_resin')!.amountPerCycle;
  const emulFossilBase = emulsifier.outputs.find((o) => o.materialId === 'fossil')?.amountPerCycle ?? 0;
  const totalAmberNeed = wb.netInputs.find((r) => r.materialId === 'amber')?.consumed ?? 0;
  const totalResinOut = wb.netOutputs.find((r) => r.materialId === 'natural_resin')?.net ?? 0;
  const totalFossilOut = wb.netOutputs.find((r) => r.materialId === 'fossil')?.net ?? 0;

  assert.ok(Math.abs(totalAmberNeed - (amberInBase * 2.5 + emulAmberBase)) < 1e-4);
  assert.ok(Math.abs(totalResinOut - (resinOutBase * 2.5 + emulResinBase)) < 1e-4);
  assert.ok(Math.abs(totalFossilOut - (fossilOutBase * 2.5 + emulFossilBase)) < 1e-4);

  // 2) Colony Balance ledger: same >100% manual scaling for unlimited phase-change, 100% cap for normal machine
  const bal = computeColonyBalance(
    [...dlcs],
    {
      normalCount: 0,
      bionicCount: 0,
      flydoCount: 0,
      normalOxygenModifier: 1.0,
      bionicPowerBankType: 'eco',
      includeDupeFoodKcal: false,
    },
    mod.buildings,
    [],
    false,
  );
  const balAmberCons = bal.rows.find((r) => r.materialId === 'amber')?.consumedPerCycle ?? 0;
  const balResin = bal.rows.find((r) => r.materialId === 'natural_resin')?.producedPerCycle ?? 0;
  const balFossil = bal.rows.find((r) => r.materialId === 'fossil')?.producedPerCycle ?? 0;
  assert.ok(Math.abs(balAmberCons - (amberInBase * 2.5 + emulAmberBase)) < 1e-4);
  assert.ok(Math.abs(balResin - (resinOutBase * 2.5 + emulResinBase)) < 1e-4);
  assert.ok(Math.abs(balFossil - (fossilOutBase * 2.5 + emulFossilBase)) < 1e-4);
});

test('18. Experiment 52B multi-food efficiency, raw crop auto-link, and kg+kcal summary stats', () => {
  const dlcs: DlcId[] = ['base', 'spaced_out'];
  const bldMap = getActiveBuildingMap(dlcs);

  // Canonical default recipe is Berry Sludge (4,000 kcal/kg): 20 kg / 80,000 kcal -> 400 kg sap/cycle
  const berrySludge = bldMap['experiment_52b'];
  const quiche = bldMap['experiment_52b_mushroom_quiche'];
  const mealLice = bldMap['experiment_52b_meal_lice'];
  const bristleBerry = bldMap['experiment_52b_bristle_berry'];
  assert.ok(berrySludge && quiche && mealLice && bristleBerry, 'Expected core Experiment 52B food recipes to exist');

  const groupInfo = getBuildingRecipeGroupInfo('experiment_52b', dlcs);
  assert.ok(groupInfo && groupInfo.options.length >= 30, 'Experiment 52B should expose selectable food recipes in one machineGroup');

  assert.equal(berrySludge.foodSpec?.kcalPerKg, 4000);
  assert.ok(Math.abs((berrySludge.foodSpec?.massKgPerCycle ?? 0) - 17.65) < 0.05);
  assert.ok(Math.abs((berrySludge.foodSpec?.kcalPerCycle ?? 0) - 70588.24) < 5);
  assert.ok(Math.abs((berrySludge.outputs.find((o) => o.materialId === 'resin')?.amountPerCycle ?? 0) - 352.94) < 0.1);

  assert.equal(quiche.foodSpec?.kcalPerKg, 6400);
  assert.ok(Math.abs((quiche.foodSpec?.massKgPerCycle ?? 0) - 14.81) < 0.05);
  assert.ok(Math.abs((quiche.foodSpec?.kcalPerCycle ?? 0) - 94814.81) < 5);
  assert.ok(Math.abs((quiche.outputs.find((o) => o.materialId === 'resin')?.amountPerCycle ?? 0) - 474.07) < 0.1);

  assert.equal(mealLice.foodSpec?.kcalPerKg, 600);
  assert.ok(Math.abs((mealLice.foodSpec?.massKgPerCycle ?? 0) - 27.2) < 0.05);
  assert.ok(Math.abs((mealLice.foodSpec?.kcalPerCycle ?? 0) - 16320) < 5);
  assert.ok(Math.abs((mealLice.outputs.find((o) => o.materialId === 'resin')?.amountPerCycle ?? 0) - 81.6) < 0.1);

  // Workbench: Berry Sludge at 50% duty + Bristle Berry fed by Bristle Blossom farm
  const mod = createBlankCustomModule('industrial', '52B Food Stats Test');
  mod.buildings = [
    {
      instanceId: 'sap-cooked',
      buildingId: 'experiment_52b',
      count: 1,
      uptimePercent: 50,
      autoDutyFromFlow: false,
      supportEnabled: false,
      supportStacks: 1,
    },
    {
      instanceId: 'sap-raw',
      buildingId: 'experiment_52b_bristle_berry',
      count: 1,
      uptimePercent: 100,
      autoDutyFromFlow: false,
      supportEnabled: false,
      supportStacks: 1,
    },
  ];
  mod.plants = [
    {
      uid: 'bb-farm',
      plantId: 'plant_bristle_blossom',
      count: 40,
      wild: false,
      farmerTouch: false,
    },
  ];
  const wb = computeCustomModuleAnalysis(mod, 1.0, dlcs);

  assert.equal(wb.sapTreeFoodConsumptions.length, 2, 'Workbench should aggregate both 52B food consumption rows');
  const cookedRow = wb.sapTreeFoodConsumptions.find((r) => r.buildingId === 'experiment_52b');
  const rawRow = wb.sapTreeFoodConsumptions.find((r) => r.buildingId === 'experiment_52b_bristle_berry');
  assert.ok(cookedRow && rawRow);
  assert.ok(Math.abs(cookedRow.massKgPerCycle - 8.82) < 0.05, '50% duty Berry Sludge should consume 8.82 kg/cycle');
  assert.ok(Math.abs(cookedRow.kcalPerCycle - 35294.12) < 5, '50% duty Berry Sludge should consume 35,294 kcal/cycle');
  assert.ok(Math.abs(cookedRow.sapKgPerCycle - 176.47) < 0.1, '50% duty Berry Sludge should produce 176.47 kg/cycle sap');
  assert.ok(Math.abs(rawRow.massKgPerCycle - 23.64) < 0.05, '100% duty Bristle Berry should consume 23.64 kg/cycle');
  assert.ok(Math.abs(rawRow.kcalPerCycle - 37818.18) < 5, '100% duty Bristle Berry should consume 37,818 kcal/cycle');
  assert.ok(Math.abs(rawRow.sapKgPerCycle - 189.09) < 0.1, '100% duty Bristle Berry should produce 189.09 kg/cycle sap');

  // Bristle Blossom (40 plants = 40/6 * 1 = 6.67 kg/c? Actually 1 berry = 1 kg every 6c -> 40/6 = 6.67 kg/c) partially offsets raw bristle_berry input
  const berryFlow = wb.allRows.find((r) => r.materialId === 'bristle_berry');
  assert.ok(berryFlow && berryFlow.produced > 0 && berryFlow.consumed > 23.5, 'Raw 52B food must auto-link with farm production');

  // Dual hints: raw food kg->kcal and pure cooked 52B food_kcal->kg
  const rawHint = formatFoodDualHint('bristle_berry', -23.64, 'kg_per_cycle');
  assert.ok(rawHint && rawHint.includes('37,824') && rawHint.includes('kcal/周期'), `Expected kcal hint for raw berry, got ${rawHint}`);
  const pureCookedHint = formatFoodDualHint('food_kcal', -35294.12, 'kg_per_cycle', wb.sapTreeFoodConsumptions);
  assert.ok(pureCookedHint && pureCookedHint.includes('8.82') && pureCookedHint.includes('kg/周期'), `Expected kg hint for pure 52B food_kcal, got ${pureCookedHint}`);

  // Colony Balance: 10 duplicants (10,000 kcal/c) + 50% Berry Sludge 52B (35,294.12 kcal/c) -> total 45,294.12 kcal/c food_kcal
  const bal = computeColonyBalance(
    dlcs,
    {
      normalCount: 10,
      bionicCount: 0,
      flydoCount: 0,
      normalOxygenModifier: 1.0,
      bionicPowerBankType: 'eco',
      includeDupeFoodKcal: true,
    },
    [mod.buildings[0]],
    [],
    false,
  );
  assert.equal(bal.sapTreeFoodConsumptions.length, 1);
  assert.ok(Math.abs(bal.sapTreeFoodConsumptions[0].massKgPerCycle - 8.82) < 0.05);
  const mixedHint = formatFoodDualHint('food_kcal', -45294.12, 'kg_per_cycle', bal.sapTreeFoodConsumptions);
  assert.ok(mixedHint && mixedHint.includes('含树液树') && mixedHint.includes('8.82') && mixedHint.includes('35,294'), `Expected mixed hint, got ${mixedHint}`);
});

test('19. Picker search emits direct recipe/fuel/diet shortcuts and auto-resolves exact recipe on add', async () => {
  await ensureContentPackLoaded('industrial_rev');
  const dlcs: DlcId[] = ['base', 'spaced_out', 'industrial_rev'];
  const activeBuildings = Object.values(getActiveBuildingMap(dlcs));
  const bldOpts = buildBuildingPickerOptions(activeBuildings, true, true);

  // Collapsed parent for metal_refinery carries searchParentKey & primarySearchText
  const refineryParent = bldOpts.find((o) => !o.searchOnly && o.searchParentKey === 'bld_grp:metal_refinery');
  assert.ok(refineryParent && refineryParent.primarySearchText, 'Multi-recipe parent option should have searchParentKey and primarySearchText');

  // Direct recipe shortcut for steel exists as searchOnly child of bld_grp:metal_refinery
  const steelShortcut = bldOpts.find(
    (o) => o.searchOnly && o.searchChildOfKey === 'bld_grp:metal_refinery' && decodePickerSelection(o.value).entityId === 'metal_refinery_steel',
  );
  assert.ok(steelShortcut, 'Searching steel should have a direct metal_refinery_steel shortcut');
  const steelPlan = resolvePickerAddPlan(steelShortcut!.value, bldOpts);
  assert.equal(steelPlan.entityId, 'metal_refinery_steel', 'Selecting search shortcut must resolve directly to metal_refinery_steel');

  // Direct Experiment 52B food shortcut for mushroom quiche
  const quicheShortcut = bldOpts.find(
    (o) => o.searchOnly && o.searchChildOfKey === 'bld_grp:experiment_52b' && decodePickerSelection(o.value).entityId === 'experiment_52b_mushroom_quiche',
  );
  assert.ok(quicheShortcut, 'Experiment 52B should emit direct food shortcuts');
  assert.equal(resolvePickerAddPlan(quicheShortcut!.value, bldOpts).entityId, 'experiment_52b_mushroom_quiche');

  // Direct fuel shortcut for a building with selectable fuelOptions (e.g., IR drill with petroleum/biodiesel/ethanol)
  const fuelBuilding = activeBuildings.find((b) => b.fuelOptions && b.fuelOptions.length > 1);
  assert.ok(fuelBuilding, 'Expected at least one active building with selectable fuelOptions');
  const targetFuelId = fuelBuilding!.fuelOptions![1].materialId;
  const fuelShortcut = bldOpts.find((o) => {
    if (!o.searchOnly) return false;
    const dec = decodePickerSelection(o.value);
    return dec.entityId === fuelBuilding!.id && dec.matchedFuelId === targetFuelId;
  });
  assert.ok(fuelShortcut, 'Multi-fuel building should emit direct fuel shortcut');
  const fuelPlan = resolvePickerAddPlan(fuelShortcut!.value, bldOpts);
  assert.equal(fuelPlan.entityId, fuelBuilding!.id);
  assert.equal(fuelPlan.matchedFuelId, targetFuelId);

  // Direct critter diet shortcut
  const activeCritters = CRITTERS.filter((c) => dlcs.includes(c.dlc));
  const crtOpts = buildCritterPickerOptions(activeCritters);
  const hatchParent = crtOpts.find((o) => !o.searchOnly && o.searchParentKey === 'crt:hatch');
  assert.ok(hatchParent && hatchParent.primarySearchText, 'Multi-diet critter parent should have searchParentKey');
  const hatchDietShortcut = crtOpts.find((o) => o.searchOnly && o.searchChildOfKey === 'crt:hatch');
  assert.ok(hatchDietShortcut, 'Multi-diet critter should emit direct diet shortcuts');
  const hatchPlan = resolvePickerAddPlan(hatchDietShortcut!.value, crtOpts);
  assert.equal(hatchPlan.entityId, 'hatch');
  assert.ok(hatchPlan.matchedDietId && hatchPlan.matchedDietId.length > 0, 'Critter diet shortcut must resolve matchedDietId');
});

test('Non-50/50 critter egg mass and eggShellRatio match decompiled game tuning', () => {
  // Beakon (ParrotFish): EGG_MASS=0.75, EGG_SHELL_RATIO=0 => 4 critters @ H=+10 (bonus=6)
  const beakon = CRITTER_MAP['beakon'];
  const beakonMetrics = computeCritterEggAndSpaceMetrics(
    beakon,
    4,
    true,
    true,
    'bin_heat_omelette',
    'natural',
    'sustain_milk',
    6,
  );
  assert.equal(beakonMetrics.eggMassKg, 0.75);
  assert.ok(Math.abs(beakonMetrics.totalEggsPerCycle - 5.0133333333) < 0.01);
  assert.ok(Math.abs(beakonMetrics.rawEggKgPerCycle - 3.64) < 0.01);
  assert.equal(beakonMetrics.eggShellKgPerCycle, 0);
  assert.ok(Math.abs(beakonMetrics.meatKgPerCycle - 0.16) < 0.001);
  assert.ok(Math.abs(beakonMetrics.autoHeatedOmeletteKcalPerCycle - 10192) < 10);

  // Zero-shell egg species: Pacu family, Slogo (Snail), Glo Squid
  for (const [id, expectedRawEgg] of [
    ['pacu', 0.75],
    ['tropical_pacu', 0.75],
    ['gulp_fish', 0.75],
    ['slogo', 0.5],
    ['glo_squid', 2],
  ] as const) {
    const m = computeCritterEggAndSpaceMetrics(CRITTER_MAP[id], 1, true, true, 'crack_grill_omelette');
    assert.equal(m.eggMassKg, expectedRawEgg, `${id} eggMassKg`);
    assert.equal(m.eggShellKgPerCycle, 0, `${id} eggShellKgPerCycle must be 0`);
    assert.ok(m.rawEggKgPerCycle > 0, `${id} rawEggKgPerCycle must be > 0`);
  }

  // 1/3 shell ratio species: Jawbo (PrehistoricPacu), Orehull (SeaTurtle) -> 1 kg shell + 2 kg raw egg
  for (const id of ['jawbo', 'orehull'] as const) {
    const m = computeCritterEggAndSpaceMetrics(CRITTER_MAP[id], 1, true, true, 'crack_grill_omelette');
    assert.equal(m.eggMassKg, 3, `${id} eggMassKg`);
    assert.ok(Math.abs(m.rawEggKgPerCycle - m.excessEggsPerCycle * 2) < 1e-6, `${id} raw egg = 2 kg/egg`);
    assert.ok(Math.abs(m.eggShellKgPerCycle - m.totalEggsPerCycle * 1) < 1e-6, `${id} egg shell = 1 kg/egg`);
  }

  // Gnit (Mosquito): preventEggFromDroppingProducts=true
  const gnitMetrics = computeCritterEggAndSpaceMetrics(CRITTER_MAP['gnit'], 4, true, false, 'crack_grill_omelette');
  assert.equal(gnitMetrics.eggMassKg, 0);
  assert.equal(gnitMetrics.rawEggKgPerCycle, 0);
  assert.equal(gnitMetrics.eggShellKgPerCycle, 0);

  // Crab family: default 50/50 split (1 kg shell + 1 kg raw egg) separate from molt
  for (const id of ['pokeshell', 'oakshell', 'sanishell'] as const) {
    const m = computeCritterEggAndSpaceMetrics(CRITTER_MAP[id], 1, true, false, 'crack_grill_omelette');
    assert.equal(m.eggMassKg, 2, `${id} eggMassKg`);
    assert.ok(Math.abs(m.rawEggKgPerCycle - m.excessEggsPerCycle * 1) < 1e-6, `${id} raw egg = 1 kg/egg`);
    assert.ok(Math.abs(m.eggShellKgPerCycle - m.totalEggsPerCycle * 1) < 1e-6, `${id} egg shell = 1 kg/egg`);
  }

  // Glidgo (SnailIron): SnailIronConfig omits eggShellRatio -> default 0.5 (0.25 shell + 0.25 raw egg)
  const glidgoMetrics = computeCritterEggAndSpaceMetrics(CRITTER_MAP['glidgo'], 1, true, false, 'crack_grill_omelette');
  assert.equal(glidgoMetrics.eggMassKg, 0.5);
  assert.ok(Math.abs(glidgoMetrics.eggShellKgPerCycle - glidgoMetrics.totalEggsPerCycle * 0.25) < 1e-6);
});

test('Glo Squid drops 12 kg squid_meat and LightBug variants match EggCracker vs IncubationMonitor egg masses', () => {
  const squidMetrics = computeCritterEggAndSpaceMetrics(CRITTER_MAP['glo_squid'], 1, true, true, 'hatch_starve');
  assert.equal(squidMetrics.meatMaterialId, 'squid_meat');
  assert.ok(Math.abs(squidMetrics.meatKgPerCycle - squidMetrics.totalEggsPerCycle * 12) < 1e-6);

  const lightBugIds = [
    'shine_bug',
    'sun_bug',
    'royal_bug',
    'coral_bug',
    'azure_bug',
    'abyss_bug',
    'radiant_bug',
  ] as const;
  for (const id of lightBugIds) {
    const crack = computeCritterEggAndSpaceMetrics(CRITTER_MAP[id], 4, true, false, 'crack_grill_omelette');
    const resinBonus = crack.crackBonusOutputs.find((b) => b.materialId === 'natural_resin');
    assert.ok(resinBonus, `${id} crack_grill_omelette must include natural_resin bonus`);
    assert.ok(Math.abs(resinBonus!.amountPerCycle - crack.excessEggsPerCycle * 5) < 1e-6, `${id} resin = 5 kg/excess egg`);
    assert.ok(Math.abs(crack.rawEggKgPerCycle - crack.excessEggsPerCycle * 0.1) < 1e-6, `${id} cracked rawEgg = 0.1 kg/excess egg`);
    assert.ok(
      Math.abs(crack.eggShellKgPerCycle - (crack.replacementEggsPerCycle * 0.5 + crack.excessEggsPerCycle * 0.1)) < 1e-6,
      `${id} crack shell = 0.5/rep + 0.1/excess`,
    );

    const binHeat = computeCritterEggAndSpaceMetrics(CRITTER_MAP[id], 4, true, false, 'bin_heat_omelette');
    assert.equal(binHeat.crackBonusOutputs.length, 0, `${id} bin_heat_omelette must NOT drop natural_resin`);
    assert.ok(Math.abs(binHeat.rawEggKgPerCycle - binHeat.excessEggsPerCycle * 0.5) < 1e-6, `${id} bin heat rawEgg = 0.5 kg/excess egg`);
    assert.ok(Math.abs(binHeat.eggShellKgPerCycle - binHeat.totalEggsPerCycle * 0.5) < 1e-6, `${id} bin heat shell = 0.5 kg/egg`);

    const hatch = computeCritterEggAndSpaceMetrics(CRITTER_MAP[id], 4, true, false, 'hatch_drown');
    assert.equal(hatch.crackBonusOutputs.length, 0, `${id} hatch_drown must NOT drop natural_resin`);
    assert.ok(Math.abs(hatch.eggShellKgPerCycle - hatch.totalEggsPerCycle * 0.5) < 1e-6, `${id} hatch shell = 0.5 kg/egg`);
  }
});

test('Audit regression: ungroomed aquatic Glum penalty, bionic lube/Flydo, death drops, shellfish/jawbo meat, and polluted_brine phase change', () => {
  // 1. Ungroomed tame aquatic critters are Glum (-1 happiness): metabolism 0.2x, eggs 1x wild
  const pacuGlum = computeCritterEggAndSpaceMetrics(CRITTER_MAP['pacu'], 4, true, false, 'bin_heat_omelette');
  assert.ok(
    Math.abs(pacuGlum.eggsPerCritterPerCycle - CRITTER_MAP['pacu'].eggsPerCycleWild * (20 / 25)) < 1e-6,
    'ungroomed tame pacu must lay at 1x wild rate (adult-fraction adjusted)',
  );

  // 2. Spigot Seal drops 50 kg tallow on adult death; crabs/orehull drop shellfish_meat; jawbo drops prehistoric_pacu_fillet
  const sealHatch = computeCritterEggAndSpaceMetrics(CRITTER_MAP['spigot_seal'], 1, true, false, 'hatch_starve');
  const tallowDrop = sealHatch.deathDropOutputs.find((d) => d.materialId === 'tallow');
  assert.ok(tallowDrop && Math.abs(tallowDrop.amountPerCycle - sealHatch.totalEggsPerCycle * 50) < 1e-6);
  assert.equal(sealHatch.lifecycle.canDrown, false);
  assert.equal(CRITTER_MAP['pokeshell'].meatType, 'shellfish_meat');
  assert.equal(CRITTER_MAP['jawbo'].meatType, 'prehistoric_pacu_fillet');

  // 3. Bionic lube = 20 kg/c, gunk = 20 kg/c, Flydo = 0.25 power_bank/c
  const colRes = computeColonyBalance(
    ['base', 'bionic'],
    {
      normalCount: 0,
      bionicCount: 2,
      flydoCount: 2,
      normalOxygenModifier: 1,
      bionicPowerBankType: 'eco',
      includeDupeFoodKcal: false,
    },
    [],
    [],
    false,
    [],
    [],
  );
  const lubeRow = colRes.rows.find((r) => r.materialId === 'lubricant');
  const gunkRow = colRes.rows.find((r) => r.materialId === 'gunk');
  const bankRow = colRes.rows.find((r) => r.materialId === 'power_bank');
  assert.equal(lubeRow?.consumedPerCycle, 40);
  assert.equal(gunkRow?.producedPerCycle, 40);
  assert.equal(bankRow?.consumedPerCycle, 2.5);

  // 4. MurkyBrine boils at 106.75°C into 70% polluted_water + 30% salt (NOT steam + polluted_dirt)
  const pbPhase = resolveGeyserPhaseOutputs('polluted_brine', 110, 1000);
  assert.equal(pbPhase.phaseChanged, true);
  assert.equal(pbPhase.outputs.find((o) => o.materialId === 'polluted_water')?.amountPerCycle, 700);
  assert.equal(pbPhase.outputs.find((o) => o.materialId === 'salt')?.amountPerCycle, 300);
});

test('SapTree omelette links directly with beakon bin_heat_omelette and prevents misleading supply label', () => {
  const dlcs: DlcId[] = ['base', 'spaced_out', 'aquatic'];
  const linkedMod = createBlankCustomModule('hybrid');
  linkedMod.name = 'SapTree + Beakon Omelette';
  linkedMod.critters = [
    {
      uid: 'bk-1',
      critterId: 'beakon',
      dietId: 'phosphorite_beakon',
      count: 4,
      tameHappy: true,
      aquaticGroomed: true,
      eggMode: 'bin_heat_omelette',
      happinessBonus: 6,
    },
  ];
  linkedMod.buildings = [
    {
      instanceId: 'sap-om',
      buildingId: 'experiment_52b_omelette',
      count: 1,
      uptimePercent: 100,
      autoDutyFromFlow: true,
      supportEnabled: false,
      supportStacks: 1,
    },
    {
      instanceId: 'res-boil',
      buildingId: 'resin_isoresin_boiler',
      count: 1,
      uptimePercent: 100,
      autoDutyFromFlow: true,
      supportEnabled: false,
      supportStacks: 1,
    },
  ];

  const wb = computeCustomModuleAnalysis(linkedMod, 1.0, dlcs);
  const omFlow = wb.allRows.find((r) => r.materialId === 'omelette');
  assert.ok(omFlow && omFlow.produced > 3.5 && omFlow.consumed > 3.5, 'omelette must loop between beakon and 52B');
  assert.ok(Math.abs(omFlow.net) < 0.05, `omelette net should close to 0, got ${omFlow.net}`);
  assert.equal(wb.netInputs.find((r) => r.materialId === 'food_kcal'), undefined, 'no abstract food_kcal deficit');
  assert.equal(wb.netOutputs.find((r) => r.materialId === 'omelette'), undefined, 'no leftover omelette surplus');

  const sapDetail = wb.buildingDetails['sap-om'];
  assert.equal(sapDetail.autoDutyMode, 'supply');
  assert.equal(sapDetail.limitingMaterialId, 'omelette');
  const expectedSapDutyPct = (omFlow.produced / 20.51) * 100;
  assert.ok(
    Math.abs(sapDetail.effectiveDutyPct - expectedSapDutyPct) < 0.15,
    `expected ~${expectedSapDutyPct.toFixed(2)}%, got ${sapDetail.effectiveDutyPct.toFixed(2)}%`,
  );

  const boilDetail = wb.buildingDetails['res-boil'];
  const resinFlow = wb.allRows.find((r) => r.materialId === 'resin');
  assert.ok(resinFlow && resinFlow.produced > 45 && Math.abs(resinFlow.net) < 0.05);
  assert.ok(Math.abs(boilDetail.effectiveDutyPct - (resinFlow.produced / 400) * 100) < 0.15);

  // Manual 52B without any omelette producer + downstream boiler must label preview as demand, not supply
  const noSupplyMod = createBlankCustomModule('hybrid');
  noSupplyMod.name = 'SapTree Manual Demand Preview';
  noSupplyMod.buildings = [
    {
      instanceId: 'sap-om-manual',
      buildingId: 'experiment_52b_omelette',
      count: 1,
      uptimePercent: 100,
      autoDutyFromFlow: false,
      supportEnabled: false,
      supportStacks: 1,
    },
    {
      instanceId: 'res-boil-auto',
      buildingId: 'resin_isoresin_boiler',
      count: 1,
      uptimePercent: 100,
      autoDutyFromFlow: true,
      supportEnabled: false,
      supportStacks: 1,
    },
  ];
  const noSupplyWb = computeCustomModuleAnalysis(noSupplyMod, 1.0, dlcs);
  const manualDetail = noSupplyWb.buildingDetails['sap-om-manual'];
  assert.equal(manualDetail.autoDutyBasis, 'demand', 'demand fallback preview must not report supply basis');
  assert.equal(manualDetail.limitingMaterialId, 'resin');
});

test('29. Live-prey predation (hatch_live_prey): Rhex + Dartle + Dew Dripper closed loop, happiness boost, and prey switching', () => {
  const dlcs: DlcId[] = ['base', 'prehistoric'];
  const tpl = PRODUCTION_MODULES.find((m) => m.id === 'ranch_prehistoric_rhex_dartle');
  assert.ok(tpl, 'ranch_prehistoric_rhex_dartle built-in preset must exist');

  const mod = createCustomModuleFromTemplate(tpl);
  const res = computeCustomModuleAnalysis(mod, 1.0, dlcs);
  assert.equal(res.solverDiagnostics.converged, true);

  const flowNet = (id: string) => res.allRows.find((r) => r.materialId === id)?.net ?? 0;
  assert.ok(Math.abs(flowNet('brine_ice') - 212) < 0.05, `expected brine_ice net 212, got ${flowNet('brine_ice')}`);
  assert.ok(Math.abs(flowNet('dewdrip')) < 0.05, `expected dewdrip net 0, got ${flowNet('dewdrip')}`);
  assert.ok(Math.abs(flowNet('bleach_stone') - 150) < 0.05, `expected bleach_stone 150, got ${flowNet('bleach_stone')}`);
  assert.ok(Math.abs(flowNet('chlorine') - 150) < 0.05, `expected chlorine 150, got ${flowNet('chlorine')}`);
  assert.ok(Math.abs(flowNet('feather_fiber') - 4) < 0.05, `expected feather_fiber 4, got ${flowNet('feather_fiber')}`);
  assert.ok(Math.abs(flowNet('tough_meat') - 1.625) < 0.01, `expected tough_meat 1.625, got ${flowNet('tough_meat')}`);
  // 15 Dartles: replacement meat = 15/50 * 0.5 = 0.15 kg/c; excess heads = 4.20, consumed = 4.00, overflow = 0.20 * 0.5 = 0.10 kg/c => total 0.25 kg/c (zero double-count)
  assert.ok(Math.abs(flowNet('meat') - 0.25) < 0.01, `expected meat net 0.25 (0.15 rep + 0.10 overflow), got ${flowNet('meat')}`);

  assert.equal(res.livePredationLoops.length, 1);
  const loop = res.livePredationLoops[0];
  assert.equal(loop.preyGroup, 'rhex_land_prey');
  assert.equal(loop.satisfied, true);
  assert.ok(Math.abs(loop.requiredHeadsPerCycle - 4) < 0.01);
  assert.ok(Math.abs(loop.suppliedHeadsPerCycle - 4) < 0.01);
  assert.ok(Math.abs(loop.deficitHeadsPerCycle) < 0.01);
  assert.ok(loop.eggBufferCount > 10, `expected natural hatching egg buffer > 10, got ${loop.eggBufferCount}`);

  // Happiness boost (+3 => H=+7) allows 9 Dartles to supply >= 4.0 heads/cycle
  const happyMod = structuredClone(mod);
  const dartleEntry = happyMod.critters.find((c) => c.critterId === 'dartle');
  assert.ok(dartleEntry);
  dartleEntry.count = 9;
  dartleEntry.happinessBonus = 3;
  const happyRes = computeCustomModuleAnalysis(happyMod, 1.0, dlcs);
  assert.equal(happyRes.livePredationLoops[0].satisfied, true, '9 Dartles at H=+7 should satisfy 4 Rhexes');

  // Prey switching: switching Rhex prey to Hatch (3200 kcal/head) drops demand from 4.0 to 1.0 heads/cycle
  const hatchPreyMod = createBlankCustomModule('ranching', 'Rhex eating Hatch');
  hatchPreyMod.critters = [
    {
      uid: 'rhex-h',
      critterId: 'rhex',
      dietId: 'live_dartle_rhex',
      count: 4,
      tameHappy: true,
      aquaticGroomed: false,
      eggMode: 'hatch_drown',
      preferredPreyCritterId: 'hatch',
    },
  ];
  const hatchPreyRes = computeCustomModuleAnalysis(hatchPreyMod, 1.0, dlcs);
  assert.equal(hatchPreyRes.livePredationLoops.length, 1);
  assert.equal(hatchPreyRes.livePredationLoops[0].satisfied, false);
  assert.ok(Math.abs(hatchPreyRes.livePredationLoops[0].requiredHeadsPerCycle - 1.0) < 0.01);
  assert.ok(Math.abs(hatchPreyRes.livePredationLoops[0].overkillDeadMeatKgPerKill - 1.5) < 0.01);
  assert.ok(Math.abs(hatchPreyRes.livePredationLoops[0].effectiveOutputMultiplier - 0.625) < 0.001);
  const hatchBrineNet = hatchPreyRes.allRows.find((r) => r.materialId === 'brine_ice')?.net ?? 0;
  assert.ok(Math.abs(hatchBrineNet - 320) < 0.1, `expected Hatch overkill brine_ice 320, got ${hatchBrineNet}`);

  // 2 Rhex (live_dartle_rhex + extra tough_meat_rhex) + 2 Dartle + 4 Dew Drippers balance check
  const twoByTwoMod = createBlankCustomModule('ranching', '2 Rhex + 2 Dartle + 4 Dew');
  twoByTwoMod.critters = [
    {
      uid: 'rx-2',
      critterId: 'rhex',
      dietId: 'live_dartle_rhex',
      count: 2,
      tameHappy: true,
      aquaticGroomed: false,
      eggMode: 'hatch_drown',
      preferredPreyCritterId: 'dartle',
      extraDiets: [{ dietId: 'tough_meat_rhex' }],
    },
    {
      uid: 'dt-2',
      critterId: 'dartle',
      dietId: 'dew_dartle',
      count: 2,
      tameHappy: true,
      aquaticGroomed: false,
      eggMode: 'hatch_live_prey',
    },
  ];
  twoByTwoMod.plants = [
    { uid: 'dw-4', plantId: 'plant_dewdripper', count: 4, wild: false },
  ];
  const twoByTwoRes = computeCustomModuleAnalysis(twoByTwoMod, 1.0, dlcs);
  assert.equal(twoByTwoRes.livePredationLoops[0].satisfied, true, '2 Dartle should satisfy 2 Rhex after eating self tough_meat');
  const twoToughNet = twoByTwoRes.allRows.find((r) => r.materialId === 'tough_meat')?.net ?? 99;
  const twoBrineNet = twoByTwoRes.allRows.find((r) => r.materialId === 'brine_ice')?.net ?? 0;
  assert.ok(Math.abs(twoToughNet) < 0.01, `expected tough_meat net 0, got ${twoToughNet}`);
  assert.ok(Math.abs(twoBrineNet - 112) < 0.1, `expected net brine_ice 112 (152 - 40), got ${twoBrineNet}`);

  // Pre-reservation conservation: extraDiet livePrey vs primary livePrey on same bucket must never double-grant
  const contestMod = createBlankCustomModule('ranching', 'PreReserve Conservation');
  contestMod.critters = [
    {
      uid: 'rx-a',
      critterId: 'rhex',
      dietId: 'dartle_meat_rhex',
      count: 2,
      tameHappy: true,
      aquaticGroomed: false,
      eggMode: 'hatch_drown',
      extraDiets: [{ dietId: 'live_dartle_rhex', preferredPreyCritterId: 'dartle' }],
    },
    {
      uid: 'rx-b',
      critterId: 'rhex',
      dietId: 'live_dartle_rhex',
      count: 2,
      tameHappy: true,
      aquaticGroomed: false,
      eggMode: 'hatch_drown',
      preferredPreyCritterId: 'dartle',
    },
    {
      uid: 'dt-8',
      critterId: 'dartle',
      dietId: 'dew_dartle',
      count: 8,
      tameHappy: true,
      aquaticGroomed: false,
      eggMode: 'hatch_live_prey',
    },
  ];
  const contestRes = computeCustomModuleAnalysis(contestMod, 1.0, dlcs);
  const sumSupplied = contestRes.livePredationLoops.reduce((s, l) => s + l.suppliedHeadsPerCycle, 0);
  assert.ok(Math.abs(sumSupplied - 2.24) < 0.01, `expected conserved supplied heads 2.24, got ${sumSupplied}`);
  const loopA = contestRes.livePredationLoops.find((l) => l.predatorUid === 'rx-a')!;
  const loopB = contestRes.livePredationLoops.find((l) => l.predatorUid === 'rx-b')!;
  assert.ok(Math.abs(loopA.suppliedHeadsPerCycle - 2.0) < 0.01);
  assert.ok(Math.abs(loopB.suppliedHeadsPerCycle - 0.24) < 0.01);

  // DLC5 Jawbo eating Merpip override (1 head/cycle per Jawbo) & baby-only Rhex prey coverage
  const jawboMerpipMod = createBlankCustomModule('ranching', 'Jawbo Merpip');
  jawboMerpipMod.critters = [
    {
      uid: 'jb-m',
      critterId: 'jawbo',
      dietId: 'live_pacu_jawbo',
      count: 2,
      tameHappy: true,
      aquaticGroomed: true,
      eggMode: 'hatch_starve',
      preferredPreyCritterId: 'merpip',
    },
  ];
  const jawboMerpipRes = computeCustomModuleAnalysis(jawboMerpipMod, 1.0, ['base', 'prehistoric', 'aquatic']);
  assert.ok(Math.abs(jawboMerpipRes.livePredationLoops[0].requiredHeadsPerCycle - 2.0) < 0.01);

  const lumbBabyMod = createBlankCustomModule('ranching', 'Rhex LumbBaby');
  lumbBabyMod.critters = [
    {
      uid: 'rx-l',
      critterId: 'rhex',
      dietId: 'live_dartle_rhex',
      count: 1,
      tameHappy: true,
      aquaticGroomed: false,
      eggMode: 'hatch_drown',
      preferredPreyCritterId: 'lumb',
    },
  ];
  const lumbBabyRes = computeCustomModuleAnalysis(lumbBabyMod, 1.0, dlcs);
  assert.equal(lumbBabyRes.livePredationLoops[0].isBabyOnlyPreferredPrey, true);
  assert.ok(Math.abs(lumbBabyRes.livePredationLoops[0].overkillDeadMeatKgPerKill - 11.5) < 0.01);
  assert.ok(Math.abs(lumbBabyRes.livePredationLoops[0].effectiveOutputMultiplier - 25 / 48) < 0.001);

  // Colony balance also resolves live predation loops without double-counting eaten prey meat
  const colRes = computeColonyBalance(
    dlcs,
    {
      normalCount: 0,
      bionicCount: 0,
      flydoCount: 0,
      normalOxygenModifier: 1,
      bionicPowerBankType: 'metal',
      includeDupeFoodKcal: false,
    },
    [],
    [
      {
        instanceId: 'col-rhex',
        critterId: 'rhex',
        dietId: 'live_dartle_rhex',
        count: 4,
        tameHappy: true,
        aquaticGroomed: false,
        plantMode: 'domestic',
        eggMode: 'hatch_drown',
        preferredPreyCritterId: 'dartle',
      },
      {
        instanceId: 'col-dartle',
        critterId: 'dartle',
        dietId: 'dew_dartle',
        count: 15,
        tameHappy: true,
        aquaticGroomed: false,
        plantMode: 'domestic',
        eggMode: 'hatch_live_prey',
      },
    ],
    true,
    [],
    [
      {
        instanceId: 'col-dew',
        plantId: 'plant_dewdripper',
        count: 30,
        wild: false,
      },
    ],
    WIKI_PLANT_MAP,
  );
  const colBrineNet = colRes.rows.find((r) => r.materialId === 'brine_ice')?.netPerCycle ?? 0;
  const colMeatRow = colRes.rows.find((r) => r.materialId === 'meat');
  const colFoodRow = colRes.rows.find((r) => r.materialId === 'food_kcal');
  const meatFoldKcal = (colFoodRow?.sources || [])
    .filter((s) => s.label.endsWith('· 肉折算'))
    .reduce((sum, s) => sum + s.amountPerCycle, 0);
  assert.ok(Math.abs(colBrineNet - 212) < 0.05, `colony balance brine_ice expected 212, got ${colBrineNet}`);
  assert.equal(colMeatRow, undefined, 'unconsumed net-surplus meat must be folded into food_kcal and hidden from duplicate surplus rows');
  assert.ok(Math.abs(meatFoldKcal - 500) < 2, `expected 0.25 kg dartle meat folded as 500 kcal, got ${meatFoldKcal}`);
});

test('30. Live-prey predation: Jawbo + Pacu preset and Lura Plant + Gnit (zero meat overflow)', () => {
  const dlcs: DlcId[] = ['base', 'prehistoric'];
  const jawboTpl = PRODUCTION_MODULES.find((m) => m.id === 'ranch_prehistoric_jawbo_pacu');
  assert.ok(jawboTpl, 'ranch_prehistoric_jawbo_pacu built-in preset must exist');
  const jawboMod = createCustomModuleFromTemplate(jawboTpl);
  const jawboRes = computeCustomModuleAnalysis(jawboMod, 1.0, dlcs);
  assert.equal(jawboRes.solverDiagnostics.converged, true);
  assert.equal(jawboRes.livePredationLoops.length, 1);
  assert.equal(jawboRes.livePredationLoops[0].preyGroup, 'aquatic_pacu');
  assert.equal(jawboRes.livePredationLoops[0].satisfied, true);
  const filletNet = jawboRes.allRows.find((r) => r.materialId === 'pacu_fillet')?.net ?? 0;
  // 5 Pacu: 0.20 rep fillet + ~0.4667 overflow fillet = ~0.6667 kg/c (eaten Pacu not double-counted)
  assert.ok(
    Math.abs(filletNet - 2 / 3) < 0.02,
    `expected pacu_fillet ~0.6667, got ${filletNet.toFixed(4)}`,
  );

  // Lura Plant (12 domestic) + 1 Gnit (hatch_live_prey) => +264 kg/c amber, 0 meat overflow
  const luraMod = createBlankCustomModule('hybrid', 'Lura + Gnit');
  luraMod.plants = [
    {
      uid: 'lura-1',
      plantId: 'plant_lura',
      count: 12,
      wild: false,
      preferredPreyCritterId: 'gnit',
    },
  ];
  luraMod.critters = [
    {
      uid: 'gnit-1',
      critterId: 'gnit',
      dietId: 'gnit_nectar',
      count: 1,
      tameHappy: true,
      aquaticGroomed: false,
      eggMode: 'hatch_live_prey',
    },
  ];
  const luraRes = computeCustomModuleAnalysis(luraMod, 1.0, dlcs);
  assert.equal(luraRes.livePredationLoops.length, 1);
  assert.equal(luraRes.livePredationLoops[0].preyGroup, 'flying_critter');
  assert.equal(luraRes.livePredationLoops[0].satisfied, true);
  const amberNet = luraRes.allRows.find((r) => r.materialId === 'amber')?.net ?? 0;
  assert.ok(Math.abs(amberNet - 264) < 1.0, `expected amber ~264 kg/c, got ${amberNet}`);
  const meatNet = luraRes.allRows.find((r) => r.materialId === 'meat')?.net ?? 0;
  assert.equal(meatNet, 0, 'Gnit has 0 meatKgPerDeath and must not emit overflow meat');
});

test('31. Critter Multi-Diet (extraDiets): primary fallback and internal loop auto-deduction', () => {
  const dlcs: DlcId[] = ['base', 'prehistoric'];
  // 4 Rhexes: primary dartle_meat_rhex (0.5 kg/c meat each), extra tough_meat_rhex (0.5 kg/c tough_meat each).
  // 4 Rhexes self-produce 1.625 kg/c tough_meat => extra diet auto-consumes 1.625 / 2.0 = 81.25%, primary drops to 18.75% (0.375 kg/c meat).
  const selfLoopMod = createBlankCustomModule('ranching', 'Rhex Self Tough Meat Loop');
  selfLoopMod.critters = [
    {
      uid: 'rhex-multi',
      critterId: 'rhex',
      dietId: 'dartle_meat_rhex',
      count: 4,
      tameHappy: true,
      aquaticGroomed: false,
      eggMode: 'hatch_drown',
      extraDiets: [{ dietId: 'tough_meat_rhex' }],
    },
  ];
  const res = computeCustomModuleAnalysis(selfLoopMod, 1.0, dlcs);
  const toughNet = res.allRows.find((r) => r.materialId === 'tough_meat')?.net ?? 0;
  const meatNet = res.allRows.find((r) => r.materialId === 'meat')?.net ?? 0;
  const brineNet = res.allRows.find((r) => r.materialId === 'brine_ice')?.net ?? 0;
  assert.ok(Math.abs(toughNet) < 0.01, `expected self-produced tough_meat fully consumed (net 0), got ${toughNet}`);
  assert.ok(Math.abs(meatNet - -0.375) < 0.01, `expected primary meat deducted to -0.375 kg/c, got ${meatNet}`);
  assert.ok(Math.abs(brineNet - 256) < 0.1, `expected brine_ice 256 kg/c, got ${brineNet}`);

  // Zero internal supply for extra diet => stays 100% on primary diet
  const zeroInternalMod = createBlankCustomModule('ranching', 'Rhex Extra Diet No Internal Supply');
  zeroInternalMod.critters = [
    {
      uid: 'rhex-zero',
      critterId: 'rhex',
      dietId: 'live_dartle_rhex',
      count: 1,
      tameHappy: true,
      aquaticGroomed: false,
      eggMode: 'hatch_drown',
      preferredPreyCritterId: 'dartle',
      extraDiets: [{ dietId: 'dartle_meat_rhex' }],
    },
  ];
  const zeroRes = computeCustomModuleAnalysis(zeroInternalMod, 1.0, dlcs);
  const zeroBrine = zeroRes.allRows.find((r) => r.materialId === 'brine_ice')?.net ?? 0;
  assert.ok(Math.abs(zeroBrine - 128) < 0.1, `expected 100% live_dartle_rhex (128 kg/c brine_ice), got ${zeroBrine}`);
  assert.ok(Math.abs(zeroRes.livePredationLoops[0].requiredHeadsPerCycle - 1.0) < 0.01);
});

test('32. Reverse Balancer live-prey pools, amplifyClosedLoop toggle, and share-code/migration roundtrip', () => {
  const dlcs: DlcId[] = ['base', 'prehistoric'];
  // With amplifyClosedLoop: true, targeting net 212 kg/c brine_ice via Rhex live-prey resolves 4 Rhex + 15 Dartle + 30 Dew Dripper
  const ampRes = solveReverseProductionChain({
    targetMaterialId: 'brine_ice',
    targetAmountPerCycle: 212,
    maxDepth: 4,
    enabledDlcs: dlcs,
    producerOverrides: { brine_ice: 'crt:rhex:live_dartle_rhex' },
    roundUp: true,
    amplifyClosedLoop: true,
  });
  assert.ok((ampRes.closedLoopMultiplier ?? 1) > 1.5, `expected closedLoopMultiplier > 1.5, got ${ampRes.closedLoopMultiplier}`);
  const rhexAgg = ampRes.aggregatedUnits.find((a) => a.candidate.entityId === 'rhex');
  const dartleAgg = ampRes.aggregatedUnits.find((a) => a.candidate.entityId === 'dartle');
  const dewAgg = ampRes.aggregatedUnits.find((a) => a.candidate.entityId === 'plant_dewdripper');
  assert.equal(rhexAgg?.appliedUnits, 4, `expected 4 Rhex, got ${rhexAgg?.appliedUnits}`);
  assert.equal(dartleAgg?.appliedUnits, 15, `expected 15 Dartle, got ${dartleAgg?.appliedUnits}`);
  assert.equal(dartleAgg?.candidate.eggMode, 'hatch_live_prey');
  assert.equal(dewAgg?.appliedUnits, 30, `expected 30 Dew Dripper, got ${dewAgg?.appliedUnits}`);

  // With amplifyClosedLoop: false (default), preserves legacy non-amplified sizing (2 Rhex)
  const legacyRes = solveReverseProductionChain({
    targetMaterialId: 'brine_ice',
    targetAmountPerCycle: 212,
    maxDepth: 4,
    enabledDlcs: dlcs,
    producerOverrides: { brine_ice: 'crt:rhex:live_dartle_rhex' },
    roundUp: true,
    amplifyClosedLoop: false,
  });
  assert.equal(legacyRes.closedLoopMultiplier, 1);
  const legacyRhex = legacyRes.aggregatedUnits.find((a) => a.candidate.entityId === 'rhex');
  assert.equal(legacyRhex?.appliedUnits, 2, `expected legacy 2 Rhex without amplification, got ${legacyRhex?.appliedUnits}`);

  // Share-code & migration roundtrip for hatch_live_prey, preferredPreyCritterId, extraDiets
  const mod = createBlankCustomModule('ranching', 'ShareCode LivePrey MultiDiet');
  mod.critters = [
    {
      uid: 'c-rhex',
      critterId: 'rhex',
      dietId: 'live_dartle_rhex',
      count: 4,
      tameHappy: true,
      aquaticGroomed: false,
      eggMode: 'hatch_drown',
      preferredPreyCritterId: 'dartle',
      extraDiets: [{ dietId: 'tough_meat_rhex' }],
    },
    {
      uid: 'c-dartle',
      critterId: 'dartle',
      dietId: 'dew_dartle',
      count: 15,
      tameHappy: true,
      aquaticGroomed: false,
      eggMode: 'hatch_live_prey',
    },
  ];
  mod.plants = [
    {
      uid: 'p-lura',
      plantId: 'plant_lura',
      count: 12,
      wild: false,
      preferredPreyCritterId: 'gnit',
    },
  ];

  const shareCode = encodeBlueprintShareCode({ customModules: [mod] });
  assert.ok(shareCode.startsWith(BLUEPRINT_SHARE_PREFIX));
  const decoded = decodeBlueprintShareCode(shareCode);
  assert.ok(decoded, 'decoded share code must not be null');
  const decodedMigrated = migrateRawColonyPayload(decoded);
  const decodedMod = decodedMigrated.payload.customModules?.[0];
  assert.ok(decodedMod, 'decoded module must exist');
  assert.equal(decodedMod.critters[0].preferredPreyCritterId, 'dartle');
  assert.deepEqual(decodedMod.critters[0].extraDiets, [{ dietId: 'tough_meat_rhex' }]);
  assert.equal(decodedMod.critters[1].eggMode, 'hatch_live_prey');
  assert.equal(decodedMod.plants[0].preferredPreyCritterId, 'gnit');

  const migrated = migrateRawColonyPayload({
    customModules: [mod],
    ranches: [
      {
        instanceId: 'r-1',
        critterId: 'rhex',
        dietId: 'live_dartle_rhex',
        count: 4,
        tameHappy: true,
        aquaticGroomed: false,
        plantMode: 'domestic',
        eggMode: 'hatch_live_prey',
        preferredPreyCritterId: 'dartle',
        extraDiets: [{ dietId: 'tough_meat_rhex' }],
      },
    ],
    plants: [{ instanceId: 'p-1', plantId: 'plant_lura', count: 12, wild: false, preferredPreyCritterId: 'gnit' }],
  });
  assert.equal(migrated.payload.ranches?.[0].eggMode, 'hatch_live_prey');
  assert.equal(migrated.payload.ranches?.[0].preferredPreyCritterId, 'dartle');
  assert.deepEqual(migrated.payload.ranches?.[0].extraDiets, [{ dietId: 'tough_meat_rhex' }]);
  assert.equal(migrated.payload.plants?.[0].preferredPreyCritterId, 'gnit');
});

test('28. Linked-module critter food kcal matches C# ColonyBalanceCalculator across all meat & egg species', () => {
  const dlcs: DlcId[] = ['base', 'prehistoric', 'aquatic'];
  const mod = createBlankCustomModule('ranching', 'Food Kcal Parity');
  mod.critters = [
    {
      uid: 'c-jawbo',
      critterId: 'jawbo',
      dietId: 'pacu_fillet_jawbo',
      count: 2,
      tameHappy: true,
      aquaticGroomed: true,
      eggMode: 'hatch_starve',
    },
    {
      uid: 'c-rhex',
      critterId: 'rhex',
      dietId: 'dartle_meat_rhex',
      count: 2,
      tameHappy: true,
      aquaticGroomed: false,
      eggMode: 'hatch_drown',
    },
    {
      uid: 'c-sanishell',
      critterId: 'sanishell',
      dietId: 'pdirt_sanishell',
      count: 2,
      tameHappy: true,
      aquaticGroomed: false,
      eggMode: 'hatch_drown',
    },
    {
      uid: 'c-beakon',
      critterId: 'beakon',
      dietId: 'pearl_beakon',
      count: 4,
      tameHappy: true,
      aquaticGroomed: true,
      eggMode: 'bin_heat_omelette',
    },
    {
      uid: 'c-hatch',
      critterId: 'stone_hatch',
      dietId: 'igneous',
      count: 4,
      tameHappy: true,
      aquaticGroomed: false,
      eggMode: 'crack_grill_omelette',
    },
    {
      uid: 'c-squid',
      critterId: 'glo_squid',
      dietId: 'seakomb_glo_squid',
      count: 1,
      tameHappy: true,
      aquaticGroomed: true,
      eggMode: 'hatch_starve',
    },
  ];

  const wb = computeCustomModuleAnalysis(mod, DEFAULT_PIPE_WIRE_FACTOR, dlcs);
  assert.ok(wb.critterSummary.prehistoricPacuFilletKgPerCycle > 0, 'Jawbo must populate prehistoricPacuFilletKgPerCycle');
  assert.ok(wb.critterSummary.shellfishMeatKgPerCycle > 0, 'Sanishell must populate shellfishMeatKgPerCycle');
  assert.ok(wb.critterSummary.pacuFilletKgPerCycle > 0, 'Beakon replacement meat populates pacuFilletKgPerCycle separately');
  assert.ok(wb.critterSummary.toughMeatKgPerCycle > 0, 'Rhex populates toughMeatKgPerCycle');
  assert.ok(wb.critterSummary.squidMeatKgPerCycle > 0, 'Glo Squid populates squidMeatKgPerCycle');

  const omeletteKg = wb.allRows.find((r) => r.materialId === 'omelette')?.produced ?? 0;
  const rawEggKg = wb.allRows.find((r) => r.materialId === 'raw_egg')?.produced ?? 0;
  assert.ok(omeletteKg > 0 && rawEggKg > 0, 'Both omelette (bin_heat) and raw_egg (crack_grill) must be produced');

  // Exact C# ColonyBalanceCalculator.cs:879-886 formula
  const csharpExpectedKcal =
    wb.critterSummary.meatKgPerCycle * 2000.0 +
    wb.critterSummary.pacuFilletKgPerCycle * 1600.0 +
    wb.critterSummary.shellfishMeatKgPerCycle * 1600.0 +
    wb.critterSummary.prehistoricPacuFilletKgPerCycle * ((4.0 * 2800.0) / 6.0) +
    omeletteKg * 2800.0 +
    rawEggKg * 1600.0 +
    wb.critterSummary.toughMeatKgPerCycle * ((3.2 * 5000.0) / 6.0) +
    wb.critterSummary.squidMeatKgPerCycle * 800.0;

  const tsFoodKcal = computeModuleCritterFoodKcal(wb);
  assert.ok(Math.abs(tsFoodKcal - csharpExpectedKcal) < 1e-6, `TS=${tsFoodKcal} vs C#=${csharpExpectedKcal}`);
});

test('29. Atomic moduleHistoryReducer supports 50-step Undo/Redo safely under repeated pure calls', () => {
  const m1 = createBlankCustomModule('industrial', 'Mod 1');
  const m2 = createBlankCustomModule('ranching', 'Mod 2');
  let state = createInitialModuleHistoryState([m1], m1.id);
  assert.equal(state.activeId, m1.id);
  assert.equal(state.past.length, 0);

  // Pure reducer called twice with identical state (simulating React 19 StrictMode double-invoke)
  const sA = moduleHistoryReducer(state, { type: 'update', updater: (prev) => [...prev, m2] });
  const sB = moduleHistoryReducer(state, { type: 'update', updater: (prev) => [...prev, m2] });
  assert.equal(sA.present.length, 2);
  assert.equal(sA.past.length, 1);
  assert.equal(sB.past.length, 1, 'Double invocation must not corrupt shared refs or push duplicate history');

  // Push 60 edits -> capped at 50 history steps
  state = sA;
  for (let i = 0; i < 60; i++) {
    state = moduleHistoryReducer(state, {
      type: 'update',
      updater: (prev) => prev.map((m, idx) => (idx === 0 ? { ...m, name: `Mod 1 v${i}` } : m)),
    });
  }
  assert.equal(state.past.length, 50, 'History stack must cap at 50 steps');

  // Undo & Redo preserve activeId and invert cleanly
  const afterUndo = moduleHistoryReducer(state, { type: 'undo' });
  assert.equal(afterUndo.past.length, 49);
  assert.equal(afterUndo.future.length, 1);
  assert.equal(afterUndo.present[0].name, 'Mod 1 v58');

  const afterRedo = moduleHistoryReducer(afterUndo, { type: 'redo' });
  assert.equal(afterRedo.past.length, 50);
  assert.equal(afterRedo.future.length, 0);
  assert.equal(afterRedo.present[0].name, 'Mod 1 v59');

  // Deleting active module automatically updates activeId
  const afterRemoveActive = moduleHistoryReducer(sA, {
    type: 'update',
    updater: (prev) => prev.filter((m) => m.id !== m1.id),
  });
  assert.equal(afterRemoveActive.activeId, m2.id);
});

test('30. Multi-map legacy building migration & ModuleContributor cache invalidation', () => {
  // 1) maps[*].buildings legacy IDs (e.g. biodiesel_generator -> petroleum_generator_biodiesel) must be migrated
  const rawPayload = {
    buildings: [{ instanceId: 'root-b1', buildingId: 'biodiesel_generator', count: 1, uptimePercent: 100 }],
    maps: [
      {
        id: 'map-1',
        name: '副星',
        buildings: [
          {
            instanceId: 'map-b1',
            buildingId: 'prehistoric_smoker',
            count: 2,
            uptimePercent: 50,
            extraRecipes: [{ slotId: 's1', buildingId: 'prehistoric_smoker_veggies', uptimePercent: 25 }],
          },
        ],
      },
    ],
  };
  const { payload } = migrateRawColonyPayload(rawPayload);
  assert.equal(payload.buildings?.[0].buildingId, 'petroleum_generator_biodiesel');
  assert.equal(payload.maps?.[0].buildings?.[0].buildingId, 'prehistoric_smoker_tough_meat');
  assert.equal(
    payload.maps?.[0].buildings?.[0].extraRecipes?.[0].buildingId,
    'prehistoric_smoker_veggie_poppers',
  );

  // 2) Registering / unregistering a ModuleContributor must invalidate cached analysis for the exact same module object
  const mod = createBlankCustomModule('industrial', 'Cache Version Invalidation Test');
  mod.buildings = [
    {
      instanceId: 'e1',
      buildingId: 'electrolyzer',
      count: 1,
      uptimePercent: 100,
      supportEnabled: false,
      supportStacks: 1,
    },
  ];
  const before = computeCustomModuleAnalysis(mod, 1.0, ['base']);
  const contribId = 'test_cache_invalidation_contrib';
  try {
    registerModuleContributor(contribId, () => ({
      powerConsumedW: 123,
      powerConsumedPeakW: 123,
      outputs: [{ materialId: 'steel', amountPerCycle: 50 }],
    }));
    const withContrib = computeCustomModuleAnalysis(mod, 1.0, ['base']);
    assert.ok(
      Math.abs(withContrib.powerConsumedW - (before.powerConsumedW + 123)) < 1e-6,
      'Registering contributor must invalidate analysis cache',
    );
    assert.ok(
      withContrib.netOutputs.some((r) => r.materialId === 'steel' && Math.abs(r.net - 50) < 1e-6),
    );
  } finally {
    unregisterModuleContributor(contribId);
  }
  const after = computeCustomModuleAnalysis(mod, 1.0, ['base']);
  assert.ok(
    Math.abs(after.powerConsumedW - before.powerConsumedW) < 1e-6,
    'Unregistering contributor must invalidate analysis cache',
  );
  assert.ok(!after.netOutputs.some((r) => r.materialId === 'steel'));
});

test('31. ONI2 compressed share code round-trips cleanly, shrinks payload, and keeps ONI1 compatibility', async () => {
  const mods = PRODUCTION_MODULES.slice(0, 3).map((tpl) => createCustomModuleFromTemplate(tpl));
  const samplePayload = {
    enabledDlcs: ['base', 'spaced_out', 'prehistoric'],
    customModules: mods,
  };

  const legacyCode = encodeBlueprintShareCode(samplePayload);
  const compressedCode = await encodeBlueprintShareCodeAsync(samplePayload);

  assert.ok(legacyCode.startsWith(BLUEPRINT_SHARE_PREFIX));
  assert.ok(compressedCode.startsWith(BLUEPRINT_COMPRESSED_SHARE_PREFIX));
  assert.ok(
    compressedCode.length < legacyCode.length * 0.65,
    `Expected ONI2 (${compressedCode.length}) to be significantly shorter than ONI1 (${legacyCode.length})`,
  );

  const decodedCompressed = await decodeBlueprintShareCodeAsync(compressedCode);
  assert.ok(decodedCompressed);
  assert.equal((decodedCompressed!.customModules as unknown[]).length, 3);
  assert.equal((decodedCompressed!.customModules as Array<{ name: string }>)[0].name, mods[0].name);

  // Backwards compatibility: parsePlannerImportTextAsync accepts both ONI2 and ONI1
  const parsedV2 = await parsePlannerImportTextAsync(compressedCode);
  const parsedV1 = await parsePlannerImportTextAsync(legacyCode);
  assert.equal(parsedV2.ok, true);
  assert.equal(parsedV1.ok, true);
  if (parsedV2.ok && parsedV1.ok) {
    assert.equal(parsedV2.format, 'share_code');
    assert.equal(parsedV1.format, 'share_code');
    assert.equal((parsedV2.data.customModules as unknown[]).length, 3);
    assert.equal((parsedV1.data.customModules as unknown[]).length, 3);
  }
});

test('32. Shared computeRanchForwardSummary & ecoIndexes avoid plantInputs double-counting and unify Desktop/Mobile stats', () => {
  const dlcs: DlcId[] = ['base', 'prehistoric', 'aquatic'];
  const availablePlants = WIKI_PLANTS.filter((p) => dlcs.includes(p.dlc));
  const availableCritters = CRITTERS.filter((c) => dlcs.includes(c.dlc));
  const plantsByOutputMaterial = buildPlantsByOutputMaterial(availablePlants);
  const crittersByFeed = buildCrittersByFeedMaterial(availableCritters, dlcs);
  const crittersByLivePlant = buildCrittersByLivePlantId(availableCritters, dlcs);

  assert.ok(plantsByOutputMaterial.get('ovagro_fig')?.length, 'Expected ovagro_fig plant supplier');
  assert.ok(crittersByFeed.get('igneous_rock')?.length, 'Expected stone_hatch feed lookup');
  assert.ok(crittersByLivePlant.get('plant_mealwood')?.length, 'Expected drecko live grazing lookup');

  const summary = computeRanchForwardSummary({
    ranches: [
      {
        instanceId: 'r-jawbo',
        critterId: 'jawbo',
        dietId: 'pacu_fillet_jawbo',
        count: 2,
        tameHappy: true,
        aquaticGroomed: true,
        plantMode: 'domestic',
        eggMode: 'hatch_starve',
      },
    ],
    plants: [
      {
        instanceId: 'p-bristle',
        plantId: 'plant_bristle_blossom',
        count: 5,
        wild: false,
      },
    ],
    enabledDlcs: dlcs,
    timeUnit: 'kg_per_cycle',
    plantsByOutputMaterial,
  });

  // 5 domestic Bristle Blossoms consume 5 * 20 = 100 kg/cycle water (never 200 kg/cycle double-counted!)
  assert.ok(
    Math.abs((summary.plantInputs['water'] || 0) - 100) < 1e-6,
    `Expected exactly 100 kg/cycle water input for 5 Bristle Blossoms, got ${summary.plantInputs['water']}`,
  );
  assert.equal(summary.totalPlants, 5);
  assert.equal(summary.totalCritters, 2);
  assert.ok(summary.estimatedDuplicantsFed > 0, 'Jawbo should yield positive estimatedDuplicantsFed');
});

test('33. Blueprint catalog covers all official catalog machines, 4kW insulated wire, and real occupancy/build-rule checks', () => {
  const officialDlcs: DlcId[] = ['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic'];
  const catalog = getBlueprintCatalog(officialDlcs);
  const defMap = getBlueprintDefMap(officialDlcs);

  // Verify 5-tier wire spec includes U60 4 kW Insulated Conductive Wire
  assert.equal(WIRE_TIER_SPECS.wire_4kw_insulated.maxWatts, 4000);
  assert.ok(defMap.wire_bridge_4kw, '4kW insulated wire bridge must exist');

  // Verify every active official building in activeCatalog maps to a valid blueprint definition
  const activeBuildingMap = getActiveBuildingMap(officialDlcs);
  const coveredCatalogIds = new Set(
    catalog.map((d) => d.catalogBuildingId).filter((id): id is string => Boolean(id)),
  );
  const coveredGroups = new Set(
    catalog.map((d) => d.catalogGroupId).filter((id): id is string => Boolean(id)),
  );
  for (const b of Object.values(activeBuildingMap)) {
    const info = getBuildingRecipeGroupInfo(b.id, officialDlcs);
    const hasMatch =
      Boolean(defMap[b.id]) ||
      coveredCatalogIds.has(b.id) ||
      (info ? coveredGroups.has(info.groupId) : false);
    assert.ok(hasMatch, `Blueprint catalog missing physical building for catalog recipe: ${b.id}`);
  }

  // Real ONI placement rule checks: OnFloor warning when floating, clean when supported, blocked when overlapping
  const doc = createBlankBlueprintDocument('Rule Test', 20, 12);
  const elecDef = defMap.electrolyzer;
  assert.ok(elecDef && elecDef.width === 2 && elecDef.height === 2);

  const floatingCheck = validateBuildingPlacement(doc, elecDef, 5, 5, 0, false, defMap);
  assert.equal(floatingCheck.ok, true);
  assert.ok(floatingCheck.warnings.length > 0, 'Floating OnFloor electrolyzer should emit floor support warning');

  doc.buildings.push(
    { uid: 'f1', defId: 'tile', x: 5, y: 7, rotation: 0 },
    { uid: 'f2', defId: 'tile', x: 6, y: 7, rotation: 0 },
  );
  const supportedCheck = validateBuildingPlacement(doc, elecDef, 5, 5, 0, false, defMap);
  assert.equal(supportedCheck.ok, true);
  assert.equal(supportedCheck.warnings.length, 0);

  // Rotation & port transform check
  const bridgeDef = defMap.liquid_bridge;
  const panelDef = defMap.contact_conductive_pipe_bridge;
  const ports0 = getTransformedPorts(bridgeDef, 2, 2, 0, false);
  const ports90 = getTransformedPorts(bridgeDef, 2, 2, 90, false);
  assert.equal(ports0.length, 2);
  assert.equal(ports90.length, 2);
  assert.notEqual(ports0[1].wy, ports90[1].wy);

  // 3×1 bridge crossing check (liquid_bridge & contact_conductive_pipe_bridge)
  const bridgeCrossDoc = createBlankBlueprintDocument('Bridge Cross', 16, 12);
  bridgeCrossDoc.buildings.push({ uid: 'lb-h', defId: 'liquid_bridge', x: 5, y: 6, rotation: 0 });
  // Same-center '+' cross
  assert.equal(validateBuildingPlacement(bridgeCrossDoc, panelDef, 6, 5, 90, false, defMap).ok, true, 'Conduction panel can cross liquid bridge center (+)');
  assert.equal(validateBuildingPlacement(bridgeCrossDoc, bridgeDef, 6, 5, 90, false, defMap).ok, true, 'Liquid bridge can cross liquid bridge center (+)');
  // Middle cell crossing existing bridge endpoint (order-independent)
  assert.equal(validateBuildingPlacement(bridgeCrossDoc, panelDef, 5, 5, 90, false, defMap).ok, true, 'Conduction panel middle cell can cross liquid bridge endpoint');
  assert.equal(validateBuildingPlacement(bridgeCrossDoc, bridgeDef, 7, 5, 90, false, defMap).ok, true, 'Liquid bridge middle cell can cross liquid bridge endpoint');
  // Reverse order: conduction panel first, liquid bridge crossing its center & endpoint
  const panelCrossDoc = createBlankBlueprintDocument('Panel Cross', 16, 12);
  panelCrossDoc.buildings.push({ uid: 'cp-h', defId: 'contact_conductive_pipe_bridge', x: 5, y: 6, rotation: 0 });
  assert.equal(validateBuildingPlacement(panelCrossDoc, bridgeDef, 6, 5, 90, false, defMap).ok, true, 'Liquid bridge can cross conduction panel center (+)');
  assert.equal(validateBuildingPlacement(panelCrossDoc, bridgeDef, 5, 5, 90, false, defMap).ok, true, 'Liquid bridge middle cell can cross conduction panel endpoint');
  // Endpoint-on-endpoint collision must still be blocked
  assert.equal(validateBuildingPlacement(bridgeCrossDoc, panelDef, 5, 6, 0, false, defMap).ok, false, 'Overlapping bridge endpoints must still collide');
  assert.equal(validateBuildingPlacement(bridgeCrossDoc, panelDef, 7, 6, 0, false, defMap).ok, false, 'Touching bridge endpoints must still collide');

  // Liquid placement blocked on solid/airflow tiles, allowed on mesh tiles & empty air
  doc.buildings.push(
    { uid: 'af1', defId: 'airflow_tile', x: 10, y: 7, rotation: 0 },
    { uid: 'ms1', defId: 'mesh_tile', x: 11, y: 7, rotation: 0 },
  );
  assert.equal(canPlaceLiquidAt(doc, 5, 7, defMap), false, 'Solid tile must block liquid');
  assert.equal(canPlaceLiquidAt(doc, 10, 7, defMap), false, 'Airflow tile must block liquid');
  assert.equal(canPlaceLiquidAt(doc, 11, 7, defMap), true, 'Mesh tile must allow liquid');
  assert.equal(canPlaceLiquidAt(doc, 12, 7, defMap), true, 'Empty space must allow liquid');
});

test('34. Blueprint Room Space Overlay (F11) detects 2×5 steam room, 32-tile Pacu pool, and liquid-lock enclosure', () => {
  const officialDlcs: DlcId[] = ['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic'];
  const defMap = getBlueprintDefMap(officialDlcs);

  // Preset 1: AT/ST (2×5 steam chamber) + 32-tile Pacu pool
  const atstDoc = BLUEPRINT_PRESETS[0].build();
  const atstRooms = analyzeBlueprintRooms(atstDoc, defMap);
  const pacuRoom = atstRooms.rooms.find((r) => r.maxLiquidPoolTiles === 32);
  assert.ok(pacuRoom, 'AT/ST preset must detect enclosed Pacu room with 32-tile continuous liquid pool');
  const pacuCap = computeCritterRoomCapacity(pacuRoom, CRITTERS.find((c) => c.id === 'pacu')!);
  assert.equal(pacuCap.maxCritters, 4, '32-tile liquid pool must hold exactly 4 Pacus (8 water tiles/critter)');

  // Preset 4: Lura + Mimika farm with vertical liquid lock sealing entrance
  const farmDoc = BLUEPRINT_PRESETS.find((p) => p.id === 'preset-lura-mimika-farm')!.build();
  const farmRooms = analyzeBlueprintRooms(farmDoc, defMap);
  assert.ok(farmRooms.rooms.length >= 1, 'Lura farm with liquid lock must enclose chamber');
  assert.ok(farmRooms.totalLiquidTiles >= 2, 'Lura farm must count liquid lock cells');
});

test('35. Blueprint 5-tier Power Circuit Analyzer supports 4kW insulated wire, transformer isolation, overload & mixed-wire bottleneck alerts', () => {
  const officialDlcs: DlcId[] = ['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic'];
  const defMap = getBlueprintDefMap(officialDlcs);

  // Preset 1 separates 20kW spine & 4kW insulated Aquatuner branch via Large Power Transformer
  const atstDoc = BLUEPRINT_PRESETS[0].build();
  const atstPower = analyzeBlueprintPower(atstDoc, defMap);
  assert.ok(atstPower.circuits.length >= 2, 'Large Power Transformer must isolate primary and secondary circuits');
  const branch4k = atstPower.circuits.find((c) => c.minTier === 'wire_4kw_insulated');
  assert.ok(branch4k, 'Must detect 4 kW insulated wire secondary branch');
  assert.equal(branch4k.minWireCapW, 4000);
  assert.equal(branch4k.isOverloaded, false, '1200W Aquatuner on 4kW insulated wire must not overload');

  // Mixed-wire bottleneck + overload test: 2× 1200W Aquatuners (2400W) on 4kW wire mixed with 1 tile of 1kW wire
  const testDoc = createBlankBlueprintDocument('Overload Test', 16, 10);
  testDoc.buildings.push(
    { uid: 'at1', defId: 'thermo_aquatuner', x: 2, y: 5, rotation: 0 },
    { uid: 'at2', defId: 'thermo_aquatuner', x: 6, y: 5, rotation: 0 },
  );
  testDoc.conduits.power = applyConduitPath(
    testDoc.conduits.power,
    computeOrthogonalPath(3, 6, 7, 6),
    'wire_4kw_insulated',
    'refined_metal',
    testDoc.width,
    testDoc.height,
  );
  // Downgrade 1 segment to 1kW wire -> circuit weakest link drops to 1000W
  testDoc.conduits.power[cellKey(5, 6)] = {
    ...testDoc.conduits.power[cellKey(5, 6)],
    variant: 'wire_1kw',
  };
  const overloadRes = analyzeBlueprintPower(testDoc, defMap);
  assert.equal(overloadRes.circuits.length, 1);
  assert.equal(overloadRes.circuits[0].minWireCapW, 1000);
  assert.equal(overloadRes.circuits[0].peakLoadW, 2400);
  assert.equal(overloadRes.circuits[0].isOverloaded, true);
  assert.equal(overloadRes.circuits[0].hasMixedWireBottleneck, true);
});

test('36. Blueprint bidirectional Workbench sync computes live 6-stage balance, full BOM incl. liquids, and pending checklist', () => {
  const officialDlcs: DlcId[] = ['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic'];
  const hydraDoc = BLUEPRINT_PRESETS.find((p) => p.id === 'preset-spom-hydra')!.build();

  const syncRes = analyzeBlueprintWithWorkbench(hydraDoc, officialDlcs, null, 'expected');
  assert.ok(syncRes.catalogMachineCount >= 4, 'Hydra preset should sync electrolyzer and 3 gas pumps');
  assert.ok(syncRes.analysis.allRows.some((r) => r.materialId === 'oxygen' && r.produced > 0));
  assert.ok(syncRes.bomRows.some((r) => r.category === 'liquid' && r.materialId === 'water'));
  assert.ok(syncRes.bomRows.some((r) => r.category === 'conduit'));

  // Push blueprint back into a Workbench module, then compare pending checklist
  const syncedMod = buildSyncedWorkbenchModuleFromBlueprint(hydraDoc, officialDlcs, null);
  assert.ok(syncedMod.buildings.some((b) => b.buildingId === 'electrolyzer' && b.count === 1));
  const checklist = buildPendingChecklistFromModule(hydraDoc, syncedMod, officialDlcs);
  assert.ok(checklist.length > 0);
  assert.ok(checklist.every((item) => item.remainingCount === 0), 'All synced machines should show 0 remaining');

  // Diff should be completely in-sync immediately after syncing
  const syncedDiff = computeBlueprintWorkbenchDiff(hydraDoc, syncedMod, officialDlcs);
  assert.ok(syncedDiff);
  assert.equal(syncedDiff.isSynced, true);
  assert.equal(syncedDiff.totalDiffItems, 0);

  // Adding a building on canvas and an extra plant on workbench produces exact + / - deltas
  const driftedDoc = {
    ...hydraDoc,
    buildings: [
      ...hydraDoc.buildings,
      { uid: 'diff_extra_elec', defId: 'electrolyzer', x: 0, y: 0, rotation: 0 as const },
    ],
  };
  const driftedMod = {
    ...syncedMod,
    plants: [...syncedMod.plants, { uid: 'diff_extra_plant', plantId: 'plant_mealwood', count: 3, wild: false }],
  };
  const driftedDiff = computeBlueprintWorkbenchDiff(driftedDoc, driftedMod, officialDlcs);
  assert.ok(driftedDiff);
  assert.equal(driftedDiff.isSynced, false);
  const elecDiff = driftedDiff.items.find((i) => i.kind === 'building' && i.entityId === 'electrolyzer');
  assert.ok(elecDiff && elecDiff.delta === 1, 'Extra electrolyzer on canvas should report +1 delta');
  const plantDiff = driftedDiff.items.find((i) => i.kind === 'plant' && i.entityId === 'plant_mealwood');
  assert.ok(plantDiff && plantDiff.delta === -3, 'Extra plant in workbench should report -3 delta');
});

test('37. Single blueprint ONIBP2/ONIBP1 share code round-trip and colony state forward compatibility', async () => {
  const stableDoc = BLUEPRINT_PRESETS[0].build();
  const code = await encodeSingleBlueprintShareCodeAsync(stableDoc);
  assert.ok(code.startsWith('ONIBP2:') || code.startsWith('ONIBP1:'));

  const decoded = await decodeSingleBlueprintShareCodeAsync(code);
  assert.equal(decoded.ok, true);
  if (decoded.ok) {
    assert.equal(decoded.blueprint.name, stableDoc.name);
    assert.equal(decoded.blueprint.buildings.length, stableDoc.buildings.length);
    assert.equal(
      Object.keys(decoded.blueprint.conduits.power).length,
      Object.keys(stableDoc.conduits.power).length,
    );
  }

  // Legacy colony save without `blueprints` still loads cleanly; save with `blueprints` preserves them
  const legacySanitized = sanitizeLoadedColonyState({
    enabledDlcs: ['base'],
    duplicants: { normalCount: 4, bionicCount: 0, flydoCount: 0, normalOxygenModifier: 1, bionicPowerBankType: 'eco', includeDupeFoodKcal: true },
    buildings: [],
  });
  assert.ok(Array.isArray(legacySanitized.blueprints));

  const withBpSanitized = sanitizeLoadedColonyState({
    enabledDlcs: ['base'],
    duplicants: { normalCount: 4, bionicCount: 0, flydoCount: 0, normalOxygenModifier: 1, bionicPowerBankType: 'eco', includeDupeFoodKcal: true },
    buildings: [],
    blueprints: [stableDoc],
    activeBlueprintId: stableDoc.id,
  });
  assert.equal(withBpSanitized.blueprints?.length, 1);
  assert.equal(withBpSanitized.activeBlueprintId, stableDoc.id);
});

test('38. Blueprint building parameters match decompiled ONI configs, icons are all ready, and presets have zero collisions', () => {
  const officialDlcs: DlcId[] = ['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic'];
  const catalog = getBlueprintCatalog(officialDlcs);
  const defMap = getBlueprintDefMap(officialDlcs);

  // Key decompiled geometry & prefab invariants
  const assertSpec = (id: string, w: number, h: number, rule?: string, prefab?: string, mass?: number) => {
    const d = defMap[id];
    assert.ok(d, `Missing blueprint def: ${id}`);
    assert.equal(d.width, w, `${id} width`);
    assert.equal(d.height, h, `${id} height`);
    if (rule) assert.equal(d.buildRule, rule, `${id} buildRule`);
    if (prefab) assert.equal(d.gamePrefabId, prefab, `${id} gamePrefabId`);
    if (mass !== undefined) assert.equal(d.buildCostKg, mass, `${id} buildCostKg`);
  };

  assertSpec('grooming_station', 2, 3, 'OnFloor', 'RanchStation', 400);
  assertSpec('farm_station', 2, 3, 'OnFloor', 'FarmStation', 400);
  assertSpec('power_control_station', 2, 4, 'OnFloor', 'PowerControlStation', 200);
  assertSpec('fish_release', 1, 3, 'Anywhere', 'FishDeliveryPoint', 50);
  assertSpec('power_shutoff', 1, 1, 'Anywhere', 'LogicPowerRelay', 100);
  assertSpec('wire_bridge_4kw', 3, 1, 'WireBridge', 'WireRubberBridge', 35);
  assertSpec('coal_generator', 3, 3, 'OnFloor', 'Generator', 800);
  assertSpec('liquid_shutoff', 1, 2, 'Anywhere', 'LiquidLogicValve', 50);
  assertSpec('gas_shutoff', 1, 2, 'Anywhere', 'GasLogicValve', 50);
  // SteamTurbine2: 800 kg RefinedMetal + 4 BuildingGasket (4 × 50 kg per BuildingLoader) = 1000 kg
  assertSpec('steam_turbine', 5, 3, 'OnFloor', 'SteamTurbine2', 1000);
  assertSpec('research_reactor', 5, 6, 'OnFloor', 'NuclearReactor', 800);
  assertSpec('mercury_ceiling_light', 3, 1, 'OnCeiling', 'MercuryCeilingLight', 200);
  assertSpec('algae_terrarium', 1, 2, 'OnFloor', 'AlgaeHabitat', 400);
  assertSpec('deodorizer', 1, 1, 'OnFloor', 'AirFilter', 100);
  assertSpec('aquatic_grooming_station', 2, 3, 'OnBackWall', 'UnderwaterRanchStation', 400);
  assertSpec('electrolyzer', 2, 2, 'OnFloor', 'Electrolyzer', 200);

  // Valves & power shutoff are foreground buildings (not dimmed bridge_* underlay layers)
  assert.equal(defMap.gas_valve.objectLayer, 'building', 'gas_valve must be foreground building layer');
  assert.equal(defMap.liquid_valve.objectLayer, 'building', 'liquid_valve must be foreground building layer');
  assert.equal(defMap.power_shutoff.objectLayer, 'building', 'power_shutoff must be foreground building layer');
  for (const def of Object.values(defMap)) {
    if (def.objectLayer.startsWith('bridge_')) {
      assert.equal(
        def.isBridge,
        true,
        `Non-bridge building "${def.id}" must not use bridge layer "${def.objectLayer}"`,
      );
    }
  }

  // Steam Turbine exact U60 ports & no solid floor override (sits on insulated tiles)
  assert.equal(defMap.steam_turbine.solidOffsets, undefined);
  assert.equal(defMap.steam_turbine.flippable, true);
  assert.deepEqual(
    defMap.steam_turbine.ports.map((p) => [p.dx, p.dy, p.kind]),
    [
      [4, 0, 'liquid_out'],
      [3, 2, 'power_out'],
      [2, 2, 'logic_in'],
    ],
  );

  // Electrolyzer exact ports: liquid_in(0,1), power_in(1,1), logic_in(1,0)
  assert.deepEqual(
    defMap.electrolyzer.ports.map((p) => [p.dx, p.dy, p.kind]),
    [
      [0, 1, 'liquid_in'],
      [1, 1, 'power_in'],
      [1, 0, 'logic_in'],
    ],
  );

  // Every blueprint catalog def with an explicit iconKey resolves ready in icons-index.json
  // (18 base-game-only rocket/space prefabs lack exported sprites in the Spaced Out! pack)
  const seenBpIds = new Set<string>();
  const seenPrefabs = new Set<string>();
  for (const d of catalog) {
    assert.ok(!seenBpIds.has(d.id), `Duplicate blueprint def id: ${d.id}`);
    seenBpIds.add(d.id);
    if (d.gamePrefabId && !d.catalogBuildingId && d.id !== 'metal_volcano') {
      assert.ok(!seenPrefabs.has(d.gamePrefabId), `Duplicate structural/extra gamePrefabId: ${d.gamePrefabId}`);
      seenPrefabs.add(d.gamePrefabId);
    }
    if (d.iconKey) {
      const resolved = resolveEntityIcon('building', d.id, d.iconKey);
      assert.equal(resolved.status, 'ready', `Blueprint def missing icon in icons-index: ${d.id} (${resolved.iconKey})`);
    }
  }

  // Verify full ONI PLANORDER + Spaced Out! rocket modules coverage (400+ total physical buildings)
  assert.ok(catalog.length >= 400, `Expected >=400 blueprint buildings, got ${catalog.length}`);
  assertSpec('ladder_fast', 1, 1, 'Anywhere', 'LadderFast', 50);
  assertSpec('glass_drywall', 1, 1, 'Anywhere', 'GlassExteriorWall', 100);
  assertSpec('wide_farm_tile', 3, 1, 'Tile', 'WideFarmTile', 300);
  assertSpec('large_backwall_farm', 2, 2, 'Anywhere', 'LargeBackwallFarm', 150);
  assertSpec('pixel_pack', 4, 1, 'Anywhere', 'PixelPack', 125);
  // WallToilet: 100 kg Metal + 2 BuildingGasket (2 × 50 kg per BuildingLoader) = 200 kg
  assertSpec('wall_toilet', 1, 3, 'WallFloor', 'WallToilet', 200);
  assertSpec('contact_conductive_pipe_bridge', 3, 1, 'NoLiquidConduitAtOrigin', 'ContactConductivePipeBridge', 100);
  assertSpec('hep_bridge_tile', 2, 1, 'Tile', 'HEPBridgeTile', 200);
  assertSpec('gantry', 6, 2, 'Anywhere', 'Gantry', 200);
  assert.deepEqual(defMap.gantry.solidOffsets, [[0, 0], [1, 0]]);
  assertSpec('launch_pad', 7, 2, 'Anywhere', 'LaunchPad', 800);
  assertSpec('logic_gate_xor', 2, 2, 'Anywhere', 'LogicGateXOR', 25);
  assertSpec('logic_gate_multiplexer', 3, 4, 'Anywhere', 'LogicGateMultiplexer', 25);
  assertSpec('logic_gate_demultiplexer', 3, 4, 'Anywhere', 'LogicGateDemultiplexer', 25);
  assertSpec('battery', 1, 2, 'OnFloor', 'Battery', 200);
  assertSpec('floor_switch', 1, 1, 'Tile', 'FloorSwitch', 50);
  assert.ok(defMap.jet_suit_locker.ports.some((p) => p.kind === 'liquid_in'), 'JetSuitLocker must include secondary fuel liquid_in');
  assert.ok(defMap.rail_gun.ports.filter((p) => p.kind.endsWith('_in')).length >= 5, 'RailGun must include solid/liquid/gas/power/logic inputs');
  assert.equal(defMap.habitat_module_small.ports.length, 4, 'HabitatModuleSmall must expose 4 secondary gas/liquid ports');

  // Every preset has zero hard placement collisions
  for (const preset of BLUEPRINT_PRESETS) {
    const pdoc = preset.build();
    for (const inst of pdoc.buildings) {
      const def = defMap[inst.defId];
      assert.ok(def, `Preset ${preset.id} references unknown defId ${inst.defId}`);
      const val = validateBuildingPlacement(pdoc, def, inst.x, inst.y, inst.rotation, inst.flippedX, defMap, inst.uid);
      assert.equal(val.ok, true, `Preset ${preset.id} building ${inst.uid} (${inst.defId}) has collision: ${val.errors.join('; ')}`);
    }
  }
});

test('39. Blueprint Disconnect (scissors) tool helpers and standard Aquatuner bypass + thermo automation preset', async () => {
  // 1) disconnectConduitEdge is strictly idempotent (severs reciprocal bits and never reconnects)
  let pipeMap = applyConduitPath({}, computeOrthogonalPath(0, 0, 3, 0), 'liquid_pipe', 'igneous_rock', 10, 10);
  pipeMap = disconnectConduitEdge(pipeMap, 1, 0, 2, 0);
  assert.equal(pipeMap[cellKey(1, 0)].connections & DIR_E, 0);
  assert.equal(pipeMap[cellKey(2, 0)].connections & DIR_W, 0);
  const afterRepeat = disconnectConduitEdge(pipeMap, 1, 0, 2, 0);
  assert.equal(afterRepeat, pipeMap, 'Repeat disconnect must be a no-op (must never reconnect)');
  // Neighboring segments stay intact
  assert.ok((pipeMap[cellKey(0, 0)].connections & DIR_E) !== 0);
  assert.ok((pipeMap[cellKey(2, 0)].connections & DIR_E) !== 0);

  // 2) disconnectConduitEdgesInRect cuts only internal edges inside the rectangle
  const rectRes = disconnectConduitEdgesInRect(pipeMap, 0, 0, 1, 0);
  assert.equal(rectRes.cutCount, 1);
  assert.equal(rectRes.next[cellKey(0, 0)].connections & DIR_E, 0);
  assert.equal(rectRes.next[cellKey(1, 0)].connections & DIR_W, 0);
  assert.ok((rectRes.next[cellKey(2, 0)].connections & DIR_E) !== 0, 'Edge outside rect must remain connected');

  // 3) findConnectedLayersAcrossEdge & collectConnectedEdgesInRect respect layer restriction
  const doc = createBlankBlueprintDocument('Scissor Test', 10, 10);
  doc.conduits.liquid = applyConduitPath({}, computeOrthogonalPath(2, 2, 4, 2), 'liquid_pipe', 'igneous_rock', 10, 10);
  doc.conduits.power = applyConduitPath({}, computeOrthogonalPath(2, 2, 4, 2), 'wire_2kw', 'refined_metal', 10, 10);
  assert.deepEqual(findConnectedLayersAcrossEdge(doc, 2, 2, 3, 2), ['liquid', 'power']);
  assert.deepEqual(findConnectedLayersAcrossEdge(doc, 2, 2, 3, 2, 'liquid'), ['liquid']);
  assert.equal(collectConnectedEdgesInRect(doc, 2, 2, 4, 2, 'gas').length, 0);
  assert.equal(collectConnectedEdgesInRect(doc, 2, 2, 4, 2, 'liquid').length, 2);

  // 4) nearestEdgeInCell picks the right border and respects center deadzone
  assert.deepEqual(nearestEdgeInCell(0.5, 0.1, 4, 5), { ax: 4, ay: 4, bx: 4, by: 5 });
  assert.deepEqual(nearestEdgeInCell(0.5, 0.9, 4, 5), { ax: 4, ay: 5, bx: 4, by: 6 });
  assert.deepEqual(nearestEdgeInCell(0.1, 0.5, 4, 5), { ax: 3, ay: 5, bx: 4, by: 5 });
  assert.deepEqual(nearestEdgeInCell(0.9, 0.5, 4, 5), { ax: 4, ay: 5, bx: 5, by: 5 });
  assert.equal(nearestEdgeInCell(0.5, 0.5, 4, 5), null);

  // 5) Directional-only default conduit placement (never auto-sticks sideways to parallel pipes!)
  let parallel = applyConduitPath({}, computeOrthogonalPath(0, 0, 3, 0), 'gas_pipe', 'igneous_rock', 10, 10);
  parallel = applyConduitPath(parallel, computeOrthogonalPath(0, 1, 3, 1), 'gas_pipe', 'igneous_rock', 10, 10);
  assert.equal(parallel[cellKey(0, 0)].connections & DIR_S, 0, 'Parallel pipe drag must not auto-stick south');
  assert.equal(parallel[cellKey(0, 1)].connections & DIR_N, 0, 'Parallel pipe drag must not auto-stick north');
  assert.equal(parallel[cellKey(3, 0)].connections & DIR_S, 0);
  assert.equal(parallel[cellKey(3, 1)].connections & DIR_N, 0);

  // 6) AT/ST compressed 2×5 Steam Chamber + standard ONI Aquatuner bypass + water temperature automation
  const atst = BLUEPRINT_PRESETS[0].build();
  const bridge = atst.buildings.find((b) => b.uid === 'at-bypass-bridge');
  assert.ok(bridge, 'Preset 3 must include liquid bypass bridge');
  assert.equal(bridge.defId, 'liquid_bridge');
  assert.equal(bridge.x, 7);
  assert.equal(bridge.y, 8);
  assert.equal(bridge.rotation, 0);

  const sensor = atst.buildings.find((b) => b.uid === 'pipe-ts');
  assert.ok(sensor, 'Preset 3 must include liquid pipe thermo sensor');
  assert.equal(sensor.x, 6);
  assert.equal(sensor.y, 9);
  assert.ok(/^(?:>|高于)\s*18°C/.test(sensor.note || ''), `Expected sensor note starting with > 18°C, got ${sensor.note}`);

  const atstRooms = analyzeBlueprintRooms(atst, getBlueprintDefMap(['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic']));
  const steamRoom = atstRooms.rooms.find((r) => r.tileCount === 10 && r.width === 5 && r.height === 2);
  assert.ok(steamRoom, 'Preset 3 steam chamber must be compressed to exactly 2×5 (10 tiles)');
  assert.equal(atst.critters?.length, 4, 'Preset 3 must preview 4 Pacus in the pool');

  const liq = atst.conduits.liquid;
  assert.equal(liq[cellKey(6, 9)]?.connections, DIR_S | DIR_E, 'Sensor pipe enters from floor (S) and goes E into AT input');
  assert.equal(liq[cellKey(7, 9)]?.connections, DIR_W | DIR_N, 'AT input connects W (sensor) & N (bridge input), never E');
  assert.equal(liq[cellKey(7, 8)]?.connections, DIR_S, 'Bridge input connects only S (never E to chilled output)');
  assert.equal(liq[cellKey(8, 9)]?.connections, DIR_N, 'AT output connects only N (never W to AT input)');
  assert.equal(liq[cellKey(8, 8)]?.connections, DIR_S | DIR_E, 'Under-bridge chilled pipe turns S->E into bridge output');
  assert.equal(liq[cellKey(9, 8)]?.connections, DIR_W | DIR_S, 'Bridge output merges bypass + chilled output and drops S');
  assert.equal(liq[cellKey(10, 8)]?.connections, DIR_N, 'Turbine return water ends at liquid vent (10,8)');
  assert.equal(liq[cellKey(10, 9)]?.connections, DIR_W | DIR_E, 'Cooling loop passes cleanly beneath liquid vent');

  const auto = atst.conduits.automation;
  assert.equal(auto[cellKey(6, 9)]?.connections, DIR_E);
  assert.equal(auto[cellKey(7, 9)]?.connections, DIR_W | DIR_E);
  assert.equal(auto[cellKey(8, 9)]?.connections, DIR_W | DIR_N);
  assert.equal(auto[cellKey(8, 8)]?.connections, DIR_S);

  // 7) Plug-and-play 18 curated JSON presets (3 classic + 15 Yuque exact rebuilds)
  assert.equal(BLUEPRINT_PRESETS.length, 18, 'Expected 18 plug-and-play JSON blueprint presets');
  const mechSpom = BLUEPRINT_PRESETS.find((p) => p.id === 'preset-spom-mech-filter')!.build();
  assert.ok(mechSpom.buildings.some((b) => b.defId === 'gas_valve'), 'Mechanical filter SPOM must include gas_valve');
  assert.equal(mechSpom.buildings.filter((b) => b.defId === 'gas_bridge').length, 2);
  assert.equal(mechSpom.conduits.gas[cellKey(4, 3)]?.connections, DIR_S, 'Pump #1 output connects straight DOWN to bridge #1');
  assert.equal(mechSpom.conduits.gas[cellKey(6, 3)]?.connections, DIR_S, 'Pump #2 output connects straight DOWN to bridge #2');
  assert.equal(mechSpom.conduits.gas[cellKey(6, 5)]?.connections, DIR_W | DIR_S, 'Mechanical filter loop turns DOWN from (6,5) into (6,6)');
  assert.equal(mechSpom.conduits.gas[cellKey(6, 6)]?.connections, DIR_N | DIR_W, 'Bottom-right (6,6) connects UP to (6,5) and LEFT to (5,6)');

  const hydra = BLUEPRINT_PRESETS.find((p) => p.id === 'preset-spom-hydra')!.build();
  assert.equal(hydra.buildings.filter((b) => b.defId === 'gas_pump').length, 3);
  assert.equal(hydra.buildings.find((b) => b.x === 6 && b.y === 3)?.defId, 'tile', 'Hydra center divider uses normal tile');
  assert.equal(hydra.buildings.find((b) => b.x === 6 && b.y === 4)?.defId, 'tile', 'Hydra center divider uses normal tile');
  assert.equal(Object.keys(hydra.liquids).length, 5, 'Hydra must show exact 5-cell U-shaped dual-30g liquid seal around electrolyzer emission tile (6,5)');
  assert.equal(hydra.liquids[cellKey(5, 6)]?.materialId, 'salt_water');
  assert.equal(hydra.liquids[cellKey(6, 6)]?.materialId, 'salt_water');
  assert.equal(hydra.liquids[cellKey(7, 6)]?.materialId, 'salt_water');
  assert.equal(hydra.liquids[cellKey(5, 5)]?.materialId, 'water');
  assert.equal(hydra.liquids[cellKey(7, 5)]?.materialId, 'water');
  assert.equal(hydra.liquids[cellKey(6, 5)], undefined, 'Electrolyzer emission tile (6,5) stays open between dual liquid pillars');
  assert.ok(Object.values(hydra.liquids).every((l) => l.fillLevel === 'drop' && l.massKg === 0.03));
  assert.equal(Object.keys(hydra.gases || {}).length, 12, 'Hydra must have 12 non-overlapping gas cells (6 O2 + 6 H2)');
  assert.equal(hydra.gases?.[cellKey(4, 5)]?.materialId, 'oxygen', 'Left chamber (4,5) holds oxygen');
  assert.equal(hydra.gases?.[cellKey(6, 5)], undefined, 'Electrolyzer emission tile (6,5) stays clear');
  for (const lk of Object.keys(hydra.liquids)) {
    assert.equal(hydra.gases?.[lk], undefined, `Liquid and gas must never coexist at cell ${lk}`);
  }

  const hydraCode = await encodeSingleBlueprintShareCodeAsync(hydra);
  const hydraDecoded = await decodeSingleBlueprintShareCodeAsync(hydraCode);
  assert.equal(hydraDecoded.ok, true);
  if (hydraDecoded.ok) {
    assert.equal(Object.keys(hydraDecoded.blueprint.gases || {}).length, Object.keys(hydra.gases || {}).length);
  }

  // Yuque Scheme 1 exact Lura + Mimika farm (10 hanging Lura + 4 floor Mimika, 0 Gnit, full notes)
  const farm = BLUEPRINT_PRESETS.find((p) => p.id === 'preset-lura-mimika-farm')!.build();
  assert.equal(farm.plants?.filter((p) => p.plantId === 'plant_lura' && p.hanging).length, 10);
  assert.equal(farm.plants?.filter((p) => p.plantId === 'plant_mimika_bud' && !p.hanging).length, 4);
  assert.equal(farm.critters?.length ?? 0, 0, 'Scheme 1 uses Mimika pollination without Gnit');
  assert.equal(farm.buildings.filter((b) => b.defId === 'farm_tile').length, 14, 'Lura & Mimika must use normal farm_tile (10 hanging + 4 floor)');
  assert.equal(farm.buildings.filter((b) => b.defId === 'hydroponic_tile').length, 0, 'Lura farm must not use hydroponic_tile');
  assert.equal(Object.keys(farm.conduits.liquid).length, 0, 'Lura farm needs no irrigation liquid pipe');
  assert.ok((farm.notes?.length ?? 0) >= 4, 'Scheme 1 Lura farm must include on-canvas notice labels');

  // 8) Plants & notes survive ONIBP share code round-trip
  const farmCode = await encodeSingleBlueprintShareCodeAsync(farm);
  const farmDecoded = await decodeSingleBlueprintShareCodeAsync(farmCode);
  assert.equal(farmDecoded.ok, true);
  if (farmDecoded.ok) {
    assert.equal(farmDecoded.blueprint.plants?.length, 14);
    assert.equal(farmDecoded.blueprint.notes?.length, farm.notes?.length);
  }
});

test('40. Blueprint canvas resize/shift, boundary conduit clipping, expanded share-code dimensions, and visual-order target resolution', async () => {
  const officialDlcs: DlcId[] = ['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic'];
  const defMap = getBlueprintDefMap(officialDlcs);

  // 1) Expand top (+4) & left (+6) shifts every entity layer consistently without clipping
  const baseDoc = createBlankBlueprintDocument('Resize Shift Test', 20, 14);
  baseDoc.buildings.push(
    { uid: 'b-tile', defId: 'insulated_tile', x: 2, y: 3, rotation: 0 },
    { uid: 'b-at', defId: 'thermo_aquatuner', x: 4, y: 4, rotation: 0 },
  );
  baseDoc.backwalls[cellKey(2, 2)] = { defId: 'drywall', materialId: 'granite' };
  baseDoc.liquids[cellKey(5, 5)] = { materialId: 'water', massKg: 1000, fillLevel: 'full' };
  baseDoc.gases = { [cellKey(6, 5)]: { materialId: 'steam', massKg: 5 } };
  baseDoc.conduits.liquid = applyConduitPath(
    {},
    computeOrthogonalPath(2, 6, 8, 6),
    'liquid_pipe',
    'igneous_rock',
    baseDoc.width,
    baseDoc.height,
  );
  baseDoc.plants = [{ uid: 'p-1', plantId: 'plant_mealwood', x: 3, y: 2 }];
  baseDoc.critters = [{ uid: 'c-1', critterId: 'pacu', x: 5, y: 5 }];
  baseDoc.roomCritterPrefs = { [cellKey(4, 3)]: 'pacu' };

  const expanded = resizeBlueprintByMargins(
    baseDoc,
    { addTop: 4, addLeft: 6, addBottom: 2, addRight: 4 },
    defMap,
  );
  assert.equal(expanded.changed, true);
  assert.equal(expanded.clippedCount, 0);
  assert.equal(expanded.offsetX, 6);
  assert.equal(expanded.offsetY, 4);
  assert.equal(expanded.next.width, 30);
  assert.equal(expanded.next.height, 20);
  assert.equal(expanded.next.buildings.find((b) => b.uid === 'b-tile')?.x, 8);
  assert.equal(expanded.next.buildings.find((b) => b.uid === 'b-tile')?.y, 7);
  assert.equal(expanded.next.buildings.find((b) => b.uid === 'b-at')?.x, 10);
  assert.equal(expanded.next.buildings.find((b) => b.uid === 'b-at')?.y, 8);
  assert.ok(expanded.next.backwalls[cellKey(8, 6)]);
  assert.ok(expanded.next.liquids[cellKey(11, 9)]);
  assert.ok(expanded.next.gases?.[cellKey(12, 9)]);
  assert.ok(expanded.next.conduits.liquid[cellKey(8, 10)]);
  assert.ok(expanded.next.conduits.liquid[cellKey(14, 10)]);
  assert.equal(expanded.next.plants?.[0].x, 9);
  assert.equal(expanded.next.plants?.[0].y, 6);
  assert.equal(expanded.next.critters?.[0].x, 11);
  assert.equal(expanded.next.critters?.[0].y, 9);
  assert.equal(expanded.next.roomCritterPrefs?.[cellKey(10, 7)], 'pacu');

  // 2) Shrinking clips out-of-bounds entities and severs dangling conduit NESW masks at new boundary
  const shrinkDoc = createBlankBlueprintDocument('Shrink Clip Test', 20, 14);
  shrinkDoc.buildings.push(
    { uid: 'keep-tile', defId: 'tile', x: 2, y: 2, rotation: 0 },
    { uid: 'clip-tile', defId: 'tile', x: 18, y: 2, rotation: 0 },
  );
  shrinkDoc.conduits.liquid = applyConduitPath(
    {},
    computeOrthogonalPath(10, 5, 16, 5),
    'liquid_pipe',
    'igneous_rock',
    shrinkDoc.width,
    shrinkDoc.height,
  );
  const shrunk = resizeBlueprintToSize(shrinkDoc, 14, 12, defMap);
  assert.equal(shrunk.changed, true);
  assert.equal(shrunk.next.width, 14);
  assert.equal(shrunk.next.height, 12);
  // 1 clipped building + 3 clipped conduit cells (x=14,15,16)
  assert.equal(shrunk.clippedCount, 4);
  assert.equal(shrunk.next.buildings.length, 1);
  assert.equal(shrunk.next.buildings[0].uid, 'keep-tile');
  // Boundary cell (13,5) must have its East connection bit cleanly cleared
  const boundaryPipe = shrunk.next.conduits.liquid[cellKey(13, 5)];
  assert.ok(boundaryPipe);
  assert.equal(boundaryPipe.connections & DIR_E, 0, 'Clipped East conduit bit must be cleared');
  assert.ok((boundaryPipe.connections & DIR_W) !== 0, 'Interior West conduit bit must remain intact');

  // 3) Share code round-trip supports expanded canvas sizes beyond legacy 120×80 (up to 240×180)
  const hugeDoc = resizeBlueprintToSize(baseDoc, 160, 100, defMap).next;
  assert.equal(hugeDoc.width, 160);
  assert.equal(hugeDoc.height, 100);
  const hugeCode = await encodeSingleBlueprintShareCodeAsync(hugeDoc);
  const hugeDecoded = await decodeSingleBlueprintShareCodeAsync(hugeCode);
  assert.equal(hugeDecoded.ok, true);
  if (hugeDecoded.ok) {
    assert.equal(hugeDecoded.blueprint.width, 160);
    assert.equal(hugeDecoded.blueprint.height, 100);
  }

  // 4) Visual-order hit-testing & delete target resolution
  const layerDoc = createBlankBlueprintDocument('Layer Priority Test', 20, 14);
  layerDoc.buildings.push(
    { uid: 'u-bridge', defId: 'liquid_bridge', x: 5, y: 5, rotation: 0 }, // cells (5,5),(6,5),(7,5)
    { uid: 'u-tile', defId: 'insulated_tile', x: 6, y: 5, rotation: 0 }, // foreground tile on (6,5)
    { uid: 'u-sensor', defId: 'liquid_pipe_temp_sensor', x: 6, y: 5, rotation: 0 }, // surface sensor on (6,5)
  );
  layerDoc.conduits.liquid = applyConduitPath(
    {},
    computeOrthogonalPath(5, 5, 7, 5),
    'liquid_pipe',
    'igneous_rock',
    layerDoc.width,
    layerDoc.height,
  );

  // Overview ('all'): hitTestBuildingAt ranks sensor -> tile -> bridge
  const hitSensor = hitTestBuildingAt(layerDoc, 6, 5, defMap, OVERVIEW_HIT_LAYER_ORDER);
  assert.equal(hitSensor?.uid, 'u-sensor');

  // Overview delete target sequence at (6,5): sensor -> foreground tile -> underlying bridge -> underlying liquid pipe
  const t1 = resolveDeleteTargetAtCell(layerDoc, 6, 5, 'all', defMap);
  assert.equal(t1?.kind, 'building');
  assert.equal(t1?.uid, 'u-sensor');
  const afterT1 = applyDeleteTarget(layerDoc, t1!).next;

  const hitTile = hitTestBuildingAt(afterT1, 6, 5, defMap, OVERVIEW_HIT_LAYER_ORDER);
  assert.equal(hitTile?.uid, 'u-tile');
  const t2 = resolveDeleteTargetAtCell(afterT1, 6, 5, 'all', defMap);
  assert.equal(t2?.kind, 'building');
  assert.equal(t2?.uid, 'u-tile');
  const afterT2 = applyDeleteTarget(afterT1, t2!).next;

  const t3 = resolveDeleteTargetAtCell(afterT2, 6, 5, 'all', defMap);
  assert.equal(t3?.kind, 'building');
  assert.equal(t3?.uid, 'u-bridge');
  const afterT3 = applyDeleteTarget(afterT2, t3!).next;

  const t4 = resolveDeleteTargetAtCell(afterT3, 6, 5, 'all', defMap);
  assert.equal(t4?.kind, 'conduit');
  assert.equal(t4?.layer, 'liquid');

  // Dedicated 'liquid' overlay strictly targets liquid pipe/bridge/sensor and never touches foreground insulated_tile
  const liqHit = hitTestBuildingAt(afterT1, 6, 5, defMap, CONDUIT_OVERLAY_BUILDING_LAYERS.liquid);
  assert.equal(liqHit?.uid, 'u-bridge');
  const liqTarget1 = resolveDeleteTargetAtCell(afterT1, 6, 5, 'liquid', defMap);
  assert.equal(liqTarget1?.kind, 'conduit');
  assert.equal(liqTarget1?.layer, 'liquid');
  const afterLiq1 = applyDeleteTarget(afterT1, liqTarget1!).next;
  const liqTarget2 = resolveDeleteTargetAtCell(afterLiq1, 6, 5, 'liquid', defMap);
  assert.equal(liqTarget2?.kind, 'building');
  assert.equal(liqTarget2?.uid, 'u-bridge');
  const afterLiq2 = applyDeleteTarget(afterLiq1, liqTarget2!).next;
  // Once liquid conduit & bridge are gone, liquid overlay returns null instead of deleting the foreground tile
  assert.equal(resolveDeleteTargetAtCell(afterLiq2, 6, 5, 'liquid', defMap), null);
  assert.ok(afterLiq2.buildings.some((b) => b.uid === 'u-tile'), 'Insulated tile must remain untouched in liquid overlay');
});

test('41. Blueprint CAD geometry: Bresenham raster, rect/hollow fill, region copy/mirror/paste, water-lock stamps, nudge, in-place mirror & overlay-isolated box erase', () => {
  const officialDlcs: DlcId[] = ['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic'];
  const defMap = getBlueprintDefMap(officialDlcs);

  // 1) Bresenham line rasterization is gap-free and 8-connected
  const line = rasterizeGridLine(0, 0, 4, 2);
  assert.deepEqual(line[0], { x: 0, y: 0 });
  assert.deepEqual(line[line.length - 1], { x: 4, y: 2 });
  assert.equal(line.length, 5);
  for (let i = 1; i < line.length; i++) {
    assert.ok(Math.abs(line[i].x - line[i - 1].x) <= 1);
    assert.ok(Math.abs(line[i].y - line[i - 1].y) <= 1);
  }

  // 2) Filled vs hollow rectangle cell generation
  const filledRect = computeRectCells(1, 1, 4, 4, false);
  const hollowRect = computeRectCells(1, 1, 4, 4, true);
  assert.equal(filledRect.length, 16);
  assert.equal(hollowRect.length, 12);
  assert.ok(!hollowRect.some((c) => c.x === 2 && c.y === 2), 'Hollow rect must exclude interior cells');

  // 3) Region extraction (buildings + conduits + liquid), horizontal mirror (with E<->W conduit swap), conflict preview & paste
  const doc = createBlankBlueprintDocument('CAD Region Test', 28, 16);
  doc.buildings.push(
    { uid: 'b-at', defId: 'thermo_aquatuner', x: 2, y: 4, rotation: 0 }, // 2x2: x=[2..3], y=[4..5]
    { uid: 'b-vent', defId: 'liquid_vent', x: 5, y: 4, rotation: 0 }, // 1x1: x=5, y=4
  );
  doc.conduits.liquid = applyConduitPath(
    {},
    computeOrthogonalPath(2, 5, 5, 5),
    'liquid_pipe',
    'igneous_rock',
    doc.width,
    doc.height,
  );
  doc.liquids[cellKey(4, 4)] = { materialId: 'water', massKg: 1000, fillLevel: 'full' };

  const region = extractBlueprintRegion(doc, defMap, {
    selectedUids: new Set(['b-at', 'b-vent']),
    includeMediaAndConduits: true,
    label: 'AT Unit',
  });
  assert.ok(region, 'Expected non-null region payload');
  assert.equal(region.width, 4); // x: 2..5
  assert.equal(region.height, 2); // y: 4..5
  assert.equal(region.buildings.length, 2);
  assert.equal(Object.keys(region.conduits.liquid).length, 4);
  assert.ok(region.liquids[cellKey(2, 0)], 'Water at world (4,4) must map to local (2,0)');
  assert.equal(region.conduits.liquid[cellKey(0, 1)]?.connections, DIR_E);
  assert.equal(region.conduits.liquid[cellKey(3, 1)]?.connections, DIR_W);

  const mirrored = mirrorBlueprintRegionHorizontal(region, defMap);
  const mirroredAt = mirrored.buildings.find((b) => b.defId === 'thermo_aquatuner');
  const mirroredVent = mirrored.buildings.find((b) => b.defId === 'liquid_vent');
  assert.equal(mirroredAt?.x, 2, '2-wide AT at local x=0 mirrors to local x=2 inside width=4');
  assert.equal(mirroredVent?.x, 0, '1-wide vent at local x=3 mirrors to local x=0 inside width=4');
  assert.equal(mirrored.conduits.liquid[cellKey(3, 1)]?.connections, DIR_W, 'Original left-end DIR_E swaps to right-end DIR_W');
  assert.equal(mirrored.conduits.liquid[cellKey(0, 1)]?.connections, DIR_E, 'Original right-end DIR_W swaps to left-end DIR_E');
  assert.ok(mirrored.liquids[cellKey(1, 0)], 'Water at local (2,0) mirrors to local (1,0)');

  // Validate collision detection when pasting on top of original vs clean open space
  const conflictPreview = validateRegionPaste(doc, mirrored, 2, 4, defMap);
  assert.equal(conflictPreview.allBuildingsOk, false);
  assert.ok(conflictPreview.conflictCount >= 1);

  const cleanPreview = validateRegionPaste(doc, mirrored, 12, 4, defMap);
  assert.equal(cleanPreview.allBuildingsOk, true);
  assert.equal(cleanPreview.conflictCount, 0);

  let uidSeq = 0;
  const pasted = applyRegionPaste(doc, mirrored, 12, 4, defMap, (prefix) => `${prefix}-${++uidSeq}`);
  assert.equal(pasted.changed, true);
  assert.equal(pasted.skippedBuildings, 0);
  assert.equal(pasted.pastedBuildingUids.size, 2);
  assert.equal(pasted.next.buildings.length, 4);
  assert.ok(pasted.next.conduits.liquid[cellKey(12, 5)]);
  assert.ok(pasted.next.conduits.liquid[cellKey(15, 5)]);
  assert.ok(pasted.next.liquids[cellKey(13, 4)]);

  // 4) Water-lock stamp builders produce valid pasteable regions
  const tLock = buildLiquidLockRegion('t_lock', 'crude_oil');
  const stepLock = buildLiquidLockRegion('step_lock', 'water');
  assert.equal(tLock.width, 5);
  assert.equal(tLock.height, 4);
  assert.equal(Object.keys(tLock.liquids).length, 4);
  assert.equal(stepLock.width, 6);
  assert.equal(stepLock.height, 4);
  assert.equal(Object.keys(stepLock.liquids).length, 6);

  // 5) Arrow-key nudge & atomic rejection on boundary/collision
  const nudgedOk = nudgeSelectedBuildings(doc, new Set(['b-at', 'b-vent']), 1, 2, defMap);
  assert.equal(nudgedOk.ok, true);
  assert.equal(nudgedOk.next.buildings.find((b) => b.uid === 'b-at')?.x, 3);
  assert.equal(nudgedOk.next.buildings.find((b) => b.uid === 'b-at')?.y, 6);
  const nudgedOob = nudgeSelectedBuildings(doc, new Set(['b-at', 'b-vent']), -5, 0, defMap);
  assert.equal(nudgedOob.ok, false, 'Out-of-bounds nudge must be rejected atomically');
  assert.equal(nudgedOob.next, doc);

  // 6) In-place horizontal mirror around shared bounding box
  const inPlace = mirrorSelectedBuildingsInPlace(doc, new Set(['b-at', 'b-vent']), defMap);
  assert.equal(inPlace.ok, true);
  assert.equal(inPlace.next.buildings.find((b) => b.uid === 'b-at')?.x, 4);
  assert.equal(inPlace.next.buildings.find((b) => b.uid === 'b-vent')?.x, 2);

  // 7) Overlay-isolated box erase: liquid overlay clears liquid pipes & liquid cells while leaving foreground tile untouched
  const eraseDoc = createBlankBlueprintDocument('Box Erase Test', 16, 12);
  eraseDoc.buildings.push(
    { uid: 'keep-insulated', defId: 'insulated_tile', x: 5, y: 5, rotation: 0 },
    { uid: 'del-bridge', defId: 'liquid_bridge', x: 4, y: 5, rotation: 0 },
  );
  eraseDoc.conduits.liquid = applyConduitPath(
    {},
    computeOrthogonalPath(4, 5, 7, 5),
    'liquid_pipe',
    'igneous_rock',
    eraseDoc.width,
    eraseDoc.height,
  );
  eraseDoc.liquids[cellKey(6, 6)] = { materialId: 'water', massKg: 500, fillLevel: 'half' };

  const erasedLiq = batchEraseInRect(eraseDoc, 4, 4, 7, 6, 'liquid', defMap);
  assert.ok(erasedLiq.erasedCount >= 5);
  assert.equal(Object.keys(erasedLiq.next.conduits.liquid).length, 0);
  assert.equal(Object.keys(erasedLiq.next.liquids).length, 0);
  assert.ok(
    erasedLiq.next.buildings.some((b) => b.uid === 'keep-insulated'),
    'Foreground insulated_tile must remain intact when box-erasing in liquid overlay',
  );
});

test('42. Blueprint 5-layer connectivity auditor detects unconnected ports, same-cell port overlaps, and bridge-spanning missing producer/consumer networks', () => {
  const officialDlcs: DlcId[] = ['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic'];
  const defMap = getBlueprintDefMap(officialDlcs);

  // 1) Unconnected liquid_vent flags liquid_in but skips optional logic_in (non-automation building)
  const doc1 = createBlankBlueprintDocument('Conn Audit 1', 20, 14);
  doc1.buildings.push({ uid: 'v1', defId: 'liquid_vent', x: 4, y: 5, rotation: 0 });
  const audit1 = analyzeBlueprintConnectivity(doc1, defMap);
  assert.equal(audit1.countsByLayer.liquid, 1);
  assert.equal(audit1.countsByLayer.automation, 0, 'Optional logic_in on liquid_vent must not produce false-positive warning');
  assert.equal(audit1.issues[0].kind, 'unconnected_port');
  assert.ok(audit1.unconnectedPortKeysByLayer.liquid.includes(cellKey(4, 5)));

  // 2) Same-cell port overlap between two distinct buildings on liquid layer flags port_overlap error
  const doc2 = createBlankBlueprintDocument('Conn Audit 2', 20, 14);
  const atDef = defMap['thermo_aquatuner'];
  assert.ok(atDef, 'thermo_aquatuner def must exist');
  const atPorts = getTransformedPorts(atDef, 4, 5, 0);
  const atIn = atPorts.find((p) => p.kind === 'liquid_in')!;
  doc2.buildings.push(
    { uid: 'at-1', defId: 'thermo_aquatuner', x: 4, y: 5, rotation: 0 },
    // Place a liquid pipe temp sensor or another building overlapping the liquid port cell?
    // Use liquid_pipe_temp_sensor? No, sensors only have logic_out. Place a second liquid_vent directly on atIn (simulating overlapping blueprint port)
    { uid: 'v-overlap', defId: 'liquid_vent', x: atIn.wx, y: atIn.wy, rotation: 0 },
  );
  const audit2 = analyzeBlueprintConnectivity(doc2, defMap);
  assert.ok(
    audit2.issues.some((iss) => iss.kind === 'port_overlap' && iss.layer === 'liquid' && iss.severity === 'error'),
    'Expected error-level port_overlap when two distinct buildings share a liquid port cell',
  );

  // 3) Bridge-spanning liquid network with only liquid_in (no producer) flags no_producer_network; adding a producer clears it
  const doc3 = createBlankBlueprintDocument('Conn Audit 3', 24, 14);
  const pumpDef = defMap['liquid_pump'];
  assert.ok(pumpDef, 'liquid_pump def must exist');
  doc3.buildings.push(
    { uid: 'v-sink', defId: 'liquid_vent', x: 10, y: 6, rotation: 0 },
    { uid: 'br-1', defId: 'liquid_bridge', x: 6, y: 6, rotation: 0 }, // ports at (6,6) and (8,6)
  );
  // Pipe segment 1: (4,6) -> (6,6); Pipe segment 2: (8,6) -> (10,6) connected via bridge
  let liqNet = applyConduitPath({}, computeOrthogonalPath(4, 6, 6, 6), 'liquid_pipe', 'igneous_rock', doc3.width, doc3.height);
  liqNet = applyConduitPath(liqNet, computeOrthogonalPath(8, 6, 10, 6), 'liquid_pipe', 'igneous_rock', doc3.width, doc3.height);
  doc3.conduits.liquid = liqNet;

  const auditNoProducer = analyzeBlueprintConnectivity(doc3, defMap);
  assert.ok(
    auditNoProducer.issues.some((iss) => iss.kind === 'no_producer_network' && iss.layer === 'liquid'),
    'Liquid network with only a liquid_vent sink must flag no_producer_network',
  );

  // Now attach a liquid_pump whose liquid_out lands on (4,6)
  const pumpOutOffset = pumpDef.ports.find((p) => p.kind === 'liquid_out')!;
  doc3.buildings.push({
    uid: 'p-src',
    defId: 'liquid_pump',
    x: 4 - pumpOutOffset.dx,
    y: 6 - pumpOutOffset.dy,
    rotation: 0,
  });
  const auditWithProducer = analyzeBlueprintConnectivity(doc3, defMap);
  assert.equal(
    auditWithProducer.issues.some((iss) => iss.layer === 'liquid' && (iss.kind === 'no_producer_network' || iss.kind === 'no_consumer_network')),
    false,
    'Once liquid_pump output connects across the bridge to liquid_vent input, liquid flow warnings must clear',
  );
});

test('43. Single-element liquid/gas exclusion and canvas text notes lifecycle (sanitize, share-code, resize, delete, region mirror/paste)', async () => {
  const officialDlcs: DlcId[] = ['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic'];
  const defMap = getBlueprintDefMap(officialDlcs);

  // 1) sanitizeBlueprintDocument enforces single-element-per-cell (liquid strips overlapping gas) and sanitizes notes
  const dirtyDoc = createBlankBlueprintDocument('Notes & Fluid Rule', 16, 12);
  dirtyDoc.liquids[cellKey(4, 5)] = { materialId: 'water', massKg: 0.03, fillLevel: 'drop' };
  dirtyDoc.gases = {
    [cellKey(4, 5)]: { materialId: 'oxygen', massKg: 1.9 },
    [cellKey(5, 5)]: { materialId: 'hydrogen', massKg: 1.9 },
  };
  dirtyDoc.notes = [
    { uid: 'nt-1', x: 4, y: 4, text: '  双液各 30g\n防淹没电解器  ', color: 'cyan' },
    { uid: 'nt-empty', x: 5, y: 4, text: '   ', color: 'amber' },
  ];
  const clean = sanitizeBlueprintDocument(dirtyDoc);
  assert.ok(clean, 'Sanitized blueprint must not be null');
  if (!clean) return;
  assert.ok(clean.liquids[cellKey(4, 5)]);
  assert.equal(clean.gases?.[cellKey(4, 5)], undefined, 'Gas overlapping liquid cell must be stripped on sanitize');
  assert.equal(clean.gases?.[cellKey(5, 5)]?.materialId, 'hydrogen');
  assert.equal(clean.notes?.length, 1);
  assert.equal(clean.notes?.[0].text, '双液各 30g\n防淹没电解器');
  assert.equal(clean.notes?.[0].color, 'cyan');

  // 2) Share-code ONIBP2 round-trip preserves notes and fluid exclusion
  const code = await encodeSingleBlueprintShareCodeAsync(clean);
  const decoded = await decodeSingleBlueprintShareCodeAsync(code);
  assert.equal(decoded.ok, true);
  if (decoded.ok) {
    assert.equal(decoded.blueprint.notes?.length, 1);
    assert.equal(decoded.blueprint.notes?.[0].text, '双液各 30g\n防淹没电解器');
    assert.equal(decoded.blueprint.notes?.[0].color, 'cyan');
    assert.equal(decoded.blueprint.gases?.[cellKey(4, 5)], undefined);
  }

  // 3) Canvas resize shifts notes consistently
  const expanded = resizeBlueprintByMargins(clean, { addTop: 2, addLeft: 3 }, defMap);
  assert.equal(expanded.next.notes?.length, 1);
  assert.equal(expanded.next.notes?.[0].x, 7);
  assert.equal(expanded.next.notes?.[0].y, 6);

  // 4) Delete target resolution prioritizes notes in overview and deletes cleanly
  const delTarget = resolveDeleteTargetAtCell(expanded.next, 7, 6, 'all', defMap);
  assert.equal(delTarget?.kind, 'note');
  assert.equal(delTarget?.uid, 'nt-1');
  const afterDel = applyDeleteTarget(expanded.next, delTarget!);
  assert.equal(afterDel.changed, true);
  assert.equal(afterDel.next.notes?.length ?? 0, 0);

  // 5) Region copy + horizontal mirror + paste preserves notes and enforces liquid/gas displacement on paste
  const regDoc = createBlankBlueprintDocument('Region Notes & Fluids', 20, 14);
  regDoc.buildings.push({ uid: 'b-1', defId: 'tile', x: 2, y: 6, rotation: 0 });
  regDoc.buildings.push({ uid: 'b-2', defId: 'tile', x: 4, y: 6, rotation: 0 });
  regDoc.liquids[cellKey(3, 6)] = { materialId: 'water', massKg: 0.03, fillLevel: 'drop' };
  regDoc.gases = { [cellKey(3, 5)]: { materialId: 'hydrogen', massKg: 1.9 } };
  regDoc.notes = [{ uid: 'nt-src', x: 2, y: 5, text: '左侧注水', color: 'amber' }];

  const region = extractBlueprintRegion(regDoc, defMap, {
    selectedUids: new Set(['b-1', 'b-2']),
    explicitRect: { x0: 2, y0: 5, x1: 4, y1: 6 },
    includeMediaAndConduits: true,
  });
  assert.ok(region);
  assert.equal(region!.notes?.length, 1);
  assert.equal(region!.notes?.[0].x, 0);
  const mirrored = mirrorBlueprintRegionHorizontal(region!, defMap);
  assert.equal(mirrored.notes?.[0].x, 2, 'Mirrored note x flips from 0 to width-1 (2)');

  const targetDoc = createBlankBlueprintDocument('Paste Target', 20, 14);
  targetDoc.gases = { [cellKey(11, 6)]: { materialId: 'oxygen', massKg: 1.9 } };
  targetDoc.liquids[cellKey(11, 5)] = { materialId: 'salt_water', massKg: 100, fillLevel: 'half' };

  let seq = 0;
  const pasted = applyRegionPaste(targetDoc, mirrored, 10, 5, defMap, (p = 'u') => `${p}-${++seq}`);
  assert.equal(pasted.changed, true);
  assert.equal(pasted.next.notes?.length, 1);
  assert.equal(pasted.next.notes?.[0].x, 12);
  assert.equal(pasted.next.notes?.[0].y, 5);
  assert.equal(pasted.next.notes?.[0].text, '左侧注水');
  assert.equal(pasted.next.liquids[cellKey(11, 6)]?.materialId, 'water');
  assert.equal(pasted.next.gases?.[cellKey(11, 6)], undefined, 'Pasting liquid must clear pre-existing gas');
  assert.equal(pasted.next.gases?.[cellKey(11, 5)]?.materialId, 'hydrogen');
  assert.equal(pasted.next.liquids[cellKey(11, 5)], undefined, 'Pasting gas must clear pre-existing liquid');
});

test('44. Strict ONI placement rules (buildings, plants, critters, fluids) and zero-defect validation across all 18 JSON presets', () => {
  const officialDlcs: DlcId[] = ['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic'];
  const defMap = getBlueprintDefMap(officialDlcs);

  // 1) All 18 plug-and-play JSON presets must pass strict ONI validation with 0 errors and 0 warnings
  assert.equal(BLUEPRINT_PRESETS.length, 18);
  const yuquePresets = BLUEPRINT_PRESETS.filter((p) => p.source?.startsWith('yuque:'));
  assert.equal(yuquePresets.length, 15, 'Expected 15 Yuque-sourced presets (Scheme 1 Lura + 14 new modules)');

  for (const preset of BLUEPRINT_PRESETS) {
    const doc = preset.build();
    for (const inst of doc.buildings) {
      const def = defMap[inst.defId];
      assert.ok(def, `${preset.id}: unknown building defId ${inst.defId}`);
      const res = validateBuildingPlacement(
        doc,
        def,
        inst.x,
        inst.y,
        inst.rotation,
        inst.flippedX,
        defMap,
        inst.uid,
      );
      assert.equal(res.errors.length, 0, `${preset.id} ${inst.defId}@(${inst.x},${inst.y}) errors: ${res.errors.join('; ')}`);
      assert.equal(res.warnings.length, 0, `${preset.id} ${inst.defId}@(${inst.x},${inst.y}) warnings: ${res.warnings.join('; ')}`);
    }
    for (const lk of Object.keys(doc.liquids || {})) {
      const [lx, ly] = lk.split(',').map(Number);
      assert.equal(canPlaceLiquidAt(doc, lx, ly, defMap), true, `${preset.id}: liquid@(${lk}) inside solid/blocking tile`);
      assert.equal(doc.gases?.[lk], undefined, `${preset.id}: liquid and gas overlap at (${lk})`);
    }
    for (const gk of Object.keys(doc.gases || {})) {
      const [gx, gy] = gk.split(',').map(Number);
      assert.equal(canPlaceGasAt(doc, gx, gy, defMap), true, `${preset.id}: gas@(${gk}) inside solid tile`);
    }
    for (const pl of doc.plants || []) {
      const docWithoutSelf = { ...doc, plants: (doc.plants || []).filter((p) => p.uid !== pl.uid) };
      const pRes = validatePlantPlacement(docWithoutSelf, pl.plantId, pl.x, pl.y, !!pl.hanging, !!pl.wild, defMap);
      assert.equal(pRes.errors.length, 0, `${preset.id} plant ${pl.plantId}@(${pl.x},${pl.y}) errors: ${pRes.errors.join('; ')}`);
      assert.equal(pRes.warnings.length, 0, `${preset.id} plant ${pl.plantId}@(${pl.x},${pl.y}) warnings: ${pRes.warnings.join('; ')}`);
    }
    for (const cr of doc.critters || []) {
      const isAquatic = !!CRITTER_MAP[cr.critterId]?.isAquatic;
      const cRes = validateCritterPlacement(doc, cr.critterId, cr.x, cr.y, defMap, isAquatic);
      assert.equal(cRes.errors.length, 0, `${preset.id} critter ${cr.critterId}@(${cr.x},${cr.y}) errors: ${cRes.errors.join('; ')}`);
      assert.equal(cRes.warnings.length, 0, `${preset.id} critter ${cr.critterId}@(${cr.x},${cr.y}) warnings: ${cRes.warnings.join('; ')}`);
    }
    if (preset.source?.startsWith('yuque:')) {
      assert.ok((doc.notes?.length ?? 0) >= 4, `${preset.id} must include >=4 Yuque notice notes`);
    }
    const validVariants: Record<string, Set<string>> = {
      liquid: new Set(['liquid_pipe', 'insulated_liquid_pipe', 'radiant_liquid_pipe']),
      gas: new Set(['gas_pipe', 'insulated_gas_pipe', 'radiant_gas_pipe']),
      power: new Set(['wire_1kw', 'wire_2kw', 'wire_4kw_insulated', 'heavi_20kw', 'heavi_50kw']),
      automation: new Set(['logic_wire', 'logic_ribbon']),
      conveyor: new Set(['conveyor_rail']),
    };
    for (const [layer, map] of Object.entries(doc.conduits || {})) {
      const allowed = validVariants[layer];
      for (const [k, seg] of Object.entries(map || {})) {
        assert.ok(
          allowed?.has(seg.variant),
          `${preset.id} conduit ${layer}@(${k}) has non-canonical variant "${seg.variant}"`,
        );
      }
    }
  }

  // 2) OnFoundationRotatable (logic_duplicant_sensor) allows floor, ceiling, or wall attachment and rejects mid-air
  const ruleDoc = createBlankBlueprintDocument('Strict Rule Test', 12, 10);
  ruleDoc.buildings.push(
    { uid: 'w-1', defId: 'tile', x: 5, y: 4, rotation: 0 },
    { uid: 'af-1', defId: 'airflow_tile', x: 8, y: 5, rotation: 0 },
    { uid: 'hep-1', defId: 'hep_bridge_tile', x: 9, y: 5, rotation: 0 },
  );
  const dupSensor = defMap.logic_duplicant_sensor;
  assert.equal(validateBuildingPlacement(ruleDoc, dupSensor, 4, 4, 0, false, defMap).warnings.length, 0, 'Left of wall is valid');
  assert.equal(validateBuildingPlacement(ruleDoc, dupSensor, 5, 5, 180, false, defMap).warnings.length, 0, 'Under ceiling is valid');
  assert.ok(validateBuildingPlacement(ruleDoc, dupSensor, 2, 2, 0, false, defMap).warnings.length > 0, 'Floating sensor must warn');

  // 3) Airflow tile blocks liquid but permits gas; HEPBridgeTile solid at (0,0) and liquid-open at emitter (1,0)
  assert.equal(canPlaceLiquidAt(ruleDoc, 8, 5, defMap), false, 'airflow_tile must block liquid');
  assert.equal(canPlaceGasAt(ruleDoc, 8, 5, defMap), true, 'airflow_tile must allow gas');
  assert.equal(canPlaceLiquidAt(ruleDoc, 9, 5, defMap), false, 'hep_bridge_tile solid wall cell blocks liquid');
  assert.equal(canPlaceLiquidAt(ruleDoc, 10, 5, defMap), true, 'hep_bridge_tile protruding emitter cell allows liquid');

  // 4) Plant placement rules: upright farm_tile, 180° hanging farm_tile, large_backwall_farm, wild natural_tile, and mid-air rejection
  const plantDoc = createBlankBlueprintDocument('Plant Rules', 12, 10);
  plantDoc.buildings.push(
    { uid: 'ft-up', defId: 'farm_tile', x: 2, y: 6, rotation: 0 },
    { uid: 'ft-down', defId: 'farm_tile', x: 4, y: 2, rotation: 180 },
    { uid: 'nat-1', defId: 'natural_tile', x: 6, y: 6, rotation: 0 },
    { uid: 'lbf-1', defId: 'large_backwall_farm', x: 8, y: 4, rotation: 0 },
  );
  const mealOk = validatePlantPlacement(plantDoc, 'plant_mealwood', 2, 5, false, false, defMap);
  assert.equal(mealOk.errors.length + mealOk.warnings.length, 0);
  const mealMidAir = validatePlantPlacement(plantDoc, 'plant_mealwood', 2, 3, false, false, defMap);
  assert.ok(mealMidAir.warnings.length > 0, 'Mid-air plant triggers strict rule warning');
  const luraOk = validatePlantPlacement(plantDoc, 'plant_lura', 4, 3, true, false, defMap);
  assert.equal(luraOk.errors.length + luraOk.warnings.length, 0, 'Hanging Lura under 180° farm_tile valid');
  const luraUpright = validatePlantPlacement(plantDoc, 'plant_lura', 4, 3, false, false, defMap);
  assert.ok(luraUpright.warnings.length > 0, 'Non-hanging Lura triggers strict rule warning');
  const wildArborOk = validatePlantPlacement(plantDoc, 'plant_arbor_tree', 6, 5, false, true, defMap);
  assert.equal(wildArborOk.errors.length + wildArborOk.warnings.length, 0, 'Wild plant on natural_tile valid');
  const starnacleOk = validatePlantPlacement(plantDoc, 'plant_starnacle', 8, 4, false, false, defMap);
  assert.equal(starnacleOk.errors.length + starnacleOk.warnings.length, 0, 'Starnacle on large_backwall_farm valid');

  // 5) Critter placement rules: solid tile blocked, aquatic requires liquid
  const critDoc = createBlankBlueprintDocument('Critter Rules', 12, 10);
  critDoc.buildings.push({ uid: 'fl-1', defId: 'tile', x: 3, y: 7, rotation: 0 });
  critDoc.liquids[cellKey(7, 7)] = { materialId: 'water', massKg: 1000, fillLevel: 'full' };
  assert.equal(validateCritterPlacement(critDoc, 'hatch', 3, 6, defMap, false).errors.length, 0, 'Land critter in open cell valid');
  assert.equal(validateCritterPlacement(critDoc, 'hatch', 3, 7, defMap, false).ok, false, 'Critter inside solid tile rejected');
  const pacuInWater = validateCritterPlacement(critDoc, 'pacu', 7, 7, defMap, true);
  assert.equal(pacuInWater.errors.length + pacuInWater.warnings.length, 0, 'Aquatic critter in liquid valid');
  const pacuOutWater = validateCritterPlacement(critDoc, 'pacu', 3, 6, defMap, true);
  assert.ok(pacuOutWater.warnings.length > 0, 'Aquatic critter outside liquid triggers strict rule warning');
});

test('46. Primary setpoint precedence, Spigot Seal stable enclosure, Arbor airlocks, and ONI light coverage geometry', () => {
  const officialDlcs: DlcId[] = ['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic'];
  const defMap = getBlueprintDefMap(officialDlcs);

  // Primary Chinese threshold must win over parenthetical symbolic alternative
  assert.equal(
    extractAutomationSetpointTag(defMap.thermo_sensor, '低于 42°C 开启加热器（养滑鳞改液冷机 >25°C）'),
    '<42°C',
  );
  assert.equal(
    extractAutomationSetpointTag(defMap.thermo_sensor, '低于 130°C（铝火山设 <145°C）'),
    '<130°C',
  );
  assert.equal(
    extractAutomationSetpointTag(defMap.thermo_sensor, '液氢 >-256°C / 液氧 >-200°C'),
    '>-256°C',
  );

  // Spigot Seal Ranch must seal at (2,7) above pneumatic_door at (2,8) and detect a valid stable room
  const sealDoc = BLUEPRINT_PRESETS.find((p) => p.id === 'preset-spigot-seal-ranch')!.build();
  assert.equal(sealDoc.buildings.find((b) => b.x === 2 && b.y === 7)?.defId, 'insulated_tile');
  assert.equal(sealDoc.buildings.find((b) => b.x === 2 && b.y === 8)?.defId, 'pneumatic_door');
  const sealRooms = analyzeBlueprintRooms(sealDoc, defMap);
  assert.ok(
    sealRooms.rooms.some((r) => r.roomType === 'stable' && r.tileCount >= 30),
    'Spigot Seal Ranch must detect its main enclosed Stable room',
  );

  // Arbor Ethanol infinite liquid storage & turbine floor must use manual_airlock
  const arborDoc = BLUEPRINT_PRESETS.find((p) => p.id === 'arbor-ethanol-industry')!.build();
  for (const [x, y] of [
    [2, 8],
    [5, 8],
    [3, 10],
    [4, 7],
    [19, 6],
  ]) {
    assert.equal(
      arborDoc.buildings.find((b) => b.x === x && b.y === y)?.defId,
      'manual_airlock',
      `Arbor door at (${x},${y}) must be manual_airlock`,
    );
  }

  // Yuque tile/door/drop-mass audit regressions (updated to real in-game bypass & tile layout)
  const sealMesh7 = sealDoc.buildings.find((b) => b.x === 7 && b.y === 7);
  const sealTile13_9 = sealDoc.buildings.find((b) => b.x === 13 && b.y === 9);
  const sealMetal13_5 = sealDoc.buildings.find((b) => b.x === 13 && b.y === 5);
  const sealInsul13_6 = sealDoc.buildings.find((b) => b.x === 13 && b.y === 6);
  const sealBridge = sealDoc.buildings.find((b) => b.defId === 'liquid_bridge' && b.x === 14 && b.y === 6);
  const sealAq = sealDoc.buildings.find((b) => b.defId === 'thermo_aquatuner' && b.x === 15 && b.y === 6);
  assert.equal(sealMesh7?.defId, 'mesh_tile', 'Spigot Seal (7,7) must be mesh_tile');
  assert.equal(sealTile13_9?.defId, 'tile', 'Spigot Seal (13,9) must be normal tile');
  assert.equal(sealMetal13_5?.defId, 'metal_tile', 'Spigot Seal (13,5) must be metal_tile');
  assert.equal(sealInsul13_6?.defId, 'insulated_tile', 'Spigot Seal (13,6) must be insulated_tile');
  assert.ok(sealBridge && sealBridge.rotation === 180, 'Spigot Seal must include 180° liquid_bridge bypass at (14,6)');
  assert.ok(sealAq && sealAq.flippedX === true, 'Spigot Seal Aquatuner at (15,6) must be flippedX');
  assert.equal(sealDoc.liquids[cellKey(1, 8)]?.massKg, 0.03);
  assert.equal(sealDoc.liquids[cellKey(13, 8)]?.materialId, 'ethanol');

  const exp52b = BLUEPRINT_PRESETS.find((p) => p.id === 'experiment-52b-a')!.build();
  assert.equal(exp52b.buildings.find((b) => b.x === 16 && b.y === 6)?.defId, 'manual_airlock');
  assert.equal(exp52b.buildings.find((b) => b.x === 13 && b.y === 8)?.defId, 'mechanized_airlock');
  assert.equal(exp52b.buildings.find((b) => b.x === 13 && b.y === 8)?.isOpen, true);
  assert.equal(exp52b.liquids[cellKey(8, 9)]?.massKg, 10);

  const volcano = BLUEPRINT_PRESETS.find((p) => p.id === 'metal-volcano-untuned')!.build();
  assert.equal(volcano.height, 11, 'Metal volcano outer shell is 15x9 on 17x11 canvas');
  assert.equal(volcano.buildings.find((b) => b.x === 1 && b.y === 4)?.defId, 'insulated_tile');
  assert.ok(volcano.buildings.some((b) => b.x === 3 && b.y === 6 && b.defId === 'window_tile'));
  assert.ok(volcano.buildings.some((b) => b.x === 4 && b.y === 6 && b.defId === 'window_tile'));
  assert.equal(volcano.buildings.find((b) => b.x === 1 && b.y === 8)?.defId, 'insulated_tile');
  assert.equal(volcano.buildings.find((b) => b.x === 15 && b.y === 8)?.defId, 'insulated_tile');
  assert.equal(volcano.liquids[cellKey(1, 3)]?.massKg, 0.3);

  const reactor = BLUEPRINT_PRESETS.find((p) => p.id === 'research-reactor')!.build();
  assert.equal(reactor.buildings.find((b) => b.x === 9 && b.y === 14)?.defId, 'manual_airlock');
  assert.equal(reactor.liquids[cellKey(10, 13)]?.materialId, 'petroleum');
  assert.equal(reactor.liquids[cellKey(10, 13)]?.massKg, 0.3);

  const drecko = BLUEPRINT_PRESETS.find((p) => p.id === 'preset-drecko-ranch-a')!.build();
  assert.equal(drecko.buildings.find((b) => b.x === 10 && b.y === 10)?.defId, 'planter_box');
  assert.equal(drecko.buildings.find((b) => b.x === 17 && b.y === 7), undefined);
  assert.equal(drecko.liquids[cellKey(9, 8)]?.massKg, 0.03);
  assert.equal(drecko.liquids[cellKey(10, 10)]?.massKg, 5);

  const pipV2 = BLUEPRINT_PRESETS.find((p) => p.id === 'preset-pip-ranch-v2')!.build();
  assert.equal(pipV2.buildings.find((b) => b.x === 6 && b.y === 4)?.defId, 'pneumatic_door', 'Pip V2 (6,4) must be pneumatic_door wired to not_gate@(6,6)');
  assert.equal(pipV2.buildings.find((b) => b.x === 18 && b.y === 2)?.defId, 'pneumatic_door');
  assert.equal(pipV2.liquids[cellKey(1, 2)]?.massKg, 0.03);
  assert.equal(pipV2.liquids[cellKey(18, 3)]?.massKg, 0.3);

  // Yuque-sourced presets must have zero unconnected/overlapping conduit ports and zero opposing pipe-flow conflicts
  for (const preset of BLUEPRINT_PRESETS.filter((p) => p.source?.startsWith('yuque:'))) {
    const doc = preset.build();
    const conn = analyzeBlueprintConnectivity(doc, defMap);
    const badPorts = conn.issues.filter((i) => {
      if (i.kind !== 'unconnected_port' && i.kind !== 'port_overlap') return false;
      // Experiment 52B uses a standalone steel conveyor bridge at (9,9) strictly for thermal conduction under the aquatuner
      if (preset.id === 'experiment-52b-a' && i.kind === 'unconnected_port' && i.layer === 'conveyor' && i.y === 9 && (i.x === 9 || i.x === 11)) {
        return false;
      }
      return true;
    });
    assert.equal(badPorts.length, 0, `${preset.id} has unconnected/overlapping ports: ${badPorts.map((i) => i.message).join('; ')}`);
    for (const fl of ['liquid', 'gas', 'conveyor'] as const) {
      const flow = analyzePipeFlow(doc, defMap, fl);
      assert.equal(flow.conflictEdgeCount, 0, `${preset.id} has ${flow.conflictEdgeCount} ${fl} pipe-flow conflicts`);
    }
  }

  // ONI Ceiling Light: downward Cone range 8 (dy=0:1, dy=1:3, dy=2:5, dy=3:7, dy=4:9) with opaque floor occlusion & window pass-through
  const openCone = computeLightCoverageCells('ceiling_light', 10, 1);
  const countAtRow = (cells: Array<{ x: number; y: number }>, y: number) =>
    cells.filter((c) => c.y === y).length;
  assert.equal(countAtRow(openCone, 1), 1, 'Ceiling light dy=0 illuminates its own cell');
  assert.equal(countAtRow(openCone, 2), 3, 'Ceiling light dy=1 illuminates 3 cells');
  assert.equal(countAtRow(openCone, 3), 5, 'Ceiling light dy=2 illuminates 5 cells');
  assert.equal(countAtRow(openCone, 4), 7, 'Ceiling light dy=3 illuminates 7 cells');
  assert.equal(countAtRow(openCone, 5), 9, 'Ceiling light dy=4 illuminates 9 cells');
  assert.equal(countAtRow(openCone, 9), 1, 'Ceiling light dy=8 reaches tip at radius 8');
  assert.equal(countAtRow(openCone, 10), 0, 'Ceiling light does not exceed radius 8');

  const solidTiles = new Map<string, string>();
  for (let x = 0; x < 20; x++) solidTiles.set(cellKey(x, 5), x === 10 ? 'window_tile' : 'tile');
  const occludedCone = computeLightCoverageCells('ceiling_light', 10, 1, solidTiles, { width: 20, height: 12 });
  assert.ok(
    occludedCone.some((c) => c.x === 10 && c.y === 6),
    'Ceiling light passes through window_tile at (10,5) to (10,6)',
  );
  assert.equal(
    occludedCone.some((c) => c.x === 8 && c.y === 6),
    false,
    'Opaque floor tile blocks ceiling light beneath (8,5)',
  );

  // ONI Mercury Ceiling Light: 3-wide × 8-deep downward Quad beam, occluded per column
  const mercurySolid = new Map<string, string>([[cellKey(5, 4), 'insulated_tile']]);
  const mercuryBeam = computeLightCoverageCells('mercury_ceiling_light', 4, 1, mercurySolid, { width: 12, height: 12 });
  assert.equal(mercuryBeam.filter((c) => c.x === 4).length, 8, 'Left column reaches full 8-tile depth');
  assert.equal(mercuryBeam.filter((c) => c.x === 5).length, 3, 'Center column stops before opaque tile at y=4');
  assert.equal(mercuryBeam.filter((c) => c.x === 6).length, 8, 'Right column reaches full 8-tile depth');
});

test('47. Bridge unconnected-port audit, wall-tile replacement for doors/joint plates, and IR exact ports/sprites', async () => {
  await ensureContentPackLoaded('industrial_rev');
  const irDlcs: DlcId[] = ['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic', 'industrial_rev'];
  const defMap = getBlueprintDefMap(irDlcs);

  // 1) Bridge with missing underlying conduits must emit unconnected_port warnings on both endpoints
  const brDoc = createBlankBlueprintDocument('Bridge Check', 12, 10);
  brDoc.buildings.push({ uid: 'gb-1', defId: 'gas_bridge', x: 2, y: 4, rotation: 0 });
  const brAudit = analyzeBlueprintConnectivity(brDoc, defMap);
  const brIssues = brAudit.issues.filter((i) => i.layer === 'gas' && i.kind === 'unconnected_port');
  assert.equal(brIssues.length, 2, 'Disconnected gas_bridge must flag both white and green endpoints');
  assert.ok(brAudit.unconnectedPortKeysByLayer.gas.includes(cellKey(2, 4)));
  assert.ok(brAudit.unconnectedPortKeysByLayer.gas.includes(cellKey(4, 4)));

  // Once conduits sit under both endpoints, those bridge endpoint warnings clear
  brDoc.conduits.gas[cellKey(2, 4)] = { variant: 'insulated_gas_pipe', connections: 0 };
  brDoc.conduits.gas[cellKey(4, 4)] = { variant: 'insulated_gas_pipe', connections: 0 };
  const brAuditConnected = analyzeBlueprintConnectivity(brDoc, defMap);
  assert.equal(
    brAuditConnected.issues.filter((i) => i.layer === 'gas' && i.kind === 'unconnected_port').length,
    0,
    'Gas bridge with conduits under both endpoints clears endpoint warnings',
  );

  // 2) Doors and Heavi-Watt Joint Plates auto-replace overlapping 1×1 wall tiles
  const wallDoc = createBlankBlueprintDocument('Door Replace', 12, 10);
  wallDoc.buildings.push(
    { uid: 'w1', defId: 'insulated_tile', x: 5, y: 4, rotation: 0 },
    { uid: 'w2', defId: 'insulated_tile', x: 5, y: 5, rotation: 0 },
    { uid: 'w3', defId: 'insulated_tile', x: 5, y: 6, rotation: 0 },
  );
  const stripped = stripReplaceableWallTiles(wallDoc, defMap.pneumatic_door, 5, 4, 0, defMap);
  assert.equal(stripped.replacedCount, 2, 'Pneumatic door replaces 2 wall tiles');
  assert.equal(
    validateBuildingPlacement(stripped.doc, defMap.pneumatic_door, 5, 4, 0, false, defMap).ok,
    true,
    'Door placement succeeds cleanly after auto-replacing wall tiles',
  );

  // 3) Industrial Revolution reservoirs, generator & refinery exact decomp ports + packed bp-atlas sprites
  assert.equal(defMap.ir_small_liquid_reservoir.width, 1);
  assert.equal(defMap.ir_small_liquid_reservoir.height, 3);
  assert.ok(defMap.ir_small_liquid_reservoir.ports.some((p) => p.kind === 'liquid_in' && p.dy === 0));
  assert.ok(defMap.ir_small_liquid_reservoir.ports.some((p) => p.kind === 'liquid_out' && p.dy === 2));
  assert.ok(defMap.ir_small_gas_reservoir.ports.some((p) => p.kind === 'gas_in' && p.dy === 0));
  assert.ok(defMap.ir_small_gas_reservoir.ports.some((p) => p.kind === 'gas_out' && p.dy === 2));
  assert.equal(defMap.ir_custom_petroleum_generator.width, 1);
  assert.equal(defMap.ir_custom_petroleum_generator.height, 4);
  assert.ok(defMap.ir_oil_cracker.ports.filter((p) => p.kind === 'liquid_out').length >= 3);
  assert.ok(
    'ir_custom_petroleum_generator' in bpAtlasMap.sprites && 'ir_oil_cracker' in bpAtlasMap.sprites,
    'IR high-res real-frame sprites must be packed in bp-atlas-map.json',
  );
});

test('48. Flexible canvas auto-expansion (all 4 directions) and content-aware trim without clipping', () => {
  const officialDlcs: DlcId[] = ['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic'];
  const defMap = getBlueprintDefMap(officialDlcs);

  // 1) Auto-expand right/bottom and left/top seamlessly shifts existing entities
  const doc = createBlankBlueprintDocument('Flexible Bounds', 14, 10);
  doc.buildings.push({ uid: 'b1', defId: 'tile', x: 2, y: 2, rotation: 0 });
  const exp1 = expandDocToCoverBounds(doc, -3, -2, 16, 12, defMap);
  assert.equal(exp1.expanded, true);
  assert.equal(exp1.overflowed, false);
  assert.equal(exp1.offsetX, 3, 'Expanding 3 left shifts entities by +3');
  assert.equal(exp1.offsetY, 2, 'Expanding 2 top shifts entities by +2');
  assert.equal(exp1.doc.width, 20, '14 + 3 left + 3 right = 20');
  assert.equal(exp1.doc.height, 15, '10 + 2 top + 3 bottom = 15');
  assert.equal(exp1.doc.buildings[0].x, 5);
  assert.equal(exp1.doc.buildings[0].y, 4);

  // 2) Overflow beyond max bounds (240x180) is rejected cleanly without mutating doc
  const overflow = expandDocToCoverBounds(doc, -250, 0, 10, 8, defMap);
  assert.equal(overflow.overflowed, true);
  assert.equal(overflow.expanded, false);

  // 3) Trim to content removes excess empty margin while preserving 1-tile padding & min dimensions
  const big = createBlankBlueprintDocument('Big Empty', 40, 30);
  big.buildings.push(
    { uid: 't1', defId: 'tile', x: 10, y: 10, rotation: 0 },
    { uid: 't2', defId: 'tile', x: 23, y: 18, rotation: 0 },
  );
  const bounds = getBlueprintContentBounds(big, defMap);
  assert.deepEqual(bounds, { minX: 10, minY: 10, maxX: 23, maxY: 18 });
  const trimmed = trimBlueprintToContent(big, defMap, 1);
  assert.equal(trimmed.changed, true);
  assert.equal(trimmed.clippedCount, 0, 'Trim must never clip any existing entity');
  assert.equal(trimmed.next.width, 16, '14-wide content + 1 padding each side = 16');
  assert.equal(trimmed.next.height, 11, '9-tall content + 1 padding each side = 11');
  assert.equal(trimmed.next.buildings.find((b) => b.uid === 't1')?.x, 1);
  assert.equal(trimmed.next.buildings.find((b) => b.uid === 't1')?.y, 1);
});

test('45. Grubfruit 44-tile room analysis, automation setpoint extraction, and fixed Squid/Beakon/Slogo layouts', () => {
  const officialDlcs: DlcId[] = ['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic'];
  const defMap = getBlueprintDefMap(officialDlcs);

  // 1) Grubfruit beginner greenhouse must include interior water-lock cells (4,4) & (4,5) -> 44 tiles total
  const grubPreset = BLUEPRINT_PRESETS.find((p) => p.id === 'preset-grubfruit-beginner');
  assert.ok(grubPreset, 'preset-grubfruit-beginner must exist');
  const grubDoc = grubPreset!.build();
  const grubRooms = analyzeBlueprintRooms(grubDoc, defMap);
  const greenhouseIdx = grubRooms.rooms.findIndex((r) => r.roomType === 'greenhouse');
  assert.ok(greenhouseIdx >= 0, 'Grubfruit beginner must detect a Greenhouse room');
  const greenhouse = grubRooms.rooms[greenhouseIdx];
  assert.equal(greenhouse.tileCount, 44, `Grubfruit greenhouse must be 44 tiles, got ${greenhouse.tileCount}`);
  assert.equal(
    grubRooms.cellToRoomIndex[cellKey(4, 4)],
    greenhouseIdx,
    'Interior liquid-lock tile (4,4) must belong to the greenhouse',
  );
  assert.equal(
    grubRooms.cellToRoomIndex[cellKey(4, 5)],
    greenhouseIdx,
    'Interior liquid-lock tile (4,5) must belong to the greenhouse',
  );

  // Doorless liquid-lock chamber (Lura + Mimika farm, no doors or farm_station) must still seal cleanly as an enclosed room
  const luraPreset = BLUEPRINT_PRESETS.find((p) => p.id === 'preset-lura-mimika-farm');
  assert.ok(luraPreset, 'preset-lura-mimika-farm must exist');
  const luraRooms = analyzeBlueprintRooms(luraPreset!.build(), defMap);
  assert.ok(
    luraRooms.rooms.some((r) => r.roomType === 'enclosed' && r.tileCount >= 30),
    'Doorless liquid-lock chamber must still enclose its interior room',
  );

  // 2) Automation setpoint pill extractor covers timers, critter/temp/hydro thresholds, and delays
  assert.equal(extractAutomationSetpointTag(defMap.critter_sensor, '低于 4 只开启上方门补充灯喙鱼'), '<4只');
  assert.equal(extractAutomationSetpointTag(defMap.critter_sensor, '低于 3 只（只计小动物数量，不计蛋）'), '<3只');
  assert.equal(extractAutomationSetpointTag(defMap.thermo_sensor, '低于 75°C 启动加热棒将生蛋烤成煎蛋卷'), '<75°C');
  assert.equal(extractAutomationSetpointTag(defMap.thermo_sensor, '温度传感器：低于 60°C 发送绿信号'), '<60°C');
  assert.equal(extractAutomationSetpointTag(defMap.hydro_sensor, '高于 100.1kg 输出信号控门'), '>100.1kg');
  assert.equal(
    extractAutomationSetpointTag(defMap.timer_sensor, '周期模式：绿 0.01 周期 / 红 9.99 周期（控左滑槽）'),
    '0.01/9.99周',
  );
  assert.equal(
    extractAutomationSetpointTag(defMap.timer_sensor, '时间模式：绿 3 秒 / 红 12 秒（控氧气排气口）'),
    '绿3s/红12s',
  );
  assert.equal(
    extractAutomationSetpointTag(defMap.timer_sensor, '定时器：绿 14 秒 / 红 1 秒'),
    '绿14s/红1s',
  );
  assert.equal(extractAutomationSetpointTag(defMap.buffer_gate, '延迟 5 秒'), '5s');

  // 3) Updated Squid / Beakon / Slogo preset structural invariants
  const squidDoc = BLUEPRINT_PRESETS.find((p) => p.id === 'preset-glo-squid-ranch')!.build();
  const squidDoor = squidDoc.buildings.find((b) => b.x === 1 && b.y === 1);
  assert.equal(squidDoor?.defId, 'pneumatic_door');
  assert.equal(squidDoor?.isOpen, true);
  assert.equal(squidDoc.buildings.find((b) => b.x === 1 && b.y === 3)?.defId, 'insulated_tile');
  const squidPickup = squidDoc.buildings.find((b) => b.defId === 'fish_pick_up');
  assert.equal(squidPickup?.y, 3, 'fish_pick_up must sit at (17,3) so its logic port aligns at (17,4)');

  const beakonDoc = BLUEPRINT_PRESETS.find((p) => p.id === 'preset-beakon-ranch-a')!.build();
  const beakonDoor = beakonDoc.buildings.find((b) => b.x === 18 && b.y === 1);
  assert.equal(beakonDoor?.defId, 'pneumatic_door');
  assert.equal(beakonDoor?.isOpen, true);
  assert.equal(beakonDoc.buildings.find((b) => b.x === 18 && b.y === 3)?.defId, 'insulated_tile');
  assert.equal(beakonDoc.buildings.find((b) => b.x === 5 && b.y === 2)?.defId, 'insulated_tile');
  assert.equal(beakonDoc.buildings.find((b) => b.x === 6 && b.y === 3)?.defId, 'insulated_tile');
  assert.equal(beakonDoc.buildings.find((b) => b.x === 2 && b.y === 4)?.defId, 'insulated_tile');

  const slogoDoc = BLUEPRINT_PRESETS.find((p) => p.id === 'preset-slogo-glidgo-ranch-b')!.build();
  const slogoDoor = slogoDoc.buildings.find((b) => b.x === 18 && b.y === 1);
  assert.equal(slogoDoor?.defId, 'pneumatic_door');
  assert.equal(slogoDoor?.isOpen, true);
  assert.equal(slogoDoc.buildings.find((b) => b.x === 18 && b.y === 3)?.defId, 'insulated_tile');
  assert.equal(slogoDoc.buildings.find((b) => b.x === 2 && b.y === 3)?.defId, 'mesh_tile');
  assert.equal(slogoDoc.buildings.find((b) => b.x === 3 && b.y === 3)?.defId, 'insulated_tile');
  const slogoPressureDoors = slogoDoc.buildings.filter((b) => b.defId === 'manual_airlock');
  assert.equal(slogoPressureDoors.length, 3, 'Slogo left high-pressure door pump must have 3 manual_airlock doors');
});

test('Colony ledger folds ONLY net-surplus meat/egg/omelette into food_kcal without double counting', () => {
  const dlcs: DlcId[] = ['base', 'spaced_out', 'aquatic'];
  const dupes8 = {
    normalCount: 8,
    bionicCount: 0,
    flydoCount: 0,
    normalOxygenModifier: 1.0,
    bionicPowerBankType: 'eco' as const,
    includeDupeFoodKcal: true,
  };

  // 1) Linked Beakon bin_heat_omelette module (no external consumer):
  //    omelette & pacu_fillet fold into food_kcal and MUST NOT appear as duplicate surplus rows below
  const beakonMod = createBlankCustomModule('ranching', '灯鱼养殖');
  beakonMod.critters = [
    {
      uid: 'bk-ledger-1',
      critterId: 'beakon',
      dietId: 'phosphorite_beakon',
      count: 4,
      tameHappy: true,
      aquaticGroomed: true,
      eggMode: 'bin_heat_omelette',
      happinessBonus: 0,
    },
  ];
  const beakonWb = computeCustomModuleAnalysis(beakonMod, 1.0, dlcs);
  const omNet = beakonWb.allRows.find((r) => r.materialId === 'omelette')?.net ?? 0;
  const filletNet = beakonWb.allRows.find((r) => r.materialId === 'pacu_fillet')?.net ?? 0;
  assert.ok(omNet > 0 && filletNet > 0, 'Beakon module must produce omelette and replacement pacu_fillet');

  const expectedBeakonKcal = omNet * 2800 + filletNet * 1600;
  const balBeakonOnly = computeColonyBalance(
    dlcs,
    dupes8,
    [],
    [],
    false,
    [],
    [],
    WIKI_PLANT_MAP,
    [
      {
        moduleId: beakonMod.id,
        name: beakonMod.name,
        copies: 1,
        powerProducedW: beakonWb.powerProducedW,
        powerConsumedW: beakonWb.powerConsumedW,
        netHeatKdtu: beakonWb.netHeatKdtu,
        rows: beakonWb.allRows.map((r) => ({ materialId: r.materialId, net: r.net })),
        sapTreeFoodConsumptions: beakonWb.sapTreeFoodConsumptions,
      },
    ],
  );
  const foodRow1 = balBeakonOnly.rows.find((r) => r.materialId === 'food_kcal');
  assert.ok(foodRow1, 'food_kcal row must exist');
  assert.ok(
    Math.abs(foodRow1!.producedPerCycle - expectedBeakonKcal) < 1,
    `expected food_kcal produced=${expectedBeakonKcal}, got ${foodRow1!.producedPerCycle}`,
  );
  assert.ok(
    Math.abs(foodRow1!.netPerCycle - (expectedBeakonKcal - 8000)) < 1,
    `expected food_kcal net=${expectedBeakonKcal - 8000}, got ${foodRow1!.netPerCycle}`,
  );
  assert.equal(
    balBeakonOnly.rows.find((r) => r.materialId === 'omelette'),
    undefined,
    'fully folded omelette must not remain as a duplicate surplus row',
  );
  assert.equal(
    balBeakonOnly.rows.find((r) => r.materialId === 'pacu_fillet'),
    undefined,
    'fully folded pacu_fillet must not remain as a duplicate surplus row',
  );

  // 2) Linked module WITH internal Electric Grill consuming all meat: MUST NOT double-count food_kcal
  const grillMod = createBlankCustomModule('hybrid', '哈奇烤肉');
  grillMod.critters = [
    {
      uid: 'sh-1',
      critterId: 'stone_hatch',
      dietId: 'igneous',
      count: 8,
      tameHappy: true,
      aquaticGroomed: false,
      eggMode: 'hatch_drown',
    },
  ];
  grillMod.buildings = [
    {
      instanceId: 'eg-1',
      buildingId: 'electric_grill',
      count: 1,
      uptimePercent: 100,
      autoDutyFromFlow: true,
      supportEnabled: false,
      supportStacks: 1,
    },
  ];
  const grillWb = computeCustomModuleAnalysis(grillMod, 1.0, dlcs);
  const grillKcalOut = grillWb.allRows.find((r) => r.materialId === 'food_kcal')?.net ?? 0;
  assert.ok(grillKcalOut > 1000, 'grill module must output real food_kcal');
  const balGrillMod = computeColonyBalance(
    dlcs,
    { ...dupes8, normalCount: 0, includeDupeFoodKcal: false },
    [],
    [],
    false,
    [],
    [],
    WIKI_PLANT_MAP,
    [
      {
        moduleId: grillMod.id,
        name: grillMod.name,
        copies: 1,
        powerProducedW: grillWb.powerProducedW,
        powerConsumedW: grillWb.powerConsumedW,
        netHeatKdtu: grillWb.netHeatKdtu,
        rows: grillWb.allRows.map((r) => ({ materialId: r.materialId, net: r.net })),
      },
    ],
  );
  const foodRow2 = balGrillMod.rows.find((r) => r.materialId === 'food_kcal');
  assert.ok(
    foodRow2 && Math.abs(foodRow2.producedPerCycle - grillKcalOut) < 1,
    `grill module food_kcal must not double count: expected ${grillKcalOut}, got ${foodRow2?.producedPerCycle}`,
  );
  assert.equal(balGrillMod.rows.find((r) => r.materialId === 'meat'), undefined);

  // 3) Partial external consumption (Experiment 52B eating some omelette):
  //    omelette row stays balanced (net=0) with sink deduction; food_kcal folds ONLY unconsumed surplus
  const sapPct = 5; // ~1.0255 omelette/cycle consumed (< omNet when copies=2)
  const balPartial = computeColonyBalance(
    dlcs,
    { ...dupes8, normalCount: 0, includeDupeFoodKcal: false },
    [
      {
        instanceId: 'sap-om-col',
        buildingId: 'experiment_52b_omelette',
        count: 1,
        uptimePercent: sapPct,
        supportEnabled: false,
        supportStacks: 1,
      },
    ],
    [],
    false,
    [],
    [],
    WIKI_PLANT_MAP,
    [
      {
        moduleId: beakonMod.id,
        name: beakonMod.name,
        copies: 2,
        powerProducedW: beakonWb.powerProducedW,
        powerConsumedW: beakonWb.powerConsumedW,
        netHeatKdtu: beakonWb.netHeatKdtu,
        rows: beakonWb.allRows.map((r) => ({ materialId: r.materialId, net: r.net })),
      },
    ],
  );
  const omRowPartial = balPartial.rows.find((r) => r.materialId === 'omelette');
  const foodRowPartial = balPartial.rows.find((r) => r.materialId === 'food_kcal');
  const sapOmConsumed = 20.51 * (sapPct / 100);
  const expectedOmSurplus = omNet * 2 - sapOmConsumed;
  assert.ok(expectedOmSurplus > 0.1, 'expected positive net omelette surplus');
  assert.ok(omRowPartial, 'partially consumed omelette row must remain visible');
  assert.ok(Math.abs(omRowPartial!.netPerCycle) < 1e-4, `partially folded omelette net must be 0, got ${omRowPartial!.netPerCycle}`);
  assert.ok(
    omRowPartial!.sinks.some((s) => s.label === '净剩余折入成品食物热量' && Math.abs(s.amountPerCycle - expectedOmSurplus) < 0.01),
    'omelette row must record net-surplus fold deduction sink',
  );
  const expectedPartialKcal = expectedOmSurplus * 2800 + filletNet * 2 * 1600;
  assert.ok(
    foodRowPartial && Math.abs(foodRowPartial.producedPerCycle - expectedPartialKcal) < 2,
    `expected partial folded kcal=${expectedPartialKcal}, got ${foodRowPartial?.producedPerCycle}`,
  );

  // 4) External deficit (standalone Electric Grill needs more meat than ranch supplies):
  //    meat stays in deficit and 0 meat is folded into food_kcal
  const balDeficit = computeColonyBalance(
    dlcs,
    { ...dupes8, normalCount: 0, includeDupeFoodKcal: false },
    [
      {
        instanceId: 'eg-def',
        buildingId: 'electric_grill',
        count: 1,
        uptimePercent: 100, // consumes 24 kg meat -> 48,000 kcal
        supportEnabled: false,
        supportStacks: 1,
      },
    ],
    [
      {
        instanceId: 'r-sh-def',
        critterId: 'stone_hatch',
        dietId: 'igneous',
        count: 8,
        tameHappy: true,
        aquaticGroomed: false,
        plantMode: 'domestic',
        eggMode: 'hatch_drown',
      },
    ],
    true,
  );
  const meatDefRow = balDeficit.rows.find((r) => r.materialId === 'meat');
  const foodDefRow = balDeficit.rows.find((r) => r.materialId === 'food_kcal');
  assert.ok(meatDefRow && meatDefRow.netPerCycle < -10, 'meat must remain in deficit when grill exceeds ranch supply');
  assert.ok(foodDefRow && Math.abs(foodDefRow.producedPerCycle - 48000) < 1, 'deficit meat must not fold extra kcal into food_kcal');
});

test('Heybox cloudSync: UTF-8 chunking never exceeds byte limit or splits surrogate pairs', () => {
  const sample = `${'缺氧殖民地规划🚀'.repeat(600)}ASCII-12345-${'🔥水冷模块'.repeat(400)}`;
  const chunks = splitUtf8String(sample, 1024);
  assert.ok(chunks.length > 5, 'expected multiple chunks');
  for (const chunk of chunks) {
    const bytes = utf8ByteLength(chunk);
    assert.ok(bytes <= 1024, `chunk exceeded maxBytes: ${bytes}`);
    // Verify valid UTF-16 (no lone surrogates)
    assert.equal(Buffer.from(chunk, 'utf8').toString('utf8'), chunk);
  }
  assert.equal(chunks.join(''), sample);
});

test('Heybox cloudSync: decideCloudSyncAction covers pull/push/noop/conflict matrix', () => {
  const remoteV1 = {
    v: 1 as const,
    slot: 'a' as const,
    count: 1,
    rev: 1,
    updatedAt: 1000,
    deviceId: 'pc',
    hash: 'h_remote_1',
    bytes: 512,
  };

  assert.equal(
    decideCloudSyncAction({
      hasLocalSave: false,
      localHash: 'h_default',
      lastSyncedRev: 0,
      lastSyncedHash: '',
      remoteMeta: null,
    }),
    'noop',
  );

  assert.equal(
    decideCloudSyncAction({
      hasLocalSave: true,
      localHash: 'h_local_1',
      lastSyncedRev: 0,
      lastSyncedHash: '',
      remoteMeta: null,
    }),
    'push',
  );

  // Fresh mobile login with no local save automatically pulls PC cloud data
  assert.equal(
    decideCloudSyncAction({
      hasLocalSave: false,
      localHash: 'h_default',
      lastSyncedRev: 0,
      lastSyncedHash: '',
      remoteMeta: remoteV1,
    }),
    'pull',
  );

  // Clean local device pulls newer remote rev
  assert.equal(
    decideCloudSyncAction({
      hasLocalSave: true,
      localHash: 'h_old',
      lastSyncedRev: 1,
      lastSyncedHash: 'h_old',
      remoteMeta: { ...remoteV1, rev: 2, hash: 'h_new' },
    }),
    'pull',
  );

  // Dirty local device pushes when remote rev matches lastSyncedRev
  assert.equal(
    decideCloudSyncAction({
      hasLocalSave: true,
      localHash: 'h_local_2',
      lastSyncedRev: 1,
      lastSyncedHash: 'h_remote_1',
      remoteMeta: remoteV1,
    }),
    'push',
  );

  // Diverged edits on both devices trigger explicit conflict resolution
  assert.equal(
    decideCloudSyncAction({
      hasLocalSave: true,
      localHash: 'h_local_div',
      lastSyncedRev: 1,
      lastSyncedHash: 'h_base',
      remoteMeta: { ...remoteV1, rev: 2, hash: 'h_remote_div' },
    }),
    'conflict',
  );

  // Two devices with independent pre-existing local saves trigger conflict on first sync
  assert.equal(
    decideCloudSyncAction({
      hasLocalSave: true,
      localHash: 'h_mobile_old',
      lastSyncedRev: 0,
      lastSyncedHash: '',
      remoteMeta: remoteV1,
    }),
    'conflict',
  );
});

test('Heybox cloudSync: multi-chunk A/B slot roundtrip, stale cleanup, and conflict protection', async () => {
  const store = new Map<string, string>();
  const keyRule = /^[A-Za-z0-9_-]{1,128}$/;

  const backend: CloudKvBackend = {
    async getStorage(key) {
      assert.match(key, keyRule);
      return store.get(key);
    },
    async setStorage(key, value) {
      assert.match(key, keyRule);
      assert.ok(
        utf8ByteLength(value) <= 16384,
        `value for ${key} exceeded 16KB limit: ${utf8ByteLength(value)}`,
      );
      if (!store.has(key) && store.size >= 64) {
        throw { code: 'STORAGE_QUOTA_EXCEEDED' };
      }
      store.set(key, value);
    },
    async getKeys() {
      return Array.from(store.keys());
    },
    async removeItem(key) {
      store.delete(key);
    },
  };

  // Build a large high-entropy colony payload so even after gzip compression it spans >= 2 chunks
  const baseColony = createDefaultColonyState();
  let seed = 0x12345678;
  const nextToken = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed.toString(36);
  };
  const largeColony = {
    ...baseColony,
    customModules: Array.from({ length: 40 }, (_, idx) => ({
      ...baseColony.customModules[0],
      id: `mod-cloud-${idx}`,
      name: `高压制氧与石油锅炉模块 #${idx} —— ${Array.from({ length: 120 }, nextToken).join('-')}`,
    })),
  };

  const payload1: CloudSyncPayload = {
    schemaVersion: 1,
    updatedAt: 1700000001000,
    deviceId: 'pc-win',
    colony: largeColony,
    themePref: 'dark',
  };

  const write1 = await writeCloudSnapshot(backend, payload1);
  assert.equal(write1.ok, true);
  if (!write1.ok) return;
  assert.equal(write1.meta.rev, 1);
  assert.equal(write1.meta.slot, 'a');
  assert.equal(write1.meta.encoding, 'gzip');
  assert.ok(write1.meta.rawBytes && write1.meta.bytes < write1.meta.rawBytes);
  assert.ok(write1.meta.count >= 2, `expected multi-chunk write, got ${write1.meta.count}`);
  assert.ok(utf8ByteLength(JSON.stringify(payload1)) > CLOUD_CHUNK_MAX_BYTES);

  // Writing identical content again is skipped without incrementing rev
  const writeDup = await writeCloudSnapshot(backend, payload1, { expectedBaseRev: 1 });
  assert.equal(writeDup.ok, true);
  if (writeDup.ok) {
    assert.equal(writeDup.skipped, true);
    assert.equal(writeDup.meta.rev, 1);
  }

  // Mobile reads back full multi-chunk payload losslessly
  const read1 = await readCloudSnapshot(backend);
  assert.equal(read1.ok, true);
  if (!read1.ok || !read1.payload || !read1.meta) return;
  assert.equal(read1.meta.rev, 1);
  assert.equal(read1.payload.themePref, 'dark');
  assert.equal(read1.payload.colony.customModules.length, 40);
  assert.equal(
    computeSyncContentHash({ colony: read1.payload.colony, themePref: read1.payload.themePref }),
    computeSyncContentHash({ colony: largeColony, themePref: 'dark' }),
  );

  // Second write swaps slot from 'a' to 'b' and cleans up stale 'a' chunks
  const payload2: CloudSyncPayload = {
    ...payload1,
    updatedAt: 1700000002000,
    themePref: 'light',
  };
  const write2 = await writeCloudSnapshot(backend, payload2, { expectedBaseRev: 1 });
  assert.equal(write2.ok, true);
  if (!write2.ok) return;
  assert.equal(write2.meta.rev, 2);
  assert.equal(write2.meta.slot, 'b');

  // Wait a microtask tick for best-effort cleanup of old slot 'a'
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(
    !Array.from(store.keys()).some((k) => k.startsWith('oni_sync_v1_a_')),
    'old slot a chunks should be cleaned up after swap to slot b',
  );

  // Stale device with expectedBaseRev=1 attempting to overwrite rev=2 gets conflict
  const staleWrite = await writeCloudSnapshot(
    backend,
    { ...payload1, updatedAt: 1700000003000, themePref: 'system' },
    { expectedBaseRev: 1 },
  );
  assert.equal(staleWrite.ok, false);
  if (!staleWrite.ok) {
    assert.equal(staleWrite.kind, 'conflict');
  }

  // Force overwrite resolves conflict cleanly to rev=3
  const forced = await writeCloudSnapshot(
    backend,
    { ...payload1, updatedAt: 1700000004000, themePref: 'system' },
    { forceOverwrite: true },
  );
  assert.equal(forced.ok, true);
  if (forced.ok) {
    assert.equal(forced.meta.rev, 3);
  }

  // Corrupted remote (missing chunk) returns corrupted instead of throwing
  store.delete('oni_sync_v1_a_0');
  assert.ok(store.has(CLOUD_META_KEY));
  const brokenRead = await readCloudSnapshot(backend);
  assert.equal(brokenRead.ok, false);
  if (!brokenRead.ok) {
    assert.equal(brokenRead.kind, 'corrupted');
  }

  // Error classification by SDK code (includes diagnostic code in message)
  assert.equal(classifyCloudSyncError({ code: 'UNAUTHORIZED' }).kind, 'unauthorized');
  assert.equal(classifyCloudSyncError({ code: 'VERSION_CONFLICT' }).kind, 'version_conflict');
  assert.equal(classifyCloudSyncError({ code: 'RATE_LIMITED_BY_RUNTIME' }).kind, 'rate_limited');
  assert.equal(classifyCloudSyncError({ code: 'METHOD_FORBIDDEN' }).kind, 'unsupported');
  assert.equal(classifyCloudSyncError({ code: 'STORAGE_QUOTA_EXCEEDED' }).kind, 'quota_exceeded');
  assert.equal(classifyCloudSyncError({ code: 'CLOUD_STORAGE_KEY_LIMIT_EXCEEDED' }).kind, 'quota_exceeded');
  assert.match(classifyCloudSyncError({ code: 'INVALID_PARAMS' }).message, /INVALID_PARAMS/);
});

test('Heybox cloudSync: recovers from hb-sdk blockedKeys latch and reads legacy plain JSON snapshots', async () => {
  const store = new Map<string, string>();
  const blocked = new Map<string, unknown>();
  let injectTransientErrorOnce = true;

  const backend: CloudKvBackend = {
    async getStorage(key) {
      // Mirrors @heybox/hb-sdk: successful getStorage clears blockedKeys for that key
      blocked.delete(key);
      return store.get(key);
    },
    async setStorage(key, value) {
      if (blocked.has(key)) {
        throw blocked.get(key);
      }
      if (injectTransientErrorOnce && key === 'oni_sync_v1_a_0') {
        injectTransientErrorOnce = false;
        const err = { code: 'HEYBOX_API_ERROR', message: 'transient network hiccup' };
        blocked.set(key, err);
        throw err;
      }
      store.set(key, value);
    },
    async getKeys() {
      return Array.from(store.keys());
    },
    async removeItem(key) {
      store.delete(key);
      blocked.delete(key);
    },
  };

  const baseColony = createDefaultColonyState();
  const payload: CloudSyncPayload = {
    schemaVersion: 1,
    updatedAt: 1700000010000,
    deviceId: 'pc-win',
    colony: baseColony,
    themePref: 'dark',
  };

  // Should automatically call getStorage('oni_sync_v1_a_0') to clear blockedKeys and succeed
  const res = await writeCloudSnapshot(backend, payload);
  assert.equal(res.ok, true);
  assert.equal(blocked.size, 0);

  // Verify backward compatibility with legacy uncompressed plain JSON snapshot
  const legacyStore = new Map<string, string>();
  const plainJson = JSON.stringify(payload);
  legacyStore.set('oni_sync_v1_a_0', plainJson);
  legacyStore.set(
    CLOUD_META_KEY,
    JSON.stringify({
      v: 1,
      slot: 'a',
      count: 1,
      rev: 1,
      updatedAt: payload.updatedAt,
      deviceId: payload.deviceId,
      hash: computeSyncContentHash({ colony: payload.colony, themePref: payload.themePref }),
      bytes: utf8ByteLength(plainJson),
    }),
  );
  const legacyBackend: CloudKvBackend = {
    getStorage: async (k) => legacyStore.get(k),
    setStorage: async (k, v) => {
      legacyStore.set(k, v);
    },
    getKeys: async () => Array.from(legacyStore.keys()),
    removeItem: async (k) => {
      legacyStore.delete(k);
    },
  };
  const legacyRead = await readCloudSnapshot(legacyBackend);
  assert.equal(legacyRead.ok, true);
  if (legacyRead.ok && legacyRead.payload) {
    assert.equal(legacyRead.payload.themePref, 'dark');
  }
});

test('Blueprint full-entity recognition & context-aware Workbench sync (plants, critters, geysers, recipes, checklist)', () => {
  const officialDlcs: DlcId[] = ['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic'];

  // 1. Arbor + Ethanol + Petroleum Generator closes ethanol loop & uses closed-loop Steam Turbine
  const arborDoc = BLUEPRINT_PRESETS.find((p) => p.id === 'arbor-ethanol-industry')!.build();
  const arborSync = analyzeBlueprintWithWorkbench(arborDoc, officialDlcs, null, 'expected');
  assert.equal(arborSync.inferredDomain, 'hybrid');
  assert.equal(arborSync.plantCount, 8);
  assert.ok(
    arborSync.syntheticModule.buildings.some((b) => b.buildingId === 'petroleum_generator_ethanol'),
    'Petroleum generator should auto-infer ethanol fuel when paired with ethanol distillers',
  );
  const arborTurbineEntry = arborSync.syntheticModule.buildings.find(
    (b) => b.buildingId === 'steam_turbine_closed_loop',
  );
  const arborAtEntry = arborSync.syntheticModule.buildings.find(
    (b) => b.buildingId === 'thermo_aquatuner',
  );
  assert.ok(arborTurbineEntry && arborTurbineEntry.autoDutyFromFlow === true);
  assert.ok(arborAtEntry && arborAtEntry.autoDutyFromFlow === true);
  const arborTurbineDetail = arborSync.analysis.buildingDetails[arborTurbineEntry!.instanceId];
  const arborAtDetail = arborSync.analysis.buildingDetails[arborAtEntry!.instanceId];
  assert.ok(
    arborAtDetail.effectiveDutyPct > 1 && arborAtDetail.effectiveDutyPct < 20,
    `Arbor AT auto duty should reflect realistic ~7.5% cooling load, got ${arborAtDetail.effectiveDutyPct}`,
  );
  assert.ok(
    arborTurbineDetail.effectiveDutyPct > 1 && arborTurbineDetail.effectiveDutyPct < 15,
    `Arbor closed-loop ST auto duty should couple to AT heat (~5%), got ${arborTurbineDetail.effectiveDutyPct}`,
  );
  const ethanolRow = arborSync.analysis.allRows.find((r) => r.materialId === 'ethanol');
  assert.ok(ethanolRow && Math.abs(ethanolRow.net) < 1e-3, 'Ethanol production and consumption should balance cleanly');

  // 2. Lura + Mimika farm recognizes plants, pollination boost (+25%), and Mimika Bud live-prey supply (0.2/c/plant)
  const luraDoc = BLUEPRINT_PRESETS.find((p) => p.id === 'preset-lura-mimika-farm')!.build();
  const luraSync = analyzeBlueprintWithWorkbench(luraDoc, officialDlcs, null, 'expected');
  assert.equal(luraSync.inferredDomain, 'farming');
  assert.equal(luraSync.plantCount, 14);
  const luraPlant = luraSync.syntheticModule.plants.find((p) => p.plantId === 'plant_lura');
  assert.ok(luraPlant && luraPlant.count === 10 && luraPlant.critterBoost === 'mimika');
  assert.equal(luraPlant?.preferredPreyCritterId, 'mimika');
  assert.ok(luraSync.analysis.allRows.some((r) => r.materialId === 'amber' && r.net > 0));
  const luraPreyLoop = luraSync.analysis.livePredationLoops.find(
    (row) => row.predatorId === 'plant_lura',
  );
  assert.ok(luraPreyLoop, 'Lura live predation loop must exist');
  assert.ok(
    Math.abs(luraPreyLoop!.suppliedHeadsPerCycle - 0.8) < 1e-3,
    `4 domestic Mimika Buds must supply 0.80 Mimika/cycle, got ${luraPreyLoop!.suppliedHeadsPerCycle}`,
  );
  assert.equal(luraPreyLoop!.recommendedSourceKind, 'plant');
  assert.equal(luraPreyLoop!.recommendedSourcePlantId, 'plant_mimika_bud');
  assert.equal(luraPreyLoop!.totalRecommendedBreeders, 6);
  assert.equal(luraPreyLoop!.suggestedExtraBreeders, 2);

  // Pure ATST without internal heat sources must not generate phantom perpetual-motion power
  const atstDoc = BLUEPRINT_PRESETS.find((p) => p.id === 'preset-atst-4kw-pool')!.build();
  const atstSync = analyzeBlueprintWithWorkbench(atstDoc, officialDlcs, null, 'expected');
  assert.ok(
    atstSync.analysis.netPowerW <= 5,
    `ATST without heat load must not produce phantom free power, got ${atstSync.analysis.netPowerW}`,
  );

  // 3. Grubfruit beginner recognizes Farm Station (+100%) + Grubgrub (+50%) + critters
  const grubDoc = BLUEPRINT_PRESETS.find((p) => p.id === 'preset-grubfruit-beginner')!.build();
  const grubSync = analyzeBlueprintWithWorkbench(grubDoc, officialDlcs, null, 'expected');
  assert.equal(grubSync.plantCount, 10);
  assert.equal(grubSync.critterCount, 2);
  const grubPlant = grubSync.syntheticModule.plants.find((p) => p.plantId === 'plant_grubfruit');
  assert.equal(grubPlant?.farmerTouch, true);
  assert.equal(grubPlant?.critterBoost, 'grubgrub');
  assert.ok(grubSync.analysis.allRows.some((r) => r.materialId === 'grubfruit' && r.net > 0));

  // 4. Hatch & Drecko ranches recognize critters, diets, and auxiliary shearing/grooming stations
  const hatchDoc = BLUEPRINT_PRESETS.find((p) => p.id === 'preset-hatch-ranch-standard')!.build();
  const hatchSync = analyzeBlueprintWithWorkbench(hatchDoc, officialDlcs, null, 'expected');
  assert.equal(hatchSync.inferredDomain, 'ranching');
  assert.equal(hatchSync.critterCount, 5);
  assert.ok(hatchSync.analysis.allRows.some((r) => r.materialId === 'coal' && r.net > 0));

  const dreckoDoc = BLUEPRINT_PRESETS.find((p) => p.id === 'preset-drecko-ranch-a')!.build();
  const dreckoSync = analyzeBlueprintWithWorkbench(dreckoDoc, officialDlcs, null, 'expected');
  assert.equal(dreckoSync.critterCount, 9);
  assert.equal(dreckoSync.plantCount, 5);
  assert.equal(dreckoSync.syntheticModule.critters[0]?.dietId, 'balm_lily');
  assert.ok(dreckoSync.auxiliaryPowerW >= 240, 'Shearing stations and auto-dispenser auxiliary power should be reported');

  // 5. Metal volcano recognizes volcano geyser & Research Reactor keeps open-loop Steam Turbine
  const volcanoDoc = BLUEPRINT_PRESETS.find((p) => p.id === 'metal-volcano-untuned')!.build();
  const volcanoSync = analyzeBlueprintWithWorkbench(volcanoDoc, officialDlcs, null, 'expected');
  assert.equal(volcanoSync.geyserCount, 1);
  assert.ok(volcanoSync.analysis.allRows.some((r) => r.materialId === 'copper' && r.net > 0));

  const reactorDoc = BLUEPRINT_PRESETS.find((p) => p.id === 'research-reactor')!.build();
  const reactorSync = analyzeBlueprintWithWorkbench(reactorDoc, officialDlcs, null, 'expected');
  assert.ok(
    reactorSync.syntheticModule.buildings.some((b) => b.buildingId === 'steam_turbine'),
    'Research reactor produces open steam so Steam Turbine should stay open-loop',
  );

  // 6. DLC-disabled reporting & flower-pot trick detection + full reverse checklist
  const luraBaseOnly = analyzeBlueprintWithWorkbench(luraDoc, ['base'], null, 'expected');
  assert.ok(
    luraBaseOnly.skippedItems.some((s) => s.kind === 'plant' && s.reason === 'dlc_disabled' && s.requiredDlc === 'prehistoric'),
    'Prehistoric plants should be reported in skippedItems when prehistoric DLC is disabled',
  );

  const potDoc = createBlankBlueprintDocument('Pot & Wild Test', 12, 10);
  potDoc.buildings.push(
    { uid: 'b-pot', defId: 'flower_pot', x: 3, y: 6, rotation: 0 },
    { uid: 'b-nat', defId: 'natural_tile', x: 5, y: 6, rotation: 0 },
  );
  potDoc.plants = [
    { uid: 'p-1', plantId: 'plant_mealwood', x: 3, y: 5 },
    { uid: 'p-2', plantId: 'plant_mealwood', x: 5, y: 5 },
  ];
  const potSync = analyzeBlueprintWithWorkbench(potDoc, officialDlcs, null, 'expected');
  assert.ok(potSync.syntheticModule.plants.some((p) => p.plantId === 'plant_mealwood' && p.flowerPot === true));
  assert.ok(potSync.syntheticModule.plants.some((p) => p.plantId === 'plant_mealwood' && p.wild === true));

  // Reverse pending checklist includes buildings, plants, critters, and metal volcano
  const syncedGrubMod = buildSyncedWorkbenchModuleFromBlueprint(grubDoc, officialDlcs, null);
  const fullChecklist = buildPendingChecklistFromModule(grubDoc, syncedGrubMod, officialDlcs);
  assert.ok(fullChecklist.some((item) => item.kind === 'plant' && item.catalogBuildingId === 'plant_grubfruit' && item.remainingCount === 0));
  assert.ok(fullChecklist.some((item) => item.kind === 'critter' && item.catalogBuildingId === 'grubgrub' && item.remainingCount === 0));

  const emptyDoc = createBlankBlueprintDocument('Empty Canvas', 16, 12);
  const pendingChecklist = buildPendingChecklistFromModule(emptyDoc, syncedGrubMod, officialDlcs);
  assert.ok(pendingChecklist.some((item) => item.kind === 'plant' && item.remainingCount === 10));
  assert.ok(pendingChecklist.some((item) => item.kind === 'critter' && item.remainingCount === 2));
});

test('Blueprint construction recipes, default materials (火成岩/铁矿/精炼金/液冷钢), multi-material BOM, and preset material validity', () => {
  const officialDlcs: DlcId[] = ['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic'];
  const defMap = getBlueprintDefMap(officialDlcs);

  // 1. User default material rules
  // Raw minerals -> igneous_rock
  assert.equal(defMap.tile.defaultMaterialId, 'igneous_rock');
  assert.equal(defMap.insulated_tile.defaultMaterialId, 'igneous_rock');
  assert.equal(defMap.drywall.defaultMaterialId, 'igneous_rock');
  assert.equal(defMap.drywall.buildCostKg, 100);
  assert.equal(defMap.tempshift_plate.defaultMaterialId, 'igneous_rock');
  assert.equal(defMap.tempshift_plate.buildCostKg, 800);
  assert.equal(defMap.metal_refinery.defaultMaterialId, 'igneous_rock');
  assert.equal(defMap.metal_refinery.buildCostKg, 800);
  assert.equal(defMap.bottle_emptier.defaultMaterialId, 'igneous_rock');
  assert.equal(defMap.bottle_emptier.buildCostKg, 400);

  // Metal ore -> iron_ore
  assert.equal(defMap.airflow_tile.defaultMaterialId, 'iron_ore');
  assert.equal(defMap.mesh_tile.defaultMaterialId, 'iron_ore');
  assert.equal(defMap.pneumatic_door.defaultMaterialId, 'iron_ore');
  assert.equal(defMap.mechanized_airlock.defaultMaterialId, 'iron_ore');
  assert.equal(defMap.liquid_pump.defaultMaterialId, 'iron_ore');
  assert.equal(defMap.liquid_pump.buildCostKg, 400);
  assert.equal(defMap.electrolyzer.defaultMaterialId, 'iron_ore');
  assert.equal(defMap.electrolyzer.buildCostKg, 200);
  assert.equal(defMap.coal_generator.defaultMaterialId, 'iron_ore');

  // Refined metal -> gold
  assert.equal(defMap.metal_tile.defaultMaterialId, 'gold');
  assert.equal(defMap.smart_battery.defaultMaterialId, 'gold');
  assert.equal(defMap.auto_sweeper.defaultMaterialId, 'gold');
  assert.equal(defMap.conveyor_loader.defaultMaterialId, 'gold');
  assert.equal(defMap.power_transformer.defaultMaterialId, 'gold');
  assert.equal(defMap.steam_turbine.defaultMaterialId, 'gold');

  // Thermo Aquatuner -> steel (1200 kg Metal category)
  assert.equal(defMap.thermo_aquatuner.defaultMaterialId, 'steel');
  assert.equal(defMap.thermo_aquatuner.buildCostKg, 1200);
  assert.equal(defMap.thermo_aquatuner.materialCategory, 'metal_ore');

  // Natural POI / world tiles -> 0 kg, 'none'
  assert.equal(defMap.natural_tile.buildCostKg, 0);
  assert.equal(defMap.neutronium.buildCostKg, 0);
  assert.equal(defMap.metal_volcano.buildCostKg, 0);
  assert.equal(defMap.experiment_52b.buildCostKg, 0);

  // 2. Real ONI conduit masses & defaults
  assert.equal(CONDUIT_VARIANT_SPECS.gas_pipe.massPerTileKg, 25);
  assert.equal(CONDUIT_VARIANT_SPECS.gas_pipe.defaultMaterialId, 'igneous_rock');
  assert.equal(CONDUIT_VARIANT_SPECS.radiant_gas_pipe.massPerTileKg, 25);
  assert.equal(CONDUIT_VARIANT_SPECS.radiant_gas_pipe.defaultMaterialId, 'iron_ore');
  assert.equal(CONDUIT_VARIANT_SPECS.radiant_liquid_pipe.massPerTileKg, 50);
  assert.equal(CONDUIT_VARIANT_SPECS.radiant_liquid_pipe.defaultMaterialId, 'gold');
  assert.equal(CONDUIT_VARIANT_SPECS.wire_1kw.defaultMaterialId, 'iron_ore');
  assert.equal(CONDUIT_VARIANT_SPECS.wire_2kw.defaultMaterialId, 'gold');
  assert.equal(CONDUIT_VARIANT_SPECS.wire_4kw_insulated.defaultMaterialId, 'gold');
  assert.equal(CONDUIT_VARIANT_SPECS.heavi_20kw.defaultMaterialId, 'iron_ore');
  assert.equal(CONDUIT_VARIANT_SPECS.heavi_50kw.defaultMaterialId, 'gold');
  assert.equal(CONDUIT_VARIANT_SPECS.logic_wire.massPerTileKg, 5);
  assert.equal(CONDUIT_VARIANT_SPECS.logic_wire.defaultMaterialId, 'gold');
  assert.equal(CONDUIT_VARIANT_SPECS.conveyor_rail.defaultMaterialId, 'iron_ore');
  // Every conduit variant resolves directly from DECOMP_CONSTRUCTION_BY_PREFAB
  assert.equal(resolveConduitConstruction('wire_1kw').defaultMaterialId, 'iron_ore');
  assert.equal(resolveConduitConstruction('wire_1kw').massPerTileKg, 25);
  assert.equal(resolveConduitConstruction('wire_2kw').defaultMaterialId, 'gold');
  assert.equal(resolveConduitConstruction('wire_2kw').massPerTileKg, 25);
  assert.equal(resolveConduitConstruction('wire_4kw_insulated').defaultMaterialId, 'gold');
  assert.equal(resolveConduitConstruction('wire_4kw_insulated').slots.length, 2);
  assert.equal(resolveConduitConstruction('heavi_20kw').defaultMaterialId, 'iron_ore');
  assert.equal(resolveConduitConstruction('heavi_50kw').defaultMaterialId, 'gold');
  assert.equal(resolveConduitConstruction('logic_wire').massPerTileKg, 5);
  assert.equal(resolveConduitConstruction('logic_wire').defaultMaterialId, 'gold');
  assert.equal(resolveConduitConstruction('logic_ribbon').massPerTileKg, 25);
  assert.equal(resolveConduitConstruction('logic_ribbon').defaultMaterialId, 'gold');
  assert.equal(resolveConduitConstruction('conveyor_rail').defaultMaterialId, 'iron_ore');

  // 3. Multi-material BOM calculation (Steam Turbine + Aquatuner + 4kW Insulated Wire + Drywall + Gas Pipe)
  const bomDoc = createBlankBlueprintDocument('BOM Audit', 16, 12);
  bomDoc.buildings.push(
    { uid: 'st-1', defId: 'steam_turbine', x: 2, y: 2, rotation: 0 },
    { uid: 'at-1', defId: 'thermo_aquatuner', x: 2, y: 6, rotation: 0 },
    { uid: 'hv-1', defId: 'high_pressure_gas_vent', x: 8, y: 6, rotation: 0 },
    { uid: 'bad-tile', defId: 'insulated_tile', x: 1, y: 8, rotation: 0, materialId: 'copper' },
    { uid: 'sap-1', defId: 'experiment_52b', x: 10, y: 2, rotation: 0 },
  );
  bomDoc.backwalls['2,2'] = { defId: 'drywall' };
  bomDoc.conduits.gas['3,3'] = { variant: 'gas_pipe', connections: 0 };
  bomDoc.conduits.power['3,4'] = { variant: 'wire_4kw_insulated', connections: 0 };

  const bomSync = analyzeBlueprintWithWorkbench(bomDoc, officialDlcs, null, 'expected');
  const findBom = (cat: string, matId: string) =>
    bomSync.bomRows.find((r) => r.category === cat && r.materialId === matId)?.massKg ?? 0;

  // Steam Turbine (800 gold + 200 plastic) + High-Pressure Gas Vent (200 gold + 50 plastic) + Aquatuner (1200 steel)
  assert.equal(findBom('building', 'gold'), 1000);
  assert.equal(findBom('building', 'plastic'), 250);
  assert.equal(findBom('building', 'steel'), 1200);
  // Invalid 'copper' on insulated_tile cleanly normalizes to igneous_rock (400) + drywall (100) = 500 kg
  assert.equal(findBom('structure', 'copper'), 0);
  assert.equal(findBom('structure', 'igneous_rock'), 500);
  // Conduits: gas_pipe (25 igneous_rock) + wire_4kw_insulated (25 gold + 10 plastic)
  assert.equal(findBom('conduit', 'igneous_rock'), 25);
  assert.equal(findBom('conduit', 'gold'), 25);
  assert.equal(findBom('conduit', 'plastic'), 10);

  // 4. Category filtering prevents invalid material choices
  assert.equal(isMaterialAllowedForCategory('copper', 'raw_mineral'), false);
  assert.equal(isMaterialAllowedForCategory('steel', 'metal_ore'), true);
  assert.equal(isMaterialAllowedForCategory('gold', 'refined_metal'), true);
  const refinedChoices = getSelectableMaterialsForCategory('refined_metal', officialDlcs, 'gold');
  assert.equal(refinedChoices[0], 'gold');
  assert.ok(!refinedChoices.includes('igneous_rock'));

  // 5. All 18 built-in presets contain zero invalid material overrides
  for (const preset of BLUEPRINT_PRESETS) {
    const doc = preset.build();
    for (const b of doc.buildings) {
      if (!b.materialId) continue;
      const def = defMap[b.defId];
      if (!def) continue;
      const resolved = resolveBuildingConstruction(def);
      if (resolved.materialCategory === 'none') continue;
      assert.equal(
        isMaterialAllowedForCategory(b.materialId, resolved.materialCategory),
        true,
        `Preset "${preset.id}" building ${b.defId} has invalid material "${b.materialId}" for category "${resolved.materialCategory}"`,
      );
    }
    for (const layer of ['liquid', 'gas', 'power', 'automation', 'conveyor'] as const) {
      for (const cell of Object.values(doc.conduits[layer] || {})) {
        if (!cell.materialId) continue;
        const resolved = resolveConduitConstruction(cell.variant);
        assert.equal(
          isMaterialAllowedForCategory(cell.materialId, resolved.materialCategory),
          true,
          `Preset "${preset.id}" conduit ${cell.variant} has invalid material "${cell.materialId}" for category "${resolved.materialCategory}"`,
        );
      }
    }
  }
});

test('Beakon surface-air +2 happiness raises only its own cap to +8 (H=12, 28x)', async () => {
  const { getMaxHappinessBonus, getHappinessBonusOptions, HAPPINESS_BONUS_OPTIONS } = await import(
    '../src/utils/critterLifecycle'
  );
  assert.equal(getMaxHappinessBonus('beakon'), 8);
  assert.equal(getMaxHappinessBonus('pacu'), 6);
  assert.equal(getMaxHappinessBonus('hatch'), 6);

  // Option lists: Beakon exposes +2 / +7 / +8, everyone else is unchanged (max +6)
  assert.deepEqual(
    getHappinessBonusOptions('beakon').map((o) => o.bonus),
    [0, 1, 2, 3, 4, 5, 6, 7, 8],
  );
  assert.deepEqual(getHappinessBonusOptions('pacu'), HAPPINESS_BONUS_OPTIONS);
  assert.deepEqual(
    HAPPINESS_BONUS_OPTIONS.map((o) => o.bonus),
    [0, 1, 3, 4, 5, 6],
  );

  const run = (id: string, bonus: number) =>
    computeCritterEggAndSpaceMetrics(
      CRITTER_MAP[id],
      1,
      true,
      true,
      'crack_grill_omelette',
      'natural',
      'sustain_milk',
      bonus,
    );

  // Beakon: +2 surface air => H=6 => 14.5x wild; +8 => H=12 => 28x wild
  const wild = CRITTER_MAP['beakon'].eggsPerCycleWild;
  const b2 = run('beakon', 2);
  assert.equal(b2.totalHappiness, 6);
  assert.ok(Math.abs(b2.adultFertilityPctPerCycle - wild * 14.5 * 100) < 0.01);
  const b8 = run('beakon', 8);
  assert.equal(b8.totalHappiness, 12);
  assert.ok(Math.abs(b8.adultFertilityPctPerCycle - wild * 28 * 100) < 0.01);
  assert.equal(run('beakon', 20).totalHappiness, 12);

  // Other critters keep the +6 cap (H=10, 23.5x), even with a stale saved +8
  const p8 = run('pacu', 8);
  const p6 = run('pacu', 6);
  assert.equal(p8.totalHappiness, 10);
  assert.equal(p8.adultFertilityPctPerCycle, p6.adultFertilityPctPerCycle);
  assert.ok(
    Math.abs(p6.adultFertilityPctPerCycle - CRITTER_MAP['pacu'].eggsPerCycleWild * 23.5 * 100) < 0.01,
  );
});

test('Blueprint catalog provides rich substance port labels for IR staged refineries & inferred buildings', async () => {
  await ensureContentPackLoaded('industrial_rev');
  const irDefMap = getBlueprintDefMap(['base', 'industrial_rev']);
  const crudeStaged = irDefMap['ir_crude_oil_refinery_staged'];
  assert.ok(crudeStaged, 'ir_crude_oil_refinery_staged should exist in IR blueprint catalog');
  const crudeLabels = crudeStaged.ports.map((p) => p.label || '');
  assert.ok(crudeLabels.some((l) => l.includes('原油')), 'should label crude oil input');
  assert.ok(crudeLabels.some((l) => l.includes('蒸汽')), 'should label steam input');
  assert.ok(crudeLabels.some((l) => l.includes('氢气')), 'should label hydrogen input');
  assert.ok(crudeLabels.some((l) => l.includes('石油')), 'should label petroleum output');
  assert.ok(crudeLabels.some((l) => l.includes('酸水')), 'should label sour water output');

  const rawGasStaged = irDefMap['ir_raw_gas_refinery_staged'];
  assert.ok(rawGasStaged, 'ir_raw_gas_refinery_staged should exist in IR blueprint catalog');
  const sourIn = rawGasStaged.ports.find((p) => p.kind === 'gas_in' && (p.label || '').includes('高硫天然气'));
  const sourOut = rawGasStaged.ports.find((p) => p.kind === 'gas_out' && (p.label || '').includes('高硫天然气'));
  assert.ok(sourIn, 'should explicitly label sour gas input port');
  assert.ok(sourOut, 'should explicitly label sour gas output port');

  // Exact decompiled RonivansLegacy_ChemicalProcessing.dll port coordinate checks
  const hasPort = (d: typeof crudeStaged, kind: string, dx: number, dy: number) =>
    d.ports.some((p) => p.kind === kind && p.dx === dx && p.dy === dy);
  assert.ok(hasPort(crudeStaged, 'liquid_in', 5, 4), 'crude oil in (5,4)');
  assert.ok(hasPort(crudeStaged, 'gas_in', 5, 2), 'hydrogen in (5,2)');
  assert.ok(hasPort(crudeStaged, 'gas_out', 5, 1), 'methane out (5,1)');
  assert.ok(hasPort(crudeStaged, 'liquid_in', 0, 2), 'naphtha in (0,2)');
  assert.ok(hasPort(crudeStaged, 'liquid_out', 0, 3), 'naphtha out (0,3)');
  assert.ok(hasPort(crudeStaged, 'liquid_out', 0, 1), 'sour water out (0,1)');

  assert.ok(hasPort(rawGasStaged, 'liquid_in', 7, 4), 'nitric acid in (7,4)');
  assert.ok(hasPort(rawGasStaged, 'liquid_out', 0, 4), 'water out (0,4)');
  assert.ok(hasPort(rawGasStaged, 'gas_in', 5, 1), 'raw gas in (5,1)');
  assert.ok(hasPort(rawGasStaged, 'gas_out', 1, 1), 'nat gas out (1,1)');
  assert.ok(hasPort(rawGasStaged, 'gas_out', 6, 4), 'propane out (6,4)');

  const stripper = irDefMap['ir_sour_water_stripper'];
  assert.ok(stripper);
  assert.ok(hasPort(stripper, 'liquid_in', 5, 1), 'sour water in (5,1)');
  assert.ok(hasPort(stripper, 'gas_in', 5, 3), 'steam in (5,3)');
  assert.ok(hasPort(stripper, 'liquid_out', 0, 3), 'water out (0,3)');
  assert.ok(hasPort(stripper, 'gas_out', 0, 1), 'sour gas out (0,1)');
  assert.ok(hasPort(stripper, 'gas_out', 0, 2), 'ammonia out (0,2)');

  const propane = irDefMap['ir_propane_reformer'];
  assert.ok(propane);
  assert.ok(hasPort(propane, 'gas_in', 3, 6), 'propane in (3,6)');
  assert.ok(hasPort(propane, 'gas_in', 3, 5), 'steam in (3,5)');
  assert.ok(hasPort(propane, 'gas_out', 0, 3), 'hydrogen out (0,3)');
  assert.ok(hasPort(propane, 'gas_out', 3, 3), 'co2 out (3,3)');
  assert.ok(hasPort(propane, 'liquid_out', 0, 6), 'polluted water out (0,6)');
  assert.ok(hasPort(propane, 'power_in', 2, 3), 'power in (2,3)');

  // Inferred IR building should auto-derive substance names rather than generic '进液口'/'出液口'
  const sulfuric = irDefMap['ir_sulfuric_acid'];
  assert.ok(sulfuric, 'ir_sulfuric_acid should exist');
  const liqOut = sulfuric.ports.find((p) => p.kind === 'liquid_out');
  assert.ok(liqOut && (liqOut.label || '').includes('硫酸'), `expected 硫酸 in inferred label, got ${liqOut?.label}`);
});

test('analyzePipeFlow computes linear direction, ignores dead-end stubs, detects closed loops and conflicts', () => {
  const defMap = getBlueprintDefMap(['base']);

  // Case 1: Linear pipe from liquid_pump (out at (1,1) when placed at (1,0)) -> liquid_vent (in at (5,1)) + dead-end stub at (3,2)
    const linearDoc = createBlankBlueprintDocument('linear-test', 10, 6);
  linearDoc.buildings.push(
    { uid: 'pump1', defId: 'liquid_pump', x: 0, y: 1, rotation: 0 }, // liquid_out at (1, 1)
    { uid: 'vent1', defId: 'liquid_vent', x: 5, y: 1, rotation: 0 }, // liquid_in at (5, 1)
  );
  // Pipe along y=1 from x=1..5, plus dead-end stub at (3,2)
  linearDoc.conduits.liquid['1,1'] = { variant: 'liquid_pipe', connections: DIR_E };
  linearDoc.conduits.liquid['2,1'] = { variant: 'liquid_pipe', connections: DIR_W | DIR_E };
  linearDoc.conduits.liquid['3,1'] = { variant: 'liquid_pipe', connections: DIR_W | DIR_E | DIR_S };
  linearDoc.conduits.liquid['3,2'] = { variant: 'liquid_pipe', connections: DIR_N };
  linearDoc.conduits.liquid['4,1'] = { variant: 'liquid_pipe', connections: DIR_W | DIR_E };
  linearDoc.conduits.liquid['5,1'] = { variant: 'liquid_pipe', connections: DIR_W };

  const linRes = analyzePipeFlow(linearDoc, defMap, 'liquid');
  assert.equal(linRes.loopCount, 0);
  assert.equal(linRes.conflictEdgeCount, 0);
  assert.equal(linRes.activeEdgeCount, 4, '4 main pipe segments should flow, dead-end stub excluded');
  assert.ok(
    linRes.edges.every((e) => e.fromY === 1 && e.toY === 1 && e.toX === e.fromX + 1 && e.status === 'flow'),
    'all linear edges should flow left-to-right from pump to vent',
  );

  // Case 2: Closed circulation loop driven by a liquid_bridge (in at (2,1), out at (4,1)) around a rectangle
  const loopDoc = createBlankBlueprintDocument('loop-test', 10, 6);
  loopDoc.buildings.push(
    { uid: 'br1', defId: 'liquid_bridge', x: 2, y: 1, rotation: 0 }, // in=(2,1), out=(4,1)
  );
  // Pipe path from (4,1) -> (4,2) -> (4,3) -> (3,3) -> (2,3) -> (2,2) -> (2,1)
  loopDoc.conduits.liquid['4,1'] = { variant: 'liquid_pipe', connections: DIR_S };
  loopDoc.conduits.liquid['4,2'] = { variant: 'liquid_pipe', connections: DIR_N | DIR_S };
  loopDoc.conduits.liquid['4,3'] = { variant: 'liquid_pipe', connections: DIR_N | DIR_W };
  loopDoc.conduits.liquid['3,3'] = { variant: 'liquid_pipe', connections: DIR_E | DIR_W };
  loopDoc.conduits.liquid['2,3'] = { variant: 'liquid_pipe', connections: DIR_E | DIR_N };
  loopDoc.conduits.liquid['2,2'] = { variant: 'liquid_pipe', connections: DIR_S | DIR_N };
  loopDoc.conduits.liquid['2,1'] = { variant: 'liquid_pipe', connections: DIR_S };

  const loopRes = analyzePipeFlow(loopDoc, defMap, 'liquid');
  assert.equal(loopRes.loopCount, 1, 'should detect 1 closed circulation loop');
  assert.equal(loopRes.conflictEdgeCount, 0);
  assert.ok(
    loopRes.edges.every((e) => e.status === 'loop'),
    'all pipe edges and bridge jump in the ring should be marked as loop',
  );
  assert.ok(loopRes.edges.some((e) => e.isBridgeJump && e.fromKey === '2,1' && e.toKey === '4,1'));

  // Case 3: Real Aquatuner+Steam Turbine preset (atst-4kw-pool) should detect active liquid flow & closed cooling loop
  const atstPreset = BLUEPRINT_PRESETS.find((p) => p.id === 'preset-atst-4kw-pool');
  assert.ok(atstPreset, 'preset-atst-4kw-pool preset should exist');
  const atstFlow = analyzePipeFlow(atstPreset.build(), defMap, 'liquid');
  assert.ok(atstFlow.activeEdgeCount > 0, 'atst-4kw-pool should have active liquid flow edges');
  assert.ok(atstFlow.loopCount >= 1, `atst-4kw-pool should detect closed cooling loop, got ${atstFlow.loopCount}`);

  // Case 4: Confused pipe Green1(1,1) --- White1(2,1) --- Green2(4,1) --- White2(5,1) -> middle segment conflicts
  const conflictDoc = createBlankBlueprintDocument('conflict-test', 10, 6);
  conflictDoc.buildings.push(
    { uid: 'p1', defId: 'liquid_pump', x: 0, y: 1, rotation: 0 }, // out at (1,1)
    { uid: 'v1', defId: 'liquid_vent', x: 2, y: 1, rotation: 0 }, // in at (2,1)
    { uid: 'p2', defId: 'liquid_pump', x: 3, y: 1, rotation: 0 }, // out at (4,1)
    { uid: 'v2', defId: 'liquid_vent', x: 5, y: 1, rotation: 0 }, // in at (5,1)
  );
  conflictDoc.conduits.liquid['1,1'] = { variant: 'liquid_pipe', connections: DIR_E };
  conflictDoc.conduits.liquid['2,1'] = { variant: 'liquid_pipe', connections: DIR_W | DIR_E };
  conflictDoc.conduits.liquid['3,1'] = { variant: 'liquid_pipe', connections: DIR_W | DIR_E };
  conflictDoc.conduits.liquid['4,1'] = { variant: 'liquid_pipe', connections: DIR_W | DIR_E };
  conflictDoc.conduits.liquid['5,1'] = { variant: 'liquid_pipe', connections: DIR_W };

  const confRes = analyzePipeFlow(conflictDoc, defMap, 'liquid');
  assert.ok(confRes.conflictEdgeCount >= 2, `should detect opposing-flow conflict on middle segments, got ${confRes.conflictEdgeCount}`);
});

test('Automation settings parser/formatter & canvas setpoint pill cover sensors, valves, gates, switches, and smart battery', () => {
  const defMap = getBlueprintDefMap(['base']);

  // 1. Threshold sensor (thermo_sensor)
  const thNote = formatAutomationSettingNote('thermo_sensor', { op: '>', value: 25 });
  assert.equal(thNote, '高于 25°C');
  assert.deepEqual(parseAutomationSetting('thermo_sensor', thNote), { op: '>', value: 25 });
  assert.equal(extractAutomationSetpointTag(defMap['thermo_sensor'], thNote), '>25°C');

  // 2. Gas valve / 节流器 (1g/s mechanical filter) & Liquid valve (2500g/s -> 2.5kg/s)
  assert.ok(getAutomationControlSpec('gas_valve'));
  assert.ok(getAutomationControlSpec('liquid_valve'));
  const gvNote = formatAutomationSettingNote('gas_valve', { value: 1 });
  assert.equal(gvNote, '限流 1g/s');
  assert.deepEqual(parseAutomationSetting('gas_valve', gvNote), { value: 1 });
  assert.equal(extractAutomationSetpointTag(defMap['gas_valve'], gvNote), '1g/s');

  const lvNote = formatAutomationSettingNote('liquid_valve', { value: 2500 });
  assert.equal(lvNote, '限流 2.5kg/s');
  assert.deepEqual(parseAutomationSetting('liquid_valve', lvNote), { value: 2500 });
  assert.equal(extractAutomationSetpointTag(defMap['liquid_valve'], lvNote), '2.5kg/s');

  // 3. Timer sensor
  const tmNote = formatAutomationSettingNote('timer_sensor', { greenDuration: 3, redDuration: 12, timerUnit: 's' });
  assert.equal(tmNote, '绿3s/红12s');
  assert.equal(extractAutomationSetpointTag(defMap['timer_sensor'], tmNote), '绿3s/红12s');

  // 4. Buffer gate
  const bfNote = formatAutomationSettingNote('buffer_gate', { value: 7.5 });
  assert.equal(bfNote, '缓冲 7.5s');
  assert.equal(extractAutomationSetpointTag(defMap['buffer_gate'], bfNote), '7.5s');

  // 5. Pipe element sensor & switch & smart battery
  const elNote = formatAutomationSettingNote('gas_pipe_element_sensor', { elementName: '氢气' });
  assert.equal(extractAutomationSetpointTag(defMap['gas_pipe_element_sensor'], elNote), '氢气');

  const swOff = formatAutomationSettingNote('logic_switch', { switchOn: false });
  assert.equal(extractAutomationSetpointTag(defMap['logic_switch'], swOff), '红·关');

  const batNote = formatAutomationSettingNote('smart_battery', { lowPct: 25, highPct: 85 });
  assert.deepEqual(parseAutomationSetting('smart_battery', batNote), { lowPct: 25, highPct: 85 });
  assert.equal(extractAutomationSetpointTag(defMap['smart_battery'], batNote), '25~85%');

  // 6. Meter valves, weight plate, unit conversion, quoted element, switch non-false-positive, and note-preserving merge
  const fullDefMap = getBlueprintDefMap(['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic']);
  const meterNote = formatAutomationSettingNote('liquid_limit_valve', { value: 300 });
  assert.equal(meterNote, '计量 300kg');
  assert.equal(extractAutomationSetpointTag(fullDefMap['liquid_limit_valve'], meterNote), '300kg');

  const solidMeter = formatAutomationSettingNote('solid_limit_valve', { value: 1 });
  assert.equal(extractAutomationSetpointTag(fullDefMap['solid_limit_valve'], solidMeter), '1单位');

  assert.deepEqual(parseAutomationSetting('atmo_sensor', '低于 2kg'), { op: '<', value: 2000 });
  assert.equal(
    extractAutomationSetpointTag(
      fullDefMap['liquid_pipe_element_sensor'],
      '元素传感器：选「咸乳」，断供经非门+15s过滤门启照料站',
    ),
    '咸乳',
  );
  assert.equal(extractAutomationSetpointTag(fullDefMap['logic_switch'], '控制维护门开关'), null);
  assert.equal(
    extractAutomationSetpointTag(fullDefMap['logic_switch'], '信号：红(关)（控制维护门开关）'),
    '红·关',
  );
  assert.equal(
    mergeAutomationSettingWithNote('liquid_pipe_temp_sensor', { op: '>', value: 20 }, '高于 18°C（清水防冻）'),
    '高于 20°C（清水防冻）',
  );
});

test('Blueprints Expanded (BlueprintsV2) SimHash, GZip+Base64, transforms, buildingData, notes, Mod skip/preserve', async () => {
  const fullDefMap = getBlueprintDefMap(['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic']);

  // 1. SDBMLower & SimHash aliases
  assert.equal(sdbmLower('IgneousRock'), -355957251);
  assert.equal(simHashToMaterialId(-355957251), 'igneous_rock');
  assert.equal(materialIdToSimHash('igneous_rock'), -355957251);
  assert.equal(simHashToMaterialId(sdbmLower('Cuprite')), 'copper_ore');
  assert.equal(simHashToMaterialId(sdbmLower('Cobaltite')), 'cobalt_ore');
  assert.equal(simHashToMaterialId(sdbmLower('Polypropylene')), 'plastic');
  assert.equal(simHashToMaterialId(sdbmLower('SuperInsulator')), 'insulation');
  assert.equal(simHashToMaterialId(sdbmLower('TempConductorSolid')), 'thermium');
  assert.equal(simHashToMaterialId(sdbmLower('WoodLog')), 'wood');

  // 2. UtilityConnections <-> DIR_* bitmask
  for (let m = 0; m < 16; m++) {
    assert.equal(webConnectionsToOniFlags(oniFlagsToWebConnections(m)), m);
  }
  assert.equal(oniFlagsToWebConnections(1), DIR_W);
  assert.equal(oniFlagsToWebConnections(2), DIR_E);
  assert.equal(oniFlagsToWebConnections(4), DIR_N);
  assert.equal(oniFlagsToWebConnections(8), DIR_S);

  // 3. Orientation round-trip including FlipV(6) <-> rot=180 + flippedX
  for (const o of [0, 1, 2, 3, 5, 6]) {
    const w = oniOrientationToWeb(o);
    assert.equal(webTransformToOniOrientation(w.rotation, w.flippedX), o);
  }

  // 4. Import sample with settings, conduits, text/element notes, and a 3rd-party Mod building
  const sampleV2 = {
    blueprintVersion: 3,
    friendlyname: '测试联动蓝图',
    userdesc: '验证双向转换',
    buildings: [
      { offset: { x: 0, y: 0 }, buildingdef: 'Tile', selected_elements: [sdbmLower('IgneousRock')] },
      { offset: { x: 1, y: 0 }, buildingdef: 'FarmTile', selected_elements: [sdbmLower('Dirt')], orientation: 6 },
      {
        offset: { x: 2, y: 0 },
        buildingdef: 'LiquidConditioner',
        selected_elements: [sdbmLower('Steel')],
        buildingData: [{ Key: 'Prioritizable', Value: { masterPrioritySetting: '{"priority_class":0,"priority_value":9}' } }],
      },
      {
        offset: { x: 0, y: 2 },
        buildingdef: 'LiquidConduitTemperatureSensor',
        selected_elements: [sdbmLower('Gold')],
        buildingData: [{ Key: 'IThresholdSwitch', Value: { Threshold: 298.15, ActivateAboveThreshold: true } }],
      },
      {
        offset: { x: 1, y: 2 },
        buildingdef: 'GasValve',
        selected_elements: [sdbmLower('Cuprite')],
        buildingData: [{ Key: 'Valve', Value: { DesiredFlow: 0.25 } }],
      },
      {
        offset: { x: 2, y: 2 },
        buildingdef: 'LogicTimerSensor',
        selected_elements: [sdbmLower('Gold')],
        buildingData: [{ Key: 'LogicTimerSensor', Value: { onDuration: 3, offDuration: 12, displayCyclesMode: false } }],
      },
      { offset: { x: 0, y: 0 }, buildingdef: 'LiquidConduit', selected_elements: [sdbmLower('IgneousRock')], flags: 6 }, // Right+Up
      { offset: { x: 1, y: 0 }, buildingdef: 'LiquidConduit', selected_elements: [sdbmLower('IgneousRock')], flags: 1 }, // Left
      { offset: { x: 3, y: 1 }, buildingdef: 'FakeThirdPartyModPipe', selected_elements: [sdbmLower('IgneousRock')] },
    ],
    digcommands: [{ x: 1, y: 1 }],
    worldNotes: [
      { x: 1, y: 1, type: 0 as const, title: '提示', text: '保持水门', tinthex: '22D3EEFF', symbol: 'note_warn' },
      { x: 2, y: 1, type: 1 as const, id: sdbmLower('Water'), mass: 300, temp: 293.15 },
    ],
  };

  // Default: SKIP 3rd-party Mod buildings
  const skippedImport = importFromBlueprintsV2(sampleV2, fullDefMap);
  assert.equal(skippedImport.report.skippedModBuildings.length, 1);
  assert.equal(skippedImport.report.skippedModBuildings[0].prefabId, 'FakeThirdPartyModPipe');
  assert.equal(skippedImport.report.preservedModBuildings.length, 0);
  assert.equal(skippedImport.doc.buildings.some((b) => b.modPrefabId === 'FakeThirdPartyModPipe'), false);
  assert.equal(skippedImport.report.matchedConduits, 2);
  assert.equal(skippedImport.report.importedDigCommands, 1);
  assert.equal(skippedImport.report.importedTextNotes, 1);
  assert.equal(skippedImport.report.importedElementNotes, 1);
  assert.equal(skippedImport.doc.notes?.[0].title, '提示');
  assert.equal(skippedImport.doc.notes?.[0].symbol, 'warn');
  const tempSensor = skippedImport.doc.buildings.find((b) => b.defId === 'liquid_pipe_temp_sensor');
  assert.equal(tempSensor?.note, '高于 25°C');
  const valve = skippedImport.doc.buildings.find((b) => b.defId === 'gas_valve');
  assert.equal(valve?.note, '限流 250g/s');
  const timer = skippedImport.doc.buildings.find((b) => b.defId === 'timer_sensor');
  assert.equal(timer?.note, '绿3s/红12s');
  assert.ok(Object.values(skippedImport.doc.liquids).some((l) => l.materialId === 'water' && l.massKg === 300));

  // Optional: PRESERVE Mod buildings & round-trip export
  const keptImport = importFromBlueprintsV2(sampleV2, fullDefMap, { preserveModBuildings: true });
  assert.equal(keptImport.report.preservedModBuildings.length, 1);
  const exported = exportToBlueprintsV2Json(keptImport.doc, fullDefMap);
  assert.equal(exported.blueprintVersion, 3);
  assert.ok(exported.buildings?.some((b) => b.buildingdef === 'FakeThirdPartyModPipe'));
  assert.ok(exported.worldNotes?.some((n) => n.type === 1 && n.id === sdbmLower('Water')));
  assert.ok(exported.worldNotes?.some((n) => n.type === 0 && n.symbol === 'note_warn' && n.title === '提示'));

  const reTemp = exported.buildings?.find((b) => b.buildingdef === 'LiquidConduitTemperatureSensor');
  const reThresh = reTemp?.buildingData?.find((kv) => kv.Key === 'IThresholdSwitch')?.Value as { Threshold?: number; ActivateAboveThreshold?: boolean };
  assert.equal(reThresh?.Threshold, 298.15);
  assert.equal(reThresh?.ActivateAboveThreshold, true);

  // 5. GZip + 4-byte LE length prefix + Base64 clipboard round-trip
  const rawJson = JSON.stringify(exported);
  const compressed = await compressBlueprintsV2String(rawJson);
  assert.equal(isBlueprintsV2Payload(compressed), true);
  const buf = Buffer.from(compressed, 'base64');
  assert.equal(buf.readUInt32LE(0), Buffer.byteLength(rawJson, 'utf8'));
  const decompressed = await decompressBlueprintsV2String(compressed);
  assert.equal(decompressed, rawJson);
  const parsedBack = await parseBlueprintsV2Payload(compressed);
  assert.equal(parsedBack.friendlyname, '测试联动蓝图');
});

test('Blueprint global material replacer, building list, region rotate 90 / vertical flip / forceReplace', () => {
  const fullDefMap = getBlueprintDefMap(['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic']);
  const matMap = {
    igneous_rock: { name: '火成岩' },
    ceramic: { name: '陶瓷' },
    iron_ore: { name: '铁矿' },
    gold_amalgam: { name: '金汞齐' },
  } as unknown as Record<string, import('../src/types/oni').MaterialItem>;

  const doc = createBlankBlueprintDocument('换材与变换测试', 16, 12);
  doc.buildings = [
    { uid: 't1', defId: 'tile', x: 2, y: 2, rotation: 0, materialId: 'igneous_rock' },
    { uid: 't2', defId: 'insulated_tile', x: 3, y: 2, rotation: 0, materialId: 'igneous_rock' },
    { uid: 'p1', defId: 'gas_pump', x: 4, y: 2, rotation: 0, materialId: 'iron_ore' },
  ];
  doc.conduits.liquid['2,3'] = { variant: 'insulated_liquid_pipe', materialId: 'igneous_rock', connections: DIR_E };
  doc.conduits.liquid['3,3'] = { variant: 'insulated_liquid_pipe', materialId: 'igneous_rock', connections: DIR_W };
  doc.backwalls['2,2'] = { defId: 'drywall', materialId: 'igneous_rock' };

  const usage = collectBlueprintMaterialUsage(doc, fullDefMap, matMap);
  assert.ok(usage.some((u) => u.materialId === 'igneous_rock' && u.buildingCount === 2 && u.conduitCount === 2 && u.backwallCount === 1));

  // Global replace igneous_rock -> ceramic across tiles, conduits, backwalls
  const swapped = replaceBlueprintMaterialGlobally(doc, fullDefMap, {
    fromMaterialId: 'igneous_rock',
    toMaterialId: 'ceramic',
  });
  assert.equal(swapped.replacedBuildings, 2);
  assert.equal(swapped.replacedConduits, 2);
  assert.equal(swapped.replacedBackwalls, 1);
  assert.equal(swapped.doc.buildings.find((b) => b.uid === 'p1')?.materialId, 'iron_ore');

  // Building list groups cleanly
  const list = collectBlueprintBuildingList(doc, fullDefMap);
  assert.equal(list.length, 3);

  // Region rotate 90° clockwise rotates conduit mask E -> S and swaps width/height
  const region = {
    width: 3,
    height: 2,
    buildings: [{ uid: 'rb1', defId: 'tile', x: 0, y: 0, rotation: 0 as const }],
    backwalls: {},
    liquids: {},
    gases: {},
    conduits: {
      liquid: { '0,0': { variant: 'liquid_pipe' as const, connections: DIR_E | DIR_S } },
      gas: {},
      power: {},
      automation: {},
      conveyor: {},
    },
    plants: [],
    critters: [],
  };
  const rot90 = rotateBlueprintRegion90(region, fullDefMap, true);
  assert.equal(rot90.region.width, 2);
  assert.equal(rot90.region.height, 3);
  assert.equal(rot90.region.conduits.liquid['1,0'].connections, DIR_S | DIR_W);

  // Vertical flip swaps N <-> S
  const flipV = mirrorBlueprintRegionVertical(
    {
      ...region,
      conduits: {
        ...region.conduits,
        liquid: { '0,0': { variant: 'liquid_pipe' as const, connections: DIR_N | DIR_E } },
      },
    },
    fullDefMap,
  );
  assert.equal(flipV.region.conduits.liquid['0,1'].connections, DIR_S | DIR_E);

  // forceReplace overwrites existing colliding tile at (2, 2)
  const pastedNormal = applyRegionPaste(doc, region, 2, 2, fullDefMap, (p) => `${p}-n`, { forceReplace: false });
  assert.equal(pastedNormal.skippedBuildings, 1);
  const pastedForce = applyRegionPaste(doc, region, 2, 2, fullDefMap, (p) => `${p}-f`, { forceReplace: true });
  assert.equal(pastedForce.skippedBuildings, 0);
  assert.equal(pastedForce.pastedBuildingUids.size, 1);
});

test('Auto-Sweeper reach matches ONI FastTestLineOfSightSolid (tiles/airflow/mesh/closed airlocks block, pneumatic & open doors pass)', () => {
  const defMap = getBlueprintDefMap(['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic']);
  const doc = createBlankBlueprintDocument('清扫器视线测试', 16, 12);
  doc.buildings = [
    // Solid wall column to the right at x=8
    { uid: 'w1', defId: 'tile', x: 8, y: 5, rotation: 0 },
    // Airflow tile below at (6,7) - also Grid.Solid in ONI!
    { uid: 'af1', defId: 'airflow_tile', x: 6, y: 7, rotation: 0 },
    // Mesh tile above at (6,3) - also Grid.Solid in ONI!
    { uid: 'ms1', defId: 'mesh_tile', x: 6, y: 3, rotation: 0 },
    // Pneumatic door at (4,4) (height 2 => (4,4),(4,5)) - NOT solid in ONI!
    { uid: 'pd1', defId: 'pneumatic_door', x: 4, y: 4, rotation: 0 },
    // Closed manual airlock at (3,5) - solid in ONI!
    { uid: 'ma1', defId: 'manual_airlock', x: 3, y: 4, rotation: 0 },
    // Open manual airlock at (10,2) - NOT solid when isOpen=true
    { uid: 'ma2', defId: 'manual_airlock', x: 6, y: 1, rotation: 0, isOpen: true },
  ];
  const solid = computeSweeperSolidCells(doc, defMap);
  assert.equal(solid.has('8,5'), true, 'tile is solid');
  assert.equal(solid.has('6,7'), true, 'airflow_tile is solid in ONI');
  assert.equal(solid.has('6,3'), true, 'mesh_tile is solid in ONI');
  assert.equal(solid.has('4,5'), false, 'pneumatic_door is NOT solid in ONI');
  assert.equal(solid.has('3,5'), true, 'closed manual_airlock is solid');
  assert.equal(solid.has('6,1'), false, 'open manual_airlock is NOT solid');

  // Sweeper center at (6, 5), radius 4 => 9x9 box [2..10] x [1..9]
  const reach = computeAutoSweeperReachCells(6, 5, 4, solid, { width: doc.width, height: doc.height });
  const has = (x: number, y: number) => reach.some((c) => c.x === x && c.y === y);

  // Target tile itself is reachable (BlockingTileVisible = true), cells behind it are blocked
  assert.equal(has(8, 5), true, 'Tile cell itself remains visible');
  assert.equal(has(9, 5), false, 'Cell behind solid tile (8,5) must be blocked');
  assert.equal(has(10, 5), false, 'Farther cell behind solid tile (8,5) must be blocked');

  // Airflow & mesh tiles block cells behind them
  assert.equal(has(6, 7), true, 'Airflow tile cell itself remains visible');
  assert.equal(has(6, 8), false, 'Cell behind airflow_tile must be blocked');
  assert.equal(has(6, 3), true, 'Mesh tile cell itself remains visible');
  assert.equal(has(6, 2), false, 'Cell behind mesh_tile must be blocked');

  // Pneumatic door lets sweeper reach through to (3,5) (the door itself), then closed airlock blocks (2,5)
  assert.equal(has(4, 5), true, 'Pneumatic door is reachable');
  assert.equal(has(3, 5), true, 'Cell through pneumatic door is reachable');
  assert.equal(has(2, 5), false, 'Cell behind closed manual_airlock must be blocked');

  // Unobstructed full open box has 81 cells
  const openBox = computeAutoSweeperReachCells(6, 5, 4, new Set(), { width: 16, height: 12 });
  assert.equal(openBox.length, 81);
});

test('Planter rules, 2-way plant sync, and BlueprintsV2 SingleEntityReceptacle round-trip', () => {
  const defMap = getBlueprintDefMap(['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic']);

  // 1) Vanilla ONI deposit tag & direction compatibility checks
  const mealwood = getSeedEntryBySeedId('BasicSingleHarvestPlantSeed')!;
  const waterweed = getSeedEntryBySeedId('SeaLettuceSeed')!;
  const pepper = getSeedEntryBySeedId('SpiceVineSeed')!;
  const dewDripper = getSeedEntryBySeedId('DewDripperPlantSeed')!;
  const clam = getSeedEntryBySeedId('ClamSeed')!;
  const starnacle = getSeedEntryBySeedId('PlanktonCoralSeed')!;
  const cactus = getSeedEntryBySeedId('CactusPlantSeed')!;

  assert.equal(isSeedNativelyCompatible('planter_box', 0, mealwood).ok, true);
  assert.equal(isSeedNativelyCompatible('planter_box', 0, waterweed).ok, false, 'PlanterBox rejects WaterSeed');
  assert.equal(isSeedNativelyCompatible('hydroponic_tile', 0, waterweed).ok, true);
  assert.equal(isSeedNativelyCompatible('farm_tile', 0, pepper).ok, false, 'Hanging SpiceVine requires 180° tile');
  assert.equal(isSeedNativelyCompatible('farm_tile', 180, pepper).ok, true);
  assert.equal(isSeedNativelyCompatible('farm_tile', 180, dewDripper).ok, true);
  assert.equal(isSeedNativelyCompatible('wide_farm_tile', 0, clam).ok, true);
  assert.equal(isSeedNativelyCompatible('wide_farm_tile', 0, mealwood).ok, false, 'WideFarmTile accepts only LargeSeed');
  assert.equal(isSeedNativelyCompatible('large_backwall_farm', 0, starnacle).ok, true);
  assert.equal(isSeedNativelyCompatible('flower_pot', 0, cactus).isTrick, false, 'FlowerVase natively accepts DecorSeed');
  assert.equal(isSeedNativelyCompatible('flower_pot', 0, mealwood).isTrick, true, 'CropSeed in FlowerVase flagged as trick');

  // 2) validatePlantPlacement honors new planter rules & hanging IDs
  const doc = createBlankBlueprintDocument('种植联动测试', 20, 14);
  doc.buildings = [
    { uid: 'pb1', defId: 'planter_box', x: 2, y: 6, rotation: 0 },
    { uid: 'ft1', defId: 'farm_tile', x: 5, y: 3, rotation: 180 },
    { uid: 'wf1', defId: 'wide_farm_tile', x: 8, y: 8, rotation: 0 },
    { uid: 'bf1', defId: 'large_backwall_farm', x: 13, y: 5, rotation: 0 },
    { uid: 'fv1', defId: 'flower_pot', x: 17, y: 6, rotation: 0 },
  ];

  // Planter box warns on WaterSeed
  const badWater = validatePlantPlacement(doc, 'plant_waterweed', 2, 5, false, false, defMap);
  assert.equal(badWater.ok, true);
  assert.ok(badWater.warnings.length > 0, 'WaterSeed on PlanterBox must warn');

  // Inverted farm_tile accepts hanging DewDripper cleanly
  const okHang = validatePlantPlacement(doc, 'plant_dewdripper', 5, 4, true, false, defMap);
  assert.equal(okHang.ok, true);
  assert.equal(okHang.warnings.length, 0);

  // WideFarmTile accepts LargeSeed (Clam) centered at (x+1, y-1) = (9,7)
  const okLarge = validatePlantPlacement(doc, 'plant_clampum', 9, 7, false, false, defMap);
  assert.equal(okLarge.ok, true);
  assert.equal(okLarge.warnings.length, 0);

  // LargeBackwallFarm accepts BackwallSeed (Starnacle) at bottom-left (x, y+1) = (13,6)
  const okBackwall = validatePlantPlacement(doc, 'plant_starnacle', 13, 6, false, false, defMap);
  assert.equal(okBackwall.ok, true);
  assert.equal(okBackwall.warnings.length, 0);

  // 3) applySeedToPlanterInDoc syncs doc.plants for crop seeds & keeps decor seeds on building only
  let nextDoc = applySeedToPlanterInDoc(doc, 'pb1', 'BasicSingleHarvestPlantSeed');
  nextDoc = applySeedToPlanterInDoc(nextDoc, 'ft1', 'SpiceVineSeed');
  nextDoc = applySeedToPlanterInDoc(nextDoc, 'wf1', 'ClamSeed');
  nextDoc = applySeedToPlanterInDoc(nextDoc, 'bf1', 'PlanktonCoralSeed');
  nextDoc = applySeedToPlanterInDoc(nextDoc, 'fv1', 'CactusPlantSeed', { autoReplacePlant: true });

  assert.equal(nextDoc.plants?.length, 4, '4 wiki crop plants synced, 1 decor-only seed excluded from doc.plants');
  const syncedPepper = nextDoc.plants!.find((p) => p.plantId === 'plant_pincha_pepper');
  assert.ok(syncedPepper && syncedPepper.x === 5 && syncedPepper.y === 4 && syncedPepper.hanging === true);
  assert.equal(findPlanterForPlant(nextDoc, syncedPepper!)?.uid, 'ft1');

  // 4) BlueprintsV2 export -> import round-trip preserves SingleEntityReceptacle + synced doc.plants
  const exported = exportToBlueprintsV2Json(nextDoc, defMap);
  const pbEntry = exported.buildings?.find((b) => b.buildingdef === 'PlanterBox');
  const pbSer = pbEntry?.buildingData?.find((d) => d.Key === 'SingleEntityReceptacle');
  assert.equal(pbSer?.Value.requestedEntityTag, 'BasicSingleHarvestPlantSeed');
  assert.equal(pbSer?.Value.requestedEntityAdditionalFilterTag, 'BasicSingleHarvestPlant_Original');

  const fvEntry = exported.buildings?.find((b) => b.buildingdef === 'FlowerVase');
  const fvSer = fvEntry?.buildingData?.find((d) => d.Key === 'SingleEntityReceptacle');
  assert.equal(fvSer?.Value.requestedEntityTag, 'CactusPlantSeed');
  assert.equal(fvSer?.Value.autoReplaceEntity, true);

  const reimported = importFromBlueprintsV2(exported, defMap);
  assert.equal(reimported.doc.plants?.length, 4, 'Reimport restores all 4 synced crop plants');
  assert.equal(
    reimported.doc.buildings.find((b) => b.defId === 'flower_pot')?.plantedSeedId,
    'CactusPlantSeed',
  );

  // 5) Clearing seed removes SingleEntityReceptacle on export
  const cleared = applySeedToPlanterInDoc(nextDoc, 'pb1', undefined);
  assert.equal(cleared.buildings.find((b) => b.uid === 'pb1')?.plantedSeedId, undefined);
  assert.equal(cleared.plants?.some((p) => p.plantId === 'plant_mealwood'), false);
  const exportedCleared = exportToBlueprintsV2Json(cleared, defMap);
  const pbCleared = exportedCleared.buildings?.find((b) => b.buildingdef === 'PlanterBox');
  assert.equal(pbCleared?.buildingData?.find((d) => d.Key === 'SingleEntityReceptacle'), undefined);

  // 6) getCompatibleSeedsForPlanter returns native-only by default and all when override enabled
  const nativeOnly = getCompatibleSeedsForPlanter('wide_farm_tile', 0, false);
  assert.equal(nativeOnly.length, 3, 'WideFarmTile natively has 3 LargeSeed plants');
  const allSeeds = getCompatibleSeedsForPlanter('wide_farm_tile', 0, true);
  assert.ok(allSeeds.length > 30);
});

test('collectConnectedConduitKeys traverses only actually connected NESW conduit edges', () => {
  let map = applyConduitPath({}, computeOrthogonalPath(0, 0, 3, 0), 'liquid_pipe', 'igneous_rock', 10, 10);
  // Parallel disconnected pipe right below at y=1
  map = applyConduitPath(map, computeOrthogonalPath(0, 1, 3, 1), 'liquid_pipe', 'granite', 10, 10);
  // Sever middle edge between (1,0) and (2,0)
  map = disconnectConduitEdge(map, 1, 0, 2, 0);

  const leftSeg = collectConnectedConduitKeys(map, cellKey(0, 0)).sort();
  assert.deepEqual(leftSeg, ['0,0', '1,0'], 'Disconnected segment and parallel pipe must not be included');
  const rightSeg = collectConnectedConduitKeys(map, cellKey(2, 0)).sort();
  assert.deepEqual(rightSeg, ['2,0', '3,0']);
  const bottomSeg = collectConnectedConduitKeys(map, cellKey(1, 1)).sort();
  assert.deepEqual(bottomSeg, ['0,1', '1,1', '2,1', '3,1']);
});

test('hitTestBuildingAt strictLayers ignores non-overlay tiles/machines so conduit overlays select pipes cleanly', () => {
  const defMap = getBlueprintDefMap(['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic']);
  const doc = createBlankBlueprintDocument('Strict Overlay Hit', 16, 12);
  doc.buildings.push(
    { uid: 'w1', defId: 'insulated_tile', x: 3, y: 5, rotation: 0 },
    { uid: 'm1', defId: 'thermo_aquatuner', x: 6, y: 4, rotation: 0 },
    { uid: 'br1', defId: 'liquid_bridge', x: 10, y: 5, rotation: 0 },
    { uid: 's1', defId: 'liquid_pipe_temp_sensor', x: 14, y: 5, rotation: 0 },
  );

  const liqLayers = CONDUIT_OVERLAY_BUILDING_LAYERS.liquid;
  // Non-strict (legacy) still falls back to hits[0]
  assert.equal(hitTestBuildingAt(doc, 3, 5, defMap, liqLayers)?.uid, 'w1');
  // Strict mode in liquid overlay ignores hidden insulated_tile & thermo_aquatuner
  assert.equal(hitTestBuildingAt(doc, 3, 5, defMap, liqLayers, true), null);
  assert.equal(hitTestBuildingAt(doc, 6, 4, defMap, liqLayers, true), null);
  // Strict mode still hits liquid bridges and liquid pipe sensors
  assert.equal(hitTestBuildingAt(doc, 10, 5, defMap, liqLayers, true)?.uid, 'br1');
  assert.equal(hitTestBuildingAt(doc, 14, 5, defMap, liqLayers, true)?.uid, 's1');
  // Gas overlay ignores liquid bridge
  assert.equal(hitTestBuildingAt(doc, 10, 5, defMap, CONDUIT_OVERLAY_BUILDING_LAYERS.gas, true), null);
});

test('IR real-frame blueprint sprite proportions & HPA_InBox 3x1 dimensions match decomp', () => {
  const irDefs = getBlueprintDefMap(['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic', 'industrial_rev']);
  const hpLoader = irDefs.ir_hp_conveyor_loader;
  assert.ok(hpLoader, 'ir_hp_conveyor_loader must exist when industrial_rev is enabled');
  assert.equal(hpLoader.width, 3, 'HPA_InBox real decomp width is 3');
  assert.equal(hpLoader.height, 1, 'HPA_InBox real decomp height is 1');
  assert.ok(hpLoader.ports.some((p) => p.kind === 'conveyor_out' && p.dx === 1 && p.dy === 0));
  assert.ok(hpLoader.ports.some((p) => p.kind === 'power_in' && p.dx === 1 && p.dy === 0));

  const sprites = bpAtlasMap.sprites as Record<string, number[]>;
  const ratioOf = (id: string) => {
    const s = sprites[id];
    assert.ok(s, `Missing bp-atlas sprite for ${id}`);
    return s[3] / s[4];
  };

  // Wall tanks must use clean real off frames (no tall floating UI arrow)
  assert.ok(ratioOf('ir_auto_wall_liquid_tank') > 2.1, 'WallLiquidTank sprite must be wide 3x1 body without floating arrow');
  assert.ok(ratioOf('ir_auto_wall_gas_tank') > 2.1, 'WallGasTank sprite must be wide 3x1 body without floating arrow');
  // 1x2 doors must have exact ~0.50 closed proportions (not square UI crops)
  for (const doorId of [
    'ir_auto_aio_facility_door',
    'ir_auto_aio_wooden_door',
    'ir_auto_glass_door_complex',
    'ir_auto_glass_door_simple',
  ]) {
    const r = ratioOf(doorId);
    assert.ok(r >= 0.45 && r <= 0.55, `${doorId} sprite ratio ${r.toFixed(2)} must match 1x2 door`);
  }
  // ir_auger_drill (Mining_MineralDrill, 4x5) must be tall portrait, not 13x8 Mk II auger_drill
  assert.ok(ratioOf('ir_auger_drill') < 0.9, 'ir_auger_drill must use 4x5 mineral_drill sprite, not wide 13x8 Mk II sprite');
  assert.ok(ratioOf('ir_laser_drill') > 1.2, 'ir_laser_drill must use wide 13x8 auger_drill sprite');

  // OilWellCap gains piped gas_out (2,2) & liquid_out (3,2) only when industrial_rev is enabled
  const vanillaDefs = getBlueprintDefMap(['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic']);
  const vanillaWell = vanillaDefs.oil_well;
  assert.ok(vanillaWell, 'oil_well must exist in vanilla');
  assert.equal(vanillaWell.ports.some((p) => p.kind === 'liquid_out'), false);
  assert.equal(vanillaWell.ports.some((p) => p.kind === 'gas_out'), false);
  const irWell = irDefs.oil_well;
  assert.ok(irWell, 'oil_well must exist with industrial_rev');
  assert.ok(irWell.ports.some((p) => p.kind === 'gas_out' && p.dx === 2 && p.dy === 2));
  assert.ok(irWell.ports.some((p) => p.kind === 'liquid_out' && p.dx === 3 && p.dy === 2));
  // Clean OilWellCap sprite (without rocky reservoir base) is wider than tall (~1.06)
  assert.ok(ratioOf('oil_well') >= 1.0 && ratioOf('oil_well') <= 1.2, 'oil_well sprite should match clean cap without black reservoir mound');

  // Decomp AddLogicPowerPort & explicit missing ports across vanilla + IR
  assert.ok(vanillaDefs.floor_lamp.ports.some((p) => p.kind === 'logic_in' && p.dx === 0 && p.dy === 1));
  assert.ok(vanillaDefs.ceiling_light.ports.some((p) => p.kind === 'logic_in' && p.dx === 0 && p.dy === 0));
  assert.ok(vanillaDefs.arcade_machine.ports.some((p) => p.kind === 'logic_in' && p.dx === 1 && p.dy === 2));
  assert.ok(vanillaDefs.espresso_machine.ports.some((p) => p.kind === 'logic_in' && p.dx === 1 && p.dy === 2));
  assert.ok(vanillaDefs.apothecary.ports.some((p) => p.kind === 'logic_in' && p.dx === 0 && p.dy === 2));
  assert.ok(vanillaDefs.logic_memory.ports.some((p) => p.kind === 'logic_in' && p.dx === 0 && p.dy === 1));
  assert.ok(vanillaDefs.logic_memory.ports.some((p) => p.kind === 'logic_out' && p.dx === 0 && p.dy === 0));
  assert.ok(vanillaDefs.logic_memory.ports.some((p) => p.kind === 'logic_reset' && p.dx === 1 && p.dy === 1));
  assert.ok(vanillaDefs.liquid_limit_valve.ports.some((p) => p.kind === 'logic_reset'));
  assert.equal(vanillaDefs.liquid_limit_valve.ports.some((p) => p.kind === 'logic_in'), false);
  assert.equal(vanillaDefs.refrigerator.ports.some((p) => p.kind === 'logic_in'), false);
  // IR explicit missing ports
  assert.ok(irDefs.ir_arc_furnace.ports.some((p) => p.kind === 'liquid_in' && p.dx === 1 && p.dy === 1));
  assert.ok(irDefs.ir_arc_furnace.ports.some((p) => p.kind === 'liquid_out' && p.dx === 1 && p.dy === 2));
  assert.ok(irDefs.ir_adv_metal_refinery.ports.some((p) => p.kind === 'liquid_in' && p.dx === 0 && p.dy === 3));
  assert.ok(irDefs.ir_cryo_freezer.ports.some((p) => p.kind === 'conveyor_in' && p.dx === 0 && p.dy === 1));
  assert.ok(irDefs.ir_abwr_reactor.ports.some((p) => p.kind === 'power_in' && p.dx === 3 && p.dy === 10));
  assert.ok(irDefs.ir_auto_wall_liquid_tank.ports.some((p) => p.kind === 'logic_out' && p.dx === 1 && p.dy === 0));
  assert.ok(irDefs.ir_auto_aio_wooden_door.ports.some((p) => p.kind === 'logic_in' && p.dx === 0 && p.dy === 1));

  // BlueprintsV2 export must map legacy IR aliases back to real DLL prefab IDs
  const irDoc = createBlankBlueprintDocument('IR Export Alias Test', 20, 14);
  irDoc.buildings = [
    { uid: 'sw1', defId: 'ir_sour_water_stripper', x: 2, y: 2, rotation: 0 },
    { uid: 'pr1', defId: 'ir_propane_reformer', x: 9, y: 2, rotation: 0 },
    { uid: 'sr1', defId: 'ir_syngas_reformer', x: 14, y: 2, rotation: 0 },
  ];
  const irExported = exportToBlueprintsV2Json(irDoc, irDefs);
  const exportedIds = (irExported.buildings || []).map((b) => b.buildingdef);
  assert.ok(exportedIds.includes('Chemical_SourWaterStripper'), 'Must export real DLL ID Chemical_SourWaterStripper');
  assert.ok(exportedIds.includes('Chemical_PropaneReformer'), 'Must export real DLL ID Chemical_PropaneReformer');
  assert.ok(exportedIds.includes('Chemical_SyngasRefinery'), 'Must export real DLL ID Chemical_SyngasRefinery');
  assert.equal(exportedIds.includes('SourWaterStripper'), false);
  const irReimported = importFromBlueprintsV2(irExported, irDefs);
  assert.equal(irReimported.doc.buildings.length, 3, 'All 3 IR buildings must round-trip cleanly');
});

test('Blueprint geysers (decomp spout offsets, atlas sprites, BOM isolation, instance binding) and Conveyor Loader TreeFilterable/Automatable BlueprintsV2 sync', async () => {
  const fullDlcs: DlcId[] = ['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic'];
  const defMap = getBlueprintDefMap(fullDlcs);
  const bpAtlas = bpAtlasMap as unknown as {
    sprites: Record<string, [number, number, number, number, number]>;
  };

  // 1. All 30 vanilla/DLC geysers + oil_well_deposit exist with verified sizes, spout offsets, materialCategory:'none', and real sprites
  assert.ok(defMap.geyser_cool_steam_vent, 'cool_steam_vent must be in blueprint catalog');
  assert.equal(defMap.geyser_cool_steam_vent.width, 2);
  assert.equal(defMap.geyser_cool_steam_vent.height, 4);
  assert.deepEqual(defMap.geyser_cool_steam_vent.eruptionOffset, { dx: 0, dy: 2 });
  assert.equal(defMap.geyser_cool_steam_vent.eruptionMaxPressureKg, 5);
  assert.equal(defMap.geyser_cool_steam_vent.materialCategory, 'none');
  assert.ok(bpAtlas.sprites.geyser_cool_steam_vent, 'geyser_cool_steam_vent sprite must be packed');

  assert.equal(defMap.geyser_water_geyser.width, 4);
  assert.equal(defMap.geyser_water_geyser.height, 2);
  assert.deepEqual(defMap.geyser_water_geyser.eruptionOffset, { dx: 1, dy: 0 });
  assert.equal(defMap.geyser_water_geyser.eruptionMaxPressureKg, 500);
  assert.ok(bpAtlas.sprites.geyser_water_geyser, 'geyser_water_geyser sprite must be packed');

  assert.equal(defMap.geyser_iron_volcano.width, 3);
  assert.equal(defMap.geyser_iron_volcano.height, 3);
  assert.deepEqual(defMap.geyser_iron_volcano.eruptionOffset, { dx: 1, dy: 1 });
  assert.equal(defMap.geyser_iron_volcano.eruptionMaxPressureKg, 150);
  assert.ok(bpAtlas.sprites.geyser_iron_volcano, 'geyser_iron_volcano sprite must be packed');

  assert.equal(defMap.geyser_co2_geyser.eruptionMaxPressureKg, 50);
  assert.equal(defMap.geyser_leaky_oil_fissure.eruptionMaxPressureKg, 50);
  assert.equal(defMap.geyser_thermal_gas_fissure.width, 4);
  assert.equal(defMap.geyser_thermal_gas_fissure.height, 4);
  assert.deepEqual(defMap.geyser_thermal_gas_fissure.eruptionOffset, { dx: 2, dy: 1 });
  assert.equal(defMap.geyser_tidal_spring.width, 3);
  assert.equal(defMap.geyser_tidal_spring.height, 2);
  assert.deepEqual(defMap.geyser_tidal_spring.eruptionOffset, { dx: 1, dy: 0 });
  assert.equal(defMap.oil_well_deposit.materialCategory, 'none');
  assert.ok(bpAtlas.sprites.oil_well_deposit, 'oil_well_deposit sprite must be packed');

  // 2. Geyser binding propagates measured rate/geotuner to workbench analysis & sync; BOM excludes natural POIs
  const customIron = {
    instanceId: 'custom-iron-1',
    geyserId: 'iron_volcano',
    customLabel: '主基地铁火山',
    count: 1,
    eruptionRateGs: 12000,
    eruptionDurationSec: 30,
    eruptionPeriodSec: 600,
    activeCycles: 80,
    totalPeriodCycles: 120,
    geotunerCount: 2,
  };
  const doc = createBlankBlueprintDocument('火山装载测试', 20, 14);
  doc.buildings = [
    {
      uid: 'g1',
      defId: 'geyser_iron_volcano',
      x: 4,
      y: 4,
      rotation: 0,
      boundGeyserInstanceId: 'custom-iron-1',
    },
    {
      uid: 'ld1',
      defId: 'conveyor_loader',
      x: 2,
      y: 4,
      rotation: 270,
      materialId: 'steel',
      storageFilterTags: ['Iron', 'Copper', 'HatchEgg'],
      automationOnly: false,
      onlyFetchMarkedItems: true,
    },
    {
      uid: 'sb1',
      defId: 'storage_bin',
      x: 1,
      y: 4,
      rotation: 0,
      materialId: 'igneous_rock',
      storageFilterTags: ['Dirt'],
      automationOnly: false, // should NOT emit Automatable for StorageLocker
      onlyFetchMarkedItems: true,
    },
  ];

  const syncRes = analyzeBlueprintWithWorkbench(doc, fullDlcs, null, 'expected', [customIron]);
  assert.equal(syncRes.geyserCount, 1);
  assert.equal(syncRes.syntheticModule.geysers[0].instanceId, 'custom-iron-1');
  assert.equal(syncRes.syntheticModule.geysers[0].eruptionRateGs, 12000);
  assert.equal(syncRes.syntheticModule.geysers[0].geotunerCount, 2);
  // Natural geyser contributes zero BOM mass
  assert.equal(syncRes.bomRows.some((r) => r.name.includes('铁火山')), false);

  // 3. TreeFilterable + Automatable + SweepOnly component capability & serialization contract
  assert.equal(hasAutomatableComponent('conveyor_loader'), true);
  assert.equal(hasAutomatableComponent('ir_hp_conveyor_loader'), true);
  assert.equal(hasAutomatableComponent('storage_bin'), false);
  assert.equal(hasAutomatableComponent('smart_storage_bin'), false);
  assert.equal(hasAutomatableComponent('auto_dispenser'), false);
  assert.equal(supportsSweepOnlyToggle('conveyor_loader'), true);
  assert.equal(supportsSweepOnlyToggle('ir_hp_conveyor_loader'), true);
  assert.equal(supportsSweepOnlyToggle('storage_bin'), true);

  const rawSerialized = serializeTreeFilterableTags(['Copper', 'Iron', 'Copper']);
  assert.equal(
    rawSerialized,
    '[{"Name":"Copper","IsValid":true},{"Name":"Iron","IsValid":true}]',
  );
  assert.deepEqual(parseTreeFilterableTags(rawSerialized), ['Copper', 'Iron']);
  assert.equal(formatStorageFilterBadge(['Iron', 'Copper'], false), '精炼铁/精炼铜·人工');

  // 4. BlueprintsV2 export -> import round-trip + geyser locating TextNote
  const exported = exportToBlueprintsV2Json(doc, defMap, { includeGeyserNotes: true });
  // Natural geyser itself must NOT be in buildings[]
  assert.equal(
    (exported.buildings || []).some((b) => b.buildingdef === 'GeyserGeneric_molten_iron'),
    false,
  );
  // Locating TextNote must sit at exact spout cell (x=4+1=5, y=4+1=5 -> normalized ONI coords)
  assert.ok(
    (exported.worldNotes || []).some(
      (n) => n.type === 0 && n.title === '铁火山' && n.text?.includes('150kg'),
    ),
    'Export should emit a locating TextNote with overpressure hint at the iron volcano spout',
  );
  const expLoader = (exported.buildings || []).find((b) => b.buildingdef === 'SolidConduitInbox');
  assert.ok(expLoader, 'conveyor_loader must export as SolidConduitInbox');
  const expTf = expLoader.buildingData?.find((kv) => kv.Key === 'TreeFilterable')?.Value;
  assert.ok(expTf, 'TreeFilterable must be present in exported loader buildingData');
  assert.equal(typeof expTf.acceptedTagSet, 'string', 'acceptedTagSet MUST be double-serialized JSON string');
  assert.deepEqual(JSON.parse(String(expTf.acceptedTagSet)), [
    { Name: 'Iron', IsValid: true },
    { Name: 'Copper', IsValid: true },
    { Name: 'HatchEgg', IsValid: true },
  ]);
  const expAuto = expLoader.buildingData?.find((kv) => kv.Key === 'Automatable')?.Value;
  assert.equal(expAuto?.automationOnly, false);
  assert.equal(expTf.onlyFetchMarkedItems, true, 'SolidConduitInbox supports onlyFetchMarkedItems');

  const expBin = (exported.buildings || []).find((b) => b.buildingdef === 'StorageLocker');
  const expBinTf = expBin?.buildingData?.find((kv) => kv.Key === 'TreeFilterable')?.Value;
  assert.equal(expBinTf?.onlyFetchMarkedItems, true);
  assert.equal(
    expBin?.buildingData?.find((kv) => kv.Key === 'Automatable'),
    undefined,
    'StorageLocker has no Automatable component in ONI source',
  );

  // Re-import back into Web restores tags, manual flag, and sweep-only flag
  const reimported = importFromBlueprintsV2(exported, defMap);
  const impLoader = reimported.doc.buildings.find((b) => b.defId === 'conveyor_loader');
  assert.deepEqual(impLoader?.storageFilterTags, ['Iron', 'Copper', 'HatchEgg']);
  assert.equal(impLoader?.automationOnly, false);
  assert.equal(impLoader?.onlyFetchMarkedItems, true);
  const impBin = reimported.doc.buildings.find((b) => b.defId === 'storage_bin');
  assert.deepEqual(impBin?.storageFilterTags, ['Dirt']);
  assert.equal(impBin?.onlyFetchMarkedItems, true);
  assert.equal(impBin?.automationOnly, undefined);

  // 5. Disabling includeGeyserNotes omits the locating TextNote
  const exportedNoGeyserNote = exportToBlueprintsV2Json(doc, defMap, { includeGeyserNotes: false });
  assert.equal(
    (exportedNoGeyserNote.worldNotes || []).some((n) => n.type === 0 && n.title === '铁火山'),
    false,
  );

  // 6. Clearing filters removes TreeFilterable on export & share-code sanitize preserves fields
  const clearedDoc = {
    ...doc,
    buildings: doc.buildings.map((b) =>
      b.uid === 'ld1'
        ? {
            ...b,
            storageFilterTags: undefined,
            automationOnly: undefined,
            onlyFetchMarkedItems: undefined,
          }
        : b,
    ),
  };
  const expCleared = exportToBlueprintsV2Json(clearedDoc, defMap);
  const expClearedLoader = (expCleared.buildings || []).find(
    (b) => b.buildingdef === 'SolidConduitInbox',
  );
  assert.equal(
    expClearedLoader?.buildingData?.find((kv) => kv.Key === 'TreeFilterable'),
    undefined,
  );
  assert.equal(
    expClearedLoader?.buildingData?.find((kv) => kv.Key === 'Automatable'),
    undefined,
  );

  const sanitized = sanitizeBlueprintDocument(doc);
  assert.equal(sanitized?.buildings[0].boundGeyserInstanceId, 'custom-iron-1');
  assert.deepEqual(sanitized?.buildings[1].storageFilterTags, ['Iron', 'Copper', 'HatchEgg']);
  assert.equal(sanitized?.buildings[1].automationOnly, false);
  assert.equal(sanitized?.buildings[1].onlyFetchMarkedItems, true);
  assert.equal(sanitized?.buildings[2].onlyFetchMarkedItems, true);

  // 7. Generic metal_volcano checklist pool must NOT double-count across distinct metal volcano species
  const multiVolcMod = createBlankCustomModule('industrial', '双金属火山模块');
  multiVolcMod.geysers = [
    createDefaultGeyserInstance('copper_volcano'),
    createDefaultGeyserInstance('iron_volcano'),
  ];
  const singleGenericDoc = createBlankBlueprintDocument('单通用火山', 12, 10);
  singleGenericDoc.buildings = [{ uid: 'mv1', defId: 'metal_volcano', x: 3, y: 3, rotation: 0 }];
  const volcChecklist = buildPendingChecklistFromModule(singleGenericDoc, multiVolcMod, fullDlcs);
  const totalVolcPlaced = volcChecklist
    .filter((i) => i.kind === 'geyser')
    .reduce((s, i) => s + i.placedCount, 0);
  const totalVolcRemaining = volcChecklist
    .filter((i) => i.kind === 'geyser')
    .reduce((s, i) => s + i.remainingCount, 0);
  assert.equal(totalVolcPlaced, 1, '1 generic metal_volcano must only credit 1 total slot');
  assert.equal(totalVolcRemaining, 1, 'second metal volcano must remain pending');
});

test('blueprint multi-slot materials, recipe queue weights, copySettings, and sanitize round-trip', () => {
  const fullDlcs: DlcId[] = ['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic'];
  const defMap = getBlueprintDefMap(fullDlcs);
  const bMap = getActiveBuildingMap(fullDlcs);

  // 1. Multi-slot material editing (secondary slot) + BOM + global replacement + BlueprintsV2 export/import
  const sensorDef = defMap['liquid_pipe_germ_sensor'] || Object.values(defMap).find(
    (d) => resolveBuildingConstruction(d).constructionSlots.length >= 2 &&
      getSelectableMaterialsForCategory(resolveBuildingConstruction(d).constructionSlots[1].category, fullDlcs).length >= 2,
  );
  assert.ok(sensorDef, 'must find a building with selectable secondary construction material slot');
  const slots = resolveBuildingConstruction(sensorDef).constructionSlots;
  assert.ok(slots.length >= 2);
  const slot1Opts = getSelectableMaterialsForCategory(slots[1].category, fullDlcs, slots[1].defaultMaterialId);
  const altSlot1Mat = slot1Opts.find((id) => id !== slots[1].defaultMaterialId) || slot1Opts[0];

  const doc = createBlankBlueprintDocument('多材质与配方队列测试', 12, 12);
  const patchedMat = patchBuildingSlotMaterial({}, slots, 1, altSlot1Mat);
  const kilnDef = defMap['kiln'];
  assert.ok(kilnDef);
  doc.buildings = [
    {
      uid: 'm1',
      defId: sensorDef.id,
      x: 2,
      y: 2,
      rotation: 0,
      ...patchedMat,
    },
    {
      uid: 'm2',
      defId: sensorDef.id,
      x: 5,
      y: 2,
      rotation: 0,
    },
    {
      uid: 'k1',
      defId: 'kiln',
      catalogBuildingId: 'kiln_carbon',
      recipeQueue: [
        { id: 'q1', catalogBuildingId: 'kiln_carbon', mode: 'forever', count: 1, enabled: true },
        { id: 'q2', catalogBuildingId: 'kiln_ceramic', mode: 'forever', count: 1, enabled: true },
      ],
      x: 2,
      y: 6,
      rotation: 0,
      materialId: 'steel',
    },
    {
      uid: 'k2',
      defId: 'kiln',
      catalogBuildingId: 'kiln_carbon',
      x: 6,
      y: 6,
      rotation: 0,
      materialId: 'iron_ore',
    },
  ];

  // Secondary material must appear in resolved effective material and BOM
  assert.equal(resolveEffectiveSlotMaterialId(doc.buildings[0], 1, slots[1]), altSlot1Mat);
  const bom = computeBlueprintBom(doc, fullDlcs);
  assert.ok(
    bom.some((r) => r.materialId === altSlot1Mat && r.massKg >= slots[1].massKg),
    `BOM must count custom secondary slot material ${altSlot1Mat}`,
  );

  // BlueprintsV2 export & import must preserve custom secondary slot material
  const v2 = exportToBlueprintsV2Json(doc, defMap);
  const reimported = importFromBlueprintsV2(v2, defMap);
  const reM1 = reimported.doc.buildings.find((b) => b.defId === sensorDef.id && b.x === doc.buildings[0].x);
  if (reM1 && slots[1].defaultMaterialId !== altSlot1Mat) {
    assert.equal(resolveEffectiveSlotMaterialId(reM1, 1, slots[1]), altSlot1Mat);
  }

  // Global material replacer must support secondary slot replacement
  const altSlot1Replacement = slot1Opts.find((id) => id !== altSlot1Mat);
  if (altSlot1Replacement) {
    const repRes = replaceBlueprintMaterialGlobally(doc, defMap, {
      fromMaterialId: altSlot1Mat,
      toMaterialId: altSlot1Replacement,
      includeConduits: false,
      includeBackwalls: false,
    });
    assert.ok(repRes.replacedBuildings >= 1);
    assert.equal(resolveEffectiveSlotMaterialId(repRes.doc.buildings[0], 1, slots[1]), altSlot1Replacement);
  }

  // 2. Multi-recipe queue weights (forever equal share & count proportional share)
  const foreverWeights = computeRecipeQueueWeights(doc.buildings[2].recipeQueue, bMap);
  assert.equal(foreverWeights.length, 2);
  assert.ok(Math.abs(foreverWeights[0].share - 0.5) < 1e-6);
  assert.ok(Math.abs(foreverWeights[1].share - 0.5) < 1e-6);

  const countWeights = computeRecipeQueueWeights(
    [
      { id: 'c1', catalogBuildingId: 'kiln_carbon', mode: 'count', count: 3, enabled: true },
      { id: 'c2', catalogBuildingId: 'kiln_ceramic', mode: 'count', count: 1, enabled: true },
    ],
    bMap,
  );
  assert.ok(Math.abs(countWeights[0].share - 0.75) < 1e-6);
  assert.ok(Math.abs(countWeights[1].share - 0.25) < 1e-6);

  // Workbench extraction must emit concurrent extraRecipes for queued kiln
  const extracted = extractWorkbenchEntitiesFromBlueprint(doc, fullDlcs);
  const kilnEntry = extracted.buildings.find(
    (e) => e.buildingId === 'kiln_carbon' || e.buildingId === 'kiln_ceramic',
  );
  assert.ok(kilnEntry, 'extracted kiln entry must exist');
  assert.equal(kilnEntry.count, 2);
  assert.ok(kilnEntry.extraRecipes && kilnEntry.extraRecipes.length >= 1, 'must carry concurrent recipe slot');

  // 3. Copy Settings (same-def copies materials + recipeQueue; cross-def copies compatible materials)
  const kilnScope = createDefaultCopyScope(doc.buildings[2], kilnDef);
  assert.equal(kilnScope.materials, true);
  assert.equal(kilnScope.recipes, true);
  const sameCopy = computeCopySettingsPatch(doc.buildings[2], doc.buildings[3], defMap, kilnScope);
  assert.equal(sameCopy.applied, true);
  assert.equal(sameCopy.patch.materialId, 'steel');
  assert.equal(sameCopy.patch.recipeQueue?.length, 2);
  assert.notEqual(sameCopy.patch.recipeQueue?.[0].id, doc.buildings[2].recipeQueue?.[0].id);

  // Multi-slot copy settings preserves secondary material
  const sensorScope = createDefaultCopyScope(doc.buildings[0], sensorDef);
  const sensorCopy = computeCopySettingsPatch(doc.buildings[0], doc.buildings[1], defMap, sensorScope);
  assert.equal(sensorCopy.applied, true);
  assert.equal(sensorCopy.patch.materialIds?.[1], altSlot1Mat);

  // 4. sanitizeBlueprintDocument preserves materialIds & recipeQueue
  const sanitized = sanitizeBlueprintDocument(doc);
  assert.equal(sanitized?.buildings[0].materialIds?.[1], altSlot1Mat);
  assert.equal(sanitized?.buildings[2].recipeQueue?.length, 2);
  assert.equal(sanitized?.buildings[2].recipeQueue?.[1].catalogBuildingId, 'kiln_ceramic');
});

test('blueprint rocket analyzer enforces vanilla Spaced Out! height limits, ordering, and missing-module diagnostics', () => {
  const fullDlcs: DlcId[] = ['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic'];
  const defMap = getBlueprintDefMap(fullDlcs);

  // Decomp-verified engine height caps & fuel/oxidizer requirements
  assert.equal(ROCKET_ENGINE_SPECS.co2_engine.maxHeight, 10);
  assert.equal(ROCKET_ENGINE_SPECS.sugar_engine.maxHeight, 16);
  assert.equal(ROCKET_ENGINE_SPECS.sugar_engine.requireOxidizer, true);
  assert.equal(ROCKET_ENGINE_SPECS.kerosene_engine_cluster_small.maxHeight, 20);
  assert.equal(ROCKET_ENGINE_SPECS.hep_engine.maxHeight, 20);
  assert.equal(ROCKET_ENGINE_SPECS.steam_engine_cluster.maxHeight, 25);
  assert.equal(ROCKET_ENGINE_SPECS.hydrogen_engine_cluster.maxHeight, 35);
  assert.equal(ROCKET_ENGINE_SPECS.hydrogen_engine_cluster.hasInternalFuelTank, false);
  assert.equal(ROCKET_ENGINE_SPECS.hydrogen_engine_cluster.requireOxidizer, true);

  // Empty launch pad should emit zero issues
  const doc = createBlankBlueprintDocument('Rocket Test', 30, 45);
  doc.buildings.push({ uid: 'pad', defId: 'launch_pad', x: 10, y: 42, rotation: 0 });
  assert.equal(analyzeBlueprintRockets(doc, defMap).rockets.length, 0);

  // CO2 engine alone -> missing command & nosecone (not missing fuel/oxidizer)
  doc.buildings.push({ uid: 'eng', defId: 'co2_engine', x: 12, y: 40, rotation: 0 });
  let res = analyzeBlueprintRockets(doc, defMap);
  assert.equal(res.rockets.length, 1);
  assert.deepEqual(
    res.rockets[0].issues.map((i) => i.code).sort(),
    ['missing_command', 'missing_nosecone'],
  );

  // Add habitat_module_small (serves as both command AND nosecone) -> rocket valid (5/10)
  doc.buildings.push({ uid: 'hab', defId: 'habitat_module_small', x: 12, y: 37, rotation: 0 });
  res = analyzeBlueprintRockets(doc, defMap);
  assert.equal(res.rockets[0].isValid, true);
  assert.equal(res.rockets[0].totalHeight, 5);
  assert.equal(res.rockets[0].maxHeight, 10);

  // Stacking on top of habitat_module_small (nosecone) must warn
  const onNose = validateBuildingPlacement(doc, defMap.battery_module, 12, 35, 0, false, defMap);
  assert.ok(onNose.warnings.some((w) => w.includes('顶部无挂点')));

  // Exceeding CO2Engine 10-tile height limit must warn during placement
  const tallDoc = createBlankBlueprintDocument('Tall CO2', 30, 45);
  tallDoc.buildings.push(
    { uid: 'pad', defId: 'launch_pad', x: 10, y: 42, rotation: 0 },
    { uid: 'eng', defId: 'co2_engine', x: 12, y: 40, rotation: 0 }, // 2
    { uid: 'b1', defId: 'solid_cargo_bay_small', x: 12, y: 37, rotation: 0 }, // +3 = 5
    { uid: 'b2', defId: 'solid_cargo_bay_small', x: 12, y: 34, rotation: 0 }, // +3 = 8
  );
  const okTen = validateBuildingPlacement(tallDoc, defMap.battery_module, 12, 32, 0, false, defMap);
  assert.equal(okTen.warnings.length, 0, 'Total height 10/10 on CO2Engine should pass');
  const overLimit = validateBuildingPlacement(tallDoc, defMap.habitat_module_small, 12, 31, 0, false, defMap);
  assert.ok(overLimit.warnings.some((w) => w.includes('11/10')), 'Total height 11/10 on CO2Engine must warn');

  // Second engine in same stack must warn
  const secondEng = validateBuildingPlacement(tallDoc, defMap.sugar_engine, 12, 31, 0, false, defMap);
  assert.ok(secondEng.warnings.some((w) => w.includes('1 个主引擎')));

  // Hydrogen engine stack missing fuel tank + oxidizer tank + command + nosecone
  const hDoc = createBlankBlueprintDocument('H2 Rocket', 30, 45);
  hDoc.buildings.push(
    { uid: 'pad', defId: 'launch_pad', x: 10, y: 42, rotation: 0 },
    { uid: 'h2', defId: 'hydrogen_engine_cluster', x: 10, y: 37, rotation: 0 },
  );
  let hRes = analyzeBlueprintRockets(hDoc, defMap);
  assert.deepEqual(
    hRes.rockets[0].issues.map((i) => i.code).sort(),
    ['missing_command', 'missing_fuel_tank', 'missing_nosecone', 'missing_oxidizer_tank'],
  );
  // Complete the H2 rocket -> valid (5+5+2+4+2 = 18/35)
  hDoc.buildings.push(
    { uid: 'fuel', defId: 'liquid_fuel_tank_cluster', x: 11, y: 32, rotation: 0 },
    { uid: 'ox', defId: 'oxidizer_tank_liquid_cluster', x: 11, y: 30, rotation: 0 },
    { uid: 'hab', defId: 'habitat_module_medium', x: 11, y: 26, rotation: 0 },
    { uid: 'nose', defId: 'nosecone_basic', x: 11, y: 24, rotation: 0 },
  );
  hRes = analyzeBlueprintRockets(hDoc, defMap);
  assert.equal(hRes.rockets[0].isValid, true);
  assert.equal(hRes.rockets[0].totalHeight, 18);
  assert.equal(hRes.rockets[0].maxHeight, 35);

  // Floating rocket without launch pad flags missing_launch_pad warning
  const floatDoc = createBlankBlueprintDocument('Float Rocket', 20, 30);
  floatDoc.buildings.push(
    { uid: 'eng', defId: 'co2_engine', x: 8, y: 20, rotation: 0 },
    { uid: 'hab', defId: 'habitat_module_small', x: 8, y: 17, rotation: 0 },
  );
  const fRes = analyzeBlueprintRockets(floatDoc, defMap);
  assert.deepEqual(fRes.rockets[0].issues.map((i) => i.code), ['missing_launch_pad']);

  // Aquatic/Prehistoric missing buildable materials & bonus modifiers (verified from solid.yaml + LegacyModMain.cs)
  assert.ok(getSelectableMaterialsForCategory('glass', fullDlcs).includes('pearl'));
  assert.ok(getSelectableMaterialsForCategory('glass', fullDlcs).includes('amber'));
  assert.ok(getSelectableMaterialsForCategory('raw_mineral', fullDlcs).includes('coquina'));
  assert.ok(getSelectableMaterialsForCategory('metal_ore', fullDlcs).includes('iridium'));
  assert.equal(getMaterialBuildBonusInfo('pearl', fullDlcs)?.decorPct, 50);
  assert.equal(getMaterialBuildBonusInfo('diamond', fullDlcs)?.decorPct, 100);
  assert.equal(getMaterialBuildBonusInfo('diamond', fullDlcs)?.overheatModC, 200);
  assert.equal(getMaterialBuildBonusInfo('lead', fullDlcs)?.overheatModC, -20);

  // Rocket category split & vanilla PLANORDER order
  assert.equal(defMap.launch_pad.category, 'rocketry');
  assert.equal(defMap.gantry.category, 'rocketry');
  assert.equal(defMap.hydrogen_engine_cluster.category, 'rocket_modules');
  assert.equal(defMap.steam_engine_base.category, 'rocket_modules');
  assert.ok(BLUEPRINT_CATEGORY_META.some((c) => c.id === 'rocket_modules'));
  assert.ok(VANILLA_PLANORDER_INDEX.CO2Engine < VANILLA_PLANORDER_INDEX.HydrogenEngineCluster);
  assert.ok(VANILLA_PLANORDER_INDEX.Ladder < VANILLA_PLANORDER_INDEX.Tile);

  // IR conveyor rails, high-pressure gas/liquid conduits, fridges & ir_steam_boiler deduplication
  assert.deepEqual(CONDUIT_VARIANTS_BY_LAYER.conveyor, [
    'conveyor_rail',
    'logistic_rail',
    'hpa_solid_rail',
    'hpa_solid_rail_insulated',
  ]);
  assert.deepEqual(CONDUIT_VARIANTS_BY_LAYER.liquid, [
    'liquid_pipe',
    'insulated_liquid_pipe',
    'radiant_liquid_pipe',
    'hp_liquid_pipe',
    'hp_radiant_liquid_pipe',
  ]);
  assert.deepEqual(CONDUIT_VARIANTS_BY_LAYER.gas, [
    'gas_pipe',
    'insulated_gas_pipe',
    'radiant_gas_pipe',
    'hp_gas_pipe',
    'hp_radiant_gas_pipe',
  ]);
  assert.equal(CONDUIT_VARIANT_SPECS.logistic_rail.dlc, 'industrial_rev');
  assert.equal(CONDUIT_VARIANT_SPECS.hpa_solid_rail.dlc, 'industrial_rev');
  assert.equal(CONDUIT_VARIANT_SPECS.hpa_solid_rail_insulated.dlc, 'industrial_rev');
  assert.equal(CONDUIT_VARIANT_SPECS.hp_liquid_pipe.dlc, 'industrial_rev');
  assert.equal(CONDUIT_VARIANT_SPECS.hp_radiant_liquid_pipe.dlc, 'industrial_rev');
  assert.equal(CONDUIT_VARIANT_SPECS.hp_gas_pipe.dlc, 'industrial_rev');
  assert.equal(CONDUIT_VARIANT_SPECS.hp_radiant_gas_pipe.dlc, 'industrial_rev');
  assert.equal(resolveConduitConstruction('logistic_rail').massPerTileKg, 50);
  assert.equal(resolveConduitConstruction('hpa_solid_rail').massPerTileKg, 100);
  assert.equal(resolveConduitConstruction('hpa_solid_rail_insulated').massPerTileKg, 150);
  assert.equal(resolveConduitConstruction('hp_liquid_pipe').massPerTileKg, 15);
  assert.equal(resolveConduitConstruction('hp_radiant_liquid_pipe').massPerTileKg, 30);
  assert.equal(resolveConduitConstruction('hp_gas_pipe').massPerTileKg, 15);
  assert.equal(resolveConduitConstruction('hp_radiant_gas_pipe').massPerTileKg, 30);

  const irDefMap = getBlueprintDefMap(['base', 'spaced_out', 'industrial_rev']);
  assert.equal(irDefMap.ir_steam_boiler, undefined);
  assert.equal(irDefMap.ir_auto_chemical_electric_boiler?.catalogBuildingId, 'ir_electric_boiler');
  assert.equal(irDefMap.ir_auto_chemical_coal_boiler?.catalogBuildingId, 'ir_fuel_boiler');
  assert.equal(irDefMap.ir_auto_chemical_wooden_boiler?.catalogBuildingId, 'ir_wood_boiler');
  assert.equal(irDefMap.ir_auto_chemical_gas_boiler?.catalogBuildingId, 'ir_gas_boiler');
  assert.equal(irDefMap.ir_auto_chemical_liquid_boiler?.catalogBuildingId, 'ir_liquid_boiler');
  const irFridgeSmall = Object.values(irDefMap).find((d) => d.gamePrefabId === 'HightechSmallFridge');
  const irFridgeBig = Object.values(irDefMap).find((d) => d.gamePrefabId === 'HightechBigFridge');
  if (irFridgeSmall) assert.equal(irFridgeSmall.category, 'food');
  if (irFridgeBig) assert.equal(irFridgeBig.category, 'food');
  assert.equal(irDefMap.geyser_ir_deep_mineral_deposit, undefined);
  assert.equal(irDefMap.geyser_ir_phosphorus_geyser?.width, 4);
  assert.equal(irDefMap.geyser_ir_phosphorus_geyser?.height, 2);
  assert.equal(irDefMap.geyser_ir_hot_mercury_gas_vent?.width, 2);
  assert.equal(irDefMap.geyser_ir_hot_mercury_gas_vent?.height, 4);
  assert.equal(irDefMap.geyser_ir_raw_gas_vent?.width, 2);
  assert.equal(irDefMap.geyser_ir_raw_gas_vent?.height, 4);
});

test('Blueprint multi-tile plant footprint, hanging SSOT, clearance & Wheezewort radiation spec', () => {
  const defMap = getBlueprintDefMap(['base', 'spaced_out', 'frosty', 'prehistoric', 'aquatic']);

  // 1) Hanging plant IDs match decomp SSOT (includes dasha saltvine, dewdripper & seakomb/KelpPlant; Tower Kelp/SeaTree is upright!)
  assert.ok(HANGING_ONLY_PLANT_IDS.has('plant_pincha_pepper'));
  assert.ok(HANGING_ONLY_PLANT_IDS.has('plant_dasha_saltvine'));
  assert.ok(HANGING_ONLY_PLANT_IDS.has('plant_lura'));
  assert.ok(HANGING_ONLY_PLANT_IDS.has('plant_dewdripper'));
  assert.ok(HANGING_ONLY_PLANT_IDS.has('plant_seakomb'));
  assert.equal(HANGING_ONLY_PLANT_IDS.has('plant_aquatic_kelp'), false, 'Tower Kelp (SeaTree) is upright per SeaTreeRootConfig.cs');
  assert.equal(HANGING_ONLY_PLANT_IDS.has('plant_mealwood'), false);

  // 2) True footprints & occupied cells
  assert.deepEqual(getPlantFootprint('plant_wheezewort'), {
    widthTiles: 1,
    heightTiles: 2,
    anchor: 'bottom_center',
    hanging: false,
  });
  assert.deepEqual(getPlantOccupiedCells('plant_wheezewort', 5, 6, false), [
    { x: 5, y: 6 },
    { x: 5, y: 5 },
  ]);
  assert.equal(getPlantOccupiedCells('plant_arbor_tree', 5, 6, false).length, 9);
  assert.equal(getPlantOccupiedCells('plant_bonbon_tree', 5, 6, false).length, 9);
  assert.equal(getPlantOccupiedCells('plant_gum_palm', 5, 6, false).length, 12);
  assert.deepEqual(getPlantOccupiedCells('plant_starnacle', 4, 5, false), [
    { x: 4, y: 5 },
    { x: 5, y: 5 },
    { x: 4, y: 4 },
    { x: 5, y: 4 },
  ]);
  // Previously missing catalog plants resolve cleanly
  assert.equal(getPlantFootprint('plant_spindly_grubfruit').heightTiles, 2);
  assert.equal(getPlantFootprint('plant_sherberry').widthTiles, 1);
  assert.equal(getPlantFootprint('plant_snactus').widthTiles, 1);
  assert.equal(getPlantFootprint('plant_mussel_sprout').widthTiles, 1);

  // 3) Radiation range matches ColdBreatherConfig.cs (emitRadius = 6, 480 rads)
  assert.deepEqual(getPlantRadiationSpec('plant_wheezewort'), {
    radiusX: 6,
    radiusY: 6,
    emitRads: 480,
  });
  assert.equal(getPlantRadiationSpec('plant_mealwood'), null);

  // 4) validatePlantPlacement detects BOTH vertical (1×2) & horizontal (3×3) conflicts
  const doc = createBlankBlueprintDocument('Plant Footprint Bounds', 16, 12);
  doc.buildings.push(
    { uid: 'ft-w', defId: 'farm_tile', x: 3, y: 8, rotation: 0 },
    { uid: 'blk-top', defId: 'tile', x: 3, y: 6, rotation: 0 }, // blocks Wheezewort upper cell (3,6)
    { uid: 'nat-a', defId: 'natural_tile', x: 10, y: 8, rotation: 0 },
    { uid: 'blk-side', defId: 'tile', x: 9, y: 7, rotation: 0 }, // blocks Arbor Tree left side (9,7)
  );

  const wwBlocked = validatePlantPlacement(doc, 'plant_wheezewort', 3, 7, false, false, defMap);
  assert.equal(wwBlocked.occupiedCells?.length, 2);
  assert.ok(wwBlocked.warnings.some((w) => w.includes('2 格净空')), 'Wheezewort must flag upper cell blockage');
  assert.ok(wwBlocked.conflictCells.some((c) => c.x === 3 && c.y === 6));

  const arborSideBlocked = validatePlantPlacement(doc, 'plant_arbor_tree', 10, 7, false, true, defMap);
  assert.equal(arborSideBlocked.occupiedCells?.length, 9);
  assert.ok(arborSideBlocked.warnings.some((w) => w.includes('3×3')), 'Arbor tree must flag side tile blockage');
  assert.ok(arborSideBlocked.conflictCells.some((c) => c.x === 9 && c.y === 7));

  // 5) Plant-vs-plant occupiedCells overlap (e.g. two 3×3 Arbor Trees 1 tile apart vs 2 tiles apart)
  const docOverlap = createBlankBlueprintDocument('Plant Overlap', 16, 12);
  docOverlap.buildings.push(
    { uid: 'nat-o1', defId: 'natural_tile', x: 6, y: 8, rotation: 0 },
    { uid: 'nat-o2', defId: 'natural_tile', x: 7, y: 8, rotation: 0 },
    { uid: 'nat-o3', defId: 'natural_tile', x: 8, y: 8, rotation: 0 },
  );
  docOverlap.plants = [
    { uid: 'pl-a1', plantId: 'plant_arbor_tree', x: 6, y: 7, wild: true },
  ];
  const overlapRes = validatePlantPlacement(docOverlap, 'plant_arbor_tree', 7, 7, false, true, defMap);
  assert.equal(overlapRes.ok, true);
  assert.ok(
    overlapRes.warnings.some((w) => w.includes('间距过近')),
    'Immediately adjacent 3×3 Arbor Trees (|dx|=1) must warn',
  );
  assert.equal(overlapRes.conflictCells.length, 6, '2 overlapping columns × 3 rows = 6 conflict cells');

  const metaSpacingRes = validatePlantPlacement(docOverlap, 'plant_arbor_tree', 8, 7, false, true, defMap);
  assert.equal(metaSpacingRes.errors.length + metaSpacingRes.warnings.length, 0, '3×3 Arbor Trees spaced 2 tiles apart (standard farm) allowed');

  // Non-tree 3×3 plant (Clam) still enforces full 3×3 non-overlap
  const docClam = createBlankBlueprintDocument('Clam Overlap', 16, 12);
  docClam.buildings.push(
    { uid: 'wf-1', defId: 'wide_farm_tile', x: 3, y: 8, rotation: 0 },
    { uid: 'wf-2', defId: 'wide_farm_tile', x: 5, y: 8, rotation: 0 },
  );
  docClam.plants = [
    { uid: 'pl-c1', plantId: 'plant_clampum', x: 4, y: 7 },
  ];
  const clamOverlap = validatePlantPlacement(docClam, 'plant_clampum', 6, 7, false, false, defMap);
  assert.ok(clamOverlap.warnings.some((w) => w.includes('重叠')), 'Non-tree 3×3 plants cannot overlap even at |dx|=2');
});

test('71. Parallel multi-stage IR machines solve per-stage 0-100%/auto duties independently with max-duty power/heat and WikiGraph stage edges', async () => {
  await ensureContentPackLoaded('industrial_rev');
  const dlcs: DlcId[] = ['base', 'spaced_out', 'industrial_rev'];
  const bldMap = getActiveBuildingMap(dlcs);

  // Verify all 6 IR staged buildings exist and have parallel stages
  const stagedIds = [
    'ir_crude_oil_refinery_staged',
    'ir_raw_gas_refinery_staged',
    'ir_algae_photobioreactor',
    'ir_slime_cultivator',
    'ir_coral_cultivator',
    'ir_coral_cultivator_brine',
  ];
  for (const id of stagedIds) {
    assert.ok(bldMap[id]?.stages && bldMap[id].stages!.length >= 2, `${id} should have >=2 stages`);
  }

  // Player scenario: Multi-Stage Crude Oil Refinery (100% stage1+2 -> 600 kg/cyc sour_water)
  // + Sour Water Stripper (auto supply sour_water -> 20% -> 90 kg/cyc sour_gas)
  // + Multi-Stage Raw Gas Refinery (stage1 50% -> 180 kg/cyc sour_gas + 120 kg/cyc propane;
  //   stage2 auto supply propane -> 50%; stage3 auto supply sour_gas -> (180+90)/360 = 75%)
  const mod: Parameters<typeof computeCustomModuleAnalysis>[0] = {
    id: 'test-ir-parallel-stages',
    name: '工业革命多级原油+原料气脱硫闭环',
    domain: 'industrial',
    buildings: [
      {
        instanceId: 'crude_1',
        buildingId: 'ir_crude_oil_refinery_staged',
        count: 1,
        uptimePercent: 100,
        stageConfigs: {
          stage_1: { enabled: true, uptimePercent: 100, autoDutyFromFlow: false },
          stage_2: { enabled: true, uptimePercent: 100, autoDutyFromFlow: true, autoDutyBasis: 'supply', autoDutyMaterialId: 'naphtha' },
        },
        supportEnabled: false,
        supportStacks: 1,
      },
      {
        instanceId: 'stripper_1',
        buildingId: 'ir_sour_water_stripper',
        count: 1,
        uptimePercent: 100,
        autoDutyFromFlow: true,
        autoDutyBasis: 'supply',
        autoDutyMaterialId: 'sour_water',
        supportEnabled: false,
        supportStacks: 1,
      },
      {
        instanceId: 'raw_gas_1',
        buildingId: 'ir_raw_gas_refinery_staged',
        count: 1,
        uptimePercent: 100,
        stageConfigs: {
          stage_1: { enabled: true, uptimePercent: 50, autoDutyFromFlow: false },
          stage_2: { enabled: true, uptimePercent: 100, autoDutyFromFlow: true, autoDutyBasis: 'supply', autoDutyMaterialId: 'propane' },
          stage_3: { enabled: true, uptimePercent: 100, autoDutyFromFlow: true, autoDutyBasis: 'supply', autoDutyMaterialId: 'sour_gas' },
        },
        supportEnabled: false,
        supportStacks: 1,
      },
    ],
    critters: [],
    plants: [],
    geysers: [],
    presetFlows: [],
    extraBom: [],
    notes: '',
    updatedAt: '2026-01-01',
    coolingTargetTempC: 30,
  };

  const analysis = computeCustomModuleAnalysis(mod, 1, dlcs);
  const rawGasDetail = analysis.buildingDetails['raw_gas_1'];
  assert.ok(rawGasDetail, 'raw_gas_1 detail exists');
  assert.equal(rawGasDetail.isParallelMultiStage, true);
  assert.equal(rawGasDetail.overloaded, false, 'parallel stages 50%+50%+75% must NOT trigger sum>100% overload');

  const s1 = rawGasDetail.slotDetails?.find((s) => s.stageId === 'stage_1');
  const s2 = rawGasDetail.slotDetails?.find((s) => s.stageId === 'stage_2');
  const s3 = rawGasDetail.slotDetails?.find((s) => s.stageId === 'stage_3');
  assert.ok(s1 && s2 && s3, 'all 3 parallel stage details present');
  assert.ok(Math.abs(s1.effectiveDutyPct - 50) < 0.2, `stage_1 expected 50%, got ${s1.effectiveDutyPct}`);
  assert.ok(Math.abs(s2.effectiveDutyPct - 50) < 0.2, `stage_2 expected 50%, got ${s2.effectiveDutyPct}`);
  assert.ok(Math.abs(s3.effectiveDutyPct - 75) < 0.2, `stage_3 expected 75%, got ${s3.effectiveDutyPct}`);

  // Overall machine duty = max(50, 50, 75) = 75%; rated power 640W * 0.75 = 480W; rated heat 18 * 0.75 = 13.5
  assert.ok(Math.abs(rawGasDetail.effectiveDutyPct - 75) < 0.2, `overall duty expected 75%, got ${rawGasDetail.effectiveDutyPct}`);
  assert.ok(Math.abs(rawGasDetail.peakPowerW - 640) < 0.1, `peak power expected 640W, got ${rawGasDetail.peakPowerW}`);
  assert.ok(Math.abs(rawGasDetail.avgPowerW - 480) < 1, `avg power expected 480W, got ${rawGasDetail.avgPowerW}`);
  assert.ok(Math.abs(rawGasDetail.effectiveHeatKdtu - 13.5) < 0.1, `heat expected 13.5, got ${rawGasDetail.effectiveHeatKdtu}`);

  // Sour gas & propane are completely consumed internally (net ~ 0)
  const sourGasRow = analysis.allRows.find((r) => r.materialId === 'sour_gas');
  assert.ok(sourGasRow, 'sour_gas row exists');
  assert.ok(Math.abs(sourGasRow.net) < 0.5, `sour_gas net expected ~0, got ${sourGasRow.net}`);
  assert.ok(Math.abs(sourGasRow.produced - 270) < 0.5, `sour_gas produced expected 270, got ${sourGasRow.produced}`);

  // Verify fixed SSOT catalog metadata against decomp_ir
  assert.equal(bldMap['ir_raw_gas_refinery_staged'].powerW, 640, 'ir_raw_gas_refinery_staged top-level powerW should match decomp_ir 640W');
  assert.equal(bldMap['ir_slime_cultivator'].stages?.find((s) => s.id === 'stage_1')?.heatKdtu, 2, 'ir_slime_cultivator stage_1 heatKdtu should match decomp_ir 2 kDTU/s');
  assert.equal(bldMap['ir_coral_cultivator'].stages?.find((s) => s.id === 'stage_1')?.heatKdtu, 2, 'ir_coral_cultivator stage_1 heatKdtu should match decomp_ir 2 kDTU/s');
  assert.equal(bldMap['ir_coral_cultivator_brine'].stages?.find((s) => s.id === 'stage_1')?.heatKdtu, 2, 'ir_coral_cultivator_brine stage_1 heatKdtu should match decomp_ir 2 kDTU/s');

  // Verify legacy computeWorkbenchAnalysis adapter also forwards stageConfigs
  const legacyRes = computeWorkbenchAnalysis(
    [
      {
        uid: 'legacy_raw_gas',
        nodeId: 'bld:ir_raw_gas_refinery_staged',
        nodeType: 'building',
        count: 1,
        uptimePercent: 100,
        stageConfigs: {
          stage_1: { enabled: true, uptimePercent: 50, autoDutyFromFlow: false },
          stage_2: { enabled: true, uptimePercent: 100, autoDutyFromFlow: true, autoDutyBasis: 'supply', autoDutyMaterialId: 'propane' },
          stage_3: { enabled: true, uptimePercent: 100, autoDutyFromFlow: true, autoDutyBasis: 'supply', autoDutyMaterialId: 'sour_gas' },
        },
      },
    ],
    [],
    dlcs,
  );
  const legacyDetail = legacyRes.buildingDetails['legacy_raw_gas'];
  assert.ok(legacyDetail?.isParallelMultiStage, 'computeWorkbenchAnalysis should preserve stageConfigs');
  assert.ok(Math.abs(legacyDetail.effectiveDutyPct - 50) < 0.2, `legacy adapter expected max(50,50,50)=50%, got ${legacyDetail.effectiveDutyPct}`);

  // Verify colonyBalance computes parallel multi-stage max-duty power/heat properly
  const cbRes = computeColonyBalance(
    dlcs,
    {
      normalCount: 0,
      bionicCount: 0,
      flydoCount: 0,
      normalOxygenModifier: 1.0,
      bionicPowerBankType: 'eco',
      includeDupeFoodKcal: false,
    },
    [
      {
        instanceId: 'cb_raw_gas',
        buildingId: 'ir_raw_gas_refinery_staged',
        count: 1,
        uptimePercent: 100,
        stageConfigs: {
          stage_1: { enabled: true, uptimePercent: 50, autoDutyFromFlow: false },
          stage_2: { enabled: true, uptimePercent: 75, autoDutyFromFlow: false },
          stage_3: { enabled: false, uptimePercent: 100, autoDutyFromFlow: false },
        },
        supportEnabled: false,
        supportStacks: 1,
      },
    ],
    [],
    true,
  );
  assert.ok(Math.abs(cbRes.powerConsumedW - 480) < 0.5, `colonyBalance power expected 640*0.75=480W, got ${cbRes.powerConsumedW}`);
  assert.ok(Math.abs(cbRes.netHeatKdtu - 13.5) < 0.1, `colonyBalance heat expected 18*0.75=13.5, got ${cbRes.netHeatKdtu}`);

  // WikiGraph must include stage-level edges for sour_gas -> ir_raw_gas_refinery_staged
  const graph = buildWikiGraphDataset([], dlcs);
  assert.ok(
    graph.edges.some((e) => e.source === 'mat:sour_gas' && e.target === 'bld:ir_raw_gas_refinery_staged'),
    'WikiGraph should connect mat:sour_gas -> bld:ir_raw_gas_refinery_staged',
  );
  assert.ok(
    graph.edges.some((e) => e.source === 'mat:naphtha' && e.target === 'bld:ir_crude_oil_refinery_staged'),
    'WikiGraph should connect mat:naphtha -> bld:ir_crude_oil_refinery_staged',
  );
});

test('72. Newly enabled parallel IR buildings (5 pairs + 3 bio-vats) and vanilla algae_terrarium run stages concurrently with nameplate max-duty power/heat', async () => {
  await ensureContentPackLoaded('industrial_rev');
  const dlcs: DlcId[] = ['base', 'spaced_out', 'industrial_rev'];
  const bldMap = getActiveBuildingMap(dlcs);

  const parallelPairs: Array<[string, string, number, number]> = [
    ['ir_flocculation_pwater', 'ir_toxic_slurry_processor', 240, 6],
    ['ir_carbon_recycler_sabatier', 'ir_carbon_recycler_bosch', 1000, 16],
    ['ir_nitric_acid_synth', 'ir_nitric_acid_synth_salt', 240, 12],
    ['ir_sulfuric_acid_synth', 'ir_sulfuric_acid_so2', 120, 12],
    ['ir_chemical_desalinator', 'ir_chemical_desalinator_brine', 120, 16],
  ];

  for (const [id1, id2, pW, hKdtu] of parallelPairs) {
    const b1 = bldMap[id1];
    const b2 = bldMap[id2];
    assert.equal(b1?.stages?.length, 2, `${id1} must have 2 parallel stages`);
    assert.equal(b2?.stages?.length, 2, `${id2} must have 2 parallel stages`);
    assert.equal(b1.stages![0].defaultEnabled, true, `${id1} keeps stage_1 defaultEnabled=true`);
    assert.equal(b1.stages![1].defaultEnabled, false, `${id1} keeps stage_2 defaultEnabled=false`);
    assert.equal(b2.stages![0].defaultEnabled, false, `${id2} keeps stage_1 defaultEnabled=false`);
    assert.equal(b2.stages![1].defaultEnabled, true, `${id2} keeps stage_2 defaultEnabled=true`);

    // Running stage_1 at 80% and stage_2 at 40% concurrently must NOT overload (max = 80%)
    const mod: Parameters<typeof computeCustomModuleAnalysis>[0] = {
      id: `test-parallel-${id1}`,
      name: id1,
      domain: 'industrial',
      buildings: [
        {
          instanceId: 'p1',
          buildingId: id1,
          count: 1,
          uptimePercent: 100,
          stageConfigs: {
            stage_1: { enabled: true, uptimePercent: 80, autoDutyFromFlow: false },
            stage_2: { enabled: true, uptimePercent: 40, autoDutyFromFlow: false },
          },
          supportEnabled: false,
          supportStacks: 1,
        },
      ],
      critters: [],
      plants: [],
      geysers: [],
      presetFlows: [],
      extraBom: [],
      notes: '',
      updatedAt: '2026-01-01',
      coolingTargetTempC: 30,
    };
    const res = computeCustomModuleAnalysis(mod, 1, dlcs);
    const det = res.buildingDetails['p1'];
    assert.equal(det.isParallelMultiStage, true);
    assert.equal(det.overloaded, false, `${id1} 80%+40% must not overload`);
    assert.ok(Math.abs(det.effectiveDutyPct - 80) < 0.1, `${id1} overall duty expected 80%, got ${det.effectiveDutyPct}`);
    assert.ok(Math.abs(det.peakPowerW - pW) < 0.1, `${id1} peakPower expected ${pW}W, got ${det.peakPowerW}`);
    assert.ok(Math.abs(det.avgPowerW - pW * 0.8) < 0.5, `${id1} avgPower expected ${pW * 0.8}W, got ${det.avgPowerW}`);
    assert.ok(Math.abs(det.effectiveHeatKdtu - hKdtu * 0.8) < 0.1, `${id1} heat expected ${hKdtu * 0.8}, got ${det.effectiveHeatKdtu}`);
  }

  // Legacy bio-vat entries also expose parallel stages[] preserving original default behavior
  assert.equal(bldMap['ir_algae_photobioreactor_water'].stages?.filter((s) => s.defaultEnabled).length, 2);
  assert.equal(bldMap['ir_slime_cultivator_po2'].stages?.filter((s) => s.defaultEnabled).length, 2);
  assert.equal(bldMap['ir_coral_cultivator_chlorine'].stages?.find((s) => s.id === 'stage_1')?.defaultEnabled, false);
  assert.equal(bldMap['ir_coral_cultivator_chlorine'].stages?.find((s) => s.id === 'stage_2')?.defaultEnabled, true);

  // Vanilla algae_terrarium splits optional CO2 consumer into stage_2 (both defaultEnabled=true)
  const at = bldMap['algae_terrarium'];
  assert.equal(at.stages?.length, 2, 'algae_terrarium should have 2 parallel stages');
  const atNoCo2 = computeCustomModuleAnalysis(
    {
      id: 'test-at-no-co2',
      name: 'at',
      domain: 'industrial',
      buildings: [
        {
          instanceId: 'at1',
          buildingId: 'algae_terrarium',
          count: 1,
          uptimePercent: 100,
          stageConfigs: {
            stage_1: { enabled: true, uptimePercent: 100, autoDutyFromFlow: false },
            stage_2: { enabled: false, uptimePercent: 0, autoDutyFromFlow: false },
          },
          supportEnabled: false,
          supportStacks: 1,
        },
      ],
      critters: [],
      plants: [],
      geysers: [],
      presetFlows: [],
      extraBom: [],
      notes: '',
      updatedAt: '2026-01-01',
      coolingTargetTempC: 30,
    },
    1,
    ['base'],
  );
  assert.ok(!atNoCo2.allRows.some((r) => r.materialId === 'carbon_dioxide' && r.consumed > 0), 'disabling algae_terrarium stage_2 removes CO2 demand');
  assert.ok(atNoCo2.allRows.some((r) => r.materialId === 'oxygen' && Math.abs(r.produced - 24) < 0.1), 'algae_terrarium stage_1 still produces 24 kg/c O2');
});
