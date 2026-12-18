/**
 * 在线组件物料注册
 * 进入设计器前拉取全部已发布在线组件的元数据（不含产物）注册进注册表，
 * 使物料面板、属性面板、事件面板与校验等同步消费点无需感知在线组件来源；
 * 产物在真正渲染时由 OnlineRenderer 按需异步加载。
 */

import { onlineCompApi } from "@/api/modules/system/onlineComp";
import { componentRegistry } from "../components/registry";
import type { ComponentConfigModel, ComponentSchema } from "../types";
import { ONLINE_COMPONENT_GROUP, buildOnlineComponentType } from "./constants";
import type { OnlineMaterialMeta } from "./types";

/** 已注册的在线组件 type：重新加载时用于清理已删除/停用项 */
const registeredTypes = new Set<string>();

/** 进行中的加载（设计器与预览弹窗可能并发触发） */
let inflight: Promise<void> | null = null;

/** 解析元数据 JSON，格式异常时返回空对象，不影响其余组件注册 */
function parseMeta(meta?: string): OnlineMaterialMeta {
  if (!meta) return {};
  try {
    const parsed = JSON.parse(meta);
    return parsed && typeof parsed === "object" ? (parsed as OnlineMaterialMeta) : {};
  } catch (e) {
    console.warn("[Designer] 在线组件元数据解析失败:", e);
    return {};
  }
}

/** 物料 → 注册配置；type 与 label 以物料列为准，避免元数据内 type 与编码不一致 */
export function buildOnlineComponentConfig(material: OnlineCompMaterial): ComponentConfigModel {
  const meta = parseMeta(material.meta);
  const type = buildOnlineComponentType(material.code);
  const slots = Array.isArray(meta.slots) ? meta.slots : [];
  const baseSchema = meta.defaultSchema || ({} as Omit<ComponentSchema, "id">);
  const defaultProps: Record<string, any> = { ...(baseSchema.props || {}) };
  if (meta.ownedTable) defaultProps.__ownedTable = true;
  const defaultSchema: Omit<ComponentSchema, "id"> = {
    ...baseSchema,
    type,
    label: material.name,
    props: defaultProps,
    style: { ...(baseSchema.style || {}) }
  };
  // 表单类未声明 responses 时不阻断设计器（元数据在线编辑，坏配置不能拖垮整站），仅提示
  if (defaultSchema.input === true && !meta.respondsTo?.includes("disabled")) {
    console.warn(
      `[Designer] 在线组件「${material.name}」(${type}) 是表单类组件但未在元数据声明 respondsTo 含 "disabled"，` +
        `节点字段权限的只读/禁用可能不生效`
    );
  }
  return {
    type,
    label: material.name,
    groupName: material.groupName || ONLINE_COMPONENT_GROUP,
    icon: material.icon || "ep:grid",
    isContainer: meta.isContainer ?? (slots.length > 0 || (meta.dropZones?.length ?? 0) > 0),
    slots,
    dropZones: Array.isArray(meta.dropZones) ? meta.dropZones : [],
    defaultSchema,
    respondsTo: meta.respondsTo,
    ownedTable: meta.ownedTable === true,
    propConfigs: meta.propConfigs || [],
    styleConfigs: meta.styleConfigs || [],
    eventConfigs: meta.eventConfigs || [],
    methods: meta.methods,
    // 物料库以发布时派生的平台列为准（已含源码推断），元数据声明作为兜底
    platform:
      material.platform === "pc" || material.platform === "mobile"
        ? [material.platform]
        : meta.platform || ["pc", "mobile"]
  };
}

/**
 * 加载并注册全部已发布在线组件
 * 失败静默降级：设计器按已注册组件继续工作，仅控制台提示。
 */
export function loadOnlineComponents(): Promise<void> {
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const res = await onlineCompApi().getMaterials();
      const list = Array.isArray(res?.data) ? res.data : [];
      const types = new Set<string>();
      for (const material of list) {
        if (!material?.code) continue;
        const config = buildOnlineComponentConfig(material);
        types.add(config.type);
        componentRegistry.register(config);
      }
      for (const type of registeredTypes) {
        if (!types.has(type)) componentRegistry.unregister(type);
      }
      registeredTypes.clear();
      types.forEach(type => registeredTypes.add(type));
    } catch (e) {
      console.warn("[Designer] 在线组件加载失败，设计器按已注册组件继续工作:", e);
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}
