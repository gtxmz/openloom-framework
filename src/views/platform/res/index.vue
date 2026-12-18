<template>
  <div class="main-box">
    <el-col :span="8">
      <TreeFilter :data="resTreeData" :loading="resTreeDataLoading" default-value="" label="name" @change="onChange" />
    </el-col>
    <el-col :span="16">
      <div class="table-box">
        <ProTable ref="proTableRef" :columns="columns" :init-param="initParam" :request-api="resApi().getResList" :default-sort="{ prop: 'sort', order: 'ascending' }">
          <!--表格 header 按钮 -->
          <template #tableHeader="scope">
            <el-button v-auth="PERMS.RES_EDIT" circle plain type="primary" @click="openDialog('add', { parentId: initParam.resId })">
              <Icon icon="ep:plus" width="20" />
            </el-button>
            <el-popconfirm title="确定删除选中资源？" width="200" @confirm="batchDelete(scope.selectedListIds)">
              <template #reference>
                <span class="ml12">
                  <el-button v-auth="PERMS.RES_DELETE" :disabled="!scope.isSelected" circle plain type="danger">
                    <Icon icon="ep:delete" width="20" />
                  </el-button>
                </span>
              </template>
            </el-popconfirm>
          </template>
          <!--表格操作 -->
          <template #operation="scope">
            <el-button v-auth="PERMS.RES_LIST" class="minBtn" icon="View" link type="info" @click="openDialog('view', scope.row)"/>
            <el-button v-auth="PERMS.RES_EDIT" class="minBtn" icon="Edit" link type="primary" @click="openDialog('update', scope.row)"/>
            <el-popconfirm :hide-after="0" :title="`确定删除资源[${scope.row.name}]？`" width="200" @confirm="batchDelete(!!scope.row.id ? [scope.row.id] : [])"
            >
              <template #reference>
                <span class="minBtn">
                  <el-button v-auth="PERMS.RES_DELETE" :loading="!!scope.row.id && deletingIds.indexOf(scope.row.id) > -1" icon="Delete" link type="danger"/>
                </span>
              </template>
            </el-popconfirm>
          </template>
        </ProTable>
        <ResDialog ref="resDialogRef" @on-data-change="mittBus.emit('resChange')" />
      </div>
    </el-col>
  </div>
</template>
<script lang="tsx" setup>
import { onMounted, reactive, ref } from "vue";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import TreeFilter from "@/components/TreeFilter/index.vue";
import { resApi } from "@/api/modules/platform/res";
import ResDialog from "@/views/platform/res/resDialog.vue";
import { ElMessage } from "element-plus";
import { ResType } from "@/typings/platform/res";
import { hasPerms, PERMS } from "@/utils/perms";
import { Icon } from "@iconify/vue/dist/offline";
import { SUPER_ADMIN } from "@/config";
import mittBus from "@/utils/mittBus";

const initParam = reactive({
  resId: ""
});
const changingGlobalId = ref<string | undefined>("");
//表格配置项
const columns = reactive<ColumnProps<ResType>[]>([
  { type: "selection", fixed: "left", width: 50 },
  { prop: "code", label: "资源编码", width: 120, search: { el: "input" }, changeSortable: true },
  { prop: "name", label: "资源名称", minWidth: 120, search: { el: "input" }, changeSortable: true },
  {
    prop: "global",
    label: "全局资源",
    width: 120,
    search: { el: "select" },
    enum: [
      { label: "是", value: true },
      { label: "否", value: false }
    ],
    render: scope => {
      return (
        <el-popconfirm
          title={`确定将资源：${scope.row.code},${scope.row.name}设置为${scope.row.global ? "非全局" : "全局"}资源吗？`}
          onConfirm={() => changeGlobal(scope.row)}
          width={200}
          hide-after={0}
          disabled={!hasPerms(PERMS.RES_EDIT)}
        >
          {{
            //插槽内容
            reference: () => (
              <el-switch
                model-value={scope.row.global}
                active-value={true}
                inactive-value={false}
                loading={scope.row.id === changingGlobalId.value}
                disabled={!hasPerms(PERMS.RES_EDIT)}
              />
            )
          }}
        </el-popconfirm>
      );
    }
  },
  {
    prop: "enable",
    label: "启用",
    width: 80,
    search: { el: "select" },
    enum: [
      { label: "是", value: true },
      { label: "否", value: false }
    ],
    render: scope => {
      return (
        <el-popconfirm
          title={`确定${scope.row.enable ? "禁用" : "启用"}资源[${scope.row.name}]及其所有子资源？`}
          onConfirm={() => changeStatus(scope.row)}
          width={200}
          hide-after={0}
          disabled={!hasPerms(SUPER_ADMIN)}
        >
          {{
            //插槽内容
            reference: () => (
              <el-switch
                model-value={scope.row.enable}
                active-value={true}
                inactive-value={false}
                disabled={!hasPerms(SUPER_ADMIN)}
                loading={scope.row.id! === changingStatusId.value}
              />
            )
          }}
        </el-popconfirm>
      );
    }
  },
  { prop: "sort", label: "排序", width: 100, sortable: true },
  { prop: "operation", label: "操作", width: 100, fixed: "right" }
]);
const proTableRef = ref<ProTableInstance>();
const resDialogRef = ref<InstanceType<typeof ResDialog>>();
const resTreeData = ref<SimpleTreeType[]>([]);
const deletingIds = ref<string[]>([]);
const resTreeDataLoading = ref(false);
const changingStatusId = ref("");
//左侧资源树的选中项发生变化
const onChange = (value: string) => {
  //更新查询参数中的资源ID
  initParam.resId = value;
};
//点击了表格中全局资源的切换按钮
const changeGlobal = (row: ResType) => {
  changingGlobalId.value = row.id;
  resApi()
    .changeGlobal({ resId: row.id, global: !row.global })
    .then(() => {
      changingGlobalId.value = "";
      ElMessage.success("更新成功！");
      mittBus.emit("resChange");
    })
    .catch(() => (changingGlobalId.value = ""));
};
//获取左侧资源树的树形结构数据
const getFilterTreeData = async () => {
  resTreeDataLoading.value = true;
  resApi()
    .getSimpleTree()
    .then(res => {
      resTreeData.value = res.data;
      resTreeDataLoading.value = false;
    })
    .catch(() => (resTreeDataLoading.value = false));
};

//打开对话框（新增用户、查看用户、编辑用户）
const openDialog = (mode: OpenDialogType = "add", row: Partial<ResType> = {} as ResType) => {
  resDialogRef.value?.acceptParams(
    {
      form: row,
      dialog: {
        show: true,
        mode: mode
      }
    },
    resTreeData.value
  );
};
const batchDelete = (ids: string[]) => {
  deletingIds.value = ids;
  resApi()
    .deleteRes(ids)
    .then(() => {
      ElMessage.success("删除成功！");
      initParam.resId = "";
      mittBus.emit("resChange");
      deletingIds.value = [];
    })
    .catch(() => (deletingIds.value = []));
};
const changeStatus = (row: ResType) => {
  changingStatusId.value = row.id!;
  resApi()
    .changeStatus(row.id!, !row.enable)
    .then(() => {
      changingStatusId.value = "";
      ElMessage.success("更新成功");
      mittBus.emit("resChange");
    })
    .catch(() => (changingStatusId.value = ""));
};
onMounted(() => {
  getFilterTreeData();
  mittBus.on("resChange", () => {
    proTableRef.value?.getTableList();
    getFilterTreeData();
  });
});
</script>
<style lang="scss" scoped></style>
