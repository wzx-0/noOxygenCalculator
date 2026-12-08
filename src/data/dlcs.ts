import { DlcInfo, SupportToolInfo } from '../types/oni';
import { SHARED_CATALOG } from './sharedCatalog';

export const DLC_LIST: DlcInfo[] = SHARED_CATALOG.dlcs;

export const SUPPORT_TOOLS: Record<string, SupportToolInfo> = SHARED_CATALOG.supportTools;
