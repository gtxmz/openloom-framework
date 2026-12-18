<template>
  <div class="kv-table">
    <el-table :border="false" :data="rows" :row-class-name="rowClassName" style="width: 100%">
      <el-table-column label="名称" prop="key" min-width="140">
        <template #default="scope">
          <span class="kv-key-cell">
            <span v-if="isRequiredRow(scope.row as KvRow)" class="kv-required">*</span>
            <el-input v-model="scope.row.key" placeholder="名称" />
          </span>
        </template>
      </el-table-column>
      <el-table-column label="值" prop="value" min-width="180">
        <template #default="scope">
          <div class="kv-value-cell">
            <template v-if="scope.row.file">
              <el-tag class="kv-file-tag" type="info" size="small" :title="scope.row.file.name">
                {{ scope.row.file.name }}
              </el-tag>
              <el-button circle size="small" type="danger" icon="Close" title="清除文件" @click="clearFile(scope.$index)" />
            </template>
            <template v-else>
              <el-input v-model="scope.row.value" placeholder="值" />
              <el-button v-if="props.allowFile" circle size="small" icon="Paperclip" title="选择文件" @click="pickFile(scope.$index)" />
            </template>
          </div>
        </template>
      </el-table-column>
      <el-table-column align="right" width="80">
        <template #header>
          <el-button circle icon="Plus" @click="addRow()" />
        </template>
        <template #default="scope">
          <el-button circle icon="Delete" type="danger" @click="removeRow(scope.$index)" />
        </template>
      </el-table-column>
    </el-table>
    <input ref="fileInputRef" class="kv-file-input" type="file" @change="onFilePicked" />
  </div>
</template>
<script lang="ts" setup>
import { ref } from "vue";

/** 单值键值对行（动态接口调试参数编辑用） */
export interface KvRow {
  key: string;
  value: string;
  /** 选中的文件（form-data 值可选文件；与 value 互斥） */
  file?: File;
}

const props = withDefaults(defineProps<{ allowFile?: boolean; requiredKeys?: string[] }>(), {
  allowFile: false,
  requiredKeys: () => []
});

const rows = defineModel<KvRow[]>({ default: () => [] });

/** 是否已执行过校验（校验后命中行才标红，未校验不打扰） */
const validateChecked = ref(false);

/** 文件名选择用的隐藏 file 控件 */
const fileInputRef = ref<HTMLInputElement>();
/** 点击附件按钮时记录的目标行下标，供文件选择回调定位 */
let pendingFileRow = -1;

/** 是否存在"有值但未填名称"的行（value 或 file 有值而 key 为空） */
const isRowValueWithoutKey = (row: KvRow) =>
  !String(row.key ?? "").trim() && (Boolean(String(row.value ?? "").trim()) || Boolean(row.file));

/** 是否为必填参数行（按参数名匹配，用于星号标记） */
const isRequiredRow = (row: KvRow) => props.requiredKeys.includes(String(row.key ?? "").trim());

/** 校验后的无效行标 kv-invalid-row，名称输入框标红 */
const rowClassName = ({ row }: { row: KvRow }) =>
  validateChecked.value && isRowValueWithoutKey(row) ? "kv-invalid-row" : "";

/**
 * 执行校验：置标红态并返回首个错误消息（由使用方在发送/推算前调用）
 * @returns 首个错误消息；全部合法返回 null
 */
const validate = (): string | null => {
  validateChecked.value = true;
  if (rows.value.some(isRowValueWithoutKey)) {
    return "参数列表存在有值但未填写名称的项，请补全";
  }
  const keys = rows.value.map(row => String(row.key ?? "").trim()).filter(Boolean);
  const duplicated = keys.find((key, index) => keys.indexOf(key) !== index);
  if (duplicated) {
    return `参数名称[${duplicated}]重复`;
  }
  for (const requiredKey of props.requiredKeys) {
    const row = rows.value.find(item => String(item.key ?? "").trim() === requiredKey);
    if (!row || (!String(row.value ?? "").trim() && !row.file)) {
      return `参数[${requiredKey}]为必填项，请填写`;
    }
  }
  return null;
};

const addRow = () => {
  rows.value = [...rows.value, { key: "", value: "" }];
};

const removeRow = (index: number) => {
  const next = [...rows.value];
  next.splice(index, 1);
  rows.value = next;
};

/** 点击附件按钮：记录目标行并唤起文件选择 */
const pickFile = (index: number) => {
  pendingFileRow = index;
  fileInputRef.value?.click();
};

/** 文件选择回调：写入目标行并与文本值互斥 */
const onFilePicked = (e: Event) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  const row = pendingFileRow >= 0 ? rows.value[pendingFileRow] : undefined;
  if (file && row) {
    row.file = file;
    row.value = "";
  }
  pendingFileRow = -1;
  input.value = "";
};

/** 清除行内文件，恢复文本输入 */
const clearFile = (index: number) => {
  const row = rows.value[index];
  if (row) {
    row.file = undefined;
  }
};

defineExpose({ validate });
</script>
<style lang="scss" scoped>
.kv-table {
  width: 100%;
  border: 1px solid #dcdfe6;
  border-radius: 5px;
  overflow: hidden;

  :deep(.el-table .el-table__header th) {
    height: 36px !important;
    padding: 0;
    font-size: 13px;
  }

  :deep(.el-table .el-table__header th .cell) {
    display: flex;
    align-items: center;
    justify-content: flex-start;
    padding: 0 10px;
  }

  :deep(.el-table .el-table__header th.is-right .cell) {
    justify-content: flex-end;
  }
}

.kv-key-cell {
  display: flex;
  align-items: center;
  gap: 4px;

  .kv-required {
    flex-shrink: 0;
    color: var(--el-color-danger);
    line-height: 1;
  }

  :deep(.el-input) {
    flex: 1;
    min-width: 0;
  }
}

.kv-value-cell {
  display: flex;
  align-items: center;
  gap: 6px;

  :deep(.el-input) {
    flex: 1;
    min-width: 0;
  }
}

.kv-file-tag {
  min-width: 0;
  max-width: 100%;

  :deep(.el-tag__content) {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.kv-invalid-row .kv-key-cell :deep(.el-input__wrapper) {
  box-shadow: 0 0 0 1px var(--el-color-danger) inset;
}

.kv-file-input {
  display: none;
}
</style>
