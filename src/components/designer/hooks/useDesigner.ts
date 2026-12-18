import { ref, computed, reactive, inject, type InjectionKey, type Ref } from "vue";
import { deepClone } from "@/utils/dataUtil";
import type { PageSchema, ComponentSchema, DesignerMode, DeviceType, DesignerPlatform, HistoryRecord } from "../types";
import type { DataModel } from "@/components/WorkflowEditor/types";
import { componentRegistry, getComponentDisplayName } from "../components";
import { cleanPageSchema, countCleanedComponents } from "../utils/schemaCleaner";
import { collectChildArrays, setSlotChildren } from "../utils/componentSlots";
import { generateComponentId } from "../utils/componentFactory";
import { clearApiCache } from "./useApiExecutor";

/** 页面节点的特殊 ID（大纲树根节点，选中时代表"页面"本身而非具体组件） */
export const PAGE_NODE_ID = "__page__";

/**
 * 设计器上下文注入键
 * 用于 provide/inject 模式，使每个设计器实例拥有独立状态
 */
export const DESIGNER_INJECTION_KEY: InjectionKey<DesignerContext> = Symbol("designer");

/**
 * 渲染设备注入键
 * 用于独立渲染场景（无设计器上下文，如预览弹窗、发布页面）：
 * 由 PageRenderer provide 当前设备类型，ComponentRenderer 据此选择 PC/Mobile 渲染器
 */
export const RENDER_DEVICE_KEY: InjectionKey<Ref<DeviceType>> = Symbol("renderDevice");

/**
 * 获取当前渲染设备（须在 setup 中调用）
 * PageRenderer 注入优先（独立渲染/预览弹窗场景），其次设计器上下文（设计画布场景），默认 pc
 */
export function useCurrentDevice(): Ref<DeviceType> {
  const renderDevice = inject(RENDER_DEVICE_KEY, null);
  const designerContext = inject(DESIGNER_INJECTION_KEY, null);
  return computed(() => renderDevice?.value ?? designerContext?.device ?? "pc");
}

/**
 * 设计器上下文接口
 * 描述设计器实例提供的全部状态、计算属性和方法
 * 由于通过 reactive() 返回，所有 Ref/ComputedRef 均已解包为原始值类型
 */
export interface DesignerContext {
  // ============ 状态 ============
  /** 页面 Schema */
  pageSchema: PageSchema;
  /** 选中的组件 ID */
  selectedComponentId: string | null;
  /** 设计器模式 */
  mode: DesignerMode;
  /** 设备类型 */
  device: DeviceType;
  /** 设计器平台参数（只读，由外部 prop 决定） */
  designerPlatform: DesignerPlatform;
  /** 字段来源模式：free=可自定义/模型切换；modelOnly=只能绑定模型字段（业务视图设计器） */
  fieldSourceMode: "free" | "modelOnly";
  /** 是否已修改 */
  isDirty: boolean;
  /** 历史记录栈 */
  history: HistoryRecord[];
  /** 当前历史记录指针 */
  historyIndex: number;

  // ============ 计算属性 ============
  /** 当前选中的组件（选中"页面"节点时返回 null） */
  selectedComponent: ComponentSchema | null;
  /** 是否可撤销 */
  canUndo: boolean;
  /** 是否可重做 */
  canRedo: boolean;

