using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using OniModulePlannerMod.Engine;
using OniModulePlannerMod.Models;

namespace OniModulePlannerMod.Services
{
    public sealed class UserModuleStore
    {
        private readonly string _storagePath;
        private readonly CatalogRepository _catalog;

        public PlannerExchangeDocument Document { get; private set; }

        public UserModuleStore(string storagePath, CatalogRepository catalog, bool defaultKgPerCycle = true)
        {
            _storagePath = storagePath;
            _catalog = catalog;
            Document = LoadOrCreate(defaultKgPerCycle);
        }

        private PlannerExchangeDocument LoadOrCreate(bool defaultKgPerCycle)
        {
            try
            {
                if (File.Exists(_storagePath))
                {
                    var raw = File.ReadAllText(_storagePath);
                    var doc = JsonConvert.DeserializeObject<PlannerExchangeDocument>(raw);
                    if (doc != null && doc.CustomModules != null && doc.CustomModules.Count > 0)
                    {
                        EnsureValid(doc);
                        return doc;
                    }
                }
            }
            catch
            {
                // Fall back to fresh document
            }

            var fresh = new PlannerExchangeDocument
            {
                TimeUnit = defaultKgPerCycle ? "kg_per_cycle" : "g_per_sec",
                EnabledDlcs = new List<string> { "base", "spaced_out", "frosty", "bionic", "prehistoric", "aquatic" }
            };

            var defaultTpl = _catalog.AllTemplates.FirstOrDefault(t => t.Id == "spom_rodriguez")
                ?? _catalog.AllTemplates.FirstOrDefault();
            var initialMod = defaultTpl != null
                ? _catalog.CreateCustomModuleFromTemplate(defaultTpl)
                : CreateBlankModule("industrial", "我的自定义模块 #1");

            fresh.CustomModules.Add(initialMod);
            fresh.ActiveCustomModuleId = initialMod.Id;
            EnsureMapsValid(fresh);
            return fresh;
        }

        private void EnsureValid(PlannerExchangeDocument doc)
        {
            var cleanedDlcs = new List<string> { "base" };
            if (doc.EnabledDlcs != null)
            {
                foreach (var d in doc.EnabledDlcs)
                {
                    if (!string.IsNullOrWhiteSpace(d) && !cleanedDlcs.Contains(d))
                        cleanedDlcs.Add(d);
                }
            }
            doc.EnabledDlcs = cleanedDlcs;

            if (doc.TimeUnit != "g_per_sec" && doc.TimeUnit != "kg_per_cycle")
                doc.TimeUnit = "kg_per_cycle";

            if (doc.StochasticYieldMode != "conservative" &&
                doc.StochasticYieldMode != "expected" &&
                doc.StochasticYieldMode != "optimistic")
            {
                doc.StochasticYieldMode = "expected";
            }

            if (doc.CustomModules == null || doc.CustomModules.Count == 0)
                doc.CustomModules = new List<UserCustomModule> { CreateBlankModule("industrial", "我的自定义模块 #1") };

            foreach (var mod in doc.CustomModules)
            {
                if (mod == null) continue;
                if (mod.PresetFlows == null)
                    mod.PresetFlows = new List<ModulePresetFlow>();
                if (mod.Buildings != null)
                {
                    foreach (var b in mod.Buildings)
                        WorkbenchCalculator.NormalizeLegacyBuildingEntry(b);
                }
            }

            if (string.IsNullOrEmpty(doc.ActiveCustomModuleId) ||
                !doc.CustomModules.Any(m => m.Id == doc.ActiveCustomModuleId))
            {
                doc.ActiveCustomModuleId = doc.CustomModules[0].Id;
            }

            EnsureMapsValid(doc);
        }

