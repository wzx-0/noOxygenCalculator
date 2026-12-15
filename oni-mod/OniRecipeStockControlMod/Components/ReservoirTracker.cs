using System.Collections.Generic;
using UnityEngine;

namespace OniRecipeStockControlMod.Components
{
    /// <summary>
    /// 轻量储库追踪组件：挂载在所有储气库/储液库（含原版、工业革命及第三方 Mod 储库）上，
    /// 随建造与拆除自动注册/注销至 ReservoirRegistry，避免库存查询时全图扫描。
    /// </summary>
    public sealed class ReservoirTracker : KMonoBehaviour
    {
        private Storage[] storages;

        protected override void OnSpawn()
        {
            base.OnSpawn();
            storages = GetComponents<Storage>();
            ReservoirRegistry.Register(this);
        }

        protected override void OnCleanUp()
        {
            ReservoirRegistry.Unregister(this);
            storages = null;
            base.OnCleanUp();
        }

        /// <summary>
        /// 统计本储库内指定气体/液体元素的质量 (kg)。
        /// 严格跳过 allowItemRemoval == true 的常规可取物容器，防止与 WorldInventory 重复计数。
        /// </summary>
        public float GetStoredElementMassKg(Tag elementTag)
        {
            if (!elementTag.IsValid || storages == null || storages.Length == 0)
                return 0f;

            float sum = 0f;
            for (int s = 0; s < storages.Length; s++)
            {
                var storage = storages[s];
                if (storage == null || storage.allowItemRemoval || storage.items == null)
                    continue;

                var items = storage.items;
                for (int i = 0; i < items.Count; i++)
                {
                    var item = items[i];
                    if (item == null)
                        continue;

                    var pe = item.GetComponent<PrimaryElement>();
                    if (pe != null && pe.Element != null && pe.Element.tag == elementTag && pe.Mass > 0f)
                        sum += pe.Mass;
                }
            }

            return sum;
        }
    }

    /// <summary>
    /// 全局储气库/储液库运行态注册表，按星球 ID 快速汇总指定气液元素的储库存量。
    /// </summary>
    public static class ReservoirRegistry
    {
        private static readonly HashSet<ReservoirTracker> Trackers = new HashSet<ReservoirTracker>();
        private static readonly List<ReservoirTracker> StaleBuffer = new List<ReservoirTracker>();

        public static void Register(ReservoirTracker tracker)
        {
            if (tracker != null)
                Trackers.Add(tracker);
        }

        public static void Unregister(ReservoirTracker tracker)
        {
            if (tracker != null)
                Trackers.Remove(tracker);
        }

        public static float GetReservoirMassKg(int worldId, Tag elementTag)
        {
            if (!elementTag.IsValid || worldId == ClusterManager.INVALID_WORLD_IDX || worldId < 0 || Trackers.Count == 0)
                return 0f;

            float totalKg = 0f;
            StaleBuffer.Clear();

            foreach (var tracker in Trackers)
            {
                if (tracker == null || tracker.gameObject == null)
                {
                    StaleBuffer.Add(tracker);
                    continue;
                }

                if (tracker.GetMyWorldId() != worldId)
                    continue;

                totalKg += tracker.GetStoredElementMassKg(elementTag);
            }

            if (StaleBuffer.Count > 0)
            {
                for (int i = 0; i < StaleBuffer.Count; i++)
                    Trackers.Remove(StaleBuffer[i]);
                StaleBuffer.Clear();
            }

            return totalKg;
        }
    }
}
