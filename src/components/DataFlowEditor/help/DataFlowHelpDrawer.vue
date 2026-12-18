<template>
  <el-drawer
    :model-value="modelValue"
    title="数据处理流使用帮助"
    size="min(1080px, 92vw)"
    append-to-body
    class="df-help-drawer"
    @update:model-value="value => emit('update:modelValue', value)"
  >
    <div v-loading="loading" class="df-help-center">
      <aside class="df-help-nav">
        <button
          class="df-help-nav__item"
          :class="{ 'is-active': current === QUICK_START_KEY }"
          type="button"
          @click="current = QUICK_START_KEY"
        >
          <Icon icon="carbon:idea" width="16" height="16" class="df-help-nav__icon" />
          <span class="df-help-nav__label">快速上手</span>
        </button>

        <template v-for="group in navGroups" :key="group.key">
          <div class="df-help-nav__group">{{ group.label }}</div>
          <button
            v-for="meta in group.metas"
            :key="meta.type"
            class="df-help-nav__item"
            :class="{ 'is-active': current === meta.type }"
            type="button"
            @click="current = meta.type"
          >
            <Icon :icon="iconOf(meta)" width="16" height="16" class="df-help-nav__icon" />
            <span class="df-help-nav__label">{{ meta.displayName }}</span>
          </button>
        </template>
      </aside>

      <section ref="contentRef" class="df-help-content">
        <template v-if="current === QUICK_START_KEY">
          <h3 class="df-help-content__title">快速上手</h3>
          <div v-for="section in quickStartSections" :key="section.id" class="df-help-section">
            <h4 class="df-help-section__title">{{ section.title }}</h4>
            <GuideBlockRenderer :blocks="section.blocks" />
          </div>
          <div v-if="loadFailed" class="df-help-empty">
            节点说明暂时无法加载（可能是接口不可用），可关闭帮助后重新打开重试；快速上手不受影响。
          </div>
        </template>

        <template v-else-if="currentMeta">
          <h3 class="df-help-content__title">{{ currentMeta.displayName }}</h3>
          <p v-if="currentGuide?.summary" class="df-help-summary">{{ currentGuide.summary }}</p>
          <div v-for="section in nodeSections" :key="section.id" class="df-help-section">
            <h4 class="df-help-section__title">{{ section.title }}</h4>
            <GuideParamTable v-if="section.params" :meta="currentMeta" :notes="currentGuide?.paramNotes" />
            <GuideBlockRenderer v-else :blocks="section.blocks" />
          </div>
        </template>
      </section>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { Icon } from "@iconify/vue/offline";
import { dataFlow } from "@/api/modules/system/dataFlow";
import type { DfMaterializeBudget, DfNodeTypeMeta } from "../types/meta";
import { GROUP_LABELS, GROUP_MEMBERS, GROUP_ORDER } from "../groups";
import { resolveDataFlowNodeIcon } from "../nodes/nodeDisplay";
// 导入即完成内置节点指南注册（副作用）
import { getNodeGuide } from "./guides";
import type { GuideSection } from "./guides/types";
import GuideBlockRenderer from "./blocks/GuideBlockRenderer.vue";
import GuideParamTable from "./GuideParamTable.vue";
import { buildQuickStartSections } from "./quickstart";

/**
 * 数据处理流使用帮助：左侧目录（快速上手 + 按分组的节点清单）+ 右侧内容。
 * <p>节点元数据自行按场景拉取，两处入口（设计器工具栏、动态接口列表页头）自包含；未注册指南的节点回退后端说明 + 参数表。</p>
 */
defineOptions({ name: "DataFlowHelpDrawer" });

const props = withDefaults(
  defineProps<{
    /** 是否显示 */
    modelValue: boolean;
    /** 场景（API=动态接口；TASK=定时任务，影响输出节点与发布说明） */
    scene?: DataFlowOwnerType;
    /** 物化预算上限（内存型节点约束；不传时抽屉自行拉取） */
    budget?: DfMaterializeBudget | null;
    /** 打开时定位到的节点类型（空表示保持上次浏览位置；用于属性面板的帮助入口） */
    initialType?: string | null;
  }>(),
  { scene: "API", budget: null, initialType: null }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: boolean): void;
}>();

