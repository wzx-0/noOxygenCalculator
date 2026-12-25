import type { BlueprintUserPrefs } from '../types/blueprint';
import type { ThemePreference } from '../types/oni';
import { type SavedColonyState, sanitizeLoadedColonyState } from './colonyState';

export const CLOUD_SYNC_SCHEMA_VERSION = 1;
export const CLOUD_META_KEY = 'oni_sync_v1_meta';
export const CLOUD_CHUNK_PREFIX = 'oni_sync_v1_';
/** Stay safely below Heybox cloud.storage 16KB (16384 UTF-8 bytes) value limit */
export const CLOUD_CHUNK_MAX_BYTES = 14800;
/** Up to 30 chunks per slot allows A/B atomic double-buffering within the 64-key quota (60 + 1 meta <= 64) */
export const CLOUD_DUAL_SLOT_MAX_CHUNKS = 30;
/** Single-slot fallback supports up to 60 chunks (~888 KB JSON) within the 64-key quota */
export const CLOUD_SINGLE_SLOT_MAX_CHUNKS = 60;

export type CloudStorageSlot = 'a' | 'b' | 's';

export interface CloudKvBackend {
  getStorage: (key: string) => Promise<string | undefined>;
  setStorage: (key: string, value: string) => Promise<void>;
  getKeys: () => Promise<string[]>;
  removeItem: (key: string) => Promise<void>;
}

export interface CloudSyncMeta {
  v: 1;
  slot: CloudStorageSlot;
  count: number;
  rev: number;
  updatedAt: number;
  deviceId: string;
  hash: string;
  bytes: number;
}

export interface CloudSyncPayload {
  schemaVersion: 1;
  updatedAt: number;
  deviceId: string;
  colony: SavedColonyState;
  themePref?: ThemePreference;
  blueprintPrefs?: Partial<BlueprintUserPrefs>;
}

export interface LocalSyncMeta {
  /** Whether the user has ever persisted a real save on this device/account */
  hasLocalSave: boolean;
  localUpdatedAt: number;
  localHash: string;
  lastSyncedRev: number;
  lastSyncedHash: string;
  lastSyncedAt: number;
}

export interface SnapshotSummary {
  updatedAt: number;
  mapCount: number;
  buildingCount: number;
  moduleCount: number;
  blueprintCount: number;
  deviceId?: string;
}

export type CloudSyncStatus =
  | 'disabled'
  | 'unauthenticated'
  | 'unsupported'
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'pending'
  | 'conflict'
  | 'error';

export interface CloudSyncConflictInfo {
  localSummary: SnapshotSummary;
  remoteSummary: SnapshotSummary;
  remotePayload: CloudSyncPayload;
  remoteMeta: CloudSyncMeta;
}

export interface CloudSyncUiState {
  status: CloudSyncStatus;
  lastSyncedAt: number | null;
  errorMessage?: string | null;
  conflict?: CloudSyncConflictInfo | null;
  onSyncNow: () => void;
  onResolveConflict?: (choice: 'remote' | 'local') => void;
  onDismissConflict?: () => void;
}

export type CloudSyncDecision = 'noop' | 'pull' | 'push' | 'conflict';

export type CloudSyncErrorKind =
  | 'unauthorized'
  | 'version_conflict'
  | 'rate_limited'
  | 'quota_exceeded'
  | 'unsupported'
  | 'too_large'
  | 'corrupted'
  | 'network';

export interface ClassifiedCloudError {
  kind: CloudSyncErrorKind;
  code: string;
  message: string;
}

export function extractSdkErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = (err as { code?: unknown }).code;
    if (typeof code === 'string' && code.trim()) {
      return code.trim();
    }
  }
  return '';
}

export function classifyCloudSyncError(err: unknown): ClassifiedCloudError {
  const code = extractSdkErrorCode(err);
  switch (code) {
    case 'UNAUTHORIZED':
      return {
        kind: 'unauthorized',
        code,
        message: '请先登录小黑盒客户端后启用跨端云同步',
      };
    case 'VERSION_CONFLICT':
      return {
        kind: 'version_conflict',
        code,
        message: '检测到另一台设备刚刚更新了云端存档',
      };
    case 'RATE_LIMITED':
    case 'RATE_LIMITED_BY_RUNTIME':
      return {
        kind: 'rate_limited',
        code,
        message: '云同步请求过于频繁，稍后将自动重试',
      };
    case 'STORAGE_QUOTA_EXCEEDED':
      return {
        kind: 'quota_exceeded',
        code,
        message: '云端存储配额已满，请精简部分历史蓝图或通过 JSON 导出备份',
      };
    case 'METHOD_NOT_FOUND':
    case 'METHOD_FORBIDDEN':
    case 'PERMISSION_DENIED':
    case 'PERMISSION_NOT_IN_SNAPSHOT':
    case 'REQUEST_UNSUPPORTED':
    case 'RUNTIME_UNAVAILABLE':
      return {
        kind: 'unsupported',
        code,
        message: '当前客户端版本暂不支持云同步，已自动切换为本机保存',
      };
    default:
      return {
        kind: 'network',
        code: code || 'UNKNOWN',
        message: '云端连接暂时不可用，存档已安全保存在本机',
      };
  }
}

