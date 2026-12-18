<template>
  <div v-if="columns.length" class="card table-search">
    <component :is="isNestedInForm ? 'div' : 'el-form'" ref="formRef" :model="isNestedInForm ? undefined : searchParam">
      <Grid ref="gridRef" :collapsed="collapsed" :cols="searchCol" :gap="[10, 0]">
        <GridItem v-for="(item, index) in columns" :key="item.prop" :index="index" v-bind="getResponsive(item)">
          <el-form-item>
            <template #label>
              <el-space :size="4">
                <span>{{ `${item.search?.label ?? item.label}` }}</span>
                <el-tooltip
                  v-if="item.search?.tooltip"
                  :enterable="false"
                  :content="item.search?.tooltip"
                  effect="dark"
                  placement="top"
                >
                  <i :class="'iconfont icon-yiwen'" />
                </el-tooltip>
              </el-space>
            </template>
            <SearchFormItem :column="item" :search-param="searchParam" @on-enter="search" />
          </el-form-item>
        </GridItem>
        <GridItem suffix>
          <div class="operation">
            <el-button :loading="props.loading" type="primary" @click="search">
              <Icon icon="ep:search" width="16" style="margin-right: 4px" />搜索
            </el-button>
            <el-button @click="reset"> <Icon icon="ep:refresh-left" width="16" style="margin-right: 4px" />重置 </el-button>
            <el-button v-if="showCollapse" class="search-isOpen" link type="primary" @click="collapsed = !collapsed">
              {{ collapsed ? "展开" : "合并" }}
              <el-icon class="el-icon--right">
                <component :is="collapsed ? ArrowDown : ArrowUp" />
              </el-icon>
            </el-button>
          </div>
        </GridItem>
      </Grid>
    </component>
  </div>
</template>
<script lang="ts" setup>
import { computed, inject, ref } from "vue";
import { ColumnProps } from "@/components/ProTable/interface";
import { BreakPoint } from "@/components/Grid/interface";
import { ArrowDown, ArrowUp } from "@element-plus/icons-vue";
import { Icon } from "@iconify/vue/dist/offline";
import SearchFormItem from "./components/SearchFormItem.vue";
import Grid from "@/components/Grid/index.vue";
import GridItem from "@/components/Grid/components/GridItem.vue";
import type { DefaultRow } from "element-plus/es/components/table/src/table/defaults";

interface ProTableProps<T extends DefaultRow> {
  columns?: ColumnProps<T>[]; // 搜索配置列
  searchParam?: { [key: string]: any }; // 搜索参数
  searchCol: number | Record<BreakPoint, number>;
  search: (params: any) => void; // 搜索方法
  reset: (params: any) => void; // 重置方法
  defaultExpand?: boolean; // 是否默认展开
  loading?: boolean;
}

//页面是否被激活，用于enter监听触发时判断是否要执行搜索
//let actived = false;
// 检测是否嵌套在父级 el-form 中（如设计器 PageRenderer 的表单），避免 HTML 嵌套 <form> 导致行为异常
const designerFormData = inject<Record<string, any> | null>("designerFormData", null);
const isNestedInForm = computed(() => designerFormData !== null);

// 默认值
const props = withDefaults(defineProps<ProTableProps<any>>(), {
  columns: () => [],
  searchParam: () => ({}),
  defaultExpand: false,
  loading: false
});

const maxLabelWidth = computed(() => {
  let px = props.columns.reduce((prev, current) => {
    let label = current.search?.label ?? current.label;
    let w = label ? label.length * 14 + 12 : 0;
    return Math.max(prev, w);
  }, 0);
  return px + "px";
});

// 获取响应式设置
const getResponsive = (item: ColumnProps<object>) => {
  return {
    span: item.search?.span,
    offset: item.search?.offset ?? 0,
    xs: item.search?.xs,
    sm: item.search?.sm,
    md: item.search?.md,
    lg: item.search?.lg,
    xl: item.search?.xl
  };
};

// 是否默认折叠搜索项
const collapsed = ref(!props.defaultExpand);

// 获取响应式断点
const gridRef = ref();
const breakPoint = computed<BreakPoint>(() => gridRef.value?.breakPoint);

// 判断是否显示 展开/合并 按钮
const showCollapse = computed(() => {
  let show = false;
  props.columns.reduce((prev, current) => {
    prev +=
      (current.search![breakPoint.value]?.span ?? current.search?.span ?? 1) +
      (current.search![breakPoint.value]?.offset ?? current.search?.offset ?? 0);
    if (typeof props.searchCol !== "number") {
      if (prev >= props.searchCol[breakPoint.value]) show = true;
    } else {
      if (prev >= props.searchCol) show = true;
    }
    return prev;
  }, 0);
  return show;
});
</script>
<style lang="scss" scoped>
:deep(.el-form-item) {
  margin-bottom: var(--element-spacing);
}
:deep(.el-form-item__label) {
  width: v-bind(maxLabelWidth) !important;
  font-size: 14px;
  line-height: 16px !important;
  flex: none !important;
  justify-content: flex-end;
  align-items: center;
}
:deep(.el-form-item__content) {
  flex: 1 !important;
}
</style>
