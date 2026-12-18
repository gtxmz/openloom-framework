<template>
  <el-dialog
    v-model="state.dialog.show"
    :close-on-click-modal="false"
    :title="state.dialog.mode === 'add' ? '新增业务' : '编辑业务'"
    destroy-on-close
    draggable
    width="640px"
  >
    <el-form ref="businessDialogFormRef" :model="state.form" :rules="rules" label-width="150px">
      <el-form-item label="名称" prop="name">
        <el-input v-model="state.form.name" clearable placeholder="请输入业务名称" />
      </el-form-item>
      <el-form-item label="排序" prop="sort">
        <el-input-number v-model="state.form.sort" :min="0" :step="10" controls-position="right" placeholder="请输入排序" />
      </el-form-item>
      <el-form-item label="单据号规则" prop="billNoRule">
        <BillNoRuleEditor v-model="state.form.billNoRule" />
      </el-form-item>
      <el-form-item label="租户/公司隔离" prop="crossCompany">
        <template #label>
          <span class="icon-container">
            租户/公司隔离
            <IconHelp>开启后每家公司/租户各持一份数据：<br />每条数据自动归属当前公司/租户，读写均按公司/租户自动隔离；<br />关闭后所有公司/租户共用同一份数据</IconHelp>
          </span>
        </template>
        <el-switch v-model="state.form.crossCompany" :disabled="state.dialog.mode === 'update'" />
      </el-form-item>
      <el-form-item label="审批通过后入库" prop="flowCommitOnApprove">
        <template #label>
          <span class="icon-container">
            审批通过后入库
            <IconHelp>开启后审批期间不写业务表：<br />提交只落未生效数据，审批通过后才生成业务数据；<br />驳回、作废不生成</IconHelp>
          </span>
        </template>
        <el-switch v-model="state.form.flowCommitOnApprove" />
      </el-form-item>
      <el-form-item label="状态" prop="enable">
        <el-switch v-model="state.form.enable" active-text="启用" inactive-text="禁用" />
      </el-form-item>
    </el-form>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="state.dialog.show = false">取 消</el-button>
        <el-button :loading="loading" type="primary" @click="onSubmit">确 认</el-button>
      </span>
    </template>
  </el-dialog>
</template>

<script lang="ts" setup>
import { reactive, ref } from "vue";
import { ElMessage, FormInstance, FormRules } from "element-plus";
import { bizModuleApi } from "@/api/modules/system/bizModule";
import { deepClone } from "@/utils/dataUtil";
import BillNoRuleEditor from "./BillNoRuleEditor.vue";
import IconHelp from "@/components/IconHelp/index.vue";

defineOptions({ name: "BusinessDialog" });

const businessDialogFormRef = ref<FormInstance>();
const loading = ref(false);
const state = reactive<BusinessDialogProps>({
  form: {
    id: "",
    moduleId: "",
    name: "",
    sort: 0,
    billNoRule: [],
    crossCompany: true,
    flowCommitOnApprove: false,
    enable: true
  },
  dialog: {
    show: false,
    mode: "add"
  }
});
const emits = defineEmits<{
  (e: "onDataChange"): void;
}>();

// 单据号规则自定义校验（非必填：为空时直接通过；有内容时才校验其合法性）
const validateBillNoRule = (_rule: any, value: BillNoSegment[], callback: (error?: Error) => void) => {
  if (!value || value.length === 0) {
    callback();
    return;
  }
  if (value.length < 2) {
    callback(new Error("单据号规则组件数量不能少于2个"));
    return;
  }
  if (!value.some(segment => segment.type === "serial")) {
    callback(new Error("单据号规则必须包含流水号片段"));
    return;
  }
  const emptySerial = value.find(
    segment => segment.type === "serial" && (segment.length === null || Number.isNaN(segment.length))
  );
  if (emptySerial) {
    callback(new Error("流水号片段位数不能为空"));
    return;
  }
  const emptyText = value.find(segment => segment.type === "text" && !segment.content?.trim());
  if (emptyText) {
    callback(new Error("固定文本组件内容不能为空"));
    return;
  }
  callback();
};

// 表单验证规则
const rules = reactive<FormRules<Business>>({
  name: [{ required: true, message: "请输入业务名称", trigger: "change" }],
  billNoRule: [{ required: false, validator: validateBillNoRule, trigger: "change" }]
});

const onSubmit = () => {
  businessDialogFormRef.value?.validate(valid => {
    if (valid) {
      loading.value = true;
      bizModuleApi()
        .addOrUpdateBusiness(state.form)
        .then(() => {
          ElMessage.success(`${state.form.id ? "更新" : "新增"}成功！`);
          state.dialog.show = false;
          loading.value = false;
          emits("onDataChange");
        })
        .catch(() => (loading.value = false));
    }
  });
};

const acceptParams = (params: BusinessDialogProps) => {
  // params.form 为表格行响应式对象，深拷贝避免对话框内修改污染表格数据
  state.form = deepClone(params.form);
  // 存量数据无该开关：回显按布尔归一（缺省=关闭）
  state.form.flowCommitOnApprove = params.form.flowCommitOnApprove === true;
  state.dialog = params.dialog;
  businessDialogFormRef.value?.clearValidate();
};

defineExpose({
  acceptParams
});
</script>

<style lang="scss" scoped>
// 表单项校验失败时，阻断红色边框向单据号编辑器内所有控件传播，仅内容为空的固定文本标红
:deep(.el-form-item.is-error .el-form-item__content .bill-no-rule-editor) {
  .el-input__wrapper {
    box-shadow: 0 0 0 1px var(--el-border-color) inset;

    &:hover {
      box-shadow: 0 0 0 1px var(--el-border-color-hover) inset;
    }

    &.is-focus {
      box-shadow: 0 0 0 1px var(--el-color-primary) inset;
    }
  }

  .el-select__wrapper {
    box-shadow: 0 0 0 1px var(--el-border-color) inset;

    &:hover {
      box-shadow: 0 0 0 1px var(--el-border-color-hover) inset;
    }

    &.is-focus {
      box-shadow: 0 0 0 1px var(--el-color-primary) inset;
    }
  }

  .segment-input--error .el-input__wrapper,
  .segment-input--error .el-input__wrapper:hover,
  .segment-input--error .el-input__wrapper.is-focus {
    box-shadow: 0 0 0 1px var(--el-color-danger) inset;
  }
}
</style>
