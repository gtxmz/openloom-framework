<template>
  <div class="table-box">
    <ProTable
      generic="FileProps"
      ref="proTableRef"
      :columns="columns"
      :request-api="fileApi().getList"
      :default-sort="{ prop: 'time', order: 'descending' }"
    >
      <!-- 表格操作 -->
      <template #operation="scope">
        <el-button
          v-auth="PERMS.FILE_DOWNLOAD"
          class="minBtn"
          icon="Download"
          link
          type="primary"
          @click="download(scope.row.id)"
        />
        <el-button v-auth="'*'" class="minBtn" icon="Delete" link type="danger" @click="deleteFile(scope.row)" />
      </template>
    </ProTable>
  </div>
</template>
<!--公司/租户管理-->
<script lang="tsx" setup>
import { getEnv } from "@/config/env";
import ProTable from "@/components/ProTable/index.vue";
import { reactive, ref } from "vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { fileApi } from "@/api/modules/platform/file";
import { downloadFile } from "@/utils/networkUtil";
import { ElMessage, ElMessageBox } from "element-plus";
import { PERMS } from "@/utils/perms";

const proTableRef = ref<ProTableInstance>();
const columns = reactive<ColumnProps<FileProps>[]>([
  {
    prop: "id",
    label: "文件ID",
    width: 180,
    search: { el: "input" }
  },
  {
    prop: "fileName",
    label: "文件名称",
    width: 150,
    search: { el: "input" }
  },
  {
    prop: "path",
    label: "文件路径",
    minWidth: 120,
    search: { el: "input" }
  },
  {
    prop: "size",
    label: "文件大小",
    sortable: true,
    width: 130,
    search: { el: "input-number-range" },
    render: scope => {
      return <span>{getFileSizeStr(scope.row.size)}</span>;
    }
  },
  {
    prop: "hash",
    label: "哈希(md5)",
    width: 300,
    search: { el: "input" }
  },
  {
    prop: "user",
    label: "上传人",
    width: 160,
    search: { el: "input" }
  },
  {
    prop: "time",
    label: "上传时间",
    sortable: true,
    width: 160,
    search: {
      el: "date-picker",
      span: 2,
      props: { type: "datetimerange", valueFormat: "YYYY-MM-DD HH:mm:ss" }
    }
  },
  { prop: "operation", label: "操作", width: 100, fixed: "right" }
]);

const getFileSizeStr = (size: number | undefined) => {
  if (size === void 0) {
    return "--";
  }
  if (size > 1024 * 1024 * 1024) {
    return `${(size / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  } else if (size > 1024 * 1024) {
    return `${(size / (1024 * 1024)).toFixed(2)} MB`;
  } else if (size > 1024) {
    return `${(size / 1024).toFixed(2)} KB`;
  } else {
    return `${size} 字节`;
  }
};

const download = (fileId: string) => {
  const url = getEnv("VITE_API_URL") + "/file/get?attachment=true&id=" + fileId;
  downloadFile(url, null);
};

const deleteFile = (fileData: FileProps) => {
  ElMessageBox.confirm(`确定删除文件[${fileData.fileName}]?删除可能导致系统异常`, "警告", {
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    type: "error"
  }).then(() => {
    fileApi()
      .deleteFile(fileData.id)
      .then(() => {
        ElMessage.success("删除成功！");
        proTableRef.value?.getTableList();
      });
  });
};
</script>
<style lang="scss" scoped></style>
