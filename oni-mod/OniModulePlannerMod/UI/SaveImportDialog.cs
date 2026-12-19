using System;
using System.Collections.Generic;
using System.Linq;
using OniModulePlannerMod.Models;
using OniModulePlannerMod.Services;
using PeterHan.PLib.UI;
using UnityEngine;
using UnityEngine.UI;

namespace OniModulePlannerMod.UI
{
    public sealed class SaveImportSelection
    {
        public bool ReplaceCheckedCategories { get; set; }
        public bool IncludeDuplicants { get; set; }
        public List<BuildingEntry> Buildings { get; set; } = new List<BuildingEntry>();
        public List<RanchEntry> Ranches { get; set; } = new List<RanchEntry>();
        public List<PlantEntry> Plants { get; set; } = new List<PlantEntry>();
        public List<GeyserInstance> Geysers { get; set; } = new List<GeyserInstance>();
    }

    public sealed class RegionModuleImportResult
    {
        public string ModuleName { get; set; }
        public string Domain { get; set; } = "industrial";
        public bool IncludeInColonyLedger { get; set; } = true;
        public List<BuildingEntry> Buildings { get; set; } = new List<BuildingEntry>();
        public List<RanchEntry> Ranches { get; set; } = new List<RanchEntry>();
        public List<PlantEntry> Plants { get; set; } = new List<PlantEntry>();
        public List<GeyserInstance> Geysers { get; set; } = new List<GeyserInstance>();
    }

    public static class SaveImportDialog
    {
        private static string CritterClassTag(SaveGameBridge.CritterScanClass cls)
        {
            switch (cls)
            {
                case SaveGameBridge.CritterScanClass.RealRanch:
                    return "<color=#4ADE80><b>[真实养殖]</b></color>";
                case SaveGameBridge.CritterScanClass.FreeRangeOverflow:
                    return "<color=#FACC15>[散养/溢流]</color>";
                default:
                    return "<color=#94A3B8>[野生]</color>";
            }
        }

        private static string DomainLabelCn(string domain)
        {
            switch (domain)
            {
                case "ranching": return "畜牧养殖";
                case "farming": return "农田种植";
                case "hybrid": return "综合复合";
                default: return "工业化工";
            }
        }

