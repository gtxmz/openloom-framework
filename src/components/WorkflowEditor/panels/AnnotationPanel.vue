<template>
  <div class="annotation-panel">
    <el-form :model="formData" label-width="80px" :disabled="disabled">
      <!-- 节点名称（导出 name 字段需要，画布上不显示） -->
      <el-form-item label="节点名称">
        <el-input v-model="formData.label" placeholder="备注" @change="handleLabelChange" />
      </el-form-item>

      <!-- 便签内容：富文本，写回 properties.content -->
      <el-form-item label="内容">
        <RichTextEditor
          :model-value="formData.content"
          :disabled="disabled"
          @update:model-value="handleContentChange"
        />
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { reactive, onMounted } from "vue";
import type LogicFlow from "@logicflow/core";
import RichTextEditor from "@/components/RichTextEditor/index.vue";

const props = defineProps<{
  node: any;
  lf: LogicFlow | null;
  disabled?: boolean;
}>();

const formData = reactive({
  label: "备注",
  content: ""
});

/** 从节点属性初始化表单 */
onMounted(() => {
  const p = props.node?.properties || {};
  formData.label = props.node?.text?.value || "备注";
  formData.content = typeof p.content === "string" ? p.content : "";
});

/** 便签内容变更 → 写回节点属性（节点组件经 node:properties-change 同步） */
const handleContentChange = (value: string) => {
  formData.content = value;
  if (!props.lf || !props.node) return;
  props.lf.setProperties(props.node.id, { content: value });
};

/** 节点名称变更 → 更新节点文本 */
const handleLabelChange = () => {
  if (!props.lf || !props.node) return;
  props.lf.updateText(props.node.id, formData.label);
  // 分发自定义事件通知节点组件更新（与其他面板保持一致）
  document.dispatchEvent(new CustomEvent("wf:text-update", { detail: { nodeId: props.node.id, text: formData.label } }));
};
</script>

<style scoped lang="scss">
.annotation-panel {
  :deep(.rich-text-editor) {
    width: 100%;
  }
}
</style>
