<template>
  <el-row style="height: 100%">
    <div class="table-box">
      <ProTable
        ref="userResTableRef"
        :columns="userResColumns"
        :indent="20"
        :init-param="userResInitParam"
        :pagination="false"
        :request-api="resApi().getTree"
        row-key="id"
        title="资源列表"
      >
        <!-- 表格 header 按钮 -->
        <template #tableHeader>
          <div style="display: flex">
            <el-form-item label="选择用户" style="margin-right: 10px">
              <SelectUser @on-selected="onUserSelected" style="width: 240px" />
            </el-form-item>
            <el-button icon="Sort" plain type="info" @click="toggleExpandAll()">展开/折叠</el-button>
            <el-checkbox
              v-model="onlyPermission"
              :disabled="userList.length === 0"
              label="仅显示有权限的"
              style="margin-left: 10px"
            />
          </div>
        </template>
        <!-- 菜单操作 -->
        <template #operation="scope">
          <el-tooltip :enterable="false" :content="getToolTipContent(scope.row.id)" effect="dark" placement="top">
            <el-button
              :disabled="!hasPerms(PERMS.PERM_RES_OPERATE)"
              :icon="getButtonIcon(scope.row.id)"
              :loading="permBtnLoadingId === scope.row.id || dataLoadingId.length > 0"
              :type="getButtonType(scope.row.id)"
              class="minBtn"
              link
              @click="setPerm(scope.row.id)"
            />
          </el-tooltip>
          <el-tooltip
            v-if="userResList.some(item => item.id === scope.row.id)"
            :enterable="false"
            content="权限来源"
            effect="dark"
            placement="top"
          >
            <el-button
              :loading="dataLoadingId.length > 0"
              class="minBtn"
              icon="Link"
              link
              type="info"
              @click="showPermSource(scope.row)"
            />
          </el-tooltip>
        </template>
      </ProTable>
    </div>
  </el-row>
</template>
<script lang="tsx" setup>
import SelectUser from "@/components/SelectUser/index.vue";
import { reactive, ref, VNode, watch } from "vue";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { ElMessage, ElMessageBox } from "element-plus";
import { resApi } from "@/api/modules/platform/res";
import { ResDto } from "@/typings/platform/res";
import { getFlatList, hasPerms, PERMS } from "@/utils/perms";
import { PermOpType } from "@/typings/platform/enums/perm";

const userResTableRef = ref<ProTableInstance>();
const userResInitParam = ref({ userId: "0" });
const onlyPermission = ref(true);
const userList = ref<SimpleUserType[]>([]);
const userResList = ref<ResDto[]>([]);
const canceledList = ref<string[]>([]);
const permBtnLoadingId = ref<string>("");
const dataLoadingId = ref("");
let isExpandAll = false;

const userResColumns = reactive<ColumnProps<ResDto>[]>([
  { prop: "name", label: "资源名称", align: "left" },
  {
    prop: "global",
    label: "全局资源",
    width: 100,
    render: scope => {
      return <el-switch model-value={scope.row.global} active-value={true} inactive-value={false} disabled />;
    }
  },
  { prop: "sort", label: "排序", width: 100 },
  { prop: "operation", label: "操作", width: 120, fixed: "right" }
]);
watch(
  () => onlyPermission.value,
  newVal => {
    if (userList.value.length > 0) {
      if (newVal) {
        userResInitParam.value.userId = userList.value[0].id;
      } else {
        userResInitParam.value.userId = "";
      }
      isExpandAll = false;
    }
  }
);
const onUserSelected = (list: SimpleUserType[]) => {
  userList.value = list;
  if (userList.value.length > 0) {
    if (onlyPermission.value) {
      userResInitParam.value.userId = userList.value[0].id;
    } else {
      userResInitParam.value.userId = "";
    }
    userResTableRef.value?.search();
    isExpandAll = false;
  } else {
    userResList.value = [];
    userResInitParam.value.userId = "0";
  }
};

