using System.Collections.Generic;
using HarmonyLib;
using PeterHan.PLib.Core;
using PeterHan.PLib.PatchManager;
using UnityEngine;

namespace OniPersonalQoLPack.Modules.FallingSand
{
    /// <summary>
    /// 掉落沙土自动挖掘（替代 Falling Sand 1855163252，消除旧 PLib 缺失类型警告）：
    /// 挖掘时追踪上方不稳定掉落物（沙子/泥土/雪等），落地成型后自动沿用原挖掘优先级下达挖掘任务。
    /// </summary>
    internal static class FallingSandModule
    {
        public static void Register(Harmony harmony, PPatchManager patchManager)
        {
            ModEntry.PatchClasses(harmony,
                typeof(Diggable_OnWorkTick_Patch),
                typeof(Diggable_OnCleanUp_Patch),
                typeof(UnstableGroundManager_RemoveFromPending_Patch),
                typeof(UnstableGroundManager_Spawn_Patch),
                typeof(UnstableGroundManager_Update_Patch));

            patchManager.RegisterPatchClass(typeof(FallingSandLifecycle));
        }

        private static class FallingSandLifecycle
        {
            [PLibMethod(RunAt.OnEndGame)]
            internal static void Cleanup()
            {
                FallingSandManager.Instance.ClearAll();
            }
        }

        [HarmonyPatch(typeof(Diggable), "OnWorkTick")]
        private static class Diggable_OnWorkTick_Patch
        {
            private static void Postfix(Diggable __instance)
            {
                if (__instance != null)
                    FallingSandManager.Instance.TrackDiggable(__instance);
            }
        }

        [HarmonyPatch(typeof(Diggable), "OnCleanUp")]
        private static class Diggable_OnCleanUp_Patch
        {
            private static void Postfix(Diggable __instance)
            {
                if (__instance != null)
                    FallingSandManager.Instance.UntrackDiggable(__instance);
            }
        }

        [HarmonyPatch(typeof(UnstableGroundManager), "RemoveFromPending")]
        private static class UnstableGroundManager_RemoveFromPending_Patch
        {
            private static void Postfix(int cell, List<int> ___pendingCells)
            {
                FallingSandManager.Instance.CheckDigQueue(cell);
                if (___pendingCells == null || ___pendingCells.Count < 1)
                    FallingSandManager.Instance.ClearDig();
            }
        }

        [HarmonyPatch(typeof(UnstableGroundManager), "Spawn", new[]
        {
            typeof(int), typeof(Element), typeof(float), typeof(float), typeof(byte), typeof(int)
        })]
        private static class UnstableGroundManager_Spawn_Patch
        {
            private static void Postfix(List<GameObject> ___fallingObjects, int cell)
            {
                if (___fallingObjects == null || ___fallingObjects.Count == 0)
                    return;

                var go = ___fallingObjects[___fallingObjects.Count - 1];
                if (go == null)
                    return;

                var diggable = FallingSandManager.Instance.FindDigErrand(cell);
                if (diggable == null)
                    return;

                var comp = go.AddComponent<FallFromDigging>();
                var prio = diggable.gameObject.GetComponentSafe<Prioritizable>();
                if (prio != null)
                    comp.Priority = prio.GetMasterPriority();
            }
        }

        [HarmonyPatch(typeof(UnstableGroundManager), "Update")]
        private static class UnstableGroundManager_Update_Patch
        {
            private static void Prefix(List<GameObject> ___fallingObjects)
            {
                if (___fallingObjects == null)
                    return;

                for (int i = 0; i < ___fallingObjects.Count; i++)
                {
                    var obj = ___fallingObjects[i];
                    if (obj != null)
                        CheckFallingObject(obj);
                }
            }
        }

        private static void CheckFallingObject(GameObject obj)
        {
            var comp = obj.GetComponentSafe<FallFromDigging>();
            if (comp == null)
                return;

            int cell = Grid.PosToCell(obj.transform.position);
            if (!Grid.IsValidCell(cell) || !Grid.IsVisible(cell))
                return;

            int below = Grid.CellBelow(cell);
            if (Grid.IsValidCell(below) && (Grid.Element[below].IsSolid || (Grid.Properties[below] & 4) != 0))
            {
                FallingSandManager.Instance.QueueDig(cell, comp.Priority);
            }
        }
    }

    public sealed class FallFromDigging : MonoBehaviour
    {
        public PrioritySetting Priority { get; set; }
    }

    internal sealed class FallingSandManager
    {
        private readonly Dictionary<int, PrioritySetting> digCells = new Dictionary<int, PrioritySetting>(32);
        private readonly Dictionary<Diggable, HashSet<int>> fallingCells = new Dictionary<Diggable, HashSet<int>>(32);

        public static FallingSandManager Instance { get; } = new FallingSandManager();

        private FallingSandManager() { }

        public void CheckDigQueue(int cell)
        {
            if (!digCells.TryGetValue(cell, out var priority))
                return;

            if (Grid.IsValidCell(cell) && Grid.IsSolidCell(cell))
            {
                var digGo = DigTool.PlaceDig(cell);
                var prio = digGo != null ? digGo.GetComponentSafe<Prioritizable>() : null;
                prio?.SetMasterPriority(priority);
            }

            digCells.Remove(cell);
        }

        public void ClearDig() => digCells.Clear();

        public void ClearAll()
        {
            digCells.Clear();
            fallingCells.Clear();
        }

        public Diggable FindDigErrand(int cell)
        {
            var stale = ListPool<Diggable, FallFromDigging>.Allocate();
            Diggable result = null;

            foreach (var kv in fallingCells)
            {
                if (kv.Key == null)
                    stale.Add(kv.Key);
                else if (kv.Value.Contains(cell))
                    result = kv.Key;
            }

            for (int i = 0; i < stale.Count; i++)
                fallingCells.Remove(stale[i]);
            stale.Recycle();

            return result;
        }

        private void GetFallingCells(int cell, ICollection<int> results)
        {
            if (World.Instance == null)
                return;

            var mgr = World.Instance.GetComponent<UnstableGroundManager>();
            if (mgr == null)
                return;

            var fallingAbove = mgr.GetCellsContainingFallingAbove(Grid.CellToXY(cell));
            bool cont;
            do
            {
                cont = Grid.IsValidCell(cell) && !Grid.Foundation[cell];
                if (!cont)
                    continue;

                if (Grid.Solid[cell])
                {
                    if (Grid.Element[cell].IsUnstable)
                        results.Add(cell);
                    else
                        cont = false;
                }
                else if (fallingAbove != null && fallingAbove.Contains(cell))
                {
                    results.Add(cell);
                }

                cell = Grid.CellAbove(cell);
            }
            while (cont);
        }

        public void QueueDig(int cell, PrioritySetting priority)
        {
            if (!digCells.ContainsKey(cell))
                digCells.Add(cell, priority);
        }

        public void TrackDiggable(Diggable instance)
        {
            int cell = Grid.PosToCell(instance);
            if (!Grid.IsValidCell(cell) || Grid.Solid[cell] || fallingCells.ContainsKey(instance))
                return;

            var cells = ListPool<int, FallFromDigging>.Allocate();
            GetFallingCells(cell, cells);
            if (cells.Count > 0)
                fallingCells.Add(instance, new HashSet<int>(cells));
            cells.Recycle();
        }

        public void UntrackDiggable(Diggable instance)
        {
            fallingCells.Remove(instance);
        }
    }
}
