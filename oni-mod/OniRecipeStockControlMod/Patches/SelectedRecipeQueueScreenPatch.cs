using System.Collections.Generic;
using HarmonyLib;
using OniRecipeStockControlMod.Components;
using OniRecipeStockControlMod.UI;
using PeterHan.PLib.UI;
using UnityEngine;
using UnityEngine.UI;

namespace OniRecipeStockControlMod.Patches
{
    /// <summary>
    /// 1. 在 SelectedRecipeQueueScreen 配方详情弹窗的原生滚动内容区内注入库存控制面板；
    ///    同时 Hook SetRecipeCategory 与 RefreshQueueCountDisplay，确保切换配方大类、切换原料变体、
    ///    以及玩家手动改队列或后台定时扫描后，UI 状态 100% 实时同步。
    /// 2. 在 DetailsScreen 中注册通用单配方/转化建筑侧边栏 BuildingStockSideScreen。
    /// </summary>
    public static class SelectedRecipeQueueScreenPatch
    {
        private sealed class ScreenBinding
        {
            public StockControlPanelView Panel;
            public RecipeStockController BoundController;
            public ComplexRecipe BoundRecipe;
            public System.Action StateHandler;

            public void Unsubscribe()
            {
                if (BoundController != null && StateHandler != null)
                    BoundController.OnStateChanged -= StateHandler;
                BoundController = null;
                BoundRecipe = null;
                StateHandler = null;
            }
        }

        private static readonly Dictionary<int, ScreenBinding> Bindings =
            new Dictionary<int, ScreenBinding>();

        [HarmonyPatch(typeof(SelectedRecipeQueueScreen), nameof(SelectedRecipeQueueScreen.SetRecipeCategory))]
        public static class SelectedRecipeQueueScreen_SetRecipeCategory_Patch
        {
            public static void Postfix(SelectedRecipeQueueScreen __instance)
            {
                BindOrRefresh(__instance);
            }
        }

        [HarmonyPatch(typeof(SelectedRecipeQueueScreen), "RefreshQueueCountDisplay")]
        public static class SelectedRecipeQueueScreen_RefreshQueueCountDisplay_Patch
        {
            public static void Postfix(SelectedRecipeQueueScreen __instance)
            {
                BindOrRefresh(__instance);
            }
        }

        [HarmonyPatch(typeof(SelectedRecipeQueueScreen), "OnCmpDisable")]
        public static class SelectedRecipeQueueScreen_OnCmpDisable_Patch
        {
            public static void Postfix(SelectedRecipeQueueScreen __instance)
            {
                if (__instance == null)
                    return;

                int screenId = __instance.GetInstanceID();
                if (Bindings.TryGetValue(screenId, out var binding))
                    binding.Unsubscribe();
            }
        }

