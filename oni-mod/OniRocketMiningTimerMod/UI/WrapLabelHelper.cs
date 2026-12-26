using System;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace OniRocketMiningTimerMod.UI
{
    /// <summary>
    /// 接管 PLib PLabel 内部 LocText 的自动换行与紧凑高度测量：
    /// 彻底脱离 PLib RelativeLayoutGroup 的锁定宽度限制，按父容器实际宽度精确计算所需高度。
    /// </summary>
    internal sealed class WrapLabelHelper : MonoBehaviour
    {
        private LocText _lt;
        private LayoutElement _le;
        private RectTransform _rt;
        private float _fallbackWidth = 220f;
        private float _padX;
        private float _padY;
        private float _minHeight;
        private float _lastWidth = -1f;
        private string _lastText;

        public void Bind(
            LocText lt,
            LayoutElement le,
            float fallbackWidth = 220f,
            float padX = 0f,
            float padY = 0f,
            float minHeight = 0f)
        {
            _lt = lt;
            _le = le;
            _rt = GetComponent<RectTransform>();
            _fallbackWidth = Mathf.Max(80f, fallbackWidth);
            _padX = Mathf.Max(0f, padX);
            _padY = Mathf.Max(0f, padY);
            _minHeight = Mathf.Max(0f, minHeight);
            UpdateWrapHeight(force: true);
        }

        public void RefreshNow()
        {
            UpdateWrapHeight(force: true);
        }

        private void OnEnable()
        {
            UpdateWrapHeight(force: true);
        }

        private void OnRectTransformDimensionsChange()
        {
            UpdateWrapHeight(force: false);
        }

        private void LateUpdate()
        {
            UpdateWrapHeight(force: false);
        }

        private void UpdateWrapHeight(bool force)
        {
            if (_lt == null || _le == null)
                return;
            if (_rt == null)
                _rt = GetComponent<RectTransform>();
            if (_rt == null)
                return;

            float actualWidth = _rt.rect.width;
            float w = actualWidth >= 40f ? actualWidth : _fallbackWidth;
            string curText = _lt.text ?? string.Empty;

            if (!force && Mathf.Abs(w - _lastWidth) < 1.5f && string.Equals(curText, _lastText, StringComparison.Ordinal))
                return;

            _lastWidth = w;
            _lastText = curText;

            _lt.enableWordWrapping = true;
            _lt.overflowMode = TextOverflowModes.Overflow;

            var ltRt = _lt.rectTransform;
            if (ltRt != null && ltRt != _rt)
            {
                ltRt.anchorMin = Vector2.zero;
                ltRt.anchorMax = Vector2.one;
                ltRt.offsetMin = new Vector2(_padX, _padY);
                ltRt.offsetMax = new Vector2(-_padX, -_padY);
                ltRt.pivot = new Vector2(0.5f, 0.5f);
            }

            float h;
            if (string.IsNullOrEmpty(curText))
            {
                h = 0f;
            }
            else
            {
                float textWidth = Mathf.Max(40f, w - _padX * 2f);
                Vector2 pref = _lt.GetPreferredValues(curText, textWidth, 0f);
                float minLine = Mathf.Max(_minHeight, Mathf.Ceil(_lt.fontSize + 3f) + _padY * 2f);
                h = Mathf.Max(minLine, Mathf.Ceil(pref.y) + _padY * 2f + 1f);
            }

            if (Mathf.Abs(_le.preferredHeight - h) > 0.5f || Mathf.Abs(_le.minHeight - h) > 0.5f)
            {
                _le.minHeight = h;
                _le.preferredHeight = h;
                if (_rt.parent is RectTransform parentRt)
                    LayoutRebuilder.MarkLayoutForRebuild(parentRt);
            }
        }
    }
}
