using System;
using System.Collections.Generic;
using System.Linq;
using HarmonyLib;
using Rendering;
using UnityEngine;

namespace OniPersonalQoLPack.Modules.CleanFloors
{
    /// <summary>
    /// 清理地板视觉杂物（替代 Clean Floors 1937854017）：
    /// 隐藏瓷砖顶面与边角的多余杂草/碎石视觉装饰，并修正内左下角装饰排序。
    /// </summary>
    internal static class CleanFloorsModule
    {
        public static void Register(Harmony harmony)
        {
            ModEntry.PatchClasses(harmony, typeof(Assets_OnPrefabInit_Patch));
        }

        [HarmonyPatch(typeof(Assets), "OnPrefabInit")]
        private static class Assets_OnPrefabInit_Patch
        {
            private static void Postfix()
            {
                var cfg = ModOptions.Instance;
                if (!cfg.EnableCleanFloors || Assets.BlockTileDecorInfos == null)
                    return;

                foreach (var info in Assets.BlockTileDecorInfos)
                {
                    if (info == null || info.decor == null)
                        continue;

                    info.decor = info.decor.Select(decor =>
                    {
                        RemoveDecorIfHidden(ref decor, cfg);
                        FixInsideBLCornerSort(ref decor);
                        SortCornersBelowTops(ref decor, cfg);
                        return decor;
                    }).ToArray();
                }
            }

            private static void FixInsideBLCornerSort(ref BlockTileDecorInfo.Decor decor)
            {
                if (decor.name != "inside_bl_corner")
                    return;

                decor.requiredConnections = (BlockTileRenderer.Bits)144;
                decor.forbiddenConnections = (BlockTileRenderer.Bits)64;
                if (decor.variants != null)
                {
                    decor.variants = decor.variants.Select(variant =>
                    {
                        variant.offset += new Vector3(-1f, 0f);
                        return variant;
                    }).ToArray();
                }
            }

            private static void RemoveDecorIfHidden(ref BlockTileDecorInfo.Decor decor, ModOptions cfg)
            {
                var hidden = new List<string> { "tops" };
                if (cfg.CleanFloorsRemoveOutsideCorners)
                {
                    hidden.Add("outside_bl_corner");
                    hidden.Add("outside_br_corner");
                    hidden.Add("outside_tl_corner");
                    hidden.Add("outside_tr_corner");
                }
                if (cfg.CleanFloorsRemoveInsideCorners)
                {
                    hidden.Add("inside_bl_corner");
                    hidden.Add("inside_br_corner");
                    hidden.Add("inside_tl_corner");
                    hidden.Add("inside_tr_corner");
                }

                if (hidden.Contains(decor.name))
                {
                    decor.probabilityCutoff = float.MaxValue;
                }
            }

            private static void SortCornersBelowTops(ref BlockTileDecorInfo.Decor decor, ModOptions cfg)
            {
                if (cfg.CleanFloorsCornersBelowTops &&
                    (decor.name == "inside_bl_corner" || decor.name == "inside_br_corner"))
                {
                    decor.sortOrder = -2;
                }
            }
        }
    }
}
