using System.Collections.Generic;
using PeterHan.PLib.UI;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace OniRocketMiningTimerMod.UI
{
    /// <summary>
    /// 统一构造《缺氧》原版风格的紧凑侧边栏卡片、指标行（左标签 / 右数值）与悬浮提示。
    /// </summary>
    internal static class MiningUiHelpers
    {
        public static readonly Color CardBgColor = new Color(0.94f, 0.95f, 0.97f, 1f);
        public static readonly Color HeroBgColor = new Color(0.84f, 0.89f, 0.96f, 1f);
        public static readonly Color SectionHeaderBgColor = new Color(0.87f, 0.90f, 0.94f, 1f);
        public static readonly Color DividerColor = new Color(0.78f, 0.81f, 0.88f, 1f);

        public sealed class MetricRowRefs
        {
            public GameObject RowGo;
            public LocText LabelText;
            public LocText ValueText;
            public ToolTip ToolTip;
        }

        public static void ConfigureSideScreenRoot(GameObject root)
        {
            var vlg = root.AddOrGet<VerticalLayoutGroup>();
            vlg.childControlWidth = true;
            vlg.childControlHeight = true;
            vlg.childForceExpandWidth = true;
            vlg.childForceExpandHeight = false;
            vlg.padding = new RectOffset(4, 4, 4, 4);

            var csf = root.AddOrGet<ContentSizeFitter>();
            csf.horizontalFit = ContentSizeFitter.FitMode.Unconstrained;
            csf.verticalFit = ContentSizeFitter.FitMode.PreferredSize;

            var le = root.AddOrGet<LayoutElement>();
            le.minWidth = 0f;
            le.preferredWidth = -1f;
            le.flexibleWidth = 1f;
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
                var le = go.AddOrGet<LayoutElement>();
                le.minWidth = 0f;
                le.preferredWidth = 0f;
                le.flexibleWidth = 1f;
                le.minHeight = 1f;
                le.preferredHeight = 1f;
            });
            return div;
        }

        public static PPanel CreateSectionHeader(string name, string titleText)
        {
            var header = new PPanel(name)
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                Margin = new RectOffset(6, 6, 3, 3),
                BackColor = SectionHeaderBgColor,
                FlexSize = Vector2.right
            };
            var lbl = new PLabel(name + "Label")
            {
                Text = titleText,
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleLeft,
                FlexSize = Vector2.right
            };
            lbl.AddOnRealize(go =>
            {
                var lt = go.GetComponentInChildren<LocText>(true);
                ConfigureSingleLineLabel(lt, 11.5f, FontStyles.Bold, TextAlignmentOptions.MidlineLeft);
            });
            header.AddChild(lbl);
            return header;
        }

        public static PLabel CreateWrapText(
            string name,
            string initialText,
            float fontSize,
            List<WrapLabelHelper> helperList,
            System.Action<GameObject, LocText, ToolTip> onReady,
            FontStyles style = FontStyles.Normal)
        {
            var lbl = new PLabel(name)
            {
                Text = initialText ?? string.Empty,
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleLeft,
                DynamicSize = false,
                FlexSize = Vector2.right
            };
            lbl.AddOnRealize(go =>
            {
                var lt = go.GetComponentInChildren<LocText>(true);
                ConfigureFullWidthWrapLabel(go, lt, fontSize, style, helperList);
                var tt = go.AddOrGet<ToolTip>();
                onReady?.Invoke(go, lt, tt);
            });
            return lbl;
        }

        /// <summary>
        /// 创建标准左右对齐指标行：左侧指标名 + 右侧醒目数值，支持整行悬浮提示。
        /// </summary>
        public static PPanel CreateMetricRow(
            string name,
            string labelText,
            float fontSize,
            out MetricRowRefs refs,
            bool boldValue = true)
        {
            var localRefs = new MetricRowRefs();
            refs = localRefs;

            var row = new PPanel(name)
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                Spacing = 6,
                Margin = new RectOffset(2, 2, 1, 1),
                FlexSize = Vector2.right
            };
            row.AddOnRealize(go =>
            {
                localRefs.RowGo = go;
                localRefs.ToolTip = go.AddOrGet<ToolTip>();
                // 挂载透明 Graphic 确保鼠标悬停整行都能稳定触发 ToolTip
                var hitBg = go.AddOrGet<Image>();
                hitBg.color = new Color(0f, 0f, 0f, 0f);
                hitBg.raycastTarget = true;
            });

            var leftLabel = new PLabel(name + "Label")
            {
                Text = labelText ?? string.Empty,
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleLeft,
                FlexSize = Vector2.right
            };
            leftLabel.AddOnRealize(go =>
            {
                localRefs.LabelText = go.GetComponentInChildren<LocText>(true);
                ConfigureSingleLineLabel(localRefs.LabelText, fontSize, FontStyles.Normal, TextAlignmentOptions.MidlineLeft);
                var le = go.AddOrGet<LayoutElement>();
                le.minWidth = 60f;
                le.flexibleWidth = 1f;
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
                localRefs.ValueText = go.GetComponentInChildren<LocText>(true);
                ConfigureSingleLineLabel(
                    localRefs.ValueText,
                    fontSize,
                    boldValue ? FontStyles.Bold : FontStyles.Normal,
                    TextAlignmentOptions.MidlineRight);
                var le = go.AddOrGet<LayoutElement>();
                le.minWidth = 62f;
                le.flexibleWidth = 0f;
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

            foreach (var beh in labelRoot.GetComponents<Behaviour>())
            {
                if (beh is ILayoutGroup)
                    beh.enabled = false;
            }

            var le = labelRoot.AddOrGet<LayoutElement>();
            le.layoutPriority = 10;
            le.minWidth = 0f;
            le.preferredWidth = 0f;
            le.flexibleWidth = 1f;
            float baseH = Mathf.Ceil(fontSize + 6f);
            le.minHeight = baseH;
            le.preferredHeight = baseH;

            if (label == null)
                return;

            label.enableAutoSizing = false;
            label.fontSize = fontSize;
            label.fontStyle = style;
            label.enableWordWrapping = true;
            label.overflowMode = TextOverflowModes.Overflow;
            label.alignment = TextAlignmentOptions.MidlineLeft;

            var rootRt = labelRoot.GetComponent<RectTransform>();
            var ltRt = label.rectTransform;
            if (ltRt != null && ltRt != rootRt)
            {
                ltRt.anchorMin = Vector2.zero;
                ltRt.anchorMax = Vector2.one;
                ltRt.offsetMin = Vector2.zero;
                ltRt.offsetMax = Vector2.zero;
                ltRt.pivot = new Vector2(0f, 0.5f);
            }

            var helper = labelRoot.AddOrGet<WrapLabelHelper>();
            helper.Bind(label, le, 224f);
            if (helperList != null && !helperList.Contains(helper))
                helperList.Add(helper);
        }

        public static void ConfigureSingleLineLabel(
            LocText label,
            float fontSize,
            FontStyles style,
            TextAlignmentOptions alignment)
        {
            if (label == null)
                return;

            label.enableAutoSizing = false;
            label.fontSize = fontSize;
            label.fontStyle = style;
            label.enableWordWrapping = false;
            label.overflowMode = TextOverflowModes.Ellipsis;
            label.alignment = alignment;
        }
    }
}
