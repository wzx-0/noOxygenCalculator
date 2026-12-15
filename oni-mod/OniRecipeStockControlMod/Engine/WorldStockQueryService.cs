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
        public float InTransitKg;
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
    /// 1. 使用 WorldInventory.GetTotalAmount（而非 GetAmount），避免复制人预约搬运任务时整堆材料被扣除导致库存骤降为 0；
    /// 2. 产物查询：针对特殊熔炉（玻璃熔炉、工业玻璃熔炉、等离子/电弧熔炉）执行高温相变固态映射；
    /// 3. 原料查询：保持原原料 Tag 不做熔炉固态映射，额外计入同星球复制人手中正在搬运的材料 + 本建筑私有输入/加工仓中尚未消耗的原料，
    ///    保证材料从地面 -> 预约 -> 搬运中 -> 入机待加工的全流程库存平滑连续，彻底杜绝“搬运时显示 0 -> 停产吐料 -> 重开”鬼畜循环；
    /// 4. 气体/液体自动合并同星球 WorldInventory（瓶罐）与 ReservoirRegistry（储气/储液库）。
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

            return PopulateWorldAndReservoirStock(sourceBuilding, result, includeInputPipeline: false);
        }

        /// <summary>
        /// 查询配方/建筑“原材料”的当前星球有效库存：
        /// 合并 WorldInventory(Total含已预约) + 气液储库 + 同星球复制人搬运途中持有 + 本建筑私有输入/加工仓未消耗原料。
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

            return PopulateWorldAndReservoirStock(sourceBuilding, result, includeInputPipeline: true);
        }

        private static StockQueryResult PopulateWorldAndReservoirStock(
            KMonoBehaviour sourceBuilding,
            StockQueryResult result,
            bool includeInputPipeline)
        {
            Tag monitoredTag = result.MonitoredTag;
            if (!monitoredTag.IsValid)
                return result;

            var world = sourceBuilding.GetMyWorld();
            if (world == null)
                return result;

            int worldId = sourceBuilding.GetMyWorldId();
            // 使用 GetTotalAmount 而非 GetAmount：保留已被搬运任务预约但尚未消耗的库存，防止小人刚接任务就显示材料全没了
            float worldKg = world.worldInventory != null
                ? world.worldInventory.GetTotalAmount(monitoredTag, false)
                : 0f;

            var elem = ElementLoader.GetElement(monitoredTag);
            bool isFluid = elem != null && (elem.IsGas || elem.IsLiquid);
            float reservoirKg = isFluid
                ? ReservoirRegistry.GetReservoirMassKg(worldId, monitoredTag)
                : 0f;

            float buildingStorageKg = includeInputPipeline
                ? GetBuildingPrivateInputStorageMassKg(sourceBuilding, monitoredTag)
                : 0f;

            float inTransitKg = includeInputPipeline
                ? GetInTransitMinionStorageMassKg(worldId, monitoredTag)
                : 0f;

            result.WorldInventoryKg = worldKg > 0f ? worldKg : 0f;
            result.ReservoirKg = reservoirKg > 0f ? reservoirKg : 0f;
            result.BuildingStorageKg = buildingStorageKg > 0f ? buildingStorageKg : 0f;
            result.InTransitKg = inTransitKg > 0f ? inTransitKg : 0f;
            result.IncludesReservoirs = isFluid;
            result.TotalKg = SpecialBuildingStockMapper.CombineStockMassKg(
                result.WorldInventoryKg + result.BuildingStorageKg + result.InTransitKg,
                result.ReservoirKg,
                isFluid);
            return result;
        }

        /// <summary>
        /// 统计同星球所有复制人当前双手/背包中正在搬运的私有存储材料（搬运途中离开 WorldInventory，需补回以避免瞬时归零）。
        /// </summary>
        private static float GetInTransitMinionStorageMassKg(int worldId, Tag ingredientTag)
        {
            if (worldId < 0 || !ingredientTag.IsValid)
                return 0f;

            var minions = global::Components.LiveMinionIdentities != null
                ? global::Components.LiveMinionIdentities.Items
                : null;
            if (minions == null || minions.Count == 0)
                return 0f;

            float total = 0f;
            for (int i = 0; i < minions.Count; i++)
            {
                var minion = minions[i];
                if (minion == null || minion.GetMyWorldId() != worldId)
                    continue;

                var minionStorages = minion.GetComponents<Storage>();
                if (minionStorages == null || minionStorages.Length == 0)
                    continue;

                for (int s = 0; s < minionStorages.Length; s++)
                {
                    if (minionStorages[s] != null)
                        total += SumPrivateStorageMass(minionStorages[s], ingredientTag);
                }
            }

            return total;
        }

        /// <summary>
        /// 统计本建筑“私有输入仓”（不会被 WorldInventory 重复统计）中持有的指定原料质量。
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
                if (inSt != null)
                    sum += SumPrivateStorageMass(inSt, ingredientTag);
                if (buildSt != null && buildSt != inSt)
                    sum += SumPrivateStorageMass(buildSt, ingredientTag);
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
                if (st == null || !visited.Add(st))
                    continue;

                total += SumPrivateStorageMass(st, ingredientTag);
            }

            return total;
        }

        /// <summary>
        /// 仅累计不会被 WorldInventory 计入的私有存储项（storage.allowItemRemoval == false 或带 StoredPrivate 标签），
        /// 确保绝对不与 WorldInventory.GetTotalAmount 重复叠加。
        /// </summary>
        private static float SumPrivateStorageMass(Storage storage, Tag targetTag)
        {
            if (storage == null || storage.items == null || !targetTag.IsValid)
                return 0f;

            float total = 0f;
            var items = storage.items;
            for (int i = 0; i < items.Count; i++)
            {
                GameObject go = items[i];
                if (go == null)
                    continue;

                var kpid = go.GetComponent<KPrefabID>();
                if (kpid == null || !kpid.HasTag(targetTag))
                    continue;

                if (storage.allowItemRemoval && !kpid.HasTag(GameTags.StoredPrivate))
                    continue;

                var pe = go.GetComponent<PrimaryElement>();
                if (pe != null && pe.Mass > 0f)
                    total += pe.Mass;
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
