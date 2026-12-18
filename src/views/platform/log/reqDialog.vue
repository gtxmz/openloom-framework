<template>
  <el-dialog v-model="show" title="日志详情" width="800px" draggable destroy-on-close :close-on-click-modal="false">
    <el-tabs type="border-card" class="tab">
      <el-tab-pane label="日志">
        <el-divider class="divider" />
        <el-row>
          <el-col :span="4" class="flex-box">
            <span class="span-head">请求地址</span>
          </el-col>
          <el-col :span="20">
            <el-tag type="primary">{{ log?.method }}</el-tag>
            <span>{{ log?.url }}</span>
          </el-col>
        </el-row>
        <el-divider class="divider" />
        <el-row>
          <el-col :span="4" class="flex-box">
            <span class="span-head">http状态码</span>
          </el-col>
          <el-col :span="20">
            <span>{{ log?.httpStatus }}</span>
          </el-col>
        </el-row>
        <el-divider class="divider" />
        <el-row>
          <el-col :span="4" class="flex-box">
            <span class="span-head">请求时间</span>
          </el-col>
          <el-col :span="20">
            <span>{{ log?.time }}</span>
          </el-col>
        </el-row>
        <el-divider class="divider" />
        <el-row>
          <el-col :span="4" class="flex-box">
            <span class="span-head">请求结果</span>
          </el-col>
          <el-col :span="20">
            <el-tag :type="log?.success ? 'success' : 'danger'">{{ log?.success ? "成功" : "失败" }}</el-tag>
          </el-col>
        </el-row>
        <el-divider class="divider" />
        <el-row>
          <el-col :span="4" class="flex-box">
            <span class="span-head">耗时(ms)</span>
          </el-col>
          <el-col :span="20">
            <span>{{ log?.cost }}</span>
          </el-col>
        </el-row>
        <el-divider class="divider" />
        <el-row v-if="log?.retryCount">
          <el-col :span="4" class="flex-box">
            <span class="span-head">重试次数</span>
          </el-col>
          <el-col :span="20">
            <span>{{ log?.retryCount }}</span>
          </el-col>
        </el-row>
        <el-divider class="divider" v-if="log?.retryCount" />
        <el-row v-if="log?.finish">
          <el-col :span="4" class="flex-box">
            <span class="span-head">请求状态</span>
          </el-col>
          <el-col :span="20">
            <el-tag :type="log?.finish ? 'success' : 'info'">{{ log?.finish ? "已完成" : "重试中" }}</el-tag>
          </el-col>
        </el-row>
        <el-divider class="divider" v-if="log?.finish" />
      </el-tab-pane>
      <el-tab-pane label="脚本">
        <el-scrollbar class="scrollbar">
          {{ log?.scriptResult }}
        </el-scrollbar>
      </el-tab-pane>
      <el-tab-pane label="请求头">
        <el-scrollbar class="scrollbar">
          <template v-for="(head, index) in log?.requestHeader" :key="index">
            <el-row>
              <el-col :span="6" class="flex-box">
                <span class="span-head">{{ index }}</span>
              </el-col>
              <el-col :span="18" class="span-head-value">
                <span>{{ head ? head.join(";") : "" }}</span>
              </el-col>
            </el-row>
            <el-divider style="margin: 5px 0" />
          </template>
        </el-scrollbar>
      </el-tab-pane>
      <el-tab-pane label="请求体">
        <LogPayloadPanel
          :in-payload="log?.bodyInPayload"
          :loader="loadBody"
          :size="log?.bodySize"
          :text="log?.body"
          label="请求体"
        />
      </el-tab-pane>
      <el-tab-pane label="响应头">
        <el-scrollbar class="scrollbar">
          <template v-for="(head, index) in log?.responseHeader" :key="index">
            <el-row>
              <el-col :span="6" class="flex-box">
                <span class="span-head">{{ index }}</span>
              </el-col>
              <el-col :span="18" class="span-head-value">
                <span>{{ head ? head.join(";") : "" }}</span>
              </el-col>
            </el-row>
            <el-divider style="margin: 5px 0" />
          </template>
        </el-scrollbar>
      </el-tab-pane>
      <el-tab-pane label="响应体">
        <LogPayloadPanel
          :in-payload="log?.resultInPayload"
          :loader="loadResult"
          :size="log?.resultSize"
          :text="log?.result"
          label="响应体"
        />
      </el-tab-pane>
      <el-tab-pane label="Api配置" v-if="hasPerms(PERMS.LOG_REQ_API_CONFIG)">
        <el-scrollbar class="scrollbar">
          <VueJsonPretty :data="apiConfig" showLine showIcon showLength :deep="3" showLineNumber />
        </el-scrollbar>
      </el-tab-pane>
    </el-tabs>
  </el-dialog>
</template>
<script setup lang="ts">
import { ref } from "vue";
import VueJsonPretty from "vue-json-pretty";
import "vue-json-pretty/lib/styles.css";
import { hasPerms, PERMS } from "@/utils/perms";
import { logApi } from "@/api/modules/platform/log";
import LogPayloadPanel from "./LogPayloadPanel.vue";

const show = ref(false);
const log = ref<ReqLogProps>();
const apiConfig = ref();
/** 有值表示看的是重试记录：正文按重试记录自身读取；为空则按请求日志读取最后一次尝试的正文 */
const retryId = ref("");
const loadBody = () =>
  (retryId.value
    ? logApi().getReqRetryLogPayload(retryId.value, "body")
    : logApi().getReqLogPayload(log.value!.id, "body")
  ).then(res => res.data);
const loadResult = () =>
  (retryId.value
    ? logApi().getReqRetryLogPayload(retryId.value, "result")
    : logApi().getReqLogPayload(log.value!.id, "result")
  ).then(res => res.data);
const acceptParams = (data: ReqLogProps, retryLogId?: string) => {
  show.value = true;
  log.value = data;
  retryId.value = retryLogId || "";
  apiConfig.value = data.apiConfig;
};
defineExpose({
  acceptParams
});
</script>
<style scoped lang="scss">
.flex-box {
  display: flex;
  align-items: center;
  border-right: #dde0e7 1px solid;
}

.divider {
  margin: 10px 0;
}

span + span {
  margin-left: 10px;
}

.tab {
  height: 600px;
}

.span-head {
  display: inline-block;
  width: 100%;
  padding-right: 7px;
  text-align: right;
  word-wrap: break-word;
  white-space: normal;
}

.span-head-value {
  display: inline-block;
  padding-left: 7px;
  word-break: break-word;
  white-space: normal;
}

.scrollbar {
  height: 550px;
  white-space: pre;
}
</style>
