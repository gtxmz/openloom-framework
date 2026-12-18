<template>
  <span class="version-status-tag">
    <el-tag v-if="!version" type="danger" size="small">未发布</el-tag>
    <el-tag v-else-if="version < latestVersion" type="danger" size="small" class="behind-tag">
      <el-icon class="warn-icon"><WarningFilled /></el-icon>
      生效 v{{ version }} / 最新 v{{ latestVersion }}
    </el-tag>
    <el-tag v-else type="info" size="small">v{{ version }}</el-tag>
    <el-tag v-if="hasDraft" type="warning" size="small" class="draft-tag">有草稿</el-tag>
  </span>
</template>

<script setup lang="ts">
import { WarningFilled } from "@element-plus/icons-vue";

defineOptions({ name: "VersionStatusTag" });

withDefaults(
  defineProps<{
    /** 当前生效版本号（0/空=从未发布） */
    version?: number;
    /** 最新版本号（max(当前生效版本, 版本表现存最大版本)） */
    latestVersion?: number;
    /** 是否有未发布的草稿（仅动态页面/动态接口使用） */
    hasDraft?: boolean;
  }>(),
  { version: 0, latestVersion: 0, hasDraft: false }
);
</script>

<style scoped lang="scss">
.version-status-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  .behind-tag {
    display: inline-flex;
    align-items: center;
    gap: 2px;
  }
  .warn-icon {
    font-size: 12px;
  }
  .draft-tag {
    margin-left: 0;
  }
}
</style>
