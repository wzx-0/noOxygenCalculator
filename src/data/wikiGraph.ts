import {
  ALL_BUILDING_MAP,
  getActiveBuildings,
  getActiveGeysers,
  getActiveMaterialMap,
  getActiveMaterials,
} from './activeCatalog';
import { CRITTERS } from './critters';
import {
  calculateGeyserMetrics,
  createDefaultGeyserInstance,
} from './geysers';
import {
  DlcId,
  GeyserInstance,
  TimeUnit,
  WikiGraphDataset,
  WikiGraphEdge,
  WikiGraphNode,
  WikiSubgraphPreset,
} from '../types/oni';
import { formatRate } from '../utils/calculations';
import {
  getBuildingDisplay,
  getCritterDisplay,
  getPlantDisplay,
} from '../utils/entityDisplay';

export interface EcoConverterSpec {
  id: string;
  type: 'plant';
  name: string;
  enName: string;
  dlc: DlcId;
  category: string;
  unitLabel: string;
  inputs: Array<{ materialId: string; amountPerCycle: number }>;
  outputs: Array<{ materialId: string; amountPerCycle: number }>;
  note: string;
}

export const WIKI_PLANTS: EcoConverterSpec[] = [
  // ======================== BASE GAME PLANTS ========================
  {
    id: 'plant_mealwood',
    type: 'plant',
    name: '米虱木 (Mealwood)',
    enName: 'Mealwood',
    dlc: 'base',
    category: '基础农作物',
    unitLabel: '株',
    inputs: [{ materialId: 'dirt', amountPerCycle: 10 }],
    outputs: [
      { materialId: 'meal_lice', amountPerCycle: 0.333 },
      { materialId: 'plant_husk', amountPerCycle: 10 },
    ],
    note: '10 kg/周期 泥土，3 周期成熟产 1 份米虱 (600 kcal)；活体供滑鳞壁虎啃食。',
  },
  {
    id: 'plant_bristle_blossom',
    type: 'plant',
    name: '毛刺花 (Bristle Blossom)',
    enName: 'Bristle Blossom',
    dlc: 'base',
    category: '基础农作物',
    unitLabel: '株',
    inputs: [{ materialId: 'water', amountPerCycle: 20 }],
    outputs: [
      { materialId: 'bristle_berry', amountPerCycle: 0.167 },
      { materialId: 'plant_husk', amountPerCycle: 12 },
    ],
    note: '需光照 + 20 kg/周期 清水，6 周期收获毛刺浆果 (1,600 kcal)；可制作浆果糕或喂碎晶狐鹿。',
  },
  {
    id: 'plant_dusk_cap',
    type: 'plant',
    name: '夜幕菇 (Dusk Cap)',
    enName: 'Dusk Cap',
    dlc: 'base',
    category: '基础农作物',
    unitLabel: '株',
    inputs: [{ materialId: 'slime', amountPerCycle: 4 }],
    outputs: [{ materialId: 'mushroom', amountPerCycle: 0.133 }],
    note: '需 CO2 气体环境 + 4 kg/周期 菌泥，7.5 周期收获蘑菇 (2,400 kcal)，煎蘑菇 2,800 kcal。',
  },
  {
    id: 'plant_sleet_wheat',
    type: 'plant',
    name: '冰霜小麦 (Sleet Wheat)',
    enName: 'Sleet Wheat',
    dlc: 'base',
    category: '高级农作物',
    unitLabel: '株',
    inputs: [
      { materialId: 'water', amountPerCycle: 20 },
      { materialId: 'dirt', amountPerCycle: 5 },
    ],
    outputs: [
      { materialId: 'sleet_wheat_grain', amountPerCycle: 1.0 },
      { materialId: 'plant_husk', amountPerCycle: 18 },
    ],
    note: '-55°C~5°C，20 kg 水 + 5 kg 泥土/周期，18 周期产 18 粒冰霜麦粒 (1 粒/周期)，植物粉碎机榨咸乳或做浆果糕/冰霜汉堡。',
  },
  {
    id: 'plant_pincha_pepper',
    type: 'plant',
    name: '火椒藤 (Pincha Pepperplant)',
    enName: 'Pincha Pepperplant',
    dlc: 'base',
    category: '高级农作物',
    unitLabel: '株',
    inputs: [
      { materialId: 'polluted_water', amountPerCycle: 35 },
      { materialId: 'phosphorite', amountPerCycle: 1 },
    ],
    outputs: [{ materialId: 'pincha_peppernut', amountPerCycle: 0.5 }],
    note: '需倒挂 + 35°C~85°C，8 周期产 4 份火椒粒 (0.5 份/周期)，制作火椒面包/浓缩咖啡/香料。',
  },
  {
    id: 'plant_nosh_sprout',
    type: 'plant',
    name: '小吃芽 (Nosh Sprout)',
    enName: 'Nosh Sprout',
    dlc: 'base',
    category: '高级农作物',
    unitLabel: '株',
    inputs: [
      { materialId: 'ethanol', amountPerCycle: 20 },
      { materialId: 'dirt', amountPerCycle: 5 },
    ],
    outputs: [{ materialId: 'nosh_bean', amountPerCycle: 0.571 }],
    note: '0°C~30°C，20 kg 乙醇 + 5 kg 泥土/周期，21 周期产 12 粒小吃豆；植物粉碎机可压榨咸乳。',
  },
  {
    id: 'plant_waterweed',
    type: 'plant',
    name: '水草 (Waterweed)',
    enName: 'Waterweed',
    dlc: 'base',
    category: '水生农作物',
    unitLabel: '株',
    inputs: [
      { materialId: 'salt_water', amountPerCycle: 5 },
      { materialId: 'bleach_stone', amountPerCycle: 0.5 },
    ],
    outputs: [{ materialId: 'lettuce', amountPerCycle: 1.0 }],
    note: '22°C~65°C 水淹生长，12 周期产 12 份海生菜 (1 份/周期)，冰霜汉堡核心配菜。',
  },
  {
    id: 'plant_balm_lily',
    type: 'plant',
    name: '香脂百合 (Balm Lily)',
    enName: 'Balm Lily',
    dlc: 'base',
    category: '牧草/药用',
    unitLabel: '株',
    inputs: [],
    outputs: [{ materialId: 'balm_lily_flower', amountPerCycle: 0.083 }],
    note: '需氯气环境（35°C~85°C），零施肥零灌溉且不消耗氯气！每 12 周期产香脂百合花，毛鳞壁虎零成本牧草。',
  },
  {
    id: 'plant_arbor_tree',
    type: 'plant',
    name: '乔木树 (培育)',
    enName: 'Arbor Tree',
    dlc: 'base',
    category: '工业植物',
    unitLabel: '株',
    inputs: [
      { materialId: 'polluted_water', amountPerCycle: 70 },
      { materialId: 'dirt', amountPerCycle: 10 },
    ],
    outputs: [
      { materialId: 'wood', amountPerCycle: 333.33 },
      { materialId: 'plant_husk', amountPerCycle: 25 },
    ],
    note: '70 kg 污染水 + 10 kg 泥土/周期 -> ~333.3 kg/周期木材（5 枝干），U60 副产植物外壳。',
  },
  {
    id: 'plant_thimble_reed',
    type: 'plant',
    name: '顶针芦苇 (Thimble Reed)',
    enName: 'Thimble Reed',
    dlc: 'base',
    category: '工业植物',
    unitLabel: '株',
    inputs: [{ materialId: 'polluted_water', amountPerCycle: 160 }],
    outputs: [{ materialId: 'reed_fiber', amountPerCycle: 0.5 }],
    note: '高效消耗多余污染水（160 kg/周期），每 2 周期产出 1 份芦苇纤维；可诱导毛绒树鼠。',
  },
  {
    id: 'plant_oxyfern',
    type: 'plant',
    name: '氧齿蕨 (Oxyfern)',
    enName: 'Oxyfern',
    dlc: 'base',
    category: '制氧植物',
    unitLabel: '株',
    inputs: [
      { materialId: 'water', amountPerCycle: 19 },
      { materialId: 'dirt', amountPerCycle: 4 },
      { materialId: 'carbon_dioxide', amountPerCycle: 0.375 },
    ],
    outputs: [{ materialId: 'oxygen', amountPerCycle: 18.8 }],
    note: '消耗 0.625 g/s CO2 释放 31.3 g/s O2（约 3.2 株供 1 名复制人，野生 12.8 株）。',
  },
  {
    id: 'plant_dasha_saltvine',
    type: 'plant',
    name: '沙盐藤 (Dasha Saltvine)',
    enName: 'Dasha Saltvine',
    dlc: 'base',
    category: '工业植物',
    unitLabel: '株',
    inputs: [
      { materialId: 'chlorine', amountPerCycle: 3.6 },
      { materialId: 'sand', amountPerCycle: 7 },
    ],
    outputs: [{ materialId: 'salt', amountPerCycle: 10.83 }],
    note: '消耗 6 g/s 氯气 + 7 kg/周期沙子，每 6 周期产 65 kg 盐（10.83 kg/周期）。',
  },
  {
    id: 'plant_gas_grass',
    type: 'plant',
    name: '释气草 (Gas Grass)',
    enName: 'Gas Grass',
    dlc: 'base',
    category: '牧草',
    unitLabel: '株',
    inputs: [{ materialId: 'liquid_chlorine', amountPerCycle: 0.5 }],
    outputs: [{ materialId: 'plant_husk', amountPerCycle: 20 }],
    note: '消耗 500 g/周期 液态氯 + 强光（>10,000 lux），供释气海牛与 U60 魁梧海牛啃食（2~2.5 株/头）。',
  },
  {
    id: 'plant_wheezewort',
    type: 'plant',
    name: '冰息萝卜 (Wheezewort)',
    enName: 'Wheezewort',
    dlc: 'base',
    category: '制冷/辐射植物',
    unitLabel: '株',
    inputs: [{ materialId: 'phosphorite', amountPerCycle: 4 }],
    outputs: [{ materialId: 'radbolt', amountPerCycle: 48 }],
    note: '4 kg/周期 磷矿，吸收周围气体降温（氢气环境下约 -12 kDTU/s），眼冒金星下每株提供 480 rads/周期 稳定辐射源（配粒子发生器约产 48 辐射粒子/周期）。',
  },

  // ======================== SPACED OUT! PLANTS ========================
  {
    id: 'plant_bog_bucket',
    type: 'plant',
    name: '沼浆笼 (Bog Bucket)',
    enName: 'Bog Bucket',
    dlc: 'spaced_out',
    category: '眼冒金星农作物',
    unitLabel: '株',
    inputs: [{ materialId: 'polluted_water', amountPerCycle: 40 }],
    outputs: [{ materialId: 'bog_jelly', amountPerCycle: 0.15 }],
    note: '10°C~30°C，40 kg/周期 污染水，6.6 周期收获沼浆果冻 (1,840 kcal)，沼泽欢愉 2,240 kcal。',
  },
  {
    id: 'plant_grubfruit',
    type: 'plant',
    name: '虫果树 (Grubfruit Plant)',
    enName: 'Grubfruit Plant',
    dlc: 'spaced_out',
    category: '眼冒金星农作物',
    unitLabel: '株',
    inputs: [{ materialId: 'sulfur', amountPerCycle: 10 }],
    outputs: [{ materialId: 'grubfruit', amountPerCycle: 1.0 }],
    note: '10 kg/周期 硫，8 周期成熟；有虫果果虫/甜素甲虫照料时结出 8 份高营养虫果 (1.0 份/周期)，可制虫果果酱。',
  },
  {
    id: 'plant_saturn_critter_trap',
    type: 'plant',
    name: '土星动物捕草 (Saturn Critter Trap)',
    enName: 'Saturn Critter Trap',
    dlc: 'spaced_out',
    category: '核能/制氢植物',
    unitLabel: '株',
    inputs: [{ materialId: 'polluted_water', amountPerCycle: 10 }],
    outputs: [
      { materialId: 'hydrogen', amountPerCycle: 25 },
      { materialId: 'plant_husk', amountPerCycle: 15 },
    ],
    note: '捕食陆生小动物后持续释放 41.7 g/s 氢气（25 kg/周期）；人工种植需 10 kg/周期 污染水，树鼠野生种植零耗水。',
  },
  {
    id: 'plant_spindly_grubfruit',
    type: 'plant',
    name: '贫瘠虫果芽 (Spindly Grubfruit)',
    enName: 'Spindly Grubfruit Plant',
    dlc: 'spaced_out',
    category: '眼冒金星农作物',
    unitLabel: '株',
    inputs: [{ materialId: 'sulfur', amountPerCycle: 10 }],
    outputs: [{ materialId: 'grubfruit', amountPerCycle: 0.25 }],
    note: '未受甜素甲虫/虫果果虫照料的虫果树形态：4 周期成熟结 1 份贫瘠虫果（800 kcal），经小动物照料后转为高产虫果树。',
  },

  // ======================== FROSTY PLANET PACK PLANTS ========================
  {
    id: 'plant_alveo_vera',
    type: 'plant',
    name: '气囊芦荟 (Alveo Vera)',
    enName: 'Alveo Vera',
    dlc: 'frosty',
    category: '寒霜植物',
    unitLabel: '株',
    inputs: [
      { materialId: 'carbon_dioxide', amountPerCycle: 1.2 },
      { materialId: 'ice', amountPerCycle: 20 },
    ],
    outputs: [{ materialId: 'oxylite', amountPerCycle: 18 }],
    note: '2 g/s CO2 + 20 kg 冰/周期 -> 每 2 周期产 36 kg 氧石 (18 kg/周期)。',
  },
  {
    id: 'plant_bonbon_tree',
    type: 'plant',
    name: '糖心树 (Bonbon Tree)',
    enName: 'Bonbon Tree',
    dlc: 'frosty',
    category: '寒霜植物',
    unitLabel: '株',
    inputs: [{ materialId: 'snow', amountPerCycle: 100 }],
    outputs: [
      { materialId: 'nectar', amountPerCycle: 80 },
      { materialId: 'wood', amountPerCycle: 83.3 },
    ],
    note: '100 kg/周期 雪 + 强光 (10,000 lux)，5 枝留树满产 80 kg/周期 花蜜（野生 20 kg/周期），1 株培育正好养 2 只栓角海豹；砍伐枝干每枝产 75 kg 木材。',
  },
  {
    id: 'plant_plume_squash',
    type: 'plant',
    name: '羽叶果薯植株 (Plume Squash Plant)',
    enName: 'Plume Squash Plant',
    dlc: 'frosty',
    category: '寒霜植物',
    unitLabel: '株',
    inputs: [{ materialId: 'ethanol', amountPerCycle: 15 }],
    outputs: [
      { materialId: 'plume_squash_fruit', amountPerCycle: 0.111 },
      { materialId: 'plant_husk', amountPerCycle: 15 },
    ],
    note: '寒霜低温作物：每周期耗 15 kg 乙醇，9 周期收获羽叶果薯 (4,000 kcal)；绒犸兔与皇犸兔主粮。',
  },
  {
    id: 'plant_pikeapple_bush',
    type: 'plant',
    name: '刺壳果灌木 (Pikeapple Bush)',
    enName: 'Pikeapple Bush',
    dlc: 'frosty',
    category: '寒霜植物',
    unitLabel: '株',
    inputs: [{ materialId: 'phosphorite', amountPerCycle: 5 }],
    outputs: [{ materialId: 'pikeapple', amountPerCycle: 0.333 }],
    note: '寒霜开局作物：5 kg/周期 磷矿，3 周期结 1 个刺壳果 (800 kcal)，狐鹿主食。',
  },
  {
    id: 'plant_sherberry',
    type: 'plant',
    name: '雪莓 (Sherberry Plant)',
    enName: 'Sherberry Plant',
    dlc: 'frosty',
    category: '寒霜植物',
    unitLabel: '株',
    inputs: [],
    outputs: [
      { materialId: 'sherberry', amountPerCycle: 0.25 },
      { materialId: 'plant_husk', amountPerCycle: 8 },
    ],
    note: '寒霜野生不可人工培育植物（零施肥零灌溉，仅野外直接采摘雪莓用于前期过渡）。',
  },

  // ======================== PREHISTORIC PLANET PACK PLANTS ========================
  {
    id: 'plant_ovagro_vine',
    type: 'plant',
    name: '漫殖藤 (Ovagro Vine)',
    enName: 'Ovagro Vine',
    dlc: 'prehistoric',
    category: '史前植物',
    unitLabel: '株',
    inputs: [{ materialId: 'water', amountPerCycle: 90 }],
    outputs: [
      { materialId: 'plant_husk', amountPerCycle: 40 },
      { materialId: 'food_kcal', amountPerCycle: 500 },
    ],
    note: '史前卵果主节点固定消耗 90 kg/周期 清水（不论蔓延藤蔓数量），每 3 周期结卵果供块兽自动收获。',
  },
  {
    id: 'plant_seakomb',
    type: 'plant',
    name: '海梳蕨 (Seakomb)',
    enName: 'Seakomb',
    dlc: 'prehistoric',
    category: '史前植物',
    unitLabel: '株',
    inputs: [{ materialId: 'polluted_dirt', amountPerCycle: 10 }],
    outputs: [{ materialId: 'seakomb_leaf', amountPerCycle: 10 }],
    note: '史前水生蕨类，耗 10 kg/周期 污染土（非污染水），5 周期产 50 kg 海梳蕨叶 (10 kg/周期)，在植物粉碎机配水榨取植物油！',
  },
  {
    id: 'plant_lura',
    type: 'plant',
    name: '露饵花 (Lura Plant)',
    enName: 'Lura Plant',
    dlc: 'prehistoric',
    category: '史前植物',
    unitLabel: '株',
    inputs: [],
    outputs: [{ materialId: 'amber', amountPerCycle: 22 }],
    note: '零施肥零灌溉（不消耗污染水）！直接捕食飞行小动物（蚋虱/辐射蜂/发光虫/飞鱼等），每 12 周期消化产出 264 kg 琥珀 (22 kg/周期)，>98°C 热解为 80% 树脂 + 20% 化石！',
  },
  {
    id: 'plant_dewdripper',
    type: 'plant',
    name: '露珠藤 (Dew Dripper)',
    enName: 'Dew Dripper',
    dlc: 'prehistoric',
    category: '史前植物',
    unitLabel: '株',
    inputs: [{ materialId: 'brine_ice', amountPerCycle: 10 }],
    outputs: [{ materialId: 'brackene', amountPerCycle: 5 }],
    note: '史前低温倒挂植物，耗 10 kg/周期 浓盐冰，2 周期产 1 份露珠（植物粉碎机 2 份露珠榨 20 kg 咸乳，折合 5 kg/周期 咸乳），亦是逸蜥主食。',
  },
  {
    id: 'plant_megafrond',
    type: 'plant',
    name: '巨蕨 (Megafrond)',
    enName: 'Megafrond',
    dlc: 'prehistoric',
    category: '史前植物',
    unitLabel: '株',
    inputs: [{ materialId: 'chlorine', amountPerCycle: 54 }],
    outputs: [
      { materialId: 'sleet_wheat_grain', amountPerCycle: 4.0 },
      { materialId: 'plant_husk', amountPerCycle: 22 },
    ],
    note: '消耗 90 g/s (54 kg/周期) 氯气、零固液施肥，9 周期收获 36 粒巨蕨谷粒 (4.0 粒/周期，可替代冰霜麦粒)。',
  },
  {
    id: 'plant_sweatcorn',
    type: 'plant',
    name: '汗甜玉米秆 (Sweatcorn Stalk)',
    enName: 'Sweatcorn Stalk',
    dlc: 'prehistoric',
    category: '史前植物',
    unitLabel: '株',
    inputs: [{ materialId: 'peat', amountPerCycle: 10 }],
    outputs: [
      { materialId: 'sweatcorn', amountPerCycle: 0.333 },
      { materialId: 'plant_husk', amountPerCycle: 12 },
    ],
    note: '史前沼泽主粮：10 kg/周期 泥炭，3 周期结汗甜玉米并副产植物外壳，与块兽产泥炭形成自循环。',
  },
  {
    id: 'plant_snactus',
    type: 'plant',
    name: '菌斑果植株 (Snactus)',
    enName: 'Snactus',
    dlc: 'prehistoric',
    category: '史前植物',
    unitLabel: '株',
    inputs: [],
    outputs: [{ materialId: 'snac_fruit', amountPerCycle: 0.25 }],
    note: '史前野生不可人工培育植物（零施肥零灌溉，仅野外直接采摘菌斑果用于前期过渡）。',
  },
  {
    id: 'plant_mimika_bud',
    type: 'plant',
    name: '拟芽 (Mimika Bud)',
    enName: 'Mimika Bud',
    dlc: 'prehistoric',
    category: '史前生态植物',
    unitLabel: '株',
    inputs: [{ materialId: 'dirt', amountPerCycle: 10 }],
    outputs: [{ materialId: 'plant_husk', amountPerCycle: 8 }],
    note: '史前奇观伴生植物：消耗泥土培育并定时孵化拟蛾 (Mimika)，为温室全作物提供 +25% 免费授粉加速。',
  },

  // ======================== AQUATIC PLANET PACK PLANTS (4 BIOMES · 9 SPECIES) ========================
  // --- Kelp Forest ---
  {
    id: 'plant_aquatic_kelp',
    type: 'plant',
    name: '塔藻 (Tower Kelp)',
    enName: 'Tower Kelp',
    dlc: 'aquatic',
    category: '水生植物 · 藻林',
    unitLabel: '株',
    inputs: [
      { materialId: 'polluted_dirt', amountPerCycle: 50 },
      { materialId: 'polluted_water', amountPerCycle: 30 },
    ],
    outputs: [
      { materialId: 'nori', amountPerCycle: 20 },
      { materialId: 'plant_husk', amountPerCycle: 10 },
    ],
    note: '耗 50 kg/周期 污染土 + 30 kg/周期 污染水，孕育藻蝌蚪产出海苔 (Nori) 与植物外壳，供矿甲龟与寿司台使用。',
  },
  // --- Beach Biome ---
  {
    id: 'plant_gum_palm',
    type: 'plant',
    name: '粘胶棕榈 (Gum Palm · 沙滩)',
    enName: 'Gum Palm',
    dlc: 'aquatic',
    category: '水生植物 · 沙滩',
    unitLabel: '株',
    inputs: [{ materialId: 'sulfur', amountPerCycle: 20 }],
    outputs: [{ materialId: 'gum_wood', amountPerCycle: 70 }],
    note: '需宽液培砖，10 周期成熟，耗 20 kg/周期 硫收获 700 kg 粘胶木材 (70 kg/周期)，在植物粉碎机压榨胶乳 → 硫化器生产耐高温橡胶！',
  },
  {
    id: 'plant_sodicane',
    type: 'plant',
    name: '咸蔗 (Sodicane · 沙滩)',
    enName: 'Sodicane',
    dlc: 'aquatic',
    category: '水生植物 · 沙滩',
    unitLabel: '株',
    inputs: [{ materialId: 'salt', amountPerCycle: 10 }],
    outputs: [
      { materialId: 'pretzel_root', amountPerCycle: 0.25 },
      { materialId: 'food_kcal', amountPerCycle: 150 },
    ],
    note: '耗 10 kg/周期 盐，4 周期成熟收获 600 kcal 盐棒 (150 kcal/周期)，汪洋星前期耐盐口粮。',
  },
  {
    id: 'plant_mussel_sprout',
    type: 'plant',
    name: '贻贝芽 (Mussel Sprout · 沙滩野生)',
    enName: 'Mussel Sprout',
    dlc: 'aquatic',
    category: '水生植物 · 沙滩',
    unitLabel: '株',
    inputs: [],
    outputs: [{ materialId: 'food_kcal', amountPerCycle: 300 }],
    note: '水生沙滩零施肥野生潮间带作物：生长在浅水或湿沙上，无需灌溉施肥即可周期性收获高蛋白贝肉口粮。',
  },
  // --- Reef Biome ---
  {
    id: 'plant_flue_coral',
    type: 'plant',
    name: '烟囱珊瑚 (Flue Coral · 珊瑚礁制氧)',
    enName: 'Flue Coral',
    dlc: 'aquatic',
    category: '水生植物 · 珊瑚礁',
    unitLabel: '株',
    inputs: [
      { materialId: 'lime', amountPerCycle: 5 },
      { materialId: 'salt_water', amountPerCycle: 20 },
    ],
    outputs: [{ materialId: 'oxygen', amountPerCycle: 90 }],
    note: '需宽液培砖 + 2,500 lux 光照，耗 5 kg 石灰 + 20 kg 盐水/周期，释放 150 g/s 纯氧 (90 kg/周期，1 株养 1.5 人)；1 只灯喙鱼正好供 1 株烟囱珊瑚！',
  },
  {
    id: 'plant_starnacle',
    type: 'plant',
    name: '藤壶星 (Starnacle · 珊瑚礁产磷矿)',
    enName: 'Starnacle',
    dlc: 'aquatic',
    category: '水生植物 · 珊瑚礁',
    unitLabel: '株',
    inputs: [{ materialId: 'coquina', amountPerCycle: 20 }],
    outputs: [{ materialId: 'phosphorite', amountPerCycle: 20 }],
    note: '4 周期成熟，每周期耗 20 kg 壳灰岩，成熟产 80 kg 磷矿 (20 kg/周期，野生 5 kg/周期)；1 株培育藤壶星正好养 2 只灯喙鱼 (10 kg/只)！',
  },
  {
    id: 'plant_clampum',
    type: 'plant',
    name: '巨钳蚌 (Clampum · 珊瑚礁产珍珠)',
    enName: 'Clampum',
    dlc: 'aquatic',
    category: '水生植物 · 珊瑚礁',
    unitLabel: '株',
    inputs: [{ materialId: 'sand', amountPerCycle: 35 }],
    outputs: [{ materialId: 'pearl', amountPerCycle: 6.25 }],
    note: '需宽液培砖，8 周期成熟（野生 32 周期），耗 35 kg/周期 沙子产出 50 kg 珍珠 (6.25 kg/周期，野生 1.5625 kg/周期)；1 株培育正好养 2 只海马 (3.125 kg/只)！',
  },
  // --- Abyss Biome ---
  {
    id: 'plant_tublia',
    type: 'plant',
    name: '管虫 (Tublia · 深渊产塑料)',
    enName: 'Tublia',
    dlc: 'aquatic',
    category: '水生植物 · 深渊',
    unitLabel: '株',
    inputs: [
      { materialId: 'sulfur', amountPerCycle: 20 },
      { materialId: 'polluted_brine', amountPerCycle: 30 },
    ],
    outputs: [{ materialId: 'plastic', amountPerCycle: 25 }],
    note: '50°C~110°C 深海培育，8 周期成熟，耗 20 kg 硫 + 30 kg 污染浓盐水/周期收获 200 kg 塑料 (25 kg/周期)；2 株培育管虫正好供养 1 只彩斑鱿 (25%生长/周期)！',
  },
  {
    id: 'plant_pinpoket',
    type: 'plant',
    name: '针胆团 (Pinpoket · 深渊产钻石)',
    enName: 'Pinpoket',
    dlc: 'aquatic',
    category: '水生植物 · 深渊',
    unitLabel: '株',
    inputs: [{ materialId: 'refined_carbon', amountPerCycle: 5 }],
    outputs: [
      { materialId: 'pinpochi', amountPerCycle: 0.0625 },
      { materialId: 'diamond', amountPerCycle: 6.25 },
    ],
    note: '40°C~80°C，16 周期成熟，耗 5 kg/周期 精炼碳收获 1 单位针胆 (0.0625 单位/周期)，碎石机可磨出 100 kg 钻石 (折合 6.25 kg/周期) + 针胆黄！',
  },
];

