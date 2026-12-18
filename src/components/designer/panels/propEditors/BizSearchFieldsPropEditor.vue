<template>
  <div class="column-config-editor">
    <!-- biz-search-fields 业务列表查询字段编辑器（字段选择 + 标签 + 控件类型 + 算子 + 下拉选项） -->
    <div v-for="(sf, index) in modelValue || []" :key="index" class="column-config-item">
      <div class="column-config-fields">
        <el-select
          :model-value="sf.field || ''"
          placeholder="选择查询字段"
          filterable
          size="small"
          @update:model-value="updateBizSearchField(config.name, index, $event)"
        >
          <el-option-group label="内置字段">
            <el-option
              v-for="item in BIZ_BUILTIN_FIELDS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-option-group>
          <el-option-group v-if="selectableColumnFields.length || readTimeLegacyLabel(sf.field)" label="模型字段">
            <el-option
              v-for="f in selectableColumnFields"
              :key="f.fieldKey"
              :label="f.name"
              :value="f.fieldKey"
            />
            <!-- 旧视图已配置的读时计算字段：保留回显但禁止再选（不静默丢失） -->
            <el-option
              v-if="readTimeLegacyLabel(sf.field)"
              :key="`legacy-${sf.field}`"
              :label="readTimeLegacyLabel(sf.field)"
              :value="sf.field"
              disabled
            />
          </el-option-group>
        </el-select>
        <div class="search-config-row">
          <el-input
            :model-value="sf.label"
            placeholder="标签（留空用字段名）"
            size="small"
            @update:model-value="updateColumnItem(config.name, index, 'label', $event)"
          />
          <el-select
            :model-value="sf.op || ''"
            placeholder="算子（自动）"
            size="small"
            clearable
            @update:model-value="updateColumnItem(config.name, index, 'op', $event || '')"
          >
            <el-option v-for="op in BIZ_SEARCH_OPS" :key="op.value" :label="op.label" :value="op.value" />
          </el-select>
        </div>
        <div class="search-config-row">
          <el-select
            :model-value="sf.el || ''"
            placeholder="控件（按字段自动）"
            size="small"
            clearable
            @update:model-value="updateColumnItem(config.name, index, 'el', $event || '')"
          >
            <el-option v-for="ct in BIZ_SEARCH_CONTROL_TYPES" :key="ct.value" :label="ct.label" :value="ct.value" />
          </el-select>
        </div>
        <!-- 下拉控件的选项来源：手写 / 数据字典（CODE+dictId 字段）/ 库内去重值 -->
        <div v-if="isSelectSearchControl(sf)" class="search-config-row">
          <el-select
            :model-value="sf.optionsMode || 'static'"
            size="small"
            @update:model-value="updateColumnItem(config.name, index, 'optionsMode', $event)"
          >
            <el-option label="手写选项" value="static" />
            <el-option label="数据字典" value="dict" :disabled="!searchFieldDictId(sf)" />
            <el-option label="库内去重值" value="distinct" />
          </el-select>
          <el-input
            v-if="(sf.optionsMode || 'static') === 'static'"
            :model-value="sf.options"
            placeholder="下拉选项（逗号分隔）"
            size="small"
            @update:model-value="updateColumnItem(config.name, index, 'options', $event)"
          />
        </div>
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
    <el-button size="small" @click="addBizSearchFieldItem(config.name)">+ 添加查询字段</el-button>
  </div>
</template>

<script setup lang="ts">
// 自 AttributePanel.vue 迁移：config.type === "biz-search-fields" 分支（模板 L589-683 + 脚本 L1824-1893）
// 控件实例与单个 config 绑定：列表统一从 modelValue 读取（等价原 componentProps[config.name]，name 参数保留原调用形态），
// 查询字段写值由原 onPropChange 收口改为 emit("update:modelValue") 由 AttributePanel 收口；
// 字段元数据（原共享 watch L1566-1586 与默认值填充）与 bizFieldLabel / isSelectSearchControl 复用 useBizTableFields
import { Top, Bottom, Delete } from "@element-plus/icons-vue";
import { useBizTableFields, BIZ_BUILTIN_FIELDS } from "./useBizTableFields";
import {
  updateColumnItem as updateColumnItemOp,
  moveColumnItem as moveColumnItemOp,
  removeColumnItem as removeColumnItemOp
} from "./utils/listItemOps";
import type { PropEditorProps } from "../../types/extension";

