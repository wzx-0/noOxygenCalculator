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

    public static class SaveImportDialog
    {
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
            var bldMap = catalog.GetActiveBuildingMap(enabledDlcs);

            bool replaceMode = false; // default: merge & deduplicate, preserve existing data
            bool selDupes = showDupes && (snapshot.NormalDupes + snapshot.BionicDupes + snapshot.Flydos > 0);

            var selBuildings = new HashSet<int>();
            if (showBuildings)
                for (int i = 0; i < snapshot.Buildings.Count; i++) selBuildings.Add(i);

            var selRanches = new HashSet<int>();
            if (showRanches)
                for (int i = 0; i < snapshot.Ranches.Count; i++) selRanches.Add(i);

            var selPlants = new HashSet<int>();
            if (showPlants)
                for (int i = 0; i < snapshot.Plants.Count; i++) selPlants.Add(i);

            var selGeysers = new HashSet<int>();
            if (showGeysers)
                for (int i = 0; i < snapshot.Geysers.Count; i++) selGeysers.Add(i);

            GameObject listContainer = null;
            GameObject modeBtnGo = null;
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
                    x.TameHappy == r.TameHappy);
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
                if (summaryLblGo != null)
                {
                    var t = summaryLblGo.GetComponentInChildren<LocText>();
                    if (t != null)
                    {
                        var parts = new List<string>();
                        if (showDupes) parts.Add(selDupes ? "人口:同步" : "人口:跳过");
                        if (showBuildings) parts.Add($"建筑 {selBuildings.Count}/{snapshot.Buildings.Count}");
                        if (showRanches) parts.Add($"动物 {selRanches.Count}/{snapshot.Ranches.Count}");
                        if (showPlants) parts.Add($"植物 {selPlants.Count}/{snapshot.Plants.Count}");
                        if (showGeysers) parts.Add($"间歇泉 {selGeysers.Count}/{snapshot.Geysers.Count}");
                        t.SetText($"<color=#38BDF8><b>已勾选：</b></color>{string.Join(" · ", parts)}");
                    }
                }
            }

            void RebuildList()
            {
                UpdateHeaderSummary();
                if (listContainer == null) return;

                for (int i = listContainer.transform.childCount - 1; i >= 0; i--)
                {
                    var child = listContainer.transform.GetChild(i).gameObject;
                    child.SetActive(false);
                    child.transform.SetParent(null, false);
                    UnityEngine.Object.Destroy(child);
                }

                // 1. Duplicants
                if (showDupes)
                {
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

                // 2. Buildings
                if (showBuildings)
                {
                    AddCategoryHeader(listContainer, $"生产建筑 ({selBuildings.Count}/{snapshot.Buildings.Count})",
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
                            bool isSel = selBuildings.Contains(idx);
                            bool dup = IsExistingBuilding(b, out double oldC);
                            string nm = bldMap.TryGetValue(b.BuildingId, out var sp) ? sp.Name : b.BuildingId;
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
                            row.AddChild(PlannerUiKit.MakeLeftLabel("Lbl", $"<b>{PlannerUiKit.CleanCnName(nm, 18)}</b> ×<b>{b.Count:0.#}</b> 台  {tag}"));
                            row.AddTo(listContainer);
                        }
                    }
                }

                // 3. Critters
                if (showRanches)
                {
                    AddCategoryHeader(listContainer, $"小动物 ({selRanches.Count}/{snapshot.Ranches.Count})",
                        () => { for (int i = 0; i < snapshot.Ranches.Count; i++) selRanches.Add(i); RebuildList(); },
                        () => { selRanches.Clear(); RebuildList(); });
                    if (snapshot.Ranches.Count == 0)
                    {
                        PlannerUiKit.MakeLeftLabel("NoCrt", "<color=#94A3B8>  未扫描到成年小动物。</color>").AddTo(listContainer);
                    }
                    else
                    {
                        for (int i = 0; i < snapshot.Ranches.Count; i++)
                        {
                            int idx = i;
                            var r = snapshot.Ranches[idx];
                            bool isSel = selRanches.Contains(idx);
                            bool dup = IsExistingRanch(r, out double oldC);
                            string nm = catalog.Critters.TryGetValue(r.CritterId, out var sp) ? sp.Name : r.CritterId;
                            string tameTag = r.TameHappy ? "<color=#38BDF8>[驯化]</color>" : "<color=#94A3B8>[野生]</color>";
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
                            row.AddChild(PlannerUiKit.MakeLeftLabel("Lbl", $"<b>{PlannerUiKit.CleanCnName(nm, 16)}</b> {tameTag} ×<b>{r.Count:0.#}</b> 只  {tag}"));
                            row.AddTo(listContainer);
                        }
                    }
                }

                // 4. Plants (explicitly labels [花盆白嫖] / [培育] / [野生]!)
                if (showPlants)
                {
                    AddCategoryHeader(listContainer, $"农作物与植物 ({selPlants.Count}/{snapshot.Plants.Count})",
                        () => { for (int i = 0; i < snapshot.Plants.Count; i++) selPlants.Add(i); RebuildList(); },
                        () => { selPlants.Clear(); RebuildList(); });
                    if (snapshot.Plants.Count == 0)
                    {
                        PlannerUiKit.MakeLeftLabel("NoPlt", "<color=#94A3B8>  未扫描到可识别植物。</color>").AddTo(listContainer);
                    }
                    else
                    {
                        for (int i = 0; i < snapshot.Plants.Count; i++)
                        {
                            int idx = i;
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

                // 5. Geysers
                if (showGeysers)
                {
                    AddCategoryHeader(listContainer, $"已分析间歇泉 ({selGeysers.Count}/{snapshot.Geysers.Count})",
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
                Size = new Vector2(780f, 620f),
                MaxSize = new Vector2(820f, 660f),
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

            // Top scope + mode + quick select bar
            dialog.Body.AddChild(PlannerUiKit.MakeLeftLabel("ScopeInfo",
                $"<color=#CBD5E1>扫描范围：<b>{scopeLabel}</b>（已自动识别花盆白嫖 / 培育 / 野生状态，可按需勾选后落入）</color>"));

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

            ctrlRow.AddChild(new PButton("SelAll")
            {
                Text = "全部勾选",
                Margin = new RectOffset(7, 7, 3, 3),
                FlexSize = Vector2.zero,
                OnClick = _btn =>
                {
                    selDupes = showDupes && (snapshot.NormalDupes + snapshot.BionicDupes + snapshot.Flydos > 0);
                    if (showBuildings) for (int i = 0; i < snapshot.Buildings.Count; i++) selBuildings.Add(i);
                    if (showRanches) for (int i = 0; i < snapshot.Ranches.Count; i++) selRanches.Add(i);
                    if (showPlants) for (int i = 0; i < snapshot.Plants.Count; i++) selPlants.Add(i);
                    if (showGeysers) for (int i = 0; i < snapshot.Geysers.Count; i++) selGeysers.Add(i);
                    RebuildList();
                }
            }.SetKleiBlueStyle());

            ctrlRow.AddChild(new PButton("SelNewOnly")
            {
                Text = "仅勾选新增",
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
                            if (!IsExistingRanch(snapshot.Ranches[i], out double _)) selRanches.Add(i);
                    if (showPlants)
                        for (int i = 0; i < snapshot.Plants.Count; i++)
                            if (!IsExistingPlant(snapshot.Plants[i], out double _)) selPlants.Add(i);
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
                le.minWidth = 720f;
                le.preferredWidth = 740f;
                le.minHeight = 360f;
                le.preferredHeight = 410f;
                le.flexibleWidth = 0f;
                le.flexibleHeight = 0f;
                var srt = go.GetComponent<RectTransform>();
                if (srt != null) srt.sizeDelta = new Vector2(740f, 410f);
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

        private static void AddCategoryHeader(GameObject parent, string title, System.Action onAll, System.Action onNone)
        {
            var hdr = new PPanel($"ImpCat_{title}")
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                BackColor = PlannerUiKit.BgSectionHdr,
                Spacing = 6,
                Margin = new RectOffset(8, 8, 4, 4),
                FlexSize = Vector2.right
            };
            hdr.AddChild(new PLabel("T")
            {
                Text = $"<b><color=#38BDF8>| {title}</color></b>",
                TextAlignment = TextAnchor.MiddleLeft,
                TextStyle = PUITuning.Fonts.TextLightStyle,
                FlexSize = Vector2.right
            });
            hdr.AddChild(new PButton("All")
            {
                Text = "全选",
                Margin = new RectOffset(6, 6, 2, 2),
                FlexSize = Vector2.zero,
                OnClick = _ => onAll?.Invoke()
            }.SetKleiBlueStyle());
            hdr.AddChild(new PButton("None")
            {
                Text = "取消",
                Margin = new RectOffset(6, 6, 2, 2),
                FlexSize = Vector2.zero,
                OnClick = _ => onNone?.Invoke()
            }.SetKleiPinkStyle());
            hdr.AddTo(parent);
        }
    }
}
