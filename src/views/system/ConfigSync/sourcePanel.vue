<!-- 目标环境维护：测试区保存的正式区地址列表 -->
<template>
  <div class="source-panel">
    <ProTable ref="proTableRef" :columns="columns" :pagination="false" :request-api="fetchSources" :show-search="false">
      <template #tableHeader>
        <el-button type="primary" circle plain @click="openDialog()">
          <Icon icon="mdi:lan-connect" width="20" />
        </el-button>
      </template>
      <template #operation="scope">
        <el-button class="minBtn" icon="Edit" link type="primary" @click="openDialog(scope.row)" />
        <el-button class="minBtn" icon="Delete" link type="danger" @click="handleDelete(scope.row)" />
      </template>
    </ProTable>
    <sourceDialog ref="sourceDialogRef" @saved="onSaved" />
  </div>
</template>

<script lang="tsx" setup>
import { reactive, ref } from "vue";
import { ElMessageBox } from "element-plus";
import { Icon } from "@iconify/vue/dist/offline";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { configSyncApi } from "@/api/modules/system/configSync";
import sourceDialog from "./sourceDialog.vue";

const emits = defineEmits<{
  changed: [];
}>();

const proTableRef = ref<ProTableInstance>();
const sourceDialogRef = ref<InstanceType<typeof sourceDialog>>();

const fetchSources = () => configSyncApi().sources();

const columns = reactive<ColumnProps<ConfigSyncSource>[]>([
  { prop: "name", label: "环境名称", minWidth: 140 },
  { prop: "url", label: "环境地址", minWidth: 260, showOverflowTooltip: true },
  {
    prop: "innerNet",
    label: "传输",
    width: 130,
    render: scope => {
      if (/^https:\/\//i.test(scope.row.url)) {
        return <el-tag effect="plain" size="small" type="success">HTTPS</el-tag>;
      }
      return (
        <div class="transfer-cell">
          <el-tag effect="plain" size="small" type="warning">连接未加密</el-tag>
        </div>
      );
    }
  },
  {
    prop: "enable",
    label: "状态",
    width: 90,
    render: scope => {
      return <el-tag effect="light" size="small" type={scope.row.enable === false ? "info" : "success"}>{scope.row.enable === false ? "停用" : "启用"}</el-tag>;
    }
  },
  { prop: "remark", label: "备注", minWidth: 160, showOverflowTooltip: true },
  { prop: "operation", label: "操作", width: 100, fixed: "right" }
]);

const openDialog = (row?: ConfigSyncSource) => {
  sourceDialogRef.value?.acceptParams(row);
};

const onSaved = () => {
  proTableRef.value?.getTableList();
  emits("changed");
};

const handleDelete = (row: ConfigSyncSource) => {
  ElMessageBox.confirm(`确定删除目标环境[${row.name}]?`, "警告", {
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    type: "warning"
  }).then(() => {
    configSyncApi()
      .deleteSource(row.id!)
      .then(() => {
        proTableRef.value?.getTableList();
        emits("changed");
      });
  });
};

defineExpose({ refresh: () => proTableRef.value?.getTableList() });
</script>

<style lang="scss" scoped>
.transfer-cell {
  display: flex;
  align-items: center;
}
</style>
