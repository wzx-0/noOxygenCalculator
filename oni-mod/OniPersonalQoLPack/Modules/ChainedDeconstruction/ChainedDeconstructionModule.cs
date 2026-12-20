using System;
using System.Collections.Generic;
using System.Reflection;
using HarmonyLib;
using UnityEngine;

namespace OniPersonalQoLPack.Modules.ChainedDeconstruction
{
    /// <summary>
    /// U60 重写修复版连锁拆除（替代已失效的 ChainedDeconstruction 1737893485）：
    /// 1. 升级 TriggerDestroy / OnCompleteWork 参数签名为 U60 的 WorkerBase；
    /// 2. 改用 KPrefabID.PrefabTag 匹配（修复原版默认白名单缺少 "Complete" 后缀导致不生效的问题）；
    /// 3. 改用 Building.Def.ObjectLayer + 非递归 BFS + Grid.IsValidCell 边界检查，安全无栈溢出；
    /// 4. 支持在选项中一键切换“仅梯子/滑杆/运输管/脚手架”或“全部建筑可连锁拆除”。
    /// </summary>
    internal static class ChainedDeconstructionModule
    {
        private static readonly HashSet<string> DefaultChainablePrefabs = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "Ladder",
            "LadderFast",
            "LadderBed",
            "SteelLadder",
            "FirePole",
            "TravelTube",
            "Scaffold",
            "Scaffolds_Scaffold",
            "Scaffolds_LadderScaffold"
        };

        private static readonly MethodInfo OnCompleteWorkMethod =
            AccessTools.Method(typeof(Deconstructable), "OnCompleteWork", new[] { typeof(WorkerBase) });

        private static readonly AccessTools.FieldRef<Deconstructable, bool> DestroyedRef =
            AccessTools.FieldRefAccess<Deconstructable, bool>("destroyed");

        private static bool isRunningChain;

        public static void Register(Harmony harmony)
        {
            ModEntry.PatchClasses(harmony, typeof(Deconstructable_TriggerDestroy_Patch));
        }

        [HarmonyPatch(typeof(Deconstructable), "TriggerDestroy", new[] { typeof(float), typeof(byte), typeof(int), typeof(WorkerBase) })]
        private static class Deconstructable_TriggerDestroy_Patch
        {
            private static bool Prefix(Deconstructable __instance)
            {
                return __instance != null;
            }

            private static void Postfix(Deconstructable __instance, WorkerBase tile_worker)
            {
                if (isRunningChain || __instance == null || OnCompleteWorkMethod == null)
                    return;

                var cfg = ModOptions.Instance;
                if (!cfg.EnableChainedDeconstruction)
                    return;

                if (!DestroyedRef(__instance))
                    return;

                var kpid = __instance.GetComponent<KPrefabID>();
                if (kpid == null || !kpid.PrefabTag.IsValid)
                    return;

                string prefabId = kpid.PrefabTag.Name;
                if (!cfg.ChainedDeconstructAllBuildings && !DefaultChainablePrefabs.Contains(prefabId))
                    return;

                int layer = ResolveObjectLayer(__instance);
                int rootCell = __instance.GetCell();
                if (!Grid.IsValidCell(rootCell))
                    return;

                isRunningChain = true;
                try
                {
                    DeconstructConnectedBFS(rootCell, prefabId, layer, tile_worker);
                }
                catch (Exception ex)
                {
                    Debug.LogWarning($"[OniPersonalQoLPack][ChainedDeconstruction] Error: {ex}");
                }
                finally
                {
                    isRunningChain = false;
                }
            }
        }

        private static void DeconstructConnectedBFS(int rootCell, string targetPrefabId, int layer, WorkerBase worker)
        {
            var visitedCells = new HashSet<int> { rootCell };
            var queue = new Queue<int>();
            queue.Enqueue(rootCell);

            var workerArgs = new object[] { worker };
            const int MaxChainCount = 4096;
            int processed = 0;

            while (queue.Count > 0 && processed < MaxChainCount)
            {
                int cell = queue.Dequeue();
                int[] neighbors =
                {
                    Grid.CellAbove(cell),
                    Grid.CellBelow(cell),
                    Grid.CellLeft(cell),
                    Grid.CellRight(cell)
                };

                for (int i = 0; i < neighbors.Length; i++)
                {
                    int nextCell = neighbors[i];
                    if (!Grid.IsValidCell(nextCell) || !visitedCells.Add(nextCell))
                        continue;

                    GameObject go = Grid.Objects[nextCell, layer];
                    if (go == null)
                        continue;

                    var deconstructable = go.GetComponent<Deconstructable>();
                    if (deconstructable == null || !deconstructable.IsMarkedForDeconstruction() || DestroyedRef(deconstructable))
                        continue;

                    var kpid = go.GetComponent<KPrefabID>();
                    if (kpid == null || !string.Equals(kpid.PrefabTag.Name, targetPrefabId, StringComparison.OrdinalIgnoreCase))
                        continue;

                    var pe = go.GetComponent<PrimaryElement>();
                    if (pe == null || pe.Temperature <= 0f)
                        continue;

                    OnCompleteWorkMethod.Invoke(deconstructable, workerArgs);
                    processed++;
                    queue.Enqueue(nextCell);
                }
            }
        }

        private static int ResolveObjectLayer(Deconstructable deconstructable)
        {
            var building = deconstructable.GetComponent<Building>();
            if (building != null && building.Def != null)
                return (int)building.Def.ObjectLayer;

            int cell = deconstructable.GetCell();
            if (Grid.IsValidCell(cell))
            {
                for (int layer = 0; layer < (int)ObjectLayer.NumLayers; layer++)
                {
                    GameObject go = Grid.Objects[cell, layer];
                    if (go != null && go.GetComponent<Deconstructable>() == deconstructable)
                        return layer;
                }
            }

            return (int)ObjectLayer.Building;
        }
    }
}
