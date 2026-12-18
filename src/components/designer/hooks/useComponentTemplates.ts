/**
 * 组件模板管理
 * 支持将配置好的组件保存为模板，在组件面板中拖拽复用
 * 持久化到 localStorage（后续可替换为后端接口，composable 接口不变）
 */

import { ref, computed } from "vue";
import { deepClone } from "@/utils/dataUtil";
import { componentRegistry } from "../components";
import type { ComponentSchema } from "../types";

export interface ComponentTemplate {
  /** 模板唯一 ID */
  id: string;
  /** 模板名称（用户命名） */
  name: string;
  /** 图标（继承原组件图标） */
  icon: string;
  /** 完整 schema 快照（含 children、props、events） */
  schema: ComponentSchema;
  /** 创建时间戳 */
  createdAt: number;
  /** 版本号：每次更新 +1，新建时为 1 */
  version: number;
  /** 最后更新时间戳 */
  updatedAt: number;
}

/** 组件上的模板来源引用（存储在 schema._templateSource，仅保留 ID + 版本号） */
export interface TemplateSourceRef {
  /** 来源模板 ID */
  templateId: string;
  /** 拖入/升级时的模板版本 */
  version: number;
}

/** 模板差异条目 */
export interface DiffEntry {
  /** 唯一标识（用于 checkbox 选择） */
  key: string;
  /** 差异类型：属性 / 事件配置 / 生命周期事件 / 新增子组件 / 移除子组件 */
  kind: "props" | "events" | "lifecycle" | "child-added" | "child-removed";
  /** 所属组件的显示名称（顶层为空字符串） */
  nodeLabel: string;
  /** 属性/字段名 */
  propKey: string;
  /** 显示标签（属性中文名 / 组件标签） */
  propLabel: string;
  /** 旧值 */
  oldValue: any;
  /** 新值（undefined 表示已删除） */
  newValue: any;
  /** 定位组件节点：子组件 ID（顶层为 null） */
  nodeId: string | null;
  /** 定位组件节点：字段名 */
  nodeField: string | null;
  /** 定位组件节点：在 children 中的索引 */
  nodeIndex: number;
  /** 变更写入位置：props 对象 / 节点自身（events等）/ 子组件列表 */
  targetLevel?: "props" | "self" | "children" | "labelChildren" | "headerChildren" | "headerRightChildren" | "footerChildren";
  /** child-added 时新增组件的完整 schema */
  schema?: ComponentSchema;
}

/** 模板过期检测结果 */
export interface OutdatedInfo {
  templateId: string;
  templateName: string;
  /** 组件引用的版本 */
  currentVersion: number;
  /** 模板最新版本 */
  latestVersion: number;
}

const STORAGE_KEY = "designer_component_templates";
/** 模板版本历史存储 key（模拟后端版本历史接口，后续替换为 API 调用） */
const HISTORY_KEY = "designer_template_versions";
/** 每个模板最多保留的历史版本数 */
const MAX_HISTORY = 20;

/** 模板历史版本记录 */
interface TemplateVersionRecord {
  templateId: string;
  version: number;
  schema: ComponentSchema;
  savedAt: number;
}

// 全局单例状态（所有设计器实例共享模板库）
const templates = ref<ComponentTemplate[]>(loadTemplates());

function loadTemplates(): ComponentTemplate[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const list: ComponentTemplate[] = raw ? JSON.parse(raw) : [];
    // 兼容旧数据：无 version 字段的补 version: 1
    return list.map(t => ({
      ...t,
      version: t.version || 1,
      updatedAt: t.updatedAt || t.createdAt || Date.now()
    }));
  } catch {
    return [];
  }
}

function saveTemplates(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(templates.value));
  } catch (e) {
    console.warn("保存组件模板失败:", e);
  }
}

function generateTemplateId(): string {
  return "tpl_" + Date.now().toString(36) + Math.random().toString(36).substring(2, 8);
}

// ─── 模板版本历史（模拟后端接口，后续替换为 API 调用即可） ───────────────

function loadHistory(): Record<string, TemplateVersionRecord[]> {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveHistory(history: Record<string, TemplateVersionRecord[]>): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch (e) {
    console.warn("保存模板版本历史失败:", e);
  }
}

/** 将模板当前版本归档到历史（在 updateTemplate 覆盖前调用） */
function pushHistory(tpl: ComponentTemplate): void {
  const history = loadHistory();
  const list = history[tpl.id] || [];
  // 避免重复归档同一版本
  if (!list.some(r => r.version === tpl.version)) {
    list.push({ templateId: tpl.id, version: tpl.version, schema: deepClone(tpl.schema), savedAt: Date.now() });
    // 只保留最近 N 个版本
    if (list.length > MAX_HISTORY) list.splice(0, list.length - MAX_HISTORY);
    history[tpl.id] = list;
    saveHistory(history);
  }
}

