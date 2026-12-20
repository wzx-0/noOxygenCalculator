using HarmonyLib;

namespace OniPersonalQoLPack.Modules.WoundedGoToMedBed
{
    /// <summary>
    /// 伤员自动去医疗床（替代 Wounded Go To Med Bed 1822160024，消除旧 CaiLib 缺失类型警告并增加空引用保护）：
    /// 复制人处于轻/中/重伤状态时自动分配空闲医疗床并触发治疗需求，脱离受伤状态后自动取消分配。
    /// </summary>
    internal static class WoundedGoToMedBedModule
    {
        public static void Register(Harmony harmony)
        {
            ModEntry.PatchClasses(harmony, typeof(WoundMonitor_InitializeStates_Patch));
        }

        [HarmonyPatch(typeof(WoundMonitor), nameof(WoundMonitor.InitializeStates))]
        private static class WoundMonitor_InitializeStates_Patch
        {
            private static void Postfix(WoundMonitor __instance)
            {
                if (__instance == null || __instance.wounded == null)
                    return;

                var healUrge = Db.Get().Urges.Heal;
                __instance.wounded.Exit(UnassignClinic);

                __instance.wounded.light
                    .ToggleUrge(healUrge)
                    .Update("AutoAssignClinic", (smi, dt) => AutoAssignClinic(smi), UpdateRate.SIM_1000ms);

                __instance.wounded.medium
                    .ToggleUrge(healUrge)
                    .Update("AutoAssignClinic", (smi, dt) => AutoAssignClinic(smi), UpdateRate.SIM_1000ms);

                __instance.wounded.heavy
                    .ToggleUrge(healUrge)
                    .Update("AutoAssignClinic", (smi, dt) => AutoAssignClinic(smi), UpdateRate.SIM_1000ms);
            }

            private static void AutoAssignClinic(WoundMonitor.Instance smi)
            {
                if (smi == null)
                    return;

                var go = smi.sm.masterTarget.Get(smi);
                if (go == null)
                    return;

                var identity = go.GetComponent<MinionIdentity>();
                if (identity == null)
                    return;

                var soleOwner = identity.GetSoleOwner();
                if (soleOwner == null)
                    return;

                var clinicSlot = Db.Get().AssignableSlots.Clinic;
                var slot = soleOwner.GetSlot(clinicSlot);
                if (slot != null && slot.assignable == null)
                {
                    soleOwner.AutoAssignSlot(clinicSlot);
                }
            }

            private static void UnassignClinic(WoundMonitor.Instance smi)
            {
                if (smi == null)
                    return;

                var go = smi.sm.masterTarget.Get(smi);
                if (go == null)
                    return;

                var identity = go.GetComponent<MinionIdentity>();
                if (identity == null)
                    return;

                var soleOwner = identity.GetSoleOwner();
                if (soleOwner == null)
                    return;

                var slot = soleOwner.GetSlot(Db.Get().AssignableSlots.Clinic);
                slot?.Unassign();
            }
        }
    }
}
