<template>
  <div class="video-renderer" :style="[schema.style || {}, style, { display: isBlock ? 'block' : 'inline-block' }]">
    <div v-if="mode === 'design'" class="design-placeholder">
      <el-icon :size="32"><VideoCamera /></el-icon>
      <span>{{ src || "请配置视频地址" }}</span>
    </div>
    <div v-else ref="playerContainer" class="video-player-container" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, onMounted, onBeforeUnmount } from "vue";
import { VideoCamera } from "@element-plus/icons-vue";
import Player from "xgplayer";
import HlsPlugin from "xgplayer-hls";
import FlvPlugin from "xgplayer-flv";
import Mp4Plugin from "xgplayer-mp4";
import "xgplayer/dist/index.min.css";
import type { ComponentSchema } from "../../types";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

defineEmits(["update:modelValue"]);

const playerContainer = ref<HTMLElement | null>(null);
let player: Player | null = null;

const src = computed(() => props.modelValue || props.schema.props?.src || "");
const isBlock = computed(() => props.schema.props?.blockDisplay !== false);

/**
 * 根据 URL 扩展名或用户配置的 videoType 判断视频类型
 * 返回值: "hls" | "flv" | "mp4" | "auto"
 */
function detectVideoType(url: string, manualType?: string): "hls" | "flv" | "mp4" | "auto" {
  if (manualType && manualType !== "auto") {
    return manualType as "hls" | "flv" | "mp4";
  }
  if (!url) return "auto";
  const cleanUrl = url.split("?")[0].split("#")[0].toLowerCase();
  if (cleanUrl.endsWith(".m3u8")) return "hls";
  if (cleanUrl.endsWith(".flv")) return "flv";
  if (cleanUrl.endsWith(".mp4")) return "mp4";
  return "auto";
}

function parsePlaybackRate(val: any): number[] | undefined {
  if (!val) return undefined;
  if (Array.isArray(val)) return val;
  if (typeof val === "string") {
    const arr = val
      .split(",")
      .map(s => parseFloat(s.trim()))
      .filter(n => !isNaN(n));
    return arr.length > 0 ? arr : undefined;
  }
  return undefined;
}

function initPlayer() {
  if (player) {
    player.destroy();
    player = null;
  }
  if (!playerContainer.value) return;
  const p = props.schema.props || {};
  const videoType = detectVideoType(src.value, p.videoType);

  // 根据视频类型选择插件
  const plugins: any[] = [];
  if (videoType === "hls") {
    plugins.push(HlsPlugin);
  } else if (videoType === "flv") {
    plugins.push(FlvPlugin);
  } else if (videoType === "mp4") {
    plugins.push(Mp4Plugin);
  }

  const playerConfig: any = {
    id: `xgplayer-${Date.now()}`,
    el: playerContainer.value,
    url: src.value,
    autoplay: p.autoplay ?? false,
    loop: p.loop ?? false,
    muted: p.muted ?? false,
    poster: p.poster || undefined,
    controls: p.controls !== false,
    fluid: p.fluid ?? false,
    volume: p.volume ?? 0.6,
    playbackRate: parsePlaybackRate(p.playbackRate),
    defaultPlaybackRate: p.defaultPlaybackRate ?? undefined,
    download: p.downloadable !== false,
    lang: p.lang || "zh-cn",
    videoInit: p.videoInit ?? false,
    playsinline: p.playsinline ?? true,
    keyShortcut: p.keyShortcut || "on",
    plugins
  };

  // FLV 直播流需要设置 isLive
  if (videoType === "flv" && p.isLive !== false) {
    playerConfig.isLive = p.isLive ?? true;
  }

  // 仅在设置了非默认值时传递 width/height
  if (p.width && p.width !== "100%") playerConfig.width = parseInt(p.width) || undefined;
  if (p.height && p.height !== "auto") playerConfig.height = parseInt(p.height) || undefined;

  player = new Player(playerConfig);
  bindPlayerEvents();
}

function bindPlayerEvents() {
  if (!player) return;
  const eventMap: Record<string, string> = {
    play: "play",
    pause: "pause",
    ended: "ended",
    timeupdate: "timeupdate",
    error: "error",
    loadeddata: "loadeddata",
    canplay: "canplay",
    seeking: "seeking",
    seeked: "seeked",
    volumechange: "volumechange",
    requestFullscreen: "fullscreenChange",
    exitFullscreen: "fullscreenChange"
  };
  for (const [xgEvent, handlerName] of Object.entries(eventMap)) {
    player.on(xgEvent, (...args: any[]) => {
      const handlers = props.eventHandlers;
      if (handlers?.[handlerName]) {
        handlers[handlerName](...args);
      }
    });
  }
}

function playVideo() {
  player?.play();
}
function pause() {
  player?.pause();
}
function stop() {
  if (player) {
    player.pause();
    player.currentTime = 0;
  }
}
function reload() {
  player?.reload();
}
function replay() {
  if (player) {
    player.currentTime = 0;
    player.play();
  }
}
function destroy() {
  if (player) {
    player.destroy();
    player = null;
  }
}
function getDuration(): number {
  return player?.duration || 0;
}
function getCurrentTime(): number {
  return player?.currentTime || 0;
}
function setCurrentTime(time: number) {
  if (player) player.currentTime = time;
}
function getVolume(): number {
  return player?.volume || 0;
}
function setVolume(vol: number) {
  if (player) player.volume = vol;
}
function isPaused(): boolean {
  if (!player) return true;
  return Boolean(player.paused);
}
function seekTo(time: number) {
  if (player) player.currentTime = time;
}

defineExpose({
  play: playVideo,
  pause,
  stop,
  reload,
  replay,
  destroy,
  getDuration,
  getCurrentTime,
  setCurrentTime,
  getVolume,
  setVolume,
  isPaused,
  seekTo
});

onMounted(() => {
  if (props.mode !== "design" && src.value) {
    initPlayer();
  }
});

onBeforeUnmount(() => {
  if (player) {
    player.destroy();
    player = null;
  }
});

// 监听 src 变化：如果视频类型改变则重建播放器，否则直接切换 src
watch(src, newVal => {
  if (!newVal) return;
  const p = props.schema.props || {};
  const newType = detectVideoType(newVal, p.videoType);
  const oldType = player ? detectVideoType(String(player.config?.url || ""), p.videoType) : "auto";

  if (player && newType === oldType) {
    // 类型未变，直接切换 src
    player.src = newVal;
  } else if (props.mode !== "design") {
    // 类型变了或还没有播放器，需要重建
    setTimeout(() => initPlayer(), 0);
  }
});

// 监听 videoType 手动配置变化，需要重建播放器
watch(
  () => props.schema.props?.videoType,
  () => {
    if (props.mode !== "design" && src.value) {
      setTimeout(() => initPlayer(), 0);
    }
  }
);

watch(
  () => [props.schema.props?.controls, props.schema.props?.loop, props.schema.props?.muted],
  () => {
    if (player) {
      player.loop = props.schema.props?.loop ?? false;
      player.muted = props.schema.props?.muted ?? false;
    }
  },
  { deep: true }
);
</script>

<style scoped>
.video-renderer {
  min-height: 24px;
}

.video-player-container {
  width: 100%;
  height: 100%;
}

.design-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  height: 100%;
  min-height: 120px;
  color: #909399;
  background: rgba(0, 0, 0, 0.02);
  border: 1px dashed #dcdfe6;
  border-radius: 4px;
  font-size: 14px;
}
</style>
