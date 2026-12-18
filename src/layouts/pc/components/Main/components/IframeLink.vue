<template>
  <div class="card content-box iframe-container">
    <iframe v-if="show" :src="url" class="full-iframe" />
  </div>
</template>
<script lang="ts" setup>
import { useRoute } from "vue-router";
import { nextTick, onBeforeMount, ref, watch } from "vue";
import { useAuthStore } from "@/stores/modules/auth";
import { authApi } from "@/api/modules/platform/auth";
import mittBus from "@/utils/mittBus";
//当url参数为空时则使用路由中的url参数
const route = useRoute();

interface Props {
  url?: string;
}

let routePath = "";
const show = ref(true);
const props = defineProps<Props>();
const url = ref(props.url ?? (route.meta.url as string));
//监听props.url变化，避免页签关闭后组件复用错位导致显示内容错误
watch(
  () => props.url,
  v => {
    if (v) url.value = v;
  }
);
onBeforeMount(async () => {
  routePath = route.path;
  let menu = useAuthStore().flatMenuListGet.find(item => item.path === route.path);
  if (menu && menu.type === "FINE_REPORT" && menu.meta.reportUrl) {
    const { data } = await authApi().getReportSsoUrl(menu.meta.reportUrl);
    if (data) {
      route.meta.url = data;
      url.value = data;
    }
  }
});
//监听需要刷新iframe的事件
mittBus.on("refreshIframe", async path => {
  if (path === routePath) {
    let menu = useAuthStore().flatMenuListGet.find(item => item.path === route.path);
    if (menu && menu.type === "FINE_REPORT" && menu.meta.reportUrl) {
      const { data } = await authApi().getReportSsoUrl(menu.meta.reportUrl);
      if (data) {
        route.meta.url = data;
        url.value = data;
      }
    }
    show.value = false;
    nextTick(() => {
      show.value = true;
    });
  }
});
</script>
<style lang="scss" scoped>
.full-iframe {
  width: 100%;
  height: 100%;
  border: none;
}

.iframe-container {
  padding: 0;
}
</style>
