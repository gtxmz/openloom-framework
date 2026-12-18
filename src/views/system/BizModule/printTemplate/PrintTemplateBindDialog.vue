<template>
  <el-dialog
    v-model="visible"
    :title="`绑定场景：${template?.name ?? ''}`"
    append-to-body
    width="780px"
    top="8vh"
    destroy-on-close
    :close-on-click-modal="false"
  >
    <div class="bind-body" v-loading="loading">
      <!-- 已有绑定 -->
      <div class="bind-section">
        <div class="section-title">已绑定场景</div>
        <el-table :data="refs" size="small" border empty-text="尚未绑定任何场景">
          <el-table-column label="绑定类型" width="110">
            <template #default="{ row }">{{ refTypeLabel((row as BizPrintTemplateRef).refType) }}</template>
          </el-table-column>
          <el-table-column label="绑定目标" min-width="260" show-overflow-tooltip>
            <template #default="{ row }">{{ refTargetLabel(row as BizPrintTemplateRef) }}</template>
          </el-table-column>
          <el-table-column label="启用" width="80" align="center">
            <template #default="{ row }">
              <el-switch :model-value="(row as BizPrintTemplateRef).enable" @change="value => toggleRef(row as BizPrintTemplateRef, value as boolean)" />
            </template>
          </el-table-column>
          <el-table-column label="操作" width="80" align="center" fixed="right">
            <template #default="{ row }">
              <el-tooltip content="解绑" placement="top">
                <el-button class="minBtn" icon="Delete" link type="danger" @click="removeRef(row as BizPrintTemplateRef)" />
              </el-tooltip>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <!-- 新增绑定 -->
      <div class="bind-section">
        <div class="section-title">新增绑定</div>
        <el-form :inline="true" label-width="76px" class="bind-form">
          <el-form-item label="绑定类型">
            <el-select v-model="addForm.refType" style="width: 140px" @change="onRefTypeChange">
              <el-option label="流程节点" value="NODE" />
              <el-option label="工作流" value="FLOW" />
            </el-select>
          </el-form-item>
          <el-form-item label="工作流">
            <el-select
              v-model="addForm.workflowId"
              style="width: 220px"
              filterable
              @change="onWorkflowChange"
            >
              <el-option v-for="wf in workflows" :key="wf.id" :label="wf.name" :value="wf.id" />
            </el-select>
          </el-form-item>
          <el-form-item v-if="addForm.refType === 'NODE'" label="节点">
            <el-select
              v-model="addForm.nodeId"
              style="width: 220px"
              filterable
              :no-data-text="addForm.workflowId ? '该工作流尚未设计节点' : '请先选择工作流'"
            >
              <el-option v-for="node in nodeOptions" :key="node.id" :label="node.label" :value="node.id" />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" :disabled="!canAdd" :loading="adding" @click="addRef">添加</el-button>
          </el-form-item>
        </el-form>
        <div class="bind-tip">
          流程节点：仅在匹配节点的审批页参与打印模板匹配（按工作流+节点精确匹配，优先级最高）。
          工作流：该流程下所有未单独绑定节点的场景均可匹配。未命中绑定关系时回退该业务全部启用模板。
        </div>
      </div>
    </div>

    <template #footer>
      <el-button @click="visible = false">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script lang="ts" setup>
import { computed, reactive, ref, watch } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { bizDesignApi } from "@/api/modules/system/bizDesign";
import { getNodeMeta } from "@/components/WorkflowEditor/config";
import type { NodeType } from "@/components/WorkflowEditor/types";

defineOptions({ name: "PrintTemplateBindDialog" });

const props = defineProps<{
  modelValue: boolean;
  businessId: string;
  template?: BizPrintTemplate;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: boolean): void;
}>();

const visible = computed({
  get: () => props.modelValue,
  set: value => emit("update:modelValue", value)
});

const loading = ref(false);
const adding = ref(false);
const refs = ref<BizPrintTemplateRef[]>([]);
const workflows = ref<BizWorkflow[]>([]);

const addForm = reactive({
  refType: "NODE" as BizPrintTemplateRefType,
  workflowId: "",
  nodeId: ""
});

const refTypeLabel = (type: BizPrintTemplateRefType) => {
  const map: Record<string, string> = { NODE: "流程节点", FLOW: "工作流", VIEW: "视图", MENU: "菜单" };
  return map[type] ?? type;
};

/** 绑定目标ID拆解：节点绑定为 workflowId:nodeId，其余类型为单一目标ID */
const splitRefId = (refId: string) => {
  const index = refId.indexOf(":");
  if (index < 0) return ["", refId] as [string, string];
  return [refId.slice(0, index), refId.slice(index + 1)] as [string, string];
};

