<template>
  <div class="df-edge-panel">
    <div class="df-edge-panel__head">
      <span class="df-edge-panel__icon">
        <Icon icon="carbon:branch" width="16" height="16" />
      </span>
      <span class="df-edge-panel__heading">
        <span class="df-edge-panel__title">连线条件</span>
        <span class="df-edge-panel__path" :title="`${sourceLabel} → ${targetLabel}`">
          {{ sourceLabel }} → {{ targetLabel }}
        </span>
      </span>
    </div>

    <el-form label-position="top" class="df-edge-panel__form" @submit.prevent>
      <el-form-item label="配置方式">
        <el-radio-group :model-value="mode" :disabled="disabled" @update:model-value="setMode">
          <el-radio-button value="GRAPHIC">图形化</el-radio-button>
          <el-radio-button value="EXPR">表达式</el-radio-button>
        </el-radio-group>
      </el-form-item>

      <el-form-item label="默认连线">
        <div class="df-edge-panel__switch-row">
          <el-switch :model-value="isDefault" :disabled="disabled" @update:model-value="setDefault" />
          <span class="df-edge-panel__switch-hint">
            不满足其它连线条件时走此线；每条条件分支必须且仅有一条默认线，默认线不评估条件
          </span>
        </div>
      </el-form-item>

      <template v-if="!isDefault">
        <el-form-item v-if="mode === 'GRAPHIC'" label="条件">
          <div class="df-edge-panel__graphic">
            <el-select
              class="df-edge-panel__field"
              :model-value="left || undefined"
              placeholder="选择或输入字段"
              filterable
              allow-create
              default-first-option
              :disabled="disabled"
              @update:model-value="value => updateRule('left', value ?? '')"
            >
              <el-option v-for="name in fields" :key="name" :label="name" :value="name" />
            </el-select>
            <el-select
              class="df-edge-panel__op"
              :model-value="op"
              :disabled="disabled"
              @update:model-value="value => updateRule('op', value ?? '==')"
            >
              <el-option v-for="item in OPERATORS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
            <el-input
              class="df-edge-panel__value"
              :model-value="right"
              placeholder="比较值"
              :disabled="disabled"
              @update:model-value="value => updateRule('right', value)"
            />
          </div>
        </el-form-item>

        <el-form-item v-if="mode === 'GRAPHIC'" label="生成的表达式">
          <div class="df-edge-panel__preview">{{ condition || "（尚未配置）" }}</div>
        </el-form-item>

        <el-form-item v-else label="表达式">
          <el-input
            :model-value="condition"
            type="textarea"
            :autosize="{ minRows: 3, maxRows: 6 }"
            placeholder="如 level > 3 或 status == 'DONE'"
            :disabled="disabled"
            @update:model-value="value => commit({ conditionMode: 'EXPR', condition: value })"
          />
          <div class="df-edge-panel__note">表达式基于上下文变量求值，命中第一条为真的连线。</div>
        </el-form-item>

        <div v-if="!condition.trim()" class="df-edge-panel__warn">非默认连线必须配置条件，否则校验不通过</div>
      </template>

      <div class="df-edge-panel__note">
        连线条件在上游节点执行后整体评估一次：命中哪条线就只执行哪条线，其余连线本次不执行。
      </div>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { Icon } from "@iconify/vue/offline";
import type { DfEdgeSpec } from "../types/meta";

/**
 * 边条件配置面板：条件分支的出边在此配置图形化条件或 SnEL 表达式，并指定默认连线。
 *
 * 图数据只认 properties.condition（表达式）与 properties.default（是否默认线）；
 * properties.conditionMode / conditionRule 仅用于本面板回显，随边属性一起落盘。
 */
const props = withDefaults(
  defineProps<{
    /** 选中的边（DfEdgeSpec 形状） */
    edge: DfEdgeSpec;
    /** 图形化条件的候选字段（上下文变量 + 上游列 + item/index） */
    fields?: string[];
    /** 源节点名称 */
    sourceLabel?: string;
    /** 目标节点名称 */
    targetLabel?: string;
    /** 只读 */
    disabled?: boolean;
  }>(),
  {
    fields: () => [],
    sourceLabel: "上游",
    targetLabel: "下游",
    disabled: false
  }
);

