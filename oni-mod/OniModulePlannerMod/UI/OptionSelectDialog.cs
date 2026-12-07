using System;
using System.Collections.Generic;
using PeterHan.PLib.UI;
using UnityEngine;
using UnityEngine.UI;

namespace OniModulePlannerMod.UI
{
    public sealed class SelectChoice
    {
        public string Value { get; set; }
        public string Label { get; set; }
        public string Description { get; set; }
    }

    public static class OptionSelectDialog
    {
        public static void Show(
            GameObject parent,
            string title,
            List<SelectChoice> choices,
            string currentValue,
            Action<SelectChoice> onSelect)
        {
            if (choices == null || choices.Count == 0)
                return;

            GameObject dialogGo = null;
            bool needScroll = choices.Count > 8;
            float estHeight = needScroll ? 440f : Mathf.Clamp(115f + choices.Count * 48f, 180f, 460f);

            var dialog = new PDialog("OptionSelectDialog")
            {
                Title = title,
                Size = new Vector2(480f, estHeight),
                MaxSize = new Vector2(540f, 500f),
                SortKey = 38f,
                DialogBackColor = new Color(0.09f, 0.12f, 0.17f, 0.98f)
            };

            dialog.Body.Spacing = 6;
            dialog.Body.Margin = new RectOffset(10, 10, 8, 8);

            var listPanel = new PPanel("ChoicesList")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 4,
                FlexSize = Vector2.right,
                Margin = new RectOffset(2, needScroll ? 10 : 2, 2, 2)
            };

            for (int i = 0; i < choices.Count; i++)
            {
                var choice = choices[i];
                bool isCurrent = string.Equals(choice.Value ?? "", currentValue ?? "", StringComparison.Ordinal);

                var row = new PPanel($"Choice_{i}")
                {
                    Direction = PanelDirection.Horizontal,
                    Alignment = TextAnchor.MiddleLeft,
                    Spacing = 8,
                    Margin = new RectOffset(8, 8, 5, 5),
                    BackColor = isCurrent
                        ? new Color(0.18f, 0.28f, 0.42f, 0.98f)
                        : new Color(0.14f, 0.18f, 0.25f, 0.96f),
                    FlexSize = Vector2.right
                };

                var col = new PPanel("TxtCol")
                {
                    Direction = PanelDirection.Vertical,
                    Alignment = TextAnchor.UpperLeft,
                    Spacing = 1,
                    FlexSize = Vector2.right
                };
                col.AddChild(new PLabel("Lbl")
                {
                    Text = isCurrent
                        ? $"<color=#FACC15><b>[当前] {choice.Label}</b></color>"
                        : $"<b>{choice.Label}</b>",
                    TextAlignment = TextAnchor.MiddleLeft,
                    TextStyle = PUITuning.Fonts.TextLightStyle,
                    FlexSize = Vector2.right
                });
                if (!string.IsNullOrEmpty(choice.Description))
                {
                    col.AddChild(new PLabel("Desc")
                    {
                        Text = $"<color=#94A3B8>{choice.Description}</color>",
                        TextAlignment = TextAnchor.MiddleLeft,
                        TextStyle = PUITuning.Fonts.TextLightStyle,
                        FlexSize = Vector2.right
                    });
                }
                row.AddChild(col);

                row.AddChild(new PButton("SelBtn")
                {
                    Text = isCurrent ? "保持" : "选择",
                    Margin = new RectOffset(10, 10, 4, 4),
                    FlexSize = Vector2.zero,
                    OnClick = _ =>
                    {
                        onSelect?.Invoke(choice);
                        if (dialogGo != null)
                            UnityEngine.Object.Destroy(dialogGo);
                    }
                }.SetKleiBlueStyle());

                listPanel.AddChild(row);
            }

            if (needScroll)
            {
                listPanel.OnRealize += go =>
                {
                    PlannerUiKit.ConfigureScrollContent(go);
                    PlannerUiKit.RebuildScrollLayout(go);
                };
                var scroll = new PScrollPane("ChoicesScroll")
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
                    le.minWidth = 440f;
                    le.preferredWidth = 450f;
                    le.minHeight = 280f;
                    le.preferredHeight = 320f;
                    le.flexibleWidth = 0f;
                    le.flexibleHeight = 0f;
                };
                dialog.Body.AddChild(scroll);
            }
            else
            {
                dialog.Body.AddChild(listPanel);
            }

            dialog.AddButton("cancel", "取消", "关闭选择菜单");

            dialogGo = dialog.Build();
            if (parent != null)
                dialogGo.transform.SetParent(parent.transform, false);
            PlannerUiKit.AttachDialogAutoFit(dialogGo);
            var rt = dialogGo.GetComponent<RectTransform>();
            if (rt != null)
            {
                rt.anchoredPosition = Vector2.zero;
                LayoutRebuilder.ForceRebuildLayoutImmediate(rt);
            }
            dialogGo.GetComponent<KScreen>()?.Activate();
        }
    }
}
