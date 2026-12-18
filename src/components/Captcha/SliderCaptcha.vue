<template>
  <Teleport to="body">
    <div v-if="visible" class="sc-mask" @click.self="onClose">
      <div class="sc-card">
        <div class="sc-header">
          <span class="sc-title">安全验证</span>
          <div class="sc-actions">
            <span class="sc-icon-btn" title="刷新" @click="loadCaptcha">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
                <path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </span>
            <span class="sc-icon-btn" title="关闭" @click="onClose">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
                <path d="M18 6 6 18M6 6l12 12" stroke-linecap="round" />
              </svg>
            </span>
          </div>
        </div>

        <div ref="stageRef" class="sc-stage" :style="{ height: stageHeight + 'px' }">
          <img v-if="gen.backgroundImage" class="sc-bg" :src="gen.backgroundImage" draggable="false" alt="" />
          <img
            v-if="gen.templateImage"
            class="sc-template"
            :src="gen.templateImage"
            :style="{ width: templateWidth + 'px', height: stageHeight + 'px', transform: `translateX(${offsetX}px)` }"
            draggable="false"
            alt=""
          />
          <div v-if="loading" class="sc-loading">加载中…</div>
          <div v-else-if="tipText" class="sc-tip" :class="tipClass">{{ tipText }}</div>
        </div>

        <div class="sc-rail" :class="{ 'is-success': state === 'success' }">
          <div class="sc-rail-fill" :style="{ width: offsetX + handleSize + 'px' }" />
          <span class="sc-rail-hint">{{ state === 'idle' ? '向右拖动滑块完成拼图' : '' }}</span>
          <div
            class="sc-handle"
            :class="{ 'is-active': dragging, 'is-success': state === 'success' }"
            :style="{ transform: `translateX(${offsetX}px)`, width: handleSize + 'px' }"
            @pointerdown="onPointerDown"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
              <path d="m9 6 6 6-6 6" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script lang="ts" setup>
import { computed, nextTick, reactive, ref, watch } from "vue";
import { authApi } from "@/api/modules/platform/auth";

/**
 * 行为验证码（滑块）——自封装协议组件，零第三方依赖，PC 鼠标 / 移动 touch 一套复用（Pointer Events）。
 * 轨迹坐标统一换算到「背景图像素空间」，以满足后端 tianai BasicCaptchaTrackValidator 的形态校验：
 * 采样点≥10、总时长>300ms、首点接近原点、y 轴非恒定、相邻跳变≤50px、整体由快到慢。
 */
const visible = defineModel<boolean>({ default: false });
const emits = defineEmits<{
  success: [token: string];
  close: [];
}>();

const HANDLE_SIZE = 44;
const handleSize = HANDLE_SIZE;

const stageRef = ref<HTMLElement>();
const loading = ref(false);
const dragging = ref(false);
const state = ref<"idle" | "checking" | "success" | "fail">("idle");
const tipText = ref("");
const tipClass = ref("sc-tip-error");
const offsetX = ref(0);
const stageWidth = ref(0);

const gen = reactive<CaptchaGenVO>({
  id: "",
  type: "",
  backgroundImage: "",
  templateImage: "",
  backgroundImageWidth: 0,
  backgroundImageHeight: 0,
  templateImageWidth: 0,
  templateImageHeight: 0
});

// 展示尺寸：宽度自适应容器，高度按背景图比例换算
const stageHeight = computed(() => {
  if (!gen.backgroundImageWidth || !gen.backgroundImageHeight || !stageWidth.value) return 200;
  return Math.round((stageWidth.value * gen.backgroundImageHeight) / gen.backgroundImageWidth);
});
// 滑块拼图展示宽度（与背景同比例缩放）
const templateWidth = computed(() => {
  if (!gen.backgroundImageWidth || !gen.templateImageWidth || !stageWidth.value) return 60;
  return Math.round((stageWidth.value * gen.templateImageWidth) / gen.backgroundImageWidth);
});
// 展示像素 → 背景图像素 的缩放系数
const scale = computed(() => {
  if (!stageWidth.value || !gen.backgroundImageWidth) return 1;
  return gen.backgroundImageWidth / stageWidth.value;
});
const maxOffset = computed(() => Math.max(0, stageWidth.value - HANDLE_SIZE));

// 轨迹采集上下文
let startClientX = 0;
let startClientY = 0;
let startTime = 0;
let trackList: CaptchaTrackPoint[] = [];
// 成功横幅展示定时器：延迟放行登录，用户关闭/刷新时取消
let successTimer: number | undefined;

const cancelSuccessTimer = () => {
  if (successTimer !== undefined) {
    clearTimeout(successTimer);
    successTimer = undefined;
  }
};

const measureStage = async () => {
  await nextTick();
  if (stageRef.value) stageWidth.value = stageRef.value.clientWidth;
};

const loadCaptcha = async () => {
  cancelSuccessTimer();
  loading.value = true;
  state.value = "idle";
  tipText.value = "";
  offsetX.value = 0;
  try {
    const res = await authApi().genCaptcha();
    Object.assign(gen, res.data);
    await measureStage();
  } catch {
    tipText.value = "验证码加载失败，请点击刷新重试";
    tipClass.value = "sc-tip-error";
  } finally {
    loading.value = false;
  }
};

