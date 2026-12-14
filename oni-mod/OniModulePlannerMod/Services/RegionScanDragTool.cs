using System;
using System.Collections.Generic;
using HarmonyLib;
using PeterHan.PLib.Core;
using UnityEngine;

namespace OniModulePlannerMod.Services
{
    /// <summary>
    /// Blueprint-mod style rectangular map drag selector for capturing an in-game area
    /// into a named UserCustomModule and linking it directly into the Colony Ledger.
    /// </summary>
    public sealed class RegionScanDragTool : DragTool
    {
        public static RegionScanDragTool Instance { get; private set; }

        private System.Action<int?, int, int, int, int> _onRegionSelected;
        private System.Action _onCancelled;
        private bool _completedThisSession;
        private bool _isToolActive;
        private bool _visualsInitialized;
        private GUIStyle _bannerStyle;
        private Texture2D _bannerBg;

        public static bool BeginSelection(System.Action<int?, int, int, int, int> onSelected, System.Action onCancelled)
        {
            try
            {
                EnsureRegistered();
                if (Instance == null || PlayerController.Instance == null)
                {
                    PUtil.LogWarning("[OniModulePlanner] RegionScanDragTool unavailable (PlayerController not ready).");
                    return false;
                }

                Instance._onRegionSelected = onSelected;
                Instance._onCancelled = onCancelled;
                Instance._completedThisSession = false;
                Instance.EnsureVisualsCloned();
                PlayerController.Instance.ActivateTool(Instance);
                return true;
            }
            catch (Exception ex)
            {
                PUtil.LogWarning($"[OniModulePlanner] BeginSelection failed: {ex.Message}");
                return false;
            }
        }

        public static void EnsureRegistered()
        {
            if (Instance != null) return;
            var pc = PlayerController.Instance;
            if (pc == null) return;
            RegisterOnController(pc);
        }

        internal static void RegisterOnController(PlayerController pc)
        {
            if (pc == null || Instance != null) return;
            try
            {
                var go = new GameObject("OniPlannerRegionScanTool");
                go.transform.SetParent(pc.transform, false);
                var tool = go.AddComponent<RegionScanDragTool>();
                Instance = tool;

                var existing = pc.tools != null ? new List<InterfaceTool>(pc.tools) : new List<InterfaceTool>();
                if (!existing.Contains(tool))
                {
                    existing.Add(tool);
                    pc.tools = existing.ToArray();
                }
                PUtil.LogDebug("[OniModulePlanner] Registered RegionScanDragTool on PlayerController.");
            }
            catch (Exception ex)
            {
                PUtil.LogWarning($"[OniModulePlanner] Failed to register RegionScanDragTool: {ex.Message}");
            }
        }

        protected override void OnPrefabInit()
        {
            base.OnPrefabInit();
            Instance = this;
            Traverse.Create(this).Field("interceptNumberKeysForPriority").SetValue(false);
            EnsureVisualsCloned();
        }

        private void EnsureVisualsCloned()
        {
            if (_visualsInitialized) return;
            try
            {
                DragTool template = (DragTool)DeconstructTool.Instance
                    ?? (DragTool)CancelTool.Instance
                    ?? (DragTool)DigTool.Instance;
                if (template == null) return;

                var src = Traverse.Create(template);
                var dst = Traverse.Create(this);

                var srcCursor = src.Field("boxCursor").GetValue<Texture2D>();
                if (srcCursor != null)
                {
                    dst.Field("boxCursor").SetValue(srcCursor);
                    dst.Field("cursor").SetValue(srcCursor);
                }

                var srcAreaVis = src.Field("areaVisualizer").GetValue<GameObject>();
                var currentAreaVis = dst.Field("areaVisualizer").GetValue<GameObject>();
                if (srcAreaVis != null && currentAreaVis == null)
                {
                    var clonedArea = UnityEngine.Object.Instantiate(srcAreaVis);
                    clonedArea.name = "OniPlannerRegionAreaVisualizer";
                    clonedArea.SetActive(false);
                    var sr = clonedArea.GetComponent<SpriteRenderer>();
                    if (sr != null)
                    {
                        sr.color = new Color(0.22f, 0.74f, 0.97f, 0.42f);
                        dst.Field("areaVisualizerSpriteRenderer").SetValue(sr);
                    }
                    dst.Field("areaVisualizer").SetValue(clonedArea);
                    currentAreaVis = clonedArea;
                }

                if (currentAreaVis != null && dst.Field("areaVisualizerSpriteRenderer").GetValue<SpriteRenderer>() == null)
                {
                    var sr = currentAreaVis.GetComponent<SpriteRenderer>();
                    if (sr != null)
                        dst.Field("areaVisualizerSpriteRenderer").SetValue(sr);
                }

                var srcTextPrefab = src.Field("areaVisualizerTextPrefab").GetValue<GameObject>();
                if (srcTextPrefab != null && dst.Field("areaVisualizerTextPrefab").GetValue<GameObject>() == null)
                    dst.Field("areaVisualizerTextPrefab").SetValue(srcTextPrefab);

                var srcVis = src.Field("visualizer").GetValue<GameObject>();
                if (srcVis != null && dst.Field("visualizer").GetValue<GameObject>() == null)
                {
                    var clonedVis = UnityEngine.Object.Instantiate(srcVis);
                    clonedVis.name = "OniPlannerRegionHoverVisualizer";
                    clonedVis.SetActive(false);
                    dst.Field("visualizer").SetValue(clonedVis);
                }

                _visualsInitialized = true;
            }
            catch (Exception ex)
            {
                PUtil.LogWarning($"[OniModulePlanner] EnsureVisualsCloned warning: {ex.Message}");
            }
        }

