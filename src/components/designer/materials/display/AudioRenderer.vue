<template>
  <div
    class="audio-renderer"
    :style="[schema.style || {}, style, { display: isBlock ? 'block' : 'inline-block', position: 'relative' }]"
  >
    <template v-if="src">
      <audio
        ref="audioRef"
        :src="src"
        :autoplay="autoplay"
        :loop="loop"
        :preload="preload"
        @play="onPlay"
        @pause="onPause"
        @ended="onEnded"
        @timeupdate="onTimeUpdate"
        @volumechange="onAudioVolumeChange"
        @error="onError"
        @loadeddata="onLoadedData"
        @canplay="onCanPlay"
        @seeking="onSeeking"
        @seeked="onSeeked"
      />
      <div v-if="showControls" class="audio-controls">
        <button class="play-btn" @click="togglePlayAudio">
          {{ isPlaying ? "⏸" : "▶" }}
        </button>
        <span class="time">{{ formatTime(currentTime) }}</span>
        <div class="progress-bar" @click="seekTo">
          <div class="progress-fill" :style="{ width: progress + '%' }" />
        </div>
        <span class="time">{{ formatTime(duration) }}</span>
        <div class="volume-control">
          <span>🔊</span>
          <input type="range" min="0" max="1" step="0.01" :value="volume" @input="onVolumeChange" class="volume-slider" />
        </div>
      </div>
      <div v-if="mode === 'design'" class="design-overlay" />
    </template>
    <div v-else-if="mode === 'design'" class="placeholder">请配置音频地址</div>
  </div>
</template>

<script setup lang="ts">
// AudioRenderer - play/pause event handlers
import { computed, onMounted, ref, watch } from "vue";
import type { ComponentSchema } from "../../types";

const props = defineProps<{
  schema: ComponentSchema;
  mode?: "design" | "preview" | "render";
  modelValue?: any;
  eventHandlers?: Record<string, (...args: any[]) => void>;
  style?: Record<string, any>;
}>();

defineEmits(["update:modelValue"]);

const audioRef = ref<HTMLAudioElement | null>(null);
const isPlaying = ref(false);
const currentTime = ref(0);
const duration = ref(0);
const volume = ref(props.schema.props?.volume ?? 0.5);

const showControls = computed(() => props.schema.props?.showControls !== false);
const isBlock = computed(() => props.schema.props?.blockDisplay !== false);
const src = computed(() => props.modelValue || props.schema.props?.src || "");
const autoplay = computed(() => props.schema.props?.autoplay ?? false);
const loop = computed(() => props.schema.props?.loop ?? false);
const preload = computed(() => props.schema.props?.preload ?? "metadata");

watch(
  () => props.schema.props?.volume,
  val => {
    if (val !== undefined && val !== null) {
      volume.value = val;
      if (audioRef.value) audioRef.value.volume = val;
    }
  }
);

onMounted(() => {
  if (audioRef.value) {
    audioRef.value.volume = volume.value;
    duration.value = audioRef.value.duration || 0;
  }
});

const progress = computed(() => (duration.value > 0 ? (currentTime.value / duration.value) * 100 : 0));

function togglePlayAudio() {
  if (!audioRef.value) return;
  if (isPlaying.value) {
    audioRef.value.pause();
  } else {
    audioRef.value.play().catch(err => console.warn("[AudioPlayer] play failed:", err));
  }
}

function play() {
  return audioRef.value?.play();
}

function pause() {
  audioRef.value?.pause();
}

function onPlay() {
  isPlaying.value = true;
  props.eventHandlers?.["play"]?.();
}

function onPause() {
  isPlaying.value = false;
  props.eventHandlers?.["pause"]?.();
}

function stop() {
  if (audioRef.value) {
    audioRef.value.pause();
    audioRef.value.currentTime = 0;
  }
}

function onEnded() {
  props.eventHandlers?.["ended"]?.();
}

function onTimeUpdate() {
  currentTime.value = audioRef.value?.currentTime || 0;
  props.eventHandlers?.["timeupdate"]?.(currentTime.value);
}

function onAudioVolumeChange() {
  props.eventHandlers?.["volumechange"]?.(audioRef.value?.volume);
}

function onError() {
  props.eventHandlers?.["error"]?.(audioRef.value?.error);
}

function onLoadedData() {
  props.eventHandlers?.["loadeddata"]?.();
}

function onCanPlay() {
  props.eventHandlers?.["canplay"]?.();
}

function onSeeking() {
  props.eventHandlers?.["seeking"]?.(audioRef.value?.currentTime);
}

function onSeeked() {
  props.eventHandlers?.["seeked"]?.(audioRef.value?.currentTime);
}

function seekTo(e: MouseEvent) {
  const target = e.currentTarget as HTMLElement;
  const rect = target.getBoundingClientRect();
  const percent = (e.clientX - rect.left) / rect.width;
  if (audioRef.value) audioRef.value.currentTime = percent * duration.value;
}

function onVolumeChange(e: Event) {
  const val = (e.target as HTMLInputElement).value;
  volume.value = parseFloat(val);
  if (audioRef.value) audioRef.value.volume = parseFloat(val);
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

defineExpose({ play, pause, stop });
</script>

<style scoped>
.audio-renderer {
  min-height: 24px;
  width: 100%;
}

.audio-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: #f5f7fa;
  border-radius: 4px;
  border: 1px solid #dcdfe6;
}

.play-btn {
  background: none;
  border: none;
  cursor: pointer;
  font-size: 16px;
  padding: 2px 6px;
}

.time {
  font-size: 12px;
  color: #606266;
  white-space: nowrap;
  min-width: 36px;
}

.progress-bar {
  flex: 1;
  height: 4px;
  background: #dcdfe6;
  border-radius: 2px;
  cursor: pointer;
  position: relative;
}

.progress-fill {
  height: 100%;
  background: #409eff;
  border-radius: 2px;
  transition: width 0.1s;
}

.volume-control {
  display: flex;
  align-items: center;
  gap: 4px;
}

.volume-slider {
  width: 60px;
  height: 4px;
  cursor: pointer;
}

.placeholder {
  color: #c0c4cc;
  font-style: italic;
  font-size: 14px;
}

.design-overlay {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 10;
  background: transparent;
}
</style>
