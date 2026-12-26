import type { BlueprintBuildingDef, BlueprintPortDef } from '../types/blueprint';

/**
 * Decomp-verified port patches derived from:
 *   - scratch/decomp_latest/BuildingDef.cs (`AddLogicPowerPort = true` default)
 *   - scratch/decomp_latest/BuildingLoader.cs:271 (`RequiresPowerInput && AddLogicPowerPort`)
 *   - scratch/decomp_latest/GeneratedBuildings.cs:87 (`CellOffset(0, 0)` logic_in)
 *   - scratch/decomp_latest/*Config.cs & scratch/ir_decomp/**\/*Config.cs
 */

/**
 * Buildings that require power and do NOT disable `AddLogicPowerPort` in C# decomp
 * (excluding buildings that explicitly set `AddLogicPowerPort = false` such as
 * Refrigerator, MiniFridge, StorageLockerSmart, CometDetector, LonelyMinionHouse,
 * and IR fridges/pods). Each receives `logic_in` at ONI `CellOffset(0, 0)`.
 */
const ADD_LOGIC_POWER_PORT_IDS = new Set<string>([
  // Aquatic
  'aquatic_shearing_station',
  'glass_ceiling_light',
  'ovolene_processor',
  // Base
  'advanced_doctor_station',
  'arcade_machine',
  'astronaut_training_center',
  'ceiling_light',
  'clothing_alteration_station',
  'deodorizer',
  'desalinator',
  'espresso_machine',
  'ethanol_distiller',
  'exosuit_forge',
  'floor_lamp',
  'gas_filter',
  'geotuner',
  'glass_forge',
  'hot_tub',
  'ice_maker',
  'incubator',
  'juicer',
  'liquid_filter',
  'massage_table',
  'mechanical_surfboard',
  'metal_refinery',
  'microbe_musher',
  'missile_fabricator',
  'missile_launcher',
  'mission_control_base',
  'molecular_forge',
  'oil_refinery',
  'phonobox',
  'power_transformer',
  'power_transformer_small',
  'rehydrator',
  'research_station',
  'reset_skills_station',
  'rock_crusher',
  'sauna',
  'shearing_station',
  'soda_fountain',
  'solid_filter',
  'sun_lamp',
  'super_computer',
  'sweepy_dock',
  'telescope',
  'textile_loom',
  'vertical_wind_tunnel',
  'virtual_planetarium',
  // Bionic
  'advanced_crafting_table',
  'crafting_table',
  'lubrication_station',
  'remote_work_terminal',
  'remote_worker_dock',
  // Frosty
  'mercury_ceiling_light',
  // Spaced Out!
  'artifact_analysis_station',
  'cluster_telescope',
  'cluster_telescope_enclosed',
  'diamond_press',
  'dlc1_cosmic_research_center',
  'landing_beacon',
  'materials_study_terminal',
  'mission_control_cluster',
  'orbital_research_center',
  'radbolt_generator',
  'radiation_lamp',
  'rail_gun_payload_opener',
  'rocket_interior_gas_output',
  'rocket_interior_liquid_output',
  'rocket_interior_solid_output',
  'sludge_press',
  'telephone',
  // Industrial Revolution (default AddLogicPowerPort = true)
  'ir_air_separator_o2',
  'ir_auto_cement_mixer',
  'ir_auto_logic_alert_light',
  'ir_auto_logistic_filter',
  'ir_auto_metallurgy_basic_oil_refinery',
  'ir_ball_crusher_mill',
  'ir_biodiesel_refinery',
  'ir_chemical_mixer',
  'ir_crude_oil_refinery_staged',
  'ir_drillbit_forge',
  'ir_nitric_acid',
  'ir_raw_gas_refinery_raw',
  'ir_raw_gas_refinery_staged',
  'ir_sulfuric_acid',
]);

/**
 * Explicit decomp-verified ports missing from legacy static definitions.
 * Coordinates are in Web grid space (top-left origin: dx = ox + xOff, dy = h - 1 - oy).
 */
