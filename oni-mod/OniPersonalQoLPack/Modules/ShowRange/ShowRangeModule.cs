using System;
using System.Collections.Generic;
using HarmonyLib;
using PeterHan.PLib.Core;
using Unity.Collections;
using UnityEngine;

namespace OniPersonalQoLPack.Modules.ShowRange
{
    /// <summary>
    /// 显示建筑作用范围（替代 Show Building Ranges 1960996649）：
    /// 自动为所有带 ElementConsumer / RangeVisualizer 的建筑（含工业革命及 DLC 建筑）添加建造预览、施工中与选中范围高亮。
    /// </summary>
    internal static class ShowRangeModule
    {
        private const string IGNORE_WALLPUMPS = "WallPumps.RotatableElementConsumer";

        public static void Register(Harmony harmony)
        {
            PRegistry.PutData("Bugs.UnderConstructionPreview", true);
            ModEntry.PatchClasses(harmony,
                typeof(CameraController_OnPrefabInit_Patch),
                typeof(GeneratedBuildings_LoadGeneratedBuildings_Patch));
        }

        [HarmonyPatch(typeof(CameraController), "OnPrefabInit")]
        private static class CameraController_OnPrefabInit_Patch
        {
            private static void Postfix(CameraController __instance)
            {
                if (__instance != null && __instance.overlayNoDepthCamera != null)
                    __instance.overlayNoDepthCamera.gameObject.AddOrGet<SimRangeVisualizer>();
            }
        }

        [HarmonyPatch(typeof(GeneratedBuildings), nameof(GeneratedBuildings.LoadGeneratedBuildings))]
        private static class GeneratedBuildings_LoadGeneratedBuildings_Patch
        {
            private static void Postfix()
            {
                if (Assets.BuildingDefs == null)
                    return;

                foreach (var def in Assets.BuildingDefs)
                {
                    if (def != null && def.BuildingComplete != null)
                    {
                        AddConsumerPreview(def);
                        UpdateConstructionVisualizer(def);
                    }
                }
            }
        }

        private static void AddConsumerPreview(BuildingDef def)
        {
            var complete = def.BuildingComplete;
            var preview = def.BuildingPreview;
            var underConstruction = def.BuildingUnderConstruction;
            var consumers = complete.GetComponents<ElementConsumer>();
            if (consumers == null || consumers.Length == 0)
                return;

            var ranges = DictionaryPool<CellOffset, int, ElementConsumer>.Allocate();
            for (int i = 0; i < consumers.Length; i++)
            {
                var ec = consumers[i];
                if (ec == null || ec.GetType().FullName == IGNORE_WALLPUMPS)
                    continue;

                int radius = ec.consumptionRadius & 0xFF;
                var offset = new CellOffset(Mathf.RoundToInt(ec.sampleCellOffset.x), Mathf.RoundToInt(ec.sampleCellOffset.y));
                if (!ranges.TryGetValue(offset, out int existing) || radius > existing)
                    ranges[offset] = radius;
            }

            if (ranges.Count > 0)
            {
                var visualizers = new SimVisualizer[ranges.Count];
                int idx = 0;
                int worstRadius = 0;

                foreach (var kv in ranges)
                {
                    int r = kv.Value;
                    int rx = Mathf.Abs(kv.Key.x) + r;
                    int ry = Mathf.Abs(kv.Key.y) + r;
                    visualizers[idx++] = new SimVisualizer(kv.Key, r);
                    if (rx > worstRadius) worstRadius = rx;
                    if (ry > worstRadius) worstRadius = ry;
                }

                SimRangeVisualizer.Create(complete, visualizers, worstRadius);
                if (preview != null)
                    SimRangeVisualizer.Create(preview, visualizers, worstRadius);
                if (underConstruction != null)
                    SimRangeVisualizer.Create(underConstruction, visualizers, worstRadius);
            }

            ranges.Recycle();
        }

        private static void UpdateConstructionVisualizer(BuildingDef def)
        {
            var underConstruction = def.BuildingUnderConstruction;
            if (underConstruction == null)
                return;

            RangeVisualizer src = null;
            if (def.BuildingComplete != null)
                def.BuildingComplete.TryGetComponent(out src);
            if (src == null && def.BuildingPreview != null)
                def.BuildingPreview.TryGetComponent(out src);

            if (src != null && !underConstruction.TryGetComponent<RangeVisualizer>(out _))
            {
                var rangeMax = src.RangeMax;
                if (rangeMax.x > 0 || rangeMax.y > 0)
                {
                    var dst = underConstruction.AddComponent<RangeVisualizer>();
                    dst.OriginOffset = src.OriginOffset;
                    dst.RangeMax = rangeMax;
                    dst.RangeMin = src.RangeMin;
                    dst.BlockingTileVisible = src.BlockingTileVisible;
                }
            }
        }
    }

