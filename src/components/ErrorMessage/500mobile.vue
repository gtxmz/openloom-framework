<template>
  <div class="not-container">
    <img src="@/assets/images/500.png" class="not-img" alt="500" />
    <div class="not-detail">
      <h2>500</h2>
      <h4>抱歉，您的网络不见了~🤦‍♂️🤦‍♀️</h4>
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
