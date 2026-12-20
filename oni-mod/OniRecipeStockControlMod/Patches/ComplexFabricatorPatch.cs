using HarmonyLib;
using OniRecipeStockControlMod.Components;
using UnityEngine;

namespace OniRecipeStockControlMod.Patches
{
    /// <summary>
    /// 1. 在 Assets.AddBuildingDef (Prefab 注册完成黄金时机) 统一为所有制造/转化建筑挂载控制器与复制设置组件，
    ///    确保 KSerialization 存档与读档 100% 稳定，且自动覆盖原版、DLC 及第三方 Mod 建筑；
    /// 2. 监听玩家手动修改配方队列操作，自动关闭该配方的库存接管开关并通知 UI 同步刷新。
    /// </summary>
    public static class ComplexFabricatorPatch
    {
        [HarmonyPatch(typeof(Assets), nameof(Assets.AddBuildingDef))]
        public static class Assets_AddBuildingDef_Patch
        {
            public static void Postfix(BuildingDef def)
            {
                if (def == null || def.BuildingComplete == null)
                    return;

                GameObject go = def.BuildingComplete;

                // 0. 所有储气库 / 储液库（含原版、工业革命、真·无限气液库及第三方 Mod 储库）挂载轻量储库追踪器
                if (go.GetComponent<Reservoir>() != null
                    || go.GetComponent<SmartReservoir>() != null
                    || FullReservoirAdapter.IsFullReservoirBuilding(go))
                {
                    go.AddOrGet<ReservoirTracker>();
                }

                // 1. 所有带配方系统的 ComplexFabricator 建筑（含单配方与多配方）
                if (go.GetComponent<ComplexFabricator>() != null)
                {
                    go.AddOrGet<RecipeStockController>();
                    go.AddOrGet<CopyBuildingSettings>();
                    return;
                }

                // 2. 所有无配方弹窗的单产物/固定转化建筑（堆肥堆 Compost + 全部 ElementConverter 建筑）
                if (HasControllableSingleBuildingOutput(go))
                {
                    go.AddOrGet<BuildingStockController>();
                    go.AddOrGet<CopyBuildingSettings>();
                }
            }

            private static bool HasControllableSingleBuildingOutput(GameObject go)
            {
                if (go.GetComponent<Compost>() != null)
                    return true;

                var converters = go.GetComponents<ElementConverter>();
                if (converters == null || converters.Length == 0)
                    return false;

                for (int c = 0; c < converters.Length; c++)
                {
                    var conv = converters[c];
                    if (conv == null || conv.outputElements == null)
                        continue;

                    for (int i = 0; i < conv.outputElements.Length; i++)
                    {
                        var hash = conv.outputElements[i].elementHash;
                        if (hash != SimHashes.Vacuum && hash != SimHashes.Void)
                            return true;
                    }
                }

                return false;
            }
        }

        /// <summary>
        /// 双保险：兼容极少数在 AddBuildingDef 之后才动态添加 ComplexFabricator 的 Mod 建筑。
        /// </summary>
        [HarmonyPatch(typeof(ComplexFabricator), "OnPrefabInit")]
        public static class ComplexFabricator_OnPrefabInit_Patch
        {
            public static void Postfix(ComplexFabricator __instance)
            {
                if (__instance != null)
                    __instance.gameObject.AddOrGet<RecipeStockController>();
            }
        }

        [HarmonyPatch(typeof(ComplexFabricator), nameof(ComplexFabricator.SetRecipeQueueCount))]
        public static class ComplexFabricator_SetRecipeQueueCount_Patch
        {
            public static void Prefix(ComplexFabricator __instance, ComplexRecipe recipe)
            {
                DisableOnManualChange(__instance, recipe);
            }
        }

        [HarmonyPatch(typeof(ComplexFabricator), nameof(ComplexFabricator.IncrementRecipeQueueCount))]
        public static class ComplexFabricator_IncrementRecipeQueueCount_Patch
        {
            public static void Prefix(ComplexFabricator __instance, ComplexRecipe recipe)
            {
                DisableOnManualChange(__instance, recipe);
            }
        }

        [HarmonyPatch(typeof(ComplexFabricator), nameof(ComplexFabricator.DecrementRecipeQueueCount))]
        public static class ComplexFabricator_DecrementRecipeQueueCount_Patch
        {
            public static void Prefix(ComplexFabricator __instance, ComplexRecipe recipe)
            {
                DisableOnManualChange(__instance, recipe);
            }
        }

        [HarmonyPatch(typeof(ComplexFabricator), "DropExcessIngredients", new[] { typeof(Storage) })]
        public static class ComplexFabricator_DropExcessIngredients_Patch
        {
            public static bool Prepare()
            {
                return AccessTools.Method(typeof(ComplexFabricator), "DropExcessIngredients", new[] { typeof(Storage) }) != null;
            }

            public static bool Prefix(ComplexFabricator __instance, Storage storage)
            {
                if (__instance == null || storage == null || storage != __instance.inStorage)
                    return true;

                var controller = __instance.GetComponent<RecipeStockController>();
                if (controller == null)
                    return true;

                // 若该建筑有被本 Mod 暂停（满停或原料不足）的配方，保留其内部输入仓材料不排出地面
                return !controller.ShouldRetainInStorageItems(storage);
            }
        }

        private static void DisableOnManualChange(ComplexFabricator fabricator, ComplexRecipe recipe)
        {
            if (fabricator == null || recipe == null)
                return;

            var controller = fabricator.GetComponent<RecipeStockController>();
            if (controller != null && !controller.IsApplyingQueueChange)
            {
                controller.DisableRuleFromManualOverride(recipe.id);
            }
        }
    }
}
