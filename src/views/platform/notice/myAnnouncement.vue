<template>
  <NoticeListView type="ANNOUNCEMENT" />
</template>
<!--我的公告：铃铛"查看全部"公告入口，共享 NoticeListView 固定查询公告类型-->
<script lang="ts" setup>
import NoticeListView from "./NoticeListView.vue";

// 组件 name 需唯一，供 keep-alive include 区分公告/消息两个缓存实例
defineOptions({ name: "MyAnnouncement" });
</script>
