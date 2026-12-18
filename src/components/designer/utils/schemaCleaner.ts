/**
 * Schema 配置清理工具
 * 清除组件 props 中因数据源切换等原因产生的无效配置
 */

import type { ComponentSchema, PageSchema } from "../types";
import { componentRegistry } from "../components/registry";
import { collectChildArrays } from "./componentSlots";

/** 判断是否为图表组件（type 以 Chart 结尾） */
function isChartType(type: string): boolean {
  return type.endsWith("Chart");
}

/**
 * 通用清理：按组件注册表 propConfigs 中配置的 show 条件清理无效属性
 * 当某个属性配置了 show 条件且当前 props 求值为 false 时，该属性在当前状态下不生效，予以删除
 * （show 条件与属性面板的显示/隐藏规则保持一致）
 */
function cleanByShowConditions(component: ComponentSchema): boolean {
  const props = component.props;
  if (!props) return false;
  const config = componentRegistry.get(component.type);
  if (!config?.propConfigs?.length) return false;

  let changed = false;
  for (const propConfig of config.propConfigs) {
    const showFn = propConfig.show;
    if (typeof showFn === "function" && propConfig.name in props) {
      try {
        if (!showFn(props)) {
          delete props[propConfig.name];
          changed = true;
        }
      } catch {
        // show 条件求值异常时跳过，避免误删配置
      }
    }
  }
  return changed;
}

/** 安全解析 JSON 字符串 */
function safeParseJson(raw: any): any[] | null {
  if (!raw) return null;
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** 将数组安全序列化为 JSON 字符串（如果原值是字符串则返回字符串） */
function serializeIfNeeded(original: any, value: any[]): any {
  return typeof original === "string" ? JSON.stringify(value) : value;
}

/**
 * 清理图表组件的无效数据源配置
 * - seriesDataSource=api 时删除 seriesData（静态数据）
 * - seriesDataSource=static 时删除 seriesDataApiId / seriesDataApiField
 * - xAxisDataSource=api 时删除 xAxisData（静态数据）
 * - xAxisDataSource=static 时删除 xAxisDataApiId / xAxisDataApiField
 * - seriesConfig 中每个系列：dataSource=api 删 data，dataSource=static 删 apiId / apiField
 * - apiId 为空时删除对应的接口字段配置
 */
function cleanChartProps(props: Record<string, any>): boolean {
  let changed = false;

  // --- seriesDataSource 清理 ---
  if (props.seriesDataSource === "api") {
    if ("seriesData" in props) {
      delete props.seriesData;
      changed = true;
    }
  } else if (props.seriesDataSource === "static") {
    for (const key of ["seriesDataApiId", "seriesDataApiField"]) {
      if (key in props) {
        delete props[key];
        changed = true;
      }
    }
  }

  // --- xAxisDataSource 清理 ---
  if (props.xAxisDataSource === "api") {
    if ("xAxisData" in props) {
      delete props.xAxisData;
      changed = true;
    }
  } else if (props.xAxisDataSource === "static") {
    for (const key of ["xAxisDataApiId", "xAxisDataApiField"]) {
      if (key in props) {
        delete props[key];
        changed = true;
      }
    }
  }

  // --- seriesDataApiId 为空时清理接口字段 ---
  if (!props.seriesDataApiId) {
    if ("seriesDataApiField" in props) {
      delete props.seriesDataApiField;
      changed = true;
    }
  }
  if (!props.xAxisDataApiId) {
    if ("xAxisDataApiField" in props) {
      delete props.xAxisDataApiField;
      changed = true;
    }
  }

  // --- seriesConfig 中每个系列的清理 ---
  if ("seriesConfig" in props) {
    const seriesList = safeParseJson(props.seriesConfig);
    if (seriesList) {
      let seriesChanged = false;
      for (const series of seriesList) {
        if (series.dataSource === "api") {
          if ("data" in series) {
            delete series.data;
            seriesChanged = true;
          }
        } else {
          // static 或 undefined，都按 static 处理
          for (const key of ["apiId", "apiField"]) {
            if (key in series) {
              delete series[key];
              seriesChanged = true;
            }
          }
        }
        // apiId 为空时清理系列内的接口字段
        if (!series.apiId) {
          if ("apiField" in series) {
            delete series.apiField;
            seriesChanged = true;
          }
        }
      }
      if (seriesChanged) {
        props.seriesConfig = serializeIfNeeded(props.seriesConfig, seriesList);
        changed = true;
      }
    }
  }

  // --- 清理旧的 apiSources 字段（已废弃） ---
  if ("apiSources" in props) {
    delete props.apiSources;
    changed = true;
  }

  return changed;
}

/**
 * 清理单个组件的无效配置（递归处理子组件）
 * 选择器类组件（select/cascader/radio/checkbox/treeSelect/transfer）的顶层数据源字段
 * 已由 cleanByShowConditions 按注册表 show 条件统一覆盖，无需特化处理
 * @returns 是否有修改
 */
function cleanComponent(component: ComponentSchema): boolean {
  let changed = false;

  if (component.props) {
    // 通用清理：按注册表 show 条件删除当前状态下不生效的属性
    if (cleanByShowConditions(component)) changed = true;

    // 图表：清理数据源切换产生的无效配置
    // （seriesConfig 嵌套系列、废弃字段 apiSources、apiId 级联空值规则无法用 show 条件表达，必须特化处理）
    if (isChartType(component.type)) {
      if (cleanChartProps(component.props)) changed = true;
    }
  }

  // 递归处理子组件（含旧版具名插槽与通用 slots）
  for (const { children } of collectChildArrays(component)) {
    for (const child of children) {
      if (cleanComponent(child)) changed = true;
    }
  }

  return changed;
}

/**
 * 清理整个页面 Schema 中的无效配置
 * @returns 清理后的 Schema（深拷贝，不修改原始对象）及是否有修改
 */
export function cleanPageSchema(schema: PageSchema): { cleaned: PageSchema; changed: boolean } {
  const cloned: PageSchema = JSON.parse(JSON.stringify(schema));
  let changed = false;

  if (Array.isArray(cloned.components)) {
    for (const component of cloned.components) {
      if (cleanComponent(component)) changed = true;
    }
  }

  return { cleaned: cloned, changed };
}

/**
 * 统计清理了多少个组件的无效配置
 */
export function countCleanedComponents(schema: PageSchema): number {
  let count = 0;

  function checkComponent(component: ComponentSchema): void {
    if (component.props) {
      // 用深拷贝测试是否有变化，不修改原始对象
      const testProps = JSON.parse(JSON.stringify(component.props));
      const testComponent: ComponentSchema = {
        ...component,
        props: testProps,
        children: [],
        labelChildren: [],
        headerChildren: [],
        headerRightChildren: [],
        footerChildren: [],
        slots: {}
      };
      if (cleanComponent(testComponent)) {
        count++;
      }
    }
    for (const { children } of collectChildArrays(component)) {
      children.forEach(checkComponent);
    }
  }

  if (Array.isArray(schema.components)) {
    for (const component of schema.components) {
      checkComponent(component);
    }
  }

  return count;
}
