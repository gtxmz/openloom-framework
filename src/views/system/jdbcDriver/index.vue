<template>
  <div class="table-box">
    <ProTable
      ref="proTableRef"
      generic="JdbcDriver"
      :columns="columns"
      :pagination="false"
      :request-api="jdbcDriverApi().getList"
      :tool-button="['refresh']"
    >
      <template #tableHeader>
        <el-tooltip :enterable="false" content="上传驱动" effect="dark" placement="top">
          <el-button circle plain type="primary" @click="openDialog('upload')">
            <Icon icon="ep:upload" width="20" />
          </el-button>
        </el-tooltip>
      </template>
      <template #operation="scope">
        <el-button class="minBtn" icon="View" link type="info" @click="openDialog('view', scope.row)" />
        <el-button class="minBtn" icon="Edit" link type="primary" @click="openDialog('update', scope.row)" />
        <el-popconfirm
          :hide-after="0"
          :title="`确定删除驱动[${scope.row.name}]？`"
          width="220"
          @confirm="deleteDriver(scope.row.id)"
        >
          <template #reference>
            <el-button
              :loading="deletingId === scope.row.id"
              class="minBtn"
              icon="Delete"
              link
              type="danger"
            />
          </template>
        </el-popconfirm>
      </template>
    </ProTable>
    <JdbcDriverDialog ref="dialogRef" @on-data-change="reload" />
  </div>
</template>

<script lang="tsx" setup>
import { reactive, ref } from "vue";
import { ElMessage } from "element-plus";
import { Icon } from "@iconify/vue/offline";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { jdbcDriverApi } from "@/api/modules/system/jdbcDriver";
import JdbcDriverDialog from "./driverDialog.vue";

defineOptions({ name: "JdbcDriver" });

const proTableRef = ref<ProTableInstance>();
const dialogRef = ref<InstanceType<typeof JdbcDriverDialog>>();
const deletingId = ref("");
const togglingId = ref("");

const formatSize = (size?: string | number) => {
  const bytes = Number(size ?? 0);
  if (!bytes) {
    return "--";
  }
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(2)} KB`;
  }
  return `${bytes} 字节`;
};

const columns = reactive<ColumnProps<JdbcDriver>[]>([
  { prop: "name", label: "驱动名称", minWidth: 180, search: { el: "input" } },
  {
    prop: "configId",
    label: "数据库类型",
    minWidth: 150,
    search: { el: "select", props: { placeholder: "请选择类型" } },
    fieldNames: { label: "dbTypeName", value: "id" },
    isFilterEnum: false,
    enum: () => jdbcDriverApi().getTypes(),
    render: scope => <span>{scope.row.dbTypeName || "--"}</span>
  },
  {
    prop: "driverClassName",
    label: "默认驱动类",
    minWidth: 240,
    showOverflowTooltip: true
  },
  {
    prop: "fileCount",
    label: "文件数",
    width: 90,
    render: scope => <span>{scope.row.fileCount ?? 0}</span>
  },
  {
    prop: "classNames",
    label: "驱动类数",
    width: 90,
    render: scope => <span>{scope.row.classNames?.length ?? 0}</span>
  },
  {
    prop: "driverVersion",
    label: "版本",
    width: 120,
    render: scope => <span>{scope.row.driverVersion || "--"}</span>
  },
  {
    prop: "totalSize",
    label: "大小",
    width: 100,
    render: scope => <span>{formatSize(scope.row.totalSize)}</span>
  },
  {
    prop: "enable",
    label: "状态",
    width: 90,
    render: scope => (
      <el-popconfirm
        title={`确定${scope.row.enable ? "停用" : "启用"}驱动[${scope.row.name}]？`}
        onConfirm={() => toggleEnable(scope.row)}
        width={220}
        hide-after={0}
      >
        {{
          reference: () => (
            <el-switch
              model-value={scope.row.enable}
              loading={togglingId.value === scope.row.id}
              active-value={true}
              inactive-value={false}
            />
          )
        }}
      </el-popconfirm>
    )
  },
  { prop: "createTime", label: "创建时间", width: 170 },
  { prop: "operation", label: "操作", width: 100, fixed: "right" }
]);

const reload = () => {
  proTableRef.value?.getTableList();
};

const openDialog = (mode: "upload" | "update" | "view", row?: JdbcDriver) => {
  dialogRef.value?.acceptParams(mode, row);
};

const toggleEnable = (row: JdbcDriver) => {
  if (!row.id) {
    return;
  }
  togglingId.value = row.id;
  jdbcDriverApi()
    .enable(row.id, !row.enable)
    .then(() => {
      row.enable = !row.enable;
      ElMessage.success("操作成功");
    })
    .finally(() => (togglingId.value = ""));
};

const deleteDriver = (id?: string) => {
  if (!id) {
    return;
  }
  deletingId.value = id;
  jdbcDriverApi()
    .delete(id)
    .then(() => {
      ElMessage.success("删除成功");
      reload();
    })
    .finally(() => (deletingId.value = ""));
};
</script>
<style lang="scss" scoped></style>
