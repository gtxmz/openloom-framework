<template>
  <div class="field-perm-editor">
    <!-- 字段权限开关（未启用时保持「全部字段可编辑」行为，存量流程零迁移） -->
    <el-form-item label="字段权限">
      <el-switch v-model="enabled" inline-prompt active-text="启用" inactive-text="关闭" />
      <div class="perm-tip">
        未启用时全部字段可编辑；启用后按基础模式与字段规则控制。子表可整表控制（新增行/编辑已有行/删除行）并可按列配置权限
      </div>
    </el-form-item>

    <template v-if="enabled">
      <el-form-item label="基础模式">
        <el-radio-group v-model="mode">
          <el-radio value="READONLY">全部只读</el-radio>
          <el-radio value="EDITABLE">全部可编辑</el-radio>
        </el-radio-group>
      </el-form-item>

      <!-- 字段规则：单列表，角色条件写在规则生效条件里 -->
      <el-form-item label="字段规则">
        <div class="field-perm-rules">
          <FieldPermRuleItem
            v-for="(rule, idx) in rules"
            :key="idx"
            :rule="rule"
            :field-groups="permFieldGroups"
            :condition-fields="fields"
            :roles="roles"
            :disabled="disabled"
            :first="idx === 0"
            :last="idx === rules.length - 1"
            :warnings="ruleWarnings(rule)"
            @remove="removeRule(rules, idx)"
            @move="delta => moveRule(rules, idx, delta)"
            @field-change="onRuleFieldChange(rule)"
            @edit-condition="openConditionEditor(rule)"
            @clear-condition="rule.when = null"
          />

          <el-button link type="primary" :icon="Plus" :disabled="disabled" @click="addRule(rules)">添加规则</el-button>
          <div class="perm-tip">规则自上而下逐条生效，后配置的覆盖先配置的；条件未命中的规则不参与覆盖</div>
          <div class="perm-tip">
            生效条件里可同时使用字段条件与角色条件（如「角色包含角色A 且 金额&gt;100」），角色条件按当前登录用户拥有的角色判定
          </div>
          <div v-if="requiredLockedFields.length > 0" class="rule-warning">
            以下必填字段没有任何可写规则：{{ requiredLockedFields.join("、") }}。流程中将无人能补填
          </div>
          <div v-for="(tip, i) in derivedLockedFields" :key="i" class="rule-warning">{{ tip }}</div>
          <div v-for="(tip, i) in rowPermWarnings" :key="`row-${i}`" class="rule-warning">{{ tip }}</div>
        </div>
      </el-form-item>
    </template>

    <!-- 规则生效条件编辑（面板可能嵌套在节点属性弹窗内，需 append-to-body） -->
    <el-dialog
      v-model="conditionDialogVisible"
      :title="conditionDialogTitle"
      width="720px"
      append-to-body
      destroy-on-close
      :close-on-click-modal="false"
    >
      <ConditionGroupEditor
        v-model="conditionDraft"
        :fields="fields"
        :roles="roles"
        role-conditions
        :exclude-field-key="conditionExcludeFieldKey"
        :disabled="disabled"
      />
      <template #footer>
        <el-button @click="conditionDialogVisible = false">取消</el-button>
        <el-button type="primary" :disabled="disabled" @click="confirmCondition">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from "vue";
import { ElMessage } from "element-plus";
import { Plus } from "@element-plus/icons-vue";
import ConditionGroupEditor from "@/components/ConditionGroupEditor/index.vue";
import { isWritable, normalizePerm } from "@/components/ConditionGroupEditor/evaluate";
import { emptyConditionGroup } from "@/components/ConditionGroupEditor/types";
import type {
  ConditionFieldOption,
  ConditionGroup,
  ConditionItem,
  FieldPermConfig,
  FieldPermMode,
  FieldPermRule,
  FieldPermValue
} from "@/components/ConditionGroupEditor/types";
import type { DataModel, PermFieldGroup, PermFieldOption, WorkflowRoleOption } from "../types";
import { isSystemFieldKey } from "../types";
import FieldPermRuleItem from "./FieldPermRuleItem.vue";
import { deepClone } from "@/utils/dataUtil";

/** 子表列寻址分隔符（与 ConditionGroupEditor.evaluate 的 COLUMN_KEY_SEPARATOR、后端 REF_ATTR_SEPARATOR 同源） */
const PERM_COLUMN_SEPARATOR = "$";

