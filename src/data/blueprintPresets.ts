import type { BlueprintDocument, BlueprintLiquidCell } from '../types/blueprint';
import {
  applyConduitPath,
  cellKey,
  computeOrthogonalPath,
  connectConduitEdge,
} from '../utils/blueprint/geometry';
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
      if (buildings.some((b) => b.x === x && b.y === y)) continue;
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
    computeOrthogonalPath(18, 6, 18, 7),
    'wire_2kw',
    'refined_metal',
    doc.width,
    doc.height,
  );

  // Conveyor rail from loader output (18,8) to chute input (31,8)
  doc.conduits.conveyor = applyConduitPath(
    doc.conduits.conveyor,
    computeOrthogonalPath(18, 8, 31, 8),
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
  removeBuildingAt(doc.buildings, 5, 10);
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

  // Power wire (2kW conductive internal self-powered bus: h2-gen (22,12) & smart-bat (25,12) -> pumps & electrolyzer (12,7))
  doc.conduits.power = applyConduitPath(
    doc.conduits.power,
    computeOrthogonalPath(8, 10, 25, 12),
    'wire_2kw',
    'refined_metal',
    doc.width,
    doc.height,
  );
  doc.conduits.power = applyConduitPath(
    doc.conduits.power,
    computeOrthogonalPath(11, 4, 12, 10, false),
    'wire_2kw',
    'refined_metal',
    doc.width,
    doc.height,
  );

  // Automation wires: smart battery (25,12) -> hydrogen generator (20,12), atmo sensors -> pumps
  doc.conduits.automation = applyConduitPath(
    doc.conduits.automation,
    computeOrthogonalPath(20, 12, 25, 12),
    'logic_wire',
    'refined_metal',
    doc.width,
    doc.height,
  );
  doc.conduits.automation = applyConduitPath(
    doc.conduits.automation,
    computeOrthogonalPath(10, 5, 11, 4),
    'logic_wire',
    'refined_metal',
    doc.width,
    doc.height,
  );
  doc.conduits.automation = applyConduitPath(
    doc.conduits.automation,
    computeOrthogonalPath(8, 10, 15, 10),
    'logic_wire',
    'refined_metal',
    doc.width,
    doc.height,
  );
  doc.conduits.automation = applyConduitPath(
    doc.conduits.automation,
    computeOrthogonalPath(12, 11, 12, 10),
    'logic_wire',
    'refined_metal',
    doc.width,
    doc.height,
  );

  return doc;
}

/**
 * Preset 3: Steam Turbine + Thermo Aquatuner (AT/ST) — Compact 2×5 Steam Chamber!
 * Includes standard bypass liquid bridge, thermo sensor automation (>18°C),
 * 4kW insulated wire branch, and 32-tile Pacu pool with 4 swimming Pacus.
 */
