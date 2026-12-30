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

        [JsonProperty("stochasticYieldMode")]
        public string StochasticYieldMode { get; set; }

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

        [JsonProperty("critterFoodKcalPerCycle")]
        public double CritterFoodKcalPerCycle { get; set; }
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
                var actual = WorkbenchCalculator.Analyze(
                    catalog,
                    fx.Module,
                    fx.EnabledDlcs,
                    stochasticYieldMode: string.IsNullOrEmpty(fx.StochasticYieldMode) ? "expected" : fx.StochasticYieldMode);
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

                double actualFoodKcal = actual.CritterSummary.MeatKgPerCycle * 2000.0
                    + actual.CritterSummary.PacuFilletKgPerCycle * 1600.0
                    + actual.CritterSummary.ShellfishMeatKgPerCycle * 1600.0
                    + actual.CritterSummary.PrehistoricPacuFilletKgPerCycle * (4.0 * 2800.0 / 6.0)
                    + (actual.AllRows.FirstOrDefault(x => x.MaterialId == "omelette")?.Produced ?? 0) * 2800.0
                    + (actual.AllRows.FirstOrDefault(x => x.MaterialId == "raw_egg")?.Produced ?? 0) * 1600.0
                    + actual.CritterSummary.ToughMeatKgPerCycle * (3.2 * 5000.0 / 6.0)
                    + actual.CritterSummary.SquidMeatKgPerCycle * 800.0;
                AssertNear($"{p}.critterFoodKcalPerCycle", exp.CritterFoodKcalPerCycle, actualFoodKcal, 0.5);

                Console.WriteLine($"  Checked [{p}]: NetPower={actual.NetPowerW:F1}W, NetHeat={actual.NetHeatKdtu:F2} kDTU/s, Food={actualFoodKcal:F1} kcal, In={actual.NetInputs.Count}, Out={actual.NetOutputs.Count}, BOM={actual.Bom.Count}");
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

                // Verify SyncEnabledDlcs removes disabled DLCs and keeps "base"
                store.SyncEnabledDlcs(new[] { "spaced_out" });
                if (store.Document.EnabledDlcs.Count != 2 ||
                    !store.Document.EnabledDlcs.Contains("base") ||
                    !store.Document.EnabledDlcs.Contains("spaced_out"))
                {
                    Console.Error.WriteLine($"FAIL [SyncEnabledDlcs]: expected [base, spaced_out], got [{string.Join(", ", store.Document.EnabledDlcs)}]");
                    _failures++;
                }
                else
                {
                    Console.WriteLine("  Checked [UserModuleStore.SyncEnabledDlcs]: OK");
                }

                // Verify MergeScannedGeysers deduplicates within same save and isolates across saves
                var dedupMod = store.AddBlankModule("industrial", "GeyserDedupTest");
                var gA1 = catalog.CreateDefaultGeyserInstance("cool_steam_vent", "A档泉1");
                gA1.InstanceId = "save-gey-colony:SaveA-w0-c100";
                gA1.SourceSaveId = "colony:SaveA";
                var gA1SameId = catalog.CreateDefaultGeyserInstance("cool_steam_vent", "A档泉1重复");
                gA1SameId.InstanceId = "save-gey-colony:SaveA-w0-c100";
                gA1SameId.SourceSaveId = "colony:SaveA";
                var gA1SameParams = catalog.CreateDefaultGeyserInstance("cool_steam_vent", "A档泉1同参");
                gA1SameParams.InstanceId = "save-gey-old-timestamp";
                gA1SameParams.SourceSaveId = "colony:SaveA";
                var (added1, skipped1) = store.MergeScannedGeysers(dedupMod, new[] { gA1, gA1SameId, gA1SameParams }, "colony:SaveA");
                if (added1 != 1 || skipped1 != 2 || dedupMod.Geysers.Count != 1)
                {
                    Console.Error.WriteLine($"FAIL [MergeScannedGeysers]: expected (1, 2), got ({added1}, {skipped1}), count={dedupMod.Geysers.Count}");
                    _failures++;
                }
                else
                {
                    // Save B scans a geyser with identical params -> should NOT collide with Save A
                    var gB1 = catalog.CreateDefaultGeyserInstance("cool_steam_vent", "B档泉1");
                    gB1.InstanceId = "save-gey-colony:SaveB-w0-c100";
                    gB1.SourceSaveId = "colony:SaveB";
                    var (addedB, skippedB) = store.MergeScannedGeysers(dedupMod, new[] { gB1 }, "colony:SaveB");

                    // Also add a generic manual geyser (SourceSaveId == null)
                    var gGeneric = catalog.CreateDefaultGeyserInstance("natural_gas_geyser", "通用天然气泉");
                    dedupMod.Geysers.Add(gGeneric);

                    var visA = dedupMod.Geysers.Where(g => WorkbenchCalculator.IsGeyserVisibleForSave(g, "colony:SaveA")).ToList();
                    var visB = dedupMod.Geysers.Where(g => WorkbenchCalculator.IsGeyserVisibleForSave(g, "colony:SaveB")).ToList();
                    var visC = dedupMod.Geysers.Where(g => WorkbenchCalculator.IsGeyserVisibleForSave(g, "colony:SaveC")).ToList();

                    var resA = WorkbenchCalculator.Analyze(catalog, dedupMod, new[] { "base" }, currentSaveId: "colony:SaveA");
                    var resC = WorkbenchCalculator.Analyze(catalog, dedupMod, new[] { "base" }, currentSaveId: "colony:SaveC");

                    var exportForB = store.ExportToWebCompatibleJson("colony:SaveB", filterForeignSaveGeysers: true);
                    bool exportExcludesA = !exportForB.Contains("colony:SaveA") && exportForB.Contains("colony:SaveB") && exportForB.Contains("通用天然气泉");

                    if (addedB != 1 || skippedB != 0 ||
                        visA.Count != 2 || !visA.Any(g => g.SourceSaveId == "colony:SaveA") || visA.Any(g => g.SourceSaveId == "colony:SaveB") ||
                        visB.Count != 2 || !visB.Any(g => g.SourceSaveId == "colony:SaveB") || visB.Any(g => g.SourceSaveId == "colony:SaveA") ||
                        visC.Count != 1 ||
                        !resA.NetOutputs.Any(r => r.MaterialId == "steam") ||
                        resC.NetOutputs.Any(r => r.MaterialId == "steam") ||
                        !resC.NetOutputs.Any(r => r.MaterialId == "natural_gas") ||
                        !exportExcludesA)
                    {
                        Console.Error.WriteLine($"FAIL [SaveScopedGeyserIsolation]: addedB={addedB}, visA={visA.Count}, visB={visB.Count}, visC={visC.Count}, exportExcludesA={exportExcludesA}");
                        _failures++;
                    }
                    else
                    {
                        Console.WriteLine("  Checked [UserModuleStore.MergeScannedGeysers & SaveIsolation]: OK");
                    }

                    // Test EnabledDlcs deduplication across save/reload (regression test for 24/6 DLC bug)
                    store.Document.EnabledDlcs = new List<string> { "base", "spaced_out", "base", "spaced_out", "industrial_rev", "industrial_rev" };
                    store.Save();
                    var reloaded = new UserModuleStore(tmpStorePath, catalog, defaultKgPerCycle: true);
                    AssertTrue("EnabledDlcs.DedupCount", reloaded.Document.EnabledDlcs.Count == 3, $"count={reloaded.Document.EnabledDlcs.Count}");
                    reloaded.Save();
                    var reloaded2 = new UserModuleStore(tmpStorePath, catalog, defaultKgPerCycle: true);
                    AssertTrue("EnabledDlcs.StableReloadCount", reloaded2.Document.EnabledDlcs.Count == 3, $"count2={reloaded2.Document.EnabledDlcs.Count}");
                    Console.WriteLine("  Checked [UserModuleStore.EnabledDlcsDeduplication]: OK");

                    // Test Multi-Map switching & isolation
                    reloaded2.Document.Duplicants.NormalCount = 10;
                    var map1Id = reloaded2.ActiveMap.Id;
                    var map2 = reloaded2.CreateMap("沼泽副星", worldId: 2);
                    reloaded2.Document.Duplicants.NormalCount = 3;
                    reloaded2.SwitchMap(map1Id);
                    AssertTrue("MultiMap.SwitchBackRestoresPop", reloaded2.Document.Duplicants.NormalCount == 10, $"pop={reloaded2.Document.Duplicants.NormalCount}");
                    reloaded2.SwitchMap(map2.Id);
                    AssertTrue("MultiMap.SwitchForwardRestoresPop", reloaded2.Document.Duplicants.NormalCount == 3 && reloaded2.ActiveMap.WorldId == 2, $"pop={reloaded2.Document.Duplicants.NormalCount}");
                    reloaded2.RenameMap(map2.Id, "沼泽星-2号");
                    AssertTrue("MultiMap.Rename", reloaded2.ActiveMap.Name == "沼泽星-2号", $"name={reloaded2.ActiveMap.Name}");
                    AssertTrue("MultiMap.Delete", reloaded2.DeleteMap(map2.Id) && reloaded2.Document.Maps.Count == 1, $"count={reloaded2.Document.Maps.Count}");
                    Console.WriteLine("  Checked [UserModuleStore.MultiMapSwitchAndIsolation]: OK");

                    // Test independent per-module Colony Loop attribution & toggling
                    var modA = reloaded2.AddBlankModule("industrial", "高压制氧A");
                    modA.Buildings.Add(new BuildingEntry { InstanceId = "ma-1", BuildingId = "electrolyzer", Count = 1, UptimePercent = 100 });
                    reloaded2.IncludeModuleInColony(modA.Id, 2);
                    var balWithMod = ColonyBalanceCalculator.ComputeColonyBalance(catalog, reloaded2.Document);
                    var o2RowWithMod = balWithMod.Rows.FirstOrDefault(r => r.MaterialId == "oxygen");
                    AssertTrue("ColonyModuleLink.Attributed", o2RowWithMod != null && o2RowWithMod.Sources.Any(s => s.Label.Contains("[模块] 高压制氧A ×2")),
                        "expected per-module [模块] 高压制氧A ×2 source attribution");
                    reloaded2.ToggleModuleInColony(modA.Id);
                    var balDisabled = ColonyBalanceCalculator.ComputeColonyBalance(catalog, reloaded2.Document);
                    var o2RowOff = balDisabled.Rows.FirstOrDefault(r => r.MaterialId == "oxygen");
                    AssertTrue("ColonyModuleLink.ToggleOff", o2RowOff == null || !o2RowOff.Sources.Any(s => s.Label.Contains("高压制氧A")),
                        "expected toggled-off module to be excluded");
                    Console.WriteLine("  Checked [ColonyBalance.IndependentModuleLinks]: OK");
                }
            }
            finally
            {
                if (File.Exists(tmpStorePath)) File.Delete(tmpStorePath);
            }

            RunExtendedEngineTests(catalog);

            if (_failures > 0)
            {
                Console.Error.WriteLine($"PARITY TEST FAILED with {_failures} error(s).");
                return 1;
            }

            Console.WriteLine("ALL PARITY TESTS PASSED!");
            return 0;
        }

        private static void AssertTrue(string ctx, bool condition, string detail = "")
        {
            if (!condition)
            {
                Console.Error.WriteLine($"FAIL [{ctx}]: {detail}");
                _failures++;
            }
        }

        private static void RunExtendedEngineTests(CatalogRepository catalog)
        {
            // 1. Industrial Revolution building overrides & active catalog filtering
            var baseMap = catalog.GetActiveBuildingMap(new[] { "base" });
            var irMap = catalog.GetActiveBuildingMap(new[] { "base", "industrial_rev" });
            AssertTrue("IR.OverrideCount", irMap.Count > baseMap.Count, $"irMap={irMap.Count}, baseMap={baseMap.Count}");
            AssertTrue("IR.SteelRefineryPresent", baseMap.ContainsKey("metal_refinery_steel") && irMap.ContainsKey("metal_refinery_steel"), "missing metal_refinery_steel");
            var baseSteel = baseMap["metal_refinery_steel"];
            var irSteel = irMap["metal_refinery_steel"];
            bool overrideChanged = baseSteel.PowerW != irSteel.PowerW ||
                baseSteel.Inputs.Count != irSteel.Inputs.Count ||
                !string.Equals(JsonConvert.SerializeObject(baseSteel.Inputs), JsonConvert.SerializeObject(irSteel.Inputs));
            AssertTrue("IR.SteelRefineryOverridden", overrideChanged, "IR override did not alter metal_refinery_steel");
            Console.WriteLine("  Checked [Extended.IndustrialRevOverrides]: OK");

            // 2. AutoDutyFromFlow iterative solver (electrolyzer -> hydrogen_generator + gas_pump)
            var autoMod = new UserCustomModule
            {
                Id = "test-auto-duty",
                Name = "AutoDutyTest",
                Buildings = new List<BuildingEntry>
                {
                    new BuildingEntry { InstanceId = "b1", BuildingId = "electrolyzer", Count = 1, UptimePercent = 100 },
                    new BuildingEntry { InstanceId = "b2", BuildingId = "hydrogen_generator", Count = 2, UptimePercent = 100, AutoDutyFromFlow = true },
                    new BuildingEntry { InstanceId = "b3", BuildingId = "gas_pump", Count = 3, UptimePercent = 100, AutoDutyFromFlow = true }
                }
            };
            var autoRes = WorkbenchCalculator.Analyze(catalog, autoMod, new[] { "base" });
            // 1 electrolyzer produces 67.2 kg/cycle H2 (112 g/s); 2 H2 gens consume 120 kg/cycle at 100% -> auto duty = 56% -> 2 * 800 * 0.56 = 896 W
            AssertNear("AutoDuty.PowerProducedW", 896.0, autoRes.PowerProducedW, 1.0);
            AssertTrue("AutoDuty.HydrogenFullyConsumed", !autoRes.NetOutputs.Any(r => r.MaterialId == "hydrogen"), "expected hydrogen net output to be ~0");

            // 2b. Demand-driven auto-duty & specific material target:
            // 1 Electrolyzer (demand on hydrogen) feeding 1 Hydrogen Generator at 100% (consumes 60 kg/c H2 vs 67.2 kg/c produced -> 89.2857%)
            var demandMod = new UserCustomModule
            {
                Id = "test-auto-duty-demand",
                Name = "AutoDutyDemandTest",
                Buildings = new List<BuildingEntry>
                {
                    new BuildingEntry { InstanceId = "d1", BuildingId = "electrolyzer", Count = 1, UptimePercent = 100, AutoDutyFromFlow = true, AutoDutyBasis = "demand", AutoDutyMaterialId = "hydrogen" },
                    new BuildingEntry { InstanceId = "d2", BuildingId = "hydrogen_generator", Count = 1, UptimePercent = 100 }
                }
            };
            var demandRes = WorkbenchCalculator.Analyze(catalog, demandMod, new[] { "base" });
            AssertTrue("AutoDutyDemand.DetailExists", demandRes.BuildingDetails.TryGetValue("d1", out var d1Det) && d1Det.AutoDutyMode == "demand", "expected demand mode on d1");
            AssertNear("AutoDutyDemand.EffectiveDutyPct", 60.0 / 67.2 * 100.0, demandRes.BuildingDetails["d1"].EffectiveDutyPct, 0.05);
            AssertTrue("AutoDutyDemand.HydrogenBalanced", !demandRes.NetOutputs.Any(r => r.MaterialId == "hydrogen") && !demandRes.NetInputs.Any(r => r.MaterialId == "hydrogen"), "expected hydrogen balanced to ~0");

            // 2c. Preset boundary input drives supply-auto building while keeping real netInputs intact
            var presetInMod = new UserCustomModule
            {
                Id = "test-preset-in",
                Name = "PresetInputTest",
                PresetFlows = new List<ModulePresetFlow>
                {
                    new ModulePresetFlow { Id = "pf1", Direction = "input", MaterialId = "polluted_water", AmountPerCycle = 1500.0 }
                },
                Buildings = new List<BuildingEntry>
                {
                    new BuildingEntry { InstanceId = "ws1", BuildingId = "water_sieve", Count = 1, UptimePercent = 100, AutoDutyFromFlow = true, AutoDutyBasis = "supply" }
                }
            };
            var presetInRes = WorkbenchCalculator.Analyze(catalog, presetInMod, new[] { "base" });
            AssertNear("PresetIn.WaterSieveDuty", 50.0, presetInRes.BuildingDetails["ws1"].EffectiveDutyPct, 0.1);
            var realPwNet = presetInRes.NetInputs.FirstOrDefault(r => r.MaterialId == "polluted_water");
            AssertTrue("PresetIn.RealNetInputPreserved", realPwNet != null && Math.Abs(realPwNet.Net - (-1500.0)) < 0.2,
                $"expected real polluted_water net -1500, got {realPwNet?.Net}");
            var pfInSt = presetInRes.PresetFlowStatuses.FirstOrDefault(s => s.Id == "pf1");
            AssertTrue("PresetIn.StatusMet", pfInSt != null && pfInSt.Status == "met" && Math.Abs(pfInSt.ActualPerCycle - 1500.0) < 0.2,
                $"expected met status, got {pfInSt?.Status} actual={pfInSt?.ActualPerCycle}");

            // 2d. Preset target output drives multi-stage demand-auto chain while keeping real netOutputs intact
            var presetOutMod = new UserCustomModule
            {
                Id = "test-preset-out",
                Name = "PresetOutputTest",
                PresetFlows = new List<ModulePresetFlow>
                {
                    new ModulePresetFlow { Id = "pf2", Direction = "output", MaterialId = "oxygen", AmountPerCycle = 532.8 }
                },
                Buildings = new List<BuildingEntry>
                {
                    new BuildingEntry { InstanceId = "el1", BuildingId = "electrolyzer", Count = 1, UptimePercent = 100, AutoDutyFromFlow = true, AutoDutyBasis = "demand", AutoDutyMaterialId = "oxygen" },
                    new BuildingEntry { InstanceId = "ws2", BuildingId = "water_sieve", Count = 1, UptimePercent = 100, AutoDutyFromFlow = true, AutoDutyBasis = "demand" }
                }
            };
            var presetOutRes = WorkbenchCalculator.Analyze(catalog, presetOutMod, new[] { "base" });
            AssertNear("PresetOut.ElectrolyzerDuty", 100.0, presetOutRes.BuildingDetails["el1"].EffectiveDutyPct, 0.1);
            AssertNear("PresetOut.WaterSieveChainedDuty", 20.0, presetOutRes.BuildingDetails["ws2"].EffectiveDutyPct, 0.1);
            var realO2Out = presetOutRes.NetOutputs.FirstOrDefault(r => r.MaterialId == "oxygen");
            AssertTrue("PresetOut.RealNetOutputPreserved", realO2Out != null && Math.Abs(realO2Out.Net - 532.8) < 0.2,
                $"expected real oxygen net +532.8, got {realO2Out?.Net}");
            var pfOutSt = presetOutRes.PresetFlowStatuses.FirstOrDefault(s => s.Id == "pf2");
            AssertTrue("PresetOut.StatusMet", pfOutSt != null && pfOutSt.Status == "met", $"expected met status, got {pfOutSt?.Status}");

            // 2e. FindPresetFlowCandidates returns buildings, critters, and plants
            var pwCands = WorkbenchCalculator.FindPresetFlowCandidates(catalog, "input", "polluted_water", 1500.0, new[] { "base" });
            AssertTrue("PresetCandidates.HasBuildingsAndPlants",
                pwCands.Any(c => c.Kind == "building") && pwCands.Any(c => c.Kind == "plant"),
                $"expected buildings & plants for polluted_water input, count={pwCands.Count}");
            var coalCands = WorkbenchCalculator.FindPresetFlowCandidates(catalog, "output", "coal", 140.0, new[] { "base" });
            AssertTrue("PresetCandidates.HasCritters",
                coalCands.Any(c => c.Kind == "critter"),
                $"expected critters for coal output, count={coalCands.Count}");

            // Overload check: 2 electrolyzers (134.4 kg/c H2) feeding 1 H2 gen (60 kg/c) -> 224% > 100%, RecommendedCount = 3
            var overloadMod = new UserCustomModule
            {
                Id = "test-overload",
                Name = "OverloadTest",
                Buildings = new List<BuildingEntry>
                {
                    new BuildingEntry { InstanceId = "e1", BuildingId = "electrolyzer", Count = 2, UptimePercent = 100 },
                    new BuildingEntry { InstanceId = "h1", BuildingId = "hydrogen_generator", Count = 1, UptimePercent = 100, AutoDutyFromFlow = true }
                }
            };
            var ovRes = WorkbenchCalculator.Analyze(catalog, overloadMod, new[] { "base" });
            var hDet = ovRes.BuildingDetails["h1"];
            AssertTrue("Overload.Detected", hDet.Overloaded && hDet.AutoDutyMode == "supply" && hDet.RecommendedCount == 3 && !string.IsNullOrEmpty(hDet.OverloadReason),
                $"overloaded={hDet.Overloaded}, mode={hDet.AutoDutyMode}, rec={hDet.RecommendedCount}");
            AssertTrue("AutoDuty.GasPumpUnderPeak", autoRes.PowerConsumedW < autoRes.PowerConsumedPeakW, "expected flow-driven gas pump avg power < peak");
            Console.WriteLine($"  Checked [Extended.AutoDutyFromFlow+PresetFlows]: OK (Gen={autoRes.PowerProducedW:F1}W, Cons={autoRes.PowerConsumedW:F1}W)");

            // 3. Two-stage drill geyser (thermal_gas_fissure)
            if (catalog.AllGeysers.ContainsKey("thermal_gas_fissure"))
            {
                var gDual = catalog.CreateDefaultGeyserInstance("thermal_gas_fissure");
                gDual.FissureStageMode = "dual_cycle";
                gDual.GeotunerCount = 1;
                var resDual = WorkbenchCalculator.Analyze(catalog, new UserCustomModule { Geysers = new List<GeyserInstance> { gDual } }, new[] { "base", "industrial_rev" });

                var gGas = catalog.CreateDefaultGeyserInstance("thermal_gas_fissure");
                gGas.FissureStageMode = "gas_only";
                var resGas = WorkbenchCalculator.Analyze(catalog, new UserCustomModule { Geysers = new List<GeyserInstance> { gGas } }, new[] { "base", "industrial_rev" });

                var gDrill = catalog.CreateDefaultGeyserInstance("thermal_gas_fissure");
                gDrill.FissureStageMode = "drill_sulfur_only";
                var resDrill = WorkbenchCalculator.Analyze(catalog, new UserCustomModule { Geysers = new List<GeyserInstance> { gDrill } }, new[] { "base", "industrial_rev" });

                var spec = catalog.AllGeysers["thermal_gas_fissure"];
                AssertTrue("TwoStage.DualHasBoth",
                    resDual.NetOutputs.Any(r => r.MaterialId == spec.OutputMaterialId) &&
                    resDual.NetOutputs.Any(r => r.MaterialId == spec.TwoStageDrill.DrillOutputMaterialId),
                    "dual_cycle should emit both gas and drill output");
                AssertTrue("TwoStage.GasOnlyNoDrill",
                    resGas.NetOutputs.Any(r => r.MaterialId == spec.OutputMaterialId) &&
                    !resGas.NetOutputs.Any(r => r.MaterialId == spec.TwoStageDrill.DrillOutputMaterialId),
                    "gas_only should not emit drill output");
                AssertTrue("TwoStage.DrillOnlyNoGas",
                    !resDrill.NetOutputs.Any(r => r.MaterialId == spec.OutputMaterialId) &&
                    resDrill.NetOutputs.Any(r => r.MaterialId == spec.TwoStageDrill.DrillOutputMaterialId),
                    "drill_sulfur_only should not emit gas output");
                AssertTrue("TwoStage.DualGeotunerPower", resDual.PowerConsumedW > resGas.PowerConsumedW, "dual_cycle with geotuner should consume more power than gas_only");
                Console.WriteLine("  Checked [Extended.TwoStageDrillGeyser]: OK");
            }

            // 4. Plant CanPlantUseFlowerPot & CritterBoost
            if (catalog.Plants.TryGetValue("plant_mealwood", out var mealwood) &&
                catalog.Plants.TryGetValue("plant_bristle_blossom", out var bristle))
            {
                AssertTrue("Plant.MealwoodPottable", WorkbenchCalculator.CanPlantUseFlowerPot(catalog, mealwood), "mealwood should be pottable");
                AssertTrue("Plant.BristleNotPottable", !WorkbenchCalculator.CanPlantUseFlowerPot(catalog, bristle), "bristle blossom needs water so not pottable");
                var pModNormal = new UserCustomModule
                {
                    Plants = new List<ModulePlantItem> { new ModulePlantItem { Uid = "p1", PlantId = "plant_mealwood", Count = 4, Wild = false } }
                };
                var pModBoost = new UserCustomModule
                {
                    Plants = new List<ModulePlantItem> { new ModulePlantItem { Uid = "p2", PlantId = "plant_mealwood", Count = 4, Wild = false, CritterBoost = "grubgrub", FarmerTouch = true } }
                };
                var rNorm = WorkbenchCalculator.Analyze(catalog, pModNormal, new[] { "base" });
                var rBoost = WorkbenchCalculator.Analyze(catalog, pModBoost, new[] { "base" });
                AssertTrue("Plant.BoostIncreasesOutput", rBoost.NetOutputs[0].Net > rNorm.NetOutputs[0].Net * 2.4, "grubgrub + farmerTouch should scale output by 2.5x");
                AssertTrue("Plant.FarmerTouchConsumesFertilizer", rBoost.NetInputs.Any(r => r.MaterialId == "fertilizer"), "farmerTouch should consume fertilizer");
                Console.WriteLine("  Checked [Extended.PlantPotAndBoost]: OK");
            }

            // 5. ReverseBalancer (auto-ratio for oxygen & pearl->clampum)
            var revO2 = ReverseBalancer.Solve(catalog, "oxygen", 480.0, new[] { "base" }, maxDepth: 2, roundUp: true);
            AssertTrue("ReverseBalancer.O2HasElectrolyzer",
                revO2.AggregatedUnits.Any(u => u.Candidate.EntityId == "electrolyzer" && u.AppliedUnits >= 1),
                "expected electrolyzer for oxygen");
            var revMod = new UserCustomModule { Id = "rev-test", Name = "RevTest" };
            int applied = ReverseBalancer.ApplyToModule(catalog, revMod, revO2, new[] { "base" });
            AssertTrue("ReverseBalancer.ApplyAddsUnits", applied > 0 && revMod.Buildings.Count > 0, "expected ApplyToModule to add buildings");
            Console.WriteLine($"  Checked [Extended.ReverseBalancer]: OK ({revO2.AggregatedUnits.Count} unit types)");

            // 6. ColonyBalanceCalculator (duplicants + geyser dormancy buffer + food conversion)
            var colDoc = new PlannerExchangeDocument
            {
                EnabledDlcs = new List<string> { "base", "bionic" },
                Duplicants = new DuplicantConfig { NormalCount = 6, BionicCount = 2, FlydoCount = 2, NormalOxygenModifier = 1.0, IncludeDupeFoodKcal = true },
                Buildings = new List<BuildingEntry> { new BuildingEntry { InstanceId = "b1", BuildingId = "electrolyzer", Count = 1, UptimePercent = 100 } },
                Ranches = new List<RanchEntry> { new RanchEntry { InstanceId = "r1", CritterId = "stone_hatch", DietId = "igneous", Count = 8, TameHappy = true, EggMode = "hatch_drown" } },
                Geysers = new List<GeyserInstance> { catalog.CreateDefaultGeyserInstance("cool_steam_vent") },
                IncludeRanchesInLoop = true,
                IncludeGeysersInLoop = true
            };
            var gMetrics = ColonyBalanceCalculator.ComputeGeyserMetrics(catalog, colDoc.Geysers[0]);
            AssertTrue("Colony.GeyserBufferPositive", gMetrics != null && gMetrics.DormancyBufferKg > 0 && gMetrics.RecommendedReservoirs > 0, "expected positive dormancy buffer");
            var colBal = ColonyBalanceCalculator.ComputeColonyBalance(catalog, colDoc);
            AssertTrue("Colony.HasRowsAndO2", colBal.Rows.Count > 0 && colBal.PowerConsumedW > 0, "expected colony balance rows and power");
            var (_, foodSum) = ColonyBalanceCalculator.ComputeRanchingAndFarming(catalog, colDoc.Ranches, colDoc.Plants, colDoc.EnabledDlcs);
            AssertTrue("Colony.FoodConversionPositive", foodSum.TotalKcalPerCycle > 1000 && foodSum.SupportedDuplicants > 1.0, "expected positive barbecue kcal from 8 stone hatches");
            Console.WriteLine($"  Checked [Extended.ColonyBalanceAndFood]: OK (Food={foodSum.TotalKcalPerCycle:F0} kcal/cycle, Buffer={gMetrics.DormancyBufferKg:F0} kg)");

            // 7. Extended catalog metadata (freezeTemp, boilTemp, plantEnvSpecs, buildingDetails)
            AssertTrue("Catalog.WaterTemps", catalog.AllMaterials.TryGetValue("water", out var waterMat) && waterMat.FreezeTemp.HasValue && waterMat.BoilTemp.HasValue, "water should have freezeTemp and boilTemp");
            AssertTrue("Catalog.PlantEnvSpecs", catalog.Raw.PlantEnvSpecs != null && catalog.Raw.PlantEnvSpecs.Count >= 30, $"expected >=30 plantEnvSpecs, got {catalog.Raw.PlantEnvSpecs?.Count ?? 0}");
            AssertTrue("Engine.BuildingDetails", autoRes.BuildingDetails != null && autoRes.BuildingDetails.Count == 3, "expected 3 buildingDetails in autoMod");
            AssertTrue("Catalog.NewExtendedCollections",
                catalog.FoodRecipes.Count >= 5 &&
                catalog.ColonyPresets.Count >= 4 &&
                catalog.WikiSubgraphPresets.Count >= 5 &&
                catalog.DlcRouteShortcuts.Count >= 5 &&
                catalog.GraphExtraLinks.Count >= 30 &&
                catalog.IrSubmodules.Count == 8,
                $"Food={catalog.FoodRecipes.Count}, Presets={catalog.ColonyPresets.Count}, Subgraphs={catalog.WikiSubgraphPresets.Count}, Links={catalog.GraphExtraLinks.Count}, IRSub={catalog.IrSubmodules.Count}");
            Console.WriteLine($"  Checked [Extended.CatalogMetadataAndDetails]: OK ({catalog.FoodRecipes.Count} food recipes, {catalog.ColonyPresets.Count} colony presets, {catalog.GraphExtraLinks.Count} graph extra links)");

            // 8. Food processing chain & reverse ranching planner
            var bbq = catalog.FoodRecipeMap["barbeque"];
            var foodChain = FoodAndRanchPlanner.ComputeFoodProcessingChain(catalog, bbq, new Dictionary<string, double> { { "meat", 4.0 } });
            AssertTrue("FoodChain.Barbeque", foodChain != null && Math.Abs(foodChain.PotentialKcalPerCycle - 8000.0) < 1.0 && foodChain.AllSupplied, "4kg meat -> 8000 kcal bbq");
            var revPlan = FoodAndRanchPlanner.ComputeReverseRanchPlan(catalog, 12, "barbeque", true);
            AssertTrue("ReverseRanch.12Dupes", revPlan != null && revPlan.CritterCount > 0 && revPlan.StablesCount96Tile > 0, "expected valid reverse ranch plan for 12 dupes");
            Console.WriteLine($"  Checked [Extended.FoodChainAndReverseRanch]: OK (12 dupes bbq -> {revPlan.CritterName} x{revPlan.CritterCount})");

            // 9. Critter startup simulation (1 egg -> steady state)
            var shSpec = catalog.Critters["stone_hatch"];
            var simNat = FoodAndRanchPlanner.SimulateCritterStartupToSteadyState(catalog, shSpec, 8, true, true, "hatch_drown", "natural");
            var simInc = FoodAndRanchPlanner.SimulateCritterStartupToSteadyState(catalog, shSpec, 8, true, true, "hatch_drown", "incubator_lullaby");
            AssertTrue("StartupSim.ValidAndFasterWithLullaby",
                simNat.CanSimulate && simNat.SteadyStateCycle.HasValue && simInc.SteadyStateCycle.HasValue && simInc.SteadyStateCycle.Value < simNat.SteadyStateCycle.Value,
                $"natural={simNat.SteadyStateCycle}, lullaby={simInc.SteadyStateCycle}");
            Console.WriteLine($"  Checked [Extended.CritterStartupSim]: OK (natural={simNat.SteadyStateCycle}c vs lullaby={simInc.SteadyStateCycle}c)");

            // 10. Full Data Audit Engine (base + all DLCs + IR should have 0 errors)
            var auditAll = DataAuditEngine.RunFullDataAudit(catalog, new[] { "base", "spaced_out", "frosty", "bionic", "prehistoric", "aquatic", "industrial_rev" });
            AssertTrue("DataAudit.ZeroErrors", auditAll.ErrorCount == 0 && auditAll.TotalChecks > 200, $"errors={auditAll.ErrorCount}, checks={auditAll.TotalChecks}");
            Console.WriteLine($"  Checked [Extended.DataAuditEngine]: OK ({auditAll.TotalChecks} checks, {auditAll.PassCount} pass, {auditAll.InfoCount} info, {auditAll.WarnCount} warn, {auditAll.ErrorCount} error)");

            // 11. ReverseBalancer per-tier override + replaceExisting + Markdown Report + Graph Export
            var revWithOverride = ReverseBalancer.Solve(catalog, "oxygen", 600.0, new[] { "base" }, maxDepth: 2, roundUp: true,
                producerOverrides: new Dictionary<string, string> { { "water", "__external__" } });
            AssertTrue("ReverseBalancer.OverrideExternal", revWithOverride.Steps.Any(s => s.MaterialId == "water" && s.StoppedReason == "external"), "expected water overridden to external");
            int replacedCount = ReverseBalancer.ApplyToModule(catalog, revMod, revWithOverride, new[] { "base" }, replaceExisting: true);
            AssertTrue("ReverseBalancer.ReplaceMode", replacedCount > 0 && revMod.Buildings.Count == 1, $"expected 1 building after replace, got {revMod.Buildings.Count}");

            // Per-entity attribution & Markdown report
            AssertTrue("Colony.PerEntityAttribution", colBal.Rows.Any(r => r.Sources.Any(s => s.Label.Contains("电解")) || r.Sinks.Any(s => s.Label.Contains("复制人"))), "expected per-entity source/sink labels");
            colDoc.Stockpiles["water"] = 12000;
            string md = ColonyBalanceCalculator.GenerateMarkdownReport(catalog, colDoc, colBal);
            AssertTrue("Colony.MarkdownReport", md.Contains("# 缺氧 ONI U60") && md.Contains("## 1. 物质收支汇总") && md.Contains("## 2. 生产建筑清单"), "invalid markdown report");

            // Graph export (Mermaid & DOT)
            var mmd = GraphExportEngine.ExportMermaid(
                new[] { new ExportGraphNode { Id = "mat:water", Label = "水", Kind = "material" }, new ExportGraphNode { Id = "bld:electrolyzer", Label = "电解器", Kind = "building" } },
                new[] { new ExportGraphEdge { Source = "mat:water", Target = "bld:electrolyzer", Label = "600 kg/c", Relation = "consumes" } });
            var dot = GraphExportEngine.ExportDot(
                new[] { new ExportGraphNode { Id = "mat:water", Label = "水", Kind = "material" } },
                new ExportGraphEdge[0]);
            AssertTrue("GraphExport.MermaidAndDot", mmd.StartsWith("flowchart LR") && dot.StartsWith("digraph ONI_ProductionGraph"), "invalid graph export output");
            Console.WriteLine("  Checked [Extended.OverridesMarkdownAndGraphExport]: OK");

            // 12. Regression tests for Mod/Web parity fixes (#3, #4, #7, #8, #9, #10, #11)
            var allDlcs = new[] { "base", "spaced_out", "frosty", "bionic", "prehistoric", "aquatic" };
            var fullBldMap = catalog.GetActiveBuildingMap(allDlcs);

            // #4: MachineGroup populated in shared/catalog.json for multi-recipe buildings
            AssertTrue("Catalog.MultiRecipeMachineGroup",
                fullBldMap.TryGetValue("plant_pulverizer_phyto", out var pulv) && !string.IsNullOrEmpty(pulv.MachineGroup) &&
                fullBldMap.Values.Count(b => b.MachineGroup == pulv.MachineGroup) >= 2 &&
                fullBldMap.TryGetValue("metal_refinery_steel", out var refSteel) && !string.IsNullOrEmpty(refSteel.MachineGroup),
                "expected MachineGroup to be populated on plant_pulverizer and metal_refinery");

            // #8: Unlimited phase-change building does not clamp at 100% or report Overloaded
            if (fullBldMap.ContainsKey("salt_water_boiler"))
            {
                var swGeyser = catalog.CreateDefaultGeyserInstance("salt_water_geyser");
                swGeyser.GeotunerCount = 0; // liquid salt water 1800 kg/c vs boiler base 600 kg/c = 300%
                var phaseMod = new UserCustomModule
                {
                    Id = "test-phase-unlimited",
                    Name = "PhaseUnlimited",
                    Geysers = new List<GeyserInstance> { swGeyser },
                    Buildings = new List<BuildingEntry>
                    {
                        new BuildingEntry { InstanceId = "boil1", BuildingId = "salt_water_boiler", Count = 1, UptimePercent = 100, AutoDutyFromFlow = true }
                    }
                };
                var phaseRes = WorkbenchCalculator.Analyze(catalog, phaseMod, allDlcs);
                var boilDet = phaseRes.BuildingDetails["boil1"];
                AssertTrue("PhaseChange.UnlimitedNoOverload",
                    boilDet.IsUnlimitedPhaseChange && !boilDet.Overloaded && boilDet.EffectiveDutyPct > 150.0,
                    $"unlimited={boilDet.IsUnlimitedPhaseChange}, overloaded={boilDet.Overloaded}, duty={boilDet.EffectiveDutyPct}");
            }

            // #7: 5-tuner Salt Water Geyser directly boils into Steam (93%) + Salt (7%) with turbine power
            var sw5 = catalog.CreateDefaultGeyserInstance("salt_water_geyser");
            sw5.GeotunerCount = 5;
            var sw5Metrics = ColonyBalanceCalculator.ComputeGeyserMetrics(catalog, sw5);
            AssertTrue("Geyser.SaltWater5TunerPhaseChange",
                sw5Metrics != null && sw5Metrics.PhaseChanged && sw5Metrics.TunedTempC >= 190.0 &&
                sw5Metrics.EffectiveOutputs.Any(o => o.MaterialId == "steam" && o.AmountPerCycle > 1000) &&
                sw5Metrics.EffectiveOutputs.Any(o => o.MaterialId == "salt" && o.AmountPerCycle > 50) &&
                sw5Metrics.PotentialTurbineW > 500.0,
                $"phase={sw5Metrics?.PhaseChanged}, temp={sw5Metrics?.TunedTempC}, turbineW={sw5Metrics?.PotentialTurbineW}");

            // #3: Ovolene processor (提炼器) manual FlowSuggestedDutyPct + ByproductConflictHint
            if (fullBldMap.ContainsKey("ovolene_processor") && catalog.Critters.ContainsKey("seaquine"))
            {
                var ovoConflictMod = new UserCustomModule
                {
                    Id = "test-ovo-conflict",
                    Name = "OvoConflict",
                    Critters = new List<ModuleCritterItem>
                    {
                        new ModuleCritterItem
                        {
                            Uid = "sq1",
                            CritterId = "seaquine",
                            DietId = catalog.Critters["seaquine"].Diets[0].Id,
                            Count = 4,
                            TameHappy = true,
                            AquaticGroomed = true,
                            SeaquineMilkMode = "sustain_milk",
                            ProcessingOptions = new Dictionary<string, string> { { "ovolene", "ovolene_to_caviar" } }
                        }
                    },
                    Buildings = new List<BuildingEntry>
                    {
                        new BuildingEntry { InstanceId = "op1", BuildingId = "ovolene_processor", Count = 1, UptimePercent = 100, AutoDutyFromFlow = true }
                    }
                };
                var ovoRes = WorkbenchCalculator.Analyze(catalog, ovoConflictMod, allDlcs);
                var opDet = ovoRes.BuildingDetails["op1"];
                AssertTrue("Ovolene.ConflictHintDetected", !string.IsNullOrEmpty(opDet.ByproductConflictHint), "expected ByproductConflictHint when seaquine already processes ovolene");
            }

            // #9: ReverseBalancer primary_only expands only primary input, keeping secondary inputs external
            var revPrimary = ReverseBalancer.Solve(catalog, "steel", 1500.0, allDlcs, maxDepth: 2, roundUp: true, expandMode: "primary_only");
            var revDepth1 = revPrimary.Steps.Where(s => s.Depth == 1).ToList();
            AssertTrue("ReverseBalancer.PrimaryOnlySingleInternal",
                revDepth1.Count >= 2 && revDepth1.Count(s => s.SelectedProducer != null) == 1,
                $"depth1 count={revDepth1.Count}, internal={revDepth1.Count(s => s.SelectedProducer != null)}");

            // #10 & #11: Lumb eats ovagro_fig from plant_ovagro_vine (2 vines = 16 figs/c = 4 lumbs) + LoopKind/LiveGrazingLoops
            if (catalog.Critters.ContainsKey("lumb") && catalog.Plants.ContainsKey("plant_ovagro_vine"))
            {
                var lumbMod = new UserCustomModule
                {
                    Id = "test-lumb-loop",
                    Name = "LumbLoop",
                    Critters = new List<ModuleCritterItem>
                    {
                        new ModuleCritterItem { Uid = "sl1", CritterId = "lumb", DietId = catalog.Critters["lumb"].Diets[0].Id, Count = 4, TameHappy = true },
                        new ModuleCritterItem
                        {
                            Uid = "dr1",
                            CritterId = "drecko",
                            DietId = catalog.Critters["drecko"].Diets.First(d => d.LivePlant?.PlantId == "plant_mealwood").Id,
                            Count = 2,
                            TameHappy = true
                        }
                    },
                    Plants = new List<ModulePlantItem>
                    {
                        new ModulePlantItem { Uid = "ov1", PlantId = "plant_ovagro_vine", Count = 2, Wild = false },
                        new ModulePlantItem { Uid = "mw1", PlantId = "plant_mealwood", Count = 4, Wild = false }
                    }
                };
                var lumbRes = WorkbenchCalculator.Analyze(catalog, lumbMod, allDlcs);
                var figLoop = lumbRes.InternalFlows.FirstOrDefault(f => f.MaterialId == "ovagro_fig");
                AssertTrue("BioLoop.LumbOvagroFigEatHarvest",
                    figLoop != null && figLoop.LoopKind == "eat_harvest" && Math.Abs(figLoop.InternalUsed - 16.0) < 0.2,
                    $"figLoop={figLoop?.InternalUsed}, kind={figLoop?.LoopKind}");
                AssertTrue("BioLoop.DreckoLiveGrazingDetected",
                    lumbRes.LiveGrazingLoops.Any(g => g.CritterId == "drecko" && g.PlantId == "plant_mealwood"),
                    "expected live grazing loop for drecko + plant_mealwood");
            }
            Console.WriteLine("  Checked [Extended.ParityFixes12]: OK");

            // #13: Egg-based & Omelette-variant reverse balancing uses critters (never egg_cracker) & closes Workbench loop
            var quicheOverrides = new Dictionary<string, string> { { "food_kcal", "bld:gas_range_mushroom_quiche" } };
            var revQuiche = ReverseBalancer.Solve(catalog, "food_kcal", 6400.0, allDlcs, maxDepth: 3, roundUp: true, producerOverrides: quicheOverrides, expandMode: "all");
            var rawEggStep = revQuiche.Steps.FirstOrDefault(s => s.MaterialId == "raw_egg");
            AssertTrue("ReverseBalancer.QuicheRawEggUsesCritter",
                rawEggStep != null && rawEggStep.SelectedProducer != null && rawEggStep.SelectedProducer.Kind == "critter" &&
                !revQuiche.AggregatedUnits.Any(u => u.Candidate.EntityId == "egg_cracker"),
                $"rawEggSelected={rawEggStep?.SelectedKey}");

            var quicheOmOverrides = new Dictionary<string, string> { { "food_kcal", "bld:gas_range_mushroom_quiche_omelette" } };
            var revQuicheOm = ReverseBalancer.Solve(catalog, "food_kcal", 6400.0, allDlcs, maxDepth: 3, roundUp: true, producerOverrides: quicheOmOverrides, expandMode: "all");
            var omStep = revQuicheOm.Steps.FirstOrDefault(s => s.MaterialId == "omelette");
            AssertTrue("ReverseBalancer.QuicheOmeletteUsesBinHeatCritter",
                omStep != null && omStep.SelectedProducer != null && omStep.SelectedProducer.Kind == "critter" &&
                omStep.SelectedProducer.EggMode == "bin_heat_omelette",
                $"omSelected={omStep?.SelectedKey}, eggMode={omStep?.SelectedProducer?.EggMode}");
            var quicheOmMod = new UserCustomModule { Id = "test-quiche-om", Name = "QuicheOmTest" };
            ReverseBalancer.ApplyToModule(catalog, quicheOmMod, revQuicheOm, allDlcs);
            var quicheOmAnalysis = WorkbenchCalculator.Analyze(catalog, quicheOmMod, allDlcs);
            AssertTrue("Workbench.QuicheOmeletteClosesLoop",
                quicheOmAnalysis.InternalFlows.Any(f => f.MaterialId == "omelette" && f.InternalUsed > 0.1),
                "expected omelette internal loop closure between bin_heat_omelette critter and gas_range_mushroom_quiche_omelette");

            var omeletteOverrides = new Dictionary<string, string> { { "food_kcal", "bld:electric_grill_omelette" } };
            var revAutoOmelette = ReverseBalancer.Solve(catalog, "food_kcal", 8400.0, allDlcs, maxDepth: 3, roundUp: true, producerOverrides: omeletteOverrides, expandMode: "all", autoHeatOmelette: true);
            AssertTrue("ReverseBalancer.AutoHeatOmeletteZeroPower",
                revAutoOmelette.AggregatedUnits.Any(u => u.Candidate.Kind == "critter" && u.Candidate.EggMode == "bin_heat_omelette") &&
                !revAutoOmelette.AggregatedUnits.Any(u => u.Candidate.EntityId == "electric_grill_omelette") &&
                Math.Abs(revAutoOmelette.NetPowerW) < 1e-3,
                $"units={revAutoOmelette.AggregatedUnits.Count}, power={revAutoOmelette.NetPowerW}");
            Console.WriteLine("  Checked [Extended.CritterEggAndAutoOmelette]: OK");

            // #14: Non-50/50 egg mass & eggShellRatio parity (Beakon/Pacu/Snail/Squid = 0 shell; Jawbo/Orehull = 1/3 shell; Gnit = 0; Crab = 1/1)
            var beakonMod = new UserCustomModule { Id = "test-beakon-egg", Name = "BeakonEggTest" };
            beakonMod.Critters.Add(new ModuleCritterItem
            {
                Uid = "c-beakon",
                CritterId = "beakon",
                DietId = "phosphorite_beakon",
                Count = 4,
                TameHappy = true,
                AquaticGroomed = true,
                EggMode = "bin_heat_omelette",
                HappinessBonus = 6
            });
            var beakonAnalysis = WorkbenchCalculator.Analyze(catalog, beakonMod, allDlcs);
            AssertTrue("CritterEgg.BeakonZeroShellFullRawEgg",
                Math.Abs(beakonAnalysis.CritterSummary.RawEggKgPerCycle - 3.64) < 0.02 &&
                Math.Abs(beakonAnalysis.CritterSummary.EggShellKgPerCycle) < 1e-6 &&
                Math.Abs(beakonAnalysis.CritterSummary.PacuFilletKgPerCycle - 0.16) < 0.01,
                $"rawEgg={beakonAnalysis.CritterSummary.RawEggKgPerCycle}, shell={beakonAnalysis.CritterSummary.EggShellKgPerCycle}, fillet={beakonAnalysis.CritterSummary.PacuFilletKgPerCycle}");
            // Beakon-only surface-air happiness: cap +8 (28x) for beakon, +6 (23.5x) for everyone else
            AssertTrue("Happiness.CapBeakon8", WorkbenchCalculator.GetMaxHappinessBonus("beakon") == 8, "beakon cap");
            AssertTrue("Happiness.CapOthers6", WorkbenchCalculator.GetMaxHappinessBonus("pacu") == 6, "pacu cap");
            var beakonSpec = catalog.Critters["beakon"];
            var beakonMax = WorkbenchCalculator.ComputeCritterMetricsForItem(catalog, beakonSpec, 1, true, true, "crack_grill_omelette", "natural", "sustain_milk", 8);
            var pacuSpec = catalog.Critters["pacu"];
            var pacu8 = WorkbenchCalculator.ComputeCritterMetricsForItem(catalog, pacuSpec, 1, true, true, "crack_grill_omelette", "natural", "sustain_milk", 8);
            var pacu6 = WorkbenchCalculator.ComputeCritterMetricsForItem(catalog, pacuSpec, 1, true, true, "crack_grill_omelette", "natural", "sustain_milk", 6);
            AssertTrue("Happiness.BeakonPlus8Is28x",
                Math.Abs(beakonMax.TotalEggsPerCycle - beakonSpec.EggsPerCycleWild * 28 * 0.8) < 1e-6, $"total={beakonMax.TotalEggsPerCycle}");
            AssertTrue("Happiness.OthersStillClampedAt6",
                Math.Abs(pacu8.TotalEggsPerCycle - pacu6.TotalEggsPerCycle) < 1e-9, $"p8={pacu8.TotalEggsPerCycle}, p6={pacu6.TotalEggsPerCycle}");
            Console.WriteLine("  Checked [Extended.NonStandardEggRatios]: OK");

            // #15: Glo Squid drops 12 kg squid_meat (800 kcal/kg) & LightBug drops 5 kg natural_resin only in crack_grill_omelette
            var squidMod = new UserCustomModule { Id = "test-squid-meat", Name = "SquidMeatTest" };
            squidMod.Critters.Add(new ModuleCritterItem { Uid = "c-squid", CritterId = "glo_squid", DietId = "tublia_glo_squid", Count = 1, TameHappy = true, AquaticGroomed = true, EggMode = "hatch_starve" });
            var squidAnalysis = WorkbenchCalculator.Analyze(catalog, squidMod, allDlcs);
            AssertTrue("CritterMeat.GloSquidUsesSquidMeat",
                squidAnalysis.CritterSummary.SquidMeatKgPerCycle > 1.0 &&
                Math.Abs(squidAnalysis.CritterSummary.PacuFilletKgPerCycle) < 1e-6,
                $"squidMeat={squidAnalysis.CritterSummary.SquidMeatKgPerCycle}, fillet={squidAnalysis.CritterSummary.PacuFilletKgPerCycle}");

            var bugCrackMod = new UserCustomModule { Id = "test-bug-crack", Name = "BugCrackTest" };
            bugCrackMod.Critters.Add(new ModuleCritterItem { Uid = "c-bug", CritterId = "shine_bug", DietId = "phosphorite_shine", Count = 4, TameHappy = true, EggMode = "crack_grill_omelette" });
            var bugCrackAnalysis = WorkbenchCalculator.Analyze(catalog, bugCrackMod, allDlcs);
            AssertTrue("CritterEgg.LightBugCrackDropsResin",
                bugCrackAnalysis.NetOutputs.Any(r => r.MaterialId == "natural_resin" && r.Net > 1.0),
                "expected natural_resin output from shine_bug in crack_grill_omelette mode");

            var bugBinMod = new UserCustomModule { Id = "test-bug-bin", Name = "BugBinTest" };
            bugBinMod.Critters.Add(new ModuleCritterItem { Uid = "c-bug-b", CritterId = "shine_bug", DietId = "phosphorite_shine", Count = 4, TameHappy = true, EggMode = "bin_heat_omelette" });
            var bugBinAnalysis = WorkbenchCalculator.Analyze(catalog, bugBinMod, allDlcs);
            AssertTrue("CritterEgg.LightBugBinHeatNoResin",
                !bugBinAnalysis.NetOutputs.Any(r => r.MaterialId == "natural_resin" && r.Net > 0.01),
                "expected NO natural_resin output from shine_bug in bin_heat_omelette mode");
            Console.WriteLine("  Checked [Extended.SquidMeatAndLightBugResin]: OK");

            // #14: NuclearPowerEngine (Official Wiki 4-temp calibration, 1,000 kg/c waste, 0 g/s makeup, Aquatuner 6/11/12 ratios, CLRR)
            var nucWiki200 = NuclearPowerEngine.Compute(new NuclearCalcInput { ReactorType = "research_reactor", ReactorCount = 1, WaterFlowPerReactorGs = 5000, WaterInletTempC = 30, SteamRoomTempC = 200, UseAquatunerCooling = true, CoolantType = "polluted_water" }, allDlcs);
            AssertTrue("Nuclear.WikiWasteAndZeroMakeup",
                Math.Abs(nucWiki200.PerReactor.NuclearWasteKgPerCycle - 1000.0) < 0.1 &&
                Math.Abs(nucWiki200.Total.NetWaterMakeupGs) < 1e-6,
                $"waste={nucWiki200.PerReactor.NuclearWasteKgPerCycle}, makeup={nucWiki200.Total.NetWaterMakeupGs}");

            var expectedWiki = new Dictionary<int, double> { { 250, 5.66 }, { 225, 7.04 }, { 200, 9.07 }, { 175, 12.38 } };
            foreach (var row in nucWiki200.WikiCalibrationRows)
            {
                AssertNear($"Nuclear.WikiCalibration.{row.SteamTempC}C", expectedWiki[row.SteamTempC], row.PureVanillaTurbines, 0.05);
            }

            var aqPw = nucWiki200.Total.VanillaTurbine.AquatunerMatrix.First(m => m.Id == "polluted_water");
            var aqNw = nucWiki200.Total.VanillaTurbine.AquatunerMatrix.First(m => m.Id == "nuclear_waste");
            var aqSc = nucWiki200.Total.VanillaTurbine.AquatunerMatrix.First(m => m.Id == "super_coolant");
            AssertTrue("Nuclear.AquatunerTurbineRatios200C",
                aqPw.SafeTurbinesPerUnit == 6 && aqNw.SafeTurbinesPerUnit == 11 && aqSc.SafeTurbinesPerUnit == 12,
                $"pw={aqPw.SafeTurbinesPerUnit}, nw={aqNw.SafeTurbinesPerUnit}, sc={aqSc.SafeTurbinesPerUnit}");

            var nucClrr = NuclearPowerEngine.Compute(new NuclearCalcInput { ReactorType = "research_reactor", ReactorCount = 1, WaterFlowPerReactorGs = 1500, WaterInletTempC = 95, SteamRoomTempC = 200, UseAquatunerCooling = true, CoolantType = "nuclear_waste" }, allDlcs);
            AssertTrue("Nuclear.ClrrBoostsHeatAndPower",
                nucClrr.PerReactor.TotalHeatKdtu > nucWiki200.PerReactor.TotalHeatKdtu * 2.2 &&
                nucClrr.Total.VanillaTurbine.NetPowerW > 18000.0 &&
                nucClrr.Total.IrSmallTurbine.TotalWidthTiles < nucClrr.Total.VanillaTurbine.TotalWidthTiles,
                $"clrrHeat={nucClrr.PerReactor.TotalHeatKdtu:F1}, clrrNet={nucClrr.Total.VanillaTurbine.NetPowerW:F1}");

            var solvedInput = NuclearPowerEngine.SolveForTargetNetPower(18000.0, nucClrr.Input, allDlcs);
            var solvedPlan = NuclearPowerEngine.Compute(solvedInput, allDlcs);
            AssertTrue("Nuclear.ReversePowerSolverConverges",
                Math.Abs(solvedPlan.Total.SelectedTurbine.NetPowerW - 18000.0) < 400.0,
                $"target=18000, solved={solvedPlan.Total.SelectedTurbine.NetPowerW:F1} ({solvedInput.ReactorCount}x {solvedInput.WaterFlowPerReactorGs} g/s)");
            Console.WriteLine($"  Checked [Extended.NuclearPowerEngine]: OK (Wiki200Pure={nucWiki200.Total.VanillaTurbine.PureCountByHeat:F2}, CLRR1500Net={nucClrr.Total.VanillaTurbine.NetPowerW:F0}W)");

            // #15: Multi-fuel IR generators, solid-to-liquid thermal melters, and multi-stage building toggles
            AssertTrue("Catalog.SmallPetGenEthanolExists", irMap.ContainsKey("ir_custom_petroleum_generator_ethanol") && irMap.ContainsKey("ir_custom_petroleum_generator_biodiesel"),
                "missing ethanol/biodiesel recipes for ir_custom_petroleum_generator");
            AssertTrue("Catalog.SolidToLiquidMeltersExist",
                baseMap.ContainsKey("brine_ice_melter") && baseMap.ContainsKey("solid_co2_melter") && baseMap.ContainsKey("copper_ore_melter"),
                "missing solid-to-liquid thermal_phase melter recipes");
            AssertTrue("Catalog.BrineIceMelterUnlimited", WorkbenchCalculator.IsUnlimitedPhaseChange(baseMap["brine_ice_melter"]),
                "brine_ice_melter must be unlimited thermal_phase");

            var rawGasFullMod = new UserCustomModule
            {
                Id = "test-raw-gas-full",
                Name = "RawGasFull",
                Buildings = new List<BuildingEntry>
                {
                    new BuildingEntry { InstanceId = "rg1", BuildingId = "ir_raw_gas_refinery_staged", Count = 1, UptimePercent = 100 }
                }
            };
            var allDlcsWithIr = new[] { "base", "spaced_out", "frosty", "bionic", "prehistoric", "aquatic", "industrial_rev" };
            var rawGasFullRes = WorkbenchCalculator.Analyze(catalog, rawGasFullMod, allDlcsWithIr);
            AssertNear("Stages.RawGasFull.Power", 640.0, rawGasFullRes.PowerConsumedW, 0.5);
            AssertTrue("Stages.RawGasFull.ConsumesNitricAcid", rawGasFullRes.NetInputs.Any(r => r.MaterialId == "nitric_acid" && Math.Abs(r.Net - (-90.0)) < 0.2),
                "expected full 3-stage raw gas refinery to consume 90 kg/c nitric_acid");

            var rawGasNoS3Mod = new UserCustomModule
            {
                Id = "test-raw-gas-no-s3",
                Name = "RawGasNoStage3",
                Buildings = new List<BuildingEntry>
                {
                    new BuildingEntry
                    {
                        InstanceId = "rg2",
                        BuildingId = "ir_raw_gas_refinery_staged",
                        Count = 1,
                        UptimePercent = 100,
                        EnabledStages = new List<string> { "stage_1", "stage_2" }
                    }
                }
            };
            var rawGasNoS3Res = WorkbenchCalculator.Analyze(catalog, rawGasNoS3Mod, allDlcsWithIr);
            // Verified against decomp_ir: single EnergyConsumer draws full nameplate 640W whenever any stage runs
            AssertNear("Stages.RawGasNoS3.Power", 640.0, rawGasNoS3Res.PowerConsumedW, 0.5);
            AssertTrue("Stages.RawGasNoS3.NoNitricAcid", !rawGasNoS3Res.NetInputs.Any(r => r.MaterialId == "nitric_acid"),
                "expected Stage 3 OFF to stop consuming nitric_acid");
            AssertTrue("Stages.RawGasNoS3.OutputsSourGas", rawGasNoS3Res.NetOutputs.Any(r => r.MaterialId == "sour_gas" && Math.Abs(r.Net - 360.0) < 0.2),
                "expected Stage 3 OFF to expose 360 kg/c sour_gas output");

            var crudeStage1Mod = new UserCustomModule
            {
                Id = "test-crude-s1",
                Name = "CrudeOilStage1Only",
                Buildings = new List<BuildingEntry>
                {
                    new BuildingEntry
                    {
                        InstanceId = "co1",
                        BuildingId = "ir_crude_oil_refinery_staged",
                        Count = 1,
                        UptimePercent = 100,
                        EnabledStages = new List<string> { "stage_1" }
                    }
                }
            };
            var crudeStage1Res = WorkbenchCalculator.Analyze(catalog, crudeStage1Mod, allDlcsWithIr);
            // Verified against decomp_ir: single EnergyConsumer draws full nameplate 960W whenever any stage runs
            AssertNear("Stages.CrudeS1.Power", 960.0, crudeStage1Res.PowerConsumedW, 0.5);
            AssertTrue("Stages.CrudeS1.OutputsNaphtha", crudeStage1Res.NetOutputs.Any(r => r.MaterialId == "naphtha" && Math.Abs(r.Net - 1500.0) < 0.5),
                "expected Crude Oil Refinery Stage 1 only to expose 1500 kg/c naphtha");

            // Heat overhaul regression checks: refinery coolant heat + closed AT+ST coupling + turbine net heat deletion
            var steelRefMod = new UserCustomModule
            {
                Id = "test-heat-refinery",
                Name = "SteelRefineryHeat",
                Buildings = new List<BuildingEntry>
                {
                    new BuildingEntry { InstanceId = "mr1", BuildingId = "metal_refinery_steel", Count = 1, UptimePercent = 100 }
                }
            };
            var steelRefVanilla = WorkbenchCalculator.Analyze(catalog, steelRefMod, allDlcs);
            AssertNear("Heat.VanillaSteelRefinery.NetHeat", 2355.11, steelRefVanilla.NetHeatKdtu, 0.5);
            AssertNear("Heat.VanillaSteelRefinery.CoolantHeat", 2339.11, steelRefVanilla.CoolingAnalysis.CoolantHeatKdtu, 0.5);
            AssertNear("Heat.VanillaSteelRefinery.ClosedLoopTurbines", 2339.11 / WorkbenchCalculator.SteamTurbineNetHeatKdtu, steelRefVanilla.CoolingAnalysis.ExactTurbines, 0.02);
            var steelRefIr = WorkbenchCalculator.Analyze(catalog, steelRefMod, allDlcsWithIr);
            AssertNear("Heat.IrSteelRefinery.NetHeat", 709.68, steelRefIr.NetHeatKdtu, 0.5);
            var turbineMod = new UserCustomModule
            {
                Id = "test-heat-turbine",
                Name = "TurbineNetHeat",
                Buildings = new List<BuildingEntry>
                {
                    new BuildingEntry { InstanceId = "st1", BuildingId = "steam_turbine_closed_loop", Count = 1, UptimePercent = 100 }
                }
            };
            var turbineRes = WorkbenchCalculator.Analyze(catalog, turbineMod, allDlcs);
            AssertNear("Heat.SteamTurbine.NetDeletion", -785.83, turbineRes.NetHeatKdtu, 0.1);
            Console.WriteLine("  Checked [Extended.HeatOverhaulAndCoolantLoop]: OK");
            Console.WriteLine("  Checked [Extended.MultiFuelMeltersAndStages]: OK");

            // #16: Two-tier recipe clustering & single-machine multi-recipe scheduling
            var expellerSiblings = irMap.Values.Where(b => b.MachineGroup == "ir_expeller_press").ToList();
            var expellerClusters = RecipeGroupingHelper.BuildOutputClusters(catalog, expellerSiblings, new HashSet<string> { "sweatcorn" });
            AssertTrue("RecipeGrouping.ExpellerPressMergesOil",
                expellerClusters.Any(c => c.IsMerged && c.Routes.Count >= 5 && c.Routes[0].DistinguishingInputMatId == "sweatcorn"),
                $"expected ir_expeller_press vegetable oil recipes to merge & float sweatcorn to top (clusters={expellerClusters.Count})");

            var grillSiblings = baseMap.Values.Where(b => b.MachineGroup == "electric_grill").ToList();
            var grillClusters = RecipeGroupingHelper.BuildOutputClusters(catalog, grillSiblings);
            AssertTrue("RecipeGrouping.FoodKcalNotMerged",
                grillClusters.All(c => !c.IsMerged),
                "expected electric_grill food_kcal dishes to remain unmerged");

            var kilnSiblings = allDlcs != null ? irMap.Values.Where(b => b.MachineGroup == "kiln").ToList() : new List<BuildingRecipe>();
            var kilnClusters = RecipeGroupingHelper.BuildOutputClusters(catalog, kilnSiblings);
            AssertTrue("RecipeGrouping.KilnMergesRefinedCarbon",
                kilnClusters.Any(c => c.IsMerged && c.Routes.Count >= 2),
                $"expected kiln sibling recipes with same output to merge (clusters={kilnClusters.Count})");

            // Multi-recipe 1-machine overload capping: 70% + 50% = 120% -> scale 100/120 -> 58.33% + 41.67%
            var multiMod = new UserCustomModule
            {
                Id = "test-multi-recipe",
                Name = "MultiRecipeOverload",
                Buildings = new List<BuildingEntry>
                {
                    new BuildingEntry
                    {
                        InstanceId = "mr1",
                        BuildingId = "kiln_carbon",
                        Count = 1,
                        UptimePercent = 70,
                        ExtraRecipes = new List<BuildingRecipeSlot>
                        {
                            new BuildingRecipeSlot
                            {
                                BuildingId = "kiln_ceramic",
                                UptimePercent = 50,
                                AutoDutyFromFlow = false
                            }
                        }
                    }
                }
            };
            var multiRes = WorkbenchCalculator.Analyze(catalog, multiMod, allDlcs);
            var mrDetail = multiRes.BuildingDetails["mr1"];
            AssertTrue("MultiRecipe.OverloadDetected",
                mrDetail.Overloaded && Math.Abs(mrDetail.RawTotalDemandPct - 120.0) < 0.05 && mrDetail.RecommendedCount == 2,
                $"overloaded={mrDetail.Overloaded}, raw={mrDetail.RawTotalDemandPct:F2}, rec={mrDetail.RecommendedCount}");
            AssertNear("MultiRecipe.OverloadScale", 100.0 / 120.0, mrDetail.OverloadScale, 0.002);
            AssertNear("MultiRecipe.EffectiveDutyCapped", 100.0, mrDetail.EffectiveDutyPct, 0.05);
            AssertTrue("MultiRecipe.SlotDetailsCount", mrDetail.SlotDetails != null && mrDetail.SlotDetails.Count == 2,
                $"slotDetails={mrDetail.SlotDetails?.Count ?? 0}");

            // One-click scale to 2 machines resolves overload cleanly and halves manual duties (70->35, 50->25 -> sum 60%)
            RecipeGroupingHelper.ScaleBuildingCountResolvingOverload(multiMod.Buildings[0], mrDetail.RecommendedCount);
            var multiResScaled = WorkbenchCalculator.Analyze(catalog, multiMod, allDlcs);
            var mrScaled = multiResScaled.BuildingDetails["mr1"];
            AssertTrue("MultiRecipe.ScaledResolvesOverload",
                !mrScaled.Overloaded && Math.Abs(multiMod.Buildings[0].Count - 2.0) < 0.01 && Math.Abs(mrScaled.EffectiveDutyPct - 60.0) < 0.1,
                $"overloaded={mrScaled.Overloaded}, count={multiMod.Buildings[0].Count}, eff={mrScaled.EffectiveDutyPct:F2}");
            Console.WriteLine("  Checked [Extended.RecipeGroupingAndMultiRecipe]: OK");

            // 15. Spaced Out! Plant Mutations (10 official Wiki mutations)
            AssertTrue("PlantMutations.CountIs11", catalog.PlantMutationList.Count == 11, $"count={catalog.PlantMutationList.Count}");
            if (catalog.Plants.TryGetValue("plant_mealwood", out var mwSpec) &&
                catalog.Plants.TryGetValue("plant_bristle_blossom", out var bbSpec) &&
                catalog.Plants.TryGetValue("plant_balm_lily", out var blSpec))
            {
                // Wild + Exuberant Mealwood: 0.25 / 0.25 = 1.0x speed, 0 fertilizer, +4 kg rot_pile per 3-cycle harvest = 4/3 kg/c per plant
                var wildExub = WorkbenchCalculator.ComputePlantEffectiveRates(catalog, mwSpec, 3, true, false, null, false, "rottenHeaps", spacedOutEnabled: true);
                AssertNear("PlantMut.WildExub.HarvestFreq", 1.0, wildExub.HarvestFrequencyMultiplier, 0.001);
                AssertNear("PlantMut.WildExub.Cycles", 3.0, wildExub.EffectiveGrowthCycles, 0.001);
                AssertTrue("PlantMut.WildExub.ZeroInputs", wildExub.Inputs.Count == 0, "wild exuberant should have 0 inputs");
                var rotOut = wildExub.Outputs.FirstOrDefault(o => o.MaterialId == "rot_pile").AmountPerCycle;
                AssertNear("PlantMut.WildExub.RotPile", 4.0, rotOut, 0.01); // 3 plants * 4kg / 3c = 4 kg/c

                // Domestic Superspecialized Bristle Blossom: 2.0x output, normal water, -80% temp range
                var superBb = WorkbenchCalculator.ComputePlantEffectiveRates(catalog, bbSpec, 1, false, false, null, false, "extremelyTight", spacedOutEnabled: true);
                AssertNear("PlantMut.SuperBb.OutMult", 2.0, superBb.OutputMultiplier, 0.001);
                string superEnv = WorkbenchCalculator.FormatEffectivePlantEnvSummary(catalog, bbSpec, "extremelyTight", spacedOutEnabled: true);
                AssertTrue("PlantMut.SuperBb.EnvChineseUnits", superEnv.Contains("拉德/周期") && superEnv.Contains("15~20°C"), $"env={superEnv}");

                // Domestic Licey Balm Lily: bonus +1 meal_lice per 12 cycles; gas absorption unaffected
                var liceyBl = WorkbenchCalculator.ComputePlantEffectiveRates(catalog, blSpec, 12, false, false, null, false, "bonusLice", spacedOutEnabled: true);
                var bonusLice = liceyBl.Outputs.FirstOrDefault(o => o.MaterialId == "meal_lice").AmountPerCycle;
                AssertNear("PlantMut.LiceyBl.BonusMealLice", 1.0, bonusLice, 0.01);

                // DLC gating: spacedOutEnabled=false falls back to original
                var gated = WorkbenchCalculator.ComputePlantEffectiveRates(catalog, bbSpec, 1, false, false, null, false, "extremelyTight", spacedOutEnabled: false);
                AssertTrue("PlantMut.DlcGating", gated.EffectiveMutationId == "original" && Math.Abs(gated.OutputMultiplier - 1.0) < 0.001, $"mut={gated.EffectiveMutationId}");
                Console.WriteLine("  Checked [Extended.PlantMutations]: OK");
            }

            // 16. Experiment 52B multi-food recipes, food kg+kcal summary stats & single-output cluster grouping
            var soDlcs = new[] { "base", "spaced_out" };
            var soBldMap = catalog.GetActiveBuildingMap(soDlcs);
            AssertTrue("SapTree.CoreRecipesExist",
                soBldMap.TryGetValue("experiment_52b", out var sapBerry) &&
                soBldMap.TryGetValue("experiment_52b_mushroom_quiche", out var sapQuiche) &&
                soBldMap.TryGetValue("experiment_52b_meal_lice", out var sapLice) &&
                soBldMap.TryGetValue("experiment_52b_bristle_berry", out var sapBristle) &&
                sapBerry.FoodSpec != null && sapQuiche.FoodSpec != null && sapLice.FoodSpec != null && sapBristle.FoodSpec != null,
                "expected core Experiment 52B recipes with FoodSpec");

            if (soBldMap.TryGetValue("experiment_52b", out var sbRec) &&
                soBldMap.TryGetValue("experiment_52b_mushroom_quiche", out var sqRec))
            {
                AssertNear("SapTree.BerrySludge.Mass", 17.65, sbRec.FoodSpec.MassKgPerCycle, 0.05);
                AssertNear("SapTree.BerrySludge.Kcal", 70588.24, sbRec.FoodSpec.KcalPerCycle, 5.0);
                AssertNear("SapTree.BerrySludge.Sap", 352.94, sbRec.Outputs.First(o => o.MaterialId == "resin").AmountPerCycle, 0.1);
                AssertNear("SapTree.Quiche.Sap", 474.07, sqRec.Outputs.First(o => o.MaterialId == "resin").AmountPerCycle, 0.1);

                var sapSiblings = soBldMap.Values.Where(b => b.MachineGroup == "experiment_52b").ToList();
                var sapClusters = RecipeGroupingHelper.BuildOutputClusters(catalog, sapSiblings);
                AssertTrue("SapTree.SingleResinCluster",
                    sapClusters.Count == 1 && sapClusters[0].IsMerged && sapClusters[0].Routes.Count >= 30,
                    $"clusters={sapClusters.Count}, routes={sapClusters.FirstOrDefault()?.Routes.Count ?? 0}");

                var sapMod = new UserCustomModule
                {
                    Id = "test-sap-tree",
                    Name = "SapTreeTest",
                    Buildings = new List<BuildingEntry>
                    {
                        new BuildingEntry { InstanceId = "st1", BuildingId = "experiment_52b", Count = 1, UptimePercent = 50 },
                        new BuildingEntry { InstanceId = "st2", BuildingId = "experiment_52b_bristle_berry", Count = 1, UptimePercent = 100 }
                    }
                };
                var sapWb = WorkbenchCalculator.Analyze(catalog, sapMod, soDlcs);
                AssertTrue("SapTree.WbFoodRows", sapWb.SapTreeFoodConsumptions != null && sapWb.SapTreeFoodConsumptions.Count == 2,
                    $"count={sapWb.SapTreeFoodConsumptions?.Count ?? 0}");
                var wbCooked = sapWb.SapTreeFoodConsumptions.First(r => r.BuildingId == "experiment_52b");
                AssertNear("SapTree.WbCooked.Mass", 8.82, wbCooked.MassKgPerCycle, 0.05);
                AssertNear("SapTree.WbCooked.Kcal", 35294.12, wbCooked.KcalPerCycle, 5.0);

                string rawHint = RateFormatter.FormatFoodDualHint(catalog, "bristle_berry", -23.64, "kg_per_cycle");
                string cookedHint = RateFormatter.FormatFoodDualHint(catalog, "food_kcal", -35294.12, "kg_per_cycle", sapWb.SapTreeFoodConsumptions);
                AssertTrue("SapTree.DualHints",
                    !string.IsNullOrEmpty(rawHint) && rawHint.Contains("kcal") &&
                    !string.IsNullOrEmpty(cookedHint) && (cookedHint.Contains("8.82") || cookedHint.Contains("8.83")) && cookedHint.Contains("kg"),
                    $"rawHint={rawHint}, cookedHint={cookedHint}");

                var sapColDoc = new PlannerExchangeDocument
                {
                    EnabledDlcs = new List<string>(soDlcs),
                    Duplicants = new DuplicantConfig { NormalCount = 10, IncludeDupeFoodKcal = true },
                    Buildings = new List<BuildingEntry> { new BuildingEntry { InstanceId = "st1", BuildingId = "experiment_52b", Count = 1, UptimePercent = 50 } }
                };
                var sapColBal = ColonyBalanceCalculator.ComputeColonyBalance(catalog, sapColDoc);
                AssertTrue("SapTree.ColonyFoodRows", sapColBal.SapTreeFoodConsumptions != null && sapColBal.SapTreeFoodConsumptions.Count == 1,
                    $"colonyCount={sapColBal.SapTreeFoodConsumptions?.Count ?? 0}");
                string mixedHint = RateFormatter.FormatFoodDualHint(catalog, "food_kcal", -45294.12, "kg_per_cycle", sapColBal.SapTreeFoodConsumptions);
                AssertTrue("SapTree.ColonyMixedHint", !string.IsNullOrEmpty(mixedHint) && mixedHint.Contains("含树液树"),
                    $"mixedHint={mixedHint}");

                // Beakon bin_heat_omelette -> experiment_52b_omelette -> resin_isoresin_boiler closed loop
                var omDlcs = new List<string> { "base", "spaced_out", "aquatic" };
                var sapOmMod = new UserCustomModule
                {
                    Id = "test-sap-om",
                    Name = "SapTreeOmeletteTest",
                    Critters = new List<ModuleCritterItem>
                    {
                        new ModuleCritterItem
                        {
                            Uid = "bk-1",
                            CritterId = "beakon",
                            DietId = "phosphorite_beakon",
                            Count = 4,
                            TameHappy = true,
                            AquaticGroomed = true,
                            EggMode = "bin_heat_omelette",
                            HappinessBonus = 6
                        }
                    },
                    Buildings = new List<BuildingEntry>
                    {
                        new BuildingEntry { InstanceId = "sap-om", BuildingId = "experiment_52b_omelette", Count = 1, UptimePercent = 100, AutoDutyFromFlow = true },
                        new BuildingEntry { InstanceId = "res-boil", BuildingId = "resin_isoresin_boiler", Count = 1, UptimePercent = 100, AutoDutyFromFlow = true }
                    }
                };
                var sapOmWb = WorkbenchCalculator.Analyze(catalog, sapOmMod, omDlcs);
                var omFlow = sapOmWb.AllRows.FirstOrDefault(r => r.MaterialId == "omelette");
                AssertTrue("SapTree.OmeletteClosesLoop",
                    omFlow != null && omFlow.Produced > 3.5 && Math.Abs(omFlow.Net) < 0.05 &&
                    !sapOmWb.NetInputs.Any(r => r.MaterialId == "food_kcal"),
                    $"omProd={omFlow?.Produced ?? 0}, omNet={omFlow?.Net ?? 0}");
                var sapOmDet = sapOmWb.BuildingDetails["sap-om"];
                AssertTrue("SapTree.OmeletteAutoDuty",
                    sapOmDet.AutoDutyMode == "supply" && sapOmDet.LimitingMaterialId == "omelette" &&
                    Math.Abs(sapOmDet.EffectiveDutyPct - ((omFlow.Produced / 20.51) * 100.0)) < 0.2,
                    $"mode={sapOmDet.AutoDutyMode}, lim={sapOmDet.LimitingMaterialId}, duty={sapOmDet.EffectiveDutyPct:0.00}%");

                // Manual 52B without upstream omelette producer + downstream boiler must label preview as demand
                var sapNoSupMod = new UserCustomModule
                {
                    Id = "test-sap-om-manual",
                    Name = "SapTreeOmeletteManualTest",
                    Buildings = new List<BuildingEntry>
                    {
                        new BuildingEntry { InstanceId = "sap-om-m", BuildingId = "experiment_52b_omelette", Count = 1, UptimePercent = 100, AutoDutyFromFlow = false },
                        new BuildingEntry { InstanceId = "res-boil-a", BuildingId = "resin_isoresin_boiler", Count = 1, UptimePercent = 100, AutoDutyFromFlow = true }
                    }
                };
                var sapNoSupWb = WorkbenchCalculator.Analyze(catalog, sapNoSupMod, omDlcs);
                var sapManDet = sapNoSupWb.BuildingDetails["sap-om-m"];
                AssertTrue("SapTree.ManualDemandPreview",
                    sapManDet.AutoDutyBasis == "demand" && sapManDet.LimitingMaterialId == "resin",
                    $"basis={sapManDet.AutoDutyBasis}, lim={sapManDet.LimitingMaterialId}");

                Console.WriteLine($"  Checked [Extended.Experiment52BFoods]: OK ({sapSiblings.Count} foods)");
            }

            // 18. Live-prey predation (Rhex+Dartle, Jawbo+Pacu, Lura+Gnit), Multi-Diet auto-deduction & Reverse Closed-Loop Amplification
            {
                var preDlcs = new List<string> { "base", "prehistoric" };
                var rhexMod = new UserCustomModule
                {
                    Id = "test-rhex-live",
                    Name = "RhexLivePreyTest",
                    Critters = new List<ModuleCritterItem>
                    {
                        new ModuleCritterItem { Uid = "rx-1", CritterId = "rhex", DietId = "live_dartle_rhex", Count = 4, TameHappy = true, EggMode = "hatch_drown", PreferredPreyCritterId = "dartle" },
                        new ModuleCritterItem { Uid = "dt-1", CritterId = "dartle", DietId = "dew_dartle", Count = 15, TameHappy = true, EggMode = "hatch_live_prey" }
                    },
                    Plants = new List<ModulePlantItem>
                    {
                        new ModulePlantItem { Uid = "dw-1", PlantId = "plant_dewdripper", Count = 30, Wild = false }
                    }
                };
                var rhexWb = WorkbenchCalculator.Analyze(catalog, rhexMod, preDlcs);
                double brineNet = rhexWb.AllRows.FirstOrDefault(r => r.MaterialId == "brine_ice")?.Net ?? 0;
                double meatNet = rhexWb.AllRows.FirstOrDefault(r => r.MaterialId == "meat")?.Net ?? 0;
                double clNet = rhexWb.AllRows.FirstOrDefault(r => r.MaterialId == "chlorine")?.Net ?? 0;
                AssertNear("LivePrey.RhexBrineNet", 212.0, brineNet, 0.2);
                AssertNear("LivePrey.DartleChlorineNet", 150.0, clNet, 0.2);
                AssertNear("LivePrey.DartleOverflowAndRepMeat", 0.25, meatNet, 0.02);
                AssertTrue("LivePrey.RhexLoopSatisfied",
                    rhexWb.LivePredationLoops.Count == 1 && rhexWb.LivePredationLoops[0].Satisfied,
                    $"loops={rhexWb.LivePredationLoops.Count}");

                // Multi-diet: 4 Rhex primary meat + extra tough_meat auto-deduction
                var rhexMultiMod = new UserCustomModule
                {
                    Id = "test-rhex-multi",
                    Name = "RhexMultiDietTest",
                    Critters = new List<ModuleCritterItem>
                    {
                        new ModuleCritterItem
                        {
                            Uid = "rx-m",
                            CritterId = "rhex",
                            DietId = "dartle_meat_rhex",
                            Count = 4,
                            TameHappy = true,
                            EggMode = "hatch_drown",
                            ExtraDiets = new List<ExtraCritterDietSlot> { new ExtraCritterDietSlot { DietId = "tough_meat_rhex" } }
                        }
                    }
                };
                var multiWb = WorkbenchCalculator.Analyze(catalog, rhexMultiMod, preDlcs);
                double toughNet = multiWb.AllRows.FirstOrDefault(r => r.MaterialId == "tough_meat")?.Net ?? 99;
                double meatCons = multiWb.AllRows.FirstOrDefault(r => r.MaterialId == "meat")?.Consumed ?? 0;
                AssertNear("MultiDiet.RhexToughMeatNetZero", 0.0, toughNet, 0.02);
                AssertNear("MultiDiet.RhexMeatDeducted", 0.375, meatCons, 0.02);

                // Reverse balancer closed-loop amplification for brine_ice = 212 kg/c
                var revClosed = ReverseBalancer.Solve(
                    catalog,
                    "brine_ice",
                    212.0,
                    preDlcs,
                    maxDepth: 4,
                    roundUp: true,
                    producerOverrides: new Dictionary<string, string> { { "brine_ice", "crt:rhex:live_dartle_rhex" } },
                    amplifyClosedLoop: true);
                var revRhex = revClosed.AggregatedUnits.FirstOrDefault(u => u.Candidate.EntityId == "rhex");
                var revDartle = revClosed.AggregatedUnits.FirstOrDefault(u => u.Candidate.EntityId == "dartle");
                var revDew = revClosed.AggregatedUnits.FirstOrDefault(u => u.Candidate.EntityId == "plant_dewdripper");
                AssertTrue("Reverse.RhexClosedLoop",
                    revRhex != null && Math.Abs(revRhex.AppliedUnits - 4) < 0.01 &&
                    revDartle != null && Math.Abs(revDartle.AppliedUnits - 15) < 0.01 &&
                    revDew != null && Math.Abs(revDew.AppliedUnits - 30) < 0.01,
                    $"rhex={revRhex?.AppliedUnits}, dartle={revDartle?.AppliedUnits}, dew={revDew?.AppliedUnits}");

                // Overkill drop averaging: 4 Rhex eating Hatch (3200 kcal) -> 80 kg/c each (320 kg/c total)
                var hatchOverMod = new UserCustomModule
                {
                    Id = "test-rhex-hatch",
                    Name = "RhexOverkillHatch",
                    Critters = new List<ModuleCritterItem>
                    {
                        new ModuleCritterItem { Uid = "rx-h", CritterId = "rhex", DietId = "live_dartle_rhex", Count = 4, TameHappy = true, EggMode = "hatch_drown", PreferredPreyCritterId = "hatch" }
                    }
                };
                var hatchOverWb = WorkbenchCalculator.Analyze(catalog, hatchOverMod, preDlcs);
                double hatchBrine = hatchOverWb.AllRows.FirstOrDefault(r => r.MaterialId == "brine_ice")?.Net ?? 0;
                AssertNear("LivePrey.RhexHatchOverkillBrine", 320.0, hatchBrine, 0.2);
                AssertNear("LivePrey.RhexHatchOverkillDrop", 1.5, hatchOverWb.LivePredationLoops[0].OverkillDeadMeatKgPerKill, 0.01);

                // Pre-reservation conservation: extraDiet livePrey vs primary livePrey on same bucket
                var contestMod = new UserCustomModule
                {
                    Id = "test-prereserve-contest",
                    Name = "PreReserveContest",
                    Critters = new List<ModuleCritterItem>
                    {
                        new ModuleCritterItem { Uid = "rx-a", CritterId = "rhex", DietId = "dartle_meat_rhex", Count = 2, TameHappy = true, EggMode = "hatch_drown", ExtraDiets = new List<ExtraCritterDietSlot> { new ExtraCritterDietSlot { DietId = "live_dartle_rhex", PreferredPreyCritterId = "dartle" } } },
                        new ModuleCritterItem { Uid = "rx-b", CritterId = "rhex", DietId = "live_dartle_rhex", Count = 2, TameHappy = true, EggMode = "hatch_drown", PreferredPreyCritterId = "dartle" },
                        new ModuleCritterItem { Uid = "dt-c", CritterId = "dartle", DietId = "dew_dartle", Count = 8, TameHappy = true, EggMode = "hatch_live_prey" }
                    }
                };
                var contestWb = WorkbenchCalculator.Analyze(catalog, contestMod, preDlcs);
                double totalSuppliedHeads = contestWb.LivePredationLoops.Sum(l => l.SuppliedHeadsPerCycle);
                AssertNear("LivePrey.PreReserveConservation", 2.24, totalSuppliedHeads, 0.01);
                var loopA = contestWb.LivePredationLoops.First(l => l.PredatorUid == "rx-a");
                var loopB = contestWb.LivePredationLoops.First(l => l.PredatorUid == "rx-b");
                AssertNear("LivePrey.PreReserveExtraGetsFirst", 2.0, loopA.SuppliedHeadsPerCycle, 0.01);
                AssertNear("LivePrey.PreReservePrimaryGetsRemainder", 0.24, loopB.SuppliedHeadsPerCycle, 0.01);

                Console.WriteLine("  Checked [Extended.LivePredationAndMultiDiet]: OK");

                // 18. Colony ledger net-surplus meat/egg/omelette folding (zero double counting & parity with TS)
                var foldDlcs = new List<string> { "base", "spaced_out", "aquatic" };
                var beakonFoldMod = new UserCustomModule
                {
                    Id = "test-beakon-fold",
                    Name = "灯鱼养殖",
                    Critters = new List<ModuleCritterItem>
                    {
                        new ModuleCritterItem
                        {
                            Uid = "bk-fold-1",
                            CritterId = "beakon",
                            DietId = "phosphorite_beakon",
                            Count = 4,
                            TameHappy = true,
                            AquaticGroomed = true,
                            EggMode = "bin_heat_omelette",
                            HappinessBonus = 0
                        }
                    }
                };
                var beakonFoldWb = WorkbenchCalculator.Analyze(catalog, beakonFoldMod, new HashSet<string>(foldDlcs));
                double omNetC = beakonFoldWb.AllRows.FirstOrDefault(r => r.MaterialId == "omelette")?.Net ?? 0;
                double filletNetC = beakonFoldWb.AllRows.FirstOrDefault(r => r.MaterialId == "pacu_fillet")?.Net ?? 0;
                double expectedFoldKcal = omNetC * 2800.0 + filletNetC * 1600.0;

                var foldDoc1 = new PlannerExchangeDocument
                {
                    EnabledDlcs = foldDlcs,
                    Duplicants = new DuplicantConfig { NormalCount = 8, IncludeDupeFoodKcal = true },
                    CustomModules = new List<UserCustomModule> { beakonFoldMod },
                    IncludedModules = new List<ColonyModuleLink> { new ColonyModuleLink { ModuleId = beakonFoldMod.Id, Enabled = true, Copies = 1 } },
                    IncludeBuildingsInLoop = true,
                    IncludeRanchesInLoop = false,
                    IncludePlantsInLoop = false,
                    IncludeGeysersInLoop = false
                };
                var foldBal1 = ColonyBalanceCalculator.ComputeColonyBalance(catalog, foldDoc1);
                var foldFood1 = foldBal1.Rows.FirstOrDefault(r => r.MaterialId == "food_kcal");
                AssertTrue("ColonyFoodFold.BeakonNoDuplicateOmelette",
                    foldBal1.Rows.All(r => r.MaterialId != "omelette" && r.MaterialId != "pacu_fillet"),
                    "fully folded omelette and pacu_fillet must not remain as duplicate surplus rows");
                AssertNear("ColonyFoodFold.BeakonFoodProduced", expectedFoldKcal, foldFood1?.ProducedPerCycle ?? 0, 1.0);
                AssertNear("ColonyFoodFold.BeakonFoodNet", expectedFoldKcal - 8000.0, foldFood1?.NetPerCycle ?? 0, 1.0);

                // Partial external consumption (Experiment 52B eating some omelette): stays balanced net=0, folds only surplus
                var foldDocPartial = new PlannerExchangeDocument
                {
                    EnabledDlcs = foldDlcs,
                    Duplicants = new DuplicantConfig { NormalCount = 0, IncludeDupeFoodKcal = false },
                    Buildings = new List<BuildingEntry>
                    {
                        new BuildingEntry { InstanceId = "sap-om-c", BuildingId = "experiment_52b_omelette", Count = 1, UptimePercent = 5 }
                    },
                    CustomModules = new List<UserCustomModule> { beakonFoldMod },
                    IncludedModules = new List<ColonyModuleLink> { new ColonyModuleLink { ModuleId = beakonFoldMod.Id, Enabled = true, Copies = 2 } },
                    IncludeBuildingsInLoop = true,
                    IncludeRanchesInLoop = false,
                    IncludePlantsInLoop = false,
                    IncludeGeysersInLoop = false
                };
                var foldBalPartial = ColonyBalanceCalculator.ComputeColonyBalance(catalog, foldDocPartial);
                var partialOmRow = foldBalPartial.Rows.FirstOrDefault(r => r.MaterialId == "omelette");
                var partialFoodRow = foldBalPartial.Rows.FirstOrDefault(r => r.MaterialId == "food_kcal");
                double expectedOmRemain = omNetC * 2.0 - 20.51 * 0.05;
                AssertTrue("ColonyFoodFold.PartialOmeletteBalanced",
                    partialOmRow != null && Math.Abs(partialOmRow.NetPerCycle) < 1e-4 &&
                    partialOmRow.Sinks.Any(s => s.Label == "净剩余折入成品食物热量"),
                    $"expected balanced omelette row with fold sink, got net={partialOmRow?.NetPerCycle}");
                AssertNear("ColonyFoodFold.PartialFoodKcal", expectedOmRemain * 2800.0 + filletNetC * 2.0 * 1600.0, partialFoodRow?.ProducedPerCycle ?? 0, 2.0);

                // Internal cooking module (Hatch + Electric Grill): must NOT double count food_kcal
                var grillFoldMod = new UserCustomModule
                {
                    Id = "test-grill-fold",
                    Name = "哈奇烤肉",
                    Critters = new List<ModuleCritterItem>
                    {
                        new ModuleCritterItem { Uid = "sh-f", CritterId = "stone_hatch", DietId = "igneous", Count = 8, TameHappy = true, EggMode = "hatch_drown" }
                    },
                    Buildings = new List<BuildingEntry>
                    {
                        new BuildingEntry { InstanceId = "eg-f", BuildingId = "electric_grill", Count = 1, UptimePercent = 100, AutoDutyFromFlow = true }
                    }
                };
                var grillFoldWb = WorkbenchCalculator.Analyze(catalog, grillFoldMod, new HashSet<string>(foldDlcs));
                double grillKcalC = grillFoldWb.AllRows.FirstOrDefault(r => r.MaterialId == "food_kcal")?.Net ?? 0;
                var foldDocGrill = new PlannerExchangeDocument
                {
                    EnabledDlcs = foldDlcs,
                    Duplicants = new DuplicantConfig { NormalCount = 0, IncludeDupeFoodKcal = false },
                    CustomModules = new List<UserCustomModule> { grillFoldMod },
                    IncludedModules = new List<ColonyModuleLink> { new ColonyModuleLink { ModuleId = grillFoldMod.Id, Enabled = true, Copies = 1 } },
                    IncludeBuildingsInLoop = true,
                    IncludeRanchesInLoop = false,
                    IncludePlantsInLoop = false,
                    IncludeGeysersInLoop = false
                };
                var foldBalGrill = ColonyBalanceCalculator.ComputeColonyBalance(catalog, foldDocGrill);
                var grillFoodRow = foldBalGrill.Rows.FirstOrDefault(r => r.MaterialId == "food_kcal");
                AssertNear("ColonyFoodFold.GrillNoDoubleCount", grillKcalC, grillFoodRow?.ProducedPerCycle ?? 0, 1.0);
                Console.WriteLine("  Checked [Extended.ColonyFoodFoldingParity]: OK");

                // 19. Mimika Bud -> Lura live-prey parity & ATST closed-loop auto-duty parity
                var preDlcs2 = new HashSet<string> { "base", "spaced_out", "prehistoric" };
                var luraMimikaMod = new UserCustomModule
                {
                    Id = "test-lura-mimika",
                    Name = "露饵花+拟芽",
                    Plants = new List<ModulePlantItem>
                    {
                        new ModulePlantItem { Uid = "p-lura", PlantId = "plant_lura", Count = 10, Wild = false, CritterBoost = "mimika", PreferredPreyCritterId = "mimika" },
                        new ModulePlantItem { Uid = "p-mimi", PlantId = "plant_mimika_bud", Count = 4, Wild = false }
                    }
                };
                var luraWb = WorkbenchCalculator.Analyze(catalog, luraMimikaMod, preDlcs2);
                var luraLoop = luraWb.LivePredationLoops.FirstOrDefault(r => r.PredatorId == "plant_lura");
                AssertTrue("LuraMimika.LoopExists", luraLoop != null, "Lura live predation loop must exist");
                AssertNear("LuraMimika.SuppliedHeads", 0.80, luraLoop.SuppliedHeadsPerCycle, 0.01);
                AssertTrue("LuraMimika.RecommendedPlants",
                    luraLoop.TotalRecommendedBreeders == 6 && luraLoop.SuggestedExtraBreeders == 2,
                    $"expected 6 total / 2 extra Mimika Buds, got {luraLoop.TotalRecommendedBreeders}/{luraLoop.SuggestedExtraBreeders}");

                var atstAutoMod = new UserCustomModule
                {
                    Id = "test-atst-auto",
                    Name = "ATST闭环自动效率",
                    Buildings = new List<BuildingEntry>
                    {
                        new BuildingEntry { InstanceId = "ed-1", BuildingId = "ethanol_distiller", Count = 4, UptimePercent = 100 },
                        new BuildingEntry { InstanceId = "pg-1", BuildingId = "petroleum_generator_ethanol", Count = 1, UptimePercent = 100 },
                        new BuildingEntry { InstanceId = "at-1", BuildingId = "thermo_aquatuner", Count = 1, UptimePercent = 35, AutoDutyFromFlow = true },
                        new BuildingEntry { InstanceId = "st-1", BuildingId = "steam_turbine_closed_loop", Count = 1, UptimePercent = 100, AutoDutyFromFlow = true }
                    }
                };
                var atstAutoWb = WorkbenchCalculator.Analyze(catalog, atstAutoMod, new HashSet<string> { "base" });
                AssertTrue("AtstAuto.AtDutyRealistic",
                    atstAutoWb.BuildingDetails["at-1"].EffectiveDutyPct > 1 && atstAutoWb.BuildingDetails["at-1"].EffectiveDutyPct < 20,
                    $"expected AT auto duty ~7.2%, got {atstAutoWb.BuildingDetails["at-1"].EffectiveDutyPct:0.0}%");
                AssertTrue("AtstAuto.StDutyCoupled",
                    atstAutoWb.BuildingDetails["st-1"].EffectiveDutyPct > 1 && atstAutoWb.BuildingDetails["st-1"].EffectiveDutyPct < 15,
                    $"expected ST auto duty ~4.8%, got {atstAutoWb.BuildingDetails["st-1"].EffectiveDutyPct:0.0}%");
                Console.WriteLine("  Checked [Extended.MimikaPreyAndAtstAutoDutyParity]: OK");

                // Parallel multi-stage IR machines parity test (mirrors Web test 71)
                var irDlcs = new HashSet<string> { "base", "spaced_out", "industrial_rev" };
                var irMod = new UserCustomModule
                {
                    Id = "test-ir-parallel-stages",
                    Name = "工业革命多级原油+原料气脱硫闭环",
                    Buildings = new List<BuildingEntry>
                    {
                        new BuildingEntry
                        {
                            InstanceId = "crude_1",
                            BuildingId = "ir_crude_oil_refinery_staged",
                            Count = 1,
                            UptimePercent = 100,
                            StageConfigs = new Dictionary<string, BuildingStageRuntimeConfig>
                            {
                                ["stage_1"] = new BuildingStageRuntimeConfig { Enabled = true, UptimePercent = 100, AutoDutyFromFlow = false },
                                ["stage_2"] = new BuildingStageRuntimeConfig { Enabled = true, UptimePercent = 100, AutoDutyFromFlow = true, AutoDutyBasis = "supply", AutoDutyMaterialId = "naphtha" }
                            }
                        },
                        new BuildingEntry
                        {
                            InstanceId = "stripper_1",
                            BuildingId = "ir_sour_water_stripper",
                            Count = 1,
                            UptimePercent = 100,
                            AutoDutyFromFlow = true,
                            AutoDutyBasis = "supply",
                            AutoDutyMaterialId = "sour_water"
                        },
                        new BuildingEntry
                        {
                            InstanceId = "raw_gas_1",
                            BuildingId = "ir_raw_gas_refinery_staged",
                            Count = 1,
                            UptimePercent = 100,
                            StageConfigs = new Dictionary<string, BuildingStageRuntimeConfig>
                            {
                                ["stage_1"] = new BuildingStageRuntimeConfig { Enabled = true, UptimePercent = 50, AutoDutyFromFlow = false },
                                ["stage_2"] = new BuildingStageRuntimeConfig { Enabled = true, UptimePercent = 100, AutoDutyFromFlow = true, AutoDutyBasis = "supply", AutoDutyMaterialId = "propane" },
                                ["stage_3"] = new BuildingStageRuntimeConfig { Enabled = true, UptimePercent = 100, AutoDutyFromFlow = true, AutoDutyBasis = "supply", AutoDutyMaterialId = "sour_gas" }
                            }
                        }
                    }
                };
                var irWb = WorkbenchCalculator.Analyze(catalog, irMod, irDlcs);
                var rawGasD = irWb.BuildingDetails["raw_gas_1"];
                AssertTrue("IRParallel.Flag", rawGasD.IsParallelMultiStage && !rawGasD.Overloaded, "raw_gas_1 must be parallel and not overloaded");
                AssertNear("IRParallel.Stage1", 50.0, rawGasD.SlotDetails.First(s => s.StageId == "stage_1").EffectiveDutyPct, 0.2);
                AssertNear("IRParallel.Stage2", 50.0, rawGasD.SlotDetails.First(s => s.StageId == "stage_2").EffectiveDutyPct, 0.2);
                AssertNear("IRParallel.Stage3", 75.0, rawGasD.SlotDetails.First(s => s.StageId == "stage_3").EffectiveDutyPct, 0.2);
                AssertNear("IRParallel.OverallDuty", 75.0, rawGasD.EffectiveDutyPct, 0.2);
                AssertNear("IRParallel.PeakPowerW", 640.0, rawGasD.PeakPowerW, 0.1);
                AssertNear("IRParallel.AvgPowerW", 480.0, rawGasD.AvgPowerW, 1.0);
                AssertNear("IRParallel.HeatKdtu", 13.5, rawGasD.EffectiveHeatKdtu, 0.1);
                var irBldMap = catalog.GetActiveBuildingMap(irDlcs);
                AssertNear("IRCatalog.RawGasPowerW", 640.0, irBldMap["ir_raw_gas_refinery_staged"].PowerW, 0.1);
                AssertNear("IRCatalog.SlimeStage1Heat", 2.0, irBldMap["ir_slime_cultivator"].Stages.First(s => s.Id == "stage_1").HeatKdtu, 0.1);
                AssertNear("IRCatalog.CoralStage1Heat", 2.0, irBldMap["ir_coral_cultivator"].Stages.First(s => s.Id == "stage_1").HeatKdtu, 0.1);

                // Newly added parallel IR pairs + bio-vat mirrors + vanilla algae_terrarium
                var newParallelPairs = new (string Id1, string Id2, double PowerW, double HeatKdtu)[]
                {
                    ("ir_flocculation_pwater", "ir_toxic_slurry_processor", 240.0, 6.0),
                    ("ir_carbon_recycler_sabatier", "ir_carbon_recycler_bosch", 1000.0, 16.0),
                    ("ir_nitric_acid_synth", "ir_nitric_acid_synth_salt", 240.0, 12.0),
                    ("ir_sulfuric_acid_synth", "ir_sulfuric_acid_so2", 120.0, 12.0),
                    ("ir_chemical_desalinator", "ir_chemical_desalinator_brine", 120.0, 16.0)
                };
                foreach (var pair in newParallelPairs)
                {
                    var pMod = new UserCustomModule
                    {
                        Id = $"test-par-{pair.Id1}",
                        Name = pair.Id1,
                        Buildings = new List<BuildingEntry>
                        {
                            new BuildingEntry
                            {
                                InstanceId = "p1",
                                BuildingId = pair.Id1,
                                Count = 1,
                                UptimePercent = 100,
                                StageConfigs = new Dictionary<string, BuildingStageRuntimeConfig>
                                {
                                    ["stage_1"] = new BuildingStageRuntimeConfig { Enabled = true, UptimePercent = 80, AutoDutyFromFlow = false },
                                    ["stage_2"] = new BuildingStageRuntimeConfig { Enabled = true, UptimePercent = 40, AutoDutyFromFlow = false }
                                }
                            }
                        }
                    };
                    var pWb = WorkbenchCalculator.Analyze(catalog, pMod, irDlcs);
                    var pDet = pWb.BuildingDetails["p1"];
                    AssertTrue($"IRPar.{pair.Id1}.Flag", pDet.IsParallelMultiStage && !pDet.Overloaded, $"{pair.Id1} must not overload");
                    AssertNear($"IRPar.{pair.Id1}.Duty", 80.0, pDet.EffectiveDutyPct, 0.1);
                    AssertNear($"IRPar.{pair.Id1}.AvgW", pair.PowerW * 0.8, pDet.AvgPowerW, 0.5);
                    AssertNear($"IRPar.{pair.Id1}.Heat", pair.HeatKdtu * 0.8, pDet.EffectiveHeatKdtu, 0.1);
                }
                AssertTrue("IRBioMirror.Stages",
                    irBldMap["ir_algae_photobioreactor_water"].Stages?.Count == 2 &&
                    irBldMap["ir_slime_cultivator_po2"].Stages?.Count == 2 &&
                    irBldMap["ir_coral_cultivator_chlorine"].Stages?.Count == 2,
                    "All 3 legacy bio-vat entries should expose 2 parallel stages");
                AssertTrue("Vanilla.AlgaeTerrariumStages",
                    irBldMap["algae_terrarium"].Stages?.Count == 2,
                    "algae_terrarium should expose 2 parallel stages");
                Console.WriteLine("  Checked [Extended.IRParallelMultiStageParity]: OK");
            }
        }
    }
}
