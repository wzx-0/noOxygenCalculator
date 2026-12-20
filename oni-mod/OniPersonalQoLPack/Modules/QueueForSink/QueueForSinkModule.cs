using System;
using System.Collections;
using System.Threading;
using HarmonyLib;
using Klei;
using PeterHan.PLib.Core;
using UnityEngine;

namespace OniPersonalQoLPack.Modules.QueueForSink
{
    /// <summary>
    /// 洗手池与矿石洗涤器排队（替代 Queue For Sinks 1881925531）：
    /// 当洗手池/洗手盆/矿石洗涤器被占用时，其他复制人自觉排队等待而非直接跳过。
    /// </summary>
    internal static class QueueForSinkModule
    {
        public static void Register(Harmony harmony)
        {
            ModEntry.PatchClasses(harmony,
                typeof(HandSanitizer_Work_OnPrefabInit_Patch),
                typeof(OreScrubber_Work_OnPrefabInit_Patch));
        }

        [HarmonyPatch(typeof(HandSanitizer.Work), "OnPrefabInit")]
        private static class HandSanitizer_Work_OnPrefabInit_Patch
        {
            private static void Postfix(HandSanitizer.Work __instance)
            {
                if (__instance != null)
                    __instance.gameObject.AddOrGet<SinkCheckpoint>();
            }
        }

        [HarmonyPatch(typeof(OreScrubber.Work), "OnPrefabInit")]
        private static class OreScrubber_Work_OnPrefabInit_Patch
        {
            private static void Postfix(OreScrubber.Work __instance)
            {
                if (__instance != null)
                    __instance.gameObject.AddOrGet<ScrubberCheckpoint>();
            }
        }
    }

    public abstract class WorkCheckpoint<T> : KMonoBehaviour where T : Workable
    {
        private sealed class WorkCheckpointReactable : Reactable
        {
            private static readonly ObjectLayer NUM_LAYERS = PGameUtils.GetObjectLayer("NumLayers", ObjectLayer.NumLayers);

            private bool begun;
            private readonly WorkCheckpoint<T> checkpoint;
            private readonly KAnimFile distractedAnim;
            private Navigator nav;

            internal WorkCheckpointReactable(WorkCheckpoint<T> checkpoint)
                : base(checkpoint.gameObject, "WorkCheckpointReactable", Db.Get().ChoreTypes.Checkpoint,
                    1, 1, false, 0f, 0f, float.PositiveInfinity, 0f, NUM_LAYERS)
            {
                begun = false;
                this.checkpoint = checkpoint;
                distractedAnim = Assets.GetAnim("anim_idle_distracted_kanim");
                preventChoreInterruption = false;
            }

            private bool InQueue()
            {
                if (checkpoint.workable.GetWorker() != null)
                    return true;
                return begun && !checkpoint.TryTakeToken();
            }

            protected override void InternalBegin()
            {
                reactor.TryGetComponent(out nav);
                if (reactor.TryGetComponent(out KBatchedAnimController anim))
                {
                    anim.AddAnimOverrides(distractedAnim, 1f);
                    anim.Play("idle_pre", KAnim.PlayMode.Once);
                    anim.Queue("idle_default", KAnim.PlayMode.Loop);
                }
                checkpoint.CreateNewReactable();
                begun = true;
            }

            public override bool InternalCanBegin(GameObject newReactor, Navigator.ActiveTransition transition)
            {
                if (checkpoint == null || checkpoint.workable == null)
                {
                    Cleanup();
                    return false;
                }

                return reactor == null && MustStop(newReactor, transition.x);
            }

            protected override void InternalCleanup()
            {
                if (reactor != null && reactor.TryGetComponent(out StateMachineController smc))
                {
                    var smi = smc.GetSMI<ReactionMonitor.Instance>();
                    smi?.ClearLastReaction();
                }
                nav = null;
                begun = false;
            }

            protected override void InternalEnd()
            {
                if (reactor != null && reactor.TryGetComponent(out KBatchedAnimController anim))
                {
                    anim.RemoveAnimOverrides(distractedAnim);
                }
            }

            private bool MustStop(GameObject dupe, float x)
            {
                if (checkpoint == null || checkpoint.direction == null || dupe == null)
                    return false;

                var allowed = checkpoint.direction.allowedDirection;
                bool dirMatches = allowed == WorkableReactable.AllowedDirection.Any ||
                    ((allowed == WorkableReactable.AllowedDirection.Left) == (x < 0f));

                if (dirMatches && checkpoint.MustStop(dupe, x))
                {
                    var suffocation = dupe.GetSMI<SuffocationMonitor.Instance>();
                    if (suffocation == null || !suffocation.IsSuffocating())
                        return InQueue();
                }

                return false;
            }

            public override void Update(float dt)
            {
                if (checkpoint == null || checkpoint.workable == null || nav == null)
                {
                    Cleanup();
                    return;
                }

                nav.AdvancePath(false);
                if (!nav.path.IsValid() || !MustStop(reactor, nav.GetNextTransition().x))
                {
                    Cleanup();
                }
            }
        }

        [MyCmpReq]
        protected DirectionControl direction;

        protected bool inUse;
        private WorkCheckpointReactable reactable;
        private volatile int token;
        private T workable;

        protected WorkCheckpoint()
        {
            token = 0;
        }

        private void ClearReactable()
        {
            if (reactable != null)
            {
                reactable.Cleanup();
                reactable = null;
            }
        }

