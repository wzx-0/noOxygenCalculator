using System.Collections.Generic;
using KSerialization;
using OniRecipeStockControlMod.Engine;
using OniRecipeStockControlMod.Models;
using UnityEngine;

namespace OniRecipeStockControlMod.Components
{
    /// <summary>
    /// 挂载于所有 ComplexFabricator 制造建筑上的按星球库存自动生产控制器。
    /// 采用 ISim1000ms + 可配置扫描周期（默认 5s，支持热修改）+ 稀疏活跃列表，未启用规则时零开销。
    /// </summary>
    [SerializationConfig(MemberSerialization.OptIn)]
    public sealed class RecipeStockController : KMonoBehaviour, ISim1000ms
    {
        private ComplexFabricator fabricator;

        [Serialize]
        private List<RecipeStockRule> serializedRules = new List<RecipeStockRule>();

        private readonly Dictionary<string, RecipeStockRule> ruleMap = new Dictionary<string, RecipeStockRule>();
        private readonly List<RecipeStockRule> activeRules = new List<RecipeStockRule>();
        private readonly Dictionary<string, ComplexRecipe> recipeCache = new Dictionary<string, ComplexRecipe>();

        private float elapsedSeconds;

        /// <summary>
        /// 内部更新队列标记，用于区分“Mod 自动改队列”与“玩家手动点击 +/-/∞”。
        /// </summary>
        public bool IsApplyingQueueChange { get; private set; }

        /// <summary>
        /// 状态更新通知（供当前打开的 UI 面板实时同步勾选框与库存文字）。
        /// </summary>
        public event System.Action OnStateChanged;

        protected override void OnPrefabInit()
        {
            base.OnPrefabInit();
            Subscribe((int)GameHashes.CopySettings, OnCopySettings);
        }

        protected override void OnSpawn()
        {
            base.OnSpawn();
            fabricator = GetComponent<ComplexFabricator>();
            RebuildIndexes();
            // 错开不同建筑的初始计时，进一步平滑多建筑同时检查的帧分布
            elapsedSeconds = Random.Range(0f, GetCheckIntervalSeconds());
        }

        private float GetCheckIntervalSeconds()
        {
            return ModOptions.Current.GetClampedCheckIntervalSeconds();
        }

        private void RebuildIndexes()
        {
            ruleMap.Clear();
            activeRules.Clear();
            recipeCache.Clear();

            if (fabricator != null)
            {
                var recipes = fabricator.GetRecipes();
                if (recipes != null)
                {
                    for (int i = 0; i < recipes.Length; i++)
                    {
                        var r = recipes[i];
                        if (r != null && !string.IsNullOrEmpty(r.id))
                            recipeCache[r.id] = r;
                    }
                }
            }

            if (serializedRules == null)
                serializedRules = new List<RecipeStockRule>();

            for (int i = 0; i < serializedRules.Count; i++)
            {
                var rule = serializedRules[i];
                if (rule == null || string.IsNullOrEmpty(rule.RecipeId))
                    continue;

                rule.SanitizeAfterDeserialize();
                ruleMap[rule.RecipeId] = rule;
                if (rule.Enabled)
                    activeRules.Add(rule);
            }
        }

        public RecipeStockRule GetOrCreateRule(string recipeId)
        {
            if (string.IsNullOrEmpty(recipeId))
                return null;

            if (ruleMap.TryGetValue(recipeId, out var existing))
                return existing;

            var opts = ModOptions.Current;
            var created = new RecipeStockRule(
                recipeId,
                opts.DefaultRestartThresholdEnabled,
                opts.GetClampedDefaultRestartPercent());
            serializedRules.Add(created);
            ruleMap[recipeId] = created;
            return created;
        }

        public RecipeStockRule GetRule(string recipeId)
        {
            if (string.IsNullOrEmpty(recipeId))
                return null;
            return ruleMap.TryGetValue(recipeId, out var rule) ? rule : null;
        }

        public void SetRuleEnabled(string recipeId, bool enabled)
        {
            var rule = GetOrCreateRule(recipeId);
            if (rule == null)
                return;

            if (rule.Enabled == enabled)
                return;

            rule.Enabled = enabled;
            if (!enabled)
                rule.IsProducing = false;

            RefreshActiveList();

            if (enabled)
            {
                // 立即评估一次，避免玩家打开开关后还要干等一个扫描周期
                EvaluateSingleRule(rule);
            }

            OnStateChanged?.Invoke();
        }

        public void NotifyRuleModified(string recipeId)
        {
            var rule = GetRule(recipeId);
            if (rule != null && rule.Enabled)
            {
                EvaluateSingleRule(rule);
                OnStateChanged?.Invoke();
            }
        }

        public void DisableRuleFromManualOverride(string recipeId)
        {
            if (IsApplyingQueueChange || string.IsNullOrEmpty(recipeId))
                return;

            if (ruleMap.TryGetValue(recipeId, out var rule) && rule.Enabled)
            {
                rule.Enabled = false;
                rule.IsProducing = false;
                RefreshActiveList();
                OnStateChanged?.Invoke();
            }
        }

        private void RefreshActiveList()
        {
            activeRules.Clear();
            for (int i = 0; i < serializedRules.Count; i++)
            {
                var r = serializedRules[i];
                if (r != null && r.Enabled)
                    activeRules.Add(r);
            }
        }

