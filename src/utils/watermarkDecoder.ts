/**
 * 不可见数字水印（方案2）解码算法
 *
 * 与 public/watermark-decoder.html 的算法逐字符保持一致，参数须与嵌入端
 * src/utils/watermark.ts 的 DW_* 常量一致（默认已一致）。
 * 本文件为纯算法（无页面依赖），供系统内解码页面（src/views/system/watermark）使用。
 */

// ==================== 参数（与 src/utils/watermark.ts 的 DW_* 保持一致） ====================
const TILE_W = 32;
const TILE_H = 12;
const CHIPS = TILE_W * TILE_H;
const SYNC_BITS = 32;
const SYNC_WORD = 0x9d3c7a1f;
const MAX_BYTES = (CHIPS - SYNC_BITS - 16 - 16) / 8;
export const WD_DEFAULT_KEY = 0x5a17c3;

export interface WatermarkDecodeResult {
  ok: boolean;
  text?: string;
  reason?: string;
  score?: number;
  ox?: number;
  oy?: number;
  phase?: number;
}

// ==================== 公共算法 ====================
function dwRandom(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return function () {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}
function dwCrc16(bytes: Uint8Array): number {
  let crc = 0xffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] << 8;
    for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}
export function buildSpread(key: number): Int8Array {
  const spread = new Int8Array(CHIPS);
  const rand = dwRandom(key);
  for (let j = 0; j < CHIPS; j++) spread[j] = rand() < 0.5 ? -1 : 1;
  return spread;
}
// PN 白化表：与嵌入端（src/utils/watermark.ts 的 dwBuildPN）算法逐字符一致。
// 逐像素 ±1、块内 +1/-1 各半；水印信号需先解扩（逐像素乘 PN）再取块均值才能恢复
export function buildPN(key: number, block: number): Int8Array {
  const PW = TILE_W * block,
    PH = TILE_H * block;
  const pn = new Int8Array(PW * PH);
  const rand = dwRandom((key ^ 0x6d2b79f5) >>> 0);
  const n = block * block;
  const idx = new Array(n);
  for (let by = 0; by < TILE_H; by++) {
    for (let bx = 0; bx < TILE_W; bx++) {
      for (let i = 0; i < n; i++) idx[i] = i;
      for (let i = n - 1; i > 0; i--) {
        const k = Math.floor(rand() * (i + 1));
        const t = idx[i];
        idx[i] = idx[k];
        idx[k] = t;
      }
      const base = by * block * PW + bx * block;
      for (let i = 0; i < n; i++) pn[base + ((i / block) | 0) * PW + (i % block)] = i < n / 2 ? 1 : -1;
    }
  }
  return pn;
}
function tileOfChip(j: number, p: number): number {
  const py = Math.floor(p / TILE_W),
    px = p % TILE_W;
  const ty = (Math.floor(j / TILE_W) + py) % TILE_H;
  const tx = ((j % TILE_W) + px) % TILE_W;
  return ty * TILE_W + tx;
}

// ==================== 解码核心 ====================
/**
 * 对色度残差图搜索对齐并解码（含 PN 解扩）
 * @param gray Float64Array 色度通道（会被原地改写为高通残差）
 * @param spread 扩频序列（buildSpread 生成）
 * @param pn PN 白化表（buildPN 生成，与嵌入端同密钥）
 * @param block 块大小（与嵌入端 DW_BLOCK 一致，默认 8）
 */
