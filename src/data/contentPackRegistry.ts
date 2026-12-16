import type {
  BuildingRecipe,
  DlcId,
  GeyserSpec,
  MaterialItem,
} from '../types/oni';
import type { ContentPackDocument } from './sharedCatalog';

export type ContentPackLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface ContentPackState {
  packId: string;
  status: ContentPackLoadStatus;
  error?: string;
}

type PackLoader = () => Promise<ContentPackDocument>;
type RegistryListener = () => void;

const BUILTIN_PACK_LOADERS: Record<string, PackLoader> = {
  industrial_rev: async () => {
    const mod = await import('../../shared/runtime/packs/industrial_rev.pack.json');
    return (mod.default ?? mod) as unknown as ContentPackDocument;
  },
};

const loadedPacks = new Map<string, ContentPackDocument>();
const packStatuses = new Map<string, ContentPackLoadStatus>();
const packErrors = new Map<string, string | undefined>();
const inflightLoads = new Map<string, Promise<ContentPackDocument | null>>();
const listeners = new Set<RegistryListener>();

let registryVersion = 0;

function notifyListeners() {
  registryVersion += 1;
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // Keep registry notification resilient
    }
  }
}

/**
 * Normalize building entries inside any ContentPack:
 * inherits shared machineGroup construction specs and ensures arrays exist.
 */
export function normalizeContentPackBuildings(rawBuildings: BuildingRecipe[]): BuildingRecipe[] {
  const groupConstructionFallback = new Map<string, BuildingRecipe['construction']>();
  const usedMachineGroups = new Set<string>();

  for (const b of rawBuildings) {
    if (b.machineGroup) usedMachineGroups.add(b.machineGroup);
    if (Array.isArray(b.construction) && b.construction.length > 0) {
      if (b.machineGroup && !groupConstructionFallback.has(b.machineGroup)) {
        groupConstructionFallback.set(b.machineGroup, b.construction);
      }
      if (!groupConstructionFallback.has(b.id)) {
        groupConstructionFallback.set(b.id, b.construction);
      }
    }
  }

  return rawBuildings.map((b) => {
    const machineGroup = b.machineGroup || (usedMachineGroups.has(b.id) ? b.id : undefined);
    const construction = Array.isArray(b.construction)
      ? b.construction
      : (machineGroup ? groupConstructionFallback.get(machineGroup) : undefined) ?? [];
    const inputs = Array.isArray(b.inputs) ? b.inputs : [];
    const outputs = Array.isArray(b.outputs) ? b.outputs : [];
    if (
      machineGroup === b.machineGroup &&
      construction === b.construction &&
      inputs === b.inputs &&
      outputs === b.outputs
    ) {
      return b;
    }
    return {
      ...b,
      machineGroup,
      inputs,
      outputs,
      construction,
    };
  });
}

function normalizePack(pack: ContentPackDocument): ContentPackDocument {
  return {
    ...pack,
    materials: Array.isArray(pack.materials) ? pack.materials : [],
    buildings: normalizeContentPackBuildings(Array.isArray(pack.buildings) ? pack.buildings : []),
    geysers: Array.isArray(pack.geysers) ? pack.geysers : [],
    productionModules: Array.isArray(pack.productionModules) ? pack.productionModules : [],
    submodules: Array.isArray(pack.submodules) ? pack.submodules : [],
    intentionalNonMassBuildings: Array.isArray(pack.intentionalNonMassBuildings)
      ? pack.intentionalNonMassBuildings
      : [],
    vanillaBuildingOverrides: pack.vanillaBuildingOverrides || {},
    preferredProducerOverrides: pack.preferredProducerOverrides || {},
  };
}

export function getContentPackRegistryVersion(): number {
  return registryVersion;
}

export function subscribeContentPacks(listener: RegistryListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isContentPackRegistered(packId: string): boolean {
  return loadedPacks.has(packId) || packId in BUILTIN_PACK_LOADERS;
}

export function isContentPackLoaded(packId: string): boolean {
  return loadedPacks.has(packId);
}

export function getContentPackStatus(packId: string): ContentPackState {
  return {
    packId,
    status: loadedPacks.has(packId) ? 'ready' : packStatuses.get(packId) || 'idle',
    error: packErrors.get(packId),
  };
}

export function getLoadedContentPack(packId: string): ContentPackDocument | null {
  return loadedPacks.get(packId) ?? null;
}

export function getAllLoadedContentPacks(): ContentPackDocument[] {
  return Array.from(loadedPacks.values());
}

/**
 * Register a custom or third-party ContentPack dynamically at runtime.
 */
export function registerExternalContentPack(pack: ContentPackDocument): ContentPackDocument {
  if (!pack || !pack.packId) {
    throw new Error('ContentPack requires a non-empty packId');
  }
  const normalized = normalizePack(pack);
  loadedPacks.set(normalized.packId, normalized);
  packStatuses.set(normalized.packId, 'ready');
  packErrors.set(normalized.packId, undefined);
  notifyListeners();
  return normalized;
}

export function unregisterExternalContentPack(packId: string): boolean {
  if (!loadedPacks.has(packId)) return false;
  loadedPacks.delete(packId);
  packStatuses.set(packId, 'idle');
  packErrors.set(packId, undefined);
  notifyListeners();
  return true;
}

/**
 * Lazily load a registered ContentPack (deduplicated & retryable on failure).
 */
export async function ensureContentPackLoaded(packId: string): Promise<ContentPackDocument | null> {
  const existing = loadedPacks.get(packId);
  if (existing) return existing;

  const inflight = inflightLoads.get(packId);
  if (inflight) return inflight;

  const loader = BUILTIN_PACK_LOADERS[packId];
  if (!loader) return null;

  packStatuses.set(packId, 'loading');
  packErrors.set(packId, undefined);
  notifyListeners();

  const promise = loader()
    .then((raw) => {
      const normalized = normalizePack(raw);
      loadedPacks.set(packId, normalized);
      packStatuses.set(packId, 'ready');
      packErrors.set(packId, undefined);
      inflightLoads.delete(packId);
      notifyListeners();
      return normalized;
    })
    .catch((err) => {
      packStatuses.set(packId, 'error');
      packErrors.set(packId, err instanceof Error ? err.message : String(err));
      inflightLoads.delete(packId);
      notifyListeners();
      return null;
    });

  inflightLoads.set(packId, promise);
  return promise;
}

/**
 * Resolve all pack IDs required by the currently enabled DLC/Mod IDs.
 */
export function getRequiredPackIdsForDlcs(enabledDlcs?: DlcId[]): string[] {
  if (!enabledDlcs || enabledDlcs.length === 0) return [];
  const out: string[] = [];
  for (const id of enabledDlcs) {
    if (isContentPackRegistered(id)) {
      out.push(id);
    }
  }
  return out;
}

export function getLoadedPackMaterials(): MaterialItem[] {
  const result: MaterialItem[] = [];
  for (const pack of loadedPacks.values()) {
    result.push(...pack.materials);
  }
  return result;
}

export function getLoadedPackGeysers(): GeyserSpec[] {
  const result: GeyserSpec[] = [];
  for (const pack of loadedPacks.values()) {
    if (pack.geysers) result.push(...pack.geysers);
  }
  return result;
}
