using System.Collections.Generic;
using KSerialization;
using OniRecipeStockControlMod.Engine;
using OniRecipeStockControlMod.Models;
using UnityEngine;

namespace OniRecipeStockControlMod.Components
{
    /// <summary>
    /// 挂载于所有 ComplexFabricator 制造建筑上的按星球库存自动生产控制器。
    /// 支持产物上限控制与多原材料下限控制（独立或叠加），并在停产时平滑完成正在加工中的当前批次，不强行中断吐料。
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
                if (rule.IsAnyControlActive)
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
            if (!rule.HasEffectiveControl)
            {
                rule.IsProducing = false;
                rule.LastPauseReason = StockPauseReason.None;
            }

            RefreshActiveList();

            if (rule.HasEffectiveControl)
                EvaluateSingleRule(rule);

            OnStateChanged?.Invoke();
        }

        public void SetInputReserveEnabled(string recipeId, ComplexRecipe recipe, bool enabled)
        {
            var rule = GetOrCreateRule(recipeId);
            if (rule == null)
                return;

            if (rule.InputReserveEnabled == enabled)
                return;

            rule.InputReserveEnabled = enabled;
            if (enabled)
            {
                var ingredients = GetDistinctRecipeIngredients(recipe);
                var validNames = BuildTagNameList(ingredients);
                if (ingredients.Count > 0 && !rule.HasActiveIngredientReserve(validNames))
                {
                    // 首次打开原材料下限时自动勾选第一个原料，便于一键生效并微调
                    var first = rule.GetOrCreateIngredientReserve(ingredients[0].Name, defaultEnabled: true);
                    if (first != null)
                        first.Enabled = true;
                }
            }

            if (!rule.HasEffectiveControl)
            {
                rule.IsProducing = false;
                rule.LastPauseReason = StockPauseReason.None;
            }

            RefreshActiveList();

            if (rule.HasEffectiveControl)
                EvaluateSingleRule(rule);

            OnStateChanged?.Invoke();
        }

        public void NotifyRuleModified(string recipeId)
        {
            var rule = GetRule(recipeId);
            if (rule == null)
                return;

            RefreshActiveList();
            if (rule.HasEffectiveControl)
            {
                EvaluateSingleRule(rule);
            }
            else
            {
                rule.IsProducing = false;
                rule.LastPauseReason = StockPauseReason.None;
            }
            OnStateChanged?.Invoke();
        }

        public void DisableRuleFromManualOverride(string recipeId)
        {
            if (IsApplyingQueueChange || string.IsNullOrEmpty(recipeId))
                return;

            if (ruleMap.TryGetValue(recipeId, out var rule) && rule.IsAnyControlActive)
            {
                rule.Enabled = false;
                rule.InputReserveEnabled = false;
                rule.IsProducing = false;
                rule.LastPauseReason = StockPauseReason.None;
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
                if (r != null && r.IsAnyControlActive)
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
            if (rule.HasEffectiveControl)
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

                if (!ContainsTag(outputs, mat))
                    outputs.Add(mat);
            }

            return outputs;
        }

        public List<Tag> GetDistinctRecipeIngredients(ComplexRecipe recipe)
        {
            var ingredients = new List<Tag>();
            if (recipe == null || recipe.ingredients == null || recipe.ingredients.Length == 0)
                return ingredients;

            for (int i = 0; i < recipe.ingredients.Length; i++)
            {
                Tag mat = recipe.ingredients[i].material;
                if (!mat.IsValid)
                    continue;

                if (!ContainsTag(ingredients, mat))
                    ingredients.Add(mat);
            }

            return ingredients;
        }

        private static bool ContainsTag(List<Tag> list, Tag tag)
        {
            for (int i = 0; i < list.Count; i++)
            {
                if (list[i] == tag)
                    return true;
            }
            return false;
        }

        private static List<string> BuildTagNameList(List<Tag> tags)
        {
            var names = new List<string>(tags != null ? tags.Count : 0);
            if (tags != null)
            {
                for (int i = 0; i < tags.Count; i++)
                    names.Add(tags[i].Name);
            }
            return names;
        }

        public Tag GetSelectedOutputTag(ComplexRecipe recipe, RecipeStockRule rule = null)
        {
            var outputs = GetDistinctRecipeOutputs(recipe);
            if (outputs.Count == 0)
                return Tag.Invalid;

            if (rule == null && recipe != null)
                rule = GetRule(recipe.id);

            var tagNames = BuildTagNameList(outputs);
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

        public StockQueryResult QueryIngredientStock(Tag ingredientTag)
        {
            return WorldStockQueryService.QueryIngredientStock(this, ingredientTag);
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
            if (rule == null || fabricator == null)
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

            var ingredientTags = GetDistinctRecipeIngredients(recipe);
            var validIngredientNames = BuildTagNameList(ingredientTags);
            if (!rule.Enabled && !rule.HasActiveIngredientReserve(validIngredientNames))
            {
                rule.IsProducing = false;
                rule.LastPauseReason = StockPauseReason.None;
                return;
            }

            float outputStockKg = rule.Enabled ? QueryStock(recipe, rule).TotalKg : 0f;
            bool shouldProduce = StockRuleEvaluator.EvaluateCombined(
                rule,
                outputStockKg,
                tagName => QueryIngredientStock(new Tag(tagName)).TotalKg,
                validIngredientNames);

            bool isWorkingThisRecipe = fabricator.CurrentWorkingOrder != null &&
                                       string.Equals(fabricator.CurrentWorkingOrder.id, recipe.id, System.StringComparison.Ordinal);
            bool hasReadyBatch = isWorkingThisRecipe || HasBufferedFullBatch(recipe);
            int desiredQueueCount = StockRuleEvaluator.ComputeDesiredFabricatorQueueCount(
                shouldProduce,
                hasReadyBatch,
                ComplexFabricator.QUEUE_INFINITE);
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

        /// <summary>
        /// 判断本建筑内部输入/加工仓是否已经备齐至少一整批该配方所需原料：
        /// 若已备齐则把队列平滑收口为 1 让其做完这一批再停，避免把已搬入的材料浪费或搁置。
        /// </summary>
        private bool HasBufferedFullBatch(ComplexRecipe recipe)
        {
            if (fabricator == null || recipe == null || recipe.ingredients == null || recipe.ingredients.Length == 0)
                return false;

            var inSt = fabricator.inStorage;
            var buildSt = fabricator.buildStorage;
            if (inSt == null && buildSt == null)
                return false;

            for (int i = 0; i < recipe.ingredients.Length; i++)
            {
                var ing = recipe.ingredients[i];
                if (!ing.material.IsValid || ing.amount <= 0f)
                    continue;

                float buffered = 0f;
                if (inSt != null)
                    buffered += Mathf.Max(0f, inSt.GetAmountAvailable(ing.material));
                if (buildSt != null && buildSt != inSt)
                    buffered += Mathf.Max(0f, buildSt.GetAmountAvailable(ing.material));

                if (buffered + 0.001f < ing.amount)
                    return false;
            }

            return true;
        }

        /// <summary>
        /// 当 ComplexFabricator 准备调用 DropExcessIngredients(inStorage) 排出内部原料时：
        /// 若存在被本 Mod 暂停（满停或原料不足）的受控配方，保留属于活跃队列或被暂停受控配方的原料在仓内，
        /// 仅排出真正无关的多余物品，彻底避免停产时把内部材料吐回地面引发反复搬运鬼畜。
        /// </summary>
        public bool ShouldRetainInStorageItems(Storage storage)
        {
            if (fabricator == null || storage == null || storage != fabricator.inStorage || storage.items == null || storage.items.Count == 0)
                return false;

            bool hasPausedControlledRecipe = false;
            for (int i = 0; i < activeRules.Count; i++)
            {
                var r = activeRules[i];
                if (r != null && r.HasEffectiveControl && !r.IsProducing)
                {
                    hasPausedControlledRecipe = true;
                    break;
                }
            }

            if (!hasPausedControlledRecipe)
                return false;

            var protectedTags = new HashSet<Tag>();
            var recipes = fabricator.GetRecipes();
            if (recipes != null)
            {
                for (int i = 0; i < recipes.Length; i++)
                {
                    var recipe = recipes[i];
                    if (recipe == null || recipe.ingredients == null)
                        continue;

                    bool keepForQueue = fabricator.GetRecipeQueueCount(recipe) != 0;
                    bool keepForPausedRule = false;
                    if (!keepForQueue && ruleMap.TryGetValue(recipe.id, out var rule) && rule != null && rule.HasEffectiveControl && !rule.IsProducing)
                        keepForPausedRule = true;

                    if (!keepForQueue && !keepForPausedRule)
                        continue;

                    for (int j = 0; j < recipe.ingredients.Length; j++)
                    {
                        if (recipe.ingredients[j].material.IsValid)
                            protectedTags.Add(recipe.ingredients[j].material);
                    }
                }
            }

            if (protectedTags.Count == 0)
                return false;

            // 仅主动排出不属于任何在队/暂停受控配方的多余物品，其余受保护原料留在 inStorage 内
            for (int i = storage.items.Count - 1; i >= 0; i--)
            {
                GameObject item = storage.items[i];
                if (item == null)
                    continue;

                var kpid = item.GetComponent<KPrefabID>();
                if (kpid == null)
                    continue;

                bool isProtected = false;
                foreach (var tag in protectedTags)
                {
                    if (kpid.HasTag(tag))
                    {
                        isProtected = true;
                        break;
                    }
                }

                if (!isProtected)
                    storage.Drop(item, true);
            }

            return true;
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