export function utf8ByteLength(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code <= 0x7f) {
      bytes += 1;
    } else if (code <= 0x7ff) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        i += 1;
      } else {
        bytes += 3;
      }
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

/**
 * Split a string into chunks strictly bounded by `maxBytes` in UTF-8 without splitting
 * surrogate pairs. Concatenating the returned chunks reproduces `text` losslessly.
 */
export function splitUtf8String(text: string, maxBytes: number = CLOUD_CHUNK_MAX_BYTES): string[] {
  if (maxBytes < 4) {
    throw new Error('maxBytes must be at least 4 to fit any single Unicode scalar value');
  }
  if (!text) return [''];
  const chunks: string[] = [];
  let start = 0;
  let currentBytes = 0;

  for (let i = 0; i < text.length; ) {
    const code = text.charCodeAt(i);
    let step = 1;
    let charBytes = 3;
    if (code <= 0x7f) {
      charBytes = 1;
    } else if (code <= 0x7ff) {
      charBytes = 2;
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        step = 2;
        charBytes = 4;
      }
    }

    if (currentBytes + charBytes > maxBytes && i > start) {
      chunks.push(text.slice(start, i));
      start = i;
      currentBytes = 0;
    }
    currentBytes += charBytes;
    i += step;
  }

  if (start < text.length) {
    chunks.push(text.slice(start));
  }
  return chunks;
}

/**
 * Fast, deterministic, platform-independent 64-bit FNV-1a-style content fingerprint.
 */
export function computeSyncContentHash(input: {
  colony: SavedColonyState;
  themePref?: ThemePreference;
  blueprintPrefs?: Partial<BlueprintUserPrefs>;
}): string {
  const normalizedColony = sanitizeLoadedColonyState(input.colony);
  const canonical = JSON.stringify({
    colony: normalizedColony,
    themePref: input.themePref ?? 'system',
    blueprintPrefs: input.blueprintPrefs ?? null,
  });
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < canonical.length; i++) {
    const c = canonical.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + ((i & 0xff) << 8);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `v1_${hex1}${hex2}_${canonical.length}`;
}

export function getCloudChunkKey(slot: CloudStorageSlot, index: number): string {
  return `${CLOUD_CHUNK_PREFIX}${slot}_${index}`;
}

export function summarizeColonySnapshot(
  colony: SavedColonyState,
  updatedAt: number,
  deviceId?: string,
): SnapshotSummary {
  const maps = Array.isArray(colony.maps) ? colony.maps : [];
  const totalBuildings =
    maps.length > 0
      ? maps.reduce((sum, m) => sum + (Array.isArray(m.buildings) ? m.buildings.length : 0), 0)
      : Array.isArray(colony.buildings)
        ? colony.buildings.length
        : 0;
  return {
    updatedAt,
    mapCount: Math.max(1, maps.length),
    buildingCount: totalBuildings,
    moduleCount: Array.isArray(colony.customModules) ? colony.customModules.length : 0,
    blueprintCount: Array.isArray(colony.blueprints) ? colony.blueprints.length : 0,
    deviceId,
  };
}

export function decideCloudSyncAction(input: {
  hasLocalSave: boolean;
  localHash: string;
  lastSyncedRev: number;
  lastSyncedHash: string;
  remoteMeta: CloudSyncMeta | null;
}): CloudSyncDecision {
  const { hasLocalSave, localHash, lastSyncedRev, lastSyncedHash, remoteMeta } = input;

  if (!remoteMeta) {
    return hasLocalSave ? 'push' : 'noop';
  }

  if (remoteMeta.hash === localHash) {
    return 'noop';
  }

  if (!hasLocalSave) {
    return 'pull';
  }

  const localDirty = !lastSyncedHash || localHash !== lastSyncedHash;
  const remoteChanged = lastSyncedRev === 0 || remoteMeta.rev !== lastSyncedRev;

  if (!localDirty && remoteChanged) {
    return 'pull';
  }

  if (localDirty && !remoteChanged) {
    return 'push';
  }

  // Both sides diverged independently (or first-time sync where both this device and cloud have distinct saves)
  return 'conflict';
}

