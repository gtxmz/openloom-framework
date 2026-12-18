<template>
  <el-dialog
    v-model="visible"
    append-to-body
    class="df-channel-dialog"
    :close-on-click-modal="false"
    title="管理通知渠道"
    width="980px"
  >
    <div class="df-channel__body">
      <div class="df-channel__list">
        <div class="df-channel__list-head">
          <span>渠道实例（{{ channels.length }}）</span>
          <el-button text type="primary" @click="startCreate">
            <Icon icon="ep:plus" width="14" height="14" />
            新增
          </el-button>
        </div>
        <div v-loading="loading" class="df-channel__list-body">
          <el-empty v-if="!channels.length" description="尚未配置渠道" :image-size="60" />
          <button
            v-for="item in channels"
            :key="item.id"
            class="df-channel__item"
            :class="{ 'is-active': formVisible && form.id === item.id }"
            type="button"
            @click="select(item)"
          >
            <span class="df-channel__item-name">{{ item.name }}</span>
            <span class="df-channel__item-type">{{ typeLabel(item.typeCode) }}</span>
            <el-tag v-if="item.enabled === false" size="small" type="info">停用</el-tag>
          </button>
        </div>
      </div>

      <div class="df-channel__form">
        <el-empty v-if="!formVisible" description="从左侧选择渠道进行编辑，或点「新增」创建" :image-size="80" />
        <el-form v-else label-position="top" size="default" @submit.prevent>
          <el-form-item label="渠道名称" required>
            <el-input v-model="form.name" maxlength="64" placeholder="如：生产告警机器人" />
          </el-form-item>
          <el-form-item label="渠道类型" required>
            <el-select v-model="form.typeCode" class="df-field-full" placeholder="请选择渠道类型" @change="onTypeChange">
              <el-option v-for="item in types" :key="item.typeCode" :label="item.displayName" :value="item.typeCode" />
            </el-select>
          </el-form-item>
          <el-form-item label="启用">
            <el-switch v-model="form.enabled" />
          </el-form-item>
          <el-form-item label="备注">
            <el-input v-model="form.remark" maxlength="200" placeholder="可空" />
          </el-form-item>
          <el-divider content-position="left">渠道参数</el-divider>
          <NodePropertyForm
            v-if="currentType"
            :fields="currentType.params"
            :model="formParams"
            @update:model="onParamsChange"
          />
          <div v-else class="df-channel__hint">请先选择渠道类型，再填写参数</div>
          <div class="df-channel__actions">
            <el-button :loading="saving" type="primary" @click="save">保存</el-button>
            <el-button v-if="form.id" :loading="removing" plain type="danger" @click="remove">删除</el-button>
          </div>
        </el-form>
      </div>
    </div>
    <template #footer>
      <el-button @click="visible = false">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { Icon } from "@iconify/vue/offline";
import { dataFlow } from "@/api/modules/system/dataFlow";
import NodePropertyForm from "../NodePropertyForm.vue";
import type { DfNotifyChannel, DfNotifyChannelType } from "../types/meta";

/**
 * 通知渠道管理弹窗：左侧实例列表、右侧表单；参数字段按所选类型的 params（PropertyField[]）动态渲染，
 * 与节点属性表单同一套控件（参数表单由后端发送器声明，新增协议类型无需改前端）。
 */
defineOptions({ name: "DataFlowNotifyChannelDialog" });

const props = withDefaults(
  defineProps<{
    /** 是否显示 */
    visible?: boolean;
  }>(),
  { visible: false }
);

const emit = defineEmits<{
  (e: "update:visible", value: boolean): void;
  /** 渠道实例有新增/修改/删除（外层下拉需刷新） */
  (e: "changed"): void;
}>();

const visible = computed({
  get: () => props.visible,
  set: value => emit("update:visible", value)
});

const channels = ref<DfNotifyChannel[]>([]);
const types = ref<DfNotifyChannelType[]>([]);
const loading = ref(false);
const saving = ref(false);
const removing = ref(false);
const formVisible = ref(false);

/** 编辑中的渠道（id 为空表示新增） */
const form = ref<DfNotifyChannel>(emptyForm());

function emptyForm(): DfNotifyChannel {
  return { id: undefined, name: "", typeCode: "", enabled: true, params: {}, remark: "" };
}

const currentType = computed(() => types.value.find(item => item.typeCode === form.value.typeCode) ?? null);
/** 参数绑定对象（表单要求非空对象；未设置时按空对象渲染） */
const formParams = computed<Record<string, any>>(() => form.value.params ?? {});

const typeLabel = (typeCode: string): string =>
  types.value.find(item => item.typeCode === typeCode)?.displayName ?? typeCode ?? "-";

