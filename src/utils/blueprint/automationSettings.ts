import type { BlueprintBuildingDef, BlueprintOverlay } from '../../types/blueprint';

export type AutomationControlKind =
  | 'threshold'
  | 'valve'
  | 'meter'
  | 'timer'
  | 'delay'
  | 'element'
  | 'switch'
  | 'battery';

export interface AutomationControlSpec {
  id: string;
  kind: AutomationControlKind;
  title: string;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  defaultValue?: number;
  defaultOp?: '<' | '>';
  presets?: number[];
  elementMedium?: 'liquid' | 'gas' | 'solid';
  quickElements?: string[];
  delayPrefix?: string;
  /** Overlays where the setpoint pill should render on top of this building */
  visibleOverlays: BlueprintOverlay[];
}

export interface ParsedAutomationSetting {
  // threshold / valve / meter / delay
  op?: '<' | '>';
  value?: number;
  // timer
  greenDuration?: number;
  redDuration?: number;
  timerUnit?: 's' | 'c';
  // element
  elementName?: string;
  // switch
  switchOn?: boolean;
  // battery
  lowPct?: number;
  highPct?: number;
}

const CONTROL_SPECS: Record<string, AutomationControlSpec> = {
  // Threshold sensors
  thermo_sensor: {
    id: 'thermo_sensor',
    kind: 'threshold',
    title: '温度阈值设置',
    unit: '°C',
    min: -273,
    max: 2000,
    step: 1,
    defaultValue: 25,
    defaultOp: '<',
    presets: [20, 25, 42, 125, 195],
    visibleOverlays: ['all', 'automation'],
  },
  liquid_pipe_temp_sensor: {
    id: 'liquid_pipe_temp_sensor',
    kind: 'threshold',
    title: '管道液温阈值',
    unit: '°C',
    min: -273,
    max: 2000,
    step: 1,
    defaultValue: 20,
    defaultOp: '>',
    presets: [-10, 14, 20, 25, 40],
    visibleOverlays: ['all', 'liquid', 'automation'],
  },
  conveyor_temp_sensor: {
    id: 'conveyor_temp_sensor',
    kind: 'threshold',
    title: '轨道温度阈值',
    unit: '°C',
    min: -273,
    max: 2000,
    step: 1,
    defaultValue: 25,
    defaultOp: '<',
    presets: [25, 125, 150],
    visibleOverlays: ['all', 'conveyor', 'automation'],
  },
  atmo_sensor: {
    id: 'atmo_sensor',
    kind: 'threshold',
    title: '气压阈值设置',
    unit: 'g',
    min: 0,
    max: 20000,
    step: 50,
    defaultValue: 500,
    defaultOp: '>',
    presets: [250, 450, 500, 1000, 2000],
    visibleOverlays: ['all', 'gas', 'automation'],
  },
  hydro_sensor: {
    id: 'hydro_sensor',
    kind: 'threshold',
    title: '液压阈值设置',
    unit: 'kg',
    min: 0,
    max: 20000,
    step: 10,
    defaultValue: 500,
    defaultOp: '>',
    presets: [50, 100, 200, 500, 1000],
    visibleOverlays: ['all', 'liquid', 'automation'],
  },
  critter_sensor: {
    id: 'critter_sensor',
    kind: 'threshold',
    title: '小动物数量阈值',
    unit: '只',
    min: 0,
    max: 50,
    step: 1,
    defaultValue: 4,
    defaultOp: '<',
    presets: [1, 3, 4, 5, 8],
    visibleOverlays: ['all', 'automation', 'room'],
  },
  floor_switch: {
    id: 'floor_switch',
    kind: 'threshold',
    title: '重量板触发阈值',
    unit: 'kg',
    min: 0,
    max: 2000,
    step: 1,
    defaultValue: 1,
    defaultOp: '>',
    presets: [1, 10, 25, 100, 500],
    visibleOverlays: ['all', 'automation'],
  },

  // Flow Valves (节流器 / 阀门)
  liquid_valve: {
    id: 'liquid_valve',
    kind: 'valve',
    title: '液体节流阀流量',
    unit: 'g/s',
    min: 0,
    max: 10000,
    step: 1,
    defaultValue: 1000,
    presets: [1, 100, 1000, 5000, 10000],
    visibleOverlays: ['all', 'liquid'],
  },
  gas_valve: {
    id: 'gas_valve',
    kind: 'valve',
    title: '气体节流阀流量',
    unit: 'g/s',
    min: 0,
    max: 1000,
    step: 0.1,
    defaultValue: 1,
    presets: [0.1, 1, 10, 100, 500],
    visibleOverlays: ['all', 'gas'],
  },

  // Meter Valves (计量阀)
  liquid_limit_valve: {
    id: 'liquid_limit_valve',
    kind: 'meter',
    title: '液体计量阀限量',
    unit: 'kg',
    min: 0,
    max: 500,
    step: 1,
    defaultValue: 100,
    presets: [10, 50, 100, 300, 500],
    visibleOverlays: ['all', 'liquid', 'automation'],
  },
  gas_limit_valve: {
    id: 'gas_limit_valve',
    kind: 'meter',
    title: '气体计量阀限量',
    unit: 'kg',
    min: 0,
    max: 500,
    step: 1,
    defaultValue: 10,
    presets: [1, 5, 10, 50, 100],
    visibleOverlays: ['all', 'gas', 'automation'],
  },
  solid_limit_valve: {
    id: 'solid_limit_valve',
    kind: 'meter',
    title: '轨道计量阀限量',
    unit: '单位',
    min: 0,
    max: 500,
    step: 1,
    defaultValue: 1,
    presets: [1, 5, 10, 20, 100],
    visibleOverlays: ['all', 'conveyor', 'automation'],
  },

  // Timer Sensor
  timer_sensor: {
    id: 'timer_sensor',
    kind: 'timer',
    title: '时间传感器周期',
    visibleOverlays: ['all', 'automation'],
  },

  // Delay Gates
  buffer_gate: {
    id: 'buffer_gate',
    kind: 'delay',
    title: '缓冲门持续时间',
    unit: 's',
    min: 0.1,
    max: 200,
    step: 0.5,
    defaultValue: 5,
    presets: [1, 2, 5, 10, 30],
    delayPrefix: '缓冲',
    visibleOverlays: ['all', 'automation'],
  },
  filter_gate: {
    id: 'filter_gate',
    kind: 'delay',
    title: '过滤门延迟时间',
    unit: 's',
    min: 0.1,
    max: 200,
    step: 0.5,
    defaultValue: 5,
    presets: [1, 3, 5, 15, 50],
    delayPrefix: '过滤',
    visibleOverlays: ['all', 'automation'],
  },

  // Element Sensors & Filters
  liquid_pipe_element_sensor: {
    id: 'liquid_pipe_element_sensor',
    kind: 'element',
    title: '管道检测液体',
    elementMedium: 'liquid',
    quickElements: ['水', '污染水', '盐水', '咸乳', '原油', '石油', '超级冷却剂'],
    visibleOverlays: ['all', 'liquid', 'automation'],
  },
  gas_pipe_element_sensor: {
    id: 'gas_pipe_element_sensor',
    kind: 'element',
    title: '管道检测气体',
    elementMedium: 'gas',
    quickElements: ['氧气', '氢气', '天然气', '二氧化碳', '氯气', '高硫天然气', '蒸汽'],
    visibleOverlays: ['all', 'gas', 'automation'],
  },
  liquid_filter: {
    id: 'liquid_filter',
    kind: 'element',
    title: '液体筛选目标',
    elementMedium: 'liquid',
    quickElements: ['水', '污染水', '盐水', '原油', '石油', '酸水'],
    visibleOverlays: ['all', 'liquid'],
  },
  gas_filter: {
    id: 'gas_filter',
    kind: 'element',
    title: '气体筛选目标',
    elementMedium: 'gas',
    quickElements: ['氧气', '氢气', '天然气', '二氧化碳', '氯气', '高硫天然气'],
    visibleOverlays: ['all', 'gas'],
  },
  solid_filter: {
    id: 'solid_filter',
    kind: 'element',
    title: '固体筛选目标',
    elementMedium: 'solid',
    quickElements: ['煤炭', '泥土', '精炼碳', '小动物蛋', '肉', '磷矿'],
    visibleOverlays: ['all', 'conveyor'],
  },

  // Logic Switch
  logic_switch: {
    id: 'logic_switch',
    kind: 'switch',
    title: '信号开关状态',
    visibleOverlays: ['all', 'automation'],
  },

  // Smart Battery
  smart_battery: {
    id: 'smart_battery',
    kind: 'battery',
    title: '智能电池充放电阈值',
    min: 0,
    max: 100,
    step: 5,
    visibleOverlays: ['all', 'power', 'automation'],
  },
};