export function decodeGray(
  gray: Float64Array,
  W: number,
  H: number,
  spread: Int8Array,
  pn: Int8Array,
  block: number
): WatermarkDecodeResult {
  const R = 2 * block;
  const IW = W + 1;
  const integ = new Float64Array(IW * (H + 1));
  for (let y = 0; y < H; y++) {
    let rowSum = 0;
    for (let x = 0; x < W; x++) {
      rowSum += gray[y * W + x];
      integ[(y + 1) * IW + (x + 1)] = integ[y * IW + (x + 1)] + rowSum;
    }
  }
  const boxSum = (x0: number, y0: number, x1: number, y1: number) =>
    integ[y1 * IW + x1] - integ[y0 * IW + x1] - integ[y1 * IW + x0] + integ[y0 * IW + x0];
  // 高通：减去局部均值，去除页面内容，保留 ±3 灰度级的水印扰动
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - R),
      y1 = Math.min(H, y + R + 1);
    for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - R),
        x1 = Math.min(W, x + R + 1);
      gray[y * W + x] -= boxSum(x0, y0, x1, y1) / ((x1 - x0) * (y1 - y0));
    }
  }
  const CLAMP = 3; // 解扩后水印块均值约 ±2.7；页面内容残差可达 ±100，限幅可压制内容干扰（过大将淹没载荷位）
  // PN 解扩 + 块均值（限幅）：像素高通残差逐个乘以瓦片内对应位置的 PN 后按块求和，均值即恢复码片值。
  // PN 的瓦片相位随网格偏移 (ox, oy) 变化，无法再用积分图，改为逐像素累加（比旧块均值方案慢，换来残差白噪声化）
  const PW = TILE_W * block,
    PH = TILE_H * block;
  const blockMeans = (ox: number, oy: number) => {
    const cols = Math.floor((W - ox) / block);
    const rows = Math.floor((H - oy) / block);
    const sums = new Float64Array(cols * rows);
    const phaseX = new Int32Array(cols * block); // 块内相对横坐标 rx → 瓦片内 x 相位
    const blockX = new Int32Array(cols * block); // rx → 块列号
    for (let rx = 0; rx < cols * block; rx++) {
      phaseX[rx] = rx % PW;
      blockX[rx] = (rx / block) | 0;
    }
    const area = block * block;
    for (let ry = 0; ry < rows * block; ry++) {
      const rowBase = (ry % PH) * PW;
      const src = (oy + ry) * W + ox;
      const dst = ((ry / block) | 0) * cols;
      for (let rx = 0; rx < cols * block; rx++) sums[dst + blockX[rx]] += gray[src + rx] * pn[rowBase + phaseX[rx]];
    }
    const M = new Float64Array(cols * rows);
    for (let t = 0; t < M.length; t++) {
      let m = sums[t] / area;
      if (m > CLAMP) m = CLAMP;
      else if (m < -CLAMP) m = -CLAMP;
      M[t] = m;
    }
    return { M, cols, rows };
  };
  const syncS = new Int8Array(SYNC_BITS);
  for (let j = 0; j < SYNC_BITS; j++) syncS[j] = (SYNC_WORD >>> (SYNC_BITS - 1 - j)) & 1 ? 1 : -1;
  const syncTiles = new Int32Array(CHIPS * SYNC_BITS);
  for (let p = 0; p < CHIPS; p++) for (let j = 0; j < SYNC_BITS; j++) syncTiles[p * SYNC_BITS + j] = tileOfChip(j, p);

  const A = new Float64Array(CHIPS);
  const A_COUNT = new Float64Array(CHIPS);
  const candidates: { score: number; ox: number; oy: number; phase: number; A: Float64Array }[] = [];
  const TOPK = 10;
  const pushCandidate = (score: number, ox: number, oy: number, p: number) => {
    if (candidates.length >= TOPK && score <= candidates[TOPK - 1].score) return;
    candidates.push({ score, ox, oy, phase: p, A: Float64Array.from(A) });
    candidates.sort((a, b) => b.score - a.score);
    if (candidates.length > TOPK) candidates.pop();
  };
  // 阶段1（快速搜索）：均值聚合，遍历所有亚块级偏移 (ox, oy) 与瓦片相位 p，找同步字相关峰
  for (let oy = 0; oy < block; oy++) {
    const rows = Math.floor((H - oy) / block);
    if (rows < TILE_H) break;
    for (let ox = 0; ox < block; ox++) {
      const cols = Math.floor((W - ox) / block);
      if (cols < TILE_W) break;
      const { M } = blockMeans(ox, oy);
      A.fill(0);
      A_COUNT.fill(0);
      for (let by = 0; by < rows; by++) {
        const tyy = (by % TILE_H) * TILE_W;
        for (let bx = 0; bx < cols; bx++) {
          A[tyy + (bx % TILE_W)] += M[by * cols + bx];
          A_COUNT[tyy + (bx % TILE_W)] += 1;
        }
      }
      // 按块数归一化，消除不同瓦片位置重复次数差异的影响
      for (let t = 0; t < CHIPS; t++) A[t] /= A_COUNT[t] || 1;
      for (let p = 0; p < CHIPS; p++) {
        let corr = 0,
          energy = 0;
        const base = p * SYNC_BITS;
        for (let j = 0; j < SYNC_BITS; j++) {
          const a = A[syncTiles[base + j]];
          corr += syncS[j] * spread[j] * a;
          energy += a * a;
        }
        pushCandidate(corr / Math.sqrt(energy + 1e-9), ox, oy, p);
      }
    }
  }
  if (!candidates.length) return { ok: false, reason: "图像尺寸过小，无法搜索水印网格" };
  // 阶段2：对 Top-K 候选，用中位数聚合重新估计各码片值后解码（中位数比均值更抗页面内容干扰）
  const median = (arr: number[]) => {
    const a = Float64Array.from(arr).sort();
    const n = a.length;
    return n & 1 ? a[(n - 1) >> 1] : (a[n >> 1] + a[(n >> 1) - 1]) / 2;
  };
  const medianA = (ox: number, oy: number) => {
    const { M, cols, rows } = blockMeans(ox, oy);
    const buckets: (number[] | null)[] = new Array(CHIPS).fill(null);
    for (let by = 0; by < rows; by++) {
      const tyy = (by % TILE_H) * TILE_W;
      for (let bx = 0; bx < cols; bx++) {
        const t = tyy + (bx % TILE_W);
        if (buckets[t]) buckets[t]!.push(M[by * cols + bx]);
        else buckets[t] = [M[by * cols + bx]];
      }
    }
    const out = new Float64Array(CHIPS);
    for (let t = 0; t < CHIPS; t++) out[t] = buckets[t] ? median(buckets[t]!) : 0;
    return out;
  };
  const decodeWith = (chipA: Float64Array, phase: number): WatermarkDecodeResult => {
    const bit = (j: number) => (chipA[tileOfChip(j, phase)] * spread[j] > 0 ? 1 : 0);
    for (let j = 0; j < SYNC_BITS; j++)
      if (bit(j) !== ((SYNC_WORD >>> (SYNC_BITS - 1 - j)) & 1)) return { ok: false, reason: "同步字校验失败" };
    let len = 0;
    for (let j = 0; j < 16; j++) len = (len << 1) | bit(SYNC_BITS + j);
    if (len > MAX_BYTES) return { ok: false, reason: "载荷长度校验失败" };
    const body = new Uint8Array(4 + len);
    for (let k = 0; k < body.length * 8; k++) if (bit(SYNC_BITS + k)) body[k >> 3] |= 1 << (7 - (k & 7));
    const crc = dwCrc16(body.subarray(0, 2 + len));
    const crcOk = ((crc >> 8) & 0xff) === body[2 + len] && (crc & 0xff) === body[3 + len];
    let text = "";
    try {
      text = new TextDecoder().decode(body.subarray(2, 2 + len));
    } catch (e) {}
    return { ok: crcOk, text, reason: crcOk ? undefined : "CRC 校验失败" };
  };
  // 对 Top-K 候选对齐逐一解码，CRC 通过即认定成功（避免背景结构造成虚假峰值）
  const tryDecode = (cand: { ox: number; oy: number; phase: number; A: Float64Array }): WatermarkDecodeResult => {
    const byMedian = decodeWith(medianA(cand.ox, cand.oy), cand.phase);
    if (byMedian.ok || byMedian.reason !== "同步字校验失败") return byMedian;
    return decodeWith(cand.A, cand.phase); // 中位数下同步字不过时，回退均值聚合结果
  };
  let bestFail: WatermarkDecodeResult | null = null;
  for (const cand of candidates) {
    const r = tryDecode(cand);
    if (r.ok) return { ok: true, text: r.text, score: cand.score, ox: cand.ox, oy: cand.oy, phase: cand.phase };
    if (!bestFail) bestFail = { ...r, score: cand.score };
  }
  return {
    ok: false,
    reason: bestFail?.reason || "CRC 校验失败",
    text: bestFail?.text,
    score: bestFail?.score
  };
}

