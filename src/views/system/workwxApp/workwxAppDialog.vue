<template>
  <el-dialog
    v-model="state.dialog.show"
    :close-on-click-modal="false"
    :title="state.dialog.mode === 'add' ? '新增企业微信应用' : '编辑企业微信应用'"
    destroy-on-close
    draggable
    width="520px"
  >
    <el-form ref="formRef" :model="state.form" :rules="rules" label-width="90px">
      <el-form-item label="应用名称" prop="name">
        <el-input v-model="state.form.name" clearable maxlength="50" placeholder="请输入应用名称" />
      </el-form-item>
      <el-form-item label="企业ID" prop="corpId">
        <el-input v-model="state.form.corpId" clearable maxlength="20" placeholder="请输入企业ID（CorpId）" />
      </el-form-item>
      <el-form-item label="应用ID" prop="agentId">
        <el-input v-model="state.form.agentId" clearable maxlength="10" placeholder="请输入应用ID（AgentId）" />
      </el-form-item>
      <el-form-item label="应用密钥" prop="corpSecret">
        <el-input
          v-model="state.form.corpSecret"
          clearable
          maxlength="50"
          show-password
          type="password"
          :placeholder="state.dialog.mode === 'add' ? '请输入应用密钥（Secret）' : '留空则不修改'"
        />
      </el-form-item>
      <el-form-item label="排序" prop="sort">
        <el-input-number v-model="state.form.sort" :controls="false" :min="0" />
      </el-form-item>
      <el-form-item prop="fallback">
        <template #label>
          <span class="icon-container">
            默认应用
            <IconHelp>通知渠道未指定应用时使用该应用；系统只能有一个默认应用</IconHelp>
          </span>
        </template>
        <el-switch v-model="state.form.fallback" />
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
import { computed, ref } from "vue";
import { ElMessage, type FormInstance, type FormRules } from "element-plus";
import { useResettableReactive } from "@/hooks/useResettableReactive";
import { deepClone } from "@/utils/dataUtil";
import IconHelp from "@/components/IconHelp/index.vue";
import { workwxAppApi } from "@/api/modules/system/workwxApp";

defineOptions({ name: "WorkwxAppDialog" });

const formRef = ref<FormInstance>();
const loading = ref(false);
const [state, reset] = useResettableReactive<WorkwxAppDialogProps>({
  form: {
    id: undefined,
    name: "",
    corpId: "",
    agentId: "",
    corpSecret: "",
    sort: 10,
    fallback: false
  },
  dialog: {
    show: false,
    mode: "add"
  }
});

const emits = defineEmits<{
  (e: "onDataChange"): void;
}>();

const rules = computed<FormRules<WorkwxApp>>(() => ({
  name: [{ required: true, message: "请输入应用名称", trigger: "blur" }],
  corpId: [{ required: true, message: "请输入企业ID", trigger: "blur" }],
  agentId: [{ required: true, message: "请输入应用ID", trigger: "blur" }],
  corpSecret:
    state.dialog.mode === "add" ? [{ required: true, message: "请输入应用密钥", trigger: "blur" }] : [],
  sort: [{ required: true, message: "请输入排序", trigger: "change" }]
}));

const acceptParams = (params: WorkwxAppDialogProps) => {
  state.dialog.mode = params.dialog.mode;
  if (params.dialog.mode !== "add") {
    // 列表不返回应用密钥，编辑时置空表示不修改
    state.form = { ...deepClone(params.form), corpSecret: "" };
  } else {
    reset();
  }
  formRef.value?.clearValidate();
  state.dialog.show = params.dialog.show;
};

const onSubmit = () => {
  loading.value = true;
  formRef.value?.validate(valid => {
    if (!valid) {
      loading.value = false;
      return;
    }
    const payload: WorkwxApp = { ...state.form };
    if (state.dialog.mode !== "add" && !payload.corpSecret) {
      delete payload.corpSecret;
    }
    workwxAppApi()
      .save(payload)
      .then(() => {
        ElMessage.success(`${state.dialog.mode === "add" ? "新增" : "更新"}成功！`);
        state.dialog.show = false;
        loading.value = false;
        emits("onDataChange");
      })
      .catch(() => (loading.value = false));
  });
};

defineExpose({
  acceptParams
});
</script>
