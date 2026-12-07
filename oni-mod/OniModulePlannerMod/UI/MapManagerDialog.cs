using System;
using System.Collections.Generic;
using System.Linq;
using OniModulePlannerMod.Services;
using PeterHan.PLib.UI;
using UnityEngine;
using UnityEngine.UI;

namespace OniModulePlannerMod.UI
{
    public static class MapManagerDialog
    {
        public static void Show(
            GameObject parent,
            UserModuleStore store,
            System.Action<string> onChanged)
        {
            GameObject listContainer = null;
            GameObject dialogGo = null;
            string newMapName = "";

            void RebuildList()
            {
                if (listContainer == null) return;
                for (int i = listContainer.transform.childCount - 1; i >= 0; i--)
                {
                    var ch = listContainer.transform.GetChild(i).gameObject;
                    ch.SetActive(false);
                    ch.transform.SetParent(null, false);
                    UnityEngine.Object.Destroy(ch);
                }

                store.SyncActiveMapFromDocument();
                var activeId = store.ActiveMap.Id;

                // Section 1: Saved Maps / Colonies
                PlannerUiKit.MakeLeftLabel("Sec1", $"<b><color=#38BDF8>已保存的地图 / 星球配置 ({store.Document.Maps.Count})</color></b>").AddTo(listContainer);

                foreach (var map in store.Document.Maps.ToList())
                {
                    var cap = map;
                    bool isActive = cap.Id == activeId;
                    var row = new PPanel($"MapRow_{cap.Id}")
                    {
                        Direction = PanelDirection.Horizontal,
                        Alignment = TextAnchor.MiddleLeft,
                        Spacing = 6,
                        Margin = new RectOffset(8, 8, 5, 5),
                        BackColor = isActive ? PlannerUiKit.BgRowActive : PlannerUiKit.BgRow,
                        FlexSize = Vector2.right
                    };

                    var info = new PPanel("Info")
                    {
                        Direction = PanelDirection.Vertical,
                        Alignment = TextAnchor.UpperLeft,
                        Spacing = 2,
                        FlexSize = Vector2.right
                    };
                    string bindTag = cap.WorldId.HasValue
                        ? $" <color=#38BDF8>[绑定存档星球 #{cap.WorldId.Value}]</color>"
                        : " <color=#94A3B8>[全星系 / 手动]</color>";
                    info.AddChild(PlannerUiKit.MakeLeftLabel("Nm",
                        (isActive ? $"<color=#FACC15><b>[当前] {cap.Name}</b></color>" : $"<b>{cap.Name}</b>") + bindTag));
                    int pop = (cap.Duplicants?.NormalCount ?? 0) + (cap.Duplicants?.BionicCount ?? 0);
                    info.AddChild(PlannerUiKit.MakeLeftLabel("Sub",
                        $"<color=#94A3B8>人口 {pop} · 建筑 {cap.Buildings?.Count ?? 0} · 动物 {cap.Ranches?.Count ?? 0} · 植物 {cap.Plants?.Count ?? 0} · 泉 {cap.Geysers?.Count ?? 0}</color>"));
                    row.AddChild(info);

                    if (!isActive)
                    {
                        row.AddChild(new PButton("SwBtn")
                        {
                            Text = "切换",
                            Margin = new RectOffset(8, 8, 3, 3),
                            OnClick = _ =>
                            {
                                store.SwitchMap(cap.Id);
                                onChanged?.Invoke($"已切换至地图「{cap.Name}」。");
                                if (dialogGo != null) UnityEngine.Object.Destroy(dialogGo);
                            }
                        }.SetKleiBlueStyle());
                    }

                    row.AddChild(new PButton("RenBtn")
                    {
                        Text = "重命名",
                        Margin = new RectOffset(6, 6, 3, 3),
                        OnClick = _ =>
                        {
                            TextInputDialog.Show(parent, "重命名地图", "地图名称：", cap.Name, next =>
                            {
                                store.RenameMap(cap.Id, next);
                                RebuildList();
                                onChanged?.Invoke($"已将地图重命名为「{next}」。");
                            });
                        }
                    }.SetKleiBlueStyle());

                    if (store.Document.Maps.Count > 1)
                    {
                        row.AddChild(new PButton("DelBtn")
                        {
                            Text = "删",
                            Margin = new RectOffset(6, 6, 3, 3),
                            OnClick = _ =>
                            {
                                store.DeleteMap(cap.Id);
                                RebuildList();
                                onChanged?.Invoke($"已删除地图「{cap.Name}」。");
                            }
                        }.SetKleiPinkStyle());
                    }

                    row.AddTo(listContainer);
                }

                // Section 2: Discovered ONI Worlds in current save
                var worlds = SaveGameBridge.GetDiscoveredWorlds();
                if (worlds.Count > 0)
                {
                    PlannerUiKit.MakeLeftLabel("Sec2", $"<b><color=#4ADE80>当前存档已探索星球 ({worlds.Count}) — 点击绑定并独立扫描</color></b>").AddTo(listContainer);

                    // All-Worlds option
                    var allRow = new PPanel("WorldAll")
                    {
                        Direction = PanelDirection.Horizontal,
                        Alignment = TextAnchor.MiddleLeft,
                        Spacing = 6,
                        Margin = new RectOffset(8, 8, 4, 4),
                        BackColor = PlannerUiKit.BgKpiTile,
                        FlexSize = Vector2.right
                    };
                    allRow.AddChild(PlannerUiKit.MakeLeftLabel("L", "<b>全星系总览</b> <color=#94A3B8>（汇总当前存档全部小行星）</color>"));
                    allRow.AddChild(new PButton("UseAll")
                    {
                        Text = "切换/创建",
                        Margin = new RectOffset(8, 8, 3, 3),
                        OnClick = _ =>
                        {
                            var m = store.SwitchOrCreateWorldMap("全星系总览", null);
                            onChanged?.Invoke($"已切换至「{m.Name}」（扫描将统计全部星球）。");
                            if (dialogGo != null) UnityEngine.Object.Destroy(dialogGo);
                        }
                    }.SetKleiBlueStyle());
                    allRow.AddTo(listContainer);

                    foreach (var w in worlds)
                    {
                        var capW = w;
                        var wRow = new PPanel($"World_{capW.WorldId}")
                        {
                            Direction = PanelDirection.Horizontal,
                            Alignment = TextAnchor.MiddleLeft,
                            Spacing = 6,
                            Margin = new RectOffset(8, 8, 4, 4),
                            BackColor = PlannerUiKit.BgKpiTile,
                            FlexSize = Vector2.right
                        };
                        wRow.AddChild(PlannerUiKit.MakeLeftLabel("L", $"<b>{capW.Name}</b> <color=#94A3B8>(WorldId #{capW.WorldId})</color>"));
                        wRow.AddChild(new PButton("UseW")
                        {
                            Text = "切换并绑定",
                            Margin = new RectOffset(8, 8, 3, 3),
                            OnClick = _ =>
                            {
                                var m = store.SwitchOrCreateWorldMap(capW.Name, capW.WorldId);
                                onChanged?.Invoke($"已切换至星球「{m.Name}」（总账一键扫描将仅统计此星球）。");
                                if (dialogGo != null) UnityEngine.Object.Destroy(dialogGo);
                            }
                        }.SetKleiBlueStyle());
                        wRow.AddTo(listContainer);
                    }
                }

                PlannerUiKit.RebuildScrollLayout(listContainer);
            }

            var dialog = new PDialog("MapManagerDialog")
            {
                Title = "多地图 / 星球切换与管理",
                Size = new Vector2(680f, 560f),
                MaxSize = new Vector2(720f, 600f),
                SortKey = 35f,
                DialogBackColor = PlannerUiKit.BgDialog
            };

            dialog.Body.Spacing = 6;
            dialog.Body.Margin = new RectOffset(10, 10, 8, 8);

            // Create new manual map bar
            var addRow = PlannerUiKit.CreateHRow("AddMapRow", 6);
            addRow.AddChild(new PLabel("AddLbl") { Text = "<color=#94A3B8>新建地图:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            addRow.AddChild(PlannerUiKit.CreateDarkInput("NewMapBox", "", 220, (_, txt) => newMapName = txt ?? "", PTextField.FieldType.Text, flexRight: true));
            addRow.AddChild(new PButton("AddMapBtn")
            {
                Text = "+ 新建地图",
                Margin = new RectOffset(8, 8, 3, 3),
                OnClick = _ =>
                {
                    var created = store.CreateMap(string.IsNullOrWhiteSpace(newMapName) ? null : newMapName, null);
                    onChanged?.Invoke($"已新建并切换至地图「{created.Name}」。");
                    if (dialogGo != null) UnityEngine.Object.Destroy(dialogGo);
                }
            }.SetKleiBlueStyle());
            dialog.Body.AddChild(addRow);

            var listPanel = new PPanel("MapList")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 5,
                Margin = new RectOffset(6, 12, 6, 6),
                FlexSize = Vector2.right
            };
            listPanel.OnRealize += go =>
            {
                listContainer = go;
                PlannerUiKit.ConfigureScrollContent(go);
                RebuildList();
            };

            var scroll = new PScrollPane("MapScroll")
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
                le.minWidth = 620f;
                le.preferredWidth = 640f;
                le.minHeight = 360f;
                le.preferredHeight = 400f;
                le.flexibleWidth = 0f;
                le.flexibleHeight = 0f;
                var srt = go.GetComponent<RectTransform>();
                if (srt != null) srt.sizeDelta = new Vector2(640f, 400f);
            };
            dialog.Body.AddChild(scroll);

            dialog.AddButton("close", "完成", "关闭地图管理窗口");

            dialogGo = dialog.Build();
            if (parent != null)
                dialogGo.transform.SetParent(parent.transform, false);
            PlannerUiKit.AttachDialogAutoFit(dialogGo);
            dialogGo.GetComponent<KScreen>()?.Activate();
        }
    }

