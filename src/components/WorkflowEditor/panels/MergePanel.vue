<template>
  <div class="merge-panel">
    <el-form :model="formData" label-width="80px" :disabled="disabled">
      <!-- 节点名称 -->
      <el-form-item label="节点名称">
        <el-input v-model="formData.name" placeholder="请输入节点名称" @change="handleNameChange" />
      </el-form-item>

      <!-- 汇聚策略 -->
      <el-form-item label="汇聚策略">
        <el-select v-model="formData.strategy" style="width: 100%">
          <el-option label="全部完成" value="all" />
          <el-option label="任意一条完成" value="any" />
          <el-option label="指定条数完成" value="count" />
        </el-select>
      </el-form-item>

      <!-- 指定条数（仅 strategy=count 时显示） -->
      <el-form-item v-if="formData.strategy === 'count'" label="完成条数">
        <el-input-number v-model="formData.count" :min="1" :max="99" controls-position="right" style="width: 100%" />
        <div class="field-hint">需要多少条入边完成后才放行聚合</div>
      </el-form-item>

      <!-- 入边过滤 -->
      <el-form-item label="入边过滤">
        <el-select v-model="formData.edgeFilter" style="width: 100%">
          <el-option label="全部入边" value="all" />
          <el-option label="仅已激活入边" value="activated" />
        </el-select>
        <div class="field-hint">
          <template v-if="formData.edgeFilter === 'all'"> 统计全部入边，等待所有入边对应的分支完成 </template>
          <template v-else> 仅统计被条件路由激活的入边，未激活的分支不参与计数 </template>
        </div>
      </el-form-item>

      <!-- 入边概览 -->
      <el-form-item label="入边概览">
        <div class="edge-list">
          <div v-for="edge in incomingEdges" :key="edge.id" class="edge-item">
            <span class="edge-source">{{ getSourceName(edge) }}</span>
            <el-icon class="edge-arrow"><Right /></el-icon>
            <span class="edge-target">本节点</span>
          </div>
          <div v-if="incomingEdges.length === 0" class="no-edge-tip">暂无连入连线</div>
        </div>
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref, watch, onMounted, onBeforeUnmount } from "vue";
import { Right } from "@element-plus/icons-vue";
import type LogicFlow from "@logicflow/core";
import type { MergeStrategy, MergeEdgeFilter } from "../types";

const props = defineProps<{
  node: any;
  lf: LogicFlow | null;
  disabled?: boolean;
}>();

const formData = reactive({
  name: "",
  strategy: "all" as MergeStrategy,
  count: 2,
  edgeFilter: "all" as MergeEdgeFilter
});

// 当前节点的连入连线
const incomingEdges = ref<any[]>([]);

/** 刷新当前节点的连入连线 */
const refreshIncomingEdges = () => {
  if (!props.lf || !props.node) {
    incomingEdges.value = [];
    return;
  }
  const edges = (props.lf.graphModel.edges || []) as any[];
  incomingEdges.value = edges.filter(edge => edge.targetNodeId === props.node.id);
};

/** 获取连线源节点名称 */
const getSourceName = (edge: any) => {
  const sourceNode = (props.lf?.graphModel.nodes as any[])?.find((n: any) => n.id === edge.sourceNodeId);
  return sourceNode?.text?.value || edge.sourceNodeId;
};

onMounted(() => {
  refreshIncomingEdges();
  if (props.lf) {
    props.lf.on("edge:add", refreshIncomingEdges);
    props.lf.on("edge:delete", refreshIncomingEdges);
    props.lf.on("edge:adjust", refreshIncomingEdges);
    props.lf.on("edge:exchange-node", refreshIncomingEdges);
  }
});

onBeforeUnmount(() => {
  if (props.lf) {
    props.lf.off("edge:add", refreshIncomingEdges);
    props.lf.off("edge:delete", refreshIncomingEdges);
    props.lf.off("edge:adjust", refreshIncomingEdges);
    props.lf.off("edge:exchange-node", refreshIncomingEdges);
  }
});

// 监听节点变化，更新表单
watch(
  () => props.node,
  node => {
    if (node) {
      formData.name = node.text?.value || "";
      formData.strategy = node.properties?.strategy || "all";
      formData.count = node.properties?.count || 2;
      formData.edgeFilter = node.properties?.edgeFilter || "all";
      refreshIncomingEdges();
    }
  },
  { immediate: true, deep: true }
);

// 监听表单变化，更新节点属性
watch(
  formData,
  data => {
    if (props.disabled || !props.node || !props.lf) return;
    props.lf.setProperties(props.node.id, {
      strategy: data.strategy,
      count: data.strategy === "count" ? data.count : undefined,
      edgeFilter: data.edgeFilter
    });
  },
  { deep: true }
);

const handleNameChange = (value: string) => {
  if (!props.node || !props.lf) return;
  props.lf.updateText(props.node.id, value);
  document.dispatchEvent(new CustomEvent("wf:text-update", { detail: { nodeId: props.node.id, text: value } }));
};
</script>

<style scoped lang="scss">
.merge-panel {
  padding: 12px;

  .field-hint {
    margin-top: 4px;
    font-size: 12px;
    line-height: 1.4;
    color: #909399;
  }

  .edge-list {
    width: 100%;

    .edge-item {
      display: flex;
      align-items: center;
      padding: 6px 8px;
      margin-bottom: 4px;
      background: #f5f7fa;
      border-radius: 4px;
      font-size: 12px;

      .edge-source {
        color: #303133;
        font-weight: 500;
      }

      .edge-arrow {
        margin: 0 6px;
        color: #c0c4cc;
      }

      .edge-target {
        color: #909399;
      }
    }

    .no-edge-tip {
      font-size: 12px;
      color: #909399;
    }
  }
}
</style>
