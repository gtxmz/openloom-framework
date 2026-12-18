<template>
  <NoticeListView type="MESSAGE" />
</template>
<!--我的消息：铃铛"查看全部"消息入口，共享 NoticeListView 固定查询消息类型-->
<script lang="ts" setup>
import NoticeListView from "./NoticeListView.vue";

// 组件 name 需唯一，供 keep-alive include 区分公告/消息两个缓存实例
defineOptions({ name: "MyMessage" });
</script>
