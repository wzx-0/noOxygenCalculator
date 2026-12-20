using System.Collections.Generic;
using System.Linq;
using System.Reflection.Emit;
using HarmonyLib;
using UnityEngine;

namespace OniPersonalQoLPack.Modules.BiggerCameraZoomOut
{
    /// <summary>
    /// 更大镜头缩放（替代 Bigger Camera Zoom Out 1717463209，消除旧 CaiLib 缺失类型警告）：
    /// 支持在中文配置中自定义最大拉远距离（默认 200），同步放宽星图缩放下限。
    /// </summary>
    internal static class BiggerCameraZoomOutModule
    {
        private static float MaxZoom => Mathf.Clamp(ModOptions.Instance.MaxCameraZoomOut, 40f, 350f);

        public static void Register(Harmony harmony)
        {
            ModEntry.PatchClasses(harmony,
                typeof(CameraController_OnPrefabInit_Patch),
                typeof(CameraController_SetMaxOrthographicSize_Patch),
                typeof(CameraController_ConstrainToWorld_Patch),
                typeof(WattsonMessage_OnDeactivate_Patch),
                typeof(ClusterMapScreen_OnKeyDown_Patch));
        }

        [HarmonyPatch(typeof(CameraController), "OnPrefabInit")]
        private static class CameraController_OnPrefabInit_Patch
        {
            private static void Prefix(CameraController __instance)
            {
                Traverse.Create(__instance).Field("maxOrthographicSize").SetValue(MaxZoom);
            }
        }

        [HarmonyPatch(typeof(CameraController), nameof(CameraController.SetMaxOrthographicSize))]
        private static class CameraController_SetMaxOrthographicSize_Patch
        {
            private static void Prefix(ref float size)
            {
                size = MaxZoom;
            }
        }

        [HarmonyPatch(typeof(CameraController), "ConstrainToWorld")]
        private static class CameraController_ConstrainToWorld_Patch
        {
            private static bool Prefix()
            {
                return false;
            }
        }

        [HarmonyPatch(typeof(WattsonMessage), "OnDeactivate")]
        private static class WattsonMessage_OnDeactivate_Patch
        {
            private static void Postfix()
            {
                UIScheduler.Instance?.Schedule("OniQoL_ZoomConfig", 0.7f, _ =>
                {
                    if (CameraController.Instance != null)
                        CameraController.Instance.SetMaxOrthographicSize(MaxZoom);
                });
            }
        }

        [HarmonyPatch(typeof(ClusterMapScreen), nameof(ClusterMapScreen.OnKeyDown))]
        private static class ClusterMapScreen_OnKeyDown_Patch
        {
            private static IEnumerable<CodeInstruction> Transpiler(IEnumerable<CodeInstruction> instructions)
            {
                var list = new List<CodeInstruction>(instructions);
                for (int i = 1; i < list.Count; i++)
                {
                    if (list[i].opcode == OpCodes.Ldc_R4 && list[i].operand is float f && f == 50f)
                    {
                        list[i].operand = 20f;
                        break;
                    }
                }
                return list.AsEnumerable();
            }
        }
    }
}
