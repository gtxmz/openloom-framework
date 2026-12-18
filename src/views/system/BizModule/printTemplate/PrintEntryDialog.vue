<template>
  <span>
    <!-- 表格操作列用纯图标形态（与列表内其他操作按钮一致）；页头默认带文字 -->
    <template v-if="!hideTrigger">
      <el-tooltip v-if="iconOnly" content="打印" placement="top" :enterable="false">
        <el-button class="minBtn" icon="Printer" link type="primary" :disabled="disabled" @click="openFromButton" />
      </el-tooltip>
      <el-tooltip v-else content="打印当前数据" placement="top">
        <el-button :disabled="disabled" @click="openFromButton">
          <el-icon><Printer /></el-icon>
          <span class="print-btn-text">打印</span>
        </el-button>
      </el-tooltip>
    </template>

    <el-dialog
      v-model="visible"
      :title="selecting ? '选择打印模板' : `打印预览：${previewTitle}${reportCount > 1 ? `（共 ${reportCount} 条）` : ''}`"
      append-to-body
      width="78%"
      top="4vh"
      destroy-on-close
      :close-on-click-modal="false"
    >
      <!-- 模板选择 -->
      <div v-if="selecting" class="template-select">
        <el-empty v-if="!templates.length" description="该业务尚未配置可用的打印模板" :image-size="80" />
        <el-radio-group v-else v-model="selectedTemplateId" class="template-radio-group">
          <el-radio v-for="item in templates" :key="item.id" :value="item.id" class="template-radio">
            <span class="template-name">{{ item.name }}</span>
            <span class="template-code">{{ item.code }}</span>
          </el-radio>
        </el-radio-group>
      </div>

      <!-- 打印预览：批量时渲染器接收多份报告并按条强制分页合并 -->
      <div v-else class="preview-body" v-loading="loading">
        <PrintRenderer
          v-if="report"
          ref="rendererRef"
          :report="report"
          :reports="reports.length > 1 ? reports : undefined"
        />
      </div>

      <template #footer>
        <el-button @click="visible = false">关闭</el-button>
        <el-button v-if="selecting && templates.length > 1" :disabled="!selectedTemplateId" @click="previewSelected">
          预览
        </el-button>
        <el-button v-if="!selecting && report" type="primary" @click="doPrint">打印</el-button>
      </template>
    </el-dialog>
  </span>
</template>

<script lang="ts" setup>
import { computed, ref } from "vue";
import { ElMessage } from "element-plus";
import { Printer } from "@element-plus/icons-vue";
import PrintRenderer from "./PrintRenderer.vue";
import { loadPrintTemplates } from "./printTemplateDiscovery";
import { bizDesignApi } from "@/api/modules/system/bizDesign";

defineOptions({ name: "PrintEntryDialog" });

const props = defineProps<{
  businessId: string;
  /** 当前数据ID（无数据不可打印） */
  dataId?: string;
  /** 批量打印的数据ID列表（有值时逐条渲染并合并为一篇文档，每条之间强制分页） */
  dataIds?: string[];
  /** 当前工作流ID（与节点ID共同参与流程节点绑定匹配） */
  workflowId?: string;
  /** 当前流程节点ID（有值时优先匹配节点绑定模板） */
  nodeId?: string;
  /** 外部禁用（如加载中） */
  disabled?: boolean;
  /** 纯图标触发按钮（表格操作列用） */
  iconOnly?: boolean;
  /** 隐藏自带触发按钮：页面把它并入按钮区后通过 ref 打开 */
  hideTrigger?: boolean;
}>();

const visible = ref(false);
const loading = ref(false);
const selecting = ref(true);
const templates = ref<BizPrintTemplate[]>([]);
const selectedTemplateId = ref("");
const previewTitle = ref("");
const report = ref<BizPrintRenderData>();
/** 批量打印的多份报告（长度大于 1 时作为合并文档渲染） */
const reports = ref<BizPrintRenderData[]>([]);
const rendererRef = ref<InstanceType<typeof PrintRenderer>>();
/** 通过 ref 打开时外部传入的批量数据ID（优先于 props，自带按钮点击时清空以免残留） */
const batchDataIds = ref<string[]>([]);

