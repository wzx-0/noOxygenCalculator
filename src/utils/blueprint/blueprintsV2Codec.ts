import { getActiveMaterialMap } from '../../data/activeCatalog';
import {
  resolveBuildingConstruction,
  resolveConduitConstruction,
  resolveEffectiveSlotMaterialId,
} from '../../data/blueprintConstruction';
import {
  type BlueprintBackwallCell,
  type BlueprintBuildingDef,
  type BlueprintBuildingInstance,
  type BlueprintDocument,
  type BlueprintNoteColor,
  type BlueprintNoteInstance,
  type BlueprintNoteSymbol,
  type BlueprintRotation,
  type ConduitLayerType,
  type ConduitVariantId,
  DIR_E,
  DIR_N,
  DIR_S,
  DIR_W,
  type LiquidFillLevel,
} from '../../types/blueprint';
import type { DlcId } from '../../types/oni';
import { formatAutomationSettingNote, parseAutomationSetting } from './automationSettings';
import { BLUEPRINT_MAX_HEIGHT, BLUEPRINT_MAX_WIDTH, cellKey, getEffectiveDimensions, parseCellKey } from './geometry';
import {
  buildSingleEntityReceptacleValue,
  getPlanterSpec,
  getSeedEntryBySeedId,
  resolveEffectivePlanterSeed,
} from './plantRegistry';
import {
  hasAutomatableComponent,
  isTreeFilterableBuilding,
  parseTreeFilterableTags,
  serializeTreeFilterableTags,
  supportsSweepOnlyToggle,
} from './storageFilterCatalog';
import {
  elementNameZhToMaterialId,
  elementTagToMaterialId,
  getDefaultElementTempC,
  materialIdToSimHash,
  materialIdToSimName,
  simHashToMaterialId,
  simHashToSimName,
} from './oniSimHash';
import { createEmptyConduits } from './shareCode';

const ALL_DLCS: DlcId[] = ['base', 'spaced_out', 'frosty', 'bionic', 'prehistoric', 'aquatic'];

// ===== BlueprintsV2 JSON Schema Types =====

export interface BlueprintsV2BuildingEntry {
  offset?: { x?: number; y?: number };
  buildingdef: string;
  selected_elements?: number[];
  orientation?: number;
  flags?: number;
  buildingData?: Array<{ Key: string; Value: Record<string, unknown> }>;
  tempDisabled?: boolean;
}

export interface BlueprintsV2NoteEntry {
  x: number;
  y: number;
  type: 0 | 1; // 0=Text, 1=Element
  // Text note fields
  title?: string;
  text?: string;
  tinthex?: string;
  symbol?: string;
  // Element note fields
  id?: number; // SimHash
  mass?: number; // kg
  temp?: number; // Kelvin
}

export interface BlueprintsV2Json {
  blueprintVersion?: number;
  friendlyname?: string;
  userdesc?: string;
  icon?: string;
  icontint?: string;
  buildings?: BlueprintsV2BuildingEntry[];
  digcommands?: Array<{ x: number; y: number }>;
  worldNotes?: BlueprintsV2NoteEntry[];
  planningtoolmod_shapecollection?: Array<{ x: number; y: number; shape: number; color: number }>;
  metadata?: Record<string, string>;
}

export interface BlueprintsV2ImportOptions {
  /** Default false per user preference: skip unknown/3rd-party Mod buildings and list them in report */
  preserveModBuildings?: boolean;
  /** Optional subfolder name (e.g. from directory sync) */
  folder?: string;
  /** Fallback name if JSON lacks friendlyname */
  fallbackName?: string;
  /** Margin padding around imported content (default 2 tiles) */
  padding?: number;
}

export interface BlueprintsV2ImportReport {
  friendlyName: string;
  version: number;
  matchedBuildings: number;
  matchedConduits: number;
  matchedBackwalls: number;
  appliedSettingsCount: number;
  importedTextNotes: number;
  importedElementNotes: number;
  importedDigCommands: number;
  preservedModBuildings: Array<{ prefabId: string; count: number }>;
  skippedModBuildings: Array<{ prefabId: string; count: number }>;
  width: number;
  height: number;
  warnings: string[];
}

export interface BlueprintsV2ExportOptions {
  includeBuildings?: boolean;
  includeTiles?: boolean;
  includeBackwalls?: boolean;
  includeConduits?: Record<ConduitLayerType, boolean>;
  includeBuildingSettings?: boolean;
  /** Default true per user preference: export Web liquid/gas cells as BlueprintsV2 ElementNotes */
  includeElementNotes?: boolean;
  /** Default true: export Web text notes as BlueprintsV2 TextNotes */
  includeTextNotes?: boolean;
  /** Default true: emit a locating TextNote at each natural geyser's spout when skipping the unbuildable POI */
  includeGeyserNotes?: boolean;
  /** Optional: auto-generate digcommands for blank/gas/liquid cells inside blueprint bounds */
  generateDigCommands?: boolean;
  /** Preserve imported modDigCells (default true) */
  includeImportedDigCommands?: boolean;
  /** Preserve imported modPrefabId placeholder buildings (default true) */
  preserveModBuildings?: boolean;
  /** Optional override friendly name */
  friendlyName?: string;
}

// ===== Conduit & Backwall Prefab Mappings =====

const CONDUIT_PREFAB_TO_WEB: Record<string, { layer: ConduitLayerType; variant: ConduitVariantId }> = {
  LiquidConduit: { layer: 'liquid', variant: 'liquid_pipe' },
  InsulatedLiquidConduit: { layer: 'liquid', variant: 'insulated_liquid_pipe' },
  LiquidConduitRadiant: { layer: 'liquid', variant: 'radiant_liquid_pipe' },
  GasConduit: { layer: 'gas', variant: 'gas_pipe' },
  InsulatedGasConduit: { layer: 'gas', variant: 'insulated_gas_pipe' },
  GasConduitRadiant: { layer: 'gas', variant: 'radiant_gas_pipe' },
  Wire: { layer: 'power', variant: 'wire_1kw' },
  WireRefined: { layer: 'power', variant: 'wire_2kw' },
  WireRefinedInsulated: { layer: 'power', variant: 'wire_4kw_insulated' },
  HighWattageWire: { layer: 'power', variant: 'heavi_20kw' },
  WireRefinedHighWattage: { layer: 'power', variant: 'heavi_50kw' },
  LogicWire: { layer: 'automation', variant: 'logic_wire' },
  LogicRibbon: { layer: 'automation', variant: 'logic_ribbon' },
  SolidConduit: { layer: 'conveyor', variant: 'conveyor_rail' },
  LogisticRail: { layer: 'conveyor', variant: 'logistic_rail' },
  HPA_SolidRail: { layer: 'conveyor', variant: 'hpa_solid_rail' },
  HPA_SolidRail_Insulated: { layer: 'conveyor', variant: 'hpa_solid_rail_insulated' },
  HighPressureGasConduit: { layer: 'gas', variant: 'hp_gas_pipe' },
  HighPressureGasConduitRadiant: { layer: 'gas', variant: 'hp_radiant_gas_pipe' },
  HighPressureLiquidConduit: { layer: 'liquid', variant: 'hp_liquid_pipe' },
  HighPressureLiquidConduitRadiant: { layer: 'liquid', variant: 'hp_radiant_liquid_pipe' },
};

const KNOWN_IR_BLUEPRINT_PREFABS = new Set([
  'InsulationCompositionTile',
  'SpacerWindowWall',
  'SpacerWindowLarge',
  'LogisticLoader',
  'LogisticBridge',
  'LogisticVent',
  'LogisticTransferArm',
  'HPA_TransferArm',
  'HPA_InBox',
  'HPA_MultiGasFilter',
  'HPA_MultiLiquidFilter',
  'HPA_MultiSolidFilter',
  'HPAVentGas',
  'HPAVentLiquid',
  'MedLiquidReservoir',
  'MedGasReservoir',
  'SmallLiquidReservoirDefault',
  'SmallGasReservoirDefault',
  'SmallLiquidReservoir',
  'SmallGasReservoir',
  'Chemical_SourWaterStripper',
  'Chemical_PropaneReformer',
  'Chemical_SyngasRefinery',
  'Chemical_ThermalDesalinator',
  'Chemical_ChlorineCompressor',
  'Chemical_SoilMixer',
  'Biochemistry_BiodieselGenerator',
  'Chemical_BallCrusherMill',
]);

