import type { BlueprintDocument, BlueprintLiquidCell } from '../types/blueprint';
import { applyConduitPath, cellKey, computeOrthogonalPath } from '../utils/blueprint/geometry';
import { createEmptyConduits } from '../utils/blueprint/shareCode';

export interface BlueprintPresetMeta {
  id: string;
  name: string;
  subtitle: string;
  build: () => BlueprintDocument;
}

function addTileRect(
  buildings: BlueprintDocument['buildings'],
  defId: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  hollow = true,
  materialId?: string,
) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (hollow && x > x0 && x < x1 && y > y0 && y < y1) continue;
      buildings.push({
        uid: `t-${defId}-${x}-${y}-${buildings.length}`,
        defId,
        x,
        y,
        rotation: 0,
        materialId,
      });
    }
  }
}

function removeBuildingAt(buildings: BlueprintDocument['buildings'], x: number, y: number) {
  for (let i = buildings.length - 1; i >= 0; i--) {
    if (buildings[i].x === x && buildings[i].y === y) {
      buildings.splice(i, 1);
    }
  }
}

/**
 * Preset 1: Classic 96-Tile Automated Hatch Stable (24 × 4 interior = 96 tiles!)
 * Demonstrates Room Space Overlay (96 格 · 畜舍 · 8 只哈奇), Auto-Sweeper 9×9 reach,
 * Conveyor Loader + Rail, and 4kW Insulated / 1kW Power branch.
 */
function buildHatchStablePreset(): BlueprintDocument {
  const doc: BlueprintDocument = {
    id: 'preset-hatch-stable-96',
    name: '96 格自动化哈奇畜舍（示范）',
    description: '标准 24×4 = 96 格满载畜舍（8 只哈奇），含照料站、放生点、喂食器、清扫器与轨道出蛋。切至「房间视图 (F11)」即可查看 96 格空间与养殖容量！',
    width: 34,
    height: 16,
    linkedModuleId: null,
    liquidLockEnclosesRoom: true,
    buildings: [],
    backwalls: {},
    liquids: {},
    conduits: createEmptyConduits(),
    roomCritterPrefs: { '5,6': 'hatch' },
    updatedAt: Date.now(),
  };

  // Outer insulated/normal tile shell: interior x=5..28 (24 tiles), y=6..9 (4 tiles) => 24*4 = 96 tiles!
  addTileRect(doc.buildings, 'tile', 4, 5, 29, 10, true, 'igneous_rock');
  // Entrance pneumatic door on left wall (x=4, y=8..9)
  removeBuildingAt(doc.buildings, 4, 8);
  removeBuildingAt(doc.buildings, 4, 9);
  doc.buildings.push({
    uid: 'door-left',
    defId: 'pneumatic_door',
    x: 4,
    y: 8,
    rotation: 0,
  });

  // Ranching facilities on floor y=9 (so 3-tall sits at y=7..9, 2-tall at y=8..9)
  doc.buildings.push(
    { uid: 'groom-1', defId: 'grooming_station', x: 6, y: 7, rotation: 0 },
    { uid: 'drop-1', defId: 'critter_drop_off', x: 10, y: 7, rotation: 0 },
    { uid: 'feeder-1', defId: 'critter_feeder', x: 12, y: 8, rotation: 0 },
    { uid: 'feeder-2', defId: 'critter_feeder', x: 14, y: 8, rotation: 0 },
    { uid: 'sensor-critter', defId: 'critter_sensor', x: 16, y: 6, rotation: 0 },
    // Auto-Sweepers covering feeding & egg pickup zones (9x9 reach!)
    { uid: 'sweeper-1', defId: 'auto_sweeper', x: 11, y: 6, rotation: 0, catalogBuildingId: 'auto_sweeper' },
    { uid: 'sweeper-2', defId: 'auto_sweeper', x: 20, y: 6, rotation: 0, catalogBuildingId: 'auto_sweeper' },
    // Conveyor Loader & Chute outside to drowning/incubation room
    { uid: 'loader-1', defId: 'conveyor_loader', x: 18, y: 7, rotation: 0, catalogBuildingId: 'conveyor_loader' },
    { uid: 'chute-1', defId: 'conveyor_chute', x: 31, y: 8, rotation: 0, catalogBuildingId: 'conveyor_chute' },
  );

  // Small drowning/egg drop chamber on right side (x=30..32, y=7..9) with water pool
  addTileRect(doc.buildings, 'tile', 29, 6, 32, 10, true, 'igneous_rock');
  doc.liquids[cellKey(30, 9)] = { materialId: 'water', massKg: 1000, fillLevel: 'full' };
  doc.liquids[cellKey(31, 9)] = { materialId: 'water', massKg: 1000, fillLevel: 'full' };

  // Power wire (2kW conductive wire linking sweepers & loader)
  doc.conduits.power = applyConduitPath(
    doc.conduits.power,
    computeOrthogonalPath(12, 6, 21, 6),
    'wire_2kw',
    'refined_metal',
    doc.width,
    doc.height,
  );
  doc.conduits.power = applyConduitPath(
    doc.conduits.power,
    computeOrthogonalPath(18, 6, 18, 8),
    'wire_2kw',
    'refined_metal',
    doc.width,
    doc.height,
  );

  // Conveyor rail from loader (18,7) to chute (31,8)
  doc.conduits.conveyor = applyConduitPath(
    doc.conduits.conveyor,
    computeOrthogonalPath(18, 7, 31, 8),
    'conveyor_rail',
    'copper_ore',
    doc.width,
    doc.height,
  );

  return doc;
}

