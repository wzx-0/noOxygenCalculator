using System;
using System.Collections.Generic;
using System.Linq;
using PeterHan.PLib.UI;
using UnityEngine;
using UnityEngine.UI;

namespace OniModulePlannerMod.UI
{
    public sealed class PickerOption
    {
        public string Id { get; set; }
        public string Title { get; set; }
        public string Subtitle { get; set; }
        public string Category { get; set; }
        public string Dlc { get; set; }
        public string ExtraTag { get; set; }
        public string SearchText { get; set; }
        public bool SearchOnly { get; set; }
        public string SearchParentKey { get; set; }
        public string SearchChildOfKey { get; set; }
        public string PrimarySearchText { get; set; }
        public string SelectedFuelId { get; set; }
        public string MatchedDietId { get; set; }
    }

    public sealed class PickerCategoryFilter
    {
        public string Key { get; set; }
        public string Label { get; set; }
    }

    internal sealed class PickerHelperBehaviour : MonoBehaviour
    {
        private const float DebounceSeconds = 0.15f;
        private float _remaining = -1f;
        private System.Action _callback;
        private ScrollRect _pendingScrollTop;

        public void Schedule(System.Action callback)
        {
            _callback = callback;
            _remaining = DebounceSeconds;
        }

        public void Cancel()
        {
            _remaining = -1f;
            _callback = null;
        }

        public void QueueScrollToTop(ScrollRect sr)
        {
            _pendingScrollTop = sr;
        }

        private void Update()
        {
            if (_remaining >= 0f)
            {
                _remaining -= Time.unscaledDeltaTime;
                if (_remaining <= 0f)
                {
                    _remaining = -1f;
                    var cb = _callback;
                    _callback = null;
                    cb?.Invoke();
                }
            }
        }

        private void LateUpdate()
        {
            if (_pendingScrollTop != null)
            {
                if (_pendingScrollTop.content != null)
                    LayoutRebuilder.ForceRebuildLayoutImmediate(_pendingScrollTop.content);
                Canvas.ForceUpdateCanvases();
                _pendingScrollTop.verticalNormalizedPosition = 1f;
                _pendingScrollTop = null;
            }
        }
    }

    public static class EntityPickerDialog
    {
        private const int PageSize = 10;

        private static readonly (string Id, string Label)[] KnownDlcs =
        {
            ("base", "本体"),
            ("spaced_out", "眼冒金星"),
            ("frosty", "寒霜"),
            ("bionic", "仿生"),
            ("prehistoric", "史前"),
            ("aquatic", "水生"),
            ("industrial_rev", "工业革命")
        };

        public static string GetDlcShortLabel(string dlcId)
        {
            foreach (var d in KnownDlcs)
                if (string.Equals(d.Id, dlcId, StringComparison.OrdinalIgnoreCase))
                    return d.Label;
            return string.IsNullOrEmpty(dlcId) ? "本体" : dlcId;
        }