function buildAtStPacuPreset(): BlueprintDocument {
  const doc: BlueprintDocument = {
    id: 'preset-atst-4kw-pool',
    name: '液冷蒸汽机（2×5 蒸汽室）& 帕库液池',
    description: '紧凑 2×5 蒸汽室 + 蒸汽机 5×3 底座 + 标准液冷管桥旁路 + 水温自动化控制（>18°C 防冻）+ 4 kW 绝缘支路 + 右侧 32 格清水帕库鱼养殖池（含 4 只帕库鱼预览）！',
    width: 30,
    height: 15,
    linkedModuleId: null,
    liquidLockEnclosesRoom: true,
    buildings: [],
    backwalls: {},
    liquids: {},
    conduits: createEmptyConduits(),
    plants: [],
    critters: [
      { uid: 'pacu-1', critterId: 'pacu', x: 18, y: 9 },
      { uid: 'pacu-2', critterId: 'pacu', x: 20, y: 10, flippedX: true },
      { uid: 'pacu-3', critterId: 'pacu', x: 22, y: 9 },
      { uid: 'pacu-4', critterId: 'pacu', x: 24, y: 10, flippedX: true },
    ],
    roomCritterPrefs: { '17,6': 'pacu' },
    updatedAt: Date.now(),
  };

  // Compact 2×5 Steam chamber walls: outer x=5..11, y=7..10 -> interior x=6..10 (5 wide) × y=8..9 (2 tall) = 10 tiles!
  // Steam Turbine (5×3) sits flush on top of floor y=7 at x=6..10, y=4..6!
  addTileRect(doc.buildings, 'insulated_tile', 5, 7, 11, 10, true, 'igneous_rock');

  doc.buildings.push(
    { uid: 'st-1', defId: 'steam_turbine', catalogBuildingId: 'steam_turbine', x: 6, y: 4, rotation: 0 },
    { uid: 'at-1', defId: 'thermo_aquatuner', catalogBuildingId: 'thermo_aquatuner', x: 7, y: 8, rotation: 0, materialId: 'steel' },
    // Standard ONI AT bypass bridge: input (7,8) above AT liquid_in (7,9), body (8,8), output (9,8)
    { uid: 'at-bypass-bridge', defId: 'liquid_bridge', x: 7, y: 8, rotation: 0, materialId: 'igneous_rock' },
    { uid: 'vent-st', defId: 'liquid_vent', x: 10, y: 8, rotation: 0 },
    {
      uid: 'pipe-ts',
      defId: 'liquid_pipe_temp_sensor',
      x: 6,
      y: 9,
      rotation: 0,
      note: '> 18°C（清水防冻；污水可设 >-6°C，超冷液如 >-25°C）',
    },
    { uid: 'trans-4k', defId: 'power_transformer', catalogBuildingId: 'power_transformer', x: 12, y: 8, rotation: 0 },
  );

  // Enclosed Pacu room with 32-tile water pool (8x4 water tiles => 4 Pacus!)
  addTileRect(doc.buildings, 'tile', 16, 4, 27, 12, true, 'igneous_rock');
  removeBuildingAt(doc.buildings, 16, 6);
  removeBuildingAt(doc.buildings, 16, 7);
  doc.buildings.push(
    { uid: 'pacu-door', defId: 'pneumatic_door', x: 16, y: 6, rotation: 0 },
    { uid: 'fish-feed', defId: 'fish_feeder', x: 18, y: 5, rotation: 0 },
    { uid: 'fish-rel', defId: 'fish_release', x: 20, y: 5, rotation: 0 },
    { uid: 'aq-groom', defId: 'aquatic_grooming_station', catalogBuildingId: 'aquatic_grooming_station', x: 23, y: 9, rotation: 0 },
  );

  // Fill water pool in Pacu room: x=17..24 (8 wide), y=8..11 (4 deep) => 32 liquid tiles!
  for (let y = 8; y <= 11; y++) {
    for (let x = 17; x <= 24; x++) {
      doc.liquids[cellKey(x, y)] = {
        materialId: 'water',
        massKg: 1000,
        fillLevel: 'full',
      };
    }
  }

  // Steam room thin water layer ready to boil into steam (5 tiles)
  for (let x = 6; x <= 10; x++) {
    doc.liquids[cellKey(x, 9)] = {
      materialId: 'water',
      massKg: 150,
      fillLevel: 'half',
    };
  }

  // Standard ONI Aquatuner bypass + radiant cooling loop through Pacu pool:
  // 1) Radiant serpentine inside the 8x4 Pacu pool (non-sticking parallel rows at y=9 and y=10)
  const radiantPoolPath = [
    ...computeOrthogonalPath(17, 9, 23, 9),
    ...computeOrthogonalPath(23, 10, 17, 10),
  ];
  doc.conduits.liquid = applyConduitPath(
    doc.conduits.liquid,
    radiantPoolPath,
    'radiant_liquid_pipe',
    'refined_metal',
    doc.width,
    doc.height,
    false,
  );
  // 2) Chilled supply: AT liquid_out (8,9) -> up under bridge (8,8) -> bridge out (9,8) -> down (9,9) -> insulated line to pool (16,9)
  //    Strictly disconnected from (7,8) bridge input and (7,9) AT input!
  doc.conduits.liquid = applyConduitPath(
    doc.conduits.liquid,
    [
      { x: 8, y: 9 },
      { x: 8, y: 8 },
      { x: 9, y: 8 },
      ...computeOrthogonalPath(9, 9, 16, 9),
    ],
    'insulated_liquid_pipe',
    'igneous_rock',
    doc.width,
    doc.height,
    false,
  );
  doc.conduits.liquid = connectConduitEdge(doc.conduits.liquid, 16, 9, 17, 9);
  // 3) Warm return: pool exit (17,10) -> insulated floor row (16,10..6,10) -> sensor (6,9) -> AT in (7,9) -> bridge in (7,8)
  doc.conduits.liquid = applyConduitPath(
    doc.conduits.liquid,
    [
      ...computeOrthogonalPath(16, 10, 6, 10),
      { x: 6, y: 9 },
      { x: 7, y: 9 },
      { x: 7, y: 8 },
    ],
    'insulated_liquid_pipe',
    'igneous_rock',
    doc.width,
    doc.height,
    false,
  );
  doc.conduits.liquid = connectConduitEdge(doc.conduits.liquid, 17, 10, 16, 10);
  // 4) Steam turbine 95C return water (10,4) -> liquid vent (10,8), stopping strictly above y=9 supply line
  doc.conduits.liquid = applyConduitPath(
    doc.conduits.liquid,
    computeOrthogonalPath(10, 4, 10, 8, false),
    'insulated_liquid_pipe',
    'igneous_rock',
    doc.width,
    doc.height,
    false,
  );

  // Power: High-watt 20kW spine on transformer input (12,8) + Steam Turbine power_out (9,6)
  doc.conduits.power = applyConduitPath(
    doc.conduits.power,
    computeOrthogonalPath(9, 6, 12, 8),
    'heavi_20kw',
    'copper_ore',
    doc.width,
    doc.height,
    false,
  );
  // Secondary 4kW Insulated Conductive Wire from Large Transformer output (14,9) -> Aquatuner power_in (8,9)
  doc.conduits.power = applyConduitPath(
    doc.conduits.power,
    [
      { x: 14, y: 9 },
      { x: 14, y: 10 },
      ...computeOrthogonalPath(14, 11, 8, 11),
      { x: 8, y: 10 },
      { x: 8, y: 9 },
    ],
    'wire_4kw_insulated',
    'refined_metal',
    doc.width,
    doc.height,
    false,
  );

  // Automation: Pipe thermo sensor (6,9) -> (7,9) -> (8,9) -> Aquatuner logic_in (8,8)
  doc.conduits.automation = applyConduitPath(
    doc.conduits.automation,
    computeOrthogonalPath(6, 9, 8, 8, true),
    'logic_wire',
    'refined_metal',
    doc.width,
    doc.height,
    false,
  );

  return doc;
}

