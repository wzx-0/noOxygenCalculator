using System;
using HarmonyLib;
using OniModulePlannerMod.UI;
using PeterHan.PLib.Core;
using PeterHan.PLib.UI;
using UnityEngine;
using UnityEngine.UI;

namespace OniModulePlannerMod.Patches
{
    public sealed class PlannerHotkeyListener : MonoBehaviour
    {
        private bool _hotkeyEnabled = true;

        private void Awake()
        {
            _hotkeyEnabled = ModOptions.Instance == null || ModOptions.Instance.EnableAltPHotkey;
        }

        private void Update()
        {
            if (!_hotkeyEnabled)
                return;

            bool alt = Input.GetKey(KeyCode.LeftAlt) || Input.GetKey(KeyCode.RightAlt);
            if (alt && Input.GetKeyDown(KeyCode.P))
            {
                ModulePlannerScreen.Toggle();
            }
        }
    }

    [HarmonyPatch(typeof(TopLeftControlScreen), "OnActivate")]
    public static class TopLeftControlScreen_OnActivate_Patch
    {
        public static void Postfix(TopLeftControlScreen __instance)
        {
            try
            {
                if (__instance == null) return;

                if (__instance.GetComponent<PlannerHotkeyListener>() == null)
                    __instance.gameObject.AddComponent<PlannerHotkeyListener>();

                if (__instance.transform.Find("OniModulePlannerHudBtn") != null ||
                    FindChildRecursive(__instance.transform, "OniModulePlannerHudBtn") != null)
                    return;

                // Prefer the native horizontal button row (parent of sandboxToggle or secondaryRow)
                Transform parent = FindNativeButtonRow(__instance);
                bool hasLayoutGroup = parent != null &&
                    (parent.GetComponent<HorizontalLayoutGroup>() != null ||
                     parent.GetComponent<VerticalLayoutGroup>() != null ||
                     parent.GetComponent<GridLayoutGroup>() != null);

                if (parent == null)
                    parent = __instance.transform;

                var btn = new PButton("OniModulePlannerHudBtn")
                {
                    Text = "模块规划",
                    ToolTip = "打开 ONI 模块产出规划器（快捷键 Alt+P）\n与网页端 noOxygenCalculator 共享数据结构",
                    Margin = new RectOffset(8, 8, 3, 3),
                    FlexSize = Vector2.zero,
                    OnClick = _ => ModulePlannerScreen.Toggle()
                }.SetKleiBlueStyle();

                var go = btn.AddTo(parent.gameObject);
                go.transform.SetAsLastSibling();

                // Enforce compact vanilla-compatible size so the button never stretches across the HUD
                var le = go.GetComponent<LayoutElement>() ?? go.AddComponent<LayoutElement>();
                le.minWidth = 72f;
                le.preferredWidth = 80f;
                le.minHeight = 24f;
                le.preferredHeight = 28f;
                le.flexibleWidth = 0f;
                le.flexibleHeight = 0f;

                var btnRt = go.GetComponent<RectTransform>();
                if (btnRt != null)
                {
                    if (!hasLayoutGroup)
                    {
                        btnRt.anchorMin = new Vector2(0f, 1f);
                        btnRt.anchorMax = new Vector2(0f, 1f);
                        btnRt.pivot = new Vector2(0f, 1f);
                        btnRt.sizeDelta = new Vector2(82f, 28f);
                        btnRt.anchoredPosition = new Vector2(118f, -46f);
                    }
                    else
                    {
                        btnRt.sizeDelta = new Vector2(80f, 28f);
                    }
                }

                var rect = parent.GetComponent<RectTransform>();
                if (rect != null)
                    LayoutRebuilder.ForceRebuildLayoutImmediate(rect);

                PUtil.LogDebug($"[OniModulePlanner] Injected compact HUD button into {parent.name} (layout={hasLayoutGroup}).");
            }
            catch (Exception ex)
            {
                PUtil.LogWarning($"[OniModulePlanner] Failed to inject HUD button: {ex.Message}");
            }
        }

        private static Transform FindNativeButtonRow(TopLeftControlScreen screen)
        {
            try
            {
                var sandbox = Traverse.Create(screen).Field("sandboxToggle").GetValue<Component>();
                if (sandbox != null && sandbox.transform.parent != null)
                    return sandbox.transform.parent;

                var drop = Traverse.Create(screen).Field("kleiItemDropButton").GetValue<Component>();
                if (drop != null && drop.transform.parent != null)
                    return drop.transform.parent;
            }
            catch
            {
                // Ignore reflection errors and fall back to hierarchy search
            }

            return FindChildRecursive(screen.transform, "secondaryRow");
        }

        private static Transform FindChildRecursive(Transform root, string name)
        {
            if (root == null) return null;
            for (int i = 0; i < root.childCount; i++)
            {
                var child = root.GetChild(i);
                if (string.Equals(child.name, name, StringComparison.OrdinalIgnoreCase))
                    return child;
                var nested = FindChildRecursive(child, name);
                if (nested != null)
                    return nested;
            }
            return null;
        }
    }
}
