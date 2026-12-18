/**
 * 配置同步对象类型说明
 * <p>
 * 与后端 SyncObjectKind 逐项对应：键集合由 Record<ConfigSyncKind, ...> 约束，
 * 后端新增类型而前端未补充说明时类型检查会直接报错，避免界面展示的同步范围与实际能力脱节。
 * 键声明顺序与后端枚举一致，也是落库依赖顺序。
 */

/** 单个对象类型的说明项 */
export interface ConfigSyncKindSpec {
  /** 中文名称 */
  label: string;
  /** 是否可作为同步入口（false=随父对象整体同步，不可单独选择） */
  selectable: boolean;
  /** 从属的父对象类型，独立对象为 null */
  owner?: ConfigSyncKind;
  /** 依赖的对象类型，无依赖为空 */
  dependsOn?: ConfigSyncKind[];
  /** 是否含历史版本链 */
  versioned?: boolean;
  /** 同步范围与用途说明 */
  description: string;
}

/** 带类型编码的说明项 */
export interface ConfigSyncKindItem extends ConfigSyncKindSpec {
  kind: ConfigSyncKind;
}

/** 类型编码到说明的映射（键必须与 ConfigSyncKind 完全一致） */
const KIND_DEFINITIONS = {
  DICT: {
    label: "数据字典",
    selectable: true,
    versioned: false,
    description: "无上级依赖；选择字典时其全部字典项会一并同步"
  },
  DICT_ITEM: {
    label: "字典项",
    selectable: false,
    owner: "DICT",
    versioned: false,
    description: "随「数据字典」整体同步，不可单独选择"
  },
  BIZ_MODULE: {
    label: "业务模块",
    selectable: true,
    versioned: false,
    description: "无上级依赖"
  },
  BUSINESS: {
    label: "业务",
    selectable: true,
    dependsOn: ["BIZ_MODULE"],
    versioned: false,
    description: "依赖业务模块"
  },
  DATA_MODEL: {
    label: "数据模型",
    selectable: true,
    dependsOn: ["BUSINESS"],
    versioned: false,
    description: "依赖业务；选择模型时其全部模型字段会一并同步"
  },
  DATA_MODEL_FIELD: {
    label: "模型字段",
    selectable: false,
    owner: "DATA_MODEL",
    versioned: false,
    description: "随「数据模型」整体同步，不可单独选择"
  },
  BIZ_SCRIPT: {
    label: "业务脚本",
    selectable: true,
    dependsOn: ["BUSINESS"],
    versioned: false,
    description: "依赖业务"
  },
  QUERY_SCRIPT: {
    label: "查询脚本",
    selectable: true,
    dependsOn: ["BUSINESS"],
    versioned: true,
    description: "依赖业务；含历史版本链"
  },
  QUERY_PLAN: {
    label: "查询方案",
    selectable: true,
    dependsOn: ["DATA_MODEL", "QUERY_SCRIPT"],
    versioned: false,
    description: "依赖数据模型与查询脚本"
  },
  ONLINE_COMP: {
    label: "在线组件",
    selectable: true,
    versioned: true,
    description: "无上级依赖；被动态页面与业务视图引用；含历史版本链"
  },
  BIZ_VIEW: {
    label: "业务视图",
    selectable: true,
    dependsOn: ["BUSINESS", "DATA_MODEL"],
    versioned: true,
    description: "依赖业务与数据模型；含历史版本链"
  },
  BIZ_WORKFLOW: {
    label: "工作流",
    selectable: true,
    dependsOn: ["BUSINESS", "BIZ_VIEW"],
    versioned: true,
    description: "依赖业务与业务视图；含历史版本链"
  },
  DYNAMIC_PAGE: {
    label: "动态页面",
    selectable: true,
    dependsOn: ["BIZ_VIEW", "BIZ_WORKFLOW", "DATA_MODEL"],
    versioned: true,
    description: "依赖业务视图、工作流、数据模型等设计对象；含历史版本链"
  },
  DY_API: {
    label: "动态接口",
    selectable: true,
    dependsOn: ["DATA_MODEL"],
    versioned: true,
    description: "依赖数据模型；含历史版本链"
  }
} satisfies Record<ConfigSyncKind, ConfigSyncKindSpec>;

/** 全部对象类型的说明清单（顺序与后端枚举一致） */
export const CONFIG_SYNC_KINDS: ConfigSyncKindItem[] = (Object.keys(KIND_DEFINITIONS) as ConfigSyncKind[]).map(kind => ({
  kind,
  ...KIND_DEFINITIONS[kind]
}));

/** 可作为同步入口的对象类型 */
export const CONFIG_SYNC_ENTRY_KINDS = CONFIG_SYNC_KINDS.filter(item => item.selectable);

/** 随父对象整体同步的从属类型 */
export const CONFIG_SYNC_OWNED_KINDS = CONFIG_SYNC_KINDS.filter(item => !item.selectable);

/** 按类型编码取中文名 */
export const configSyncKindLabel = (kind: ConfigSyncKind): string =>
  CONFIG_SYNC_KINDS.find(item => item.kind === kind)?.label ?? kind;