export const WIKI_PLANT_MAP: Record<string, EcoConverterSpec> = Object.fromEntries(
  WIKI_PLANTS.map((p) => [p.id, p]),
);

/**
 * Compile the full ONI Wiki Knowledge Graph dynamically from all verified dictionaries:
 * - 150+ Materials (gases, liquids, raw minerals, metal ores, refined metals, crops, Aquatic/DLC intermediates)
 * - 140+ Building Recipes & Thermal Processes & Logistics Utilities
 * - 61 Critter Species & Morphs (Base + all 5 DLCs, including all 9 Aquatic critters + Morb)
 * - 40 Plants (Base + Spaced Out + Frosty + Prehistoric + all 9 Aquatic 4-biome plants)
 * - 29 Geysers, Vents, Metal Volcanoes & Aquatic Springs/Fissures
 */
export function buildWikiGraphDataset(
  userGeysers?: GeyserInstance[],
  enabledDlcs?: DlcId[],
): WikiGraphDataset {
  const MATERIALS = getActiveMaterials(enabledDlcs);
  const MATERIAL_MAP = getActiveMaterialMap(enabledDlcs);
  const BUILDINGS = getActiveBuildings(enabledDlcs);
  const GEYSERS = getActiveGeysers(enabledDlcs);

  const nodes: WikiGraphNode[] = [];
  const edges: WikiGraphEdge[] = [];
  const nodeIds = new Set<string>();
  const edgeKeys = new Set<string>();

  const pushNode = (node: WikiGraphNode) => {
    if (!nodeIds.has(node.id)) {
      nodeIds.add(node.id);
      nodes.push(node);
    }
  };

  const pushEdge = (edge: WikiGraphEdge) => {
    const dedupeKey = `${edge.source}->${edge.target}:${edge.relation}:${edge.materialId}`;
    if (!edgeKeys.has(dedupeKey)) {
      edgeKeys.add(dedupeKey);
      edges.push(edge);
    }
  };

  // 1. Materials (Gases, Liquids, Raw Minerals, Metal Ores, Refined Metals, Crops, Specials)
  for (const m of MATERIALS) {
    pushNode({
      id: `mat:${m.id}`,
      type: 'material',
      label: m.name,
      enLabel: m.enName,
      dlc: m.dlc,
      category: m.category,
      wikiNote: m.hazardNote ? `${m.note || ''}（${m.hazardNote}）` : m.note,
      wikiUrl: `https://oxygennotincluded.wiki.gg/wiki/${encodeURIComponent(
        m.enName.split('(')[0].trim().replace(/\s+/g, '_'),
      )}`,
    });
  }

  // 2. Buildings (Active vanilla + DLC + optional Industrial Revolution)
  for (const b of BUILDINGS) {
    const bNodeId = `bld:${b.id}`;
    const bDisp = getBuildingDisplay(b);
    pushNode({
      id: bNodeId,
      type: 'building',
      label: bDisp.name,
      enLabel: bDisp.purpose || b.enName,
      dlc: b.dlc,
      category: b.category,
      unitLabel: '台',
      powerW: b.powerW,
      heatKdtu: b.heatKdtu,
      wikiNote: b.note,
      wikiUrl: `https://oxygennotincluded.wiki.gg/wiki/${encodeURIComponent(
        b.enName.split('(')[0].trim().replace(/\s+/g, '_'),
      )}`,
    });

    for (const inp of b.inputs) {
      if (MATERIAL_MAP[inp.materialId]) {
        pushEdge({
          id: `e:${inp.materialId}->${bNodeId}`,
          source: `mat:${inp.materialId}`,
          target: bNodeId,
          ratePerCycle: inp.amountPerCycle,
          materialId: inp.materialId,
          relation: 'consumes',
        });
      }
    }
    for (const out of b.outputs) {
      if (MATERIAL_MAP[out.materialId]) {
        pushEdge({
          id: `e:${bNodeId}->${out.materialId}`,
          source: bNodeId,
          target: `mat:${out.materialId}`,
          ratePerCycle: out.amountPerCycle,
          materialId: out.materialId,
          relation: 'produces',
        });
      }
    }
  }

  const enabledDlcSet = enabledDlcs ? new Set<DlcId>(enabledDlcs) : null;
  const isMatEnabled = (matId: string): boolean => {
    const m = MATERIAL_MAP[matId];
    if (!m) return false;
    if (!enabledDlcSet) return true;
    return enabledDlcSet.has(m.dlc);
  };

  // 3. Critters (All 38 Species & Morphs — emitting ALL diet inputs & outputs!)
  for (const c of CRITTERS) {
    const cNodeId = `crt:${c.id}`;
    const cDisp = getCritterDisplay(c);
    const fmtCycle = (v: number) =>
      Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1);
    const eggNote =
      c.eggsPerCycleHappy > 0
        ? `产蛋周期：满幸福每 ${fmtCycle(1 / c.eggsPerCycleHappy)} 周期/枚（野生每 ${fmtCycle(1 / Math.max(0.0001, c.eggsPerCycleWild))} 周期/枚）`
        : '不产蛋';
    const baseNote = c.u60Note || c.diets[0]?.environmentNote || c.diets[0]?.label || '';
    pushNode({
      id: cNodeId,
      type: 'critter',
      label: cDisp.name,
      enLabel: cDisp.purpose || c.enName,
      dlc: c.dlc,
      category: c.isAquatic ? '水生小动物' : '陆生小动物',
      unitLabel: '只',
      wikiNote: `需空间 ${c.tilesPerCritter} 格/只 · ${eggNote}${baseNote ? `。${baseNote}` : ''}`,
      wikiUrl: `https://oxygennotincluded.wiki.gg/wiki/${encodeURIComponent(
        c.enName.split('/')[0].trim().replace(/\s+/g, '_'),
      )}`,
    });

    for (let dIdx = 0; dIdx < c.diets.length; dIdx++) {
      const diet = c.diets[dIdx];
      const critterActive = !enabledDlcSet || enabledDlcSet.has(c.dlc);
      if (critterActive) {
        if (diet.input && !isMatEnabled(diet.input.materialId)) continue;
        if (diet.outputs.some((o) => !isMatEnabled(o.materialId))) continue;
      }
      if (diet.input && MATERIAL_MAP[diet.input.materialId]) {
        pushEdge({
          id: `e:${diet.input.materialId}->${cNodeId}:${dIdx}`,
          source: `mat:${diet.input.materialId}`,
          target: cNodeId,
          ratePerCycle: diet.input.amountPerCycle,
          materialId: diet.input.materialId,
          relation: 'consumes',
        });
      }
      for (const out of diet.outputs) {
        if (MATERIAL_MAP[out.materialId]) {
          pushEdge({
            id: `e:${cNodeId}->${out.materialId}:${dIdx}`,
            source: cNodeId,
            target: `mat:${out.materialId}`,
            ratePerCycle: out.amountPerCycle,
            materialId: out.materialId,
            relation: 'produces',
          });
        }
      }
    }

    if (c.shearingOutputs) {
      for (const sh of c.shearingOutputs) {
        if (MATERIAL_MAP[sh.materialId]) {
          pushEdge({
            id: `e:${cNodeId}->sh:${sh.materialId}`,
            source: cNodeId,
            target: `mat:${sh.materialId}`,
            ratePerCycle: sh.amountPerCycle,
            materialId: sh.materialId,
            relation: 'produces',
            note: `修剪/挤取 ${sh.amountPerCycle >= 1 ? `${sh.amountPerCycle}` : sh.amountPerCycle.toFixed(2)}`,
          });
        }
      }
    }
    if (c.eggsPerCycleHappy > 0 && c.meatKgPerDeath > 0) {
      const meatId =
        c.meatType === 'pacu_fillet'
          ? 'pacu_fillet'
          : c.meatType === 'tough_meat'
            ? 'tough_meat'
            : 'meat';
      if (MATERIAL_MAP[meatId]) {
        pushEdge({
          id: `e:${cNodeId}->meat:${meatId}`,
          source: cNodeId,
          target: `mat:${meatId}`,
          ratePerCycle: Number((c.eggsPerCycleHappy * c.meatKgPerDeath).toFixed(3)),
          materialId: meatId,
          relation: 'produces',
          note: meatId === 'tough_meat' ? '产硬肉' : meatId === 'pacu_fillet' ? '产鱼片' : '产肉',
        });
      }
    }
    if (c.eggsPerCycleHappy > 0 && c.eggShellKgPerEgg > 0) {
      pushEdge({
        id: `e:${cNodeId}->shell`,
        source: cNodeId,
        target: 'mat:egg_shell',
        ratePerCycle: Number((c.eggsPerCycleHappy * c.eggShellKgPerEgg).toFixed(3)),
        materialId: 'egg_shell',
        relation: 'produces',
        note: '蛋壳',
      });
    }
  }

  // 4. Plants (All 26 Plants)
  for (const p of WIKI_PLANTS) {
    const pNodeId = `plt:${p.id}`;
    const pDisp = getPlantDisplay(p);
    pushNode({
      id: pNodeId,
      type: 'plant',
      label: pDisp.name,
      enLabel: pDisp.purpose || p.enName,
      dlc: p.dlc,
      category: p.category,
      unitLabel: p.unitLabel,
      wikiNote: p.note,
      wikiUrl: `https://oxygennotincluded.wiki.gg/wiki/${encodeURIComponent(
        p.enName.split('(')[0].trim().replace(/\s+/g, '_'),
      )}`,
    });

    const plantActive = !enabledDlcSet || enabledDlcSet.has(p.dlc);
    for (const inp of p.inputs) {
      if (MATERIAL_MAP[inp.materialId] && (!plantActive || isMatEnabled(inp.materialId))) {
        pushEdge({
          id: `e:${inp.materialId}->${pNodeId}`,
          source: `mat:${inp.materialId}`,
          target: pNodeId,
          ratePerCycle: inp.amountPerCycle,
          materialId: inp.materialId,
          relation: 'consumes',
        });
      }
    }
    for (const out of p.outputs) {
      if (MATERIAL_MAP[out.materialId] && (!plantActive || isMatEnabled(out.materialId))) {
        pushEdge({
          id: `e:${pNodeId}->${out.materialId}`,
          source: pNodeId,
          target: `mat:${out.materialId}`,
          ratePerCycle: out.amountPerCycle,
          materialId: out.materialId,
          relation: 'produces',
        });
      }
    }
  }

  // 5. All 26 Wiki Geysers, Vents & Metal Volcanoes
  const userGeyserByType = new Map<string, GeyserInstance>();
  if (userGeysers) {
    for (const ug of userGeysers) {
      if (!userGeyserByType.has(ug.geyserId)) {
        userGeyserByType.set(ug.geyserId, ug);
      }
    }
  }

  for (const g of GEYSERS) {
    const gNodeId = `gey:${g.id}`;
    const custom = userGeyserByType.get(g.id);
    const inst = custom
      ? { ...custom, count: 1 }
      : createDefaultGeyserInstance(g.id);
    const metrics = calculateGeyserMetrics(inst);
    const avgKgPerCycle = metrics ? Number(metrics.overallKgPerCycle.toFixed(1)) : 180;

    pushNode({
      id: gNodeId,
      type: 'geyser',
      label:
        custom && metrics && metrics.geotunerCount > 0
          ? `${g.name} (${metrics.geotunerCount}调谐)`
          : custom
            ? `${g.name} (已分析)`
            : g.name,
      enLabel: g.enName,
      dlc: g.dlc,
      category:
        g.category === 'metal_volcano'
          ? '金属火山'
          : g.category === 'water'
            ? '水源间歇泉'
            : g.category === 'gas'
              ? '气体喷孔'
              : '火山/油硫泉',
      unitLabel: '座',
      powerW: metrics && metrics.estimatedTurbineW > 50 ? -Math.round(metrics.estimatedTurbineW) : 0,
      heatKdtu: metrics ? Number(metrics.extractableHeatKdtu.toFixed(1)) : 0,
      wikiNote: `${g.note}（全周期均值 ${avgKgPerCycle} kg/周期，喷出温度 ${metrics ? metrics.tunedTempC : g.outputTempC}°C${
        metrics && metrics.geotunerCount > 0
          ? `，已启用 ${metrics.geotunerCount} 台地热调谐 +${metrics.geotunerCount * 20}%`
          : '，可配 0~5 台地质调谐仪最高 +100% 增产'
      }）`,
      wikiUrl: `https://oxygennotincluded.wiki.gg/wiki/${encodeURIComponent(
        g.enName.replace(/\s+/g, '_'),
      )}`,
    });

    if (MATERIAL_MAP[g.outputMaterialId] && avgKgPerCycle > 0) {
      pushEdge({
        id: `e:${gNodeId}->${g.outputMaterialId}`,
        source: gNodeId,
        target: `mat:${g.outputMaterialId}`,
        ratePerCycle: avgKgPerCycle,
        materialId: g.outputMaterialId,
        relation: 'produces',
        note: g.twoStageDrill ? g.twoStageDrill.stage1Label : undefined,
      });
    }
    if (
      metrics &&
      metrics.secondaryOutputMaterialId &&
      metrics.secondaryOutputKgPerCycle > 0 &&
      MATERIAL_MAP[metrics.secondaryOutputMaterialId]
    ) {
      pushEdge({
        id: `e:${gNodeId}->${metrics.secondaryOutputMaterialId}:drill`,
        source: gNodeId,
        target: `mat:${metrics.secondaryOutputMaterialId}`,
        ratePerCycle: Number(metrics.secondaryOutputKgPerCycle.toFixed(1)),
        materialId: metrics.secondaryOutputMaterialId,
        relation: 'produces',
        note: g.twoStageDrill?.stage2Label || '钻机破除产出',
      });
    }
    if (
      metrics &&
      metrics.drillInputMaterialId &&
      metrics.drillInputKgPerCycle > 0 &&
      MATERIAL_MAP[metrics.drillInputMaterialId]
    ) {
      pushEdge({
        id: `e:${metrics.drillInputMaterialId}->${gNodeId}:drill`,
        source: `mat:${metrics.drillInputMaterialId}`,
        target: gNodeId,
        ratePerCycle: Number(metrics.drillInputKgPerCycle.toFixed(1)),
        materialId: metrics.drillInputMaterialId,
        relation: 'consumes',
        note: `${g.twoStageDrill?.drillBuildingName || '海洋钻机'}钻破耗材`,
      });
    }
  }

  // 6. Complete Ecological Grazing, Phase Change & Critter Morph Evolution Links
  const extraLinks: Array<{
    source: string;
    target: string;
    ratePerCycle: number;
    materialId: string;
    relation: WikiGraphEdge['relation'];
    note: string;
  }> = [
    // --- Live Plant Grazing ---
    { source: 'plt:plant_balm_lily', target: 'crt:drecko', ratePerCycle: 0.75, materialId: 'balm_lily_flower', relation: 'grazes', note: '0.75 株百合/只' },
    { source: 'plt:plant_pincha_pepper', target: 'crt:drecko', ratePerCycle: 1.0, materialId: 'pincha_peppernut', relation: 'grazes', note: '1 株火椒藤/只' },
    { source: 'plt:plant_mealwood', target: 'crt:glossy_drecko', ratePerCycle: 1.5, materialId: 'meal_lice', relation: 'grazes', note: '1.5 株米虱木/只' },
    { source: 'plt:plant_bristle_blossom', target: 'crt:glossy_drecko', ratePerCycle: 1.0, materialId: 'bristle_berry', relation: 'grazes', note: '1 株毛刺花/只' },
    { source: 'plt:plant_gas_grass', target: 'crt:gassy_moo', ratePerCycle: 2.0, materialId: 'plant_husk', relation: 'grazes', note: '2 株释气草/头' },
    { source: 'plt:plant_gas_grass', target: 'crt:husky_moo', ratePerCycle: 2.5, materialId: 'plant_husk', relation: 'grazes', note: '2.5 株释气草/头' },
    { source: 'plt:plant_plume_squash', target: 'crt:bammoth', ratePerCycle: 2.0, materialId: 'plume_squash_fruit', relation: 'grazes', note: '2 株羽叶果薯/只' },
    { source: 'plt:plant_plume_squash', target: 'crt:regal_bammoth', ratePerCycle: 2.0, materialId: 'plume_squash_fruit', relation: 'grazes', note: '2 株羽叶果薯/只' },
    { source: 'plt:plant_pikeapple_bush', target: 'crt:flox', ratePerCycle: 1.25, materialId: 'pikeapple', relation: 'grazes', note: '1.25 株刺壳果灌木/只' },
    { source: 'plt:plant_bristle_blossom', target: 'crt:shatter_flox', ratePerCycle: 1.5, materialId: 'bristle_berry', relation: 'grazes', note: '1.5 株毛刺花/只' },
    { source: 'plt:plant_ovagro_vine', target: 'crt:lumb', ratePerCycle: 1.5, materialId: 'plant_husk', relation: 'grazes', note: '啃食卵果藤' },
    { source: 'plt:plant_ovagro_vine', target: 'crt:spiny_lumb', ratePerCycle: 2.0, materialId: 'plant_husk', relation: 'grazes', note: '2×2 自动收卵果藤' },
    { source: 'plt:plant_arbor_tree', target: 'crt:pip', ratePerCycle: 0.67, materialId: 'wood', relation: 'grazes', note: '啃树枝/自然种植' },
    { source: 'plt:plant_thimble_reed', target: 'crt:cuddle_pip', ratePerCycle: 1.0, materialId: 'reed_fiber', relation: 'grazes', note: '啃芦苇/加速孵蛋' },
    { source: 'plt:plant_aquatic_kelp', target: 'crt:merpip', ratePerCycle: 1.0, materialId: 'nori', relation: 'grazes', note: '水底自然种植塔藻' },
    { source: 'plt:plant_aquatic_kelp', target: 'crt:kelpole', ratePerCycle: 1.0, materialId: 'nori', relation: 'grazes', note: '啃食塔藻/海苔' },
    { source: 'plt:plant_tublia', target: 'crt:glo_squid', ratePerCycle: 2.0, materialId: 'plastic', relation: 'grazes', note: '2 株培育管虫养 1 只彩斑鱿 (25%生长/周期)' },
    { source: 'plt:plant_starnacle', target: 'crt:beakon', ratePerCycle: 0.5, materialId: 'phosphorite', relation: 'grazes', note: '1 株培育藤壶星养 2 只灯喙鱼' },
    { source: 'plt:plant_waterweed', target: 'crt:blowter', ratePerCycle: 1.0, materialId: 'lettuce', relation: 'grazes', note: '1 株水草养 1 只鼓气鱼制氧' },
    { source: 'plt:plant_mimika_bud', target: 'crt:mimika', ratePerCycle: 1.0, materialId: 'plant_husk', relation: 'grazes', note: '花蕾孵化拟蛾授粉' },
    { source: 'plt:plant_sweatcorn', target: 'crt:mimika', ratePerCycle: 1.0, materialId: 'sweatcorn', relation: 'grazes', note: '授粉加速汗甜玉米 +25%' },
    { source: 'crt:gnit', target: 'plt:plant_lura', ratePerCycle: 1.0, materialId: 'amber', relation: 'grazes', note: '零施肥捕食飞行小动物 (蚋虱/辐射蜂/发光虫) 产琥珀' },

    // --- Key Phase Changes ---
    { source: 'mat:resin', target: 'mat:isoresin', ratePerCycle: 25, materialId: 'isoresin', relation: 'phase_change', note: '>125°C 沸腾 (25%)' },
    { source: 'mat:brine_ice', target: 'mat:brine', ratePerCycle: 100, materialId: 'brine', relation: 'phase_change', note: '>-16.5°C 融化' },
    { source: 'mat:polluted_ice', target: 'mat:polluted_water', ratePerCycle: 100, materialId: 'polluted_water', relation: 'phase_change', note: '>-20.6°C 融化' },
    { source: 'mat:ice', target: 'mat:water', ratePerCycle: 100, materialId: 'water', relation: 'phase_change', note: '>0°C 融化' },
    { source: 'mat:snow', target: 'mat:water', ratePerCycle: 100, materialId: 'water', relation: 'phase_change', note: '>0°C 融化' },
    { source: 'mat:magma', target: 'mat:igneous_rock', ratePerCycle: 100, materialId: 'igneous_rock', relation: 'phase_change', note: '<1409°C 固化火成岩' },
    { source: 'mat:steam', target: 'mat:water', ratePerCycle: 100, materialId: 'water', relation: 'phase_change', note: '<99°C 冷凝成水' },
    { source: 'mat:petroleum', target: 'mat:sour_gas', ratePerCycle: 100, materialId: 'sour_gas', relation: 'phase_change', note: '>538.9°C 裂解高硫气' },
    { source: 'mat:sour_gas', target: 'mat:liquid_methane', ratePerCycle: 67, materialId: 'liquid_methane', relation: 'phase_change', note: '<-161.5°C 冷凝 (67%)' },
    { source: 'mat:liquid_methane', target: 'mat:natural_gas', ratePerCycle: 100, materialId: 'natural_gas', relation: 'phase_change', note: '>-161.5°C 汽化天然气' },
    { source: 'mat:chlorine', target: 'mat:liquid_chlorine', ratePerCycle: 100, materialId: 'liquid_chlorine', relation: 'phase_change', note: '<-34.6°C 液化液氯' },
    { source: 'mat:liquid_co2', target: 'mat:carbon_dioxide', ratePerCycle: 100, materialId: 'carbon_dioxide', relation: 'phase_change', note: '>-48.1°C 汽化 CO2' },
    { source: 'mat:brackene', target: 'mat:brackwax', ratePerCycle: 10, materialId: 'brackwax', relation: 'phase_change', note: '>82°C 沸腾出 10% 咸乳蜡' },
    { source: 'mat:plastic', target: 'mat:naphtha', ratePerCycle: 100, materialId: 'naphtha', relation: 'phase_change', note: '>160°C 熔化为石脑油' },
    { source: 'mat:mucin', target: 'mat:polluted_water', ratePerCycle: 70, materialId: 'polluted_water', relation: 'phase_change', note: '>90°C 沸腾产 70% 污水 + 30% 菌泥' },
    { source: 'mat:polluted_brine', target: 'mat:steam', ratePerCycle: 70, materialId: 'steam', relation: 'phase_change', note: '>103.5°C 沸腾淡化+盐+污染土' },
    { source: 'mat:mud', target: 'mat:steam', ratePerCycle: 60, materialId: 'steam', relation: 'phase_change', note: '>100°C 烘烤出 60% 蒸汽' },
    { source: 'mat:mud', target: 'mat:dirt', ratePerCycle: 40, materialId: 'dirt', relation: 'phase_change', note: '>100°C 烘烤留 40% 泥土' },
    { source: 'mat:nectar', target: 'mat:sucrose', ratePerCycle: 23, materialId: 'sucrose', relation: 'phase_change', note: '>160°C 沸腾出 23% 蔗糖' },
    { source: 'mat:nectar', target: 'mat:steam', ratePerCycle: 77, materialId: 'steam', relation: 'phase_change', note: '>160°C 沸腾出 77% 蒸汽' },
    { source: 'mat:tallow', target: 'mat:biodiesel', ratePerCycle: 100, materialId: 'biodiesel', relation: 'phase_change', note: '>83°C 熔化为生物柴油' },
    { source: 'mat:phyto_oil', target: 'mat:algae', ratePerCycle: 66.7, materialId: 'algae', relation: 'phase_change', note: '>78°C 热解产 66.7% 藻类 + 33.3% CO2' },
    { source: 'mat:cinnabar_ore', target: 'mat:mercury', ratePerCycle: 100, materialId: 'mercury', relation: 'phase_change', note: '>580°C 熔融产汞' },
    { source: 'mat:gunk', target: 'mat:petroleum', ratePerCycle: 50, materialId: 'petroleum', relation: 'phase_change', note: '>200°C 高温裂解回收石油' },
    { source: 'mat:amber', target: 'mat:resin', ratePerCycle: 80, materialId: 'resin', relation: 'phase_change', note: '>98°C 热解 80% 树脂' },
    { source: 'mat:amber', target: 'mat:fossil', ratePerCycle: 20, materialId: 'fossil', relation: 'phase_change', note: '>98°C 热解 20% 化石' },
    { source: 'mat:peat', target: 'mat:coal', ratePerCycle: 100, materialId: 'coal', relation: 'phase_change', note: '>229.9°C 热解变煤' },
    { source: 'mat:shale', target: 'mat:magma', ratePerCycle: 100, materialId: 'magma', relation: 'phase_change', note: '>826.9°C 熔融岩浆' },
    { source: 'mat:shale', target: 'bld:rock_crusher_sand', ratePerCycle: 100, materialId: 'sand', relation: 'phase_change', note: '史前矿岩粉碎碾沙' },
    { source: 'mat:iridium', target: 'mat:refined_metal', ratePerCycle: 100, materialId: 'iridium', relation: 'phase_change', note: '史前顶级精炼金属 (+500°C)' },
    { source: 'mat:latex', target: 'mat:plastic', ratePerCycle: 100, materialId: 'plastic', relation: 'phase_change', note: '>99.4°C 高温固化塑料' },
    { source: 'mat:rubber', target: 'mat:naphtha', ratePerCycle: 100, materialId: 'naphtha', relation: 'phase_change', note: '>220°C 高温熔化石脑油' },
    { source: 'mat:shed_exoskeleton', target: 'mat:lime', ratePerCycle: 100, materialId: 'lime', relation: 'phase_change', note: '>280°C 焙烧石灰' },

    // --- DLC Functional Utility / Station / Environment Links ---
    { source: 'mat:radbolt', target: 'bld:radbolt_reflector', ratePerCycle: 100, materialId: 'radbolt', relation: 'phase_change', note: '粒子束变向传输' },
    { source: 'bld:mercury_ceiling_light', target: 'plt:plant_bonbon_tree', ratePerCycle: 1, materialId: 'mercury', relation: 'grazes', note: '高照度促花蜜产出' },
    { source: 'gey:tidal_spring', target: 'bld:tidal_turbine', ratePerCycle: 1, materialId: 'salt_water', relation: 'grazes', note: '潮汐水流驱动 300W' },
    { source: 'mat:salt_water', target: 'bld:tidal_turbine', ratePerCycle: 1000, materialId: 'salt_water', relation: 'phase_change', note: '潮汐水力发电' },
    { source: 'crt:orehull', target: 'bld:aquatic_shearing_station', ratePerCycle: 1, materialId: 'iron_ore', relation: 'grazes', note: '水下修剪矿甲龟' },
    { source: 'bld:aquatic_shearing_station', target: 'mat:iron_ore', ratePerCycle: 100, materialId: 'iron_ore', relation: 'phase_change', note: '修剪再生铁矿石' },
    { source: 'crt:seaquine', target: 'bld:aquatic_milking_station', ratePerCycle: 1, materialId: 'ovolene', relation: 'grazes', note: '水下挤取海马卵浆' },
    { source: 'crt:glo_squid', target: 'bld:aquatic_milking_station', ratePerCycle: 1, materialId: 'squid_ink', relation: 'grazes', note: '水下挤取彩斑鱿墨汁' },
    { source: 'bld:aquatic_milking_station', target: 'mat:ovolene', ratePerCycle: 60, materialId: 'ovolene', relation: 'phase_change', note: '产出卵浆原液' },
    { source: 'bld:aquatic_milking_station', target: 'mat:squid_ink', ratePerCycle: 20, materialId: 'squid_ink', relation: 'phase_change', note: '产出鱿鱼墨汁' },

    // --- Complete Critter Morph Evolution Tree ---
    { source: 'crt:hatch', target: 'crt:stone_hatch', ratePerCycle: 1, materialId: 'sedimentary_rock', relation: 'mutates', note: '吃沉积岩变异' },
    { source: 'crt:hatch', target: 'crt:sage_hatch', ratePerCycle: 1, materialId: 'dirt', relation: 'mutates', note: '吃泥土变异' },
    { source: 'crt:stone_hatch', target: 'crt:smooth_hatch', ratePerCycle: 1, materialId: 'copper_ore', relation: 'mutates', note: '吃金属矿变异' },
    { source: 'crt:drecko', target: 'crt:glossy_drecko', ratePerCycle: 1, materialId: 'meal_lice', relation: 'mutates', note: '啃米虱木变异' },
    { source: 'crt:pacu', target: 'crt:tropical_pacu', ratePerCycle: 1, materialId: 'water', relation: 'mutates', note: '温水 >35°C 变异' },
    { source: 'crt:pacu', target: 'crt:gulp_fish', ratePerCycle: 1, materialId: 'polluted_water', relation: 'mutates', note: '冷水 <5°C 变异' },
    { source: 'crt:pokeshell', target: 'crt:oakshell', ratePerCycle: 1, materialId: 'ethanol', relation: 'mutates', note: '浸泡乙醇变异' },
    { source: 'crt:pokeshell', target: 'crt:sanishell', ratePerCycle: 1, materialId: 'water', relation: 'mutates', note: '浸泡清水变异' },
    { source: 'crt:puft', target: 'crt:puft_prince', ratePerCycle: 1, materialId: 'polluted_oxygen', relation: 'mutates', note: '群居/自然变异' },
    { source: 'crt:puft_prince', target: 'crt:dense_puft', ratePerCycle: 1, materialId: 'oxygen', relation: 'mutates', note: '吸氧气变异' },
    { source: 'crt:puft_prince', target: 'crt:squeaky_puft', ratePerCycle: 1, materialId: 'chlorine', relation: 'mutates', note: '吸氯气变异' },
    { source: 'crt:slickster', target: 'crt:molten_slickster', ratePerCycle: 1, materialId: 'petroleum', relation: 'mutates', note: '高温 >100°C 变异' },
    { source: 'crt:slickster', target: 'crt:longhair_slickster', ratePerCycle: 1, materialId: 'oxygen', relation: 'mutates', note: '低温 <60°C 变异' },
    { source: 'crt:pip', target: 'crt:cuddle_pip', ratePerCycle: 1, materialId: 'reed_fiber', relation: 'mutates', note: '啃顶针芦苇变异' },
    { source: 'crt:pip', target: 'crt:merpip', ratePerCycle: 1, materialId: 'salt_water', relation: 'mutates', note: '水生树鼠变种' },
    { source: 'crt:shove_vole', target: 'crt:delecta_vole', ratePerCycle: 1, materialId: 'tonic_root', relation: 'mutates', note: '温度 >60°C 变异' },
    { source: 'crt:shine_bug', target: 'crt:sun_bug', ratePerCycle: 1, materialId: 'bristle_berry', relation: 'mutates', note: '喂毛刺浆果' },
    { source: 'crt:sun_bug', target: 'crt:royal_bug', ratePerCycle: 1, materialId: 'mushroom', relation: 'mutates', note: '喂煎蘑菇' },
    { source: 'crt:royal_bug', target: 'crt:coral_bug', ratePerCycle: 1, materialId: 'pincha_peppernut', relation: 'mutates', note: '喂火椒粒' },
    { source: 'crt:coral_bug', target: 'crt:azure_bug', ratePerCycle: 1, materialId: 'sleet_wheat_grain', relation: 'mutates', note: '喂冰霜面包' },
    { source: 'crt:azure_bug', target: 'crt:abyss_bug', ratePerCycle: 1, materialId: 'meat', relation: 'mutates', note: '喂烤肉串' },
    { source: 'crt:abyss_bug', target: 'crt:radiant_bug', ratePerCycle: 1, materialId: 'radbolt', relation: 'mutates', note: '终阶辐射变异' },
    { source: 'crt:gassy_moo', target: 'crt:husky_moo', ratePerCycle: 1, materialId: 'biodiesel', relation: 'mutates', note: 'U60 柴油海牛变种' },
    { source: 'crt:plug_slug', target: 'crt:smog_slug', ratePerCycle: 1, materialId: 'hydrogen', relation: 'mutates', note: '气体环境变异' },
    { source: 'crt:plug_slug', target: 'crt:sponge_slug', ratePerCycle: 1, materialId: 'water', relation: 'mutates', note: '液体环境变异' },
    { source: 'crt:sweetle', target: 'crt:grubgrub', ratePerCycle: 1, materialId: 'grubfruit', relation: 'mutates', note: '接触虫果树变异' },
    { source: 'crt:flox', target: 'crt:shatter_flox', ratePerCycle: 1, materialId: 'bristle_berry', relation: 'mutates', note: '喂毛刺浆果变异' },
    { source: 'crt:bammoth', target: 'crt:regal_bammoth', ratePerCycle: 1, materialId: 'gold_amalgam', relation: 'mutates', note: '高装饰环境变异' },
    { source: 'crt:lumb', target: 'crt:spiny_lumb', ratePerCycle: 1, materialId: 'peat', relation: 'mutates', note: '史前变种分化' },
    { source: 'crt:lumb', target: 'crt:leafy_lumb', ratePerCycle: 1, materialId: 'carbon_dioxide', relation: 'mutates', note: 'CO2 环境变异' },
    { source: 'crt:slogo', target: 'crt:glidgo', ratePerCycle: 1, materialId: 'gold_amalgam', relation: 'mutates', note: '金螺变种' },
  ];

  const nodeByIdForExtra = new Map(nodes.map((n) => [n.id, n]));
  for (const l of extraLinks) {
    if (nodeIds.has(l.source) && nodeIds.has(l.target)) {
      if (enabledDlcSet) {
        const sn = nodeByIdForExtra.get(l.source);
        const tn = nodeByIdForExtra.get(l.target);
        if (sn && tn) {
          const sOn = enabledDlcSet.has(sn.dlc);
          const tOn = enabledDlcSet.has(tn.dlc);
          if (sOn !== tOn) continue;
        }
      }
      pushEdge({
        id: `ex:${l.source}->${l.target}:${l.relation}`,
        ...l,
      });
    }
  }

  return {
    schemaVersion: '2.0.0',
    gameVersion: 'Oxygen Not Included U60 + All 5 DLCs (Complete Wiki)',
    generatedAt: '2026-11-29',
    sourceWiki: 'https://oxygennotincluded.wiki.gg',
    nodes,
    edges,
  };
}

