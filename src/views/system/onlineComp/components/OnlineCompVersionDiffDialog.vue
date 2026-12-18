<template>
  <el-dialog
    v-model="visible"
    title="版本对比"
    width="1100px"
    top="5vh"
    destroy-on-close
    draggable
    :close-on-click-modal="false"
  >
    <div class="diff-header">
      <div class="diff-side">
        <span class="diff-side__label">旧版本</span>
        <el-select v-model="leftKey" class="diff-select" placeholder="选择版本">
          <el-option v-for="option in options" :key="option.value" :label="option.label" :value="option.value" />
        </el-select>
        <el-tag v-if="leftPlatformText" size="small" type="info" effect="plain">{{ leftPlatformText }}</el-tag>
      </div>
      <el-tooltip content="交换对比方向" effect="dark" placement="top">
        <el-button class="swap-btn" circle size="small" icon="Switch" @click="swap" />
      </el-tooltip>
      <div class="diff-side">
        <span class="diff-side__label">新版本</span>
        <el-select v-model="rightKey" class="diff-select" placeholder="选择版本">
          <el-option v-for="option in options" :key="option.value" :label="option.label" :value="option.value" />
        </el-select>
        <el-tag v-if="rightPlatformText" size="small" type="info" effect="plain">{{ rightPlatformText }}</el-tag>
      </div>
      <span v-if="sameSide" class="same-hint">两侧选择相同，差异为空</span>
    </div>

    <el-tabs v-model="activeTab" class="diff-tabs">
      <el-tab-pane label="代码差异" name="code">
        <div class="diff-toolbar">
          <el-radio-group v-model="activePlatform" size="small">
            <el-radio-button value="pc">PC 端</el-radio-button>
            <el-radio-button value="mobile">移动端</el-radio-button>
          </el-radio-group>
          <div class="diff-toolbar__divider" />
          <span v-if="diffCountText" class="diff-count" :class="{ 'is-same': changeCount === 0 }">
            {{ diffCountText }}
          </span>
          <div class="diff-nav">
            <el-tooltip content="上一处差异" effect="dark" placement="top">
              <el-button size="small" :disabled="!changeCount" icon="ArrowUp" @click="gotoChange(-1)" />
            </el-tooltip>
            <span class="diff-index">{{ changeCount ? `${changeIndex + 1} / ${changeCount}` : "0 / 0" }}</span>
            <el-tooltip content="下一处差异" effect="dark" placement="top">
              <el-button size="small" :disabled="!changeCount" icon="ArrowDown" @click="gotoChange(1)" />
            </el-tooltip>
          </div>
          <div class="diff-toolbar__spacer" />
          <el-checkbox v-model="ignoreWhitespace" size="small">忽略空白</el-checkbox>
          <el-checkbox v-model="hideUnchanged" size="small">折叠未变区域</el-checkbox>
          <el-radio-group v-model="diffLayout" size="small">
            <el-radio-button value="side">并排</el-radio-button>
            <el-radio-button value="inline">行内</el-radio-button>
          </el-radio-group>
        </div>
        <div v-loading="loading" class="code-diff">
          <el-empty v-if="!codePair" :description="emptyCodeText" :image-size="70" />
          <MonacoDiffEditor
            v-else
            ref="diffRef"
            :original="codePair.original"
            :modified="codePair.modified"
            language="vue-sfc"
            :side-by-side="diffLayout === 'side'"
            :ignore-whitespace="ignoreWhitespace"
            :hide-unchanged-regions="hideUnchanged"
            height="calc(90vh - 300px)"
            @diff-ready="onDiffReady"
          />
        </div>
      </el-tab-pane>
      <el-tab-pane label="元数据差异" name="meta">
        <div v-loading="loading" class="meta-diff">
          <MetaDiffPanel :old-meta="leftContent?.meta" :new-meta="rightContent?.meta" />
        </div>
      </el-tab-pane>
    </el-tabs>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { onlineCompApi } from "@/api/modules/system/onlineComp";
import { registerOnlineCompEditorLanguage } from "@/components/designer/online/editor/registerOnlineCompEditorLanguage";
import { platformLabel, resolvePlatform } from "@/components/designer/online/utils/platformMode";
import MonacoDiffEditor from "./MonacoDiffEditor.vue";
import MetaDiffPanel from "./meta/MetaDiffPanel.vue";

defineOptions({ name: "OnlineCompVersionDiffDialog" });

const props = defineProps<{
  /** 组件快照（用于版本号与草稿标记） */
  comp?: OnlineComp | null;
}>();

const visible = defineModel<boolean>({ default: false });

const activeTab = ref("code");
const activePlatform = ref<"pc" | "mobile">("pc");
const leftKey = ref("current");
const rightKey = ref("draft");
const versions = ref<OnlineCompVersion[]>([]);
const loading = ref(false);
const contents = reactive<Record<string, OnlineCompVersionContent | undefined>>({});

const diffRef = ref<InstanceType<typeof MonacoDiffEditor>>();
const ignoreWhitespace = ref(false);
const hideUnchanged = ref(true);
const diffLayout = ref<"side" | "inline">("side");
/** 当前内容差了多少处（由编辑器 diff 完成后回传） */
const changeCount = ref(0);
/** 当前定位到的差异序号（0 起） */
const changeIndex = ref(0);

/** 可对比项：当前草稿（有草稿时）、当前生效、历史版本 */
const options = computed(() => {
  const list: Array<{ label: string; value: string }> = [];
  if (props.comp?.hasDraft) {
    list.push({ label: "当前草稿", value: "draft" });
  }
  list.push({
    label: props.comp?.version ? `当前生效 v${props.comp.version}` : "当前生效（未发布）",
    value: "current"
  });
  versions.value.forEach(item => list.push({ label: `v${item.version}`, value: String(item.version) }));
  return list;
});

