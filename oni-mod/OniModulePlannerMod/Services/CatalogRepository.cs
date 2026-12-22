using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using OniModulePlannerMod.Models;

namespace OniModulePlannerMod.Services
{
    public sealed class CatalogRepository
    {
        public SharedCatalog Raw { get; private set; }
        public Dictionary<string, MaterialItem> AllMaterials { get; private set; } = new Dictionary<string, MaterialItem>();
        private Dictionary<string, BuildingRecipe> _irMergedBuildings;
        public Dictionary<string, BuildingRecipe> BaseBuildings { get; private set; } = new Dictionary<string, BuildingRecipe>();
        public Dictionary<string, BuildingRecipe> IrMergedBuildings
        {
            get
            {
                if (_irMergedBuildings == null)
                    _irMergedBuildings = BuildIrMergedBuildings();
                return _irMergedBuildings;
            }
        }
        public Dictionary<string, CritterSpec> Critters { get; private set; } = new Dictionary<string, CritterSpec>();
        public Dictionary<string, CritterLifecycleSpec> CritterLifecycles { get; private set; } = new Dictionary<string, CritterLifecycleSpec>();
        public Dictionary<string, CritterByproductProcessor> ByproductProcessors { get; private set; } = new Dictionary<string, CritterByproductProcessor>();
        public Dictionary<string, PlantSpec> Plants { get; private set; } = new Dictionary<string, PlantSpec>();
        public List<PlantMutationSpec> PlantMutationList { get; private set; } = new List<PlantMutationSpec>();
        public Dictionary<string, PlantMutationSpec> PlantMutations { get; private set; } = new Dictionary<string, PlantMutationSpec>();
        public Dictionary<string, GeyserSpec> AllGeysers { get; private set; } = new Dictionary<string, GeyserSpec>();
        public List<ProductionModuleTemplate> AllTemplates { get; private set; } = new List<ProductionModuleTemplate>();
        public List<FoodRecipe> FoodRecipes { get; private set; } = new List<FoodRecipe>();
        public Dictionary<string, FoodRecipe> FoodRecipeMap { get; private set; } = new Dictionary<string, FoodRecipe>();
        public List<ColonyPreset> ColonyPresets { get; private set; } = new List<ColonyPreset>();
        public List<WikiSubgraphPreset> WikiSubgraphPresets { get; private set; } = new List<WikiSubgraphPreset>();
        public List<DlcRouteShortcut> DlcRouteShortcuts { get; private set; } = new List<DlcRouteShortcut>();
        public List<GraphExtraLink> GraphExtraLinks { get; private set; } = new List<GraphExtraLink>();
        public List<string> IrSubmodules { get; private set; } = new List<string>();
        public HashSet<string> IrIntentionalNonMassBuildings { get; private set; } = new HashSet<string>();

        public static CatalogRepository LoadFromFile(string jsonPath)
        {
            var rawJson = File.ReadAllText(jsonPath);
            return LoadFromJson(rawJson);
        }

        public static CatalogRepository LoadFromJson(string rawJson)
        {
            var catalog = JsonConvert.DeserializeObject<SharedCatalog>(rawJson)
                ?? throw new InvalidDataException("Failed to deserialize shared catalog.json");
            var repo = new CatalogRepository { Raw = catalog };
            repo.BuildIndexes();
            return repo;
        }

