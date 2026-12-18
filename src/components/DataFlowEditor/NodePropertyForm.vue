<template>
  <div class="df-property-form">
    <div v-if="!visibleFields.length" class="df-property-empty">该节点暂无配置项</div>
    <el-form v-else label-position="top" size="default" @submit.prevent>
      <el-form-item
        v-for="field in visibleFields"
        :key="field.name"
        :required="field.required"
        :error="fieldError(field.name)"
      >
        <template #label>
          <span class="df-field-label">
            <span>{{ field.label }}</span>
            <el-tooltip v-if="field.help" :content="field.help" placement="top" popper-class="df-field-help">
              <el-icon class="df-field-help-icon"><QuestionFilled /></el-icon>
            </el-tooltip>
          </span>
        </template>

        <el-switch
          v-if="field.type === 'boolean'"
          :model-value="toBoolean(getValue(field.name))"
          :disabled="disabled"
          @update:model-value="value => setValue(field.name, value)"
        />

        <el-input-number
          v-else-if="field.type === 'number'"
          :model-value="toNumber(getValue(field.name))"
          :controls="false"
          :disabled="disabled"
          :placeholder="field.placeholder"
          class="df-field-full"
          @update:model-value="value => setValue(field.name, value)"
        />

        <el-select
          v-else-if="field.type === 'select'"
          :model-value="getValue(field.name)"
          :placeholder="field.placeholder || '请选择'"
          :disabled="disabled"
          clearable
          class="df-field-full"
          @update:model-value="value => setValue(field.name, value)"
        >
          <el-option v-for="option in field.options ?? []" :key="option.value" :label="option.label" :value="option.value" />
        </el-select>

        <AssigneeListControl
          v-else-if="field.type === 'assignee-list'"
          :model-value="getValue(field.name)"
          :disabled="disabled"
          @update:model-value="value => setValue(field.name, value)"
        />

        <ChannelSelectControl
          v-else-if="field.type === 'channel-select'"
          :model-value="getValue(field.name)"
          :disabled="disabled"
          @update:model-value="value => setValue(field.name, value)"
        />

        <SubFlowControl
          v-else-if="field.type === 'subflow'"
          :model-value="getValue(field.name)"
          :datasources="datasources"
          :depth="nestDepth"
          :disabled="disabled"
          @update:model-value="value => setValue(field.name, value)"
        />

        <KvListControl
          v-else-if="field.type === 'kv-list'"
          :model-value="getValue(field.name)"
          :disabled="disabled"
          @update:model-value="value => setValue(field.name, value)"
        />

        <JsonTemplateControl
          v-else-if="field.type === 'json-template'"
          :model-value="toText(getValue(field.name))"
          :disabled="disabled"
          @update:model-value="value => setValue(field.name, value)"
        />

        <FieldMappingControl
          v-else-if="field.type === 'field-mapping'"
          :model-value="getValue(field.name)"
          :disabled="disabled"
          @update:model-value="value => setValue(field.name, value)"
        />

        <RecordListControl
          v-else-if="field.type === 'record-list'"
          :model-value="getValue(field.name)"
          :fields="field.itemFields ?? []"
          :candidates-of="columnCandidateItems"
          :title="`编辑：${field.label}`"
          :tips="field.help || field.note"
          :disabled="disabled"
          @update:model-value="value => setValue(field.name, value)"
        />

        <DbColumnMappingControl
          v-else-if="field.type === 'db-column-mapping'"
          :model-value="getValue(field.name)"
          :ds-ref="toText(model?.dsRef)"
          :table-mode="toText(model?.tableMode) || 'EXISTING'"
          :table-ref="toTableRef(model?.table)"
          :target-schema="toText(model?.targetSchema)"
          :target-table="toText(model?.targetTable)"
          :source-columns="columnCandidates(field)"
          :disabled="disabled"
          @update:model-value="value => setValue(field.name, value)"
        />

        <TypedValueControl
          v-else-if="field.type === 'typed-value'"
          :model-value="getValue(field.name)"
          :value-type="toText(model?.valueType)"
          :placeholder="field.placeholder"
          :disabled="disabled"
          @update:model-value="value => setValue(field.name, value)"
        />

        <SetVarAssignmentsControl
          v-else-if="field.type === 'setvar-assignments'"
          :model-value="getValue(field.name)"
          :sample-columns="inputColumnNames"
          :context-vars="contextVars"
          :disabled="disabled"
          @update:model-value="value => setValue(field.name, value)"
        />

        <el-select
          v-else-if="field.type === 'string' && field.columnSource"
          :model-value="toText(getValue(field.name)) || undefined"
          :placeholder="field.placeholder || '选择或输入列名'"
          :disabled="disabled"
          filterable
          allow-create
          default-first-option
          clearable
          class="df-field-full"
          popper-class="df-column-select-popper"
          :filter-method="query => filterColumnItems(query, field)"
          @update:model-value="value => setValue(field.name, value)"
        >
          <el-option
            v-for="item in filteredColumnItems(field)"
            :key="item.name"
            :label="item.name"
            :value="item.name"
          >
            <div class="df-column-option__main">
              <span class="df-column-option__name">{{ item.name }}</span>
              <span v-if="columnTypeLabel(item)" class="df-column-option__type">{{ columnTypeLabel(item) }}</span>
              <span v-if="item.primaryKey" class="df-column-option__tag">PK</span>
              <span v-if="item.nullable === false" class="df-column-option__tag">NOT NULL</span>
            </div>
            <div v-if="item.remarks" class="df-column-option__comment">{{ item.remarks }}</div>
          </el-option>
        </el-select>

        <el-select
          v-else-if="field.type === 'ds-ref'"
          :model-value="getValue(field.name)"
          :placeholder="field.placeholder || '请选择数据源'"
          :disabled="disabled"
          filterable
          clearable
          class="df-field-full"
          @update:model-value="value => setValue(field.name, value)"
        >
          <el-option v-for="ds in datasources" :key="ds.name" :label="ds.label ? `${ds.label}（${ds.name}）` : ds.name" :value="ds.name" />
        </el-select>

        <TablePickControl
          v-else-if="field.type === 'table'"
          :model-value="toTableRef(getValue(field.name))"
          :ds-ref="model?.dsRef ?? ''"
          :disabled="disabled"
          @update:model-value="value => setValue(field.name, value)"
        />

        <ColumnPickControl
          v-else-if="field.type === 'column-list' && hasTableSource"
          :model-value="toStringList(getValue(field.name))"
          :ds-ref="model?.dsRef ?? ''"
          :table-ref="toTableRef(model?.tableRef)"
          :disabled="disabled"
          @update:model-value="value => setValue(field.name, value)"
        />

        <div v-else-if="field.type === 'column-list'" class="df-column-list">
          <el-select
            :model-value="toStringList(getValue(field.name))"
            multiple
            filterable
            allow-create
            default-first-option
            :disabled="disabled"
            class="df-field-full"
            popper-class="df-column-select-popper"
            :filter-method="query => filterColumnItems(query, field)"
            :placeholder="
              field.placeholder ||
              (hasUpstreamColumns(field) ? '从上游列中选择，或输入列名回车添加' : '输入列名后回车添加')
            "
            @update:model-value="value => setValue(field.name, value)"
          >
            <el-option
              v-for="item in filteredColumnItems(field)"
              :key="item.name"
              :label="item.name"
              :value="item.name"
            >
              <div class="df-column-option__main">
                <span class="df-column-option__name">{{ item.name }}</span>
                <span v-if="columnTypeLabel(item)" class="df-column-option__type">{{ columnTypeLabel(item) }}</span>
                <span v-if="item.primaryKey" class="df-column-option__tag">PK</span>
                <span v-if="item.nullable === false" class="df-column-option__tag">NOT NULL</span>
              </div>
              <div v-if="item.remarks" class="df-column-option__comment">{{ item.remarks }}</div>
            </el-option>
          </el-select>
          <el-button
            v-if="sampleColumns.length"
            text
            type="primary"
            size="small"
            class="df-column-list__import"
            :disabled="disabled"
            @click="importSampleColumns(field.name)"
          >
            从试运行结果导入（{{ sampleColumns.length }} 列）
          </el-button>
        </div>

        <el-select
          v-else-if="field.type === 'var-list'"
          :model-value="toStringList(getValue(field.name))"
          multiple
          filterable
          allow-create
          default-first-option
          clearable
          :disabled="disabled"
          class="df-field-full"
          :placeholder="field.placeholder || '从上下文变量中选择，或输入变量名回车添加'"
          @update:model-value="value => setValue(field.name, value)"
        >
          <el-option-group v-for="group in varGroups" :key="group.label" :label="group.label">
            <el-option v-for="item in group.items" :key="item.name" :label="item.name" :value="item.name" />
          </el-option-group>
        </el-select>

        <component
          :is="customEditor(field.type)"
          v-else-if="customEditor(field.type)"
          :config="field"
          :model-value="getValue(field.name)"
          :all-props="model"
          :disabled="disabled"
          @update:model-value="value => setValue(field.name, value)"
        />

        <JsonValueControl
          v-else-if="field.type === 'json'"
          :model-value="toText(getValue(field.name))"
          :title="`编辑：${field.label}`"
          :tips="field.help || field.note"
          :disabled="disabled"
          @update:model-value="value => setValue(field.name, value)"
        />

        <JavaScriptField
          v-else-if="field.type === 'java-script'"
          :model-value="toText(getValue(field.name))"
          :context-vars="contextVars"
          :input-columns="inputColumnNames"
          :nest-depth="nestDepth"
          :disabled="disabled"
          @update:model-value="value => setValue(field.name, value)"
        />

        <CodeFieldButton
          v-else-if="editorLanguage(field.type)"
          :model-value="toText(getValue(field.name))"
          :language="editorLanguage(field.type)!"
          :title="`编辑：${field.label}`"
          :placeholder="field.placeholder || '点击编辑'"
          :disabled="disabled"
          :completion-provider="field.type === 'sql' ? sqlProviders?.completion : undefined"
          :diagnostics-provider="field.type === 'sql' ? sqlProviders?.diagnostics : undefined"
          @update:model-value="value => setValue(field.name, value)"
        />

        <el-input
          v-else-if="field.type === 'multiline'"
          :model-value="toText(getValue(field.name))"
          type="textarea"
          :autosize="{ minRows: 3, maxRows: 8 }"
          :placeholder="field.placeholder"
          :disabled="disabled"
          @update:model-value="value => setValue(field.name, value)"
        />

        <RichTextField
          v-else-if="field.type === 'richtext'"
          :model-value="toText(getValue(field.name))"
          :title="field.label"
          :disabled="disabled"
          @update:model-value="value => setValue(field.name, value)"
        />

        <el-input
          v-else
          :model-value="toText(getValue(field.name))"
          :placeholder="field.placeholder"
          :disabled="disabled"
          @update:model-value="value => setValue(field.name, value)"
        />

        <div v-if="field.note" class="df-field-note">{{ field.note }}</div>
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { type Component, computed, ref, watch } from "vue";
import { getDataFlowPropertyEditor } from "./extension/register";
import { visiblePropertyFields } from "./types/propertyVisible";
import TablePickControl from "./controls/TablePickControl.vue";
import ColumnPickControl from "./controls/ColumnPickControl.vue";
import CodeFieldButton from "./controls/CodeFieldButton.vue";
import JavaScriptField from "./controls/JavaScriptField.vue";
import JsonValueControl from "./controls/JsonValueControl.vue";
import KvListControl from "./controls/KvListControl.vue";
import JsonTemplateControl from "./controls/JsonTemplateControl.vue";
import FieldMappingControl from "./controls/FieldMappingControl.vue";
import RecordListControl from "./controls/RecordListControl.vue";
import DbColumnMappingControl from "./controls/DbColumnMappingControl.vue";
import TypedValueControl from "./controls/TypedValueControl.vue";
import SetVarAssignmentsControl from "./controls/SetVarAssignmentsControl.vue";
import AssigneeListControl from "./controls/AssigneeListControl.vue";
import ChannelSelectControl from "./controls/ChannelSelectControl.vue";
import SubFlowControl from "./controls/SubFlowControl.vue";
import RichTextField from "./controls/RichTextField.vue";
import { createDataFlowSqlProviders } from "./utils/sqlCompletion";
import { loadTableColumns } from "./utils/upstreamColumns";
import { columnSourceList, columnSourcePorts, columnTypeLabel, resolveColumnCandidateItems } from "./utils/columnSource";
import type { ContextVarItem } from "./utils/contextVars";
import type { DfPropertyIssue } from "./utils/propertyRules";
import type { DfPropertyField } from "./types/meta";

