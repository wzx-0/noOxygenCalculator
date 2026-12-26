using System.Collections.Generic;
using HarmonyLib;
using OniRocketMiningTimerMod.Models;

namespace OniRocketMiningTimerMod.Adapters
{
    /// <summary>
    /// 从游戏内 HarvestablePOIClusterGridEntity 提取纯 C# 矿带快照，兼容 ONI U52~U60+ 签名。
    /// </summary>
    public static class SpacePoiDataExtractor
    {
        public static PoiMiningSnapshot Extract(HarvestablePOIClusterGridEntity poiEntity)
        {
            if (poiEntity == null)
                return null;

            var smi = poiEntity.GetSMI<HarvestablePOIStates.Instance>();
            HarvestablePOIConfigurator.HarvestablePOIInstanceConfiguration config = null;

            if (smi != null && smi.configuration != null)
            {
                config = smi.configuration;
            }
            else
            {
                var configurator = poiEntity.GetComponent<HarvestablePOIConfigurator>();
                if (configurator != null)
                {
                    config = Traverse.Create(configurator)
                        .Field("configuration")
                        .GetValue<HarvestablePOIConfigurator.HarvestablePOIInstanceConfiguration>();
                }
            }

            string name = !string.IsNullOrEmpty(poiEntity.Name)
                ? poiEntity.Name
                : poiEntity.GetProperName();

            var snapshot = new PoiMiningSnapshot
            {
                Name = name ?? string.Empty
            };

            // 读取当前星图格游离库存（StarmapHexCellInventory：初始游离资源 + 历史钻头溢出，不参与矿带再生）
            try
            {
                if (StarmapHexCellInventory.AllInventories != null &&
                    StarmapHexCellInventory.AllInventories.TryGetValue(poiEntity.Location, out var hexInv) &&
                    hexInv != null)
                {
                    snapshot.HexCellLiberatedMassKg = hexInv.TotalMass;
                }
            }
            catch
            {
                // 忽略旧版本或未初始化情况
            }

            if (config == null)
                return snapshot;

            try
            {
                snapshot.MaxCapacityKg = config.GetMaxCapacity();
                snapshot.FullRechargeSeconds = config.GetRechargeTime();
            }
            catch
            {
                // 保持 0，由计算引擎按不可再生安全兜底
            }

            if (smi != null)
            {
                try
                {
                    snapshot.CurrentCapacityKg = smi.poiCapacity;
                }
                catch
                {
                    snapshot.CurrentCapacityKg = Traverse.Create(smi).Field("_poiCapacity").GetValue<float>();
                }
            }
            else
            {
                snapshot.CurrentCapacityKg = snapshot.MaxCapacityKg;
            }

            try
            {
                Dictionary<SimHashes, float> weights = config.GetElementsWithWeights();
                if (weights != null)
                {
                    foreach (var kvp in weights)
                    {
                        if (kvp.Value <= 0f)
                            continue;

                        Element elem = ElementLoader.FindElementByHash(kvp.Key);
                        ElementMatterState matterState = ElementMatterState.Solid;
                        string displayName = kvp.Key.ToString();

                        if (elem != null)
                        {
                            if (elem.IsSolid)
                                matterState = ElementMatterState.Solid;
                            else if (elem.IsLiquid)
                                matterState = ElementMatterState.Liquid;
                            else
                                matterState = ElementMatterState.Gas;

                            string proper = elem.tag.ProperNameStripLink();
                            if (!string.IsNullOrEmpty(proper))
                                displayName = proper;
                            else if (!string.IsNullOrEmpty(elem.name))
                                displayName = elem.name;
                        }

                        snapshot.Elements.Add(new MiningElementShare(
                            kvp.Key.ToString(),
                            displayName,
                            matterState,
                            kvp.Value));
                    }
                }
            }
            catch
            {
                // 元素读取异常时保留空列表（计算引擎将按默认固态处理）
            }

            return snapshot;
        }
    }
}
