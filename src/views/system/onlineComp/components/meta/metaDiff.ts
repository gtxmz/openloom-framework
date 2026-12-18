/**
 * 在线组件元数据差异比对
 * <p>对比两份 meta JSON，按固定分组输出「新增 / 删除 / 修改」三类行，供版本对比弹窗渲染。
 * 比对口径：</p>
 * <ul>
 *   <li>分组固定：平台与容器、默认 Schema、属性、样式、事件、方法、插槽，未知键归入「其他」；</li>
 *   <li>配置数组（属性/样式/事件/方法/插槽）按标识字段配对，逐项、逐字段给出差异；</li>
 *   <li>数组只比较集合，顺序变化不计差异；配对不上时整体作为一行修改；</li>
 *   <li>元数据非法 JSON 时按空对象处理，不抛错。</li>
 * </ul>
 */

export type MetaDiffStatus = "added" | "removed" | "modified";

/** 单条差异 */
export interface MetaDiffEntry {
  /** 组内唯一键 */
  key: string;
  /** 展示路径（如「属性配置[name] · defaultValue」） */
  label: string;
  status: MetaDiffStatus;
  oldValue?: unknown;
  newValue?: unknown;
}

/** 差异分组 */
export interface MetaDiffGroup {
  key: string;
  title: string;
  entries: MetaDiffEntry[];
}

/** 比对结果 */
export interface MetaDiffResult {
  groups: MetaDiffGroup[];
  added: number;
  removed: number;
  modified: number;
  total: number;
}

/** 顶层键中文名 */
const KEY_LABELS: Record<string, string> = {
  platform: "适用平台",
  respondsTo: "运行时状态响应",
  isContainer: "是否为容器",
  ownedTable: "明细容器（ownedTable）",
  defaultSchema: "默认 Schema",
  propConfigs: "属性配置",
  styleConfigs: "样式配置",
  eventConfigs: "事件配置",
  methods: "暴露方法",
  slots: "插槽"
};

/** 字段中文名（未列出的直接用原键名） */
const FIELD_LABELS: Record<string, string> = {
  name: "名称",
  label: "显示名",
  type: "类型",
  defaultValue: "默认值",
  placeholder: "占位文本",
  description: "说明",
  options: "选项",
  params: "参数",
  platform: "适用平台",
  tips: "提示",
  key: "插槽键",
  default: "默认插槽",
  returns: "返回值",
  optional: "可选",
  props: "属性",
  children: "子组件",
  columns: "列定义"
};

/** 标识字段优先级（配置数组按此配对） */
const IDENTITY_KEYS = ["name", "key", "field", "value"];

interface GroupDef {
  key: string;
  title: string;
  keys: string[];
  /** 数组标识字段；缺省时整体做值比较 */
  identity?: string;
}

const GROUP_DEFS: GroupDef[] = [
  { key: "basic", title: "平台与容器", keys: ["platform", "respondsTo", "isContainer", "ownedTable"] },
  { key: "defaultSchema", title: "默认 Schema", keys: ["defaultSchema"] },
  { key: "propConfigs", title: "属性配置", keys: ["propConfigs"], identity: "name" },
  { key: "styleConfigs", title: "样式配置", keys: ["styleConfigs"], identity: "name" },
  { key: "eventConfigs", title: "事件配置", keys: ["eventConfigs"], identity: "name" },
  { key: "methods", title: "暴露方法", keys: ["methods"], identity: "name" },
  { key: "slots", title: "插槽", keys: ["slots"], identity: "key" }
];

type PlainObject = Record<string, unknown>;