/**
 * 数据流节点属性表单：完全由后端 propertySchema（DfPropertyField[]）驱动，
 * 与后端节点实现同源，新增内置/业务节点无需在前端写 v-if 分支。
 *
 * 控件映射：string→input、number→数字、boolean→开关、select→下拉、
 * ds-ref→数据源下拉、table→元数据选表、column-list→列勾选/标签输入、var-list→上下文变量分组多选、
 * kv-list→键值对行编辑、field-mapping→源字段→输出列名行编辑、json-template→顶层键值图形化（可切正文）、
 * record-list→行编辑（子字段取 itemFields，列候选按 columnSource）、db-column-mapping→双栏列映射弹窗、
 * typed-value→按值类型图形化（字符串/数字/布尔/JSON 对象或数组）、
 * setvar-assignments→赋值项行编辑（变量名+取值方式，支持整行/全部行）、
 * java-script→摘要按钮 + 弹窗（左侧可用参数与上下文变量点击插入，右侧 Monaco 编辑 Java 代码）、
 * richtext→摘要按钮 + 弹窗富文本（仅文字与格式，不启用图片上传）、
 * textarea/sql/json/expr/mapping/condition→摘要按钮 + 大尺寸弹窗内 Monaco 编辑（面板窄，内联编辑体验差）、
 * 业务 x- 控件→createOpenloomApp({ dataFlow: { propertyEditors } }) 注册的组件；
 * 列候选来源：columnSource=input:N 取上游端口列，table:<顶层属性名> 取该属性所选表的元数据列，
 * mapping:<顶层属性名> 取该映射类属性的目标列（target）；逗号分隔多来源时按顺序取首个非空；
 * 候选项携带列元数据（类型/注释/主键/非空），列下拉以两行式展示，过滤匹配列名与注释；
 * 字段可按 visibleWhen 条件显示，note 常驻展示在控件下方。
 */
