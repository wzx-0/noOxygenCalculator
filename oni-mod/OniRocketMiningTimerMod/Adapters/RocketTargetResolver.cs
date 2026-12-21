using System.Collections.Generic;
using UnityEngine;

namespace OniRocketMiningTimerMod.Adapters
{
    /// <summary>
    /// 统一解析玩家选中的游戏对象所对应的太空矿带或火箭实体。
    /// 支持点击：星图矿带、发射台、任意火箭模块（含乘员舱/钻头前锥）、星图火箭实体、舱内火箭控制台。
    /// </summary>
    public static class RocketTargetResolver
    {
        public static HarvestablePOIClusterGridEntity ResolveSpacePoi(GameObject target)
        {
            if (target == null)
                return null;

            return target.GetComponent<HarvestablePOIClusterGridEntity>();
        }

        public static Clustercraft ResolveClustercraft(GameObject target)
        {
            if (target == null)
                return null;

            // 1. 直接选中星图火箭实体
            var craft = target.GetComponent<Clustercraft>();
            if (craft != null)
                return craft;

            // 2. 选中挂载了 CraftModuleInterface 的对象
            var craftInterface = target.GetComponent<CraftModuleInterface>();
            if (craftInterface != null)
            {
                craft = craftInterface.GetComponent<Clustercraft>();
                if (craft != null)
                    return craft;
            }

            // 3. 选中火箭发射台（提取当前停靠的火箭）
            var launchPad = target.GetComponent<LaunchPad>();
            if (launchPad != null)
            {
                var landedRocket = launchPad.LandedRocket;
                if (landedRocket != null && landedRocket.CraftInterface != null)
                    return landedRocket.CraftInterface.GetComponent<Clustercraft>();
                return null;
            }

            // 4. 选中任意火箭模块（货舱、引擎、乘员舱、钻头前锥等）
            var module = target.GetComponent<RocketModuleCluster>() ?? target.GetComponentInParent<RocketModuleCluster>();
            if (module != null && module.CraftInterface != null)
                return module.CraftInterface.GetComponent<Clustercraft>();

            // 5. 选中乘员舱内部的火箭控制台
            var controlStation = target.GetComponent<RocketControlStation>();
            if (controlStation != null)
            {
                WorldContainer world = controlStation.GetMyWorld();
                if (world != null)
                    return world.GetComponent<Clustercraft>();
            }

            return null;
        }

        /// <summary>
        /// 判断给定火箭是否装配了至少一个钻头前锥（ResourceHarvestModule）。
        /// </summary>
        public static bool HasDrillcone(Clustercraft craft)
        {
            if (craft == null || craft.ModuleInterface == null)
                return false;

            var modules = craft.ModuleInterface.ClusterModules;
            if (modules == null)
                return false;

            for (int i = 0; i < modules.Count; i++)
            {
                var mod = modules[i] != null ? modules[i].Get() : null;
                if (mod != null && mod.GetSMI<ResourceHarvestModule.StatesInstance>() != null)
                    return true;
            }

            return false;
        }

        /// <summary>
        /// 在星图指定六边格查找可开采太空矿带实体。
        /// </summary>
        public static HarvestablePOIClusterGridEntity FindSpacePoiAtLocation(AxialI location)
        {
            if (ClusterGrid.Instance == null)
                return null;

            List<ClusterGridEntity> entities = ClusterGrid.Instance.GetEntitiesOfLayerAtCell(location, EntityLayer.POI);
            if (entities == null || entities.Count == 0)
                return null;

            for (int i = 0; i < entities.Count; i++)
            {
                if (entities[i] is HarvestablePOIClusterGridEntity poi)
                    return poi;
            }

            return null;
        }
    }
}
