using System.Collections.Generic;
using KSerialization;
using OniRecipeStockControlMod.Engine;
using OniRecipeStockControlMod.Models;
using UnityEngine;

namespace OniRecipeStockControlMod.Components
{
    /// <summary>
    /// 通用单配方/固定转化产物建筑控制器：
    /// 自动识别堆肥堆 (Compost) 以及所有 ElementConverter 转化建筑（水筛、脱臭器、氧石精炼炉、
    /// 漂白石料斗、藻类蒸馏器、肥料合成器、乙醇蒸馏器、原油精炼器、聚合物压塑器、电解器、制氧机等）。
    /// 运行时动态解析建筑产物（不依赖 Prefab 字段拷贝），确保建造与读档 100% 稳定。
    /// </summary>
    [SerializationConfig(MemberSerialization.OptIn)]
    public sealed class BuildingStockController : KMonoBehaviour, ISim1000ms
    {
        public static readonly Operational.Flag StockLimitFlag =
            new Operational.Flag("RecipeStockControl_StockLimit", Operational.Flag.Type.Requirement);

        private Operational operational;
        private ManualDeliveryKG[] manualDeliveries;

        [Serialize]
        private RecipeStockRule rule;

        private readonly List<Tag> availableOutputs = new List<Tag>();
        private Tag activeOutputTag = Tag.Invalid;

        private float elapsedSeconds;
        private bool isBlockedByStock;
        private bool outputsResolved;

        public event System.Action OnStateChanged;

        public IReadOnlyList<Tag> AvailableOutputs
        {
            get
            {
                EnsureOutputsResolved();
                return availableOutputs;
            }
        }

        public Tag ActiveOutputTag
        {
            get
            {
                EnsureOutputsResolved();
                return activeOutputTag;
            }
        }

        public bool HasValidOutputs
        {
            get
            {
                EnsureOutputsResolved();
                return availableOutputs.Count > 0 && activeOutputTag.IsValid;
            }
        }

        public RecipeStockRule Rule
        {
            get
            {
                EnsureOutputsResolved();
                if (rule == null)
                {
                    var opts = ModOptions.Current;
                    string id = activeOutputTag.IsValid ? activeOutputTag.Name : "building";
                    rule = new RecipeStockRule(
                        id,
                        opts.DefaultRestartThresholdEnabled,
                        opts.GetClampedDefaultRestartPercent());
                    rule.SelectedOutputTagName = activeOutputTag.IsValid ? activeOutputTag.Name : string.Empty;
                }
                else
                {
                    rule.SanitizeAfterDeserialize();
                }
                return rule;
            }
        }

        protected override void OnPrefabInit()
        {
            base.OnPrefabInit();
            Subscribe((int)GameHashes.CopySettings, OnCopySettings);
        }

        protected override void OnSpawn()
        {
            base.OnSpawn();
            operational = GetComponent<Operational>();
            manualDeliveries = GetComponents<ManualDeliveryKG>();
            outputsResolved = false;
            EnsureOutputsResolved();

            if (rule != null)
            {
                rule.SanitizeAfterDeserialize();
                RestoreSelectedOutputFromRule();
            }

            elapsedSeconds = Random.Range(0f, GetCheckIntervalSeconds());
            // 读档/建造后立即按已保存规则强制同步一次状态，确保停产/恢复状态与任务列表立刻对齐
            EvaluateNow(forceApply: true);
        }

        private void EnsureOutputsResolved()
        {
            if (outputsResolved)
                return;

            outputsResolved = true;
            availableOutputs.Clear();
            activeOutputTag = Tag.Invalid;

            // 1. 堆肥堆 (Compost) 固定产出泥土
            if (GetComponent<Compost>() != null)
            {
                AddUniqueOutput(SimHashes.Dirt.CreateTag());
            }

            // 2. 所有 ElementConverter 建筑的转化产物
            var converters = GetComponents<ElementConverter>();
            if (converters != null)
            {
                for (int c = 0; c < converters.Length; c++)
                {
                    var conv = converters[c];
                    if (conv == null || conv.outputElements == null)
                        continue;

                    for (int i = 0; i < conv.outputElements.Length; i++)
                    {
                        var hash = conv.outputElements[i].elementHash;
                        if (hash == SimHashes.Vacuum || hash == SimHashes.Void)
                            continue;
                        AddUniqueOutput(hash.CreateTag());
                    }
                }
            }

            if (availableOutputs.Count > 0)
            {
                // 默认优先选择固体主产物（如水筛的污染土、脱臭器的粘土、压塑器的塑料），若无固体则选第一个产物
                activeOutputTag = availableOutputs[0];
                for (int i = 0; i < availableOutputs.Count; i++)
                {
                    var elem = ElementLoader.GetElement(availableOutputs[i]);
                    if (elem != null && elem.IsSolid)
                    {
                        activeOutputTag = availableOutputs[i];
                        break;
                    }
                }

                RestoreSelectedOutputFromRule();
            }
        }

