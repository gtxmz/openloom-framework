<template>
  <div class="wait-event-panel">
    <el-form ref="formRef" :model="formData" :rules="rules" label-width="80px" :disabled="disabled">
      <!-- 节点名称 -->
      <el-form-item label="节点名称">
        <el-input v-model="formData.name" placeholder="请输入节点名称" @change="handleNameChange" />
      </el-form-item>

      <!-- 事件名称（必填） -->
      <el-form-item label="事件名称" prop="eventName">
        <el-input v-model="formData.eventName" placeholder="请输入等待的事件名称" clearable @change="handleEventNameChange" />
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref, watch } from "vue";
import type { FormInstance, FormRules } from "element-plus";
import type LogicFlow from "@logicflow/core";

const props = defineProps<{
  node: any;
  lf: LogicFlow | null;
  disabled?: boolean;
}>();

const formRef = ref<FormInstance>();

const formData = reactive({
  name: "",
  eventName: ""
});

// 事件名称不可为空（保存时会整体校验，此处仅做即时提示）
const rules: FormRules = {
  eventName: [{ required: true, message: "事件名称不能为空", trigger: "change" }]
};

// 监听节点变化，更新表单
watch(
  () => props.node,
  node => {
    if (node) {
      formData.name = node.text?.value || "";
      formData.eventName = node.properties?.eventName || "";
    }
  },
  { immediate: true, deep: true }
);

const handleNameChange = (value: string) => {
  if (!props.node || !props.lf) return;
  props.lf.updateText(props.node.id, value);
  // 触发自定义事件让节点 Vue 组件更新显示名称
  document.dispatchEvent(new CustomEvent("wf:text-update", { detail: { nodeId: props.node.id, text: value } }));
};

const handleEventNameChange = (value: string) => {
  if (!props.node || !props.lf) return;
  props.lf.setProperties(props.node.id, { eventName: value });
  formRef.value?.validateField("eventName").catch(() => {});
};
</script>

<style scoped lang="scss">
.wait-event-panel {
  padding: 12px 0;
}
</style>
