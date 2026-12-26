using System.Collections.Generic;
using System.Globalization;
using System.Text;
using OniRocketMiningTimerMod.Adapters;
using OniRocketMiningTimerMod.Engine;
using OniRocketMiningTimerMod.Models;
using PeterHan.PLib.UI;
using UnityEngine;

namespace OniRocketMiningTimerMod.UI
{
    /// <summary>
    /// 星图太空矿带详情侧边栏：紧凑展示满储恢复时间、当前回满时间、恢复速率、储量与物态占比，支持一键折叠。
    /// </summary>
    public sealed class SpacePoiRecoverySideScreen : SideScreenContent
    {
        private static bool bodyExpanded = true;

        private HarvestablePOIClusterGridEntity targetPoi;
        private GameObject panelRoot;
        private GameObject bodyGo;
        private LocText togglePanelLabel;
        private GameObject metricsContainer;
        private GameObject noRechargeHintGo;

        private MiningUiHelpers.MetricRowRefs fullRechargeRow;
        private MiningUiHelpers.MetricRowRefs remainingRechargeRow;
        private MiningUiHelpers.MetricRowRefs rechargeRateRow;
        private MiningUiHelpers.MetricRowRefs capacityRow;
        private LocText stateRatioLabel;

        private readonly List<WrapLabelHelper> wrapHelpers = new List<WrapLabelHelper>();
        private float nextRefreshTime;

        protected override void OnPrefabInit()
        {
            base.OnPrefabInit();
            titleKey = ModStrings.UI.POI_PANEL_TITLE.text;
            MiningUiHelpers.ConfigureSideScreenRoot(gameObject);
            ContentContainer = gameObject;
        }

        public override string GetTitle()
        {
            return ModStrings.UI.POI_PANEL_TITLE.text;
        }

        public override int GetSideScreenSortOrder()
        {
            return 20;
        }

        public override bool IsValidForTarget(GameObject target)
        {
            if (!DlcManager.IsExpansion1Active())
                return false;

            return RocketTargetResolver.ResolveSpacePoi(target) != null;
        }

        public override void SetTarget(GameObject target)
        {
            targetPoi = RocketTargetResolver.ResolveSpacePoi(target);
            if (targetPoi == null)
                return;

            EnsureUiBuilt();
            RefreshDisplay();
            nextRefreshTime = Time.unscaledTime + ModOptions.Current.GetClampedRefreshIntervalSeconds();
        }

        public override void ClearTarget()
        {
            targetPoi = null;
            base.ClearTarget();
        }

        private void Update()
        {
            if (targetPoi == null || !gameObject.activeInHierarchy)
                return;

            if (Time.unscaledTime >= nextRefreshTime)
            {
                RefreshDisplay();
                nextRefreshTime = Time.unscaledTime + ModOptions.Current.GetClampedRefreshIntervalSeconds();
            }
        }

        private void OnTogglePanelClicked()
        {
            bodyExpanded = !bodyExpanded;
            ApplyBodyExpandedState();
            RefreshLayout();
        }

