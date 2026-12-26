using System;
using System.Collections.Generic;
using System.Reflection;
using HarmonyLib;
using Klei.AI;
using OniRocketMiningTimerMod.Engine;
using OniRocketMiningTimerMod.Models;
using UnityEngine;

namespace OniRocketMiningTimerMod.Adapters
{
    /// <summary>
    /// 从游戏内 Clustercraft / CraftModuleInterface 提取火箭实时硬件、航速、驾驶/智控状态与目标矿带航线。
    /// </summary>
    public static class RocketMiningDataExtractor
    {
        private static readonly MethodInfo[] GetPathMethods = FindClusterGridGetPathMethods();

        public static RocketMiningSnapshot Extract(Clustercraft craft)
        {
            if (craft == null || craft.ModuleInterface == null)
                return null;

            CraftModuleInterface craftInterface = craft.ModuleInterface;
            var snapshot = new RocketMiningSnapshot
            {
                RocketName = !string.IsNullOrEmpty(craft.Name) ? craft.Name : craft.GetProperName(),
                DiamondConsumedPerHarvestKg = ReadDiamondConsumptionRatio(),
                IsInFlight = craft.Status == Clustercraft.CraftStatus.InFlight
            };

            // 1. 遍历所有模块：统计钻头前锥、各物态货舱、智控模块、乘员舱
            int drillCount = 0;
            float totalDiamondCap = 0f;
            float currentDiamond = 0f;
            float totalHarvestSpeed = 0f;
            float solidCap = 0f;
            float liquidCap = 0f;
            float gasCap = 0f;
            float solidCollectSpeed = 0f;
            float liquidCollectSpeed = 0f;
            float gasCollectSpeed = 0f;
            bool hasRoboPilot = false;
            bool roboPilotHasDataBanks = false;
            PassengerRocketModule passengerMod = craftInterface.GetPassengerModule();

            var modules = craftInterface.ClusterModules;
            if (modules != null)
            {
                for (int i = 0; i < modules.Count; i++)
                {
                    RocketModuleCluster mod = modules[i] != null ? modules[i].Get() : null;
                    if (mod == null)
                        continue;

                    // 钻头前锥
                    var harvestSmi = mod.GetSMI<ResourceHarvestModule.StatesInstance>();
                    if (harvestSmi != null)
                    {
                        drillCount++;
                        float speed = ReadHarvestSpeed(harvestSmi);
                        totalHarvestSpeed += speed;

                        Storage storage = mod.GetComponent<Storage>();
                        if (storage != null)
                        {
                            totalDiamondCap += storage.capacityKg > 0f
                                ? storage.capacityKg
                                : RocketMiningSnapshot.DefaultDrillconeDiamondCapacityKg;
                            currentDiamond += storage.GetAmountAvailable(SimHashes.Diamond.CreateTag());
                        }
                        else
                        {
                            totalDiamondCap += RocketMiningSnapshot.DefaultDrillconeDiamondCapacityKg;
                        }
                    }

                    // 货舱（严格对齐 RocketModuleHexCellCollector：太空采集只看 storage.Capacity()，不看 UserMaxCapacity）
                    var cargoBay = mod.GetComponent<CargoBayCluster>();
                    if (cargoBay != null)
                    {
                        float cap = cargoBay.storage != null ? cargoBay.storage.Capacity() : cargoBay.MaxCapacity;
                        if (cap > 0f)
                        {
                            var collectorSmi = mod.GetSMI<RocketModuleHexCellCollector.Instance>();
                            float collectSpeed = (collectorSmi != null && collectorSmi.def != null && collectorSmi.def.collectSpeed > 0f)
                                ? collectorSmi.def.collectSpeed
                                : (cap / RocketMiningSnapshot.DefaultCargoBayFillSeconds);

                            switch (cargoBay.storageType)
                            {
                                case CargoBay.CargoType.Solids:
                                    solidCap += cap;
                                    solidCollectSpeed += collectSpeed;
                                    break;
                                case CargoBay.CargoType.Liquids:
                                    liquidCap += cap;
                                    liquidCollectSpeed += collectSpeed;
                                    break;
                                case CargoBay.CargoType.Gasses:
                                    gasCap += cap;
                                    gasCollectSpeed += collectSpeed;
                                    break;
                            }
                        }
                    }

                    // 智控模块（强类型检查数据盘余量 > 1，兼容反射兜底）
                    if (!hasRoboPilot)
                    {
                        var roboMod = mod.GetComponent<RoboPilotModule>();
                        if (roboMod != null)
                        {
                            hasRoboPilot = true;
                            roboPilotHasDataBanks = roboMod.GetDataBanksStored() > 1f;
                        }
                        else if (HasRoboPilotComponent(mod.gameObject))
                        {
                            hasRoboPilot = true;
                            roboPilotHasDataBanks = true;
                        }
                    }

                    if (passengerMod == null)
                        passengerMod = mod.GetComponent<PassengerRocketModule>();
                }
            }

            if (!hasRoboPilot)
            {
                var primaryRobo = craftInterface.GetRobotPilotModule();
                if (primaryRobo != null)
                {
                    hasRoboPilot = true;
                    roboPilotHasDataBanks = primaryRobo.GetDataBanksStored() > 1f;
                }
            }

            snapshot.DrillconeCount = drillCount;
            snapshot.TotalDiamondCapacityKg = totalDiamondCap;
            snapshot.CurrentDiamondLoadedKg = currentDiamond;
            snapshot.TotalHarvestSpeedKgPerSec = totalHarvestSpeed;
            snapshot.SolidCargoCapacityKg = solidCap;
            snapshot.LiquidCargoCapacityKg = liquidCap;
            snapshot.GasCargoCapacityKg = gasCap;
            snapshot.SolidCollectSpeedKgPerSec = solidCollectSpeed;
            snapshot.LiquidCollectSpeedKgPerSec = liquidCollectSpeed;
            snapshot.GasCollectSpeedKgPerSec = gasCollectSpeed;
            snapshot.HasRoboPilot = hasRoboPilot;
            snapshot.RoboPilotHasDataBanks = roboPilotHasDataBanks;
            snapshot.HasPassengerModule = passengerMod != null;
            snapshot.HasMissionControlBuff = craft.controlStationBuffTimeRemaining > 0f;

            // 2. 检测指派/在舱且具备火箭驾驶技能特权的驾驶员与最高驾驶属性等级
            int maxPilotSkill = DetectPilotSkill(craft, passengerMod, out bool hasHumanPilot);
            snapshot.HasHumanPilot = hasHumanPilot;
            snapshot.PilotSkillLevel = maxPilotSkill;

            // 3. 基础航速与有效航速
            float enginePower = craftInterface.EnginePower;
            float totalBurden = craftInterface.TotalBurden;
            float baseSpeed = (enginePower > 0f && totalBurden > 0f) ? (enginePower / totalBurden) : 0f;
            snapshot.BaseSpeedHexPerCycle = baseSpeed;

            // 飞行中或纯智控火箭（无乘员舱）：Clustercraft.Speed 即为游戏真实航速
            bool isPureRoboPilot = passengerMod == null && hasRoboPilot && roboPilotHasDataBanks;
            if (snapshot.IsInFlight || isPureRoboPilot)
            {
                float liveSpeed = craft.Speed;
                if (liveSpeed > 0.0001f)
                {
                    snapshot.EffectiveSpeedHexPerCycle = liveSpeed;
                    snapshot.SpeedMultiplier = baseSpeed > 0.0001f ? (liveSpeed / baseSpeed) : 1f;
                    snapshot.SpeedSource = snapshot.IsInFlight ? RocketSpeedSource.LiveInFlight : RocketSpeedSource.RoboPilotOnly;
                }
            }

            if (snapshot.EffectiveSpeedHexPerCycle <= 0.0001f && baseSpeed > 0.0001f)
            {
                bool effectiveRobo = hasRoboPilot && roboPilotHasDataBanks;
                float mult = RocketMiningCalculator.ComputeGroundedSpeedMultiplier(
                    hasHumanPilot,
                    maxPilotSkill,
                    effectiveRobo,
                    out RocketSpeedSource src,
                    passengerMod != null,
                    snapshot.HasMissionControlBuff);
                snapshot.SpeedMultiplier = mult;
                snapshot.EffectiveSpeedHexPerCycle = baseSpeed * mult;
                snapshot.SpeedSource = src;
            }

            // 4. 解析目标太空矿带与单程最短星图格数
            ResolveTargetPoiAndDistance(craft, craftInterface, snapshot);
            return snapshot;
        }