/**
 * Preset 4: Compact Mechanical-Filter SPOM (普通制氧 · 4×4 内腔机械过滤，严格对齐参考图)
 */
function buildSpomMechFilterPreset(): BlueprintDocument {
  const doc: BlueprintDocument = {
    id: 'preset-spom-mech-filter',
    name: '普通制氧（4×4 机械过滤）',
    description: '经典 4×4 内腔（6×6 外墙）单电解机械过滤制氧：顶排并列双气泵 + 左下 0.1 g/s 氢气调节阀 + 电解器 + 双竖向气体管桥 + 气压传感器。设备用金汞齐或钢建造。',
    width: 10,
    height: 10,
    linkedModuleId: null,
    liquidLockEnclosesRoom: true,
    buildings: [],
    backwalls: {},
    liquids: {},
    conduits: createEmptyConduits(),
    roomCritterPrefs: {},
    updatedAt: Date.now(),
  };

  // Outer insulated shell: x=2..7, y=2..7 -> exact 4×4 interior x=3..6, y=3..6
  addTileRect(doc.buildings, 'insulated_tile', 2, 2, 7, 7, true, 'igneous_rock');

  doc.buildings.push(
    // Two flush side-by-side gas pumps across top row (x=3..4 and x=5..6, y=3..4)
    { uid: 'gp-l', defId: 'gas_pump', catalogBuildingId: 'gas_pump', x: 3, y: 3, rotation: 0, materialId: 'gold_amalgam' },
    { uid: 'gp-r', defId: 'gas_pump', catalogBuildingId: 'gas_pump', x: 5, y: 3, rotation: 0, materialId: 'gold_amalgam' },
    // Bottom-left vertical Gas Valve (0.1 g/s): OUT at (3,5), IN at (3,6)
    {
      uid: 'gv-h2',
      defId: 'gas_valve',
      x: 3,
      y: 5,
      rotation: 0,
      note: '0.1 g/s（循环管路需预充 0.1g 氢气）',
    },
    // Center-bottom Electrolyzer: (4..5, 5..6)
    { uid: 'el-1', defId: 'electrolyzer', catalogBuildingId: 'electrolyzer', x: 4, y: 5, rotation: 0, materialId: 'gold_amalgam' },
    // Two vertical gas bridges (rotation=90: IN top, body mid, OUT bottom)
    { uid: 'gb-1', defId: 'gas_bridge', x: 4, y: 4, rotation: 90, materialId: 'igneous_rock' },
    { uid: 'gb-2', defId: 'gas_bridge', x: 6, y: 4, rotation: 90, materialId: 'igneous_rock' },
    // Bottom-right Atmo Sensor at (6,6)
    {
      uid: 'atmo-1',
      defId: 'atmo_sensor',
      x: 6,
      y: 6,
      rotation: 0,
      note: '> 500g（气压保护，防泵抽空）',
    },
  );

  // Water supply feeding electrolyzer liquid_in (4,6)
  doc.conduits.liquid = applyConduitPath(
    doc.conduits.liquid,
    computeOrthogonalPath(4, 9, 4, 6, false),
    'insulated_liquid_pipe',
    'igneous_rock',
    doc.width,
    doc.height,
    false,
  );

  // O2 purple top exhaust runs along TOP INSULATED WALL y=2 exiting left at (1,2)
  doc.conduits.gas = applyConduitPath(
    doc.conduits.gas,
    computeOrthogonalPath(5, 2, 1, 2),
    'insulated_gas_pipe',
    'igneous_rock',
    doc.width,
    doc.height,
    false,
  );
  // Left drop: (3,2) -> (3,3) -> (3,4) -> (4,4) [Bridge #1 white IN]; Pump #1 (4,3) connects straight DOWN to (4,4)
  doc.conduits.gas = applyConduitPath(
    doc.conduits.gas,
    [
      { x: 3, y: 3 },
      { x: 3, y: 4 },
      { x: 4, y: 4 },
    ],
    'insulated_gas_pipe',
    'igneous_rock',
    doc.width,
    doc.height,
    false,
  );
  doc.conduits.gas = connectConduitEdge(doc.conduits.gas, 3, 3, 3, 2);
  doc.conduits.gas = applyConduitPath(
    doc.conduits.gas,
    [{ x: 4, y: 3 }],
    'insulated_gas_pipe',
    'igneous_rock',
    doc.width,
    doc.height,
    false,
  );
  doc.conduits.gas = connectConduitEdge(doc.conduits.gas, 4, 3, 4, 4);
  // Right drop: (5,2) -> (5,3) -> (5,4) -> (6,4) [Bridge #2 white IN]; Pump #2 (6,3) connects straight DOWN to (6,4)
  doc.conduits.gas = applyConduitPath(
    doc.conduits.gas,
    [
      { x: 5, y: 3 },
      { x: 5, y: 4 },
      { x: 6, y: 4 },
    ],
    'insulated_gas_pipe',
    'igneous_rock',
    doc.width,
    doc.height,
    false,
  );
  doc.conduits.gas = connectConduitEdge(doc.conduits.gas, 5, 3, 5, 2);
  doc.conduits.gas = applyConduitPath(
    doc.conduits.gas,
    [{ x: 6, y: 3 }],
    'insulated_gas_pipe',
    'igneous_rock',
    doc.width,
    doc.height,
    false,
  );
  doc.conduits.gas = connectConduitEdge(doc.conduits.gas, 6, 3, 6, 4);

  // H2 bottom filtered exhaust (y=6 exiting left at (1,6))
  doc.conduits.gas = applyConduitPath(
    doc.conduits.gas,
    computeOrthogonalPath(6, 6, 1, 6),
    'gas_pipe',
    'igneous_rock',
    doc.width,
    doc.height,
    false,
  );

  // 0.1g/s H2 mechanical filter loop across y=5: valve OUT (3,5) -> (4,5) -> (5,5) -> (6,5)
  doc.conduits.gas = applyConduitPath(
    doc.conduits.gas,
    computeOrthogonalPath(3, 5, 6, 5),
    'gas_pipe',
    'igneous_rock',
    doc.width,
    doc.height,
    false,
  );

  // Power (2kW wire linking pumps + electrolyzer)
  doc.conduits.power = applyConduitPath(
    doc.conduits.power,
    computeOrthogonalPath(3, 3, 5, 3),
    'wire_2kw',
    'refined_metal',
    doc.width,
    doc.height,
    false,
  );
  doc.conduits.power = applyConduitPath(
    doc.conduits.power,
    computeOrthogonalPath(5, 3, 5, 6, false),
    'wire_2kw',
    'refined_metal',
    doc.width,
    doc.height,
    false,
  );

  // Automation: atmo sensor (6,6) -> pumps
  doc.conduits.automation = applyConduitPath(
    doc.conduits.automation,
    [
      { x: 6, y: 6 },
      { x: 6, y: 5 },
      { x: 6, y: 4 },
      { x: 6, y: 3 },
      { x: 5, y: 3 },
    ],
    'logic_wire',
    'refined_metal',
    doc.width,
    doc.height,
    false,
  );

  return doc;
}

