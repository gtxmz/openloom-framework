<template>
  <!-- 移动端：schema 未就绪前渲染页内 loading/失败态，避免空壳白屏；PC 端行为不变 -->
  <PageRenderer
    v-if="!isMobile || (!loading && !failed)"
    ref="pageRenderRef"
    :schema="schema"
    :device="device"
    :reload-schema="reloadSchema"
  />
  <div v-else class="dynamic-page-state">
    <van-loading v-if="loading" size="24" vertical>加载中…</van-loading>
    <van-empty v-else image="error" description="页面加载失败">
      <van-button round type="primary" size="small" @click="loadPage()">重新加载</van-button>
    </van-empty>
  </div>
</template>
<script setup lang="ts">
import { useRoute } from "vue-router";
import { computed, onMounted, provide, ref } from "vue";
import { dyPageApi } from "@/api/modules/system/dyPage";
import PageRenderer from "@/components/designer/renderer/PageRenderer.vue";
import { DYNAMIC_PAGE_ID_KEY } from "@/components/designer/hooks/useDynamicPageId";
import { provideUploadContext } from "@/components/designer/hooks/useUploadContext";
import type { DeviceType } from "@/components/designer/types";
import { isMobileBrowser } from "@/utils/browser.ts";
import { Message } from "@/utils/message.ts";

const route = useRoute();
const page = ref<string>("");
/** 当前动态页面 id（优先路由 meta，其次 query 参数） */
const dynamicPageId = computed(() => (route.meta.dynamicPageId as string) || (route.query.dynamicPageId as string) || null);
// 注入给 AI 助手等需要动态页面上下文的运行时组件（设计画布/预览场景无此注入，消费端已带默认值兜底）
provide(DYNAMIC_PAGE_ID_KEY, dynamicPageId);
// 注入文件上传上下文：动态页面中的 upload/imageUpload 组件按页面 ID 受控
provideUploadContext(computed(() => (dynamicPageId.value ? { type: "PAGE", id: dynamicPageId.value } : null)));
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
/** 移动端由页内 loading 接管控件加载反馈 */
const isMobile = device === "mobile";
/** 首屏加载态：移动端首帧即显示，避免空壳一帧 */
const loading = ref(isMobile);
/** 首载失败标记：仅在从未成功加载出内容时进入失败态 */
const failed = ref(false);
/** 页面渲染器引用：schema 重载后清空文件登记表，避免上一份数据的附件参与移除差异 */
const pageRenderRef = ref<InstanceType<typeof PageRenderer>>();
onMounted(() => {
  loadPage();
});

/**
 * 加载动态页面配置：重新调用 getById 获取最新 schema 并更新 page，
 * schema computed 随之重新解析出新对象，驱动 PageRenderer 重新渲染。
 * @param isRefresh 下拉刷新场景：不重开整页 loading，失败时保留已有内容
 */
async function loadPage(isRefresh = false) {
  const id = dynamicPageId.value;
  if (!isRefresh) {
    loading.value = true;
    failed.value = false;
  }
  try {
    if (!id) {
      Message.error("未获取到动态页面配置id");
      failed.value = !page.value;
      return;
    }
    // 移动端关闭请求级全屏 loading：由页内 loading 呈现，避免遮罩叠加并锁住底部页签
    const data = await dyPageApi().getSchema(id, isMobile ? { loading: false } : undefined);
    if (!data.data) {
      Message.error(`获取id[${id}]对应schema为空`);
      failed.value = !page.value;
      return;
    }
    page.value = data.data;
    failed.value = false;
    // 重新装载页面：上一条记录/上一份 schema 的附件登记全部作废
    pageRenderRef.value?.resetFileRegistry?.();
  } catch {
    Message.error(`获取id[${id}]对应schema失败`);
    failed.value = !page.value;
  } finally {
    if (!isRefresh) loading.value = false;
  }
}

/** 下拉刷新时的 schema 重载回调（由 PageRenderer 移动端下拉刷新触发） */
async function reloadSchema() {
  await loadPage(true);
}
</script>
<style scoped lang="scss">
// 移动端加载/失败态：撑满内容区并居中，与布局层切换遮罩同位置同款式
.dynamic-page-state {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #969799;
}
</style>
