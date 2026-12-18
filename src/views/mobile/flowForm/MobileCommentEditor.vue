<template>
  <div class="m-comment-editor" :class="{ 'is-disabled': disabled }">
    <van-field
      v-model="text"
      class="m-comment-editor__field"
      type="textarea"
      :autosize="{ minHeight: 90, maxHeight: 200 }"
      :placeholder="placeholder"
      :disabled="disabled"
    />
    <div v-if="images.length || canUpload" class="m-comment-editor__images">
      <div v-for="(url, index) in images" :key="url" class="m-image">
        <van-image :src="url" fit="cover" width="72" height="72" radius="6" @click="preview(index)" />
        <van-icon v-if="!disabled" name="clear" class="m-image__remove" @click.stop="removeImage(index)" />
      </div>
      <van-uploader
        v-if="canUpload && images.length < MAX_IMAGES"
        :after-read="onAfterRead"
        :max-count="1"
        :preview-image="false"
        accept="image/*"
        @oversize="onOversize"
      >
        <div class="m-image m-image--add">
          <van-icon name="plus" />
        </div>
      </van-uploader>
    </div>
    <div v-if="!canUpload" class="m-comment-editor__tip">当前环境不支持图片上传</div>
    <div v-else-if="uploading" class="m-comment-editor__tip">图片上传中…</div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { showImagePreview, showToast } from "vant";
import http from "@/api/index";
import { buildFlowCommentHtml } from "@/utils/flowComment";
import { Message } from "@/utils/message";
import { buildFileContextHeaders } from "@/utils/fileContext";
import { useUploadContextRef } from "@/components/designer/hooks/useUploadContext";

defineOptions({ name: "MobileCommentEditor" });

const props = withDefaults(
  defineProps<{
    /** 处理意见 HTML（v-model，与 PC 富文本同构） */
    modelValue?: string;
    /** 占位提示 */
    placeholder?: string;
    /** 是否禁用 */
    disabled?: boolean;
  }>(),
  {
    modelValue: "",
    placeholder: "请输入处理意见",
    disabled: false
  }
);

const emit = defineEmits<{
  "update:modelValue": [value: string];
}>();

/** 最多上传图片数 */
const MAX_IMAGES = 9;

const text = ref("");
const images = ref<string[]>([]);
const uploading = ref(0);
const uploadContext = useUploadContextRef();
/** 复位令牌：清空/外部置空后自增，在途上传返回时据此丢弃结果，避免图片被回填 */
let resetToken = 0;

/** 有上传上下文才允许选图（无上下文时图片地址落库后无法鉴权） */
const canUpload = computed(() => !props.disabled && !!uploadContext.value);

/** 文本 + 图片拼装的处理意见 HTML（与 PC 富文本输入同构） */
const html = computed(() => buildFlowCommentHtml(text.value, images.value));

watch(html, value => emit("update:modelValue", value));

// 外部清空（提交成功后）时同步复位本地输入
watch(
  () => props.modelValue,
  value => {
    if (value) return;
    resetToken++;
    text.value = "";
    images.value = [];
  }
);

async function uploadOne(file: File): Promise<string | null> {
  const ctx = uploadContext.value;
  const headers = buildFileContextHeaders(ctx);
  if (!ctx || !headers) {
    Message.warning("当前环境不支持图片上传");
    return null;
  }
  const formData = new FormData();
  formData.append("file", file);
  const { data: fileId } = await http.post<string>("/common/upload", formData, { ...headers });
  if (!fileId) return null;
  // 相对路径落库（与 PC 富文本一致）：鉴权由查询参数里的上传上下文承担
  let url = `/api/common/file?id=${fileId}&attachment=false&contextType=${ctx.type}&contextId=${ctx.id}`;
  if (ctx.modelId) url += `&contextModelId=${ctx.modelId}`;
  return url;
}

/** 选图后上传：失败由全局拦截提示，成功仅追加访问地址；期间被清空则不回填 */
async function onAfterRead(item: any) {
  const list = Array.isArray(item) ? item : [item];
  const token = resetToken;
  uploading.value += list.length;
  try {
    for (const single of list) {
      try {
        const url = await uploadOne(single?.file);
        if (url && token === resetToken) images.value.push(url);
      } catch {
        // 单张失败不影响其余图片
      }
    }
  } finally {
    uploading.value = Math.max(0, uploading.value - list.length);
  }
}

function onOversize() {
  showToast("图片大小超出限制");
}

function removeImage(index: number) {
  images.value.splice(index, 1);
}

function preview(index: number) {
  showImagePreview({ images: images.value, startPosition: index });
}

/**
 * 清空输入（调用方在切换任务等场景使用）。
 */
function reset() {
  resetToken++;
  text.value = "";
  images.value = [];
}

defineExpose({ reset });
</script>

<style scoped lang="scss">
.m-comment-editor {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px 12px calc(12px + env(safe-area-inset-bottom));
  background: var(--van-background-2, #fff);

  &__field {
    padding: 8px 10px;
    background: var(--van-background, #f7f8fa);
    border-radius: 8px;
  }

  &__images {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  &__tip {
    font-size: 12px;
    color: var(--van-text-color-3, #c8c9cc);
  }
}

.m-image {
  position: relative;
  width: 72px;
  height: 72px;
  overflow: hidden;
  border-radius: 6px;

  &__remove {
    position: absolute;
    top: 2px;
    right: 2px;
    padding: 2px;
    font-size: 16px;
    color: #fff;
    background: rgba(0, 0, 0, 0.45);
    border-radius: 50%;
  }

  &--add {
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 24px;
    color: var(--van-text-color-3, #c8c9cc);
    background: var(--van-background, #f7f8fa);
    border: 1px dashed var(--van-border-color, #ebedf0);
  }
}
</style>
