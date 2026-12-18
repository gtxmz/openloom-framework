// 页面水印工具，三种模式可叠加使用：
// 1. 可见水印（开发/测试环境提示）：watermark.set()
// 2. 低可见度明文水印（方案1）：watermark.setFaint() —— 肉眼几乎不可见，对截图做色阶拉伸/对比度增强即可读出文字
// 3. 不可见扩频数字水印（方案2）：watermark.setDigital() —— 全屏色度域微噪声 + 块内 PN 白化
//    （亮度零扰动；高通残差为逐像素白噪声、无块状网格结构，放大残差/频谱分析均看不出埋有信息），
//    用系统内解码页对截图解码还原文字，可抗平移、裁剪、轻度压缩、90° 倍数旋转；
//    注意：截图被灰度化会丢失色度、无法解码
// 正式环境用 watermark.setInvisible() 同时启用方案1 + 方案2
// 所有方案均带防删守卫：MutationObserver 监听水印节点删除与 style 篡改，自动重建；del() 主动删除时停止监听

const id: string = "1.23452384164.123412416";
const faintId: string = "1.23452384164.123412417";
const digitalId: string = "1.23452384164.123412418";
let text: string = "";
let faintText: string = "";
let digitalText: string = "";
let waitRefresh: boolean = false;

const removeById = (domId: string) => {
  const el = document.getElementById(domId);
  if (el !== null) el.parentElement?.removeChild(el);
};

/** 文字平铺水印通用实现（可见/低可见度共用） */
const createTextWatermark = (
  wmText: string,
  domId: string,
  fillStyle: string,
  font: string,
  tileW: number,
  tileH: number,
  zIndex: string
) => {
  removeById(domId);
  if (!wmText) return;
  const can = document.createElement("canvas");
  can.width = tileW;
  can.height = tileH;
  const cans = <CanvasRenderingContext2D>can.getContext("2d");
  cans.rotate((-30 * Math.PI) / 180);
  cans.font = font;
  cans.fillStyle = fillStyle;
  cans.textBaseline = "top";
  cans.fillText(wmText, tileW / 10, tileH / 2);
  const div = document.createElement("div");
  div.id = domId;
  div.style.pointerEvents = "none";
  div.style.top = "0px";
  div.style.left = "0px";
  div.style.position = "fixed";
  div.style.zIndex = zIndex;
  div.style.width = `${document.documentElement.clientWidth}px`;
  div.style.height = `${document.documentElement.clientHeight}px`;
  div.style.background = `url(${can.toDataURL("image/png")}) left top repeat`;
  document.body.appendChild(div);
};

const setWatermark = () => {
  createTextWatermark(text, id, "rgba(200, 200, 200, 0.70)", "20px 宋体", 200, 170, "10000000");
};

// 方案1：低可见度明文水印（中灰 3% 透明度，白底/黑底上都只有约 ±4 灰度级偏差）
const setFaintWatermark = () => {
  createTextWatermark(faintText, faintId, "rgba(128, 128, 128, 0.03)", "18px 宋体", 220, 180, "99999999");
};

// ==================== 方案2：不可见扩频数字水印 ====================
// 与 public/watermark-decoder.html 的解码算法配套，以下参数任一侧修改后必须同步另一侧
const DW_BLOCK = 8; // 块大小（设备像素）：越小则最小可解截图越小（瓦片 256×96px），代价是抗缩放能力下降（解码端可用缩放搜索补偿）
const DW_TILE_W = 32; // 瓦片宽（块数）
const DW_TILE_H = 12; // 瓦片高（块数），瓦片共 384 个码片
const DW_CHIP_COUNT = DW_TILE_W * DW_TILE_H;
const DW_SYNC_BITS = 32; // 同步字位数（用于解码端网格对齐）
const DW_SYNC_WORD = 0x9d3c7a1f; // 32 位同步字
const DW_MAX_BYTES = (DW_CHIP_COUNT - DW_SYNC_BITS - 16 - 16) / 8; // 载荷上限 40 字节（长度 2B + 载荷 + CRC 2B）
const DW_KEY = 0x5a17c3; // 扩频伪随机序列密钥
const DW_ALPHA = 5 / 255; // 覆盖层透明度：色度域可稍大以提升小截图解码率，亮度不受影响
// 码片颜色：暖/冷色对，两者亮度严格相等（0.299R+0.587G+0.114B 相同），水印只存在于红-蓝色度差中、
// 亮度零扰动，肉眼不可见（人眼对色度远不及对亮度敏感）；修改须保持两色亮度相等
const DW_RGB_POS: [number, number, number] = [250, 155, 110]; // 正向码片（暖色）
const DW_RGB_NEG: [number, number, number] = [110, 199, 250]; // 负向码片（冷色）
// PN 白化表尺寸：与瓦片同尺寸（块级码片 × 块大小），整表随瓦片周期平铺
const DW_PN_W = DW_TILE_W * DW_BLOCK;
const DW_PN_H = DW_TILE_H * DW_BLOCK;