        public void SetSelectedOutputTag(string recipeId, Tag outputTag)
        {
            if (string.IsNullOrEmpty(recipeId) || !outputTag.IsValid)
                return;

            var rule = GetOrCreateRule(recipeId);
            if (rule == null)
                return;

            if (string.Equals(rule.SelectedOutputTagName, outputTag.Name, System.StringComparison.Ordinal))
                return;

            rule.SelectedOutputTagName = outputTag.Name;
            if (rule.Enabled)
                EvaluateSingleRule(rule);

            OnStateChanged?.Invoke();
        }

        public List<Tag> GetDistinctRecipeOutputs(ComplexRecipe recipe)
        {
            var outputs = new List<Tag>();
            if (recipe == null || recipe.results == null || recipe.results.Length == 0)
                return outputs;

            for (int i = 0; i < recipe.results.Length; i++)
            {
                Tag mat = recipe.results[i].material;
                if (!mat.IsValid)
                    continue;

                bool duplicate = false;
                for (int j = 0; j < outputs.Count; j++)
                {
                    if (outputs[j] == mat)
                    {
                        duplicate = true;
                        break;
                    }
                }

                if (!duplicate)
                    outputs.Add(mat);
            }

            return outputs;
        }

        public Tag GetSelectedOutputTag(ComplexRecipe recipe, RecipeStockRule rule = null)
        {
            var outputs = GetDistinctRecipeOutputs(recipe);
            if (outputs.Count == 0)
                return Tag.Invalid;

            if (rule == null && recipe != null)
                rule = GetRule(recipe.id);

            var tagNames = new List<string>(outputs.Count);
            for (int i = 0; i < outputs.Count; i++)
                tagNames.Add(outputs[i].Name);

            string resolvedName = SpecialBuildingStockMapper.ResolveSelectedOutputTagName(
                tagNames,
                rule != null ? rule.SelectedOutputTagName : string.Empty,
                preferSolidDefault: false);

            for (int i = 0; i < outputs.Count; i++)
            {
                if (outputs[i].Name == resolvedName)
                    return outputs[i];
            }

            return outputs[0];
        }

        public StockQueryResult QueryStock(ComplexRecipe recipe, RecipeStockRule rule = null)
        {
            Tag selectedRawTag = GetSelectedOutputTag(recipe, rule);
            return WorldStockQueryService.QueryStock(this, selectedRawTag);
        }

        public float QueryCurrentWorldStockKg(ComplexRecipe recipe, out Tag primaryTag)
        {
            var result = QueryStock(recipe);
            primaryTag = result.MonitoredTag;
            return result.TotalKg;
        }

        public void Sim1000ms(float dt)
        {
            // 未启用任何规则时直接 0 开销跳过
            if (activeRules.Count == 0 || fabricator == null)
                return;

            elapsedSeconds += dt;
            if (elapsedSeconds < GetCheckIntervalSeconds())
                return;

            elapsedSeconds = 0f;
            EvaluateAllActiveRules();
        }

        public void EvaluateAllActiveRules()
        {
            if (fabricator == null || activeRules.Count == 0)
                return;

            for (int i = 0; i < activeRules.Count; i++)
            {
                EvaluateSingleRule(activeRules[i]);
            }

            OnStateChanged?.Invoke();
        }

        private void EvaluateSingleRule(RecipeStockRule rule)
        {
            if (rule == null || !rule.Enabled || fabricator == null)
                return;

            if (!recipeCache.TryGetValue(rule.RecipeId, out var recipe) || recipe == null)
            {
                var recipes = fabricator.GetRecipes();
                if (recipes != null)
                {
                    for (int i = 0; i < recipes.Length; i++)
                    {
                        if (recipes[i] != null && recipes[i].id == rule.RecipeId)
                        {
                            recipe = recipes[i];
                            recipeCache[rule.RecipeId] = recipe;
                            break;
                        }
                    }
                }
            }

            if (recipe == null)
                return;

            var stockResult = QueryStock(recipe, rule);
            bool shouldProduce = StockRuleEvaluator.Evaluate(rule, stockResult.TotalKg);
            int desiredQueueCount = shouldProduce ? ComplexFabricator.QUEUE_INFINITE : 0;
            int currentQueueCount = fabricator.GetRecipeQueueCount(recipe);

            if (currentQueueCount == desiredQueueCount)
                return;

            IsApplyingQueueChange = true;
            try
            {
                fabricator.SetRecipeQueueCount(recipe, desiredQueueCount);
            }
            finally
            {
                IsApplyingQueueChange = false;
            }
        }

        private void OnCopySettings(object data)
        {
            if (!(data is GameObject sourceGo))
                return;

            var source = sourceGo.GetComponent<RecipeStockController>();
            if (source == null || source == this)
                return;

            serializedRules.Clear();
            for (int i = 0; i < source.serializedRules.Count; i++)
            {
                var r = source.serializedRules[i];
                if (r != null)
                    serializedRules.Add(r.Clone());
            }

            RebuildIndexes();
            EvaluateAllActiveRules();
            OnStateChanged?.Invoke();
        }
    }
}
