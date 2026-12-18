<!-- 目标环境维护：正式区地址（公网强制 HTTPS；内网 HTTP 需显式勾选内网直连并标注连接未加密） -->
<template>
  <el-dialog v-model="visible" :close-on-click-modal="false" draggable :title="formData.id ? '编辑目标环境' : '新增目标环境'" width="560px">
    <el-form ref="formRef" :model="formData" :rules="formRules" label-width="100px">
      <el-form-item label="环境名称" prop="name">
        <el-input v-model="formData.name" maxlength="30" placeholder="如：生产环境" />
      </el-form-item>
      <el-form-item label="环境地址" prop="url">
        <el-input v-model="formData.url" placeholder="https://openloom.example.com 或 http://192.168.1.10:8080" />
      </el-form-item>
      <el-form-item label="内网直连" prop="innerNet">
        <div class="inline-field">
          <el-switch v-model="formData.innerNet" @change="onInnerNetChange" />
          <el-tag v-if="formData.innerNet" effect="plain" size="small" type="warning">连接未加密</el-tag>
          <span class="field-tip">仅私网 / 回环地址可用 HTTP；公网地址一律强制 HTTPS</span>
        </div>
      </el-form-item>
      <el-form-item label="启用" prop="enable">
        <el-switch v-model="formData.enable" />
      </el-form-item>
      <el-form-item label="备注" prop="remark">
        <el-input v-model="formData.remark" maxlength="200" placeholder="请输入备注" show-word-limit type="textarea" :rows="3" />
      </el-form-item>
    </el-form>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="visible = false">取消</el-button>
        <el-button :loading="saving" type="primary" @click="commit">确定</el-button>
      </span>
    </template>
  </el-dialog>
</template>

<script lang="ts" setup>
import { reactive, ref } from "vue";
import { ElMessage, FormInstance, FormRules } from "element-plus";
import { configSyncApi } from "@/api/modules/system/configSync";
import { useResettableReactive } from "@/hooks/useResettableReactive";

const emits = defineEmits<{
  saved: [];
}>();

const visible = ref(false);
const saving = ref(false);
const formRef = ref<FormInstance>();
const [formData, resetForm] = useResettableReactive<ConfigSyncSource>({
  name: "",
  url: "",
  innerNet: false,
  enable: true,
  remark: ""
});

const validateUrl = (_rule: any, value: string, callback: (error?: Error) => void) => {
  if (!value) {
    callback(new Error("请输入环境地址"));
    return;
  }
  if (!/^https?:\/\//i.test(value)) {
    callback(new Error("地址必须以 http:// 或 https:// 开头"));
    return;
  }
  if (/^http:\/\//i.test(value) && !formData.innerNet) {
    callback(new Error("HTTP 地址必须先勾选「内网直连」"));
    return;
  }
  callback();
};

const formRules = reactive<FormRules>({
  name: [{ required: true, message: "请输入环境名称", trigger: "blur" }],
  url: [{ required: true, validator: validateUrl, trigger: "blur" }]
});

const onInnerNetChange = () => {
  formRef.value?.validateField("url").catch(() => {});
};

/**
 * 打开弹窗
 *
 * @param row 编辑行的环境（不传为新增）
 */
const acceptParams = (row?: ConfigSyncSource) => {
  resetForm();
  if (row) {
    Object.assign(formData, {
      id: row.id,
      name: row.name,
      url: row.url,
      innerNet: row.innerNet ?? false,
      enable: row.enable ?? true,
      remark: row.remark ?? ""
    });
  }
  formRef.value?.clearValidate();
  visible.value = true;
};

const commit = () => {
  if (saving.value) return;
  formRef.value?.validate(valid => {
    if (!valid) return;
    saving.value = true;
    configSyncApi()
      .saveSource({ ...formData })
      .then(() => {
        ElMessage.success("保存成功！");
        visible.value = false;
        emits("saved");
      })
      .finally(() => {
        saving.value = false;
      });
  });
};

defineExpose({ acceptParams });
</script>

<style lang="scss" scoped>
.inline-field {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.field-tip {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.dialog-footer {
  text-align: right;
}
</style>
