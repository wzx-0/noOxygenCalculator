# 建筑与工业设备 Wiki (Buildings)

| ID | 中文名 | 英文名 | 来源/DLC | 电力(W) | 总产热(kDTU/s) | 含复合配方 | 转化/发电概览 |
| --- | --- | --- | --- | ---: | ---: | --- | --- |
| `AIO_BigNuclearReactor` | AIO_BigNuclearReactor | AIO_BigNuclearReactor | industrial_rev | 2000.0 | 0.0 | 否 | - |
| `AIO_FacilityDoor` | AIO_FacilityDoor | AIO_FacilityDoor | industrial_rev | 0.0 | 0.0 | 否 | - |
| `AIO_FridgeLarge` | AIO_FridgeLarge | AIO_FridgeLarge | industrial_rev | 0.0 | 0.125 | 否 | - |
| `AIO_MetalLadder` | AIO_MetalLadder | AIO_MetalLadder | industrial_rev | 0.0 | 0.0 | 否 | - |
| `AIO_MosaicTile` | AIO_MosaicTile | AIO_MosaicTile | industrial_rev | 0.0 | 0.0 | 否 | - |
| `AIO_WoodenDoor` | AIO_WoodenDoor | AIO_WoodenDoor | industrial_rev | 0.0 | 0.0 | 否 | - |
| `AlgaeVat` | AlgaeVat | AlgaeVat | industrial_rev | 60.0 | 2.0 | 否 | SimHashes.Algae.CreateTag()(0.06)+SimHashes.Water.CreateTag()(0.8) → ; SimHashes.CarbonDioxide.CreateTag()(0.00859) →  |
| `Biochemistry_AlgaeGrowingBasin` | Biochemistry_AlgaeGrowingBasin | Biochemistry_AlgaeGrowingBasin | industrial_rev | 90.0 | 1.01 | 否 | ModElements.VegetableOil_Liquid.Tag(0.06)+SimHashes.Dirt.CreateTag()(0.44) → Algae(0.5) |
| `Biochemistry_AnaerobicDigester` | Biochemistry_AnaerobicDigester | Biochemistry_AnaerobicDigester | industrial_rev | 90.0 | 3.2 | 否 | - |
| `Biochemistry_BiodieselRefinery` | Biochemistry_BiodieselRefinery | Biochemistry_BiodieselRefinery | industrial_rev | 480.0 | 10.0 | 否 | ModElements.VegetableOil_Liquid.Tag(3.5)+SimHashes.Ethanol.CreateTag()(1.5) →  |
| `Biochemistry_BioplasticPrinter` | Biochemistry_BioplasticPrinter | Biochemistry_BioplasticPrinter | industrial_rev | 240.0 | 4.0 | 否 | tag(0.9)+SimHashes.CarbonDioxide.CreateTag()(0.1) → BioPlastic_Solid(0.5) |
| `Biochemistry_ExpellerPress` | Biochemistry_ExpellerPress | Biochemistry_ExpellerPress | industrial_rev | 120.0 | 3.2 | 否 | - |
| `Biochemistry_SynthesizerPhytoOil` | Biochemistry_SynthesizerPhytoOil | Biochemistry_SynthesizerPhytoOil | industrial_rev | 90.0 | 6.0 | 否 | - |
| `CabinetFrozen` | CabinetFrozen | CabinetFrozen | industrial_rev | 240.0 | 0.125 | 否 | - |
| `CabinetNormal` | CabinetNormal | CabinetNormal | industrial_rev | 0.0 | 0.0 | 否 | - |
| `CementMixer` | CementMixer | CementMixer | industrial_rev | 120.0 | 20.0 | 是 | - |
| `Chemical_AIO_ChlorinePump` | Chemical_AIO_ChlorinePump | Chemical_AIO_ChlorinePump | industrial_rev | 10.0 | 0.0 | 否 | - |
| `Chemical_AdvancedKiln` | Chemical_AdvancedKiln | Chemical_AdvancedKiln | industrial_rev | 800.0 | 20.0 | 是 | - |
| `Chemical_AdvancedMetalRefinery` | Chemical_AdvancedMetalRefinery | Chemical_AdvancedMetalRefinery | industrial_rev | 3000.0 | 16.0 | 是 | - |
| `Chemical_AmmoniaBreaker` | Chemical_AmmoniaBreaker | Chemical_AmmoniaBreaker | industrial_rev | 840.0 | 36.0 | 否 | ModElements.Ammonia_Gas.Tag(1.0)+SimHashes.Iron.CreateTag()(0.01) → Hydrogen(0.75)+Nitrogen_Gas(0.25)+Rust(0.01) |
| `Chemical_AmmoniaCompressor` | Chemical_AmmoniaCompressor | Chemical_AmmoniaCompressor | industrial_rev | 480.0 | 0.0 | 否 | ModElements.Ammonia_Gas.Tag(1.0) → Ammonia_Liquid(1.0) |
| `Chemical_CarbonDioxideCompressor` | Chemical_CarbonDioxideCompressor | Chemical_CarbonDioxideCompressor | industrial_rev | 480.0 | 0.0 | 否 | SimHashes.CarbonDioxide.CreateTag()(1.0) →  |
| `Chemical_Co2Pump` | Chemical_Co2Pump | Chemical_Co2Pump | industrial_rev | 10.0 | 0.0 | 否 | - |
| `Chemical_CrudeOilRefinery` | Chemical_CrudeOilRefinery | Chemical_CrudeOilRefinery | industrial_rev | 480.0 | 10.0 | 否 | SimHashes.CrudeOil.CreateTag()(9.5)+SimHashes.Steam.CreateTag()(0.5) → Petroleum(5.0)+Naphtha(2.5)+Methane(1.0)+Bitumen(0.5)+SourWater_Liquid(1.0) |
| `Chemical_CrudeOilRefineryStaged` | Chemical_CrudeOilRefineryStaged | Chemical_CrudeOilRefineryStaged | industrial_rev | 960.0 | 18.0 | 否 | SimHashes.CrudeOil.CreateTag()(9.5)+SimHashes.Steam.CreateTag()(0.5) → Petroleum(5.0)+Naphtha(2.5)+Methane(1.0)+Bitumen(0.5)+SourWater_Liquid(1.0); SimHashes.Naphtha.CreateTag()(2.5)+SimHashes.Hydrogen.CreateTag()(0.21) → Petroleum(1.125)+Methane(0.25)+Bitumen(1.125) |
| `Chemical_EndothermicUnit` | Chemical_EndothermicUnit | Chemical_EndothermicUnit | industrial_rev | 50.0 | -300.0 | 否 | SimHashes.Water.CreateTag()(0.89)+ModElements.AmmoniumSalt_Solid.Tag(0.11) → AmmoniumWater_Liquid(1.0) |
| `Chemical_GlassFoundry` | Chemical_GlassFoundry | Chemical_GlassFoundry | industrial_rev | 2400.0 | 8.0 | 是 | - |
| `Chemical_MixingUnit` | Chemical_MixingUnit | Chemical_MixingUnit | industrial_rev | 800.0 | 10.0 | 是 | - |
| `Chemical_NaphthaReformer` | Chemical_NaphthaReformer | Chemical_NaphthaReformer | industrial_rev | 360.0 | 8.0 | 否 | SimHashes.Naphtha.CreateTag()(2.5)+SimHashes.Hydrogen.CreateTag()(0.21) → Petroleum(1.125)+Methane(0.25)+Bitumen(1.125) |
| `Chemical_RawGasRefinery` | Chemical_RawGasRefinery | Chemical_RawGasRefinery | industrial_rev | 420.0 | 18.0 | 否 | ModElements.RawNaturalGas_Gas.Tag(1.0)+SimHashes.Steam.CreateTag()(0.5) → Methane(0.75)+Propane(0.525)+SourWater_Liquid(0.225) |
| `Chemical_RayonLoom` | Chemical_RayonLoom | Chemical_RayonLoom | industrial_rev | 480.0 | 32.5 | 否 | FUEL_TAG(0.1) → Steam(0.025) |
| `Chemical_SelectiveArcFurnace` | Chemical_SelectiveArcFurnace | Chemical_SelectiveArcFurnace | industrial_rev | 1200.0 | 32.0 | 是 | - |
| `Chemical_SmallCrusherMill` | Chemical_SmallCrusherMill | Chemical_SmallCrusherMill | industrial_rev | 0.0 | 20.0 | 是 | - |
| `Chemical_SourGasSweetener` | Chemical_SourGasSweetener | Chemical_SourGasSweetener | industrial_rev | 120.0 | 3.0 | 否 | SimHashes.SourGas.CreateTag()(1.0)+SimHashes.RefinedCarbon.CreateTag()(0.1) →  |
| `Chemical_SynthesizerNitric` | Chemical_SynthesizerNitric | Chemical_SynthesizerNitric | industrial_rev | 240.0 | 12.0 | 否 | SimHashes.Oxygen.CreateTag()(0.64)+ModElements.Ammonia_Gas.Tag(0.17) → ; SimHashes.Salt.CreateTag()(0.85)+ModElements.SulphuricAcid_Liquid.Tag(0.48999998) →  |
| `Chemical_SynthesizerSaltWater` | Chemical_SynthesizerSaltWater | Chemical_SynthesizerSaltWater | industrial_rev | 90.0 | 6.0 | 否 | SimHashes.Water.CreateTag()(4.65)+SimHashes.Salt.CreateTag()(0.35) → SaltWater(5.0) |
| `Chemical_SynthesizerSulfuric` | Chemical_SynthesizerSulfuric | Chemical_SynthesizerSulfuric | industrial_rev | 120.0 | 12.0 | 否 | SimHashes.Steam.CreateTag()(0.18)+SimHashes.Sulfur.CreateTag()(0.32)+SimHashes.Oxygen.CreateTag()(0.48) → SulphuricAcid_Liquid(0.98); SimHashes.Steam.CreateTag()(0.18)+SimHashes.FoolsGold.CreateTag()(0.6)+SimHashes.Oxygen.CreateTag()(0.6) → SulphuricAcid_Liquid(0.98)+Rust(0.4) |
| `CoralVat` | CoralVat | CoralVat | industrial_rev | 360.0 | 2.0 | 否 | SimHashes.SaltWater.CreateTag()(2.0)+tag(0.05) → ; SimHashes.Brine.CreateTag()(2.0)+tag(0.05) → ; tag(0.1) →  |
| `CustomSolarPanel` | CustomSolarPanel | CustomSolarPanel | industrial_rev | -80.0 | 0.0 | 否 | - |
| `CustomSteamGenerator` | CustomSteamGenerator | CustomSteamGenerator | industrial_rev | 0.0 | 1.3333 | 否 | - |
| `DecompressionGasValve` | DecompressionGasValve | DecompressionGasValve | industrial_rev | 0.0 | 0.0 | 否 | - |
| `DecompressionLiquidValve` | DecompressionLiquidValve | DecompressionLiquidValve | industrial_rev | 0.0 | 0.0 | 否 | - |
| `EthanolStill` | EthanolStill | EthanolStill | industrial_rev | 120.0 | 30.0 | 否 | SimHashes.Sucrose.CreateTag()(0.2)+SimHashes.Water.CreateTag()(1.0)+SimHashes.SlimeMold.CreateTag()(0.05) → Ethanol(0.8)+CarbonDioxide(0.2) |
| `FridgePod` | FridgePod | FridgePod | industrial_rev | 0.0 | 0.125 | 否 | - |
| `GlassDoorComplex` | GlassDoorComplex | GlassDoorComplex | industrial_rev | 120.0 | 0.0 | 否 | - |
| `GlassDoorSimple` | GlassDoorSimple | GlassDoorSimple | industrial_rev | 0.0 | 0.0 | 否 | - |
| `HPAVentGas` | HPAVentGas | HPAVentGas | industrial_rev | 120.0 | 0.0 | 否 | - |
| `HPAVentLiquid` | HPAVentLiquid | HPAVentLiquid | industrial_rev | 120.0 | 0.0 | 否 | - |
| `HPA_InBox` | HPA_InBox | HPA_InBox | industrial_rev | 0.0 | 2.0 | 否 | - |
| `HPA_MultiGasFilter` | HPA_MultiGasFilter | HPA_MultiGasFilter | industrial_rev | 360.0 | 0.0 | 否 | - |
| `HPA_MultiLiquidFilter` | HPA_MultiLiquidFilter | HPA_MultiLiquidFilter | industrial_rev | 360.0 | 0.0 | 否 | - |
| `HPA_MultiSolidFilter` | HPA_MultiSolidFilter | HPA_MultiSolidFilter | industrial_rev | 360.0 | 0.0 | 否 | - |
| `HPA_RailMerger` | HPA_RailMerger | HPA_RailMerger | industrial_rev | 60.0 | 0.0 | 否 | - |
| `HPA_SolidRail` | HPA_SolidRail | HPA_SolidRail | industrial_rev | 0.0 | 0.0 | 否 | - |
| `HPA_SolidRailBridge` | HPA_SolidRailBridge | HPA_SolidRailBridge | industrial_rev | 0.0 | 0.0 | 否 | - |
| `HPA_SolidRailBridgeTile` | HPA_SolidRailBridgeTile | HPA_SolidRailBridgeTile | industrial_rev | 0.0 | 0.0 | 否 | - |
| `HPA_SolidRailValve` | HPA_SolidRailValve | HPA_SolidRailValve | industrial_rev | 0.0 | 0.0 | 否 | - |
| `HPA_SolidRail_Insulated` | HPA_SolidRail_Insulated | HPA_SolidRail_Insulated | industrial_rev | 0.0 | 0.0 | 否 | - |
| `HPA_TransferArm` | HPA_TransferArm | HPA_TransferArm | industrial_rev | 0.0 | 0.0 | 否 | - |
| `HepCalcinator` | HepCalcinator | HepCalcinator | industrial_rev | 3000.0 | 20.0 | 是 | - |
| `HepCentrifuge` | HepCentrifuge | HepCentrifuge | industrial_rev | 800.0 | 3.0 | 否 | SimHashes.Yellowcake.CreateTag()(0.05) → EnrichedUranium(0.035)+DepletedUranium(0.015) |
| `HepProjector` | HepProjector | HepProjector | industrial_rev | 0.0 | 0.0 | 否 | ModAssets.Tags.AIO_RadEmitterInputMaterial(0.008) →  |
| `HighPressureGasConduit` | HighPressureGasConduit | HighPressureGasConduit | industrial_rev | 0.0 | 0.0 | 否 | - |
| `HighPressureGasConduitBridge` | HighPressureGasConduitBridge | HighPressureGasConduitBridge | industrial_rev | 0.0 | 0.0 | 否 | - |
| `HighPressureLiquidConduit` | HighPressureLiquidConduit | HighPressureLiquidConduit | industrial_rev | 0.0 | 0.0 | 否 | - |
| `HighPressureLiquidConduitBridge` | HighPressureLiquidConduitBridge | HighPressureLiquidConduitBridge | industrial_rev | 0.0 | 0.0 | 否 | - |
| `HightechBigFridge` | HightechBigFridge | HightechBigFridge | industrial_rev | 0.0 | 0.125 | 否 | - |
| `HightechSmallFridge` | HightechSmallFridge | HightechSmallFridge | industrial_rev | 0.0 | 0.125 | 否 | - |
| `InsulationCompositionTile` | InsulationCompositionTile | InsulationCompositionTile | industrial_rev | 0.0 | 0.0 | 否 | - |
| `LightReactor` | LightReactor | LightReactor | industrial_rev | 0.0 | 0.0 | 否 | - |
| `LogicAlertLight` | LogicAlertLight | LogicAlertLight | industrial_rev | 8.0 | 0.0 | 否 | - |
| `LogisticBridge` | LogisticBridge | LogisticBridge | industrial_rev | 0.0 | 0.0 | 否 | - |
| `LogisticFilter` | LogisticFilter | LogisticFilter | industrial_rev | 0.0 | 0.0 | 否 | - |
| `LogisticLoader` | LogisticLoader | LogisticLoader | industrial_rev | 0.0 | 0.0 | 否 | - |
| `LogisticOutBox` | LogisticOutBox | LogisticOutBox | industrial_rev | 0.0 | 0.0 | 否 | - |
| `LogisticRail` | LogisticRail | LogisticRail | industrial_rev | 0.0 | 0.0 | 否 | - |
| `LogisticRailValve` | LogisticRailValve | LogisticRailValve | industrial_rev | 0.0 | 0.0 | 否 | - |
| `LogisticTransferArm` | LogisticTransferArm | LogisticTransferArm | industrial_rev | 0.0 | 0.0 | 否 | - |
| `LogisticVent` | LogisticVent | LogisticVent | industrial_rev | 0.0 | 0.0 | 否 | - |
| `MedGasReservoir` | MedGasReservoir | MedGasReservoir | industrial_rev | 0.0 | 0.0 | 否 | - |
| `MedLiquidReservoir` | MedLiquidReservoir | MedLiquidReservoir | industrial_rev | 0.0 | 0.0 | 否 | - |
| `Metallurgy_BallCrusherMill` | Metallurgy_BallCrusherMill | Metallurgy_BallCrusherMill | industrial_rev | 800.0 | 14.0 | 是 | - |
| `Metallurgy_PyrolysisKiln` | Metallurgy_PyrolysisKiln | Metallurgy_PyrolysisKiln | industrial_rev | 0.0 | 20.0 | 否 | SimHashes.WoodLog.CreateTag()(1.0) → Carbon(0.5)+CarbonDioxide(0.1) |
| `Mining_AugerDrill` | Mining_AugerDrill | Mining_AugerDrill | industrial_rev | 0.0 | 0.0 | 是 | fuelTag(3.0) →  |
| `Mining_CNCMachine` | Mining_CNCMachine | Mining_CNCMachine | industrial_rev | 1000.0 | 10.0 | 是 | - |
| `Mining_MineralDrill` | Mining_MineralDrill | Mining_MineralDrill | industrial_rev | 1200.0 | 20.0 | 是 | - |
| `PressureGasPump` | PressureGasPump | PressureGasPump | industrial_rev | 0.0 | 0.0 | 否 | - |
| `PressureLiquidPump` | PressureLiquidPump | PressureLiquidPump | industrial_rev | 0.0 | 2.0 | 否 | - |
| `ReinforcedConcreteTile` | ReinforcedConcreteTile | ReinforcedConcreteTile | industrial_rev | 0.0 | 0.0 | 否 | - |
| `SimpleFridge` | SimpleFridge | SimpleFridge | industrial_rev | 0.0 | 0.125 | 否 | - |
| `SlimeVat` | SlimeVat | SlimeVat | industrial_rev | 360.0 | 2.0 | 否 | SimHashes.Water.CreateTag()(0.05) → SlimeMold(0.05); SimHashes.ContaminatedOxygen.CreateTag()(0.025)+SimHashes.Dirt.CreateTag()(0.05) → SlimeMold(0.075) |
| `SmallGasReservoirDefault` | SmallGasReservoirDefault | SmallGasReservoirDefault | industrial_rev | 0.0 | 0.0 | 否 | - |
| `SmallLiquidReservoirDefault` | SmallLiquidReservoirDefault | SmallLiquidReservoirDefault | industrial_rev | 0.0 | 0.0 | 否 | - |
| `SpaceBox` | SpaceBox | SpaceBox | industrial_rev | 0.0 | 0.0 | 否 | - |
| `SpacerTileSolid` | SpacerTileSolid | SpacerTileSolid | industrial_rev | 0.0 | 0.0 | 否 | - |
| `SpacerTileWindow` | SpacerTileWindow | SpacerTileWindow | industrial_rev | 0.0 | 0.0 | 否 | - |
| `SpacerWall` | SpacerWall | SpacerWall | industrial_rev | 0.0 | 0.0 | 否 | - |
| `SpacerWallLarge` | SpacerWallLarge | SpacerWallLarge | industrial_rev | 0.0 | 0.0 | 否 | - |
| `SpacerWindowLarge` | SpacerWindowLarge | SpacerWindowLarge | industrial_rev | 0.0 | 0.0 | 否 | - |
| `SpacerWindowWall` | SpacerWindowWall | SpacerWindowWall | industrial_rev | 0.0 | 0.0 | 否 | - |
| `StoragePod` | StoragePod | StoragePod | industrial_rev | 0.0 | 0.0 | 否 | - |
| `StructureFrameLarge` | StructureFrameLarge | StructureFrameLarge | industrial_rev | 0.0 | 0.0 | 否 | - |
| `StructureFrameSmall` | StructureFrameSmall | StructureFrameSmall | industrial_rev | 0.0 | 0.0 | 否 | - |
| `StructureTile` | StructureTile | StructureTile | industrial_rev | 0.0 | 0.0 | 否 | - |
| `WallGasTank` | WallGasTank | WallGasTank | industrial_rev | 0.0 | 0.0 | 否 | - |
| `WallLiquidTank` | WallLiquidTank | WallLiquidTank | industrial_rev | 0.0 | 0.0 | 否 | - |
| `WoodenCeiling` | WoodenCeiling | WoodenCeiling | industrial_rev | 0.0 | 0.0 | 否 | - |
| `WoodenCompositionTile` | WoodenCompositionTile | WoodenCompositionTile | industrial_rev | 0.0 | 0.0 | 否 | - |
| `WoodenCornerArch` | WoodenCornerArch | WoodenCornerArch | industrial_rev | 0.0 | 0.0 | 否 | - |
| `WoodenGasTile` | WoodenGasTile | WoodenGasTile | industrial_rev | 0.0 | 0.0 | 否 | - |
| `WoodenMeshTile` | WoodenMeshTile | WoodenMeshTile | industrial_rev | 0.0 | 0.0 | 否 | - |
| `AdvancedDoctorStation` | 病诊站 | Disease Clinic | base | 480.0 | 0.75 | 否 | - |
| `AdvancedResearchCenter` | 超级计算机 | Super Computer | base | 120.0 | 4.5 | 否 | INPUT_MATERIAL(5.0) →  |
| `AirBorneCritterCondo` | 飞行小动物公寓 | Airborne Critter Condo | base | 0.0 | 0.0 | 否 | - |
| `AirConditioner` | 气温调节器 | Thermo Regulator | base | 240.0 | 0.0 | 否 | - |
| `AirFilter` | 空气净化器 | Deodorizer | base | 5.0 | 0.625 | 否 | new Tag("Filter")(2.0)+new Tag("ContaminatedOxygen")(0.1) → Clay(0.14333335)+Oxygen(0.089999996) |
| `AirborneCreatureLure` | 飞行小动物诱惑器 | Airborne Critter Lure | base | 0.0 | 0.0 | 否 | - |
| `AlgaeDistillery` | 藻类蒸馏器 | Algae Distiller | base | 120.0 | 1.5 | 否 | tag(0.6) → Algae(0.2)+DirtyWater(0.40000004) |
| `AlgaeHabitat` | 藻类箱 | Algae Terrarium | base | 0.0 | 0.0 | 否 | tag(0.030000001)+tag2(0.3) → Oxygen(0.040000003);  → DirtyWater(0.29033336) |
| `Apothecary` | 配药桌 | Apothecary | base | 0.0 | 0.625 | 否 | - |
| `ArcadeMachine` | 游戏机台 | Arcade Cabinet | base | 1200.0 | 2.0 | 否 | - |
| `AstronautTrainingCenter` | 太空过山车 | Space Racer | base | 1200.0 | 2.0 | 否 | - |
| `AtomicGarden` | AtomicGarden | AtomicGarden | base | 120.0 | 3.0 | 否 | new Tag("DirtyWater")(0.039)+new Tag("Dirt")(0.065)+new Tag("Phosphorite")(0.025999999) → Fertilizer(0.12) |
| `AutoMiner` | 自动采矿机 | Robo-Miner | base | 120.0 | 2.0 | 否 | - |
| `Battery` | 蓄电池 | Battery | base | 0.0 | 0.0 | 否 | - |
| `BatteryMedium` | 巨型蓄电池 | Jumbo Battery | base | 0.0 | 0.0 | 否 | - |
| `BatterySmart` | 智能蓄电池 | Smart Battery | base | 0.0 | 0.0 | 否 | - |
| `BeachChair` | 沙滩椅 | Beach Chair | base | 0.0 | 0.0 | 否 | - |
| `Bed` | 床铺 | Cot | base | 0.0 | 0.0 | 否 | - |
| `BiodieselEngine` | 生物柴油引擎 | Biodiesel Engine | base | 0.0 | 0.0 | 否 | - |
| `BottleEmptier` | 液桶排倒器 | Bottle Emptier | base | 0.0 | 0.0 | 否 | - |
| `BottleEmptierConduitGas` | 气罐抽出器 | Canister Drainer | base | 0.0 | 0.0 | 否 | - |
| `BottleEmptierConduitLiquid` | 液桶抽出器 | Bottle Drainer | base | 0.0 | 0.0 | 否 | - |
| `BottleEmptierGas` | 气罐排倒器 | Canister Emptier | base | 0.0 | 0.0 | 否 | - |
| `BunkerDoor` | 地堡门 | Bunker Door | base | 120.0 | 0.0 | 否 | - |
| `BunkerTile` | 地堡砖 | Bunker Tile | base | 0.0 | 0.0 | 否 | - |
| `CO2Scrubber` | 碳素脱离器 | Carbon Skimmer | base | 120.0 | 1.0 | 否 | GameTagExtensions.Create(SimHashes.Water)(1.0)+GameTagExtensions.Create(SimHashes.CarbonDioxide)(0.3) → DirtyWater(1.0) |
| `Canvas` | 空白画布 | Blank Canvas | base | 0.0 | 0.0 | 否 | - |
| `CanvasTall` | 纵向画布 | Portrait Canvas | base | 0.0 | 0.0 | 否 | - |
| `CanvasWide` | 横向画布 | Landscape Canvas | base | 0.0 | 0.0 | 否 | - |
| `CargoBay` | 货舱 | Cargo Bay | base | 0.0 | 0.0 | 否 | - |
| `CarpetTile` | 地毯砖 | Carpeted Tile | base | 0.0 | 0.0 | 否 | - |
| `CeilingLight` | 吸顶灯 | Ceiling Light | base | 10.0 | 0.5 | 否 | - |
| `Checkpoint` | 复制人检查站 | Duplicant Checkpoint | base | 10.0 | 0.5 | 否 | - |
| `ChemicalRefinery` | 乳化器 | Emulsifier | base | 480.0 | 1.0 | 是 | - |
| `Chlorinator` | 漂白石料斗 | Bleach Stone Hopper | base | 480.0 | 3.0 | 是 | - |
| `ClothingAlterationStation` | 时装翻新器 | Clothing Refashionator | base | 240.0 | 0.0 | 是 | - |
| `ClothingFabricator` | 纺织机 | Textile Loom | base | 240.0 | 0.0 | 是 | - |
| `CometDetector` | 太空扫描仪 | Space Scanner | base | 120.0 | 0.0 | 否 | - |
| `CommandModule` | 指挥舱 | Command Capsule | base | 0.0 | 0.0 | 否 | - |
| `Compost` | 堆肥堆 | Compost | base | 0.0 | 1.125 | 否 | COMPOST_TAG(0.1) → Dirt(0.1) |
| `ContactConductivePipeBridge` | 导热板 | Conduction Panel | base | 0.0 | 0.0 | 否 | - |
| `CookingStation` | 电动烤炉 | Electric Grill | base | 60.0 | 4.5 | 是 | - |
| `CornerMoulding` | 边角饰件 | Corner Trim | base | 0.0 | 0.0 | 否 | - |
| `CosmicResearchCenter` | 虚拟天象仪 | Virtual Planetarium | base | 120.0 | 4.5 | 否 | INPUT_MATERIAL(0.02) →  |
| `CraftingTable` | 工作台 | Crafting Station | base | 60.0 | 0.0 | 是 | - |
| `CreatureAirTrap` | 飞行小动物陷阱 | Airborne Critter Trap | base | 0.0 | 0.0 | 否 | - |
| `CreatureDeliveryPoint` | 小动物放生点 | Critter Drop-Off | base | 0.0 | 0.0 | 否 | - |
| `CreatureFeeder` | 小动物喂食器 | Critter Feeder | base | 0.0 | 0.0 | 否 | - |
| `CreatureGroundTrap` | 小动物陷阱 | Critter Trap | base | 0.0 | 0.0 | 否 | - |
| `CreatureTrap` | 小动物陷阱 | Critter Trap | base | 0.0 | 0.0 | 否 | - |
| `CrewCapsule` | CrewCapsule | CrewCapsule | base | 10.0 | 0.0 | 否 | - |
| `CritterCondo` | 小动物公寓 | Critter Condo | base | 0.0 | 0.0 | 否 | - |
| `CritterDropOff` | 小动物放生点 | Critter Drop-Off | base | 0.0 | 0.0 | 否 | - |
| `CritterPickUp` | 小动物移取点 | Critter Pick-Up | base | 0.0 | 0.0 | 否 | - |
| `CrownMoulding` | 天花板饰件 | Ceiling Trim | base | 0.0 | 0.0 | 否 | - |
| `Desalinator` | 脱盐器 | Desalinator | base | 480.0 | 8.0 | 否 | new Tag("SaltWater")(5.0) → Water(4.65)+Salt(0.35); new Tag("Brine")(5.0) → Water(3.5)+Salt(1.5); new Tag("MurkyBrine")(5.0) → DirtyWater(3.5)+Salt(1.5) |
| `DevGenerator` | 开发者发电机 | Dev Generator | base | -100000.0 | 0.0 | 否 | - |
| `DevHeater` | 开发者加热器 | Dev Heater | base | 0.0 | 0.0 | 否 | - |
| `DevLifeSupport` | 开发者维生器 | Dev Life Support | base | 0.0 | 0.0 | 否 | - |
| `DevLightGenerator` | 开发者光源 | Dev Light Source | base | 0.0 | 0.0 | 否 | - |
| `DevPumpGas` | 开发者气泵 | Dev Pump Gas | base | 0.0 | 0.0 | 否 | - |
| `DevPumpLiquid` | 开发者液泵 | Dev Pump Liquid | base | 0.0 | 0.0 | 否 | - |
| `DevPumpSolid` | 开发者固体泵 | Dev Pump Solid | base | 0.0 | 0.0 | 否 | - |
| `DevRadiationGenerator` | 开发者辐射释放器 | Dev Radiation Emitter | base | 0.0 | 0.0 | 否 | - |
| `DiningTable` | 小餐桌 | Mess Table | base | 0.0 | 0.0 | 否 | - |
| `DoctorStation` | 医务站 | Sick Bay | base | 0.0 | 0.0 | 否 | - |
| `Door` | 气动门 | Pneumatic Door | base | 0.0 | 0.0 | 否 | - |
| `EggCracker` | 敲蛋桌 | Egg Cracker | base | 0.0 | 0.0 | 是 | - |
| `EggIncubator` | 孵化器 | Incubator | base | 240.0 | 4.5 | 否 | - |
| `Electrolyzer` | 电解器 | Electrolyzer | base | 120.0 | 1.25 | 否 | new Tag("Water")(1.0) → Oxygen(0.888)+Hydrogen(0.11199999) |
| `EspressoMachine` | 浓缩咖啡机 | Espresso Machine | base | 480.0 | 1.0 | 否 | - |
| `EthanolDistillery` | 乙醇蒸馏器 | Ethanol Distiller | base | 240.0 | 4.5 | 否 | "BuildingWood"(1.0) → Ethanol(0.5) |
| `ExteriorWall` | 干板墙 | Drywall | base | 0.0 | 0.0 | 否 | - |
| `FabricatedWoodMaker` | 胶合板压机 | Plywood Press | base | 480.0 | 1.25 | 是 | - |
| `FacilityBackWallWindow` | 窗户 | Window | base | 0.0 | 0.0 | 否 | - |
| `FarmStation` | 农业站 | Farm Station | base | 0.0 | 0.0 | 否 | - |
| `FarmTile` | 土培砖 | Farm Tile | base | 0.0 | 0.0 | 否 | - |
| `FertilizerMaker` | 肥料合成器 | Fertilizer Synthesizer | base | 120.0 | 3.0 | 否 | new Tag("DirtyWater")(0.039)+new Tag("Dirt")(0.065)+new Tag("Phosphorite")(0.025999999) → Fertilizer(0.12) |
| `FirePole` | 消防滑杆 | Fire Pole | base | 0.0 | 0.0 | 否 | - |
| `FishDeliveryPoint` | 鱼类放生点 | Fish Release | base | 0.0 | 0.0 | 否 | - |
| `FishFeeder` | 喂鱼器 | Fish Feeder | base | 0.0 | 0.0 | 否 | - |
| `FishPickUp` | 鱼类移取点 | Fish Pick-Up | base | 0.0 | 0.0 | 否 | - |
| `FishTrap` | 捕鱼陷阱 | Fish Trap | base | 0.0 | 0.0 | 否 | - |
| `FloorLamp` | 电灯 | Lamp | base | 8.0 | 0.5 | 否 | - |
| `FloorSwitch` | 压力板 | Weight Plate | base | 0.0 | 0.0 | 否 | - |
| `FlowerVase` | 花盆 | Flower Pot | base | 0.0 | 0.0 | 否 | - |
| `FlowerVaseHanging` | 垂吊花盆 | Hanging Pot | base | 0.0 | 0.0 | 否 | - |
| `FlowerVaseHangingFancy` | 透明花盆 | Aero Pot | base | 0.0 | 0.0 | 否 | - |
| `FlowerVaseWall` | 墙壁花盆 | Wall Pot | base | 0.0 | 0.0 | 否 | - |
| `FlushToilet` | 抽水马桶 | Lavatory | base | 0.0 | 0.25 | 否 | - |
| `FlyingCreatureBait` | 飞行小动物诱饵 | Airborne Critter Bait | base | 0.0 | 0.0 | 否 | - |
| `FoodDehydrator` | 脱水机 | Dehydrator | base | 0.0 | 4.0 | 是 | FOODDEHYDRATORTUNING.FUEL_TAG(0.020000001) → CarbonDioxide(0.0050000004) |
| `FoodRehydrator` | 充水机 | Rehydrator | base | 60.0 | 0.5 | 否 | - |
| `ForgeTools` | 锻造工具 | Forge Tools | base | 0.0 | 0.0 | 否 | - |
| `FossilDig` | 远古标本 | Ancient Specimen | base | 0.0 | 0.0 | 是 | - |
| `Gantry` | 通行支架 | Gantry | base | 1200.0 | 2.0 | 否 | - |
| `GasBottler` | 气体装罐器 | Canister Filler | base | 0.0 | 0.0 | 否 | - |
| `GasCargoBay` | 气罐货舱 | Gas Cargo Canister | base | 0.0 | 0.0 | 否 | - |
| `GasConduit` | 气体管道 | Gas Pipe | base | 0.0 | 0.0 | 否 | - |
| `GasConduitBridge` | 气体管桥 | Gas Bridge | base | 0.0 | 0.0 | 否 | - |
| `GasConduitDiseaseSensor` | 气体管道病菌传感器 | Gas Pipe Germ Sensor | base | 0.0 | 0.0 | 否 | - |
| `GasConduitElementSensor` | 气体管道元素传感器 | Gas Pipe Element Sensor | base | 0.0 | 0.0 | 否 | - |
| `GasConduitOverflow` | 气体溢流阀 | Gas Overflow Valve | base | 0.0 | 0.0 | 否 | - |
| `GasConduitPreferentialFlow` | 优先气流阀 | Priority Gas Flow | base | 0.0 | 0.0 | 否 | - |
| `GasConduitRadiant` | 导热气体管道 | Radiant Gas Pipe | base | 0.0 | 0.0 | 否 | - |
| `GasConduitTemperatureSensor` | 气体管道温度传感器 | Gas Pipe Thermo Sensor | base | 0.0 | 0.0 | 否 | - |
| `GasFilter` | 气体筛选器 | Gas Filter | base | 120.0 | 0.0 | 否 | - |
| `GasLimitValve` | 气体计量阀 | Gas Meter Valve | base | 10.0 | 0.0 | 否 | - |
| `GasLogicValve` | 气体截断阀 | Gas Shutoff | base | 10.0 | 0.0 | 否 | - |
| `GasMiniPump` | 小型气泵 | Mini Gas Pump | base | 60.0 | 0.0 | 否 | - |
| `GasPermeableMembrane` | 透气砖 | Airflow Tile | base | 0.0 | 0.0 | 否 | - |
| `GasPump` | 气泵 | Gas Pump | base | 240.0 | 0.0 | 否 | - |
| `GasReservoir` | 储气库 | Gas Reservoir | base | 0.0 | 0.0 | 否 | - |
| `GasValve` | 气体调节阀 | Gas Valve | base | 0.0 | 0.0 | 否 | - |
| `GasVent` | 排气口 | Gas Vent | base | 0.0 | 0.0 | 否 | - |
| `GasVentHighPressure` | 高压排气口 | High Pressure Gas Vent | base | 0.0 | 0.0 | 否 | - |
| `Generator` | 煤炭发电机 | Coal Generator | base | -600.0 | 9.0 | 否 | - |
| `GenericFabricator` | 全能打印机 | Omniprinter | base | 240.0 | 2.5 | 否 | - |
| `GeoTuner` | 地质调谐仪 | Geotuner | base | 120.0 | 4.5 | 否 | - |
| `GlassForge` | 玻璃熔炉 | Glass Forge | base | 1200.0 | 16.0 | 是 | - |
| `GlassTile` | 窗户砖 | Window Tile | base | 0.0 | 0.0 | 否 | - |
| `GourmetCookingStation` | 燃气灶 | Gas Range | base | 240.0 | 9.0 | 是 | FUEL_TAG(0.1) → CarbonDioxide(0.025) |
| `Grave` | 雅致的纪念碑 | Tasteful Memorial | base | 0.0 | 0.0 | 否 | - |
| `GravitasBathroomStall` | 马桶 | Toilet | base | 0.0 | 0.0 | 否 | - |
| `GravitasContainer` | 睡衣储柜 | Pajama Cubby | base | 0.0 | 0.0 | 否 | - |
| `GravitasCreatureManipulator` | 小动物衍变器 | Critter Flux-O-Matic | base | 0.0 | 0.0 | 否 | - |
| `GravitasDoor` | 庄严科技门 | Gravitas Door | base | 0.0 | 0.0 | 否 | - |
| `GravitasLabLight` | LED灯 | LED Light | base | 0.0 | 0.0 | 否 | - |
| `HandSanitizer` | 手部消毒站 | Hand Sanitizer | base | 0.0 | 0.0 | 否 | - |
| `Headquarters` | 打印舱 | Printing Pod | base | 0.0 | 0.0 | 否 | - |
| `HeatCompressor` | 液体均热器 | Liquid Heatquilizer | base | 1600.0 | 0.0 | 否 | - |
| `HighWattageWire` | 高负荷电线 | Heavi-Watt Wire | base | 0.0 | 0.0 | 否 | - |
| `HijackedHeadquarters` | 打印截能仪 | Printerceptor | base | 0.0 | 0.0 | 否 | - |
| `HotTub` | 热水浴缸 | Hot Tub | base | 240.0 | 5.0 | 否 | - |
| `HydrogenEngine` | 液氢引擎 | Hydrogen Engine | base | 0.0 | 0.0 | 否 | - |
| `HydrogenGenerator` | 氢气发电机 | Hydrogen Generator | base | -800.0 | 4.0 | 否 | - |
| `HydroponicFarm` | 液培砖 | Hydroponic Farm | base | 0.0 | 0.0 | 否 | - |
| `IceCooledFan` | 冰冷风扇 | Ice-E Fan | base | 0.0 | 0.0 | 否 | - |
| `IceMachine` | 制冰机 | Ice Maker | base | 0.0 | 16.0 | 否 | - |
| `IceSculpture` | 冰雕塑块 | Ice Block | base | 0.0 | 0.0 | 否 | - |
| `InsulatedDoor` | 隔热门 | Insulated Door | base | 0.0 | 0.0 | 否 | - |
| `InsulatedGasConduit` | 隔热气体管道 | Insulated Gas Pipe | base | 0.0 | 0.0 | 否 | - |
| `InsulatedLiquidConduit` | 隔热液体管道 | Insulated Liquid Pipe | base | 0.0 | 0.0 | 否 | - |
| `InsulationTile` | 隔热砖 | Insulated Tile | base | 0.0 | 0.0 | 否 | - |
| `ItemPedestal` | 基座 | Pedestal | base | 0.0 | 0.0 | 否 | - |
| `JetSuitLocker` | 喷气服存放柜 | Jet Suit Dock | base | 120.0 | 0.0 | 否 | - |
| `JetSuitMarker` | 喷气服检查站 | Jet Suit Checkpoint | base | 0.0 | 0.0 | 否 | - |
| `Juicer` | 榨汁机 | Juicer | base | 120.0 | 0.5 | 否 | - |
| `KeroseneEngine` | 石油引擎 | Petroleum Engine | base | 0.0 | 0.0 | 否 | - |
| `Kiln` | 窑炉 | Kiln | base | 0.0 | 20.0 | 是 | - |
| `KitchenTools` | 烹饪工具 | Cooking Tools | base | 0.0 | 0.0 | 否 | - |
| `Ladder` | 梯子 | Ladder | base | 0.0 | 0.0 | 否 | - |
| `LadderFast` | 塑料梯子 | Plastic Ladder | base | 0.0 | 0.0 | 否 | - |
| `LiquidBottler` | 液体装桶器 | Bottle Filler | base | 0.0 | 0.0 | 否 | - |
| `LiquidCargoBay` | 液缸货舱 | Liquid Cargo Tank | base | 0.0 | 0.0 | 否 | - |
| `LiquidConditioner` | 液温调节器 | Thermo Aquatuner | base | 1200.0 | 0.0 | 否 | - |
| `LiquidConduit` | 液体管道 | Liquid Pipe | base | 0.0 | 0.0 | 否 | - |
| `LiquidConduitBridge` | 液体管桥 | Liquid Bridge | base | 0.0 | 0.0 | 否 | - |
| `LiquidConduitDiseaseSensor` | 液体管道病菌传感器 | Liquid Pipe Germ Sensor | base | 0.0 | 0.0 | 否 | - |
| `LiquidConduitElementSensor` | 液体管道元素传感器 | Liquid Pipe Element Sensor | base | 0.0 | 0.0 | 否 | - |
| `LiquidConduitOverflow` | 液体溢流阀 | Liquid Overflow Valve | base | 0.0 | 0.0 | 否 | - |
| `LiquidConduitPreferentialFlow` | 优先液流阀 | Priority Liquid Flow | base | 0.0 | 0.0 | 否 | - |
| `LiquidConduitRadiant` | 导热液体管道 | Radiant Liquid Pipe | base | 0.0 | 0.0 | 否 | - |
| `LiquidConduitTemperatureSensor` | 液体管道温度传感器 | Liquid Pipe Thermo Sensor | base | 0.0 | 0.0 | 否 | - |
| `LiquidCooledFan` | 水冷风扇 | Hydrofan | base | 0.0 | 0.0 | 否 | - |
| `LiquidFilter` | 液体筛选器 | Liquid Filter | base | 120.0 | 4.0 | 否 | - |
| `LiquidFuelTank` | 液缸燃料舱 | Liquid Fuel Tank | base | 0.0 | 0.0 | 否 | - |
| `LiquidHeater` | 液体加热器 | Liquid Tepidizer | base | 960.0 | 0.0 | 否 | - |
| `LiquidLimitValve` | 液体计量阀 | Liquid Meter Valve | base | 10.0 | 0.0 | 否 | - |
| `LiquidLogicValve` | 液体截断阀 | Liquid Shutoff | base | 10.0 | 0.0 | 否 | - |
| `LiquidMiniPump` | 小型液泵 | Mini Liquid Pump | base | 60.0 | 0.5 | 否 | - |
| `LiquidPump` | 液泵 | Liquid Pump | base | 240.0 | 2.0 | 否 | - |
| `LiquidPumpingStation` | 手压泵 | Pitcher Pump | base | 0.0 | 0.0 | 否 | - |
| `LiquidReservoir` | 储液库 | Liquid Reservoir | base | 0.0 | 0.0 | 否 | - |
| `LiquidValve` | 液体调节阀 | Liquid Valve | base | 0.0 | 0.0 | 否 | - |
| `LiquidVent` | 排液口 | Liquid Vent | base | 0.0 | 0.0 | 否 | - |
| `LogicAlarm` | 自动化通知器 | Automated Notifier | base | 0.0 | 0.0 | 否 | - |
| `LogicCounter` | 信号计数器 | Signal Counter | base | 0.0 | 0.0 | 否 | - |
| `LogicCritterCountSensor` | 小动物传感器 | Critter Sensor | base | 0.0 | 0.0 | 否 | - |
| `LogicDiseaseSensor` | 病菌传感器 | Germ Sensor | base | 0.0 | 0.0 | 否 | - |
| `LogicDuplicantSensor` | 复制人运动传感器 | Duplicant Motion Sensor | base | 0.0 | 0.0 | 否 | - |
| `LogicElementSensorGas` | 气体元素传感器 | Gas Element Sensor | base | 0.0 | 0.0 | 否 | - |
| `LogicElementSensorLiquid` | 液体元素传感器 | Liquid Element Sensor | base | 0.0 | 0.0 | 否 | - |
| `LogicGateAND` | 与门 | AND Gate | base | 0.0 | 0.0 | 否 | - |
| `LogicGateBUFFER` | 缓冲门 | BUFFER Gate | base | 0.0 | 0.0 | 否 | - |
| `LogicGateDemultiplexer` | 信号分配器 | Signal Distributor | base | 0.0 | 0.0 | 否 | - |
| `LogicGateFILTER` | 过滤门 | FILTER Gate | base | 0.0 | 0.0 | 否 | - |
| `LogicGateMultiplexer` | 信号选择器 | Signal Selector | base | 0.0 | 0.0 | 否 | - |
| `LogicGateNOT` | 非门 | NOT Gate | base | 0.0 | 0.0 | 否 | - |
| `LogicGateOR` | 或门 | OR Gate | base | 0.0 | 0.0 | 否 | - |
| `LogicGateXOR` | 异或门 | XOR Gate | base | 0.0 | 0.0 | 否 | - |
| `LogicHammer` | 音槌 | Hammer | base | 60.0 | 0.0 | 否 | - |
| `LogicLightSensor` | 光线传感器 | Light Sensor | base | 0.0 | 0.0 | 否 | - |
| `LogicMemory` | 锁存器 | Memory Toggle | base | 0.0 | 0.0 | 否 | - |
| `LogicPowerRelay` | 电力截断器 | Power Shutoff | base | 0.0 | 0.0 | 否 | - |
| `LogicPressureSensorGas` | 气压传感器 | Atmo Sensor | base | 0.0 | 0.0 | 否 | - |
| `LogicPressureSensorLiquid` | 液压传感器 | Hydro Sensor | base | 0.0 | 0.0 | 否 | - |
| `LogicRibbon` | 信号线组 | Automation Ribbon | base | 0.0 | 0.0 | 否 | - |
| `LogicRibbonBridge` | 信号线组桥 | Automation Ribbon Bridge | base | 0.0 | 0.0 | 否 | - |
| `LogicRibbonReader` | 线组读取器 | Ribbon Reader | base | 0.0 | 0.0 | 否 | - |
| `LogicRibbonWriter` | 线组写入器 | Ribbon Writer | base | 0.0 | 0.0 | 否 | - |
| `LogicSwitch` | 信号开关 | Signal Switch | base | 0.0 | 0.0 | 否 | - |
| `LogicTemperatureSensor` | 温度传感器 | Thermo Sensor | base | 0.0 | 0.0 | 否 | - |
| `LogicTimeOfDaySensor` | 周期传感器 | Cycle Sensor | base | 0.0 | 0.0 | 否 | - |
| `LogicTimerSensor` | 时间传感器 | Timer Sensor | base | 0.0 | 0.0 | 否 | - |
| `LogicWattageSensor` | 功率传感器 | Wattage Sensor | base | 0.0 | 0.0 | 否 | - |
| `LogicWire` | 信号线 | Automation Wire | base | 0.0 | 0.0 | 否 | - |
| `LogicWireBridge` | 信号线桥 | Automation Wire Bridge | base | 0.0 | 0.0 | 否 | - |
| `LonelyMailBox` | 邮箱 | Mailbox | base | 0.0 | 0.0 | 否 | - |
| `LonelyMinionHouse` | 庄严科技运输集装箱 | Gravitas Shipping Container | base | 60.0 | 0.0 | 否 | - |
| `LuxuryBed` | 舒适的床 | Comfy Bed | base | 0.0 | 0.0 | 否 | - |
| `MachineShop` | 机械站 | Mechanics Station | base | 0.0 | 0.0 | 否 | - |
| `ManualGenerator` | 人力发电机 | Manual Generator | base | -400.0 | 1.0 | 否 | - |
| `ManualPressureDoor` | 手动气闸 | Manual Airlock | base | 0.0 | 0.0 | 否 | - |
| `MarbleSculpture` | 大理石雕塑块 | Marble Block | base | 0.0 | 0.0 | 否 | - |
| `MassageTable` | 按摩床 | Massage Table | base | 240.0 | 0.625 | 否 | - |
| `MassiveHeatSink` | 反熵热量中和器 | Anti Entropy Thermo-Nullifier | base | 0.0 | -80.0 | 否 | ElementLoader.FindElementByHash(SimHashes.Hydrogen).tag(0.01) →  |
| `MechanicalSurfboard` | 机械冲浪板 | Mechanical Surfboard | base | 480.0 | 1.0 | 否 | - |
| `MedicalCot` | 分诊床 | Triage Cot | base | 0.0 | 0.0 | 否 | - |
| `MegaBrainTank` | 梦境合成仪 | Somnium Synthesizer | base | 0.0 | 0.0 | 否 | ElementLoader.FindElementByHash(SimHashes.Oxygen).tag(0.5)+DreamJournalConfig.ID(1.0) →  |
| `MeshTile` | 网孔砖 | Mesh Tile | base | 0.0 | 0.0 | 否 | - |
| `MetalRefinery` | 金属精炼器 | Metal Refinery | base | 1200.0 | 16.0 | 是 | - |
| `MetalSculpture` | 金属雕塑块 | Metal Block | base | 0.0 | 0.0 | 否 | - |
| `MetalTile` | 金属砖 | Metal Tile | base | 0.0 | 0.0 | 否 | - |
| `MethaneGenerator` | 天然气发电机 | Natural Gas Generator | base | -800.0 | 10.0 | 否 | [发电] GameTags.Methane(0.09) → DirtyWater(0.0675)+CarbonDioxide(0.0225) |
| `MicrobeMusher` | 食物压制器 | Microbe Musher | base | 240.0 | 2.5 | 是 | - |
| `MilkFatSeparator` | 提炼器 | Gleaner | base | 480.0 | 8.0 | 否 | new Tag("Milk")(1.0) → MilkFat(0.089999996)+Brine(0.80999994)+CarbonDioxide(0.100000024); new Tag("FishMilk")(1.0) → Mucus(0.80999994)+CarbonDioxide(0.100000024) |
| `MilkFeeder` | 小动物直饮器 | Critter Fountain | base | 0.0 | 0.0 | 否 | - |
| `MilkPress` | 植物粉碎机 | Plant Pulverizer | base | 0.0 | 2.0 | 是 | - |
| `MilkingStation` | 挤奶站 | Milking Station | base | 0.0 | 0.0 | 否 | - |
| `MineralDeoxidizer` | 氧气扩散器 | Oxygen Diffuser | base | 120.0 | 1.5 | 否 | new Tag("Algae")(0.55) → Oxygen(0.5) |
| `MissileFabricator` | 爆破弹组装机 | Blastshot Maker | base | 960.0 | 8.0 | 是 | - |
| `MissileLauncher` | 流星爆破炮 | Meteor Blaster | base | 240.0 | 2.5 | 否 | - |
| `MissionControl` | 航天指挥站 | Mission Control Station | base | 960.0 | 2.5 | 否 | - |
| `MonumentBottom` | 丰碑底基 | Monument Base | base | 0.0 | 0.0 | 否 | - |
| `MonumentMiddle` | 丰碑中段 | Monument Midsection | base | 0.0 | 0.0 | 否 | - |
| `MonumentTop` | 丰碑顶部 | Monument Top | base | 0.0 | 0.0 | 否 | - |
| `MorbRoverMaker` | 生机组构仪 | Biobot Builder | base | 0.0 | 0.0 | 否 | - |
| `MouldingTile` | 镶边砖 | Trimming Tile | base | 0.0 | 0.0 | 否 | - |
| `MultiMinionDiningTable` | 公用餐桌 | Communal Table | base | 0.0 | 0.0 | 否 | - |
| `ObjectDispenser` | 自动卸物箱 | Automatic Dispenser | base | 60.0 | 0.125 | 否 | - |
| `OilRefinery` | 原油精炼器 | Oil Refinery | base | 480.0 | 10.0 | 否 | SimHashes.CrudeOil.CreateTag()(10.0) → Petroleum(5.0)+Methane(0.09) |
| `OilWellCap` | 油井 | Oil Well | base | 240.0 | 2.0 | 否 | INPUT_WATER_TAG(1.0) → CrudeOil(3.3333333) |
| `OreScrubber` | 矿石洗涤器 | Ore Scrubber | base | 0.0 | 0.0 | 否 | - |
| `Outhouse` | 户外厕所 | Outhouse | base | 0.0 | 0.25 | 否 | - |
| `OxidizerTank` | 固体氧化剂舱 | Solid Oxidizer Tank | base | 0.0 | 0.0 | 否 | - |
| `OxidizerTankLiquid` | 液体氧化剂舱 | Liquid Oxidizer Tank | base | 0.0 | 0.0 | 否 | - |
| `OxygenMaskLocker` | 氧气面罩存放柜 | Oxygen Mask Dock | base | 0.0 | 0.0 | 否 | - |
| `OxygenMaskMarker` | 氧气面罩检查站 | Oxygen Mask Checkpoint | base | 0.0 | 0.0 | 否 | - |
| `OxygenMaskStation` | 氧气面罩站 | Oxygen Mask Station | base | 60.0 | 1.5 | 否 | - |
| `OxyliteRefinery` | 氧石精炼炉 | Oxylite Refinery | base | 1200.0 | 12.0 | 否 | tag(0.6)+tag2(0.003) → OxyRock(0.6) |
| `POIDlc2ShowroomDoor` | 展厅门 | Showroom Doors | base | 0.0 | 0.0 | 否 | - |
| `POIDoorInternal` | 安全门 | Security Door | base | 0.0 | 0.0 | 否 | - |
| `POIFacilityDoor` | 大厅门 | Lobby Doors | base | 0.0 | 0.0 | 否 | - |
| `ParkSign` | 公园标识 | Park Sign | base | 0.0 | 0.0 | 否 | - |
| `PetroleumGenerator` | 石油发电机 | Petroleum Generator | base | -2000.0 | 20.0 | 否 | [发电] GameTags.CombustibleLiquid(2.0) → CarbonDioxide(0.5)+DirtyWater(0.75) |
| `Phonobox` | 点唱机器人 | Jukebot | base | 960.0 | 1.0 | 否 | - |
| `PixelPack` | 像素屏 | Pixel Pack | base | 10.0 | 0.0 | 否 | - |
| `PlanterBox` | 种植箱 | Planter Box | base | 0.0 | 0.0 | 否 | - |
| `PlasticTile` | 塑料砖 | Plastic Tile | base | 0.0 | 0.0 | 否 | - |
| `Polymerizer` | 聚合物压塑器 | Polymer Press | base | 240.0 | 32.5 | 否 | INPUT_ELEMENT_TAG(5.0) → Polypropylene(0.5) |
| `PowerControlStation` | 电控站 | Power Control Station | base | 0.0 | 0.0 | 否 | - |
| `PowerTransformer` | 大型变压器 | Large Power Transformer | base | -4000.0 | 1.0 | 否 | - |
| `PowerTransformerSmall` | 变压器 | Power Transformer | base | -1000.0 | 1.25 | 否 | - |
| `PressureDoor` | 机械气闸 | Mechanized Airlock | base | 120.0 | 0.0 | 否 | - |
| `PressureSwitchGas` | 气压电闸 | Atmo Switch | base | 0.0 | 0.0 | 否 | - |
| `PressureSwitchLiquid` | 液压电闸 | Hydro Switch | base | 0.0 | 0.0 | 否 | - |
| `PropGravitasLabWall` | 实验室墙面 | Lab Wall | base | 0.0 | 0.0 | 否 | - |
| `PropGravitasLabWindow` | 实验室窗户 | Lab Window | base | 0.0 | 0.0 | 否 | - |
| `PropGravitasWall` | 墙面 | Wall | base | 0.0 | 0.0 | 否 | - |
| `PropGravitasWallPurple` | 墙面 | Wall | base | 0.0 | 0.0 | 否 | - |
| `PropGravitasWallPurpleWhiteDiagonal` | 墙面 | Wall | base | 0.0 | 0.0 | 否 | - |
| `RanchStation` | 梳理站 | Grooming Station | base | 0.0 | 0.0 | 否 | - |
| `RationBox` | 口粮箱 | Ration Box | base | 0.0 | 0.0 | 否 | - |
| `Refrigerator` | 冰箱 | Refrigerator | base | 120.0 | 0.125 | 否 | - |
| `ResearchArchives` | 研究工具 | Study Tools | base | 0.0 | 0.0 | 否 | - |
| `ResearchCenter` | 研究站 | Research Station | base | 60.0 | 1.125 | 否 | INPUT_MATERIAL(1.1111112) →  |
| `ResearchModule` | 研究舱 | Research Module | base | 0.0 | 0.0 | 否 | - |
| `ResetSkillsStation` | 技能涤除器 | Skill Scrubber | base | 480.0 | 4.5 | 否 | - |
| `RockCrusher` | 碎石机 | Rock Crusher | base | 240.0 | 16.0 | 是 | - |
| `RocketEnvelopeWindowTile` | 火箭窗户 | Rocket Window | base | 0.0 | 0.0 | 否 | - |
| `RoleStation` | 技能公示板 | Skills Board | base | 0.0 | 0.0 | 否 | - |
| `RustDeoxidizer` | 铁锈脱氧机 | Rust Deoxidizer | base | 60.0 | 1.125 | 否 | new Tag("Rust")(0.75)+new Tag("Salt")(0.25) → Oxygen(0.57)+ChlorineGas(0.029999971)+IronOre(0.4) |
| `Sauna` | 桑拿房 | Sauna | base | 60.0 | 0.5 | 否 | - |
| `Sculpture` | 大型雕塑块 | Large Sculpting Block | base | 0.0 | 0.0 | 否 | - |
| `ShearingStation` | 修剪站 | Shearing Station | base | 60.0 | 0.625 | 否 | - |
| `Shelf` | 陈列架 | Display Shelf | base | 0.0 | 0.0 | 否 | - |
| `Shower` | 淋浴隔间 | Shower | base | 0.0 | 0.25 | 否 | new Tag("Water")(1.0) → DirtyWater(1.0) |
| `SmallSculpture` | 雕塑块 | Sculpting Block | base | 0.0 | 0.0 | 否 | - |
| `SodaFountain` | 汽水机 | Soda Fountain | base | 480.0 | 1.0 | 否 | - |
| `SolarPanel` | 太阳能板 | Solar Panel | base | -380.0 | 0.0 | 否 | - |
| `SolidBooster` | 固体燃料推进器 | Solid Fuel Thruster | base | 0.0 | 0.0 | 否 | - |
| `SolidConduit` | 运输轨道 | Conveyor Rail | base | 0.0 | 0.0 | 否 | - |
| `SolidConduitBridge` | 运输轨桥 | Conveyor Bridge | base | 0.0 | 0.0 | 否 | - |
| `SolidConduitDiseaseSensor` | 运输轨道病菌传感器 | Conveyor Rail Germ Sensor | base | 0.0 | 0.0 | 否 | - |
| `SolidConduitElementSensor` | 运输轨道元素传感器 | Conveyor Rail Element Sensor | base | 0.0 | 0.0 | 否 | - |
| `SolidConduitInbox` | 运输装载器 | Conveyor Loader | base | 120.0 | 2.0 | 否 | - |
| `SolidConduitOutbox` | 运输存放器 | Conveyor Receptacle | base | 0.0 | 0.0 | 否 | - |
| `SolidConduitTemperatureSensor` | 运输轨道温度传感器 | Conveyor Rail Thermo Sensor | base | 0.0 | 0.0 | 否 | - |
| `SolidFilter` | 固体筛选器 | Solid Filter | base | 120.0 | 0.0 | 否 | - |
| `SolidLimitValve` | 轨道计量器 | Conveyor Meter | base | 10.0 | 0.0 | 否 | - |
| `SolidLogicValve` | 轨道截断器 | Conveyor Shutoff | base | 10.0 | 0.0 | 否 | - |
| `SolidTransferArm` | 自动清扫器 | Auto-Sweeper | base | 120.0 | 2.0 | 否 | - |
| `SolidVent` | 轨道滑槽 | Conveyor Chute | base | 0.0 | 0.0 | 否 | - |
| `SpaceHeater` | 空间加热器 | Space Heater | base | 120.0 | 0.0 | 否 | - |
| `SpecialCargoBay` | 生物货舱 | Biological Cargo Bay | base | 0.0 | 0.0 | 否 | - |
| `SpiceGrinder` | 香料研磨器 | Spice Grinder | base | 0.0 | 0.0 | 否 | - |
| `SteamEngine` | 蒸汽引擎 | Steam Engine | base | 0.0 | 0.0 | 否 | - |
| `SteamTurbine` | [弃用] 蒸汽涡轮机 | [DEPRECATED] Steam Turbine | base | -2000.0 | 0.0 | 否 | - |
| `StorageLocker` | 存储箱 | Storage Bin | base | 0.0 | 0.0 | 否 | - |
| `StorageLockerSmart` | 智能存储箱 | Smart Storage Bin | base | 0.0 | 0.0 | 否 | - |
| `StorageTile` | 存储砖 | Storage Tile | base | 0.0 | 0.0 | 否 | - |
| `SuitFabricator` | 太空服锻造台 | Exosuit Forge | base | 480.0 | 0.0 | 是 | - |
| `SuitLocker` | 气压服存放柜 | Atmo Suit Dock | base | 120.0 | 0.0 | 否 | - |
| `SuitMarker` | 气压服检查站 | Atmo Suit Checkpoint | base | 0.0 | 0.0 | 否 | - |
| `SunLamp` | 日光灯 | Sun Lamp | base | 960.0 | 5.0 | 否 | - |
| `SupermaterialRefinery` | 分子熔炉 | Molecular Forge | base | 1600.0 | 16.0 | 是 | - |
| `SweepBotStation` | 扫扫基站 | Sweepy's Dock | base | 240.0 | 1.0 | 否 | - |
| `Switch` | 电闸 | Switch | base | 0.0 | 0.0 | 否 | - |
| `TeleportalPad` | 传送台 | Teleporter Pad | base | 1600.0 | 80.0 | 否 | - |
| `Telescope` | 望远镜 | Telescope | base | 120.0 | 0.125 | 否 | - |
| `TemperatureControlledSwitch` | 温控开关 | Thermo Switch | base | 0.0 | 0.0 | 否 | - |
| `ThermalBlock` | 变温板 | Tempshift Plate | base | 0.0 | 0.0 | 否 | - |
| `Tile` | 砖块 | Tile | base | 0.0 | 0.0 | 否 | - |
| `TilePOI` | 砖块 | Tile | base | 0.0 | 0.0 | 否 | - |
| `TouristModule` | 观光舱 | Sight-Seeing Module | base | 0.0 | 0.0 | 否 | - |
| `TravelTube` | 运载管道 | Transit Tube | base | 0.0 | 0.0 | 否 | - |
| `TravelTubeEntrance` | 运载管道入口 | Transit Tube Access | base | 960.0 | 0.0 | 否 | - |
| `TravelTubeWallBridge` | 运载管道渡口 | Transit Tube Crossing | base | 0.0 | 0.0 | 否 | - |
| `UnderwaterCritterCondo` | 水生小动物公寓 | Aquatic Critter Condo | base | 0.0 | 0.0 | 否 | - |
| `UnderwaterMilkFeeder` | 水生小动物直饮器 | Aquatic Critter Fountain | base | 0.0 | 0.0 | 否 | - |
| `UnderwaterRanchStation` | 水生梳理站 | Aquatic Grooming Station | base | 0.0 | 0.0 | 否 | - |
| `VerticalWindTunnel` | 垂直风洞 | Vertical Wind Tunnel | base | 1200.0 | 2.0 | 否 | - |
| `WashBasin` | 洗手盆 | Wash Basin | base | 0.0 | 0.0 | 否 | - |
| `WashSink` | 洗手池 | Sink | base | 0.0 | 0.0 | 否 | - |
| `WaterCooler` | 饮水机 | Water Cooler | base | 0.0 | 0.0 | 否 | - |
| `WaterPurifier` | 净水器 | Water Sieve | base | 120.0 | 4.0 | 否 | new Tag("Filter")(1.0)+new Tag("DirtyWater")(5.0) → Water(5.0)+ToxicSand(0.2) |
| `WaterTrap` | 捕鱼陷阱 | Fish Trap | base | 0.0 | 0.0 | 否 | - |
| `Wire` | 电线 | Wire | base | 0.0 | 0.0 | 否 | - |
| `WireBridge` | 电线桥 | Wire Bridge | base | 0.0 | 0.0 | 否 | - |
| `WireBridgeHighWattage` | 高负荷电线接合板 | Heavi-Watt Joint Plate | base | 0.0 | 0.0 | 否 | - |
| `WireRefined` | 导线 | Conductive Wire | base | 0.0 | 0.0 | 否 | - |
| `WireRefinedHighWattage` | 高负荷导线 | Heavi-Watt Conductive Wire | base | 0.0 | 0.0 | 否 | - |
| `WireRubber` | 绝缘导线 | Insulated Conductive Wire | base | 0.0 | 0.0 | 否 | - |
| `WoodGasGenerator` | 木材燃烧器 | Wood Burner | base | -300.0 | 9.0 | 否 | - |
| `WorkshopTools` | 工坊工具 | Workshop Tools | base | 0.0 | 0.0 | 否 | - |
| `Campfire` | 柴火炉 | Wood Heater | dlc2 | 0.0 | 0.0 | 否 | FUEL_TAG(0.025) → CarbonDioxide(0.004) |
| `Deepfryer` | 油炸锅 | Deep Fryer | dlc2 | 480.0 | 10.0 | 是 | - |
| `IceKettle` | 融冰壶 | Ice Liquefier | dlc2 | 0.0 | 0.0 | 否 | - |
| `MercuryCeilingLight` | 汞吸顶灯 | Mercury Ceiling Light | dlc2 | 60.0 | 1.0 | 否 | - |
| `Oxysconce` | 氧石烛台 | Oxylite Sconce | dlc2 | 0.0 | 0.0 | 否 | - |
| `SnowTile` | 雪砖 | Snow Tile | dlc2 | 0.0 | 0.0 | 否 | - |
| `WoodSculpture` | 木雕塑块 | Wood Block | dlc2 | 0.0 | 0.0 | 否 | - |
| `WoodStorage` | 柴堆 | Wood Pile | dlc2 | 0.0 | 0.0 | 否 | - |
| `WoodTile` | 木砖 | Wood Tile | dlc2 | 0.0 | 0.0 | 否 | - |
| `WoodenDoor` | 柳条门 | Wicker Door | dlc2 | 0.0 | 0.0 | 否 | - |
| `AdvancedCraftingTable` | 焊接台 | Soldering Station | dlc3 | 480.0 | 0.0 | 是 | - |
| `DataMiner` | 数据挖掘仪 | Data Miner | dlc3 | 1000.0 | 3.5 | 是 | - |
| `ElectrobankCharger` | 移动电源充电机 | Power Bank Charger | dlc3 | 480.0 | 1.0 | 否 | - |
| `GunkEmptier` | 粘渣油提取器 | Gunk Extractor | dlc3 | 0.0 | 0.125 | 否 | - |
| `LargeElectrobankDischarger` | 大型放电器 | Large Discharger | dlc3 | -480.0 | 1.25 | 否 | - |
| `OilChanger` | 润滑站 | Lubrication Station | dlc3 | 120.0 | 0.25 | 否 | - |
| `RemoteWorkTerminal` | 远程控制器 | Remote Controller | dlc3 | 120.0 | 2.0 | 否 | INPUT_MATERIAL(1.0) →  |
| `RemoteWorkerDock` | 远程作业坞 | Remote Worker Dock | dlc3 | 120.0 | 2.0 | 否 | - |
| `RoboPilotCommandModule` | 机器驾驶舱 | Robo-Pilot Capsule | dlc3 | 0.0 | 0.0 | 否 | - |
| `RoboPilotModule` | 机器驾驶舱 | Robo-Pilot Module | dlc3 | 0.0 | 0.0 | 否 | - |
| `SmallElectrobankDischarger` | 袖珍放电器 | Compact Discharger | dlc3 | -60.0 | 0.625 | 否 | - |
| `CeilingFossilSculpture` | 垂吊化石雕塑块 | Hanging Fossil Block | dlc4 | 0.0 | 0.0 | 否 | - |
| `FossilSculpture` | 化石雕塑块 | Fossil Block | dlc4 | 0.0 | 0.0 | 否 | - |
| `PeatGenerator` | 泥炭燃烧器 | Peat Burner | dlc4 | -480.0 | 4.5 | 否 | [发电] SimHashes.Peat.CreateTag()(1.0) → CarbonDioxide(0.04)+DirtyWater(0.2) |
| `Smoker` | 熏炉 | Smoker | dlc4 | 0.0 | 9.0 | 是 |  → CarbonDioxide(0.02) |
| `GlassCeilingLight` | 玻璃水母吸顶灯 | Glass Jelly Ceiling Light | dlc5 | 50.0 | 1.0 | 否 | - |
| `GlassExteriorWall` | 玻璃背景墙 | Glass Backwall | dlc5 | 0.0 | 0.0 | 否 | - |
| `LargeBackwallFarm` | 墙壁种植箱 | Wall Planter | dlc5 | 0.0 | 0.0 | 否 | - |
| `MiniFridge` | 小型冰箱 | Mini Fridge | dlc5 | 60.0 | 0.125 | 否 | - |
| `PropBeachChair` | 破旧的沙滩椅 | Tattered Beach Chair | dlc5 | 0.0 | 0.0 | 否 | - |
| `ReefGenerator` | 潮汐涡轮机 | Tidal Turbine | dlc5 | -300.0 | 0.625 | 否 | - |
| `RubberMaker` | 硫化器 | Vulcanizer | dlc5 | 480.0 | 17.0 | 是 | - |
| `RubberTile` | 橡胶砖 | Rubber Tile | dlc5 | 0.0 | 0.0 | 否 | - |
| `SandboxBuilding` | 沙坑 | Sandpit | dlc5 | 0.0 | 0.0 | 否 | - |
| `SushiBar` | 寿司台 | Sushi Bar | dlc5 | 0.0 | 0.5 | 是 | - |
| `Trampoline` | 蹦床 | Trampoline | dlc5 | 0.0 | 0.0 | 否 | - |
| `UnderwaterBreathingStation` | 呼吸站 | Breathing Station | dlc5 | 60.0 | 0.625 | 否 | - |
| `UnderwaterMilkingStation` | 水生挤奶站 | Aquatic Milking Station | dlc5 | 0.0 | 0.0 | 否 | - |
| `UnderwaterShearingStation` | 水生修剪站 | Aquatic Shearing Station | dlc5 | 60.0 | 0.625 | 否 | - |
| `UnderwaterVentDrill` | 海洋钻机 | Marine Drill | dlc5 | 960.0 | 2.0 | 否 | - |
| `WideFarmTile` | 宽液培砖 | Wide Hydroponic Farm | dlc5 | 0.0 | 0.0 | 否 | - |
| `AdvancedApothecary` | 核能配药桌 | Nuclear Apothecary | spaced_out | 0.0 | 2.5 | 否 | - |
| `ArtifactAnalysisStation` | 工艺品分析站 | Artifact Analysis Station | spaced_out | 480.0 | 1.0 | 否 | - |
| `ArtifactCargoBay` | 工艺品运输舱 | Artifact Transport Module | spaced_out | 0.0 | 0.0 | 否 | - |
| `BatteryModule` | 蓄电池舱 | Battery Module | spaced_out | 0.0 | 0.0 | 否 | - |
| `BiodieselEngineCluster` | 生物柴油引擎 | Biodiesel Engine | spaced_out | -640.0 | 0.0 | 否 | - |
| `CO2Engine` | 二氧化碳引擎 | Carbon Dioxide Engine | spaced_out | 0.0 | 0.0 | 否 | - |
| `CargoBayCluster` | 大型货舱 | Large Cargo Bay | spaced_out | 0.0 | 0.0 | 否 | - |
| `ClusterTelescope` | 望远镜 | Telescope | spaced_out | 120.0 | 0.125 | 否 | - |
| `ClusterTelescopeEnclosed` | 隔绝式望远镜 | Enclosed Telescope | spaced_out | 120.0 | 0.125 | 否 | - |
| `DLC1CosmicResearchCenter` | 虚拟天象仪 | Virtual Planetarium | spaced_out | 120.0 | 4.5 | 否 | INPUT_MATERIAL(0.02) →  |
| `DecontaminationShower` | 除污淋浴隔间 | Decontamination Shower | spaced_out | 0.0 | 0.0 | 否 | - |
| `DevHEPSpawner` | 开发者辐射粒子生成器 | Dev Radbolt Generator | spaced_out | 0.0 | 0.0 | 否 | - |
| `DiamondPress` | 钻石压机 | Diamond Press | spaced_out | 240.0 | 16.0 | 是 | - |
| `ExobaseHeadquarters` | 迷你舱 | Mini-Pod | spaced_out | 0.0 | 0.0 | 否 | - |
| `GasCargoBayCluster` | 大型气罐货舱 | Large Gas Cargo Canister | spaced_out | 0.0 | 0.0 | 否 | - |
| `GasCargoBaySmall` | 气罐货舱 | Gas Cargo Canister | spaced_out | 0.0 | 0.0 | 否 | - |
| `GeneticAnalysisStation` | 植物分析仪 | Botanical Analyzer | spaced_out | 480.0 | 4.5 | 否 | - |
| `GravitasPedestal` | 基座 | Pedestal | spaced_out | 0.0 | 0.0 | 否 | - |
| `HEPBattery` | 辐射粒子蓄存器 | Radbolt Chamber | spaced_out | 120.0 | 1.25 | 否 | - |
| `HEPBridgeTile` | 辐射粒子接合板 | Radbolt Joint Plate | spaced_out | 0.0 | 0.0 | 否 | - |
| `HEPEngine` | 辐射粒子引擎 | Radbolt Engine | spaced_out | 0.0 | 0.0 | 否 | - |
| `HabitatModuleMedium` | 太空员舱 | Spacefarer Module | spaced_out | 0.0 | 0.0 | 否 | - |
| `HabitatModuleSmall` | 单太空员前锥 | Solo Spacefarer Nosecone | spaced_out | 0.0 | 0.0 | 否 | - |
| `HighEnergyParticleRedirector` | 辐射粒子变向器 | Radbolt Reflector | spaced_out | 0.0 | 0.0 | 否 | - |
| `HighEnergyParticleSpawner` | 辐射粒子发生器 | Radbolt Generator | spaced_out | 480.0 | 5.0 | 否 | - |
| `HydrogenEngineCluster` | 液氢引擎 | Hydrogen Engine | spaced_out | -600.0 | 0.0 | 否 | - |
| `KeroseneEngineCluster` | 石油引擎 | Petroleum Engine | spaced_out | -480.0 | 0.0 | 否 | - |
| `KeroseneEngineClusterSmall` | 小型石油引擎 | Small Petroleum Engine | spaced_out | -240.0 | 0.0 | 否 | - |
| `LadderBed` | 梯床 | Ladder Bed | spaced_out | 0.0 | 0.0 | 否 | - |
| `LandingBeacon` | 定位信标 | Targeting Beacon | spaced_out | 60.0 | 0.0 | 否 | - |
| `LaunchPad` | 火箭平台 | Rocket Platform | spaced_out | 0.0 | 0.0 | 否 | - |
| `LeadSuitLocker` | 铅服存放柜 | Lead Suit Dock | spaced_out | 120.0 | 0.0 | 否 | - |
| `LeadSuitMarker` | 铅服检查站 | Lead Suit Checkpoint | spaced_out | 0.0 | 0.0 | 否 | - |
| `LiquidCargoBayCluster` | 大型液缸货舱 | Large Liquid Cargo Tank | spaced_out | 0.0 | 0.0 | 否 | - |
| `LiquidCargoBaySmall` | 液缸货舱 | Liquid Cargo Tank | spaced_out | 0.0 | 0.0 | 否 | - |
| `LiquidFuelTankCluster` | 大型液缸燃料舱 | Large Liquid Fuel Tank | spaced_out | 0.0 | 0.0 | 否 | - |
| `LogicClusterLocationSensor` | 星图位置传感器 | Starmap Location Sensor | spaced_out | 0.0 | 0.0 | 否 | - |
| `LogicHEPSensor` | 辐射粒子传感器 | Radbolt Sensor | spaced_out | 0.0 | 0.0 | 否 | - |
| `LogicInterasteroidReceiver` | 信号接收器 | Automation Receiver | spaced_out | 0.0 | 0.0 | 否 | - |
| `LogicInterasteroidSender` | 信号播报器 | Automation Broadcaster | spaced_out | 0.0 | 0.0 | 否 | - |
| `LogicRadiationSensor` | 辐射传感器 | Radiation Sensor | spaced_out | 0.0 | 0.0 | 否 | - |
| `ManualHighEnergyParticleSpawner` | 人力辐射粒子发生器 | Manual Radbolt Generator | spaced_out | 0.0 | 0.0 | 是 | - |
| `MissionControlCluster` | 航天指挥站 | Mission Control Station | spaced_out | 960.0 | 2.5 | 否 | - |
| `ModularLaunchpadPortBridge` | 火箭端口延伸桥 | Rocket Port Extension | spaced_out | 0.0 | 0.0 | 否 | - |
| `ModularLaunchpadPortGas` | 火箭端口气体装载器 | Gas Rocket Port Loader | spaced_out | 0.0 | 0.0 | 否 | - |
| `ModularLaunchpadPortGasUnloader` | 火箭端口气体卸载器 | Gas Rocket Port Unloader | spaced_out | 0.0 | 0.0 | 否 | - |
| `ModularLaunchpadPortLiquid` | 火箭端口液体装载器 | Liquid Rocket Port Loader | spaced_out | 0.0 | 0.0 | 否 | - |
| `ModularLaunchpadPortLiquidUnloader` | 火箭端口液体卸载器 | Liquid Rocket Port Unloader | spaced_out | 0.0 | 0.0 | 否 | - |
| `ModularLaunchpadPortSolid` | 火箭端口固体装载器 | Solid Rocket Port Loader | spaced_out | 0.0 | 0.0 | 否 | - |
| `ModularLaunchpadPortSolidUnloader` | 火箭端口固体卸载器 | Solid Rocket Port Unloader | spaced_out | 0.0 | 0.0 | 否 | - |
| `NoseconeBasic` | 基础前锥 | Basic Nosecone | spaced_out | 0.0 | 0.0 | 否 | - |
| `NoseconeHarvest` | 钻头前锥 | Drillcone | spaced_out | 0.0 | 0.0 | 否 | - |
| `NuclearReactor` | 研究性反应堆 | Research Reactor | spaced_out | -0.0 | 0.0 | 否 | - |
| `NuclearResearchCenter` | 材料研究终端 | Materials Study Terminal | spaced_out | 120.0 | 4.5 | 否 | - |
| `OrbitalCargoModule` | 环轨货舱 | Orbital Cargo Module | spaced_out | 0.0 | 0.0 | 否 | - |
| `OrbitalResearchCenter` | 轨道数据收集实验仪 | Orbital Data Collection Lab | spaced_out | 60.0 | 0.625 | 是 | - |
| `OxidizerTankCluster` | 大型固体氧化剂舱 | Large Solid Oxidizer Tank | spaced_out | 0.0 | 0.0 | 否 | - |
| `OxidizerTankLiquidCluster` | 液体氧化剂舱 | Liquid Oxidizer Tank | spaced_out | 0.0 | 0.0 | 否 | - |
| `PioneerModule` | 先锋舱 | Trailblazer Module | spaced_out | 0.0 | 0.0 | 否 | - |
| `PropGravitasLabWindowHorizontal` | 实验室窗户 | Lab Window | spaced_out | 0.0 | 0.0 | 否 | - |
| `RadiationLight` | 辐射灯 | Radiation Lamp | spaced_out | 60.0 | 0.5 | 否 | FUEL_ELEMENT(1.0) →  |
| `RailGun` | 星际发射器 | Interplanetary Launcher | spaced_out | 240.0 | 2.5 | 否 | - |
| `RailGunPayloadOpener` | 载货拆包器 | Payload Opener | spaced_out | 120.0 | 0.5 | 否 | - |
| `ResearchClusterModule` | 研究舱 | Research Module | spaced_out | 0.0 | 0.0 | 否 | - |
| `RocketControlStation` | 火箭控制台 | Rocket Control Station | spaced_out | 0.0 | 0.0 | 否 | - |
| `RocketInteriorGasInput` | 气体输入配件 | Gas Intake Fitting | spaced_out | 0.0 | 0.0 | 否 | - |
| `RocketInteriorGasInputPort` | 太空员舱气体输入端口 | Gas Spacefarer Input Port | spaced_out | 0.0 | 0.0 | 否 | - |
| `RocketInteriorGasOutput` | 气体输出配件 | Gas Output Fitting | spaced_out | 60.0 | 0.5 | 否 | - |
| `RocketInteriorGasOutputPort` | 太空员舱气体输出端口 | Gas Spacefarer Output Port | spaced_out | 0.0 | 0.0 | 否 | - |
| `RocketInteriorLiquidInput` | 液体输入配件 | Liquid Intake Fitting | spaced_out | 0.0 | 0.0 | 否 | - |
| `RocketInteriorLiquidInputPort` | 太空员舱液体输入端口 | Liquid Spacefarer Input Port | spaced_out | 0.0 | 0.0 | 否 | - |
| `RocketInteriorLiquidOutput` | 液体输出配件 | Liquid Output Fitting | spaced_out | 60.0 | 0.5 | 否 | - |
| `RocketInteriorLiquidOutputPort` | 太空员舱液体输出端口 | Liquid Spacefarer Output Port | spaced_out | 0.0 | 0.0 | 否 | - |
| `RocketInteriorPowerPlug` | 电源插座配件 | Power Outlet Fitting | spaced_out | 0.0 | 0.0 | 否 | - |
| `RocketInteriorSolidInput` | 运输存放配件 | Conveyor Receptacle Fitting | spaced_out | 0.0 | 0.0 | 否 | - |
| `RocketInteriorSolidOutput` | 运输装载配件 | Conveyor Loader Fitting | spaced_out | 60.0 | 0.5 | 否 | - |
| `RocketWallTile` | 火箭墙体 | Rocket Wall | spaced_out | 0.0 | 0.0 | 否 | - |
| `ScannerModule` | 制图舱 | Cartographic Module | spaced_out | 0.0 | 0.0 | 否 | - |
| `ScoutModule` | 侦察舱 | Rover's Module | spaced_out | 0.0 | 0.0 | 否 | - |
| `SludgePress` | 泥浆分离器 | Sludge Press | spaced_out | 120.0 | 4.0 | 是 | - |
| `SmallOxidizerTank` | 小型固体氧化剂舱 | Small Solid Oxidizer Tank | spaced_out | 0.0 | 0.0 | 否 | - |
| `SolarPanelModule` | 太阳能舱 | Solar Panel Module | spaced_out | -60.0 | 0.0 | 否 | - |
| `SolidCargoBaySmall` | 货舱 | Cargo Bay | spaced_out | 0.0 | 0.0 | 否 | - |
| `SpecialCargoBayCluster` | 小动物货舱 | Critter Cargo Bay | spaced_out | 0.0 | 0.0 | 否 | - |
| `StaterpillarGasConnector` | StaterpillarGasConnector | StaterpillarGasConnector | spaced_out | 0.0 | 0.0 | 否 | - |
| `StaterpillarGenerator` | 电弧蛞蝓 | Plug Slug | spaced_out | -1600.0 | 6.0 | 否 | - |
| `StaterpillarLiquidConnector` | StaterpillarLiquidConnector | StaterpillarLiquidConnector | spaced_out | 0.0 | 0.0 | 否 | - |
| `SteamEngineCluster` | 蒸汽引擎 | Steam Engine | spaced_out | -600.0 | 0.0 | 否 | - |
| `SublimationStation` | 升华站 | Sublimation Station | spaced_out | 60.0 | 1.5 | 否 | SimHashes.ToxicSand.CreateTag()(1.0) → ContaminatedOxygen(0.66) |
| `SugarEngine` | 糖素引擎 | Sugar Engine | spaced_out | -60.0 | 0.0 | 否 | - |
| `Telephone` | 共线电话 | Party Line Phone | spaced_out | 120.0 | 0.5 | 否 | - |
| `TemporalTearOpener` | 时间裂口开放器 | Temporal Tear Opener | spaced_out | 0.0 | 0.0 | 否 | - |
| `UraniumCentrifuge` | 铀素离心机 | Uranium Centrifuge | spaced_out | 480.0 | 0.625 | 是 | - |
| `WallToilet` | 墙排马桶 | Wall Toilet | spaced_out | 0.0 | 0.25 | 否 | - |
| `WarpConduitReceiver` | 供给传送器输出端 | Supply Teleporter Output | spaced_out | 0.0 | 0.0 | 否 | - |
| `WarpConduitSender` | 供给传送器输入端 | Supply Teleporter Input | spaced_out | 0.0 | 0.0 | 否 | - |
