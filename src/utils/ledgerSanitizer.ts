import type {
  ColonyMapProfile,
  ColonyModuleLink,
  UserCustomModule,
} from '../types/oni';

export type LinkModuleToColonyResult = {
  status: 'added' | 'reenabled' | 'already_linked';
  copies: number;
  moduleName: string;
};

let uidSeq = 0;

/**
 * Generates a collision-proof instanceId even under rapid consecutive taps within the same millisecond.
 */
export function makeUniqueInstanceId(prefix: string): string {
  uidSeq = (uidSeq + 1) % 100000;
  return `${prefix}-${Date.now()}-${uidSeq}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Ensures every entry in an array has a non-empty, unique `instanceId`.
 * Preserves existing unique IDs untouched so stable keys do not remount unnecessarily,
 * and heals legacy saves corrupted by duplicate IDs.
 */
export function sanitizeUniqueInstanceIds<T extends { instanceId: string }>(
  items: T[] | undefined | null,
  prefix: string,
): T[] {
  if (!Array.isArray(items) || items.length === 0) return [];
  const seen = new Set<string>();
  let changed = false;
  const next = items.map((item, idx) => {
    const rawId = typeof item.instanceId === 'string' ? item.instanceId.trim() : '';
    if (rawId && !seen.has(rawId)) {
      seen.add(rawId);
      return item;
    }
    changed = true;
    let candidate = `${rawId || prefix}-fix-${idx}-${Math.random().toString(36).slice(2, 6)}`;
    while (seen.has(candidate)) {
      candidate = makeUniqueInstanceId(prefix);
    }
    seen.add(candidate);
    return { ...item, instanceId: candidate };
  });
  return changed ? next : items;
}

/**
 * Prunes orphan module links whose target customModule no longer exists,
 * and deduplicates repeated moduleId entries.
 */
export function sanitizeIncludedModules(
  links: ColonyModuleLink[] | undefined | null,
  customModules: UserCustomModule[],
): ColonyModuleLink[] {
  if (!Array.isArray(links) || links.length === 0) return [];
  const validIds = new Set(customModules.map((m) => m.id));
  const byModId = new Map<string, ColonyModuleLink>();
  for (const link of links) {
    if (!link || typeof link.moduleId !== 'string' || !validIds.has(link.moduleId)) {
      continue;
    }
    const safeCopies =
      typeof link.copies === 'number' && Number.isFinite(link.copies) && link.copies > 0
        ? Math.min(99, link.copies)
        : 1;
    const prev = byModId.get(link.moduleId);
    if (!prev) {
      byModId.set(link.moduleId, {
        moduleId: link.moduleId,
        copies: safeCopies,
        enabled: link.enabled !== false,
      });
    } else {
      byModId.set(link.moduleId, {
        moduleId: link.moduleId,
        copies: Math.max(prev.copies, safeCopies),
        enabled: prev.enabled || link.enabled !== false,
      });
    }
  }
  return Array.from(byModId.values());
}

/**
 * Sanitizes a single ColonyMapProfile so all asset lists have unique IDs
 * and all linked custom modules resolve to existing definitions.
 */
export function sanitizeColonyMapProfile(
  map: ColonyMapProfile,
  customModules: UserCustomModule[],
): ColonyMapProfile {
  return {
    ...map,
    buildings: sanitizeUniqueInstanceIds(map.buildings, 'lb'),
    ranches: sanitizeUniqueInstanceIds(map.ranches, 'lr'),
    plants: sanitizeUniqueInstanceIds(map.plants, 'lp'),
    geysers: sanitizeUniqueInstanceIds(map.geysers, 'lg'),
    includedModules: sanitizeIncludedModules(map.includedModules, customModules),
  };
}
