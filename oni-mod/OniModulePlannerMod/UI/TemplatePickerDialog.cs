using System;
using System.Collections.Generic;
using System.Linq;
using OniModulePlannerMod.Models;
using UnityEngine;

namespace OniModulePlannerMod.UI
{
    public static class TemplatePickerDialog
    {
        public static void Show(
            GameObject parent,
            List<ProductionModuleTemplate> templates,
            Action<ProductionModuleTemplate> onSelect)
        {
            var options = templates.Select(t =>
            {
                string primaryDlc = "base";
                if (t.DlcRequired != null)
                {
                    var nonBase = t.DlcRequired.FirstOrDefault(d => !string.Equals(d, "base", StringComparison.OrdinalIgnoreCase));
                    if (!string.IsNullOrEmpty(nonBase))
                        primaryDlc = nonBase;
                }
                return new PickerOption
                {
                    Id = t.Id,
                    Title = $"[{DomainLabel(t.Domain)}] {t.Name}",
                    Subtitle = t.Subtitle ?? t.Category,
                    Category = t.Domain ?? "industrial",
                    Dlc = primaryDlc,
                    SearchText = $"{t.Name} {t.Subtitle} {t.Category} {t.Domain} {t.Description}"
                };
            }).ToList();

            var filters = new List<PickerCategoryFilter>
            {
                new PickerCategoryFilter { Key = "all", Label = "全部领域" },
                new PickerCategoryFilter { Key = "industrial", Label = "工业" },
                new PickerCategoryFilter { Key = "ranching", Label = "养殖" },
                new PickerCategoryFilter { Key = "farming", Label = "种植" },
                new PickerCategoryFilter { Key = "hybrid", Label = "混养" }
            };

            EntityPickerDialog.Show(
                parent,
                "从预设模板导入模块",
                options,
                opt =>
                {
                    var tpl = templates.FirstOrDefault(t => t.Id == opt.Id);
                    if (tpl != null)
                        onSelect?.Invoke(tpl);
                },
                "+ 导入",
                filters);
        }

        private static string DomainLabel(string domain)
        {
            switch (domain)
            {
                case "industrial": return "工业";
                case "ranching": return "养殖";
                case "farming": return "种植";
                case "hybrid": return "混养";
                default: return "模块";
            }
        }
    }
}