const _BASE_GRAPH_FOR_PRESETS = buildWikiGraphDataset(undefined, [
  'base',
  'spaced_out',
  'frosty',
  'bionic',
  'prehistoric',
  'aquatic',
  'industrial_rev',
]);

/**
 * Automatically collect 100% of all nodes introduced by a specific DLC
 * (all machines/buildings, critters & morphs, plants, geysers/volcanoes, and materials),
 * plus all directly connected I/O material nodes (and phase-change/evolution neighbors),
 * plus curated cross-DLC bridge nodes so each single-DLC Full-Route Preset has zero omissions.
 */
function buildDlcFullRouteNodeIds(dlc: DlcId, bridgeNodeIds: string[] = []): string[] {
  const idSet = new Set<string>();
  const nodeMap = new Map(_BASE_GRAPH_FOR_PRESETS.nodes.map((n) => [n.id, n]));

  for (const n of _BASE_GRAPH_FOR_PRESETS.nodes) {
    if (n.dlc === dlc) {
      idSet.add(n.id);
    }
  }

  const ownSet = new Set(idSet);
  for (const e of _BASE_GRAPH_FOR_PRESETS.edges) {
    if (ownSet.has(e.source)) {
      const t = nodeMap.get(e.target);
      if (t && (t.type === 'material' || t.dlc === dlc)) {
        idSet.add(t.id);
      }
    }
    if (ownSet.has(e.target)) {
      const s = nodeMap.get(e.source);
      if (s && (s.type === 'material' || s.dlc === dlc)) {
        idSet.add(s.id);
      }
    }
  }

  for (const bId of bridgeNodeIds) {
    if (nodeMap.has(bId)) {
      idSet.add(bId);
    }
  }

  return Array.from(idSet);
}