const props = withDefaults(
  defineProps<{
    /** 属性字段 schema */
    fields: DfPropertyField[];
    /** 节点配置对象（整体更新） */
    model: Record<string, any>;
    /** 数据源候选（ds-ref 字段使用；dbType 供 SQL 补全方言推断） */
    datasources?: Array<{ name: string; label?: string; dbType?: string }>;
    /** 已知上下文变量名（SQL 模板参数提示） */
    templateVars?: string[];
    /** 上下文变量清单（带来源；var-list 字段的候选） */
    contextVars?: ContextVarItem[];
    /** 试运行结果中出现的列名（column-list 一键导入候选） */
    sampleColumns?: string[];
    /** 上游输出列（含元数据）：输入端口 → 列清单（字段 columnSource=input:N 的候选项） */
    inputColumns?: Record<number, DataFlowColumnMeta[]>;
    /** 属性问题清单（字段级已填非法项以行内错误呈现） */
    issues?: DfPropertyIssue[];
    /** 循环容器内部流程嵌套深度（根画布 0；subflow 控件据此限制最多 3 层） */
    nestDepth?: number;
    /** 只读 */
    disabled?: boolean;
  }>(),
  {
    datasources: () => [],
    templateVars: () => [],
    contextVars: () => [],
    sampleColumns: () => [],
    inputColumns: () => ({}),
    issues: () => [],
    nestDepth: 0,
    disabled: false
  }
);

