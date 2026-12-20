using HarmonyLib;
using Klei.AI;
using TUNING;
using UnityEngine;

namespace OniPersonalQoLPack.Modules.ManualGeneratorExp
{
    /// <summary>
    /// 人力发电机全属性经验（替代 ManualGeneratorMod 3606741605，消除 690KB 独立旧版 PLib.dll）：
    /// 复制人踩人力发电机时获得全部 12 项技能属性经验，支持 1x~10x 倍率配置。
    /// </summary>
    internal static class ManualGeneratorExpModule
    {
        public static void Register(Harmony harmony)
        {
            ModEntry.PatchClasses(harmony, typeof(ManualGenerator_OnWorkTick_Patch));
        }

        [HarmonyPatch(typeof(ManualGenerator), "OnWorkTick")]
        private static class ManualGenerator_OnWorkTick_Patch
        {
            private static void Postfix(WorkerBase worker, float dt)
            {
                var cfg = ModOptions.Instance;
                if (!cfg.EnableManualGeneratorAllExp || worker == null)
                    return;

                var levels = worker.GetComponent<AttributeLevels>();
                if (levels == null)
                    return;

                float rate = Mathf.Clamp(cfg.ManualGeneratorExpRate, 1f, 10f);
                float xpRate = DUPLICANTSTATS.ATTRIBUTE_LEVELING.ALL_DAY_EXPERIENCE * rate;
                var attrs = Db.Get().Attributes;

                levels.AddExperience(attrs.Construction.Id, dt, xpRate);
                levels.AddExperience(attrs.Digging.Id, dt, xpRate);
                levels.AddExperience(attrs.Machinery.Id, dt, xpRate);
                levels.AddExperience(attrs.Athletics.Id, dt, xpRate);
                levels.AddExperience(attrs.Learning.Id, dt, xpRate);
                levels.AddExperience(attrs.Cooking.Id, dt, xpRate);
                levels.AddExperience(attrs.Caring.Id, dt, xpRate);
                levels.AddExperience(attrs.Strength.Id, dt, xpRate);
                levels.AddExperience(attrs.Art.Id, dt, xpRate);
                levels.AddExperience(attrs.Botanist.Id, dt, xpRate);
                levels.AddExperience(attrs.Ranching.Id, dt, xpRate);
                levels.AddExperience(attrs.SpaceNavigation.Id, dt, xpRate);
            }
        }
    }
}