        private void BuildIndexes()
        {
            AllMaterials = new Dictionary<string, MaterialItem>();
            foreach (var m in Raw.Materials)
                AllMaterials[m.Id] = m;
            if (Raw.IndustrialRev?.Materials != null)
            {
                foreach (var m in Raw.IndustrialRev.Materials)
                    AllMaterials[m.Id] = m;
            }

            BaseBuildings = new Dictionary<string, BuildingRecipe>();
            _irMergedBuildings = null;

            foreach (var b in Raw.Buildings)
                BaseBuildings[b.Id] = b;

            Critters = Raw.Critters.ToDictionary(c => c.Id, c => c);
            CritterLifecycles = Raw.CritterLifecycles ?? new Dictionary<string, CritterLifecycleSpec>();
            ByproductProcessors = Raw.ByproductProcessors.ToDictionary(p => p.Id, p => p);
            Plants = Raw.Plants.ToDictionary(p => p.Id, p => p);
            PlantMutationList = Raw.PlantMutations ?? new List<PlantMutationSpec>();
            PlantMutations = PlantMutationList
                .Where(m => !string.IsNullOrEmpty(m.Id))
                .ToDictionary(m => m.Id, m => m);

            AllGeysers = new Dictionary<string, GeyserSpec>();
            foreach (var g in Raw.Geysers)
                AllGeysers[g.Id] = g;
            if (Raw.IndustrialRev?.Geysers != null)
            {
                foreach (var g in Raw.IndustrialRev.Geysers)
                    AllGeysers[g.Id] = g;
            }

            AllTemplates = new List<ProductionModuleTemplate>(Raw.ProductionModules);
            if (Raw.IndustrialRev?.ProductionModules != null)
                AllTemplates.AddRange(Raw.IndustrialRev.ProductionModules);

            FoodRecipes = Raw.FoodRecipes ?? new List<FoodRecipe>();
            FoodRecipeMap = FoodRecipes.ToDictionary(f => f.Id, f => f);
            ColonyPresets = Raw.ColonyPresets ?? new List<ColonyPreset>();
            WikiSubgraphPresets = Raw.WikiSubgraphPresets ?? new List<WikiSubgraphPreset>();
            DlcRouteShortcuts = Raw.DlcRouteShortcuts ?? new List<DlcRouteShortcut>();
            GraphExtraLinks = Raw.GraphExtraLinks ?? new List<GraphExtraLink>();
            IrSubmodules = Raw.IndustrialRev?.Submodules ?? new List<string>();
            IrIntentionalNonMassBuildings = new HashSet<string>(Raw.IndustrialRev?.IntentionalNonMassBuildings ?? new List<string>());
        }

        private Dictionary<string, BuildingRecipe> BuildIrMergedBuildings()
        {
            var mergedMap = new Dictionary<string, BuildingRecipe>(BaseBuildings.Count + (Raw.IndustrialRev?.Buildings?.Count ?? 0));
            var overrides = Raw.IndustrialRev?.VanillaBuildingOverrides ?? new Dictionary<string, JObject>();

            foreach (var b in Raw.Buildings)
            {
                if (overrides.TryGetValue(b.Id, out var patch) && patch != null)
                {
                    var baseObj = JObject.FromObject(b);
                    baseObj.Merge(patch, new JsonMergeSettings
                    {
                        MergeArrayHandling = MergeArrayHandling.Replace
                    });
                    var merged = baseObj.ToObject<BuildingRecipe>();
                    mergedMap[b.Id] = merged ?? b;
                }
                else
                {
                    mergedMap[b.Id] = b;
                }
            }

            if (Raw.IndustrialRev?.Buildings != null)
            {
                foreach (var b in Raw.IndustrialRev.Buildings)
                    mergedMap[b.Id] = b;
            }

            return mergedMap;
        }

        public bool IsIndustrialRevEnabled(IEnumerable<string> enabledDlcs)
        {
            return enabledDlcs != null && enabledDlcs.Contains("industrial_rev");
        }

        public Dictionary<string, BuildingRecipe> GetActiveBuildingMap(IEnumerable<string> enabledDlcs)
        {
            return IsIndustrialRevEnabled(enabledDlcs) ? IrMergedBuildings : BaseBuildings;
        }

        public bool AreBuildingMaterialsEnabled(BuildingRecipe b, HashSet<string> dlcSet)
        {
            if (b == null) return false;
            if (b.Inputs != null)
            {
                foreach (var inp in b.Inputs)
                {
                    if (inp != null && !string.IsNullOrEmpty(inp.MaterialId) &&
                        AllMaterials.TryGetValue(inp.MaterialId, out var mat) &&
                        !string.IsNullOrEmpty(mat.Dlc) && !dlcSet.Contains(mat.Dlc))
                        return false;
                }
            }
            if (b.Outputs != null)
            {
                foreach (var o in b.Outputs)
                {
                    if (o != null && !string.IsNullOrEmpty(o.MaterialId) &&
                        AllMaterials.TryGetValue(o.MaterialId, out var mat) &&
                        !string.IsNullOrEmpty(mat.Dlc) && !dlcSet.Contains(mat.Dlc))
                        return false;
                }
            }
            return true;
        }

        public List<BuildingRecipe> GetActiveBuildings(IEnumerable<string> enabledDlcs)
        {
            var dlcSet = new HashSet<string>(enabledDlcs ?? new[] { "base" });
            dlcSet.Add("base");
            var map = GetActiveBuildingMap(dlcSet);
            return map.Values.Where(b => dlcSet.Contains(b.Dlc) && AreBuildingMaterialsEnabled(b, dlcSet)).ToList();
        }

