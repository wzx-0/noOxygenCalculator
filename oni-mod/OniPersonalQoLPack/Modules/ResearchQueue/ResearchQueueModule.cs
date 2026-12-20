using System;
using System.Collections.Generic;
using System.Runtime.Serialization;
using HarmonyLib;
using KSerialization;
using PeterHan.PLib.Core;
using PeterHan.PLib.Detours;
using STRINGS;
using UnityEngine;

namespace OniPersonalQoLPack.Modules.ResearchQueue
{
    /// <summary>
    /// 科技树 Shift 排队研究（替代 Research Queue 1893887916，并汉化悬停提示）：
    /// 按住 Shift 点击多项科技可按顺序排队并显示研究序号，同时随存档持久保存队列。
    /// </summary>
    internal static class ResearchQueueModule
    {
        private const string QueueFormat = "{0} [{1}]";
        private static readonly string QueueTooltipFormat = "按住 " + UI.PRE_KEYWORD + "{0}" + UI.PST_KEYWORD + " 并点击可加入研究队列";

        private static readonly IDetouredField<KInputController, Modifier> ACTIVE_MODIFIERS =
            PDetours.DetourField<KInputController, Modifier>("mActiveModifiers");

        internal static readonly Action<Research, Tech> ADD_TECH =
            typeof(Research).Detour<Action<Research, Tech>>("AddTechToQueue");

        private static readonly IDetouredField<ResearchEntry, LocText> RESEARCH_NAME =
            PDetours.DetourField<ResearchEntry, LocText>("researchName");

        private static readonly IDetouredField<Research, IList<TechInstance>> QUEUED_TECH =
            PDetours.DetourField<Research, IList<TechInstance>>("queuedTech");

        private static readonly IDetouredField<ManagementMenu, ResearchScreen> RESEARCH_SCREEN =
            PDetours.DetourField<ManagementMenu, ResearchScreen>("researchScreen");

        public static void Register(Harmony harmony)
        {
            ModEntry.PatchClasses(harmony,
                typeof(Research_AddTechToQueue_Patch),
                typeof(Research_CancelResearch_Patch),
                typeof(Research_SetActiveResearch_Patch),
                typeof(ResearchEntry_OnResearchCanceled_Patch),
                typeof(ResearchEntry_OnResearchClicked_Patch),
                typeof(ResearchEntry_SetTech_Patch),
                typeof(ResearchScreen_OnSpawn_Patch),
                typeof(SaveGame_OnPrefabInit_Patch));
        }

        [HarmonyPatch(typeof(Research), "AddTechToQueue")]
        private static class Research_AddTechToQueue_Patch
        {
            private static bool Prefix(List<TechInstance> ___queuedTech, Tech tech)
            {
                var toAdd = DictionaryPool<string, TechInstance, Research>.Allocate();
                var sorted = ListPool<TechInstance, Research>.Allocate();

                AddTechToQueue(___queuedTech, toAdd, tech);
                sorted.AddRange(toAdd.Values);
                sorted.Sort(TechTierSorter.Instance);
                ___queuedTech.AddRange(sorted);
                UpdateResearchOrder(___queuedTech);

                toAdd.Recycle();
                sorted.Recycle();
                return false;
            }
        }

        [HarmonyPatch(typeof(Research), nameof(Research.CancelResearch))]
        private static class Research_CancelResearch_Patch
        {
            private static void Postfix(List<TechInstance> ___queuedTech)
            {
                UpdateResearchOrder(___queuedTech);
            }
        }

        [HarmonyPatch(typeof(Research), nameof(Research.SetActiveResearch))]
        private static class Research_SetActiveResearch_Patch
        {
            private static void Postfix(List<TechInstance> ___queuedTech)
            {
                UpdateResearchOrder(___queuedTech);
            }

            private static IEnumerable<CodeInstruction> Transpiler(IEnumerable<CodeInstruction> method)
            {
                var sortMethod = typeof(List<TechInstance>).GetMethodSafe("Sort", false, typeof(Comparison<TechInstance>));
                return sortMethod != null ? PPatchTools.RemoveMethodCall(method, sortMethod) : method;
            }
        }

