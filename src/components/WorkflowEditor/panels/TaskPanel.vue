<template>
  <div class="task-panel">
    <el-form :model="formData" label-width="92px" :disabled="disabled">
      <!-- 节点名称 -->
      <el-form-item label="节点名称">
        <el-input v-model="formData.name" placeholder="请输入节点名称" @change="handleNameChange" />
      </el-form-item>

      <!-- 业务脚本选择（可多选，脚本在业务模块「脚本」页维护） -->
      <el-form-item>
        <template #label>
          <span class="label-with-help">
            业务脚本
            <IconHelp effect="light" :enterable="true" placement="top-start">
              <ScriptTriggerMatrix />
            </IconHelp>
          </span>
        </template>
        <el-select v-model="formData.scriptIds" multiple placeholder="选择任务节点脚本" clearable filterable style="width: 100%">
          <el-option v-for="item in scriptList" :key="item.id" :label="item.name" :value="item.id" />
          <el-option v-if="scriptList.length === 0" label="暂无任务节点脚本，请到「脚本」页维护" disabled value="" />
        </el-select>
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { reactive, watch } from "vue";
import type LogicFlow from "@logicflow/core";
import type { ScriptOption } from "../types";
import IconHelp from "@/components/IconHelp/index.vue";
import ScriptTriggerMatrix from "@/components/ScriptTriggerMatrix/index.vue";

const props = withDefaults(
  defineProps<{
    node: any;
    lf: LogicFlow | null;
    scriptList?: ScriptOption[];
    disabled?: boolean;
  }>(),
  {
    scriptList: () => [],
    disabled: false
  }
);

const formData = reactive({
  name: "",
  scriptIds: [] as string[]
});

// 监听节点变化，更新表单
watch(
  () => props.node,
  node => {
    if (node) {
      formData.name = node.text?.value || "";
      formData.scriptIds = node.properties?.scriptIds || [];
    }
  },
  { immediate: true, deep: true }
);

// 监听表单变化，更新节点
watch(
  formData,
  data => {
    if (props.disabled || !props.node || !props.lf) return;
    props.lf.setProperties(props.node.id, {
      scriptIds: data.scriptIds
    });
  },
  { deep: true }
);

const handleNameChange = (value: string) => {
  if (!props.node || !props.lf) return;
  props.lf.updateText(props.node.id, value);
  // 触发自定义事件让节点 Vue 组件更新显示名称
  document.dispatchEvent(new CustomEvent("wf:text-update", { detail: { nodeId: props.node.id, text: value } }));
};
</script>

<style scoped lang="scss">
.task-panel {
  padding: 12px 0;
}

.label-with-help {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}
</style>
