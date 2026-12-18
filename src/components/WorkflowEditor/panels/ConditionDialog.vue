<template>
  <el-dialog
    v-model="visible"
    title="设置跳转条件"
    width="520px"
    destroy-on-close
    append-to-body
    draggable
    :close-on-click-modal="false"
  >
    <el-form label-width="90px" @submit.prevent>
      <el-form-item label="条件标签">
        <el-input v-model="form.label" placeholder="显示在连线上，如：金额 > 1000" maxlength="50" clearable />
      </el-form-item>
      <el-form-item label="条件表达式">
        <ExpressionInput
          v-model="form.expression"
          :fields="conditionFields"
          :operators="CONDITION_OPERATORS"
          :rows="4"
          placeholder="请输入跳转条件表达式，如 type == 'A' && amount > 1000"
          class="condition-expression"
        />
        <ConditionExpressionHelp />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" @click="handleConfirm">确定</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, watch } from "vue";
import type { DataModel } from "../types";
import ConditionExpressionHelp from "./ConditionExpressionHelp.vue";
import ExpressionInput from "../../ExpressionInput/ExpressionInput.vue";
import { buildConditionFields, CONDITION_OPERATORS } from "./conditionExpression";

const props = defineProps<{
  /** 初始条件标签 */
  label?: string;
  /** 初始条件表达式 */
  expression?: string;
  /** 数据模型字段树：用于条件表达式的字段候选（只取主表字段） */
  dataModel?: DataModel[];
}>();

/** 条件表达式字段候选 */
const conditionFields = computed(() => buildConditionFields(props.dataModel));

const visible = defineModel<boolean>("visible", { default: false });

const emit = defineEmits<{
  confirm: [payload: { label: string; expression: string }];
}>();

const form = reactive({
  label: "",
  expression: ""
});

// 每次打开时用初始值重置表单
watch(visible, val => {
  if (val) {
    form.label = props.label || "";
    form.expression = props.expression || "";
  }
});

const handleConfirm = () => {
  emit("confirm", {
    label: form.label.trim(),
    expression: form.expression.trim()
  });
};
</script>

<style scoped lang="scss">
.condition-expression {
  :deep(textarea) {
    font-family: "Cascadia Code", "Fira Code", Consolas, monospace;
    font-size: 13px;
    line-height: 1.6;
  }
}
</style>
