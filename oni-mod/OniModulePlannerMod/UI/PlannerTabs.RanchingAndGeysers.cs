using System;
using System.Collections.Generic;
using System.Linq;
using OniModulePlannerMod.Engine;
using OniModulePlannerMod.Models;
using OniModulePlannerMod.Services;
using PeterHan.PLib.UI;
using UnityEngine;

namespace OniModulePlannerMod.UI
{
    public sealed partial class ModulePlannerScreen
    {
        // ==================== TAB 2: RANCHING & FARMING (FULL PARITY WITH WEB) ====================
        private void RenderRanchingTab(CatalogRepository catalog, PlannerExchangeDocument doc, List<string> dlcs, string timeUnit)
        {
            var store = ModEntry.Store;
            if (doc.PlannerRanches == null) doc.PlannerRanches = new List<RanchEntry>();
            if (doc.PlannerPlants == null) doc.PlannerPlants = new List<PlantEntry>();
            if (doc.Ranches == null) doc.Ranches = new List<RanchEntry>();
            if (doc.Plants == null) doc.Plants = new List<PlantEntry>();

            // Combined Compact Toolbar Card (Mode Switch + Actions)
            var bar = PlannerUiKit.CreateToolbarCard("RanchModeBar");
            var mr = CreateHRow("MR");
            mr.AddChild(new PLabel("MRLbl") { Text = "<color=#94A3B8>模式:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            mr.AddChild(MakeTinyBtn("ModeFwd", _ranchMode == "forward" ? "<color=#FACC15><b>[混养配比]</b></color>" : "混养配比", () =>
            {
                _ranchMode = "forward";
                RefreshAll(resetScroll: true);
            }));
            mr.AddChild(MakeTinyBtn("ModeRev", _ranchMode == "reverse" ? "<color=#FACC15><b>[按人口反推]</b></color>" : "按人口反推", () =>
            {
                _ranchMode = "reverse";
                RefreshAll(resetScroll: true);
            }));
            mr.AddChild(PlannerUiKit.MakeLeftLabel(
                "IsoHint",
                "<color=#38BDF8>独立设计区 (删改不影响总账)</color>",
                wrap: false));
            bar.AddChild(mr);

            if (_ranchMode == "reverse")
            {
                bar.AddTo(_leftContainer);
                RenderReverseRanchMode(catalog, doc, dlcs, timeUnit);
                return;
            }

            var r1 = CreateFlowRow("R1");
            r1.AddChild(new PLabel("R1Lbl") { Text = "<color=#94A3B8>工具:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            r1.AddChild(MakeTinyBtn("MixPresetBtn", "混养速配 ▼", () =>
            {
                var presets = FoodAndRanchPlanner.GetMixQuickPresets(dlcs);
                if (presets.Count == 0)
                {
                    SetStatus("当前启用的 DLC 下无匹配混养速配预设，请先开启水生或寒霜 DLC。");
                    return;
                }
                var choices = presets.Select(p => new SelectChoice
                {
                    Value = p.Id,
                    Label = p.Label,
                    Description = $"自动配置 {p.Ranches.Count} 组小动物 + {p.Plants.Count} 组配套植物"
                }).ToList();
                OptionSelectDialog.Show(gameObject, "加载经典动植物混养预设", choices, "", ch =>
                {
                    var picked = presets.FirstOrDefault(p => p.Id == ch.Value);
                    if (picked == null) return;
                    long ts = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
                    doc.PlannerRanches = picked.Ranches.Select((x, i) => new RanchEntry
                    {
                        InstanceId = $"r-mix-{ts}-{i}",
                        CritterId = x.CritterId,
                        DietId = x.DietId,
                        Count = x.Count,
                        TameHappy = x.TameHappy,
                        AquaticGroomed = x.AquaticGroomed,
                        PlantMode = x.PlantMode ?? "domestic",
                        EggMode = x.EggMode ?? "hatch_meat",
                        SeaquineMilkMode = x.SeaquineMilkMode
                    }).ToList();
                    doc.PlannerPlants = picked.Plants.Select((x, i) => new PlantEntry
                    {
                        InstanceId = $"p-mix-{ts}-{i}",
                        PlantId = x.PlantId,
                        Count = x.Count,
                        Wild = x.Wild
                    }).ToList();
                    store.Save();
                    SetStatus($"已加载混养速配「{picked.Label}」至独立种养设计区（不影响基地总账）。");
                    RefreshAll(resetScroll: true);
                });
            }));
            r1.AddChild(MakeTinyBtn("PushToWbBtn", "推至工作台 ▼", () =>
            {
                if (doc.PlannerRanches.Count == 0 && doc.PlannerPlants.Count == 0)
                {
                    SetStatus("请先添加小动物或植物再推送到工作台。");
                    return;
                }
                var choices = new List<SelectChoice>
                {
                    new SelectChoice { Value = "append", Label = $"追加到当前模块「{store.ActiveModule.Name}」", Description = "将当前牧场动物与植物追加到工作台当前激活模块" },
                    new SelectChoice { Value = "new", Label = "新建独立混养模块并跳转", Description = "创建新自定义模块承载当前种养配比并切至工作台" }
                };
                OptionSelectDialog.Show(gameObject, "将动植物配比推送到模块工作台", choices, "new", ch =>
                {
                    PushRanchingToWorkbench(catalog, doc, createNew: ch.Value == "new");
                });
            }));
            r1.AddChild(MakeTinyBtn("SyncToLedgerBtn", "合并入总账", () =>
            {
                if (doc.PlannerRanches.Count == 0 && doc.PlannerPlants.Count == 0)
                {
                    SetStatus("当前设计区为空，无动植物可合并到总账。");
                    return;
                }
                var (rAdd, rUpd) = store.MergeRanches(doc.Ranches, doc.PlannerRanches, replaceExisting: false);
                var (pAdd, pUpd) = store.MergePlants(doc.Plants, doc.PlannerPlants, replaceExisting: false);
                if (rAdd + rUpd > 0) doc.IncludeRanchesInLoop = true;
                if (pAdd + pUpd > 0) doc.IncludePlantsInLoop = true;
                store.Save();
                SetStatus($"已去重合并至总账：动物 +{rAdd}/更新{rUpd}，植物 +{pAdd}/更新{pUpd}（老数据已保留）。");
                RefreshAll();
            }));
            r1.AddChild(MakeTinyBtn("ScanRanchBtn", "扫描存档", () =>
            {
                int? wid = store.ActiveMap?.WorldId;
                string scope = store.ActiveMap?.WorldId != null ? $"当前星球「{ShortLabel(store.ActiveMap.Name, 10)}」" : "当前存档全部星球";
                var snap = SaveGameBridge.ScanSaveSnapshot(catalog, dlcs, wid);
                if (snap.Ranches.Count == 0 && snap.Plants.Count == 0)
                {
                    SetStatus("当前存档未检测到可识别的小动物或农作物。");
                    return;
                }
                SaveImportDialog.Show(
                    gameObject,
                    "导入存档动植物至独立种养设计区",
                    scope,
                    catalog,
                    dlcs,
                    snap,
                    showDupes: false,
                    showBuildings: false,
                    showRanches: true,
                    showPlants: true,
                    showGeysers: false,
                    existingBuildings: null,
                    existingRanches: doc.PlannerRanches,
                    existingPlants: doc.PlannerPlants,
                    existingGeysers: null,
                    onConfirm: sel =>
                    {
                        var (rAdd, rUpd) = store.MergeRanches(doc.PlannerRanches, sel.Ranches, replaceExisting: sel.ReplaceCheckedCategories && sel.Ranches.Count > 0);
                        var (pAdd, pUpd) = store.MergePlants(doc.PlannerPlants, sel.Plants, replaceExisting: sel.ReplaceCheckedCategories && sel.Plants.Count > 0);
                        store.Save();
                        SetStatus($"已导入种养设计区：动物 +{rAdd}/更新{rUpd}，植物 +{pAdd}/更新{pUpd}（总账数据不受影响）。");
                        RefreshAll(resetScroll: true);
                    });
            }));
            r1.AddChild(MakeTinyBtn("ClrRanchBtn", "清空设计区", () =>
            {
                doc.PlannerRanches.Clear();
                doc.PlannerPlants.Clear();
                store.Save();
                SetStatus("已清空独立种养设计区（基地总账数据未受影响）。");
                RefreshAll();
            }, true));
            bar.AddChild(r1);
            bar.AddTo(_leftContainer);

            // Planner Ranches
            AddSectionHeader(_leftContainer, $"牧场小动物 ({doc.PlannerRanches.Count})", "+ 添加牧场", () =>
            {
                var opts = BuildCritterPickerOptions(catalog, dlcs);
                EntityPickerDialog.Show(gameObject, "添加牧场小动物", opts, opt =>
                {
                    if (catalog.Critters.TryGetValue(opt.Id, out var spec))
                    {
                        int maxStable = spec.TilesPerCritter > 0 ? Math.Max(1, (int)Math.Floor(96.0 / spec.TilesPerCritter)) : 8;
                        string matchedDietId = !string.IsNullOrEmpty(opt.MatchedDietId) &&
                            spec.Diets.Any(d => d.Id == opt.MatchedDietId)
                            ? opt.MatchedDietId
                            : (spec.Diets.FirstOrDefault()?.Id ?? "");
                        doc.PlannerRanches.Add(new RanchEntry
                        {
                            InstanceId = $"rn-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{Guid.NewGuid().ToString("N").Substring(0, 4)}",
                            CritterId = spec.Id,
                            DietId = matchedDietId,
                            Count = maxStable,
                            TameHappy = true,
                            AquaticGroomed = spec.IsAquatic,
                            PlantMode = "domestic",
                            EggMode = "hatch_meat",
                            SeaquineMilkMode = spec.Id == "seaquine" ? "sustain_milk" : null
                        });
                        store.Save();
                        RefreshAll();
                    }
                }, "+ 添加", BuildCritterHabitatFilters(), BuildCritterExtraFilters(), "特性");
            });

            foreach (var ranch in doc.PlannerRanches.ToList())
            {
                var cap = ranch;
                AddRanchEntryCard(_leftContainer, catalog, doc, dlcs, cap, () => { doc.PlannerRanches.Remove(cap); store.Save(); RefreshAll(); });
            }

            // Planner Plants
            AddSectionHeader(_leftContainer, $"农场植物 ({doc.PlannerPlants.Count})", "+ 添加作物", () =>
            {
                var opts = BuildPlantPickerOptions(catalog, dlcs);
                EntityPickerDialog.Show(gameObject, "添加农场植物", opts, opt =>
                {
                    catalog.Plants.TryGetValue(opt.Id, out var spec);
                    doc.PlannerPlants.Add(new PlantEntry
                    {
                        InstanceId = $"pl-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{Guid.NewGuid().ToString("N").Substring(0, 4)}",
                        PlantId = opt.Id,
                        Count = 4,
                        Wild = spec != null && spec.WildOnly,
                        FlowerPot = false,
                        FarmerTouch = false
                    });
                    store.Save();
                    RefreshAll();
                }, "+ 添加", BuildPlantModeFilters(), BuildPlantExtraFilters(), "特性");
            });

            foreach (var plt in doc.PlannerPlants.ToList())
                AddPlantEntryCard(_leftContainer, catalog, doc, dlcs, plt, () => { doc.PlannerPlants.Remove(plt); store.Save(); RefreshAll(); });

            // Right Panel: Full Co-Cultivation Summary + Food Processing + Shared Loops + Missing Supplies
            RenderRanchingRightPanel(catalog, doc, dlcs, timeUnit);
        }