/**
 * Preset 5: Classic Single-Electrolyzer Hydra (高压制氧 · 双液卡气 + 左氧右氢气体预览)
 */
function buildSpomHydraPreset(): BlueprintDocument {
  const doc: BlueprintDocument = {
    id: 'preset-spom-hydra',
    name: '高压制氧（单电解 Hydra 双液）',
    description: '经典 5×4 内腔单电解高压制氧：左双氧泵 + 右氢泵 + 底层双液卡气防超压（已填充左氧右氢气体预览，切至「气液」视图最直观）。启动前须先引导左氧右氢双气，气压传感器仅控氢气泵（>500g）。',
    width: 12,
    height: 10,
    linkedModuleId: null,
    liquidLockEnclosesRoom: true,
    buildings: [],
    backwalls: {},
    liquids: {},
    gases: {
      // Left Oxygen chamber
      '4,3': { materialId: 'oxygen', massKg: 2.0 },
      '5,3': { materialId: 'oxygen', massKg: 2.0 },
      '4,4': { materialId: 'oxygen', massKg: 2.0 },
      '5,4': { materialId: 'oxygen', massKg: 2.0 },
      '4,5': { materialId: 'oxygen', massKg: 2.0 },
      '5,5': { materialId: 'oxygen', massKg: 2.0 },
      // Right Hydrogen chamber + top-left hydrogen tile above electrolyzer
      '6,5': { materialId: 'hydrogen', massKg: 1.8 },
      '7,3': { materialId: 'hydrogen', massKg: 2.0 },
      '8,3': { materialId: 'hydrogen', massKg: 2.0 },
      '7,4': { materialId: 'hydrogen', massKg: 2.0 },
      '8,4': { materialId: 'hydrogen', massKg: 2.0 },
      '7,5': { materialId: 'hydrogen', massKg: 2.0 },
      '8,5': { materialId: 'hydrogen', massKg: 2.0 },
    },
    conduits: createEmptyConduits(),
    roomCritterPrefs: {},
    updatedAt: Date.now(),
  };

  // Outer insulated shell: x=3..9, y=2..7 -> 5×4 interior x=4..8, y=3..6
  addTileRect(doc.buildings, 'insulated_tile', 3, 2, 9, 7, true, 'igneous_rock');
  // Top-center pinch wall separating O2 left & H2 right
  doc.buildings.push(
    { uid: 'pinch-1', defId: 'insulated_tile', x: 6, y: 3, rotation: 0 },
    { uid: 'pinch-2', defId: 'insulated_tile', x: 6, y: 4, rotation: 0 },
    // Left dual O2 pumps
    { uid: 'gp-o2-top', defId: 'gas_pump', catalogBuildingId: 'gas_pump', x: 4, y: 3, rotation: 0 },
    { uid: 'gp-o2-bot', defId: 'gas_pump', catalogBuildingId: 'gas_pump', x: 4, y: 5, rotation: 0 },
    // Right H2 pump + atmo sensor
    { uid: 'gp-h2', defId: 'gas_pump', catalogBuildingId: 'gas_pump', x: 7, y: 3, rotation: 0 },
    {
      uid: 'atmo-h2',
      defId: 'atmo_sensor',
      x: 8,
      y: 5,
      rotation: 0,
      note: '> 500g（只控制氢气泵；启动前须引导左氧右氢双气）',
    },
    // Center-bottom submerged electrolyzer
    { uid: 'el-1', defId: 'electrolyzer', catalogBuildingId: 'electrolyzer', x: 6, y: 5, rotation: 0 },
  );

  // Dual visible liquid seal layer across floor y=6 (plus 2-tile-high peak indicator on salt water/water)
  doc.liquids[cellKey(4, 6)] = { materialId: 'water', massKg: 100, fillLevel: 'half' };
  doc.liquids[cellKey(5, 6)] = { materialId: 'water', massKg: 100, fillLevel: 'full' };
  doc.liquids[cellKey(6, 6)] = { materialId: 'salt_water', massKg: 100, fillLevel: 'full' };
  doc.liquids[cellKey(7, 6)] = { materialId: 'salt_water', massKg: 100, fillLevel: 'full' };
  doc.liquids[cellKey(8, 6)] = { materialId: 'salt_water', massKg: 100, fillLevel: 'half' };
  // Second-tier liquid cap cells matching screenshot's 2-tile-high liquid mound
  doc.liquids[cellKey(5, 5)] = { materialId: 'salt_water', massKg: 50, fillLevel: 'drop' };
  doc.liquids[cellKey(7, 5)] = { materialId: 'water', massKg: 50, fillLevel: 'drop' };

  // Water supply from left into electrolyzer liquid_in (6,6)
  doc.conduits.liquid = applyConduitPath(
    doc.conduits.liquid,
    computeOrthogonalPath(1, 6, 6, 6),
    'insulated_liquid_pipe',
    'igneous_rock',
    doc.width,
    doc.height,
    false,
  );

  // O2 gas output: merge (5,3) & (5,5) at (5,4) and exit left
  doc.conduits.gas = applyConduitPath(
    doc.conduits.gas,
    [
      { x: 5, y: 3 },
      { x: 5, y: 4 },
      { x: 5, y: 5 },
    ],
    'gas_pipe',
    'igneous_rock',
    doc.width,
    doc.height,
    false,
  );
  doc.conduits.gas = applyConduitPath(
    doc.conduits.gas,
    computeOrthogonalPath(4, 4, 1, 4),
    'gas_pipe',
    'igneous_rock',
    doc.width,
    doc.height,
    false,
  );
  doc.conduits.gas = connectConduitEdge(doc.conduits.gas, 5, 4, 4, 4);

  // H2 gas output: straight up out top right (8,3) -> (8,1)
  doc.conduits.gas = applyConduitPath(
    doc.conduits.gas,
    computeOrthogonalPath(8, 3, 8, 1, false),
    'insulated_gas_pipe',
    'igneous_rock',
    doc.width,
    doc.height,
    false,
  );

  // Automation: atmo sensor (8,5) -> ONLY H2 pump logic_in (7,3)
  doc.conduits.automation = applyConduitPath(
    doc.conduits.automation,
    computeOrthogonalPath(8, 5, 7, 3, false),
    'logic_wire',
    'refined_metal',
    doc.width,
    doc.height,
    false,
  );

  // Power (2kW wire linking all 3 pumps & electrolyzer)
  doc.conduits.power = applyConduitPath(
    doc.conduits.power,
    computeOrthogonalPath(4, 3, 4, 5, false),
    'wire_2kw',
    'refined_metal',
    doc.width,
    doc.height,
    false,
  );
  doc.conduits.power = applyConduitPath(
    doc.conduits.power,
    computeOrthogonalPath(4, 3, 7, 3),
    'wire_2kw',
    'refined_metal',
    doc.width,
    doc.height,
    false,
  );
  doc.conduits.power = applyConduitPath(
    doc.conduits.power,
    computeOrthogonalPath(7, 3, 7, 6, false),
    'wire_2kw',
    'refined_metal',
    doc.width,
    doc.height,
    false,
  );

  return doc;
}

