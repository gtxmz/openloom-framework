<template>
  <div class="kv-editor">
    <div v-for="(item, index) in rows" :key="index" class="kv-row">
      <!-- 键：普通输入（参数名不做表达式解析） -->
      <el-input
        class="kv-key"
        :model-value="item.key"
        placeholder="参数名"
        :disabled="disabled"
        @update:model-value="onKeyInput(index, $event)"
      />
      <!-- 值：表达式输入，支持 ${组件ID} 占位符候选 -->
      <ExpressionInput
        class="kv-value"
        :model-value="item.value"
        :fields="valueFields"
        prefix="${"
        suffix="}"
        :placeholder="placeholder"
        :disabled="disabled"
        :show-validate="false"
        :rows="1"
        resize="none"
        @update:model-value="onValueInput(index, $event)"
      />
      <span class="kv-actions">
        <el-tooltip content="上移" placement="top" :enterable="false">
          <el-button text size="small" :disabled="disabled || index === 0" @click="moveRow(index, -1)">
            <el-icon><ArrowUp /></el-icon>
          </el-button>
        </el-tooltip>
        <el-tooltip content="下移" placement="top" :enterable="false">
          <el-button text size="small" :disabled="disabled || index === rows.length - 1" @click="moveRow(index, 1)">
            <el-icon><ArrowDown /></el-icon>
          </el-button>
        </el-tooltip>
        <el-tooltip content="删除该参数" placement="top" :enterable="false">
          <el-button text type="danger" size="small" :disabled="disabled" @click="removeRow(index)">
            <el-icon><Delete /></el-icon>
          </el-button>
        </el-tooltip>
      </span>
    </div>
    <el-button type="primary" text size="small" :disabled="disabled" @click="addRow">
      <el-icon><Plus /></el-icon>
      添加参数
    </el-button>
  </div>
</template>

<script lang="ts" setup>
/**
 * 键值对编辑器
 * <p>请求体等场景的 key/value 列表编辑：键用普通输入框，值用表达式输入框，
 * 支持 `${组件ID}` 占位符候选（候选来自 valueFields）；可增删行、上下移动。</p>
 * <p>与 ExpressionInput 的配合说明：占位符模式的前缀取 "${"（而非 "$"），
 * 因为内核把 prefix 当作完整的起始标记，token 从前缀之后开始；若用 "$"，
 * 前缀后的 "{" 会被算进关键字，导致组件 ID 候选无法命中。</p>
 */
import { computed } from "vue";
import { ArrowDown, ArrowUp, Delete, Plus } from "@element-plus/icons-vue";
import ExpressionInput from "@/components/ExpressionInput/ExpressionInput.vue";
import type { ExpressionFieldOption } from "@/components/ExpressionInput/expressionInput";

defineOptions({ name: "KvEditor" });

/** 单行键值对 */
interface KvRow {
  /** 参数名 */
  key: string;
  /** 参数值（可含 ${组件ID} 占位符） */
  value: string;
}

const props = withDefaults(
  defineProps<{
    /** 键值对数据（v-model，父组件可传空数组） */
    modelValue?: KvRow[];
    /** 「值」输入的候选字段（如当前页面组件的 `${组件ID}` 候选） */
    valueFields?: ExpressionFieldOption[];
    /** 「值」输入占位提示 */
    placeholder?: string;
    /** 是否禁用编辑与增删 */
    disabled?: boolean;
  }>(),
  {
    modelValue: () => [],
    valueFields: () => [],
    placeholder: "参数值",
    disabled: false
  }
);

const emit = defineEmits<{
  /** 键值对变化（始终回传新数组，避免外部直接改动 props） */
  (e: "update:modelValue", value: KvRow[]): void;
}>();

/** 当前行数据（不直接改动 props） */
const rows = computed<KvRow[]>(() => props.modelValue ?? []);

/**
 * 回传新的行数组
 *
 * @param next 新的键值对数组
 */
function emitRows(next: KvRow[]) {
  emit("update:modelValue", next);
}

/**
 * 复制全部行（浅拷贝，避免外部数组被就地修改）
 *
 * @returns 行数组副本
 */
function cloneRows(): KvRow[] {
  return rows.value.map(row => ({ key: row.key, value: row.value }));
}

/**
 * 更新某行的部分字段
 *
 * @param index 行下标
 * @param patch 需要覆盖的字段
 */
function updateRow(index: number, patch: Partial<KvRow>) {
  const next = cloneRows();
  const target = next[index];
  if (!target) return;
  next[index] = { ...target, ...patch };
  emitRows(next);
}

/**
 * 键输入
 *
 * @param index 行下标
 * @param value 新的参数名
 */
function onKeyInput(index: number, value: string) {
  updateRow(index, { key: value });
}

/**
 * 值输入
 *
 * @param index 行下标
 * @param value 新的参数值
 */
function onValueInput(index: number, value: string) {
  updateRow(index, { value });
}

/** 追加一行空键值对 */
function addRow() {
  emitRows([...cloneRows(), { key: "", value: "" }]);
}

/**
 * 删除某行
 *
 * @param index 行下标
 */
function removeRow(index: number) {
  const next = cloneRows();
  next.splice(index, 1);
  emitRows(next);
}

/**
 * 上移/下移某行
 *
 * @param index 行下标
 * @param offset 位移（-1 上移，1 下移）
 */
function moveRow(index: number, offset: -1 | 1) {
  const target = index + offset;
  const next = cloneRows();
  if (target < 0 || target >= next.length) return;
  [next[index], next[target]] = [next[target], next[index]];
  emitRows(next);
}
</script>

<style lang="scss" scoped>
.kv-editor {
  width: 100%;

  .kv-row {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin-bottom: 8px;

    .kv-key,
    .kv-value {
      flex: 1;
      min-width: 0;
    }

    /* 行操作按钮与 32px 输入框顶部对齐（表达式输入框略高，故顶部对齐更整齐） */
    .kv-actions {
      display: flex;
      flex: none;
      align-items: center;
      height: 32px;
    }
  }
}
</style>