        private void RenderReverseRanchMode(CatalogRepository catalog, PlannerExchangeDocument doc, List<string> dlcs, string timeUnit)
        {
            var store = ModEntry.Store;
            var recipes = catalog.GetActiveFoodRecipes(dlcs);
            if (recipes.Count == 0)
            {
                AddInfoCard(_rightContainer, "反向养殖计算", new[] { "<color=#94A3B8>暂无可用食谱。</color>" });
                return;
            }
            if (!recipes.Any(r => r.Id == _revRecipeId))
                _revRecipeId = recipes[0].Id;
            var activeRecipe = recipes.First(r => r.Id == _revRecipeId);

            // Left config card
            var cfg = CreateCard("RevRanchCfg");
            cfg.AddChild(PlannerUiKit.MakeLeftLabel("Title", "<b><color=#38BDF8>按复制人数量反推养殖规模</color></b>"));

            AddCounterRow(cfg, "目标复制人数", _revTargetDupes, "人", v => { _revTargetDupes = Math.Max(1, v); RefreshAll(); });

            var recRow = CreateHRow("RecRow");
            recRow.AddChild(PlannerUiKit.MakeLeftLabel("RL", "目标主食配方：", wrap: false));
            string revRecLbl = activeRecipe.Name.Contains("(+") ? $"{ShortLabel(activeRecipe.Name, 16)} ▼" : $"{activeRecipe.Name} (+{activeRecipe.Quality}) ▼";
            recRow.AddChild(MakeTinyBtn("PickRevRec", revRecLbl, () =>
            {
                var choices = recipes.Select(r => new SelectChoice
                {
                    Value = r.Id,
                    Label = r.Name.Contains("(+") ? $"{r.Name} · {r.KcalPerUnit:0} kcal" : $"{r.Name} (+{r.Quality} · {r.KcalPerUnit:0} kcal)",
                    Description = $"{r.CookedIn} · {r.IngredientsSummary}"
                }).ToList();
                OptionSelectDialog.Show(gameObject, "选择反推目标料理", choices, _revRecipeId, ch =>
                {
                    _revRecipeId = ch.Value;
                    RefreshAll();
                });
            }));
            cfg.AddChild(recRow);

            var aqRow = CreateHRow("AqRow");
            aqRow.AddChild(PlannerUiKit.MakeLeftLabel("AL", "水生小动物配备水生梳理站：", wrap: false));
            aqRow.AddChild(MakeTinyBtn("AqRevTog", _revAquaticGroomed ? "水生梳理:开" : "水生梳理:关", () =>
            {
                _revAquaticGroomed = !_revAquaticGroomed;
                RefreshAll();
            }));
            cfg.AddChild(aqRow);
            cfg.AddTo(_leftContainer);

            var plan = FoodAndRanchPlanner.ComputeReverseRanchPlan(catalog, _revTargetDupes, _revRecipeId, _revAquaticGroomed);
            if (plan == null)
            {
                AddInfoCard(_rightContainer, "反推失败", new[] { "<color=#F87171>未能匹配该食谱对应的推荐动物。</color>" });
                return;
            }

            // Right KPI Hero Row + Details Card
            string scaleHeroVal = plan.IsPlantPrimary
                ? $"{PlannerUiKit.CleanCnName(plan.CritterName, 10)} ×{plan.CritterCount} 株"
                : $"{PlannerUiKit.CleanCnName(plan.CritterName, 10)} ×{plan.CritterCount} 只";
            string scaleHeroSub = plan.IsPlantPrimary
                ? $"共 {plan.RequiredPlants.Count} 种作物 · {plan.CookedIn}"
                : $"{plan.StablesCount96Tile} 间 96 格畜舍 · 共 {plan.TotalTilesNeeded:0} 格";
            string primUnit = string.IsNullOrEmpty(plan.PrimaryUnitLabel) ? "kg" : plan.PrimaryUnitLabel;

            PlannerUiKit.AddKpiRow(_rightContainer, "RevKpi", new[]
            {
                new KpiTileData
                {
                    Label = $"养活 {plan.TargetDupes} 人所需规模",
                    Value = scaleHeroVal,
                    ValueColor = "#FACC15",
                    Subtext = scaleHeroSub,
                    BgOverride = PlannerUiKit.BgSuccessCard
                },
                new KpiTileData
                {
                    Label = "每日热值与主料",
                    Value = $"{plan.TotalKcalPerCycle:N0} kcal/c",
                    ValueColor = "#4ADE80",
                    Subtext = $"成品 {plan.PortionsPerCycle:0.##} 份 · {catalog.GetMaterialName(plan.PrimaryMaterialId)} {plan.RawMeatKgPerCycle:0.##} {primUnit}"
                }
            });

            var kpiCard = CreateCard("RevRanchResult");
            kpiCard.AddChild(PlannerUiKit.MakeLeftLabel("T", $"<b><color=#4ADE80>{plan.RecipeName} 完整种养方案详情</color></b>"));
            foreach (var cNeed in plan.RequiredCritters)
                kpiCard.AddChild(PlannerUiKit.MakeLeftLabel($"RC_{cNeed.CritterId}", $"• [动物] <b>{cNeed.CritterName} ×{cNeed.Count} 只</b>（{cNeed.StablesCount96Tile} 间96格畜舍 · 供 {catalog.GetMaterialName(cNeed.MaterialId)} {cNeed.RequiredPerCycle:0.##} kg）"));
            foreach (var pNeed in plan.RequiredPlants)
                kpiCard.AddChild(PlannerUiKit.MakeLeftLabel($"RP_{pNeed.PlantId}", $"• [作物] <b>{pNeed.PlantName}</b>：培育 <b>{pNeed.DomesticCount} 株</b> / 野生 <b>{pNeed.WildCount} 株</b>（供 {catalog.GetMaterialName(pNeed.MaterialId)} {pNeed.RequiredPerCycle:0.##} {pNeed.UnitLabel}）"));
            if (!plan.IsPlantPrimary)
                kpiCard.AddChild(PlannerUiKit.MakeLeftLabel("L4", $"产蛋速率：<b>{plan.TotalEggsPerCycle:0.##} 枚/周期</b> · 推荐处理：{EggModeLabel(plan.EggMode)}"));
            kpiCard.AddChild(PlannerUiKit.MakeLeftLabel("L5", $"{(plan.IsPlantPrimary ? "主作物肥水" : "饲料消耗")}：{plan.FeedSummary}"));
            if (!string.IsNullOrEmpty(plan.LivePlantName))
                kpiCard.AddChild(PlannerUiKit.MakeLeftLabel("L6", $"活体啃食植物：需培育 <b>{plan.LivePlantDomestic} 株</b> 或野生 <b>{plan.LivePlantWild} 株</b>「{plan.LivePlantName}」"));
            if (!string.IsNullOrEmpty(plan.Note))
                kpiCard.AddChild(PlannerUiKit.MakeLeftLabel("L7", $"<color=#94A3B8>提示：{plan.Note}</color>"));

            var actRow = CreateHRow("RevAct");
            actRow.AddChild(MakeSmallBtn("ApplyRevRanch", "+ 一键加入全部动植物到种养区", () =>
            {
                long ts = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
                int idx = 0;
                foreach (var cNeed in plan.RequiredCritters)
                {
                    catalog.Critters.TryGetValue(cNeed.CritterId, out var cSpec);
                    var exist = doc.PlannerRanches.FirstOrDefault(r => r.CritterId == cNeed.CritterId && r.DietId == cNeed.DietId);
                    if (exist != null)
                    {
                        exist.Count = Math.Max(exist.Count, cNeed.Count);
                        exist.EggMode = cNeed.EggMode;
                    }
                    else
                    {
                        doc.PlannerRanches.Insert(0, new RanchEntry
                        {
                            InstanceId = $"rn-rev-{ts}-{idx++}",
                            CritterId = cNeed.CritterId,
                            DietId = cNeed.DietId,
                            Count = cNeed.Count,
                            TameHappy = true,
                            AquaticGroomed = cSpec != null && cSpec.IsAquatic && _revAquaticGroomed,
                            PlantMode = "domestic",
                            EggMode = cNeed.EggMode
                        });
                    }
                }
                foreach (var pNeed in plan.RequiredPlants)
                {
                    bool wild = pNeed.IsWildOnly;
                    int cnt = wild ? pNeed.WildCount : pNeed.DomesticCount;
                    var existP = doc.PlannerPlants.FirstOrDefault(p => p.PlantId == pNeed.PlantId && p.Wild == wild);
                    if (existP != null)
                    {
                        existP.Count = Math.Max(existP.Count, cnt);
                    }
                    else
                    {
                        doc.PlannerPlants.Insert(0, new PlantEntry
                        {
                            InstanceId = $"pl-rev-{ts}-{idx++}",
                            PlantId = pNeed.PlantId,
                            Count = cnt,
                            Wild = wild
                        });
                    }
                }
                store.Save();
                _ranchMode = "forward";
                SetStatus($"已按「{plan.RecipeName}」一键配齐 {plan.RequiredCritters.Count} 种动物 + {plan.RequiredPlants.Count} 种植物到种养设计区。");
                RefreshAll(resetScroll: true);
            }));
            kpiCard.AddChild(actRow);
            kpiCard.AddTo(_rightContainer);

            if (plan.OtherRecipeIngredients.Count > 0)
            {
                AddInfoCard(_rightContainer, "该料理所需配套食材 / 燃料",
                    plan.OtherRecipeIngredients.Select(x =>
                        $"• [{(x.Ingredient.Role == "fuel" ? "燃料" : "配料")}] {catalog.GetMaterialName(x.Ingredient.MaterialId)}：<b>{x.RequiredPerCycle:0.##} {x.Ingredient.UnitLabel}/周期</b>" +
                        (!string.IsNullOrEmpty(x.Ingredient.IntermediateLabel) ? $" ({x.Ingredient.IntermediateLabel})" : "")).ToArray());
            }

            if (plan.Byproducts.Count > 0)
            {
                AddInfoCard(_rightContainer, "同步收获副产物",
                    plan.Byproducts.Select(b => $"<color=#4ADE80>▲</color> {catalog.GetMaterialName(b.MaterialId)}：<b>{RateFormatter.FormatRate(catalog, b.AmountPerCycle, b.MaterialId, timeUnit)}</b>").ToArray());
            }
        }

