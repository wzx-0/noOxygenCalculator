import { CultivationType, EntityEnvironmentSpec } from '../types/oni';
import { SHARED_CATALOG } from './sharedCatalog';

export const CULTIVATION_LABELS: Record<
  CultivationType,
  { label: string; color: string; shortNote: string }
> = {
  domestic: {
    label: '常规培育',
    color: '#00E676',
    shortNote: '支持农砖/水培人工培育与树鼠野生种植',
  },
  wild_only: {
    label: '仅野生采集',
    color: '#FFD600',
    shortNote: '不可人工施肥，仅野生自然砖生长（零肥零水）',
  },
  predator: {
    label: '捕食性实体',
    color: '#FF7043',
    shortNote: '无需常规肥水，依赖活体小动物/猎物驱动产出',
  },
  symbiotic: {
    label: '特殊共生/环境',
    color: '#00D2FF',
    shortNote: '依赖特定气体、辐射、水下或伴生体维持产出',
  },
};

export const PLANT_ENV_SPECS: Record<string, EntityEnvironmentSpec> =
  SHARED_CATALOG.plantEnvSpecs;

export const CRITTER_ENV_SPECS: Record<string, EntityEnvironmentSpec> =
  SHARED_CATALOG.critterEnvSpecs;

export function getPlantEnvSpec(plantId: string): EntityEnvironmentSpec | undefined {
  return PLANT_ENV_SPECS[plantId];
}

export function getCritterEnvSpec(critterId: string): EntityEnvironmentSpec | undefined {
  return CRITTER_ENV_SPECS[critterId];
}

export function isWildOnlyPlant(plantId: string): boolean {
  return PLANT_ENV_SPECS[plantId]?.cultivationType === 'wild_only';
}

export function getPlantOutputMultiplier(plantId: string, wild: boolean): number {
  if (isWildOnlyPlant(plantId)) return 1.0;
  return wild ? 0.25 : 1.0;
}

export function formatTempRange(minC: number, maxC: number): string {
  return `${minC}°C ~ ${maxC}°C`;
}
