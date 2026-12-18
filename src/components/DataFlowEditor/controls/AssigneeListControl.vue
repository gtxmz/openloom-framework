<template>
  <div class="df-assignee">
    <div class="df-assignee__row">
      <span class="df-assignee__label">匹配方式</span>
      <el-radio-group :disabled="disabled" :model-value="matchMode" @update:model-value="updateMode">
        <el-radio value="OR">或（并集）</el-radio>
        <el-radio value="AND">且（交集）</el-radio>
      </el-radio-group>
    </div>
    <div class="df-assignee__row">
      <span class="df-assignee__label">用户</span>
      <SelectUser
        class="df-assignee__field"
        :disabled="disabled"
        :limit="999"
        :model-value="selectValue('users')"
        placeholder="请选择用户"
        @update:model-value="value => updateList('users', value)"
      />
    </div>
    <div class="df-assignee__row">
      <span class="df-assignee__label">部门</span>
      <SelectDept
        class="df-assignee__field"
        :disabled="disabled"
        :model-value="selectValue('depts')"
        multiple
        placeholder="请选择部门（含子部门）"
        @update:model-value="value => updateList('depts', value)"
      />
    </div>
    <div class="df-assignee__row">
      <span class="df-assignee__label">角色</span>
      <SelectRole
        class="df-assignee__field"
        :disabled="disabled"
        :limit="999"
        :model-value="selectValue('roles')"
        placeholder="请选择角色"
        @update:model-value="value => updateList('roles', value)"
      />
    </div>
    <div class="df-assignee__row">
      <span class="df-assignee__label">岗位</span>
      <SelectPost
        class="df-assignee__field"
        :disabled="disabled"
        :model-value="selectValue('posts')"
        multiple
        placeholder="请选择岗位"
        @update:model-value="value => updateList('posts', value)"
      />
    </div>
    <div class="df-assignee__hint">
      「或」通知所配各类对象的并集；「且」只通知同时属于所配每一类的人。部门包含子部门。
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import SelectUser from "@/components/SelectUser/index.vue";
import SelectDept from "@/components/SelectDept/index.vue";
import SelectRole from "@/components/SelectRole/index.vue";
import SelectPost from "@/components/SelectPost/index.vue";

/**
 * 接收人控件（assignee-list）：用户/部门/角色/岗位四类多选 + OR/AND 匹配方式。
 *
 * 值与后端 NotifyRecipientResolver 约定一致：{matchMode:"OR|AND", users/depts/roles/posts: 标识串数组}；
 * 统一以字符串保存 ID，避免雪花 ID 超出 JS 安全整数丢精度（后端兼容字符串解析）。
 */
defineOptions({ name: "DataFlowAssigneeListControl" });

/** 接收人配置 */
interface AssigneeConfig {
  /** 匹配方式：OR=并集；AND=交集 */
  matchMode?: "OR" | "AND";
  /** 用户ID清单 */
  users?: string[];
  /** 部门ID清单（含子部门） */
  depts?: string[];
  /** 角色ID清单 */
  roles?: string[];
  /** 岗位ID清单 */
  posts?: string[];
}

const props = withDefaults(
  defineProps<{
    /** 接收人配置 */
    modelValue?: AssigneeConfig | null;
    /** 只读 */
    disabled?: boolean;
  }>(),
  {
    modelValue: null,
    disabled: false
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: AssigneeConfig): void;
}>();

const selected = computed<AssigneeConfig>(() => props.modelValue ?? {});
const matchMode = computed<"OR" | "AND">(() => (selected.value.matchMode === "AND" ? "AND" : "OR"));

/** 选择器回显值（单选组件单选时返回字符串，统一按数组传入以固定多选形态） */
const selectValue = (key: "users" | "depts" | "roles" | "posts"): string[] => {
  const value = selected.value[key];
  return Array.isArray(value) ? [...value] : [];
};

const patch = (delta: Partial<AssigneeConfig>) => {
  emit("update:modelValue", { ...selected.value, ...delta });
};

const updateMode = (value: string | number | boolean | undefined) => {
  patch({ matchMode: value === "AND" ? "AND" : "OR" });
};

const toIdList = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.filter(item => item !== undefined && item !== null && item !== "").map(String);
  return value === undefined || value === null || value === "" ? [] : [String(value)];
};

const updateList = (key: "users" | "depts" | "roles" | "posts", value: unknown) => {
  patch({ [key]: toIdList(value) } as Partial<AssigneeConfig>);
};
</script>

<style scoped lang="scss">
.df-assignee {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.df-assignee__row {
  display: flex;
  gap: 8px;
  align-items: center;
  width: 100%;
}

.df-assignee__label {
  flex: none;
  width: 56px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.df-assignee__field {
  flex: 1 1 0;
  min-width: 0;
}

.df-assignee__hint {
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}
</style>
