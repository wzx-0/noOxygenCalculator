/**
 * Common hub material node IDs collapsed into inline port tags in MindMap graph view.
 * Isolated from wikiGraph.ts so utility modules do not pull in graph-pack.json eagerly.
 */
export const COMMON_HUB_MATERIALS: ReadonlySet<string> = new Set([
  'mat:water',
  'mat:polluted_water',
  'mat:steam',
  'mat:salt_water',
  'mat:brine',
  'mat:oxygen',
  'mat:polluted_oxygen',
  'mat:carbon_dioxide',
  'mat:hydrogen',
  'mat:sand',
  'mat:dirt',
  'mat:polluted_dirt',
  'mat:salt',
  'mat:igneous_rock',
  'mat:sedimentary_rock',
  'mat:meat',
  'mat:egg_shell',
  'mat:food_kcal',
  'mat:plant_husk',
  'mat:refined_metal',
]);
