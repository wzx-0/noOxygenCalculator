using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Reflection.Emit;
using HarmonyLib;
using UnityEngine;

namespace OniPersonalQoLPack.Modules.RotateEverything
{
    /// <summary>
    /// 全建筑自由旋转（替代 Rotate Everything 1715709940）：
    /// 1. 保留全部 24 处旋转与朝向修正补丁（元素转换器、释放器、门禁、洗手方向、展示台、发电机、牧场/剪毛站、风扇、扫地机、手压泵、吸顶灯光照渲染）；
    /// 2. 顺带修复原 Mod 的两处小缺陷：液体建筑 ViewMode 误设为 Power.ID 修正为 LiquidConduits.ID；ElementDropper 补齐 Rotatable 判空保护。
    /// </summary>
    internal static class RotateEverythingModule
    {
        public static void Register(Harmony harmony)
        {
            ModEntry.PatchClasses(harmony,
                typeof(Patch_BuildingTemplates_CreateBuildingDef),
                typeof(Patch_ElementConverter_ConvertMass),
                typeof(Patch_BuildingElementEmitter_UpdateSimState),
                typeof(Patch_ElementDropper_OnStorageChanged),
                typeof(Patch_AccessControl_RegisterInGrid),
                typeof(Patch_AccessControl_SetGridRestrictions),
                typeof(Patch_DirectionControl_SetAllowedDirection),
                typeof(Patch_ReceptacleSideScreen_ValidRotationForDeposit),
                typeof(Patch_SingleEntityReceptacle_PositionOccupyingObject),
                typeof(Patch_EnergyGenerator_Emit),
                typeof(Patch_RanchStationConfig_DoPostConfigureComplete),
                typeof(Patch_ShearingStationConfig_DoPostConfigureComplete),
                typeof(Patch_LiquidCooledFan_EmitContents),
                typeof(Patch_ReturnToChargeStationStates_InitializeStates),
                typeof(Patch_SweepBotStation_MakeNewSweepBot_Delegate),
                typeof(Patch_PumpingStationGuide_GetDepthAvailable),
                typeof(Patch_PumpingStationGuide_OccupyArea),
                typeof(Patch_LiquidPumpingStation_Sim200ms),
                typeof(Patch_LiquidPumpingStation_RegisterListenersToCellChanges),
                typeof(Patch_PumpingStationGuide_RefreshTint),
                typeof(Patch_Light2D_OnSpawn),
                typeof(Patch_Rotatable_SetOrientation),
                typeof(Patch_LightShapePreview_Update),
                typeof(Patch_DiscreteShadowCaster_GetVisibleCells),
                typeof(Patch_LightBuffer_LateUpdate));
        }

        private static object GetInstanceAttr(Type type, object instance, string fieldName)
        {
            return type.GetField(fieldName, BindingFlags.Instance | BindingFlags.Static | BindingFlags.Public | BindingFlags.NonPublic)?.GetValue(instance);
        }

        [HarmonyPatch(typeof(BuildingTemplates), nameof(BuildingTemplates.CreateBuildingDef))]
        private static class Patch_BuildingTemplates_CreateBuildingDef
        {
            private static void Postfix(BuildingDef __result)
            {
                if (__result == null)
                    return;

                if (__result.CheckRequiresGasInput() || __result.CheckRequiresGasOutput())
                    __result.ViewMode = OverlayModes.GasConduits.ID;
                else if (__result.CheckRequiresLiquidInput() || __result.CheckRequiresLiquidOutput())
                    __result.ViewMode = OverlayModes.LiquidConduits.ID;
                else if (__result.CheckRequiresPowerInput() || __result.CheckRequiresPowerOutput())
                    __result.ViewMode = OverlayModes.Power.ID;

                if (__result.BuildLocationRule != BuildLocationRule.Tile)
                    __result.PermittedRotations = PermittedRotations.FlipH;

                string id = __result.PrefabID;
                if (id.Contains("CeilingLight") ||
                    id == "BunkerDoor" ||
                    id == "ManualPressureDoor" ||
                    id == "PressureDoor" ||
                    id == "InsulatedPressureDoor" ||
                    id == "BlastDoor")
                {
                    __result.PermittedRotations = PermittedRotations.R360;
                }
            }
        }

