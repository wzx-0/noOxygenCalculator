using System.Collections.Generic;
using System.Reflection;
using HarmonyLib;
using OniRecipeStockControlMod.Components;
using OniRecipeStockControlMod.Models;
using PeterHan.PLib.UI;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace OniRecipeStockControlMod.Patches
{
    /// <summary>
    /// 在制造建筑配方列表（ComplexFabricatorSideScreen）右侧为已开启库存自动控制（产物上限或原材料下限）的配方显示醒目标识。
    /// </summary>
    public static class ComplexFabricatorSideScreenPatch
    {
        private const string BadgeObjectName = "StockControlBadge";

        private static readonly FieldInfo ToggleMapField =
            AccessTools.Field(typeof(ComplexFabricatorSideScreen), "recipeCategoryToggleMap");

        private static readonly Color ProducingBadgeColor = new Color(0.09f, 0.64f, 0.29f, 0.95f);
        private static readonly Color PausedFullBadgeColor = new Color(0.82f, 0.45f, 0.03f, 0.95f);
        private static readonly Color PausedLowInputBadgeColor = new Color(0.76f, 0.25f, 0.08f, 0.95f);

        [HarmonyPatch(typeof(ComplexFabricatorSideScreen), "RefreshQueueCountDisplay")]
        public static class ComplexFabricatorSideScreen_RefreshQueueCountDisplay_Patch
        {
            public static void Postfix(ComplexFabricatorSideScreen __instance, GameObject entryGO, ComplexFabricator fabricator)
            {
                UpdateRecipeEntryBadge(__instance, entryGO, fabricator);
            }
        }

        public static void UpdateRecipeEntryBadge(ComplexFabricatorSideScreen sideScreen, GameObject entryGO, ComplexFabricator fabricator)
        {
            if (sideScreen == null || entryGO == null || fabricator == null || ToggleMapField == null)
                return;

            var controller = fabricator.GetComponent<RecipeStockController>();
            if (controller == null)
                return;

            if (!(ToggleMapField.GetValue(sideScreen) is Dictionary<GameObject, List<ComplexRecipe>> toggleMap))
                return;

            if (!toggleMap.TryGetValue(entryGO, out var recipes) || recipes == null || recipes.Count == 0)
                return;

            bool anyEnabled = false;
            bool anyProducing = false;
            bool anyOutputFull = false;
            bool anyLowInput = false;
            for (int i = 0; i < recipes.Count; i++)
            {
                var r = recipes[i];
                if (r == null)
                    continue;

                var rule = controller.GetRule(r.id);
                if (rule != null && rule.HasEffectiveControl)
                {
                    anyEnabled = true;
                    if (rule.IsProducing)
                        anyProducing = true;
                    else if (rule.LastPauseReason == StockPauseReason.LowInput)
                        anyLowInput = true;
                    else
                        anyOutputFull = true;
                }
            }

            Transform badgeHost = ResolveBadgeHost(entryGO);
            if (badgeHost == null)
                return;

            var badgeTr = badgeHost.Find(BadgeObjectName);
            if (!anyEnabled)
            {
                if (badgeTr != null)
                    badgeTr.gameObject.SetActive(false);
                return;
            }

            GameObject badgeGo = badgeTr != null ? badgeTr.gameObject : CreateBadge(badgeHost, entryGO);
            badgeGo.SetActive(true);

            Color badgeColor;
            string badgeText;
            if (anyProducing)
            {
                badgeColor = ProducingBadgeColor;
                badgeText = ModStrings.UI.BADGE_AUTO.text;
            }
            else if (anyLowInput && !anyOutputFull)
            {
                badgeColor = PausedLowInputBadgeColor;
                badgeText = ModStrings.UI.BADGE_LOW_INPUT.text;
            }
            else
            {
                badgeColor = PausedFullBadgeColor;
                badgeText = ModStrings.UI.BADGE_FULL.text;
            }

            var bg = badgeGo.GetComponent<Image>();
            if (bg != null)
                bg.color = badgeColor;

            var label = badgeGo.GetComponentInChildren<LocText>();
            if (label != null)
                label.text = badgeText;
        }

        private static Transform ResolveBadgeHost(GameObject entryGO)
        {
            var refs = entryGO.GetComponent<HierarchyReferences>();
            if (refs != null && refs.HasReference("QueueBoxButton"))
            {
                var queueBtn = refs.GetReference<KButton>("QueueBoxButton");
                if (queueBtn != null)
                    return queueBtn.transform;
            }

            return entryGO.transform;
        }

        private static GameObject CreateBadge(Transform host, GameObject entryGO)
        {
            var badgeGo = new GameObject(BadgeObjectName, typeof(RectTransform), typeof(CanvasRenderer), typeof(Image));
            badgeGo.transform.SetParent(host, false);
            badgeGo.transform.localScale = Vector3.one;

            var rt = badgeGo.GetComponent<RectTransform>();
            rt.anchorMin = new Vector2(1f, 1f);
            rt.anchorMax = new Vector2(1f, 1f);
            rt.pivot = new Vector2(1f, 1f);
            rt.anchoredPosition = new Vector2(-2f, -2f);
            rt.sizeDelta = new Vector2(32f, 14f);

            var bg = badgeGo.GetComponent<Image>();
            bg.color = ProducingBadgeColor;
            bg.raycastTarget = false;

            var labelGo = new PLabel("Label")
            {
                Text = ModStrings.UI.BADGE_AUTO.text,
                TextStyle = PUITuning.Fonts.TextLightStyle,
                TextAlignment = TextAnchor.MiddleCenter
            }.Build();
            labelGo.transform.SetParent(badgeGo.transform, false);
            labelGo.transform.localScale = Vector3.one;

            var textRt = labelGo.GetComponent<RectTransform>();
            if (textRt != null)
            {
                textRt.anchorMin = Vector2.zero;
                textRt.anchorMax = Vector2.one;
                textRt.offsetMin = Vector2.zero;
                textRt.offsetMax = Vector2.zero;
            }

            var loc = labelGo.GetComponentInChildren<LocText>();
            if (loc != null)
            {
                loc.fontSize = 9.5f;
                loc.fontStyle = FontStyles.Bold;
                loc.color = Color.white;
                loc.alignment = TextAlignmentOptions.Center;
                loc.enableWordWrapping = false;
                loc.raycastTarget = false;
            }

            return badgeGo;
        }
    }
}