        [HarmonyPatch(typeof(ResearchEntry), "OnResearchCanceled")]
        private static class ResearchEntry_OnResearchCanceled_Patch
        {
            private static bool Prefix(Tech ___targetTech)
            {
                return OnResearchCanceled(___targetTech);
            }
        }

        [HarmonyPatch(typeof(ResearchEntry), "OnResearchClicked")]
        private static class ResearchEntry_OnResearchClicked_Patch
        {
            private static bool Prefix(Tech ___targetTech)
            {
                return OnResearchClicked(___targetTech);
            }
        }

        [HarmonyPatch(typeof(ResearchEntry), nameof(ResearchEntry.SetTech))]
        private static class ResearchEntry_SetTech_Patch
        {
            private static void Postfix(LocText ___researchName, Tech newTech)
            {
                if (newTech != null && ___researchName != null && ___researchName.TryGetComponent(out ToolTip tip))
                {
                    string existing = tip.GetMultiString(0);
                    string shiftName = GameUtil.GetKeycodeLocalized(KKeyCode.LeftShift) ?? "SHIFT";
                    tip.SetSimpleTooltip(existing + "\r\n\r\n" + string.Format(QueueTooltipFormat, shiftName));
                }
            }
        }

        [HarmonyPatch(typeof(ResearchScreen), "OnSpawn")]
        private static class ResearchScreen_OnSpawn_Patch
        {
            private static void Postfix()
            {
                var research = Research.Instance;
                if (research == null)
                    return;

                var queue = research.GetResearchQueue();
                if (queue != null && queue.Count > 0)
                    research.SetActiveResearch(queue[queue.Count - 1]?.tech, false);
            }
        }

        [HarmonyPatch(typeof(SaveGame), "OnPrefabInit")]
        private static class SaveGame_OnPrefabInit_Patch
        {
            private static void Postfix(SaveGame __instance)
            {
                if (__instance != null)
                    __instance.gameObject.AddOrGet<SavedResearchQueue>();
            }
        }

        private static void AddTechToQueue(IList<TechInstance> queuedTech, IDictionary<string, TechInstance> techsToAdd, Tech tech)
        {
            if (tech == null || Research.Instance == null)
                return;

            var inst = Research.Instance.GetOrAdd(tech);
            string id = tech.Id;
            if (techsToAdd.ContainsKey(id) || inst.IsComplete())
                return;

            for (int i = 0; i < queuedTech.Count; i++)
            {
                if (queuedTech[i].tech.Id == id)
                    return;
            }

            if (inst.tech.requiredTech != null)
            {
                for (int i = 0; i < inst.tech.requiredTech.Count; i++)
                    AddTechToQueue(queuedTech, techsToAdd, inst.tech.requiredTech[i]);
            }

            techsToAdd.Add(id, inst);
        }

        private static KInputController GetInputController()
        {
            return Global.GetInputManager()?.GetDefaultController();
        }

        private static bool OnResearchCanceled(Tech targetTech)
        {
            var menu = ManagementMenu.Instance;
            var screen = menu != null ? RESEARCH_SCREEN.Get(menu) : null;
            var research = Research.Instance;

            if (research != null && screen != null && targetTech != null && !targetTech.IsComplete())
            {
                var queue = QUEUED_TECH.Get(research);
                RemoveResearch(screen, queue, targetTech);
                research.SetActiveResearch(queue.Count > 0 ? queue[queue.Count - 1].tech : null, false);
                return false;
            }

            return true;
        }

