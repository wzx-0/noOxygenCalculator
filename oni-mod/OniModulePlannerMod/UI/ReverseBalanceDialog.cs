using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using OniModulePlannerMod.Engine;
using OniModulePlannerMod.Services;
using PeterHan.PLib.UI;
using UnityEngine;
using UnityEngine.UI;

namespace OniModulePlannerMod.UI
{
    public static class ReverseBalanceDialog
    {
        public static void Show(
            GameObject parent,
            CatalogRepository catalog,
            List<string> enabledDlcs,
            string timeUnit,
            string initialMaterialId,
            double initialAmountPerCycle,
            Action<ReverseBalanceResult, bool> onApply)
        {
            string targetMatId = string.IsNullOrEmpty(initialMaterialId) ? "oxygen" : initialMaterialId;
            string selectedDishId = null;
            double targetAmountPerCycle = initialAmountPerCycle > 0 ? initialAmountPerCycle : 1200.0;
            int maxDepth = 2;
            bool roundUp = true;
            string expandMode = "primary_only"; // primary_only | all
            bool autoHeatOmelette = false;
            var producerOverrides = new Dictionary<string, string>();
            ReverseBalanceResult lastResult = null;

            GameObject matBtnGo = null;
            GameObject amtLblGo = null;
            GameObject amtFieldGo = null;
            GameObject depthBtnGo = null;
            GameObject roundBtnGo = null;
            GameObject expandModeBtnGo = null;
            GameObject previewContainer = null;
            bool suppressAmtEvent = false;

            Models.FoodRecipe GetSelectedDish() =>
                !string.IsNullOrEmpty(selectedDishId) && catalog.FoodRecipeMap.TryGetValue(selectedDishId, out var d) ? d : null;

            bool IsFoodEnergyMaterial(string matId) => ReverseBalancer.GetFoodEnergySpec(matId) != null;

            bool IsOmeletteTarget()
            {
                if (selectedDishId == "omelette") return true;
                if (targetMatId == "food_kcal" && producerOverrides.TryGetValue("food_kcal", out var ov))
                {
                    if (ov == "bld:electric_grill_omelette" || (!string.IsNullOrEmpty(ov) && ov.EndsWith(":auto_omelette")))
                        return true;
                }
                return false;
            }

            void SelectTargetKey(string nextKey, double? overrideAmount = null)
            {
                bool prevFood = IsFoodEnergyMaterial(targetMatId);
                if (!string.IsNullOrEmpty(nextKey) && nextKey.StartsWith("dish:"))
                {
                    string dishId = nextKey.Substring(5);
                    if (catalog.FoodRecipeMap.TryGetValue(dishId, out var recipe))
                    {
                        selectedDishId = recipe.Id;
                        if (recipe.Id != "omelette") autoHeatOmelette = false;
                        producerOverrides.Clear();
                        if (!string.IsNullOrEmpty(recipe.BuildingId))
                        {
                            targetMatId = "food_kcal";
                            producerOverrides["food_kcal"] = $"bld:{recipe.BuildingId}";
                        }
                        else
                        {
                            targetMatId = recipe.PrimaryMaterialId;
                        }
                        if (overrideAmount.HasValue) targetAmountPerCycle = overrideAmount.Value;
                        else if (!prevFood) targetAmountPerCycle = 8000.0;
                        return;
                    }
                }
                bool nextFood = IsFoodEnergyMaterial(nextKey);
                selectedDishId = null;
                autoHeatOmelette = false;
                targetMatId = nextKey;
                producerOverrides.Clear();
                if (overrideAmount.HasValue) targetAmountPerCycle = overrideAmount.Value;
                else if (nextFood && !prevFood) targetAmountPerCycle = 8000.0;
                else if (!nextFood && prevFood) targetAmountPerCycle = 600.0;
            }

            bool IsMassMaterial(string matId)
            {
                if (IsFoodEnergyMaterial(matId)) return false;
                if (!catalog.AllMaterials.TryGetValue(matId ?? "", out var m)) return true;
                return string.IsNullOrEmpty(m.UnitType) || m.UnitType == "mass";
            }

            string GetRateUnitLabel(string matId)
            {
                if (IsFoodEnergyMaterial(matId)) return "kcal/周期";
                if (catalog.AllMaterials.TryGetValue(matId ?? "", out var m))
                {
                    if (m.UnitType == "kcal") return "kcal/周期";
                    if (m.UnitType == "unit") return "份/周期";
                    if (m.UnitType == "power_bank") return "块/周期";
                    if (m.UnitType == "radbolt") return "颗/周期";
                }
                return timeUnit == "g_per_sec" ? "g/秒" : "kg/周期";
            }

            double GetDisplayRate()
            {
                if (IsFoodEnergyMaterial(targetMatId))
                    return Math.Round(targetAmountPerCycle, 0);
                if (IsMassMaterial(targetMatId) && timeUnit == "g_per_sec")
                    return Math.Round((targetAmountPerCycle * 1000.0) / 600.0, 1);
                return Math.Round(targetAmountPerCycle, 2);
            }

            void SyncAmountField()
            {
                if (amtLblGo != null)
                {
                    var t = amtLblGo.GetComponentInChildren<LocText>();
                    if (t != null) t.SetText($"速率({GetRateUnitLabel(targetMatId)})：");
                }
                if (amtFieldGo != null)
                {
                    var inp = amtFieldGo.GetComponentInChildren<TMPro.TMP_InputField>();
                    if (inp != null)
                    {
                        suppressAmtEvent = true;
                        inp.text = GetDisplayRate().ToString("0.##", CultureInfo.InvariantCulture);
                        suppressAmtEvent = false;
                    }
                }
            }

            void RebuildPreview()
            {
                if (matBtnGo != null)
                {
                    var dish = GetSelectedDish();
                    string targetLabel = dish != null ? dish.Name : catalog.GetMaterialName(targetMatId);
                    var t = matBtnGo.GetComponentInChildren<LocText>();
                    if (t != null) t.SetText($"目标: {targetLabel} ▼");
                }
                if (depthBtnGo != null)
                {
                    var t = depthBtnGo.GetComponentInChildren<LocText>();
                    if (t != null) t.SetText($"深度: {maxDepth}层");
                }
                if (roundBtnGo != null)
                {
                    var t = roundBtnGo.GetComponentInChildren<LocText>();
                    if (t != null) t.SetText(roundUp ? "向上取整" : "精确小数");
                }
                if (expandModeBtnGo != null)
                {
                    var t = expandModeBtnGo.GetComponentInChildren<LocText>();
                    if (t != null) t.SetText(expandMode == "primary_only" ? "展开:仅主链内部" : "展开:全原料展开");
                }

                if (previewContainer == null) return;
                for (int i = previewContainer.transform.childCount - 1; i >= 0; i--)
                {
                    var child = previewContainer.transform.GetChild(i).gameObject;
                    child.SetActive(false);
                    child.transform.SetParent(null, false);
                    UnityEngine.Object.Destroy(child);
                }

                var foodSpec = ReverseBalancer.GetFoodEnergySpec(targetMatId);
                double solverTarget = foodSpec != null
                    ? targetAmountPerCycle / Math.Max(1e-6, foodSpec.KcalPerUnit)
                    : targetAmountPerCycle;

                var curDish = GetSelectedDish();
                bool isOmelette = IsOmeletteTarget();
                bool effectiveAutoHeat = isOmelette && autoHeatOmelette;

                if (isOmelette)
                {
                    var varRow = new PPanel("OmeletteVariantRow")
                    {
                        Direction = PanelDirection.Horizontal,
                        Alignment = TextAnchor.MiddleLeft,
                        Spacing = 6,
                        Margin = new RectOffset(6, 6, 4, 4),
                        BackColor = new Color(0.12f, 0.16f, 0.23f, 0.95f),
                        FlexSize = Vector2.right
                    };
                    varRow.AddChild(new PLabel("VarLbl")
                    {
                        Text = "<color=#94A3B8>配方原料:</color>",
                        TextStyle = PUITuning.Fonts.TextLightStyle
                    });
                    varRow.AddChild(new PButton("OmRawEggBtn")
                    {
                        Text = !effectiveAutoHeat ? "<color=#38BDF8><b>[生蛋 (敲蛋 → 电动烤炉)]</b></color>" : "生蛋 (敲蛋 → 电动烤炉)",
                        Margin = new RectOffset(8, 8, 3, 3),
                        OnClick = _ =>
                        {
                            autoHeatOmelette = false;
                            producerOverrides["food_kcal"] = "bld:electric_grill_omelette";
                            RebuildPreview();
                        }
                    }.SetKleiBlueStyle());
                    varRow.AddChild(new PButton("OmHeatBtn")
                    {
                        Text = effectiveAutoHeat ? "<color=#38BDF8><b>[煎蛋卷 (动物产蛋失活加热 · 0W)]</b></color>" : "煎蛋卷 (动物产蛋失活加热 · 0W)",
                        Margin = new RectOffset(8, 8, 3, 3),
                        OnClick = _ =>
                        {
                            autoHeatOmelette = true;
                            producerOverrides.Remove("food_kcal");
                            RebuildPreview();
                        }
                    }.SetKleiBlueStyle());
                    varRow.AddTo(previewContainer);
                }
                else if (curDish != null && !string.IsNullOrEmpty(curDish.BuildingId) &&
                         curDish.AltBuildingIds != null && curDish.AltBuildingIds.Count > 0)
                {
                    var activeBldMap = catalog.GetActiveBuildingMap(enabledDlcs);
                    var variantIds = new List<string> { curDish.BuildingId };
                    variantIds.AddRange(curDish.AltBuildingIds);
                    variantIds = variantIds.Where(bid => activeBldMap.ContainsKey(bid)).Distinct().ToList();
                    if (variantIds.Count > 1)
                    {
                        string activeKey = producerOverrides.TryGetValue("food_kcal", out var ovKey)
                            ? ovKey
                            : $"bld:{curDish.BuildingId}";
                        var varRow = new PPanel("DishVariantRow")
                        {
                            Direction = PanelDirection.Horizontal,
                            Alignment = TextAnchor.MiddleLeft,
                            Spacing = 6,
                            Margin = new RectOffset(6, 6, 4, 4),
                            BackColor = new Color(0.12f, 0.16f, 0.23f, 0.95f),
                            FlexSize = Vector2.right
                        };
                        varRow.AddChild(new PLabel("VarLbl")
                        {
                            Text = "<color=#94A3B8>配方原料:</color>",
                            TextStyle = PUITuning.Fonts.TextLightStyle
                        });
                        foreach (var bid in variantIds)
                        {
                            string capKey = $"bld:{bid}";
                            var bSpec = activeBldMap[bid];
                            string ingLabel = string.Join(" + ",
                                (bSpec.Inputs ?? new List<Models.ResourceFlow>())
                                    .Where(i => i.MaterialId != "natural_gas")
                                    .Select(i => catalog.GetMaterialName(i.MaterialId)));
                            if (string.IsNullOrEmpty(ingLabel)) ingLabel = bSpec.Name;
                            bool isAct = activeKey == capKey;
                            varRow.AddChild(new PButton($"Var_{bid}")
                            {
                                Text = isAct ? $"<color=#38BDF8><b>[{ingLabel}]</b></color>" : ingLabel,
                                Margin = new RectOffset(8, 8, 3, 3),
                                OnClick = _ =>
                                {
                                    producerOverrides["food_kcal"] = capKey;
                                    RebuildPreview();
                                }
                            }.SetKleiBlueStyle());
                        }
                        varRow.AddTo(previewContainer);
                    }
                }

                lastResult = ReverseBalancer.Solve(catalog, targetMatId, solverTarget, enabledDlcs, maxDepth, roundUp, producerOverrides, expandMode, effectiveAutoHeat);

                if (lastResult.Steps.Count == 0 || lastResult.AggregatedUnits.Count == 0)
                {
                    new PLabel("NoProd")
                    {
                        Text = $"<color=#F87171>未找到可产出「{catalog.GetMaterialName(targetMatId)}」的建筑/小动物/植物配方。</color>",
                        TextStyle = PUITuning.Fonts.TextLightStyle
                    }.AddTo(previewContainer);
                    return;
                }

                // Summary bar
                string foodHint = foodSpec != null
                    ? $" · <color=#4ADE80>供养约 {targetAmountPerCycle / 1000.0:0.#} 人</color>" + (!foodSpec.IsCookedEnergy ? $" ({solverTarget:0.##} {foodSpec.UnitLabel}/c)" : "")
                    : "";
                new PLabel("Summary")
                {
                    Text = $"<b><color=#38BDF8>配平汇总：</color></b> 合并 {lastResult.AggregatedUnits.Count} 类{foodHint} · 净电力 {(lastResult.NetPowerW >= 0 ? "+" : "")}{lastResult.NetPowerW:0.#} W · 净产热 {(lastResult.NetHeatKdtu >= 0 ? "+" : "")}{lastResult.NetHeatKdtu:0.##} kDTU/s" +
                           (lastResult.TotalCritterTiles > 0 ? $" · 需畜舍 {lastResult.TotalCritterTiles:0} 格" : ""),
                    TextAlignment = TextAnchor.MiddleLeft,
                    TextStyle = PUITuning.Fonts.TextLightStyle,
                    FlexSize = Vector2.right
                }.AddTo(previewContainer);

                // Multi-tier dependency steps with interactive route switching (exact parity with ReverseBalancerPanel.tsx)
                new PLabel("StepHdr")
                {
                    Text = "<b><color=#E2E8F0>多层依赖树（点击右侧「换路线」可逐层切换配方或改外部供给）：</color></b>",
                    TextAlignment = TextAnchor.MiddleLeft,
                    TextStyle = PUITuning.Fonts.TextLightStyle,
                    FlexSize = Vector2.right
                }.AddTo(previewContainer);

                for (int idx = 0; idx < lastResult.Steps.Count; idx++)
                {
                    var st = lastResult.Steps[idx];
                    string indent = new string(' ', st.Depth * 3);
                    string matNm = catalog.GetMaterialName(st.MaterialId);
                    string reqStr = RateFormatter.FormatRate(catalog, st.RequiredPerCycle, st.MaterialId, timeUnit);

                    var stepRow = new PPanel($"Step_{idx}")
                    {
                        Direction = PanelDirection.Horizontal,
                        Alignment = TextAnchor.MiddleLeft,
                        Spacing = 6,
                        Margin = new RectOffset(4, 4, 2, 2),
                        BackColor = new Color(0.13f, 0.17f, 0.24f, 0.92f),
                        FlexSize = Vector2.right
                    };

                    string desc;
                    if (st.SelectedProducer != null)
                    {
                        string pTag = st.SelectedProducer.Kind == "building" ? "[建筑]" : st.SelectedProducer.Kind == "critter" ? "[动物]" : "[植物]";
                        string uptimeNote = st.SelectedProducer.Kind == "building" && st.SuggestedUptimePercent.HasValue && st.SuggestedUptimePercent.Value < 99.9
                            ? $" <color=#38BDF8>(稼动 {st.SuggestedUptimePercent.Value:0.#}%)</color>"
                            : "";
                        desc = $"{indent}<color=#94A3B8>L{st.Depth + 1}</color> <b>{matNm}</b> ({reqStr}) ← <color=#4ADE80>{pTag}</color> {st.SelectedProducer.Label} <b>×{st.AppliedUnits:0.##}{st.SelectedProducer.UnitLabel}</b>{uptimeNote}";
                    }
                    else
                    {
                        string reason = st.StoppedReason == "cycle_guard" ? "闭环保护·改外部补料"
                            : st.StoppedReason == "max_depth" ? "达最大深度·外部供给"
                            : st.StoppedReason == "no_producer" ? "无上游配方·外部供给"
                            : "外部原料供给";
                        desc = $"{indent}<color=#94A3B8>L{st.Depth + 1}</color> <b>{matNm}</b> ({reqStr}) ← <color=#FACC15>{reason}</color>";
                    }

                    stepRow.AddChild(new PLabel("Txt")
                    {
                        Text = desc,
                        TextAlignment = TextAnchor.MiddleLeft,
                        TextStyle = PUITuning.Fonts.TextLightStyle,
                        FlexSize = Vector2.right
                    });

                    if (st.Candidates != null && st.Candidates.Count > 0 && st.StoppedReason != "cycle_guard")
                    {
                        var capSt = st;
                        if (capSt.Depth > 0 && capSt.SelectedProducer != null)
                        {
                            stepRow.AddChild(new PButton("ToExtBtn")
                            {
                                Text = "切外部",
                                Margin = new RectOffset(5, 5, 2, 2),
                                OnClick = _ =>
                                {
                                    producerOverrides[capSt.MaterialId] = "__external__";
                                    RebuildPreview();
                                }
                            }.SetKleiPinkStyle());
                        }
                        stepRow.AddChild(new PButton("SwapRoute")
                        {
                            Text = capSt.SelectedProducer == null ? "改内部 ▼" : "换路线 ▼",
                            Margin = new RectOffset(6, 6, 2, 2),
                            OnClick = _ =>
                            {
                                var choices = new List<SelectChoice>();
                                if (capSt.Depth > 0)
                                    choices.Add(new SelectChoice { Value = "__external__", Label = "外部原料直接供给（不继续反推）", Description = "由外部管道或间歇泉直接供应此原料" });
                                foreach (var cand in capSt.Candidates)
                                {
                                    choices.Add(new SelectChoice
                                    {
                                        Value = cand.Key,
                                        Label = cand.Label,
                                        Description = $"单{cand.UnitLabel}产出 {RateFormatter.FormatRate(catalog, cand.OutputPerUnitPerCycle, capSt.MaterialId, timeUnit)}"
                                    });
                                }
                                OptionSelectDialog.Show(parent, $"选择「{matNm}」的产出路线", choices, capSt.SelectedKey ?? "__external__", ch =>
                                {
                                    if (capSt.MaterialId == "food_kcal")
                                    {
                                        if (!string.IsNullOrEmpty(ch.Value) && ch.Value.EndsWith(":auto_omelette"))
                                        {
                                            selectedDishId = "omelette";
                                            autoHeatOmelette = true;
                                        }
                                        else
                                        {
                                            var matched = !string.IsNullOrEmpty(ch.Value) && ch.Value.StartsWith("bld:")
                                                ? catalog.GetActiveFoodRecipes(enabledDlcs).FirstOrDefault(r => $"bld:{r.BuildingId}" == ch.Value)
                                                : null;
                                            selectedDishId = matched?.Id;
                                            if (selectedDishId != "omelette") autoHeatOmelette = false;
                                        }
                                    }
                                    producerOverrides[capSt.MaterialId] = ch.Value;
                                    RebuildPreview();
                                });
                            }
                        }.SetKleiBlueStyle());
                    }

                    stepRow.AddTo(previewContainer);
                }

                // Aggregated Units
                new PLabel("AggHeader")
                {
                    Text = "<b><color=#4ADE80>合并后需写入的设备 / 动植物：</color></b>",
                    TextAlignment = TextAnchor.MiddleLeft,
                    TextStyle = PUITuning.Fonts.TextLightStyle,
                    FlexSize = Vector2.right
                }.AddTo(previewContainer);

                foreach (var u in lastResult.AggregatedUnits)
                {
                    string kindTag = u.Candidate.Kind == "building" ? "[建筑]" : u.Candidate.Kind == "critter" ? "[小动物]" : "[植物]";
                    string uptimeHint = u.Candidate.Kind == "building" && u.SuggestedUptimePercent.HasValue && u.SuggestedUptimePercent.Value < 99.9
                        ? $" · <color=#38BDF8>建议稼动 {u.SuggestedUptimePercent.Value:0.#}%</color>"
                        : "";
                    new PLabel($"Agg_{u.Candidate.Key}")
                    {
                        Text = $"• <color=#4ADE80>{kindTag}</color> {u.Candidate.Label}：<b>{u.AppliedUnits:0.##} {u.Candidate.UnitLabel}</b> <color=#94A3B8>(理论 {u.ExactUnits:0.##})</color>{uptimeHint}",
                        TextAlignment = TextAnchor.MiddleLeft,
                        TextStyle = PUITuning.Fonts.TextLightStyle,
                        FlexSize = Vector2.right
                    }.AddTo(previewContainer);
                }

                if (lastResult.ExternalInputs.Count > 0)
                {
                    new PLabel("ExtHeader")
                    {
                        Text = "<b><color=#FCA5A5>最终外部原料需求：</color></b>",
                        TextAlignment = TextAnchor.MiddleLeft,
                        TextStyle = PUITuning.Fonts.TextLightStyle,
                        FlexSize = Vector2.right
                    }.AddTo(previewContainer);

                    foreach (var ext in lastResult.ExternalInputs)
                    {
                        new PLabel($"Ext_{ext.MaterialId}")
                        {
                            Text = $"  <color=#FCA5A5>▼</color> {catalog.GetMaterialName(ext.MaterialId)}：{RateFormatter.FormatRate(catalog, ext.AmountPerCycle, ext.MaterialId, timeUnit)}",
                            TextAlignment = TextAnchor.MiddleLeft,
                            TextStyle = PUITuning.Fonts.TextLightStyle,
                            FlexSize = Vector2.right
                        }.AddTo(previewContainer);
                    }
                }
                PlannerUiKit.RebuildScrollLayout(previewContainer);
            }

            var dialog = new PDialog("ReverseBalanceDialog")
            {
                Title = "多层逆向配平引擎（支持逐层换路线 / 追加或覆盖写入）",
                Size = new Vector2(820f, 600f),
                MaxSize = new Vector2(860f, 640f),
                SortKey = 35f,
                DialogBackColor = new Color(0.09f, 0.12f, 0.17f, 0.98f),
                DialogClosed = opt =>
                {
                    if ((opt == "append" || opt == "replace") && lastResult != null && lastResult.AggregatedUnits.Count > 0)
                        onApply?.Invoke(lastResult, opt == "replace");
                }
            };

            dialog.Body.Spacing = 6;
            dialog.Body.Margin = new RectOffset(10, 10, 8, 8);

            // Row 0: Quick Target Presets
            var quickRow = new PPanel("QuickRow")
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                Spacing = 4,
                FlexSize = Vector2.right
            };
            quickRow.AddChild(new PLabel("QLbl") { Text = "<color=#94A3B8>常用：</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            var activeQuick = ReverseBalancer.QuickTargets
                .Where(q => string.IsNullOrEmpty(q.DlcRequired) || enabledDlcs.Contains(q.DlcRequired))
                .Take(7)
                .ToList();
            foreach (var q in activeQuick)
            {
                var capQ = q;
                string qKey = !string.IsNullOrEmpty(capQ.DishId) ? $"dish:{capQ.DishId}" : capQ.MaterialId;
                quickRow.AddChild(new PButton($"QT_{capQ.MaterialId}_{capQ.DishId ?? "mat"}")
                {
                    Text = capQ.Label,
                    Margin = new RectOffset(5, 5, 2, 2),
                    OnClick = _ =>
                    {
                        SelectTargetKey(qKey, capQ.AmountPerCycle);
                        SyncAmountField();
                        RebuildPreview();
                    }
                }.SetKleiBlueStyle());
            }
            dialog.Body.AddChild(quickRow);

            // Row 1: Target material + amount + depth + round + reset
            var ctrlRow = new PPanel("CtrlRow")
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                Spacing = 6,
                FlexSize = Vector2.right
            };

            var matBtn = new PButton("PickMatBtn")
            {
                Text = $"目标: {catalog.GetMaterialName(targetMatId)} ▼",
                Margin = new RectOffset(8, 8, 4, 4),
                OnClick = _ =>
                {
                    var dishOpts = catalog.GetActiveFoodRecipes(enabledDlcs)
                        .Select(r => new PickerOption
                        {
                            Id = $"dish:{r.Id}",
                            Title = $"{r.Name} ({(r.Quality >= 0 ? "+" : "")}{r.Quality})",
                            Subtitle = $"{r.KcalPerUnit} kcal/份 · {r.CookedIn} · {r.IngredientsSummary}",
                            Category = "dish",
                            Dlc = r.Dlc ?? "base",
                            SearchText = $"{r.Name} {r.EnName} {r.CookedIn} {r.IngredientsSummary} 食物 食谱 料理 kcal"
                        }).ToList();
                    var matOpts = catalog.GetActiveMaterials(enabledDlcs)
                        .OrderBy(m => m.Name)
                        .Select(m => new PickerOption
                        {
                            Id = m.Id,
                            Title = m.Name,
                            Subtitle = $"{m.EnName} · {m.State}",
                            Category = m.State ?? "special",
                            Dlc = m.Dlc ?? "base",
                            SearchText = $"{m.Name} {m.EnName} {m.Id} {m.Dlc}"
                        }).ToList();
                    var allOpts = dishOpts.Concat(matOpts).ToList();
                    var stateFilters = new List<PickerCategoryFilter>
                    {
                        new PickerCategoryFilter { Key = "all", Label = "全部" },
                        new PickerCategoryFilter { Key = "dish", Label = "成品食谱" },
                        new PickerCategoryFilter { Key = "solid", Label = "固体" },
                        new PickerCategoryFilter { Key = "liquid", Label = "液体" },
                        new PickerCategoryFilter { Key = "gas", Label = "气体" },
                        new PickerCategoryFilter { Key = "special", Label = "特殊" }
                    };
                    EntityPickerDialog.Show(parent, "选择目标菜品或物质", allOpts, opt =>
                    {
                        SelectTargetKey(opt.Id);
                        SyncAmountField();
                        RebuildPreview();
                    }, "选择", stateFilters);
                }
            }.SetKleiBlueStyle();
            matBtn.OnRealize += go => matBtnGo = go;
            ctrlRow.AddChild(matBtn);

            var amtLbl = new PLabel("AmtLbl") { Text = $"速率({GetRateUnitLabel(targetMatId)})：", TextStyle = PUITuning.Fonts.TextLightStyle };
            amtLbl.OnRealize += go => amtLblGo = go;
            ctrlRow.AddChild(amtLbl);

            var amtField = PlannerUiKit.CreateDarkInput(
                "AmtBox",
                GetDisplayRate().ToString("0.##", CultureInfo.InvariantCulture),
                95,
                (_, txt) =>
                {
                    if (suppressAmtEvent) return;
                    if (double.TryParse((txt ?? "").Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out double v) && v > 0)
                    {
                        targetAmountPerCycle = IsMassMaterial(targetMatId) && timeUnit == "g_per_sec"
                            ? Math.Round((v * 600.0) / 1000.0, 2)
                            : v;
                        RebuildPreview();
                    }
                },
                PTextField.FieldType.Float);
            amtField.OnRealize += go => amtFieldGo = go;
            ctrlRow.AddChild(amtField);

            var depthBtn = new PButton("DepthBtn")
            {
                Text = $"深度: {maxDepth}层",
                Margin = new RectOffset(6, 6, 4, 4),
                OnClick = _ =>
                {
                    maxDepth = (maxDepth % 4) + 1;
                    RebuildPreview();
                }
            }.SetKleiBlueStyle();
            depthBtn.OnRealize += go => depthBtnGo = go;
            ctrlRow.AddChild(depthBtn);

            var roundBtn = new PButton("RoundBtn")
            {
                Text = "向上取整",
                Margin = new RectOffset(6, 6, 4, 4),
                OnClick = _ =>
                {
                    roundUp = !roundUp;
                    RebuildPreview();
                }
            }.SetKleiBlueStyle();
            roundBtn.OnRealize += go => roundBtnGo = go;
            ctrlRow.AddChild(roundBtn);

            var expandBtn = new PButton("ExpandModeBtn")
            {
                Text = "展开:仅主链内部",
                ToolTip = "仅主链内部：每步仅自动展开第1项主原料，其余辅助原料默认外部供给（可逐项点击「改内部 ▼」）",
                Margin = new RectOffset(6, 6, 4, 4),
                OnClick = _ =>
                {
                    expandMode = expandMode == "primary_only" ? "all" : "primary_only";
                    producerOverrides.Clear();
                    RebuildPreview();
                }
            }.SetKleiBlueStyle();
            expandBtn.OnRealize += go => expandModeBtnGo = go;
            ctrlRow.AddChild(expandBtn);

            ctrlRow.AddChild(new PButton("ResetRouteBtn")
            {
                Text = "重置路线",
                Margin = new RectOffset(6, 6, 4, 4),
                OnClick = _ =>
                {
                    producerOverrides.Clear();
                    var dish = GetSelectedDish();
                    if (dish != null && !string.IsNullOrEmpty(dish.BuildingId))
                        producerOverrides["food_kcal"] = $"bld:{dish.BuildingId}";
                    RebuildPreview();
                }
            }.SetKleiBlueStyle());

            dialog.Body.AddChild(ctrlRow);

            var previewPanel = new PPanel("PreviewContent")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 4,
                FlexSize = Vector2.right,
                Margin = new RectOffset(6, 10, 6, 6)
            };
            previewPanel.OnRealize += go =>
            {
                previewContainer = go;
                PlannerUiKit.ConfigureScrollContent(go);
                RebuildPreview();
                PlannerUiKit.RebuildScrollLayout(go);
            };

