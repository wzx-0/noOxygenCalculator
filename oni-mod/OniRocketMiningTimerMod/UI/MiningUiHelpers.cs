using System;
using System.Collections.Generic;
using PeterHan.PLib.UI;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace OniRocketMiningTimerMod.UI
{
    /// <summary>
    /// 统一构造《缺氧》原版风格的紧凑侧边栏卡片、紫红标题栏、左右指标行与悬浮提示。
    /// 所有容器均禁用 PLib BoxLayoutGroup/RelativeLayoutGroup，统一采用标准 UGUI Vertical/HorizontalLayoutGroup，
    /// 彻底避免 LockLayout() 导致的数值被裁成 "..." 或空字符串不创建 LocText 的问题。
    /// </summary>
    internal static class MiningUiHelpers
    {
        public static readonly Color HeaderBgColor = new Color(0.35f, 0.21f, 0.29f, 1f);
        public static readonly Color CardBgColor = new Color(0.95f, 0.96f, 0.97f, 1f);
        public static readonly Color HeroBgColor = new Color(0.86f, 0.91f, 0.97f, 1f);
        public static readonly Color DividerColor = new Color(0.80f, 0.83f, 0.89f, 1f);
        public static readonly Color TextDarkColor = new Color(0.11f, 0.14f, 0.19f, 1f);

        public sealed class MetricRowRefs
        {
            public GameObject RowGo;
            public LocText LabelText;
            public LocText ValueText;
            public LayoutElement ValueLayout;
            public ToolTip ToolTip;
            public float BaseFontSize = 11.5f;
            public float MinValueWidth = 44f;
            public float MaxValueWidth = 138f;

            public void SetValue(string text)
            {
                if (ValueText == null)
                    return;

                string safeText = text ?? string.Empty;
                ValueText.text = safeText;

                if (ValueLayout != null)
                {
                    // 先按标准字号测量完整显示宽度，再恢复 AutoSizing，避免窄列被截成 "..."
                    bool prevAuto = ValueText.enableAutoSizing;
                    ValueText.enableAutoSizing = false;
                    ValueText.fontSize = BaseFontSize;
                    Vector2 pref = ValueText.GetPreferredValues(safeText);
                    ValueText.enableAutoSizing = prevAuto;

                    float targetW = Mathf.Clamp(Mathf.Ceil(pref.x) + 4f, MinValueWidth, MaxValueWidth);
                    if (Mathf.Abs(ValueLayout.preferredWidth - targetW) > 0.5f ||
                        Mathf.Abs(ValueLayout.minWidth - targetW) > 0.5f)
                    {
                        ValueLayout.minWidth = targetW;
                        ValueLayout.preferredWidth = targetW;
                        if (RowGo != null && RowGo.transform is RectTransform rowRt)
                            LayoutRebuilder.MarkLayoutForRebuild(rowRt);
                    }
                }
            }
        }

        public static void DisablePlibLayouts(GameObject go, Type keepLayoutType = null)
        {
            if (go == null)
                return;

            foreach (var beh in go.GetComponents<Behaviour>())
            {
                if (beh == null)
                    continue;
                if (beh is ILayoutGroup && (keepLayoutType == null || beh.GetType() != keepLayoutType))
                    beh.enabled = false;
            }
        }

        public static void StretchFillParent(RectTransform child, RectTransform parent, float padX = 0f, float padY = 0f)
        {
            if (child == null || child == parent)
                return;

            child.anchorMin = Vector2.zero;
            child.anchorMax = Vector2.one;
            child.offsetMin = new Vector2(padX, padY);
            child.offsetMax = new Vector2(-padX, -padY);
            child.pivot = new Vector2(0.5f, 0.5f);
        }

        public static void ConfigureSideScreenRoot(GameObject root)
        {
            if (root == null)
                return;

            DisablePlibLayouts(root, typeof(VerticalLayoutGroup));

            var vlg = root.AddOrGet<VerticalLayoutGroup>();
            vlg.enabled = true;
            vlg.childControlWidth = true;
            vlg.childControlHeight = true;
            vlg.childForceExpandWidth = true;
            vlg.childForceExpandHeight = false;
            vlg.spacing = 0f;
            vlg.padding = new RectOffset(0, 0, 0, 0);

            var csf = root.AddOrGet<ContentSizeFitter>();
            csf.horizontalFit = ContentSizeFitter.FitMode.Unconstrained;
            csf.verticalFit = ContentSizeFitter.FitMode.PreferredSize;

            var le = root.AddOrGet<LayoutElement>();
            le.minWidth = 0f;
            le.preferredWidth = -1f;
            le.flexibleWidth = 1f;
        }

        public static void ConfigureVerticalContainer(
            GameObject go,
            float spacing,
            RectOffset padding = null,
            Color? bgColor = null)
        {
            if (go == null)
                return;

            DisablePlibLayouts(go, typeof(VerticalLayoutGroup));

            var vlg = go.AddOrGet<VerticalLayoutGroup>();
            vlg.enabled = true;
            vlg.childAlignment = TextAnchor.UpperLeft;
            vlg.spacing = spacing;
            vlg.padding = padding ?? new RectOffset(0, 0, 0, 0);
            vlg.childControlWidth = true;
            vlg.childControlHeight = true;
            vlg.childForceExpandWidth = true;
            vlg.childForceExpandHeight = false;

            if (bgColor.HasValue)
            {
                var img = go.AddOrGet<Image>();
                img.color = bgColor.Value;
            }

            var le = go.AddOrGet<LayoutElement>();
            le.minWidth = 0f;
            le.preferredWidth = -1f;
            le.flexibleWidth = 1f;
        }

        /// <summary>
        /// 创建与原版「目的地」「开采资源」视觉一致的 22px 紧凑深紫红标题条，右侧带折叠/详情切换按钮。
        /// </summary>
        public static PPanel CreateCollapsibleHeader(
            string name,
            string titleText,
            string toggleInitialText,
            System.Action onToggle,
            System.Action<LocText> onToggleLabelReady)
        {
            var header = new PPanel(name)
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                BackColor = HeaderBgColor,
                FlexSize = Vector2.right
            };
            header.AddOnRealize(go =>
            {
                DisablePlibLayouts(go, typeof(HorizontalLayoutGroup));

                var hlg = go.AddOrGet<HorizontalLayoutGroup>();
                hlg.enabled = true;
                hlg.childAlignment = TextAnchor.MiddleLeft;
                hlg.spacing = 4f;
                hlg.padding = new RectOffset(6, 4, 2, 2);
                hlg.childControlWidth = true;
                hlg.childControlHeight = true;
                hlg.childForceExpandWidth = false;
                hlg.childForceExpandHeight = false;

                var le = go.AddOrGet<LayoutElement>();
                le.minWidth = 0f;
                le.preferredWidth = -1f;
                le.flexibleWidth = 1f;
                le.minHeight = 22f;
                le.preferredHeight = 22f;
            });

            var titleLbl = new PLabel(name + "Title")
            {
                Text = string.IsNullOrEmpty(titleText) ? " " : titleText,
                TextStyle = PUITuning.Fonts.TextLightStyle,
                TextAlignment = TextAnchor.MiddleLeft,
                FlexSize = Vector2.right
            };
            titleLbl.AddOnRealize(go =>
            {
                DisablePlibLayouts(go);
                var lt = go.GetComponentInChildren<LocText>(true);
                ConfigureSingleLineLabel(lt, 11.5f, FontStyles.Bold, TextAlignmentOptions.MidlineLeft, Color.white, 9.5f);
                if (lt != null)
                    StretchFillParent(lt.rectTransform, go.GetComponent<RectTransform>());

                var le = go.AddOrGet<LayoutElement>();
                le.layoutPriority = 10;
                le.minWidth = 60f;
                le.preferredWidth = 0f;
                le.flexibleWidth = 1f;
                le.minHeight = 18f;
                le.preferredHeight = 18f;
            });
            header.AddChild(titleLbl);

            var toggleBtn = new PButton(name + "ToggleBtn")
            {
                Text = string.IsNullOrEmpty(toggleInitialText) ? "+" : toggleInitialText,
                TextStyle = PUITuning.Fonts.TextLightStyle,
                Color = PUITuning.Colors.ButtonPinkStyle,
                OnClick = _ => onToggle?.Invoke()
            };
            toggleBtn.AddOnRealize(go =>
            {
                DisablePlibLayouts(go);
                var lt = go.GetComponentInChildren<LocText>(true);
                ConfigureSingleLineLabel(lt, 10f, FontStyles.Bold, TextAlignmentOptions.Center, Color.white, 8.5f);
                if (lt != null)
                {
                    lt.raycastTarget = false;
                    StretchFillParent(lt.rectTransform, go.GetComponent<RectTransform>(), 2f, 0f);
                    onToggleLabelReady?.Invoke(lt);
                }

                var le = go.AddOrGet<LayoutElement>();
                le.layoutPriority = 10;
                le.minWidth = 48f;
                le.preferredWidth = 52f;
                le.flexibleWidth = 0f;
                le.minHeight = 18f;
                le.preferredHeight = 18f;
            });
            header.AddChild(toggleBtn);

            return header;
        }

        public static PPanel CreateDivider(string name)
        {
            var div = new PPanel(name)
            {
                BackColor = DividerColor,
                FlexSize = Vector2.right
            };
            div.AddOnRealize(go =>
            {
                DisablePlibLayouts(go);
                var le = go.AddOrGet<LayoutElement>();
                le.layoutPriority = 10;
                le.minWidth = 0f;
                le.preferredWidth = 0f;
                le.flexibleWidth = 1f;
                le.minHeight = 1f;
                le.preferredHeight = 1f;
            });
            return div;
        }

        public static PLabel CreateWrapText(
            string name,
            string initialText,
            float fontSize,
            List<WrapLabelHelper> helperList,
            Action<GameObject, LocText, ToolTip> onReady,
            FontStyles style = FontStyles.Normal)
        {
            // 重要：PLib PLabel 仅在 Text 非空时才创建 LocText 子物体，因此传入空串时必须用空格占位
            string buildText = string.IsNullOrEmpty(initialText) ? " " : initialText;
            var lbl = new PLabel(name)
            {
                Text = buildText,
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.UpperLeft,
                DynamicSize = false,
                FlexSize = Vector2.right
            };
            lbl.AddOnRealize(go =>
            {
                var lt = go.GetComponentInChildren<LocText>(true);
                if (lt != null)
                    lt.text = initialText ?? string.Empty;
                ConfigureFullWidthWrapLabel(go, lt, fontSize, style, helperList);
                var tt = go.AddOrGet<ToolTip>();
                onReady?.Invoke(go, lt, tt);
            });
            return lbl;
        }

        /// <summary>
        /// 创建标准左右对齐指标行：左侧指标名 + 右侧自适应宽度醒目数值，支持整行悬浮提示。
        /// </summary>
        public static PPanel CreateMetricRow(
            string name,
            string labelText,
            float fontSize,
            out MetricRowRefs refs,
            bool boldValue = true,
            bool boldLabel = false,
            float rowHeight = 17f,
            Color? bgColor = null,
            RectOffset padding = null)
        {
            var localRefs = new MetricRowRefs
            {
                BaseFontSize = fontSize
            };
            refs = localRefs;

            RectOffset pad = padding ?? new RectOffset(2, 2, 0, 0);
            float innerHeight = Mathf.Max(14f, rowHeight - pad.top - pad.bottom);

            var row = new PPanel(name)
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                FlexSize = Vector2.right
            };
            row.AddOnRealize(go =>
            {
                localRefs.RowGo = go;
                DisablePlibLayouts(go, typeof(HorizontalLayoutGroup));

                var hlg = go.AddOrGet<HorizontalLayoutGroup>();
                hlg.enabled = true;
                hlg.childAlignment = TextAnchor.MiddleLeft;
                hlg.spacing = 4f;
                hlg.padding = pad;
                hlg.childControlWidth = true;
                hlg.childControlHeight = true;
                hlg.childForceExpandWidth = false;
                hlg.childForceExpandHeight = false;

                var rowLe = go.AddOrGet<LayoutElement>();
                rowLe.layoutPriority = 10;
                rowLe.minWidth = 0f;
                rowLe.preferredWidth = -1f;
                rowLe.flexibleWidth = 1f;
                rowLe.minHeight = rowHeight;
                rowLe.preferredHeight = rowHeight;

                localRefs.ToolTip = go.AddOrGet<ToolTip>();
                // 挂载 Graphic 确保鼠标悬停整行都能稳定触发 ToolTip
                var hitBg = go.AddOrGet<Image>();
                hitBg.color = bgColor ?? new Color(0f, 0f, 0f, 0f);
                hitBg.raycastTarget = true;
            });

            var leftLabel = new PLabel(name + "Label")
            {
                Text = string.IsNullOrEmpty(labelText) ? " " : labelText,
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleLeft,
                FlexSize = Vector2.right
            };
            leftLabel.AddOnRealize(go =>
            {
                DisablePlibLayouts(go);
                localRefs.LabelText = go.GetComponentInChildren<LocText>(true);
                ConfigureSingleLineLabel(
                    localRefs.LabelText,
                    fontSize,
                    boldLabel ? FontStyles.Bold : FontStyles.Normal,
                    TextAlignmentOptions.MidlineLeft,
                    TextDarkColor,
                    9.5f);
                if (localRefs.LabelText != null)
                {
                    localRefs.LabelText.raycastTarget = false;
                    StretchFillParent(localRefs.LabelText.rectTransform, go.GetComponent<RectTransform>());
                }

                var le = go.AddOrGet<LayoutElement>();
                le.layoutPriority = 10;
                le.minWidth = 48f;
                le.preferredWidth = 0f;
                le.flexibleWidth = 1f;
                le.minHeight = innerHeight;
                le.preferredHeight = innerHeight;
            });
            row.AddChild(leftLabel);

            var rightLabel = new PLabel(name + "Value")
            {
                Text = "--",
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleRight
            };
            rightLabel.AddOnRealize(go =>
            {
                DisablePlibLayouts(go);
                localRefs.ValueText = go.GetComponentInChildren<LocText>(true);
                ConfigureSingleLineLabel(
                    localRefs.ValueText,
                    fontSize,
                    boldValue ? FontStyles.Bold : FontStyles.Normal,
                    TextAlignmentOptions.MidlineRight,
                    TextDarkColor,
                    9f);
                if (localRefs.ValueText != null)
                {
                    localRefs.ValueText.raycastTarget = false;
                    StretchFillParent(localRefs.ValueText.rectTransform, go.GetComponent<RectTransform>());
                }

                var le = go.AddOrGet<LayoutElement>();
                le.layoutPriority = 10;
                le.minWidth = 56f;
                le.preferredWidth = 68f;
                le.flexibleWidth = 0f;
                le.minHeight = innerHeight;
                le.preferredHeight = innerHeight;
                localRefs.ValueLayout = le;
            });
            row.AddChild(rightLabel);

            return row;
        }

        public static void SetToolTipText(ToolTip tt, string text)
        {
            if (tt == null)
                return;

            tt.ClearMultiStringTooltip();
            if (!string.IsNullOrEmpty(text))
                tt.SetSimpleTooltip(text);
        }

        public static void ConfigureFullWidthWrapLabel(
            GameObject labelRoot,
            LocText label,
            float fontSize,
            FontStyles style,
            List<WrapLabelHelper> helperList)
        {
            if (labelRoot == null)
                return;

            DisablePlibLayouts(labelRoot);

            var le = labelRoot.AddOrGet<LayoutElement>();
            le.layoutPriority = 10;
            le.minWidth = 0f;
            le.preferredWidth = 0f;
            le.flexibleWidth = 1f;
            float baseH = string.IsNullOrEmpty(label?.text) ? 0f : Mathf.Ceil(fontSize + 4f);
            le.minHeight = baseH;
            le.preferredHeight = baseH;

            if (label == null)
                return;

            label.enableAutoSizing = false;
            label.fontSize = fontSize;
            label.fontStyle = style;
            label.color = TextDarkColor;
            label.enableWordWrapping = true;
            label.overflowMode = TextOverflowModes.Overflow;
            label.alignment = TextAlignmentOptions.TopLeft;

            StretchFillParent(label.rectTransform, labelRoot.GetComponent<RectTransform>());

            var helper = labelRoot.AddOrGet<WrapLabelHelper>();
            helper.Bind(label, le, 224f);
            if (helperList != null && !helperList.Contains(helper))
                helperList.Add(helper);
        }

        public static void ConfigureSingleLineLabel(
            LocText label,
            float fontSize,
            FontStyles style,
            TextAlignmentOptions alignment,
            Color? color = null,
            float minAutoSize = 0f)
        {
            if (label == null)
                return;

            label.fontStyle = style;
            label.color = color ?? TextDarkColor;
            label.enableWordWrapping = false;
            label.overflowMode = TextOverflowModes.Ellipsis;
            label.alignment = alignment;

            if (minAutoSize > 0f && minAutoSize < fontSize)
            {
                label.enableAutoSizing = true;
                label.fontSizeMax = fontSize;
                label.fontSizeMin = minAutoSize;
                label.fontSize = fontSize;
            }
            else
            {
                label.enableAutoSizing = false;
                label.fontSize = fontSize;
            }
        }

        public static void RebuildSideScreenHierarchy(GameObject panelRoot, Transform sideScreenTransform)
        {
            if (panelRoot != null && panelRoot.transform is RectTransform panelRt)
                LayoutRebuilder.ForceRebuildLayoutImmediate(panelRt);

            if (sideScreenTransform is RectTransform ssRt)
            {
                LayoutRebuilder.ForceRebuildLayoutImmediate(ssRt);
                if (ssRt.parent is RectTransform parentRt)
                    LayoutRebuilder.MarkLayoutForRebuild(parentRt);
            }
        }
    }
}