        [HarmonyPatch(typeof(ElementConverter), "ConvertMass")]
        private static class Patch_ElementConverter_ConvertMass
        {
            private static void Prefix(ElementConverter __instance, out ElementConverter.OutputElement[] __state)
            {
                var rot = __instance.GetComponent<Rotatable>();
                if (rot != null && rot.GetOrientation() != Orientation.Neutral && __instance.outputElements != null)
                {
                    __state = __instance.outputElements;
                    var arr = new ElementConverter.OutputElement[__state.Length];
                    var b = __instance.GetComponent<Building>();
                    bool evenFlipH = b != null && b.Def.WidthInCells % 2 == 0 && rot.GetOrientation() == Orientation.FlipH;

                    for (int i = 0; i < __state.Length; i++)
                    {
                        arr[i] = __state[i];
                        var rotated = rot.GetRotatedOffset(new Vector3(arr[i].outputElementOffset.x, arr[i].outputElementOffset.y, 0f));
                        if (evenFlipH)
                            rotated.x -= 0.5f;
                        arr[i].outputElementOffset = new Vector2(rotated.x, rotated.y);
                    }

                    __instance.outputElements = arr;
                }
                else
                {
                    __state = null;
                }
            }

            private static void Postfix(ElementConverter __instance, ElementConverter.OutputElement[] __state)
            {
                if (__state != null)
                    __instance.outputElements = __state;
            }
        }

        [HarmonyPatch(typeof(BuildingElementEmitter), "UpdateSimState")]
        private static class Patch_BuildingElementEmitter_UpdateSimState
        {
            private static void Prefix(BuildingElementEmitter __instance, out Vector2? __state)
            {
                var rot = __instance.GetComponent<Rotatable>();
                if (rot != null && rot.GetOrientation() != Orientation.Neutral)
                {
                    __state = __instance.modifierOffset;
                    var rotated = rot.GetRotatedOffset(new Vector3(__state.Value.x, __state.Value.y, 0f));
                    var b = __instance.GetComponent<Building>();
                    if (b != null && b.Def.WidthInCells % 2 == 0 && rot.GetOrientation() == Orientation.FlipH)
                        rotated.x -= 0.5f;
                    __instance.modifierOffset = new Vector2(rotated.x, rotated.y);
                }
                else
                {
                    __state = null;
                }
            }

            private static void Postfix(BuildingElementEmitter __instance, Vector2? __state)
            {
                if (__state.HasValue)
                    __instance.modifierOffset = __state.Value;
            }
        }

        [HarmonyPatch(typeof(ElementDropper), "OnStorageChanged")]
        private static class Patch_ElementDropper_OnStorageChanged
        {
            private static bool Prefix(ElementDropper __instance)
            {
                var storage = GetInstanceAttr(typeof(ElementDropper), __instance, "storage") as Storage;
                if (storage == null)
                    return true;

                if (storage.GetMassAvailable(__instance.emitTag) >= __instance.emitMass)
                {
                    Vector3 offset = __instance.emitOffset;
                    var rot = __instance.GetComponent<Rotatable>();
                    if (rot != null && __instance.emitMass > 0f && __instance.emitTag != GameTags.Void)
                    {
                        offset = rot.GetRotatedOffset(offset);
                        var b = __instance.GetComponent<Building>();
                        if (b != null && b.Def.WidthInCells % 2 == 0 && rot.GetOrientation() == Orientation.FlipH)
                            offset.x -= 0.5f;
                    }
                    storage.DropSome(__instance.emitTag, __instance.emitMass, false, false, offset, true, true);
                }
                return false;
            }
        }

        [HarmonyPatch(typeof(AccessControl), "RegisterInGrid")]
        private static class Patch_AccessControl_RegisterInGrid
        {
            private static IEnumerable<CodeInstruction> Transpiler(IEnumerable<CodeInstruction> instructions)
            {
                var getOrient = AccessTools.Method(typeof(Rotatable), nameof(Rotatable.GetOrientation));
                var replacement = AccessTools.Method(typeof(Patch_AccessControl_RegisterInGrid), nameof(GetOrientationForAccessControl));
                foreach (var instr in instructions)
                {
                    if (instr.Calls(getOrient))
                        yield return new CodeInstruction(OpCodes.Call, replacement);
                    else
                        yield return instr;
                }
            }

            public static Orientation GetOrientationForAccessControl(Rotatable rot)
            {
                var o = rot.GetOrientation();
                return (o == Orientation.R90 || o == Orientation.R270) ? Orientation.R90 : Orientation.Neutral;
            }
        }

        [HarmonyPatch(typeof(AccessControl), "SetGridRestrictions")]
        private static class Patch_AccessControl_SetGridRestrictions
        {
            private static void Prefix(AccessControl __instance, ref AccessControl.Permission permission)
            {
                var rot = __instance.GetComponent<Rotatable>();
                if (rot == null)
                    return;

                var o = rot.GetOrientation();
                if (o == Orientation.FlipH || o == Orientation.FlipV || o == Orientation.R180 || o == Orientation.R270)
                {
                    if (permission == AccessControl.Permission.GoLeft)
                        permission = AccessControl.Permission.GoRight;
                    else if (permission == AccessControl.Permission.GoRight)
                        permission = AccessControl.Permission.GoLeft;
                }
            }
        }

