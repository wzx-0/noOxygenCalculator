import { type LogisticsChannelEstimate, type LogisticsSummary, makeDutyRange } from '../types';
import type {
  MediumWorkloads,
  PipelineInput,
  Stage1StaticResult,
  Stage2FlowResult,
  Stage3PowerResult,
} from './pipelineContext';

/**
 * Stage 4: Build 4-Channel Logistics Estimates & Missing Power Recommendations
 * (gas pump, liquid pump, conveyor loader, auto sweeper).
 */
export function runStage4Logistics(
  input: PipelineInput,
  stage1: Stage1StaticResult,
  stage2: Stage2FlowResult,
  stage3: Stage3PowerResult,
  workloads: MediumWorkloads,
): LogisticsSummary {
  const { bldMap } = input;
  const { totalCritters, totalPlants } = stage1;
  const { solidHandlingBuildings } = stage2;
  const { powerConsumedW, powerConsumedPeakW } = stage3;
  const {
    gasFlowKgPerCycle,
    liquidFlowKgPerCycle,
    solidInputKgPerCycle,
    solidOutputKgPerCycle,
    solidTotalKgPerCycle,
    gasItems,
    liquidItems,
    solidItems,
    installedGasPumpCap,
    installedGasPumpCount,
    installedGasPumpPeakW,
    installedLiquidPumpCap,
    installedLiquidPumpCount,
    installedLiquidPumpPeakW,
    installedLoaderCap,
    installedLoaderCount,
    installedLoaderPeakW,
    installedSweeperCount,
    installedSweeperPeakW,
    totalSweeperActiveSeconds,
  } = workloads;

  const channels: LogisticsChannelEstimate[] = [];

  // 4A. Gas Pumping Channel
  {
    const needed = gasFlowKgPerCycle > 0.1;
    const useMini = gasFlowKgPerCycle <= 30;
    const recId = useMini ? 'mini_gas_pump' : 'gas_pump';
    const recSpec = bldMap[recId];
    const recCap = recSpec.logisticsSpec?.maxThroughputKgPerCycle || 300;
    const recCount = needed ? Math.max(1, Math.ceil(gasFlowKgPerCycle / recCap)) : 0;

    let status: LogisticsChannelEstimate['status'] = 'not_needed';
    let missingCount = 0;
    if (needed) {
      if (installedGasPumpCount === 0) {
        status = 'missing';
        missingCount = recCount;
      } else if (installedGasPumpCap < gasFlowKgPerCycle - 0.5) {
        status = 'underpowered';
        const deficit = gasFlowKgPerCycle - installedGasPumpCap;
        missingCount = Math.max(1, Math.ceil(deficit / recCap));
      } else {
        status = 'ok';
      }
    }

    const effectiveCap = installedGasPumpCount > 0 ? installedGasPumpCap : recCount * recCap;
    const rawDuty = needed && effectiveCap > 0 ? (gasFlowKgPerCycle / effectiveCap) * 100 : 0;
    const clampedDuty = Math.min(100, rawDuty);
    const peakW = installedGasPumpCount > 0 ? installedGasPumpPeakW : recCount * recSpec.powerW;
    const avgW = peakW * (clampedDuty / 100);

    let missingAvgPowerW = 0;
    let missingPeakPowerW = 0;
    if (missingCount > 0) {
      const totalAfterCap = installedGasPumpCap + missingCount * recCap;
      const dutyAfter = Math.min(100, (gasFlowKgPerCycle / totalAfterCap) * 100);
      missingPeakPowerW = missingCount * recSpec.powerW;
      const totalAfterAvg = (installedGasPumpPeakW + missingPeakPowerW) * (dutyAfter / 100);
      missingAvgPowerW = Math.max(0, totalAfterAvg - (installedGasPumpCount > 0 ? avgW : 0));
    }

    channels.push({
      id: 'gas_pump',
      label: '气体抽排 (气泵)',
      medium: 'gas',
      flowKgPerCycle: gasFlowKgPerCycle,
      topMaterials: gasItems.slice(0, 3),
      recommendedBuildingId: recId,
      recommendedCount: recCount,
      installedCount: installedGasPumpCount,
      installedCapacityKgPerCycle: installedGasPumpCap,
      estimatedDutyPct: rawDuty,
      dutyRangePct: makeDutyRange(clampedDuty, false),
      avgPowerW: avgW,
      peakPowerW: peakW,
      missingCount,
      missingAvgPowerW,
      missingPeakPowerW,
      status,
      tip: useMini
        ? '流量 ≤50 g/s，优先用小型气泵 (60 W 零发热) 更省峰值电力。'
        : '每台标准气泵上限 500 g/s (300 kg/周期)，多气混合建议配合气压传感或 10 W 关断阀。',
    });
  }

  // 4B. Liquid Pumping Channel
  {
    const needed = liquidFlowKgPerCycle > 0.1;
    const useMini = liquidFlowKgPerCycle <= 450;
    const recId = useMini ? 'mini_liquid_pump' : 'liquid_pump';
    const recSpec = bldMap[recId];
    const recCap = recSpec.logisticsSpec?.maxThroughputKgPerCycle || 6000;
    const recCount = needed ? Math.max(1, Math.ceil(liquidFlowKgPerCycle / recCap)) : 0;

    let status: LogisticsChannelEstimate['status'] = 'not_needed';
    let missingCount = 0;
    if (needed) {
      if (installedLiquidPumpCount === 0) {
        status = 'missing';
        missingCount = recCount;
      } else if (installedLiquidPumpCap < liquidFlowKgPerCycle - 0.5) {
        status = 'underpowered';
        const deficit = liquidFlowKgPerCycle - installedLiquidPumpCap;
        missingCount = Math.max(1, Math.ceil(deficit / recCap));
      } else {
        status = 'ok';
      }
    }

    const effectiveCap = installedLiquidPumpCount > 0 ? installedLiquidPumpCap : recCount * recCap;
    const rawDuty = needed && effectiveCap > 0 ? (liquidFlowKgPerCycle / effectiveCap) * 100 : 0;
    const clampedDuty = Math.min(100, rawDuty);
    const peakW = installedLiquidPumpCount > 0 ? installedLiquidPumpPeakW : recCount * recSpec.powerW;
    const avgW = peakW * (clampedDuty / 100);

    let missingAvgPowerW = 0;
    let missingPeakPowerW = 0;
    if (missingCount > 0) {
      const totalAfterCap = installedLiquidPumpCap + missingCount * recCap;
      const dutyAfter = Math.min(100, (liquidFlowKgPerCycle / totalAfterCap) * 100);
      missingPeakPowerW = missingCount * recSpec.powerW;
      const totalAfterAvg = (installedLiquidPumpPeakW + missingPeakPowerW) * (dutyAfter / 100);
      missingAvgPowerW = Math.max(0, totalAfterAvg - (installedLiquidPumpCount > 0 ? avgW : 0));
    }

    channels.push({
      id: 'liquid_pump',
      label: '液体输送 (水泵/液泵)',
      medium: 'liquid',
      flowKgPerCycle: liquidFlowKgPerCycle,
      topMaterials: liquidItems.slice(0, 3),
      recommendedBuildingId: recId,
      recommendedCount: recCount,
      installedCount: installedLiquidPumpCount,
      installedCapacityKgPerCycle: installedLiquidPumpCap,
      estimatedDutyPct: rawDuty,
      dutyRangePct: makeDutyRange(clampedDuty, false),
      avgPowerW: avgW,
      peakPowerW: peakW,
      missingCount,
      missingAvgPowerW,
      missingPeakPowerW,
      status,
      tip: useMini
        ? '小流量 ≤750 g/s 可用小型液泵 (60 W 峰值低)；若追求极致省平均功耗，标准液泵按实际流量仅 ~5%~8% 运行效率 (12~18 W)。'
        : '每台液泵上限 10 kg/s (6,000 kg/周期)，管满即停机，实际平均功耗远低于 240 W 峰值。',
    });
  }

  // 4C. Solid Conveyor Loader Channel
  {
    const needed = solidTotalKgPerCycle > 1;
    const recId = 'conveyor_loader';
    const recSpec = bldMap[recId];
    const recCap = recSpec.logisticsSpec?.maxThroughputKgPerCycle || 12000;
    const recCount = needed ? Math.max(1, Math.ceil(solidTotalKgPerCycle / recCap)) : 0;

    let status: LogisticsChannelEstimate['status'] = 'not_needed';
    let missingCount = 0;
    if (needed) {
      if (installedLoaderCount === 0) {
        status = 'missing';
        missingCount = recCount;
      } else if (installedLoaderCap < solidTotalKgPerCycle - 1) {
        status = 'underpowered';
        const deficit = solidTotalKgPerCycle - installedLoaderCap;
        missingCount = Math.max(1, Math.ceil(deficit / recCap));
      } else {
        status = 'ok';
      }
    }

    const effectiveCap = installedLoaderCount > 0 ? installedLoaderCap : recCount * recCap;
    const rawDuty = needed && effectiveCap > 0 ? (solidTotalKgPerCycle / effectiveCap) * 100 : 0;
    const clampedDuty = Math.min(100, rawDuty);
    const peakW = installedLoaderCount > 0 ? installedLoaderPeakW : recCount * recSpec.powerW;
    const avgW = peakW * (clampedDuty / 100);

    let missingAvgPowerW = 0;
    let missingPeakPowerW = 0;
    if (missingCount > 0) {
      const totalAfterCap = installedLoaderCap + missingCount * recCap;
      const dutyAfter = Math.min(100, (solidTotalKgPerCycle / totalAfterCap) * 100);
      missingPeakPowerW = missingCount * recSpec.powerW;
      const totalAfterAvg = (installedLoaderPeakW + missingPeakPowerW) * (dutyAfter / 100);
      missingAvgPowerW = Math.max(0, totalAfterAvg - (installedLoaderCount > 0 ? avgW : 0));
    }

    channels.push({
      id: 'conveyor_loader',
      label: '固体运载 (运输装载器)',
      medium: 'solid',
      flowKgPerCycle: solidTotalKgPerCycle,
      topMaterials: solidItems.slice(0, 3),
      recommendedBuildingId: recId,
      recommendedCount: recCount,
      installedCount: installedLoaderCount,
      installedCapacityKgPerCycle: installedLoaderCap,
      estimatedDutyPct: rawDuty,
      dutyRangePct: makeDutyRange(clampedDuty, false),
      avgPowerW: avgW,
      peakPowerW: peakW,
      missingCount,
      missingAvgPowerW,
      missingPeakPowerW,
      status,
      tip: '轨道上限 20 kg/s (12,000 kg/周期)，仅出货时消耗 120 W；可配无电运输存放器/滑槽作为终点。',
    });
  }

  // 4D. Auto-Sweeper Channel
  {
    const needed = solidTotalKgPerCycle > 1 || totalCritters > 0 || totalPlants > 0;
    const recId = 'auto_sweeper';
    const recSpec = bldMap[recId];
    const recCount = needed
      ? Math.max(
          1,
          Math.min(
            6,
            Math.ceil(
              (solidHandlingBuildings + Math.ceil(totalCritters / 8) + Math.ceil(totalPlants / 12)) / 3,
            ),
          ),
        )
      : 0;

    let status: LogisticsChannelEstimate['status'] = 'not_needed';
    let missingCount = 0;
    if (needed) {
      if (installedSweeperCount === 0) {
        status = 'missing';
        missingCount = recCount;
      } else {
        status = 'ok';
      }
    }

    const activeCount = installedSweeperCount > 0 ? installedSweeperCount : recCount;
    const duty =
      needed && activeCount > 0
        ? Math.min(85, Math.max(4, ((totalSweeperActiveSeconds / 600) * 100) / activeCount))
        : 0;
    const peakW = installedSweeperCount > 0 ? installedSweeperPeakW : recCount * recSpec.powerW;
    const avgW = peakW * (duty / 100);

    const missingAvgPowerW = missingCount > 0 ? avgW : 0;
    const missingPeakPowerW = missingCount > 0 ? missingCount * recSpec.powerW : 0;

    channels.push({
      id: 'auto_sweeper',
      label: '自动装填 / 扫蛋 (自动清扫器)',
      medium: 'solid',
      flowKgPerCycle: solidTotalKgPerCycle,
      topMaterials: solidItems.slice(0, 3),
      recommendedBuildingId: recId,
      recommendedCount: recCount,
      installedCount: installedSweeperCount,
      installedCapacityKgPerCycle: installedSweeperCount * 60000,
      estimatedDutyPct: duty,
      dutyRangePct: makeDutyRange(duty, false),
      avgPowerW: avgW,
      peakPowerW: peakW,
      missingCount,
      missingAvgPowerW,
      missingPeakPowerW,
      status,
      tip: '仅抓举瞬间消耗 120 W，常规牧场/窑炉/发电机自动装料使用率约 5%~25% (均值 6~30 W/台)。',
    });
  }

  const missingExtraAvgW = channels.reduce((s, c) => s + c.missingAvgPowerW, 0);
  const missingExtraPeakW = channels.reduce((s, c) => s + c.missingPeakPowerW, 0);
  const hasMissingOrUnderpowered = channels.some(
    (c) => c.status === 'missing' || c.status === 'underpowered',
  );

  return {
    gasFlowKgPerCycle,
    liquidFlowKgPerCycle,
    solidInputKgPerCycle,
    solidOutputKgPerCycle,
    solidTotalKgPerCycle,
    channels,
    missingExtraAvgW,
    missingExtraPeakW,
    totalWithRecAvgConsumedW: powerConsumedW + missingExtraAvgW,
    totalWithRecPeakConsumedW: powerConsumedPeakW + missingExtraPeakW,
    hasMissingOrUnderpowered,
  };
}
