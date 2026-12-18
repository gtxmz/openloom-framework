<template>
  <div class="main-box">
    <TreeFilterResize ref="resTreeRef" :request-api="resApi().getSimpleTree" :width="300" label="name" @change="onResChange" />
    <div class="table-box">
      <ProTable
        ref="resUserTableRef"
        :columns="resUserColumns"
        :indent="20"
        :init-param="resUserInitParam"
        :pagination="true"
        :request-api="resApi().getUsersByRes"
        :row-class-name="tableRowClassName"
        row-key="id"
        title="用户列表"
      >
        <!-- 操作 -->
        <template #operation="scope">
          <el-tooltip
            :enterable="false"
            :content="`对用户[${scope.row.account},${scope.row.name}]${scope.row.disabled ? '取消' : ''}禁用资源[${res?.name}]的权限`"
            effect="dark"
            placement="top"
          >
            <el-button
              :disabled="!hasPerms(PERMS.PERM_RES_OPERATE)"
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
import { reactive, ref } from "vue";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { ElMessage, ElMessageBox } from "element-plus";
import { resApi } from "@/api/modules/platform/res";
import { hasPerms, PERMS } from "@/utils/perms";
import { deepClone } from "@/utils/dataUtil";
import { PermOpType } from "@/typings/platform/enums/perm";

const res = ref<SimpleTreeType>();
const resUserInitParam = ref({ resId: "0" });
const resTreeRef = ref<InstanceType<typeof TreeFilterResize>>();
const resUserTableRef = ref<ProTableInstance>();
const permBtnLoadingId = ref<string>("");

const resUserColumns = reactive<ColumnProps<ResPermUser>[]>([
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

const onResChange = (val: string) => {
  resUserTableRef.value!.pageable.pageNum = 1;
  resUserInitParam.value.resId = val;
  let allMenuList = getFlatList(resTreeRef.value?.treeFilterRef?.treeData as SimpleTreeType[]);
  let index = allMenuList.findIndex(i => i.id === val) ?? -1;
  if (index > -1) {
    res.value = allMenuList[index];
  } else {
    res.value = undefined;
  }
};
const showPermSource = (user: ResPermUser) => {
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
                    <el-divider style={{ "margin-top": "0", "margin-bottom": "5px" }} />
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
const getFlatList = (list: SimpleTreeType[]): SimpleTreeType[] => {
  let newList: SimpleTreeType[] = deepClone(list);
  return newList.flatMap(item => [item, ...(item.children ? getFlatList(item.children) : [])]);
};

const setPerm = (row: ResPermUser) => {
  const includeSub = ref(true);
  let msg = () => {
    return (
      <div class="message-box">
        <span>确定{row.disabled ? "取消" : ""}禁用</span>
        <el-tag type="primary">{row.account + "," + row.name}</el-tag>
        <span>的菜单权限</span>
        <el-tag type="primary">{res.value?.name}</el-tag>
        <span>？</span>
        {!row.disabled ? (
          <>
            <br />
            <el-switch vModel={includeSub.value} activeText="同时禁用其下级资源" inactiveText="不禁用其下级资源" inlinePrompt />
          </>
        ) : (
          ""
        )}
        {!row.disabled ? (
          <el-alert type="warning" closable={false}>
            禁用后无法在其他地方分配该菜单权限给用户，必须在[权限管理]中取消禁用后才可授予
          </el-alert>
        ) : (
          ""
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
      resApi()
        .operate(row.id, resUserInitParam.value.resId, type, includeSub.value)
        .then(() => {
          permBtnLoadingId.value = "";
          resUserTableRef.value?.getTableList();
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