//展开/折叠所有行
const toggleExpandAll = () => {
  isExpandAll = !isExpandAll;
  userResTableRef.value?.tableData.forEach(expandRow);
};
const loadData = async () => {
  let userId = userList.value.length > 0 ? userList.value[0].id : "";
  if (userId.length > 0 && dataLoadingId.value !== userId) {
    try {
      dataLoadingId.value = userId;
      userResList.value = (await resApi().getByUser(userId)).data;
      canceledList.value = (await resApi().getDisabledByUser(userId)).data;
      dataLoadingId.value = "";
    } catch (e) {
      dataLoadingId.value = "";
    }
  }
};
//展开/折叠指定行及其子行
const expandRow = (row: Menu.MenuOptions) => {
  if (row) {
    userResTableRef.value?.element?.toggleRowExpansion(row, isExpandAll);
    if (row.children) {
      row.children.forEach(expandRow);
    }
  }
};
const getButtonType = (id: string) => {
  let hasPerm = userResList.value.findIndex(i => i.id === id) > -1;
  let canceled = canceledList.value.includes(id);
  return hasPerm ? "danger" : canceled ? "primary" : "info";
};
const getButtonIcon = (id: string) => {
  let hasPerm = userResList.value.findIndex(i => i.id === id) > -1;
  let canceled = canceledList.value.includes(id);
  return hasPerm ? "CloseBold" : canceled ? "Check" : "Lock";
};
const getToolTipContent = (id: string) => {
  let hasPerm = userResList.value.findIndex(i => i.id === id) > -1;
  let canceled = canceledList.value.includes(id);
  return hasPerm ? "禁止该权限" : canceled ? "取消禁止该权限" : "授予该权限";
};
const setPerm = (id: string) => {
  let hasPerm = userResList.value.findIndex(i => i.id === id) > -1;
  let resList: ResDto[] = getFlatList(userResTableRef.value?.tableData!);
  let res = resList.find(i => i.id === id);
  let canceled = canceledList.value.includes(id);
  let msg: () => VNode;
  let user = userList.value[0];
  let type = PermOpType.prohibit;
  const includeSub = ref(true);
  if (hasPerm) {
    msg = () => {
      return (
        <div class="message-box">
          <span>确定禁用</span>
          <el-tag type="primary">{user.account + "," + user.name}</el-tag>
          <span>的资源权限</span>
          <el-tag type="primary">{res?.name}</el-tag>
          <span>？</span>
          <br />
          <el-switch vModel={includeSub.value} activeText="同时禁用其下级资源" inactiveText="不禁用其下级资源" inlinePrompt />
          <el-alert type="warning" closable={false}>
            禁用后无法在其他地方分配该资源权限给用户，必须在本页面取消禁用后才可授予
          </el-alert>
        </div>
      );
    };
  } else {
    if (canceled) {
      type = PermOpType.cancelProhibit;
      msg = () => {
        return (
          <div class="message-box">
            <span>确定取消对</span>
            <el-tag type="primary">{user.account + "," + user.name}</el-tag>
            <span>的资源权限</span>
            <el-tag type="primary">{res?.name}</el-tag>
            <span>的禁用？</span>
            <br />
            <el-alert type="warning" closable={false}>
              取消禁用后并不意味着一定具备该资源权限，有可能需要再分配
            </el-alert>
          </div>
        );
      };
    } else {
      type = PermOpType.authorize;
      msg = () => {
        return (
          <div class="message-box">
            <span>确定单独给</span>
            <el-tag type="primary">{user.account + "," + user.name}</el-tag>
            <span>授权资源权限</span>
            <el-tag type="primary">{res?.name}</el-tag>
            <span>？</span>
            <br />
            <el-switch vModel={includeSub.value} activeText="包含下级资源" inactiveText="不包含下级资源" inlinePrompt />
            <el-alert type="warning" closable={false}>
              建议通过角色或岗位来间接分配，不建议直接给人员分配资源权限
            </el-alert>
          </div>
        );
      };
    }
  }
  ElMessageBox({
    title: "提示",
    message: msg,
    showCancelButton: true,
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    type: "warning",
    boxType: "confirm"
  })
    .then(() => {
      permBtnLoadingId.value = id;
      resApi()
        .operate(user.id, id, type, includeSub.value)
        .then(() => {
          permBtnLoadingId.value = "";
          loadData();
          userResTableRef.value?.getTableList();
          ElMessage.success("操作成功！");
        });
    })
    .catch(() => {
      permBtnLoadingId.value = "";
    });
};
const showPermSource = (res: ResDto) => {
  let permList = userResList.value.filter(i => i.id === res.id);
  ElMessageBox({
    title: "权限来源",
    message: () => {
      return (
        <>
          {permList.length > 0
            ? permList[0]?.allSource?.map(item => {
                return (
                  <>
                    {formatPermSource(item)}
                    <el-divider style={{ "margin-top": "5px", "margin-bottom": "5px" }} />
                  </>
                );
              })
            : "无权限"}
        </>
      );
    }
  }).catch(() => {});
};
const formatPermSource = (msg: string) => {
  let list = msg.split(" ⇒ ");
  let result: any[] = [];
  for (let i = 0; i < list.length; i++) {
    let item = list[i];
    let type = "info";
    if (item.startsWith("部门")) {
      type = "success";
    } else if (item.startsWith("角色")) {
      type = "warning";
    } else if (item.startsWith("岗位") || item.startsWith("主岗位")) {
      type = "primary";
    } else if (item.startsWith("用户")) {
      type = "danger";
    }
    result.push(
      <el-tag
        type={type}
        style={{
          "margin-bottom": "5px",
          "text-wrap-mode": "wrap",
          height: "auto",
          padding: "5px 9px 5px 9px"
        }}
      >
        {item}
      </el-tag>
    );
    if (i !== list.length - 1) {
      result.push(<> ⇒ </>);
    }
  }
  return result;
};
//监控用户维度下菜单列表的数据变化，自动展开所有行
watch(
  () => userResTableRef.value?.tableData,
  newVal => {
    setTimeout(() => {
      if (!isExpandAll && (newVal?.length ?? 0) > 0) {
        toggleExpandAll();
      }
    }, 0);
    loadData();
  }
);
</script>
<style lang="scss" scoped>
:deep(.success-row) {
  --el-table-tr-bg-color: var(--el-color-success-light-9);
}

:deep(.card) {
  border: none;
  padding: 0;
}
</style>