    public readonly struct SimVisualizer : IEquatable<SimVisualizer>
    {
        public readonly CellOffset offset;
        public readonly int radius;

        public SimVisualizer(CellOffset offset, int radius)
        {
            this.offset = offset;
            this.radius = radius;
        }

        public bool Equals(SimVisualizer other) => offset.Equals(other.offset) && radius == other.radius;
        public override bool Equals(object obj) => obj is SimVisualizer other && Equals(other);
        public override int GetHashCode() => (offset.GetHashCode() << 8) + radius;
    }

    [SkipSaveFileSerialization]
    public sealed class SimVisualizerParams : MonoBehaviour
    {
        public Color highlightColor;
        public SimVisualizer[] visualizers;
        public int worstCaseRadius;
    }

    internal sealed class SimRangeVisualizer : MonoBehaviour
    {
        private const int OCCLUSION_SIZE = 64;

        private Camera cachedCamera;
        private int lastCell = Grid.InvalidCell;
        private Orientation lastOrientation = Orientation.Neutral;
        private Transform lastTransform;
        private readonly string moveSound;
        private Texture2D occlusionTexture;

        private readonly int propHighlightColor;
        private readonly int propOcclusionParams;
        private readonly int propOcclusionTex;
        private readonly int propRangeParams;
        private readonly int propUVOffsetScale;
        private readonly int propWorldParams;
        private readonly PriorityDictionary<int, int> queue = new PriorityDictionary<int, int>(64);
        private Material shader;

        internal SimRangeVisualizer()
        {
            moveSound = GlobalAssets.GetSound("RangeVisualization_movement");
            propHighlightColor = Shader.PropertyToID("_HighlightColor");
            propOcclusionParams = Shader.PropertyToID("_OcclusionParams");
            propOcclusionTex = Shader.PropertyToID("_OcclusionTex");
            propRangeParams = Shader.PropertyToID("_RangeParams");
            propUVOffsetScale = Shader.PropertyToID("_UVOffsetScale");
            propWorldParams = Shader.PropertyToID("_WorldParams");
        }

        public static void Create(GameObject template, SimVisualizer[] visualizers, int worstCaseRadius, Color color = default)
        {
            if (color == default)
                color = new Color(0f, 1f, 0.8f, 1f);

            if (template != null && visualizers != null && template.TryGetComponent(out KPrefabID kpid))
            {
                kpid.instantiateFn += obj =>
                {
                    var p = obj.AddOrGet<SimVisualizerParams>();
                    p.highlightColor = color;
                    p.visualizers = visualizers;
                    p.worstCaseRadius = worstCaseRadius;
                };
            }
        }

        private static Vector3 CalculateRaycast(Camera viewingCamera, Vector3 point)
        {
            var ray = viewingCamera.ViewportPointToRay(point);
            return ray.GetPoint(Mathf.Abs(ray.origin.z / ray.direction.z));
        }

        private static void EnqueueIfPassable(ICollection<int> seen, int newCell, int cost, PriorityDictionary<int, int> q)
        {
            if (Grid.IsValidCell(newCell))
            {
                var elem = Grid.Element[newCell];
                if (elem != null && !elem.IsSolid && !seen.Contains(newCell))
                {
                    seen.Add(newCell);
                    q.Enqueue(cost, newCell);
                }
            }
        }

        internal static void FindReachableCells(PriorityDictionary<int, int> q, ICollection<int> seen, int startCell, int radius)
        {
            q.Enqueue(0, startCell);
            seen.Add(startCell);
            do
            {
                q.Dequeue(out int cost, out int cell);
                if (cost < radius - 1)
                {
                    EnqueueIfPassable(seen, Grid.CellLeft(cell), cost + 1, q);
                    EnqueueIfPassable(seen, Grid.CellRight(cell), cost + 1, q);
                    EnqueueIfPassable(seen, Grid.CellAbove(cell), cost + 1, q);
                    EnqueueIfPassable(seen, Grid.CellBelow(cell), cost + 1, q);
                }
            }
            while (q.Count > 0);
        }

        private static bool GetSelectedTarget(out Transform target, out SimVisualizerParams visualizerParams)
        {
            var selected = SelectTool.Instance != null ? SelectTool.Instance.selected : null;
            if (selected == null)
            {
                var vis = BuildTool.Instance != null ? BuildTool.Instance.visualizer : null;
                target = vis != null ? vis.transform : null;
            }
            else
            {
                target = selected.transform;
            }

            if (target == null)
            {
                visualizerParams = null;
                return false;
            }

            return target.TryGetComponent(out visualizerParams);
        }

