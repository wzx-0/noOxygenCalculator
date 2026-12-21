using System;
using OniModulePlannerMod.Services;

namespace OniModulePlannerMod.Engine
{
    public static class RateFormatter
    {
        public static string FormatRate(CatalogRepository catalog, double amountPerCycle, string materialId, string timeUnit, bool withSign = false)
        {
            catalog.AllMaterials.TryGetValue(materialId ?? "", out var mat);
            string sign = withSign
                ? (amountPerCycle > 0 ? "+" : amountPerCycle < 0 ? "-" : "")
                : (amountPerCycle < 0 ? "-" : "");
            double abs = Math.Abs(amountPerCycle);

            if (mat?.UnitType == "power_bank")
                return $"{sign}{abs:0.0} 块/周期";
            if (mat?.UnitType == "radbolt")
                return $"{sign}{Math.Round(abs):N0} 颗/周期";
            if (mat?.UnitType == "kcal")
                return $"{sign}{Math.Round(abs):N0} kcal/周期";
            if (mat?.UnitType == "unit")
                return $"{sign}{abs:0.00} 份/周期";

            if (timeUnit == "g_per_sec")
            {
                double gs = (abs * 1000.0) / 600.0;
                if (gs >= 1000.0)
                    return $"{sign}{gs / 1000.0:0.00} kg/s";
                if (gs >= 10.0)
                    return $"{sign}{gs:0.0} g/s";
                return $"{sign}{gs:0.00} g/s";
            }

            if (abs >= 1000.0)
                return $"{sign}{abs / 1000.0:0.00} t/周期";
            if (abs >= 10.0)
                return $"{sign}{abs:0.0} kg/周期";
            return $"{sign}{abs:0.00} kg/周期";
        }

        public static string FormatMassShort(double kg)
        {
            double abs = Math.Abs(kg);
            if (abs >= 1000.0)
                return $"{kg / 1000.0:0.00} t";
            return $"{Math.Round(kg):N0} kg";
        }

        public static string FormatFoodDualHint(
            CatalogRepository catalog,
            string materialId,
            double amountPerCycle,
            string timeUnit,
            System.Collections.Generic.List<SapTreeFoodConsumptionRow> sapTreeFoods = null)
        {
            double abs = Math.Abs(amountPerCycle);
            if (abs <= 1e-4) return null;

            if (materialId == "food_kcal")
            {
                if (sapTreeFoods == null || sapTreeFoods.Count == 0) return null;
                double totalKcal = 0;
                double totalMassKg = 0;
                int cookedCount = 0;
                string singleName = null;
                foreach (var f in sapTreeFoods)
                {
                    if (f == null || f.IsRawMaterial || f.KcalPerCycle <= 1e-4) continue;
                    totalKcal += f.KcalPerCycle;
                    totalMassKg += f.MassKgPerCycle;
                    cookedCount++;
                    singleName = f.FoodName;
                }
                if (cookedCount == 0 || totalKcal <= 1e-4 || totalMassKg <= 1e-4) return null;
                string foodTag = cookedCount == 1 ? singleName : $"{cookedCount}种食物";
                if (Math.Abs(abs - totalKcal) / totalKcal <= 0.01)
                    return $"≈ {FormatRate(catalog, totalMassKg, "bristle_berry", timeUnit, false)} · {foodTag}";
                if (abs < totalKcal)
                    return $"≈ {FormatRate(catalog, (abs / totalKcal) * totalMassKg, "bristle_berry", timeUnit, false)} · {foodTag}";
                return $"含树液树 {FormatRate(catalog, totalMassKg, "bristle_berry", timeUnit, false)} ({Math.Round(totalKcal):N0} kcal) · {foodTag}";
            }

            if (catalog?.Raw?.FoodEnergyByMaterial != null &&
                catalog.Raw.FoodEnergyByMaterial.TryGetValue(materialId ?? "", out var spec) &&
                spec != null && !spec.IsCookedEnergy && spec.KcalPerUnit > 0)
            {
                double kcal = Math.Round(abs * spec.KcalPerUnit);
                if (kcal > 0)
                    return $"≈ {kcal:N0} kcal/周期";
            }

            return null;
        }
    }
}
