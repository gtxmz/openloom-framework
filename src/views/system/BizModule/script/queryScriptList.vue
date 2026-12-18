<template>
  <div class="main-box query-script-wrapper">
    <div class="table-box">
      <ProTable
        ref="proTableRef"
        :columns="columns"
        :init-param="tableParam"
        :request-api="getPageRequest"
        :show-search="false"
        :tool-button="['refresh']"
      >
        <template #tableHeader>
          <div class="script-filters">
            <el-select
              v-model="filterScene"
              class="filter-scene"
              clearable
              placeholder="全部脚本类型"
              @change="onFilterChange"
            >
              <el-option v-for="item in SCRIPT_SCENE_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
            <el-input
              v-model="filterKeyword"
              class="filter-keyword"
              clearable
              placeholder="搜索脚本名称"
              @change="onFilterChange"
              @clear="onFilterChange"
              @keyup.enter="onFilterChange"
            >
              <template #prefix>
                <Icon icon="ep:search" width="16" />
              </template>
            </el-input>
            <el-button v-auth="PERMS.BIZ_QUERY_SCRIPT_DEV" circle plain type="primary" @click="openEditor('add')">
              <Icon icon="ep:plus" width="20" />
            </el-button>
          </div>
        </template>
        <template #empty>
          <img alt="notData" src="@/assets/images/notData.png" />
          <div>暂无查询脚本</div>
        </template>
      </ProTable>
    </div>

    <QueryScriptEditor
      ref="editorRef"
      :business-id="businessId"
      :default-model-id="defaultModelId"
      @on-data-change="reload"
    />
    <QueryScriptVersionDialog ref="versionDialogRef" @on-data-change="reload" />
  </div>
</template>