function isPlainObject(value: unknown): value is PlainObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 解析元数据 JSON；非法内容按空对象处理 */
function parseMeta(meta: string | undefined | null): PlainObject {
  if (!meta) return {};
  try {
    const parsed = JSON.parse(meta);
    return isPlainObject(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/** 数组归一化排序键：数组顺序不计差异 */
function canonical(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonical).sort().join(",")}]`;
  }
  if (isPlainObject(value)) {
    return `{${Object.keys(value)
      .sort()
      .map(key => `${JSON.stringify(key)}:${canonical(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

function isSameValue(oldValue: unknown, newValue: unknown): boolean {
  return canonical(oldValue) === canonical(newValue);
}

function fieldLabel(key: string): string {
  return FIELD_LABELS[key] ?? key;
}

/** 取数组标识字段（优先显式配置，其次按候选键探测） */
function resolveIdentity(items: unknown[], preferred?: string): string | undefined {
  if (preferred) return preferred;
  const objects = items.filter(isPlainObject);
  if (objects.length !== items.length) return undefined;
  return IDENTITY_KEYS.find(key => objects.every(item => item[key] !== undefined));
}

function identityValue(item: unknown, identity: string): string | undefined {
  if (!isPlainObject(item)) return undefined;
  const value = item[identity];
  return value === undefined || value === null ? undefined : String(value);
}

function displayValue(item: unknown, identity: string): string {
  const id = identityValue(item, identity);
  if (id) return id;
  if (isPlainObject(item)) {
    const label = item.label ?? item.name ?? item.key;
    if (label !== undefined && label !== null) return String(label);
  }
  return canonical(item);
}

/**
 * 单侧缺失时的差异输出
 * <p>数组若能按标识字段识别，逐项展开（避免整个参数/选项数组挤成一行）；否则整体作为一行。</p>
 */
function pushOneSided(label: string, value: unknown, status: "added" | "removed", out: MetaDiffEntry[]): void {
  if (Array.isArray(value)) {
    const identity = resolveIdentity(value);
    if (identity) {
      const items = new Map<string, unknown>();
      for (const item of value) {
        const id = identityValue(item, identity);
        if (id === undefined) {
          items.clear();
          break;
        }
        items.set(id, item);
      }
      if (items.size === value.length) {
        for (const [id, item] of items) {
          const itemLabel = `${label}[${id}]`;
          out.push(
            status === "added"
              ? { key: itemLabel, label: itemLabel, status, newValue: item }
              : { key: itemLabel, label: itemLabel, status, oldValue: item }
          );
        }
        return;
      }
    }
  }
  out.push(
    status === "added"
      ? { key: label, label, status, newValue: value }
      : { key: label, label, status, oldValue: value }
  );
}

/**
 * 递归比对两个值，把叶子级差异写入 out
 *
 * @param label 展示路径
 * @param oldValue 旧值（hasOld=false 表示旧侧不存在）
 * @param newValue 新值（hasNew=false 表示新侧不存在）
 * @param out 差异收集器
 */
function diffValue(
  label: string,
  oldValue: unknown,
  newValue: unknown,
  hasOld: boolean,
  hasNew: boolean,
  out: MetaDiffEntry[]
): void {
  if (!hasOld) {
    pushOneSided(label, newValue, "added", out);
    return;
  }
  if (!hasNew) {
    pushOneSided(label, oldValue, "removed", out);
    return;
  }
  if (isPlainObject(oldValue) && isPlainObject(newValue)) {
    diffObject(label, oldValue, newValue, out);
    return;
  }
  if (Array.isArray(oldValue) && Array.isArray(newValue)) {
    diffArray(label, oldValue, newValue, out);
    return;
  }
  if (!isSameValue(oldValue, newValue)) {
    out.push({ key: label, label, status: "modified", oldValue, newValue });
  }
}

/** 逐键比对普通对象 */
function diffObject(label: string, oldObj: PlainObject, newObj: PlainObject, out: MetaDiffEntry[]): void {
  const keys = [...Object.keys(newObj), ...Object.keys(oldObj).filter(key => !(key in newObj))];
  for (const key of keys) {
    diffValue(
      `${label} · ${fieldLabel(key)}`,
      oldObj[key],
      newObj[key],
      key in oldObj,
      key in newObj,
      out
    );
  }
}

/** 比对数组：有标识字段则逐项配对，否则整体按集合比较 */
function diffArray(label: string, oldArr: unknown[], newArr: unknown[], out: MetaDiffEntry[]): void {
  const identity = resolveIdentity([...oldArr, ...newArr]);
  if (!identity) {
    if (!isSameValue(oldArr, newArr)) {
      out.push({ key: label, label, status: "modified", oldValue: oldArr, newValue: newArr });
    }
    return;
  }
  const oldMap = new Map<string, unknown>();
  for (const item of oldArr) {
    const id = identityValue(item, identity);
    if (id !== undefined) oldMap.set(id, item);
  }
  const newMap = new Map<string, unknown>();
  for (const item of newArr) {
    const id = identityValue(item, identity);
    if (id !== undefined) newMap.set(id, item);
  }
  const ids = [...newMap.keys(), ...[...oldMap.keys()].filter(id => !newMap.has(id))];
  for (const id of ids) {
    const itemLabel = `${label}[${displayValue(newMap.get(id) ?? oldMap.get(id), identity)}]`;
    diffValue(itemLabel, oldMap.get(id), newMap.get(id), oldMap.has(id), newMap.has(id), out);
  }
  // 无可识别标识的条目（脏数据）按整体差异兜底
  const unmatchedOld = oldArr.filter(item => identityValue(item, identity) === undefined);
  const unmatchedNew = newArr.filter(item => identityValue(item, identity) === undefined);
  if (unmatchedOld.length || unmatchedNew.length) {
    if (!isSameValue(unmatchedOld, unmatchedNew)) {
      out.push({
        key: `${label}#unmatched`,
        label: `${label}（无可识别标识的条目）`,
        status: "modified",
        oldValue: unmatchedOld,
        newValue: unmatchedNew
      });
    }
  }
}