const emit = defineEmits<{
  (e: "update:model", value: Record<string, any>): void;
}>();

const visibleFields = computed(() => visiblePropertyFields(props.fields, props.model ?? {}));

/** 字段行内错误：仅展示已填非法的首条（必填缺失由 label 星号提示，避免未填即刷红） */
const fieldError = (name: string): string => {
  const issue = props.issues.find(item => item.field === name && item.kind === "INVALID");
  return issue?.message ?? "";
};

/** var-list 候选：按来源分组（只取可作顶层变量的项，接口入参定义不参与） */
const varGroups = computed(() => {
  const groups = new Map<string, ContextVarItem[]>();
  for (const item of props.contextVars) {
    if (!item.selectable || !item.name) continue;
    const items = groups.get(item.sourceLabel) ?? [];
    items.push(item);
    groups.set(item.sourceLabel, items);
  }
  return Array.from(groups, ([label, items]) => ({ label, items }));
});

/** 列清单值归一（兼容 JSON 数组文本与数组） */
const toStringList = (value: any): string[] => {
  if (Array.isArray(value)) {
    return value.filter(item => item !== null && item !== undefined).map(item => String(item));
  }
  if (typeof value === "string" && value.trim().startsWith("[")) {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.map(item => String(item)) : [];
    } catch {
      return [];
    }
  }
  if (typeof value === "string" && value.trim()) {
    return value
      .split(",")
      .map(item => item.trim())
      .filter(Boolean);
  }
  return [];
};

