<template>
  <div class="main-box">
    <el-col :span="8">
      <TreeFilter :data="deptTreeData" :loading="deptTreeDataLoading" default-value="" label="name" @change="onChange" />
    </el-col>
    <el-col :span="16">
      <div class="table-box">
        <ProTable
          ref="proTableRef"
          :columns="columns"
          :init-param="initParam"
          :request-api="deptApi().getPostList"
          :default-sort="{ prop: 'sort', order: 'ascending' }"
        >
          <!--表格 header 按钮 -->
          <template #tableHeader="scope">
            <el-button
              v-auth="PERMS.DEPT_EDIT"
              :disabled="!canOpenDialog"
              circle
              plain
              type="primary"
              @click="openDialog('add', { parentId: initParam.deptId })"
            >
              <Icon icon="mdi:home-group-plus" width="20" />
            </el-button>
            <el-popconfirm
              title="该操作将同时删除被选择部门的所有子部门，确认删除选中的部门？"
              width="250"
              @confirm="batchDelete(scope.selectedListIds)"
            >
              <template #reference>
                <span class="ml12">
                  <el-button v-auth="PERMS.DEPT_DELETE" :disabled="!scope.isSelected" circle plain type="danger">
                    <Icon icon="ep:delete" width="20" />
                  </el-button>
                </span>
              </template>
            </el-popconfirm>
          </template>
          <!--表格操作 -->
          <template #operation="scope">
            <el-button
              v-auth="PERMS.DEPT_LIST"
              :disabled="!canOpenDialog"
              class="minBtn"
              icon="View"
              link
              type="info"
              @click="openDialog('view', scope.row)"
            />
            <el-button
              v-auth="PERMS.DEPT_EDIT"
              :disabled="!canOpenDialog"
              class="minBtn"
              icon="Edit"
              link
              type="primary"
              @click="openDialog('update', scope.row)"
            />
            <el-popconfirm
              :hide-after="0"
              :title="`确定删除部门[${scope.row.code},${scope.row.name}]？该操作将同时删除其所有子部门`"
              width="250"
              @confirm="batchDelete(scope.row.id ? [scope.row.id] : [])"
            >
              <template #reference>
                <span class="minBtn">
                  <el-button
                    v-auth="PERMS.DEPT_DELETE"
                    :loading="!!scope.row.id && deletingIds.indexOf(scope.row.id) > -1"
                    icon="Delete"
                    link
                    type="danger"
                  />
                </span>
              </template>
            </el-popconfirm>
          </template>
        </ProTable>
        <DeptDialog ref="deptDialogRef" @onDataChange="mittBus.emit('deptChange')" />
      </div>
    </el-col>
  </div>
</template>
<script lang="tsx" setup>
import { computed, onMounted, reactive, ref } from "vue";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import TreeFilter from "@/components/TreeFilter/index.vue";
import { menuApi } from "@/api/modules/system/menu";
import { deptApi } from "@/api/modules/platform/dept";
import { resApi } from "@/api/modules/platform/res";
import { ElMessage } from "element-plus";
import DeptDialog from "@/views/platform/dept/deptDialog.vue";
import { DeptType } from "@/typings/platform/dept";
import { hasPerms, PERMS } from "@/utils/perms";
import { Icon } from "@iconify/vue/dist/offline";
import { SUPER_ADMIN } from "@/config";
import mittBus from "@/utils/mittBus";

const initParam = reactive({
  deptId: ""
});
//表格配置项
const columns = reactive<ColumnProps<DeptType>[]>([
  { type: "selection", fixed: "left", width: 50 },
  { prop: "code", label: "部门编码", width: 120, search: { el: "input" }, changeSortable: true },
  { prop: "name", label: "部门名称", minWidth: 120, search: { el: "input" }, changeSortable: true },
  {
    prop: "type",
    label: "部门类型",
    width: 120,
    enum: [
      { label: "内部部门", value: "INTERNAL" },
      { label: "外部部门", value: "EXTERNAL" }
    ],
    search: { el: "select" },
    fieldNames: { label: "label", value: "value" }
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
          title={`确定${scope.row.enable ? "禁用" : "启用"}部门[${scope.row.name}]及其所有子部门？`}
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
                loading={scope.row.id === changingStatusId.value}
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
const deptDialogRef = ref<InstanceType<typeof DeptDialog>>();
const deptTreeData = ref<SimpleTreeType[]>([]);
const deletingIds = ref<string[]>([]);
const deptTreeDataLoading = ref(false);
const menuList = ref<SimpleMenu[]>([]);
const menuListLoading = ref(false);
const resList = ref<SimpleTreeType[]>([]);
const resListLoading = ref(false);
const changingStatusId = ref("");
const canOpenDialog = computed(() => {
  return !menuListLoading.value && !resListLoading.value;
});
const onChange = (value: string) => {
  initParam.deptId = value;
};
const changeStatus = async (row: DeptType) => {
  changingStatusId.value = row.id!;
  deptApi()
    .changeStatus(row.id!, !row.enable)
    .then(() => {
      changingStatusId.value = "";
      ElMessage.success("更新成功");
      mittBus.emit("deptChange");
    })
    .catch(() => (changingStatusId.value = ""));
};
const getFilterTreeData = async () => {
  deptTreeDataLoading.value = true;
  deptApi()
    .getSimpleTree()
    .then(res => {
      deptTreeData.value = res.data;
      deptTreeDataLoading.value = false;
    })
    .catch(() => (deptTreeDataLoading.value = false));
};
const getMenuData = () => {
  menuListLoading.value = true;
  menuApi()
    .getSimpleTree()
    .then(res => {
      menuList.value = res.data;
      menuListLoading.value = false;
    })
    .catch(() => (menuListLoading.value = false));
};
const getResData = () => {
  resListLoading.value = true;
  resApi()
    .getSimpleTree()
    .then(res => {
      resList.value = res.data;
      resListLoading.value = false;
    })
    .catch(() => (resListLoading.value = false));
};
//打开对话框（新增用户、查看用户、编辑用户）
const openDialog = (mode: OpenDialogType = "add", row: DeptType = {} as DeptType) => {
  deptDialogRef.value?.acceptParams(
    {
      form: row,
      dialog: {
        show: true,
        mode: mode
      }
    },
    {
      menuData: menuList.value,
      resData: resList.value,
      deptData: deptTreeData.value
    }
  );
};
const batchDelete = (ids: string[]) => {
  deletingIds.value = ids;
  deptApi()
    .deletePosts(ids)
    .then(() => {
      ElMessage.success("删除成功！");
      initParam.deptId = "";
      deletingIds.value = [];
      mittBus.emit("deptChange");
    })
    .catch(() => (deletingIds.value = []));
};
onMounted(() => {
  getFilterTreeData();
  getMenuData();
  getResData();
  mittBus.on("menuChange", () => getMenuData());
  mittBus.on("resChange", () => getResData());
  mittBus.on("deptChange", () => {
    proTableRef.value?.getTableList();
    getFilterTreeData();
  });
});
</script>
<style lang="scss" scoped></style>