        private static void BindOrRefresh(SelectedRecipeQueueScreen screen)
        {
            if (screen == null)
                return;

            var screenTraverse = Traverse.Create(screen);
            var target = screenTraverse.Field("target").GetValue<ComplexFabricator>();
            // 注意：在当前游戏版本中 selectedRecipe 是属性 (Property)，不是字段！
            var recipe = screenTraverse.Property("selectedRecipe").GetValue<ComplexRecipe>()
                ?? screenTraverse.Property("firstSelectedRecipe").GetValue<ComplexRecipe>();

            int screenId = screen.GetInstanceID();
            if (!Bindings.TryGetValue(screenId, out var binding))
            {
                binding = new ScreenBinding();
                Bindings[screenId] = binding;
            }

            if (target == null || recipe == null)
            {
                binding.Unsubscribe();
                if (binding.Panel != null && binding.Panel.Root != null)
                    binding.Panel.Root.SetActive(false);
                return;
            }

            var controller = target.GetComponent<RecipeStockController>();
            if (controller == null)
            {
                binding.Unsubscribe();
                if (binding.Panel != null && binding.Panel.Root != null)
                    binding.Panel.Root.SetActive(false);
                return;
            }

            if (binding.Panel == null || binding.Panel.Root == null)
            {
                Transform mountParent = ResolveMountParent(screen, out int siblingIndex);
                binding.Panel = StockControlPanelView.Create(mountParent);
                if (siblingIndex >= 0 && binding.Panel.Root != null)
                    binding.Panel.Root.transform.SetSiblingIndex(siblingIndex);
            }

            binding.Unsubscribe();

            var rule = controller.GetOrCreateRule(recipe.id);
            var outputs = controller.GetDistinctRecipeOutputs(recipe);
            Tag selectedRawTag = controller.GetSelectedOutputTag(recipe, rule);
            var outputOptions = StockControlPanelView.BuildOutputOptions(controller, outputs, selectedRawTag);
            var ingredients = controller.GetDistinctRecipeIngredients(recipe);
            var ingredientOptions = StockControlPanelView.BuildIngredientOptions(controller, ingredients);
            var stockResult = controller.QueryStock(recipe, rule);

            binding.BoundController = controller;
            binding.BoundRecipe = recipe;
            binding.StateHandler = () =>
            {
                if (binding.Panel == null || binding.Panel.Root == null || binding.BoundController == null || binding.BoundRecipe == null)
                    return;

                var latestRule = binding.BoundController.GetOrCreateRule(binding.BoundRecipe.id);
                var latestOutputs = binding.BoundController.GetDistinctRecipeOutputs(binding.BoundRecipe);
                Tag latestSelectedRaw = binding.BoundController.GetSelectedOutputTag(binding.BoundRecipe, latestRule);
                var latestOptions = StockControlPanelView.BuildOutputOptions(binding.BoundController, latestOutputs, latestSelectedRaw);
                var latestIngredients = binding.BoundController.GetDistinctRecipeIngredients(binding.BoundRecipe);
                var latestIngredientOptions = StockControlPanelView.BuildIngredientOptions(binding.BoundController, latestIngredients);
                var latestStock = binding.BoundController.QueryStock(binding.BoundRecipe, latestRule);

                binding.Panel.RefreshFromRule(latestStock, latestOptions, latestIngredientOptions);
                RefreshSideScreenRecipeBadge(screen, target, binding.BoundRecipe);
                RefreshScrollArea(screen, binding.Panel);
            };
            controller.OnStateChanged += binding.StateHandler;

            binding.Panel.Bind(
                rule,
                stockResult,
                enabled =>
                {
                    controller.SetRuleEnabled(recipe.id, enabled);
                    RefreshSideScreenRecipeBadge(screen, target, recipe);
                    RefreshScrollArea(screen, binding.Panel);
                },
                () =>
                {
                    controller.NotifyRuleModified(recipe.id);
                    RefreshSideScreenRecipeBadge(screen, target, recipe);
                    RefreshScrollArea(screen, binding.Panel);
                },
                outputOptions: outputOptions,
                onSelectOutput: chosenTag =>
                {
                    controller.SetSelectedOutputTag(recipe.id, chosenTag);
                    RefreshSideScreenRecipeBadge(screen, target, recipe);
                    RefreshScrollArea(screen, binding.Panel);
                },
                ingredientOptions: ingredientOptions,
                onToggleInputReserve: enabled =>
                {
                    controller.SetInputReserveEnabled(recipe.id, recipe, enabled);
                    RefreshSideScreenRecipeBadge(screen, target, recipe);
                    RefreshScrollArea(screen, binding.Panel);
                });

            RefreshScrollArea(screen, binding.Panel);
        }

        private static void RefreshSideScreenRecipeBadge(SelectedRecipeQueueScreen screen, ComplexFabricator target, ComplexRecipe recipe)
        {
            if (screen == null || target == null || recipe == null)
                return;

            var ownerScreen = Traverse.Create(screen).Field("ownerScreen").GetValue<ComplexFabricatorSideScreen>();
            if (ownerScreen != null && ownerScreen.gameObject.activeInHierarchy)
                ownerScreen.RefreshQueueCountDisplayForRecipeCategory(recipe.recipeCategoryID, target);
        }

