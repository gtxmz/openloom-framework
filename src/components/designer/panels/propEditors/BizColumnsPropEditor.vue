<template>
  <div class="column-config-editor">
    <!-- biz-columns 业务列表列配置编辑器（字段选择 + 标题 + 列宽 + 展示组件 + 渲染函数） -->
    <div v-for="(col, index) in modelValue || []" :key="index" class="column-config-item">
      <div class="column-config-fields">
        <el-select
          :model-value="col.field || ''"
          placeholder="选择字段"
          filterable
          size="small"
          @update:model-value="updateBizColumnField(config.name, index, $event)"
        >
          <el-option-group label="内置字段">
            <el-option
              v-for="item in BIZ_BUILTIN_FIELDS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-option-group>
          <el-option-group v-if="selectableColumnFields.length || readTimeLegacyLabel(col.field)" label="模型字段">
            <el-option
              v-for="f in selectableColumnFields"
              :key="f.fieldKey"
              :label="f.name"
              :value="f.fieldKey"
            />
            <!-- 旧视图已配置的读时计算字段：保留回显但禁止再选（不静默丢失） -->
            <el-option
              v-if="readTimeLegacyLabel(col.field)"
              :key="`legacy-${col.field}`"
              :label="readTimeLegacyLabel(col.field)"
              :value="col.field"
              disabled
            />
          </el-option-group>
          <el-option-group v-if="bizRefAttrFields.length" label="引用属性">
            <el-option
              v-for="f in bizRefAttrFields"
              :key="f.fieldKey"
              :label="f.name"
              :value="f.fieldKey"
            />
          </el-option-group>
        </el-select>
        <el-input
          v-if="!config.fieldOnly"
          :model-value="col.label"
          placeholder="标题（留空用字段名）"
          size="small"
          @update:model-value="updateColumnItem(config.name, index, 'label', $event)"
        />
        <el-input
          v-if="!config.fieldOnly"
          :model-value="col.width"
          placeholder="列宽（留空自适应）"
          size="small"
          @update:model-value="updateColumnItem(config.name, index, 'width', $event)"
        />
        <div v-if="!config.fieldOnly" class="column-config-render-row">
          <el-select
            :model-value="col.cell?.type || ''"
            placeholder="展示组件（可选）"
            filterable
            size="small"
            @update:model-value="onCellTypeChange(index, $event)"
          >
            <el-option label="无（按字段默认展示）" value="" />
            <el-option-group v-for="group in cellComponentGroups" :key="group.name" :label="group.name">
              <el-option v-for="item in group.items" :key="item.type" :label="item.label" :value="item.type" />
            </el-option-group>
          </el-select>
          <el-button size="small" @click="openBizColumnRenderDialog(config.name, index)">
            <el-icon><Edit /></el-icon>
            {{ col.render ? "渲染函数（已配置）" : "渲染函数" }}
          </el-button>
        </div>
        <el-alert
          v-if="!config.fieldOnly && col.render && col.cell?.type"
          type="warning"
          :closable="false"
          class="column-render-shadow-tip"
          title="已配置渲染函数，展示组件不生效"
        />
        <CellComponentPropsEditor
          v-if="!config.fieldOnly && col.cell?.type"
          :schema="col.cell"
          @update:schema="onCellSchemaChange(index, $event)"
        />
      </div>
      <div class="column-config-actions">
        <el-button
          :icon="Top"
          circle
          size="small"
          :disabled="index === 0"
          @click="moveColumnItem(config.name, index, -1)"
        />
        <el-button
          :icon="Bottom"
          circle
          size="small"
          :disabled="index === (modelValue || []).length - 1"
          @click="moveColumnItem(config.name, index, 1)"
        />
        <el-button :icon="Delete" circle size="small" type="danger" @click="removeColumnItem(config.name, index)" />
      </div>
    </div>
    <el-button size="small" @click="addBizColumnItem(config.name)">{{ config.addLabel || "+ 添加列" }}</el-button>

    <!-- 业务列表列渲染函数代码编辑对话框 -->
    <CodePropEditor
      v-model:visible="bizColumnRenderDialogVisible"
      :initial-code="bizColumnRenderDialogCode"
      title="列渲染函数"
      signature="(h, row, resolveComponent, renderSchema)"
      :params="bizColumnRenderDialogParams"
      :insert-snippets="bizColumnRenderInsertSnippets"
      :examples="bizColumnRenderExamples"
      return-desc="返回 VNode；不返回时回退显示列字段原始值"
      :enable-api-completion="false"
      @confirm="onBizColumnRenderDialogConfirm"
    />
  </div>
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "biz-columns" 分支（模板 L504-586 + 渲染对话框 L1083-1094、脚本 L1793-1810 / L1895-1924）
// 控件实例与单个 config 绑定：列表统一从 modelValue 读取（等价原 componentProps[config.name]，name 参数保留原调用形态），
// 列配置写值由原 onPropChange 收口改为 emit("update:modelValue") 由 AttributePanel 收口；
// 字段元数据（原共享 watch L1566-1586 与默认值填充）迁至 useBizTableFields，渲染函数对话框状态为本控件私有；
// 列展示组件（cell）与渲染函数（render）并存：render 优先，cell 为可选通道，属性区内联编辑
import { computed, ref } from "vue";
import { Edit, Delete, Top, Bottom } from "@element-plus/icons-vue";
import CodePropEditor from "../CodePropEditor.vue";
import CellComponentPropsEditor from "./CellComponentPropsEditor.vue";
import { useDesigner } from "../../hooks/useDesigner";
import { componentRegistry } from "../../components";
import { COLUMN_BLOCKED_TYPES } from "../../components/dragRules";
import { useBizTableFields, BIZ_BUILTIN_FIELDS } from "./useBizTableFields";
import {
  updateColumnItem as updateColumnItemOp,
  moveColumnItem as moveColumnItemOp,
  removeColumnItem as removeColumnItemOp
} from "./utils/listItemOps";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "BizColumnsPropEditor" });