        private void CreateNewReactable()
        {
            reactable = new WorkCheckpointReactable(this);
        }

        private void HandleWorkableAction(Workable _, Workable.WorkableEvent evt)
        {
            if (evt == Workable.WorkableEvent.WorkStarted)
            {
                token = 1;
                inUse = true;
            }
            else if (evt == Workable.WorkableEvent.WorkCompleted || evt == Workable.WorkableEvent.WorkStopped)
            {
                inUse = false;
            }
        }

        protected abstract bool MustStop(GameObject reactor, float dir);

        protected override void OnCleanUp()
        {
            base.OnCleanUp();
            ClearReactable();
            if (workable != null)
                workable.OnWorkableEventCB -= HandleWorkableAction;
            token = 0;
        }

        protected override void OnSpawn()
        {
            base.OnSpawn();
            if (gameObject.TryGetComponent(out workable))
                workable.OnWorkableEventCB += HandleWorkableAction;
            CreateNewReactable();
        }

        private IEnumerator ReleaseToken()
        {
            yield return null;
            yield return null;
            if (workable != null && workable.GetWorker() == null)
                token = 1;
        }

        internal bool TryTakeToken()
        {
            bool taken = Interlocked.CompareExchange(ref token, 0, 1) == 1;
            if (taken)
                StartCoroutine(ReleaseToken());
            return taken;
        }
    }

    public sealed class SinkCheckpoint : WorkCheckpoint<HandSanitizer.Work>
    {
        private readonly int buildingLayer;

        [MyCmpReq]
        private HandSanitizer handSanitizer;

        public SinkCheckpoint()
        {
            buildingLayer = (int)PGameUtils.GetObjectLayer("Building", ObjectLayer.Building);
        }

        private bool CheckForOtherSink(bool dir)
        {
            var go = gameObject;
            bool mustStop = true;
            if (go != null)
            {
                int cell = Grid.PosToCell(go);
                if (Grid.IsValidCell(cell))
                {
                    int width = go.TryGetComponent(out Building b) ? b.Def.WidthInCells : 2;
                    cell = Grid.OffsetCell(cell, new CellOffset(dir ? width : -width, 0));
                    if (Grid.IsValidBuildingCell(cell))
                    {
                        var other = Grid.Objects[cell, buildingLayer];
                        if (other != null)
                        {
                            mustStop = go.PrefabID() != other.PrefabID()
                                || !other.TryGetComponent(out Operational op) || !op.IsOperational
                                || !other.TryGetComponent(out DirectionControl otherDir) || otherDir.allowedDirection != direction.allowedDirection;

                            if (!mustStop && other != go && other.TryGetComponent(out SinkCheckpoint otherCp) && otherCp.inUse)
                                mustStop = otherCp.CheckForOtherSink(dir);
                        }
                    }
                }
            }
            return mustStop;
        }

        private bool NeedsToUse(GameObject dupe)
        {
            if (handSanitizer != null && handSanitizer.alwaysUse)
                return true;
            return dupe.TryGetComponent(out PrimaryElement pe) && pe.DiseaseIdx != SimUtil.DiseaseInfo.Invalid.idx;
        }

        protected override bool MustStop(GameObject reactor, float dir)
        {
            return NeedsToUse(reactor) && CheckForOtherSink(dir > 0f);
        }
    }

    public sealed class ScrubberCheckpoint : WorkCheckpoint<OreScrubber.Work>
    {
        private readonly int buildingLayer;

        public ScrubberCheckpoint()
        {
            buildingLayer = (int)PGameUtils.GetObjectLayer("Building", ObjectLayer.Building);
        }

        private bool CheckForOtherScrubber(bool dir)
        {
            var go = gameObject;
            bool mustStop = true;
            if (go != null)
            {
                int cell = Grid.PosToCell(go);
                if (Grid.IsValidCell(cell))
                {
                    int width = go.TryGetComponent(out Building b) ? b.Def.WidthInCells : 3;
                    cell = Grid.OffsetCell(cell, new CellOffset(dir ? width : -width, 0));
                    if (Grid.IsValidBuildingCell(cell))
                    {
                        var other = Grid.Objects[cell, buildingLayer];
                        if (other != null)
                        {
                            mustStop = go.PrefabID() != other.PrefabID()
                                || !other.TryGetComponent(out Operational op) || !op.IsOperational
                                || !other.TryGetComponent(out DirectionControl otherDir) || otherDir.allowedDirection != direction.allowedDirection;

                            if (!mustStop && other != go && other.TryGetComponent(out ScrubberCheckpoint otherCp) && otherCp.inUse)
                                mustStop = otherCp.CheckForOtherScrubber(dir);
                        }
                    }
                }
            }
            return mustStop;
        }

        protected override bool MustStop(GameObject reactor, float dir)
        {
            bool hasDiseasedItem = false;
            if (reactor.TryGetComponent(out Storage storage) && storage.items != null)
            {
                foreach (var item in storage.items)
                {
                    if (item != null && item.TryGetComponent(out PrimaryElement pe) &&
                        pe.DiseaseIdx != SimUtil.DiseaseInfo.Invalid.idx && !item.HasTag(GameTags.Edible))
                    {
                        hasDiseasedItem = true;
                        break;
                    }
                }
            }
            return hasDiseasedItem && CheckForOtherScrubber(dir > 0f);
        }
    }
}
