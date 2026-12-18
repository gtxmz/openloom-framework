<template>
  <div class="not-container">
    <img src="@/assets/images/404.png" class="not-img" alt="404" />
    <div class="not-detail">
      <h2>404</h2>
      <h4>抱歉，您访问的页面不存在~🤷‍♂️🤷‍♀️</h4>
      <van-button type="primary" @click="closeCurrent">关闭本页面</van-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from "vue-router";

const router = useRouter();
const closeCurrent = () => {
  router.back();
};
</script>

<style scoped lang="scss">
@use "./index-mobile.scss";
</style>
