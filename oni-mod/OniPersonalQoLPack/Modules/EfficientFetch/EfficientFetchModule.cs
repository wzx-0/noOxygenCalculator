using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Reflection;
using Database;
using HarmonyLib;
using PeterHan.PLib.Core;
using PeterHan.PLib.PatchManager;
using UnityEngine;

namespace OniPersonalQoLPack.Modules.EfficientFetch
{
    /// <summary>
    /// 高效搬运补料（替代 Efficient Supply 1874600082）：
    /// 优先搬运满足最小补料比例的成堆材料，避免复制人为极少量缺口频繁长途往返。
    /// </summary>
    internal static class EfficientFetchModule
    {
        private static int errorCount;
        private const int ERROR_THRESHOLD = 10;

        public static void Register(Harmony harmony, PPatchManager patchManager)
        {
            ModEntry.PatchClasses(harmony,
                typeof(FetchChore_FindFetchTarget_Patch),
                typeof(FetchablesByPrefabId_UpdatePickups_Patch));

            patchManager.RegisterPatchClass(typeof(EfficientFetchLifecycle));
        }

        private static class EfficientFetchLifecycle
        {
            [PLibMethod(RunAt.OnStartGame)]
            internal static void OnStartGame()
            {
                int pct = Mathf.Clamp(ModOptions.Instance.EfficientFetchMinPercent, 0, 100);
                EfficientFetchManager.CreateInstance(pct * 0.01f);
            }

            [PLibMethod(RunAt.OnEndGame)]
            internal static void OnEndGame()
            {
                EfficientFetchManager.DestroyInstance();
            }
        }

        [HarmonyPatch(typeof(FetchChore), nameof(FetchChore.FindFetchTarget))]
        private static class FetchChore_FindFetchTarget_Patch
        {
            private static bool Prefix(FetchChore __instance, ChoreConsumerState consumer_state, ref Pickupable __result)
            {
                var mgr = EfficientFetchManager.Instance;
                if (mgr != null && ModOptions.Instance.EfficientFetchMinPercent > 0)
                    return mgr.FindFetchTarget(__instance, consumer_state, out __result);

                return true;
            }
        }

        [HarmonyPatch(typeof(FetchManager.FetchablesByPrefabId), nameof(FetchManager.FetchablesByPrefabId.UpdatePickups))]
        private static class FetchablesByPrefabId_UpdatePickups_Patch
        {
            private static bool Prefix(
                FetchManager.FetchablesByPrefabId __instance,
                Navigator worker_navigator,
                Dictionary<int, int> ___cellCosts,
                int worker)
            {
                var mgr = EfficientFetchManager.Instance;
                if (mgr != null && ModOptions.Instance.EfficientFetchMinPercent > 0)
                {
                    try
                    {
                        mgr.UpdatePickups(__instance, worker_navigator, worker, ___cellCosts);
                        return false;
                    }
                    catch (Exception ex)
                    {
                        if (++errorCount < ERROR_THRESHOLD)
                            PUtil.LogException(ex);
                    }
                }

                return true;
            }
        }
    }

    internal sealed class EfficientFetchManager : IDisposable
    {
        internal sealed class FetchData : IComparer<FetchManager.Pickup>
        {
            public static readonly FetchData Default = new FetchData(0f);

            public bool NeedsScan { get; set; }
            public float Threshold { get; }

            internal FetchData(float threshold)
            {
                Threshold = threshold;
                NeedsScan = true;
            }

            public int Compare(FetchManager.Pickup a, FetchManager.Pickup b)
            {
                int cmp = a.tagBitsHash.CompareTo(b.tagBitsHash);
                if (cmp != 0)
                    return cmp;

                cmp = b.masterPriority.CompareTo(a.masterPriority);
                if (cmp != 0)
                    return cmp;

                float amountA = a.pickupable.UnreservedAmount;
                float amountB = b.pickupable.UnreservedAmount;
                if (amountA >= Threshold && amountB < Threshold)
                    return -1;
                if (amountA < Threshold && amountB >= Threshold)
                    return 1;

                cmp = a.PathCost.CompareTo(b.PathCost);
                if (cmp != 0)
                    return cmp;

                cmp = b.foodQuality.CompareTo(a.foodQuality);
                return cmp != 0 ? cmp : b.freshness.CompareTo(a.freshness);
            }
        }

        private readonly ChoreTypes choreTypes;
        private readonly ConcurrentDictionary<Tag, FetchData> outstanding;
        private readonly IList<FetchManager.Pickup> fmPickups;
        private readonly float thresholdFraction;

        public static EfficientFetchManager Instance { get; private set; }

        public static void CreateInstance(float threshold)
        {
            DestroyInstance();
            Instance = new EfficientFetchManager(threshold);
        }

        public static void DestroyInstance()
        {
            Instance?.Dispose();
            Instance = null;
        }