        protected override Mode GetMode()
        {
            return Mode.Box;
        }

        protected override void OnActivateTool()
        {
            EnsureVisualsCloned();
            base.OnActivateTool();
            _isToolActive = true;
        }

        public override void OnMouseMove(Vector3 cursorPos)
        {
            try
            {
                if (!_visualsInitialized)
                    EnsureVisualsCloned();
                base.OnMouseMove(cursorPos);
            }
            catch (Exception ex)
            {
                PUtil.LogWarning($"[OniModulePlanner] RegionScanDragTool.OnMouseMove error: {ex.Message}");
            }
        }

        protected override void OnDeactivateTool(InterfaceTool new_tool)
        {
            base.OnDeactivateTool(new_tool);
            _isToolActive = false;
            if (!_completedThisSession)
            {
                var cancelCb = _onCancelled;
                _onCancelled = null;
                _onRegionSelected = null;
                cancelCb?.Invoke();
            }
        }

        protected override void OnDragComplete(Vector3 downPos, Vector3 upPos)
        {
            try
            {
                int c1 = Grid.PosToCell(downPos);
                int c2 = Grid.PosToCell(upPos);
                if (!Grid.IsValidCell(c1) || !Grid.IsValidCell(c2))
                {
                    SelectTool.Instance?.Activate();
                    return;
                }

                Grid.CellToXY(c1, out int x1, out int y1);
                Grid.CellToXY(c2, out int x2, out int y2);
                int minX = Math.Min(x1, x2);
                int maxX = Math.Max(x1, x2);
                int minY = Math.Min(y1, y2);
                int maxY = Math.Max(y1, y2);

                int? worldId = null;
                try
                {
                    int w = Grid.WorldIdx[c1];
                    if (w != ClusterManager.INVALID_WORLD_IDX)
                        worldId = w;
                    else if (ClusterManager.Instance != null)
                        worldId = ClusterManager.Instance.activeWorldId;
                }
                catch { }

                _completedThisSession = true;
                var cb = _onRegionSelected;
                _onRegionSelected = null;
                _onCancelled = null;

                SelectTool.Instance?.Activate();
                cb?.Invoke(worldId, minX, maxX, minY, maxY);
            }
            catch (Exception ex)
            {
                PUtil.LogWarning($"[OniModulePlanner] OnDragComplete error: {ex.Message}");
                SelectTool.Instance?.Activate();
            }
        }

        private void OnGUI()
        {
            if (!_isToolActive) return;
            if (_bannerBg == null)
            {
                _bannerBg = new Texture2D(1, 1);
                _bannerBg.SetPixel(0, 0, new Color(0.05f, 0.11f, 0.20f, 0.92f));
                _bannerBg.Apply();
            }
            if (_bannerStyle == null)
            {
                _bannerStyle = new GUIStyle(GUI.skin.box)
                {
                    alignment = TextAnchor.MiddleCenter,
                    fontSize = 15,
                    fontStyle = FontStyle.Bold,
                    wordWrap = false
                };
                _bannerStyle.normal.textColor = new Color(0.45f, 0.88f, 1f, 1f);
                _bannerStyle.normal.background = _bannerBg;
            }

            float w = Mathf.Min(640f, Screen.width - 40f);
            float h = 38f;
            var rect = new Rect((Screen.width - w) * 0.5f, 56f, w, h);
            GUI.Box(rect, "【模块规划器 · 框选建模块】左键拖拽圈选建筑/养殖区 · 右键或 ESC 取消返回", _bannerStyle);
        }

        protected override void OnCleanUp()
        {
            if (_bannerBg != null)
            {
                UnityEngine.Object.Destroy(_bannerBg);
                _bannerBg = null;
            }
            if (Instance == this)
                Instance = null;
            base.OnCleanUp();
        }
    }

    [HarmonyPatch(typeof(PlayerController), "OnPrefabInit")]
    public static class PlayerController_OnPrefabInit_RegionToolPatch
    {
        public static void Postfix(PlayerController __instance)
        {
            RegionScanDragTool.RegisterOnController(__instance);
        }
    }
}
