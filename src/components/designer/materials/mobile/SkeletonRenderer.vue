<template>
  <div class="skeleton-wrapper" :style="rootStyle">
    <!-- ==================== 设计模式：骨架屏外观模拟 + 内容拖拽区 ==================== -->
    <template v-if="isDesign">
      <div class="skeleton-design">
        <!-- 骨架屏外观模拟（始终显示，表示默认的骨架屏状态） -->
        <div class="skeleton-design-preview">
          <van-skeleton
            :row="schema.props?.row ?? 3"
            :title="schema.props?.title !== false"
            :avatar="!!schema.props?.avatar"
            :animate="schema.props?.animate !== false"
            :round="schema.props?.round !== false"
            :avatar-shape="(schema.props?.avatarShape || 'round') as any"
            :avatar-size="schema.props?.avatarSize || undefined"
            :title-width="schema.props?.titleWidth || undefined"
            :row-width="rowWidth"
            :loading="true"
          />
        </div>
        <!-- 内容拖拽区：预览中骨架屏隐藏后显示这些组件 -->
        <div class="skeleton-zone">
          <span class="skeleton-zone-label">内容区（默认隐藏，api.setLoading(骨架屏ID, false) 后显示）</span>
          <draggable
            v-model="childrenList"
            :group="zoneGroup"
            :animation="200"
            item-key="id"
            class="skeleton-draggable"
            data-container-type="skeleton"
            ghost-class="skeleton-ghost"
            :move="handleDragMove"
            @add="onZoneChildAdd"
            @end="handleDragEnd"
          >
            <template #item="{ element }">
              <CanvasItem
                :schema="element"
                :selected="designerContext?.selectedComponentId === element.id"
                @select="designerContext?.selectComponent(element.id)"
                @remove="designerContext?.removeComponent(element.id)"
                @copy="designerContext?.copyComponent(element.id)"
              />
            </template>
            <template #footer>
              <div class="skeleton-empty-hint">拖入组件到此区域</div>
            </template>
          </draggable>
        </div>
      </div>
    </template>

    <!-- ==================== 预览/渲染模式：骨架屏与内容 v-show 切换 ==================== -->
    <!-- 内部组件始终创建（v-show 仅隐藏不销毁），其数据加载等逻辑照常执行；
         通过 api.setLoading(骨架屏ID, true/false) 控制骨架屏显示与内容展示 -->
    <template v-else>
      <van-skeleton
        v-show="skeletonVisible"
        :row="schema.props?.row ?? 3"
        :title="schema.props?.title !== false"
        :avatar="!!schema.props?.avatar"
        :animate="schema.props?.animate !== false"
        :round="schema.props?.round !== false"
        :avatar-shape="(schema.props?.avatarShape || 'round') as any"
        :avatar-size="schema.props?.avatarSize || undefined"
        :title-width="schema.props?.titleWidth || undefined"
        :row-width="rowWidth"
        :loading="true"
      />
      <div v-show="!skeletonVisible" class="skeleton-content">
        <ComponentRenderer v-for="child in childrenList" :key="child.id" :schema="child" :mode="mode" />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, defineAsyncComponent } from "vue";
import draggable from "vuedraggable-es";
import CanvasItem from "../../canvas/CanvasItem.vue";
import type { ComponentSchema } from "../../types";
import { DESIGNER_INJECTION_KEY } from "../../hooks/useDesigner";
import { handleDragMove, handleDragEnd } from "../../components/dragRules";

// 异步加载避免与 ComponentRenderer 循环引用
const ComponentRenderer = defineAsyncComponent(() => import("../ComponentRenderer.vue"));

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

// 设计器上下文（设计模式使用）
const designerContext = inject(DESIGNER_INJECTION_KEY, null);

const isDesign = computed(() => props.mode === "design");
const rootStyle = computed(() => ({ ...props.style }));

