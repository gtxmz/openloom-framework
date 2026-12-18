<template>
  <el-dialog v-model="show" :close-on-click-modal="false" destroy-on-close draggable title="发送日志详情" width="800px">
    <el-tabs class="tab" type="border-card">
      <el-tab-pane label="发送信息">
        <el-scrollbar class="info-scrollbar">
          <el-row>
            <el-col :span="4" class="flex-box">
              <span class="span-head">应用名称</span>
            </el-col>
            <el-col :span="20">
              <span>{{ log?.appName }}</span>
            </el-col>
          </el-row>
          <el-divider class="divider" />
          <el-row>
            <el-col :span="4" class="flex-box">
              <span class="span-head">接口编码</span>
            </el-col>
            <el-col :span="20">
              <span>{{ log?.apiConfigCode }}</span>
            </el-col>
          </el-row>
          <el-divider class="divider" />
          <el-row>
            <el-col :span="4" class="flex-box">
              <span class="span-head">消息类型</span>
            </el-col>
            <el-col :span="20">
              <span>{{ msgTypeLabel }}</span>
            </el-col>
          </el-row>
          <el-divider class="divider" />
          <el-row>
            <el-col :span="4" class="flex-box">
              <span class="span-head">接收成员</span>
            </el-col>
            <el-col :span="20">
              <span>{{ log?.touser }}</span>
            </el-col>
          </el-row>
          <el-divider class="divider" />
          <el-row>
            <el-col :span="4" class="flex-box">
              <span class="span-head">接收部门</span>
            </el-col>
            <el-col :span="20">
              <span>{{ log?.toparty }}</span>
            </el-col>
          </el-row>
          <el-divider class="divider" />
          <el-row>
            <el-col :span="4" class="flex-box">
              <span class="span-head">接收标签</span>
            </el-col>
            <el-col :span="20">
              <span>{{ log?.totag }}</span>
            </el-col>
          </el-row>
          <el-divider class="divider" />
          <el-row>
            <el-col :span="4" class="flex-box">
              <span class="span-head">消息ID</span>
            </el-col>
            <el-col :span="20">
              <span>{{ log?.msgId }}</span>
            </el-col>
          </el-row>
          <el-divider class="divider" />
          <el-row>
            <el-col :span="4" class="flex-box">
              <span class="span-head">发送状态</span>
            </el-col>
            <el-col :span="20">
              <el-tag :type="log?.success ? 'success' : 'danger'">{{ log?.success ? "成功" : "失败" }}</el-tag>
            </el-col>
          </el-row>
          <el-divider class="divider" />
          <el-row>
            <el-col :span="4" class="flex-box">
              <span class="span-head">错误码</span>
            </el-col>
            <el-col :span="20">
              <span>{{ log?.errcode }}</span>
            </el-col>
          </el-row>
          <el-divider class="divider" />
          <el-row>
            <el-col :span="4" class="flex-box">
              <span class="span-head">错误信息</span>
            </el-col>
            <el-col :span="20">
              <span>{{ log?.errmsg }}</span>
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
          <el-row>
            <el-col :span="4" class="flex-box">
              <span class="span-head">发送时间</span>
            </el-col>
            <el-col :span="20">
              <span>{{ log?.time }}</span>
            </el-col>
          </el-row>
          <el-divider class="divider" />
        </el-scrollbar>
      </el-tab-pane>
      <el-tab-pane label="请求体">
        <el-scrollbar class="scrollbar">
          <pre class="pre">{{ log?.body || "（无）" }}</pre>
        </el-scrollbar>
      </el-tab-pane>
      <el-tab-pane label="返回结果">
        <el-scrollbar class="scrollbar">
          <pre class="pre">{{ log?.result || "（无）" }}</pre>
        </el-scrollbar>
      </el-tab-pane>
    </el-tabs>
  </el-dialog>
</template>
<script lang="ts" setup>
import { computed, ref } from "vue";

const show = ref(false);
const log = ref<WorkwxSendLogProps>();
const MSG_TYPES: Record<string, string> = {
  text: "文本",
  textcard: "文本卡片",
  news: "图文",
  mpnews: "素材图文",
  image: "图片",
  voice: "语音",
  video: "视频",
  file: "文件",
  recall: "撤回",
  upload: "素材上传"
};
const msgTypeLabel = computed(() => {
  const type = log.value?.msgType;
  return type ? (MSG_TYPES[type] ?? type) : "";
});
const acceptParams = (data: WorkwxSendLogProps) => {
  log.value = data;
  show.value = true;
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
.scrollbar {
  height: 550px;
}
.info-scrollbar {
  height: 550px;
}
.pre {
  margin: 0;
  font-family: inherit;
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
