<template>
  <div ref="scrollContainerRef" class="msg-box" :style="{ height: logMsgHeight }" @scroll="onScroll">
    <div :style="{ height: totalHeight + 'px', position: 'relative' }">
      <div :style="{ transform: `translateY(${offsetY}px)` }">
        <div v-for="(msg, i) in visibleItems" :key="startIndex + i" ref="itemRefs" :data-index="startIndex + i" class="log-line">
          <span v-if="!msg.type.includes('none') && msg.time && showTime" :class="msg.type">{{ msg.time }}</span
          ><br v-if="!msg.type.includes('none') && msg.time && showTime" />
          <span :class="msg.type">{{ msg.msg }}</span>
        </div>
        <div v-if="showCursor" ref="cursorRef" class="log-line cursor-line">
          <span class="cursor">
            <span class="line" />
          </span>
        </div>
      </div>
    </div>
  </div>
</template>
<script lang="ts" setup>
import { EventSourceMessage } from "@microsoft/fetch-event-source";
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { Base64 } from "js-base64";
import { isBase64 } from "@/utils";
import dayjs from "dayjs";

interface Msg {
  type: "trace" | "debug" | "warn" | "info" | "error" | "trace-none" | "debug-none" | "warn-none" | "info-none" | "error-none";
  msg: string;
  time?: string;
  // 动态高度相关
  height?: number;
  measured?: boolean;
}

const showCursor = ref(false);
const msgList = ref<Msg[]>([]);
const scrollContainerRef = ref<HTMLDivElement>();
const itemRefs = ref<HTMLDivElement[]>([]);
const cursorRef = ref<HTMLDivElement>();

// 虚拟滚动相关 - 动态高度
const ESTIMATED_HEIGHT = 20; // 预估行高
const BUFFER_SIZE = 5; // 上下缓冲区大小（增加缓冲区以减少闪烁）
const scrollTop = ref(0);
const containerHeight = ref(200);

// 用于强制重新计算的标志
const heightVersion = ref(0);

// 自动滚动标志：用户向上滚动时停止自动滚动，滚到底部时恢复
const autoScroll = ref(true);

// 批量添加缓冲区
let buffer: Msg[] = [];
let rafId: number | null = null;

// scrollToBottom 节流
let scrollToBottomRafId: number | null = null;

// ResizeObserver 用于监听元素高度变化
let resizeObserver: ResizeObserver | null = null;
let lastContainerWidth = 0;

interface LogMsgProps {
  height?: number;
  limit?: number;
  showTime?: boolean;
}

const props = withDefaults(defineProps<LogMsgProps>(), {
  height: 200,
  limit: 1000,
  showTime: true
});

const compHeight = ref(200);

// 计算累积高度数组（用于二分查找）- 依赖 heightVersion 确保高度更新时重新计算
const cumulativeHeights = computed(() => {
  // 访问 heightVersion 确保响应式更新
  heightVersion.value;
  const heights: number[] = [];
  let sum = 0;
  for (const msg of msgList.value) {
    sum += msg.height || ESTIMATED_HEIGHT;
    heights.push(sum);
  }
  return heights;
});

// 计算总高度（包含光标高度）
const totalHeight = computed(() => {
  // 访问 heightVersion 确保响应式更新
  heightVersion.value;
  const last = cumulativeHeights.value[cumulativeHeights.value.length - 1];
  const contentHeight = last || 0;
  // 如果显示光标，添加光标行高度（使用实际测量高度或预估高度）
  const cursorHeight = showCursor.value ? ((msgList.value as any).cursorHeight || ESTIMATED_HEIGHT) + ESTIMATED_HEIGHT : 0;
  return contentHeight + cursorHeight;
});

// 根据滚动位置查找起始索引（二分查找）- 返回累积高度包含 scrollPos 的行的索引
const findStartIndex = (scrollPos: number): number => {
  const heights = cumulativeHeights.value;
  if (heights.length === 0) return 0;
  if (scrollPos <= 0) return 0;

  // 如果 scrollPos 超过最大高度，返回最后一行
  if (scrollPos >= heights[heights.length - 1]) {
    return heights.length - 1;
  }

  // 二分查找：找到第一个累积高度 > scrollPos 的索引
  let left = 0;
  let right = heights.length - 1;
  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    if (heights[mid] <= scrollPos) {
      left = mid + 1;
    } else {
      right = mid;
    }
  }
  return left;
};

