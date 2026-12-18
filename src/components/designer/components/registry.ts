/**
 * 组件注册管理器
 * 管理所有设计器可用组件的配置注册与查询
 * 同一 type 支持按平台注册多个变体（如 bizTable 的 PC 表格版与移动端卡片版），
 * 平台集合相同的变体注册时覆盖，不同则并存
 */

import { ref } from "vue";
import type { ComponentConfigModel, DesignerPlatform } from "../types";

/** 注册表变更版本号：在线组件等运行期注册时递增，供物料面板等响应式消费 */
export const registryVersion = ref(0);

/** 平台签名：平台数组排序后拼接，用于判断两个变体是否同平台集合 */
function platformKey(platform?: string[]): string {
  return [...(platform ?? ["pc"])].sort().join(",");
}

/** 变体是否匹配目标设计器平台（规则与 getByPlatform 一致：缺省默认 ["pc"]，all 要求双平台） */
function matchPlatform(config: ComponentConfigModel, platform: DesignerPlatform): boolean {
  const p = config.platform ?? ["pc"];
  if (platform === "all") {
    return p.includes("pc") && p.includes("mobile");
  }
  return p.includes(platform);
}

class ComponentRegistry {
  private components: Map<string, ComponentConfigModel[]> = new Map();

  /** 注册单个组件：同平台集合的变体覆盖，不同则追加 */
  register(config: ComponentConfigModel): void {
    const variants = this.components.get(config.type);
    if (!variants) {
      this.components.set(config.type, [config]);
      registryVersion.value += 1;
      return;
    }
    const key = platformKey(config.platform);
    const index = variants.findIndex(v => platformKey(v.platform) === key);
    if (index >= 0) {
      variants[index] = config;
    } else {
      variants.push(config);
    }
    registryVersion.value += 1;
  }

  /** 批量注册组件 */
  registerAll(configs: ComponentConfigModel[]): void {
    configs.forEach(config => this.register(config));
  }

  /**
   * 获取单个组件配置
   * @param platform 传入时优先返回匹配该设计器平台的变体，无匹配回退第一个变体
   */
  get(type: string, platform?: DesignerPlatform): ComponentConfigModel | undefined {
    const variants = this.components.get(type);
    if (!variants || variants.length === 0) return undefined;
    if (!platform) return variants[0];
    return variants.find(v => matchPlatform(v, platform)) ?? variants[0];
  }

  /**
   * 按平台精确匹配变体（不回落第一个变体）
   *
   * 用于需要严格区分平台语义的场景（如 AI 生成节点时补默认值）：
   * get() 在无匹配时会回退到第一个变体，若直接把 PC 默认值补进移动端页面会造成错配。
   */
  findVariant(type: string, platform: DesignerPlatform): ComponentConfigModel | undefined {
    const variants = this.components.get(type)
    if (!variants || variants.length === 0) return undefined
    return variants.find(v => matchPlatform(v, platform))
  }

  /** 获取所有已注册组件（展平全部平台变体） */
  getAll(): ComponentConfigModel[] {
    return Array.from(this.components.values()).flat();
  }

  /** 按分组获取组件列表 */
  getByGroup(groupName: string): ComponentConfigModel[] {
    return this.getAll().filter(c => c.groupName === groupName);
  }

  /** 按平台过滤组件列表 */
  getByPlatform(platform: DesignerPlatform): ComponentConfigModel[] {
    return this.getAll().filter(c => matchPlatform(c, platform));
  }

  /** 获取所有分组名称 */
  getGroups(): string[] {
    const groups = new Set<string>();
    this.components.forEach(variants => variants.forEach(c => groups.add(c.groupName)));
    return Array.from(groups);
  }

  /** 注销组件（删除该 type 的全部平台变体） */
  unregister(type: string): void {
    if (this.components.delete(type)) registryVersion.value += 1;
  }
}

export const componentRegistry = new ComponentRegistry();

/**
 * 获取组件显示名称
 * 优先返回 schema.label，为空时回退到注册表中文标签，最后回退到 type
 */
export function getComponentDisplayName(comp: { label?: string; type: string }): string {
  return comp.label || componentRegistry.get(comp.type)?.label || comp.type;
}
