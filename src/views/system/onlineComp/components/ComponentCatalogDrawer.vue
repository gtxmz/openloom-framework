<template>
  <el-drawer v-model="visible" title="可用组件" size="900px" destroy-on-close :close-on-click-modal="false">
    <div class="catalog">
      <aside class="catalog__side">
        <el-radio-group v-model="platformFilter" size="small" class="catalog__platform">
          <el-radio-button value="pc">PC</el-radio-button>
          <el-radio-button value="mobile">移动</el-radio-button>
        </el-radio-group>

        <div class="side-item" :class="{ active: activeCategory === null }" @click="activeCategory = null">
          <span>全部</span>
          <span class="side-item__count">{{ platformItems.length }}</span>
        </div>

        <div v-for="group in categoryGroups" :key="group.source" class="side-group">
          <div class="side-group__title">{{ SOURCE_LABELS[group.source] }}</div>
          <div
            v-for="category in group.categories"
            :key="category.name"
            class="side-item"
            :class="{ active: activeCategory === category.key }"
            @click="activeCategory = category.key"
          >
            <span>{{ category.name }}</span>
            <span class="side-item__count">{{ category.count }}</span>
          </div>
        </div>
      </aside>

      <main class="catalog__main">
        <el-input v-model="keyword" placeholder="搜索组件名、中文名或分类" clearable>
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>

        <div class="catalog__hint">
          当前平台可用 {{ filtered.length }} 个组件；图标推荐 <code>&lt;IconValue icon="ep:xxx" :size="16" /&gt;</code>（双端可用），
          也可用组件自身的 icon 属性。
        </div>

        <div class="catalog__list">
          <div v-for="item in filtered" :key="item.source + '/' + item.name" class="item" :class="'is-' + item.usage">
            <div class="item__head">
              <span class="item__title">{{ item.title }}</span>
              <span class="item__usage" :class="'is-' + item.usage">{{ USAGE_LABELS[item.usage] }}</span>
            </div>
            <div class="item__name">
              <code>{{ item.name }}</code>
              <span class="item__meta">{{ SOURCE_LABELS[item.source] }} · {{ item.category }}</span>
            </div>
            <div v-if="item.note" class="item__note">{{ item.note }}</div>
            <div class="item__foot">
              <el-button size="small" type="primary" plain @click="insert(item)">插入</el-button>
              <el-button v-if="item.props?.length" size="small" text @click="toggleProps(item.name)">
                {{ expanded.has(item.name) ? "收起属性" : "查看常用属性" }}
              </el-button>
            </div>
            <div v-if="expanded.has(item.name)" class="item__props">
              <code v-for="prop in item.props" :key="prop">:{{ prop }}</code>
            </div>
          </div>
          <el-empty v-if="!filtered.length" description="没有匹配的组件" />
        </div>
      </main>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Search } from "@element-plus/icons-vue";
import { COMPONENT_CATALOG, type CatalogItem, type CatalogSource, type CatalogUsage } from "@/components/designer/online/componentsCatalog";
import type { PlatformType } from "@/components/designer/types";

defineOptions({ name: "ComponentCatalogDrawer" });

const props = withDefaults(
  defineProps<{
    /** 当前编辑平台，决定默认筛选 */
    platform?: PlatformType;
  }>(),
  { platform: "pc" }
);

const emit = defineEmits<{ insert: [snippet: string, name: string] }>();

const SOURCE_LABELS: Record<CatalogSource, string> = {
  "element-plus": "Element Plus",
  vant: "Vant",
  framework: "框架组件"
};

const USAGE_LABELS: Record<CatalogUsage, string> = {
  recommended: "推荐",
  supported: "需注意",
  avoid: "不建议"
};

const USAGE_ORDER: Record<CatalogUsage, number> = { recommended: 0, supported: 1, avoid: 2 };

const visible = ref(false);
const keyword = ref("");
const platformFilter = ref<PlatformType>(props.platform);
const activeCategory = ref<string | null>(null);
const expanded = ref(new Set<string>());

