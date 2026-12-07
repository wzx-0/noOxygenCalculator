import { ProductionModuleTemplate } from '../types/oni';

export const MODULE_DOMAIN_META = [
  {
    id: 'industrial' as const,
    label: '工业模块',
    enLabel: 'Industrial',
    accent: '#FFD600',
    desc: '制氧、热力相变淡化、石油/高硫气裂解、金属精炼、核电与仿生能源',
  },
  {
    id: 'ranching' as const,
    label: '养殖模块',
    enLabel: 'Ranching',
    accent: '#00E676',
    desc: '纯畜牧自动化产线：哈奇采煤、树鼠鱼珍珠、浮油生物石油、抛壳蟹制沙石灰',
  },
  {
    id: 'farming' as const,
    label: '种植模块',
    enLabel: 'Farming',
    accent: '#2DD4BF',
    desc: '纯农作物与工业植物产线：冰霜汉堡农场、糖心树花蜜/气囊芦荟、海梳蕨植物油',
  },
  {
    id: 'hybrid' as const,
    label: '混合养种模块',
    enLabel: 'Hybrid Eco',
    accent: '#00D2FF',
    desc: '动植物共生闭环：释气草+海牛、米虱木+滑鳞壁虎、羽叶果薯+绒犸兔、乔木树鼠森林、史前铁锈链',
  },
];

