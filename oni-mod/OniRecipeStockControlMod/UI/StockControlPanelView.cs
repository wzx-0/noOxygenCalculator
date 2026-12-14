using System;
using System.Globalization;
using OniRecipeStockControlMod.Engine;
using OniRecipeStockControlMod.Models;
using PeterHan.PLib.UI;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace OniRecipeStockControlMod.UI
{
    /// <summary>
    /// 可复用的库存控制 UI 面板（同时服务于配方弹窗 SelectedRecipeQueueScreen 与单配方/转化建筑侧边栏 BuildingStockSideScreen）。
    /// </summary>
    public sealed class StockControlPanelView
    {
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

        private RecipeStockRule currentRule;
        private System.Action onRuleChanged;
        private System.Action<bool> onEnableToggled;
        private System.Action onSwitchOutputClicked;
        private bool isRefreshing;

        public static StockControlPanelView Create(Transform parent)
        {
            var view = new StockControlPanelView();
            view.BuildUi(parent);
            return view;
        }

        private void BuildUi(Transform parent)
        {
            var rootPanel = new PPanel("RecipeStockControlPanel")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 6,
                Margin = new RectOffset(8, 8, 8, 8),
                BackColor = new Color(0.16f, 0.18f, 0.22f, 0.92f),
                FlexSize = Vector2.right
            };

            // 1. 总开关
            var enableCheckbox = new PCheckBox("EnableStockControl")
            {
                Text = "按星球库存重量自动生产",
                CheckSize = new Vector2(18f, 18f),
                TextStyle = PUITuning.Fonts.TextLightStyle,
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
            enableCheckbox.AddOnRealize(go => enableToggleGo = go);
            rootPanel.AddChild(enableCheckbox);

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
                Spacing = 6,
                FlexSize = Vector2.right
            };

            var stockLabel = new PLabel("CurrentStockLabel")
            {
                Text = "当前星球库存：--",
                TextStyle = PUITuning.Fonts.TextLightStyle,
                TextAlignment = TextAnchor.MiddleLeft,
                FlexSize = Vector2.right
            };
            stockLabel.AddOnRealize(go => stockInfoLabel = go.GetComponentInChildren<LocText>());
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
            targetInputRow.AddChild(new PLabel("TargetLabel")
            {
                Text = "目标重量：",
                TextStyle = PUITuning.Fonts.TextLightStyle
            });

            var targetField = new PTextField("TargetWeightInput")
            {
                Text = "500",
                MinWidth = 88,
                Type = PTextField.FieldType.Float,
                OnTextChanged = (src, text) => OnTargetInputChanged(text)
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

            // 2.3 目标重量滑动条
            var targetSliderBuilder = new PSliderSingle("TargetWeightSlider")
            {
                MinValue = 0f,
                MaxValue = StockRuleEvaluator.DefaultKgSliderMax,
                InitialValue = 500f,
                IntegersOnly = false,
                FlexSize = Vector2.right,
                OnValueChanged = (_, val) => OnTargetSliderChanged(val)
            };
            targetSliderBuilder.AddOnRealize(go => targetSlider = go.GetComponentInChildren<KSlider>());
            detailsPanel.AddChild(targetSliderBuilder);

            // 2.4 重启阈值开关（少于 XX% 重新开启）
            var restartCheckbox = new PCheckBox("EnableRestartThreshold")
            {
                Text = "少于指定百分比时重新开启",
                CheckSize = new Vector2(18f, 18f),
                TextStyle = PUITuning.Fonts.TextLightStyle,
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
            restartCheckbox.AddOnRealize(go => restartToggleGo = go);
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
            restartInputRow.AddChild(new PLabel("RestartPctLabel")
            {
                Text = "少于",
                TextStyle = PUITuning.Fonts.TextLightStyle
            });
            var restartField = new PTextField("RestartPctInput")
            {
                Text = "90",
                MinWidth = 56,
                Type = PTextField.FieldType.Integer,
                OnTextChanged = (_, text) => OnRestartInputChanged(text)
            };
            restartField.AddOnRealize(go => restartInputField = go.GetComponentInChildren<TMP_InputField>());
            restartInputRow.AddChild(restartField);

            var hintLabel = new PLabel("RestartHintLabel")
            {
                Text = "% 重新开启",
                TextStyle = PUITuning.Fonts.TextLightStyle,
                FlexSize = Vector2.right
            };
            hintLabel.AddOnRealize(go => restartHintLabel = go.GetComponentInChildren<LocText>());
            restartInputRow.AddChild(hintLabel);
            restartPanel.AddChild(restartInputRow);

            var restartSliderBuilder = new PSliderSingle("RestartPctSlider")
            {
                MinValue = 1f,
                MaxValue = 99f,
                InitialValue = 90f,
                IntegersOnly = true,
                FlexSize = Vector2.right,
                OnValueChanged = (_, val) => OnRestartSliderChanged(val)
            };
            restartSliderBuilder.AddOnRealize(go => restartSlider = go.GetComponentInChildren<KSlider>());
            restartPanel.AddChild(restartSliderBuilder);

            detailsPanel.AddChild(restartPanel);
            rootPanel.AddChild(detailsPanel);

            Root = rootPanel.Build();
            var le = Root.AddOrGet<LayoutElement>();
            le.minWidth = 240f;
            le.flexibleWidth = 1f;

            if (parent != null)
            {
                Root.transform.SetParent(parent, false);
                Root.transform.localScale = Vector3.one;
            }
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
                ? (currentRule.IsProducing ? "<color=#6EE7B7>生产中</color>" : "<color=#FCD34D>已达标停产</color>")
                : "未启用";
            stockInfoLabel.text = $"当前星球 {productName}：{stockText} / 目标 {targetText} ({statusText})";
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

                UpdateRestartHintLabel();
                ForceRebuildParentLayout();
            }
            finally
            {
                isRefreshing = false;
            }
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
            restartHintLabel.text = $"% ({restartMass}) 时重新开启";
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
