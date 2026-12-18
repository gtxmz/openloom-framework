<template>
  <div class="http-header">
    <el-table :border="false" :data="list" :style="{ width: '100%' }">
      <el-table-column align="center" label="名称" prop="key">
        <template #default="scope">
          <el-input v-model="scope.row.key" :disabled="disabled" placeholder="请输入名称" />
        </template>
      </el-table-column>
      <el-table-column align="center" label="值" prop="value">
        <template #default="scope">
          <el-input v-model="scope.row.value" :disabled="disabled" placeholder="请输入值" />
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
import { onMounted, ref, watch } from "vue";
import { Icon } from "@iconify/vue/offline";

const { disabled = false } = defineProps<{ disabled?: boolean }>();
const header = defineModel<Header>({ default: () => ({}) });
const list = ref<{ key: string; value: string }[]>([]);
const addRow = () => {
  list.value.push({ key: "", value: "" });
};
const handleDelete = (index: number, _: any) => {
  list.value.splice(index, 1);
};
watch(
  () => list.value,
  (newVal, _) => {
    let newHeader: Header = {};
    newVal.forEach((item, _) => {
      if (!item.key) {
        return;
      }
      if (newHeader.hasOwnProperty(item.key)) {
        if (Array.isArray(newHeader[item.key])) {
          if (!newHeader[item.key].includes(item.value)) {
            newHeader[item.key].push(item.value);
          }
        }
      } else {
        if (item.value) {
          newHeader[item.key] = [item.value];
        }
      }
    });
    header.value = newHeader;
  },
  { deep: true }
);
onMounted(() => {
  if (header.value === void 0) {
    return;
  }
  Object.keys(header.value).forEach(key => {
    let val = header.value[key];
    if (Array.isArray(val)) {
      val.forEach(item => {
        list.value.push({ key, value: item });
      });
    }
  });
});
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