        [HarmonyPatch(typeof(DirectionControl), "SetAllowedDirection")]
        private static class Patch_DirectionControl_SetAllowedDirection
        {
            private static void Postfix(DirectionControl __instance, ref WorkableReactable.AllowedDirection new_direction)
            {
                var anim = __instance.GetComponent<KBatchedAnimController>();
                var rot = __instance.GetComponent<Rotatable>();
                if (anim == null || rot == null || rot.GetOrientation() != Orientation.FlipH)
                    return;

                if (new_direction == WorkableReactable.AllowedDirection.Left)
                {
                    anim.SetSymbolVisiblity("arrow_left", false);
                    anim.SetSymbolVisiblity("arrow_right", true);
                    anim.SetSymbolVisiblity("arrow2", false);
                }
                else if (new_direction == WorkableReactable.AllowedDirection.Right)
                {
                    anim.SetSymbolVisiblity("arrow_left", true);
                    anim.SetSymbolVisiblity("arrow_right", false);
                    anim.SetSymbolVisiblity("arrow2", false);
                }
            }
        }

        [HarmonyPatch(typeof(ReceptacleSideScreen), "ValidRotationForDeposit")]
        private static class Patch_ReceptacleSideScreen_ValidRotationForDeposit
        {
            private static bool Prefix(ReceptacleSideScreen __instance, SingleEntityReceptacle.ReceptacleDirection depositDir, ref bool __result)
            {
                var rec = GetInstanceAttr(typeof(ReceptacleSideScreen), __instance, "targetReceptacle") as SingleEntityReceptacle;
                if (rec != null)
                {
                    __result = rec.rotatable == null
                        || (int)rec.Direction == 3
                        || (int)depositDir == 3
                        || depositDir == rec.Direction;
                    return false;
                }
                return true;
            }
        }

        [HarmonyPatch(typeof(SingleEntityReceptacle), "PositionOccupyingObject")]
        private static class Patch_SingleEntityReceptacle_PositionOccupyingObject
        {
            private static void Postfix(SingleEntityReceptacle __instance)
            {
                if (__instance.rotatable == null || __instance.Occupant == null || __instance.GetComponent<ItemPedestal>() == null)
                    return;

                var anim = __instance.Occupant.GetComponent<KBatchedAnimController>();
                if (anim == null)
                    return;

                var o = __instance.rotatable.GetOrientation();
                if (__instance.rotatable.permittedRotations == PermittedRotations.FlipH ||
                    __instance.rotatable.permittedRotations == PermittedRotations.FlipV)
                {
                    anim.FlipX = o == Orientation.FlipH;
                    anim.FlipY = o == Orientation.FlipV;
                }
                else
                {
                    anim.Rotation = __instance.rotatable.GetVisualizerRotation();
                }
            }
        }

        [HarmonyPatch(typeof(EnergyGenerator), "Emit")]
        private static class Patch_EnergyGenerator_Emit
        {
            private static bool Prefix(EnergyGenerator __instance, ref EnergyGenerator.OutputItem output)
            {
                var rot = __instance.GetComponent<Rotatable>();
                if (rot != null && rot.GetOrientation() != Orientation.Neutral)
                    output.emitOffset = rot.GetRotatedCellOffset(output.emitOffset);
                return true;
            }
        }

        [HarmonyPatch(typeof(RanchStationConfig), nameof(RanchStationConfig.DoPostConfigureComplete))]
        private static class Patch_RanchStationConfig_DoPostConfigureComplete
        {
            private static void Postfix(GameObject go)
            {
                var def = go.GetDef<RanchStation.Def>();
                if (def == null)
                    return;

                def.GetTargetRanchCell = smi =>
                {
                    if (smi.IsNullOrStopped())
                        return Grid.InvalidCell;

                    int cell = Grid.PosToCell(smi.transform.GetPosition());
                    var rot = smi.GetComponent<Rotatable>();
                    return (rot != null && rot.GetOrientation() == Orientation.FlipH) ? cell : Grid.CellRight(cell);
                };
            }
        }

