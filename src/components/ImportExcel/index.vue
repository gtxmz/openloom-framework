<template>
  <el-dialog
    v-model="dialogVisible"
    :close-on-click-modal="false"
    :destroy-on-close="true"
    :show-close="!uploading"
    :title="parameter.title"
    draggable
    width="580px"
    @close="clear()"
  >
    <el-form class="drawer-multiColumn-form" label-width="100px">
      <el-form-item label="模板下载 :" style="margin-bottom: var(--element-spacing)">
        <el-button icon="Download" type="primary" @click="downloadTemp"> 点击下载</el-button>
      </el-form-item>
      <el-form-item label="文件上传 :" style="margin-bottom: 0">
        <el-upload
          ref="upload"
          :accept="parameter.fileType!.join(',')"
          :auto-upload="false"
          :before-upload="beforeExcelUpload"
          :drag="true"
          :http-request="uploadExcel"
          :limit="excelLimit"
          :multiple="false"
          :on-change="onChangeOrRemove"
          :on-error="excelUploadError"
          :on-exceed="handleExceed"
          :on-remove="onChangeOrRemove"
          :on-success="excelUploadSuccess"
          :show-file-list="true"
          action="#"
          class="upload"
        >
          <slot name="empty">
            <el-icon class="el-icon--upload">
              <upload-filled />
            </el-icon>
            <div class="el-upload__text">将文件拖到此处，或<em>点击上传</em></div>
          </slot>
          <template #tip>
            <slot name="tip">
              <div class="el-upload__tip" style="margin-top: 0">
                请上传 .xls , .xlsx 标准格式文件，文件最大为 {{ parameter.fileSize }}M
              </div>
            </slot>
          </template>
        </el-upload>
      </el-form-item>
      <el-form-item v-if="parameter.showCover" label="覆盖数据:" style="margin-bottom: var(--element-spacing)">
        <el-switch v-model="isCover" />
      </el-form-item>
      <LogMsg v-if="!!parameter.importSseApiUrl" ref="logMsgRef" />
      <div style="text-align: right; margin-top: var(--element-spacing)">
        <el-button :disabled="fileList.length === 0" :loading="uploading" type="primary" @click="upload?.submit()"
          >上传
        </el-button>
      </div>
    </el-form>
  </el-dialog>
</template>

<script lang="ts" setup>
import { ref } from "vue";
import { useDownload } from "@/hooks/useDownload";
import { UploadFilled } from "@element-plus/icons-vue";
import { ElNotification, UploadFile, UploadFiles, UploadInstance, UploadRawFile, UploadRequestOptions } from "element-plus";
import { fetchEventSource } from "@microsoft/fetch-event-source";
import { fingerprintId } from "@/utils/fingerprintUtil";
import LogMsg from "@/components/LogMsg/index.vue";

export interface ExcelParameterProps {
  title: string; // 标题
  fileSize?: number; // 上传文件的最大大小
  fileType?: File.ExcelMimeType[]; // 上传文件的类型
  tempApi?: (params: any) => Promise<any>; // 下载模板的Api
  importApi?: (params: any) => Promise<any>; // 批量导入的Api
  importSseApiUrl?: string;
  onFinish?: () => void; // 上传完成后事件（不论是否成功）
  showCover?: boolean; // 是否显示数据覆盖按钮
}

