<template>
  <div class="container">
    <div v-if="dyPageId" class="status-bar">
      <el-alert
        v-if="versionBehind"
        type="error"
        :closable="false"
        show-icon
        :title="`当前生效 v${dynamicPage.version ?? 0} 不是最新版本（最新 v${dynamicPage.latestVersion ?? 0}）`"
        description="运行中的页面仍使用当前生效版本；可在列表页「版本管理」中把任意历史版本恢复为当前生效版本。"
      />
      <el-alert
        v-if="dynamicPage.hasDraft"
        type="warning"
        :closable="false"
        show-icon
        :title="`存在未发布的草稿${dynamicPage.draftUpdateTime ? `（保存于 ${dynamicPage.draftUpdateTime}）` : ''}`"
        description="画布当前编辑的是草稿内容，请在列表页点击「发布」后才会对运行中的页面生效。"
      />
    </div>
    <div class="content">
      <Designer ref="designerRef" :schema="schema" :saving="saving" @save="saveDraft" :platform="platform">
        <template #title>
          <div class="title">
            <span>父文件夹</span>
            <span class="parent-select">
              <DynamicPageSelect v-model="dynamicPage.parentId" :dir="true" placeholder="请选择父文件夹" />
            </span>
            <span>排序</span>
            <span><el-input-number v-model="dynamicPage.sort" :step="10" :min="0" /></span>
            <span>启用</span>
            <span><el-switch v-model="dynamicPage.enable" /></span>
            <span class="ai-entry">
              <el-tooltip :enterable="false" content="通过对话分析与修改页面结构；生成结果校验通过后可一键应用到画布" effect="dark" placement="top" popper-class="ai-entry-tooltip">
                <el-button size="small" :disabled="!dyPageId" @click="aiPanelVisible = true">
                  <Icon icon="ep:magic-stick" width="15" />
                  <span class="ai-entry__text">AI 生成</span>
                </el-button>
              </el-tooltip>
            </span>
          </div>
        </template>
      </Designer>
    </div>
    <AiDevPanel
      ref="aiPanelRef"
      v-model:visible="aiPanelVisible"
      :key="AI_SCENE_KEY"
      :scene-key="AI_SCENE_KEY"
      biz-type="dyPage"
      :biz-id="dyPageId ?? ''"
      :title="dynamicPage.name || '动态页面'"
      :params="aiSceneParams"
      :quick-actions="[{ label: '派生移动端', prompt: '把当前页面派生为移动端版本' }]"
      @apply="applyAiChanges"
    />
  </div>
</template>
<script setup lang="ts">
import Designer from "@/components/designer/index.vue";
import { type DesignerPlatform, PageSchema } from "@/components/designer/types";
import DynamicPageSelect from "@/components/SelectDynamicPage/index.vue";
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { onBeforeRouteLeave, useRoute } from "vue-router";
import { Icon } from "@iconify/vue/dist/offline";
import { dyPageApi } from "@/api/modules/system/dyPage";
import { ElMessage } from "element-plus";
import mittBus from "@/utils/mittBus";
import { useTabsStore } from "@/stores/modules/tabs";
import AiDevPanel from "@/ai/ui/AiDevPanel.vue";
import type { DyPageSnapshot } from "@/ai/scenes/dyPage/workspace";
// 副作用导入：向 AI 内核注册动态页面场景
import "@/ai/scenes";

/** AI 场景键（须与后端 sys_ai_scene.sceneKey 一致） */
const AI_SCENE_KEY = "dyPage";

const route = useRoute();
const tabsStore = useTabsStore();
const dyPageId = ref(route.params && (route.params.dyPageId as string));
const platform = ref(route.params && (route.params.platform as DesignerPlatform));
const dynamicPage = ref<DynamicPage>({
  name: "",
  isDir: false,
  sort: 10,
  enable: true,
  platform: "all",
  shareable: false,
  shareLoginRequired: true
});
const schema = ref<PageSchema>();
const saving = ref(false);
const designerRef = ref<InstanceType<typeof Designer>>();
const aiPanelRef = ref<InstanceType<typeof AiDevPanel>>();
const aiPanelVisible = ref(false);
/** AI 工作副本：每次改动都会刷新，用户点「应用」时才回灌画布并保存草稿 */
const aiSnapshot = ref<DyPageSnapshot | null>(null);