/**
 * 对比两份元数据 JSON
 *
 * @param oldMeta 旧元数据（版本 A）
 * @param newMeta 新元数据（版本 B）
 * @returns 分组差异与统计
 */
export function diffOnlineMeta(oldMeta: string | undefined | null, newMeta: string | undefined | null): MetaDiffResult {
  const oldObj = parseMeta(oldMeta);
  const newObj = parseMeta(newMeta);
  const groups: MetaDiffGroup[] = [];
  const used = new Set<string>();

  for (const def of GROUP_DEFS) {
    const entries: MetaDiffEntry[] = [];
    for (const key of def.keys) {
      used.add(key);
      const hasOld = key in oldObj;
      const hasNew = key in newObj;
      if (!hasOld && !hasNew) continue;
      const keyLabel = KEY_LABELS[key] ?? key;
      if (def.identity && Array.isArray(oldObj[key]) && Array.isArray(newObj[key])) {
        diffArray(keyLabel, oldObj[key] as unknown[], newObj[key] as unknown[], entries);
      } else {
        diffValue(keyLabel, oldObj[key], newObj[key], hasOld, hasNew, entries);
      }
    }
    if (entries.length) {
      groups.push({ key: def.key, title: def.title, entries });
    }
  }

  const otherEntries: MetaDiffEntry[] = [];
  for (const key of [...new Set([...Object.keys(newObj), ...Object.keys(oldObj)])]) {
    if (used.has(key)) continue;
    diffValue(
      KEY_LABELS[key] ?? key,
      oldObj[key],
      newObj[key],
      key in oldObj,
      key in newObj,
      otherEntries
    );
  }
  if (otherEntries.length) {
    groups.push({ key: "other", title: "其他", entries: otherEntries });
  }

  const count = (status: MetaDiffStatus) =>
    groups.reduce((sum, group) => sum + group.entries.filter(entry => entry.status === status).length, 0);

  const added = count("added");
  const removed = count("removed");
  const modified = count("modified");

  return { groups, added, removed, modified, total: added + removed + modified };
}

/** 判断两份元数据是否存在差异 */
export function hasOnlineMetaDiff(oldMeta: string | undefined | null, newMeta: string | undefined | null): boolean {
  return diffOnlineMeta(oldMeta, newMeta).total > 0;
}
