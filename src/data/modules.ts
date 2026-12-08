import { ProductionModuleTemplate } from '../types/oni';
import { SHARED_CATALOG } from './sharedCatalog';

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

export const PRODUCTION_MODULES: ProductionModuleTemplate[] = SHARED_CATALOG.productionModules;