const props = defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

// 设计器上下文（渲染函数确认时读取选中组件）
const designerStore = useDesigner();

// 字段元数据（共享 watch + 默认值填充 + bizFieldLabel，见 useBizTableFields）
// selectableColumnFields 已剔除读时计算字段；readTimeFieldKeys 用于旧配置回显（禁用项 + 原因后缀）
const { bizRefAttrFields, bizColumnModelFields, selectableColumnFields, readTimeFieldKeys, bizFieldLabel } = useBizTableFields({
  fillDefaults: true
});

/** 旧配置命中的读时计算字段展示名（非 C3 字段返回空串，模板据此决定是否追加禁用项） */
function readTimeLegacyLabel(fieldKey?: string): string {
  if (!fieldKey || !readTimeFieldKeys.value.has(fieldKey)) return "";
  const field = bizColumnModelFields.value.find(f => f.fieldKey === fieldKey);
  return `${field?.name ?? fieldKey}（读时计算，不可用于筛选/排序/导出）`;
}

// ---- biz-columns 业务列表列配置编辑器辅助方法 ----
function addBizColumnItem(propName: string) {
  const list = [...(props.modelValue || [])];
  // fieldOnly（如导出列）：只需字段键，不生成标题/列宽/渲染函数
  list.push(props.config.fieldOnly ? { field: "" } : { label: "", field: "", width: "", render: "" });
  emit("update:modelValue", list);
}

/** 更新列字段：选中字段后自动回填标题（未手填时），便于快速配置 */
function updateBizColumnField(propName: string, index: number | string, fieldValue: string) {
  const idx = Number(index);
  const list = (props.modelValue || []).map((col: any, i: number) => {
    if (i !== idx) return col;
    const next = { ...col, field: fieldValue };
    if (!next.label && !props.config.fieldOnly) next.label = bizFieldLabel(fieldValue);
    return next;
  });
  emit("update:modelValue", list);
}

// 通用列表操作（updateColumnItem / moveColumnItem / removeColumnItem）收敛到 utils listItemOps 纯函数，与原面板实现一致
function updateColumnItem(propName: string, index: number | string, field: string, value: string) {
  const idx = Number(index);
  // 列宽只允许输入数字（过滤逻辑在 utils listItemOps.updateColumnItem 内，与原实现一致）
  emit("update:modelValue", updateColumnItemOp(props.modelValue || [], idx, { [field]: value }));
}

function moveColumnItem(propName: string, index: number | string, direction: number) {
  const list = props.modelValue || [];
  const idx = Number(index);
  const targetIndex = idx + direction;
  if (targetIndex < 0 || targetIndex >= list.length) return;
  emit("update:modelValue", moveColumnItemOp(list, idx, direction));
}

function removeColumnItem(propName: string, index: number | string) {
  emit("update:modelValue", removeColumnItemOp(props.modelValue || [], Number(index)));
}

