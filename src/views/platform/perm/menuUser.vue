<template>
  <div class="main-box">
    <TreeFilterResize
      :key="props.platform"
      ref="menuTreeRef"
      :request-api="getMenuTree"
      :width="300"
      label="name"
      @change="onMenuChange"
    />
    <div class="table-box">
      <ProTable
        ref="menuUserTableRef"
        :columns="menuUserColumns"
        :indent="20"
        :init-param="menuUserInitParam"
        :pagination="true"
        :request-api="permApi().getByMenu"
        :row-class-name="tableRowClassName"
        row-key="id"
        title="用户列表"
      >
        <!-- 操作 -->
        <template #operation="scope">
          <el-tooltip
            v-if="!scope.row.disabled || menuUserInitParam.menuId === scope.row.menuId"
            :enterable="false"
            :content="`对用户[${scope.row.account},${scope.row.name}]${scope.row.disabled ? '取消' : ''}禁用菜单[${menu?.name}]的权限`"
            effect="dark"
            placement="top"
          >
            <el-button
              :disabled="!hasPerms(PERMS.PERM_MENU_OPERATE)"
              :icon="scope.row.disabled ? 'Check' : 'CloseBold'"
              :loading="permBtnLoadingId === scope.row.id"
              :type="scope.row.disabled ? 'primary' : 'danger'"
              class="minBtn"
              link
              @click="setPerm(scope.row)"
            />
          </el-tooltip>
          <el-tooltip v-if="!scope.row.disabled" :enterable="false" content="权限来源" effect="dark" placement="top">
            <el-button class="minBtn" icon="Link" link type="info" @click="showPermSource(scope.row)" />
          </el-tooltip>
        </template>
      </ProTable>
    </div>
  </div>
</template>
<script lang="tsx" setup>
import TreeFilterResize from "@/components/TreeFilter/TreeFilterResize.vue";
import { menuApi } from "@/api/modules/system/menu";
import { reactive, ref } from "vue";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { permApi } from "@/api/modules/platform/perm";
import { ElMessage, ElMessageBox } from "element-plus";
import { hasPerms, PERMS } from "@/utils/perms";
import { deepClone } from "@/utils/dataUtil";
import { PermOpType } from "@/typings/platform/enums/perm";

const menu = ref<SimpleTreeType>();
// 平台参数由父组件（perm/index.vue）的平台切换开关控制
const props = withDefaults(defineProps<{ platform?: "PC" | "MOBILE" }>(), { platform: "PC" });
// 携带平台参数请求菜单树；切换平台时通过 :key 重建树组件并重新请求
const getMenuTree = () => menuApi().getSimpleTree({ platform: props.platform });
const menuUserInitParam = ref({ menuId: "0" });
const menuTreeRef = ref<InstanceType<typeof TreeFilterResize>>();
const menuUserTableRef = ref<ProTableInstance>();
const permBtnLoadingId = ref<string>("");

const menuUserColumns = reactive<ColumnProps<PermUser>[]>([
  { prop: "account", label: "账号", search: { el: "input" } },
  { prop: "name", label: "姓名", search: { el: "input" } },
  {
    prop: "disabled",
    label: "禁用状态",
    search: { el: "select" },
    enum: [
      { label: "正常", value: false },
      { label: "禁用", value: true }
    ],
    render: scope => {
      return <el-tag type={scope.row.disabled ? "danger" : "success"}>{scope.row.disabled ? "禁用" : "正常"}</el-tag>;
    }
  },
  { prop: "operation", label: "操作", width: 120, fixed: "right" }
]);

const onMenuChange = (val: string) => {
  menuUserTableRef.value!.pageable.pageNum = 1;
  menuUserInitParam.value.menuId = val;
  let allMenuList = getFlatMenuList(menuTreeRef.value?.treeFilterRef?.treeData as SimpleTreeType[]);
  let index = allMenuList.findIndex(i => i.id === val) ?? -1;
  if (index > -1) {
    menu.value = allMenuList[index];
  } else {
    menu.value = undefined;
  }
};
const showPermSource = (user: PermUser) => {
  ElMessageBox({
    title: "权限来源",
    message: () => {
      return (
        <>
          {user.allSource.length > 0
            ? user.allSource.map(item => {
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
const getFlatMenuList = (menuList: SimpleTreeType[]): SimpleTreeType[] => {
  let newMenuList: SimpleTreeType[] = deepClone(menuList);
  return newMenuList.flatMap(item => [item, ...(item.children ? getFlatMenuList(item.children) : [])]);
};

const setPerm = (row: PermUser) => {
  let msg = () => {
    return (
      <div class="message-box">
        <span>确定{row.disabled ? "取消" : ""}禁用/取消授权</span>
        <el-tag type="primary">{row.account + "," + row.name}</el-tag>
        <span>的菜单权限</span>
        <el-tag type="primary">{menu.value?.name}</el-tag>
        <span>？</span>
        {!row.disabled ? (
          <el-alert type="warning" closable={false}>
            禁用后无法在其他地方分配该菜单权限给用户，必须在[权限管理]中取消禁用后才可授予
          </el-alert>
        ) : (
          <></>
        )}
      </div>
    );
  };
  let type = row.disabled ? PermOpType.cancelProhibit : PermOpType.prohibit;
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
      permBtnLoadingId.value = row.id;
      permApi()
        .operate(row.id, menuUserInitParam.value.menuId, type)
        .then(() => {
          permBtnLoadingId.value = "";
          menuUserTableRef.value?.getTableList();
          ElMessage.success("操作成功！");
        });
    })
    .catch(() => {});
};
//根据菜单的行数据返回对应的class（系统菜单高亮）
const tableRowClassName = ({ row }: { row: PermUser; rowIndex: number }) => {
  if (row.disabled) {
    return "disabled-row";
  }
  return "";
};
</script>
<style lang="scss" scoped>
:deep(.disabled-row) {
  --el-table-tr-bg-color: var(--el-color-danger-light-9);
}
</style>
