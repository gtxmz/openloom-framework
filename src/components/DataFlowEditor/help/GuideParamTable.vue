<template>
  <div class="guide-param">
    <div v-if="!rows.length" class="guide-param__empty">该节点无配置参数。</div>
    <div v-else class="guide-param__scroll">
      <table class="guide-param__table">
        <thead>
          <tr>
            <th class="is-name">参数</th>
            <th class="is-type">类型</th>
            <th class="is-required">必填</th>
            <th class="is-default">默认值</th>
            <th>说明</th>
            <th class="is-example">示例</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.key">
            <td class="is-name">
              <span class="guide-param__label">{{ row.name }}</span>
              <span class="guide-param__key">{{ row.key }}</span>
            </td>
            <td class="is-type">{{ row.type }}</td>
            <td class="is-required">
              <span v-if="row.required" class="guide-param__required">必填</span>
              <span v-else class="guide-param__muted">—</span>
            </td>
            <td class="is-default">{{ row.defaultValue }}</td>
            <td>{{ row.detail }}</td>
            <td class="is-example">
              <GuideInlineCode v-if="row.example && row.example !== '—'" :text="row.example" />
              <span v-else class="guide-param__muted">{{ row.example }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { DfNodeTypeMeta } from "../types/meta";
import type { GuideParamNote } from "./guides/types";
import GuideInlineCode from "./blocks/GuideInlineCode.vue";

/**
 * 帮助中心参数说明表：行、标签、类型、必填、默认值取自后端节点元数据，
 * 「说明 / 示例」由指南静态补充，缺失时回退字段自带帮助与占位提示。
 */
defineOptions({ name: "GuideParamTable" });

const props = defineProps<{
  /** 节点元数据 */
  meta: DfNodeTypeMeta;
  /** 参数补充说明（键为字段 name） */
  notes?: Record<string, GuideParamNote>;
}>();

const TYPE_LABELS: Record<string, string> = {
  string: "文本",
  number: "数字",
  boolean: "开关",
  select: "下拉选择",
  textarea: "多行文本",
  sql: "SQL 文本",
  json: "JSON",
  expr: "表达式",
  condition: "条件表达式",
  mapping: "映射项",
  "column-list": "列多选",
  "var-list": "变量多选",
  "ds-ref": "数据源",
  table: "数据表",
  "kv-list": "键值对",
  "json-template": "JSON 模板",
  "typed-value": "按类型的值",
  "setvar-assignments": "变量赋值",
  "field-mapping": "字段映射",
  "record-list": "行编辑",
  "db-column-mapping": "列映射",
  multiline: "多行文本",
  "assignee-list": "接收人",
  "channel-select": "通知渠道",
  subflow: "子流程"
};

/**
 * 控件类型展示名
 *
 * @param type 控件类型
 * @returns 中文类型名
 */
const typeLabel = (type: string): string =>
  TYPE_LABELS[type] ?? (type.startsWith("x-") ? "自定义控件" : type);

/**
 * 默认值展示
 *
 * @param value 默认值
 * @returns 展示文本
 */
const defaultValueText = (value: unknown): string => {
  if (value === undefined || value === null) return "—";
  if (value === "") return "（空）";
  return String(value);
};

const rows = computed(() =>
  props.meta.properties.map(field => {
    const note = props.notes?.[field.name];
    const baseDetail = note?.detail || field.help || field.note || "—";
    const detail = note?.when ? `${baseDetail}（${note.when}）` : baseDetail;
    const optionText = field.options?.length
      ? `可选：${field.options.map(option => option.label || option.value).join(" / ")}`
      : "";
    return {
      key: field.name,
      name: field.label,
      type: typeLabel(field.type),
      required: Boolean(field.required),
      defaultValue: defaultValueText(field.defaultValue),
      detail,
      example: note?.example || field.placeholder || optionText || "—"
    };
  })
);
</script>

<style scoped lang="scss">
.guide-param__empty {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.guide-param__scroll {
  overflow-x: auto;
}

.guide-param__table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  color: var(--el-text-color-regular);
}

.guide-param__table th,
.guide-param__table td {
  padding: 6px 8px;
  text-align: left;
  vertical-align: top;
  border: 1px solid var(--el-border-color-lighter);
}

.guide-param__table th {
  font-weight: 600;
  color: var(--el-text-color-primary);
  background: var(--el-fill-color-light);
  white-space: nowrap;
}

.guide-param__table .is-name {
  min-width: 96px;
  white-space: nowrap;
}

.guide-param__table .is-type,
.guide-param__table .is-required,
.guide-param__table .is-default {
  white-space: nowrap;
}

.guide-param__table .is-example {
  min-width: 110px;
}

.guide-param__label {
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.guide-param__key {
  display: block;
  font-family: Consolas, Monaco, monospace;
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.guide-param__required {
  color: var(--el-color-danger);
}

.guide-param__muted {
  color: var(--el-text-color-secondary);
}
</style>