/** xorshift32 伪随机数发生器，返回 [0,1) */
function dwRandom(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

/** CRC16-CCITT */
function dwCrc16(bytes: Uint8Array): number {
  let crc = 0xffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] << 8;
    for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}

/** 生成码片：同步字 + [长度(2B) + 载荷 + CRC(2B)] 的位流映射为 ±1，空余码片伪随机填充 */
function dwBuildChips(str: string): { chips: Int8Array; spread: Int8Array } | null {
  let data = new TextEncoder().encode(str);
  if (data.length > DW_MAX_BYTES) {
    // 截断到上限，避免截断多字节字符的中间字节
    let cut = DW_MAX_BYTES;
    while (cut > 0 && (data[cut] & 0xc0) === 0x80) cut--;
    data = data.slice(0, cut);
  }
  const len = data.length;
  const body = new Uint8Array(4 + len);
  body[0] = (len >> 8) & 0xff;
  body[1] = len & 0xff;
  body.set(data, 2);
  const crc = dwCrc16(body.subarray(0, 2 + len));
  body[2 + len] = (crc >> 8) & 0xff;
  body[3 + len] = crc & 0xff;
  const totalBits = DW_SYNC_BITS + body.length * 8;
  if (totalBits > DW_CHIP_COUNT) return null;
  // 扩频序列（与解码端同密钥生成）
  const spread = new Int8Array(DW_CHIP_COUNT);
  const rand = dwRandom(DW_KEY);
  for (let j = 0; j < DW_CHIP_COUNT; j++) spread[j] = rand() < 0.5 ? -1 : 1;
  const chips = new Int8Array(DW_CHIP_COUNT);
  for (let b = 0; b < totalBits; b++) {
    let bit: number;
    if (b < DW_SYNC_BITS) bit = (DW_SYNC_WORD >>> (DW_SYNC_BITS - 1 - b)) & 1;
    else {
      const k = b - DW_SYNC_BITS;
      bit = (body[k >> 3] >>> (7 - (k & 7))) & 1;
    }
    chips[b] = bit ? 1 : -1;
  }
  const filler = dwRandom(DW_KEY ^ 0x9e3779b9);
  for (let j = totalBits; j < DW_CHIP_COUNT; j++) chips[j] = filler() < 0.5 ? -1 : 1;
  return { chips, spread };
}

/**
 * 生成瓦片级 PN 白化表（逐像素 ±1，每个块内 +1/-1 各半）。
 * 作用：把水印从“块状马赛克”打散成逐像素白噪声——高通残差/频谱上无网格结构，
 * 需用密钥解扩（逐像素乘 PN 后取块均值）才能恢复信号；解扩后统计量回到块均值（DC），
 * 几何鲁棒性与原块均值方案完全一致。
 * 算法与 public/watermark-decoder.html 的 buildPN 必须逐字符一致（同密钥同序列）。
 */