        private void RenderRanchingRightPanel(CatalogRepository catalog, PlannerExchangeDocument doc, List<string> dlcs, string timeUnit)
        {
            var store = ModEntry.Store;
            var (analysis, food) = ColonyBalanceCalculator.ComputeRanchingAndFarming(catalog, doc.PlannerRanches, doc.PlannerPlants, dlcs);
            var cs = analysis.CritterSummary;

            double domPlants = doc.PlannerPlants.Where(p => !p.Wild && (!catalog.Plants.TryGetValue(p.PlantId, out var sp) || !sp.WildOnly)).Sum(p => p.Count);
            double wildPlants = doc.PlannerPlants.Sum(p => p.Count) - domPlants;

            // Live plant grazing calculations (matching web RanchingModule.tsx; avoid double-counting already planted)
            var livePlantLines = new List<string>();
            var liveFertCons = new Dictionary<string, double>();
            foreach (var r in doc.PlannerRanches)
            {
                if (r.Count <= 0 || !catalog.Critters.TryGetValue(r.CritterId, out var c) || !dlcs.Contains(c.Dlc)) continue;
                var diet = c.Diets.FirstOrDefault(d => d.Id == r.DietId) ?? c.Diets.FirstOrDefault();
                if (diet?.LivePlant == null) continue;
                double mult = c.IsAquatic ? (r.TameHappy && r.AquaticGroomed ? 1.0 : r.TameHappy ? 0.65 : 0.25) : (r.TameHappy ? 1.0 : 0.25);
                bool isWild = (r.PlantMode ?? "domestic") == "wild";
                double needed = Math.Ceiling((isWild ? diet.LivePlant.WildPerCritter : diet.LivePlant.DomesticPerCritter) * r.Count * mult - 1e-6);
                var lpSpec = WorkbenchCalculator.ResolveLivePlantSpec(catalog, diet.LivePlant);
                double installed = lpSpec != null ? doc.PlannerPlants.Where(p => p.PlantId == lpSpec.Id && p.Count > 0).Sum(p => p.Count) : 0;
                double shortfall = Math.Max(0, needed - installed);
                string fertStr = "";
                if (!isWild && diet.LivePlant.PlantFertilizer != null)
                {
                    if (shortfall > 0)
                    {
                        double fTot = diet.LivePlant.PlantFertilizer.AmountPerCycle * shortfall;
                        string fid = diet.LivePlant.PlantFertilizer.MaterialId;
                        liveFertCons[fid] = liveFertCons.TryGetValue(fid, out var cur) ? cur + fTot : fTot;
                        fertStr = $" · 未配部分需施肥 {catalog.GetMaterialName(fid)} {RateFormatter.FormatRate(catalog, fTot, fid, timeUnit)}";
                    }
                    else
                    {
                        fertStr = " · 肥料已计入种植清单";
                    }
                }
                string instStr = installed > 0 ? $"（已配 {installed:0.#} 株）" : "（未加入种植清单）";
                livePlantLines.Add($"• <color=#FB923C>[啃成熟度]</color> {c.Name} → 啃食 {(isWild ? "野生" : "培育")} <b>{diet.LivePlant.PlantName} ×{needed:0} 株</b>{instStr}{fertStr}");
            }

            // Hero KPI Row
            PlannerUiKit.AddKpiRow(_rightContainer, "RanchKpi", new[]
            {
                new KpiTileData
                {
                    Label = "基础食物产能",
                    Value = $"{Math.Round(food.TotalKcalPerCycle):N0} kcal/c",
                    ValueColor = "#4ADE80",
                    Subtext = $"约养 <color=#FACC15><b>{food.SupportedDuplicants:0.0} 名</b></color> 复制人",
                    BgOverride = food.TotalKcalPerCycle > 10 ? PlannerUiKit.BgSuccessCard : PlannerUiKit.BgKpiTile
                },
                new KpiTileData
                {
                    Label = "牧场与作物规模",
                    Value = $"{cs.TotalCritters:0.#} 只 · {cs.TotalStables96} 间畜舍",
                    ValueColor = "#38BDF8",
                    Subtext = $"需 {cs.TotalTilesNeeded:0} 格 · 培育 {domPlants:0} / 野生 {wildPlants:0} 株"
                },
                new KpiTileData
                {
                    Label = "产蛋与蛋壳",
                    Value = $"{cs.TotalEggsPerCycle:0.00} 枚/c",
                    ValueColor = "#FACC15",
                    Subtext = $"蛋壳 {cs.EggShellKgPerCycle:0.00} kg/周期"
                }
            });

            // Food Processing Chain Card (full parity with FoodProcessingPanel.tsx)
            var availMats = analysis.AllRows.Where(r => r.Produced > 0).ToDictionary(r => r.MaterialId, r => r.Produced);
            AddFoodProcessingCard(_rightContainer, catalog, dlcs, availMats, _ranchFoodRecipeId, (plantId, count, wild) =>
            {
                if (!catalog.Plants.TryGetValue(plantId, out var pSpec)) return;
                var ex = doc.PlannerPlants.FirstOrDefault(p => p.PlantId == plantId && p.Wild == wild);
                if (ex != null) ex.Count += count;
                else doc.PlannerPlants.Add(new PlantEntry { InstanceId = $"p-food-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}", PlantId = plantId, Count = count, Wild = wild });
                store.Save();
                SetStatus($"已为料理配料补种「{pSpec.Name}」×{count} 株。");
                RefreshAll();
            });

            // Internal Shared Loops + Live Grazing Loops ([吃产出] vs [啃成熟度])
            int totalBioLoops = analysis.InternalFlows.Count + (analysis.LiveGrazingLoops?.Count ?? 0);
            if (totalBioLoops > 0)
            {
                var loopCard = CreateCard("RanchLoops");
                loopCard.AddChild(PlannerUiKit.MakeLeftLabel("T", $"<b><color=#38BDF8>动植物内部互供闭环 ({totalBioLoops})</color></b>"));
                foreach (var fl in analysis.InternalFlows)
                {
                    var capFl = fl;
                    var row = CreateHRow($"Loop_{capFl.MaterialId}");
                    string kindBadge = capFl.LoopKind == "eat_harvest"
                        ? "<color=#FACC15><b>[吃产出]</b></color>"
                        : capFl.LoopKind == "fertilize_plant"
                            ? "<color=#4ADE80><b>[排泄供植]</b></color>"
                            : "<color=#38BDF8>[互供]</color>";
                    string netTag = capFl.Net < -0.01
                        ? $"<color=#F87171>缺口 {RateFormatter.FormatRate(catalog, Math.Abs(capFl.Net), capFl.MaterialId, timeUnit)}</color>"
                        : $"<color=#4ADE80>富余 +{RateFormatter.FormatRate(catalog, capFl.Net, capFl.MaterialId, timeUnit)}</color>";
                    row.AddChild(PlannerUiKit.MakeLeftLabel("L",
                        $"{kindBadge} {catalog.GetMaterialName(capFl.MaterialId)}：{RateFormatter.FormatRate(catalog, capFl.InternalUsed, capFl.MaterialId, timeUnit)} · {netTag}"));
                    if (capFl.Net < -0.01)
                    {
                        var supplier = catalog.GetActivePlants(dlcs).FirstOrDefault(p => p.Outputs != null && p.Outputs.Any(o => o.MaterialId == capFl.MaterialId && o.AmountPerCycle > 0));
                        if (supplier != null)
                        {
                            double perP = supplier.Outputs.First(o => o.MaterialId == capFl.MaterialId).AmountPerCycle;
                            int addN = (int)Math.Ceiling(Math.Abs(capFl.Net) / perP);
                            row.AddChild(MakeTinyBtn("FixLoopPlt", $"+补{addN}株{PlannerUiKit.CleanCnName(supplier.Name, 5)}", () =>
                            {
                                var ex = doc.PlannerPlants.FirstOrDefault(p => p.PlantId == supplier.Id);
                                if (ex != null) ex.Count += addN;
                                else doc.PlannerPlants.Add(new PlantEntry { InstanceId = $"p-fix-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}", PlantId = supplier.Id, Count = addN, Wild = supplier.WildOnly });
                                store.Save();
                                RefreshAll();
                            }));
                        }
                    }
                    loopCard.AddChild(row);
                }
                if (analysis.LiveGrazingLoops != null)
                {
                    foreach (var lg in analysis.LiveGrazingLoops)
                    {
                        var capLg = lg;
                        string stCol = capLg.Satisfied ? "#4ADE80" : "#F87171";
                        double missN = Math.Max(0, capLg.RequiredPlants - capLg.InstalledPlants);
                        string stTxt = capLg.Satisfied
                            ? $"充足 ({capLg.InstalledPlants:0.#}/{capLg.RequiredPlants:0.#} 株)"
                            : $"缺 {missN:0.#} 株 (已配 {capLg.InstalledPlants:0.#}/需 {capLg.RequiredPlants:0.#})";
                        var gRow = CreateHRow($"Graz_{capLg.CritterId}_{capLg.PlantId ?? capLg.PlantName}");
                        gRow.AddChild(PlannerUiKit.MakeLeftLabel("L",
                            $"<color=#FB923C><b>[啃成熟度]</b></color> {PlannerUiKit.CleanCnName(capLg.CritterName, 8)}×{capLg.CritterCount:0.#} → 活体啃食「{capLg.PlantName}」 · <color={stCol}>{stTxt}</color>"));
                        if (!capLg.Satisfied && !string.IsNullOrEmpty(capLg.PlantId) && catalog.Plants.TryGetValue(capLg.PlantId, out var lpSpec))
                        {
                            int addN = (int)Math.Ceiling(missN - 1e-6);
                            if (addN > 0)
                            {
                                gRow.AddChild(MakeTinyBtn("FixGrazPlt", $"+补{addN}株{PlannerUiKit.CleanCnName(lpSpec.Name, 5)}", () =>
                                {
                                    var ex = doc.PlannerPlants.FirstOrDefault(p => p.PlantId == lpSpec.Id);
                                    if (ex != null) ex.Count += addN;
                                    else doc.PlannerPlants.Add(new PlantEntry { InstanceId = $"p-graz-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}", PlantId = lpSpec.Id, Count = addN, Wild = lpSpec.WildOnly || capLg.WildMode });
                                    store.Save();
                                    RefreshAll();
                                }));
                            }
                        }
                        loopCard.AddChild(gRow);
                    }
                }
                loopCard.AddTo(_rightContainer);
            }

            if (livePlantLines.Count > 0)
                AddInfoCard(_rightContainer, $"活体啃食植物与施肥清单 ({livePlantLines.Count})", livePlantLines.ToArray());

            var inLines = analysis.NetInputs.Count == 0
                ? new[] { "<color=#CBD5E1>无外部饲料/肥料消耗（全自给）</color>" }
                : analysis.NetInputs.Select(x => $"<color=#F87171>▼</color> {catalog.GetMaterialName(x.MaterialId)}：<b><color=#FCA5A5>{RateFormatter.FormatRate(catalog, x.Net, x.MaterialId, timeUnit, true)}</color></b>").ToArray();
            AddInfoCard(_rightContainer, $"种养净消耗 ({analysis.NetInputs.Count})", inLines,
                analysis.NetInputs.Count > 0 ? PlannerUiKit.BgAlertCard : PlannerUiKit.BgSuccessCard,
                analysis.NetInputs.Count > 0 ? "#FCA5A5" : "#4ADE80");

            var outLines = analysis.NetOutputs.Count == 0
                ? new[] { "<color=#94A3B8>无净产出</color>" }
                : analysis.NetOutputs.Select(x => $"<color=#4ADE80>▲</color> {catalog.GetMaterialName(x.MaterialId)}：<b><color=#86EFAC>{RateFormatter.FormatRate(catalog, x.Net, x.MaterialId, timeUnit, true)}</color></b>").ToArray();
            AddInfoCard(_rightContainer, $"种养净产出 ({analysis.NetOutputs.Count})", outLines,
                analysis.NetOutputs.Count > 0 ? PlannerUiKit.BgSuccessCard : (Color?)null, "#86EFAC");
        }

