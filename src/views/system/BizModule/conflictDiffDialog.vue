<template>
  <el-dialog v-model="visible" title="数据已被他人修改" width="860px" top="8vh" draggable destroy-on-close>
    <el-alert
      type="warning"
      :closable="false"
      show-icon
      title="下列字段你改过，但表单加载后已被他人保存。直接重提会覆盖对方的改动，请逐项对照后再决定。"
      class="diff-tip"
    />
    <el-table :data="items" border size="small" max-height="52vh">
      <el-table-column label="字段名" min-width="140" show-overflow-tooltip>
        <template #default="{ row }">{{ row.fieldName || row.fieldKey }}</template>
      </el-table-column>
      <el-table-column label="你改的值" min-width="220" show-overflow-tooltip>
        <template #default="{ row }">{{ formatValue(row.mine) }}</template>
      </el-table-column>
      <el-table-column label="当前值" min-width="220" show-overflow-tooltip>
        <template #default="{ row }">{{ formatValue(row.current) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="72" align="center">
        <template #default="{ row }">
          <el-button link type="primary" size="small" @click="copy2Clipboard(formatValue(row.mine))">复制</el-button>
        </template>
      </el-table-column>
    </el-table>
    <template #footer>
      <el-button @click="visible = false">稍后处理</el-button>
      <el-button type="primary" :disabled="items.length === 0" @click="fillMine">把我的值填回表单</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { copy2Clipboard } from "@/utils/clipboard";

defineOptions({ name: "ConflictDiffDialog" });

/** 冲突字段对照项：mine=重载前暂存的我的值，current=重载后拿到的数据库现值 */
interface ConflictDiffItem {
  fieldKey: string;
  fieldName?: string;
  mine: any;
  current: any;
}

const emit = defineEmits<{
  /** 用户选择把自己的值填回表单（载荷 key=列名，由调用方写入渲染器） */
  (e: "fill", data: Record<string, any>): void;
}>();

const visible = ref(false);
const items = ref<ConflictDiffItem[]>([]);

const acceptParams = (params: { items: ConflictDiffItem[] }) => {
  items.value = params.items;
  visible.value = true;
};

/** 子表明细与多选值是数组/对象，逐格展示没有意义，直接给 JSON */
function formatValue(value: any): string {
  if (value === null || value === undefined || value === "") return "（空）";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function fillMine() {
  const data: Record<string, any> = {};
  for (const item of items.value) data[item.fieldKey] = item.mine;
  emit("fill", data);
  visible.value = false;
}

defineExpose({ acceptParams });
</script>

<style scoped lang="scss">
.diff-tip {
  margin-bottom: 12px;
}
</style>
