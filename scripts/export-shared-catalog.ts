import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PRODUCTION_MODULES } from '../src/data/modules';
import { ensureContentPackLoaded } from '../src/data/contentPackRegistry';
import { IR_BUILDINGS, IR_PRESET_MODULES } from '../src/data/industrialRevolution';
import { createDefaultGeyserInstance } from '../src/data/geysers';
import type { DlcId, StochasticYieldMode, UserCustomModule } from '../src/types/oni';
import {
  computeModuleCritterFoodKcal,
  createBlankCustomModule,
  createCustomModuleFromTemplate,
  computeCustomModuleAnalysis,
} from '../src/utils/workbenchCalc';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');
const sharedDir = path.join(repoRoot, 'shared');

// 1. Run canonical SSOT enrichment, runtime split bundles, icon index generation, and 3-platform sync
execFileSync(process.execPath, ['--import', 'tsx', path.join(__dirname, 'sync-catalog-and-icons.ts')], {
  cwd: repoRoot,
  stdio: 'inherit',
});

interface FixtureSpec {
  templateId: string;
  enabledDlcs: DlcId[];
  stochasticYieldMode?: StochasticYieldMode;
  module: UserCustomModule;
}

function serializeFixture(spec: FixtureSpec) {
  const mode: StochasticYieldMode = spec.stochasticYieldMode ?? 'expected';
  const analysis = computeCustomModuleAnalysis(spec.module, 1.0, spec.enabledDlcs, mode);
  return {
    templateId: spec.templateId,
    enabledDlcs: spec.enabledDlcs,
    ...(spec.stochasticYieldMode ? { stochasticYieldMode: spec.stochasticYieldMode } : {}),
    module: spec.module,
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
      critterFoodKcalPerCycle: computeModuleCritterFoodKcal(analysis),
    },
  };
}