export function getAutomationControlSpec(defId: string): AutomationControlSpec | null {
  return CONTROL_SPECS[defId] || null;
}

export function shouldShowSetpointPillInOverlay(
  def: BlueprintBuildingDef,
  overlay: BlueprintOverlay,
): boolean {
  const spec = CONTROL_SPECS[def.id];
  if (spec) {
    return spec.visibleOverlays.includes(overlay);
  }
  return (
    overlay === 'all' ||
    overlay === 'automation' ||
    overlay === 'liquid' ||
    overlay === 'gas' ||
    overlay === 'conveyor'
  );
}

function formatValveRate(gramsPerSec: number): string {
  const g = Math.max(0, Math.round(gramsPerSec * 10) / 10);
  if (g >= 1000 && g % 100 === 0) {
    const kg = g / 1000;
    return `${Number(kg.toFixed(1))}kg/s`;
  }
  return `${g}g/s`;
}

function extractElementNameFromNote(text: string): string | null {
  // 1. Prioritize explicitly quoted element names like 选「咸乳」 or "氢气"
  const quotedMatch = text.match(/[「『"“]([\u4e00-\u9fa5A-Za-z0-9]{1,8})[」』"”]/);
  if (quotedMatch) {
    return quotedMatch[1];
  }
  // 2. Structured prefixes (intentionally excludes bare "过滤" so "过滤门" is never misread)
  const prefixMatch = text.match(
    /(?:检测|筛选|勾选|选择|选取|选中|选|勾|设[置为]?)[：:\s「]*([\u4e00-\u9fa5A-Za-z0-9]{1,8})/,
  );
  if (prefixMatch) {
    return prefixMatch[1];
  }
  // 3. Short bare element name
  if (text.length > 0 && text.length <= 8 && !/[<>]/.test(text)) {
    return text;
  }
  return null;
}

