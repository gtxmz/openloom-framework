<template>
  <div
    class="schema-drop-zone"
    :class="[isDesign ? `schema-drop-zone--${kind}` : 'schema-drop-zone--render', { 'is-empty': isDesign && !children.length }]"
    :data-drop-zone="zone"
  >
    <template v-if="isDesign">
      <draggable
        :list="children"
        :group="dragGroup"
        :animation="200"
        item-key="id"
        class="schema-drop-zone__list"
        :data-container-type="containerType"
        ghost-class="ghost-item"
        :move="handleDragMove"
        @add="onChildAdd"
        @sort="onSort"
      >
        <template #item="{ element }">
          <span
            class="schema-drop-zone__item"
            :class="{ 'is-selected': designerContext?.selectedComponentId === element.id }"
            @click.stop="designerContext?.selectComponent(element.id)"
          >
            <ComponentRenderer :schema="element" mode="design" />
            <span
              v-if="designerContext?.selectedComponentId === element.id"
              class="schema-drop-zone__remove"
              @mousedown.stop
              @click.stop="removeChild(element.id)"
            >
              <Icon icon="ep:delete" width="13" />
            </span>
          </span>
        </template>
      </draggable>
      <span v-if="!children.length" class="schema-drop-zone__hint">{{ hintText }}</span>
    </template>

    <template v-else>
      <component
        :is="renderer"
        v-for="child in children"
        :key="child.id"
        :schema="resolveRenderSchema(child)"
        :mode="runtimeMode"
        :cell="cellContext"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, inject, type Component } from "vue";
import draggable from "vuedraggable-es";
import { Icon } from "@iconify/vue/offline";
import { DESIGNER_INJECTION_KEY } from "../../hooks/useDesigner";
import { handleDragMove } from "../../components/dragRules";
import { collectChildArrays, ensureSlotChildren, getSlotChildren, toSlotArrayKey } from "../../utils/componentSlots";
import type { ComponentSchema } from "../../types";
import { ONLINE_HOST_DESIGN_KEY } from "../hostContext";

defineOptions({ name: "SchemaDropZoneBase", inheritAttrs: true });

const props = withDefaults(
  defineProps<{
    /** 落区键：子组件存于 schema.slots[zone] */
    zone: string;
    /** 拖放白名单：generic=普通容器；toolbar=明细工具栏；column=明细列 */
    kind?: "generic" | "toolbar" | "column";
    /** 是否允许多个子组件 */
    multiple?: boolean;
    /** 空态占位提示 */
    placeholder?: string;
    /** 运行态渲染器（PC / 移动端由外层薄壳注入） */
    renderer: Component;
    /** 明细行上下文（运行态） */
    row?: Record<string, any>;
    rowIndex?: number;
    rows?: any[];
    /** 明细列字段（运行态） */
    field?: string;
    /** 运行态渲染前对子 schema 做浅合并（单元格级 disabled/readonly 覆盖等） */
    schemaPatch?: (schema: ComponentSchema) => ComponentSchema;
  }>(),
  { kind: "generic", multiple: true, placeholder: "" }
);

/** 在线组件宿主上下文：schema / mode / device */
const hostContext = inject(ONLINE_HOST_DESIGN_KEY, null);
/** 设计器上下文：选中、历史、删除后回选父组件 */
const designerContext = inject(DESIGNER_INJECTION_KEY, null);

/** 设计态渲染递归子组件，与 SchemaCellRenderer 同源 */
const ComponentRenderer = defineAsyncComponent(() => import("../../materials/ComponentRenderer.vue"));

const hostSchema = computed<ComponentSchema | undefined>(() => hostContext?.value.schema);

/** 当前模式：优先宿主上下文，缺省按运行态 */
const currentMode = computed(() => hostContext?.value.mode ?? "render");
const isDesign = computed(() => currentMode.value === "design");
const runtimeMode = computed<"preview" | "render">(() => (currentMode.value === "preview" ? "preview" : "render"));

/** 落区子组件（设计态直接引用 schema.slots[zone] 供 draggable 原地修改，运行态只读不写） */
const children = computed<ComponentSchema[]>(() => {
  const schema = hostSchema.value;
  if (!schema) return [];
  const key = toSlotArrayKey(props.zone);
  return isDesign.value ? ensureSlotChildren(schema, key) : (getSlotChildren(schema, key) ?? []);
});

/** 拖拽白名单：明细工具栏/列复用内置动态行的放置规则 */
const containerType = computed(() => {
  if (props.kind === "toolbar") return "dynamicRowsToolbar";
  if (props.kind === "column") return "dynamicRowsColumn";
  return hostSchema.value?.type ?? "onlineDropZone";
});

