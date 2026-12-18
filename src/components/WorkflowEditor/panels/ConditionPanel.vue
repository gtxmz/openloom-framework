<template>
  <div class="condition-panel">
    <el-form :model="formData" label-width="80px" :disabled="disabled">
      <!-- 节点名称 -->
      <el-form-item label="节点名称">
        <el-input v-model="formData.name" placeholder="请输入节点名称" @change="handleNameChange" />
      </el-form-item>

      <!-- 条件分支列表 -->
      <el-form-item label="条件分支">
        <ConditionExpressionHelp />
        <div class="condition-list">
          <div v-for="(condition, index) in formData.conditions" :key="condition.id" class="condition-item">
            <div class="condition-header">
              <span class="condition-index">条件 {{ index + 1 }}（优先级 {{ index + 1 }}）</span>
              <el-button type="danger" link size="small" :disabled="disabled" @click="removeCondition(index)">
                <el-icon><Delete /></el-icon>
              </el-button>
            </div>
            <el-input v-model="condition.label" placeholder="条件标签（如：金额>5万）" class="condition-input" />
            <ExpressionInput
              v-model="condition.expression"
              :fields="conditionFields"
              :operators="CONDITION_OPERATORS"
              :rows="2"
              :disabled="disabled"
              placeholder="条件表达式，如 amount > 1000（输入字段名自动出候选）"
              class="condition-input"
            />
            <el-select
              v-model="condition.edgeId"
              placeholder="选择满足条件时走的分支"
              style="width: 100%"
              class="condition-input"
            >
              <el-option
                v-for="edge in availableEdgesForCondition(index)"
                :key="edge.id"
                :label="getEdgeLabel(edge)"
                :value="edge.id"
              />
            </el-select>
          </div>

          <el-button type="primary" link :disabled="disabled || outgoingEdges.length === 0" @click="addCondition">
            <el-icon><Plus /></el-icon>
            添加条件
          </el-button>
        </div>
        <div v-if="outgoingEdges.length === 0" class="no-edge-tip">暂无连出连线，请先从该节点连出连线后再配置条件</div>
      </el-form-item>

      <!-- 默认分支（所有条件都不满足时走该边） -->
      <el-form-item label="默认分支">
        <el-select v-model="formData.defaultEdgeId" placeholder="不设置则条件不满足时流程阻塞" clearable style="width: 100%">
          <el-option v-for="edge in availableEdgesForDefault" :key="edge.id" :label="getEdgeLabel(edge)" :value="edge.id" />
        </el-select>
        <div class="field-hint">所有条件均不满足时走该分支，不设置则流程在条件节点处阻塞</div>
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref, computed, watch, onMounted, onBeforeUnmount } from "vue";
import { Delete, Plus } from "@element-plus/icons-vue";
import type LogicFlow from "@logicflow/core";
import type { ConditionBranch, DataModel } from "../types";
import ConditionExpressionHelp from "./ConditionExpressionHelp.vue";
import ExpressionInput from "../../ExpressionInput/ExpressionInput.vue";
import { buildConditionFields, CONDITION_OPERATORS } from "./conditionExpression";

const props = defineProps<{
  node: any;
  lf: LogicFlow | null;
  /** 数据模型字段树：用于条件表达式的字段候选（只取主表字段） */
  dataModel?: DataModel[];
  disabled?: boolean;
}>();

/** 条件表达式字段候选 */
const conditionFields = computed(() => buildConditionFields(props.dataModel));

const formData = reactive({
  name: "",
  conditions: [] as ConditionBranch[],
  defaultEdgeId: ""
});

// 当前节点的全部连出连线
const outgoingEdges = ref<any[]>([]);

/** 刷新当前节点的连出连线 */
const refreshOutgoingEdges = () => {
  if (!props.lf || !props.node) {
    outgoingEdges.value = [];
    return;
  }
  const edges = (props.lf.graphModel.edges || []) as any[];
  outgoingEdges.value = edges.filter(edge => edge.sourceNodeId === props.node.id);
};