// ---- 列展示组件（cell）：候选清单 + 选择/属性写回 ----
/** 数据类组件：单元格内嵌套会重复请求或无限递归，不作为列展示组件候选 */
const CELL_EXCLUDED_TYPES = new Set(["bizTable", "proTable", "queryForm"]);

/** 列展示组件候选：排除结构类、容器类、辅助组件与业务数据组件，按分组展示 */
const cellComponentGroups = computed(() => {
  const groups = new Map<string, Array<{ type: string; label: string }>>();
  componentRegistry
    .getByPlatform("pc")
    .filter(
      item =>
        !COLUMN_BLOCKED_TYPES.has(item.type) &&
        !item.isContainer &&
        !item.helperOnly &&
        item.groupName !== "业务组件" &&
        !CELL_EXCLUDED_TYPES.has(item.type)
    )
    .forEach(item => {
      const items = groups.get(item.groupName) ?? [];
      items.push({ type: item.type, label: item.label });
      groups.set(item.groupName, items);
    });
  return Array.from(groups, ([name, items]) => ({ name, items }));
});

/** JSON 安全深拷贝：函数/undefined/组件对象等不可序列化值被丢弃，避免默认 props 脏数据 */
function jsonSafeClone<T>(value: T): T | undefined {
  if (value == null) return value;
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return undefined;
  }
}

/** 选中展示组件：以注册项 defaultSchema.props 为模板生成 cell（不写 field，运行时回退列字段） */
function onCellTypeChange(index: number | string, type: string) {
  const idx = Number(index);
  const list = [...(props.modelValue || [])];
  const col = list[idx];
  if (!col) return;
  if (!type) {
    const next = { ...col };
    delete next.cell;
    list[idx] = next;
  } else {
    const config = componentRegistry.get(type, "pc");
    list[idx] = { ...col, cell: { type, props: jsonSafeClone(config?.defaultSchema?.props ?? {}) ?? {} } };
  }
  emit("update:modelValue", list);
}

/** 列组件属性变更：整体替换该列的 cell */
function onCellSchemaChange(index: number | string, cell: BizColumnCellSchema) {
  const idx = Number(index);
  emit(
    "update:modelValue",
    (props.modelValue || []).map((col: any, i: number) => (i === idx ? { ...col, cell } : col))
  );
}

// ---- biz-columns 渲染函数代码编辑对话框状态 ----
const bizColumnRenderDialogVisible = ref(false);
const bizColumnRenderDialogCode = ref("");
const bizColumnRenderDialogPropName = ref("");
const bizColumnRenderDialogIndex = ref(0);
const bizColumnRenderDialogParams = [
  {
    name: "h",
    type: "Function",
    description: "创建 VNode：h(标签或组件, 属性, 子节点)，可手写任意展示结构，如 h('span', { style: 'color:#e6a23c' }, row.bill_no)"
  },
  {
    name: "row",
    type: "Object",
    description: "当前行完整数据对象，可读取所有列字段与行数据，如 row.bill_no / row.amount / row.status"
  },
  {
    name: "resolveComponent",
    type: "Function",
    description:
      "按名称解析全局注册组件（Element Plus、EP 图标、框架通用组件），如 h(resolveComponent('el-tag'), { type: 'success' }, row.status)"
  },
  {
    name: "renderSchema",
    type: "Function",
    description:
      "渲染设计器组件：renderSchema(schema, options?)。schema 支持 type/id/field/props/events/children；默认注入当前行（有 field 取 row[field]，无 field 注入整行），options.modelValue 可覆盖；id 不填自动生成。标签/按钮等展示类组件内容由 props 决定；单元格内组件改值不写回业务数据"
  }
];

