using System;
using System.Globalization;
using OniModulePlannerMod.Models;
using PeterHan.PLib.UI;
using UnityEngine;

namespace OniModulePlannerMod.UI
{
    public static class GeyserEditDialog
    {
        public static void Show(
            GameObject parent,
            GeyserInstance geyser,
            GeyserSpec spec,
            System.Action onSaved)
        {
            if (geyser == null)
                return;

            string labelStr = geyser.CustomLabel ?? "";
            string rateStr = geyser.EruptionRateGs.ToString("0.##", CultureInfo.InvariantCulture);
            string durStr = geyser.EruptionDurationSec.ToString("0.##", CultureInfo.InvariantCulture);
            string perStr = geyser.EruptionPeriodSec.ToString("0.##", CultureInfo.InvariantCulture);
            string actStr = geyser.ActiveCycles.ToString("0.##", CultureInfo.InvariantCulture);
            string totStr = geyser.TotalPeriodCycles.ToString("0.##", CultureInfo.InvariantCulture);

            bool hasDrill = spec?.TwoStageDrill != null;
            string drillOutStr = (geyser.DrillOutputKgPerCycle ?? spec?.TwoStageDrill?.DefaultDrillOutputKgPerCycle ?? 0)
                .ToString("0.##", CultureInfo.InvariantCulture);
            string drillInStr = (geyser.DrillInputKgPerCycle ?? spec?.TwoStageDrill?.DefaultDrillInputKgPerCycle ?? 0)
                .ToString("0.##", CultureInfo.InvariantCulture);

            var dialog = new PDialog("GeyserEditDialog")
            {
                Title = $"编辑间歇泉参数 - {(string.IsNullOrWhiteSpace(geyser.CustomLabel) ? (spec?.Name ?? geyser.GeyserId) : geyser.CustomLabel)}",
                Size = new Vector2(480f, hasDrill ? 460f : 370f),
                SortKey = 35f,
                DialogBackColor = new Color(0.09f, 0.12f, 0.17f, 0.98f),
                DialogClosed = option =>
                {
                    if (option == "reset" && spec != null)
                    {
                        geyser.EruptionRateGs = spec.DefaultEruptionRateGs;
                        geyser.EruptionDurationSec = spec.DefaultEruptionDurationSec;
                        geyser.EruptionPeriodSec = spec.DefaultEruptionPeriodSec;
                        geyser.ActiveCycles = spec.DefaultActiveCycles;
                        geyser.TotalPeriodCycles = spec.DefaultTotalPeriodCycles;
                        geyser.GeotunerCount = 0;
                        if (hasDrill)
                        {
                            geyser.DrillOutputKgPerCycle = spec.TwoStageDrill.DefaultDrillOutputKgPerCycle;
                            geyser.DrillInputKgPerCycle = spec.TwoStageDrill.DefaultDrillInputKgPerCycle;
                        }
                        onSaved?.Invoke();
                        return;
                    }
                    if (option != "ok")
                        return;

                    geyser.CustomLabel = string.IsNullOrWhiteSpace(labelStr) ? (spec?.Name ?? geyser.GeyserId) : labelStr.Trim();
                    if (TryParseNonNeg(rateStr, out double r)) geyser.EruptionRateGs = Math.Min(2400000.0, r);
                    if (TryParseNonNeg(durStr, out double d)) geyser.EruptionDurationSec = Math.Min(10000.0, d);
                    if (TryParsePositive(perStr, out double p)) geyser.EruptionPeriodSec = Math.Min(40000.0, p);
                    if (TryParseNonNeg(actStr, out double a)) geyser.ActiveCycles = Math.Min(1000.0, a);
                    if (TryParsePositive(totStr, out double t)) geyser.TotalPeriodCycles = Math.Min(1000.0, t);
                    if (hasDrill)
                    {
                        if (TryParseNonNeg(drillOutStr, out double dOut)) geyser.DrillOutputKgPerCycle = dOut;
                        if (TryParseNonNeg(drillInStr, out double dIn)) geyser.DrillInputKgPerCycle = dIn;
                    }
                    onSaved?.Invoke();
                }
            };

            dialog.Body.Spacing = 8;
            dialog.Body.Margin = new RectOffset(12, 12, 10, 10);

            var labelRow = new PPanel("Row_CustomLabel")
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                Spacing = 8,
                FlexSize = Vector2.right
            };
            labelRow.AddChild(new PLabel("Lbl") { Text = "自定义备注名：", TextAlignment = TextAnchor.MiddleLeft, TextStyle = PUITuning.Fonts.TextLightStyle, FlexSize = Vector2.right });
            labelRow.AddChild(PlannerUiKit.CreateDarkInput("Val", labelStr, 180, (_, txt) => labelStr = txt ?? ""));
            dialog.Body.AddChild(labelRow);

            AddNumberField(dialog.Body, "喷发期瞬时速率 (g/s)：", rateStr, v => rateStr = v);
            AddNumberField(dialog.Body, "单次喷发时长 (秒)：", durStr, v => durStr = v);
            AddNumberField(dialog.Body, "喷发总周期 (秒)：", perStr, v => perStr = v);
            AddNumberField(dialog.Body, "活跃期 (周期)：", actStr, v => actStr = v);
            AddNumberField(dialog.Body, "活跃+休眠总周期 (周期)：", totStr, v => totStr = v);

            if (hasDrill)
            {
                AddNumberField(dialog.Body, "钻井产出 (kg/周期)：", drillOutStr, v => drillOutStr = v);
                AddNumberField(dialog.Body, "钻井消耗 (kg/周期)：", drillInStr, v => drillInStr = v);
            }

            dialog.AddButton("ok", "保存", "保存修改后的间歇泉参数", PUITuning.Colors.ButtonBlueStyle);
            dialog.AddButton("reset", "恢复 Wiki 默认", "重置为 Wiki 标准均值参数");
            dialog.AddButton("cancel", "取消", "放弃修改");

            var dialogGo = dialog.Build();
            if (parent != null)
                dialogGo.transform.SetParent(parent.transform, false);
            PlannerUiKit.AttachDialogAutoFit(dialogGo);
            var screen = dialogGo.GetComponent<KScreen>();
            screen?.Activate();
        }

        private static void AddNumberField(PPanel body, string label, string initialValue, Action<string> onChanged)
        {
            var row = new PPanel($"Row_{label}")
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                Spacing = 8,
                FlexSize = Vector2.right
            };
            row.AddChild(new PLabel("Lbl")
            {
                Text = label,
                TextAlignment = TextAnchor.MiddleLeft,
                TextStyle = PUITuning.Fonts.TextLightStyle,
                FlexSize = Vector2.right
            });
            row.AddChild(PlannerUiKit.CreateDarkInput("Val", initialValue, 120, (_, txt) => onChanged?.Invoke(txt ?? ""), PTextField.FieldType.Float));
            body.AddChild(row);
        }

        private static bool TryParseNonNeg(string s, out double val)
        {
            if (double.TryParse((s ?? "").Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out val) && !double.IsNaN(val) && !double.IsInfinity(val) && val >= 0)
                return true;
            val = 0;
            return false;
        }

        private static bool TryParsePositive(string s, out double val)
        {
            if (TryParseNonNeg(s, out val) && val > 0)
                return true;
            val = 1;
            return false;
        }
    }
}