function dwBuildPN() {
  const pn = new Int8Array(DW_PN_W * DW_PN_H);
  const rand = dwRandom((DW_KEY ^ 0x6d2b79f5) >>> 0);
  const n = DW_BLOCK * DW_BLOCK;
  const idx = new Array(n);
  for (let by = 0; by < DW_TILE_H; by++) {
    for (let bx = 0; bx < DW_TILE_W; bx++) {
      // 块内位置洗牌：前一半 +1、后一半 -1，保证每块 +1/-1 严格各半（不解扩时块均值为零）
      for (let i = 0; i < n; i++) idx[i] = i;
      for (let i = n - 1; i > 0; i--) {
        const k = Math.floor(rand() * (i + 1));
        const t = idx[i];
        idx[i] = idx[k];
        idx[k] = t;
      }
      const base = by * DW_BLOCK * DW_PN_W + bx * DW_BLOCK;
      for (let i = 0; i < n; i++) pn[base + ((i / DW_BLOCK) | 0) * DW_PN_W + (i % DW_BLOCK)] = i < n / 2 ? 1 : -1;
    }
  }
  return pn;
}

/** 渲染不可见扩频水印：按设备像素生成整屏码片画布，平铺覆盖在页面上 */
const setDigitalWatermark = () => {
  removeById(digitalId);
  if (!digitalText) return;
  const built = dwBuildChips(digitalText);
  if (!built) return;
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(1, Math.round(document.documentElement.clientWidth * dpr));
  const h = Math.max(1, Math.round(document.documentElement.clientHeight * dpr));
  const cols = Math.floor(w / DW_BLOCK);
  const rows = Math.floor(h / DW_BLOCK);
  // 瓦片至少完整出现 3 轮才有足够冗余解码（块越小同样屏幕内瓦片重复越多，小窗口也能嵌入）
  if (cols < DW_TILE_W || rows < DW_TILE_H || (cols / DW_TILE_W) * (rows / DW_TILE_H) < 3) return;
  const can = document.createElement("canvas");
  can.width = cols * DW_BLOCK;
  can.height = rows * DW_BLOCK;
  const cans = <CanvasRenderingContext2D>can.getContext("2d");
  // 瓦片画布：逐像素按 码片符号 × PN 选择暖/冷色（PN 白化，块内无纯色、呈白噪声状），再平铺到整屏
  const tile = document.createElement("canvas");
  tile.width = DW_PN_W;
  tile.height = DW_PN_H;
  const tctx = <CanvasRenderingContext2D>tile.getContext("2d");
  const img = tctx.createImageData(DW_PN_W, DW_PN_H);
  const alpha = Math.round(DW_ALPHA * 255);
  const pn = dwBuildPN();
  for (let by = 0; by < DW_TILE_H; by++) {
    const rowBase = by * DW_BLOCK * DW_PN_W;
    for (let bx = 0; bx < DW_TILE_W; bx++) {
      const j = by * DW_TILE_W + bx;
      const chip = built.chips[j] * built.spread[j];
      for (let py = 0; py < DW_BLOCK; py++) {
        let p = ((by * DW_BLOCK + py) * DW_PN_W + bx * DW_BLOCK) * 4;
        for (let px = 0; px < DW_BLOCK; px++, p += 4) {
          const rgb = chip * pn[rowBase + py * DW_PN_W + bx * DW_BLOCK + px] > 0 ? DW_RGB_POS : DW_RGB_NEG;
          img.data[p] = rgb[0];
          img.data[p + 1] = rgb[1];
          img.data[p + 2] = rgb[2];
          img.data[p + 3] = alpha;
        }
      }
    }
  }
  tctx.putImageData(img, 0, 0);
  const pattern = cans.createPattern(tile, "repeat");
  if (pattern) {
    cans.fillStyle = pattern;
    cans.fillRect(0, 0, can.width, can.height);
  }
  const div = document.createElement("div");
  div.id = digitalId;
  div.style.pointerEvents = "none";
  div.style.top = "0px";
  div.style.left = "0px";
  div.style.position = "fixed";
  div.style.zIndex = "9999998";
  // 画布是设备像素尺寸，除以 dpr 得到 CSS 尺寸；div 与 background-size 都用它，
  // 保证渲染后每个画布像素恰好占 1 个设备像素（不设 background-size 时背景图会按自然 CSS 尺寸
  // 再乘一次 dpr，在 125%/150% 系统缩放下被拉伸导致网格错位、无法解码）
  const cssW = can.width / dpr;
  const cssH = can.height / dpr;
  div.style.width = `${cssW}px`;
  div.style.height = `${cssH}px`;
  div.style.background = `url(${can.toDataURL("image/png")}) left top no-repeat`;
  div.style.backgroundSize = `${cssW}px ${cssH}px`;
  document.body.appendChild(div);
};

