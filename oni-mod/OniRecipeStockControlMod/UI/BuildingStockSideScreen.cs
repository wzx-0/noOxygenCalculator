using OniRecipeStockControlMod.Components;
using UnityEngine;
using UnityEngine.UI;

namespace OniRecipeStockControlMod.UI
{
    /// <summary>
    /// 通用单配方/固定转化产物建筑侧边栏（覆盖堆肥堆、水筛、脱臭器、氧石炉、压塑器、精炼器等所有 ElementConverter 建筑）。
    /// 正确初始化 ContentContainer、VerticalLayoutGroup 与 ContentSizeFitter，避免高度塌陷。
    /// </summary>
    public sealed class BuildingStockSideScreen : SideScreenContent
    {
        private BuildingStockController targetController;
        private StockControlPanelView panelView;

        protected override void OnPrefabInit()
        {
            base.OnPrefabInit();
            titleKey = ModStrings.UI.PANEL_HEADER.text;

            var vlg = gameObject.AddOrGet<VerticalLayoutGroup>();
            vlg.childControlWidth = true;
            vlg.childControlHeight = true;
            vlg.childForceExpandWidth = true;
            vlg.childForceExpandHeight = false;
            vlg.padding = new RectOffset(4, 4, 4, 4);

            var csf = gameObject.AddOrGet<ContentSizeFitter>();
            csf.horizontalFit = ContentSizeFitter.FitMode.Unconstrained;
            csf.verticalFit = ContentSizeFitter.FitMode.PreferredSize;

            var le = gameObject.AddOrGet<LayoutElement>();
            le.minWidth = 0f;
            le.preferredWidth = -1f;
            le.flexibleWidth = 1f;

            ContentContainer = gameObject;
        }

        public override string GetTitle()
        {
            return ModStrings.UI.PANEL_HEADER.text;
        }

        public override bool IsValidForTarget(GameObject target)
        {
            if (target == null)
                return false;

            var controller = target.GetComponent<BuildingStockController>();
            return controller != null && controller.HasValidOutputs;
        }

        public override void SetTarget(GameObject target)
        {
            UnsubscribeCurrent();

            targetController = target != null ? target.GetComponent<BuildingStockController>() : null;
            if (targetController == null || !targetController.HasValidOutputs)
                return;

            if (panelView == null)
            {
                Transform container = ContentContainer != null ? ContentContainer.transform : transform;
                panelView = StockControlPanelView.Create(container, showHeader: false);
            }

            targetController.OnStateChanged += OnControllerStateChanged;
            BindCurrentTarget();
        }

        public override void ClearTarget()
        {
            UnsubscribeCurrent();
            targetController = null;
            base.ClearTarget();
        }

        protected override void OnCleanUp()
        {
            UnsubscribeCurrent();
            base.OnCleanUp();
        }

        private void UnsubscribeCurrent()
        {
            if (targetController != null)
                targetController.OnStateChanged -= OnControllerStateChanged;
        }

        private void OnControllerStateChanged()
        {
            if (targetController == null || panelView == null)
                return;

            var stockResult = targetController.QueryStock();
            var outputOptions = StockControlPanelView.BuildOutputOptions(
                targetController,
                targetController.AvailableOutputs,
                targetController.ActiveOutputTag);
            var ingredientOptions = StockControlPanelView.BuildIngredientOptions(
                targetController,
                targetController.AvailableInputs);
            panelView.RefreshFromRule(stockResult, outputOptions, ingredientOptions);
        }

        private void BindCurrentTarget()
        {
            if (targetController == null || panelView == null)
                return;

            var stockResult = targetController.QueryStock();
            var outputOptions = StockControlPanelView.BuildOutputOptions(
                targetController,
                targetController.AvailableOutputs,
                targetController.ActiveOutputTag);
            var ingredientOptions = StockControlPanelView.BuildIngredientOptions(
                targetController,
                targetController.AvailableInputs);

            panelView.Bind(
                targetController.Rule,
                stockResult,
                enabled =>
                {
                    targetController.Rule.Enabled = enabled;
                    if (!targetController.Rule.HasEffectiveControl)
                        targetController.Rule.IsProducing = false;
                    targetController.EvaluateNow();
                },
                () =>
                {
                    targetController.EvaluateNow();
                },
                outputOptions: outputOptions,
                onSelectOutput: chosenTag =>
                {
                    targetController.SetSelectedOutputTag(chosenTag);
                },
                ingredientOptions: ingredientOptions,
                onToggleInputReserve: enabled =>
                {
                    targetController.SetInputReserveEnabled(enabled);
                });
        }
    }
}
