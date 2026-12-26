import type { BlueprintDocument, BlueprintPresetCategory } from '@oni-src/types/blueprint';
import { createBlankBlueprintDocument } from '@oni-src/utils/blueprint/shareCode';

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

// Temporarily disabled in Heybox miniapp release build
export const BLUEPRINT_PRESETS: BlueprintPresetMeta[] = [];

export function createDefaultInitialBlueprints(): BlueprintDocument[] {
  return [createBlankBlueprintDocument()];
}