function parseSwitchStateFromNote(text: string): boolean | null {
  // Strip noun "开关" so phrases like "控制维护门开关" are not misread as "开"
  const cleaned = text.replace(/开关/g, '');
  const hasRed = /红|关闭|关|OFF/i.test(cleaned);
  const hasGreen = /绿|开启|开|ON/i.test(cleaned);
  if (hasRed && !hasGreen) return false;
  if (hasGreen && !hasRed) return true;
  // Handle explicit parentheses like "信号：红(关)" / "信号：绿(开)"
  if (/信号[：:\s]*红/.test(cleaned)) return false;
  if (/信号[：:\s]*绿/.test(cleaned)) return true;
  return null;
}

/**
 * Parse an existing building note into structured control values so presets and
 * manual edits stay seamlessly synchronized with the Inspector inputs.
 */
export function parseAutomationSetting(
  defId: string,
  note?: string,
): ParsedAutomationSetting {
  const spec = CONTROL_SPECS[defId];
  const text = (note || '').trim();
  if (!spec) return {};

  if (spec.kind === 'threshold') {
    const symMatch = text.match(/([<>]=?|≤|≥)\s*(-?\d+(?:\.\d+)?)\s*(kg|千克|g|克)?/i);
    const cnMatch = text.match(
      /(低于|小于|高于|大于|不超过|不低于|超过|达到)\s*(-?\d+(?:\.\d+)?)\s*(kg|千克|g|克)?/i,
    );
    const symIdx = symMatch?.index ?? Number.POSITIVE_INFINITY;
    const cnIdx = cnMatch?.index ?? Number.POSITIVE_INFINITY;

    const convertUnit = (rawVal: number, rawUnit?: string): number => {
      const u = (rawUnit || '').toLowerCase();
      if (spec.unit === 'g' && (u === 'kg' || u === '千克')) return Math.round(rawVal * 1000 * 10) / 10;
      if (spec.unit === 'kg' && (u === 'g' || u === '克')) return Math.round((rawVal / 1000) * 1000) / 1000;
      return rawVal;
    };

    if (symMatch && symIdx <= cnIdx) {
      const op: '<' | '>' = symMatch[1].startsWith('<') || symMatch[1] === '≤' ? '<' : '>';
      return { op, value: convertUnit(Number(symMatch[2]), symMatch[3]) };
    }
    if (cnMatch) {
      const v = cnMatch[1];
      const op: '<' | '>' = v === '低于' || v === '小于' || v === '不超过' ? '<' : '>';
      return { op, value: convertUnit(Number(cnMatch[2]), cnMatch[3]) };
    }
    return { op: spec.defaultOp ?? '<', value: spec.defaultValue ?? 0 };
  }

  if (spec.kind === 'valve') {
    const kgMatch = text.match(/(\d+(?:\.\d+)?)\s*(kg|千克)(?:\s*\/\s*s|\/秒)?/i);
    if (kgMatch) {
      return { value: Math.round(Number(kgMatch[1]) * 1000) };
    }
    const gMatch = text.match(/(\d+(?:\.\d+)?)\s*(g|克)(?:\s*\/\s*s|\/秒)?/i);
    if (gMatch) {
      return { value: Number(gMatch[1]) };
    }
    return { value: spec.defaultValue ?? 1 };
  }

  if (spec.kind === 'meter') {
    const mMatch = text.match(/(\d+(?:\.\d+)?)\s*(kg|千克|单位|g|克)?/i);
    if (mMatch) {
      const rawVal = Number(mMatch[1]);
      const u = (mMatch[2] || '').toLowerCase();
      if (spec.unit === 'kg' && (u === 'g' || u === '克')) {
        return { value: Math.round((rawVal / 1000) * 1000) / 1000 };
      }
      return { value: rawVal };
    }
    return { value: spec.defaultValue ?? 1 };
  }

  if (spec.kind === 'timer') {
    const timerPair = text.match(
      /绿[色]?\s*(\d+(?:\.\d+)?)\s*(秒|s|周期|c)?\s*[/／、,，\s]+\s*红[色]?\s*(\d+(?:\.\d+)?)\s*(秒|s|周期|c)?/i,
    );
    if (timerPair) {
      const rawUnit = timerPair[2] || timerPair[4] || (/周期/.test(text) ? '周期' : 's');
      const timerUnit: 's' | 'c' =
        rawUnit === '周期' || rawUnit.toLowerCase() === 'c' ? 'c' : 's';
      return {
        greenDuration: Number(timerPair[1]),
        redDuration: Number(timerPair[3]),
        timerUnit,
      };
    }
    return { greenDuration: 5, redDuration: 5, timerUnit: 's' };
  }

  if (spec.kind === 'delay') {
    const durMatch = text.match(/(\d+(?:\.\d+)?)\s*(秒|s)/i);
    if (durMatch) {
      return { value: Number(durMatch[1]) };
    }
    return { value: spec.defaultValue ?? 5 };
  }

  if (spec.kind === 'element') {
    const found = extractElementNameFromNote(text);
    return { elementName: found || '' };
  }

  if (spec.kind === 'switch') {
    const state = parseSwitchStateFromNote(text);
    return { switchOn: state ?? true };
  }

  if (spec.kind === 'battery') {
    const rangeMatch = text.match(/(\d{1,3})\s*%?\s*[~～\-—/／]\s*(\d{1,3})\s*%?/);
    if (rangeMatch) {
      const a = Math.max(0, Math.min(100, Number(rangeMatch[1])));
      const b = Math.max(0, Math.min(100, Number(rangeMatch[2])));
      return { lowPct: Math.min(a, b), highPct: Math.max(a, b) };
    }
    const lowMatch = text.match(/低[于阈值]*\s*(\d{1,3})\s*%?/);
    const highMatch = text.match(/高[于阈值]*\s*(\d{1,3})\s*%?/);
    if (lowMatch || highMatch) {
      const lowPct = lowMatch ? Math.max(0, Math.min(100, Number(lowMatch[1]))) : 30;
      const highPct = highMatch ? Math.max(0, Math.min(100, Number(highMatch[1]))) : 90;
      return { lowPct: Math.min(lowPct, highPct), highPct: Math.max(lowPct, highPct) };
    }
    return { lowPct: 30, highPct: 90 };
  }

  return {};
}