/** Real RonivansLegacy_ChemicalProcessing.dll prefab IDs -> legacy IDs in industrial_rev.pack.json */
const PREFAB_ALIASES: Record<string, string> = {
  Chemical_SourWaterStripper: 'SourWaterStripper',
  Chemical_PropaneReformer: 'PropaneReformer',
  Chemical_SyngasRefinery: 'SyngasRefinery',
  Chemical_ThermalDesalinator: 'ThermalDesalinator',
  Chemical_ChlorineCompressor: 'ChlorineCompressor',
  Chemical_SoilMixer: 'SoilMixer',
  Biochemistry_BiodieselGenerator: 'EcoFriendlyBiodieselGenerator',
  Chemical_BallCrusherMill: 'Metallurgy_BallCrusherMill',
  SmallGasReservoir: 'SmallGasReservoirDefault',
  SmallLiquidReservoir: 'SmallLiquidReservoirDefault',
  Chemical_ElectricBoiler: 'ElectricSteamBoiler',
  Chemical_Coal_Boiler: 'SolidFuelSteamBoiler',
  Chemical_Wooden_Boiler: 'WoodSteamBoiler',
  Chemical_Gas_Boiler: 'GasSteamBoiler',
  Chemical_Liquid_Boiler: 'LiquidFuelSteamBoiler',
  Chemical_Co2Recycler: 'CarbonRecycler',
  FlocculationSieve: 'FlocculationSifter',
  Custom_Polymerizer: 'EthanolPolymerPress',
  CustomPetroleumGenerator: 'SmallPetroleumGenerator',
  CustomMethaneGenerator: 'SmallGasGenerator',
  CustomSolidGenerator: 'RefinedCarbonGenerator',
};

/**
 * Legacy IDs in industrial_rev.pack.json -> real RonivansLegacy_ChemicalProcessing.dll prefab IDs
 * used when exporting BlueprintsV2 so the game never drops buildings due to legacy alias names.
 * (Excludes SmallGasReservoirDefault / SmallLiquidReservoirDefault / Metallurgy_BallCrusherMill,
 *  which are themselves real DLL prefab IDs verified in scratch/ir_decomp/.)
 */
const EXPORT_PREFAB_ALIASES: Record<string, string> = {
  SourWaterStripper: 'Chemical_SourWaterStripper',
  PropaneReformer: 'Chemical_PropaneReformer',
  SyngasRefinery: 'Chemical_SyngasRefinery',
  ThermalDesalinator: 'Chemical_ThermalDesalinator',
  ChlorineCompressor: 'Chemical_ChlorineCompressor',
  SoilMixer: 'Chemical_SoilMixer',
  EcoFriendlyBiodieselGenerator: 'Biochemistry_BiodieselGenerator',
  ElectricSteamBoiler: 'Chemical_ElectricBoiler',
  SolidFuelSteamBoiler: 'Chemical_Coal_Boiler',
  WoodSteamBoiler: 'Chemical_Wooden_Boiler',
  GasSteamBoiler: 'Chemical_Gas_Boiler',
  LiquidFuelSteamBoiler: 'Chemical_Liquid_Boiler',
  CarbonRecycler: 'Chemical_Co2Recycler',
  FlocculationSifter: 'FlocculationSieve',
  EthanolPolymerPress: 'Custom_Polymerizer',
  SmallPetroleumGenerator: 'CustomPetroleumGenerator',
  SmallGasGenerator: 'CustomMethaneGenerator',
  RefinedCarbonGenerator: 'CustomSolidGenerator',
};

const WEB_CONDUIT_TO_PREFAB: Record<ConduitVariantId, string> = {
  liquid_pipe: 'LiquidConduit',
  insulated_liquid_pipe: 'InsulatedLiquidConduit',
  radiant_liquid_pipe: 'LiquidConduitRadiant',
  hp_liquid_pipe: 'HighPressureLiquidConduit',
  hp_radiant_liquid_pipe: 'HighPressureLiquidConduitRadiant',
  gas_pipe: 'GasConduit',
  insulated_gas_pipe: 'InsulatedGasConduit',
  radiant_gas_pipe: 'GasConduitRadiant',
  hp_gas_pipe: 'HighPressureGasConduit',
  hp_radiant_gas_pipe: 'HighPressureGasConduitRadiant',
  wire_1kw: 'Wire',
  wire_2kw: 'WireRefined',
  wire_4kw_insulated: 'WireRefinedInsulated',
  heavi_20kw: 'HighWattageWire',
  heavi_50kw: 'WireRefinedHighWattage',
  logic_wire: 'LogicWire',
  logic_ribbon: 'LogicRibbon',
  conveyor_rail: 'SolidConduit',
  logistic_rail: 'LogisticRail',
  hpa_solid_rail: 'HPA_SolidRail',
  hpa_solid_rail_insulated: 'HPA_SolidRail_Insulated',
};

const BACKWALL_PREFAB_TO_WEB: Record<string, BlueprintBackwallCell['defId']> = {
  ExteriorWall: 'drywall',
  GlassExteriorWall: 'glass_drywall',
  ThermalBlock: 'tempshift_plate',
  PixelPack: 'pixel_pack',
};

const WEB_BACKWALL_TO_PREFAB: Record<BlueprintBackwallCell['defId'], string> = {
  drywall: 'ExteriorWall',
  glass_drywall: 'GlassExteriorWall',
  tempshift_plate: 'ThermalBlock',
  pixel_pack: 'PixelPack',
};

/** Preferred Web defId when multiple Web defs share the same ONI prefab (e.g. BottleEmptier) */
const PREFAB_PREFERRED_DEF_ID: Record<string, string> = {
  BottleEmptier: 'bottle_emptier',
};

// ===== Color <-> Hex Mapping for BlueprintsV2 TextNotes =====

const NOTE_COLOR_TO_HEX: Record<BlueprintNoteColor, string> = {
  cyan: '22D3EEFF',
  amber: 'FBBF24FF',
  emerald: '34D399FF',
  rose: 'FB7185FF',
  violet: 'A78BFAFF',
  slate: '94A3B8FF',
};

const VALID_SYMBOLS = new Set<BlueprintNoteSymbol>([
  'info',
  'warn',
  'question',
  'arrow_u',
  'arrow_d',
  'arrow_l',
  'arrow_r',
  'arrow_ul',
  'arrow_ur',
  'arrow_dl',
  'arrow_dr',
  'num_0',
  'num_1',
  'num_2',
  'num_3',
  'num_4',
  'num_5',
  'num_6',
  'num_7',
  'num_8',
  'num_9',
]);

function hexToNearestNoteColor(hex: string | undefined): BlueprintNoteColor {
  if (!hex) return 'amber';
  const clean = hex.replace('#', '').slice(0, 6);
  if (clean.length < 6) return 'amber';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return 'amber';
  let best: BlueprintNoteColor = 'amber';
  let bestDist = Number.POSITIVE_INFINITY;
  for (const [k, targetHex] of Object.entries(NOTE_COLOR_TO_HEX) as Array<[BlueprintNoteColor, string]>) {
    const tr = parseInt(targetHex.slice(0, 2), 16);
    const tg = parseInt(targetHex.slice(2, 4), 16);
    const tb = parseInt(targetHex.slice(4, 6), 16);
    const dist = (r - tr) ** 2 + (g - tg) ** 2 + (b - tb) ** 2;
    if (dist < bestDist) {
      bestDist = dist;
      best = k;
    }
  }
  return best;
}

function parseNoteSymbolFromV2(raw: string | undefined): BlueprintNoteSymbol | undefined {
  if (!raw) return undefined;
  const normalized = raw.replace(/^note_/, '') as BlueprintNoteSymbol;
  return VALID_SYMBOLS.has(normalized) ? normalized : undefined;
}

// ===== ONI UtilityConnections <-> Web DIR_* Bitmask =====

/** ONI UtilityConnections: Left=1, Right=2, Up=4, Down=8 */
export function oniFlagsToWebConnections(flags: number | undefined): number {
  if (typeof flags !== 'number' || !Number.isFinite(flags) || flags < 0) return 0;
  let out = 0;
  if (flags & 1) out |= DIR_W;
  if (flags & 2) out |= DIR_E;
  if (flags & 4) out |= DIR_N;
  if (flags & 8) out |= DIR_S;
  return out;
}

export function webConnectionsToOniFlags(conn: number): number {
  let out = 0;
  if (conn & DIR_W) out |= 1;
  if (conn & DIR_E) out |= 2;
  if (conn & DIR_N) out |= 4;
  if (conn & DIR_S) out |= 8;
  return out;
}

// ===== ONI Orientation <-> Web Rotation/Flip =====

/**
 * ONI Orientation enum:
 *   0=Neutral, 1=R90, 2=R180, 3=R270, 5=FlipH, 6=FlipV
 * FlipV is mathematically identical to rotate 180° + flip horizontal.
 */
export function oniOrientationToWeb(orientation: number | undefined): {
  rotation: BlueprintRotation;
  flippedX: boolean;
} {
  switch (orientation) {
    case 1:
      return { rotation: 90, flippedX: false };
    case 2:
      return { rotation: 180, flippedX: false };
    case 3:
      return { rotation: 270, flippedX: false };
    case 5:
      return { rotation: 0, flippedX: true };
    case 6:
      return { rotation: 180, flippedX: true };
    case 0:
    default:
      return { rotation: 0, flippedX: false };
  }
}

