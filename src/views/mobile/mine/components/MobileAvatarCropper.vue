<template>
  <van-popup
    :show="show"
    class="avc-popup"
    position="bottom"
    round
    :style="{ height: '100%', overflow: 'hidden' }"
    @update:show="onShowChange"
  >
    <div class="avc">
      <div class="avc__header">
        <span class="avc__title">裁切头像</span>
        <van-icon class="avc__close" name="cross" @click="close" />
      </div>
      <div ref="stageRef" class="avc__stage">
        <div
          ref="viewportRef"
          class="avc__viewport"
          :style="viewportStyle"
          @pointercancel="onPointerEnd"
          @pointerdown="onPointerStart"
          @pointermove="onPointerMove"
          @pointerup="onPointerEnd"
        >
          <img ref="imgRef" alt="" class="avc__img" draggable="false" :src="src" :style="imageStyle" @error="onImageError" @load="onImageLoad" />
          <div class="avc__mask"></div>
        </div>
      </div>
      <div class="avc__slider">
        <van-icon name="zoom-out" />
        <van-slider class="avc__slider-bar" :max="100" :min="0" :model-value="zoomPercent" @update:model-value="onSliderChange" />
        <van-icon name="zoom-in" />
      </div>
      <div class="avc__tip">拖动调整位置，双指捏合或拖动滑块缩放</div>
      <div class="avc__actions">
        <van-button block round @click="close">取消</van-button>
        <van-button block :disabled="!ready" :loading="loading" round type="primary" @click="onConfirm">确认</van-button>
      </div>
    </div>
  </van-popup>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { showToast } from "vant";

/**
 * 移动端头像裁剪弹层。
 *
 * <p>PC 端使用的 vue-cropper 没有双指捏合缩放能力，移动端单独实现：
 * 单指拖动、双指捏合、底部滑块三种方式缩放，输出尺寸与 PC 保持一致（80×80 PNG）。</p>
 */
const props = withDefaults(
  defineProps<{
    /** 是否显示 */
    show: boolean;
    /** 待裁剪图片（data URL） */
    src: string;
    /** 上传中标记（由父组件控制，确认后上传成功再关闭） */
    loading?: boolean;
  }>(),
  { loading: false }
);

const emit = defineEmits<{
  (e: "update:show", value: boolean): void;
  (e: "confirm", blob: Blob): void;
}>();

/** 输出边长（px），与 PC 端 AvatarCropper 一致 */
const OUTPUT_SIZE = 80;
/** 相对铺满画面的最大放大倍数 */
const MAX_ZOOM = 4;

const stageRef = ref<HTMLElement>();
const viewportRef = ref<HTMLElement>();
const imgRef = ref<HTMLImageElement>();
/** 裁剪区边长（正方形） */
const viewSize = ref(0);
const naturalWidth = ref(0);
const naturalHeight = ref(0);
/** 显示比例：图片显示宽度 / 原图宽度 */
const scale = ref(1);
/** 图片中心相对裁剪区中心的位移（px） */
const offsetX = ref(0);
const offsetY = ref(0);
const zoomPercent = ref(0);

const ready = computed(() => viewSize.value > 0 && naturalWidth.value > 0 && naturalHeight.value > 0 && scale.value > 0);

/** 铺满裁剪区的最小比例，保证图不出白边 */
const minScale = computed(() => {
  if (!viewSize.value || !naturalWidth.value || !naturalHeight.value) return 1;
  return Math.max(viewSize.value / naturalWidth.value, viewSize.value / naturalHeight.value);
});
const maxScale = computed(() => minScale.value * MAX_ZOOM);

const viewportStyle = computed(() => ({ width: `${viewSize.value}px`, height: `${viewSize.value}px` }));

const imageStyle = computed(() => ({
  width: `${naturalWidth.value * scale.value}px`,
  height: `${naturalHeight.value * scale.value}px`,
  transform: `translate(-50%, -50%) translate(${offsetX.value}px, ${offsetY.value}px)`
}));

const clampScale = (value: number) => Math.min(Math.max(value, minScale.value), maxScale.value);

/** 位移钳制：图片边缘不得进入裁剪区 */
const clampOffset = () => {
  const limitX = Math.max(0, (naturalWidth.value * scale.value - viewSize.value) / 2);
  const limitY = Math.max(0, (naturalHeight.value * scale.value - viewSize.value) / 2);
  offsetX.value = Math.min(Math.max(offsetX.value, -limitX), limitX);
  offsetY.value = Math.min(Math.max(offsetY.value, -limitY), limitY);
};

