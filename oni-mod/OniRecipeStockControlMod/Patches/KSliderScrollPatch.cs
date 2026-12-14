using HarmonyLib;
using OniRecipeStockControlMod.UI;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace OniRecipeStockControlMod.Patches
{
    /// <summary>
    /// 阻止带有 SliderScrollBlocker 的 KSlider 截获鼠标滚轮，并将滚轮事件转发给外层 ScrollRect，
    /// 避免玩家滚动配方详情页时误触调整目标重量或重启百分比滑条。
    /// </summary>
    public static class KSliderScrollPatch
    {
        [HarmonyPatch(typeof(KSlider), nameof(KSlider.OnScroll))]
        public static class KSlider_OnScroll_Patch
        {
            public static bool Prefix(KSlider __instance, PointerEventData eventData)
            {
                if (__instance == null || __instance.GetComponent<SliderScrollBlocker>() == null)
                    return true;

                var parentScroll = __instance.transform.parent != null
                    ? __instance.transform.parent.GetComponentInParent<ScrollRect>()
                    : null;
                if (parentScroll != null && eventData != null)
                    parentScroll.OnScroll(eventData);

                return false;
            }
        }
    }
}