export const DLC_FULL_ROUTE_SHORTCUTS: Array<{
  dlcId: DlcId;
  presetId: string;
  label: string;
  badge: string;
}> = [
  {
    dlcId: 'spaced_out',
    presetId: 'sub_spaced_out_nuclear_steel',
    label: '眼冒金星 · 全路线',
    badge: '13建筑 / 6动物 / 4植物 / 5泉 / 相变',
  },
  {
    dlcId: 'frosty',
    presetId: 'sub_frosty_cold_eco',
    label: '寒霜行星 · 全路线',
    badge: '5建筑 / 5动物 / 5植物 / 8物质 / 相变',
  },
  {
    dlcId: 'bionic',
    presetId: 'sub_bionic_lube_power',
    label: '仿生增幅 · 全路线',
    badge: '能量块 / 润滑油 / 粘渣油 / 氧气罐闭环',
  },
  {
    dlcId: 'prehistoric',
    presetId: 'sub_prehistoric_rust_algae',
    label: '史前行星 · 全路线',
    badge: '5建筑 / 8动物 / 8植物 / 镍火山 / 琥珀',
  },
  {
    dlcId: 'aquatic',
    presetId: 'sub_aquatic_merpip_pearl',
    label: '水生行星 · 全路线',
    badge: '15建筑 / 9动物 / 9植物 / 3泉 / 4生态',
  },
  {
    dlcId: 'base',
    presetId: 'sub_u60_plywood_biodiesel',
    label: 'U60 更新 · 全路线',
    badge: '胶合板 / 生物柴油 / 魁梧海牛',
  },
  {
    dlcId: 'industrial_rev',
    presetId: 'sub_ir_full_overhaul',
    label: '工业革命 MOD · 全路线',
    badge: '化工酸洗 / 电弧炉冶金 / 生化柴油 / 钻井 / 核能',
  },
];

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