        [HarmonyPatch(typeof(ShearingStationConfig), nameof(ShearingStationConfig.DoPostConfigureComplete))]
        private static class Patch_ShearingStationConfig_DoPostConfigureComplete
        {
            private static void Postfix(GameObject go)
            {
                var def = go.GetDef<RanchStation.Def>();
                if (def == null)
                    return;

                def.OnRanchCompleteCb = (creature_go, rancher_wb) =>
                {
                    var shearable = creature_go.GetSMI<IShearable>();
                    if (shearable == null)
                        return;

                    var drop = shearable.GetItemDroppedOnShear();
                    var creaturePe = creature_go.GetComponent<PrimaryElement>();
                    var itemGo = Util.KInstantiate(Assets.GetPrefab(drop.first));
                    int cell = Grid.CellLeft(Grid.PosToCell(rancher_wb.gameObject));

                    var ranchable = creature_go.GetSMI<RanchableMonitor.Instance>();
                    var targetStation = ranchable?.TargetRanchStation;
                    if (targetStation != null)
                    {
                        var rot = targetStation.GetComponent<Rotatable>();
                        if (rot != null && rot.GetOrientation() == Orientation.FlipH)
                            cell = Grid.CellRight(Grid.PosToCell(rancher_wb.gameObject));
                    }

                    itemGo.transform.SetPosition(Grid.CellToPosCCC(cell, Grid.SceneLayer.Ore));
                    var pe = itemGo.GetComponent<PrimaryElement>();
                    pe.Temperature = creaturePe.Temperature;
                    pe.Mass = drop.second;
                    pe.AddDisease(creaturePe.DiseaseIdx, creaturePe.DiseaseCount, "Shearing");
                    itemGo.SetActive(true);

                    var vel = new Vector2(UnityEngine.Random.Range(-1f, 1f), UnityEngine.Random.value * 2f + 2f);
                    if (GameComps.Fallers.Has(itemGo))
                        GameComps.Fallers.Remove(itemGo);
                    GameComps.Fallers.Add(itemGo, vel);
                    shearable.Shear();
                };
            }
        }

        [HarmonyPatch(typeof(LiquidCooledFan), "EmitContents")]
        private static class Patch_LiquidCooledFan_EmitContents
        {
            private static bool Prefix(LiquidCooledFan __instance)
            {
                var gasStorage = __instance.gasStorage;
                if (gasStorage == null || gasStorage.items.Count == 0)
                    return false;

                float maxMass = 0.1f;
                PrimaryElement best = null;
                for (int i = 0; i < gasStorage.items.Count; i++)
                {
                    var pe = gasStorage.items[i].GetComponent<PrimaryElement>();
                    if (pe != null && pe.Mass > maxMass && pe.Element.IsGas)
                    {
                        best = pe;
                        maxMass = pe.Mass;
                    }
                }

                if (best != null)
                {
                    int above = Grid.CellAbove(Grid.PosToCell(__instance.gameObject));
                    var rot = __instance.GetComponent<Rotatable>();
                    int emitCell = (rot != null && rot.GetOrientation() == Orientation.FlipH) ? above : Grid.CellRight(above);
                    SimMessages.AddRemoveSubstance(emitCell, ElementLoader.GetElementIndex(best.ElementID),
                        CellEventLogger.Instance.ExhaustSimUpdate, best.Mass, best.Temperature, best.DiseaseIdx, best.DiseaseCount);
                    gasStorage.ConsumeIgnoringDisease(best.gameObject);
                }

                return false;
            }
        }

        [HarmonyPatch(typeof(ReturnToChargeStationStates), nameof(ReturnToChargeStationStates.InitializeStates))]
        private static class Patch_ReturnToChargeStationStates_InitializeStates
        {
            private static void Postfix(ReturnToChargeStationStates __instance)
            {
                __instance.chargingstates.Enter(smi =>
                {
                    var locker = __instance.GetSweepLocker(smi);
                    if (locker != null)
                    {
                        var rot = locker.GetComponent<Rotatable>();
                        if (rot != null && rot.GetOrientation() == Orientation.FlipH)
                        {
                            var pos = smi.transform.GetPosition();
                            pos.z = Grid.GetLayerZ(Grid.SceneLayer.Creatures);
                            smi.transform.SetPosition(pos);
                            smi.master.GetComponent<Facing>()?.Face(pos + Vector3.left);
                        }
                    }
                });
            }
        }

        [HarmonyPatch]
        private static class Patch_SweepBotStation_MakeNewSweepBot_Delegate
        {
            private static bool Prepare() => TargetMethod() != null;

            private static MethodBase TargetMethod()
            {
                var nested = typeof(SweepBotStation).GetNestedTypes(BindingFlags.Public | BindingFlags.NonPublic)
                    .FirstOrDefault(t => t.Name.Contains("<>c__DisplayClass") &&
                        t.GetMethods(BindingFlags.Instance | BindingFlags.NonPublic).Any(m => m.Name.Contains("<MakeNewSweepBot>b__")));
                return nested?.GetMethods(BindingFlags.Instance | BindingFlags.NonPublic)
                    .FirstOrDefault(m => m.Name.Contains("<MakeNewSweepBot>b__"));
            }

