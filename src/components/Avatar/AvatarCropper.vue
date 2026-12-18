<template>
  <el-dialog v-model="cropperVisible" append-to-body destroy-on-close title="裁切头像" width="700px">
    <div class="cropper-container">
      <div class="cropper-area">
        <VueCropper
          ref="cropperRef"
          :autoCrop="true"
          :autoCropHeight="200"
          :autoCropWidth="200"
          :canMoveBox="true"
          :canScale="true"
          :centerBox="false"
          :fixed="true"
          :fixedNumber="[1, 1]"
          :img="cropperImg"
          :outputSize="1"
          outputType="png"
          @real-time="onRealTime"
        />
      </div>
      <div class="preview-area">
        <div class="preview-title">预览</div>
        <div class="preview-img-wrapper">
          <img v-if="previewUrl" :src="previewUrl" class="preview-img" alt="" />
        </div>
      </div>
    </div>
    <template #footer>
      <el-button @click="cropperVisible = false">取 消</el-button>
      <el-button :loading="cropperLoading" type="primary" @click="onCropConfirm">确 认</el-button>
    </template>
  </el-dialog>
</template>

<script lang="ts" setup>
import { ref } from "vue";
import { VueCropper } from "vue-cropper";
import "vue-cropper/dist/index.css";
import { ElMessage } from "element-plus";
import { userApi } from "@/api/modules/platform/user";

const cropperVisible = ref(false);
const cropperImg = ref("");
const cropperRef = ref();
const cropperLoading = ref(false);
const previewUrl = ref("");
let uploadOnly = false;
const emits = defineEmits<{
  (e: "confirm", avatarId: string): void;
}>();

const open = (file: File, justUpload: boolean = false) => {
  uploadOnly = justUpload;
  const reader = new FileReader();
  reader.onload = ev => {
    cropperImg.value = ev.target?.result as string;
    cropperVisible.value = true;
  };
  reader.readAsDataURL(file);
};

const onRealTime = () => {
  cropperRef.value?.getCropData((data: string) => {
    previewUrl.value = data;
  });
};

const onCropConfirm = () => {
  cropperLoading.value = true;
  try {
    cropperRef.value.getCropBlob((blob: Blob) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = async () => {
        try {
          const scale = Math.min(80 / img.width, 80 / img.height, 1);
          const w = Math.round(img.width * scale);
          const h = Math.round(img.height * scale);
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d")!;
          ctx.drawImage(img, 0, 0, w, h);
          URL.revokeObjectURL(url);
          canvas.toBlob(async resizedBlob => {
            try {
              const file = new File([resizedBlob!], "avatar.png", { type: "image/png" });
              if (uploadOnly) {
                const { data } = await userApi().uploadAvatar(file);
                emits("confirm", data);
                ElMessage.success("头像上传成功");
              } else {
                await userApi().updateAvatar(file);
                emits("confirm", "");
                ElMessage.success("头像更新成功");
              }
              cropperVisible.value = false;
            } catch {
              /* empty */
            } finally {
              cropperLoading.value = false;
            }
          }, "image/png");
        } catch {
          cropperLoading.value = false;
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        cropperLoading.value = false;
      };
      img.src = url;
    });
  } catch {
    cropperLoading.value = false;
  }
};

defineExpose({ open });
</script>

<style lang="scss" scoped>
.cropper-container {
  display: flex;
  gap: 20px;
}

.cropper-area {
  flex: 1;
  height: 400px;
}

.preview-area {
  width: 120px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.preview-title {
  font-size: 14px;
  color: #606266;
}

.preview-img-wrapper {
  width: 80px;
  height: 80px;
  border-radius: 50%;
  overflow: hidden;
  border: 1px solid rgba(0, 0, 0, 0.1);
}

.preview-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