/**
 * 查询模板指定历史版本的 schema
 * 当前从 localStorage 查询，后续后端化后替换为 API 调用，函数签名不变
 * @returns 对应版本的 schema；若等于最新版本则返回当前模板 schema；查不到返回 undefined
 */
export function getTemplateVersionSchema(templateId: string, version: number): ComponentSchema | undefined {
  const tpl = templates.value.find(t => t.id === templateId);
  if (!tpl) return undefined;
  // 引用的就是最新版本，直接返回当前 schema
  if (version >= (tpl.version || 1)) return tpl.schema;
  const history = loadHistory();
  return history[templateId]?.find(r => r.version === version)?.schema;
}

/** 删除模板时清理其版本历史 */
function removeHistory(templateId: string): void {
  const history = loadHistory();
  if (history[templateId]) {
    delete history[templateId];
    saveHistory(history);
  }
}

/**
 * 组件模板管理 composable
 */
export function useComponentTemplates() {
  /** 所有模板列表 */
  const templateList = computed(() => templates.value);

  /** 是否有模板 */
  const hasTemplates = computed(() => templates.value.length > 0);

  /**
   * 保存组件为模板
   * @param schema 组件完整 schema（会被深拷贝，自动清理来源引用字段）
   * @param name 模板名称
   * @returns 新模板 ID
   */
  function saveTemplate(schema: ComponentSchema, name: string): string {
    const id = generateTemplateId();
    const cleaned = cleanSourceRef(schema);
    const template: ComponentTemplate = {
      id,
      name,
      icon: cleaned.icon || "ep:document-copy",
      schema: cleaned,
      createdAt: Date.now(),
      version: 1,
      updatedAt: Date.now()
    };
    templates.value.push(template);
    saveTemplates();
    return id;
  }

  /**
   * 更新已有模板的 schema（version 自动 +1）
   * @param id 模板 ID
   * @param schema 新的组件 schema（会被深拷贝，自动清理来源引用字段）
   * @param name 可选，同时更新名称
   * @returns 是否更新成功
   */
  function updateTemplate(id: string, schema: ComponentSchema, name?: string): boolean {
    const tpl = templates.value.find(t => t.id === id);
    if (!tpl) return false;
    // 归档当前版本到历史（供其他引用该版本的组件升级时 diff）
    pushHistory(tpl);
    const cleaned = cleanSourceRef(schema);
    tpl.schema = cleaned;
    tpl.icon = cleaned.icon || tpl.icon;
    if (name) tpl.name = name;
    tpl.version = (tpl.version || 1) + 1;
    tpl.updatedAt = Date.now();
    saveTemplates();
    return true;
  }

  /**
   * 根据 ID 查找模板
   */
  function findTemplate(id: string): ComponentTemplate | undefined {
    return templates.value.find(t => t.id === id);
  }

  /**
   * 获取模板当前版本
   */
  function getTemplateVersion(id: string): number | undefined {
    return findTemplate(id)?.version;
  }

  /**
   * 检测组件是否引用了过期模板版本
   * 兼容旧数据：仅有 _sourceTemplateId 的组件视为 version 0，始终可升级
   */
  function getOutdatedInfo(schema: ComponentSchema): OutdatedInfo | null {
    const anySchema = schema as any;
    const source: TemplateSourceRef | undefined = anySchema._templateSource;
    const legacyId: string | undefined = anySchema._sourceTemplateId;

    const templateId = source?.templateId || legacyId;
    if (!templateId) return null;

    const tpl = findTemplate(templateId);
    if (!tpl) return null; // 模板已删除，不视为过期

    const currentVersion = source?.version ?? 0;
    if ((tpl.version || 1) > currentVersion) {
      return {
        templateId: tpl.id,
        templateName: tpl.name,
        currentVersion,
        latestVersion: tpl.version || 1
      };
    }
    return null;
  }

  /**
   * 删除模板
   */
  function removeTemplate(id: string): void {
    const idx = templates.value.findIndex(t => t.id === id);
    if (idx !== -1) {
      templates.value.splice(idx, 1);
      saveTemplates();
      removeHistory(id);
    }
  }

  /**
   * 重命名模板
   */
  function renameTemplate(id: string, newName: string): void {
    const tpl = templates.value.find(t => t.id === id);
    if (tpl) {
      tpl.name = newName;
      saveTemplates();
    }
  }

  return {
    templateList,
    hasTemplates,
    saveTemplate,
    updateTemplate,
    findTemplate,
    getTemplateVersion,
    getTemplateVersionSchema,
    getOutdatedInfo,
    removeTemplate,
    renameTemplate
  };
}