            var scroll = new PScrollPane("PreviewScroll")
            {
                Child = previewPanel,
                ScrollHorizontal = false,
                ScrollVertical = true,
                AlwaysShowVertical = true,
                FlexSize = Vector2.zero,
                TrackSize = 8f,
                BackColor = PlannerUiKit.BgWell
            };
            scroll.OnRealize += go =>
            {
                var le = go.GetComponent<LayoutElement>() ?? go.AddComponent<LayoutElement>();
                le.minWidth = 760f;
                le.preferredWidth = 780f;
                le.minHeight = 350f;
                le.preferredHeight = 400f;
                le.flexibleWidth = 0f;
                le.flexibleHeight = 0f;
                var srt = go.GetComponent<RectTransform>();
                if (srt != null)
                    srt.sizeDelta = new Vector2(780f, 400f);
            };
            dialog.Body.AddChild(scroll);

            dialog.AddButton("append", "追加到当前模块", "将配平计算结果追加合并到当前自定义模块", PUITuning.Colors.ButtonBlueStyle);
            dialog.AddButton("replace", "覆盖写入当前模块", "清空当前模块建筑/动植物后写入配平结果", PUITuning.Colors.ButtonPinkStyle);
            dialog.AddButton("cancel", "关闭", "关闭窗口");

            var dialogGo = dialog.Build();
            if (parent != null)
                dialogGo.transform.SetParent(parent.transform, false);
            PlannerUiKit.AttachDialogAutoFit(dialogGo);
            dialogGo.GetComponent<KScreen>()?.Activate();
        }
    }
}