const sameSide = computed(() => leftKey.value === rightKey.value);
const leftContent = computed(() => contents[leftKey.value]);
const rightContent = computed(() => contents[rightKey.value]);

const codePair = computed(() => {
  const original = activePlatform.value === "pc" ? leftContent.value?.sourcePc : leftContent.value?.sourceMobile;
  const modified = activePlatform.value === "pc" ? rightContent.value?.sourcePc : rightContent.value?.sourceMobile;
  if (!original || !modified) return null;
  return { original, modified };
});

const emptyCodeText = computed(() => {
  const platform = activePlatform.value === "pc" ? "PC 端" : "移动端";
  const leftMissing = !(activePlatform.value === "pc" ? leftContent.value?.sourcePc : leftContent.value?.sourceMobile);
  const rightMissing = !(activePlatform.value === "pc" ? rightContent.value?.sourcePc : rightContent.value?.sourceMobile);
  if (leftMissing && rightMissing) return `两侧都没有${platform}源码`;
  return `${leftMissing ? "旧版本" : "新版本"}没有${platform}源码，无法对比`;
});

/** 版本适用平台：版本表不存平台列，按该版本元数据/源码派生 */
function contentPlatform(content: OnlineCompVersionContent | undefined): string {
  if (!content) return "";
  return platformLabel(resolvePlatform(content.meta, content.sourcePc, content.sourceMobile));
}

const leftPlatformText = computed(() => contentPlatform(leftContent.value));
const rightPlatformText = computed(() => contentPlatform(rightContent.value));

const diffCountText = computed(() => {
  if (!codePair.value) return "";
  if (sameSide.value) return "两端代码完全一致";
  return changeCount.value > 0 ? `${changeCount.value} 处差异` : "两端代码完全一致";
});

function onDiffReady(count: number) {
  changeCount.value = count;
  changeIndex.value = 0;
}

/** 环形跳转：越界回到首/末处 */
function gotoChange(offset: -1 | 1) {
  if (!changeCount.value) return;
  const next = (changeIndex.value + offset + changeCount.value) % changeCount.value;
  changeIndex.value = next;
  diffRef.value?.revealChange(next);
}

// 切换版本/端/布局后差异集合会重算，先清零避免显示上一轮的序号
watch([leftKey, rightKey, activePlatform, diffLayout], () => {
  changeCount.value = 0;
  changeIndex.value = 0;
});

// 缺端导致编辑器卸载时同步清空计数
watch(codePair, value => {
  if (!value) {
    changeCount.value = 0;
    changeIndex.value = 0;
  }
});

/** 按对比项加载内容并缓存，切换版本不重复请求 */
const inflight = new Map<string, Promise<void>>();

async function ensureLoaded(key: string) {
  if (!props.comp?.id || contents[key]) return;
  const pending = inflight.get(key);
  if (pending) return pending;
  const task = (async () => {
    const version = /^\d+$/.test(key) ? Number(key) : undefined;
    const res = await onlineCompApi().getVersionContent({ id: props.comp!.id!, version });
    contents[key] = res.data ?? undefined;
  })().finally(() => inflight.delete(key));
  inflight.set(key, task);
  return task;
}

async function loadContents() {
  if (!props.comp?.id) return;
  loading.value = true;
  try {
    await Promise.all([ensureLoaded(leftKey.value), ensureLoaded(rightKey.value)]);
  } finally {
    loading.value = false;
  }
}

async function loadVersions() {
  if (!props.comp?.id) return;
  const res = await onlineCompApi().getVersions({ id: props.comp.id, pageNum: 1, pageSize: 100 });
  versions.value = res.data?.list ?? [];
}

function swap() {
  const left = leftKey.value;
  leftKey.value = rightKey.value;
  rightKey.value = left;
}

watch(
  () => props.comp?.id,
  () => {
    Object.keys(contents).forEach(key => delete contents[key]);
    versions.value = [];
  }
);

watch(visible, async open => {
  if (!open) return;
  registerOnlineCompEditorLanguage();
  activeTab.value = "code";
  activePlatform.value = "pc";
  leftKey.value = "current";
  await loadVersions();
  const latest = versions.value[0]?.version;
  rightKey.value = props.comp?.hasDraft ? "draft" : latest ? String(latest) : "current";
  await loadContents();
});

watch([leftKey, rightKey], loadContents);
</script>

<style lang="scss" scoped>
.diff-header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;

  .diff-side {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .diff-side__label {
    color: var(--el-text-color-secondary);
    font-size: 13px;
  }

  .diff-select {
    width: 200px;
  }

  .swap-btn {
    margin: 0 4px;
  }

  .same-hint {
    margin-left: auto;
    color: var(--el-color-warning);
    font-size: 12px;
  }
}

.diff-tabs {
  :deep(.el-tabs__content) {
    overflow: visible;
  }
}

.diff-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;

  &__divider {
    width: 1px;
    height: 16px;
    background: var(--el-border-color-lighter);
  }

  &__spacer {
    flex: 1;
  }

  .diff-count {
    font-size: 12px;
    font-weight: 600;
    color: var(--el-color-warning);

    &.is-same {
      font-weight: 400;
      color: var(--el-color-success);
    }
  }

  .diff-nav {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .diff-index {
    min-width: 44px;
    font-size: 12px;
    text-align: center;
    color: var(--el-text-color-secondary);
  }
}

.code-diff {
  min-height: 240px;
}

.meta-diff {
  height: calc(80vh - 300px);
  overflow: auto;
}
</style>