        public List<CritterSpec> GetActiveCritters(IEnumerable<string> enabledDlcs)
        {
            var dlcSet = new HashSet<string>(enabledDlcs ?? new[] { "base" });
            dlcSet.Add("base");
            return Raw.Critters.Where(c => dlcSet.Contains(c.Dlc)).ToList();
        }

        public List<PlantSpec> GetActivePlants(IEnumerable<string> enabledDlcs)
        {
            var dlcSet = new HashSet<string>(enabledDlcs ?? new[] { "base" });
            dlcSet.Add("base");
            return Raw.Plants.Where(p => dlcSet.Contains(p.Dlc)).ToList();
        }

        public List<GeyserSpec> GetActiveGeysers(IEnumerable<string> enabledDlcs)
        {
            var dlcSet = new HashSet<string>(enabledDlcs ?? new[] { "base" });
            dlcSet.Add("base");
            return AllGeysers.Values.Where(g => dlcSet.Contains(g.Dlc)).ToList();
        }

        public List<ProductionModuleTemplate> GetActiveTemplates(IEnumerable<string> enabledDlcs)
        {
            var dlcSet = new HashSet<string>(enabledDlcs ?? new[] { "base" });
            dlcSet.Add("base");
            return AllTemplates
                .Where(t => t.DlcRequired == null || t.DlcRequired.All(d => dlcSet.Contains(d)))
                .ToList();
        }

        public List<FoodRecipe> GetActiveFoodRecipes(IEnumerable<string> enabledDlcs)
        {
            var dlcSet = new HashSet<string>(enabledDlcs ?? new[] { "base" });
            dlcSet.Add("base");
            return FoodRecipes.Where(r => dlcSet.Contains(r.Dlc)).ToList();
        }

        public List<MaterialItem> GetActiveMaterials(IEnumerable<string> enabledDlcs)
        {
            bool ir = IsIndustrialRevEnabled(enabledDlcs);
            return AllMaterials.Values
                .Where(m => ir || m.Dlc != "industrial_rev")
                .ToList();
        }

        public List<WikiSubgraphPreset> GetActiveWikiPresets(IEnumerable<string> enabledDlcs)
        {
            bool ir = IsIndustrialRevEnabled(enabledDlcs);
            return WikiSubgraphPresets
                .Where(p => p.DlcRequired == null || !p.DlcRequired.Contains("industrial_rev") || ir)
                .ToList();
        }

        public List<DlcRouteShortcut> GetActiveDlcShortcuts(IEnumerable<string> enabledDlcs)
        {
            bool ir = IsIndustrialRevEnabled(enabledDlcs);
            return DlcRouteShortcuts
                .Where(s => s.DlcId != "industrial_rev" || ir)
                .ToList();
        }

        public string GetMaterialName(string materialId)
        {
            if (materialId != null && AllMaterials.TryGetValue(materialId, out var mat))
                return mat.Name;
            return materialId ?? "未知物质";
        }

        public PlantMutationSpec GetPlantMutation(string mutationId)
        {
            if (!string.IsNullOrEmpty(mutationId) && PlantMutations.TryGetValue(mutationId, out var m))
                return m;
            if (PlantMutations.TryGetValue("original", out var orig))
                return orig;
            return new PlantMutationSpec { Id = "original", Name = "普通", EnglishName = "Original", Dlc = "base" };
        }

        public GeyserInstance CreateDefaultGeyserInstance(string geyserId, string customLabel = null, int geotunerCount = 0)
        {
            if (!AllGeysers.TryGetValue(geyserId, out var spec))
                spec = Raw.Geysers.First();

            return new GeyserInstance
            {
                InstanceId = $"gey-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{Guid.NewGuid().ToString("N").Substring(0, 4)}",
                GeyserId = spec.Id,
                CustomLabel = string.IsNullOrWhiteSpace(customLabel) ? spec.Name : customLabel,
                Count = 1,
                EruptionRateGs = spec.DefaultEruptionRateGs,
                EruptionDurationSec = spec.DefaultEruptionDurationSec,
                EruptionPeriodSec = spec.DefaultEruptionPeriodSec,
                ActiveCycles = spec.DefaultActiveCycles,
                TotalPeriodCycles = spec.DefaultTotalPeriodCycles,
                GeotunerCount = Math.Max(0, Math.Min(5, geotunerCount)),
                FissureStageMode = spec.TwoStageDrill != null ? "dual_cycle" : null,
                DrillOutputKgPerCycle = spec.TwoStageDrill?.DefaultDrillOutputKgPerCycle,
                DrillInputKgPerCycle = spec.TwoStageDrill?.DefaultDrillInputKgPerCycle,
            };
        }