        private void ApplyBodyExpandedState()
        {
            if (bodyGo != null)
                bodyGo.SetActive(bodyExpanded);

            if (togglePanelLabel != null)
            {
                togglePanelLabel.text = bodyExpanded
                    ? ModStrings.UI.TOGGLE_PANEL_COLLAPSE.text
                    : ModStrings.UI.TOGGLE_PANEL_EXPAND.text;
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

            var card = new PPanel("SpacePoiRecoveryCard")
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

            // 原生紫红标题栏 + 收起/展开按钮
            card.AddChild(MiningUiHelpers.CreateCollapsibleHeader(
                "SpacePoiHeader",
                ModStrings.UI.POI_PANEL_TITLE.text,
                bodyExpanded ? ModStrings.UI.TOGGLE_PANEL_COLLAPSE.text : ModStrings.UI.TOGGLE_PANEL_EXPAND.text,
                OnTogglePanelClicked,
                lt => togglePanelLabel = lt));

            // 紧凑正文区
            var body = new PPanel("SpacePoiBody")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                FlexSize = Vector2.right
            };
            body.AddOnRealize(go =>
            {
                MiningUiHelpers.ConfigureVerticalContainer(go, 2f, new RectOffset(6, 6, 4, 5));
                bodyGo = go;
                go.SetActive(bodyExpanded);
            });

            // 不可再生矿带提示
            body.AddChild(MiningUiHelpers.CreateWrapText(
                "NoRechargeHint",
                $"<color=#B45309>{ModStrings.UI.POI_NO_RECHARGE_HINT.text}</color>",
                11f,
                wrapHelpers,
                (go, _, __) =>
                {
                    noRechargeHintGo = go;
                    go.SetActive(false);
                }));

            // 指标区
            var metrics = new PPanel("PoiMetricsContainer")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                FlexSize = Vector2.right
            };
            metrics.AddOnRealize(go =>
            {
                MiningUiHelpers.ConfigureVerticalContainer(go, 2f);
                metricsContainer = go;
            });

            metrics.AddChild(MiningUiHelpers.CreateMetricRow(
                "FullRechargeRow",
                ModStrings.UI.POI_FULL_RECHARGE_LABEL.text,
                11.5f,
                out fullRechargeRow,
                boldValue: true,
                rowHeight: 17f));

            metrics.AddChild(MiningUiHelpers.CreateMetricRow(
                "RemainingRechargeRow",
                ModStrings.UI.POI_REMAINING_RECHARGE_LABEL.text,
                11.5f,
                out remainingRechargeRow,
                boldValue: true,
                rowHeight: 17f));

            metrics.AddChild(MiningUiHelpers.CreateMetricRow(
                "RechargeRateRow",
                ModStrings.UI.POI_RECHARGE_RATE_LABEL.text,
                11.5f,
                out rechargeRateRow,
                boldValue: true,
                rowHeight: 17f));

            metrics.AddChild(MiningUiHelpers.CreateMetricRow(
                "CapacityRow",
                ModStrings.UI.POI_CAPACITY_LABEL.text,
                11f,
                out capacityRow,
                boldValue: false,
                rowHeight: 17f));

            metrics.AddChild(MiningUiHelpers.CreateDivider("PoiStateDivider"));

            metrics.AddChild(MiningUiHelpers.CreateWrapText(
                "StateRatioLabel",
                string.Empty,
                10.5f,
                wrapHelpers,
                (_, lt, __) => stateRatioLabel = lt));

            body.AddChild(metrics);
            card.AddChild(body);

            panelRoot = card.Build();
            Transform container = ContentContainer != null ? ContentContainer.transform : transform;
            panelRoot.transform.SetParent(container, false);
            panelRoot.transform.localScale = Vector3.one;

            ApplyBodyExpandedState();
        }

