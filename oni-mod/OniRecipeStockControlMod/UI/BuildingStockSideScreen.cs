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
            titleKey = "配方库存控制";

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
            le.minWidth = 240f;
            le.flexibleWidth = 1f;

            ContentContainer = gameObject;
        }

        public override string GetTitle()
        {
            return "配方库存控制";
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

            string productName = GetActiveProductName();
            float currentKg = targetController.QueryCurrentWorldStockKg();
            panelView.RefreshFromRule(productName, currentKg);
        }

        private void BindCurrentTarget()
        {
            if (targetController == null || panelView == null)
                return;

            string productName = GetActiveProductName();
            float currentKg = targetController.QueryCurrentWorldStockKg();
            bool hasMultipleOutputs = targetController.AvailableOutputs.Count > 1;

            panelView.Bind(
                targetController.Rule,
                productName,
                currentKg,
                enabled =>
                {
                    targetController.Rule.Enabled = enabled;
                    if (!enabled)
                        targetController.Rule.IsProducing = false;
                    targetController.EvaluateNow();
                },
                () =>
                {
                    targetController.EvaluateNow();
                },
                showSwitchOutputButton: hasMultipleOutputs,
                onSwitchOutput: () =>
                {
                    targetController.CycleSelectedOutput();
                    BindCurrentTarget();
                });
        }

        private string GetActiveProductName()
        {
            if (targetController == null)
                return "产物";

            Tag tag = targetController.ActiveOutputTag;
            return tag.IsValid ? tag.ProperNameStripLink() : "产物";
        }
    }
}
