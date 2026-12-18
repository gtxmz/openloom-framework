<template>
  <el-row style="height: 100%">
    <div class="table-box">
      <ProTable
        ref="userMenuTableRef"
        :columns="userMenuColumns"
        :indent="20"
        :init-param="userMenuInitParam"
        :pagination="false"
        :request-api="menuApi().getTree"
        :row-class-name="tableRowClassName"
        row-key="id"
        title="菜单列表"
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
        <!-- 菜单图标 -->
        <template #icon="scope">
          <IconValue :icon="scope.row.icon || ''" style="position: relative; top: 3px" :size="20" />
        </template>
        <!-- 菜单操作 -->
        <template #operation="scope">
          <el-tooltip :enterable="false" :content="getToolTipContent(scope.row.id || '')" effect="dark" placement="top">
            <el-button
              :disabled="!hasPerms(PERMS.PERM_MENU_OPERATE)"
              :icon="getButtonIcon(scope.row.id || '')"
              :loading="permBtnLoadingId === scope.row.id || dataLoadingId.length > 0"
              :type="getButtonType(scope.row.id || '')"
              class="minBtn"
              link
              @click="setPerm(scope.row.id || '')"
            />
          </el-tooltip>
          <el-tooltip
            v-if="userPermsList.some(item => item.id === scope.row.id)"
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
import { menuApi } from "@/api/modules/system/menu";
import ProTable from "@/components/ProTable/index.vue";
import IconValue from "@/components/IconValue/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { permApi } from "@/api/modules/platform/perm";
import { ElMessage, ElMessageBox } from "element-plus";
import { getFlatMenuList } from "@/utils";
import { hasPerms, PERMS } from "@/utils/perms";
import { PermOpType } from "@/typings/platform/enums/perm";

const userMenuTableRef = ref<ProTableInstance>();
// 平台参数由父组件（perm/index.vue）的平台切换开关控制
const props = withDefaults(defineProps<{ platform?: "PC" | "MOBILE" }>(), { platform: "PC" });
const userMenuInitParam = ref({ userId: "0", platform: props.platform });
const onlyPermission = ref(true);
const userList = ref<SimpleUserType[]>([]);
const userPermsList = ref<Menu.MenuOptions[]>([]);
const canceledList = ref<string[]>([]);
const permBtnLoadingId = ref<string>("");
const dataLoadingId = ref("");
let isExpandAll = false;
// 用户维度页签下的表格配置项
const userMenuColumns = reactive<ColumnProps<MenuProps>[]>([
  { prop: "title", label: "标题", align: "left" },
  { prop: "icon", label: "图标", width: 100 },
  {
    prop: "type",
    label: "类型",
    width: 120,
    render: scope => {
      return <el-tag type={getTagType(scope.row.type)}>{getTypeName(scope.row.type)}</el-tag>;
    }
  },
  {
    prop: "isHide",
    label: "隐藏",
    width: 120,
    render: scope => {
      return (
        <el-tag type={scope.row.isHide ? "info" : "success"} v-show={scope.row.type !== "BTN"}>
          {scope.row.isHide ? "隐藏" : "显示"}
        </el-tag>
      );
    }
  },
  { prop: "operation", label: "操作", width: 120, fixed: "right" }
]);
watch(
  () => onlyPermission.value,
  newVal => {
    if (userList.value.length > 0) {
      if (newVal) {
        userMenuInitParam.value.userId = userList.value[0].id;
      } else {
        userMenuInitParam.value.userId = "";
      }
      isExpandAll = false;
    }
  }
);
// 切换平台后更新请求参数，ProTable 监听到 initParam 变化自动刷新菜单树
watch(
  () => props.platform,
  val => {
    userMenuInitParam.value.platform = val;
  }
);
const onUserSelected = (list: SimpleUserType[]) => {
  userList.value = list;
  if (userList.value.length > 0) {
    if (onlyPermission.value) {
      userMenuInitParam.value.userId = userList.value[0].id;
    } else {
      userMenuInitParam.value.userId = "";
    }
    userMenuTableRef.value?.search();
    isExpandAll = false;
  } else {
    userPermsList.value = [];
    userMenuInitParam.value.userId = "0";
  }
};

