<template>
  <div class="param-editor">
    <el-alert type="info" show-icon :closable="false" style="margin-bottom: 8px">
      入参定义随草稿与版本快照保存，同时用于 HTTP 调试面板预填与 MCP 工具参数定义；
      <el-tag size="small">Query</el-tag> 参数按名称进入 URL 参数、<el-tag size="small">Body</el-tag> 参数进入请求体、
      <el-tag size="small">Header</el-tag> 参数进入请求头（名称只能包含字母、数字与中划线）。
      对象/数组类型的默认值与示例需填写 JSON。
    </el-alert>
    <div class="param-bar">
      <span class="param-count">共 {{ rows.length }} 个入参</span>
      <el-button icon="Plus" type="primary" plain @click="addRow()">添加入参</el-button>
    </div>
    <el-table
      ref="tableRef"
      :data="rows"
      border
      class="param-table"
      empty-text="暂未定义入参"
      size="small"
      style="width: 100%"
    >
      <el-table-column align="center" width="44">
        <template #header>
          <el-icon><Rank /></el-icon>
        </template>
        <template #default>
          <el-icon class="drag-handle"><Rank /></el-icon>
        </template>
      </el-table-column>
      <el-table-column label="名称" min-width="150">
        <template #default="scope">
          <el-input v-model="scope.row.name" placeholder="参数名" />
        </template>
      </el-table-column>
      <el-table-column label="类型" width="110">
        <template #default="scope">
          <el-select :model-value="paramType(scope.row as DyApiParam)" @change="value => onTypeChange(scope.row as DyApiParam, value)">
            <el-option v-for="item in DY_API_PARAM_TYPE_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="位置" width="105">
        <template #default="scope">
          <el-select v-model="scope.row.location" placeholder="Query">
            <el-option v-for="item in DY_API_PARAM_LOCATION_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column align="center" label="必填" width="64">
        <template #default="scope">
          <el-switch v-model="scope.row.required" size="small" />
        </template>
      </el-table-column>
      <el-table-column label="说明" min-width="170">
        <template #default="scope">
          <el-input v-model="scope.row.description" placeholder="参数说明（供 MCP 工具展示）" />
        </template>
      </el-table-column>
      <el-table-column label="默认值" min-width="150">
        <template #default="scope">
          <el-select
            v-if="paramType(scope.row as DyApiParam) === 'BOOLEAN'"
            :model-value="boolValue(scope.row as DyApiParam, 'defaultValue')"
            clearable
            placeholder="默认值"
            @change="value => onBoolChange(scope.row as DyApiParam, 'defaultValue', value)"
          >
            <el-option label="true" :value="true" />
            <el-option label="false" :value="false" />
          </el-select>
          <el-input
            v-else
            :model-value="valueToText(scope.row.defaultValue)"
            :placeholder="isComplex(scope.row as DyApiParam) ? 'JSON 值' : '默认值'"
            @change="value => onValueChange(scope.row as DyApiParam, 'defaultValue', String(value))"
          />
        </template>
      </el-table-column>
      <el-table-column label="示例值" min-width="150">
        <template #default="scope">
          <el-select
            v-if="paramType(scope.row as DyApiParam) === 'BOOLEAN'"
            :model-value="boolValue(scope.row as DyApiParam, 'example')"
            clearable
            placeholder="示例值"
            @change="value => onBoolChange(scope.row as DyApiParam, 'example', value)"
          >
            <el-option label="true" :value="true" />
            <el-option label="false" :value="false" />
          </el-select>
          <el-input
            v-else
            :model-value="valueToText(scope.row.example)"
            :placeholder="isComplex(scope.row as DyApiParam) ? 'JSON 值（调试预填）' : '示例值（调试预填）'"
            @change="value => onValueChange(scope.row as DyApiParam, 'example', String(value))"
          />
        </template>
      </el-table-column>
      <el-table-column label="可选值" min-width="160">
        <template #default="scope">
          <el-input
            v-if="!isComplex(scope.row as DyApiParam)"
            :model-value="enumsToText(scope.row as DyApiParam)"
            placeholder="多个值用英文逗号分隔"
            @change="value => onEnumsChange(scope.row as DyApiParam, String(value))"
          />
          <span v-else class="cell-placeholder">对象/数组不适用</span>
        </template>
      </el-table-column>
      <el-table-column label="子结构 schema" min-width="180">
        <template #default="scope">
          <el-input
            v-if="isComplex(scope.row as DyApiParam)"
            v-model="scope.row.schema"
            placeholder='如 {"type":"object","properties":{}}'
          />
          <span v-else class="cell-placeholder">仅对象/数组可配</span>
        </template>
      </el-table-column>
      <el-table-column align="right" width="60">
        <template #default="scope">
          <el-button circle icon="Delete" size="small" type="danger" @click="removeRow(scope.$index)" />
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>
<script lang="ts" setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { TableInstance } from "element-plus";
import { Rank } from "@element-plus/icons-vue";
import Sortable from "sortablejs";
import { DY_API_PARAM_LOCATION_OPTIONS, DY_API_PARAM_TYPE_LABEL, DY_API_PARAM_TYPE_OPTIONS } from "../utils/options";

