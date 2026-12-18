<template>
  <el-dialog v-model="show" :close-on-click-modal="false" destroy-on-close draggable title="日志详情" width="800px">
    <el-tabs class="tab" type="border-card">
      <el-tab-pane label="日志信息">
        <el-scrollbar class="info-scrollbar">
          <el-row>
            <el-col :span="4" class="flex-box">
              <span class="span-head">业务模块</span>
            </el-col>
            <el-col :span="20">
              <span>{{ log?.module }}</span>
            </el-col>
          </el-row>
          <el-divider class="divider" />
          <el-row>
            <el-col :span="4" class="flex-box">
              <span class="span-head">操作类型</span>
            </el-col>
            <el-col :span="20">
              <span>{{ log?.businessType }}</span>
            </el-col>
          </el-row>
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
              <span class="span-head">URL参数</span>
            </el-col>
            <el-col :span="20">
              <span>{{ log?.queryString }}</span>
            </el-col>
          </el-row>
          <el-divider class="divider" />
          <el-row>
            <el-col :span="4" class="flex-box">
              <span class="span-head">跟踪ID</span>
            </el-col>
            <el-col :span="20">
              <span>{{ log?.traceId }}</span>
            </el-col>
          </el-row>
          <el-divider class="divider" />
          <el-row>
            <el-col :span="4" class="flex-box">
              <span class="span-head">请求人员</span>
            </el-col>
            <el-col :span="20">
              <span>{{ log?.user }}</span>
            </el-col>
          </el-row>
          <el-divider class="divider" />
          <el-row>
            <el-col :span="4" class="flex-box">
              <span class="span-head">操作IP</span>
            </el-col>
            <el-col :span="20">
              <span>{{ log?.ip }}</span>
            </el-col>
          </el-row>
          <el-divider class="divider" />
          <el-row>
            <el-col :span="4" class="flex-box">
              <span class="span-head">响应方法</span>
            </el-col>
            <el-col :span="20">
              <template v-for="(text, index) in splitAction()" :key="index">
                <span v-if="text.startsWith('@')" style="padding: 0 2px; margin: 0 0 0 2px; color: #edc543">{{ text }}</span>
                <span v-else style="margin: 0">{{ text }}</span>
              </template>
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
              <span class="span-head">浏览器信息</span>
            </el-col>
            <el-col :span="20">
              <span>{{ log?.browser }}</span>
            </el-col>
          </el-row>
          <el-divider class="divider" />
          <el-row>
            <el-col :span="4" class="flex-box">
              <span class="span-head">浏览器指纹</span>
            </el-col>
            <el-col :span="20">
              <span>{{ log?.browserId }}</span>
            </el-col>
          </el-row>
          <el-divider class="divider" />
          <el-row>
            <el-col :span="4" class="flex-box">
              <span class="span-head">操作状态</span>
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
        </el-scrollbar>
      </el-tab-pane>
      <el-tab-pane label="请求头">
        <el-scrollbar class="scrollbar">
          <template v-if="typeof requestHeader === 'string'">
            <span>{{ requestHeader }}</span>
          </template>
          <template v-for="(head, index) in requestHeader ? Object.keys(requestHeader) : []" v-else :key="index">
            <el-row>
              <el-col :span="6" class="flex-box">
                <span class="span-head">{{ head }}</span>
              </el-col>
              <el-col :span="18" class="span-head-value">
                <span>{{ requestHeader[head] ? requestHeader[head].join(";") : "" }}</span>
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
          <template v-if="typeof responseHeader === 'string'">
            <span>{{ responseHeader }}</span>
          </template>
          <template v-for="(head, index) in responseHeader ? Object.keys(responseHeader) : []" v-else :key="index">
            <el-row>
              <el-col :span="6" class="flex-box">
                <span class="span-head">{{ head }}</span>
              </el-col>
              <el-col :span="18" class="span-head-value">
                <span>{{ responseHeader[head] ? responseHeader[head].join(";") : "" }}</span>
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
      <el-tab-pane label="异常信息" style="white-space: pre">
        <el-scrollbar class="scrollbar">
          {{ log?.stackTrace }}
        </el-scrollbar>
      </el-tab-pane>
    </el-tabs>
  </el-dialog>
</template>
<script lang="ts" setup>
import { ref } from "vue";
import { logApi } from "@/api/modules/platform/log";
import LogPayloadPanel from "./LogPayloadPanel.vue";

const show = ref(false);
const log = ref<OpLogProps>();
const requestHeader = ref();
const responseHeader = ref();
const loadBody = () => logApi().getOpLogPayload(log.value!.id, "body").then(res => res.data);
const loadResult = () => logApi().getOpLogPayload(log.value!.id, "result").then(res => res.data);
const acceptParams = (data: OpLogProps) => {
  show.value = true;
  log.value = data;
  requestHeader.value = null;
  if (data.requestHeader) {
    try {
      requestHeader.value = JSON.parse(data.requestHeader);
    } catch (e) {
      requestHeader.value = data.requestHeader;
    }
  }
  responseHeader.value = null;
  if (data.responseHeader) {
    try {
      responseHeader.value = JSON.parse(data.responseHeader);
    } catch (e) {
      responseHeader.value = data.responseHeader;
    }
  }
};
const splitAction = () => {
  const result: string[] = [];
  let str = log.value?.action;
  while (str) {
    const r = /@\S+/.exec(str);
    if (r === null) {
      result.push(str);
      break;
    }
    if (r.index > 0) {
      result.push(str.substring(0, r.index));
    }
    result.push(r[0]);
    str = str.substring(r.index + r[0].length);
  }
  return result;
};
defineExpose({
  acceptParams
});
</script>
<style lang="scss" scoped>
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
  word-break: break-word;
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
.info-scrollbar {
  height: 550px;
}
</style>
