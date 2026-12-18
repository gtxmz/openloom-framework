<template>
  <el-dialog
    v-model="showDialog"
    title="转办待办"
    width="680px"
    destroy-on-close
    :close-on-click-modal="false"
    draggable
  >
    <!-- 填写阶段 -->
    <div v-if="!result" class="transfer-body">
      <el-alert type="info" :closable="false" show-icon class="impact-alert">
        <template #title>
          将把 <b>{{ state.rows.length }}</b> 条待办（涉及 <b>{{ instanceCount }}</b> 个流程实例）转交给目标办理人
        </template>
      </el-alert>
      <el-form label-width="100px">
        <el-form-item label="目标办理人" required>
          <SelectUser v-model="state.targetUserId" :limit="1" placeholder="请选择目标办理人" style="width: 100%" />
        </el-form-item>
        <el-form-item label="转办意见">
          <el-input
            v-model="state.comment"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="可选，将记录在流程意见中"
          />
        </el-form-item>
        <el-form-item label="待转办">
          <div class="row-list">
            <div v-for="row in state.rows" :key="row.id" class="row-item">
              <span class="row-title" :title="row.instanceTitle">{{ row.instanceTitle }}</span>
              <span class="row-node" :title="row.nodeName">{{ row.nodeName }}</span>
              <span class="row-assignee">{{ row.assigneeName || row.assigneeId }}</span>
            </div>
          </div>
        </el-form-item>
      </el-form>
    </div>

    <!-- 结果阶段：全部成功直接关闭；有失败时展示成功/失败数与失败明细 -->
    <div v-else class="result-body">
      <el-result
        :icon="result.failCount === 0 ? 'success' : 'warning'"
        :title="`成功 ${result.successCount} 条，失败 ${result.failCount} 条`"
        :sub-title="result.failCount === 0 ? '全部待办已转办完成' : '以下待办未能转办，请核对后重试'"
      />
      <el-table v-if="result.failCount > 0" :data="result.fails" max-height="300" border size="small">
        <el-table-column prop="instanceTitle" label="流程标题" min-width="180" show-overflow-tooltip />
        <el-table-column prop="nodeName" label="节点" width="120" show-overflow-tooltip />
        <el-table-column prop="assigneeName" label="原办理人" width="100" />
        <el-table-column prop="reason" label="失败原因" min-width="180" show-overflow-tooltip />
      </el-table>
    </div>

    <template #footer>
      <template v-if="!result">
        <el-button @click="showDialog = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" :disabled="!canSubmit" @click="handleSubmit">确定转办</el-button>
      </template>
      <el-button v-else type="primary" @click="closeAfterResult">关 闭</el-button>
    </template>
  </el-dialog>
</template>

<script lang="ts" setup>
import { computed, ref } from "vue";
import { ElMessage } from "element-plus";
import { useResettableReactive } from "@/hooks/useResettableReactive";
import { deepClone } from "@/utils/dataUtil";
import SelectUser from "@/components/SelectUser/index.vue";
import { flowApi } from "@/api/modules/system/flow";

defineOptions({ name: "PendingTaskTransferDialog" });

const emits = defineEmits<{
  success: [];
}>();

const showDialog = ref(false);
const submitting = ref(false);
const result = ref<FlowAdminTransferResult | null>(null);

const [state, reset] = useResettableReactive<{
  rows: Record<string, any>[];
  targetUserId: string;
  comment: string;
}>({
  rows: [],
  targetUserId: "",
  comment: ""
});

/** 涉及实例数（影响面提示） */
const instanceCount = computed(() => new Set(state.rows.map(row => row.instanceId)).size);
const canSubmit = computed(() => !!state.targetUserId && state.rows.length > 0 && !submitting.value);

/**
 * 打开弹窗（批量=选中行数组，行内=单行数组）
 *
 * @param params rows 待转办待办行（含 id/instanceId/instanceTitle/nodeName/assigneeName）
 */
const acceptParams = (params: { rows: Record<string, any>[] }) => {
  reset();
  result.value = null;
  showDialog.value = true;
  state.rows = deepClone(params.rows ?? []);
};

const handleSubmit = () => {
  submitting.value = true;
  flowApi()
    .adminTransfer({
      taskIds: state.rows.map(row => String(row.id)),
      targetUserId: state.targetUserId,
      comment: state.comment || undefined
    })
    .then(res => {
      result.value = res.data;
      if (res.data.failCount === 0) {
        ElMessage.success(`已转办 ${res.data.successCount} 条待办`);
        showDialog.value = false;
        emits("success");
      }
    })
    .finally(() => (submitting.value = false));
};

/** 结果页关闭：部分成功时同样需要刷新列表 */
const closeAfterResult = () => {
  showDialog.value = false;
  emits("success");
};

defineExpose({ acceptParams });
</script>

<style scoped lang="scss">
.transfer-body {
  .impact-alert {
    margin-bottom: 16px;
  }

  .row-list {
    width: 100%;
    max-height: 200px;
    overflow: auto;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 4px;
  }

  .row-item {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 6px 12px;
    font-size: 13px;

    & + .row-item {
      border-top: 1px solid var(--el-border-color-lighter);
    }

    .row-title {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .row-node {
      width: 120px;
      overflow: hidden;
      color: var(--el-text-color-secondary);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .row-assignee {
      width: 90px;
      overflow: hidden;
      color: var(--el-text-color-secondary);
      text-overflow: ellipsis;
      white-space: nowrap;
      text-align: right;
    }
  }
}

.result-body {
  :deep(.el-result) {
    padding: 8px 0;
  }
}
</style>
