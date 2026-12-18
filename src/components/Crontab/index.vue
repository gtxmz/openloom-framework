<template>
  <div style="width: 100%">
    <el-input
      :model-value="props.modelValue"
      :disabled="props.disabled"
      placeholder="手动输入 cron 表达式，或点击右侧按钮图形化生成"
      @update:model-value="onInput"
    >
      <template v-if="showClear" #suffix>
        <el-icon class="cron-clear" @click.stop="clearCron"><Icon icon="ep:circle-close" /></el-icon>
      </template>
      <template #append>
        <el-tooltip content="图形化生成 cron 表达式" placement="top">
          <el-button :disabled="props.disabled" @click="showCron = true">
            <Icon icon="carbon:calendar-settings" width="16" height="16" />
          </el-button>
        </el-tooltip>
      </template>
    </el-input>
    <el-dialog v-model="showCron" destroy-on-close>
      <Tabs :expression="props.modelValue" @fill="cronFill" @hide="closeCron" />
    </el-dialog>
  </div>
</template>
<script lang="ts" setup>
import Tabs from "./tabs.vue";
import { computed, ref } from "vue";
import { Icon } from "@iconify/vue/offline";

const emit = defineEmits(["update:modelValue"]);
const showCron = ref(false);
const props = withDefaults(
  defineProps<{
    modelValue?: string;
    disabled?: boolean;
  }>(),
  {
    modelValue: "",
    disabled: false
  }
);
/** 有值时允许清空（cron 非必填场景需要能把已选表达式清掉） */
const showClear = computed(() => !props.disabled && !!props.modelValue);
const onInput = (val: string) => {
  emit("update:modelValue", val);
};
const clearCron = () => {
  emit("update:modelValue", "");
};
const cronFill = (val: any) => {
  emit("update:modelValue", val);
  showCron.value = false;
};
const closeCron = () => {
  showCron.value = false;
};
</script>
<style lang="scss" scoped>
.cron-clear {
  cursor: pointer;
  color: var(--el-text-color-placeholder);

  &:hover {
    color: var(--el-text-color-secondary);
  }
}
</style>