/**
 * 递归对比历史版本 schema 与最新模板 schema 的差异
 * 对比范围：props、events、lifecycleEvents、children 结构变更（新增/移除）、headerChildren、headerRightChildren、footerChildren
 * 子节点匹配策略：优先按 ID → 其次 field+type → 最后按索引
 */
export function diffSchemaProps(oldSchema: ComponentSchema | undefined, newSchema: ComponentSchema | undefined): DiffEntry[] {
  if (!newSchema) return [];
  const entries: DiffEntry[] = [];
  diffNode((oldSchema as any) || { type: newSchema.type, props: {} }, newSchema as any, "", null, null, -1, entries);
  return entries;
}

type DiffNodeLike = Record<string, any>;

/**
 * 排除法 diff：对比节点上所有字段，仅排除以下不参与对比的字段
 * 后续 ComponentSchema 新增字段时自动被 diff 覆盖，无需修改此算法
 */
/** 不参与对比的字段：id 用于节点定位匹配，locked 为设计器编辑状态，_ 前缀为内部追踪字段 */
const DIFF_EXCLUDED_KEYS = new Set(["id", "locked"]);
/** 子组件列表字段：走结构 diff（新增/移除 + 递归），不走普通字段对比 */
const CHILD_LIST_KEYS: ("children" | "labelChildren" | "headerChildren" | "headerRightChildren" | "footerChildren")[] = [
  "children",
  "labelChildren",
  "headerChildren",
  "headerRightChildren",
  "footerChildren"
];
/** 已知字段的中文标签（未来新增字段未收录时直接显示字段名） */
const FIELD_LABELS: Record<string, string> = {
  type: "组件类型",
  label: "标签名",
  field: "字段名",
  icon: "图标",
  input: "表单组件",
  hidden: "隐藏状态",
  style: "样式配置",
  rules: "校验规则",
  events: "事件配置",
  lifecycleEvents: "生命周期事件"
};

function diffNode(
  oldNode: DiffNodeLike,
  newNode: DiffNodeLike,
  path: string,
  nodeId: string | null,
  nodeField: string | null,
  nodeIndex: number,
  entries: DiffEntry[]
): void {
  const nodeLabel = path ? `${path} › ${oldNode.label || oldNode.type}` : "";

  // 1. 对比当前节点的 props（逐 key 对比，显示属性中文名）
  const oldProps = oldNode.props || {};
  const newProps = newNode.props || {};
  const propKeys = new Set([...Object.keys(oldProps), ...Object.keys(newProps)]);
  const propConfigs = componentRegistry.get(oldNode.type)?.propConfigs;

  for (const k of propKeys) {
    if (JSON.stringify(oldProps[k]) !== JSON.stringify(newProps[k])) {
      entries.push({
        key: `${nodeLabel}|props|${k}`,
        kind: "props",
        nodeLabel,
        propKey: k,
        propLabel: propConfigs?.find(c => c.name === k)?.label || k,
        oldValue: oldProps[k],
        newValue: newProps[k],
        nodeId,
        nodeField,
        nodeIndex,
        targetLevel: "props"
      });
    }
  }

  // 2. 排除法对比节点级所有其他字段（type/label/field/icon/style/rules/events 及未来新增字段）
  const selfKeys = new Set([...Object.keys(oldNode), ...Object.keys(newNode)]);
  for (const k of selfKeys) {
    if (k === "props" || DIFF_EXCLUDED_KEYS.has(k) || k.startsWith("_") || (CHILD_LIST_KEYS as string[]).includes(k)) continue;
    if (JSON.stringify(oldNode[k]) !== JSON.stringify(newNode[k])) {
      entries.push({
        key: `${nodeLabel}|${k}`,
        kind: k === "events" ? "events" : k === "lifecycleEvents" ? "lifecycle" : "props",
        nodeLabel,
        propKey: k,
        propLabel: FIELD_LABELS[k] || k,
        oldValue: oldNode[k],
        newValue: newNode[k],
        nodeId,
        nodeField,
        nodeIndex,
        targetLevel: "self"
      });
    }
  }

  // 3. 递归对比所有子组件列表（检测属性变更 + 新增/移除）
  for (const listKey of CHILD_LIST_KEYS) {
    diffChildList(oldNode[listKey] || [], newNode[listKey] || [], nodeLabel, nodeId, nodeField, listKey, entries);
  }
}

