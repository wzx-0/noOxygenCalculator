using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Newtonsoft.Json;
using OniModulePlannerMod.Engine;
using OniModulePlannerMod.Models;
using OniModulePlannerMod.Services;

namespace OniModulePlannerMod.Tests
{
    internal class ParityFixture
    {
        [JsonProperty("templateId")]
        public string TemplateId { get; set; }

        [JsonProperty("enabledDlcs")]
        public List<string> EnabledDlcs { get; set; }

        [JsonProperty("module")]
        public UserCustomModule Module { get; set; }

        [JsonProperty("expected")]
        public ExpectedAnalysis Expected { get; set; }
    }

    internal class ExpectedAnalysis
    {
        [JsonProperty("powerProducedW")]
        public double PowerProducedW { get; set; }

        [JsonProperty("powerProducedPeakW")]
        public double PowerProducedPeakW { get; set; }

        [JsonProperty("powerConsumedW")]
        public double PowerConsumedW { get; set; }

        [JsonProperty("powerConsumedMinW")]
        public double PowerConsumedMinW { get; set; }

        [JsonProperty("powerConsumedPeakW")]
        public double PowerConsumedPeakW { get; set; }

        [JsonProperty("netPowerW")]
        public double NetPowerW { get; set; }

        [JsonProperty("netHeatKdtu")]
        public double NetHeatKdtu { get; set; }

        [JsonProperty("potentialTurbineW")]
        public double PotentialTurbineW { get; set; }

        [JsonProperty("wireTierLabel")]
        public string WireTierLabel { get; set; }

        [JsonProperty("netInputs")]
        public List<WorkbenchFlowRow> NetInputs { get; set; }

        [JsonProperty("netOutputs")]
        public List<WorkbenchFlowRow> NetOutputs { get; set; }

        [JsonProperty("bom")]
        public List<BomRow> Bom { get; set; }
    }

    internal static class Program
    {
        private static int _failures = 0;

        private static void AssertNear(string ctx, double expected, double actual, double tol = 0.02)
        {
            if (Math.Abs(expected - actual) > tol)
            {
                Console.Error.WriteLine($"FAIL [{ctx}]: expected {expected:F4}, actual {actual:F4}");
                _failures++;
            }
        }

        private static int Main()
        {
            var repoRoot = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", ".."));
            var catalogPath = Path.Combine(repoRoot, "shared", "catalog.json");
            var fixturesPath = Path.Combine(repoRoot, "shared", "parity-fixtures.json");

            var catalog = CatalogRepository.LoadFromFile(catalogPath);
            var fixtures = JsonConvert.DeserializeObject<List<ParityFixture>>(File.ReadAllText(fixturesPath));

            Console.WriteLine($"Loaded catalog ({catalog.AllMaterials.Count} materials, {catalog.BaseBuildings.Count} base buildings, {catalog.IrMergedBuildings.Count} IR buildings) and {fixtures.Count} parity fixtures.");

            foreach (var fx in fixtures)
            {
                var actual = WorkbenchCalculator.Analyze(catalog, fx.Module, fx.EnabledDlcs);
                var exp = fx.Expected;
                string p = fx.TemplateId;

                AssertNear($"{p}.powerProducedW", exp.PowerProducedW, actual.PowerProducedW);
                AssertNear($"{p}.powerProducedPeakW", exp.PowerProducedPeakW, actual.PowerProducedPeakW);
                AssertNear($"{p}.powerConsumedW", exp.PowerConsumedW, actual.PowerConsumedW);
                AssertNear($"{p}.powerConsumedMinW", exp.PowerConsumedMinW, actual.PowerConsumedMinW);
                AssertNear($"{p}.powerConsumedPeakW", exp.PowerConsumedPeakW, actual.PowerConsumedPeakW);
                AssertNear($"{p}.netPowerW", exp.NetPowerW, actual.NetPowerW);
                AssertNear($"{p}.netHeatKdtu", exp.NetHeatKdtu, actual.NetHeatKdtu);
                AssertNear($"{p}.potentialTurbineW", exp.PotentialTurbineW, actual.PotentialTurbineW);

                if (exp.WireTierLabel != actual.WireTier.Label)
                {
                    Console.Error.WriteLine($"FAIL [{p}.wireTier]: expected '{exp.WireTierLabel}', actual '{actual.WireTier.Label}'");
                    _failures++;
                }

                var actInMap = actual.NetInputs.ToDictionary(r => r.MaterialId, r => r.Net);
                foreach (var row in exp.NetInputs)
                {
                    if (!actInMap.TryGetValue(row.MaterialId, out var actVal))
                    {
                        Console.Error.WriteLine($"FAIL [{p}.netInputs.{row.MaterialId}]: missing in C# output (expected {row.Net:F3})");
                        _failures++;
                    }
                    else
                    {
                        AssertNear($"{p}.netInputs.{row.MaterialId}", row.Net, actVal);
                    }
                }

                var actOutMap = actual.NetOutputs.ToDictionary(r => r.MaterialId, r => r.Net);
                foreach (var row in exp.NetOutputs)
                {
                    if (!actOutMap.TryGetValue(row.MaterialId, out var actVal))
                    {
                        Console.Error.WriteLine($"FAIL [{p}.netOutputs.{row.MaterialId}]: missing in C# output (expected {row.Net:F3})");
                        _failures++;
                    }
                    else
                    {
                        AssertNear($"{p}.netOutputs.{row.MaterialId}", row.Net, actVal);
                    }
                }

                var actBomMap = actual.Bom.ToDictionary(r => r.MaterialId, r => r.AmountKg);
                foreach (var b in exp.Bom)
                {
                    if (!actBomMap.TryGetValue(b.MaterialId, out var actVal))
                    {
                        Console.Error.WriteLine($"FAIL [{p}.bom.{b.MaterialId}]: missing in C# output (expected {b.AmountKg:F1})");
                        _failures++;
                    }
                    else
                    {
                        AssertNear($"{p}.bom.{b.MaterialId}", b.AmountKg, actVal);
                    }
                }

                Console.WriteLine($"  Checked [{p}]: NetPower={actual.NetPowerW:F1}W, NetHeat={actual.NetHeatKdtu:F2} kDTU/s, In={actual.NetInputs.Count}, Out={actual.NetOutputs.Count}, BOM={actual.Bom.Count}");
            }

            // Also verify UserModuleStore JSON round-trip with ONI-U60-Planner-1.1 format
            var tmpStorePath = Path.Combine(Path.GetTempPath(), $"oni_mod_store_test_{Guid.NewGuid():N}.json");
            try
            {
                var store = new UserModuleStore(tmpStorePath, catalog);
                var exported = store.ExportToWebCompatibleJson();
                var res = store.ImportFromJson(exported);
                if (!res.Ok)
                {
                    Console.Error.WriteLine($"FAIL [UserModuleStore.RoundTrip]: {res.Message}");
                    _failures++;
                }
                else
                {
                    Console.WriteLine($"  Checked [UserModuleStore.RoundTrip]: OK ({res.Message})");
                }
            }
            finally
            {
                if (File.Exists(tmpStorePath)) File.Delete(tmpStorePath);
            }

            if (_failures > 0)
            {
                Console.Error.WriteLine($"PARITY TEST FAILED with {_failures} error(s).");
                return 1;
            }

            Console.WriteLine("ALL PARITY TESTS PASSED!");
            return 0;
        }
    }
}