        /// <summary>
        /// 将库存控制面板挂载到原生 ScrollRect 内容区内（紧贴 EffectsDescriptorPanel 下方），
        /// 保证在所有制造建筑的配方弹窗中均可正常滚动且绝不遮挡底部 +/-/∞ 按钮。
        /// </summary>
        private static Transform ResolveMountParent(SelectedRecipeQueueScreen screen, out int targetSiblingIndex)
        {
            targetSiblingIndex = -1;
            if (screen.EffectsDescriptorPanel != null && screen.EffectsDescriptorPanel.transform.parent != null)
            {
                targetSiblingIndex = screen.EffectsDescriptorPanel.transform.GetSiblingIndex() + 1;
                return screen.EffectsDescriptorPanel.transform.parent;
            }

            if (screen.IngredientsDescriptorPanel != null && screen.IngredientsDescriptorPanel.transform.parent != null)
            {
                targetSiblingIndex = screen.IngredientsDescriptorPanel.transform.GetSiblingIndex() + 1;
                return screen.IngredientsDescriptorPanel.transform.parent;
            }

            return screen.transform;
        }

        private static void RefreshScrollArea(SelectedRecipeQueueScreen screen, StockControlPanelView panel)
        {
            if (screen == null)
                return;

            RectTransform contentRt = null;
            if (screen.EffectsDescriptorPanel != null && screen.EffectsDescriptorPanel.transform.parent is RectTransform effectsParent)
                contentRt = effectsParent;
            else if (screen.IngredientsDescriptorPanel != null && screen.IngredientsDescriptorPanel.transform.parent is RectTransform ingParent)
                contentRt = ingParent;

            if (panel != null && contentRt != null)
            {
                float maxWidth = ComputeSafePanelWidth(screen, contentRt);
                panel.SetConstrainedWidth(maxWidth);
            }

            if (panel != null && panel.Root != null && panel.Root.transform is RectTransform panelRt)
                LayoutRebuilder.ForceRebuildLayoutImmediate(panelRt);

            if (contentRt != null)
                LayoutRebuilder.ForceRebuildLayoutImmediate(contentRt);

            Traverse.Create(screen).Method("RefreshSizeScrollContainerSize").GetValue();
        }

        private static float ComputeSafePanelWidth(SelectedRecipeQueueScreen screen, RectTransform contentRt)
        {
            float siblingWidth = 0f;
            if (screen.EffectsDescriptorPanel != null &&
                screen.EffectsDescriptorPanel.gameObject.activeInHierarchy &&
                screen.EffectsDescriptorPanel.transform is RectTransform effectsRt &&
                effectsRt.rect.width > 80f)
            {
                siblingWidth = effectsRt.rect.width;
            }
            else if (screen.IngredientsDescriptorPanel != null &&
                screen.IngredientsDescriptorPanel.gameObject.activeInHierarchy &&
                screen.IngredientsDescriptorPanel.transform is RectTransform ingRt &&
                ingRt.rect.width > 80f)
            {
                siblingWidth = ingRt.rect.width;
            }

            float viewportSafeWidth = 0f;
            var scrollRect = contentRt.GetComponentInParent<ScrollRect>();
            if (scrollRect != null)
            {
                bool hasDedicatedViewport = scrollRect.viewport != null && scrollRect.viewport != scrollRect.transform;
                RectTransform viewportRt = hasDedicatedViewport
                    ? scrollRect.viewport
                    : scrollRect.transform as RectTransform;
                if (viewportRt != null && viewportRt.rect.width > 80f)
                {
                    float reserve = 4f;
                    if (!hasDedicatedViewport)
                    {
                        reserve = 16f;
                        if (scrollRect.verticalScrollbar != null &&
                            scrollRect.verticalScrollbar.transform is RectTransform sbRt &&
                            sbRt.rect.width > 0f)
                        {
                            reserve = Mathf.Max(reserve, sbRt.rect.width + 6f);
                        }
                    }
                    viewportSafeWidth = viewportRt.rect.width - reserve;
                }
            }

            if (siblingWidth > 80f && viewportSafeWidth > 80f)
                return Mathf.Min(siblingWidth, viewportSafeWidth);
            if (siblingWidth > 80f)
                return siblingWidth;
            if (viewportSafeWidth > 80f)
                return viewportSafeWidth;
            return 0f;
        }

        [HarmonyPatch(typeof(DetailsScreen), "OnPrefabInit")]
        public static class DetailsScreen_OnPrefabInit_Patch
        {
            public static void Postfix()
            {
                PUIUtils.AddSideScreenContent<BuildingStockSideScreen>();
            }
        }
    }
}
