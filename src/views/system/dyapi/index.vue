<template>
  <div class="table-box">
    <ProTable ref="proTableRef" :columns="columns" :request-api="dyApi().getList" :tool-button="['refresh']">
      <!-- 表格 header 按钮 -->
      <template #tableHeader>
        <div class="dyapi-header">
          <el-button circle plain type="primary" @click="addData()">
            <Icon icon="ep:plus" width="20" />
          </el-button>
        </div>
      </template>
      <!-- 表格 操作 -->
      <template #operation="scope">
        <el-button class="minBtn" icon="Edit" link type="primary" @click="editData(scope.row.id)" />
        <el-tooltip :enterable="false" content="发布" effect="dark" placement="top">
          <span class="minBtn">
            <el-popconfirm :hide-after="0" :title="publishConfirmTitle(scope.row)" width="280" @confirm="publishApi(scope.row)">
              <template #reference>
                <el-button :loading="publishingId === scope.row.id" icon="Promotion" link type="primary"/>
              </template>
            </el-popconfirm>
          </span>
        </el-tooltip>
        <el-tooltip v-if="scope.row.apiType === 'DATA_FLOW'" :enterable="false" content="运行记录" effect="dark" placement="top">
          <span class="minBtn">
            <el-button class="minBtn" icon="Tickets" link type="primary" @click="openRunRecords(scope.row)"/>
          </span>
        </el-tooltip>
        <el-tooltip :enterable="false" content="版本管理" effect="dark" placement="top">
          <span class="minBtn">
            <el-button class="minBtn" icon="Files" link type="primary" @click="openVersionDialog(scope.row)" />
          </span>
        </el-tooltip>
        <el-popconfirm
          :hide-after="0"
          :title="`确定删除动态接口[${scope.row.name}]？`"
          width="200"
          @confirm="deleteDyApi(scope.row.id)"
        >
          <template #reference>
            <el-button :loading="deletingId === scope.row.id" class="minBtn" icon="Delete" link type="danger"/>
          </template>
        </el-popconfirm>
      </template>
    </ProTable>

    <!-- 版本管理对话框 -->
    <VersionHistoryDialog
      v-model="versionDialogVisible"
      title="接口版本"
      :fetch-versions="fetchVersions"
      :restore="restoreVersion"
      :remove="deleteVersion"
      allow-delete
      :draft-update-time="versionApi?.draftUpdateTime"
      restore-scope-text="该版本的接口设计定义（方法 / 脚本 / 超时 / 数据源与表 / 操作类型 / 租户列 / 响应字段）"
      keep-scope-text="草稿保留不动；名称 / 路径 / 权限 / 备注 / 启用等元数据、其他版本内容与 maxVersion 均不变"
      footer-tip="恢复仅把该版本的设计定义切为当前生效版本，草稿保留；当前生效版本不可删除，删除后版本号不会复用。"
      @changed="onVersionChanged"
    />
  </div>