// 计算可见区域的起始索引
const startIndex = computed(() => {
  // 访问 heightVersion 确保响应式更新
  heightVersion.value;
  const idx = findStartIndex(scrollTop.value) - BUFFER_SIZE;
  return Math.max(0, idx);
});

// 计算可见区域的结束索引
const endIndex = computed(() => {
  // 访问 heightVersion 确保响应式更新
  heightVersion.value;
  const heights = cumulativeHeights.value;
  if (heights.length === 0) return 0;

  const endScrollPos = scrollTop.value + containerHeight.value;
  const idx = findStartIndex(endScrollPos) + BUFFER_SIZE;
  return Math.min(msgList.value.length, idx);
});

// 计算可见项
const visibleItems = computed(() => {
  return msgList.value.slice(startIndex.value, endIndex.value);
});

// 计算 Y 轴偏移量 - 起始索引之前所有行的高度总和
const offsetY = computed(() => {
  // 访问 heightVersion 确保响应式更新
  heightVersion.value;
  if (startIndex.value <= 0) return 0;
  // 获取前一行结束时的累积高度（即当前行起始位置）
  const prevIndex = startIndex.value - 1;
  return cumulativeHeights.value[prevIndex] || 0;
});

// CSS 变量响应式值
const logMsgHeight = computed(() => {
  return compHeight.value + "px";
});

// 节流函数
const throttle = <T extends (...args: any[]) => void>(fn: T, delay: number) => {
  let lastTime = 0;
  let timerId: number | null = null;
  return (...args: Parameters<T>) => {
    const now = Date.now();
    if (now - lastTime >= delay) {
      if (timerId) {
        clearTimeout(timerId);
        timerId = null;
      }
      lastTime = now;
      fn(...args);
    } else if (!timerId) {
      timerId = window.setTimeout(() => {
        lastTime = Date.now();
        timerId = null;
        fn(...args);
      }, delay);
    }
  };
};

// 滚动事件处理
const onScroll = throttle((e: Event) => {
  const target = e.target as HTMLDivElement;
  scrollTop.value = target.scrollTop;

  // 检测是否滚动到底部附近（允许 10px 误差）
  const distanceToBottom = target.scrollHeight - target.scrollTop - target.clientHeight;
  autoScroll.value = distanceToBottom < 10;
}, 16);

// 解析消息
const parseMessage = (msg: EventSourceMessage | string): Msg[] => {
  const time = dayjs().format("YYYY-MM-DD HH:mm:ss.SSS");
  const result: Msg[] = [];

  if (typeof msg === "string") {
    let msgStr = msg;
    if (isBase64(msgStr)) {
      msgStr = Base64.decode(msgStr);
    }
    const list = msgStr.split("\n");
    for (let i = 0; i < list.length; i++) {
      result.push({
        type: i === 0 ? "info" : "info-none",
        msg: list[i],
        time: props.showTime ? time : undefined
      });
    }
  } else {
    const msgStr = isBase64(msg.data) ? Base64.decode(msg.data) : msg.data;
    const list = msgStr.split("\n");
    const msgEvent = msg.event ? msg.event.toLowerCase() : "";
    const type = msgEvent
      ? ["trace", "debug", "info", "warn", "error"].includes(msgEvent)
        ? (msgEvent as "info")
        : "info"
      : "info";
    for (let i = 0; i < list.length; i++) {
      result.push({
        type: i === 0 ? type : ((type + "-none") as "info-none"),
        msg: list[i],
        time: props.showTime ? time : undefined
      });
    }
  }

  return result;
};