export function webTransformToOniOrientation(
  rotation: BlueprintRotation,
  flippedX?: boolean,
): number {
  if (flippedX) {
    if (rotation === 180) return 6; // FlipV
    return 5; // FlipH
  }
  switch (rotation) {
    case 90:
      return 1;
    case 180:
      return 2;
    case 270:
      return 3;
    case 0:
    default:
      return 0;
  }
}

// ===== ONI BuildingDef.GenerateOffsets & Rotatable.GetRotatedCellOffset =====

export function getOniPlacementOffsets(
  width: number,
  height: number,
): Array<{ x: number; y: number }> {
  const x0 = Math.floor(width / 2) - width + 1;
  const out: Array<{ x: number; y: number }> = [];
  for (let py = 0; py < height; py++) {
    for (let j = 0; j < width; j++) {
      out.push({ x: j + x0, y: py });
    }
  }
  return out;
}

export function rotateOniCellOffset(
  x: number,
  y: number,
  orientation: number,
): { x: number; y: number } {
  switch (orientation) {
    case 1: // R90
      return { x: y, y: -x };
    case 2: // R180
      return { x: -x, y: -y };
    case 3: // R270
      return { x: -y, y: x };
    case 5: // FlipH
      return { x: -x, y };
    case 6: // FlipV
      return { x, y: -y };
    default:
      return { x, y };
  }
}

export function getOniRotatedBounds(
  width: number,
  height: number,
  orientation: number,
): { minX: number; maxX: number; minY: number; maxY: number } {
  const offsets = getOniPlacementOffsets(width, height);
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const po of offsets) {
    const r = rotateOniCellOffset(po.x, po.y, orientation);
    if (r.x < minX) minX = r.x;
    if (r.x > maxX) maxX = r.x;
    if (r.y < minY) minY = r.y;
    if (r.y > maxY) maxY = r.y;
  }
  return { minX, maxX, minY, maxY };
}

// ===== GZip + 4-byte LE Length Prefix + Base64 Clipboard Codec =====

function bytesToBase64Standard(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64StandardToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, '');
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(clean, 'base64'));
  }
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function runTransformStream(
  input: Uint8Array,
  stream: TransformStream<Uint8Array, Uint8Array>,
): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  const writePromise = writer.write(input).then(() => writer.close());
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        total += value.byteLength;
      }
    }
    await writePromise;
  } finally {
    reader.releaseLock();
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

/**
 * Exact replica of `UtilLibs.Extensions.CompressString(string)` used by Blueprints Expanded:
 * `Base64(uint32_le(utf8ByteLength) + GZip(utf8Bytes))`
 */
export async function compressBlueprintsV2String(jsonText: string): Promise<string> {
  const rawBytes = new TextEncoder().encode(jsonText);
  if (typeof CompressionStream === 'undefined') {
    throw new Error('当前环境不支持 GZip 压缩，请使用下载 .blueprint JSON 文件。');
  }
  const gzipBytes = await runTransformStream(
    rawBytes,
    new CompressionStream('gzip') as unknown as TransformStream<Uint8Array, Uint8Array>,
  );
  const combined = new Uint8Array(4 + gzipBytes.byteLength);
  const view = new DataView(combined.buffer);
  view.setUint32(0, rawBytes.byteLength, true);
  combined.set(gzipBytes, 4);
  return bytesToBase64Standard(combined);
}

/**
 * Exact replica of `UtilLibs.Extensions.DecompressString(string)` used by Blueprints Expanded.
 */
export async function decompressBlueprintsV2String(base64Str: string): Promise<string> {
  const combined = base64StandardToBytes(base64Str);
  if (combined.byteLength < 6) {
    throw new Error('BlueprintsV2 压缩字符串过短');
  }
  const gzipBytes = combined.subarray(4);
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('当前环境不支持 GZip 解压，请改用明文 .blueprint JSON 导入。');
  }
  const rawBytes = await runTransformStream(
    gzipBytes,
    new DecompressionStream('gzip') as unknown as TransformStream<Uint8Array, Uint8Array>,
  );
  return new TextDecoder('utf-8').decode(rawBytes);
}

export function isBlueprintsV2JsonObject(obj: unknown): obj is BlueprintsV2Json {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
  const r = obj as Record<string, unknown>;
  if ('blueprint' in r || r.kind === 'oni_blueprint_v1') return false;
  return (
    typeof r.blueprintVersion === 'number' ||
    Array.isArray(r.buildings) ||
    Array.isArray(r.digcommands) ||
    Array.isArray(r.worldNotes) ||
    typeof r.friendlyname === 'string'
  );
}

/**
 * Quick heuristic check whether raw clipboard/file text looks like a Blueprints Expanded payload
 * (either raw JSON or Base64(len + gzip)).
 */
export function isBlueprintsV2Payload(raw: string): boolean {
  const t = raw.trim();
  if (!t) return false;
  if (t.startsWith('ONIBP1:') || t.startsWith('ONIBP2:') || t.startsWith('ONI1:') || t.startsWith('ONI2:')) {
    return false;
  }
  if (t.startsWith('{')) {
    try {
      return isBlueprintsV2JsonObject(JSON.parse(t));
    } catch {
      return false;
    }
  }
  // Check Base64 GZip magic header after 4-byte LE length prefix (GZip starts with 0x1F 0x8B)
  if (/^[A-Za-z0-9+/=\s]+$/.test(t) && t.length >= 16) {
    try {
      const head = base64StandardToBytes(t.slice(0, 16));
      return head.length >= 6 && head[4] === 0x1f && head[5] === 0x8b;
    } catch {
      return false;
    }
  }
  return false;
}

export async function parseBlueprintsV2Payload(raw: string): Promise<BlueprintsV2Json> {
  const t = raw.trim();
  if (!t) {
    throw new Error('请粘贴 Blueprints Expanded 蓝图字符串或上传 .blueprint JSON 文件。');
  }
  const jsonText = t.startsWith('{') ? t : await decompressBlueprintsV2String(t);
  const parsed = JSON.parse(jsonText) as unknown;
  if (!isBlueprintsV2JsonObject(parsed)) {
    throw new Error('内容不是有效的 Blueprints Expanded (.blueprint) 蓝图格式。');
  }
  return parsed;
}

// ===== buildingData <-> Web automation note / door state =====

const KNOWN_MAPPED_DATA_KEYS = new Set([
  'IThresholdSwitch',
  'Valve',
  'LimitValve',
  'LogicTimerSensor',
  'LogicGateBuffer',
  'LogicGateFilter',
  'Filterable',
  'TreeFilterable',
  'Automatable',
  'Switch',
  'IActivationRangeTarget',
  'LogicCritterCountSensor',
  'Door',
  'SingleEntityReceptacle',
]);

function getBuildingDataEntry(
  entries: Array<{ Key: string; Value: Record<string, unknown> }> | undefined,
  key: string,
): Record<string, unknown> | null {
  if (!entries) return null;
  const hit = entries.find((e) => e.Key === key);
  return hit && hit.Value && typeof hit.Value === 'object' ? hit.Value : null;
}

function isTempSensorDef(defId: string): boolean {
  return (
    defId === 'thermo_sensor' ||
    defId === 'liquid_pipe_temp_sensor' ||
    defId === 'conveyor_temp_sensor'
  );
}

