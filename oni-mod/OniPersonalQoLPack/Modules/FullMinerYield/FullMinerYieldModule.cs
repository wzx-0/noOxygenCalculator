using System.Collections.Generic;
using System.Linq;
using System.Reflection.Emit;
using HarmonyLib;

namespace OniPersonalQoLPack.Modules.FullMinerYield
{
    /// <summary>
    /// 全额挖掘掉落 100%（替代 Full Miner Yield 2527442674）：
    /// 将 WorldDamage.OnDigComplete 中默认 0.5f 的掉落倍率替换为 1.0f。
    /// </summary>
    internal static class FullMinerYieldModule
    {
        public static void Register(Harmony harmony)
        {
            ModEntry.PatchClasses(harmony, typeof(WorldDamage_OnDigComplete_Patch));
        }

        [HarmonyPatch(typeof(WorldDamage), nameof(WorldDamage.OnDigComplete))]
        private static class WorldDamage_OnDigComplete_Patch
        {
            private static IEnumerable<CodeInstruction> Transpiler(IEnumerable<CodeInstruction> instructions)
            {
                foreach (var instr in instructions.ToList())
                {
                    if (instr.opcode == OpCodes.Ldc_R4 && instr.operand is float f && f == 0.5f)
                    {
                        instr.operand = 1f;
                    }

                    yield return instr;
                }
            }
        }
    }
}