        private static void ResolveTargetPoiAndDistance(
            Clustercraft craft,
            CraftModuleInterface craftInterface,
            RocketMiningSnapshot snapshot)
        {
            ClusterDestinationSelector selector = craftInterface.GetClusterDestinationSelector();
            if (selector == null)
                return;

            AxialI destHex = selector.GetDestination();
            HarvestablePOIClusterGridEntity poi = RocketTargetResolver.FindSpacePoiAtLocation(destHex);

            AxialI originHex = craft.Location;
            AxialI poiHex = destHex;

            // 若火箭正在返航或处于循环往返任务中，当前目的地可能是母星发射台，此时回溯往返的矿带坐标
            var rocketSelector = selector as RocketClusterDestinationSelector;
            if (rocketSelector != null)
            {
                AxialI prevHex = ReadPrevDestination(rocketSelector, originHex);
                bool hasLaunchPadOrigin = TryReadPrevLaunchPadLocation(rocketSelector, out AxialI padHex);
                if (poi == null)
                {
                    var prevPoi = RocketTargetResolver.FindSpacePoiAtLocation(prevHex);
                    if (prevPoi != null)
                    {
                        poi = prevPoi;
                        poiHex = prevHex;
                        originHex = destHex;
                    }
                }
                else if (craft.Status != Clustercraft.CraftStatus.Grounded)
                {
                    // 火箭正在飞往矿带途中或悬停：优先使用起飞发射台母星坐标，其次校验包含小行星的 m_prevDestination
                    if (hasLaunchPadOrigin && padHex != poiHex)
                    {
                        originHex = padHex;
                    }
                    else if (IsValidAsteroidOrigin(prevHex, poiHex))
                    {
                        originHex = prevHex;
                    }
                }
            }

            // 若停靠在地面发射台，确保 originHex 为当前母星所在星图坐标
            if (craft.Status == Clustercraft.CraftStatus.Grounded)
            {
                originHex = craft.Location;
            }

            if (poi == null)
                return;

            snapshot.HasDestinationPoi = true;
            snapshot.TargetPoi = SpacePoiDataExtractor.Extract(poi);

            // 若停靠在地面且当前目的地就是目标矿带，优先直接取 ClusterTraveler.CurrentPath 与游戏星图显示完全一致
            int oneWayHexes = -1;
            if (craft.Status == Clustercraft.CraftStatus.Grounded && destHex == poiHex)
            {
                var traveler = craft.GetComponent<ClusterTraveler>();
                if (traveler != null && traveler.CurrentPath != null && traveler.CurrentPath.Count > 0)
                    oneWayHexes = traveler.CurrentPath.Count;
            }

            snapshot.OneWayHexDistance = oneWayHexes >= 0
                ? oneWayHexes
                : ComputeShortestPathHexes(originHex, poiHex, selector);
        }

