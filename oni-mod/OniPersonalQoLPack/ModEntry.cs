using System;
using System.Collections.Generic;
using HarmonyLib;
using KMod;
using PeterHan.PLib.Core;
using PeterHan.PLib.Options;
using PeterHan.PLib.PatchManager;

namespace OniPersonalQoLPack
{
    /// <summary>
    /// 个人实用功能整合包（18 合 1）统一入口。
    /// 不调用 base.OnLoad(harmony) 全局 PatchAll，而是按 ModOptions 逐模块条件注册与异常隔离，
    /// 确保关闭的模块零开销、单一模块失效不影响其余模块。
    /// </summary>
    public sealed class ModEntry : UserMod2
    {
        public static ModEntry Instance { get; private set; }
        public static ModOptions Options => ModOptions.Instance;

        public override void OnLoad(Harmony harmony)
        {
            Instance = this;
            PUtil.InitLibrary(logVersion: false);

            var options = new POptions();
            options.RegisterOptions(this, typeof(ModOptions));

            // 预加载配置实例
            var cfg = ModOptions.Instance;
            var patchManager = new PPatchManager(harmony);

            var loaded = new List<string>();
            var skipped = new List<string>();

            void RunModule(string name, bool enabled, System.Action register)
            {
                if (!enabled)
                {
                    skipped.Add(name);
                    return;
                }

                try
                {
                    register();
                    loaded.Add(name);
                }
                catch (Exception ex)
                {
                    PUtil.LogError($"[OniPersonalQoLPack] Failed to initialize module '{name}': {ex}");
                }
            }

            // Phase 2B 核心与修复模块
            RunModule("PrintingPod", cfg.EnablePrintingPodDupeSelector || cfg.EnableAlways3Interests,
                () => Modules.PrintingPod.PrintingPodModule.Register(harmony, cfg));
            RunModule("ChainedDeconstruction", cfg.EnableChainedDeconstruction,
                () => Modules.ChainedDeconstruction.ChainedDeconstructionModule.Register(harmony));
            RunModule("SandboxAchievements", cfg.EnableSandboxAndAchievements,
                () => Modules.SandboxAchievements.SandboxAchievementsModule.Register(harmony));
            RunModule("FullMinerYield", cfg.EnableFullMinerYield,
                () => Modules.FullMinerYield.FullMinerYieldModule.Register(harmony));
            RunModule("SuperCompost", cfg.EnableSuperCompost,
                () => Modules.SuperCompost.SuperCompostModule.Register(harmony));
            RunModule("ManualGeneratorExp", cfg.EnableManualGeneratorAllExp,
                () => Modules.ManualGeneratorExp.ManualGeneratorExpModule.Register(harmony));
            RunModule("GroundRendererFix", cfg.EnableGroundRendererFix,
                () => Modules.GroundRendererFix.GroundRendererFixModule.Register(harmony));

            // Phase 2C 迁移优化的 10 个实用模块
            RunModule("QueueForSink", cfg.EnableQueueForSink,
                () => Modules.QueueForSink.QueueForSinkModule.Register(harmony));
            RunModule("FallingSand", cfg.EnableFallingSand,
                () => Modules.FallingSand.FallingSandModule.Register(harmony, patchManager));
            RunModule("ShowRange", cfg.EnableShowRange,
                () => Modules.ShowRange.ShowRangeModule.Register(harmony));
            RunModule("RotateEverything", cfg.EnableRotateEverything,
                () => Modules.RotateEverything.RotateEverythingModule.Register(harmony));
            RunModule("BiggerCameraZoomOut", cfg.EnableBiggerCameraZoomOut,
                () => Modules.BiggerCameraZoomOut.BiggerCameraZoomOutModule.Register(harmony));
            RunModule("EfficientFetch", cfg.EnableEfficientFetch,
                () => Modules.EfficientFetch.EfficientFetchModule.Register(harmony, patchManager));
            RunModule("ResearchQueue", cfg.EnableResearchQueue,
                () => Modules.ResearchQueue.ResearchQueueModule.Register(harmony));
            RunModule("SuppressNotifications", cfg.EnableSuppressNotifications,
                () => Modules.SuppressNotifications.SuppressNotificationsModule.Register(harmony));
            RunModule("WoundedGoToMedBed", cfg.EnableWoundedGoToMedBed,
                () => Modules.WoundedGoToMedBed.WoundedGoToMedBedModule.Register(harmony));
            RunModule("CleanFloors", cfg.EnableCleanFloors,
                () => Modules.CleanFloors.CleanFloorsModule.Register(harmony));

            Debug.Log($"[OniPersonalQoLPack] Loaded {loaded.Count} module(s): {string.Join(", ", loaded)}"
                + (skipped.Count > 0 ? $" | Skipped {skipped.Count}: {string.Join(", ", skipped)}" : ""));
        }

        internal static void PatchClasses(Harmony harmony, params Type[] patchTypes)
        {
            if (harmony == null || patchTypes == null)
                return;

            for (int i = 0; i < patchTypes.Length; i++)
            {
                var type = patchTypes[i];
                if (type == null)
                    continue;

                try
                {
                    harmony.CreateClassProcessor(type).Patch();
                }
                catch (Exception ex)
                {
                    PUtil.LogError($"[OniPersonalQoLPack] Patch failed for {type.FullName}: {ex}");
                }
            }
        }
    }
}
