import type { SavedColonyState } from './colonyState';

export const BLUEPRINT_SHARE_PREFIX = 'ONI1:';
export const BLUEPRINT_COMPRESSED_SHARE_PREFIX = 'ONI2:';
export const SUPPORTED_PLANNER_VERSIONS = [
  'ONI-U60-Planner-1.0',
  'ONI-U60-Planner-1.1',
  'ONI-U60-Planner-1.2',
] as const;

export interface StateMigrationResult {
  payload: Partial<SavedColonyState>;
  migratedFrom: string;
  warnings: string[];
}

const LEGACY_BUILDING_ID_MAP: Record<string, string> = {
  biodiesel_generator: 'petroleum_generator_biodiesel',
  prehistoric_smoker: 'prehistoric_smoker_tough_meat',
  prehistoric_smoker_plywood: 'prehistoric_smoker_tough_meat',
  prehistoric_smoker_peat: 'prehistoric_smoker_tough_meat_peat',
  prehistoric_smoker_veggies: 'prehistoric_smoker_veggie_poppers',
  prehistoric_smoker_veggies_peat: 'prehistoric_smoker_veggie_poppers_peat',
};

function migrateBuildingEntries(list: unknown, warnings: string[], warnedFlag: { added: boolean }): unknown {
  if (!Array.isArray(list)) return list;
  let renamed = false;
  const out = list.map((item) => {
    if (!item || typeof item !== 'object') return item;
    const rec = item as Record<string, unknown>;
    const rawId = typeof rec.buildingId === 'string' ? rec.buildingId : '';
    const mappedId = LEGACY_BUILDING_ID_MAP[rawId];
    const nextRec: Record<string, unknown> = mappedId ? { ...rec, buildingId: mappedId } : { ...rec };
    if (mappedId) renamed = true;
    if (Array.isArray(rec.extraRecipes)) {
      nextRec.extraRecipes = rec.extraRecipes.map((slot) => {
        if (!slot || typeof slot !== 'object') return slot;
        const sRec = slot as Record<string, unknown>;
        const sid = typeof sRec.buildingId === 'string' ? sRec.buildingId : '';
        const ms = LEGACY_BUILDING_ID_MAP[sid];
        if (ms) {
          renamed = true;
          return { ...sRec, buildingId: ms };
        }
        return slot;
      });
    }
    return nextRec;
  });
  if (renamed && !warnedFlag.added) {
    warnedFlag.added = true;
    warnings.push('已将已移除/修正的旧版建筑配方 ID 自动迁移为原版对应配方。');
  }
  return out;
}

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

async function pipeBytesThroughStream(
  bytes: Uint8Array,
  stream: TransformStream<Uint8Array, Uint8Array>,
): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  const writePromise = writer.write(bytes).then(() => writer.close());
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let totalLen = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        totalLen += value.byteLength;
      }
    }
    await writePromise;
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return merged;
}

export function supportsNativeDeflateStream(): boolean {
  return (
    typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined'
  );
}

/**
 * Encode a colony/blueprint JSON object into a compact single-line share code (`ONI1:<base64url>`).
 */
export function encodeBlueprintShareCode(payload: Record<string, unknown>): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  return `${BLUEPRINT_SHARE_PREFIX}${bytesToBase64Url(bytes)}`;
}

/**
 * Encode a colony/blueprint JSON object into a deflate-compressed share code (`ONI2:<base64url>`).
 * Automatically falls back to uncompressed `ONI1:` if native CompressionStream is unavailable
 * or if compression does not reduce size.
 */
export async function encodeBlueprintShareCodeAsync(
  payload: Record<string, unknown>,
): Promise<string> {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  const plainCode = `${BLUEPRINT_SHARE_PREFIX}${bytesToBase64Url(bytes)}`;
  if (!supportsNativeDeflateStream()) {
    return plainCode;
  }
  try {
    const compressed = await pipeBytesThroughStream(
      bytes,
      new CompressionStream('deflate-raw') as unknown as TransformStream<Uint8Array, Uint8Array>,
    );
    const compressedCode = `${BLUEPRINT_COMPRESSED_SHARE_PREFIX}${bytesToBase64Url(compressed)}`;
    return compressedCode.length < plainCode.length ? compressedCode : plainCode;
  } catch {
    return plainCode;
  }
}

