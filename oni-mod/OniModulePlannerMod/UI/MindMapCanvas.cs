using System;
using System.Collections.Generic;
using System.Linq;
using OniModulePlannerMod.Engine;
using OniModulePlannerMod.Models;
using OniModulePlannerMod.Services;
using PeterHan.PLib.UI;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace OniModulePlannerMod.UI
{
    public sealed class MindMapPanZoomHandler : MonoBehaviour, IDragHandler, IScrollHandler
    {
        public RectTransform ContentRoot;
        public float Zoom = 0.85f;
        public float DefaultZoom = 0.85f;
        public Action<float> OnZoomChanged;

        public void OnDrag(PointerEventData eventData)
        {
            if (ContentRoot == null) return;
            ContentRoot.anchoredPosition += eventData.delta;
        }

        public void OnScroll(PointerEventData eventData)
        {
            if (ContentRoot == null) return;
            float next = Mathf.Clamp(Zoom + eventData.scrollDelta.y * 0.08f, 0.38f, 1.50f);
            SetZoom(next);
        }

        public void SetZoom(float z)
        {
            Zoom = Mathf.Clamp(z, 0.38f, 1.50f);
            if (ContentRoot != null)
                ContentRoot.localScale = new Vector3(Zoom, Zoom, 1f);
            OnZoomChanged?.Invoke(Zoom);
        }

        public void ResetView()
        {
            if (ContentRoot != null)
                ContentRoot.anchoredPosition = Vector2.zero;
            SetZoom(DefaultZoom);
        }
    }

    internal sealed class MindMapNodeInteraction : MonoBehaviour, IBeginDragHandler, IDragHandler, IEndDragHandler, IScrollHandler, IPointerClickHandler
    {
        public MindMapPanZoomHandler PanHandler;
        public System.Action OnClicked;
        private bool _dragging;
        private Vector2 _dragAccum;

        public void OnBeginDrag(PointerEventData eventData)
        {
            _dragging = false;
            _dragAccum = Vector2.zero;
        }

        public void OnDrag(PointerEventData eventData)
        {
            _dragAccum += eventData.delta;
            if (_dragAccum.sqrMagnitude > 25f)
                _dragging = true;
            PanHandler?.OnDrag(eventData);
        }

        public void OnEndDrag(PointerEventData eventData)
        {
        }

        public void OnScroll(PointerEventData eventData)
        {
            PanHandler?.OnScroll(eventData);
        }

        public void OnPointerClick(PointerEventData eventData)
        {
            if (_dragging)
            {
                _dragging = false;
                return;
            }
            if (eventData.button == PointerEventData.InputButton.Left)
                OnClicked?.Invoke();
        }
    }

    public sealed class MindMapNodeInfo
    {
        public string FullNodeId; // mat:x | bld:x | crt:x | plt:x | gey:x
        public string Kind;       // material | building | critter | plant | geyser
        public string EntityId;
        public string DietId;
        public string Title;
        public string Subtitle;
        public string DetailText;
        public Color BorderColor;
        public Vector2 Pos;
        public Vector2 Size;
    }

    public sealed class MindMapBuildResult
    {
        public MindMapPanZoomHandler Handler { get; set; }
        public List<ExportGraphNode> ExportNodes { get; set; } = new List<ExportGraphNode>();
        public List<ExportGraphEdge> ExportEdges { get; set; } = new List<ExportGraphEdge>();
    }

    public static class MindMapCanvas
    {
        private static readonly Color ColCanvasBg = new Color(0.05f, 0.08f, 0.13f, 1f);
        private static readonly Color ColNodeFill = new Color(0.11f, 0.16f, 0.24f, 0.98f);
        private static readonly Color ColCenterFill = new Color(0.16f, 0.23f, 0.34f, 1f);
        private static readonly Color ColSelectedFill = new Color(0.19f, 0.27f, 0.40f, 1f);
        private static readonly Color ColBorderCenter = new Color(0.98f, 0.80f, 0.08f, 1f); // Gold
        private static readonly Color ColBorderSelected = new Color(0.99f, 0.92f, 0.45f, 1f);
        private static readonly Color ColBorderMat = new Color(0.22f, 0.74f, 0.97f, 1f);    // Cyan
        private static readonly Color ColBorderBld = new Color(0.38f, 0.65f, 0.98f, 1f);    // Blue
        private static readonly Color ColBorderCrt = new Color(0.98f, 0.57f, 0.24f, 1f);    // Orange
        private static readonly Color ColBorderPlt = new Color(0.29f, 0.87f, 0.50f, 1f);    // Green
        private static readonly Color ColBorderGey = new Color(0.96f, 0.38f, 0.45f, 1f);    // Coral
        private static readonly Color ColEdgeUp = new Color(0.29f, 0.87f, 0.50f, 0.80f);
        private static readonly Color ColEdgeDown = new Color(0.22f, 0.74f, 0.97f, 0.80f);
        private static readonly Color ColEdgePhase = new Color(0.98f, 0.80f, 0.08f, 0.90f); // Thermal Phase
        private static readonly Color ColEdgeMutate = new Color(0.75f, 0.52f, 0.99f, 0.90f); // Critter Morph
        private static readonly Color ColEdgeGraze = new Color(0.18f, 0.83f, 0.75f, 0.90f);  // Live Graze
        private static readonly Color ColEdgeHighlight = new Color(0.99f, 0.85f, 0.20f, 1f); // Highlighted route

        // Distinct soft lane colors for Level-2 edges so routes can be traced even before selecting a node
        private static readonly Color[] SubLanePalette =
        {
            new Color(0.38f, 0.78f, 0.98f, 0.68f),
            new Color(0.42f, 0.88f, 0.62f, 0.68f),
            new Color(0.98f, 0.76f, 0.35f, 0.68f),
            new Color(0.78f, 0.60f, 0.98f, 0.68f),
            new Color(0.96f, 0.52f, 0.62f, 0.68f),
            new Color(0.32f, 0.86f, 0.82f, 0.68f)
        };

        private sealed class NeighborEdge
        {
            public MindMapNodeInfo Node;
            public string Relation; // produces | consumes | phase_change | grazes | mutates
            public string EdgeLabel;
            public List<ResourceFlow> SecondaryFlows = new List<ResourceFlow>();
        }

        private sealed class VisualEdge
        {
            public string SourceId;
            public string TargetId;
            public Vector2 From;
            public Vector2 To;
            public Color BaseColor;
            public float BaseThickness;
            public string Label;
            public string LaneGroup;
        }

        public static MindMapBuildResult BuildInto(
            GameObject viewportParent,
            CatalogRepository catalog,
            List<string> dlcs,
            string timeUnit,
            string exploreMode, // ego | preset | workbench
            string focusNodeId, // mat:x | bld:x | crt:x | plt:x | gey:x
            string directionMode, // both | up | down
            int depth,            // 1 | 2
            WikiSubgraphPreset activePreset,
            UserCustomModule activeModule,
            Action<string> onRecenterNode,
            Action<MindMapNodeInfo> onSelectEntity,
            string selectedNodeId = null,
            float? preserveZoom = null,
            Vector2? preservePan = null)
        {
            var result = new MindMapBuildResult();
            for (int i = viewportParent.transform.childCount - 1; i >= 0; i--)
            {
                var ch = viewportParent.transform.GetChild(i).gameObject;
                ch.SetActive(false);
                ch.transform.SetParent(null, false);
                UnityEngine.Object.Destroy(ch);
            }

            var hostLe = viewportParent.GetComponent<LayoutElement>() ?? viewportParent.AddComponent<LayoutElement>();
            hostLe.minWidth = 400f;
            hostLe.minHeight = 360f;
            hostLe.flexibleWidth = 1f;
            hostLe.flexibleHeight = 1f;

            var vpGo = new GameObject("MindMapViewport", typeof(RectTransform), typeof(Image), typeof(RectMask2D), typeof(LayoutElement));
            vpGo.transform.SetParent(viewportParent.transform, false);
            StretchFull(vpGo.GetComponent<RectTransform>());

            var vpLe = vpGo.GetComponent<LayoutElement>();
            vpLe.minWidth = 400f;
            vpLe.minHeight = 360f;
            vpLe.preferredWidth = 1140f;
            vpLe.preferredHeight = 480f;
            vpLe.flexibleWidth = 1f;
            vpLe.flexibleHeight = 1f;

            var vpImg = vpGo.GetComponent<Image>();
            vpImg.color = ColCanvasBg;
            vpImg.raycastTarget = true;

            var contentGo = new GameObject("MindMapContent", typeof(RectTransform));
            contentGo.transform.SetParent(vpGo.transform, false);
            var contentRt = contentGo.GetComponent<RectTransform>();
            contentRt.anchorMin = new Vector2(0.5f, 0.5f);
            contentRt.anchorMax = new Vector2(0.5f, 0.5f);
            contentRt.pivot = new Vector2(0.5f, 0.5f);
            contentRt.anchoredPosition = Vector2.zero;
            contentRt.sizeDelta = new Vector2(3000f, 2000f);

            var edgesLayer = new GameObject("EdgesLayer", typeof(RectTransform));
            edgesLayer.transform.SetParent(contentGo.transform, false);
            StretchFull(edgesLayer.GetComponent<RectTransform>());

            var highlightEdgesLayer = new GameObject("HighlightEdgesLayer", typeof(RectTransform));
            highlightEdgesLayer.transform.SetParent(contentGo.transform, false);
            StretchFull(highlightEdgesLayer.GetComponent<RectTransform>());

            var nodesLayer = new GameObject("NodesLayer", typeof(RectTransform));
            nodesLayer.transform.SetParent(contentGo.transform, false);
            StretchFull(nodesLayer.GetComponent<RectTransform>());

            var badgeLayer = new GameObject("BadgeLayer", typeof(RectTransform));
            badgeLayer.transform.SetParent(contentGo.transform, false);
            StretchFull(badgeLayer.GetComponent<RectTransform>());

            var handler = vpGo.AddComponent<MindMapPanZoomHandler>();
            handler.ContentRoot = contentRt;
            result.Handler = handler;

            var placedNodes = new List<MindMapNodeInfo>();
            var visualEdges = new List<VisualEdge>();
            string centerId = null;

            if (exploreMode == "workbench" && activeModule != null)
            {
                BuildWorkbenchTopologyData(catalog, dlcs, timeUnit, activeModule, result, placedNodes, visualEdges, nodesLayer.transform, out centerId);
                if (placedNodes.Count == 0)
                {
                    CreateEmptyHint(nodesLayer.transform, $"当前模块「{activeModule.Name}」暂无建筑、动植物或间歇泉。\n请先在「1. 模块工作台」添加条目后再查看模块拓扑图。");
                    ForceLayout(viewportParent);
                    return result;
                }
            }
            else
            {
                HashSet<string> presetAllowed = null;
                if (exploreMode == "preset" && activePreset != null)
                {
                    presetAllowed = new HashSet<string>(activePreset.NodeIds ?? new List<string>());
                    if (string.IsNullOrEmpty(focusNodeId) || !presetAllowed.Contains(focusNodeId))
                        focusNodeId = activePreset.FocusNodeId;
                }

                if (string.IsNullOrEmpty(focusNodeId)) focusNodeId = "mat:oxygen";
                var centerNode = ResolveNodeInfo(catalog, dlcs, focusNodeId, isCenter: true);
                if (centerNode == null)
                {
                    focusNodeId = "mat:oxygen";
                    centerNode = ResolveNodeInfo(catalog, dlcs, focusNodeId, isCenter: true);
                    if (centerNode == null)
                    {
                        CreateEmptyHint(nodesLayer.transform, "未找到可展示的关系节点，请在上方重新选择中心节点。");
                        ForceLayout(viewportParent);
                        return result;
                    }
                }
                centerId = centerNode.FullNodeId;
                centerNode.Pos = Vector2.zero;
                centerNode.Size = new Vector2(220f, 64f);
                AddExportNode(result, centerNode);
                placedNodes.Add(centerNode);

                bool showUp = directionMode == "both" || directionMode == "up";
                bool showDown = directionMode == "both" || directionMode == "down";

                var upList = showUp ? CollectUpstream(catalog, dlcs, timeUnit, centerNode, presetAllowed) : new List<NeighborEdge>();
                var downList = showDown ? CollectDownstream(catalog, dlcs, timeUnit, centerNode, presetAllowed) : new List<NeighborEdge>();

                const float rowPitch = 64f;
                const float col1X = 315f;
                const float col2X = 635f;

                float upStartY = (upList.Count - 1) * rowPitch * 0.5f;
                if (upList.Count > 0)
                    CreateColumnHeader(nodesLayer.transform, new Vector2(-col1X, upStartY + 52f), "上游来源 →", "#4ADE80");

                for (int i = 0; i < upList.Count; i++)
                {
                    var item = upList[i];
                    var n = item.Node;
                    n.Pos = new Vector2(-col1X, upStartY - i * rowPitch);
                    n.Size = new Vector2(212f, 54f);
                    Color col = EdgeColorFor(item.Relation, ColEdgeUp);
                    visualEdges.Add(new VisualEdge
                    {
                        SourceId = n.FullNodeId,
                        TargetId = centerNode.FullNodeId,
                        From = new Vector2(n.Pos.x + n.Size.x * 0.5f, n.Pos.y),
                        To = new Vector2(centerNode.Pos.x - centerNode.Size.x * 0.5f, centerNode.Pos.y),
                        BaseColor = col,
                        BaseThickness = 2.4f,
                        Label = item.EdgeLabel,
                        LaneGroup = "up_L1"
                    });
                    AddExportNode(result, n);
                    placedNodes.Add(n);
                    result.ExportEdges.Add(new ExportGraphEdge { Source = n.FullNodeId, Target = centerNode.FullNodeId, Label = item.EdgeLabel, Relation = item.Relation });
                }

                if (showUp && depth >= 2 && upList.Count > 0)
                {
                    var matIds = new List<string>();
                    foreach (var it in upList)
                        foreach (var f in it.SecondaryFlows)
                            if ($"mat:{f.MaterialId}" != centerNode.FullNodeId && !matIds.Contains(f.MaterialId) && catalog.AllMaterials.ContainsKey(f.MaterialId))
                                matIds.Add(f.MaterialId);
                    if (matIds.Count > 10) matIds = matIds.Take(10).ToList();

                    var col2Nodes = new Dictionary<string, MindMapNodeInfo>();
                    float mStartY = (matIds.Count - 1) * 58f * 0.5f;
                    if (matIds.Count > 0)
                        CreateColumnHeader(nodesLayer.transform, new Vector2(-col2X, mStartY + 48f), "二级原料 (点击高亮路线)", "#94A3B8");

                    for (int i = 0; i < matIds.Count; i++)
                    {
                        var mn = ResolveCompactMatNode(catalog, matIds[i], ColBorderMat);
                        if (mn == null) continue;
                        mn.Pos = new Vector2(-col2X, mStartY - i * 58f);
                        mn.Size = new Vector2(172f, 48f);
                        col2Nodes[matIds[i]] = mn;
                        AddExportNode(result, mn);
                        placedNodes.Add(mn);
                    }

                    for (int uIdx = 0; uIdx < upList.Count; uIdx++)
                    {
                        var it = upList[uIdx];
                        Color laneCol = SubLanePalette[uIdx % SubLanePalette.Length];
                        foreach (var f in it.SecondaryFlows)
                        {
                            if (col2Nodes.TryGetValue(f.MaterialId, out var mn))
                            {
                                string rateLbl = RateFormatter.FormatRate(catalog, f.AmountPerCycle, f.MaterialId, timeUnit);
                                visualEdges.Add(new VisualEdge
                                {
                                    SourceId = mn.FullNodeId,
                                    TargetId = it.Node.FullNodeId,
                                    From = new Vector2(mn.Pos.x + mn.Size.x * 0.5f, mn.Pos.y),
                                    To = new Vector2(it.Node.Pos.x - it.Node.Size.x * 0.5f, it.Node.Pos.y),
                                    BaseColor = laneCol,
                                    BaseThickness = 1.9f,
                                    Label = $"{ShortText(catalog.GetMaterialName(f.MaterialId), 6)} {rateLbl}",
                                    LaneGroup = "up_L2"
                                });
                                result.ExportEdges.Add(new ExportGraphEdge { Source = mn.FullNodeId, Target = it.Node.FullNodeId, Label = rateLbl, Relation = "consumes" });
                            }
                        }
                    }
                }

                float downStartY = (downList.Count - 1) * rowPitch * 0.5f;
                if (downList.Count > 0)
                    CreateColumnHeader(nodesLayer.transform, new Vector2(col1X, downStartY + 52f), "→ 下游去向", "#38BDF8");

                for (int i = 0; i < downList.Count; i++)
                {
                    var item = downList[i];
                    var n = item.Node;
                    n.Pos = new Vector2(col1X, downStartY - i * rowPitch);
                    n.Size = new Vector2(212f, 54f);
                    Color col = EdgeColorFor(item.Relation, ColEdgeDown);
                    visualEdges.Add(new VisualEdge
                    {
                        SourceId = centerNode.FullNodeId,
                        TargetId = n.FullNodeId,
                        From = new Vector2(centerNode.Pos.x + centerNode.Size.x * 0.5f, centerNode.Pos.y),
                        To = new Vector2(n.Pos.x - n.Size.x * 0.5f, n.Pos.y),
                        BaseColor = col,
                        BaseThickness = 2.4f,
                        Label = item.EdgeLabel,
                        LaneGroup = "down_L1"
                    });
                    AddExportNode(result, n);
                    placedNodes.Add(n);
                    result.ExportEdges.Add(new ExportGraphEdge { Source = centerNode.FullNodeId, Target = n.FullNodeId, Label = item.EdgeLabel, Relation = item.Relation });
                }

                if (showDown && depth >= 2 && downList.Count > 0)
                {
                    var matIds = new List<string>();
                    foreach (var it in downList)
                        foreach (var f in it.SecondaryFlows)
                            if ($"mat:{f.MaterialId}" != centerNode.FullNodeId && !matIds.Contains(f.MaterialId) && catalog.AllMaterials.ContainsKey(f.MaterialId))
                                matIds.Add(f.MaterialId);
                    if (matIds.Count > 10) matIds = matIds.Take(10).ToList();

                    var col2Nodes = new Dictionary<string, MindMapNodeInfo>();
                    float mStartY = (matIds.Count - 1) * 58f * 0.5f;
                    if (matIds.Count > 0)
                        CreateColumnHeader(nodesLayer.transform, new Vector2(col2X, mStartY + 48f), "二级产物 (点击高亮路线)", "#94A3B8");

                    for (int i = 0; i < matIds.Count; i++)
                    {
                        var mn = ResolveCompactMatNode(catalog, matIds[i], ColBorderPlt);
                        if (mn == null) continue;
                        mn.Pos = new Vector2(col2X, mStartY - i * 58f);
                        mn.Size = new Vector2(172f, 48f);
                        col2Nodes[matIds[i]] = mn;
                        AddExportNode(result, mn);
                        placedNodes.Add(mn);
                    }

                    for (int dIdx = 0; dIdx < downList.Count; dIdx++)
                    {
                        var it = downList[dIdx];
                        Color laneCol = SubLanePalette[dIdx % SubLanePalette.Length];
                        foreach (var f in it.SecondaryFlows)
                        {
                            if (col2Nodes.TryGetValue(f.MaterialId, out var mn))
                            {
                                string rateLbl = RateFormatter.FormatRate(catalog, f.AmountPerCycle, f.MaterialId, timeUnit);
                                visualEdges.Add(new VisualEdge
                                {
                                    SourceId = it.Node.FullNodeId,
                                    TargetId = mn.FullNodeId,
                                    From = new Vector2(it.Node.Pos.x + it.Node.Size.x * 0.5f, it.Node.Pos.y),
                                    To = new Vector2(mn.Pos.x - mn.Size.x * 0.5f, mn.Pos.y),
                                    BaseColor = laneCol,
                                    BaseThickness = 1.9f,
                                    Label = $"{ShortText(catalog.GetMaterialName(f.MaterialId), 6)} +{rateLbl}",
                                    LaneGroup = "down_L2"
                                });
                                result.ExportEdges.Add(new ExportGraphEdge { Source = it.Node.FullNodeId, Target = mn.FullNodeId, Label = rateLbl, Relation = "produces" });
                            }
                        }
                    }
                }

                CreateColumnHeader(nodesLayer.transform, new Vector2(0f, 52f), "[当前中心]", "#FACC15");
            }

            // Compute connected node set for route highlighting
            bool hasHighlight = !string.IsNullOrEmpty(selectedNodeId) && placedNodes.Any(n => n.FullNodeId == selectedNodeId);
            var connectedIds = new HashSet<string>();
            if (hasHighlight)
            {
                connectedIds.Add(selectedNodeId);
                foreach (var e in visualEdges)
                {
                    if (e.SourceId == selectedNodeId || e.TargetId == selectedNodeId)
                    {
                        connectedIds.Add(e.SourceId);
                        connectedIds.Add(e.TargetId);
                    }
                }
            }

            // Render edges with staggered vertical lanes so NO two vertical segments overlap
            var grouped = visualEdges.GroupBy(e => e.LaneGroup).ToList();
            foreach (var grp in grouped)
            {
                var list = grp.ToList();
                int count = list.Count;
                for (int i = 0; i < count; i++)
                {
                    var e = list[i];
                    // Spread midX evenly across the horizontal gap between columns
                    float t = count <= 1 ? 0.5f : (0.16f + 0.68f * (i / (float)(count - 1)));
                    float midX = Mathf.Lerp(e.From.x, e.To.x, t);

                    bool isHighlighted = hasHighlight && (e.SourceId == selectedNodeId || e.TargetId == selectedNodeId);
                    if (isHighlighted)
                    {
                        DrawStaggeredOrthogonal(highlightEdgesLayer.transform, e.From, e.To, midX, ColEdgeHighlight, 3.2f);
                        if (!string.IsNullOrEmpty(e.Label))
                        {
                            // Place compact rate pill near the non-selected end of the highlighted edge
                            Vector2 badgePos = e.SourceId == selectedNodeId
                                ? new Vector2(Mathf.Lerp(midX, e.To.x, 0.45f), e.To.y + 12f)
                                : new Vector2(Mathf.Lerp(e.From.x, midX, 0.55f), e.From.y + 12f);
                            CreateEdgeRatePill(badgeLayer.transform, badgePos, e.Label);
                        }
                    }
                    else
                    {
                        Color col = hasHighlight
                            ? new Color(e.BaseColor.r, e.BaseColor.g, e.BaseColor.b, 0.14f)
                            : e.BaseColor;
                        float thick = hasHighlight ? 1.3f : e.BaseThickness;
                        DrawStaggeredOrthogonal(edgesLayer.transform, e.From, e.To, midX, col, thick);
                    }
                }
            }

            // Render all nodes (dimming unrelated nodes slightly when a route is highlighted)
            foreach (var n in placedNodes)
            {
                bool isCenter = n.FullNodeId == centerId;
                bool isSelected = hasHighlight && n.FullNodeId == selectedNodeId;
                bool isDimmed = hasHighlight && !connectedIds.Contains(n.FullNodeId);
                CreateNodeCard(nodesLayer.transform, handler, n, isCenter, isSelected, isDimmed, onRecenterNode, onSelectEntity);
            }

            ApplyAutoFitZoom(handler, placedNodes);
            if (preserveZoom.HasValue)
                handler.SetZoom(preserveZoom.Value);
            if (preservePan.HasValue && handler.ContentRoot != null)
                handler.ContentRoot.anchoredPosition = preservePan.Value;
            ForceLayout(viewportParent);
            return result;
        }

        private static MindMapNodeInfo ResolveCompactMatNode(CatalogRepository catalog, string matId, Color borderCol)
        {
            if (!catalog.AllMaterials.TryGetValue(matId, out var m)) return null;
            return new MindMapNodeInfo
            {
                FullNodeId = $"mat:{m.Id}",
                Kind = "material",
                EntityId = m.Id,
                Title = ShortText(m.Name, 10),
                Subtitle = $"{StateLabel(m.State)} · SHC {m.Shc:0.##}",
                DetailText = $"{m.Name} [{StateLabel(m.State)}] · SHC {m.Shc:0.###} · TC {m.Tc:0.###}",
                BorderColor = borderCol
            };
        }

        private static void BuildWorkbenchTopologyData(
            CatalogRepository catalog, List<string> dlcs, string timeUnit, UserCustomModule mod,
            MindMapBuildResult result, List<MindMapNodeInfo> placedNodes, List<VisualEdge> visualEdges,
            Transform headerParent, out string centerId)
        {
            centerId = null;
            var analysis = WorkbenchCalculator.Analyze(catalog, mod, dlcs, 1.0, null, ModEntry.Store?.Document?.StochasticYieldMode);
            var bldMap = catalog.GetActiveBuildingMap(dlcs);

            var inMats = analysis.NetInputs.Take(10).ToList();
            var outMats = analysis.NetOutputs.Take(10).ToList();
            var units = new List<MindMapNodeInfo>();

            foreach (var g in mod.Geysers)
            {
                var n = ResolveNodeInfo(catalog, dlcs, $"gey:{g.GeyserId}", false);
                if (n != null) { n.Subtitle = $"×{g.Count:0.#}座 · 调谐×{g.GeotunerCount ?? 0}"; units.Add(n); }
            }
            foreach (var b in mod.Buildings)
            {
                var n = ResolveNodeInfo(catalog, dlcs, $"bld:{b.BuildingId}", false);
                if (n != null) { n.Subtitle = $"×{b.Count:0.#}台 · 占空{b.UptimePercent:0}%"; units.Add(n); }
            }
            foreach (var c in mod.Critters)
            {
                var n = ResolveNodeInfo(catalog, dlcs, $"crt:{c.CritterId}", false);
                if (n != null) { n.DietId = c.DietId; n.Subtitle = $"×{c.Count:0.#}只"; units.Add(n); }
            }
            foreach (var p in mod.Plants)
            {
                var n = ResolveNodeInfo(catalog, dlcs, $"plt:{p.PlantId}", false);
                if (n != null) { n.Subtitle = $"×{p.Count:0.#}株"; units.Add(n); }
            }
            if (units.Count > 11) units = units.Take(11).ToList();
            if (units.Count == 0) return;

            centerId = units[0].FullNodeId;

            var inMap = new Dictionary<string, MindMapNodeInfo>();
            float inStartY = (inMats.Count - 1) * 58f * 0.5f;
            if (inMats.Count > 0)
                CreateColumnHeader(headerParent, new Vector2(-370f, inStartY + 50f), "净输入原料 →", "#F87171");
            for (int i = 0; i < inMats.Count; i++)
            {
                var row = inMats[i];
                var n = ResolveNodeInfo(catalog, dlcs, $"mat:{row.MaterialId}", false);
                if (n == null) continue;
                n.Subtitle = $"输入 {RateFormatter.FormatRate(catalog, row.Net, row.MaterialId, timeUnit, true)}";
                n.Pos = new Vector2(-370f, inStartY - i * 58f);
                n.Size = new Vector2(192f, 50f);
                inMap[row.MaterialId] = n;
                AddExportNode(result, n);
                placedNodes.Add(n);
            }

            var outMap = new Dictionary<string, MindMapNodeInfo>();
            float outStartY = (outMats.Count - 1) * 58f * 0.5f;
            if (outMats.Count > 0)
                CreateColumnHeader(headerParent, new Vector2(370f, outStartY + 50f), "→ 净对外产出", "#4ADE80");
            for (int i = 0; i < outMats.Count; i++)
            {
                var row = outMats[i];
                var n = ResolveNodeInfo(catalog, dlcs, $"mat:{row.MaterialId}", false);
                if (n == null) continue;
                n.BorderColor = ColBorderPlt;
                n.Subtitle = $"产出 {RateFormatter.FormatRate(catalog, row.Net, row.MaterialId, timeUnit, true)}";
                n.Pos = new Vector2(370f, outStartY - i * 58f);
                n.Size = new Vector2(192f, 50f);
                outMap[row.MaterialId] = n;
                AddExportNode(result, n);
                placedNodes.Add(n);
            }

            float uStartY = (units.Count - 1) * 64f * 0.5f;
            CreateColumnHeader(headerParent, new Vector2(0f, uStartY + 52f), $"模块：{ShortText(mod.Name, 10)}", "#FACC15");
            for (int i = 0; i < units.Count; i++)
            {
                var u = units[i];
                u.Pos = new Vector2(0f, uStartY - i * 64f);
                u.Size = new Vector2(220f, 54f);
                AddExportNode(result, u);
                placedNodes.Add(u);

                Color laneCol = SubLanePalette[i % SubLanePalette.Length];
                var uIns = GetUnitMaterialIds(catalog, bldMap, u, isOutput: false);
                var uOuts = GetUnitMaterialIds(catalog, bldMap, u, isOutput: true);
                foreach (var mid in uIns)
                {
                    if (inMap.TryGetValue(mid, out var mn))
                    {
                        visualEdges.Add(new VisualEdge
                        {
                            SourceId = mn.FullNodeId,
                            TargetId = u.FullNodeId,
                            From = new Vector2(mn.Pos.x + mn.Size.x * 0.5f, mn.Pos.y),
                            To = new Vector2(u.Pos.x - u.Size.x * 0.5f, u.Pos.y),
                            BaseColor = laneCol,
                            BaseThickness = 2.2f,
                            Label = catalog.GetMaterialName(mid),
                            LaneGroup = "wb_in"
                        });
                        result.ExportEdges.Add(new ExportGraphEdge { Source = mn.FullNodeId, Target = u.FullNodeId, Label = catalog.GetMaterialName(mid), Relation = "consumes" });
                    }
                }
                foreach (var mid in uOuts)
                {
                    if (outMap.TryGetValue(mid, out var mn))
                    {
                        visualEdges.Add(new VisualEdge
                        {
                            SourceId = u.FullNodeId,
                            TargetId = mn.FullNodeId,
                            From = new Vector2(u.Pos.x + u.Size.x * 0.5f, u.Pos.y),
                            To = new Vector2(mn.Pos.x - mn.Size.x * 0.5f, mn.Pos.y),
                            BaseColor = laneCol,
                            BaseThickness = 2.2f,
                            Label = catalog.GetMaterialName(mid),
                            LaneGroup = "wb_out"
                        });
                        result.ExportEdges.Add(new ExportGraphEdge { Source = u.FullNodeId, Target = mn.FullNodeId, Label = catalog.GetMaterialName(mid), Relation = "produces" });
                    }
                }
            }
        }

        private static void StretchFull(RectTransform rt)
        {
            rt.anchorMin = Vector2.zero;
            rt.anchorMax = Vector2.one;
            rt.offsetMin = Vector2.zero;
            rt.offsetMax = Vector2.zero;
        }

        private static void ForceLayout(GameObject go)
        {
            var rt = go.GetComponent<RectTransform>();
            if (rt != null) LayoutRebuilder.ForceRebuildLayoutImmediate(rt);
        }

        private static void ApplyAutoFitZoom(MindMapPanZoomHandler handler, List<MindMapNodeInfo> placedNodes)
        {
            if (placedNodes == null || placedNodes.Count == 0)
            {
                handler.DefaultZoom = 0.88f;
                handler.SetZoom(0.88f);
                return;
            }
            float minX = placedNodes.Min(n => n.Pos.x - n.Size.x * 0.5f);
            float maxX = placedNodes.Max(n => n.Pos.x + n.Size.x * 0.5f);
            float minY = placedNodes.Min(n => n.Pos.y - n.Size.y * 0.5f);
            float maxY = placedNodes.Max(n => n.Pos.y + n.Size.y * 0.5f);
            float spanW = Math.Max(300f, maxX - minX + 90f);
            float spanH = Math.Max(200f, maxY - minY + 120f);
            float zoomX = 1140f / spanW;
            float zoomY = 455f / spanH;
            float fit = Mathf.Clamp(Mathf.Min(zoomX, zoomY), 0.52f, 0.94f);
            handler.DefaultZoom = fit;
            handler.SetZoom(fit);
        }

        private static void CreateColumnHeader(Transform parent, Vector2 pos, string text, string colorHex)
        {
            var go = new GameObject("ColHdr", typeof(RectTransform));
            go.transform.SetParent(parent, false);
            var rt = go.GetComponent<RectTransform>();
            rt.anchorMin = new Vector2(0.5f, 0.5f);
            rt.anchorMax = new Vector2(0.5f, 0.5f);
            rt.pivot = new Vector2(0.5f, 0.5f);
            rt.anchoredPosition = pos;
            rt.sizeDelta = new Vector2(210f, 22f);

            var lbl = new PLabel("HdrLbl")
            {
                Text = $"<b><color={colorHex}>{text}</color></b>",
                TextAlignment = TextAnchor.MiddleCenter,
                TextStyle = PUITuning.Fonts.TextLightStyle,
                FlexSize = Vector2.one
            };
            var lGo = lbl.AddTo(go);
            StretchFull(lGo.GetComponent<RectTransform>());
            DisableRaycasts(lGo);
        }

        private static void CreateEdgeRatePill(Transform parent, Vector2 pos, string text)
        {
            var bg = new GameObject("EdgePill", typeof(RectTransform), typeof(Image));
            bg.transform.SetParent(parent, false);
            var rt = bg.GetComponent<RectTransform>();
            rt.anchorMin = new Vector2(0.5f, 0.5f);
            rt.anchorMax = new Vector2(0.5f, 0.5f);
            rt.pivot = new Vector2(0.5f, 0.5f);
            rt.anchoredPosition = pos;
            rt.sizeDelta = new Vector2(Mathf.Clamp(text.Length * 8.5f + 16f, 92f, 185f), 20f);
            var img = bg.GetComponent<Image>();
            img.color = new Color(0.06f, 0.09f, 0.15f, 0.96f);
            img.raycastTarget = false;

            var lbl = new PLabel("PillTxt")
            {
                Text = $"<color=#FDE047><b>{text}</b></color>",
                TextAlignment = TextAnchor.MiddleCenter,
                TextStyle = PUITuning.Fonts.TextLightStyle,
                FlexSize = Vector2.one
            };
            var lGo = lbl.AddTo(bg);
            StretchFull(lGo.GetComponent<RectTransform>());
            DisableRaycasts(lGo);
        }

        private static void CreateEmptyHint(Transform parent, string message)
        {
            var box = new GameObject("EmptyHint", typeof(RectTransform), typeof(Image));
            box.transform.SetParent(parent, false);
            var rt = box.GetComponent<RectTransform>();
            rt.anchorMin = new Vector2(0.5f, 0.5f);
            rt.anchorMax = new Vector2(0.5f, 0.5f);
            rt.anchoredPosition = Vector2.zero;
            rt.sizeDelta = new Vector2(460f, 70f);
            box.GetComponent<Image>().color = ColNodeFill;

            var lbl = new PLabel("Hint")
            {
                Text = $"<color=#CBD5E1>{message}</color>",
                TextAlignment = TextAnchor.MiddleCenter,
                TextStyle = PUITuning.Fonts.TextLightStyle,
                FlexSize = Vector2.one
            };
            var lGo = lbl.AddTo(box);
            StretchFull(lGo.GetComponent<RectTransform>());
            DisableRaycasts(lGo);
        }

        private static List<string> GetUnitMaterialIds(CatalogRepository catalog, Dictionary<string, BuildingRecipe> bldMap, MindMapNodeInfo u, bool isOutput)
        {
            var ids = new List<string>();
            if (u.Kind == "building" && bldMap.TryGetValue(u.EntityId, out var b))
            {
                var list = isOutput ? b.Outputs : b.Inputs;
                if (list != null) ids.AddRange(list.Select(x => x.MaterialId));
            }
            else if (u.Kind == "plant" && catalog.Plants.TryGetValue(u.EntityId, out var p))
            {
                var list = isOutput ? p.Outputs : p.Inputs;
                if (list != null) ids.AddRange(list.Select(x => x.MaterialId));
            }
            else if (u.Kind == "critter" && catalog.Critters.TryGetValue(u.EntityId, out var c))
            {
                var d = c.Diets.FirstOrDefault(x => x.Id == u.DietId) ?? c.Diets.FirstOrDefault();
                if (!isOutput && d?.Input != null) ids.Add(d.Input.MaterialId);
                if (isOutput)
                {
                    if (d?.Outputs != null) ids.AddRange(d.Outputs.Select(x => x.MaterialId));
                    if (c.ShearingOutputs != null) ids.AddRange(c.ShearingOutputs.Select(x => x.MaterialId));
                    if (c.MeatKgPerDeath > 0) ids.Add(c.MeatType ?? "meat");
                    if (c.EggShellKgPerEgg > 0) ids.Add("egg_shell");
                }
            }
            else if (u.Kind == "geyser" && catalog.AllGeysers.TryGetValue(u.EntityId, out var g))
            {
                if (isOutput)
                {
                    ids.Add(g.OutputMaterialId);
                    if (g.TwoStageDrill != null) ids.Add(g.TwoStageDrill.DrillOutputMaterialId);
                }
                else if (g.TwoStageDrill != null)
                {
                    ids.Add(g.TwoStageDrill.DrillInputMaterialId);
                }
            }
            return ids.Distinct().ToList();
        }

        private static List<NeighborEdge> CollectUpstream(
            CatalogRepository catalog, List<string> dlcs, string timeUnit, MindMapNodeInfo center, HashSet<string> presetAllowed)
        {
            var list = new List<NeighborEdge>();
            bool Allowed(string fullId) => presetAllowed == null || presetAllowed.Contains(fullId);

            foreach (var ex in catalog.GraphExtraLinks)
            {
                if (ex.Target != center.FullNodeId || !Allowed(ex.Source)) continue;
                var n = ResolveNodeInfo(catalog, dlcs, ex.Source, false);
                if (n == null) continue;
                string relTag = ex.Relation == "phase_change" ? "[相变]" : ex.Relation == "mutates" ? "[变异]" : "[生态]";
                n.Subtitle = $"{relTag} {ShortText(ex.Note, 13)}";
                n.DetailText = $"{n.Title} → {center.Title} ({relTag} {ex.Note})";
                list.Add(new NeighborEdge { Node = n, Relation = ex.Relation, EdgeLabel = ex.Note });
                if (list.Count >= 4) break;
            }

            if (center.Kind == "material")
            {
                string matId = center.EntityId;
                foreach (var g in catalog.GetActiveGeysers(dlcs).Where(x => x.OutputMaterialId == matId || x.TwoStageDrill?.DrillOutputMaterialId == matId))
                {
                    if (list.Count >= 9) break;
                    string fid = $"gey:{g.Id}";
                    if (!Allowed(fid)) continue;
                    var n = ResolveNodeInfo(catalog, dlcs, fid, false);
                    if (n == null) continue;
                    list.Add(new NeighborEdge { Node = n, Relation = "produces", EdgeLabel = $"{g.DefaultEruptionRateGs}g/s" });
                }

                var prods = ReverseBalancer.FindProducersForMaterial(catalog, matId, dlcs);
                foreach (var p in prods)
                {
                    if (list.Count >= 9) break;
                    string prefix = p.Kind == "building" ? "bld:" : p.Kind == "critter" ? "crt:" : "plt:";
                    string fid = prefix + p.EntityId;
                    if (!Allowed(fid) || list.Any(x => x.Node.FullNodeId == fid)) continue;
                    string tag = p.Kind == "building" ? "[建筑]" : p.Kind == "critter" ? "[动物]" : "[植物]";
                    Color bCol = p.Kind == "building" ? ColBorderBld : p.Kind == "critter" ? ColBorderCrt : ColBorderPlt;
                    string rateTxt = $"+{RateFormatter.FormatRate(catalog, p.OutputPerUnitPerCycle, matId, timeUnit)}/{p.UnitLabel}";
                    string inSum = p.InputsPerUnit.Count > 0
                        ? "原料: " + string.Join(" + ", p.InputsPerUnit.Select(i => $"{catalog.GetMaterialName(i.MaterialId)} {RateFormatter.FormatRate(catalog, i.AmountPerCycle, i.MaterialId, timeUnit)}"))
                        : "无外部原料消耗";
                    list.Add(new NeighborEdge
                    {
                        Node = new MindMapNodeInfo
                        {
                            FullNodeId = fid,
                            Kind = p.Kind,
                            EntityId = p.EntityId,
                            DietId = p.DietId,
                            Title = $"{tag} {ShortText(p.Label, 11)}",
                            Subtitle = rateTxt,
                            DetailText = $"{p.Label} | {inSum} → 产出 {rateTxt}",
                            BorderColor = bCol
                        },
                        Relation = "produces",
                        EdgeLabel = rateTxt,
                        SecondaryFlows = p.InputsPerUnit
                    });
                }
            }
            else
            {
                var bldMap = catalog.GetActiveBuildingMap(dlcs);
                foreach (var f in GetUnitFlows(catalog, bldMap, center, isOutput: false))
                {
                    if (list.Count >= 9) break;
                    string fid = $"mat:{f.MaterialId}";
                    if (!Allowed(fid)) continue;
                    var mn = ResolveCompactMatNode(catalog, f.MaterialId, ColBorderMat);
                    if (mn == null) continue;
                    string rateTxt = RateFormatter.FormatRate(catalog, f.AmountPerCycle, f.MaterialId, timeUnit);
                    mn.Subtitle = $"输入 {rateTxt}";
                    list.Add(new NeighborEdge { Node = mn, Relation = "consumes", EdgeLabel = rateTxt });
                }
            }

            return list;
        }

        private static List<NeighborEdge> CollectDownstream(
            CatalogRepository catalog, List<string> dlcs, string timeUnit, MindMapNodeInfo center, HashSet<string> presetAllowed)
        {
            var list = new List<NeighborEdge>();
            bool Allowed(string fullId) => presetAllowed == null || presetAllowed.Contains(fullId);

            foreach (var ex in catalog.GraphExtraLinks)
            {
                if (ex.Source != center.FullNodeId || !Allowed(ex.Target)) continue;
                var n = ResolveNodeInfo(catalog, dlcs, ex.Target, false);
                if (n == null) continue;
                string relTag = ex.Relation == "phase_change" ? "[相变]" : ex.Relation == "mutates" ? "[变异]" : "[生态]";
                n.Subtitle = $"{relTag} {ShortText(ex.Note, 13)}";
                n.DetailText = $"{center.Title} → {n.Title} ({relTag} {ex.Note})";
                list.Add(new NeighborEdge { Node = n, Relation = ex.Relation, EdgeLabel = ex.Note });
                if (list.Count >= 4) break;
            }

            if (center.Kind == "material")
            {
                string matId = center.EntityId;
                foreach (var b in catalog.GetActiveBuildings(dlcs).Where(x => x.Inputs != null && x.Inputs.Any(i => i.MaterialId == matId)))
                {
                    if (list.Count >= 9) break;
                    string fid = $"bld:{b.Id}";
                    if (!Allowed(fid) || list.Any(x => x.Node.FullNodeId == fid)) continue;
                    var inp = b.Inputs.First(i => i.MaterialId == matId);
                    string rateTxt = $"-{RateFormatter.FormatRate(catalog, inp.AmountPerCycle, matId, timeUnit)}/台";
                    string outSum = b.Outputs != null && b.Outputs.Count > 0
                        ? "产出: " + string.Join(" + ", b.Outputs.Select(o => $"{catalog.GetMaterialName(o.MaterialId)} {RateFormatter.FormatRate(catalog, o.AmountPerCycle, o.MaterialId, timeUnit)}"))
                        : "无物质产出";
                    list.Add(new NeighborEdge
                    {
                        Node = new MindMapNodeInfo
                        {
                            FullNodeId = fid, Kind = "building", EntityId = b.Id,
                            Title = $"[建筑] {ShortText(b.Name, 11)}", Subtitle = rateTxt,
                            DetailText = $"{b.Name} 消耗 {rateTxt} → {outSum}", BorderColor = ColBorderBld
                        },
                        Relation = "consumes", EdgeLabel = rateTxt, SecondaryFlows = b.Outputs ?? new List<ResourceFlow>()
                    });
                }

                foreach (var p in catalog.GetActivePlants(dlcs).Where(x => x.Inputs != null && x.Inputs.Any(i => i.MaterialId == matId)))
                {
                    if (list.Count >= 9) break;
                    string fid = $"plt:{p.Id}";
                    if (!Allowed(fid) || list.Any(x => x.Node.FullNodeId == fid)) continue;
                    var inp = p.Inputs.First(i => i.MaterialId == matId);
                    string rateTxt = $"-{RateFormatter.FormatRate(catalog, inp.AmountPerCycle, matId, timeUnit)}/株";
                    list.Add(new NeighborEdge
                    {
                        Node = new MindMapNodeInfo
                        {
                            FullNodeId = fid, Kind = "plant", EntityId = p.Id,
                            Title = $"[植物] {ShortText(p.Name, 11)}", Subtitle = rateTxt,
                            DetailText = $"{p.Name} 消耗 {rateTxt}", BorderColor = ColBorderPlt
                        },
                        Relation = "consumes", EdgeLabel = rateTxt, SecondaryFlows = p.Outputs ?? new List<ResourceFlow>()
                    });
                }

                foreach (var c in catalog.GetActiveCritters(dlcs))
                {
                    if (list.Count >= 9) break;
                    string fid = $"crt:{c.Id}";
                    if (!Allowed(fid) || list.Any(x => x.Node.FullNodeId == fid)) continue;
                    var diet = c.Diets?.FirstOrDefault(d => d.Input != null && d.Input.MaterialId == matId);
                    if (diet == null) continue;
                    string rateTxt = $"-{RateFormatter.FormatRate(catalog, diet.Input.AmountPerCycle, matId, timeUnit)}/只";
                    list.Add(new NeighborEdge
                    {
                        Node = new MindMapNodeInfo
                        {
                            FullNodeId = fid, Kind = "critter", EntityId = c.Id, DietId = diet.Id,
                            Title = $"[动物] {ShortText(c.Name, 11)}", Subtitle = rateTxt,
                            DetailText = $"{c.Name} [{diet.Label}] 消耗 {rateTxt}", BorderColor = ColBorderCrt
                        },
                        Relation = "consumes", EdgeLabel = rateTxt, SecondaryFlows = diet.Outputs ?? new List<ResourceFlow>()
                    });
                }
            }
            else
            {
                var bldMap = catalog.GetActiveBuildingMap(dlcs);
                foreach (var f in GetUnitFlows(catalog, bldMap, center, isOutput: true))
                {
                    if (list.Count >= 9) break;
                    string fid = $"mat:{f.MaterialId}";
                    if (!Allowed(fid)) continue;
                    var mn = ResolveCompactMatNode(catalog, f.MaterialId, ColBorderPlt);
                    if (mn == null) continue;
                    string rateTxt = RateFormatter.FormatRate(catalog, f.AmountPerCycle, f.MaterialId, timeUnit);
                    mn.Subtitle = $"产出 +{rateTxt}";
                    list.Add(new NeighborEdge { Node = mn, Relation = "produces", EdgeLabel = rateTxt });
                }
            }

            return list;
        }

        private static List<ResourceFlow> GetUnitFlows(CatalogRepository catalog, Dictionary<string, BuildingRecipe> bldMap, MindMapNodeInfo u, bool isOutput)
        {
            var list = new List<ResourceFlow>();
            if (u.Kind == "building" && bldMap.TryGetValue(u.EntityId, out var b))
                return (isOutput ? b.Outputs : b.Inputs) ?? list;
            if (u.Kind == "plant" && catalog.Plants.TryGetValue(u.EntityId, out var p))
                return (isOutput ? p.Outputs : p.Inputs) ?? list;
            if (u.Kind == "critter" && catalog.Critters.TryGetValue(u.EntityId, out var c))
            {
                var d = c.Diets.FirstOrDefault(x => x.Id == u.DietId) ?? c.Diets.FirstOrDefault();
                if (!isOutput && d?.Input != null) list.Add(d.Input);
                if (isOutput)
                {
                    if (d?.Outputs != null) list.AddRange(d.Outputs);
                    if (c.ShearingOutputs != null) list.AddRange(c.ShearingOutputs);
                }
                return list;
            }
            if (u.Kind == "geyser" && catalog.AllGeysers.TryGetValue(u.EntityId, out var g))
            {
                var m = ColonyBalanceCalculator.ComputeGeyserMetrics(catalog, catalog.CreateDefaultGeyserInstance(g.Id));
                if (isOutput && m != null)
                {
                    if (m.OverallKgPerCycle > 0) list.Add(new ResourceFlow { MaterialId = g.OutputMaterialId, AmountPerCycle = m.OverallKgPerCycle });
                    if (!string.IsNullOrEmpty(m.SecondaryOutputMaterialId) && m.SecondaryOutputKgPerCycle > 0)
                        list.Add(new ResourceFlow { MaterialId = m.SecondaryOutputMaterialId, AmountPerCycle = m.SecondaryOutputKgPerCycle });
                }
                else if (!isOutput && m != null && !string.IsNullOrEmpty(m.DrillInputMaterialId) && m.DrillInputKgPerCycle > 0)
                {
                    list.Add(new ResourceFlow { MaterialId = m.DrillInputMaterialId, AmountPerCycle = m.DrillInputKgPerCycle });
                }
            }
            return list;
        }

        public static MindMapNodeInfo ResolveNodeInfo(CatalogRepository catalog, List<string> dlcs, string fullNodeId, bool isCenter)
        {
            if (string.IsNullOrEmpty(fullNodeId)) return null;
            int colon = fullNodeId.IndexOf(':');
            string prefix = colon > 0 ? fullNodeId.Substring(0, colon) : "mat";
            string eid = colon > 0 ? fullNodeId.Substring(colon + 1) : fullNodeId;

            if (prefix == "mat" && catalog.AllMaterials.TryGetValue(eid, out var m))
            {
                return new MindMapNodeInfo
                {
                    FullNodeId = $"mat:{m.Id}", Kind = "material", EntityId = m.Id,
                    Title = ShortText(m.Name, 12),
                    Subtitle = $"{StateLabel(m.State)} · SHC {m.Shc:0.##} · TC {m.Tc:0.##}",
                    DetailText = $"{m.Name} [{StateLabel(m.State)}] · SHC {m.Shc:0.###} · TC {m.Tc:0.###}",
                    BorderColor = isCenter ? ColBorderCenter : ColBorderMat
                };
            }
            var bldMap = catalog.GetActiveBuildingMap(dlcs);
            if (prefix == "bld" && bldMap.TryGetValue(eid, out var b))
            {
                return new MindMapNodeInfo
                {
                    FullNodeId = $"bld:{b.Id}", Kind = "building", EntityId = b.Id,
                    Title = $"[建筑] {ShortText(b.Name, 11)}",
                    Subtitle = b.PowerW < 0 ? $"发电+{Math.Abs(b.PowerW)}W" : $"{b.PowerW}W · {b.HeatKdtu:0.#}kDTU",
                    DetailText = $"{b.Name} ({b.EnName}) · {(b.PowerW < 0 ? $"发电+{Math.Abs(b.PowerW)}W" : $"耗电{b.PowerW}W")} · 产热{b.HeatKdtu:0.#} kDTU/s",
                    BorderColor = isCenter ? ColBorderCenter : ColBorderBld
                };
            }
            if (prefix == "crt" && catalog.Critters.TryGetValue(eid, out var c))
            {
                return new MindMapNodeInfo
                {
                    FullNodeId = $"crt:{c.Id}", Kind = "critter", EntityId = c.Id,
                    DietId = c.Diets.FirstOrDefault()?.Id,
                    Title = $"[动物] {ShortText(c.Name, 11)}",
                    Subtitle = $"{(c.IsAquatic ? "水生" : "陆生")} · {c.TilesPerCritter}格/只",
                    DetailText = $"{c.Name} ({c.EnName}) · {c.TilesPerCritter}格/只 · 产蛋 {c.EggsPerCycleHappy:0.##}/c",
                    BorderColor = isCenter ? ColBorderCenter : ColBorderCrt
                };
            }
            if (prefix == "plt" && catalog.Plants.TryGetValue(eid, out var p))
            {
                return new MindMapNodeInfo
                {
                    FullNodeId = $"plt:{p.Id}", Kind = "plant", EntityId = p.Id,
                    Title = $"[植物] {ShortText(p.Name, 11)}",
                    Subtitle = p.WildOnly ? "仅野生" : "可培育",
                    DetailText = $"{p.Name} ({p.EnName}) · {(p.WildOnly ? "仅限野生" : "支持培育")}",
                    BorderColor = isCenter ? ColBorderCenter : ColBorderPlt
                };
            }
            if (prefix == "gey" && catalog.AllGeysers.TryGetValue(eid, out var g))
            {
                return new MindMapNodeInfo
                {
                    FullNodeId = $"gey:{g.Id}", Kind = "geyser", EntityId = g.Id,
                    Title = $"[泉] {ShortText(g.Name, 11)}",
                    Subtitle = $"{g.OutputTempC}°C · {g.DefaultEruptionRateGs}g/s",
                    DetailText = $"{g.Name} ({g.EnName}) · {g.OutputTempC}°C · 默认 {g.DefaultEruptionRateGs} g/s",
                    BorderColor = isCenter ? ColBorderCenter : ColBorderGey
                };
            }
            return null;
        }

        private static Color EdgeColorFor(string relation, Color fallback)
        {
            if (relation == "phase_change") return ColEdgePhase;
            if (relation == "mutates") return ColEdgeMutate;
            if (relation == "grazes") return ColEdgeGraze;
            return fallback;
        }

        private static void AddExportNode(MindMapBuildResult res, MindMapNodeInfo n)
        {
            if (!res.ExportNodes.Any(x => x.Id == n.FullNodeId))
                res.ExportNodes.Add(new ExportGraphNode { Id = n.FullNodeId, Label = n.Title, Kind = n.Kind });
        }

        private static void CreateNodeCard(
            Transform parent, MindMapPanZoomHandler panHandler, MindMapNodeInfo info,
            bool isCenter, bool isSelected, bool isDimmed,
            Action<string> onRecenterNode, Action<MindMapNodeInfo> onSelectEntity)
        {
            var outer = new GameObject($"Node_{info.Kind}_{info.EntityId}", typeof(RectTransform), typeof(Image), typeof(CanvasGroup));
            outer.transform.SetParent(parent, false);
            var ort = outer.GetComponent<RectTransform>();
            ort.anchorMin = new Vector2(0.5f, 0.5f);
            ort.anchorMax = new Vector2(0.5f, 0.5f);
            ort.pivot = new Vector2(0.5f, 0.5f);
            ort.anchoredPosition = info.Pos;
            ort.sizeDelta = info.Size;
            var outerImg = outer.GetComponent<Image>();
            outerImg.color = isSelected ? ColBorderSelected : info.BorderColor;
            outerImg.raycastTarget = true;

            outer.GetComponent<CanvasGroup>().alpha = isDimmed ? 0.35f : 1.0f;

            float borderPx = (isCenter || isSelected) ? 3f : 2f;
            var inner = new GameObject("Inner", typeof(RectTransform), typeof(Image));
            inner.transform.SetParent(outer.transform, false);
            var irt = inner.GetComponent<RectTransform>();
            irt.anchorMin = Vector2.zero;
            irt.anchorMax = Vector2.one;
            irt.offsetMin = new Vector2(borderPx, borderPx);
            irt.offsetMax = new Vector2(-borderPx, -borderPx);
            var innerImg = inner.GetComponent<Image>();
            innerImg.color = isCenter ? ColCenterFill : (isSelected ? ColSelectedFill : ColNodeFill);
            innerImg.raycastTarget = false;

            var textPanel = new PPanel("TextStack")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.MiddleCenter,
                Spacing = 1,
                Margin = new RectOffset(6, 6, 3, 3),
                FlexSize = Vector2.one
            };
            textPanel.AddChild(new PLabel("Title")
            {
                Text = isCenter || isSelected ? $"<b><color=#FACC15>{info.Title}</color></b>" : $"<b>{info.Title}</b>",
                TextAlignment = TextAnchor.MiddleCenter,
                TextStyle = PUITuning.Fonts.TextLightStyle,
                FlexSize = Vector2.right
            });
            if (!string.IsNullOrEmpty(info.Subtitle))
            {
                textPanel.AddChild(new PLabel("Sub")
                {
                    Text = $"<color=#CBD5E1>{info.Subtitle}</color>",
                    TextAlignment = TextAnchor.MiddleCenter,
                    TextStyle = PUITuning.Fonts.TextLightStyle,
                    FlexSize = Vector2.right
                });
            }
            var tGo = textPanel.AddTo(inner);
            var tRt = tGo.GetComponent<RectTransform>();
            if (tRt != null) StretchFull(tRt);
            DisableRaycasts(tGo);

            var interact = outer.AddComponent<MindMapNodeInteraction>();
            interact.PanHandler = panHandler;
            interact.OnClicked = () =>
            {
                if (isCenter)
                {
                    onSelectEntity?.Invoke(null);
                    return;
                }
                // First click highlights exact connected routes + rate pills; clicking an already-selected node recenters!
                if (isSelected)
                    onRecenterNode?.Invoke(info.FullNodeId);
                else
                    onSelectEntity?.Invoke(info);
            };
        }

        private static void DisableRaycasts(GameObject root)
        {
            if (root == null) return;
            foreach (var g in root.GetComponentsInChildren<Graphic>(true))
                g.raycastTarget = false;
        }

        private static void DrawStaggeredOrthogonal(Transform parent, Vector2 from, Vector2 to, float midX, Color color, float thickness)
        {
            Vector2 p1 = new Vector2(midX, from.y);
            Vector2 p2 = new Vector2(midX, to.y);
            DrawSegment(parent, from, p1, color, thickness);
            DrawSegment(parent, p1, p2, color, thickness);
            DrawSegment(parent, p2, to, color, thickness);

            var dot = new GameObject("Dot", typeof(RectTransform), typeof(Image));
            dot.transform.SetParent(parent, false);
            var drt = dot.GetComponent<RectTransform>();
            drt.anchorMin = new Vector2(0.5f, 0.5f);
            drt.anchorMax = new Vector2(0.5f, 0.5f);
            drt.anchoredPosition = to;
            drt.sizeDelta = new Vector2(thickness * 2.8f, thickness * 2.8f);
            var dImg = dot.GetComponent<Image>();
            dImg.color = color;
            dImg.raycastTarget = false;
        }

        private static void DrawSegment(Transform parent, Vector2 a, Vector2 b, Color color, float thickness)
        {
            Vector2 diff = b - a;
            float len = diff.magnitude;
            if (len < 0.5f) return;

            var go = new GameObject("Seg", typeof(RectTransform), typeof(Image));
            go.transform.SetParent(parent, false);
            var rt = go.GetComponent<RectTransform>();
            rt.anchorMin = new Vector2(0.5f, 0.5f);
            rt.anchorMax = new Vector2(0.5f, 0.5f);
            rt.pivot = new Vector2(0.5f, 0.5f);
            rt.anchoredPosition = (a + b) * 0.5f;
            rt.sizeDelta = new Vector2(len + thickness * 0.5f, thickness);
            float angle = Mathf.Atan2(diff.y, diff.x) * Mathf.Rad2Deg;
            rt.localRotation = Quaternion.Euler(0f, 0f, angle);
            var img = go.GetComponent<Image>();
            img.color = color;
            img.raycastTarget = false;
        }

        private static string StateLabel(string state)
        {
            switch (state)
            {
                case "gas": return "气体";
                case "liquid": return "液体";
                case "solid": return "固体";
                default: return "特殊";
            }
        }

        private static string ShortText(string text, int maxLen)
        {
            if (string.IsNullOrEmpty(text)) return "";
            string clean = text.Split('(')[0].Trim();
            if (clean.Length <= maxLen) return clean;
            return clean.Substring(0, maxLen) + "…";
        }
    }
}
