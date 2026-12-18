<template>
  <el-dialog
    v-model="showDialog"
    :close-on-click-modal="false"
    :title="mode === 'add' ? '新增' : mode === 'update' ? '更新' : '查看'"
    destroy-on-close
    draggable
    width="650px"
  >
    <el-form ref="arFormRef" :model="state.form" :rules="rules" label-width="70px">
      <el-row :gutter="20">
        <el-col :span="12">
          <el-form-item label="起始IP" prop="startIp">
            <IpAddressInput v-model="state.form.startIp" :disabled="readonly" clearable />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="终止IP" prop="endIp">
            <IpAddressInput v-model="state.form.endIp" :disabled="readonly" clearable />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="开始时间" prop="startTime">
            <el-date-picker
              v-model="state.form.startTime"
              :disabled="readonly"
              placeholder="请选择"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="结束时间" prop="endTime">
            <el-date-picker
              v-model="state.form.endTime"
              :disabled="readonly"
              placeholder="请选择"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="类型" prop="type">
            <el-radio-group v-model="state.form.type" :disabled="readonly">
              <el-radio value="ACCEPT">允许</el-radio>
              <el-radio value="DENY">拒绝</el-radio>
            </el-radio-group>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="排序" prop="sort">
            <el-input-number v-model="state.form.sort" :disabled="readonly" :min="0" :precision="0" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="启用" prop="enable">
            <el-switch v-model="state.form.enable" :disabled="readonly" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="内置" prop="buildIn">
            <el-switch v-model="state.form.buildIn" disabled />
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="备注" prop="remark">
            <el-input v-model="state.form.remark" :disabled="readonly" type="textarea" />
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="cancel()">取 消</el-button>
        <el-button v-if="mode !== 'view'" :loading="loading" type="primary" @click="onSubmit">确 认</el-button>
      </span>
    </template>
  </el-dialog>
</template>
<script lang="ts" setup>
import { computed, reactive, ref } from "vue";
import { ElMessage, FormInstance, FormRules } from "element-plus";
import { useResettableReactive } from "@/hooks/useResettableReactive";
import { deepClone } from "@/utils/dataUtil";
import { accessRestrictionApi } from "@/api/modules/system/accessRestriction";
import IpAddressInput from "@/components/IpAddressInput/index.vue";

const arFormRef = ref<FormInstance>();
const showDialog = ref(false);
const mode = ref<OpenDialogType>("add");
const loading = ref(false);
const readonly = computed(() => mode.value === "view");
const emits = defineEmits<{
  (e: "onDataChange"): void;
}>();
const [state, reset] = useResettableReactive<{ form: AccessRestriction }>({
  form: {
    startIp: "",
    endIp: "",
    enable: true,
    startTime: void 0,
    endTime: void 0,
    type: "ACCEPT",
    sort: 1,
    buildIn: false,
    remark: ""
  }
});
const rules = reactive<FormRules<AccessRestriction>>({
  startIp: [
    {
      required: true,
      trigger: "blur",
      validator: (_, value, callback) => {
        if (value.split(".").some((item: string | any[]) => item.length === 0)) {
          return callback(new Error("请填写完整"));
        }
        return callback();
      }
    }
  ],
  endIp: [
    {
      required: true,
      trigger: "blur",
      validator: (_, value, callback) => {
        if (value.split(".").some((item: string | any[]) => item.length === 0)) {
          return callback(new Error("请填写完整"));
        }
        return callback();
      }
    }
  ]
});
const onSubmit = () => {
  arFormRef.value?.validate(valid => {
    if (valid) {
      loading.value = true;
      accessRestrictionApi()
        .addOrUpdate(state.form)
        .then(() => {
          ElMessage.success(mode.value === "add" ? "新增成功" : "修改成功");
          loading.value = false;
          showDialog.value = false;
          emits("onDataChange");
        })
        .catch(() => (loading.value = false));
    }
  });
};
const cancel = () => {
  showDialog.value = false;
};
const acceptParams = (dialogMode: OpenDialogType, data?: AccessRestriction) => {
  mode.value = dialogMode;
  if (dialogMode !== "add") {
    if (data) {
      state.form = deepClone(data);
    }
  } else {
    reset();
  }
  showDialog.value = true;
};
defineExpose({
  acceptParams
});
</script>
<style lang="scss" scoped>
:deep(.el-date-editor) {
  --el-date-editor-width: 100%;
}
</style>
