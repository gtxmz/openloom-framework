<template>
  <span class="pt-more-search">
    <span ref="triggerRef" class="pt-more-search__hit" :class="{ 'is-disabled': disabled }" @click.stop="toggle">
      <el-tooltip :enterable="false" :content="disabled ? '画布中仅展示筛选入口' : '更多筛选'" effect="dark" placement="top">
        <span class="pt-more-search__tip">
          <el-button :disabled="loading || disabled" circle>
            <Icon icon="ep:filter" width="18" />
          </el-button>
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
      placement="bottom-end"
      popper-class="pt-more-search__popover"
    >
      <div ref="panelRef" class="pt-more-search__panel" @mousedown.self="visible = false">
        <div v-for="column in columns" :key="searchKeyOf(column)" class="pt-more-search__item">
          <div class="pt-more-search__label">{{ column.search?.label ?? column.label }}</div>
          <SearchFormItem :column="column" :search-param="draft" @on-enter="onConfirm" />
        </div>
        <div class="pt-more-search__footer">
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
import { searchKeyOf, useSearchDraft } from "@/components/ProTable/hooks/useSearchDraft";
import { resolvePopoverWidth } from "@/components/ProTable/hooks/searchPopoverWidth";
import { usePopoverDismiss } from "@/components/ProTable/hooks/usePopoverDismiss";

const props = defineProps<{ columns: ColumnProps<object>[] }>();

const ctx = inject<ProTableSearchContext | null>(PRO_TABLE_SEARCH_KEY, null);

const visible = ref(false);
const triggerRef = ref<HTMLElement | null>(null);
const panelRef = ref<HTMLElement | null>(null);
const loading = computed(() => ctx?.loading.value === true);
const popoverWidth = computed(() => resolvePopoverWidth(props.columns));
/** 查询交互禁用（设计画布）：图标可见但不可点开 */
const disabled = computed(() => ctx?.disabled.value === true);

const { draft, openDraft } = useSearchDraft(() => props.columns, column => ctx?.getSearchValue(column));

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
  ctx?.confirmSearch(props.columns, draft);
  visible.value = false;
};

const onClear = () => {
  ctx?.clearColumns(props.columns);
  visible.value = false;
};
</script>

<style lang="scss" scoped>
/* 触发区与 tooltip 悬停区都落在 span 上，尺寸对齐按钮 */
.pt-more-search__hit,
.pt-more-search__tip {
  display: inline-flex;
  align-items: center;
}

.pt-more-search__panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 60vh;
  overflow-y: auto;
}

.pt-more-search__item {
  display: flex;
  flex-direction: column;
  gap: 4px;

  /* 控件撑满弹层宽度：日期区间自带 350px 固定宽，会溢出弹层。
     EP 的宽度规则是 .el-date-editor.el-input__wrapper（2 个类），与本文件 scoped 规则同特异性
     且 EP 在产物里排得更靠后，故叠 [class] 提到 (0,3,0) 胜出，不依赖插入顺序也不用 !important。
     弹层档位（264 / 300 / 340）由 resolvePopoverWidth 按控件类型取最宽档 */
  > :deep([class]) {
    box-sizing: border-box;
    width: 100%;
  }
}

.pt-more-search__label {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-regular);
}

.pt-more-search__footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 4px;
  border-top: 1px solid var(--el-border-color-lighter);
}
</style>

<style lang="scss">
/* 弹层由 el-popover teleport 到 body，scoped 样式覆盖不到，单独用非 scoped 块。
   popper 的 padding 归零、内边距移到面板：点击 popper 的 padding 外圈即面板外空白，统一按外部点击关闭 */
.el-popover.el-popper.pt-more-search__popover {
  padding: 0;
}

.pt-more-search__popover .pt-more-search__panel {
  padding: 12px;
}
</style>