        public static void Show(
            GameObject parent,
            string title,
            string scopeLabel,
            CatalogRepository catalog,
            List<string> enabledDlcs,
            SaveGameBridge.SaveScanSnapshot snapshot,
            bool showDupes,
            bool showBuildings,
            bool showRanches,
            bool showPlants,
            bool showGeysers,
            List<BuildingEntry> existingBuildings,
            List<RanchEntry> existingRanches,
            List<PlantEntry> existingPlants,
            List<GeyserInstance> existingGeysers,
            Action<SaveImportSelection> onConfirm)
        {
            if (snapshot == null) return;
            var mergedDlcs = (enabledDlcs ?? new List<string>()).Concat(SaveGameBridge.DetectActiveDlcs()).Distinct().ToList();
            var bldMap = catalog.GetActiveBuildingMap(mergedDlcs);

            bool replaceMode = false;
            bool includeWild = false;
            bool selDupes = showDupes && (snapshot.NormalDupes + snapshot.BionicDupes + snapshot.Flydos > 0);

            bool IsWildCritter(int idx)
            {
                if (snapshot.ScannedCritters != null && idx >= 0 && idx < snapshot.ScannedCritters.Count)
                    return snapshot.ScannedCritters[idx].Classification == SaveGameBridge.CritterScanClass.Wild;
                if (idx >= 0 && idx < snapshot.Ranches.Count)
                    return !snapshot.Ranches[idx].TameHappy;
                return false;
            }

            bool IsWildPlant(int idx) => idx >= 0 && idx < snapshot.Plants.Count && snapshot.Plants[idx].Wild;

            int CountWildEntries()
            {
                int cnt = 0;
                if (showRanches)
                    for (int i = 0; i < snapshot.Ranches.Count; i++) if (IsWildCritter(i)) cnt++;
                if (showPlants)
                    for (int i = 0; i < snapshot.Plants.Count; i++) if (IsWildPlant(i)) cnt++;
                return cnt;
            }

            var selBuildings = new HashSet<int>();
            if (showBuildings)
                for (int i = 0; i < snapshot.Buildings.Count; i++) selBuildings.Add(i);

            // Default-check ONLY RealRanch critters (user preference: exclude free-range/overflow/wild by default)
            var selRanches = new HashSet<int>();
            if (showRanches)
            {
                if (snapshot.ScannedCritters != null && snapshot.ScannedCritters.Count == snapshot.Ranches.Count)
                {
                    for (int i = 0; i < snapshot.ScannedCritters.Count; i++)
                    {
                        if (snapshot.ScannedCritters[i].DefaultSelected)
                            selRanches.Add(i);
                    }
                }
                else
                {
                    for (int i = 0; i < snapshot.Ranches.Count; i++)
                        if (!IsWildCritter(i)) selRanches.Add(i);
                }
            }

            var selPlants = new HashSet<int>();
            if (showPlants)
                for (int i = 0; i < snapshot.Plants.Count; i++)
                    if (includeWild || !IsWildPlant(i)) selPlants.Add(i);

            var selGeysers = new HashSet<int>();
            if (showGeysers)
                for (int i = 0; i < snapshot.Geysers.Count; i++) selGeysers.Add(i);

            GameObject listContainer = null;
            GameObject modeBtnGo = null;
            GameObject wildBtnGo = null;
            GameObject summaryLblGo = null;

            bool IsExistingBuilding(BuildingEntry b, out double oldCount)
            {
                var ex = existingBuildings?.FirstOrDefault(x => string.Equals(x.BuildingId, b.BuildingId, StringComparison.OrdinalIgnoreCase));
                oldCount = ex != null ? ex.Count : 0;
                return ex != null;
            }

            bool IsExistingRanch(RanchEntry r, out double oldCount)
            {
                var ex = existingRanches?.FirstOrDefault(x =>
                    string.Equals(x.CritterId, r.CritterId, StringComparison.OrdinalIgnoreCase) &&
                    x.TameHappy == r.TameHappy &&
                    (string.IsNullOrEmpty(r.DietId) || string.IsNullOrEmpty(x.DietId) ||
                     string.Equals(x.DietId, r.DietId, StringComparison.OrdinalIgnoreCase)));
                oldCount = ex != null ? ex.Count : 0;
                return ex != null;
            }

            bool IsExistingPlant(PlantEntry p, out double oldCount)
            {
                bool pot = p.FlowerPot ?? false;
                var ex = existingPlants?.FirstOrDefault(x =>
                    string.Equals(x.PlantId, p.PlantId, StringComparison.OrdinalIgnoreCase) &&
                    x.Wild == p.Wild &&
                    (x.FlowerPot ?? false) == pot);
                oldCount = ex != null ? ex.Count : 0;
                return ex != null;
            }

            bool IsExistingGeyser(GeyserInstance g)
            {
                if (existingGeysers == null) return false;
                return existingGeysers.Any(existing =>
                {
                    if (!string.IsNullOrEmpty(g.SourceSaveId) &&
                        !string.IsNullOrEmpty(existing.SourceSaveId) &&
                        !string.Equals(existing.SourceSaveId, g.SourceSaveId, StringComparison.Ordinal))
                        return false;
                    return (!string.IsNullOrEmpty(g.InstanceId) && string.Equals(existing.InstanceId, g.InstanceId, StringComparison.Ordinal)) ||
                        (string.Equals(existing.GeyserId, g.GeyserId, StringComparison.Ordinal) &&
                         Math.Abs(existing.EruptionRateGs - g.EruptionRateGs) < 0.15 &&
                         Math.Abs(existing.EruptionDurationSec - g.EruptionDurationSec) < 0.15 &&
                         Math.Abs(existing.EruptionPeriodSec - g.EruptionPeriodSec) < 0.15 &&
                         Math.Abs(existing.ActiveCycles - g.ActiveCycles) < 0.15 &&
                         Math.Abs(existing.TotalPeriodCycles - g.TotalPeriodCycles) < 0.15);
                });
            }

            void UpdateHeaderSummary()
            {
                if (modeBtnGo != null)
                {
                    var t = modeBtnGo.GetComponentInChildren<LocText>();
                    if (t != null)
                        t.SetText(replaceMode
                            ? "写入模式: <color=#FACC15>替换已选类别</color>"
                            : "写入模式: <color=#4ADE80>合并去重(保留老数据)</color>");
                }
                if (wildBtnGo != null)
                {
                    var t = wildBtnGo.GetComponentInChildren<LocText>();
                    if (t != null)
                    {
                        int wildCnt = CountWildEntries();
                        t.SetText(includeWild
                            ? $"统计野生动植物: <color=#4ADE80>开({wildCnt}组)</color>"
                            : $"统计野生动植物: <color=#94A3B8>关(已滤{wildCnt}组)</color>");
                    }
                }
                if (summaryLblGo != null)
                {
                    var t = summaryLblGo.GetComponentInChildren<LocText>();
                    if (t != null)
                    {
                        var parts = new List<string>();
                        if (showDupes) parts.Add(selDupes ? "人口:同步" : "人口:跳过");
                        if (showBuildings) parts.Add($"建筑 {selBuildings.Count}/{snapshot.Buildings.Count}");
                        if (showRanches)
                        {
                            int visR = 0;
                            for (int i = 0; i < snapshot.Ranches.Count; i++) if (includeWild || !IsWildCritter(i)) visR++;
                            parts.Add($"动物 {selRanches.Count}/{visR}");
                        }
                        if (showPlants)
                        {
                            int visP = 0;
                            for (int i = 0; i < snapshot.Plants.Count; i++) if (includeWild || !IsWildPlant(i)) visP++;
                            parts.Add($"植物 {selPlants.Count}/{visP}");
                        }
                        if (showGeysers) parts.Add($"间歇泉 {selGeysers.Count}/{snapshot.Geysers.Count}");
                        t.SetText($"<color=#38BDF8><b>已勾选：</b></color>{string.Join(" · ", parts)}");
                    }
                }
            }

            void RebuildList()
            {
                UpdateHeaderSummary();
                if (listContainer == null) return;

                ClearChildren(listContainer);

                if (showDupes)
                {
                    AddCategoryHeader(listContainer, "人口配置", selDupes ? 1 : 0, 1,
                        () => { selDupes = true; RebuildList(); },
                        () => { selDupes = false; RebuildList(); });
                    var card = PlannerUiKit.CreateCard("Imp_Dupes");
                    var row = PlannerUiKit.CreateHRow("R");
                    row.AddChild(new PButton("ChkDupe")
                    {
                        Text = selDupes ? "<color=#4ADE80>[✓]</color>" : "[ ]",
                        Margin = new RectOffset(6, 6, 2, 2),
                        FlexSize = Vector2.zero,
                        OnClick = _ => { selDupes = !selDupes; RebuildList(); }
                    }.SetKleiBlueStyle());
                    row.AddChild(PlannerUiKit.MakeLeftLabel("Txt",
                        $"<b>人口配置</b>：普通复制人 <b>{snapshot.NormalDupes}</b> 名 · 仿生 <b>{snapshot.BionicDupes}</b> 名 · 飞度 <b>{snapshot.Flydos}</b> 台"));
                    card.AddChild(row);
                    card.AddTo(listContainer);
                }

                if (showBuildings)
                {
                    AddCategoryHeader(listContainer, $"生产建筑 ({selBuildings.Count}/{snapshot.Buildings.Count})",
                        selBuildings.Count, snapshot.Buildings.Count,
                        () => { for (int i = 0; i < snapshot.Buildings.Count; i++) selBuildings.Add(i); RebuildList(); },
                        () => { selBuildings.Clear(); RebuildList(); });
                    if (snapshot.Buildings.Count == 0)
                    {
                        PlannerUiKit.MakeLeftLabel("NoBld", "<color=#94A3B8>  未扫描到匹配建筑。</color>").AddTo(listContainer);
                    }
                    else
                    {
                        for (int i = 0; i < snapshot.Buildings.Count; i++)
                        {
                            int idx = i;
                            var b = snapshot.Buildings[idx];
                            var sb = snapshot.ScannedBuildings != null && idx < snapshot.ScannedBuildings.Count ? snapshot.ScannedBuildings[idx] : null;
                            bool isSel = selBuildings.Contains(idx);
                            bool dup = IsExistingBuilding(b, out double oldC);
                            string nm = bldMap.TryGetValue(b.BuildingId, out var sp) ? sp.Name : b.BuildingId;
                            string liveTag = sb != null && !string.IsNullOrEmpty(sb.UptimeHint)
                                ? $" <color={(sb.UptimeSource == "FiveCycleAvg" ? "#4ADE80" : (sb.UptimeSource == "CurrentCycle" ? "#38BDF8" : "#94A3B8"))}>({sb.UptimeHint})</color>"
                                : $" <color=#94A3B8>(使用率 {b.UptimePercent:0.#}%)</color>";
                            string tag = replaceMode
                                ? "<color=#FB923C>[将替换旧项]</color>"
                                : (dup ? $"<color=#FACC15>[已有×{oldC:0.#} · 去重更新]</color>" : "<color=#4ADE80>[新增]</color>");

                            var row = PlannerUiKit.CreateHRow($"ImpB_{idx}");
                            row.BackColor = PlannerUiKit.BgRow;
                            row.Margin = new RectOffset(6, 6, 3, 3);
                            row.AddChild(new PButton("Chk")
                            {
                                Text = isSel ? "<color=#4ADE80>[✓]</color>" : "[ ]",
                                Margin = new RectOffset(5, 5, 2, 2),
                                FlexSize = Vector2.zero,
                                OnClick = _ => { if (isSel) selBuildings.Remove(idx); else selBuildings.Add(idx); RebuildList(); }
                            }.SetKleiBlueStyle());
                            row.AddChild(PlannerUiKit.MakeLeftLabel("Lbl", $"<b>{PlannerUiKit.CleanCnName(nm, 18)}</b> ×<b>{b.Count:0.#}</b> 台{liveTag}  {tag}"));
                            row.AddTo(listContainer);
                        }
                    }
                }

                if (showRanches)
                {
                    var visibleRanchIndices = new List<int>();
                    int hiddenWildRanch = 0;
                    for (int i = 0; i < snapshot.Ranches.Count; i++)
                    {
                        if (!includeWild && IsWildCritter(i)) hiddenWildRanch++;
                        else visibleRanchIndices.Add(i);
                    }
                    int realCnt = snapshot.ScannedCritters != null
                        ? snapshot.ScannedCritters.Count(c => c.Classification == SaveGameBridge.CritterScanClass.RealRanch)
                        : visibleRanchIndices.Count;
                    string wildHint = hiddenWildRanch > 0 ? $" · 已滤野生{hiddenWildRanch}组" : "";
                    AddCategoryHeader(listContainer, $"小动物 (已勾 {selRanches.Count}/{visibleRanchIndices.Count} · 真实养殖 {realCnt} 组{wildHint})",
                        selRanches.Count, visibleRanchIndices.Count,
                        () => { foreach (int i in visibleRanchIndices) selRanches.Add(i); RebuildList(); },
                        () => { selRanches.Clear(); RebuildList(); });

                    if (visibleRanchIndices.Count == 0)
                    {
                        PlannerUiKit.MakeLeftLabel("NoCrt", hiddenWildRanch > 0
                            ? $"<color=#94A3B8>  当前筛选下无驯化动物（已隐藏 {hiddenWildRanch} 组野生动物，可点击顶部「统计野生动植物」开启）。</color>"
                            : "<color=#94A3B8>  未扫描到成年小动物。</color>").AddTo(listContainer);
                    }
                    else
                    {
                        foreach (int idx in visibleRanchIndices)
                        {
                            var r = snapshot.Ranches[idx];
                            var sc = snapshot.ScannedCritters != null && idx < snapshot.ScannedCritters.Count ? snapshot.ScannedCritters[idx] : null;
                            bool isSel = selRanches.Contains(idx);
                            bool dup = IsExistingRanch(r, out double oldC);
                            string nm = catalog.Critters.TryGetValue(r.CritterId, out var sp) ? sp.Name : r.CritterId;
                            string dietLbl = sp?.Diets?.FirstOrDefault(d => d.Id == r.DietId)?.Label ?? "";
                            string dietTag = !string.IsNullOrEmpty(dietLbl) ? $" <color=#CBD5E1>食谱:{PlannerUiKit.CleanCnName(dietLbl, 8)}</color>" : "";
                            string clsTag = sc != null
                                ? CritterClassTag(sc.Classification)
                                : (r.TameHappy ? "<color=#38BDF8>[驯化]</color>" : "<color=#94A3B8>[野生]</color>");
                            string evHint = sc != null && !string.IsNullOrEmpty(sc.EvidenceLabel)
                                ? $" <color=#94A3B8>· {sc.EvidenceLabel}</color>"
                                : "";
                            string tag = replaceMode
                                ? "<color=#FB923C>[将替换旧项]</color>"
                                : (dup ? $"<color=#FACC15>[已有×{oldC:0.#} · 去重更新]</color>" : "<color=#4ADE80>[新增]</color>");

                            var row = PlannerUiKit.CreateHRow($"ImpR_{idx}");
                            row.BackColor = PlannerUiKit.BgRow;
                            row.Margin = new RectOffset(6, 6, 3, 3);
                            row.AddChild(new PButton("Chk")
                            {
                                Text = isSel ? "<color=#4ADE80>[✓]</color>" : "[ ]",
                                Margin = new RectOffset(5, 5, 2, 2),
                                FlexSize = Vector2.zero,
                                OnClick = _ => { if (isSel) selRanches.Remove(idx); else selRanches.Add(idx); RebuildList(); }
                            }.SetKleiBlueStyle());
                            row.AddChild(PlannerUiKit.MakeLeftLabel("Lbl", $"<b>{PlannerUiKit.CleanCnName(nm, 12)}</b> {clsTag} ×<b>{r.Count:0.#}</b> 只{dietTag}{evHint}  {tag}"));
                            row.AddTo(listContainer);
                        }
                    }
                }

                if (showPlants)
                {
                    var visiblePlantIndices = new List<int>();
                    int hiddenWildPlants = 0;
                    for (int i = 0; i < snapshot.Plants.Count; i++)
                    {
                        if (!includeWild && IsWildPlant(i)) hiddenWildPlants++;
                        else visiblePlantIndices.Add(i);
                    }
                    string wildPHint = hiddenWildPlants > 0 ? $" · 已滤野生{hiddenWildPlants}组" : "";
                    AddCategoryHeader(listContainer, $"农作物与植物 ({selPlants.Count}/{visiblePlantIndices.Count}{wildPHint})",
                        selPlants.Count, visiblePlantIndices.Count,
                        () => { foreach (int i in visiblePlantIndices) selPlants.Add(i); RebuildList(); },
                        () => { selPlants.Clear(); RebuildList(); });
                    if (visiblePlantIndices.Count == 0)
                    {
                        PlannerUiKit.MakeLeftLabel("NoPlt", hiddenWildPlants > 0
                            ? $"<color=#94A3B8>  当前筛选下无培育植物（已隐藏 {hiddenWildPlants} 组野生植物，可点击顶部「统计野生动植物」开启）。</color>"
                            : "<color=#94A3B8>  未扫描到可识别植物。</color>").AddTo(listContainer);
                    }
                    else
                    {
                        foreach (int idx in visiblePlantIndices)
                        {
                            var p = snapshot.Plants[idx];
                            bool isSel = selPlants.Contains(idx);
                            bool dup = IsExistingPlant(p, out double oldC);
                            string nm = catalog.Plants.TryGetValue(p.PlantId, out var sp) ? sp.Name : p.PlantId;
                            string modeTag = p.Wild
                                ? "<color=#94A3B8>[野生]</color>"
                                : ((p.FlowerPot ?? false) ? "<color=#FACC15><b>[花盆白嫖]</b></color>" : "<color=#4ADE80>[培育]</color>");
                            string tag = replaceMode
                                ? "<color=#FB923C>[将替换旧项]</color>"
                                : (dup ? $"<color=#FACC15>[已有×{oldC:0.#} · 去重更新]</color>" : "<color=#4ADE80>[新增]</color>");

                            var row = PlannerUiKit.CreateHRow($"ImpP_{idx}");
                            row.BackColor = PlannerUiKit.BgRow;
                            row.Margin = new RectOffset(6, 6, 3, 3);
                            row.AddChild(new PButton("Chk")
                            {
                                Text = isSel ? "<color=#4ADE80>[✓]</color>" : "[ ]",
                                Margin = new RectOffset(5, 5, 2, 2),
                                FlexSize = Vector2.zero,
                                OnClick = _ => { if (isSel) selPlants.Remove(idx); else selPlants.Add(idx); RebuildList(); }
                            }.SetKleiBlueStyle());
                            row.AddChild(PlannerUiKit.MakeLeftLabel("Lbl", $"<b>{PlannerUiKit.CleanCnName(nm, 16)}</b> {modeTag} ×<b>{p.Count:0.#}</b> 株  {tag}"));
                            row.AddTo(listContainer);
                        }
                    }

                    if (snapshot.UnknownPlantPrefabs != null && snapshot.UnknownPlantPrefabs.Count > 0)
                    {
                        PlannerUiKit.MakeLeftLabel("UnkPlt",
                            $"<color=#94A3B8>注：跳过 {snapshot.UnknownPlantPrefabs.Count} 种装饰/未收录植物 ({string.Join(", ", snapshot.UnknownPlantPrefabs.Take(5))})</color>")
                            .AddTo(listContainer);
                    }
                }

                if (showGeysers)
                {
                    AddCategoryHeader(listContainer, $"已分析间歇泉 ({selGeysers.Count}/{snapshot.Geysers.Count})",
                        selGeysers.Count, snapshot.Geysers.Count,
                        () => { for (int i = 0; i < snapshot.Geysers.Count; i++) selGeysers.Add(i); RebuildList(); },
                        () => { selGeysers.Clear(); RebuildList(); });
                    if (snapshot.Geysers.Count == 0)
                    {
                        PlannerUiKit.MakeLeftLabel("NoGey", "<color=#94A3B8>  未扫描到已分析间歇泉。</color>").AddTo(listContainer);
                    }
                    else
                    {
                        for (int i = 0; i < snapshot.Geysers.Count; i++)
                        {
                            int idx = i;
                            var g = snapshot.Geysers[idx];
                            bool isSel = selGeysers.Contains(idx);
                            bool dup = IsExistingGeyser(g);
                            string nm = string.IsNullOrWhiteSpace(g.CustomLabel)
                                ? (catalog.AllGeysers.TryGetValue(g.GeyserId, out var sp) ? sp.Name : g.GeyserId)
                                : g.CustomLabel;
                            string tag = replaceMode
                                ? "<color=#FB923C>[将重新导入]</color>"
                                : (dup ? "<color=#FACC15>[已存在 · 自动跳过]</color>" : "<color=#4ADE80>[新增]</color>");

                            var row = PlannerUiKit.CreateHRow($"ImpG_{idx}");
                            row.BackColor = PlannerUiKit.BgRow;
                            row.Margin = new RectOffset(6, 6, 3, 3);
                            row.AddChild(new PButton("Chk")
                            {
                                Text = isSel ? "<color=#4ADE80>[✓]</color>" : "[ ]",
                                Margin = new RectOffset(5, 5, 2, 2),
                                FlexSize = Vector2.zero,
                                OnClick = _ => { if (isSel) selGeysers.Remove(idx); else selGeysers.Add(idx); RebuildList(); }
                            }.SetKleiBlueStyle());
                            row.AddChild(PlannerUiKit.MakeLeftLabel("Lbl", $"<b>{PlannerUiKit.CleanCnName(nm, 18)}</b> ({g.EruptionRateGs:0.#} g/s)  {tag}"));
                            row.AddTo(listContainer);
                        }
                    }
                }

                PlannerUiKit.RebuildScrollLayout(listContainer);
            }

            var dialog = new PDialog("SaveImportDialog")
            {
                Title = title,
                Size = new Vector2(820f, 640f),
                MaxSize = new Vector2(860f, 680f),
                SortKey = 36f,
                DialogBackColor = PlannerUiKit.BgDialog,
                DialogClosed = opt =>
                {
                    if (opt != "confirm") return;
                    var result = new SaveImportSelection
                    {
                        ReplaceCheckedCategories = replaceMode,
                        IncludeDuplicants = selDupes,
                        Buildings = selBuildings.OrderBy(i => i).Select(i => snapshot.Buildings[i]).ToList(),
                        Ranches = selRanches.OrderBy(i => i).Select(i => snapshot.Ranches[i]).ToList(),
                        Plants = selPlants.OrderBy(i => i).Select(i => snapshot.Plants[i]).ToList(),
                        Geysers = selGeysers.OrderBy(i => i).Select(i => snapshot.Geysers[i]).ToList()
                    };
                    onConfirm?.Invoke(result);
                }
            };

            dialog.Body.Spacing = 6;
            dialog.Body.Margin = new RectOffset(10, 10, 8, 8);

            dialog.Body.AddChild(PlannerUiKit.MakeLeftLabel("ScopeInfo",
                $"<color=#CBD5E1>扫描范围：<b>{scopeLabel}</b>（已自动识别畜舍设施区分 <color=#4ADE80>真实养殖</color> vs <color=#FACC15>散养/溢流</color>，默认仅勾选真实养殖）</color>"));

            var ctrlRow = PlannerUiKit.CreateHRow("ImpCtrlRow");
            var modeBtn = new PButton("ModeBtn")
            {
                Text = "写入模式: <color=#4ADE80>合并去重(保留老数据)</color>",
                Margin = new RectOffset(8, 8, 3, 3),
                FlexSize = Vector2.zero,
                OnClick = _ => { replaceMode = !replaceMode; RebuildList(); }
            }.SetKleiBlueStyle();
            modeBtn.OnRealize += go => modeBtnGo = go;
            ctrlRow.AddChild(modeBtn);

            if (showRanches || showPlants)
            {
                var wildBtn = new PButton("WildFilterBtn")
                {
                    Text = $"统计野生动植物: <color=#94A3B8>关(已滤{CountWildEntries()}组)</color>",
                    ToolTip = "一键切换是否统计并显示野生动物与野生植物",
                    Margin = new RectOffset(7, 7, 3, 3),
                    FlexSize = Vector2.zero,
                    OnClick = _ =>
                    {
                        includeWild = !includeWild;
                        if (includeWild)
                        {
                            if (showRanches)
                                for (int i = 0; i < snapshot.Ranches.Count; i++)
                                    if (IsWildCritter(i)) selRanches.Add(i);
                            if (showPlants)
                                for (int i = 0; i < snapshot.Plants.Count; i++)
                                    if (IsWildPlant(i)) selPlants.Add(i);
                        }
                        else
                        {
                            if (showRanches)
                                for (int i = 0; i < snapshot.Ranches.Count; i++)
                                    if (IsWildCritter(i)) selRanches.Remove(i);
                            if (showPlants)
                                for (int i = 0; i < snapshot.Plants.Count; i++)
                                    if (IsWildPlant(i)) selPlants.Remove(i);
                        }
                        RebuildList();
                    }
                }.SetKleiBlueStyle();
                wildBtn.OnRealize += go => wildBtnGo = go;
                ctrlRow.AddChild(wildBtn);
            }

            if (showRanches)
            {
                ctrlRow.AddChild(new PButton("SelRealOnly")
                {
                    Text = "仅真实养殖",
                    Margin = new RectOffset(7, 7, 3, 3),
                    FlexSize = Vector2.zero,
                    OnClick = _ =>
                    {
                        selRanches.Clear();
                        if (snapshot.ScannedCritters != null)
                        {
                            for (int i = 0; i < snapshot.ScannedCritters.Count; i++)
                                if (snapshot.ScannedCritters[i].DefaultSelected) selRanches.Add(i);
                        }
                        RebuildList();
                    }
                }.SetKleiBlueStyle());
            }

            ctrlRow.AddChild(new PButton("SelAll")
            {
                Text = "全部勾选",
                Margin = new RectOffset(7, 7, 3, 3),
                FlexSize = Vector2.zero,
                OnClick = _btn =>
                {
                    selDupes = showDupes && (snapshot.NormalDupes + snapshot.BionicDupes + snapshot.Flydos > 0);
                    if (showBuildings) for (int i = 0; i < snapshot.Buildings.Count; i++) selBuildings.Add(i);
                    if (showRanches) for (int i = 0; i < snapshot.Ranches.Count; i++) if (includeWild || !IsWildCritter(i)) selRanches.Add(i);
                    if (showPlants) for (int i = 0; i < snapshot.Plants.Count; i++) if (includeWild || !IsWildPlant(i)) selPlants.Add(i);
                    if (showGeysers) for (int i = 0; i < snapshot.Geysers.Count; i++) selGeysers.Add(i);
                    RebuildList();
                }
            }.SetKleiBlueStyle());

            ctrlRow.AddChild(new PButton("SelNewOnly")
            {
                Text = "仅新增",
                Margin = new RectOffset(7, 7, 3, 3),
                FlexSize = Vector2.zero,
                OnClick = _btn =>
                {
                    selDupes = false;
                    selBuildings.Clear();
                    selRanches.Clear();
                    selPlants.Clear();
                    selGeysers.Clear();
                    if (showBuildings)
                        for (int i = 0; i < snapshot.Buildings.Count; i++)
                            if (!IsExistingBuilding(snapshot.Buildings[i], out double _)) selBuildings.Add(i);
                    if (showRanches)
                        for (int i = 0; i < snapshot.Ranches.Count; i++)
                        {
                            if (!includeWild && IsWildCritter(i)) continue;
                            bool okClass = snapshot.ScannedCritters == null || i >= snapshot.ScannedCritters.Count || snapshot.ScannedCritters[i].DefaultSelected || includeWild;
                            if (okClass && !IsExistingRanch(snapshot.Ranches[i], out double _)) selRanches.Add(i);
                        }
                    if (showPlants)
                        for (int i = 0; i < snapshot.Plants.Count; i++)
                            if ((includeWild || !IsWildPlant(i)) && !IsExistingPlant(snapshot.Plants[i], out double _)) selPlants.Add(i);
                    if (showGeysers)
                        for (int i = 0; i < snapshot.Geysers.Count; i++)
                            if (!IsExistingGeyser(snapshot.Geysers[i])) selGeysers.Add(i);
                    RebuildList();
                }
            }.SetKleiBlueStyle());

            ctrlRow.AddChild(new PButton("SelNone")
            {
                Text = "全不选",
                Margin = new RectOffset(7, 7, 3, 3),
                FlexSize = Vector2.zero,
                OnClick = _ =>
                {
                    selDupes = false;
                    selBuildings.Clear();
                    selRanches.Clear();
                    selPlants.Clear();
                    selGeysers.Clear();
                    RebuildList();
                }
            }.SetKleiPinkStyle());
            dialog.Body.AddChild(ctrlRow);

            var listPanel = new PPanel("ImpListContent")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 4,
                FlexSize = Vector2.right,
                Margin = new RectOffset(6, 12, 6, 6)
            };
            listPanel.OnRealize += go =>
            {
                listContainer = go;
                PlannerUiKit.ConfigureScrollContent(go);
                RebuildList();
            };

