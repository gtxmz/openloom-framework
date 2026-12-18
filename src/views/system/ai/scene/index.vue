<template>
  <div class="table-box">
    <ProTable ref="proTableRef" :columns="columns" :pagination="true" :request-api="fetchSceneList">
      <template #tableHeader="scope: { selectedListIds: string[]; isSelected: boolean }">
        <el-tooltip
          :disabled="canAddScene"
          content="已注册场景均已建档，无需新增；删除记录后可在此补建"
          placement="top"
        >
          <span class="header-action">
            <el-button circle plain type="primary" :disabled="!canAddScene" @click="openDialog('add')">
              <Icon icon="ep:plus" width="20" />
            </el-button>
          </span>
        </el-tooltip>
        <el-popconfirm
          :title="`确定删除选中的${scope.selectedListIds.length}个场景？`"
          width="220"
          @confirm="batchDelete(scope.selectedListIds)"
        >
          <template #reference>
            <span class="ml12">
              <el-button :disabled="!scope.isSelected" circle plain type="danger">
                <Icon icon="ep:delete" width="20" />
              </el-button>
            </span>
          </template>
        </el-popconfirm>
      </template>
      <template #operation="scope: { row: AiSceneConfig }">
        <el-tooltip :enterable="false" content="编辑" effect="dark" placement="top">
          <el-button class="minBtn" icon="Edit" link type="primary" @click="openDialog('update', scope.row)" />
        </el-tooltip>
        <el-tooltip
          :enterable="false"
          :content="canPublish(scope.row) ? '发布' : '已发布，暂无可发布内容'"
          effect="dark"
          placement="top"
        >
          <span class="op-icon-wrap">
            <el-button
              class="minBtn"
              :disabled="!canPublish(scope.row)"
              :loading="publishingId === scope.row.id"
              icon="Promotion"
              link
              type="primary"
              @click="publishScene(scope.row)"
            />
          </span>
        </el-tooltip>
        <el-tooltip :enterable="false" content="版本历史" effect="dark" placement="top">
          <el-button class="minBtn" icon="Clock" link type="primary" @click="openVersions(scope.row)" />
        </el-tooltip>
        <el-popconfirm
          :hide-after="0"
          :title="`确定删除场景[${scope.row.name}]？`"
          width="220"
          @confirm="batchDelete([scope.row.id!])"
        >
          <template #reference>
            <span class="minBtn">
              <el-button :loading="deletingId === scope.row.id" icon="Delete" link type="danger" />
            </span>
          </template>
        </el-popconfirm>
      </template>
    </ProTable>
    <SceneDialog ref="sceneDialogRef" :model-list="modelList" @on-data-change="reload" />
    <SceneVersionDrawer ref="sceneVersionDrawerRef" @on-data-change="reload" />
  </div>
</template>