/** 连线选项标签 */
const getEdgeLabel = (edge: any) => {
  const targetNode = (props.lf?.graphModel.nodes as any[])?.find((n: any) => n.id === edge.targetNodeId);
  const targetName = targetNode?.text?.value || "";
  const edgeLabel = edge.text?.value || edge.properties?.label;
  if (edgeLabel && targetName) return `${edgeLabel} → ${targetName}`;
  if (targetName) return `→ ${targetName}`;
  if (edgeLabel) return edgeLabel;
  return edge.id;
};

/**
 * 获取某个条件可选的出边：
 * 排除已被其他条件选中的边（避免多条条件指向同一分支造成歧义），
 * 但保留当前条件自身已选中的边。
 */
const availableEdgesForCondition = (currentIndex: number) => {
  const usedEdgeIds = new Set(
    formData.conditions
      .filter((_, i) => i !== currentIndex)
      .map(c => c.edgeId)
      .filter(Boolean)
  );
  return outgoingEdges.value.filter(edge => !usedEdgeIds.has(edge.id));
};

/** 默认分支可选的出边：排除已被条件分支占用的边 */
const availableEdgesForDefault = computed(() => {
  const usedEdgeIds = new Set(formData.conditions.map(c => c.edgeId).filter(Boolean));
  return outgoingEdges.value.filter(edge => !usedEdgeIds.has(edge.id));
});

onMounted(() => {
  refreshOutgoingEdges();
  if (props.lf) {
    props.lf.on("edge:add", refreshOutgoingEdges);
    props.lf.on("edge:delete", refreshOutgoingEdges);
    props.lf.on("edge:adjust", refreshOutgoingEdges);
    props.lf.on("edge:exchange-node", refreshOutgoingEdges);
  }
});

onBeforeUnmount(() => {
  if (props.lf) {
    props.lf.off("edge:add", refreshOutgoingEdges);
    props.lf.off("edge:delete", refreshOutgoingEdges);
    props.lf.off("edge:adjust", refreshOutgoingEdges);
    props.lf.off("edge:exchange-node", refreshOutgoingEdges);
  }
});

// 监听节点变化，更新表单
watch(
  () => props.node,
  node => {
    if (node) {
      formData.name = node.text?.value || "";
      formData.conditions = node.properties?.conditions || [];
      formData.defaultEdgeId = node.properties?.defaultEdgeId || "";
      refreshOutgoingEdges();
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
      conditions: data.conditions,
      defaultEdgeId: data.defaultEdgeId || undefined
    });
  },
  { deep: true }
);

const handleNameChange = (value: string) => {
  if (!props.node || !props.lf) return;
  props.lf.updateText(props.node.id, value);
  document.dispatchEvent(new CustomEvent("wf:text-update", { detail: { nodeId: props.node.id, text: value } }));
};

const addCondition = () => {
  const id = `cond_${Date.now()}`;
  formData.conditions.push({
    id,
    label: "",
    expression: "",
    edgeId: ""
  });
};

const removeCondition = (index: number) => {
  formData.conditions.splice(index, 1);
};
</script>

<style scoped lang="scss">
.condition-panel {
  padding: 12px;

  .no-edge-tip {
    margin-top: 4px;
    font-size: 12px;
    line-height: 1.4;
    color: #909399;
  }

  .field-hint {
    margin-top: 4px;
    font-size: 12px;
    line-height: 1.4;
    color: #909399;
  }

  .condition-list {
    width: 100%;

    .condition-item {
      padding: 8px;
      margin-bottom: 8px;
      background: #f5f7fa;
      border-radius: 4px;

      .condition-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 8px;

        .condition-index {
          font-size: 12px;
          font-weight: 500;
          color: #606266;
        }
      }

      .condition-input {
        margin-bottom: 8px;

        &:last-child {
          margin-bottom: 0;
        }
      }
    }
  }
}
</style>