            private static IEnumerable<CodeInstruction> Transpiler(IEnumerable<CodeInstruction> instructions)
            {
                var cellRight = AccessTools.Method(typeof(Grid), nameof(Grid.CellRight));
                var myMethod = AccessTools.Method(typeof(Patch_SweepBotStation_MakeNewSweepBot_Delegate), nameof(GetSweepBotSpawnCell));
                foreach (var instr in instructions)
                {
                    if (instr.Calls(cellRight))
                        instr.operand = myMethod;
                    yield return instr;
                }
            }

            public static int GetSweepBotSpawnCell(int stationCell)
            {
                var go = Grid.Objects[stationCell, (int)ObjectLayer.Building];
                if (go != null)
                {
                    var rot = go.GetComponent<Rotatable>();
                    if (rot != null && rot.GetOrientation() == Orientation.FlipH)
                        return Grid.CellLeft(stationCell);
                }
                return Grid.CellRight(stationCell);
            }
        }

        [HarmonyPatch(typeof(PumpingStationGuide), nameof(PumpingStationGuide.GetDepthAvailable))]
        private static class Patch_PumpingStationGuide_GetDepthAvailable
        {
            private static bool Prefix(int root_cell, GameObject pump, ref int __result)
            {
                var rot = pump != null ? pump.GetComponent<Rotatable>() : null;
                if (rot == null || rot.GetOrientation() == Orientation.Neutral)
                    return true;

                int depth = 0;
                for (int i = 1; i <= 4; i++)
                {
                    int c1 = Grid.OffsetCell(root_cell, rot.GetRotatedCellOffset(new CellOffset(0, -i)));
                    int c2 = Grid.OffsetCell(root_cell, rot.GetRotatedCellOffset(new CellOffset(1, -i)));
                    if (!Grid.IsValidCell(c1) || Grid.Solid[c1] || !Grid.IsValidCell(c2) || Grid.Solid[c2] ||
                        (Grid.ObjectLayers[1].ContainsKey(c1) && Grid.ObjectLayers[1][c1] != null && Grid.ObjectLayers[1][c1] != pump) ||
                        (Grid.ObjectLayers[1].ContainsKey(c2) && Grid.ObjectLayers[1][c2] != null && Grid.ObjectLayers[1][c2] != pump))
                    {
                        break;
                    }
                    depth = i;
                }

                __result = depth;
                return false;
            }
        }

        [HarmonyPatch(typeof(PumpingStationGuide), nameof(PumpingStationGuide.OccupyArea))]
        private static class Patch_PumpingStationGuide_OccupyArea
        {
            private static bool Prefix(GameObject go, int depth_available)
            {
                var rot = go != null ? go.GetComponent<Rotatable>() : null;
                if (rot == null || rot.GetOrientation() == Orientation.Neutral)
                    return true;

                int root = Grid.PosToCell(go.transform.GetPosition());
                for (int i = 1; i <= 4; i++)
                {
                    int c1 = Grid.OffsetCell(root, rot.GetRotatedCellOffset(new CellOffset(0, -i)));
                    int c2 = Grid.OffsetCell(root, rot.GetRotatedCellOffset(new CellOffset(1, -i)));
                    if (i <= depth_available)
                    {
                        Grid.ObjectLayers[1][c1] = go;
                        Grid.ObjectLayers[1][c2] = go;
                    }
                    else
                    {
                        if (Grid.ObjectLayers[1].ContainsKey(c1) && Grid.ObjectLayers[1][c1] == go)
                            Grid.ObjectLayers[1][c1] = null;
                        if (Grid.ObjectLayers[1].ContainsKey(c2) && Grid.ObjectLayers[1][c2] == go)
                            Grid.ObjectLayers[1][c2] = null;
                    }
                }
                return false;
            }
        }

        [HarmonyPatch(typeof(LiquidPumpingStation), nameof(LiquidPumpingStation.Sim200ms))]
        private static class Patch_LiquidPumpingStation_Sim200ms
        {
            public static int RotatedOffsetCell(int cell, CellOffset offset, LiquidPumpingStation instance)
            {
                var rot = instance.GetComponent<Rotatable>();
                if (rot != null && rot.GetOrientation() != Orientation.Neutral)
                    offset = rot.GetRotatedCellOffset(offset);
                return Grid.OffsetCell(cell, offset);
            }

