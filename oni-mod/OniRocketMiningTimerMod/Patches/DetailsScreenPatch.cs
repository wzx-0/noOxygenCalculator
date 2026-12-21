using HarmonyLib;
using OniRocketMiningTimerMod.UI;
using PeterHan.PLib.UI;

namespace OniRocketMiningTimerMod.Patches
{
    /// <summary>
    /// 在 DetailsScreen 初始化时注册「矿带恢复周期」与「火箭挖矿周期规划」两个原生侧边栏。
    /// </summary>
    public static class DetailsScreenPatch
    {
        [HarmonyPatch(typeof(DetailsScreen), "OnPrefabInit")]
        public static class DetailsScreen_OnPrefabInit_Patch
        {
            public static void Postfix()
            {
                PUIUtils.AddSideScreenContent<SpacePoiRecoverySideScreen>();
                PUIUtils.AddSideScreenContent<RocketMiningTimerSideScreen>();
            }
        }
    }
}