// ==================== 防删守卫 ====================
// 监听 body 内水印节点的删除（removeChild / innerHTML 清空等）与 style 属性篡改
// （display:none / visibility / opacity / z-index / 背景清除），通过 requestAnimationFrame
// 去抖重建缺失或被篡改的方案。重建自身触发的 mutation 在回调执行时节点已补回/样式未被改，
// 不会再次触发，无死循环。纯前端无法防御断网/禁 JS/控制台覆写 observer，此为该量级标准上限。
let guardObserver: MutationObserver | null = null;
let restorePending = false;
const tampered = new Set<string>();

const checkAndRestore = () => {
  restorePending = false;
  const active: Array<[string, string, () => void]> = [
    [id, text, setWatermark],
    [faintId, faintText, setFaintWatermark],
    [digitalId, digitalText, setDigitalWatermark]
  ];
  for (const [domId, txt, rebuild] of active) {
    if (!txt) continue;
    // 节点被删（getElementById 落空）或 style 被篡改 → 整体重建即恢复正确样式，无需逐属性回滚
    if (!document.getElementById(domId) || tampered.has(domId)) rebuild();
  }
  tampered.clear();
};

const startGuard = () => {
  if (guardObserver) return;
  const wmIds = new Set([id, faintId, digitalId]);
  guardObserver = new MutationObserver(muts => {
    let hit = false;
    for (const m of muts) {
      if (m.type === "attributes") {
        const t = m.target as HTMLElement;
        if (wmIds.has(t.id)) {
          tampered.add(t.id);
          hit = true;
        }
      } else {
        for (const n of m.removedNodes) {
          if (n instanceof HTMLElement && wmIds.has(n.id)) hit = true;
        }
      }
    }
    if (hit && !restorePending) {
      restorePending = true;
      requestAnimationFrame(checkAndRestore);
    }
  });
  guardObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["style"] });
};

const stopGuard = () => {
  guardObserver?.disconnect();
  guardObserver = null;
  tampered.clear();
  restorePending = false;
};

/**
 * 页面添加水印效果
 * @method set 设置可见水印
 * @method del 删除水印
 * @method refresh 刷新水印
 * @method setFaint 设置低可见度明文水印（方案1）
 * @method setDigital 设置不可见扩频数字水印（方案2）
 * @method setInvisible 同时启用方案1 + 方案2（正式环境）
 */
const watermark = {
  // 设置可见水印
  set: (str: string) => {
    text = str;
    startGuard();
    setWatermark();
  },
  // 设置低可见度明文水印（方案1）
  setFaint: (str: string) => {
    faintText = str;
    startGuard();
    setFaintWatermark();
  },
  // 设置不可见扩频数字水印（方案2）
  setDigital: (str: string) => {
    digitalText = str;
    startGuard();
    setDigitalWatermark();
  },
  // 正式环境组合：方案1 + 方案2
  setInvisible: (str: string) => {
    startGuard();
    faintText = str;
    digitalText = str;
    setFaintWatermark();
    setDigitalWatermark();
  },
  // 删除水印（业务主动行为：停止防删守卫，不复活）
  del: () => {
    text = "";
    faintText = "";
    digitalText = "";
    removeById(id);
    removeById(faintId);
    removeById(digitalId);
    stopGuard();
  },
  //刷新水印
  refresh: () => {
    if (waitRefresh) {
      return;
    }
    waitRefresh = true;
    setTimeout(() => {
      if (text) setWatermark();
      if (faintText) setFaintWatermark();
      if (digitalText) setDigitalWatermark();
      waitRefresh = false;
    }, 100);
  }
};

// 导出方法
export default watermark;