const loadAll = async (silent = false) => {
  loading.value = true;
  try {
    const [typeRes, listRes] = await Promise.all([
      dataFlow().notifyChannelTypes({ silent, loading: false }),
      dataFlow().notifyChannelList({ silent, loading: false })
    ]);
    types.value = typeRes.data ?? [];
    channels.value = listRes.data ?? [];
  } finally {
    loading.value = false;
  }
};

watch(
  () => props.visible,
  value => {
    if (!value) return;
    formVisible.value = false;
    form.value = emptyForm();
    void loadAll();
  }
);

const startCreate = () => {
  form.value = emptyForm();
  formVisible.value = true;
};

const select = (item: DfNotifyChannel) => {
  form.value = {
    id: item.id,
    name: item.name ?? "",
    typeCode: item.typeCode ?? "",
    enabled: item.enabled !== false,
    params: { ...(item.params ?? {}) },
    remark: item.remark ?? ""
  };
  formVisible.value = true;
};

/** 类型切换：按参数 schema 的默认值重建参数对象 */
const onTypeChange = () => {
  const next: Record<string, any> = {};
  for (const field of currentType.value?.params ?? []) {
    if (field.defaultValue !== undefined && field.defaultValue !== null) {
      next[field.name] = field.defaultValue;
    }
  }
  form.value.params = next;
};

const onParamsChange = (value: Record<string, any>) => {
  form.value.params = value;
};

const validateForm = (): boolean => {
  if (!form.value.name?.trim()) {
    ElMessage.warning("请填写渠道名称");
    return false;
  }
  if (!form.value.typeCode) {
    ElMessage.warning("请选择渠道类型");
    return false;
  }
  const missing = (currentType.value?.params ?? []).find(
    field => field.required && (form.value.params?.[field.name] === undefined ||
      form.value.params?.[field.name] === null ||
      String(form.value.params?.[field.name]).trim() === "")
  );
  if (missing) {
    ElMessage.warning(`请填写渠道参数：${missing.label}`);
    return false;
  }
  return true;
};

const save = async () => {
  if (saving.value || !validateForm()) return;
  saving.value = true;
  try {
    const res = await dataFlow().notifyChannelSave({
      ...form.value,
      name: form.value.name.trim(),
      remark: form.value.remark?.trim() || undefined
    });
    const id = res.data;
    if (id) form.value.id = String(id);
    ElMessage.success(form.value.id ? "渠道已保存" : "渠道已新增");
    await loadAll(true);
    emit("changed");
  } finally {
    saving.value = false;
  }
};

const remove = async () => {
  if (!form.value.id || removing.value) return;
  try {
    await ElMessageBox.confirm(`确定删除渠道「${form.value.name}」？`, "删除确认", {
      type: "warning",
      confirmButtonText: "删除",
      cancelButtonText: "取消"
    });
  } catch {
    return;
  }
  removing.value = true;
  try {
    await dataFlow().notifyChannelDelete(String(form.value.id));
    ElMessage.success("渠道已删除");
    form.value = emptyForm();
    formVisible.value = false;
    await loadAll(true);
    emit("changed");
  } finally {
    removing.value = false;
  }
};
</script>

<style scoped lang="scss">
.df-channel__body {
  display: flex;
  gap: 12px;
  height: 560px;
  min-height: 0;
  overflow: hidden;
}

.df-channel__list {
  display: flex;
  flex: none;
  flex-direction: column;
  width: 260px;
  min-height: 0;
  border: 1px solid var(--el-border-color-lighter, #ebeef5);
  border-radius: 6px;
}

.df-channel__list-head {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  padding: 6px 8px 6px 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  border-bottom: 1px solid var(--el-border-color-lighter, #ebeef5);
}

.df-channel__list-body {
  flex: 1 1 auto;
  min-height: 0;
  padding: 6px;
  overflow-y: auto;
}

.df-channel__item {
  display: flex;
  gap: 8px;
  align-items: center;
  width: 100%;
  padding: 8px 10px;
  margin-bottom: 4px;
  font-size: 13px;
  color: var(--el-text-color-primary);
  text-align: left;
  cursor: pointer;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 6px;

  &:hover {
    background: var(--el-fill-color-light, #f5f7fa);
  }

  &.is-active {
    background: var(--el-color-primary-light-9, #ecf5ff);
    border-color: var(--el-color-primary-light-7, #a0cfff);
  }
}

.df-channel__item-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.df-channel__item-type {
  flex: none;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.df-channel__form {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  padding: 0 12px 12px;
  overflow-y: auto;
  border: 1px solid var(--el-border-color-lighter, #ebeef5);
  border-radius: 6px;
}

.df-channel__hint {
  padding: 12px 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.df-channel__actions {
  display: flex;
  gap: 12px;
  padding-top: 12px;
}
</style>
