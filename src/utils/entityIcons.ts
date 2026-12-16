import rawIndex from '../../shared/icons-index.json';

export type EntityIconCategory = 'building' | 'critter' | 'plant' | 'material' | 'geyser';

export interface EntityIconIndexDocument {
  schemaVersion: string;
  baseDir: string;
  /** 'ext': value in ready is 'w' (.webp) or 'p' (.png); 'flat': value in ready is flattened filename like '42.webp' */
  mode: 'ext' | 'flat';
  summary: {
    total: number;
    ready: number;
    placeholder: number;
    byCategory: Record<EntityIconCategory, number>;
  };
  ready: Record<string, string>;
}

export const ICONS_INDEX = rawIndex as unknown as EntityIconIndexDocument;

const CATEGORY_FOLDER: Record<EntityIconCategory, string> = {
  building: 'buildings',
  critter: 'critters',
  plant: 'plants',
  material: 'materials',
  geyser: 'geysers',
};

export interface ResolvedEntityIcon {
  iconKey: string;
  category: EntityIconCategory;
  /** Relative URL (e.g. './icons/buildings/electrolyzer.webp' or './i/0.webp') when status === 'ready', else null */
  url: string | null;
  status: 'ready' | 'placeholder';
  gamePrefabId?: string;
}

/**
 * Resolve an entity's icon URL using strictly relative paths ('./icons/...' or './i/...')
 * backed by the compact ~18KB runtime icons-index.json (91% smaller than icons-manifest.json).
 */
export function resolveEntityIcon(
  category: EntityIconCategory,
  id: string,
  explicitIconKey?: string,
): ResolvedEntityIcon {
  const iconKey = explicitIconKey || `${CATEGORY_FOLDER[category]}/${id}`;
  const token = ICONS_INDEX.ready[iconKey];
  if (token) {
    let relPath: string;
    if (ICONS_INDEX.mode === 'flat') {
      relPath = `${ICONS_INDEX.baseDir}/${token}`;
    } else {
      const ext = token === 'p' ? 'png' : 'webp';
      relPath = `${ICONS_INDEX.baseDir}/${iconKey}.${ext}`;
    }
    return {
      iconKey,
      category,
      url: `./${relPath.replace(/^\/+/, '')}`,
      status: 'ready',
    };
  }
  return {
    iconKey,
    category,
    url: null,
    status: 'placeholder',
  };
}

/**
 * Resolve category, canonical entityId, iconKey, and icon URL for any WikiGraph node
 * (handles mat:, bld:, crt:, plt:, gey: prefixes and multi-recipe building machineGroup lookup).
 */
export function resolveWikiNodeIconMeta(
  node: { id: string; type: EntityIconCategory },
  buildingMap?: Record<string, { id: string; machineGroup?: string; iconKey?: string }>,
): {
  category: EntityIconCategory;
  entityId: string;
  iconKey?: string;
  resolved: ResolvedEntityIcon;
} {
  const rawId = node.id.replace(/^(mat|bld|crt|plt|gey):/, '');
  let entityId = rawId;
  let iconKey: string | undefined;

  if (node.type === 'building' && buildingMap) {
    const bSpec = buildingMap[rawId];
    if (bSpec) {
      entityId = bSpec.machineGroup || bSpec.id;
      iconKey = bSpec.iconKey;
    }
  }

  return {
    category: node.type,
    entityId,
    iconKey,
    resolved: resolveEntityIcon(node.type, entityId, iconKey),
  };
}