            var scroll = new PScrollPane("ImpScroll")
            {
                Child = listPanel,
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
                le.minHeight = 360f;
                le.preferredHeight = 420f;
                le.flexibleWidth = 0f;
                le.flexibleHeight = 0f;
                var srt = go.GetComponent<RectTransform>();
                if (srt != null) srt.sizeDelta = new Vector2(780f, 420f);
            };
            dialog.Body.AddChild(scroll);

            var sumLbl = PlannerUiKit.MakeLeftLabel("SummaryLbl", "统计中...");
            sumLbl.OnRealize += go =>
            {
                summaryLblGo = go;
                UpdateHeaderSummary();
            };
            dialog.Body.AddChild(sumLbl);

            dialog.AddButton("confirm", "确认导入所选项", "按当前写入模式将勾选的数据导入并自动去重", PUITuning.Colors.ButtonBlueStyle);
            dialog.AddButton("cancel", "取消", "不导入任何数据");

            var dialogGo = dialog.Build();
            if (parent != null)
                dialogGo.transform.SetParent(parent.transform, false);
            PlannerUiKit.AttachDialogAutoFit(dialogGo);
            dialogGo.GetComponent<KScreen>()?.Activate();
        }

        /// <summary>
        /// Blueprint-style Region Scan confirmation dialog: creates a named UserCustomModule with
        /// auto-estimated & fine-tunable building uptimes, RealRanch vs FreeRange critter grouping,
        /// and one-click inclusion into the current Colony Ledger.
        /// </summary>
        public static void ShowRegionModuleDialog(
            GameObject parent,
            CatalogRepository catalog,
            List<string> enabledDlcs,
            SaveGameBridge.SaveScanSnapshot snapshot,
            Action<RegionModuleImportResult> onConfirm)
        {
            if (snapshot == null) return;
            var mergedDlcs = (enabledDlcs ?? new List<string>()).Concat(SaveGameBridge.DetectActiveDlcs()).Distinct().ToList();
            var bldMap = catalog.GetActiveBuildingMap(mergedDlcs);

            string moduleName = string.IsNullOrWhiteSpace(snapshot.SuggestedModuleName)
                ? $"框选模块 ({snapshot.RegionWidth}×{snapshot.RegionHeight})"
                : snapshot.SuggestedModuleName;
            string[] domains = { "industrial", "ranching", "farming", "hybrid" };
            int domainIdx = Math.Max(0, Array.IndexOf(domains, snapshot.SuggestedDomain ?? "industrial"));
            bool includeInLedger = true;
            bool includeWild = false;

            bool IsWildCritter(int idx) => idx >= 0 && idx < snapshot.ScannedCritters.Count &&
                snapshot.ScannedCritters[idx].Classification == SaveGameBridge.CritterScanClass.Wild;
            bool IsWildPlant(int idx) => idx >= 0 && idx < snapshot.Plants.Count && snapshot.Plants[idx].Wild;
            int CountWildEntries()
            {
                int cnt = 0;
                for (int i = 0; i < snapshot.ScannedCritters.Count; i++) if (IsWildCritter(i)) cnt++;
                for (int i = 0; i < snapshot.Plants.Count; i++) if (IsWildPlant(i)) cnt++;
                return cnt;
            }

            var selBuildings = new HashSet<int>();
            for (int i = 0; i < snapshot.ScannedBuildings.Count; i++) selBuildings.Add(i);

            var selCritters = new HashSet<int>();
            for (int i = 0; i < snapshot.ScannedCritters.Count; i++)
                if (snapshot.ScannedCritters[i].DefaultSelected) selCritters.Add(i);

            var selPlants = new HashSet<int>();
            for (int i = 0; i < snapshot.Plants.Count; i++)
                if (includeWild || !IsWildPlant(i)) selPlants.Add(i);

            var selGeysers = new HashSet<int>();
            for (int i = 0; i < snapshot.Geysers.Count; i++) selGeysers.Add(i);

            GameObject listContainer = null;
            GameObject domainBtnGo = null;
            GameObject ledgerBtnGo = null;
            GameObject wildBtnGo = null;
            GameObject summaryLblGo = null;
            GameObject dialogRootGo = null;

            void UpdateHeaderControls()
            {
                if (domainBtnGo != null)
                {
                    var t = domainBtnGo.GetComponentInChildren<LocText>();
                    if (t != null) t.SetText($"领域: <color=#38BDF8>{DomainLabelCn(domains[domainIdx])}</color>");
                }
                if (ledgerBtnGo != null)
                {
                    var t = ledgerBtnGo.GetComponentInChildren<LocText>();
                    if (t != null) t.SetText(includeInLedger ? "<color=#4ADE80>[✓] 立即计入总账</color>" : "[ ] 仅存工作台");
                }
                if (wildBtnGo != null)
                {
                    var t = wildBtnGo.GetComponentInChildren<LocText>();
                    if (t != null)
                    {
                        int wildCnt = CountWildEntries();
                        t.SetText(includeWild
                            ? $"统计野生动植物: <color=#4ADE80>开({wildCnt}组)</color>"
                            : $"统计野生动植物: <color=#94A3B8>关(已滤{wildCnt}组)</color>");
                    }
                }
                if (summaryLblGo != null)
                {
                    var t = summaryLblGo.GetComponentInChildren<LocText>();
                    if (t != null)
                    {
                        int visC = 0;
                        for (int i = 0; i < snapshot.ScannedCritters.Count; i++) if (includeWild || !IsWildCritter(i)) visC++;
                        int visP = 0;
                        for (int i = 0; i < snapshot.Plants.Count; i++) if (includeWild || !IsWildPlant(i)) visP++;
                        t.SetText($"<color=#38BDF8><b>模块内容：</b></color>建筑 {selBuildings.Count}/{snapshot.ScannedBuildings.Count} · 动物 {selCritters.Count}/{visC} · 植物 {selPlants.Count}/{visP} · 泉 {selGeysers.Count}/{snapshot.Geysers.Count}");
                    }
                }
            }

            void RebuildList()
            {
                UpdateHeaderControls();
                if (listContainer == null) return;
                ClearChildren(listContainer);

                // 1. Buildings with editable uptime & auto-duty toggle
                AddCategoryHeader(listContainer, $"框选建筑与使用率估算 ({selBuildings.Count}/{snapshot.ScannedBuildings.Count})",
                    selBuildings.Count, snapshot.ScannedBuildings.Count,
                    () => { for (int i = 0; i < snapshot.ScannedBuildings.Count; i++) selBuildings.Add(i); RebuildList(); },
                    () => { selBuildings.Clear(); RebuildList(); });
                if (snapshot.ScannedBuildings.Count == 0)
                {
                    PlannerUiKit.MakeLeftLabel("RegNoBld", "<color=#94A3B8>  框选范围内未检测到生产/物流建筑。</color>").AddTo(listContainer);
                }
                else
                {
                    for (int i = 0; i < snapshot.ScannedBuildings.Count; i++)
                    {
                        int idx = i;
                        var sb = snapshot.ScannedBuildings[idx];
                        var b = sb.Entry;
                        bool isSel = selBuildings.Contains(idx);
                        string nm = bldMap.TryGetValue(b.BuildingId, out var sp) ? sp.Name : b.BuildingId;
                        string srcColor = sb.UptimeSource == "LiveDisabled" ? "#FCA5A5"
                            : sb.UptimeSource == "FiveCycleAvg" ? "#4ADE80"
                            : sb.UptimeSource == "CurrentCycle" ? "#38BDF8"
                            : sb.UptimeSource == "FlowEstimate" ? "#38BDF8"
                            : sb.UptimeSource == "LiveActive" ? "#4ADE80" : "#94A3B8";

                        var row = PlannerUiKit.CreateHRow($"RegB_{idx}");
                        row.BackColor = PlannerUiKit.BgRow;
                        row.Margin = new RectOffset(6, 6, 3, 3);
                        row.AddChild(new PButton("Chk")
                        {
                            Text = isSel ? "<color=#4ADE80>[✓]</color>" : "[ ]",
                            Margin = new RectOffset(5, 5, 2, 2),
                            FlexSize = Vector2.zero,
                            OnClick = _ => { if (isSel) selBuildings.Remove(idx); else selBuildings.Add(idx); RebuildList(); }
                        }.SetKleiBlueStyle());

                        row.AddChild(PlannerUiKit.MakeLeftLabel("Lbl",
                            $"<b>{PlannerUiKit.CleanCnName(nm, 15)}</b> ×<b>{b.Count:0.#}</b>  <color={srcColor}>[{sb.UptimeHint}]</color>"));

                        row.AddChild(new PButton("DutyBtn")
                        {
                            Text = $"使用率:{b.UptimePercent:0.#}%",
                            ToolTip = "点击微调该设备在此模块中的稼动率/使用率",
                            Margin = new RectOffset(6, 6, 2, 2),
                            FlexSize = Vector2.zero,
                            OnClick = _ =>
                            {
                                NumberInputDialog.Show(dialogRootGo ?? parent, "微调设备使用率 (%)", $"{nm} 在模块中的运行使用率 (0-100%)：", b.UptimePercent, 0, 100, v =>
                                {
                                    b.UptimePercent = Math.Round(v, 1);
                                    b.AutoDutyFromFlow = false;
                                    sb.UseAutoDuty = false;
                                    sb.UptimeHint = "手动微调";
                                    RebuildList();
                                });
                            }
                        }.SetKleiBlueStyle());

                        row.AddChild(new PButton("AutoBtn")
                        {
                            Text = (b.AutoDutyFromFlow ?? false) ? "<color=#38BDF8>自动跟随</color>" : "固定%",
                            ToolTip = "切换：在工作台中是否按模块内供需自动跟随使用率",
                            Margin = new RectOffset(5, 5, 2, 2),
                            FlexSize = Vector2.zero,
                            OnClick = _ =>
                            {
                                bool next = !(b.AutoDutyFromFlow ?? false);
                                b.AutoDutyFromFlow = next;
                                sb.UseAutoDuty = next;
                                RebuildList();
                            }
                        }.SetKleiBlueStyle());

                        row.AddTo(listContainer);
                    }
                }

                // 2. Critters grouped into RealRanch vs FreeRangeOverflow vs Wild
                var visibleCritterIndices = new List<int>();
                int hiddenWildCritters = 0;
                for (int i = 0; i < snapshot.ScannedCritters.Count; i++)
                {
                    if (!includeWild && IsWildCritter(i)) hiddenWildCritters++;
                    else visibleCritterIndices.Add(i);
                }
                int realCnt = snapshot.ScannedCritters.Count(c => c.Classification == SaveGameBridge.CritterScanClass.RealRanch);
                string regWildCHint = hiddenWildCritters > 0 ? $" · 已滤野生{hiddenWildCritters}组" : "";
                AddCategoryHeader(listContainer, $"框选小动物 (已勾 {selCritters.Count}/{visibleCritterIndices.Count} · 真实养殖 {realCnt} 组{regWildCHint})",
                    selCritters.Count, visibleCritterIndices.Count,
                    () => { foreach (int i in visibleCritterIndices) selCritters.Add(i); RebuildList(); },
                    () => { selCritters.Clear(); RebuildList(); });
                if (visibleCritterIndices.Count == 0)
                {
                    PlannerUiKit.MakeLeftLabel("RegNoCrt", hiddenWildCritters > 0
                        ? $"<color=#94A3B8>  当前筛选下无驯化动物（已隐藏 {hiddenWildCritters} 组野生动物，可点击顶部「统计野生动植物」开启）。</color>"
                        : "<color=#94A3B8>  框选范围内未检测到成年小动物。</color>").AddTo(listContainer);
                }
                else
                {
                    foreach (int idx in visibleCritterIndices)
                    {
                        var sc = snapshot.ScannedCritters[idx];
                        var r = sc.Entry;
                        bool isSel = selCritters.Contains(idx);
                        string nm = catalog.Critters.TryGetValue(r.CritterId, out var sp) ? sp.Name : r.CritterId;
                        string dietLbl = sp?.Diets?.FirstOrDefault(d => d.Id == r.DietId)?.Label ?? "";
                        string dietTag = !string.IsNullOrEmpty(dietLbl) ? $" <color=#CBD5E1>食谱:{PlannerUiKit.CleanCnName(dietLbl, 8)}</color>" : "";

                        var row = PlannerUiKit.CreateHRow($"RegC_{idx}");
                        row.BackColor = PlannerUiKit.BgRow;
                        row.Margin = new RectOffset(6, 6, 3, 3);
                        row.AddChild(new PButton("Chk")
                        {
                            Text = isSel ? "<color=#4ADE80>[✓]</color>" : "[ ]",
                            Margin = new RectOffset(5, 5, 2, 2),
                            FlexSize = Vector2.zero,
                            OnClick = _ => { if (isSel) selCritters.Remove(idx); else selCritters.Add(idx); RebuildList(); }
                        }.SetKleiBlueStyle());
                        row.AddChild(PlannerUiKit.MakeLeftLabel("Lbl",
                            $"<b>{PlannerUiKit.CleanCnName(nm, 12)}</b> {CritterClassTag(sc.Classification)} ×<b>{r.Count:0.#}</b> 只{dietTag} <color=#94A3B8>({sc.EvidenceLabel})</color>"));
                        row.AddTo(listContainer);
                    }
                }

                // 3. Plants
                if (snapshot.Plants.Count > 0)
                {
                    var visiblePlantIndices = new List<int>();
                    int hiddenWildPlants = 0;
                    for (int i = 0; i < snapshot.Plants.Count; i++)
                    {
                        if (!includeWild && IsWildPlant(i)) hiddenWildPlants++;
                        else visiblePlantIndices.Add(i);
                    }
                    string regWildPHint = hiddenWildPlants > 0 ? $" · 已滤野生{hiddenWildPlants}组" : "";
                    AddCategoryHeader(listContainer, $"框选植物 ({selPlants.Count}/{visiblePlantIndices.Count}{regWildPHint})",
                        selPlants.Count, visiblePlantIndices.Count,
                        () => { foreach (int i in visiblePlantIndices) selPlants.Add(i); RebuildList(); },
                        () => { selPlants.Clear(); RebuildList(); });
                    if (visiblePlantIndices.Count == 0)
                    {
                        PlannerUiKit.MakeLeftLabel("RegNoPlt",
                            $"<color=#94A3B8>  当前筛选下无培育植物（已隐藏 {hiddenWildPlants} 组野生植物，可点击顶部「统计野生动植物」开启）。</color>").AddTo(listContainer);
                    }
                    else
                    {
                        foreach (int idx in visiblePlantIndices)
                        {
                            var p = snapshot.Plants[idx];
                            bool isSel = selPlants.Contains(idx);
                            string nm = catalog.Plants.TryGetValue(p.PlantId, out var sp) ? sp.Name : p.PlantId;
                            string modeTag = p.Wild
                                ? "<color=#94A3B8>[野生]</color>"
                                : ((p.FlowerPot ?? false) ? "<color=#FACC15><b>[花盆白嫖]</b></color>" : "<color=#4ADE80>[培育]</color>");
                            var row = PlannerUiKit.CreateHRow($"RegP_{idx}");
                            row.BackColor = PlannerUiKit.BgRow;
                            row.Margin = new RectOffset(6, 6, 3, 3);
                            row.AddChild(new PButton("Chk")
                            {
                                Text = isSel ? "<color=#4ADE80>[✓]</color>" : "[ ]",
                                Margin = new RectOffset(5, 5, 2, 2),
                                FlexSize = Vector2.zero,
                                OnClick = _ => { if (isSel) selPlants.Remove(idx); else selPlants.Add(idx); RebuildList(); }
                            }.SetKleiBlueStyle());
                            row.AddChild(PlannerUiKit.MakeLeftLabel("Lbl", $"<b>{PlannerUiKit.CleanCnName(nm, 16)}</b> {modeTag} ×<b>{p.Count:0.#}</b> 株"));
                            row.AddTo(listContainer);
                        }
                    }
                }

                // 4. Geysers
                if (snapshot.Geysers.Count > 0)
                {
                    AddCategoryHeader(listContainer, $"框选已分析间歇泉 ({selGeysers.Count}/{snapshot.Geysers.Count})",
                        selGeysers.Count, snapshot.Geysers.Count,
                        () => { for (int i = 0; i < snapshot.Geysers.Count; i++) selGeysers.Add(i); RebuildList(); },
                        () => { selGeysers.Clear(); RebuildList(); });
                    for (int i = 0; i < snapshot.Geysers.Count; i++)
                    {
                        int idx = i;
                        var g = snapshot.Geysers[idx];
                        bool isSel = selGeysers.Contains(idx);
                        string nm = string.IsNullOrWhiteSpace(g.CustomLabel)
                            ? (catalog.AllGeysers.TryGetValue(g.GeyserId, out var sp) ? sp.Name : g.GeyserId)
                            : g.CustomLabel;
                        var row = PlannerUiKit.CreateHRow($"RegG_{idx}");
                        row.BackColor = PlannerUiKit.BgRow;
                        row.Margin = new RectOffset(6, 6, 3, 3);
                        row.AddChild(new PButton("Chk")
                        {
                            Text = isSel ? "<color=#4ADE80>[✓]</color>" : "[ ]",
                            Margin = new RectOffset(5, 5, 2, 2),
                            FlexSize = Vector2.zero,
                            OnClick = _ => { if (isSel) selGeysers.Remove(idx); else selGeysers.Add(idx); RebuildList(); }
                        }.SetKleiBlueStyle());
                        row.AddChild(PlannerUiKit.MakeLeftLabel("Lbl", $"<b>{PlannerUiKit.CleanCnName(nm, 18)}</b> ({g.EruptionRateGs:0.#} g/s)"));
                        row.AddTo(listContainer);
                    }
                }

                PlannerUiKit.RebuildScrollLayout(listContainer);
            }

            var dialog = new PDialog("RegionModuleImportDialog")
            {
                Title = $"框选区域生成模块 ({snapshot.RegionWidth}×{snapshot.RegionHeight} 格)",
                Size = new Vector2(840f, 650f),
                MaxSize = new Vector2(880f, 690f),
                SortKey = 36f,
                DialogBackColor = PlannerUiKit.BgDialog,
                DialogClosed = opt =>
                {
                    if (opt != "confirm") return;
                    var res = new RegionModuleImportResult
                    {
                        ModuleName = string.IsNullOrWhiteSpace(moduleName) ? $"框选模块 ({snapshot.RegionWidth}×{snapshot.RegionHeight})" : moduleName.Trim(),
                        Domain = domains[domainIdx],
                        IncludeInColonyLedger = includeInLedger,
                        Buildings = selBuildings.OrderBy(i => i).Select(i => snapshot.ScannedBuildings[i].Entry).ToList(),
                        Ranches = selCritters.OrderBy(i => i).Select(i => snapshot.ScannedCritters[i].Entry).ToList(),
                        Plants = selPlants.OrderBy(i => i).Select(i => snapshot.Plants[i]).ToList(),
                        Geysers = selGeysers.OrderBy(i => i).Select(i => snapshot.Geysers[i]).ToList()
                    };
                    onConfirm?.Invoke(res);
                }
            };

            dialog.Body.Spacing = 6;
            dialog.Body.Margin = new RectOffset(10, 10, 8, 8);

            // Module Name + Domain + Include in Ledger row
            var metaRow = PlannerUiKit.CreateHRow("RegMetaRow");
            metaRow.AddChild(new PLabel("NmLbl") { Text = "<color=#CBD5E1>模块名:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            metaRow.AddChild(PlannerUiKit.CreateDarkInput("RegNameInput", moduleName, 200, (_, txt) =>
            {
                moduleName = txt ?? "";
            }, PTextField.FieldType.Text, flexRight: true, liveChange: true));

            var domBtn = new PButton("RegDomBtn")
            {
                Text = $"领域: <color=#38BDF8>{DomainLabelCn(domains[domainIdx])}</color>",
                Margin = new RectOffset(8, 8, 3, 3),
                FlexSize = Vector2.zero,
                OnClick = _ => { domainIdx = (domainIdx + 1) % domains.Length; UpdateHeaderControls(); }
            }.SetKleiBlueStyle();
            domBtn.OnRealize += go => domainBtnGo = go;
            metaRow.AddChild(domBtn);

            var ledBtn = new PButton("RegLedBtn")
            {
                Text = "<color=#4ADE80>[✓] 立即计入总账</color>",
                Margin = new RectOffset(8, 8, 3, 3),
                FlexSize = Vector2.zero,
                OnClick = _ => { includeInLedger = !includeInLedger; UpdateHeaderControls(); }
            }.SetKleiBlueStyle();
            ledBtn.OnRealize += go => ledgerBtnGo = go;
            metaRow.AddChild(ledBtn);
            dialog.Body.AddChild(metaRow);

            dialog.Body.AddChild(PlannerUiKit.MakeLeftLabel("RegHint",
                "<color=#94A3B8>已优先结合实时运行状态与模块内供需自动估算设备使用率（点击「使用率」可微调），并自动过滤散养/溢流区动物。</color>"));

            var regCtrlRow = PlannerUiKit.CreateHRow("RegCtrlRow");
            var regWildBtn = new PButton("RegWildFilterBtn")
            {
                Text = $"统计野生动植物: <color=#94A3B8>关(已滤{CountWildEntries()}组)</color>",
                ToolTip = "一键切换是否统计并显示野生动物与野生植物",
                Margin = new RectOffset(7, 7, 3, 3),
                FlexSize = Vector2.zero,
                OnClick = _ =>
                {
                    includeWild = !includeWild;
                    if (includeWild)
                    {
                        for (int i = 0; i < snapshot.ScannedCritters.Count; i++)
                            if (IsWildCritter(i)) selCritters.Add(i);
                        for (int i = 0; i < snapshot.Plants.Count; i++)
                            if (IsWildPlant(i)) selPlants.Add(i);
                    }
                    else
                    {
                        for (int i = 0; i < snapshot.ScannedCritters.Count; i++)
                            if (IsWildCritter(i)) selCritters.Remove(i);
                        for (int i = 0; i < snapshot.Plants.Count; i++)
                            if (IsWildPlant(i)) selPlants.Remove(i);
                    }
                    RebuildList();
                }
            }.SetKleiBlueStyle();
            regWildBtn.OnRealize += go => wildBtnGo = go;
            regCtrlRow.AddChild(regWildBtn);

            regCtrlRow.AddChild(new PButton("RegSelRealOnly")
            {
                Text = "仅真实养殖",
                Margin = new RectOffset(7, 7, 3, 3),
                FlexSize = Vector2.zero,
                OnClick = _ =>
                {
                    selCritters.Clear();
                    for (int i = 0; i < snapshot.ScannedCritters.Count; i++)
                        if (snapshot.ScannedCritters[i].DefaultSelected) selCritters.Add(i);
                    RebuildList();
                }
            }.SetKleiBlueStyle());

            regCtrlRow.AddChild(new PButton("RegSelAll")
            {
                Text = "全部勾选",
                Margin = new RectOffset(7, 7, 3, 3),
                FlexSize = Vector2.zero,
                OnClick = _ =>
                {
                    for (int i = 0; i < snapshot.ScannedBuildings.Count; i++) selBuildings.Add(i);
                    for (int i = 0; i < snapshot.ScannedCritters.Count; i++) if (includeWild || !IsWildCritter(i)) selCritters.Add(i);
                    for (int i = 0; i < snapshot.Plants.Count; i++) if (includeWild || !IsWildPlant(i)) selPlants.Add(i);
                    for (int i = 0; i < snapshot.Geysers.Count; i++) selGeysers.Add(i);
                    RebuildList();
                }
            }.SetKleiBlueStyle());

            regCtrlRow.AddChild(new PButton("RegSelNone")
            {
                Text = "全不选",
                Margin = new RectOffset(7, 7, 3, 3),
                FlexSize = Vector2.zero,
                OnClick = _ =>
                {
                    selBuildings.Clear();
                    selCritters.Clear();
                    selPlants.Clear();
                    selGeysers.Clear();
                    RebuildList();
                }
            }.SetKleiPinkStyle());
            dialog.Body.AddChild(regCtrlRow);

            var listPanel = new PPanel("RegListContent")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 4,
                FlexSize = Vector2.right,
                Margin = new RectOffset(6, 12, 6, 6)
            };
            listPanel.OnRealize += go =>
            {
                listContainer = go;
                PlannerUiKit.ConfigureScrollContent(go);
                RebuildList();
            };

