import type {
  BlueprintBackwallCell,
  BlueprintBuildingInstance,
  BlueprintConduitCell,
  BlueprintCritterInstance,
  BlueprintDocument,
  BlueprintGasCell,
  BlueprintLiquidCell,
  BlueprintNoteColor,
  BlueprintNoteInstance,
  BlueprintPlantInstance,
  BlueprintPresetCategory,
  BlueprintRotation,
  ConduitLayerType,
  ConduitVariantId,
  LiquidFillLevel,
} from '../../types/blueprint';
import { supportsNativeDeflateStream } from '../../shell/stateMigrations';
import { BLUEPRINT_MAX_HEIGHT, BLUEPRINT_MAX_WIDTH } from './geometry';

export const SINGLE_BLUEPRINT_PREFIX_PLAIN = 'ONIBP1:';
export const SINGLE_BLUEPRINT_PREFIX_COMPRESSED = 'ONIBP2:';

const VALID_ROTATIONS = new Set<number>([0, 90, 180, 270]);
const VALID_CONDUIT_LAYERS: ConduitLayerType[] = [
  'liquid',
  'gas',
  'power',
  'automation',
  'conveyor',
];
const VALID_FILL_LEVELS = new Set<LiquidFillLevel>(['drop', 'half', 'full']);
const VALID_NOTE_COLORS = new Set<BlueprintNoteColor>([
  'cyan',
  'amber',
  'emerald',
  'rose',
  'violet',
  'slate',
]);
const VALID_NOTE_SYMBOLS = new Set([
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
const VALID_PRESET_CATEGORIES = new Set<BlueprintPresetCategory>([
  'oxygen_thermal',
  'farming',
  'ranching',
  'industry',
  'volcano_nuclear',
]);

function bytesToBase64Url(bytes: Uint8Array): string {
  let b64: string;
  if (typeof Buffer !== 'undefined') {
    b64 = Buffer.from(bytes).toString('base64');
  } else {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    b64 = btoa(binary);
  }
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const b64 = padded + '='.repeat(padLen);
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function pipeStream(
  bytes: Uint8Array,
  stream: TransformStream<Uint8Array, Uint8Array>,
): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  const writePromise = writer.write(bytes).then(() => writer.close());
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

export function createEmptyConduits(): Record<
  ConduitLayerType,
  Record<string, BlueprintConduitCell>
> {
  return {
    liquid: {},
    gas: {},
    power: {},
    automation: {},
    conveyor: {},
  };
}

export function createBlankBlueprintDocument(
  name = '未命名模块蓝图',
  width = 36,
  height = 24,
  linkedModuleId?: string | null,
): BlueprintDocument {
  return {
    id: `bp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    width,
    height,
    linkedModuleId: linkedModuleId ?? null,
    liquidLockEnclosesRoom: true,
    buildings: [],
    backwalls: {},
    liquids: {},
    conduits: createEmptyConduits(),
    roomCritterPrefs: {},
    updatedAt: Date.now(),
  };
}

export function sanitizeBlueprintDocument(
  raw: unknown,
  fallbackName = '导入的蓝图',
): BlueprintDocument | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const width =
    typeof r.width === 'number' && Number.isFinite(r.width)
      ? Math.max(8, Math.min(BLUEPRINT_MAX_WIDTH, Math.round(r.width)))
      : 36;
  const height =
    typeof r.height === 'number' && Number.isFinite(r.height)
      ? Math.max(8, Math.min(BLUEPRINT_MAX_HEIGHT, Math.round(r.height)))
      : 24;

  const buildings: BlueprintBuildingInstance[] = [];
  const seenUids = new Set<string>();
  if (Array.isArray(r.buildings)) {
    r.buildings.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const b = item as Record<string, unknown>;
      if (typeof b.defId !== 'string' || !b.defId) return;
      const x = typeof b.x === 'number' && Number.isFinite(b.x) ? Math.round(b.x) : 0;
      const y = typeof b.y === 'number' && Number.isFinite(b.y) ? Math.round(b.y) : 0;
      const rot = (VALID_ROTATIONS.has(Number(b.rotation)) ? Number(b.rotation) : 0) as BlueprintRotation;
      let uid = typeof b.uid === 'string' && b.uid ? b.uid : `b-${idx}-${Date.now()}`;
      while (seenUids.has(uid)) uid = `${uid}-${idx}`;
      seenUids.add(uid);
      const modOriginal =
        b.modOriginal && typeof b.modOriginal === 'object' && !Array.isArray(b.modOriginal)
          ? (b.modOriginal as BlueprintBuildingInstance['modOriginal'])
          : undefined;
      const storageFilterTags = Array.isArray(b.storageFilterTags)
        ? Array.from(
            new Set(
              b.storageFilterTags
                .filter((t): t is string => typeof t === 'string')
                .map((t) => t.trim())
                .filter(Boolean),
            ),
          )
        : undefined;
      const materialIds = Array.isArray(b.materialIds)
        ? b.materialIds.filter((m): m is string => typeof m === 'string')
        : undefined;
      const recipeQueue = Array.isArray(b.recipeQueue)
        ? b.recipeQueue
            .filter(
              (item): item is Record<string, unknown> =>
                Boolean(item) && typeof item === 'object' && typeof (item as Record<string, unknown>).catalogBuildingId === 'string',
            )
            .map((item, idx) => ({
              id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `rq_${idx}`,
              catalogBuildingId: String(item.catalogBuildingId),
              mode: item.mode === 'count' ? ('count' as const) : ('forever' as const),
              count:
                typeof item.count === 'number' && Number.isFinite(item.count)
                  ? Math.max(1, Math.min(999, Math.round(item.count)))
                  : 1,
              enabled: typeof item.enabled === 'boolean' ? item.enabled : undefined,
            }))
        : undefined;
      buildings.push({
        uid,
        defId: b.defId,
        catalogBuildingId: typeof b.catalogBuildingId === 'string' ? b.catalogBuildingId : undefined,
        recipeQueue: recipeQueue && recipeQueue.length > 0 ? recipeQueue : undefined,
        x,
        y,
        rotation: rot,
        flippedX: Boolean(b.flippedX) || undefined,
        isOpen: Boolean(b.isOpen) || undefined,
        materialId: typeof b.materialId === 'string' ? b.materialId : undefined,
        materialIds: materialIds && materialIds.length > 0 ? materialIds : undefined,
        note: typeof b.note === 'string' ? b.note : undefined,
        plantedSeedId:
          typeof b.plantedSeedId === 'string' && b.plantedSeedId.trim()
            ? b.plantedSeedId.trim()
            : undefined,
        plantedFilterTag:
          typeof b.plantedFilterTag === 'string' && b.plantedFilterTag.trim()
            ? b.plantedFilterTag.trim()
            : undefined,
        autoReplacePlant: Boolean(b.autoReplacePlant) || undefined,
        boundGeyserInstanceId:
          typeof b.boundGeyserInstanceId === 'string' && b.boundGeyserInstanceId.trim()
            ? b.boundGeyserInstanceId.trim()
            : undefined,
        storageFilterTags:
          storageFilterTags && storageFilterTags.length > 0 ? storageFilterTags : undefined,
        automationOnly: typeof b.automationOnly === 'boolean' ? b.automationOnly : undefined,
        onlyFetchMarkedItems: Boolean(b.onlyFetchMarkedItems) || undefined,
        modPrefabId: typeof b.modPrefabId === 'string' ? b.modPrefabId : undefined,
        modOriginal,
      });
    });
  }

  const backwalls: Record<string, BlueprintBackwallCell> = {};
  if (r.backwalls && typeof r.backwalls === 'object' && !Array.isArray(r.backwalls)) {
    for (const [k, v] of Object.entries(r.backwalls as Record<string, unknown>)) {
      if (!v || typeof v !== 'object') continue;
      const cell = v as Record<string, unknown>;
      if (
        cell.defId === 'drywall' ||
        cell.defId === 'glass_drywall' ||
        cell.defId === 'tempshift_plate' ||
        cell.defId === 'pixel_pack'
      ) {
        backwalls[k] = {
          defId: cell.defId,
          materialId: typeof cell.materialId === 'string' ? cell.materialId : undefined,
        };
      }
    }
  }

  const liquids: Record<string, BlueprintLiquidCell> = {};
  if (r.liquids && typeof r.liquids === 'object' && !Array.isArray(r.liquids)) {
    for (const [k, v] of Object.entries(r.liquids as Record<string, unknown>)) {
      if (!v || typeof v !== 'object') continue;
      const cell = v as Record<string, unknown>;
      if (typeof cell.materialId !== 'string' || !cell.materialId) continue;
      const massKg =
        typeof cell.massKg === 'number' && Number.isFinite(cell.massKg) && cell.massKg > 0
          ? cell.massKg
          : 1000;
      const fillLevel: LiquidFillLevel = VALID_FILL_LEVELS.has(cell.fillLevel as LiquidFillLevel)
        ? (cell.fillLevel as LiquidFillLevel)
        : massKg < 5
          ? 'drop'
          : massKg < 500
            ? 'half'
            : 'full';
      liquids[k] = {
        materialId: cell.materialId,
        massKg,
        fillLevel,
      };
    }
  }

  const gases: Record<string, BlueprintGasCell> = {};
  if (r.gases && typeof r.gases === 'object' && !Array.isArray(r.gases)) {
    for (const [k, v] of Object.entries(r.gases as Record<string, unknown>)) {
      if (!v || typeof v !== 'object') continue;
      // ONI single-element-per-cell rule: liquid and gas cannot coexist in the same cell
      if (liquids[k]) continue;
      const cell = v as Record<string, unknown>;
      if (typeof cell.materialId !== 'string' || !cell.materialId) continue;
      const massKg =
        typeof cell.massKg === 'number' && Number.isFinite(cell.massKg) && cell.massKg > 0
          ? cell.massKg
          : 1.5;
      gases[k] = { materialId: cell.materialId, massKg };
    }
  }

  const conduits = createEmptyConduits();
  if (r.conduits && typeof r.conduits === 'object' && !Array.isArray(r.conduits)) {
    const rawConduits = r.conduits as Record<string, unknown>;
    for (const layer of VALID_CONDUIT_LAYERS) {
      const layerRaw = rawConduits[layer];
      if (!layerRaw || typeof layerRaw !== 'object' || Array.isArray(layerRaw)) continue;
      for (const [k, v] of Object.entries(layerRaw as Record<string, unknown>)) {
        if (!v || typeof v !== 'object') continue;
        const c = v as Record<string, unknown>;
        if (typeof c.variant !== 'string' || !c.variant) continue;
        conduits[layer][k] = {
          variant: c.variant as ConduitVariantId,
          materialId: typeof c.materialId === 'string' ? c.materialId : undefined,
          connections:
            typeof c.connections === 'number' && Number.isFinite(c.connections)
              ? c.connections & 15
              : 0,
        };
      }
    }
  }

  const plants: BlueprintPlantInstance[] = [];
  if (Array.isArray(r.plants)) {
    const seen = new Set<string>();
    r.plants.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const p = item as Record<string, unknown>;
      if (typeof p.plantId !== 'string' || !p.plantId) return;
      let uid = typeof p.uid === 'string' && p.uid ? p.uid : `pl-${idx}-${Date.now()}`;
      while (seen.has(uid)) uid = `${uid}-${idx}`;
      seen.add(uid);
      plants.push({
        uid,
        plantId: p.plantId,
        x: typeof p.x === 'number' && Number.isFinite(p.x) ? Math.round(p.x) : 0,
        y: typeof p.y === 'number' && Number.isFinite(p.y) ? Math.round(p.y) : 0,
        hanging: Boolean(p.hanging) || undefined,
        wild: Boolean(p.wild) || undefined,
        note: typeof p.note === 'string' ? p.note : undefined,
      });
    });
  }

  const critters: BlueprintCritterInstance[] = [];
  if (Array.isArray(r.critters)) {
    const seen = new Set<string>();
    r.critters.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const c = item as Record<string, unknown>;
      if (typeof c.critterId !== 'string' || !c.critterId) return;
      let uid = typeof c.uid === 'string' && c.uid ? c.uid : `cr-${idx}-${Date.now()}`;
      while (seen.has(uid)) uid = `${uid}-${idx}`;
      seen.add(uid);
      critters.push({
        uid,
        critterId: c.critterId,
        x: typeof c.x === 'number' && Number.isFinite(c.x) ? Math.round(c.x) : 0,
        y: typeof c.y === 'number' && Number.isFinite(c.y) ? Math.round(c.y) : 0,
        flippedX: Boolean(c.flippedX) || undefined,
        note: typeof c.note === 'string' ? c.note : undefined,
      });
    });
  }

  const notes: BlueprintNoteInstance[] = [];
  if (Array.isArray(r.notes)) {
    const seen = new Set<string>();
    r.notes.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const n = item as Record<string, unknown>;
      const text = typeof n.text === 'string' ? n.text.trim().slice(0, 120) : '';
      if (!text) return;
      let uid = typeof n.uid === 'string' && n.uid ? n.uid : `nt-${idx}-${Date.now()}`;
      while (seen.has(uid)) uid = `${uid}-${idx}`;
      seen.add(uid);
      const color = VALID_NOTE_COLORS.has(n.color as BlueprintNoteColor)
        ? (n.color as BlueprintNoteColor)
        : undefined;
      const symbol =
        typeof n.symbol === 'string' && VALID_NOTE_SYMBOLS.has(n.symbol)
          ? (n.symbol as BlueprintNoteInstance['symbol'])
          : undefined;
      const title = typeof n.title === 'string' && n.title.trim() ? n.title.trim().slice(0, 48) : undefined;
      notes.push({
        uid,
        x: typeof n.x === 'number' && Number.isFinite(n.x) ? Math.round(n.x) : 0,
        y: typeof n.y === 'number' && Number.isFinite(n.y) ? Math.round(n.y) : 0,
        title,
        text,
        color,
        symbol,
      });
    });
  }

  const roomCritterPrefs: Record<string, string> = {};
  if (
    r.roomCritterPrefs &&
    typeof r.roomCritterPrefs === 'object' &&
    !Array.isArray(r.roomCritterPrefs)
  ) {
    for (const [k, v] of Object.entries(r.roomCritterPrefs as Record<string, unknown>)) {
      if (typeof v === 'string' && v) roomCritterPrefs[k] = v;
    }
  }

  return {
    id:
      typeof r.id === 'string' && r.id
        ? r.id
        : `bp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: typeof r.name === 'string' && r.name.trim() ? r.name.trim() : fallbackName,
    description: typeof r.description === 'string' ? r.description : undefined,
    folder: typeof r.folder === 'string' && r.folder.trim() ? r.folder.trim() : undefined,
    modDigCells: Array.isArray(r.modDigCells)
      ? r.modDigCells
          .filter(
            (d): d is { x: number; y: number } =>
              Boolean(d) && typeof d === 'object' && Number.isFinite((d as { x?: unknown }).x) && Number.isFinite((d as { y?: unknown }).y),
          )
          .map((d) => ({ x: Math.round(d.x), y: Math.round(d.y) }))
      : undefined,
    modMetadata:
      r.modMetadata && typeof r.modMetadata === 'object' && !Array.isArray(r.modMetadata)
        ? (Object.fromEntries(
            Object.entries(r.modMetadata as Record<string, unknown>).filter(([, v]) => typeof v === 'string'),
          ) as Record<string, string>)
        : undefined,
    presetCategory: VALID_PRESET_CATEGORIES.has(r.presetCategory as BlueprintPresetCategory)
      ? (r.presetCategory as BlueprintPresetCategory)
      : undefined,
    presetSubtitle: typeof r.presetSubtitle === 'string' ? r.presetSubtitle : undefined,
    presetOrder:
      typeof r.presetOrder === 'number' && Number.isFinite(r.presetOrder)
        ? r.presetOrder
        : undefined,
    presetSource: typeof r.presetSource === 'string' ? r.presetSource : undefined,
    alternateVariantFromY:
      typeof r.alternateVariantFromY === 'number' && Number.isFinite(r.alternateVariantFromY)
        ? Math.max(0, Math.floor(r.alternateVariantFromY))
        : undefined,
    width,
    height,
    linkedModuleId: typeof r.linkedModuleId === 'string' ? r.linkedModuleId : null,
    liquidLockEnclosesRoom:
      typeof r.liquidLockEnclosesRoom === 'boolean' ? r.liquidLockEnclosesRoom : true,
    buildings,
    backwalls,
    liquids,
    gases: Object.keys(gases).length > 0 ? gases : undefined,
    conduits,
    plants: plants.length > 0 ? plants : undefined,
    critters: critters.length > 0 ? critters : undefined,
    notes: notes.length > 0 ? notes : undefined,
    roomCritterPrefs,
    updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : Date.now(),
  };
}

export function isSingleBlueprintShareCode(raw: string): boolean {
  const t = raw.trim();
  return (
    t.startsWith(SINGLE_BLUEPRINT_PREFIX_PLAIN) ||
    t.startsWith(SINGLE_BLUEPRINT_PREFIX_COMPRESSED)
  );
}

export function encodeSingleBlueprintShareCode(doc: BlueprintDocument): string {
  const payload = { kind: 'oni_blueprint_v1', blueprint: doc };
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  return `${SINGLE_BLUEPRINT_PREFIX_PLAIN}${bytesToBase64Url(bytes)}`;
}

export async function encodeSingleBlueprintShareCodeAsync(
  doc: BlueprintDocument,
): Promise<string> {
  const payload = { kind: 'oni_blueprint_v1', blueprint: doc };
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  const plain = `${SINGLE_BLUEPRINT_PREFIX_PLAIN}${bytesToBase64Url(bytes)}`;
  if (!supportsNativeDeflateStream()) return plain;
  try {
    const compressed = await pipeStream(
      bytes,
      new CompressionStream('deflate-raw') as unknown as TransformStream<Uint8Array, Uint8Array>,
    );
    const code = `${SINGLE_BLUEPRINT_PREFIX_COMPRESSED}${bytesToBase64Url(compressed)}`;
    return code.length < plain.length ? code : plain;
  } catch {
    return plain;
  }
}

export async function decodeSingleBlueprintShareCodeAsync(
  raw: string,
): Promise<{ ok: true; blueprint: BlueprintDocument } | { ok: false; error: string }> {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: '请先粘贴蓝图分享码（ONIBP2: / ONIBP1:）或蓝图 JSON。' };
  }
  try {
    let parsedObj: Record<string, unknown> | null = null;
    if (trimmed.startsWith(SINGLE_BLUEPRINT_PREFIX_COMPRESSED)) {
      if (!supportsNativeDeflateStream()) {
        return { ok: false, error: '当前环境不支持 ONIBP2 压缩解压，请改用 ONIBP1 或 JSON 导入。' };
      }
      const body = trimmed.slice(SINGLE_BLUEPRINT_PREFIX_COMPRESSED.length).replace(/\s+/g, '');
      const decompressed = await pipeStream(
        base64UrlToBytes(body),
        new DecompressionStream('deflate-raw') as unknown as TransformStream<Uint8Array, Uint8Array>,
      );
      parsedObj = JSON.parse(new TextDecoder().decode(decompressed)) as Record<string, unknown>;
    } else if (trimmed.startsWith(SINGLE_BLUEPRINT_PREFIX_PLAIN)) {
      const body = trimmed.slice(SINGLE_BLUEPRINT_PREFIX_PLAIN.length).replace(/\s+/g, '');
      const json = new TextDecoder().decode(base64UrlToBytes(body));
      parsedObj = JSON.parse(json) as Record<string, unknown>;
    } else {
      parsedObj = JSON.parse(trimmed) as Record<string, unknown>;
    }

    const candidate =
      parsedObj && typeof parsedObj === 'object' && 'blueprint' in parsedObj
        ? (parsedObj as { blueprint: unknown }).blueprint
        : parsedObj;

    const bp = sanitizeBlueprintDocument(candidate);
    if (!bp) {
      return { ok: false, error: '蓝图数据结构无效，请检查是否完整复制了分享码。' };
    }
    // Give imported copy a fresh ID to avoid colliding with existing blueprints
    bp.id = `bp-imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    return { ok: true, blueprint: bp };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? `蓝图分享码解析失败：${e.message}` : '蓝图分享码格式无效。',
    };
  }
}
