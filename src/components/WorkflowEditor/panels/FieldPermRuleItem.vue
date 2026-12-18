<template>
  <div class="field-perm-rule">
    <div class="rule-line">
      <el-select
        v-model="rule.fieldKey"
        placeholder="选择字段"
        filterable
        style="flex: 1"
        :disabled="disabled"
        @change="emit('field-change')"
      >
        <el-option-group v-for="group in fieldGroups" :key="group.label" :label="group.label">
          <el-option v-for="f in group.options" :key="f.fieldKey" :label="f.label" :value="f.fieldKey">
            <div class="field-perm-option">
              <span class="field-perm-option-name">{{ f.label }}</span>
              <el-tag size="small" :type="optionTagType(f)">{{ optionTagText(f) }}</el-tag>
            </div>
          </el-option>
        </el-option-group>
      </el-select>
      <el-button link type="danger" :icon="Delete" :disabled="disabled" @click="emit('remove')" />
    </div>

    <div class="rule-line">
      <el-radio-group v-model="rule.perm" size="small" :disabled="disabled">
        <el-radio-button value="REQUIRED">必填</el-radio-button>
        <el-radio-button value="EDITABLE">可编辑</el-radio-button>
        <el-radio-button value="READONLY">只读</el-radio-button>
        <el-radio-button value="HIDDEN">隐藏</el-radio-button>
      </el-radio-group>
      <div class="rule-order">
        <el-button link :icon="Top" title="上移" :disabled="disabled || first" @click="emit('move', -1)" />
        <el-button link :icon="Bottom" title="下移" :disabled="disabled || last" @click="emit('move', 1)" />
      </div>
    </div>

    <!-- 子表整表：新增/编辑已有/删除行三档行权限；整表只读或隐藏时行权限不生效 -->
    <div v-if="isTable" class="rule-line row-perm-line">
      <span class="row-perm-label">行权限</span>
      <el-checkbox
        :model-value="rowPermOf.create"
        :disabled="disabled || !writable"
        @update:model-value="value => setRowPerm('create', value)"
      >
        新增行（含复制）
      </el-checkbox>
      <el-checkbox
        :model-value="rowPermOf.update"
        :disabled="disabled || !writable"
        @update:model-value="value => setRowPerm('update', value)"
      >
        编辑已有行
      </el-checkbox>
      <el-checkbox
        :model-value="rowPermOf.delete"
        :disabled="disabled || !writable"
        @update:model-value="value => setRowPerm('delete', value)"
      >
        删除行
      </el-checkbox>
      <span v-if="!writable" class="row-perm-hint">整表只读/隐藏时行权限不生效</span>
    </div>
    <div v-else-if="isColumn" class="rule-hint">
      列权限受整表结果约束：整表隐藏时该列不渲染，整表只读时列不能解锁编辑
    </div>

    <div class="rule-line">
      <el-button size="small" :disabled="disabled" @click="emit('edit-condition')">
        {{ rule.when ? "生效条件" : "无条件（恒生效）" }}
      </el-button>
      <el-button v-if="rule.when" link type="info" size="small" :disabled="disabled" @click="emit('clear-condition')">
        清除条件
      </el-button>
    </div>

    <div v-if="rule.when" class="rule-summary">生效条件：{{ describeGroup(rule.when, conditionFields, roles) }}</div>
    <div v-for="(tip, i) in warnings" :key="i" class="rule-warning">{{ tip }}</div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { Delete, Top, Bottom } from "@element-plus/icons-vue";
import { describeGroup } from "@/components/ConditionGroupEditor/describe";
import { isWritable } from "@/components/ConditionGroupEditor/evaluate";
import type { ConditionFieldOption, FieldPermRule, RoleOption, RowPerm } from "@/components/ConditionGroupEditor/types";
import type { PermFieldGroup, PermFieldOption } from "../types";

const props = withDefaults(
  defineProps<{
    rule: FieldPermRule;
    fieldGroups: PermFieldGroup[];
    /** 条件编辑器可选字段（主表字段 + 子表整表，不含子表列） */
    conditionFields: ConditionFieldOption[];
    /** 角色列表，用于把角色条件转成中文摘要 */
    roles?: RoleOption[];
    disabled?: boolean;
    first?: boolean;
    last?: boolean;
    warnings?: string[];
  }>(),
  {
    roles: () => [],
    disabled: false,
    first: false,
    last: false,
    warnings: () => []
  }
);

const emit = defineEmits<{
  (e: "remove"): void;
  (e: "move", delta: number): void;
  (e: "field-change"): void;
  (e: "edit-condition"): void;
  (e: "clear-condition"): void;
}>();

const selectedOption = computed<PermFieldOption | undefined>(() => {
  for (const group of props.fieldGroups) {
    const found = group.options.find(o => o.fieldKey === props.rule.fieldKey);
    if (found) return found;
  }
  return undefined;
});

/** 子表整表（可配行权限）/ 子表列（受整表约束） */
const isTable = computed(() => !!selectedOption.value?.subTable && !selectedOption.value?.column);
const isColumn = computed(() => !!selectedOption.value?.column);
const writable = computed(() => isWritable(props.rule.perm));

/** 行权限回显：未显式配置时按该规则 perm 推导（可写→允许，只读/隐藏→禁止） */
const rowPermOf = computed<Required<RowPerm>>(() => {
  const allowed = writable.value;
  return {
    create: props.rule.rowPerm?.create ?? allowed,
    update: props.rule.rowPerm?.update ?? allowed,
    delete: props.rule.rowPerm?.delete ?? allowed
  };
});

/** 勾选变化写显式 rowPerm（三项合并写，避免丢其他已选项） */
const setRowPerm = (key: keyof RowPerm, value: boolean | string | number) => {
  props.rule.rowPerm = { ...rowPermOf.value, [key]: !!value };
};

const optionTagType = (f: PermFieldOption) => (f.column ? "success" : f.subTable ? "warning" : "info");
const optionTagText = (f: PermFieldOption) => (f.column ? "列" : f.subTable ? "整表" : f.type || "字段");
</script>

<style scoped lang="scss">
.field-perm-rule {
  padding: 6px 8px;
  margin-bottom: 6px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  background: var(--el-fill-color-lighter);
}

.rule-line {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;

  & + .rule-line {
    margin-top: 6px;
  }
}

.rule-order {
  display: flex;
  margin-left: auto;
}

.row-perm-line {
  gap: 4px 12px;
}

.row-perm-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.row-perm-hint {
  font-size: 12px;
  color: var(--el-color-warning);
}

.rule-hint {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.4;
  color: #909399;
}

.rule-summary {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-regular);
  word-break: break-all;
}

.rule-warning {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-color-warning);
}
</style>