            var scroll = new PScrollPane("RegScroll")
            {
                Child = listPanel,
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
                le.minWidth = 780f;
                le.preferredWidth = 800f;
                le.minHeight = 350f;
                le.preferredHeight = 410f;
                le.flexibleWidth = 0f;
                le.flexibleHeight = 0f;
                var srt = go.GetComponent<RectTransform>();
                if (srt != null) srt.sizeDelta = new Vector2(800f, 410f);
            };
            dialog.Body.AddChild(scroll);

            var sumLbl = PlannerUiKit.MakeLeftLabel("RegSumLbl", "统计中...");
            sumLbl.OnRealize += go =>
            {
                summaryLblGo = go;
                UpdateHeaderControls();
            };
            dialog.Body.AddChild(sumLbl);

            dialog.AddButton("confirm", "创建模块并导入", "将所选实体保存为独立模块，按勾选决定是否立即计入基地总账", PUITuning.Colors.ButtonBlueStyle);
            dialog.AddButton("cancel", "取消", "放弃本次框选");

            dialogRootGo = dialog.Build();
            if (parent != null)
                dialogRootGo.transform.SetParent(parent.transform, false);
            PlannerUiKit.AttachDialogAutoFit(dialogRootGo);
            dialogRootGo.GetComponent<KScreen>()?.Activate();
        }

        private static void ClearChildren(GameObject listContainer)
        {
            for (int i = listContainer.transform.childCount - 1; i >= 0; i--)
            {
                var child = listContainer.transform.GetChild(i).gameObject;
                child.SetActive(false);
                child.transform.SetParent(null, false);
                UnityEngine.Object.Destroy(child);
            }
        }

        private static void AddCategoryHeader(GameObject parent, string title, int selectedCount, int totalCount, System.Action onAll, System.Action onNone)
        {
            bool allSelected = totalCount > 0 && selectedCount >= totalCount;
            bool partialSelected = selectedCount > 0 && selectedCount < totalCount;
            string toggleTxt = allSelected
                ? "<color=#4ADE80>[✓]</color>"
                : (partialSelected ? "<color=#FACC15>[−]</color>" : "[ ]");

            var hdr = new PPanel($"ImpCat_{title}")
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                BackColor = PlannerUiKit.BgSectionHdr,
                Spacing = 6,
                Margin = new RectOffset(8, 8, 4, 4),
                FlexSize = Vector2.right
            };
            hdr.AddChild(new PButton("CatToggle")
            {
                Text = toggleTxt,
                ToolTip = allSelected ? "点击取消全选本栏" : "点击全选本栏",
                Margin = new RectOffset(5, 5, 2, 2),
                FlexSize = Vector2.zero,
                OnClick = _ =>
                {
                    if (allSelected) onNone?.Invoke();
                    else onAll?.Invoke();
                }
            }.SetKleiBlueStyle());
            hdr.AddChild(new PLabel("T")
            {
                Text = $"<b><color=#38BDF8>{title}</color></b>",
                TextAlignment = TextAnchor.MiddleLeft,
                TextStyle = PUITuning.Fonts.TextLightStyle,
                FlexSize = Vector2.right
            });
            hdr.AddChild(new PButton("All")
            {
                Text = allSelected ? "<color=#4ADE80>全选本栏</color>" : "全选本栏",
                Margin = new RectOffset(6, 6, 2, 2),
                FlexSize = Vector2.zero,
                OnClick = _ => onAll?.Invoke()
            }.SetKleiBlueStyle());
            hdr.AddChild(new PButton("None")
            {
                Text = selectedCount == 0 ? "<color=#94A3B8>取消本栏</color>" : "取消本栏",
                Margin = new RectOffset(6, 6, 2, 2),
                FlexSize = Vector2.zero,
                OnClick = _ => onNone?.Invoke()
            }.SetKleiPinkStyle());
            hdr.AddTo(parent);
        }
    }
}
