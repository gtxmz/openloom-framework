<template>
  <div class="table-box" style="position: relative">
    <div v-show="!editMode" class="enter-list-mode">
      <el-button plain size="default" style="padding: 5px" type="primary" @click="editMode = true">进入列表模式 </el-button>
    </div>
    <div v-show="editMode" class="maximize" @click="exitEditMode()">
      <i :class="'iconfont icon-tuichu'" />
    </div>
    <el-tabs v-if="!editMode" v-model="activeGroup" class="config-tabs" type="border-card">
      <el-tab-pane v-for="group in groupTabs" :key="group.name" :label="group.name" :name="group.name">
        <ConfigEdit v-model="group.configs" :loading="loadingData" @onRefreshData="loadData()" />
      </el-tab-pane>
    </el-tabs>
    <ProTable
      v-else
      ref="proTableRef"
      :columns="columns"
      :pagination="false"
      :request-api="configApi().getList"
      :default-sort="{ prop: 'sort', order: 'ascending' }"
    >
      <!-- 表格 header 按钮 -->
      <template #tableHeader>
        <el-button v-if="authStore.isSuperAdmin" circle plain type="primary" @click="openDialog()">
          <Icon icon="ep:plus" width="20" />
        </el-button>
        <el-tooltip :enterable="false" effect="dark" placement="top">
          <template #content>刷新缓存</template>
          <el-button
            v-auth="PERMS.CONFIG_REFRESH_CACHE"
            :disabled="refreshCaching"
            circle
            plain
            type="warning"
            @click="reloadCache()"
          >
            <Icon v-show="refreshCaching" class="loading" icon="ep:loading" width="20" />
            <Icon v-show="!refreshCaching" icon="ep:refresh" width="20" />
          </el-button>
        </el-tooltip>
      </template>
      <!-- 表格操作 -->
      <template #operation="scope">
        <el-button
          v-auth="PERMS.CONFIG_LIST"
          class="minBtn"
          icon="View"
          link
          type="info"
          @click="openDialog('view', scope.row)"
        />
        <el-button
          v-if="authStore.isSuperAdmin"
          class="minBtn"
          icon="Edit"
          link
          type="primary"
          @click="openDialog('update', scope.row)"
        />
        <el-popconfirm
          :hide-after="0"
          :title="`确定删除配置[${scope.row.name}]？`"
          width="200"
          @confirm="deleteConfig(scope.row.id)"
        >
          <template #reference>
            <span class="ml12 minBtn">
              <el-button
                v-if="authStore.isSuperAdmin"
                :disabled="scope.row.buildIn"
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
    <ConfigDialog ref="configDialogRef" @on-data-change="proTableRef?.getTableList()" />
  </div>
</template>
<script lang="tsx" setup>
import ProTable from "@/components/ProTable/index.vue";
import { onMounted, reactive, ref } from "vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { configApi } from "@/api/modules/system/config";
import ConfigDialog from "@/views/system/config/configDialog.vue";
import { ElMessage } from "element-plus";
import { PERMS } from "@/utils/perms";
import { Icon } from "@iconify/vue/dist/offline";
import { useAuthStore } from "@/stores/modules/auth";
import ConfigEdit from "./configEdit.vue";
import { deepClone } from "@/utils/dataUtil";

//ProTable 实例
const proTableRef = ref<ProTableInstance>();
const configDialogRef = ref<InstanceType<typeof ConfigDialog>>();
const deletingId = ref("");
const refreshCaching = ref(false);
const loadingData = ref(false);
const editMode = ref(false);
const UNGROUPED = "未分组";
const groupTabs = ref<{ name: string; configs: Config[] }[]>([]);
const activeGroup = ref("");
const authStore = useAuthStore();
const columns = reactive<ColumnProps<Config>[]>([
  { type: "index", label: "序号", width: 60, fixed: "left" },
  { prop: "name", label: "参数名称", search: { el: "input" } },
  {
    prop: "group",
    label: "分组",
    width: 140,
    search: { el: "select", props: { clearable: true } },
    render: scope => scope.row.group || UNGROUPED
  },
  { prop: "key", label: "参数键名", search: { el: "input" } },
  { prop: "value", label: "参数值", search: { el: "input" } },
  {
    prop: "buildIn",
    label: "内置参数",
    width: 120,
    search: { el: "select" },
    enum: [
      { label: "是", value: true },
      { label: "否", value: false }
    ],
    render: scope => {
      return <el-switch model-value={scope.row.buildIn} active-value={true} inactive-value={false} disabled />;
    }
  },
  { prop: "sort", label: "排序", sortable: true, width: 100 },
  { prop: "remark", label: "备注" },
  { prop: "operation", label: "操作", width: 100, fixed: "right" }
]);