        private EfficientFetchManager(float thresholdFraction)
        {
            if (float.IsNaN(thresholdFraction) || float.IsInfinity(thresholdFraction))
                thresholdFraction = 0.25f;

            choreTypes = Db.Get().ChoreTypes;
            outstanding = new ConcurrentDictionary<Tag, FetchData>(4, 512);

            IList<FetchManager.Pickup> pickups = null;
            var fetchManager = Game.Instance != null ? Game.Instance.fetchManager : null;
            if (fetchManager != null)
            {
                var field = typeof(FetchManager).GetField("pickups", BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic);
                if (field != null)
                    pickups = field.GetValue(fetchManager) as IList<FetchManager.Pickup>;
            }

            fmPickups = pickups;
            this.thresholdFraction = Mathf.Clamp01(thresholdFraction);
        }

        public void Dispose()
        {
            outstanding.Clear();
        }

        internal bool FindFetchTarget(FetchChore chore, ChoreConsumerState state, out Pickupable result)
        {
            if (chore != null && chore.destination != null && !state.hasSolidTransferArm && fmPickups != null)
            {
                string id = chore.choreType != null ? chore.choreType.Id : string.Empty;
                if (id != choreTypes.StorageFetch.Id && id != choreTypes.CreatureFetch.Id && id != choreTypes.FoodFetch.Id)
                {
                    result = FindFetchTarget(chore);
                    return false;
                }
            }

            result = null;
            return true;
        }

        internal Pickupable FindFetchTarget(FetchChore chore)
        {
            Pickupable best = null;
            var destination = chore.destination;
            float minAmount = chore.originalAmount * thresholdFraction;
            float bestAmount = 0f;

            for (int i = 0; i < fmPickups.Count; i++)
            {
                var pickupable = fmPickups[i].pickupable;
                if (FetchManager.IsFetchablePickup(pickupable, chore, destination))
                {
                    float unreserved = pickupable.UnreservedAmount;
                    if (best == null)
                    {
                        best = pickupable;
                        bestAmount = unreserved;
                    }
                    if (unreserved >= minAmount)
                    {
                        best = pickupable;
                        bestAmount = unreserved;
                        break;
                    }
                }
            }

            if (best != null)
            {
                Tag key = best.PrefabID();
                if (outstanding.TryGetValue(key, out var data) && !data.NeedsScan)
                {
                    outstanding.TryRemove(key, out _);
                }
                else if (bestAmount < minAmount && outstanding.TryAdd(key, new FetchData(minAmount)))
                {
                    best = null;
                }
            }

            return best;
        }

        internal void UpdatePickups(
            FetchManager.FetchablesByPrefabId fetch,
            Navigator navigator,
            int instanceID,
            IDictionary<int, int> cellCosts)
        {
            var finalPickups = fetch.finalPickups;
            if (finalPickups == null)
                return;

            outstanding.TryGetValue(fetch.prefabId, out var data);
            finalPickups.Clear();
            GetFetchList(fetch, navigator, instanceID, cellCosts);

            if (finalPickups.Count > 1)
            {
                finalPickups.Sort(data ?? FetchData.Default);
                CondensePickups(finalPickups);
            }

            if (data != null)
                data.NeedsScan = false;
        }

        private static void GetFetchList(
            FetchManager.FetchablesByPrefabId fetch,
            Navigator navigator,
            int instanceID,
            IDictionary<int, int> cellCosts)
        {
            cellCosts.Clear();
            var finalPickups = fetch.finalPickups;
            var dataList = fetch.fetchables.GetDataList();

            for (int i = 0; i < dataList.Count; i++)
            {
                var item = dataList[i];
                var pickupable = item.pickupable;
                if (!pickupable.CouldBePickedUpByMinion(instanceID))
                    continue;

                int cell = pickupable.cachedCell;
                if (!cellCosts.TryGetValue(cell, out int cost))
                {
                    cost = pickupable.GetNavigationCost(navigator, cell);
                    cellCosts.Add(cell, cost);
                }

                if (cost >= 0)
                {
                    finalPickups.Add(new FetchManager.Pickup
                    {
                        pickupable = pickupable,
                        tagBitsHash = item.tagBitsHash,
                        PathCost = (ushort)Math.Min(cost, 65535),
                        masterPriority = item.masterPriority,
                        freshness = item.freshness,
                        foodQuality = item.foodQuality
                    });
                }
            }
        }

        private static void CondensePickups(List<FetchManager.Pickup> pickups)
        {
            int count = pickups.Count;
            var prev = pickups[0];
            int prevHash = prev.tagBitsHash;
            int kept = count;
            int writeIdx = 0;

            for (int i = 1; i < count; i++)
            {
                var cur = pickups[i];
                if (prev.masterPriority == cur.masterPriority && cur.tagBitsHash == prevHash)
                {
                    kept--;
                    continue;
                }

                writeIdx++;
                prev = cur;
                prevHash = cur.tagBitsHash;
                if (i > writeIdx)
                    pickups[writeIdx] = cur;
            }

            pickups.RemoveRange(kept, count - kept);
        }
    }
}
