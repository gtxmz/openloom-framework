<template>
  <span class="pt-header-search" @mousedown.stop>
    <span
      ref="triggerRef"
      class="pt-header-search__trigger"
      :class="{ 'is-active': isActive, 'is-disabled': disabled }"
      @click.stop="toggle"
    >
      <el-tooltip :enterable="false" :content="isActive ? '已设置查询条件' : disabled ? '画布中仅展示筛选入口' : '筛选'" effect="dark" placement="top">
        <span class="pt-header-search__icon">
          <Icon icon="ep:filter" width="13" />
          <span v-if="isActive" class="pt-header-search__dot"></span>
        </span>
      </el-tooltip>
    </span>
    <!-- 受控 + virtual-triggering：EP 不会因点击日历面板或控件失焦而关掉弹层 -->
    <el-popover
      :visible="visible"
      :virtual-ref="triggerRef ?? undefined"
      virtual-triggering
      :teleported="true"
      :width="popoverWidth"
      placement="bottom-start"
      popper-class="pt-header-search__popover"
    >
      <div ref="panelRef" class="pt-header-search__panel" @mousedown.self="visible = false">
        <div class="pt-header-search__label">{{ column.search?.label ?? column.label }}</div>
        <SearchFormItem :column="column" :search-param="draft" @on-enter="onConfirm" />
        <div class="pt-header-search__footer">
          <el-button link type="primary" @click="onClear">清空</el-button>
          <el-button :loading="loading" size="small" type="primary" @click="onConfirm">查询</el-button>
        </div>
      </div>
    </el-popover>
  </span>
</template>

<script lang="ts" setup>
import { computed, inject, ref } from "vue";
import { Icon } from "@iconify/vue/dist/offline";
import SearchFormItem from "@/components/SearchForm/components/SearchFormItem.vue";
import { ColumnProps, PRO_TABLE_SEARCH_KEY, ProTableSearchContext } from "@/components/ProTable/interface";
import { useSearchDraft, searchKeyOf } from "@/components/ProTable/hooks/useSearchDraft";
import { resolvePopoverWidth } from "@/components/ProTable/hooks/searchPopoverWidth";
import { usePopoverDismiss } from "@/components/ProTable/hooks/usePopoverDismiss";

const props = defineProps<{ column: ColumnProps<object> }>();

const ctx = inject<ProTableSearchContext | null>(PRO_TABLE_SEARCH_KEY, null);

const visible = ref(false);
const triggerRef = ref<HTMLElement | null>(null);
const panelRef = ref<HTMLElement | null>(null);
const loading = computed(() => ctx?.loading.value === true);
const popoverWidth = computed(() => resolvePopoverWidth([props.column]));
const isActive = computed(() => ctx?.appliedKeys.value.has(searchKeyOf(props.column)) === true);
/** 查询交互禁用（设计画布）：图标可见但不可点开 */
const disabled = computed(() => ctx?.disabled.value === true);

const { draft, openDraft } = useSearchDraft(() => [props.column], column => ctx?.getSearchValue(column));

usePopoverDismiss(visible, triggerRef, panelRef);

const toggle = () => {
  if (disabled.value) return;
  if (visible.value) {
    visible.value = false;
    return;
  }
  openDraft();
  visible.value = true;
};

const onConfirm = () => {
  ctx?.confirmSearch([props.column], draft);
  visible.value = false;
};

const onClear = () => {
  ctx?.clearColumns([props.column]);
  visible.value = false;
};
</script>

<style lang="scss" scoped>
.pt-header-search {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;

  &__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  &__trigger {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    border-radius: 3px;
    color: var(--el-text-color-placeholder);
    cursor: pointer;
    transition: color 0.2s;

    &:hover {
      color: var(--el-color-primary);
      background-color: var(--el-fill-color-light);
    }

    &.is-active {
      color: var(--el-color-primary);
    }

    /* 设计画布：仅视觉展示，不可点开 */
    &.is-disabled {
      cursor: default;
      opacity: 0.55;

      &:hover {
        color: var(--el-text-color-placeholder);
        background-color: transparent;
      }
    }
  }

  &__dot {
    position: absolute;
    top: 1px;
    right: 1px;
    width: 5px;
    height: 5px;
    background-color: var(--el-color-primary);
    border-radius: 50%;
  }

  &__panel {
    display: flex;
    flex-direction: column;
    gap: 8px;

    /* 控件撑满弹层宽度：日期区间自带 350px 固定宽，会溢出弹层。
       EP 的宽度规则是 .el-date-editor.el-input__wrapper（2 个类），与本文件 scoped 规则同特异性
       且 EP 在产物里排得更靠后，故叠 [class] 提到 (0,3,0) 胜出，不依赖插入顺序也不用 !important。
       弹层档位（264 / 300 / 340）由 resolvePopoverWidth 按控件类型给出 */
    > :deep([class]) {
      box-sizing: border-box;
      width: 100%;
    }
  }

  &__label {
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-regular);
  }

  &__footer {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    padding-top: 4px;
    border-top: 1px solid var(--el-border-color-lighter);
  }
}
</style>

<style lang="scss">
/* 弹层由 el-popover teleport 到 body，scoped 样式覆盖不到，单独用非 scoped 块。
   popper 的 padding 归零、内边距移到面板：点击 popper 的 padding 外圈即面板外空白，统一按外部点击关闭 */
.el-popover.el-popper.pt-header-search__popover {
  padding: 0;
}

.pt-header-search__popover .pt-header-search__panel {
  padding: 12px;
}
</style>