watch(
  () => props.platform,
  next => {
    platformFilter.value = next;
  }
);

watch(platformFilter, () => {
  activeCategory.value = null;
});

/** 当前平台可用的组件（按用途与名称排序） */
const platformItems = computed(() =>
  COMPONENT_CATALOG.filter(item => item.platforms.includes(platformFilter.value)).sort(
    (a, b) => USAGE_ORDER[a.usage] - USAGE_ORDER[b.usage] || a.name.localeCompare(b.name)
  )
);

/** 左侧分类（来源 × 分类），计数跟随平台筛选 */
const categoryGroups = computed(() => {
  const sources: CatalogSource[] = ["element-plus", "vant", "framework"];
  return sources
    .map(source => {
      const items = platformItems.value.filter(item => item.source === source);
      const categories = new Map<string, number>();
      items.forEach(item => categories.set(item.category, (categories.get(item.category) ?? 0) + 1));
      return {
        source,
        categories: Array.from(categories.entries()).map(([name, count]) => ({ key: `${source}/${name}`, name, count }))
      };
    })
    .filter(group => group.categories.length > 0);
});

const filtered = computed(() => {
  const text = keyword.value.trim().toLowerCase();
  return platformItems.value.filter(item => {
    if (activeCategory.value && `${item.source}/${item.category}` !== activeCategory.value) return false;
    if (!text) return true;
    return [item.name, item.kebab ?? "", item.title, item.category].some(value => value.toLowerCase().includes(text));
  });
});

function toggleProps(name: string) {
  const next = new Set(expanded.value);
  if (next.has(name)) next.delete(name);
  else next.add(name);
  expanded.value = next;
}

/** 只负责派发片段，插入结果提示由宿主按编辑器真实返回决定 */
function insert(item: CatalogItem) {
  emit("insert", item.snippet, item.name);
}

function open() {
  visible.value = true;
  keyword.value = "";
  expanded.value = new Set();
}

defineExpose({ open });
</script>

<style scoped lang="scss">
.catalog {
  display: flex;
  gap: 16px;
  height: 100%;
  min-height: 0;
}

.catalog__side {
  width: 168px;
  flex-shrink: 0;
  overflow-y: auto;
  padding-right: 6px;
  border-right: 1px solid var(--el-border-color-lighter);
}

.catalog__platform {
  margin-bottom: 10px;
}

.side-group {
  margin-top: 12px;
}

.side-group__title {
  padding: 4px 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
}

.side-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 8px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  border-radius: 4px;
  cursor: pointer;

  &:hover {
    background: var(--el-fill-color-light);
  }

  &.active {
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
  }
}

.side-item__count {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.catalog__main {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
  min-height: 0;
}

.catalog__hint {
  margin: 8px 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);

  code {
    padding: 1px 4px;
    border-radius: 3px;
    background: var(--el-fill-color-light);
  }
}

.catalog__list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  align-content: start;
  padding-bottom: 8px;
}

.item {
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-bg-color);

  &.is-avoid {
    opacity: 0.75;
    border-style: dashed;
  }
}

.item__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.item__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.item__usage {
  flex-shrink: 0;
  padding: 0 6px;
  font-size: 11px;
  line-height: 18px;
  border-radius: 9px;
  color: var(--el-color-success);
  background: var(--el-color-success-light-9);

  &.is-supported {
    color: var(--el-color-warning);
    background: var(--el-color-warning-light-9);
  }

  &.is-avoid {
    color: var(--el-text-color-secondary);
    background: var(--el-fill-color);
  }
}

.item__name {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 4px;

  code {
    font-size: 12px;
    color: var(--el-color-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.item__meta {
  flex-shrink: 0;
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.item__note {
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
}

.item__foot {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 8px;
}

.item__props {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;

  code {
    padding: 1px 6px;
    font-size: 11px;
    border-radius: 3px;
    color: var(--el-text-color-regular);
    background: var(--el-fill-color-light);
  }
}
</style>
