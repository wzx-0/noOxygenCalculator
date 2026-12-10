using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using OniModulePlannerMod.Engine;
using OniModulePlannerMod.Services;
using PeterHan.PLib.UI;
using UnityEngine;

namespace OniModulePlannerMod.UI
{
    public sealed partial class ModulePlannerScreen
    {
        // ==================== TAB 7: NUCLEAR POWER DESIGN (SOURCE PHYSICS / AQUATUNER RATIO / URANIUM) ====================
        private void RenderNuclearTab(CatalogRepository catalog, List<string> dlcs, string timeUnit)
        {
            bool hasIr = catalog.IsIndustrialRevEnabled(dlcs);
            if (!hasIr && _nuclearInput.ReactorType == "ir_abwr_reactor")
                _nuclearInput.ReactorType = "research_reactor";

            var plan = NuclearPowerEngine.Compute(_nuclearInput, dlcs);
            var per = plan.PerReactor;
            var tot = plan.Total;
            var selT = tot.SelectedTurbine;
            var vanT = tot.VanillaTurbine;
            var irT = tot.IrSmallTurbine;

            string coolantLabel = _nuclearInput.CoolantType == "super_coolant"
                ? "超冷"
                : _nuclearInput.CoolantType == "nuclear_waste"
                    ? "核废料"
                    : "污/清水";

            // =========================================================================
            // LEFT COLUMN: PRESETS + CLEAN PARAMETER CONTROLS + STABILITY / SPECS
            // =========================================================================

            // 1. Preset Bar
            var presetCard = PlannerUiKit.CreateToolbarCard("NucPresets");
            var presetBtns = new List<PButton>();
            foreach (var p in NuclearPowerEngine.Presets)
            {
                if (p.ReactorType == "ir_abwr_reactor" && !hasIr) continue;
                var capP = p;
                presetBtns.Add(MakeTinyBtn($"NP_{capP.Id}", capP.Label, () =>
                {
                    _nuclearInput.ReactorType = capP.ReactorType;
                    _nuclearInput.ReactorCount = capP.ReactorCount;
                    _nuclearInput.WaterFlowPerReactorGs = capP.WaterFlowPerReactorGs;
                    _nuclearInput.WaterInletTempC = capP.WaterInletTempC;
                    _nuclearInput.SteamRoomTempC = capP.SteamRoomTempC;
                    if (capP.UseAquatunerCooling.HasValue)
                        _nuclearInput.UseAquatunerCooling = capP.UseAquatunerCooling.Value;
                    if (!string.IsNullOrEmpty(capP.CoolantType))
                        _nuclearInput.CoolantType = capP.CoolantType;
                    if (!string.IsNullOrEmpty(capP.TurbineType))
                        _nuclearInput.TurbineType = capP.TurbineType;
                    SetStatus($"已应用核电预设：{capP.Label} ({capP.Subtitle})");
                    RefreshAll();
                }));
            }
            PlannerUiKit.AddWrappedButtonRows(presetCard, "NucPresetRow", "<color=#94A3B8>方案预设:</color>", presetBtns, maxPerRow: 3);
            presetCard.AddTo(_leftContainer);

            // 2. Clean Structured Parameter Card (each concern on its own spacious row)
            var paramCard = PlannerUiKit.CreateCard("NucParamsCard");
            paramCard.AddChild(PlannerUiKit.MakeLeftLabel("Hdr",
                "<b><color=#38BDF8>参数调节（源码精确模型 5,975 kDTU/s · 改功率/供水/温度实时联动）</color></b>"));

            // Row A: Reactor Type + Count
            var rTypeRow = CreateHRow("NucRTypeRow");
            rTypeRow.AddChild(new PLabel("RTLbl") { Text = "<color=#94A3B8>堆型:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            rTypeRow.AddChild(MakeTinyBtn("RT_Research",
                _nuclearInput.ReactorType == "research_reactor" ? "<color=#FACC15><b>[研究性反应堆 5×6]</b></color>" : "研究性反应堆", () =>
                {
                    _nuclearInput.ReactorType = "research_reactor";
                    _nuclearInput.WaterFlowPerReactorGs = Math.Min(5000.0, _nuclearInput.WaterFlowPerReactorGs);
                    RefreshAll();
                }));
            if (hasIr)
            {
                rTypeRow.AddChild(MakeTinyBtn("RT_ABWR",
                    _nuclearInput.ReactorType == "ir_abwr_reactor" ? "<color=#FACC15><b>[ABWR 悬空堆 2×6]</b></color>" : "ABWR 悬空堆", () =>
                    {
                        _nuclearInput.ReactorType = "ir_abwr_reactor";
                        _nuclearInput.WaterFlowPerReactorGs = Math.Min(5000.0, _nuclearInput.WaterFlowPerReactorGs);
                        RefreshAll();
                    }));
            }
            rTypeRow.AddChild(new PLabel("CntLbl") { Text = "<color=#94A3B8>  堆数:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            rTypeRow.AddChild(MakeTinyBtn("CntDec", "-", () =>
            {
                _nuclearInput.ReactorCount = Math.Max(1, _nuclearInput.ReactorCount - 1);
                RefreshAll();
            }));
            rTypeRow.AddChild(new PLabel("CntVal") { Text = $"<b>{_nuclearInput.ReactorCount}</b>", TextStyle = PUITuning.Fonts.TextLightStyle });
            rTypeRow.AddChild(MakeTinyBtn("CntInc", "+", () =>
            {
                _nuclearInput.ReactorCount = Math.Min(20, _nuclearInput.ReactorCount + 1);
                RefreshAll();
            }));
            paramCard.AddChild(rTypeRow);

            // Row B: Target Net Power Reverse Solver
            var pwrRow = CreateHRow("NucPwrRow");
            pwrRow.AddChild(new PLabel("PwrLbl") { Text = "<color=#4ADE80>目标净电(W):</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            pwrRow.AddChild(PlannerUiKit.CreateDarkInput(
                "TargetPwrInput",
                Math.Round(selT.NetPowerW).ToString(CultureInfo.InvariantCulture),
                84,
                (_, txt) =>
                {
                    if (double.TryParse((txt ?? "").Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out double w) && w >= 1000)
                    {
                        _nuclearInput = NuclearPowerEngine.SolveForTargetNetPower(w, _nuclearInput, dlcs);
                        SetStatus($"已按目标净发电 {w:N0} W 反推：{_nuclearInput.ReactorCount} 堆 × {_nuclearInput.WaterFlowPerReactorGs:0} g/s。");
                        RefreshAll();
                    }
                },
                PTextField.FieldType.Float));
            foreach (double kw in new[] { 8000.0, 15000.0, 22000.0, 30000.0 })
            {
                double capKw = kw;
                pwrRow.AddChild(MakeTinyBtn($"QKw_{capKw}", $"{capKw / 1000.0:0}kW", () =>
                {
                    _nuclearInput = NuclearPowerEngine.SolveForTargetNetPower(capKw, _nuclearInput, dlcs);
                    SetStatus($"已反推目标 {capKw / 1000.0:0} kW：{_nuclearInput.ReactorCount} 堆 × {_nuclearInput.WaterFlowPerReactorGs:0} g/s。");
                    RefreshAll();
                }));
            }
            paramCard.AddChild(pwrRow);

            // Row C: Water Flow per Reactor + Quick CLRR Presets
            var waterRow = CreateHRow("NucWaterRow");
            waterRow.AddChild(new PLabel("WLbl") { Text = "<color=#38BDF8>单堆供水(g/s):</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            waterRow.AddChild(MakeTinyBtn("WMinus", "-200", () =>
            {
                _nuclearInput.WaterFlowPerReactorGs = Math.Max(700.0, _nuclearInput.WaterFlowPerReactorGs - 200.0);
                RefreshAll();
            }));
            waterRow.AddChild(PlannerUiKit.CreateDarkInput(
                "WaterFlowInput",
                Math.Round(_nuclearInput.WaterFlowPerReactorGs).ToString(CultureInfo.InvariantCulture),
                68,
                (_, txt) =>
                {
                    if (double.TryParse((txt ?? "").Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out double v) && v > 0)
                    {
                        _nuclearInput.WaterFlowPerReactorGs = Math.Max(700.0, Math.Min(5000.0, v));
                        RefreshAll();
                    }
                },
                PTextField.FieldType.Float));
            waterRow.AddChild(MakeTinyBtn("WPlus", "+200", () =>
            {
                _nuclearInput.WaterFlowPerReactorGs = Math.Min(5000.0, _nuclearInput.WaterFlowPerReactorGs + 200.0);
                RefreshAll();
            }));
            foreach (double presetW in new[] { 1050.0, 1500.0, 4000.0, 5000.0 })
            {
                double capW = presetW;
                waterRow.AddChild(MakeTinyBtn($"QW_{capW}", $"{capW:0}", () =>
                {
                    _nuclearInput.WaterFlowPerReactorGs = capW;
                    RefreshAll();
                }));
            }
            paramCard.AddChild(waterRow);

            // Row D: Temperatures (dedicated clean row)
            var tempRow = CreateHRow("NucTempRow");
            tempRow.AddChild(new PLabel("InletLbl") { Text = "<color=#94A3B8>进水°C:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            tempRow.AddChild(PlannerUiKit.CreateDarkInput(
                "InletInput",
                _nuclearInput.WaterInletTempC.ToString("0.#", CultureInfo.InvariantCulture),
                48,
                (_, txt) =>
                {
                    if (double.TryParse((txt ?? "").Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out double v))
                    {
                        _nuclearInput.WaterInletTempC = Math.Max(5.0, Math.Min(95.0, v));
                        RefreshAll();
                    }
                },
                PTextField.FieldType.Float));
            tempRow.AddChild(MakeTinyBtn("In30", "30°", () => { _nuclearInput.WaterInletTempC = 30.0; RefreshAll(); }));
            tempRow.AddChild(MakeTinyBtn("In95", "95°", () => { _nuclearInput.WaterInletTempC = 95.0; RefreshAll(); }));
            tempRow.AddChild(new PLabel("RoomLbl") { Text = "<color=#94A3B8>  蒸汽室°C:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            tempRow.AddChild(PlannerUiKit.CreateDarkInput(
                "RoomInput",
                _nuclearInput.SteamRoomTempC.ToString("0.#", CultureInfo.InvariantCulture),
                48,
                (_, txt) =>
                {
                    if (double.TryParse((txt ?? "").Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out double v))
                    {
                        _nuclearInput.SteamRoomTempC = Math.Max(125.0, Math.Min(350.0, v));
                        RefreshAll();
                    }
                },
                PTextField.FieldType.Float));
            tempRow.AddChild(MakeTinyBtn("Rm200", "200°", () => { _nuclearInput.SteamRoomTempC = 200.0; RefreshAll(); }));
            paramCard.AddChild(tempRow);

            // Row E: Turbine Type + Aquatuner Loop Toggle
            var turbRow = CreateHRow("NucTurbRow");
            turbRow.AddChild(new PLabel("OptLbl") { Text = "<color=#94A3B8>汽轮机:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            turbRow.AddChild(MakeTinyBtn("TurbVan",
                _nuclearInput.TurbineType == "steam_turbine" ? "<color=#FACC15><b>[原版 5×3]</b></color>" : "原版 5×3", () =>
                {
                    _nuclearInput.TurbineType = "steam_turbine";
                    RefreshAll();
                }));
            if (hasIr)
            {
                turbRow.AddChild(MakeTinyBtn("TurbIr",
                    _nuclearInput.TurbineType == "ir_steam_engine_generator" ? "<color=#FACC15><b>[IR 小型 1×5]</b></color>" : "IR 小型 1×5", () =>
                    {
                        _nuclearInput.TurbineType = "ir_steam_engine_generator";
                        RefreshAll();
                    }));
            }
            turbRow.AddChild(MakeTinyBtn("AqToggle",
                _nuclearInput.UseAquatunerCooling ? "<color=#4ADE80><b>[液冷闭环:开]</b></color>" : "液冷闭环:关(纯裸堆)", () =>
                {
                    _nuclearInput.UseAquatunerCooling = !_nuclearInput.UseAquatunerCooling;
                    RefreshAll();
                }));
            paramCard.AddChild(turbRow);

            // Row F: Aquatuner Coolant Selection
            var coolRow = CreateHRow("NucCoolRow");
            coolRow.AddChild(new PLabel("CoolLbl") { Text = "<color=#94A3B8>液冷介质:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            foreach (var cid in new[] { "polluted_water", "nuclear_waste", "super_coolant" })
            {
                string capCid = cid;
                var mSpec = selT.AquatunerMatrix.FirstOrDefault(m => m.Id == capCid);
                string lbl = $"{mSpec?.ShortName ?? capCid} (1带{mSpec?.SafeTurbinesPerUnit ?? 1})";
                bool act = _nuclearInput.UseAquatunerCooling && _nuclearInput.CoolantType == capCid;
                coolRow.AddChild(MakeTinyBtn($"Cool_{capCid}", act ? $"<color=#38BDF8><b>[{lbl}]</b></color>" : lbl, () =>
                {
                    _nuclearInput.UseAquatunerCooling = true;
                    _nuclearInput.CoolantType = capCid;
                    RefreshAll();
                }));
            }
            paramCard.AddChild(coolRow);
            paramCard.AddTo(_leftContainer);

            // 3. Stability, Physical Specs & Mass-Energy Balance Card
            Color stabBg = per.Stability == "meltdown" ? PlannerUiKit.BgAlertCard
                : per.Stability == "high_risk" ? PlannerUiKit.BgWarnCard
                : PlannerUiKit.BgSuccessCard;
            string stabHex = per.Stability == "meltdown" ? "#F87171"
                : per.Stability == "high_risk" ? "#FBBF24"
                : per.Stability == "clrr_optimal" ? "#34D399"
                : "#38BDF8";

            var stabCard = PlannerUiKit.CreateCard("NucStabCard", stabBg);
            stabCard.AddChild(PlannerUiKit.MakeLeftLabel("StabTitle",
                $"<size=14><b><color={stabHex}>稳态判定：{per.StabilityLabel}</color></b></size>"));
            stabCard.AddChild(PlannerUiKit.MakeLeftLabel("TempLine",
                $"<size=14>堆芯 <color=#FB923C><b>{per.CoreTempC:0}°C</b></color> · 排汽 <color=#38BDF8><b>{per.SteamExhaustTempC:0}°C</b></color> · 熔毁余量 <color={stabHex}><b>{per.MeltdownMarginC:0}°C</b></color> · 断水缓冲 <color=#FACC15><b>{per.CoolantBufferSeconds:0.0}s</b></color></size>"));
            stabCard.AddChild(PlannerUiKit.MakeLeftLabel("SpecLine",
                $"<color=#94A3B8>堆体规格：{per.Footprint} · 水箱 {per.CoolantCapacityKg:0} kg · 燃料仓 {per.FuelCapacityKg:0} kg · 排气格 {per.VentCellCount} 格 · 辐射 {per.EmissionRads:0} rads</color>"));
            stabCard.AddChild(PlannerUiKit.MakeLeftLabel("StabAdv", $"<color=#CBD5E1>{per.StabilityAdvice}</color>"));

            string makeupText = tot.NetWaterMakeupGs <= 0.01 ? "0 g/s (完全闭环)" : $"{tot.NetWaterMakeupGs:0} g/s";
            stabCard.AddChild(PlannerUiKit.MakeLeftLabel("MassLine",
                $"<color=#E2E8F0><b>总物流 ({_nuclearInput.ReactorCount} 堆)</b>：浓缩铀 <color=#4ADE80><b>{tot.EnrichedUraniumKgPerCycle:0.#} kg/c</b></color> · 实耗水 <color=#38BDF8><b>{tot.WaterInGs:0} g/s</b></color> (净补水 {makeupText}) · 核废料 <color=#FACC15><b>{tot.NuclearWasteKgPerCycle:N0} kg/c</b></color></color>"));

            if (per.WasteBoilingWarning)
            {
                stabCard.AddChild(PlannerUiKit.MakeLeftLabel("WasteWarn",
                    $"<color=#F87171><b>废料气化警示</b>：排出废料 {per.CoreTempC:0}°C > {NuclearPowerEngine.WasteBoilingTempC:0.#}°C 沸点，须经网格砖悬空滴入蒸汽室速冷！</color>"));
            }
            stabCard.AddTo(_leftContainer);

            // =========================================================================
            // RIGHT COLUMN: KPIs + TURBINE/AQUATUNER + URANIUM ROUTES + QUICK REF
            // =========================================================================

            // 1. Top KPI Row
            PlannerUiKit.AddKpiRow(_rightContainer, "NucKpiRow1", new List<KpiTileData>
            {
                new KpiTileData
                {
                    Label = "反应堆有效发热",
                    Value = $"{tot.TotalHeatKdtu / 1000.0:0.00} MDTU/s",
                    ValueColor = "#FB923C",
                    Subtext = $"蒸汽 {per.SteamHeatKdtu * _nuclearInput.ReactorCount / 1000.0:0.00} + 废料 {per.WasteHeatKdtu * _nuclearInput.ReactorCount / 1000.0:0.00}"
                },
                new KpiTileData
                {
                    Label = "净发电量",
                    Value = $"{selT.NetPowerW / 1000.0:0.00} kW",
                    ValueColor = "#4ADE80",
                    Subtext = _nuclearInput.UseAquatunerCooling
                        ? $"毛 {selT.GrossPowerW / 1000.0:0.00}kW - 液冷 {selT.AquatunerAvgPowerW / 1000.0:0.00}kW"
                        : "未计液冷机耗电"
                },
                new KpiTileData
                {
                    Label = "推荐蒸汽机 / 液冷",
                    Value = _nuclearInput.UseAquatunerCooling
                        ? $"{selT.RecommendedCount} 台 / {selT.AquatunerCount} 液冷"
                        : $"{selT.RecommendedCount} 台 (裸堆)",
                    ValueColor = "#38BDF8",
                    Subtext = _nuclearInput.UseAquatunerCooling
                        ? $"1台液冷({coolantLabel})带 {selT.SafeTurbinesPerAquatuner} 台"
                        : $"理论 {selT.PureCountByHeat:0.00} 台"
                }
            });

            // 2. Turbine Comparison & Aquatuner Ratio Card (structured rows)
            var turbCard = PlannerUiKit.CreateCard("NucTurbCard");
            turbCard.AddChild(PlannerUiKit.MakeLeftLabel("THdr",
                $"<b><color=#38BDF8>蒸汽机配置与液冷配比（蒸汽室 {_nuclearInput.SteamRoomTempC:0}°C）</color></b>"));

            var vanRow = new PPanel("TRowVanPanel")
            {
                Direction = PanelDirection.Vertical,
                Alignment = TextAnchor.UpperLeft,
                Spacing = 2,
                Margin = new RectOffset(8, 8, 4, 4),
                BackColor = BgRow,
                FlexSize = Vector2.right
            };
            vanRow.AddChild(PlannerUiKit.MakeLeftLabel("V1",
                $"<b>原版蒸汽涡轮机 (5×3)</b> · 推荐 <color=#4ADE80><b>{vanT.RecommendedCount} 台</b></color> (裸堆 {vanT.PureCountByHeat:0.00} / 闭环 {vanT.ExactCountByHeat:0.00}) · 总宽 {vanT.TotalWidthTiles} 格"));
            vanRow.AddChild(PlannerUiKit.MakeLeftLabel("V2",
                $"<color=#CBD5E1>净电 <b>{vanT.NetPowerW:N0} W</b> · 液冷 {vanT.AquatunerCount} 台 (负载 {vanT.AquatunerLoadPercent:0}%) · 耗材 {vanT.RefinedMetalKg:N0}kg 金属 + {vanT.SecondaryMatKg:N0}kg 塑料</color>"));
            turbCard.AddChild(vanRow);

            if (hasIr)
            {
                var irRow = new PPanel("TRowIrPanel")
                {
                    Direction = PanelDirection.Vertical,
                    Alignment = TextAnchor.UpperLeft,
                    Spacing = 2,
                    Margin = new RectOffset(8, 8, 4, 4),
                    BackColor = BgRow,
                    FlexSize = Vector2.right
                };
                irRow.AddChild(PlannerUiKit.MakeLeftLabel("I1",
                    $"<b>小型蒸汽机 [工业革命 1×5]</b> · 推荐 <color=#38BDF8><b>{irT.RecommendedCount} 台</b></color> (裸堆 {irT.PureCountByHeat:0.00} / 闭环 {irT.ExactCountByHeat:0.00}) · 总宽 <b>{irT.TotalWidthTiles} 格</b>"));
                irRow.AddChild(PlannerUiKit.MakeLeftLabel("I2",
                    $"<color=#CBD5E1>净电 <b>{irT.NetPowerW:N0} W</b> · 液冷 {irT.AquatunerCount} 台 (负载 {irT.AquatunerLoadPercent:0}%) · 耗材 {irT.RefinedMetalKg:N0}kg 金属 + {irT.SecondaryMatKg:N0}kg 硫化橡胶</color>"));
                turbCard.AddChild(irRow);
            }

            // Aquatuner 1-to-N matrix line
            var aqParts = new List<string>();
            for (int i = 0; i < vanT.AquatunerMatrix.Count; i++)
            {
                var vm = vanT.AquatunerMatrix[i];
                var sm = irT.AquatunerMatrix[i];
                string seg = hasIr
                    ? $"<b>{vm.ShortName}</b>: 原版1带<b>{vm.SafeTurbinesPerUnit}</b> / 小型1带<b>{sm.SafeTurbinesPerUnit}</b>"
                    : $"<b>{vm.ShortName}</b>({vm.CoolingKdtuPerUnit:0}kDTU): 1带<b>{vm.SafeTurbinesPerUnit}</b>台({vm.MaxTurbinesPerUnit:0.00})";
                aqParts.Add(seg);
            }
            turbCard.AddChild(PlannerUiKit.MakeLeftLabel("AqMatrix",
                $"<color=#4ADE80>1 台液冷机(1200W)带载：</color><color=#E2E8F0>{string.Join("  |  ", aqParts)}</color>"));

            if (selT.WastedHeatPercent > 0.5)
            {
                turbCard.AddChild(PlannerUiKit.MakeLeftLabel("TWarn",
                    $"<color=#FBBF24>提示：蒸汽室 {_nuclearInput.SteamRoomTempC:0}°C 高于 200°C 满载线，约 {selT.WastedHeatPercent:0.#}% 热量不额外增电。</color>"));
            }
            turbCard.AddTo(_rightContainer);

            // 3. Uranium Supply Routes Card (Selector Switch Mode)
            var uCard = PlannerUiKit.CreateCard("NucUraniumCard");
            uCard.AddChild(PlannerUiKit.MakeLeftLabel("UHdr",
                $"<b><color=#4ADE80>浓缩铀供给方案切换（总需求 {tot.EnrichedUraniumKgPerCycle:0.#} kg/c · 自产废料 {tot.NuclearWasteKgPerCycle:N0} kg/c）</color></b>"));

            var activeRoute = plan.UraniumRoutes.FirstOrDefault(r => r.Id == _selectedNuclearRouteId)
                ?? plan.UraniumRoutes.FirstOrDefault(r => r.AvailableWithDlcs)
                ?? plan.UraniumRoutes.FirstOrDefault();
            if (activeRoute != null)
                _selectedNuclearRouteId = activeRoute.Id;

            var routeBtns = new List<PButton>();
            foreach (var r in plan.UraniumRoutes)
            {
                var capR = r;
                bool isSel = activeRoute != null && capR.Id == activeRoute.Id;
                string shortName = capR.Name.Split('（', '(')[0].Trim();
                string btnText = isSel
                    ? $"<color=#4ADE80><b>[{shortName}]</b></color>"
                    : (capR.AvailableWithDlcs ? shortName : $"<color=#64748B>{shortName}</color>");
                routeBtns.Add(MakeTinyBtn($"URBtn_{capR.Id}", btnText, () =>
                {
                    _selectedNuclearRouteId = capR.Id;
                    RefreshAll();
                }));
            }
            PlannerUiKit.AddWrappedButtonRows(uCard, "NucURSwitchRow", "<color=#94A3B8>选择方案:</color>", routeBtns, maxPerRow: 2);

            if (activeRoute != null)
            {
                string availTag = activeRoute.AvailableWithDlcs ? "<color=#4ADE80>[已启用]</color>" : "<color=#FBBF24>[未启对应DLC]</color>";
                var rPanel = new PPanel($"UR_{activeRoute.Id}")
                {
                    Direction = PanelDirection.Vertical,
                    Alignment = TextAnchor.UpperLeft,
                    Spacing = 4,
                    Margin = new RectOffset(10, 10, 7, 7),
                    BackColor = BgRow,
                    FlexSize = Vector2.right
                };
                rPanel.AddChild(PlannerUiKit.MakeLeftLabel("T",
                    $"<size=14>{availTag} <b>{activeRoute.Name}</b> · <color=#38BDF8>{activeRoute.YieldLabel}</color></size>"));
                rPanel.AddChild(PlannerUiKit.MakeLeftLabel("Kpi",
                    $"<size=14>铀矿净耗 <color=#FACC15><b>{activeRoute.UraniumOreKgPerCycle:0.#} kg/c</b></color> · 平均耗电 <color=#FB923C><b>{activeRoute.AvgPowerW:0} W</b></color> (峰值 {activeRoute.PeakPowerW:0} W)</size>"));
                rPanel.AddChild(PlannerUiKit.MakeLeftLabel("Cfg",
                    $"<color=#E2E8F0><b>设备配置：</b>{activeRoute.ExactUnitsText}</color>"));
                rPanel.AddChild(PlannerUiKit.MakeLeftLabel("Mat",
                    $"<color=#CBD5E1><b>建造耗材：</b>{activeRoute.ConstructionMats}</color>"));
                if (activeRoute.ExtraInputs.Count > 0)
                {
                    rPanel.AddChild(PlannerUiKit.MakeLeftLabel("Ext",
                        $"<color=#CBD5E1><b>附加输入：</b>{string.Join("；", activeRoute.ExtraInputs)}</color>"));
                }
                if (activeRoute.Byproducts.Count > 0)
                {
                    rPanel.AddChild(PlannerUiKit.MakeLeftLabel("Byp",
                        $"<color=#38BDF8><b>副产物：</b>{string.Join("；", activeRoute.Byproducts)}</color>"));
                }
                if (!string.IsNullOrEmpty(activeRoute.Highlights))
                {
                    rPanel.AddChild(PlannerUiKit.MakeLeftLabel("Hi",
                        $"<color=#94A3B8><b>特点：</b>{activeRoute.Highlights}</color>"));
                }
                uCard.AddChild(rPanel);
            }
            uCard.AddTo(_rightContainer);

            // 4. Compact Calibration & Safety Reference Card (bottom right)
            var mechCard = PlannerUiKit.CreateCard("NucMechCard");
            mechCard.AddChild(PlannerUiKit.MakeLeftLabel("MechHdr",
                "<b><color=#FACC15>30°C 满水基准 (~3,864 g/s) & 防熔毁红线</color></b>"));
            string wikiLine = string.Join("  |  ", plan.WikiCalibrationRows.Select(r =>
                $"<b>{r.SteamTempC}°C</b>: 裸{r.PureVanillaTurbines:0.00} / 闭环{Math.Ceiling(r.LoopVanillaTurbines):0}台"));
            mechCard.AddChild(PlannerUiKit.MakeLeftLabel("WikiCal", $"<color=#38BDF8>{wikiLine}</color>"));
            mechCard.AddChild(PlannerUiKit.MakeLeftLabel("M1",
                $"<color=#94A3B8>红线：① 周围气压 <{NuclearPowerEngine.ReactorOverpressureKg:0} kg/格（超压阻塞必熔毁）；② 堆芯 <2,726.85°C；③ 核废料速冷至 <526.85°C 防气化。</color>"));
            mechCard.AddTo(_rightContainer);
        }
    }
}