<script lang="tsx" setup>
import { computed, onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { Icon } from "@iconify/vue/offline";
import ProTable from "@/components/ProTable/index.vue";
import type { ColumnProps, ProTableInstance } from "@/components/ProTable/interface";
import { aiGenApi, type AiSceneConfig } from "@/ai/api";
import { listScenes } from "@/ai/core/registry";
import { aiModelApi } from "@/api/modules/system/ai";
import VersionStatusTag from "@/components/VersionStatusTag/index.vue";
// 副作用导入：注册前端场景，工具目录与提示词版本均来自此处
import "@/ai/scenes";
import SceneDialog from "./sceneDialog.vue";
import SceneVersionDrawer from "./sceneVersionDrawer.vue";

defineOptions({ name: "AiScene" });

const proTableRef = ref<ProTableInstance>();
const sceneDialogRef = ref<InstanceType<typeof SceneDialog>>();
const sceneVersionDrawerRef = ref<InstanceType<typeof SceneVersionDrawer>>();
const modelList = ref<AiModelVO[]>([]);
const deletingId = ref("");
const publishingId = ref("");
const statusLoadingId = ref("");
/** 已建档的场景键：新增入口只用于「已注册但未建档」的场景 */
const existingSceneKeys = ref<string[]>([]);
const sceneKeysLoading = ref(true);
const addableScenes = computed(() => listScenes().filter(scene => !existingSceneKeys.value.includes(scene.key)));
const canAddScene = computed(() => !sceneKeysLoading.value && addableScenes.value.length > 0);

async function refreshExistingSceneKeys() {
  try {
    const { data } = await aiGenApi().sceneList({ pageNum: 1, pageSize: 500 });
    existingSceneKeys.value = (data?.data ?? []).map(item => item.sceneKey).filter(Boolean);
  } catch {
    // 全局拦截器已提示；下拉仍列出候选，保存时由后端唯一约束兜底
  }
  sceneKeysLoading.value = false;
}

/** 列表默认按创建时间倒序 */
const fetchSceneList = (params: Record<string, unknown>) => {
  return aiGenApi().sceneList({ ...params, sortParam: { prop: "createTime", asc: false } });
};

const modelName = (modelId?: string) => {
  if (!modelId) return "";
  return modelList.value.find(model => model.id === modelId)?.name ?? modelId;
};

const columns = reactive<ColumnProps<AiSceneConfig>[]>([
  { type: "selection", fixed: "left", width: 50 },
  { prop: "sceneKey", label: "场景键", minWidth: 140, search: { el: "input" }, showOverflowTooltip: true },
  {
    prop: "publishedVersion",
    label: "版本",
    width: 175,
    render: scope => (
      <VersionStatusTag
        version={scope.row.publishedVersion ?? 0}
        latestVersion={scope.row.latestVersion ?? 0}
        hasDraft={scope.row.hasDraft}
      />
    )
  },
  { prop: "name", label: "场景名称", minWidth: 160, search: { el: "input" }, showOverflowTooltip: true },
  {
    prop: "modelId",
    label: "默认模型",
    minWidth: 160,
    showOverflowTooltip: true,
    render: scope => modelName(scope.row.modelId)
  },
  {
    prop: "enabled",
    label: "启用",
    width: 90,
    search: { el: "select" },
    enum: [
      { label: "启用", value: true },
      { label: "停用", value: false }
    ],
    render: scope => (
      <el-switch
        model-value={scope.row.enabled}
        loading={statusLoadingId.value === scope.row.id}
        onChange={(val: boolean) => handleChangeStatus(scope.row, val)}
      />
    )
  },
  { prop: "maxSteps", label: "步数上限", width: 100, align: "right" },
  { prop: "maxTokensPerRun", label: "Token 上限", width: 120, align: "right" },
  { prop: "createTime", label: "创建时间", width: 170 },
  { prop: "operation", label: "操作", width: 190, fixed: "right" }
]);

const reload = () => {
  refreshExistingSceneKeys();
  proTableRef.value?.getTableList();
};

const openDialog = (mode: OpenDialogTypeWithoutView, row?: AiSceneConfig) => {
  sceneDialogRef.value?.acceptParams(mode, row);
};

const openVersions = (row: AiSceneConfig) => {
  sceneVersionDrawerRef.value?.acceptParams(row);
};

/** 无版本记录可发布当前配置；最新版本仍是草稿可发布最新草稿；已是最新发布版本则禁用 */
const canPublish = (row: AiSceneConfig) => {
  if (!row.latestVersion) return true;
  return row.hasDraft === true;
};

const isCancelClick = (error: unknown) => error === "cancel" || error === "close";

/** 列表发布：不传版本号，后端无版本记录时按当前配置建版本，否则发布最新草稿 */
const publishScene = async (row: AiSceneConfig) => {
  if (!row.id || !canPublish(row)) return;
  const text = row.latestVersion
    ? `发布最新草稿 v${row.latestVersion}？发布后运行中的场景立即使用该版本。`
    : "按当前场景配置生成首个版本并发布？";
  try {
    await ElMessageBox.confirm(text, "发布版本", { type: "warning" });
  } catch (error) {
    if (isCancelClick(error)) return;
    throw error;
  }
  publishingId.value = row.id;
  try {
    await aiGenApi().scenePublish(row.id);
    ElMessage.success(row.latestVersion ? `已发布 v${row.latestVersion}` : "已发布当前配置");
    reload();
  } catch {
    // 全局拦截器已提示
  }
  publishingId.value = "";
};

/** 启停只走专用接口，避免全字段更新误清空详情字段 */
const handleChangeStatus = async (row: AiSceneConfig, val: boolean) => {
  if (!row.id) return;
  statusLoadingId.value = row.id;
  try {
    await aiGenApi().sceneSetEnabled(row.id, val);
    ElMessage.success("操作成功");
    reload();
  } catch {
    // 全局拦截器已提示
  }
  statusLoadingId.value = "";
};

const batchDelete = async (ids: string[]) => {
  if (!ids.length) return;
  deletingId.value = ids.length === 1 ? ids[0] : "";
  try {
    await aiGenApi().sceneDelete(ids);
    ElMessage.success("删除成功！");
    reload();
  } catch {
    // 全局拦截器已提示
  }
  deletingId.value = "";
};

onMounted(async () => {
  // 一次取全量模型：列表用于回显名称，弹窗按「对话模型 + 启用」过滤
  const [{ data }] = await Promise.all([
    aiModelApi().getList({ pageNum: 1, pageSize: 500 }),
    refreshExistingSceneKeys()
  ]);
  modelList.value = data?.data ?? [];
});
</script>

<style lang="scss" scoped>
.header-action {
  display: inline-flex;
}

// 与其它列表页操作列一致：置灰时仍可 hover 出 tooltip
.op-icon-wrap {
  display: inline-flex;
  vertical-align: middle;
}
</style>
