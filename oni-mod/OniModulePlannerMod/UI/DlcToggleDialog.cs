using System;
using System.Collections.Generic;
using System.Linq;
using OniModulePlannerMod.Services;
using PeterHan.PLib.UI;
using UnityEngine;
using UnityEngine.UI;

namespace OniModulePlannerMod.UI
{
    public static class DlcToggleDialog
    {
        public static void Show(
            GameObject parent,
            CatalogRepository catalog,
            UserModuleStore store,
            System.Action onChanged)
        {
            GameObject listContainer = null;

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

                var enabled = store.Document.EnabledDlcs ?? new List<string> { "base" };
                var dlcs = catalog.Raw?.Dlcs ?? new List<Models.DlcInfo>();

                void AddGroup(string title, IEnumerable<Models.DlcInfo> items)
                {
                    new PLabel($"Hdr_{title}")
                    {
                        Text = $"<b><color=#38BDF8>{title}</color></b>",
                        TextAlignment = TextAnchor.MiddleLeft,
                        TextStyle = PUITuning.Fonts.TextLightStyle,
                        FlexSize = Vector2.right
                    }.AddTo(listContainer);

                    foreach (var d in items)
                    {
                        var cap = d;
                        bool active = enabled.Contains(cap.Id);
                        var row = new PPanel($"DlcRow_{cap.Id}")
                        {
                            Direction = PanelDirection.Horizontal,
                            Alignment = TextAnchor.MiddleLeft,
                            Spacing = 8,
                            Margin = new RectOffset(8, 8, 5, 5),
                            BackColor = active ? new Color(0.14f, 0.21f, 0.30f, 0.96f) : new Color(0.11f, 0.14f, 0.20f, 0.96f),
                            FlexSize = Vector2.right
                        };

                        var info = new PPanel("Info")
                        {
                            Direction = PanelDirection.Vertical,
                            Alignment = TextAnchor.UpperLeft,
                            Spacing = 2,
                            FlexSize = Vector2.right
                        };
                        info.AddChild(new PLabel("Nm")
                        {
                            Text = $"<b>{(active ? "<color=#4ADE80>[已启]</color> " : "<color=#94A3B8>[关闭]</color> ")}{cap.Name}</b> ({cap.EnName})",
                            TextAlignment = TextAnchor.MiddleLeft,
                            TextStyle = PUITuning.Fonts.TextLightStyle,
                            FlexSize = Vector2.right
                        });
                        if (!string.IsNullOrEmpty(cap.Description))
                        {
                            info.AddChild(new PLabel("Desc")
                            {
                                Text = $"<color=#94A3B8>{cap.Description}</color>",
                                TextAlignment = TextAnchor.MiddleLeft,
                                TextStyle = PUITuning.Fonts.TextLightStyle,
                                FlexSize = Vector2.right
                            });
                        }
                        row.AddChild(info);

                        if (cap.Locked || cap.Id == "base")
                        {
                            row.AddChild(new PLabel("Locked")
                            {
                                Text = "<color=#94A3B8>必选</color>",
                                TextStyle = PUITuning.Fonts.TextLightStyle
                            });
                        }
                        else
                        {
                            var btn = new PButton("Tog")
                            {
                                Text = active ? "关闭" : "启用",
                                Margin = new RectOffset(10, 10, 4, 4),
                                OnClick = _ =>
                                {
                                    store.ToggleDlc(cap.Id);
                                    RebuildList();
                                    onChanged?.Invoke();
                                }
                            };
                            if (active) btn.SetKleiPinkStyle(); else btn.SetKleiBlueStyle();
                            row.AddChild(btn);
                        }
                        row.AddTo(listContainer);
                    }
                }

                AddGroup("官方版本与 DLC", dlcs.Where(x => !x.IsMod));
                var mods = dlcs.Where(x => x.IsMod).ToList();
                if (mods.Count > 0)
                    AddGroup("可选扩展模组 (MOD)", mods);
                PlannerUiKit.RebuildScrollLayout(listContainer);
            }