const syncZoomPercent = () => {
  const ratio = minScale.value > 0 ? scale.value / minScale.value : 1;
  zoomPercent.value = Math.round(((ratio - 1) / (MAX_ZOOM - 1)) * 100);
};

const measure = () => {
  const stage = stageRef.value;
  if (!stage) return;
  const size = Math.floor(Math.min(stage.clientWidth, stage.clientHeight));
  if (size > 0) viewSize.value = size;
};

const resetTransform = () => {
  scale.value = minScale.value;
  offsetX.value = 0;
  offsetY.value = 0;
  syncZoomPercent();
};

/** 从已加载的 img 读取原图尺寸；同一张图二次打开时 src 不变不会触发 load，靠它恢复 */
const applyNaturalSize = () => {
  const img = imgRef.value;
  if (!img || !img.naturalWidth || !img.naturalHeight) return false;
  naturalWidth.value = img.naturalWidth;
  naturalHeight.value = img.naturalHeight;
  return true;
};

const onImageLoad = () => {
  if (!applyNaturalSize()) return;
  measure();
  resetTransform();
};

const onImageError = () => {
  showToast("图片加载失败，请换一张图片");
  close();
};

interface GesturePoint {
  x: number;
  y: number;
}

type Gesture =
  | { mode: "pan"; start: GesturePoint; origin: GesturePoint }
  | { mode: "pinch"; distance: number; center: GesturePoint; baseScale: number; origin: GesturePoint };

const pointers = new Map<number, GesturePoint>();
let gesture: Gesture | null = null;

/** 触点坐标转换为相对裁剪区中心的坐标 */
const toLocal = (event: PointerEvent): GesturePoint => {
  const rect = viewportRef.value?.getBoundingClientRect();
  if (!rect) return { x: 0, y: 0 };
  return { x: event.clientX - rect.left - rect.width / 2, y: event.clientY - rect.top - rect.height / 2 };
};

const pointsOf = () => Array.from(pointers.values());
const distanceOf = (a: GesturePoint, b: GesturePoint) => Math.hypot(a.x - b.x, a.y - b.y);
const centerOf = (a: GesturePoint, b: GesturePoint) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** 按当前触点数量重建手势基准（手指增减时调用） */
const resetGesture = () => {
  const points = pointsOf();
  if (points.length === 1) {
    gesture = { mode: "pan", start: points[0], origin: { x: offsetX.value, y: offsetY.value } };
  } else if (points.length >= 2) {
    gesture = {
      mode: "pinch",
      distance: Math.max(1, distanceOf(points[0], points[1])),
      center: centerOf(points[0], points[1]),
      baseScale: scale.value,
      origin: { x: offsetX.value, y: offsetY.value }
    };
  } else {
    gesture = null;
  }
};

const onPointerStart = (event: PointerEvent) => {
  if (!ready.value) return;
  viewportRef.value?.setPointerCapture?.(event.pointerId);
  pointers.set(event.pointerId, toLocal(event));
  resetGesture();
};

const onPointerMove = (event: PointerEvent) => {
  if (!pointers.has(event.pointerId) || !gesture) return;
  event.preventDefault();
  pointers.set(event.pointerId, toLocal(event));
  const points = pointsOf();
  if (points.length >= 2) {
    if (gesture.mode !== "pinch") {
      resetGesture();
      return;
    }
    const nextScale = clampScale((gesture.baseScale * distanceOf(points[0], points[1])) / gesture.distance);
    const ratio = nextScale / gesture.baseScale;
    const anchor = gesture.center;
    const current = centerOf(points[0], points[1]);
    offsetX.value = anchor.x + (gesture.origin.x - anchor.x) * ratio + (current.x - anchor.x);
    offsetY.value = anchor.y + (gesture.origin.y - anchor.y) * ratio + (current.y - anchor.y);
    scale.value = nextScale;
    clampOffset();
    syncZoomPercent();
    return;
  }
  if (gesture.mode === "pan") {
    offsetX.value = gesture.origin.x + (points[0].x - gesture.start.x);
    offsetY.value = gesture.origin.y + (points[0].y - gesture.start.y);
    clampOffset();
  }
};

