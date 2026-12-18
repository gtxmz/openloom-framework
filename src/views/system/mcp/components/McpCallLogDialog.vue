<!-- MCP 工具调用详情：元数据 + 参数原文（大参数按需加载全文） -->
<template>
  <el-dialog
    v-model="visible"
    append-to-body
    class="mcp-call-log-dialog"
    destroy-on-close
    title="MCP 工具调用详情"
    top="10vh"
    width="920px"
    :close-on-click-modal="false"
  >
    <template v-if="log">
      <div class="mcp-call-log-body">
        <el-descriptions :column="3" border size="small">
          <el-descriptions-item label="工具">{{ log.toolName || "--" }}</el-descriptions-item>
          <el-descriptions-item label="服务">{{ log.serverKey || "--" }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag size="small" :type="log.ok ? 'success' : 'danger'">{{ log.ok ? "成功" : "失败" }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="时间">{{ log.createTime || "--" }}</el-descriptions-item>
          <el-descriptions-item label="耗时">{{ log.costMs != null ? `${log.costMs} ms` : "--" }}</el-descriptions-item>
          <el-descriptions-item label="返回行数">{{ log.rowCount ?? "--" }}</el-descriptions-item>
          <el-descriptions-item label="客户端">{{ clientText }}</el-descriptions-item>
          <el-descriptions-item label="归属账号">{{ log.user || "--" }}</el-descriptions-item>
          <el-descriptions-item label="IP">{{ log.ip || "--" }}</el-descriptions-item>
          <el-descriptions-item label="会话" :span="3">{{ log.sessionId || "--" }}</el-descriptions-item>
          <el-descriptions-item label="链路" :span="3">{{ log.traceId || "--" }}</el-descriptions-item>
          <el-descriptions-item v-if="!log.ok && log.errorMessage" label="错误" :span="3">
            <span class="error-text">{{ log.errorMessage }}</span>
          </el-descriptions-item>
        </el-descriptions>
        <div class="payload-title">参数原文</div>
        <LogPayloadPanel
          fill
          :in-payload="log.argsInPayload"
          :label="'参数'"
          :loader="loadPayload"
          :size="log.argsSize"
          :text="inlineText"
        />
      </div>
    </template>
  </el-dialog>
</template>
<script lang="ts" setup>
import { computed, ref } from "vue";
import LogPayloadPanel from "@/views/platform/log/LogPayloadPanel.vue";
import { mcpApi } from "@/api/modules/system/mcp";

const visible = ref(false);
const log = ref<McpCallLog>();
const inlineText = ref<string>();

const clientText = computed(() => {
  const name = log.value?.clientName;
  const version = log.value?.clientVersion;
  if (!name && !version) {
    return "未声明";
  }
  return name ? (version ? `${name} ${version}` : name) : (version as string);
});

const loadPayload = () => mcpApi().callLogPayload(log.value!.id).then(res => res.data ?? "");

const acceptParams = (data: McpCallLog) => {
  log.value = data;
  inlineText.value = undefined;
  visible.value = true;
  if (!data.argsInPayload) {
    //未转存：参数原文在库内，打开即加载
    loadPayload()
      .then(text => (inlineText.value = text))
      .catch(() => undefined);
  }
};

defineExpose({ acceptParams });
</script>
<style lang="scss" scoped>
.mcp-call-log-body {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;

  :deep(.el-descriptions) {
    flex-shrink: 0;
  }
}

.payload-title {
  flex-shrink: 0;
  margin: 16px 0 8px;
  font-weight: 700;
}

.error-text {
  color: var(--el-color-danger);
}
</style>

<style lang="scss">
/* 详情对话框固定 80vh，元数据与参数区分高度，内容超限时正文区内部滚动 */
.mcp-call-log-dialog {
  display: flex;
  flex-direction: column;
  height: 80vh;
  max-height: 80vh;
  /* 上下各留 10vh，与 80vh 高度配合实现垂直居中 */
  margin: 10vh auto 0;

  .el-dialog__header {
    flex-shrink: 0;
  }

  .el-dialog__body {
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }
}
</style>
