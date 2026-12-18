<template>
  <div class="header-icon">
    <!--<AssemblySize id="assemblySize" />-->
    <Message id="message" />
    <SearchMenu id="searchMenu" />
    <Fullscreen id="fullscreen" />
    <Avatar />
  </div>
</template>

<script lang="ts" setup>
import SearchMenu from "./components/SearchMenu.vue";
import Fullscreen from "./components/Fullscreen.vue";
import Avatar from "./components/Avatar.vue";
import Message from "./components/Message.vue";
</script>

<style lang="scss" scoped>
.header-icon {
  display: inline-flex;
  align-items: center;
  & > * {
    margin-right: 15px;
    color: var(--el-header-text-color);
  }
}
</style>
