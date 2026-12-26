import rawIndex from '../../shared/icons-index.json';

export type EntityIconCategory = 'building' | 'critter' | 'plant' | 'material' | 'geyser';

export interface AtlasSheetSpec {
  url: string;
  w: number;
  h: number;
  rows: number;
  v?: string;
}

export interface EntityIconAtlasRect {
  /** Relative URL to the atlas WebP sheet (e.g. './a/i0.webp') */
  url: string;
  sheetW: number;
  sheetH: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Optional precomputed tight opaque bounding box [tx, ty, tw, th] relative to (x, y) */
  trim?: [number, number, number, number];
}

export interface EntityIconIndexDocument {
  schemaVersion: string;
  baseDir?: string;
  /** 'atlas': packed WebP sprite sheets with integer slot index; 'ext'/'flat': legacy loose modes */
  mode: 'atlas' | 'ext' | 'flat';
  cellSize?: number;
  pad?: number;
  stride?: number;
  cols?: number;
  slotsPerSheet?: number;
  sheets?: AtlasSheetSpec[];
  summary: {
    total: number;
    ready: number;
    placeholder: number;
    byCategory: Record<EntityIconCategory, number>;
  };
  ready: Record<string, number | string>;
  trims?: Record<string, [number, number, number, number]>;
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
  /** Relative URL (e.g. './a/i0.webp' in atlas mode, or legacy './icons/...' / './i/0.webp') when status === 'ready', else null */
  url: string | null;
  /** Present when mode === 'atlas' and status === 'ready' */
  atlas?: EntityIconAtlasRect;
  status: 'ready' | 'placeholder';
  gamePrefabId?: string;
}

/**
 * Resolve an entity's icon URL / atlas sub-rect backed by compact shared/icons-index.json.
 */
export function resolveEntityIcon(
  category: EntityIconCategory,
  id: string,
  explicitIconKey?: string,
): ResolvedEntityIcon {
  const iconKey = explicitIconKey || `${CATEGORY_FOLDER[category]}/${id}`;
  const token = ICONS_INDEX.ready[iconKey];
  if (token !== undefined) {
    if (ICONS_INDEX.mode === 'atlas' && typeof token === 'number') {
      const sheets = ICONS_INDEX.sheets;
      const cellSize = ICONS_INDEX.cellSize ?? 96;
      const stride = ICONS_INDEX.stride ?? 98;
      const cols = ICONS_INDEX.cols ?? 20;
      const slotsPerSheet = ICONS_INDEX.slotsPerSheet ?? 400;
      const sheetIdx = Math.floor(token / slotsPerSheet);
      const sheet = sheets?.[sheetIdx];
      if (sheet) {
        const local = token % slotsPerSheet;
        const col = local % cols;
        const row = Math.floor(local / cols);
        const baseUrl = `./${sheet.url.replace(/^\/+/, '')}`;
        const ver = sheet.v ?? `${Object.keys(ICONS_INDEX.ready || {}).length}_${sheet.h}`;
        const sheetUrl = `${baseUrl}?v=${encodeURIComponent(ver)}`;
        return {
          iconKey,
          category,
          url: sheetUrl,
          atlas: {
            url: sheetUrl,
            sheetW: sheet.w,
            sheetH: sheet.h,
            x: col * stride,
            y: row * stride,
            w: cellSize,
            h: cellSize,
            trim: ICONS_INDEX.trims?.[iconKey],
          },
          status: 'ready',
        };
      }
    } else if (typeof token === 'string') {
      const baseDir = ICONS_INDEX.baseDir ?? 'icons';
      const relPath =
        ICONS_INDEX.mode === 'flat'
          ? `${baseDir}/${token}`
          : `${baseDir}/${iconKey}.${token === 'p' ? 'png' : 'webp'}`;
      return {
        iconKey,
        category,
        url: `./${relPath.replace(/^\/+/, '')}`,
        status: 'ready',
      };
    }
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