        private void AddUniqueOutput(Tag tag)
        {
            if (!tag.IsValid)
                return;
            for (int i = 0; i < availableOutputs.Count; i++)
            {
                if (availableOutputs[i] == tag)
                    return;
            }
            availableOutputs.Add(tag);
        }

        private void RestoreSelectedOutputFromRule()
        {
            if (rule == null || string.IsNullOrEmpty(rule.SelectedOutputTagName) || availableOutputs.Count == 0)
                return;

            Tag savedTag = new Tag(rule.SelectedOutputTagName);
            for (int i = 0; i < availableOutputs.Count; i++)
            {
                if (availableOutputs[i] == savedTag)
                {
                    activeOutputTag = savedTag;
                    return;
                }
            }
        }

        public void SetSelectedOutputTag(Tag outputTag)
        {
            EnsureOutputsResolved();
            if (!outputTag.IsValid || availableOutputs.Count == 0)
                return;

            int idx = availableOutputs.IndexOf(outputTag);
            if (idx < 0)
                return;

            if (activeOutputTag == outputTag &&
                string.Equals(Rule.SelectedOutputTagName, outputTag.Name, System.StringComparison.Ordinal))
            {
                return;
            }

            activeOutputTag = outputTag;
            Rule.SelectedOutputTagName = activeOutputTag.Name;
            EvaluateNow();
        }

        public void CycleSelectedOutput()
        {
            EnsureOutputsResolved();
            if (availableOutputs.Count <= 1)
                return;

            int idx = availableOutputs.IndexOf(activeOutputTag);
            int nextIdx = (idx + 1) % availableOutputs.Count;
            SetSelectedOutputTag(availableOutputs[nextIdx]);
        }

        private float GetCheckIntervalSeconds()
        {
            return ModOptions.Current.GetClampedCheckIntervalSeconds();
        }

        public StockQueryResult QueryStock()
        {
            EnsureOutputsResolved();
            return WorldStockQueryService.QueryStock(this, activeOutputTag);
        }

        public float QueryCurrentWorldStockKg()
        {
            return QueryStock().TotalKg;
        }

        public void Sim1000ms(float dt)
        {
            if (rule == null || !rule.Enabled || !HasValidOutputs)
                return;

            elapsedSeconds += dt;
            if (elapsedSeconds < GetCheckIntervalSeconds())
                return;

            elapsedSeconds = 0f;
            EvaluateNow();
        }

        public void EvaluateNow()
        {
            EvaluateNow(forceApply: false);
        }

        private void EvaluateNow(bool forceApply)
        {
            EnsureOutputsResolved();
            if (rule == null || !rule.Enabled || !activeOutputTag.IsValid)
            {
                ApplyStockBlock(blocked: false, force: forceApply);
                OnStateChanged?.Invoke();
                return;
            }

            var stockResult = QueryStock();
            bool shouldProduce = StockRuleEvaluator.Evaluate(rule, stockResult.TotalKg);
            ApplyStockBlock(blocked: !shouldProduce, force: forceApply);
            OnStateChanged?.Invoke();
        }

        private void ApplyStockBlock(bool blocked, bool force = false)
        {
            if (!force && isBlockedByStock == blocked)
                return;

            isBlockedByStock = blocked;

            if (operational != null)
                operational.SetFlag(StockLimitFlag, !blocked);

            if (manualDeliveries != null)
            {
                for (int i = 0; i < manualDeliveries.Length; i++)
                {
                    if (manualDeliveries[i] != null)
                        manualDeliveries[i].Pause(blocked, "Stock limit reached");
                }
            }
        }

        private void OnCopySettings(object data)
        {
            if (!(data is GameObject sourceGo))
                return;

            var source = sourceGo.GetComponent<BuildingStockController>();
            if (source == null || source == this)
                return;

            rule = source.Rule.Clone();
            RestoreSelectedOutputFromRule();
            EvaluateNow();
            OnStateChanged?.Invoke();
        }
    }
}
