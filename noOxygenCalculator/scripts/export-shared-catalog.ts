import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUILDINGS } from '../src/data/buildings';
import { CRITTERS, CRITTER_BYPRODUCT_PROCESSORS } from '../src/data/critters';
import { DLC_LIST, SUPPORT_TOOLS } from '../src/data/dlcs';
import { isWildOnlyPlant } from '../src/data/envSpecs';
import { GEYSERS } from '../src/data/geysers';
import {
  IR_BUILDINGS,
  IR_GEYSERS,
  IR_MATERIALS,
  IR_PRESET_MODULES,
  IR_VANILLA_BUILDING_OVERRIDES,
} from '../src/data/industrialRevolution';
import { MATERIALS } from '../src/data/materials';
import { PRODUCTION_MODULES } from '../src/data/modules';
import { WIKI_PLANTS } from '../src/data/wikiGraph';
import { CRITTER_LIFECYCLE_MAP } from '../src/utils/critterLifecycle';
import { createCustomModuleFromTemplate, computeCustomModuleAnalysis } from '../src/utils/workbenchCalc';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..', '..');
const sharedDir = path.join(repoRoot, 'shared');

fs.mkdirSync(sharedDir, { recursive: true });

const catalog = {
  schemaVersion: 'ONI-U60-Catalog-1.0',
  plannerVersion: 'ONI-U60-Planner-1.1',
  exportedAt: new Date().toISOString(),
  dlcs: DLC_LIST,
  supportTools: SUPPORT_TOOLS,
  materials: MATERIALS,
  buildings: BUILDINGS,
  critters: CRITTERS,
  critterLifecycles: CRITTER_LIFECYCLE_MAP,
  byproductProcessors: CRITTER_BYPRODUCT_PROCESSORS,
  plants: WIKI_PLANTS.map((p) => ({
    ...p,
    wildOnly: isWildOnlyPlant(p.id),
  })),
  geysers: GEYSERS,
  productionModules: PRODUCTION_MODULES,
  industrialRev: {
    materials: IR_MATERIALS,
    buildings: IR_BUILDINGS,
    geysers: IR_GEYSERS,
    productionModules: IR_PRESET_MODULES,
    vanillaBuildingOverrides: IR_VANILLA_BUILDING_OVERRIDES,
  },
};

const catalogPath = path.join(sharedDir, 'catalog.json');
fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2), 'utf8');

// Also generate golden parity fixtures from representative templates (one per domain)
// so C# unit tests can verify exact numerical parity with the web TypeScript engine.
const domains = ['industrial', 'ranching', 'farming', 'hybrid'] as const;
const parityFixtures = domains
  .map((domain) => PRODUCTION_MODULES.find((m) => m.domain === domain))
  .filter((tpl): tpl is NonNullable<typeof tpl> => Boolean(tpl))
  .map((tpl) => {
    const mod = createCustomModuleFromTemplate(tpl);
    mod.id = `fixture-${tpl.id}`;
    const enabledDlcs = tpl.dlcRequired.includes('base')
      ? tpl.dlcRequired
      : (['base', ...tpl.dlcRequired] as typeof tpl.dlcRequired);
    const analysis = computeCustomModuleAnalysis(mod, 1.0, enabledDlcs);
    return {
      templateId: tpl.id,
      enabledDlcs,
      module: mod,
      expected: {
        powerProducedW: analysis.powerProducedW,
        powerProducedPeakW: analysis.powerProducedPeakW,
        powerConsumedW: analysis.powerConsumedW,
        powerConsumedMinW: analysis.powerConsumedMinW,
        powerConsumedPeakW: analysis.powerConsumedPeakW,
        netPowerW: analysis.netPowerW,
        netHeatKdtu: analysis.netHeatKdtu,
        potentialTurbineW: analysis.potentialTurbineW,
        wireTierLabel: analysis.wireTier.label,
        netInputs: analysis.netInputs,
        netOutputs: analysis.netOutputs,
        internalFlows: analysis.internalFlows,
        bom: analysis.bom,
      },
    };
  });

const fixturesPath = path.join(sharedDir, 'parity-fixtures.json');
fs.writeFileSync(fixturesPath, JSON.stringify(parityFixtures, null, 2), 'utf8');

console.log(
  `[export-shared-catalog] Wrote ${catalogPath} (${catalog.materials.length} materials, ${catalog.buildings.length} buildings, ${catalog.critters.length} critters, ${catalog.plants.length} plants, ${catalog.geysers.length} geysers, ${catalog.productionModules.length} modules, +${catalog.industrialRev.buildings.length} IR buildings).`,
);
console.log(
  `[export-shared-catalog] Wrote ${fixturesPath} (${parityFixtures.length} parity fixtures).`,
);