export const WIKI_SUBGRAPH_PRESETS: WikiSubgraphPreset[] = [
  {
    id: 'sub_thermal_phase_cracking',
    name: '[工业] 热力相变 · 盐水/污盐水/粘蛋白煮沸 · 石油/高硫气裂变与熔融炉',
    subtitle: '本体盐水/石油/高硫气/浮土 · 眼冒异构树液煮沸 · 咸乳蜡沸腾 · 水生污染浓盐水/粘蛋白煮沸',
    domain: 'industrial',
    dlcRequired: ['base'],
    focusNodeId: 'bld:salt_water_boiler',
    mindMapRoots: [
      'bld:salt_water_boiler',
      'bld:thermal_oil_boiler',
      'bld:petroleum_sour_gas_cracker',
      'bld:resin_isoresin_boiler',
      'bld:polluted_brine_boiler',
    ],
    defaultTargetNodeId: 'mat:water',
    defaultTargetRate: 2400,
    description:
      '全版本热力相变与裂解总图：本体盐水/浓盐水/污水蒸发、原油/高硫气裂变、煤炭烤精炼碳、浮土熔炉；新增眼冒金星树液沸腾异构树液、咸乳煮沸咸乳蜡，以及水生行星污染浓盐水煮沸淡化与粘蛋白煮沸回收污水路线。',
    nodeIds: [
      'gey:salt_water_geyser',
      'gey:cool_salt_slush_geyser',
      'gey:polluted_water_vent',
      'gey:polluted_brine_vent',
      'mat:salt_water',
      'mat:brine',
      'mat:polluted_water',
      'mat:polluted_brine',
      'mat:mucin',
      'bld:salt_water_boiler',
      'bld:brine_boiler',
      'bld:pwater_boiler',
      'bld:polluted_brine_boiler',
      'bld:mucin_boiler',
      'mat:steam',
      'bld:steam_condenser_cycle',
      'mat:water',
      'mat:salt',
      'mat:polluted_dirt',
      'bld:oil_well',
      'mat:crude_oil',
      'bld:thermal_oil_boiler',
      'mat:petroleum',
      'bld:petroleum_sour_gas_cracker',
      'mat:sour_gas',
      'bld:sour_gas_condenser',
      'mat:natural_gas',
      'mat:sulfur',
      'bld:natural_gas_generator',
      'mat:coal',
      'bld:coal_carbon_cooker',
      'mat:refined_carbon',
      'mat:plastic',
      'bld:plastic_naphtha_melter',
      'mat:naphtha',
      'mat:regolith',
      'bld:regolith_melter',
      'mat:igneous_rock',
      'mat:resin',
      'bld:resin_isoresin_boiler',
      'mat:isoresin',
      'mat:brackene',
      'bld:brackwax_boiler',
      'mat:brackwax',
    ],
  },
  {
    id: 'sub_metallurgy_volcanoes',
    name: '[工业] 金属矿石冶炼 · 全 8 种金属火山与各 DLC 再生矿/石灰网',
    subtitle: '本体火山/光滑哈奇 · 眼冒铝钴钨铌 · 寒霜皇犸兔金/朱砂汞 · 史前镍火山/颚鱼铁锈 · 水生矿甲龟铁/金螺/灯喙鱼石灰',
    domain: 'industrial',
    dlcRequired: ['base'],
    focusNodeId: 'mat:steel',
    mindMapRoots: [
      'mat:steel',
      'bld:metal_refinery_steel',
      'mat:iron',
      'mat:lime',
      'mat:refined_carbon',
    ],
    defaultTargetNodeId: 'mat:steel',
    defaultTargetRate: 1500,
    description:
      '涵盖全版本所有金属冶炼与炼钢石灰来源：8 种金属火山（含眼冒铝/钴/钨/铌、史前镍火山），以及寒霜皇犸兔再生金汞齐/朱砂压汞、史前颚鱼铁锈熔铁、水生矿甲龟再生铁矿/金螺产金/灯喙鱼与缓螺壳与壳灰岩三大石灰新路线！',
    nodeIds: [
      'gey:iron_volcano',
      'gey:copper_volcano',
      'gey:gold_volcano',
      'gey:aluminum_volcano',
      'gey:cobalt_volcano',
      'gey:tungsten_volcano',
      'gey:niobium_volcano',
      'gey:nickel_volcano',
      'mat:iron_ore',
      'mat:copper_ore',
      'mat:gold_amalgam',
      'mat:wolframite',
      'mat:nickel_ore',
      'mat:cinnabar_ore',
      'bld:rock_crusher_cinnabar',
      'mat:mercury',
      'crt:regal_bammoth',
      'crt:jawbo',
      'crt:orehull',
      'crt:glidgo',
      'mat:glidgo_shell',
      'bld:rock_crusher_glidgo',
      'mat:rust',
      'bld:rust_iron_melter',
      'bld:metal_refinery_iron',
      'bld:metal_refinery_copper',
      'bld:metal_refinery_gold',
      'bld:metal_refinery_tungsten',
      'bld:metal_refinery_nickel',
      'crt:smooth_hatch',
      'mat:iron',
      'mat:copper',
      'mat:gold',
      'mat:aluminum',
      'mat:cobalt',
      'mat:tungsten',
      'mat:niobium',
      'mat:nickel',
      'mat:fossil',
      'bld:rock_crusher_fossil',
      'mat:pokeshell_molt',
      'bld:rock_crusher_pokeshell',
      'crt:beakon',
      'crt:slogo',
      'mat:slogo_shell',
      'bld:rock_crusher_slogo',
      'crt:merpip',
      'mat:coquina',
      'bld:coquina_pearl_press',
      'mat:lime',
      'mat:coal',
      'bld:kiln_carbon',
      'bld:coal_carbon_cooker',
      'mat:refined_carbon',
      'bld:metal_refinery_steel',
      'mat:steel',
      'bld:molecular_forge_thermium',
      'mat:thermium',
    ],
  },
  {
    id: 'sub_oxygen_water_master',
    name: '[工业] 全版本多路线制氧与水源循环 (含各 DLC 新制氧/淡化路线)',
    subtitle: '本体电解/疫病章/大嘴鱼 · 眼冒泥浆分离/升华 · 寒霜气囊芦荟氧石 · 史前叶块兽/颚鱼铁锈 · 水生烟囱珊瑚/鼓气鱼/潮汐泉',
    domain: 'industrial',
    dlcRequired: ['base'],
    focusNodeId: 'mat:oxygen',
    mindMapRoots: [
      'mat:oxygen',
      'bld:electrolyzer',
      'bld:rust_deoxidizer',
      'plt:plant_flue_coral',
      'plt:plant_alveo_vera',
    ],
    defaultTargetNodeId: 'mat:oxygen',
    defaultTargetRate: 1065.6,
    description:
      '汇总全版本与全部 5 个 DLC 的制氧与取水替代路线：本体电解/铁锈/氧齿蕨/疫病章净化、眼冒金星泥浆分离与升华站、寒霜气囊芦荟制氧石、史前叶块兽产藻+颚鱼铁锈脱氧、水生烟囱珊瑚 150 g/s 超级制氧 + 鼓气鱼 + 潮汐泉/污染浓盐水淡化！',
    nodeIds: [
      'gey:water_geyser',
      'gey:cool_steam_vent',
      'gey:salt_water_geyser',
      'gey:cool_slush_geyser',
      'gey:cool_salt_slush_geyser',
      'gey:hot_po2_vent',
      'gey:infectious_po2_vent',
      'gey:tidal_spring',
      'gey:polluted_brine_vent',
      'mat:steam',
      'mat:salt_water',
      'mat:brine',
      'mat:polluted_brine',
      'mat:polluted_water',
      'mat:polluted_oxygen',
      'mat:polluted_dirt',
      'mat:mud',
      'mat:polluted_mud',
      'bld:sludge_press',
      'bld:sludge_press_polluted',
      'bld:sublimation_station',
      'crt:morb',
      'bld:desalinator',
      'bld:desalinator_brine',
      'bld:salt_water_boiler',
      'bld:polluted_brine_boiler',
      'bld:steam_condenser_cycle',
      'bld:water_sieve',
      'crt:gulp_fish',
      'bld:deodorizer',
      'mat:water',
      'mat:salt',
      'mat:ice',
      'plt:plant_alveo_vera',
      'mat:oxylite',
      'crt:leafy_lumb',
      'mat:algae',
      'crt:jawbo',
      'mat:rust',
      'bld:electrolyzer',
      'bld:rust_deoxidizer',
      'plt:plant_oxyfern',
      'mat:lime',
      'plt:plant_flue_coral',
      'mat:lettuce',
      'crt:blowter',
      'mat:oxygen',
      'mat:hydrogen',
      'mat:iron_ore',
      'bld:hydrogen_generator',
    ],
  },
  {
    id: 'sub_sour_gas_space_endgame',
    name: '[工业] 高硫天然气裂变 · 航天终极材料与各 DLC 替代化工路线',
    subtitle: '高硫气裂变 · 富勒烯/超冷/粘性凝胶/隔热/塑料质 · 眼冒52B/钻石压机 · 寒霜花蜜塑料 · 史前琥珀树脂 · 水生橡胶/管虫塑料/针胆团钻石',
    domain: 'industrial',
    dlcRequired: ['base'],
    focusNodeId: 'bld:sour_gas_boiler',
    mindMapRoots: [
      'bld:sour_gas_boiler',
      'mat:super_coolant',
      'mat:insulation',
      'mat:plastium',
      'mat:rubber',
    ],
    defaultTargetNodeId: 'mat:super_coolant',
    defaultTargetRate: 1000,
    description:
      '大后期毕业级工业材料全路线：除本体高硫气裂变与分子熔炉（超级冷却剂/粘性凝胶/隔热质/塑料质）外，并列纳入眼冒金星实验体 52B+钻石压机、寒霜花蜜无油塑料、史前琥珀树脂，以及水生粘胶棕榈橡胶、管虫生物塑料与针胆团生物钻石路线！',
    nodeIds: [
      'bld:oil_well',
      'mat:crude_oil',
      'bld:thermal_oil_boiler',
      'mat:petroleum',
      'bld:petroleum_sour_gas_cracker',
      'bld:sour_gas_condenser',
      'bld:sour_gas_boiler',
      'mat:sour_gas',
      'mat:liquid_methane',
      'mat:natural_gas',
      'bld:natural_gas_generator',
      'mat:sulfur',
      'mat:graphite',
      'mat:aluminum',
      'bld:molecular_forge_fullerene',
      'mat:fullerene',
      'mat:gold',
      'bld:molecular_forge_super_coolant',
      'mat:super_coolant',
      'mat:naphtha',
      'bld:plastic_naphtha_melter',
      'bld:molecular_forge_visco_gel',
      'mat:visco_gel',
      'bld:experiment_52b',
      'mat:amber',
      'bld:emulsifier_amber_resin',
      'bld:amber_thermal_melter',
      'mat:resin',
      'bld:resin_isoresin_boiler',
      'mat:isoresin',
      'mat:reed_fiber',
      'mat:feather_fiber',
      'bld:molecular_forge_insulation',
      'bld:molecular_forge_insulation_feather',
      'mat:insulation',
      'mat:nectar',
      'bld:polymer_press_nectar',
      'bld:polymer_press_resin',
      'plt:plant_tublia',
      'mat:plastic',
      'mat:brackwax',
      'bld:molecular_forge_plastium',
      'mat:plastium',
      'mat:radbolt',
      'bld:diamond_press',
      'plt:plant_pinpoket',
      'mat:diamond',
      'plt:plant_gum_palm',
      'mat:gum_wood',
      'bld:plant_pulverizer_latex',
      'mat:latex',
      'bld:latex_plastic_cooker',
      'bld:vulcanizer_rubber',
      'mat:rubber',
    ],
  },
  {
    id: 'sub_bionic_lube_power',
    name: '[DLC全路线] 仿生增幅包 · 能量块/润滑油/粘渣油/氧气罐全闭环图',
    subtitle: '100% 囊括仿生 DLC 全部 7 机械/相变 + 3 物质 + 原油/菌泥/海梳蕨植物油 + 热解产藻 + 粘渣油回收完整链路',
    domain: 'industrial',
    dlcRequired: ['base', 'bionic'],
    focusNodeId: 'bld:gunk_extractor',
    mindMapRoots: [
      'mat:power_bank',
      'bld:power_bank_charger',
      'bld:lubrication_station',
      'mat:gunk',
      'bld:gunk_extractor',
    ],
    defaultTargetNodeId: 'mat:power_bank',
    defaultTargetRate: 12,
    description:
      '《仿生增幅包》100% 新增全路线全景图：覆盖生态充电能量块、金属能量块手工制作、原油/菌泥/海梳蕨植物油多路线润滑油（菌泥→植物油 >78°C 热解还可高收率产藻 46.6%）、润滑站→粘渣油→粘渣油提取器/热裂解回收 50% 石油发电，并衔接电解制氧装罐供给仿生人！',
    nodeIds: buildDlcFullRouteNodeIds('bionic', [
      'gey:water_geyser',
      'gey:leaky_oil_fissure',
      'mat:water',
      'mat:slime',
      'mat:dirt',
      'mat:algae',
      'mat:carbon_dioxide',
      'bld:oil_well',
      'crt:slickster',
      'plt:plant_seakomb',
      'mat:seakomb_leaf',
      'bld:plant_pulverizer_phyto',
      'bld:petroleum_generator',
      'bld:electrolyzer',
      'mat:oxygen',
      'bld:canister_filler',
    ]),
  },
  {
    id: 'sub_spaced_out_nuclear_steel',
    name: '[DLC全路线] 眼冒金星 · 全机械/核电辐射/动植物循环/5种火山/相变完整图',
    subtitle: '100% 囊括眼冒金星 13 建筑 + 6 动物 + 4 植物 + 5 火山泉 + 15 物质 + 树脂/泥浆相变循环',
    domain: 'industrial',
    dlcRequired: ['base', 'spaced_out'],
    focusNodeId: 'bld:research_reactor',
    mindMapRoots: [
      'bld:research_reactor',
      'bld:radbolt_generator',
      'bld:experiment_52b',
      'crt:sweetle',
      'crt:plug_slug',
    ],
    defaultTargetNodeId: 'mat:radbolt',
    defaultTargetRate: 1800,
    description:
      '《眼冒金星》100% 新增全路线全景图：完整收录研究性反应堆/辐射蜂/铀素离心机/辐射粒子/变向器/材料研究/钻石压机、实验体 52B 树液沸腾异构树液→航天终极材料、3 种电弧蛞蝓、液硫泉→甜素甲虫/虫果果虫/虫果/泥浆分离器、土星动物捕草、沼浆笼、升华站与铝/钴/钨/铌/液硫 5 大火山喷泉！',
    nodeIds: buildDlcFullRouteNodeIds('spaced_out', [
      'bld:steam_turbine',
      'bld:deodorizer',
      'bld:water_sieve',
      'bld:hydrogen_generator',
      'bld:molecular_forge_insulation',
      'bld:molecular_forge_super_coolant',
      'bld:molecular_forge_thermium',
      'mat:insulation',
      'mat:super_coolant',
      'mat:thermium',
      'mat:reed_fiber',
      'mat:abyssalite',
      'mat:gold',
    ]),
  },
  {
    id: 'sub_oil_thermal_boiler',
    name: '[工业] 石油/乙醇/生物柴油/塑料能源重工网 (含各 DLC 新能源路线)',
    subtitle: '本体油井/乔木乙醇/U60海牛柴油 · 寒霜花蜜海豹/塑料 · 仿生粘渣油回收 · 史前泥炭/海梳蕨柴油 · 水生潮汐/热气钻机/管虫塑料',
    domain: 'industrial',
    dlcRequired: ['base'],
    focusNodeId: 'bld:thermal_oil_boiler',
    mindMapRoots: [
      'bld:thermal_oil_boiler',
      'mat:petroleum',
      'mat:ethanol',
      'mat:biodiesel',
      'mat:plastic',
    ],
    defaultTargetNodeId: 'mat:petroleum',
    defaultTargetRate: 6000,
    description:
      '横向对比全版本燃料发电与塑料路线：本体热裂解/乔木乙醇/U60 魁梧海牛生物柴油，新增寒霜糖心树花蜜压塑料与栓角海豹产乙醇、仿生粘渣油回收石油、史前泥炭发电与海梳蕨植物润滑油柴油，以及水生潮汐涡轮机、深海热气裂缝钻机与管虫无油塑料！',
    nodeIds: [
      'gey:water_geyser',
      'gey:leaky_oil_fissure',
      'gey:tidal_spring',
      'gey:thermal_gas_fissure',
      'mat:water',
      'mat:salt_water',
      'bld:oil_well',
      'mat:crude_oil',
      'bld:thermal_oil_boiler',
      'bld:oil_refinery',
      'mat:gunk',
      'bld:gunk_extractor',
      'mat:petroleum',
      'bld:petroleum_generator',
      'plt:plant_arbor_tree',
      'mat:wood',
      'bld:ethanol_distiller',
      'plt:plant_bonbon_tree',
      'mat:nectar',
      'crt:spigot_seal',
      'mat:ethanol',
      'bld:petroleum_generator_ethanol',
      'crt:husky_moo',
      'plt:plant_seakomb',
      'mat:seakomb_leaf',
      'bld:plant_pulverizer_phyto',
      'mat:phyto_oil',
      'bld:emulsifier_biodiesel',
      'mat:biodiesel',
      'bld:biodiesel_generator',
      'mat:peat',
      'bld:peat_burner',
      'bld:tidal_turbine',
      'bld:marine_drill',
      'bld:polymer_press',
      'bld:polymer_press_nectar',
      'plt:plant_tublia',
      'mat:plastic',
      'mat:polluted_water',
      'bld:water_sieve',
      'mat:natural_gas',
      'bld:natural_gas_generator',
    ],
  },
  {
    id: 'sub_critter_morph_tree',
    name: '[养殖] 全版本 + 全 5 DLC 小动物变种演化与核心产物全景图',
    subtitle: '本体哈奇/壁虎/帕库/蟹/飞鱼/浮油/海牛/疫病章 · 眼冒蛞蝓/甜素/辐射蜂 · 寒霜狐鹿/绒犸兔/栓角海豹 · 史前块兽/颚鱼/霸王鹦 · 水生树鼠鱼/缓螺/海马/矿甲龟/彩斑鱿',
    domain: 'ranching',
    dlcRequired: ['base'],
    focusNodeId: 'crt:hatch',
    mindMapRoots: [
      'crt:hatch',
      'crt:drecko',
      'crt:pacu',
      'crt:pokeshell',
      'crt:puft',
      'crt:slickster',
    ],
    defaultTargetNodeId: 'mat:coal',
    defaultTargetRate: 560,
    description:
      '集中呈现游戏本体与全部 5 个 DLC 的小动物变种演化树（粉色虚线）与核心产物，顶部开关任意 DLC 即可实时筛选对应生态的小动物路线！',
    nodeIds: [
      'crt:hatch',
      'crt:stone_hatch',
      'crt:smooth_hatch',
      'crt:sage_hatch',
      'crt:drecko',
      'crt:glossy_drecko',
      'crt:pacu',
      'crt:tropical_pacu',
      'crt:gulp_fish',
      'crt:pokeshell',
      'crt:oakshell',
      'crt:sanishell',
      'crt:puft',
      'crt:puft_prince',
      'crt:dense_puft',
      'crt:squeaky_puft',
      'crt:slickster',
      'crt:molten_slickster',
      'crt:longhair_slickster',
      'crt:pip',
      'crt:cuddle_pip',
      'crt:merpip',
      'crt:shove_vole',
      'crt:delecta_vole',
      'crt:gassy_moo',
      'crt:husky_moo',
      'crt:morb',
      'crt:plug_slug',
      'crt:smog_slug',
      'crt:sponge_slug',
      'crt:sweetle',
      'crt:grubgrub',
      'crt:beeta',
      'crt:flox',
      'crt:shatter_flox',
      'crt:bammoth',
      'crt:regal_bammoth',
      'crt:spigot_seal',
      'crt:lumb',
      'crt:spiny_lumb',
      'crt:leafy_lumb',
      'crt:jawbo',
      'crt:dartle',
      'crt:rhex',
      'crt:mimika',
      'crt:gnit',
      'crt:slogo',
      'crt:glidgo',
      'crt:blowter',
      'crt:beakon',
      'crt:seaquine',
      'crt:kelpole',
      'crt:orehull',
      'crt:glo_squid',
      'mat:coal',
      'mat:plastic',
      'mat:pokeshell_molt',
      'mat:oakshell_molt',
      'mat:oxylite',
      'mat:bleach_stone',
      'mat:petroleum',
      'mat:tonic_root',
      'mat:biodiesel',
      'mat:enriched_uranium',
      'mat:glass',
      'mat:gold_amalgam',
      'mat:peat',
      'mat:rust',
      'mat:coquina',
      'mat:mucin',
      'mat:ovolene',
      'mat:iron_ore',
      'mat:lime',
      'mat:abyssalite',
    ],
  },
  {
    id: 'sub_shine_bug_chain',
    name: '[养殖] 发光虫 7 阶全变种演化链 (至光耀虫 · 含冰息萝卜/反应堆辐射对比)',
    subtitle: '发光虫 -> 阳光虫 -> 皇家虫 -> 珊瑚虫 -> 天蓝虫 -> 深渊虫 -> 光耀虫 · 冰息萝卜辐射路线',
    domain: 'ranching',
    dlcRequired: ['base'],
    focusNodeId: 'crt:shine_bug',
    mindMapRoots: [
      'crt:shine_bug',
      'crt:sun_bug',
      'crt:radiant_bug',
      'bld:radbolt_generator',
    ],
    defaultTargetNodeId: 'mat:radbolt',
    defaultTargetRate: 300,
    description:
      '展示发光虫完整 7 阶逐级投喂演化路线至光耀虫 (Radiant Bug)，并补充本体冰息萝卜辐射源与眼冒金星辐射粒子发生器/钻石压机对接路线。',
    nodeIds: [
      'crt:shine_bug',
      'crt:sun_bug',
      'crt:royal_bug',
      'crt:coral_bug',
      'crt:azure_bug',
      'crt:abyss_bug',
      'crt:radiant_bug',
      'plt:plant_wheezewort',
      'mat:phosphorite',
      'mat:bristle_berry',
      'mat:mushroom',
      'mat:sleet_wheat_grain',
      'mat:pincha_peppernut',
      'mat:meat',
      'bld:radbolt_generator',
      'mat:radbolt',
      'bld:diamond_press',
      'mat:diamond',
    ],
  },
  {
    id: 'sub_minerals_hatch_ceramic',
    name: '[养殖] 火山火成岩 · 煤炭/沙子/石灰/陶瓷全版本生物矿物网',
    subtitle: '本体哈奇/抛壳蟹/疫病章陶瓷 · 寒霜绒犸兔粘土 · 史前琥珀化石 · 水生缓螺/藤壶星/灯喙鱼石灰/树鼠鱼壳灰岩/彩斑鱿深渊晶石',
    domain: 'ranching',
    dlcRequired: ['base'],
    focusNodeId: 'crt:stone_hatch',
    mindMapRoots: [
      'crt:stone_hatch',
      'crt:pokeshell',
      'bld:kiln_ceramic',
      'crt:merpip',
      'crt:beakon',
    ],
    defaultTargetNodeId: 'mat:ceramic',
    defaultTargetRate: 1500,
    description:
      '打通全版本生物矿物循环：本体火山火成岩→石壳哈奇煤、抛壳/木壳蟹、疫病章零水产污氧除臭得粘土烧陶瓷；新增寒霜绒犸兔排泄粘土/磷矿、史前琥珀提炼化石，以及水生藤壶星→灯喙鱼石灰、缓螺壳、树鼠鱼壳灰岩与彩斑鱿深渊晶石！',
    nodeIds: [
      'gey:major_volcano',
      'mat:magma',
      'mat:igneous_rock',
      'mat:sandstone',
      'mat:amber',
      'bld:emulsifier_amber_resin',
      'bld:amber_thermal_melter',
      'mat:fossil',
      'bld:rock_crusher_fossil',
      'mat:sedimentary_rock',
      'bld:rock_crusher_sand',
      'mat:sand',
      'crt:hatch',
      'crt:stone_hatch',
      'crt:sage_hatch',
      'mat:coal',
      'bld:coal_generator',
      'mat:polluted_dirt',
      'crt:pokeshell',
      'crt:oakshell',
      'mat:pokeshell_molt',
      'mat:oakshell_molt',
      'bld:rock_crusher_pokeshell',
      'bld:rock_crusher_oakshell',
      'crt:morb',
      'bld:sublimation_station',
      'mat:polluted_oxygen',
      'bld:deodorizer',
      'crt:bammoth',
      'mat:clay',
      'bld:kiln_ceramic',
      'mat:ceramic',
      'plt:plant_starnacle',
      'mat:phosphorite',
      'crt:beakon',
      'crt:slogo',
      'mat:slogo_shell',
      'bld:rock_crusher_slogo',
      'mat:mucin',
      'bld:mucin_boiler',
      'crt:merpip',
      'mat:coquina',
      'bld:coquina_pearl_press',
      'mat:lime',
      'crt:glo_squid',
      'mat:abyssalite',
    ],
  },
  {
    id: 'sub_aquatic_merpip_pearl',
    name: '[DLC全路线] 水生行星包 · 4大海洋生态/20建筑相变/9动物/9植物/3泉完整图',
    subtitle: '100% 囊括水生 DLC 全部新增实体：粘胶木材（胶乳橡胶/塑料 + 乙醇蒸馏/木材发电/窑炉炼碳）、沙滩/珊瑚礁/藻林/深渊全循环',
    domain: 'hybrid',
    dlcRequired: ['base', 'aquatic'],
    focusNodeId: 'plt:plant_flue_coral',
    mindMapRoots: [
      'plt:plant_gum_palm',
      'plt:plant_flue_coral',
      'plt:plant_clampum',
      'plt:plant_aquatic_kelp',
      'plt:plant_tublia',
      'plt:plant_pinpoket',
    ],
    defaultTargetNodeId: 'mat:oxygen',
    defaultTargetRate: 540,
    description:
      '《水生行星包》100% 新增全路线全景图：零遗漏涵盖沙滩（粘胶木材→胶乳→橡胶或 >99.4°C 固化塑料，且粘胶木材可直接替代木材蒸馏乙醇/木材发电/窑炉炼碳！咸蔗、贻贝芽、缓螺壳与蜕下外骨骼磨石灰）、珊瑚礁（烟囱珊瑚 150g/s 制氧、藤壶星→灯喙鱼石灰、巨钳蚌珍珠→海马卵浆/鱼子酱→树鼠鱼壳灰岩、珊瑚漂白石采集器）、藻林（塔藻→海苔→藻蝌蚪/矿甲龟铁矿、鼓气鱼、寿司台）、深渊（管虫塑料→彩斑鱿深渊晶石/墨汁、针胆团钻石、金螺产金、污染浓盐水/粘蛋白煮沸、潮汐涡轮机与深海热气裂缝钻机）！',
    nodeIds: buildDlcFullRouteNodeIds('aquatic', [
      'bld:aquatic_grooming_station',
      'crt:pip',
      'plt:plant_waterweed',
      'gey:salt_water_geyser',
      'bld:steam_condenser_cycle',
      'bld:desalinator',
      'bld:metal_refinery_iron',
      'bld:metal_refinery_gold',
      'mat:ethanol',
      'mat:polluted_dirt',
      'mat:carbon_dioxide',
      'mat:refined_carbon',
      'mat:plastic',
      'mat:lime',
    ]),
  },
  {
    id: 'sub_farming_crops_all',
    name: '[种植] 全版本 + 全 5 DLC 40 种植物种植全景图',
    subtitle: '本体14种 · 眼冒沼浆笼/虫果/土星捕草 · 寒霜糖心树/气囊芦荟/羽叶果薯/雪莓 · 史前海梳蕨/露饵花/汗甜玉米/菌斑果 · 水生塔藻/粘胶棕榈/烟囱珊瑚/巨钳蚌/管虫/针胆团',
    domain: 'farming',
    dlcRequired: ['base'],
    focusNodeId: 'plt:plant_sleet_wheat',
    mindMapRoots: [
      'plt:plant_sleet_wheat',
      'plt:plant_arbor_tree',
      'plt:plant_bonbon_tree',
      'plt:plant_seakomb',
      'plt:plant_flue_coral',
    ],
    defaultTargetNodeId: 'mat:food_kcal',
    defaultTargetRate: 12000,
    description:
      '完整囊括本体 14 种与全部 DLC 新增共 40 种农作物与工业植物！可在顶部开关 DLC 实时筛选，双击任意植物加入种植模块并切换培育/野生模式。',
    nodeIds: [
      'mat:water',
      'mat:polluted_water',
      'mat:dirt',
      'mat:polluted_dirt',
      'mat:slime',
      'mat:phosphorite',
      'mat:ethanol',
      'mat:salt_water',
      'mat:polluted_brine',
      'mat:bleach_stone',
      'mat:chlorine',
      'mat:liquid_chlorine',
      'mat:sand',
      'mat:sulfur',
      'mat:ice',
      'mat:snow',
      'mat:peat',
      'mat:brine_ice',
      'mat:lime',
      'mat:igneous_rock',
      'mat:refined_carbon',
      // Base (14)
      'plt:plant_mealwood',
      'plt:plant_bristle_blossom',
      'plt:plant_dusk_cap',
      'plt:plant_sleet_wheat',
      'plt:plant_pincha_pepper',
      'plt:plant_nosh_sprout',
      'plt:plant_waterweed',
      'plt:plant_balm_lily',
      'plt:plant_arbor_tree',
      'plt:plant_thimble_reed',
      'plt:plant_oxyfern',
      'plt:plant_dasha_saltvine',
      'plt:plant_gas_grass',
      'plt:plant_wheezewort',
      // Spaced Out (4)
      'plt:plant_bog_bucket',
      'plt:plant_grubfruit',
      'plt:plant_spindly_grubfruit',
      'plt:plant_saturn_critter_trap',
      // Frosty (5)
      'plt:plant_alveo_vera',
      'plt:plant_bonbon_tree',
      'plt:plant_plume_squash',
      'plt:plant_pikeapple_bush',
      'plt:plant_sherberry',
      // Prehistoric (8)
      'plt:plant_ovagro_vine',
      'plt:plant_seakomb',
      'plt:plant_lura',
      'plt:plant_dewdripper',
      'plt:plant_megafrond',
      'plt:plant_sweatcorn',
      'plt:plant_snactus',
      'plt:plant_mimika_bud',
      // Aquatic (9)
      'plt:plant_aquatic_kelp',
      'plt:plant_gum_palm',
      'plt:plant_sodicane',
      'plt:plant_mussel_sprout',
      'plt:plant_flue_coral',
      'plt:plant_starnacle',
      'plt:plant_clampum',
      'plt:plant_tublia',
      'plt:plant_pinpoket',
      // Key outputs
      'mat:meal_lice',
      'mat:bristle_berry',
      'mat:mushroom',
      'mat:sleet_wheat_grain',
      'mat:pincha_peppernut',
      'mat:nosh_bean',
      'mat:lettuce',
      'mat:wood',
      'mat:reed_fiber',
      'mat:oxygen',
      'mat:salt',
      'mat:plant_husk',
      'mat:radbolt',
      'mat:bog_jelly',
      'mat:grubfruit',
      'mat:hydrogen',
      'mat:oxylite',
      'mat:nectar',
      'mat:plume_squash_fruit',
      'mat:pikeapple',
      'mat:sherberry',
      'mat:seakomb_leaf',
      'mat:amber',
      'mat:brackene',
      'mat:sweatcorn',
      'mat:snac_fruit',
      'mat:nori',
      'mat:gum_wood',
      'mat:pretzel_root',
      'mat:pearl',
      'mat:plastic',
      'mat:pinpochi',
      'mat:diamond',
      'mat:food_kcal',
    ],
  },
  {
    id: 'sub_gourmet_cooking_chain',
    name: '[种植] 全版本高级料理供应链 (含眼冒/寒霜/史前熏炉/水生寿司台)',
    subtitle: '本体冰霜汉堡/火椒面包/浆果糕 · 眼冒虫果/沼浆果冻 · 寒霜干肉饼/羽叶果薯/雪莓 · 史前熏炉/汗甜玉米 · 水生寿司台/海苔/鱼子酱/鱿鱼肉',
    domain: 'farming',
    dlcRequired: ['base'],
    focusNodeId: 'bld:gas_range_frost_burger',
    mindMapRoots: [
      'bld:gas_range_frost_burger',
      'bld:gas_range_pepper_bread',
      'bld:microbe_musher_pemmican',
      'bld:prehistoric_smoker',
      'bld:sushi_bar',
    ],
    defaultTargetNodeId: 'mat:food_kcal',
    defaultTargetRate: 12000,
    description:
      '全版本高士气食物供应链：本体冰霜汉堡(+6)/火椒面包(+5)/浆果糕(+3)，并入眼冒金星虫果/沼浆果冻、寒霜栓角海豹油脂干肉饼/羽叶果薯/雪莓、史前熏炉硬肉/汗甜玉米/菌斑果，以及水生行星寿司台（海苔+鱼子酱/鱿鱼肉寿司卷）与咸蔗/针胆！',
    nodeIds: [
      'plt:plant_sleet_wheat',
      'plt:plant_bristle_blossom',
      'plt:plant_waterweed',
      'plt:plant_pincha_pepper',
      'plt:plant_bog_bucket',
      'plt:plant_grubfruit',
      'plt:plant_plume_squash',
      'plt:plant_pikeapple_bush',
      'plt:plant_sherberry',
      'plt:plant_sweatcorn',
      'plt:plant_snactus',
      'plt:plant_aquatic_kelp',
      'plt:plant_sodicane',
      'plt:plant_pinpoket',
      'crt:stone_hatch',
      'crt:spigot_seal',
      'crt:lumb',
      'crt:rhex',
      'crt:seaquine',
      'crt:glo_squid',
      'mat:sleet_wheat_grain',
      'mat:bristle_berry',
      'mat:lettuce',
      'mat:pincha_peppernut',
      'mat:bog_jelly',
      'mat:grubfruit',
      'mat:sucrose',
      'mat:plume_squash_fruit',
      'mat:pikeapple',
      'mat:sherberry',
      'mat:sweatcorn',
      'mat:snac_fruit',
      'mat:nori',
      'mat:ovolene',
      'bld:ovolene_processor',
      'mat:caviar',
      'mat:calamari',
      'mat:pretzel_root',
      'mat:pinpochi',
      'mat:meat',
      'mat:tough_meat',
      'mat:tallow',
      'bld:microbe_musher_berry_sludge',
      'bld:microbe_musher_pemmican',
      'bld:electric_grill',
      'bld:gas_range_pepper_bread',
      'bld:gas_range_frost_burger',
      'bld:prehistoric_smoker',
      'bld:sushi_bar',
      'mat:food_kcal',
    ],
  },
  {
    id: 'sub_u60_plywood_biodiesel',
    name: '[混合养种] U60 生物柴油 & 胶合板全版本原料路线网',
    subtitle: '本体乔木/冰霜小麦/释气草+魁梧海牛 · 眼冒实验体52B树液 · 寒霜羽叶果薯/雪莓外壳 · 史前琥珀树脂/海梳蕨柴油 · 水生塔藻外壳',
    domain: 'hybrid',
    dlcRequired: ['base'],
    focusNodeId: 'bld:plywood_press',
    mindMapRoots: [
      'bld:plywood_press',
      'mat:plywood',
      'bld:emulsifier_biodiesel',
      'mat:biodiesel',
      'crt:husky_moo',
    ],
    defaultTargetNodeId: 'mat:plywood',
    defaultTargetRate: 720,
    description:
      'U60 胶合板、树液塑料与生物柴油全路线对比：植物外壳（本体乔木/冰霜小麦、寒霜羽叶果薯/雪莓、史前漫殖藤/汗甜玉米、水生塔藻）+ 树液（眼冒 52B、史前琥珀 >98°C 热解 80% 或植物粉碎 50%）可压制胶合板、直压塑料或沸腾提纯异构树液；生物柴油支持本体魁梧海牛与史前海梳蕨植物润滑油乳化双路线！',
    nodeIds: [
      'plt:plant_arbor_tree',
      'plt:plant_sleet_wheat',
      'plt:plant_plume_squash',
      'plt:plant_ovagro_vine',
      'plt:plant_aquatic_kelp',
      'bld:experiment_52b',
      'plt:plant_lura',
      'mat:amber',
      'bld:emulsifier_amber_resin',
      'bld:amber_thermal_melter',
      'mat:food_kcal',
      'mat:plant_husk',
      'mat:resin',
      'bld:plywood_press',
      'mat:plywood',
      'bld:ethanol_distiller_plywood',
      'bld:wood_burner_plywood',
      'bld:kiln_carbon_plywood',
      'bld:kiln_ceramic_plywood',
      'mat:ethanol',
      'mat:refined_carbon',
      'mat:ceramic',
      'bld:polymer_press_resin',
      'mat:plastic',
      'bld:resin_isoresin_boiler',
      'mat:isoresin',
      'mat:chlorine',
      'mat:liquid_chlorine',
      'plt:plant_gas_grass',
      'crt:husky_moo',
      'plt:plant_seakomb',
      'mat:seakomb_leaf',
      'bld:plant_pulverizer_phyto',
      'mat:phyto_oil',
      'mat:bleach_stone',
      'bld:emulsifier_biodiesel_phyto',
      'bld:emulsifier_biodiesel',
      'mat:biodiesel',
      'bld:biodiesel_generator',
      'bld:petroleum_generator_biodiesel',
      'mat:natural_gas',
      'mat:polluted_water',
    ],
  },
  {
    id: 'sub_brackene_phyto_chem',
    name: '[混合养种] 咸乳/咸乳蜡/塑料质 · 植物润滑油乳化 & 水生粘胶棕榈胶乳化工网',
    subtitle: '本体冰霜小麦/海牛咸乳→塑料质 · 仿生乳化润滑油 · 史前海梳蕨植物油/露珠藤咸乳 · 水生粘胶木材→胶乳→橡胶',
    domain: 'hybrid',
    dlcRequired: ['base'],
    focusNodeId: 'bld:plant_pulverizer_brackene',
    mindMapRoots: [
      'bld:plant_pulverizer_brackene',
      'mat:brackene',
      'mat:plastium',
      'mat:phyto_oil',
      'mat:rubber',
    ],
    defaultTargetNodeId: 'mat:plastium',
    defaultTargetRate: 600,
    description:
      '汇总全版本生物化工路线：植物粉碎机与乳化器串联本体咸乳→咸乳蜡→塑料质、仿生植物润滑油、史前海梳蕨植物油+露珠藤产咸乳，以及水生行星粘胶棕榈→胶乳→橡胶硫化产线！',
    nodeIds: [
      'plt:plant_sleet_wheat',
      'mat:sleet_wheat_grain',
      'mat:water',
      'bld:plant_pulverizer_brackene',
      'crt:gassy_moo',
      'plt:plant_dewdripper',
      'mat:brackene',
      'bld:brackwax_boiler',
      'mat:brackwax',
      'bld:polymer_press_brackwax',
      'mat:plastic',
      'mat:plastium',
      'bld:molecular_forge_plastium',
      'plt:plant_seakomb',
      'mat:seakomb_leaf',
      'bld:plant_pulverizer_phyto',
      'mat:phyto_oil',
      'mat:ethanol',
      'bld:emulsifier_biodiesel',
      'mat:biodiesel',
      'bld:emulsifier_lubricant',
      'mat:lubricant',
      'plt:plant_gum_palm',
      'mat:gum_wood',
      'bld:plant_pulverizer_latex',
      'mat:latex',
      'bld:vulcanizer_rubber',
      'mat:rubber',
    ],
  },
  {
    id: 'sub_frosty_cold_eco',
    name: '[DLC全路线] 寒霜行星包 · 全机械/花蜜/5动物/5植物/物质相变完整图',
    subtitle: '100% 囊括寒霜 DLC 5 建筑 + 5 动物 + 5 植物 + 8 物质 + 花蜜蔗糖/油脂/朱砂/冰雪相变循环',
    domain: 'hybrid',
    dlcRequired: ['base', 'frosty'],
    focusNodeId: 'plt:plant_bonbon_tree',
    mindMapRoots: [
      'plt:plant_bonbon_tree',
      'crt:spigot_seal',
      'crt:bammoth',
      'crt:flox',
      'plt:plant_alveo_vera',
    ],
    defaultTargetNodeId: 'mat:plastic',
    defaultTargetRate: 300,
    description:
      '《寒霜行星包》100% 新增全路线全景图：零遗漏涵盖朱砂压汞→汞吸顶灯照射糖心树产花蜜（压塑料 / 沸腾蔗糖+蒸汽 / 喂栓角海豹产乙醇与动物油脂→干肉饼或熔油）、柴火炉、刺壳果→狐鹿木材与碎晶狐鹿玻璃、羽叶果薯→绒犸兔粘土芦苇与皇犸兔金汞齐、雪莓与气囊芦荟消耗 CO2+冰制氧石全闭环！',
    nodeIds: buildDlcFullRouteNodeIds('frosty', [
      'bld:ethanol_distiller',
      'bld:petroleum_generator_ethanol',
      'bld:metal_refinery_gold',
      'plt:plant_bristle_blossom',
      'mat:bristle_berry',
      'mat:gold',
      'mat:polluted_water',
      'mat:polluted_dirt',
    ]),
  },
  {
    id: 'sub_prehistoric_rust_algae',
    name: '[DLC全路线] 史前行星包 · 全机械/8恐龙动物/8植物/琥珀/镍火山/相变完整图',
    subtitle: '100% 囊括史前 DLC 全部新增建筑/替代配方 + 8 动物 + 8 植物 + 镍火山 + 12 物质 + 琥珀热解塑料/泥炭变煤/羽纤维替代循环',
    domain: 'hybrid',
    dlcRequired: ['base', 'prehistoric'],
    focusNodeId: 'crt:jawbo',
    mindMapRoots: [
      'crt:lumb',
      'crt:jawbo',
      'crt:rhex',
      'plt:plant_lura',
      'plt:plant_seakomb',
    ],
    defaultTargetNodeId: 'mat:oxygen',
    defaultTargetRate: 684,
    description:
      '《史前行星包》100% 新增全路线全景图：零遗漏涵盖尖块兽/叶块兽（漫殖藤→泥炭燃烧器/烧陶/熏炉/>229.9°C 热解变煤、CO2→产藻→帕库→颚鱼产铁锈脱氧/熔铁）、霸王鹦（捕逸蜥产浓盐冰+羽纤维替代芦苇制气压服/隔热质+硬肉熏炉）、露饵花捕蚋虱产琥珀（>98°C 热解 80% 树液+20% 化石 或 植物粉碎 50% 树液 → 聚合物压塑器直出塑料 / 胶合板压机 / 化石碎石灰）、海梳蕨榨植物润滑油（配漂白石乳化生物柴油）、露珠藤咸乳、巨蕨、汗甜玉米+拟蛾授粉、菌斑果、页岩碾沙、铱与镍火山精炼全生态链！',
    nodeIds: buildDlcFullRouteNodeIds('prehistoric', [
      'gey:co2_vent',
      'crt:pacu',
      'mat:pacu_fillet',
      'bld:rust_deoxidizer',
      'bld:rust_iron_melter',
      'mat:iron_ore',
      'mat:iron',
      'mat:coal',
      'mat:clay',
      'mat:ceramic',
      'mat:refined_carbon',
      'mat:copper',
      'mat:abyssalite',
      'mat:insulation',
      'mat:bleach_stone',
      'bld:emulsifier_biodiesel_phyto',
      'mat:biodiesel',
      'bld:biodiesel_generator',
      'bld:plywood_press',
      'mat:plywood',
      'mat:plastic',
      'bld:rock_crusher_fossil',
      'mat:lime',
      'bld:rock_crusher_sand',
      'mat:sand',
    ]),
  },
  {
    id: 'sub_ir_full_overhaul',
    name: '[MOD全路线] 工业革命合集 · 化工酸洗/电弧炉冶金/生物柴油/深层矿业/核能全景',
    subtitle: '涵盖工业革命全系列：硫酸/硝酸/吸热氨水/原油多级精炼/电弧炉/生物柴油与核燃料循环',
    domain: 'industrial',
    dlcRequired: ['base', 'industrial_rev'],
    focusNodeId: 'bld:ir_nitric_acid_synth',
    mindMapRoots: [
      'bld:ir_nitric_acid_synth',
      'bld:ir_arc_furnace_steel',
      'bld:ir_arc_furnace_rare',
      'bld:ir_biodiesel_refinery',
      'bld:ir_zippe_centrifuge',
    ],
    defaultTargetNodeId: 'mat:nitric_acid',
    defaultTargetRate: 378,
    description:
      'Ronivan\'s Legacy 工业革命完整合集全景图：严格对照官方中文 Wiki，涵盖吸热装置与热脱盐氨水循环、硫酸/硝酸→化学球磨机→选择性电弧炉、原油/原料气精炼、榨油机→藻类培养池→藻类光合缸、生物柴油 3.2kW 零废气发电与齐佩型离心机核循环。',
    nodeIds: buildDlcFullRouteNodeIds('industrial_rev', [
      'bld:metal_refinery_steel',
      'bld:oil_well',
      'bld:natural_gas_generator',
      'mat:steel',
      'mat:plastic',
      'mat:biodiesel',
      'mat:tungsten',
      'mat:niobium',
      'mat:enriched_uranium',
    ]),
  },
  {
    id: 'sub_ir_acid_metallurgy',
    name: '[工业革命] 硫酸/硝酸酸洗、吸热氨水与电弧炉冶金专线',
    subtitle: '制酸 + 化学混合/吸热制冷 + 化学球磨机 + 选择性电弧炉 + 絮凝筛闭环',
    domain: 'industrial',
    dlcRequired: ['base', 'industrial_rev'],
    focusNodeId: 'bld:ir_ball_crusher_mill_high',
    mindMapRoots: [
      'bld:ir_sulfuric_acid_synth',
      'bld:ir_nitric_acid_synth',
      'bld:ir_ball_crusher_mill_high',
      'bld:ir_arc_furnace_rare',
      'bld:ir_toxic_slurry_processor',
    ],
    defaultTargetNodeId: 'mat:high_grade_metallic_sand',
    defaultTargetRate: 2400,
    description:
      '聚焦工业革命官方化工-冶金联动线：硫酸/硝酸合成器配合化学混合装置与吸热装置，在化学型球磨机酸洗火成岩产出高级金属砂，入选择性电弧炉提炼钨/铌/富勒烯与零炉渣炼钢，有毒泥浆经絮凝筛脱毒回用。',
    nodeIds: [
      'gey:ir_nitrogen_vent',
      'gey:ir_liquid_ammonia_geyser',
      'bld:ir_air_separator_o2',
      'bld:ir_chemical_mixer_nitrate',
      'bld:ir_endothermic_unit',
      'bld:ir_chemical_desalinator_brine',
      'bld:ir_sulfuric_acid_synth',
      'bld:ir_nitric_acid_synth',
      'bld:ir_ball_crusher_mill_high',
      'bld:ir_arc_furnace_rare',
      'bld:ir_arc_furnace_steel',
      'bld:ir_advanced_kiln_carbon',
      'bld:ir_jaw_crusher_salt',
      'bld:ir_toxic_slurry_processor',
      'mat:nitrogen_gas',
      'mat:ammonia_gas',
      'mat:ammonia_water',
      'mat:nitrate_crystal',
      'mat:sulfuric_acid',
      'mat:nitric_acid',
      'mat:igneous_rock',
      'mat:high_grade_metallic_sand',
      'mat:toxic_slurry',
      'mat:borax',
      'mat:refined_carbon',
      'mat:slag',
      'mat:tungsten',
      'mat:niobium',
      'mat:fullerene',
      'mat:steel',
    ],
  },
  {
    id: 'sub_ir_biochemistry_power',
    name: '[工业革命] 生物化学 · 榨油机/生物柴油 3.2kW 零废气发电与厌氧产气链',
    subtitle: '榨油机 120W + 乙醇釜 120W + 可再生燃油精炼器 60W + 环保柴油发电机 3.2kW + 厌氧分解机 90W',
    domain: 'hybrid',
    dlcRequired: ['base', 'industrial_rev'],
    focusNodeId: 'bld:ir_biodiesel_refinery',
    mindMapRoots: [
      'bld:ir_expeller_press',
      'bld:ir_bioreactor_ethanol',
      'bld:ir_biodiesel_refinery',
      'bld:ir_biodiesel_generator',
      'bld:ir_anaerobic_digester',
    ],
    defaultTargetNodeId: 'mat:biodiesel',
    defaultTargetRate: 352.5,
    description:
      '可再生生化工业链：榨油机提取植物油与压缩生物质，乙醇釜发酵蔗糖产乙醇，60W 可再生燃油精炼器产 352.5 kg/c 生物柴油直供近 2 台 3.2kW 零废气发电机；压缩生物质送 90W 厌氧分解机产天然气与泥土；植物油稀释成植物润滑油可打印生物塑料。',
    nodeIds: [
      'plt:plant_sleet_wheat',
      'plt:plant_sweatcorn',
      'bld:ir_expeller_press',
      'bld:ir_expeller_press_sweatcorn',
      'bld:ir_expeller_press_seakomb',
      'bld:ir_algae_growing_basin',
      'bld:ir_algae_photobioreactor',
      'bld:ir_anaerobic_digester',
      'bld:ir_bioreactor_ethanol',
      'bld:ir_slime_cultivator',
      'bld:ir_biodiesel_refinery',
      'bld:ir_biodiesel_generator',
      'bld:ir_bio_lubricant_mixer',
      'bld:ir_bioplastic_extruder',
      'bld:ir_charcoal_kiln',
      'mat:algae',
      'mat:oxygen',
      'mat:carbon_dioxide',
      'mat:sleet_wheat_grain',
      'mat:sweatcorn',
      'mat:sucrose',
      'mat:slime',
      'mat:vegetable_oil',
      'mat:phyto_oil',
      'mat:biomass',
      'mat:ethanol',
      'mat:biodiesel',
      'mat:bioplastic',
      'mat:natural_gas',
      'mat:dirt',
    ],
  },
  {
    id: 'sub_ir_algae_oxygen',
    name: '[工业革命] 榨油机 → 藻类培养池（产藻）→ 藻类光合缸（耗藻制氧）官方闭环',
    subtitle: '榨油机 120W → 藻类培养池 90W (植物油+泥土→藻类) → 藻类光合缸 60W (藻类+水→氧气+污水)',
    domain: 'hybrid',
    dlcRequired: ['base', 'industrial_rev'],
    focusNodeId: 'bld:ir_algae_photobioreactor',
    mindMapRoots: [
      'bld:ir_expeller_press',
      'bld:ir_algae_growing_basin',
      'bld:ir_algae_photobioreactor',
      'bld:ir_soil_mixer',
    ],
    defaultTargetNodeId: 'mat:oxygen',
    defaultTargetRate: 720,
    description:
      '榨油机产植物油（30 kg/c）+ 泥土（270 kg/c）喂养 1 台 90W 藻类培养池产出 300 kg/c 藻类；藻类直供 3 台 60W 藻类光合缸（每台耗 90 kg/c 藻类 + 600 kg/c 水 → 产 240 kg/c 氧气供 4 人 + 561.36 kg/c 污染水），余藻或压缩生物质可入厌氧分解机反哺泥土与天然气！',
    nodeIds: [
      'bld:ir_expeller_press',
      'bld:ir_expeller_press_nosh_bean',
      'bld:ir_expeller_press_meal_lice',
      'bld:ir_expeller_press_sweatcorn',
      'bld:ir_algae_growing_basin',
      'bld:ir_algae_photobioreactor',
      'bld:ir_algae_photobioreactor_water',
      'bld:ir_anaerobic_digester',
      'bld:ir_anaerobic_digester_algae',
      'bld:ir_soil_mixer',
      'bld:water_sieve',
      'bld:water_sieve_regolith',
      'bld:ir_flocculation_pwater',
      'bld:ir_bio_lubricant_mixer',
      'bld:ir_bioplastic_extruder',
      'mat:vegetable_oil',
      'mat:phyto_oil',
      'mat:biomass',
      'mat:dirt',
      'mat:sand',
      'mat:polluted_dirt',
      'mat:algae',
      'mat:water',
      'mat:polluted_water',
      'mat:carbon_dioxide',
      'mat:oxygen',
      'mat:natural_gas',
      'mat:bioplastic',
    ],
  },
];