/**
 * Preset 6: 10 Lura Plants + 4 Mimika Buds Farming Module (普通土培砖 · 露饵花 + 拟芽种植)
 */
function buildLuraMimikaFarmPreset(): BlueprintDocument {
  const doc: BlueprintDocument = {
    id: 'preset-lura-mimika-farm',
    name: '露饵花 + 拟芽种植模块（土培砖）',
    description: '10 株倒挂普通土培砖露饵花（无需水管灌溉）+ 4 株拟芽协同种植，配清扫器、装载器、存储箱与左侧液封水门，附真实植物与蚋虱预览。',
    width: 22,
    height: 9,
    linkedModuleId: null,
    liquidLockEnclosesRoom: true,
    buildings: [],
    backwalls: {},
    liquids: {},
    conduits: createEmptyConduits(),
    plants: [
      ...Array.from({ length: 10 }, (_, i) => ({
        uid: `lura-${i + 1}`,
        plantId: 'plant_lura',
        x: 3 + i,
        y: 3,
        hanging: true,
      })),
      ...Array.from({ length: 4 }, (_, i) => ({
        uid: `mimika-${i + 1}`,
        plantId: 'plant_mimika_bud',
        x: 16 + i,
        y: 5,
      })),
    ],
    critters: [{ uid: 'gnit-1', critterId: 'gnit', x: 8, y: 4 }],
    roomCritterPrefs: {},
    updatedAt: Date.now(),
  };

  // Outer insulated shell: x=2..20, y=1..6
  addTileRect(doc.buildings, 'insulated_tile', 2, 1, 20, 6, true, 'igneous_rock');
  // Carve left liquid lock entrance
  removeBuildingAt(doc.buildings, 2, 3);
  removeBuildingAt(doc.buildings, 2, 4);
  doc.liquids[cellKey(2, 3)] = { materialId: 'water', massKg: 300, fillLevel: 'full' };
  doc.liquids[cellKey(2, 4)] = { materialId: 'water', massKg: 300, fillLevel: 'full' };

  // 10 hanging NORMAL farm tiles (土培砖, rotated 180°, NO hydroponic pipe needed!) for Lura Plants
  for (let x = 3; x <= 12; x++) {
    doc.buildings.push({
      uid: `farm-top-${x}`,
      defId: 'farm_tile',
      x,
      y: 2,
      rotation: 180,
    });
  }
  // 4 normal farm tiles on floor for Mimika Buds
  for (let x = 16; x <= 19; x++) {
    removeBuildingAt(doc.buildings, x, 6);
    doc.buildings.push({
      uid: `farm-${x}`,
      defId: 'farm_tile',
      x,
      y: 6,
      rotation: 0,
    });
  }

  doc.buildings.push(
    { uid: 'sweeper-l', defId: 'auto_sweeper', catalogBuildingId: 'auto_sweeper', x: 5, y: 5, rotation: 0 },
    { uid: 'loader-1', defId: 'conveyor_loader', catalogBuildingId: 'conveyor_loader', x: 10, y: 5, rotation: 90 },
    { uid: 'bin-1', defId: 'storage_bin', x: 14, y: 4, rotation: 0 },
    { uid: 'sweeper-r', defId: 'auto_sweeper', catalogBuildingId: 'auto_sweeper', x: 16, y: 2, rotation: 90 },
  );

  // Power linking both sweepers + loader
  doc.conduits.power = applyConduitPath(
    doc.conduits.power,
    computeOrthogonalPath(6, 5, 16, 5),
    'wire_2kw',
    'refined_metal',
    doc.width,
    doc.height,
    false,
  );
  doc.conduits.power = applyConduitPath(
    doc.conduits.power,
    computeOrthogonalPath(16, 5, 16, 3, false),
    'wire_2kw',
    'refined_metal',
    doc.width,
    doc.height,
    false,
  );
  // Conveyor rail exporting amber/pollen from loader
  doc.conduits.conveyor = applyConduitPath(
    doc.conduits.conveyor,
    computeOrthogonalPath(10, 5, 14, 5),
    'conveyor_rail',
    'copper_ore',
    doc.width,
    doc.height,
    false,
  );

  return doc;
}

