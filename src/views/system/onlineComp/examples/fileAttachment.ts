import type { OnlineCompExample } from "./types";

const PC_SOURCE = `<template>
  <div class="attachment" :class="{ 'is-locked': locked }">
    <el-alert
      v-if="!uploadContext"
      type="warning"
      :closable="false"
      show-icon
      title="未获取到上传上下文，请在业务表单或动态页面内使用"
    />
    <ul v-if="files.length" class="attachment__list">
      <li v-for="file in files" :key="file.id" class="attachment__item">
        <span class="attachment__name">{{ file.fileName }}</span>
        <span class="attachment__size">{{ formatSize(file.size) }}</span>
        <el-button v-if="!locked" link type="danger" size="small" @click="removeById(file.id)">移除</el-button>
      </li>
    </ul>
    <span v-else class="attachment__empty">暂无附件</span>
    <el-upload
      v-if="!locked"
      action="#"
      :show-file-list="false"
      :http-request="onHttpRequest"
      :accept="accept"
      :disabled="uploading || files.length >= limit"
    >
      <el-button size="small" :loading="uploading" :disabled="files.length >= limit">上传附件</el-button>
    </el-upload>
    <div class="attachment__tip">最多 {{ limit }} 个；本会话新上传的附件移除后立即清理</div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { onlineComponentSdk as sdk } from "@open-loom.com/sdk";

interface UploadContext {
  type: "FLOW" | "BIZ_DATA" | "BIZ_DATA_DRAFT" | "PAGE";
  id: string;
  modelId?: string;
  readonly?: boolean;
}

interface FileRegistry {
  register(ids: Iterable<string>): void;
  registerSessionUpload(id: string): void;
  unregisterSessionUpload(id: string): void;
  isSessionUpload(id: string): boolean;
}

interface OnlineHost {
  uploadContext?: UploadContext | null;
  fileRegistry?: FileRegistry | null;
  formDisabled?: boolean;
}

interface FileRow {
  id: string;
  fileName: string;
  size?: number | string;
}

const props = withDefaults(
  defineProps<{
    modelValue?: string[];
    limit?: number;
    accept?: string;
    disabled?: boolean;
    readonly?: boolean;
    __host?: OnlineHost;
  }>(),
  {
    modelValue: () => [],
    limit: 5,
    accept: "*",
    disabled: false,
    readonly: false,
    __host: () => ({})
  }
);

const emit = defineEmits<{
  "update:modelValue": [value: string[]];
  change: [value: string[]];
}>();

const files = ref<FileRow[]>([]);
const uploading = ref(false);

const uploadContext = computed<UploadContext | null>(() => props.__host?.uploadContext ?? null);
const registry = computed<FileRegistry | null>(() => props.__host?.fileRegistry ?? null);
const locked = computed(
  () =>
    props.disabled ||
    props.readonly ||
    props.__host?.formDisabled === true ||
    uploadContext.value?.readonly === true
);

async function refresh(ids: string[]) {
  files.value = ids.length ? await sdk.file.info(ids, { context: uploadContext.value }) : [];
}

watch(
  () => props.modelValue,
  ids => {
    void refresh(ids ?? []);
  },
  { immediate: true, deep: true }
);

function commit(ids: string[]) {
  emit("update:modelValue", ids);
  emit("change", ids);
}

async function uploadOne(file: File): Promise<string> {
  const id = await sdk.file.upload(file, { context: uploadContext.value });
  sdk.file.registerSessionUpload(id, registry.value);
  const ids = [...(props.modelValue ?? []), id];
  commit(ids);
  await refresh(ids);
  return id;
}

async function onHttpRequest(options: any) {
  if (files.value.length >= props.limit) return;
  uploading.value = true;
  try {
    await uploadOne(options.file as File);
    options.onSuccess?.({});
  } catch (error) {
    options.onError?.(error);
  } finally {
    uploading.value = false;
  }
}

async function removeById(id: string) {
  if (locked.value) return;
  if (sdk.file.isSessionUpload(id, registry.value)) {
    await sdk.file.remove(id, { context: uploadContext.value });
    sdk.file.unregisterSessionUpload(id, registry.value);
  }
  const ids = (props.modelValue ?? []).filter(item => item !== id);
  commit(ids);
  await refresh(ids);
}

function formatSize(size?: number | string): string {
  const bytes = typeof size === "string" ? Number(size) : size;
  if (!bytes || Number.isNaN(bytes)) return "";
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / 1024 / 1024).toFixed(1) + " MB";
}
<\/script>

<style scoped>
.attachment {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}
.attachment.is-locked {
  opacity: 0.8;
}
.attachment__list {
  margin: 0;
  padding: 0;
  list-style: none;
  border: 1px solid #ebeef5;
  border-radius: 4px;
}
.attachment__item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border-bottom: 1px solid #f2f3f5;
  font-size: 13px;
}
.attachment__item:last-child {
  border-bottom: none;
}
.attachment__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #303133;
}
.attachment__size {
  color: #909399;
}
.attachment__empty {
  font-size: 13px;
  color: #909399;
}
.attachment__tip {
  font-size: 12px;
  color: #909399;
}
</style>
`;

