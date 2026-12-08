import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PRODUCTION_MODULES } from '../src/data/modules';
import { createCustomModuleFromTemplate, computeCustomModuleAnalysis } from '../src/utils/workbenchCalc';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');
const sharedDir = path.join(repoRoot, 'shared');

// 1. Run canonical SSOT enrichment, icon manifest generation, and 3-platform sync
execFileSync(process.execPath, ['--import', 'tsx', path.join(__dirname, 'sync-catalog-and-icons.ts')], {
  cwd: repoRoot,
  stdio: 'inherit',
});

// 2. Regenerate golden parity fixtures from representative templates (one per domain)
// so C# unit tests can verify exact numerical parity with the web/miniapp TypeScript engine.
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
  `[export-shared-catalog] Synced SSOT shared/catalog.json & refreshed ${fixturesPath} (${parityFixtures.length} parity fixtures).`,
);
