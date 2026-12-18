<template>
  <div class="table-box">
    <ProTable
      ref="proTableRef"
      :columns="columns"
      :indent="20"
      :pagination="false"
      :init-param="initParam"
      :request-api="menuApi().getTree"
      :row-class-name="tableRowClassName"
      row-key="id"
      title="菜单列表"
    >
      <!-- 表格 header 按钮 -->
      <template #tableHeader>
        <div class="menu-header-actions">
          <el-button v-auth="SUPER_ADMIN" circle plain type="primary" @click="openDialog()">
            <Icon icon="ep:plus" width="20" />
          </el-button>
          <el-tooltip :enterable="false" content="展开/折叠" effect="dark" placement="top">
            <el-button circle plain type="info" @click="toggleExpandAll()">
              <Icon icon="ep:sort" width="20" />
            </el-button>
          </el-tooltip>
          <!-- 平台切换开关：开 = PC，关 = MOBILE（切换后延迟刷新表格，避免动画卡顿） -->
          <el-tooltip
            :enterable="false"
            :content="localPlatform ? '当前电脑端，点击切换至移动端' : '当前移动端，点击切换至电脑端'"
            effect="dark"
            placement="top"
          >
            <el-switch
              :model-value="localPlatform"
              active-text="电脑端"
              inactive-text="移动端"
              class="platform-switch"
              inline-prompt
              @update:model-value="onPlatformUpdate"
              @change="handlePlatformChange"
            />
          </el-tooltip>
        </div>
      </template>
      <!-- 菜单图标 -->
      <template #icon="scope">
        <IconValue :icon="scope.row.icon || ''" style="position: relative; top: 3px" :size="20" />
      </template>
      <!-- 菜单操作 -->
      <template #operation="scope">
        <el-button
          v-auth="PERMS.MENU_LIST"
          class="minBtn"
          icon="View"
          link
          type="info"
          @click="openDialog('view', toRaw(scope.row))"
        />
        <el-button
          v-auth="SUPER_ADMIN"
          :disabled="scope.row.type === 'BTN' || scope.row.type === 'FINE_REPORT'"
          class="minBtn"
          icon="Plus"
          link
          type="primary"
          @click="
            openDialog('add', { parentId: scope.row.id, type: getType(scope.row.type), isSystem: scope.row.isSystem }, true)
          "
        />
        <el-button v-auth="SUPER_ADMIN" class="minBtn" icon="Edit" link type="primary" @click="openDialog('update', scope.row)" />
        <el-popconfirm
          :hide-after="0"
          :title="`确定删除菜单[${scope.row.title}]？`"
          width="200"
          @confirm="deleteMenu(scope.row.id || '')"
        >
          <template #reference>
            <span class="ml12 minBtn">
              <el-button
                v-auth="SUPER_ADMIN"
                :disabled="scope.row.path === HOME_URL"
                :loading="deletingId === scope.row.id"
                icon="Delete"
                link
                type="danger"
              />
            </span>
          </template>
        </el-popconfirm>
      </template>
    </ProTable>
    <MenuDialog ref="menuDialogRef" @on-data-change="mittBus.emit('menuChange')" />
  </div>
</template>

<script lang="tsx" setup>
import { reactive, ref, toRaw, watch } from "vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import ProTable from "@/components/ProTable/index.vue";
import { menuApi } from "@/api/modules/system/menu";
import MenuDialog from "./menuDialog.vue";
import { HOME_URL, SUPER_ADMIN } from "@/config";
import { Icon } from "@iconify/vue/dist/offline";
import IconValue from "@/components/IconValue/index.vue";
import { hasPerms, PERMS } from "@/utils/perms";
import { ElMessage } from "element-plus";
import mittBus from "@/utils/mittBus";