// 列渲染函数左侧完整示例：覆盖四个参数的基础与复杂用法（插入组件清单在上方，此处说明怎么组合）
const bizColumnRenderExamples = [
  {
    title: "h + row：读取行数据自定义展示",
    code: `// h + row：组合多个字段并做条件样式
const amount = Number(row.amount || 0)
const color = amount >= 10000 ? "#f56c6c" : "#67c23a"
return h("span", { style: "color: " + color + "; font-weight: 600" }, row.bill_no + " / " + amount)`
  },
  {
    title: "resolveComponent：使用全局注册组件",
    code: `// 解析 Element Plus 组件、EP 图标、框架通用组件
const ElTag = resolveComponent("el-tag")
const ElIcon = resolveComponent("el-icon")
const EditIcon = resolveComponent("Edit")
return h(ElTag, { type: "success", size: "small" }, () => [
  h(ElIcon, null, () => h(EditIcon)),
  row.status
])`
  },
  {
    title: "renderSchema：基础用法（标签 + 按行判断）",
    code: `// type 取自设计器组件（组件面板悬停可复制 type）
return renderSchema({
  type: "tag",
  props: {
    text: row.status,
    type: row.status === "启用" ? "success" : "danger"
  }
})`
  },
  {
    title: "renderSchema：自动注入当前字段值",
    code: `// schema.field 存在时自动注入 row[field]；无 field 时注入整行 row
return renderSchema({
  type: "input",
  field: "remark",
  props: { readonly: true }
})`
  },
  {
    title: "renderSchema：显式指定注入值",
    code: `// 第二个参数 options.modelValue 覆盖默认注入值
return renderSchema(
  { type: "input", props: { readonly: true } },
  { modelValue: row.amount }
)`
  },
  {
    title: "renderSchema：按钮 + 事件（上下文变量完整）",
    code: `// id 不填会自动生成稳定 id
// 事件代码可用：api / formData / componentId / containerComponentId / rows / row / rowIndex / field
return renderSchema({
  id: "rowHandleBtn",
  type: "button",
  props: { text: "处理", type: "primary", link: true },
  events: {
    click: {
      type: "function",
      params: {
        code: [
          "const ok = await api.dialog.confirm('确认处理：' + row.bill_no)",
          "if (ok) {",
          "  api.message.success('已处理第 ' + (rowIndex + 1) + ' 行')",
          "  api.callMethod(containerComponentId, 'refresh')",
          "}"
        ].join("\\n")
      }
    }
  }
})`
  },
  {
    title: "renderSchema：容器 children 嵌套多个组件",
    code: `// 容器类组件（space / row / col / card 等）用 children 嵌套子组件
return renderSchema({
  type: "space",
  props: { size: 8 },
  children: [
    { type: "tag", props: { text: row.status } },
    { type: "button", props: { text: "查看", type: "primary", link: true } }
  ]
})`
  },
  {
    title: "renderSchema：自定义组件（x-*）",
    code: `// 自定义组件与内置组件用法完全一致（type 以 x- 开头）
return renderSchema({
  type: "x-demoRate",
  field: "score",
  props: { max: 5, showText: true }
})`
  },
  {
    title: "条件分支与回退",
    code: `// 可按行状态返回不同内容；不返回时回退显示列字段原始值
if (row.status === "启用") {
  return renderSchema({ type: "tag", props: { text: "启用", type: "success" } })
}
return h("span", { style: "color: #909399" }, "停用")`
  }
];

// 列渲染可插入的设计器组件清单（来自注册表，含自定义组件，仅 PC 平台）
const bizColumnRenderInsertSnippets = computed(() =>
  componentRegistry.getByPlatform("pc").map(item => ({
    group: item.groupName,
    label: `${item.label}（${item.type}）`,
    snippet: `renderSchema({ type: "${item.type}", props: {} })`
  }))
);

function openBizColumnRenderDialog(propName: string, index: number | string) {
  const idx = Number(index);
  const col = (props.modelValue || [])[idx];
  bizColumnRenderDialogPropName.value = propName;
  bizColumnRenderDialogIndex.value = idx;
  bizColumnRenderDialogCode.value = col?.render || "";
  bizColumnRenderDialogVisible.value = true;
}

function onBizColumnRenderDialogConfirm(code: string) {
  if (!designerStore.selectedComponent) return;
  const propName = bizColumnRenderDialogPropName.value;
  const idx = bizColumnRenderDialogIndex.value;
  const list = [...(props.modelValue || [])];
  if (list[idx]) {
    list[idx] = { ...list[idx], render: code || "" };
    emit("update:modelValue", list);
  }
}
</script>

<style scoped lang="scss">
.column-config-editor {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;

  .column-config-item {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
    border: 1px solid #ebeef5;
    border-radius: 4px;
    background: #fafafa;

    .column-config-fields {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 4px;

      .column-config-render-row {
        display: flex;
        align-items: center;
        gap: 6px;

        .el-select {
          flex: 1;
          min-width: 0;
        }

        .el-button {
          flex-shrink: 0;
        }
      }

      .column-render-shadow-tip {
        padding: 4px 8px;
      }

      .search-config-row {
        display: flex;
        gap: 4px;

        > .el-select,
        > .el-input {
          flex: 1;
          min-width: 0;
        }
      }
    }

    .column-config-actions {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      flex-shrink: 0;

      .el-button {
        width: 28px;
        height: 28px;
        margin: 0;
      }
    }
  }
}
</style>