        private void RefreshDisplay()
        {
            if (targetPoi == null || panelRoot == null)
                return;

            PoiMiningSnapshot snapshot = SpacePoiDataExtractor.Extract(targetPoi);
            PoiRecoveryResult res = RocketMiningCalculator.CalculatePoiRecovery(snapshot);

            if (!res.IsValid)
            {
                if (metricsContainer != null) metricsContainer.SetActive(false);
                if (noRechargeHintGo != null) noRechargeHintGo.SetActive(true);
                RefreshLayout();
                return;
            }

            if (metricsContainer != null) metricsContainer.SetActive(true);
            if (noRechargeHintGo != null) noRechargeHintGo.SetActive(false);

            string cycUnit = ModStrings.UI.UNIT_CYCLES.text;
            string cycShort = ModStrings.UI.UNIT_CYCLE_SHORT.text;
            string secShort = ModStrings.UI.UNIT_SEC_SHORT.text;

            if (fullRechargeRow != null)
            {
                fullRechargeRow.SetValue(
                    $"<color=#0F4C81>{RocketMiningCalculator.FormatCycles(res.FullRechargeCycles, cycUnit)}</color>");
            }

            if (remainingRechargeRow != null)
            {
                remainingRechargeRow.SetValue(res.IsFull
                    ? $"<color=#15803D>{ModStrings.UI.POI_REMAINING_FULL.text}</color>"
                    : $"<color=#B45309>{RocketMiningCalculator.FormatCycles(res.RemainingToFullCycles, cycUnit)}</color>");
                string remTip = res.IsFull
                    ? string.Empty
                    : string.Format(
                        ModStrings.UI.POI_REMAINING_RECHARGE_TOOLTIP_FMT.text,
                        RocketMiningCalculator.FormatCycles(res.RemainingToFullCycles),
                        res.RemainingToFullNewDayCycles);
                MiningUiHelpers.SetToolTipText(remainingRechargeRow.ToolTip, remTip);
            }

            if (rechargeRateRow != null)
            {
                string perCycleText = RocketMiningCalculator.FormatRateKg(res.RechargeRateKgPerCycle, cycShort);
                string perSecText = $"{res.RechargeRateKgPerSecond.ToString("0.##", CultureInfo.InvariantCulture)} kg/{secShort}";
                rechargeRateRow.SetValue($"<color=#1E293B>{perCycleText}</color>");
                MiningUiHelpers.SetToolTipText(rechargeRateRow.ToolTip, $"{perCycleText}  ({perSecText})");
            }

            if (capacityRow != null)
            {
                string curStr = RocketMiningCalculator.FormatMassKgOrTons(res.CurrentCapacityKg);
                string maxStr = RocketMiningCalculator.FormatMassKgOrTons(res.MaxCapacityKg);
                capacityRow.SetValue($"{curStr} / {maxStr}");
                if (res.HexCellLiberatedMassKg > 1f)
                {
                    string libStr = RocketMiningCalculator.FormatMassKgOrTons(res.HexCellLiberatedMassKg);
                    MiningUiHelpers.SetToolTipText(
                        capacityRow.ToolTip,
                        string.Format(ModStrings.UI.POI_CAPACITY_LIBERATED_TIP_FMT.text, curStr, maxStr, libStr));
                }
                else
                {
                    MiningUiHelpers.SetToolTipText(capacityRow.ToolTip, string.Empty);
                }
            }

            if (stateRatioLabel != null)
            {
                string stateText = BuildStateSummaryText(res);
                if (res.HexCellLiberatedMassKg > 1f)
                {
                    string libShort = string.Format(
                        ModStrings.UI.POI_LIBERATED_SHORT_FMT.text,
                        RocketMiningCalculator.FormatMassKgOrTons(res.HexCellLiberatedMassKg));
                    stateText += $"  <color=#0F4C81>· {libShort}</color>";
                }
                stateRatioLabel.text = stateText;
            }

            RefreshLayout();
        }

        private static string BuildStateSummaryText(PoiRecoveryResult res)
        {
            var sb = new StringBuilder();
            sb.Append($"<color=#475569>{ModStrings.UI.POI_STATE_RATIO_LABEL.text}: ");

            var parts = new List<string>(3);
            if (res.SolidFraction > 0.001f)
                parts.Add($"{ModStrings.UI.STATE_SOLID.text} {(res.SolidFraction * 100f).ToString("0.#", CultureInfo.InvariantCulture)}%");
            if (res.LiquidFraction > 0.001f)
                parts.Add($"{ModStrings.UI.STATE_LIQUID.text} {(res.LiquidFraction * 100f).ToString("0.#", CultureInfo.InvariantCulture)}%");
            if (res.GasFraction > 0.001f)
                parts.Add($"{ModStrings.UI.STATE_GAS.text} {(res.GasFraction * 100f).ToString("0.#", CultureInfo.InvariantCulture)}%");

            sb.Append(parts.Count > 0 ? string.Join(" · ", parts) : "--");
            sb.Append("</color>");
            return sb.ToString();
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
