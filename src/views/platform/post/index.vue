<template>
  <div class="main-box">
    <el-col :span="8">
      <TreeFilter :data="postTreeData" :loading="postTreeDataLoading" default-value="" label="name" @change="onChange" />
    </el-col>
    <el-col :span="16">
      <div class="table-box">
        <ProTable
          ref="proTableRef"
          :columns="columns"
          :init-param="initParam"
          :request-api="postApi().getPostList"
          :default-sort="{ prop: 'sort', order: 'ascending' }"
        >
          <!--表格 header 按钮 -->
          <template #tableHeader="scope">
            <el-button
              v-auth="PERMS.POST_EDIT"
              :disabled="!canOpenDialog"
              circle
              plain
              type="primary"
              @click="openDialog('add', { parentId: initParam.postId })"
            >
              <Icon icon="mdi:account-box-plus-outline" width="20" />
            </el-button>
            <el-popconfirm title="确定删除选中岗位？" width="200" @confirm="batchDelete(scope.selectedListIds)">
              <template #reference>
                <span class="ml12">
                  <el-button v-auth="PERMS.POST_DELETE" :disabled="!scope.isSelected" circle plain type="danger">
                    <Icon icon="ep:delete" width="20" />
                  </el-button>
                </span>
              </template>
            </el-popconfirm>
          </template>
          <!--表格操作 -->
          <template #operation="scope">
            <el-button
              v-auth="PERMS.POST_LIST"
              :disabled="!canOpenDialog"
              class="minBtn"
              icon="View"
              link
              type="info"
              @click="openDialog('view', scope.row)"
            />
            <el-button
              v-auth="PERMS.POST_EDIT"
              :disabled="!canOpenDialog"
              class="minBtn"
              icon="Edit"
              link
              type="primary"
              @click="openDialog('update', scope.row)"
            />
            <el-popconfirm
              :hide-after="0"
              :title="`确定删除岗位：${scope.row.code},${scope.row.name}？`"
              width="200"
              @confirm="batchDelete(!!scope.row.id ? [scope.row.id] : [])"
            >
              <template #reference>
                <span class="minBtn">
                  <el-button
                    v-auth="PERMS.POST_DELETE"
                    :loading="!!scope.row.id && deletingIds.indexOf(scope.row.id) > -1"
                    icon="Delete"
                    link
                    type="danger"
                  />
                </span>
              </template>
            </el-popconfirm>
            <el-tooltip :enterable="false" content="查看用户" placement="top">
              <el-button v-auth="PERMS.POST_LIST" icon="User" link type="warning" @click="handleUser(scope.row)" />
            </el-tooltip>
          </template>
        </ProTable>
        <PostDialog ref="postDialogRef" @on-data-change="mittBus.emit('postChange')" />
        <PostUserDialog ref="postUserDialogRef" />
      </div>
    </el-col>
  </div>
</template>
<script lang="tsx" setup>
import { computed, onMounted, reactive, ref } from "vue";
import { postApi } from "@/api/modules/platform/post";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { PostType } from "@/typings/platform/post";
import TreeFilter from "@/components/TreeFilter/index.vue";
import { SimpleRoleType } from "@/typings/platform/role";
import { menuApi } from "@/api/modules/system/menu";
import { deptApi } from "@/api/modules/platform/dept";
import { resApi } from "@/api/modules/platform/res";
import { roleApi } from "@/api/modules/platform/role";
import PostDialog from "@/views/platform/post/postDialog.vue";
import { ElMessage } from "element-plus";
import { hasPerms, PERMS } from "@/utils/perms";
import { Icon } from "@iconify/vue/dist/offline";
import { SUPER_ADMIN } from "@/config";
import mittBus from "@/utils/mittBus";
import PostUserDialog from "@/views/platform/post/postUserDialog.vue";