        private void PushRanchingToWorkbench(CatalogRepository catalog, PlannerExchangeDocument doc, bool createNew)
        {
            var store = ModEntry.Store;
            long ts = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            var critters = doc.PlannerRanches.Where(r => r.Count > 0 && catalog.Critters.ContainsKey(r.CritterId)).Select((r, idx) => new ModuleCritterItem
            {
                Uid = $"uc-ranch-{ts}-{idx}",
                CritterId = r.CritterId,
                DietId = r.DietId,
                Count = r.Count,
                TameHappy = r.TameHappy,
                AquaticGroomed = r.AquaticGroomed,
                HappinessBonus = r.HappinessBonus,
                EggMode = r.EggMode,
                IncubationBoost = r.IncubationBoost,
                SeaquineMilkMode = r.SeaquineMilkMode,
                ProcessingOptions = r.ProcessingOptions != null ? new Dictionary<string, string>(r.ProcessingOptions) : null
            }).ToList();

            var plants = doc.PlannerPlants.Where(p => p.Count > 0 && catalog.Plants.ContainsKey(p.PlantId)).Select((p, idx) => new ModulePlantItem
            {
                Uid = $"up-ranch-{ts}-{idx}",
                PlantId = p.PlantId,
                Count = p.Count,
                Wild = p.Wild,
                FlowerPot = p.FlowerPot,
                CritterBoost = p.CritterBoost,
                FarmerTouch = p.FarmerTouch,
                Mutation = p.Mutation
            }).ToList();

            if (createNew)
            {
                string domain = critters.Count > 0 && plants.Count > 0 ? "hybrid" : critters.Count > 0 ? "ranching" : "farming";
                string cNm = critters.Count > 0 && catalog.Critters.TryGetValue(critters[0].CritterId, out var cs) ? cs.Name.Split('(')[0].Trim() : "";
                string pNm = plants.Count > 0 && catalog.Plants.TryGetValue(plants[0].PlantId, out var ps) ? ps.Name.Split('(')[0].Trim() : "";
                string mName = !string.IsNullOrEmpty(cNm) && !string.IsNullOrEmpty(pNm) ? $"{cNm} + {pNm} 混养模块"
                    : !string.IsNullOrEmpty(cNm) ? $"{cNm} 养殖模块"
                    : !string.IsNullOrEmpty(pNm) ? $"{pNm} 种植模块" : "种养配比模块";
                var fresh = store.AddBlankModule(domain, mName);
                fresh.Critters = critters;
                fresh.Plants = plants;
                fresh.Notes = "从「动植物养殖」一键生成。";
                store.Save();
                SetStatus($"已新建模块「{fresh.Name}」并跳转工作台。");
            }
            else
            {
                var target = store.ActiveModule;
                target.Critters.AddRange(critters);
                target.Plants.AddRange(plants);
                store.Save();
                SetStatus($"已追加 {critters.Count} 组动物与 {plants.Count} 组植物至「{target.Name}」。");
            }
            SwitchTab(PlannerTab.Workbench);
        }

