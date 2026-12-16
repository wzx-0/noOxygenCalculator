import { CultivationType, EntityEnvironmentSpec, PlantMutationId } from '../types/oni';
import { getPlantMutationSpec, WIKI_PLANT_MAP } from './plants';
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

function roundTemp1(v: number): number {
  const r = Math.round(v * 10) / 10;
  return Object.is(r, -0) ? 0 : r;
}

function parseBaseMinLux(lightLux?: string): number {
  if (!lightLux) return 0;
  if (lightLux.includes('黑暗') || lightLux.includes('无要求')) return 0;
  const match = lightLux.replace(/,/g, '').match(/(\d+)/);
  return match ? Number(match[1]) : 0;
}

/**
 * Compute dynamic environmental specification for a plant under an active Spaced Out! mutation.
 * Updates viable temperature range, light requirement override, minimum radiation (≥250 拉德/周期),
 * decor, harvest chore time, self-harvest, germs, and sterile notes with Chinese units.
 */
export function getEffectivePlantEnvSpec(
  plantId: string,
  mutation?: PlantMutationId,
  spacedOutEnabled = true,
): EntityEnvironmentSpec | undefined {
  const base = PLANT_ENV_SPECS[plantId];
  if (!base) return undefined;

  const plantSpec = WIKI_PLANT_MAP[plantId];
  const isMutatable = plantSpec?.mutatable ?? false;
  if (!spacedOutEnabled || !isMutatable || !mutation || mutation === 'original') {
    return base;
  }

  const mut = getPlantMutationSpec(mutation);
  if (mut.id === 'original') return base;

  // 1. Viable temperature range scaling around midpoint
  let minTempC = base.minTempC;
  let maxTempC = base.maxTempC;
  if (mut.tempRangeMod !== 0) {
    const mid = (base.minTempC + base.maxTempC) / 2;
    const half = (base.maxTempC - base.minTempC) / 2;
    const newHalf = Math.max(0.5, half * (1 + mut.tempRangeMod));
    minTempC = roundTemp1(mid - newHalf);
    maxTempC = roundTemp1(mid + newHalf);
  }

  // 2. Light requirement override
  let lightLux = base.lightLux;
  if (mut.lightOverride) {
    if (mut.lightOverride.mode === 'darkness') {
      lightLux = '强制黑暗 (0 勒克斯)';
    } else if (mut.lightOverride.mode === 'min_lux') {
      const reqLux = mut.lightOverride.minLux ?? 200;
      const baseLux = parseBaseMinLux(base.lightLux);
      if (baseLux > reqLux) {
        lightLux = `需光照 (≥${baseLux.toLocaleString('zh-CN')} 勒克斯)`;
      } else {
        lightLux = mut.lightOverride.label;
      }
    }
  }

  // 3. Radiation requirement & mutation tags
  const radiationNote =
    mut.minRadiationRads > 0 ? `≥${mut.minRadiationRads} 拉德/周期` : undefined;

  const mutationTags: NonNullable<EntityEnvironmentSpec['mutationTags']> = [];
  if (mut.tempRangeMod !== 0) {
    const pct = Math.round(mut.tempRangeMod * 100);
    mutationTags.push({
      label: `温区${pct > 0 ? '+' : ''}${pct}%`,
      tone: mut.tempRangeMod <= -0.8 ? 'heat' : mut.tempRangeMod < 0 ? 'power' : 'bio',
    });
  }
  if (mut.decorBonus > 0) {
    mutationTags.push({ label: `装饰 +${mut.decorBonus}`, tone: 'bio' });
  }
  if (mut.harvestTimeMod > 0) {
    const mult = Math.round((1 + mut.harvestTimeMod) * 10) / 10;
    mutationTags.push({ label: `采摘耗时 ×${mult}`, tone: 'power' });
  }
  if (mut.selfHarvestOnGrown) {
    mutationTags.push({ label: '成熟立即自动掉落', tone: 'bio' });
  }
  if (mut.germsNote) {
    mutationTags.push({
      label: mut.germsNote,
      tone: mut.id === 'rottenHeaps' ? 'heat' : 'power',
    });
  }
  mutationTags.push({ label: '不育(不掉种)', tone: 'muted' });

  return {
    ...base,
    minTempC,
    maxTempC,
    lightLux,
    radiationNote,
    mutationTags,
  };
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
  const fmt = (n: number) => (Number.isInteger(n) ? `${n}` : n.toFixed(1));
  return `${fmt(minC)}°C ~ ${fmt(maxC)}°C`;
}