/** AI 场景参数：读取实时画布 Schema，接收改动后的工作副本，校验条目可定位到画布节点 */
const aiSceneParams = computed(() => ({
  getSchema: () => designerRef.value?.getSchema() ?? schema.value,
  getPlatform: () => platform.value ?? "pc",
  onSnapshot: (snapshot: DyPageSnapshot) => {
    aiSnapshot.value = snapshot;
  },
  onLocate: (componentId: string) => {
    designerRef.value?.locateComponent(componentId);
  }
}));

/** 已保存内容快照（JSON 字符串），用于未保存离开提示 */
const baseline = ref("");

function snapshotSchema() {
  return JSON.stringify(designerRef.value?.getSchema() ?? schema.value ?? {});
}

function isDirty() {
  return baseline.value !== "" && snapshotSchema() !== baseline.value;
}

function takeBaseline() {
  baseline.value = snapshotSchema();
}

/** AI 是否正在生成：离开会中断本次生成（已产生的步骤仍保留在记录中） */
const aiRunning = computed(() => aiPanelRef.value?.isRunning === true);

/** 离开确认文案：未保存与 AI 运行中分别提示，二者叠加时合并说明 */
function leaveConfirmMessage(action: "关闭" | "离开"): string | null {
  if (!isDirty() && !aiRunning.value) return null;
  if (isDirty() && aiRunning.value) {
    return `AI 正在生成且当前页面尚未保存，${action}会中断本次生成（已产生的步骤会保留）并丢失未保存的修改，确定要${action}吗？`;
  }
  if (aiRunning.value) {
    return `AI 正在生成，${action}会中断本次生成（已产生的步骤会保留），确定要${action}吗？`;
  }
  return `当前页面尚未保存，确定要${action}吗？`;
}

/** 页签关闭守卫：未保存或 AI 生成中时原生确认，取消则阻止关闭 */
async function tabCloseGuard(): Promise<boolean> {
  const message = leaveConfirmMessage("关闭");
  return message === null ? true : window.confirm(message);
}

/** 浏览器关闭/刷新提醒（文案由浏览器控制，无法自定义） */
function handleBeforeUnload(e: BeforeUnloadEvent) {
  if (!isDirty() && !aiRunning.value) return;
  e.preventDefault();
  e.returnValue = "";
}

onBeforeRouteLeave(() => {
  const message = leaveConfirmMessage("离开");
  return message === null ? true : window.confirm(message);
});

const guardPath = route.fullPath;

const versionBehind = computed(() => (dynamicPage.value.version ?? 0) < (dynamicPage.value.latestVersion ?? 0));

/** 校验画布内容与元数据，并回写名称/排序到编辑对象 */
const validate = (pageSchema: PageSchema) => {
  if (!pageSchema.pageName) {
    ElMessage.error("页面名称不能为空");
    return false;
  }
  if (dynamicPage.value.sort === void 0) {
    ElMessage.error("排序不能为空");
    return false;
  }
  dynamicPage.value.name = pageSchema.pageName;
  dynamicPage.value.schema = JSON.stringify(pageSchema);
  return true;
};

/**
 * 加载页面详情；reloadCanvas=true 时用编辑内容（有草稿取草稿，否则取当前生效）覆盖画布
 */
const loadDetail = (reloadCanvas: boolean) =>
  dyPageApi()
    .getById(dyPageId.value)
    .then(res => {
      dynamicPage.value = res.data;
      if (!dynamicPage.value.platform) {
        ElMessage.error("动态页面信息无平台字段，已默认为双平台");
        platform.value = "all";
      } else {
        platform.value = dynamicPage.value.platform;
      }
      if (reloadCanvas) {
        const content = dynamicPage.value.hasDraft ? dynamicPage.value.draftSchema : dynamicPage.value.schema;
        if (content) {
          schema.value = JSON.parse(content);
        }
      }
      return res.data;
    });

