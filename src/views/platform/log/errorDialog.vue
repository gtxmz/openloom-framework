<template>
  <el-dialog v-model="show" :close-on-click-modal="false" destroy-on-close draggable title="错误详情" width="1100px">
    <el-scrollbar class="scrollbar">
      {{ stackTrace }}
    </el-scrollbar>
  </el-dialog>
</template>
<script lang="ts" setup>
import { ref } from "vue";

const show = ref(false);
const stackTrace = ref<string | undefined>();
const acceptParams = (data?: string) => {
  show.value = true;
  stackTrace.value = data;
};
defineExpose({
  acceptParams
});
</script>
<style lang="scss" scoped>
.scrollbar {
  height: 550px;
  white-space: pre;
}
</style>