const rows = defineModel<DyApiParam[]>({ default: () => [] });

const tableRef = ref<TableInstance>();
let sortable: Sortable | null = null;

/** 入参类型（空按字符串处理） */
const paramType = (row: DyApiParam): DyApiParamType => row.type ?? "STRING";

/** 是否对象/数组类型（默认值/示例为 JSON，可选值不适用） */
const isComplex = (row: DyApiParam) => paramType(row) === "OBJECT" || paramType(row) === "ARRAY";

/** 值转输入框文本（对象/数组序列化为 JSON） */
const valueToText = (value: unknown): string => {
  if (value === undefined || value === null) {
    return "";
  }
  return typeof value === "object" ? JSON.stringify(value) : String(value);
};

/** 布尔值选择框的当前值（非布尔一律按未设置呈现） */
const boolValue = (row: DyApiParam, field: "defaultValue" | "example") => {
  const value = row[field];
  return typeof value === "boolean" ? value : undefined;
};

/** 标量文本按类型转换（数字转数值、布尔转布尔、其余保留字符串） */
const parseScalar = (type: DyApiParamType, text: string): unknown => {
  const trimmed = text.trim();
  if (type === "INTEGER" || type === "NUMBER") {
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : trimmed;
  }
  if (type === "BOOLEAN") {
    const lower = trimmed.toLowerCase();
    return lower === "true" || lower === "false" ? lower === "true" : trimmed;
  }
  return text;
};

/** 默认值/示例失焦提交（对象/数组解析 JSON，解析失败保留原文由校验拦截） */
const onValueChange = (row: DyApiParam, field: "defaultValue" | "example", text: string) => {
  const type = paramType(row);
  if (isComplex(row)) {
    const trimmed = text.trim();
    if (!trimmed) {
      row[field] = undefined;
      return;
    }
    try {
      row[field] = JSON.parse(trimmed);
    } catch (_) {
      row[field] = trimmed;
    }
    return;
  }
  row[field] = text === "" ? undefined : parseScalar(type, text);
};

/** 布尔默认值/示例选择 */
const onBoolChange = (row: DyApiParam, field: "defaultValue" | "example", value: unknown) => {
  row[field] = typeof value === "boolean" ? value : undefined;
};

/** 可选值清单转文本（英文逗号分隔） */
const enumsToText = (row: DyApiParam): string =>
  (row.enums || []).map(item => (item !== null && typeof item === "object" ? JSON.stringify(item) : String(item))).join(", ");

/** 可选值清单失焦提交（空串清空；按标量类型转换，无法转换的保留原文由校验拦截） */
const onEnumsChange = (row: DyApiParam, text: string) => {
  const type = paramType(row);
  const items = text
    .split(",")
    .map(item => item.trim())
    .filter(Boolean)
    .map(item => {
      if (type === "BOOLEAN") {
        const lower = item.toLowerCase();
        return lower === "true" || lower === "false" ? lower === "true" : item;
      }
      return parseScalar(type, item);
    });
  row.enums = items.length > 0 ? items : undefined;
};

/** 类型切换：清理与新类型冲突的字段（可选值与子结构互斥；默认值/示例随类型重置） */
const onTypeChange = (row: DyApiParam, value: unknown) => {
  row.type = value as DyApiParamType;
  row.defaultValue = undefined;
  row.example = undefined;
  if (isComplex(row)) {
    row.enums = undefined;
  } else {
    row.schema = undefined;
  }
};

const addRow = () => {
  rows.value = [...rows.value, { name: "", type: "STRING", location: "QUERY", required: false }];
};

const removeRow = (index: number) => {
  const next = [...rows.value];
  next.splice(index, 1);
  rows.value = next;
};