function diffChildList(
  oldChildren: DiffNodeLike[],
  newChildren: DiffNodeLike[],
  parentNodeLabel: string,
  parentNodeId: string | null,
  parentNodeField: string | null,
  listField: "children" | "labelChildren" | "headerChildren" | "headerRightChildren" | "footerChildren",
  entries: DiffEntry[]
): void {
  const usedOldIndices = new Set<number>();

  for (let ni = 0; ni < newChildren.length; ni++) {
    const nc = newChildren[ni];
    // 匹配策略：ID → field+type → 索引
    let oi = oldChildren.findIndex((oc, i) => !usedOldIndices.has(i) && oc.id && oc.id === nc.id);
    if (oi === -1)
      oi = oldChildren.findIndex((oc, i) => !usedOldIndices.has(i) && oc.field && oc.field === nc.field && oc.type === nc.type);
    if (oi === -1 && !usedOldIndices.has(ni) && ni < oldChildren.length) oi = ni;

    if (oi === -1) {
      // 模板新增的子组件
      entries.push({
        key: `${parentNodeLabel}|${listField}|added|${nc.id || ni}`,
        kind: "child-added",
        nodeLabel: parentNodeLabel,
        propKey: listField,
        propLabel: nc.label || nc.type,
        oldValue: undefined,
        newValue: nc,
        nodeId: parentNodeId,
        nodeField: parentNodeField,
        nodeIndex: ni,
        targetLevel: listField,
        schema: nc as unknown as ComponentSchema
      });
      continue;
    }
    usedOldIndices.add(oi);
    diffNode(
      oldChildren[oi],
      nc,
      parentNodeLabel || "(根)",
      oldChildren[oi].id || null,
      oldChildren[oi].field || null,
      oi,
      entries
    );
  }

  // 检测模板中移除的子组件
  for (let oi = 0; oi < oldChildren.length; oi++) {
    if (!usedOldIndices.has(oi)) {
      const oc = oldChildren[oi];
      entries.push({
        key: `${parentNodeLabel}|${listField}|removed|${oc.id || oi}`,
        kind: "child-removed",
        nodeLabel: parentNodeLabel,
        propKey: listField,
        propLabel: oc.label || oc.type,
        oldValue: oc,
        newValue: undefined,
        nodeId: parentNodeId,
        nodeField: parentNodeField,
        nodeIndex: oi,
        targetLevel: listField
      });
    }
  }
}

/**
 * 将选中的 diff 条目应用到组件上
 * 定位子组件策略：ID（拖入时子组件 ID 与模板一致）→ field+type → 索引
 */
export function applyDiffEntries(component: ComponentSchema, diffEntries: DiffEntry[], selectedKeys: string[]): void {
  for (const key of selectedKeys) {
    const entry = diffEntries.find(e => e.key === key);
    if (!entry) continue;

    // 定位目标节点
    let target: any = component;
    if (entry.nodeId !== null) {
      const children = (component as any).children || [];
      target =
        children.find((c: any) => c.id === entry.nodeId) ||
        children.find((c: any) => c.field === entry.nodeField && c.type && entry.nodeField) ||
        children[entry.nodeIndex];
      if (!target) continue;
    }

    switch (entry.kind) {
      case "child-added": {
        // 新增子组件：深拷贝模板中的组件并添加到对应容器
        if (!entry.schema) break;
        const listKey = (
          ["labelChildren", "headerChildren", "headerRightChildren", "footerChildren"].includes(entry.targetLevel || "")
            ? entry.targetLevel
            : "children"
        ) as string;
        if (!target[listKey]) target[listKey] = [];
        target[listKey].push(deepClone(entry.schema));
        break;
      }
      case "child-removed": {
        // 移除子组件：通过旧节点的 id/field 定位
        const listKey = (
          ["labelChildren", "headerChildren", "headerRightChildren", "footerChildren"].includes(entry.targetLevel || "")
            ? entry.targetLevel
            : "children"
        ) as string;
        const list = target[listKey];
        if (!list) break;
        const oldChild = entry.oldValue;
        const idx = oldChild?.id
          ? list.findIndex((c: any) => c.id === oldChild.id)
          : list.findIndex((c: any) => c.field && c.field === oldChild?.field && c.type === oldChild?.type);
        if (idx !== -1) list.splice(idx, 1);
        break;
      }
      default: {
        // props / events / lifecycle
        const obj = entry.targetLevel === "self" ? target : (target.props = target.props || {});
        if (entry.newValue === undefined) {
          delete obj[entry.propKey];
        } else {
          obj[entry.propKey] = deepClone(entry.newValue);
        }
      }
    }
  }
}

/**
 * 深拷贝 schema 并清理来源引用字段
 * 模板本身不应携带 _templateSource / _sourceTemplateId，避免循环引用
 */
function cleanSourceRef(schema: ComponentSchema): ComponentSchema {
  const cleaned = deepClone(schema) as any;
  delete cleaned._templateSource;
  delete cleaned._sourceTemplateId;
  return cleaned;
}