/** 选表值归一（兼容 `{catalog,schema,table}` 对象与 JSON 文本） */
const toTableRef = (value: any): { catalog: string | null; schema: string | null; table: string } | null => {
  let parsed = value;
  if (typeof value === "string") {
    if (!value.trim()) return null;
    try {
      parsed = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== "object" || !parsed.table) {
    return null;
  }
  return {
    catalog: parsed.catalog ?? null,
    schema: parsed.schema ?? null,
    table: String(parsed.table)
  };
};

/** 当前节点是否已选表（决定 column-list 走元数据勾选还是标签输入） */
const hasTableSource = computed(() => !!toTableRef(props.model?.tableRef)?.table);

/** 声明是否含某输入端口的上游列候选（决定 column-list 占位提示） */
const hasUpstreamColumns = (field: DfPropertyField): boolean =>
  columnSourcePorts(field.columnSource).some(port => (props.inputColumns?.[port]?.length ?? 0) > 0);

/** 所选表的候选缓存键（数据源 + 表定位；空表示未选表） */
const tableRefKey = (value: any): string => {
  const ref = toTableRef(value);
  return ref ? [toText(props.model?.dsRef), ref.catalog ?? "", ref.schema ?? "", ref.table].join("|") : "";
};

/** table:<属性名> 形态的列候选缓存（键为 tableRefKey） */
const tableColumnCache = ref<Record<string, DataFlowColumnMeta[]>>({});
const loadingTableKeys = new Set<string>();

/** 收集字段与行内子字段声明的 table:<属性名> 列来源 */
const collectTableSourceAttrs = (fields: DfPropertyField[]): string[] => {
  const attrs = new Set<string>();
  const visit = (list: DfPropertyField[]) => {
    for (const field of list) {
      for (const source of columnSourceList(field.columnSource)) {
        if (source.kind === "table") attrs.add(source.attr);
      }
      if (field.itemFields?.length) visit(field.itemFields);
    }
  };
  visit(fields);
  return [...attrs];
};

/** 按 table:<属性名> 异步加载所选表的元数据列（复用上游列工具会话缓存，失败不缓存） */
const loadTableColumnCandidates = async () => {
  for (const attr of collectTableSourceAttrs(props.fields)) {
    const value = props.model?.[attr];
    const key = tableRefKey(value);
    if (!key || tableColumnCache.value[key]?.length || loadingTableKeys.has(key)) continue;
    const ref = toTableRef(value);
    if (!ref) continue;
    loadingTableKeys.add(key);
    const columns = await loadTableColumns(toText(props.model?.dsRef), ref);
    loadingTableKeys.delete(key);
    if (!columns.length || tableRefKey(props.model?.[attr]) !== key) continue;
    tableColumnCache.value = { ...tableColumnCache.value, [key]: columns };
  }
};

/** 相关表值变化时重新加载候选（签名含数据源与表定位，避免逐次输入重复请求） */
const tableSourceSignature = computed(() =>
  collectTableSourceAttrs(props.fields)
    .map(attr => `${attr}=${tableRefKey(props.model?.[attr])}`)
    .join(";")
);

/** 列候选（含元数据）：按 columnSource 声明顺序取首个非空来源，全空时含 input 来源回退试运行样例 */
const columnCandidateItems = (field: DfPropertyField): DataFlowColumnMeta[] =>
  resolveColumnCandidateItems(field, {
    inputColumns: props.inputColumns,
    tableColumns: attr => tableColumnCache.value[tableRefKey(props.model?.[attr])] ?? [],
    properties: props.model,
    sampleColumns: props.sampleColumns
  });

/** 列候选名（供只认列名的控件使用） */
const columnCandidates = (field: DfPropertyField): string[] =>
  columnCandidateItems(field).map(column => column.name);

/** 端口 0 的上游列名（无上游列时回退试运行样例；变量赋值/脚本字段的候选） */
const inputColumnNames = computed<string[]>(() => {
  const columns = props.inputColumns?.[0] ?? [];
  return columns.length ? columns.map(column => column.name) : props.sampleColumns;
});

/** 列下拉查询词（按字段记录，支持列名与注释模糊匹配） */
const columnQuery = ref<Record<string, string>>({});

/** 过滤后的候选列（下拉选项渲染与过滤共用） */
const filteredColumnItems = (field: DfPropertyField): DataFlowColumnMeta[] => {
  const items = columnCandidateItems(field);
  const query = (columnQuery.value[field.name] ?? "").trim().toLowerCase();
  if (!query) return items;
  return items.filter(
    item => item.name.toLowerCase().includes(query) || (item.remarks ?? "").toLowerCase().includes(query)
  );
};

/** 列下拉过滤回调（el-select filter-method） */
const filterColumnItems = (query: string, field: DfPropertyField) => {
  columnQuery.value = { ...columnQuery.value, [field.name]: query };
};

/** SQL 字段的表/列补全与诊断（数据源随节点配置实时读取） */
const sqlProviders = createDataFlowSqlProviders({
  dsNameGetter: () => props.model?.dsRef || undefined,
  dbTypeGetter: () => props.datasources.find(ds => ds.name === props.model?.dsRef)?.dbType,
  varsGetter: () => props.templateVars ?? []
});

/** Monaco 语言映射：未命中的文本类字段用 plaintext */
const MONACO_LANGUAGES: Record<string, string> = {
  textarea: "plaintext",
  sql: "sql",
  json: "json",
  expr: "plaintext",
  condition: "json",
  mapping: "json"
};

const editorLanguage = (type: string): string | undefined => MONACO_LANGUAGES[type];

/** 业务自定义控件（x- 前缀），未注册返回 undefined 走文本兜底 */
const customEditor = (type: string): Component | undefined => getDataFlowPropertyEditor(type);

const getValue = (name: string) => props.model?.[name];

const setValue = (name: string, value: any) => {
  emit("update:model", { ...(props.model ?? {}), [name]: value });
};

const toText = (value: any): string => {
  if (value === undefined || value === null) return "";
  return typeof value === "string" ? value : JSON.stringify(value, null, 2);
};

// 放在 toText 定义之后：immediate 求值链会用到 toText，提前触发会命中 TDZ
watch(tableSourceSignature, () => void loadTableColumnCandidates(), { immediate: true });

const toNumber = (value: any) => {
  const num = Number(value);
  return Number.isFinite(num) ? num : undefined;
};

const toBoolean = (value: any) => value === true || value === "true";

/** 用试运行样例列填充 column-list 字段 */
const importSampleColumns = (name: string) => {
  const merged = Array.from(new Set([...toStringList(getValue(name)), ...props.sampleColumns]));
  setValue(name, merged);
};
</script>

<style scoped lang="scss">
.df-property-form {
  padding: 12px;

  :deep(.el-form-item) {
    margin-bottom: 16px;
  }

  :deep(.el-form-item__label) {
    padding-bottom: 4px;
  }

  :deep(.el-checkbox) {
    margin-right: 0;
  }
}

.df-field-full {
  width: 100%;
}

.df-field-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.df-field-help-icon {
  color: var(--el-text-color-secondary);
  cursor: help;
}

.df-field-note {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.df-column-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  min-width: 0;
}

.df-column-list__import {
  align-self: flex-start;
  padding: 0;
  font-size: 12px;
}

.df-property-empty {
  padding: 24px 0;
  color: var(--el-text-color-secondary);
  text-align: center;
}
</style>

<style lang="scss">
/* 帮助说明 tooltip：长文案必须换行（全局注入，勿放 scoped） */
@use "./styles/columnSelect.scss";

.df-field-help {
  max-width: 320px;
  white-space: normal;
  line-height: 1.5;
}
</style>