            var dialog = new PDialog("DlcToggleDialog")
            {
                Title = "版本、DLC 与工业革命 MOD 开关",
                Size = new Vector2(640f, 520f),
                MaxSize = new Vector2(680f, 560f),
                SortKey = 35f,
                DialogBackColor = new Color(0.09f, 0.12f, 0.17f, 0.98f),
                DialogClosed = opt =>
                {
                    if (opt == "detect")
                    {
                        var detected = SaveGameBridge.DetectActiveDlcs();
                        if (detected.Count > 0)
                            store.SyncEnabledDlcs(detected);
                        onChanged?.Invoke();
                    }
                }
            };

            dialog.Body.Spacing = 6;
            dialog.Body.Margin = new RectOffset(10, 10, 8, 8);

            var listPanel = new PPanel("DlcList")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 5,
                Margin = new RectOffset(4, 12, 4, 4),
                FlexSize = Vector2.right
            };
            listPanel.OnRealize += go =>
            {
                listContainer = go;
                PlannerUiKit.ConfigureScrollContent(go);
                RebuildList();
                PlannerUiKit.RebuildScrollLayout(go);
            };

            var scroll = new PScrollPane("DlcScroll")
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
                le.minWidth = 580f;
                le.preferredWidth = 600f;
                le.minHeight = 360f;
                le.preferredHeight = 400f;
                le.flexibleWidth = 0f;
                le.flexibleHeight = 0f;
                var srt = go.GetComponent<RectTransform>();
                if (srt != null) srt.sizeDelta = new Vector2(600f, 400f);
            };
            dialog.Body.AddChild(scroll);

            dialog.AddButton("detect", "按当前存档重测 DLC", "从当前游戏存档自动同步官方 DLC 开关", PUITuning.Colors.ButtonBlueStyle);
            dialog.AddButton("close", "完成", "关闭窗口");

            var dialogGo = dialog.Build();
            if (parent != null)
                dialogGo.transform.SetParent(parent.transform, false);
            PlannerUiKit.AttachDialogAutoFit(dialogGo);
            dialogGo.GetComponent<KScreen>()?.Activate();
        }
    }

    public static class InfoModalDialog
    {
        public static void Show(
            GameObject parent,
            string title,
            IEnumerable<string> lines,
            string copyText = null,
            string copyLabel = "复制文本")
        {
            var dialog = new PDialog("InfoModalDialog")
            {
                Title = title,
                Size = new Vector2(700f, 500f),
                MaxSize = new Vector2(760f, 560f),
                SortKey = 36f,
                DialogBackColor = new Color(0.09f, 0.12f, 0.17f, 0.98f),
                DialogClosed = opt =>
                {
                    if (opt == "copy" && !string.IsNullOrEmpty(copyText))
                        GUIUtility.systemCopyBuffer = copyText;
                }
            };

            dialog.Body.Spacing = 6;
            dialog.Body.Margin = new RectOffset(10, 10, 8, 8);

            var content = new PPanel("InfoContent")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 4,
                Margin = new RectOffset(6, 12, 6, 6),
                FlexSize = Vector2.right
            };

            foreach (var line in lines)
            {
                if (string.IsNullOrEmpty(line)) continue;
                content.AddChild(PlannerUiKit.MakeLeftLabel("Line", line));
            }
            content.OnRealize += go =>
            {
                PlannerUiKit.ConfigureScrollContent(go);
                PlannerUiKit.RebuildScrollLayout(go);
            };

            var scroll = new PScrollPane("InfoScroll")
            {
                Child = content,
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
                le.minWidth = 640f;
                le.preferredWidth = 660f;
                le.minHeight = 340f;
                le.preferredHeight = 380f;
                le.flexibleWidth = 0f;
                le.flexibleHeight = 0f;
                var srt = go.GetComponent<RectTransform>();
                if (srt != null) srt.sizeDelta = new Vector2(660f, 380f);
            };
            dialog.Body.AddChild(scroll);

            if (!string.IsNullOrEmpty(copyText))
                dialog.AddButton("copy", copyLabel, "复制到系统剪贴板", PUITuning.Colors.ButtonBlueStyle);
            dialog.AddButton("close", "关闭", "关闭窗口");

            var dialogGo = dialog.Build();
            if (parent != null)
                dialogGo.transform.SetParent(parent.transform, false);
            PlannerUiKit.AttachDialogAutoFit(dialogGo);
            dialogGo.GetComponent<KScreen>()?.Activate();
        }
    }
}