/**
 * Preset 7: Compact 60-Tile Hatch Stable (哈奇养殖模块 · 无咸乳器 · 严格对齐参考图)
 * Matches reference screenshots column-by-column WITHOUT Brackene/咸乳器:
 * left pneumatic door -> vertical egg loader + storage bin -> grooming station -> critter feeder
 * -> 2 ceiling horizontal loaders (石壳蛋 / 可食物、蛋壳) + 2 auto-sweepers
 * -> 2 mechanized airlocks over 2-tile mesh/oil pit + 2 chutes + 2 critter sensors (<5 / >5)
 * -> 2 buffer gates (5s) -> critter drop-off!
 */
function buildHatchNoMilkPreset(): BlueprintDocument {
  const doc: BlueprintDocument = {
    id: 'preset-hatch-no-milk',
    name: '哈奇养殖模块（60格 · 无咸乳器）',
    description: '对照参考图精简版 60 格哈奇畜舍（已移除咸乳器与咸乳管线）：左侧竖装蛋器+存储箱、照料站、喂食器、顶排双横装分蛋器（石壳蛋 / 可食物·蛋壳）、双机械气闸+两层原油演化池、双小动物传感器+5s 缓冲门，附 5 只哈奇预览。',
    width: 21,
    height: 11,
    linkedModuleId: null,
    liquidLockEnclosesRoom: true,
    buildings: [],
    backwalls: {},
    liquids: {},
    conduits: createEmptyConduits(),
    plants: [],
    critters: [
      { uid: 'h-1', critterId: 'hatch', x: 4, y: 6 },
      { uid: 'h-2', critterId: 'hatch', x: 7, y: 6, flippedX: true },
      { uid: 'h-3', critterId: 'hatch', x: 14, y: 6 },
      { uid: 'h-4', critterId: 'hatch', x: 15, y: 6, flippedX: true },
      { uid: 'h-5', critterId: 'hatch', x: 16, y: 6 },
    ],
    roomCritterPrefs: { '3,3': 'hatch' },
    updatedAt: Date.now(),
  };

  // Outer shell: x=2..18, y=2..7 -> interior x=3..17 (15 wide) × y=3..6 (4 tall) = 60 tiles gross!
  addTileRect(doc.buildings, 'tile', 2, 2, 18, 7, true, 'igneous_rock');
  // Entrance pneumatic door on left wall (x=2, y=5..6)
  removeBuildingAt(doc.buildings, 2, 5);
  removeBuildingAt(doc.buildings, 2, 6);
  // Mesh tiles directly underneath 2-tile crude oil drowning pit (x=10..11, y=7)
  removeBuildingAt(doc.buildings, 10, 7);
  removeBuildingAt(doc.buildings, 11, 7);
  doc.buildings.push(
    { uid: 'door-in', defId: 'pneumatic_door', x: 2, y: 5, rotation: 0 },
    { uid: 'mesh-1', defId: 'mesh_tile', x: 10, y: 7, rotation: 0 },
    { uid: 'mesh-2', defId: 'mesh_tile', x: 11, y: 7, rotation: 0 },
    // Left column (x=3): vertical conveyor loader (除石壳蛋) above storage bin
    { uid: 'loader-egg-other', defId: 'conveyor_loader', catalogBuildingId: 'conveyor_loader', x: 3, y: 3, rotation: 0, note: '小动物蛋（除石壳蛋）' },
    { uid: 'bin-1', defId: 'storage_bin', x: 3, y: 5, rotation: 0 },
    // Grooming station (x=4..5, y=4..6) + Critter feeder (x=6, y=5..6) — NO Brackene milk feeder!
    { uid: 'groom-1', defId: 'grooming_station', x: 4, y: 4, rotation: 0 },
    { uid: 'feeder-1', defId: 'critter_feeder', x: 6, y: 5, rotation: 0 },
    // Ceiling row (y=3): sweeper #1, horizontal loader (石壳蛋), horizontal loader (可食物、蛋壳), sweeper #2
    { uid: 'sw-1', defId: 'auto_sweeper', catalogBuildingId: 'auto_sweeper', x: 4, y: 3, rotation: 0 },
    { uid: 'loader-stone', defId: 'conveyor_loader', catalogBuildingId: 'conveyor_loader', x: 7, y: 3, rotation: 90, note: '石壳蛋' },
    { uid: 'loader-food', defId: 'conveyor_loader', catalogBuildingId: 'conveyor_loader', x: 9, y: 3, rotation: 90, note: '可食物、蛋壳' },
    { uid: 'sw-2', defId: 'auto_sweeper', catalogBuildingId: 'auto_sweeper', x: 11, y: 3, rotation: 0 },
    // Dual egg drowning pit airlocks + chutes above + flanking critter sensors + 5s buffer gates below
    { uid: 'chute-pit-l', defId: 'conveyor_chute', catalogBuildingId: 'conveyor_chute', x: 10, y: 4, rotation: 0 },
    { uid: 'chute-pit-r', defId: 'conveyor_chute', catalogBuildingId: 'conveyor_chute', x: 11, y: 4, rotation: 0 },
    { uid: 'gate-l', defId: 'mechanized_airlock', x: 10, y: 5, rotation: 0 },
    { uid: 'gate-r', defId: 'mechanized_airlock', x: 11, y: 5, rotation: 0 },
    { uid: 'cs-low', defId: 'critter_sensor', x: 9, y: 6, rotation: 0, note: '< 5 只（仅计小动物，低于补蛋）' },
    { uid: 'cs-high', defId: 'critter_sensor', x: 12, y: 6, rotation: 0, note: '> 5 只（仅计小动物，超限演化）' },
    { uid: 'buf-l', defId: 'buffer_gate', x: 8, y: 8, rotation: 0, note: '5s' },
    { uid: 'buf-r', defId: 'buffer_gate', x: 12, y: 8, rotation: 0, note: '5s' },
    // Right-side critter drop-off (x=13, y=4..6)
    { uid: 'drop-1', defId: 'critter_drop_off', x: 13, y: 4, rotation: 0 },
  );

  // Two-layer crude oil pool inside the 2-tile drowning pit
  doc.liquids[cellKey(10, 6)] = { materialId: 'crude_oil', massKg: 350, fillLevel: 'full' };
  doc.liquids[cellKey(11, 6)] = { materialId: 'crude_oil', massKg: 350, fillLevel: 'full' };

  // Power (2kW wire linking all 3 loaders, 2 sweepers, and 2 airlocks)
  doc.conduits.power = applyConduitPath(
    doc.conduits.power,
    computeOrthogonalPath(3, 3, 12, 3),
    'wire_2kw',
    'refined_metal',
    doc.width,
    doc.height,
    false,
  );
  doc.conduits.power = applyConduitPath(
    doc.conduits.power,
    computeOrthogonalPath(10, 3, 10, 6, false),
    'wire_2kw',
    'refined_metal',
    doc.width,
    doc.height,
    false,
  );
  doc.conduits.power = connectConduitEdge(doc.conduits.power, 10, 6, 11, 6);

  // Conveyor rails:
  // 1) Left vertical loader (3,4) -> right along y=4 -> both drowning chutes (10,4) & (11,4)
  doc.conduits.conveyor = applyConduitPath(
    doc.conduits.conveyor,
    computeOrthogonalPath(3, 4, 11, 4),
    'conveyor_rail',
    'copper_ore',
    doc.width,
    doc.height,
    false,
  );
  // 2) Ceiling horizontal loader #2 (石壳蛋, output (7,3)) -> exits left along y=2
  doc.conduits.conveyor = applyConduitPath(
    doc.conduits.conveyor,
    computeOrthogonalPath(7, 3, 2, 2, false),
    'conveyor_rail',
    'copper_ore',
    doc.width,
    doc.height,
    false,
  );
  // 3) Ceiling horizontal loader #3 (可食物、蛋壳, output (9,3)) -> exits right along y=2
  doc.conduits.conveyor = applyConduitPath(
    doc.conduits.conveyor,
    computeOrthogonalPath(9, 3, 16, 2, false),
    'conveyor_rail',
    'copper_ore',
    doc.width,
    doc.height,
    false,
  );

  // Automation: critter sensors -> 5s buffer gates -> mechanized airlocks
  doc.conduits.automation = applyConduitPath(
    doc.conduits.automation,
    computeOrthogonalPath(9, 6, 8, 8, false),
    'logic_wire',
    'refined_metal',
    doc.width,
    doc.height,
    false,
  );
  doc.conduits.automation = applyConduitPath(
    doc.conduits.automation,
    [
      { x: 9, y: 8 },
      { x: 9, y: 7 },
      { x: 10, y: 7 },
      { x: 10, y: 6 },
    ],
    'logic_wire',
    'refined_metal',
    doc.width,
    doc.height,
    false,
  );
  doc.conduits.automation = applyConduitPath(
    doc.conduits.automation,
    computeOrthogonalPath(12, 6, 12, 8, false),
    'logic_wire',
    'refined_metal',
    doc.width,
    doc.height,
    false,
  );
  doc.conduits.automation = applyConduitPath(
    doc.conduits.automation,
    [
      { x: 13, y: 8 },
      { x: 13, y: 7 },
      { x: 12, y: 7 },
      { x: 11, y: 7 },
      { x: 11, y: 6 },
    ],
    'logic_wire',
    'refined_metal',
    doc.width,
    doc.height,
    false,
  );

  return doc;
}

