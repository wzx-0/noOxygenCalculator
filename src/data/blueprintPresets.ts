import type { BlueprintDocument, BlueprintPresetCategory } from '../types/blueprint';
import { createBlankBlueprintDocument, sanitizeBlueprintDocument } from '../utils/blueprint/shareCode';

export interface BlueprintPresetMeta {
  id: string;
  name: string;
  subtitle: string;
  category: BlueprintPresetCategory;
  order: number;
  width: number;
  height: number;
  source?: string;
  build: () => BlueprintDocument;
}

export interface BlueprintPresetCategoryMeta {
  id: BlueprintPresetCategory | 'all';
  label: string;
  shortLabel: string;
}

export const BLUEPRINT_PRESET_CATEGORIES: BlueprintPresetCategoryMeta[] = [
  { id: 'all', label: '全部示范', shortLabel: '全部' },
  { id: 'oxygen_thermal', label: '制氧温控', shortLabel: '制氧温控' },
  { id: 'farming', label: '种植模块', shortLabel: '种植' },
  { id: 'ranching', label: '养殖模块', shortLabel: '养殖' },
  { id: 'industry', label: '工业能源', shortLabel: '工业' },
  { id: 'volcano_nuclear', label: '火山核电', shortLabel: '火山核电' },
];

function loadRawPresetDocuments(): Array<{ file: string; raw: unknown }> {
  // 1. Vite build/dev runtime (Web & Heybox miniapp): static eager glob of drop-in JSON files.
  // Note: NEVER guard with `typeof import.meta.glob === 'function'` — Vite compiles the call
  // expression statically, leaving `typeof import.meta.glob` as 'undefined' at runtime!
  let globMods: Record<string, unknown> | null = null;
  try {
    globMods = import.meta.glob('./blueprint-presets/*.json', {
      eager: true,
      import: 'default',
    });
  } catch {
    globMods = null;
  }
  if (globMods && typeof globMods === 'object') {
    return Object.entries(globMods).map(([file, raw]) => ({ file, raw }));
  }

  // 2. Node.js / tsx test runner fallback without static node:fs imports (keeps browser bundles 100% clean)
  const getBuiltin = (
    globalThis as unknown as { process?: { getBuiltinModule?: (id: string) => unknown } }
  ).process?.getBuiltinModule;
  if (typeof getBuiltin === 'function') {
    const fs = getBuiltin('node:fs') as {
      existsSync: (p: string) => boolean;
      readdirSync: (p: string) => string[];
      readFileSync: (p: string, enc: string) => string;
    };
    const path = getBuiltin('node:path') as {
      dirname: (p: string) => string;
      join: (...args: string[]) => string;
    };
    const url = getBuiltin('node:url') as {
      fileURLToPath: (u: string) => string;
    };
    const dir = path.join(path.dirname(url.fileURLToPath(import.meta.url)), 'blueprint-presets');
    if (fs.existsSync(dir)) {
      return fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.json'))
        .sort()
        .map((file) => ({
          file,
          raw: JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')) as unknown,
        }));
    }
  }

  return [];
}

function buildPresetRegistry(): BlueprintPresetMeta[] {
  const rawList = loadRawPresetDocuments();
  const entries: BlueprintPresetMeta[] = [];

  for (const { file, raw } of rawList) {
    const parsed = sanitizeBlueprintDocument(raw, file.replace(/\.json$/i, ''));
    if (!parsed) continue;
    const category: BlueprintPresetCategory = parsed.presetCategory || 'oxygen_thermal';
    const order = parsed.presetOrder ?? 999;
    const subtitle = parsed.presetSubtitle || parsed.description || `${parsed.width}×${parsed.height} 标准模块`;

    entries.push({
      id: parsed.id,
      name: parsed.name,
      subtitle,
      category,
      order,
      width: parsed.width,
      height: parsed.height,
      source: parsed.presetSource,
      build: () => {
        const cloned = sanitizeBlueprintDocument(raw, parsed.name);
        if (!cloned) return createBlankBlueprintDocument(parsed.name, parsed.width, parsed.height);
        cloned.updatedAt = Date.now();
        return cloned;
      },
    });
  }

  entries.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'zh-CN'));
  return entries;
}

export const BLUEPRINT_PRESETS: BlueprintPresetMeta[] = buildPresetRegistry();

export function createDefaultInitialBlueprints(): BlueprintDocument[] {
  const first =
    BLUEPRINT_PRESETS.find((p) => p.id === 'preset-atst-4kw-pool') || BLUEPRINT_PRESETS[0];
  return [first ? first.build() : createBlankBlueprintDocument()];
}