/** 判断值是否与声明类型匹配（宽松口径，与后端保存校验一致） */
const matchesType = (value: unknown, type: DyApiParamType): boolean => {
  switch (type) {
    case "STRING":
      return typeof value === "string";
    case "INTEGER":
      return (typeof value === "number" && Number.isInteger(value)) || (typeof value === "string" && /^-?\d+$/.test(value));
    case "NUMBER":
      return (typeof value === "number" && Number.isFinite(value)) || (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value));
    case "BOOLEAN":
      return typeof value === "boolean" || (typeof value === "string" && /^(true|false)$/i.test(value));
    case "OBJECT":
      return !!value && typeof value === "object" && !Array.isArray(value);
    case "ARRAY":
      return Array.isArray(value);
  }
};

/** 是否合法 JSON 对象（子结构 schema 要求对象原文） */
const isJsonObject = (text: string): boolean => {
  try {
    const value = JSON.parse(text);
    return !!value && typeof value === "object" && !Array.isArray(value);
  } catch (_) {
    return false;
  }
};

/**
 * 校验入参定义（保存前由使用方调用；与后端保存校验同口径）
 * @returns 首个错误消息；全部合法返回 null
 */
const validate = (): string | null => {
  const names = new Set<string>();
  for (const row of rows.value) {
    const name = String(row?.name ?? "").trim();
    if (!name) {
      return "入参名称不能为空";
    }
    if (names.has(name)) {
      return `入参名称[${name}]重复`;
    }
    names.add(name);
    const type = paramType(row);
    if ((row.location ?? "QUERY") === "HEADER" && !/^[A-Za-z0-9-]+$/.test(name)) {
      return `入参[${name}]为请求头参数，名称只能包含字母、数字与中划线`;
    }
    if (row.enums && row.enums.length > 0) {
      if (isComplex(row)) {
        return `入参[${name}]为对象/数组类型，不支持配置可选值清单`;
      }
      if (!row.enums.every(item => matchesType(item, type))) {
        return `入参[${name}]可选值中存在与类型[${DY_API_PARAM_TYPE_LABEL[type]}]不匹配的项`;
      }
    }
    if (row.defaultValue !== undefined && row.defaultValue !== null && !matchesType(row.defaultValue, type)) {
      return `入参[${name}]默认值与类型[${DY_API_PARAM_TYPE_LABEL[type]}]不匹配`;
    }
    if (row.example !== undefined && row.example !== null && !matchesType(row.example, type)) {
      return `入参[${name}]示例值与类型[${DY_API_PARAM_TYPE_LABEL[type]}]不匹配`;
    }
    if (row.schema) {
      if (!isComplex(row)) {
        return `入参[${name}]只有对象/数组类型才允许配置子结构schema`;
      }
      if (!isJsonObject(row.schema)) {
        return `入参[${name}]子结构schema不是合法的JSON对象`;
      }
    }
  }
  return null;
};

/** 初始化行拖拽排序（表格行由 Sortable 视觉移动后同步数据顺序） */
const initSortable = () => {
  if (sortable) {
    return;
  }
  const root = tableRef.value?.$el as HTMLElement | undefined;
  const tbody = root?.querySelector(".el-table__body-wrapper tbody");
  if (!tbody) {
    return;
  }
  sortable = Sortable.create(tbody as HTMLElement, {
    handle: ".drag-handle",
    animation: 150,
    onEnd: ({ oldIndex, newIndex }) => {
      if (oldIndex === undefined || newIndex === undefined || oldIndex === newIndex) {
        return;
      }
      const next = [...rows.value];
      const [moved] = next.splice(oldIndex, 1);
      next.splice(newIndex, 0, moved);
      rows.value = next;
    }
  });
};

watch(
  () => rows.value.length,
  length => {
    if (length > 0) {
      nextTick(initSortable);
    }
  }
);

onMounted(() => {
  nextTick(initSortable);
});

onBeforeUnmount(() => {
  sortable?.destroy();
  sortable = null;
});

defineExpose({ validate });
</script>
<style lang="scss" scoped>
.param-editor {
  width: 100%;
}

.param-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;

  .param-count {
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }
}

.param-table {
  :deep(.el-table__header th) {
    height: 36px;
    padding: 0;
    font-size: 13px;
  }

  :deep(.el-table__header th .cell) {
    padding: 0 8px;
  }

  :deep(.el-table__body td) {
    padding: 6px 0;
  }

  :deep(.el-table__body td .cell) {
    padding: 0 8px;
  }

  // 全局把空态块设为绝对定位，无固定高度时会被 overflow 裁掉
  :deep(.el-table__empty-block) {
    position: static;
  }
}

.drag-handle {
  color: var(--el-text-color-placeholder);
  cursor: grab;

  &:active {
    cursor: grabbing;
  }
}

.cell-placeholder {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}
</style>