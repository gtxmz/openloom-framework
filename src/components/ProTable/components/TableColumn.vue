<template>
  <RenderTableColumn v-bind="column" />
</template>

<script setup lang="tsx">
import { inject, ref, useSlots } from "vue";
import { ColumnProps, PRO_TABLE_SEARCH_KEY, ProTableSearchContext, RenderScope, HeaderRenderScope } from "@/components/ProTable/interface";
import { filterEnum, formatValue, handleProp, handleRowAccordingToProp } from "@/utils";
import HeaderSearch from "./HeaderSearch.vue";

defineProps<{ column: ColumnProps<object> }>();

const slots = useSlots();

const enumMap = inject("enumMap", ref(new Map()));
const searchCtx = inject<ProTableSearchContext | null>(PRO_TABLE_SEARCH_KEY, null);

// 渲染表格数据
const renderCellData = (item: ColumnProps<object>, scope: RenderScope<any>) => {
  return enumMap.value.get(item.prop) && item.isFilterEnum
    ? filterEnum(handleRowAccordingToProp(scope.row, item.prop!), enumMap.value.get(item.prop)!, item.fieldNames)
    : formatValue(handleRowAccordingToProp(scope.row, item.prop!));
};

// 获取 tag 类型
const getTagType = (item: ColumnProps<object>, scope: RenderScope<any>) => {
  return (
    filterEnum(handleRowAccordingToProp(scope.row, item.prop!), enumMap.value.get(item.prop), item.fieldNames, "tag") || "primary"
  );
};

const RenderTableColumn = (item: ColumnProps<object>) => {
  // 剥离 renderHeader：不透传给 el-table-column（避免 Element Plus 告警），转而在 header slot 中调用
  const { renderHeader, ...columnProps } = item;
  return (
    <>
      {item.isShow && (
        <el-table-column
          {...columnProps}
          align={item.align ?? "center"}
          showOverflowTooltip={item.showOverflowTooltip ?? item.prop !== "operation"}
        >
          {{
            default: (scope: RenderScope<any>) => {
              if (item._children) return item._children.map(child => RenderTableColumn(child));
              if (item.render) return item.render(scope);
              if (item.prop && slots[handleProp(item.prop)]) return slots[handleProp(item.prop)]!(scope);
              if (item.tag) return <el-tag type={getTagType(item, scope)}>{renderCellData(item, scope)}</el-tag>;
              return renderCellData(item, scope);
            },
            header: (scope: HeaderRenderScope<any>) => {
              const base = renderHeader
                ? renderHeader(scope)
                : item.prop && slots[`${handleProp(item.prop)}Header`]
                  ? slots[`${handleProp(item.prop)}Header`]!(scope)
                  : item.label;
              // 简约查询：可见列的列头追加查询图标（多级表头父列不在 flatColumns 内，天然排除）
              const searchColumn = searchCtx?.headerSearchMap.value.get(item.prop ?? "");
              if (!searchCtx?.active.value || !searchColumn) return base;
              return (
                <span class="pt-header">
                  <span class="pt-header__label">{base}</span>
                  <HeaderSearch column={searchColumn} />
                </span>
              );
            }
          }}
        </el-table-column>
      )}
    </>
  );
};
</script>