        private static bool OnResearchClicked(Tech targetTech)
        {
            var input = GetInputController();
            var menu = ManagementMenu.Instance;
            var screen = menu != null ? RESEARCH_SCREEN.Get(menu) : null;
            var research = Research.Instance;

            if (input == null || research == null || DebugHandler.InstantBuildMode || screen == null || targetTech == null)
                return true;

            bool shiftHeld = (ACTIVE_MODIFIERS.Get(input) & Modifier.Shift) != 0;
            var queue = QUEUED_TECH.Get(research);
            string id = targetTech.Id;

            int existingIdx = -1;
            for (int i = 0; i < queue.Count; i++)
            {
                if (queue[i].tech.Id == id)
                {
                    existingIdx = i;
                    break;
                }
            }

            if (existingIdx >= 0)
            {
                RemoveResearch(screen, queue, targetTech);
                research.SetActiveResearch(queue.Count > 0 ? queue[queue.Count - 1].tech : null, false);
            }
            else
            {
                if (shiftHeld)
                    ADD_TECH(research, targetTech);
                else
                    screen.CancelResearch();

                research.SetActiveResearch(targetTech, !shiftHeld);
            }

            return false;
        }

        private static void RemoveResearch(ResearchScreen screen, IList<TechInstance> queue, Tech targetTech)
        {
            if (targetTech == null)
                return;

            string id = targetTech.Id;
            for (int i = 0; i < queue.Count; i++)
            {
                if (queue[i].tech.Id == id)
                {
                    var entry = screen.GetEntry(targetTech);
                    queue.RemoveAt(i);
                    entry?.QueueStateChanged(false);

                    var unlocked = targetTech.unlockedTech;
                    if (unlocked != null)
                    {
                        for (int j = 0; j < unlocked.Count; j++)
                            RemoveResearch(screen, queue, unlocked[j]);
                    }
                    break;
                }
            }
        }

        private static void UpdateResearchOrder(IList<TechInstance> queuedTech)
        {
            var menu = ManagementMenu.Instance;
            var screen = menu != null ? RESEARCH_SCREEN.Get(menu) : null;
            if (queuedTech == null || screen == null || RESEARCH_NAME == null)
                return;

            var orderMap = DictionaryPool<string, int, ResearchScreen>.Allocate();
            for (int i = 0; i < queuedTech.Count; i++)
            {
                string techId = queuedTech[i].tech.Id;
                if (!orderMap.ContainsKey(techId))
                    orderMap.Add(techId, i + 1);
            }

            foreach (var tech in Db.Get().Techs.resources)
            {
                var entry = screen.GetEntry(tech);
                var label = entry != null ? RESEARCH_NAME.Get(entry) : null;
                if (label != null)
                {
                    if (orderMap.TryGetValue(tech.Id, out int idx))
                        label.SetText(string.Format(QueueFormat, tech.Name, idx));
                    else
                        label.SetText(tech.Name);
                }
            }

            orderMap.Recycle();
        }
    }

    internal sealed class TechTierSorter : IComparer<TechInstance>
    {
        public static readonly TechTierSorter Instance = new TechTierSorter();
        private TechTierSorter() { }

        public int Compare(TechInstance x, TechInstance y)
        {
            if (x?.tech == null || y?.tech == null)
                return 0;

            int cmp = x.tech.tier.CompareTo(y.tech.tier);
            return cmp != 0 ? cmp : string.Compare(x.tech.Id, y.tech.Id, StringComparison.Ordinal);
        }
    }

    [SerializationConfig(MemberSerialization.OptIn)]
    public sealed class SavedResearchQueue : KMonoBehaviour, ISaveLoadable
    {
        [Serialize]
        private List<string> techQueue = new List<string>(16);

        [OnSerializing]
        internal void OnSerializing()
        {
            techQueue.Clear();
            var research = Research.Instance;
            if (research == null)
                return;

            var queue = research.GetResearchQueue();
            for (int i = 0; i < queue.Count; i++)
                techQueue.Add(queue[i].tech.Id);
        }

        [OnDeserialized]
        internal void OnDeserialized()
        {
            var research = Research.Instance;
            if (research == null || techQueue == null)
                return;

            var techs = Db.Get().Techs;
            Tech last = null;
            research.SetActiveResearch(null, true);

            for (int i = 0; i < techQueue.Count; i++)
            {
                var tech = techs.TryGet(techQueue[i]);
                if (tech != null)
                {
                    ResearchQueueModule.ADD_TECH(research, tech);
                    last = tech;
                }
            }

            research.SetActiveResearch(last, false);
        }
    }
}