            private static IEnumerable<CodeInstruction> Transpiler(IEnumerable<CodeInstruction> instructions)
            {
                var target = AccessTools.Method(typeof(Grid), nameof(Grid.OffsetCell), new[] { typeof(int), typeof(CellOffset) });
                var custom = AccessTools.Method(typeof(Patch_LiquidPumpingStation_Sim200ms), nameof(RotatedOffsetCell));
                foreach (var instr in instructions)
                {
                    if (instr.opcode == OpCodes.Call && instr.operand is MethodInfo mi && mi == target)
                    {
                        yield return new CodeInstruction(OpCodes.Ldarg_0);
                        yield return new CodeInstruction(OpCodes.Call, custom);
                    }
                    else
                    {
                        yield return instr;
                    }
                }
            }
        }

        [HarmonyPatch(typeof(LiquidPumpingStation), "RegisterListenersToCellChanges")]
        private static class Patch_LiquidPumpingStation_RegisterListenersToCellChanges
        {
            public static CellOffset RotatedCellOffset(int x, int y, LiquidPumpingStation instance)
            {
                var offset = new CellOffset(x, y);
                var rot = instance.GetComponent<Rotatable>();
                if (rot != null && rot.GetOrientation() != Orientation.Neutral)
                    offset = rot.GetRotatedCellOffset(offset);
                return offset;
            }

            private static IEnumerable<CodeInstruction> Transpiler(IEnumerable<CodeInstruction> instructions)
            {
                var ctor = AccessTools.Constructor(typeof(CellOffset), new[] { typeof(int), typeof(int) });
                var custom = AccessTools.Method(typeof(Patch_LiquidPumpingStation_RegisterListenersToCellChanges), nameof(RotatedCellOffset));
                foreach (var instr in instructions)
                {
                    if (instr.opcode == OpCodes.Newobj && instr.operand is ConstructorInfo ci && ci == ctor)
                    {
                        yield return new CodeInstruction(OpCodes.Ldarg_0);
                        yield return new CodeInstruction(OpCodes.Call, custom);
                    }
                    else
                    {
                        yield return instr;
                    }
                }
            }
        }

        [HarmonyPatch(typeof(PumpingStationGuide), "RefreshTint")]
        private static class Patch_PumpingStationGuide_RefreshTint
        {
            private static void Postfix(PumpingStationGuide __instance)
            {
                var parent = GetInstanceAttr(typeof(PumpingStationGuide), __instance, "parentController") as KBatchedAnimController;
                var guide = GetInstanceAttr(typeof(PumpingStationGuide), __instance, "guideController") as KBatchedAnimController;
                if (parent != null && guide != null)
                {
                    guide.FlipX = parent.FlipX;
                    guide.FlipY = parent.FlipY;
                    guide.Pivot = parent.Pivot;
                    guide.Offset = parent.Offset;
                }
            }
        }

        [HarmonyPatch(typeof(Light2D), "OnSpawn")]
        private static class Patch_Light2D_OnSpawn
        {
            private static void Postfix(Light2D __instance)
            {
                var kpid = __instance.GetComponent<KPrefabID>();
                if (kpid != null && kpid.PrefabTag.Name.Contains("CeilingLight"))
                {
                    var rot = __instance.GetComponent<Rotatable>();
                    if (rot != null)
                        ApplyCeilingLightOrientation(__instance, rot.GetOrientation());
                }
            }
        }

        [HarmonyPatch(typeof(Rotatable), nameof(Rotatable.SetOrientation))]
        private static class Patch_Rotatable_SetOrientation
        {
            private static void Postfix(Rotatable __instance, Orientation new_orientation)
            {
                var kpid = __instance.GetComponent<KPrefabID>();
                if (kpid != null && kpid.PrefabTag.Name.Contains("CeilingLight"))
                    ApplyCeilingLightOrientation(__instance.GetComponent<Light2D>(), new_orientation);
            }
        }

        [HarmonyPatch(typeof(LightShapePreview), "Update")]
        private static class Patch_LightShapePreview_Update
        {
            private static void Prefix(LightShapePreview __instance)
            {
                var rot = __instance.GetComponent<Rotatable>();
                var kpid = __instance.GetComponent<KPrefabID>();
                if (rot == null || kpid == null || !kpid.PrefabTag.Name.Contains("CeilingLight"))
                    return;

                var dir = OrientationToDiscreteLightDir(rot.GetOrientation());
                if (dir != __instance.direction)
                {
                    __instance.direction = dir;
                    Traverse.Create(__instance).Field("previousCell").SetValue(-1);
                }
            }
        }

