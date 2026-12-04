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
    }
}
