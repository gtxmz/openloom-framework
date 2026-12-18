<template>
  <div v-if="closed" class="share-closed">
    <div class="share-closed__panel">
      <p class="share-closed__title">分享不可用</p>
      <p class="share-closed__message">{{ closedMessage }}</p>
    </div>
  </div>
  <PageRenderer v-else ref="pageRenderRef" :schema="schema" :device="device" :reload-schema="reloadSchema" />
</template>
<script setup lang="ts">
import { useRoute } from "vue-router";
import { computed, onMounted, onUnmounted, provide, ref } from "vue";
import { dyPageApi } from "@/api/modules/system/dyPage";
import PageRenderer from "@/components/designer/renderer/PageRenderer.vue";
import { provideUploadContext } from "@/components/designer/hooks/useUploadContext";
import type { DeviceType } from "@/components/designer/types";
import { isMobileBrowser } from "@/utils/browser.ts";
import { Message } from "@/utils/message.ts";
import { activateShareContext, deactivateShareContext } from "@/utils/shareContext";
import { ResultEnum } from "@/enums/httpEnum";

const route = useRoute();
const page = ref<string>("");
/** 分享已关闭占位：后端返回607时展示，成功加载后复位 */
const closed = ref(false);
const closedMessage = ref("");
const schema = computed(() => {
  if (page.value) {
    return JSON.parse(page.value);
  }
  return {
    pageName: "未命名页面",
    pageProps: {
      padding: "10px",
      watermark: {
        enabled: false,
        text: "水印文字",
        fontSize: 16,
        color: "#000000",
        opacity: 0.15,
        rotate: -22
      }
    },
    components: [],
    apis: [],
    globalApiCacheDuration: 1
  };
});
const device = isMobileBrowser() ? "mobile" : "pc";
/** 页面渲染器引用：schema 重载后清空文件登记表，避免上一份数据的附件参与移除差异 */
const pageRenderRef = ref<InstanceType<typeof PageRenderer>>();
onMounted(() => {
  // 激活分享上下文：本页面为 /page/:id 匿名分享入口，请求自动携带 sharePageId 头，
  // 后端据此建立分享访问上下文（豁免白名单接口的登录校验）
  const id = (route.params && route.params.id) as string;
  if (id) {
    activateShareContext(id);
  }
  // 注入文件上传上下文：匿名分享页中的 upload/imageUpload 按分享页面 ID 受控
  provideUploadContext(computed(() => (id ? { type: "PAGE", id } : null)));
  loadPage();
});
onUnmounted(() => {
  deactivateShareContext();
});

/**
 * 加载动态页面配置：分享入口调专用接口（后端按页面ID强制校验分享开关），
 * 重新获取最新 schema 并更新 page，schema computed 随之重新解析出新对象，驱动 PageRenderer 重新渲染。
 */
async function loadPage() {
  const id = (route.params && route.params.id) as string;
  if (!id) {
    Message.error("未获取到动态页面配置id");
    return;
  }
  try {
    const data = await dyPageApi().getShareSchema(id);
    if (!data.data) {
      Message.error(`获取id[${id}]对应schema为空`);
      return;
    }
    page.value = data.data;
    // 分享重新开启后复位占位，恢复页面渲染
    closed.value = false;
    closedMessage.value = "";
    // 重新装载页面：上一条记录/上一份 schema 的附件登记全部作废
    pageRenderRef.value?.resetFileRegistry?.();
  } catch (e: any) {
    if (e && e.code === 401) return;
    // 分享已关闭：展示专用占位，不弹全局错误（拦截器对该码已放行）
    if (e && e.code === ResultEnum.SHARE_CLOSED) {
      closed.value = true;
      closedMessage.value = e.msg || "该动态页面未开启分享功能，分享链接已失效";
      return;
    }
    Message.error(`获取id[${id}]对应schema失败`);
  }
}

/** 下拉刷新时的 schema 重载回调（由 PageRenderer 移动端下拉刷新触发） */
async function reloadSchema() {
  await loadPage();
}
// tokenInvalid 在分享页静默：匿名访客无登录态，接口 401 不应跳登录页（其余请求失败由全局拦截统一提示）
</script>
<style scoped lang="scss">
.share-closed {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100vh;
  padding: 24px;
  background: #f5f7fa;
}

.share-closed__panel {
  max-width: 420px;
  padding: 32px 28px;
  text-align: center;
  background: #fff;
  border-radius: 8px;
  box-shadow: 0 2px 12px rgb(0 0 0 / 6%);
}

.share-closed__title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: #303133;
}

.share-closed__message {
  margin: 8px 0 0;
  font-size: 14px;
  line-height: 1.6;
  color: #909399;
}
</style>
