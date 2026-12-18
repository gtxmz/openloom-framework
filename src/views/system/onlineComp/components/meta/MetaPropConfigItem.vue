<template>
  <div class="prop-item-editor">
    <el-form label-width="84px" label-position="left" size="small">
      <div class="form-grid">
        <el-form-item label="属性名" required>
          <el-input
            :model-value="config.name"
            :placeholder="isStyleMode ? 'CSS 属性名，camelCase 如 paddingTop' : '对应 schema.props 的键'"
            @update:model-value="value => patch({ name: value })"
          />
        </el-form-item>
        <el-form-item label="显示标签">
          <el-input :model-value="config.label" placeholder="属性面板显示文本" @update:model-value="value => patch({ label: value })" />
        </el-form-item>
        <el-form-item label="控件类型" required>
          <el-select :model-value="config.type" filterable style="width: 100%" @update:model-value="value => patch({ type: value })">
            <el-option v-for="type in PROP_ITEM_TYPES" :key="type" :label="PROP_TYPE_LABELS[type] || type" :value="type">
              <span>{{ PROP_TYPE_LABELS[type] || type }}</span>
              <span class="type-code">{{ type }}</span>
            </el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="适用平台">
          <el-select :model-value="config.platform || []" multiple placeholder="双端通用" style="width: 100%" @update:model-value="onPlatformChange">
            <el-option label="PC" value="pc" />
            <el-option label="移动" value="mobile" />
          </el-select>
        </el-form-item>
      </div>

      <el-form-item label="默认值">
        <div class="field-stack">
          <div v-if="isContextType" class="context-tip">
            该控件在设计器中依赖设计器/接口上下文，此处只保存静态占位值：<code>{{ readonlyDefault }}</code>
          </div>
          <MetaValueEditor
            v-else
            :kind="defaultValueKind"
            :model-value="config.defaultValue"
            @update:model-value="value => patch({ defaultValue: value })"
          />
          <div v-if="isJsonDefault" class="field-hint">结构化默认值请用 JSON 表达；纯文本请用引号包裹。</div>
        </div>
      </el-form-item>

      <div class="form-grid">
        <el-form-item label="占位文本">
          <el-input :model-value="config.placeholder" placeholder="输入框占位" @update:model-value="value => patch({ placeholder: value || undefined })" />
        </el-form-item>
        <el-form-item label="设计态禁用">
          <el-switch :model-value="config.disabled === true" @update:model-value="value => patch({ disabled: value ? true : undefined })" />
        </el-form-item>
      </div>

      <el-form-item v-if="isStyleMode" label="写入单位">
        <div class="field-stack">
          <el-input
            :model-value="config.styleUnit"
            placeholder="如 px / %，仅 number / slider 生效"
            @update:model-value="value => patch({ styleUnit: value || undefined })"
          />
          <div class="field-hint">数字类控件的值会拼上该单位写入 schema.style；留空表示写入裸值。</div>
        </div>
      </el-form-item>

      <el-form-item label="提示（tips）">
        <el-input :model-value="config.tips" placeholder="面板问号提示，单行" @update:model-value="value => patch({ tips: value || undefined })" />
      </el-form-item>
      <el-form-item label="说明">
        <el-input
          :model-value="config.description"
          type="textarea"
          :rows="2"
          placeholder="属性说明，展示在面板下方"
          @update:model-value="value => patch({ description: value || undefined })"
        />
      </el-form-item>

      <el-form-item v-if="hasOptionsEditor" label="选项列表">
        <MetaOptionsEditor :model-value="config.options" @update:model-value="value => patch({ options: value as any })" />
      </el-form-item>

      <template v-for="field in extraFields" :key="field.key">
        <el-form-item :label="field.label">
          <div class="field-stack">
            <MetaValueEditor
              :kind="field.kind"
              :options="field.options"
              :tip="field.tip"
              :rows="3"
              :model-value="(config as any)[field.key]"
              @update:model-value="value => patch({ [field.key]: value } as any)"
            />
            <div v-if="field.tip && field.kind !== 'text'" class="field-hint">{{ field.tip }}</div>
          </div>
        </el-form-item>
      </template>

      <div v-if="functionFields.length" class="function-tip">
        以下字段当前为函数形态，可视化面板不会修改它们（渲染时按函数执行）：
        <code>{{ functionFields.join("、") }}</code>
        ；如需改成静态值请使用高级 JSON。
      </div>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { PropConfigItem } from "@/components/designer/types";
