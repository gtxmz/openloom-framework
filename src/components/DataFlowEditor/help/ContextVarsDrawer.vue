<template>
  <el-drawer
    :model-value="modelValue"
    title="上下文变量"
    size="800px"
    append-to-body
    @update:model-value="value => emit('update:modelValue', value)"
  >
    <div class="df-vars">
      <el-alert type="info" :closable="false" show-icon class="df-vars__intro">
        <template #title>变量通道</template>
        <div class="df-vars__intro-text">
          <span>模板参数写法 <code v-pre>{{ 变量名 }}</code>。</span>
          <span v-if="isApiScene">
            正式调用时接口入参按位置引用：<code v-pre>{{ query.参数名 }}</code>、<code v-pre>{{ jsonBody.参数名 }}</code>、<code v-pre>{{ header.参数名 }}</code>；试运行手工入参按顶层变量注入。
          </span>
          <span v-else>定时任务运行只注入系统变量。</span>
        </div>
      </el-alert>

      <el-table v-if="variables.length" :data="variables" border size="small" class="df-vars__table">
        <el-table-column label="变量名" width="130">
          <template #default="scope">
            <span class="df-vars__name">
              <code>{{ scope.row.name }}</code>
              <el-tooltip content="复制变量名" placement="top">
                <el-button text class="df-vars__copy" @click="copyName(scope.row.name)">
                  <Icon icon="ep:copy-document" width="14" height="14" />
                </el-button>
              </el-tooltip>
            </span>
          </template>
        </el-table-column>
        <el-table-column label="类型" width="200">
          <template #default="scope">
            <span v-if="scope.row.type" class="df-vars__type">{{ scope.row.type }}</span>
            <span v-else class="df-vars__muted">-</span>
          </template>
        </el-table-column>
        <el-table-column label="来源" min-width="150">
          <template #default="scope">
            <el-tag :type="sourceTagType(scope.row.source)" size="small">{{ scope.row.sourceLabel }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="说明" min-width="150">
          <template #default="scope">
            <div class="df-vars__desc">{{ scope.row.description || "-" }}</div>
            <div v-if="scope.row.expression" class="df-vars__expr">
              引用写法 <code>{{ scope.row.expression }}</code>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="示例值" min-width="140">
          <template #default="scope">
            <el-tooltip v-if="hasSample(scope.row as ContextVarItem)" placement="top" popper-class="df-vars__value-tip">
              <template #content>
                <span class="df-vars__value-full">{{ sampleTip(scope.row as ContextVarItem) }}</span>
              </template>
              <span class="df-vars__value">{{ shortText(sampleText(scope.row as ContextVarItem)) }}</span>
            </el-tooltip>
            <span v-else class="df-vars__muted">-</span>
          </template>
        </el-table-column>
      </el-table>

      <div v-else class="df-vars__empty">
        暂无上下文变量：可由试运行入参、常量输入节点、变量输出节点或接口入参定义产生，系统变量在运行时自动注入。
      </div>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { ElMessage } from "element-plus";
import { Icon } from "@iconify/vue/offline";
import type { ContextVarItem, ContextVarSource } from "../utils/contextVars";

/**
 * 上下文变量面板：按来源展示变量通道的全部变量（系统变量、接口入参定义、试运行入参、
 * 设置变量节点、常量数据节点、试运行快照），供编排时引用与「接口输出」返回变量选择。
 */
defineOptions({ name: "ContextVarsDrawer" });

const props = withDefaults(
  defineProps<{
    /** 是否显示 */
    modelValue: boolean;
    /** 变量清单 */
    variables: ContextVarItem[];
    /** 场景（影响入口说明文案） */
    scene?: DataFlowOwnerType;
  }>(),
  { scene: "API" }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: boolean): void;
}>();

const isApiScene = computed(() => props.scene !== "TASK");

const SOURCE_TAG_TYPES: Record<ContextVarSource, "primary" | "success" | "warning" | "info"> = {
  system: "info",
  apiParam: "warning",
  input: "success",
  setVar: "primary",
  const: "success",
  runtime: "info"
};

const sourceTagType = (source: ContextVarSource) => SOURCE_TAG_TYPES[source] ?? "info";

/** 值文本（对象按 JSON 展示） */
const textOf = (value: unknown): string => {
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
};

const hasExample = (row: ContextVarItem): boolean => row.example !== undefined && row.example !== null;
const hasActual = (row: ContextVarItem): boolean => row.value !== undefined && row.value !== null;

/** 是否可展示示例值（声明示例优先，回落试运行实际值） */
const hasSample = (row: ContextVarItem): boolean => hasExample(row) || hasActual(row);

/** 单元格展示值：静态示例优先，缺省回落试运行实际值 */
const sampleText = (row: ContextVarItem): string => textOf(hasExample(row) ? row.example : row.value);

/** tooltip：两个来源并存时分行标注 */
const sampleTip = (row: ContextVarItem): string => {
  const lines: string[] = [];
  if (hasExample(row)) lines.push(`示例：${textOf(row.example)}`);
  if (hasActual(row)) lines.push(`试运行：${textOf(row.value)}`);
  return lines.join("\n");
};

/** 列表内截断，完整值走 tooltip */
const shortText = (text: string): string => (text.length > 40 ? `${text.slice(0, 40)}…` : text);

const copyName = async (name: string) => {
  try {
    await navigator.clipboard.writeText(name);
    ElMessage.success(`已复制：${name}`);
  } catch {
    ElMessage.warning("复制失败，请手动选择复制");
  }
};
</script>

<style scoped lang="scss">
.df-vars {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.df-vars__intro-text {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  line-height: 1.6;
}

.df-vars__intro code,
.df-vars__expr code {
  padding: 1px 4px;
  font-family: Consolas, Monaco, monospace;
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9, #ecf5ff);
  border-radius: 3px;
}

.df-vars__table {
  width: 100%;
}

.df-vars__name {
  display: inline-flex;
  gap: 2px;
  align-items: center;
}

.df-vars__name code {
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
  color: var(--el-text-color-primary);
  word-break: break-all;
}

.df-vars__type {
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
  line-height: 1.45;
  color: var(--el-text-color-secondary);
  word-break: break-all;
}

.df-vars__copy {
  width: 22px;
  height: 22px;
  padding: 0;
  color: var(--el-text-color-secondary);

  &:hover {
    color: var(--el-color-primary);
  }
}

.df-vars__desc {
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-regular);
  word-break: break-word;
}

.df-vars__expr {
  margin-top: 2px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.df-vars__value {
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
  color: var(--el-text-color-regular);
  word-break: break-all;
}

.df-vars__muted {
  color: var(--el-text-color-secondary);
}

.df-vars__empty {
  padding: 32px 0;
  font-size: 12px;
  line-height: 1.7;
  color: var(--el-text-color-secondary);
  text-align: center;
}
</style>

<style lang="scss">
/* 快照值 tooltip：长文案必须换行（全局注入，勿放 scoped） */
.df-vars__value-tip {
  max-width: 420px;
}

.df-vars__value-tip .df-vars__value-full {
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
