using System;
using System.Collections.Generic;
using System.Linq;
using OniModulePlannerMod.Engine;
using OniModulePlannerMod.Models;
using OniModulePlannerMod.Services;
using PeterHan.PLib.Core;
using PeterHan.PLib.UI;
using UnityEngine;
using UnityEngine.UI;

namespace OniModulePlannerMod.UI
{
    public enum PlannerTab
    {
        Workbench = 0,
        Ranching = 1,
        Geysers = 2,
        ColonyLoop = 3,
        WikiGraph = 4,
        Encyclopedia = 5,
        Nuclear = 6
    }

    public sealed partial class ModulePlannerScreen : KScreen
    {
        public static ModulePlannerScreen Instance { get; private set; }

        private static readonly Color BgWindow = PlannerUiKit.BgWindow;
        private static readonly Color BgHeader = PlannerUiKit.BgHeader;
        private static readonly Color BgTabBar = PlannerUiKit.BgTabBar;
        private static readonly Color BgCard = PlannerUiKit.BgWell;
        private static readonly Color BgRow = PlannerUiKit.BgCard;

        private GameObject _headerBarGo;
        private RectTransform _windowRt;
        private Vector2 _lastViewportSize = Vector2.zero;

        private PlannerTab _activeTab = PlannerTab.Workbench;
        private readonly Dictionary<PlannerTab, GameObject> _tabBtnGos = new Dictionary<PlannerTab, GameObject>();

        private const float WindowBaseWidth = 1300f;
        private const float WindowBaseHeight = 750f;
        private const float WindowHorizontalMargin = 20f;
        private const float SplitLeftRatio = 0.515f;
        private const float SplitHalfGap = 5f;
        private const float LeftColumnWidth = 654f;
        private const float RightColumnWidth = 616f;

        private GameObject _splitBodyGo;
        private GameObject _fullBodyGo;
        private GameObject _leftScrollGo;
        private GameObject _rightScrollGo;
        private GameObject _leftContainer;
        private GameObject _rightContainer;
        private ScrollRect _leftScrollRect;
        private ScrollRect _rightScrollRect;
        private float? _pendingLeftScroll;
        private float? _pendingRightScroll;
        private bool _layoutRebuildPending;
        private GameObject _unitBtnGo;
        private GameObject _dlcBtnGo;
        private GameObject _mapBtnGo;
        private GameObject _statusLabelGo;
        private bool _nameDirty;
        private bool _pausedByPlanner;
        private double _pipeWireFactor = 1.0;
        private string _statusMessage = "就绪 · 全功能 7 标签页与网页端对齐，支持 JSON/Markdown 互通 (Alt+P 开关窗口)";
        private NuclearCalcInput _nuclearInput = new NuclearCalcInput();
        private string _selectedNuclearRouteId = "";

        // Tab 1: Workbench food processing & preset boundary state
        private string _wbFoodRecipeId = null;
        private bool _hidePresetSection = true;
        private bool _hidePresetFilter = false;
        private string _selectedPresetFilterId = null;
        private bool _hideCoolingCard = false;

        // Tab 2: Ranching & Farming state (Forward / Reverse + Food Processing)
        private string _ranchMode = "forward"; // forward | reverse
        private int _revTargetDupes = 12;
        private string _revRecipeId = "barbeque";
        private bool _revAquaticGroomed = true;
        private string _ranchFoodRecipeId = null;

        // Tab 3: Geyser filter & cooling analysis state
        private string _geyserCatFilter = "all"; // all | water | gas | metal_volcano | volcano_oil
        private double _geyserCoolingTargetTempC = WorkbenchCalculator.DefaultCoolingTargetTempC;
        private bool _hideGeyserCoolingCard = false;

        // Tab 4: Colony loop filter & expanded row
        private string _colonyRowFilter = "all"; // all | deficit | gas | liquid | solid | special
        private string _colonyExpandedMatId = null;

        // Tab 5: Mind Map / Wiki Graph state
        private string _graphExploreMode = "ego"; // ego | preset | workbench
        private string _graphFocusNodeId = "mat:oxygen";
        private string _graphPresetId = null;
        private readonly Stack<string> _graphHistory = new Stack<string>();
        private string _graphDirection = "both"; // both | up | down
        private int _graphDepth = 2;             // 1 | 2
        private MindMapNodeInfo _graphSelectedEntity = null;
        private MindMapPanZoomHandler _activeMindMapHandler = null;
        private float? _graphSavedZoom = null;
        private Vector2? _graphSavedPan = null;
        private List<ExportGraphNode> _lastGraphNodes = new List<ExportGraphNode>();
        private List<ExportGraphEdge> _lastGraphEdges = new List<ExportGraphEdge>();

        // Tab 6: Encyclopedia & Data Audit state
        private string _encyCategory = "building"; // building | critter | plant | geyser | material | audit
        private string _encyQuery = "";
        private int _encyPage = 0;
        private string _encySelectedId = null;
        private string _encyDlcFilter = "all";
        private string _encyStateFilter = "all";
        private string _encySubFilter = "all";
        private string _encyCultFilter = "all";  // all | domestic | wild_only | predator | symbiotic
        private string _encyModFilter = "all";   // all | ir_only | ir_overridden
        private string _encySubmoduleFilter = "all";
        private string _encySortKey = "name";
        private bool _encySortAsc = true;
        private string _encyAuditDomain = "all"; // all | buildings | critters | plants | geysers | recipes_modules
        private string _encyAuditSeverity = "all"; // all | issues | error | warn | info | pass
        private readonly Dictionary<string, List<string>> _encyCompareIds = new Dictionary<string, List<string>>();

        public static void Toggle()
        {
            ModEntry.EnsureInitialized();
            if (ModEntry.Catalog == null || ModEntry.Store == null)
            {
                PUtil.LogWarning("[OniModulePlanner] Catalog or Store not loaded.");
                return;
            }

            if (Instance != null)
            {
                bool next = !Instance.gameObject.activeSelf;
                Instance.gameObject.SetActive(next);
                if (next)
                {
                    Instance.SyncSaveDlcsIfEnabled();
                    Instance.RefreshAll();
                }
                return;
            }

            var parent = GameScreenManager.Instance != null
                ? GameScreenManager.Instance.ssOverlayCanvas
                : null;
            if (parent == null)
            {
                PUtil.LogWarning("[OniModulePlanner] ssOverlayCanvas not available.");
                return;
            }

            var root = new GameObject("OniModulePlannerScreenRoot", typeof(RectTransform));
            root.transform.SetParent(parent.transform, false);

            var rt = root.GetComponent<RectTransform>();
            rt.anchorMin = Vector2.zero;
            rt.anchorMax = Vector2.one;
            rt.offsetMin = Vector2.zero;
            rt.offsetMax = Vector2.zero;

            var backdrop = root.AddComponent<Image>();
            backdrop.color = new Color(0f, 0f, 0f, 0.55f);

            Instance = root.AddComponent<ModulePlannerScreen>();
            Instance.BuildUi();
            Instance.SyncSaveDlcsIfEnabled();
            Instance.Activate();
            Instance.RefreshAll();
        }

        public static void CloseIfOpen()
        {
            if (Instance != null && Instance.gameObject.activeSelf)
                Instance.gameObject.SetActive(false);
        }

        public void StartRegionDragCapture()
        {
            var catalog = ModEntry.Catalog;
            var store = ModEntry.Store;
            if (catalog == null || store == null) return;

            var dlcs = store.Document.EnabledDlcs ?? new List<string> { "base" };
            gameObject.SetActive(false);

            bool started = RegionScanDragTool.BeginSelection(
                onSelected: (worldId, minX, maxX, minY, maxY) =>
                {
                    gameObject.SetActive(true);
                    var snap = SaveGameBridge.ScanRegionSnapshot(catalog, dlcs, worldId, minX, maxX, minY, maxY);
                    int totalFound = snap.ScannedBuildings.Count + snap.ScannedCritters.Count + snap.Plants.Count + snap.Geysers.Count;
                    if (totalFound == 0)
                    {
                        SetStatus($"框选区域 ({snap.RegionWidth}×{snap.RegionHeight} 格) 内未检测到可收录的建筑、小动物、植物或已分析间歇泉。");
                        RefreshAll();
                        return;
                    }

                    SaveImportDialog.ShowRegionModuleDialog(gameObject, catalog, dlcs, snap, result =>
                    {
                        int chosenTotal = result.Buildings.Count + result.Ranches.Count + result.Plants.Count + result.Geysers.Count;
                        if (chosenTotal == 0)
                        {
                            SetStatus("未勾选任何项目，未创建模块。");
                            RefreshAll();
                            return;
                        }

                        var newMod = store.AddBlankModule(result.Domain, result.ModuleName);
                        newMod.Notes = $"由游戏内框选导入 ({snap.RegionWidth}×{snap.RegionHeight} 格)";
                        long ts = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
                        int idx = 0;

                        foreach (var b in result.Buildings)
                        {
                            newMod.Buildings.Add(new BuildingEntry
                            {
                                InstanceId = $"ub-reg-{ts}-{idx++}",
                                BuildingId = b.BuildingId,
                                Count = b.Count,
                                UptimePercent = b.UptimePercent,
                                AutoDutyFromFlow = b.AutoDutyFromFlow,
                                AutoDutyBasis = b.AutoDutyBasis,
                                AutoDutyMaterialId = b.AutoDutyMaterialId,
                                SupportEnabled = b.SupportEnabled,
                                SupportStacks = b.SupportStacks,
                                EnabledStages = b.EnabledStages != null ? new List<string>(b.EnabledStages) : null,
                                SelectedFuelId = b.SelectedFuelId
                            });
                        }

                        foreach (var r in result.Ranches)
                        {
                            newMod.Critters.Add(new ModuleCritterItem
                            {
                                Uid = $"uc-reg-{ts}-{idx++}",
                                CritterId = r.CritterId,
                                DietId = r.DietId,
                                Count = r.Count,
                                TameHappy = r.TameHappy,
                                AquaticGroomed = r.AquaticGroomed,
                                EggMode = string.IsNullOrEmpty(r.EggMode) ? "hatch_meat" : r.EggMode,
                                SeaquineMilkMode = r.SeaquineMilkMode
                            });
                        }

                        foreach (var p in result.Plants)
                        {
                            newMod.Plants.Add(new ModulePlantItem
                            {
                                Uid = $"up-reg-{ts}-{idx++}",
                                PlantId = p.PlantId,
                                Count = p.Count,
                                Wild = p.Wild,
                                FlowerPot = p.FlowerPot,
                                FarmerTouch = p.FarmerTouch
                            });
                        }

                        foreach (var g in result.Geysers)
                            newMod.Geysers.Add(g);

                        if (result.IncludeInColonyLedger)
                            store.IncludeModuleInColony(newMod.Id, 1);
                        else
                            store.Save();

                        SetStatus(result.IncludeInColonyLedger
                            ? $"已从框选区域创建模块「{newMod.Name}」（建筑{newMod.Buildings.Count}/动物{newMod.Critters.Count}/植物{newMod.Plants.Count}）并计入当前地图总账。"
                            : $"已从框选区域创建模块「{newMod.Name}」（已保存至工作台）。");
                        RefreshAll(resetScroll: true);
                    });
                },
                onCancelled: () =>
                {
                    gameObject.SetActive(true);
                    SetStatus("已取消地图框选。");
                    RefreshAll();
                });

            if (!started)
            {
                gameObject.SetActive(true);
                SetStatus("无法启动地图框选工具，请确认已进入存档主界面。");
                RefreshAll();
            }
        }

        public override float GetSortKey() => 25f;

        public override void OnKeyDown(KButtonEvent e)
        {
            if (e.TryConsume(Action.Escape))
            {
                gameObject.SetActive(false);
                return;
            }
            e.Consumed = true;
        }

        private void OnEnable()
        {
            ApplyPauseOnOpen();
            FitWindowToViewport();
        }

        protected override void OnDisable()
        {
            base.OnDisable();
            FlushPendingNameSave();
            RestorePauseOnClose();
        }

        protected override void OnCleanUp()
        {
            FlushPendingNameSave();
            RestorePauseOnClose();
            base.OnCleanUp();
            if (Instance == this)
                Instance = null;
        }

        private void ApplyPauseOnOpen()
        {
            bool shouldPause = ModOptions.Instance?.PauseGameOnOpen ?? true;
            if (!shouldPause) return;
            var sc = SpeedControlScreen.Instance;
            if (sc != null && !sc.IsPaused)
            {
                sc.Pause(false);
                _pausedByPlanner = true;
            }
        }

        private void RestorePauseOnClose()
        {
            if (!_pausedByPlanner) return;
            _pausedByPlanner = false;
            var sc = SpeedControlScreen.Instance;
            if (sc != null && sc.IsPaused)
                sc.Unpause(false);
        }

        private void LateUpdate()
        {
            var parentRt = gameObject.GetComponent<RectTransform>();
            if (parentRt != null)
            {
                var curSize = parentRt.rect.size;
                if (Mathf.Abs(curSize.x - _lastViewportSize.x) > 0.5f ||
                    Mathf.Abs(curSize.y - _lastViewportSize.y) > 0.5f)
                {
                    FitWindowToViewport();
                }
            }

            if (_layoutRebuildPending || _pendingLeftScroll.HasValue || _pendingRightScroll.HasValue)
            {
                _layoutRebuildPending = false;
                RebuildSplitLayoutNow();
                if (_pendingLeftScroll.HasValue && _leftScrollRect != null)
                {
                    _leftScrollRect.verticalNormalizedPosition = Mathf.Clamp01(_pendingLeftScroll.Value);
                    _pendingLeftScroll = null;
                }
                if (_pendingRightScroll.HasValue && _rightScrollRect != null)
                {
                    _rightScrollRect.verticalNormalizedPosition = Mathf.Clamp01(_pendingRightScroll.Value);
                    _pendingRightScroll = null;
                }
            }
        }

        private void FlushPendingNameSave()
        {
            if (_nameDirty && ModEntry.Store != null)
            {
                _nameDirty = false;
                ModEntry.Store.Save();
            }
        }

        private void SyncSaveDlcsIfEnabled()
        {
            if (ModOptions.Instance != null && !ModOptions.Instance.AutoDetectSaveDlcs)
                return;
            var detected = SaveGameBridge.DetectActiveDlcs();
            if (detected.Count > 0)
                ModEntry.Store.SyncEnabledDlcs(detected);
        }

        private void SetStatus(string msg)
        {
            _statusMessage = msg;
            if (_statusLabelGo != null)
            {
                var txt = _statusLabelGo.GetComponentInChildren<LocText>();
                if (txt != null) txt.SetText($"<color=#94A3B8>{msg}</color>");
            }
        }

        private void SwitchTab(PlannerTab tab)
        {
            FlushPendingNameSave();
            _activeTab = tab;
            RefreshAll(resetScroll: true);
        }

        private void BuildUi()
        {
            var window = new PPanel("PlannerWindow")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperCenter,
                BackColor = BgWindow,
                Spacing = 5,
                Margin = new RectOffset(10, 10, 8, 8),
                FlexSize = Vector2.zero
            };

            // 1. Global Header Bar
            var header = new PPanel("HeaderBar")
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                BackColor = BgHeader,
                Spacing = 6,
                Margin = new RectOffset(10, 10, 6, 6),
                FlexSize = Vector2.right
            };
            header.OnRealize += go => _headerBarGo = go;

            header.AddChild(PlannerUiKit.MakeFlexLabel(
                "Title",
                "<b><color=#38BDF8>ONI 缺氧全功能规划器</color></b>",
                TextAnchor.MiddleLeft,
                null,
                wrap: false,
                textStyle: PUITuning.Fonts.UILightStyle));

            var dlcBtn = MakeSmallBtn("DlcBtn", "6/6 DLC·工业革命 ▼", () =>
            {
                DlcToggleDialog.Show(gameObject, ModEntry.Catalog, ModEntry.Store, () =>
                {
                    SetStatus("已更新启用版本 / DLC / 工业革命配置。");
                    RefreshAll();
                });
            });
            dlcBtn.OnRealize += go => _dlcBtnGo = go;
            header.AddChild(dlcBtn);

            var mapBtn = MakeSmallBtn("MapBtn", "地图:主星 ▼", () =>
            {
                MapManagerDialog.Show(gameObject, ModEntry.Store, msg =>
                {
                    if (!string.IsNullOrEmpty(msg)) SetStatus(msg);
                    RefreshAll(resetScroll: true);
                });
            });
            mapBtn.OnRealize += go => _mapBtnGo = go;
            header.AddChild(mapBtn);

            var unitBtn = MakeSmallBtn("UnitBtn", "kg/周期", () =>
            {
                ModEntry.Store.Document.TimeUnit = ModEntry.Store.Document.TimeUnit == "kg_per_cycle"
                    ? "g_per_sec"
                    : "kg_per_cycle";
                ModEntry.Store.Save();
                RefreshAll();
            });
            unitBtn.OnRealize += go => _unitBtnGo = go;
            header.AddChild(unitBtn);

            header.AddChild(MakeSmallBtn("ExportMdBtn", "MD报告", () =>
            {
                string saveId = SaveGameBridge.GetCurrentSaveKey();
                var bal = ColonyBalanceCalculator.ComputeColonyBalance(ModEntry.Catalog, ModEntry.Store.Document, saveId);
                string md = ColonyBalanceCalculator.GenerateMarkdownReport(ModEntry.Catalog, ModEntry.Store.Document, bal, saveId);
                GUIUtility.systemCopyBuffer = md;
                SetStatus("已生成并复制 Markdown 殖民地配比报告到剪贴板。");
            }));

            header.AddChild(MakeSmallBtn("ImportJsonBtn", "导入JSON", () =>
            {
                var res = ModEntry.Store.ImportFromJson(GUIUtility.systemCopyBuffer);
                SetStatus(res.Message);
                RefreshAll(resetScroll: true);
            }));

            header.AddChild(MakeSmallBtn("ExportJsonBtn", "复制JSON", () =>
            {
                string currentSaveId = SaveGameBridge.GetCurrentSaveKey();
                GUIUtility.systemCopyBuffer = ModEntry.Store.ExportToWebCompatibleJson(currentSaveId, filterForeignSaveGeysers: true);
                SetStatus("已复制 ONI-U60-Planner-1.1 JSON 到剪贴板（含全部页面配置，仅含通用与当前存档间歇泉）。");
            }));

            header.AddChild(new PButton("CloseBtn")
            {
                Text = "×",
                Margin = new RectOffset(8, 8, 4, 4),
                OnClick = _ => gameObject.SetActive(false)
            }.SetKleiPinkStyle());

            window.AddChild(header);