/**
 * Decode an uncompressed blueprint share code (`ONI1:<base64url>`) back into a plain object.
 */
export function decodeBlueprintShareCode(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith(BLUEPRINT_SHARE_PREFIX)) return null;
  const body = trimmed.slice(BLUEPRINT_SHARE_PREFIX.length).replace(/\s+/g, '');
  if (!body) return null;
  const bytes = base64UrlToBytes(body);
  const json = new TextDecoder().decode(bytes);
  const parsed = JSON.parse(json);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }
  return parsed as Record<string, unknown>;
}

/**
 * Decode either an uncompressed `ONI1:` or deflate-compressed `ONI2:` share code.
 */
export async function decodeBlueprintShareCodeAsync(
  raw: string,
): Promise<Record<string, unknown> | null> {
  const trimmed = raw.trim();
  if (trimmed.startsWith(BLUEPRINT_SHARE_PREFIX)) {
    return decodeBlueprintShareCode(trimmed);
  }
  if (!trimmed.startsWith(BLUEPRINT_COMPRESSED_SHARE_PREFIX)) return null;
  const body = trimmed.slice(BLUEPRINT_COMPRESSED_SHARE_PREFIX.length).replace(/\s+/g, '');
  if (!body || !supportsNativeDeflateStream()) return null;
  const compressedBytes = base64UrlToBytes(body);
  const decompressed = await pipeBytesThroughStream(
    compressedBytes,
    new DecompressionStream('deflate-raw') as unknown as TransformStream<Uint8Array, Uint8Array>,
  );
  const json = new TextDecoder().decode(decompressed);
  const parsed = JSON.parse(json);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }
  return parsed as Record<string, unknown>;
}

/**
 * Parse either raw JSON text or an uncompressed `ONI1:` share code synchronously.
 */
export function parsePlannerImportText(
  raw: string,
):
  | { ok: true; data: Record<string, unknown>; format: 'json' | 'share_code' }
  | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: '请先粘贴配置 JSON 或分享码内容。' };
  }
  try {
    if (trimmed.startsWith(BLUEPRINT_COMPRESSED_SHARE_PREFIX)) {
      return {
        ok: false,
        error: '检测到压缩分享码（ONI2:），请使用异步导入入口解析。',
      };
    }
    if (trimmed.startsWith(BLUEPRINT_SHARE_PREFIX)) {
      const decoded = decodeBlueprintShareCode(trimmed);
      if (!decoded) {
        return { ok: false, error: '蓝图分享码格式无效或已损坏。' };
      }
      return { ok: true, data: decoded, format: 'share_code' };
    }
    const parsed = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: '配置必须为合法的 JSON 对象。' };
    }
    return { ok: true, data: parsed as Record<string, unknown>, format: 'json' };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? `解析错误：${e.message}` : '配置格式解析失败。',
    };
  }
}

/**
 * Parse raw JSON text, `ONI1:` share code, or deflate-compressed `ONI2:` share code.
 */
export async function parsePlannerImportTextAsync(
  raw: string,
): Promise<
  | { ok: true; data: Record<string, unknown>; format: 'json' | 'share_code' }
  | { ok: false; error: string }
> {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: '请先粘贴配置 JSON 或分享码内容。' };
  }
  try {
    if (trimmed.startsWith(BLUEPRINT_COMPRESSED_SHARE_PREFIX)) {
      if (!supportsNativeDeflateStream()) {
        return { ok: false, error: '当前运行环境不支持 ONI2 压缩分享码解压，请改用 JSON 导入。' };
      }
      const decoded = await decodeBlueprintShareCodeAsync(trimmed);
      if (!decoded) {
        return { ok: false, error: '压缩蓝图分享码（ONI2:）格式无效或已损坏。' };
      }
      return { ok: true, data: decoded, format: 'share_code' };
    }
    return parsePlannerImportText(trimmed);
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? `解析错误：${e.message}` : '配置格式解析失败。',
    };
  }
}