<script lang="tsx" setup>
import { h, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { Icon } from "@iconify/vue/offline";
import ProTable from "@/components/ProTable/index.vue";
import type { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { bizQueryScriptApi } from "@/api/modules/system/bizQueryScript";
import { hasPerms, PERMS } from "@/utils/perms";
import QueryScriptEditor from "./queryScriptEditor.vue";
import QueryScriptVersionDialog from "./queryScriptVersionDialog.vue";
import { resolveScriptStatusMeta, SCRIPT_SCENE_LABEL, SCRIPT_SCENE_OPTIONS } from "./queryScriptConst";

defineOptions({ name: "BizQueryScriptList" });

const props = defineProps<{
  /** 设计页当前业务ID：脚本按业务归属过滤，新增脚本绑定到该业务 */
  businessId?: string;
  /** 数据模型页当前选中的模型ID，仅作为试运行时的默认模型 */
  defaultModelId?: string;
}>();

const proTableRef = ref<ProTableInstance>();
const editorRef = ref<InstanceType<typeof QueryScriptEditor>>();
const versionDialogRef = ref<InstanceType<typeof QueryScriptVersionDialog>>();

// 查询方案读场景 → 中文标签（受影响方案清单展示用）
const planSceneLabel: Record<BizQueryPlanScene, string> = {
  LIST: "列表",
  BY_IDS: "按标识",
  LOOKUP: "选择器",
  AGGREGATE: "聚合",
  EXPORT: "导出"
};

const filterScene = ref<BizQueryScriptScene | "">("");
const filterKeyword = ref("");
// ProTable 的初始化参数：变化时自动重新请求
const tableParam = reactive<{ scene?: BizQueryScriptScene; keyword?: string }>({});

/** 筛选条件应用：参数有变化时重置到第一页，无变化时直接刷新（重复回车） */
const onFilterChange = () => {
  const scene = filterScene.value || undefined;
  const keyword = filterKeyword.value.trim() || undefined;
  if (scene === tableParam.scene && keyword === tableParam.keyword) {
    proTableRef.value?.getTableList();
    return;
  }
  tableParam.scene = scene;
  tableParam.keyword = keyword;
  if (proTableRef.value) proTableRef.value.pageable.pageNum = 1;
};

// 过滤掉空参数，避免后端按空串绑定枚举报错
const getPageRequest = (params: ReqQueryScriptParams) => {
  const query: ReqQueryScriptParams = { pageNum: params.pageNum, pageSize: params.pageSize };
  if (props.businessId) query.businessId = props.businessId;
  if (params.scene) query.scene = params.scene;
  if (params.keyword) query.keyword = params.keyword;
  if (params.status) query.status = params.status;
  return bizQueryScriptApi().getPageList(query);
};

// 已发布脚本编辑后后端会回到 DRAFT（内容有更新），因此非 PUBLISHED 才允许发布
const canPublish = (row: QueryScriptVO) => row.status !== "PUBLISHED";

const columns = reactive<ColumnProps<QueryScriptVO>[]>([
  { prop: "name", label: "脚本名称", minWidth: 180, align: "left", showOverflowTooltip: true },
  {
    prop: "scene",
    label: "类型",
    width: 120,
    render: scope => <el-tag type="info">{SCRIPT_SCENE_LABEL[scope.row.scene] ?? scope.row.scene}</el-tag>
  },
  {
    prop: "status",
    label: "状态",
    width: 100,
    render: scope => {
      const meta = resolveScriptStatusMeta(scope.row.status, scope.row.currentVersion);
      return <el-tag type={meta.type}>{meta.label}</el-tag>;
    }
  },
  {
    prop: "currentVersion",
    label: "当前版本",
    width: 100,
    render: scope => (scope.row.currentVersion ? <span>v{scope.row.currentVersion}</span> : <span>-</span>)
  },
  {
    prop: "timeout",
    label: "超时",
    width: 100,
    render: scope => <span>{scope.row.timeout ? `${scope.row.timeout} 秒` : "默认"}</span>
  },
  { prop: "updateTime", label: "更新时间", width: 170 },
  {
    prop: "operation",
    label: "操作",
    width: 170,
    fixed: "right",
    render: scope => (
      <>
        {hasPerms(PERMS.BIZ_QUERY_SCRIPT_DEV) && (
          <el-tooltip enterable={false} content="编辑" effect="dark" placement="top">
            <el-button class="minBtn" icon="Edit" link type="primary" onClick={() => openEditor("update", scope.row)} />
          </el-tooltip>
        )}
        {hasPerms(PERMS.BIZ_QUERY_SCRIPT_DEBUG) && (
          <el-tooltip enterable={false} content="试运行" effect="dark" placement="top">
            <el-button
              class="minBtn"
              icon="VideoPlay"
              link
              type="primary"
              onClick={() => openEditor("debug", scope.row)}
            />
          </el-tooltip>
        )}
        <el-tooltip enterable={false} content="版本历史" effect="dark" placement="top">
          <el-button class="minBtn" icon="Clock" link type="primary" onClick={() => openVersionDialog(scope.row)} />
        </el-tooltip>
        {hasPerms(PERMS.BIZ_QUERY_SCRIPT_PUBLISH) && (
          <el-tooltip
            enterable={false}
            content={canPublish(scope.row) ? "发布" : "已发布，暂无可发布内容"}
            effect="dark"
            placement="top"
          >
            <span class="op-icon-wrap">
              <el-button
                class="minBtn"
                disabled={!canPublish(scope.row)}
                icon="Promotion"
                link
                loading={publishingId.value === scope.row.id}
                type="primary"
                onClick={() => publishScript(scope.row)}
              />
            </span>
          </el-tooltip>
        )}
        {hasPerms(PERMS.BIZ_QUERY_SCRIPT_DEV) && (
          <el-tooltip enterable={false} content="删除" effect="dark" placement="top">
            <span class="op-icon-wrap">
              <el-button
                class="minBtn"
                icon="Delete"
                link
                loading={deletingId.value === scope.row.id}
                type="danger"
                onClick={() => deleteScript(scope.row)}
              />
            </span>
          </el-tooltip>
        )}
      </>
    )
  }
]);

const reload = () => proTableRef.value?.getTableList();

const openEditor = (mode: "add" | "update" | "debug", row?: QueryScriptVO) => {
  editorRef.value?.acceptParams(mode, row);
};

const openVersionDialog = (row: QueryScriptVO) => {
  versionDialogRef.value?.acceptParams(row);
};

/** 受影响方案清单（发布/删除确认弹窗内容，用 VNode 避免拼接 HTML） */
const renderPlanList = (plans: BizQueryPlanListDTO[], intro: string) =>
  h("div", { style: "line-height: 1.8" }, [
    h("div", intro),
    h(
      "ul",
      { style: "max-height: 220px; overflow-y: auto; margin: 8px 0; padding-left: 20px" },
      plans.map(plan => h("li", `${plan.name}（${planSceneLabel[plan.scene] ?? plan.scene}）`))
    )
  ]);

const publishingId = ref("");
// 发布前展示受影响方案清单，确认后再发布
const publishScript = async (row: QueryScriptVO) => {
  if (publishingId.value) return;
  publishingId.value = row.id;
  try {
    const { data: plans } = await bizQueryScriptApi().getAffectedPlans({ id: row.id });
    if (plans?.length) {
      try {
        await ElMessageBox.confirm(
          renderPlanList(plans, `以下查询方案绑定了脚本【${row.name}】，发布后将立即生效：`),
          "发布确认",
          { confirmButtonText: "发布", cancelButtonText: "取消", type: "warning" }
        );
      } catch {
        return; // 用户取消发布
      }
    }
    await bizQueryScriptApi().publish({ id: row.id });
    ElMessage.success("发布成功");
    reload();
  } catch {
    // 失败提示由全局拦截器统一弹出，这里仅结束 loading
  } finally {
    publishingId.value = "";
  }
};

const deletingId = ref("");
// 删除前提示受影响方案（后端也会拦截，前端仅做提示）
const deleteScript = async (row: QueryScriptVO) => {
  if (deletingId.value) return;
  deletingId.value = row.id;
  try {
    const { data: plans } = await bizQueryScriptApi().getAffectedPlans({ id: row.id });
    const message = plans?.length
      ? renderPlanList(plans, `以下查询方案绑定了脚本【${row.name}】，删除后这些方案将无法取数（后端会拒绝删除）：`)
      : `确定删除脚本【${row.name}】？`;
    try {
      await ElMessageBox.confirm(message, "删除确认", {
        confirmButtonText: "删除",
        cancelButtonText: "取消",
        type: "warning"
      });
    } catch {
      return; // 用户取消删除
    }
    await bizQueryScriptApi().delete({ id: row.id });
    ElMessage.success("删除成功");
    reload();
  } catch {
    // 失败提示由全局拦截器统一弹出
  } finally {
    deletingId.value = "";
  }
};
</script>

<style lang="scss" scoped>
.query-script-wrapper {
  .script-filters {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
  }

  .filter-scene {
    width: 160px;
  }

  .filter-keyword {
    width: 240px;
  }

  // 与同排的圆形按钮保持一致（全局 .table-header .el-button 的 5px 底部间距）
  .filter-scene,
  .filter-keyword {
    margin-bottom: var(--element-spacing);
  }

  .op-icon-wrap {
    display: inline-flex;
    vertical-align: middle;
  }
}
</style>