const props = withDefaults(
  defineProps<{
    /** 字段权限配置：undefined 表示未启用（回落「全部字段可编辑」） */
    modelValue?: FieldPermConfig;
    /** 条件编辑器可选字段（主表字段 + 子表整表，不含子表列） */
    fields: ConditionFieldOption[];
    /** 完整数据模型字段（含子表列，用于权限目标字段树与规则警告） */
    metas?: DataModel[];
    /** 可用角色列表（已删除/禁用的角色不在其中，回显时标记不可用） */
    roles?: WorkflowRoleOption[];
    disabled?: boolean;
  }>(),
  {
    metas: () => [],
    roles: () => [],
    disabled: false
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: FieldPermConfig | undefined): void;
}>();

const enabled = ref(false);
const mode = ref<FieldPermMode>("READONLY");
const rules = ref<FieldPermRule[]>([]);

/** 权限目标字段树：主表一组，每张子表一组（整表 + 子表列；列用 `子模型code$列fieldKey` 寻址） */
const permFieldGroups = computed<PermFieldGroup[]>(() => {
  const models = props.metas || [];
  if (models.length === 0) {
    //模型未加载时回退条件字段（无法区分子表列，只能选到整表）
    return props.fields.length
      ? [
          {
            label: "可选字段",
            options: props.fields.map(f => ({
              fieldKey: f.fieldKey,
              label: f.label,
              type: f.type,
              dictId: f.dictId,
              subTable: f.subTable
            }))
          }
        ]
      : [];
  }
  const main: PermFieldOption[] = [];
  const tables: PermFieldGroup[] = [];
  for (const m of models) {
    if (m.refAttr || isSystemFieldKey(m.fieldKey)) continue;
    if (m.subTable) {
      const columns: PermFieldOption[] = (m.children ?? [])
        .filter(c => !c.refAttr && !isSystemFieldKey(c.fieldKey))
        .map(c => ({
          fieldKey: `${m.fieldKey}${PERM_COLUMN_SEPARATOR}${c.fieldKey}`,
          label: c.label,
          type: c.type,
          dictId: c.dictId,
          subTable: true,
          column: true,
          required: !!c.required,
          derived: !!c.derived
        }));
      tables.push({
        label: `[子表]${m.label}`,
        options: [
          {
            fieldKey: m.fieldKey,
            label: `[整表]${m.label}`,
            type: m.type,
            subTable: true,
            required: !!m.required,
            derived: !!m.derived
          },
          ...columns
        ]
      });
    } else {
      main.push({
        fieldKey: m.fieldKey,
        label: m.label,
        type: m.type,
        dictId: m.dictId,
        required: !!m.required,
        derived: !!m.derived
      });
    }
  }
  const groups: PermFieldGroup[] = [];
  if (main.length > 0) groups.push({ label: "主表字段", options: main });
  groups.push(...tables);
  return groups;
});

const permFieldOptionMap = computed(() => {
  const map = new Map<string, PermFieldOption>();
  for (const group of permFieldGroups.value) {
    for (const option of group.options) map.set(option.fieldKey, option);
  }
  return map;
});

/** 子表列键（`子模型code$列fieldKey`） */
const isColumnKey = (key: string) => key.includes(PERM_COLUMN_SEPARATOR);

/**
 * 是否子表整表键：meta 存在时按 subTable 判定；meta 未加载时按「不含列分隔符」兜底，
 * 避免数据模型未加载时回显丢失 rowPerm。
 */
const isTableKey = (key: string) => {
  if (!key) return false;
  const option = permFieldOptionMap.value.get(key);
  if (option) return !!option.subTable && !option.column;
  return !isColumnKey(key);
};

/** 将内部规则归一化为存储形态：剪掉空字段，行权限仅对子表整表保留 */
const toRule = (rule: FieldPermRule): FieldPermRule => {
  const result: FieldPermRule = {
    fieldKey: rule.fieldKey,
    perm: normalizePerm(rule.perm),
    when: deepClone(rule.when ?? null)
  };
  if (isTableKey(rule.fieldKey) && rule.rowPerm) {
    result.rowPerm = {
      create: !!rule.rowPerm.create,
      update: !!rule.rowPerm.update,
      delete: !!rule.rowPerm.delete
    };
  }
  return result;
};

/** 当前内部状态派发的配置值 */
const toConfig = (): FieldPermConfig | undefined => {
  if (!enabled.value) return undefined;
  return { mode: mode.value, rules: rules.value.filter(r => !!r.fieldKey).map(toRule) };
};

/** 外部配置回显 */
const fromConfig = (val?: FieldPermConfig) => {
  enabled.value = !!val;
  mode.value = val?.mode === "EDITABLE" ? "EDITABLE" : "READONLY";
  rules.value = Array.isArray(val?.rules) ? deepClone(val.rules) : [];
};