const proTableRef = ref<ProTableInstance>();
const menuDialogRef = ref<InstanceType<typeof MenuDialog>>();
const deletingId = ref<string>();
const changingStatusId = ref<string>();
const initParam = reactive({
  platform: "PC" // "PC" | "MOBILE"，作为请求参数直接传给后端
});
// 开关 UI 状态：true = PC，false = MOBILE（独立于请求参数，保证切换动画即时流畅）
const localPlatform = ref(initParam.platform === "PC");
// el-switch 的 update:modelValue 事件类型为 SwitchValue（string | number | boolean），需显式转 boolean
const onPlatformUpdate = (val: boolean | string | number) => {
  localPlatform.value = !!val;
};
// 开关动画期间触发表格刷新会占用主线程导致卡顿，故延迟到动画结束后再更新请求参数
let platformRefreshTimer: ReturnType<typeof setTimeout> | undefined;
const handlePlatformChange = (val: boolean | string | number) => {
  const next = val ? "PC" : "MOBILE";
  clearTimeout(platformRefreshTimer);
  platformRefreshTimer = setTimeout(() => {
    initParam.platform = next; // 动画播完后更新参数，ProTable 监听到变化自动刷新表格
  }, 350); // 与开关滑块动画时长（约 0.3s）一致，动画播完再请求
};
let isExpandAll = false;
// 表格配置项
const columns = reactive<ColumnProps<MenuProps>[]>([
  { prop: "title", label: "标题", align: "left", search: { el: "input" }, minWidth: 280, fixed: "left" },
  { prop: "icon", label: "图标", width: 80 },
  {
    prop: "type",
    label: "类型",
    width: 100,
    search: { el: "select" },
    enum: [
      { label: "目录", value: "DIR" },
      { label: "静态页面", value: "MENU" },
      { label: "动态页面", value: "DYNAMIC_PAGE" },
      { label: "报表", value: "FINE_REPORT" },
      { label: "权限按钮", value: "BTN" }
    ],
    render: scope => {
      return <el-tag type={getTagType(scope.row.type)}>{getTypeName(scope.row.type)}</el-tag>;
    }
  },
  {
    prop: "isHide",
    label: "隐藏",
    width: 80,
    search: { el: "select" },
    enum: [
      { label: "是", value: true },
      { label: "否", value: false }
    ],
    render: scope => {
      return (
        <el-tag type={scope.row.isHide ? "info" : "success"} v-show={scope.row.type !== "BTN"}>
          {scope.row.isHide ? "隐藏" : "显示"}
        </el-tag>
      );
    }
  },
  { prop: "path", label: "路由", search: { el: "input" }, minWidth: 200 },
  { prop: "component", label: "组件", search: { el: "input" }, minWidth: 200 },
  { prop: "perms", label: "权限", search: { el: "input" }, minWidth: 200 },
  { prop: "sort", label: "排序", width: 80 },
  {
    prop: "enable",
    label: "启用",
    width: 80,
    search: { el: "select" },
    enum: [
      { label: "启用", value: false },
      { label: "禁用", value: true }
    ],
    render: scope => {
      return (
        <el-popconfirm
          title={`确定${scope.row.enable ? "禁用" : "启用"}菜单项[${scope.row.title}]及其所有子项？`}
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
  { prop: "operation", label: "操作", width: 120, fixed: "right" }
]);
//根据当前菜单类型获取其下级菜单类型
const getType = (type: "MENU" | "DIR" | "BTN" | "FINE_REPORT" | "DYNAMIC_PAGE") => {
  switch (type) {
    case "MENU":
    case "DYNAMIC_PAGE":
      return "BTN";
    case "DIR":
      return "MENU";
    default:
      return "MENU";
  }
};
const getTagType = (type: string) => {
  switch (type) {
    case "MENU":
    case "DYNAMIC_PAGE":
      return "primary";
    case "DIR":
      return "success";
    case "BTN":
      return "warning";
    default:
      return "info";
  }
};
const getTypeName = (type: string) => {
  switch (type) {
    case "MENU":
      return "静态页面";
    case "DYNAMIC_PAGE":
      return "动态页面";
    case "DIR":
      return "目录";
    case "BTN":
      return "权限按钮";
    case "FINE_REPORT":
      return "报表";
    default:
      return type;
  }
};

//打开对话框（新增、查看、编辑）；parentLocked 为 true 时表示从操作列新增，上级目录锁定为点击行
const openDialog = (mode: OpenDialogType = "add", row: Partial<MenuProps> = {} as MenuProps, parentLocked = false) => {
  if (!row.platform) {
    row.platform = initParam.platform as "PC" | "MOBILE";
  }
  menuDialogRef.value?.acceptParams({
    form: row as MenuProps,
    dialog: {
      show: true,
      mode: mode
    },
    menuTree: proTableRef.value!.tableData,
    parentLocked
  });
};
//展开/折叠所有行
const toggleExpandAll = () => {
  isExpandAll = !isExpandAll;
  proTableRef.value?.tableData.forEach(expandRow);
};
//展开/折叠指定行及其子行
const expandRow = (row: Menu.MenuOptions) => {
  if (row) {
    proTableRef.value?.element?.toggleRowExpansion(row, isExpandAll);
    if (row.children) {
      row.children.forEach(expandRow);
    }
  }
};
const deleteMenu = (id: string) => {
  deletingId.value = id;
  menuApi()
    .delete(id)
    .then(() => {
      deletingId.value = "";
      mittBus.emit("menuChange");
    })
    .catch(() => (deletingId.value = ""));
};
const changeStatus = (row: MenuProps) => {
  changingStatusId.value = row.id;
  menuApi()
    .changeStatus(row.id!, !row.enable)
    .then(() => {
      changingStatusId.value = "";
      ElMessage.success("更新成功");
      mittBus.emit("menuChange");
    })
    .catch(() => (changingStatusId.value = ""));
};
const tableRowClassName = ({ row }: { row: MenuProps; rowIndex: number }) => {
  if (row.isSystem) {
    return "success-row-light";
  }
  return "";
};
mittBus.on("menuChange", () => proTableRef.value?.getTableList());
</script>
<style lang="scss" scoped>
:deep(.success-row-light) {
  --el-table-tr-bg-color: var(--el-color-success-light-9);
}
// 表头按钮组：flex 容器强制垂直居中对齐，避免行内元素基线不同导致开关与按钮错位
.menu-header-actions {
  display: inline-flex;
  align-items: center;
  margin-bottom: var(--element-spacing); // 保持与下方表格的间距（原由全局 .el-button 的 margin-bottom 提供）
  :deep(.el-button) {
    margin-bottom: 0 !important; // 覆盖全局 .table-header .el-button 的 5px 底部边距，否则 flex 居中时按钮中心相对开关下移 2.5px
  }
  .platform-switch {
    margin-left: 10px;
    --el-switch-off-color: var(--el-color-success); // 关闭（MOBILE）状态用绿色，避免灰色像禁用状态
  }
}
</style>
