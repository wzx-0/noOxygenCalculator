using HarmonyLib;
using UnityEngine;

namespace OniPersonalQoLPack.Modules.SuperCompost
{
    /// <summary>
    /// 超级堆肥堆（替代 Super.Compost 3129448555，消除原乱码 DLL 文件名）：
    /// 将堆肥堆转化速率提升为 1kg/s -> 1kg/s 泥土 (303.15K)。
    /// </summary>
    internal static class SuperCompostModule
    {
        public static void Register(Harmony harmony)
        {
            ModEntry.PatchClasses(harmony, typeof(CompostConfig_ConfigureBuildingTemplate_Patch));
        }

        [HarmonyPatch(typeof(CompostConfig), nameof(CompostConfig.ConfigureBuildingTemplate))]
        private static class CompostConfig_ConfigureBuildingTemplate_Patch
        {
            private static void Postfix(GameObject go)
            {
                if (go == null || !ModOptions.Instance.EnableSuperCompost)
                    return;

                go.AddOrGet<CompostWorkable>();
                var converter = go.AddOrGet<ElementConverter>();
                converter.consumedElements = new[]
                {
                    new ElementConverter.ConsumedElement(CompostConfig.COMPOST_TAG, 1f, true)
                };
                converter.outputElements = new[]
                {
                    new ElementConverter.OutputElement(1f, SimHashes.Dirt, 303.15f, false, true, 0f, 0.5f, 1f, byte.MaxValue, 0, true)
                };
            }
        }
    }
}
