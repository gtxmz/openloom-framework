<template>
  <CellFormWrapper :rows="rows" :row-model="row" :row-index="rowIndex" :field="field" :container-id="containerId">
    <ComponentRenderer :schema="schema" :mode="mode" :model-value="modelValue" />
  </CellFormWrapper>
</template>

<script setup lang="ts">
// 业务列表单元格内的设计器组件渲染：复用动态行的行上下文与行级表单上下文，
// 使组件事件可读 row/rowIndex/rows、containerComponentId 指向业务列表，并按行注册实例。
import { computed } from "vue";
import CellFormWrapper from "../form/CellFormWrapper.vue";
import ComponentRenderer from "../ComponentRenderer.vue";
import { provideUploadContext } from "../../hooks/useUploadContext";
import { buildBizRowUploadContext } from "../../hooks/uploadRowContext";
import { getSharePageId } from "@/utils/shareContext";
import type { ComponentSchema } from "../../types";

defineOptions({ name: "BizColumnCell" });

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  rows: Record<string, any>[];
  row: Record<string, any>;
  rowIndex: number;
  field: string;
  containerId: string;
  /** 业务主模型ID：附件在表单中以 BIZ_DATA(行ID, 模型ID) 登记，展示时需据此命中记录 */
  modelId?: string;
}>();

/**
 * 单元格行级文件上下文：业务列表行来自已通过列表权限校验的 /bizData/page，
 * 附件按行注入后文件读取才能与上传时的 BIZ_DATA 记录对齐。
 * 只读：列表单元格只展示，不允许上传/删除；示例数据行与分享页不注入，原因见构造函数。
 */
provideUploadContext(
  computed(() =>
    buildBizRowUploadContext({
      mode: props.mode,
      rowId: props.row?.id,
      modelId: props.modelId,
      sharePageId: getSharePageId()
    })
  )
);
</script>
