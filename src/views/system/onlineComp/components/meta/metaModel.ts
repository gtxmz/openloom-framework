/**
 * 在线组件元数据编辑模型
 * <p>纯函数集合：解析/序列化、不可变 patch、条目工厂与常用骨架。
 * 可视化面板与高级 JSON 视图共用同一份对象真值，patch 只改动目标键，
 * 未识别的键与键顺序原样保留（元数据由用户手写时可能带平台未消费的扩展字段）。</p>
 */

import type {
  ComponentSlotConfig,
  EventConfigItem,
  EventParam,
  PlatformType,
  PropConfigItem
} from "@/components/designer/types";
import type { OnlineMaterialMeta } from "@/components/designer/online/types";

/** 元数据对象（编辑器内部使用，允许任意扩展键） */
export type MetaObject = OnlineMaterialMeta & Record<string, any>;

/** 默认元数据骨架 */
export function createDefaultMeta(): MetaObject {
  return {
    isContainer: true,
    slots: [
      { key: "tree", label: "左侧树" },
      { key: "default", label: "右侧内容", default: true }
    ],
    defaultSchema: { type: "", props: {} },
    propConfigs: [],
    styleConfigs: [],
    eventConfigs: [],
    methods: []
  };
}

export interface MetaParseSuccess {
  ok: true;
  value: MetaObject;
}

export interface MetaParseFailure {
  ok: false;
  message: string;
}

/** 解析元数据文本：非对象（数组、null、标量）按失败处理 */
export function parseMetaText(text: string): MetaParseSuccess | MetaParseFailure {
  if (!text?.trim()) return { ok: false, message: "元数据不能为空" };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error: any) {
    return { ok: false, message: `JSON 格式错误：${error?.message ?? error}` };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, message: "元数据必须是 JSON 对象" };
  }
  return { ok: true, value: parsed as MetaObject };
}

/** 序列化（固定 2 空格缩进，与入库文本口径一致） */
export function stringifyMeta(meta: MetaObject): string {
  return JSON.stringify(meta, null, 2);
}

/** 顶层键 patch：value 为 undefined 时删除该键 */
export function patchMeta(meta: MetaObject, key: string, value: unknown): MetaObject {
  const next: MetaObject = { ...meta };
  if (value === undefined) {
    delete next[key];
  } else {
    next[key] = value;
  }
  return next;
}

/** 数组条目 patch（不可变） */
export function patchListItem<T>(list: T[] | undefined, index: number, patch: Partial<T>): T[] {
  const source = list ?? [];
  return source.map((item, i) => (i === index ? { ...item, ...patch } : item));
}

/** 数组条目替换（用于整对象赋值，如 options 数组） */
export function replaceListItem<T>(list: T[] | undefined, index: number, value: T): T[] {
  const source = list ?? [];
  return source.map((item, i) => (i === index ? value : item));
}

/** 删除条目 */
export function removeListItem<T>(list: T[] | undefined, index: number): T[] {
  return (list ?? []).filter((_, i) => i !== index);
}

/** 上移/下移条目（越界时原样返回） */
export function moveListItem<T>(list: T[] | undefined, index: number, offset: -1 | 1): T[] {
  const source = [...(list ?? [])];
  const target = index + offset;
  if (index < 0 || index >= source.length || target < 0 || target >= source.length) return source;
  [source[index], source[target]] = [source[target], source[index]];
  return source;
}

/** 复制条目（插到原条目之后，深拷贝避免共享引用） */
export function cloneListItem<T>(list: T[] | undefined, index: number): T[] {
  const source = [...(list ?? [])];
  const item = source[index];
  if (!item) return source;
  source.splice(index + 1, 0, JSON.parse(JSON.stringify(item)) as T);
  return source;
}

/** 新增插槽（默认单槽位；已有 default 时新增非默认槽） */
export function createSlot(existing: ComponentSlotConfig[] = []): ComponentSlotConfig {
  const used = new Set(existing.map(slot => slot.key));
  let index = existing.length + 1;
  while (used.has(`slot${index}`)) index++;
  return { key: `slot${index}`, label: `插槽${index}` };
}

/** 新增属性配置项 */
export function createPropConfig(): PropConfigItem {
  return { name: "", label: "", type: "input" } as PropConfigItem;
}

/** 新增事件配置项 */
export function createEventConfig(): EventConfigItem {
  return { name: "", label: "" };
}

/** 新增事件参数 */
export function createEventParam(): EventParam {
  return { name: "", type: "any", description: "" };
}

/** 新增方法 */
export function createMethod(): NonNullable<OnlineMaterialMeta["methods"]>[number] {
  return { name: "", label: "" };
}

/** 平台 → 展示文本 */
export function platformText(platform?: PlatformType[]): string {
  if (!platform?.length) return "双端";
  return platform.map(value => (value === "pc" ? "PC" : "移动")).join(" / ");
}

/** 常用骨架：可一键补进元数据 */
export interface MetaPreset {
  /** 唯一键 */
  key: string;
  /** 显示名 */
  label: string;
  /** 说明 */
  description: string;
  /** 合并到元数据（只在键缺失时补齐，不覆盖已有配置；数组类按已有内容去重追加） */
  apply: (meta: MetaObject) => MetaObject;
}

export const META_PRESETS: MetaPreset[] = [
  {
    key: "responds-to",
    label: "表单状态响应",
    description: "补齐 respondsTo = disabled / readonly / loading（表单字段类组件必配）",
    apply: meta => {
      const current = new Set(meta.respondsTo ?? []);
      ["disabled", "readonly", "loading"].forEach(value => current.add(value as any));
      return patchMeta(meta, "respondsTo", Array.from(current) as MetaObject["respondsTo"]);
    }
  },
  {
    key: "slots",
    label: "默认插槽 + 页眉页脚",
    description: "补齐 default / header / footer 三个具名插槽并设为容器",
    apply: meta => {
      const next: ComponentSlotConfig[] = [...(meta.slots ?? [])];
      const keys = new Set(next.map(slot => slot.key));
      const presets: ComponentSlotConfig[] = [
        { key: "header", label: "页眉" },
        { key: "default", label: "内容区", default: true },
        { key: "footer", label: "页脚" }
      ];
      presets.forEach(slot => {
        if (!keys.has(slot.key)) next.push(slot);
      });
      return patchMeta(patchMeta(meta, "slots", next), "isContainer", true);
    }
  },
  {
    key: "common-props",
    label: "常用属性（标题/宽度/是否显示）",
    description: "追加 title（单行文本）、width（数字）、visible（开关）三个属性配置",
    apply: meta => {
      const next: PropConfigItem[] = [...(meta.propConfigs ?? [])];
      const names = new Set(next.map(item => item.name));
      const presets: PropConfigItem[] = [
        { name: "title", label: "标题", type: "input", defaultValue: "" },
        { name: "width", label: "宽度", type: "number", defaultValue: 100 },
        { name: "visible", label: "是否显示", type: "switch", defaultValue: true }
      ];
      presets.forEach(item => {
        if (!names.has(item.name)) next.push(item);
      });
      return patchMeta(meta, "propConfigs", next);
    }
  }
];