  // ============ 方法 ============
  /** 生成唯一 ID */
  generateId: () => string;
  /** 记录历史（推入历史栈） */
  pushHistory: (description: string) => void;
  /** 初始化设计器 */
  initDesigner: () => void;
  /** 选中组件（锁定状态下的组件不可选中） */
  selectComponent: (id: string | null) => void;
  /** 添加组件（添加到根级或指定容器内），返回新组件 ID */
  addComponent: (component: Omit<ComponentSchema, "id">, parentId?: string, index?: number) => string;
  /** 删除组件 */
  removeComponent: (id: string) => void;
  /** 移动组件（用于大纲树拖拽排序/层级调整） */
  moveComponent: (sourceId: string, targetId: string, position: "before" | "after" | "inside") => void;
  /** 检查 targetId 是否是 sourceId 的子孙节点 */
  isDescendant: (sourceId: string, targetId: string) => boolean;
  /** 更新组件属性 */
  updateComponentProps: (id: string, props: Record<string, any>) => void;
  /** 更新组件样式 */
  updateComponentStyle: (id: string, style: Record<string, any>) => void;
  /** 更新组件基本信息（label, field 等） */
  updateComponentInfo: (id: string, info: Partial<ComponentSchema>) => void;
  /** 复制组件 */
  copyComponent: (id: string) => void;
  /** 撤销 */
  undo: () => void;
  /** 重做 */
  redo: () => void;
  /** 清空画布 */
  clearCanvas: () => void;
  /** 设置设计器模式 */
  setMode: (newMode: DesignerMode) => void;
  /** 设置设备类型 */
  setDevice: (newDevice: DeviceType) => void;
  /** 设置设计器平台参数（由外部 prop 调用，只读不可切换） */
  setDesignerPlatform: (platform: DesignerPlatform) => void;
  /** 设置字段来源模式（由外部 prop 调用，只读不可切换） */
  setFieldSourceMode: (mode: "free" | "modelOnly") => void;
  /**
   * 按数据模型归一字典控件属性：绑定 CODE 且带字典的字段时，把 optionsDataSource 固定为 dict、dictId 取字段当前字典。
   * 用于存量 schema 在数据模型就绪后与运行时补全口径对齐，返回被修改的组件数量。
   */
  normalizeDictProps: (fields: DataModel[]) => number;
  /** 导入 Schema */
  importSchema: (schema: PageSchema) => void;
  /** 导出 Schema（返回深拷贝） */
  exportSchema: () => PageSchema;
  /** 通过 JSON 字符串导入 */
  importFromJSON: (json: string) => boolean;
  /** 导出为 JSON 字符串 */
  exportToJSON: () => string;
  /** 清理无效配置，返回被清理的组件数量 */
  cleanInvalidConfig: () => number;
  /** 查找组件路径（从根到目标组件，包含自身） */
  findComponentPath: (id: string, components?: ComponentSchema[]) => ComponentSchema[] | null;
  /** 检查组件或其任一祖先是否被锁定 */
  isComponentLocked: (id: string) => boolean;
  /** 切换组件锁定状态 */
  toggleLock: (id: string) => void;
  /** 切换组件隐藏状态 */
  toggleHidden: (id: string) => void;
  /** 设置组件隐藏状态 */
  setHidden: (id: string, value: boolean) => void;

  // ============ 内部标志 ============
  /**
   * 标签子组件刚被选中的标志
   * 用于解决标签子组件点击后父 CanvasItem 的 @click.stop 覆盖选中的问题
   * FormItemLabelRenderer 选中子组件时设为 true，CanvasItem 检查后跳过选择并重置
   */
  _labelChildJustSelected: boolean;
}

/**
 * 创建设计器实例状态
 * 每个设计器组件实例调用此函数创建独立的状态，
 * 通过 provide 提供给子组件，避免 Pinia 单例导致的多实例状态共享问题
 */
