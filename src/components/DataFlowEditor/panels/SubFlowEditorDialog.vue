<template>
  <el-dialog
    v-model="visible"
    append-to-body
    class="df-subflow-dialog"
    destroy-on-close
    fullscreen
    title="编辑内部流程"
    :close-on-click-modal="false"
    @closed="onClosed"
  >
    <div class="df-subflow__body">
      <DataFlowEditor
        v-if="editorReady"
        ref="editorRef"
        :datasources="datasources"
        :model-value="draft"
        :nest-depth="depth + 1"
        :node-types="nodeTypes"
        scene="TASK"
        @help="openNodeHelp"
      />
      <div v-else class="df-subflow__loading">子流程编辑器加载中…</div>
    </div>
    <!-- 节点使用帮助：子流程内同样可按当前节点打开 -->
    <DataFlowHelpDrawer v-model="helpVisible" scene="TASK" :initial-type="helpType" />
    <template #footer>
      <span class="df-subflow__hint">内部流程不支持「接口输出」节点；循环结束后「完成」锚点输出处理后的全部行；未接线的节点自动接收当前循环行（可用 item/index），可直接放入 Java 脚本逐行处理</span>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" @click="confirm">保存</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import DataFlowHelpDrawer from "../help/DataFlowHelpDrawer.vue";
import type { DfDefinition, DfNodeTypeMeta } from "../types/meta";

/**
 * 循环容器内部流程编辑弹窗：全屏内嵌一个数据流编辑器实例（异步组件，避免与 DataFlowEditor 形成循环依赖）。
 *
 * 子流程场景固定 TASK（禁「接口输出」），保存时先做本地校验；嵌套层数由父级透传的 depth 控制。
 */
defineOptions({ name: "DataFlowSubFlowDialog" });

// 异步引入，打破 DataFlowEditor → NodePropertyForm → SubFlowControl → 本弹窗 → DataFlowEditor 的循环依赖
const DataFlowEditor = defineAsyncComponent(() => import("../index.vue"));

const props = withDefaults(
  defineProps<{
    /** 是否显示 */
    visible?: boolean;
    /** 子流程定义（nodes/edges/failurePolicy） */
    definition?: Record<string, any> | null;
    /** 子流程可用节点元数据（已剔除接口输出） */
    nodeTypes: DfNodeTypeMeta[];
    /** 数据源候选 */
    datasources?: Array<{ name: string; label?: string; dbType?: string }>;
    /** 当前容器所在嵌套深度（根画布为 0） */
    depth?: number;
  }>(),
  {
    visible: false,
    definition: null,
    datasources: () => [],
    depth: 0
  }
);

const emit = defineEmits<{
  (e: "update:visible", value: boolean): void;
  (e: "save", value: DfDefinition): void;
}>();

const visible = computed({
  get: () => props.visible,
  set: value => emit("update:visible", value)
});

const editorRef = ref<InstanceType<typeof DataFlowEditor> | null>(null);
const editorReady = computed(() => props.nodeTypes.length > 0);

/** 节点使用帮助抽屉（定位到当前选中节点） */
const helpVisible = ref(false);
const helpType = ref<string | null>(null);
const openNodeHelp = (type: string) => {
  helpType.value = type;
  helpVisible.value = true;
};

/** 打开时的子定义深拷贝（编辑器内修改不直接污染节点配置） */
const draft = ref<DfDefinition>({ nodes: [], edges: [] });

const cloneDefinition = (source?: Record<string, any> | null): DfDefinition => {
  if (!source) return { nodes: [], edges: [] };
  try {
    const cloned = JSON.parse(JSON.stringify(source)) as DfDefinition;
    return { ...cloned, nodes: cloned.nodes ?? [], edges: cloned.edges ?? [] };
  } catch {
    return { nodes: [], edges: [] };
  }
};

watch(
  () => props.visible,
  value => {
    if (value) draft.value = cloneDefinition(props.definition);
  },
  { immediate: true }
);

const onClosed = () => {
  draft.value = { nodes: [], edges: [] };
};

const confirm = () => {
  const definition = editorRef.value?.getDefinition?.();
  if (!definition) return;
  if (!definition.nodes?.length) {
    ElMessage.warning("内部流程不能为空，请先从左侧节点库拖入节点");
    return;
  }
  const localError = editorRef.value?.validate?.() ?? "";
  if (localError) {
    ElMessage.error(localError);
    return;
  }
  emit("save", definition);
  visible.value = false;
};
</script>

<style lang="scss">
.df-subflow-dialog.el-dialog.is-fullscreen {
  display: flex;
  flex-direction: column;
}

.df-subflow-dialog .el-dialog__body {
  display: flex;
  flex: 1 1 auto;
  align-items: stretch;
  min-height: 0;
  padding: 0;
  overflow: hidden;
}

.df-subflow-dialog .el-dialog__footer {
  display: flex;
  flex: none;
  gap: 12px;
  align-items: center;
  justify-content: flex-end;
}

.df-subflow-dialog .el-dialog__footer .df-subflow__hint {
  margin-right: auto;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.df-subflow-dialog .df-subflow__body {
  display: flex;
  width: 100%;
  min-width: 0;
  height: 100%;
  min-height: 0;
}

.df-subflow-dialog .df-subflow__loading {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}
</style>