async function main() {
  // Load Industrial Revolution pack so IR templates & stochastic fixtures are included
  await ensureContentPackLoaded('industrial_rev');

  const specs: FixtureSpec[] = [];

  // A. 4 representative domain templates (industrial / ranching / farming / hybrid)
  const domains = ['industrial', 'ranching', 'farming', 'hybrid'] as const;
  for (const domain of domains) {
    const tpl = PRODUCTION_MODULES.find((m) => m.domain === domain);
    if (!tpl) continue;
    const mod = createCustomModuleFromTemplate(tpl);
    mod.id = `fixture-${tpl.id}`;
    const enabledDlcs: DlcId[] = tpl.dlcRequired.includes('base')
      ? [...tpl.dlcRequired]
      : ['base', ...tpl.dlcRequired];
    specs.push({ templateId: tpl.id, enabledDlcs, module: mod });
  }

  // B. Synthetic stress fixture: Multi-slot shared physical machine overload (>100% combined raw duty)
  const multiSlotMod = createBlankCustomModule('industrial', 'Fixture Multi-Slot Overload');
  multiSlotMod.id = 'fixture-synth-multi-slot-overload';
  multiSlotMod.buildings = [
    {
      instanceId: 'ms-ref-1',
      buildingId: 'metal_refinery_steel',
      count: 1,
      uptimePercent: 70,
      supportEnabled: false,
      supportStacks: 1,
      extraRecipes: [
        {
          slotId: 'slot-iron-1',
          buildingId: 'metal_refinery_iron',
          uptimePercent: 80,
        },
      ],
    },
  ];
  specs.push({
    templateId: 'synth-multi-slot-overload',
    enabledDlcs: ['base'],
    module: multiSlotMod,
  });

  // C. Synthetic stress fixture: Bidirectional supply + demand auto-duty closed loop
  const bidirMod = createBlankCustomModule('industrial', 'Fixture Bidirectional Closed Loop');
  bidirMod.id = 'fixture-synth-bidirectional-loop';
  bidirMod.presetFlows = [
    { id: 'pf-o2-out', direction: 'output', materialId: 'oxygen', amountPerCycle: 532.8 },
  ];
  bidirMod.buildings = [
    {
      instanceId: 'bi-el-1',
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
      instanceId: 'bi-h2-1',
      buildingId: 'hydrogen_generator',
      count: 2,
      uptimePercent: 100,
      autoDutyFromFlow: true,
      autoDutyBasis: 'supply',
      supportEnabled: false,
      supportStacks: 1,
    },
    {
      instanceId: 'bi-ws-1',
      buildingId: 'water_sieve',
      count: 1,
      uptimePercent: 100,
      autoDutyFromFlow: true,
      autoDutyBasis: 'demand',
      supportEnabled: false,
      supportStacks: 1,
    },
  ];
  specs.push({
    templateId: 'synth-bidirectional-loop',
    enabledDlcs: ['base'],
    module: bidirMod,
  });

  // D. Synthetic stress fixture: Preset boundary input + output driving supply-auto chain
  const presetMod = createBlankCustomModule('industrial', 'Fixture Preset Boundaries');
  presetMod.id = 'fixture-synth-preset-boundaries';
  presetMod.presetFlows = [
    { id: 'pf-pw-in', direction: 'input', materialId: 'polluted_water', amountPerCycle: 1800 },
  ];
  presetMod.buildings = [
    {
      instanceId: 'pb-ws-1',
      buildingId: 'water_sieve',
      count: 1,
      uptimePercent: 100,
      autoDutyFromFlow: true,
      autoDutyBasis: 'supply',
      supportEnabled: false,
      supportStacks: 1,
    },
    {
      instanceId: 'pb-el-1',
      buildingId: 'electrolyzer',
      count: 3,
      uptimePercent: 100,
      autoDutyFromFlow: true,
      autoDutyBasis: 'supply',
      supportEnabled: false,
      supportStacks: 1,
    },
  ];
  specs.push({
    templateId: 'synth-preset-boundaries',
    enabledDlcs: ['base'],
    module: presetMod,
  });

  // E. Synthetic stress fixture: High-temp refinery + geyser cooling sweep at 25°C
  const coolingMod = createBlankCustomModule('industrial', 'Fixture Cooling Sweep 25C');
  coolingMod.id = 'fixture-synth-cooling-25c';
  coolingMod.coolingTargetTempC = 25;
  coolingMod.buildings = [
    {
      instanceId: 'cool-ref-1',
      buildingId: 'metal_refinery_steel',
      count: 1,
      uptimePercent: 50,
      supportEnabled: false,
      supportStacks: 1,
    },
  ];
  const csv = createDefaultGeyserInstance('cool_steam_vent', '低温蒸汽泉-校验');
  csv.instanceId = 'fixture-gey-csv';
  coolingMod.geysers = [csv];
  specs.push({
    templateId: 'synth-cooling-25c',
    enabledDlcs: ['base'],
    module: coolingMod,
  });

  // F. Industrial Revolution template + Stochastic Yield modes (conservative & optimistic)
  const irDlcs: DlcId[] = ['base', 'spaced_out', 'industrial_rev'];
  const irTpl = IR_PRESET_MODULES[0];
  if (irTpl) {
    const irMod = createCustomModuleFromTemplate(irTpl);
    irMod.id = `fixture-${irTpl.id}`;
    const enabledDlcs: DlcId[] = irTpl.dlcRequired.includes('base')
      ? [...irTpl.dlcRequired]
      : ['base', ...irTpl.dlcRequired];
    specs.push({ templateId: irTpl.id, enabledDlcs, module: irMod });
  }

  const stochasticBld = IR_BUILDINGS.find(
    (b) =>
      Boolean(b.stochasticMeta) &&
      b.outputs.some((o) => Boolean(o.stochasticKind) && (o.minPerCycle ?? 0) !== (o.maxPerCycle ?? 0)),
  );
  if (stochasticBld) {
    const makeStochMod = (suffix: string) => {
      const m = createBlankCustomModule('industrial', `Fixture Stochastic ${suffix}`);
      m.id = `fixture-synth-stochastic-${suffix}`;
      m.buildings = [
        {
          instanceId: `stoch-${suffix}-1`,
          buildingId: stochasticBld.id,
          count: 1,
          uptimePercent: 100,
          supportEnabled: false,
          supportStacks: 1,
        },
      ];
      return m;
    };
    specs.push({
      templateId: 'synth-stochastic-conservative',
      enabledDlcs: irDlcs,
      stochasticYieldMode: 'conservative',
      module: makeStochMod('conservative'),
    });
    specs.push({
      templateId: 'synth-stochastic-optimistic',
      enabledDlcs: irDlcs,
      stochasticYieldMode: 'optimistic',
      module: makeStochMod('optimistic'),
    });
  }

  // G. Synthetic Spaced Out! Plant Mutation parity fixture
  const mutationMod = createBlankCustomModule('farming', 'Fixture Plant Mutations');
  mutationMod.id = 'fixture-synth-plant-mutations';
  mutationMod.plants = [
    {
      uid: 'pm-meal-exub',
      plantId: 'plant_mealwood',
      count: 3,
      wild: true,
      mutation: 'rottenHeaps',
    },
    {
      uid: 'pm-berry-super',
      plantId: 'plant_bristle_blossom',
      count: 2,
      wild: false,
      mutation: 'extremelyTight',
    },
    {
      uid: 'pm-lily-licey',
      plantId: 'plant_balm_lily',
      count: 12,
      wild: false,
      mutation: 'bonusLice',
    },
  ];
  specs.push({
    templateId: 'synth-plant-mutations',
    enabledDlcs: ['base', 'spaced_out'],
    module: mutationMod,
  });

  // H. Live-prey predation closed-loop template parity fixture (4 Rhex + 15 Dartle + 30 Dew Dripper)
  const rhexPrehistoricTpl = PRODUCTION_MODULES.find(
    (t) => t.id === 'ranch_prehistoric_rhex_dartle',
  );
  if (rhexPrehistoricTpl) {
    const rhexMod = createCustomModuleFromTemplate(rhexPrehistoricTpl);
    rhexMod.id = 'fixture-ranch-prehistoric-rhex-dartle';
    specs.push({
      templateId: 'ranch_prehistoric_rhex_dartle',
      enabledDlcs: ['base', 'prehistoric'],
      module: rhexMod,
    });
  }

  // I. Synthetic Critter Multi-Diet internal loop auto-deduction parity fixture (4 Rhex self-eating tough_meat)
  const multiDietMod = createBlankCustomModule('ranching', 'Fixture Critter Multi-Diet');
  multiDietMod.id = 'fixture-synth-critter-multi-diet';
  multiDietMod.critters = [
    {
      uid: 'md-rhex-4',
      critterId: 'rhex',
      dietId: 'dartle_meat_rhex',
      count: 4,
      tameHappy: true,
      aquaticGroomed: false,
      eggMode: 'hatch_drown',
      extraDiets: [{ dietId: 'tough_meat_rhex' }],
    },
  ];
  specs.push({
    templateId: 'synth-critter-multi-diet',
    enabledDlcs: ['base', 'prehistoric'],
    module: multiDietMod,
  });

  // J. Synthetic Multi-Species Critter Food Kcal Parity Fixture (covers meat/fillet/shellfish/prehistoric_fillet/tough_meat/squid/raw_egg/omelette)
  const foodParityMod = createBlankCustomModule('ranching', 'Fixture Linked Food Kcal Parity');
  foodParityMod.id = 'fixture-synth-linked-food-kcal-parity';
  foodParityMod.critters = [
    {
      uid: 'fp-jawbo',
      critterId: 'jawbo',
      dietId: 'pacu_fillet_jawbo',
      count: 2,
      tameHappy: true,
      aquaticGroomed: true,
      eggMode: 'hatch_starve',
    },
    {
      uid: 'fp-rhex',
      critterId: 'rhex',
      dietId: 'dartle_meat_rhex',
      count: 2,
      tameHappy: true,
      aquaticGroomed: false,
      eggMode: 'hatch_drown',
    },
    {
      uid: 'fp-sanishell',
      critterId: 'sanishell',
      dietId: 'pdirt_sanishell',
      count: 2,
      tameHappy: true,
      aquaticGroomed: false,
      eggMode: 'hatch_drown',
    },
    {
      uid: 'fp-beakon',
      critterId: 'beakon',
      dietId: 'pearl_beakon',
      count: 4,
      tameHappy: true,
      aquaticGroomed: true,
      eggMode: 'bin_heat_omelette',
    },
    {
      uid: 'fp-hatch',
      critterId: 'stone_hatch',
      dietId: 'igneous',
      count: 4,
      tameHappy: true,
      aquaticGroomed: false,
      eggMode: 'crack_grill_omelette',
    },
    {
      uid: 'fp-squid',
      critterId: 'glo_squid',
      dietId: 'seakomb_glo_squid',
      count: 1,
      tameHappy: true,
      aquaticGroomed: true,
      eggMode: 'hatch_starve',
    },
  ];
  specs.push({
    templateId: 'synth-linked-food-kcal-parity',
    enabledDlcs: ['base', 'prehistoric', 'aquatic'],
    module: foodParityMod,
  });

  const parityFixtures = specs.map(serializeFixture);
  const fixturesPath = path.join(sharedDir, 'parity-fixtures.json');
  fs.writeFileSync(fixturesPath, JSON.stringify(parityFixtures, null, 2), 'utf8');
  console.log(
    `[export-shared-catalog] Synced SSOT shared/catalog.json & refreshed ${fixturesPath} (${parityFixtures.length} parity fixtures).`,
  );
}

main().catch((err) => {
  console.error('[export-shared-catalog] Failed:', err);
  process.exit(1);
});