// 回显：外部值与内部状态将派发的值一致时不重灌，避免打断编辑中状态
watch(
  () => props.modelValue,
  val => {
    if (JSON.stringify(toConfig()) === JSON.stringify(val ?? undefined)) return;
    fromConfig(val);
  },
  { immediate: true }
);

// 内部任何变化统一派发
watch([enabled, mode, rules], () => emit("update:modelValue", toConfig()), { deep: true });

/** 剪除条件组中的空白字段条件；整组为空时返回 null（表示「无条件，恒生效」）。角色条件保留：空角色选择本身有语义 */
const pruneConditionGroup = (group: ConditionGroup): ConditionGroup | null => {
  const items = (group.items ?? []).filter((item: ConditionItem) => !!item.fieldKey);
  const roleItems = (group.roleItems ?? []).filter(Boolean);
  const groups = (group.groups ?? [])
    .map(pruneConditionGroup)
    .filter((g): g is ConditionGroup => g !== null);
  if (items.length === 0 && roleItems.length === 0 && groups.length === 0) return null;
  const result: ConditionGroup = { logic: group.logic ?? "AND", items, groups };
  if (roleItems.length > 0) result.roleItems = roleItems;
  return result;
};

/** 剔除条件组中对指定字段的引用（切换规则目标字段后避免自引用），角色条件原样保留 */
const removeSelfReference = (group: ConditionGroup, fieldKey: string): ConditionGroup | null => {
  const items = (group.items ?? []).filter(item => item.fieldKey !== fieldKey);
  const roleItems = (group.roleItems ?? []).filter(Boolean);
  const groups = (group.groups ?? [])
    .map(g => removeSelfReference(g, fieldKey))
    .filter((g): g is ConditionGroup => g !== null);
  if (items.length === 0 && roleItems.length === 0 && groups.length === 0) return null;
  const result: ConditionGroup = { logic: group.logic ?? "AND", items, groups };
  if (roleItems.length > 0) result.roleItems = roleItems;
  return result;
};

/** 规则级实时警告：必填/派生字段被置只读或隐藏；子表列受整表约束的提示在规则项内固定展示 */
const ruleWarnings = (rule: FieldPermRule): string[] => {
  const field = permFieldOptionMap.value.get(rule.fieldKey);
  if (!field) return [];
  const tips: string[] = [];
  const locked = !isWritable(rule.perm);
  if (locked && field.required) {
    tips.push(`[${field.label}]是必填项，当前配置为${permLabel(rule.perm)}，须由前序环节填好或由后续可写规则放宽`);
  }
  if (locked && field.derived) {
    tips.push(`[${field.label}]是派生字段，值由联动脚本算出，其改动不受字段权限校验，${permLabel(rule.perm)}设置不阻止系统写入`);
  }
  return tips;
};

const permLabel = (perm: FieldPermValue) =>
  perm === "REQUIRED" ? "必填" : perm === "EDITABLE" ? "可编辑" : perm === "HIDDEN" ? "隐藏" : "只读";

/**
 * 静态判定：存在可写规则即视为可能可写（条件是否命中运行时才知）；无规则时继承上层结果。
 * 角色条件与字段条件一样隐含在规则里，静态阶段不做区分。
 */
const ruleWritable = (key: string, inherited: boolean): boolean => {
  if (rules.value.some(r => r.fieldKey === key && isWritable(r.perm))) return true;
  if (rules.value.some(r => r.fieldKey === key && !isWritable(r.perm))) return false;
  return inherited;
};
const tableWritable = (tableKey: string) => ruleWritable(tableKey, mode.value === "EDITABLE");
const columnWritable = (tableKey: string, columnKey: string) =>
  ruleWritable(`${tableKey}${PERM_COLUMN_SEPARATOR}${columnKey}`, tableWritable(tableKey));

/** 可能无人能填的必填字段：没有任何可写规则覆盖 */
const requiredLockedFields = computed<string[]>(() => {
  const locked: string[] = [];
  for (const model of props.metas || []) {
    if (model.refAttr || isSystemFieldKey(model.fieldKey)) continue;
    if (model.subTable) {
      if (model.required && !tableWritable(model.fieldKey)) {
        locked.push(`[子表]${model.label}（整表）`);
      }
      for (const column of model.children ?? []) {
        if (column.refAttr || isSystemFieldKey(column.fieldKey) || !column.required) continue;
        if (!columnWritable(model.fieldKey, column.fieldKey)) {
          locked.push(`[子表]${model.label}的列[${column.label}]`);
        }
      }
    } else if (model.required && !ruleWritable(model.fieldKey, mode.value === "EDITABLE")) {
      locked.push(model.label);
    }
  }
  return locked;
});