    public static class TextInputDialog
    {
        public static void Show(
            GameObject parent,
            string title,
            string label,
            string initialValue,
            Action<string> onConfirm)
        {
            string valStr = initialValue ?? "";
            var dialog = new PDialog("TextInputDialog")
            {
                Title = title,
                Size = new Vector2(400f, 180f),
                SortKey = 37f,
                DialogBackColor = PlannerUiKit.BgDialog,
                DialogClosed = opt =>
                {
                    if (opt == "ok" && !string.IsNullOrWhiteSpace(valStr))
                        onConfirm?.Invoke(valStr.Trim());
                }
            };

            dialog.Body.Spacing = 8;
            dialog.Body.Margin = new RectOffset(12, 12, 10, 10);

            var row = PlannerUiKit.CreateHRow("TxtRow", 8);
            row.AddChild(new PLabel("Lbl") { Text = label, TextStyle = PUITuning.Fonts.TextLightStyle });
            row.AddChild(PlannerUiKit.CreateDarkInput("Val", valStr, 180, (_, txt) => valStr = txt ?? "", PTextField.FieldType.Text, flexRight: true));
            dialog.Body.AddChild(row);

            dialog.AddButton("ok", "确定", "保存名称", PUITuning.Colors.ButtonBlueStyle);
            dialog.AddButton("cancel", "取消", "放弃修改");

            var go = dialog.Build();
            if (parent != null)
                go.transform.SetParent(parent.transform, false);
            PlannerUiKit.AttachDialogAutoFit(go);
            go.GetComponent<KScreen>()?.Activate();
        }
    }
}