        private static void EnsureMapsValid(PlannerExchangeDocument doc)
        {
            if (doc.Duplicants == null) doc.Duplicants = new DuplicantConfig();
            if (doc.Buildings == null) doc.Buildings = new List<BuildingEntry>();
            foreach (var b in doc.Buildings)
                WorkbenchCalculator.NormalizeLegacyBuildingEntry(b);
            if (doc.Stockpiles == null) doc.Stockpiles = new Dictionary<string, double>();
            if (doc.Ranches == null) doc.Ranches = new List<RanchEntry>();
            if (doc.Plants == null) doc.Plants = new List<PlantEntry>();
            if (doc.PlannerRanches == null) doc.PlannerRanches = new List<RanchEntry>();
            if (doc.PlannerPlants == null) doc.PlannerPlants = new List<PlantEntry>();
            if (doc.Geysers == null) doc.Geysers = new List<GeyserInstance>();
            if (doc.IncludedModules == null) doc.IncludedModules = new List<ColonyModuleLink>();

            if (doc.Maps == null || doc.Maps.Count == 0)
            {
                var defMap = new ColonyMapProfile
                {
                    Id = "map-default",
                    Name = "主星",
                    WorldId = null,
                    Duplicants = doc.Duplicants,
                    Buildings = doc.Buildings,
                    Stockpiles = doc.Stockpiles,
                    Ranches = doc.Ranches,
                    Plants = doc.Plants,
                    Geysers = doc.Geysers,
                    IncludedModules = doc.IncludedModules,
                    IncludeBuildingsInLoop = doc.IncludeBuildingsInLoop,
                    IncludeRanchesInLoop = doc.IncludeRanchesInLoop,
                    IncludePlantsInLoop = doc.IncludePlantsInLoop,
                    IncludeGeysersInLoop = doc.IncludeGeysersInLoop
                };
                doc.Maps = new List<ColonyMapProfile> { defMap };
                doc.ActiveMapId = defMap.Id;
                return;
            }

            foreach (var map in doc.Maps)
            {
                if (map == null) continue;
                if (map.Duplicants == null) map.Duplicants = new DuplicantConfig();
                if (map.Buildings == null) map.Buildings = new List<BuildingEntry>();
                if (map.Stockpiles == null) map.Stockpiles = new Dictionary<string, double>();
                if (map.Ranches == null) map.Ranches = new List<RanchEntry>();
                if (map.Plants == null) map.Plants = new List<PlantEntry>();
                if (map.Geysers == null) map.Geysers = new List<GeyserInstance>();
                if (map.IncludedModules == null) map.IncludedModules = new List<ColonyModuleLink>();
            }

            if (string.IsNullOrEmpty(doc.ActiveMapId) || !doc.Maps.Any(m => m.Id == doc.ActiveMapId))
                doc.ActiveMapId = doc.Maps[0].Id;

            var active = doc.Maps.FirstOrDefault(m => m.Id == doc.ActiveMapId) ?? doc.Maps[0];
            bool topEmpty = doc.Buildings.Count == 0 && doc.Ranches.Count == 0 && doc.Plants.Count == 0 &&
                            doc.Geysers.Count == 0 && doc.IncludedModules.Count == 0;
            bool mapHasData = active.Buildings.Count > 0 || active.Ranches.Count > 0 || active.Plants.Count > 0 ||
                              active.Geysers.Count > 0 || active.IncludedModules.Count > 0;
            if (topEmpty && mapHasData)
            {
                doc.Duplicants = active.Duplicants;
                doc.Buildings = active.Buildings;
                doc.Stockpiles = active.Stockpiles;
                doc.Ranches = active.Ranches;
                doc.Plants = active.Plants;
                doc.Geysers = active.Geysers;
                doc.IncludedModules = active.IncludedModules;
                doc.IncludeBuildingsInLoop = active.IncludeBuildingsInLoop;
                doc.IncludeRanchesInLoop = active.IncludeRanchesInLoop;
                doc.IncludePlantsInLoop = active.IncludePlantsInLoop;
                doc.IncludeGeysersInLoop = active.IncludeGeysersInLoop;
            }
        }

        public ColonyMapProfile ActiveMap
        {
            get
            {
                EnsureMapsValid(Document);
                return Document.Maps.FirstOrDefault(m => m.Id == Document.ActiveMapId) ?? Document.Maps[0];
            }
        }

        public void SyncActiveMapFromDocument()
        {
            var cur = ActiveMap;
            cur.Duplicants = Document.Duplicants ?? new DuplicantConfig();
            cur.Buildings = Document.Buildings ?? new List<BuildingEntry>();
            cur.Stockpiles = Document.Stockpiles ?? new Dictionary<string, double>();
            cur.Ranches = Document.Ranches ?? new List<RanchEntry>();
            cur.Plants = Document.Plants ?? new List<PlantEntry>();
            cur.Geysers = Document.Geysers ?? new List<GeyserInstance>();
            cur.IncludedModules = Document.IncludedModules ?? new List<ColonyModuleLink>();
            cur.IncludeBuildingsInLoop = Document.IncludeBuildingsInLoop;
            cur.IncludeRanchesInLoop = Document.IncludeRanchesInLoop;
            cur.IncludePlantsInLoop = Document.IncludePlantsInLoop;
            cur.IncludeGeysersInLoop = Document.IncludeGeysersInLoop;
        }

