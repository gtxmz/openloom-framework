<template>
  <div class="y-axis-limit-wrapper">
    <!-- y-axis-limit Y轴上下限编辑器 -->
    <el-select
      :model-value="getYAxisLimitType(config.name)"
      style="width: 100%; margin-bottom: 6px"
      @update:model-value="onYAxisLimitTypeChange(config.name, $event)"
    >
      <el-option label="自动" value="auto" />
      <el-option label="固定值" value="fixed" />
      <el-option label="函数" value="function" />
    </el-select>
    <el-input-number
      v-if="getYAxisLimitType(config.name) === 'fixed'"
      :model-value="getYAxisLimitValue(config.name)"
      controls-position="right"
      placeholder="请输入数值"
      style="width: 100%"
      @update:model-value="onYAxisLimitValueChange(config.name, $event)"
    />
    <div v-if="getYAxisLimitType(config.name) === 'function'" class="func-edit-trigger">
      <div v-if="getYAxisLimitCode(config.name)" class="code-preview">
        <pre class="code-preview-text">{{ getYAxisLimitCode(config.name) }}</pre>
      </div>
      <el-button type="primary" size="small" @click="openYAxisLimitDialog(config)">
        <el-icon><Edit /></el-icon>
        {{ getYAxisLimitCode(config.name) ? "编辑函数" : "编写函数" }}
      </el-button>
    </div>

    <!-- Y轴界限函数编辑对话框 -->
    <YAxisLimitEditor
      v-model:visible="yAxisLimitDialogVisible"
      :initial-code="yAxisLimitDialogCode"
      :limit-type="yAxisLimitDialogLimitType"
      :axis-index="yAxisLimitDialogAxisIndex"
      :axis-name="yAxisLimitDialogAxisName"
      @confirm="onYAxisLimitDialogConfirm"
    />
  </div>
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "y-axis-limit" 分支（模板 L209-236 + 对话框 L1034-1041）
// 控件实例与单个 config 绑定：取值统一读 modelValue（等价原 componentProps[config.name]，name 参数保留原调用形态），
// 写值由原 designerStore.updateComponentProps 直写改为 emit("update:modelValue")，由 AttributePanel 收口
import { ref } from "vue";
import { Edit } from "@element-plus/icons-vue";
import YAxisLimitEditor from "../../materials/chart/YAxisLimitEditor.vue";
import type { PropConfigItem } from "../../types";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "YAxisLimitPropEditor" });

const props = defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

// Y轴界限编辑对话框状态
const yAxisLimitDialogVisible = ref(false);
const yAxisLimitDialogCode = ref("");
const yAxisLimitDialogPropName = ref("");
const yAxisLimitDialogAxisIndex = ref(0);
const yAxisLimitDialogAxisName = ref("");
const yAxisLimitDialogLimitType = ref<"min" | "max">("min");

/** 获取 Y 轴限制配置的 JSON 对象 */
function getYAxisLimitConfig(name: string): { type: string; value: number | null; code: string } {
  const val = props.modelValue;
  if (val && typeof val === "object") return { type: "auto", value: null, code: "", ...val };
  return { type: "auto", value: null, code: "" };
}

function getYAxisLimitType(name: string): string {
  return getYAxisLimitConfig(name).type;
}

function getYAxisLimitValue(name: string): number | null {
  return getYAxisLimitConfig(name).value;
}

function getYAxisLimitCode(name: string): string {
  return getYAxisLimitConfig(name).code;
}

/** 更新 Y 轴限制配置（原实现直写 designerStore.updateComponentProps，改为一次 emit 整个配置对象） */
function updateYAxisLimitConfig(name: string, patch: Partial<{ type: string; value: number | null; code: string }>) {
  const current = getYAxisLimitConfig(name);
  const updated = { ...current, ...patch };
  emit("update:modelValue", updated);
}

function onYAxisLimitTypeChange(name: string, type: string) {
  updateYAxisLimitConfig(name, { type, value: type === "fixed" ? 0 : null, code: type === "function" ? "return null;" : "" });
}

function onYAxisLimitValueChange(name: string, value: number | undefined) {
  updateYAxisLimitConfig(name, { value: value ?? null });
}

/** 打开 Y 轴界限函数编辑对话框 */
function openYAxisLimitDialog(config: PropConfigItem) {
  const name = config.name;
  yAxisLimitDialogPropName.value = name;
  yAxisLimitDialogCode.value = getYAxisLimitCode(name);
  yAxisLimitDialogAxisIndex.value = config.axisIndex ?? 0;
  yAxisLimitDialogAxisName.value = config.axisName ?? "";
  yAxisLimitDialogLimitType.value = config.limitType ?? "min";
  yAxisLimitDialogVisible.value = true;
}

/** Y 轴界限函数编辑确认 */
function onYAxisLimitDialogConfirm(code: string) {
  updateYAxisLimitConfig(yAxisLimitDialogPropName.value, { code });
}
</script>

<style scoped lang="scss">
.y-axis-limit-wrapper {
  width: 100%;

  .func-edit-trigger {
    .code-preview {
      background: #f5f7fa;
      border: 1px solid #ebeef5;
      border-radius: 4px;
      padding: 6px 8px;
      margin-bottom: 6px;
      max-height: 60px;
      overflow: hidden;

      .code-preview-text {
        font-family: monospace;
        font-size: 11px;
        color: #606266;
        line-height: 1.4;
        margin: 0;
        white-space: pre-wrap;
        word-break: break-all;
        overflow: hidden;
        text-overflow: ellipsis;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        -webkit-box-orient: vertical;
      }
    }
  }
}
</style>