/** 派生字段被置只读/隐藏的提示：派生值由联动脚本写入，字段权限不拦系统写入 */
const derivedLockedFields = computed<string[]>(() => {
  const tips: string[] = [];
  const check = (label: string, locked: boolean) => {
    if (locked) {
      tips.push(`派生字段[${label}]为只读/隐藏，但其改动不受字段权限校验，只读不阻止系统写入联动结果`);
    }
  };
  for (const model of props.metas || []) {
    if (model.refAttr || isSystemFieldKey(model.fieldKey)) continue;
    if (model.subTable) {
      for (const column of model.children ?? []) {
        if (column.refAttr || isSystemFieldKey(column.fieldKey) || !column.derived) {
          continue;
        }
        check(`${model.label}.${column.label}`, !columnWritable(model.fieldKey, column.fieldKey));
      }
    } else if (model.derived) {
      check(model.label, !ruleWritable(model.fieldKey, mode.value === "EDITABLE"));
    }
  }
  return tips;
});

/** 行权限误配：整表只读/隐藏时勾选行权限不会生效 */
const rowPermWarnings = computed<string[]>(() => {
  const tips: string[] = [];
  const check = (rule: FieldPermRule, where: string) => {
    if (!isTableKey(rule.fieldKey) || isWritable(rule.perm) || !rule.rowPerm) return;
    if (!rule.rowPerm.create && !rule.rowPerm.update && !rule.rowPerm.delete) return;
    const label = permFieldOptionMap.value.get(rule.fieldKey)?.label || rule.fieldKey;
    tips.push(`${where}子表[${label}]整表为${permLabel(rule.perm)}，行权限不会生效`);
  };
  rules.value.forEach((rule, idx) => check(rule, `第${idx + 1}条规则：`));
  return tips;
});

const addRule = (list: FieldPermRule[]) => {
  // 默认给基础模式的反向权限：与基础模式相同的规则是空操作
  const perm: FieldPermValue = mode.value === "READONLY" ? "EDITABLE" : "READONLY";
  list.push({ fieldKey: "", perm, when: null });
};

const removeRule = (list: FieldPermRule[], idx: number) => list.splice(idx, 1);

/** 上下移即调整优先级：数组顺序就是覆盖顺序，后者胜出 */
const moveRule = (list: FieldPermRule[], idx: number, delta: number) => {
  const target = idx + delta;
  if (target < 0 || target >= list.length) return;
  [list[idx], list[target]] = [list[target], list[idx]];
};

/** 字段切换：非子表整表清掉行权限；条件中剔除对目标字段的自引用 */
const onRuleFieldChange = (rule: FieldPermRule) => {
  if (!isTableKey(rule.fieldKey)) rule.rowPerm = null;
  if (rule.when && rule.fieldKey) rule.when = removeSelfReference(rule.when, rule.fieldKey);
};

const conditionDialogVisible = ref(false);
const conditionTarget = ref<FieldPermRule | null>(null);
const conditionDraft = ref<ConditionGroup>(emptyConditionGroup());

/** 条件下钻到任何层级都不可引用本规则的目标字段，否则权限会随自身取值抖动 */
const conditionExcludeFieldKey = computed(() => conditionTarget.value?.fieldKey);
const conditionDialogTitle = computed(() => {
  const label = conditionTarget.value?.fieldKey
    ? permFieldOptionMap.value.get(conditionTarget.value.fieldKey)?.label
    : "";
  return label ? `生效条件 - ${label}` : "生效条件";
});

const openConditionEditor = (rule: FieldPermRule) => {
  conditionTarget.value = rule;
  conditionDraft.value = deepClone(rule.when) ?? emptyConditionGroup();
  conditionDialogVisible.value = true;
};

const confirmCondition = () => {
  if (conditionTarget.value) {
    const pruned = pruneConditionGroup(conditionDraft.value);
    conditionTarget.value.when = pruned;
    if (!pruned) ElMessage.info("条件为空，该规则将恒生效");
  }
  conditionDialogVisible.value = false;
};
</script>

<style scoped lang="scss">
.field-perm-editor {
  // el-form-item__content 是 flex 容器：显式占满整行，说明文字才会换行并与控件拉开间距
  .perm-tip {
    width: 100%;
    margin-top: 6px;
    font-size: 12px;
    line-height: 1.5;
    color: #909399;
  }

  .field-perm-rules {
    width: 100%;
  }

  .rule-warning {
    margin-top: 4px;
    font-size: 12px;
    line-height: 1.5;
    color: var(--el-color-warning);
  }
}
</style>

<!-- 字段下拉选项渲染在 body 弹层中，scoped 样式无法命中，须顶层规则 -->
<style lang="scss">
.field-perm-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;

  .field-perm-option-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}
</style>