        private static bool IsValidAsteroidOrigin(AxialI candidate, AxialI poiHex)
        {
            if (candidate == poiHex)
                return false;
            if (ClusterGrid.Instance == null || !ClusterGrid.Instance.IsValidCell(candidate))
                return false;
            return ClusterGrid.Instance.GetAsteroidAtCell(candidate) != null;
        }

        private static bool TryReadPrevLaunchPadLocation(RocketClusterDestinationSelector selector, out AxialI location)
        {
            location = default;
            try
            {
                var trav = Traverse.Create(selector);
                var padRefField = trav.Field("m_prevLaunchPad");
                if (padRefField.FieldExists())
                {
                    var padRef = padRefField.GetValue<Ref<LaunchPad>>();
                    LaunchPad pad = padRef != null ? padRef.Get() : null;
                    if (pad != null)
                    {
                        location = pad.GetMyWorldLocation();
                        return true;
                    }
                }
            }
            catch
            {
                // 忽略字段差异
            }

            return false;
        }

        private static AxialI ReadPrevDestination(RocketClusterDestinationSelector selector, AxialI fallback)
        {
            try
            {
                var trav = Traverse.Create(selector);
                var prevField = trav.Field("m_prevDestination");
                if (prevField.FieldExists())
                    return prevField.GetValue<AxialI>();
            }
            catch
            {
                // 忽略字段差异
            }

            return fallback;
        }