// ==================== 缩放估计 ====================
/**
 * 估计截图相对嵌入端的缩放比例（截图像素 / 水印设备像素）。
 * 原理：水印瓦片周期为 (TILE_W×block)×(TILE_H×block) 设备像素，PN 白化表随瓦片周期平铺，
 * 高通色度在瓦片周期的整数倍处出现自相关峰；找出基频峰即可换算缩放比例。
 * 用于系统截图/转发截图被任意比例缩放（如 Chrome 移动端模拟 + 宿主屏幕缩放）后的解码补偿。
 * @param chroma Float64Array 色度通道（会被原地改写为高通残差）
 * @returns 估计的缩放比例（<1 表示截图被缩小；水印块小于约 2px 时信号过弱返回 null）
 */
export function estimateWatermarkScale(chroma: Float64Array, W: number, H: number, block = 8): number | null {
  // 高通：积分图盒滤波去局部均值，抑制页面内容、保留水印噪声
  const R = 16;
  const IW = W + 1;
  const integ = new Float64Array(IW * (H + 1));
  for (let y = 0; y < H; y++) {
    let rowSum = 0;
    for (let x = 0; x < W; x++) {
      rowSum += chroma[y * W + x];
      integ[(y + 1) * IW + (x + 1)] = integ[y * IW + (x + 1)] + rowSum;
    }
  }
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - R),
      y1 = Math.min(H, y + R + 1);
    for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - R),
        x1 = Math.min(W, x + R + 1);
      chroma[y * W + x] -=
        (integ[y1 * IW + x1] - integ[y0 * IW + x1] - integ[y1 * IW + x0] + integ[y0 * IW + x0]) / ((x1 - x0) * (y1 - y0));
    }
  }
  // 单方向自相关（step 抽样减负）：返回 (位移, 相关值) 序列
  const STEP = 3;
  const autocorr = (axis: "x" | "y", dmax: number) => {
    const res: { d: number; c: number }[] = [];
    for (let d = 6; d <= dmax; d++) {
      let s = 0,
        n = 0;
      if (axis === "x") {
        for (let y = 0; y < H; y += STEP)
          for (let x = 0; x + d < W; x += STEP) {
            s += chroma[y * W + x] * chroma[y * W + x + d];
            n++;
          }
      } else {
        for (let y = 0; y + d < H; y += STEP)
          for (let x = 0; x < W; x += STEP) {
            s += chroma[y * W + x] * chroma[(y + d) * W + x];
            n++;
          }
      }
      res.push({ d, c: s / n });
    }
    return res;
  };
  // 峰值归约基频：最强峰依次尝试被 1..8 整除，取能被其余峰佐证（落在整数倍上）的最小周期
  const fundamental = (arr: { d: number; c: number }[]) => {
    const mean = arr.reduce((s, e) => s + e.c, 0) / arr.length;
    const sd = Math.sqrt(arr.reduce((s, e) => s + (e.c - mean) ** 2, 0) / arr.length);
    const peaks = arr
      .filter(e => e.c > mean + 3 * sd)
      .sort((a, b) => b.c - a.c)
      .slice(0, 15);
    if (!peaks.length) return null;
    for (const top of peaks.slice(0, 5)) {
      for (let k = 1; k <= 8; k++) {
        const d0 = top.d / k;
        if (d0 < 6) break;
        const support = peaks.filter(p => Math.abs(p.d / d0 - Math.round(p.d / d0)) < 0.06).length;
        if (support >= Math.min(3, peaks.length)) return d0;
      }
    }
    return null;
  };
  const d0x = fundamental(autocorr("x", Math.min(500, W >> 1)));
  const d0y = fundamental(autocorr("y", Math.min(400, H >> 1)));
  const tileX = TILE_W * block,
    tileY = TILE_H * block;
  const est: number[] = [];
  if (d0x) est.push(d0x / tileX); // 截图中瓦片周期 / 设备瓦片周期 = 截图缩放比例
  if (d0y) est.push(d0y / tileY);
  if (!est.length) return null;
  const scale = est.reduce((s, v) => s + v, 0) / est.length;
  // 水印块小于约 2px（缩放低于 block/4）时重采样后信号过弱，视为不可解
  if (scale < 0.25 || scale > 4) return null;
  return scale;
}