/**
 * 保存草稿：只写草稿与元数据，不影响运行中的页面；默认保存成功后关闭当前页签回列表
 *
 * @returns 是否保存成功（AI 应用链据此决定回滚画布）
 */
const saveDraft = async (pageSchema: PageSchema, closeAfter = true): Promise<boolean> => {
  if (!dynamicPage.value || saving.value) {
    return false;
  }
  if (!validate(pageSchema)) {
    return false;
  }
  saving.value = true;
  try {
    await dyPageApi().saveDraft(dynamicPage.value);
    ElMessage.success(closeAfter ? "已保存，请在列表页发布后生效" : "AI 改动已应用到画布并保存草稿");
    mittBus.emit("dyPageChange");
    await nextTick();
    takeBaseline();
    // 保存成功后关闭当前页签（自动跳转到相邻页签；保存时未保存标记已清除，不会被关闭守卫拦截）
    if (closeAfter) {
      await tabsStore.removeTabs(route.fullPath);
    }
    return true;
  } catch (e) {
    console.error(e);
    return false;
  } finally {
    saving.value = false;
  }
};

/**
 * 应用 AI 改动：快照回灌画布（Designer 监听 schema 变化后重建），并立即保存草稿
 * <p>保存失败时恢复画布与元数据快照，让页面回到应用前状态（不产生未保存标记），用户可重试。</p>
 *
 * @param done 应用结果回调（AiDevPanel 据此决定按钮是否置为「已应用」）
 */
async function applyAiChanges(done?: (ok: boolean) => void) {
  const snapshot = aiSnapshot.value;
  if (!snapshot) {
    done?.(false);
    return;
  }
  const prevSchema = schema.value ? (JSON.parse(JSON.stringify(schema.value)) as PageSchema) : undefined;
  const prevPage = { ...dynamicPage.value };
  schema.value = JSON.parse(JSON.stringify(snapshot.schema));
  await nextTick();
  const ok = await saveDraft(snapshot.schema, false);
  if (!ok) {
    schema.value = prevSchema;
    dynamicPage.value = prevPage;
    await nextTick();
    ElMessage.warning("应用失败，已回滚到应用前的画布内容，可重试");
  }
  done?.(ok);
}

onMounted(async () => {
  window.addEventListener("beforeunload", handleBeforeUnload);
  tabsStore.addBeforeCloseGuard(guardPath, tabCloseGuard);
  if (dyPageId.value) {
    //编辑
    await loadDetail(true);
  }
  if (route.params.dyParentId) {
    dynamicPage.value.parentId = route.params.dyParentId as string;
  }
  // 新增模式：将路由携带的平台参数写入 dynamicPage（编辑模式下由后端数据覆盖）
  if (!dyPageId.value && route.params.platform) {
    dynamicPage.value.platform = route.params.platform as DesignerPlatform;
  }
  await nextTick();
  takeBaseline();
});

onBeforeUnmount(() => {
  window.removeEventListener("beforeunload", handleBeforeUnload);
  tabsStore.removeBeforeCloseGuard(guardPath);
});
</script>
<style scoped lang="scss">
.container {
  height: 100%;
  display: flex;
  position: relative;
  flex-direction: column;
  .status-bar {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 6px 8px 0;
    background: #ffffff;
    flex-shrink: 0;
  }
  .title {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    background: #ffffff;
    width: 100%;
    padding: 5px;
    flex-shrink: 0;
  }
  .parent-select {
    flex-shrink: 0;
    width: 220px;

    :deep(.el-tree-select) {
      width: 100%;
    }
  }
  .ai-entry {
    margin-left: auto;

    .ai-entry__text {
      margin-left: 4px;
    }
  }
  .content {
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }
}
</style>
<style lang="scss">
.ai-entry-tooltip {
  max-width: 280px;
  white-space: normal;
  line-height: 1.6;
}
</style>