        public UserCustomModule CreateCustomModuleFromTemplate(ProductionModuleTemplate tpl, string nameSuffix = "")
        {
            var ts = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            var mod = new UserCustomModule
            {
                Id = $"umod-{ts}-{Guid.NewGuid().ToString("N").Substring(0, 4)}",
                Name = $"{tpl.Name}{nameSuffix}",
                Domain = tpl.Domain ?? "industrial",
                Notes = tpl.Description ?? "",
                UpdatedAt = System.DateTime.UtcNow.ToString("o"),
                Buildings = new List<BuildingEntry>(),
                Critters = new List<ModuleCritterItem>(),
                Plants = new List<ModulePlantItem>(),
                Geysers = new List<GeyserInstance>(),
                ExtraBom = new List<ConstructionMaterial>()
            };

            if (tpl.Buildings != null)
            {
                for (int i = 0; i < tpl.Buildings.Count; i++)
                {
                    var b = tpl.Buildings[i];
                    mod.Buildings.Add(new BuildingEntry
                    {
                        InstanceId = $"ub-{ts}-{i}-{b.BuildingId}",
                        BuildingId = b.BuildingId,
                        Count = b.Count,
                        UptimePercent = b.UptimePercent,
                        SupportEnabled = b.SupportEnabled ?? false,
                        SupportStacks = b.SupportStacks ?? 1
                    });
                }
            }

            if (tpl.Critters != null)
            {
                for (int i = 0; i < tpl.Critters.Count; i++)
                {
                    var c = tpl.Critters[i];
                    mod.Critters.Add(new ModuleCritterItem
                    {
                        Uid = $"uc-{ts}-{i}-{c.CritterId}",
                        CritterId = c.CritterId,
                        DietId = c.DietId,
                        Count = c.Count,
                        TameHappy = c.TameHappy ?? true,
                        AquaticGroomed = c.AquaticGroomed ?? true,
                        EggMode = c.EggMode ?? "hatch_meat",
                        IncubationBoost = c.IncubationBoost,
                        SeaquineMilkMode = c.SeaquineMilkMode,
                        HappinessBonus = c.HappinessBonus,
                        ProcessingOptions = c.ProcessingOptions != null
                            ? new Dictionary<string, string>(c.ProcessingOptions)
                            : null,
                        PreferredPreyCritterId = c.PreferredPreyCritterId,
                        ExtraDiets = c.ExtraDiets != null
                            ? c.ExtraDiets.Select(ex => new ExtraCritterDietSlot
                            {
                                DietId = ex.DietId,
                                PreferredPreyCritterId = ex.PreferredPreyCritterId
                            }).ToList()
                            : null
                    });
                }
            }

            if (tpl.Plants != null)
            {
                for (int i = 0; i < tpl.Plants.Count; i++)
                {
                    var p = tpl.Plants[i];
                    mod.Plants.Add(new ModulePlantItem
                    {
                        Uid = $"up-{ts}-{i}-{p.PlantId}",
                        PlantId = p.PlantId,
                        Count = p.Count,
                        Wild = p.Wild ?? false,
                        FlowerPot = p.FlowerPot,
                        CritterBoost = p.CritterBoost,
                        FarmerTouch = p.FarmerTouch,
                        Mutation = p.Mutation,
                        PreferredPreyCritterId = p.PreferredPreyCritterId
                    });
                }
            }

            if (tpl.DefaultGeysers != null)
            {
                foreach (var g in tpl.DefaultGeysers)
                {
                    var inst = CreateDefaultGeyserInstance(g.GeyserId, g.Label, g.GeotunerCount ?? 0);
                    inst.Count = Math.Max(1, g.Count);
                    mod.Geysers.Add(inst);
                }
            }

            if (tpl.ExtraBom != null)
            {
                foreach (var e in tpl.ExtraBom)
                {
                    mod.ExtraBom.Add(new ConstructionMaterial
                    {
                        MaterialId = e.MaterialId,
                        AmountKg = e.AmountKg
                    });
                }
            }

            return mod;
        }
    }
}