/** 固定的 group 对象：避免每次渲染新引用导致 vuedraggable 重复初始化 */
const dragGroup = {
  name: "designer",
  put: () => props.multiple || children.value.length === 0
};

const hintText = computed(() => {
  if (props.placeholder) return props.placeholder;
  if (props.kind === "toolbar") return "拖入组件到工具栏";
  if (props.kind === "column") return "拖入组件到此列";
  return "拖入组件到此区域";
});

/** 运行态单元格上下文：交给 SchemaCellRenderer 建立行数据与表单校验上下文 */
const cellContext = computed(() => {
  if (!props.row) return undefined;
  return {
    rows: props.rows ?? [],
    row: props.row,
    rowIndex: props.rowIndex ?? 0,
    field: props.field ?? "",
    containerId: hostSchema.value?.id ?? ""
  };
});

/** 运行态渲染 schema：设计态保持原样（编辑器里看到的就是真实子组件） */
function resolveRenderSchema(child: ComponentSchema): ComponentSchema {
  if (isDesign.value || !props.schemaPatch) return child;
  return props.schemaPatch(child) ?? child;
}

/** 在页面树中按 id 查找组件（用于对比历史快照定位新拖入项） */
function findComponentInTree(list: ComponentSchema[], id: string): ComponentSchema | null {
  for (const comp of list) {
    if (comp.id === id) return comp;
    for (const { children: nested } of collectChildArrays(comp)) {
      const found = findComponentInTree(nested, id);
      if (found) return found;
    }
  }
  return null;
}

/** 拖入完成：记录历史并选中新组件（与内置容器同口径） */
function onChildAdd() {
  if (!designerContext) return;
  designerContext.pushHistory("添加组件");
  const index = designerContext.historyIndex;
  if (index <= 0) return;
  const prevSnapshot = designerContext.history[index - 1].snapshot;
  const prevContainer = findComponentInTree(prevSnapshot.components, hostSchema.value?.id ?? "");
  const prevChildren = prevContainer ? getSlotChildren(prevContainer, toSlotArrayKey(props.zone)) : undefined;
  const prevIds = new Set((prevChildren ?? []).map(child => child.id));
  const newChild = children.value.find(child => !prevIds.has(child.id));
  if (newChild) designerContext.selectComponent(newChild.id);
}

/** 落区内排序单独记一条历史 */
function onSort() {
  designerContext?.pushHistory("调整插槽顺序");
}

/** 移除子组件：清空选中的子组件时回选父组件 */
function removeChild(id: string) {
  const list = children.value;
  const index = list.findIndex(child => child.id === id);
  if (index < 0) return;
  list.splice(index, 1);
  if (designerContext?.selectedComponentId === id) {
    designerContext.selectComponent(hostSchema.value?.id ?? null);
  }
  designerContext?.pushHistory("删除组件");
}
</script>

<style scoped>
.schema-drop-zone {
  min-width: 0;
}

.schema-drop-zone--render {
  display: contents;
}

.schema-drop-zone--generic,
.schema-drop-zone--toolbar,
.schema-drop-zone--column {
  /* 设计态外层 OnlineRenderer 禁止交互，落区需重新开启指针事件才能接收拖放 */
  pointer-events: auto;
  position: relative;
  min-height: 36px;
  padding: 2px;
  border: 1px dashed transparent;
  border-radius: 4px;
  transition: border-color 0.15s;
}

.schema-drop-zone--generic:hover,
.schema-drop-zone--toolbar:hover,
.schema-drop-zone--column:hover,
.schema-drop-zone.is-empty {
  border-color: var(--el-color-primary-light-5, #a0cfff);
  background: var(--el-color-primary-light-9, #ecf5ff);
}

.schema-drop-zone__list {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  min-width: 12px;
  min-height: 16px;
}

.schema-drop-zone--column .schema-drop-zone__list {
  flex-direction: column;
  align-items: stretch;
}

.schema-drop-zone__item {
  position: relative;
  display: inline-flex;
  align-items: center;
  min-width: 0;
  padding: 1px 3px;
  border: 1px solid transparent;
  border-radius: 3px;
  cursor: move;
}

.schema-drop-zone__item.is-selected {
  border-color: var(--el-color-primary, #409eff);
  background: var(--el-color-primary-light-9, #ecf5ff);
}

.schema-drop-zone__remove {
  position: absolute;
  top: -10px;
  right: -10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  color: #fff;
  background: var(--el-color-danger, #f56c6c);
  border-radius: 50%;
  cursor: pointer;
  z-index: 2;
}

.schema-drop-zone__hint {
  display: block;
  padding: 4px 6px;
  color: var(--el-text-color-placeholder, #a8abb2);
  font-size: 12px;
  line-height: 1.4;
  text-align: center;
  white-space: nowrap;
}
</style>
