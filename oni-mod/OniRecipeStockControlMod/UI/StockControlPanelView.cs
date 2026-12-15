using System;
using System.Collections.Generic;
using System.Globalization;
using OniRecipeStockControlMod.Engine;
using OniRecipeStockControlMod.Models;
using PeterHan.PLib.Options;
using PeterHan.PLib.UI;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace OniRecipeStockControlMod.UI
{
    /// <summary>
    /// 标记组件：挂载在库存控制面板的 KSlider 上，用于阻止鼠标滚轮误触滑条并把滚轮事件转发给父级 ScrollRect。
    /// </summary>
    public sealed class SliderScrollBlocker : MonoBehaviour
    {
    }

    /// <summary>
    /// 可复用的库存控制 UI 面板（同时服务于配方弹窗 SelectedRecipeQueueScreen 与单配方/转化建筑侧边栏 BuildingStockSideScreen）。
    /// 采用与原版 EffectsDescriptorPanel / IngredientsDescriptorPanel 一致的浅色卡片风格。
    /// </summary>
    public sealed class StockControlPanelView
    {
        /// <summary>
        /// 多产物配方的单个可选监控产物描述符。
        /// </summary>
        public readonly struct OutputOption
        {
            public readonly Tag RawTag;
            public readonly string DisplayName;
            public readonly string ToolTip;
            public readonly bool IsSelected;

            public OutputOption(Tag rawTag, string displayName, string toolTip, bool isSelected)
            {
                RawTag = rawTag;
                DisplayName = displayName ?? string.Empty;
                ToolTip = toolTip ?? string.Empty;
                IsSelected = isSelected;
            }
        }

        private static readonly Color CardBgColor = new Color(0.94f, 0.95f, 0.97f, 1f);
        private static readonly Color HeaderBgColor = new Color(0.84f, 0.87f, 0.93f, 1f);
        private static readonly Color DividerColor = new Color(0.78f, 0.81f, 0.88f, 1f);

        public GameObject Root { get; private set; }

        private LayoutElement rootLayoutElement;
        private readonly List<LayoutElement> fullWidthLabelElements = new List<LayoutElement>();
        private GameObject enableToggleGo;
        private GameObject detailsContainer;
        private GameObject outputSelectorContainer;
        private GameObject outputButtonsHost;
        private LocText stockInfoLabel;
        private GameObject stockDetailRowGo;
        private LocText stockDetailLabel;

        private TMP_InputField targetInputField;
        private KSlider targetSlider;
        private LocText unitButtonLabel;

        private GameObject restartToggleGo;
        private GameObject restartRowContainer;
        private TMP_InputField restartInputField;
        private KSlider restartSlider;
        private LocText restartHintLabel;

        private LocText scanIntervalValueLabel;

        private RecipeStockRule currentRule;
        private StockQueryResult lastStockResult;
        private string lastOutputOptionsSignature;
        private System.Action onRuleChanged;
        private System.Action<bool> onEnableToggled;
        private System.Action<Tag> onOutputSelected;
        private bool isRefreshing;

        public static StockControlPanelView Create(Transform parent, bool showHeader = true)
        {
            var view = new StockControlPanelView();
            view.BuildUi(parent, showHeader);
            return view;
        }

        private void BuildUi(Transform parent, bool showHeader)
        {
            var rootPanel = new PPanel("RecipeStockControlPanel")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 0,
                Margin = new RectOffset(0, 0, 0, 0),
                BackColor = CardBgColor,
                FlexSize = Vector2.right
            };

            if (showHeader)
            {
                // 标题栏（对齐原版「原料」「效果」浅蓝灰标题条；单产物侧边栏已有外层标题栏时隐藏）
                var headerPanel = new PPanel("StockControlHeader")
                {
                    Direction = PanelDirection.Horizontal,
                    Alignment = TextAnchor.MiddleLeft,
                    Margin = new RectOffset(6, 6, 4, 4),
                    BackColor = HeaderBgColor,
                    FlexSize = Vector2.right
                };
                var headerLabel = new PLabel("HeaderTitle")
                {
                    Text = ModStrings.UI.PANEL_HEADER.text,
                    TextStyle = PUITuning.Fonts.TextDarkStyle,
                    TextAlignment = TextAnchor.MiddleLeft,
                    FlexSize = Vector2.right
                };
                headerLabel.AddOnRealize(go =>
                {
                    ConfigureSingleLineLabel(go.GetComponentInChildren<LocText>(), 12.5f, 10.5f, FontStyles.Bold);
                });
                headerPanel.AddChild(headerLabel);
                rootPanel.AddChild(headerPanel);
            }

            // 主体内容区（紧凑边距适配 1080p/1440p/4K 窄侧边栏）
            var bodyPanel = new PPanel("StockControlBody")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 5,
                Margin = new RectOffset(6, 6, 6, 6),
                FlexSize = Vector2.right
            };

            // 1. 总开关（不设 FlexSize 以保持原生左对齐）
            var enableCheckbox = new PCheckBox("EnableStockControl")
            {
                Text = ModStrings.UI.ENABLE_TOGGLE.text,
                CheckSize = new Vector2(18f, 18f),
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                OnChecked = (src, state) =>
                {
                    if (isRefreshing || currentRule == null) return;
                    bool next = state == PCheckBox.STATE_UNCHECKED;
                    PCheckBox.SetCheckState(src, next ? PCheckBox.STATE_CHECKED : PCheckBox.STATE_UNCHECKED);
                    if (onEnableToggled != null)
                        onEnableToggled(next);
                    else
                        currentRule.Enabled = next;
                    RefreshControls();
                }
            };
            enableCheckbox.AddOnRealize(go =>
            {
                enableToggleGo = go;
                ConfigureSingleLineLabel(go.GetComponentInChildren<LocText>(), 12.5f, 10.5f);
            });
            bodyPanel.AddChild(enableCheckbox);

            // 2. 展开详情容器
            var detailsPanel = new PPanel("StockControlDetails")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 5,
                FlexSize = Vector2.right
            };
            detailsPanel.AddOnRealize(go => detailsContainer = go);

            // 2.0 多产物监控选择区（仅当配方/建筑存在 >= 2 种产物时显示，支持直接点选并高亮）
            var outputSelectorPanel = new PPanel("OutputSelectorPanel")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 4,
                FlexSize = Vector2.right
            };
            outputSelectorPanel.AddOnRealize(go =>
            {
                outputSelectorContainer = go;
                go.SetActive(false);
            });

            var outputSelectorTitle = new PLabel("OutputSelectorTitle")
            {
                Text = ModStrings.UI.MONITORED_OUTPUT_TITLE.text,
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleLeft,
                DynamicSize = true,
                FlexSize = Vector2.right
            };
            outputSelectorTitle.AddOnRealize(go => ConfigureFullWidthLabel(go, go.GetComponentInChildren<LocText>(), 11.5f));
            outputSelectorPanel.AddChild(outputSelectorTitle);

            var outputButtonsPanel = new PPanel("OutputButtonsHost")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 4,
                FlexSize = Vector2.right
            };
            outputButtonsPanel.AddOnRealize(go => outputButtonsHost = go);
            outputSelectorPanel.AddChild(outputButtonsPanel);
            detailsPanel.AddChild(outputSelectorPanel);

            // 2.1 当前星球库存显示（自动换行 + 状态独立一行，彻底杜绝右侧截断）+ 可选映射/储库构成明细
            var stockRow = new PPanel("CurrentStockRow")
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                Spacing = 4,
                FlexSize = Vector2.right
            };

            var stockLabel = new PLabel("CurrentStockLabel")
            {
                Text = ModStrings.UI.STOCK_PLACEHOLDER.text,
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleLeft,
                DynamicSize = true,
                FlexSize = Vector2.right
            };
            stockLabel.AddOnRealize(go =>
            {
                stockInfoLabel = go.GetComponentInChildren<LocText>();
                ConfigureFullWidthLabel(go, stockInfoLabel, 12.5f);
            });
            stockRow.AddChild(stockLabel);
            detailsPanel.AddChild(stockRow);

            var stockDetailLabelBuilder = new PLabel("CurrentStockDetailLabel")
            {
                Text = string.Empty,
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleLeft,
                DynamicSize = true,
                FlexSize = Vector2.right
            };
            stockDetailLabelBuilder.AddOnRealize(go =>
            {
                stockDetailRowGo = go;
                stockDetailLabel = go.GetComponentInChildren<LocText>();
                ConfigureFullWidthLabel(go, stockDetailLabel, 11f);
                go.SetActive(false);
            });
            detailsPanel.AddChild(stockDetailLabelBuilder);

            // 2.2 目标重量：输入框 + 单位切换按钮 (kg / t)
            var targetInputRow = new PPanel("TargetInputRow")
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                Spacing = 4,
                FlexSize = Vector2.right
            };
            var targetTitleLabel = new PLabel("TargetLabel")
            {
                Text = ModStrings.UI.TARGET_LABEL.text,
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleLeft
            };
            targetTitleLabel.AddOnRealize(go => ConfigureSingleLineLabel(go.GetComponentInChildren<LocText>(), 12f, 10.5f));
            targetInputRow.AddChild(targetTitleLabel);

            var targetField = new PTextField("TargetWeightInput")
            {
                Text = "500",
                MinWidth = 54,
                Type = PTextField.FieldType.Float,
                OnTextChanged = (_, text) => OnTargetInputChanged(text)
            };
            targetField.AddOnRealize(go => targetInputField = go.GetComponentInChildren<TMP_InputField>());
            targetInputRow.AddChild(targetField);

            var unitBtn = new PButton("UnitToggleButton")
            {
                Text = "kg",
                ToolTip = ModStrings.UI.UNIT_TOOLTIP.text,
                Margin = new RectOffset(6, 6, 2, 2),
                OnClick = _ => OnUnitToggled()
            };
            unitBtn.AddOnRealize(go => unitButtonLabel = go.GetComponentInChildren<LocText>());
            targetInputRow.AddChild(unitBtn);
            detailsPanel.AddChild(targetInputRow);

            // 2.3 目标重量滑动条（挂载 SliderScrollBlocker 防止滚轮误触，并收缩宽度适配窄面板）
            var targetSliderBuilder = new PSliderSingle("TargetWeightSlider")
            {
                MinValue = 0f,
                MaxValue = StockRuleEvaluator.DefaultKgSliderMax,
                InitialValue = 500f,
                IntegersOnly = false,
                FlexSize = Vector2.right,
                OnValueChanged = (_, val) => OnTargetSliderChanged(val)
            };
            targetSliderBuilder.AddOnRealize(go =>
            {
                ConfigureCompactSlider(go);
                targetSlider = go.GetComponentInChildren<KSlider>();
                if (targetSlider != null)
                    targetSlider.gameObject.AddOrGet<SliderScrollBlocker>();
            });
            detailsPanel.AddChild(targetSliderBuilder);

            // 2.4 重启阈值开关（少于 XX% 重新开启，不设 FlexSize 以保持左对齐）
            var restartCheckbox = new PCheckBox("EnableRestartThreshold")
            {
                Text = ModStrings.UI.RESTART_TOGGLE.text,
                CheckSize = new Vector2(18f, 18f),
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                OnChecked = (src, state) =>
                {
                    if (isRefreshing || currentRule == null) return;
                    bool next = state == PCheckBox.STATE_UNCHECKED;
                    PCheckBox.SetCheckState(src, next ? PCheckBox.STATE_CHECKED : PCheckBox.STATE_UNCHECKED);
                    currentRule.RestartThresholdEnabled = next;
                    onRuleChanged?.Invoke();
                    RefreshControls();
                }
            };
            restartCheckbox.AddOnRealize(go =>
            {
                restartToggleGo = go;
                ConfigureSingleLineLabel(go.GetComponentInChildren<LocText>(), 12f, 10.5f);
            });
            detailsPanel.AddChild(restartCheckbox);

            // 2.5 重启阈值输入 + 滑块容器
            var restartPanel = new PPanel("RestartThresholdRow")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 4,
                FlexSize = Vector2.right
            };
            restartPanel.AddOnRealize(go => restartRowContainer = go);

            var restartInputRow = new PPanel("RestartInputRow")
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                Spacing = 4,
                FlexSize = Vector2.right
            };
            var restartPrefixLabel = new PLabel("RestartPctLabel")
            {
                Text = ModStrings.UI.RESTART_PREFIX.text,
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleLeft
            };
            restartPrefixLabel.AddOnRealize(go => ConfigureSingleLineLabel(go.GetComponentInChildren<LocText>(), 12f, 10.5f));
            restartInputRow.AddChild(restartPrefixLabel);

            var restartField = new PTextField("RestartPctInput")
            {
                Text = "90",
                MinWidth = 42,
                Type = PTextField.FieldType.Integer,
                OnTextChanged = (_, text) => OnRestartInputChanged(text)
            };
            restartField.AddOnRealize(go => restartInputField = go.GetComponentInChildren<TMP_InputField>());
            restartInputRow.AddChild(restartField);

            var restartUnitLabel = new PLabel("RestartPctUnitLabel")
            {
                Text = ModStrings.UI.RESTART_SUFFIX.text,
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleLeft
            };
            restartUnitLabel.AddOnRealize(go => ConfigureSingleLineLabel(go.GetComponentInChildren<LocText>(), 12f, 10.5f));
            restartInputRow.AddChild(restartUnitLabel);
            restartPanel.AddChild(restartInputRow);

            var hintLabel = new PLabel("RestartHintLabel")
            {
                Text = ModStrings.UI.RESTART_HINT_PLACEHOLDER.text,
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleLeft,
                DynamicSize = true,
                FlexSize = Vector2.right
            };
            hintLabel.AddOnRealize(go =>
            {
                restartHintLabel = go.GetComponentInChildren<LocText>();
                ConfigureFullWidthLabel(go, restartHintLabel, 11.5f);
            });
            restartPanel.AddChild(hintLabel);

            var restartSliderBuilder = new PSliderSingle("RestartPctSlider")
            {
                MinValue = 1f,
                MaxValue = 99f,
                InitialValue = 90f,
                IntegersOnly = true,
                FlexSize = Vector2.right,
                OnValueChanged = (_, val) => OnRestartSliderChanged(val)
            };
            restartSliderBuilder.AddOnRealize(go =>
            {
                ConfigureCompactSlider(go);
                restartSlider = go.GetComponentInChildren<KSlider>();
                if (restartSlider != null)
                    restartSlider.gameObject.AddOrGet<SliderScrollBlocker>();
            });
            restartPanel.AddChild(restartSliderBuilder);

            detailsPanel.AddChild(restartPanel);
            bodyPanel.AddChild(detailsPanel);

            // 3. 分隔线 + 全局扫描周期快捷设置（游戏内直接可见可调，无需退回主菜单）
            var divider = new PPanel("ScanIntervalDivider")
            {
                BackColor = DividerColor,
                FlexSize = Vector2.right
            };
            divider.AddOnRealize(go =>
            {
                var divLe = go.AddOrGet<LayoutElement>();
                divLe.minWidth = 0f;
                divLe.preferredWidth = 0f;
                divLe.flexibleWidth = 1f;
                divLe.minHeight = 1f;
                divLe.preferredHeight = 1f;
            });
            bodyPanel.AddChild(divider);

            var scanRow = new PPanel("ScanIntervalRow")
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                Spacing = 4,
                FlexSize = Vector2.right
            };
            var scanLabel = new PLabel("ScanIntervalLabel")
            {
                Text = ModStrings.UI.SCAN_INTERVAL_LABEL.text,
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleLeft,
                ToolTip = ModStrings.UI.SCAN_INTERVAL_TOOLTIP.text
            };
            scanLabel.AddOnRealize(go => ConfigureSingleLineLabel(go.GetComponentInChildren<LocText>(), 11.5f, 10f));
            scanRow.AddChild(scanLabel);

            var decBtn = new PButton("ScanIntervalDec")
            {
                Text = "-",
                Margin = new RectOffset(5, 5, 1, 1),
                OnClick = _ => AdjustScanInterval(-1)
            };
            scanRow.AddChild(decBtn);

            var scanValLabel = new PLabel("ScanIntervalValue")
            {
                Text = string.Format(ModStrings.UI.SCAN_INTERVAL_VALUE_FMT.text, 5),
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleCenter
            };
            scanValLabel.AddOnRealize(go =>
            {
                scanIntervalValueLabel = go.GetComponentInChildren<LocText>();
                if (scanIntervalValueLabel != null)
                {
                    scanIntervalValueLabel.fontSize = 11.5f;
                    scanIntervalValueLabel.alignment = TextAlignmentOptions.Center;
                }
                var valLe = go.AddOrGet<LayoutElement>();
                valLe.minWidth = 32f;
            });
            scanRow.AddChild(scanValLabel);

            var incBtn = new PButton("ScanIntervalInc")
            {
                Text = "+",
                Margin = new RectOffset(5, 5, 1, 1),
                OnClick = _ => AdjustScanInterval(1)
            };
            scanRow.AddChild(incBtn);

            bodyPanel.AddChild(scanRow);
            rootPanel.AddChild(bodyPanel);

            Root = rootPanel.Build();
            rootLayoutElement = Root.AddOrGet<LayoutElement>();
            rootLayoutElement.minWidth = 0f;
            rootLayoutElement.preferredWidth = -1f;
            rootLayoutElement.flexibleWidth = 1f;

            var csf = Root.AddOrGet<ContentSizeFitter>();
            csf.horizontalFit = ContentSizeFitter.FitMode.Unconstrained;
            csf.verticalFit = ContentSizeFitter.FitMode.PreferredSize;

            if (parent != null)
            {
                Root.transform.SetParent(parent, false);
                Root.transform.localScale = Vector3.one;
            }
        }

        /// <summary>
        /// 同步外部宿主（如配方详情 ScrollRect 同级卡片）的可用宽度，确保在 1080p/1440p/4K 下均不侵入滚动条，
        /// 同时为内部换行文本分配明确的非零可用宽度，防止 PLib BoxLayoutGroup 将文字宽度压扁为 0。
        /// </summary>
        public void SetConstrainedWidth(float maxWidth)
        {
            if (rootLayoutElement == null)
                return;

            float innerLabelWidth;
            if (maxWidth > 80f)
            {
                rootLayoutElement.minWidth = 0f;
                rootLayoutElement.preferredWidth = maxWidth;
                rootLayoutElement.flexibleWidth = 0f;
                innerLabelWidth = Mathf.Max(120f, maxWidth - 14f);
            }
            else
            {
                rootLayoutElement.minWidth = 0f;
                rootLayoutElement.preferredWidth = -1f;
                rootLayoutElement.flexibleWidth = 1f;
                innerLabelWidth = 200f;
            }

            for (int i = 0; i < fullWidthLabelElements.Count; i++)
            {
                var le = fullWidthLabelElements[i];
                if (le == null)
                    continue;
                le.minWidth = 0f;
                le.preferredWidth = innerLabelWidth;
                le.flexibleWidth = 1f;
            }
        }

        private static void ConfigureCompactSlider(GameObject sliderGo)
        {
            if (sliderGo == null)
                return;
            var le = sliderGo.AddOrGet<LayoutElement>();
            le.minWidth = 40f;
            le.preferredWidth = 0f;
            le.flexibleWidth = 1f;
        }

        private void ConfigureFullWidthLabel(GameObject labelRoot, LocText label, float fontSize)
        {
            // 仅在 PLabel 外层节点设置明确的非零安全宽度，绝不给内层 LocText 附加 preferredWidth=0（否则会被 PLib 压扁为 0 像素导致文字不可见）
            if (labelRoot != null)
            {
                var le = labelRoot.AddOrGet<LayoutElement>();
                le.minWidth = 0f;
                le.preferredWidth = 196f;
                le.flexibleWidth = 1f;
                if (!fullWidthLabelElements.Contains(le))
                    fullWidthLabelElements.Add(le);
            }

            if (label == null)
                return;

            label.enableAutoSizing = false;
            label.fontSize = fontSize;
            label.fontStyle = FontStyles.Normal;
            label.enableWordWrapping = true;
            label.overflowMode = TextOverflowModes.Ellipsis;
            label.alignment = TextAlignmentOptions.MidlineLeft;
        }

        private static void ConfigureSingleLineLabel(LocText label, float maxFontSize, float minFontSize = 10f, FontStyles style = FontStyles.Normal)
        {
            if (label == null)
                return;

            label.enableAutoSizing = false;
            label.fontStyle = style;
            label.enableWordWrapping = false;
            label.overflowMode = TextOverflowModes.Ellipsis;
            label.alignment = TextAlignmentOptions.MidlineLeft;
            label.fontSize = maxFontSize;
        }

        /// <summary>
        /// 统一构造多产物选项列表（自动套用特殊熔炉固态映射后的展示名称与悬浮提示）。
        /// </summary>
        public static List<OutputOption> BuildOutputOptions(
            Component sourceBuilding,
            IReadOnlyList<Tag> rawOutputs,
            Tag selectedRawTag)
        {
            var list = new List<OutputOption>();
            if (rawOutputs == null || rawOutputs.Count == 0)
                return list;

            string prefabId = WorldStockQueryService.GetBuildingPrefabId(sourceBuilding);
            for (int i = 0; i < rawOutputs.Count; i++)
            {
                Tag rawTag = rawOutputs[i];
                if (!rawTag.IsValid)
                    continue;

                Tag monitoredTag = WorldStockQueryService.ResolveMonitoredTag(prefabId, rawTag, out bool wasMapped);
                string displayName = monitoredTag.IsValid ? monitoredTag.ProperNameStripLink() : rawTag.ProperNameStripLink();
                string rawName = rawTag.ProperNameStripLink();
                string tooltip = wasMapped
                    ? string.Format(ModStrings.UI.OUTPUT_TOOLTIP_MAPPED_FMT.text, displayName, rawName)
                    : string.Format(ModStrings.UI.OUTPUT_TOOLTIP_FMT.text, displayName);

                bool isSelected = rawTag == selectedRawTag;
                list.Add(new OutputOption(rawTag, displayName, tooltip, isSelected));
            }

            return list;
        }

        public void Bind(
            RecipeStockRule rule,
            StockQueryResult stockResult,
            System.Action<bool> onToggleEnable,
            System.Action onChanged,
            IReadOnlyList<OutputOption> outputOptions = null,
            System.Action<Tag> onSelectOutput = null)
        {
            currentRule = rule;
            lastStockResult = stockResult;
            onEnableToggled = onToggleEnable;
            onRuleChanged = onChanged;
            onOutputSelected = onSelectOutput;

            if (Root != null)
                Root.SetActive(rule != null);

            if (rule == null)
                return;

            UpdateOutputSelector(outputOptions);
            UpdateStockInfo(stockResult);
            RefreshControls();
        }

        /// <summary>
        /// 后台扫描完成、玩家切换监控产物或手动修改队列后，同步刷新勾选框、产物按钮、展开区与库存文字。
        /// </summary>
        public void RefreshFromRule(StockQueryResult stockResult, IReadOnlyList<OutputOption> outputOptions = null)
        {
            if (currentRule == null || Root == null)
                return;

            lastStockResult = stockResult;
            if (outputOptions != null)
                UpdateOutputSelector(outputOptions);

            UpdateStockInfo(stockResult);
            RefreshControls();
        }

        public void UpdateStockInfo(StockQueryResult stockResult)
        {
            lastStockResult = stockResult;
            if (stockInfoLabel == null || currentRule == null)
                return;

            string productName = stockResult.GetMonitoredDisplayName();
            string stockText = StockRuleEvaluator.FormatMass(stockResult.TotalKg, currentRule.UseTons);
            string targetText = StockRuleEvaluator.FormatMass(currentRule.TargetKg, currentRule.UseTons);
            string statusBadge = currentRule.Enabled
                ? (currentRule.IsProducing
                    ? $"<color=#15803D><b>{ModStrings.UI.STATUS_PRODUCING.text}</b></color>"
                    : $"<color=#B45309><b>{ModStrings.UI.STATUS_PAUSED_FULL.text}</b></color>")
                : $"<color=#64748B>{ModStrings.UI.STATUS_DISABLED.text}</color>";

            string progressLine = string.Format(ModStrings.UI.STOCK_PROGRESS_FMT.text, productName, stockText, targetText);
            string statusLine = string.Format(ModStrings.UI.STATUS_LINE_FMT.text, statusBadge);
            stockInfoLabel.text = $"{progressLine}\n{statusLine}";

            UpdateStockDetailLine(stockResult);
        }

        private void UpdateStockDetailLine(StockQueryResult stockResult)
        {
            if (stockDetailRowGo == null || stockDetailLabel == null || currentRule == null)
                return;

            string mappingPart = null;
            if (stockResult.IsMapped)
            {
                var monitoredElem = ElementLoader.GetElement(stockResult.MonitoredTag);
                bool isSolidTarget = monitoredElem != null && monitoredElem.IsSolid;
                mappingPart = isSolidTarget
                    ? string.Format(ModStrings.UI.MAPPED_SOLID_FMT.text, stockResult.GetRawDisplayName())
                    : string.Format(ModStrings.UI.MAPPED_TARGET_FMT.text, stockResult.GetRawDisplayName(), stockResult.GetMonitoredDisplayName());
            }

            string fluidPart = null;
            if (stockResult.IncludesReservoirs)
            {
                string worldText = StockRuleEvaluator.FormatMass(stockResult.WorldInventoryKg, currentRule.UseTons);
                string resText = StockRuleEvaluator.FormatMass(stockResult.ReservoirKg, currentRule.UseTons);
                fluidPart = string.Format(ModStrings.UI.FLUID_BREAKDOWN_FMT.text, worldText, resText);
            }

            string combined = null;
            if (!string.IsNullOrEmpty(mappingPart) && !string.IsNullOrEmpty(fluidPart))
                combined = $"{mappingPart} · {fluidPart}";
            else if (!string.IsNullOrEmpty(mappingPart))
                combined = mappingPart;
            else if (!string.IsNullOrEmpty(fluidPart))
                combined = fluidPart;

            bool showDetail = !string.IsNullOrEmpty(combined);
            stockDetailRowGo.SetActive(showDetail);
            if (showDetail)
                stockDetailLabel.text = $"<color=#475569>{combined}</color>";
        }

        private void UpdateOutputSelector(IReadOnlyList<OutputOption> options)
        {
            if (outputSelectorContainer == null || outputButtonsHost == null)
                return;

            bool shouldShow = options != null && options.Count > 1;
            outputSelectorContainer.SetActive(shouldShow);
            if (!shouldShow)
            {
                if (lastOutputOptionsSignature != string.Empty)
                {
                    ClearOutputButtons();
                    lastOutputOptionsSignature = string.Empty;
                }
                return;
            }

            string signature = BuildOptionsSignature(options);
            if (string.Equals(signature, lastOutputOptionsSignature, StringComparison.Ordinal))
                return;

            lastOutputOptionsSignature = signature;
            ClearOutputButtons();

            const int buttonsPerRow = 2;
            for (int rowStart = 0; rowStart < options.Count; rowStart += buttonsPerRow)
            {
                var rowPanel = new PPanel($"OutputOptionRow_{rowStart}")
                {
                    Direction = PanelDirection.Horizontal,
                    Alignment = TextAnchor.MiddleLeft,
                    Spacing = 4,
                    FlexSize = Vector2.right
                };

                int rowEnd = Math.Min(rowStart + buttonsPerRow, options.Count);
                for (int i = rowStart; i < rowEnd; i++)
                {
                    var opt = options[i];
                    Tag capturedTag = opt.RawTag;
                    var btn = new PButton($"OutputOptionBtn_{i}")
                    {
                        Text = opt.IsSelected
                            ? $"<color=#FEF08A><b>[{opt.DisplayName}]</b></color>"
                            : opt.DisplayName,
                        ToolTip = opt.ToolTip,
                        Margin = new RectOffset(6, 6, 3, 3),
                        FlexSize = Vector2.right,
                        Color = opt.IsSelected ? PUITuning.Colors.ButtonPinkStyle : PUITuning.Colors.ButtonBlueStyle,
                        TextStyle = PUITuning.Fonts.TextLightStyle,
                        OnClick = _ => onOutputSelected?.Invoke(capturedTag)
                    };
                    btn.AddOnRealize(go =>
                    {
                        var le = go.AddOrGet<LayoutElement>();
                        le.minWidth = 0f;
                        le.preferredWidth = -1f;
                        le.flexibleWidth = 1f;
                        var loc = go.GetComponentInChildren<LocText>();
                        if (loc != null)
                        {
                            loc.enableAutoSizing = false;
                            loc.fontSize = 11.5f;
                            loc.enableWordWrapping = false;
                            loc.overflowMode = TextOverflowModes.Ellipsis;
                            loc.alignment = TextAlignmentOptions.Center;
                        }
                    });
                    rowPanel.AddChild(btn);
                }

                GameObject rowGo = rowPanel.Build();
                rowGo.transform.SetParent(outputButtonsHost.transform, false);
                rowGo.transform.localScale = Vector3.one;
            }
        }

        private void ClearOutputButtons()
        {
            if (outputButtonsHost == null)
                return;

            Transform hostTr = outputButtonsHost.transform;
            for (int i = hostTr.childCount - 1; i >= 0; i--)
            {
                Transform child = hostTr.GetChild(i);
                child.SetParent(null, false);
                UnityEngine.Object.Destroy(child.gameObject);
            }
        }

        private static string BuildOptionsSignature(IReadOnlyList<OutputOption> options)
        {
            var sb = new System.Text.StringBuilder(options.Count * 24);
            for (int i = 0; i < options.Count; i++)
            {
                var opt = options[i];
                sb.Append(opt.RawTag.Name);
                sb.Append('|');
                sb.Append(opt.DisplayName);
                sb.Append('|');
                sb.Append(opt.IsSelected ? '1' : '0');
                sb.Append(';');
            }
            return sb.ToString();
        }

        private void RefreshControls()
        {
            if (currentRule == null)
                return;

            isRefreshing = true;
            try
            {
                if (enableToggleGo != null)
                    PCheckBox.SetCheckState(enableToggleGo, currentRule.Enabled ? PCheckBox.STATE_CHECKED : PCheckBox.STATE_UNCHECKED);

                if (detailsContainer != null)
                    detailsContainer.SetActive(currentRule.Enabled);

                if (unitButtonLabel != null)
                    unitButtonLabel.text = currentRule.UseTons ? "t" : "kg";

                float displayVal = StockRuleEvaluator.KgToDisplay(currentRule.TargetKg, currentRule.UseTons);
                if (targetInputField != null && !targetInputField.isFocused)
                    targetInputField.text = displayVal.ToString("0.##", CultureInfo.InvariantCulture);

                if (targetSlider != null)
                {
                    float sliderMax = currentRule.UseTons
                        ? StockRuleEvaluator.DefaultTonSliderMax
                        : StockRuleEvaluator.DefaultKgSliderMax;
                    targetSlider.minValue = 0f;
                    targetSlider.maxValue = sliderMax;
                    targetSlider.value = Mathf.Clamp(displayVal, 0f, sliderMax);
                }

                if (restartToggleGo != null)
                    PCheckBox.SetCheckState(restartToggleGo, currentRule.RestartThresholdEnabled ? PCheckBox.STATE_CHECKED : PCheckBox.STATE_UNCHECKED);

                if (restartRowContainer != null)
                    restartRowContainer.SetActive(currentRule.RestartThresholdEnabled);

                float pct = RecipeStockRule.ClampPercent(currentRule.RestartThresholdPercent);
                if (restartInputField != null && !restartInputField.isFocused)
                    restartInputField.text = Mathf.RoundToInt(pct).ToString(CultureInfo.InvariantCulture);

                if (restartSlider != null)
                    restartSlider.value = Mathf.Clamp(pct, 1f, 99f);

                if (scanIntervalValueLabel != null)
                    scanIntervalValueLabel.text = string.Format(ModStrings.UI.SCAN_INTERVAL_VALUE_FMT.text, ModOptions.Current.GetClampedCheckIntervalSeconds());

                UpdateRestartHintLabel();
                ForceRebuildParentLayout();
            }
            finally
            {
                isRefreshing = false;
            }
        }

        private void AdjustScanInterval(int delta)
        {
            var opts = ModOptions.Current;
            int next = Mathf.Clamp(opts.GetClampedCheckIntervalSeconds() + delta, 1, 30);
            if (next == opts.CheckIntervalSeconds)
                return;

            opts.CheckIntervalSeconds = next;
            try
            {
                POptions.WriteSettings(opts);
            }
            catch
            {
                // 忽略磁盘只读/并发占用时的写入异常，内存配置仍即时生效
            }
            if (scanIntervalValueLabel != null)
                scanIntervalValueLabel.text = string.Format(ModStrings.UI.SCAN_INTERVAL_VALUE_FMT.text, next);
        }

        private void ForceRebuildParentLayout()
        {
            if (Root == null)
                return;

            if (Root.transform is RectTransform rt)
                LayoutRebuilder.ForceRebuildLayoutImmediate(rt);

            if (Root.transform.parent is RectTransform parentRt)
                LayoutRebuilder.ForceRebuildLayoutImmediate(parentRt);
        }

        private void UpdateRestartHintLabel()
        {
            if (restartHintLabel == null || currentRule == null)
                return;

            float restartKg = StockRuleEvaluator.GetRestartThresholdKg(currentRule);
            string restartMass = StockRuleEvaluator.FormatMass(restartKg, currentRule.UseTons);
            float pct = RecipeStockRule.ClampPercent(currentRule.RestartThresholdPercent);
            restartHintLabel.text = string.Format(ModStrings.UI.RESTART_HINT_FMT.text, Mathf.RoundToInt(pct), restartMass);
        }

        private void OnUnitToggled()
        {
            if (isRefreshing || currentRule == null)
                return;

            currentRule.UseTons = !currentRule.UseTons;
            // 单位切换时即使输入框有焦点也要立刻刷新换算后的显示值与库存明细
            if (targetInputField != null)
                targetInputField.DeactivateInputField();
            UpdateStockInfo(lastStockResult);
            RefreshControls();
            onRuleChanged?.Invoke();
        }

        private void OnTargetInputChanged(string text)
        {
            if (isRefreshing || currentRule == null)
                return;

            if (!float.TryParse(text, NumberStyles.Float, CultureInfo.InvariantCulture, out float parsed) || parsed < 0f)
                return;

            currentRule.TargetKg = StockRuleEvaluator.DisplayToKg(parsed, currentRule.UseTons);
            isRefreshing = true;
            try
            {
                if (targetSlider != null)
                    targetSlider.value = Mathf.Clamp(parsed, targetSlider.minValue, targetSlider.maxValue);
                UpdateRestartHintLabel();
            }
            finally
            {
                isRefreshing = false;
            }
            onRuleChanged?.Invoke();
        }

        private void OnTargetSliderChanged(float value)
        {
            if (isRefreshing || currentRule == null)
                return;

            float rounded = currentRule.UseTons
                ? Mathf.Round(value * 2f) / 2f
                : Mathf.Round(value / 10f) * 10f;

            currentRule.TargetKg = StockRuleEvaluator.DisplayToKg(rounded, currentRule.UseTons);
            isRefreshing = true;
            try
            {
                if (targetInputField != null)
                    targetInputField.text = rounded.ToString("0.##", CultureInfo.InvariantCulture);
                UpdateRestartHintLabel();
            }
            finally
            {
                isRefreshing = false;
            }
            onRuleChanged?.Invoke();
        }

        private void OnRestartInputChanged(string text)
        {
            if (isRefreshing || currentRule == null)
                return;

            if (!float.TryParse(text, NumberStyles.Float, CultureInfo.InvariantCulture, out float parsed))
                return;

            float clamped = RecipeStockRule.ClampPercent(parsed);
            currentRule.RestartThresholdPercent = clamped;
            isRefreshing = true;
            try
            {
                if (restartSlider != null)
                    restartSlider.value = clamped;
                UpdateRestartHintLabel();
            }
            finally
            {
                isRefreshing = false;
            }
            onRuleChanged?.Invoke();
        }

        private void OnRestartSliderChanged(float value)
        {
            if (isRefreshing || currentRule == null)
                return;

            float clamped = RecipeStockRule.ClampPercent(Mathf.Round(value));
            currentRule.RestartThresholdPercent = clamped;
            isRefreshing = true;
            try
            {
                if (restartInputField != null)
                    restartInputField.text = Mathf.RoundToInt(clamped).ToString(CultureInfo.InvariantCulture);
                UpdateRestartHintLabel();
            }
            finally
            {
                isRefreshing = false;
            }
            onRuleChanged?.Invoke();
        }
    }
}