function parseCloudMeta(raw: string | undefined): CloudSyncMeta | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CloudSyncMeta>;
    if (
      !parsed ||
      parsed.v !== 1 ||
      (parsed.slot !== 'a' && parsed.slot !== 'b' && parsed.slot !== 's') ||
      typeof parsed.count !== 'number' ||
      !Number.isInteger(parsed.count) ||
      parsed.count < 1 ||
      parsed.count > CLOUD_SINGLE_SLOT_MAX_CHUNKS ||
      typeof parsed.rev !== 'number' ||
      !Number.isInteger(parsed.rev) ||
      parsed.rev < 1 ||
      typeof parsed.updatedAt !== 'number' ||
      typeof parsed.hash !== 'string' ||
      !parsed.hash
    ) {
      return null;
    }
    return {
      v: 1,
      slot: parsed.slot,
      count: parsed.count,
      rev: parsed.rev,
      updatedAt: parsed.updatedAt,
      deviceId: typeof parsed.deviceId === 'string' ? parsed.deviceId : 'unknown',
      hash: parsed.hash,
      bytes: typeof parsed.bytes === 'number' ? parsed.bytes : 0,
    };
  } catch {
    return null;
  }
}

export async function readCloudMeta(backend: CloudKvBackend): Promise<CloudSyncMeta | null> {
  const raw = await backend.getStorage(CLOUD_META_KEY);
  return parseCloudMeta(raw);
}

export type ReadCloudSnapshotResult =
  | { ok: true; meta: null; payload: null }
  | { ok: true; meta: CloudSyncMeta; payload: CloudSyncPayload }
  | { ok: false; kind: 'corrupted'; message: string };

export async function readCloudSnapshot(
  backend: CloudKvBackend,
): Promise<ReadCloudSnapshotResult> {
  const meta = await readCloudMeta(backend);
  if (!meta) {
    return { ok: true, meta: null, payload: null };
  }

  const chunkValues = await Promise.all(
    Array.from({ length: meta.count }, (_, idx) =>
      backend.getStorage(getCloudChunkKey(meta.slot, idx)),
    ),
  );

  if (chunkValues.some((v) => typeof v !== 'string')) {
    return {
      ok: false,
      kind: 'corrupted',
      message: '云端存档分片不完整，已保留本机存档',
    };
  }

  try {
    const merged = (chunkValues as string[]).join('');
    const parsed = JSON.parse(merged) as Partial<CloudSyncPayload>;
    if (!parsed || typeof parsed !== 'object' || !parsed.colony) {
      return {
        ok: false,
        kind: 'corrupted',
        message: '云端存档结构无效，已保留本机存档',
      };
    }
    const sanitizedColony = sanitizeLoadedColonyState(parsed.colony);
    const themePref: ThemePreference | undefined =
      parsed.themePref === 'light' ||
      parsed.themePref === 'dark' ||
      parsed.themePref === 'system'
        ? parsed.themePref
        : undefined;

    return {
      ok: true,
      meta,
      payload: {
        schemaVersion: 1,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : meta.updatedAt,
        deviceId: typeof parsed.deviceId === 'string' ? parsed.deviceId : meta.deviceId,
        colony: sanitizedColony,
        themePref,
        blueprintPrefs:
          parsed.blueprintPrefs && typeof parsed.blueprintPrefs === 'object'
            ? parsed.blueprintPrefs
            : undefined,
      },
    };
  } catch {
    return {
      ok: false,
      kind: 'corrupted',
      message: '云端存档解析失败，已保留本机存档',
    };
  }
}

async function writeChunkWithVersionSync(
  backend: CloudKvBackend,
  key: string,
  value: string,
): Promise<void> {
  try {
    await backend.setStorage(key, value);
  } catch (err) {
    if (extractSdkErrorCode(err) !== 'VERSION_CONFLICT') {
      throw err;
    }
    // Inactive slot chunk may carry stale remote version from an earlier swap: refresh then write once
    await backend.getStorage(key);
    await backend.setStorage(key, value);
  }
}

async function cleanupStaleCloudChunks(
  backend: CloudKvBackend,
  activeSlot: CloudStorageSlot,
  activeCount: number,
): Promise<void> {
  try {
    const keys = await backend.getKeys();
    const activeKeys = new Set<string>([CLOUD_META_KEY]);
    for (let i = 0; i < activeCount; i++) {
      activeKeys.add(getCloudChunkKey(activeSlot, i));
    }
    const stale = keys.filter(
      (k) => k.startsWith(CLOUD_CHUNK_PREFIX) && k !== CLOUD_META_KEY && !activeKeys.has(k),
    );
    await Promise.all(
      stale.map((k) =>
        backend.removeItem(k).catch(() => {
          // Best-effort cleanup
        }),
      ),
    );
  } catch {
    // Cleanup failure is non-fatal
  }
}

