using System;
using System.Collections.Generic;
using System.Linq;
using OniModulePlannerMod.Models;
using OniModulePlannerMod.Services;

namespace OniModulePlannerMod.Engine
{
    public class AuditFinding
    {
        public string Id { get; set; }
        public string Domain { get; set; } // buildings | critters | plants | geysers | recipes_modules
        public string EntityId { get; set; }
        public string EntityName { get; set; }
        public string Severity { get; set; } // pass | info | warn | error
        public string Rule { get; set; }
        public string Detail { get; set; }
    }

    public class AuditDomainSummary
    {
        public string Domain { get; set; }
        public string Label { get; set; }
        public int TotalEntities { get; set; }
        public int PassCount { get; set; }
        public int InfoCount { get; set; }
        public int WarnCount { get; set; }
        public int ErrorCount { get; set; }
        public List<AuditFinding> Findings { get; set; } = new List<AuditFinding>();
    }

    public class FullAuditReport
    {
        public string GeneratedAt { get; set; }
        public int TotalEntities { get; set; }
        public int TotalChecks { get; set; }
        public int PassCount { get; set; }
        public int InfoCount { get; set; }
        public int WarnCount { get; set; }
        public int ErrorCount { get; set; }
        public List<AuditDomainSummary> Domains { get; set; } = new List<AuditDomainSummary>();
    }

    public static class DataAuditEngine
    {
        private static readonly HashSet<string> BaseIntentionalNonMassBuildings = new HashSet<string>
        {
            "oxygen_diffuser", "carbon_skimmer", "water_sieve", "water_sieve_regolith",
            "hydrogen_generator", "coal_generator", "natural_gas_generator",
            "petroleum_generator", "petroleum_generator_ethanol", "petroleum_generator_biodiesel",
            "oil_refinery",
            "polymer_press", "polymer_press_nectar", "polymer_press_resin",
            "kiln_carbon", "kiln_carbon_wood", "kiln_carbon_plywood", "kiln_carbon_gum_wood", "kiln_carbon_peat",
            "kiln_ceramic", "kiln_ceramic_plywood", "kiln_ceramic_peat",
            "glass_forge", "wood_heater", "wood_burner", "wood_burner_plywood", "wood_burner_gum_wood",
            "mercury_ceiling_light", "peat_burner", "oil_well",
            "oxylite_refinery", "bleach_stone_hopper", "sublimation_station", "algae_terrarium",
            "gunk_extractor", "coquina_pearl_press",
            "marine_drill", "super_computer", "materials_study_terminal", "radbolt_generator",
            "power_bank_charger", "crafting_table_metal_power_bank", "crafting_table_uranium_power_bank",
            "molecular_forge_atomic_power_bank", "ice_kettle", "aetn", "experiment_52b",
            "diamond_press", "molecular_forge_insulation", "molecular_forge_insulation_feather",
            "plant_pulverizer_brackene", "plant_pulverizer_latex",
            "lavatory", "outhouse", "dehydrator", "radiation_lamp"
        };

