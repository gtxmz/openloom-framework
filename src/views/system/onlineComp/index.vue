<template>
  <div class="table-box">
    <ProTable
      ref="proTableRef"
      :columns="columns"
      :pagination="false"
      :request-api="onlineCompApi().getList"
      row-key="id"
      title="在线组件列表"
      :row-class-name="tableRowClassName"
    >
      <!-- 表格 header 按钮 -->
      <template #tableHeader>
        <el-tooltip :enterable="false" content="新增在线组件" effect="dark" placement="top">
          <el-button v-auth="SUPER_ADMIN" circle plain type="primary" @click="addOnlineComp()">
            <Icon icon="ep:plus" width="20" />
          </el-button>
        </el-tooltip>
        <el-tooltip :enterable="false" content="从示例创建（自动编译双端产物）" effect="dark" placement="top">
          <el-button
            v-auth="SUPER_ADMIN"
            class="ml12"
            circle
            plain
            type="primary"
            @click="openExampleDialog"
          >
            <Icon icon="ep:document-add" width="20" />
          </el-button>
        </el-tooltip>
        <el-tooltip :enterable="false" content="使用说明" effect="dark" placement="top">
          <el-button class="ml12" circle plain type="warning" @click="guideRef?.open()">
            <Icon icon="mdi:chat-question-outline" width="20" />
          </el-button>
        </el-tooltip>
      </template>
      <template #enableHeader>
          <span class="icon-container">
            启用<IconHelp>启用/停用只影响在设计器的组件列表中是否能看到<br />已经引用的页面不受影响</IconHelp>
          </span>
      </template>
      <!-- 操作列 -->
      <template #operation="scope">
        <el-tooltip :enterable="false" content="编辑" effect="dark" placement="top">
          <el-button v-auth="SUPER_ADMIN" class="minBtn" icon="Edit" link type="primary" @click="editOnlineComp(scope.row)" />
        </el-tooltip>
        <el-tooltip :enterable="false" content="发布" effect="dark" placement="top">
          <span class="minBtn">
            <el-popconfirm
              :hide-after="0"
              :title="`确定发布组件[${scope.row.name}]？发布后新版本立即对运行中的页面生效。`"
              width="300"
              @confirm="publishComp(scope.row)"
            >
              <template #reference>
                <el-button
                  v-auth="SUPER_ADMIN"
                  :loading="publishingId === scope.row.id"
                  icon="Promotion"
                  link
                  type="primary"
                />
              </template>
            </el-popconfirm>
          </span>
        </el-tooltip>
        <el-tooltip
          :enterable="false"
          content="查看全部引用：含当前生效、草稿与历史版本"
          effect="dark"
          placement="top"
        >
          <el-button
            v-auth="SUPER_ADMIN"
            class="minBtn"
            icon="View"
            link
            type="primary"
            @click="openRefDialog(scope.row)"
          />
        </el-tooltip>
        <el-tooltip
          :enterable="false"
          content="版本管理：查看版本、恢复、删除与版本对比"
          effect="dark"
          placement="top"
        >
          <el-button
            v-auth="SUPER_ADMIN"
            class="minBtn"
            icon="Files"
            link
            type="primary"
            @click="openVersionDialog(scope.row)"
          />
        </el-tooltip>
        <el-tooltip
          :enterable="false"
          content="删除前校验：仅检查动态页面/业务视图的当前生效内容与草稿；历史版本中的引用不会阻止删除"
          effect="dark"
          placement="top"
        >
          <span class="ml12 minBtn">
            <el-button
              v-auth="SUPER_ADMIN"
              :loading="deletingId === scope.row.id"
              icon="Delete"
              link
              type="danger"
              @click="deleteComp(scope.row)"
            />
          </span>
        </el-tooltip>
      </template>
    </ProTable>

    <el-dialog
      v-model="exampleDialogVisible"
      title="从示例创建在线组件"
      width="760px"
      align-center
      destroy-on-close
      class="online-example-dialog"
    >
      <el-form label-width="88px">
        <el-form-item label="选择示例" required>
          <div class="example-filters">
            <el-input v-model="exampleKeyword" placeholder="搜索名称、编码或说明" clearable />
          </div>
          <div class="example-list">
            <div
              v-for="item in filteredExampleMeta"
              :key="item.key"
              class="example-card"
              :class="{ 'is-active': exampleForm.key === item.key }"
              @click="pickExample(item)"
            >
              <div class="example-card__head">
                <span class="example-card__name">{{ item.name }}</span>
                <el-tag size="small" effect="plain" type="info">x-online-{{ item.code }}</el-tag>
                <el-tag
                  size="small"
                  effect="plain"
                  :type="item.platform === 'all' ? 'success' : item.platform === 'mobile' ? 'warning' : 'primary'"
                >
                  {{ examplePlatformText(item.platform) }}
                </el-tag>
              </div>
              <div class="example-card__desc">{{ item.description }}</div>            </div>
            <el-empty v-if="!filteredExampleMeta.length" class="example-empty" description="没有匹配的示例" :image-size="60" />
          </div>
        </el-form-item>
        <el-form-item label="组件编码" required>
          <el-input
            v-model="exampleForm.code"
            placeholder="小写字母开头，可含数字与短横线"
            @blur="normalizeExampleCode"
          />
        </el-form-item>
        <el-form-item label="组件名称" required>
          <el-input v-model="exampleForm.name" placeholder="物料显示名称" />
        </el-form-item>
      </el-form>
      <div class="example-tip">
        创建时会按示例声明的平台编译源码并保存为草稿，随后进入编辑页；发布后设计器才能拖入使用。
      </div>
      <template #footer>
        <el-button :disabled="creating" @click="exampleDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" :disabled="!exampleForm.key" @click="createFromExample">创建并编辑</el-button>
      </template>
    </el-dialog>

    <OnlineCompGuideDrawer ref="guideRef" />

    <OnlineCompRefDialog v-model="refDialogVisible" :comp="activeComp" />

    <VersionHistoryDialog
      v-model="versionDialogVisible"
      title="组件版本"
      :fetch-versions="fetchVersions"
      :restore="restoreVersion"
      :remove="deleteVersion"
      allow-delete
      allow-diff
      :draft-update-time="activeComp?.draftUpdateTime"
      restore-scope-text="组件生效内容（代码、元数据、产物、适用平台）切换为所选版本。"
      keep-scope-text="未发布草稿保持不变；版本号不回退，后续发布继续递增。"
      @diff="openVersionDiff"
      @changed="onVersionChanged"
    />

    <OnlineCompVersionDiffDialog v-model="versionDiffVisible" :comp="diffComp" />
  </div>
