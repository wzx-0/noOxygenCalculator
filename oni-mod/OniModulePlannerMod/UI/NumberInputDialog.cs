using System;
using System.Globalization;
using PeterHan.PLib.UI;
using UnityEngine;

namespace OniModulePlannerMod.UI
{
    public static class NumberInputDialog
    {
        public static void Show(
            GameObject parent,
            string title,
            string label,
            double currentValue,
            double minValue,
            double maxValue,
            Action<double> onConfirm)
        {
            string valStr = currentValue.ToString("0.##", CultureInfo.InvariantCulture);
            var dialog = new PDialog("NumberInputDialog")
            {
                Title = title,
                Size = new Vector2(380f, 180f),
                SortKey = 36f,
                DialogBackColor = new Color(0.09f, 0.12f, 0.17f, 0.98f),
                DialogClosed = opt =>
                {
                    if (opt != "ok") return;
                    if (double.TryParse((valStr ?? "").Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out double v) &&
                        !double.IsNaN(v) && !double.IsInfinity(v))
                    {
                        v = Math.Max(minValue, Math.Min(maxValue, v));
                        onConfirm?.Invoke(v);
                    }
                }
            };

            dialog.Body.Spacing = 8;
            dialog.Body.Margin = new RectOffset(12, 12, 10, 10);

            var row = new PPanel("NumRow")
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                Spacing = 8,
                FlexSize = Vector2.right
            };
            row.AddChild(new PLabel("Lbl")
            {
                Text = label,
                TextStyle = PUITuning.Fonts.TextLightStyle
            });
            row.AddChild(PlannerUiKit.CreateDarkInput("Val", valStr, 140, (_, txt) => valStr = txt ?? "", PTextField.FieldType.Float, flexRight: true));
            dialog.Body.AddChild(row);

            dialog.AddButton("ok", "确定", "应用数值", PUITuning.Colors.ButtonBlueStyle);
            dialog.AddButton("cancel", "取消", "放弃修改");

            var go = dialog.Build();
            if (parent != null)
                go.transform.SetParent(parent.transform, false);
            PlannerUiKit.AttachDialogAutoFit(go);
            go.GetComponent<KScreen>()?.Activate();
        }
    }
}