/** 快速上手目录键 */
const QUICK_START_KEY = "quickstart";

/** 当前选中项（快速上手或节点类型） */
const current = ref<string>(QUICK_START_KEY);
/** 节点元数据 */
const metas = ref<DfNodeTypeMeta[]>([]);
/** 抽屉自拉的物化预算（宿主未传时使用） */
const localBudget = ref<DfMaterializeBudget | null>(null);
/** 加载中 */
const loading = ref(false);
/** 节点元数据加载失败 */
const loadFailed = ref(false);
/** 内容区（切换目录时回到顶部） */
const contentRef = ref<HTMLElement>();

/** 物化预算：优先宿主传入 */
const budget = computed(() => props.budget ?? localBudget.value);

/** 当前物化预算上限文案（数值来自平台配置，取不到时不写具体数字） */
const budgetText = computed(() => {
  const rows = Number(budget.value?.maxRows);
  const bytes = Number(budget.value?.maxBytes);
  if (!Number.isFinite(rows) || rows <= 0 || !Number.isFinite(bytes) || bytes <= 0) {
    return "由平台配置控制";
  }
  const mb = bytes / (1024 * 1024);
  return `${rows.toLocaleString("zh-CN")} 行 / ${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
});

/** 快速上手分节 */
const quickStartSections = computed(() => buildQuickStartSections(props.scene, budgetText.value));

/** 当前节点元数据 */
const currentMeta = computed(() => metas.value.find(meta => meta.type === current.value) ?? null);

/** 当前节点指南（未注册为 undefined） */
const currentGuide = computed(() => (currentMeta.value ? getNodeGuide(currentMeta.value.type) : undefined));

/** 左侧目录分组（变量输出并入数据输出展示） */
const navGroups = computed(() =>
  GROUP_ORDER.map(key => ({
    key,
    label: GROUP_LABELS[key],
    metas: metas.value.filter(meta => (GROUP_MEMBERS[key] ?? [key]).includes(meta.group))
  })).filter(group => group.metas.length > 0)
);

/** 节点图标（与画布/节点库同口径：业务扩展 > 内置图标 > 分组默认） */
const iconOf = (meta: DfNodeTypeMeta): string => resolveDataFlowNodeIcon(meta.type, meta.group);

/** 参数说明节（渲染时插在「数据怎么变」之后） */
interface RenderSection extends GuideSection {
  /** 是否为参数说明节 */
  params?: boolean;
}

/** 节点内容分节（五段：能做什么 / 数据怎么变 / 参数说明 / 用法示例 / 注意事项） */
const nodeSections = computed<RenderSection[]>(() => {
  const meta = currentMeta.value;
  if (!meta) {
    return [];
  }
  const guide = currentGuide.value;
  const sections: RenderSection[] = guide
    ? guide.sections.map(section => ({ ...section }))
    : [
        {
          id: "description",
          title: "节点说明",
          blocks: meta.description ? [{ kind: "p", text: meta.description }] : []
        }
      ];
  const transformIndex = sections.findIndex(section => section.id === "transform");
  const insertAt = transformIndex >= 0 ? transformIndex + 1 : Math.min(1, sections.length);
  sections.splice(insertAt, 0, { id: "params", title: "参数说明", blocks: [], params: true });
  return sections;
});

/** 元数据是否包含指定节点类型 */
const hasMetaOf = (type: string): boolean => metas.value.some(meta => meta.type === type);

/** 打开时按入参定位节点：元数据已就绪且不存在该类型时回退快速上手 */
const applyInitialType = (): void => {
  const type = props.initialType;
  if (!type) return;
  current.value = metas.value.length && !hasMetaOf(type) ? QUICK_START_KEY : type;
};

/** 元数据加载完成后兜底：当前选中项已不存在（如场景切换、接口失败）则回退快速上手 */
const fallbackUnknownCurrent = (): void => {
  if (current.value === QUICK_START_KEY) return;
  if (!hasMetaOf(current.value)) {
    current.value = QUICK_START_KEY;
  }
};

/** 拉取节点元数据与物化预算（打开时执行一次，失败允许重开重试） */
const ensureLoaded = async (): Promise<void> => {
  if (loading.value || metas.value.length) {
    return;
  }
  loading.value = true;
  loadFailed.value = false;
  try {
    const typesResult = await dataFlow()
      .nodeTypes(props.scene, { silent: true, loading: false })
      .catch(() => null);
    if (Array.isArray(typesResult?.data)) {
      metas.value = typesResult.data;
    } else {
      loadFailed.value = true;
    }
    if (!props.budget) {
      const budgetResult = await dataFlow()
        .materializeBudget()
        .catch(() => null);
      if (budgetResult?.data) {
        localBudget.value = budgetResult.data;
      }
    }
  } finally {
    loading.value = false;
    fallbackUnknownCurrent();
  }
};

watch(
  () => props.modelValue,
  visible => {
    if (visible) {
      applyInitialType();
      ensureLoaded();
    }
  },
  { immediate: true }
);

watch(
  () => props.initialType,
  type => {
    if (props.modelValue && type) {
      current.value = type;
    }
  }
);

watch(
  () => props.scene,
  () => {
    metas.value = [];
    localBudget.value = null;
    current.value = QUICK_START_KEY;
    if (props.modelValue) {
      ensureLoaded();
    }
  }
);

watch(current, () => {
  nextTick(() => {
    contentRef.value?.scrollTo({ top: 0 });
  });
});
</script>

<style lang="scss">
/*
 * 抽屉 append-to-body 后内部结构经 Teleport 渲染，scoped 选择器无法命中 el-drawer 的模板节点，
 * 因此 body 布局必须用非 scoped 的全局样式（与仓内其它 append-to-body 弹窗同口径）。
 */
.df-help-drawer .el-drawer__body {
  display: flex;
  min-height: 0;
  padding: 0;
  overflow: hidden;
}
</style>

<style scoped lang="scss">
.df-help-center {
  display: flex;
  flex: 1;
  min-width: 0;
  min-height: 0;
}

.df-help-nav {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 2px;
  width: 216px;
  padding: 12px 10px 20px;
  overflow-y: auto;
  background: var(--el-fill-color-lighter);
  border-right: 1px solid var(--el-border-color-lighter);
}

.df-help-nav__item {
  display: flex;
  gap: 8px;
  align-items: center;
  width: 100%;
  padding: 7px 10px;
  font: inherit;
  font-size: 13px;
  color: var(--el-text-color-regular);
  text-align: left;
  cursor: pointer;
  background: none;
  border: none;
  border-radius: 6px;
}

.df-help-nav__item:hover {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.df-help-nav__item.is-active {
  font-weight: 600;
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.df-help-nav__icon {
  flex: none;
  color: inherit;
}

.df-help-nav__label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.df-help-nav__group {
  padding: 14px 10px 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
}

.df-help-content {
  flex: 1;
  min-width: 0;
  padding: 16px 24px 32px;
  overflow-y: auto;
}

.df-help-content__title {
  margin: 0 0 6px;
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.df-help-summary {
  margin: 0 0 16px;
  font-size: 12px;
  line-height: 1.7;
  color: var(--el-text-color-secondary);
}

.df-help-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 18px;
}

.df-help-section__title {
  margin: 0;
  padding-left: 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  border-left: 3px solid var(--el-color-primary);
}

.df-help-empty {
  margin-top: 16px;
  padding: 10px 12px;
  font-size: 12px;
  line-height: 1.7;
  color: var(--el-text-color-secondary);
  background: var(--el-color-info-light-9, #f4f4f5);
  border-radius: 6px;
}
</style>