export const PRODUCTION_MODULES: ProductionModuleTemplate[] = [
  // ======================== 1. 工业模块 (INDUSTRIAL) ========================
  {
    id: 'spom_rodriguez',
    name: '全满载高压制氧 SPOM (3 kg/s)',
    subtitle: 'Full Rodriguez · 26~30 名复制人供氧 + 净盈余电力',
    domain: 'industrial',
    dlcRequired: ['base'],
    category: '工业 · 制氧与自循环',
    description:
      '经典 4 电解器自供电制氧模块，支持接入调谐清水泉或盐水热力淡化直供，氢气自给发电并向外输送净盈余氢气与电力，搭配 U60 零耗电智能存储箱。',
    buildings: [
      { buildingId: 'electrolyzer', count: 4, uptimePercent: 100 },
      { buildingId: 'gas_pump', count: 7, uptimePercent: 85 },
      { buildingId: 'hydrogen_generator', count: 4, uptimePercent: 100 },
      { buildingId: 'smart_storage_bin', count: 2, uptimePercent: 100 },
    ],
    defaultGeysers: [
      { geyserId: 'water_geyser', count: 1, geotunerCount: 1, label: '清水泉 (1台调谐 +20%)' },
    ],
    extraBom: [
      { materialId: 'refined_metal', amountKg: 1400 },
      { materialId: 'steel', amountKg: 200 },
      { materialId: 'plywood', amountKg: 400 },
    ],
    ratioAdvice: [
      '4 台电解器消耗 2,400 kg/周期 (4 kg/s) 清水，产出 2,131 kg/周期氧气（稳定供养 30+ 复制人）。',
      '1 座标准清水泉开启 1 台地质调谐仪 (+20%) 即可全周期均值产出 ~2,160 kg/周期，接近 100% 喂饱整座 SPOM！',
      'U60 更新：模块附属智能存储箱耗电 0 W，节省整套自动化供电负载。',
    ],
    u60Notes: ['智能存储箱功耗 = 0 W', '支持点击地质调谐仪 0~5 台查看盐水/清水泉翻倍增产'],
  },
  {
    id: 'salt_water_thermal_desal',
    name: '盐水泉 5 调谐 · 热力蒸发淡化发电站',
    subtitle: '5×地质调谐盐水泉 (195°C 沸腾) -> 蒸汽涡轮发电 + 零人工淡化产盐',
    domain: 'industrial',
    dlcRequired: ['base'],
    category: '工业 · 热力相变淡化',
    description:
      '利用 5 台地质调谐仪将 95°C 盐水泉增产 100%（翻倍流量至 3,600 kg/周期）并升温至 195°C，泉口直接沸腾相变为 93% 蒸汽 (3,348 kg/周期) + 7% 盐 (252 kg/周期)，由 3 台蒸汽涡轮直发绿电并回收无菌 95°C 清水，同时用析出的盐在漂白石料斗自产漂白石反哺 5 台调谐仪！',
    buildings: [
      { buildingId: 'steam_condenser_cycle', count: 3, uptimePercent: 93 },
      { buildingId: 'bleach_stone_hopper', count: 1, uptimePercent: 25, supportEnabled: true },
    ],
    defaultGeysers: [
      { geyserId: 'salt_water_geyser', count: 1, geotunerCount: 5, label: '盐水泉 (5台满调谐 195°C 直出蒸汽+盐)' },
    ],
    extraBom: [
      { materialId: 'steel', amountKg: 1600 },
      { materialId: 'plastic', amountKg: 600 },
      { materialId: 'refined_metal', amountKg: 1600 },
    ],
    ratioAdvice: [
      '盐水泉开启 ≥1 台调谐仪即超过 99.7°C 沸点，5 调谐下 195°C 直接相变产出 3,348 kg/周期蒸汽 + 252 kg/周期盐，无需额外脱盐器或相变蒸发建筑！',
      '3 台蒸汽涡轮约 93% 占空即可全部冷凝回收 3,348 kg/周期 95°C 清水并输出 ~2,370 W 发电，扣除 5 台调谐仪与漂白石料斗后净盈利电力与大量纯水！',
      '5 台调谐仪全周期均值仅耗 ~51 kg/周期漂白石，1 台漂白石料斗（~25% 占空）消耗析出的 ~102 kg/周期盐即可完全自给漂白石闭环且净盈余 ~150 kg/周期盐！',
    ],
    u60Notes: ['5 调谐盐水泉已自动按 195°C 相变直出蒸汽 + 盐核算', '漂白石料斗受 U60 工坊工具 +25% 提速'],
  },
  {
    id: 'sour_gas_cracking_power',
    name: '原油热裂解 + 高硫气深冷裂变发电中心',
    subtitle: '原油 -> 石油 -> 高硫气(>539°C) -> 深冷甲烷(<-162°C) -> 14 台天然气发电',
    domain: 'industrial',
    dlcRequired: ['base'],
    category: '工业 · 石油/高硫气裂变',
    description:
      '大后期终极能源工业模块：通过原油热裂解、538.9°C 高硫气高温裂解与 -161.5°C 深冷冷凝，将 1 份原油的发电效率暴增至传统石油发电的 3 倍以上，同时副产海量硫与污染水。',
    buildings: [
      { buildingId: 'oil_well', count: 1, uptimePercent: 100 },
      { buildingId: 'thermal_oil_boiler', count: 1, uptimePercent: 33 },
      { buildingId: 'petroleum_sour_gas_cracker', count: 2, uptimePercent: 83 },
      { buildingId: 'sour_gas_condenser', count: 2, uptimePercent: 83 },
      { buildingId: 'natural_gas_generator', count: 14, uptimePercent: 100 },
      { buildingId: 'water_sieve', count: 1, uptimePercent: 45 },
    ],
    extraBom: [
      { materialId: 'steel', amountKg: 3200 },
      { materialId: 'thermium', amountKg: 800 },
      { materialId: 'super_coolant', amountKg: 800 },
      { materialId: 'insulation', amountKg: 800 },
    ],
    ratioAdvice: [
      '1 座油井耗 600 kg/周期水产 2,000 kg/周期原油，裂变后产 ~1,333 kg/周期天然气 + 667 kg/周期固体硫。',
      '天然气发电副产污染水 ~1,000 kg/周期，经净水器回流油井后竟然还净产出 ~400 kg/周期纯水（水正循环）！',
      '净电力输出超过 8,500 W，副产硫可直接喂养 13 只甜素甲虫。',
    ],
    u60Notes: ['可将油井替换为渗油裂缝 + 5 台地质调谐仪实现零耗水供油'],
  },
  {
    id: 'bionic_power_lube_loop',
    name: '仿生人能量块与润滑油闭环',
    subtitle: '供养 8 名仿生人 + 4 台飞度机器人 · 粘渣油回收',
    domain: 'industrial',
    dlcRequired: ['base', 'bionic'],
    category: '工业 · 仿生增幅',
    description:
      '围绕 8 名仿生复制人（需 8 块能量块/周期 + 32 kg 润滑油/周期）与 4 台飞度构建的能量与粘渣油回收中心。',
    buildings: [
      { buildingId: 'power_bank_charger', count: 5, uptimePercent: 85 },
      { buildingId: 'lubrication_station', count: 2, uptimePercent: 50 },
      { buildingId: 'gunk_extractor', count: 1, uptimePercent: 40, supportEnabled: true },
      { buildingId: 'natural_gas_generator', count: 3, uptimePercent: 100 },
      { buildingId: 'smart_storage_bin', count: 4, uptimePercent: 100 },
    ],
    defaultGeysers: [
      { geyserId: 'leaky_oil_fissure', count: 1, geotunerCount: 0, label: '渗油裂缝' },
    ],
    extraBom: [
      { materialId: 'refined_metal', amountKg: 1800 },
      { materialId: 'plastic', amountKg: 400 },
      { materialId: 'reed_fiber', amountKg: 4 },
    ],
    ratioAdvice: [
      '5 台移动电源充电机（85% 稼动率）每周期输出 10.2 块 120 kJ 生态能量块，完全覆盖 8 仿生人 + 4 飞度需求。',
      '1 台粘渣油提取器开启 U60 工坊工具 (+25%) 可回收 50% 粘渣油为石油。',
    ],
    u60Notes: ['4 台智能存储箱分类存放满电/空能量块，U60 耗电 0 W'],
  },
  {
    id: 'spaced_out_nuclear_radbolt',
    name: '眼冒金星核电与辐射粒子中心',
    subtitle: '1 反应堆 + 10 蒸汽涡轮 + 4 层叠加研究工具',
    domain: 'industrial',
    dlcRequired: ['base', 'spaced_out'],
    category: '工业 · 核能与科研',
    description:
      '满载研究性反应堆发电集群，利用周边 4,500+ 拉德强辐射区驱动辐射粒子发生器，并为研究终端配置 4 台相邻叠加研究工具。',
    buildings: [
      { buildingId: 'research_reactor', count: 1, uptimePercent: 100 },
      { buildingId: 'steam_turbine', count: 10, uptimePercent: 100 },
      { buildingId: 'radbolt_generator', count: 4, uptimePercent: 100 },
      { buildingId: 'materials_study_terminal', count: 2, uptimePercent: 60, supportEnabled: true, supportStacks: 4 },
      { buildingId: 'diamond_press', count: 1, uptimePercent: 40, supportEnabled: true },
    ],
    extraBom: [
      { materialId: 'steel', amountKg: 3200 },
      { materialId: 'plastic', amountKg: 2400 },
      { materialId: 'refined_metal', amountKg: 4800 },
      { materialId: 'glass', amountKg: 400 },
    ],
    ratioAdvice: [
      '1 座研究性反应堆消耗 10 kg/周期浓缩铀即可驱动 10 台蒸汽涡轮机发出 8,500 W 巨量电力。',
      'U60 研究工具支持相邻叠加：4 台相邻研究工具使材料研究终端效率暴增 +80%。',
    ],
    u60Notes: ['材料研究终端支持 U60 研究工具 4 层叠加（+80%）'],
  },

  // ======================== 2. 养殖模块 (RANCHING) ========================
  {
    id: 'ranch_stone_hatch_coal',
    name: '石壳哈奇双牧场 · 火山火成岩采煤与烤肉串',
    subtitle: '16 只石壳哈奇 (2 间 96 格畜舍) · 煤炭 + 烤肉串 + 蛋壳炼钢石灰',
    domain: 'ranching',
    dlcRequired: ['base'],
    category: '养殖 · 产煤与肉食',
    description:
      '标准 2 间 96 格自动化孵化/溺水牧场：喂食火成岩（可接入火山固化永动供应），稳定产出 1,120 kg/周期煤炭、烤肉串（养 10+ 复制人）与蛋壳石灰。',
    buildings: [
      { buildingId: 'coal_generator', count: 2, uptimePercent: 90 },
      { buildingId: 'electric_grill', count: 1, uptimePercent: 25, supportEnabled: true },
      { buildingId: 'rock_crusher_lime', count: 1, uptimePercent: 15, supportEnabled: true },
    ],
    critters: [
      { critterId: 'stone_hatch', dietId: 'igneous', count: 16, tameHappy: true },
    ],
    defaultGeysers: [
      { geyserId: 'major_volcano', count: 1, geotunerCount: 0, label: '火山 (固化火成岩参考)' },
    ],
    extraBom: [
      { materialId: 'refined_metal', amountKg: 1200 },
      { materialId: 'steel', amountKg: 200 },
    ],
    ratioAdvice: [
      '16 只驯化快乐石壳哈奇每周期消耗 2,240 kg 火成岩，产出 1,120 kg 煤炭（可喂饱近 2 台满载煤炭发电机输出 1,200 W）。',
      '每周期稳定产出 ~5.33 kg 肉（烤肉串 10,660 kcal，供养 10 名复制人）+ 5.33 kg 蛋壳。',
    ],
    u60Notes: ['电动烤炉与碎石机分别享受 U60 烹饪工具/工坊工具 +25% 提速'],
  },
  {
    id: 'ranch_aquatic_merpip_pearl',
    name: '水生树鼠鱼 + 帕库鱼 · 壳灰岩珍珠养殖模块',
    subtitle: 'U60 Merpip (12只) + 帕库 (8只) + 水生梳理站 + 珍珠/石灰联产',
    domain: 'ranching',
    dlcRequired: ['base', 'spaced_out', 'aquatic'],
    category: '养殖 · 水生行星',
    description:
      '汪洋星自动化水下牧场：水生梳理站满配驯化树鼠鱼与帕库鱼，将壳灰岩送入压机批量生产珍珠与炼钢石灰，副产鱼片制作海陆双拼。',
    buildings: [
      { buildingId: 'aquatic_grooming_station', count: 2, uptimePercent: 100 },
      { buildingId: 'roe_collector', count: 2, uptimePercent: 85 },
      { buildingId: 'coquina_pearl_press', count: 2, uptimePercent: 75, supportEnabled: true },
    ],
    critters: [
      { critterId: 'merpip', dietId: 'exoskeleton_merpip', count: 12, tameHappy: true, aquaticGroomed: true },
      { critterId: 'pacu', dietId: 'algae_pacu', count: 8, tameHappy: true, aquaticGroomed: true },
    ],
    extraBom: [
      { materialId: 'refined_metal', amountKg: 1000 },
      { materialId: 'plywood', amountKg: 600 },
    ],
    ratioAdvice: [
      '12 只经水生梳理站驯化的树鼠鱼每周期产出 540 kg 壳灰岩，精确匹配 2 台开启工坊工具的壳灰岩珍珠压机。',
      '8 只水生梳理帕库鱼提供稳定鱼片与蛋壳。',
    ],
    u60Notes: ['水生梳理站零耗电（0 W）且全版本通用'],
  },
  {
    id: 'ranch_molten_slickster',
    name: '熔岩浮油生物高温 CO2 制石油牧场',
    subtitle: '16 只熔岩浮油生物 · 吞噬 320 kg CO2 -> 160 kg 石油 + 烤肉串',
    domain: 'ranching',
    dlcRequired: ['base'],
    category: '养殖 · 吞碳产油',
    description:
      '部署在工业区底部或 CO2 喷孔旁的 2 间高温畜舍 (>100°C)，直接将工业废气 CO2 零耗电转化为高纯度石油，同时提供大量烤肉串与蛋壳。',
    buildings: [
      { buildingId: 'electric_grill', count: 1, uptimePercent: 20, supportEnabled: true },
    ],
    critters: [
      { critterId: 'molten_slickster', dietId: 'co2_petroleum', count: 16, tameHappy: true },
    ],
    defaultGeysers: [
      { geyserId: 'co2_vent', count: 1, geotunerCount: 2, label: '二氧化碳喷孔 (2台调谐)' },
    ],
    extraBom: [
      { materialId: 'steel', amountKg: 800 },
      { materialId: 'refined_metal', amountKg: 800 },
    ],
    ratioAdvice: [
      '16 只熔岩浮油生物每周期消耗 320 kg CO2，产出 160 kg 石油（省去原油精炼器一半损耗）以及 5.33 kg 肉。',
      '如果接入 2 台调谐的 CO2 喷孔或 1 台石油发电机排气（300 kg CO2/周期），刚好完美闭环！',
    ],
    u60Notes: ['可将产出的石油直接接入石油热裂解或聚合物压塑器'],
  },
  {
    id: 'ranch_pokeshell_oakshell',
    name: '抛壳蟹 + 木壳蟹 · 污染土制沙/石灰/木材牧场',
    subtitle: '8 只抛壳蟹 + 8 只木壳蟹 · 消化 1,120 kg 污染土 -> 沙子 + 石灰 + 木材',
    domain: 'ranching',
    dlcRequired: ['base'],
    category: '养殖 · 滤料与木材',
    description:
      '消化乙醇蒸馏器与堆肥堆产生的过剩污染土：抛壳蟹产沙 + 蟹壳磨石灰，木壳蟹浸泡乙醇产沙 + 木壳磨木材，彻底消除滤沙紧缺。',
    buildings: [
      { buildingId: 'rock_crusher_pokeshell', count: 1, uptimePercent: 20, supportEnabled: true },
      { buildingId: 'rock_crusher_oakshell', count: 1, uptimePercent: 20, supportEnabled: true },
    ],
    critters: [
      { critterId: 'pokeshell', dietId: 'pdirt_poke', count: 8, tameHappy: true },
      { critterId: 'oakshell', dietId: 'pdirt_oak', count: 8, tameHappy: true },
    ],
    extraBom: [
      { materialId: 'refined_metal', amountKg: 800 },
    ],
    ratioAdvice: [
      '每周期消化 1,120 kg 污染土，稳定产出 560 kg 沙子 + 抛壳蟹蜕壳（1:1 磨石灰）+ 木壳蟹蜕壳（1:1 磨木材）。',
      '与乔木树乙醇蒸馏产线（副产污染土）天然互补。',
    ],
    u60Notes: ['碎石机开启工坊工具 (+25%) 大幅减少复制人操作耗时'],
  },

  // ======================== 3. 种植模块 (FARMING) ========================
  {
    id: 'farm_frost_burger',
    name: '冰霜汉堡 (+6 士气) 核心农作物农场',
    subtitle: '18 株冰霜小麦 + 6 株水草 + 1 台燃气灶 · 顶级料理种植模块',
    domain: 'farming',
    dlcRequired: ['base'],
    category: '种植 · 高级食物',
    description:
      '专为大后期 +6 士气顶级食物冰霜汉堡设计的双温区精准农场（低温区冰霜小麦 + 温水区水草），配套燃气灶（需外接烤肉串与少量天然气）。',
    buildings: [
      { buildingId: 'gas_range_frost_burger', count: 1, uptimePercent: 40, supportEnabled: true },
    ],
    plants: [
      { plantId: 'plant_sleet_wheat', count: 18, wild: false },
      { plantId: 'plant_waterweed', count: 6, wild: false },
    ],
    extraBom: [
      { materialId: 'refined_metal', amountKg: 1000 },
      { materialId: 'plastic', amountKg: 200 },
    ],
    ratioAdvice: [
      '18 株培育冰霜小麦产出 18 粒/周期，6 株水草产出 6 份/周期海生菜，恰好匹配 12,000 kcal/周期（供养 12 名复制人）的冰霜汉堡配比。',
      '副产 324 kg/周期植物外壳可直接送往 U60 胶合板压机。',
    ],
    u60Notes: ['燃气灶受 U60 烹饪工具 +25% 提速', '冰霜小麦收获副产植物外壳'],
  },
  {
    id: 'farm_frosty_bonbon_alveo',
    name: '寒霜糖心树花蜜 + 气囊芦荟氧石低温农场',
    subtitle: '6 株糖心树 + 12 株气囊芦荟 + 汞吸顶灯 · 花蜜直压塑料 + 氧石制氧',
    domain: 'farming',
    dlcRequired: ['base', 'frosty'],
    category: '种植 · 寒霜生态',
    description:
      '寒霜行星核心工业农场：汞吸顶灯高照度催熟 6 株糖心树产 960 kg/周期花蜜与 720 kg 木材，花蜜送入聚合物压塑器无热产塑料，搭配 12 株气囊芦荟产 216 kg/周期氧石。',
    buildings: [
      { buildingId: 'mercury_ceiling_light', count: 3, uptimePercent: 100 },
      { buildingId: 'polymer_press_nectar', count: 1, uptimePercent: 100, supportEnabled: true },
      { buildingId: 'rock_crusher_cinnabar', count: 1, uptimePercent: 25, supportEnabled: true },
    ],
    plants: [
      { plantId: 'plant_bonbon_tree', count: 6, wild: false },
      { plantId: 'plant_alveo_vera', count: 12, wild: false },
    ],
    extraBom: [
      { materialId: 'refined_metal', amountKg: 1200 },
      { materialId: 'glass', amountKg: 200 },
    ],
    ratioAdvice: [
      '6 株糖心树产出 960 kg/周期花蜜，不仅 100% 满足 1 台花蜜聚合物压塑器产 300+ kg 塑料，还剩余花蜜可喂栓角海豹！',
      '12 株气囊芦荟每周期消耗 240 kg 冰与 14.4 kg CO2，产出 216 kg 氧石（养活 3.6 名复制人且顺带吸碳）。',
    ],
    u60Notes: ['聚合物压塑器与碎石机均可享受 U60 工坊工具 +25% 加成'],
  },
  {
    id: 'farm_seakomb_phyto_oil',
    name: '史前海梳蕨植物油 + 露饵花琥珀化工农场',
    subtitle: '24 株海梳蕨 + 6 株露饵花 -> 植物油/生物柴油/仿生润滑油 + 琥珀树液',
    domain: 'farming',
    dlcRequired: ['base', 'prehistoric'],
    category: '种植 · 史前化工',
    description:
      '纯绿色无石油化工农场：培育海梳蕨通过植物粉碎机批量榨取植物油，配合乳化器合成生物柴油或仿生润滑油；露饵花产琥珀经 >98°C 热解（80% 树液+20% 化石）或植物粉碎机提炼树液，直送聚合物压塑器直出塑料。',
    buildings: [
      { buildingId: 'plant_pulverizer_phyto', count: 1, uptimePercent: 80, supportEnabled: true },
      { buildingId: 'emulsifier_lubricant', count: 1, uptimePercent: 40, supportEnabled: true },
      { buildingId: 'amber_thermal_melter', count: 1, uptimePercent: 30 },
      { buildingId: 'polymer_press_resin', count: 1, uptimePercent: 25, supportEnabled: true },
    ],
    plants: [
      { plantId: 'plant_seakomb', count: 24, wild: false },
      { plantId: 'plant_lura', count: 6, wild: false },
    ],
    extraBom: [
      { materialId: 'refined_metal', amountKg: 1400 },
      { materialId: 'plywood', amountKg: 400 },
    ],
    ratioAdvice: [
      '24 株海梳蕨耗 240 kg/周期 污染土产出 240 kg 海梳蕨叶，经植物粉碎机配水可榨取大量植物油，彻底取代原油供应仿生人润滑油！',
      '6 株露饵花零施肥零灌溉，每周期产 132 kg 琥珀：>98°C 热解可得 105.6 kg 树液 + 26.4 kg 化石（收率远高于植物粉碎机 50%），直送聚合物压塑器（树液配方）可稳定产出约 63 kg/周期塑料，也可分流至胶合板压机或 >125°C 沸腾提纯异构树液。',
    ],
    u60Notes: ['植物粉碎机、乳化器与聚合物压塑器（树液配方）均受工坊工具 +25% 提速'],
  },

  // ======================== 4. 混合养种模块 (HYBRID) ========================
  {
    id: 'hybrid_husky_moo_biodiesel',
    name: 'U60 释气草 + 魁梧海牛生物柴油与胶合板混养模块',
    subtitle: '20 株释气草 + 8 头魁梧海牛 + 2 台生物柴油引擎 (4,000 W) + 胶合板压机',
    domain: 'hybrid',
    dlcRequired: ['base'],
    category: '混合养种 · U60 绿色能源',
    description:
      'U60 标志性动植物混养能源模块：液态氯灌溉 20 株释气草喂养 8 头魁梧海牛挤取生物柴油驱动 4,000 W 发电，同时用植物外壳压制低导热胶合板建材。',
    buildings: [
      { buildingId: 'biodiesel_generator', count: 2, uptimePercent: 100 },
      { buildingId: 'plywood_press', count: 2, uptimePercent: 60, supportEnabled: true },
      { buildingId: 'water_sieve', count: 1, uptimePercent: 30 },
    ],
    critters: [
      { critterId: 'husky_moo', dietId: 'gas_grass_husky', count: 8, tameHappy: true },
    ],
    plants: [
      { plantId: 'plant_gas_grass', count: 20, wild: false },
    ],
    defaultGeysers: [
      { geyserId: 'chlorine_gas_vent', count: 1, geotunerCount: 0, label: '氯气喷孔 (液化供草)' },
    ],
    extraBom: [
      { materialId: 'steel', amountKg: 800 },
      { materialId: 'refined_metal', amountKg: 1400 },
      { materialId: 'plywood', amountKg: 600 },
    ],
    ratioAdvice: [
      '20 株释气草刚好喂饱 8 头驯化魁梧海牛（2.5 株/头），海牛挤取生物柴油 + 排泄天然气双能源输出！',
      '20 株释气草副产 400 kg/周期植物外壳，恰好供应胶合板压机量产隔热胶合板。',
    ],
    u60Notes: ['魁梧海牛为 U60 核心生物柴油产线', '胶合板压机受工坊工具 +25% 提速'],
  },
  {
    id: 'hybrid_glossy_drecko_plastic',
    name: '米虱木 + 滑鳞壁虎零热塑料混养牧场',
    subtitle: '18 株米虱木 + 12 只滑鳞壁虎 (氢气修剪层) · 零石油零产热产塑料',
    domain: 'hybrid',
    dlcRequired: ['base'],
    category: '混合养种 · 塑料与肉',
    description:
      '经典前期至后期零油零热塑料混养模块：下层 CO2/氧气种植 18 株米虱木供 12 只滑鳞壁虎啃食，上层充氢气长鳞，修剪站稳定收获 600 kg/周期塑料 + 磷矿 + 烤肉串！',
    buildings: [
      { buildingId: 'electric_grill', count: 1, uptimePercent: 15, supportEnabled: true },
    ],
    critters: [
      { critterId: 'glossy_drecko', dietId: 'mealwood_glossy', count: 12, tameHappy: true },
    ],
    plants: [
      { plantId: 'plant_mealwood', count: 18, wild: false },
    ],
    extraBom: [
      { materialId: 'refined_metal', amountKg: 800 },
    ],
    ratioAdvice: [
      '12 只滑鳞壁虎在氢气层每 3 周期修剪 150 kg 塑料，合计 600 kg/周期塑料 + 120 kg/周期磷矿（零石油零热量）！',
      '18 株培育米虱木仅耗 180 kg/周期泥土，顺带副产 180 kg/周期植物外壳。',
    ],
    u60Notes: ['18 株米虱木副产的植物外壳可直接转供 U60 胶合板压机'],
  },
  {
    id: 'hybrid_bammoth_plume_gold',
    name: '寒霜羽叶果薯 + 绒犸兔/皇犸兔金矿纤维混养模块',
    subtitle: '16 株羽叶果薯 + 4 只绒犸兔 + 4 只皇犸兔 · 芦苇纤维 + 可再生金汞齐',
    domain: 'hybrid',
    dlcRequired: ['base', 'frosty'],
    category: '混合养种 · 寒霜金纤维',
    description:
      '寒霜行星高价值混养闭环：消耗 240 kg/周期乙醇灌溉 16 株羽叶果薯，混养绒犸兔与高装饰变异的皇犸兔，修剪大量芦苇纤维、可再生金汞齐以及粘土/磷矿。',
    buildings: [
      { buildingId: 'ethanol_distiller', count: 1, uptimePercent: 80 },
    ],
    critters: [
      { critterId: 'bammoth', dietId: 'plume_squash', count: 4, tameHappy: true },
      { critterId: 'regal_bammoth', dietId: 'plume_regal', count: 4, tameHappy: true },
    ],
    plants: [
      { plantId: 'plant_plume_squash', count: 16, wild: false },
    ],
    extraBom: [
      { materialId: 'refined_metal', amountKg: 1000 },
      { materialId: 'wood', amountKg: 600 },
    ],
    ratioAdvice: [
      '8 只绒犸兔家族（2 株羽叶果薯/只）刚好匹配 16 株培育羽叶果薯，仅需 1 台 80% 稼动率的乙醇蒸馏器即可满足全部乙醇灌溉。',
      '4 只皇犸兔每周期稳定修剪 ~110 kg 可再生金汞齐（永动造金源），4 只绒犸兔稳定产芦苇纤维与粘土。',
    ],
    u60Notes: ['可将皇犸兔产出的金汞齐直接送入金属精炼器或光滑哈奇产精炼金'],
  },
  {
    id: 'pip_forest_ethanol_chain',
    name: '树鼠野生乔木森林 · 乙醇发电与抛壳蟹混养闭环',
    subtitle: '32 株野生乔木树 + 4 乙醇蒸馏 -> 2,000 W 发电 + 抛壳蟹消化污染土',
    domain: 'hybrid',
    dlcRequired: ['base'],
    category: '混合养种 · 零水木料能源',
    description:
      '树鼠在自然砖免费种植 32 株野生乔木树（零水零土灌溉），持续收获 ~2,667 kg/周期木材喂饱 4 台乙醇蒸馏器驱动石油发电机（烧乙醇），副产污染土直接喂 8 只抛壳蟹产沙与石灰！',
    buildings: [
      { buildingId: 'ethanol_distiller', count: 4, uptimePercent: 100 },
      { buildingId: 'petroleum_generator_ethanol', count: 1, uptimePercent: 100 },
      { buildingId: 'plywood_press', count: 1, uptimePercent: 50, supportEnabled: true },
    ],
    critters: [
      { critterId: 'pip', dietId: 'arbor_tree', count: 4, tameHappy: true },
      { critterId: 'pokeshell', dietId: 'pdirt_poke', count: 8, tameHappy: true },
    ],
    plants: [
      { plantId: 'plant_arbor_tree', count: 32, wild: true },
    ],
    extraBom: [
      { materialId: 'refined_metal', amountKg: 1600 },
      { materialId: 'wood', amountKg: 400 },
    ],
    ratioAdvice: [
      '32 株野生乔木树零耗水零泥土，每周期白嫖 2,667 kg 木材 + 200 kg 植物外壳！',
      '4 台乙醇蒸馏器副产 800 kg/周期污染土，8 只抛壳蟹刚好消化并产出 400 kg 沙子 + 炼钢石灰。',
      '石油发电机燃烧乙醇还能倒吐 450 kg/周期纯盈利污染水！',
    ],
    u60Notes: ['野生植物模式在模块内自动按 0.25× 生长速度、0 施肥精确核算'],
  },
  {
    id: 'hybrid_prehistoric_rust_chain',
    name: '史前卵果藤 + 块兽产藻 + 帕库 + 颚鱼铁锈制氧生态链',
    subtitle: 'CO2 -> 8 只叶块兽产藻 -> 帕库 -> 颚鱼产铁锈 -> 铁锈脱氧机产氧+铁矿',
    domain: 'hybrid',
    dlcRequired: ['base', 'prehistoric'],
    category: '混合养种 · 史前铁锈闭环',
    description:
      '史前行星招牌跨物种混养链：卵果藤养尖块兽产泥炭发电，CO2 养叶块兽产藻类喂帕库再喂颚鱼拉铁锈，铁锈脱氧机直出氧气与可再生铁矿石！',
    buildings: [
      { buildingId: 'peat_burner', count: 1, uptimePercent: 80 },
      { buildingId: 'rust_deoxidizer', count: 1, uptimePercent: 60 },
      { buildingId: 'prehistoric_smoker', count: 1, uptimePercent: 30, supportEnabled: true },
    ],
    critters: [
      { critterId: 'leafy_lumb', dietId: 'co2_leafy', count: 8, tameHappy: true },
      { critterId: 'lumb', dietId: 'ovagro_lumb_base', count: 4, tameHappy: true },
      { critterId: 'pacu', dietId: 'algae_pacu', count: 6, tameHappy: true, aquaticGroomed: true },
      { critterId: 'jawbo', dietId: 'pacu_predator', count: 4, tameHappy: true, aquaticGroomed: true },
    ],
    plants: [
      { plantId: 'plant_ovagro_vine', count: 2, wild: false },
    ],
    extraBom: [
      { materialId: 'refined_metal', amountKg: 1200 },
      { materialId: 'wood', amountKg: 600 },
    ],
    ratioAdvice: [
      '叶块兽把泥炭燃烧产生的 CO2 转化为藻类喂帕库，帕库被颚鱼捕食产出铁锈，经铁锈脱氧机输出氧气与可再生铁矿！',
      '块兽家族产出的硬肉经熏炉制成高士气烟熏恐龙肉。',
    ],
    u60Notes: ['熏炉受 U60 烹饪工具 +25% 提速', '帕库与颚鱼配合水生梳理站满效率繁殖'],
  },
  {
    id: 'hybrid_aquatic_flue_coral_o2',
    name: '水生珊瑚礁 · 烟囱珊瑚超级制氧 + 藤壶星/灯喙鱼石灰闭环',
    subtitle: '6 株藤壶星 + 12 只灯喙鱼 + 12 株烟囱珊瑚 (1,800 g/s O₂) · 1:2:2 精准零余料',
    domain: 'hybrid',
    dlcRequired: ['base', 'aquatic'],
    category: '混合养种 · 水生制氧闭环',
    description:
      '水生行星珊瑚礁招牌零电生物制氧闭环：6 株藤壶星消耗 120 kg 壳灰岩产出 120 kg 磷矿，恰好供养 12 只灯喙鱼直产 60 kg 石灰，精准匹配 12 株烟囱珊瑚（单株 150 g/s 氧气！）配潮汐泉盐水实现 1,800 g/s 零电无热制氧！',
    buildings: [
      { buildingId: 'aquatic_grooming_station', count: 1, uptimePercent: 100 },
    ],
    critters: [
      { critterId: 'beakon', dietId: 'phosphorite_beakon', count: 12, tameHappy: true, aquaticGroomed: true },
    ],
    plants: [
      { plantId: 'plant_flue_coral', count: 12, wild: false },
      { plantId: 'plant_starnacle', count: 6, wild: false },
    ],
    defaultGeysers: [
      { geyserId: 'tidal_spring', count: 1, geotunerCount: 0, label: '潮汐泉 (盐水直供珊瑚)' },
    ],
    extraBom: [
      { materialId: 'refined_metal', amountKg: 800 },
      { materialId: 'coquina', amountKg: 400 },
    ],
    ratioAdvice: [
      '黄金比例「1 株藤壶星 : 2 只灯喙鱼 : 2 株烟囱珊瑚」：6 株藤壶星产 120 kg 磷矿 → 12 只灯喙鱼产 60 kg 石灰 → 12 株烟囱珊瑚耗 60 kg 石灰，磷矿与石灰全部精准配平！',
      '12 株烟囱珊瑚另耗 240 kg 盐水，持续输出高达 1,080 kg/周期 纯净氧气（1,800 g/s，轻松养活 18 名复制人）！',
    ],
    u60Notes: ['水生梳理站零耗电（0 W）维持灯喙鱼满驯化高产卵'],
  },
  {
    id: 'farm_aquatic_rubber_plastic',
    name: '水生沙滩+深渊 · 粘胶棕榈橡胶硫化 + 管虫无油塑料工厂',
    subtitle: '12 株粘胶棕榈 (840 kg 胶木) -> 橡胶 · 12 株管虫 (300 kg 塑料)',
    domain: 'farming',
    dlcRequired: ['base', 'aquatic'],
    category: '种植 · 水生橡胶塑料',
    description:
      '水生行星无石油高分子工业产线：沙滩宽液培砖种植粘胶棕榈收获粘胶木材压榨胶乳并硫化为耐高温橡胶；深渊培育管虫消化硫磺与污染浓盐水直接生物合成塑料！',
    buildings: [
      { buildingId: 'plant_pulverizer_latex', count: 1, uptimePercent: 80, supportEnabled: true },
      { buildingId: 'vulcanizer_rubber', count: 1, uptimePercent: 75, supportEnabled: true },
    ],
    plants: [
      { plantId: 'plant_gum_palm', count: 12, wild: false },
      { plantId: 'plant_tublia', count: 12, wild: false },
    ],
    defaultGeysers: [
      { geyserId: 'polluted_brine_vent', count: 1, geotunerCount: 0, label: '污染浓盐泉' },
    ],
    extraBom: [
      { materialId: 'refined_metal', amountKg: 1200 },
      { materialId: 'rubber', amountKg: 400 },
    ],
    ratioAdvice: [
      '12 株粘胶棕榈耗 240 kg 硫产 840 kg/周期 粘胶木材 (70 kg/株)，经粉碎压胶乳 + 硫化器批量输出高耐温橡胶！',
      '12 株管虫耗 360 kg 污染浓盐水 + 240 kg 硫直产 300 kg/周期 塑料 (25 kg/株)，完全无需石油或滑鳞壁虎。',
    ],
    u60Notes: ['植物粉碎机与硫化器均享 U60 工坊工具 +25% 提速'],
  },
  {
    id: 'hybrid_aquatic_kelp_orehull_iron',
    name: '水生藻林 · 塔藻 + 矿甲龟永动再生铁矿 & 寿司台模块',
    subtitle: '10 株塔藻 -> 海苔 -> 8 只矿甲龟修剪铁矿石 + 海苔寿司卷',
    domain: 'hybrid',
    dlcRequired: ['base', 'aquatic'],
    category: '混合养种 · 水生藻林炼铁',
    description:
      '水生藻林永动再生铁矿闭环：种植塔藻消化污染土/污染水产出海量海苔与植物外壳，投喂 8 只矿甲龟通过水生修剪站源源不断收割可再生铁矿石，余量海苔直供寿司台！',
    buildings: [
      { buildingId: 'aquatic_grooming_station', count: 1, uptimePercent: 100 },
      { buildingId: 'aquatic_shearing_station', count: 1, uptimePercent: 80 },
      { buildingId: 'sushi_bar', count: 1, uptimePercent: 35, supportEnabled: true },
    ],
    critters: [
      { critterId: 'orehull', dietId: 'nori_orehull', count: 8, tameHappy: true, aquaticGroomed: true },
    ],
    plants: [
      { plantId: 'plant_aquatic_kelp', count: 10, wild: false },
    ],
    extraBom: [
      { materialId: 'refined_metal', amountKg: 1000 },
      { materialId: 'plywood', amountKg: 400 },
    ],
    ratioAdvice: [
      '10 株塔藻每周期产出 200 kg 海苔 + 100 kg 植物外壳，充足喂饱 8 只矿甲龟并余出大量海苔做高士气寿司卷。',
      '8 只矿甲龟经水生修剪站每周期稳定收割 320 kg 可再生铁矿石，同时排泄污染泥可经泥浆分离器回收水分！',
    ],
    u60Notes: ['寿司台受 U60 烹饪工具 +25% 提速', '塔藻副产植物外壳可供胶合板压机'],
  },
];
