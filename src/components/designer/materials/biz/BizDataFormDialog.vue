<template>
  <el-dialog
    v-model="visible"
    :title="dialogTitle"
    width="720px"
    destroy-on-close
    :close-on-click-modal="false"
    class="biz-data-form-dialog"
  >
    <div v-loading="loading" class="biz-data-form-body">
      <!-- 无工作流不可新增：系统不允许无工作流直接新增，需在属性中配置发起工作流 -->
      <el-alert
        v-if="mode === 'create' && !workflowId"
        type="warning"
        :closable="false"
        show-icon
        title="未配置工作流，系统不允许无工作流直接新增，请在属性中配置发起工作流"
      />
      <!-- 视图来源：嵌套渲染流程起始节点视图 Schema -->
      <PageRenderer v-if="viewSchema" ref="rendererRef" :schema="viewSchema" :initial-data="detailData ?? {}" device="pc" />
      <!-- 自动生成表单：按主模型字段类型映射控件 -->
      <el-form v-else-if="formFields.length" ref="autoFormRef" :model="autoForm" :rules="autoRules" label-width="110px">
        <el-form-item v-for="f in formFields" :key="f.fieldKey" :label="f.name" :prop="f.fieldKey">
          <el-input-number
            v-if="f.type === 'INTEGER' || f.type === 'DECIMAL'"
            v-model="autoForm[f.fieldKey]"
            style="width: 100%"
            :disabled="isDetail"
            controls-position="right"
          />
          <el-switch v-else-if="f.type === 'BOOLEAN'" v-model="autoForm[f.fieldKey]" :disabled="isDetail" />
          <el-date-picker
            v-else-if="f.type === 'DATE'"
            v-model="autoForm[f.fieldKey]"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="请选择日期"
            style="width: 100%"
            :disabled="isDetail"
          />
          <el-date-picker
            v-else-if="f.type === 'DATETIME'"
            v-model="autoForm[f.fieldKey]"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="请选择时间"
            style="width: 100%"
            :disabled="isDetail"
          />
          <el-time-picker
            v-else-if="f.type === 'TIME'"
            v-model="autoForm[f.fieldKey]"
            value-format="HH:mm:ss"
            placeholder="请选择时间"
            style="width: 100%"
            :disabled="isDetail"
          />
          <el-input
            v-else-if="f.type === 'LONG_TEXT'"
            v-model="autoForm[f.fieldKey]"
            type="textarea"
            :rows="3"
            :disabled="isDetail"
          />
          <el-input
            v-else-if="f.type === 'BILL_NO'"
            v-model="autoForm[f.fieldKey]"
            placeholder="系统自动生成"
            disabled
          />
          <el-input v-else v-model="autoForm[f.fieldKey]" :placeholder="`请输入${f.name}`" :disabled="isDetail" />
        </el-form-item>
      </el-form>
      <el-empty v-else-if="!loading" description="该业务暂无主表模型字段" />
    </div>
    <template #footer>
      <el-button @click="visible = false">{{ isDetail ? "关闭" : "取消" }}</el-button>
      <el-button v-if="!isDetail" type="primary" :disabled="mode === 'create' && !workflowId" :loading="saving" @click="onConfirm">确定</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed, watch, provide } from "vue";
import { ElMessage } from "element-plus";
import PageRenderer from "../../renderer/PageRenderer.vue";
import { DESIGNER_INJECTION_KEY } from "../../hooks/useDesigner";
import { bizDataApi } from "@/api/modules/system/bizData";
import { useResettableReactive } from "@/hooks/useResettableReactive";
import { autoFormFields, defaultForField, normalizeBizData, pickMainModelData } from "./bizFormData";
import type { ComponentSchema, PageSchema } from "../../types";

defineOptions({ name: "BizDataFormDialog" });

const props = defineProps<{
  mode: "create" | "detail";
  businessId: string;
  modelId: string;
  workflowId?: string;
  row?: Record<string, any> | null;
}>();

const emit = defineEmits<{ saved: [] }>();

//隔离继承自设计器的上下文（弹窗继承设计器注入会导致表单校验失效）
provide(DESIGNER_INJECTION_KEY, null as any);

const visible = defineModel<boolean>({ default: false });

const loading = ref(false);
const saving = ref(false);
/** 新增提交幂等键：弹窗打开时重置，提交失败重试复用，避免双击生成重复数据 */
const submitRequestId = ref("");
const startForm = ref<BizStartForm | null>(null);
const viewSchema = ref<PageSchema | null>(null);
const detailData = ref<Record<string, any> | null>(null);

