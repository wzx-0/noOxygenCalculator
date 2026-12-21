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
    /// 展示语雀公式四项核心时间（推荐设计间隔 Zc、矿带恢复时间 C、挖矿滞留时间 Rc、火箭往返时间 Wc），
    /// 以及时间传感器/信号计数器推荐值（3A）与单次开采上限/周期均摊产出速率（3B）。
    /// </summary>
    public sealed class RocketMiningTimerSideScreen : SideScreenContent
    {
        private Clustercraft targetCraft;
        private GameObject panelRoot;

        // 空状态 / 异常提示区
        private GameObject statusHintBoxGo;
        private LocText statusHintLabel;
        private LocText hardwareSummaryLabel;
        private LocText cargoSummaryLabel;

        // 正常完整规划区
        private GameObject fullPlanContainerGo;
        private LocText targetHeaderLabel;
        private LocText speedHeaderLabel;

        // 主高亮卡：推荐设计间隔时间 Zc
        private GameObject heroCardGo;
        private ToolTip heroCardToolTip;
        private LocText heroValueLabel;
        private GameObject marginClampNoteGo;
        private LocText marginClampNoteLabel;

        // 其余三项核心时间
        private MiningUiHelpers.MetricRowRefs poiRecoveryRow;
        private MiningUiHelpers.MetricRowRefs residenceRow;
        private MiningUiHelpers.MetricRowRefs roundTripRow;

        // 3A 传感器推荐区
        private LocText sensorMainLabel;
        private ToolTip sensorToolTip;
        private GameObject sensorWarnGo;
        private LocText sensorWarnLabel;

        // 3B 单次开采与均摊产出区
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

        private void EnsureUiBuilt()
        {
            if (panelRoot != null)
                return;

            var card = new PPanel("RocketMiningTimerCard")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 5,
                Margin = new RectOffset(8, 8, 8, 8),
                BackColor = MiningUiHelpers.CardBgColor,
                FlexSize = Vector2.right
            };

            // 1. 状态提示区（未设矿带目标 / 缺少匹配货舱 / 航速为 0 时展示）
            var statusBox = new PPanel("StatusHintBox")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 4,
                FlexSize = Vector2.right
            };
            statusBox.AddOnRealize(go =>
            {
                statusHintBoxGo = go;
                go.SetActive(false);
            });

            statusBox.AddChild(MiningUiHelpers.CreateWrapText(
                "StatusHintLabel",
                string.Empty,
                11.5f,
                wrapHelpers,
                (_, lt, __) => statusHintLabel = lt));

            statusBox.AddChild(MiningUiHelpers.CreateWrapText(
                "HardwareSummaryLabel",
                string.Empty,
                11f,
                wrapHelpers,
                (_, lt, __) => hardwareSummaryLabel = lt));

            statusBox.AddChild(MiningUiHelpers.CreateWrapText(
                "CargoSummaryLabel",
                string.Empty,
                11f,
                wrapHelpers,
                (_, lt, __) => cargoSummaryLabel = lt));

            card.AddChild(statusBox);

            // 2. 完整计算规划区
            var fullPlan = new PPanel("FullPlanContainer")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 5,
                FlexSize = Vector2.right
            };
            fullPlan.AddOnRealize(go => fullPlanContainerGo = go);

            // 2.1 目标矿带与航速概览
            fullPlan.AddChild(MiningUiHelpers.CreateWrapText(
                "TargetHeaderLabel",
                string.Empty,
                11.5f,
                wrapHelpers,
                (_, lt, __) => targetHeaderLabel = lt,
                FontStyles.Bold));

            fullPlan.AddChild(MiningUiHelpers.CreateWrapText(
                "SpeedHeaderLabel",
                string.Empty,
                11f,
                wrapHelpers,
                (_, lt, __) => speedHeaderLabel = lt));

            // 2.2 高亮主卡：推荐设计间隔时间 Zc
            var heroCard = new PPanel("RecommendedIntervalCard")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 3,
                Margin = new RectOffset(8, 8, 6, 6),
                BackColor = MiningUiHelpers.HeroBgColor,
                FlexSize = Vector2.right
            };
            heroCard.AddOnRealize(go =>
            {
                heroCardGo = go;
                heroCardToolTip = go.AddOrGet<ToolTip>();
            });

            var heroRow = new PPanel("HeroIntervalRow")
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                Spacing = 6,
                FlexSize = Vector2.right
            };
            var heroTitle = new PLabel("HeroIntervalTitle")
            {
                Text = ModStrings.UI.RECOMMENDED_INTERVAL_LABEL.text,
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleLeft,
                FlexSize = Vector2.right
            };
            heroTitle.AddOnRealize(go =>
            {
                MiningUiHelpers.ConfigureSingleLineLabel(
                    go.GetComponentInChildren<LocText>(true),
                    12f,
                    FontStyles.Bold,
                    TextAlignmentOptions.MidlineLeft);
            });
            heroRow.AddChild(heroTitle);

            var heroVal = new PLabel("HeroIntervalValue")
            {
                Text = "--",
                TextStyle = PUITuning.Fonts.TextDarkStyle,
                TextAlignment = TextAnchor.MiddleRight
            };
            heroVal.AddOnRealize(go =>
            {
                heroValueLabel = go.GetComponentInChildren<LocText>(true);
                MiningUiHelpers.ConfigureSingleLineLabel(
                    heroValueLabel,
                    14f,
                    FontStyles.Bold,
                    TextAlignmentOptions.MidlineRight);
                var le = go.AddOrGet<LayoutElement>();
                le.minWidth = 72f;
                le.flexibleWidth = 0f;
            });
            heroRow.AddChild(heroVal);
            heroCard.AddChild(heroRow);

            heroCard.AddChild(MiningUiHelpers.CreateWrapText(
                "MarginClampNote",
                string.Empty,
                10.5f,
                wrapHelpers,
                (go, lt, __) =>
                {
                    marginClampNoteGo = go;
                    marginClampNoteLabel = lt;
                    go.SetActive(false);
                }));

            fullPlan.AddChild(heroCard);

            // 2.3 核心时间三项拆解：C / Rc / Wc
            fullPlan.AddChild(MiningUiHelpers.CreateMetricRow(
                "PoiRecoveryRow",
                ModStrings.UI.POI_RECOVERY_TIME_LABEL.text,
                12f,
                out poiRecoveryRow,
                boldValue: true));

            fullPlan.AddChild(MiningUiHelpers.CreateMetricRow(
                "ResidenceRow",
                ModStrings.UI.RESIDENCE_TIME_LABEL.text,
                12f,
                out residenceRow,
                boldValue: true));

            fullPlan.AddChild(MiningUiHelpers.CreateMetricRow(
                "RoundTripRow",
                ModStrings.UI.ROUND_TRIP_TIME_LABEL.text,
                12f,
                out roundTripRow,
                boldValue: true));

            // 2.4 3A：自动化时间传感器与信号计数器推荐值
            fullPlan.AddChild(MiningUiHelpers.CreateDivider("SensorDivider"));
            fullPlan.AddChild(MiningUiHelpers.CreateSectionHeader("SensorHeader", ModStrings.UI.SENSOR_SECTION_TITLE.text));

            fullPlan.AddChild(MiningUiHelpers.CreateWrapText(
                "SensorMainLabel",
                string.Empty,
                11.5f,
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
                10.5f,
                wrapHelpers,
                (go, lt, __) =>
                {
                    sensorWarnGo = go;
                    sensorWarnLabel = lt;
                    go.SetActive(false);
                }));

            // 2.5 3B：单次开采上限与周期均摊产出速率
            fullPlan.AddChild(MiningUiHelpers.CreateDivider("YieldDivider"));
            fullPlan.AddChild(MiningUiHelpers.CreateSectionHeader("YieldHeader", ModStrings.UI.YIELD_SECTION_TITLE.text));

            fullPlan.AddChild(MiningUiHelpers.CreateMetricRow(
                "PerTripYieldRow",
                ModStrings.UI.PER_TRIP_YIELD_LABEL.text,
                11.5f,
                out perTripYieldRow,
                boldValue: true));

            fullPlan.AddChild(MiningUiHelpers.CreateMetricRow(
                "LoopCycleRow",
                ModStrings.UI.LOOP_CYCLE_LABEL.text,
                11.5f,
                out loopCycleRow,
                boldValue: false));

            fullPlan.AddChild(MiningUiHelpers.CreateMetricRow(
                "AvgYieldRow",
                ModStrings.UI.AVG_YIELD_RATE_LABEL.text,
                12f,
                out avgYieldRow,
                boldValue: true));

            fullPlan.AddChild(MiningUiHelpers.CreateWrapText(
                "ExtraNoteLabel",
                string.Empty,
                10.5f,
                wrapHelpers,
                (go, lt, __) =>
                {
                    extraNoteGo = go;
                    extraNoteLabel = lt;
                    go.SetActive(false);
                }));

            card.AddChild(fullPlan);

            panelRoot = card.Build();
            panelRoot.transform.SetParent(ContentContainer.transform, false);
            panelRoot.transform.localScale = Vector3.one;

            var rootLe = panelRoot.AddOrGet<LayoutElement>();
            rootLe.minWidth = 0f;
            rootLe.preferredWidth = -1f;
            rootLe.flexibleWidth = 1f;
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

            string cycUnit = ModStrings.UI.UNIT_CYCLES.text;
            string cycShort = ModStrings.UI.UNIT_CYCLE_SHORT.text;
            string speedSourceText = FormatSpeedSource(plan.SpeedSource, plan.PilotSkillLevel);
            string effSpeedText = $"{plan.EffectiveSpeedHexPerCycle.ToString("0.##", CultureInfo.InvariantCulture)} {ModStrings.UI.UNIT_HEX_PER_CYCLE.text}";

            if (targetHeaderLabel != null)
            {
                targetHeaderLabel.text = string.Format(
                    ModStrings.UI.ROCKET_TARGET_FMT.text,
                    plan.TargetPoiName,
                    plan.RoundTripHexes);
            }

            if (speedHeaderLabel != null)
            {
                speedHeaderLabel.text = $"<color=#475569>{string.Format(ModStrings.UI.ROCKET_SPEED_FMT.text, effSpeedText, speedSourceText)}</color>";
            }

            // 1. 推荐设计间隔时间 Zc
            if (heroValueLabel != null)
            {
                string colorHex = plan.ClampedBySafetyMargin ? "#B45309" : "#0F4C81";
                heroValueLabel.text = $"<color={colorHex}>{RocketMiningCalculator.FormatCycles(plan.RecommendedIntervalCycles, cycUnit)}</color>";
            }

            if (heroCardToolTip != null)
            {
                string zcTip = string.Format(
                    ModStrings.UI.RECOMMENDED_INTERVAL_TOOLTIP_FMT.text,
                    RocketMiningCalculator.FormatCycles(plan.PoiRecoveryTimeCycles),
                    RocketMiningCalculator.FormatCycles(plan.MiningResidenceTimeCycles),
                    RocketMiningCalculator.FormatCycles(plan.RoundTripTimeCycles),
                    RocketMiningCalculator.FormatCycles(plan.RawIntervalCycles),
                    RocketMiningCalculator.FormatCycles(plan.GroundPrepMarginCycles));
                MiningUiHelpers.SetToolTipText(heroCardToolTip, zcTip);
            }

            if (marginClampNoteGo != null && marginClampNoteLabel != null)
            {
                marginClampNoteGo.SetActive(plan.ClampedBySafetyMargin);
                if (plan.ClampedBySafetyMargin)
                {
                    marginClampNoteLabel.text = $"<color=#B45309>{string.Format(ModStrings.UI.MARGIN_CLAMP_NOTE_FMT.text, RocketMiningCalculator.FormatCycles(plan.GroundPrepMarginCycles, cycUnit))}</color>";
                }
            }

            // 2. 矿带恢复时间 C
            if (poiRecoveryRow?.ValueText != null)
            {
                poiRecoveryRow.ValueText.text = RocketMiningCalculator.FormatCycles(plan.PoiRecoveryTimeCycles, cycUnit);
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
            if (residenceRow?.ValueText != null)
            {
                residenceRow.ValueText.text = RocketMiningCalculator.FormatCycles(plan.MiningResidenceTimeCycles, cycUnit);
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
            if (roundTripRow?.ValueText != null)
            {
                roundTripRow.ValueText.text = RocketMiningCalculator.FormatCycles(plan.RoundTripTimeCycles, cycUnit);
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
                hardwareSummaryLabel.text = $"<color=#334155>{string.Format(ModStrings.UI.ROCKET_HARDWARE_SUMMARY_FMT.text, plan.DrillconeCount, RocketMiningCalculator.FormatMassKgOrTons(plan.DiamondCapacityYieldKg), effSpeedText)}</color>";
            }

            if (cargoSummaryLabel != null)
            {
                cargoSummaryLabel.text = $"<color=#475569>{string.Format(ModStrings.UI.ROCKET_CARGO_SUMMARY_FMT.text, RocketMiningCalculator.FormatMassKgOrTons(plan.SolidCargoCapacityKg), RocketMiningCalculator.FormatMassKgOrTons(plan.LiquidCargoCapacityKg), RocketMiningCalculator.FormatMassKgOrTons(plan.GasCargoCapacityKg))}</color>";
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
                    sensorMainLabel.text = $"<color=#1E293B>{string.Format(ModStrings.UI.SENSOR_COUNTER_FMT.text, RocketMiningCalculator.FormatCycles(sensor.RedCycles, cycShort), sensor.EffectiveCounterCount)}</color>";
                }
                else
                {
                    sensorMainLabel.text = $"<color=#1E293B>{string.Format(ModStrings.UI.SENSOR_SINGLE_FMT.text, RocketMiningCalculator.FormatCycles(sensor.RedCycles, cycShort), RocketMiningCalculator.FormatCycles(sensor.GreenCycles, cycShort))}</color>";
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
                    sensorWarnLabel.text = $"<color=#C2410C>{string.Format(ModStrings.UI.SENSOR_LIMIT_WARN_FMT.text, sensor.SuggestedMinCounterCount)}</color>";
                }
            }
        }

        private void RenderYieldSection(RocketMiningPlanResult plan)
        {
            string cycUnit = ModStrings.UI.UNIT_CYCLES.text;
            string cycShort = ModStrings.UI.UNIT_CYCLE_SHORT.text;

            if (perTripYieldRow?.ValueText != null)
            {
                bool differs = Mathf.Abs(plan.TripNetHarvestMassKg - plan.TripMinedMassKg) > 1f;
                perTripYieldRow.ValueText.text = differs
                    ? string.Format(
                        ModStrings.UI.PER_TRIP_NET_FMT.text,
                        RocketMiningCalculator.FormatMassKgOrTons(plan.TripNetHarvestMassKg),
                        RocketMiningCalculator.FormatMassKgOrTons(plan.TripMinedMassKg))
                    : RocketMiningCalculator.FormatMassKgOrTons(plan.TripNetHarvestMassKg);
            }

            if (loopCycleRow?.ValueText != null)
            {
                loopCycleRow.ValueText.text = RocketMiningCalculator.FormatCycles(plan.TotalLoopCycles, cycUnit);
            }

            string elementTip = BuildElementYieldTooltip(plan, cycShort);

            if (avgYieldRow?.ValueText != null)
            {
                avgYieldRow.ValueText.text =
                    $"<color=#15803D>{RocketMiningCalculator.FormatRateKg(plan.AvgNetYieldKgPerCycle, cycShort)}</color>";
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

            if (panelRoot != null && panelRoot.transform is RectTransform rt)
                LayoutRebuilder.ForceRebuildLayoutImmediate(rt);
        }
    }
}