const emit = defineEmits<{
  (e: "update:properties", value: Record<string, any>): void;
}>();

/** 图形化运算符（与 SnEL 比较语法一致） */
const OPERATORS = [
  { value: "==", label: "等于" },
  { value: "!=", label: "不等于" },
  { value: ">", label: "大于" },
  { value: ">=", label: "大于等于" },
  { value: "<", label: "小于" },
  { value: "<=", label: "小于等于" }
];

/** 边属性（空对象兜底） */
const properties = computed<Record<string, any>>(() => props.edge?.properties ?? {});

const mode = computed(() => (properties.value.conditionMode === "EXPR" ? "EXPR" : "GRAPHIC"));
const isDefault = computed(() => properties.value.default === true);
const condition = computed(() => String(properties.value.condition ?? ""));
const rule = computed<{ left?: string; op?: string; right?: string }>(() => properties.value.conditionRule ?? {});
const left = computed(() => String(rule.value.left ?? ""));
const op = computed(() => String(rule.value.op ?? "=="));
const right = computed(() => String(rule.value.right ?? ""));

/** 合并写回边属性 */
const commit = (patch: Record<string, any>) => {
  emit("update:properties", { ...properties.value, ...patch });
};

const setMode = (value: string | number | boolean | undefined) => {
  commit({ conditionMode: value === "EXPR" ? "EXPR" : "GRAPHIC" });
};

const setDefault = (value: string | number | boolean) => {
  commit({ default: value === true });
};

/** 右值转表达式字面量：数字/布尔/null 原样，其余按单引号字符串 */
const literalOf = (text: string): string => {
  const raw = text.trim();
  if (/^-?\d+(\.\d+)?$/.test(raw)) return raw;
  if (/^(true|false)$/i.test(raw)) return raw.toLowerCase();
  if (raw === "null") return "null";
  return `'${raw.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
};

/** 图形化三件套生成表达式（字段为空时不生成） */
const buildCondition = (next: { left?: string; op?: string; right?: string }): string => {
  const field = String(next.left ?? "").trim();
  if (!field) return "";
  return `${field} ${next.op ?? "=="} ${literalOf(String(next.right ?? ""))}`;
};

/** 修改图形化条件：同步写 conditionRule（回显）与 condition（执行） */
const updateRule = (key: "left" | "op" | "right", value: string) => {
  const next = { left: left.value, op: op.value, right: right.value, [key]: value };
  commit({ conditionMode: "GRAPHIC", conditionRule: next, condition: buildCondition(next) });
};
</script>

<style scoped lang="scss">
.df-edge-panel {
  padding: 12px;

  :deep(.el-form-item) {
    margin-bottom: 16px;
  }

  :deep(.el-form-item__label) {
    padding-bottom: 4px;
  }
}

.df-edge-panel__head {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 0 0 12px;
}

.df-edge-panel__icon {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  color: #b3457a;
  background: #fbeaf1;
  border-radius: 8px;
}

.df-edge-panel__heading {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.df-edge-panel__title {
  font-size: 14px;
  font-weight: 600;
  line-height: 18px;
  color: var(--el-text-color-primary);
}

.df-edge-panel__path {
  overflow: hidden;
  font-size: 12px;
  line-height: 16px;
  color: var(--el-text-color-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.df-edge-panel__form {
  width: 100%;
  min-width: 0;
}

.df-edge-panel__switch-row {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  width: 100%;
}

.df-edge-panel__switch-hint {
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.df-edge-panel__graphic {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  width: 100%;

  .df-edge-panel__field {
    flex: 1 1 120px;
    min-width: 0;
  }

  .df-edge-panel__op {
    flex: none;
    width: 104px;
  }

  .df-edge-panel__value {
    flex: 1 1 100%;
    min-width: 0;
  }
}

.df-edge-panel__preview {
  width: 100%;
  padding: 6px 10px;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
  word-break: break-all;
  background: var(--el-fill-color-lighter, #f5f7fa);
  border: 1px solid var(--el-border-color-lighter, #ebeef5);
  border-radius: 6px;
}

.df-edge-panel__note {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.df-edge-panel__warn {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-color-danger, #f56c6c);
}
</style>