        private void ApplyMapToDocument(ColonyMapProfile target)
        {
            Document.ActiveMapId = target.Id;
            Document.Duplicants = target.Duplicants ?? (target.Duplicants = new DuplicantConfig());
            Document.Buildings = target.Buildings ?? (target.Buildings = new List<BuildingEntry>());
            Document.Stockpiles = target.Stockpiles ?? (target.Stockpiles = new Dictionary<string, double>());
            Document.Ranches = target.Ranches ?? (target.Ranches = new List<RanchEntry>());
            Document.Plants = target.Plants ?? (target.Plants = new List<PlantEntry>());
            Document.Geysers = target.Geysers ?? (target.Geysers = new List<GeyserInstance>());
            Document.IncludedModules = target.IncludedModules ?? (target.IncludedModules = new List<ColonyModuleLink>());
            Document.IncludeBuildingsInLoop = target.IncludeBuildingsInLoop;
            Document.IncludeRanchesInLoop = target.IncludeRanchesInLoop;
            Document.IncludePlantsInLoop = target.IncludePlantsInLoop;
            Document.IncludeGeysersInLoop = target.IncludeGeysersInLoop;
        }

        public bool SwitchMap(string mapId)
        {
            EnsureMapsValid(Document);
            var target = Document.Maps.FirstOrDefault(m => m.Id == mapId);
            if (target == null) return false;
            SyncActiveMapFromDocument();
            ApplyMapToDocument(target);
            Save();
            return true;
        }

        public ColonyMapProfile CreateMap(string name, int? worldId = null)
        {
            EnsureMapsValid(Document);
            SyncActiveMapFromDocument();
            var ts = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            var fresh = new ColonyMapProfile
            {
                Id = $"map-{ts}-{Guid.NewGuid().ToString("N").Substring(0, 4)}",
                Name = string.IsNullOrWhiteSpace(name) ? $"新地图 #{Document.Maps.Count + 1}" : name.Trim(),
                WorldId = worldId,
                Duplicants = new DuplicantConfig { NormalCount = 0, BionicCount = 0, FlydoCount = 0 },
                Buildings = new List<BuildingEntry>(),
                Stockpiles = new Dictionary<string, double>(),
                Ranches = new List<RanchEntry>(),
                Plants = new List<PlantEntry>(),
                Geysers = new List<GeyserInstance>(),
                IncludedModules = new List<ColonyModuleLink>(),
                IncludeBuildingsInLoop = true,
                IncludeRanchesInLoop = true,
                IncludePlantsInLoop = true,
                IncludeGeysersInLoop = true
            };
            Document.Maps.Add(fresh);
            ApplyMapToDocument(fresh);
            Save();
            return fresh;
        }

        public ColonyMapProfile SwitchOrCreateWorldMap(string worldName, int? worldId)
        {
            EnsureMapsValid(Document);
            SyncActiveMapFromDocument();
            var existing = Document.Maps.FirstOrDefault(m => m.WorldId == worldId && string.Equals(m.Name, worldName, StringComparison.Ordinal))
                ?? (worldId.HasValue ? Document.Maps.FirstOrDefault(m => m.WorldId == worldId) : null);
            if (existing != null)
            {
                ApplyMapToDocument(existing);
                Save();
                return existing;
            }
            return CreateMap(worldName, worldId);
        }

        public void RenameMap(string mapId, string newName)
        {
            if (string.IsNullOrWhiteSpace(newName)) return;
            EnsureMapsValid(Document);
            var target = Document.Maps.FirstOrDefault(m => m.Id == mapId);
            if (target == null) return;
            target.Name = newName.Trim();
            Save();
        }

        public bool DeleteMap(string mapId)
        {
            EnsureMapsValid(Document);
            if (Document.Maps.Count <= 1) return false;
            var target = Document.Maps.FirstOrDefault(m => m.Id == mapId);
            if (target == null) return false;
            SyncActiveMapFromDocument();
            Document.Maps.Remove(target);
            if (Document.ActiveMapId == mapId)
                ApplyMapToDocument(Document.Maps[0]);
            Save();
            return true;
        }

