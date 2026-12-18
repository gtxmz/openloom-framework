<template>
  <div class="http-header">
    <el-table :border="false" :data="optionList" :style="{ width: '100%' }">
      <el-table-column align="center" label="显示值" prop="label">
        <template #default="scope">
          <el-input v-model="scope.row.label" :disabled="disabled" placeholder="请输入显示值" />
        </template>
      </el-table-column>
      <el-table-column align="center" label="实际值" prop="value">
        <template #default="scope">
          <el-input v-model="scope.row.value" :disabled="disabled" placeholder="请输入实际值" />
        </template>
      </el-table-column>
      <el-table-column align="right" width="80">
        <template #header>
          <el-button :disabled="disabled" circle @click="addRow()">
            <Icon icon="ep:plus" width="18" />
          </el-button>
        </template>
        <template #default="scope">
          <el-button :disabled="disabled" circle icon="Delete" type="danger" @click="handleDelete(scope.$index, scope.row)" />
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>
<script lang="ts" setup>
import { Icon } from "@iconify/vue/offline";

const { disabled = false } = defineProps<{ disabled?: boolean }>();
const optionList = defineModel<OptionType[]>({ default: () => [] });
const addRow = () => {
  if (!optionList.value) {
    optionList.value = [];
  }
  optionList.value.push({ label: "", value: "" });
};
const handleDelete = (index: number, _: any) => {
  optionList.value.splice(index, 1);
};
</script>
<style lang="scss" scoped>
.http-header {
  width: 100%;
  border: 1px solid #dcdfe6;
  border-radius: 5px;
  overflow: hidden;
}
:deep(.is-leaf.el-table__cell) {
  padding: 0;
}
.el-form-item.is-error .http-header {
  border-color: #f56c6c; /* 校验失败的红框 */
}
</style>