//展开/折叠所有行
const toggleExpandAll = () => {
  isExpandAll = !isExpandAll;
  userMenuTableRef.value?.tableData.forEach(expandRow);
};
const loadData = async () => {
  let userId = userList.value.length > 0 ? userList.value[0].id : "";
  if (userId.length > 0 && dataLoadingId.value !== userId) {
    try {
      dataLoadingId.value = userId;
      userPermsList.value = (await permApi().getByUser(userId)).data;
      canceledList.value = (await permApi().getDisabledByUser(userId)).data;
      dataLoadingId.value = "";
    } catch (e) {
      dataLoadingId.value = "";
    }
  }
};
//展开/折叠指定行及其子行
const expandRow = (row: Menu.MenuOptions) => {
  if (row) {
    userMenuTableRef.value?.element?.toggleRowExpansion(row, isExpandAll);
    if (row.children) {
      row.children.forEach(expandRow);
    }
  }
};
//根据菜单的类型返回要显示的tag的类型
const getTagType = (type: string) => {
  switch (type) {
    case "MENU":
      return "primary";
    case "DIR":
      return "success";
    case "BTN":
      return "warning";
    default:
      return "info";
  }
};
//将菜单类型转成中文名称
const getTypeName = (type: string) => {
  switch (type) {
    case "MENU":
      return "菜单";
    case "DIR":
      return "目录";
    case "BTN":
      return "按钮";
    case "FINE_REPORT":
      return "报表";
    case "DYNAMIC_PAGE":
      return "动态页面";
    default:
      return type;
  }
};
const getButtonType = (id: string) => {
  let hasPerm = userPermsList.value.findIndex(i => i.id === id) > -1;
  let canceled = canceledList.value.includes(id);
  return hasPerm ? "danger" : canceled ? "primary" : "info";
};
const getButtonIcon = (id: string) => {
  let hasPerm = userPermsList.value.findIndex(i => i.id === id) > -1;
  let canceled = canceledList.value.includes(id);
  return hasPerm ? "CloseBold" : canceled ? "Check" : "Lock";
};
const getToolTipContent = (id: string) => {
  let hasPerm = userPermsList.value.findIndex(i => i.id === id) > -1;
  let canceled = canceledList.value.includes(id);
  return hasPerm ? "禁止/取消授予该权限" : canceled ? "取消禁止该权限" : "授予该权限";
};
const setPerm = (id: string) => {
  let hasPerm = userPermsList.value.findIndex(i => i.id === id) > -1;
  let menuList = getFlatMenuList(userMenuTableRef.value?.tableData!);
  let perm = menuList.find(i => i.id === id);
  let canceled = canceledList.value.includes(id);
  let msg: () => VNode;
  let user = userList.value[0];
  let type = PermOpType.prohibit;
  if (hasPerm) {
    msg = () => {
      return (
        <div class="message-box">
          <span>确定禁用/取消授予</span>
          <el-tag type="primary">{user.account + "," + user.name}</el-tag>
          <span>的菜单权限</span>
          <el-tag type="primary">{perm?.title}</el-tag>
          <span>？</span>
          <el-alert type="warning" closable={false}>
            禁用后无法在其他地方分配该菜单权限给用户，必须在本页面取消禁用后才可授予
            <br />
            禁用的优先级高于授予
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
            <span>的菜单权限</span>
            <el-tag type="primary">{perm?.title}</el-tag>
            <span>的禁用？</span>
            <el-alert type="warning" closable={false}>
              取消禁用后并不意味着一定具备该菜单权限，有可能需要再分配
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
            <span>授权菜单权限</span>
            <el-tag type="primary">{perm?.title}</el-tag>？
            <el-alert type="warning" closable={false}>
              建议通过角色或岗位来间接分配菜单权限，不建议直接给人员分配菜单权限
              <br />
              禁用的优先级高于授予，若有其他禁用条件导致本菜单被禁用，即便授予也不会拥有权限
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
      permApi()
        .operate(user.id, id, type)
        .then(() => {
          permBtnLoadingId.value = "";
          loadData();
          userMenuTableRef.value?.getTableList();
          ElMessage.success("操作成功！");
        })
        .catch(() => (permBtnLoadingId.value = ""));
    })
    .catch(() => {});
};
const showPermSource = (menu: MenuProps) => {
  let permList = userPermsList.value.filter(i => i.id === menu.id);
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
  () => userMenuTableRef.value?.tableData,
  newVal => {
    setTimeout(() => {
      if (!isExpandAll && (newVal?.length ?? 0) > 0) {
        toggleExpandAll();
      }
    }, 0);
    loadData();
  }
);
//根据菜单的行数据返回对应的class（系统菜单高亮）
const tableRowClassName = ({ row }: { row: MenuProps; rowIndex: number }) => {
  if (row.isSystem) {
    return "success-row";
  }
  return "";
};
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
