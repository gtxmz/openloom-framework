<template>
  <div :class="['tabs-renderer', { 'is-flex': showResize }]">
    <el-tabs ref="tabsRef" v-bind="tabsProps" v-model="activeName" v-on="eventHandlers" :style="tabsStyle">
      <template v-if="schema.children && schema.children.length">
        <el-tab-pane
          v-for="pane in schema.children"
          :key="pane.id"
          :name="pane.props?.name"
          :disabled="pane.props?.disabled"
          :lazy="pane.props?.lazy"
        >
          <template #label>
            <el-badge v-if="paneDots[pane.id] ?? pane.props?.dot" is-dot>{{ pane.label }}</el-badge>
            <span v-else>{{ pane.label }}</span>
          </template>
          <template v-if="pane.children && pane.children.length">
            <ComponentRenderer v-for="child in pane.children" :key="child.id" :schema="child" :mode="mode" />
          </template>
        </el-tab-pane>
      </template>
    </el-tabs>
    <div v-if="showResize" class="tabs-resize">
      <div class="tabs-resize-img" @mousedown="handleMouseDown" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch, onMounted, onBeforeUnmount, defineAsyncComponent } from "vue";
import type { ComponentSchema } from "../../types";
import { registerComponentInstance, unregisterComponentInstance } from "../../hooks/useRuntimeState";

const ComponentRenderer = defineAsyncComponent(() => import("../ComponentRenderer.vue"));

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

defineEmits(["update:modelValue"]);

// el-tabs 原生属性透传
// 排除 defaultActive（非 el-tabs prop，单独处理为初始激活项）与宽度/拖拽类自定义配置（非 el-tabs attr）
const tabsProps = computed(() => {
  const { defaultActive, width, minWidth, maxWidth, resizable, ...rest } = props.schema.props || {};
  return rest;
});

// 解析默认激活项：支持输入 name 或序号（序号从 0 开始）
// - 空值：回退到第一个标签页的 name
// - 纯数字：视为序号，取 children[序号].name
// - 其他：直接作为 name 使用
const resolvedDefaultActive = computed(() => {
  const da = props.schema.props?.defaultActive;
  const children = props.schema.children || [];
  if (da === "" || da === undefined || da === null) {
    return children[0]?.props?.name;
  }
  const str = String(da);
  if (/^\d+$/.test(str)) {
    const idx = Number(str);
    return children[idx]?.props?.name;
  }
  return da;
});

// 本地激活项：初始化为默认激活值，用户切换标签后由 v-model 同步更新
const activeName = ref(resolvedDefaultActive.value);

// 当默认激活值变化时同步（如属性面板修改 defaultActive 或子节点增删）
watch(resolvedDefaultActive, val => {
  activeName.value = val;
});

// ============================================================
// 宽度 / 拖拽调宽（参考 TreeFilterTabs.vue，仅 PC）
// ============================================================
const p = computed(() => props.schema.props || {});
const toPx = (v: any): number | undefined => {
  const n = typeof v === "string" ? parseFloat(v) : v;
  return typeof n === "number" && !isNaN(n) && n > 0 ? n : undefined;
};
const minWidth = computed(() => toPx(p.value.minWidth));
const maxWidth = computed(() => toPx(p.value.maxWidth));

// 当前宽度：设置了 width 才有值（未设置=自适应全宽，不影响存量组件）
const compWidth = ref<number | undefined>(toPx(p.value.width));
// 拖拽仅在预览/渲染态生效（设计态画布点击用于选中组件）
const showResize = computed(() => p.value.resizable === true && props.mode !== "design");
const tabsRef = ref<any>();

// width 变化（属性面板调整）时同步，拖拽态下以拖拽值为准不覆盖
watch(
  () => p.value.width,
  val => {
    compWidth.value = toPx(val);
  }
);

