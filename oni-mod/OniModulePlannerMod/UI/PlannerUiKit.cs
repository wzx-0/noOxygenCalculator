using System;
using System.Collections.Generic;
using PeterHan.PLib.UI;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace OniModulePlannerMod.UI
{
    public sealed class KpiTileData
    {
        public string Label;
        public string Value;
        public string ValueColor = "#F8FAFC";
        public string Subtext;
        public Color? BgOverride;
    }

    public static class PlannerUiKit
    {
        // High-contrast dark engineering dashboard palette
        public static readonly Color BgWindow = new Color(0.05f, 0.07f, 0.11f, 0.98f);
        public static readonly Color BgHeader = new Color(0.08f, 0.12f, 0.18f, 1.0f);
        public static readonly Color BgTabBar = new Color(0.07f, 0.10f, 0.15f, 1.0f);
        public static readonly Color BgWell = new Color(0.07f, 0.10f, 0.15f, 0.98f);
        public static readonly Color BgToolbar = new Color(0.10f, 0.14f, 0.21f, 0.98f);
        public static readonly Color BgCard = new Color(0.13f, 0.18f, 0.26f, 0.98f);
        public static readonly Color BgKpiTile = new Color(0.09f, 0.13f, 0.20f, 0.98f);
        public static readonly Color BgSectionHdr = new Color(0.10f, 0.16f, 0.25f, 0.98f);
        public static readonly Color BgAlertCard = new Color(0.22f, 0.12f, 0.16f, 0.98f);
        public static readonly Color BgSuccessCard = new Color(0.10f, 0.19f, 0.16f, 0.98f);
        public static readonly Color BgWarnCard = new Color(0.21f, 0.17f, 0.10f, 0.98f);
        public static readonly Color BgInput = new Color(0.06f, 0.09f, 0.14f, 1.0f);
        public static readonly Color BgDialog = new Color(0.08f, 0.11f, 0.16f, 0.99f);
        public static readonly Color BgRow = new Color(0.13f, 0.18f, 0.26f, 0.97f);
        public static readonly Color BgRowActive = new Color(0.17f, 0.26f, 0.39f, 0.98f);

        public static PTextField CreateDarkInput(
            string name,
            string text,
            int minWidth,
            Action<GameObject, string> onTextChanged,
            PTextField.FieldType fieldType = PTextField.FieldType.Text,
            bool flexRight = false,
            bool liveChange = false)
        {
            var tf = new PTextField(name)
            {
                Text = text ?? "",
                MinWidth = minWidth,
                Type = fieldType,
                BackColor = BgInput,
                TextStyle = PUITuning.Fonts.TextLightStyle,
                TextAlignment = TextAlignmentOptions.MidlineLeft,
                FlexSize = flexRight ? Vector2.right : Vector2.zero,
                OnTextChanged = (!liveChange && onTextChanged != null)
                    ? new PUIDelegates.OnTextChanged((src, val) => onTextChanged(src, val))
                    : null
            };
            tf.OnRealize += go =>
            {
                StyleInputGameObject(go);
                if (go != null)
                {
                    // Override TMP_InputField's unbounded preferredWidth (which can be 1,000-2,300px
                    // for long template notes) so input boxes never inflate parent toolbars or columns.
                    var le = go.GetComponent<LayoutElement>() ?? go.AddComponent<LayoutElement>();
                    le.layoutPriority = 10;
                    if (flexRight)
                    {
                        le.minWidth = Mathf.Min(minWidth, 72f);
                        le.preferredWidth = 0f;
                        le.flexibleWidth = 1f;
                    }
                    else
                    {
                        le.minWidth = minWidth;
                        le.preferredWidth = minWidth;
                        le.flexibleWidth = 0f;
                    }
                    if (go.GetComponent<RectMask2D>() == null)
                        go.AddComponent<RectMask2D>();
                }
                if (liveChange && onTextChanged != null && go != null)
                {
                    var inp = go.GetComponentInChildren<TMP_InputField>(true);
                    if (inp != null)
                    {
                        inp.onValueChanged.AddListener(val => onTextChanged(go, val ?? ""));
                    }
                }
            };
            return tf;
        }

        public static void StyleInputGameObject(GameObject go)
        {
            if (go == null) return;
            var bg = go.GetComponent<Image>();
            if (bg != null)
                bg.color = BgInput;

            var inp = go.GetComponentInChildren<TMP_InputField>(true);
            if (inp != null)
            {
                inp.lineType = TMP_InputField.LineType.SingleLine;
                inp.caretColor = new Color(0.22f, 0.74f, 0.97f, 1f);
                inp.selectionColor = new Color(0.22f, 0.74f, 0.97f, 0.32f);
                if (inp.textViewport != null && inp.textViewport.GetComponent<RectMask2D>() == null)
                    inp.textViewport.gameObject.AddComponent<RectMask2D>();
                if (inp.textComponent != null)
                {
                    inp.textComponent.color = new Color(0.95f, 0.97f, 0.99f, 1f);
                    inp.textComponent.textWrappingMode = TextWrappingModes.NoWrap;
                    inp.textComponent.overflowMode = TextOverflowModes.Overflow;
                }
            }
        }

        /// <summary>
        /// Ensures a PPanel inside a PScrollPane anchors from top-left and matches viewport width exactly
        /// while expanding vertically to exact preferred height so items are never horizontally or vertically clipped.
        /// </summary>
        public static void ConfigureScrollContent(GameObject contentGo)
        {
            if (contentGo == null) return;
            var rt = contentGo.GetComponent<RectTransform>();
            if (rt != null)
            {
                rt.anchorMin = new Vector2(0f, 1f);
                rt.anchorMax = new Vector2(1f, 1f);
                rt.pivot = new Vector2(0f, 1f);
                rt.sizeDelta = new Vector2(0f, rt.sizeDelta.y);
                rt.anchoredPosition = Vector2.zero;
            }
            var fitter = contentGo.GetComponent<ContentSizeFitter>() ?? contentGo.AddComponent<ContentSizeFitter>();
            fitter.horizontalFit = ContentSizeFitter.FitMode.Unconstrained;
            fitter.verticalFit = ContentSizeFitter.FitMode.PreferredSize;
        }

        /// <summary>
        /// Re-applies scroll clipping masks and forces scroll content width to match its viewport width
        /// after PLib PScrollPane finishes building or after a layout refresh, and attaches a lightweight
        /// runtime width locker so late layout passes (e.g. TMP_InputField edits) cannot widen the column.
        /// </summary>
        public static void SyncScrollPaneGeometry(GameObject scrollGo, ScrollRect scrollRect, GameObject contentGo)
        {
            if (scrollGo != null && scrollGo.GetComponent<RectMask2D>() == null)
                scrollGo.AddComponent<RectMask2D>();

            if (scrollRect != null)
            {
                scrollRect.horizontal = false;
                scrollRect.vertical = true;
                if (scrollRect.viewport != null && scrollRect.viewport.GetComponent<RectMask2D>() == null)
                    scrollRect.viewport.gameObject.AddComponent<RectMask2D>();
            }

            if (contentGo != null)
            {
                var rt = contentGo.GetComponent<RectTransform>();
                if (rt != null)
                {
                    float curY = rt.anchoredPosition.y;
                    float curH = rt.sizeDelta.y;
                    rt.anchorMin = new Vector2(0f, 1f);
                    rt.anchorMax = new Vector2(1f, 1f);
                    rt.pivot = new Vector2(0f, 1f);
                    rt.sizeDelta = new Vector2(0f, curH);
                    rt.anchoredPosition = new Vector2(0f, curY);
                }
                var fitter = contentGo.GetComponent<ContentSizeFitter>() ?? contentGo.AddComponent<ContentSizeFitter>();
                fitter.horizontalFit = ContentSizeFitter.FitMode.Unconstrained;
                fitter.verticalFit = ContentSizeFitter.FitMode.PreferredSize;

                var locker = contentGo.GetComponent<ScrollContentWidthLocker>() ?? contentGo.AddComponent<ScrollContentWidthLocker>();
                locker.Bind(scrollGo, scrollRect);
            }
        }

        public static void RebuildScrollLayout(GameObject contentGo, ScrollRect scrollRect = null, bool resetToTop = false)
        {
            if (contentGo != null)
            {
                var rt = contentGo.GetComponent<RectTransform>();
                if (rt != null)
                    LayoutRebuilder.ForceRebuildLayoutImmediate(rt);
            }
            if (scrollRect != null)
            {
                Canvas.ForceUpdateCanvases();
                if (resetToTop)
                    scrollRect.verticalNormalizedPosition = 1f;
            }
        }

        /// <summary>
        /// Forces horizontal LayoutElement constraints (minWidth=0, preferredWidth=0, flexibleWidth=1)
        /// at high priority while leaving vertical height untouched (minHeight/preferredHeight = -1).
        /// </summary>
        public static void LockHorizontalFlex(GameObject go)
        {
            if (go == null) return;
            var le = go.GetComponent<LayoutElement>() ?? go.AddComponent<LayoutElement>();
            le.layoutPriority = 10;
            le.minWidth = 0f;
            le.preferredWidth = 0f;
            le.flexibleWidth = 1f;
        }

        /// <summary>
        /// Creates a flexible label whose horizontal LayoutElement reports minWidth=0, preferredWidth=0,
        /// flexibleWidth=1 at high priority so long text can never inflate column width or push sibling
        /// buttons off the right edge. Vertical height remains driven by text metrics.
        /// </summary>
        public static PLabel MakeFlexLabel(
            string name,
            string text,
            TextAnchor alignment = TextAnchor.MiddleLeft,
            string tooltip = null,
            bool wrap = true,
            TextStyleSetting textStyle = null)
        {
            var lbl = new PLabel(name)
            {
                Text = text ?? "",
                ToolTip = tooltip,
                TextAlignment = alignment,
                TextStyle = textStyle ?? PUITuning.Fonts.TextLightStyle,
                DynamicSize = false,
                FlexSize = Vector2.right
            };
            lbl.OnRealize += go =>
            {
                if (go == null) return;
                var lt = go.GetComponentInChildren<LocText>(true);
                if (lt != null)
                {
                    lt.alignment = ToTmpAlignment(alignment);
                    if (wrap)
                    {
                        lt.textWrappingMode = TextWrappingModes.Normal;
                        lt.overflowMode = TextOverflowModes.Overflow;
                    }
                    else
                    {
                        lt.textWrappingMode = TextWrappingModes.NoWrap;
                        lt.overflowMode = TextOverflowModes.Ellipsis;
                    }
                }
                var le = go.GetComponent<LayoutElement>() ?? go.AddComponent<LayoutElement>();
                le.layoutPriority = 10;
                le.minWidth = 0f;
                le.preferredWidth = 0f;
                le.flexibleWidth = 1f;

                if (lt != null)
                {
                    var rt = go.GetComponent<RectTransform>();
                    var ltRt = lt.rectTransform;
                    if (ltRt != null && ltRt != rt)
                    {
                        // Disable PLib RelativeLayoutGroup on the label wrapper so it cannot reset
                        // LocText's width back to unwrapped preferredWidth and overlap right buttons.
                        foreach (var beh in go.GetComponents<Behaviour>())
                        {
                            if (beh is ILayoutGroup)
                                beh.enabled = false;
                        }
                        ltRt.anchorMin = Vector2.zero;
                        ltRt.anchorMax = Vector2.one;
                        ltRt.offsetMin = Vector2.zero;
                        ltRt.offsetMax = Vector2.zero;
                    }

                    if (wrap)
                    {
                        var helper = go.GetComponent<AutoWrapLabelHelper>() ?? go.AddComponent<AutoWrapLabelHelper>();
                        helper.Bind(lt, le);
                    }
                    else
                    {
                        string sample = string.IsNullOrEmpty(lt.text) ? "中Ag" : lt.text;
                        float h = Mathf.Max(20f, Mathf.Ceil(lt.GetPreferredValues(sample).y) + 2f);
                        le.minHeight = h;
                        le.preferredHeight = h;
                    }
                }
            };
            return lbl;
        }

        private static TextAlignmentOptions ToTmpAlignment(TextAnchor anchor)
        {
            switch (anchor)
            {
                case TextAnchor.UpperLeft: return TextAlignmentOptions.TopLeft;
                case TextAnchor.UpperCenter: return TextAlignmentOptions.Top;
                case TextAnchor.UpperRight: return TextAlignmentOptions.TopRight;
                case TextAnchor.MiddleCenter: return TextAlignmentOptions.Center;
                case TextAnchor.MiddleRight: return TextAlignmentOptions.MidlineRight;
                case TextAnchor.LowerLeft: return TextAlignmentOptions.BottomLeft;
                case TextAnchor.LowerCenter: return TextAlignmentOptions.Bottom;
                case TextAnchor.LowerRight: return TextAlignmentOptions.BottomRight;
                default: return TextAlignmentOptions.MidlineLeft;
            }
        }

        public static PLabel MakeLeftLabel(string name, string text, string tooltip = null, bool wrap = true)
        {
            return MakeFlexLabel(name, text, TextAnchor.MiddleLeft, tooltip, wrap);
        }

        public static PPanel CreateCard(string name, Color? bgColor = null)
        {
            var card = new PPanel(name)
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 4,
                Margin = new RectOffset(10, 10, 7, 7),
                BackColor = bgColor ?? BgCard,
                FlexSize = Vector2.right
            };
            card.OnRealize += LockHorizontalFlex;
            return card;
        }

        public static PPanel CreateToolbarCard(string name)
        {
            var card = new PPanel(name)
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 4,
                Margin = new RectOffset(8, 8, 6, 6),
                BackColor = BgToolbar,
                FlexSize = Vector2.right
            };
            card.OnRealize += LockHorizontalFlex;
            return card;
        }

        public static PPanel CreateHRow(string name, int spacing = 5)
        {
            var row = new PPanel(name)
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                Spacing = spacing,
                FlexSize = Vector2.right
            };
            row.OnRealize += LockHorizontalFlex;
            return row;
        }

        /// <summary>
        /// Creates a width-aware auto-wrapping flow row that lays out labels and buttons left-to-right
        /// and automatically wraps onto new lines based on actual realized pixel width, guaranteeing
        /// buttons never clip or overflow past the column edge.
        /// </summary>
        public static PPanel CreateFlowRow(string name, int spacingX = 5, int spacingY = 4)
        {
            var row = new PPanel(name)
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.UpperLeft,
                Spacing = spacingX,
                FlexSize = Vector2.right
            };
            row.OnRealize += go =>
            {
                if (go == null) return;
                foreach (var beh in go.GetComponents<Behaviour>())
                {
                    if (beh is ILayoutGroup && !(beh is FlowWrapLayoutGroup))
                        beh.enabled = false;
                }
                var flow = go.GetComponent<FlowWrapLayoutGroup>() ?? go.AddComponent<FlowWrapLayoutGroup>();
                flow.SpacingX = spacingX;
                flow.SpacingY = spacingY;
                LockHorizontalFlex(go);
            };
            return row;
        }

        /// <summary>
        /// Adds a list of action buttons to a vertical card inside a pixel-width-aware auto-wrapping
        /// flow row so buttons never exceed the fixed column width regardless of label length.
        /// </summary>
        public static void AddWrappedButtonRows(
            PPanel card,
            string baseName,
            string prefixLabel,
            IList<PButton> buttons,
            int maxPerRow = 3)
        {
            if (card == null || buttons == null || buttons.Count == 0) return;
            var row = CreateFlowRow(baseName);
            if (!string.IsNullOrEmpty(prefixLabel))
            {
                row.AddChild(new PLabel($"{baseName}_Lbl")
                {
                    Text = prefixLabel,
                    TextStyle = PUITuning.Fonts.TextLightStyle
                });
            }
            for (int k = 0; k < buttons.Count; k++)
                row.AddChild(buttons[k]);
            card.AddChild(row);
        }

        public static void AddKpiRow(GameObject parent, string name, IList<KpiTileData> tiles)
        {
            if (tiles == null || tiles.Count == 0) return;
            var row = new PPanel(name)
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 6,
                FlexSize = Vector2.right
            };
            row.OnRealize += LockHorizontalFlex;

            for (int i = 0; i < tiles.Count; i++)
            {
                var t = tiles[i];
                var tile = new PPanel($"Tile_{i}")
                {
                    Direction = PanelDirection.Vertical,
                    Alignment = TextAnchor.UpperLeft,
                    Spacing = 2,
                    Margin = new RectOffset(9, 9, 6, 6),
                    BackColor = t.BgOverride ?? BgKpiTile,
                    FlexSize = Vector2.one
                };
                tile.OnRealize += LockHorizontalFlex;
                tile.AddChild(MakeLeftLabel("Lbl", $"<color=#94A3B8>{t.Label}</color>", wrap: false));
                tile.AddChild(MakeLeftLabel("Val", $"<size=15><b><color={t.ValueColor}>{t.Value}</color></b></size>", wrap: false));
                if (!string.IsNullOrEmpty(t.Subtext))
                    tile.AddChild(MakeLeftLabel("Sub", $"<color=#CBD5E1>{t.Subtext}</color>"));
                row.AddChild(tile);
            }

            row.AddTo(parent);
        }

        public static string CleanCnName(string fullName, int maxLen = 14)
        {
            if (string.IsNullOrEmpty(fullName)) return "";
            string clean = fullName.Split('(')[0].Split('（')[0].Trim();
            if (clean.Length <= maxLen) return clean;
            return clean.Substring(0, maxLen) + "…";
        }

        public static string BuildingCategoryCn(string cat)
        {
            switch (cat)
            {
                case "oxygen": return "制氧";
                case "power": return "电力";
                case "refining": return "精炼加工";
                case "thermal_phase": return "热力相变";
                case "food": return "烹饪食品";
                case "ranching_farm": return "养殖农业";
                case "science_rad": return "科研辐射";
                case "bionic": return "仿生";
                case "aquatic_prehistoric": return "水生/史前";
                case "logistics": return "物流泵送";
                case "utility": return "控温杂项";
                default: return string.IsNullOrEmpty(cat) ? "通用" : cat;
            }
        }
        public static void AttachDialogAutoFit(GameObject dialogGo, float maxWidthFraction = 0.94f, float maxHeightFraction = 0.90f)
        {
            if (dialogGo == null) return;
            var fitter = dialogGo.GetComponent<DialogViewportAutoFit>() ?? dialogGo.AddComponent<DialogViewportAutoFit>();
            fitter.MaxWidthFraction = maxWidthFraction;
            fitter.MaxHeightFraction = maxHeightFraction;
            fitter.FitNow();
        }
    }

    /// <summary>
    /// Continuously locks a vertical ScrollRect's viewport and content RectTransform widths
    /// so no child layout pass (e.g. TMP_InputField editing or dynamic card updates) can widen
    /// the scroll content beyond its fixed column viewport.
    /// </summary>
    internal sealed class ScrollContentWidthLocker : MonoBehaviour
    {
        private GameObject _scrollGo;
        private ScrollRect _scrollRect;
        private RectTransform _contentRt;
        private float _lastLockedWidth = -1f;

        public void Bind(GameObject scrollGo, ScrollRect scrollRect)
        {
            _scrollGo = scrollGo;
            _scrollRect = scrollRect;
            _contentRt = GetComponent<RectTransform>();
            EnforceWidth(forceRebuild: false);
        }

        private void OnEnable()
        {
            EnforceWidth(forceRebuild: false);
        }

        private void OnRectTransformDimensionsChange()
        {
            EnforceWidth(forceRebuild: false);
        }

        private void LateUpdate()
        {
            EnforceWidth(forceRebuild: true);
        }

        private void EnforceWidth(bool forceRebuild)
        {
            if (_contentRt == null) _contentRt = GetComponent<RectTransform>();
            if (_contentRt == null) return;

            bool changed = false;

            if (_scrollRect != null && _scrollRect.viewport != null && _scrollGo != null)
            {
                var vp = _scrollRect.viewport;
                var scrollRt = _scrollGo.GetComponent<RectTransform>();
                if (scrollRt != null && vp != scrollRt)
                {
                    float barW = 0f;
                    if (_scrollRect.verticalScrollbar != null && _scrollRect.verticalScrollbar.gameObject.activeInHierarchy)
                    {
                        var barRt = _scrollRect.verticalScrollbar.GetComponent<RectTransform>();
                        barW = barRt != null && barRt.rect.width > 1f ? barRt.rect.width : 8f;
                    }
                    if (vp.anchorMin != Vector2.zero || vp.anchorMax != Vector2.one ||
                        Mathf.Abs(vp.offsetMin.x) > 0.5f || Mathf.Abs(vp.offsetMax.x + barW) > 0.5f)
                    {
                        vp.anchorMin = Vector2.zero;
                        vp.anchorMax = Vector2.one;
                        vp.offsetMin = new Vector2(0f, vp.offsetMin.y);
                        vp.offsetMax = new Vector2(-barW, vp.offsetMax.y);
                        changed = true;
                    }
                }
            }

            if (_contentRt.anchorMin != new Vector2(0f, 1f) ||
                _contentRt.anchorMax != new Vector2(1f, 1f) ||
                _contentRt.pivot != new Vector2(0f, 1f) ||
                Mathf.Abs(_contentRt.sizeDelta.x) > 0.5f ||
                Mathf.Abs(_contentRt.anchoredPosition.x) > 0.5f)
            {
                _contentRt.anchorMin = new Vector2(0f, 1f);
                _contentRt.anchorMax = new Vector2(1f, 1f);
                _contentRt.pivot = new Vector2(0f, 1f);
                _contentRt.sizeDelta = new Vector2(0f, _contentRt.sizeDelta.y);
                _contentRt.anchoredPosition = new Vector2(0f, _contentRt.anchoredPosition.y);
                changed = true;
            }

            float curW = _contentRt.rect.width;
            if (curW > 24f && Mathf.Abs(curW - _lastLockedWidth) > 1f)
            {
                _lastLockedWidth = curW;
                changed = true;
            }

            if (changed && forceRebuild)
                LayoutRebuilder.MarkLayoutForRebuild(_contentRt);
        }
    }

    /// <summary>
    /// Native Unity LayoutGroup that lays out child controls left-to-right and wraps automatically
    /// onto subsequent lines whenever the next child would exceed the container's realized pixel width.
    /// Reports minWidth=0 / preferredWidth=0 so it never pushes parent cards wider than the column.
    /// </summary>
    internal sealed class FlowWrapLayoutGroup : LayoutGroup
    {
        public float SpacingX = 5f;
        public float SpacingY = 4f;

        private float _lastMeasuredHeight = -1f;
        private bool _needsParentRebuild;
        private readonly List<float> _childWidths = new List<float>();
        private readonly List<float> _childHeights = new List<float>();

        private void LateUpdate()
        {
            if (!_needsParentRebuild) return;
            _needsParentRebuild = false;
            if (rectTransform.parent is RectTransform parentRt)
                LayoutRebuilder.MarkLayoutForRebuild(parentRt);
        }

        public override void CalculateLayoutInputHorizontal()
        {
            base.CalculateLayoutInputHorizontal();
            SetLayoutInputForAxis(0f, 0f, 1f, 0);
        }

        public override void CalculateLayoutInputVertical()
        {
            float availW = GetAvailableWidth();
            float totalH = ComputeAndOptionallyApply(availW, applyAxis: -1);
            SetLayoutInputForAxis(totalH, totalH, 0f, 1);
            _lastMeasuredHeight = totalH;
        }

        public override void SetLayoutHorizontal()
        {
            float availW = GetAvailableWidth();
            float totalH = ComputeAndOptionallyApply(availW, applyAxis: 0);
            if (Mathf.Abs(totalH - _lastMeasuredHeight) > 0.5f)
            {
                _lastMeasuredHeight = totalH;
                _needsParentRebuild = true;
            }
        }

        public override void SetLayoutVertical()
        {
            float availW = GetAvailableWidth();
            ComputeAndOptionallyApply(availW, applyAxis: 1);
        }

        private float GetAvailableWidth()
        {
            float w = rectTransform.rect.width - padding.horizontal;
            if (w < 40f && rectTransform.parent is RectTransform prt)
            {
                float pw = prt.rect.width - 24f;
                if (pw >= 40f) w = pw;
            }
            return w >= 40f ? w : 560f;
        }

        private float ComputeAndOptionallyApply(float availW, int applyAxis)
        {
            int count = rectChildren.Count;
            if (count == 0)
                return padding.vertical;

            _childWidths.Clear();
            _childHeights.Clear();
            for (int i = 0; i < count; i++)
            {
                var c = rectChildren[i];
                float cw = Mathf.Max(LayoutUtility.GetMinWidth(c), LayoutUtility.GetPreferredWidth(c));
                if (cw < 1f) cw = c.rect.width > 1f ? c.rect.width : 28f;
                cw = Mathf.Min(cw, availW);

                float ch = Mathf.Max(LayoutUtility.GetMinHeight(c), LayoutUtility.GetPreferredHeight(c));
                if (ch < 1f) ch = c.rect.height > 1f ? c.rect.height : 22f;

                _childWidths.Add(cw);
                _childHeights.Add(ch);
            }

            float curY = padding.top;
            int idx = 0;
            while (idx < count)
            {
                int rowStart = idx;
                float rowX = 0f;
                float rowH = 0f;

                while (idx < count)
                {
                    float cw = _childWidths[idx];
                    float ch = _childHeights[idx];
                    float nextX = idx == rowStart ? cw : rowX + SpacingX + cw;
                    if (idx > rowStart && nextX > availW + 0.5f)
                        break;

                    rowX = nextX;
                    if (ch > rowH) rowH = ch;
                    idx++;
                }

                float placeX = padding.left;
                for (int k = rowStart; k < idx; k++)
                {
                    var c = rectChildren[k];
                    float cw = _childWidths[k];
                    float ch = _childHeights[k];
                    if (applyAxis == 0)
                    {
                        SetChildAlongAxis(c, 0, placeX, cw);
                    }
                    else if (applyAxis == 1)
                    {
                        float offsetY = curY + Mathf.Max(0f, (rowH - ch) * 0.5f);
                        SetChildAlongAxis(c, 1, offsetY, ch);
                    }
                    placeX += cw + SpacingX;
                }

                curY += rowH;
                if (idx < count)
                    curY += SpacingY;
            }

            return curY + padding.bottom;
        }
    }

    /// <summary>
    /// Forces PLib PLabel LocText to wrap cleanly within its actual realized column width
    /// and updates LayoutElement preferredHeight so multi-line text never clips horizontally or vertically.
    /// </summary>
    internal sealed class AutoWrapLabelHelper : MonoBehaviour
    {
        private LocText _lt;
        private LayoutElement _le;
        private RectTransform _rt;
        private float _lastWidth = -1f;
        private string _lastText = null;

        public void Bind(LocText lt, LayoutElement le)
        {
            _lt = lt;
            _le = le;
            _rt = GetComponent<RectTransform>();
            UpdateWrapHeight(force: true);
        }

        private void OnEnable()
        {
            UpdateWrapHeight(force: true);
        }

        private void OnRectTransformDimensionsChange()
        {
            UpdateWrapHeight(force: false);
        }

        private void LateUpdate()
        {
            UpdateWrapHeight(force: false);
        }

        private void UpdateWrapHeight(bool force)
        {
            if (_lt == null || _le == null) return;
            if (_rt == null) _rt = GetComponent<RectTransform>();
            if (_rt == null) return;

            float w = _rt.rect.width;
            if (w < 24f) return;

            string curText = _lt.text ?? "";
            if (!force && Mathf.Abs(w - _lastWidth) < 1.5f && curText == _lastText)
                return;

            _lastWidth = w;
            _lastText = curText;

            _lt.textWrappingMode = TextWrappingModes.Normal;
            _lt.overflowMode = TextOverflowModes.Overflow;

            var ltRt = _lt.rectTransform;
            if (ltRt != null && ltRt != _rt)
            {
                ltRt.anchorMin = Vector2.zero;
                ltRt.anchorMax = Vector2.one;
                ltRt.offsetMin = Vector2.zero;
                ltRt.offsetMax = Vector2.zero;
            }

            Vector2 pref = _lt.GetPreferredValues(curText, w, 0f);
            float h = Mathf.Max(18f, Mathf.Ceil(pref.y) + 2f);
            if (Mathf.Abs(_le.preferredHeight - h) > 0.5f)
            {
                _le.minHeight = h;
                _le.preferredHeight = h;
                if (_rt.parent is RectTransform parentRt)
                    LayoutRebuilder.MarkLayoutForRebuild(parentRt);
            }
        }
    }

    /// <summary>
    /// Automatically keeps a modal dialog inside the current canvas viewport when the player
    /// increases ONI's in-game UI Scale, using uniform localScale so internal text and buttons never clip.
    /// </summary>
    internal sealed class DialogViewportAutoFit : MonoBehaviour
    {
        public float MaxWidthFraction = 0.94f;
        public float MaxHeightFraction = 0.90f;

        private RectTransform _rt;
        private Vector2 _lastCanvasSize = Vector2.zero;
        private Vector2 _lastSelfSize = Vector2.zero;

        private void Awake()
        {
            _rt = GetComponent<RectTransform>();
        }

        private void OnEnable()
        {
            FitNow();
        }

        private void LateUpdate()
        {
            if (_rt == null) _rt = GetComponent<RectTransform>();
            if (_rt == null) return;

            var canvas = GetComponentInParent<Canvas>();
            var canvasRt = canvas != null ? canvas.rootCanvas.GetComponent<RectTransform>() : null;
            if (canvasRt == null) return;

            var cSize = canvasRt.rect.size;
            var sSize = _rt.rect.size;
            if (Mathf.Abs(cSize.x - _lastCanvasSize.x) > 0.5f ||
                Mathf.Abs(cSize.y - _lastCanvasSize.y) > 0.5f ||
                Mathf.Abs(sSize.x - _lastSelfSize.x) > 0.5f ||
                Mathf.Abs(sSize.y - _lastSelfSize.y) > 0.5f)
            {
                FitNow();
            }
        }

        public void FitNow()
        {
            if (_rt == null) _rt = GetComponent<RectTransform>();
            if (_rt == null) return;

            var canvas = GetComponentInParent<Canvas>();
            var canvasRt = canvas != null ? canvas.rootCanvas.GetComponent<RectTransform>() : null;
            if (canvasRt == null) return;

            var cSize = canvasRt.rect.size;
            var sSize = _rt.rect.size;
            if (cSize.x < 200f || cSize.y < 150f || sSize.x < 50f || sSize.y < 50f) return;

            _lastCanvasSize = cSize;
            _lastSelfSize = sSize;

            float availW = cSize.x * MaxWidthFraction;
            float availH = cSize.y * MaxHeightFraction;
            float scale = Mathf.Min(1f, availW / sSize.x, availH / sSize.y);
            scale = Mathf.Clamp(scale, 0.45f, 1f);
            _rt.localScale = new Vector3(scale, scale, 1f);
        }
    }
}
