<template>
  <div class="table-box">
    <ProTable
      ref="proTableRef"
      :columns="columns"
      :pagination="false"
      :request-api="datasourceApi().getList"
      :tool-button="['refresh']"
    >
      <!-- 表格 header 按钮 -->
      <template #tableHeader>
        <el-button circle plain type="primary" @click="openDialog()">
          <Icon icon="ep:plus" width="20" />
        </el-button>
      </template>
      <!-- 表格 操作 -->
      <template #operation="scope">
        <el-button class="minBtn" icon="View" link type="info" @click="openDialog('view', scope.row)" />
        <el-button
          :disabled="scope.row.buildIn"
          class="minBtn"
          icon="Edit"
          link
          type="primary"
          @click="openDialog('update', scope.row)"
        />
        <el-popconfirm
          :hide-after="0"
          :title="`确定删除数据源[${scope.row.name}]？`"
          width="200"
          @confirm="deleteDs(scope.row.id)"
        >
          <template #reference>
            <el-button
              :disabled="scope.row.buildIn"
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
    <DataSourceDialog ref="dataSourceDialogRef" @on-data-change="reload" />
  </div>
</template>
<script lang="tsx" setup>
import ProTable from "@/components/ProTable/index.vue";
import { datasourceApi } from "@/api/modules/system/datasource";
import { onMounted, reactive, ref } from "vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import DataSourceDialog from "./dsDialog.vue";
import { Icon } from "@iconify/vue/offline";

//ProTable 实例
const proTableRef = ref<ProTableInstance>();
const dataSourceConfigs = ref<DataSourceConfig[]>();
const dataSourceDialogRef = ref<InstanceType<typeof DataSourceDialog>>();
const columns = reactive<ColumnProps<DataSource>[]>([
  { type: "index", label: "序号", width: 80 },
  { prop: "name", label: "数据源名称", minWidth: 100 },
  //同一方言可对应多个类型（如 SAP HANA 借用 ORACLE），展示名由后端按类型配置ID解析，不能再按 dbType 反查
  { prop: "dbTypeName", label: "数据库类型", minWidth: 180 },
  {
    prop: "driverClassName",
    label: "驱动",
    minWidth: 200,
    showOverflowTooltip: true,
    render: scope => <span>{scope.row.driverName || scope.row.driverClassName}</span>
  },
  {
    prop: "defaults",
    label: "默认数据源",
    width: 100,
    render: scope => {
      return <el-switch model-value={scope.row.defaults} active-value={true} inactive-value={false} disabled />;
    }
  },
  {
    prop: "buildIn",
    label: "内置数据源",
    width: 100,
    render: scope => {
      return <el-switch model-value={scope.row.buildIn} active-value={true} inactive-value={false} disabled />;
    }
  },
  {
    prop: "untransaction",
    label: "事务排除",
    width: 100,
    render: scope => {
      return <el-switch model-value={scope.row.untransaction} active-value={true} inactive-value={false} disabled />;
    }
  },
  {
    prop: "enable",
    label: "启用",
    width: 100,
    render: scope => {
      return (
        <el-popconfirm
          title={`确定${scope.row.enable ? "停用" : "启用"}数据源[${scope.row.name}]？`}
          onConfirm={() => changeEnable(scope.row)}
          width={200}
          hide-after={0}
          disabled={scope.row.buildIn}
        >
          {{
            //插槽内容
            reference: () => (
              <el-switch model-value={scope.row.enable} active-value={true} inactive-value={false} disabled={scope.row.buildIn} />
            )
          }}
        </el-popconfirm>
      );
    }
  },
  { prop: "idleConnections", label: "空闲连接数", width: 100 },
  { prop: "activeConnections", label: "活动连接数", width: 100 },
  { prop: "threadsAwaitingConnection", label: "等待连接数", width: 100 },
  { prop: "totalConnections", label: "总连接数", width: 100 },
  { prop: "operation", label: "操作", width: 100, fixed: "right" }
]);
const deletingId = ref<string>("");
const changingEnableId = ref<string>("");
const deleteDs = (id?: string) => {
  if (id) {
    deletingId.value = id;
    datasourceApi()
      .delete(id)
      .then(() => {
        deletingId.value = "";
        proTableRef.value?.getTableList();
      })
      .catch(() => (deletingId.value = ""));
  }
};
const changeEnable = (row: DataSource) => {
  if (row) {
    changingEnableId.value = row.id!;
    if (row.enable) {
      datasourceApi()
        .stop(row.id!)
        .then(() => {
          row.enable = false;
          changingEnableId.value = "";
        })
        .catch(() => (changingEnableId.value = ""));
    } else {
      datasourceApi()
        .start(row.id!)
        .then(() => {
          row.enable = true;
          changingEnableId.value = "";
        })
        .catch(() => (changingEnableId.value = ""));
    }
  }
};
const reload = () => {
  proTableRef.value?.getTableList();
};
const openDialog = (mode: OpenDialogType = "add", row: DataSource = {} as DataSource) => {
  dataSourceDialogRef.value?.acceptParams(mode, dataSourceConfigs.value, row);
};
onMounted(() => {
  datasourceApi()
    .getDataSourceConfigs()
    .then(res => {
      dataSourceConfigs.value = res.data;
    });
});
</script>
<style lang="scss" scoped></style>