        internal void Start()
        {
            lastCell = Grid.InvalidCell;
            lastTransform = null;
            if (shader == null)
            {
                var found = Shader.Find("Klei/PostFX/Range");
                if (found != null)
                    shader = new Material(found);
            }
            if (cachedCamera == null)
                TryGetComponent(out cachedCamera);
            if (occlusionTexture == null)
            {
                occlusionTexture = new Texture2D(OCCLUSION_SIZE, OCCLUSION_SIZE, TextureFormat.Alpha8, false)
                {
                    filterMode = FilterMode.Point,
                    wrapMode = TextureWrapMode.Clamp
                };
            }
        }

        internal void OnDestroy()
        {
            if (shader != null)
                Destroy(shader);
            if (occlusionTexture != null)
                Destroy(occlusionTexture);
            cachedCamera = null;
            lastTransform = null;
        }

        internal void OnPostRender()
        {
            if (shader == null || cachedCamera == null || occlusionTexture == null)
                return;

            if (GetSelectedTarget(out var target, out var vp))
            {
                var pos = target.position;
                int w = Grid.WidthInCells;
                int h = Grid.HeightInCells;
                int cell = Grid.PosToCell(pos);
                int radius = Mathf.Min(vp.worstCaseRadius, (OCCLUSION_SIZE - 1) / 2);
                Grid.PosToXY(pos, out int x, out int y);

                var curOrient = target.TryGetComponent(out Rotatable rot) ? rot.GetOrientation() : Orientation.Neutral;
                if (lastCell != cell || lastTransform != target || lastOrientation != curOrient)
                {
                    if (!string.IsNullOrEmpty(moveSound))
                        SoundEvent.PlayOneShot(moveSound, pos);
                    lastCell = cell;
                    lastTransform = target;
                    lastOrientation = curOrient;
                    UpdateLocation(vp.visualizers, radius);

                    shader.SetColor(propHighlightColor, vp.highlightColor);
                    shader.SetVector(propOcclusionParams, new Vector4(1f / OCCLUSION_SIZE, 1f / OCCLUSION_SIZE, 0f, 0f));
                    shader.SetVector(propWorldParams, new Vector4(w, h, 1f / w, 1f / h));
                    shader.SetTexture(propOcclusionTex, occlusionTexture);
                }

                var min = CalculateRaycast(cachedCamera, Vector3.zero);
                var max = CalculateRaycast(cachedCamera, Vector3.one);
                shader.SetVector(propUVOffsetScale, new Vector4(min.x, min.y, max.x - min.x, max.y - min.y));
                shader.SetVector(propRangeParams, new Vector4(x - radius, y - radius, x + radius, y + radius));

                GL.PushMatrix();
                shader.SetPass(0);
                GL.LoadOrtho();
                GL.Begin(GL.TRIANGLE_STRIP);
                GL.Color(Color.white);
                GL.Vertex3(0f, 0f, 0f);
                GL.Vertex3(0f, 1f, 0f);
                GL.Vertex3(1f, 0f, 0f);
                GL.Vertex3(1f, 1f, 0f);
                GL.End();
                GL.PopMatrix();
            }
            else
            {
                lastCell = Grid.InvalidCell;
                lastTransform = null;
            }
        }

        private void UpdateLocation(SimVisualizer[] visualizers, int radius)
        {
            if (visualizers == null || lastTransform == null)
                return;

            bool hasRot = lastTransform.TryGetComponent(out Rotatable rot);
            var reachable = HashSetPool<int, SimRangeVisualizer>.Allocate();

            for (int i = 0; i < visualizers.Length; i++)
            {
                var offset = visualizers[i].offset;
                if (hasRot)
                    offset = rot.GetRotatedCellOffset(offset);

                int startCell = Grid.OffsetCell(lastCell, offset);
                if (Grid.IsValidCell(startCell))
                {
                    var elem = Grid.Element[startCell];
                    if (elem != null && !elem.IsSolid)
                        FindReachableCells(queue, reachable, startCell, visualizers[i].radius);
                }
            }

            NativeArray<byte> pixelData = occlusionTexture.GetPixelData<byte>(0);
            int span = 1 + (radius << 1);
            int px = 0;
            int rowSkip = Grid.WidthInCells - span;
            int texSkip = OCCLUSION_SIZE - span;
            int curCell = lastCell - radius * (Grid.WidthInCells + 1);

            for (int r = span; r > 0; r--)
            {
                for (int c = span; c > 0; c--)
                {
                    if (px >= 0 && px < pixelData.Length)
                        pixelData[px] = (byte)(reachable.Contains(curCell) ? 255 : 0);
                    px++;
                    curCell++;
                }
                px += texSkip;
                curCell += rowSkip;
            }

            occlusionTexture.Apply(false, false);
            reachable.Recycle();
        }
    }
}
