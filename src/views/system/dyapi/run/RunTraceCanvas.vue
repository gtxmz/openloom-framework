<template>
  <div v-loading="metasLoading" class="df-trace">
    <div v-if="!graphSnapshot" class="df-trace__empty">
      <el-empty description="该运行记录未保存图快照，无法还原执行链路" :image-size="90" />
    </div>
    <div v-else-if="loadError" class="df-trace__empty">
      <el-empty :description="loadError" :image-size="90" />
    </div>
    <DataFlowEditor
      v-else
      ref="editorRef"
      :model-value="definition"
      :node-types="metas"
      :scene="ownerType"
      :failure-policy="definition?.failurePolicy ?? 'ABORT'"
      readonly
      viewOnly
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import DataFlowEditor from "@/components/DataFlowEditor/index.vue";
import type { DfDefinition, DfNodeTypeMeta } from "@/components/DataFlowEditor/types/meta";
import type { DfEdgeSpec, DfNodeSpec } from "@/components/DataFlowEditor/types/meta";
import { dataFlow } from "@/api/modules/system/dataFlow";

/**
 * 运行链路画布：由运行实例的图快照还原只读画布，回放节点状态与走通连线。
 *
 * 节点状态来自节点执行记录（PENDING 不着色），连线状态来自运行实例的 activeEdgeIds；
 * 备注说明等装饰节点不参与执行，节点记录中不存在，因此不会被着色。
 */
const props = withDefaults(
  defineProps<{
    /** 宿主类型（决定节点库场景：API 含接口输出，TASK 不含） */
    ownerType?: DataFlowOwnerType;
    /** 运行实例的图快照 JSON（旧记录为空） */
    graphSnapshot?: string;
    /** 节点执行记录 */
    nodes?: DataFlowRunNode[];
    /** 实际走通连线ID（JSON 数组） */
    activeEdgeIds?: string;
  }>(),
  {
    ownerType: "API",
    graphSnapshot: "",
    nodes: () => [],
    activeEdgeIds: ""
  }
);

// ==================== 图定义还原 ====================

const definition = computed<DfDefinition | null>(() => {
  if (!props.graphSnapshot) return null;
  try {
    const parsed = JSON.parse(props.graphSnapshot);
    const nodes: DfNodeSpec[] = (parsed?.nodes ?? []).map((node: any) => {
      const properties: Record<string, any> = {};
      // 备注节点的宽高随图快照保存，还原时回填到 properties 供节点模型读取
      if (node?.width !== undefined && node?.width !== null) properties.width = node.width;
      if (node?.height !== undefined && node?.height !== null) properties.height = node.height;
      return {
        id: String(node.id),
        type: String(node.type),
        name: node.name ?? undefined,
        x: node.x,
        y: node.y,
        properties
      };
    });
    const edges: DfEdgeSpec[] = (parsed?.edges ?? []).map((edge: any) => ({
      id: String(edge.id),
      source: String(edge.source),
      target: String(edge.target),
      sourcePort: edge.sourcePort ?? 0,
      targetPort: edge.targetPort ?? 0
    }));
    return {
      nodes,
      edges,
      failurePolicy: parsed?.failurePolicy ?? "ABORT"
    };
  } catch {
    return null;
  }
});

// ==================== 节点元数据 ====================

const metas = ref<DfNodeTypeMeta[]>([]);
const metasLoading = ref(false);
const loadError = ref("");

const loadMetas = async () => {
  metasLoading.value = true;
  loadError.value = "";
  try {
    const res = await dataFlow().nodeTypes(props.ownerType, { loading: false });
    metas.value = res.data ?? [];
  } catch (error: any) {
    loadError.value = error?.msg || "节点元数据加载失败";
  } finally {
    metasLoading.value = false;
  }
};

// ==================== 状态回放 ====================

/** 节点运行状态 → 画布节点状态（PENDING 不传，保持默认外观） */
const STATUS_MAP: Record<string, "running" | "success" | "failed" | "skipped"> = {
  RUNNING: "running",
  SUCCESS: "success",
  FAILED: "failed",
  SKIPPED: "skipped"
};

const badges = computed(() =>
  (props.nodes ?? [])
    .filter(node => STATUS_MAP[node.status])
    .map(node => ({ nodeId: node.nodeId, status: STATUS_MAP[node.status] }))
);

/** 连线状态：走通边绿色高亮，其余置灰 */
const edgeStates = computed(() => {
  const active = new Set<string>();
  try {
    const ids = JSON.parse(props.activeEdgeIds || "[]");
    if (Array.isArray(ids)) ids.forEach(id => active.add(String(id)));
  } catch {
    // 快照损坏时按全部未走通处理
  }
  return (definition.value?.edges ?? []).map(edge => ({ edgeId: edge.id, active: active.has(edge.id) }));
});

const editorRef = ref<any>(null);
let applyTimer: number | undefined;

const tryApply = (): boolean => {
  const editor = editorRef.value;
  if (!editor?.isReady?.()) return false;
  editor.setNodeRunStatuses(badges.value);
  editor.setRunTrace(edgeStates.value);
  return true;
};

/** 画布创建是异步的：未就绪时短间隔重试，直到着色成功（最多约 4 秒） */
const ensureApplied = () => {
  if (tryApply()) return;
  if (applyTimer !== undefined) return;
  let attempts = 0;
  applyTimer = window.setInterval(() => {
    attempts += 1;
    if (tryApply() || attempts >= 40) {
      window.clearInterval(applyTimer);
      applyTimer = undefined;
    }
  }, 100);
};

watch(
  () => [definition.value, badges.value, edgeStates.value, metas.value],
  () => {
    void nextTick(ensureApplied);
  },
  { deep: true }
);

onMounted(async () => {
  if (!props.graphSnapshot) return;
  await loadMetas();
  void nextTick(ensureApplied);
});

onBeforeUnmount(() => {
  if (applyTimer !== undefined) {
    window.clearInterval(applyTimer);
    applyTimer = undefined;
  }
});
</script>

<style lang="scss" scoped>
.df-trace {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--el-bg-color, #fff);
}

.df-trace__empty {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  min-height: 0;
}
</style>
