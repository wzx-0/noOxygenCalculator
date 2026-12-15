using System;
using System.Collections.Generic;

namespace OniRecipeStockControlMod.Engine
{
    /// <summary>
    /// 纯 C# 元素相变元数据快照（无 Unity/ONI 运行时依赖，便于离线单元测试）。
    /// </summary>
    public readonly struct ElementTransitionInfo
    {
        public readonly string TagName;
        public readonly bool IsSolid;
        public readonly bool IsLiquid;
        public readonly bool IsGas;
        public readonly float LowTempKelvin;
        public readonly string LowTempTransitionTagName;

        public ElementTransitionInfo(
            string tagName,
            bool isSolid,
            bool isLiquid,
            bool isGas,
            float lowTempKelvin,
            string lowTempTransitionTagName)
        {
            TagName = tagName ?? string.Empty;
            IsSolid = isSolid;
            IsLiquid = isLiquid;
            IsGas = isGas;
            LowTempKelvin = lowTempKelvin;
            LowTempTransitionTagName = lowTempTransitionTagName ?? string.Empty;
        }
    }

    /// <summary>
    /// 特殊建筑固态库存映射器与多产物/综合库存纯逻辑工具（可直接离线单元测试）。
    /// </summary>
    public static class SpecialBuildingStockMapper
    {
        /// <summary>
        /// 高温相变安全门槛（100°C = 373.15 K）：
        /// 仅对凝固/凝结点 >= 100°C 的高温熔融或气化产物执行冷却相变映射，
        /// 确保常温液态水（0°C）、盐水、污染水及常温液态汞（-38.8°C）不会被误映射回固态冰/固态汞。
        /// </summary>
        public const float HighTempTransitionMinKelvin = 373.15f;

        /// <summary>
        /// 需要将高温熔融产物映射为冷却后成品库存的特殊建筑 PrefabID 白名单：
        /// - GlassForge：原版玻璃熔炉
        /// - Chemical_GlassFoundry / IndustrialGlassForge：工业革命 · 工业玻璃熔炉
        /// - Chemical_SelectiveArcFurnace / Metallurgy_PlasmaFurnace / PlasmaFurnace：工业革命 · 等离子熔炉（选择性电弧炉）
        /// </summary>
        private static readonly HashSet<string> SpecialSolidMappingBuildings =
            new HashSet<string>(StringComparer.OrdinalIgnoreCase)
            {
                "GlassForge",
                "IndustrialGlassForge",
                "Chemical_GlassFoundry",
                "Chemical_SelectiveArcFurnace",
                "PlasmaFurnace",
                "Metallurgy_PlasmaFurnace",
                "Metallurgy_BasicPlasmaFurnace",
                "Chemical_PlasmaFurnace"
            };

        public static bool IsSpecialSolidMappingBuilding(string buildingPrefabId)
        {
            if (string.IsNullOrEmpty(buildingPrefabId))
                return false;

            string trimmed = buildingPrefabId.Trim();
            if (SpecialSolidMappingBuildings.Contains(trimmed))
                return true;

            // 兼容不同版本或衍生 Mod 的前缀/变体命名（如 *_SelectiveArcFurnace、*_PlasmaFurnace、*_GlassForge、*_GlassFoundry）
            return trimmed.IndexOf("ArcFurnace", StringComparison.OrdinalIgnoreCase) >= 0
                || trimmed.IndexOf("PlasmaFurnace", StringComparison.OrdinalIgnoreCase) >= 0
                || trimmed.IndexOf("GlassForge", StringComparison.OrdinalIgnoreCase) >= 0
                || trimmed.IndexOf("GlassFoundry", StringComparison.OrdinalIgnoreCase) >= 0;
        }

        /// <summary>
        /// 解析实际用于查询星球库存的目标 Tag 名称。
        /// 仅当建筑命中特殊熔炉白名单且产物属于高温非固态相变链时，追踪低温相变目标（最多 2 步）：
        /// - 熔融金属 / 熔融玻璃 / 岩浆 (液态, 凝固点 >= 100°C) -> 对应固态成品
        /// - 高温气态汞 (气态, 凝结点 357°C) -> 常温液态汞 (凝固点 -38.8°C < 100°C，停止于液态汞)
        /// - 融冰产水 (水凝固点 0°C < 100°C) 或固态炉渣 -> 保持原产物不变
        /// </summary>
        public static string ResolveMonitoredTagName(
            string buildingPrefabId,
            string rawOutputTagName,
            Func<string, ElementTransitionInfo?> elementLookup,
            out bool wasMapped)
        {
            wasMapped = false;
            if (string.IsNullOrEmpty(rawOutputTagName))
                return string.Empty;

            if (!IsSpecialSolidMappingBuilding(buildingPrefabId) || elementLookup == null)
                return rawOutputTagName;

            var initial = elementLookup(rawOutputTagName);
            if (!initial.HasValue || initial.Value.IsSolid)
                return rawOutputTagName;

            var current = initial.Value;
            for (int step = 0; step < 2; step++)
            {
                if (current.IsSolid)
                    break;

                if (float.IsNaN(current.LowTempKelvin) || current.LowTempKelvin < HighTempTransitionMinKelvin)
                    break;

                string nextTag = current.LowTempTransitionTagName;
                if (string.IsNullOrEmpty(nextTag) ||
                    string.Equals(nextTag, current.TagName, StringComparison.OrdinalIgnoreCase))
                {
                    break;
                }

                var next = elementLookup(nextTag);
                if (!next.HasValue)
                    break;

                current = next.Value;
                wasMapped = true;
            }

            return !string.IsNullOrEmpty(current.TagName) ? current.TagName : rawOutputTagName;
        }

        /// <summary>
        /// 在多产物列表中解析当前生效的监控产物：
        /// 优先还原规则已保存的 SelectedOutputTagName；若无效或为空，按偏好选择默认产物。
        /// </summary>
        public static string ResolveSelectedOutputTagName(
            IReadOnlyList<string> availableOutputTagNames,
            string savedSelectedTagName,
            bool preferSolidDefault = false,
            Func<string, bool> isSolidLookup = null)
        {
            if (availableOutputTagNames == null || availableOutputTagNames.Count == 0)
                return string.Empty;

            if (!string.IsNullOrEmpty(savedSelectedTagName))
            {
                for (int i = 0; i < availableOutputTagNames.Count; i++)
                {
                    if (string.Equals(availableOutputTagNames[i], savedSelectedTagName, StringComparison.Ordinal))
                        return availableOutputTagNames[i];
                }
            }

            if (preferSolidDefault && isSolidLookup != null)
            {
                for (int i = 0; i < availableOutputTagNames.Count; i++)
                {
                    if (isSolidLookup(availableOutputTagNames[i]))
                        return availableOutputTagNames[i];
                }
            }

            return availableOutputTagNames[0];
        }

        /// <summary>
        /// 合并星球原有库存（固体/瓶罐）与同星球气库/液库存量，过滤异常浮点与负值。
        /// </summary>
        public static float CombineStockMassKg(float worldInventoryKg, float reservoirKg, bool includeReservoir)
        {
            float safeWorld = SanitizeNonNegative(worldInventoryKg);
            if (!includeReservoir)
                return safeWorld;

            float safeReservoir = SanitizeNonNegative(reservoirKg);
            return safeWorld + safeReservoir;
        }

        private static float SanitizeNonNegative(float val)
        {
            if (float.IsNaN(val) || float.IsInfinity(val) || val < 0f)
                return 0f;
            return val;
        }
    }
}