const EXPLICIT_DECOMP_PORT_PATCHES: Record<string, BlueprintPortDef[]> = {
  // Vanilla / Base
  apothecary: [{ dx: 0, dy: 2, kind: 'logic_in', label: '自动化控制' }],
  logic_memory: [
    { dx: 0, dy: 1, kind: 'logic_in', label: '置位信号(S)' },
    { dx: 0, dy: 0, kind: 'logic_out', label: '输出信号(Q)' },
  ],

  // Industrial Revolution
  ir_abwr_reactor: [{ dx: 3, dy: 10, kind: 'power_in', label: '电力输入' }],
  ir_adv_metal_refinery: [{ dx: 0, dy: 3, kind: 'liquid_in', label: '冷却液进' }],
  ir_arc_furnace: [
    { dx: 1, dy: 1, kind: 'liquid_in', label: '冷却液进' },
    { dx: 1, dy: 2, kind: 'liquid_out', label: '冷却液出' },
  ],
  ir_ammonia_compressor: [
    { dx: 1, dy: 2, kind: 'logic_in', label: '自动化控制' },
    { dx: 2, dy: 2, kind: 'logic_out', label: '液位信号' },
  ],
  ir_co2_compressor: [
    { dx: 1, dy: 2, kind: 'logic_in', label: '自动化控制' },
    { dx: 2, dy: 2, kind: 'logic_out', label: '液位信号' },
  ],
  ir_auger_drill: [{ dx: 3, dy: 3, kind: 'logic_out', label: '运行信号' }],
  ir_laser_drill: [
    { dx: 3, dy: 3, kind: 'conveyor_out', label: '矿物轨出' },
    { dx: 11, dy: 5, kind: 'logic_out', label: '运行信号' },
  ],
  ir_voloxidation: [{ dx: 4, dy: 1, kind: 'logic_out', label: '辐射阈值信号' }],
  ir_cryo_freezer: [
    { dx: 0, dy: 1, kind: 'conveyor_in', label: '固轨进料' },
    { dx: 0, dy: 1, kind: 'logic_out', label: '节能信号' },
  ],
  ir_industrial_fridge: [
    { dx: 0, dy: 0, kind: 'conveyor_in', label: '固轨进料' },
    { dx: 0, dy: 0, kind: 'logic_out', label: '节能信号' },
  ],
  ir_thermal_storage_cabinet: [
    { dx: 0, dy: 1, kind: 'conveyor_in', label: '固轨进料' },
    { dx: 0, dy: 0, kind: 'logic_out', label: '状态信号' },
    { dx: 0, dy: 1, kind: 'logic_out', label: '节能信号' },
  ],
  ir_auto_aio_facility_door: [{ dx: 0, dy: 1, kind: 'logic_in', label: '开关门信号' }],
  ir_auto_aio_wooden_door: [{ dx: 0, dy: 1, kind: 'logic_in', label: '开关门信号' }],
  ir_auto_glass_door_complex: [{ dx: 0, dy: 1, kind: 'logic_in', label: '开关门信号' }],
  ir_auto_glass_door_simple: [{ dx: 0, dy: 1, kind: 'logic_in', label: '开关门信号' }],
  ir_auto_aio_fridge_large: [{ dx: 0, dy: 1, kind: 'logic_out', label: '容量信号' }],
  ir_auto_fridge_pod: [{ dx: 0, dy: 0, kind: 'logic_out', label: '容量信号' }],
  ir_auto_simple_fridge: [{ dx: 0, dy: 0, kind: 'logic_out', label: '容量信号' }],
  ir_auto_space_box: [{ dx: 0, dy: 0, kind: 'logic_out', label: '容量信号' }],
  ir_auto_wall_gas_tank: [{ dx: 1, dy: 0, kind: 'logic_out', label: '储气信号' }],
  ir_auto_wall_liquid_tank: [{ dx: 1, dy: 0, kind: 'logic_out', label: '储液信号' }],
  ir_auto_chemical_aio_chlorine_pump: [{ dx: 0, dy: 0, kind: 'logic_in', label: '自动化控制' }],
  ir_auto_chemical_electric_boiler: [{ dx: 0, dy: 2, kind: 'logic_in', label: '自动化控制' }],
  ir_auto_chemical_coal_boiler: [
    { dx: 0, dy: 3, kind: 'logic_in', label: '自动化控制' },
    { dx: 2, dy: 3, kind: 'logic_out', label: '运行信号' },
  ],
  ir_auto_chemical_gas_boiler: [
    { dx: 0, dy: 3, kind: 'logic_in', label: '自动化控制' },
    { dx: 2, dy: 3, kind: 'logic_out', label: '运行信号' },
  ],
  ir_auto_chemical_liquid_boiler: [
    { dx: 0, dy: 3, kind: 'logic_in', label: '自动化控制' },
    { dx: 2, dy: 3, kind: 'logic_out', label: '运行信号' },
  ],
  ir_auto_chemical_wooden_boiler: [
    { dx: 0, dy: 3, kind: 'logic_in', label: '自动化控制' },
    { dx: 2, dy: 3, kind: 'logic_out', label: '运行信号' },
  ],
  ir_auto_hpa_rail_merger: [{ dx: 1, dy: 0, kind: 'logic_in', label: '自动化控制' }],
  ir_filtered_gas_pump: [{ dx: 0, dy: 0, kind: 'logic_in', label: '自动化控制' }],
  ir_hp_gas_vent: [{ dx: 0, dy: 0, kind: 'logic_in', label: '自动化控制' }],
  ir_hp_liquid_vent: [{ dx: 0, dy: 0, kind: 'logic_in', label: '自动化控制' }],
  ir_hpa_transfer_arm: [{ dx: 1, dy: 0, kind: 'logic_in', label: '自动化控制' }],
  ir_logistic_loader: [{ dx: 0, dy: 0, kind: 'logic_in', label: '自动化控制' }],
  ir_logistic_vent: [{ dx: 0, dy: 0, kind: 'logic_in', label: '自动化控制' }],
};

function appendMissingPorts(base: BlueprintPortDef[], additions: BlueprintPortDef[]): BlueprintPortDef[] {
  let out: BlueprintPortDef[] | null = null;
  for (const p of additions) {
    const exists = (out ?? base).some((e) => e.dx === p.dx && e.dy === p.dy && e.kind === p.kind);
    if (!exists) {
      if (!out) out = [...base];
      out.push(p);
    }
  }
  return out ?? base;
}

export function applyDecompMissingPorts(def: BlueprintBuildingDef): BlueprintBuildingDef {
  let ports = def.ports;
  const explicit = EXPLICIT_DECOMP_PORT_PATCHES[def.id];
  if (explicit) {
    ports = appendMissingPorts(ports, explicit);
  }
  if (ADD_LOGIC_POWER_PORT_IDS.has(def.id) && !ports.some((p) => p.kind === 'logic_in')) {
    const xOff = def.width % 2 === 1 ? Math.floor(def.width / 2) : Math.floor((def.width - 1) / 2);
    const dy = Math.max(0, def.height - 1);
    ports = appendMissingPorts(ports, [{ dx: xOff, dy, kind: 'logic_in', label: '自动化控制' }]);
  }
  return ports === def.ports ? def : { ...def, ports };
}
