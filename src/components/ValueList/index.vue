<template>
  <div class="list-component">
    <el-row style="width: 100%; padding: 3px" :style="list.length > 0 ? 'border-bottom: 1px solid #dcdfe6' : ''">
      <el-button :disabled="disabled" circle @click="addRow()" style="margin-left: auto">
        <Icon icon="ep:plus" width="18" />
      </el-button>
    </el-row>
    <el-scrollbar :max-height="maxHeight">
      <div :style="list.length > 0 ? 'padding: 5px 0 0 5px' : 'padding-left: 5px'">
        <template v-for="(value, index) in list" :key="index">
          <div style="display: inline-flex; width: 100%; margin-bottom: 5px">
            <el-input v-model="list[index]" :disabled="disabled" />
            <el-button
              :disabled="disabled"
              circle
              icon="Delete"
              type="danger"
              @click="handleDelete(index, value)"
              style="margin-left: 5px"
            />
          </div>
        </template>
      </div>
    </el-scrollbar>
  </div>
</template>
<script lang="ts" setup>
import { Icon } from "@iconify/vue/offline";

const { disabled = false, maxHeight = 100 } = defineProps<{ disabled?: boolean; maxHeight?: number }>();
const list = defineModel<string[]>({ default: () => [] });
const addRow = () => {
  if (!list.value) {
    list.value = [];
  }
  list.value.push("");
};
const handleDelete = (index: number, _: any) => {
  list.value.splice(index, 1);
};
</script>
<style lang="scss" scoped>
.list-component {
  width: 100%;
  border: 1px solid #dcdfe6;
  border-radius: 5px;
  overflow: hidden;
}
:deep(.is-leaf.el-table__cell) {
  padding: 0;
}
:deep(.el-input) {
  width: calc(100% - 45px) !important;
}
.el-form-item.is-error .list-component {
  border-color: #f56c6c; /* 校验失败的红框 */
}
</style>
