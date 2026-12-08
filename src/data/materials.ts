import { MaterialItem } from '../types/oni';
import { SHARED_CATALOG } from './sharedCatalog';

export const MATERIALS: MaterialItem[] = SHARED_CATALOG.materials;

export const MATERIAL_MAP: Record<string, MaterialItem> = Object.fromEntries(
  MATERIALS.map((m) => [m.id, m]),
);
