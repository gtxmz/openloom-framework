<template>
  <el-drawer v-model="visible" :title="`版本历史 - ${scene?.name ?? ''}`" size="620px" destroy-on-close>
    <div v-loading="loading" class="scene-version">
      <el-alert :closable="false" class="scene-version__tip" show-icon type="info">
        发布后运行中的场景立即使用该版本快照；回滚会写入新的草稿版本，需再发布才生效。
      </el-alert>
      <div v-if="!loading && !versions.length" class="scene-version__bootstrap">
        <span>该场景还没有任何版本记录，发布当前配置后 AI 生成才可使用。</span>
        <el-button size="small" type="primary" :loading="operating" @click="publishCurrent">发布当前配置</el-button>
      </div>
      <ProTable
        class="scene-version__table"
        :columns="columns"
        :data="versions"
        :pagination="false"
        :tool-button="false"
        :show-search="false"
        size="small"
      >
        <template #version="{ row }">v{{ row.version }}</template>
        <template #status="{ row }">
          <div class="scene-version__status">
            <el-tag size="small" :type="statusType(row.status)">{{ statusLabel(row.status) }}</el-tag>
            <el-tag v-if="row.current" size="small" effect="plain" type="primary">当前版本</el-tag>
          </div>
        </template>
        <template #operation="{ row }">
          <el-tooltip :enterable="false" content="发布此版本" effect="dark" placement="top">
            <el-button
              class="minBtn"
              :disabled="row.status === 'PUBLISHED' || operating"
              icon="Promotion"
              link
              type="primary"
              @click="publish(row)"
            />
          </el-tooltip>
          <el-tooltip :enterable="false" content="回滚为此版本（生成草稿）" effect="dark" placement="top">
            <el-button
              class="minBtn"
              :disabled="row.status === 'PUBLISHED' || operating"
              icon="RefreshLeft"
              link
              type="warning"
              @click="rollback(row)"
            />
          </el-tooltip>
        </template>
      </ProTable>
      <el-empty v-if="!loading && !versions.length" description="暂无版本记录" :image-size="70" />
    </div>
  </el-drawer>
</template>

<script lang="ts" setup>
import { reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import ProTable from "@/components/ProTable/index.vue";
import type { ColumnProps } from "@/components/ProTable/interface";
import { aiGenApi, type AiSceneConfig, type AiSceneStatus, type AiSceneVersionItem } from "@/ai/api";

defineOptions({ name: "AiSceneVersionDrawer" });

const emits = defineEmits<{ (e: "onDataChange"): void }>();

const visible = ref(false);
const loading = ref(false);
const operating = ref(false);
const scene = ref<AiSceneConfig | null>(null);
const versions = ref<AiSceneVersionItem[]>([]);

const STATUS_LABEL: Record<AiSceneStatus, string> = {
  DRAFT: "草稿",
  PUBLISHED: "已发布",
  ARCHIVED: "已归档"
};

const statusLabel = (status?: AiSceneStatus) => (status ? STATUS_LABEL[status] ?? status : "草稿");
const statusType = (status?: AiSceneStatus): "success" | "warning" | "info" => {
  if (status === "PUBLISHED") return "success";
  if (status === "ARCHIVED") return "info";
  return "warning";
};

const columns = reactive<ColumnProps<AiSceneVersionItem>[]>([
  { prop: "version", label: "版本", width: 90 },
  { prop: "status", label: "状态", width: 170 },
  { prop: "createTime", label: "创建时间", minWidth: 170 },
  { prop: "operation", label: "操作", width: 100, fixed: "right" }
]);

async function loadVersions() {
  if (!scene.value?.id) return;
  loading.value = true;
  try {
    const { data } = await aiGenApi().sceneVersionList(scene.value.id);
    versions.value = data ?? [];
  } catch {
    // 全局拦截器已提示
  }
  loading.value = false;
}

const isCancel = (error: unknown) => error === "cancel" || error === "close";

/** 发布指定版本：切换发布指针并回写场景配置 */
async function publish(row: AiSceneVersionItem) {
  if (!scene.value?.id) return;
  try {
    await ElMessageBox.confirm(`发布 v${row.version}？运行中的场景将立即使用该版本。`, "发布版本", {
      type: "warning"
    });
  } catch (error) {
    if (isCancel(error)) return;
    throw error;
  }
  operating.value = true;
  try {
    await aiGenApi().scenePublish(scene.value.id, row.version);
    ElMessage.success(`已发布 v${row.version}`);
    await loadVersions();
    emits("onDataChange");
  } catch {
    // 全局拦截器已提示
  }
  operating.value = false;
}

/** 回滚到指定版本：写入新的草稿版本，需要再发布才生效 */
async function rollback(row: AiSceneVersionItem) {
  if (!scene.value?.id) return;
  try {
    await ElMessageBox.confirm(
      `以 v${row.version} 的快照生成新的草稿版本？回滚后需在编辑页确认并发布才生效。`,
      "回滚版本",
      { type: "warning" }
    );
  } catch (error) {
    if (isCancel(error)) return;
    throw error;
  }
  operating.value = true;
  try {
    await aiGenApi().sceneRollback(scene.value.id, row.version);
    ElMessage.success("已回滚为草稿，请确认后发布");
    await loadVersions();
    emits("onDataChange");
  } catch {
    // 全局拦截器已提示
  }
  operating.value = false;
}

/** 发布当前配置：仅用于无任何版本记录的存量场景，按当前配置生成首个版本并发布 */
async function publishCurrent() {
  if (!scene.value?.id) return;
  try {
    await ElMessageBox.confirm("按当前场景配置生成首个版本并发布？", "发布当前配置", { type: "warning" });
  } catch (error) {
    if (isCancel(error)) return;
    throw error;
  }
  operating.value = true;
  try {
    await aiGenApi().scenePublish(scene.value.id);
    ElMessage.success("已发布当前配置");
    await loadVersions();
    emits("onDataChange");
  } catch {
    // 全局拦截器已提示
  }
  operating.value = false;
}

/** 打开展口：加载该场景全部版本（版本号倒序） */
async function acceptParams(target: AiSceneConfig) {
  scene.value = target;
  versions.value = [];
  visible.value = true;
  await loadVersions();
}

defineExpose({ acceptParams });
</script>

<style lang="scss" scoped>
.scene-version {
  display: flex;
  flex-direction: column;
  gap: 10px;
  height: 100%;

  &__tip {
    flex-shrink: 0;
  }

  &__bootstrap {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 12px;
    font-size: 13px;
    color: var(--el-text-color-regular);
    background: var(--el-fill-color-light);
    border-radius: 4px;
  }

  &__table {
    flex: 1;
    min-height: 0;
  }

  &__status {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
  }
}
</style>
