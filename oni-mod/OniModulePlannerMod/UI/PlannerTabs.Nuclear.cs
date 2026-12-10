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
        // ==================== TAB 7: NUCLEAR POWER DESIGN (WIKI PHYSICS / AQUATUNER RATIO / URANIUM) ====================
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

            // ---------------- LEFT COLUMN: PRESETS + BI-DIRECTIONAL PARAMETERS ----------------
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
            PlannerUiKit.AddWrappedButtonRows(presetCard, "NucPresetRow", "<color=#94A3B8>方案:</color>", presetBtns, maxPerRow: 3);
            presetCard.AddTo(_leftContainer);

            // Bi-directional Solver Card
            var paramCard = PlannerUiKit.CreateCard("NucParamsCard");
            paramCard.AddChild(PlannerUiKit.MakeLeftLabel("Hdr", "<b><color=#38BDF8>双向参数调节（官方 Wiki 核电模型 · 改发电量/供水/液冷联动）</color></b>"));

            // Reactor type row
            var rTypeRow = CreateHRow("NucRTypeRow");
            rTypeRow.AddChild(new PLabel("RTLbl") { Text = "<color=#94A3B8>反应堆:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            rTypeRow.AddChild(MakeTinyBtn("RT_Research",
                _nuclearInput.ReactorType == "research_reactor" ? "<color=#FACC15><b>[研究性反应堆]</b></color>" : "研究性反应堆", () =>
                {
                    _nuclearInput.ReactorType = "research_reactor";
                    _nuclearInput.WaterFlowPerReactorGs = Math.Min(5000.0, _nuclearInput.WaterFlowPerReactorGs);
                    RefreshAll();
                }));
            if (hasIr)
            {
                rTypeRow.AddChild(MakeTinyBtn("RT_ABWR",
                    _nuclearInput.ReactorType == "ir_abwr_reactor" ? "<color=#FACC15><b>[工业革命 ABWR 堆]</b></color>" : "工业革命 ABWR 堆", () =>
                    {
                        _nuclearInput.ReactorType = "ir_abwr_reactor";
                        _nuclearInput.WaterFlowPerReactorGs = 6000.0;
                        RefreshAll();
                    }));
            }
            paramCard.AddChild(rTypeRow);

            // Target net power row (reverse solver)
            var pwrRow = CreateHRow("NucPwrRow");
            pwrRow.AddChild(new PLabel("PwrLbl") { Text = "<color=#4ADE80>目标净发电(W):</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            pwrRow.AddChild(PlannerUiKit.CreateDarkInput(
                "TargetPwrInput",
                Math.Round(selT.NetPowerW).ToString(CultureInfo.InvariantCulture),
                90,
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

            // Water flow per reactor row
            double maxWater = _nuclearInput.ReactorType == "ir_abwr_reactor" ? 6000.0 : 5000.0;
            double minWater = _nuclearInput.ReactorType == "ir_abwr_reactor" ? 1200.0 : 800.0;
            var waterRow = CreateHRow("NucWaterRow");
            waterRow.AddChild(new PLabel("WLbl") { Text = "<color=#38BDF8>单堆供水(g/s):</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            waterRow.AddChild(MakeTinyBtn("WMinus", "-200", () =>
            {
                _nuclearInput.WaterFlowPerReactorGs = Math.Max(minWater, _nuclearInput.WaterFlowPerReactorGs - 200.0);
                RefreshAll();
            }));
            waterRow.AddChild(PlannerUiKit.CreateDarkInput(
                "WaterFlowInput",
                Math.Round(_nuclearInput.WaterFlowPerReactorGs).ToString(CultureInfo.InvariantCulture),
                72,
                (_, txt) =>
                {
                    if (double.TryParse((txt ?? "").Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out double v) && v > 0)
                    {
                        _nuclearInput.WaterFlowPerReactorGs = Math.Max(minWater, Math.Min(maxWater, v));
                        RefreshAll();
                    }
                },
                PTextField.FieldType.Float));
            waterRow.AddChild(MakeTinyBtn("WPlus", "+200", () =>
            {
                _nuclearInput.WaterFlowPerReactorGs = Math.Min(maxWater, _nuclearInput.WaterFlowPerReactorGs + 200.0);
                RefreshAll();
            }));
            paramCard.AddChild(waterRow);

            if (_nuclearInput.ReactorType == "research_reactor")
            {
                var waterQuickRow = CreateHRow("NucWaterQuickRow");
                waterQuickRow.AddChild(new PLabel("WQLbl") { Text = "<color=#94A3B8>快捷供水:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
                foreach (double presetW in new[] { 1050.0, 1500.0, 4000.0, 5000.0 })
                {
                    double capW = presetW;
                    waterQuickRow.AddChild(MakeTinyBtn($"QW_{capW}", $"{capW:0} g/s", () =>
                    {
                        _nuclearInput.WaterFlowPerReactorGs = capW;
                        RefreshAll();
                    }));
                }
                paramCard.AddChild(waterQuickRow);
            }

            // Count + Temps row
            var envRow = CreateHRow("NucEnvRow");
            envRow.AddChild(new PLabel("CntLbl") { Text = "<color=#94A3B8>堆数:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            envRow.AddChild(MakeTinyBtn("CntDec", "-", () =>
            {
                _nuclearInput.ReactorCount = Math.Max(1, _nuclearInput.ReactorCount - 1);
                RefreshAll();
            }));
            envRow.AddChild(new PLabel("CntVal") { Text = $"<b>{_nuclearInput.ReactorCount}</b>", TextStyle = PUITuning.Fonts.TextLightStyle });
            envRow.AddChild(MakeTinyBtn("CntInc", "+", () =>
            {
                _nuclearInput.ReactorCount = Math.Min(20, _nuclearInput.ReactorCount + 1);
                RefreshAll();
            }));
            envRow.AddChild(new PLabel("InletLbl") { Text = "<color=#94A3B8> 进水°C:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            envRow.AddChild(PlannerUiKit.CreateDarkInput(
                "InletInput",
                _nuclearInput.WaterInletTempC.ToString("0.#", CultureInfo.InvariantCulture),
                44,
                (_, txt) =>
                {
                    if (double.TryParse((txt ?? "").Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out double v))
                    {
                        _nuclearInput.WaterInletTempC = Math.Max(5.0, Math.Min(95.0, v));
                        RefreshAll();
                    }
                },
                PTextField.FieldType.Float));
            envRow.AddChild(MakeTinyBtn("In30", "30°", () => { _nuclearInput.WaterInletTempC = 30.0; RefreshAll(); }));
            envRow.AddChild(MakeTinyBtn("In95", "95°", () => { _nuclearInput.WaterInletTempC = 95.0; RefreshAll(); }));
            envRow.AddChild(new PLabel("RoomLbl") { Text = "<color=#94A3B8> 蒸汽室°C:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            envRow.AddChild(PlannerUiKit.CreateDarkInput(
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
            paramCard.AddChild(envRow);

            // Turbine + Aquatuner cooling toggle (own row)
            var turbRow = CreateHRow("NucTurbRow");
            turbRow.AddChild(new PLabel("OptLbl") { Text = "<color=#94A3B8>配置:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            turbRow.AddChild(MakeTinyBtn("TurbSel",
                _nuclearInput.TurbineType == "steam_turbine" ? "汽轮机:原版5×3" : "汽轮机:IR小型1×5", () =>
                {
                    _nuclearInput.TurbineType = _nuclearInput.TurbineType == "steam_turbine"
                        ? "ir_steam_engine_generator"
                        : "steam_turbine";
                    RefreshAll();
                }));
            turbRow.AddChild(MakeTinyBtn("AqToggle",
                _nuclearInput.UseAquatunerCooling ? "<color=#4ADE80><b>[液冷闭环:开]</b></color>" : "液冷闭环:关(纯裸堆)", () =>
                {
                    _nuclearInput.UseAquatunerCooling = !_nuclearInput.UseAquatunerCooling;
                    RefreshAll();
                }));
            paramCard.AddChild(turbRow);

            // 3 Coolants (own row so buttons never clip right)
            var coolRow = CreateHRow("NucCoolRow");
            coolRow.AddChild(new PLabel("CoolLbl") { Text = "<color=#94A3B8>介质:</color>", TextStyle = PUITuning.Fonts.TextLightStyle });
            foreach (var cid in new[] { "polluted_water", "nuclear_waste", "super_coolant" })
            {
                string capCid = cid;
                var mSpec = selT.AquatunerMatrix.FirstOrDefault(m => m.Id == capCid);
                string lbl = $"{mSpec?.ShortName ?? capCid}(1带{mSpec?.SafeTurbinesPerUnit ?? 1})";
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

            // Stability & Mass-Energy Balance Card
            Color stabBg = per.Stability == "meltdown" ? PlannerUiKit.BgAlertCard
                : per.Stability == "high_risk" ? PlannerUiKit.BgWarnCard
                : PlannerUiKit.BgSuccessCard;
            string stabHex = per.Stability == "meltdown" ? "#F87171"
                : per.Stability == "high_risk" ? "#FBBF24"
                : per.Stability == "clrr_optimal" ? "#34D399"
                : "#38BDF8";
            var stabCard = PlannerUiKit.CreateCard("NucStabCard", stabBg);
            stabCard.AddChild(PlannerUiKit.MakeLeftLabel("StabTitle",
                $"<b><color={stabHex}>稳态判定：{per.StabilityLabel}</color></b> · 堆芯 {per.CoreTempC:0}°C / 排汽 {per.SteamExhaustTempC:0}°C（距熔毁余量 {per.MeltdownMarginC:0}°C）"));
            stabCard.AddChild(PlannerUiKit.MakeLeftLabel("StabAdv", $"<color=#E2E8F0>{per.StabilityAdvice}</color>"));
            string makeupText = tot.NetWaterMakeupGs <= 0.01 ? "0 g/s (完全闭环)" : $"{tot.NetWaterMakeupGs:0} g/s ({tot.NetWaterMakeupKgPerCycle:0} kg/c)";
            stabCard.AddChild(PlannerUiKit.MakeLeftLabel("MassLine",
                $"<color=#CBD5E1>总物流 ({_nuclearInput.ReactorCount} 堆)：浓缩铀 <b>{tot.EnrichedUraniumKgPerCycle:0.#} kg/c</b> · 实耗水 <b>{tot.WaterInGs:0} g/s</b>（闭环净补水 <b>{makeupText}</b>）· 蒸汽 {tot.SteamOutGs:0} g/s · 核废料 <b>{tot.NuclearWasteKgPerCycle:N0} kg/c</b> ({tot.NuclearWasteGs:0} g/s)</color>"));
            if (per.WasteBoilingWarning)
            {
                stabCard.AddChild(PlannerUiKit.MakeLeftLabel("WasteWarn",
                    $"<color=#F87171>废料气化警示：排出废料 {per.CoreTempC:0}°C > {NuclearPowerEngine.WasteBoilingTempC:0.#}°C 沸点，须悬空滴入蒸汽室速冷，否则气化为放射性尘埃（SHC 7.44→0.265）！</color>"));
            }
            stabCard.AddTo(_leftContainer);

            // Official Wiki 4-Temperature Calibration & Checklist Card
            var mechCard = PlannerUiKit.CreateCard("NucMechCard");
            mechCard.AddChild(PlannerUiKit.MakeLeftLabel("MechHdr", "<b><color=#FACC15>官方 Wiki 30°C 满水基准 (~3,804 g/s) 与防熔毁清单</color></b>"));
            string wikiLine = string.Join(" | ", plan.WikiCalibrationRows.Select(r =>
                $"<b>{r.SteamTempC}°C</b>:裸{r.PureVanillaTurbines:0.00}/闭环{Math.Ceiling(r.LoopVanillaTurbines):0}台"));
            mechCard.AddChild(PlannerUiKit.MakeLeftLabel("WikiCal", $"<color=#38BDF8>{wikiLine}</color>"));
            mechCard.AddChild(PlannerUiKit.MakeLeftLabel("M1",
                "<color=#E2E8F0>1) <b>100 倍核废料与零耗水</b>：10 kg/c 浓缩铀 → 1,000 kg/c 液态核废料 (SHC 7.44)；冷却水 100% 变蒸汽，95°C 蒸汽机回水闭环净补水 0 g/s。</color>"));
            mechCard.AddChild(PlannerUiKit.MakeLeftLabel("M2",
                $"<color=#E2E8F0>2) <b>三大红线</b>：① 周围气压严禁 >{NuclearPowerEngine.ReactorOverpressureKg:0} kg/格（阻塞排水必熔毁）；② 堆芯不可达 2,726.85°C (3000K)；③ 核废料需速冷至 <526.85°C 防气化。</color>"));
            mechCard.AddTo(_leftContainer);

            // ---------------- RIGHT COLUMN: KPIs + TURBINES + AQUATUNER MATRIX + URANIUM ----------------
            PlannerUiKit.AddKpiRow(_rightContainer, "NucKpiRow1", new List<KpiTileData>
            {
                new KpiTileData
                {
                    Label = "反应堆有效发热",
                    Value = $"{tot.TotalHeatKdtu / 1000.0:0.00} MDTU/s",
                    ValueColor = "#FB923C",
                    Subtext = $"蒸汽 {per.SteamHeatKdtu * _nuclearInput.ReactorCount / 1000.0:0.2} + 废料 {per.WasteHeatKdtu * _nuclearInput.ReactorCount / 1000.0:0.2}"
                },
                new KpiTileData
                {
                    Label = "净发电量",
                    Value = $"{selT.NetPowerW / 1000.0:0.2} kW",
                    ValueColor = "#4ADE80",
                    Subtext = _nuclearInput.UseAquatunerCooling
                        ? $"毛 {selT.GrossPowerW / 1000.0:0.2}kW - 液冷 {selT.AquatunerAvgPowerW / 1000.0:0.2}kW"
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

            // Turbine comparison + Aquatuner "1 AT cools how many turbines" card
            var turbCard = PlannerUiKit.CreateCard("NucTurbCard");
            turbCard.AddChild(PlannerUiKit.MakeLeftLabel("THdr",
                $"<b><color=#38BDF8>蒸汽机配置对比 & 1 台液冷机带载核算（蒸汽室 {_nuclearInput.SteamRoomTempC:0}°C · 自热 原版{vanT.SelfHeatPerUnitKdtu:0.#}/小型{irT.SelfHeatPerUnitKdtu:0.#} kDTU/s）</color></b>"));
            turbCard.AddChild(PlannerUiKit.MakeLeftLabel("TRowVan",
                $"• <b>原版蒸汽涡轮机 (5×3)</b>：推荐 <color=#4ADE80><b>{vanT.RecommendedCount} 台</b></color> (Wiki裸堆 {vanT.PureCountByHeat:0.00} / 闭环 {vanT.ExactCountByHeat:0.00}) · 宽 {vanT.TotalWidthTiles} 格 · 净电 <b>{vanT.NetPowerW:N0} W</b> · 液冷 {vanT.AquatunerCount} 台 · 耗材 {vanT.RefinedMetalKg:N0}kg金属+{vanT.SecondaryMatKg:N0}kg塑料"));
            turbCard.AddChild(PlannerUiKit.MakeLeftLabel("TRowIr",
                $"• <b>小型蒸汽机 [工业革命 1×5]</b>：推荐 <color=#38BDF8><b>{irT.RecommendedCount} 台</b></color> (裸堆 {irT.PureCountByHeat:0.00} / 闭环 {irT.ExactCountByHeat:0.00}) · 总宽 <b>{irT.TotalWidthTiles} 格</b> · 净电 <b>{irT.NetPowerW:N0} W</b> · 液冷 {irT.AquatunerCount} 台 · 耗材 {irT.RefinedMetalKg:N0}kg金属+{irT.SecondaryMatKg:N0}硫化橡胶"));

            var aqLineParts = new List<string>();
            for (int i = 0; i < vanT.AquatunerMatrix.Count; i++)
            {
                var vm = vanT.AquatunerMatrix[i];
                var sm = irT.AquatunerMatrix[i];
                aqLineParts.Add($"<b>{vm.ShortName}</b>({vm.CoolingKdtuPerUnit:0}kDTU/s): 原版<b>1带{vm.SafeTurbinesPerUnit}台</b>({vm.MaxTurbinesPerUnit:0.00}) / 小型<b>1带{sm.SafeTurbinesPerUnit}台</b>");
            }
            turbCard.AddChild(PlannerUiKit.MakeLeftLabel("AqMatrix",
                $"<color=#4ADE80>液冷机带载(1台1200W):</color> <color=#E2E8F0>{string.Join(" · ", aqLineParts)}</color>"));

            if (selT.WastedHeatPercent > 0.5)
            {
                turbCard.AddChild(PlannerUiKit.MakeLeftLabel("TWarn",
                    $"<color=#FBBF24>提示：当前蒸汽室 {_nuclearInput.SteamRoomTempC:0}°C 高于 200°C 满载线，约 {selT.WastedHeatPercent:0.#}% 热量不额外增电（建议 195~200°C）。</color>"));
            }
            turbCard.AddTo(_rightContainer);

            // Uranium Supply Routes Card
            var uCard = PlannerUiKit.CreateCard("NucUraniumCard");
            uCard.AddChild(PlannerUiKit.MakeLeftLabel("UHdr",
                $"<b><color=#4ADE80>浓缩铀供给方案对比（总需求 {tot.EnrichedUraniumKgPerCycle:0.#} kg/周期 · 自产废料 {tot.NuclearWasteKgPerCycle:N0} kg/周期）</color></b>"));

            foreach (var r in plan.UraniumRoutes)
            {
                string availTag = r.AvailableWithDlcs ? "<color=#4ADE80>[已启用]</color>" : "<color=#94A3B8>[未启DLC]</color>";
                var rPanel = new PPanel($"UR_{r.Id}")
                {
                    Direction = PanelDirection.Vertical,
                    Alignment = TextAnchor.UpperLeft,
                    Spacing = 2,
                    Margin = new RectOffset(8, 8, 5, 5),
                    BackColor = BgRow,
                    FlexSize = Vector2.right
                };
                rPanel.AddChild(PlannerUiKit.MakeLeftLabel("T",
                    $"{availTag} <b>{r.Name}</b> · <color=#38BDF8>{r.YieldLabel}</color>"));
                rPanel.AddChild(PlannerUiKit.MakeLeftLabel("S",
                    $"<color=#E2E8F0>配置：{r.ExactUnitsText} · 铀矿 <b>{r.UraniumOreKgPerCycle:0.#} kg/c</b> · 平均耗电 {r.AvgPowerW:0} W (峰值 {r.PeakPowerW:0} W)</color>"));
                string extra = r.ExtraInputs.Count > 0 ? $" · 附加：{string.Join("；", r.ExtraInputs)}" : "";
                string byp = r.Byproducts.Count > 0 ? $" · 副产：{string.Join("；", r.Byproducts)}" : "";
                rPanel.AddChild(PlannerUiKit.MakeLeftLabel("M",
                    $"<color=#CBD5E1>建造：{r.ConstructionMats}{extra}{byp}</color>"));
                rPanel.AddChild(PlannerUiKit.MakeLeftLabel("H",
                    $"<color=#94A3B8>{r.Highlights}</color>"));
                uCard.AddChild(rPanel);
            }
            uCard.AddTo(_rightContainer);
        }
    }
}