/**
 * Preset 2: Classic Self-Powered Oxygen Maker (SPOM) with T-Liquid Lock
 */
function buildSpomPreset(): BlueprintDocument {
  const doc: BlueprintDocument = {
    id: 'preset-spom-1kg',
    name: '标准 1kg/s 自循环高压制氧 (SPOM)',
    description: '经典罗德里格斯简化单机自循环制氧：电解器 + 顶层氢泵 + 底层氧泵 + 氢气发电机 + 智能电池 + 入口水门气密封装。',
    width: 32,
    height: 18,
    linkedModuleId: null,
    liquidLockEnclosesRoom: true,
    buildings: [],
    backwalls: {},
    liquids: {},
    conduits: createEmptyConduits(),
    roomCritterPrefs: {},
    updatedAt: Date.now(),
  };

  // Main SPOM insulated shell: x=6..19, y=3..13
  addTileRect(doc.buildings, 'insulated_tile', 6, 3, 19, 13, true, 'igneous_rock');
  // Internal floor separating upper hydrogen dome & electrolyzer deck (y=8) with airflow tiles
  for (let x = 7; x <= 18; x++) {
    doc.buildings.push({
      uid: `floor-mid-${x}`,
      defId: x >= 11 && x <= 14 ? 'airflow_tile' : 'tile',
      x,
      y: 8,
      rotation: 0,
    });
  }
  // Right power room for hydrogen generator + smart battery: x=19..27, y=7..13
  addTileRect(doc.buildings, 'insulated_tile', 19, 7, 27, 13, true, 'igneous_rock');

  // T-shape Water Lock at left entrance (x=3..6, y=10..13)
  removeBuildingAt(doc.buildings, 6, 11);
  removeBuildingAt(doc.buildings, 6, 12);
  addTileRect(doc.buildings, 'insulated_tile', 3, 10, 6, 13, false, 'igneous_rock');
  // Carve passage through T-lock
  removeBuildingAt(doc.buildings, 3, 11);
  removeBuildingAt(doc.buildings, 4, 11);
  removeBuildingAt(doc.buildings, 5, 11);
  removeBuildingAt(doc.buildings, 6, 11);
  removeBuildingAt(doc.buildings, 4, 12);
  removeBuildingAt(doc.buildings, 5, 12);
  removeBuildingAt(doc.buildings, 6, 12);
  // Step tile & ceiling pinch for water lock
  doc.buildings.push({ uid: 'lock-ceil', defId: 'insulated_tile', x: 5, y: 10, rotation: 0 });
  const waterCell: BlueprintLiquidCell = { materialId: 'water', massKg: 300, fillLevel: 'half' };
  doc.liquids[cellKey(5, 11)] = { materialId: 'water', massKg: 35, fillLevel: 'drop' };
  doc.liquids[cellKey(4, 12)] = waterCell;
  doc.liquids[cellKey(5, 12)] = { materialId: 'water', massKg: 1000, fillLevel: 'full' };
  doc.liquids[cellKey(6, 12)] = waterCell;

  // Machines inside SPOM
  doc.buildings.push(
    { uid: 'el-1', defId: 'electrolyzer', catalogBuildingId: 'electrolyzer', x: 11, y: 6, rotation: 0 },
    { uid: 'gp-h2', defId: 'gas_pump', catalogBuildingId: 'gas_pump', x: 11, y: 4, rotation: 0 },
    { uid: 'gp-o2-1', defId: 'gas_pump', catalogBuildingId: 'gas_pump', x: 8, y: 10, rotation: 0 },
    { uid: 'gp-o2-2', defId: 'gas_pump', catalogBuildingId: 'gas_pump', x: 15, y: 10, rotation: 0 },
    { uid: 'atmo-h2', defId: 'atmo_sensor', x: 10, y: 5, rotation: 0 },
    { uid: 'atmo-o2', defId: 'atmo_sensor', x: 12, y: 11, rotation: 0 },
    // Power room
    { uid: 'h2-gen', defId: 'hydrogen_generator', catalogBuildingId: 'hydrogen_generator', x: 20, y: 10, rotation: 0 },
    { uid: 'smart-bat', defId: 'smart_battery', x: 25, y: 11, rotation: 0 },
  );

  // Liquid pipe feeding electrolyzer (11,7) from external supply (x=11, y=15)
  doc.conduits.liquid = applyConduitPath(
    doc.conduits.liquid,
    computeOrthogonalPath(11, 15, 11, 7, false),
    'insulated_liquid_pipe',
    'igneous_rock',
    doc.width,
    doc.height,
  );

  // Gas pipes: Hydrogen from top pump (12,4) -> Hydrogen generator (20,12)
  doc.conduits.gas = applyConduitPath(
    doc.conduits.gas,
    computeOrthogonalPath(12, 4, 20, 4),
    'insulated_gas_pipe',
    'igneous_rock',
    doc.width,
    doc.height,
  );
  doc.conduits.gas = applyConduitPath(
    doc.conduits.gas,
    computeOrthogonalPath(20, 4, 20, 12, false),
    'insulated_gas_pipe',
    'igneous_rock',
    doc.width,
    doc.height,
  );
  // Oxygen pipes out left/bottom
  doc.conduits.gas = applyConduitPath(
    doc.conduits.gas,
    computeOrthogonalPath(9, 10, 9, 15, false),
    'gas_pipe',
    'igneous_rock',
    doc.width,
    doc.height,
    false,
  );
  doc.conduits.gas = applyConduitPath(
    doc.conduits.gas,
    computeOrthogonalPath(16, 10, 16, 15, false),
    'gas_pipe',
    'igneous_rock',
    doc.width,
    doc.height,
    false,
  );

  // Power wire (2kW conductive internal self-powered bus)
  doc.conduits.power = applyConduitPath(
    doc.conduits.power,
    computeOrthogonalPath(8, 11, 25, 12),
    'wire_2kw',
    'refined_metal',
    doc.width,
    doc.height,
  );
  doc.conduits.power = applyConduitPath(
    doc.conduits.power,
    computeOrthogonalPath(11, 5, 11, 11, false),
    'wire_2kw',
    'refined_metal',
    doc.width,
    doc.height,
  );

  // Automation wires: battery -> hydrogen generator, atmo sensors -> pumps
  doc.conduits.automation = applyConduitPath(
    doc.conduits.automation,
    computeOrthogonalPath(22, 12, 26, 12),
    'logic_wire',
    'refined_metal',
    doc.width,
    doc.height,
  );
  doc.conduits.automation = applyConduitPath(
    doc.conduits.automation,
    computeOrthogonalPath(10, 5, 12, 5),
    'logic_wire',
    'refined_metal',
    doc.width,
    doc.height,
  );
  doc.conduits.automation = applyConduitPath(
    doc.conduits.automation,
    computeOrthogonalPath(9, 11, 16, 11),
    'logic_wire',
    'refined_metal',
    doc.width,
    doc.height,
  );

  return doc;
}