/** 实际参与打印的数据ID：外部批量传入优先，其次 props.dataIds，最后单个 dataId */
const printDataIds = computed(() =>
  batchDataIds.value.length ? batchDataIds.value : props.dataIds?.length ? props.dataIds : props.dataId ? [props.dataId] : []
);

/** 本次预览包含的数据条数（批量打印时大于 1，用于标题提示） */
const reportCount = computed(() => (reports.value.length ? reports.value.length : report.value ? 1 : 0));

/** 打开：按节点/工作流绑定依次匹配，均未绑定时回退业务下全部启用模板 */
const open = async () => {
  if (!printDataIds.value.length) {
    ElMessage.warning("当前数据尚未保存，无法打印");
    return;
  }
  report.value = undefined;
  reports.value = [];
  selectedTemplateId.value = "";
  templates.value = [];
  const list = await loadPrintTemplates({
    businessId: props.businessId,
    workflowId: props.workflowId,
    nodeId: props.nodeId
  });
  templates.value = list;
  if (!list.length) {
    ElMessage.warning("该业务尚未配置可用的打印模板");
    return;
  }
  visible.value = true;
  if (list.length === 1) {
    selectedTemplateId.value = list[0].id;
    await preview(list[0]);
  } else {
    selecting.value = true;
  }
};

/** 预览指定模板：单条与批量都只按数据ID各请求一次，批量结果按顺序合并为一篇文档 */
const preview = async (template: BizPrintTemplate) => {
  previewTitle.value = template.name;
  selecting.value = false;
  loading.value = true;
  report.value = undefined;
  reports.value = [];
  const ids = printDataIds.value;
  try {
    const firstId = ids[0];
    if (!firstId) {
      ElMessage.warning("当前数据尚未保存，无法打印");
      return;
    }
    if (ids.length <= 1) {
      const res = await bizDesignApi().renderPrintData(template.id, firstId);
      report.value = res.data ?? undefined;
      reports.value = res.data ? [res.data] : [];
      return;
    }
    // 依次渲染：每条数据只请求一次，避免重复调用后端组装
    const list: BizPrintRenderData[] = [];
    for (const dataId of ids) {
      const res = await bizDesignApi().renderPrintData(template.id, dataId);
      if (res.data) list.push(res.data);
    }
    reports.value = list;
    report.value = list[0];
  } finally {
    loading.value = false;
  }
};

const previewSelected = () => {
  const template = templates.value.find(t => t.id === selectedTemplateId.value);
  if (template) preview(template);
};

const doPrint = () => {
  rendererRef.value?.print();
};

/** 自带按钮入口：先清空外部批量ID，回到按 props 打印当前数据 */
const openFromButton = () => {
  batchDataIds.value = [];
  open();
};

/**
 * 对外暴露打开入口
 *
 * 打印按钮自带的点击行为保持不变；列表等外部场景需要在选中多行后主动打开，
 * 通过 ref 调用本方法，避免外部去模拟点击触发按钮。
 *
 * @param dataIds 批量打印的数据ID列表；不传时沿用组件自身的 dataIds/dataId
 */
const openWith = async (dataIds?: string[]) => {
  batchDataIds.value = dataIds ?? [];
  await open();
};

defineExpose({ open: openWith });
</script>

<style lang="scss" scoped>
.print-btn-text {
  margin-left: 4px;
}

.template-select {
  min-height: 120px;
}

.template-radio-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;

  .template-radio {
    width: 100%;
    height: auto;
    padding: 8px 12px;
    margin-right: 0;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 4px;

    &:hover {
      border-color: var(--el-color-primary-light-5);
    }

    .template-name {
      margin-right: 12px;
      font-weight: 500;
    }

    .template-code {
      font-size: 12px;
      color: var(--el-text-color-secondary);
    }
  }
}

.preview-body {
  height: calc(100vh - 220px);
  overflow: auto;
  background: #f0f2f5;
}
</style>