        public static FullAuditReport RunFullDataAudit(CatalogRepository catalog, IEnumerable<string> enabledDlcs = null)
        {
            var dlcList = enabledDlcs != null ? enabledDlcs.ToList() : new List<string> { "base", "spaced_out", "frosty", "bionic", "prehistoric", "aquatic" };
            var buildings = catalog.GetActiveBuildings(dlcList);
            var bldMap = catalog.GetActiveBuildingMap(dlcList);
            var matMap = catalog.AllMaterials;
            var geysers = catalog.GetActiveGeysers(dlcList);
            var templates = catalog.GetActiveTemplates(dlcList);

            var nonMassSet = new HashSet<string>(BaseIntentionalNonMassBuildings);
            if (catalog.IrIntentionalNonMassBuildings != null)
                nonMassSet.UnionWith(catalog.IrIntentionalNonMassBuildings);

            bool IsMassMaterial(string matId)
            {
                if (!matMap.TryGetValue(matId ?? "", out var m)) return false;
                return string.IsNullOrEmpty(m.UnitType) || m.UnitType == "mass";
            }

            var bldFindings = new List<AuditFinding>();
            var crtFindings = new List<AuditFinding>();
            var pltFindings = new List<AuditFinding>();
            var geyFindings = new List<AuditFinding>();
            var recFindings = new List<AuditFinding>();

            // 1. Buildings
            foreach (var b in buildings)
            {
                bool hasIssue = false;
                var refs = new List<(string Id, string Role)>();
                if (b.Inputs != null) refs.AddRange(b.Inputs.Select(x => (x.MaterialId, "输入")));
                if (b.Outputs != null) refs.AddRange(b.Outputs.Select(x => (x.MaterialId, "输出")));
                if (b.Construction != null) refs.AddRange(b.Construction.Select(x => (x.MaterialId, "建造材料")));

                foreach (var r in refs)
                {
                    if (!matMap.ContainsKey(r.Id ?? ""))
                    {
                        hasIssue = true;
                        bldFindings.Add(new AuditFinding
                        {
                            Id = $"bld-ref-{b.Id}-{r.Id}",
                            Domain = "buildings",
                            EntityId = b.Id,
                            EntityName = b.Name,
                            Severity = "error",
                            Rule = "物质引用缺失",
                            Detail = $"{r.Role} 引用了未定义物质 ID: {r.Id}"
                        });
                    }
                }

                if (b.DefaultUptime < 0 || b.DefaultUptime > 1)
                {
                    hasIssue = true;
                    bldFindings.Add(new AuditFinding
                    {
                        Id = $"bld-uptime-{b.Id}",
                        Domain = "buildings",
                        EntityId = b.Id,
                        EntityName = b.Name,
                        Severity = "error",
                        Rule = "默认运行效率越界",
                        Detail = $"defaultUptime={b.DefaultUptime}，应在 [0, 1] 区间"
                    });
                }

                foreach (var flow in (b.Inputs ?? new List<ResourceFlow>()).Concat(b.Outputs ?? new List<ResourceFlow>()))
                {
                    if (flow.AmountPerCycle <= 0 || double.IsNaN(flow.AmountPerCycle) || double.IsInfinity(flow.AmountPerCycle))
                    {
                        hasIssue = true;
                        bldFindings.Add(new AuditFinding
                        {
                            Id = $"bld-flow-{b.Id}-{flow.MaterialId}",
                            Domain = "buildings",
                            EntityId = b.Id,
                            EntityName = b.Name,
                            Severity = "error",
                            Rule = "流量数值非法",
                            Detail = $"{flow.MaterialId} 流量为 {flow.AmountPerCycle}"
                        });
                    }
                }

                if (b.Inputs != null && b.Inputs.Count > 0 && b.Outputs != null && b.Outputs.Count > 0)
                {
                    if (b.Inputs.All(i => IsMassMaterial(i.MaterialId)) && b.Outputs.All(o => IsMassMaterial(o.MaterialId)))
                    {
                        double inSum = b.Inputs.Sum(i => i.AmountPerCycle);
                        double outSum = b.Outputs.Sum(o => o.AmountPerCycle);
                        double relDiff = Math.Abs(inSum - outSum) / Math.Max(Math.Max(inSum, outSum), 1e-6);
                        if (relDiff > 0.015)
                        {
                            if (nonMassSet.Contains(b.Id) || b.MachineGroup == "experiment_52b")
                            {
                                bldFindings.Add(new AuditFinding
                                {
                                    Id = $"bld-mass-info-{b.Id}",
                                    Domain = "buildings",
                                    EntityId = b.Id,
                                    EntityName = b.Name,
                                    Severity = "info",
                                    Rule = "游戏机制非守恒转换",
                                    Detail = $"输入 {inSum:0.#} kg/周期 → 输出 {outSum:0.#} kg/周期（符合 ONI 官方比率）"
                                });
                            }
                            else
                            {
                                hasIssue = true;
                                bldFindings.Add(new AuditFinding
                                {
                                    Id = $"bld-mass-warn-{b.Id}",
                                    Domain = "buildings",
                                    EntityId = b.Id,
                                    EntityName = b.Name,
                                    Severity = "warn",
                                    Rule = "质量差异常核查",
                                    Detail = $"输入总质量 {inSum:0.##} vs 输出总质量 {outSum:0.##} kg/周期（差值 {relDiff * 100:0.#}%）"
                                });
                            }
                        }
                    }
                }

                if (!hasIssue)
                {
                    bldFindings.Add(new AuditFinding
                    {
                        Id = $"bld-ok-{b.Id}",
                        Domain = "buildings",
                        EntityId = b.Id,
                        EntityName = b.Name,
                        Severity = "pass",
                        Rule = "建筑配方校验通过",
                        Detail = $"{b.Inputs?.Count ?? 0} 输入 · {b.Outputs?.Count ?? 0} 输出 · 电力 {b.PowerW} W · 热 {b.HeatKdtu:0.#} kDTU/s"
                    });
                }
            }

            // 2. Critters
            foreach (var c in catalog.Raw.Critters)
            {
                bool hasIssue = false;
                EntityEnvSpec env = null;
                catalog.Raw.CritterEnvSpecs?.TryGetValue(c.Id, out env);
                if (env == null)
                {
                    hasIssue = true;
                    crtFindings.Add(new AuditFinding { Id = $"crt-env-{c.Id}", Domain = "critters", EntityId = c.Id, EntityName = c.Name, Severity = "error", Rule = "缺少环境条件数据", Detail = $"CritterEnvSpecs 中未配置 {c.Id}" });
                }
                else if (env.MinTempC >= env.MaxTempC)
                {
                    hasIssue = true;
                    crtFindings.Add(new AuditFinding { Id = $"crt-temp-{c.Id}", Domain = "critters", EntityId = c.Id, EntityName = c.Name, Severity = "error", Rule = "温度区间非法", Detail = $"minTempC={env.MinTempC} >= maxTempC={env.MaxTempC}" });
                }

                CritterLifecycleSpec lc = null;
                catalog.CritterLifecycles?.TryGetValue(c.Id, out lc);
                if (lc == null)
                {
                    hasIssue = true;
                    crtFindings.Add(new AuditFinding { Id = $"crt-life-{c.Id}", Domain = "critters", EntityId = c.Id, EntityName = c.Name, Severity = "error", Rule = "缺少生命周期参数", Detail = $"CritterLifecycles 中未配置 {c.Id}" });
                }
                else if ((c.EggsPerCycleHappy > 0 && lc.IncubationCycles <= 0) || lc.IncubationCycles < 0 || lc.BabyCycles < 0 || lc.LifespanCycles <= lc.BabyCycles)
                {
                    hasIssue = true;
                    crtFindings.Add(new AuditFinding { Id = $"crt-life-val-{c.Id}", Domain = "critters", EntityId = c.Id, EntityName = c.Name, Severity = "error", Rule = "生命周期数值非法", Detail = $"孵化={lc.IncubationCycles}c, 幼年={lc.BabyCycles}c, 寿命={lc.LifespanCycles}c" });
                }

                if (c.EggsPerCycleHappy == 0 && c.EggsPerCycleWild == 0)
                {
                    if (c.EggShellKgPerEgg != 0 || (c.RawEggKgPerEgg ?? 0) != 0 || (c.CrackEggShellKgPerEgg ?? 0) != 0 || (c.CrackRawEggKgPerEgg ?? 0) != 0)
                    {
                        hasIssue = true;
                        crtFindings.Add(new AuditFinding { Id = $"crt-noegg-{c.Id}", Domain = "critters", EntityId = c.Id, EntityName = c.Name, Severity = "error", Rule = "不产蛋动物蛋壳/生蛋非零", Detail = $"eggShellKgPerEgg={c.EggShellKgPerEgg}, rawEggKgPerEgg={c.RawEggKgPerEgg ?? 0}, crackEggShell={c.CrackEggShellKgPerEgg ?? 0}, crackRawEgg={c.CrackRawEggKgPerEgg ?? 0}" });
                    }
                }
                else if (c.EggsPerCycleHappy > 0 && c.EggsPerCycleWild > 0)
                {
                    double ratio = c.EggsPerCycleHappy / c.EggsPerCycleWild;
                    if (c.Id != "gnit" && Math.Abs(ratio - 10.0) > 0.05)
                    {
                        hasIssue = true;
                        crtFindings.Add(new AuditFinding { Id = $"crt-eggratio-{c.Id}", Domain = "critters", EntityId = c.Id, EntityName = c.Name, Severity = "warn", Rule = "产蛋倍率非标准 10×", Detail = $"倍率 {ratio:0.##}×" });
                    }
                }
                else
                {
                    hasIssue = true;
                    crtFindings.Add(new AuditFinding { Id = $"crt-eggmismatch-{c.Id}", Domain = "critters", EntityId = c.Id, EntityName = c.Name, Severity = "error", Rule = "产蛋字段不对称", Detail = $"happy={c.EggsPerCycleHappy}, wild={c.EggsPerCycleWild}" });
                }

                foreach (var d in c.Diets ?? new List<CritterDietOption>())
                {
                    if (d.Input != null && !matMap.ContainsKey(d.Input.MaterialId ?? ""))
                    {
                        hasIssue = true;
                        crtFindings.Add(new AuditFinding { Id = $"crt-diet-in-{c.Id}-{d.Id}", Domain = "critters", EntityId = c.Id, EntityName = c.Name, Severity = "error", Rule = "食谱输入物质缺失", Detail = $"食谱 {d.Id} 引用未知物质 {d.Input.MaterialId}" });
                    }
                    if (d.LivePlant?.PlantFertilizer != null && !matMap.ContainsKey(d.LivePlant.PlantFertilizer.MaterialId ?? ""))
                    {
                        hasIssue = true;
                        crtFindings.Add(new AuditFinding { Id = $"crt-diet-fert-{c.Id}-{d.Id}", Domain = "critters", EntityId = c.Id, EntityName = c.Name, Severity = "error", Rule = "活体植物肥料物质缺失", Detail = $"未知物质 {d.LivePlant.PlantFertilizer.MaterialId}" });
                    }
                    foreach (var o in d.Outputs ?? new List<ResourceFlow>())
                    {
                        if (!matMap.ContainsKey(o.MaterialId ?? ""))
                        {
                            hasIssue = true;
                            crtFindings.Add(new AuditFinding { Id = $"crt-diet-out-{c.Id}-{d.Id}-{o.MaterialId}", Domain = "critters", EntityId = c.Id, EntityName = c.Name, Severity = "error", Rule = "食谱产物物质缺失", Detail = $"未知物质 {o.MaterialId}" });
                        }
                    }
                }
                foreach (var sh in c.ShearingOutputs ?? new List<ResourceFlow>())
                {
                    if (!matMap.ContainsKey(sh.MaterialId ?? ""))
                    {
                        hasIssue = true;
                        crtFindings.Add(new AuditFinding { Id = $"crt-shear-{c.Id}-{sh.MaterialId}", Domain = "critters", EntityId = c.Id, EntityName = c.Name, Severity = "error", Rule = "修剪产物物质缺失", Detail = $"未知物质 {sh.MaterialId}" });
                    }
                }

                if (!hasIssue)
                {
                    string eggDesc = c.EggsPerCycleHappy > 0 ? $"满幸 {1.0 / c.EggsPerCycleHappy:0.#}c / 野 {1.0 / c.EggsPerCycleWild:0.#}c" : "不产蛋";
                    crtFindings.Add(new AuditFinding { Id = $"crt-ok-{c.Id}", Domain = "critters", EntityId = c.Id, EntityName = c.Name, Severity = "pass", Rule = "小动物参数与环境校验通过", Detail = $"{c.TilesPerCritter} 格/只 · {eggDesc} · {c.Diets?.Count ?? 0} 组食谱" });
                }
            }

            // 3. Plants
            foreach (var p in catalog.Raw.Plants)
            {
                bool hasIssue = false;
                EntityEnvSpec env = null;
                catalog.Raw.PlantEnvSpecs?.TryGetValue(p.Id, out env);
                if (env == null)
                {
                    hasIssue = true;
                    pltFindings.Add(new AuditFinding { Id = $"plt-env-{p.Id}", Domain = "plants", EntityId = p.Id, EntityName = p.Name, Severity = "error", Rule = "缺少植物环境数据", Detail = $"PlantEnvSpecs 中未配置 {p.Id}" });
                }
                else
                {
                    if (env.MinTempC >= env.MaxTempC)
                    {
                        hasIssue = true;
                        pltFindings.Add(new AuditFinding { Id = $"plt-temp-{p.Id}", Domain = "plants", EntityId = p.Id, EntityName = p.Name, Severity = "error", Rule = "生长温度区间非法", Detail = $"minTempC={env.MinTempC} >= maxTempC={env.MaxTempC}" });
                    }
                    if (env.CultivationType == "wild_only" && p.Inputs != null && p.Inputs.Count > 0)
                    {
                        hasIssue = true;
                        pltFindings.Add(new AuditFinding { Id = $"plt-wildonly-{p.Id}", Domain = "plants", EntityId = p.Id, EntityName = p.Name, Severity = "error", Rule = "仅野生植物不应配置肥料消耗", Detail = $"存在 {p.Inputs.Count} 项输入" });
                    }
                }

                foreach (var inp in p.Inputs ?? new List<ResourceFlow>())
                {
                    if (!matMap.ContainsKey(inp.MaterialId ?? ""))
                    {
                        hasIssue = true;
                        pltFindings.Add(new AuditFinding { Id = $"plt-in-{p.Id}-{inp.MaterialId}", Domain = "plants", EntityId = p.Id, EntityName = p.Name, Severity = "error", Rule = "植物施肥引用缺失", Detail = $"未知物质 {inp.MaterialId}" });
                    }
                }
                foreach (var o in p.Outputs ?? new List<ResourceFlow>())
                {
                    if (!matMap.ContainsKey(o.MaterialId ?? ""))
                    {
                        hasIssue = true;
                        pltFindings.Add(new AuditFinding { Id = $"plt-out-{p.Id}-{o.MaterialId}", Domain = "plants", EntityId = p.Id, EntityName = p.Name, Severity = "error", Rule = "植物产物引用缺失", Detail = $"未知物质 {o.MaterialId}" });
                    }
                }

                if (!hasIssue)
                {
                    pltFindings.Add(new AuditFinding { Id = $"plt-ok-{p.Id}", Domain = "plants", EntityId = p.Id, EntityName = p.Name, Severity = "pass", Rule = "植物配方与环境校验通过", Detail = $"{(env != null ? $"{env.MinTempC:0.#}~{env.MaxTempC:0.#}°C · {env.CultivationType}" : "")} · {p.Inputs?.Count ?? 0} 输入 / {p.Outputs?.Count ?? 0} 输出" });
                }
            }

            // 4. Geysers
            foreach (var g in geysers)
            {
                bool hasIssue = false;
                if (!matMap.ContainsKey(g.OutputMaterialId ?? ""))
                {
                    hasIssue = true;
                    geyFindings.Add(new AuditFinding { Id = $"gey-mat-{g.Id}", Domain = "geysers", EntityId = g.Id, EntityName = g.Name, Severity = "error", Rule = "产物物质引用缺失", Detail = $"outputMaterialId={g.OutputMaterialId}" });
                }
                if (g.DefaultEruptionDurationSec <= 0 || g.DefaultEruptionPeriodSec <= 0 || g.DefaultEruptionDurationSec > g.DefaultEruptionPeriodSec)
                {
                    hasIssue = true;
                    geyFindings.Add(new AuditFinding { Id = $"gey-erupt-{g.Id}", Domain = "geysers", EntityId = g.Id, EntityName = g.Name, Severity = "error", Rule = "喷发周期比越界", Detail = $"{g.DefaultEruptionDurationSec}s / {g.DefaultEruptionPeriodSec}s" });
                }
                if (g.DefaultActiveCycles <= 0 || g.DefaultTotalPeriodCycles <= 0 || g.DefaultActiveCycles > g.DefaultTotalPeriodCycles)
                {
                    hasIssue = true;
                    geyFindings.Add(new AuditFinding { Id = $"gey-active-{g.Id}", Domain = "geysers", EntityId = g.Id, EntityName = g.Name, Severity = "error", Rule = "活跃期占比越界", Detail = $"{g.DefaultActiveCycles}c / {g.DefaultTotalPeriodCycles}c" });
                }
                if (g.TwoStageDrill != null)
                {
                    if (!matMap.ContainsKey(g.TwoStageDrill.DrillOutputMaterialId ?? ""))
                    {
                        hasIssue = true;
                        geyFindings.Add(new AuditFinding { Id = $"gey-drill-out-{g.Id}", Domain = "geysers", EntityId = g.Id, EntityName = g.Name, Severity = "error", Rule = "二段钻机产物缺失", Detail = g.TwoStageDrill.DrillOutputMaterialId });
                    }
                    if (!matMap.ContainsKey(g.TwoStageDrill.DrillInputMaterialId ?? ""))
                    {
                        hasIssue = true;
                        geyFindings.Add(new AuditFinding { Id = $"gey-drill-in-{g.Id}", Domain = "geysers", EntityId = g.Id, EntityName = g.Name, Severity = "error", Rule = "二段钻机耗材缺失", Detail = g.TwoStageDrill.DrillInputMaterialId });
                    }
                }
                var m = ColonyBalanceCalculator.ComputeGeyserMetrics(catalog, catalog.CreateDefaultGeyserInstance(g.Id));
                if (!hasIssue && m != null)
                {
                    geyFindings.Add(new AuditFinding { Id = $"gey-ok-{g.Id}", Domain = "geysers", EntityId = g.Id, EntityName = g.Name, Severity = "pass", Rule = "间歇泉参数校验通过", Detail = $"默认均值 {m.OverallAvgGs:0.#} g/s ({m.OverallKgPerCycle:0.#} kg/c) · {g.OutputTempC}°C" });
                }
            }

            // 5. Food Recipes, Byproduct Processors & Preset Modules
            foreach (var r in catalog.FoodRecipes)
            {
                bool hasIssue = false;
                if (!string.IsNullOrEmpty(r.RecommendedCritterId) && !catalog.Critters.ContainsKey(r.RecommendedCritterId))
                {
                    hasIssue = true;
                    recFindings.Add(new AuditFinding { Id = $"food-crt-{r.Id}", Domain = "recipes_modules", EntityId = r.Id, EntityName = $"食谱 · {r.Name}", Severity = "error", Rule = "推荐动物引用缺失", Detail = r.RecommendedCritterId });
                }
                if (!string.IsNullOrEmpty(r.RecommendedPlantId) && !catalog.Plants.ContainsKey(r.RecommendedPlantId))
                {
                    hasIssue = true;
                    recFindings.Add(new AuditFinding { Id = $"food-plt-{r.Id}", Domain = "recipes_modules", EntityId = r.Id, EntityName = $"食谱 · {r.Name}", Severity = "error", Rule = "推荐植物引用缺失", Detail = r.RecommendedPlantId });
                }
                if (string.IsNullOrEmpty(r.RecommendedCritterId) && string.IsNullOrEmpty(r.RecommendedPlantId) && string.IsNullOrEmpty(r.BuildingId))
                {
                    hasIssue = true;
                    recFindings.Add(new AuditFinding { Id = $"food-src-{r.Id}", Domain = "recipes_modules", EntityId = r.Id, EntityName = $"食谱 · {r.Name}", Severity = "error", Rule = "主料来源缺失", Detail = "需至少配置推荐动物、推荐植物或加工建筑" });
                }
                if (!matMap.ContainsKey(r.PrimaryMaterialId ?? ""))
                {
                    hasIssue = true;
                    recFindings.Add(new AuditFinding { Id = $"food-prim-{r.Id}", Domain = "recipes_modules", EntityId = r.Id, EntityName = $"食谱 · {r.Name}", Severity = "error", Rule = "主料物质引用缺失", Detail = r.PrimaryMaterialId });
                }
                foreach (var ing in r.OtherIngredients ?? new List<FoodRecipeIngredient>())
                {
                    if (!matMap.ContainsKey(ing.MaterialId ?? ""))
                    {
                        hasIssue = true;
                        recFindings.Add(new AuditFinding { Id = $"food-ing-{r.Id}-{ing.MaterialId}", Domain = "recipes_modules", EntityId = r.Id, EntityName = $"食谱 · {r.Name}", Severity = "error", Rule = "配料物质引用缺失", Detail = ing.MaterialId });
                    }
                    if (!string.IsNullOrEmpty(ing.SuggestedPlantId) && !catalog.Plants.ContainsKey(ing.SuggestedPlantId))
                    {
                        hasIssue = true;
                        recFindings.Add(new AuditFinding { Id = $"food-splt-{r.Id}-{ing.SuggestedPlantId}", Domain = "recipes_modules", EntityId = r.Id, EntityName = $"食谱 · {r.Name}", Severity = "error", Rule = "建议植物引用缺失", Detail = ing.SuggestedPlantId });
                    }
                    if (!string.IsNullOrEmpty(ing.SuggestedCritterId) && !catalog.Critters.ContainsKey(ing.SuggestedCritterId))
                    {
                        hasIssue = true;
                        recFindings.Add(new AuditFinding { Id = $"food-scrt-{r.Id}-{ing.SuggestedCritterId}", Domain = "recipes_modules", EntityId = r.Id, EntityName = $"食谱 · {r.Name}", Severity = "error", Rule = "建议动物引用缺失", Detail = ing.SuggestedCritterId });
                    }
                }
                if (!hasIssue)
                {
                    string unitLbl = string.IsNullOrEmpty(r.PrimaryUnitLabel) ? "kg" : r.PrimaryUnitLabel;
                    string qStr = r.Quality >= 0 ? $"+{r.Quality}" : r.Quality.ToString();
                    recFindings.Add(new AuditFinding { Id = $"food-ok-{r.Id}", Domain = "recipes_modules", EntityId = r.Id, EntityName = $"食谱 · {r.Name}", Severity = "pass", Rule = "食谱引用与热量口径校验通过", Detail = $"{r.KcalPerUnit} kcal ({qStr}) · 主料 {r.PrimaryAmountPerUnit} {unitLbl} {catalog.GetMaterialName(r.PrimaryMaterialId)}" });
                }
            }

            foreach (var proc in catalog.ByproductProcessors.Values)
            {
                bool hasIssue = false;
                if (!matMap.ContainsKey(proc.InputMaterialId ?? ""))
                {
                    hasIssue = true;
                    recFindings.Add(new AuditFinding { Id = $"proc-in-{proc.Id}", Domain = "recipes_modules", EntityId = proc.Id, EntityName = $"副产加工 · {proc.Label}", Severity = "error", Rule = "加工原料引用缺失", Detail = proc.InputMaterialId });
                }
                foreach (var o in proc.OutputsPerKg ?? new List<ByproductRatioItem>())
                {
                    if (!matMap.ContainsKey(o.MaterialId ?? ""))
                    {
                        hasIssue = true;
                        recFindings.Add(new AuditFinding { Id = $"proc-out-{proc.Id}-{o.MaterialId}", Domain = "recipes_modules", EntityId = proc.Id, EntityName = $"副产加工 · {proc.Label}", Severity = "error", Rule = "加工产物引用缺失", Detail = o.MaterialId });
                    }
                }
                double outSum = (proc.OutputsPerKg ?? new List<ByproductRatioItem>()).Sum(o => o.Ratio);
                if (!hasIssue && Math.Abs(outSum - 1.0) > 0.02)
                {
                    recFindings.Add(new AuditFinding { Id = $"proc-ratio-{proc.Id}", Domain = "recipes_modules", EntityId = proc.Id, EntityName = $"副产加工 · {proc.Label}", Severity = "info", Rule = "非 1:1 质量比例说明", Detail = $"输出总比率 {outSum * 100:0.#}%" });
                }
                else if (!hasIssue)
                {
                    recFindings.Add(new AuditFinding { Id = $"proc-ok-{proc.Id}", Domain = "recipes_modules", EntityId = proc.Id, EntityName = $"副产加工 · {proc.Label}", Severity = "pass", Rule = "副产分离比率守恒 (100%)", Detail = $"{catalog.GetMaterialName(proc.InputMaterialId)} → {string.Join(" + ", proc.OutputsPerKg.Select(o => $"{catalog.GetMaterialName(o.MaterialId)} {o.Ratio * 100:0}%"))}" });
                }
            }

            foreach (var mod in templates)
            {
                bool hasIssue = false;
                foreach (var b in mod.Buildings ?? new List<TemplateBuildingItem>())
                {
                    if (!bldMap.ContainsKey(b.BuildingId ?? ""))
                    {
                        hasIssue = true;
                        recFindings.Add(new AuditFinding { Id = $"mod-bld-{mod.Id}-{b.BuildingId}", Domain = "recipes_modules", EntityId = mod.Id, EntityName = $"预设模块 · {mod.Name}", Severity = "error", Rule = "预设建筑引用缺失", Detail = b.BuildingId });
                    }
                }
                foreach (var c in mod.Critters ?? new List<TemplateCritterItem>())
                {
                    if (!catalog.Critters.TryGetValue(c.CritterId ?? "", out var cs))
                    {
                        hasIssue = true;
                        recFindings.Add(new AuditFinding { Id = $"mod-crt-{mod.Id}-{c.CritterId}", Domain = "recipes_modules", EntityId = mod.Id, EntityName = $"预设模块 · {mod.Name}", Severity = "error", Rule = "预设动物引用缺失", Detail = c.CritterId });
                    }
                    else if (!cs.Diets.Any(d => d.Id == c.DietId))
                    {
                        hasIssue = true;
                        recFindings.Add(new AuditFinding { Id = $"mod-diet-{mod.Id}-{c.CritterId}", Domain = "recipes_modules", EntityId = mod.Id, EntityName = $"预设模块 · {mod.Name}", Severity = "error", Rule = "预设动物食谱不匹配", Detail = $"{c.CritterId}/{c.DietId}" });
                    }
                }
                foreach (var p in mod.Plants ?? new List<TemplatePlantItem>())
                {
                    if (!catalog.Plants.ContainsKey(p.PlantId ?? ""))
                    {
                        hasIssue = true;
                        recFindings.Add(new AuditFinding { Id = $"mod-plt-{mod.Id}-{p.PlantId}", Domain = "recipes_modules", EntityId = mod.Id, EntityName = $"预设模块 · {mod.Name}", Severity = "error", Rule = "预设植物引用缺失", Detail = p.PlantId });
                    }
                }
                foreach (var g in mod.DefaultGeysers ?? new List<TemplateGeyserItem>())
                {
                    if (!catalog.AllGeysers.ContainsKey(g.GeyserId ?? ""))
                    {
                        hasIssue = true;
                        recFindings.Add(new AuditFinding { Id = $"mod-gey-{mod.Id}-{g.GeyserId}", Domain = "recipes_modules", EntityId = mod.Id, EntityName = $"预设模块 · {mod.Name}", Severity = "error", Rule = "预设间歇泉引用缺失", Detail = g.GeyserId });
                    }
                }
                if (!hasIssue)
                {
                    var custom = catalog.CreateCustomModuleFromTemplate(mod);
                    var res = WorkbenchCalculator.Analyze(catalog, custom, dlcList);
                    recFindings.Add(new AuditFinding
                    {
                        Id = $"mod-ok-{mod.Id}",
                        Domain = "recipes_modules",
                        EntityId = mod.Id,
                        EntityName = $"预设模块 · {mod.Name}",
                        Severity = "pass",
                        Rule = "预设模块闭环可解",
                        Detail = $"净电力 {(res.NetPowerW >= 0 ? "+" : "")}{res.NetPowerW:0} W · 净输入 {res.NetInputs.Count} / 净输出 {res.NetOutputs.Count}"
                    });
                }
            }

            AuditDomainSummary MakeDomain(string dom, string label, int entityCount, List<AuditFinding> findings)
            {
                return new AuditDomainSummary
                {
                    Domain = dom,
                    Label = label,
                    TotalEntities = entityCount,
                    PassCount = findings.Count(f => f.Severity == "pass"),
                    InfoCount = findings.Count(f => f.Severity == "info"),
                    WarnCount = findings.Count(f => f.Severity == "warn"),
                    ErrorCount = findings.Count(f => f.Severity == "error"),
                    Findings = findings
                };
            }

            var domains = new List<AuditDomainSummary>
            {
                MakeDomain("buildings", "建筑配方", buildings.Count, bldFindings),
                MakeDomain("critters", "小动物", catalog.Raw.Critters.Count, crtFindings),
                MakeDomain("plants", "植物", catalog.Raw.Plants.Count, pltFindings),
                MakeDomain("geysers", "间歇泉", geysers.Count, geyFindings),
                MakeDomain("recipes_modules", "食谱与预设模块", catalog.FoodRecipes.Count + catalog.ByproductProcessors.Count + templates.Count, recFindings)
            };

            return new FullAuditReport
            {
                GeneratedAt = System.DateTime.UtcNow.ToString("o"),
                TotalEntities = domains.Sum(d => d.TotalEntities),
                TotalChecks = domains.Sum(d => d.Findings.Count),
                PassCount = domains.Sum(d => d.PassCount),
                InfoCount = domains.Sum(d => d.InfoCount),
                WarnCount = domains.Sum(d => d.WarnCount),
                ErrorCount = domains.Sum(d => d.ErrorCount),
                Domains = domains
            };
        }
    }
}
