<template>
  <el-dialog
    v-model="visible"
    title="导入 JSON 配置"
    width="600px"
    destroy-on-close
    :close-on-click-modal="!importing"
    :close-on-press-escape="!importing"
    :show-close="!importing"
    :before-close="handleBeforeClose"
  >
    <el-tabs v-model="importTab">
      <el-tab-pane label="粘贴 JSON" name="paste">
        <el-input v-model="jsonText" type="textarea" :rows="15" placeholder="请粘贴 JSON 配置内容..." />
      </el-tab-pane>
      <el-tab-pane label="上传文件" name="upload">
        <el-upload drag accept=".json" :auto-upload="false" :on-change="handleFileChange" :limit="1">
          <el-icon :size="40"><UploadFilled /></el-icon>
          <div>将 JSON 文件拖拽到此处，或 <em>点击上传</em></div>
        </el-upload>
      </el-tab-pane>
    </el-tabs>

    <template #footer>
      <el-button :disabled="importing" @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="importing" :disabled="importing" @click="handleImport">确认导入</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { nextTick, ref } from "vue";
import { UploadFilled } from "@element-plus/icons-vue";
import { ElMessage, ElMessageBox } from "element-plus";
import type { UploadFile } from "element-plus";
import { useDesigner } from "../hooks/useDesigner";
import { validateSchemaPlatform } from "../utils/platformValidator";
import type { PageSchema } from "../types";

const visible = defineModel<boolean>("visible", { default: false });

const designerStore = useDesigner();
const importTab = ref<"paste" | "upload">("paste");
const jsonText = ref("");
/** 导入分析中（按钮 loading，对话框不可关闭） */
const importing = ref(false);

/** 导入分析中时拦截对话框关闭 */
function handleBeforeClose(done: () => void) {
  if (importing.value) return;
  done();
}

function handleFileChange(file: UploadFile) {
  if (!file.raw) return;
  const reader = new FileReader();
  reader.onload = e => {
    jsonText.value = (e.target?.result as string) || "";
  };
  reader.readAsText(file.raw);
}

async function handleImport() {
  if (!jsonText.value.trim()) {
    ElMessage.warning("请输入或上传 JSON 内容");
    return;
  }

  importing.value = true;
  try {
    // 确保 loading 状态先渲染，再执行同步分析
    await nextTick();
    await new Promise(resolve => setTimeout(resolve, 50));

    // 1. 解析 JSON
    let parsed: PageSchema;
    try {
      parsed = JSON.parse(jsonText.value);
    } catch {
      ElMessage.error("JSON 格式不正确");
      return;
    }

    // 2. 结构校验 + 平台兼容性校验
    if (!parsed || !Array.isArray(parsed.components)) {
      ElMessage.error("JSON 结构不正确：缺少 components 数组");
      return;
    }
    const errors = validateSchemaPlatform(parsed, designerStore.designerPlatform);
    if (errors.length > 0) {
      // 存在平台兼容性问题：拒绝导入，列表形式展示全部错误
      const message = errors.map((e, i) => `<div>${i + 1}. ${e.message}</div>`).join("");
      try {
        await ElMessageBox.alert(message, `导入失败：存在 ${errors.length} 个平台兼容性问题`, {
          confirmButtonText: "知道了",
          type: "error",
          dangerouslyUseHTMLString: true
        });
      } catch {
        // 用户关闭提示框：放弃导入
      }
      return;
    }
  } finally {
    importing.value = false;
  }

  // 3. 校验通过：走原有的覆盖确认流程
  try {
    await ElMessageBox.confirm("导入将覆盖当前设计内容，是否继续？", "确认导入", {
      confirmButtonText: "确认",
      cancelButtonText: "取消",
      type: "warning"
    });
  } catch {
    return; // 用户取消
  }

  const success = designerStore.importFromJSON(jsonText.value);
  if (success) {
    ElMessage.success("导入成功");
    jsonText.value = "";
    visible.value = false;
  } else {
    ElMessage.error("导入失败：JSON 格式不正确或缺少必要字段");
  }
}
</script>

<style scoped lang="scss">
:deep(.el-upload-dragger) {
  padding: 40px 0;
}
</style>
