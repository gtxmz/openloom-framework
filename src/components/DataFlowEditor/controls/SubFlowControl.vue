<template>
  <div class="df-subflow-control">
    <div class="df-subflow-control__summary">
      <Icon class="df-subflow-control__icon" icon="carbon:repeat" width="16" height="16" />
      <span class="df-subflow-control__text">{{ summary }}</span>
    </div>
    <el-tooltip :content="editTip" placement="top">
      <span class="df-subflow-control__btn-wrap">
        <el-button
          :disabled="disabled || depthLimitReached"
          :loading="loadingNodeTypes"
          plain
          type="primary"
          @click="openEditor"
        >
          编辑内部流程
        </el-button>
      </span>
    </el-tooltip>
    <SubFlowEditorDialog
      v-if="editorVisible"
      v-model:visible="editorVisible"
      :datasources="datasources"
      :definition="modelValue"
      :depth="depth"
      :node-types="subNodeTypes"
      @save="onSave"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { Icon } from "@iconify/vue/offline";
import { dataFlow } from "@/api/modules/system/dataFlow";
import SubFlowEditorDialog from "../panels/SubFlowEditorDialog.vue";
import type { DfDefinition, DfNodeTypeMeta } from "../types/meta";

/**
 * 子流程控件（subflow）：展示内部流程摘要 + 「编辑内部流程」按钮，弹窗内嵌数据流编辑器。
 *
 * 节点库按 TASK 场景拉取并剔除「接口输出」；嵌套深度由父级透传（根画布 0），达到 3 层后禁用编辑。
 */
defineOptions({ name: "DataFlowSubFlowControl" });

const MAX_DEPTH = 3;

const props = withDefaults(
  defineProps<{
    /** 子流程定义（nodes/edges/failurePolicy） */
    modelValue?: Record<string, any> | null;
    /** 数据源候选 */
    datasources?: Array<{ name: string; label?: string; dbType?: string }>;
    /** 当前容器所在嵌套深度（根画布为 0） */
    depth?: number;
    /** 只读 */
    disabled?: boolean;
  }>(),
  {
    modelValue: null,
    datasources: () => [],
    depth: 0,
    disabled: false
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: Record<string, any>): void;
}>();

const summary = computed(() => {
  const nodes = Array.isArray(props.modelValue?.nodes) ? props.modelValue.nodes.length : 0;
  const edges = Array.isArray(props.modelValue?.edges) ? props.modelValue.edges.length : 0;
  if (!nodes) return "尚未编排内部流程";
  return `${nodes} 个节点 · ${edges} 条连线`;
});

const depthLimitReached = computed(() => (props.depth ?? 0) >= MAX_DEPTH);
const editTip = computed(() =>
  depthLimitReached.value ? `内部流程最多嵌套 ${MAX_DEPTH} 层，当前已达上限` : "在弹窗画布中编排内部流程"
);

const editorVisible = ref(false);
const loadingNodeTypes = ref(false);
const subNodeTypes = ref<DfNodeTypeMeta[]>([]);
/** 子流程节点库缓存（同一次会话内元数据不变；已剔除接口输出） */
let cachedNodeTypes: DfNodeTypeMeta[] | null = null;

const loadSubNodeTypes = async (): Promise<DfNodeTypeMeta[]> => {
  if (cachedNodeTypes) return cachedNodeTypes;
  const res = await dataFlow().nodeTypes("TASK");
  cachedNodeTypes = (res.data ?? []).filter(meta => meta.type !== "builtin:apiOut");
  return cachedNodeTypes;
};

const openEditor = async () => {
  if (props.disabled || depthLimitReached.value || loadingNodeTypes.value) return;
  loadingNodeTypes.value = true;
  try {
    subNodeTypes.value = await loadSubNodeTypes();
    editorVisible.value = true;
  } finally {
    loadingNodeTypes.value = false;
  }
};

const onSave = (definition: DfDefinition) => {
  emit("update:modelValue", definition as Record<string, any>);
};
</script>

<style scoped lang="scss">
.df-subflow-control {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.df-subflow-control__summary {
  display: flex;
  gap: 6px;
  align-items: baseline;
  min-width: 0;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.df-subflow-control__icon {
  flex: none;
  color: var(--el-color-primary);
  transform: translateY(2px);
}

.df-subflow-control__text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 包一层 span：禁用态按钮自身不触发鼠标事件，tooltip 需要外层节点承接 hover */
.df-subflow-control__btn-wrap {
  display: inline-flex;
  align-self: flex-start;
}
</style>