// ==================== 图像工具 ====================
/** 通道提取：chroma = 红-蓝差色度（水印所在）；luma = 亮度（方案1增强用） */
export function getChannel(canvas: HTMLCanvasElement, mode: "chroma" | "luma"): Float64Array {
  const { width: W, height: H } = canvas;
  const data = canvas.getContext("2d")!.getImageData(0, 0, W, H).data;
  const out = new Float64Array(W * H);
  for (let i = 0, p = 0; i < out.length; i++, p += 4)
    out[i] = mode === "chroma" ? data[p] - data[p + 2] : 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  return out;
}

/** 顺时针旋转 90° 的整数倍（精确像素置换，无重采样损失） */
export function rotateCanvas(src: HTMLCanvasElement, deg: number): HTMLCanvasElement {
  if (deg === 0) return src;
  const c = document.createElement("canvas");
  if (deg === 180) {
    c.width = src.width;
    c.height = src.height;
  } else {
    c.width = src.height;
    c.height = src.width;
  }
  const ctx = c.getContext("2d")!;
  if (deg === 90) {
    ctx.translate(c.width, 0);
    ctx.rotate(Math.PI / 2);
  } else if (deg === 180) {
    ctx.translate(c.width, c.height);
    ctx.rotate(Math.PI);
  } else {
    ctx.translate(0, c.height);
    ctx.rotate(-Math.PI / 2);
  }
  ctx.drawImage(src, 0, 0);
  return c;
}
