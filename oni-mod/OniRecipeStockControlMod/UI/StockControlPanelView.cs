using System;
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
        private static readonly Color CardBgColor = new Color(0.94f, 0.95f, 0.97f, 1f);
        private static readonly Color HeaderBgColor = new Color(0.84f, 0.87f, 0.93f, 1f);
        private static readonly Color DividerColor = new Color(0.78f, 0.81f, 0.88f, 1f);

        public GameObject Root { get; private set; }

        private GameObject enableToggleGo;
        private GameObject detailsContainer;
        private LocText stockInfoLabel;
        private GameObject switchOutputButtonGo;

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
        private System.Action onRuleChanged;
        private System.Action<bool> onEnableToggled;
        private System.Action onSwitchOutputClicked;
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
                    Margin = new RectOffset(8, 8, 4, 4),
                    BackColor = HeaderBgColor,
                    FlexSize = Vector2.right
                };
                var headerLabel = new PLabel("HeaderTitle")
                {
                    Text = "配方库存控制",
                    TextStyle = PUITuning.Fonts.TextDarkStyle,
                    TextAlignment = TextAnchor.MiddleLeft,
                    FlexSize = Vector2.right
                };
                headerLabel.AddOnRealize(go => ConfigureSingleLineLabel(go.GetComponentInChildren<LocText>(), 13f, 11f, FontStyles.Bold));
                headerPanel.AddChild(headerLabel);
                rootPanel.AddChild(headerPanel);
            }

            // 主体内容区
            var bodyPanel = new PPanel("StockControlBody")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 6,
                Margin = new RectOffset(8, 8, 8, 8),
                FlexSize = Vector2.right
            };

            // 1. 总开关（不设 FlexSize 以保持原生左对齐）
            var enableCheckbox = new PCheckBox("EnableStockControl")
            {
                Text = "启用库存自动控制",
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
                ConfigureSingleLineLabel(go.GetComponentInChildren<LocText>(), 13f, 11f);
            });
            bodyPanel.AddChild(enableCheckbox);

            // 2. 展开详情容器
            var detailsPanel = new PPanel("StockControlDetails")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 6,
                FlexSize = Vector2.right
            };
            detailsPanel.AddOnRealize(go => detailsContainer = go);

            // 2.1 当前星球库存显示 + 可选切换产物按钮（多产物单配方建筑时显示）
            var stockRow = new PPanel("CurrentStockRow")
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                Spacing = 4,
                FlexSize = Vector2.right
            };

            var stockLabel = new PLabel("CurrentStockLabel")
            {
                Text = "当前库存：--",
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleLeft,
                DynamicSize = true,
                FlexSize = Vector2.right
            };
            stockLabel.AddOnRealize(go =>
            {
                stockInfoLabel = go.GetComponentInChildren<LocText>();
                ConfigureFullWidthLabel(go, stockInfoLabel, 13f);
            });
            stockRow.AddChild(stockLabel);

            var switchOutputBtn = new PButton("SwitchOutputButton")
            {
                Text = "切换产物",
                ToolTip = "该建筑存在多种产物，点击切换按哪一种产物的星球库存控制启停。",
                Margin = new RectOffset(6, 6, 2, 2),
                OnClick = _ => onSwitchOutputClicked?.Invoke()
            };
            switchOutputBtn.AddOnRealize(go =>
            {
                switchOutputButtonGo = go;
                go.SetActive(false);
            });
            stockRow.AddChild(switchOutputBtn);
            detailsPanel.AddChild(stockRow);

            // 2.2 目标重量：输入框 + 单位切换按钮 (kg / t)
            var targetInputRow = new PPanel("TargetInputRow")
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                Spacing = 6,
                FlexSize = Vector2.right
            };
            var targetTitleLabel = new PLabel("TargetLabel")
            {
                Text = "目标重量：",
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleLeft
            };
            targetTitleLabel.AddOnRealize(go => ConfigureSingleLineLabel(go.GetComponentInChildren<LocText>(), 12.5f, 11f));
            targetInputRow.AddChild(targetTitleLabel);

            var targetField = new PTextField("TargetWeightInput")
            {
                Text = "500",
                MinWidth = 68,
                Type = PTextField.FieldType.Float,
                OnTextChanged = (_, text) => OnTargetInputChanged(text)
            };
            targetField.AddOnRealize(go => targetInputField = go.GetComponentInChildren<TMP_InputField>());
            targetInputRow.AddChild(targetField);

            var unitBtn = new PButton("UnitToggleButton")
            {
                Text = "kg",
                ToolTip = "点击切换单位：kg ↔ t (1 t = 1000 kg)",
                Margin = new RectOffset(8, 8, 3, 3),
                OnClick = _ => OnUnitToggled()
            };
            unitBtn.AddOnRealize(go => unitButtonLabel = go.GetComponentInChildren<LocText>());
            targetInputRow.AddChild(unitBtn);
            detailsPanel.AddChild(targetInputRow);

            // 2.3 目标重量滑动条（挂载 SliderScrollBlocker 防止滚轮误触）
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
                targetSlider = go.GetComponentInChildren<KSlider>();
                if (targetSlider != null)
                    targetSlider.gameObject.AddOrGet<SliderScrollBlocker>();
            });
            detailsPanel.AddChild(targetSliderBuilder);

            // 2.4 重启阈值开关（少于 XX% 重新开启）
            var restartCheckbox = new PCheckBox("EnableRestartThreshold")
            {
                Text = "少于指定百分比时重新开启",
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
                ConfigureSingleLineLabel(go.GetComponentInChildren<LocText>(), 12.5f, 10.5f);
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
                Spacing = 6,
                FlexSize = Vector2.right
            };
            var restartPrefixLabel = new PLabel("RestartPctLabel")
            {
                Text = "少于",
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleLeft
            };
            restartPrefixLabel.AddOnRealize(go => ConfigureSingleLineLabel(go.GetComponentInChildren<LocText>(), 12.5f, 11f));
            restartInputRow.AddChild(restartPrefixLabel);

            var restartField = new PTextField("RestartPctInput")
            {
                Text = "90",
                MinWidth = 50,
                Type = PTextField.FieldType.Integer,
                OnTextChanged = (_, text) => OnRestartInputChanged(text)
            };
            restartField.AddOnRealize(go => restartInputField = go.GetComponentInChildren<TMP_InputField>());
            restartInputRow.AddChild(restartField);

            var restartUnitLabel = new PLabel("RestartPctUnitLabel")
            {
                Text = "% 重新开启",
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleLeft
            };
            restartUnitLabel.AddOnRealize(go => ConfigureSingleLineLabel(go.GetComponentInChildren<LocText>(), 12.5f, 11f));
            restartInputRow.AddChild(restartUnitLabel);
            restartPanel.AddChild(restartInputRow);

            var hintLabel = new PLabel("RestartHintLabel")
            {
                Text = "重启阈值：--",
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleLeft,
                DynamicSize = true,
                FlexSize = Vector2.right
            };
            hintLabel.AddOnRealize(go =>
            {
                restartHintLabel = go.GetComponentInChildren<LocText>();
                ConfigureFullWidthLabel(go, restartHintLabel, 13f);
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
                Text = "全局扫描周期：",
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleLeft,
                ToolTip = "每隔多少秒统计一次当前星球库存并更新生产队列（1~30 秒，全局生效）。"
            };
            scanLabel.AddOnRealize(go => ConfigureSingleLineLabel(go.GetComponentInChildren<LocText>(), 12f, 10.5f));
            scanRow.AddChild(scanLabel);

            var decBtn = new PButton("ScanIntervalDec")
            {
                Text = "-",
                Margin = new RectOffset(6, 6, 1, 1),
                OnClick = _ => AdjustScanInterval(-1)
            };
            scanRow.AddChild(decBtn);

            var scanValLabel = new PLabel("ScanIntervalValue")
            {
                Text = "5 秒",
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleCenter
            };
            scanValLabel.AddOnRealize(go =>
            {
                scanIntervalValueLabel = go.GetComponentInChildren<LocText>();
                if (scanIntervalValueLabel != null)
                {
                    scanIntervalValueLabel.fontSize = 12f;
                    scanIntervalValueLabel.alignment = TextAlignmentOptions.Center;
                }
                var valLe = go.AddOrGet<LayoutElement>();
                valLe.minWidth = 36f;
            });
            scanRow.AddChild(scanValLabel);

            var incBtn = new PButton("ScanIntervalInc")
            {
                Text = "+",
                Margin = new RectOffset(6, 6, 1, 1),
                OnClick = _ => AdjustScanInterval(1)
            };
            scanRow.AddChild(incBtn);

            bodyPanel.AddChild(scanRow);
            rootPanel.AddChild(bodyPanel);

            Root = rootPanel.Build();
            var le = Root.AddOrGet<LayoutElement>();
            le.minWidth = 180f;
            le.flexibleWidth = 1f;

            var csf = Root.AddOrGet<ContentSizeFitter>();
            csf.horizontalFit = ContentSizeFitter.FitMode.Unconstrained;
            csf.verticalFit = ContentSizeFitter.FitMode.PreferredSize;

            if (parent != null)
            {
                Root.transform.SetParent(parent, false);
                Root.transform.localScale = Vector3.one;
            }
        }

        private static void ConfigureFullWidthLabel(GameObject labelRoot, LocText label, float fontSize)
        {
            if (labelRoot != null)
            {
                var le = labelRoot.AddOrGet<LayoutElement>();
                le.minWidth = 0f;
                le.preferredWidth = -1f;
                le.flexibleWidth = 1f;
            }

            if (label == null)
                return;

            var textLe = label.gameObject.GetComponent<LayoutElement>();
            if (textLe != null)
            {
                textLe.minWidth = 0f;
                textLe.preferredWidth = -1f;
                textLe.flexibleWidth = 1f;
            }

            label.enableAutoSizing = false;
            label.fontSize = fontSize;
            label.fontStyle = FontStyles.Normal;
            label.enableWordWrapping = false;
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
            label.overflowMode = TextOverflowModes.Overflow;
            label.alignment = TextAlignmentOptions.MidlineLeft;
            label.fontSize = maxFontSize;
        }

        public void Bind(
            RecipeStockRule rule,
            string productName,
            float currentWorldKg,
            System.Action<bool> onToggleEnable,
            System.Action onChanged,
            bool showSwitchOutputButton = false,
            System.Action onSwitchOutput = null)
        {
            currentRule = rule;
            onEnableToggled = onToggleEnable;
            onRuleChanged = onChanged;
            onSwitchOutputClicked = onSwitchOutput;

            if (Root != null)
                Root.SetActive(rule != null);

            if (switchOutputButtonGo != null)
                switchOutputButtonGo.SetActive(showSwitchOutputButton);

            if (rule == null)
                return;

            UpdateStockInfo(productName, currentWorldKg);
            RefreshControls();
        }

        /// <summary>
        /// 后台扫描完成或玩家手动修改队列后，同步刷新勾选框、展开区与库存文字。
        /// </summary>
        public void RefreshFromRule(string productName, float currentWorldKg)
        {
            if (currentRule == null || Root == null)
                return;

            UpdateStockInfo(productName, currentWorldKg);
            RefreshControls();
        }

        public void UpdateStockInfo(string productName, float currentWorldKg)
        {
            if (stockInfoLabel == null || currentRule == null)
                return;

            string stockText = StockRuleEvaluator.FormatMass(currentWorldKg, currentRule.UseTons);
            string targetText = StockRuleEvaluator.FormatMass(currentRule.TargetKg, currentRule.UseTons);
            string statusText = currentRule.Enabled
                ? (currentRule.IsProducing ? "<color=#15803D><b>生产中</b></color>" : "<color=#B45309><b>已达标停产</b></color>")
                : "<color=#64748B>未启用</color>";
            stockInfoLabel.text = $"{productName}：{stockText} / 目标 {targetText} ({statusText})";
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
                    scanIntervalValueLabel.text = $"{ModOptions.Current.GetClampedCheckIntervalSeconds()} 秒";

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
                scanIntervalValueLabel.text = $"{next} 秒";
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
            restartHintLabel.text = $"低于 {Mathf.RoundToInt(pct)}%（{restartMass}）时重新开启";
        }

        private void OnUnitToggled()
        {
            if (isRefreshing || currentRule == null)
                return;

            currentRule.UseTons = !currentRule.UseTons;
            // 单位切换时即使输入框有焦点也要立刻刷新换算后的显示值
            if (targetInputField != null)
                targetInputField.DeactivateInputField();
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