</template>
<script lang="tsx" setup>
import { getEnv } from "@/config/env";
import { ElMessage } from "element-plus";
import { roleApi } from "@/api/modules/platform/role";
import { SimpleRoleType } from "@/typings/platform/role";
import { onMounted, reactive, ref } from "vue";
import mittBus from "@/utils/mittBus";
import { Icon } from "@iconify/vue/offline";
import ProTable from "@/components/ProTable/index.vue";
import { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { dyApi } from "@/api/modules/system/dyApi";
import VersionStatusTag from "@/components/VersionStatusTag/index.vue";
import VersionHistoryDialog from "@/components/VersionHistoryDialog/index.vue";
import { router } from "@/routers";
import { DY_API_TYPE_LABEL, DY_API_TYPE_OPTIONS, DY_API_TYPE_TAG } from "./utils/options";

const apiUrl = window.location.origin + getEnv("VITE_API_URL") + "/dyapi";
const proTableRef = ref<ProTableInstance>();
const roleList = ref<SimpleRoleType[]>([]);
const roleDataLoading = ref(false);
const deletingId = ref<string>("");
const publishingId = ref<string>();
const columns = reactive<ColumnProps<DynamicApi>[]>([
  {
    prop: "name",
    label: "名称",
    minWidth: 120,
    search: { el: "input" }
  },
  {
    prop: "apiType",
    label: "类型",
    width: 110,
    enum: DY_API_TYPE_OPTIONS,
    search: { el: "select" },
    render: scope => {
      const type = scope.row.apiType ?? "SCRIPT";
      return <el-tag type={DY_API_TYPE_TAG[type]}>{DY_API_TYPE_LABEL[type]}</el-tag>;
    }
  },
  {
    prop: "path",
    label: "路径",
    minWidth: 300,
    search: { el: "input" },
    render: scope => {
      return (
        <>
          <span>{apiUrl}</span>
          <span
            style={{
              fontWeight: 700,
              color: "var(--el-color-primary)",
              background: "var(--el-color-primary-light-9)",
              padding: "2px 4px",
              borderRadius: "4px"
            }}
          >
            {scope.row.path}
          </span>
        </>
      );
    }
  },
  {
    prop: "methods",
    label: "请求方式",
    width: 120,
    enum: [
      { label: "GET", value: "GET" },
      { label: "POST", value: "POST" },
      { label: "PUT", value: "PUT" },
      { label: "DELETE", value: "DELETE" }
    ],
    search: { el: "select" },
    render: scope => {
      return <>{scope.row.methods.join(",")}</>;
    }
  },
  {
    prop: "perms",
    label: "权限",
    minWidth: 120,
    render: scope => {
      return scope.row.perms ? (
        <>
          {scope.row.perms.map((p, i) => (
            <>
              {i > 0 ? <br /> : null}
              {p}
            </>
          ))}
        </>
      ) : (
        "--"
      );
    }
  },
  {
    prop: "version",
    label: "版本",
    width: 170,
    render: scope => (
      <VersionStatusTag
        version={scope.row.version}
        latestVersion={scope.row.latestVersion}
        hasDraft={scope.row.hasDraft}
      />
    )
  },
  {
    prop: "operation",
    label: "操作",
    width: 190,
    fixed: "right"
  }
]);
/** 发布二次确认文案（未设置权限时补充匿名访问提醒） */
const publishConfirmTitle = (row: DynamicApi) =>
  row.perms && row.perms.length > 0
    ? `确定发布接口[${row.name}]？发布后立即对接口调用生效。`
    : `确定发布接口[${row.name}]？该接口未设置权限，发布后任何登录用户均可访问。`;

/** 发布：仅传元数据 + metaOnly，设计内容由后端取草稿/当前生效版本 */
const publishApi = (row: DynamicApi) => {
  publishingId.value = row.id;
  dyApi()
    .publish({
      id: row.id,
      name: row.name,
      path: row.path,
      methods: row.methods,
      perms: row.perms,
      remark: row.remark,
      enable: row.enable,
      anonymous: row.anonymous,
      metaOnly: true
    })
    .then(res => {
      if (res.data === false) {
        ElMessage.info("内容未变化，无需发布");
      } else {
        ElMessage.success("发布成功");
      }
      proTableRef.value?.getTableList();
      mittBus.emit("dyApiChange");
    })
    .finally(() => {
      publishingId.value = undefined;
    });
};
const deleteDyApi = (id?: string) => {
  if (id) {
    deletingId.value = id;
    dyApi()
      .delete(id)
      .then(() => {
        deletingId.value = "";
        proTableRef.value?.getTableList();
      })
      .catch(() => (deletingId.value = ""));
  }
};
const addData = () => {
  router.push("/system/dyapi/add");
};
const editData = (id?: string) => {
  const apiId = id || "0";
  router.push("/system/dyapi/edit/" + apiId);
};
/** 数据处理流接口的数据流记录（按宿主归属查询） */
const openRunRecords = (row: DynamicApi) => {
  router.push({ path: "/system/dyapi/run", query: { ownerType: "API", ownerId: row.id, ownerName: row.name } });
};
/** 数据处理流使用帮助抽屉 */
const helpVisible = ref(false);
const loadRoleData = () => {
  roleDataLoading.value = true;
  roleApi()
    .getSimpleRoleList()
    .then(res => {
      roleList.value = res.data;
      roleDataLoading.value = false;
    })
    .catch(() => (roleDataLoading.value = false));
};
onMounted(() => {
  loadRoleData();
  mittBus.on("roleChange", () => loadRoleData());
  mittBus.on("dyApiChange", () => proTableRef.value?.getTableList());
});

// ==================== 版本管理 ====================
const versionDialogVisible = ref(false);const versionApi = ref<DynamicApi>();

const openVersionDialog = (row: DynamicApi) => {
  versionApi.value = row;
  versionDialogVisible.value = true;
};

const fetchVersions = (pageNum: number, pageSize: number) =>
  dyApi().getVersions({ id: versionApi.value!.id!, pageNum, pageSize });

const restoreVersion = (version: number) => dyApi().restoreVersion(versionApi.value!.id!, version);

const deleteVersion = (version: number) => dyApi().deleteVersion(versionApi.value!.id!, version);

const onVersionChanged = () => proTableRef.value?.getTableList();
</script>
<style lang="scss" scoped>
.dyapi-header {
  display: flex;
  gap: 12px;
  align-items: center;
  width: 100%;
  min-width: 0;
}

.dyapi-header__intro {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dyapi-header__help {
  flex: none;
  width: 28px;
  height: 28px;
  padding: 0;
  color: var(--el-text-color-secondary);
}
</style>
