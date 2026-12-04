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
    public sealed class ModulePlannerScreen : KScreen
    {
        public static ModulePlannerScreen Instance { get; private set; }

        private static readonly Color BgWindow = new Color(0.08f, 0.11f, 0.16f, 0.97f);
        private static readonly Color BgHeader = new Color(0.11f, 0.15f, 0.22f, 1.0f);
        private static readonly Color BgCard = new Color(0.12f, 0.16f, 0.23f, 0.96f);
        private static readonly Color BgRow = new Color(0.15f, 0.20f, 0.28f, 0.96f);

        private GameObject _leftContainer;
        private GameObject _rightContainer;
        private GameObject _moduleNameLabelGo;
        private GameObject _unitBtnGo;
        private GameObject _statusLabelGo;
        private bool _nameDirty;
        private string _statusMessage = "就绪 · 支持与网页端 noOxygenCalculator 剪贴板 JSON 双向互通 (Alt+P 开关窗口)";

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

        public override float GetSortKey() => 25f;

        public override void OnKeyDown(KButtonEvent e)
        {
            if (e.TryConsume(Action.Escape))
            {
                gameObject.SetActive(false);
                return;
            }
            // Prevent game hotkeys from firing while planner is open
            e.Consumed = true;
        }

        protected override void OnDisable()
        {
            base.OnDisable();
            FlushPendingNameSave();
        }

        protected override void OnCleanUp()
        {
            FlushPendingNameSave();
            base.OnCleanUp();
            if (Instance == this)
                Instance = null;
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
            {
                foreach (var d in detected)
                {
                    if (!ModEntry.Store.Document.EnabledDlcs.Contains(d))
                        ModEntry.Store.Document.EnabledDlcs.Add(d);
                }
            }
        }

        private void SetStatus(string msg)
        {
            _statusMessage = msg;
            if (_statusLabelGo != null)
            {
                var txt = _statusLabelGo.GetComponentInChildren<LocText>();
                if (txt != null) txt.SetText(msg);
            }
        }

        private void BuildUi()
        {
            var window = new PPanel("PlannerWindow")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperCenter,
                BackColor = BgWindow,
                Spacing = 6,
                Margin = new RectOffset(12, 12, 10, 10),
                FlexSize = Vector2.zero
            };

            // 1. Header Toolbar
            var header = new PPanel("HeaderBar")
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                BackColor = BgHeader,
                Spacing = 6,
                Margin = new RectOffset(10, 10, 6, 6),
                FlexSize = Vector2.right
            };

            header.AddChild(new PLabel("Title")
            {
                Text = "<b><color=#38BDF8>ONI 模块产出规划器</color></b>",
                TextStyle = PUITuning.Fonts.UILightStyle
            });

            header.AddChild(MakeSmallBtn("PrevMod", "◀", () => CycleModule(-1)));
            var modNameLbl = new PLabel("CurrentModLabel")
            {
                Text = "模块",
                TextStyle = PUITuning.Fonts.TextLightStyle,
                TextAlignment = TextAnchor.MiddleCenter,
                FlexSize = Vector2.right
            };
            modNameLbl.OnRealize += go => _moduleNameLabelGo = go;
            header.AddChild(modNameLbl);
            header.AddChild(MakeSmallBtn("NextMod", "▶", () => CycleModule(1)));

            header.AddChild(MakeSmallBtn("NewBtn", "+ 新建", () =>
            {
                ModEntry.Store.AddBlankModule("industrial");
                SetStatus("已新建空白模块。");
                RefreshAll();
            }));

            header.AddChild(MakeSmallBtn("TplBtn", "模板库", () =>
            {
                var tpls = ModEntry.Catalog.GetActiveTemplates(ModEntry.Store.Document.EnabledDlcs);
                TemplatePickerDialog.Show(gameObject, tpls, tpl =>
                {
                    ModEntry.Store.AddFromTemplate(tpl);
                    SetStatus($"已从预设模板导入「{tpl.Name}」。");
                    RefreshAll();
                });
            }));

            header.AddChild(MakeSmallBtn("DupBtn", "复制", () =>
            {
                var dup = ModEntry.Store.DuplicateActiveModule();
                SetStatus($"已复制模块「{dup.Name}」。");
                RefreshAll();
            }));

            header.AddChild(MakeSmallBtn("DelBtn", "删除", () =>
            {
                if (ModEntry.Store.DeleteActiveModule())
                    SetStatus("已删除当前模块。");
                else
                    SetStatus("至少保留 1 个模块，无法删除。");
                RefreshAll();
            }));

            var unitBtn = MakeSmallBtn("UnitBtn", "单位: kg/周期", () =>
            {
                ModEntry.Store.Document.TimeUnit = ModEntry.Store.Document.TimeUnit == "kg_per_cycle"
                    ? "g_per_sec"
                    : "kg_per_cycle";
                ModEntry.Store.Save();
                RefreshAll();
            });
            unitBtn.OnRealize += go => _unitBtnGo = go;
            header.AddChild(unitBtn);

            header.AddChild(MakeSmallBtn("ImportJsonBtn", "导入网页JSON", () =>
            {
                var res = ModEntry.Store.ImportFromJson(GUIUtility.systemCopyBuffer);
                SetStatus(res.Message);
                RefreshAll();
            }));

            header.AddChild(MakeSmallBtn("ExportJsonBtn", "复制JSON给网页", () =>
            {
                GUIUtility.systemCopyBuffer = ModEntry.Store.ExportToWebCompatibleJson();
                SetStatus("已复制 ONI-U60-Planner-1.1 JSON 到剪贴板，可直接粘贴回网页端「导入 JSON」。");
            }));

            header.AddChild(MakeSmallBtn("ScanSaveBtn", "扫描存档泉", () =>
            {
                var scanned = SaveGameBridge.ScanAnalyzedGeysers(ModEntry.Catalog);
                if (scanned.Count == 0)
                {
                    SetStatus("当前存档未找到已分析的间歇泉/火山（请先让复制人分析间歇泉）。");
                    return;
                }
                var mod = ModEntry.Store.ActiveModule;
                mod.Geysers.AddRange(scanned);
                ModEntry.Store.Save();
                SetStatus($"已从当前存档导入 {scanned.Count} 座已分析的间歇泉/火山至当前模块。");
                RefreshAll();
            }));

            header.AddChild(new PButton("CloseBtn")
            {
                Text = "×",
                Margin = new RectOffset(8, 8, 4, 4),
                OnClick = _ => gameObject.SetActive(false)
            }.SetKleiPinkStyle());

            window.AddChild(header);

            // 2. Status Banner
            var statusLbl = new PLabel("StatusBanner")
            {
                Text = _statusMessage,
                TextAlignment = TextAnchor.MiddleLeft,
                TextStyle = PUITuning.Fonts.TextLightStyle,
                FlexSize = Vector2.right
            };
            statusLbl.OnRealize += go => _statusLabelGo = go;
            window.AddChild(statusLbl);

            // 3. Two-Column Body
            var body = new PPanel("BodySplit")
            {
                Direction = PanelDirection.Horizontal,
                Spacing = 10,
                FlexSize = Vector2.one
            };

            var leftContent = new PPanel("LeftDesignerContent")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 8,
                Margin = new RectOffset(6, 6, 6, 6),
                FlexSize = Vector2.right
            };
            leftContent.OnRealize += go => _leftContainer = go;

            var leftScroll = new PScrollPane("LeftScroll")
            {
                Child = leftContent,
                ScrollHorizontal = false,
                ScrollVertical = true,
                AlwaysShowVertical = true,
                FlexSize = new Vector2(1.05f, 1f),
                TrackSize = 8f,
                BackColor = BgCard
            };
            body.AddChild(leftScroll);

            var rightContent = new PPanel("RightAnalysisContent")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 8,
                Margin = new RectOffset(8, 8, 6, 6),
                FlexSize = Vector2.right
            };
            rightContent.OnRealize += go => _rightContainer = go;

            var rightScroll = new PScrollPane("RightScroll")
            {
                Child = rightContent,
                ScrollHorizontal = false,
                ScrollVertical = true,
                AlwaysShowVertical = true,
                FlexSize = new Vector2(0.95f, 1f),
                TrackSize = 8f,
                BackColor = BgCard
            };
            body.AddChild(rightScroll);

            window.AddChild(body);

            var winGo = window.AddTo(gameObject);
            var winRt = winGo.GetComponent<RectTransform>();
            winRt.anchorMin = new Vector2(0.5f, 0.5f);
            winRt.anchorMax = new Vector2(0.5f, 0.5f);
            winRt.pivot = new Vector2(0.5f, 0.5f);
            winRt.anchoredPosition = Vector2.zero;
            winRt.sizeDelta = new Vector2(1180f, 700f);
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
            RefreshAll();
        }

        private void RefreshAll()
        {
            var store = ModEntry.Store;
            var catalog = ModEntry.Catalog;
            var mod = store.ActiveModule;
            var dlcs = store.Document.EnabledDlcs;
            var timeUnit = store.Document.TimeUnit;

            if (_moduleNameLabelGo != null)
            {
                int idx = store.Document.CustomModules.FindIndex(m => m.Id == mod.Id) + 1;
                var txt = _moduleNameLabelGo.GetComponentInChildren<LocText>();
                if (txt != null)
                    txt.SetText($"<b>{mod.Name}</b> ({idx}/{store.Document.CustomModules.Count})");
            }

            if (_unitBtnGo != null)
            {
                var txt = _unitBtnGo.GetComponentInChildren<LocText>();
                if (txt != null)
                    txt.SetText(timeUnit == "kg_per_cycle" ? "单位: kg/周期" : "单位: g/秒");
            }

            var analysis = WorkbenchCalculator.Analyze(catalog, mod, dlcs);
            RebuildLeftPanel(catalog, mod, dlcs);
            RebuildRightPanel(catalog, mod, analysis, timeUnit);
        }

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

        private void UpdateModuleNameHeader(UserCustomModule mod)
        {
            if (_moduleNameLabelGo == null || ModEntry.Store == null) return;
            int idx = ModEntry.Store.Document.CustomModules.FindIndex(m => m.Id == mod.Id) + 1;
            var txt = _moduleNameLabelGo.GetComponentInChildren<LocText>();
            if (txt != null)
                txt.SetText($"<b>{mod.Name}</b> ({idx}/{ModEntry.Store.Document.CustomModules.Count})");
        }

        private void RebuildLeftPanel(CatalogRepository catalog, UserCustomModule mod, List<string> dlcs)
        {
            if (_leftContainer == null) return;
            ClearChildren(_leftContainer);

            var bldMap = catalog.GetActiveBuildingMap(dlcs);

            // Module Name Editor
            var nameRow = new PPanel("NameEditRow")
            {
                Direction = PanelDirection.Horizontal,
                Spacing = 6,
                FlexSize = Vector2.right
            };
            nameRow.AddChild(new PLabel("NmLbl") { Text = "模块名：", TextStyle = PUITuning.Fonts.TextLightStyle });
            nameRow.AddChild(new PTextField("NmBox")
            {
                Text = mod.Name,
                MinWidth = 280,
                FlexSize = Vector2.right,
                OnTextChanged = (_, txt) =>
                {
                    if (!string.IsNullOrWhiteSpace(txt))
                    {
                        mod.Name = txt.Trim();
                        _nameDirty = true;
                        UpdateModuleNameHeader(mod);
                    }
                }
            });
            nameRow.AddTo(_leftContainer);

            // --- Section 1: Buildings ---
            AddSectionHeader(_leftContainer, $"建筑 ({mod.Buildings.Count})", "+ 添加建筑", () =>
            {
                var activeBlds = catalog.GetActiveBuildings(dlcs);
                var opts = activeBlds.Select(b => new PickerOption
                {
                    Id = b.Id,
                    Title = b.Name,
                    Subtitle = $"{b.EnName} · {(b.PowerW < 0 ? $"+{Math.Abs(b.PowerW)}W" : $"{b.PowerW}W")}",
                    SearchText = $"{b.Name} {b.EnName} {b.Category} {b.RecipeLabel}"
                }).ToList();

                EntityPickerDialog.Show(gameObject, "添加建筑到模块", opts, opt =>
                {
                    if (bldMap.TryGetValue(opt.Id, out var spec))
                    {
                        mod.Buildings.Add(new BuildingEntry
                        {
                            InstanceId = $"ub-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{Guid.NewGuid().ToString("N").Substring(0, 4)}",
                            BuildingId = spec.Id,
                            Count = 1,
                            UptimePercent = Math.Round(spec.DefaultUptime * 100),
                            SupportEnabled = false,
                            SupportStacks = 1
                        });
                        ModEntry.Store.Save();
                        RefreshAll();
                    }
                });
            });

            foreach (var entry in mod.Buildings.ToList())
            {
                var cap = entry;
                bldMap.TryGetValue(cap.BuildingId, out var spec);
                string title = spec != null ? spec.Name : cap.BuildingId;

                var row = new PPanel($"Bld_{cap.InstanceId}")
                {
                    Direction = PanelDirection.Horizontal,
                    Alignment = TextAnchor.MiddleLeft,
                    Spacing = 4,
                    Margin = new RectOffset(6, 6, 4, 4),
                    BackColor = BgRow,
                    FlexSize = Vector2.right
                };

                row.AddChild(new PLabel("Name")
                {
                    Text = title,
                    TextAlignment = TextAnchor.MiddleLeft,
                    TextStyle = PUITuning.Fonts.TextLightStyle,
                    FlexSize = Vector2.right
                });

                row.AddChild(MakeTinyBtn("Minus", "-", () =>
                {
                    cap.Count = Math.Max(1, cap.Count - 1);
                    ModEntry.Store.Save();
                    RefreshAll();
                }));
                row.AddChild(new PLabel("Cnt") { Text = $"{cap.Count:0.#}台", TextStyle = PUITuning.Fonts.TextLightStyle });
                row.AddChild(MakeTinyBtn("Plus", "+", () =>
                {
                    cap.Count += 1;
                    ModEntry.Store.Save();
                    RefreshAll();
                }));

                bool isAuto = cap.AutoDutyFromFlow ?? false;
                row.AddChild(MakeTinyBtn("DutyDown", "-10%", () =>
                {
                    cap.AutoDutyFromFlow = false;
                    cap.UptimePercent = Math.Max(0, cap.UptimePercent - 10);
                    ModEntry.Store.Save();
                    RefreshAll();
                }));
                row.AddChild(new PLabel("Duty")
                {
                    Text = isAuto ? "<color=#38BDF8>自动</color>" : $"{cap.UptimePercent:0}%",
                    TextStyle = PUITuning.Fonts.TextLightStyle
                });
                row.AddChild(MakeTinyBtn("DutyUp", "+10%", () =>
                {
                    cap.AutoDutyFromFlow = false;
                    cap.UptimePercent = Math.Min(100, cap.UptimePercent + 10);
                    ModEntry.Store.Save();
                    RefreshAll();
                }));

                row.AddChild(MakeTinyBtn("AutoBtn", isAuto ? "手动" : "自动", () =>
                {
                    cap.AutoDutyFromFlow = !isAuto;
                    ModEntry.Store.Save();
                    RefreshAll();
                }));

                if (spec != null && !string.IsNullOrEmpty(spec.SupportCategory))
                {
                    row.AddChild(MakeTinyBtn("SupBtn", cap.SupportEnabled ? "U60开" : "U60关", () =>
                    {
                        cap.SupportEnabled = !cap.SupportEnabled;
                        ModEntry.Store.Save();
                        RefreshAll();
                    }));
                }

                row.AddChild(MakeTinyBtn("Del", "删", () =>
                {
                    mod.Buildings.Remove(cap);
                    ModEntry.Store.Save();
                    RefreshAll();
                }, true));

                row.AddTo(_leftContainer);
            }

            // --- Section 2: Critters ---
            AddSectionHeader(_leftContainer, $"小动物 ({mod.Critters.Count})", "+ 添加小动物", () =>
            {
                var opts = catalog.GetActiveCritters(dlcs).Select(c => new PickerOption
                {
                    Id = c.Id,
                    Title = c.Name,
                    Subtitle = c.EnName,
                    SearchText = $"{c.Name} {c.EnName}"
                }).ToList();

                EntityPickerDialog.Show(gameObject, "添加小动物到模块", opts, opt =>
                {
                    if (catalog.Critters.TryGetValue(opt.Id, out var spec))
                    {
                        mod.Critters.Add(new ModuleCritterItem
                        {
                            Uid = $"uc-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{Guid.NewGuid().ToString("N").Substring(0, 4)}",
                            CritterId = spec.Id,
                            DietId = spec.Diets.FirstOrDefault()?.Id ?? "",
                            Count = 8,
                            TameHappy = true,
                            AquaticGroomed = true,
                            EggMode = "hatch_meat"
                        });
                        ModEntry.Store.Save();
                        RefreshAll();
                    }
                });
            });

            foreach (var item in mod.Critters.ToList())
            {
                var cap = item;
                catalog.Critters.TryGetValue(cap.CritterId, out var spec);
                var diet = spec?.Diets.FirstOrDefault(d => d.Id == cap.DietId) ?? spec?.Diets.FirstOrDefault();

                var row = new PPanel($"Crt_{cap.Uid}")
                {
                    Direction = PanelDirection.Horizontal,
                    Alignment = TextAnchor.MiddleLeft,
                    Spacing = 4,
                    Margin = new RectOffset(6, 6, 4, 4),
                    BackColor = BgRow,
                    FlexSize = Vector2.right
                };

                row.AddChild(new PLabel("Name")
                {
                    Text = $"{spec?.Name ?? cap.CritterId} <color=#94A3B8>[{diet?.Label ?? "-"}]</color>",
                    TextAlignment = TextAnchor.MiddleLeft,
                    TextStyle = PUITuning.Fonts.TextLightStyle,
                    FlexSize = Vector2.right
                });

                row.AddChild(MakeTinyBtn("Minus", "-", () =>
                {
                    cap.Count = Math.Max(1, cap.Count - 1);
                    ModEntry.Store.Save();
                    RefreshAll();
                }));
                row.AddChild(new PLabel("Cnt") { Text = $"{cap.Count:0.#}只", TextStyle = PUITuning.Fonts.TextLightStyle });
                row.AddChild(MakeTinyBtn("Plus", "+", () =>
                {
                    cap.Count += 1;
                    ModEntry.Store.Save();
                    RefreshAll();
                }));

                if (spec != null && spec.Diets.Count > 1)
                {
                    row.AddChild(MakeTinyBtn("DietBtn", "换食谱", () =>
                    {
                        int cur = spec.Diets.FindIndex(d => d.Id == cap.DietId);
                        cap.DietId = spec.Diets[(cur + 1) % spec.Diets.Count].Id;
                        ModEntry.Store.Save();
                        RefreshAll();
                    }));
                }

                row.AddChild(MakeTinyBtn("TameBtn", cap.TameHappy ? "驯化" : "野生", () =>
                {
                    cap.TameHappy = !cap.TameHappy;
                    ModEntry.Store.Save();
                    RefreshAll();
                }));

                bool isOmelette = cap.EggMode == "bin_heat_omelette" || cap.EggMode == "crack_grill_omelette";
                row.AddChild(MakeTinyBtn("EggBtn", isOmelette ? "煎蛋" : "孵肉", () =>
                {
                    cap.EggMode = isOmelette ? "hatch_meat" : "bin_heat_omelette";
                    ModEntry.Store.Save();
                    RefreshAll();
                }));

                row.AddChild(MakeTinyBtn("Del", "删", () =>
                {
                    mod.Critters.Remove(cap);
                    ModEntry.Store.Save();
                    RefreshAll();
                }, true));

                row.AddTo(_leftContainer);
            }

            // --- Section 3: Plants ---
            AddSectionHeader(_leftContainer, $"植物 ({mod.Plants.Count})", "+ 添加植物", () =>
            {
                var opts = catalog.GetActivePlants(dlcs).Select(p => new PickerOption
                {
                    Id = p.Id,
                    Title = p.Name,
                    Subtitle = p.Category,
                    SearchText = $"{p.Name} {p.EnName} {p.Category}"
                }).ToList();

                EntityPickerDialog.Show(gameObject, "添加植物到模块", opts, opt =>
                {
                    mod.Plants.Add(new ModulePlantItem
                    {
                        Uid = $"up-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{Guid.NewGuid().ToString("N").Substring(0, 4)}",
                        PlantId = opt.Id,
                        Count = 10,
                        Wild = false,
                        FlowerPot = false,
                        FarmerTouch = false
                    });
                    ModEntry.Store.Save();
                    RefreshAll();
                });
            });

            foreach (var item in mod.Plants.ToList())
            {
                var cap = item;
                catalog.Plants.TryGetValue(cap.PlantId, out var spec);

                var row = new PPanel($"Plt_{cap.Uid}")
                {
                    Direction = PanelDirection.Horizontal,
                    Alignment = TextAnchor.MiddleLeft,
                    Spacing = 4,
                    Margin = new RectOffset(6, 6, 4, 4),
                    BackColor = BgRow,
                    FlexSize = Vector2.right
                };

                row.AddChild(new PLabel("Name")
                {
                    Text = spec?.Name ?? cap.PlantId,
                    TextAlignment = TextAnchor.MiddleLeft,
                    TextStyle = PUITuning.Fonts.TextLightStyle,
                    FlexSize = Vector2.right
                });

                row.AddChild(MakeTinyBtn("Minus", "-", () =>
                {
                    cap.Count = Math.Max(1, cap.Count - 1);
                    ModEntry.Store.Save();
                    RefreshAll();
                }));
                row.AddChild(new PLabel("Cnt") { Text = $"{cap.Count:0.#}株", TextStyle = PUITuning.Fonts.TextLightStyle });
                row.AddChild(MakeTinyBtn("Plus", "+", () =>
                {
                    cap.Count += 1;
                    ModEntry.Store.Save();
                    RefreshAll();
                }));

                string modeTxt = cap.Wild ? "野生" : ((cap.FlowerPot ?? false) ? "花盆" : "培育");
                row.AddChild(MakeTinyBtn("ModeBtn", modeTxt, () =>
                {
                    if (!cap.Wild && !(cap.FlowerPot ?? false)) { cap.FlowerPot = true; }
                    else if (cap.FlowerPot ?? false) { cap.FlowerPot = false; cap.Wild = true; }
                    else { cap.Wild = false; cap.FlowerPot = false; }
                    ModEntry.Store.Save();
                    RefreshAll();
                }));

                bool ft = cap.FarmerTouch ?? false;
                row.AddChild(MakeTinyBtn("FtBtn", ft ? "微肥开" : "微肥关", () =>
                {
                    cap.FarmerTouch = !ft;
                    ModEntry.Store.Save();
                    RefreshAll();
                }));

                row.AddChild(MakeTinyBtn("Del", "删", () =>
                {
                    mod.Plants.Remove(cap);
                    ModEntry.Store.Save();
                    RefreshAll();
                }, true));

                row.AddTo(_leftContainer);
            }

            // --- Section 4: Geysers ---
            AddSectionHeader(_leftContainer, $"间歇泉与火山 ({mod.Geysers.Count})", "+ 添加间歇泉", () =>
            {
                var opts = catalog.GetActiveGeysers(dlcs).Select(g => new PickerOption
                {
                    Id = g.Id,
                    Title = g.Name,
                    Subtitle = $"{g.EnName} · {g.OutputTempC}°C",
                    SearchText = $"{g.Name} {g.EnName} {g.Category}"
                }).ToList();

                EntityPickerDialog.Show(gameObject, "添加间歇泉/火山到模块", opts, opt =>
                {
                    mod.Geysers.Add(catalog.CreateDefaultGeyserInstance(opt.Id));
                    ModEntry.Store.Save();
                    RefreshAll();
                });
            });

            foreach (var item in mod.Geysers.ToList())
            {
                var cap = item;
                catalog.AllGeysers.TryGetValue(cap.GeyserId, out var spec);

                var row = new PPanel($"Gey_{cap.InstanceId}")
                {
                    Direction = PanelDirection.Horizontal,
                    Alignment = TextAnchor.MiddleLeft,
                    Spacing = 4,
                    Margin = new RectOffset(6, 6, 4, 4),
                    BackColor = BgRow,
                    FlexSize = Vector2.right
                };

                row.AddChild(new PLabel("Name")
                {
                    Text = string.IsNullOrWhiteSpace(cap.CustomLabel) ? (spec?.Name ?? cap.GeyserId) : cap.CustomLabel,
                    TextAlignment = TextAnchor.MiddleLeft,
                    TextStyle = PUITuning.Fonts.TextLightStyle,
                    FlexSize = Vector2.right
                });

                row.AddChild(MakeTinyBtn("Minus", "-", () =>
                {
                    cap.Count = Math.Max(1, cap.Count - 1);
                    ModEntry.Store.Save();
                    RefreshAll();
                }));
                row.AddChild(new PLabel("Cnt") { Text = $"{cap.Count:0.#}座", TextStyle = PUITuning.Fonts.TextLightStyle });
                row.AddChild(MakeTinyBtn("Plus", "+", () =>
                {
                    cap.Count += 1;
                    ModEntry.Store.Save();
                    RefreshAll();
                }));

                int tuners = cap.GeotunerCount ?? 0;
                row.AddChild(MakeTinyBtn("TunerBtn", $"调谐:{tuners}", () =>
                {
                    cap.GeotunerCount = (tuners + 1) % 6;
                    ModEntry.Store.Save();
                    RefreshAll();
                }));

                row.AddChild(MakeTinyBtn("Del", "删", () =>
                {
                    mod.Geysers.Remove(cap);
                    ModEntry.Store.Save();
                    RefreshAll();
                }, true));

                row.AddTo(_leftContainer);
            }
        }

        private void RebuildRightPanel(CatalogRepository catalog, UserCustomModule mod, WorkbenchAnalysis analysis, string timeUnit)
        {
            if (_rightContainer == null) return;
            ClearChildren(_rightContainer);

            // KPI Card
            string netPowerColor = analysis.NetPowerW >= 0 ? "#4ADE80" : "#F87171";
            string netPowerSign = analysis.NetPowerW >= 0 ? "+" : "";
            string heatColor = analysis.NetHeatKdtu > 0 ? "#FB923C" : "#38BDF8";

            AddInfoCard(_rightContainer, "核心能源与热力指标", new[]
            {
                $"净电力：<color={netPowerColor}><b>{netPowerSign}{analysis.NetPowerW:0.#} W</b></color>  (发电 {analysis.PowerProducedW:0.#} W / 耗电 {analysis.PowerConsumedW:0.#} W)",
                $"峰值负载：耗电峰值 {analysis.PowerConsumedPeakW:0.#} W · 推荐电线：<b><color=#FACC15>{analysis.WireTier.Label}</color></b>",
                $"净产热：<color={heatColor}><b>{(analysis.NetHeatKdtu >= 0 ? "+" : "")}{analysis.NetHeatKdtu:0.##} kDTU/s</b></color>" +
                    (analysis.PotentialTurbineW > 1 ? $"  (潜在汽轮机回收 ~{analysis.PotentialTurbineW:0} W)" : ""),
                analysis.CritterSummary.TotalCritters > 0
                    ? $"养殖空间：{analysis.CritterSummary.TotalCritters:0.#} 只 · 需 {analysis.CritterSummary.TotalTilesNeeded:0} 格（约 {analysis.CritterSummary.TotalStables96} 间 96 格畜舍）"
                    : null
            });

            // Net Inputs
            var inLines = analysis.NetInputs.Count == 0
                ? new[] { "<color=#94A3B8>无外部输入需求（全自给闭环）</color>" }
                : analysis.NetInputs.Select(r =>
                    $"<color=#F87171>▼</color> {catalog.GetMaterialName(r.MaterialId)}：<b><color=#FCA5A5>{RateFormatter.FormatRate(catalog, r.Net, r.MaterialId, timeUnit, true)}</color></b>").ToArray();
            AddInfoCard(_rightContainer, $"净输入 / 需外部供给 ({analysis.NetInputs.Count})", inLines);

            // Net Outputs
            var outLines = analysis.NetOutputs.Count == 0
                ? new[] { "<color=#94A3B8>无净对外产出</color>" }
                : analysis.NetOutputs.Select(r =>
                    $"<color=#4ADE80>▲</color> {catalog.GetMaterialName(r.MaterialId)}：<b><color=#86EFAC>{RateFormatter.FormatRate(catalog, r.Net, r.MaterialId, timeUnit, true)}</color></b>").ToArray();
            AddInfoCard(_rightContainer, $"净产出 / 对外输出 ({analysis.NetOutputs.Count})", outLines);

            // Internal Flows
            if (analysis.InternalFlows.Count > 0)
            {
                var intLines = analysis.InternalFlows.Select(r =>
                    $"<color=#38BDF8>↻</color> {catalog.GetMaterialName(r.MaterialId)}：内部转化 {RateFormatter.FormatRate(catalog, r.InternalUsed, r.MaterialId, timeUnit)}").ToArray();
                AddInfoCard(_rightContainer, $"内部闭环流 ({analysis.InternalFlows.Count})", intLines);
            }

            // Logistics Diagnostics
            var activeChannels = analysis.LogisticsChannels.Where(c => c.Status != "not_needed").ToList();
            if (activeChannels.Count > 0)
            {
                var logLines = activeChannels.Select(c =>
                {
                    string statusTag = c.Status == "ok"
                        ? "<color=#4ADE80>[充足]</color>"
                        : c.Status == "missing"
                            ? $"<color=#FACC15>[缺 {c.MissingCount} 台]</color>"
                            : $"<color=#F87171>[运力不足 +{c.MissingCount}]</color>";
                    return $"{statusTag} {c.Label}：已配 {c.InstalledCount:0} / 建议 {c.RecommendedCount} 台 (均值 {c.AvgPowerW:0}W)";
                }).ToArray();
                AddInfoCard(_rightContainer, "物流与运载诊断", logLines);
            }

            // BOM
            if (analysis.Bom.Count > 0)
            {
                var bomLines = analysis.Bom.Take(12).Select(b =>
                    $"• {catalog.GetMaterialName(b.MaterialId)}：<b>{RateFormatter.FormatMassShort(b.AmountKg)}</b>").ToArray();
                AddInfoCard(_rightContainer, $"建造材料清单 BOM ({analysis.Bom.Count} 种)", bomLines);
            }
        }

        private void AddSectionHeader(GameObject parent, string title, string btnText, System.Action onClick)
        {
            var row = new PPanel($"Sec_{title}")
            {
                Direction = PanelDirection.Horizontal,
                Alignment = TextAnchor.MiddleLeft,
                Spacing = 8,
                Margin = new RectOffset(4, 4, 6, 2),
                FlexSize = Vector2.right
            };
            row.AddChild(new PLabel("SecLbl")
            {
                Text = $"<b><color=#38BDF8>{title}</color></b>",
                TextAlignment = TextAnchor.MiddleLeft,
                TextStyle = PUITuning.Fonts.TextLightStyle,
                FlexSize = Vector2.right
            });
            row.AddChild(MakeSmallBtn("SecAdd", btnText, onClick));
            row.AddTo(parent);
        }

        private void AddInfoCard(GameObject parent, string title, string[] lines)
        {
            var card = new PPanel($"Card_{title}")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 3,
                Margin = new RectOffset(10, 10, 8, 8),
                BackColor = BgRow,
                FlexSize = Vector2.right
            };

            card.AddChild(new PLabel("CardTitle")
            {
                Text = $"<b><color=#E2E8F0>{title}</color></b>",
                TextAlignment = TextAnchor.MiddleLeft,
                TextStyle = PUITuning.Fonts.TextLightStyle,
                FlexSize = Vector2.right
            });

            foreach (var line in lines)
            {
                if (string.IsNullOrEmpty(line)) continue;
                card.AddChild(new PLabel("Line")
                {
                    Text = line,
                    TextAlignment = TextAnchor.MiddleLeft,
                    TextStyle = PUITuning.Fonts.TextLightStyle,
                    FlexSize = Vector2.right
                });
            }

            card.AddTo(parent);
        }

        private static PButton MakeSmallBtn(string name, string text, System.Action onClick)
        {
            return new PButton(name)
            {
                Text = text,
                Margin = new RectOffset(8, 8, 4, 4),
                OnClick = _ => onClick?.Invoke()
            }.SetKleiBlueStyle();
        }

        private static PButton MakeTinyBtn(string name, string text, System.Action onClick, bool danger = false)
        {
            var btn = new PButton(name)
            {
                Text = text,
                Margin = new RectOffset(5, 5, 2, 2),
                OnClick = _ => onClick?.Invoke()
            };
            return danger ? btn.SetKleiPinkStyle() : btn.SetKleiBlueStyle();
        }
    }
}
