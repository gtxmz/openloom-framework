<template>
  <div class="table-box watermark-page">
    <el-scrollbar>
      <div class="wm-content">
        <el-alert class="wm-tip" type="warning" :closable="false" show-icon>
          <template #title>解码系统页面截图中嵌入的不可见数字水印，还原「账号|系统名」等溯源信息</template>
          <div class="wm-tip-body">
            解系统页面截图中嵌入的不可见数字水印（色度扩频，可还原全文）。支持平移（截图带浏览器边框）、裁剪、轻度压缩、90°
            倍数旋转（自动尝试
            0°/90°/180°/270°）与任意比例缩放（自动检测截图缩放，含移动端模拟/系统截图等被非整数倍缩放的场景）；任意角度旋转不支持。
            最小可解截图约 280×110px。灰度化截图丢失色度后无法解码。大图解码耗时数秒属正常。参数须与前端 src/utils/watermark.ts 中
            常量保持一致（默认已一致）。
          </div>
        </el-alert>

        <el-card shadow="never" class="wm-card">
          <el-row :gutter="16">
            <el-col :xs="24" :md="10" :lg="8">
              <el-upload
                class="wm-upload"
                drag
                accept="image/*"
                :auto-upload="false"
                :show-file-list="false"
                :on-change="onFileChange"
              >
                <img v-if="imgUrl" :src="imgUrl" class="wm-thumb" alt="已选截图" />
                <template v-else>
                  <el-icon class="el-icon--upload"><UploadFilled /></el-icon>
                  <div class="el-upload__text">拖入截图文件或<em>点击选择</em>（png / jpg）</div>
                </template>
              </el-upload>
              <div v-if="fileName" class="wm-file-info">{{ fileName }}（{{ imgW }} × {{ imgH }}）</div>
            </el-col>
            <el-col :xs="24" :md="14" :lg="16">
              <div class="wm-controls">
                <el-input v-model="keyText" class="wm-key" placeholder="hex 密钥">
                  <template #prepend>密钥</template>
                </el-input>
                <div class="wm-block">
                  <span class="wm-label">块大小</span>
                  <el-input-number v-model="block" :min="4" :max="64" :step="4" controls-position="right" />
                </div>
              </div>
              <el-checkbox v-model="scaleSearch">缩放搜索（额外尝试常见固定比例，更慢；任意比例缩放已自动检测）</el-checkbox>
              <el-button type="primary" :disabled="!imageReady" :loading="running" @click="run"> 解码并增强显示 </el-button>
              <el-alert v-if="resultMsg" class="wm-result" :type="resultType" :closable="false" show-icon :title="resultTitle">
                <div class="wm-result-body">{{ resultMsg }}</div>
              </el-alert>
            </el-col>
          </el-row>
        </el-card>

        <el-card shadow="never" class="wm-card">
          <template #header>
            <div class="wm-card-header">
              <span>增强预览（低可见度文字水印）</span>
              <div class="wm-gain">
                <span class="wm-label">增益</span>
                <el-slider
                  v-model="gain"
                  class="wm-slider"
                  :min="5"
                  :max="80"
                  :disabled="!enhanceReady"
                  @change="renderEnhance"
                />
                <span class="wm-gain-val">{{ gain }}</span>
              </div>
            </div>
          </template>
          <el-image
            v-if="previewUrl"
            class="wm-preview"
            :src="previewUrl"
            :preview-src-list="[previewUrl]"
            :z-index="3000"
            fit="scale-down"
            hide-on-click-modal
            preview-teleported
          />
          <div v-if="previewUrl" class="wm-preview-tip">点击图片可放大查看原始尺寸</div>
          <el-empty
            v-else
            :image-size="80"
            description="点击「解码并增强显示」后，此处展示局部背景扣除并放大残差后的图像：灰色为背景，明/暗文字痕迹即低可见度水印，点击可放大查看"
          />
        </el-card>
      </div>
    </el-scrollbar>
  </div>
</template>
<!--数字水印解码：菜单挂载建议 组件路径 /system/watermark/index，建议仅超管可见-->
<script setup lang="ts">
import { onUnmounted, ref } from "vue";
import { UploadFilled } from "@element-plus/icons-vue";
import type { UploadFile } from "element-plus";
import {
  WD_DEFAULT_KEY,
  buildPN,
  buildSpread,
  decodeGray,
  estimateWatermarkScale,
  getChannel,
  rotateCanvas,
  type WatermarkDecodeResult
} from "@/utils/watermarkDecoder";

const keyText = ref("5a17c3");
const block = ref(8);
const scaleSearch = ref(false);
const running = ref(false);
const imageReady = ref(false);
const fileName = ref("");
const imgUrl = ref("");
const imgW = ref(0);
const imgH = ref(0);
const resultType = ref<"success" | "error" | "info">("info");
const resultTitle = ref("");
const resultMsg = ref("");
const gain = ref(30);
const enhanceReady = ref(false);
const previewUrl = ref("");

