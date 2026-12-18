<template>
  <div class="schema-editor">
    <el-form label-width="96px" label-position="left" size="small">
      <el-form-item label="组件类型">
        <div class="readonly-line">
          <code>{{ typeText }}</code>
          <span class="readonly-hint">由组件编码自动决定，不可修改</span>
        </div>
      </el-form-item>
      <div class="form-grid">
        <el-form-item label="显示标签">
          <el-input :model-value="schema.label" placeholder="画布中组件标题" @update:model-value="value => patch({ label: value || undefined })" />
        </el-form-item>
        <el-form-item label="表单字段">
          <div class="switch-line">
            <el-switch :model-value="schema.input === true" @update:model-value="value => patch({ input: value || undefined })" />
            <span class="switch-hint">开启后由平台套表单标签、必填与校验</span>
          </div>
        </el-form-item>
      </div>

      <el-form-item label="初始 props">
        <div class="field-stack">
          <MetaValueEditor
            kind="json"
            :rows="6"
            :model-value="schema.props"
            tip='拖入画布时的属性初始值，如 { "title": "标题", "columns": [] }'
            @update:model-value="value => patch({ props: value ?? {} })"
          />
          <div class="field-hint">
            propConfigs 里声明的属性会覆盖同名初始值；<code>__ownedTable</code> 由「明细容器」开关自动合入，无需手写。
          </div>
        </div>
      </el-form-item>

      <el-form-item v-if="ownedTable" label="明细列">
        <div class="field-stack">
          <div class="columns-head">
            <span>字段名 field</span>
            <span>列标题 label</span>
            <span>列宽</span>
            <span />
          </div>
          <div v-for="(row, index) in columnRows" :key="index" class="columns-row">
            <el-input :model-value="row.field" size="small" placeholder="productName" @update:model-value="value => patchColumn(index, { field: value })" />
            <el-input :model-value="row.label" size="small" placeholder="商品名称" @update:model-value="value => patchColumn(index, { label: value })" />
            <el-input :model-value="row.width" size="small" placeholder="可选" @update:model-value="value => patchColumn(index, { width: value })" />
            <el-button link size="small" type="danger" @click="removeColumn(index)">
              <Icon icon="ep:delete" width="13" />
            </el-button>
          </div>
          <el-button size="small" plain @click="addColumn">+ 添加列</el-button>
          <div class="field-hint">列字段供流程字段权限按列下发四档权限，须与 SFC 中实际列一致。</div>
        </div>
      </el-form-item>

      <el-form-item label="初始 style">
        <div class="field-stack">
          <div v-for="(row, index) in styleRows" :key="index" class="style-row">
            <el-input :model-value="row.key" size="small" placeholder="height" @update:model-value="value => patchStyleRow(index, { key: value })" />
            <el-input :model-value="row.text" size="small" placeholder="300px / 12 / true" @update:model-value="value => patchStyleRow(index, { text: value })" />
            <el-button link size="small" type="danger" @click="removeStyleRow(index)">
              <Icon icon="ep:delete" width="13" />
            </el-button>
          </div>
          <el-button size="small" plain @click="addStyleRow">+ 添加样式</el-button>
          <div class="field-hint">值按 JSON 解析：数字/布尔直写，字符串请加引号（如 "100%"）。</div>
        </div>
      </el-form-item>

      <div v-if="extraKeys.length" class="extra-tip">
        defaultSchema 中还有未可视化编辑的键：<code>{{ extraKeys.join("、") }}</code>，将原样保留；如需修改请使用高级 JSON。
      </div>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { Icon } from "@iconify/vue/dist/offline";
import MetaValueEditor from "./MetaValueEditor.vue";

defineOptions({ name: "MetaSchemaEditor" });

interface ColumnRow {
  field?: string;
  label?: string;
  width?: string | number;
  [key: string]: unknown;
}

interface StyleRow {
  key: string;
  text: string;
}

const props = defineProps<{
  /** 组件编码（展示 x-online-{code}） */
  code: string;
  /** 默认 Schema（不含 id） */
  schema: Record<string, any>;
  /** 是否为明细容器 */
  ownedTable: boolean;
}>();

