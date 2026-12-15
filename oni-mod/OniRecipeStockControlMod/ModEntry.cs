using HarmonyLib;
using KMod;
using PeterHan.PLib.Core;
using PeterHan.PLib.Database;
using PeterHan.PLib.Options;

namespace OniRecipeStockControlMod
{
    public sealed class ModEntry : UserMod2
    {
        public override void OnLoad(Harmony harmony)
        {
            base.OnLoad(harmony);
            PUtil.InitLibrary();
            new PLocalization().Register();
            ModStrings.SyncOptionsStrings();
            new POptions().RegisterOptions(this, typeof(ModOptions));
            PUtil.LogDebug("[OniRecipeStockControl] Loaded.");
        }
    }

    /// <summary>
    /// 在游戏及 PLib 完成 .po 翻译加载后执行中文兜底与选项词条表同步。
    /// </summary>
    public static class LocalizationSyncPatch
    {
        [HarmonyPatch(typeof(Localization), nameof(Localization.Initialize))]
        public static class Localization_Initialize_Patch
        {
            [HarmonyPriority(Priority.Last)]
            public static void Postfix()
            {
                ModStrings.ApplyFallbackAndSyncOptionsStrings();
            }
        }

        [HarmonyPatch(typeof(Db), nameof(Db.Initialize))]
        public static class Db_Initialize_Patch
        {
            [HarmonyPriority(Priority.Last)]
            public static void Postfix()
            {
                ModStrings.ApplyFallbackAndSyncOptionsStrings();
            }
        }
    }
}