        public bool IncludeModuleInColony(string moduleId, double copies = 1)
        {
            if (string.IsNullOrEmpty(moduleId)) return false;
            if (Document.IncludedModules == null) Document.IncludedModules = new List<ColonyModuleLink>();
            var existing = Document.IncludedModules.FirstOrDefault(x => x.ModuleId == moduleId);
            if (existing != null)
            {
                existing.Enabled = true;
                if (copies > 0 && existing.Copies <= 0) existing.Copies = copies;
                Save();
                return false;
            }
            Document.IncludedModules.Add(new ColonyModuleLink { ModuleId = moduleId, Copies = Math.Max(1, copies), Enabled = true });
            Save();
            return true;
        }

        public bool ToggleModuleInColony(string moduleId)
        {
            if (string.IsNullOrEmpty(moduleId)) return false;
            if (Document.IncludedModules == null) Document.IncludedModules = new List<ColonyModuleLink>();
            var existing = Document.IncludedModules.FirstOrDefault(x => x.ModuleId == moduleId);
            if (existing == null)
            {
                Document.IncludedModules.Add(new ColonyModuleLink { ModuleId = moduleId, Copies = 1, Enabled = true });
                Save();
                return true;
            }
            existing.Enabled = !existing.Enabled;
            Save();
            return existing.Enabled;
        }

        public UserCustomModule ActiveModule
        {
            get
            {
                var found = Document.CustomModules.FirstOrDefault(m => m.Id == Document.ActiveCustomModuleId);
                return found ?? Document.CustomModules[0];
            }
        }

        public void SetActiveModule(string moduleId)
        {
            if (Document.CustomModules.Any(m => m.Id == moduleId))
            {
                Document.ActiveCustomModuleId = moduleId;
                Save();
            }
        }

        public UserCustomModule CreateBlankModule(string domain = "industrial", string name = null)
        {
            var ts = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            return new UserCustomModule
            {
                Id = $"umod-{ts}-{Guid.NewGuid().ToString("N").Substring(0, 4)}",
                Name = string.IsNullOrWhiteSpace(name) ? $"新建模块 #{Document?.CustomModules.Count + 1 ?? 1}" : name,
                Domain = domain,
                Notes = "",
                UpdatedAt = System.DateTime.UtcNow.ToString("o")
            };
        }

        public UserCustomModule AddBlankModule(string domain = "industrial", string name = null)
        {
            var mod = CreateBlankModule(domain, name);
            Document.CustomModules.Insert(0, mod);
            Document.ActiveCustomModuleId = mod.Id;
            Save();
            return mod;
        }

        public UserCustomModule AddFromTemplate(ProductionModuleTemplate tpl)
        {
            var mod = _catalog.CreateCustomModuleFromTemplate(tpl);
            Document.CustomModules.Insert(0, mod);
            Document.ActiveCustomModuleId = mod.Id;
            if (tpl.DlcRequired != null)
            {
                foreach (var dlc in tpl.DlcRequired)
                {
                    if (!Document.EnabledDlcs.Contains(dlc))
                        Document.EnabledDlcs.Add(dlc);
                }
            }
            Save();
            return mod;
        }

        public UserCustomModule DuplicateActiveModule()
        {
            var src = ActiveModule;
            var clone = JsonConvert.DeserializeObject<UserCustomModule>(JsonConvert.SerializeObject(src));
            var ts = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            clone.Id = $"umod-{ts}-{Guid.NewGuid().ToString("N").Substring(0, 4)}";
            clone.Name = $"{src.Name} (副本)";
            clone.UpdatedAt = System.DateTime.UtcNow.ToString("o");
            for (int i = 0; i < clone.Buildings.Count; i++)
                clone.Buildings[i].InstanceId = $"ub-{ts}-{i}";
            for (int i = 0; i < clone.Critters.Count; i++)
                clone.Critters[i].Uid = $"uc-{ts}-{i}";
            for (int i = 0; i < clone.Plants.Count; i++)
                clone.Plants[i].Uid = $"up-{ts}-{i}";
            for (int i = 0; i < clone.Geysers.Count; i++)
                clone.Geysers[i].InstanceId = $"ug-{ts}-{i}";
            if (clone.PresetFlows == null)
                clone.PresetFlows = new List<ModulePresetFlow>();
            for (int i = 0; i < clone.PresetFlows.Count; i++)
                clone.PresetFlows[i].Id = $"pf-{ts}-{i}";

            Document.CustomModules.Insert(0, clone);
            Document.ActiveCustomModuleId = clone.Id;
            Save();
            return clone;
        }

        public bool DeleteActiveModule()
        {
            if (Document.CustomModules.Count <= 1)
                return false;

            var cur = ActiveModule;
            Document.CustomModules.Remove(cur);
            Document.ActiveCustomModuleId = Document.CustomModules[0].Id;
            Save();
            return true;
        }

