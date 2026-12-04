using System;
using System.Collections.Generic;
using System.Linq;
using OniModulePlannerMod.Models;
using PeterHan.PLib.Core;

namespace OniModulePlannerMod.Services
{
    public static class SaveGameBridge
    {
        private static readonly Dictionary<string, string> OnGameGeyserIdMap = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            { "steam", "cool_steam_vent" },
            { "hot_steam", "steam_vent" },
            { "hot_water", "water_geyser" },
            { "slush_water", "cool_slush_geyser" },
            { "slush_salt_water", "cool_salt_slush_geyser" },
            { "filthy_water", "polluted_water_vent" },
            { "salt_water", "salt_water_geyser" },
            { "methane", "natural_gas_geyser" },
            { "hot_hydrogen", "hydrogen_vent" },
            { "chlorine_gas", "chlorine_gas_vent" },
            { "hot_po2", "hot_polluted_oxygen_vent" },
            { "slimy_po2", "infectious_polluted_oxygen_vent" },
            { "hot_co2", "carbon_dioxide_vent" },
            { "liquid_co2", "carbon_dioxide_geyser" },
            { "small_volcano", "minor_volcano" },
            { "big_volcano", "volcano" },
            { "molten_copper", "copper_volcano" },
            { "molten_gold", "gold_volcano" },
            { "molten_iron", "iron_volcano" },
            { "molten_cobalt", "cobalt_volcano" },
            { "molten_aluminum", "aluminum_volcano" },
            { "molten_tungsten", "tungsten_volcano" },
            { "molten_niobium", "niobium_volcano" },
            { "oil_drip", "leaky_oil_fissure" },
            { "liquid_sulfur", "sulfur_geyser" }
        };

        public static List<string> DetectActiveDlcs()
        {
            var result = new List<string> { "base" };
            try
            {
                if (IsDlcActiveSafe("EXPANSION1_ID")) result.Add("spaced_out");
                if (IsDlcActiveSafe("DLC2_ID")) result.Add("frosty");
                if (IsDlcActiveSafe("DLC3_ID")) result.Add("bionic");
                if (IsDlcActiveSafe("DLC4_ID")) result.Add("prehistoric");
                if (IsDlcActiveSafe("DLC5_ID")) result.Add("aquatic");

                var mods = Global.Instance?.modManager?.mods;
                if (mods != null)
                {
                    bool hasIr = mods.Any(m =>
                        m != null &&
                        m.IsActive() &&
                        ((m.staticID != null && m.staticID.IndexOf("Ronivan", StringComparison.OrdinalIgnoreCase) >= 0) ||
                         (m.title != null && (m.title.IndexOf("Industrial Revolution", StringComparison.OrdinalIgnoreCase) >= 0 ||
                                              m.title.IndexOf("Ronivan", StringComparison.OrdinalIgnoreCase) >= 0))));
                    if (hasIr) result.Add("industrial_rev");
                }
            }
            catch (Exception ex)
            {
                PUtil.LogWarning($"[OniModulePlanner] DetectActiveDlcs fallback: {ex.Message}");
            }
            return result;
        }

        private static bool IsDlcActiveSafe(string dlcId)
        {
            try
            {
                if (SaveLoader.Instance != null)
                    return Game.IsDlcActiveForCurrentSave(dlcId);
                return DlcManager.IsContentSubscribed(dlcId);
            }
            catch
            {
                return false;
            }
        }

        public static List<GeyserInstance> ScanAnalyzedGeysers(CatalogRepository catalog)
        {
            var list = new List<GeyserInstance>();
            try
            {
                if (Components.Geysers == null || ClusterManager.Instance == null)
                    return list;

                var allGeysers = new List<Geyser>();
                foreach (var world in ClusterManager.Instance.WorldContainers)
                {
                    if (world == null) continue;
                    var worldGeysers = Components.Geysers.GetItems(world.id);
                    if (worldGeysers != null)
                        allGeysers.AddRange(worldGeysers);
                }

                int idx = 1;
                foreach (var geyser in allGeysers)
                {
                    if (geyser == null || geyser.configuration == null)
                        continue;

                    var studyable = geyser.GetComponent<Studyable>();
                    if (studyable != null && !studyable.Studied)
                        continue;

                    string rawTypeId = geyser.configuration.geyserType?.id;
                    if (string.IsNullOrEmpty(rawTypeId) || !OnGameGeyserIdMap.TryGetValue(rawTypeId, out var mappedId))
                        continue;
                    if (!catalog.AllGeysers.TryGetValue(mappedId, out var spec))
                        continue;

                    double emitRateGs = geyser.configuration.GetEmitRate() * 1000.0; // kg/s -> g/s
                    double erDuration = geyser.configuration.GetOnDuration();
                    double erPeriod = geyser.configuration.GetIterationLength();
                    double activeCycles = geyser.configuration.GetYearOnDuration() / 600.0;
                    double totalCycles = geyser.configuration.GetYearLength() / 600.0;

                    list.Add(new GeyserInstance
                    {
                        InstanceId = $"save-gey-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{idx}",
                        GeyserId = spec.Id,
                        CustomLabel = $"{spec.Name} (存档#{idx})",
                        Count = 1,
                        EruptionRateGs = Math.Round(emitRateGs, 1),
                        EruptionDurationSec = Math.Round(erDuration, 1),
                        EruptionPeriodSec = Math.Round(erPeriod, 1),
                        ActiveCycles = Math.Round(activeCycles, 1),
                        TotalPeriodCycles = Math.Round(totalCycles, 1),
                        GeotunerCount = 0
                    });
                    idx++;
                }
            }
            catch (Exception ex)
            {
                PUtil.LogWarning($"[OniModulePlanner] ScanAnalyzedGeysers error: {ex.Message}");
            }
            return list;
        }
    }
}
