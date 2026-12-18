<template>
  <!-- 设计模式：画布 CanvasItem 容器拖拽区通过插槽注入 -->
  <slot v-if="isDesign" />
  <!-- 预览/渲染模式：按数据数组循环克隆模板子组件 -->
  <div v-else class="loop-container" :style="style">
    <div v-if="loading" class="loop-loading">加载中...</div>
    <div v-else-if="!displayData.length" class="loop-empty">暂无数据</div>
    <!-- 按数据数组循环，每个数据项克隆所有模板子组件 -->
    <template v-for="(item, index) in displayData" :key="index">
      <LoopCellWrapper
        v-for="child in templateChildren"
        :key="`${child.id}__${index}`"
        :rows="displayData"
        :row-model="item"
        :row-index="Number(index)"
        :field="child.field || ''"
        :container-id="schema.id"
        :child-id="child.id"
      >
        <ComponentRenderer
          :schema="cloneChild(child, Number(index))"
          :mode="mode"
          :model-value="child.field ? item[child.field] : undefined"
          @update:model-value="val => onCellUpdate(item, child.field, val)"
        />
      </LoopCellWrapper>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, onMounted, ref, watch, defineAsyncComponent, type Ref } from "vue";
import type { ComponentSchema, PageSchema, ApiDefinition } from "../../types";
import { executeApi } from "../../hooks/useApiExecutor";
import { createComponentAPI } from "../../hooks/useComponentAPI";
import { useCurrentDevice } from "../../hooks/useDesigner";
import { deepClone } from "@/utils/dataUtil";
import LoopCellWrapper from "./LoopCellWrapper.vue";
import http from "@/api";

// 异步加载避免与 ComponentRenderer 循环引用
const ComponentRenderer = defineAsyncComponent(() => import("../ComponentRenderer.vue"));

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

const emit = defineEmits(["update:modelValue"]);

const isDesign = computed(() => props.mode === "design");
const p = computed(() => props.schema.props || {});

// inject 设计器上下文
const pageSchema = inject<Ref<PageSchema>>("designerPageSchema", undefined!);
const formData = inject<Record<string, any>>("designerFormData", undefined!);
const setField = inject<(field: string, value: any) => void>("designerSetField", undefined!);
const currentDevice = useCurrentDevice();

// 模板子组件（设计态拖入的所有 children）
const templateChildren = computed(() => props.schema.children || []);

// ============================================================
// 数据源处理
// ============================================================
const dataSourceType = computed(() => p.value.dataSourceType || "static");
// 接口模式加载的数据
const data = ref<any[]>([]);
const loading = ref(false);
// 静态数据（设计态在属性面板 json 编辑器中配置）
const staticData = computed(() => p.value.data || []);
// 展示数据：静态模式直接用配置数据，接口模式用加载结果
const displayData = computed(() => (dataSourceType.value === "api" ? data.value : staticData.value));

async function loadData() {
  if (dataSourceType.value !== "api") return;
  if (isDesign.value) return;
  const apiId = p.value.apiId;
  if (!apiId) return;
  const apis = pageSchema?.value?.apis || [];
  const apiDef = apis.find((a: ApiDefinition) => a.id === apiId);
  if (!apiDef) return;
  loading.value = true;
  try {
    const compAPI = createComponentAPI(
      pageSchema?.value ?? ({} as PageSchema),
      formData || {},
      null,
      setField,
      () => currentDevice.value
    );
    const res = await executeApi(apiDef, {
      formData: formData || {},
      api: compAPI,
      http,
      globalApiCacheDuration: pageSchema?.value?.globalApiCacheDuration
    });
    // dataField 路径解析
    let list = res;
    const df = p.value.dataField?.trim();
    if (df) {
      for (const key of df.split(".")) list = list?.[key];
    } else {
      list = (res as any)?.data ?? res;
    }
    data.value = Array.isArray(list) ? list : [];
    props.eventHandlers?.dataLoad?.(data.value);
  } catch (e) {
    console.error("[loopContainer] 数据加载失败:", e);
    data.value = [];
  } finally {
    loading.value = false;
  }
}

// 数据源/接口变化时重新加载
watch(
  () => [dataSourceType.value, p.value.apiId],
  () => loadData()
);
// 数据数组（初始静态数据/接口加载完成/数据变动）同步到 formData；immediate 保证预览初始即写入静态数据
watch(displayData, () => syncFormData(), { immediate: true });
// 运行态自动加载
onMounted(() => {
  if (p.value.requestAuto !== false) loadData();
});

/** 单元格值更新回调：写入当前行数据并同步到 formData（不写入根部，由 LoopCellWrapper 拦截 setField） */
function onCellUpdate(item: Record<string, any>, field: string | undefined, value: any) {
  if (!field) return;
  item[field] = value;
  syncFormData();
}

/** 同步循环容器数据到 formData[field]（如 field=loop → formData.loop = [{f1: xxx}, ...]） */
function syncFormData() {
  // 设计态无需同步 formData（设计态仅编辑模板，formData 为设计器测试数据）
  if (isDesign.value) return;
  if (props.schema.field) {
    setField?.(props.schema.field, displayData.value);
  }
  emit("update:modelValue", displayData.value);
}

defineExpose({ loadData, data });

// 深克隆子组件模板（深克隆避免嵌套子组件共享引用）
function cloneChild(child: ComponentSchema, index: number): ComponentSchema {
  const cloned = deepClone(child);
  cloned.id = `${child.id}__loop_${index}`; // 稳定唯一ID，数据刷新时key不变
  return cloned;
}
</script>

<style scoped>
.loop-container {
  width: 100%;
}
.loop-loading,
.loop-empty {
  padding: 24px;
  text-align: center;
  color: #909399;
  font-size: 13px;
}
</style>