export type EgoDirection = 'both' | 'upstream' | 'downstream';

/**
 * Extract a causal multi-hop subgraph around one or more focus nodes from the full dataset.
 * Uses directional BFS (upstream follows target<-source; downstream follows source->target)
 * so 3~6 hop chains trace real supply & consumption chains cleanly without sibling hub explosion.
 */
export function extractEgoSubgraph(
  dataset: WikiGraphDataset,
  focusNodeIds: string | string[],
  depth: number,
  enabledDlcs: DlcId[],
  respectDlc: boolean,
  direction: EgoDirection = 'both',
  maxNodes = 120,
): { nodes: WikiGraphNode[]; edges: WikiGraphEdge[]; truncated: boolean } {
  const nodeMap = new Map(dataset.nodes.map((n) => [n.id, n]));
  const allowedEdges = dataset.edges.filter((e) => {
    const s = nodeMap.get(e.source);
    const t = nodeMap.get(e.target);
    if (!s || !t) return false;
    if (respectDlc && (!enabledDlcs.includes(s.dlc) || !enabledDlcs.includes(t.dlc))) {
      return false;
    }
    return true;
  });

  const inAdj = new Map<string, WikiGraphEdge[]>();
  const outAdj = new Map<string, WikiGraphEdge[]>();
  for (const e of allowedEdges) {
    const outList = outAdj.get(e.source);
    if (outList) outList.push(e);
    else outAdj.set(e.source, [e]);
    const inList = inAdj.get(e.target);
    if (inList) inList.push(e);
    else inAdj.set(e.target, [e]);
  }

  const seeds = (Array.isArray(focusNodeIds) ? focusNodeIds : [focusNodeIds]).filter((id) =>
    nodeMap.has(id),
  );
  const visited = new Set<string>(seeds);
  const includedEdgeIds = new Set<string>();
  let upFrontier = new Set<string>(seeds);
  let downFrontier = new Set<string>(seeds);
  let truncated = false;

  const clampedDepth = Math.max(1, Math.min(6, Math.round(depth)));

  for (let step = 0; step < clampedDepth; step++) {
    const nextUp = new Set<string>();
    const nextDown = new Set<string>();

    if (direction === 'both' || direction === 'upstream') {
      for (const cur of upFrontier) {
        const edges = inAdj.get(cur) || [];
        for (const e of edges) {
          if (visited.has(e.source)) {
            includedEdgeIds.add(e.id);
            continue;
          }
          if (visited.size >= maxNodes) {
            truncated = true;
            break;
          }
          visited.add(e.source);
          includedEdgeIds.add(e.id);
          nextUp.add(e.source);
        }
        if (truncated) break;
      }
    }

    if (!truncated && (direction === 'both' || direction === 'downstream')) {
      for (const cur of downFrontier) {
        const edges = outAdj.get(cur) || [];
        for (const e of edges) {
          if (visited.has(e.target)) {
            includedEdgeIds.add(e.id);
            continue;
          }
          if (visited.size >= maxNodes) {
            truncated = true;
            break;
          }
          visited.add(e.target);
          includedEdgeIds.add(e.id);
          nextDown.add(e.target);
        }
        if (truncated) break;
      }
    }

    upFrontier = nextUp;
    downFrontier = nextDown;
    if (truncated || (upFrontier.size === 0 && downFrontier.size === 0)) break;
  }

  const subNodes = Array.from(visited)
    .map((id) => nodeMap.get(id))
    .filter((n): n is WikiGraphNode => Boolean(n));
  const subEdges = allowedEdges.filter(
    (e) =>
      visited.has(e.source) &&
      visited.has(e.target) &&
      (clampedDepth <= 2 || includedEdgeIds.has(e.id)),
  );

  return { nodes: subNodes, edges: subEdges, truncated };
}

