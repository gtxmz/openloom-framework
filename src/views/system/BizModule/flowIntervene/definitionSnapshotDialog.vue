<template>
  <el-dialog v-model="visible" :title="dialogTitle" width="1100px" top="5vh" draggable destroy-on-close>
    <div v-loading="loading" class="snapshot-body">
      <WorkflowEditor
        v-if="definition"
        :model-value="definition"
        readonly
        selectable
        config-preview
        :view-list="viewOptions"
        :script-list="scriptOptions"
      />
      <el-empty v-else-if="!loading" description="暂无流程定义" />
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { ElMessage } from "element-plus";
import WorkflowEditor from "@/components/WorkflowEditor/index.vue";
import type { ScriptOption, ViewOption, WorkflowDefinition } from "@/components/WorkflowEditor/types";
import { flowApi } from "@/api/modules/system/flow";
import { bizDesignApi } from "@/api/modules/system/bizDesign";

defineOptions({ name: "DefinitionSnapshotDialog" });

const visible = ref(false);
const loading = ref(false);
const title = ref("");
const definition = ref<WorkflowDefinition | null>(null);
const viewOptions = ref<ViewOption[]>([]);
const scriptOptions = ref<ScriptOption[]>([]);

const dialogTitle = computed(() => (title.value ? `当前流程定义 - ${title.value}` : "当前流程定义"));

/** 打开弹窗并加载当前定义（实时读取实例引用版本）；businessId 用于加载视图列表（人工节点只读面板回显视图名），无值时跳过 */
const acceptParams = (params: { id?: string; title?: string; businessId?: string }) => {
  title.value = params.title || "";
  definition.value = null;
  viewOptions.value = [];
  scriptOptions.value = [];
  visible.value = true;
  loading.value = true;
  if (params.businessId) {
    bizDesignApi()
      .getViewList(params.businessId)
      .then(res => {
        viewOptions.value = (res.data ?? []).map(v => ({
          id: v.id,
          name: v.name,
          code: v.code,
          type: v.type as ViewOption["type"],
          version: v.version
        }));
      });
    // 加载可选任务节点脚本（触发事件=任务节点且启用；businessId 无值时跳过）
    bizDesignApi()
      .getScriptList(params.businessId)
      .then(res => {
        scriptOptions.value = (res.data ?? [])
          .filter(s => s.event === "taskNode" && s.enable)
          .map(s => ({ id: s.id, name: s.name }));
      });
  }
  flowApi()
    .instanceDefinition({ instanceId: params.id! })
    .then(res => {
      const raw = res.data;
      if (!raw) return;
      try {
        definition.value = JSON.parse(raw) as WorkflowDefinition;
      } catch {
        ElMessage.error("流程定义解析失败");
      }
    })
    .finally(() => (loading.value = false));
};

defineExpose({ acceptParams });
</script>

<style scoped lang="scss">
.snapshot-body {
  height: 72vh;

  :deep(.workflow-editor) {
    height: 100%;
  }
}
</style>
