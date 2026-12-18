<template>
  <div class="menu-select-box">
    <el-input v-model="menu" readonly @click="showMenuSelect = true">
      <template #append>
        <el-button icon="CircleClose" @click="menuList = []" />
      </template>
    </el-input>
  </div>
</template>
<script setup lang="ts">
import { ref, watch } from "vue";

const menu = ref("");
const showMenuSelect = ref(false);
const menuList = ref<MenuProps[]>([]);
watch(
  () => menuList.value,
  newVal => {
    menu.value = newVal.map(item => item.title).join(",");
  }
);
</script>
<style scoped lang="scss">
.menu-select-box {
  width: 100%;
}
</style>