export function useDesignerInstance(): DesignerContext {
  // ============ 状态 ============

  // 页面 Schema
  const pageSchema = ref<PageSchema>({
    pageName: "未命名页面",
    pageProps: { padding: "10px" },
    components: []
  });

  // 选中的组件 ID
  const selectedComponentId = ref<string | null>(null);

  // 设计器模式
  const mode = ref<DesignerMode>("design");

  // 设备类型
  const device = ref<DeviceType>("pc");

  // 设计器平台参数（只读，由外部 prop 决定）
  const designerPlatform = ref<DesignerPlatform>("pc");

  // 字段来源模式（只读，由外部 prop 决定）
  const fieldSourceMode = ref<"free" | "modelOnly">("free");

  // 标签子组件刚被选中的标志（用于解决点击事件冒泡导致父组件被选中的问题）
  const _labelChildJustSelected = ref(false);

  // 是否已修改
  const isDirty = ref(false);

  // 历史记录（用于撤销/重做）
  const history = ref<HistoryRecord[]>([]);
  const historyIndex = ref(-1);
  const maxHistory = 50;

  // ============ 内部辅助函数 ============

  /** 生成唯一 ID */
  function generateId(): string {
    return generateComponentId();
  }

  /** 生成随机字段后缀 */
  function generateFieldSuffix(): string {
    return "_" + Math.random().toString(36).substring(2, 8);
  }

  /** 递归重新分配组件及子组件的 ID 和字段名（确保复制后字段名唯一） */
  function reassignIds(component: ComponentSchema): void {
    component.id = generateId();
    if (component.field) {
      component.field = component.field + generateFieldSuffix();
    }
    collectChildArrays(component).forEach(({ children }) => {
      children.forEach(child => reassignIds(child));
    });
  }

  /** 在组件树中递归查找组件（含旧版具名插槽与通用 slots） */
  function findComponentById(id: string, components?: ComponentSchema[]): ComponentSchema | null {
    const list = components ?? pageSchema.value.components;
    for (const comp of list) {
      if (comp.id === id) return comp;
      for (const { children } of collectChildArrays(comp)) {
        const found = findComponentById(id, children);
        if (found) return found;
      }
    }
    return null;
  }

  /** 在组件树中递归查找父组件的 children 数组、索引及所属属性名 */
  function findComponentParent(
    id: string,
    components?: ComponentSchema[],
    parentKey: string | null = null
  ): { parent: ComponentSchema[] | null; index: number; childrenKey: string | null } {
    const list = components ?? pageSchema.value.components;
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === id) {
        // 直接在本层列表中找到目标，所属属性为进入本层时的 parentKey
        return { parent: list, index: i, childrenKey: parentKey };
      }
      for (const { key, children } of collectChildArrays(list[i])) {
        const result = findComponentParent(id, children, key);
        if (result.parent) return result;
      }
    }
    return { parent: null, index: -1, childrenKey: null };
  }

  // ============ 计算属性 ============

  // 当前选中的组件（选中"页面"节点时返回 null，以便属性面板展示页面设置）
  const selectedComponent = computed(() => {
    if (!selectedComponentId.value || selectedComponentId.value === PAGE_NODE_ID) return null;
    return findComponentById(selectedComponentId.value);
  });

  // 是否可撤销
  const canUndo = computed(() => historyIndex.value > 0);

  // 是否可重做
  const canRedo = computed(() => historyIndex.value < history.value.length - 1);

  // ============ 方法 ============

  /** 记录历史（推入历史栈），同时标记为已修改 */
  function pushHistory(description: string): void {
    isDirty.value = true;

    // 如果当前不是在历史末尾，丢弃后面的记录
    if (historyIndex.value < history.value.length - 1) {
      history.value = history.value.slice(0, historyIndex.value + 1);
    }

    // 推入新的快照
    history.value.push({
      timestamp: Date.now(),
      snapshot: deepClone(pageSchema.value),
      description
    });

    // 超出最大记录数时移除最早的
    if (history.value.length > maxHistory) {
      history.value.shift();
    }

    historyIndex.value = history.value.length - 1;
  }

  /** 初始化设计器（初始化空白页面并记录初始状态） */
  function initDesigner(): void {
    pageSchema.value = {
      pageName: "未命名页面",
      pageProps: { padding: "10px" },
      components: [],
      apis: [],
      globalApiCacheDuration: 1
    };
    selectedComponentId.value = null;
    mode.value = "design";
    // 根据平台参数设置初始设备类型
    device.value = designerPlatform.value === "mobile" ? "mobile" : "pc";
    history.value = [];
    historyIndex.value = -1;
    pushHistory("初始化设计器");
    // 初始化不算修改，重置 dirty 标志（pushHistory 内部会设为 true）
    isDirty.value = false;
  }

  /** 查找组件路径（从根到目标组件，包含自身） */
  function findComponentPath(id: string, components?: ComponentSchema[]): ComponentSchema[] | null {
    const list = components ?? pageSchema.value.components;
    for (const comp of list) {
      if (comp.id === id) return [comp];
      for (const { children } of collectChildArrays(comp)) {
        const path = findComponentPath(id, children);
        if (path) return [comp, ...path];
      }
    }
    return null;
  }

  /** 检查组件或其任一祖先是否被锁定 */
  function isComponentLocked(id: string): boolean {
    const path = findComponentPath(id);
    if (!path) return false;
    return path.some(comp => comp.locked === true);
  }

  /** 选中组件（锁定状态下的组件不可选中） */
  function selectComponent(id: string | null): void {
    if (id && isComponentLocked(id)) return;
    selectedComponentId.value = id;
  }

  /** 切换组件锁定状态 */
  function toggleLock(id: string): void {
    const comp = findComponentById(id);
    if (!comp) return;
    comp.locked = !comp.locked;
    // 如果锁定的组件是当前选中组件，则取消选中
    if (comp.locked && selectedComponentId.value === id) {
      selectedComponentId.value = null;
    }
    pushHistory(comp.locked ? "锁定组件" : "解锁组件");
  }

  /** 切换组件隐藏状态 */
  function toggleHidden(id: string): void {
    const comp = findComponentById(id);
    if (!comp) return;
    setHidden(id, !comp.hidden);
  }

  /** 设置组件隐藏状态（显式赋值，供属性面板等需要直接设置的场景使用） */
  function setHidden(id: string, value: boolean): void {
    const comp = findComponentById(id);
    if (!comp) return;
    comp.hidden = value;
    pushHistory(value ? "隐藏组件" : "显示组件");
  }

  /** 添加组件（添加到根级或指定容器内） */
  function addComponent(component: Omit<ComponentSchema, "id">, parentId?: string, index?: number): string {
    const id = generateId();
    const newComponent: ComponentSchema = { ...deepClone(component), id };

    // 递归为子组件分配 ID（含插槽内预置的子组件）
    collectChildArrays(newComponent).forEach(({ children }) => {
      children.forEach(child => reassignIds(child));
    });

    if (parentId) {
      const parent = findComponentById(parentId);
      if (parent) {
        if (!parent.children) parent.children = [];
        if (index !== undefined && index >= 0 && index <= parent.children.length) {
          parent.children.splice(index, 0, newComponent);
        } else {
          parent.children.push(newComponent);
        }
      }
    } else {
      if (index !== undefined && index >= 0 && index <= pageSchema.value.components.length) {
        pageSchema.value.components.splice(index, 0, newComponent);
      } else {
        pageSchema.value.components.push(newComponent);
      }
    }

    pushHistory(`添加组件: ${getComponentDisplayName(component)}`);
    return id;
  }

  /** 删除组件 */
  function removeComponent(id: string): void {
    const { parent, index, childrenKey } = findComponentParent(id);
    if (parent && index >= 0) {
      // 用 filter 创建新数组替换 splice 原地修改，确保数组引用变化，
      // 使 vue-draggable 的 shallow watcher 能检测到变更并同步内部 Sortable 状态，
      // 防止删除后组件因 Sortable 残留状态被恢复
      const isRemovingFromRoot = parent === pageSchema.value.components;
      const newArray = parent.filter((_: ComponentSchema, i: number) => i !== index);

      if (isRemovingFromRoot) {
        pageSchema.value.components = newArray;
      } else if (childrenKey) {
        // 找到拥有此子数组的父组件，通过 childrenKey 赋值到正确的槽位
        const owner = findOwnerOfArray(parent);
        if (owner) {
          setSlotChildren(owner, childrenKey, newArray);
        } else {
          parent.length = 0;
          parent.push(...newArray);
        }
      } else {
        const owner = findComponentOwnerOfChildren(parent);
        if (owner) {
          owner.children = newArray;
        } else {
          parent.length = 0;
          parent.push(...newArray);
        }
      }

      // 如果删除的是当前选中的组件或其祖先，清除选中
      if (selectedComponentId.value && !findComponentById(selectedComponentId.value)) {
        selectedComponentId.value = null;
      }
      pushHistory("删除组件");
    }
  }

  /** 查找拥有指定数组引用的组件（用于整体替换数组引用） */
  function findOwnerOfArray(arr: ComponentSchema[]): ComponentSchema | null {
    function search(list: ComponentSchema[]): ComponentSchema | null {
      for (const comp of list) {
        const groups = collectChildArrays(comp);
        if (groups.some(group => group.children === arr)) return comp;
        for (const { children } of groups) {
          const found = search(children);
          if (found) return found;
        }
      }
      return null;
    }
    return search(pageSchema.value.components);
  }

  /** 查找拥有指定 children 数组引用的父组件（父级槽键未知时的兜底） */
  function findComponentOwnerOfChildren(children: ComponentSchema[]): ComponentSchema | null {
    function search(list: ComponentSchema[]): ComponentSchema | null {
      for (const comp of list) {
        for (const { children: nested } of collectChildArrays(comp)) {
          if (nested === children) return comp;
          const found = search(nested);
          if (found) return found;
        }
      }
      return null;
    }
    return search(pageSchema.value.components);
  }

  /**
   * 检查 targetId 是否是 sourceId 的子孙节点
   * 拖拽时用于避免将组件移动到自身后代中导致循环引用
   */
  function isDescendant(sourceId: string, targetId: string): boolean {
    const source = findComponentById(sourceId);
    if (!source || !source.children?.length) return false;
    for (const child of source.children) {
      if (child.id === targetId) return true;
      if (isDescendant(child.id, targetId)) return true;
    }
    return false;
  }

  /**
   * 移动组件（用于大纲树拖拽排序/层级调整）
   * 将 sourceId 组件移动到 targetId 组件的相对位置
   */
  function moveComponent(sourceId: string, targetId: string, position: "before" | "after" | "inside"): void {
    // 不能移动到自己
    if (sourceId === targetId) return;

    // 不能将组件移动到自己的子孙节点中（避免循环引用）
    if (isDescendant(sourceId, targetId)) return;

    // 1. 从原位置移除被拖拽的组件
    const { parent: sourceParent, index: sourceIndex } = findComponentParent(sourceId);
    if (!sourceParent || sourceIndex < 0) return;
    const [moved] = sourceParent.splice(sourceIndex, 1);

    // 2. 根据 position 插入到新位置
    if (targetId === PAGE_NODE_ID) {
      // 目标为页面根节点：统一追加到根级组件末尾
      pageSchema.value.components.push(moved);
    } else if (position === "inside") {
      // 插入到目标组件的 children 末尾
      const target = findComponentById(targetId);
      if (!target) {
        sourceParent.splice(sourceIndex, 0, moved);
        return;
      }
      if (!target.children) target.children = [];
      target.children.push(moved);
    } else {
      // before / after：插入到目标组件同级
      const { parent: targetParent, index: targetIndex } = findComponentParent(targetId);
      if (!targetParent || targetIndex < 0) {
        sourceParent.splice(sourceIndex, 0, moved);
        return;
      }
      const insertIndex = position === "before" ? targetIndex : targetIndex + 1;
      targetParent.splice(insertIndex, 0, moved);
    }

    pushHistory("移动组件");
  }

  /** 更新组件属性 */
  function updateComponentProps(id: string, props: Record<string, any>): void {
    const comp = findComponentById(id);
    if (comp) {
      comp.props = { ...comp.props, ...props };
      pushHistory("更新组件属性");
    }
  }

  /** 更新组件样式 */
  function updateComponentStyle(id: string, style: Record<string, any>): void {
    const comp = findComponentById(id);
    if (comp) {
      comp.style = { ...comp.style, ...style };
      pushHistory("更新组件样式");
    }
  }

  /** 更新组件基本信息（label, field 等） */
  function updateComponentInfo(id: string, info: Partial<ComponentSchema>): void {
    const comp = findComponentById(id);
    if (comp) {
      Object.assign(comp, info);
      pushHistory("更新组件信息");
    }
  }

  /** 复制组件 */
  function copyComponent(id: string): void {
    const comp = findComponentById(id);
    if (!comp) return;

    const { parent, index } = findComponentParent(id);
    if (!parent) return;

    // 深拷贝并重新分配 ID 和字段名
    const cloned = deepClone(comp);
    reassignIds(cloned);

    // 插入到原组件后面
    parent.splice(index + 1, 0, cloned);
    pushHistory(`复制组件: ${getComponentDisplayName(comp)}`);
  }

  /** 撤销 */
  function undo(): void {
    if (!canUndo.value) return;
    historyIndex.value--;
    const record = history.value[historyIndex.value];
    pageSchema.value = deepClone(record.snapshot);
    // 如果选中的组件已不存在，清除选中
    if (selectedComponentId.value && !findComponentById(selectedComponentId.value)) {
      selectedComponentId.value = null;
    }
    isDirty.value = true;
  }

  /** 重做 */
  function redo(): void {
    if (!canRedo.value) return;
    historyIndex.value++;
    const record = history.value[historyIndex.value];
    pageSchema.value = deepClone(record.snapshot);
    // 如果选中的组件已不存在，清除选中
    if (selectedComponentId.value && !findComponentById(selectedComponentId.value)) {
      selectedComponentId.value = null;
    }
    isDirty.value = true;
  }

  /** 清空画布 */
  function clearCanvas(): void {
    pageSchema.value.components = [];
    pageSchema.value.apis = [];
    selectedComponentId.value = null;
    clearApiCache();
    pushHistory("清空画布");
  }

  /** 设置设计器模式 */
  function setMode(newMode: DesignerMode): void {
    mode.value = newMode;
  }

  /** 设置设备类型 */
  function setDevice(newDevice: DeviceType): void {
    device.value = newDevice;
  }

  /** 设置设计器平台参数（由外部 prop 调用，只读不可切换） */
  function setDesignerPlatform(platform: DesignerPlatform): void {
    designerPlatform.value = platform;
    // 平台为单平台时，锁定 device 为对应值
    if (platform === "mobile") device.value = "mobile";
    else if (platform === "pc") device.value = "pc";
    // platform === "all" 时不改变 device，由用户切换
  }

  /** 设置字段来源模式 */
  function setFieldSourceMode(mode: "free" | "modelOnly"): void {
    fieldSourceMode.value = mode;
  }

  /** 按数据模型归一字典控件属性（不记录历史、不标记未保存：属于打开页面时的口径对齐） */
  function normalizeDictProps(fields: DataModel[]): number {
    if (!fields.length) return 0;
    // 字段索引：id → 字段（含子表字段）
    const fieldMap = new Map<string, DataModel>();
    const collectFields = (list: DataModel[]) => {
      for (const field of list) {
        fieldMap.set(String(field.id), field);
        if (field.children?.length) collectFields(field.children);
      }
    };
    collectFields(fields);

    let changed = 0;
    const walk = (components: ComponentSchema[]) => {
      for (const comp of components) {
        const field = comp.modelFieldId ? fieldMap.get(String(comp.modelFieldId)) : undefined;
        if (field && field.type === "CODE" && field.dictId) {
          // 与属性面板 supportsDictSource 同口径：组件配置了数据来源才消费字典
          const configs = componentRegistry.get(comp.type, designerPlatform.value)?.propConfigs ?? [];
          if (configs.some(config => config.name === "optionsDataSource")) {
            const props = comp.props ?? {};
            if (props.optionsDataSource !== "dict" || props.dictId !== field.dictId) {
              comp.props = { ...props, optionsDataSource: "dict", dictId: field.dictId };
              changed++;
            }
          }
        }
        collectChildArrays(comp).forEach(({ children }) => walk(children));
      }
    };
    walk(pageSchema.value.components);
    return changed;
  }

  /** 导入 Schema */
  function importSchema(schema: PageSchema): void {
    if (!schema || !Array.isArray(schema.components)) {
      console.warn("[Designer] importSchema: 无效的 Schema 格式");
      return;
    }
    // 保存当前选中的组件 ID
    const previousSelectedId = selectedComponentId.value;
    pageSchema.value = deepClone(schema);
    // 尝试恢复选中状态：如果之前选中的组件在新 Schema 中仍然存在，则保持选中
    if (previousSelectedId) {
      // 需要在新 Schema 中查找该组件是否存在
      const componentExists = findComponentInTree(previousSelectedId, pageSchema.value.components);
      if (componentExists) {
        selectedComponentId.value = previousSelectedId;
      } else {
        selectedComponentId.value = null;
      }
    } else {
      selectedComponentId.value = null;
    }
    pushHistory("导入 Schema");
  }

  /** 在组件树中查找指定 ID 的组件（用于 importSchema 时恢复选中） */
  function findComponentInTree(id: string, components: ComponentSchema[]): boolean {
    for (const comp of components) {
      if (comp.id === id) return true;
      for (const { children } of collectChildArrays(comp)) {
        if (findComponentInTree(id, children)) return true;
      }
    }
    return false;
  }

  /** 导出 Schema（返回深拷贝） */
  function exportSchema(): PageSchema {
    return deepClone(pageSchema.value);
  }

  /** 通过 JSON 字符串导入 */
  function importFromJSON(json: string): boolean {
    try {
      const schema = JSON.parse(json) as PageSchema;
      if (!Array.isArray(schema.components)) {
        console.warn("[Designer] importFromJSON: JSON 格式校验失败");
        return false;
      }
      importSchema(schema);
      return true;
    } catch (e) {
      console.warn("[Designer] importFromJSON: JSON 解析失败", e);
      return false;
    }
  }

  /** 导出为 JSON 字符串 */
  function exportToJSON(): string {
    return JSON.stringify(exportSchema(), null, 2);
  }

  /** 清理无效配置（如数据源为接口时删除静态数据等），返回被清理的组件数量 */
  function cleanInvalidConfig(): number {
    const count = countCleanedComponents(pageSchema.value);
    if (count === 0) return 0;
    const { cleaned } = cleanPageSchema(pageSchema.value);
    pushHistory("清除无效配置");
    importSchema(cleaned);
    return count;
  }

  // ============ 返回响应式上下文 ============
  // 使用 reactive() 包装，使 Ref/ComputedRef 自动解包，
  // 保持与原 Pinia store 完全一致的 API 访问方式（designerStore.pageSchema 直接取值）
  return reactive({
    // 状态
    pageSchema,
    selectedComponentId,
    mode,
    device,
    designerPlatform,
    fieldSourceMode,
    isDirty,
    history,
    historyIndex,
    // 计算属性
    selectedComponent,
    canUndo,
    canRedo,
    // 方法
    generateId,
    initDesigner,
    selectComponent,
    addComponent,
    removeComponent,
    moveComponent,
    isDescendant,
    updateComponentProps,
    updateComponentStyle,
    updateComponentInfo,
    copyComponent,
    undo,
    redo,
    clearCanvas,
    setMode,
    setDevice,
    setDesignerPlatform,
    setFieldSourceMode,
    normalizeDictProps,
    importSchema,
    exportSchema,
    importFromJSON,
    exportToJSON,
    cleanInvalidConfig,
    pushHistory,
    findComponentPath,
    isComponentLocked,
    toggleLock,
    toggleHidden,
    setHidden,
    // 内部标志
    _labelChildJustSelected
  }) as unknown as DesignerContext;
}

/**
 * 注入设计器上下文
 * 在设计器子组件中调用，获取由父级 useDesignerInstance + provide 提供的状态
 * 必须在设计器组件树内使用，否则抛出错误
 */
export function useDesigner(): DesignerContext {
  const context = inject(DESIGNER_INJECTION_KEY);
  if (!context) {
    throw new Error("useDesigner must be used within a designer component");
  }
  return context;
}