        public bool SyncEnabledDlcs(IEnumerable<string> detectedDlcs)
        {
            var next = new List<string> { "base" };
            if (detectedDlcs != null)
            {
                foreach (var d in detectedDlcs)
                {
                    if (!string.IsNullOrWhiteSpace(d) && !next.Contains(d))
                        next.Add(d);
                }
            }

            var currentList = Document.EnabledDlcs ?? new List<string>();
            var currentSet = new HashSet<string>(currentList);
            var nextSet = new HashSet<string>(next);
            if (currentList.Count == next.Count && currentSet.SetEquals(nextSet))
                return false;

            Document.EnabledDlcs = next;
            Save();
            return true;
        }

        public bool ToggleDlc(string dlcId)
        {
            if (string.IsNullOrWhiteSpace(dlcId) || dlcId == "base")
                return false;
            if (Document.EnabledDlcs == null)
                Document.EnabledDlcs = new List<string> { "base" };
            if (!Document.EnabledDlcs.Contains("base"))
                Document.EnabledDlcs.Insert(0, "base");

            bool enabledNow;
            if (Document.EnabledDlcs.Contains(dlcId))
            {
                Document.EnabledDlcs.Remove(dlcId);
                enabledNow = false;
            }
            else
            {
                Document.EnabledDlcs.Add(dlcId);
                enabledNow = true;
            }
            Save();
            return enabledNow;
        }

        public void ApplyColonyPreset(ColonyPreset preset)
        {
            if (preset == null) return;
            var dlcs = new List<string> { "base" };
            if (preset.Dlcs != null)
            {
                foreach (var d in preset.Dlcs)
                    if (!string.IsNullOrWhiteSpace(d) && !dlcs.Contains(d)) dlcs.Add(d);
            }
            Document.EnabledDlcs = dlcs;
            Document.Duplicants = JsonConvert.DeserializeObject<DuplicantConfig>(JsonConvert.SerializeObject(preset.Duplicants ?? new DuplicantConfig()));
            Document.Buildings = JsonConvert.DeserializeObject<List<BuildingEntry>>(JsonConvert.SerializeObject(preset.Buildings ?? new List<BuildingEntry>()));
            Document.Stockpiles = preset.Stockpiles != null
                ? new Dictionary<string, double>(preset.Stockpiles)
                : new Dictionary<string, double>();
            Document.Ranches = JsonConvert.DeserializeObject<List<RanchEntry>>(JsonConvert.SerializeObject(preset.Ranches ?? new List<RanchEntry>()));
            if (Document.Ranches.Count > 0)
                Document.IncludeRanchesInLoop = true;
            Save();
        }

        public (int Added, int Skipped) MergeScannedGeysers(UserCustomModule mod, IEnumerable<GeyserInstance> scanned, string currentSaveId = null)
        {
            if (mod == null || scanned == null)
                return (0, 0);
            if (mod.Geysers == null)
                mod.Geysers = new List<GeyserInstance>();

            int added = 0;
            int skipped = 0;
            foreach (var g in scanned)
            {
                if (g == null) continue;
                string targetSaveId = !string.IsNullOrEmpty(g.SourceSaveId) ? g.SourceSaveId : currentSaveId;
                if (!string.IsNullOrEmpty(targetSaveId) && string.IsNullOrEmpty(g.SourceSaveId))
                    g.SourceSaveId = targetSaveId;

                bool exists = mod.Geysers.Any(existing =>
                {
                    // Never deduplicate against a geyser belonging to a different save
                    if (!string.IsNullOrEmpty(existing.SourceSaveId) &&
                        !string.IsNullOrEmpty(targetSaveId) &&
                        !string.Equals(existing.SourceSaveId, targetSaveId, StringComparison.Ordinal))
                    {
                        return false;
                    }

                    if (!string.IsNullOrEmpty(g.InstanceId) && string.Equals(existing.InstanceId, g.InstanceId, StringComparison.Ordinal))
                        return true;

                    bool bothHaveSaveCoordId =
                        !string.IsNullOrEmpty(existing.InstanceId) &&
                        existing.InstanceId.StartsWith("save-gey-", StringComparison.Ordinal) &&
                        existing.InstanceId.Contains("-c") &&
                        !string.IsNullOrEmpty(g.InstanceId) &&
                        g.InstanceId.StartsWith("save-gey-", StringComparison.Ordinal) &&
                        g.InstanceId.Contains("-c");
                    if (bothHaveSaveCoordId)
                        return false;

                    return string.Equals(existing.GeyserId, g.GeyserId, StringComparison.Ordinal) &&
                           Math.Abs(existing.EruptionRateGs - g.EruptionRateGs) < 0.15 &&
                           Math.Abs(existing.EruptionDurationSec - g.EruptionDurationSec) < 0.15 &&
                           Math.Abs(existing.EruptionPeriodSec - g.EruptionPeriodSec) < 0.15 &&
                           Math.Abs(existing.ActiveCycles - g.ActiveCycles) < 0.15 &&
                           Math.Abs(existing.TotalPeriodCycles - g.TotalPeriodCycles) < 0.15;
                });

                if (exists)
                {
                    skipped++;
                }
                else
                {
                    mod.Geysers.Add(g);
                    added++;
                }
            }

            if (added > 0)
                Save();

            return (added, skipped);
        }