export interface ChainRatioStage {
  node: WikiGraphNode;
  exactCount: number;
  ceilCount: number;
  role: 'target' | 'upstream' | 'downstream';
  drivenByMaterialId: string;
  flowRatePerCycle: number;
  powerW: number;
  heatKdtu: number;
}

export interface RouteBranchChoice {
  materialNodeId: string;
  materialLabel: string;
  selectedConverterId: string;
  options: Array<{ converterId: string; label: string; type: WikiGraphNode['type']; ratePerCycle: number }>;
}

export interface ChainRatioAnalysis {
  targetNode: WikiGraphNode;
  targetRatePerCycle: number;
  direction: 'upstream' | 'downstream';
  stages: ChainRatioStage[];
  branchChoices: RouteBranchChoice[];
  netPowerW: number;
  netHeatKdtu: number;
  rawInputs: Array<{ materialId: string; amountPerCycle: number }>;
  finalOutputs: Array<{ materialId: string; amountPerCycle: number }>;
  netMaterialFlows: Array<{
    materialId: string;
    produced: number;
    consumed: number;
    net: number;
  }>;
  constructionBom: Array<{ materialId: string; amountKg: number }>;
}

/**
 * Interactive Module Chain Solver with selectable routes (Machine / Critter / Plant / Geyser).
 */