        [HarmonyPatch(typeof(DiscreteShadowCaster), nameof(DiscreteShadowCaster.GetVisibleCells), new[]
        {
            typeof(int), typeof(List<int>), typeof(int), typeof(int),
            typeof(DiscreteShadowCaster.Direction), typeof(LightShape), typeof(bool)
        })]
        private static class Patch_DiscreteShadowCaster_GetVisibleCells
        {
            private static readonly MethodInfo ScanOctantMethod =
                AccessTools.Method(typeof(DiscreteShadowCaster), "ScanOctant");

            private static bool Prefix(
                int cell,
                List<int> visiblePoints,
                int range,
                int width,
                DiscreteShadowCaster.Direction direction,
                LightShape shape,
                bool canSeeThroughTransparent)
            {
                if (shape != LightShape.Cone || ScanOctantMethod == null)
                    return true;

                var origin = Grid.CellToXY(cell);
                visiblePoints.Add(cell);

                DiscreteShadowCaster.Octant oct1, oct2;
                switch (direction)
                {
                    case DiscreteShadowCaster.Direction.North:
                        oct1 = DiscreteShadowCaster.Octant.N_NE;
                        oct2 = DiscreteShadowCaster.Octant.N_NW;
                        break;
                    case DiscreteShadowCaster.Direction.East:
                        oct1 = DiscreteShadowCaster.Octant.E_NE;
                        oct2 = DiscreteShadowCaster.Octant.E_SE;
                        break;
                    case DiscreteShadowCaster.Direction.West:
                        oct1 = DiscreteShadowCaster.Octant.W_NW;
                        oct2 = DiscreteShadowCaster.Octant.W_SW;
                        break;
                    default:
                        oct1 = DiscreteShadowCaster.Octant.S_SE;
                        oct2 = DiscreteShadowCaster.Octant.S_SW;
                        break;
                }

                ScanOctantMethod.Invoke(null, new object[] { origin, range, 1, oct1, 1.0, 0.0, visiblePoints, canSeeThroughTransparent });
                ScanOctantMethod.Invoke(null, new object[] { origin, range, 1, oct2, 1.0, 0.0, visiblePoints, canSeeThroughTransparent });
                return false;
            }
        }

        [HarmonyPatch(typeof(LightBuffer), "LateUpdate")]
        private static class Patch_LightBuffer_LateUpdate
        {
            private static readonly AccessTools.FieldRef<LightBuffer, int> ColorRangeTagRef = AccessTools.FieldRefAccess<LightBuffer, int>("ColorRangeTag");
            private static readonly AccessTools.FieldRef<LightBuffer, int> LightPosTagRef = AccessTools.FieldRefAccess<LightBuffer, int>("LightPosTag");
            private static readonly AccessTools.FieldRef<LightBuffer, int> LightDirectionAngleTagRef = AccessTools.FieldRefAccess<LightBuffer, int>("LightDirectionAngleTag");
            private static readonly AccessTools.FieldRef<LightBuffer, int> TintColorTagRef = AccessTools.FieldRefAccess<LightBuffer, int>("TintColorTag");
            private static readonly AccessTools.FieldRef<LightBuffer, Camera> CameraRef = AccessTools.FieldRefAccess<LightBuffer, Camera>("Camera");
            private static readonly AccessTools.FieldRef<LightBuffer, int> LayerRef = AccessTools.FieldRefAccess<LightBuffer, int>("Layer");
            private static readonly AccessTools.FieldRef<LightBuffer, Mesh> MeshRef = AccessTools.FieldRefAccess<LightBuffer, Mesh>("Mesh");

