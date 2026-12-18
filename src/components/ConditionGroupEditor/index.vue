<template>
  <div class="cg-group" :class="{ 'is-nested': depth > 1 }">
    <div class="cg-group-head">
      <el-radio-group :model-value="logic" size="small" :disabled="disabled" @update:model-value="onLogicChange">
        <el-radio-button value="AND">且</el-radio-button>
        <el-radio-button value="OR">或</el-radio-button>
      </el-radio-group>
      <span class="cg-group-tip">{{ logic === "OR" ? "任一条件命中即生效" : "全部条件命中才生效" }}</span>
      <el-button v-if="depth > 1" link type="danger" size="small" :disabled="disabled" @click="emit('remove')">删除组</el-button>
    </div>

    <div v-if="isEmpty" class="cg-group-empty">尚未配置条件：条件组为空时求值恒不命中，规则不会生效</div>

    <div v-if="!isEmpty" class="cg-group-body">
      <ConditionItemRow
        v-for="(item, index) in items"
        :key="`i-${index}`"
        :model-value="item"
        :fields="fields"
        :exclude-field-key="excludeFieldKey"
        :disabled="disabled"
        @update:model-value="value => updateItem(index, value)"
        @remove="removeItem(index)"
      />
      <template v-if="roleConditions">
        <RoleConditionItemRow
          v-for="(item, index) in roleItems"
          :key="`r-${index}`"
          :model-value="item"
          :roles="roles"
          :disabled="disabled"
          @update:model-value="value => updateRoleItem(index, value)"
          @remove="removeRoleItem(index)"
        />
      </template>
      <!-- 递归渲染子组：Vue 通过 defineOptions 的 name 解析自引用 -->
      <ConditionGroupEditor
        v-for="(sub, index) in groups"
        :key="`g-${index}`"
        :model-value="sub"
        :fields="fields"
        :roles="roles"
        :role-conditions="roleConditions"
        :exclude-field-key="excludeFieldKey"
        :disabled="disabled"
        :depth="depth + 1"
        @update:model-value="value => updateGroup(index, value)"
        @remove="removeGroup(index)"
      />
    </div>

    <div class="cg-group-actions">
      <el-button link type="primary" size="small" :disabled="disabled" @click="addItem">添加字段条件</el-button>
      <el-button v-if="roleConditions" link type="primary" size="small" :disabled="disabled" @click="addRoleItem">添加角色条件</el-button>
      <el-button v-if="depth < MAX_GROUP_DEPTH" link type="primary" size="small" :disabled="disabled" @click="addGroup">
        添加条件组
      </el-button>
      <span v-else class="cg-group-depth">已达最大嵌套层数（{{ MAX_GROUP_DEPTH }} 层）</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import ConditionItemRow from "./ConditionItemRow.vue";
import RoleConditionItemRow from "./RoleConditionItemRow.vue";
import { MAX_GROUP_DEPTH } from "./evaluate";
import { emptyConditionGroup, emptyConditionItem, emptyRoleConditionItem } from "./types";
import type { ConditionFieldOption, ConditionGroup, ConditionItem, ConditionLogic, RoleConditionItem, RoleOption } from "./types";

defineOptions({ name: "ConditionGroupEditor" });

const props = withDefaults(
  defineProps<{
    /** 可选字段（主表层，不含子表列与 OBJECT 引用子字段） */
    fields: ConditionFieldOption[];
    /** 可选角色（由调用方加载后下发，用于角色条件配置） */
    roles?: RoleOption[];
    /** 是否允许配置角色条件（仅字段权限等能求值角色的场景开启；业务筛选等场景保持关闭） */
    roleConditions?: boolean;
    /** 本规则的目标字段：条件下钻到任何层级都不可引用它 */
    excludeFieldKey?: string;
    disabled?: boolean;
    /** 当前嵌套深度，1 起算；达到 MAX_GROUP_DEPTH 后不能再加子组 */
    depth?: number;
  }>(),
  { roles: () => [], roleConditions: false, disabled: false, depth: 1 }
);

const emit = defineEmits<{ remove: [] }>();

const group = defineModel<ConditionGroup>({ required: true });

const logic = computed<ConditionLogic>(() => group.value.logic ?? "AND");
const items = computed<ConditionItem[]>(() => group.value.items ?? []);
const roleItems = computed<RoleConditionItem[]>(() => group.value.roleItems ?? []);
const groups = computed<ConditionGroup[]>(() => group.value.groups ?? []);
const isEmpty = computed(
  () => items.value.length === 0 && (!props.roleConditions || roleItems.value.length === 0) && groups.value.length === 0
);

const patch = (partial: Partial<ConditionGroup>) => {
  group.value = { logic: "AND", items: [], roleItems: [], groups: [], ...group.value, ...partial };
};

const onLogicChange = (value: string | number | boolean | undefined) => patch({ logic: value === "OR" ? "OR" : "AND" });

const addItem = () => patch({ items: [...items.value, emptyConditionItem()] });

const addRoleItem = () => patch({ roleItems: [...roleItems.value, emptyRoleConditionItem()] });

const addGroup = () => patch({ groups: [...groups.value, emptyConditionGroup()] });

const updateItem = (index: number, value: ConditionItem) => {
  const next = [...items.value];
  next[index] = value;
  patch({ items: next });
};

const removeItem = (index: number) => patch({ items: items.value.filter((_, i) => i !== index) });

const updateRoleItem = (index: number, value: RoleConditionItem) => {
  const next = [...roleItems.value];
  next[index] = value;
  patch({ roleItems: next });
};

const removeRoleItem = (index: number) => patch({ roleItems: roleItems.value.filter((_, i) => i !== index) });

const updateGroup = (index: number, value: ConditionGroup) => {
  const next = [...groups.value];
  next[index] = value;
  patch({ groups: next });
};

const removeGroup = (index: number) => patch({ groups: groups.value.filter((_, i) => i !== index) });
</script>

<style scoped lang="scss">
.cg-group {
  &.is-nested {
    padding: 6px 8px;
    margin-top: 6px;
    border-left: 2px solid var(--el-color-primary-light-5);
    background: var(--el-fill-color-lighter);
    border-radius: 0 4px 4px 0;
  }
}

.cg-group-head {
  display: flex;
  gap: 8px;
  align-items: center;
}

.cg-group-tip {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.cg-group-empty {
  padding: 6px 0;
  font-size: 12px;
  line-height: 1.4;
  color: var(--el-color-warning);
}

.cg-group-body {
  margin-top: 6px;
}

.cg-group-actions {
  display: flex;
  gap: 12px;
  align-items: center;
  margin-top: 6px;
}

.cg-group-depth {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
