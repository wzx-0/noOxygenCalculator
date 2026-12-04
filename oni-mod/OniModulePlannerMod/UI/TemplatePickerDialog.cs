using System;
using System.Collections.Generic;
using System.Linq;
using OniModulePlannerMod.Models;
using PeterHan.PLib.UI;

namespace OniModulePlannerMod.UI
{
    public static class TemplatePickerDialog
    {
        public static void Show(
            UnityEngine.GameObject parent,
            List<ProductionModuleTemplate> templates,
            Action<ProductionModuleTemplate> onSelect)
        {
            var options = templates.Select(t => new PickerOption
            {
                Id = t.Id,
                Title = $"[{DomainLabel(t.Domain)}] {t.Name}",
                Subtitle = t.Subtitle ?? t.Category,
                SearchText = $"{t.Name} {t.Subtitle} {t.Category} {t.Domain} {t.Description}"
            }).ToList();

            EntityPickerDialog.Show(
                parent,
                "从预设模板导入模块",
                options,
                opt =>
                {
                    var tpl = templates.FirstOrDefault(t => t.Id == opt.Id);
                    if (tpl != null)
                        onSelect?.Invoke(tpl);
                });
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