        private static int ComputeShortestPathHexes(AxialI start, AxialI end, ClusterDestinationSelector selector)
        {
            if (start == end)
                return 0;

            if (ClusterGrid.Instance != null)
            {
                try
                {
                    List<AxialI> directPath = ClusterGrid.Instance.GetPath(start, end, selector);
                    if (directPath != null && directPath.Count > 0)
                        return directPath.Count;
                }
                catch
                {
                    // 降级到反射重载
                }
            }

            if (ClusterGrid.Instance != null && GetPathMethods != null)
            {
                for (int i = 0; i < GetPathMethods.Length; i++)
                {
                    MethodInfo method = GetPathMethods[i];
                    try
                    {
                        ParameterInfo[] ps = method.GetParameters();
                        object[] args = BuildGetPathArgs(ps, start, end, selector);
                        if (args == null)
                            continue;

                        if (method.Invoke(ClusterGrid.Instance, args) is List<AxialI> path && path.Count > 0)
                            return path.Count;
                    }
                    catch
                    {
                        // 尝试下一个重载或降级到六边形曼哈顿距离
                    }
                }
            }

            return ComputeAxialDistance(start, end);
        }

        private static int ComputeAxialDistance(AxialI a, AxialI b)
        {
            int dq = a.q - b.q;
            int dr = a.r - b.r;
            return (Math.Abs(dq) + Math.Abs(dr) + Math.Abs(dq + dr)) / 2;
        }

        private static object[] BuildGetPathArgs(ParameterInfo[] ps, AxialI start, AxialI end, ClusterDestinationSelector selector)
        {
            if (ps == null || ps.Length < 3)
                return null;

            if (ps[0].ParameterType != typeof(AxialI) || ps[1].ParameterType != typeof(AxialI))
                return null;

            var args = new object[ps.Length];
            args[0] = start;
            args[1] = end;

            for (int i = 2; i < ps.Length; i++)
            {
                Type pt = ps[i].ParameterType;
                if (typeof(ClusterDestinationSelector).IsAssignableFrom(pt))
                {
                    args[i] = selector;
                }
                else if (pt == typeof(string).MakeByRefType())
                {
                    args[i] = null;
                }
                else if (pt == typeof(bool))
                {
                    args[i] = false;
                }
                else if (ps[i].HasDefaultValue)
                {
                    args[i] = ps[i].DefaultValue;
                }
                else
                {
                    return null;
                }
            }

            return args;
        }

        private static MethodInfo[] FindClusterGridGetPathMethods()
        {
            try
            {
                var all = typeof(ClusterGrid).GetMethods(BindingFlags.Public | BindingFlags.Instance);
                var matched = new List<MethodInfo>();
                for (int i = 0; i < all.Length; i++)
                {
                    if (string.Equals(all[i].Name, "GetPath", StringComparison.Ordinal) &&
                        typeof(List<AxialI>).IsAssignableFrom(all[i].ReturnType))
                    {
                        matched.Add(all[i]);
                    }
                }
                return matched.ToArray();
            }
            catch
            {
                return Array.Empty<MethodInfo>();
            }
        }

        private static int DetectPilotSkill(Clustercraft craft, PassengerRocketModule passengerMod, out bool hasHumanPilot)
        {
            hasHumanPilot = false;
            int maxSkill = 0;

            if (passengerMod == null)
                return 0;

            // 若乘员舱内部世界已初始化且没有建造火箭控制台，则复制人无法驾驶
            WorldContainer interiorWorld = ResolveInteriorWorld(craft);
            try
            {
                if (interiorWorld != null && Components.RocketControlStations != null)
                {
                    var stations = Components.RocketControlStations.GetWorldItems(interiorWorld.id);
                    if (stations == null || stations.Count == 0)
                        return 0;
                }
            }
            catch
            {
                // 忽略控制台列表检查异常
            }

            var spaceNavAttr = Db.Get()?.Attributes?.SpaceNavigation;
            var pilotPerk = Db.Get()?.SkillPerks?.CanUseRocketControlStation;

            // A. 检查乘员舱指派列表中的具备驾驶技能特权的复制人（火箭停靠地面尚未登舱时也能准确识别）
            try
            {
                var groupController = passengerMod.GetComponent<AssignmentGroupController>();
                if (groupController != null)
                {
                    var members = groupController.GetMembers();
                    if (members != null)
                    {
                        for (int i = 0; i < members.Count; i++)
                        {
                            IAssignableIdentity identity = members[i];
                            if (identity == null)
                                continue;

                            MinionIdentity minion = ResolveMinionIdentity(identity);
                            if (minion != null && HasPilotPerk(minion, pilotPerk))
                            {
                                hasHumanPilot = true;
                                int lv = ReadSpaceNavigationLevel(minion, spaceNavAttr);
                                if (lv > maxSkill)
                                    maxSkill = lv;
                            }
                        }
                    }
                }
            }
            catch
            {
                // 忽略指派列表读取异常
            }

            // B. 检查火箭乘员舱内部世界的在舱合格驾驶员
            try
            {
                if (interiorWorld != null && Components.LiveMinionIdentities != null)
                {
                    var crew = Components.LiveMinionIdentities.GetWorldItems(interiorWorld.id);
                    if (crew != null)
                    {
                        for (int i = 0; i < crew.Count; i++)
                        {
                            MinionIdentity minion = crew[i];
                            if (minion == null || !HasPilotPerk(minion, pilotPerk))
                                continue;

                            hasHumanPilot = true;
                            int lv = ReadSpaceNavigationLevel(minion, spaceNavAttr);
                            if (lv > maxSkill)
                                maxSkill = lv;
                        }
                    }
                }
            }
            catch
            {
                // 忽略内部世界检查异常
            }

            return maxSkill;
        }

