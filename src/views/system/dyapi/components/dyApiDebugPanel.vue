<template>
  <div class="debug-panel">
    <el-alert type="warning" show-icon :closable="false" style="margin-bottom: 10px">
      调试执行的是当前编辑内容（未保存），与保存后的行为可能存在差异；新增/修改/删除操作会真实影响数据
    </el-alert>
    <el-scrollbar class="debug-scroll">
      <div class="debug-body">
        <dyApiRequestEditor ref="editorRef" :api="api" />
        <div class="send-bar">
          <el-button type="primary" :loading="sending" @click="onSend()">发 送</el-button>
        </div>
        <template v-if="response">
          <div class="resp-bar">
            <el-tag :type="response.code === 200 ? 'success' : 'danger'">
              {{ response.code === 200 ? "执行成功" : "执行失败" }}
            </el-tag>
            <el-tag type="info">状态码 {{ response.code }}</el-tag>
            <el-tag type="info">耗时 {{ response.elapsedMs }} ms</el-tag>
          </div>
          <el-alert
            v-if="response.code !== 200"
            type="error"
            show-icon
            :closable="false"
            :title="response.msg"
            style="margin-bottom: 10px"
          />
          <div class="resp-head">
            <span>响应内容</span>
            <el-radio-group v-model="respView" size="small">
              <el-radio-button value="pretty">格式化</el-radio-button>
              <el-radio-button value="raw">原文</el-radio-button>
            </el-radio-group>
          </div>
          <pre class="resp-pre">{{ respText }}</pre>
        </template>
      </div>
    </el-scrollbar>
  </div>
</template>
<script lang="ts" setup>
import { computed, ref } from "vue";
import { ElMessage } from "element-plus";
import { dyApi } from "@/api/modules/system/dyApi";
import dyApiRequestEditor from "./dyApiRequestEditor.vue";
import { toBackendDsName } from "../utils/dsName";

const props = defineProps<{ api: DynamicApi }>();

const editorRef = ref<InstanceType<typeof dyApiRequestEditor>>();
const sending = ref(false);
const response = ref<DyApiDebugResult | null>(null);
const respView = ref<"pretty" | "raw">("pretty");

const onSend = async () => {
  const editor = editorRef.value;
  if (!editor) return;
  if (!editor.validate()) {
    ElMessage.error(editor.getError() || "参数校验未通过，请补全后发送");
    return;
  }
  sending.value = true;
  try {
    // 出参浅拷贝：默认数据源哨兵转回后端空串，表单显示值保持不变
    const api = { ...props.api };
    api.dsName = toBackendDsName(api.dsName);
    const res = await dyApi().debug({ api, ...editor.toDebugParams() }, editor.getFormFiles());
    response.value = res.data;
  } catch (_) {
    // 网络层失败由全局拦截器提示
  }
  sending.value = false;
};

const respText = computed(() => {
  const data = response.value?.data;
  if (data === undefined || data === null) {
    return String(data);
  }
  if (typeof data === "string") {
    return data;
  }
  try {
    return JSON.stringify(data, null, respView.value === "pretty" ? 2 : 0);
  } catch (_) {
    return String(data);
  }
});
</script>
<style lang="scss" scoped>
.debug-panel {
  display: flex;
  flex-direction: column;

  .debug-scroll {
    flex: 1;
    min-height: 0;
  }

  .debug-body {
    padding-right: 10px;
  }

  .send-bar {
    margin: 14px 0;
  }

  .resp-bar {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 10px;
  }

  .resp-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 6px;
    font-size: 13px;
    color: var(--el-text-color-regular);
  }

  .resp-pre {
    margin: 0;
    padding: 10px;
    border-radius: 5px;
    background: var(--el-fill-color-light);
    max-height: 320px;
    overflow: auto;
    white-space: pre-wrap;
    word-break: break-all;
    font-family: Consolas, Monaco, monospace;
    font-size: 12px;
  }
}
</style>