        private void AddRanchEntryCard(GameObject container, CatalogRepository catalog, PlannerExchangeDocument doc, List<string> dlcs, RanchEntry cap, System.Action onRemove)
        {
            var store = ModEntry.Store;
            catalog.Critters.TryGetValue(cap.CritterId, out var spec);
            var diet = spec?.Diets.FirstOrDefault(d => d.Id == cap.DietId) ?? spec?.Diets.FirstOrDefault();
            var lifecycle = WorkbenchCalculator.GetCritterLifecycle(catalog, cap.CritterId);
            bool canLayEggs = spec != null && spec.EggsPerCycleHappy > 0;

            var card = CreateCard($"Rn_{cap.InstanceId}");
            var r1 = CreateHRow("R1");
            string cleanRnName = PlannerUiKit.CleanCnName(spec?.Name ?? cap.CritterId, 12);
            string rnTag = spec != null ? $" <color=#94A3B8>[{(spec.IsAquatic ? "水生" : "陆生")}·{spec.TilesPerCritter}格]</color>" : "";
            r1.AddChild(PlannerUiKit.MakeLeftLabel(
                "Nm",
                $"<b>{cleanRnName}</b>{rnTag}",
                $"{spec?.Name ?? cap.CritterId}\n食谱：{diet?.Label ?? "-"}",
                wrap: false));
            r1.AddChild(MakeTinyBtn("Minus", "-", () => { cap.Count = Math.Max(1, cap.Count - 1); store.Save(); RefreshAll(); }));
            r1.AddChild(MakeTinyBtn("Cnt", $"{cap.Count:0.#}只", () =>
            {
                NumberInputDialog.Show(gameObject, "设置牧场动物数量", $"{spec?.Name ?? cap.CritterId} 数量：", cap.Count, 1, 999, v => { cap.Count = v; store.Save(); RefreshAll(); });
            }));
            r1.AddChild(MakeTinyBtn("Plus", "+", () => { cap.Count += 1; store.Save(); RefreshAll(); }));
            r1.AddChild(MakeTinyBtn("Del", "删", onRemove, true));
            card.AddChild(r1);

            if (diet != null)
                card.AddChild(PlannerUiKit.MakeLeftLabel("DietSub", $"<color=#94A3B8>食谱：{diet.Label}</color>", diet.Label));

            // Row 2A: Diet + Tame/Wild + Aquatic + LivePlant Mode (auto-wraps by pixel width)
            var r2 = CreateFlowRow("R2");
            r2.AddChild(new PLabel("RnR2Lbl") { Text = "<color=#94A3B8>养殖:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            if (spec != null && spec.Diets.Count > 1)
            {
                r2.AddChild(MakeTinyBtn("DietBtn", "食谱 ▼", () =>
                {
                    var choices = spec.Diets.Select(d => new SelectChoice { Value = d.Id, Label = ShortLabel(d.Label, 28), Description = d.Label }).ToList();
                    OptionSelectDialog.Show(gameObject, $"选择「{spec.Name}」食谱", choices, cap.DietId, ch => { cap.DietId = ch.Value; store.Save(); RefreshAll(); });
                }));
            }
            r2.AddChild(MakeTinyBtn("TameBtn", cap.TameHappy ? "状态:驯化" : "状态:野生", () => { cap.TameHappy = !cap.TameHappy; store.Save(); RefreshAll(); }));
            if (spec != null && spec.IsAquatic && cap.TameHappy)
                r2.AddChild(MakeTinyBtn("AqBtn", cap.AquaticGroomed ? "水生照料" : "未照料", () => { cap.AquaticGroomed = !cap.AquaticGroomed; store.Save(); RefreshAll(); }));
            if (diet?.LivePlant != null)
            {
                bool wildMode = (cap.PlantMode ?? "domestic") == "wild";
                r2.AddChild(MakeTinyBtn("PmBtn", wildMode ? "啃食:野生" : "啃食:培育", () => { cap.PlantMode = wildMode ? "domestic" : "wild"; store.Save(); RefreshAll(); }));
            }
            card.AddChild(r2);

            // Row 2B: Happiness + EggMode + Incubation (own clean row so buttons never clip right)
            bool showHappy = cap.TameHappy && (spec == null || !spec.IsAquatic || cap.AquaticGroomed);
            if (showHappy || canLayEggs)
            {
                var r2b = CreateFlowRow("R2B_Egg");
                r2b.AddChild(new PLabel("RnR2bLbl") { Text = "<color=#94A3B8>产蛋:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
                if (showHappy)
                {
                    int maxBonus = WorkbenchCalculator.GetMaxHappinessBonus(cap.CritterId);
                    bool isBeakon = maxBonus > 6;
                    int curBonus = (int)Math.Round(Math.Max(0, Math.Min(maxBonus, cap.HappinessBonus ?? 0)));
                    r2b.AddChild(MakeTinyBtn("HappyBtn", $"幸福+{curBonus} ▼", () =>
                    {
                        var choices = new List<SelectChoice>
                        {
                            new SelectChoice { Value = "0", Label = "幸福 +0 (总计 +4 · 10×)", Description = "标准梳毛/水生照料" },
                            new SelectChoice { Value = "1", Label = "幸福 +1 (总计 +5 · 12.25×)", Description = "公寓增益" }
                        };
                        if (isBeakon) choices.Add(new SelectChoice { Value = "2", Label = "幸福 +2 (总计 +6 · 14.5×)", Description = "灯喙鱼水面吸氧 (+2)" });
                        choices.Add(new SelectChoice { Value = "3", Label = "幸福 +3 (总计 +7 · 16.75×)", Description = isBeakon ? "直饮器墨汁 (+3) / 吸氧+公寓" : "直饮器墨汁 (+3)" });
                        choices.Add(new SelectChoice { Value = "4", Label = "幸福 +4 (总计 +8 · 19×)", Description = "墨汁+公寓" });
                        choices.Add(new SelectChoice { Value = "5", Label = "幸福 +5 (总计 +9 · 21.25×)", Description = isBeakon ? "直饮器咸乳 (+5) / 吸氧+墨汁" : "直饮器咸乳 (+5)" });
                        choices.Add(new SelectChoice { Value = "6", Label = "幸福 +6 (总计 +10 · 23.5×)", Description = isBeakon ? "咸乳+公寓 / 吸氧+墨汁+公寓" : "咸乳+公寓" });
                        if (isBeakon)
                        {
                            choices.Add(new SelectChoice { Value = "7", Label = "幸福 +7 (总计 +11 · 25.75×)", Description = "吸氧+直饮器咸乳" });
                            choices.Add(new SelectChoice { Value = "8", Label = "幸福 +8 (总计 +12 · 28×)", Description = "满配吸氧+咸乳+水下公寓" });
                        }
                        OptionSelectDialog.Show(gameObject, "选择额外幸福度加成", choices, curBonus.ToString(), ch => { cap.HappinessBonus = int.Parse(ch.Value); store.Save(); RefreshAll(); });
                    }));
                }
                if (canLayEggs)
                {
                    string curEggMode = string.IsNullOrEmpty(cap.EggMode) || cap.EggMode == "hatch_meat"
                        ? (lifecycle.CanDrown ? "hatch_drown" : "hatch_starve")
                        : (cap.EggMode == "crack_egg" ? "crack_grill_omelette" : cap.EggMode);
                    r2b.AddChild(MakeTinyBtn("EggBtn", $"{EggModeLabel(curEggMode)} ▼", () =>
                    {
                        var choices = new List<SelectChoice>();
                        if (lifecycle.CanDrown) choices.Add(new SelectChoice { Value = "hatch_drown", Label = "孵肉 (水淹室)", Description = "孵化后水淹取肉+蛋壳" });
                        choices.Add(new SelectChoice { Value = "hatch_starve", Label = "孵肉 (饿死房)", Description = "孵化后饿死取肉" });
                        choices.Add(new SelectChoice { Value = "bin_heat_omelette", Label = "存储箱加热煎蛋", Description = "蛋直接受热变煎蛋" });
                        choices.Add(new SelectChoice { Value = "crack_grill_omelette", Label = "敲蛋器 + 烤炉煎蛋", Description = "敲取蛋液+蛋壳后煎蛋" });
                        OptionSelectDialog.Show(gameObject, "选择多余蛋处理方式", choices, curEggMode, ch => { cap.EggMode = ch.Value; store.Save(); RefreshAll(); });
                    }));

                    string curInc = string.IsNullOrEmpty(cap.IncubationBoost) ? "natural" : cap.IncubationBoost;
                    r2b.AddChild(MakeTinyBtn("IncBtn", $"{IncubationLabel(curInc)} ▼", () =>
                    {
                        var choices = new List<SelectChoice>
                        {
                            new SelectChoice { Value = "natural", Label = "自然孵化 (100%)", Description = "无加速" },
                            new SelectChoice { Value = "cuddle_pip", Label = "毛绒树鼠拥抱 (+100%)", Description = "2 倍孵化速度" },
                            new SelectChoice { Value = "incubator_lullaby", Label = "孵化器摇篮曲 (+400%)", Description = "5 倍孵化速度" }
                        };
                        OptionSelectDialog.Show(gameObject, "选择孵化加速方式", choices, curInc, ch => { cap.IncubationBoost = ch.Value; store.Save(); RefreshAll(); });
                    }));
                }
                card.AddChild(r2b);
            }

            // Row 3: Seaquine milk + Byproduct Processors + Startup Timeline (auto-wrapped max 3 buttons/row)
            var r3Btns = new List<PButton>();
            if (spec != null && spec.Id == "seaquine")
            {
                string milkMode = string.IsNullOrEmpty(cap.SeaquineMilkMode) ? "sustain_milk" : cap.SeaquineMilkMode;
                r3Btns.Add(MakeTinyBtn("MilkBtn", $"{SeaquineMilkLabel(milkMode)} ▼", () =>
                {
                    var choices = new List<SelectChoice>
                    {
                        new SelectChoice { Value = "sustain_milk", Label = "续种挤奶 (推荐)", Description = "保留续种蛋，其余挤卵浆" },
                        new SelectChoice { Value = "full_milk", Label = "全挤奶 (零产蛋)", Description = "全部挤卵浆" },
                        new SelectChoice { Value = "none", Label = "仅产蛋 (不挤奶)", Description = "全部产蛋" }
                    };
                    OptionSelectDialog.Show(gameObject, "选择海马挤奶策略", choices, milkMode, ch => { cap.SeaquineMilkMode = ch.Value; store.Save(); RefreshAll(); });
                }));
            }

            var bpMatIds = new List<string>();
            if (diet?.Outputs != null) foreach (var o in diet.Outputs) if (!bpMatIds.Contains(o.MaterialId)) bpMatIds.Add(o.MaterialId);
            if (spec?.ShearingOutputs != null) foreach (var sh in spec.ShearingOutputs) if (!bpMatIds.Contains(sh.MaterialId)) bpMatIds.Add(sh.MaterialId);
            if (spec != null && spec.EggShellKgPerEgg > 0 && !bpMatIds.Contains("egg_shell")) bpMatIds.Add("egg_shell");

            foreach (var matId in bpMatIds)
            {
                var procs = catalog.ByproductProcessors.Values.Where(p => p.InputMaterialId == matId).ToList();
                if (procs.Count == 0) continue;
                string capMatId = matId;
                string chosenId = null;
                cap.ProcessingOptions?.TryGetValue(capMatId, out chosenId);
                var activeProc = !string.IsNullOrEmpty(chosenId) && chosenId != "raw" ? procs.FirstOrDefault(p => p.Id == chosenId) : null;
                string matFull = catalog.GetMaterialName(capMatId);
                string matName = ShortLabel(matFull, 4);
                r3Btns.Add(MakeTinyBtn($"RProc_{capMatId}", activeProc != null ? $"{matName}→{ShortLabel(activeProc.Label, 5)} ▼" : $"{matName}:原样 ▼", () =>
                {
                    var choices = new List<SelectChoice> { new SelectChoice { Value = "raw", Label = $"保持原样 ({matFull})", Description = "不进行下游深加工" } };
                    foreach (var pr in procs)
                        choices.Add(new SelectChoice { Value = pr.Id, Label = pr.Label, Description = $"设备: {pr.Station} · " + string.Join(" + ", pr.OutputsPerKg.Select(o => $"{catalog.GetMaterialName(o.MaterialId)}×{o.Ratio:0.##}")) });
                    OptionSelectDialog.Show(gameObject, $"选择「{matFull}」副产物加工链", choices, activeProc?.Id ?? "raw", ch =>
                    {
                        if (cap.ProcessingOptions == null) cap.ProcessingOptions = new Dictionary<string, string>();
                        if (ch.Value == "raw") cap.ProcessingOptions.Remove(capMatId);
                        else cap.ProcessingOptions[capMatId] = ch.Value;
                        store.Save();
                        RefreshAll();
                    });
                }));
            }

            if (canLayEggs && spec != null)
            {
                r3Btns.Add(MakeTinyBtn("StartupBtn", "启动时间线", () =>
                {
                    ShowCritterStartupModal(catalog, spec, cap.Count, cap.TameHappy, cap.AquaticGroomed, cap.EggMode, cap.IncubationBoost, cap.SeaquineMilkMode, cap.HappinessBonus ?? 0);
                }));
            }
            PlannerUiKit.AddWrappedButtonRows(card, "R3", "<color=#94A3B8>产出:</color>", r3Btns, maxPerRow: 3);

            // Row 4: Smart matching plant auto-pairing for Ranching Tab (both harvest-feed AND live-plant grazing!)
            if (spec != null && diet != null)
            {
                double meta = spec.IsAquatic ? (cap.TameHappy && cap.AquaticGroomed ? 1.0 : cap.TameHappy ? 0.65 : 0.25) : (cap.TameHappy ? 1.0 : 0.25);
                PlantSpec pltCand = null;
                int domN = 0;
                int wildN = 0;
                bool isLiveGrazing = false;

                if (diet.Input != null && diet.Input.AmountPerCycle > 0)
                {
                    double need = diet.Input.AmountPerCycle * cap.Count * meta;
                    pltCand = catalog.GetActivePlants(dlcs).FirstOrDefault(p => p.Outputs != null && p.Outputs.Any(o => o.MaterialId == diet.Input.MaterialId && o.AmountPerCycle > 0));
                    if (pltCand != null)
                    {
                        double perP = pltCand.Outputs.First(o => o.MaterialId == diet.Input.MaterialId).AmountPerCycle;
                        domN = pltCand.WildOnly ? 0 : (int)Math.Ceiling(need / perP - 1e-6);
                        wildN = (int)Math.Ceiling(need / (pltCand.WildOnly ? perP : perP * 0.25) - 1e-6);
                    }
                }
                if (pltCand == null && diet.LivePlant != null)
                {
                    pltCand = WorkbenchCalculator.ResolveLivePlantSpec(catalog, diet.LivePlant);
                    if (pltCand != null)
                    {
                        isLiveGrazing = true;
                        domN = pltCand.WildOnly ? 0 : (int)Math.Ceiling(diet.LivePlant.DomesticPerCritter * cap.Count * meta - 1e-6);
                        wildN = (int)Math.Ceiling(diet.LivePlant.WildPerCritter * cap.Count * meta - 1e-6);
                    }
                }

                if (pltCand != null && (domN > 0 || wildN > 0))
                {
                    var capPlt = pltCand;
                    bool canPot = WorkbenchCalculator.CanPlantUseFlowerPot(catalog, capPlt);
                    var r4 = CreateFlowRow("R4_PairPlt");
                    r4.AddChild(new PLabel("RnR4Lbl") { Text = isLiveGrazing ? "<color=#FB923C>啃植:</color>" : "<color=#94A3B8>配套:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
                    string pShort = PlannerUiKit.CleanCnName(capPlt.Name, 6);
                    if (domN > 0)
                    {
                        r4.AddChild(MakeTinyBtn("PairDom", $"+配培育{pShort}×{domN}", () =>
                        {
                            var ex = doc.PlannerPlants.FirstOrDefault(p => p.PlantId == capPlt.Id);
                            if (ex != null) { ex.Count = domN; ex.Wild = false; ex.FlowerPot = false; }
                            else doc.PlannerPlants.Add(new PlantEntry { InstanceId = $"p-pair-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}", PlantId = capPlt.Id, Count = domN, Wild = false });
                            if (isLiveGrazing) cap.PlantMode = "domestic";
                            store.Save();
                            RefreshAll();
                        }));
                        if (canPot)
                        {
                            r4.AddChild(MakeTinyBtn("PairPot", $"+配花盆×{domN}", () =>
                            {
                                var ex = doc.PlannerPlants.FirstOrDefault(p => p.PlantId == capPlt.Id);
                                if (ex != null) { ex.Count = domN; ex.Wild = false; ex.FlowerPot = true; }
                                else doc.PlannerPlants.Add(new PlantEntry { InstanceId = $"p-pair-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}", PlantId = capPlt.Id, Count = domN, Wild = false, FlowerPot = true });
                                if (isLiveGrazing) cap.PlantMode = "domestic";
                                store.Save();
                                RefreshAll();
                            }));
                        }
                    }
                    if (wildN > 0)
                    {
                        r4.AddChild(MakeTinyBtn("PairWild", $"+配野生{pShort}×{wildN}", () =>
                        {
                            var ex = doc.PlannerPlants.FirstOrDefault(p => p.PlantId == capPlt.Id);
                            if (ex != null) { ex.Count = wildN; ex.Wild = true; ex.FlowerPot = false; ex.FarmerTouch = false; }
                            else doc.PlannerPlants.Add(new PlantEntry { InstanceId = $"p-pair-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}", PlantId = capPlt.Id, Count = wildN, Wild = true });
                            if (isLiveGrazing) cap.PlantMode = "wild";
                            store.Save();
                            RefreshAll();
                        }));
                    }
                    card.AddChild(r4);
                }
            }

            card.AddTo(container);
        }

        private void AddPlantEntryCard(GameObject container, CatalogRepository catalog, PlannerExchangeDocument doc, List<string> dlcs, PlantEntry cap, System.Action onRemove)
        {
            var store = ModEntry.Store;
            catalog.Plants.TryGetValue(cap.PlantId, out var spec);
            bool wildOnly = spec != null && spec.WildOnly;
            bool canPot = spec != null && WorkbenchCalculator.CanPlantUseFlowerPot(catalog, spec);
            if (wildOnly) { cap.Wild = true; cap.FlowerPot = false; cap.FarmerTouch = false; }
            if (cap.Wild) cap.FlowerPot = false;
            if (!canPot && (cap.FlowerPot ?? false)) cap.FlowerPot = false;

            bool effWild = wildOnly || cap.Wild;
            bool effPot = !effWild && canPot && (cap.FlowerPot ?? false);

            var card = CreateCard($"Pl_{cap.InstanceId}");
            var r1 = CreateHRow("R1");
            r1.AddChild(PlannerUiKit.MakeLeftLabel(
                "Nm",
                $"<b>{PlannerUiKit.CleanCnName(spec?.Name ?? cap.PlantId, 14)}</b>",
                spec?.Name ?? cap.PlantId,
                wrap: false));
            r1.AddChild(MakeTinyBtn("Minus", "-", () => { cap.Count = Math.Max(1, cap.Count - 1); store.Save(); RefreshAll(); }));
            r1.AddChild(MakeTinyBtn("Cnt", $"{cap.Count:0.#}株", () =>
            {
                NumberInputDialog.Show(gameObject, "设置作物株数", $"{spec?.Name ?? cap.PlantId} 株数：", cap.Count, 1, 999, v => { cap.Count = v; store.Save(); RefreshAll(); });
            }));
            r1.AddChild(MakeTinyBtn("Plus", "+", () => { cap.Count += 1; store.Save(); RefreshAll(); }));
            r1.AddChild(MakeTinyBtn("Del", "删", onRemove, true));
            card.AddChild(r1);

            var r2 = CreateFlowRow("R2");
            r2.AddChild(new PLabel("PltR2Lbl") { Text = "<color=#94A3B8>培育:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            if (wildOnly)
            {
                r2.AddChild(new PLabel("WO") { Text = "<color=#94A3B8>种植:仅野生</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            }
            else
            {
                string curMode = effWild ? "wild" : (effPot ? "pot" : "domestic");
                string modeTxt = effWild ? "种植:野生 ▼" : (effPot ? "种植:花盆 ▼" : "种植:培育 ▼");
                r2.AddChild(MakeTinyBtn("ModeBtn", modeTxt, () =>
                {
                    var choices = new List<SelectChoice> { new SelectChoice { Value = "domestic", Label = "人工培育 (100% 速率)", Description = "正常施肥与灌溉，满速生长" } };
                    if (canPot) choices.Add(new SelectChoice { Value = "pot", Label = "花盆白嫖 (100% 速率 · 免固肥)", Description = "免固体肥料且满速生长" });
                    choices.Add(new SelectChoice { Value = "wild", Label = "野生种植 (25% 速率 · 零消耗)", Description = "零肥零水" });
                    OptionSelectDialog.Show(gameObject, $"选择「{spec?.Name ?? cap.PlantId}」培育方式", choices, curMode, ch =>
                    {
                        cap.Wild = ch.Value == "wild";
                        cap.FlowerPot = ch.Value == "pot";
                        if (cap.Wild) cap.FarmerTouch = false;
                        store.Save();
                        RefreshAll();
                    });
                }));
            }
            string curBoost = cap.CritterBoost ?? "";
            r2.AddChild(MakeTinyBtn("BoostBtn", $"{PlantBoostLabel(curBoost)} ▼", () =>
            {
                var choices = new List<SelectChoice>
                {
                    new SelectChoice { Value = "", Label = "无小动物增益 (+0%)", Description = "基础生长速度" },
                    new SelectChoice { Value = "sweetle", Label = "甜素虫照料 (+5%)", Description = "+5% 生长速度" },
                    new SelectChoice { Value = "mimika", Label = "拟态虫照料 (+25%)", Description = "+25% 生长速度" },
                    new SelectChoice { Value = "grubgrub", Label = "蚜虫磨蹭 (+50%)", Description = "+50% 生长速度" }
                };
                OptionSelectDialog.Show(gameObject, "选择植物小动物照料增益", choices, curBoost, ch =>
                {
                    cap.CritterBoost = string.IsNullOrEmpty(ch.Value) ? null : ch.Value;
                    store.Save();
                    RefreshAll();
                });
            }));
            if (!effWild)
            {
                bool ft = cap.FarmerTouch ?? false;
                r2.AddChild(MakeTinyBtn("FtBtn", ft ? "微肥:开" : "微肥:关", () => { cap.FarmerTouch = !ft; store.Save(); RefreshAll(); }));
            }

            bool spacedOutOn = dlcs != null && dlcs.Contains("spaced_out");
            if (spec != null && WorkbenchCalculator.CanPlantMutate(spec))
            {
                string effMutId = WorkbenchCalculator.NormalizePlantMutation(catalog, spec, cap.Mutation, spacedOutOn);
                var mutSpec = catalog.GetPlantMutation(effMutId);
                if (spacedOutOn)
                {
                    string mutBtnTxt = effMutId == "original" ? "品系:普通 ▼" : $"变异:{mutSpec.Name} ▼";
                    r2.AddChild(MakeTinyBtn("MutBtn", mutBtnTxt, () =>
                    {
                        var mChoices = new List<SelectChoice>();
                        foreach (var m in catalog.PlantMutationList)
                        {
                            mChoices.Add(new SelectChoice
                            {
                                Value = m.Id,
                                Label = m.Id == "original" ? "普通 (无变异)" : $"{m.Name} ({m.EnglishName})",
                                Description = m.Id == "original"
                                    ? "标准原始株"
                                    : $"{m.ShortSummary} · 需 ≥{m.MinRadiationRads:0} 拉德/周期"
                            });
                        }
                        OptionSelectDialog.Show(gameObject, $"选择「{spec.Name}」品系 / 变异", mChoices, effMutId, ch =>
                        {
                            cap.Mutation = ch.Value == "original" ? null : ch.Value;
                            store.Save();
                            RefreshAll();
                        });
                    }));
                }
                else if (!string.IsNullOrEmpty(cap.Mutation) && cap.Mutation != "original")
                {
                    var savedMut = catalog.GetPlantMutation(cap.Mutation);
                    r2.AddChild(new PLabel("MutHint")
                    {
                        Text = $"<color=#94A3B8>已设变异「{savedMut.Name}」(需开启眼冒金星)</color>",
                        TextStyle = PUITuning.Fonts.TextLightStyle
                    });
                }
            }
            card.AddChild(r2);

            if (spec != null)
            {
                string envSummary = WorkbenchCalculator.FormatEffectivePlantEnvSummary(catalog, spec, cap.Mutation, spacedOutOn);
                if (!string.IsNullOrEmpty(envSummary))
                {
                    card.AddChild(new PLabel("EnvLbl")
                    {
                        Text = $"<color=#94A3B8>{envSummary}</color>",
                        TextStyle = PUITuning.Fonts.TextLightStyle,
                        TextAlignment = TextAnchor.MiddleLeft
                    });
                }

                var pRates = WorkbenchCalculator.ComputePlantEffectiveRates(
                    catalog,
                    spec,
                    cap.Count,
                    cap.Wild,
                    cap.FlowerPot,
                    cap.CritterBoost,
                    cap.FarmerTouch,
                    cap.Mutation,
                    spacedOutOn);
                string pltCn = PlannerUiKit.CleanCnName(spec.Name, 20);

                var matches = new List<(CritterSpec Critter, CritterDietOption Diet, int CanFeed, bool IsLive)>();
                foreach (var c in catalog.GetActiveCritters(dlcs))
                {
                    if (c.Diets == null) continue;
                    // 1. Live grazing match (prefer exact PlantId, fallback to PlantName / EnPlantName)
                    var liveDiet = c.Diets.FirstOrDefault(x => x.LivePlant != null &&
                        (WorkbenchCalculator.ResolveLivePlantSpec(catalog, x.LivePlant)?.Id == spec.Id ||
                         (!string.IsNullOrEmpty(pltCn) && !string.IsNullOrEmpty(x.LivePlant.PlantName) && (x.LivePlant.PlantName.Contains(pltCn) || pltCn.Contains(x.LivePlant.PlantName))) ||
                         (!string.IsNullOrEmpty(spec.EnName) && !string.IsNullOrEmpty(x.LivePlant.EnPlantName) && x.LivePlant.EnPlantName.IndexOf(spec.EnName, StringComparison.OrdinalIgnoreCase) >= 0)));
                    if (liveDiet != null)
                    {
                        double domPerC = liveDiet.LivePlant.DomesticPerCritter;
                        double wildPerC = liveDiet.LivePlant.WildPerCritter;
                        double supported = (effWild && string.IsNullOrEmpty(cap.CritterBoost) && pRates.EffectiveMutationId == "original")
                            ? (wildPerC > 0 ? cap.Count / wildPerC : 0)
                            : (domPerC > 0 ? (cap.Count * pRates.HarvestFrequencyMultiplier) / domPerC : 0);
                        int canFeed = (int)Math.Floor(supported + 1e-6);
                        if (canFeed >= 1)
                            matches.Add((c, liveDiet, canFeed, true));
                        continue;
                    }
                    // 2. Harvest output feed match (includes mutation yield & bonus crops)
                    foreach (var o in pRates.Outputs)
                    {
                        if (o.AmountPerCycle <= 0) continue;
                        var d = c.Diets.FirstOrDefault(x => x.Input != null && x.Input.MaterialId == o.MaterialId && x.Input.AmountPerCycle > 0);
                        if (d != null)
                        {
                            int canFeed = (int)Math.Floor(o.AmountPerCycle / d.Input.AmountPerCycle + 1e-6);
                            if (canFeed >= 1)
                                matches.Add((c, d, canFeed, false));
                            break;
                        }
                    }
                }

                if (matches.Count > 0)
                {
                    void ApplyMatchedCritter((CritterSpec Critter, CritterDietOption Diet, int CanFeed, bool IsLive) m)
                    {
                        var ex = doc.PlannerRanches.FirstOrDefault(x => x.CritterId == m.Critter.Id && x.DietId == m.Diet.Id);
                        if (ex != null) ex.Count = m.CanFeed;
                        else doc.PlannerRanches.Add(new RanchEntry
                        {
                            InstanceId = $"rn-pair-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}",
                            CritterId = m.Critter.Id,
                            DietId = m.Diet.Id,
                            Count = m.CanFeed,
                            TameHappy = true,
                            AquaticGroomed = m.Critter.IsAquatic,
                            PlantMode = effWild ? "wild" : "domestic",
                            EggMode = "hatch_meat",
                            SeaquineMilkMode = m.Critter.Id == "seaquine" ? "sustain_milk" : null
                        });
                        store.Save();
                        SetStatus($"已按「{pltCn}」产能配比「{PlannerUiKit.CleanCnName(m.Critter.Name, 12)}」×{m.CanFeed} 只。");
                        RefreshAll();
                    }

                    var r3 = CreateHRow("R3_FeedCrt");
                    r3.AddChild(new PLabel("PltPairLbl") { Text = "<color=#94A3B8>配套:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
                    int directCount = Math.Min(2, matches.Count);
                    for (int mi = 0; mi < directCount; mi++)
                    {
                        var capM = matches[mi];
                        string cCn = PlannerUiKit.CleanCnName(capM.Critter.Name, 6);
                        r3.AddChild(MakeTinyBtn($"PairCrt_{mi}", $"+配{cCn}×{capM.CanFeed}只", () => ApplyMatchedCritter(capM)));
                    }
                    if (matches.Count > directCount)
                    {
                        r3.AddChild(MakeTinyBtn("PairMore", $"全部({matches.Count}) ▼", () =>
                        {
                            var choices = matches.Select((m, idx) => new SelectChoice
                            {
                                Value = idx.ToString(),
                                Label = $"{PlannerUiKit.CleanCnName(m.Critter.Name, 14)} ×{m.CanFeed} 只",
                                Description = $"{(m.IsLive ? "活体啃食" : "食用产出")} · {m.Diet.Label}"
                            }).ToList();
                            OptionSelectDialog.Show(gameObject, $"选择「{pltCn}」可配套喂养的动物 ({matches.Count} 种)", choices, "", ch =>
                            {
                                if (int.TryParse(ch.Value, out int idx) && idx >= 0 && idx < matches.Count)
                                    ApplyMatchedCritter(matches[idx]);
                            });
                        }));
                    }
                    card.AddChild(r3);
                }
            }

            card.AddTo(container);
        }

        // ==================== TAB 3: GEYSER CALCULATOR (FULL PARITY WITH WEB) ====================
        private void RenderGeysersTab(CatalogRepository catalog, PlannerExchangeDocument doc, List<string> dlcs, string timeUnit, string currentSaveId)
        {
            var store = ModEntry.Store;
            if (doc.Geysers == null) doc.Geysers = new List<GeyserInstance>();

            var visibleGeysers = doc.Geysers
                .Where(g => WorkbenchCalculator.IsGeyserVisibleForSave(g, currentSaveId))
                .ToList();

            var filteredGeysers = visibleGeysers.Where(g =>
            {
                if (_geyserCatFilter == "all") return true;
                return catalog.AllGeysers.TryGetValue(g.GeyserId, out var sp) && sp.Category == _geyserCatFilter;
            }).ToList();

            // Toolbar + Category Filter
            var bar = PlannerUiKit.CreateToolbarCard("GeyserBar");
            var r1 = CreateHRow("R1");
            r1.AddChild(MakeTinyBtn("IncGeyLoop", doc.IncludeGeysersInLoop ? "<color=#4ADE80>间歇泉入总账:开</color>" : "间歇泉入总账:关", () =>
            {
                doc.IncludeGeysersInLoop = !doc.IncludeGeysersInLoop;
                store.Save();
                RefreshAll();
            }));
            r1.AddChild(MakeTinyBtn("ScanAllGey", "扫描存档全部已分析泉", () =>
            {
                var scanned = SaveGameBridge.ScanAnalyzedGeysers(catalog, store.ActiveMap?.WorldId);
                if (scanned.Count == 0)
                {
                    SetStatus("当前存档未找到已分析的间歇泉/火山。");
                    return;
                }
                var dummyMod = new UserCustomModule { Geysers = doc.Geysers };
                var (added, skipped) = store.MergeScannedGeysers(dummyMod, scanned, currentSaveId);
                SetStatus(added == 0
                    ? $"扫描到 {scanned.Count} 座已分析泉，均已存在于间歇泉专页（已去重）。"
                    : $"已导入 {added} 座当前存档已分析间歇泉（跳过 {skipped} 座重复，按存档隔离）。");
                RefreshAll();
            }));
            bar.AddChild(r1);

            var r2 = CreateHRow("CatRow");
            foreach (var pair in new[] { ("all", "全部"), ("water", "水源/蒸汽"), ("gas", "气体喷孔"), ("metal_volcano", "金属火山"), ("volcano_oil", "岩浆/油/硫") })
            {
                var k = pair.Item1;
                r2.AddChild(MakeTinyBtn($"GC_{k}", _geyserCatFilter == k ? $"<color=#FACC15><b>[{pair.Item2}]</b></color>" : pair.Item2, () =>
                {
                    _geyserCatFilter = k;
                    RefreshAll(resetScroll: true);
                }));
            }
            bar.AddChild(r2);
            bar.AddTo(_leftContainer);

            AddSectionHeader(_leftContainer, $"间歇泉与火山列表 ({filteredGeysers.Count}/{visibleGeysers.Count})", "+ 添加间歇泉", () =>
            {
                var opts = BuildGeyserPickerOptions(catalog, dlcs);
                EntityPickerDialog.Show(gameObject, "添加间歇泉/火山", opts, opt =>
                {
                    doc.Geysers.Add(catalog.CreateDefaultGeyserInstance(opt.Id));
                    store.Save();
                    RefreshAll();
                }, "+ 添加", BuildGeyserCategoryFilters(), BuildGeyserExtraFilters(), "特性");
            });

            foreach (var g in filteredGeysers)
                AddGeyserCard(_leftContainer, catalog, g, () => { doc.Geysers.Remove(g); store.Save(); RefreshAll(); });

            // Right Panel: Aggregate Sustainable Output + Heat/Turbine + Per-Geyser Downstream Advice & Design Jump
            if (visibleGeysers.Count == 0)
            {
                AddInfoCard(_rightContainer, "间歇泉分析", new[] { "<color=#94A3B8>暂无间歇泉，点击左侧「+ 添加间歇泉」或「扫描存档全部已分析泉」。</color>" });
                return;
            }

            double totalHeat = 0, totalTurbine = 0, totalTunerW = 0, totalActiveCount = 0;
            int totalTuners = 0;
            var outputTotals = new Dictionary<string, double>();
            var metricsList = new List<GeyserMetrics>();

            foreach (var g in visibleGeysers)
            {
                var m = ColonyBalanceCalculator.ComputeGeyserMetrics(catalog, g);
                if (m == null || !dlcs.Contains(m.Spec.Dlc)) continue;
                metricsList.Add(m);
                totalActiveCount += g.Count;
                totalTuners += (g.GeotunerCount ?? 0) * (int)Math.Round(g.Count);
                totalHeat += m.ExtractableHeatKdtu;
                totalTurbine += m.PotentialTurbineW;
                totalTunerW += m.GeotunerPowerW + m.DrillAvgPowerW;
                if (m.EffectiveOutputs != null && m.EffectiveOutputs.Count > 0)
                {
                    foreach (var eo in m.EffectiveOutputs)
                    {
                        if (eo.AmountPerCycle > 0)
                            outputTotals[eo.MaterialId] = outputTotals.TryGetValue(eo.MaterialId, out var c1) ? c1 + eo.AmountPerCycle : eo.AmountPerCycle;
                    }
                }
                else if (m.OverallKgPerCycle > 0)
                {
                    outputTotals[m.Spec.OutputMaterialId] = outputTotals.TryGetValue(m.Spec.OutputMaterialId, out var c1) ? c1 + m.OverallKgPerCycle : m.OverallKgPerCycle;
                }
                if (!string.IsNullOrEmpty(m.SecondaryOutputMaterialId) && m.SecondaryOutputKgPerCycle > 0)
                    outputTotals[m.SecondaryOutputMaterialId] = outputTotals.TryGetValue(m.SecondaryOutputMaterialId, out var c2) ? c2 + m.SecondaryOutputKgPerCycle : m.SecondaryOutputKgPerCycle;
            }

            PlannerUiKit.AddKpiRow(_rightContainer, "GeyserKpi", new[]
            {
                new KpiTileData
                {
                    Label = "纳管间歇泉规模",
                    Value = $"{totalActiveCount:0} 座",
                    ValueColor = "#38BDF8",
                    Subtext = $"永续产出 {outputTotals.Count} 种物质"
                },
                new KpiTileData
                {
                    Label = "可提取热能 (>125°C)",
                    Value = $"+{totalHeat:0.##} kDTU/s",
                    ValueColor = "#FB923C",
                    Subtext = $"汽轮机潜能 +{totalTurbine:0} W (约 {totalTurbine / 850.0:0.##} 台)",
                    BgOverride = totalTurbine > 10 ? PlannerUiKit.BgSuccessCard : PlannerUiKit.BgKpiTile
                },
                new KpiTileData
                {
                    Label = "调谐/钻机功耗",
                    Value = totalTunerW > 0 ? $"-{totalTunerW:0} W" : "0 W",
                    ValueColor = totalTunerW > 0 ? "#F87171" : "#94A3B8",
                    Subtext = totalTuners > 0 ? $"已配 {totalTuners} 台地热调谐仪" : "未启用地热调谐"
                }
            });

            if (outputTotals.Count > 0)
            {
                AddInfoCard(_rightContainer, "全周期总永续产能汇总",
                    outputTotals.OrderByDescending(kv => kv.Value)
                        .Select(kv => $"<color=#4ADE80>▲</color> {catalog.GetMaterialName(kv.Key)}：<b><color=#86EFAC>+{RateFormatter.FormatRate(catalog, kv.Value, kv.Key, timeUnit)}</color></b>")
                        .ToArray(),
                    PlannerUiKit.BgSuccessCard, "#86EFAC");
            }

            var geysersCooling = WorkbenchCalculator.AggregateGeysersCoolingAnalysis(catalog, metricsList, _geyserCoolingTargetTempC);
            if (geysersCooling.HasHotSources)
            {
                RenderCoolingAnalysisCard(
                    _rightContainer,
                    catalog,
                    geysersCooling,
                    timeUnit,
                    _hideGeyserCoolingCard,
                    () => { _hideGeyserCoolingCard = !_hideGeyserCoolingCard; RefreshAll(); },
                    nextTemp =>
                    {
                        _geyserCoolingTargetTempC = Math.Max(0, Math.Min(300, nextTemp));
                        SetStatus($"间歇泉/火山降温目标温度已设为 {_geyserCoolingTargetTempC:0.#}°C。");
                        RefreshAll();
                    },
                    null,
                    null,
                    "高温火山 / 间歇泉蒸汽室降温分析");
            }

            foreach (var m in metricsList.Where(x => _geyserCatFilter == "all" || x.Spec.Category == _geyserCatFilter))
            {
                var capM = m;
                string label = string.IsNullOrWhiteSpace(capM.Instance.CustomLabel) ? capM.Spec.Name : capM.Instance.CustomLabel;
                string outMatName = catalog.GetMaterialName(capM.Spec.OutputMaterialId);
                var card = CreateCard($"GeyDet_{capM.Instance.InstanceId}");
                var hdr = CreateHRow("GH");
                string phaseBadge = capM.PhaseChanged ? " <color=#FB923C><b>[相变直出]</b></color>" : "";
                hdr.AddChild(PlannerUiKit.MakeLeftLabel("T", $"<b><color=#E2E8F0>{label} ({capM.TunedTempC:0.#}°C)</color></b>{phaseBadge}"));
                hdr.AddChild(MakeTinyBtn("DesignDown", "设计下游 →", () =>
                {
                    _graphExploreMode = "ego";
                    _graphFocusNodeId = $"gey:{capM.Spec.Id}";
                    _graphDirection = "down";
                    _graphSelectedEntity = null;
                    SwitchTab(PlannerTab.WikiGraph);
                    SetStatus($"已在关系导图中展开「{label}」的下游利用链路。");
                }));
                card.AddChild(hdr);

                if (capM.PhaseChanged && capM.EffectiveOutputs != null && capM.EffectiveOutputs.Count > 0)
                {
                    string effStr = string.Join(" + ", capM.EffectiveOutputs.Select(eo =>
                        $"{catalog.GetMaterialName(eo.MaterialId)} <b><color=#86EFAC>{RateFormatter.FormatRate(catalog, eo.AmountPerCycle, eo.MaterialId, timeUnit)}</color></b>"));
                    card.AddChild(PlannerUiKit.MakeLeftLabel("L1", $"相变直出：{effStr} ({capM.OverallAvgGs:0.#} g/s)"));
                    if (!string.IsNullOrEmpty(capM.PhaseChangeNote))
                        card.AddChild(PlannerUiKit.MakeLeftLabel("L1p", $"<color=#FDE68A>{capM.PhaseChangeNote}</color>"));
                }
                else
                {
                    card.AddChild(PlannerUiKit.MakeLeftLabel("L1", $"产出：<b>{outMatName}</b> · 全周期均速：<b><color=#86EFAC>{RateFormatter.FormatRate(catalog, capM.OverallKgPerCycle, capM.Spec.OutputMaterialId, timeUnit)}</color></b> ({capM.OverallAvgGs:0.#} g/s)"));
                }
                if (!string.IsNullOrEmpty(capM.SecondaryOutputMaterialId) && capM.SecondaryOutputKgPerCycle > 0)
                {
                    card.AddChild(PlannerUiKit.MakeLeftLabel("L1b", $"第2段钻破：<b><color=#FACC15>+{RateFormatter.FormatRate(catalog, capM.SecondaryOutputKgPerCycle, capM.SecondaryOutputMaterialId, timeUnit)}</color></b> {catalog.GetMaterialName(capM.SecondaryOutputMaterialId)} (耗 {catalog.GetMaterialName(capM.DrillInputMaterialId)} {capM.DrillInputKgPerCycle:0.#} kg/c · -{capM.DrillAvgPowerW:0}W)"));
                }
                card.AddChild(PlannerUiKit.MakeLeftLabel("L2", $"活跃期均速：{capM.ActiveAvgGs:0.#} g/s · 休眠 {capM.DormantCycles:0.#} 周期 · 最小缓冲：<b><color=#FACC15>{RateFormatter.FormatMassShort(capM.DormancyBufferKg)}</color></b> (约 {capM.RecommendedReservoirs} 座{capM.ReservoirTypeLabel})"));
                if (capM.ExtractableHeatKdtu > 0.1)
                    card.AddChild(PlannerUiKit.MakeLeftLabel("L3", $"可提取热量(>125°C)：+{capM.ExtractableHeatKdtu:0.##} kDTU/s（约 {capM.PotentialTurbineW:0} W 汽轮机，约 {capM.PotentialTurbineW / 850.0:0.##} 台）"));
                var singleCool = WorkbenchCalculator.ComputeGeyserCoolingLoad(catalog, capM, _geyserCoolingTargetTempC);
                if (singleCool.TotalHeatKdtu > 0.5)
                {
                    string atNote = _geyserCoolingTargetTempC < 125.0 && singleCool.RecommendedAquatuners > 0
                        ? $" · 低温段需 {singleCool.RecommendedAquatuners} 台液冷机"
                        : "";
                    card.AddChild(PlannerUiKit.MakeLeftLabel("L3c", $"<color=#FB923C>降温至 {_geyserCoolingTargetTempC:0.#}°C 排热：{singleCool.TotalHeatKdtu:0.#} kDTU/s · 建议 {singleCool.RecommendedTurbines} 台蒸汽机 (精确 {singleCool.ExactTurbines:0.##}){atNote}</color>"));
                }
                if (capM.GeotunerConsumptionKgPerCycle > 0)
                    card.AddChild(PlannerUiKit.MakeLeftLabel("L4", $"调谐耗材：{catalog.GetMaterialName(capM.GeotunerMaterialId)} -{capM.GeotunerConsumptionKgPerCycle:0.#} kg/c ({capM.GeotunerPowerW:0} W)"));
                if (!string.IsNullOrEmpty(capM.DownstreamAdvice))
                    card.AddChild(PlannerUiKit.MakeLeftLabel("L5", $"<color=#38BDF8>工程建议：</color>{capM.DownstreamAdvice}"));
                card.AddTo(_rightContainer);
            }
        }

        private void RenderCoolingAnalysisCard(
            GameObject parent,
            CatalogRepository catalog,
            ModuleCoolingAnalysis cooling,
            string timeUnit,
            bool isHidden,
            System.Action onToggleHidden,
            Action<double> onChangeTargetTempC,
            Action<int, double> onAddTurbines,
            Action<int, double> onAddAquatuners,
            string title,
            WorkbenchCalculator.PlasmaSmeltPlan plasmaSmeltPlan = null,
            Action<WorkbenchCalculator.PlasmaSmeltPlan> onApplyPlasmaSmelt = null)
        {
            bool hasPlasma = plasmaSmeltPlan != null && plasmaSmeltPlan.Items != null && plasmaSmeltPlan.Items.Count > 0;
            if (cooling == null || (!cooling.HasHotSources && !hasPlasma)) return;

            var card = PlannerUiKit.CreateCard("CoolingAnalysisCard", PlannerUiKit.BgWarnCard);
            var hdr = CreateFlowRow("CoolHdr");
            if (isHidden)
            {
                hdr.AddChild(PlannerUiKit.MakeLeftLabel("CoolTitle",
                    $"<b><color=#FB923C>{title}</color></b> <color=#94A3B8>· 目标 {cooling.TargetTempC:0.#}°C · 总排热 {cooling.TotalHeatKdtu:0.#} kDTU/s · 建议 {cooling.RecommendedTurbines} 台蒸汽机</color>"));
                hdr.AddChild(MakeTinyBtn("ExpandCoolBtn", "<color=#38BDF8>展开</color>", onToggleHidden));
                card.AddChild(hdr);
                card.AddTo(parent);
                return;
            }

            hdr.AddChild(PlannerUiKit.MakeLeftLabel("CoolTitle",
                $"<b><color=#FB923C>{title}</color></b>"));
            hdr.AddChild(MakeTinyBtn("CoolTargetBtn", $"目标:<color=#FACC15>{cooling.TargetTempC:0.#}°C</color> ▼", () =>
            {
                var choices = new List<SelectChoice>
                {
                    new SelectChoice { Value = "30", Label = "30°C（基地常温）", Description = "将高温产物降至常温，需配合低温段液冷循环" },
                    new SelectChoice { Value = "45", Label = "45°C（工业区温度）", Description = "适合工业区传送带直接使用，减少低温段液冷负载" },
                    new SelectChoice { Value = "95", Label = "95°C（涡轮排水温）", Description = "与蒸汽涡轮机排水同温，适合次级热回收" },
                    new SelectChoice { Value = "125", Label = "125°C（蒸汽室直出）", Description = "仅靠蒸汽室自然降温，无需低温段液冷机" },
                    new SelectChoice { Value = "custom", Label = "自定义温度...", Description = "手动输入 0 ~ 300°C 目标温度" }
                };
                OptionSelectDialog.Show(gameObject, "选择降温目标温度", choices, cooling.TargetTempC.ToString("0.#", System.Globalization.CultureInfo.InvariantCulture), ch =>
                {
                    if (ch.Value == "custom")
                    {
                        NumberInputDialog.Show(gameObject, "自定义降温目标温度", "目标使用温度 (0 ~ 300°C)：", cooling.TargetTempC, 0, 300, v =>
                        {
                            onChangeTargetTempC?.Invoke(v);
                        });
                    }
                    else if (double.TryParse(ch.Value, System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var parsed))
                    {
                        onChangeTargetTempC?.Invoke(parsed);
                    }
                });
            }));
            if (cooling.Items != null && cooling.Items.Count > 0)
            {
                hdr.AddChild(MakeTinyBtn("CoolDetailBtn", $"明细({cooling.Items.Count})", () =>
                {
                    var choices = cooling.Items.Select(it => new SelectChoice
                    {
                        Value = $"{it.SourceId}_{it.MaterialId}",
                        Label = $"{catalog.GetMaterialName(it.MaterialId)} · {it.HeatKdtu:0.#} kDTU/s",
                        Description = $"{it.SourceName} | {RateFormatter.FormatRate(catalog, it.AmountPerCycle, it.MaterialId, timeUnit)} | {it.OutputTempC:0}°C → {it.TargetTempC:0.#}°C (SHC {it.Shc:0.##})"
                    }).ToList();
                    OptionSelectDialog.Show(gameObject, $"{title} · 高温源排热明细 (按排热降序)", choices, "", _ => { });
                }));
            }
            hdr.AddChild(MakeTinyBtn("HideCoolBtn", "隐藏", onToggleHidden));
            card.AddChild(hdr);

            string splitNote = cooling.TargetTempC < 125.0 && cooling.HighTempHeatKdtu > 0.1
                ? $"（>125°C 高温段 {cooling.HighTempHeatKdtu:0.#} + <125°C 低温段 {cooling.LowTempHeatKdtu:0.#}）"
                : "";
            card.AddChild(PlannerUiKit.MakeLeftLabel("CoolSum1",
                $"总降温排热：<b><color=#FB923C>{cooling.TotalHeatKdtu:0.#} kDTU/s</color></b> {splitNote}"));
            card.AddChild(PlannerUiKit.MakeLeftLabel("CoolSum2",
                $"推荐蒸汽机：<b><color=#E2E8F0>{cooling.RecommendedTurbines} 台</color></b> (精确 {cooling.ExactTurbines:0.##} 台 · 参考回电 <color=#FACC15>+{cooling.EstimatedTurbinePowerW:0} W</color>)" +
                (onAddTurbines != null && cooling.ExistingTurbines > 0 ? $" · 已配 {cooling.ExistingTurbines:0.#} 台" : "")));

            if (cooling.TargetTempC < 125.0 && cooling.RecommendedAquatuners > 0)
            {
                card.AddChild(PlannerUiKit.MakeLeftLabel("CoolSum3",
                    $"低温段液冷机 (<125°C)：<b><color=#38BDF8>{cooling.RecommendedAquatuners} 台</color></b> (精确 {cooling.ExactAquatuners:0.##} 台 · 污水 585 kDTU/s)" +
                    (onAddAquatuners != null && cooling.ExistingAquatuners > 0 ? $" · 已配 {cooling.ExistingAquatuners:0.#} 台" : "")));
            }

            if (onAddTurbines != null || onAddAquatuners != null)
            {
                var btnRow = CreateFlowRow("CoolActRow");
                if (onAddTurbines != null && cooling.RecommendedTurbines > 0)
                {
                    bool met = cooling.ExistingTurbines >= cooling.RecommendedTurbines;
                    string modeTag = cooling.HasOpenSteamSource ? "吸蒸汽产水" : "闭环";
                    btnRow.AddChild(MakeTinyBtn("AddCoolTurbineBtn",
                        met ? $"<color=#4ADE80>蒸汽机已配齐({cooling.ExistingTurbines:0.#}/{cooling.RecommendedTurbines})</color>" : $"<color=#38BDF8>+补齐至 {cooling.RecommendedTurbines} 台蒸汽机({modeTag})</color>",
                        () => { if (!met) onAddTurbines(cooling.RecommendedTurbines, cooling.ExactTurbines); }));
                }
                if (onAddAquatuners != null && cooling.TargetTempC < 125.0 && cooling.RecommendedAquatuners > 0)
                {
                    bool metAt = cooling.ExistingAquatuners >= cooling.RecommendedAquatuners;
                    btnRow.AddChild(MakeTinyBtn("AddCoolAtBtn",
                        metAt ? $"<color=#4ADE80>液冷机已配齐({cooling.ExistingAquatuners:0.#}/{cooling.RecommendedAquatuners})</color>" : $"+补齐至 {cooling.RecommendedAquatuners} 台液冷机",
                        () => { if (!metAt) onAddAquatuners(cooling.RecommendedAquatuners, cooling.ExactAquatuners); }));
                }
                card.AddChild(btnRow);
            }

            // Auto Plasma Smelt Estimation for Available Mine / Module Ores
            if (hasPlasma)
            {
                var smeltHdr = CreateFlowRow("PlasmaSmeltHdr");
                smeltHdr.AddChild(PlannerUiKit.MakeLeftLabel("PlasmaTitle",
                    $"<b><color=#FB923C>等离子熔炉自动熔炼估算 ({plasmaSmeltPlan.Items.Count}种矿石)</color></b>"));
                if (onApplyPlasmaSmelt != null)
                {
                    smeltHdr.AddChild(MakeTinyBtn("ApplyPlasmaSmeltBtn",
                        $"<color=#FACC15>+一键熔炼全部矿石({plasmaSmeltPlan.Items.Count})</color>",
                        () => onApplyPlasmaSmelt(plasmaSmeltPlan)));
                }
                card.AddChild(smeltHdr);
                card.AddChild(PlannerUiKit.MakeLeftLabel("PlasmaSum1",
                    $"<color=#94A3B8>等效熔炉 {plasmaSmeltPlan.TotalExactFurnaces:0.##} 台（建议 {plasmaSmeltPlan.RecommendedFurnaces} 台 · 均耗 {plasmaSmeltPlan.AvgPowerW:0} W）· 熔炼产物新增排热 </color><b><color=#FB923C>+{plasmaSmeltPlan.SmeltCoolingHeatKdtu:0.#} kDTU/s</color></b>"));
                card.AddChild(PlannerUiKit.MakeLeftLabel("PlasmaSum2",
                    $"<color=#94A3B8>熔炼后预估总排热 </color><b><color=#E2E8F0>{plasmaSmeltPlan.ProjectedTotalHeatKdtu:0.#} kDTU/s</color></b><color=#94A3B8> · 约需 </color><b><color=#38BDF8>{plasmaSmeltPlan.ProjectedRecommendedTurbines} 台蒸汽机</color></b><color=#94A3B8> (回电 +{plasmaSmeltPlan.ProjectedTurbinePowerW:0} W" +
                    (plasmaSmeltPlan.ProjectedRecommendedAquatuners > 0 ? $" · {plasmaSmeltPlan.ProjectedRecommendedAquatuners} 台液冷机" : "") + ")</color>"));
            }

            // Show top 3 hottest sources inline
            if (cooling.Items != null && cooling.Items.Count > 0)
            {
                int topN = Math.Min(3, cooling.Items.Count);
                for (int i = 0; i < topN; i++)
                {
                    var it = cooling.Items[i];
                    card.AddChild(PlannerUiKit.MakeLeftLabel($"CoolTop_{i}",
                        $"<color=#94A3B8>• {it.SourceName} · {catalog.GetMaterialName(it.MaterialId)} ({it.OutputTempC:0}°C→{it.TargetTempC:0.#}°C)：</color><color=#FB923C>{it.HeatKdtu:0.#} kDTU/s</color>"));
                }
            }
            card.AddTo(parent);
        }
    }
}
