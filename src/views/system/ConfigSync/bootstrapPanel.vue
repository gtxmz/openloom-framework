<!-- 正式区初始化清零：仅首次上线使用，清空本部署全部业务配置表后由测试区全量同步接管 -->
<template>
  <div class="bootstrap-panel">
    <el-alert :closable="false" show-icon title="危险操作：清空本部署的全部业务配置" type="error">
      <p class="danger-line">将物理清空业务、业务模块、数据模型与字段、数据字典与字典项、业务视图、工作流、动态页面、在线组件（含版本表）、业务脚本、查询脚本与方案、动态接口（含各自版本表）。</p>
      <p class="danger-line">清零后本部署只能通过配置同步写入业务配置；菜单、系统参数、组织权限不受影响。</p>
      <p class="danger-line">该动作不可撤销，请确认已具备测试区的完整配置与同步条件。</p>
    </el-alert>

    <div class="confirm-form">
      <div class="confirm-item">
        <span class="confirm-label">确认文案</span>
        <el-input v-model="confirmInput" :placeholder="`请输入：${confirmText}`" style="width: 280px" />
      </div>
      <div class="confirm-item">
        <span class="confirm-label">动态码</span>
        <el-input-otp v-model="totpCode" :validator="isDigit" />
      </div>
      <el-button
        :disabled="!canSubmit"
        :loading="busy"
        type="danger"
        @click="doBootstrap"
      >
        清空并接管
      </el-button>
    </div>

    <el-alert v-if="result" :closable="false" show-icon :title="result.message" :type="result.success ? 'success' : 'error'" />
    <ProTable
      v-if="result && result.items.length > 0"
      :columns="columns"
      :data="result.items"
      :pagination="false"
      :request-auto="false"
      :show-search="false"
      :tool-button="false"
      size="small"
    >
      <template #version="{ row }">
        <el-tag :type="row.version ? 'info' : 'primary'" effect="plain" size="small">{{ row.version ? "版本表" : "主表" }}</el-tag>
      </template>
    </ProTable>
  </div>
</template>

<script lang="ts" setup>
import { computed, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps } from "@/components/ProTable/interface";
import { configSyncApi } from "@/api/modules/system/configSync";

const props = defineProps<{ confirmText: string }>();

const columns: ColumnProps<ConfigSyncBootstrapItem>[] = [
  { prop: "label", label: "对象类型", minWidth: 120 },
  { prop: "table", label: "数据表", minWidth: 220 },
  { prop: "version", label: "表类型", width: 100 },
  { prop: "rows", label: "清零行数", width: 100, align: "right" }
];

const confirmInput = ref("");
const totpCode = ref("");
const busy = ref(false);
const result = ref<ConfigSyncBootstrapResult | null>(null);

const isDigit = (char: string) => /\d/.test(char);

const canSubmit = computed(
  () => confirmInput.value.trim() === props.confirmText && totpCode.value.length === 6 && !busy.value
);

const doBootstrap = () => {
  if (!canSubmit.value) return;
  ElMessageBox.confirm(
    "确认清空本部署的全部业务配置？清零后只能通过配置同步写入，且不可撤销。",
    "危险操作",
    { confirmButtonText: "确认清空", cancelButtonText: "取消", type: "error" }
  ).then(async () => {
    busy.value = true;
    try {
      const { data } = await configSyncApi().bootstrap(totpCode.value, confirmInput.value.trim());
      result.value = data;
      ElMessage.success(data?.message || "清零完成！");
      totpCode.value = "";
    } finally {
      busy.value = false;
    }
  });
};
</script>

<style lang="scss" scoped>
.bootstrap-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;

  /* 表格无固定高度时空态区被 el-table 的 overflow 裁掉，这里改回文档流让空态撑开表体 */
  :deep(.el-table .el-table__empty-block) {
    position: static;
  }

  .danger-line {
    margin: 2px 0;
    font-size: 13px;
    line-height: 20px;
  }
}

.confirm-form {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  padding: 12px;
  background: var(--el-fill-color-light);
  border-radius: 6px;

  .confirm-item {
    display: flex;
    gap: 8px;
    align-items: center;
  }

  .confirm-label {
    font-size: 13px;
    color: var(--el-text-color-regular);
  }
}
</style>