/** 解析工作流定义的节点集合（定义可能为空/未设计） */
const parseNodes = (definition?: string): { id: string; name?: string; type?: string }[] => {
  if (!definition) return [];
  try {
    const parsed = JSON.parse(definition);
    const nodes = Array.isArray(parsed?.nodes) ? parsed.nodes : [];
    return nodes.filter((node: any) => node && node.id && node.type !== "annotation");
  } catch {
    return [];
  }
};

const nodeOptions = computed(() => {
  const workflow = workflows.value.find(w => w.id === addForm.workflowId);
  return parseNodes(workflow?.definition).map(node => {
    const meta = getNodeMeta(node.type as NodeType);
    return {
      id: node.id,
      label: `${node.name || node.id}（${meta?.label ?? node.type}）`
    };
  });
});

/** 绑定目标展示名（工作流名称 / 工作流名称 + 节点名称） */
const refTargetLabel = (row: BizPrintTemplateRef) => {
  if (row.refType === "NODE") {
    const [workflowId, nodeId] = splitRefId(row.refId);
    const workflow = workflows.value.find(w => w.id === workflowId);
    const node = parseNodes(workflow?.definition).find(n => n.id === nodeId);
    return `${workflow?.name ?? (workflowId || "-")} / ${node?.name ?? (nodeId || "-")}`;
  }
  if (row.refType === "FLOW") {
    return workflows.value.find(w => w.id === row.refId)?.name ?? row.refId;
  }
  return `${row.refType}：${row.refId}`;
};

const canAdd = computed(
  () => !!addForm.workflowId && (addForm.refType !== "NODE" || !!addForm.nodeId)
);

const loadRefs = async () => {
  if (!props.template) return;
  loading.value = true;
  try {
    const res = await bizDesignApi().getPrintTemplateRefs(props.template.id);
    refs.value = res.data ?? [];
  } finally {
    loading.value = false;
  }
};

const loadWorkflows = async () => {
  const res = await bizDesignApi().getWorkflowList(props.businessId);
  workflows.value = res.data ?? [];
};

watch(
  () => props.modelValue,
  async value => {
    if (!value) return;
    addForm.refType = "NODE";
    addForm.workflowId = "";
    addForm.nodeId = "";
    await Promise.all([loadWorkflows(), loadRefs()]);
  }
);

const onRefTypeChange = () => {
  addForm.nodeId = "";
};

const onWorkflowChange = () => {
  addForm.nodeId = "";
};

/** 新增绑定（同模板同场景重复绑定由后端幂等更新） */
const addRef = async () => {
  if (!props.template) return;
  const refId = addForm.refType === "NODE" ? `${addForm.workflowId}:${addForm.nodeId}` : addForm.workflowId;
  adding.value = true;
  try {
    await bizDesignApi().bindPrintTemplate({
      id: "",
      templateId: props.template.id,
      refType: addForm.refType,
      refId,
      enable: true
    });
    ElMessage.success("绑定成功");
    addForm.nodeId = "";
    await loadRefs();
  } finally {
    adding.value = false;
  }
};

/** 切换启用状态（保留原上下文标识） */
const toggleRef = async (row: BizPrintTemplateRef, enable: boolean) => {
  await bizDesignApi().bindPrintTemplate({
    id: row.id,
    templateId: row.templateId,
    refType: row.refType,
    refId: row.refId,
    context: row.context,
    enable
  });
  row.enable = enable;
};

const removeRef = (row: BizPrintTemplateRef) => {
  ElMessageBox.confirm(`确定解绑「${refTargetLabel(row)}」吗？`, "解绑确认", {
    confirmButtonText: "解绑",
    cancelButtonText: "取消",
    type: "warning"
  })
    .then(() => bizDesignApi().unbindPrintTemplate(row.id))
    .then(async () => {
      ElMessage.success("已解绑");
      await loadRefs();
    })
    .catch(() => undefined);
};
</script>

<style lang="scss" scoped>
.bind-body {
  display: flex;
  flex-direction: column;
  gap: 20px;

  .bind-section {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .section-title {
    font-size: 14px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .bind-form {
    margin-bottom: -18px;
  }

  .bind-tip {
    padding: 8px 12px;
    font-size: 12px;
    line-height: 1.7;
    color: var(--el-text-color-secondary);
    background: var(--el-fill-color-lighter);
    border-radius: 4px;
  }
}
</style>
