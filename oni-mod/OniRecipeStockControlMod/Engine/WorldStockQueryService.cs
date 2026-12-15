using OniRecipeStockControlMod.Components;
using UnityEngine;

namespace OniRecipeStockControlMod.Engine
{
    /// <summary>
    /// 单次星球库存查询结果快照，同时供规则评估引擎与 UI 面板展示使用。
    /// </summary>
    public struct StockQueryResult
    {
        public Tag RawOutputTag;
        public Tag MonitoredTag;
        public bool IsMapped;
        public float WorldInventoryKg;
        public float ReservoirKg;
        public float TotalKg;
        public bool IncludesReservoirs;

        public string GetMonitoredDisplayName()
        {
            return MonitoredTag.IsValid ? MonitoredTag.ProperNameStripLink() : ModStrings.UI.FALLBACK_PRODUCT.text;
        }

        public string GetRawDisplayName()
        {
            return RawOutputTag.IsValid ? RawOutputTag.ProperNameStripLink() : ModStrings.UI.FALLBACK_PRODUCT.text;
        }
    }

    /// <summary>
    /// 统一星球库存解析与查询服务：
    /// 1. 针对特殊熔炉（玻璃熔炉、工业玻璃熔炉、等离子熔炉）执行高温相变固态映射；
    /// 2. 针对气体/液体产物自动合并同星球 WorldInventory（瓶罐）与 ReservoirRegistry（储气/储液库）。
    /// </summary>
    public static class WorldStockQueryService
    {
        public static string GetBuildingPrefabId(Component buildingComponent)
        {
            if (buildingComponent == null)
                return string.Empty;

            if (buildingComponent.TryGetComponent<KPrefabID>(out var kpid))
                return kpid.PrefabTag.Name ?? string.Empty;

            return string.Empty;
        }

        public static Tag ResolveMonitoredTag(string buildingPrefabId, Tag rawOutputTag, out bool wasMapped)
        {
            wasMapped = false;
            if (!rawOutputTag.IsValid)
                return Tag.Invalid;

            string resolvedName = SpecialBuildingStockMapper.ResolveMonitoredTagName(
                buildingPrefabId,
                rawOutputTag.Name,
                LookupElementTransition,
                out wasMapped);

            return string.IsNullOrEmpty(resolvedName) ? rawOutputTag : new Tag(resolvedName);
        }

        public static StockQueryResult QueryStock(KMonoBehaviour sourceBuilding, Tag rawOutputTag)
        {
            var result = new StockQueryResult
            {
                RawOutputTag = rawOutputTag,
                MonitoredTag = rawOutputTag
            };

            if (sourceBuilding == null || !rawOutputTag.IsValid)
                return result;

            string prefabId = GetBuildingPrefabId(sourceBuilding);
            Tag monitoredTag = ResolveMonitoredTag(prefabId, rawOutputTag, out bool wasMapped);
            result.MonitoredTag = monitoredTag;
            result.IsMapped = wasMapped;

            if (!monitoredTag.IsValid)
                return result;

            var world = sourceBuilding.GetMyWorld();
            if (world == null)
                return result;

            int worldId = sourceBuilding.GetMyWorldId();
            float worldKg = world.worldInventory != null
                ? world.worldInventory.GetAmount(monitoredTag, includeRelatedWorlds: false)
                : 0f;

            var elem = ElementLoader.GetElement(monitoredTag);
            bool isFluid = elem != null && (elem.IsGas || elem.IsLiquid);
            float reservoirKg = isFluid
                ? ReservoirRegistry.GetReservoirMassKg(worldId, monitoredTag)
                : 0f;

            result.WorldInventoryKg = worldKg > 0f ? worldKg : 0f;
            result.ReservoirKg = reservoirKg > 0f ? reservoirKg : 0f;
            result.IncludesReservoirs = isFluid;
            result.TotalKg = SpecialBuildingStockMapper.CombineStockMassKg(worldKg, reservoirKg, isFluid);
            return result;
        }

        private static ElementTransitionInfo? LookupElementTransition(string tagName)
        {
            if (string.IsNullOrEmpty(tagName))
                return null;

            var elem = ElementLoader.GetElement(new Tag(tagName));
            if (elem == null)
                return null;

            string nextTagName = string.Empty;
            if (elem.lowTempTransitionTarget != 0 &&
                elem.lowTempTransitionTarget != SimHashes.Vacuum &&
                elem.lowTempTransitionTarget != SimHashes.Void)
            {
                var nextElem = ElementLoader.FindElementByHash(elem.lowTempTransitionTarget);
                if (nextElem != null && nextElem.tag.IsValid)
                    nextTagName = nextElem.tag.Name;
            }

            return new ElementTransitionInfo(
                elem.tag.Name,
                elem.IsSolid,
                elem.IsLiquid,
                elem.IsGas,
                elem.lowTemp,
                nextTagName);
        }
    }
}