function importBuildingDataToWeb(
  defId: string,
  entries: Array<{ Key: string; Value: Record<string, unknown> }> | undefined,
  matMap: Record<string, { name: string }>,
): {
  note?: string;
  isOpen?: boolean;
  plantedSeedId?: string;
  plantedFilterTag?: string;
  autoReplacePlant?: boolean;
  storageFilterTags?: string[];
  automationOnly?: boolean;
  onlyFetchMarkedItems?: boolean;
  applied: boolean;
} {
  if (!entries || entries.length === 0) return { applied: false };
  let applied = false;
  let note: string | undefined;
  let isOpen: boolean | undefined;
  let plantedSeedId: string | undefined;
  let plantedFilterTag: string | undefined;
  let autoReplacePlant: boolean | undefined;
  let storageFilterTags: string[] | undefined;
  let automationOnly: boolean | undefined;
  let onlyFetchMarkedItems: boolean | undefined;

  // TreeFilterable (Conveyor Loader, Storage Bin, Smart Storage Bin, Automatic Dispenser)
  const treeFilter = getBuildingDataEntry(entries, 'TreeFilterable');
  if (treeFilter && isTreeFilterableBuilding(defId)) {
    const parsedTags = parseTreeFilterableTags(treeFilter.acceptedTagSet);
    if (parsedTags.length > 0) {
      storageFilterTags = parsedTags;
      applied = true;
    }
    if (treeFilter.onlyFetchMarkedItems === true && supportsSweepOnlyToggle(defId)) {
      onlyFetchMarkedItems = true;
      applied = true;
    }
  }

  // Automatable (Allow Manual Use / automationOnly)
  const automatable = getBuildingDataEntry(entries, 'Automatable');
  if (
    automatable &&
    typeof automatable.automationOnly === 'boolean' &&
    hasAutomatableComponent(defId)
  ) {
    automationOnly = automatable.automationOnly;
    applied = true;
  }

  // Planter / Flower Vase requested seed (SingleEntityReceptacle)
  const receptacle = getBuildingDataEntry(entries, 'SingleEntityReceptacle');
  if (receptacle && typeof receptacle.requestedEntityTag === 'string' && receptacle.requestedEntityTag.trim()) {
    plantedSeedId = receptacle.requestedEntityTag.trim();
    if (
      typeof receptacle.requestedEntityAdditionalFilterTag === 'string' &&
      receptacle.requestedEntityAdditionalFilterTag.trim()
    ) {
      plantedFilterTag = receptacle.requestedEntityAdditionalFilterTag.trim();
    }
    if (receptacle.autoReplaceEntity === true) {
      autoReplacePlant = true;
    }
    applied = true;
  }

  // Door open state (ONI Door.ControlState: 0=Auto, 1=Opened, 2=Locked)
  const door = getBuildingDataEntry(entries, 'Door');
  if (door && typeof door.requestedState === 'number') {
    if (door.requestedState === 1) {
      isOpen = true;
      applied = true;
    } else if (door.requestedState === 2) {
      note = '门控：锁闭';
      applied = true;
    }
  }

  // Threshold switches (thermo/atmo/hydro/floor_switch)
  const thresh = getBuildingDataEntry(entries, 'IThresholdSwitch');
  if (thresh && typeof thresh.Threshold === 'number') {
    const op: '<' | '>' = thresh.ActivateAboveThreshold ? '>' : '<';
    let value = thresh.Threshold;
    if (isTempSensorDef(defId)) {
      // ONI stores temperatures in Kelvin
      value = Math.round((thresh.Threshold - 273.15) * 10) / 10;
    } else if (defId === 'atmo_sensor') {
      // ONI stores kg, Web UI displays grams
      value = Math.round(thresh.Threshold * 1000);
    } else {
      value = Math.round(thresh.Threshold * 10) / 10;
    }
    const formatted = formatAutomationSettingNote(defId, { op, value });
    if (formatted) {
      note = formatted;
      applied = true;
    }
  }

  // Critter count sensor
  const critter = getBuildingDataEntry(entries, 'LogicCritterCountSensor');
  if (critter && typeof critter.countThreshold === 'number') {
    const op: '<' | '>' = critter.activateOnGreaterThan ? '>' : '<';
    const formatted = formatAutomationSettingNote(defId, { op, value: critter.countThreshold });
    if (formatted) {
      note = formatted;
      applied = true;
    }
  }

  // Valve flow (kg/s -> g/s)
  const valve = getBuildingDataEntry(entries, 'Valve');
  if (valve && typeof valve.DesiredFlow === 'number') {
    const grams = Math.round(valve.DesiredFlow * 1000 * 10) / 10;
    const formatted = formatAutomationSettingNote(defId, { value: grams });
    if (formatted) {
      note = formatted;
      applied = true;
    }
  }

  // Limit valve
  const limit = getBuildingDataEntry(entries, 'LimitValve');
  if (limit && typeof limit.Limit === 'number') {
    const formatted = formatAutomationSettingNote(defId, { value: Math.round(limit.Limit * 10) / 10 });
    if (formatted) {
      note = formatted;
      applied = true;
    }
  }

  // Timer sensor
  const timer = getBuildingDataEntry(entries, 'LogicTimerSensor');
  if (timer && typeof timer.onDuration === 'number' && typeof timer.offDuration === 'number') {
    const isCycles = Boolean(timer.displayCyclesMode);
    const divisor = isCycles ? 600 : 1;
    const formatted = formatAutomationSettingNote(defId, {
      greenDuration: Math.round((timer.onDuration / divisor) * 100) / 100,
      redDuration: Math.round((timer.offDuration / divisor) * 100) / 100,
      timerUnit: isCycles ? 'c' : 's',
    });
    if (formatted) {
      note = formatted;
      applied = true;
    }
  }

  // Logic buffer / filter delay gates
  const buf = getBuildingDataEntry(entries, 'LogicGateBuffer');
  if (buf && typeof buf.DelayAmount === 'number') {
    const formatted = formatAutomationSettingNote(defId, {
      value: Math.round(buf.DelayAmount * 10) / 10,
    });
    if (formatted) {
      note = formatted;
      applied = true;
    }
  }
  const flt = getBuildingDataEntry(entries, 'LogicGateFilter');
  if (flt && typeof flt.DelayAmount === 'number') {
    const formatted = formatAutomationSettingNote(defId, {
      value: Math.round(flt.DelayAmount * 10) / 10,
    });
    if (formatted) {
      note = formatted;
      applied = true;
    }
  }

  // Element sensors / filters
  const filterable = getBuildingDataEntry(entries, 'Filterable');
  if (filterable && typeof filterable.SelectedTag === 'string' && filterable.SelectedTag) {
    const matId = elementTagToMaterialId(filterable.SelectedTag);
    const displayName = (matId && matMap[matId]?.name) || filterable.SelectedTag;
    const formatted = formatAutomationSettingNote(defId, { elementName: displayName });
    if (formatted) {
      note = formatted;
      applied = true;
    }
  }

  // Logic switch
  const sw = getBuildingDataEntry(entries, 'Switch');
  if (sw && typeof sw.switchedOn === 'boolean' && defId === 'logic_switch') {
    note = formatAutomationSettingNote(defId, { switchOn: sw.switchedOn });
    applied = true;
  }

  // Smart battery activation range
  const act = getBuildingDataEntry(entries, 'IActivationRangeTarget');
  if (act && typeof act.ActivateValue === 'number' && typeof act.DeactivateValue === 'number' && defId === 'smart_battery') {
    const formatted = formatAutomationSettingNote(defId, {
      lowPct: act.ActivateValue,
      highPct: act.DeactivateValue,
    });
    if (formatted) {
      note = formatted;
      applied = true;
    }
  }

  return {
    note,
    isOpen,
    plantedSeedId,
    plantedFilterTag,
    autoReplacePlant,
    storageFilterTags,
    automationOnly,
    onlyFetchMarkedItems,
    applied,
  };
}