import { PROP_ITEM_TYPES, PROP_TYPE_LABELS, TYPE_EXTRA_FIELDS, type MetaFieldKind } from "@/components/designer/online/metaSchema";
import MetaValueEditor from "./MetaValueEditor.vue";
import MetaOptionsEditor from "./MetaOptionsEditor.vue";

defineOptions({ name: "MetaPropConfigItem" });

const props = defineProps<{ config: PropConfigItem; mode?: "props" | "style" }>();
const emit = defineEmits<{ patch: [patch: Partial<PropConfigItem>] }>();

/** 样式配置模式：属性名对应 CSS 属性，额外提供单位声明 */
const isStyleMode = computed(() => props.mode === "style");

/** 依赖设计器 / 接口上下文的控件：默认值只存静态占位 */
const CONTEXT_TYPES = new Set([
  "data-field",
  "api-select",
  "dict-select",
  "biz-select",
  "biz-model-select",
  "biz-workflow-select",
  "biz-view-select",
  "biz-query-plan-select",
  "selectDept",
  "selectPost",
  "biz-columns",
  "biz-search-fields",
  "biz-create-form-title"
]);

const isContextType = computed(() => CONTEXT_TYPES.has(props.config.type));

const readonlyDefault = computed(() => {
  const value = props.config.defaultValue;
  if (value === undefined) return "（未设置）";
  return typeof value === "string" ? value : JSON.stringify(value);
});

const hasOptionsEditor = computed(
  () => props.config.type === "select" || props.config.type === "radio" || props.config.type === "checkbox"
);

/** 专属字段（options 由专门表格编辑，这里排除） */
const extraFields = computed(() => (TYPE_EXTRA_FIELDS[props.config.type] ?? []).filter(field => field.key !== "options"));

/** 函数形态字段（JSON 无法表达，只提示不修改） */
const functionFields = computed(() => {
  const keys = ["options", "min", "max", "validate", "show", "normalizeItem"];
  return keys.filter(key => typeof (props.config as any)[key] === "function");
});

/** 默认值控件形态：纯值类用对应控件，结构类落 JSON 文本域 */
const defaultValueKind = computed<MetaFieldKind>(() => {
  const value = props.config.defaultValue;
  switch (props.config.type) {
    case "number":
    case "year":
    case "slider":
      return "number";
    case "switch":
      return "switch";
    case "input":
    case "color":
    case "icon":
      return "text";
    case "textarea":
      return "text";
    case "select":
    case "radio":
      return typeof value === "string" || value === undefined ? "text" : "json";
    default:
      return "json";
  }
});

const isJsonDefault = computed(() => defaultValueKind.value === "json");

function patch(next: Partial<PropConfigItem>) {
  emit("patch", next);
}

function onPlatformChange(value: Array<"pc" | "mobile">) {
  patch({ platform: value?.length ? value : undefined });
}
</script>

<style scoped lang="scss">
.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 12px;
}

.field-stack {
  width: 100%;
}

.field-hint {
  margin-top: 2px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.context-tip {
  padding: 6px 8px;
  margin-bottom: 4px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-color-info-dark-2);
  background: var(--el-color-info-light-9);
  border-radius: 4px;

  code {
    color: var(--el-color-primary);
  }
}

.type-code {
  float: right;
  margin-left: 12px;
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.function-tip {
  margin-top: 4px;
  padding: 6px 8px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-color-warning-dark-2);
  background: var(--el-color-warning-light-9);
  border-radius: 4px;
}
</style>