/**
 * Versioned state migration pipeline for ONI-U60-Planner payloads (v1.0 -> v1.1 -> v1.2).
 * Always preserves unknown forward-compatible fields while normalizing legacy shapes,
 * including multi-map building arrays (`maps[*].buildings`).
 */
export function migrateRawColonyPayload(
  raw: Record<string, unknown> | Partial<SavedColonyState> | null | undefined,
): StateMigrationResult {
  if (!raw || typeof raw !== 'object') {
    return { payload: {}, migratedFrom: 'none', warnings: [] };
  }
  const src = raw as Record<string, unknown>;
  const warnings: string[] = [];
  const rawVersion = typeof src.version === 'string' ? src.version : 'ONI-U60-Planner-1.0';
  const warnedLegacyBld = { added: false };

  const next: Record<string, unknown> = { ...src };

  // v1.0 -> v1.1: normalize missing multi-map & plants toggles & stochastic yield mode
  if (rawVersion === 'ONI-U60-Planner-1.0') {
    if (!Array.isArray(next.plants)) {
      next.plants = [];
    }
    if (typeof next.includePlantsInLoop !== 'boolean') {
      next.includePlantsInLoop =
        typeof next.includeRanchesInLoop === 'boolean' ? next.includeRanchesInLoop : true;
    }
    warnings.push('已从 v1.0 存档自动迁移为当前格式。');
  }

  // v1.1 -> v1.2: ensure stochasticYieldMode & base DLC invariant
  if (
    next.stochasticYieldMode !== 'conservative' &&
    next.stochasticYieldMode !== 'expected' &&
    next.stochasticYieldMode !== 'optimistic'
  ) {
    next.stochasticYieldMode = 'expected';
  }

  if (Array.isArray(next.enabledDlcs)) {
    const dlcList = next.enabledDlcs.filter((d): d is string => typeof d === 'string');
    if (!dlcList.includes('base')) {
      dlcList.unshift('base');
    }
    next.enabledDlcs = Array.from(new Set(dlcList));
  }

  // Normalize top-level buildings legacy IDs
  if (Array.isArray(next.buildings)) {
    next.buildings = migrateBuildingEntries(next.buildings, warnings, warnedLegacyBld);
  }

  // Normalize multi-map profile buildings legacy IDs (`maps[*].buildings`)
  if (Array.isArray(next.maps)) {
    next.maps = next.maps.map((mapItem) => {
      if (!mapItem || typeof mapItem !== 'object') return mapItem;
      const mRec = mapItem as Record<string, unknown>;
      if (!Array.isArray(mRec.buildings)) return mapItem;
      return {
        ...mRec,
        buildings: migrateBuildingEntries(mRec.buildings, warnings, warnedLegacyBld),
      };
    });
  }

  // Normalize customModules legacy defaults (missing presetFlows/extraBom/geysers/plants/critters)
  if (Array.isArray(next.customModules)) {
    next.customModules = next.customModules.map((mod) => {
      if (!mod || typeof mod !== 'object') return mod;
      const m = mod as Record<string, unknown>;
      return {
        ...m,
        buildings: Array.isArray(m.buildings)
          ? migrateBuildingEntries(m.buildings, warnings, warnedLegacyBld)
          : [],
        critters: Array.isArray(m.critters) ? m.critters : [],
        plants: Array.isArray(m.plants) ? m.plants : [],
        geysers: Array.isArray(m.geysers) ? m.geysers : [],
        extraBom: Array.isArray(m.extraBom) ? m.extraBom : [],
        presetFlows: Array.isArray(m.presetFlows) ? m.presetFlows : [],
      };
    });
  }

  return {
    payload: next as Partial<SavedColonyState>,
    migratedFrom: rawVersion,
    warnings,
  };
}