defineOptions({ name: "BizSearchFieldsPropEditor" });

const props = defineProps<PropEditorProps>();

const emit = defineEmits<{ "update:modelValue": [value: any] }>();

// 字段元数据（共享 watch + 默认值填充 + bizFieldLabel / isSelectSearchControl，见 useBizTableFields）
// selectableColumnFields 已剔除读时计算字段（C3 不落库，不能作为查询过滤条件）
const { bizColumnModelFields, selectableColumnFields, readTimeFieldKeys, bizFieldLabel, isSelectSearchControl } =
  useBizTableFields({ fillDefaults: true });

/** 旧配置命中的读时计算字段展示名（非 C3 字段返回空串，模板据此决定是否追加禁用项） */
function readTimeLegacyLabel(fieldKey?: string): string {
  if (!fieldKey || !readTimeFieldKeys.value.has(fieldKey)) return "";
  const field = bizColumnModelFields.value.find(f => f.fieldKey === fieldKey);
  return `${field?.name ?? fieldKey}（读时计算，不可用于筛选）`;
}

// ---- biz-search-fields 业务列表查询字段编辑器辅助方法 ----

/** 查询控件类型（与运行端 searchControlByEl 支持的控件一致，其余类型留空走字段推导） */
const BIZ_SEARCH_CONTROL_TYPES = [
  { label: "输入框", value: "input" },
  { label: "数字输入", value: "input-number" },
  { label: "下拉选择", value: "select" },
  { label: "日期选择", value: "date-picker" },
  { label: "人员", value: "user" },
  { label: "部门", value: "dept" },
  { label: "角色", value: "role" },
  { label: "岗位", value: "post" },
  { label: "IP地址", value: "ip" }
];

/** 查询算子（后端 BizDataFilterOp 全集，in/notIn/isNull 需特殊值形态不开放配置） */
const BIZ_SEARCH_OPS = [
  { label: "等于", value: "eq" },
  { label: "不等于", value: "ne" },
  { label: "模糊匹配", value: "like" },
  { label: "大于", value: "gt" },
  { label: "大于等于", value: "ge" },
  { label: "小于", value: "lt" },
  { label: "小于等于", value: "le" },
  { label: "区间", value: "between" },
  { label: "多值命中", value: "fset" }
];

function addBizSearchFieldItem(propName: string) {
  const list = [...(props.modelValue || [])];
  list.push({ label: "", field: "", el: "", op: "", options: "", optionsMode: "static", fieldType: "", dictId: "" });
  emit("update:modelValue", list);
}

/** 查询字段关联的字典ID：快照优先，缺省（历史数据）时按字段名回查模型字段 */
function searchFieldDictId(item: any): string {
  if (item.dictId) return item.dictId;
  const mf = bizColumnModelFields.value.find(f => f.fieldKey === item.field);
  return mf?.dictId ?? "";
}

/** 更新查询字段：选中字段后自动回填标签（未手填时）与字段类型/字典快照，并重置控件/算子/选项配置走重新推导 */
function updateBizSearchField(propName: string, index: number | string, fieldValue: string) {
  const idx = Number(index);
  const list = (props.modelValue || []).map((item: any, i: number) => {
    if (i !== idx) return item;
    const mf = bizColumnModelFields.value.find(f => f.fieldKey === fieldValue);
    const next = {
      ...item,
      field: fieldValue,
      el: "",
      op: "",
      options: "",
      optionsMode: mf?.type === "CODE" && mf.dictId ? "dict" : "static",
      fieldType: mf?.type ?? "",
      dictId: mf?.dictId ?? ""
    };
    if (!next.label) next.label = bizFieldLabel(fieldValue);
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
