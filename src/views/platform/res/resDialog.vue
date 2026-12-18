<template>
  <el-dialog
    v-model="state.dialog.show"
    :title="state.dialog.mode === 'add' ? '新增' : state.dialog.mode === 'update' ? '更新' : '查看'"
    draggable
    width="769px"
  >
    <el-form ref="resDialogFormRef" :model="state.form" :rules="rules" label-width="80px">
      <el-row :gutter="20">
        <el-col :span="8">
          <el-form-item label="资源编码" prop="code">
            <el-input v-model="state.form.code" :disabled="viewMode" />
          </el-form-item>
        </el-col>
        <el-col :span="16">
          <el-form-item label="资源名称" prop="name">
            <el-input v-model="state.form.name" :disabled="viewMode" :formatter="resNameFormater">
              <template v-if="!!state.form.code" #prepend>{{ !!state.form.code ? state.form.code + "," : "" }}</template>
            </el-input>
          </el-form-item>
        </el-col>
        <el-col :span="14">
          <el-form-item label="上级资源" prop="parentId">
            <el-tree-select
              v-model="state.form.parentId"
              :data="resList"
              :disabled="viewMode"
              :props="{ label: 'name' }"
              check-on-click-node
              check-strictly
              clearable
              filterable
              node-key="id"
              tag-type="primary"
            />
          </el-form-item>
        </el-col>
        <el-col :span="10">
          <el-form-item label="显示顺序" prop="sort">
            <el-input-number v-model="state.form.sort" :disabled="viewMode" :min="0" :step="10" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="全局资源">
            <el-switch v-model="state.form.global" :disabled="viewMode" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="启用">
            <el-switch v-model="state.form.enable" :disabled="viewMode" />
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="state.dialog.show = false">取 消</el-button>
        <el-button v-if="!viewMode" :loading="loading" type="primary" @click="onSubmit">确 认</el-button>
      </span>
    </template>
  </el-dialog>
</template>
<script lang="ts" setup>
import { reactive, ref } from "vue";
import { ElMessage, ElTreeSelect, FormInstance, FormRules } from "element-plus";
import { useResettableReactive } from "@/hooks/useResettableReactive";
import { ResDialogProps, ResType } from "@/typings/platform/res";
import { resApi } from "@/api/modules/platform/res";
import { deepClone } from "@/utils/dataUtil";

const resDialogFormRef = ref<FormInstance>();
const [state, reset] = useResettableReactive<ResDialogProps>({
  form: {
    id: "",
    code: "",
    name: "",
    sort: 10,
    global: false,
    enable: true
  },
  dialog: {
    show: false,
    mode: "add"
  }
});

const loading = ref(false);
const resList = ref<SimpleTreeType[]>([]);
const viewMode = ref(true);
const acceptParams = (params: ResDialogProps, resData: SimpleTreeType[]) => {
  viewMode.value = params.dialog.mode === "view";
  resList.value = resData;
  if (params.dialog.mode !== "add") {
    //params.form是响应式的，直接赋值给state.form会导致对话框中修改ProTable的数据
    state.form = deepClone(params.form);
  } else {
    reset();
    Object.keys(params.form).forEach(key => {
      if (params.form[key]) {
        state.form[key] = params.form[key];
      }
    });
  }
  resDialogFormRef.value?.clearValidate();
  state.dialog = params.dialog;
};
//表单验证规则
const rules = reactive<FormRules<Omit<ResType, "children">>>({
  code: [{ required: true, message: "资源编码不能为空", trigger: "blur" }],
  name: [{ required: true, message: "资源名称不能为空", trigger: "blur" }],
  sort: [{ required: true, message: "显示顺序不能为空", trigger: "blur" }],
  global: [{ required: true, message: "是否全局资源不能为空", trigger: "blur" }]
});
const emits = defineEmits<{
  (e: "onDataChange"): void;
}>();
const onSubmit = () => {
  loading.value = true;
  resDialogFormRef.value?.validate(async valid => {
    if (valid) {
      if (!state.form.name?.startsWith(state.form.code!)) {
        state.form.name = state.form.code + "," + state.form.name;
      }
      resApi()
        .addOrUpdate(state.form)
        .then(() => {
          ElMessage.success(`${state.form.id ? "更新" : "新增"}成功！`);
          state.dialog.show = false;
          loading.value = false;
          emits("onDataChange");
        })
        .catch(() => {
          loading.value = false;
        });
    } else {
      loading.value = false;
    }
  });
};

const resNameFormater = (value: string) => {
  if (!!state.form.code && value.startsWith(state.form.code + ",")) {
    return value.slice(state.form.code.length + 1, value.length);
  }
  return value;
};
defineExpose({
  acceptParams
});
</script>
<style lang="scss" scoped></style>