const rendererRef = ref<InstanceType<typeof PageRenderer>>();
const autoFormRef = ref();

const [autoForm, resetAutoForm] = useResettableReactive<Record<string, any>>({});

const isDetail = computed(() => props.mode === "detail");
const dialogTitle = computed(() => (props.mode === "create" ? "新增" : "详情"));

/** 自动表单字段：排除内置字段与子表/对象字段 */
const formFields = computed(() => autoFormFields(startForm.value?.fields ?? []));

const autoRules = computed(() => {
  const rules: Record<string, Array<{ required: boolean; message: string; trigger: string }>> = {};
  for (const f of formFields.value) {
    // 单据号由系统生成，必填校验会拦截空值
    if (f.required && f.type !== "BILL_NO") {
      rules[f.fieldKey] = [{ required: true, message: `请输入${f.name}`, trigger: "blur" }];
    }
  }
  return rules;
});

/** 单据号字段key集合：后端仅系统生成，视图组件强制只读 */
const billNoFields = computed(() => new Set((startForm.value?.fields ?? []).filter(f => f.type === "BILL_NO").map(f => f.fieldKey)));

function applyBillNoDisabled(components: ComponentSchema[]) {
  for (const c of components) {
    if (c.input && c.field && billNoFields.value.has(c.field)) {
      c.props = c.props || {};
      c.props.disabled = true;
    }
    if (c.children?.length) applyBillNoDisabled(c.children);
  }
}

watch(visible, val => {
  if (!val) return;
  submitRequestId.value = "";
  startForm.value = null;
  viewSchema.value = null;
  detailData.value = null;
  resetAutoForm();
  load();
});

async function load() {
  loading.value = true;
  try {
    const { data } = await bizDataApi().getStartForm({
      businessId: props.businessId,
      workflowId: props.workflowId || undefined
    });
    startForm.value = data ?? null;
    if (data?.source === "view" && data.schema) {
      const cloned = JSON.parse(JSON.stringify(data.schema)) as PageSchema;
      applyBillNoDisabled(cloned.components ?? []);
      viewSchema.value = cloned;
    }
    if (props.mode !== "create") {
      const res = await bizDataApi().get({ modelId: props.modelId, id: String(props.row?.id) });
      detailData.value = res.data ?? null;
    }
    if (!viewSchema.value && detailData.value) {
      for (const f of formFields.value) {
        autoForm[f.fieldKey] = detailData.value[f.fieldKey] ?? defaultForField(f);
      }
    }
  } finally {
    loading.value = false;
  }
}

async function onConfirm() {
  // 无工作流一律拒绝：直接生效场景应配置无审批工作流，而不是绕过流程
  if (props.mode === "create" && !props.workflowId) {
    ElMessage.warning("未配置工作流，无法新增业务数据");
    return;
  }
  const fields = startForm.value?.fields ?? [];
  let data: Record<string, any>;
  if (viewSchema.value) {
    try {
      await rendererRef.value?.validate();
    } catch {
      return;
    }
    data = pickMainModelData(normalizeBizData(rendererRef.value?.getData() ?? {}, fields), fields,
      startForm.value?.subModelKeys ?? []);
  } else {
    try {
      await autoFormRef.value?.validate();
    } catch {
      return;
    }
    data = normalizeBizData({ ...autoForm }, fields);
  }
  saving.value = true;
  try {
    if (!submitRequestId.value) {
      submitRequestId.value = crypto.randomUUID();
    }
    const { data: result } = await bizDataApi().save({
      modelId: props.modelId,
      requestId: submitRequestId.value,
      data,
      startFlow: { workflowId: props.workflowId as string },
      // 基于完整表单值计算：裁剪后的提交载荷不含被权限过滤、本次未改动的附件
      removedFileIds: rendererRef.value?.getRemovedFileIds?.() ?? []
    });
    submitRequestId.value = "";
    rendererRef.value?.commitFileRegistry?.();
    ElMessage.success(result?.billNo ? `保存成功，单据号：${result.billNo}` : "保存成功");
    visible.value = false;
    emit("saved");
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped lang="scss">
.biz-data-form-body {
  min-height: 120px;
  max-height: 60vh;
  overflow-y: auto;
}
</style>