        public (int Added, int Updated) MergeBuildings(List<BuildingEntry> target, IEnumerable<BuildingEntry> incoming, bool replaceExisting = false)
        {
            if (target == null || incoming == null) return (0, 0);
            if (replaceExisting) target.Clear();
            int added = 0, updated = 0;
            foreach (var inc in incoming)
            {
                if (inc == null || string.IsNullOrEmpty(inc.BuildingId) || inc.Count <= 0) continue;
                var existing = target.FirstOrDefault(x => string.Equals(x.BuildingId, inc.BuildingId, StringComparison.OrdinalIgnoreCase));
                if (existing != null)
                {
                    existing.Count = inc.Count;
                    existing.UptimePercent = inc.UptimePercent;
                    if (inc.AutoDutyFromFlow.HasValue)
                        existing.AutoDutyFromFlow = inc.AutoDutyFromFlow;
                    updated++;
                }
                else
                {
                    target.Add(new BuildingEntry
                    {
                        InstanceId = string.IsNullOrEmpty(inc.InstanceId) ? $"cb-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{Guid.NewGuid().ToString("N").Substring(0, 4)}" : inc.InstanceId,
                        BuildingId = inc.BuildingId,
                        Count = inc.Count,
                        UptimePercent = inc.UptimePercent,
                        AutoDutyFromFlow = inc.AutoDutyFromFlow,
                        AutoDutyBasis = inc.AutoDutyBasis,
                        AutoDutyMaterialId = inc.AutoDutyMaterialId,
                        SupportEnabled = inc.SupportEnabled,
                        SupportStacks = inc.SupportStacks,
                        EnabledStages = inc.EnabledStages != null ? new List<string>(inc.EnabledStages) : null,
                        StageConfigs = inc.StageConfigs != null
                            ? inc.StageConfigs.ToDictionary(
                                kv => kv.Key,
                                kv => new BuildingStageRuntimeConfig
                                {
                                    Enabled = kv.Value.Enabled,
                                    UptimePercent = kv.Value.UptimePercent,
                                    AutoDutyFromFlow = kv.Value.AutoDutyFromFlow,
                                    AutoDutyBasis = kv.Value.AutoDutyBasis,
                                    AutoDutyMaterialId = kv.Value.AutoDutyMaterialId
                                })
                            : null,
                        SelectedFuelId = inc.SelectedFuelId
                    });
                    added++;
                }
            }
            if (added > 0 || updated > 0 || replaceExisting) Save();
            return (added, updated);
        }

