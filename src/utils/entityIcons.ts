import rawManifest from '../../shared/icons-manifest.json';

export type EntityIconCategory = 'building' | 'critter' | 'plant' | 'material' | 'geyser';

export interface EntityIconManifestEntry {
  key: string;
  category: EntityIconCategory;
  id: string;
  name: string;
  enName: string;
  dlc: string;
  gamePrefabId: string;
  relativePath: string;
  status: 'ready' | 'placeholder';
  fileExt?: 'webp' | 'png';
}

export interface EntityIconManifestDocument {
  schemaVersion: string;
  generatedAt: string;
  baseDir: string;
  recommendedSizePx: number;
  supportedFormats: string[];
  summary: {
    total: number;
    ready: number;
    placeholder: number;
    byCategory: Record<EntityIconCategory, number>;
  };
  items: EntityIconManifestEntry[];
}

export const ICONS_MANIFEST = rawManifest as unknown as EntityIconManifestDocument;

const MANIFEST_BY_KEY: Record<string, EntityIconManifestEntry> = Object.fromEntries(
  ICONS_MANIFEST.items.map((item) => [item.key, item]),
);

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
  /** Relative URL (e.g. './icons/buildings/electrolyzer.png') when status === 'ready', else null */
  url: string | null;
  status: 'ready' | 'placeholder';
  gamePrefabId?: string;
}

/**
 * Resolve an entity's icon URL using strictly relative paths ('./icons/...')
 * so both Web SPA root deployments and Heybox Mini-Program CDN subpath sandboxes load reliably.
 */
export function resolveEntityIcon(
  category: EntityIconCategory,
  id: string,
  explicitIconKey?: string,
): ResolvedEntityIcon {
  const iconKey = explicitIconKey || `${CATEGORY_FOLDER[category]}/${id}`;
  const entry = MANIFEST_BY_KEY[iconKey];
  if (entry && entry.status === 'ready') {
    const cleanRel = entry.relativePath.replace(/^\/+/, '');
    return {
      iconKey,
      category,
      url: `./${cleanRel}`,
      status: 'ready',
      gamePrefabId: entry.gamePrefabId,
    };
  }
  return {
    iconKey,
    category,
    url: null,
    status: 'placeholder',
    gamePrefabId: entry?.gamePrefabId,
  };
}