            // 2. 6-Tab Navigation Bar
            var tabBar = new PPanel("TabBar")
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                BackColor = BgTabBar,
                Spacing = 6,
                Margin = new RectOffset(8, 8, 4, 4),
                FlexSize = Vector2.right
            };

            AddTabButton(tabBar, PlannerTab.Workbench, "1. 模块工作台");
            AddTabButton(tabBar, PlannerTab.Ranching, "2. 动植物养殖");
            AddTabButton(tabBar, PlannerTab.Geysers, "3. 间歇泉计算");
            AddTabButton(tabBar, PlannerTab.ColonyLoop, "4. 基地总账");
            AddTabButton(tabBar, PlannerTab.WikiGraph, "5. 关系导图");
            AddTabButton(tabBar, PlannerTab.Encyclopedia, "6. 数据与自检");
            AddTabButton(tabBar, PlannerTab.Nuclear, "7. 核电设计");

            window.AddChild(tabBar);

            // 3A. Two-Column Body (for Tabs 1, 2, 3, 4, 6)
            var body = new PPanel("BodySplit")
            {
                Direction = PanelDirection.Horizontal,
                Spacing = 10,
                FlexSize = Vector2.one
            };
            body.OnRealize += go => _splitBodyGo = go;

            var leftContent = new PPanel("LeftContent")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 8,
                Margin = new RectOffset(8, 14, 8, 8),
                FlexSize = Vector2.right
            };
            leftContent.OnRealize += go =>
            {
                _leftContainer = go;
                PlannerUiKit.ConfigureScrollContent(go);
            };

            var leftScroll = new PScrollPane("LeftScroll")
            {
                Child = leftContent,
                ScrollHorizontal = false,
                ScrollVertical = true,
                AlwaysShowVertical = true,
                FlexSize = Vector2.one,
                TrackSize = 8f,
                BackColor = BgCard
            };
            leftScroll.OnRealize += go =>
            {
                _leftScrollGo = go;
                _leftScrollRect = go.GetComponent<ScrollRect>() ?? go.GetComponentInChildren<ScrollRect>();
            };
            body.AddChild(leftScroll);

            var rightContent = new PPanel("RightContent")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 8,
                Margin = new RectOffset(8, 14, 8, 8),
                FlexSize = Vector2.right
            };
            rightContent.OnRealize += go =>
            {
                _rightContainer = go;
                PlannerUiKit.ConfigureScrollContent(go);
            };

            var rightScroll = new PScrollPane("RightScroll")
            {
                Child = rightContent,
                ScrollHorizontal = false,
                ScrollVertical = true,
                AlwaysShowVertical = true,
                FlexSize = Vector2.one,
                TrackSize = 8f,
                BackColor = BgCard
            };
            rightScroll.OnRealize += go =>
            {
                _rightScrollGo = go;
                _rightScrollRect = go.GetComponent<ScrollRect>() ?? go.GetComponentInChildren<ScrollRect>();
            };
            body.AddChild(rightScroll);

            window.AddChild(body);

            // 3B. Full-Width Body (for Tab 5: Interactive 2D Mind Map Canvas)
            var fullBody = new PPanel("FullBodyCanvas")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 6,
                FlexSize = Vector2.one
            };
            fullBody.OnRealize += go =>
            {
                _fullBodyGo = go;
                go.SetActive(false);
            };
            window.AddChild(fullBody);

            // 4. Subtle Bottom Status Footer (moves notifications out of the top workspace area)
            var statusFooter = new PPanel("StatusFooter")
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                BackColor = BgHeader,
                Margin = new RectOffset(10, 10, 4, 4),
                FlexSize = Vector2.right
            };
            var statusLbl = PlannerUiKit.MakeLeftLabel(
                "StatusBanner",
                $"<color=#94A3B8>{_statusMessage}</color>",
                wrap: false);
            statusLbl.OnRealize += go => _statusLabelGo = go;
            statusFooter.AddChild(statusLbl);
            window.AddChild(statusFooter);

            var winGo = window.AddTo(gameObject);
            var winRt = winGo.GetComponent<RectTransform>();
            winRt.anchorMin = new Vector2(0.5f, 0.5f);
            winRt.anchorMax = new Vector2(0.5f, 0.5f);
            winRt.pivot = new Vector2(0.5f, 0.5f);
            winRt.anchoredPosition = Vector2.zero;
            _windowRt = winRt;
            FitWindowToViewport();
            LockSplitColumns();
        }

        private void LockSplitColumns()
        {
            if (_splitBodyGo != null)
            {
                // Disable horizontal BoxLayoutGroup on BodySplit so dynamic child preferredWidth
                // can never cause LeftScroll and RightScroll to drift or steal width from each other.
                foreach (var beh in _splitBodyGo.GetComponents<Behaviour>())
                {
                    if (beh is ILayoutGroup)
                        beh.enabled = false;
                }

                var bodyLe = _splitBodyGo.GetComponent<LayoutElement>() ?? _splitBodyGo.AddComponent<LayoutElement>();
                bodyLe.layoutPriority = 10;
                bodyLe.minWidth = WindowBaseWidth - WindowHorizontalMargin;
                bodyLe.preferredWidth = WindowBaseWidth - WindowHorizontalMargin;
                bodyLe.flexibleWidth = 1f;
                bodyLe.minHeight = 200f;
                bodyLe.flexibleHeight = 1f;
            }

            if (_leftScrollGo != null)
            {
                ApplyFixedColumnRect(_leftScrollGo, 0f, SplitLeftRatio, 0f, -SplitHalfGap, LeftColumnWidth);
                PlannerUiKit.SyncScrollPaneGeometry(_leftScrollGo, _leftScrollRect, _leftContainer);
            }

            if (_rightScrollGo != null)
            {
                ApplyFixedColumnRect(_rightScrollGo, SplitLeftRatio, 1f, SplitHalfGap, 0f, RightColumnWidth);
                PlannerUiKit.SyncScrollPaneGeometry(_rightScrollGo, _rightScrollRect, _rightContainer);
            }
        }

        private static void ApplyFixedColumnRect(
            GameObject scrollGo,
            float anchorMinX,
            float anchorMaxX,
            float offsetLeft,
            float offsetRight,
            float fixedWidth)
        {
            if (scrollGo == null) return;
            var rt = scrollGo.GetComponent<RectTransform>();
            if (rt != null)
            {
                rt.anchorMin = new Vector2(anchorMinX, 0f);
                rt.anchorMax = new Vector2(anchorMaxX, 1f);
                rt.pivot = new Vector2(0f, 1f);
                rt.offsetMin = new Vector2(offsetLeft, 0f);
                rt.offsetMax = new Vector2(offsetRight, 0f);
            }

            var le = scrollGo.GetComponent<LayoutElement>() ?? scrollGo.AddComponent<LayoutElement>();
            le.layoutPriority = 10;
            le.minWidth = fixedWidth;
            le.preferredWidth = fixedWidth;
            le.flexibleWidth = 0f;
            le.minHeight = 200f;
            le.flexibleHeight = 1f;

            if (scrollGo.GetComponent<RectMask2D>() == null)
                scrollGo.AddComponent<RectMask2D>();
        }

        private void RebuildSplitLayoutNow()
        {
            if (_splitBodyGo == null || !_splitBodyGo.activeInHierarchy) return;
            LockSplitColumns();
            Canvas.ForceUpdateCanvases();
            if (_leftScrollGo != null)
                LayoutRebuilder.ForceRebuildLayoutImmediate(_leftScrollGo.GetComponent<RectTransform>());
            if (_rightScrollGo != null)
                LayoutRebuilder.ForceRebuildLayoutImmediate(_rightScrollGo.GetComponent<RectTransform>());
            PlannerUiKit.SyncScrollPaneGeometry(_leftScrollGo, _leftScrollRect, _leftContainer);
            PlannerUiKit.SyncScrollPaneGeometry(_rightScrollGo, _rightScrollRect, _rightContainer);
            if (_leftContainer != null)
                LayoutRebuilder.ForceRebuildLayoutImmediate(_leftContainer.GetComponent<RectTransform>());
            if (_rightContainer != null)
                LayoutRebuilder.ForceRebuildLayoutImmediate(_rightContainer.GetComponent<RectTransform>());
            // Second pass settles multi-line wrapped LocText heights after widths are locked
            Canvas.ForceUpdateCanvases();
            if (_leftContainer != null)
                LayoutRebuilder.ForceRebuildLayoutImmediate(_leftContainer.GetComponent<RectTransform>());
            if (_rightContainer != null)
                LayoutRebuilder.ForceRebuildLayoutImmediate(_rightContainer.GetComponent<RectTransform>());
        }

        private void FitWindowToViewport()
        {
            if (_windowRt == null) return;
            var parentRt = gameObject.GetComponent<RectTransform>();
            if (parentRt == null) return;

            float pw = parentRt.rect.width;
            float ph = parentRt.rect.height;
            if (pw < 200f || ph < 150f) return;

            _lastViewportSize = new Vector2(pw, ph);

            // Keep internal layout at a safe 1300x750 design size so header buttons and
            // dual-column cards never crowd or clip text; uniformly scale via localScale
            // whenever ONI's UI Scale makes the canvas viewport smaller than 1300x750.
            _windowRt.sizeDelta = new Vector2(WindowBaseWidth, WindowBaseHeight);

            float availW = pw * 0.95f;
            float availH = ph * 0.92f;
            float scale = Mathf.Min(1f, availW / WindowBaseWidth, availH / WindowBaseHeight);
            scale = Mathf.Clamp(scale, 0.45f, 1f);
            _windowRt.localScale = new Vector3(scale, scale, 1f);
            LockSplitColumns();
        }

        private void AddTabButton(PPanel tabBar, PlannerTab tab, string label)
        {
            var btn = new PButton($"Tab_{tab}")
            {
                Text = label,
                Margin = new RectOffset(8, 8, 4, 4),
                FlexSize = Vector2.right,
                OnClick = _ => SwitchTab(tab)
            }.SetKleiBlueStyle();
            btn.OnRealize += go => _tabBtnGos[tab] = go;
            tabBar.AddChild(btn);
        }

        private void UpdateTabHighlights()
        {
            foreach (var kv in _tabBtnGos)
            {
                if (kv.Value == null) continue;
                var txt = kv.Value.GetComponentInChildren<LocText>();
                if (txt == null) continue;
                string baseLbl = TabTitle(kv.Key);
                // Avoid missing-glyph symbols like '▸'; use crisp gold bold brackets
                txt.SetText(kv.Key == _activeTab ? $"<color=#FACC15><b>[{baseLbl}]</b></color>" : baseLbl);
            }
        }

        private static string TabTitle(PlannerTab tab)
        {
            switch (tab)
            {
                case PlannerTab.Workbench: return "1. 模块工作台";
                case PlannerTab.Ranching: return "2. 动植物养殖";
                case PlannerTab.Geysers: return "3. 间歇泉计算";
                case PlannerTab.ColonyLoop: return "4. 基地总账";
                case PlannerTab.WikiGraph: return "5. 关系导图";
                case PlannerTab.Encyclopedia: return "6. 数据与自检";
                case PlannerTab.Nuclear: return "7. 核电设计";
                default: return "模块";
            }
        }

        private void RefreshAll(bool resetScroll = false)
        {
            var store = ModEntry.Store;
            var catalog = ModEntry.Catalog;
            var dlcs = store.Document.EnabledDlcs;
            var timeUnit = store.Document.TimeUnit;
            string currentSaveId = SaveGameBridge.GetCurrentSaveKey();

            UpdateTabHighlights();

            if (_unitBtnGo != null)
            {
                var txt = _unitBtnGo.GetComponentInChildren<LocText>();
                if (txt != null)
                    txt.SetText(timeUnit == "kg_per_cycle" ? "kg/周期" : "g/秒");
            }
            if (_dlcBtnGo != null)
            {
                var distinctDlcs = dlcs.Distinct(StringComparer.OrdinalIgnoreCase).ToList();
                int offCount = distinctDlcs.Count(d => !string.Equals(d, "industrial_rev", StringComparison.OrdinalIgnoreCase));
                bool hasIr = distinctDlcs.Any(d => string.Equals(d, "industrial_rev", StringComparison.OrdinalIgnoreCase));
                UpdateDynamicButtonText(_dlcBtnGo, hasIr ? $"{offCount}/6 DLC·工业革命 ▼" : $"{offCount}/6 DLC ▼");
            }
            if (_mapBtnGo != null)
            {
                string mapShort = PlannerUiKit.CleanCnName(store.ActiveMap?.Name ?? "主星", 8);
                UpdateDynamicButtonText(_mapBtnGo, $"地图:{mapShort} ▼");
            }
            if (_headerBarGo != null)
            {
                Canvas.ForceUpdateCanvases();
                LayoutRebuilder.ForceRebuildLayoutImmediate(_headerBarGo.GetComponent<RectTransform>());
            }

            bool isFullCanvasTab = _activeTab == PlannerTab.WikiGraph;
            if (_splitBodyGo != null) _splitBodyGo.SetActive(!isFullCanvasTab);
            if (_fullBodyGo != null) _fullBodyGo.SetActive(isFullCanvasTab);

            if (isFullCanvasTab)
            {
                ClearChildren(_fullBodyGo);
                RenderMindMapTab(catalog, dlcs, timeUnit);
                return;
            }

            float? savedLeftScroll = !resetScroll && _leftScrollRect != null ? _leftScrollRect.verticalNormalizedPosition : (float?)null;
            float? savedRightScroll = !resetScroll && _rightScrollRect != null ? _rightScrollRect.verticalNormalizedPosition : (float?)null;

            ClearChildren(_leftContainer);
            ClearChildren(_rightContainer);

            switch (_activeTab)
            {
                case PlannerTab.Workbench:
                    RenderWorkbenchTab(catalog, store.ActiveModule, dlcs, timeUnit, currentSaveId);
                    break;
                case PlannerTab.Ranching:
                    RenderRanchingTab(catalog, store.Document, dlcs, timeUnit);
                    break;
                case PlannerTab.Geysers:
                    RenderGeysersTab(catalog, store.Document, dlcs, timeUnit, currentSaveId);
                    break;
                case PlannerTab.ColonyLoop:
                    RenderColonyLoopTab(catalog, store.Document, dlcs, timeUnit, currentSaveId);
                    break;
                case PlannerTab.Encyclopedia:
                    RenderEncyclopediaTab(catalog, dlcs, timeUnit);
                    break;
                case PlannerTab.Nuclear:
                    RenderNuclearTab(catalog, dlcs, timeUnit);
                    break;
            }

            RebuildSplitLayoutNow();
            _layoutRebuildPending = true;

            if (resetScroll)
            {
                _pendingLeftScroll = 1f;
                _pendingRightScroll = 1f;
            }
            else
            {
                if (savedLeftScroll.HasValue) _pendingLeftScroll = savedLeftScroll.Value;
                if (savedRightScroll.HasValue) _pendingRightScroll = savedRightScroll.Value;
            }
        }

        private void CycleModule(int delta)
        {
            FlushPendingNameSave();
            var list = ModEntry.Store.Document.CustomModules;
            if (list.Count <= 1) return;
            int idx = list.FindIndex(m => m.Id == ModEntry.Store.Document.ActiveCustomModuleId);
            if (idx < 0) idx = 0;
            int next = (idx + delta + list.Count) % list.Count;
            ModEntry.Store.SetActiveModule(list[next].Id);
            RefreshAll(resetScroll: true);
        }

        private PButton MakeStochasticModeButton(UserModuleStore store)
        {
            string curMode = WorkbenchCalculator.NormalizeStochasticYieldMode(store.Document.StochasticYieldMode);
            string curLbl = WorkbenchCalculator.GetStochasticYieldModeLabel(curMode);
            string col = curMode == "conservative" ? "#38BDF8" : curMode == "optimistic" ? "#4ADE80" : "#F59E0B";
            return MakeTinyBtn("StochasticModeBtn", $"随机:<color={col}>{curLbl}</color> ▼", () =>
            {
                var choices = new List<SelectChoice>
                {
                    new SelectChoice { Value = "conservative", Label = "保守（保底）", Description = "必掉取区间下限，概率掉落按 0 计，适合防断料规划" },
                    new SelectChoice { Value = "expected", Label = "期望（推荐）", Description = "按长期数学期望统计，与逆向配平 / 自动占空一致" },
                    new SelectChoice { Value = "optimistic", Label = "乐观（上限）", Description = "必掉取区间上限，概率掉落按 100% 触发上限计" }
                };
                OptionSelectDialog.Show(gameObject, "选择随机矿业产出统计口径", choices, curMode, ch =>
                {
                    store.Document.StochasticYieldMode = WorkbenchCalculator.NormalizeStochasticYieldMode(ch.Value);
                    store.Save();
                    SetStatus($"随机矿业产出统计口径已切换为「{WorkbenchCalculator.GetStochasticYieldModeLabel(store.Document.StochasticYieldMode)}」。");
                    RefreshAll();
                });
            });
        }

        private void AddStochasticCardSummary(
            PPanel card,
            CatalogRepository catalog,
            BuildingRecipe spec,
            string yieldMode,
            string timeUnit,
            double flowScale,
            bool showDemandNote = false)
        {
            if (spec == null || !WorkbenchCalculator.IsStochasticBuilding(spec)) return;
            string normMode = WorkbenchCalculator.NormalizeStochasticYieldMode(yieldMode);
            string modeLbl = WorkbenchCalculator.GetStochasticYieldModeLabel(normMode);
            int stCnt = spec.Outputs != null ? spec.Outputs.Count(o => WorkbenchCalculator.IsStochasticFlow(o)) : 0;

            var stRow = CreateFlowRow("R2C_Stochastic");
            stRow.AddChild(new PLabel("StLbl")
            {
                Text = $"<color=#F59E0B>[随机矿产]</color> <color=#94A3B8>{stCnt}项随机产出 · 当前:{modeLbl}</color>",
                TextStyle = PUITuning.Fonts.TextLightStyle
            });
            stRow.AddChild(MakeTinyBtn("StochasticTblBtn", "概率表 ▼", () =>
            {
                var choices = new List<SelectChoice>();
                if (spec.StochasticMeta != null)
                {
                    string metaTitle = !string.IsNullOrEmpty(spec.StochasticMeta.ModelLabel)
                        ? $"机制：{spec.StochasticMeta.ModelLabel}"
                        : "随机矿业产出说明（只读）";
                    string metaDesc = spec.StochasticMeta.Note ?? "";
                    if (showDemandNote)
                        metaDesc = (string.IsNullOrEmpty(metaDesc) ? "" : metaDesc + " · ") + "按输出自动占空固定按期望值反推";
                    choices.Add(new SelectChoice
                    {
                        Value = "__meta__",
                        Label = metaTitle,
                        Description = string.IsNullOrEmpty(metaDesc) ? "只读概率表：切换全局保守/期望/乐观口径即时生效" : metaDesc
                    });
                }

                if (spec.Outputs != null)
                {
                    foreach (var flow in spec.Outputs)
                    {
                        string matName = catalog.GetMaterialName(flow.MaterialId);
                        string kindTag = flow.StochasticKind == "guaranteed_range" ? "区间必掉"
                            : flow.StochasticKind == "prob_drop" ? "概率掉落"
                            : flow.StochasticKind == "weighted_pool" ? "加权随机池"
                            : "固定产出";
                        string chanceStr = flow.Chance.HasValue
                            ? $"{flow.Chance.Value * 100.0:0.#}%"
                            : (flow.StochasticKind == "guaranteed_range" || string.IsNullOrEmpty(flow.StochasticKind) ? "100%" : "-");
                        string batchStr = (flow.BatchMinKg.HasValue && flow.BatchMaxKg.HasValue)
                            ? (Math.Abs(flow.BatchMaxKg.Value - flow.BatchMinKg.Value) < 1e-4
                                ? $"{flow.BatchMinKg.Value:0.##} kg/批"
                                : $"{flow.BatchMinKg.Value:0.##}~{flow.BatchMaxKg.Value:0.##} kg/批")
                            : "";

                        double cRate = WorkbenchCalculator.ResolveStochasticFlowAmount(flow, "conservative") * flowScale;
                        double eRate = WorkbenchCalculator.ResolveStochasticFlowAmount(flow, "expected") * flowScale;
                        double oRate = WorkbenchCalculator.ResolveStochasticFlowAmount(flow, "optimistic") * flowScale;

                        string cTxt = RateFormatter.FormatRate(catalog, cRate, flow.MaterialId, timeUnit);
                        string eTxt = RateFormatter.FormatRate(catalog, eRate, flow.MaterialId, timeUnit);
                        string oTxt = RateFormatter.FormatRate(catalog, oRate, flow.MaterialId, timeUnit);

                        string head = $"{matName} [{kindTag} · 概率 {chanceStr}" + (string.IsNullOrEmpty(batchStr) ? "]" : $" · {batchStr}]");
                        string desc = $"保守 {cTxt} | 期望 {eTxt} | 乐观 {oTxt}" +
                            (!string.IsNullOrEmpty(flow.PoolNote) ? $" · {flow.PoolNote}" : "");
                        choices.Add(new SelectChoice
                        {
                            Value = flow.MaterialId,
                            Label = head,
                            Description = desc
                        });
                    }
                }

                OptionSelectDialog.Show(gameObject, $"「{spec.Name}」随机产出概率表（只读）", choices, "__meta__", _ => { });
            }));
            card.AddChild(stRow);
        }

        // ==================== TAB 1: WORKBENCH (FULL PARITY WITH WEB) ====================
        private void RenderWorkbenchTab(CatalogRepository catalog, UserCustomModule mod, List<string> dlcs, string timeUnit, string currentSaveId)
        {
            var store = ModEntry.Store;
            var bldMap = catalog.GetActiveBuildingMap(dlcs);
            var analysis = WorkbenchCalculator.Analyze(catalog, mod, dlcs, _pipeWireFactor, currentSaveId, store.Document.StochasticYieldMode);
            int modIdx = store.Document.CustomModules.FindIndex(m => m.Id == mod.Id) + 1;

            // Compact Module Switcher & Toolbar Card (2 clean action rows + dark note bar)
            var modToolbar = PlannerUiKit.CreateToolbarCard("ModToolbar");
            var switchRow = CreateHRow("SwitchRow");
            switchRow.AddChild(new PLabel("ModRowLbl") { Text = "<color=#94A3B8>模块:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            switchRow.AddChild(MakeTinyBtn("PrevMod", "<", () => CycleModule(-1)));
            switchRow.AddChild(MakeTinyBtn("ModListBtn", $"{modIdx}/{store.Document.CustomModules.Count} ▼", () =>
            {
                var opts = store.Document.CustomModules.Select(m => new PickerOption
                {
                    Id = m.Id,
                    Title = $"[{DomainLabel(m.Domain)}] {m.Name}",
                    Subtitle = $"建筑{m.Buildings.Count} · 动物{m.Critters.Count} · 植物{m.Plants.Count} · 泉{m.Geysers.Count}",
                    Category = m.Domain ?? "industrial",
                    SearchText = $"{m.Name} {m.Notes} {m.Domain}"
                }).ToList();
                var filters = new List<PickerCategoryFilter>
                {
                    new PickerCategoryFilter { Key = "all", Label = "全部" },
                    new PickerCategoryFilter { Key = "industrial", Label = "工业" },
                    new PickerCategoryFilter { Key = "ranching", Label = "养殖" },
                    new PickerCategoryFilter { Key = "farming", Label = "种植" },
                    new PickerCategoryFilter { Key = "hybrid", Label = "混养" }
                };
                EntityPickerDialog.Show(gameObject, "切换自定义模块", opts, opt =>
                {
                    store.SetActiveModule(opt.Id);
                    RefreshAll(resetScroll: true);
                }, "切换", filters);
            }));
            switchRow.AddChild(MakeTinyBtn("NextMod", ">", () => CycleModule(1)));
            switchRow.AddChild(PlannerUiKit.CreateDarkInput("NmBox", mod.Name, 130, (_, txt) =>
            {
                if (!string.IsNullOrWhiteSpace(txt))
                {
                    mod.Name = txt.Trim();
                    _nameDirty = true;
                }
            }, PTextField.FieldType.Text, flexRight: true));
            switchRow.AddChild(MakeTinyBtn("DomBtn", $"领域:{DomainLabel(mod.Domain)} ▼", () =>
            {
                var choices = new List<SelectChoice>
                {
                    new SelectChoice { Value = "industrial", Label = "工业产线", Description = "制氧、精炼、发电、石化、核电等" },
                    new SelectChoice { Value = "ranching", Label = "养殖牧场", Description = "小动物畜舍、副产物与肉蛋产出" },
                    new SelectChoice { Value = "farming", Label = "种植农场", Description = "农作物栽培、花盆与微肥加速" },
                    new SelectChoice { Value = "hybrid", Label = "混养闭环", Description = "工业 + 养殖 + 种植协同模块" }
                };
                OptionSelectDialog.Show(gameObject, "选择模块所属领域", choices, mod.Domain ?? "industrial", ch =>
                {
                    mod.Domain = ch.Value;
                    store.Save();
                    RefreshAll();
                });
            }));
            modToolbar.AddChild(switchRow);

            var actionRow1 = CreateFlowRow("ActionRow1");
            actionRow1.AddChild(new PLabel("ActRowLbl") { Text = "<color=#94A3B8>操作:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            actionRow1.AddChild(MakeTinyBtn("NewBtn", "+新建", () =>
            {
                store.AddBlankModule("industrial");
                SetStatus("已新建空白模块。");
                RefreshAll(resetScroll: true);
            }));
            actionRow1.AddChild(MakeTinyBtn("TplBtn", "模板库", () =>
            {
                var tpls = catalog.GetActiveTemplates(dlcs);
                TemplatePickerDialog.Show(gameObject, tpls, tpl =>
                {
                    store.AddFromTemplate(tpl);
                    SetStatus($"已从预设模板导入「{tpl.Name}」。");
                    RefreshAll(resetScroll: true);
                });
            }));
            actionRow1.AddChild(MakeTinyBtn("RevBalBtn", "反向配平", () =>
            {
                ReverseBalanceDialog.Show(gameObject, catalog, dlcs, timeUnit, "oxygen", 1200, (res, replace) =>
                {
                    int n = ReverseBalancer.ApplyToModule(catalog, mod, res, dlcs, replaceExisting: replace);
                    store.Save();
                    SetStatus(replace
                        ? $"反向配平已覆盖写入当前模块（共 {n} 类建筑/动植物）。"
                        : $"反向配平已追加合并 {n} 类建筑/动植物至当前模块。");
                    RefreshAll();
                });
            }));
            actionRow1.AddChild(MakeTinyBtn("OpenInGraphBtn", "导图拓扑", () =>
            {
                _graphExploreMode = "workbench";
                _graphSelectedEntity = null;
                SwitchTab(PlannerTab.WikiGraph);
            }));
            actionRow1.AddChild(MakeTinyBtn("MoreModActs", "更多 ▼", () =>
            {
                var choices = new List<SelectChoice>
                {
                    new SelectChoice { Value = "scan_geyser", Label = "扫描当前存档已分析间歇泉", Description = "自动导入当前存档内所有已分析的间歇泉/火山到本模块" },
                    new SelectChoice { Value = "dup", Label = "复制当前模块", Description = "基于当前模块创建一份独立副本" },
                    new SelectChoice { Value = "del", Label = "删除当前模块", Description = "删除当前激活模块（至少保留 1 个）" }
                };
                OptionSelectDialog.Show(gameObject, "模块更多操作", choices, "", ch =>
                {
                    if (ch.Value == "scan_geyser")
                    {
                        var scanned = SaveGameBridge.ScanAnalyzedGeysers(catalog);
                        if (scanned.Count == 0) { SetStatus("当前存档未找到已分析的间歇泉/火山。"); return; }
                        var (added, skipped) = store.MergeScannedGeysers(mod, scanned, currentSaveId);
                        SetStatus(added == 0
                            ? $"扫描到 {scanned.Count} 座已分析泉，均已存在（已自动去重）。"
                            : $"已从当前存档新增 {added} 座间歇泉/火山（跳过 {skipped} 座重复，仅当前存档可见）。");
                        RefreshAll();
                    }
                    else if (ch.Value == "dup")
                    {
                        var dup = store.DuplicateActiveModule();
                        SetStatus($"已复制模块「{dup.Name}」。");
                        RefreshAll(resetScroll: true);
                    }
                    else if (ch.Value == "del")
                    {
                        if (store.DeleteActiveModule()) SetStatus("已删除当前模块。");
                        else SetStatus("至少保留 1 个模块，无法删除。");
                        RefreshAll(resetScroll: true);
                    }
                });
            }));
            modToolbar.AddChild(actionRow1);

            var actionRow2 = CreateFlowRow("ActionRow2");
            actionRow2.AddChild(new PLabel("ColRowLbl") { Text = "<color=#94A3B8>总账:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            var modColonyLink = store.Document.IncludedModules?.FirstOrDefault(x => x.ModuleId == mod.Id);
            bool isLinkedActive = modColonyLink != null && modColonyLink.Enabled;
            string colonyBtnTxt = isLinkedActive
                ? "<color=#4ADE80>已入总账</color>"
                : "+计入总账";
            actionRow2.AddChild(MakeTinyBtn("PushColonyBtn", colonyBtnTxt, () =>
            {
                bool nowOn = store.ToggleModuleInColony(mod.Id);
                SetStatus(nowOn
                    ? $"已将模块「{mod.Name}」独立计入当前地图总账（可在旁侧直接调节套数，或在「4. 基地总账」中统一管理）。"
                    : $"已暂停模块「{mod.Name}」计入当前地图总账。");
                RefreshAll();
            }));
            if (isLinkedActive)
            {
                var capModLink = modColonyLink;
                actionRow2.AddChild(MakeTinyBtn("PushModMinus", "-", () =>
                {
                    capModLink.Copies = Math.Max(1, capModLink.Copies - 1);
                    store.Save();
                    SetStatus($"模块「{mod.Name}」总账统计套数已调整为 {capModLink.Copies:0.#} 套。");
                    RefreshAll();
                }));
                actionRow2.AddChild(MakeTinyBtn("PushModCopies", $"{capModLink.Copies:0.#}套", () =>
                {
                    NumberInputDialog.Show(gameObject, "设置总账统计套数", $"「{mod.Name}」在当前地图建造/统计的套数：", capModLink.Copies, 0.1, 99, v =>
                    {
                        capModLink.Copies = v;
                        store.Save();
                        SetStatus($"模块「{mod.Name}」总账统计套数已设置为 {capModLink.Copies:0.#} 套。");
                        RefreshAll();
                    });
                }));
                actionRow2.AddChild(MakeTinyBtn("PushModPlus", "+", () =>
                {
                    capModLink.Copies += 1;
                    store.Save();
                    SetStatus($"模块「{mod.Name}」总账统计套数已调整为 {capModLink.Copies:0.#} 套。");
                    RefreshAll();
                }));
            }
            int pfCnt = mod.PresetFlows != null ? mod.PresetFlows.Count : 0;
            string pfSuffix = pfCnt > 0 ? $"({pfCnt})" : "";
            string pfToggleTxt = _hidePresetSection
                ? $"显示预设栏{pfSuffix}"
                : $"<color=#FACC15>隐藏预设栏{pfSuffix}</color>";
            actionRow2.AddChild(MakeTinyBtn("TogglePresetSecTopBtn", pfToggleTxt, () =>
            {
                _hidePresetSection = !_hidePresetSection;
                RefreshAll();
            }));
            actionRow2.AddChild(MakeTinyBtn("WbRegionCaptureBtn", "<color=#38BDF8>框选地图建模块</color>", () =>
            {
                StartRegionDragCapture();
            }));
            if (analysis.HasStochasticBuildings)
            {
                actionRow2.AddChild(MakeStochasticModeButton(store));
            }
            if (analysis.CoolingAnalysis != null && analysis.CoolingAnalysis.HasHotSources)
            {
                string coolToggleTxt = _hideCoolingCard
                    ? "<color=#FB923C>显示降温分析</color>"
                    : "隐藏降温分析";
                actionRow2.AddChild(MakeTinyBtn("ToggleCoolingTopBtn", coolToggleTxt, () =>
                {
                    _hideCoolingCard = !_hideCoolingCard;
                    RefreshAll();
                }));
            }
            modToolbar.AddChild(actionRow2);

            // Subtle dark-themed module notes row
            var noteRow = CreateHRow("NoteRow");
            noteRow.AddChild(new PLabel("NoteLbl") { Text = "<color=#94A3B8>备注:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            noteRow.AddChild(PlannerUiKit.CreateDarkInput("NotesBox", mod.Notes ?? "", 220, (_, txt) =>
            {
                mod.Notes = txt ?? "";
                _nameDirty = true;
            }, PTextField.FieldType.Text, flexRight: true));
            modToolbar.AddChild(noteRow);
            modToolbar.AddTo(_leftContainer);

            // --- Section 0: Preset External Input / Target Output & Hideable Related Units Filter ---
            if (mod.PresetFlows == null) mod.PresetFlows = new List<ModulePresetFlow>();
            RenderPresetFlowsSection(catalog, store, mod, analysis, bldMap, dlcs, timeUnit);

            // --- Section 1: Buildings ---
            AddSectionHeader(_leftContainer, $"建筑 ({mod.Buildings.Count})", "+ 添加建筑", () =>
            {
                var opts = BuildBuildingPickerOptions(catalog, dlcs);
                EntityPickerDialog.Show(gameObject, "添加建筑到模块", opts, opt =>
                {
                    if (bldMap.TryGetValue(opt.Id, out var spec))
                    {
                        bool isLogAuto = spec.LogisticsSpec != null &&
                            (spec.LogisticsSpec.Role == "pump" || spec.LogisticsSpec.Role == "loader" ||
                             spec.LogisticsSpec.Role == "sweeper" || spec.LogisticsSpec.Role == "filter" ||
                             spec.LogisticsSpec.Role == "shutoff" || spec.LogisticsSpec.Role == "cooling");
                        bool isUnlimitedPhase = WorkbenchCalculator.IsUnlimitedPhaseChange(spec);
                        bool autoSupply = isUnlimitedPhase;
                        if (!autoSupply && spec.LogisticsSpec == null && spec.Inputs != null && spec.Inputs.Count > 0)
                        {
                            double? minRatio = null;
                            foreach (var inp in spec.Inputs)
                            {
                                var prodRow = analysis.AllRows.FirstOrDefault(r => r.MaterialId == inp.MaterialId);
                                double produced = prodRow != null ? prodRow.Produced : 0;
                                if (mod.PresetFlows != null)
                                {
                                    foreach (var pf in mod.PresetFlows)
                                    {
                                        if (pf != null && string.Equals(pf.Direction, "input", StringComparison.OrdinalIgnoreCase) &&
                                            pf.MaterialId == inp.MaterialId && pf.AmountPerCycle > 0)
                                        {
                                            produced += pf.AmountPerCycle;
                                        }
                                    }
                                }
                                if (produced > 1e-6 && inp.AmountPerCycle > 0)
                                {
                                    double ratio = produced / inp.AmountPerCycle;
                                    if (!minRatio.HasValue || ratio < minRatio.Value) minRatio = ratio;
                                }
                            }
                            if (minRatio.HasValue && minRatio.Value > 0)
                                autoSupply = true;
                        }
                        mod.Buildings.Add(new BuildingEntry
                        {
                            InstanceId = $"ub-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{Guid.NewGuid().ToString("N").Substring(0, 4)}",
                            BuildingId = spec.Id,
                            Count = 1,
                            UptimePercent = Math.Round(spec.DefaultUptime * 100),
                            AutoDutyFromFlow = isLogAuto || autoSupply,
                            SelectedFuelId = !string.IsNullOrEmpty(opt.SelectedFuelId) ? opt.SelectedFuelId : null,
                            SupportEnabled = false,
                            SupportStacks = 1
                        });
                        store.Save();
                        RefreshAll();
                    }
                }, "+ 添加", BuildBuildingCategoryFilters(), BuildBuildingExtraFilters(), "特性");
            });

            var moduleSuppliedIds = new HashSet<string>();
            if (analysis?.AllRows != null)
            {
                foreach (var row in analysis.AllRows)
                    if (row.Produced > 0.001 && !string.IsNullOrEmpty(row.MaterialId))
                        moduleSuppliedIds.Add(row.MaterialId);
            }
            if (mod.PresetFlows != null)
            {
                foreach (var pf in mod.PresetFlows)
                    if (pf.Direction == "input" && pf.AmountPerCycle > 0 && !string.IsNullOrEmpty(pf.MaterialId))
                        moduleSuppliedIds.Add(pf.MaterialId);
            }

            if (WorkbenchCalculator.HasMineInModule(mod) && dlcs.Any(d => string.Equals(d, "industrial_rev", StringComparison.OrdinalIgnoreCase)))
            {
                var mineProcRow = CreateFlowRow("MineProcAutoRow");
                foreach (var kind in new[] { "plasma_furnace", "adv_metal_refinery", "arc_furnace" })
                {
                    var mpPlan = WorkbenchCalculator.ComputeMineProcessorPlan(catalog, mod, analysis, dlcs, kind);
                    if (mpPlan == null) continue;
                    string btnLabel = kind == "plasma_furnace"
                        ? $"<color=#FB923C>🔥 等离子熔炉配矿(最高优先·{mpPlan.Items.Count})</color>"
                        : (kind == "adv_metal_refinery"
                            ? $"<color=#38BDF8>⚙ 先进精炼配矿({mpPlan.Items.Count})</color>"
                            : $"<color=#FACC15>⚡ 电弧炉配矿({mpPlan.Items.Count})</color>");
                    var capturedPlan = mpPlan;
                    mineProcRow.AddChild(MakeTinyBtn($"MineAuto_{kind}", btnLabel, () =>
                    {
                        if (capturedPlan.BlockedByHigherPriority)
                        {
                            SetStatus($"当前矿井矿石已由最高优先级的等离子熔炉全部承接，无需重复配齐{capturedPlan.Label}。");
                            return;
                        }
                        if (capturedPlan.Items.Count == 0)
                        {
                            SetStatus($"当前矿井暂无未处理的{capturedPlan.Label}可加工产物。");
                            return;
                        }
                        int applied = WorkbenchCalculator.ApplyMineProcessorPlanToModule(catalog, mod, capturedPlan);
                        if (applied > 0)
                        {
                            store.Save();
                            SetStatus($"已按矿井产物自动配齐 {applied} 项「{capturedPlan.Label}」（等效 {capturedPlan.TotalExactCount:0.##} 台 · 总使用率 {capturedPlan.TotalDutyPct:0.#}%）。");
                            RefreshAll();
                        }
                    }));
                }
                mineProcRow.AddTo(_leftContainer);
            }

            foreach (var entry in mod.Buildings.ToList())
            {
                var cap = entry;
                bldMap.TryGetValue(cap.BuildingId, out var spec);
                analysis.BuildingDetails.TryGetValue(cap.InstanceId ?? "", out var rtDetail);
                bool isUnlimitedPhase = rtDetail != null ? rtDetail.IsUnlimitedPhaseChange : WorkbenchCalculator.IsUnlimitedPhaseChange(spec);
                bool isMultiSlot = RecipeGroupingHelper.HasMultipleRecipeSlots(cap);
                var siblings = (spec != null && !string.IsNullOrEmpty(spec.MachineGroup))
                    ? bldMap.Values.Where(b => b.MachineGroup == spec.MachineGroup && dlcs.Contains(b.Dlc)).ToList()
                    : null;
                bool hasSwap = siblings != null && siblings.Count > 1;
                bool canMultiRecipe = hasSwap && spec?.LogisticsSpec == null;
                bool hasSup = spec != null && !string.IsNullOrEmpty(spec.SupportCategory);
                string title = ShortLabel(spec != null ? (isMultiSlot && !string.IsNullOrEmpty(spec.MachineName) ? spec.MachineName : spec.Name) : cap.BuildingId, 16);

                var card = PlannerUiKit.CreateCard($"Bld_{cap.InstanceId}", rtDetail != null && rtDetail.Overloaded ? PlannerUiKit.BgWarnCard : (Color?)null);
                var r1 = CreateHRow("R1");
                r1.AddChild(PlannerUiKit.MakeLeftLabel(
                    "Nm",
                    $"<b>{title}</b>",
                    spec?.Name ?? cap.BuildingId,
                    wrap: false));
                r1.AddChild(MakeTinyBtn("Minus", "-", () => { cap.Count = Math.Max(1, cap.Count - 1); store.Save(); RefreshAll(); }));
                r1.AddChild(MakeTinyBtn("Cnt", $"{cap.Count:0.#}台", () =>
                {
                    NumberInputDialog.Show(gameObject, "设置建筑台数", $"{title} 台数：", cap.Count, 0.1, 999, v => { cap.Count = v; store.Save(); RefreshAll(); });
                }));
                r1.AddChild(MakeTinyBtn("Plus", "+", () => { cap.Count += 1; store.Save(); RefreshAll(); }));
                r1.AddChild(MakeTinyBtn("Del", "删", () =>
                {
                    mod.Buildings.Remove(cap);
                    if (mod.Buildings.Count == 0 && mod.ExtraBom != null && mod.ExtraBom.Count > 0)
                        mod.ExtraBom.Clear();
                    store.Save();
                    RefreshAll();
                }, true));
                card.AddChild(r1);

                // Live runtime stats subtitle (effective duty %, avg W, heat, unlimited phase-change, conflict hint)
                if (rtDetail != null)
                {
                    string limMatName = !string.IsNullOrEmpty(rtDetail.LimitingMaterialId)
                        ? catalog.GetMaterialName(rtDetail.LimitingMaterialId)
                        : null;
                    if (isMultiSlot)
                    {
                        int slotCount = RecipeGroupingHelper.GetBuildingSlots(cap).Count;
                        string pStr = rtDetail.IsGenerator ? $"+{FormatAvgPowerW(rtDetail.AvgPowerW)}W" : $"-{FormatAvgPowerW(rtDetail.AvgPowerW)}W";
                        string sumCol = rtDetail.Overloaded ? "#F87171" : "#38BDF8";
                        string capSuffix = rtDetail.Overloaded ? " → 限产100%" : "";
                        card.AddChild(PlannerUiKit.MakeLeftLabel("RtInfo",
                            $"<color={sumCol}>多配方并行 ({slotCount}条) · 合计:{FormatDutyPct(rtDetail.RawTotalDemandPct)}%{capSuffix}</color> <color=#94A3B8>· 均电:{pStr}(峰{rtDetail.PeakPowerW:0}W) · 热:{(rtDetail.EffectiveHeatKdtu >= 0 ? "+" : "")}{rtDetail.EffectiveHeatKdtu:0.##} kDTU/s</color>"));
                    }
                    else if (rtDetail.IsUnlimitedPhaseChange)
                    {
                        string phaseDir = rtDetail.AutoDutyMode == "demand" ? "按输出需求" : "按输入流量";
                        string phaseTxt = rtDetail.AutoDutyActive
                            ? $"<color=#38BDF8>相变直算 (无速率上限)</color> · {phaseDir}折算倍率 <b>{FormatDutyPct(rtDetail.EffectiveDutyPct)}%</b>"
                            : $"<color=#38BDF8>相变直算 (手动定额)</color> · 基准倍率 <b>{FormatDutyPct(rtDetail.EffectiveDutyPct)}%</b>" +
                              (rtDetail.FlowSuggestedDutyPct.HasValue ? $" <color=#FACC15>(参考流量 {FormatDutyPct(rtDetail.FlowSuggestedDutyPct.Value)}%)</color>" : "");
                        card.AddChild(PlannerUiKit.MakeLeftLabel("RtInfo", phaseTxt));
                    }
                    else
                    {
                        string pStr = rtDetail.IsGenerator ? $"+{FormatAvgPowerW(rtDetail.AvgPowerW)}W" : $"-{FormatAvgPowerW(rtDetail.AvgPowerW)}W";
                        string dutySrc = rtDetail.AutoDutyActive
                            ? (rtDetail.AutoDutyMode == "demand"
                                ? $"按输出{(limMatName != null ? $"「{limMatName}」" : "")} {FormatDutyPct(rtDetail.EffectiveDutyPct)}%"
                                : rtDetail.AutoDutyMode == "supply"
                                    ? $"按输入{(limMatName != null ? $"「{limMatName}」" : "")} {FormatDutyPct(rtDetail.EffectiveDutyPct)}%"
                                    : $"自动 {FormatDutyPct(rtDetail.EffectiveDutyPct)}%")
                            : $"{FormatDutyPct(rtDetail.EffectiveDutyPct)}%";
                        string sugHint = !rtDetail.AutoDutyActive && rtDetail.FlowSuggestedDutyPct.HasValue
                            ? (rtDetail.AutoDutyBasis == "demand"
                                ? $" <color=#FACC15>(下游需产出 {FormatDutyPct(rtDetail.FlowSuggestedDutyPct.Value)}%)</color>"
                                : $" <color=#FACC15>(上游可支持 {FormatDutyPct(rtDetail.FlowSuggestedDutyPct.Value)}%)</color>")
                            : "";
                        card.AddChild(PlannerUiKit.MakeLeftLabel("RtInfo",
                            $"<color=#94A3B8>实际占空:{dutySrc}{sugHint} · 均电:{pStr} · 热:{(rtDetail.EffectiveHeatKdtu >= 0 ? "+" : "")}{rtDetail.EffectiveHeatKdtu:0.##} kDTU/s</color>"));
                    }

                    if (!string.IsNullOrEmpty(rtDetail.ByproductConflictHint))
                    {
                        card.AddChild(PlannerUiKit.MakeLeftLabel("ConflictHint",
                            $"<color=#FB923C><b>[!] 重复加工冲突：</b>{rtDetail.ByproductConflictHint}</color>",
                            rtDetail.ByproductConflictHint));
                    }

                    if (rtDetail.Overloaded)
                    {
                        int pct = (int)Math.Round(isMultiSlot ? rtDetail.RawTotalDemandPct : (rtDetail.FlowSuggestedDutyPct ?? 100));
                        int recN = rtDetail.RecommendedCount;
                        string kindTxt = isMultiSlot
                            ? "多配方超载"
                            : ((rtDetail.AutoDutyMode == "supply" || rtDetail.AutoDutyMode == "demand") ? "产能不足" : "运力不足");
                        var warnRow = CreateHRow("OverloadWarn");
                        warnRow.AddChild(PlannerUiKit.MakeLeftLabel("WarnTxt",
                            $"<color=#FB923C><b>[!] {kindTxt} ({pct}%)：</b></color><color=#FDE68A>{rtDetail.OverloadReason}</color>",
                            rtDetail.OverloadReason));
                        warnRow.AddChild(MakeTinyBtn("FixOverload", $"补至{recN}台", () =>
                        {
                            RecipeGroupingHelper.ScaleBuildingCountResolvingOverload(cap, recN);
                            store.Save();
                            SetStatus($"已将「{spec?.Name ?? cap.BuildingId}」增配至 {recN} 台以消除{kindTxt}。");
                            RefreshAll();
                        }));
                        card.AddChild(warnRow);
                    }
                }

                System.Action addNextRecipeAction = canMultiRecipe ? (System.Action)(() =>
                {
                    var existingIds = RecipeGroupingHelper.GetBuildingSlots(cap).Select(s => s.BuildingId).ToList();
                    string nextId = RecipeGroupingHelper.PickSmartNextRecipeId(siblings, existingIds, moduleSuppliedIds);
                    if (string.IsNullOrEmpty(nextId)) return;
                    bldMap.TryGetValue(nextId, out var nextSpec);
                    double curUsed = rtDetail != null ? rtDetail.RawTotalDemandPct : cap.UptimePercent;
                    double defaultUptime = Math.Max(10, Math.Min(50, Math.Round(Math.Max(0, 100 - curUsed))));
                    RecipeGroupingHelper.AppendSlot(cap, new BuildingRecipeSlot
                    {
                        BuildingId = nextId,
                        UptimePercent = defaultUptime,
                        AutoDutyFromFlow = cap.AutoDutyFromFlow ?? false,
                        AutoDutyBasis = (nextSpec?.Inputs != null && nextSpec.Inputs.Count > 0) ? "supply" : "demand"
                    });
                    store.Save();
                    RefreshAll();
                }) : null;

                if (isMultiSlot)
                {
                    var slots = RecipeGroupingHelper.GetBuildingSlots(cap);
                    for (int si = 0; si < slots.Count; si++)
                    {
                        var slot = slots[si];
                        int capSlotIdx = slot.Index;
                        bldMap.TryGetValue(slot.BuildingId, out var slotSpec);
                        var slotEffSpec = slotSpec != null ? WorkbenchCalculator.ResolveEffectiveRecipe(slotSpec, slot.ToProxyEntry(cap)) : null;
                        var slotRt = rtDetail?.SlotDetails?.FirstOrDefault(sd => sd.SlotIndex == capSlotIdx);
                        bool sAuto = slot.AutoDutyFromFlow ?? false;
                        bool sFlowCapable = slotEffSpec != null && slotEffSpec.LogisticsSpec == null &&
                            ((slotEffSpec.Inputs != null && slotEffSpec.Inputs.Count > 0) || (slotEffSpec.Outputs != null && slotEffSpec.Outputs.Count > 0));
                        var slotProxy = slot.ToProxyEntry(cap);
                        string sBasis = sFlowCapable ? WorkbenchCalculator.ResolveEffectiveAutoDutyBasis(slotProxy, slotEffSpec) : null;
                        string sTargetMat = sFlowCapable ? WorkbenchCalculator.ResolveEffectiveAutoDutyMaterialId(slotProxy, sBasis, slotEffSpec) : null;

                        Action<Action<BuildingEntry>, Action<BuildingRecipeSlot>> mutateSlot = (onPrimary, onExtra) =>
                        {
                            if (capSlotIdx == 0) onPrimary(cap);
                            else if (cap.ExtraRecipes != null && capSlotIdx - 1 >= 0 && capSlotIdx - 1 < cap.ExtraRecipes.Count)
                                onExtra(cap.ExtraRecipes[capSlotIdx - 1]);
                            store.Save();
                            RefreshAll();
                        };

                        var sRow1 = CreateFlowRow($"Slot_{capSlotIdx}_R1");
                        string slotPctHint = slotRt != null
                            ? (rtDetail != null && rtDetail.Overloaded
                                ? $" <color=#F87171>{FormatDutyPct(slotRt.RawDemandPct)}%→{FormatDutyPct(slotRt.EffectiveDutyPct)}%</color>"
                                : $" <color=#38BDF8>{FormatDutyPct(slotRt.EffectiveDutyPct)}%</color>")
                            : "";
                        sRow1.AddChild(new PLabel($"SLbl_{capSlotIdx}")
                        {
                            Text = $"<color=#CBD5E1><b>#{capSlotIdx + 1}</b></color>{slotPctHint}",
                            TextStyle = PUITuning.Fonts.TextLightStyle
                        });
                        if (hasSwap)
                        {
                            AddTwoTierRecipeSelectorButtons(
                                sRow1,
                                catalog,
                                siblings,
                                slot.BuildingId,
                                moduleSuppliedIds,
                                timeUnit,
                                spec?.MachineName ?? spec?.Name ?? cap.BuildingId,
                                nextBldId => mutateSlot(
                                    p =>
                                    {
                                        p.BuildingId = nextBldId;
                                        p.EnabledStages = null;
                                        p.SelectedFuelId = null;
                                        if (bldMap.TryGetValue(nextBldId, out var ns))
                                        {
                                            string nb = WorkbenchCalculator.ResolveEffectiveAutoDutyBasis(p, ns);
                                            p.AutoDutyBasis = nb;
                                            p.AutoDutyMaterialId = WorkbenchCalculator.ResolveEffectiveAutoDutyMaterialId(p, nb, ns);
                                        }
                                    },
                                    ex =>
                                    {
                                        ex.BuildingId = nextBldId;
                                        ex.EnabledStages = null;
                                        ex.SelectedFuelId = null;
                                        if (bldMap.TryGetValue(nextBldId, out var ns))
                                        {
                                            var tmp = new BuildingEntry { BuildingId = nextBldId, AutoDutyBasis = ex.AutoDutyBasis, AutoDutyMaterialId = ex.AutoDutyMaterialId };
                                            string nb = WorkbenchCalculator.ResolveEffectiveAutoDutyBasis(tmp, ns);
                                            ex.AutoDutyBasis = nb;
                                            ex.AutoDutyMaterialId = WorkbenchCalculator.ResolveEffectiveAutoDutyMaterialId(tmp, nb, ns);
                                        }
                                    }),
                                onAddExtraRecipe: null,
                                keyPrefix: $"S{capSlotIdx}_");
                        }
                        sRow1.AddChild(MakeTinyBtn($"SDel_{capSlotIdx}", "×", () =>
                        {
                            RecipeGroupingHelper.RemoveSlot(cap, capSlotIdx);
                            store.Save();
                            RefreshAll();
                        }, true));
                        card.AddChild(sRow1);

                        bool slotUnlimited = WorkbenchCalculator.IsUnlimitedPhaseChange(slotEffSpec);
                        double slotMaxDuty = slotUnlimited ? WorkbenchCalculator.MaxUnlimitedPhaseDutyPct : 100.0;
                        var sRow2 = CreateFlowRow($"Slot_{capSlotIdx}_R2");
                        sRow2.AddChild(MakeTinyBtn($"SDown_{capSlotIdx}", "-10%", () => mutateSlot(
                            p => { p.AutoDutyFromFlow = false; p.UptimePercent = Math.Max(0, p.UptimePercent - 10); },
                            ex => { ex.AutoDutyFromFlow = false; ex.UptimePercent = Math.Max(0, ex.UptimePercent - 10); })));
                        sRow2.AddChild(MakeTinyBtn($"SVal_{capSlotIdx}", sAuto ? $"自动({FormatDutyPct(slotRt?.EffectiveDutyPct ?? 0)}%)" : $"{slot.UptimePercent:0.#}%", () =>
                        {
                            string kindLbl = slotUnlimited ? "相变倍率" : "占空比";
                            NumberInputDialog.Show(gameObject, $"设置配方 #{capSlotIdx + 1} {kindLbl} (%)", $"{slotSpec?.Name ?? slot.BuildingId} {kindLbl} (0-{slotMaxDuty:0}%)：", slot.UptimePercent, 0, slotMaxDuty, v => mutateSlot(
                                p => { p.AutoDutyFromFlow = false; p.UptimePercent = v; },
                                ex => { ex.AutoDutyFromFlow = false; ex.UptimePercent = v; }));
                        }));
                        sRow2.AddChild(MakeTinyBtn($"SUp_{capSlotIdx}", "+10%", () => mutateSlot(
                            p => { p.AutoDutyFromFlow = false; p.UptimePercent = Math.Min(slotMaxDuty, p.UptimePercent + 10); },
                            ex => { ex.AutoDutyFromFlow = false; ex.UptimePercent = Math.Min(slotMaxDuty, ex.UptimePercent + 10); })));
                        sRow2.AddChild(MakeTinyBtn($"SAuto_{capSlotIdx}", sAuto ? "切手动" : "切自动", () => mutateSlot(
                            p =>
                            {
                                p.AutoDutyFromFlow = !sAuto;
                                if (p.AutoDutyFromFlow == true && sFlowCapable && string.IsNullOrEmpty(p.AutoDutyBasis))
                                    p.AutoDutyBasis = (slotEffSpec.Inputs != null && slotEffSpec.Inputs.Count > 0) ? "supply" : "demand";
                            },
                            ex =>
                            {
                                ex.AutoDutyFromFlow = !sAuto;
                                if (ex.AutoDutyFromFlow == true && sFlowCapable && string.IsNullOrEmpty(ex.AutoDutyBasis))
                                    ex.AutoDutyBasis = (slotEffSpec.Inputs != null && slotEffSpec.Inputs.Count > 0) ? "supply" : "demand";
                            })));
                        if (sAuto && sFlowCapable && !string.IsNullOrEmpty(sBasis))
                        {
                            bool sHasIns = slotEffSpec.Inputs != null && slotEffSpec.Inputs.Count > 0;
                            bool sHasOuts = slotEffSpec.Outputs != null && slotEffSpec.Outputs.Count > 0;
                            if (sHasIns && sHasOuts)
                            {
                                string bLbl = sBasis == "demand" ? "<color=#4ADE80>按输出</color>" : "<color=#38BDF8>按输入</color>";
                                sRow2.AddChild(MakeTinyBtn($"SBasis_{capSlotIdx}", bLbl, () => mutateSlot(
                                    p => { p.AutoDutyBasis = sBasis == "demand" ? "supply" : "demand"; p.AutoDutyMaterialId = null; },
                                    ex => { ex.AutoDutyBasis = sBasis == "demand" ? "supply" : "demand"; ex.AutoDutyMaterialId = null; })));
                            }
                            var sBasisMats = (sBasis == "demand" ? slotEffSpec.Outputs : slotEffSpec.Inputs)?
                                .Select(io => io.MaterialId).Distinct().ToList() ?? new List<string>();
                            if (sBasisMats.Count > 1)
                            {
                                string mTxt = string.IsNullOrEmpty(sTargetMat)
                                    ? (sBasis == "demand" ? "目标:全 ▼" : "目标:瓶颈 ▼")
                                    : $"目标:{ShortLabel(catalog.GetMaterialName(sTargetMat), 5)} ▼";
                                sRow2.AddChild(MakeTinyBtn($"SMat_{capSlotIdx}", mTxt, () =>
                                {
                                    var choices = new List<SelectChoice>
                                    {
                                        new SelectChoice
                                        {
                                            Value = "",
                                            Label = sBasis == "demand" ? "全部输出（取最大缺口）" : "全部输入（取瓶颈最小）",
                                            Description = sBasis == "demand" ? "按所有产出缺口最大值计算" : "按最短缺原料供给计算"
                                        }
                                    };
                                    foreach (var mId in sBasisMats)
                                    {
                                        string mName = catalog.GetMaterialName(mId);
                                        choices.Add(new SelectChoice { Value = mId, Label = $"仅按「{mName}」", Description = $"按「{mName}」计算本条配方效率" });
                                    }
                                    OptionSelectDialog.Show(gameObject, $"选择配方 #{capSlotIdx + 1} 目标物质", choices, sTargetMat ?? "", ch => mutateSlot(
                                        p => { p.AutoDutyMaterialId = string.IsNullOrEmpty(ch.Value) ? null : ch.Value; },
                                        ex => { ex.AutoDutyMaterialId = string.IsNullOrEmpty(ch.Value) ? null : ch.Value; }));
                                }));
                            }
                        }
                        card.AddChild(sRow2);

                        if (slotSpec?.FuelOptions != null && slotSpec.FuelOptions.Count > 1)
                        {
                            var chosenFuel = WorkbenchCalculator.ResolveSelectedFuelOption(slotSpec, slotProxy);
                            var sfRow = CreateFlowRow($"Slot_{capSlotIdx}_Fuel");
                            sfRow.AddChild(new PLabel($"SFuelLbl_{capSlotIdx}") { Text = "<color=#94A3B8>燃料:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
                            foreach (var fo in slotSpec.FuelOptions)
                            {
                                var capFuel = fo;
                                bool isSel = chosenFuel != null && chosenFuel.MaterialId == capFuel.MaterialId;
                                string flbl = !string.IsNullOrEmpty(capFuel.Label) ? capFuel.Label : catalog.GetMaterialName(capFuel.MaterialId);
                                sfRow.AddChild(MakeTinyBtn($"SF_{capSlotIdx}_{capFuel.MaterialId}", isSel ? $"<color=#F59E0B>[●]{flbl}</color>" : $"<color=#94A3B8>{flbl}</color>", () => mutateSlot(
                                    p => { p.SelectedFuelId = capFuel.MaterialId; },
                                    ex => { ex.SelectedFuelId = capFuel.MaterialId; })));
                            }
                            card.AddChild(sfRow);
                        }

                        if (slotSpec?.Stages != null && slotSpec.Stages.Count > 0)
                        {
                            var activeStg = new HashSet<string>(WorkbenchCalculator.ResolveEnabledStageIds(slotSpec, slotProxy));
                            var stRow = CreateFlowRow($"Slot_{capSlotIdx}_Stg");
                            stRow.AddChild(new PLabel($"SStgLbl_{capSlotIdx}") { Text = "<color=#94A3B8>阶段:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
                            foreach (var st in slotSpec.Stages)
                            {
                                var capStage = st;
                                bool isOn = activeStg.Contains(capStage.Id);
                                string lbl = !string.IsNullOrEmpty(capStage.ShortLabel) ? capStage.ShortLabel : capStage.Name;
                                stRow.AddChild(MakeTinyBtn($"SS_{capSlotIdx}_{capStage.Id}", isOn ? $"<color=#4ADE80>[✓]{lbl}</color>" : $"<color=#94A3B8>[ ]{lbl}</color>", () => mutateSlot(
                                    p => { p.EnabledStages = WorkbenchCalculator.ToggleBuildingStageId(slotSpec, p, capStage.Id); },
                                    ex => { ex.EnabledStages = WorkbenchCalculator.ToggleBuildingStageId(slotSpec, slotProxy, capStage.Id); })));
                            }
                            card.AddChild(stRow);
                        }
                    }

                    var multiFoot = CreateFlowRow("R3_MultiFoot");
                    if (addNextRecipeAction != null)
                        multiFoot.AddChild(MakeTinyBtn("AddNextRec", "<color=#38BDF8>+ 添加同机配方</color>", addNextRecipeAction));
                    if (hasSup)
                    {
                        SupportToolInfo tool = null;
                        catalog.Raw?.SupportTools?.TryGetValue(spec.SupportCategory, out tool);
                        bool stackable = tool != null && tool.Stackable && tool.MaxStacks > 1;
                        int curStacks = Math.Max(1, cap.SupportStacks);
                        string supTxt = !cap.SupportEnabled ? "U60:关 ▼" : (stackable ? $"U60:×{curStacks} ▼" : "U60:开 ▼");
                        multiFoot.AddChild(MakeTinyBtn("SupBtn", supTxt, () =>
                        {
                            var choices = new List<SelectChoice>
                            {
                                new SelectChoice { Value = "0", Label = "关闭 U60 辅助加速", Description = "1.0x 原速运行" }
                            };
                            int maxS = stackable ? tool.MaxStacks : 1;
                            double bonusPer = tool?.SpeedBonusPerUnit ?? 0.5;
                            for (int s = 1; s <= maxS; s++)
                                choices.Add(new SelectChoice
                                {
                                    Value = s.ToString(),
                                    Label = stackable ? $"开启 {tool.Name} ×{s} 层" : $"开启 {tool?.Name ?? "U60辅助"}",
                                    Description = $"生产与消耗速率 ×{1.0 + bonusPer * s:0.##} (+{bonusPer * s * 100:0}%)"
                                });
                            OptionSelectDialog.Show(gameObject, "选择 U60 辅助加速配置", choices, cap.SupportEnabled ? curStacks.ToString() : "0", ch =>
                            {
                                int v = int.Parse(ch.Value);
                                cap.SupportEnabled = v > 0;
                                cap.SupportStacks = Math.Max(1, v);
                                store.Save();
                                RefreshAll();
                            });
                        }));
                    }
                    card.AddChild(multiFoot);
                    card.AddTo(_leftContainer);
                    continue;
                }

                // Row 2: Duty controls (auto-wraps by realized pixel width)
                var r2 = CreateFlowRow("R2");
                var effSpec = WorkbenchCalculator.ResolveEffectiveRecipe(spec, cap);
                bool isAuto = cap.AutoDutyFromFlow ?? false;
                bool isFlowAutoCapable = effSpec != null && effSpec.LogisticsSpec == null &&
                    ((effSpec.Inputs != null && effSpec.Inputs.Count > 0) || (effSpec.Outputs != null && effSpec.Outputs.Count > 0));
                string effBasis = isFlowAutoCapable ? WorkbenchCalculator.ResolveEffectiveAutoDutyBasis(cap, effSpec) : null;
                string effTargetMat = isFlowAutoCapable ? WorkbenchCalculator.ResolveEffectiveAutoDutyMaterialId(cap, effBasis, effSpec) : null;
                if (isUnlimitedPhase)
                {
                    r2.AddChild(new PLabel("DutyLbl") { Text = "<color=#94A3B8>相变:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
                    r2.AddChild(MakeTinyBtn("AutoBtn", isAuto ? "<color=#38BDF8>自动跟随流量</color>" : "切自动直算", () =>
                    {
                        cap.AutoDutyFromFlow = !isAuto;
                        if (cap.AutoDutyFromFlow == true && string.IsNullOrEmpty(cap.AutoDutyBasis))
                            cap.AutoDutyBasis = (effSpec?.Inputs != null && effSpec.Inputs.Count > 0) ? "supply" : "demand";
                        store.Save();
                        RefreshAll();
                    }));
                    if (!isAuto)
                    {
                        r2.AddChild(MakeTinyBtn("DutyVal", $"定额:{cap.UptimePercent:0}%", () =>
                        {
                            NumberInputDialog.Show(gameObject, "设置相变定额倍率 (%)", $"{title} 基准倍率 (0-10000%)：", cap.UptimePercent, 0, 10000, v =>
                            {
                                cap.AutoDutyFromFlow = false;
                                cap.UptimePercent = v;
                                store.Save();
                                RefreshAll();
                            });
                        }));
                    }
                }
                else
                {
                    r2.AddChild(new PLabel("DutyLbl") { Text = "<color=#94A3B8>占空:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
                    r2.AddChild(MakeTinyBtn("DutyDown", "-10%", () => { cap.AutoDutyFromFlow = false; cap.UptimePercent = Math.Max(0, cap.UptimePercent - 10); store.Save(); RefreshAll(); }));
                    r2.AddChild(MakeTinyBtn("DutyVal", isAuto ? "自动" : $"{cap.UptimePercent:0}%", () =>
                    {
                        NumberInputDialog.Show(gameObject, "设置占空比 (%)", $"{title} 占空比 (0-100%)：", cap.UptimePercent, 0, 100, v =>
                        {
                            cap.AutoDutyFromFlow = false;
                            cap.UptimePercent = v;
                            store.Save();
                            RefreshAll();
                        });
                    }));
                    r2.AddChild(MakeTinyBtn("DutyUp", "+10%", () => { cap.AutoDutyFromFlow = false; cap.UptimePercent = Math.Min(100, cap.UptimePercent + 10); store.Save(); RefreshAll(); }));
                    r2.AddChild(MakeTinyBtn("AutoBtn", isAuto ? "切手动" : "切自动", () =>
                    {
                        cap.AutoDutyFromFlow = !isAuto;
                        if (cap.AutoDutyFromFlow == true && isFlowAutoCapable && string.IsNullOrEmpty(cap.AutoDutyBasis))
                            cap.AutoDutyBasis = (effSpec.Inputs != null && effSpec.Inputs.Count > 0) ? "supply" : "demand";
                        store.Save();
                        RefreshAll();
                    }));
                }
                if (isAuto && isFlowAutoCapable && !string.IsNullOrEmpty(effBasis))
                {
                    bool hasIns = effSpec.Inputs != null && effSpec.Inputs.Count > 0;
                    bool hasOuts = effSpec.Outputs != null && effSpec.Outputs.Count > 0;
                    if (hasIns && hasOuts)
                    {
                        string basisLabel = effBasis == "demand" ? "<color=#4ADE80>按输出满足</color>" : "<color=#38BDF8>按输入消化</color>";
                        r2.AddChild(MakeTinyBtn("AutoBasisBtn", basisLabel, () =>
                        {
                            cap.AutoDutyBasis = effBasis == "demand" ? "supply" : "demand";
                            cap.AutoDutyMaterialId = null;
                            store.Save();
                            RefreshAll();
                        }));
                    }
                    var basisMats = (effBasis == "demand" ? effSpec.Outputs : effSpec.Inputs)?
                        .Select(io => io.MaterialId).Distinct().ToList() ?? new List<string>();
                    if (basisMats.Count > 1)
                    {
                        string matBtnTxt = string.IsNullOrEmpty(effTargetMat)
                            ? (effBasis == "demand" ? "物质:全部(最大) ▼" : "物质:全部(瓶颈) ▼")
                            : $"物质:{ShortLabel(catalog.GetMaterialName(effTargetMat), 6)} ▼";
                        r2.AddChild(MakeTinyBtn("AutoMatBtn", matBtnTxt, () =>
                        {
                            var choices = new List<SelectChoice>
                            {
                                new SelectChoice
                                {
                                    Value = "",
                                    Label = effBasis == "demand" ? "全部输出（取最大缺口）" : "全部输入（取瓶颈最小）",
                                    Description = effBasis == "demand" ? "满足该设备所有在模块内被消耗的产出需求" : "按模块内最短缺的原料供给决定消化效率"
                                }
                            };
                            foreach (var mId in basisMats)
                            {
                                string mName = catalog.GetMaterialName(mId);
                                choices.Add(new SelectChoice
                                {
                                    Value = mId,
                                    Label = $"仅按「{mName}」",
                                    Description = effBasis == "demand" ? $"按模块内对「{mName}」的消耗缺口计算效率" : $"按模块内「{mName}」的可用供给计算效率"
                                });
                            }
                            OptionSelectDialog.Show(gameObject, $"选择「{spec.Name}」自动效率目标物质", choices, effTargetMat ?? "", ch =>
                            {
                                cap.AutoDutyMaterialId = string.IsNullOrEmpty(ch.Value) ? null : ch.Value;
                                store.Save();
                                RefreshAll();
                            });
                        }));
                    }
                }
                card.AddChild(r2);

                // Row 2F: Independent fuel selector (e.g. Mk II Asteroid Auger Drill: petroleum / biodiesel / ethanol)
                if (spec?.FuelOptions != null && spec.FuelOptions.Count > 1)
                {
                    var chosenFuel = WorkbenchCalculator.ResolveSelectedFuelOption(spec, cap);
                    var fRow = CreateFlowRow("R2F_Fuel");
                    fRow.AddChild(new PLabel("FuelLbl") { Text = "<color=#94A3B8>燃料:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
                    foreach (var fo in spec.FuelOptions)
                    {
                        var capFuel = fo;
                        bool isSelected = chosenFuel != null && chosenFuel.MaterialId == capFuel.MaterialId;
                        string flbl = !string.IsNullOrEmpty(capFuel.Label) ? capFuel.Label : catalog.GetMaterialName(capFuel.MaterialId);
                        string fTxt = isSelected ? $"<color=#F59E0B>[●]{flbl}</color>" : $"<color=#94A3B8>{flbl}</color>";
                        fRow.AddChild(MakeTinyBtn($"Fuel_{capFuel.MaterialId}", fTxt, () =>
                        {
                            cap.SelectedFuelId = capFuel.MaterialId;
                            store.Save();
                            RefreshAll();
                        }));
                    }
                    card.AddChild(fRow);
                }

                // Row 2B: Multi-stage toggles (e.g. Staged Raw Gas Refinery Stage 3 Nitric Acid toggle, optional filter stages)
                if (spec?.Stages != null && spec.Stages.Count > 0)
                {
                    var activeStageIds = new HashSet<string>(WorkbenchCalculator.ResolveEnabledStageIds(spec, cap));
                    var stRow = CreateFlowRow("R2B_Stages");
                    stRow.AddChild(new PLabel("StgLbl") { Text = "<color=#94A3B8>阶段:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
                    foreach (var st in spec.Stages)
                    {
                        var capStage = st;
                        bool isOn = activeStageIds.Contains(capStage.Id);
                        string lbl = !string.IsNullOrEmpty(capStage.ShortLabel) ? capStage.ShortLabel : capStage.Name;
                        string btnTxt = isOn ? $"<color=#4ADE80>[✓]{lbl}</color>" : $"<color=#94A3B8>[ ]{lbl}</color>";
                        stRow.AddChild(MakeTinyBtn($"Stg_{capStage.Id}", btnTxt, () =>
                        {
                            cap.EnabledStages = WorkbenchCalculator.ToggleBuildingStageId(spec, cap, capStage.Id);
                            store.Save();
                            RefreshAll();
                        }));
                    }
                    card.AddChild(stRow);
                }

                // Row 2C: Read-only stochastic loot table summary for random mining buildings
                if (spec != null && WorkbenchCalculator.IsStochasticBuilding(spec))
                {
                    double effDutyFrac = (rtDetail != null ? rtDetail.EffectiveDutyPct : cap.UptimePercent) / 100.0;
                    double stFlowScale = cap.Count * effDutyFrac * WorkbenchCalculator.GetSupportMultiplier(catalog, bldMap, cap);
                    AddStochasticCardSummary(card, catalog, spec, store.Document.StochasticYieldMode, timeUnit, stFlowScale, isAuto && effBasis == "demand");
                }

                // Row 3: Two-tier recipe selector (+ multi-recipe button) + U60 Support
                if (hasSwap || hasSup)
                {
                    var r3 = CreateFlowRow("R3_Cfg");
                    r3.AddChild(new PLabel("CfgLbl") { Text = "<color=#94A3B8>配置:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
                    if (hasSwap)
                    {
                        AddTwoTierRecipeSelectorButtons(
                            r3,
                            catalog,
                            siblings,
                            cap.BuildingId,
                            moduleSuppliedIds,
                            timeUnit,
                            spec.MachineName ?? spec.Name,
                            nextBldId =>
                            {
                                cap.BuildingId = nextBldId;
                                cap.EnabledStages = null;
                                cap.SelectedFuelId = null;
                                if (bldMap.TryGetValue(nextBldId, out var nextSpec))
                                {
                                    string nextBasis = WorkbenchCalculator.ResolveEffectiveAutoDutyBasis(cap, nextSpec);
                                    cap.AutoDutyBasis = nextBasis;
                                    cap.AutoDutyMaterialId = WorkbenchCalculator.ResolveEffectiveAutoDutyMaterialId(cap, nextBasis, nextSpec);
                                }
                                store.Save();
                                RefreshAll();
                            },
                            onAddExtraRecipe: addNextRecipeAction);
                    }
                    if (hasSup)
                    {
                        SupportToolInfo tool = null;
                        catalog.Raw?.SupportTools?.TryGetValue(spec.SupportCategory, out tool);
                        bool stackable = tool != null && tool.Stackable && tool.MaxStacks > 1;
                        int curStacks = Math.Max(1, cap.SupportStacks);
                        string supTxt = !cap.SupportEnabled ? "U60:关 ▼" : (stackable ? $"U60:×{curStacks} ▼" : "U60:开 ▼");
                        r3.AddChild(MakeTinyBtn("SupBtn", supTxt, () =>
                        {
                            var choices = new List<SelectChoice>
                            {
                                new SelectChoice { Value = "0", Label = "关闭 U60 辅助加速", Description = "1.0x 原速运行" }
                            };
                            int maxS = stackable ? tool.MaxStacks : 1;
                            double bonusPer = tool?.SpeedBonusPerUnit ?? 0.5;
                            for (int s = 1; s <= maxS; s++)
                            {
                                choices.Add(new SelectChoice
                                {
                                    Value = s.ToString(),
                                    Label = stackable ? $"开启 {tool.Name} ×{s} 层" : $"开启 {tool?.Name ?? "U60辅助"}",
                                    Description = $"生产与消耗速率 ×{1.0 + bonusPer * s:0.##} (+{bonusPer * s * 100:0}%)"
                                });
                            }
                            string curVal = cap.SupportEnabled ? curStacks.ToString() : "0";
                            OptionSelectDialog.Show(gameObject, "选择 U60 辅助加速配置", choices, curVal, ch =>
                            {
                                int v = int.Parse(ch.Value);
                                cap.SupportEnabled = v > 0;
                                cap.SupportStacks = Math.Max(1, v);
                                store.Save();
                                RefreshAll();
                            });
                        }));
                    }
                    card.AddChild(r3);
                }
                card.AddTo(_leftContainer);
            }

            // --- Section 2: Critters ---
            AddSectionHeader(_leftContainer, $"小动物 ({mod.Critters.Count})", "+ 添加小动物", () =>
            {
                var opts = BuildCritterPickerOptions(catalog, dlcs);
                EntityPickerDialog.Show(gameObject, "添加小动物到模块", opts, opt =>
                {
                    if (catalog.Critters.TryGetValue(opt.Id, out var spec))
                    {
                        string matchedDietId = !string.IsNullOrEmpty(opt.MatchedDietId) &&
                            spec.Diets.Any(d => d.Id == opt.MatchedDietId)
                            ? opt.MatchedDietId
                            : (spec.Diets.FirstOrDefault()?.Id ?? "");
                        mod.Critters.Add(new ModuleCritterItem
                        {
                            Uid = $"uc-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{Guid.NewGuid().ToString("N").Substring(0, 4)}",
                            CritterId = spec.Id,
                            DietId = matchedDietId,
                            Count = 8,
                            TameHappy = true,
                            AquaticGroomed = true,
                            EggMode = "hatch_meat",
                            SeaquineMilkMode = spec.Id == "seaquine" ? "sustain_milk" : null
                        });
                        store.Save();
                        RefreshAll();
                    }
                }, "+ 添加", BuildCritterHabitatFilters(), BuildCritterExtraFilters(), "特性");
            });

            foreach (var item in mod.Critters.ToList())
                AddCritterCard(_leftContainer, catalog, mod, item, dlcs, () => { mod.Critters.Remove(item); store.Save(); RefreshAll(); });

            // --- Section 3: Plants ---
            AddSectionHeader(_leftContainer, $"植物 ({mod.Plants.Count})", "+ 添加植物", () =>
            {
                var opts = BuildPlantPickerOptions(catalog, dlcs);
                EntityPickerDialog.Show(gameObject, "添加植物到模块", opts, opt =>
                {
                    catalog.Plants.TryGetValue(opt.Id, out var spec);
                    mod.Plants.Add(new ModulePlantItem
                    {
                        Uid = $"up-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{Guid.NewGuid().ToString("N").Substring(0, 4)}",
                        PlantId = opt.Id,
                        Count = 10,
                        Wild = spec != null && spec.WildOnly,
                        FlowerPot = false,
                        FarmerTouch = false
                    });
                    store.Save();
                    RefreshAll();
                }, "+ 添加", BuildPlantModeFilters(), BuildPlantExtraFilters(), "特性");
            });

            foreach (var item in mod.Plants.ToList())
                AddPlantCard(_leftContainer, catalog, item, () => { mod.Plants.Remove(item); store.Save(); RefreshAll(); });

            // --- Section 4: Geysers ---
            var visibleGeysers = mod.Geysers
                .Where(g => WorkbenchCalculator.IsGeyserVisibleForSave(g, currentSaveId))
                .ToList();

            AddSectionHeader(_leftContainer, $"间歇泉与火山 ({visibleGeysers.Count})", "+ 添加间歇泉", () =>
            {
                var opts = BuildGeyserPickerOptions(catalog, dlcs);
                // Also prepend user's analyzed geysers from Geyser Calculator tab (parity with web user: choices)
                var userGeysers = (store.Document.Geysers ?? new List<GeyserInstance>())
                    .Where(g => WorkbenchCalculator.IsGeyserVisibleForSave(g, currentSaveId))
                    .ToList();
                foreach (var ug in userGeysers)
                {
                    catalog.AllGeysers.TryGetValue(ug.GeyserId, out var uSpec);
                    opts.Insert(0, new PickerOption
                    {
                        Id = $"user:{ug.InstanceId}",
                        Title = $"[专页已配] {(string.IsNullOrWhiteSpace(ug.CustomLabel) ? (uSpec?.Name ?? ug.GeyserId) : ug.CustomLabel)}",
                        Subtitle = $"{ug.EruptionRateGs:0.#} g/s · 调谐×{ug.GeotunerCount ?? 0} · 直接克隆实测参数",
                        Category = uSpec?.Category ?? "water",
                        Dlc = uSpec?.Dlc ?? "base",
                        SearchText = $"{ug.CustomLabel} {uSpec?.Name} {uSpec?.EnName} 专页"
                    });
                }
                EntityPickerDialog.Show(gameObject, "添加间歇泉/火山到模块", opts, opt =>
                {
                    if (opt.Id.StartsWith("user:"))
                    {
                        string uid = opt.Id.Substring(5);
                        var srcG = userGeysers.FirstOrDefault(x => x.InstanceId == uid);
                        if (srcG != null)
                        {
                            var copy = Newtonsoft.Json.JsonConvert.DeserializeObject<GeyserInstance>(Newtonsoft.Json.JsonConvert.SerializeObject(srcG));
                            copy.InstanceId = $"ug-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{Guid.NewGuid().ToString("N").Substring(0, 4)}";
                            mod.Geysers.Add(copy);
                        }
                    }
                    else
                    {
                        mod.Geysers.Add(catalog.CreateDefaultGeyserInstance(opt.Id));
                    }
                    store.Save();
                    RefreshAll();
                }, "+ 添加", BuildGeyserCategoryFilters(), BuildGeyserExtraFilters(), "特性");
            });

            foreach (var item in visibleGeysers)
                AddGeyserCard(_leftContainer, catalog, item, () => { mod.Geysers.Remove(item); store.Save(); RefreshAll(); });

            // --- Right Panel ---
            RenderWorkbenchAnalysisPanel(catalog, mod, analysis, dlcs, timeUnit);
        }

        private void AddTwoTierRecipeSelectorButtons(
            PPanel row,
            CatalogRepository catalog,
            List<BuildingRecipe> siblings,
            string currentBuildingId,
            HashSet<string> availableInputIds,
            string timeUnit,
            string machineDisplayName,
            Action<string> onSelectBuildingId,
            System.Action onAddExtraRecipe = null,
            string keyPrefix = "")
        {
            if (row == null || siblings == null || siblings.Count <= 1) return;
            var clusters = RecipeGroupingHelper.BuildOutputClusters(catalog, siblings, availableInputIds, timeUnit);
            var (activeCluster, activeRoute) = RecipeGroupingHelper.ResolveClusterForBuilding(clusters, currentBuildingId);
            if (activeCluster == null) return;

            bool isFoodSelector = activeRoute?.Building?.FoodSpec != null;
            bool hideRedundantTier1 = clusters.Count == 1 && activeCluster.IsMerged;

            if (!hideRedundantTier1)
            {
                string tier1Txt = activeCluster.IsMerged
                    ? $"产物:{ShortLabel(activeCluster.OutputLabel, 8)} ▼"
                    : $"配方:{ShortLabel(activeCluster.OutputLabel, 8)} ▼";

                row.AddChild(MakeTinyBtn($"{keyPrefix}Tier1Rec", tier1Txt, () =>
                {
                    var choices = new List<SelectChoice>();
                    foreach (var c in clusters)
                    {
                        string badge = c.IsMerged ? $" ({c.Routes.Count}种原料)" : "";
                        string supTag = c.HasModuleSuppliedRoute ? " <color=#4ADE80>[模块有原料]</color>" : "";
                        string ratioStr = (!c.IsMerged && c.Routes.Count > 0 && !string.IsNullOrEmpty(c.Routes[0].RatioText))
                            ? $" · {c.Routes[0].RatioText}"
                            : "";
                        choices.Add(new SelectChoice
                        {
                            Value = c.ClusterKey,
                            Label = $"{c.OutputLabel}{badge}{supTag}",
                            Description = $"{c.Subtitle}{ratioStr}",
                            SearchText = c.SearchText,
                            Highlight = c.HasModuleSuppliedRoute
                        });
                    }

                    // Direct raw-material search shortcuts (SearchOnly = true)
                    foreach (var c in clusters)
                    {
                        if (!c.IsMerged) continue;
                        foreach (var r in c.Routes)
                        {
                            string supTag = r.IsModuleSupplied ? " <color=#4ADE80>[模块已有]</color>" : "";
                            string ratioPrefix = !string.IsNullOrEmpty(r.RatioText) ? $"[{r.RatioText}] " : "";
                            choices.Add(new SelectChoice
                            {
                                Value = "__direct__:" + r.BuildingId,
                                Label = $"<color=#38BDF8>[直达]</color> {r.InputLabel} → {c.OutputLabel}{supTag}",
                                Description = $"{ratioPrefix}{r.IoRateSummary} ({r.PowerTag})",
                                SearchText = $"{r.SearchText} {c.OutputLabel}",
                                Highlight = r.IsModuleSupplied,
                                SearchOnly = true
                            });
                        }
                    }

                    OptionSelectDialog.Show(gameObject, $"选择「{machineDisplayName}」产物 / 配方（可搜原料直达）", choices, activeCluster.ClusterKey, ch =>
                    {
                        if (ch.Value.StartsWith("__direct__:", StringComparison.Ordinal))
                        {
                            onSelectBuildingId(ch.Value.Substring("__direct__:".Length));
                            return;
                        }
                        var picked = clusters.FirstOrDefault(x => x.ClusterKey == ch.Value);
                        if (picked == null) return;
                        if (picked.Routes.Any(r => r.BuildingId == currentBuildingId))
                            return;
                        onSelectBuildingId(picked.DefaultBuildingId);
                    });
                }));
            }

            if (activeCluster.IsMerged && activeCluster.Routes.Count >= 2)
            {
                string tier2Prefix = isFoodSelector ? "食物" : "原料";
                string tier2Txt = $"{tier2Prefix}:{ShortLabel(activeRoute?.InputLabel ?? "", 10)} ▼";
                string tier2Title = isFoodSelector
                    ? $"选择喂食食物 ({activeCluster.Routes.Count}种，按树液产出对比)"
                    : $"选择「{activeCluster.OutputLabel}」原料入口 ({activeCluster.Routes.Count}种)";
                row.AddChild(MakeTinyBtn($"{keyPrefix}Tier2In", tier2Txt, () =>
                {
                    var routeChoices = activeCluster.Routes.Select(r =>
                    {
                        string supTag = r.IsModuleSupplied ? " <color=#4ADE80>[模块已有]</color>" : "";
                        string ratioTag = !string.IsNullOrEmpty(r.RatioText) ? $" <color=#FACC15>[{r.RatioText}]</color>" : "";
                        return new SelectChoice
                        {
                            Value = r.BuildingId,
                            Label = $"{r.InputLabel}{supTag}{ratioTag}",
                            Description = $"{r.IoRateSummary} ({r.PowerTag})",
                            SearchText = r.SearchText,
                            Highlight = r.IsModuleSupplied
                        };
                    }).ToList();

                    OptionSelectDialog.Show(gameObject, tier2Title, routeChoices, currentBuildingId, ch =>
                    {
                        onSelectBuildingId(ch.Value);
                    });
                }));
            }

            if (onAddExtraRecipe != null)
            {
                row.AddChild(MakeTinyBtn($"{keyPrefix}AddRec", "<color=#38BDF8>+加配方</color>", onAddExtraRecipe));
            }
        }

        private void PushActiveModuleToColony(CatalogRepository catalog, UserCustomModule mod, WorkbenchAnalysis analysis, string currentSaveId)
        {
            var store = ModEntry.Store;
            var doc = store.Document;
            long ts = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            int bAdded = 0, rAdded = 0, pAdded = 0, gAdded = 0;

            if (doc.Buildings == null) doc.Buildings = new List<BuildingEntry>();
            if (doc.Ranches == null) doc.Ranches = new List<RanchEntry>();
            if (doc.Plants == null) doc.Plants = new List<PlantEntry>();
            if (doc.Geysers == null) doc.Geysers = new List<GeyserInstance>();

            for (int i = 0; i < mod.Buildings.Count; i++)
            {
                var b = mod.Buildings[i];
                analysis.BuildingDetails.TryGetValue(b.InstanceId ?? "", out var detail);
                var primarySlotRt = detail?.SlotDetails?.FirstOrDefault(sd => sd.SlotIndex == 0);
                double primaryDuty = primarySlotRt != null && primarySlotRt.AutoDutyActive
                    ? Math.Round(primarySlotRt.EffectiveDutyPct, primarySlotRt.EffectiveDutyPct < 0.01 ? 3 : primarySlotRt.EffectiveDutyPct < 1 ? 2 : 1)
                    : (detail != null && detail.AutoDutyActive && !RecipeGroupingHelper.HasMultipleRecipeSlots(b)
                        ? Math.Round(detail.EffectiveDutyPct, detail.EffectiveDutyPct < 0.01 ? 3 : detail.EffectiveDutyPct < 1 ? 2 : 1)
                        : b.UptimePercent);

                List<BuildingRecipeSlot> clonedExtras = null;
                if (b.ExtraRecipes != null && b.ExtraRecipes.Count > 0)
                {
                    clonedExtras = new List<BuildingRecipeSlot>();
                    for (int ei = 0; ei < b.ExtraRecipes.Count; ei++)
                    {
                        var ex = b.ExtraRecipes[ei];
                        if (ex == null) continue;
                        var exRt = detail?.SlotDetails?.FirstOrDefault(sd => sd.SlotIndex == ei + 1);
                        double exDuty = exRt != null && exRt.AutoDutyActive
                            ? Math.Round(exRt.EffectiveDutyPct, exRt.EffectiveDutyPct < 0.01 ? 3 : exRt.EffectiveDutyPct < 1 ? 2 : 1)
                            : ex.UptimePercent;
                        clonedExtras.Add(new BuildingRecipeSlot
                        {
                            BuildingId = ex.BuildingId,
                            UptimePercent = exDuty,
                            AutoDutyFromFlow = false,
                            EnabledStages = ex.EnabledStages != null ? new List<string>(ex.EnabledStages) : null,
                            SelectedFuelId = ex.SelectedFuelId
                        });
                    }
                }

                doc.Buildings.Add(new BuildingEntry
                {
                    InstanceId = $"imp-b-{ts}-{i}",
                    BuildingId = b.BuildingId,
                    Count = b.Count,
                    UptimePercent = primaryDuty,
                    EnabledStages = b.EnabledStages != null ? new List<string>(b.EnabledStages) : null,
                    SelectedFuelId = b.SelectedFuelId,
                    SupportEnabled = b.SupportEnabled,
                    SupportStacks = b.SupportStacks,
                    ExtraRecipes = clonedExtras
                });
                bAdded++;
            }

            for (int i = 0; i < mod.Critters.Count; i++)
            {
                var c = mod.Critters[i];
                doc.Ranches.Add(new RanchEntry
                {
                    InstanceId = $"imp-r-{ts}-{i}",
                    CritterId = c.CritterId,
                    DietId = c.DietId,
                    Count = c.Count,
                    TameHappy = c.TameHappy,
                    AquaticGroomed = c.AquaticGroomed,
                    PlantMode = "domestic",
                    EggMode = c.EggMode ?? "hatch_meat",
                    IncubationBoost = c.IncubationBoost,
                    SeaquineMilkMode = c.SeaquineMilkMode,
                    HappinessBonus = c.HappinessBonus,
                    ProcessingOptions = c.ProcessingOptions != null ? new Dictionary<string, string>(c.ProcessingOptions) : null
                });
                rAdded++;
            }

            for (int i = 0; i < mod.Plants.Count; i++)
            {
                var p = mod.Plants[i];
                doc.Plants.Add(new PlantEntry
                {
                    InstanceId = $"imp-p-{ts}-{i}",
                    PlantId = p.PlantId,
                    Count = p.Count,
                    Wild = p.Wild,
                    FlowerPot = p.FlowerPot,
                    CritterBoost = p.CritterBoost,
                    FarmerTouch = p.FarmerTouch
                });
                pAdded++;
            }

            foreach (var g in mod.Geysers.Where(x => WorkbenchCalculator.IsGeyserVisibleForSave(x, currentSaveId)))
            {
                doc.Geysers.Add(new GeyserInstance
                {
                    InstanceId = $"imp-g-{ts}-{gAdded}",
                    GeyserId = g.GeyserId,
                    CustomLabel = g.CustomLabel,
                    Count = g.Count,
                    EruptionRateGs = g.EruptionRateGs,
                    EruptionDurationSec = g.EruptionDurationSec,
                    EruptionPeriodSec = g.EruptionPeriodSec,
                    ActiveCycles = g.ActiveCycles,
                    TotalPeriodCycles = g.TotalPeriodCycles,
                    GeotunerCount = g.GeotunerCount,
                    FissureStageMode = g.FissureStageMode,
                    DrillOutputKgPerCycle = g.DrillOutputKgPerCycle,
                    DrillInputKgPerCycle = g.DrillInputKgPerCycle,
                    SourceSaveId = g.SourceSaveId
                });
                gAdded++;
            }

            if (rAdded > 0 || pAdded > 0) doc.IncludeRanchesInLoop = true;
            if (gAdded > 0) doc.IncludeGeysersInLoop = true;

            store.Save();
            SetStatus($"已将模块「{mod.Name}」推入全殖民地闭环（建筑+{bAdded}、牧场+{rAdded}、作物+{pAdded}、泉+{gAdded}）。");
        }

        private void RenderWorkbenchAnalysisPanel(CatalogRepository catalog, UserCustomModule mod, WorkbenchAnalysis analysis, List<string> dlcs, string timeUnit)
        {
            var store = ModEntry.Store;
            string netPowerColor = analysis.NetPowerW >= 0 ? "#4ADE80" : "#F87171";
            string netPowerSign = analysis.NetPowerW >= 0 ? "+" : "";
            string heatColor = analysis.NetHeatKdtu > 0 ? "#FB923C" : "#38BDF8";

            // Food conversion inside module
            double modFoodKcal = analysis.CritterSummary.MeatKgPerCycle * 2000.0
                + analysis.CritterSummary.PacuFilletKgPerCycle * 1600.0
                + analysis.CritterSummary.ShellfishMeatKgPerCycle * 1600.0
                + analysis.CritterSummary.PrehistoricPacuFilletKgPerCycle * (4.0 * 2800.0 / 6.0)
                + (analysis.AllRows.FirstOrDefault(x => x.MaterialId == "omelette")?.Produced ?? 0) * 2800.0
                + (analysis.AllRows.FirstOrDefault(x => x.MaterialId == "raw_egg")?.Produced ?? 0) * 1600.0
                + analysis.CritterSummary.ToughMeatKgPerCycle * (3.2 * 5000.0 / 6.0)
                + analysis.CritterSummary.SquidMeatKgPerCycle * 800.0;
            foreach (var row in analysis.NetOutputs)
                if (catalog.AllMaterials.TryGetValue(row.MaterialId, out var mat) && mat.UnitType == "kcal")
                    modFoodKcal += row.Net;

            // High-visibility 2x2 KPI Hero Grid
            PlannerUiKit.AddKpiRow(_rightContainer, "WbKpiRow1", new[]
            {
                new KpiTileData
                {
                    Label = "模块净电力",
                    Value = $"{netPowerSign}{analysis.NetPowerW:0.#} W",
                    ValueColor = netPowerColor,
                    Subtext = $"发电 {analysis.PowerProducedW:0.#}W / 均耗 {analysis.PowerConsumedW:0.#}W (谷{analysis.PowerConsumedMinW:0.#}/峰{analysis.PowerConsumedPeakW:0.#})",
                    BgOverride = analysis.NetPowerW < -1 ? PlannerUiKit.BgAlertCard : PlannerUiKit.BgKpiTile
                },
                new KpiTileData
                {
                    Label = "推荐电线与热力",
                    Value = analysis.WireTier.Label,
                    ValueColor = "#FACC15",
                    Subtext = $"净热 <color={heatColor}>{(analysis.NetHeatKdtu >= 0 ? "+" : "")}{analysis.NetHeatKdtu:0.##} kDTU/s</color>" +
                              (analysis.PotentialTurbineW > 1 ? $" · 汽轮~{analysis.PotentialTurbineW:0}W" : "") +
                              (analysis.CoolingAnalysis != null && analysis.CoolingAnalysis.TotalHeatKdtu > 1
                                  ? $" · <color=#FB923C>出料降温 {analysis.CoolingAnalysis.TotalHeatKdtu:0} kDTU/s({analysis.CoolingAnalysis.RecommendedTurbines}台)</color>"
                                  : "") +
                              (analysis.WireTier.NeedTransformerHint ? " · 建议变压器" : "")
                }
            });

            var kpiRow2 = new List<KpiTileData>();
            if (modFoodKcal > 10 || analysis.CritterSummary.TotalCritters > 0)
            {
                kpiRow2.Add(new KpiTileData
                {
                    Label = "食物产能与养殖空间",
                    Value = modFoodKcal > 10
                        ? $"{Math.Round(modFoodKcal):N0} kcal/c (养 {modFoodKcal / 1000.0:0.0} 人)"
                        : $"{analysis.CritterSummary.TotalCritters:0.#} 只小动物",
                    ValueColor = "#4ADE80",
                    Subtext = analysis.CritterSummary.TotalCritters > 0
                        ? $"养殖 {analysis.CritterSummary.TotalCritters:0.#} 只 · 需 {analysis.CritterSummary.TotalTilesNeeded:0} 格（约 {analysis.CritterSummary.TotalStables96} 间 96 格畜舍）"
                        : "模块农作物/食品直出热值",
                    BgOverride = PlannerUiKit.BgSuccessCard
                });
            }
            kpiRow2.Add(new KpiTileData
            {
                Label = "物质闭环与物流状态",
                Value = analysis.NetInputs.Count == 0
                    ? $"全自给闭环 · 净产出 {analysis.NetOutputs.Count} 项"
                    : $"需外部供给 {analysis.NetInputs.Count} 项 · 净产 {analysis.NetOutputs.Count} 项",
                ValueColor = analysis.NetInputs.Count == 0 ? "#4ADE80" : "#FCA5A5",
                Subtext = analysis.MissingExtraAvgW > 1
                    ? $"<color=#FB923C>缺失物流预估：均 +{analysis.MissingExtraAvgW:0}W / 峰 +{analysis.MissingExtraPeakW:0}W</color>"
                    : (analysis.InternalFlows.Count > 0 ? $"内部闭环互供 {analysis.InternalFlows.Count} 种物质" : "物流运力正常 / 无额外缺口"),
                BgOverride = analysis.MissingExtraAvgW > 1 ? PlannerUiKit.BgWarnCard : PlannerUiKit.BgKpiTile
            });
            PlannerUiKit.AddKpiRow(_rightContainer, "WbKpiRow2", kpiRow2);

            // Food Processing Chain Panel (parity with FoodProcessingPanel.tsx)
            var wbAvailMats = analysis.AllRows.Where(r => r.Produced > 0).ToDictionary(r => r.MaterialId, r => r.Produced);
            AddFoodProcessingCard(
                _rightContainer, catalog, dlcs, wbAvailMats,
                _wbFoodRecipeId,
                (plantId, count, wild) =>
                {
                    if (!catalog.Plants.TryGetValue(plantId, out var pSpec)) return;
                    var ex = mod.Plants.FirstOrDefault(p => p.PlantId == plantId && p.Wild == wild);
                    if (ex != null) ex.Count += count;
                    else mod.Plants.Add(new ModulePlantItem { Uid = $"up-food-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}", PlantId = plantId, Count = count, Wild = wild });
                    store.Save();
                    SetStatus($"已为料理配料补种「{pSpec.Name}」×{count} 株。");
                    RefreshAll();
                });

            // Net Inputs with inline "+自动补齐" button (highlighted tint when deficits exist)
            var inCard = PlannerUiKit.CreateCard("NetInputsCard", analysis.NetInputs.Count > 0 ? PlannerUiKit.BgAlertCard : PlannerUiKit.BgSuccessCard);
            inCard.AddChild(PlannerUiKit.MakeLeftLabel("Title",
                analysis.NetInputs.Count > 0
                    ? $"<b><color=#FCA5A5>净输入 / 需外部供给 ({analysis.NetInputs.Count})</color></b>"
                    : "<b><color=#4ADE80>净输入 / 需外部供给 (0 · 全自给)</color></b>"));
            if (analysis.NetInputs.Count == 0)
            {
                inCard.AddChild(PlannerUiKit.MakeLeftLabel("None", "<color=#CBD5E1>无外部输入需求（全自给闭环）</color>"));
            }
            else
            {
                foreach (var row in analysis.NetInputs)
                {
                    var capRow = row;
                    string dualHint = RateFormatter.FormatFoodDualHint(catalog, capRow.MaterialId, capRow.Net, timeUnit, analysis.SapTreeFoodConsumptions);
                    string dualTag = !string.IsNullOrEmpty(dualHint) ? $" <color=#94A3B8>({dualHint})</color>" : "";
                    var line = CreateHRow($"In_{capRow.MaterialId}");
                    line.AddChild(PlannerUiKit.MakeLeftLabel(
                        "Lbl",
                        $"<color=#F87171>▼</color> {catalog.GetMaterialName(capRow.MaterialId)}：<b><color=#FCA5A5>{RateFormatter.FormatRate(catalog, capRow.Net, capRow.MaterialId, timeUnit, true)}</color></b>{dualTag}"));
                    line.AddChild(MakeTinyBtn("AutoFill", "+自动补齐", () =>
                    {
                        double deficit = Math.Abs(capRow.Net);
                        var res = ReverseBalancer.Solve(catalog, capRow.MaterialId, deficit, dlcs, maxDepth: 1, roundUp: true);
                        if (res.AggregatedUnits.Count == 0)
                        {
                            SetStatus($"「{catalog.GetMaterialName(capRow.MaterialId)}」没有可用的建筑/动植物产出配方，需由外部或间歇泉供给。");
                            return;
                        }
                        int added = ReverseBalancer.ApplyToModule(catalog, mod, res, dlcs);
                        store.Save();
                        var u = res.AggregatedUnits[0];
                        SetStatus($"已按赤字自动配齐：{u.Candidate.Label} ×{u.AppliedUnits:0.#}{u.Candidate.UnitLabel}（共添加 {added} 项）。");
                        RefreshAll();
                    }));
                    inCard.AddChild(line);
                }
            }
            inCard.AddTo(_rightContainer);

            // Net Outputs
            var outLines = analysis.NetOutputs.Count == 0
                ? new[] { "<color=#94A3B8>无净对外产出</color>" }
                : analysis.NetOutputs.Select(r =>
                {
                    string tempTag = "";
                    if (r.OutputTempC.HasValue)
                    {
                        double avgT = r.OutputTempC.Value;
                        bool hasRange = r.OutputTempMinC.HasValue && r.OutputTempMaxC.HasValue && (r.OutputTempMaxC.Value - r.OutputTempMinC.Value) >= 1.0;
                        string tVal = hasRange
                            ? $"{r.OutputTempMinC.Value:0.#}~{r.OutputTempMaxC.Value:0.#}°C"
                            : $"{avgT:0.#}°C";
                        string tCol = avgT >= 100.0 ? "#FB923C" : (avgT >= 60.0 ? "#FACC15" : (avgT <= 10.0 ? "#38BDF8" : "#94A3B8"));
                        tempTag = $" <color={tCol}>[{tVal}]</color>";
                    }
                    else
                    {
                        var mat = catalog.AllMaterials.TryGetValue(r.MaterialId, out var mSpec) ? mSpec : null;
                        if (mat == null || string.IsNullOrEmpty(mat.UnitType) || mat.UnitType == "mass")
                            tempTag = " <color=#64748B>[随温]</color>";
                    }
                    string rangeHint = (r.HasStochasticSource && r.MinProduced.HasValue && r.MaxProduced.HasValue &&
                        Math.Abs(r.MaxProduced.Value - r.MinProduced.Value) > 0.001)
                        ? $" <color=#94A3B8>(产区间 {RateFormatter.FormatRate(catalog, r.MinProduced.Value, r.MaterialId, timeUnit)}~{RateFormatter.FormatRate(catalog, r.MaxProduced.Value, r.MaterialId, timeUnit)})</color>"
                        : "";
                    string dualHint = RateFormatter.FormatFoodDualHint(catalog, r.MaterialId, r.Net, timeUnit, analysis.SapTreeFoodConsumptions);
                    string dualTag = !string.IsNullOrEmpty(dualHint) ? $" <color=#94A3B8>({dualHint})</color>" : "";
                    return $"<color=#4ADE80>▲</color> {catalog.GetMaterialName(r.MaterialId)}{tempTag}：<b><color=#86EFAC>{RateFormatter.FormatRate(catalog, r.Net, r.MaterialId, timeUnit, true)}</color></b>{rangeHint}{dualTag}";
                }).ToArray();
            AddInfoCard(_rightContainer, $"净产出 / 对外输出 ({analysis.NetOutputs.Count})", outLines,
                analysis.NetOutputs.Count > 0 ? PlannerUiKit.BgSuccessCard : (Color?)null, "#86EFAC");

            // Experiment 52B Food Consumption Breakdown (kg + kcal -> sap)
            if (analysis.SapTreeFoodConsumptions != null && analysis.SapTreeFoodConsumptions.Count > 0)
            {
                double totMass = analysis.SapTreeFoodConsumptions.Sum(x => x.MassKgPerCycle);
                double totKcal = analysis.SapTreeFoodConsumptions.Sum(x => x.KcalPerCycle);
                double totSap = analysis.SapTreeFoodConsumptions.Sum(x => x.SapKgPerCycle);
                var sapLines = new List<string>
                {
                    $"合计：<b><color=#FCA5A5>-{RateFormatter.FormatRate(catalog, totMass, "bristle_berry", timeUnit)}</color></b> · <b><color=#FACC15>-{Math.Round(totKcal):N0} kcal/周期</color></b> → <b><color=#86EFAC>+{RateFormatter.FormatRate(catalog, totSap, "resin", timeUnit)} 树液</color></b>"
                };
                foreach (var sf in analysis.SapTreeFoodConsumptions)
                {
                    sapLines.Add($"• <b>{sf.FoodName}</b> ({Math.Round(sf.KcalPerKg):N0} kcal/kg)：<color=#FCA5A5>-{RateFormatter.FormatRate(catalog, sf.MassKgPerCycle, "bristle_berry", timeUnit)}</color> · <color=#FACC15>-{Math.Round(sf.KcalPerCycle):N0} kcal/周期</color> → <color=#86EFAC>+{RateFormatter.FormatRate(catalog, sf.SapKgPerCycle, "resin", timeUnit)} 树液</color>");
                }
                AddInfoCard(_rightContainer, "实验体 52B 喂食消耗统计", sapLines.ToArray(), PlannerUiKit.BgSuccessCard, "#86EFAC");
            }

            // Internal Flows + Live Grazing Loops (distinguish [吃产出] / [排泄供植] / [啃成熟度] / [闭环])
            if (analysis.InternalFlows.Count > 0 || (analysis.LiveGrazingLoops != null && analysis.LiveGrazingLoops.Count > 0))
            {
                int totalLoops = analysis.InternalFlows.Count + (analysis.LiveGrazingLoops?.Count ?? 0);
                var loopCard = CreateCard("WbInternalLoopsCard");
                loopCard.AddChild(PlannerUiKit.MakeLeftLabel("Title", $"<b><color=#38BDF8>内部闭环流与动植物生态循环 ({totalLoops})</color></b>"));
                foreach (var r in analysis.InternalFlows)
                {
                    string tag = r.LoopKind == "eat_harvest"
                        ? "<color=#4ADE80><b>[吃产出]</b></color>"
                        : r.LoopKind == "fertilize_plant"
                            ? "<color=#A78BFA><b>[排泄供植]</b></color>"
                            : "<color=#38BDF8>[闭环]</color>";
                    string tempTag;
                    if (r.OutputTempC.HasValue)
                    {
                        bool hasRange = r.OutputTempMinC.HasValue && r.OutputTempMaxC.HasValue && (r.OutputTempMaxC.Value - r.OutputTempMinC.Value) >= 1.0;
                        string tVal = hasRange ? $"{r.OutputTempMinC.Value:0.#}~{r.OutputTempMaxC.Value:0.#}°C" : $"{r.OutputTempC.Value:0.#}°C";
                        tempTag = $" <color=#94A3B8>[{tVal}]</color>";
                    }
                    else
                    {
                        var mat = catalog.AllMaterials.TryGetValue(r.MaterialId, out var mSpec) ? mSpec : null;
                        tempTag = (mat == null || string.IsNullOrEmpty(mat.UnitType) || mat.UnitType == "mass")
                            ? " <color=#64748B>[随温]</color>"
                            : "";
                    }
                    string notePart = !string.IsNullOrEmpty(r.LoopNote) ? $" <color=#94A3B8>({r.LoopNote})</color>" : "";
                    loopCard.AddChild(PlannerUiKit.MakeLeftLabel($"Int_{r.MaterialId}",
                        $"{tag} {catalog.GetMaterialName(r.MaterialId)}{tempTag}：内部转化 {RateFormatter.FormatRate(catalog, r.InternalUsed, r.MaterialId, timeUnit)}{notePart}"));
                }
                if (analysis.LiveGrazingLoops != null)
                {
                    foreach (var g in analysis.LiveGrazingLoops)
                    {
                        var capG = g;
                        string statusCol = capG.Satisfied ? "#4ADE80" : "#FACC15";
                        double missN = Math.Max(0, capG.RequiredPlants - capG.InstalledPlants);
                        string statusTxt = capG.Satisfied ? "已满足" : $"差 {missN:0.#} 株";
                        var gRow = CreateHRow($"WbGraz_{capG.CritterId}_{capG.PlantId ?? capG.PlantName}");
                        gRow.AddChild(PlannerUiKit.MakeLeftLabel("L",
                            $"<color=#FB923C><b>[啃成熟度]</b></color> {capG.CritterName}×{capG.CritterCount:0.#} 啃食活体「{capG.PlantName}」({(capG.WildMode ? "野生" : "培育")})：已配 {capG.InstalledPlants:0.#} / 需 {capG.RequiredPlants} 株 <color={statusCol}>({statusTxt})</color>"));
                        if (!capG.Satisfied && !string.IsNullOrEmpty(capG.PlantId) && catalog.Plants.TryGetValue(capG.PlantId, out var lpSpec))
                        {
                            int addN = (int)Math.Ceiling(missN - 1e-6);
                            if (addN > 0)
                            {
                                gRow.AddChild(MakeTinyBtn("FixWbGraz", $"+补{addN}株{PlannerUiKit.CleanCnName(lpSpec.Name, 5)}", () =>
                                {
                                    if (mod.Plants == null) mod.Plants = new List<ModulePlantItem>();
                                    var ex = mod.Plants.FirstOrDefault(p => p.PlantId == lpSpec.Id);
                                    if (ex != null) ex.Count += addN;
                                    else mod.Plants.Add(new ModulePlantItem { Uid = $"up-graz-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}", PlantId = lpSpec.Id, Count = addN, Wild = lpSpec.WildOnly || capG.WildMode });
                                    store.Save();
                                    SetStatus($"已为「{capG.CritterName}」补齐 {addN} 株活体啃食植物「{PlannerUiKit.CleanCnName(lpSpec.Name, 8)}」。");
                                    RefreshAll();
                                }));
                            }
                        }
                        loopCard.AddChild(gRow);
                    }
                }
                loopCard.AddTo(_rightContainer);
            }

            // Logistics Diagnostics with "+补齐缺失物流"
            var activeChannels = analysis.LogisticsChannels.Where(c => c.Status != "not_needed").ToList();
            if (activeChannels.Count > 0)
            {
                var logCard = CreateCard("LogisticsCard");
                var logHdr = CreateHRow("LogHdr");
                logHdr.AddChild(PlannerUiKit.MakeLeftLabel("Title", "<b><color=#E2E8F0>物流与运载诊断</color></b>", wrap: false));
                var missingChannels = activeChannels.Where(c => c.MissingCount > 0).ToList();
                if (missingChannels.Count > 0)
                {
                    logHdr.AddChild(MakeTinyBtn("FixLogBtn", "+补齐缺失物流", () =>
                    {
                        var bldMap = catalog.GetActiveBuildingMap(dlcs);
                        long ts = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
                        int idx = 0;
                        foreach (var ch in missingChannels)
                        {
                            var existing = mod.Buildings.FirstOrDefault(b => b.BuildingId == ch.RecommendedBuildingId);
                            if (existing != null)
                            {
                                existing.Count += ch.MissingCount;
                                existing.AutoDutyFromFlow = true;
                            }
                            else if (bldMap.ContainsKey(ch.RecommendedBuildingId))
                            {
                                mod.Buildings.Add(new BuildingEntry
                                {
                                    InstanceId = $"ub-log-{ts}-{idx++}",
                                    BuildingId = ch.RecommendedBuildingId,
                                    Count = ch.MissingCount,
                                    UptimePercent = 100,
                                    AutoDutyFromFlow = true
                                });
                            }
                        }
                        store.Save();
                        SetStatus($"已自动补齐 {missingChannels.Count} 类缺失物流设备（并开启自动占空比）。");
                        RefreshAll();
                    }));
                }
                logCard.AddChild(logHdr);

                foreach (var c in activeChannels)
                {
                    string statusTag = c.Status == "ok"
                        ? "<color=#4ADE80>[充足]</color>"
                        : c.Status == "missing"
                            ? $"<color=#FACC15>[缺 {c.MissingCount} 台]</color>"
                            : $"<color=#F87171>[运力不足 +{c.MissingCount}]</color>";
                    logCard.AddChild(PlannerUiKit.MakeLeftLabel(
                        $"Log_{c.Id}",
                        $"{statusTag} {c.Label}：已配 {c.InstalledCount:0} / 建议 {c.RecommendedCount} 台 (均值 {c.AvgPowerW:0}W)"));
                }
                logCard.AddTo(_rightContainer);
            }

            // High-Temperature Output & Steam Chamber Cooling Analysis Card (with Hide/Show toggle)
            var plasmaSmeltPlan = WorkbenchCalculator.ComputePlasmaSmeltPlan(catalog, analysis, dlcs);
            bool hasPlasmaSmelt = plasmaSmeltPlan != null && plasmaSmeltPlan.Items.Count > 0;
            if (analysis.CoolingAnalysis != null && (analysis.CoolingAnalysis.HasHotSources || hasPlasmaSmelt))
            {
                RenderCoolingAnalysisCard(
                    _rightContainer,
                    catalog,
                    analysis.CoolingAnalysis,
                    timeUnit,
                    _hideCoolingCard,
                    () => { _hideCoolingCard = !_hideCoolingCard; RefreshAll(); },
                    nextTemp =>
                    {
                        mod.CoolingTargetTempC = Math.Max(0, Math.Min(300, nextTemp));
                        store.Save();
                        SetStatus($"模块「{mod.Name}」高温出料降温目标温度已设为 {mod.CoolingTargetTempC:0.#}°C。");
                        RefreshAll();
                    },
                    (recTurbines, exactTurbines) =>
                    {
                        bool isOpenSteam = analysis.CoolingAnalysis.HasOpenSteamSource;
                        int added = WorkbenchCalculator.ApplyCoolingEquipmentToModule(mod, "steam_turbine", recTurbines, exactTurbines, isOpenSteam);
                        if (added > 0)
                        {
                            store.Save();
                            string modeLbl = isOpenSteam ? "吸蒸汽产水涡轮机（自动匹配流量）" : "闭环蒸汽涡轮机";
                            SetStatus($"已向模块「{mod.Name}」补齐 {added} 台{modeLbl}（共建议 {recTurbines} 台）。");
                            RefreshAll();
                        }
                    },
                    (recAt, exactAt) =>
                    {
                        int added = WorkbenchCalculator.ApplyCoolingEquipmentToModule(mod, "thermo_aquatuner", recAt, exactAt);
                        if (added > 0)
                        {
                            store.Save();
                            SetStatus($"已向模块「{mod.Name}」补齐 {added} 台液温调节器（共建议 {recAt} 台）。");
                            RefreshAll();
                        }
                    },
                    "高温出料与蒸汽室降温分析",
                    plasmaSmeltPlan,
                    plan =>
                    {
                        int count = WorkbenchCalculator.ApplyPlasmaSmeltingToModule(mod, plan);
                        if (count > 0)
                        {
                            store.Save();
                            SetStatus($"已向模块「{mod.Name}」自动添加/更新 {count} 项等离子熔炉矿石熔炼配方（供给自动占空比）。");
                            RefreshAll();
                        }
                    });
            }

            // BOM Card with pipe/wire factor & Clear ExtraBom
            if (analysis.Bom.Count > 0 || (mod.ExtraBom != null && mod.ExtraBom.Count > 0))
            {
                var bomCard = CreateCard("BomCard");
                var bomHdr = CreateHRow("BomHdr");
                bomHdr.AddChild(PlannerUiKit.MakeLeftLabel("Title", $"<b><color=#E2E8F0>建造材料 BOM ({analysis.Bom.Count}种)</color></b>", wrap: false));
                bomHdr.AddChild(MakeTinyBtn("PipeFactor", $"管线×{_pipeWireFactor:0.##} ▼", () =>
                {
                    var choices = new List<SelectChoice>
                    {
                        new SelectChoice { Value = "1.0", Label = "×1.0 (标准无冗余)", Description = "按模板基础管线/电线用量计算" },
                        new SelectChoice { Value = "1.15", Label = "×1.15 (+15% 冗余)", Description = "适合紧凑布局预留少量走线余量" },
                        new SelectChoice { Value = "1.3", Label = "×1.30 (+30% 冗余)", Description = "适合中等跨度管网与自动化走线" },
                        new SelectChoice { Value = "1.5", Label = "×1.50 (+50% 冗余)", Description = "适合大型跨区模块与高冗长管路" }
                    };
                    OptionSelectDialog.Show(gameObject, "选择附加管线/电线冗余系数", choices, _pipeWireFactor.ToString("0.##", System.Globalization.CultureInfo.InvariantCulture), ch =>
                    {
                        if (double.TryParse(ch.Value, System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out double f))
                        {
                            _pipeWireFactor = f;
                            RefreshAll();
                        }
                    });
                }));
                if (mod.ExtraBom != null && mod.ExtraBom.Count > 0)
                {
                    bomHdr.AddChild(MakeTinyBtn("ClrExtraBom", $"清附加({mod.ExtraBom.Count})", () =>
                    {
                        mod.ExtraBom.Clear();
                        store.Save();
                        SetStatus("已清空该模块继承的模板附加建材 (ExtraBom)。");
                        RefreshAll();
                    }, true));
                }
                bomCard.AddChild(bomHdr);

                const int maxBomVisible = 14;
                foreach (var b in analysis.Bom.Take(maxBomVisible))
                {
                    bomCard.AddChild(PlannerUiKit.MakeLeftLabel(
                        $"Bom_{b.MaterialId}",
                        $"• {catalog.GetMaterialName(b.MaterialId)}：<b>{RateFormatter.FormatMassShort(b.AmountKg)}</b>"));
                }
                if (analysis.Bom.Count > maxBomVisible)
                {
                    bomCard.AddChild(PlannerUiKit.MakeLeftLabel(
                        "BomMore",
                        $"<color=#94A3B8>… 其余 {analysis.Bom.Count - maxBomVisible} 种材料已省略</color>"));
                }
                bomCard.AddTo(_rightContainer);
            }
        }

        // ==================== SHARED ANTI-CLIPPING CARDS ====================
        private void AddCritterCard(GameObject container, CatalogRepository catalog, UserCustomModule mod, ModuleCritterItem cap, List<string> dlcs, System.Action onRemove)
        {
            var store = ModEntry.Store;
            catalog.Critters.TryGetValue(cap.CritterId, out var spec);
            var diet = spec?.Diets.FirstOrDefault(d => d.Id == cap.DietId) ?? spec?.Diets.FirstOrDefault();
            var lifecycle = WorkbenchCalculator.GetCritterLifecycle(catalog, cap.CritterId);
            bool canLayEggs = spec != null && spec.EggsPerCycleHappy > 0;

            var card = CreateCard($"Crt_{cap.Uid}");

            // Row 1: Clean CN name + habitat tag + exact count button + delete
            var r1 = CreateHRow("R1");
            string cleanCrtName = PlannerUiKit.CleanCnName(spec?.Name ?? cap.CritterId, 10);
            string crtTag = spec != null ? $" <color=#94A3B8>[{(spec.IsAquatic ? "水生" : "陆生")}·{spec.TilesPerCritter}格]</color>" : "";
            r1.AddChild(PlannerUiKit.MakeLeftLabel(
                "Nm",
                $"<b>{cleanCrtName}</b>{crtTag}",
                $"{spec?.Name ?? cap.CritterId}\n食谱：{diet?.Label ?? "-"}",
                wrap: false));
            r1.AddChild(MakeTinyBtn("Minus", "-", () => { cap.Count = Math.Max(1, cap.Count - 1); store.Save(); RefreshAll(); }));
            r1.AddChild(MakeTinyBtn("Cnt", $"{cap.Count:0.#}只", () =>
            {
                NumberInputDialog.Show(gameObject, "设置小动物数量", $"{spec?.Name ?? cap.CritterId} 数量：", cap.Count, 1, 999, v => { cap.Count = v; store.Save(); RefreshAll(); });
            }));
            r1.AddChild(MakeTinyBtn("Plus", "+", () => { cap.Count += 1; store.Save(); RefreshAll(); }));
            r1.AddChild(MakeTinyBtn("Del", "删", onRemove, true));
            card.AddChild(r1);

            if (diet != null)
                card.AddChild(PlannerUiKit.MakeLeftLabel("DietSub", $"<color=#94A3B8>食谱：{diet.Label}</color>", diet.Label));

            // Row 2A: Diet + Tame/Wild + Aquatic Grooming (auto-wraps by pixel width)
            var r2 = CreateFlowRow("R2");
            r2.AddChild(new PLabel("CrtR2Lbl") { Text = "<color=#94A3B8>养殖:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            if (spec != null && spec.Diets.Count > 1)
            {
                r2.AddChild(MakeTinyBtn("DietBtn", "食谱 ▼", () =>
                {
                    var choices = spec.Diets.Select(d => new SelectChoice
                    {
                        Value = d.Id,
                        Label = ShortLabel(d.Label, 28),
                        Description = d.Label
                    }).ToList();
                    OptionSelectDialog.Show(gameObject, $"选择「{spec.Name}」食谱", choices, cap.DietId, ch =>
                    {
                        cap.DietId = ch.Value;
                        store.Save();
                        RefreshAll();
                    });
                }));
            }
            r2.AddChild(MakeTinyBtn("TameBtn", cap.TameHappy ? "状态:驯化" : "状态:野生", () => { cap.TameHappy = !cap.TameHappy; store.Save(); RefreshAll(); }));
            if (spec != null && spec.IsAquatic && cap.TameHappy)
            {
                r2.AddChild(MakeTinyBtn("AqBtn", cap.AquaticGroomed ? "水生照料" : "未照料", () => { cap.AquaticGroomed = !cap.AquaticGroomed; store.Save(); RefreshAll(); }));
            }
            card.AddChild(r2);

            // Row 2B: Happiness + EggMode + Incubation (own clean row to prevent right clipping)
            bool showHappy = cap.TameHappy && (spec == null || !spec.IsAquatic || cap.AquaticGroomed);
            if (showHappy || canLayEggs)
            {
                var r2b = CreateFlowRow("R2B_Egg");
                r2b.AddChild(new PLabel("CrtR2bLbl") { Text = "<color=#94A3B8>产蛋:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
                if (showHappy)
                {
                    int maxBonus = WorkbenchCalculator.GetMaxHappinessBonus(cap.CritterId);
                    bool isBeakon = maxBonus > 6;
                    int curBonus = (int)Math.Round(Math.Max(0, Math.Min(maxBonus, cap.HappinessBonus ?? 0)));
                    r2b.AddChild(MakeTinyBtn("HappyBtn", $"幸福+{curBonus} ▼", () =>
                    {
                        var choices = new List<SelectChoice>
                        {
                            new SelectChoice { Value = "0", Label = "幸福 +0 (基础驯化 +4)", Description = "标准梳毛/水生照料，无额外加成" },
                            new SelectChoice { Value = "1", Label = "幸福 +1 (总计 +5)", Description = "公寓增益" }
                        };
                        if (isBeakon) choices.Add(new SelectChoice { Value = "2", Label = "幸福 +2 (总计 +6)", Description = "灯喙鱼水面吸氧 (+2)" });
                        choices.Add(new SelectChoice { Value = "3", Label = "幸福 +3 (总计 +7)", Description = isBeakon ? "直饮器墨汁 (+3) / 吸氧+公寓" : "直饮器墨汁 (+3)" });
                        choices.Add(new SelectChoice { Value = "4", Label = "幸福 +4 (总计 +8)", Description = "墨汁+公寓" });
                        choices.Add(new SelectChoice { Value = "5", Label = "幸福 +5 (总计 +9)", Description = isBeakon ? "直饮器咸乳 (+5) / 吸氧+墨汁" : "直饮器咸乳 (+5)" });
                        choices.Add(new SelectChoice { Value = "6", Label = "幸福 +6 (总计 +10)", Description = isBeakon ? "咸乳+公寓 / 吸氧+墨汁+公寓" : "咸乳+公寓" });
                        if (isBeakon)
                        {
                            choices.Add(new SelectChoice { Value = "7", Label = "幸福 +7 (总计 +11)", Description = "吸氧+直饮器咸乳" });
                            choices.Add(new SelectChoice { Value = "8", Label = "幸福 +8 (总计 +12 满加成)", Description = "满配吸氧+咸乳+水下公寓" });
                        }
                        OptionSelectDialog.Show(gameObject, "选择额外幸福度加成", choices, curBonus.ToString(), ch =>
                        {
                            cap.HappinessBonus = int.Parse(ch.Value);
                            store.Save();
                            RefreshAll();
                        });
                    }));
                }
                if (canLayEggs)
                {
                    string curEggMode = string.IsNullOrEmpty(cap.EggMode) || cap.EggMode == "hatch_meat"
                        ? (lifecycle.CanDrown ? "hatch_drown" : "hatch_starve")
                        : (cap.EggMode == "crack_egg" ? "crack_grill_omelette" : cap.EggMode);
                    r2b.AddChild(MakeTinyBtn("EggBtn", $"{EggModeLabel(curEggMode)} ▼", () =>
                    {
                        var choices = new List<SelectChoice>();
                        if (lifecycle.CanDrown)
                            choices.Add(new SelectChoice { Value = "hatch_drown", Label = "孵肉 (水淹室)", Description = "多余蛋孵化后水淹获取全额生肉 + 蛋壳" });
                        choices.Add(new SelectChoice { Value = "hatch_starve", Label = "孵肉 (饿死房)", Description = "多余蛋孵化后自然饿死取肉（水生/两栖动物适用）" });
                        choices.Add(new SelectChoice { Value = "bin_heat_omelette", Label = "存储箱加热煎蛋", Description = "蛋直接受热变煎蛋，省去烤炉人工" });
                        choices.Add(new SelectChoice { Value = "crack_grill_omelette", Label = "敲蛋器 + 烤炉煎蛋", Description = "敲取蛋液 + 蛋壳后烹饪煎蛋" });
                        OptionSelectDialog.Show(gameObject, "选择多余蛋处理方式", choices, curEggMode, ch =>
                        {
                            cap.EggMode = ch.Value;
                            store.Save();
                            RefreshAll();
                        });
                    }));
                    string curInc = string.IsNullOrEmpty(cap.IncubationBoost) ? "natural" : cap.IncubationBoost;
                    r2b.AddChild(MakeTinyBtn("IncBtn", $"{IncubationLabel(curInc)} ▼", () =>
                    {
                        var choices = new List<SelectChoice>
                        {
                            new SelectChoice { Value = "natural", Label = "自然孵化 (100%)", Description = "无额外建筑/小动物加速" },
                            new SelectChoice { Value = "cuddle_pip", Label = "毛绒树鼠拥抱 (+100%)", Description = "孵化速度翻倍，免人工" },
                            new SelectChoice { Value = "incubator_lullaby", Label = "孵化器摇篮曲 (+400%)", Description = "复制人唱摇篮曲，5 倍孵化速度" }
                        };
                        OptionSelectDialog.Show(gameObject, "选择孵化加速方式", choices, curInc, ch =>
                        {
                            cap.IncubationBoost = ch.Value;
                            store.Save();
                            RefreshAll();
                        });
                    }));
                }
                card.AddChild(r2b);
            }

            // Row 3: Seaquine milk + byproduct processors + startup timeline (auto-wraps onto R3B if > 3 buttons)
            var r3Btns = new List<PButton>();
            if (spec != null && spec.Id == "seaquine")
            {
                string milkMode = string.IsNullOrEmpty(cap.SeaquineMilkMode) ? "sustain_milk" : cap.SeaquineMilkMode;
                r3Btns.Add(MakeTinyBtn("MilkBtn", $"{SeaquineMilkLabel(milkMode)} ▼", () =>
                {
                    var choices = new List<SelectChoice>
                    {
                        new SelectChoice { Value = "sustain_milk", Label = "续种挤奶 (推荐)", Description = "保留续种所需产蛋，其余全部挤取卵浆" },
                        new SelectChoice { Value = "full_milk", Label = "全挤奶 (零产蛋)", Description = "100% 转化为卵浆，需外部补充种群" },
                        new SelectChoice { Value = "none", Label = "仅产蛋 (不挤奶)", Description = "全部正常产蛋用于扩繁或取肉" }
                    };
                    OptionSelectDialog.Show(gameObject, "选择海马挤奶策略", choices, milkMode, ch =>
                    {
                        cap.SeaquineMilkMode = ch.Value;
                        store.Save();
                        RefreshAll();
                    });
                }));
            }

            var byproductMatIds = new List<string>();
            if (diet?.Outputs != null)
                foreach (var o in diet.Outputs) if (!byproductMatIds.Contains(o.MaterialId)) byproductMatIds.Add(o.MaterialId);
            if (spec?.ShearingOutputs != null)
                foreach (var sh in spec.ShearingOutputs) if (!byproductMatIds.Contains(sh.MaterialId)) byproductMatIds.Add(sh.MaterialId);
            if (spec != null && spec.EggShellKgPerEgg > 0 && !byproductMatIds.Contains("egg_shell"))
                byproductMatIds.Add("egg_shell");

            foreach (var matId in byproductMatIds)
            {
                var procs = catalog.ByproductProcessors.Values.Where(p => p.InputMaterialId == matId).ToList();
                if (procs.Count == 0) continue;
                string capMatId = matId;
                string chosenId = null;
                if (cap.ProcessingOptions != null) cap.ProcessingOptions.TryGetValue(capMatId, out chosenId);
                var activeProc = !string.IsNullOrEmpty(chosenId) && chosenId != "raw"
                    ? procs.FirstOrDefault(p => p.Id == chosenId)
                    : null;
                string matFull = catalog.GetMaterialName(capMatId);
                string matName = ShortLabel(matFull, 4);
                string procLabel = activeProc != null ? $"{matName}→{ShortLabel(activeProc.Label, 6)} ▼" : $"{matName}:原样 ▼";
                r3Btns.Add(MakeTinyBtn($"Proc_{capMatId}", procLabel, () =>
                {
                    var choices = new List<SelectChoice>
                    {
                        new SelectChoice { Value = "raw", Label = $"保持原样 ({matFull})", Description = "不进行下游深加工" }
                    };
                    foreach (var pr in procs)
                    {
                        string outDesc = string.Join(" + ", pr.OutputsPerKg.Select(o => $"{catalog.GetMaterialName(o.MaterialId)} ×{o.Ratio:0.##}"));
                        choices.Add(new SelectChoice
                        {
                            Value = pr.Id,
                            Label = pr.Label,
                            Description = $"设备: {pr.Station} · 每 kg → {outDesc}"
                        });
                    }
                    OptionSelectDialog.Show(gameObject, $"选择「{matFull}」副产物加工链", choices, activeProc?.Id ?? "raw", ch =>
                    {
                        if (cap.ProcessingOptions == null) cap.ProcessingOptions = new Dictionary<string, string>();
                        if (ch.Value == "raw") cap.ProcessingOptions.Remove(capMatId);
                        else cap.ProcessingOptions[capMatId] = ch.Value;
                        store.Save();
                        RefreshAll();
                    });
                }));
            }
            if (canLayEggs && spec != null)
            {
                r3Btns.Add(MakeTinyBtn("StartupBtn", "启动时间线", () =>
                {
                    ShowCritterStartupModal(catalog, spec, cap.Count, cap.TameHappy, cap.AquaticGroomed, cap.EggMode, cap.IncubationBoost, cap.SeaquineMilkMode, cap.HappinessBonus ?? 0);
                }));
            }
            PlannerUiKit.AddWrappedButtonRows(card, "R3", "<color=#94A3B8>产出:</color>", r3Btns, maxPerRow: 3);

            // Row 4: Smart Auto-Add Matching Plant (exact parity with web upsertMatchingPlantInModule!)
            if (mod != null && spec != null && diet != null)
            {
                PlantSpec matchedPlant = null;
                double domPlants = 0, wildPlants = 0;

                if (diet.LivePlant != null)
                {
                    matchedPlant = catalog.Plants.Values.FirstOrDefault(p =>
                        p.Name.IndexOf(diet.LivePlant.PlantName ?? "___", StringComparison.OrdinalIgnoreCase) >= 0 ||
                        p.EnName.IndexOf(diet.LivePlant.EnPlantName ?? "___", StringComparison.OrdinalIgnoreCase) >= 0);
                    double meta = spec.IsAquatic ? (cap.TameHappy && cap.AquaticGroomed ? 1.0 : cap.TameHappy ? 0.65 : 0.25) : (cap.TameHappy ? 1.0 : 0.25);
                    domPlants = Math.Ceiling(diet.LivePlant.DomesticPerCritter * cap.Count * meta - 1e-6);
                    wildPlants = Math.Ceiling(diet.LivePlant.WildPerCritter * cap.Count * meta - 1e-6);
                }
                else if (diet.Input != null && diet.Input.AmountPerCycle > 0)
                {
                    double meta = spec.IsAquatic ? (cap.TameHappy && cap.AquaticGroomed ? 1.0 : cap.TameHappy ? 0.65 : 0.25) : (cap.TameHappy ? 1.0 : 0.25);
                    double needPerCycle = diet.Input.AmountPerCycle * cap.Count * meta;
                    var pltCandidate = catalog.GetActivePlants(dlcs).FirstOrDefault(p =>
                        p.Outputs != null && p.Outputs.Any(o => o.MaterialId == diet.Input.MaterialId && o.AmountPerCycle > 0));
                    if (pltCandidate != null)
                    {
                        matchedPlant = pltCandidate;
                        double perPlant = pltCandidate.Outputs.First(o => o.MaterialId == diet.Input.MaterialId).AmountPerCycle;
                        if (pltCandidate.WildOnly)
                        {
                            domPlants = 0;
                            wildPlants = Math.Ceiling(needPerCycle / perPlant - 1e-6);
                        }
                        else
                        {
                            domPlants = Math.Ceiling(needPerCycle / perPlant - 1e-6);
                            wildPlants = Math.Ceiling(needPerCycle / (perPlant * 0.25) - 1e-6);
                        }
                    }
                }

                if (matchedPlant != null && (domPlants > 0 || wildPlants > 0))
                {
                    var r4 = CreateFlowRow("R4_MatchPlt");
                    r4.AddChild(new PLabel("CrtR4Lbl") { Text = "<color=#94A3B8>配套:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
                    string pShort = PlannerUiKit.CleanCnName(matchedPlant.Name, 6);
                    if (domPlants > 0 && !matchedPlant.WildOnly)
                    {
                        r4.AddChild(MakeTinyBtn("AddDomPlt", $"+配培育{pShort}×{domPlants:0}", () =>
                        {
                            UpsertMatchingPlant(mod, matchedPlant, domPlants, wild: false);
                            store.Save();
                            SetStatus($"已为「{spec.Name}」自动配比培育「{matchedPlant.Name}」×{domPlants:0} 株。");
                            RefreshAll();
                        }));
                    }
                    if (wildPlants > 0)
                    {
                        r4.AddChild(MakeTinyBtn("AddWildPlt", $"+配野生{pShort}×{wildPlants:0}", () =>
                        {
                            UpsertMatchingPlant(mod, matchedPlant, wildPlants, wild: true);
                            store.Save();
                            SetStatus($"已为「{spec.Name}」自动配比野生「{matchedPlant.Name}」×{wildPlants:0} 株。");
                            RefreshAll();
                        }));
                    }
                    card.AddChild(r4);
                }
            }

            card.AddTo(container);
        }

        private static void UpsertMatchingPlant(UserCustomModule mod, PlantSpec spec, double targetCount, bool wild)
        {
            double cnt = Math.Max(1, Math.Ceiling(targetCount));
            bool effWild = spec.WildOnly || wild;
            var existing = mod.Plants.FirstOrDefault(p => p.PlantId == spec.Id);
            if (existing != null)
            {
                existing.Count = cnt;
                existing.Wild = effWild;
                if (effWild) { existing.FlowerPot = false; existing.FarmerTouch = false; }
            }
            else
            {
                mod.Plants.Add(new ModulePlantItem
                {
                    Uid = $"up-match-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{Guid.NewGuid().ToString("N").Substring(0, 4)}",
                    PlantId = spec.Id,
                    Count = cnt,
                    Wild = effWild,
                    FlowerPot = false,
                    FarmerTouch = false
                });
            }
        }

        private void AddPlantCard(GameObject container, CatalogRepository catalog, ModulePlantItem cap, System.Action onRemove)
        {
            var store = ModEntry.Store;
            catalog.Plants.TryGetValue(cap.PlantId, out var spec);
            bool wildOnly = spec != null && spec.WildOnly;
            bool canPot = spec != null && WorkbenchCalculator.CanPlantUseFlowerPot(catalog, spec);

            if (wildOnly) { cap.Wild = true; cap.FlowerPot = false; cap.FarmerTouch = false; }
            if (cap.Wild) { cap.FlowerPot = false; }
            if (!canPot && (cap.FlowerPot ?? false)) { cap.FlowerPot = false; }

            bool effWild = wildOnly || cap.Wild;
            bool effPot = !effWild && canPot && (cap.FlowerPot ?? false);

            var card = CreateCard($"Plt_{cap.Uid}");
            var r1 = CreateHRow("R1");
            r1.AddChild(PlannerUiKit.MakeLeftLabel(
                "Nm",
                $"<b>{PlannerUiKit.CleanCnName(spec?.Name ?? cap.PlantId, 14)}</b>",
                spec?.Name ?? cap.PlantId,
                wrap: false));
            r1.AddChild(MakeTinyBtn("Minus", "-", () => { cap.Count = Math.Max(1, cap.Count - 1); store.Save(); RefreshAll(); }));
            r1.AddChild(MakeTinyBtn("Cnt", $"{cap.Count:0.#}株", () =>
            {
                NumberInputDialog.Show(gameObject, "设置植物株数", $"{spec?.Name ?? cap.PlantId} 株数：", cap.Count, 1, 999, v => { cap.Count = v; store.Save(); RefreshAll(); });
            }));
            r1.AddChild(MakeTinyBtn("Plus", "+", () => { cap.Count += 1; store.Save(); RefreshAll(); }));
            r1.AddChild(MakeTinyBtn("Del", "删", onRemove, true));
            card.AddChild(r1);

            var r2 = CreateFlowRow("R2");
            r2.AddChild(new PLabel("PltR2Lbl") { Text = "<color=#94A3B8>培育:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            if (wildOnly)
            {
                r2.AddChild(new PLabel("WildOnlyLbl")
                {
                    Text = "<color=#94A3B8>种植:仅野生</color>",
                    TextStyle = PUITuning.Fonts.TextLightStyle
                });
            }
            else
            {
                string curMode = effWild ? "wild" : (effPot ? "pot" : "domestic");
                string modeTxt = effWild ? "种植:野生 ▼" : (effPot ? "种植:花盆 ▼" : "种植:培育 ▼");
                r2.AddChild(MakeTinyBtn("ModeBtn", modeTxt, () =>
                {
                    var choices = new List<SelectChoice>
                    {
                        new SelectChoice { Value = "domestic", Label = "人工培育 (100% 速率)", Description = "正常施肥与灌溉，满速生长，可叠加微肥" }
                    };
                    if (canPot)
                        choices.Add(new SelectChoice { Value = "pot", Label = "花盆白嫖 (100% 速率 · 免固肥)", Description = "纯固体施肥植物专用，免固体肥料且满速生长" });
                    choices.Add(new SelectChoice { Value = "wild", Label = "野生种植 (25% 速率 · 零消耗)", Description = "树鼠自然砖种植，零肥零水" });

                    OptionSelectDialog.Show(gameObject, $"选择「{spec?.Name ?? cap.PlantId}」培育方式", choices, curMode, ch =>
                    {
                        cap.Wild = ch.Value == "wild";
                        cap.FlowerPot = ch.Value == "pot";
                        if (cap.Wild) cap.FarmerTouch = false;
                        store.Save();
                        RefreshAll();
                    });
                }));
            }

            string curBoost = cap.CritterBoost ?? "";
            r2.AddChild(MakeTinyBtn("BoostBtn", $"{PlantBoostLabel(curBoost)} ▼", () =>
            {
                var choices = new List<SelectChoice>
                {
                    new SelectChoice { Value = "", Label = "无小动物增益 (+0%)", Description = "基础生长速度" },
                    new SelectChoice { Value = "sweetle", Label = "甜素虫照料 (+5%)", Description = "甜素虫轻度照料作物" },
                    new SelectChoice { Value = "mimika", Label = "拟态虫照料 (+25%)", Description = "拟态虫授粉增益" },
                    new SelectChoice { Value = "grubgrub", Label = "蚜虫磨蹭 (+50%)", Description = "蚜虫大幅加速生长" }
                };
                OptionSelectDialog.Show(gameObject, "选择植物小动物照料增益", choices, curBoost, ch =>
                {
                    cap.CritterBoost = string.IsNullOrEmpty(ch.Value) ? null : ch.Value;
                    store.Save();
                    RefreshAll();
                });
            }));

            if (!effWild)
            {
                bool ft = cap.FarmerTouch ?? false;
                r2.AddChild(MakeTinyBtn("FtBtn", ft ? "微肥:开" : "微肥:关", () =>
                {
                    cap.FarmerTouch = !ft;
                    store.Save();
                    RefreshAll();
                }));
            }

            bool spacedOutOn = store.Document?.EnabledDlcs != null && store.Document.EnabledDlcs.Contains("spaced_out");
            if (spec != null && WorkbenchCalculator.CanPlantMutate(spec))
            {
                string effMutId = WorkbenchCalculator.NormalizePlantMutation(catalog, spec, cap.Mutation, spacedOutOn);
                var mutSpec = catalog.GetPlantMutation(effMutId);
                if (spacedOutOn)
                {
                    string mutBtnTxt = effMutId == "original" ? "品系:普通 ▼" : $"变异:{mutSpec.Name} ▼";
                    r2.AddChild(MakeTinyBtn("MutBtn", mutBtnTxt, () =>
                    {
                        var mChoices = new List<SelectChoice>();
                        foreach (var m in catalog.PlantMutationList)
                        {
                            mChoices.Add(new SelectChoice
                            {
                                Value = m.Id,
                                Label = m.Id == "original" ? "普通 (无变异)" : $"{m.Name} ({m.EnglishName})",
                                Description = m.Id == "original"
                                    ? "标准原始株"
                                    : $"{m.ShortSummary} · 需 ≥{m.MinRadiationRads:0} 拉德/周期"
                            });
                        }
                        OptionSelectDialog.Show(gameObject, $"选择「{spec.Name}」品系 / 变异", mChoices, effMutId, ch =>
                        {
                            cap.Mutation = ch.Value == "original" ? null : ch.Value;
                            store.Save();
                            RefreshAll();
                        });
                    }));
                }
                else if (!string.IsNullOrEmpty(cap.Mutation) && cap.Mutation != "original")
                {
                    var savedMut = catalog.GetPlantMutation(cap.Mutation);
                    r2.AddChild(new PLabel("MutHint")
                    {
                        Text = $"<color=#94A3B8>已设变异「{savedMut.Name}」(需开启眼冒金星)</color>",
                        TextStyle = PUITuning.Fonts.TextLightStyle
                    });
                }
            }

            card.AddChild(r2);

            if (spec != null)
            {
                string envSummary = WorkbenchCalculator.FormatEffectivePlantEnvSummary(catalog, spec, cap.Mutation, spacedOutOn);
                if (!string.IsNullOrEmpty(envSummary))
                {
                    card.AddChild(new PLabel("EnvLbl")
                    {
                        Text = $"<color=#94A3B8>{envSummary}</color>",
                        TextStyle = PUITuning.Fonts.TextLightStyle,
                        TextAlignment = TextAnchor.MiddleLeft
                    });
                }
            }

            card.AddTo(container);
        }

        private void AddGeyserCard(GameObject container, CatalogRepository catalog, GeyserInstance cap, System.Action onRemove)
        {
            var store = ModEntry.Store;
            catalog.AllGeysers.TryGetValue(cap.GeyserId, out var spec);

            var card = CreateCard($"Gey_{cap.InstanceId}");
            var r1 = CreateHRow("R1");
            string fullName = string.IsNullOrWhiteSpace(cap.CustomLabel) ? (spec?.Name ?? cap.GeyserId) : cap.CustomLabel;
            r1.AddChild(new PButton("NmBtn")
            {
                Text = $"<b>{ShortLabel(fullName, 20)}</b>",
                ToolTip = $"{fullName}（点击查看详情）",
                Color = PUITuning.Colors.ButtonBlueStyle,
                TextStyle = PUITuning.Fonts.TextLightStyle,
                TextAlignment = TextAnchor.MiddleLeft,
                FlexSize = new Vector2(1f, 0f),
                Margin = new RectOffset(4, 4, 2, 2),
                OnClick = _ => ShowGeyserDetailDialog(catalog, cap, spec)
            });
            r1.AddChild(MakeTinyBtn("Minus", "-", () => { cap.Count = Math.Max(1, cap.Count - 1); store.Save(); RefreshAll(); }));
            r1.AddChild(MakeTinyBtn("Cnt", $"{cap.Count:0.#}座", () =>
            {
                NumberInputDialog.Show(gameObject, "设置间歇泉数量", $"{fullName} 数量：", cap.Count, 1, 99, v => { cap.Count = v; store.Save(); RefreshAll(); });
            }));
            r1.AddChild(MakeTinyBtn("Plus", "+", () => { cap.Count += 1; store.Save(); RefreshAll(); }));
            r1.AddChild(MakeTinyBtn("Del", "删", onRemove, true));
            card.AddChild(r1);

            var gm = ColonyBalanceCalculator.ComputeGeyserMetrics(catalog, cap);
            if (gm != null && gm.PhaseChanged && gm.EffectiveOutputs != null && gm.EffectiveOutputs.Count > 0)
            {
                string unit = store.Document?.TimeUnit ?? "cycle";
                string splitTxt = string.Join(" + ", gm.EffectiveOutputs.Select(o => $"{catalog.GetMaterialName(o.MaterialId)} {RateFormatter.FormatRate(catalog, o.AmountPerCycle, o.MaterialId, unit)}"));
                string turbTxt = gm.PotentialTurbineW > 1 ? $" · 汽轮机约 +{gm.PotentialTurbineW:0}W" : "";
                card.AddChild(PlannerUiKit.MakeLeftLabel("GeyPhaseSub",
                    $"<color=#FB923C><b>[相变直出 {gm.TunedTempC:0.#}°C]</b></color> <color=#FDE68A>{splitTxt}{turbTxt}</color>",
                    gm.PhaseChangeNote ?? splitTxt));
            }

            var r2 = CreateFlowRow("R2");
            r2.AddChild(new PLabel("GeyR2Lbl") { Text = "<color=#94A3B8>参数:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            int tuners = cap.GeotunerCount ?? 0;
            r2.AddChild(MakeTinyBtn("TunerBtn", $"调谐:{tuners}台 ▼", () =>
            {
                var choices = new List<SelectChoice>();
                for (int t = 0; t <= 5; t++)
                {
                    choices.Add(new SelectChoice
                    {
                        Value = t.ToString(),
                        Label = t == 0 ? "0 台 (关闭地热调谐)" : $"{t} 台地热调谐仪 (+{t * 20}% 产率)",
                        Description = t == 0 ? "无额外耗电与耗材" : $"耗电 {t * 120} W，并按喷发占空消耗调谐耗材"
                    });
                }
                OptionSelectDialog.Show(gameObject, "选择地热调谐仪数量 (0-5 台)", choices, tuners.ToString(), ch =>
                {
                    cap.GeotunerCount = int.Parse(ch.Value);
                    store.Save();
                    RefreshAll();
                });
            }));
            if (spec?.TwoStageDrill != null)
            {
                string stageMode = string.IsNullOrEmpty(cap.FissureStageMode) ? "dual_cycle" : cap.FissureStageMode;
                r2.AddChild(MakeTinyBtn("StageBtn", $"{FissureStageLabel(stageMode)} ▼", () =>
                {
                    var choices = new List<SelectChoice>
                    {
                        new SelectChoice { Value = "dual_cycle", Label = "双阶段循环", Description = "同时计入气体喷发与钻井开采产出" },
                        new SelectChoice { Value = "gas_only", Label = "仅气体喷发", Description = "仅收集喷发气体，不启用钻井" },
                        new SelectChoice { Value = "drill_sulfur_only", Label = "仅钻井采硫", Description = "专注钻井阶段，忽略气体喷发" }
                    };
                    OptionSelectDialog.Show(gameObject, "选择双阶段钻井工作模式", choices, stageMode, ch =>
                    {
                        cap.FissureStageMode = ch.Value;
                        store.Save();
                        RefreshAll();
                    });
                }));
            }
            r2.AddChild(MakeTinyBtn("DetailBtn", "详情", () =>
            {
                ShowGeyserDetailDialog(catalog, cap, spec);
            }));
            r2.AddChild(MakeTinyBtn("ParamBtn", "编辑参数", () =>
            {
                GeyserEditDialog.Show(gameObject, cap, spec, () => { store.Save(); RefreshAll(); });
            }));
            card.AddChild(r2);
            card.AddTo(container);
        }

        private void ShowGeyserDetailDialog(CatalogRepository catalog, GeyserInstance cap, GeyserSpec spec)
        {
            var store = ModEntry.Store;
            string unit = store.Document?.TimeUnit ?? "cycle";
            string title = string.IsNullOrWhiteSpace(cap.CustomLabel) ? (spec?.Name ?? cap.GeyserId) : cap.CustomLabel;
            var gm = ColonyBalanceCalculator.ComputeGeyserMetrics(catalog, cap);

            var dlg = new PDialog("GeyserDetailDialog")
            {
                Title = $"间歇泉详情 · {title}",
                Size = new Vector2(560, 440),
                SortKey = 310f,
                DialogBackColor = PlannerUiKit.BgDialog,
                DialogClosed = key =>
                {
                    if (key == "edit")
                        GeyserEditDialog.Show(gameObject, cap, spec, () => { store.Save(); RefreshAll(); });
                }
            };

            var body = dlg.Body;
            body.Spacing = 6;
            body.Margin = new RectOffset(14, 14, 10, 10);

            var lines = new List<string>();
            if (spec != null)
            {
                lines.Add($"<b>类型：</b>{spec.Name} ({spec.EnName ?? spec.Id})  |  数量：<b>{cap.Count:0.#} 座</b>");
                string outMat = catalog.GetMaterialName(spec.OutputMaterialId);
                double tempC = gm != null ? gm.TunedTempC : spec.OutputTempC;
                lines.Add($"<b>产出物质：</b><color=#86EFAC>{outMat}</color>  |  <b>喷发温度：</b><color=#FB923C>{tempC:0.#}°C</color>（原始 {spec.OutputTempC:0.#}°C）");
            }
            else
            {
                lines.Add($"<b>ID：</b>{cap.GeyserId}  |  数量：<b>{cap.Count:0.#} 座</b>");
            }

            double rateGs = cap.EruptionRateGs > 0 ? cap.EruptionRateGs : (spec?.DefaultEruptionRateGs ?? 0);
            double erDur = cap.EruptionDurationSec > 0 ? cap.EruptionDurationSec : (spec?.DefaultEruptionDurationSec ?? 0);
            double erPer = cap.EruptionPeriodSec > 0 ? cap.EruptionPeriodSec : (spec?.DefaultEruptionPeriodSec ?? 1);
            double actCyc = cap.ActiveCycles > 0 ? cap.ActiveCycles : (spec?.DefaultActiveCycles ?? 0);
            double totCyc = cap.TotalPeriodCycles > 0 ? cap.TotalPeriodCycles : (spec?.DefaultTotalPeriodCycles ?? 1);
            double dormCyc = Math.Max(0, totCyc - actCyc);

            lines.Add($"<b>喷发参数：</b>{rateGs:0.#} g/s，每 {erPer:0.#}s 喷发 {erDur:0.#}s（占空 {(erPer > 0 ? erDur / erPer * 100.0 : 0):0.#}%）");
            lines.Add($"<b>活跃周期：</b>每 {totCyc:0.#} 周期活跃 {actCyc:0.#} 周期，休眠 {dormCyc:0.#} 周期");

            if (gm != null)
            {
                double overallGs = gm.OverallKgPerCycle * 1000.0 / 600.0;
                lines.Add($"<b>全周期永续产率：</b><color=#4ADE80><b>{overallGs:0.#} g/s</b></color>（{RateFormatter.FormatRate(catalog, gm.OverallKgPerCycle, spec?.OutputMaterialId ?? "", unit)}）");
                if (gm.PhaseChanged && gm.EffectiveOutputs != null && gm.EffectiveOutputs.Count > 0)
                {
                    string splitTxt = string.Join(" + ", gm.EffectiveOutputs.Select(o => $"{catalog.GetMaterialName(o.MaterialId)} {RateFormatter.FormatRate(catalog, o.AmountPerCycle, o.MaterialId, unit)}"));
                    lines.Add($"<b>相变直出：</b><color=#FDE68A>{splitTxt}</color>");
                }
                if (gm.DormancyBufferKg > 0.1)
                    lines.Add($"<b>休眠缓冲需求：</b>{gm.DormancyBufferKg:0.#} kg");
                int tuners = cap.GeotunerCount ?? 0;
                lines.Add(tuners > 0
                    ? $"<b>地热调谐：</b>{tuners} 台（+{tuners * 20}% 产率，耗电 -{gm.GeotunerPowerW:0} W）"
                    : "<b>地热调谐：</b>未启用（0 台）");
                if (gm.ExtractableHeatKdtu > 0.1 || gm.PotentialTurbineW > 1)
                    lines.Add($"<b>热能与发电 (>125°C)：</b>+{gm.ExtractableHeatKdtu:0.##} kDTU/s  |  汽轮机潜能 <color=#38BDF8>+{gm.PotentialTurbineW:0} W</color>（约 {gm.PotentialTurbineW / 850.0:0.##} 台）");
            }

            if (!string.IsNullOrWhiteSpace(spec?.Note))
                lines.Add($"<color=#94A3B8>说明：{spec.Note}</color>");

            foreach (var line in lines)
            {
                body.AddChild(new PLabel("DetailLine")
                {
                    Text = line,
                    TextStyle = PUITuning.Fonts.TextLightStyle,
                    TextAlignment = TextAnchor.MiddleLeft,
                    FlexSize = Vector2.right
                });
            }

            dlg.AddButton("edit", "编辑参数", "打开参数编辑弹窗", PUITuning.Colors.ButtonBlueStyle);
            dlg.AddButton(PDialog.DIALOG_KEY_CLOSE, "关闭", "关闭详情窗口", PUITuning.Colors.ButtonPinkStyle);
            dlg.Show();
        }

        private void AddFoodProcessingCard(
            GameObject parent,
            CatalogRepository catalog,
            List<string> dlcs,
            Dictionary<string, double> availableMaterials,
            string selectedRecipeId,
            Action<string, int, bool> onQuickAddPlant)
        {
            var recipes = catalog.GetActiveFoodRecipes(dlcs);
            if (recipes.Count == 0) return;

            bool hasAnyFoodMaterial = recipes.Any(r =>
                !string.IsNullOrEmpty(r.PrimaryMaterialId) &&
                availableMaterials.TryGetValue(r.PrimaryMaterialId, out var v) &&
                v > 0.0001);
            if (!hasAnyFoodMaterial) return;

            string curId = !string.IsNullOrEmpty(selectedRecipeId) && recipes.Any(r => r.Id == selectedRecipeId)
                ? selectedRecipeId
                : FoodAndRanchPlanner.SelectDefaultFoodRecipeId(catalog, availableMaterials, dlcs);
            var recipe = recipes.FirstOrDefault(r => r.Id == curId) ?? recipes[0];
            var chain = FoodAndRanchPlanner.ComputeFoodProcessingChain(catalog, recipe, availableMaterials);
            if (chain == null) return;

            bool isWb = ReferenceEquals(parent, _rightContainer) && _activeTab == PlannerTab.Workbench;

            var card = PlannerUiKit.CreateCard("FoodProcCard", !chain.AllSupplied && chain.PotentialPortionsPerCycle > 0.001 ? PlannerUiKit.BgWarnCard : PlannerUiKit.BgCard);
            var hdr = CreateHRow("FoodHdr");
            hdr.AddChild(PlannerUiKit.MakeLeftLabel("T", "<b><color=#FACC15>食物后续配方加工与配料缺口</color></b>"));
            string qLbl = recipe.Quality >= 0 ? $"+{recipe.Quality}" : recipe.Quality.ToString();
            string recBtnLbl = recipe.Name.Contains("(+") ? $"{ShortLabel(recipe.Name, 16)} ▼" : $"{recipe.Name}({qLbl}) ▼";
            hdr.AddChild(MakeTinyBtn("PickFoodRec", recBtnLbl, () =>
            {
                var choices = recipes.Select(r =>
                {
                    double avail = availableMaterials.TryGetValue(r.PrimaryMaterialId ?? "", out var av) ? av : 0;
                    string mark = avail > 0.0001 ? "[有主料] " : "";
                    string rq = r.Quality >= 0 ? $"+{r.Quality}" : r.Quality.ToString();
                    string rTitle = r.Name.Contains("(+") ? r.Name : $"{r.Name} ({rq})";
                    return new SelectChoice
                    {
                        Value = r.Id,
                        Label = $"{mark}{rTitle} · {r.KcalPerUnit:0} kcal",
                        Description = $"{r.CookedIn} · {r.IngredientsSummary}"
                    };
                }).ToList();
                OptionSelectDialog.Show(gameObject, "选择食物后续加工配方", choices, recipe.Id, ch =>
                {
                    if (isWb) _wbFoodRecipeId = ch.Value;
                    else _ranchFoodRecipeId = ch.Value;
                    RefreshAll();
                });
            }));
            card.AddChild(hdr);

            string primName = catalog.GetMaterialName(recipe.PrimaryMaterialId);
            string primUnit = string.IsNullOrEmpty(recipe.PrimaryUnitLabel) ? "kg" : recipe.PrimaryUnitLabel;
            card.AddChild(PlannerUiKit.MakeLeftLabel("F1",
                $"成品 ({recipe.CookedIn})：<b>{chain.PotentialPortionsPerCycle:0.##} 份/周期</b> · 主料 {primName} {chain.PrimaryAvailable:0.##} {primUnit}"));
            card.AddChild(PlannerUiKit.MakeLeftLabel("F2",
                $"满额热量：<b><color=#4ADE80>{Math.Round(chain.PotentialKcalPerCycle):N0} kcal/周期</color></b>（养 <b><color=#FACC15>{chain.PotentialDupesFed:0.0} 人</color></b>）" +
                (!chain.AllSupplied && chain.PotentialPortionsPerCycle > 0.001
                    ? $" · <color=#F87171>受配料限产 {Math.Round(chain.ConstrainedKcalPerCycle):N0} kcal</color>"
                    : " · <color=#4ADE80>配料齐全</color>")));

            foreach (var req in chain.OtherRequirements)
            {
                var capReq = req;
                string mName = catalog.GetMaterialName(capReq.Ingredient.MaterialId);
                string role = capReq.Ingredient.Role == "fuel" ? "燃料" : "配料";
                var rRow = CreateHRow($"FIng_{capReq.Ingredient.MaterialId}");
                string statusTxt = capReq.DeficitPerCycle <= 0.001
                    ? "<color=#4ADE80>已满足</color>"
                    : $"<color=#F87171>缺 {capReq.DeficitPerCycle:0.##} {capReq.Ingredient.UnitLabel}</color>";
                string sugTxt = capReq.DeficitPerCycle > 0.001 && !string.IsNullOrEmpty(capReq.SuggestedPlantName) && capReq.SuggestedPlantDomesticCount.HasValue
                    ? $" (需{capReq.SuggestedPlantDomesticCount}株培育/野生{capReq.SuggestedPlantWildCount}株)"
                    : "";
                rRow.AddChild(PlannerUiKit.MakeLeftLabel("L", $"  • [{role}] {mName}：需 {capReq.RequiredPerCycle:0.##} / 已供 {capReq.AvailablePerCycle:0.##} → {statusTxt}{sugTxt}"));
                if (onQuickAddPlant != null && capReq.DeficitPerCycle > 0.001 && !string.IsNullOrEmpty(capReq.SuggestedPlantId) && capReq.SuggestedPlantDomesticCount.GetValueOrDefault() > 0)
                {
                    rRow.AddChild(MakeTinyBtn("AddFoodPlt", $"+补种{capReq.SuggestedPlantDomesticCount}株", () =>
                    {
                        onQuickAddPlant(capReq.SuggestedPlantId, capReq.SuggestedPlantDomesticCount.Value, false);
                    }));
                }
                card.AddChild(rRow);
            }

            card.AddTo(parent);
        }

        private void ShowCritterStartupModal(
            CatalogRepository catalog,
            CritterSpec spec,
            double count,
            bool tameHappy,
            bool aquaticGroomed,
            string eggMode,
            string incubationBoost,
            string seaquineMilkMode,
            double happinessBonus)
        {
            var sim = FoodAndRanchPlanner.SimulateCritterStartupToSteadyState(
                catalog, spec, count, tameHappy, aquaticGroomed, eggMode, incubationBoost, seaquineMilkMode, happinessBonus);
            var lines = new List<string>
            {
                $"<b><color=#38BDF8>{spec.Name}</color></b> 目标编队：<b>{sim.TargetCount} 只</b> · 有效孵化：<b>{sim.EffectiveIncubationCycles:0.#} 周期</b> · 幼年：{sim.BabyCycles:0.#} 周期 · 成年寿命：{sim.AdultLifespanCycles:0.#} 周期"
            };
            if (!string.IsNullOrEmpty(sim.ReasonIfBlocked))
                lines.Add($"<color=#FB923C>说明：{sim.ReasonIfBlocked}</color>");
            if (sim.FirstAdultCycle.HasValue)
                lines.Add($"• 首个成年体就位：第 <b>{sim.FirstAdultCycle.Value:0.#}</b> 周期");
            if (sim.FirstOffspringEggCycle.HasValue)
                lines.Add($"• 首枚子代产蛋：第 <b>{sim.FirstOffspringEggCycle.Value:0.#}</b> 周期");
            if (sim.TargetAdultsReachedCycle.HasValue)
                lines.Add($"• 扩繁满编 ({sim.TargetCount} 只)：第 <b><color=#FACC15>{sim.TargetAdultsReachedCycle.Value:0.#}</color></b> 周期（中途老死补种 {sim.OldAgeDeathsDuringRamp} 次）");
            if (sim.FirstExcessOutputCycle.HasValue)
                lines.Add($"• 首次多余产肉/煎蛋/卵浆出货：第 <b>{sim.FirstExcessOutputCycle.Value:0.#}</b> 周期");
            if (sim.SteadyStateCycle.HasValue)
                lines.Add($"• <b><color=#4ADE80>达到全额稳态产出：第 {sim.SteadyStateCycle.Value:0.#} 周期</color></b>");
            if (sim.StarvingBufferCritters > 0.1)
                lines.Add($"• 饿死房稳态滞留活体：约 <b>{sim.StarvingBufferCritters:0.#} 只</b>");
            if (sim.BinBufferEggs > 0.1)
                lines.Add($"• 存储箱稳态失活滞留蛋：约 <b>{sim.BinBufferEggs:0.#} 枚</b>（10周期失活 + >71.1°C 自熟煎蛋）");

            if (sim.Stages.Count > 0)
            {
                lines.Add("<b><color=#E2E8F0>阶段时间线分解：</color></b>");
                foreach (var st in sim.Stages)
                    lines.Add($"  [{st.StartCycle:0.#}c → {st.EndCycle:0.#}c] <b>{st.Label}</b>  <color=#94A3B8>({st.Note})</color>");
            }

            InfoModalDialog.Show(gameObject, $"从 1 枚蛋到稳态启动仿真 - {spec.Name}", lines);
        }

        // ==================== UI PRIMITIVES ====================
        private void ClearChildren(GameObject container)
        {
            if (container == null) return;
            for (int i = container.transform.childCount - 1; i >= 0; i--)
            {
                var child = container.transform.GetChild(i).gameObject;
                child.SetActive(false);
                child.transform.SetParent(null, false);
                Destroy(child);
            }
        }

        private static PPanel CreateCard(string name) => PlannerUiKit.CreateCard(name);

        private static PPanel CreateHRow(string name) => PlannerUiKit.CreateHRow(name);

        private static PPanel CreateFlowRow(string name) => PlannerUiKit.CreateFlowRow(name);

        private void AddSectionHeader(GameObject parent, string title, string btnText, System.Action onClick)
        {
            var row = new PPanel($"Sec_{title}")
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                BackColor = PlannerUiKit.BgSectionHdr,
                Spacing = 8,
                Margin = new RectOffset(8, 8, 5, 5),
                FlexSize = Vector2.right
            };
            row.OnRealize += PlannerUiKit.LockHorizontalFlex;
            row.AddChild(PlannerUiKit.MakeLeftLabel("SecLbl", $"<b><color=#38BDF8>| {title}</color></b>", title, wrap: false));
            if (!string.IsNullOrEmpty(btnText))
                row.AddChild(MakeSmallBtn("SecAdd", btnText, onClick));
            row.AddTo(parent);
        }

        private void AddInfoCard(GameObject parent, string title, string[] lines, Color? bgColor = null, string titleColor = "#E2E8F0")
        {
            var card = PlannerUiKit.CreateCard($"Card_{title}", bgColor);
            card.AddChild(PlannerUiKit.MakeLeftLabel("CardTitle", $"<b><color={titleColor}>{title}</color></b>", wrap: false));
            foreach (var line in lines)
            {
                if (string.IsNullOrEmpty(line)) continue;
                card.AddChild(PlannerUiKit.MakeLeftLabel("Line", line));
            }
            card.AddTo(parent);
        }

        private static void UpdateDynamicButtonText(GameObject btnGo, string text)
        {
            if (btnGo == null) return;
            var txt = btnGo.GetComponentInChildren<LocText>(true);
            if (txt == null) return;
            txt.SetText(text);
            txt.ForceMeshUpdate();
            var le = btnGo.GetComponent<LayoutElement>();
            if (le != null)
            {
                float prefW = Mathf.Ceil(txt.preferredWidth) + 22f;
                le.minWidth = prefW;
                le.preferredWidth = prefW;
            }
            LayoutRebuilder.ForceRebuildLayoutImmediate(btnGo.GetComponent<RectTransform>());
        }

        private static PButton MakeSmallBtn(string name, string text, System.Action onClick)
        {
            return new PButton(name)
            {
                Text = text,
                Margin = new RectOffset(8, 8, 4, 4),
                FlexSize = Vector2.zero,
                OnClick = _ => onClick?.Invoke()
            }.SetKleiBlueStyle();
        }

        private static PButton MakeTinyBtn(string name, string text, System.Action onClick, bool danger = false)
        {
            var btn = new PButton(name)
            {
                Text = text,
                Margin = new RectOffset(6, 6, 2, 2),
                FlexSize = Vector2.zero,
                OnClick = _ => onClick?.Invoke()
            };
            return danger ? btn.SetKleiPinkStyle() : btn.SetKleiBlueStyle();
        }

        internal static string BuildBuildingSearchText(CatalogRepository catalog, BuildingRecipe b)
        {
            var sb = new System.Text.StringBuilder();
            sb.Append(b.Name).Append(' ').Append(b.EnName).Append(' ').Append(b.Id).Append(' ');
            sb.Append(b.MachineName).Append(' ').Append(b.MachineGroup).Append(' ').Append(b.RecipeLabel).Append(' ');
            sb.Append(b.Category).Append(' ').Append(b.Dlc).Append(' ').Append(b.Note).Append(' ');
            if (b.Inputs != null)
            {
                foreach (var inp in b.Inputs)
                {
                    sb.Append(inp.MaterialId).Append(' ').Append(catalog.GetMaterialName(inp.MaterialId)).Append(' ');
                    if (catalog.AllMaterials.TryGetValue(inp.MaterialId, out var mm))
                        sb.Append(mm.EnName).Append(' ');
                }
            }
            if (b.Outputs != null)
            {
                foreach (var o in b.Outputs)
                {
                    sb.Append(o.MaterialId).Append(' ').Append(catalog.GetMaterialName(o.MaterialId)).Append(' ');
                    if (catalog.AllMaterials.TryGetValue(o.MaterialId, out var mm))
                        sb.Append(mm.EnName).Append(' ');
                }
            }
            if (b.FoodSpec != null)
            {
                sb.Append(b.FoodSpec.FoodName).Append(' ').Append(b.FoodSpec.EnFoodName).Append(' ');
            }
            if (b.FuelOptions != null)
            {
                foreach (var f in b.FuelOptions)
                {
                    sb.Append(f.MaterialId).Append(' ').Append(f.Label).Append(' ').Append(catalog.GetMaterialName(f.MaterialId)).Append(' ');
                    if (catalog.AllMaterials.TryGetValue(f.MaterialId, out var fm))
                        sb.Append(fm.EnName).Append(' ');
                }
            }
            // Common ONI player aliases so searching "油" / "榨油机" / "卵浆" / "相变" always finds matching machines
            if (!string.IsNullOrEmpty(b.Id))
            {
                if (b.Id.StartsWith("plant_pulverizer", StringComparison.OrdinalIgnoreCase))
                    sb.Append("榨油机 压榨 植物油 油 粉碎机 ");
                else if (b.Id.IndexOf("ovolene", StringComparison.OrdinalIgnoreCase) >= 0 || b.Id.IndexOf("brackwax", StringComparison.OrdinalIgnoreCase) >= 0)
                    sb.Append("提炼器 分离器 卵浆 鱼子酱 粘蛋白 乳脂 咸乳 ");
                else if (b.Id.IndexOf("oil", StringComparison.OrdinalIgnoreCase) >= 0 || b.Id.IndexOf("petroleum", StringComparison.OrdinalIgnoreCase) >= 0)
                    sb.Append("油 原油 石油 炼油 ");
                else if (b.Id.IndexOf("boiler", StringComparison.OrdinalIgnoreCase) >= 0 || b.Category == "thermal_phase")
                    sb.Append("相变 蒸发 煮沸 沸腾 冷凝 裂解 ");
            }
            return sb.ToString();
        }

        internal static string BuildCritterSearchText(CatalogRepository catalog, CritterSpec c)
        {
            var sb = new System.Text.StringBuilder();
            sb.Append(c.Name).Append(' ').Append(c.EnName).Append(' ').Append(c.Id).Append(' ').Append(c.Dlc).Append(' ');
            if (c.Diets != null)
            {
                foreach (var d in c.Diets)
                {
                    sb.Append(d.Label).Append(' ');
                    if (d.Input != null) sb.Append(catalog.GetMaterialName(d.Input.MaterialId)).Append(' ').Append(d.Input.MaterialId).Append(' ');
                    if (d.LivePlant != null) sb.Append(d.LivePlant.PlantName).Append(' ').Append(d.LivePlant.EnPlantName).Append(' ');
                    if (d.Outputs != null)
                        foreach (var o in d.Outputs) sb.Append(catalog.GetMaterialName(o.MaterialId)).Append(' ').Append(o.MaterialId).Append(' ');
                }
            }
            if (c.ShearingOutputs != null)
                foreach (var sh in c.ShearingOutputs) sb.Append(catalog.GetMaterialName(sh.MaterialId)).Append(' ').Append(sh.MaterialId).Append(' ');
            return sb.ToString();
        }

        internal static string BuildPlantSearchText(CatalogRepository catalog, PlantSpec p)
        {
            var sb = new System.Text.StringBuilder();
            sb.Append(p.Name).Append(' ').Append(p.EnName).Append(' ').Append(p.Id).Append(' ').Append(p.Category).Append(' ').Append(p.Dlc).Append(' ');
            if (p.Inputs != null)
                foreach (var i in p.Inputs) sb.Append(catalog.GetMaterialName(i.MaterialId)).Append(' ').Append(i.MaterialId).Append(' ');
            if (p.Outputs != null)
                foreach (var o in p.Outputs) sb.Append(catalog.GetMaterialName(o.MaterialId)).Append(' ').Append(o.MaterialId).Append(' ');
            return sb.ToString();
        }

        internal static string BuildGeyserSearchText(CatalogRepository catalog, GeyserSpec g)
        {
            var sb = new System.Text.StringBuilder();
            sb.Append(g.Name).Append(' ').Append(g.EnName).Append(' ').Append(g.Id).Append(' ').Append(g.Category).Append(' ').Append(g.Dlc).Append(' ');
            sb.Append(catalog.GetMaterialName(g.OutputMaterialId)).Append(' ').Append(g.OutputMaterialId).Append(' ');
            if (g.Id == "salt_water_geyser" || g.Id == "cool_salt_slush_geyser" || g.Id == "cool_slush_geyser" || g.Id == "polluted_water_vent" || g.Id == "water_geyser")
                sb.Append("蒸汽 盐 相变 调谐 泥土 ");
            return sb.ToString();
        }

        private static List<PickerOption> BuildBuildingPickerOptions(CatalogRepository catalog, List<string> dlcs)
        {
            // Collapse multi-recipe buildings by MachineGroup so each physical machine (or thermal phase class)
            // appears once in the picker; users choose the specific recipe on the card after adding.
            var buckets = new List<List<BuildingRecipe>>();
            var bucketMap = new Dictionary<string, List<BuildingRecipe>>(StringComparer.OrdinalIgnoreCase);
            foreach (var b in catalog.GetActiveBuildings(dlcs))
            {
                string key = !string.IsNullOrEmpty(b.MachineGroup) ? "grp:" + b.MachineGroup : "id:" + b.Id;
                if (!bucketMap.TryGetValue(key, out var list))
                {
                    list = new List<BuildingRecipe>();
                    bucketMap[key] = list;
                    buckets.Add(list);
                }
                list.Add(b);
            }

            var result = new List<PickerOption>(buckets.Count);
            foreach (var items in buckets)
            {
                var rep = items[0];
                bool isMulti = items.Count > 1;
                var tags = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                var searchSb = new System.Text.StringBuilder();
                foreach (var it in items)
                {
                    if (it.PowerW < 0) tags.Add("gen");
                    else if (it.PowerW > 0) tags.Add("cons");
                    if (!string.IsNullOrEmpty(it.SupportCategory)) tags.Add("u60");
                    if (it.LogisticsSpec != null) tags.Add("logistics");
                    if (!string.IsNullOrEmpty(it.MachineGroup)) tags.Add("multi_recipe");
                    searchSb.Append(BuildBuildingSearchText(catalog, it)).Append(' ');
                }

                string machineName = !string.IsNullOrEmpty(rep.MachineName)
                    ? rep.MachineName
                    : PlannerUiKit.CleanCnName(rep.Name, 24);
                string title;
                string subtitle;
                if (isMulti)
                {
                    title = $"{machineName} [{items.Count}配方]";
                    var preview = items.Take(3)
                        .Select(it =>
                        {
                            string lbl = !string.IsNullOrEmpty(it.RecipeLabel) ? it.RecipeLabel : it.Name;
                            int pIdx = lbl.IndexOf('(');
                            if (pIdx > 0) lbl = lbl.Substring(0, pIdx).Trim();
                            return ShortLabel(lbl, 12);
                        })
                        .Where(s => !string.IsNullOrEmpty(s));
                    string previewStr = string.Join(" / ", preview);
                    string ellipsis = items.Count > 3 ? " 等" : "";
                    subtitle = $"加入后在卡片切换配方 · {previewStr}{ellipsis}";
                }
                else
                {
                    title = rep.Name;
                    subtitle = $"{rep.EnName} · {(rep.PowerW < 0 ? $"发电+{Math.Abs(rep.PowerW)}W" : $"{rep.PowerW}W")} · {rep.HeatKdtu:0.#}kDTU";
                }

                string parentKey = !string.IsNullOrEmpty(rep.MachineGroup) ? "grp:" + rep.MachineGroup : "id:" + rep.Id;
                bool hasFuelChoices = items.Any(it => it.FuelOptions != null && it.FuelOptions.Count > 1);
                string primarySearch = $"{machineName} {rep.Name} {rep.EnName} {rep.MachineGroup} {rep.Id}";

                result.Add(new PickerOption
                {
                    Id = rep.Id,
                    Title = title,
                    Subtitle = subtitle,
                    Category = rep.Category ?? "utility",
                    Dlc = rep.Dlc ?? "base",
                    ExtraTag = string.Join(",", tags),
                    SearchText = searchSb.ToString(),
                    SearchParentKey = (isMulti || hasFuelChoices) ? parentKey : null,
                    PrimarySearchText = (isMulti || hasFuelChoices) ? primarySearch : null
                });

                // Search-only direct recipe & fuel shortcuts so searching a material adds the matching recipe directly
                if (isMulti)
                {
                    foreach (var it in items)
                    {
                        string recLbl = it.FoodSpec != null
                            ? $"喂食 {it.FoodSpec.FoodName}"
                            : (!string.IsNullOrEmpty(it.RecipeLabel) ? it.RecipeLabel : it.Name);
                        string ioDesc = it.FoodSpec != null
                            ? $"{it.FoodSpec.MassKgPerCycle:0.#}kg ({Math.Round(it.FoodSpec.KcalPerCycle):N0}kcal) → 树液 {(it.Outputs?.FirstOrDefault()?.AmountPerCycle ?? 0):0.#}kg/c"
                            : $"{(it.PowerW < 0 ? $"发电+{Math.Abs(it.PowerW)}W" : $"{it.PowerW}W")} · {it.HeatKdtu:0.#}kDTU";
                        var itTags = new List<string>();
                        if (it.PowerW < 0) itTags.Add("gen");
                        else if (it.PowerW > 0) itTags.Add("cons");
                        if (!string.IsNullOrEmpty(it.SupportCategory)) itTags.Add("u60");
                        if (it.LogisticsSpec != null) itTags.Add("logistics");
                        if (!string.IsNullOrEmpty(it.MachineGroup)) itTags.Add("multi_recipe");

                        result.Add(new PickerOption
                        {
                            Id = it.Id,
                            Title = $"{machineName} · {recLbl}",
                            Subtitle = $"[直达配方] {ioDesc}",
                            Category = it.Category ?? "utility",
                            Dlc = it.Dlc ?? "base",
                            ExtraTag = string.Join(",", itTags),
                            SearchText = BuildBuildingSearchText(catalog, it),
                            SearchOnly = true,
                            SearchChildOfKey = parentKey
                        });

                        if (it.FuelOptions != null && it.FuelOptions.Count > 1)
                        {
                            foreach (var fuel in it.FuelOptions)
                            {
                                string fuelName = catalog.GetMaterialName(fuel.MaterialId);
                                result.Add(new PickerOption
                                {
                                    Id = it.Id,
                                    SelectedFuelId = fuel.MaterialId,
                                    Title = $"{machineName} · {recLbl}（燃料：{fuelName}）",
                                    Subtitle = $"[直达燃料] {fuelName} {fuel.AmountPerCycle:0.#} kg/c",
                                    Category = it.Category ?? "utility",
                                    Dlc = it.Dlc ?? "base",
                                    ExtraTag = string.Join(",", itTags),
                                    SearchText = $"{BuildBuildingSearchText(catalog, it)} {fuelName} {fuel.MaterialId} {fuel.Label}",
                                    SearchOnly = true,
                                    SearchChildOfKey = parentKey
                                });
                            }
                        }
                    }
                }
                else if (rep.FuelOptions != null && rep.FuelOptions.Count > 1)
                {
                    foreach (var fuel in rep.FuelOptions)
                    {
                        string fuelName = catalog.GetMaterialName(fuel.MaterialId);
                        result.Add(new PickerOption
                        {
                            Id = rep.Id,
                            SelectedFuelId = fuel.MaterialId,
                            Title = $"{rep.Name} · 燃料：{fuelName}",
                            Subtitle = $"[直达燃料] {fuelName} {fuel.AmountPerCycle:0.#} kg/c",
                            Category = rep.Category ?? "utility",
                            Dlc = rep.Dlc ?? "base",
                            ExtraTag = string.Join(",", tags),
                            SearchText = $"{BuildBuildingSearchText(catalog, rep)} {fuelName} {fuel.MaterialId} {fuel.Label}",
                            SearchOnly = true,
                            SearchChildOfKey = parentKey
                        });
                    }
                }
            }
            return result;
        }

        private static List<PickerOption> BuildCritterPickerOptions(CatalogRepository catalog, List<string> dlcs)
        {
            var list = new List<PickerOption>();
            foreach (var c in catalog.GetActiveCritters(dlcs))
            {
                var tags = new List<string>();
                if (c.MeatKgPerDeath > 0) tags.Add("meat");
                if (c.ShearingOutputs != null && c.ShearingOutputs.Count > 0) tags.Add("shear");
                if (c.EggsPerCycleHappy > 0) tags.Add("eggs");
                if (c.Diets != null && c.Diets.Any(d => d.LivePlant != null)) tags.Add("live_plant");
                string tagStr = string.Join(",", tags);
                bool hasMultiDiets = c.Diets != null && c.Diets.Count > 1;
                string parentKey = "crt:" + c.Id;

                list.Add(new PickerOption
                {
                    Id = c.Id,
                    Title = c.Name,
                    Subtitle = $"{c.EnName} · {(c.IsAquatic ? "水生" : "陆生")} · {c.TilesPerCritter}格/只 · 蛋{c.EggsPerCycleHappy:0.##}/周期",
                    Category = c.IsAquatic ? "aquatic" : "land",
                    Dlc = c.Dlc ?? "base",
                    ExtraTag = tagStr,
                    SearchText = BuildCritterSearchText(catalog, c),
                    SearchParentKey = hasMultiDiets ? parentKey : null,
                    PrimarySearchText = hasMultiDiets ? $"{c.Name} {c.EnName} {c.Id}" : null
                });

                if (hasMultiDiets)
                {
                    foreach (var d in c.Diets)
                    {
                        var dietSb = new System.Text.StringBuilder();
                        dietSb.Append(c.Name).Append(' ').Append(c.EnName).Append(' ').Append(c.Id).Append(' ').Append(d.Label).Append(' ');
                        if (d.Input != null)
                        {
                            dietSb.Append(catalog.GetMaterialName(d.Input.MaterialId)).Append(' ').Append(d.Input.MaterialId).Append(' ');
                            if (catalog.AllMaterials.TryGetValue(d.Input.MaterialId, out var dm))
                                dietSb.Append(dm.EnName).Append(' ');
                        }
                        if (d.LivePlant != null)
                            dietSb.Append(d.LivePlant.PlantName).Append(' ').Append(d.LivePlant.EnPlantName).Append(' ');
                        if (d.Outputs != null)
                        {
                            foreach (var o in d.Outputs)
                            {
                                dietSb.Append(catalog.GetMaterialName(o.MaterialId)).Append(' ').Append(o.MaterialId).Append(' ');
                                if (catalog.AllMaterials.TryGetValue(o.MaterialId, out var om))
                                    dietSb.Append(om.EnName).Append(' ');
                            }
                        }
                        list.Add(new PickerOption
                        {
                            Id = c.Id,
                            MatchedDietId = d.Id,
                            Title = $"{c.Name} · {d.Label}",
                            Subtitle = $"[直达食谱] {(c.IsAquatic ? "水生" : "陆生")} · {c.TilesPerCritter}格/只",
                            Category = c.IsAquatic ? "aquatic" : "land",
                            Dlc = !string.IsNullOrEmpty(d.Dlc) ? d.Dlc : (c.Dlc ?? "base"),
                            ExtraTag = tagStr,
                            SearchText = dietSb.ToString(),
                            SearchOnly = true,
                            SearchChildOfKey = parentKey
                        });
                    }
                }
            }
            return list;
        }

        private static List<PickerOption> BuildPlantPickerOptions(CatalogRepository catalog, List<string> dlcs)
        {
            return catalog.GetActivePlants(dlcs).Select(p =>
            {
                bool canPot = WorkbenchCalculator.CanPlantUseFlowerPot(catalog, p);
                var tags = new List<string>();
                if (p.Inputs == null || p.Inputs.Count == 0) tags.Add("no_input");
                if (p.Inputs != null && p.Inputs.Any(i => catalog.AllMaterials.TryGetValue(i.MaterialId, out var m) && m.State == "liquid")) tags.Add("liquid_in");
                if (p.Outputs != null && p.Outputs.Any(o => catalog.AllMaterials.TryGetValue(o.MaterialId, out var m) && (m.UnitType == "kcal" || m.Category == "食物"))) tags.Add("food");
                string tempStr = catalog.Raw.PlantEnvSpecs != null && catalog.Raw.PlantEnvSpecs.TryGetValue(p.Id, out var env)
                    ? $" · {env.MinTempC:0.#}~{env.MaxTempC:0.#}°C"
                    : "";
                return new PickerOption
                {
                    Id = p.Id,
                    Title = p.Name,
                    Subtitle = $"{p.EnName} · {(p.WildOnly ? "仅野生" : (canPot ? "支持花盆" : "需培育"))}{tempStr}",
                    Category = p.WildOnly ? "wild_only" : (canPot ? "pot" : "domestic"),
                    Dlc = p.Dlc ?? "base",
                    ExtraTag = string.Join(",", tags),
                    SearchText = BuildPlantSearchText(catalog, p)
                };
            }).ToList();
        }

        private static List<PickerOption> BuildGeyserPickerOptions(CatalogRepository catalog, List<string> dlcs)
        {
            return catalog.GetActiveGeysers(dlcs).Select(g =>
            {
                var tags = new List<string>();
                if (g.OutputTempC > 130) tags.Add("hot");
                if (g.TwoStageDrill != null) tags.Add("drill");
                return new PickerOption
                {
                    Id = g.Id,
                    Title = g.Name,
                    Subtitle = $"{g.EnName} · {g.OutputTempC}°C · {g.DefaultEruptionRateGs}g/s",
                    Category = g.Category ?? "water",
                    Dlc = g.Dlc ?? "base",
                    ExtraTag = string.Join(",", tags),
                    SearchText = BuildGeyserSearchText(catalog, g)
                };
            }).ToList();
        }

        private static bool IsPresetMassMaterial(CatalogRepository catalog, string materialId)
        {
            if (catalog == null || string.IsNullOrEmpty(materialId)) return true;
            if (!catalog.AllMaterials.TryGetValue(materialId, out var mat)) return true;
            return string.IsNullOrEmpty(mat.UnitType) || mat.UnitType == "mass";
        }

        private static string GetPresetUnitLabel(CatalogRepository catalog, string materialId, string timeUnit)
        {
            if (catalog != null && !string.IsNullOrEmpty(materialId) && catalog.AllMaterials.TryGetValue(materialId, out var mat))
            {
                if (mat.UnitType == "power_bank") return "个/周期";
                if (mat.UnitType == "radbolt") return "粒子/周期";
                if (mat.UnitType == "kcal") return "kcal/周期";
                if (mat.UnitType == "unit") return "个/周期";
            }
            return timeUnit == "g_per_sec" ? "g/s" : "kg/周期";
        }

        private static double PresetAmountToDisplay(CatalogRepository catalog, double amountPerCycle, string materialId, string timeUnit)
        {
            if (timeUnit == "g_per_sec" && IsPresetMassMaterial(catalog, materialId))
                return Math.Round((amountPerCycle * 1000.0) / 600.0, 2);
            return Math.Round(amountPerCycle, 2);
        }

        private static double DisplayToPresetAmount(CatalogRepository catalog, double displayVal, string materialId, string timeUnit)
        {
            if (displayVal <= 0) return 0;
            if (timeUnit == "g_per_sec" && IsPresetMassMaterial(catalog, materialId))
                return (displayVal * 600.0) / 1000.0;
            return displayVal;
        }

        private static List<PickerOption> BuildMaterialPickerOptions(CatalogRepository catalog, List<string> dlcs)
        {
            return catalog.GetActiveMaterials(dlcs).Select(m =>
            {
                string stateCat = string.IsNullOrEmpty(m.State) ? "special" : m.State;
                string stateLabel = stateCat == "gas" ? "气体" : stateCat == "liquid" ? "液体" : stateCat == "solid" ? "固体" : "特殊";
                return new PickerOption
                {
                    Id = m.Id,
                    Title = m.Name,
                    Subtitle = $"{m.EnName} · {stateLabel}{(string.IsNullOrEmpty(m.Category) ? "" : $" · {m.Category}")}",
                    Category = stateCat,
                    Dlc = m.Dlc ?? "base",
                    ExtraTag = m.UnitType ?? "mass",
                    SearchText = $"{m.Name} {m.EnName} {m.Id} {m.Category} {stateLabel}"
                };
            }).ToList();
        }

        private static List<PickerCategoryFilter> BuildMaterialCategoryFilters()
        {
            return new List<PickerCategoryFilter>
            {
                new PickerCategoryFilter { Key = "all", Label = "全部物质" },
                new PickerCategoryFilter { Key = "gas", Label = "气体" },
                new PickerCategoryFilter { Key = "liquid", Label = "液体" },
                new PickerCategoryFilter { Key = "solid", Label = "固体" },
                new PickerCategoryFilter { Key = "special", Label = "特殊/食物" }
            };
        }

        private void RenderPresetFlowsSection(
            CatalogRepository catalog,
            UserModuleStore store,
            UserCustomModule mod,
            WorkbenchAnalysis analysis,
            Dictionary<string, BuildingRecipe> bldMap,
            List<string> dlcs,
            string timeUnit)
        {
            if (_hidePresetSection)
                return;

            var presetCard = PlannerUiKit.CreateCard("PresetFlowsCard");
            var hdrRow = CreateFlowRow("PresetHdrRow");
            hdrRow.AddChild(new PLabel("PresetTitle")
            {
                Text = $"<b>预设外部输入/输出 ({mod.PresetFlows.Count})</b>",
                TextStyle = PUITuning.Fonts.TextLightStyle
            });

            void OpenAddPresetFlow(string dir)
            {
                string dirLabel = dir == "input" ? "预设输入" : "目标输出";
                var matOpts = BuildMaterialPickerOptions(catalog, dlcs);
                EntityPickerDialog.Show(gameObject, $"添加{dirLabel}物质", matOpts, opt =>
                {
                    string unitLbl = GetPresetUnitLabel(catalog, opt.Id, timeUnit);
                    double defaultDisplay = timeUnit == "g_per_sec" && IsPresetMassMaterial(catalog, opt.Id) ? 1000 : 600;
                    NumberInputDialog.Show(
                        gameObject,
                        $"设置{dirLabel}速率",
                        $"{opt.Title} ({unitLbl})：",
                        defaultDisplay,
                        0.01,
                        1000000,
                        val =>
                        {
                            double canonical = DisplayToPresetAmount(catalog, val, opt.Id, timeUnit);
                            var created = new ModulePresetFlow
                            {
                                Id = $"pf-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{Guid.NewGuid().ToString("N").Substring(0, 4)}",
                                Direction = dir,
                                MaterialId = opt.Id,
                                AmountPerCycle = canonical
                            };
                            mod.PresetFlows.Add(created);
                            _selectedPresetFilterId = created.Id;
                            _hidePresetSection = false;
                            store.Save();
                            SetStatus($"已添加{dirLabel}：{opt.Title} {RateFormatter.FormatRate(catalog, canonical, opt.Id, timeUnit)}。");
                            RefreshAll();
                        });
                }, "下一步", BuildMaterialCategoryFilters());
            }

            hdrRow.AddChild(MakeTinyBtn("AddPresetInBtn", "+预设输入", () => OpenAddPresetFlow("input")));
            hdrRow.AddChild(MakeTinyBtn("AddPresetOutBtn", "+目标输出", () => OpenAddPresetFlow("output")));
            hdrRow.AddChild(MakeTinyBtn("TogglePresetSecBtn", "隐藏此栏", () =>
            {
                _hidePresetSection = true;
                RefreshAll();
            }));
            presetCard.AddChild(hdrRow);

            presetCard.AddChild(PlannerUiKit.MakeLeftLabel(
                "PresetHint",
                "<color=#94A3B8>作为外部边界目标驱动自动效率/功耗与进度；最终净收支与基地总账仍按真实建筑/动植物核算。</color>",
                wrap: true));

            foreach (var pf in mod.PresetFlows.ToList())
            {
                var capPf = pf;
                bool isIn = string.Equals(capPf.Direction, "input", StringComparison.OrdinalIgnoreCase);
                string matName = catalog.GetMaterialName(capPf.MaterialId);
                string rateTxt = RateFormatter.FormatRate(catalog, capPf.AmountPerCycle, capPf.MaterialId, timeUnit);
                var st = analysis.PresetFlowStatuses?.FirstOrDefault(x => x.Id == capPf.Id);
                bool isSelected = string.Equals(_selectedPresetFilterId, capPf.Id, StringComparison.Ordinal) ||
                    (string.IsNullOrEmpty(_selectedPresetFilterId) && capPf == mod.PresetFlows.LastOrDefault());

                var rowWrap = CreateFlowRow($"PfRow_{capPf.Id}");
                rowWrap.AddChild(new PLabel($"PfTag_{capPf.Id}")
                {
                    Text = isIn
                        ? $"<color=#FACC15>[入]</color> <b>{ShortLabel(matName, 10)}</b>"
                        : $"<color=#4ADE80>[出]</color> <b>{ShortLabel(matName, 10)}</b>",
                    TextStyle = PUITuning.Fonts.TextLightStyle
                });
                rowWrap.AddChild(MakeTinyBtn($"PfVal_{capPf.Id}", rateTxt, () =>
                {
                    string unitLbl = GetPresetUnitLabel(catalog, capPf.MaterialId, timeUnit);
                    double curDisp = PresetAmountToDisplay(catalog, capPf.AmountPerCycle, capPf.MaterialId, timeUnit);
                    NumberInputDialog.Show(
                        gameObject,
                        $"修改{(isIn ? "预设输入" : "目标输出")}",
                        $"{matName} ({unitLbl})：",
                        curDisp,
                        0,
                        1000000,
                        val =>
                        {
                            capPf.AmountPerCycle = DisplayToPresetAmount(catalog, val, capPf.MaterialId, timeUnit);
                            store.Save();
                            RefreshAll();
                        });
                }));
                rowWrap.AddChild(MakeTinyBtn(
                    $"PfFlt_{capPf.Id}",
                    isSelected && !_hidePresetFilter ? "<color=#38BDF8>筛选中</color>" : "筛选单位",
                    () =>
                    {
                        _selectedPresetFilterId = capPf.Id;
                        _hidePresetFilter = false;
                        RefreshAll();
                    }));
                rowWrap.AddChild(MakeTinyBtn($"PfDel_{capPf.Id}", "删", () =>
                {
                    mod.PresetFlows.Remove(capPf);
                    if (_selectedPresetFilterId == capPf.Id) _selectedPresetFilterId = null;
                    store.Save();
                    RefreshAll();
                }, true));
                presetCard.AddChild(rowWrap);

                if (st != null)
                {
                    string actTxt = RateFormatter.FormatRate(catalog, st.ActualPerCycle, capPf.MaterialId, timeUnit);
                    string remTxt = RateFormatter.FormatRate(catalog, Math.Abs(st.RemainingPerCycle), capPf.MaterialId, timeUnit);
                    string stColor = st.Status == "met" ? "#4ADE80" : (st.Status == "over" ? (isIn ? "#F87171" : "#38BDF8") : "#FACC15");
                    string stDesc = isIn
                        ? (st.Status == "met" ? $"已消化 {actTxt} · 已消化完" : st.Status == "under" ? $"已消化 {actTxt} · 剩余未消化 {remTxt}" : $"已消耗 {actTxt} · 超出预设 {remTxt}")
                        : (st.Status == "met" ? $"已产出 {actTxt} · 已达标" : st.Status == "under" ? $"已产出 {actTxt} · 仍缺口 {remTxt}" : $"已产出 {actTxt} · 超产 +{remTxt}");
                    presetCard.AddChild(PlannerUiKit.MakeLeftLabel(
                        $"PfSt_{capPf.Id}",
                        $"<color={stColor}>  └ {stDesc}</color>",
                        wrap: true));
                }
            }

            // Independently hideable Related Units Filter Bar (Buildings + Critters + Plants)
            if (mod.PresetFlows.Count > 0)
            {
                var activePf = mod.PresetFlows.FirstOrDefault(x => x.Id == _selectedPresetFilterId) ?? mod.PresetFlows.Last();
                bool isIn = string.Equals(activePf.Direction, "input", StringComparison.OrdinalIgnoreCase);
                string fMatName = catalog.GetMaterialName(activePf.MaterialId);
                var candidates = WorkbenchCalculator.FindPresetFlowCandidates(
                    catalog,
                    activePf.Direction,
                    activePf.MaterialId,
                    activePf.AmountPerCycle,
                    dlcs);
                int bldCnt = candidates.Count(c => c.Kind == "building");
                int crtCnt = candidates.Count(c => c.Kind == "critter");
                int pltCnt = candidates.Count(c => c.Kind == "plant");

                var filterHdr = CreateFlowRow("PresetFilterHdr");
                filterHdr.AddChild(new PLabel("PfFilterTitle")
                {
                    Text = $"<color=#38BDF8>关联单位筛选</color> <color=#94A3B8>({(isIn ? "消耗" : "产出")}「{ShortLabel(fMatName, 8)}」共{candidates.Count}项)</color>",
                    TextStyle = PUITuning.Fonts.TextLightStyle
                });
                filterHdr.AddChild(MakeTinyBtn("TogglePfFilterBtn", _hidePresetFilter ? "展开筛选栏" : "隐藏筛选栏", () =>
                {
                    _hidePresetFilter = !_hidePresetFilter;
                    RefreshAll();
                }));
                presetCard.AddChild(filterHdr);

                if (!_hidePresetFilter)
                {
                    void OpenCandidatePicker(string kindFilter, string titlePrefix)
                    {
                        var subset = kindFilter == "all"
                            ? candidates
                            : candidates.Where(c => c.Kind == kindFilter).ToList();
                        if (subset.Count == 0)
                        {
                            SetStatus($"当前 DLC 下暂无{(isIn ? "消耗" : "产出")}「{fMatName}」的{titlePrefix}。");
                            return;
                        }
                        var candByKey = subset.ToDictionary(c => c.Key, c => c);
                        var pickerOpts = subset.Select(c =>
                        {
                            string kindTag = c.Kind == "building" ? "建筑" : c.Kind == "critter" ? "动物" : "植物";
                            string uUnit = c.Kind == "building" ? "台" : c.Kind == "critter" ? "只" : "株";
                            string perRate = RateFormatter.FormatRate(catalog, c.RatePerUnitPerCycle, activePf.MaterialId, timeUnit);
                            return new PickerOption
                            {
                                Id = c.Key,
                                Title = $"[{kindTag}] {c.Name}",
                                Subtitle = $"单{uUnit}{(isIn ? "耗" : "产")} {perRate} · 建议×{c.SuggestedCount}{uUnit} · {c.Subtitle}",
                                Category = c.Kind,
                                Dlc = c.Dlc ?? "base",
                                ExtraTag = c.Kind,
                                SearchText = $"{c.Name} {c.Subtitle} {kindTag} {c.Id}"
                            };
                        }).ToList();

                        var catFilters = kindFilter == "all"
                            ? new List<PickerCategoryFilter>
                            {
                                new PickerCategoryFilter { Key = "all", Label = $"全部 ({subset.Count})" },
                                new PickerCategoryFilter { Key = "building", Label = $"建筑 ({bldCnt})" },
                                new PickerCategoryFilter { Key = "critter", Label = $"动物 ({crtCnt})" },
                                new PickerCategoryFilter { Key = "plant", Label = $"植物 ({pltCnt})" }
                            }
                            : null;

                        EntityPickerDialog.Show(
                            gameObject,
                            $"{(isIn ? "消耗" : "产出")}「{fMatName}」的{titlePrefix}",
                            pickerOpts,
                            opt =>
                            {
                                if (!candByKey.TryGetValue(opt.Id, out var cand)) return;
                                long ts = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
                                string rand = Guid.NewGuid().ToString("N").Substring(0, 4);
                                if (cand.Kind == "building" && bldMap.TryGetValue(cand.Id, out var bSpec))
                                {
                                    mod.Buildings.Add(new BuildingEntry
                                    {
                                        InstanceId = $"ub-{ts}-{rand}",
                                        BuildingId = bSpec.Id,
                                        Count = cand.SuggestedCount,
                                        UptimePercent = Math.Round(bSpec.DefaultUptime * 100),
                                        AutoDutyFromFlow = true,
                                        AutoDutyBasis = isIn ? "supply" : "demand",
                                        AutoDutyMaterialId = cand.IsMultiIoForDirection ? activePf.MaterialId : null,
                                        SupportEnabled = false,
                                        SupportStacks = 1
                                    });
                                    SetStatus($"已加入关联建筑：{bSpec.Name} ×{cand.SuggestedCount}（已自动开启{(isIn ? "按输入消化" : "按输出满足")}）。");
                                }
                                else if (cand.Kind == "critter" && catalog.Critters.TryGetValue(cand.Id, out var cSpec))
                                {
                                    mod.Critters.Add(new ModuleCritterItem
                                    {
                                        Uid = $"uc-{ts}-{rand}",
                                        CritterId = cSpec.Id,
                                        DietId = !string.IsNullOrEmpty(cand.DietId) ? cand.DietId : (cSpec.Diets?.FirstOrDefault()?.Id ?? ""),
                                        Count = cand.SuggestedCount,
                                        TameHappy = true,
                                        AquaticGroomed = cSpec.IsAquatic,
                                        EggMode = "hatch_meat"
                                    });
                                    SetStatus($"已加入关联动物：{cSpec.Name} ×{cand.SuggestedCount}。");
                                }
                                else if (cand.Kind == "plant" && catalog.Plants.TryGetValue(cand.Id, out var pSpec))
                                {
                                    mod.Plants.Add(new ModulePlantItem
                                    {
                                        Uid = $"up-{ts}-{rand}",
                                        PlantId = pSpec.Id,
                                        Count = cand.SuggestedCount,
                                        Wild = cand.WildOnly
                                    });
                                    SetStatus($"已加入关联植物：{pSpec.Name} ×{cand.SuggestedCount}。");
                                }
                                store.Save();
                                RefreshAll();
                            },
                            "+ 加入",
                            catFilters);
                    }

                    var filterBtns = CreateFlowRow("PresetFilterBtns");
                    filterBtns.AddChild(MakeTinyBtn("PfPickAll", $"+ 全部关联({candidates.Count}) ▼", () => OpenCandidatePicker("all", "建筑/动物/植物")));
                    if (bldCnt > 0)
                        filterBtns.AddChild(MakeTinyBtn("PfPickBld", $"+ 建筑({bldCnt}) ▼", () => OpenCandidatePicker("building", "建筑")));
                    if (crtCnt > 0)
                        filterBtns.AddChild(MakeTinyBtn("PfPickCrt", $"+ 动物({crtCnt}) ▼", () => OpenCandidatePicker("critter", "动物")));
                    if (pltCnt > 0)
                        filterBtns.AddChild(MakeTinyBtn("PfPickPlt", $"+ 植物({pltCnt}) ▼", () => OpenCandidatePicker("plant", "植物")));
                    presetCard.AddChild(filterBtns);
                }
            }

            presetCard.AddTo(_leftContainer);
        }

        private static List<PickerCategoryFilter> BuildBuildingCategoryFilters()
        {
            return new List<PickerCategoryFilter>
            {
                new PickerCategoryFilter { Key = "all", Label = "全部类别" },
                new PickerCategoryFilter { Key = "oxygen", Label = "制氧" },
                new PickerCategoryFilter { Key = "power", Label = "电力" },
                new PickerCategoryFilter { Key = "refining", Label = "精炼加工" },
                new PickerCategoryFilter { Key = "thermal_phase", Label = "热力相变" },
                new PickerCategoryFilter { Key = "food", Label = "烹饪食品" },
                new PickerCategoryFilter { Key = "ranching_farm", Label = "养殖农业" },
                new PickerCategoryFilter { Key = "science_rad", Label = "科研辐射" },
                new PickerCategoryFilter { Key = "bionic", Label = "仿生" },
                new PickerCategoryFilter { Key = "aquatic_prehistoric", Label = "水生/史前" },
                new PickerCategoryFilter { Key = "logistics", Label = "物流泵送" },
                new PickerCategoryFilter { Key = "utility", Label = "控温杂项" }
            };
        }

        private static List<PickerCategoryFilter> BuildBuildingExtraFilters()
        {
            return new List<PickerCategoryFilter>
            {
                new PickerCategoryFilter { Key = "all", Label = "全部特性" },
                new PickerCategoryFilter { Key = "gen", Label = "仅发电建筑" },
                new PickerCategoryFilter { Key = "cons", Label = "仅耗电建筑" },
                new PickerCategoryFilter { Key = "u60", Label = "支持U60加速" },
                new PickerCategoryFilter { Key = "multi_recipe", Label = "多配方机器" },
                new PickerCategoryFilter { Key = "logistics", Label = "物流输送设备" }
            };
        }

        private static List<PickerCategoryFilter> BuildCritterHabitatFilters()
        {
            return new List<PickerCategoryFilter>
            {
                new PickerCategoryFilter { Key = "all", Label = "全部栖息" },
                new PickerCategoryFilter { Key = "land", Label = "陆生" },
                new PickerCategoryFilter { Key = "aquatic", Label = "水生" }
            };
        }

        private static List<PickerCategoryFilter> BuildCritterExtraFilters()
        {
            return new List<PickerCategoryFilter>
            {
                new PickerCategoryFilter { Key = "all", Label = "全部特性" },
                new PickerCategoryFilter { Key = "shear", Label = "有剪毛/挤奶副产" },
                new PickerCategoryFilter { Key = "live_plant", Label = "啃食活体植物" },
                new PickerCategoryFilter { Key = "meat", Label = "可产肉/鱼片" }
            };
        }

        private static List<PickerCategoryFilter> BuildPlantModeFilters()
        {
            return new List<PickerCategoryFilter>
            {
                new PickerCategoryFilter { Key = "all", Label = "全部模式" },
                new PickerCategoryFilter { Key = "domestic", Label = "常规培育" },
                new PickerCategoryFilter { Key = "pot", Label = "支持花盆白嫖" },
                new PickerCategoryFilter { Key = "wild_only", Label = "仅野生采集" }
            };
        }

        private static List<PickerCategoryFilter> BuildPlantExtraFilters()
        {
            return new List<PickerCategoryFilter>
            {
                new PickerCategoryFilter { Key = "all", Label = "全部特性" },
                new PickerCategoryFilter { Key = "no_input", Label = "零肥零水消耗" },
                new PickerCategoryFilter { Key = "liquid_in", Label = "需液体灌溉" },
                new PickerCategoryFilter { Key = "food", Label = "产食物/热值" }
            };
        }

        private static List<PickerCategoryFilter> BuildGeyserCategoryFilters()
        {
            return new List<PickerCategoryFilter>
            {
                new PickerCategoryFilter { Key = "all", Label = "全部类别" },
                new PickerCategoryFilter { Key = "water", Label = "水源/蒸汽" },
                new PickerCategoryFilter { Key = "gas", Label = "气体喷孔" },
                new PickerCategoryFilter { Key = "metal_volcano", Label = "金属火山" },
                new PickerCategoryFilter { Key = "volcano_oil", Label = "油/硫/岩浆" }
            };
        }

        private static List<PickerCategoryFilter> BuildGeyserExtraFilters()
        {
            return new List<PickerCategoryFilter>
            {
                new PickerCategoryFilter { Key = "all", Label = "全部特性" },
                new PickerCategoryFilter { Key = "hot", Label = "高温可发电(>130°C)" },
                new PickerCategoryFilter { Key = "drill", Label = "双阶段钻井泉" }
            };
        }

        private static string DomainLabel(string domain)
        {
            switch (domain)
            {
                case "industrial": return "工业";
                case "ranching": return "养殖";
                case "farming": return "种植";
                case "hybrid": return "混养";
                default: return "工业";
            }
        }

        private static string EggModeLabel(string mode)
        {
            switch (mode)
            {
                case "hatch_drown": return "蛋:孵肉(淹)";
                case "hatch_starve": return "蛋:孵肉(饿)";
                case "bin_heat_omelette": return "蛋:加热煎蛋";
                case "crack_grill_omelette": return "蛋:敲蛋煎蛋";
                default: return "蛋:孵肉";
            }
        }

        private static string IncubationLabel(string mode)
        {
            switch (mode)
            {
                case "cuddle_pip": return "孵化:树鼠抱";
                case "incubator_lullaby": return "孵化:摇篮曲";
                default: return "孵化:自然";
            }
        }

        private static string SeaquineMilkLabel(string mode)
        {
            switch (mode)
            {
                case "full_milk": return "海马:全挤奶";
                case "none": return "海马:仅产蛋";
                default: return "海马:续种挤奶";
            }
        }

        private static string PlantBoostLabel(string boost)
        {
            switch (boost)
            {
                case "sweetle": return "虫增:甜素+5%";
                case "mimika": return "虫增:拟态+25%";
                case "grubgrub": return "虫增:蚜虫+50%";
                default: return "虫增:无";
            }
        }

        private static string FissureStageLabel(string mode)
        {
            switch (mode)
            {
                case "gas_only": return "阶段:仅气体";
                case "drill_sulfur_only": return "阶段:仅钻硫";
                default: return "阶段:双阶段";
            }
        }

        private static string StateCnLabel(string state)
        {
            switch (state)
            {
                case "solid": return "固体";
                case "liquid": return "液体";
                case "gas": return "气体";
                default: return "特殊";
            }
        }

        private static string StateColorHex(string state)
        {
            switch (state)
            {
                case "solid": return "#FBBF24";
                case "liquid": return "#38BDF8";
                case "gas": return "#A78BFA";
                default: return "#94A3B8";
            }
        }

        private static string ShortLabel(string text, int maxLen)
        {
            if (string.IsNullOrEmpty(text) || text.Length <= maxLen)
                return text ?? "";
            return text.Substring(0, maxLen) + "…";
        }

        private static string FormatDutyPct(double pct)
        {
            if (double.IsNaN(pct) || double.IsInfinity(pct) || pct <= 1e-6) return "0";
            if (pct < 0.001) return "<0.001";
            if (pct < 0.01) return pct.ToString("0.###");
            if (pct < 1) return pct.ToString("0.##");
            if (pct >= 100) return Math.Round(pct).ToString("0");
            return Math.Abs(pct - Math.Round(pct)) < 0.05
                ? Math.Round(pct).ToString("0")
                : pct.ToString("0.#");
        }

        private static string FormatAvgPowerW(double w)
        {
            if (double.IsNaN(w) || double.IsInfinity(w) || Math.Abs(w) <= 1e-6) return "0";
            double abs = Math.Abs(w);
            if (abs < 0.01) return w < 0 ? ">-0.01" : "<0.01";
            if (abs < 1) return w.ToString("0.##");
            if (abs < 10) return w.ToString("0.#");
            return Math.Round(w).ToString("0");
        }
    }
}