let imgCanvas: HTMLCanvasElement | null = null;
// 增强预览缓存：亮度通道 + 局部均值积分图只算一次，调增益时仅重渲染
let enhanceCache: { gray: Float64Array; integ: Float64Array; W: number; H: number } | null = null;
let previewCanvas: HTMLCanvasElement | null = null;
let objectUrl = "";

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

const setResult = (type: "success" | "error" | "info", title: string, msg: string) => {
  resultType.value = type;
  resultTitle.value = title;
  resultMsg.value = msg;
};

const onFileChange = (file: UploadFile) => {
  const raw = file.raw;
  if (!raw || !/^image\//.test(raw.type)) {
    setResult("error", "文件类型错误", "请选择图片文件");
    return;
  }
  const url = URL.createObjectURL(raw);
  const img = new Image();
  img.onload = () => {
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    c.getContext("2d")!.drawImage(img, 0, 0);
    imgCanvas = c;
    enhanceCache = null;
    enhanceReady.value = false;
    previewUrl.value = "";
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = url;
    imgUrl.value = url;
    fileName.value = raw.name;
    imgW.value = img.naturalWidth;
    imgH.value = img.naturalHeight;
    imageReady.value = true;
    setResult("info", "已载入截图", `已载入 ${raw.name}（${img.naturalWidth}×${img.naturalHeight}），点击「解码并增强显示」`);
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    setResult("error", "图片加载失败", "图片加载失败，请换一张图片重试");
  };
  img.src = url;
};

const run = async () => {
  if (!imgCanvas || running.value) return;
  let key = parseInt(keyText.value, 16);
  if (!Number.isFinite(key) || key <= 0) key = WD_DEFAULT_KEY;
  const spread = buildSpread(key);
  const pn = buildPN(key, block.value);
  running.value = true;
  const t0 = performance.now();
  try {
    // 自动检测截图缩放比例（系统截图/转发截图常被任意比例缩放，如移动端模拟 + 宿主屏幕缩放）
    setResult("info", "解码中", "解码中…（检测截图缩放比例）");
    await sleep(20); // 让状态文案先渲染
    const autoScale = estimateWatermarkScale(getChannel(imgCanvas, "chroma"), imgCanvas.width, imgCanvas.height, block.value);
    // 估计比例 ±6%、步进 2% 细扫（估计误差通常在 ±0.5% 内，中间档即命中）
    const autoScales: number[] = [];
    if (autoScale) for (const k of [-0.06, -0.04, -0.02, 0, 0.02, 0.04, 0.06]) autoScales.push((1 / autoScale) * (1 + k));
    // 勾选缩放搜索时的固定比例兜底
    const fixedScales = scaleSearch.value ? [0.8, 1.25, 0.67, 1.5, 0.91, 1.11, 0.57, 1.75, 0.5, 2] : [];
    const rotations = [0, 90, 180, 270];
    // 候选顺序：① 1:1 原尺寸 → ② 自动估计比例（先 0° 后其余旋转）→ ③ 固定比例兜底
    const tasks: { scale: number; rot: number; auto: boolean }[] = [];
    for (const rot of rotations) tasks.push({ scale: 1, rot, auto: false });
    for (const rot of rotations) for (const scale of autoScales) tasks.push({ scale, rot, auto: true });
    for (const rot of rotations) for (const scale of fixedScales) tasks.push({ scale, rot, auto: false });
    let last: (WatermarkDecodeResult & { scale?: number; rot?: number }) | null = null;
    let success: WatermarkDecodeResult | null = null;
    let successInfo = "";
    outer: for (let i = 0; i < tasks.length; i++) {
      const { scale, rot, auto } = tasks[i];
      let canvas = imgCanvas;
      if (scale !== 1) {
        canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(imgCanvas.width * scale));
        canvas.height = Math.max(1, Math.round(imgCanvas.height * scale));
        const ctx = canvas.getContext("2d")!;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(imgCanvas, 0, 0, canvas.width, canvas.height);
      }
      canvas = rotateCanvas(canvas, rot);
      const scaleMsg = scale === 1 ? "" : (auto ? " 自动比例还原 ×" : " 重采样 ×") + scale.toFixed(3);
      const rotMsg = rot === 0 ? "" : ` 旋转 ${rot}°`;
      const detectMsg = autoScale ? `（检测到截图缩放比例 ×${autoScale.toFixed(4)}）` : "（未检测到缩放，按原尺寸解码）";
      setResult("info", "解码中", `解码中…（${i + 1}/${tasks.length}）色度通道${scaleMsg}${rotMsg}${detectMsg}`);
      await sleep(20); // 让状态文案先渲染
      const r = decodeGray(getChannel(canvas, "chroma"), canvas.width, canvas.height, spread, pn, block.value);
      if (r.ok) {
        success = r;
        successInfo = `水印内容：${r.text}\n\n对齐得分：${r.score!.toFixed(3)}  网格偏移：(${r.ox}, ${r.oy})  相位：${r.phase}${
          scale !== 1 ? `  重采样比例：×${+scale.toFixed(3)}` : ""
        }${autoScale ? `  检测缩放比例：×${+autoScale.toFixed(4)}` : ""}${rot !== 0 ? "  已反向旋转 " + rot + "°" : ""}\n耗时：${(
          (performance.now() - t0) /
          1000
        ).toFixed(1)}s`;
        break;
      }
      last = { ...r, scale, rot };
    }
    let result: { type: "success" | "error"; title: string; msg: string };
    if (success) {
      result = { type: "success", title: "解码成功", msg: successInfo };
    } else {
      result = {
        type: "error",
        title: "未解出水印",
        msg: `${last?.reason || "CRC 校验失败"}\n可能原因：任意角度旋转、压缩过度、缩放过度（水印块小于约 2px）、局部框选裁剪截图，或页面未嵌入水印。`
      };
    }
    // 同步执行增强显示（无论解码成败，增强预览都有参考价值）
    buildEnhanceCache();
    renderEnhance();
    setResult(
      result.type,
      result.title,
      result.msg + "\n\n增强完成：下方预览中灰色为背景，明/暗文字痕迹即低可见度水印（可拖动增益调节）。"
    );
  } finally {
    running.value = false;
  }
};