            private static bool Prefix(LightBuffer __instance)
            {
                if (PropertyTextures.instance == null)
                    return false;

                if (__instance.Texture.width != Screen.width || __instance.Texture.height != Screen.height)
                {
                    __instance.Texture.DestroyRenderTexture();
                    __instance.Texture = new RenderTexture(Screen.width, Screen.height, 0, RenderTextureFormat.ARGBHalf)
                    {
                        name = "LightBuffer"
                    };
                    CameraRef(__instance).targetTexture = __instance.Texture;
                }

                var mesh = MeshRef(__instance);
                var cam = CameraRef(__instance);
                int layer = LayerRef(__instance);
                int colorRangeTag = ColorRangeTagRef(__instance);
                int lightPosTag = LightPosTagRef(__instance);
                int lightDirAngleTag = LightDirectionAngleTagRef(__instance);
                int tintColorTag = TintColorTagRef(__instance);
                var trs = default(Matrix4x4);

                __instance.WorldLight = PropertyTextures.instance.GetTexture(PropertyTextures.Property.WorldLight);
                __instance.Material.SetTexture("_PropertyWorldLight", __instance.WorldLight);
                __instance.CircleMaterial.SetTexture("_PropertyWorldLight", __instance.WorldLight);
                __instance.ConeMaterial.SetTexture("_PropertyWorldLight", __instance.WorldLight);

                var visibleArea = GridVisibleArea.GetVisibleAreaExtended((int)__instance.largestLightRange + 4);
                var cellCounts = DictionaryPool<int, int, LightBuffer>.Allocate();

                foreach (var light in Components.Light2Ds.Items)
                {
                    if (light == null || !visibleArea.Contains(light.cachedCell))
                        continue;

                    var pos = light.transform.GetPosition();
                    int key = Grid.PosToCell(pos);
                    cellCounts.TryGetValue(key, out int count);
                    if (count >= __instance.maxLights)
                        continue;
                    cellCounts[key] = count + 1;

                    var mpb = light.materialPropertyBlock;
                    mpb.SetVector(colorRangeTag, new Vector4(
                        light.Color.r * light.IntensityAnimation,
                        light.Color.g * light.IntensityAnimation,
                        light.Color.b * light.IntensityAnimation,
                        light.Range));

                    pos.x += light.Offset.x;
                    pos.y += light.Offset.y;
                    mpb.SetVector(lightPosTag, new Vector4(pos.x, pos.y, 0f, 0f));

                    var dir = light.Direction.normalized;
                    mpb.SetVector(lightDirAngleTag, new Vector4(dir.x, dir.y, 0f, light.Angle));
                    Graphics.DrawMesh(mesh, Vector3.zero, Quaternion.identity, __instance.Material, layer, cam, 0, mpb, false, false);

                    if (light.drawOverlay)
                    {
                        mpb.SetColor(tintColorTag, light.overlayColour);
                        if (light.shape == LightShape.Circle)
                        {
                            trs.SetTRS(pos, Quaternion.identity, Vector3.one * light.Range);
                            Graphics.DrawMesh(mesh, trs, __instance.CircleMaterial, layer, cam, 0, mpb);
                        }
                        else if (light.shape == LightShape.Cone)
                        {
                            var rotQ = Quaternion.FromToRotation(Vector3.down, new Vector3(dir.x, dir.y, 0f));
                            var coneOffset = rotQ * (Vector3.down * (light.Range * 0.5f));
                            if (dir.x > 0.5f)
                                coneOffset += new Vector3(0f, 0.6f, 0f);
                            else if (dir.x < -0.5f)
                                coneOffset += new Vector3(0f, 0.4f, 0f);
                            trs.SetTRS(pos + coneOffset, rotQ, new Vector3(1f, 0.5f, 1f) * light.Range);
                            Graphics.DrawMesh(mesh, trs, __instance.ConeMaterial, layer, cam, 0, mpb);
                        }
                    }

                    __instance.largestLightRange = Mathf.Max(__instance.largestLightRange, light.Range);
                }

                cellCounts.Recycle();
                return false;
            }
        }

        private static DiscreteShadowCaster.Direction OrientationToDiscreteLightDir(Orientation orientation)
        {
            switch (orientation)
            {
                case Orientation.R180:
                case Orientation.FlipV:
                    return DiscreteShadowCaster.Direction.North;
                case Orientation.R90:
                    return DiscreteShadowCaster.Direction.West;
                case Orientation.R270:
                    return DiscreteShadowCaster.Direction.East;
                default:
                    return DiscreteShadowCaster.Direction.South;
            }
        }

        private static void ApplyCeilingLightOrientation(Light2D light2D, Orientation orientation)
        {
            if (light2D == null)
                return;

            switch (orientation)
            {
                case Orientation.Neutral:
                case Orientation.FlipH:
                    light2D.Direction = new Vector2(0f, -1f);
                    light2D.Offset = new Vector2(0.05f, 0.35f);
                    light2D.LightDirection = DiscreteShadowCaster.Direction.South;
                    break;
                case Orientation.R180:
                case Orientation.FlipV:
                    light2D.Direction = new Vector2(0f, 1f);
                    light2D.Offset = new Vector2(0.05f, 0.35f);
                    light2D.LightDirection = DiscreteShadowCaster.Direction.North;
                    break;
                case Orientation.R90:
                    light2D.Direction = new Vector2(-1f, 0f);
                    light2D.Offset = new Vector2(0.35f, 0.05f);
                    light2D.LightDirection = DiscreteShadowCaster.Direction.West;
                    break;
                case Orientation.R270:
                    light2D.Direction = new Vector2(1f, 0f);
                    light2D.Offset = new Vector2(-0.35f, -0.05f);
                    light2D.LightDirection = DiscreteShadowCaster.Direction.East;
                    break;
            }

            if (light2D.isSpawned)
                light2D.FullRefresh();
        }
    }
}
