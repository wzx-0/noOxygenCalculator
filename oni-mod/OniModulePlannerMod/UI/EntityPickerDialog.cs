using System;
using System.Collections.Generic;
using System.Linq;
using PeterHan.PLib.UI;
using UnityEngine;

namespace OniModulePlannerMod.UI
{
    public sealed class PickerOption
    {
        public string Id { get; set; }
        public string Title { get; set; }
        public string Subtitle { get; set; }
        public string SearchText { get; set; }
    }

    internal sealed class PickerSearchDebouncer : MonoBehaviour
    {
        private const float DebounceSeconds = 0.15f;
        private float _remaining = -1f;
        private System.Action _callback;

        public void Schedule(System.Action callback)
        {
            _callback = callback;
            _remaining = DebounceSeconds;
        }

        private void Update()
        {
            if (_remaining < 0f)
                return;

            // Use unscaledDeltaTime so debouncing works smoothly even while the game is paused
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

    public static class EntityPickerDialog
    {
        private const int MaxVisibleRows = 30;

        public static void Show(
            GameObject parent,
            string title,
            List<PickerOption> allOptions,
            Action<PickerOption> onSelect)
        {
            string query = "";
            GameObject listContainer = null;
            GameObject dialogGo = null;
            PickerSearchDebouncer debouncer = null;

            void RebuildList()
            {
                if (listContainer == null) return;
                for (int i = listContainer.transform.childCount - 1; i >= 0; i--)
                {
                    var child = listContainer.transform.GetChild(i).gameObject;
                    child.SetActive(false);
                    child.transform.SetParent(null, false);
                    UnityEngine.Object.Destroy(child);
                }

                var q = (query ?? "").Trim();
                var matched = string.IsNullOrEmpty(q)
                    ? allOptions
                    : allOptions
                        .Where(o => (o.SearchText ?? o.Title ?? "").IndexOf(q, StringComparison.OrdinalIgnoreCase) >= 0)
                        .ToList();

                if (matched.Count == 0)
                {
                    new PLabel("EmptyLabel")
                    {
                        Text = "未找到匹配条目，请尝试其他关键词。",
                        TextStyle = PUITuning.Fonts.TextLightStyle
                    }.AddTo(listContainer);
                    return;
                }

                int renderCount = Math.Min(matched.Count, MaxVisibleRows);
                for (int i = 0; i < renderCount; i++)
                {
                    var captured = matched[i];
                    var row = new PPanel($"Opt_{captured.Id}")
                    {
                        Direction = PanelDirection.Horizontal,
                        Alignment = TextAnchor.MiddleLeft,
                        Spacing = 8,
                        FlexSize = Vector2.right,
                        Margin = new RectOffset(6, 6, 3, 3),
                        BackColor = new Color(0.14f, 0.18f, 0.25f, 0.95f)
                    };

                    row.AddChild(new PLabel("Title")
                    {
                        Text = string.IsNullOrEmpty(captured.Subtitle)
                            ? captured.Title
                            : $"{captured.Title}  <color=#94A3B8>({captured.Subtitle})</color>",
                        TextAlignment = TextAnchor.MiddleLeft,
                        TextStyle = PUITuning.Fonts.TextLightStyle,
                        FlexSize = Vector2.right
                    });

                    row.AddChild(new PButton("PickBtn")
                    {
                        Text = "+ 添加",
                        Margin = new RectOffset(10, 10, 4, 4),
                        OnClick = _ =>
                        {
                            onSelect?.Invoke(captured);
                            if (dialogGo != null)
                                UnityEngine.Object.Destroy(dialogGo);
                        }
                    }.SetKleiBlueStyle());

                    row.AddTo(listContainer);
                }

                if (matched.Count > MaxVisibleRows)
                {
                    new PLabel("MoreHint")
                    {
                        Text = $"<color=#94A3B8>仅显示前 {MaxVisibleRows} / {matched.Count} 条，请输入关键词快速筛选…</color>",
                        TextAlignment = TextAnchor.MiddleCenter,
                        TextStyle = PUITuning.Fonts.TextLightStyle,
                        FlexSize = Vector2.right
                    }.AddTo(listContainer);
                }
            }

            var dialog = new PDialog("EntityPickerDialog")
            {
                Title = title,
                Size = new Vector2(620f, 520f),
                SortKey = 35f,
                DialogBackColor = new Color(0.09f, 0.12f, 0.17f, 0.98f)
            };

            dialog.Body.Spacing = 8;
            dialog.Body.Margin = new RectOffset(10, 10, 8, 8);

            var searchRow = new PPanel("SearchRow")
            {
                Direction = PanelDirection.Horizontal,
                Spacing = 8,
                FlexSize = Vector2.right
            };
            searchRow.AddChild(new PLabel("SearchLbl")
            {
                Text = "搜索：",
                TextStyle = PUITuning.Fonts.TextLightStyle
            });
            searchRow.AddChild(new PTextField("SearchBox")
            {
                Text = "",
                MinWidth = 420,
                FlexSize = Vector2.right,
                OnTextChanged = (_, txt) =>
                {
                    query = txt ?? "";
                    if (debouncer != null)
                        debouncer.Schedule(RebuildList);
                    else
                        RebuildList();
                }
            });
            dialog.Body.AddChild(searchRow);

            var listPanel = new PPanel("ListContent")
            {
                Direction = PanelDirection.Vertical,
                Spacing = 4,
                FlexSize = Vector2.right,
                Margin = new RectOffset(4, 4, 4, 4)
            };
            listPanel.OnRealize += go =>
            {
                listContainer = go;
                RebuildList();
            };

            var scroll = new PScrollPane("OptionsScroll")
            {
                Child = listPanel,
                ScrollHorizontal = false,
                ScrollVertical = true,
                AlwaysShowVertical = true,
                FlexSize = Vector2.one,
                TrackSize = 8f
            };
            dialog.Body.AddChild(scroll);
            dialog.AddButton("cancel", "关闭", "关闭选择窗口");

            dialogGo = dialog.Build();
            debouncer = dialogGo.AddComponent<PickerSearchDebouncer>();
            if (parent != null)
                dialogGo.transform.SetParent(parent.transform, false);
            var screen = dialogGo.GetComponent<KScreen>();
            screen?.Activate();
        }
    }
}