</template>

<script lang="tsx" setup>
import { computed, reactive, ref, watch } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { Icon } from "@iconify/vue/dist/offline";
import type { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import ProTable from "@/components/ProTable/index.vue";
import { SUPER_ADMIN } from "@/config";
import { onlineCompApi } from "@/api/modules/system/onlineComp";
import { clearOnlineArtifactCache } from "@/components/designer/online/artifactLoader";
import { hasPerms } from "@/utils/perms";
import { router } from "@/routers";
import { ONLINE_COMP_EXAMPLE_META, examplePlatformText, loadOnlineCompExample } from "./examples";
import type { OnlineCompExampleMeta } from "./examples";
import { filterExamples } from "./examples/filter";
import OnlineCompGuideDrawer from "./components/OnlineCompGuideDrawer.vue";
import OnlineCompRefDialog from "./components/OnlineCompRefDialog.vue";
import OnlineCompVersionDiffDialog from "./components/OnlineCompVersionDiffDialog.vue";
import VersionStatusTag from "@/components/VersionStatusTag/index.vue";
import VersionHistoryDialog from "@/components/VersionHistoryDialog/index.vue";
import IconHelp from "@/components/IconHelp/index.vue";

const CODE_PATTERN = /^[a-z][a-z0-9-]{1,49}$/;

const proTableRef = ref<ProTableInstance>();
const guideRef = ref<InstanceType<typeof OnlineCompGuideDrawer>>();
const deletingId = ref<string>();
const publishingId = ref<string>();
const refDialogVisible = ref(false);
const versionDialogVisible = ref(false);
const versionDiffVisible = ref(false);
/** 引用检查/版本管理当前操作的组件快照 */
const activeComp = ref<OnlineComp>();
const diffComp = ref<OnlineComp>();

const PLATFORM_META: Record<OnlineCompPlatform, { text: string; type: "primary" | "warning" | "success" }> = {
  pc: { text: "PC 专用", type: "primary" },
  mobile: { text: "移动专用", type: "warning" },
  all: { text: "双平台", type: "success" }
};

const platformOf = (row: OnlineComp): OnlineCompPlatform => row.platform ?? "all";

const columns = reactive<ColumnProps<OnlineComp>[]>([
  {
    prop: "name",
    label: "组件名称",
    align: "left",
    minWidth: 200,
    fixed: "left",
    search: { el: "input" },
    render: scope => (
      <span style="display: inline-flex; align-items: center; gap: 6px;">
        <Icon icon={scope.row.icon || "mdi:puzzle-outline"} width="18" />
        <span>{scope.row.name}</span>
      </span>
    )
  },
  {
    prop: "code",
    label: "组件编码",
    minWidth: 180,
    search: { el: "input" },
    render: scope => <span>{`x-online-${scope.row.code}`}</span>
  },
  {
    prop: "groupName",
    label: "物料分组",
    width: 130,
    search: { el: "input" },
    render: scope => scope.row.groupName || "在线组件"
  },
  {
    prop: "platform",
    label: "平台",
    width: 110,
    search: { el: "select" },
    enum: [
      { label: "PC 专用", value: "pc" },
      { label: "移动专用", value: "mobile" },
      { label: "双平台", value: "all" }
    ],
    render: scope => {
      const meta = PLATFORM_META[platformOf(scope.row)];
      return (
        <el-tag size="small" type={meta.type} effect="plain">
          {meta.text}
        </el-tag>
      );
    }
  },
  {
    prop: "status",
    label: "状态",
    width: 100,
    search: { el: "select" },
    enum: [
      { label: "草稿", value: "DRAFT" },
      { label: "已发布", value: "PUBLISHED" }
    ],
    render: scope =>
      scope.row.status === "PUBLISHED" ? <el-tag type="success">已发布</el-tag> : <el-tag type="info">草稿</el-tag>
  },
  {
    prop: "version",
    label: "版本",
    width: 175,
    render: scope => (
      <VersionStatusTag
        version={scope.row.version}
        latestVersion={scope.row.latestVersion}
        hasDraft={scope.row.hasDraft}
      />
    )
  },
  {
    prop: "enable",
    label: "启用",
    width: 100,
    search: { el: "select" },
    enum: [
      { label: "启用", value: true },
      { label: "禁用", value: false }
    ],
    render: scope => (
      <el-switch
        model-value={scope.row.enable}
        active-value={true}
        inactive-value={false}
        disabled={!hasPerms(SUPER_ADMIN)}
        loading={scope.row.id === changingStatusId.value}
        onUpdate:model-value={(value: boolean) => setEnable(scope.row, value)}
      />
    )
  },
  { prop: "sort", label: "排序", width: 80 },
  {
    prop: "description",
    label: "说明",
    minWidth: 200,
    showOverflowTooltip: true
  },
  { prop: "updateTime", label: "更新时间", width: 170 },
  { prop: "operation", label: "操作", width: 160, fixed: "right" }
]);

const changingStatusId = ref<string>();

const tableRowClassName = ({ row }: { row: OnlineComp; rowIndex: number }) => {
  const status = row.status;
  return status === "DRAFT" ? "table-row-disabled" : "";
};

const addOnlineComp = () => {
  router.push("/system/onlineComp/add");
};

const editOnlineComp = (row: OnlineComp) => {
  router.push(`/system/onlineComp/edit/${row.id}`);
};

const exampleDialogVisible = ref(false);
const creating = ref(false);
const exampleForm = reactive({ key: "", code: "", name: "" });
const exampleKeyword = ref("");
const filteredExampleMeta = computed(() => filterExamples(ONLINE_COMP_EXAMPLE_META, exampleKeyword.value));

/** 筛选后当前选中项不可见时清空，避免提交页面上看不到的示例 */
watch(filteredExampleMeta, list => {
  if (exampleForm.key && !list.some(item => item.key === exampleForm.key)) {
    exampleForm.key = "";
    exampleForm.code = "";
    exampleForm.name = "";
  }
});

function pickExample(item: OnlineCompExampleMeta) {
  exampleForm.key = item.key;
  exampleForm.code = item.code;
  exampleForm.name = item.name;
}

function openExampleDialog() {
  const first = filteredExampleMeta.value[0];
  if (first) pickExample(first);
  exampleDialogVisible.value = true;
}

function normalizeExampleCode() {
  exampleForm.code = exampleForm.code.trim().toLowerCase().replace(/\s+/g, "-");
}

/** 从示例一键创建：按需加载示例源码 → 编译双端 → 保存草稿 → 进入编辑页 */
async function createFromExample() {
  const code = exampleForm.code.trim();
  if (!CODE_PATTERN.test(code)) {
    ElMessage.error("组件编码只能由小写字母、数字和短横线组成，且以字母开头（2-50 位）");
    return;
  }
  if (!exampleForm.name.trim()) {
    ElMessage.error("请填写组件名称");
    return;
  }
  creating.value = true;
  try {
    const example = await loadOnlineCompExample(exampleForm.key);
    if (!example) {
      ElMessage.warning("请选择示例");
      return;
    }
    // 动态加载编译器，列表页首屏不引入 compiler-sfc
    const { compileOnlineSfc } = await import("@/components/designer/online/compiler");
    const artifactPc = example.sourcePc ? await compileOnlineSfc(example.sourcePc, code) : undefined;
    const artifactMobile = example.sourceMobile ? await compileOnlineSfc(example.sourceMobile, code) : undefined;
    const res = await onlineCompApi().saveDraft({
      code,
      name: exampleForm.name.trim(),
      icon: "",
      groupName: "",
      description: example.description,
      meta: example.meta,
      sourcePc: example.sourcePc,
      sourceMobile: example.sourceMobile,
      artifactPc: artifactPc ? JSON.stringify(artifactPc) : "",
      artifactMobile: artifactMobile ? JSON.stringify(artifactMobile) : "",
      compilerVersion: artifactPc?.compilerVersion ?? artifactMobile?.compilerVersion,
      enable: true,
      sort: 10
    });
    clearOnlineArtifactCache();
    exampleDialogVisible.value = false;
    ElMessage.success(`已从示例创建「${exampleForm.name.trim()}」，可继续编辑后发布`);
    if (res.data) {
      router.push(`/system/onlineComp/edit/${res.data}`);
    } else {
      proTableRef.value?.getTableList();
    }
  } catch (e: any) {
    const issues = Array.isArray(e?.issues) ? e.issues : [];
    if (issues.length) {
      const detail = issues
        .map((issue: any) => (issue.line ? `第 ${issue.line} 行：${issue.message}` : issue.message))
        .join("；");
      ElMessageBox.alert(detail, "示例源码编译失败", { type: "error" });
    } else if (e?.message) {
      ElMessage.error(String(e.message));
    } else {
      console.error(e);
    }
  } finally {
    creating.value = false;
  }
}

const publishComp = (row: OnlineComp) => {
  publishingId.value = row.id;
  onlineCompApi()
    .publish(row.id!)
    .then(res => {
      const version = Number(res.data ?? 0);
      ElMessage.success(version > 0 ? `发布成功，当前版本 v${version}` : "内容未变化，无需发布");
      clearOnlineArtifactCache();
      proTableRef.value?.getTableList();
    })
    .finally(() => {
      publishingId.value = undefined;
    });
};

const openRefDialog = (row: OnlineComp) => {
  activeComp.value = row;
  refDialogVisible.value = true;
};

const openVersionDialog = (row: OnlineComp) => {
  activeComp.value = row;
  versionDialogVisible.value = true;
};

const fetchVersions = (pageNum: number, pageSize: number) =>
  onlineCompApi().getVersions({ id: activeComp.value!.id!, pageNum, pageSize });

const restoreVersion = (version: number) => onlineCompApi().restoreVersion(activeComp.value!.id!, version);

const deleteVersion = (version: number) => onlineCompApi().deleteVersion(activeComp.value!.id!, version);

const openVersionDiff = () => {
  diffComp.value = activeComp.value;
  versionDiffVisible.value = true;
};

const onVersionChanged = async () => {
  clearOnlineArtifactCache();
  proTableRef.value?.getTableList();
  if (!activeComp.value?.id) return;
  const res = await onlineCompApi().getById(activeComp.value.id);
  if (res.data) activeComp.value = res.data;
};

const deleteComp = async (row: OnlineComp) => {
  deletingId.value = row.id;
  try {
    const res = await onlineCompApi().getReferences(row.id!);
    const refs = res.data;
    if (refs?.blockingCount) {
      activeComp.value = row;
      refDialogVisible.value = true;
      ElMessage.warning(`该组件被 ${refs.blockingCount} 处当前生效或草稿内容引用，无法删除`);
      return;
    }
    const historyTip = refs?.historyCount
      ? `历史版本中另有 ${refs.historyCount} 处引用，不会阻止删除。`
      : "";
    await ElMessageBox.confirm(`确定删除组件[${row.name}]？使用该组件的页面将无法正常渲染。${historyTip}`, "删除确认", {
      confirmButtonText: "删除",
      cancelButtonText: "取消",
      type: "warning"
    });
    await onlineCompApi().delete(row.id!);
    ElMessage.success("删除成功");
    clearOnlineArtifactCache();
    proTableRef.value?.getTableList();
  } catch {
    // ElMessageBox 取消或接口报错（全局拦截器已提示）
  } finally {
    deletingId.value = "";
  }
};

const setEnable = (row: OnlineComp, enable: boolean) => {
  changingStatusId.value = row.id;
  onlineCompApi()
    .setEnable(row.id!, enable)
    .then(() => {
      ElMessage.success("更新成功");
      changingStatusId.value = "";
      proTableRef.value?.getTableList();
    })
    .catch(() => (changingStatusId.value = ""));
};
</script>

<style lang="scss" scoped>
.ml12 {
  margin-left: 12px;
}

.example-filters {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  margin-bottom: 8px;
}

.example-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  width: 100%;
  max-height: 360px;
  overflow-y: auto;
  padding-right: 4px;
}

.example-empty {
  grid-column: 1 / -1;
  padding: 8px 0;
}

.example-card {
  padding: 8px 10px;
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.15s;

  &:hover {
    border-color: var(--el-color-primary-light-5);
    background: var(--el-fill-color-lighter);
  }

  &.is-active {
    border-color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
  }

  .example-card__head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    row-gap: 4px;
  }

  .example-card__name {
    font-size: 14px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .example-card__desc {
    margin-top: 4px;
    font-size: 12px;
    line-height: 1.6;
    color: var(--el-text-color-secondary);
  }
}

.example-tip {
  padding: 8px 10px;
  border-radius: 4px;
  background: var(--el-fill-color-light);
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}
</style>

<style lang="scss">
.online-example-dialog {
  .el-dialog__body {
    max-height: calc(92vh - 180px);
    overflow-y: auto;
  }
}
</style>