/**
 * Format structured control values into a clean human-readable canonical `inst.note` string.
 */
export function formatAutomationSettingNote(
  defId: string,
  state: ParsedAutomationSetting,
): string {
  const spec = CONTROL_SPECS[defId];
  if (!spec) return '';

  if (spec.kind === 'threshold') {
    const op = state.op === '>' ? '高于' : '低于';
    const val = Number.isFinite(state.value) ? state.value! : spec.defaultValue ?? 0;
    return `${op} ${val}${spec.unit || ''}`;
  }

  if (spec.kind === 'valve') {
    const val = Number.isFinite(state.value) ? Math.max(0, state.value!) : spec.defaultValue ?? 1;
    return `限流 ${formatValveRate(val)}`;
  }

  if (spec.kind === 'meter') {
    const val = Number.isFinite(state.value) ? Math.max(0, state.value!) : spec.defaultValue ?? 1;
    return `计量 ${val}${spec.unit || ''}`;
  }

  if (spec.kind === 'timer') {
    const g = Number.isFinite(state.greenDuration) ? Math.max(0.01, state.greenDuration!) : 5;
    const r = Number.isFinite(state.redDuration) ? Math.max(0.01, state.redDuration!) : 5;
    const unit = state.timerUnit === 'c' ? '周期' : 's';
    return unit === '周期' ? `绿${g}周期/红${r}周期` : `绿${g}s/红${r}s`;
  }

  if (spec.kind === 'delay') {
    const val = Number.isFinite(state.value) ? Math.max(0.1, state.value!) : spec.defaultValue ?? 5;
    return `${spec.delayPrefix || '延迟'} ${val}s`;
  }

  if (spec.kind === 'element') {
    const el = (state.elementName || '').trim();
    if (!el) return '';
    const prefix = defId.includes('filter') ? '筛选' : '检测';
    return `${prefix}：${el}`;
  }

  if (spec.kind === 'switch') {
    return state.switchOn === false ? '信号：红(关)' : '信号：绿(开)';
  }

  if (spec.kind === 'battery') {
    const low = Math.max(0, Math.min(100, Math.round(state.lowPct ?? 30)));
    const high = Math.max(low, Math.min(100, Math.round(state.highPct ?? 90)));
    return `低${low}%/高${high}%`;
  }

  return '';
}