function exportWebToBuildingData(
  inst: BlueprintBuildingInstance,
  def: BlueprintBuildingDef | undefined,
  doc: BlueprintDocument,
): Array<{ Key: string; Value: Record<string, unknown> }> | undefined {
  // Start from any preserved unmapped components from prior import
  const outMap = new Map<string, Record<string, unknown>>();
  if (inst.modOriginal?.buildingData) {
    for (const entry of inst.modOriginal.buildingData) {
      if (entry.Key && entry.Value && typeof entry.Value === 'object') {
        outMap.set(entry.Key, { ...entry.Value });
      }
    }
  }

  if (def) {
    // Planter / Flower Vase SingleEntityReceptacle seed order
    if (getPlanterSpec(def.id)) {
      const effectiveSeed = resolveEffectivePlanterSeed(doc, inst, def);
      if (effectiveSeed) {
        outMap.set(
          'SingleEntityReceptacle',
          buildSingleEntityReceptacleValue(
            effectiveSeed.seedId,
            effectiveSeed.filterTag,
            effectiveSeed.autoReplace,
          ),
        );
      } else {
        outMap.delete('SingleEntityReceptacle');
      }
    }

    // TreeFilterable (Conveyor Loader / Storage Bin / Smart Storage Bin / Auto Dispenser)
    if (isTreeFilterableBuilding(def.id)) {
      const hasTags = Boolean(inst.storageFilterTags && inst.storageFilterTags.length > 0);
      const hasSweepOnly = Boolean(inst.onlyFetchMarkedItems && supportsSweepOnlyToggle(def.id));
      if (hasTags || hasSweepOnly) {
        outMap.set('TreeFilterable', {
          acceptedTagSet: serializeTreeFilterableTags(inst.storageFilterTags ?? []),
          onlyFetchMarkedItems: hasSweepOnly,
        });
      } else {
        outMap.delete('TreeFilterable');
      }
    }

    // Automatable (Allow Manual Use / automationOnly)
    if (hasAutomatableComponent(def.id)) {
      if (typeof inst.automationOnly === 'boolean') {
        outMap.set('Automatable', {
          automationOnly: inst.automationOnly,
        });
      } else {
        outMap.delete('Automatable');
      }
    }

    // Door state
    if (def.objectLayer === 'door' && inst.isOpen) {
      outMap.set('Door', { requestedState: 1 });
    } else if (def.objectLayer === 'door' && inst.note?.includes('锁闭')) {
      outMap.set('Door', { requestedState: 2 });
    }

    if (inst.note) {
      const parsed = parseAutomationSetting(def.id, inst.note);

      if (
        (isTempSensorDef(def.id) || def.id === 'atmo_sensor' || def.id === 'hydro_sensor' || def.id === 'floor_switch') &&
        typeof parsed.value === 'number' &&
        !Number.isNaN(parsed.value)
      ) {
        let threshold = parsed.value;
        if (isTempSensorDef(def.id)) {
          threshold = Math.round((parsed.value + 273.15) * 100) / 100;
        } else if (def.id === 'atmo_sensor') {
          threshold = Math.round((parsed.value / 1000) * 10000) / 10000;
        }
        outMap.set('IThresholdSwitch', {
          Threshold: threshold,
          ActivateAboveThreshold: parsed.op === '>',
        });
      } else if (def.id === 'critter_sensor' && typeof parsed.value === 'number') {
        const prev = outMap.get('LogicCritterCountSensor');
        outMap.set('LogicCritterCountSensor', {
          countThreshold: Math.round(parsed.value),
          activateOnGreaterThan: parsed.op === '>',
          countCritters: typeof prev?.countCritters === 'boolean' ? prev.countCritters : true,
          countEggs: typeof prev?.countEggs === 'boolean' ? prev.countEggs : false,
        });
      } else if ((def.id === 'liquid_valve' || def.id === 'gas_valve') && typeof parsed.value === 'number') {
        outMap.set('Valve', {
          DesiredFlow: Math.round((parsed.value / 1000) * 10000) / 10000,
        });
      } else if (
        (def.id === 'liquid_limit_valve' || def.id === 'gas_limit_valve' || def.id === 'solid_limit_valve') &&
        typeof parsed.value === 'number'
      ) {
        outMap.set('LimitValve', {
          Limit: parsed.value,
        });
      } else if (
        def.id === 'timer_sensor' &&
        typeof parsed.greenDuration === 'number' &&
        typeof parsed.redDuration === 'number'
      ) {
        const isCycles = parsed.timerUnit === 'c';
        const mult = isCycles ? 600 : 1;
        outMap.set('LogicTimerSensor', {
          onDuration: parsed.greenDuration * mult,
          offDuration: parsed.redDuration * mult,
          timeElapsedInCurrentState: 0,
          displayCyclesMode: isCycles,
        });
      } else if (def.id === 'buffer_gate' && typeof parsed.value === 'number') {
        outMap.set('LogicGateBuffer', { DelayAmount: parsed.value });
      } else if (def.id === 'filter_gate' && typeof parsed.value === 'number') {
        outMap.set('LogicGateFilter', { DelayAmount: parsed.value });
      } else if (
        (def.id.includes('element_sensor') ||
          def.id === 'liquid_filter' ||
          def.id === 'gas_filter' ||
          def.id === 'solid_filter') &&
        parsed.elementName
      ) {
        const matId = elementNameZhToMaterialId(parsed.elementName);
        const simName = matId ? materialIdToSimName(matId) : null;
        if (simName) {
          outMap.set('Filterable', { SelectedTag: simName });
        }
      } else if (def.id === 'logic_switch' && typeof parsed.switchOn === 'boolean') {
        outMap.set('Switch', { switchedOn: parsed.switchOn });
      } else if (
        def.id === 'smart_battery' &&
        typeof parsed.lowPct === 'number' &&
        typeof parsed.highPct === 'number'
      ) {
        outMap.set('IActivationRangeTarget', {
          ActivateValue: Math.round(parsed.lowPct),
          DeactivateValue: Math.round(parsed.highPct),
        });
      }
    }
  }

  // Strip empty map
  if (outMap.size === 0) return undefined;
  return Array.from(outMap.entries()).map(([Key, Value]) => ({ Key, Value }));
}

// ===== Main Import Function =====

