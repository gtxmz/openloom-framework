<template>
  <div class="df-channel-select">
    <div class="df-channel-select__row">
      <el-select
        :disabled="disabled"
        :model-value="selected"
        class="df-channel-select__field"
        clearable
        filterable
        placeholder="请选择通知渠道"
        @update:model-value="update"
      >
        <el-option v-for="item in channels" :key="item.id" :label="optionLabel(item)" :value="String(item.id)">
          <span class="df-channel-select__option-name">{{ item.name }}</span>
          <span class="df-channel-select__option-type">{{ typeLabel(item.typeCode) }}</span>
        </el-option>
      </el-select>
      <el-button :disabled="disabled" plain type="primary" @click="openManager">管理渠道</el-button>
    </div>
    <div v-if="!loading && !channels.length" class="df-channel-select__hint">
      尚未配置通知渠道，请先点「管理渠道」新增。
    </div>
    <NotifyChannelDialog v-model:visible="managerVisible" @changed="onChannelsChanged" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { dataFlow } from "@/api/modules/system/dataFlow";
import NotifyChannelDialog from "./NotifyChannelDialog.vue";
import type { DfNotifyChannel, DfNotifyChannelType } from "../types/meta";

/**
 * 通知渠道选择控件（channel-select）：渠道实例下拉 + 「管理渠道」入口。
 *
 * 值统一以字符串保存渠道 ID（后端兼容字符串解析），避免雪花 ID 超出 JS 安全整数；
 * 初始化静默加载（未配置/无权限时降级为空下拉 + 提示），用户打开管理弹窗时由弹窗弹错。
 */
defineOptions({ name: "DataFlowChannelSelectControl" });

const props = withDefaults(
  defineProps<{
    /** 渠道ID（后端存 Long，前端按字符串收发） */
    modelValue?: string | number | null;
    /** 只读 */
    disabled?: boolean;
  }>(),
  {
    modelValue: null,
    disabled: false
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: string | null): void;
}>();

const channels = ref<DfNotifyChannel[]>([]);
const types = ref<DfNotifyChannelType[]>([]);
const loading = ref(false);
const managerVisible = ref(false);

const selected = computed(() => (props.modelValue === undefined || props.modelValue === null ? "" : String(props.modelValue)));

const typeLabel = (typeCode: string): string =>
  types.value.find(item => item.typeCode === typeCode)?.displayName ?? typeCode ?? "-";

const optionLabel = (item: DfNotifyChannel): string =>
  `${item.name}（${typeLabel(item.typeCode)}）${item.enabled === false ? "（已停用）" : ""}`;

const load = async (silent = true) => {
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

onMounted(() => {
  void load(true);
});

const update = (value: string | undefined) => {
  emit("update:modelValue", value === undefined || value === "" ? null : value);
};

const openManager = () => {
  managerVisible.value = true;
};

const onChannelsChanged = () => {
  void load(true);
};
</script>

<style scoped lang="scss">
.df-channel-select {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
}

.df-channel-select__row {
  display: flex;
  gap: 8px;
  align-items: center;
  width: 100%;
}

.df-channel-select__field {
  flex: 1 1 0;
  min-width: 0;
}

.df-channel-select__option-name {
  margin-right: 8px;
}

.df-channel-select__option-type {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.df-channel-select__hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