/**
 * 骨架屏可见性：
 * - api.setLoading(id, true)  → 显示骨架屏（隐藏内容）
 * - api.setLoading(id, false) → 隐藏骨架屏（显示内容）
 * - 未调用过 setLoading 时使用属性默认值（loading 默认 true，默认显示骨架屏）
 * ComponentRenderer 已将运行时 loading 状态合并进 schema.props.loading
 */
const skeletonVisible = computed(() => props.schema.props?.loading !== false);

/** 段落宽度：支持单个值（如 100%）或 JSON 数组按行设置（如 ["100%", "60%"]） */
const rowWidth = computed(() => {
  const w = props.schema.props?.rowWidth;
  if (w === undefined || w === null || w === "") return undefined;
  if (typeof w === "string" && w.startsWith("[")) {
    try {
      const arr = JSON.parse(w);
      if (Array.isArray(arr)) return arr;
    } catch {
      /* 解析失败按原字符串处理 */
    }
  }
  return w;
});

// 内容区子组件列表（拖入的组件，骨架屏隐藏后显示）
const childrenList = computed({
  get() {
    if (!props.schema.children) {
      props.schema.children = [];
    }
    return props.schema.children;
  },
  set(val: ComponentSchema[]) {
    props.schema.children = val;
  }
});

/** 拖拽 group（与画布容器一致，允许从物料面板拖入） */
const zoneGroup = { name: "designer", put: true };

/** 子组件拖入后：记录历史并自动选中新拖入的组件（与画布容器行为一致） */
function onZoneChildAdd() {
  const ctx = designerContext;
  if (!ctx) return;
  ctx.pushHistory("添加组件");
  const idx = ctx.historyIndex;
  if (idx > 0) {
    const prevSnapshot = ctx.history[idx - 1].snapshot;
    const findInSnapshot = (list: any[], id: string): any => {
      for (const comp of list) {
        if (comp.id === id) return comp;
        if (comp.children?.length) {
          const found = findInSnapshot(comp.children, id);
          if (found) return found;
        }
        if (comp.labelChildren?.length) {
          const found = findInSnapshot(comp.labelChildren, id);
          if (found) return found;
        }
        if (comp.headerChildren?.length) {
          const found = findInSnapshot(comp.headerChildren, id);
          if (found) return found;
        }
        if (comp.footerChildren?.length) {
          const found = findInSnapshot(comp.footerChildren, id);
          if (found) return found;
        }
      }
      return null;
    };
    const prevContainer = findInSnapshot(prevSnapshot.components, props.schema.id);
    const prevIds = new Set((prevContainer?.children || []).map((c: any) => c.id));
    const newChild = childrenList.value.find(c => !prevIds.has(c.id));
    if (newChild) {
      ctx.selectComponent(newChild.id);
    }
  }
}
</script>

<style scoped>
.skeleton-wrapper {
  width: 100%;
}

/* ==================== 设计模式 ==================== */
.skeleton-design {
  border: 1px solid #dcdfe6;
  border-radius: 8px;
  overflow: hidden;
  background: #fff;
}

.skeleton-design-preview {
  padding: 10px 12px;
  border-bottom: 1px solid #f2f3f5;
  background: #fafafa;
}

.skeleton-zone {
  padding: 8px 10px;
}

.skeleton-zone-label {
  display: block;
  font-size: 11px;
  color: #909399;
  margin-bottom: 6px;
  user-select: none;
  pointer-events: none;
}

.skeleton-draggable {
  min-height: 32px;
}

.skeleton-empty-hint {
  color: #c8c9cc;
  font-size: 12px;
  text-align: center;
  padding: 8px 0;
}

.skeleton-ghost {
  opacity: 0.4;
  border: 2px dashed #409eff !important;
  border-radius: 4px;
  background: rgba(64, 158, 255, 0.08);
}

/* ==================== 预览/渲染模式 ==================== */
.skeleton-content {
  width: 100%;
}
</style>
