<template>
  <div ref="containerRef" class="openloom-video-player" :style="rootStyle" />
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import Player from "xgplayer";
import HlsPlugin from "xgplayer-hls";
import FlvPlugin from "xgplayer-flv";
import Mp4Plugin from "xgplayer-mp4";
import "xgplayer/dist/index.min.css";

defineOptions({ name: "VideoPlayer" });

const props = withDefaults(
  defineProps<{
    /** 视频地址，按扩展名自动识别 hls/flv/mp4 */
    src: string;
    /** 手动指定类型；auto 时按地址后缀识别 */
    videoType?: "auto" | "hls" | "flv" | "mp4";
    poster?: string;
    autoplay?: boolean;
    loop?: boolean;
    muted?: boolean;
    controls?: boolean;
    fluid?: boolean;
    volume?: number;
    /** 倍速候选，逗号分隔字符串或数组 */
    playbackRate?: number[] | string;
    defaultPlaybackRate?: number;
    /** 是否显示下载按钮 */
    downloadable?: boolean;
    lang?: string;
    /** flv 直播流标记 */
    isLive?: boolean;
    playsinline?: boolean;
    keyShortcut?: string;
    width?: string | number;
    height?: string | number;
  }>(),
  {
    videoType: "auto",
    autoplay: false,
    loop: false,
    muted: false,
    controls: true,
    fluid: false,
    volume: 0.6,
    downloadable: true,
    lang: "zh-cn",
    isLive: true,
    playsinline: true,
    keyShortcut: "on"
  }
);

const emit = defineEmits<{
  play: [];
  pause: [];
  ended: [];
  timeupdate: [];
  error: [];
  loadeddata: [];
  canplay: [];
  seeking: [];
  seeked: [];
  volumechange: [];
  fullscreenchange: [];
}>();

const containerRef = ref<HTMLElement | null>(null);
let player: Player | null = null;
let playerSeq = 0;

const rootStyle = computed(() => ({ width: "100%", height: "100%" }));

/** 根据 URL 扩展名或手动配置判断视频类型 */
function detectVideoType(url: string, manualType?: "auto" | "hls" | "flv" | "mp4"): "hls" | "flv" | "mp4" | "auto" {
  if (manualType && manualType !== "auto") return manualType;
  if (!url) return "auto";
  const cleanUrl = url.split("?")[0].split("#")[0].toLowerCase();
  if (cleanUrl.endsWith(".m3u8")) return "hls";
  if (cleanUrl.endsWith(".flv")) return "flv";
  if (cleanUrl.endsWith(".mp4")) return "mp4";
  return "auto";
}

function parsePlaybackRate(val: number[] | string | undefined): number[] | undefined {
  if (!val) return undefined;
  if (Array.isArray(val)) return val;
  const arr = val
    .split(",")
    .map(s => parseFloat(s.trim()))
    .filter(n => !isNaN(n));
  return arr.length > 0 ? arr : undefined;
}

function toSize(val: string | number | undefined): number | undefined {
  if (val === undefined) return undefined;
  if (typeof val === "number") return val;
  const parsed = parseInt(val);
  return isNaN(parsed) ? undefined : parsed;
}

function bindEvents() {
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
    requestFullscreen: "fullscreenchange",
    exitFullscreen: "fullscreenchange"
  };
  for (const [xgEvent, emitEvent] of Object.entries(eventMap)) {
    player.on(xgEvent, (...args: any[]) => (emit as any)(emitEvent, ...args));
  }
}

function destroyPlayer() {
  if (player) {
    player.destroy();
    player = null;
  }
}

function createPlayer() {
  destroyPlayer();
  if (!containerRef.value || !props.src) return;
  const videoType = detectVideoType(props.src, props.videoType);
  const plugins: any[] = [];
  if (videoType === "hls") plugins.push(HlsPlugin);
  else if (videoType === "flv") plugins.push(FlvPlugin);
  else if (videoType === "mp4") plugins.push(Mp4Plugin);

  const config: any = {
    id: `openloom-video-${++playerSeq}`,
    el: containerRef.value,
    url: props.src,
    autoplay: props.autoplay,
    loop: props.loop,
    muted: props.muted,
    poster: props.poster || undefined,
    controls: props.controls,
    fluid: props.fluid,
    volume: props.volume,
    playbackRate: parsePlaybackRate(props.playbackRate),
    defaultPlaybackRate: props.defaultPlaybackRate,
    download: props.downloadable,
    lang: props.lang,
    playsinline: props.playsinline,
    keyShortcut: props.keyShortcut,
    plugins
  };
  if (videoType === "flv") config.isLive = props.isLive;
  if (props.width !== undefined && props.width !== "100%") config.width = toSize(props.width);
  if (props.height !== undefined && props.height !== "auto") config.height = toSize(props.height);

  player = new Player(config);
  bindEvents();
}

defineExpose({
  play: () => player?.play(),
  pause: () => player?.pause(),
  stop: () => {
    if (!player) return;
    player.pause();
    player.currentTime = 0;
  },
  reload: () => player?.reload(),
  replay: () => {
    if (!player) return;
    player.currentTime = 0;
    player.play();
  },
  destroy: destroyPlayer,
  getDuration: () => player?.duration ?? 0,
  getCurrentTime: () => player?.currentTime ?? 0,
  setCurrentTime: (time: number) => {
    if (player) player.currentTime = time;
  },
  getVolume: () => player?.volume ?? 0,
  setVolume: (volume: number) => {
    if (player) player.volume = volume;
  },
  isPaused: () => (player ? Boolean(player.paused) : true)
});

onMounted(createPlayer);
onBeforeUnmount(destroyPlayer);

watch(
  () => props.src,
  val => {
    if (!val) {
      destroyPlayer();
      return;
    }
    if (player && detectVideoType(val, props.videoType) === detectVideoType(String(player.config?.url ?? ""), props.videoType)) {
      player.src = val;
      return;
    }
    createPlayer();
  }
);

watch(() => props.videoType, createPlayer);

watch(
  () => [props.loop, props.muted],
  () => {
    if (!player) return;
    player.loop = props.loop;
    player.muted = props.muted;
  }
);
</script>

<style scoped>
.openloom-video-player {
  min-height: 24px;
  background: #000;
}

.openloom-video-player :deep(.xgplayer) {
  width: 100%;
  height: 100%;
}
</style>
