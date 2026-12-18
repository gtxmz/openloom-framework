<template>
  <el-dialog
    v-model="state.dialog.show"
    :close-on-click-modal="false"
    :title="state.dialog.mode === 'add' ? '新增模块' : '编辑模块'"
    destroy-on-close
    draggable
    width="420px"
  >
    <el-form ref="moduleDialogFormRef" :model="state.form" :rules="rules" label-width="90px">
      <el-form-item label="模块名称" prop="name">
        <el-input v-model="state.form.name" clearable placeholder="请输入模块名称" />
      </el-form-item>
      <el-form-item label="排序" prop="sort">
        <el-input-number v-model="state.form.sort" :min="10" controls-position="right" placeholder="请输入排序" />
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

defineOptions({ name: "ModuleDialog" });

const moduleDialogFormRef = ref<FormInstance>();
const loading = ref(false);
const state = reactive<ModuleDialogProps>({
  form: {
    id: "",
    name: "",
    sort: 10,
    system: false
  },
  dialog: {
    show: false,
    mode: "add"
  }
});
const emits = defineEmits<{
  (e: "onDataChange"): void;
}>();

// 表单验证规则
const rules = reactive<FormRules>({
  name: [{ required: true, message: "请输入模块名称", trigger: "change" }]
});

const onSubmit = () => {
  moduleDialogFormRef.value?.validate(valid => {
    if (valid) {
      loading.value = true;
      bizModuleApi()
        .addOrUpdateModule(state.form)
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

const acceptParams = (params: ModuleDialogProps) => {
  // params.form 可能是响应式对象，深拷贝避免对话框内修改污染外部数据
  state.form = deepClone(params.form);
  state.dialog = params.dialog;
  moduleDialogFormRef.value?.clearValidate();
};

defineExpose({
  acceptParams
});
</script>

<style lang="scss" scoped></style>