export type WriteCloudSnapshotResult =
  | { ok: true; meta: CloudSyncMeta; skipped?: boolean }
  | { ok: false; kind: 'conflict'; remoteMeta: CloudSyncMeta }
  | { ok: false; kind: 'too_large'; message: string };

export async function writeCloudSnapshot(
  backend: CloudKvBackend,
  payload: CloudSyncPayload,
  options?: {
    expectedBaseRev?: number | null;
    forceOverwrite?: boolean;
  },
): Promise<WriteCloudSnapshotResult> {
  const normalizedPayload: CloudSyncPayload = {
    ...payload,
    colony: sanitizeLoadedColonyState(payload.colony),
  };
  const contentHash = computeSyncContentHash({
    colony: normalizedPayload.colony,
    themePref: normalizedPayload.themePref,
    blueprintPrefs: normalizedPayload.blueprintPrefs,
  });
  const serialized = JSON.stringify(normalizedPayload);
  const totalBytes = utf8ByteLength(serialized);
  const chunks = splitUtf8String(serialized, CLOUD_CHUNK_MAX_BYTES);

  if (chunks.length > CLOUD_SINGLE_SLOT_MAX_CHUNKS) {
    return {
      ok: false,
      kind: 'too_large',
      message: `存档体积（${Math.round(totalBytes / 1024)} KB）超出云同步上限，已保存在本机，建议使用 JSON 导出备份`,
    };
  }

  // Always read meta first to refresh SDK version tracking and check remote rev
  const remoteMeta = await readCloudMeta(backend);
  if (remoteMeta && remoteMeta.hash === contentHash) {
    return { ok: true, meta: remoteMeta, skipped: true };
  }

  const expectedBaseRev = options?.expectedBaseRev;
  if (
    !options?.forceOverwrite &&
    typeof expectedBaseRev === 'number' &&
    remoteMeta &&
    remoteMeta.rev !== expectedBaseRev
  ) {
    return { ok: false, kind: 'conflict', remoteMeta };
  }

  let targetSlot: CloudStorageSlot;
  if (chunks.length <= CLOUD_DUAL_SLOT_MAX_CHUNKS) {
    targetSlot = remoteMeta?.slot === 'a' ? 'b' : 'a';
  } else {
    // Oversized (>440KB): clear previous chunks first to guarantee quota headroom for single-slot write
    targetSlot = 's';
    await cleanupStaleCloudChunks(backend, 's', 0);
  }

  for (let i = 0; i < chunks.length; i++) {
    await writeChunkWithVersionSync(backend, getCloudChunkKey(targetSlot, i), chunks[i]);
  }

  const nextMeta: CloudSyncMeta = {
    v: 1,
    slot: targetSlot,
    count: chunks.length,
    rev: (remoteMeta?.rev ?? 0) + 1,
    updatedAt: payload.updatedAt,
    deviceId: payload.deviceId,
    hash: contentHash,
    bytes: totalBytes,
  };

  try {
    await backend.setStorage(CLOUD_META_KEY, JSON.stringify(nextMeta));
  } catch (err) {
    if (extractSdkErrorCode(err) === 'VERSION_CONFLICT') {
      const latestMeta = await readCloudMeta(backend);
      if (latestMeta) {
        return { ok: false, kind: 'conflict', remoteMeta: latestMeta };
      }
    }
    throw err;
  }

  // Clean up previous slot chunks in the background so user quota stays tidy
  void cleanupStaleCloudChunks(backend, targetSlot, chunks.length);

  return { ok: true, meta: nextMeta };
}

export function createEmptyLocalSyncMeta(): LocalSyncMeta {
  return {
    hasLocalSave: false,
    localUpdatedAt: 0,
    localHash: '',
    lastSyncedRev: 0,
    lastSyncedHash: '',
    lastSyncedAt: 0,
  };
}

export function formatSyncClockTime(timestamp: number | null | undefined): string {
  if (!timestamp || !Number.isFinite(timestamp) || timestamp <= 0) return '';
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatSyncDateTime(timestamp: number | null | undefined): string {
  if (!timestamp || !Number.isFinite(timestamp) || timestamp <= 0) return '未知时间';
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) return '未知时间';
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${month}-${day} ${hh}:${mm}`;
}