        public (int Added, int Updated) MergeRanches(List<RanchEntry> target, IEnumerable<RanchEntry> incoming, bool replaceExisting = false)
        {
            if (target == null || incoming == null) return (0, 0);
            if (replaceExisting) target.Clear();
            int added = 0, updated = 0;

            // First aggregate incoming entries by (CritterId, TameHappy, DietId) so checking multiple groups
            // of the same species (e.g. RealRanch + manually checked FreeRange) sums instead of overwriting.
            var aggregated = new List<RanchEntry>();
            foreach (var raw in incoming)
            {
                if (raw == null || string.IsNullOrEmpty(raw.CritterId) || raw.Count <= 0) continue;
                var sameInBatch = aggregated.FirstOrDefault(x =>
                    string.Equals(x.CritterId, raw.CritterId, StringComparison.OrdinalIgnoreCase) &&
                    x.TameHappy == raw.TameHappy &&
                    string.Equals(x.DietId ?? "", raw.DietId ?? "", StringComparison.OrdinalIgnoreCase));
                if (sameInBatch != null)
                {
                    sameInBatch.Count += raw.Count;
                    if (raw.AquaticGroomed) sameInBatch.AquaticGroomed = true;
                }
                else
                {
                    aggregated.Add(new RanchEntry
                    {
                        InstanceId = raw.InstanceId,
                        CritterId = raw.CritterId,
                        DietId = raw.DietId,
                        Count = raw.Count,
                        TameHappy = raw.TameHappy,
                        AquaticGroomed = raw.AquaticGroomed,
                        PlantMode = raw.PlantMode ?? "domestic",
                        EggMode = raw.EggMode ?? "hatch_meat",
                        IncubationBoost = raw.IncubationBoost,
                        SeaquineMilkMode = raw.SeaquineMilkMode,
                        HappinessBonus = raw.HappinessBonus,
                        ProcessingOptions = raw.ProcessingOptions != null ? new Dictionary<string, string>(raw.ProcessingOptions) : null,
                        PreferredPreyCritterId = raw.PreferredPreyCritterId,
                        ExtraDiets = raw.ExtraDiets != null
                            ? raw.ExtraDiets.Select(ex => new ExtraCritterDietSlot
                            {
                                DietId = ex.DietId,
                                PreferredPreyCritterId = ex.PreferredPreyCritterId
                            }).ToList()
                            : null
                    });
                }
            }

            foreach (var inc in aggregated)
            {
                var existing = target.FirstOrDefault(x =>
                    string.Equals(x.CritterId, inc.CritterId, StringComparison.OrdinalIgnoreCase) &&
                    x.TameHappy == inc.TameHappy &&
                    (string.IsNullOrEmpty(inc.DietId) || string.IsNullOrEmpty(x.DietId) ||
                     string.Equals(x.DietId, inc.DietId, StringComparison.OrdinalIgnoreCase)));
                if (existing != null)
                {
                    existing.Count = inc.Count;
                    if (!string.IsNullOrEmpty(inc.DietId))
                        existing.DietId = inc.DietId;
                    existing.AquaticGroomed = inc.AquaticGroomed;
                    updated++;
                }
                else
                {
                    target.Add(new RanchEntry
                    {
                        InstanceId = $"rn-imp-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{Guid.NewGuid().ToString("N").Substring(0, 4)}",
                        CritterId = inc.CritterId,
                        DietId = inc.DietId,
                        Count = inc.Count,
                        TameHappy = inc.TameHappy,
                        AquaticGroomed = inc.AquaticGroomed,
                        PlantMode = inc.PlantMode ?? "domestic",
                        EggMode = inc.EggMode ?? "hatch_meat",
                        IncubationBoost = inc.IncubationBoost,
                        SeaquineMilkMode = inc.SeaquineMilkMode,
                        HappinessBonus = inc.HappinessBonus,
                        ProcessingOptions = inc.ProcessingOptions != null ? new Dictionary<string, string>(inc.ProcessingOptions) : null,
                        PreferredPreyCritterId = inc.PreferredPreyCritterId,
                        ExtraDiets = inc.ExtraDiets != null
                            ? inc.ExtraDiets.Select(ex => new ExtraCritterDietSlot
                            {
                                DietId = ex.DietId,
                                PreferredPreyCritterId = ex.PreferredPreyCritterId
                            }).ToList()
                            : null
                    });
                    added++;
                }
            }
            if (added > 0 || updated > 0 || replaceExisting) Save();
            return (added, updated);
        }

        public (int Added, int Updated) MergePlants(List<PlantEntry> target, IEnumerable<PlantEntry> incoming, bool replaceExisting = false)
        {
            if (target == null || incoming == null) return (0, 0);
            if (replaceExisting) target.Clear();
            int added = 0, updated = 0;
            foreach (var inc in incoming)
            {
                if (inc == null || string.IsNullOrEmpty(inc.PlantId) || inc.Count <= 0) continue;
                bool incPot = inc.FlowerPot ?? false;
                string incMut = string.IsNullOrEmpty(inc.Mutation) || string.Equals(inc.Mutation, "original", StringComparison.OrdinalIgnoreCase)
                    ? ""
                    : inc.Mutation;
                var existing = target.FirstOrDefault(x =>
                {
                    string xMut = string.IsNullOrEmpty(x.Mutation) || string.Equals(x.Mutation, "original", StringComparison.OrdinalIgnoreCase)
                        ? ""
                        : x.Mutation;
                    return string.Equals(x.PlantId, inc.PlantId, StringComparison.OrdinalIgnoreCase) &&
                           x.Wild == inc.Wild &&
                           (x.FlowerPot ?? false) == incPot &&
                           string.Equals(xMut, incMut, StringComparison.OrdinalIgnoreCase);
                });
                if (existing != null)
                {
                    existing.Count = inc.Count;
                    updated++;
                }
                else
                {
                    target.Add(new PlantEntry
                    {
                        InstanceId = $"pl-imp-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{Guid.NewGuid().ToString("N").Substring(0, 4)}",
                        PlantId = inc.PlantId,
                        Count = inc.Count,
                        Wild = inc.Wild,
                        FlowerPot = inc.FlowerPot,
                        CritterBoost = inc.CritterBoost,
                        FarmerTouch = inc.FarmerTouch,
                        Mutation = string.IsNullOrEmpty(incMut) ? null : incMut
                    });
                    added++;
                }
            }
            if (added > 0 || updated > 0 || replaceExisting) Save();
            return (added, updated);
        }

