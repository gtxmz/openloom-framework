<template>
  <div :class="['tree-wrapper', { 'is-design': mode === 'design', 'is-fill': isFillHeight, 'is-fit-width': fitContentWidth }]" :style="style">
    <template v-if="!loading">
      <div v-if="showSearch || showExpandToolbar" class="tree-toolbar">
        <el-input
          v-if="showSearch"
          v-model="filterText"
          clearable
          :placeholder="searchPlaceholder"
          class="tree-filter-input"
        />
        <el-dropdown v-if="showExpandToolbar" trigger="click" @command="onToolbarCommand">
          <el-icon size="20" class="tree-more"><More /></el-icon>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="expand">展开全部</el-dropdown-item>
              <el-dropdown-item command="collapse">折叠全部</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
      <el-scrollbar :style="scrollbarStyle">
        <el-tree
          ref="treeRef"
          v-bind="treeProps"
          :filter-node-method="filterNode"
          v-on="eventHandlers"
        />
      </el-scrollbar>
    </template>
    <el-skeleton v-else :rows="4" animated />
  </div>
</template>

<script setup lang="ts">
import { computed, h, inject, onMounted, ref, watch, type Ref } from "vue";
import { More } from "@element-plus/icons-vue";
import IconValue from "@/components/IconValue/index.vue";
import type { TreeInstance } from "element-plus";
import type { ComponentSchema, PageSchema, ApiDefinition } from "../../types";
import { executeApi } from "../../hooks/useApiExecutor";
import { createComponentAPI } from "../../hooks/useComponentAPI";
import { useCurrentDevice } from "../../hooks/useDesigner";
import http from "@/api";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

defineEmits(["update:modelValue"]);

// ============================================================
// 注入设计器上下文
// ============================================================
const pageSchema = inject<Ref<PageSchema>>("designerPageSchema", undefined!);
const formData = inject<Record<string, any>>("designerFormData", undefined!);
const setField = inject<(field: string, value: any) => void>("designerSetField", undefined!);
// 当前渲染设备（mobile 时 api.message/dialog/notify 使用 Vant）
const currentDevice = useCurrentDevice();

const p = computed(() => props.schema.props || {});

// ============================================================
// 数据源处理
// ============================================================
const dataSourceType = computed(() => p.value.dataSourceType || "static");
const staticData = computed(() => p.value.data || []);
const apiData = ref<any[]>([]);
const loading = ref(false);

/** 从全局接口管理中查找并执行接口 */
async function fetchApiData() {
  if (props.mode === "design") return staticData.value;

  const apiId = p.value.apiId;
  if (!apiId) return staticData.value;

  const apis = pageSchema?.value?.apis || [];
  const apiDef = apis.find((a: ApiDefinition) => a.id === apiId);
  if (!apiDef) return [];

  loading.value = true;
  try {
    const realFormData = formData || {};
    const compAPI = createComponentAPI(
      pageSchema?.value ?? ({} as PageSchema),
      realFormData,
      null,
      setField,
      () => currentDevice.value
    );
    const res = await executeApi(apiDef, {
      formData: realFormData,
      api: compAPI,
      http,
      globalApiCacheDuration: pageSchema?.value?.globalApiCacheDuration
    });

    // 提取数据列表
    const dataField = p.value.dataField || "data";
    let listData = res;
    if (dataField && dataField.trim()) {
      const paths = dataField.split(".");
      for (const path of paths) {
        listData = listData?.[path];
      }
    }
    return Array.isArray(listData) ? listData : [];
  } catch (err) {
    console.error("树形控件接口数据加载失败:", err);
    return [];
  } finally {
    loading.value = false;
  }
}

/** 加载数据 */
async function loadData() {
  if (dataSourceType.value === "api") {
    apiData.value = await fetchApiData();
  }
}

/** "全部"节点（数据顶部插入，参考 TreeFilter）：复选框模式下不插；存量组件 props 无该键按默认开启处理 */
const allNodeData = computed<Record<string, any> | null>(() => {
  if (p.value.showAllNode === false || p.value.showCheckbox === true) return null;
  const nodeKey = p.value.nodeKey || "id";
  const labelKey = p.value.labelKey || "label";
  return { [nodeKey]: "", [labelKey]: p.value.allNodeLabel || "全部" };
});

/** 最终传给 el-tree 的 data */
const treeData = computed(() => {
  const base = dataSourceType.value === "api" ? apiData.value : staticData.value;
  if (!allNodeData.value) return base;
  const list = Array.isArray(base) ? base : [];
  return [allNodeData.value, ...list];
});

// 监听数据源类型和 apiId 变化，重新加载
watch(
  () => [dataSourceType.value, p.value.apiId],
  () => loadData(),
  { immediate: false }
);

// 预览/渲染模式挂载时自动加载
onMounted(() => {
  if (props.mode !== "design" && dataSourceType.value === "api") {
    const requestAuto = p.value.requestAuto !== false; // 默认 true
    if (requestAuto) loadData();
  }
});

// ============================================================
// 过滤 / 展开折叠（参考 TreeFilter/index.vue）
// ============================================================
const showSearch = computed(() => p.value.showSearch !== false); // 默认 true
const searchPlaceholder = computed(() => p.value.searchPlaceholder || "输入关键字进行过滤");
const showExpandToolbar = computed(() => p.value.showExpandToolbar !== false); // 默认 true