// 是否允许覆盖数据
const isCover = ref(true);
// 最大文件上传数
const excelLimit = ref(1);
// dialog状态
const dialogVisible = ref(false);
const upload = ref<UploadInstance>();
const fileList = ref<UploadFile[]>([]);
const uploading = ref(false);
const logMsgRef = ref<InstanceType<typeof LogMsg>>();
let success = false;
// 父组件传过来的参数
const parameter = ref<ExcelParameterProps>({
  title: "",
  fileSize: 5,
  fileType: ["application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  showCover: true
});

// 接收父组件参数
const acceptParams = (params: ExcelParameterProps) => {
  parameter.value = { ...parameter.value, ...params };
  dialogVisible.value = true;
};

// Excel 导入模板下载
const downloadTemp = () => {
  if (!parameter.value.tempApi) return;
  useDownload(parameter.value.tempApi, `${parameter.value.title}模板`);
};

const clear = () => {
  fileList.value = [];
  logMsgRef.value?.clear();
};

// 文件上传
const uploadExcel = async (param: UploadRequestOptions) => {
  const excelFormData = new FormData();
  excelFormData.append("file", param.file);
  if (parameter.value.showCover) {
    excelFormData.append("cover", String(isCover.value));
  }
  if (parameter.value.importSseApiUrl) {
    uploading.value = true;
    success = false;
    logMsgRef.value?.start();
    await fetchEventSource(parameter.value.importSseApiUrl, {
      method: "POST",
      body: excelFormData,
      headers: {
        browserId: fingerprintId
      },
      openWhenHidden: true, //如果是false，切换浏览器页签后连接就关闭了
      async onopen(response) {
        // 克隆响应流以避免干扰库的处理
        const clonedResponse = response.clone();
        const reader = clonedResponse?.body?.getReader();
        // 获取响应流中的数据，当接口因权限校验、字段校验等原因返回了错误时，由于其返回内容为json格式，非SSE格式，会导致无法知晓接口返回的错误
        // 故在此读取body内容进行判断，接口返回报错信息，则它肯定是一次性发出的，所以不需要循环读取流数据
        reader?.read().then(({ value }) => {
          const result = new TextDecoder().decode(value);
          // 返回的字符串以{code开头则是json，进行解析
          if (result.startsWith('{"code"')) {
            const json = JSON.parse(result);
            const title = json.title ? json.title + "：" : "";
            const msg = json.msg ? json.msg : "";
            logMsgRef.value?.push(title + msg);
          }
        });
      },
      onmessage(msg) {
        logMsgRef.value?.push(msg);
        if (msg.event === "SUCCESS") {
          upload.value?.clearFiles();
          fileList.value = [];
          uploading.value = false;
          success = true;
          logMsgRef.value?.finish();
        }
      },
      onclose() {
        uploading.value = false;
        if (!success) {
          const msg = "连接已关闭";
          logMsgRef.value?.push(msg);
          logMsgRef.value?.finish();
          throw new Error(msg);
        }
      },
      onerror(err) {
        console.log("onerror", err);
        uploading.value = false;
        logMsgRef.value?.finish();
        throw err;
      }
    });
  } else {
    uploading.value = true;
    await parameter.value.importApi!(excelFormData);
    dialogVisible.value = false;
  }
  parameter.value.onFinish && parameter.value.onFinish();
};

const onChangeOrRemove = (uploadFile: UploadFile, uploadFiles: UploadFiles) => {
  fileList.value = uploadFiles;
};
/**
 * @description 文件上传之前判断
 * @param file 上传的文件
 * */
const beforeExcelUpload = (file: UploadRawFile) => {
  const isExcel = parameter.value.fileType!.includes(file.type as File.ExcelMimeType);
  const fileSize = file.size / 1024 / 1024 < parameter.value.fileSize!;
  if (!isExcel)
    ElNotification({
      title: "温馨提示",
      message: "上传文件只能是 xls / xlsx 格式！",
      type: "warning"
    });
  if (!fileSize)
    setTimeout(() => {
      ElNotification({
        title: "温馨提示",
        message: `上传文件大小不能超过 ${parameter.value.fileSize}MB！`,
        type: "warning"
      });
    }, 0);
  return isExcel && fileSize;
};

// 文件数超出提示
const handleExceed = () => {
  ElNotification({
    title: "温馨提示",
    message: "最多只能上传一个文件！",
    type: "warning"
  });
};

// 上传错误提示
const excelUploadError = () => {
  ElNotification({
    title: "温馨提示",
    message: `批量导入${parameter.value.title}失败，请您重新上传！`,
    type: "error"
  });
  uploading.value = false;
};

// 上传成功提示
const excelUploadSuccess = () => {
  ElNotification({
    title: "温馨提示",
    message: `批量导入${parameter.value.title}成功！`,
    type: "success"
  });
  uploading.value = false;
};

defineExpose({
  acceptParams
});
</script>
<style lang="scss" scoped>
@use "./index.scss";
</style>