const onPointerDown = (e: PointerEvent) => {
  if (loading.value || state.value === "checking" || state.value === "success") return;
  (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  dragging.value = true;
  state.value = "idle";
  tipText.value = "";
  startClientX = e.clientX;
  startClientY = e.clientY;
  startTime = Date.now();
  trackList = [{ x: 0, y: 0, t: 0, type: "DOWN" }];
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
};

const onPointerMove = (e: PointerEvent) => {
  if (!dragging.value) return;
  const dx = e.clientX - startClientX;
  offsetX.value = Math.min(Math.max(0, dx), maxOffset.value);
  // 轨迹坐标换算到背景图像素空间；t 为自按下起的累计毫秒
  trackList.push({
    x: dx * scale.value,
    y: (e.clientY - startClientY) * scale.value,
    t: Date.now() - startTime,
    type: "MOVE"
  });
};

const onPointerUp = (e: PointerEvent) => {
  if (!dragging.value) return;
  dragging.value = false;
  window.removeEventListener("pointermove", onPointerMove);
  window.removeEventListener("pointerup", onPointerUp);
  const dx = e.clientX - startClientX;
  trackList.push({
    x: dx * scale.value,
    y: (e.clientY - startClientY) * scale.value,
    t: Date.now() - startTime,
    type: "UP"
  });
  submitTrack(Math.round(dx * scale.value));
};

const submitTrack = async (left: number) => {
  if (trackList.length < 2) {
    resetWithTip("拖动距离过短，请重试");
    return;
  }
  state.value = "checking";
  const track: CaptchaTrack = {
    bgImageWidth: gen.backgroundImageWidth,
    bgImageHeight: gen.backgroundImageHeight,
    templateImageWidth: gen.templateImageWidth,
    templateImageHeight: gen.templateImageHeight,
    startTime,
    stopTime: startTime + (trackList[trackList.length - 1]?.t ?? 0),
    left,
    top: 0,
    trackList
  };
  try {
    const res = await authApi().checkCaptcha(gen.id, track);
    state.value = "success";
    // 对齐官方体验：保留界面并展示耗时横幅，稍作停留后再放行登录
    const cost = ((trackList[trackList.length - 1]?.t ?? 0) / 1000).toFixed(2);
    tipText.value = `验证成功，耗时 ${cost} 秒`;
    tipClass.value = "sc-tip-success";
    successTimer = window.setTimeout(() => {
      successTimer = undefined;
      emits("success", res.data);
      visible.value = false;
    }, 1200);
  } catch {
    // 校验失败：题目已被一次性消费必须换题，先重新出题再挂失败横幅保留展示（602 已由拦截器静默）
    await loadCaptcha();
    tipText.value = "验证失败，请重新尝试！";
    tipClass.value = "sc-tip-error";
  }
};

const resetWithTip = (msg: string) => {
  state.value = "fail";
  tipText.value = msg;
  tipClass.value = "sc-tip-error";
  offsetX.value = 0;
  trackList = [];
};

const onClose = () => {
  cancelSuccessTimer();
  visible.value = false;
  emits("close");
};

watch(visible, async val => {
  if (val) {
    await measureStage();
    await loadCaptcha();
  } else {
    state.value = "idle";
    tipText.value = "";
    offsetX.value = 0;
  }
});
</script>

<style lang="scss" scoped>
.sc-mask {
  position: fixed;
  inset: 0;
  z-index: 3000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgb(0 0 0 / 45%);
}

.sc-card {
  width: 100%;
  max-width: 380px;
  padding: 16px;
  background: var(--el-bg-color, #fff);
  border-radius: 12px;
  box-shadow: 0 12px 40px rgb(0 0 0 / 25%);
}

.sc-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.sc-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary, #303133);
}

.sc-actions {
  display: flex;
  gap: 8px;
}

.sc-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  color: var(--el-text-color-secondary, #909399);
  cursor: pointer;
  border-radius: 6px;
  transition: background 0.2s;

  &:hover {
    background: var(--el-fill-color-light, #f5f7fa);
  }
}

.sc-stage {
  position: relative;
  width: 100%;
  overflow: hidden;
  background: var(--el-fill-color-light, #f5f7fa);
  border-radius: 8px;
}

.sc-bg {
  display: block;
  width: 100%;
  height: 100%;
  user-select: none;
}

.sc-template {
  position: absolute;
  top: 0;
  left: 0;
  user-select: none;
  will-change: transform;
}

.sc-loading,
.sc-tip {
  position: absolute;
  inset: auto 0 0 0;
  padding: 6px 0;
  font-size: 13px;
  text-align: center;
}

.sc-loading {
  color: var(--el-text-color-secondary, #909399);
  background: rgb(255 255 255 / 70%);
}

.sc-tip-error {
  color: #fff;
  background: rgb(245 108 108 / 85%);
}

.sc-tip-success {
  color: #fff;
  background: rgb(103 194 58 / 85%);
}

.sc-rail {
  position: relative;
  height: 44px;
  margin-top: 14px;
  overflow: hidden;
  background: var(--el-fill-color-light, #f5f7fa);
  border: 1px solid var(--el-border-color-light, #e4e7ed);
  border-radius: 22px;

  &.is-success {
    border-color: var(--el-color-success, #67c23a);
  }
}

.sc-rail-fill {
  position: absolute;
  top: 0;
  left: 0;
  height: 100%;
  background: var(--el-color-primary-light-8, #d9ecff);
  border-radius: 22px;
}

.sc-rail-hint {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  color: var(--el-text-color-secondary, #909399);
  pointer-events: none;
}

.sc-handle {
  position: absolute;
  top: 0;
  left: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  color: #fff;
  cursor: grab;
  background: var(--el-color-primary, #409eff);
  border-radius: 22px;
  box-shadow: 0 2px 6px rgb(0 0 0 / 20%);
  touch-action: none;
  user-select: none;
  will-change: transform;

  &.is-active {
    cursor: grabbing;
  }

  &.is-success {
    background: var(--el-color-success, #67c23a);
  }
}
</style>
