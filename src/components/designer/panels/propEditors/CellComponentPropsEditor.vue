<template>
  <div class="cell-component-props">
    <div class="cell-component-tip">组件是否读取字段值取决于组件本身；不读取时按组件属性显示。</div>
    <div v-if="!editorConfigs.length" class="cell-component-empty">
      {{ props.schema?.type ? "该组件没有可在单元格内配置的属性" : "未选择展示组件" }}
    </div>
    <div v-else class="cell-component-form">
      <template v-for="config in editorConfigs" :key="config.name">
        <el-form-item
          v-if="!config.show || config.show(componentProps)"
          label-position="top"
          :label="config.label"
          :error="propErrors[config.name]"
        >
          <template v-if="config.tips" #label>
            <span class="icon-container">
              {{ config.label }}
              <IconHelp>{{ config.tips }}</IconHelp>
            </span>
          </template>
          <component
            :is="getPropEditor(config.type) ?? UnknownPropEditor"
            :config="config"
            :model-value="getPropValue(config.name)"
            :all-props="componentProps"
            :error="propErrors[config.name]"
            :on-sibling-change="onPropChange"
            @update:model-value="onPropChange(config.name, $event)"
          />
        </el-form-item>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 业务列表列「展示组件」的内联属性编辑区。
 * 写值目标固定为列配置里的 cell（type/props/hidden），不会触碰外层选中组件；
 * 仅覆盖组件属性（propConfigs），不含样式与事件。
 */
import { computed } from "vue";
import IconHelp from "@/components/IconHelp/index.vue";
import UnknownPropEditor from "./UnknownPropEditor.vue";
import { getPropEditor } from "./registry";
import { componentRegistry } from "../../components";
import type { PropConfigItem } from "../../types";

defineOptions({ name: "CellComponentPropsEditor" });

const props = defineProps<{
  /** 列单元格组件 schema（BizColumnConfig.cell） */
  schema: BizColumnCellSchema;
}>();

const emit = defineEmits<{ "update:schema": [value: BizColumnCellSchema] }>();

/** 通用表单元数据：单元格内无表单上下文，标签/校验/默认值均无意义 */
const EXCLUDED_PROP_NAMES = new Set([
  "labelWidth",
  "required",
  "trigger",
  "validationMessage",
  "customRules",
  "showLabel",
  "defaultValue"
]);

/** 会直写外层选中组件 props 的业务联动控件（如 biz-select 级联清空 columns/searchFields/fields） */
function isOuterBoundEditor(type: string): boolean {
  return type.startsWith("biz-") || type === "selectDept" || type === "selectPost";
}

/** 单元格可配置的属性项（平台限定 pc，剔除表单元数据与业务联动控件） */
const editorConfigs = computed<PropConfigItem[]>(() => {
  const config = componentRegistry.get(props.schema?.type ?? "", "pc");
  return (config?.propConfigs ?? []).filter(
    c => (!c.platform || c.platform.includes("pc")) && !EXCLUDED_PROP_NAMES.has(c.name) && !isOuterBoundEditor(c.type)
  );
});

/** 生效属性值：未设置的属性回退 defaultValue（仅用于展示与 show/validate 求值，不回写 schema） */
const componentProps = computed<Record<string, any>>(() => {
  const result: Record<string, any> = { ...(props.schema?.props ?? {}) };
  for (const config of editorConfigs.value) {
    if (result[config.name] === undefined && config.defaultValue !== undefined) {
      result[config.name] = config.defaultValue;
    }
  }
  return result;
});

const propErrors = computed<Record<string, string>>(() => {
  const errors: Record<string, string> = {};
  for (const config of editorConfigs.value) {
    if (config.validate) {
      const err = config.validate(componentProps.value[config.name], componentProps.value);
      if (err) errors[config.name] = err;
    }
  }
  return errors;
});

/** hidden 是 schema 级字段（与设计器隐藏语义一致），其余写 cell.props */
function getPropValue(name: string): any {
  if (name === "hidden") return props.schema?.hidden ?? false;
  return componentProps.value[name];
}

function onPropChange(name: string, value: any) {
  const next: BizColumnCellSchema =
    name === "hidden"
      ? { ...props.schema, hidden: value }
      : { ...props.schema, props: { ...(props.schema?.props ?? {}), [name]: value } };
  emit("update:schema", next);
}
</script>

<style scoped lang="scss">
.cell-component-props {
  margin: 4px 0 8px 8px;
  padding: 6px 8px;
  border-left: 2px solid #dcdfe6;
  background: #fdfdfd;

  .cell-component-tip {
    font-size: 12px;
    color: #909399;
    line-height: 1.5;
    margin-bottom: 6px;
  }

  .cell-component-empty {
    font-size: 12px;
    color: #c0c4cc;
  }

  :deep(.el-form-item) {
    margin-bottom: 5px;
  }

  :deep(.el-form-item.is-error) {
    margin-bottom: 20px;
  }
}
</style>