        public void Save()
        {
            try
            {
                var dir = Path.GetDirectoryName(_storagePath);
                if (!string.IsNullOrEmpty(dir))
                    Directory.CreateDirectory(dir);
                ActiveModule.UpdatedAt = System.DateTime.UtcNow.ToString("o");
                var json = ExportToWebCompatibleJson();
                File.WriteAllText(_storagePath, json);
            }
            catch
            {
                // Non-fatal persistence failure
            }
        }

        public string ExportToWebCompatibleJson(string currentSaveId = null, bool filterForeignSaveGeysers = false)
        {
            Document.Version = "ONI-U60-Planner-1.1";
            EnsureValid(Document);
            SyncActiveMapFromDocument();
            var settings = new JsonSerializerSettings
            {
                NullValueHandling = NullValueHandling.Ignore
            };

            if (!filterForeignSaveGeysers)
                return JsonConvert.SerializeObject(Document, Formatting.Indented, settings);

            var clone = JsonConvert.DeserializeObject<PlannerExchangeDocument>(JsonConvert.SerializeObject(Document, settings));
            if (clone?.CustomModules != null)
            {
                foreach (var mod in clone.CustomModules)
                {
                    if (mod?.Geysers == null) continue;
                    mod.Geysers = mod.Geysers
                        .Where(g => OniModulePlannerMod.Engine.WorkbenchCalculator.IsGeyserVisibleForSave(g, currentSaveId))
                        .ToList();
                }
            }
            return JsonConvert.SerializeObject(clone, Formatting.Indented, settings);
        }

        /// <summary>
        /// Accepts either a full web SavedColonyState (ONI-U60-Planner-1.1) JSON or a single UserCustomModule JSON.
        /// </summary>
        public (bool Ok, string Message) ImportFromJson(string rawJson)
        {
            if (string.IsNullOrWhiteSpace(rawJson))
                return (false, "剪贴板为空，请先在网页端点击「导出 JSON」并复制。");

            try
            {
                var token = JToken.Parse(rawJson);
                if (token.Type != JTokenType.Object)
                    return (false, "JSON 顶层必须是对象。");

                var obj = (JObject)token;
                if (obj["customModules"] is JArray arr && arr.Count > 0)
                {
                    var imported = obj.ToObject<PlannerExchangeDocument>();
                    if (imported == null || imported.CustomModules == null || imported.CustomModules.Count == 0)
                        return (false, "未能解析出有效的 customModules。");

                    EnsureValid(imported);
                    Document = imported;
                    Save();
                    return (true, $"已成功导入 {imported.CustomModules.Count} 个自定义模块（兼容网页端配置）。");
                }

                // Single UserCustomModule object
                if (obj["buildings"] != null || obj["critters"] != null || obj["plants"] != null || obj["geysers"] != null)
                {
                    var single = obj.ToObject<UserCustomModule>();
                    if (single == null)
                        return (false, "单个模块解析失败。");
                    if (string.IsNullOrWhiteSpace(single.Id))
                        single.Id = $"umod-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}";
                    if (string.IsNullOrWhiteSpace(single.Name))
                        single.Name = "导入的模块";

                    Document.CustomModules.Insert(0, single);
                    Document.ActiveCustomModuleId = single.Id;
                    Save();
                    return (true, $"已导入单个模块「{single.Name}」。");
                }

                return (false, "未找到 customModules 或模块内容字段，请确认复制的是 ONI-U60-Planner JSON。");
            }
            catch (Exception ex)
            {
                return (false, $"JSON 解析失败：{ex.Message}");
            }
        }
    }
}
