using System;
using System.IO;
using System.Reflection;
using HarmonyLib;
using UnityEngine;

namespace OniPersonalQoLPack.Modules.SandboxAchievements
{
    /// <summary>
    /// 沙盒自由开关与成就解锁（合并 RemoveSandboxLockMode 2549472747 + ONIAchievementEnabler 1830166724）：
    /// 1. 允许在游戏选项界面自由开启/关闭沙盒模式；
    /// 2. 存档时临时清除 debugWasUsed 标志；
    /// 3. 解锁 Steam/平台成就时临时放行 instantBuildMode / sandboxEnabled / debugWasUsed，确保成就正常解锁。
    /// </summary>
    internal static class SandboxAchievementsModule
    {
        private static readonly MethodInfo SetSandboxModeActiveMethod =
            AccessTools.Method(typeof(GameOptionsScreen), "SetSandboxModeActive", new[] { typeof(bool) });

        public static void Register(Harmony harmony)
        {
            ModEntry.PatchClasses(harmony,
                typeof(GameOptionsScreen_OnUnlockSandboxMode_Patch),
                typeof(GameOptionsScreen_SetSandboxModeActive_Patch),
                typeof(Game_Save_Patch),
                typeof(ColonyAchievementTracker_UnlockPlatformAchievement_Patch));
        }

        [HarmonyPatch(typeof(GameOptionsScreen), "OnUnlockSandboxMode")]
        private static class GameOptionsScreen_OnUnlockSandboxMode_Patch
        {
            private static bool Prefix(GameOptionsScreen __instance)
            {
                if (!ModOptions.Instance.EnableSandboxAndAchievements)
                    return true;

                bool nextState = !SaveGame.Instance.sandboxEnabled;
                SaveGame.Instance.sandboxEnabled = nextState;

                var gameInfo = SaveLoader.Instance.GameInfo;
                gameInfo.sandboxEnabled = nextState;
                Traverse.Create(SaveLoader.Instance).Property("GameInfo").SetValue(gameInfo);

                SetSandboxModeActiveMethod?.Invoke(__instance, new object[] { nextState });
                if (Game.Instance != null)
                    Game.Instance.SandboxModeActive = false;
                if (TopLeftControlScreen.Instance != null)
                    TopLeftControlScreen.Instance.UpdateSandboxToggleState();

                return false;
            }
        }

        [HarmonyPatch(typeof(GameOptionsScreen), "SetSandboxModeActive")]
        private static class GameOptionsScreen_SetSandboxModeActive_Patch
        {
            private static void Postfix(KButton ___sandboxButton)
            {
                if (!ModOptions.Instance.EnableSandboxAndAchievements || ___sandboxButton == null)
                    return;

                ___sandboxButton.isInteractable = true;
                var cg = ___sandboxButton.gameObject.GetComponentInParent<CanvasGroup>();
                if (cg != null)
                    cg.alpha = 1f;
            }
        }

        [HarmonyPatch(typeof(Game), nameof(Game.Save), new[] { typeof(BinaryWriter) })]
        private static class Game_Save_Patch
        {
            private static void Prefix(out bool __state)
            {
                __state = false;
                if (!ModOptions.Instance.EnableSandboxAndAchievements || Game.Instance == null)
                    return;

                __state = Game.Instance.debugWasUsed;
                Game.Instance.debugWasUsed = false;
            }

            private static void Postfix(bool __state)
            {
                if (__state && Game.Instance != null)
                    Game.Instance.debugWasUsed = true;
            }
        }

        [HarmonyPatch(typeof(ColonyAchievementTracker), "UnlockPlatformAchievement", new[] { typeof(string) })]
        private static class ColonyAchievementTracker_UnlockPlatformAchievement_Patch
        {
            private struct SavedFlags
            {
                public bool InstantBuild;
                public bool SandboxEnabled;
                public bool DebugWasUsed;
            }

            private static void Prefix(out SavedFlags __state)
            {
                __state = default;
                if (!ModOptions.Instance.EnableSandboxAndAchievements)
                    return;

                __state.InstantBuild = DebugHandler.InstantBuildMode;
                if (__state.InstantBuild)
                    DebugHandler.InstantBuildMode = false;

                if (SaveGame.Instance != null)
                {
                    __state.SandboxEnabled = SaveGame.Instance.sandboxEnabled;
                    if (__state.SandboxEnabled)
                        SaveGame.Instance.sandboxEnabled = false;
                }

                if (Game.Instance != null)
                {
                    __state.DebugWasUsed = Game.Instance.debugWasUsed;
                    if (__state.DebugWasUsed)
                        Game.Instance.debugWasUsed = false;
                }
            }

            private static void Postfix(SavedFlags __state)
            {
                if (__state.InstantBuild)
                    DebugHandler.InstantBuildMode = true;
                if (__state.SandboxEnabled && SaveGame.Instance != null)
                    SaveGame.Instance.sandboxEnabled = true;
                if (__state.DebugWasUsed && Game.Instance != null)
                    Game.Instance.debugWasUsed = true;
            }
        }
    }
}
