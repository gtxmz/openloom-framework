<template>
  <el-dialog v-model="show" title="选择用户" draggable width="800px" align-center append-to-body />
</template>
<script setup lang="ts">
const list = defineModel<MenuProps[]>("list", { default: () => [] });
const show = defineModel<boolean>("show", { required: false, default: false });
</script>
<style scoped lang="scss"></style>
