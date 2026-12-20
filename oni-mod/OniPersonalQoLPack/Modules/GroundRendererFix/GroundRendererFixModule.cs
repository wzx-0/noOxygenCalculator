using System;
using HarmonyLib;

namespace OniPersonalQoLPack.Modules.GroundRendererFix
{
    /// <summary>
    /// 地基渲染防崩补丁（吸收本地 Local.FixGroundRendererMarkDirty）：
    /// 防止无效格或空引用导致 GroundRenderer.MarkDirty 崩溃闪退。
    /// </summary>
    internal static class GroundRendererFixModule
    {
        private static int suppressedCount;

        public static void Register(Harmony harmony)
        {
            ModEntry.PatchClasses(harmony, typeof(GroundRenderer_MarkDirty_Patch));
        }

        [HarmonyPatch(typeof(GroundRenderer), nameof(GroundRenderer.MarkDirty))]
        private static class GroundRenderer_MarkDirty_Patch
        {
            private static bool Prefix(GroundRenderer __instance, int cell)
            {
                if (__instance == null || !Grid.IsValidCell(cell))
                    return false;
                return true;
            }

            private static Exception Finalizer(Exception __exception, int cell)
            {
                if (__exception is NullReferenceException)
                {
                    suppressedCount++;
                    if (suppressedCount <= 10)
                    {
                        Debug.LogWarning($"[OniPersonalQoLPack][GroundRendererFix] Suppressed NullReferenceException in GroundRenderer.MarkDirty(cell={cell}) (count={suppressedCount}).");
                    }
                    return null;
                }

                return __exception;
            }
        }
    }
}
