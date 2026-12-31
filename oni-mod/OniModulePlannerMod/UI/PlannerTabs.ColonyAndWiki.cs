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
        // ==================== TAB 4: COLONY LOOP & SAVE OVERVIEW (FULL PARITY WITH WEB) ====================
        private void RenderColonyLoopTab(CatalogRepository catalog, PlannerExchangeDocument doc, List<string> dlcs, string timeUnit, string currentSaveId)
        {
            var store = ModEntry.Store;
            var dupes = doc.Duplicants ?? (doc.Duplicants = new DuplicantConfig());
            if (doc.Buildings == null) doc.Buildings = new List<BuildingEntry>();
            if (doc.Stockpiles == null) doc.Stockpiles = new Dictionary<string, double>();
            if (doc.Ranches == null) doc.Ranches = new List<RanchEntry>();
            if (doc.Plants == null) doc.Plants = new List<PlantEntry>();
            if (doc.Geysers == null) doc.Geysers = new List<GeyserInstance>();
            var bldMap = catalog.GetActiveBuildingMap(dlcs);
            var bal = ColonyBalanceCalculator.ComputeColonyBalance(catalog, doc, currentSaveId);
            var colonySuppliedIds = new HashSet<string>(
                (bal.Rows ?? new List<ColonyMaterialRow>())
                    .Where(r => r.ProducedPerCycle > 0.001 && !string.IsNullOrEmpty(r.MaterialId))
                    .Select(r => r.MaterialId));

            // One-click full save scan + toggles card (respects ActiveMap.WorldId)
            var activeMap = store.ActiveMap;
            var scanCard = PlannerUiKit.CreateToolbarCard("ColonyScanCard");
            var sr = CreateHRow("SR");
            string scanScope = activeMap?.WorldId != null ? $"当前星球「{ShortLabel(activeMap.Name, 10)}」" : "当前存档全部星球";
            sr.AddChild(MakeSmallBtn("ScanWholeSave", $"扫描并导入{scanScope}", () =>
            {
                int? wid = activeMap?.WorldId;
                var snap = SaveGameBridge.ScanSaveSnapshot(catalog, dlcs, wid);
                int totalFound = snap.Buildings.Count + snap.Ranches.Count + snap.Plants.Count + snap.Geysers.Count
                    + (snap.NormalDupes + snap.BionicDupes + snap.Flydos > 0 ? 1 : 0);
                if (totalFound == 0)
                {
                    SetStatus($"在{scanScope}未扫描到可导入的复制人、建筑、动植物或已分析间歇泉。");
                    return;
                }
                SaveImportDialog.Show(
                    gameObject,
                    $"选择要导入基地总账的存档数据",
                    scanScope,
                    catalog,
                    dlcs,
                    snap,
                    showDupes: true,
                    showBuildings: true,
                    showRanches: true,
                    showPlants: true,
                    showGeysers: true,
                    existingBuildings: doc.Buildings,
                    existingRanches: doc.Ranches,
                    existingPlants: doc.Plants,
                    existingGeysers: doc.Geysers.Where(g => WorkbenchCalculator.IsGeyserVisibleForSave(g, currentSaveId)).ToList(),
                    onConfirm: sel =>
                    {
                        var summaryParts = new List<string>();
                        if (sel.IncludeDuplicants)
                        {
                            dupes.NormalCount = snap.NormalDupes;
                            dupes.BionicCount = snap.BionicDupes;
                            dupes.FlydoCount = snap.Flydos;
                            summaryParts.Add($"人口 {snap.NormalDupes}/{snap.BionicDupes}/{snap.Flydos}");
                        }
                        if (sel.Buildings.Count > 0)
                        {
                            var (ba, bu) = store.MergeBuildings(doc.Buildings, sel.Buildings, sel.ReplaceCheckedCategories);
                            doc.IncludeBuildingsInLoop = true;
                            summaryParts.Add($"建筑 +{ba}/更新{bu}");
                        }
                        if (sel.Ranches.Count > 0)
                        {
                            var (ra, ru) = store.MergeRanches(doc.Ranches, sel.Ranches, sel.ReplaceCheckedCategories);
                            doc.IncludeRanchesInLoop = true;
                            summaryParts.Add($"动物 +{ra}/更新{ru}");
                        }
                        if (sel.Plants.Count > 0)
                        {
                            var (pa, pu) = store.MergePlants(doc.Plants, sel.Plants, sel.ReplaceCheckedCategories);
                            doc.IncludePlantsInLoop = true;
                            summaryParts.Add($"植物 +{pa}/更新{pu}");
                        }
                        if (sel.Geysers.Count > 0)
                        {
                            if (doc.Geysers == null) doc.Geysers = new List<GeyserInstance>();
                            if (sel.ReplaceCheckedCategories)
                                doc.Geysers.RemoveAll(g => WorkbenchCalculator.IsGeyserVisibleForSave(g, currentSaveId));
                            var dummyMod = new UserCustomModule { Geysers = doc.Geysers };
                            var (ga, gs) = store.MergeScannedGeysers(dummyMod, sel.Geysers, currentSaveId);
                            doc.IncludeGeysersInLoop = true;
                            summaryParts.Add($"泉 +{ga}(跳过重复{gs})");
                        }
                        if (summaryParts.Count > 0)
                            store.Save();
                        string modeTxt = sel.ReplaceCheckedCategories ? "覆盖已勾分类" : "去重合并保留旧项";
                        SetStatus(summaryParts.Count > 0
                            ? $"已完成总账导入（{modeTxt}）：{string.Join("，", summaryParts)}。"
                            : "未勾选任何导入项，总账未变更。");
                        RefreshAll(resetScroll: true);
                    });
            }));
            sr.AddChild(MakeSmallBtn("ScanRegionMod", "<color=#38BDF8>框选区域建模块</color>", () =>
            {
                StartRegionDragCapture();
            }));
            scanCard.AddChild(sr);

            var togRow = CreateHRow("TogRow");
            togRow.AddChild(new PLabel("UnmodLbl") { Text = "<color=#94A3B8>散项:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            togRow.AddChild(MakeTinyBtn("LoopBldTog", doc.IncludeBuildingsInLoop ? "<color=#4ADE80>独立建筑:开</color>" : "独立建筑:关", () =>
            {
                doc.IncludeBuildingsInLoop = !doc.IncludeBuildingsInLoop;
                store.Save();
                RefreshAll();
            }));
            togRow.AddChild(MakeTinyBtn("LoopRanchTog", doc.IncludeRanchesInLoop ? "<color=#4ADE80>散养动物:开</color>" : "散养动物:关", () =>
            {
                doc.IncludeRanchesInLoop = !doc.IncludeRanchesInLoop;
                store.Save();
                RefreshAll();
            }));
            togRow.AddChild(MakeTinyBtn("LoopPltTog", doc.IncludePlantsInLoop ? "<color=#4ADE80>散种植物:开</color>" : "散种植物:关", () =>
            {
                doc.IncludePlantsInLoop = !doc.IncludePlantsInLoop;
                store.Save();
                RefreshAll();
            }));
            togRow.AddChild(MakeTinyBtn("LoopGeyTog", doc.IncludeGeysersInLoop ? "<color=#4ADE80>独立泉:开</color>" : "独立泉:关", () =>
            {
                doc.IncludeGeysersInLoop = !doc.IncludeGeysersInLoop;
                store.Save();
                RefreshAll();
            }));
            bool hasColonyStochastic =
                doc.Buildings.Any(b => b.Count > 0 && bldMap.TryGetValue(b.BuildingId ?? "", out var bs) && WorkbenchCalculator.IsStochasticBuilding(bs))
                || (doc.IncludedModules != null && doc.CustomModules != null && doc.IncludedModules.Any(l =>
                    l.Enabled && doc.CustomModules.Any(m => m.Id == l.ModuleId && m.Buildings != null &&
                        m.Buildings.Any(b => b.Count > 0 && bldMap.TryGetValue(b.BuildingId ?? "", out var bs) && WorkbenchCalculator.IsStochasticBuilding(bs)))));
            if (hasColonyStochastic)
            {
                togRow.AddChild(MakeStochasticModeButton(store));
            }
            scanCard.AddChild(togRow);

            var dupeOptRow = CreateHRow("DupeOptRow");
            dupeOptRow.AddChild(new PLabel("DupeOptLbl") { Text = "<color=#94A3B8>人口:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            dupeOptRow.AddChild(MakeTinyBtn("FoodKcalTog", dupes.IncludeDupeFoodKcal ? "<color=#4ADE80>含饮食:开</color>" : "含饮食:关", () =>
            {
                dupes.IncludeDupeFoodKcal = !dupes.IncludeDupeFoodKcal;
                store.Save();
                RefreshAll();
            }));
            string o2Lbl = Math.Abs(dupes.NormalOxygenModifier - 1.5) < 0.05 ? "耗氧:大口×1.5 ▼"
                : Math.Abs(dupes.NormalOxygenModifier - 0.5) < 0.05 ? "耗氧:潜水×0.5 ▼" : "耗氧:标准×1.0 ▼";
            dupeOptRow.AddChild(MakeTinyBtn("O2ModTog", o2Lbl, () =>
            {
                var choices = new List<SelectChoice>
                {
                    new SelectChoice { Value = "1.0", Label = "标准耗氧 (100 g/s · ×1.0)", Description = "普通复制人默认耗氧" },
                    new SelectChoice { Value = "1.5", Label = "大口呼吸 (150 g/s · ×1.5)", Description = "高耗氧特质" },
                    new SelectChoice { Value = "0.5", Label = "潜水员之肺 (50 g/s · ×0.5)", Description = "低耗氧特质" }
                };
                OptionSelectDialog.Show(gameObject, "选择复制人耗氧系数", choices, dupes.NormalOxygenModifier.ToString("0.0", System.Globalization.CultureInfo.InvariantCulture), ch =>
                {
                    if (double.TryParse(ch.Value, System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out double v))
                    {
                        dupes.NormalOxygenModifier = v;
                        store.Save();
                        RefreshAll();
                    }
                });
            }));
            scanCard.AddChild(dupeOptRow);
            scanCard.AddTo(_leftContainer);

            // Duplicants Config Card
            var dupeCard = CreateCard("DupeCard");
            dupeCard.AddChild(PlannerUiKit.MakeLeftLabel("DupeTitle", "<b><color=#38BDF8>复制人与仿生体配置</color></b>", wrap: false));

            AddCounterRow(dupeCard, "普通复制人", dupes.NormalCount, "名", v => { dupes.NormalCount = Math.Max(0, v); store.Save(); RefreshAll(); });
            if (dlcs.Contains("bionic"))
            {
                AddCounterRow(dupeCard, "仿生复制人", dupes.BionicCount, "名", v => { dupes.BionicCount = Math.Max(0, v); store.Save(); RefreshAll(); });
                AddCounterRow(dupeCard, "飞度机器人 (仿生搬运无人机)", dupes.FlydoCount, "台", v => { dupes.FlydoCount = Math.Max(0, v); store.Save(); RefreshAll(); },
                    "仿生增幅包 (DLC3) 的自主飞行搬运无人机 (FetchDrone)，可自动搬运物品，每台消耗 0.5 块移动电源/周期");
            }
            dupeCard.AddTo(_leftContainer);

            // Linked Custom Modules Section (Each module tracked separately in Colony Loop!)
            if (doc.IncludedModules == null) doc.IncludedModules = new List<ColonyModuleLink>();
            var modById = (doc.CustomModules ?? new List<UserCustomModule>())
                .GroupBy(m => m.Id)
                .ToDictionary(g => g.Key, g => g.First());
            var validLinks = doc.IncludedModules.Where(l => !string.IsNullOrEmpty(l.ModuleId) && modById.ContainsKey(l.ModuleId)).ToList();

            AddSectionHeader(_leftContainer, $"独立并入总账的模块 ({validLinks.Count(l => l.Enabled)}/{validLinks.Count})", "+ 添加模块", () =>
            {
                var opts = (doc.CustomModules ?? new List<UserCustomModule>()).Select(m =>
                {
                    var ex = doc.IncludedModules.FirstOrDefault(l => l.ModuleId == m.Id);
                    string tag = ex != null ? (ex.Enabled ? $" [已并入 ×{ex.Copies:0.#}套]" : " [已暂停]") : "";
                    return new PickerOption
                    {
                        Id = m.Id,
                        Title = $"[{DomainLabel(m.Domain)}] {m.Name}{tag}",
                        Subtitle = $"建筑{m.Buildings.Count} · 动物{m.Critters.Count} · 植物{m.Plants.Count} · 泉{m.Geysers.Count}",
                        Category = m.Domain ?? "industrial",
                        SearchText = $"{m.Name} {m.Notes}"
                    };
                }).ToList();
                EntityPickerDialog.Show(gameObject, "选择要独立并入总账的工作台模块", opts, opt =>
                {
                    store.IncludeModuleInColony(opt.Id, 1);
                    SetStatus($"已将模块「{modById[opt.Id].Name}」独立并入当前地图总账。");
                    RefreshAll();
                }, "+ 并入总账");
            });

            if (validLinks.Count == 0)
            {
                AddInfoCard(_leftContainer, "尚未勾选工作台模块", new[] { "<color=#94A3B8>点击上方「+ 添加模块」或在「1. 模块工作台」点击「+并入总账」，不同模块会在此分开管理，互不混淆。</color>" });
            }
            else
            {
                foreach (var link in validLinks)
                {
                    var capLink = link;
                    var mod = modById[capLink.ModuleId];
                    var wbM = WorkbenchCalculator.Analyze(catalog, mod, dlcs, 1.0, currentSaveId, doc.StochasticYieldMode);
                    double netW = wbM.NetPowerW * capLink.Copies;
                    string wCol = netW >= 0 ? "#4ADE80" : "#FCA5A5";

                    var mCard = PlannerUiKit.CreateCard($"CL_Mod_{capLink.ModuleId}", capLink.Enabled ? PlannerUiKit.BgCard : PlannerUiKit.BgToolbar);
                    var r1 = CreateHRow("R1");
                    string copiesSuffix = capLink.Copies > 1.001 ? $" <color=#FDE047>×{capLink.Copies:0.#}套</color>" : "";
                    r1.AddChild(PlannerUiKit.MakeLeftLabel(
                        "Nm",
                        capLink.Enabled
                            ? $"<b><color=#38BDF8>[模块]</color> {ShortLabel(mod.Name, 18)}{copiesSuffix}</b>"
                            : $"<color=#94A3B8>[已暂停] {ShortLabel(mod.Name, 18)}</color>",
                        $"{mod.Name} ({DomainLabel(mod.Domain)})",
                        wrap: false));
                    r1.AddChild(MakeTinyBtn("Ed", "编辑", () => { store.SetActiveModule(mod.Id); SwitchTab(PlannerTab.Workbench); }));
                    r1.AddChild(MakeTinyBtn("Del", "移出", () => { doc.IncludedModules.Remove(capLink); store.Save(); RefreshAll(); }, true));
                    mCard.AddChild(r1);

                    var r2 = CreateHRow("R2");
                    r2.AddChild(new PLabel("ModCtrlLbl") { Text = "<color=#94A3B8>总账:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
                    r2.AddChild(MakeTinyBtn("Tog", capLink.Enabled ? "<color=#4ADE80>计入:开</color>" : "计入:关", () =>
                    {
                        capLink.Enabled = !capLink.Enabled;
                        store.Save();
                        RefreshAll();
                    }));
                    r2.AddChild(MakeTinyBtn("M", "-", () => { capLink.Copies = Math.Max(1, capLink.Copies - 1); store.Save(); RefreshAll(); }));
                    r2.AddChild(MakeTinyBtn("C", $"{capLink.Copies:0.#}套", () =>
                    {
                        NumberInputDialog.Show(gameObject, "设置模块套数", $"「{mod.Name}」并入总账的套数：", capLink.Copies, 0.1, 99, v => { capLink.Copies = v; store.Save(); RefreshAll(); });
                    }));
                    r2.AddChild(MakeTinyBtn("P", "+", () => { capLink.Copies += 1; store.Save(); RefreshAll(); }));
                    mCard.AddChild(r2);

                    var parts = new List<string>();
                    if (mod.Buildings != null && mod.Buildings.Count > 0)
                        parts.Add("建筑: " + string.Join("、", mod.Buildings.Select(b => $"{PlannerUiKit.CleanCnName(bldMap.TryGetValue(b.BuildingId, out var bs) ? bs.Name : b.BuildingId, 8)}×{b.Count * capLink.Copies:0.#}")));
                    if (mod.Critters != null && mod.Critters.Count > 0)
                        parts.Add("动物: " + string.Join("、", mod.Critters.Select(c => $"{PlannerUiKit.CleanCnName(catalog.Critters.TryGetValue(c.CritterId, out var cs) ? cs.Name : c.CritterId, 8)}×{c.Count * capLink.Copies:0.#}")));
                    if (mod.Plants != null && mod.Plants.Count > 0)
                        parts.Add("植物: " + string.Join("、", mod.Plants.Select(p => $"{PlannerUiKit.CleanCnName(catalog.Plants.TryGetValue(p.PlantId, out var ps) ? ps.Name : p.PlantId, 8)}×{p.Count * capLink.Copies:0.#}")));
                    if (mod.Geysers != null && mod.Geysers.Count > 0)
                        parts.Add("泉: " + string.Join("、", mod.Geysers.Select(g => $"{PlannerUiKit.CleanCnName(string.IsNullOrWhiteSpace(g.CustomLabel) ? (catalog.AllGeysers.TryGetValue(g.GeyserId, out var gs) ? gs.Name : g.GeyserId) : g.CustomLabel, 8)}×{g.Count * capLink.Copies:0.#}")));

                    mCard.AddChild(PlannerUiKit.MakeLeftLabel("Sub",
                        $"净电 <color={wCol}><b>{(netW >= 0 ? "+" : "")}{netW:0.#}W</b></color> · 净热 {(wbM.NetHeatKdtu * capLink.Copies >= 0 ? "+" : "")}{wbM.NetHeatKdtu * capLink.Copies:0.##} kDTU/s"));
                    if (parts.Count > 0)
                        mCard.AddChild(PlannerUiKit.MakeLeftLabel("Items", $"<color=#CBD5E1>内含：{string.Join(" | ", parts)}</color>"));
                    mCard.AddTo(_leftContainer);
                }
            }

            // Colony Buildings (hidden & excluded when IncludeBuildingsInLoop is OFF)
            if (doc.IncludeBuildingsInLoop)
            {
                AddSectionHeader(_leftContainer, $"独立建筑·未编入模块 ({doc.Buildings.Count})", "+ 添加建筑", () =>
                {
                    var opts = BuildBuildingPickerOptions(catalog, dlcs);
                    EntityPickerDialog.Show(gameObject, "添加殖民地建筑", opts, opt =>
                    {
                        if (bldMap.TryGetValue(opt.Id, out var spec))
                        {
                            doc.Buildings.Insert(0, new BuildingEntry
                            {
                                InstanceId = $"cb-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{Guid.NewGuid().ToString("N").Substring(0, 4)}",
                                BuildingId = spec.Id,
                                Count = 1,
                                UptimePercent = Math.Round(spec.DefaultUptime * 100),
                                SelectedFuelId = !string.IsNullOrEmpty(opt.SelectedFuelId) ? opt.SelectedFuelId : null,
                                SupportEnabled = false,
                                SupportStacks = 1
                            });
                            store.Save();
                            RefreshAll();
                        }
                    }, "+ 添加", BuildBuildingCategoryFilters(), BuildBuildingExtraFilters(), "特性");
                });

                foreach (var entry in doc.Buildings.ToList())
                {
                    var cap = entry;
                    bldMap.TryGetValue(cap.BuildingId, out var spec);
                    bool isMultiSlot = RecipeGroupingHelper.HasMultipleRecipeSlots(cap);
                    var cbSiblings = (spec != null && !string.IsNullOrEmpty(spec.MachineGroup))
                        ? bldMap.Values.Where(b => b.MachineGroup == spec.MachineGroup && dlcs.Contains(b.Dlc)).ToList()
                        : null;
                    bool cbHasSwap = cbSiblings != null && cbSiblings.Count > 1;
                    bool cbCanMulti = cbHasSwap && spec?.LogisticsSpec == null;
                    bool cbHasSup = spec != null && !string.IsNullOrEmpty(spec.SupportCategory);

                    var cbSlots = RecipeGroupingHelper.GetBuildingSlots(cap);
                    double rawSumPct = cbSlots.Sum(s => Math.Max(0.0, s.UptimePercent));
                    bool cbOverloaded = isMultiSlot && rawSumPct > 100.05;
                    int cbRecCount = cbOverloaded ? Math.Max((int)Math.Ceiling(cap.Count) + 1, (int)Math.Ceiling(cap.Count * rawSumPct / 100.0)) : (int)Math.Ceiling(cap.Count);

                    var card = PlannerUiKit.CreateCard($"CB_{cap.InstanceId}", cbOverloaded ? PlannerUiKit.BgWarnCard : (Color?)null);
                    var r1 = CreateHRow("R1");
                    string cardTitle = spec != null ? (isMultiSlot && !string.IsNullOrEmpty(spec.MachineName) ? spec.MachineName : spec.Name) : cap.BuildingId;
                    r1.AddChild(PlannerUiKit.MakeLeftLabel(
                        "Nm",
                        $"<b>{ShortLabel(cardTitle, 20)}</b>",
                        spec?.Name ?? cap.BuildingId,
                        wrap: false));
                    r1.AddChild(MakeTinyBtn("Minus", "-", () => { cap.Count = Math.Max(1, cap.Count - 1); store.Save(); RefreshAll(); }));
                    r1.AddChild(MakeTinyBtn("Cnt", $"{cap.Count:0.#}台", () =>
                    {
                        NumberInputDialog.Show(gameObject, "设置建筑台数", $"{cardTitle} 台数：", cap.Count, 1, 999, v => { cap.Count = v; store.Save(); RefreshAll(); });
                    }));
                    r1.AddChild(MakeTinyBtn("Plus", "+", () => { cap.Count += 1; store.Save(); RefreshAll(); }));
                    r1.AddChild(MakeTinyBtn("Del", "删", () => { doc.Buildings.Remove(cap); store.Save(); RefreshAll(); }, true));
                    card.AddChild(r1);

                    System.Action cbAddNextAction = cbCanMulti ? (System.Action)(() =>
                    {
                        var existingIds = cbSlots.Select(s => s.BuildingId).ToList();
                        string nextId = RecipeGroupingHelper.PickSmartNextRecipeId(cbSiblings, existingIds, colonySuppliedIds);
                        if (string.IsNullOrEmpty(nextId)) return;
                        double defaultUptime = Math.Max(10, Math.Min(50, Math.Round(Math.Max(0, 100 - rawSumPct))));
                        RecipeGroupingHelper.AppendSlot(cap, new BuildingRecipeSlot
                        {
                            BuildingId = nextId,
                            UptimePercent = defaultUptime,
                            AutoDutyFromFlow = false
                        });
                        store.Save();
                        RefreshAll();
                    }) : null;

                    if (isMultiSlot)
                    {
                        string sumCol = cbOverloaded ? "#F87171" : "#38BDF8";
                        card.AddChild(PlannerUiKit.MakeLeftLabel("CbMultiSum",
                            $"<color={sumCol}>多配方并行 ({cbSlots.Count}条) · 合计效率:{rawSumPct:0.#}%{(cbOverloaded ? " → 限产100%" : "")}</color>"));

                        if (cbOverloaded)
                        {
                            var warnRow = CreateHRow("CbOverload");
                            warnRow.AddChild(PlannerUiKit.MakeLeftLabel("CbWarnTxt",
                                $"<color=#FB923C><b>[!] 多配方超载 ({rawSumPct:0.#}%)：</b></color><color=#FDE68A>已按比例限产至 100%</color>"));
                            warnRow.AddChild(MakeTinyBtn("CbFixOver", $"补至{cbRecCount}台", () =>
                            {
                                RecipeGroupingHelper.ScaleBuildingCountResolvingOverload(cap, cbRecCount);
                                store.Save();
                                RefreshAll();
                            }));
                            card.AddChild(warnRow);
                        }

                        double scale = cbOverloaded ? (100.0 / rawSumPct) : 1.0;
                        foreach (var slot in cbSlots)
                        {
                            int capSlotIdx = slot.Index;
                            bldMap.TryGetValue(slot.BuildingId, out var slotSpec);
                            var slotProxy = slot.ToProxyEntry(cap);
                            Action<Action<BuildingEntry>, Action<BuildingRecipeSlot>> mutateSlot = (onPrimary, onExtra) =>
                            {
                                if (capSlotIdx == 0) onPrimary(cap);
                                else if (cap.ExtraRecipes != null && capSlotIdx - 1 >= 0 && capSlotIdx - 1 < cap.ExtraRecipes.Count)
                                    onExtra(cap.ExtraRecipes[capSlotIdx - 1]);
                                store.Save();
                                RefreshAll();
                            };

                            var sr1 = CreateFlowRow($"CbSlot_{capSlotIdx}_R1");
                            string effHint = cbOverloaded
                                ? $" <color=#F87171>{slot.UptimePercent:0.#}%→{slot.UptimePercent * scale:0.#}%</color>"
                                : $" <color=#38BDF8>{slot.UptimePercent:0.#}%</color>";
                            sr1.AddChild(new PLabel($"CbSLbl_{capSlotIdx}")
                            {
                                Text = $"<color=#CBD5E1><b>#{capSlotIdx + 1}</b></color>{effHint}",
                                TextStyle = PUITuning.Fonts.TextLightStyle
                            });
                            if (cbHasSwap)
                            {
                                AddTwoTierRecipeSelectorButtons(
                                    sr1,
                                    catalog,
                                    cbSiblings,
                                    slot.BuildingId,
                                    colonySuppliedIds,
                                    timeUnit,
                                    spec?.MachineName ?? spec?.Name ?? cap.BuildingId,
                                    nextBldId => mutateSlot(
                                        p => { p.BuildingId = nextBldId; p.EnabledStages = null; p.SelectedFuelId = null; },
                                        ex => { ex.BuildingId = nextBldId; ex.EnabledStages = null; ex.SelectedFuelId = null; }),
                                    onAddExtraRecipe: null,
                                    keyPrefix: $"CbS{capSlotIdx}_");
                            }
                            sr1.AddChild(MakeTinyBtn($"CbSDel_{capSlotIdx}", "×", () =>
                            {
                                RecipeGroupingHelper.RemoveSlot(cap, capSlotIdx);
                                store.Save();
                                RefreshAll();
                            }, true));
                            card.AddChild(sr1);

                            bool slotUnlimited = WorkbenchCalculator.IsUnlimitedPhaseChange(slotSpec);
                            double slotMaxDuty = slotUnlimited ? WorkbenchCalculator.MaxUnlimitedPhaseDutyPct : 100.0;
                            var sr2 = CreateFlowRow($"CbSlot_{capSlotIdx}_R2");
                            sr2.AddChild(MakeTinyBtn($"CbSDown_{capSlotIdx}", "-10%", () => mutateSlot(
                                p => { p.UptimePercent = Math.Max(0, p.UptimePercent - 10); },
                                ex => { ex.UptimePercent = Math.Max(0, ex.UptimePercent - 10); })));
                            sr2.AddChild(MakeTinyBtn($"CbSVal_{capSlotIdx}", $"{(slotUnlimited ? "倍率" : "效率")}:{slot.UptimePercent:0.#}%", () =>
                            {
                                string kindLbl = slotUnlimited ? "相变倍率" : "运行效率";
                                NumberInputDialog.Show(gameObject, $"设置配方 #{capSlotIdx + 1} {kindLbl} (%)", $"{slotSpec?.Name ?? slot.BuildingId} {kindLbl} (0-{slotMaxDuty:0}%)：", slot.UptimePercent, 0, slotMaxDuty, v => mutateSlot(
                                    p => { p.UptimePercent = v; },
                                    ex => { ex.UptimePercent = v; }));
                            }));
                            sr2.AddChild(MakeTinyBtn($"CbSUp_{capSlotIdx}", "+10%", () => mutateSlot(
                                p => { p.UptimePercent = Math.Min(slotMaxDuty, p.UptimePercent + 10); },
                                ex => { ex.UptimePercent = Math.Min(slotMaxDuty, ex.UptimePercent + 10); })));
                            card.AddChild(sr2);

                            if (slotSpec?.FuelOptions != null && slotSpec.FuelOptions.Count > 1)
                            {
                                var chosenFuel = WorkbenchCalculator.ResolveSelectedFuelOption(slotSpec, slotProxy);
                                var sfRow = CreateFlowRow($"CbSlot_{capSlotIdx}_Fuel");
                                sfRow.AddChild(new PLabel($"CbSFuelLbl_{capSlotIdx}") { Text = "<color=#94A3B8>燃料:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
                                foreach (var fo in slotSpec.FuelOptions)
                                {
                                    var capFuel = fo;
                                    bool isSel = chosenFuel != null && chosenFuel.MaterialId == capFuel.MaterialId;
                                    string flbl = !string.IsNullOrEmpty(capFuel.Label) ? capFuel.Label : catalog.GetMaterialName(capFuel.MaterialId);
                                    sfRow.AddChild(MakeTinyBtn($"CbSF_{capSlotIdx}_{capFuel.MaterialId}", isSel ? $"<color=#F59E0B>[●]{flbl}</color>" : $"<color=#94A3B8>{flbl}</color>", () => mutateSlot(
                                        p => { p.SelectedFuelId = capFuel.MaterialId; },
                                        ex => { ex.SelectedFuelId = capFuel.MaterialId; })));
                                }
                                card.AddChild(sfRow);
                            }

                            if (slotSpec?.Stages != null && slotSpec.Stages.Count > 0)
                            {
                                var activeStg = new HashSet<string>(WorkbenchCalculator.ResolveEnabledStageIds(slotSpec, slotProxy));
                                var stRow = CreateFlowRow($"CbSlot_{capSlotIdx}_Stg");
                                stRow.AddChild(new PLabel($"CbSStgLbl_{capSlotIdx}") { Text = "<color=#94A3B8>阶段:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
                                foreach (var st in slotSpec.Stages)
                                {
                                    var capStage = st;
                                    bool isOn = activeStg.Contains(capStage.Id);
                                    string lbl = !string.IsNullOrEmpty(capStage.ShortLabel) ? capStage.ShortLabel : capStage.Name;
                                    stRow.AddChild(MakeTinyBtn($"CbSS_{capSlotIdx}_{capStage.Id}", isOn ? $"<color=#4ADE80>[✓]{lbl}</color>" : $"<color=#94A3B8>[ ]{lbl}</color>", () => mutateSlot(
                                        p => { p.EnabledStages = WorkbenchCalculator.ToggleBuildingStageId(slotSpec, p, capStage.Id); },
                                        ex => { ex.EnabledStages = WorkbenchCalculator.ToggleBuildingStageId(slotSpec, slotProxy, capStage.Id); })));
                                }
                                card.AddChild(stRow);
                            }
                        }

                        var foot = CreateFlowRow("CbMultiFoot");
                        if (cbAddNextAction != null)
                            foot.AddChild(MakeTinyBtn("CbAddNext", "<color=#38BDF8>+ 添加同机配方</color>", cbAddNextAction));
                        if (cbHasSup)
                        {
                            SupportToolInfo tool = null;
                            catalog.Raw?.SupportTools?.TryGetValue(spec.SupportCategory, out tool);
                            bool stackable = tool != null && tool.Stackable && tool.MaxStacks > 1;
                            int curStacks = Math.Max(1, cap.SupportStacks);
                            string supTxt = !cap.SupportEnabled ? "U60:关 ▼" : (stackable ? $"U60:×{curStacks} ▼" : "U60:开 ▼");
                            foot.AddChild(MakeTinyBtn("SupBtn", supTxt, () =>
                            {
                                var choices = new List<SelectChoice> { new SelectChoice { Value = "0", Label = "关闭 U60 辅助加速", Description = "1.0x 原速运行" } };
                                int maxS = stackable ? tool.MaxStacks : 1;
                                double bonusPer = tool?.SpeedBonusPerUnit ?? 0.5;
                                for (int s = 1; s <= maxS; s++)
                                    choices.Add(new SelectChoice { Value = s.ToString(), Label = stackable ? $"开启 {tool.Name} ×{s} 层" : $"开启 {tool?.Name ?? "U60辅助"}", Description = $"吞吐倍率 ×{1.0 + bonusPer * s:0.##}" });
                                OptionSelectDialog.Show(gameObject, "选择 U60 辅助加速配置", choices, cap.SupportEnabled ? curStacks.ToString() : "0", ch =>
                                {
                                    int v = int.Parse(ch.Value);
                                    cap.SupportEnabled = v > 0;
                                    cap.SupportStacks = Math.Max(1, v);
                                    store.Save();
                                    RefreshAll();
                                });
                            }));
                        }
                        card.AddChild(foot);
                        card.AddTo(_leftContainer);
                        continue;
                    }

                    bool cbUnlimited = WorkbenchCalculator.IsUnlimitedPhaseChange(spec);
                    double cbMaxDuty = cbUnlimited ? WorkbenchCalculator.MaxUnlimitedPhaseDutyPct : 100.0;
                    var r2 = CreateHRow("R2");
                    r2.AddChild(new PLabel("CbDutyLbl") { Text = cbUnlimited ? "<color=#94A3B8>倍率:</color>" : "<color=#94A3B8>效率:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
                    r2.AddChild(MakeTinyBtn("DDown", "-10%", () => { cap.UptimePercent = Math.Max(0, cap.UptimePercent - 10); store.Save(); RefreshAll(); }));
                    r2.AddChild(MakeTinyBtn("DutyVal", $"{(cbUnlimited ? "倍率" : "效率")}:{cap.UptimePercent:0.#}%", () =>
                    {
                        string kindLbl = cbUnlimited ? "相变倍率" : "运行效率";
                        NumberInputDialog.Show(gameObject, $"设置{kindLbl} (%)", $"{spec?.Name ?? cap.BuildingId} {kindLbl} (0-{cbMaxDuty:0}%)：", cap.UptimePercent, 0, cbMaxDuty, v => { cap.UptimePercent = v; store.Save(); RefreshAll(); });
                    }));
                    r2.AddChild(MakeTinyBtn("DUp", "+10%", () => { cap.UptimePercent = Math.Min(cbMaxDuty, cap.UptimePercent + 10); store.Save(); RefreshAll(); }));
                    card.AddChild(r2);

                    if (spec?.FuelOptions != null && spec.FuelOptions.Count > 1)
                    {
                        var chosenFuel = WorkbenchCalculator.ResolveSelectedFuelOption(spec, cap);
                        var fuelRow = CreateFlowRow("R2F_Fuel");
                        fuelRow.AddChild(new PLabel("CbFuelLbl") { Text = "<color=#94A3B8>燃料:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
                        foreach (var fo in spec.FuelOptions)
                        {
                            var capFuel = fo;
                            bool isSelected = chosenFuel != null && chosenFuel.MaterialId == capFuel.MaterialId;
                            string flbl = !string.IsNullOrEmpty(capFuel.Label) ? capFuel.Label : catalog.GetMaterialName(capFuel.MaterialId);
                            string fTxt = isSelected ? $"<color=#F59E0B>[●]{flbl}</color>" : $"<color=#94A3B8>{flbl}</color>";
                            fuelRow.AddChild(MakeTinyBtn($"CbFuel_{capFuel.MaterialId}", fTxt, () =>
                            {
                                cap.SelectedFuelId = capFuel.MaterialId;
                                store.Save();
                                RefreshAll();
                            }));
                        }
                        card.AddChild(fuelRow);
                    }

                    if (spec?.Stages != null && spec.Stages.Count > 0)
                    {
                        var activeStageIds = new HashSet<string>(WorkbenchCalculator.ResolveEnabledStageIds(spec, cap));
                        var stRow = CreateFlowRow("R2B_Stages");
                        stRow.AddChild(new PLabel("CbStgLbl") { Text = "<color=#94A3B8>阶段:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
                        foreach (var st in spec.Stages)
                        {
                            var capStage = st;
                            bool isOn = activeStageIds.Contains(capStage.Id);
                            string lbl = !string.IsNullOrEmpty(capStage.ShortLabel) ? capStage.ShortLabel : capStage.Name;
                            string btnTxt = isOn ? $"<color=#4ADE80>[✓]{lbl}</color>" : $"<color=#94A3B8>[ ]{lbl}</color>";
                            stRow.AddChild(MakeTinyBtn($"CbStg_{capStage.Id}", btnTxt, () =>
                            {
                                cap.EnabledStages = WorkbenchCalculator.ToggleBuildingStageId(spec, cap, capStage.Id);
                                store.Save();
                                RefreshAll();
                            }));
                        }
                        card.AddChild(stRow);
                    }

                    if (spec != null && WorkbenchCalculator.IsStochasticBuilding(spec))
                    {
                        double cbFlowScale = cap.Count * (cap.UptimePercent / 100.0) * WorkbenchCalculator.GetSupportMultiplier(catalog, bldMap, cap);
                        AddStochasticCardSummary(card, catalog, spec, doc.StochasticYieldMode, timeUnit, cbFlowScale, showDemandNote: false);
                    }

                    if (cbHasSwap || cbHasSup)
                    {
                        var r3 = CreateFlowRow("R3_Cfg");
                        r3.AddChild(new PLabel("CbCfgLbl") { Text = "<color=#94A3B8>配置:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
                        if (cbHasSwap)
                        {
                            AddTwoTierRecipeSelectorButtons(
                                r3,
                                catalog,
                                cbSiblings,
                                cap.BuildingId,
                                colonySuppliedIds,
                                timeUnit,
                                spec.MachineName ?? spec.Name,
                                nextBldId =>
                                {
                                    cap.BuildingId = nextBldId;
                                    cap.EnabledStages = null;
                                    cap.SelectedFuelId = null;
                                    store.Save();
                                    RefreshAll();
                                },
                                onAddExtraRecipe: cbAddNextAction,
                                keyPrefix: "Cb_");
                        }
                        if (cbHasSup)
                        {
                            SupportToolInfo tool = null;
                            catalog.Raw?.SupportTools?.TryGetValue(spec.SupportCategory, out tool);
                            bool stackable = tool != null && tool.Stackable && tool.MaxStacks > 1;
                            int curStacks = Math.Max(1, cap.SupportStacks);
                            string supTxt = !cap.SupportEnabled ? "U60:关 ▼" : (stackable ? $"U60:×{curStacks} ▼" : "U60:开 ▼");
                            r3.AddChild(MakeTinyBtn("SupBtn", supTxt, () =>
                            {
                                var choices = new List<SelectChoice> { new SelectChoice { Value = "0", Label = "关闭 U60 辅助加速", Description = "1.0x 原速运行" } };
                                int maxS = stackable ? tool.MaxStacks : 1;
                                double bonusPer = tool?.SpeedBonusPerUnit ?? 0.5;
                                for (int s = 1; s <= maxS; s++)
                                    choices.Add(new SelectChoice { Value = s.ToString(), Label = stackable ? $"开启 {tool.Name} ×{s} 层" : $"开启 {tool?.Name ?? "U60辅助"}", Description = $"吞吐倍率 ×{1.0 + bonusPer * s:0.##}" });
                                OptionSelectDialog.Show(gameObject, "选择 U60 辅助加速配置", choices, cap.SupportEnabled ? curStacks.ToString() : "0", ch =>
                                {
                                    int v = int.Parse(ch.Value);
                                    cap.SupportEnabled = v > 0;
                                    cap.SupportStacks = Math.Max(1, v);
                                    store.Save();
                                    RefreshAll();
                                });
                            }));
                        }
                        card.AddChild(r3);
                    }
                    card.AddTo(_leftContainer);
                }
            }

            // Colony Critters, Plants & Geysers (each hidden & excluded when its toggle is OFF)
            if (doc.Ranches == null) doc.Ranches = new List<RanchEntry>();
            if (doc.Plants == null) doc.Plants = new List<PlantEntry>();
            if (doc.Geysers == null) doc.Geysers = new List<GeyserInstance>();

            if (doc.IncludeRanchesInLoop)
            {
                AddSectionHeader(_leftContainer, $"独立散养动物·与养殖页隔离 ({doc.Ranches.Count})", "+ 添加动物", () =>
                {
                    var opts = BuildCritterPickerOptions(catalog, dlcs);
                    EntityPickerDialog.Show(gameObject, "添加小动物到基地总账", opts, opt =>
                    {
                        if (catalog.Critters.TryGetValue(opt.Id, out var spec))
                        {
                            int maxStable = spec.TilesPerCritter > 0 ? Math.Max(1, (int)Math.Floor(96.0 / spec.TilesPerCritter)) : 8;
                            string matchedDietId = !string.IsNullOrEmpty(opt.MatchedDietId) &&
                                spec.Diets.Any(d => d.Id == opt.MatchedDietId)
                                ? opt.MatchedDietId
                                : (spec.Diets.FirstOrDefault()?.Id ?? "");
                            doc.Ranches.Add(new RanchEntry
                            {
                                InstanceId = $"rn-loop-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{Guid.NewGuid().ToString("N").Substring(0, 4)}",
                                CritterId = spec.Id,
                                DietId = matchedDietId,
                                Count = maxStable,
                                TameHappy = true,
                                AquaticGroomed = spec.IsAquatic,
                                PlantMode = "domestic",
                                EggMode = "hatch_meat",
                                SeaquineMilkMode = spec.Id == "seaquine" ? "sustain_milk" : null
                            });
                            doc.IncludeRanchesInLoop = true;
                            store.Save();
                            RefreshAll();
                        }
                    }, "+ 添加", BuildCritterHabitatFilters(), BuildCritterExtraFilters(), "特性");
                });

                if (doc.Ranches.Count == 0)
                {
                    AddInfoCard(_leftContainer, "暂无散养小动物", new[] { "<color=#94A3B8>可点击上方「+ 添加动物」、「扫描并导入存档」或在「2. 动植物养殖」页点「并入总账」导入（两边已隔离，互不误删）。</color>" });
                }
                else
                {
                    foreach (var r in doc.Ranches.ToList())
                    {
                        var cap = r;
                        catalog.Critters.TryGetValue(cap.CritterId, out var spec);
                        var diet = spec?.Diets.FirstOrDefault(d => d.Id == cap.DietId) ?? spec?.Diets.FirstOrDefault();
                        var card = CreateCard($"CL_Rn_{cap.InstanceId}");
                        var row = CreateHRow("R1");
                        row.AddChild(PlannerUiKit.MakeLeftLabel(
                            "Nm",
                            $"<b>{PlannerUiKit.CleanCnName(spec?.Name ?? cap.CritterId, 11)}</b> <color=#94A3B8>[{(cap.TameHappy ? "驯化" : "野生")}]</color>",
                            $"{spec?.Name ?? cap.CritterId}\n食谱：{diet?.Label ?? "-"}",
                            wrap: false));
                        row.AddChild(MakeTinyBtn("M", "-", () => { cap.Count = Math.Max(1, cap.Count - 1); store.Save(); RefreshAll(); }));
                        row.AddChild(MakeTinyBtn("C", $"{cap.Count:0.#}只", () => NumberInputDialog.Show(gameObject, "设置小动物数量", $"{spec?.Name ?? cap.CritterId} 数量：", cap.Count, 1, 999, v => { cap.Count = v; store.Save(); RefreshAll(); })));
                        row.AddChild(MakeTinyBtn("P", "+", () => { cap.Count += 1; store.Save(); RefreshAll(); }));
                        row.AddChild(MakeTinyBtn("Ed", "细调 ▼", () => ShowColonyRanchDetailDialog(catalog, cap)));
                        row.AddChild(MakeTinyBtn("D", "删", () => { doc.Ranches.Remove(cap); store.Save(); RefreshAll(); }, true));
                        card.AddChild(row);
                        if (diet != null)
                            card.AddChild(PlannerUiKit.MakeLeftLabel("Sub", $"<color=#94A3B8>食谱：{ShortLabel(diet.Label, 38)}</color>"));
                        card.AddTo(_leftContainer);
                    }
                }
            }

            if (doc.IncludePlantsInLoop)
            {
                AddSectionHeader(_leftContainer, $"独立散种植物·与养殖页隔离 ({doc.Plants.Count})", "+ 添加植物", () =>
                {
                    var opts = BuildPlantPickerOptions(catalog, dlcs);
                    EntityPickerDialog.Show(gameObject, "添加植物到基地总账", opts, opt =>
                    {
                        catalog.Plants.TryGetValue(opt.Id, out var spec);
                        doc.Plants.Add(new PlantEntry
                        {
                            InstanceId = $"pl-loop-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{Guid.NewGuid().ToString("N").Substring(0, 4)}",
                            PlantId = opt.Id,
                            Count = 4,
                            Wild = spec != null && spec.WildOnly,
                            FlowerPot = false,
                            FarmerTouch = false
                        });
                        doc.IncludePlantsInLoop = true;
                        store.Save();
                        RefreshAll();
                    }, "+ 添加", BuildPlantModeFilters(), BuildPlantExtraFilters(), "特性");
                });

                if (doc.Plants.Count == 0)
                {
                    AddInfoCard(_leftContainer, "暂无散种植物", new[] { "<color=#94A3B8>可点击上方「+ 添加植物」、「扫描并导入存档」或在「2. 动植物养殖」页点「并入总账」导入（两边已隔离，互不误删）。</color>" });
                }
                else
                {
                    foreach (var p in doc.Plants.ToList())
                    {
                        var cap = p;
                        catalog.Plants.TryGetValue(cap.PlantId, out var spec);
                        bool spacedOutOn = doc.EnabledDlcs != null && doc.EnabledDlcs.Contains("spaced_out");
                        string effMut = spec != null ? WorkbenchCalculator.NormalizePlantMutation(catalog, spec, cap.Mutation, spacedOutOn) : "original";
                        string mutSuffix = effMut != "original" ? $"·变异:{catalog.GetPlantMutation(effMut).Name}" : "";
                        string pMode = (spec != null && spec.WildOnly) || cap.Wild ? "野生" : ((cap.FlowerPot ?? false) ? "花盆白嫖" : "培育");
                        var card = CreateCard($"CL_Pl_{cap.InstanceId}");
                        var row = CreateHRow("R1");
                        row.AddChild(PlannerUiKit.MakeLeftLabel(
                            "Nm",
                            $"<b>{PlannerUiKit.CleanCnName(spec?.Name ?? cap.PlantId, 11)}</b> <color=#94A3B8>[{pMode}{mutSuffix}]</color>",
                            spec?.Name ?? cap.PlantId,
                            wrap: false));
                        row.AddChild(MakeTinyBtn("M", "-", () => { cap.Count = Math.Max(1, cap.Count - 1); store.Save(); RefreshAll(); }));
                        row.AddChild(MakeTinyBtn("C", $"{cap.Count:0.#}株", () => NumberInputDialog.Show(gameObject, "设置植物株数", $"{spec?.Name ?? cap.PlantId} 株数：", cap.Count, 1, 999, v => { cap.Count = v; store.Save(); RefreshAll(); })));
                        row.AddChild(MakeTinyBtn("P", "+", () => { cap.Count += 1; store.Save(); RefreshAll(); }));
                        row.AddChild(MakeTinyBtn("Ed", "细调 ▼", () => ShowColonyPlantDetailDialog(catalog, cap)));
                        row.AddChild(MakeTinyBtn("D", "删", () => { doc.Plants.Remove(cap); store.Save(); RefreshAll(); }, true));
                        card.AddChild(row);
                        card.AddTo(_leftContainer);
                    }
                }
            }

            if (doc.IncludeGeysersInLoop)
            {
                var visGeys = doc.Geysers.Where(g => WorkbenchCalculator.IsGeyserVisibleForSave(g, currentSaveId)).ToList();
                AddSectionHeader(_leftContainer, $"独立间歇泉·未编入模块 ({visGeys.Count})", "前往间歇泉页", () => SwitchTab(PlannerTab.Geysers));
                if (visGeys.Count > 0)
                {
                    var gLines = visGeys.Select(g =>
                    {
                        catalog.AllGeysers.TryGetValue(g.GeyserId, out var sp);
                        string nm = string.IsNullOrWhiteSpace(g.CustomLabel) ? (sp?.Name ?? g.GeyserId) : g.CustomLabel;
                        return $"• <b>{nm}</b> ×{g.Count:0.#} 座 ({g.EruptionRateGs:0.#} g/s · 调谐×{g.GeotunerCount ?? 0})";
                    }).ToArray();
                    AddInfoCard(_leftContainer, "已并入总账的独立间歇泉", gLines);
                }
            }

            // Right Panel: 2x2 Colony-Wide KPI Hero Grid + Filter Bar + Stockpile Countdown + Expandable Attribution
            // (reuses `bal` precomputed at top of RenderColonyLoopTab)
            string pColor = bal.NetPowerW >= 0 ? "#4ADE80" : "#F87171";
            string o2Color = bal.OxygenNetPerCycle >= 0 ? "#4ADE80" : "#F87171";
            string fColor = bal.FoodKcalNetPerCycle >= 0 ? "#4ADE80" : "#F87171";
            int totalPop = dupes.NormalCount + (dlcs.Contains("bionic") ? dupes.BionicCount : 0);

            PlannerUiKit.AddKpiRow(_rightContainer, "ColonyKpi1", new[]
            {
                new KpiTileData
                {
                    Label = "全基地净电力",
                    Value = $"{(bal.NetPowerW >= 0 ? "+" : "")}{bal.NetPowerW:0.#} W",
                    ValueColor = pColor,
                    Subtext = $"发电 {bal.PowerProducedW:0.#}W / 耗电 {bal.PowerConsumedW:0.#}W",
                    BgOverride = bal.NetPowerW < -1 ? PlannerUiKit.BgAlertCard : PlannerUiKit.BgKpiTile
                },
                new KpiTileData
                {
                    Label = "全基地净产热",
                    Value = $"{(bal.NetHeatKdtu >= 0 ? "+" : "")}{bal.NetHeatKdtu:0.##} kDTU/s",
                    ValueColor = bal.NetHeatKdtu > 0 ? "#FB923C" : "#38BDF8",
                    Subtext = $"折合 {bal.NetHeatKdtu / 877.6:0.##} 台满载蒸汽涡轮"
                }
            });
            PlannerUiKit.AddKpiRow(_rightContainer, "ColonyKpi2", new[]
            {
                new KpiTileData
                {
                    Label = "氧气与食物净平衡",
                    Value = $"O2 {RateFormatter.FormatRate(catalog, bal.OxygenNetPerCycle, "oxygen", timeUnit, true)}",
                    ValueColor = o2Color,
                    Subtext = $"食物 <color={fColor}><b>{RateFormatter.FormatRate(catalog, bal.FoodKcalNetPerCycle, "food_kcal", timeUnit, true)}</b></color>",
                    BgOverride = (bal.OxygenNetPerCycle < -0.01 || bal.FoodKcalNetPerCycle < -0.01) ? PlannerUiKit.BgAlertCard : PlannerUiKit.BgSuccessCard
                },
                new KpiTileData
                {
                    Label = "殖民地人口与赤字预警",
                    Value = bal.DeficitCount > 0 ? $"{bal.DeficitCount} 项物质赤字" : "0 项赤字 (闭环健康)",
                    ValueColor = bal.DeficitCount > 0 ? "#F87171" : "#4ADE80",
                    Subtext = $"人口 {totalPop} 名 · 共追踪 {bal.Rows.Count} 种物质",
                    BgOverride = bal.DeficitCount > 0 ? PlannerUiKit.BgAlertCard : PlannerUiKit.BgSuccessCard
                }
            });

            // Filter Strip (exact parity with MaterialLoopModule.tsx)
            var filtCard = PlannerUiKit.CreateToolbarCard("ColonyFilterCard");
            var fRow = CreateHRow("FR");
            foreach (var pair in new[]
            {
                ("all", "全部"),
                ("deficit", $"赤字({bal.DeficitCount})"),
                ("gas", "气体"),
                ("liquid", "液体"),
                ("solid", "固体"),
                ("special", "能量/辐射")
            })
            {
                var fk = pair.Item1;
                fRow.AddChild(MakeTinyBtn($"CF_{fk}", _colonyRowFilter == fk ? $"<color=#FACC15><b>[{pair.Item2}]</b></color>" : pair.Item2, () =>
                {
                    _colonyRowFilter = fk;
                    RefreshAll();
                }));
            }
            filtCard.AddChild(fRow);
            filtCard.AddTo(_rightContainer);

            var visibleRows = bal.Rows.Where(row =>
            {
                if (_colonyRowFilter == "all") return true;
                if (_colonyRowFilter == "deficit") return row.NetPerCycle < -0.001;
                return catalog.AllMaterials.TryGetValue(row.MaterialId, out var m) && m.State == _colonyRowFilter;
            }).ToList();

            if (bal.SapTreeFoodConsumptions != null && bal.SapTreeFoodConsumptions.Count > 0)
            {
                double totMass = bal.SapTreeFoodConsumptions.Sum(x => x.MassKgPerCycle);
                double totKcal = bal.SapTreeFoodConsumptions.Sum(x => x.KcalPerCycle);
                double totSap = bal.SapTreeFoodConsumptions.Sum(x => x.SapKgPerCycle);
                var sapLines = new List<string>
                {
                    $"合计：<b><color=#FCA5A5>-{RateFormatter.FormatRate(catalog, totMass, "bristle_berry", timeUnit)}</color></b> · <b><color=#FACC15>-{Math.Round(totKcal):N0} kcal/周期</color></b> → <b><color=#86EFAC>+{RateFormatter.FormatRate(catalog, totSap, "resin", timeUnit)} 树液</color></b>"
                };
                foreach (var sf in bal.SapTreeFoodConsumptions)
                {
                    sapLines.Add($"• <b>{sf.FoodName}</b> ({Math.Round(sf.KcalPerKg):N0} kcal/kg)：<color=#FCA5A5>-{RateFormatter.FormatRate(catalog, sf.MassKgPerCycle, "bristle_berry", timeUnit)}</color> · <color=#FACC15>-{Math.Round(sf.KcalPerCycle):N0} kcal/周期</color> → <color=#86EFAC>+{RateFormatter.FormatRate(catalog, sf.SapKgPerCycle, "resin", timeUnit)} 树液</color>");
                }
                AddInfoCard(_rightContainer, "实验体 52B 喂食消耗统计", sapLines.ToArray(), PlannerUiKit.BgSuccessCard, "#86EFAC");
            }

            if (visibleRows.Count == 0)
            {
                AddInfoCard(_rightContainer, "物质净收支表", new[] { "<color=#94A3B8>当前筛选条件下无物质收支记录。</color>" });
                return;
            }

            foreach (var row in visibleRows)
            {
                var capRow = row;
                bool isDeficit = capRow.NetPerCycle < -0.001;
                bool isBalanced = Math.Abs(capRow.NetPerCycle) <= 0.001;
                bool isExpanded = _colonyExpandedMatId == capRow.MaterialId;
                string mName = catalog.GetMaterialName(capRow.MaterialId);
                string netColor = isDeficit ? "#FCA5A5" : isBalanced ? "#94A3B8" : "#86EFAC";
                string arrow = isDeficit ? "<color=#F87171>▼</color>" : isBalanced ? "=" : "<color=#4ADE80>▲</color>";

                var rCard = PlannerUiKit.CreateCard($"CRow_{capRow.MaterialId}", isDeficit ? PlannerUiKit.BgAlertCard : (Color?)null);
                var top = CreateHRow("Top");
                top.AddChild(PlannerUiKit.MakeLeftLabel(
                    "Nm",
                    $"{arrow} <b>{ShortLabel(mName, 14)}</b>  <color={netColor}><b>{RateFormatter.FormatRate(catalog, capRow.NetPerCycle, capRow.MaterialId, timeUnit, true)}</b></color>",
                    mName,
                    wrap: false));

                if (isDeficit)
                {
                    double stock = doc.Stockpiles.TryGetValue(capRow.MaterialId, out var sv) ? sv : 0;
                    double? cyclesLeft = stock > 0 ? stock / Math.Abs(capRow.NetPerCycle) : (double?)null;
                    string stkTxt = cyclesLeft.HasValue
                        ? (cyclesLeft.Value < 20 ? $"<color=#F87171>余{cyclesLeft.Value:0.#}c</color>" : $"<color=#FACC15>余{cyclesLeft.Value:0.#}c</color>")
                        : "设库存";
                    top.AddChild(MakeTinyBtn("StkBtn", stkTxt, () =>
                    {
                        NumberInputDialog.Show(gameObject, $"设置「{mName}」初始库存", "输入当前基地库存（kg 或原生单位）：", stock, 0, 1000000000, v =>
                        {
                            doc.Stockpiles[capRow.MaterialId] = v;
                            store.Save();
                            RefreshAll();
                        });
                    }));
                }

                top.AddChild(MakeTinyBtn("DetBtn", isExpanded ? "收起 ▲" : "明细 ▼", () =>
                {
                    _colonyExpandedMatId = isExpanded ? null : capRow.MaterialId;
                    RefreshAll();
                }));
                rCard.AddChild(top);

                string subRangeHint = (capRow.HasStochasticSource && capRow.MinProducedPerCycle.HasValue && capRow.MaxProducedPerCycle.HasValue &&
                    Math.Abs(capRow.MaxProducedPerCycle.Value - capRow.MinProducedPerCycle.Value) > 0.001)
                    ? $" · 产区间 {RateFormatter.FormatRate(catalog, capRow.MinProducedPerCycle.Value, capRow.MaterialId, timeUnit)}~{RateFormatter.FormatRate(catalog, capRow.MaxProducedPerCycle.Value, capRow.MaterialId, timeUnit)}"
                    : "";
                string dualHint = RateFormatter.FormatFoodDualHint(
                    catalog,
                    capRow.MaterialId,
                    Math.Abs(capRow.NetPerCycle) > 0.001 ? capRow.NetPerCycle : capRow.ConsumedPerCycle,
                    timeUnit,
                    bal.SapTreeFoodConsumptions);
                string dualTag = !string.IsNullOrEmpty(dualHint) ? $" · {dualHint}" : "";
                rCard.AddChild(PlannerUiKit.MakeLeftLabel("Sub",
                    $"<color=#94A3B8>产出 {RateFormatter.FormatRate(catalog, capRow.ProducedPerCycle, capRow.MaterialId, timeUnit)}{subRangeHint} · 消耗 {RateFormatter.FormatRate(catalog, capRow.ConsumedPerCycle, capRow.MaterialId, timeUnit)}{dualTag}</color>"));

                if (isExpanded)
                {
                    if (capRow.Sources.Count > 0)
                    {
                        rCard.AddChild(PlannerUiKit.MakeLeftLabel("SH", $"<color=#4ADE80><b>产出源 ({capRow.Sources.Count})：</b></color>"));
                        foreach (var s in capRow.Sources)
                            rCard.AddChild(PlannerUiKit.MakeLeftLabel($"S_{s.Label}", $"  + {s.Label}：<b>{RateFormatter.FormatRate(catalog, s.AmountPerCycle, capRow.MaterialId, timeUnit)}</b>"));
                    }
                    if (capRow.Sinks.Count > 0)
                    {
                        rCard.AddChild(PlannerUiKit.MakeLeftLabel("KH", $"<color=#F87171><b>消耗源 ({capRow.Sinks.Count})：</b></color>"));
                        foreach (var s in capRow.Sinks)
                            rCard.AddChild(PlannerUiKit.MakeLeftLabel($"K_{s.Label}", $"  - {s.Label}：<b>{RateFormatter.FormatRate(catalog, s.AmountPerCycle, capRow.MaterialId, timeUnit)}</b>"));
                    }
                }
                rCard.AddTo(_rightContainer);
            }
        }

        private void AddCounterRow(PPanel card, string label, int count, string unit, Action<int> onChange, string tooltip = null)
        {
            var r = CreateHRow($"Cnt_{label}");
            r.AddChild(PlannerUiKit.MakeLeftLabel("L", label, tooltip, wrap: false));
            r.AddChild(MakeTinyBtn("M", "-", () => onChange(count - 1)));
            r.AddChild(MakeTinyBtn("V", $"{count} {unit}", () =>
            {
                NumberInputDialog.Show(gameObject, $"设置{label}", $"{label} 数量：", count, 0, 200, v => onChange((int)Math.Round(v)));
            }));
            r.AddChild(MakeTinyBtn("P", "+", () => onChange(count + 1)));
            card.AddChild(r);
        }

        // ==================== TAB 5: INTERACTIVE 2D WIKI GRAPH & MIND MAP (FULL PARITY WITH WEB) ====================
        private void RenderMindMapTab(CatalogRepository catalog, List<string> dlcs, string timeUnit)
        {
            var presets = catalog.GetActiveWikiPresets(dlcs);
            var activePreset = presets.FirstOrDefault(p => p.Id == _graphPresetId) ?? presets.FirstOrDefault();
            if (_graphExploreMode == "preset" && activePreset != null && string.IsNullOrEmpty(_graphPresetId))
                _graphPresetId = activePreset.Id;

            if (string.IsNullOrEmpty(_graphFocusNodeId))
                _graphFocusNodeId = "mat:oxygen";
            var centerInfo = MindMapCanvas.ResolveNodeInfo(catalog, dlcs, _graphFocusNodeId, true)
                ?? MindMapCanvas.ResolveNodeInfo(catalog, dlcs, "mat:oxygen", true);

            // Top Toolbar (2 compact rows)
            var bar = PlannerUiKit.CreateToolbarCard("MindMapBar");
            var row1 = CreateHRow("MMRow1");
            row1.AddChild(MakeTinyBtn("ModeEgo", _graphExploreMode == "ego" ? "<color=#FACC15><b>[中心扩散]</b></color>" : "中心扩散", () =>
            {
                _graphExploreMode = "ego";
                RefreshAll();
            }));
            row1.AddChild(MakeTinyBtn("ModePreset", _graphExploreMode == "preset" ? "<color=#FACC15><b>[主题预设/DLC]</b></color>" : "主题预设/DLC", () =>
            {
                _graphExploreMode = "preset";
                if (activePreset != null) _graphFocusNodeId = activePreset.FocusNodeId;
                RefreshAll();
            }));
            row1.AddChild(MakeTinyBtn("ModeWb", _graphExploreMode == "workbench" ? "<color=#FACC15><b>[当前模块拓扑]</b></color>" : "当前模块拓扑", () =>
            {
                _graphExploreMode = "workbench";
                RefreshAll();
            }));

            if (_graphExploreMode == "preset" && presets.Count > 0)
            {
                row1.AddChild(MakeTinyBtn("PickPreset", $"预设:{ShortLabel(activePreset?.Name ?? "选择", 14)} ▼", () =>
                {
                    var choices = presets.Select(p => new SelectChoice
                    {
                        Value = p.Id,
                        Label = p.Name,
                        Description = p.Subtitle
                    }).ToList();
                    OptionSelectDialog.Show(gameObject, "选择主题预设子图 / DLC 全路线", choices, activePreset?.Id ?? "", ch =>
                    {
                        var picked = presets.FirstOrDefault(p => p.Id == ch.Value);
                        if (picked != null)
                        {
                            _graphPresetId = picked.Id;
                            _graphFocusNodeId = picked.FocusNodeId;
                            _graphSelectedEntity = null;
                            RefreshAll();
                        }
                    });
                }));
                var shortcuts = catalog.GetActiveDlcShortcuts(dlcs);
                if (shortcuts.Count > 0)
                {
                    row1.AddChild(MakeTinyBtn("DlcRoutes", "DLC全路线 ▼", () =>
                    {
                        var choices = shortcuts.Select(s => new SelectChoice
                        {
                            Value = s.PresetId,
                            Label = s.Label,
                            Description = s.Badge
                        }).ToList();
                        OptionSelectDialog.Show(gameObject, "一键切换 DLC 全路线图", choices, activePreset?.Id ?? "", ch =>
                        {
                            var picked = presets.FirstOrDefault(p => p.Id == ch.Value);
                            if (picked != null)
                            {
                                _graphPresetId = picked.Id;
                                _graphFocusNodeId = picked.FocusNodeId;
                                _graphSelectedEntity = null;
                                RefreshAll();
                            }
                        });
                    }));
                }
            }
            else if (_graphExploreMode == "ego")
            {
                row1.AddChild(MakeTinyBtn("PickCenter", $"中心:{ShortLabel(centerInfo?.Title ?? "氧气", 12)} ▼", () =>
                {
                    var opts = BuildAllGraphNodeOptions(catalog, dlcs);
                    var kindFilters = new List<PickerCategoryFilter>
                    {
                        new PickerCategoryFilter { Key = "all", Label = "全部节点" },
                        new PickerCategoryFilter { Key = "material", Label = "物质" },
                        new PickerCategoryFilter { Key = "building", Label = "建筑" },
                        new PickerCategoryFilter { Key = "critter", Label = "动物" },
                        new PickerCategoryFilter { Key = "plant", Label = "植物" },
                        new PickerCategoryFilter { Key = "geyser", Label = "间歇泉" }
                    };
                    EntityPickerDialog.Show(gameObject, "选择关系导图中心节点（任意类型）", opts, opt =>
                    {
                        _graphHistory.Push(_graphFocusNodeId);
                        _graphFocusNodeId = opt.Id;
                        _graphSelectedEntity = null;
                        RefreshAll();
                    }, "设为中心", kindFilters);
                }));
            }

            if (_graphHistory.Count > 0 && _graphExploreMode != "workbench")
            {
                row1.AddChild(MakeTinyBtn("BackNode", "返回", () =>
                {
                    _graphFocusNodeId = _graphHistory.Pop();
                    _graphSelectedEntity = null;
                    RefreshAll();
                }));
            }

            row1.AddChild(MakeTinyBtn("ExpMmd", "复制Mermaid", () =>
            {
                GUIUtility.systemCopyBuffer = GraphExportEngine.ExportMermaid(_lastGraphNodes, _lastGraphEdges);
                SetStatus($"已复制当前关系图 Mermaid 代码到剪贴板 ({_lastGraphNodes.Count} 节点 / {_lastGraphEdges.Count} 边)。");
            }));
            row1.AddChild(MakeTinyBtn("ExpDot", "复制DOT", () =>
            {
                GUIUtility.systemCopyBuffer = GraphExportEngine.ExportDot(_lastGraphNodes, _lastGraphEdges);
                SetStatus($"已复制当前关系图 Graphviz DOT 代码到剪贴板 ({_lastGraphNodes.Count} 节点 / {_lastGraphEdges.Count} 边)。");
            }));
            bar.AddChild(row1);

            var row2 = CreateHRow("MMRow2");
            if (_graphExploreMode != "workbench")
            {
                string dirLbl = _graphDirection == "both" ? "方向:双向 ▼" : _graphDirection == "up" ? "方向:仅上游 ▼" : "方向:仅下游 ▼";
                row2.AddChild(MakeTinyBtn("DirBtn", dirLbl, () =>
                {
                    var choices = new List<SelectChoice>
                    {
                        new SelectChoice { Value = "both", Label = "双向展开 (上游 + 下游)", Description = "左侧来源，右侧去向（含相变/变异/啃食）" },
                        new SelectChoice { Value = "up", Label = "仅看上游来源", Description = "专注查看如何生产或变异得到此节点" },
                        new SelectChoice { Value = "down", Label = "仅看下游去向", Description = "专注查看全部用途、相变与演化下游" }
                    };
                    OptionSelectDialog.Show(gameObject, "选择关系导图展开方向", choices, _graphDirection, ch => { _graphDirection = ch.Value; RefreshAll(); });
                }));

                row2.AddChild(MakeTinyBtn("DepthBtn", $"深度:{_graphDepth}层 ▼", () =>
                {
                    var choices = new List<SelectChoice>
                    {
                        new SelectChoice { Value = "1", Label = "1 层 (直连节点)", Description = "仅显示直接关联节点" },
                        new SelectChoice { Value = "2", Label = "2 层 (含二级原料/产物)", Description = "展开二级物质节点，点击继续跳转" }
                    };
                    OptionSelectDialog.Show(gameObject, "选择关系导图展开深度", choices, _graphDepth.ToString(), ch => { _graphDepth = int.Parse(ch.Value); RefreshAll(); });
                }));
            }

            row2.AddChild(MakeTinyBtn("ZoomOut", "缩小-", () => _activeMindMapHandler?.SetZoom(_activeMindMapHandler.Zoom - 0.12f)));
            row2.AddChild(MakeTinyBtn("ZoomReset", "居中", () =>
            {
                _graphSavedZoom = null;
                _graphSavedPan = null;
                _activeMindMapHandler?.ResetView();
            }));
            row2.AddChild(MakeTinyBtn("ZoomIn", "放大+", () => _activeMindMapHandler?.SetZoom(_activeMindMapHandler.Zoom + 0.12f)));

            string revMatId = centerInfo != null && centerInfo.Kind == "material" ? centerInfo.EntityId : "oxygen";
            row2.AddChild(MakeTinyBtn("RevFromMap", "反向配平", () =>
            {
                ReverseBalanceDialog.Show(gameObject, catalog, dlcs, timeUnit, revMatId, 600, (res, replace) =>
                {
                    int n = ReverseBalancer.ApplyToModule(catalog, ModEntry.Store.ActiveModule, res, dlcs, replaceExisting: replace);
                    ModEntry.Store.Save();
                    SetStatus($"已将「{catalog.GetMaterialName(revMatId)}」的反向配平链（{n} 项）写入当前模块。");
                    SwitchTab(PlannerTab.Workbench);
                });
            }));

            row2.AddChild(PlannerUiKit.MakeFlexLabel(
                "Hint",
                "<color=#94A3B8>拖拽平移 · 滚轮缩放 · <color=#FACC15>黄线=相变</color> · <color=#C084FC>紫线=变异</color> · <color=#2DD4BF>青线=啃食</color></color>",
                TextAnchor.MiddleRight,
                wrap: false));
            bar.AddChild(row2);
            bar.AddTo(_fullBodyGo);

            // Main 2D Canvas Host (explicit flexible sizing + passes selectedNodeId)
            var canvasHost = new PPanel("MindMapCanvasHost")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                FlexSize = Vector2.one
            };
            canvasHost.OnRealize += go =>
            {
                var built = MindMapCanvas.BuildInto(
                    go, catalog, dlcs, timeUnit,
                    _graphExploreMode, _graphFocusNodeId, _graphDirection, _graphDepth,
                    activePreset, ModEntry.Store.ActiveModule,
                    nextNodeId =>
                    {
                        if (_graphExploreMode == "workbench") _graphExploreMode = "ego";
                        _graphHistory.Push(_graphFocusNodeId);
                        _graphFocusNodeId = nextNodeId;
                        _graphSelectedEntity = null;
                        _graphSavedZoom = null;
                        _graphSavedPan = null;
                        RefreshAll();
                    },
                    selectedNode =>
                    {
                        // Preserve current zoom & pan when highlighting/selecting a node so view never jumps!
                        if (_activeMindMapHandler != null)
                        {
                            _graphSavedZoom = _activeMindMapHandler.Zoom;
                            if (_activeMindMapHandler.ContentRoot != null)
                                _graphSavedPan = _activeMindMapHandler.ContentRoot.anchoredPosition;
                        }
                        _graphSelectedEntity = selectedNode;
                        RefreshAll();
                    },
                    _graphSelectedEntity?.FullNodeId,
                    _graphSavedZoom,
                    _graphSavedPan);
                _activeMindMapHandler = built.Handler;
                _lastGraphNodes = built.ExportNodes;
                _lastGraphEdges = built.ExportEdges;
            };
            canvasHost.AddTo(_fullBodyGo);

            // Bottom Inspector Strip
            var foot = PlannerUiKit.CreateToolbarCard("MindMapFooter");
            var fRow = CreateHRow("FR");
            if (_graphSelectedEntity != null)
            {
                fRow.AddChild(PlannerUiKit.MakeLeftLabel("SelTxt", $"<b><color=#FACC15>已选：</color></b>{_graphSelectedEntity.DetailText}"));
                if (!string.IsNullOrEmpty(_graphSelectedEntity.FullNodeId) && _graphSelectedEntity.FullNodeId != _graphFocusNodeId)
                {
                    fRow.AddChild(MakeTinyBtn("FocusSel", "设为中心", () =>
                    {
                        if (_graphExploreMode == "workbench") _graphExploreMode = "ego";
                        _graphHistory.Push(_graphFocusNodeId);
                        _graphFocusNodeId = _graphSelectedEntity.FullNodeId;
                        _graphSelectedEntity = null;
                        _graphSavedZoom = null;
                        _graphSavedPan = null;
                        RefreshAll();
                    }));
                }
                if (_graphSelectedEntity.Kind != "material")
                {
                    fRow.AddChild(MakeTinyBtn("AddSelToMod", "+加入当前模块", () =>
                    {
                        AddEntityToActiveModule(catalog, dlcs, _graphSelectedEntity.Kind, _graphSelectedEntity.EntityId, _graphSelectedEntity.DietId);
                    }));
                }
                fRow.AddChild(MakeTinyBtn("ClrSel", "清除高亮", () =>
                {
                    if (_activeMindMapHandler != null)
                    {
                        _graphSavedZoom = _activeMindMapHandler.Zoom;
                        if (_activeMindMapHandler.ContentRoot != null)
                            _graphSavedPan = _activeMindMapHandler.ContentRoot.anchoredPosition;
                    }
                    _graphSelectedEntity = null;
                    RefreshAll();
                }));
            }
            else if (_graphExploreMode == "preset" && activePreset != null)
            {
                fRow.AddChild(PlannerUiKit.MakeLeftLabel("PreDesc", $"<b><color=#38BDF8>{activePreset.Name}</color></b> · <color=#CBD5E1>{ShortLabel(activePreset.Description, 95)}</color>"));
            }
            else if (centerInfo != null)
            {
                fRow.AddChild(PlannerUiKit.MakeLeftLabel("CenterDetail", $"<b>中心节点：</b>{centerInfo.DetailText}  <color=#94A3B8>（单击任意节点高亮上下游路线与流量 · 再次点击设为中心）</color>"));
            }
            foot.AddChild(fRow);
            foot.AddTo(_fullBodyGo);
        }

        private void ShowColonyRanchDetailDialog(CatalogRepository catalog, RanchEntry cap)
        {
            var store = ModEntry.Store;
            catalog.Critters.TryGetValue(cap.CritterId, out var spec);
            string nm = spec?.Name ?? cap.CritterId;
            var diet = spec?.Diets.FirstOrDefault(d => d.Id == cap.DietId) ?? spec?.Diets.FirstOrDefault();
            var actions = new List<SelectChoice>
            {
                new SelectChoice { Value = "toggle_tame", Label = $"切换驯化/野生（当前：{(cap.TameHappy ? "驯化" : "野生")}）", Description = "仅修改本总账条目，不影响养殖设计页" }
            };
            if (spec != null && spec.Diets.Count > 1)
                actions.Add(new SelectChoice { Value = "diet", Label = $"切换食谱（当前：{ShortLabel(diet?.Label ?? "-", 18)}）", Description = "选择小动物在总账中采用的食谱" });
            if (spec != null && spec.IsAquatic && cap.TameHappy)
                actions.Add(new SelectChoice { Value = "toggle_aq", Label = $"切换水生照料（当前：{(cap.AquaticGroomed ? "已照料" : "未照料")}）", Description = "控制水生小动物的照料状态" });
            if (spec != null && spec.EggsPerCycleHappy > 0)
                actions.Add(new SelectChoice { Value = "egg", Label = $"修改多余蛋处理（当前：{EggModeLabel(cap.EggMode)}）", Description = "孵肉或煎蛋模式" });
            if (spec != null && spec.Id == "seaquine")
                actions.Add(new SelectChoice { Value = "milk", Label = $"修改海马挤奶模式（当前：{SeaquineMilkLabel(cap.SeaquineMilkMode)}）", Description = "续种挤奶 / 全挤奶 / 仅产蛋" });

            OptionSelectDialog.Show(gameObject, $"原位细调总账动物：{nm}", actions, "", ch =>
            {
                if (ch.Value == "toggle_tame")
                {
                    cap.TameHappy = !cap.TameHappy;
                    store.Save();
                    RefreshAll();
                }
                else if (ch.Value == "toggle_aq")
                {
                    cap.AquaticGroomed = !cap.AquaticGroomed;
                    store.Save();
                    RefreshAll();
                }
                else if (ch.Value == "diet" && spec != null)
                {
                    var dChoices = spec.Diets.Select(d => new SelectChoice { Value = d.Id, Label = ShortLabel(d.Label, 28), Description = d.Label }).ToList();
                    OptionSelectDialog.Show(gameObject, $"选择「{nm}」食谱", dChoices, cap.DietId, dc =>
                    {
                        cap.DietId = dc.Value;
                        store.Save();
                        RefreshAll();
                    });
                }
                else if (ch.Value == "egg")
                {
                    var lifecycle = WorkbenchCalculator.GetCritterLifecycle(catalog, cap.CritterId);
                    var eChoices = new List<SelectChoice>();
                    if (lifecycle.CanDrown)
                        eChoices.Add(new SelectChoice { Value = "hatch_drown", Label = "孵肉 (水淹室)", Description = "多余蛋孵化后水淹取肉" });
                    eChoices.Add(new SelectChoice { Value = "hatch_starve", Label = "孵肉 (饿死房)", Description = "多余蛋孵化后饿死取肉" });
                    eChoices.Add(new SelectChoice { Value = "bin_heat_omelette", Label = "存储箱加热煎蛋", Description = "受热变煎蛋" });
                    eChoices.Add(new SelectChoice { Value = "crack_grill_omelette", Label = "敲蛋器 + 烤炉煎蛋", Description = "敲蛋烹饪煎蛋" });
                    OptionSelectDialog.Show(gameObject, $"选择「{nm}」蛋处理方式", eChoices, cap.EggMode ?? "hatch_drown", ec =>
                    {
                        cap.EggMode = ec.Value;
                        store.Save();
                        RefreshAll();
                    });
                }
                else if (ch.Value == "milk")
                {
                    var mChoices = new List<SelectChoice>
                    {
                        new SelectChoice { Value = "sustain_milk", Label = "续种挤奶 (推荐)", Description = "保留续种产蛋，其余挤卵浆" },
                        new SelectChoice { Value = "full_milk", Label = "全挤奶 (零产蛋)", Description = "100% 挤卵浆" },
                        new SelectChoice { Value = "none", Label = "仅产蛋 (不挤奶)", Description = "全部产蛋" }
                    };
                    OptionSelectDialog.Show(gameObject, "选择海马挤奶策略", mChoices, cap.SeaquineMilkMode ?? "sustain_milk", mc =>
                    {
                        cap.SeaquineMilkMode = mc.Value;
                        store.Save();
                        RefreshAll();
                    });
                }
            });
        }

        private void ShowColonyPlantDetailDialog(CatalogRepository catalog, PlantEntry cap)
        {
            var store = ModEntry.Store;
            catalog.Plants.TryGetValue(cap.PlantId, out var spec);
            string nm = spec?.Name ?? cap.PlantId;
            bool wildOnly = spec != null && spec.WildOnly;
            bool canPot = spec != null && WorkbenchCalculator.CanPlantUseFlowerPot(catalog, spec);
            string curMode = wildOnly || cap.Wild ? "野生" : ((cap.FlowerPot ?? false) ? "花盆白嫖" : "培育");
            var actions = new List<SelectChoice>();
            if (!wildOnly)
            {
                actions.Add(new SelectChoice { Value = "mode_dom", Label = $"设为人工培育（当前：{curMode}）", Description = "100% 生长速率，正常施肥灌溉" });
                if (canPot)
                    actions.Add(new SelectChoice { Value = "mode_pot", Label = "设为花盆白嫖（100% 速率 · 免固肥）", Description = "纯固体肥料作物专用，免固体施肥" });
                actions.Add(new SelectChoice { Value = "mode_wild", Label = "设为野生种植（25% 速率 · 零消耗）", Description = "树鼠自然砖种植，零消耗" });
            }
            actions.Add(new SelectChoice { Value = "boost", Label = $"小动物照料增益（当前：{PlantBoostLabel(cap.CritterBoost)}）", Description = "甜素虫/拟态虫/蚜虫照料加速" });
            if (!wildOnly && !cap.Wild)
                actions.Add(new SelectChoice { Value = "ft", Label = $"切换微肥加速（当前：{((cap.FarmerTouch ?? false) ? "开" : "关")}）", Description = "农民的关怀 +100% 生长速度" });
            bool spacedOutOn = store.Document?.EnabledDlcs != null && store.Document.EnabledDlcs.Contains("spaced_out");
            if (spacedOutOn && spec != null && WorkbenchCalculator.CanPlantMutate(spec))
            {
                string effMut = WorkbenchCalculator.NormalizePlantMutation(catalog, spec, cap.Mutation, true);
                string curMutLbl = effMut == "original" ? "普通 (无变异)" : $"变异·{catalog.GetPlantMutation(effMut).Name}";
                actions.Add(new SelectChoice { Value = "mutation", Label = $"切换植物品系 / 变异（当前：{curMutLbl}）", Description = "眼冒金星 10 种官方辐射变异" });
            }

            OptionSelectDialog.Show(gameObject, $"原位细调总账植物：{nm}", actions, "", ch =>
            {
                if (ch.Value == "mode_dom")
                {
                    cap.Wild = false;
                    cap.FlowerPot = false;
                    store.Save();
                    RefreshAll();
                }
                else if (ch.Value == "mode_pot")
                {
                    cap.Wild = false;
                    cap.FlowerPot = true;
                    store.Save();
                    RefreshAll();
                }
                else if (ch.Value == "mode_wild")
                {
                    cap.Wild = true;
                    cap.FlowerPot = false;
                    cap.FarmerTouch = false;
                    store.Save();
                    RefreshAll();
                }
                else if (ch.Value == "ft")
                {
                    cap.FarmerTouch = !(cap.FarmerTouch ?? false);
                    store.Save();
                    RefreshAll();
                }
                else if (ch.Value == "mutation")
                {
                    string curMut = WorkbenchCalculator.NormalizePlantMutation(catalog, spec, cap.Mutation, true);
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
                    OptionSelectDialog.Show(gameObject, $"选择「{nm}」品系 / 变异", mChoices, curMut, mc =>
                    {
                        cap.Mutation = mc.Value == "original" ? null : mc.Value;
                        store.Save();
                        RefreshAll();
                    });
                }
                else if (ch.Value == "boost")
                {
                    var bChoices = new List<SelectChoice>
                    {
                        new SelectChoice { Value = "", Label = "无小动物增益 (+0%)", Description = "" },
                        new SelectChoice { Value = "sweetle", Label = "甜素虫照料 (+5%)", Description = "" },
                        new SelectChoice { Value = "mimika", Label = "拟态虫照料 (+25%)", Description = "" },
                        new SelectChoice { Value = "grubgrub", Label = "蚜虫磨蹭 (+50%)", Description = "" }
                    };
                    OptionSelectDialog.Show(gameObject, "选择植物小动物照料增益", bChoices, cap.CritterBoost ?? "", bc =>
                    {
                        cap.CritterBoost = string.IsNullOrEmpty(bc.Value) ? null : bc.Value;
                        store.Save();
                        RefreshAll();
                    });
                }
            });
        }

        private static List<PickerOption> BuildAllGraphNodeOptions(CatalogRepository catalog, List<string> dlcs)
        {
            var list = new List<PickerOption>();
            foreach (var m in catalog.GetActiveMaterials(dlcs))
                list.Add(new PickerOption { Id = $"mat:{m.Id}", Title = $"[物质] {m.Name}", Subtitle = $"{m.EnName} · {StateCnLabel(m.State)}", Category = "material", Dlc = m.Dlc ?? "base", SearchText = $"{m.Name} {m.EnName} {m.Id} {m.Category} {m.Note}" });
            foreach (var b in catalog.GetActiveBuildings(dlcs))
                list.Add(new PickerOption { Id = $"bld:{b.Id}", Title = $"[建筑] {b.Name}", Subtitle = $"{b.EnName} · {b.PowerW}W", Category = "building", Dlc = b.Dlc ?? "base", SearchText = BuildBuildingSearchText(catalog, b) });
            foreach (var c in catalog.GetActiveCritters(dlcs))
                list.Add(new PickerOption { Id = $"crt:{c.Id}", Title = $"[动物] {c.Name}", Subtitle = $"{c.EnName} · {c.TilesPerCritter}格/只", Category = "critter", Dlc = c.Dlc ?? "base", SearchText = BuildCritterSearchText(catalog, c) });
            foreach (var p in catalog.GetActivePlants(dlcs))
                list.Add(new PickerOption { Id = $"plt:{p.Id}", Title = $"[植物] {p.Name}", Subtitle = p.EnName, Category = "plant", Dlc = p.Dlc ?? "base", SearchText = BuildPlantSearchText(catalog, p) });
            foreach (var g in catalog.GetActiveGeysers(dlcs))
                list.Add(new PickerOption { Id = $"gey:{g.Id}", Title = $"[泉] {g.Name}", Subtitle = $"{g.OutputTempC}°C · {g.DefaultEruptionRateGs}g/s", Category = "geyser", Dlc = g.Dlc ?? "base", SearchText = BuildGeyserSearchText(catalog, g) });
            return list;
        }

        // ==================== TAB 6: ENCYCLOPEDIA & DATA AUDIT CENTER (FULL PARITY WITH WEB) ====================
        private void RenderEncyclopediaTab(CatalogRepository catalog, List<string> dlcs, string timeUnit)
        {
            const int pageSize = 12;
            bool irEnabled = catalog.IsIndustrialRevEnabled(dlcs);

            var filterCard = PlannerUiKit.CreateToolbarCard("EncyFilter");

            // Row 1: 6 Sub-Tabs (matching MaterialReferenceModule.tsx)
            var catRow = CreateHRow("CatRow");
            AddEncyCatBtn(catRow, "building", "建筑配方");
            AddEncyCatBtn(catRow, "critter", "小动物");
            AddEncyCatBtn(catRow, "plant", "植物");
            AddEncyCatBtn(catRow, "geyser", "间歇泉");
            AddEncyCatBtn(catRow, "material", "物质相变");
            AddEncyCatBtn(catRow, "audit", "一致性自检");
            filterCard.AddChild(catRow);

            if (_encyCategory == "audit")
            {
                filterCard.AddTo(_leftContainer);
                RenderDataAuditSubTab(catalog, dlcs);
                return;
            }

            // Row 2: Contextual sub-filters + IR Mod filters + Cultivation filter
            var subRow = CreateHRow("SubFilterRow");
            if (_encyCategory == "material")
            {
                AddStateFilterBtn(subRow, "all", "全部");
                AddStateFilterBtn(subRow, "solid", "固体");
                AddStateFilterBtn(subRow, "liquid", "液体");
                AddStateFilterBtn(subRow, "gas", "气体");
                AddStateFilterBtn(subRow, "special", "特殊");
                if (irEnabled)
                {
                    subRow.AddChild(MakeTinyBtn("MatIrOnly", _encyModFilter == "ir_only" ? "<color=#FACC15><b>[仅工业革命]</b></color>" : "仅工业革命", () =>
                    {
                        _encyModFilter = _encyModFilter == "ir_only" ? "all" : "ir_only";
                        _encyPage = 0;
                        RefreshAll(resetScroll: true);
                    }));
                }
            }
            else if (_encyCategory == "building")
            {
                subRow.AddChild(MakeTinyBtn("BldCatBtn", $"分类:{BuildBuildingCategoryFilters().FirstOrDefault(x => x.Key == _encySubFilter)?.Label ?? "全部"} ▼", () =>
                {
                    var choices = BuildBuildingCategoryFilters().Select(x => new SelectChoice { Value = x.Key, Label = x.Label, Description = "" }).ToList();
                    OptionSelectDialog.Show(gameObject, "筛选建筑分类", choices, _encySubFilter, ch => { _encySubFilter = ch.Value; _encyPage = 0; RefreshAll(resetScroll: true); });
                }));
                if (irEnabled)
                {
                    string modLbl = _encyModFilter == "ir_only" ? "工业革命:新增 ▼" : _encyModFilter == "ir_overridden" ? "工业革命:改写 ▼" : "工业革命:全部 ▼";
                    subRow.AddChild(MakeTinyBtn("IrModFilt", modLbl, () =>
                    {
                        var choices = new List<SelectChoice>
                        {
                            new SelectChoice { Value = "all", Label = "全部建筑", Description = "包含原版、DLC 与工业革命" },
                            new SelectChoice { Value = "ir_only", Label = "仅工业革命新增建筑", Description = "只看 Ronivan's Legacy 新增机器" },
                            new SelectChoice { Value = "ir_overridden", Label = "仅被工业革命改写的原版建筑", Description = "查看配方/功耗被工业革命覆写的原版建筑" }
                        };
                        OptionSelectDialog.Show(gameObject, "工业革命模组筛选", choices, _encyModFilter, ch => { _encyModFilter = ch.Value; _encyPage = 0; RefreshAll(resetScroll: true); });
                    }));
                    subRow.AddChild(MakeTinyBtn("IrSubMod", $"子模块:{(_encySubmoduleFilter == "all" ? "全部" : ShortLabel(_encySubmoduleFilter, 5))} ▼", () =>
                    {
                        var choices = new List<SelectChoice> { new SelectChoice { Value = "all", Label = "全部 8 个子模块", Description = "" } };
                        foreach (var sm in catalog.IrSubmodules)
                            choices.Add(new SelectChoice { Value = sm, Label = sm, Description = "工业革命工程子模块" });
                        OptionSelectDialog.Show(gameObject, "筛选工业革命子模块", choices, _encySubmoduleFilter, ch => { _encySubmoduleFilter = ch.Value; _encyPage = 0; RefreshAll(resetScroll: true); });
                    }));
                }
            }
            else if (_encyCategory == "critter")
            {
                AddSubFilterBtn(subRow, "all", "全部");
                AddSubFilterBtn(subRow, "land", "陆生");
                AddSubFilterBtn(subRow, "aquatic", "水生");
                AddCultFilterDropdown(subRow);
            }
            else if (_encyCategory == "geyser")
            {
                AddSubFilterBtn(subRow, "all", "全部");
                AddSubFilterBtn(subRow, "water", "水源");
                AddSubFilterBtn(subRow, "gas", "气体");
                AddSubFilterBtn(subRow, "metal_volcano", "金属火山");
                AddSubFilterBtn(subRow, "volcano_oil", "油/硫/岩浆");
            }
            else
            {
                AddSubFilterBtn(subRow, "all", "全部");
                AddSubFilterBtn(subRow, "pot", "支持花盆");
                AddSubFilterBtn(subRow, "wild_only", "仅野生");
                AddCultFilterDropdown(subRow);
            }
            filterCard.AddChild(subRow);

            // Row 3: DLC + Sort + Search + Compare Bar
            var sortRow = CreateHRow("SortRow");
            sortRow.AddChild(MakeTinyBtn("EncyDlcBtn", $"DLC:{(_encyDlcFilter == "all" ? "全部" : EntityPickerDialog.GetDlcShortLabel(_encyDlcFilter))} ▼", () =>
            {
                var dlcChoices = new List<SelectChoice>
                {
                    new SelectChoice { Value = "all", Label = "全部 DLC / Mod", Description = "不按 DLC 过滤" },
                    new SelectChoice { Value = "base", Label = "本体 (Base)", Description = "" },
                    new SelectChoice { Value = "spaced_out", Label = "眼冒金星 (SO)", Description = "" },
                    new SelectChoice { Value = "frosty", Label = "寒霜行星 (Frosty)", Description = "" },
                    new SelectChoice { Value = "bionic", Label = "仿生增幅 (Bionic)", Description = "" },
                    new SelectChoice { Value = "prehistoric", Label = "史前行星 (Prehistoric)", Description = "" },
                    new SelectChoice { Value = "aquatic", Label = "水生生态 (Aquatic/U60)", Description = "" },
                    new SelectChoice { Value = "industrial_rev", Label = "工业革命 (IR Mod)", Description = "" }
                };
                OptionSelectDialog.Show(gameObject, "按所属 DLC / Mod 筛选百科", dlcChoices, _encyDlcFilter, ch => { _encyDlcFilter = ch.Value; _encyPage = 0; RefreshAll(resetScroll: true); });
            }));
            sortRow.AddChild(MakeTinyBtn("SortKeyBtn", $"排序:{EncySortLabel(_encySortKey)} ▼", () =>
            {
                var choices = GetSortKeysForCategory(_encyCategory).Select(k => new SelectChoice { Value = k, Label = EncySortLabel(k), Description = "" }).ToList();
                OptionSelectDialog.Show(gameObject, "选择百科排序字段", choices, _encySortKey, ch => { _encySortKey = ch.Value; _encyPage = 0; RefreshAll(resetScroll: true); });
            }));
            sortRow.AddChild(MakeTinyBtn("SortDirBtn", _encySortAsc ? "升序↑" : "降序↓", () => { _encySortAsc = !_encySortAsc; _encyPage = 0; RefreshAll(resetScroll: true); }));
            filterCard.AddChild(sortRow);

            // Row 4: Full-width dark-themed search bar (Enter triggers immediate search)
            var searchRow = CreateHRow("SearchRow");
            searchRow.AddChild(new PLabel("SLbl") { Text = "<color=#94A3B8>搜索:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            searchRow.AddChild(PlannerUiKit.CreateDarkInput("SBox", _encyQuery, 160, (_, txt) =>
            {
                string next = txt ?? "";
                bool changed = !string.Equals(next, _encyQuery, StringComparison.Ordinal);
                _encyQuery = next;
                _encyPage = 0;
                if (changed && (Input.GetKeyDown(KeyCode.Return) || Input.GetKeyDown(KeyCode.KeypadEnter)))
                    RefreshAll(resetScroll: true);
            }, PTextField.FieldType.Text, flexRight: true));
            searchRow.AddChild(MakeTinyBtn("GoSearch", "搜索", () => RefreshAll(resetScroll: true)));
            if (!string.IsNullOrEmpty(_encyQuery))
                searchRow.AddChild(MakeTinyBtn("ClrSearch", "清空", () => { _encyQuery = ""; _encyPage = 0; RefreshAll(resetScroll: true); }, true));
            filterCard.AddChild(searchRow);

            // Compare Strip (2~4 items side-by-side comparison, parity with MaterialReferenceModule.tsx)
            var cmpList = GetCompareList(_encyCategory);
            if (cmpList.Count > 0)
            {
                var cmpRow = CreateHRow("CmpRow");
                cmpRow.AddChild(PlannerUiKit.MakeLeftLabel(
                    "CmpLbl",
                    $"<color=#38BDF8><b>横向对比已选 ({cmpList.Count}/4)</b></color>",
                    wrap: false));
                cmpRow.AddChild(MakeTinyBtn("OpenCmp", "打开并排对比", () => ShowCompareModal(catalog, dlcs, _encyCategory, cmpList)));
                cmpRow.AddChild(MakeTinyBtn("ClrCmp", "清空对比", () => { cmpList.Clear(); RefreshAll(); }, true));
                filterCard.AddChild(cmpRow);
            }

            filterCard.AddTo(_leftContainer);

            var items = BuildSortedEncyList(catalog, dlcs);
            int totalPages = Math.Max(1, (int)Math.Ceiling(items.Count / (double)pageSize));
            if (_encyPage >= totalPages) _encyPage = totalPages - 1;
            if (_encyPage < 0) _encyPage = 0;

            if (items.Count == 0)
            {
                AddInfoCard(_leftContainer, "无匹配条目", new[] { "<color=#94A3B8>请调整筛选条件或搜索关键词。</color>" });
            }
            else
            {
                int start = _encyPage * pageSize;
                int end = Math.Min(items.Count, start + pageSize);
                for (int i = start; i < end; i++)
                {
                    var opt = items[i];
                    bool isSelected = opt.Id == _encySelectedId;
                    bool inCmp = cmpList.Contains(opt.Id);
                    var card = PlannerUiKit.CreateCard($"Enc_{i}", isSelected ? PlannerUiKit.BgRowActive : (Color?)null);
                    var r = CreateHRow("R");
                    r.AddChild(PlannerUiKit.MakeLeftLabel(
                        "T",
                        isSelected ? $"<color=#FACC15><b>{opt.Title}</b></color>" : $"<b>{opt.Title}</b>",
                        opt.Title,
                        wrap: false));
                    r.AddChild(MakeTinyBtn("Cmp", inCmp ? "<color=#FACC15>已选</color>" : "+对比", () =>
                    {
                        if (inCmp) cmpList.Remove(opt.Id);
                        else if (cmpList.Count < 4) cmpList.Add(opt.Id);
                        else SetStatus("横向对比最多同时选择 4 项，请先移除或清空。");
                        RefreshAll();
                    }));
                    r.AddChild(MakeTinyBtn("Inspect", "详情", () => { _encySelectedId = opt.Id; RefreshAll(); }));
                    card.AddChild(r);
                    if (!string.IsNullOrEmpty(opt.Subtitle))
                    {
                        card.AddChild(PlannerUiKit.MakeLeftLabel("S", $"<color=#94A3B8>{opt.Subtitle}</color>"));
                    }
                    card.AddTo(_leftContainer);
                }
            }

            var pg = CreateHRow("EncyPage");
            pg.AddChild(MakeTinyBtn("PFirst", "首页", () => { if (_encyPage != 0) { _encyPage = 0; RefreshAll(resetScroll: true); } }));
            pg.AddChild(MakeTinyBtn("PPrev", "上一页", () => { if (_encyPage > 0) { _encyPage--; RefreshAll(resetScroll: true); } }));
            pg.AddChild(PlannerUiKit.MakeFlexLabel(
                "PLbl",
                $"第 <b>{_encyPage + 1}/{totalPages}</b> 页 ({items.Count}条)",
                TextAnchor.MiddleCenter,
                wrap: false));
            pg.AddChild(MakeTinyBtn("PNext", "下一页", () => { if (_encyPage + 1 < totalPages) { _encyPage++; RefreshAll(resetScroll: true); } }));
            pg.AddChild(MakeTinyBtn("PLast", "末页", () => { if (_encyPage != totalPages - 1) { _encyPage = totalPages - 1; RefreshAll(resetScroll: true); } }));
            pg.AddTo(_leftContainer);

            RenderEncyclopediaDetail(catalog, dlcs, timeUnit);
        }

        private void RenderDataAuditSubTab(CatalogRepository catalog, List<string> dlcs)
        {
            const int pageSize = 14;
            var report = DataAuditEngine.RunFullDataAudit(catalog, dlcs);

            // Left: Filters + Findings list
            var fCard = PlannerUiKit.CreateToolbarCard("AuditFilterCard");
            var r1 = CreateHRow("AR1");
            foreach (var pair in new[] { ("all", "全部域"), ("buildings", "建筑"), ("critters", "动物"), ("plants", "植物"), ("geysers", "间歇泉"), ("recipes_modules", "食谱/模块") })
            {
                var dk = pair.Item1;
                r1.AddChild(MakeTinyBtn($"AD_{dk}", _encyAuditDomain == dk ? $"<color=#FACC15><b>[{pair.Item2}]</b></color>" : pair.Item2, () => { _encyAuditDomain = dk; _encyPage = 0; RefreshAll(resetScroll: true); }));
            }
            fCard.AddChild(r1);

            var sevBtns = new List<PButton>();
            foreach (var pair in new[] { ("all", "全部状态"), ("issues", "仅警告/错误"), ("error", $"错误({report.ErrorCount})"), ("warn", $"警告({report.WarnCount})"), ("info", $"说明({report.InfoCount})"), ("pass", $"通过({report.PassCount})") })
            {
                var sk = pair.Item1;
                sevBtns.Add(MakeTinyBtn($"AS_{sk}", _encyAuditSeverity == sk ? $"<color=#FACC15><b>[{pair.Item2}]</b></color>" : pair.Item2, () => { _encyAuditSeverity = sk; _encyPage = 0; RefreshAll(resetScroll: true); }));
            }
            PlannerUiKit.AddWrappedButtonRows(fCard, "AR2", null, sevBtns, maxPerRow: 3);

            var r3 = CreateHRow("AR3");
            r3.AddChild(PlannerUiKit.CreateDarkInput("AuditSearch", _encyQuery, 150, (_, txt) =>
            {
                string next = txt ?? "";
                bool changed = !string.Equals(next, _encyQuery, StringComparison.Ordinal);
                _encyQuery = next;
                _encyPage = 0;
                if (changed && (Input.GetKeyDown(KeyCode.Return) || Input.GetKeyDown(KeyCode.KeypadEnter)))
                    RefreshAll(resetScroll: true);
            }, PTextField.FieldType.Text, flexRight: true));
            r3.AddChild(MakeTinyBtn("AuditGo", "筛选", () => RefreshAll(resetScroll: true)));
            fCard.AddChild(r3);
            fCard.AddTo(_leftContainer);

            var q = (_encyQuery ?? "").Trim();
            var filtered = report.Domains
                .Where(d => _encyAuditDomain == "all" || d.Domain == _encyAuditDomain)
                .SelectMany(d => d.Findings)
                .Where(f =>
                {
                    if (_encyAuditSeverity == "issues") { if (f.Severity != "error" && f.Severity != "warn") return false; }
                    else if (_encyAuditSeverity != "all" && f.Severity != _encyAuditSeverity) return false;
                    if (string.IsNullOrEmpty(q)) return true;
                    return $"{f.EntityName} {f.EntityId} {f.Rule} {f.Detail}".IndexOf(q, StringComparison.OrdinalIgnoreCase) >= 0;
                })
                .ToList();

            int totalPages = Math.Max(1, (int)Math.Ceiling(filtered.Count / (double)pageSize));
            if (_encyPage >= totalPages) _encyPage = totalPages - 1;
            if (_encyPage < 0) _encyPage = 0;

            int start = _encyPage * pageSize;
            int end = Math.Min(filtered.Count, start + pageSize);
            for (int i = start; i < end; i++)
            {
                var f = filtered[i];
                string sevColor = f.Severity == "error" ? "#F87171" : f.Severity == "warn" ? "#FACC15" : f.Severity == "info" ? "#38BDF8" : "#4ADE80";
                string sevTag = f.Severity == "error" ? "[错误]" : f.Severity == "warn" ? "[警告]" : f.Severity == "info" ? "[说明]" : "[通过]";
                Color? cardTint = f.Severity == "error" ? PlannerUiKit.BgAlertCard : f.Severity == "warn" ? PlannerUiKit.BgWarnCard : (Color?)null;
                var c = PlannerUiKit.CreateCard($"AF_{i}", cardTint);
                c.AddChild(PlannerUiKit.MakeLeftLabel("T", $"<color={sevColor}><b>{sevTag}</b></color> <b>{ShortLabel(f.EntityName, 22)}</b> · {f.Rule}"));
                c.AddChild(PlannerUiKit.MakeLeftLabel("D", $"<color=#94A3B8>{f.Detail}</color>"));
                c.AddTo(_leftContainer);
            }

            var pg = CreateHRow("AuditPage");
            pg.AddChild(MakeTinyBtn("AP1", "首页", () => { _encyPage = 0; RefreshAll(resetScroll: true); }));
            pg.AddChild(MakeTinyBtn("APP", "上一页", () => { if (_encyPage > 0) { _encyPage--; RefreshAll(resetScroll: true); } }));
            pg.AddChild(PlannerUiKit.MakeFlexLabel(
                "APL",
                $"第 <b>{_encyPage + 1}/{totalPages}</b> 页 ({filtered.Count}条)",
                TextAnchor.MiddleCenter,
                wrap: false));
            pg.AddChild(MakeTinyBtn("APN", "下一页", () => { if (_encyPage + 1 < totalPages) { _encyPage++; RefreshAll(resetScroll: true); } }));
            pg.AddChild(MakeTinyBtn("APLast", "末页", () => { _encyPage = totalPages - 1; RefreshAll(resetScroll: true); }));
            pg.AddTo(_leftContainer);

            // Right: 4-Tile Audit KPI Row + Per-Domain Breakdown
            PlannerUiKit.AddKpiRow(_rightContainer, "AuditKpi", new[]
            {
                new KpiTileData { Label = "校验通过", Value = $"{report.PassCount}", ValueColor = "#4ADE80", Subtext = $"共 {report.TotalChecks} 项校验", BgOverride = PlannerUiKit.BgSuccessCard },
                new KpiTileData { Label = "机制说明", Value = $"{report.InfoCount}", ValueColor = "#38BDF8", Subtext = $"覆盖 {report.TotalEntities} 实体" },
                new KpiTileData { Label = "警告", Value = $"{report.WarnCount}", ValueColor = "#FACC15", Subtext = report.WarnCount > 0 ? "建议排查" : "无告警", BgOverride = report.WarnCount > 0 ? PlannerUiKit.BgWarnCard : PlannerUiKit.BgKpiTile },
                new KpiTileData { Label = "错误", Value = $"{report.ErrorCount}", ValueColor = "#F87171", Subtext = report.ErrorCount > 0 ? "需修复" : "0 异常", BgOverride = report.ErrorCount > 0 ? PlannerUiKit.BgAlertCard : PlannerUiKit.BgKpiTile }
            });

            AddInfoCard(_rightContainer, "自检健康结论", new[]
            {
                report.ErrorCount == 0 && report.WarnCount == 0
                    ? "<color=#4ADE80><b>全部校验健康通过！无引用缺失、无数值越界、无异常质量守恒偏差。</b></color>"
                    : "<color=#FACC15>存在需要关注的告警或错误，请在左侧切换「仅警告/错误」查看明细。</color>"
            }, report.ErrorCount == 0 && report.WarnCount == 0 ? PlannerUiKit.BgSuccessCard : PlannerUiKit.BgWarnCard);

            var domLines = report.Domains.Select(d =>
                $"• <b>{d.Label}</b> ({d.TotalEntities} 实体)：<color=#4ADE80>通过 {d.PassCount}</color> / <color=#38BDF8>说明 {d.InfoCount}</color> / <color=#FACC15>警告 {d.WarnCount}</color> / <color=#F87171>错误 {d.ErrorCount}</color>").ToArray();
            AddInfoCard(_rightContainer, "五大领域分项自检报告", domLines);
        }

        private List<string> GetCompareList(string category)
        {
            if (!_encyCompareIds.TryGetValue(category, out var list))
            {
                list = new List<string>();
                _encyCompareIds[category] = list;
            }
            return list;
        }

        private void ShowCompareModal(CatalogRepository catalog, List<string> dlcs, string cat, List<string> ids)
        {
            var lines = new List<string>();
            if (cat == "building")
            {
                var map = catalog.GetActiveBuildingMap(dlcs);
                foreach (var id in ids)
                {
                    if (!map.TryGetValue(id, out var b)) continue;
                    lines.Add($"<b><color=#38BDF8>[建筑] {b.Name}</color></b> ({b.EnName} · {EntityPickerDialog.GetDlcShortLabel(b.Dlc)})");
                    lines.Add($"  电力：{(b.PowerW < 0 ? $"发电 +{Math.Abs(b.PowerW)}W" : $"耗电 {b.PowerW}W")} · 产热：{b.HeatKdtu:0.##} kDTU/s · U60辅助：{(string.IsNullOrEmpty(b.SupportCategory) ? "无" : b.SupportCategory)}");
                    lines.Add($"  输入：{(b.Inputs.Count == 0 ? "无" : string.Join("，", b.Inputs.Select(i => $"{catalog.GetMaterialName(i.MaterialId)} {i.AmountPerCycle:0.##}")))}");
                    lines.Add($"  输出：{(b.Outputs.Count == 0 ? "无" : string.Join("，", b.Outputs.Select(o => $"{catalog.GetMaterialName(o.MaterialId)} {o.AmountPerCycle:0.##}")))}");
                    if (!string.IsNullOrEmpty(b.VanillaOverrideSummary))
                        lines.Add($"  <color=#C084FC>工业革命改写：{b.VanillaOverrideSummary}</color>");
                }
            }
            else if (cat == "critter")
            {
                foreach (var id in ids)
                {
                    if (!catalog.Critters.TryGetValue(id, out var c)) continue;
                    EntityEnvSpec env = null; catalog.Raw.CritterEnvSpecs?.TryGetValue(c.Id, out env);
                    string eggStr = c.EggsPerCycleHappy > 0 ? $"满幸 {1.0 / c.EggsPerCycleHappy:0.#}c / 野 {1.0 / c.EggsPerCycleWild:0.#}c" : "不产蛋";
                    lines.Add($"<b><color=#FACC15>[动物] {c.Name}</color></b> ({(c.IsAquatic ? "水生" : "陆生")} · {EntityPickerDialog.GetDlcShortLabel(c.Dlc)})");
                    lines.Add($"  空间：{c.TilesPerCritter}格/只 · 产蛋：{eggStr} · 肉：{c.MeatKgPerDeath}kg {catalog.GetMaterialName(c.MeatType ?? "meat")}");
                    if (env != null) lines.Add($"  环境：{env.MinTempC:0.#}~{env.MaxTempC:0.#}°C · 介质：{env.Medium}");
                    lines.Add($"  主食谱：{c.Diets.FirstOrDefault()?.Label ?? "—"}");
                }
            }
            else if (cat == "plant")
            {
                foreach (var id in ids)
                {
                    if (!catalog.Plants.TryGetValue(id, out var p)) continue;
                    EntityEnvSpec env = null; catalog.Raw.PlantEnvSpecs?.TryGetValue(p.Id, out env);
                    lines.Add($"<b><color=#4ADE80>[植物] {p.Name}</color></b> ({EntityPickerDialog.GetDlcShortLabel(p.Dlc)})");
                    if (env != null) lines.Add($"  温度：{env.MinTempC:0.#}~{env.MaxTempC:0.#}°C · 介质：{env.Medium} · 占格：{env.TileOrSpace} · 口径：{CultLabel(env.CultivationType)}");
                    lines.Add($"  施肥：{(p.WildOnly ? "仅野生零肥" : string.Join("，", p.Inputs.Select(i => $"{catalog.GetMaterialName(i.MaterialId)} {i.AmountPerCycle:0.##}")))}");
                    lines.Add($"  产出：{string.Join("，", p.Outputs.Select(o => $"{catalog.GetMaterialName(o.MaterialId)} {o.AmountPerCycle:0.##}"))}");
                }
            }
            else if (cat == "geyser")
            {
                foreach (var id in ids)
                {
                    if (!catalog.AllGeysers.TryGetValue(id, out var g)) continue;
                    var m = ColonyBalanceCalculator.ComputeGeyserMetrics(catalog, catalog.CreateDefaultGeyserInstance(g.Id));
                    lines.Add($"<b><color=#FB923C>[间歇泉] {g.Name}</color></b> ({g.OutputTempC}°C · {EntityPickerDialog.GetDlcShortLabel(g.Dlc)})");
                    if (m != null)
                        lines.Add($"  产物：{catalog.GetMaterialName(g.OutputMaterialId)} · 全周期均速：{m.OverallAvgGs:0.#} g/s ({m.OverallKgPerCycle:0.#} kg/c) · 调谐耗材：{catalog.GetMaterialName(m.GeotunerMaterialId)}");
                }
            }
            else
            {
                foreach (var id in ids)
                {
                    if (!catalog.AllMaterials.TryGetValue(id, out var m)) continue;
                    lines.Add($"<b><color=#38BDF8>[物质] {m.Name}</color></b> [{StateCnLabel(m.State)}] ({EntityPickerDialog.GetDlcShortLabel(m.Dlc)})");
                    lines.Add($"  SHC <b>{m.Shc:0.###}</b> · TC <b>{m.Tc:0.####}</b> · 凝固：{(m.FreezeTemp.HasValue ? $"{m.FreezeTemp.Value:0.#}°C" : "—")} · 沸点：{(m.BoilTemp.HasValue ? $"{m.BoilTemp.Value:0.#}°C" : "—")}");
                }
            }
            InfoModalDialog.Show(gameObject, $"横向并排对比 ({ids.Count} 项)", lines);
        }

        private void AddCultFilterDropdown(PPanel row)
        {
            row.AddChild(MakeTinyBtn("CultBtn", $"口径:{CultLabel(_encyCultFilter)} ▼", () =>
            {
                var choices = new List<SelectChoice>
                {
                    new SelectChoice { Value = "all", Label = "全部培育口径", Description = "" },
                    new SelectChoice { Value = "domestic", Label = "常规培育/驯化", Description = "" },
                    new SelectChoice { Value = "wild_only", Label = "仅野生采集", Description = "" },
                    new SelectChoice { Value = "predator", Label = "捕食性", Description = "" },
                    new SelectChoice { Value = "symbiotic", Label = "共生关系", Description = "" }
                };
                OptionSelectDialog.Show(gameObject, "按培育/生态口径筛选", choices, _encyCultFilter, ch => { _encyCultFilter = ch.Value; _encyPage = 0; RefreshAll(resetScroll: true); });
            }));
        }

        private static string CultLabel(string c)
        {
            switch (c)
            {
                case "domestic": return "常规培育";
                case "wild_only": return "仅野生";
                case "predator": return "捕食";
                case "symbiotic": return "共生";
                default: return "全部";
            }
        }

        private void AddEncyCatBtn(PPanel row, string cat, string label)
        {
            row.AddChild(MakeTinyBtn($"EC_{cat}", _encyCategory == cat ? $"<color=#FACC15><b>[{label}]</b></color>" : label, () =>
            {
                _encyCategory = cat;
                _encyPage = 0;
                _encySelectedId = null;
                _encySubFilter = "all";
                _encyCultFilter = "all";
                _encyModFilter = "all";
                _encySubmoduleFilter = "all";
                _encySortKey = GetSortKeysForCategory(cat)[0];
                _encySortAsc = _encySortKey == "name";
                RefreshAll(resetScroll: true);
            }));
        }

        private void AddStateFilterBtn(PPanel row, string state, string label)
        {
            row.AddChild(MakeTinyBtn($"ES_{state}", _encyStateFilter == state ? $"<color=#FACC15><b>[{label}]</b></color>" : label, () => { _encyStateFilter = state; _encyPage = 0; RefreshAll(resetScroll: true); }));
        }

        private void AddSubFilterBtn(PPanel row, string key, string label)
        {
            row.AddChild(MakeTinyBtn($"EF_{key}", _encySubFilter == key ? $"<color=#FACC15><b>[{label}]</b></color>" : label, () => { _encySubFilter = key; _encyPage = 0; RefreshAll(resetScroll: true); }));
        }

        private static string[] GetSortKeysForCategory(string cat)
        {
            switch (cat)
            {
                case "material": return new[] { "shc", "tc", "freeze", "boil", "name" };
                case "building": return new[] { "name", "power", "heat" };
                case "critter": return new[] { "name", "egg", "tiles" };
                case "plant": return new[] { "name", "minTemp", "maxTemp" };
                case "geyser": return new[] { "rate", "temp", "name" };
                default: return new[] { "name" };
            }
        }

        private static string EncySortLabel(string key)
        {
            switch (key)
            {
                case "shc": return "比热容SHC";
                case "tc": return "导热率TC";
                case "freeze": return "凝固/熔点";
                case "boil": return "沸点/气化";
                case "power": return "电力W";
                case "heat": return "产热kDTU";
                case "tiles": return "占地格数";
                case "egg": return "产蛋率";
                case "minTemp": return "最低温";
                case "maxTemp": return "最高温";
                case "rate": return "全周期均速";
                case "temp": return "输出温度";
                default: return "名称";
            }
        }

        private static bool MatchesEncyQuery(string haystack, string query)
        {
            if (string.IsNullOrWhiteSpace(query)) return true;
            if (string.IsNullOrEmpty(haystack)) return false;
            var tokens = query.Split(new[] { ' ', '\t', ',', '，' }, StringSplitOptions.RemoveEmptyEntries);
            foreach (var tok in tokens)
            {
                if (haystack.IndexOf(tok, StringComparison.OrdinalIgnoreCase) < 0)
                    return false;
            }
            return true;
        }

        private List<PickerOption> BuildSortedEncyList(CatalogRepository catalog, List<string> dlcs)
        {
            var q = (_encyQuery ?? "").Trim();
            bool irEnabled = catalog.IsIndustrialRevEnabled(dlcs);

            if (_encyCategory == "material")
            {
                IEnumerable<MaterialItem> src = catalog.GetActiveMaterials(dlcs);
                if (_encyDlcFilter != "all") src = src.Where(m => string.Equals(m.Dlc, _encyDlcFilter, StringComparison.OrdinalIgnoreCase));
                if (_encyStateFilter != "all") src = src.Where(m => string.Equals(m.State, _encyStateFilter, StringComparison.OrdinalIgnoreCase));
                if (irEnabled && _encyModFilter == "ir_only") src = src.Where(m => m.Dlc == "industrial_rev");
                if (!string.IsNullOrEmpty(q)) src = src.Where(m => MatchesEncyQuery($"{m.Name} {m.EnName} {m.Id} {m.Category} {m.Note} {m.HazardNote}", q));

                switch (_encySortKey)
                {
                    case "shc": src = _encySortAsc ? src.OrderBy(m => m.Shc) : src.OrderByDescending(m => m.Shc); break;
                    case "tc": src = _encySortAsc ? src.OrderBy(m => m.Tc) : src.OrderByDescending(m => m.Tc); break;
                    case "freeze": src = _encySortAsc ? src.OrderBy(m => m.FreezeTemp ?? double.MaxValue) : src.OrderByDescending(m => m.FreezeTemp ?? double.MinValue); break;
                    case "boil": src = _encySortAsc ? src.OrderBy(m => m.BoilTemp ?? double.MaxValue) : src.OrderByDescending(m => m.BoilTemp ?? double.MinValue); break;
                    default: src = _encySortAsc ? src.OrderBy(m => m.Name) : src.OrderByDescending(m => m.Name); break;
                }

                return src.Select(m =>
                {
                    string stHex = StateColorHex(m.State);
                    string fStr = m.FreezeTemp.HasValue ? $"熔:{m.FreezeTemp.Value:0.#}°C" : "";
                    string bStr = m.BoilTemp.HasValue ? $"沸:{m.BoilTemp.Value:0.#}°C" : "";
                    return new PickerOption
                    {
                        Id = m.Id,
                        Title = $"{ShortLabel(m.Name, 14)} <color={stHex}>[{StateCnLabel(m.State)}]</color>",
                        Subtitle = $"SHC {m.Shc:0.##} · TC {m.Tc:0.###}  {fStr} {bStr}".Trim()
                    };
                }).ToList();
            }

            if (_encyCategory == "building")
            {
                IEnumerable<BuildingRecipe> src = catalog.GetActiveBuildings(dlcs);
                if (_encyDlcFilter != "all") src = src.Where(b => string.Equals(b.Dlc, _encyDlcFilter, StringComparison.OrdinalIgnoreCase));
                if (_encySubFilter != "all") src = src.Where(b => string.Equals(b.Category, _encySubFilter, StringComparison.OrdinalIgnoreCase));
                if (irEnabled)
                {
                    if (_encyModFilter == "ir_only") src = src.Where(b => b.Dlc == "industrial_rev");
                    else if (_encyModFilter == "ir_overridden") src = src.Where(b => !string.IsNullOrEmpty(b.VanillaOverrideSummary));
                    if (_encySubmoduleFilter != "all") src = src.Where(b => b.ModSubmodule == _encySubmoduleFilter);
                }
                if (!string.IsNullOrEmpty(q)) src = src.Where(b => MatchesEncyQuery($"{BuildBuildingSearchText(catalog, b)} {b.ModSubmodule} {b.VanillaOverrideSummary}", q));

                switch (_encySortKey)
                {
                    case "power": src = _encySortAsc ? src.OrderBy(b => b.PowerW) : src.OrderByDescending(b => b.PowerW); break;
                    case "heat": src = _encySortAsc ? src.OrderBy(b => b.HeatKdtu) : src.OrderByDescending(b => b.HeatKdtu); break;
                    default: src = _encySortAsc ? src.OrderBy(b => b.Name) : src.OrderByDescending(b => b.Name); break;
                }

                return src.Select(b => new PickerOption
                {
                    Id = b.Id,
                    Title = ShortLabel(b.Name, 20) + (!string.IsNullOrEmpty(b.VanillaOverrideSummary) ? " <color=#C084FC>[改写]</color>" : ""),
                    Subtitle = $"{(b.PowerW < 0 ? $"发电+{Math.Abs(b.PowerW)}W" : $"耗电{b.PowerW}W")} · 产热{b.HeatKdtu:0.#} kDTU/s"
                }).ToList();
            }

            if (_encyCategory == "critter")
            {
                IEnumerable<CritterSpec> src = catalog.GetActiveCritters(dlcs);
                if (_encyDlcFilter != "all") src = src.Where(c => string.Equals(c.Dlc, _encyDlcFilter, StringComparison.OrdinalIgnoreCase));
                if (_encySubFilter == "aquatic") src = src.Where(c => c.IsAquatic);
                else if (_encySubFilter == "land") src = src.Where(c => !c.IsAquatic);
                if (_encyCultFilter != "all")
                    src = src.Where(c => catalog.Raw.CritterEnvSpecs != null && catalog.Raw.CritterEnvSpecs.TryGetValue(c.Id, out var ev) && ev.CultivationType == _encyCultFilter);
                if (!string.IsNullOrEmpty(q)) src = src.Where(c => MatchesEncyQuery(BuildCritterSearchText(catalog, c), q));

                switch (_encySortKey)
                {
                    case "tiles": src = _encySortAsc ? src.OrderBy(c => c.TilesPerCritter) : src.OrderByDescending(c => c.TilesPerCritter); break;
                    case "egg": src = _encySortAsc ? src.OrderBy(c => c.EggsPerCycleHappy) : src.OrderByDescending(c => c.EggsPerCycleHappy); break;
                    default: src = _encySortAsc ? src.OrderBy(c => c.Name) : src.OrderByDescending(c => c.Name); break;
                }

                return src.Select(c => new PickerOption
                {
                    Id = c.Id,
                    Title = $"{ShortLabel(c.Name, 16)} [{(c.IsAquatic ? "水生" : "陆生")}]",
                    Subtitle = $"占地 {c.TilesPerCritter}格 · 产蛋 {c.EggsPerCycleHappy:0.##}/c · 肉 {c.MeatKgPerDeath}kg"
                }).ToList();
            }

            if (_encyCategory == "plant")
            {
                IEnumerable<PlantSpec> src = catalog.GetActivePlants(dlcs);
                if (_encyDlcFilter != "all") src = src.Where(p => string.Equals(p.Dlc, _encyDlcFilter, StringComparison.OrdinalIgnoreCase));
                if (_encySubFilter == "pot") src = src.Where(p => WorkbenchCalculator.CanPlantUseFlowerPot(catalog, p));
                else if (_encySubFilter == "wild_only") src = src.Where(p => p.WildOnly);
                if (_encyCultFilter != "all")
                    src = src.Where(p => catalog.Raw.PlantEnvSpecs != null && catalog.Raw.PlantEnvSpecs.TryGetValue(p.Id, out var ev) && ev.CultivationType == _encyCultFilter);
                if (!string.IsNullOrEmpty(q)) src = src.Where(p => MatchesEncyQuery(BuildPlantSearchText(catalog, p), q));

                double GetMinT(PlantSpec p) => catalog.Raw.PlantEnvSpecs != null && catalog.Raw.PlantEnvSpecs.TryGetValue(p.Id, out var e) ? e.MinTempC : 0;
                double GetMaxT(PlantSpec p) => catalog.Raw.PlantEnvSpecs != null && catalog.Raw.PlantEnvSpecs.TryGetValue(p.Id, out var e) ? e.MaxTempC : 0;

                switch (_encySortKey)
                {
                    case "minTemp": src = _encySortAsc ? src.OrderBy(GetMinT) : src.OrderByDescending(GetMinT); break;
                    case "maxTemp": src = _encySortAsc ? src.OrderBy(GetMaxT) : src.OrderByDescending(GetMaxT); break;
                    default: src = _encySortAsc ? src.OrderBy(p => p.Name) : src.OrderByDescending(p => p.Name); break;
                }

                return src.Select(p =>
                {
                    string tStr = catalog.Raw.PlantEnvSpecs != null && catalog.Raw.PlantEnvSpecs.TryGetValue(p.Id, out var e) ? $"{e.MinTempC:0.#}~{e.MaxTempC:0.#}°C" : "";
                    string mode = p.WildOnly ? "仅野生" : (WorkbenchCalculator.CanPlantUseFlowerPot(catalog, p) ? "支持花盆" : "常规培育");
                    return new PickerOption { Id = p.Id, Title = ShortLabel(p.Name, 18), Subtitle = $"{mode} · {tStr}" };
                }).ToList();
            }

            {
                IEnumerable<GeyserSpec> src = catalog.GetActiveGeysers(dlcs);
                if (_encyDlcFilter != "all") src = src.Where(g => string.Equals(g.Dlc, _encyDlcFilter, StringComparison.OrdinalIgnoreCase));
                if (_encySubFilter != "all") src = src.Where(g => string.Equals(g.Category, _encySubFilter, StringComparison.OrdinalIgnoreCase));
                if (!string.IsNullOrEmpty(q)) src = src.Where(g => MatchesEncyQuery(BuildGeyserSearchText(catalog, g), q));

                double AvgGs(GeyserSpec g)
                {
                    double erDuty = g.DefaultEruptionPeriodSec > 0 ? g.DefaultEruptionDurationSec / g.DefaultEruptionPeriodSec : 0;
                    double actDuty = g.DefaultTotalPeriodCycles > 0 ? g.DefaultActiveCycles / g.DefaultTotalPeriodCycles : 0;
                    return g.DefaultEruptionRateGs * erDuty * actDuty;
                }

                switch (_encySortKey)
                {
                    case "temp": src = _encySortAsc ? src.OrderBy(g => g.OutputTempC) : src.OrderByDescending(g => g.OutputTempC); break;
                    case "rate": src = _encySortAsc ? src.OrderBy(AvgGs) : src.OrderByDescending(AvgGs); break;
                    default: src = _encySortAsc ? src.OrderBy(g => g.Name) : src.OrderByDescending(g => g.Name); break;
                }

                return src.Select(g => new PickerOption { Id = g.Id, Title = ShortLabel(g.Name, 18), Subtitle = $"{g.OutputTempC}°C · 全周期均速 {AvgGs(g):0.#} g/s" }).ToList();
            }
        }

        private void RenderEncyclopediaDetail(CatalogRepository catalog, List<string> dlcs, string timeUnit)
        {
            if (string.IsNullOrEmpty(_encySelectedId))
            {
                AddInfoCard(_rightContainer, "百科详情与横向对比", new[]
                {
                    "<color=#CBD5E1>请在左侧点击任意条目的「详情」查看完整物性、环境参数、相变链路与工程配方。</color>",
                    "<color=#94A3B8>提示：点击「+对比」可勾选 2~4 项同类条目进行横向并排对比。</color>"
                });
                return;
            }

            if (_encyCategory == "material" && catalog.AllMaterials.TryGetValue(_encySelectedId, out var mat))
            {
                string dlcCn = EntityPickerDialog.GetDlcShortLabel(mat.Dlc);
                var hdrCard = CreateCard("EncyMatHdr");
                hdrCard.AddChild(PlannerUiKit.MakeLeftLabel("T", $"<b><color=#38BDF8>{mat.Name}</color></b> <color=#94A3B8>({mat.EnName})</color>"));
                hdrCard.AddChild(PlannerUiKit.MakeLeftLabel("Meta",
                    $"物态：<color={StateColorHex(mat.State)}><b>{StateCnLabel(mat.State)}</b></color> · 分类：{mat.Category} · 来源：{dlcCn}" +
                    (!string.IsNullOrEmpty(mat.ModSubmodule) ? $" · 子模块：{mat.ModSubmodule}" : "")));
                var btnRow = CreateHRow("MatActs");
                btnRow.AddChild(MakeTinyBtn("OpenGraph", "在关系导图中查看", () =>
                {
                    _graphExploreMode = "ego";
                    _graphFocusNodeId = $"mat:{mat.Id}";
                    _graphSelectedEntity = null;
                    SwitchTab(PlannerTab.WikiGraph);
                }));
                btnRow.AddChild(MakeTinyBtn("RevMat", "反向配平此物质", () =>
                {
                    ReverseBalanceDialog.Show(gameObject, catalog, dlcs, timeUnit, mat.Id, 600, (res, replace) =>
                    {
                        int n = ReverseBalancer.ApplyToModule(catalog, ModEntry.Store.ActiveModule, res, dlcs, replaceExisting: replace);
                        ModEntry.Store.Save();
                        SetStatus($"已将「{mat.Name}」的反向配平链（{n} 项）写入当前模块。");
                        SwitchTab(PlannerTab.Workbench);
                    });
                }));
                hdrCard.AddChild(btnRow);
                hdrCard.AddTo(_rightContainer);

                PlannerUiKit.AddKpiRow(_rightContainer, "MatKpi", new[]
                {
                    new KpiTileData { Label = "比热容 (SHC)", Value = $"{mat.Shc:0.###}", ValueColor = "#FACC15", Subtext = "DTU/(g·°C) 储热能力" },
                    new KpiTileData { Label = "导热率 (TC)", Value = $"{mat.Tc:0.####}", ValueColor = "#4ADE80", Subtext = "DTU/(m·s·°C) 传热效率" }
                });

                if (mat.FreezeTemp.HasValue || mat.BoilTemp.HasValue)
                {
                    var phaseLines = new List<string>();
                    if (mat.FreezeTemp.HasValue)
                    {
                        string fProd = string.IsNullOrEmpty(mat.FreezeProduct) ? "无相变产物" : catalog.GetMaterialName(mat.FreezeProduct);
                        phaseLines.Add($"• 凝固 / 熔点：<b><color=#38BDF8>{mat.FreezeTemp.Value:0.##} °C</color></b>  →  <b>{fProd}</b>");
                    }
                    if (mat.BoilTemp.HasValue)
                    {
                        string bProd = string.IsNullOrEmpty(mat.BoilProduct) ? "无相变产物" : catalog.GetMaterialName(mat.BoilProduct);
                        phaseLines.Add($"• 沸点 / 气化：<b><color=#FB923C>{mat.BoilTemp.Value:0.##} °C</color></b>  →  <b>{bProd}</b>");
                    }
                    AddInfoCard(_rightContainer, "相变温度与产物", phaseLines.ToArray());
                }

                if (!string.IsNullOrEmpty(mat.HazardNote))
                    AddInfoCard(_rightContainer, "安全与工程警告", new[] { $"<color=#FCA5A5>{mat.HazardNote}</color>" }, PlannerUiKit.BgAlertCard, "#F87171");
                if (!string.IsNullOrEmpty(mat.Note))
                    AddInfoCard(_rightContainer, "物性与工艺说明", new[] { $"<color=#CBD5E1>{mat.Note}</color>" });
            }
            else if (_encyCategory == "building" && catalog.GetActiveBuildingMap(dlcs).TryGetValue(_encySelectedId, out var b))
            {
                string dlcCn = EntityPickerDialog.GetDlcShortLabel(b.Dlc);
                string catCn = PlannerUiKit.BuildingCategoryCn(b.Category);
                var hdrCard = CreateCard("EncyBldHdr");
                hdrCard.AddChild(PlannerUiKit.MakeLeftLabel("T", $"<b><color=#38BDF8>{b.Name}</color></b> <color=#94A3B8>({b.EnName})</color>"));
                hdrCard.AddChild(PlannerUiKit.MakeLeftLabel("Meta",
                    $"分类：{catCn} · 来源：{dlcCn} · 默认效率：{b.DefaultUptime * 100:0}%" +
                    (!string.IsNullOrEmpty(b.ModSubmodule) ? $" · 子模块：{b.ModSubmodule}" : "")));
                var br = CreateHRow("BA");
                br.AddChild(MakeTinyBtn("AddB", "+加入当前模块", () => AddEntityToActiveModule(catalog, dlcs, "building", b.Id, null)));
                br.AddChild(MakeTinyBtn("GraphB", "关系导图查看", () => { _graphExploreMode = "ego"; _graphFocusNodeId = $"bld:{b.Id}"; _graphSelectedEntity = null; SwitchTab(PlannerTab.WikiGraph); }));
                hdrCard.AddChild(br);
                hdrCard.AddTo(_rightContainer);

                PlannerUiKit.AddKpiRow(_rightContainer, "BldKpi", new[]
                {
                    new KpiTileData
                    {
                        Label = b.PowerW < 0 ? "额定发电" : "额定功耗",
                        Value = b.PowerW < 0 ? $"+{Math.Abs(b.PowerW)} W" : $"{b.PowerW} W",
                        ValueColor = b.PowerW < 0 ? "#4ADE80" : (b.PowerW > 0 ? "#FCA5A5" : "#94A3B8"),
                        Subtext = string.IsNullOrEmpty(b.SupportCategory) ? "无 U60 辅助加速" : $"支持 U60 辅助 ({b.SupportCategory})"
                    },
                    new KpiTileData
                    {
                        Label = "额定产热",
                        Value = $"{(b.HeatKdtu >= 0 ? "+" : "")}{b.HeatKdtu:0.##} kDTU/s",
                        ValueColor = b.HeatKdtu > 0 ? "#FB923C" : "#38BDF8",
                        Subtext = $"默认运行效率 {b.DefaultUptime * 100:0}%"
                    }
                });

                var ioLines = new List<string>();
                if (b.Inputs != null && b.Inputs.Count > 0)
                    ioLines.Add("<color=#FCA5A5>▼ 输入：</color>" + string.Join("，", b.Inputs.Select(i => $"{catalog.GetMaterialName(i.MaterialId)} {RateFormatter.FormatRate(catalog, i.AmountPerCycle, i.MaterialId, timeUnit)}")));
                if (b.Outputs != null && b.Outputs.Count > 0)
                    ioLines.Add("<color=#86EFAC>▲ 输出：</color>" + string.Join("，", b.Outputs.Select(o => $"{catalog.GetMaterialName(o.MaterialId)} {RateFormatter.FormatRate(catalog, o.AmountPerCycle, o.MaterialId, timeUnit)}")));
                if (b.Construction != null && b.Construction.Count > 0)
                    ioLines.Add("<color=#CBD5E1>• 建材：</color>" + string.Join("，", b.Construction.Select(c => $"{catalog.GetMaterialName(c.MaterialId)} {RateFormatter.FormatMassShort(c.AmountKg)}")));
                if (ioLines.Count > 0)
                    AddInfoCard(_rightContainer, "配方收支与建材", ioLines.ToArray());

                if (!string.IsNullOrEmpty(b.VanillaOverrideSummary))
                    AddInfoCard(_rightContainer, "工业革命原版改写说明", new[] { $"<color=#E9D5FF>{b.VanillaOverrideSummary}</color>" });
                if (!string.IsNullOrEmpty(b.U60Highlight) || !string.IsNullOrEmpty(b.Note))
                {
                    var nLines = new List<string>();
                    if (!string.IsNullOrEmpty(b.U60Highlight)) nLines.Add($"<color=#38BDF8>U60 特性：{b.U60Highlight}</color>");
                    if (!string.IsNullOrEmpty(b.Note)) nLines.Add($"<color=#CBD5E1>{b.Note}</color>");
                    AddInfoCard(_rightContainer, "机制与使用说明", nLines.ToArray());
                }
            }
            else if (_encyCategory == "critter" && catalog.Critters.TryGetValue(_encySelectedId, out var c))
            {
                var lc = WorkbenchCalculator.GetCritterLifecycle(catalog, c.Id);
                EntityEnvSpec env = null;
                catalog.Raw.CritterEnvSpecs?.TryGetValue(c.Id, out env);
                string dlcCn = EntityPickerDialog.GetDlcShortLabel(c.Dlc);

                var hdrCard = CreateCard("EncyCrtHdr");
                hdrCard.AddChild(PlannerUiKit.MakeLeftLabel("T", $"<b><color=#FACC15>{c.Name}</color></b> <color=#94A3B8>({c.EnName})</color>"));
                hdrCard.AddChild(PlannerUiKit.MakeLeftLabel("Meta", $"栖息：{(c.IsAquatic ? "水生" : "陆生")} · 来源：{dlcCn} · {(lc.CanDrown ? "可水淹取肉" : "不可淹死（需饿死/加热）")}"));
                var br = CreateHRow("CA");
                br.AddChild(MakeTinyBtn("AddC", "+加入当前模块", () => AddEntityToActiveModule(catalog, dlcs, "critter", c.Id, c.Diets.FirstOrDefault()?.Id)));
                br.AddChild(MakeTinyBtn("GraphC", "关系导图查看", () => { _graphExploreMode = "ego"; _graphFocusNodeId = $"crt:{c.Id}"; _graphSelectedEntity = null; SwitchTab(PlannerTab.WikiGraph); }));
                hdrCard.AddChild(br);
                hdrCard.AddTo(_rightContainer);

                PlannerUiKit.AddKpiRow(_rightContainer, "CrtKpi", new[]
                {
                    new KpiTileData { Label = "畜舍占地与产蛋", Value = $"{c.TilesPerCritter} 格/只", ValueColor = "#FACC15", Subtext = c.EggsPerCycleHappy > 0 ? $"满幸产蛋 {c.EggsPerCycleHappy:0.##} 枚/周期" : "不产蛋" },
                    new KpiTileData { Label = "生命周期与产肉", Value = $"寿命 {lc.LifespanCycles:0}c / 孵 {lc.IncubationCycles:0}c", ValueColor = "#4ADE80", Subtext = $"死亡产 {c.MeatKgPerDeath:0.#} kg {catalog.GetMaterialName(c.MeatType ?? "meat")}" }
                });

                if (env != null)
                {
                    var envLines = new List<string>
                    {
                        $"• 舒适温度：<b>{env.MinTempC:0.#} ~ {env.MaxTempC:0.#} °C</b> · 介质：{env.Medium} · 培育口径：{CultLabel(env.CultivationType)}"
                    };
                    if (!string.IsNullOrEmpty(env.SpecialNote))
                        envLines.Add($"<color=#CBD5E1>• 生态说明：{env.SpecialNote}</color>");
                    AddInfoCard(_rightContainer, "生存环境要求", envLines.ToArray());
                }

                if (c.Diets != null && c.Diets.Count > 0)
                    AddInfoCard(_rightContainer, $"可选食谱 ({c.Diets.Count})", c.Diets.Select(d => $"• {d.Label}").ToArray());
            }
            else if (_encyCategory == "plant" && catalog.Plants.TryGetValue(_encySelectedId, out var p))
            {
                EntityEnvSpec env = null;
                catalog.Raw.PlantEnvSpecs?.TryGetValue(p.Id, out env);
                string dlcCn = EntityPickerDialog.GetDlcShortLabel(p.Dlc);
                string pMode = p.WildOnly ? "仅限野生" : (WorkbenchCalculator.CanPlantUseFlowerPot(catalog, p) ? "支持花盆白嫖" : "需培育/灌溉");

                var hdrCard = CreateCard("EncyPltHdr");
                hdrCard.AddChild(PlannerUiKit.MakeLeftLabel("T", $"<b><color=#4ADE80>{p.Name}</color></b> <color=#94A3B8>({p.EnName})</color>"));
                hdrCard.AddChild(PlannerUiKit.MakeLeftLabel("Meta", $"培育模式：<b>{pMode}</b> · 来源：{dlcCn}"));
                var br = CreateHRow("PA");
                br.AddChild(MakeTinyBtn("AddP", "+加入当前模块", () => AddEntityToActiveModule(catalog, dlcs, "plant", p.Id, null)));
                br.AddChild(MakeTinyBtn("GraphP", "关系导图查看", () => { _graphExploreMode = "ego"; _graphFocusNodeId = $"plt:{p.Id}"; _graphSelectedEntity = null; SwitchTab(PlannerTab.WikiGraph); }));
                hdrCard.AddChild(br);
                hdrCard.AddTo(_rightContainer);

                if (env != null)
                {
                    PlannerUiKit.AddKpiRow(_rightContainer, "PltKpi", new[]
                    {
                        new KpiTileData { Label = "适宜温度", Value = $"{env.MinTempC:0.#} ~ {env.MaxTempC:0.#} °C", ValueColor = "#38BDF8", Subtext = $"介质：{env.Medium}" },
                        new KpiTileData { Label = "气压与光照", Value = env.LightLux ?? "无要求", ValueColor = "#FACC15", Subtext = $"气压：{env.PressureNote} · {env.TileOrSpace}" }
                    });
                }

                var ioLines = new List<string>();
                if (p.Inputs != null && p.Inputs.Count > 0)
                    ioLines.Add("<color=#FCA5A5>▼ 施肥/灌溉：</color>" + string.Join("，", p.Inputs.Select(i => $"{catalog.GetMaterialName(i.MaterialId)} {RateFormatter.FormatRate(catalog, i.AmountPerCycle, i.MaterialId, timeUnit)}")));
                else
                    ioLines.Add("<color=#4ADE80>▼ 施肥/灌溉：零肥零水消耗</color>");
                if (p.Outputs != null && p.Outputs.Count > 0)
                    ioLines.Add("<color=#86EFAC>▲ 作物产出：</color>" + string.Join("，", p.Outputs.Select(o => $"{catalog.GetMaterialName(o.MaterialId)} {RateFormatter.FormatRate(catalog, o.AmountPerCycle, o.MaterialId, timeUnit)}")));
                AddInfoCard(_rightContainer, "单株收支（培育基准）", ioLines.ToArray());
            }
            else if (_encyCategory == "geyser" && catalog.AllGeysers.TryGetValue(_encySelectedId, out var g))
            {
                var sample = catalog.CreateDefaultGeyserInstance(g.Id);
                var m = ColonyBalanceCalculator.ComputeGeyserMetrics(catalog, sample);
                string dlcCn = EntityPickerDialog.GetDlcShortLabel(g.Dlc);

                var hdrCard = CreateCard("EncyGeyHdr");
                hdrCard.AddChild(PlannerUiKit.MakeLeftLabel("T", $"<b><color=#FB923C>{g.Name}</color></b> <color=#94A3B8>({g.EnName})</color>"));
                hdrCard.AddChild(PlannerUiKit.MakeLeftLabel("Meta", $"产物：<b>{catalog.GetMaterialName(g.OutputMaterialId)}</b> · 默认温度：<b>{g.OutputTempC}°C</b> · 来源：{dlcCn}"));
                var br = CreateHRow("GA");
                br.AddChild(MakeTinyBtn("AddG", "+加入当前模块", () => AddEntityToActiveModule(catalog, dlcs, "geyser", g.Id, null)));
                br.AddChild(MakeTinyBtn("GraphG", "关系导图查看", () => { _graphExploreMode = "ego"; _graphFocusNodeId = $"gey:{g.Id}"; _graphSelectedEntity = null; SwitchTab(PlannerTab.WikiGraph); }));
                hdrCard.AddChild(br);
                hdrCard.AddTo(_rightContainer);

                if (m != null)
                {
                    PlannerUiKit.AddKpiRow(_rightContainer, "GeyKpi", new[]
                    {
                        new KpiTileData { Label = "全周期平均产出", Value = $"{m.OverallAvgGs:0.#} g/s", ValueColor = "#4ADE80", Subtext = RateFormatter.FormatRate(catalog, m.OverallKgPerCycle, g.OutputMaterialId, timeUnit) },
                        new KpiTileData { Label = "休眠缓冲建议", Value = RateFormatter.FormatMassShort(m.DormancyBufferKg), ValueColor = "#FACC15", Subtext = $"约 {m.RecommendedReservoirs} 座{m.ReservoirTypeLabel}" }
                    });
                    AddInfoCard(_rightContainer, "默认喷发参数与工程建议", new[]
                    {
                        $"• 喷发期：{g.DefaultEruptionRateGs} g/s，单次喷 {g.DefaultEruptionDurationSec}s / 周期 {g.DefaultEruptionPeriodSec}s",
                        $"• 活跃期：{g.DefaultActiveCycles} 周期 / 总周期 {g.DefaultTotalPeriodCycles} 周期",
                        !string.IsNullOrEmpty(m.DownstreamAdvice) ? $"<color=#38BDF8>• 工程建议：</color>{m.DownstreamAdvice}" : null
                    });
                }
            }
        }

        private void AddEntityToActiveModule(CatalogRepository catalog, List<string> dlcs, string kind, string entityId, string dietId)
        {
            var store = ModEntry.Store;
            var mod = store.ActiveModule;
            long ts = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

            if (kind == "building" && catalog.GetActiveBuildingMap(dlcs).TryGetValue(entityId, out var b))
            {
                mod.Buildings.Add(new BuildingEntry { InstanceId = $"ub-{ts}-{b.Id}", BuildingId = b.Id, Count = 1, UptimePercent = Math.Round(b.DefaultUptime * 100) });
                store.Save();
                SetStatus($"已添加建筑「{b.Name}」到当前模块「{mod.Name}」。");
            }
            else if (kind == "critter" && catalog.Critters.TryGetValue(entityId, out var c))
            {
                mod.Critters.Add(new ModuleCritterItem
                {
                    Uid = $"uc-{ts}-{c.Id}",
                    CritterId = c.Id,
                    DietId = !string.IsNullOrEmpty(dietId) ? dietId : (c.Diets.FirstOrDefault()?.Id ?? ""),
                    Count = 8,
                    TameHappy = true,
                    AquaticGroomed = true,
                    EggMode = "hatch_meat",
                    SeaquineMilkMode = c.Id == "seaquine" ? "sustain_milk" : null
                });
                store.Save();
                SetStatus($"已添加小动物「{c.Name}」×8 到当前模块「{mod.Name}」。");
            }
            else if (kind == "plant" && catalog.Plants.TryGetValue(entityId, out var p))
            {
                mod.Plants.Add(new ModulePlantItem { Uid = $"up-{ts}-{p.Id}", PlantId = p.Id, Count = 10, Wild = p.WildOnly });
                store.Save();
                SetStatus($"已添加植物「{p.Name}」×10 到当前模块「{mod.Name}」。");
            }
            else if (kind == "geyser" && catalog.AllGeysers.ContainsKey(entityId))
            {
                mod.Geysers.Add(catalog.CreateDefaultGeyserInstance(entityId));
                store.Save();
                SetStatus($"已添加间歇泉到当前模块「{mod.Name}」。");
            }
        }

        private static List<PickerCategoryFilter> BuildMaterialStateFilters()
        {
            return new List<PickerCategoryFilter>
            {
                new PickerCategoryFilter { Key = "all", Label = "全部" },
                new PickerCategoryFilter { Key = "solid", Label = "固体" },
                new PickerCategoryFilter { Key = "liquid", Label = "液体" },
                new PickerCategoryFilter { Key = "gas", Label = "气体" },
                new PickerCategoryFilter { Key = "special", Label = "特殊" }
            };
        }
    }
}