// 贴合最宽行：开启后树实宽贴合最宽节点（文字不截断），超宽由内部 el-scrollbar 横向滚动
// 存量组件 props 无该键按默认开启处理（与 propConfig.defaultValue 一致）
const fitContentWidth = computed(() => p.value.fitContentWidth !== false);

// 留空或 100% 视为撑满模式：wrapper 纵向 flex 撑满父容器，滚动区占满剩余空间
const isFillHeight = computed(() => {
  const h = p.value.height;
  const s = h === undefined || h === null ? "" : String(h).trim();
  return s === "" || s === "100%";
});

const scrollbarStyle = computed<Record<string, any>>(() => {
  if (isFillHeight.value) return { flex: "1 1 auto", minHeight: 0 };
  const h = p.value.height;
  return { height: typeof h === "number" ? h + "px" : String(h) };
});

const treeRef = ref<TreeInstance>();
const filterText = ref("");
watch(filterText, val => {
  treeRef.value?.filter(val);
});

// 过滤：命中节点自身或其任一祖先的 label 即保留；"全部"节点恒显（保证任意状态可取消选择）
const filterNode = (value: string, data: { [key: string]: any }, node: any) => {
  if (!value) return true;
  if (allNodeData.value && data === allNodeData.value) return true;
  let parentNode = node.parent;
  const labelKey = p.value.labelKey || "label";
  let labels = [node.data?.[labelKey] ?? node.label];
  let level = 1;
  while (level < node.level) {
    labels = [...labels, parentNode.data?.[labelKey] ?? parentNode.label];
    parentNode = parentNode.parent;
    level++;
  }
  return labels.some(label => String(label ?? "").indexOf(value) !== -1);
};

// 切换全部树节点的展开/折叠状态
const toggleTreeNodes = (isExpand: boolean) => {
  const nodes = (treeRef.value?.store as any)?.nodesMap;
  if (!nodes) return;
  for (const node in nodes) {
    if (Object.prototype.hasOwnProperty.call(nodes, node)) {
      nodes[node].expanded = isExpand;
    }
  }
};

// 工具栏下拉命令 → 展开/折叠全部
const onToolbarCommand = (command: string) => {
  toggleTreeNodes(command === "expand");
};

// 图标值（iconify / 自定义 SVG / Vant）包成组件，交给 el-tree icon 位替换展开/折叠箭头
const treeIcon = computed(() => {
  const name = p.value.icon;
  if (!name || typeof name !== "string") return undefined;
  return () => h(IconValue, { icon: name });
});

// ============================================================
// el-tree props 组装
// ============================================================
const treeProps = computed(() => {
  const {
    data,
    dataSourceType: _ds,
    apiId,
    dataField,
    requestAuto,
    labelKey,
    childrenKey,
    icon,
    showSearch: _ss,
    searchPlaceholder: _sp,
    showExpandToolbar: _st,
    fitContentWidth: _fc,
    height: _h,
    showAllNode: _sa,
    allNodeLabel: _al,
    ...rest
  } = p.value;
  const result: Record<string, any> = {
    ...rest,
    data: treeData.value,
    // 存量组件 props 无该键时按默认开启处理（与 propConfig.defaultValue 一致）
    highlightCurrent: rest.highlightCurrent !== false,
    props: {
      label: labelKey || "label",
      children: childrenKey || "children"
    }
  };
  if (treeIcon.value) {
    result.icon = treeIcon.value;
  }
  return result;
});

// 暴露 loadData / filter / toggleTreeNodes 供外部事件调用
defineExpose({ loadData, toggleTreeNodes, filter: (v: string) => treeRef.value?.filter(v) });
</script>

<style scoped lang="scss">
.tree-wrapper {
  // 作为 flex/grid 子项时可被约束到父容器宽度，超宽内容交给内部 el-scrollbar 横向滚动
  min-width: 0;
}

// 开启「贴合最宽行」：树实宽=最宽行，超宽由外层 el-scrollbar 横向滚动。
// min-width:max-content 的内联尺寸计算不受 EP .el-tree-node__children{overflow:hidden}
// 对嵌套节点溢出的裁剪影响，宽度足够后该裁剪自然不再触发
.tree-wrapper.is-fit-width :deep(.el-tree) {
  min-width: max-content;
}

.tree-wrapper.is-design {
  pointer-events: none;
}

.tree-wrapper.is-fill {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;

  .tree-toolbar {
    flex: none;
  }
}

.tree-toolbar {
  display: flex;
  align-items: center;
  gap: var(--element-spacing);
  margin-bottom: var(--element-spacing);

  .tree-filter-input {
    flex: 1;
  }

  .tree-more {
    cursor: pointer;
    transform: rotate(90deg);
  }
}

// 当前节点高亮（参考 TreeFilter/index.scss，仅在 highlight-current 开启时生效）
:deep(.el-tree--highlight-current) {
  .el-tree-node.is-current > .el-tree-node__content {
    background-color: var(--el-color-primary);
    border-radius: 3px;

    .el-tree-node__label,
    .el-tree-node__expand-icon {
      color: white;
    }

    .is-leaf {
      color: transparent;
    }
  }
}
</style>