/**
 * Format structured control values while preserving any trailing parenthetical
 * explanation (e.g. "（清水防冻）") from an existing preset note.
 */
export function mergeAutomationSettingWithNote(
  defId: string,
  state: ParsedAutomationSetting,
  existingNote?: string,
): string {
  const core = formatAutomationSettingNote(defId, state);
  if (!core) return '';
  const trimmed = (existingNote || '').trim();
  const suffixMatch = trimmed.match(/(（[^（）]+）)\s*$/);
  if (suffixMatch) {
    return `${core}${suffixMatch[1]}`;
  }
  return core;
}

/**
 * Extract a concise on-canvas parameter badge (e.g. "<4只", ">25°C", "1g/s",
 * "300kg", "绿3s/红12s", "5s", "氢气", "30~90%", "绿·开") from a building's note.
 */
export function extractAutomationSetpointTag(
  def: BlueprintBuildingDef,
  note?: string,
): string | null {
  if (!note) return null;
  const text = note.trim();
  if (!text) return null;

  // 0. Flow valves / 节流器 ("限流 1g/s", "500g/s", "2.5kg/s")
  if (def.id === 'liquid_valve' || def.id === 'gas_valve') {
    const kgMatch = text.match(/(\d+(?:\.\d+)?)\s*(kg|千克)(?:\s*\/\s*s|\/秒)?/i);
    if (kgMatch) {
      return `${kgMatch[1]}kg/s`;
    }
    const gMatch = text.match(/(\d+(?:\.\d+)?)\s*(g|克)(?:\s*\/\s*s|\/秒)?/i);
    if (gMatch) {
      return formatValveRate(Number(gMatch[1]));
    }
  }

  // 0a. Meter valves / 计量阀 ("计量 300kg", "设 1 单位浓缩铀")
  if (
    def.id === 'liquid_limit_valve' ||
    def.id === 'gas_limit_valve' ||
    def.id === 'solid_limit_valve'
  ) {
    const mMatch = text.match(/(\d+(?:\.\d+)?)\s*(kg|千克|单位|g|克)?/i);
    if (mMatch) {
      const val = mMatch[1];
      let unit = mMatch[2] || (def.id === 'solid_limit_valve' ? '单位' : 'kg');
      if (unit === '千克') unit = 'kg';
      else if (unit === '克') unit = 'g';
      return `${val}${unit}`;
    }
  }

  // 0b. Smart battery ("低30%/高90%", "30%~90%")
  if (def.id === 'smart_battery') {
    const parsed = parseAutomationSetting('smart_battery', text);
    if (
      parsed.lowPct !== undefined &&
      parsed.highPct !== undefined &&
      /(\d{1,3})\s*%/.test(text)
    ) {
      return `${parsed.lowPct}~${parsed.highPct}%`;
    }
  }

  // 0c. Logic switch ("信号：绿(开)" / "信号：红(关)")
  if (def.id === 'logic_switch') {
    const state = parseSwitchStateFromNote(text);
    if (state === false) return '红·关';
    if (state === true) return '绿·开';
    return null;
  }

  // 1. Timer Sensor green/red intervals (seconds or cycles)
  const timerPair = text.match(
    /绿[色]?\s*(\d+(?:\.\d+)?)\s*(秒|s|周期|c)?\s*[/／、,，\s]+\s*红[色]?\s*(\d+(?:\.\d+)?)\s*(秒|s|周期|c)?/i,
  );
  if (timerPair) {
    const gVal = timerPair[1];
    const rVal = timerPair[3];
    const rawUnit = timerPair[2] || timerPair[4] || (/周期/.test(text) ? '周期' : '秒');
    const unit = rawUnit === '周期' || rawUnit.toLowerCase() === 'c' ? '周期' : 's';
    return unit === '周期' ? `${gVal}/${rVal}周` : `绿${gVal}s/红${rVal}s`;
  }

  // 2 & 3. Threshold match: prefer whichever appears earliest in note (so primary Chinese
  // thresholds like "低于 42°C（改液冷机 >25°C）" win over parenthetical symbolic alternatives)
  const symMatch = text.match(/([<>]=?|≤|≥)\s*(-?\d+(?:\.\d+)?)\s*(°C|℃|kg|千克|K|g|克|W|%|只|格|秒|s|周期)?/i);
  const cnMatch = text.match(
    /(低于|小于|高于|大于|不超过|不低于|超过|达到)\s*(-?\d+(?:\.\d+)?)\s*(°C|℃|度|kg|千克|K|g|克|W|%|只|个|格|秒|s)?/i,
  );
  const symIdx = symMatch?.index ?? Number.POSITIVE_INFINITY;
  const cnIdx = cnMatch?.index ?? Number.POSITIVE_INFINITY;

  if (symMatch && symIdx <= cnIdx) {
    const op = symMatch[1].replace('≤', '<=').replace('≥', '>=');
    const num = symMatch[2];
    let unit = symMatch[3] || '';
    if (unit === '℃') unit = '°C';
    else if (unit === '千克') unit = 'kg';
    else if (unit === '克') unit = 'g';
    else if (unit === '秒') unit = 's';
    if (!unit && def.id === 'critter_sensor') unit = '只';
    return `${op}${num}${unit}`;
  }

  if (cnMatch) {
    const verb = cnMatch[1];
    const op =
      verb === '低于' || verb === '小于'
        ? '<'
        : verb === '不超过'
          ? '≤'
          : verb === '不低于' || verb === '达到'
            ? '≥'
            : '>';
    const num = cnMatch[2];
    let unit = cnMatch[3] || '';
    if (unit === '℃' || unit === '度') unit = '°C';
    else if (unit === '千克') unit = 'kg';
    else if (unit === '克') unit = 'g';
    else if (unit === '秒') unit = 's';
    else if (unit === '个') unit = '只';
    if (!unit && def.id === 'critter_sensor') unit = '只';
    return `${op}${num}${unit}`;
  }

  // 4. Buffer / Filter gate delay duration ("缓冲 5 秒", "过滤 3s", "70秒")
  if (def.id === 'buffer_gate' || def.id === 'filter_gate') {
    const durMatch = text.match(/(\d+(?:\.\d+)?)\s*(秒|s)/i);
    if (durMatch) {
      return `${durMatch[1]}s`;
    }
  }

  // 5. Pipe element sensor & filter element name (e.g. "检测：咸乳", "选「咸乳」", "筛选：氢气")
  if (
    def.id.includes('element_sensor') ||
    def.id === 'liquid_filter' ||
    def.id === 'gas_filter' ||
    def.id === 'solid_filter'
  ) {
    const elem = extractElementNameFromNote(text);
    if (elem) {
      return elem.slice(0, 6);
    }
  }

  return null;
}
