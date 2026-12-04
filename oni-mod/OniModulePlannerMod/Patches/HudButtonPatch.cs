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

                if (__instance.transform.Find("OniModulePlannerHudBtn") != null)
                    return;

                // Place alongside TopLeftControlScreen's secondary row if present, else directly on root
                Transform parent = __instance.transform.Find("secondaryRow") ?? __instance.transform;

                var btn = new PButton("OniModulePlannerHudBtn")
                {
                    Text = "模块规划",
                    ToolTip = "打开 ONI 模块产出规划器（快捷键 Alt+P）\n与网页端 noOxygenCalculator 共享数据结构",
                    Margin = new RectOffset(10, 10, 4, 4),
                    OnClick = _ => ModulePlannerScreen.Toggle()
                }.SetKleiBlueStyle();

                var go = btn.AddTo(parent.gameObject);
                go.transform.SetAsLastSibling();

                var rect = parent.GetComponent<RectTransform>();
                if (rect != null)
                    LayoutRebuilder.ForceRebuildLayoutImmediate(rect);

                PUtil.LogDebug("[OniModulePlanner] Injected HUD button into TopLeftControlScreen.");
            }
            catch (Exception ex)
            {
                PUtil.LogWarning($"[OniModulePlanner] Failed to inject HUD button: {ex.Message}");
            }
        }
    }
}