const onPointerEnd = (event: PointerEvent) => {
  if (!pointers.has(event.pointerId)) return;
  pointers.delete(event.pointerId);
  resetGesture();
};

/** 滑块缩放：以裁剪区中心为锚，位移等比缩放 */
const onSliderChange = (value: number | number[]) => {
  const percent = Array.isArray(value) ? value[0] : value;
  zoomPercent.value = percent;
  const nextScale = clampScale(minScale.value * (1 + (MAX_ZOOM - 1) * (percent / 100)));
  const ratio = scale.value > 0 ? nextScale / scale.value : 1;
  offsetX.value *= ratio;
  offsetY.value *= ratio;
  scale.value = nextScale;
  clampOffset();
};

/** 按圆形可视区反算源矩形，绘制输出正方形 PNG（四角在展示端由 border-radius 裁掉） */
const onConfirm = () => {
  const img = imgRef.value;
  if (!img || !ready.value) return;
  const cropSize = viewSize.value / scale.value;
  const maxSx = Math.max(0, naturalWidth.value - cropSize);
  const maxSy = Math.max(0, naturalHeight.value - cropSize);
  const sx = Math.min(Math.max(naturalWidth.value / 2 - offsetX.value / scale.value - cropSize / 2, 0), maxSx);
  const sy = Math.min(Math.max(naturalHeight.value / 2 - offsetY.value / scale.value - cropSize / 2, 0), maxSy);
  const canvas = document.createElement("canvas");
  canvas.width = OUTPUT_SIZE;
  canvas.height = OUTPUT_SIZE;
  const context = canvas.getContext("2d");
  if (!context) {
    showToast("图片处理失败，请重试");
    return;
  }
  context.drawImage(img, sx, sy, cropSize, cropSize, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
  canvas.toBlob(blob => {
    if (blob) emit("confirm", blob);
    else showToast("图片处理失败，请重试");
  }, "image/png");
};

const close = () => emit("update:show", false);

const onShowChange = (value: boolean) => emit("update:show", value);

const handleResize = () => {
  if (!props.show) return;
  measure();
  if (naturalWidth.value && naturalHeight.value) resetTransform();
};

watch(
  () => props.show,
  visible => {
    if (visible) {
      nextTick(() => {
        requestAnimationFrame(() => {
          measure();
          // 同一张图二次打开时 load 不会重发，直接用已加载的 img 恢复尺寸与位置
          if (applyNaturalSize()) resetTransform();
        });
      });
    } else {
      pointers.clear();
      gesture = null;
      naturalWidth.value = 0;
      naturalHeight.value = 0;
      scale.value = 1;
      offsetX.value = 0;
      offsetY.value = 0;
      zoomPercent.value = 0;
    }
  }
);

window.addEventListener("resize", handleResize);
onBeforeUnmount(() => window.removeEventListener("resize", handleResize));
</script>

<style scoped lang="scss">
.avc {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: 100%;
  padding: 12px 16px calc(16px + env(safe-area-inset-bottom));
  overflow: hidden;
  background: #111;
}

.avc__header {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 40px;
  flex: none;
}

.avc__title {
  font-size: 16px;
  font-weight: 600;
  color: #fff;
}

.avc__close {
  position: absolute;
  right: 0;
  font-size: 18px;
  color: #969799;
}

.avc__stage {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  min-height: 0;
  overflow: hidden;
}

.avc__viewport {
  position: relative;
  overflow: hidden;
  background: #000;
  touch-action: none;
  user-select: none;
  -webkit-touch-callout: none;
}

.avc__img {
  position: absolute;
  top: 50%;
  left: 50%;
  max-width: none;
  pointer-events: none;
}

.avc__mask {
  position: absolute;
  inset: 0;
  border: 1px solid rgb(255 255 255 / 60%);
  border-radius: 50%;
  box-shadow: 0 0 0 9999px rgb(0 0 0 / 55%);
  pointer-events: none;
}

.avc__slider {
  display: flex;
  flex: none;
  align-items: center;
  gap: 12px;
  padding: 0 8px;
  color: #969799;
}

.avc__slider-bar {
  flex: 1;
}

.avc__tip {
  font-size: 12px;
  text-align: center;
  color: #969799;
}

.avc__actions {
  display: flex;
  flex: none;
  gap: 12px;
}
</style>