        public static void Show(
            GameObject parent,
            string title,
            List<PickerOption> allOptions,
            Action<PickerOption> onSelect,
            string actionButtonText = "+ 添加",
            List<PickerCategoryFilter> categoryFilters = null,
            List<PickerCategoryFilter> extraFilters = null,
            string extraFilterLabel = "特性")
        {
            string query = "";
            string activeCat = "all";
            string activeDlc = "all";
            string activeExtra = "all";
            int currentPage = 0;

            GameObject listContainer = null;
            GameObject pageLabelGo = null;
            GameObject catBtnGo = null;
            GameObject dlcBtnGo = null;
            GameObject extraBtnGo = null;
            ScrollRect scrollRect = null;
            GameObject dialogGo = null;
            PickerHelperBehaviour helper = null;

            // Auto-detect distinct DLCs present in visible (non-searchOnly) options
            var baseVisibleOptions = allOptions.Where(o => !o.SearchOnly).ToList();
            var presentDlcs = new HashSet<string>(
                baseVisibleOptions.Where(o => !string.IsNullOrEmpty(o.Dlc)).Select(o => o.Dlc),
                StringComparer.OrdinalIgnoreCase);
            var dlcChoices = new List<SelectChoice>
            {
                new SelectChoice { Value = "all", Label = "全部 DLC / Mod", Description = $"显示全部 {baseVisibleOptions.Count} 条" }
            };
            foreach (var d in KnownDlcs)
            {
                if (presentDlcs.Contains(d.Id))
                {
                    int cnt = baseVisibleOptions.Count(o => string.Equals(o.Dlc, d.Id, StringComparison.OrdinalIgnoreCase));
                    dlcChoices.Add(new SelectChoice { Value = d.Id, Label = d.Label, Description = $"{cnt} 条" });
                }
            }
            bool hasDlcFilter = dlcChoices.Count > 2;

            List<PickerOption> GetMatched()
            {
                IEnumerable<PickerOption> src = allOptions;
                if (activeCat != "all")
                    src = src.Where(o => string.Equals(o.Category, activeCat, StringComparison.OrdinalIgnoreCase));
                if (activeDlc != "all")
                    src = src.Where(o => string.Equals(o.Dlc, activeDlc, StringComparison.OrdinalIgnoreCase));
                if (activeExtra != "all")
                    src = src.Where(o => !string.IsNullOrEmpty(o.ExtraTag) &&
                        o.ExtraTag.IndexOf(activeExtra, StringComparison.OrdinalIgnoreCase) >= 0);

                var q = (query ?? "").Trim();
                if (string.IsNullOrEmpty(q))
                {
                    return src.Where(o => !o.SearchOnly).ToList();
                }

                var tokens = q.Split(new[] { ' ', '\t', '　' }, StringSplitOptions.RemoveEmptyEntries);
                bool MatchesAll(string text)
                {
                    if (string.IsNullOrEmpty(text)) return false;
                    for (int t = 0; t < tokens.Length; t++)
                    {
                        if (text.IndexOf(tokens[t], StringComparison.OrdinalIgnoreCase) < 0)
                            return false;
                    }
                    return true;
                }

                var rawMatched = src.Where(o => MatchesAll($"{o.Title} {o.Subtitle} {o.SearchText} {o.Id}")).ToList();
                var matchedChildParents = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                foreach (var o in rawMatched)
                {
                    if (o.SearchOnly && !string.IsNullOrEmpty(o.SearchChildOfKey))
                        matchedChildParents.Add(o.SearchChildOfKey);
                }

                var filtered = rawMatched.Where(o =>
                {
                    if (!string.IsNullOrEmpty(o.SearchParentKey) && matchedChildParents.Contains(o.SearchParentKey))
                    {
                        string primary = !string.IsNullOrEmpty(o.PrimarySearchText) ? o.PrimarySearchText : o.Title;
                        return MatchesAll(primary);
                    }
                    return true;
                });

                return filtered
                    .OrderByDescending(o => !string.IsNullOrEmpty(o.Title) && o.Title.IndexOf(q, StringComparison.OrdinalIgnoreCase) >= 0)
                    .ThenByDescending(o => !string.IsNullOrEmpty(o.Title) && tokens.All(tk => o.Title.IndexOf(tk, StringComparison.OrdinalIgnoreCase) >= 0))
                    .ThenByDescending(o => o.SearchOnly)
                    .ToList();
            }

            void UpdateFilterButtonLabels()
            {
                if (catBtnGo != null && categoryFilters != null)
                {
                    var cur = categoryFilters.FirstOrDefault(c => c.Key == activeCat);
                    var t = catBtnGo.GetComponentInChildren<LocText>();
                    if (t != null) t.SetText($"分类: {(cur?.Label ?? "全部")} ▼");
                }
                if (dlcBtnGo != null)
                {
                    var t = dlcBtnGo.GetComponentInChildren<LocText>();
                    if (t != null) t.SetText($"DLC: {(activeDlc == "all" ? "全部" : GetDlcShortLabel(activeDlc))} ▼");
                }
                if (extraBtnGo != null && extraFilters != null)
                {
                    var cur = extraFilters.FirstOrDefault(e => e.Key == activeExtra);
                    var t = extraBtnGo.GetComponentInChildren<LocText>();
                    if (t != null) t.SetText($"{extraFilterLabel}: {(cur?.Label ?? "全部")} ▼");
                }
            }

            void RebuildList()
            {
                UpdateFilterButtonLabels();
                if (listContainer == null) return;

                for (int i = listContainer.transform.childCount - 1; i >= 0; i--)
                {
                    var child = listContainer.transform.GetChild(i).gameObject;
                    child.SetActive(false);
                    child.transform.SetParent(null, false);
                    UnityEngine.Object.Destroy(child);
                }

                var matched = GetMatched();
                int totalPages = Math.Max(1, (int)Math.Ceiling(matched.Count / (double)PageSize));
                if (currentPage >= totalPages) currentPage = totalPages - 1;
                if (currentPage < 0) currentPage = 0;

                if (pageLabelGo != null)
                {
                    var pTxt = pageLabelGo.GetComponentInChildren<LocText>();
                    if (pTxt != null)
                        pTxt.SetText($"第 <b>{currentPage + 1} / {totalPages}</b> 页 (共 {matched.Count} 条)");
                }

                if (matched.Count == 0)
                {
                    new PLabel("EmptyLabel")
                    {
                        Text = "<color=#94A3B8>未找到匹配条目，请尝试调整 DLC/分类筛选或搜索关键词。</color>",
                        TextStyle = PUITuning.Fonts.TextLightStyle
                    }.AddTo(listContainer);
                    return;
                }

                int start = currentPage * PageSize;
                int end = Math.Min(matched.Count, start + PageSize);
                for (int i = start; i < end; i++)
                {
                    var captured = matched[i];
                    var row = new PPanel($"Opt_{i}_{captured.Id}")
                    {
                        Direction = PanelDirection.Horizontal,
                        Alignment = TextAnchor.MiddleLeft,
                        Spacing = 8,
                        FlexSize = Vector2.right,
                        Margin = new RectOffset(8, 8, 5, 5),
                        BackColor = PlannerUiKit.BgRow
                    };

                    var textCol = new PPanel("TextCol")
                    {
                        Direction = PanelDirection.Vertical,
                        Alignment = TextAnchor.UpperLeft,
                        Spacing = 1,
                        FlexSize = Vector2.right
                    };
                    string dlcTag = !string.IsNullOrEmpty(captured.Dlc)
                        ? $" <color=#38BDF8>[{GetDlcShortLabel(captured.Dlc)}]</color>"
                        : "";
                    textCol.AddChild(new PLabel("Title")
                    {
                        Text = $"<b>{captured.Title}</b>{dlcTag}",
                        TextAlignment = TextAnchor.MiddleLeft,
                        TextStyle = PUITuning.Fonts.TextLightStyle,
                        FlexSize = Vector2.right
                    });
                    if (!string.IsNullOrEmpty(captured.Subtitle))
                    {
                        textCol.AddChild(new PLabel("Sub")
                        {
                            Text = $"<color=#94A3B8>{captured.Subtitle}</color>",
                            TextAlignment = TextAnchor.MiddleLeft,
                            TextStyle = PUITuning.Fonts.TextLightStyle,
                            FlexSize = Vector2.right
                        });
                    }
                    row.AddChild(textCol);

                    row.AddChild(new PButton("PickBtn")
                    {
                        Text = actionButtonText,
                        Margin = new RectOffset(8, 8, 4, 4),
                        FlexSize = Vector2.zero,
                        OnClick = _ =>
                        {
                            onSelect?.Invoke(captured);
                            if (dialogGo != null)
                                UnityEngine.Object.Destroy(dialogGo);
                        }
                    }.SetKleiBlueStyle());

                    row.AddTo(listContainer);
                }

                var listRt = listContainer.GetComponent<RectTransform>();
                if (listRt != null)
                    LayoutRebuilder.ForceRebuildLayoutImmediate(listRt);
                if (scrollRect != null && helper != null)
                    helper.QueueScrollToTop(scrollRect);
            }

            var dialog = new PDialog("EntityPickerDialog")
            {
                Title = title,
                Size = new Vector2(760f, 610f),
                MaxSize = new Vector2(800f, 640f),
                SortKey = 35f,
                DialogBackColor = PlannerUiKit.BgDialog
            };

            dialog.Body.Spacing = 6;
            dialog.Body.Margin = new RectOffset(10, 10, 8, 8);

            // Multi-dimensional Dropdown Filter Bar (Category + DLC + Extra Tag + Reset)
            bool hasCatFilter = categoryFilters != null && categoryFilters.Count > 1;
            bool hasExtraFilter = extraFilters != null && extraFilters.Count > 1;
            if (hasCatFilter || hasDlcFilter || hasExtraFilter)
            {
                var filterRow = new PPanel("MultiFilterRow")
                {
                    Direction = PanelDirection.Horizontal,
                    Alignment = TextAnchor.MiddleLeft,
                    Spacing = 6,
                    FlexSize = Vector2.right
                };

                if (hasDlcFilter)
                {
                    var dlcBtn = new PButton("DlcFilterBtn")
                    {
                        Text = "DLC: 全部 ▼",
                        Margin = new RectOffset(8, 8, 3, 3),
                        FlexSize = Vector2.zero,
                        OnClick = _ =>
                        {
                            OptionSelectDialog.Show(parent, "按所属 DLC / Mod 筛选", dlcChoices, activeDlc, ch =>
                            {
                                activeDlc = ch.Value;
                                currentPage = 0;
                                RebuildList();
                            });
                        }
                    }.SetKleiBlueStyle();
                    dlcBtn.OnRealize += go => dlcBtnGo = go;
                    filterRow.AddChild(dlcBtn);
                }

                if (hasCatFilter)
                {
                    var catChoices = categoryFilters.Select(c => new SelectChoice
                    {
                        Value = c.Key,
                        Label = c.Label,
                        Description = c.Key == "all"
                            ? $"全部 {baseVisibleOptions.Count} 条"
                            : $"{baseVisibleOptions.Count(o => string.Equals(o.Category, c.Key, StringComparison.OrdinalIgnoreCase))} 条"
                    }).ToList();
                    var catBtn = new PButton("CatFilterBtn")
                    {
                        Text = "分类: 全部 ▼",
                        Margin = new RectOffset(8, 8, 3, 3),
                        FlexSize = Vector2.zero,
                        OnClick = _ =>
                        {
                            OptionSelectDialog.Show(parent, "按分类筛选", catChoices, activeCat, ch =>
                            {
                                activeCat = ch.Value;
                                currentPage = 0;
                                RebuildList();
                            });
                        }
                    }.SetKleiBlueStyle();
                    catBtn.OnRealize += go => catBtnGo = go;
                    filterRow.AddChild(catBtn);
                }

                if (hasExtraFilter)
                {
                    var extChoices = extraFilters.Select(e => new SelectChoice
                    {
                        Value = e.Key,
                        Label = e.Label,
                        Description = e.Key == "all"
                            ? "不限制"
                            : $"{baseVisibleOptions.Count(o => !string.IsNullOrEmpty(o.ExtraTag) && o.ExtraTag.IndexOf(e.Key, StringComparison.OrdinalIgnoreCase) >= 0)} 条"
                    }).ToList();
                    var extBtn = new PButton("ExtFilterBtn")
                    {
                        Text = $"{extraFilterLabel}: 全部 ▼",
                        Margin = new RectOffset(8, 8, 3, 3),
                        FlexSize = Vector2.zero,
                        OnClick = _ =>
                        {
                            OptionSelectDialog.Show(parent, $"按{extraFilterLabel}筛选", extChoices, activeExtra, ch =>
                            {
                                activeExtra = ch.Value;
                                currentPage = 0;
                                RebuildList();
                            });
                        }
                    }.SetKleiBlueStyle();
                    extBtn.OnRealize += go => extraBtnGo = go;
                    filterRow.AddChild(extBtn);
                }

                filterRow.AddChild(new PButton("ResetFilterBtn")
                {
                    Text = "重置筛选",
                    Margin = new RectOffset(8, 8, 3, 3),
                    FlexSize = Vector2.zero,
                    OnClick = _ =>
                    {
                        activeCat = "all";
                        activeDlc = "all";
                        activeExtra = "all";
                        currentPage = 0;
                        RebuildList();
                    }
                }.SetKleiPinkStyle());

                dialog.Body.AddChild(filterRow);
            }

            var searchRow = new PPanel("SearchRow")
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                Spacing = 6,
                FlexSize = Vector2.right
            };
            searchRow.AddChild(new PLabel("SearchLbl")
            {
                Text = "搜索：",
                TextStyle = PUITuning.Fonts.TextLightStyle
            });
            GameObject searchBoxGo = null;
            var searchBox = PlannerUiKit.CreateDarkInput("SearchBox", "", 420, (_, txt) =>
            {
                query = txt ?? "";
                currentPage = 0;
                if (helper != null)
                    helper.Schedule(RebuildList);
                else
                    RebuildList();
            }, PTextField.FieldType.Text, flexRight: true, liveChange: true);
            searchBox.OnRealize += go => searchBoxGo = go;
            searchRow.AddChild(searchBox);
            searchRow.AddChild(new PButton("ClearSearchBtn")
            {
                Text = "清空",
                Margin = new RectOffset(8, 8, 3, 3),
                FlexSize = Vector2.zero,
                OnClick = _ =>
                {
                    query = "";
                    currentPage = 0;
                    helper?.Cancel();
                    if (searchBoxGo != null)
                    {
                        var inp = searchBoxGo.GetComponentInChildren<TMPro.TMP_InputField>(true);
                        if (inp != null) inp.SetTextWithoutNotify("");
                    }
                    RebuildList();
                }
            }.SetKleiPinkStyle());
            dialog.Body.AddChild(searchRow);