const tabsStyle = computed<Record<string, any>>(() => {
  const s: Record<string, any> = { ...(props.style || {}) };
  if (compWidth.value != null) s.width = compWidth.value + "px";
  if (minWidth.value != null) s.minWidth = minWidth.value + "px";
  if (maxWidth.value != null) s.maxWidth = maxWidth.value + "px";
  return s;
});

// 鼠标按下拖拽调宽（复用 TreeFilterTabs 的 document 事件备份-恢复方案）
const handleMouseDown = (e: MouseEvent) => {
  const oldOnmousemove = document.onmousemove;
  const oldOnmouseup = document.onmouseup;
  const oldOnselectstart = document.onselectstart;
  // 解决拖动时会选中文字的问题
  document.onselectstart = () => false;
  const startX = e.clientX;
  // 起始宽度：未显式设置 width 时以 el-tabs 当前渲染宽度为基准
  const startWidth = compWidth.value ?? tabsRef.value?.$el?.offsetWidth ?? 300;
  document.onmousemove = function (ev: MouseEvent) {
    let newWidth = startWidth + (ev.clientX - startX);
    if (maxWidth.value != null && newWidth > maxWidth.value) newWidth = maxWidth.value;
    if (minWidth.value != null && newWidth < minWidth.value) newWidth = minWidth.value;
    if (newWidth < 1) newWidth = 1;
    compWidth.value = newWidth;
  };
  document.onmouseup = function () {
    document.onmousemove = oldOnmousemove;
    document.onmouseup = oldOnmouseup;
    document.onselectstart = oldOnselectstart;
  };
  return false;
};

// ============================================================
// 标签面板红点：为每个 pane 注册 setDot 控制器实例
// （tabPane 不经 ComponentRenderer 挂载，实例不会自动注册，此处补注册以支持
//   api.callMethod(面板ID, "setDot", true/false)）
// ============================================================
const paneDots = reactive<Record<string, boolean>>({});
const registeredPaneIds = new Set<string>();

// 仅预览/渲染态注册：api.callMethod 只在运行时事件内可用，且避免设计画布与预览弹窗
// 同时渲染同一 pageSchema 时对同一 pane.id 的重复注册/互相注销
const isRuntime = computed(() => props.mode === "preview" || props.mode === "render");

function syncPaneRegistrations() {
  if (!isRuntime.value) return;
  const panes = props.schema.children || [];
  const alive = new Set<string>();
  for (const pane of panes) {
    if (!pane?.id) continue;
    alive.add(pane.id);
    if (!registeredPaneIds.has(pane.id)) {
      const id = pane.id;
      registerComponentInstance(id, {
        setDot: (v: any) => {
          paneDots[id] = !!v;
        }
      });
      registeredPaneIds.add(id);
    }
  }
  // 注销已移除的 pane
  for (const id of registeredPaneIds) {
    if (!alive.has(id)) {
      unregisterComponentInstance(id);
      registeredPaneIds.delete(id);
      delete paneDots[id];
    }
  }
}

onMounted(() => {
  // 开启拖拽但未显式设置 width 时给一个默认宽度，避免 flex 布局下 el-tabs 宽度塌陷
  if (p.value.resizable === true && compWidth.value == null) compWidth.value = 300;
  syncPaneRegistrations();
});
watch(() => props.schema.children, syncPaneRegistrations, { deep: true });

onBeforeUnmount(() => {
  for (const id of registeredPaneIds) unregisterComponentInstance(id);
  registeredPaneIds.clear();
});
</script>

<style scoped lang="scss">
.tabs-renderer.is-flex {
  display: flex;
  justify-content: flex-start;
  align-items: stretch;
  position: relative;
}

.tabs-resize {
  position: relative;
  float: left;
  width: 0;
  height: 100%;
}

.tabs-resize-img {
  cursor: w-resize;
  position: relative;
  background-image: url("../../../../assets/icons/w-resize.svg");
  left: -9px;
  top: calc(50% - 10px);
  width: 20px;
  height: 20px;
}
</style>