// 刷新缓冲区到主列表
const flushBuffer = () => {
  if (buffer.length === 0) return;

  // 批量添加到 msgList
  msgList.value.push(...buffer);
  buffer = [];

  // 限制总量：使用 splice 一次性删除超出部分
  if (msgList.value.length > props.limit) {
    const excess = msgList.value.length - props.limit;
    msgList.value.splice(0, excess);
  }

  // 自动滚动到底部 - 使用 nextTick 确保 DOM 更新后再滚动
  if (autoScroll.value) {
    nextTick(() => {
      scrollToBottom();
    });
  }
};

// 调度缓冲区刷新
const scheduleFlush = () => {
  if (rafId !== null) return;
  rafId = requestAnimationFrame(() => {
    flushBuffer();
    rafId = null;
  });
};

// 添加单条消息（兼容现有调用方式）
const push = (msg: EventSourceMessage | string) => {
  const parsed = parseMessage(msg);
  buffer.push(...parsed);
  scheduleFlush();
};

// 批量添加消息
const pushBatch = (msgs: (EventSourceMessage | string)[]) => {
  for (const msg of msgs) {
    const parsed = parseMessage(msg);
    buffer.push(...parsed);
  }
  scheduleFlush();
};

// 滚动到底部（优化版本）
const scrollToBottom = () => {
  // 如果已经有一个 scrollToBottom 在等待执行，不再重复调度
  if (scrollToBottomRafId !== null) return;

  scrollToBottomRafId = requestAnimationFrame(() => {
    scrollToBottomRafId = null;
    if (scrollContainerRef.value) {
      // 滚动到最底部
      const maxScrollTop = scrollContainerRef.value.scrollHeight - scrollContainerRef.value.clientHeight;
      scrollContainerRef.value.scrollTop = Math.max(0, maxScrollTop);
      // 更新 scrollTop 以触发虚拟滚动计算
      scrollTop.value = scrollContainerRef.value.scrollTop;
    }
  });
};

// 清空内容
const clear = (hideCursor = true) => {
  // 清空缓冲区
  buffer = [];
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  msgList.value = [];
  if (hideCursor) {
    showCursor.value = false;
  }
  // 重置自动滚动标志
  autoScroll.value = true;
};

// 清空内容并显示光标，等待消息的展示
const start = (c = true) => {
  if (c) {
    clear();
  }
  showCursor.value = true;
};

// 停止显示光标
const finish = () => {
  showCursor.value = false;
  // 确保缓冲区被刷新
  if (buffer.length > 0) {
    flushBuffer();
  }
};

// 更新容器高度
const updateContainerHeight = () => {
  if (scrollContainerRef.value) {
    containerHeight.value = scrollContainerRef.value.clientHeight;
  }
};

// 测量元素实际高度并更新
const measureHeights = () => {
  if (!itemRefs.value || itemRefs.value.length === 0) return;

  let hasNewMeasurement = false;

  for (const el of itemRefs.value) {
    if (!el) continue;
    const indexAttr = el.getAttribute("data-index");
    if (indexAttr === null) continue;

    const index = parseInt(indexAttr, 10);
    if (isNaN(index) || index < 0 || index >= msgList.value.length) continue;

    const height = el.getBoundingClientRect().height;
    const msg = msgList.value[index];

    // 如果高度变化超过 1px，更新高度
    if (msg && Math.abs((msg.height || ESTIMATED_HEIGHT) - height) > 1) {
      msg.height = height;
      msg.measured = true;
      hasNewMeasurement = true;
    }
  }

  // 测量光标高度
  if (cursorRef.value && showCursor.value) {
    const cursorHeight = cursorRef.value.getBoundingClientRect().height;
    const currentCursorHeight = (msgList.value as any).cursorHeight || ESTIMATED_HEIGHT;
    if (Math.abs(currentCursorHeight - cursorHeight) > 1) {
      (msgList.value as any).cursorHeight = cursorHeight;
      hasNewMeasurement = true;
    }
  }

  // 如果有新的高度测量，增加版本号触发重新计算
  if (hasNewMeasurement) {
    // 在更新高度之前，记录当前视口顶部对应的逻辑行索引
    // 用于在高度变化后锚定滚动位置，防止级联跳动
    const anchorIdx = findStartIndex(scrollTop.value);

    heightVersion.value++;

    if (autoScroll.value) {
      // 自动滚动模式：滚动到底部
      nextTick(() => {
        scrollToBottom();
      });
    } else if (scrollContainerRef.value) {
      // 手动滚动模式：锚定滚动位置，保持同一行在视口顶部
      // 使用更新后的 cumulativeHeights 计算新的 scrollTop
      const targetScrollTop = anchorIdx > 0 ? cumulativeHeights.value[anchorIdx - 1] || 0 : 0;
      scrollContainerRef.value.scrollTop = targetScrollTop;
      scrollTop.value = targetScrollTop;
    }
  }
};