const MOBILE_SOURCE = `<template>
  <div class="attachment">
    <van-notice-bar
      v-if="!uploadContext"
      left-icon="info-o"
      text="未获取到上传上下文，请在业务表单或动态页面内使用"
    />
    <div v-for="file in files" :key="file.id" class="attachment__item">
      <div class="attachment__meta">
        <span class="attachment__name">{{ file.fileName }}</span>
        <span class="attachment__size">{{ formatSize(file.size) }}</span>
      </div>
      <van-icon v-if="!locked" name="cross" size="16" @click="removeById(file.id)" />
    </div>
    <van-empty v-if="!files.length" description="暂无附件" image-size="60" />
    <van-uploader
      v-if="!locked"
      v-model="uploaderList"
      :after-read="onAfterRead"
      :max-count="limit"
      :accept="accept"
      :disabled="uploading || files.length >= limit"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { onlineComponentSdk as sdk } from "@open-loom.com/sdk";

interface UploadContext {
  type: "FLOW" | "BIZ_DATA" | "BIZ_DATA_DRAFT" | "PAGE";
  id: string;
  modelId?: string;
  readonly?: boolean;
}

interface FileRegistry {
  register(ids: Iterable<string>): void;
  registerSessionUpload(id: string): void;
  unregisterSessionUpload(id: string): void;
  isSessionUpload(id: string): boolean;
}

interface OnlineHost {
  uploadContext?: UploadContext | null;
  fileRegistry?: FileRegistry | null;
  formDisabled?: boolean;
}

interface FileRow {
  id: string;
  fileName: string;
  size?: number | string;
}

const props = withDefaults(
  defineProps<{
    modelValue?: string[];
    limit?: number;
    accept?: string;
    disabled?: boolean;
    readonly?: boolean;
    __host?: OnlineHost;
  }>(),
  {
    modelValue: () => [],
    limit: 5,
    accept: "*",
    disabled: false,
    readonly: false,
    __host: () => ({})
  }
);

const emit = defineEmits<{
  "update:modelValue": [value: string[]];
  change: [value: string[]];
}>();

const files = ref<FileRow[]>([]);
const uploaderList = ref<any[]>([]);
const uploading = ref(false);

const uploadContext = computed<UploadContext | null>(() => props.__host?.uploadContext ?? null);
const registry = computed<FileRegistry | null>(() => props.__host?.fileRegistry ?? null);
const locked = computed(
  () =>
    props.disabled ||
    props.readonly ||
    props.__host?.formDisabled === true ||
    uploadContext.value?.readonly === true
);

async function refresh(ids: string[]) {
  files.value = ids.length ? await sdk.file.info(ids, { context: uploadContext.value }) : [];
}

watch(
  () => props.modelValue,
  ids => {
    void refresh(ids ?? []);
  },
  { immediate: true, deep: true }
);

function commit(ids: string[]) {
  emit("update:modelValue", ids);
  emit("change", ids);
}

async function onAfterRead(item: any) {
  const target = Array.isArray(item) ? item[0] : item;
  const file = target?.file;
  if (!(file instanceof File)) return;
  uploading.value = true;
  try {
    const id = await sdk.file.upload(file, { context: uploadContext.value });
    sdk.file.registerSessionUpload(id, registry.value);
    const ids = [...(props.modelValue ?? []), id];
    commit(ids);
    await refresh(ids);
  } finally {
    uploaderList.value = [];
    uploading.value = false;
  }
}

async function removeById(id: string) {
  if (locked.value) return;
  if (sdk.file.isSessionUpload(id, registry.value)) {
    await sdk.file.remove(id, { context: uploadContext.value });
    sdk.file.unregisterSessionUpload(id, registry.value);
  }
  const ids = (props.modelValue ?? []).filter(item => item !== id);
  commit(ids);
  await refresh(ids);
}

function formatSize(size?: number | string): string {
  const bytes = typeof size === "string" ? Number(size) : size;
  if (!bytes || Number.isNaN(bytes)) return "";
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / 1024 / 1024).toFixed(1) + " MB";
}
<\/script>

<style scoped>
.attachment {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
}
.attachment__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid #ebedf0;
  border-radius: 8px;
  background: #fff;
}
.attachment__meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.attachment__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
  color: #323233;
}
.attachment__size {
  font-size: 12px;
  color: #969799;
}
</style>
`;

const META = JSON.stringify(
  {
    isContainer: false,
    respondsTo: ["disabled", "readonly"],
    slots: [],
    defaultSchema: { input: true, props: { limit: 5, accept: "*" } },
    propConfigs: [
      { name: "limit", label: "最大附件数", type: "number", defaultValue: 5 },
      { name: "accept", label: "允许的文件类型", type: "input", defaultValue: "*", tips: "与 input accept 同口径，如 .pdf,.png" }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "附件变化",
        description: "附件 ID 列表变化时触发",
        params: [{ name: "value", type: "array", description: "当前附件 ID 列表" }]
      }
    ],
    methods: []
  },
  null,
  2
);

const example: OnlineCompExample = {
  key: "file-attachment",
  name: "附件上传与回显",
  code: "file-attachment",
  description:
    "附件字段：sdk.file 上传/反查文件名/删除，配合表单级附件登记（本会话新上传的移除即清理），双端实现。",
  meta: META,
  sourcePc: PC_SOURCE,
  sourceMobile: MOBILE_SOURCE
};

export default example;