//编辑模式下删除配置按钮
const deleteConfig = (id: string | undefined) => {
  if (id) {
    deletingId.value = id;
    configApi()
      .deleteConfig(id)
      .then(() => {
        deletingId.value = "";
        proTableRef.value?.getTableList();
      })
      .catch(() => (deletingId.value = ""));
  }
};
//退出编辑模式
const exitEditMode = () => {
  editMode.value = false;
  loadData();
};
//编辑模式下，打开对话框（新增、查看、编辑）
const openDialog = (mode: OpenDialogType = "add", row: Config = {} as Config) => {
  if (row.controlType === "MULTIPLE_SELECT") {
    row = deepClone(row);
    row.value = JSON.stringify(row.value);
  }
  configDialogRef.value?.acceptParams({
    form: row,
    dialog: {
      show: true,
      mode: mode
    },
    groupOptions: groupTabs.value.filter(item => item.name !== UNGROUPED).map(item => item.name)
  });
};
//编辑模式下，刷新缓存按钮
const reloadCache = () => {
  refreshCaching.value = true;
  configApi()
    .reloadCache()
    .then(() => {
      refreshCaching.value = false;
      ElMessage.success("刷新缓存成功");
    })
    .catch(() => (refreshCaching.value = false));
};
//按分组聚合页签：组内按 sort 升序，页签按组内最小 sort 升序，未分组固定最后
const buildGroupTabs = (list: Config[]) => {
  const buckets = new Map<string, Config[]>();
  list.forEach(item => {
    const name = item.group?.trim() || UNGROUPED;
    if (!buckets.has(name)) buckets.set(name, []);
    buckets.get(name)!.push(item);
  });
  const tabs = [...buckets.entries()].map(([name, configs]) => ({
    name,
    configs: configs.slice().sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
  }));
  tabs.sort((a, b) => {
    if (a.name === UNGROUPED) return 1;
    if (b.name === UNGROUPED) return -1;
    return (a.configs[0]?.sort ?? 0) - (b.configs[0]?.sort ?? 0);
  });
  groupTabs.value = tabs;
  const groupColumn = columns.find(item => item.prop === "group");
  if (groupColumn) {
    groupColumn.enum = tabs.filter(item => item.name !== UNGROUPED).map(item => ({ label: item.name, value: item.name }));
  }
  if (!tabs.some(item => item.name === activeGroup.value)) {
    activeGroup.value = tabs[0]?.name ?? "";
  }
};
//加载数据，非编辑模式
const loadData = () => {
  loadingData.value = true;
  configApi()
    .getList(null)
    .then(res => {
      loadingData.value = false;
      buildGroupTabs(res.data);
    })
    .catch(() => (loadingData.value = false));
};
onMounted(() => {
  loadData();
});
</script>
<style lang="scss" scoped>
.enter-list-mode {
  position: absolute;
  top: 4px;
  right: 5px;
  z-index: 10;
}

// 页签容器撑满 .table-box 并让内容区独立滚动，避免分组下配置项过多时被裁切而无法配置
.config-tabs {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;

  // 页签头右侧预留按钮宽度，避免窄屏下按钮盖住页签及滚动箭头
  :deep(.el-tabs__header) {
    flex: none;
    padding-right: 116px;
  }

  :deep(.el-tabs__content) {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }
}

.maximize {
  position: absolute;
  top: -25px;
  right: -25px;
  z-index: 999;
  width: 55px;
  height: var(--layout-header-height);
  cursor: pointer;
  background-color: var(--el-color-info);
  border-radius: 50%;
  opacity: 0.9;

  &:hover {
    background-color: var(--el-color-info-dark-2);
  }

  .iconfont {
    position: relative;
    top: 46%;
    left: 19%;
    font-size: 14px;
    color: #ffffff;
  }
}
</style>
