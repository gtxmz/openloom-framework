<template>
  <div class="cg-item">
    <div class="cg-item-line">
      <el-select
        :model-value="item.operator"
        placeholder="角色条件"
        :disabled="disabled"
        class="cg-role-operator"
        @update:model-value="onOperatorChange"
      >
        <el-option v-for="op in OPERATOR_OPTIONS" :key="op.value" :label="op.label" :value="op.value" />
      </el-select>
      <el-button link type="danger" size="small" :disabled="disabled" @click="emit('remove')">删除</el-button>
    </div>

    <div class="cg-item-line cg-item-value">
      <el-select
        :model-value="item.roleCodes ?? []"
        multiple
        filterable
        collapse-tags
        collapse-tags-tooltip
        placeholder="选择角色（可多选）"
        :disabled="disabled"
        class="cg-role-select"
        @update:model-value="onRoleCodesChange"
      >
        <el-option v-for="r in roleOptions" :key="r.code" :label="r.name" :value="r.code" />
      </el-select>
    </div>

    <div class="cg-item-tip">按当前登录用户拥有的角色判定；多选角色时按上方算子取任一或全部</div>
    <div v-if="emptyRoles" class="cg-item-tip cg-item-tip-warn">
      未选择角色：{{ item.operator === "notIn" ? "该条件对所有人成立" : "该条件不会命中" }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { RoleConditionItem, RoleConditionOperator, RoleOption } from "./types";

defineOptions({ name: "RoleConditionItemRow" });

const props = withDefaults(
  defineProps<{
    /** 可选角色列表（已删除/停用的角色不在其中，回显时以「不可用」后缀保留） */
    roles?: RoleOption[];
    disabled?: boolean;
  }>(),
  { roles: () => [], disabled: false }
);

const emit = defineEmits<{ remove: [] }>();

const item = defineModel<RoleConditionItem>({ required: true });

const OPERATOR_OPTIONS: { value: RoleConditionOperator; label: string }[] = [
  { value: "in", label: "包含任一角色" },
  { value: "notIn", label: "不包含任一角色" },
  { value: "includesAll", label: "包含全部角色" }
];

/** 已配置但不在可用列表中的角色以「不可用」后缀保留，便于移除 */
const roleOptions = computed<RoleOption[]>(() => {
  const known = props.roles.map(role => ({ id: role.id, code: role.code, name: role.name }));
  const knownCodes = new Set(known.map(role => role.code));
  const missing = (item.value.roleCodes ?? [])
    .filter(code => !knownCodes.has(code))
    .map(code => ({ id: code, code, name: `${code}（角色不可用）` }));
  return [...known, ...missing];
});

const emptyRoles = computed(() => (item.value.roleCodes ?? []).length === 0);

const onOperatorChange = (operator: RoleConditionOperator) => {
  item.value = { ...item.value, operator };
};

const onRoleCodesChange = (roleCodes: string[]) => {
  item.value = { ...item.value, roleCodes };
};
</script>

<style scoped lang="scss">
.cg-item {
  padding: 6px 8px;
  background: var(--el-fill-color-lighter);
  border-radius: 4px;

  & + & {
    margin-top: 6px;
  }
}

.cg-item-line {
  display: flex;
  gap: 6px;
  align-items: center;
}

.cg-item-value {
  margin-top: 6px;
}

.cg-role-operator {
  flex: 0 0 140px;
}

.cg-role-select {
  flex: 1 1 auto;
  min-width: 0;
}

.cg-item-tip {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.4;
  color: var(--el-text-color-secondary);
}

.cg-item-tip-warn {
  color: var(--el-color-warning);
}
</style>