export function solveGraphChainRatios(
  poolNodes: WikiGraphNode[],
  poolEdges: WikiGraphEdge[],
  targetNodeId: string,
  targetRateOrCount: number,
  direction: 'upstream' | 'downstream',
  routeOverrides: Record<string, string> = {},
): ChainRatioAnalysis | null {
  const nodeMap = new Map(poolNodes.map((n) => [n.id, n]));
  const targetNode = nodeMap.get(targetNodeId);
  if (!targetNode || targetRateOrCount <= 0) return null;

  const converterDemands = new Map<
    string,
    {
      exactCount: number;
      role: 'target' | 'upstream' | 'downstream';
      drivenByMaterialId: string;
      flowRatePerCycle: number;
    }
  >();

  const branchChoicesMap = new Map<string, RouteBranchChoice>();
  const visitedConverters = new Set<string>();
  const visitedMaterials = new Set<string>();

  const propagateFromConverter = (
    convId: string,
    count: number,
    role: 'target' | 'upstream' | 'downstream',
    drivenByMat: string,
    flowRate: number,
    depth: number,
  ) => {
    if (depth > 6 || count <= 0.0001) return;
    const prev = converterDemands.get(convId);
    if (prev) {
      prev.exactCount += count;
      prev.flowRatePerCycle += flowRate;
    } else {
      converterDemands.set(convId, {
        exactCount: count,
        role,
        drivenByMaterialId: drivenByMat,
        flowRatePerCycle: flowRate,
      });
    }

    if (visitedConverters.has(convId)) return;
    visitedConverters.add(convId);

    if (direction === 'upstream') {
      const inEdges = poolEdges.filter(
        (e) => e.target === convId && (e.relation === 'consumes' || e.relation === 'grazes'),
      );
      // For critters with multiple alternative diets (e.g. Smooth Hatch 5 ores), pick only primary diet in solver to avoid summing 5 alternative feeds simultaneously!
      const isCritter = nodeMap.get(convId)?.type === 'critter';
      const effectiveInEdges = isCritter && inEdges.length > 1 ? [inEdges[0]] : inEdges;

      for (const inEdge of effectiveInEdges) {
        const neededAmount = inEdge.ratePerCycle * count;
        const srcNode = nodeMap.get(inEdge.source);
        if (!srcNode) continue;
        if (srcNode.type === 'material') {
          propagateMaterialUpstream(srcNode.id, neededAmount, depth + 1);
        } else {
          propagateFromConverter(
            srcNode.id,
            neededAmount,
            'upstream',
            inEdge.materialId,
            neededAmount,
            depth + 1,
          );
        }
      }
    } else {
      const outEdges = poolEdges.filter(
        (e) => e.source === convId && e.relation === 'produces',
      );
      for (const outEdge of outEdges) {
        const producedAmount = outEdge.ratePerCycle * count;
        const tgtNode = nodeMap.get(outEdge.target);
        if (tgtNode?.type === 'material') {
          propagateMaterialDownstream(tgtNode.id, producedAmount, depth + 1);
        }
      }
    }
  };

  const propagateMaterialUpstream = (matNodeId: string, neededRate: number, depth: number) => {
    if (depth > 6 || visitedMaterials.has(matNodeId)) return;
    visitedMaterials.add(matNodeId);

    const prodEdges = poolEdges.filter(
      (e) =>
        e.target === matNodeId &&
        e.relation === 'produces' &&
        nodeMap.get(e.source)?.type !== 'material',
    );
    if (prodEdges.length === 0) return;

    const priority: Record<string, number> = {
      building: 4,
      critter: 3,
      plant: 2,
      geyser: 1,
    };
    const sorted = [...prodEdges].sort((a, b) => {
      const na = nodeMap.get(a.source);
      const nb = nodeMap.get(b.source);
      const pDiff = (priority[nb?.type || ''] || 0) - (priority[na?.type || ''] || 0);
      return pDiff !== 0 ? pDiff : b.ratePerCycle - a.ratePerCycle;
    });

    const overrideId = routeOverrides[matNodeId];
    if (overrideId === '__RAW__') {
      const matNode = nodeMap.get(matNodeId);
      branchChoicesMap.set(matNodeId, {
        materialNodeId: matNodeId,
        materialLabel: matNode?.label || matNodeId,
        selectedConverterId: '__RAW__',
        options: sorted.map((e) => ({
          converterId: e.source,
          label: nodeMap.get(e.source)?.label || e.source,
          type: nodeMap.get(e.source)?.type || 'building',
          ratePerCycle: e.ratePerCycle,
        })),
      });
      return;
    }

    const chosen = sorted.find((e) => e.source === overrideId) || sorted[0];
    if (chosen.ratePerCycle <= 0) return;

    const matNode = nodeMap.get(matNodeId);
    branchChoicesMap.set(matNodeId, {
      materialNodeId: matNodeId,
      materialLabel: matNode?.label || matNodeId,
      selectedConverterId: chosen.source,
      options: sorted.map((e) => ({
        converterId: e.source,
        label: nodeMap.get(e.source)?.label || e.source,
        type: nodeMap.get(e.source)?.type || 'building',
        ratePerCycle: e.ratePerCycle,
      })),
    });

    const convCount = neededRate / chosen.ratePerCycle;
    propagateFromConverter(
      chosen.source,
      convCount,
      depth === 0 ? 'target' : 'upstream',
      chosen.materialId,
      neededRate,
      depth + 1,
    );
  };

  const propagateMaterialDownstream = (matNodeId: string, availRate: number, depth: number) => {
    if (depth > 6 || visitedMaterials.has(matNodeId)) return;
    visitedMaterials.add(matNodeId);

    const consEdges = poolEdges.filter(
      (e) =>
        e.source === matNodeId &&
        e.relation === 'consumes' &&
        nodeMap.get(e.target)?.type !== 'material',
    );
    if (consEdges.length === 0) return;

    const sorted = [...consEdges].sort((a, b) => b.ratePerCycle - a.ratePerCycle);
    const overrideId = routeOverrides[matNodeId];
    if (overrideId === '__RAW__') {
      const matNode = nodeMap.get(matNodeId);
      branchChoicesMap.set(matNodeId, {
        materialNodeId: matNodeId,
        materialLabel: matNode?.label || matNodeId,
        selectedConverterId: '__RAW__',
        options: sorted.map((e) => ({
          converterId: e.target,
          label: nodeMap.get(e.target)?.label || e.target,
          type: nodeMap.get(e.target)?.type || 'building',
          ratePerCycle: e.ratePerCycle,
        })),
      });
      return;
    }

    const chosen = sorted.find((e) => e.target === overrideId) || sorted[0];
    if (chosen.ratePerCycle <= 0) return;

    const matNode = nodeMap.get(matNodeId);
    branchChoicesMap.set(matNodeId, {
      materialNodeId: matNodeId,
      materialLabel: matNode?.label || matNodeId,
      selectedConverterId: chosen.target,
      options: sorted.map((e) => ({
        converterId: e.target,
        label: nodeMap.get(e.target)?.label || e.target,
        type: nodeMap.get(e.target)?.type || 'building',
        ratePerCycle: e.ratePerCycle,
      })),
    });

    const convCount = availRate / chosen.ratePerCycle;
    propagateFromConverter(
      chosen.target,
      convCount,
      depth === 0 ? 'target' : 'downstream',
      chosen.materialId,
      availRate,
      depth + 1,
    );
  };

  if (targetNode.type === 'material') {
    if (direction === 'upstream') {
      propagateMaterialUpstream(targetNode.id, targetRateOrCount, 0);
    } else {
      propagateMaterialDownstream(targetNode.id, targetRateOrCount, 0);
    }
  } else {
    propagateFromConverter(
      targetNode.id,
      targetRateOrCount,
      'target',
      targetNode.id,
      targetRateOrCount,
      0,
    );
  }

  const stages: ChainRatioStage[] = [];
  const matFlows = new Map<string, { prod: number; cons: number }>();
  const bomMap = new Map<string, number>();
  let netPowerW = 0;
  let netHeatKdtu = 0;

  for (const [convId, info] of converterDemands.entries()) {
    const node = nodeMap.get(convId);
    if (!node) continue;
    const powerW = -(node.powerW || 0) * info.exactCount;
    const heatKdtu = (node.heatKdtu || 0) * info.exactCount;
    netPowerW += powerW;
    netHeatKdtu += heatKdtu;

    const ceilCount = Math.ceil(info.exactCount);

    stages.push({
      node,
      exactCount: info.exactCount,
      ceilCount,
      role: info.role,
      drivenByMaterialId: info.drivenByMaterialId,
      flowRatePerCycle: info.flowRatePerCycle,
      powerW,
      heatKdtu,
    });

    if (node.type === 'building') {
      const bId = node.id.replace(/^bld:/, '');
      const recipe = ALL_BUILDING_MAP[bId];
      if (recipe) {
        for (const cm of recipe.construction) {
          bomMap.set(cm.materialId, (bomMap.get(cm.materialId) || 0) + cm.amountKg * ceilCount);
        }
      }
    }

    const isCritter = node.type === 'critter';
    const consEdgesForConv = poolEdges.filter(
      (e) => e.target === convId && e.relation === 'consumes',
    );
    const activeConsEdges =
      isCritter && consEdgesForConv.length > 1 ? [consEdgesForConv[0]] : consEdgesForConv;

    for (const e of activeConsEdges) {
      const cur = matFlows.get(e.materialId) || { prod: 0, cons: 0 };
      cur.cons += e.ratePerCycle * info.exactCount;
      matFlows.set(e.materialId, cur);
    }

    const prodEdgesForConv = poolEdges.filter(
      (e) => e.source === convId && e.relation === 'produces',
    );
    for (const e of prodEdgesForConv) {
      const cur = matFlows.get(e.materialId) || { prod: 0, cons: 0 };
      cur.prod += e.ratePerCycle * info.exactCount;
      matFlows.set(e.materialId, cur);
    }
  }

  const netMaterialFlows = Array.from(matFlows.entries())
    .map(([materialId, v]) => ({
      materialId,
      produced: v.prod,
      consumed: v.cons,
      net: v.prod - v.cons,
    }))
    .sort((a, b) => Math.abs(b.net) - Math.abs(a.net));

  const rawInputs = netMaterialFlows
    .filter((f) => f.net < -0.01)
    .map((f) => ({ materialId: f.materialId, amountPerCycle: Math.abs(f.net) }));

  const finalOutputs = netMaterialFlows
    .filter((f) => f.net > 0.01)
    .map((f) => ({ materialId: f.materialId, amountPerCycle: f.net }));

  const constructionBom = Array.from(bomMap.entries())
    .map(([materialId, amountKg]) => ({ materialId, amountKg }))
    .sort((a, b) => b.amountKg - a.amountKg);

  return {
    targetNode,
    targetRatePerCycle: targetRateOrCount,
    direction,
    stages,
    branchChoices: Array.from(branchChoicesMap.values()),
    netPowerW,
    netHeatKdtu,
    rawInputs,
    finalOutputs,
    netMaterialFlows,
    constructionBom,
  };
}

export function exportSubgraphMermaid(
  nodes: WikiGraphNode[],
  edges: WikiGraphEdge[],
  timeUnit: TimeUnit,
): string {
  const safeId = (id: string) => id.replace(/[^a-zA-Z0-9_]/g, '_');
  const lines = [
    'flowchart LR',
    '  classDef material fill:#122536,stroke:#00D2FF,color:#E6EDF5',
    '  classDef building fill:#2B2514,stroke:#FFD600,color:#E6EDF5',
    '  classDef critter fill:#122B20,stroke:#00E676,color:#E6EDF5',
    '  classDef plant fill:#132B2B,stroke:#2DD4BF,color:#E6EDF5',
    '  classDef geyser fill:#241B36,stroke:#A78BFA,color:#E6EDF5',
    '',
  ];

  for (const n of nodes) {
    const sid = safeId(n.id);
    const cleanLabel = n.label.replace(/"/g, "'");
    if (n.type === 'material') {
      lines.push(`  ${sid}(["${cleanLabel}"]):::material`);
    } else if (n.type === 'building') {
      lines.push(`  ${sid}["${cleanLabel}"]:::building`);
    } else if (n.type === 'critter') {
      lines.push(`  ${sid}{{"${cleanLabel}"}}:::critter`);
    } else if (n.type === 'plant') {
      lines.push(`  ${sid}[/"${cleanLabel}"/]:::plant`);
    } else {
      lines.push(`  ${sid}[("${cleanLabel}")]:::geyser`);
    }
  }

  lines.push('');
  for (const e of edges) {
    const label = e.note || formatRate(e.ratePerCycle, e.materialId, timeUnit);
    const arrow = e.relation === 'mutates' || e.relation === 'phase_change' ? '-.->' : '-->';
    lines.push(`  ${safeId(e.source)} ${arrow}|"${label}"| ${safeId(e.target)}`);
  }

  return lines.join('\n');
}

export function exportSubgraphDot(
  nodes: WikiGraphNode[],
  edges: WikiGraphEdge[],
  timeUnit: TimeUnit,
): string {
  const safeId = (id: string) => `"${id}"`;
  const colorMap: Record<WikiGraphNode['type'], string> = {
    material: '#00D2FF',
    building: '#FFD600',
    critter: '#00E676',
    plant: '#2DD4BF',
    geyser: '#A78BFA',
  };

  const lines = [
    'digraph ONI_U60_Wiki_Graph {',
    '  rankdir=LR;',
    '  bgcolor="#14181F";',
    '  node [style=filled, fillcolor="#1E242E", fontcolor="#E6EDF5", fontname="sans-serif", shape=box];',
    '  edge [color="#64748B", fontcolor="#94A3B8", fontsize=10];',
  ];

  for (const n of nodes) {
    lines.push(
      `  ${safeId(n.id)} [label="${n.label.replace(/"/g, "'")}", color="${colorMap[n.type]}"];`,
    );
  }

  for (const e of edges) {
    const label = e.note || formatRate(e.ratePerCycle, e.materialId, timeUnit);
    const style = e.relation === 'mutates' ? ', style=dashed, color="#F472B6"' : '';
    lines.push(`  ${safeId(e.source)} -> ${safeId(e.target)} [label="${label}"${style}];`);
  }

  lines.push('}');
  return lines.join('\n');
}

export function validateExternalGraphJson(
  raw: string,
): { ok: true; dataset: WikiGraphDataset } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
      return { ok: false, error: '外置关系导图 JSON 必须包含 nodes 和 edges 数组。' };
    }
    if (parsed.nodes.length === 0) {
      return { ok: false, error: 'nodes 数组不能为空。' };
    }
    return {
      ok: true,
      dataset: {
        schemaVersion: parsed.schemaVersion || '2.0.0',
        gameVersion: parsed.gameVersion || 'External Wiki Graph',
        generatedAt: parsed.generatedAt || new Date().toISOString().slice(0, 10),
        sourceWiki: parsed.sourceWiki || 'External JSON',
        nodes: parsed.nodes,
        edges: parsed.edges,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `JSON 解析失败：${err.message}` : 'JSON 语法无效。',
    };
  }
}