/** 亮度通道 + 局部均值积分图（增强预览的重活只做一次，增益调节仅重渲染） */
const buildEnhanceCache = () => {
  if (!imgCanvas) return;
  const W = imgCanvas.width,
    H = imgCanvas.height;
  const gray = getChannel(imgCanvas, "luma");
  const R = 8;
  const IW = W + 1;
  const integ = new Float64Array(IW * (H + 1));
  for (let y = 0; y < H; y++) {
    let rowSum = 0;
    for (let x = 0; x < W; x++) {
      rowSum += gray[y * W + x];
      integ[(y + 1) * IW + (x + 1)] = integ[y * IW + (x + 1)] + rowSum;
    }
  }
  enhanceCache = { gray, integ, W, H };
  enhanceReady.value = true;
};

/** 局部背景扣除 + 增益放大，输出增强预览图 */
const renderEnhance = () => {
  if (!enhanceCache) return;
  const { gray, integ, W, H } = enhanceCache;
  const R = 8;
  const IW = W + 1;
  if (!previewCanvas) previewCanvas = document.createElement("canvas");
  const out = previewCanvas.getContext("2d")!;
  previewCanvas.width = W;
  previewCanvas.height = H;
  const imgData = out.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - R),
      y1 = Math.min(H, y + R + 1);
    for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - R),
        x1 = Math.min(W, x + R + 1);
      const mean =
        (integ[y1 * IW + x1] - integ[y0 * IW + x1] - integ[y1 * IW + x0] + integ[y0 * IW + x0]) / ((x1 - x0) * (y1 - y0));
      let v = 128 + (gray[y * W + x] - mean) * gain.value;
      if (v < 0) v = 0;
      else if (v > 255) v = 255;
      const p = (y * W + x) * 4;
      imgData.data[p] = imgData.data[p + 1] = imgData.data[p + 2] = v;
      imgData.data[p + 3] = 255;
    }
  }
  out.putImageData(imgData, 0, 0);
  previewUrl.value = previewCanvas.toDataURL("image/png");
};

onUnmounted(() => {
  if (objectUrl) URL.revokeObjectURL(objectUrl);
});
</script>

<style scoped lang="scss">
.watermark-page {
  .wm-content {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 6px;
  }
  .wm-tip-body {
    font-size: 13px;
    line-height: 1.7;
  }
  .wm-card {
    :deep(.el-card__body) {
      padding: 16px;
    }
  }
  .wm-upload {
    width: 100%;
    :deep(.el-upload-dragger) {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 20px;
      width: 100%;
    }
  }
  .wm-thumb {
    max-width: 100%;
    max-height: 200px;
    display: block;
  }
  .wm-file-info {
    margin-top: 6px;
    font-size: 13px;
    color: var(--el-text-color-secondary);
    text-align: center;
    word-break: break-all;
  }
  .wm-controls {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
    margin-bottom: 12px;
    .wm-key {
      width: 200px;
    }
    .wm-block {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    .wm-label {
      font-size: 14px;
      color: var(--el-text-color-regular);
    }
  }
  .wm-result {
    margin-top: 12px;
    .wm-result-body {
      font-size: 13px;
      line-height: 1.7;
      white-space: pre-wrap;
      word-break: break-all;
    }
  }
  .wm-card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
    .wm-gain {
      display: flex;
      align-items: center;
      width: 260px;
      .wm-slider {
        flex: 1;
        margin: 0 12px;
      }
      .wm-gain-val {
        width: 24px;
        text-align: right;
        font-size: 13px;
        color: var(--el-text-color-secondary);
      }
    }
  }
  .wm-preview {
    display: block;
    max-width: 100%;
    margin: 0 auto;
    cursor: zoom-in;
    :deep(img) {
      display: block;
      max-width: 100%;
      max-height: 300px;
      width: auto;
      border: 1px solid var(--el-border-color);
      border-radius: 4px;
    }
  }
  .wm-preview-tip {
    margin-top: 6px;
    font-size: 13px;
    color: var(--el-text-color-secondary);
    text-align: center;
  }
}
</style>
