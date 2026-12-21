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
    /// 星图太空矿带详情侧边栏（严格按 2B 需求：仅展示矿带自身恢复速率、满储恢复时间、当前回满时间与物态占比）。
    /// </summary>
    public sealed class SpacePoiRecoverySideScreen : SideScreenContent
    {
        private HarvestablePOIClusterGridEntity targetPoi;
        private GameObject panelRoot;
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

        private void EnsureUiBuilt()
        {
            if (panelRoot != null)
                return;

            var card = new PPanel("SpacePoiRecoveryCard")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 5,
                Margin = new RectOffset(8, 8, 8, 8),
                BackColor = MiningUiHelpers.CardBgColor,
                FlexSize = Vector2.right
            };

            // 不可再生矿带提示
            card.AddChild(MiningUiHelpers.CreateWrapText(
                "NoRechargeHint",
                $"<color=#B45309>{ModStrings.UI.POI_NO_RECHARGE_HINT.text}</color>",
                11.5f,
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
                Spacing = 4,
                FlexSize = Vector2.right
            };
            metrics.AddOnRealize(go => metricsContainer = go);

            metrics.AddChild(MiningUiHelpers.CreateMetricRow(
                "FullRechargeRow",
                ModStrings.UI.POI_FULL_RECHARGE_LABEL.text,
                12f,
                out fullRechargeRow,
                boldValue: true));

            metrics.AddChild(MiningUiHelpers.CreateMetricRow(
                "RemainingRechargeRow",
                ModStrings.UI.POI_REMAINING_RECHARGE_LABEL.text,
                12f,
                out remainingRechargeRow,
                boldValue: true));

            metrics.AddChild(MiningUiHelpers.CreateMetricRow(
                "RechargeRateRow",
                ModStrings.UI.POI_RECHARGE_RATE_LABEL.text,
                12f,
                out rechargeRateRow,
                boldValue: true));

            metrics.AddChild(MiningUiHelpers.CreateMetricRow(
                "CapacityRow",
                ModStrings.UI.POI_CAPACITY_LABEL.text,
                11.5f,
                out capacityRow,
                boldValue: false));

            metrics.AddChild(MiningUiHelpers.CreateDivider("PoiStateDivider"));

            metrics.AddChild(MiningUiHelpers.CreateWrapText(
                "StateRatioLabel",
                string.Empty,
                11f,
                wrapHelpers,
                (_, lt, __) => stateRatioLabel = lt));

            card.AddChild(metrics);

            panelRoot = card.Build();
            panelRoot.transform.SetParent(ContentContainer.transform, false);
            panelRoot.transform.localScale = Vector3.one;

            var le = panelRoot.AddOrGet<LayoutElement>();
            le.minWidth = 0f;
            le.preferredWidth = -1f;
            le.flexibleWidth = 1f;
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

            if (fullRechargeRow?.ValueText != null)
            {
                fullRechargeRow.ValueText.text =
                    $"<color=#0F4C81>{RocketMiningCalculator.FormatCycles(res.FullRechargeCycles, cycUnit)}</color>";
            }

            if (remainingRechargeRow?.ValueText != null)
            {
                remainingRechargeRow.ValueText.text = res.IsFull
                    ? $"<color=#15803D>{ModStrings.UI.POI_REMAINING_FULL.text}</color>"
                    : $"<color=#B45309>{RocketMiningCalculator.FormatCycles(res.RemainingToFullCycles, cycUnit)}</color>";
                string remTip = res.IsFull
                    ? string.Empty
                    : string.Format(
                        ModStrings.UI.POI_REMAINING_RECHARGE_TOOLTIP_FMT.text,
                        RocketMiningCalculator.FormatCycles(res.RemainingToFullCycles),
                        res.RemainingToFullNewDayCycles);
                MiningUiHelpers.SetToolTipText(remainingRechargeRow.ToolTip, remTip);
            }

            if (rechargeRateRow?.ValueText != null)
            {
                string perCycleText = RocketMiningCalculator.FormatRateKg(res.RechargeRateKgPerCycle, cycShort);
                string perSecText = $"{res.RechargeRateKgPerSecond.ToString("0.##", CultureInfo.InvariantCulture)} kg/{secShort}";
                rechargeRateRow.ValueText.text = $"<color=#1E293B>{perCycleText}</color>";
                MiningUiHelpers.SetToolTipText(rechargeRateRow.ToolTip, $"{perCycleText}  ({perSecText})");
            }

            if (capacityRow?.ValueText != null)
            {
                capacityRow.ValueText.text =
                    $"{RocketMiningCalculator.FormatMassKgOrTons(res.CurrentCapacityKg)} / {RocketMiningCalculator.FormatMassKgOrTons(res.MaxCapacityKg)}";
            }

            if (stateRatioLabel != null)
            {
                stateRatioLabel.text = BuildStateSummaryText(res);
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

            if (panelRoot != null && panelRoot.transform is RectTransform rt)
                LayoutRebuilder.ForceRebuildLayoutImmediate(rt);
        }
    }
}
