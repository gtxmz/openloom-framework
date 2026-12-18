<template>
  <div class="design-canvas-wrapper" :style="wrapperStyle">
    <div class="design-canvas" :style="canvasStyle" @click="designerStore.selectComponent(null)">
      <el-watermark
        :content="watermarkContent"
        :font="watermarkFont"
        :rotate="watermarkRotate"
        :class="{ 'is-empty': !designerStore.pageSchema.components.length }"
        class="canvas-watermark"
      >
        <!-- 空画布提示 -->
        <div v-if="!designerStore.pageSchema.components.length" class="canvas-empty">
          <el-icon :size="48"><Plus /></el-icon>
          <p>从左侧拖拽组件到此处</p>
        </div>

        <!-- 拖拽容器 -->
        <draggable
          v-model="designerStore.pageSchema.components"
          :group="{ name: 'designer', put: true }"
          :animation="200"
          item-key="id"
          class="canvas-draggable"
          data-container-type="page"
          ghost-class="ghost-item"
          :move="handleDragMove"
          :scrollSensitivity="20"
          :scrollSpeed="8"
          @add="onComponentAdd"
          @update="onComponentSort"
          @end="handleDragEnd"
        >
          <template #item="{ element }">
            <CanvasItem
              :schema="element"
              :selected="designerStore.selectedComponentId === element.id"
              @select="designerStore.selectComponent(element.id)"
              @remove="designerStore.removeComponent(element.id)"
              @copy="designerStore.copyComponent(element.id)"
            />
          </template>
        </draggable>
      </el-watermark>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, provide, reactive, toRef } from "vue";
import { Plus } from "@element-plus/icons-vue";
import draggable from "vuedraggable-es";
import { useDesigner } from "../hooks/useDesigner";
import { handleDragMove, handleDragEnd } from "../components/dragRules";
import CanvasItem from "./CanvasItem.vue";

defineOptions({ name: "DesignCanvas" });

const designerStore = useDesigner();

// 为画布内组件（图表、表单选项等）提供接口管理所需的注入上下文
// 与 PageRenderer.vue 保持一致的 key，确保 useChartData / useOptionsApi 正常工作
provide("designerPageSchema", toRef(designerStore, "pageSchema"));
provide("designerFormData", reactive<Record<string, any>>({}));
provide("designerSetField", () => {});

// 画布样式（根据设备和页面属性：宽度、高度、内边距、背景色）
// 注意：使用 minHeight 而非 height，让画布白色区域随内容自然撑高，不会被固定高度限制
const canvasStyle = computed(() => {
  const pageProps = designerStore.pageSchema.pageProps || {};
  return {
    width: designerStore.device === "mobile" ? "400px" : pageProps.width || "100%",
    minHeight: designerStore.device === "mobile" ? "667px" : pageProps.height || "100%",
    padding: pageProps.padding || "16px",
    margin: "0 auto",
    background: pageProps.background || "#fff"
  };
});

/** 将页面 margin 转为 wrapper 的 padding，防止滚动容器裁剪右侧边距 */
const wrapperStyle = computed(() => {
  const margin = designerStore.pageSchema.pageProps?.margin;
  if (!margin) return {};
  const parts = margin.trim().split(/\s+/);
  let top = "0px",
    right = "0px",
    bottom = "0px",
    left = "0px";
  if (parts.length === 1) {
    top = right = bottom = left = parts[0] === "auto" ? "0px" : parts[0];
  } else if (parts.length === 2) {
    top = bottom = parts[0] === "auto" ? "0px" : parts[0];
    right = left = parts[1] === "auto" ? "0px" : parts[1];
  } else if (parts.length === 3) {
    top = parts[0] === "auto" ? "0px" : parts[0];
    right = left = parts[1] === "auto" ? "0px" : parts[1];
    bottom = parts[2] === "auto" ? "0px" : parts[2];
  } else if (parts.length >= 4) {
    top = parts[0] === "auto" ? "0px" : parts[0];
    right = parts[1] === "auto" ? "0px" : parts[1];
    bottom = parts[2] === "auto" ? "0px" : parts[2];
    left = parts[3] === "auto" ? "0px" : parts[3];
  }
  return {
    padding: `${top} ${right} ${bottom} ${left}`
  };
});

// --- 水印配置（与 PageRenderer.vue 保持一致） ---
const watermarkConfig = computed(() => designerStore.pageSchema.pageProps?.watermark);

const watermarkContent = computed(() => {
  const wm = watermarkConfig.value;
  if (wm?.enabled && wm.text) {
    return [wm.text];
  }
  return [];
});

const watermarkFont = computed(() => {
  const wm = watermarkConfig.value;
  if (!wm) return undefined;
  return {
    color: hexToRgba(wm.color || "#000000", wm.opacity ?? 0.15),
    fontSize: wm.fontSize ?? 16
  };
});

const watermarkRotate = computed(() => watermarkConfig.value?.rotate ?? -22);

/** 将十六进制颜色 + 透明度转换为 rgba 字符串 */
function hexToRgba(hex: string, opacity: number): string {
  let r = 0,
    g = 0,
    b = 0;
  if (hex.length === 4) {
    r = parseInt(hex[1] + hex[1], 16);
    g = parseInt(hex[2] + hex[2], 16);
    b = parseInt(hex[3] + hex[3], 16);
  } else if (hex.length === 7) {
    r = parseInt(hex.substring(1, 3), 16);
    g = parseInt(hex.substring(3, 5), 16);
    b = parseInt(hex.substring(5, 7), 16);
  }
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

// 组件从左侧拖入时记录历史并自动选中
const onComponentAdd = () => {
  designerStore.pushHistory("添加组件");
  // 通过历史快照 diff 找到新添加的组件
  const idx = designerStore.historyIndex;
  if (idx > 0) {
    const prevIds = new Set(designerStore.history[idx - 1].snapshot.components.map((c: any) => c.id));
    const newComponent = designerStore.pageSchema.components.find(c => !prevIds.has(c.id));
    if (newComponent) {
      designerStore.selectComponent(newComponent.id);
    }
  }
};

// 排序变化时记录历史
const onComponentSort = () => {
  designerStore.pushHistory("移动组件");
};
</script>

<style scoped lang="scss">
.design-canvas-wrapper {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 0 0 10px;
  background: #e8e8e8;
}

.design-canvas {
  min-height: 100%;
  background: #fff;
  padding: 10px;
  position: relative;
  box-sizing: border-box;
  box-shadow: 0 2px 12px rgb(0 0 0 / 10%);
  display: flex;
  flex-direction: column;

  :deep(.el-watermark) {
    flex: 1;
    display: flex;
    flex-direction: column;

    &.is-empty {
      position: relative;
    }
  }
}

.canvas-watermark {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.canvas-empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  color: #c0c4cc;
  pointer-events: none;
  z-index: 1;

  p {
    margin-top: 12px;
    font-size: 14px;
  }
}

.canvas-draggable {
  flex: 1;

  .is-empty & {
    position: absolute;
    inset: 0;
    z-index: 2;
  }
}

.ghost-item {
  opacity: 0.5;
  border: 2px dashed var(--el-color-primary);
  background: color-mix(in srgb, var(--el-color-primary) 10%, transparent);
}
</style>