/**
 * Preset 3: Steam Turbine + Thermo Aquatuner (AT/ST) with 4kW Insulated Wire & Pacu Cooling Pool
 */
function buildAtStPacuPreset(): BlueprintDocument {
  const doc: BlueprintDocument = {
    id: 'preset-atst-4kw-pool',
    name: '液冷蒸汽机 + 4kW 绝缘支路 & 帕库液池',
    description: '演示蒸汽机 5×3 实心底座、液冷蒸汽室、新版 4 kW 绝缘导线对接大型变压器，以及右侧 32 格清水帕库鱼养殖池！',
    width: 34,
    height: 18,
    linkedModuleId: null,
    liquidLockEnclosesRoom: true,
    buildings: [],
    backwalls: {},
    liquids: {},
    conduits: createEmptyConduits(),
    roomCritterPrefs: { '19,6': 'pacu' },
    updatedAt: Date.now(),
  };

  // Steam chamber walls: x=5..13, y=7..12 (interior x=6..12, y=8..11)
  addTileRect(doc.buildings, 'insulated_tile', 5, 7, 13, 12, true, 'igneous_rock');
  // Remove top 5 tiles where Steam Turbine (5×3) sits at x=7..11, y=5..7 (its bottom row y=7 IS insulated floor!)
  for (let x = 7; x <= 11; x++) removeBuildingAt(doc.buildings, x, 7);

  doc.buildings.push(
    { uid: 'st-1', defId: 'steam_turbine', catalogBuildingId: 'steam_turbine', x: 7, y: 5, rotation: 0 },
    { uid: 'at-1', defId: 'thermo_aquatuner', catalogBuildingId: 'thermo_aquatuner', x: 8, y: 10, rotation: 0, materialId: 'steel' },
    { uid: 'vent-st', defId: 'liquid_vent', x: 11, y: 9, rotation: 0 },
    { uid: 'pipe-ts', defId: 'liquid_pipe_temp_sensor', x: 7, y: 11, rotation: 0 },
    { uid: 'trans-4k', defId: 'power_transformer', catalogBuildingId: 'power_transformer', x: 14, y: 10, rotation: 0 },
  );

  // Enclosed Pacu room with 32-tile water pool (8x4 water tiles => 4 Pacus!)
  addTileRect(doc.buildings, 'tile', 18, 5, 29, 13, true, 'igneous_rock');
  removeBuildingAt(doc.buildings, 18, 7);
  removeBuildingAt(doc.buildings, 18, 8);
  doc.buildings.push(
    { uid: 'pacu-door', defId: 'pneumatic_door', x: 18, y: 7, rotation: 0 },
    { uid: 'fish-feed', defId: 'fish_feeder', x: 20, y: 6, rotation: 0 },
    { uid: 'fish-rel', defId: 'fish_release', x: 22, y: 8, rotation: 0 },
    { uid: 'aq-groom', defId: 'aquatic_grooming_station', catalogBuildingId: 'aquatic_grooming_station', x: 25, y: 10, rotation: 0 },
  );

  // Fill water pool in Pacu room: x=19..26 (8 wide), y=9..12 (4 deep) => 32 liquid tiles!
  for (let y = 9; y <= 12; y++) {
    for (let x = 19; x <= 26; x++) {
      doc.liquids[cellKey(x, y)] = {
        materialId: 'water',
        massKg: 1000,
        fillLevel: 'full',
      };
    }
  }

  // Steam room thin water layer ready to boil into steam
  for (let x = 6; x <= 12; x++) {
    doc.liquids[cellKey(x, 11)] = {
      materialId: 'water',
      massKg: 150,
      fillLevel: 'half',
    };
  }

  // Radiant cooling loop through Pacu pool + insulated return to Aquatuner
  doc.conduits.liquid = applyConduitPath(
    doc.conduits.liquid,
    computeOrthogonalPath(9, 11, 24, 11),
    'radiant_liquid_pipe',
    'refined_metal',
    doc.width,
    doc.height,
  );
  doc.conduits.liquid = applyConduitPath(
    doc.conduits.liquid,
    computeOrthogonalPath(24, 11, 24, 10, false),
    'radiant_liquid_pipe',
    'refined_metal',
    doc.width,
    doc.height,
  );
  doc.conduits.liquid = applyConduitPath(
    doc.conduits.liquid,
    computeOrthogonalPath(24, 10, 7, 10),
    'insulated_liquid_pipe',
    'igneous_rock',
    doc.width,
    doc.height,
  );
  doc.conduits.liquid = applyConduitPath(
    doc.conduits.liquid,
    computeOrthogonalPath(7, 10, 8, 11, false),
    'insulated_liquid_pipe',
    'igneous_rock',
    doc.width,
    doc.height,
  );
  // Steam turbine 95C return water (9,6) -> liquid vent (11,9)
  doc.conduits.liquid = applyConduitPath(
    doc.conduits.liquid,
    computeOrthogonalPath(9, 6, 11, 9),
    'insulated_liquid_pipe',
    'igneous_rock',
    doc.width,
    doc.height,
    false,
  );

  // Power: High-watt 20kW spine on transformer input (14,10) + Steam Turbine (8,6)
  doc.conduits.power = applyConduitPath(
    doc.conduits.power,
    computeOrthogonalPath(8, 6, 14, 10),
    'heavi_20kw',
    'copper_ore',
    doc.width,
    doc.height,
  );
  // Secondary 4kW Insulated Conductive Wire from Large Transformer output (16,11) -> Aquatuner (8,11)
  doc.conduits.power = applyConduitPath(
    doc.conduits.power,
    computeOrthogonalPath(16, 11, 16, 13, false),
    'wire_4kw_insulated',
    'refined_metal',
    doc.width,
    doc.height,
    false,
  );
  doc.conduits.power = applyConduitPath(
    doc.conduits.power,
    computeOrthogonalPath(16, 13, 8, 13),
    'wire_4kw_insulated',
    'refined_metal',
    doc.width,
    doc.height,
    false,
  );
  doc.conduits.power = applyConduitPath(
    doc.conduits.power,
    computeOrthogonalPath(8, 13, 8, 11, false),
    'wire_4kw_insulated',
    'refined_metal',
    doc.width,
    doc.height,
    false,
  );

  // Automation: Pipe thermo sensor (7,11) -> Aquatuner (9,11)
  doc.conduits.automation = applyConduitPath(
    doc.conduits.automation,
    computeOrthogonalPath(7, 11, 9, 11),
    'logic_wire',
    'refined_metal',
    doc.width,
    doc.height,
  );

  return doc;
}

export const BLUEPRINT_PRESETS: BlueprintPresetMeta[] = [
  {
    id: 'preset-hatch-stable-96',
    name: '96 格自动化哈奇畜舍',
    subtitle: '24×4 房间空间 · 清扫器 9×9 · 轨道出蛋',
    build: buildHatchStablePreset,
  },
  {
    id: 'preset-spom-1kg',
    name: '1kg/s 自循环高压制氧 (SPOM)',
    subtitle: 'T 型水门气密 · 电解/氢发闭环 · 自动化',
    build: buildSpomPreset,
  },
  {
    id: 'preset-atst-4kw-pool',
    name: '液冷蒸汽机 + 4kW 绝缘线 & 帕库液池',
    subtitle: '蒸汽机 5×3 底座 · 4kW 绝缘支路 · 32 格鱼池',
    build: buildAtStPacuPreset,
  },
];

export function createDefaultInitialBlueprints(): BlueprintDocument[] {
  return [buildHatchStablePreset()];
}
