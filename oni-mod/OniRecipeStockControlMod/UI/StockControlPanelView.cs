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
    /// 接管 PLib PLabel 内部 LocText 的自动换行与高度测量（参考 OniModulePlannerMod 已验证方案）：
    /// 禁用外层 RelativeLayoutGroup，将 LocText 铺满父节点，并根据实际宽度计算多行 preferredHeight，
    /// 彻底解决 PLib RelativeLayoutGroup 在窄侧边栏中将换行文本压成 0 宽度或裁切不可见的问题。
    /// </summary>
    internal sealed class StockWrapLabelHelper : MonoBehaviour
    {
        private LocText _lt;
        private LayoutElement _le;
        private RectTransform _rt;
        private float _fallbackWidth = 196f;
        private float _widthShare = 1f;
        private float _padX = 0f;
        private float _padY = 0f;
        private float _minHeight = 0f;
        private float _lastWidth = -1f;
        private string _lastText = null;

        public void Bind(
            LocText lt,
            LayoutElement le,
            float fallbackWidth = 196f,
            float padX = 0f,
            float padY = 0f,
            float minHeight = 0f,
            float widthShare = 1f)
        {
            _lt = lt;
            _le = le;
            _rt = GetComponent<RectTransform>();
            _padX = Mathf.Max(0f, padX);
            _padY = Mathf.Max(0f, padY);
            _minHeight = Mathf.Max(0f, minHeight);
            _widthShare = Mathf.Clamp(widthShare, 0.25f, 1f);
            _fallbackWidth = Mathf.Max(60f, fallbackWidth * _widthShare);
            UpdateWrapHeight(force: true);
        }

        public void SetFallbackWidth(float containerWidth)
        {
            _fallbackWidth = Mathf.Max(60f, containerWidth * _widthShare);
            UpdateWrapHeight(force: true);
        }

        public void RefreshNow()
        {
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
            if (_lt == null || _le == null)
                return;
            if (_rt == null)
                _rt = GetComponent<RectTransform>();
            if (_rt == null)
                return;

            float actualWidth = _rt.rect.width;
            float w = actualWidth >= 24f ? actualWidth : _fallbackWidth;
            string curText = _lt.text ?? string.Empty;

            if (!force && Mathf.Abs(w - _lastWidth) < 1.5f && string.Equals(curText, _lastText, StringComparison.Ordinal))
                return;

            _lastWidth = w;
            _lastText = curText;

            _lt.enableWordWrapping = true;
            _lt.overflowMode = TextOverflowModes.Overflow;

            var ltRt = _lt.rectTransform;
            if (ltRt != null && ltRt != _rt)
            {
                ltRt.anchorMin = Vector2.zero;
                ltRt.anchorMax = Vector2.one;
                ltRt.offsetMin = new Vector2(_padX, _padY);
                ltRt.offsetMax = new Vector2(-_padX, -_padY);
                ltRt.pivot = new Vector2(0.5f, 0.5f);
            }

            float textWidth = Mathf.Max(20f, w - _padX * 2f);
            Vector2 pref = _lt.GetPreferredValues(curText, textWidth, 0f);
            float minLine = Mathf.Max(_minHeight, Mathf.Ceil(_lt.fontSize + 5f) + _padY * 2f);
            float h = Mathf.Max(minLine, Mathf.Ceil(pref.y) + _padY * 2f + 2f);
            if (Mathf.Abs(_le.preferredHeight - h) > 0.5f || Mathf.Abs(_le.minHeight - h) > 0.5f)
            {
                _le.minHeight = h;
                _le.preferredHeight = h;
                if (_rt.parent is RectTransform parentRt)
                    LayoutRebuilder.MarkLayoutForRebuild(parentRt);
            }
        }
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

        /// <summary>
        /// 原材料下限控制的单个配方/建筑原料实时状态描述符。
        /// </summary>
        public readonly struct IngredientOption
        {
            public readonly Tag Tag;
            public readonly string DisplayName;
            public readonly float AvailableKg;
            public readonly bool IncludesReservoirs;
            public readonly float WorldInventoryKg;
            public readonly float ReservoirKg;
            public readonly float BuildingStorageKg;

            public IngredientOption(
                Tag tag,
                string displayName,
                float availableKg,
                bool includesReservoirs,
                float worldInventoryKg,
                float reservoirKg,
                float buildingStorageKg)
            {
                Tag = tag;
                DisplayName = displayName ?? string.Empty;
                AvailableKg = availableKg;
                IncludesReservoirs = includesReservoirs;
                WorldInventoryKg = worldInventoryKg;
                ReservoirKg = reservoirKg;
                BuildingStorageKg = buildingStorageKg;
            }
        }

        private sealed class IngredientRowUi
        {
            public string TagName;
            public string DisplayName;
            public GameObject CheckboxGo;
            public LocText SummaryLabel;
            public GameObject ThresholdRowGo;
            public TMP_InputField MinInputField;
            public LocText UnitButtonLabel;
        }

        private static readonly Color CardBgColor = new Color(0.94f, 0.95f, 0.97f, 1f);
        private static readonly Color HeaderBgColor = new Color(0.84f, 0.87f, 0.93f, 1f);
        private static readonly Color DividerColor = new Color(0.78f, 0.81f, 0.88f, 1f);

        public GameObject Root { get; private set; }

        private LayoutElement rootLayoutElement;
        private readonly List<StockWrapLabelHelper> wrapLabelHelpers = new List<StockWrapLabelHelper>();
        private readonly List<StockWrapLabelHelper> outputButtonHelpers = new List<StockWrapLabelHelper>();
        private readonly List<StockWrapLabelHelper> ingredientRowHelpers = new List<StockWrapLabelHelper>();
        private float currentInnerWidth = 196f;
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

        private GameObject inputReserveDividerGo;
        private GameObject inputReserveSectionGo;
        private GameObject inputReserveToggleGo;
        private GameObject inputReserveDetailsContainer;
        private GameObject inputOnlyStatusRowGo;
        private LocText inputOnlyStatusLabel;
        private GameObject inputReserveHintRowGo;
        private GameObject ingredientRowsHost;
        private readonly List<IngredientRowUi> ingredientRowUis = new List<IngredientRowUi>();
        private readonly List<IngredientOption> lastIngredientOptions = new List<IngredientOption>();
        private string lastIngredientSignature;

        private LocText scanIntervalValueLabel;

        private RecipeStockRule currentRule;
        private StockQueryResult lastStockResult;
        private string lastOutputOptionsSignature;
        private System.Action onRuleChanged;
        private System.Action<bool> onEnableToggled;
        private System.Action<Tag> onOutputSelected;
        private System.Action<bool> onInputReserveToggled;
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

            // 1. 总开关（置于左对齐水平行内，彻底避免 PLib PCheckBox 在纵向容器内居中偏移）
            var enableRow = new PPanel("EnableStockControlRow")
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                FlexSize = Vector2.right
            };
            var enableCheckbox = new PCheckBox("EnableStockControl")
            {
                Text = ModStrings.UI.ENABLE_TOGGLE.text,
                TextAlignment = TextAnchor.MiddleLeft,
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
            enableRow.AddChild(enableCheckbox);
            bodyPanel.AddChild(enableRow);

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
                DynamicSize = false,
                FlexSize = Vector2.right
            };
            outputSelectorTitle.AddOnRealize(go => ConfigureFullWidthLabel(go, go.GetComponentInChildren<LocText>(true), 11.5f));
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
            var stockLabel = new PLabel("CurrentStockLabel")
            {
                Text = ModStrings.UI.STOCK_PLACEHOLDER.text,
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleLeft,
                DynamicSize = false,
                FlexSize = Vector2.right
            };
            stockLabel.AddOnRealize(go =>
            {
                stockInfoLabel = go.GetComponentInChildren<LocText>(true);
                ConfigureFullWidthLabel(go, stockInfoLabel, 12.5f);
            });
            detailsPanel.AddChild(stockLabel);

            var stockDetailLabelBuilder = new PLabel("CurrentStockDetailLabel")
            {
                Text = string.Empty,
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleLeft,
                DynamicSize = false,
                FlexSize = Vector2.right
            };
            stockDetailLabelBuilder.AddOnRealize(go =>
            {
                stockDetailRowGo = go;
                stockDetailLabel = go.GetComponentInChildren<LocText>(true);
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
                Text = "1",
                MinWidth = 54,
                Type = PTextField.FieldType.Float,
                OnTextChanged = (_, text) => OnTargetInputChanged(text)
            };
            targetField.AddOnRealize(go => targetInputField = go.GetComponentInChildren<TMP_InputField>());
            targetInputRow.AddChild(targetField);

            var unitBtn = new PButton("UnitToggleButton")
            {
                Text = "t",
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
                MaxValue = StockRuleEvaluator.DefaultTonSliderMax,
                InitialValue = 1f,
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

            // 2.4 重启阈值开关（少于 XX% 重新开启，置于左对齐水平行内避免居中偏移）
            var restartToggleRow = new PPanel("EnableRestartThresholdRow")
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                FlexSize = Vector2.right
            };
            var restartCheckbox = new PCheckBox("EnableRestartThreshold")
            {
                Text = ModStrings.UI.RESTART_TOGGLE.text,
                TextAlignment = TextAnchor.MiddleLeft,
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
            restartToggleRow.AddChild(restartCheckbox);
            detailsPanel.AddChild(restartToggleRow);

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
                DynamicSize = false,
                FlexSize = Vector2.right
            };
            hintLabel.AddOnRealize(go =>
            {
                restartHintLabel = go.GetComponentInChildren<LocText>(true);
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

            // 2.6 原材料下限控制区（独立开关 + 卡片内折叠展开，支持多原料 AND 校验）
            var inputDivider = new PPanel("InputReserveDivider")
            {
                BackColor = DividerColor,
                FlexSize = Vector2.right
            };
            inputDivider.AddOnRealize(go =>
            {
                inputReserveDividerGo = go;
                var divLe = go.AddOrGet<LayoutElement>();
                divLe.minWidth = 0f;
                divLe.preferredWidth = 0f;
                divLe.flexibleWidth = 1f;
                divLe.minHeight = 1f;
                divLe.preferredHeight = 1f;
                go.SetActive(false);
            });
            bodyPanel.AddChild(inputDivider);

            var inputReserveSection = new PPanel("InputReserveSection")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 4,
                FlexSize = Vector2.right
            };
            inputReserveSection.AddOnRealize(go =>
            {
                inputReserveSectionGo = go;
                go.SetActive(false);
            });

            var inputReserveToggleRow = new PPanel("EnableInputReserveRow")
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                FlexSize = Vector2.right
            };
            var inputReserveCheckbox = new PCheckBox("EnableInputReserve")
            {
                Text = ModStrings.UI.INPUT_RESERVE_TOGGLE.text,
                TextAlignment = TextAnchor.MiddleLeft,
                CheckSize = new Vector2(18f, 18f),
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                OnChecked = (src, state) =>
                {
                    if (isRefreshing || currentRule == null) return;
                    bool next = state == PCheckBox.STATE_UNCHECKED;
                    PCheckBox.SetCheckState(src, next ? PCheckBox.STATE_CHECKED : PCheckBox.STATE_UNCHECKED);
                    if (onInputReserveToggled != null)
                        onInputReserveToggled(next);
                    else
                        currentRule.InputReserveEnabled = next;
                    RefreshControls();
                }
            };
            inputReserveCheckbox.AddOnRealize(go =>
            {
                inputReserveToggleGo = go;
                ConfigureSingleLineLabel(go.GetComponentInChildren<LocText>(), 12.5f, 10.5f);
            });
            inputReserveToggleRow.AddChild(inputReserveCheckbox);
            inputReserveSection.AddChild(inputReserveToggleRow);

            var inputReserveDetails = new PPanel("InputReserveDetails")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 4,
                FlexSize = Vector2.right
            };
            inputReserveDetails.AddOnRealize(go =>
            {
                inputReserveDetailsContainer = go;
                go.SetActive(false);
            });

            var inputOnlyStatusBuilder = new PLabel("InputOnlyStatusLabel")
            {
                Text = string.Empty,
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleLeft,
                DynamicSize = false,
                FlexSize = Vector2.right
            };
            inputOnlyStatusBuilder.AddOnRealize(go =>
            {
                inputOnlyStatusRowGo = go;
                inputOnlyStatusLabel = go.GetComponentInChildren<LocText>(true);
                ConfigureFullWidthLabel(go, inputOnlyStatusLabel, 12f);
                go.SetActive(false);
            });
            inputReserveDetails.AddChild(inputOnlyStatusBuilder);

            var inputHintBuilder = new PLabel("InputReserveHintLabel")
            {
                Text = $"<color=#475569>{ModStrings.UI.INPUT_RESERVE_HINT.text}</color>",
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleLeft,
                DynamicSize = false,
                FlexSize = Vector2.right
            };
            inputHintBuilder.AddOnRealize(go =>
            {
                inputReserveHintRowGo = go;
                ConfigureFullWidthLabel(go, go.GetComponentInChildren<LocText>(true), 11f);
                go.SetActive(false);
            });
            inputReserveDetails.AddChild(inputHintBuilder);

            var ingredientHostPanel = new PPanel("IngredientRowsHost")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 4,
                FlexSize = Vector2.right
            };
            ingredientHostPanel.AddOnRealize(go => ingredientRowsHost = go);
            inputReserveDetails.AddChild(ingredientHostPanel);

            inputReserveSection.AddChild(inputReserveDetails);
            bodyPanel.AddChild(inputReserveSection);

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
        /// 并通知内部所有自动换行标签刷新测量宽度。
        /// </summary>
        public void SetConstrainedWidth(float maxWidth)
        {
            if (rootLayoutElement == null)
                return;

            if (maxWidth > 80f)
            {
                rootLayoutElement.minWidth = 0f;
                rootLayoutElement.preferredWidth = maxWidth;
                rootLayoutElement.flexibleWidth = 0f;
                currentInnerWidth = Mathf.Max(120f, maxWidth - 14f);
            }
            else
            {
                rootLayoutElement.minWidth = 0f;
                rootLayoutElement.preferredWidth = -1f;
                rootLayoutElement.flexibleWidth = 1f;
                currentInnerWidth = 200f;
            }

            for (int i = 0; i < wrapLabelHelpers.Count; i++)
            {
                if (wrapLabelHelpers[i] != null)
                    wrapLabelHelpers[i].SetFallbackWidth(currentInnerWidth);
            }
            for (int i = 0; i < outputButtonHelpers.Count; i++)
            {
                if (outputButtonHelpers[i] != null)
                    outputButtonHelpers[i].SetFallbackWidth(currentInnerWidth);
            }
            for (int i = 0; i < ingredientRowHelpers.Count; i++)
            {
                if (ingredientRowHelpers[i] != null)
                    ingredientRowHelpers[i].SetFallbackWidth(currentInnerWidth);
            }
        }

        private void RefreshWrapLabels()
        {
            for (int i = 0; i < wrapLabelHelpers.Count; i++)
            {
                if (wrapLabelHelpers[i] != null)
                    wrapLabelHelpers[i].RefreshNow();
            }
            for (int i = 0; i < outputButtonHelpers.Count; i++)
            {
                if (outputButtonHelpers[i] != null)
                    outputButtonHelpers[i].RefreshNow();
            }
            for (int i = 0; i < ingredientRowHelpers.Count; i++)
            {
                if (ingredientRowHelpers[i] != null)
                    ingredientRowHelpers[i].RefreshNow();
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
            if (labelRoot == null)
                return;

            // 禁用 PLib 自动挂载在 PLabel 外层的 RelativeLayoutGroup，防止它反复把内层 LocText 宽度重置或裁切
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
            float baseHeight = Mathf.Ceil(fontSize + 6f);
            le.minHeight = baseHeight;
            le.preferredHeight = baseHeight;

            if (label == null)
                return;

            label.enableAutoSizing = false;
            label.fontSize = fontSize;
            label.fontStyle = FontStyles.Normal;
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

            var helper = labelRoot.AddOrGet<StockWrapLabelHelper>();
            helper.Bind(label, le, currentInnerWidth);
            if (!wrapLabelHelpers.Contains(helper))
                wrapLabelHelpers.Add(helper);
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

        /// <summary>
        /// 统一构造原材料下限选项列表（查询星球库存 + 气液储库 + 本建筑私有输入仓）。
        /// </summary>
        public static List<IngredientOption> BuildIngredientOptions(
            KMonoBehaviour sourceBuilding,
            IReadOnlyList<Tag> rawIngredients)
        {
            var list = new List<IngredientOption>();
            if (sourceBuilding == null || rawIngredients == null || rawIngredients.Count == 0)
                return list;

            for (int i = 0; i < rawIngredients.Count; i++)
            {
                Tag tag = rawIngredients[i];
                if (!tag.IsValid)
                    continue;

                var query = WorldStockQueryService.QueryIngredientStock(sourceBuilding, tag);
                string displayName = tag.ProperNameStripLink();
                list.Add(new IngredientOption(
                    tag,
                    displayName,
                    query.TotalKg,
                    query.IncludesReservoirs,
                    query.WorldInventoryKg,
                    query.ReservoirKg,
                    query.BuildingStorageKg));
            }

            return list;
        }

        public void Bind(
            RecipeStockRule rule,
            StockQueryResult stockResult,
            System.Action<bool> onToggleEnable,
            System.Action onChanged,
            IReadOnlyList<OutputOption> outputOptions = null,
            System.Action<Tag> onSelectOutput = null,
            IReadOnlyList<IngredientOption> ingredientOptions = null,
            System.Action<bool> onToggleInputReserve = null)
        {
            currentRule = rule;
            lastStockResult = stockResult;
            onEnableToggled = onToggleEnable;
            onRuleChanged = onChanged;
            onOutputSelected = onSelectOutput;
            onInputReserveToggled = onToggleInputReserve;

            if (Root != null)
                Root.SetActive(rule != null);

            if (rule == null)
                return;

            UpdateOutputSelector(outputOptions);
            UpdateIngredientSelector(ingredientOptions);
            UpdateStockInfo(stockResult);
            RefreshControls();
        }

        /// <summary>
        /// 后台扫描完成、玩家切换监控产物或手动修改队列后，同步刷新勾选框、产物按钮、原料区与库存文字。
        /// </summary>
        public void RefreshFromRule(
            StockQueryResult stockResult,
            IReadOnlyList<OutputOption> outputOptions = null,
            IReadOnlyList<IngredientOption> ingredientOptions = null)
        {
            if (currentRule == null || Root == null)
                return;

            lastStockResult = stockResult;
            if (outputOptions != null)
                UpdateOutputSelector(outputOptions);
            if (ingredientOptions != null)
                UpdateIngredientSelector(ingredientOptions);

            UpdateStockInfo(stockResult);
            RefreshControls();
        }

        public void UpdateStockInfo(StockQueryResult stockResult)
        {
            lastStockResult = stockResult;
            if (currentRule == null)
                return;

            string statusBadge = BuildStatusBadgeText(currentRule);
            string statusLine = string.Format(ModStrings.UI.STATUS_LINE_FMT.text, statusBadge);

            if (stockInfoLabel != null)
            {
                string productName = stockResult.GetMonitoredDisplayName();
                string stockText = StockRuleEvaluator.FormatMass(stockResult.TotalKg, currentRule.UseTons);
                string targetText = StockRuleEvaluator.FormatMass(currentRule.TargetKg, currentRule.UseTons);
                string progressLine = string.Format(ModStrings.UI.STOCK_PROGRESS_FMT.text, productName, stockText, targetText);
                stockInfoLabel.text = $"{progressLine}\n{statusLine}";
            }

            if (inputOnlyStatusLabel != null)
            {
                inputOnlyStatusLabel.text = statusLine;
            }

            UpdateStockDetailLine(stockResult);
            RefreshWrapLabels();
        }

        private static string BuildStatusBadgeText(RecipeStockRule rule)
        {
            if (rule == null || !rule.HasEffectiveControl)
                return $"<color=#64748B>{ModStrings.UI.STATUS_DISABLED.text}</color>";

            if (rule.IsProducing)
                return $"<color=#15803D><b>{ModStrings.UI.STATUS_PRODUCING.text}</b></color>";

            if (rule.LastPauseReason == StockPauseReason.LowInput)
                return $"<color=#C2410C><b>{ModStrings.UI.STATUS_PAUSED_LOW_INPUT.text}</b></color>";

            return $"<color=#B45309><b>{ModStrings.UI.STATUS_PAUSED_FULL.text}</b></color>";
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
                int rowCount = rowEnd - rowStart;
                float widthShare = rowCount > 1 ? 0.5f : 1f;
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
                        FlexSize = Vector2.one,
                        Color = opt.IsSelected ? PUITuning.Colors.ButtonPinkStyle : PUITuning.Colors.ButtonBlueStyle,
                        TextStyle = PUITuning.Fonts.TextLightStyle,
                        OnClick = _ => onOutputSelected?.Invoke(capturedTag)
                    };
                    btn.AddOnRealize(go =>
                    {
                        // 禁用 PLib 按钮外层 RelativeLayoutGroup，使两个并排按钮严格 50%/50% 对齐且支持长文本自动换行
                        foreach (var beh in go.GetComponents<Behaviour>())
                        {
                            if (beh is ILayoutGroup)
                                beh.enabled = false;
                        }

                        var le = go.AddOrGet<LayoutElement>();
                        le.layoutPriority = 10;
                        le.minWidth = 0f;
                        le.preferredWidth = 0f;
                        le.flexibleWidth = 1f;
                        le.minHeight = 24f;
                        le.preferredHeight = 24f;
                        le.flexibleHeight = 1f;

                        var loc = go.GetComponentInChildren<LocText>(true);
                        if (loc != null)
                        {
                            loc.enableAutoSizing = false;
                            loc.fontSize = 11.5f;
                            loc.enableWordWrapping = true;
                            loc.overflowMode = TextOverflowModes.Overflow;
                            loc.alignment = TextAlignmentOptions.Center;

                            var btnRt = go.GetComponent<RectTransform>();
                            var ltRt = loc.rectTransform;
                            if (ltRt != null && ltRt != btnRt)
                            {
                                ltRt.anchorMin = Vector2.zero;
                                ltRt.anchorMax = Vector2.one;
                                ltRt.offsetMin = new Vector2(6f, 3f);
                                ltRt.offsetMax = new Vector2(-6f, -3f);
                                ltRt.pivot = new Vector2(0.5f, 0.5f);
                            }

                            var helper = go.AddOrGet<StockWrapLabelHelper>();
                            helper.Bind(loc, le, currentInnerWidth, padX: 6f, padY: 3f, minHeight: 24f, widthShare: widthShare);
                            outputButtonHelpers.Add(helper);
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
            outputButtonHelpers.Clear();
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

        private void UpdateIngredientSelector(IReadOnlyList<IngredientOption> options)
        {
            lastIngredientOptions.Clear();
            if (options != null)
            {
                for (int i = 0; i < options.Count; i++)
                    lastIngredientOptions.Add(options[i]);
            }

            bool hasIngredients = lastIngredientOptions.Count > 0;
            if (inputReserveDividerGo != null)
                inputReserveDividerGo.SetActive(hasIngredients);
            if (inputReserveSectionGo != null)
                inputReserveSectionGo.SetActive(hasIngredients);

            if (!hasIngredients)
            {
                if (lastIngredientSignature != string.Empty)
                {
                    ClearIngredientRows();
                    lastIngredientSignature = string.Empty;
                }
                return;
            }

            if (inputReserveHintRowGo != null)
                inputReserveHintRowGo.SetActive(lastIngredientOptions.Count > 1);

            string signature = BuildIngredientSignature(lastIngredientOptions);
            if (!string.Equals(signature, lastIngredientSignature, StringComparison.Ordinal))
            {
                lastIngredientSignature = signature;
                RebuildIngredientRows();
            }

            RefreshIngredientRows();
        }

        private void RebuildIngredientRows()
        {
            ClearIngredientRows();
            if (ingredientRowsHost == null)
                return;

            for (int i = 0; i < lastIngredientOptions.Count; i++)
            {
                var opt = lastIngredientOptions[i];
                string capturedTagName = opt.Tag.Name;
                var rowUi = new IngredientRowUi
                {
                    TagName = capturedTagName,
                    DisplayName = opt.DisplayName
                };

                var blockPanel = new PPanel($"IngredientBlock_{i}")
                {
                    Direction = PanelDirection.Vertical,
                    Alignment = TextAnchor.UpperLeft,
                    Spacing = 3,
                    FlexSize = Vector2.right
                };

                // 第 1 行：勾选框 + 自动换行原料名与实时库存状态
                var topRow = new PPanel($"IngredientTopRow_{i}")
                {
                    Direction = PanelDirection.Horizontal,
                    Alignment = TextAnchor.MiddleLeft,
                    Spacing = 4,
                    FlexSize = Vector2.right
                };

                var check = new PCheckBox($"IngredientCheck_{i}")
                {
                    Text = null,
                    CheckSize = new Vector2(16f, 16f),
                    TextStyle = PUITuning.Fonts.TextDarkStyle,
                    OnChecked = (src, state) =>
                    {
                        if (isRefreshing || currentRule == null) return;
                        bool next = state == PCheckBox.STATE_UNCHECKED;
                        PCheckBox.SetCheckState(src, next ? PCheckBox.STATE_CHECKED : PCheckBox.STATE_UNCHECKED);
                        var entry = currentRule.GetOrCreateIngredientReserve(capturedTagName, defaultEnabled: next);
                        if (entry != null)
                            entry.Enabled = next;
                        onRuleChanged?.Invoke();
                        RefreshControls();
                    }
                };
                check.AddOnRealize(go =>
                {
                    rowUi.CheckboxGo = go;
                    var cbLe = go.AddOrGet<LayoutElement>();
                    cbLe.minWidth = 18f;
                    cbLe.preferredWidth = 18f;
                    cbLe.flexibleWidth = 0f;
                });
                topRow.AddChild(check);

                var summaryLbl = new PLabel($"IngredientSummary_{i}")
                {
                    Text = opt.DisplayName,
                    TextStyle = PUITuning.Fonts.TextDarkStyle,
                    TextAlignment = TextAnchor.MiddleLeft,
                    DynamicSize = false,
                    FlexSize = Vector2.right
                };
                summaryLbl.AddOnRealize(go =>
                {
                    rowUi.SummaryLabel = go.GetComponentInChildren<LocText>(true);
                    ConfigureDynamicWrappedLabel(go, rowUi.SummaryLabel, 11.5f, ingredientRowHelpers, widthShare: 0.85f);
                });
                topRow.AddChild(summaryLbl);
                blockPanel.AddChild(topRow);

                // 第 2 行（仅勾选该原料时展开）：大于 [输入框] [t/kg]
                var thresholdRow = new PPanel($"IngredientThresholdRow_{i}")
                {
                    Direction = PanelDirection.Horizontal,
                    Alignment = TextAnchor.MiddleLeft,
                    Margin = new RectOffset(22, 0, 0, 0),
                    Spacing = 4,
                    FlexSize = Vector2.right
                };
                thresholdRow.AddOnRealize(go =>
                {
                    rowUi.ThresholdRowGo = go;
                    go.SetActive(false);
                });

                var prefixLbl = new PLabel($"IngredientMinPrefix_{i}")
                {
                    Text = ModStrings.UI.INPUT_RESERVE_MIN_PREFIX.text,
                    TextStyle = PUITuning.Fonts.TextDarkStyle,
                    TextAlignment = TextAnchor.MiddleLeft
                };
                prefixLbl.AddOnRealize(go => ConfigureSingleLineLabel(go.GetComponentInChildren<LocText>(), 11.5f, 10f));
                thresholdRow.AddChild(prefixLbl);

                var minField = new PTextField($"IngredientMinInput_{i}")
                {
                    Text = "1",
                    MinWidth = 54,
                    Type = PTextField.FieldType.Float,
                    OnTextChanged = (_, text) => OnIngredientInputChanged(capturedTagName, text)
                };
                minField.AddOnRealize(go => rowUi.MinInputField = go.GetComponentInChildren<TMP_InputField>());
                thresholdRow.AddChild(minField);

                var unitBtn = new PButton($"IngredientUnitBtn_{i}")
                {
                    Text = "t",
                    ToolTip = ModStrings.UI.UNIT_TOOLTIP.text,
                    Margin = new RectOffset(6, 6, 2, 2),
                    OnClick = _ => OnIngredientUnitToggled(capturedTagName)
                };
                unitBtn.AddOnRealize(go => rowUi.UnitButtonLabel = go.GetComponentInChildren<LocText>());
                thresholdRow.AddChild(unitBtn);

                blockPanel.AddChild(thresholdRow);

                GameObject blockGo = blockPanel.Build();
                blockGo.transform.SetParent(ingredientRowsHost.transform, false);
                blockGo.transform.localScale = Vector3.one;
                ingredientRowUis.Add(rowUi);
            }
        }

        private void ClearIngredientRows()
        {
            ingredientRowHelpers.Clear();
            ingredientRowUis.Clear();
            if (ingredientRowsHost == null)
                return;

            Transform hostTr = ingredientRowsHost.transform;
            for (int i = hostTr.childCount - 1; i >= 0; i--)
            {
                Transform child = hostTr.GetChild(i);
                child.SetParent(null, false);
                UnityEngine.Object.Destroy(child.gameObject);
            }
        }

        private void ConfigureDynamicWrappedLabel(
            GameObject labelRoot,
            LocText label,
            float fontSize,
            List<StockWrapLabelHelper> targetList,
            float widthShare = 1f)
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
            float baseHeight = Mathf.Ceil(fontSize + 6f);
            le.minHeight = baseHeight;
            le.preferredHeight = baseHeight;

            if (label == null)
                return;

            label.enableAutoSizing = false;
            label.fontSize = fontSize;
            label.fontStyle = FontStyles.Normal;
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
                ltRt.pivot = new Vector2(0.5f, 0.5f);
            }

            var helper = labelRoot.AddOrGet<StockWrapLabelHelper>();
            helper.Bind(label, le, currentInnerWidth, padX: 0f, padY: 0f, minHeight: baseHeight, widthShare: widthShare);
            if (targetList != null && !targetList.Contains(helper))
                targetList.Add(helper);
        }

        private void RefreshIngredientRows()
        {
            if (currentRule == null)
                return;

            for (int i = 0; i < ingredientRowUis.Count; i++)
            {
                var rowUi = ingredientRowUis[i];
                var entry = currentRule.GetIngredientReserve(rowUi.TagName);
                bool enabled = entry != null && entry.Enabled;
                bool useTons = entry != null ? entry.UseTons : true;
                float minKg = entry != null ? entry.MinStockKg : IngredientReserveRule.DefaultMinStockKg;

                float availableKg = 0f;
                for (int j = 0; j < lastIngredientOptions.Count; j++)
                {
                    if (string.Equals(lastIngredientOptions[j].Tag.Name, rowUi.TagName, StringComparison.Ordinal))
                    {
                        availableKg = lastIngredientOptions[j].AvailableKg;
                        rowUi.DisplayName = lastIngredientOptions[j].DisplayName;
                        break;
                    }
                }

                if (rowUi.CheckboxGo != null)
                    PCheckBox.SetCheckState(rowUi.CheckboxGo, enabled ? PCheckBox.STATE_CHECKED : PCheckBox.STATE_UNCHECKED);

                if (rowUi.ThresholdRowGo != null)
                    rowUi.ThresholdRowGo.SetActive(enabled);

                if (rowUi.UnitButtonLabel != null)
                    rowUi.UnitButtonLabel.text = useTons ? "t" : "kg";

                if (rowUi.MinInputField != null && !rowUi.MinInputField.isFocused)
                {
                    float displayMin = StockRuleEvaluator.KgToDisplay(minKg, useTons);
                    rowUi.MinInputField.text = displayMin.ToString("0.##", CultureInfo.InvariantCulture);
                }

                if (rowUi.SummaryLabel != null)
                {
                    string stockText = StockRuleEvaluator.FormatMass(availableKg, useTons);
                    if (enabled)
                    {
                        bool satisfied = StockRuleEvaluator.IsIngredientReserveSatisfied(entry, availableKg);
                        string stateTag = satisfied
                            ? $"<color=#15803D><b>{ModStrings.UI.INPUT_STATUS_OK.text}</b></color>"
                            : $"<color=#C2410C><b>{ModStrings.UI.INPUT_STATUS_LOW.text}</b></color>";
                        rowUi.SummaryLabel.text = $"{rowUi.DisplayName} · {stockText} ({stateTag})";
                    }
                    else
                    {
                        rowUi.SummaryLabel.text = $"{rowUi.DisplayName} · <color=#64748B>{stockText}</color>";
                    }
                }
            }
        }

        private void OnIngredientInputChanged(string tagName, string text)
        {
            if (isRefreshing || currentRule == null || string.IsNullOrEmpty(tagName))
                return;

            if (!float.TryParse(text, NumberStyles.Float, CultureInfo.InvariantCulture, out float parsed) || parsed < 0f)
                return;

            var entry = currentRule.GetOrCreateIngredientReserve(tagName, defaultEnabled: true);
            if (entry == null)
                return;

            entry.MinStockKg = StockRuleEvaluator.DisplayToKg(parsed, entry.UseTons);
            RefreshIngredientRows();
            onRuleChanged?.Invoke();
        }

        private void OnIngredientUnitToggled(string tagName)
        {
            if (isRefreshing || currentRule == null || string.IsNullOrEmpty(tagName))
                return;

            var entry = currentRule.GetOrCreateIngredientReserve(tagName, defaultEnabled: true);
            if (entry == null)
                return;

            entry.UseTons = !entry.UseTons;
            for (int i = 0; i < ingredientRowUis.Count; i++)
            {
                if (string.Equals(ingredientRowUis[i].TagName, tagName, StringComparison.Ordinal) &&
                    ingredientRowUis[i].MinInputField != null)
                {
                    ingredientRowUis[i].MinInputField.DeactivateInputField();
                    break;
                }
            }

            RefreshControls();
            onRuleChanged?.Invoke();
        }

        private static string BuildIngredientSignature(IReadOnlyList<IngredientOption> options)
        {
            var sb = new System.Text.StringBuilder(options.Count * 16);
            for (int i = 0; i < options.Count; i++)
            {
                sb.Append(options[i].Tag.Name);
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

                if (inputReserveToggleGo != null)
                    PCheckBox.SetCheckState(inputReserveToggleGo, currentRule.InputReserveEnabled ? PCheckBox.STATE_CHECKED : PCheckBox.STATE_UNCHECKED);

                bool showInputDetails = currentRule.InputReserveEnabled && lastIngredientOptions.Count > 0;
                if (inputReserveDetailsContainer != null)
                    inputReserveDetailsContainer.SetActive(showInputDetails);

                if (inputOnlyStatusRowGo != null)
                    inputOnlyStatusRowGo.SetActive(showInputDetails && !currentRule.Enabled);

                RefreshIngredientRows();

                if (scanIntervalValueLabel != null)
                    scanIntervalValueLabel.text = string.Format(ModStrings.UI.SCAN_INTERVAL_VALUE_FMT.text, ModOptions.Current.GetClampedCheckIntervalSeconds());

                UpdateRestartHintLabel();
                RefreshWrapLabels();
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
            RefreshWrapLabels();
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