// 使用 ResizeObserver 监听元素高度变化
const setupResizeObserver = () => {
  if (resizeObserver) return;

  resizeObserver = new ResizeObserver(entries => {
    for (const entry of entries) {
      const newWidth = entry.contentRect.width;
      // 容器宽度变化时，文本换行可能改变，需要清除所有已测量高度
      if (lastContainerWidth > 0 && Math.abs(newWidth - lastContainerWidth) > 1) {
        for (const msg of msgList.value) {
          if (msg.measured) {
            msg.height = undefined;
            msg.measured = false;
          }
        }
        // 清除光标高度缓存
        (msgList.value as any).cursorHeight = undefined;
        heightVersion.value++;
      }
      lastContainerWidth = newWidth;
    }
    // 更新容器高度（窗口大小变化后容器高度也可能变化）
    updateContainerHeight();
    // 同步 scrollTop（浏览器可能在 resize 后 clamp scrollTop）
    if (scrollContainerRef.value) {
      scrollTop.value = scrollContainerRef.value.scrollTop;
    }
    // 测量当前可见项
    measureHeights();
  });

  if (scrollContainerRef.value) {
    lastContainerWidth = scrollContainerRef.value.clientWidth;
    resizeObserver.observe(scrollContainerRef.value);
  }
};

// 清理 ResizeObserver
const cleanupResizeObserver = () => {
  if (resizeObserver) {
    resizeObserver.disconnect();
    resizeObserver = null;
  }
};

watch(
  () => props.height,
  newVal => {
    compHeight.value = newVal;
    // 高度变化后更新容器高度
    requestAnimationFrame(updateContainerHeight);
  }
);

// 监听可见项变化，测量高度
watch(visibleItems, () => {
  nextTick(() => {
    measureHeights();
  });
});

onMounted(() => {
  compHeight.value = props.height;
  updateContainerHeight();
  setupResizeObserver();
});

onUnmounted(() => {
  // 清理所有 RAF
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
  }
  if (scrollToBottomRafId !== null) {
    cancelAnimationFrame(scrollToBottomRafId);
  }
  cleanupResizeObserver();
});

defineExpose({
  clear,
  start,
  finish,
  push,
  pushBatch
});
</script>
<style lang="scss" scoped>
@keyframes cursor-blinks {
  0% {
    opacity: 1;
    display: block;
  }
  50% {
    opacity: 0;
    display: none;
  }
  100% {
    opacity: 1;
    display: block;
  }
}

.warn {
  color: #ff8c00;
}

.error {
  color: red;
}

.info {
  color: blue;
}

.debug {
  color: #808080;
}

.debug-none {
  color: #808080;
}

.trace {
  color: #a0a0a0;
}

.trace-none {
  color: #a0a0a0;
}

.msg-box {
  box-sizing: border-box;
  border: 1px solid gray;
  border-radius: 5px;
  padding: 5px;
  height: v-bind(logMsgHeight);
  overflow: auto;
}

.log-line {
  white-space: pre-wrap;
  word-break: break-all;
  min-height: 20px;
  line-height: 20px;
}

.cursor-line {
  height: 20px;
  margin-top: 20px;
}

.cursor {
  width: 0;
  overflow: visible;
  position: relative;
}

.line {
  position: absolute;
  width: 12px;
  height: 2px;
  background: black;
  left: 0;
  bottom: 0;
  animation: cursor-blinks 0.5s infinite steps(1, start);
}
</style>
