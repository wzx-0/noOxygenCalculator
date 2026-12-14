using System;
using System.Collections.Generic;
using PeterHan.PLib.UI;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace OniModulePlannerMod.UI
{
    public sealed class SelectChoice
    {
        public string Value { get; set; }
        public string Label { get; set; }
        public string Description { get; set; }
        public string SearchText { get; set; }
        public bool Highlight { get; set; }
        public bool SearchOnly { get; set; }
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
            bool hasSearchOnly = false;
            int defaultVisibleCount = 0;
            for (int i = 0; i < choices.Count; i++)
            {
                if (choices[i].SearchOnly) hasSearchOnly = true;
                else defaultVisibleCount++;
            }
            bool needSearch = defaultVisibleCount > 5 || hasSearchOnly;
            bool needScroll = defaultVisibleCount > 7 || needSearch;
            float estHeight = needScroll ? (needSearch ? 500f : 450f) : Mathf.Clamp(115f + defaultVisibleCount * 48f, 180f, 480f);

            var dialog = new PDialog("OptionSelectDialog")
            {
                Title = title,
                Size = new Vector2(540f, estHeight),
                MaxSize = new Vector2(640f, 560f),
                SortKey = 38f,
                DialogBackColor = new Color(0.09f, 0.12f, 0.17f, 0.98f)
            };

            dialog.Body.Spacing = 6;
            dialog.Body.Margin = new RectOffset(10, 10, 8, 8);

            var rowEntries = new List<(GameObject Go, string Haystack, bool SearchOnly)>(choices.Count);
            GameObject listPanelGo = null;
            GameObject emptyLabelGo = null;
            GameObject countLabelGo = null;
            GameObject searchFieldGo = null;

            Action<string> applyFilter = query =>
            {
                string q = (query ?? "").Trim();
                bool hasQuery = !string.IsNullOrEmpty(q);
                int visibleCount = 0;
                for (int i = 0; i < rowEntries.Count; i++)
                {
                    var item = rowEntries[i];
                    if (item.Go == null) continue;
                    bool match = hasQuery
                        ? item.Haystack.IndexOf(q, StringComparison.OrdinalIgnoreCase) >= 0
                        : !item.SearchOnly;
                    item.Go.SetActive(match);
                    if (match) visibleCount++;
                }
                if (emptyLabelGo != null)
                    emptyLabelGo.SetActive(visibleCount == 0);
                if (countLabelGo != null)
                {
                    var txt = countLabelGo.GetComponentInChildren<LocText>(true);
                    if (txt != null)
                        txt.SetText(!hasQuery
                            ? $"<color=#94A3B8>共 {defaultVisibleCount} 项</color>"
                            : $"<color=#38BDF8>匹配 {visibleCount} 项</color>");
                }
                if (listPanelGo != null)
                    PlannerUiKit.RebuildScrollLayout(listPanelGo);
            };

            if (needSearch)
            {
                var searchRow = new PPanel("SearchRow")
                {
                    Direction = PanelDirection.Horizontal,
                    Alignment = TextAnchor.MiddleLeft,
                    Spacing = 6,
                    FlexSize = Vector2.right
                };
                searchRow.AddChild(new PLabel("SearchLbl")
                {
                    Text = "<color=#94A3B8>搜索:</color>",
                    TextStyle = PUITuning.Fonts.TextLightStyle,
                    FlexSize = Vector2.zero
                });
                var searchInput = PlannerUiKit.CreateDarkInput("SearchBox", "", 240, (_, txt) =>
                {
                    applyFilter(txt);
                }, PTextField.FieldType.Text, flexRight: true);
                searchInput.OnRealize += go => searchFieldGo = go;
                searchRow.AddChild(searchInput);

                searchRow.AddChild(new PButton("ClearSearchBtn")
                {
                    Text = "清空",
                    Margin = new RectOffset(8, 8, 3, 3),
                    FlexSize = Vector2.zero,
                    OnClick = _ =>
                    {
                        if (searchFieldGo != null)
                        {
                            var input = searchFieldGo.GetComponentInChildren<KInputTextField>(true);
                            if (input != null) input.text = "";
                        }
                        applyFilter("");
                    }
                }.SetKleiBlueStyle());

                var countLbl = new PLabel("MatchCount")
                {
                    Text = $"<color=#94A3B8>共 {defaultVisibleCount} 项</color>",
                    TextStyle = PUITuning.Fonts.TextLightStyle,
                    FlexSize = Vector2.zero
                };
                countLbl.OnRealize += go => countLabelGo = go;
                searchRow.AddChild(countLbl);

                dialog.Body.AddChild(searchRow);
            }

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
                        : choice.Highlight
                            ? new Color(0.11f, 0.23f, 0.21f, 0.96f)
                            : new Color(0.14f, 0.18f, 0.25f, 0.96f),
                    FlexSize = Vector2.right
                };

                var selBtn = new PButton("SelBtn")
                {
                    Text = isCurrent ? "保持" : "选择",
                    Margin = new RectOffset(8, 8, 4, 4),
                    FlexSize = Vector2.zero,
                    OnClick = _ =>
                    {
                        onSelect?.Invoke(choice);
                        if (dialogGo != null)
                            UnityEngine.Object.Destroy(dialogGo);
                    }
                }.SetKleiBlueStyle();
                selBtn.OnRealize += go =>
                {
                    var le = go.AddOrGet<LayoutElement>();
                    le.minWidth = 52f;
                    le.preferredWidth = 52f;
                    le.flexibleWidth = 0f;
                };
                row.AddChild(selBtn);

                var col = new PPanel("TxtCol")
                {
                    Direction = PanelDirection.Vertical,
                    Alignment = TextAnchor.UpperLeft,
                    Spacing = 1,
                    DynamicSize = true,
                    FlexSize = Vector2.right
                };
                col.OnRealize += go =>
                {
                    var le = go.AddOrGet<LayoutElement>();
                    le.minWidth = 0f;
                    le.preferredWidth = 390f;
                    le.flexibleWidth = 1f;
                };

                string displayLabel = TruncatePlainOrRich(choice.Label, 48);
                var lbl = new PLabel("Lbl")
                {
                    Text = isCurrent
                        ? $"<color=#FACC15><b>[当前] {displayLabel}</b></color>"
                        : $"<b>{displayLabel}</b>",
                    TextAlignment = TextAnchor.MiddleLeft,
                    TextStyle = PUITuning.Fonts.TextLightStyle,
                    DynamicSize = true,
                    FlexSize = Vector2.right
                };
                lbl.OnRealize += go => ConfigureClippedOptionLabel(go);
                col.AddChild(lbl);

                if (!string.IsNullOrEmpty(choice.Description))
                {
                    string displayDesc = TruncatePlainOrRich(choice.Description, 58);
                    var desc = new PLabel("Desc")
                    {
                        Text = $"<color=#94A3B8>{displayDesc}</color>",
                        TextAlignment = TextAnchor.MiddleLeft,
                        TextStyle = PUITuning.Fonts.TextLightStyle,
                        DynamicSize = true,
                        FlexSize = Vector2.right
                    };
                    desc.OnRealize += go => ConfigureClippedOptionLabel(go);
                    col.AddChild(desc);
                }
                row.AddChild(col);

                string haystack = $"{choice.Label} {choice.Description} {choice.Value} {choice.SearchText}";
                bool isSearchOnly = choice.SearchOnly;
                row.OnRealize += go =>
                {
                    rowEntries.Add((go, haystack, isSearchOnly));
                    if (isSearchOnly)
                        go.SetActive(false);
                };
                listPanel.AddChild(row);
            }

            if (needSearch)
            {
                var emptyLbl = new PLabel("EmptySearchLbl")
                {
                    Text = "<color=#94A3B8>没有匹配的选项，请更换关键词</color>",
                    TextAlignment = TextAnchor.MiddleCenter,
                    TextStyle = PUITuning.Fonts.TextLightStyle,
                    FlexSize = Vector2.right
                };
                emptyLbl.OnRealize += go =>
                {
                    emptyLabelGo = go;
                    go.SetActive(false);
                };
                listPanel.AddChild(emptyLbl);
            }

            if (needScroll)
            {
                listPanel.OnRealize += go =>
                {
                    listPanelGo = go;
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
                    le.minWidth = 500f;
                    le.preferredWidth = 510f;
                    le.minHeight = 280f;
                    le.preferredHeight = 330f;
                    le.flexibleWidth = 0f;
                    le.flexibleHeight = 0f;
                };
                dialog.Body.AddChild(scroll);
            }
            else
            {
                listPanel.OnRealize += go => listPanelGo = go;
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

        private static string TruncatePlainOrRich(string text, int maxVisibleChars)
        {
            if (string.IsNullOrEmpty(text) || maxVisibleChars <= 0)
                return text ?? "";

            // 包含富文本标签时跳过截断以免破坏闭合标签；纯文本按长度安全截断
            if (text.IndexOf('<') >= 0)
                return text;

            if (text.Length <= maxVisibleChars)
                return text;

            return text.Substring(0, maxVisibleChars - 1) + "…";
        }

        private static void ConfigureClippedOptionLabel(GameObject labelRoot)
        {
            if (labelRoot == null)
                return;

            var le = labelRoot.AddOrGet<LayoutElement>();
            le.minWidth = 0f;
            le.preferredWidth = 380f;
            le.flexibleWidth = 1f;

            var loc = labelRoot.GetComponentInChildren<LocText>(true);
            if (loc != null)
            {
                var textLe = loc.gameObject.GetComponent<LayoutElement>();
                if (textLe != null)
                {
                    textLe.minWidth = 0f;
                    textLe.preferredWidth = -1f;
                    textLe.flexibleWidth = 1f;
                }
                loc.enableWordWrapping = false;
                loc.overflowMode = TextOverflowModes.Ellipsis;
            }
        }
    }
}
