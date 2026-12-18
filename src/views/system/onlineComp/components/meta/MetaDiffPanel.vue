<template>
  <div class="meta-diff-panel">
    <div class="meta-diff-stats">
      <span class="stat stat--added">+{{ result.added }} 新增</span>
      <span class="stat stat--modified">~{{ result.modified }} 修改</span>
      <span class="stat stat--removed">-{{ result.removed }} 删除</span>
      <span class="stat-hint">共 {{ result.total }} 处差异</span>
    </div>

    <el-empty v-if="!result.total" description="两个版本的元数据一致" :image-size="60" />

    <el-collapse v-else v-model="activeGroups" class="meta-diff-groups">
      <el-collapse-item v-for="group in result.groups" :key="group.key" :name="group.key">
        <template #title>
          <span class="group-title">{{ group.title }}</span>
          <span class="group-count">{{ group.entries.length }}</span>
        </template>
        <div v-for="entry in group.entries" :key="entry.key" class="diff-row">
          <el-tag :type="tagType(entry.status)" size="small" effect="plain" class="diff-row__tag">
            {{ tagText(entry.status) }}
          </el-tag>
          <span class="diff-row__label" :title="entry.label">{{ entry.label }}</span>
          <div class="diff-row__values">
            <template v-if="entry.status !== 'added'">
              <div v-if="isStructured(entry.oldValue)" class="diff-box diff-box--old">
                <VueJsonPretty :data="entry.oldValue" :deep="1" showLength showIcon />
              </div>
              <el-tooltip
                v-else
                :content="formatFull(entry.oldValue)"
                :show-after="300"
                placement="top"
                popper-class="meta-diff-popper"
              >
                <span class="diff-text diff-text--old">{{ formatShort(entry.oldValue) }}</span>
              </el-tooltip>
            </template>
            <span v-if="entry.status === 'modified'" class="diff-arrow">→</span>
            <template v-if="entry.status !== 'removed'">
              <div v-if="isStructured(entry.newValue)" class="diff-box diff-box--new">
                <VueJsonPretty :data="entry.newValue" :deep="1" showLength showIcon />
              </div>
              <el-tooltip
                v-else
                :content="formatFull(entry.newValue)"
                :show-after="300"
                placement="top"
                popper-class="meta-diff-popper"
              >
                <span class="diff-text diff-text--new">{{ formatShort(entry.newValue) }}</span>
              </el-tooltip>
            </template>
          </div>
        </div>
      </el-collapse-item>
    </el-collapse>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import VueJsonPretty from "vue-json-pretty";
import "vue-json-pretty/lib/styles.css";
import { diffOnlineMeta, type MetaDiffStatus } from "./metaDiff";

defineOptions({ name: "MetaDiffPanel" });

const props = defineProps<{
  /** 旧元数据（版本 A） */
  oldMeta?: string;
  /** 新元数据（版本 B） */
  newMeta?: string;
}>();

const result = computed(() => diffOnlineMeta(props.oldMeta, props.newMeta));
const activeGroups = ref<string[]>([]);

/** 默认展开全部分组，切换对比项时重置 */
watch(
  () => [props.oldMeta, props.newMeta],
  () => {
    activeGroups.value = result.value.groups.map(group => group.key);
  },
  { immediate: true }
);

const tagType = (status: MetaDiffStatus) =>
  status === "added" ? "success" : status === "removed" ? "danger" : "warning";

const tagText = (status: MetaDiffStatus) =>
  status === "added" ? "新增" : status === "removed" ? "删除" : "修改";

/** vue-json-pretty 的 data 只接受 JSON 值，类型守卫需收窄到对象/数组 */
const isStructured = (value: unknown): value is unknown[] | Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** 单行展示：字符串直出，空值占位 */
function formatShort(value: unknown): string {
  if (value === undefined || value === null) return "（空）";
  if (typeof value === "string") return value || "（空字符串）";
  return String(value);
}

/** 悬停展示完整值 */
function formatFull(value: unknown): string {
  if (value === undefined || value === null) return "（空）";
  if (typeof value === "string") return value || "（空字符串）";
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}
</script>

<style lang="scss" scoped>
.meta-diff-panel {
  height: 100%;
  overflow: auto;
}

.meta-diff-stats {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  border-radius: 6px;
  background: var(--el-fill-color-lighter);
  font-size: 13px;

  .stat {
    font-weight: 600;

    &--added {
      color: var(--el-color-success);
    }

    &--modified {
      color: var(--el-color-warning);
    }

    &--removed {
      color: var(--el-color-danger);
    }
  }

  .stat-hint {
    margin-left: auto;
    color: var(--el-text-color-secondary);
    font-weight: 400;
  }
}

.meta-diff-groups {
  margin-top: 8px;
  border-top: none;

  :deep(.el-collapse-item__header) {
    font-weight: 600;
  }

  .group-title {
    margin-right: 8px;
  }

  .group-count {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 9px;
    background: var(--el-color-primary-light-9);
    color: var(--el-color-primary);
    font-size: 12px;
    font-weight: 400;
  }
}

.diff-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px 10px;
  border-bottom: 1px dashed var(--el-border-color-lighter);

  &:last-child {
    border-bottom: none;
  }

  &__tag {
    flex: none;
    margin-top: 2px;
  }

  &__label {
    flex: none;
    width: 220px;
    padding-top: 2px;
    color: var(--el-text-color-regular);
    font-size: 13px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__values {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: flex-start;
    gap: 6px;
    flex-wrap: wrap;
  }
}

.diff-text {
  display: inline-block;
  vertical-align: bottom;
  max-width: 100%;
  min-height: 18px;
  padding: 1px 4px;
  border-radius: 3px;
  font-size: 12px;
  font-family: Consolas, Monaco, monospace;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-all;

  &--old {
    background: var(--el-color-danger-light-9);
    color: var(--el-color-danger);
    text-decoration: line-through;
  }

  &--new {
    background: var(--el-color-success-light-9);
    color: var(--el-color-success);
  }
}

.diff-arrow {
  padding-top: 2px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.diff-box {
  max-width: 100%;
  max-height: 240px;
  padding: 4px 8px;
  border-radius: 4px;
  overflow: auto;
  font-size: 12px;

  &--old {
    background: var(--el-color-danger-light-9);
  }

  &--new {
    background: var(--el-color-success-light-9);
  }

  :deep(.vjs-tree) {
    color: inherit;
  }
}
</style>

<style lang="scss">
.meta-diff-popper.el-popper {
  max-width: 480px;

  .el-popper__inner,
  .el-tooltip__popper {
    white-space: pre-wrap;
    word-break: break-all;
  }
}
</style>