const emit = defineEmits<{ "update:schema": [schema: Record<string, any>] }>();

/** 可视化编辑覆盖的键，其余原样保留 */
const KNOWN_KEYS = new Set(["type", "label", "input", "props", "style"]);

const typeText = computed(() => `x-online-${props.code || "…"}`);

const extraKeys = computed(() => Object.keys(props.schema).filter(key => !KNOWN_KEYS.has(key)));

function patch(value: Record<string, any>) {
  emit("update:schema", { ...props.schema, ...value });
}

function patchProps(key: string, value: unknown) {
  patch({ props: { ...(props.schema.props ?? {}), [key]: value } });
}

const columnRows = computed<ColumnRow[]>(() => {
  const columns = props.schema.props?.columns;
  return Array.isArray(columns) ? columns.map((column: ColumnRow) => ({ ...column })) : [];
});

/** 逐行更新：空字段不落库，其余未识别键原样保留 */
function commitColumnRows(rows: ColumnRow[]) {
  const next = rows
    .map(row => {
      const copy: ColumnRow = { ...row };
      if (!copy.field) delete copy.field;
      if (!copy.label) delete copy.label;
      if (copy.width === "" || copy.width === undefined) delete copy.width;
      return copy;
    })
    .filter(row => Object.keys(row).length > 0);
  patchProps("columns", next.length ? next : undefined);
}

function patchColumn(index: number, value: Partial<ColumnRow>) {
  const rows = columnRows.value.map(row => ({ ...row }));
  rows[index] = { ...rows[index], ...value };
  commitColumnRows(rows);
}

function addColumn() {
  patchProps("columns", [...columnRows.value, { field: "", label: "" }]);
}

function removeColumn(index: number) {
  commitColumnRows(columnRows.value.filter((_, i) => i !== index));
}

/** style 键值 → 行 */
const styleRows = computed<StyleRow[]>(() =>
  Object.entries(props.schema.style ?? {}).map(([key, value]) => ({
    key,
    text: value === undefined ? "" : JSON.stringify(value)
  }))
);

function parseStyleValue(text: string): unknown {
  const trimmed = text.trim();
  if (!trimmed) return "";
  try {
    return JSON.parse(trimmed);
  } catch {
    return text;
  }
}

function commitStyleRows(rows: StyleRow[]) {
  const style: Record<string, unknown> = {};
  rows.forEach(row => {
    const key = row.key.trim();
    if (key) style[key] = parseStyleValue(row.text);
  });
  patch({ style: Object.keys(style).length ? style : undefined });
}

function patchStyleRow(index: number, value: Partial<StyleRow>) {
  const rows = styleRows.value.map(row => ({ ...row }));
  rows[index] = { ...rows[index], ...value };
  commitStyleRows(rows);
}

function addStyleRow() {
  commitStyleRows([...styleRows.value, { key: "", text: "" }]);
}

function removeStyleRow(index: number) {
  commitStyleRows(styleRows.value.filter((_, i) => i !== index));
}
</script>

<style scoped lang="scss">
.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 12px;
}

.readonly-line,
.switch-line {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.readonly-line code {
  padding: 1px 6px;
  font-size: 12px;
  border-radius: 3px;
  color: var(--el-color-primary);
  background: var(--el-fill-color-light);
}

.readonly-hint,
.switch-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.field-stack {
  width: 100%;
}

.field-hint {
  margin-top: 2px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);

  code {
    padding: 1px 3px;
    border-radius: 3px;
    background: var(--el-fill-color-light);
  }
}

.columns-head,
.columns-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 100px 32px;
  gap: 6px;
  align-items: center;
}

.columns-head {
  padding-bottom: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.columns-row {
  margin-bottom: 6px;
}

.style-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr) 32px;
  gap: 6px;
  align-items: center;
  margin-bottom: 6px;
}

.extra-tip {
  margin-top: 4px;
  padding: 6px 8px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-color-info-dark-2);
  background: var(--el-color-info-light-9);
  border-radius: 4px;

  code {
    color: var(--el-color-primary);
  }
}
</style>
