<template>
  <el-dialog
    v-model="visible"
    class="print-preview-dialog"
    append-to-body
    fullscreen
    destroy-on-close
    :close-on-click-modal="false"
  >
    <template #header>
      <span class="preview-dialog-title">模板预览</span>
    </template>
    <div v-loading="loading" class="preview-body">
      <PrintRenderer v-if="report && doc" :report="report" />
      <el-empty v-else-if="!loading" description="模板内容为空，请先在设计器中设计模板" :image-size="80" />
    </div>
  </el-dialog>
</template>

<script lang="ts" setup>
import { ref, watch } from "vue";
import PrintRenderer from "./PrintRenderer.vue";
import { buildMockPrintData, applyMockImages, type MockDetailSource } from "./previewData";
import { buildImpliedExpansions } from "./impliedExpansions";
import { collectImageFieldRefs } from "./imageField";
import { parsePrintTemplateDoc } from "./types";
import { loadDictItems } from "@/components/ConditionGroupEditor/dictOptions";
import { bizDesignApi } from "@/api/modules/system/bizDesign";
import type { DataModel } from "@/components/WorkflowEditor/types";

defineOptions({ name: "PrintTemplatePreviewDialog" });

/** 弹窗显示状态 */
const visible = defineModel<boolean>({ default: false });

const props = defineProps<{
  /** 当前设计内容的模板文档 JSON（工作簿快照 + 绑定 + 明细扩展 + 页眉页脚） */
  doc: string;
  /** 设计器字段树（主表字段 + 子表节点），用于生成模拟数据 */
  dataModel: DataModel[];
  /** 关联的主表数据模型ID（有值时读取字段元数据，用于字典字段取标签） */
  modelId?: string;
  /** 纸张尺寸 */
  paperSize: string;
  /** 纸张方向 */
  orientation: string;
  /** 页边距 JSON（{top,right,bottom,left}，单位 mm） */
  margins: string;
}>();

/** 模拟数据与字段元数据加载状态 */
const loading = ref(false);
/** 打印渲染入参（模板文档 + 模拟数据 + 设计器当前纸张配置） */
const report = ref<BizPrintRenderData>();

/**
 * 读取主表字段元数据
 * <p>用于字典字段取字典项标签（dictId）；未关联模型或请求失败时静默降级为空数组。</p>
 * @returns 字段元数据列表
 */
const loadFields = async (): Promise<BizDataModelField[]> => {
  if (!props.modelId) return [];
  try {
    const res = await bizDesignApi().getModelFieldList({ modelId: props.modelId });
    return res.data ?? [];
  } catch {
    return [];
  }
};

/**
 * 预载字典项
 * <p>字典项缓存是同步读取的，先预载一次才能让模拟数据取到字典项名称；失败静默忽略。</p>
 * @param fields 字段元数据列表
 */
const preloadDicts = async (fields: BizDataModelField[]) => {
  const dictIds = Array.from(new Set(fields.map(field => field.dictId).filter((id): id is string => Boolean(id))));
  await Promise.all(dictIds.map(dictId => loadDictItems(dictId) ?? Promise.resolve()));
};

/**
 * 收集模板里已配置的明细区，用于兜底补齐模拟明细数据
 * <p>扩展区的 subCode 是渲染取数键；即使字段树里取不到对应子表节点，
 * 也要按列 key 造出多行数据，保证预览至少 2 组明细。
 * 只绑了明细字段、没有扩展区的模板（直接拖字段）按行推导隐式扩展区后一并纳入。</p>
 * @returns 明细区数据源列表
 */
const collectDetailSources = (): MockDetailSource[] => {
  const doc = parsePrintTemplateDoc(props.doc);
  if (!doc) return [];
  const configured = doc.expansions ?? [];
  const sheetIds = Object.keys(doc.workbook?.sheets ?? {});
  const implied = sheetIds.flatMap(sheetId =>
    buildImpliedExpansions(sheetId, doc.bindings ?? {}, configured)
  );
  return [...configured, ...implied].map(expansion => ({
    subCode: expansion.subCode,
    columnKeys: Object.values(expansion.columns ?? {}),
    // 父格分组只对纵向生效，横向扩展的 groupBy 不参与模拟数据分桶
    groupBy: expansion.direction === "horizontal" ? undefined : String(expansion.groupBy ?? "").trim() || undefined
  }));
};

/** 构建渲染入参：当前文档快照 + 模拟数据 + 设计器当前纸张配置（只读，不触发保存） */
const buildReport = async () => {
  loading.value = true;
  report.value = undefined;
  try {
    const fields = await loadFields();
    await preloadDicts(fields);
    const doc = parsePrintTemplateDoc(props.doc);
    // 业务字段图片在模拟数据里没有真实文件 ID：按模板里的 [IMG:字段] 补示例图片，避免预览出现空白格
    const data = applyMockImages(
      buildMockPrintData(props.dataModel, fields, collectDetailSources()),
      collectImageFieldRefs(doc?.workbook)
    );
    report.value = {
      templateId: "",
      template: props.doc,
      modelId: props.modelId,
      data,
      subModelCodes: props.dataModel.filter(node => node.subTable).map(node => node.fieldKey),
      paperSize: props.paperSize,
      orientation: props.orientation,
      margins: props.margins
    };
  } finally {
    loading.value = false;
  }
};

watch(
  visible,
  value => {
    if (value) buildReport();
  },
  { immediate: true }
);
</script>

<style lang="scss" scoped>
.preview-body {
  flex: 1;
  min-height: 0;
}
</style>

<style lang="scss">
/* 弹窗内容传送到 body：全屏布局样式不能挂在 scoped 下 */
.el-overlay-dialog > .el-dialog.print-preview-dialog {
  display: flex;
  flex-direction: column;
  padding: 0;
  overflow: hidden;

  .el-dialog__header {
    flex: none;
    padding: 16px;
  }

  .el-dialog__body {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    padding: 0;
    overflow: hidden;
  }

  .preview-dialog-title {
    font-size: 15px;
    font-weight: 600;
  }
}
</style>