export function importFromBlueprintsV2(
  input: BlueprintsV2Json,
  defMap: Record<string, BlueprintBuildingDef>,
  options: BlueprintsV2ImportOptions = {},
): { doc: BlueprintDocument; report: BlueprintsV2ImportReport } {
  const preserveModBuildings = Boolean(options.preserveModBuildings);
  const padding = options.padding ?? 2;
  const matMap = getActiveMaterialMap(ALL_DLCS);

  // Build reverse prefab -> BlueprintBuildingDef lookup
  const prefabToDef = new Map<string, BlueprintBuildingDef>();
  for (const def of Object.values(defMap)) {
    if (!def.gamePrefabId) continue;
    const preferred = PREFAB_PREFERRED_DEF_ID[def.gamePrefabId];
    if (preferred && def.id === preferred) {
      prefabToDef.set(def.gamePrefabId, def);
    } else if (!prefabToDef.has(def.gamePrefabId)) {
      prefabToDef.set(def.gamePrefabId, def);
    }
  }

  const rawBuildings = Array.isArray(input.buildings) ? input.buildings : [];
  const rawDigs = Array.isArray(input.digcommands) ? input.digcommands : [];
  const rawNotes = Array.isArray(input.worldNotes) ? input.worldNotes : [];

  const warnings: string[] = [];
  const skippedModMap = new Map<string, number>();
  const preservedModMap = new Map<string, number>();

  // Pass 1: Compute ONI world bounds (Y-up) across all kept items
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  const expandBounds = (x0: number, x1: number, y0: number, y1: number) => {
    if (x0 < minX) minX = x0;
    if (x1 > maxX) maxX = x1;
    if (y0 < minY) minY = y0;
    if (y1 > maxY) maxY = y1;
  };

  interface StagedEntry {
    entry: BlueprintsV2BuildingEntry;
    kind: 'conduit' | 'backwall' | 'building' | 'mod';
    def?: BlueprintBuildingDef;
    conduitInfo?: { layer: ConduitLayerType; variant: ConduitVariantId };
    backwallDefId?: BlueprintBackwallCell['defId'];
    oniMinX: number;
    oniMaxX: number;
    oniMinY: number;
    oniMaxY: number;
  }

  const staged: StagedEntry[] = [];

  for (const entry of rawBuildings) {
    if (!entry || typeof entry.buildingdef !== 'string') continue;
    const ox = Math.round(entry.offset?.x ?? 0);
    const oy = Math.round(entry.offset?.y ?? 0);
    const orient = entry.orientation ?? 0;

    const conduitInfo = CONDUIT_PREFAB_TO_WEB[entry.buildingdef];
    if (conduitInfo) {
      expandBounds(ox, ox, oy, oy);
      staged.push({
        entry,
        kind: 'conduit',
        conduitInfo,
        oniMinX: ox,
        oniMaxX: ox,
        oniMinY: oy,
        oniMaxY: oy,
      });
      continue;
    }

    const bwDefId = BACKWALL_PREFAB_TO_WEB[entry.buildingdef];
    if (bwDefId) {
      expandBounds(ox, ox, oy, oy);
      staged.push({
        entry,
        kind: 'backwall',
        backwallDefId: bwDefId,
        oniMinX: ox,
        oniMaxX: ox,
        oniMinY: oy,
        oniMaxY: oy,
      });
      continue;
    }

    const webDef =
      prefabToDef.get(entry.buildingdef) ??
      (PREFAB_ALIASES[entry.buildingdef]
        ? prefabToDef.get(PREFAB_ALIASES[entry.buildingdef])
        : undefined);
    if (webDef) {
      const b = getOniRotatedBounds(webDef.width, webDef.height, orient);
      const x0 = ox + b.minX;
      const x1 = ox + b.maxX;
      const y0 = oy + b.minY;
      const y1 = oy + b.maxY;
      expandBounds(x0, x1, y0, y1);
      staged.push({
        entry,
        kind: 'building',
        def: webDef,
        oniMinX: x0,
        oniMaxX: x1,
        oniMinY: y0,
        oniMaxY: y1,
      });
      continue;
    }

    // Unknown / 3rd-party Mod building
    if (preserveModBuildings) {
      preservedModMap.set(entry.buildingdef, (preservedModMap.get(entry.buildingdef) ?? 0) + 1);
      expandBounds(ox, ox, oy, oy);
      staged.push({
        entry,
        kind: 'mod',
        oniMinX: ox,
        oniMaxX: ox,
        oniMinY: oy,
        oniMaxY: oy,
      });
    } else {
      skippedModMap.set(entry.buildingdef, (skippedModMap.get(entry.buildingdef) ?? 0) + 1);
    }
  }

  for (const d of rawDigs) {
    if (d && Number.isFinite(d.x) && Number.isFinite(d.y)) {
      expandBounds(Math.round(d.x), Math.round(d.x), Math.round(d.y), Math.round(d.y));
    }
  }

  for (const n of rawNotes) {
    if (n && Number.isFinite(n.x) && Number.isFinite(n.y)) {
      expandBounds(Math.round(n.x), Math.round(n.x), Math.round(n.y), Math.round(n.y));
    }
  }

  if (!Number.isFinite(minX)) {
    minX = 0;
    maxX = 0;
    minY = 0;
    maxY = 0;
    warnings.push('蓝图文件中没有可识别的原版/DLC 建筑或内容。');
  }

  const contentW = Math.max(1, maxX - minX + 1);
  const contentH = Math.max(1, maxY - minY + 1);
  const width = Math.min(BLUEPRINT_MAX_WIDTH, Math.max(8, contentW + padding * 2));
  const height = Math.min(BLUEPRINT_MAX_HEIGHT, Math.max(8, contentH + padding * 2));
  const padX = Math.max(0, Math.floor((width - contentW) / 2));
  const padY = Math.max(0, Math.floor((height - contentH) / 2));

  const toWebX = (oniX: number) => oniX - minX + padX;
  const toWebY = (oniY: number) => maxY - oniY + padY;

  const buildings: BlueprintBuildingInstance[] = [];
  const backwalls: Record<string, BlueprintBackwallCell> = {};
  const conduits = createEmptyConduits();
  const liquids: BlueprintDocument['liquids'] = {};
  const gases: NonNullable<BlueprintDocument['gases']> = {};
  const plants: NonNullable<BlueprintDocument['plants']> = [];
  const plantAnchorSet = new Set<string>();
  const notes: BlueprintNoteInstance[] = [];
  const modDigCells: Array<{ x: number; y: number }> = [];

  let matchedBuildings = 0;
  let matchedConduits = 0;
  let matchedBackwalls = 0;
  let appliedSettingsCount = 0;
  let importedTextNotes = 0;
  let importedElementNotes = 0;

  let uidSeq = 0;
  const nextUid = (prefix: string) => `${prefix}-v2-${uidSeq++}`;

  for (const s of staged) {
    const primaryHash = Array.isArray(s.entry.selected_elements) ? s.entry.selected_elements[0] : undefined;
    const mappedMatId = primaryHash !== undefined ? simHashToMaterialId(primaryHash) ?? undefined : undefined;

    if (s.kind === 'conduit' && s.conduitInfo) {
      const wx = toWebX(s.oniMinX);
      const wy = toWebY(s.oniMinY);
      conduits[s.conduitInfo.layer][cellKey(wx, wy)] = {
        variant: s.conduitInfo.variant,
        materialId: mappedMatId,
        connections: oniFlagsToWebConnections(s.entry.flags),
      };
      matchedConduits++;
      continue;
    }

    if (s.kind === 'backwall' && s.backwallDefId) {
      const wx = toWebX(s.oniMinX);
      const wy = toWebY(s.oniMinY);
      backwalls[cellKey(wx, wy)] = {
        defId: s.backwallDefId,
        materialId: mappedMatId,
      };
      matchedBackwalls++;
      continue;
    }

    if (s.kind === 'building' && s.def) {
      const wx = toWebX(s.oniMinX);
      const wy = toWebY(s.oniMaxY);
      const { rotation, flippedX } = oniOrientationToWeb(s.entry.orientation);
      const parsedData = importBuildingDataToWeb(s.def.id, s.entry.buildingData, matMap);
      if (parsedData.applied) appliedSettingsCount++;

      // Keep unmapped buildingData entries for lossless round-trip export
      const unmappedData = s.entry.buildingData?.filter((e) => !KNOWN_MAPPED_DATA_KEYS.has(e.Key));
      const resolvedForImport = resolveBuildingConstruction(s.def);
      const importedMaterialIds =
        resolvedForImport.constructionSlots.length > 1 && Array.isArray(s.entry.selected_elements)
          ? resolvedForImport.constructionSlots.map((slot, idx) => {
              const rawHash = s.entry.selected_elements?.[idx];
              const mapped = rawHash !== undefined ? simHashToMaterialId(rawHash) : null;
              return mapped ?? slot.defaultMaterialId;
            })
          : undefined;
      const hasRawExtra =
        (unmappedData && unmappedData.length > 0) ||
        (s.entry.selected_elements && s.entry.selected_elements.length > 1);

      buildings.push({
        uid: nextUid('b'),
        defId: s.def.id,
        catalogBuildingId: s.def.catalogBuildingId,
        x: wx,
        y: wy,
        rotation,
        flippedX: flippedX || undefined,
        isOpen: parsedData.isOpen || undefined,
        materialId: mappedMatId ?? s.def.defaultMaterialId,
        materialIds: importedMaterialIds,
        note: parsedData.note,
        plantedSeedId: parsedData.plantedSeedId,
        plantedFilterTag: parsedData.plantedFilterTag,
        autoReplacePlant: parsedData.autoReplacePlant,
        storageFilterTags: parsedData.storageFilterTags,
        automationOnly: parsedData.automationOnly,
        onlyFetchMarkedItems: parsedData.onlyFetchMarkedItems,
        modOriginal: hasRawExtra
          ? {
              selectedElements: s.entry.selected_elements,
              orientation: s.entry.orientation,
              flags: s.entry.flags,
              buildingData: unmappedData && unmappedData.length > 0 ? unmappedData : undefined,
            }
          : undefined,
      });

      // Automatically sync BlueprintPlantInstance for recognized WIKI_PLANTS seeds
      if (parsedData.plantedSeedId) {
        const planterSpec = getPlanterSpec(s.def.id);
        const seedEntry = getSeedEntryBySeedId(parsedData.plantedSeedId);
        if (planterSpec && seedEntry?.webPlantId) {
          const anchor = planterSpec.getPlantAnchor(wx, wy, rotation);
          const anchorKey = cellKey(anchor.x, anchor.y);
          if (!plantAnchorSet.has(anchorKey)) {
            plantAnchorSet.add(anchorKey);
            plants.push({
              uid: nextUid('pl'),
              plantId: seedEntry.webPlantId,
              x: anchor.x,
              y: anchor.y,
              hanging: anchor.hanging || undefined,
              wild: false,
            });
          }
        }
      }
      matchedBuildings++;
      continue;
    }

    if (s.kind === 'mod') {
      const wx = toWebX(s.oniMinX);
      const wy = toWebY(s.oniMaxY);
      const { rotation, flippedX } = oniOrientationToWeb(s.entry.orientation);
      buildings.push({
        uid: nextUid('mod'),
        defId: `mod:${s.entry.buildingdef}`,
        modPrefabId: s.entry.buildingdef,
        x: wx,
        y: wy,
        rotation,
        flippedX: flippedX || undefined,
        materialId: mappedMatId,
        note: `Mod 建筑: ${s.entry.buildingdef}`,
        modOriginal: {
          selectedElements: s.entry.selected_elements,
          orientation: s.entry.orientation,
          flags: s.entry.flags,
          buildingData: s.entry.buildingData,
          width: 1,
          height: 1,
        },
      });
    }
  }

  for (const d of rawDigs) {
    if (!d || !Number.isFinite(d.x) || !Number.isFinite(d.y)) continue;
    modDigCells.push({ x: toWebX(Math.round(d.x)), y: toWebY(Math.round(d.y)) });
  }

  for (const n of rawNotes) {
    if (!n || !Number.isFinite(n.x) || !Number.isFinite(n.y)) continue;
    const wx = toWebX(Math.round(n.x));
    const wy = toWebY(Math.round(n.y));
    const k = cellKey(wx, wy);

    if (n.type === 0) {
      const text = (n.text || n.title || '').trim().slice(0, 120);
      if (!text) continue;
      notes.push({
        uid: nextUid('nt'),
        x: wx,
        y: wy,
        title: n.title?.trim().slice(0, 48) || undefined,
        text,
        color: hexToNearestNoteColor(n.tinthex),
        symbol: parseNoteSymbolFromV2(n.symbol),
      });
      importedTextNotes++;
    } else if (n.type === 1 && typeof n.id === 'number') {
      const matId = simHashToMaterialId(n.id);
      if (!matId) {
        const simName = simHashToSimName(n.id) ?? String(n.id);
        notes.push({
          uid: nextUid('el'),
          x: wx,
          y: wy,
          title: '规划元素',
          text: `${simName} ${Math.round((n.mass ?? 0) * 100) / 100}kg`,
          color: 'cyan',
          symbol: 'info',
        });
        importedElementNotes++;
        continue;
      }
      const mat = matMap[matId];
      const massKg = typeof n.mass === 'number' && n.mass > 0 ? n.mass : mat?.state === 'gas' ? 1.5 : 1000;
      if (mat?.state === 'liquid') {
        const fillLevel: LiquidFillLevel = massKg < 5 ? 'drop' : massKg < 500 ? 'half' : 'full';
        liquids[k] = { materialId: matId, massKg, fillLevel };
        importedElementNotes++;
      } else if (mat?.state === 'gas') {
        if (!liquids[k]) {
          gases[k] = { materialId: matId, massKg };
          importedElementNotes++;
        }
      } else {
        notes.push({
          uid: nextUid('el'),
          x: wx,
          y: wy,
          title: '规划元素',
          text: `${mat?.name ?? matId} ${Math.round(massKg * 100) / 100}kg`,
          color: 'cyan',
          symbol: 'info',
        });
        importedElementNotes++;
      }
    }
  }

  const skippedModBuildings = Array.from(skippedModMap.entries())
    .map(([prefabId, count]) => ({ prefabId, count }))
    .sort((a, b) => b.count - a.count);

  const preservedModBuildings = Array.from(preservedModMap.entries())
    .map(([prefabId, count]) => ({ prefabId, count }))
    .sort((a, b) => b.count - a.count);

  if (skippedModBuildings.length > 0) {
    const irHits = skippedModBuildings.filter(
      (x) =>
        KNOWN_IR_BLUEPRINT_PREFABS.has(x.prefabId) ||
        x.prefabId in PREFAB_ALIASES ||
        /^(Chemical_|Biochemistry_|Metallurgy_|Mining_|HPA_|Logistic|Spacer|AIO_)/.test(x.prefabId),
    );
    if (irHits.length > 0) {
      const irCount = irHits.reduce((s, x) => s + x.count, 0);
      warnings.push(
        `检测到 ${irHits.length} 种（共 ${irCount} 个）工业革命 (IR) 建筑（如 ${irHits
          .slice(0, 3)
          .map((x) => x.prefabId)
          .join('、')}）；请在顶部 DLC/Mod 开关中启用「工业革命」后重新导入。`,
      );
    }
    const totalSkipped = skippedModBuildings.reduce((s, x) => s + x.count, 0);
    warnings.push(
      `已按默认设置跳过 ${skippedModBuildings.length} 种（共 ${totalSkipped} 个）未匹配建筑；如需无损保留占位可勾选「保留 Mod 建筑占位」。`,
    );
  }
  if (contentW + padding * 2 > BLUEPRINT_MAX_WIDTH || contentH + padding * 2 > BLUEPRINT_MAX_HEIGHT) {
    warnings.push(`蓝图尺寸 (${contentW}×${contentH}) 超过画布上限 ${BLUEPRINT_MAX_WIDTH}×${BLUEPRINT_MAX_HEIGHT}，部分边缘格可能被裁切。`);
  }

  const friendlyName =
    (typeof input.friendlyname === 'string' && input.friendlyname.trim()) ||
    options.fallbackName ||
    '导入的游戏蓝图';

  const doc: BlueprintDocument = {
    id: `bp-v2-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: friendlyName,
    description: typeof input.userdesc === 'string' && input.userdesc.trim() ? input.userdesc.trim() : undefined,
    folder: options.folder || undefined,
    modDigCells: modDigCells.length > 0 ? modDigCells : undefined,
    modMetadata: input.metadata && typeof input.metadata === 'object' ? { ...input.metadata } : undefined,
    width,
    height,
    linkedModuleId: null,
    liquidLockEnclosesRoom: true,
    buildings,
    backwalls,
    liquids,
    gases: Object.keys(gases).length > 0 ? gases : undefined,
    conduits,
    plants: plants.length > 0 ? plants : undefined,
    notes: notes.length > 0 ? notes : undefined,
    roomCritterPrefs: {},
    updatedAt: Date.now(),
  };

  return {
    doc,
    report: {
      friendlyName,
      version: input.blueprintVersion ?? 2,
      matchedBuildings,
      matchedConduits,
      matchedBackwalls,
      appliedSettingsCount,
      importedTextNotes,
      importedElementNotes,
      importedDigCommands: modDigCells.length,
      preservedModBuildings,
      skippedModBuildings,
      width,
      height,
      warnings,
    },
  };
}

// ===== Main Export Function =====

export function exportToBlueprintsV2Json(
  doc: BlueprintDocument,
  defMap: Record<string, BlueprintBuildingDef>,
  options: BlueprintsV2ExportOptions = {},
): BlueprintsV2Json {
  const includeBuildings = options.includeBuildings !== false;
  const includeTiles = options.includeTiles !== false;
  const includeBackwalls = options.includeBackwalls !== false;
  const includeConduits = options.includeConduits ?? {
    liquid: true,
    gas: true,
    power: true,
    automation: true,
    conveyor: true,
  };
  const includeBuildingSettings = options.includeBuildingSettings !== false;
  const includeElementNotes = options.includeElementNotes !== false; // default TRUE per user decision
  const includeTextNotes = options.includeTextNotes !== false;
  const includeGeyserNotes = options.includeGeyserNotes !== false;
  const generateDigCommands = Boolean(options.generateDigCommands);
  const includeImportedDigCommands = options.includeImportedDigCommands !== false;
  const preserveModBuildings = options.preserveModBuildings !== false;

  const docH = doc.height;
  const outBuildings: BlueprintsV2BuildingEntry[] = [];
  const outNotes: BlueprintsV2NoteEntry[] = [];
  const outDigs: Array<{ x: number; y: number }> = [];
  const solidOccupiedWeb = new Set<string>();

  // 1. Buildings, tiles, doors, bridges, sensors, Mod placeholders
  for (const inst of doc.buildings) {
    // Handle preserved Mod placeholders
    if (inst.modPrefabId) {
      if (!preserveModBuildings) continue;
      const orientation = inst.modOriginal?.orientation ?? webTransformToOniOrientation(inst.rotation, inst.flippedX);
      const entry: BlueprintsV2BuildingEntry = {
        offset: { x: inst.x, y: docH - 1 - inst.y },
        buildingdef: inst.modPrefabId,
        selected_elements: inst.modOriginal?.selectedElements ?? [materialIdToSimHash(inst.materialId) ?? -355957251],
      };
      if (orientation !== 0) entry.orientation = orientation;
      if (typeof inst.modOriginal?.flags === 'number') entry.flags = inst.modOriginal.flags;
      if (inst.modOriginal?.buildingData) entry.buildingData = inst.modOriginal.buildingData;
      outBuildings.push(entry);
      continue;
    }

    const def = defMap[inst.defId];
    if (!def || !def.gamePrefabId) continue;
    // Skip non-buildable natural POI / geysers (optionally emit a locating TextNote at spout)
    if (def.materialCategory === 'none') {
      if (
        includeGeyserNotes &&
        (Boolean(def.geyserId) || def.id === 'metal_volcano' || def.id === 'oil_well_deposit')
      ) {
        const anchorOffset =
          def.eruptionOffset ??
          (def.secondarySpoutOffsets && def.secondarySpoutOffsets[0]
            ? { dx: def.secondarySpoutOffsets[0].dx, dy: def.secondarySpoutOffsets[0].dy }
            : { dx: Math.floor(def.width / 2), dy: Math.floor(def.height / 2) });
        const webX = inst.x + anchorOffset.dx;
        const webY = inst.y + anchorOffset.dy;
        const kindLabel =
          def.id === 'oil_well_deposit'
            ? '油井附着点'
            : `喷口${def.eruptionMaxPressureKg ? ` · 超压 ${def.eruptionMaxPressureKg}kg` : ''}`;
        outNotes.push({
          x: webX,
          y: docH - 1 - webY,
          type: 0,
          title: def.name,
          text: `${def.width}×${def.height} ${kindLabel}`,
          tinthex: def.id === 'oil_well_deposit' ? '94A3B8FF' : 'FBBF24FF',
          symbol: 'note_warn',
        });
      }
      continue;
    }

    const isTileLike = def.objectLayer === 'tile' || def.objectLayer === 'door';
    if (isTileLike && !includeTiles) continue;
    if (!isTileLike && !includeBuildings) continue;

    const { width: ew, height: eh } = getEffectiveDimensions(def, inst.rotation);
    if (def.isSolidTile) {
      for (let dy = 0; dy < eh; dy++) {
        for (let dx = 0; dx < ew; dx++) {
          solidOccupiedWeb.add(cellKey(inst.x + dx, inst.y + dy));
        }
      }
    }

    const orientation = webTransformToOniOrientation(inst.rotation, inst.flippedX);
    const bounds = getOniRotatedBounds(def.width, def.height, orientation);
    const oniMinY = docH - 1 - (inst.y + eh - 1);
    const ox = inst.x - bounds.minX;
    const oy = oniMinY - bounds.minY;

    // Build selected_elements array matching ONI ConstructionSlots count
    let selectedElements: number[] = [];
    const resolved = resolveBuildingConstruction(def);
    if (inst.modOriginal?.selectedElements && inst.modOriginal.selectedElements.length > 0) {
      selectedElements = [...inst.modOriginal.selectedElements];
      // Sync all slots modified in Web (primary + secondary materials)
      if (resolved.constructionSlots.length > 0) {
        resolved.constructionSlots.forEach((slot, idx) => {
          const matId = resolveEffectiveSlotMaterialId(inst, idx, slot);
          const hash = materialIdToSimHash(matId);
          if (hash !== null && idx < selectedElements.length) {
            selectedElements[idx] = hash;
          }
        });
      } else {
        const primaryHash = materialIdToSimHash(inst.materialId);
        if (primaryHash !== null) selectedElements[0] = primaryHash;
      }
    } else if (resolved.constructionSlots.length > 0) {
      selectedElements = resolved.constructionSlots.map((slot, idx) => {
        const matId = resolveEffectiveSlotMaterialId(inst, idx, slot);
        return (
          materialIdToSimHash(matId) ??
          materialIdToSimHash(slot.defaultMaterialId) ??
          -355957251
        );
      });
    } else {
      selectedElements = [materialIdToSimHash(inst.materialId ?? def.defaultMaterialId) ?? -355957251];
    }

    const exportPrefabId = EXPORT_PREFAB_ALIASES[def.gamePrefabId] ?? def.gamePrefabId;
    const entry: BlueprintsV2BuildingEntry = {
      offset: { x: ox, y: oy },
      buildingdef: exportPrefabId,
      selected_elements: selectedElements,
    };
    if (orientation !== 0) entry.orientation = orientation;
    if (includeBuildingSettings) {
      const bd = exportWebToBuildingData(inst, def, doc);
      if (bd && bd.length > 0) entry.buildingData = bd;
    }
    outBuildings.push(entry);
  }

  // 2. Backwalls
  if (includeBackwalls) {
    for (const [key, bw] of Object.entries(doc.backwalls)) {
      const prefab = WEB_BACKWALL_TO_PREFAB[bw.defId];
      if (!prefab) continue;
      const { x, y } = parseCellKey(key);
      const fallbackMat = bw.defId === 'glass_drywall' ? 'glass' : 'igneous_rock';
      const hash = materialIdToSimHash(bw.materialId ?? fallbackMat) ?? -355957251;
      outBuildings.push({
        offset: { x, y: docH - 1 - y },
        buildingdef: prefab,
        selected_elements: [hash],
      });
    }
  }

  // 3. Conduits (5 layers)
  (['liquid', 'gas', 'power', 'automation', 'conveyor'] as ConduitLayerType[]).forEach((layer) => {
    if (!includeConduits[layer]) return;
    const cells = doc.conduits[layer];
    if (!cells) return;
    for (const [key, c] of Object.entries(cells)) {
      const prefab = WEB_CONDUIT_TO_PREFAB[c.variant];
      if (!prefab) continue;
      const { x, y } = parseCellKey(key);
      const spec = resolveConduitConstruction(c.variant);
      const selectedElements = spec.slots.map((slot, idx) => {
        const matId = idx === 0 && c.materialId ? c.materialId : slot.defaultMaterialId;
        return materialIdToSimHash(matId) ?? materialIdToSimHash(slot.defaultMaterialId) ?? -355957251;
      });
      const entry: BlueprintsV2BuildingEntry = {
        offset: { x, y: docH - 1 - y },
        buildingdef: prefab,
        selected_elements: selectedElements,
      };
      const flags = webConnectionsToOniFlags(c.connections);
      if (flags > 0) entry.flags = flags;
      outBuildings.push(entry);
    }
  });

  // 4. Text Notes -> BlueprintsV2 TextNote (type: 0)
  if (includeTextNotes && doc.notes) {
    for (const n of doc.notes) {
      outNotes.push({
        x: n.x,
        y: docH - 1 - n.y,
        type: 0,
        title: n.title || '蓝图备注',
        text: n.text,
        tinthex: NOTE_COLOR_TO_HEX[n.color ?? 'amber'],
        symbol: n.symbol ? `note_${n.symbol}` : 'note_info',
      });
    }
  }

  // 5. Liquids & Gases -> BlueprintsV2 ElementNote (type: 1, default ON per user decision)
  if (includeElementNotes) {
    for (const [key, liq] of Object.entries(doc.liquids)) {
      const hash = materialIdToSimHash(liq.materialId);
      if (hash === null) continue;
      const { x, y } = parseCellKey(key);
      outNotes.push({
        x,
        y: docH - 1 - y,
        type: 1,
        id: hash,
        mass: liq.massKg,
        temp: Math.round((getDefaultElementTempC(liq.materialId) + 273.15) * 100) / 100,
      });
    }
    if (doc.gases) {
      for (const [key, gas] of Object.entries(doc.gases)) {
        if (doc.liquids[key]) continue;
        const hash = materialIdToSimHash(gas.materialId);
        if (hash === null) continue;
        const { x, y } = parseCellKey(key);
        outNotes.push({
          x,
          y: docH - 1 - y,
          type: 1,
          id: hash,
          mass: gas.massKg,
          temp: Math.round((getDefaultElementTempC(gas.materialId) + 273.15) * 100) / 100,
        });
      }
    }
  }

  // 6. Dig commands (preserved + optional generated for liquid/gas cells)
  const digSet = new Set<string>();
  const addDigOni = (ox: number, oy: number) => {
    const k = `${ox},${oy}`;
    if (digSet.has(k)) return;
    digSet.add(k);
    outDigs.push({ x: ox, y: oy });
  };
  if (includeImportedDigCommands && doc.modDigCells) {
    for (const d of doc.modDigCells) {
      addDigOni(d.x, docH - 1 - d.y);
    }
  }
  if (generateDigCommands) {
    for (const key of Object.keys(doc.liquids)) {
      if (solidOccupiedWeb.has(key)) continue;
      const { x, y } = parseCellKey(key);
      addDigOni(x, docH - 1 - y);
    }
    if (doc.gases) {
      for (const key of Object.keys(doc.gases)) {
        if (solidOccupiedWeb.has(key)) continue;
        const { x, y } = parseCellKey(key);
        addDigOni(x, docH - 1 - y);
      }
    }
  }

  // 7. Normalize all exported ONI coordinates so minX >= 0 && minY >= 0 (required by BlueprintsV2 SanitizePositions)
  let minOniX = Number.POSITIVE_INFINITY;
  let minOniY = Number.POSITIVE_INFINITY;
  for (const b of outBuildings) {
    const bx = b.offset?.x ?? 0;
    const by = b.offset?.y ?? 0;
    if (bx < minOniX) minOniX = bx;
    if (by < minOniY) minOniY = by;
  }
  for (const n of outNotes) {
    if (n.x < minOniX) minOniX = n.x;
    if (n.y < minOniY) minOniY = n.y;
  }
  for (const d of outDigs) {
    if (d.x < minOniX) minOniX = d.x;
    if (d.y < minOniY) minOniY = d.y;
  }
  if (!Number.isFinite(minOniX)) minOniX = 0;
  if (!Number.isFinite(minOniY)) minOniY = 0;

  const shiftX = -minOniX;
  const shiftY = -minOniY;

  for (const b of outBuildings) {
    const bx = (b.offset?.x ?? 0) + shiftX;
    const by = (b.offset?.y ?? 0) + shiftY;
    if (bx === 0 && by === 0) {
      delete b.offset;
    } else {
      b.offset = {};
      if (bx !== 0) b.offset.x = bx;
      if (by !== 0) b.offset.y = by;
    }
  }
  for (const n of outNotes) {
    n.x += shiftX;
    n.y += shiftY;
  }
  for (const d of outDigs) {
    d.x += shiftX;
    d.y += shiftY;
  }

  const out: BlueprintsV2Json = {
    blueprintVersion: 3,
    friendlyname: (options.friendlyName ?? doc.name).trim() || '未命名蓝图',
    buildings: outBuildings,
    metadata: {
      ...(doc.modMetadata ?? {}),
      BPV2_LastUpdated: new Date().toISOString(),
    },
  };
  if (doc.description?.trim()) out.userdesc = doc.description.trim();
  if (outDigs.length > 0) out.digcommands = outDigs;
  if (outNotes.length > 0) out.worldNotes = outNotes;

  return out;
}

export async function exportToBlueprintsV2ClipboardString(
  doc: BlueprintDocument,
  defMap: Record<string, BlueprintBuildingDef>,
  options: BlueprintsV2ExportOptions = {},
): Promise<string> {
  const jsonObj = exportToBlueprintsV2Json(doc, defMap, options);
  return compressBlueprintsV2String(JSON.stringify(jsonObj));
}