            var listPanel = new PPanel("ListContent")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 5,
                FlexSize = Vector2.right,
                Margin = new RectOffset(6, 12, 6, 6)
            };
            listPanel.OnRealize += go =>
            {
                listContainer = go;
                PlannerUiKit.ConfigureScrollContent(go);
            };

            var scroll = new PScrollPane("OptionsScroll")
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
                scrollRect = go.GetComponent<ScrollRect>() ?? go.GetComponentInChildren<ScrollRect>();
                var le = go.GetComponent<LayoutElement>() ?? go.AddComponent<LayoutElement>();
                le.minWidth = 700f;
                le.preferredWidth = 720f;
                le.minHeight = 350f;
                le.preferredHeight = 400f;
                le.flexibleWidth = 0f;
                le.flexibleHeight = 0f;
                var srt = go.GetComponent<RectTransform>();
                if (srt != null)
                    srt.sizeDelta = new Vector2(720f, 400f);
            };
            dialog.Body.AddChild(scroll);

            // Pagination Bar
            var pageRow = new PPanel("PaginationRow")
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleCenter,
                Spacing = 8,
                FlexSize = Vector2.right
            };
            pageRow.AddChild(new PButton("FirstPageBtn")
            {
                Text = "首页",
                Margin = new RectOffset(8, 8, 3, 3),
                OnClick = _ => { if (currentPage != 0) { currentPage = 0; RebuildList(); } }
            }.SetKleiBlueStyle());
            pageRow.AddChild(new PButton("PrevPageBtn")
            {
                Text = "上一页",
                Margin = new RectOffset(8, 8, 3, 3),
                OnClick = _ => { if (currentPage > 0) { currentPage--; RebuildList(); } }
            }.SetKleiBlueStyle());

            var pageLbl = new PLabel("PageInfo")
            {
                Text = "加载中...",
                TextAlignment = TextAnchor.MiddleCenter,
                TextStyle = PUITuning.Fonts.TextLightStyle,
                FlexSize = Vector2.right
            };
            pageLbl.OnRealize += go => pageLabelGo = go;
            pageRow.AddChild(pageLbl);

            pageRow.AddChild(new PButton("NextPageBtn")
            {
                Text = "下一页",
                Margin = new RectOffset(8, 8, 3, 3),
                OnClick = _ =>
                {
                    int totalPages = Math.Max(1, (int)Math.Ceiling(GetMatched().Count / (double)PageSize));
                    if (currentPage + 1 < totalPages) { currentPage++; RebuildList(); }
                }
            }.SetKleiBlueStyle());
            pageRow.AddChild(new PButton("LastPageBtn")
            {
                Text = "末页",
                Margin = new RectOffset(8, 8, 3, 3),
                OnClick = _ =>
                {
                    int totalPages = Math.Max(1, (int)Math.Ceiling(GetMatched().Count / (double)PageSize));
                    if (currentPage != totalPages - 1) { currentPage = totalPages - 1; RebuildList(); }
                }
            }.SetKleiBlueStyle());
            dialog.Body.AddChild(pageRow);

            dialog.AddButton("cancel", "关闭", "关闭选择窗口");

            dialogGo = dialog.Build();
            helper = dialogGo.AddComponent<PickerHelperBehaviour>();
            if (parent != null)
                dialogGo.transform.SetParent(parent.transform, false);
            PlannerUiKit.AttachDialogAutoFit(dialogGo);

            RebuildList();

            var dialogRt = dialogGo.GetComponent<RectTransform>();
            if (dialogRt != null)
            {
                dialogRt.anchoredPosition = Vector2.zero;
                LayoutRebuilder.ForceRebuildLayoutImmediate(dialogRt);
            }

            var screen = dialogGo.GetComponent<KScreen>();
            screen?.Activate();
        }
    }
}