        private static bool HasPilotPerk(MinionIdentity minion, Database.SkillPerk pilotPerk)
        {
            if (minion == null)
                return false;
            if (pilotPerk == null)
                return true;

            try
            {
                var resume = minion.GetComponent<MinionResume>();
                return resume != null && resume.HasPerk(pilotPerk);
            }
            catch
            {
                return false;
            }
        }

        private static MinionIdentity ResolveMinionIdentity(IAssignableIdentity assignable)
        {
            if (assignable is MinionIdentity direct)
                return direct;

            if (assignable is MinionAssignablesProxy proxy)
            {
                GameObject targetGo = proxy.GetTargetGameObject();
                if (targetGo != null)
                    return targetGo.GetComponent<MinionIdentity>();
            }

            return null;
        }

        private static int ReadSpaceNavigationLevel(MinionIdentity minion, Klei.AI.Attribute spaceNavAttr)
        {
            if (minion == null || spaceNavAttr == null)
                return 0;

            try
            {
                AttributeInstance inst = minion.GetAttributes()?.Get(spaceNavAttr);
                if (inst != null)
                    return Mathf.Max(0, Mathf.RoundToInt(inst.GetTotalValue()));
            }
            catch
            {
                // 忽略属性读取异常
            }

            return 0;
        }

        private static WorldContainer ResolveInteriorWorld(Clustercraft craft)
        {
            if (craft == null || craft.ModuleInterface == null)
                return null;

            try
            {
                var world = craft.ModuleInterface.GetInteriorWorld();
                if (world != null)
                    return world;
            }
            catch
            {
                // 兼容不同版本
            }

            return craft.GetComponent<WorldContainer>();
        }

        private static bool HasRoboPilotComponent(GameObject go)
        {
            if (go == null)
                return false;

            if (go.GetComponent("RoboPilotModule") != null)
                return true;

            var components = go.GetComponents<Component>();
            if (components != null)
            {
                for (int i = 0; i < components.Length; i++)
                {
                    var comp = components[i];
                    if (comp != null &&
                        comp.GetType().Name.IndexOf("RoboPilot", StringComparison.OrdinalIgnoreCase) >= 0)
                    {
                        return true;
                    }
                }
            }

            return false;
        }

        private static float ReadHarvestSpeed(ResourceHarvestModule.StatesInstance smi)
        {
            try
            {
                if (smi != null && smi.def != null && smi.def.harvestSpeed > 0f)
                    return smi.def.harvestSpeed;
            }
            catch
            {
                // 降级到默认速率
            }

            return RocketMiningSnapshot.DefaultDrillconeHarvestSpeedKgPerSec;
        }

        private static float ReadDiamondConsumptionRatio()
        {
            try
            {
                var f = AccessTools.Field(typeof(NoseconeHarvestConfig), "DIAMOND_CONSUMED_PER_HARVEST_KG");
                if (f != null && f.IsStatic && f.GetValue(null) is float v && v > 0.0001f)
                    return v;
            }
            catch
            {
                // 使用原版固定值 0.05 (5%)
            }

            return RocketMiningSnapshot.DefaultDiamondConsumedPerHarvestKg;
        }
    }
}
