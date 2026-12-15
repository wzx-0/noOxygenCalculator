using System.Collections.Generic;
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
        public float BuildingStorageKg;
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
    /// 1. 产物查询：针对特殊熔炉（玻璃熔炉、工业玻璃熔炉、等离子/电弧熔炉）执行高温相变固态映射；
    /// 2. 原料查询：保持原原料 Tag 不做熔炉固态映射，额外计入本建筑私有输入仓（inStorage/buildStorage）中尚未消耗的原料，
    ///    防止原料搬进建筑后 worldInventory 瞬时下跌引发停产吐料鬼畜循环；
    /// 3. 气体/液体自动合并同星球 WorldInventory（瓶罐）与 ReservoirRegistry（储气/储液库）。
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

        /// <summary>
        /// 查询配方/建筑“产物”的当前星球库存（支持特殊熔炉固态映射与气液储库合并）。
        /// </summary>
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

            return PopulateWorldAndReservoirStock(sourceBuilding, result, includeBuildingInputStorage: false);
        }

        /// <summary>
        /// 查询配方/建筑“原材料”的当前星球有效库存：
        /// 合并 WorldInventory + 气液储库 + 本建筑私有输入仓/加工仓中尚未被消耗的原料（避免搬料入机时误判缺料）。
        /// </summary>
        public static StockQueryResult QueryIngredientStock(KMonoBehaviour sourceBuilding, Tag ingredientTag)
        {
            var result = new StockQueryResult
            {
                RawOutputTag = ingredientTag,
                MonitoredTag = ingredientTag,
                IsMapped = false
            };

            if (sourceBuilding == null || !ingredientTag.IsValid)
                return result;

            return PopulateWorldAndReservoirStock(sourceBuilding, result, includeBuildingInputStorage: true);
        }

        private static StockQueryResult PopulateWorldAndReservoirStock(
            KMonoBehaviour sourceBuilding,
            StockQueryResult result,
            bool includeBuildingInputStorage)
        {
            Tag monitoredTag = result.MonitoredTag;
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

            float buildingStorageKg = includeBuildingInputStorage
                ? GetBuildingPrivateInputStorageMassKg(sourceBuilding, monitoredTag)
                : 0f;

            result.WorldInventoryKg = worldKg > 0f ? worldKg : 0f;
            result.ReservoirKg = reservoirKg > 0f ? reservoirKg : 0f;
            result.BuildingStorageKg = buildingStorageKg > 0f ? buildingStorageKg : 0f;
            result.IncludesReservoirs = isFluid;
            result.TotalKg = SpecialBuildingStockMapper.CombineStockMassKg(
                result.WorldInventoryKg + result.BuildingStorageKg,
                result.ReservoirKg,
                isFluid);
            return result;
        }

        /// <summary>
        /// 统计本建筑“私有输入仓”（allowItemRemoval == false，不会被 WorldInventory 重复统计）中持有的指定原料质量。
        /// - 制造建筑：仅统计 inStorage 与 buildStorage（不计 outStorage）；
        /// - 转化建筑：统计建筑上所有私有输入 Storage（去重）。
        /// </summary>
        private static float GetBuildingPrivateInputStorageMassKg(KMonoBehaviour sourceBuilding, Tag ingredientTag)
        {
            if (sourceBuilding == null || !ingredientTag.IsValid)
                return 0f;

            var fabricator = sourceBuilding.GetComponent<ComplexFabricator>();
            if (fabricator != null)
            {
                float sum = 0f;
                var inSt = fabricator.inStorage;
                var buildSt = fabricator.buildStorage;
                if (inSt != null && !inSt.allowItemRemoval)
                    sum += Mathf.Max(0f, inSt.GetAmountAvailable(ingredientTag));
                if (buildSt != null && buildSt != inSt && !buildSt.allowItemRemoval)
                    sum += Mathf.Max(0f, buildSt.GetAmountAvailable(ingredientTag));
                return sum;
            }

            var storages = sourceBuilding.GetComponents<Storage>();
            if (storages == null || storages.Length == 0)
                return 0f;

            float total = 0f;
            var visited = new HashSet<Storage>();
            for (int i = 0; i < storages.Length; i++)
            {
                var st = storages[i];
                if (st == null || st.allowItemRemoval || !visited.Add(st))
                    continue;

                total += Mathf.Max(0f, st.GetAmountAvailable(ingredientTag));
            }

            return total;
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