export const BLUEPRINT_PRESETS: BlueprintPresetMeta[] = [
  {
    id: 'preset-atst-4kw-pool',
    name: '液冷蒸汽机（2×5 蒸汽室）& 帕库液池',
    subtitle: '2×5 紧凑蒸汽室 · 标准管桥旁路 · 4kW 支路',
    build: buildAtStPacuPreset,
  },
  {
    id: 'preset-spom-mech-filter',
    name: '普通制氧（4×4 机械过滤）',
    subtitle: '0.1g 氢气调节阀 · 双气泵分离 · 气压保护',
    build: buildSpomMechFilterPreset,
  },
  {
    id: 'preset-spom-hydra',
    name: '高压制氧（单电解 Hydra 双液）',
    subtitle: '双液卡气 + 左氧右氢 · 气液视图 · >500g 控氢',
    build: buildSpomHydraPreset,
  },
  {
    id: 'preset-lura-mimika-farm',
    name: '露饵花 + 拟芽种植模块（土培砖）',
    subtitle: '10 土培露饵花 · 4 拟芽 · 植物与蚋虱预览',
    build: buildLuraMimikaFarmPreset,
  },
];

export function createDefaultInitialBlueprints(): BlueprintDocument[] {
  return [buildAtStPacuPreset()];
}
