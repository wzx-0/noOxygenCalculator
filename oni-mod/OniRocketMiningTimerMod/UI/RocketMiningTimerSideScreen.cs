using System.Collections.Generic;
using System.Globalization;
using System.Text;
using OniRocketMiningTimerMod.Adapters;
using OniRocketMiningTimerMod.Engine;
using OniRocketMiningTimerMod.Models;
using PeterHan.PLib.UI;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace OniRocketMiningTimerMod.UI
{
    /// <summary>
    /// 发射火箭 / 火箭详情侧边栏：
    /// 默认以超紧凑模式展示核心四项时间（Zc / C / Rc / Wc）与传感器推荐值，防止侧边栏溢出屏幕；
    /// 点击标题栏右侧按钮可随时展开/收起单次开采上限与周期均摊产出明细。
    /// </summary>
    public sealed class RocketMiningTimerSideScreen : SideScreenContent
    {
        private static bool detailsExpanded;

        private Clustercraft targetCraft;
        private GameObject panelRoot;
        private LocText toggleDetailsLabel;

        // 空状态 / 异常提示区
        private GameObject statusHintBoxGo;
        private LocText statusHintLabel;
        private LocText hardwareSummaryLabel;
        private LocText cargoSummaryLabel;

        // 正常完整规划区
        private GameObject fullPlanContainerGo;
        private LocText summaryHeaderLabel;
        private ToolTip summaryHeaderToolTip;

        // 主高亮行：推荐设计间隔时间 Zc
        private MiningUiHelpers.MetricRowRefs heroIntervalRow;
        private GameObject marginClampNoteGo;
        private LocText marginClampNoteLabel;

        // 其余三项核心时间
        private MiningUiHelpers.MetricRowRefs poiRecoveryRow;
        private MiningUiHelpers.MetricRowRefs residenceRow;
        private MiningUiHelpers.MetricRowRefs roundTripRow;

        // 3A 传感器推荐区（直接紧凑展示）
        private LocText sensorMainLabel;
        private ToolTip sensorToolTip;
        private GameObject sensorWarnGo;
        private LocText sensorWarnLabel;

        // 3B 可折叠扩展区：单次开采与均摊产出
        private GameObject yieldDetailsContainerGo;
        private MiningUiHelpers.MetricRowRefs perTripYieldRow;
        private MiningUiHelpers.MetricRowRefs loopCycleRow;
        private MiningUiHelpers.MetricRowRefs avgYieldRow;
        private GameObject extraNoteGo;
        private LocText extraNoteLabel;

        private readonly List<WrapLabelHelper> wrapHelpers = new List<WrapLabelHelper>();
        private float nextRefreshTime;

        protected override void OnPrefabInit()
        {
            base.OnPrefabInit();
            titleKey = ModStrings.UI.ROCKET_PANEL_TITLE.text;
            MiningUiHelpers.ConfigureSideScreenRoot(gameObject);
            ContentContainer = gameObject;
        }

        public override string GetTitle()
        {
            return ModStrings.UI.ROCKET_PANEL_TITLE.text;
        }

        public override int GetSideScreenSortOrder()
        {
            return 25;
        }

        public override bool IsValidForTarget(GameObject target)
        {
            if (!DlcManager.IsExpansion1Active())
                return false;

            Clustercraft craft = RocketTargetResolver.ResolveClustercraft(target);
            return craft != null && RocketTargetResolver.HasDrillcone(craft);
        }

        public override void SetTarget(GameObject target)
        {
            ModOptions.OptionsReloaded -= OnOptionsReloaded;

            targetCraft = RocketTargetResolver.ResolveClustercraft(target);
            if (targetCraft == null)
                return;

            ModOptions.OptionsReloaded += OnOptionsReloaded;
            EnsureUiBuilt();
            RefreshDisplay();
            nextRefreshTime = Time.unscaledTime + ModOptions.Current.GetClampedRefreshIntervalSeconds();
        }

        public override void ClearTarget()
        {
            ModOptions.OptionsReloaded -= OnOptionsReloaded;
            targetCraft = null;
            base.ClearTarget();
        }

        protected override void OnCleanUp()
        {
            ModOptions.OptionsReloaded -= OnOptionsReloaded;
            base.OnCleanUp();
        }

        private void OnOptionsReloaded()
        {
            if (targetCraft != null && gameObject.activeInHierarchy)
                RefreshDisplay();
        }

        private void Update()
        {
            if (targetCraft == null || !gameObject.activeInHierarchy)
                return;

            if (Time.unscaledTime >= nextRefreshTime)
            {
                RefreshDisplay();
                nextRefreshTime = Time.unscaledTime + ModOptions.Current.GetClampedRefreshIntervalSeconds();
            }
        }

        private void OnToggleDetailsClicked()
        {
            detailsExpanded = !detailsExpanded;
            ApplyDetailsExpandedState();
            RefreshLayout();
        }

        private void ApplyDetailsExpandedState()
        {
            if (yieldDetailsContainerGo != null)
                yieldDetailsContainerGo.SetActive(detailsExpanded);

            if (toggleDetailsLabel != null)
            {
                toggleDetailsLabel.text = detailsExpanded
                    ? ModStrings.UI.TOGGLE_DETAILS_COLLAPSE.text
                    : ModStrings.UI.TOGGLE_DETAILS_EXPAND.text;
            }
        }

        private void EnsureUiBuilt()
        {
            if (ContentContainer == null)
            {
                MiningUiHelpers.ConfigureSideScreenRoot(gameObject);
                ContentContainer = gameObject;
            }

            if (panelRoot != null)
                return;

            var card = new PPanel("RocketMiningTimerCard")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                BackColor = MiningUiHelpers.CardBgColor,
                FlexSize = Vector2.right
            };
            card.AddOnRealize(go =>
            {
                MiningUiHelpers.ConfigureVerticalContainer(go, 0f, new RectOffset(0, 0, 0, 0), MiningUiHelpers.CardBgColor);
            });

            // 顶部原生紫红紧凑标题栏 + 展开/精简按钮
            card.AddChild(MiningUiHelpers.CreateCollapsibleHeader(
                "RocketTimerHeader",
                ModStrings.UI.ROCKET_PANEL_TITLE.text,
                detailsExpanded ? ModStrings.UI.TOGGLE_DETAILS_COLLAPSE.text : ModStrings.UI.TOGGLE_DETAILS_EXPAND.text,
                OnToggleDetailsClicked,
                lt => toggleDetailsLabel = lt));

            // 卡片主体（紧凑内边距）
            var body = new PPanel("RocketMiningTimerBody")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                FlexSize = Vector2.right
            };
            body.AddOnRealize(go =>
            {
                MiningUiHelpers.ConfigureVerticalContainer(go, 2f, new RectOffset(6, 6, 4, 5));
            });

            // 1. 状态提示区（未设矿带目标 / 缺少匹配货舱 / 航速为 0 时展示）
            var statusBox = new PPanel("StatusHintBox")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                FlexSize = Vector2.right
            };
            statusBox.AddOnRealize(go =>
            {
                MiningUiHelpers.ConfigureVerticalContainer(go, 2f);
                statusHintBoxGo = go;
                go.SetActive(false);
            });

            statusBox.AddChild(MiningUiHelpers.CreateWrapText(
                "StatusHintLabel",
                string.Empty,
                11f,
                wrapHelpers,
                (_, lt, __) => statusHintLabel = lt));

            statusBox.AddChild(MiningUiHelpers.CreateWrapText(
                "HardwareSummaryLabel",
                string.Empty,
                10.5f,
                wrapHelpers,
                (_, lt, __) => hardwareSummaryLabel = lt));

            statusBox.AddChild(MiningUiHelpers.CreateWrapText(
                "CargoSummaryLabel",
                string.Empty,
                10.5f,
                wrapHelpers,
                (_, lt, __) => cargoSummaryLabel = lt));

            body.AddChild(statusBox);

            // 2. 完整计算规划区
            var fullPlan = new PPanel("FullPlanContainer")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                FlexSize = Vector2.right
            };
            fullPlan.AddOnRealize(go =>
            {
                MiningUiHelpers.ConfigureVerticalContainer(go, 2f);
                fullPlanContainerGo = go;
            });

            // 2.1 目标与航速合并为单行摘要（悬浮显示航速来源）
            fullPlan.AddChild(MiningUiHelpers.CreateWrapText(
                "SummaryHeaderLabel",
                string.Empty,
                10.5f,
                wrapHelpers,
                (_, lt, tt) =>
                {
                    summaryHeaderLabel = lt;
                    summaryHeaderToolTip = tt;
                },
                FontStyles.Bold));

            // 2.2 高亮主行：推荐设计间隔时间 Zc
            fullPlan.AddChild(MiningUiHelpers.CreateMetricRow(
                "HeroIntervalRow",
                ModStrings.UI.RECOMMENDED_INTERVAL_LABEL.text,
                12f,
                out heroIntervalRow,
                boldValue: true,
                boldLabel: true,
                rowHeight: 22f,
                bgColor: MiningUiHelpers.HeroBgColor,
                padding: new RectOffset(5, 5, 2, 2)));

            fullPlan.AddChild(MiningUiHelpers.CreateWrapText(
                "MarginClampNote",
                string.Empty,
                10f,
                wrapHelpers,
                (go, lt, __) =>
                {
                    marginClampNoteGo = go;
                    marginClampNoteLabel = lt;
                    go.SetActive(false);
                }));

            // 2.3 核心时间三项拆解：C / Rc / Wc
            fullPlan.AddChild(MiningUiHelpers.CreateMetricRow(
                "PoiRecoveryRow",
                ModStrings.UI.POI_RECOVERY_TIME_LABEL.text,
                11.5f,
                out poiRecoveryRow,
                boldValue: true,
                rowHeight: 17f));

            fullPlan.AddChild(MiningUiHelpers.CreateMetricRow(
                "ResidenceRow",
                ModStrings.UI.RESIDENCE_TIME_LABEL.text,
                11.5f,
                out residenceRow,
                boldValue: true,
                rowHeight: 17f));

            fullPlan.AddChild(MiningUiHelpers.CreateMetricRow(
                "RoundTripRow",
                ModStrings.UI.ROUND_TRIP_TIME_LABEL.text,
                11.5f,
                out roundTripRow,
                boldValue: true,
                rowHeight: 17f));

            // 2.4 3A：自动化时间传感器与信号计数器推荐值（紧跟核心时间，省去多余子标题行）
            fullPlan.AddChild(MiningUiHelpers.CreateDivider("SensorDivider"));

            fullPlan.AddChild(MiningUiHelpers.CreateWrapText(
                "SensorMainLabel",
                string.Empty,
                10.5f,
                wrapHelpers,
                (_, lt, tt) =>
                {
                    sensorMainLabel = lt;
                    sensorToolTip = tt;
                },
                FontStyles.Bold));

            fullPlan.AddChild(MiningUiHelpers.CreateWrapText(
                "SensorWarnLabel",
                string.Empty,
                10f,
                wrapHelpers,
                (go, lt, __) =>
                {
                    sensorWarnGo = go;
                    sensorWarnLabel = lt;
                    go.SetActive(false);
                }));

            // 2.5 3B：可折叠扩展区（单次开采上限与周期均摊产出）
            var yieldDetails = new PPanel("YieldDetailsContainer")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                FlexSize = Vector2.right
            };
            yieldDetails.AddOnRealize(go =>
            {
                MiningUiHelpers.ConfigureVerticalContainer(go, 2f);
                yieldDetailsContainerGo = go;
                go.SetActive(detailsExpanded);
            });

            yieldDetails.AddChild(MiningUiHelpers.CreateDivider("YieldDivider"));

            yieldDetails.AddChild(MiningUiHelpers.CreateMetricRow(
                "PerTripYieldRow",
                ModStrings.UI.PER_TRIP_YIELD_LABEL.text,
                11f,
                out perTripYieldRow,
                boldValue: true,
                rowHeight: 17f));

            yieldDetails.AddChild(MiningUiHelpers.CreateMetricRow(
                "LoopCycleRow",
                ModStrings.UI.LOOP_CYCLE_LABEL.text,
                11f,
                out loopCycleRow,
                boldValue: false,
                rowHeight: 17f));

            yieldDetails.AddChild(MiningUiHelpers.CreateMetricRow(
                "AvgYieldRow",
                ModStrings.UI.AVG_YIELD_RATE_LABEL.text,
                11.5f,
                out avgYieldRow,
                boldValue: true,
                rowHeight: 17f));

            yieldDetails.AddChild(MiningUiHelpers.CreateWrapText(
                "ExtraNoteLabel",
                string.Empty,
                10f,
                wrapHelpers,
                (go, lt, __) =>
                {
                    extraNoteGo = go;
                    extraNoteLabel = lt;
                    go.SetActive(false);
                }));

            fullPlan.AddChild(yieldDetails);
            body.AddChild(fullPlan);
            card.AddChild(body);

            panelRoot = card.Build();
            Transform container = ContentContainer != null ? ContentContainer.transform : transform;
            panelRoot.transform.SetParent(container, false);
            panelRoot.transform.localScale = Vector3.one;

            ApplyDetailsExpandedState();
        }

        private void RefreshDisplay()
        {
            if (targetCraft == null || panelRoot == null)
                return;

            RocketMiningSnapshot snapshot = RocketMiningDataExtractor.Extract(targetCraft);
            RocketMiningPlanResult plan = RocketMiningCalculator.CalculateRocketPlan(
                snapshot,
                ModOptions.Current.ToCalculationOptions());

            if (plan.Status != RocketMiningPlanStatus.Ready)
            {
                RenderIncompleteState(plan);
                RefreshLayout();
                return;
            }

            if (statusHintBoxGo != null) statusHintBoxGo.SetActive(false);
            if (fullPlanContainerGo != null) fullPlanContainerGo.SetActive(true);
            ApplyDetailsExpandedState();

            string cycUnit = ModStrings.UI.UNIT_CYCLES.text;
            string cycShort = ModStrings.UI.UNIT_CYCLE_SHORT.text;
            string speedSourceText = FormatSpeedSource(plan.SpeedSource, plan.PilotSkillLevel);
            string effSpeedText = $"{plan.EffectiveSpeedHexPerCycle.ToString("0.##", CultureInfo.InvariantCulture)} {ModStrings.UI.UNIT_HEX_PER_CYCLE.text}";

            if (summaryHeaderLabel != null)
            {
                summaryHeaderLabel.text =
                    $"{plan.TargetPoiName}  <color=#475569>({plan.RoundTripHexes}{ModStrings.UI.UNIT_HEXES.text} · {effSpeedText})</color>";
            }

            if (summaryHeaderToolTip != null)
            {
                string tip = string.Format(ModStrings.UI.ROCKET_TARGET_FMT.text, plan.TargetPoiName, plan.RoundTripHexes)
                             + "\n"
                             + string.Format(ModStrings.UI.ROCKET_SPEED_FMT.text, effSpeedText, speedSourceText);
                MiningUiHelpers.SetToolTipText(summaryHeaderToolTip, tip);
            }

            // 1. 推荐设计间隔时间 Zc
            if (heroIntervalRow != null)
            {
                string colorHex = plan.ClampedBySafetyMargin ? "#B45309" : "#0F4C81";
                heroIntervalRow.SetValue(
                    $"<color={colorHex}>{RocketMiningCalculator.FormatCycles(plan.RecommendedIntervalCycles, cycUnit)}</color>");

                string zcTip = string.Format(
                    ModStrings.UI.RECOMMENDED_INTERVAL_TOOLTIP_FMT.text,
                    RocketMiningCalculator.FormatCycles(plan.PoiRecoveryTimeCycles),
                    RocketMiningCalculator.FormatCycles(plan.MiningResidenceTimeCycles),
                    RocketMiningCalculator.FormatCycles(plan.RoundTripTimeCycles),
                    RocketMiningCalculator.FormatCycles(plan.RawIntervalCycles),
                    RocketMiningCalculator.FormatCycles(plan.GroundPrepMarginCycles));
                MiningUiHelpers.SetToolTipText(heroIntervalRow.ToolTip, zcTip);
            }

            if (marginClampNoteGo != null && marginClampNoteLabel != null)
            {
                marginClampNoteGo.SetActive(plan.ClampedBySafetyMargin);
                if (plan.ClampedBySafetyMargin)
                {
                    marginClampNoteLabel.text =
                        $"<color=#B45309>{string.Format(ModStrings.UI.MARGIN_CLAMP_NOTE_FMT.text, RocketMiningCalculator.FormatCycles(plan.GroundPrepMarginCycles, cycUnit))}</color>";
                }
            }

            // 2. 矿带恢复时间 C
            if (poiRecoveryRow != null)
            {
                poiRecoveryRow.SetValue(RocketMiningCalculator.FormatCycles(plan.PoiRecoveryTimeCycles, cycUnit));
                string rateText = plan.PoiRecovery != null
                    ? RocketMiningCalculator.FormatRateKg(plan.PoiRecovery.RechargeRateKgPerCycle, cycShort)
                    : "--";
                MiningUiHelpers.SetToolTipText(
                    poiRecoveryRow.ToolTip,
                    string.Format(
                        ModStrings.UI.POI_RECOVERY_TIME_TOOLTIP_FMT.text,
                        RocketMiningCalculator.FormatMassKgOrTons(plan.TripMinedMassKg),
                        rateText));
            }

            // 3. 挖矿滞留时间 Rc
            if (residenceRow != null)
            {
                residenceRow.SetValue(RocketMiningCalculator.FormatCycles(plan.MiningResidenceTimeCycles, cycUnit));
                MiningUiHelpers.SetToolTipText(
                    residenceRow.ToolTip,
                    string.Format(
                        ModStrings.UI.RESIDENCE_TIME_TOOLTIP_FMT.text,
                        RocketMiningCalculator.FormatMassKgOrTons(plan.TripMinedMassKg),
                        plan.TotalHarvestSpeedKgPerSec.ToString("0.#", CultureInfo.InvariantCulture),
                        plan.DrillconeCount,
                        RocketMiningCalculator.FormatCycles(plan.DrillTimeCycles),
                        RocketMiningCalculator.FormatCycles(plan.CargoCollectTimeCycles)));
            }

            // 4. 火箭往返时间 Wc
            if (roundTripRow != null)
            {
                roundTripRow.SetValue(RocketMiningCalculator.FormatCycles(plan.RoundTripTimeCycles, cycUnit));
                MiningUiHelpers.SetToolTipText(
                    roundTripRow.ToolTip,
                    string.Format(
                        ModStrings.UI.ROUND_TRIP_TIME_TOOLTIP_FMT.text,
                        plan.RoundTripHexes,
                        plan.OneWayHexes,
                        plan.EffectiveSpeedHexPerCycle.ToString("0.##", CultureInfo.InvariantCulture),
                        plan.BaseSpeedHexPerCycle.ToString("0.##", CultureInfo.InvariantCulture),
                        plan.SpeedMultiplier.ToString("0.##", CultureInfo.InvariantCulture),
                        speedSourceText,
                        plan.EffectiveRoundTripHexes));
            }

            // 5. 3A 自动化传感器推荐值
            RenderSensorSection(plan);

            // 6. 3B 单次开采上限与周期均摊产出
            RenderYieldSection(plan);

            RefreshLayout();
        }

        private void RenderIncompleteState(RocketMiningPlanResult plan)
        {
            if (fullPlanContainerGo != null) fullPlanContainerGo.SetActive(false);
            if (statusHintBoxGo != null) statusHintBoxGo.SetActive(true);

            string hint;
            switch (plan.Status)
            {
                case RocketMiningPlanStatus.NoMatchingCargoBay:
                    hint = ModStrings.UI.ROCKET_NO_CARGO_HINT.text;
                    break;
                case RocketMiningPlanStatus.InvalidSpeed:
                    hint = ModStrings.UI.ROCKET_INVALID_SPEED_HINT.text;
                    break;
                case RocketMiningPlanStatus.ZeroRechargePoi:
                    hint = ModStrings.UI.ROCKET_ZERO_RECHARGE_HINT.text;
                    break;
                default:
                    hint = ModStrings.UI.ROCKET_NO_DEST_HINT.text;
                    break;
            }

            if (statusHintLabel != null)
                statusHintLabel.text = $"<color=#B45309>{hint}</color>";

            if (hardwareSummaryLabel != null)
            {
                string effSpeedText = plan.EffectiveSpeedHexPerCycle > 0.001f
                    ? $"{plan.EffectiveSpeedHexPerCycle.ToString("0.##", CultureInfo.InvariantCulture)} {ModStrings.UI.UNIT_HEX_PER_CYCLE.text}"
                    : "--";
                hardwareSummaryLabel.text =
                    $"<color=#334155>{string.Format(ModStrings.UI.ROCKET_HARDWARE_SUMMARY_FMT.text, plan.DrillconeCount, RocketMiningCalculator.FormatMassKgOrTons(plan.DiamondCapacityYieldKg), effSpeedText)}</color>";
            }

            if (cargoSummaryLabel != null)
            {
                cargoSummaryLabel.text =
                    $"<color=#475569>{string.Format(ModStrings.UI.ROCKET_CARGO_SUMMARY_FMT.text, RocketMiningCalculator.FormatMassKgOrTons(plan.SolidCargoCapacityKg), RocketMiningCalculator.FormatMassKgOrTons(plan.LiquidCargoCapacityKg), RocketMiningCalculator.FormatMassKgOrTons(plan.GasCargoCapacityKg))}</color>";
            }
        }

        private void RenderSensorSection(RocketMiningPlanResult plan)
        {
            var sensor = plan.Sensor;
            if (sensor == null)
                return;

            string cycShort = ModStrings.UI.UNIT_CYCLE_SHORT.text;

            if (sensorMainLabel != null)
            {
                if (sensor.Mode == AutomationSensorMode.CounterSplitHalf)
                {
                    sensorMainLabel.text =
                        $"<color=#1E293B>{string.Format(ModStrings.UI.SENSOR_COUNTER_FMT.text, RocketMiningCalculator.FormatCycles(sensor.RedCycles, cycShort), sensor.EffectiveCounterCount)}</color>";
                }
                else
                {
                    sensorMainLabel.text =
                        $"<color=#1E293B>{string.Format(ModStrings.UI.SENSOR_SINGLE_FMT.text, RocketMiningCalculator.FormatCycles(sensor.RedCycles, cycShort), RocketMiningCalculator.FormatCycles(sensor.GreenCycles, cycShort))}</color>";
                }
            }

            if (sensorToolTip != null)
            {
                float splitSeg = plan.RecommendedIntervalCycles / (2f * sensor.ConfiguredCounterCount);
                string tip = string.Format(
                    ModStrings.UI.SENSOR_TOOLTIP_FMT.text,
                    sensor.ConfiguredCounterCount,
                    RocketMiningCalculator.FormatCycles(splitSeg),
                    RocketMiningCalculator.FormatCycles(sensor.SingleTimerRedCycles),
                    RocketMiningCalculator.FormatCycles(sensor.SingleTimerGreenCycles));
                MiningUiHelpers.SetToolTipText(sensorToolTip, tip);
            }

            if (sensorWarnGo != null && sensorWarnLabel != null)
            {
                sensorWarnGo.SetActive(sensor.ExceedsTimerLimit);
                if (sensor.ExceedsTimerLimit)
                {
                    sensorWarnLabel.text =
                        $"<color=#C2410C>{string.Format(ModStrings.UI.SENSOR_LIMIT_WARN_FMT.text, sensor.SuggestedMinCounterCount)}</color>";
                }
            }
        }

        private void RenderYieldSection(RocketMiningPlanResult plan)
        {
            string cycUnit = ModStrings.UI.UNIT_CYCLES.text;
            string cycShort = ModStrings.UI.UNIT_CYCLE_SHORT.text;

            if (perTripYieldRow != null)
            {
                bool differs = Mathf.Abs(plan.TripNetHarvestMassKg - plan.TripMinedMassKg) > 1f;
                perTripYieldRow.SetValue(differs
                    ? string.Format(
                        ModStrings.UI.PER_TRIP_NET_FMT.text,
                        RocketMiningCalculator.FormatMassKgOrTons(plan.TripNetHarvestMassKg),
                        RocketMiningCalculator.FormatMassKgOrTons(plan.TripMinedMassKg))
                    : RocketMiningCalculator.FormatMassKgOrTons(plan.TripNetHarvestMassKg));
            }

            if (loopCycleRow != null)
            {
                loopCycleRow.SetValue(RocketMiningCalculator.FormatCycles(plan.TotalLoopCycles, cycUnit));
            }

            string elementTip = BuildElementYieldTooltip(plan, cycShort);

            if (avgYieldRow != null)
            {
                avgYieldRow.SetValue(
                    $"<color=#15803D>{RocketMiningCalculator.FormatRateKg(plan.AvgNetYieldKgPerCycle, cycShort)}</color>");
                MiningUiHelpers.SetToolTipText(avgYieldRow.ToolTip, elementTip);
            }

            if (perTripYieldRow != null)
                MiningUiHelpers.SetToolTipText(perTripYieldRow.ToolTip, elementTip);

            if (extraNoteGo != null && extraNoteLabel != null)
            {
                var notes = new List<string>(2);
                if (plan.CurrentDiamondInsufficient)
                {
                    notes.Add(string.Format(
                        ModStrings.UI.DIAMOND_LOW_NOTE_FMT.text,
                        RocketMiningCalculator.FormatMassKgOrTons(plan.CurrentDiamondYieldKg),
                        RocketMiningCalculator.FormatMassKgOrTons(plan.DiamondCapacityYieldKg)));
                }
                if (plan.HasStarmapLeftovers)
                {
                    notes.Add(ModStrings.UI.WASTED_STATE_NOTE.text);
                }

                bool hasNotes = notes.Count > 0;
                extraNoteGo.SetActive(hasNotes);
                if (hasNotes)
                    extraNoteLabel.text = $"<color=#B45309>{string.Join("\n", notes)}</color>";
            }
        }

        private static string BuildElementYieldTooltip(RocketMiningPlanResult plan, string cycShort)
        {
            if (plan.ElementYields == null || plan.ElementYields.Count == 0)
                return string.Empty;

            var sb = new StringBuilder();
            sb.AppendLine(ModStrings.UI.ELEMENT_YIELD_TOOLTIP_HEADER.text);

            for (int i = 0; i < plan.ElementYields.Count; i++)
            {
                var item = plan.ElementYields[i];
                string pct = (item.Fraction * 100f).ToString("0.#", CultureInfo.InvariantCulture);
                if (item.HasMatchingCargoBay)
                {
                    sb.AppendLine(string.Format(
                        ModStrings.UI.ELEMENT_YIELD_ROW_FMT.text,
                        item.DisplayName,
                        pct,
                        RocketMiningCalculator.FormatMassKgOrTons(item.PerTripNetKg),
                        RocketMiningCalculator.FormatRateKg(item.AvgKgPerCycle, cycShort)));
                }
                else
                {
                    sb.AppendLine(string.Format(
                        ModStrings.UI.ELEMENT_YIELD_NO_CARGO_FMT.text,
                        item.DisplayName,
                        pct));
                }
            }

            return sb.ToString().TrimEnd();
        }

        private static string FormatSpeedSource(RocketSpeedSource source, int pilotSkill)
        {
            switch (source)
            {
                case RocketSpeedSource.LiveInFlight:
                    return ModStrings.UI.SPEED_SRC_LIVE.text;
                case RocketSpeedSource.HumanPilot:
                    return string.Format(ModStrings.UI.SPEED_SRC_PILOT_FMT.text, pilotSkill);
                case RocketSpeedSource.RoboPilotOnly:
                    return ModStrings.UI.SPEED_SRC_ROBO.text;
                case RocketSpeedSource.HumanAndRoboPilot:
                    return string.Format(ModStrings.UI.SPEED_SRC_PILOT_ROBO_FMT.text, pilotSkill);
                case RocketSpeedSource.NoPilotControl:
                    return ModStrings.UI.SPEED_SRC_NO_PILOT.text;
                default:
                    return ModStrings.UI.SPEED_SRC_AUTOPILOT.text;
            }
        }

        private void RefreshLayout()
        {
            for (int i = 0; i < wrapHelpers.Count; i++)
            {
                if (wrapHelpers[i] != null)
                    wrapHelpers[i].RefreshNow();
            }

            MiningUiHelpers.RebuildSideScreenHierarchy(panelRoot, transform);
        }
    }
}