const initParam = reactive({
  postId: ""
});
//表格配置项
const columns = reactive<ColumnProps<PostType>[]>([
  { type: "selection", fixed: "left", width: 50 },
  { prop: "code", label: "岗位编码", width: 120, search: { el: "input" }, changeSortable: true },
  { prop: "name", label: "岗位名称", minWidth: 120, search: { el: "input" }, changeSortable: true },
  {
    prop: "type",
    label: "岗位类型",
    width: 120,
    enum: [
      { label: "内部岗位", value: "INTERNAL" },
      { label: "外部岗位", value: "EXTERNAL" }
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
          title={`确定${scope.row.enable ? "禁用" : "启用"}岗位[${scope.row.name}]及其所有子岗位？`}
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
  { prop: "operation", label: "操作", width: 120, fixed: "right" }
]);
const proTableRef = ref<ProTableInstance>();
const postDialogRef = ref<InstanceType<typeof PostDialog>>();
const postUserDialogRef = ref<InstanceType<typeof PostUserDialog>>();
const postTreeData = ref<SimpleTreeType[]>([]);
const deletingIds = ref<string[]>([]);
const postTreeDataLoading = ref(false);
const menuList = ref<SimpleMenu[]>([]);
const menuListLoading = ref(false);
const deptList = ref<SimpleTreeType[]>([]);
const deptListLoading = ref(false);
const resList = ref<SimpleTreeType[]>([]);
const resListLoading = ref(false);
const roleList = ref<SimpleRoleType[]>([]);
const roleListLoading = ref(false);
const changingStatusId = ref("");
const canOpenDialog = computed(() => {
  return !menuListLoading.value && !deptListLoading.value && !resListLoading.value && !roleListLoading.value;
});
const onChange = (value: string) => {
  initParam.postId = value;
};
const changeStatus = (row: PostType) => {
  postApi()
    .changeStatus(row.id!, !row.enable)
    .then(() => {
      changingStatusId.value = "";
      ElMessage.success("更新成功");
      mittBus.emit("postChange");
    })
    .catch(() => (changingStatusId.value = ""));
};
const getFilterTreeData = async () => {
  postTreeDataLoading.value = true;
  postApi()
    .getSimpleTree()
    .then(res => {
      postTreeData.value = res.data;
      postTreeDataLoading.value = false;
    })
    .catch(() => (postTreeDataLoading.value = false));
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
const getDeptData = () => {
  deptListLoading.value = true;
  deptApi()
    .getSimpleTree()
    .then(res => {
      deptList.value = res.data;
      deptListLoading.value = false;
    })
    .catch(() => (deptListLoading.value = false));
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
const getRoleData = () => {
  roleListLoading.value = true;
  roleApi()
    .getSimpleRoleList()
    .then(res => {
      roleList.value = res.data;
      roleListLoading.value = false;
    })
    .catch(() => (roleListLoading.value = false));
};
//打开对话框（新增用户、查看用户、编辑用户）
const openDialog = (mode: OpenDialogType = "add", row: PostType = {} as PostType) => {
  postDialogRef.value?.acceptParams(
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
      deptData: deptList.value,
      roleData: roleList.value,
      postData: postTreeData.value
    }
  );
};
const batchDelete = (ids: string[]) => {
  deletingIds.value = ids;
  postApi()
    .deletePosts(ids)
    .then(() => {
      ElMessage.success("删除成功！");
      initParam.postId = "";
      deletingIds.value = [];
      mittBus.emit("postChange");
    })
    .catch(() => (deletingIds.value = []));
};
const handleUser = (row: PostType) => {
  postUserDialogRef.value?.show(row.id!);
};
onMounted(() => {
  getFilterTreeData();
  getMenuData();
  getDeptData();
  getResData();
  getRoleData();
  mittBus.on("deptChange", () => getDeptData());
  mittBus.on("resChange", () => getResData());
  mittBus.on("roleChange", () => getRoleData());
  mittBus.on("menuChange", () => getMenuData());
  mittBus.on("postChange", () => {
    proTableRef.value?.getTableList();
    getFilterTreeData();
  });
});
</script>
<style lang="scss" scoped></style>
