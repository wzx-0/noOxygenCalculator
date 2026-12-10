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
                inp.caretColor = new Color(0.22f, 0.74f, 0.97f, 1f);
                inp.selectionColor = new Color(0.22f, 0.74f, 0.97f, 0.32f);
                if (inp.textComponent != null)
                    inp.textComponent.color = new Color(0.95f, 0.97f, 0.99f, 1f);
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
        /// after PLib PScrollPane finishes building or after a layout refresh.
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
        /// Creates a flexible label whose horizontal LayoutElement reports minWidth=0, preferredWidth=0,
        /// flexibleWidth=1 at high priority so long text can never inflate column width or push sibling
        /// buttons off the right edge. Vertical height remains unconstrained so wrapped multi-line height works.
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
                if (wrap && lt != null)
                {
                    var helper = go.GetComponent<AutoWrapLabelHelper>() ?? go.AddComponent<AutoWrapLabelHelper>();
                    helper.Bind(lt, le);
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
            return new PPanel(name)
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 4,
                Margin = new RectOffset(10, 10, 7, 7),
                BackColor = bgColor ?? BgCard,
                FlexSize = Vector2.right
            };
        }

        public static PPanel CreateToolbarCard(string name)
        {
            return new PPanel(name)
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 4,
                Margin = new RectOffset(8, 8, 6, 6),
                BackColor = BgToolbar,
                FlexSize = Vector2.right
            };
        }

        public static PPanel CreateHRow(string name, int spacing = 5)
        {
            return new PPanel(name)
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                Spacing = spacing,
                FlexSize = Vector2.right
            };
        }

        /// <summary>
        /// Adds a list of action buttons to a vertical card, automatically wrapping them into
        /// multiple horizontal rows (at most <paramref name="maxPerRow"/> buttons per row) so
        /// horizontal rows never exceed the fixed column width.
        /// </summary>
        public static void AddWrappedButtonRows(
            PPanel card,
            string baseName,
            string prefixLabel,
            IList<PButton> buttons,
            int maxPerRow = 3)
        {
            if (card == null || buttons == null || buttons.Count == 0) return;
            int step = Math.Max(1, maxPerRow);
            for (int idx = 0; idx < buttons.Count; idx += step)
            {
                var row = CreateHRow(idx == 0 ? baseName : $"{baseName}_{idx}");
                if (!string.IsNullOrEmpty(prefixLabel))
                {
                    row.AddChild(new PLabel($"{baseName}_Lbl_{idx}")
                    {
                        Text = idx == 0 ? prefixLabel : "<color=#94A3B8>      </color>",
                        TextStyle = PUITuning.Fonts.TextLightStyle
                    });
                }
                int limit = Math.Min(idx + step, buttons.Count);
                for (int k = idx; k < limit; k++)
                    row.AddChild(buttons[k]);
                card.AddChild(row);
            }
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
                tile.OnRealize += go =>
                {
                    if (go == null) return;
                    var le = go.GetComponent<LayoutElement>() ?? go.AddComponent<LayoutElement>();
                    le.layoutPriority = 10;
                    le.minWidth = 0f;
                    le.preferredWidth = 0f;
                    le.flexibleWidth = 1f;
                };
                tile.OnRealize += tgo =>
                {
                    if (tgo == null) return;
                    var tle = tgo.GetComponent<LayoutElement>() ?? tgo.AddComponent<LayoutElement>();
                    tle.layoutPriority = 10;
                    tle.minWidth = 0f;
                    tle.preferredWidth = 0f;
                    tle.flexibleWidth = 1f;
                };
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
