<template>
  <el-dialog
    v-model="showDialog"
    :close-on-click-modal="false"
    :title="mode === 'add' ? '新增字典' : '编辑字典'"
    destroy-on-close
    draggable
    width="500px"
  >
    <el-form ref="dictFormRef" :model="state.form" :rules="rules" label-width="90px">
      <el-form-item label="字典名称" prop="name">
        <el-input v-model="state.form.name" clearable placeholder="请输入字典名称" />
      </el-form-item>
      <el-form-item label="字典编码" prop="code">
        <el-tooltip :disabled="!isSystem" :enterable="false" content="系统内置字典不允许修改编码" effect="dark" placement="top">
          <el-input v-model="state.form.code" :disabled="isSystem" clearable placeholder="请输入字典编码" />
        </el-tooltip>
      </el-form-item>
      <el-form-item label="排序" prop="sort">
        <el-input-number
          v-model="state.form.sort"
          :min="0"
          controls-position="right"
          placeholder="请输入排序"
        />
      </el-form-item>
      <el-form-item label="树形" prop="tree">
        <el-tooltip :disabled="!isSystem" :enterable="false" content="系统内置字典不允许修改树形结构" effect="dark" placement="top">
          <el-switch v-model="state.form.tree" :disabled="isSystem" :active-value="true" :inactive-value="false" />
        </el-tooltip>
      </el-form-item>
      <el-form-item label="启用" prop="enable">
        <el-tooltip :disabled="!isSystem" :enterable="false" content="系统内置字典不允许修改启用状态" effect="dark" placement="top">
          <el-switch v-model="state.form.enable" :disabled="isSystem" :active-value="true" :inactive-value="false" />
        </el-tooltip>
      </el-form-item>
    </el-form>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="cancel()">取 消</el-button>
        <el-button :loading="loading" type="primary" @click="onSubmit">确 认</el-button>
      </span>
    </template>
  </el-dialog>
</template>
<script lang="ts" setup>
import { reactive, ref } from "vue";
import { ElMessage, FormInstance, FormRules } from "element-plus";
import { useResettableReactive } from "@/hooks/useResettableReactive";
import { deepClone } from "@/utils/dataUtil";
import { dyDictApi } from "@/api/modules/system/dict";

const dictFormRef = ref<FormInstance>();
const showDialog = ref(false);
const mode = ref<OpenDialogTypeWithoutView>("add");
const loading = ref(false);
/** 是否系统内置字典（仅允许修改名称和排序） */
const isSystem = ref(false);
const [state, reset] = useResettableReactive<{ form: Dict }>({
  form: {
    id: "",
    code: "",
    name: "",
    sort: 0,
    tree: false,
    enable: true
  }
});
const rules = reactive<FormRules<Dict>>({
  name: [{ required: true, message: "字典名称不能为空", trigger: "blur" }],
  code: [{ required: true, message: "字典编码不能为空", trigger: "blur" }]
});
const emits = defineEmits<{
  (e: "onDataChange"): void;
}>();
const cancel = () => {
  showDialog.value = false;
};
const onSubmit = () => {
  dictFormRef.value?.validate(async valid => {
    if (valid) {
      loading.value = true;
      try {
        await dyDictApi().addOrUpdate(state.form);
        ElMessage.success(mode.value === "add" ? "添加成功" : "修改成功");
        emits("onDataChange");
        showDialog.value = false;
      } catch (e) {
        /* empty */
      }
      loading.value = false;
    }
  });
};
const acceptParams = (dialogMode: OpenDialogTypeWithoutView, data?: DictVO) => {
  mode.value = dialogMode;
  isSystem.value = dialogMode !== "add" && !!data?.system;
  if (dialogMode !== "add" && data) {
    state.form = deepClone(data);
  } else {
    reset();
  }
  showDialog.value = true;
};
defineExpose({
  acceptParams
});
</script>
<style lang="scss" scoped></style>
