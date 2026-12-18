<template>
  <el-dialog
    v-model="visible"
    title="页面预览"
    width="95%"
    class="preview-dialog"
    destroy-on-close
    :close-on-click-modal="false"
    draggable
  >
    <template #header>
      <div class="preview-dialog-header">
        <span>页面预览 - {{ previewSchema?.pageName }}</span>
        <!-- 仅 all 平台模式允许切换预览设备；pc/mobile 模式下预览设备与平台锁定一致 -->
        <el-radio-group v-if="allowDeviceSwitch" v-model="previewDevice">
          <el-radio-button value="pc">电脑</el-radio-button>
          <el-radio-button value="mobile">手机</el-radio-button>
        </el-radio-group>
        <span v-else class="device-fixed-label">{{ previewDevice === "mobile" ? "手机预览" : "电脑预览" }}</span>
      </div>
    </template>

    <div class="preview-body">
      <div class="preview-container" :class="{ 'mobile-preview': previewDevice === 'mobile' }">
        <div class="preview-content" :class="{ 'mobile-frame': previewDevice === 'mobile' }">
          <PageRenderer
            v-if="visible && previewSchema"
            ref="rendererRef"
            :schema="previewSchema"
            :device="previewDevice"
            mode="preview"
            @submit="onSubmit"
            @change="onDataChange"
          />
        </div>
      </div>

      <!-- 右侧实时表单数据 -->
      <div class="preview-data">
        <div class="preview-data-title">实时表单数据</div>
        <el-scrollbar class="preview-data-content">
          <VueJsonPretty :data="formData" :deep="3" showIcon showLength showLine showLineNumber />
        </el-scrollbar>
      </div>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, watch, provide, computed } from "vue";
import VueJsonPretty from "vue-json-pretty";
import "vue-json-pretty/lib/styles.css";
import type { PageSchema } from "../types";
import PageRenderer from "../renderer/PageRenderer.vue";
import { useDesigner } from "../hooks/useDesigner";
import { RUNTIME_STATES_KEY, createRuntimeStates } from "../hooks/useRuntimeState";
import { DESIGNER_PREVIEW_KEY } from "../hooks/useDesignerPreview";
import { PREVIEW_MODE_KEY } from "../materials/useFormItem";

const visible = defineModel<boolean>("visible", { default: false });

const designerStore = useDesigner();

const previewDevice = ref<"pc" | "mobile">("pc");
// 设计器平台为单平台时锁定预览设备，不允许切换
const allowDeviceSwitch = computed(() => designerStore.designerPlatform === "all");
//const rendererRef = ref<InstanceType<typeof PageRenderer> | null>(null);
const formData = ref<Record<string, any>>({});

// 启用预览模式标志，使 useFormItem 中的 required/rules 正常生效
provide(PREVIEW_MODE_KEY, true);

// 标记设计器预览上下文：依赖运行时上下文的组件（如 AI 助手）切换为静态示意，不发起请求
provide(DESIGNER_PREVIEW_KEY, true);

// 预览用的 schema（exportSchema 内部已深拷贝，无需再次克隆）
const previewSchema = ref<PageSchema | null>(null);

// 每次打开预览时创建独立的运行时状态，关闭后随组件销毁自然释放
const runtimeStates = createRuntimeStates();
provide(RUNTIME_STATES_KEY, runtimeStates);

watch(visible, val => {
  if (val) {
    // 清空上次预览残留的运行时状态
    Object.keys(runtimeStates).forEach(key => delete runtimeStates[key]);
    formData.value = {};
    // 预览设备跟随设计器平台：单平台模式锁定对应设备，all 模式跟随设计器当前设备
    const platform = designerStore.designerPlatform;
    previewDevice.value = platform === "all" ? designerStore.device : platform;
    previewSchema.value = designerStore.exportSchema() || null;
  } else {
    previewSchema.value = null;
  }
});

function onSubmit(data: Record<string, any>) {
  formData.value = data;
  console.log("[Preview] 表单提交:", data);
}

function onDataChange(field: string, value: any, data: Record<string, any>) {
  formData.value = data;
}
</script>

<style scoped lang="scss">
.preview-dialog-header {
  display: flex;
  align-items: center;
  gap: 16px;

  span {
    font-size: 16px;
    font-weight: 600;
  }

  .device-fixed-label {
    font-size: 13px;
    font-weight: 400;
    color: #606266;
  }
}

.preview-body {
  display: flex;
  gap: 12px;
  height: 100%;
}

.preview-container {
  flex: 1;
  padding: 10px;
  background: #f0f2f5;
  border-radius: 4px;
  overflow: auto;
}

.preview-content {
  width: 100%;
  min-width: fit-content;
  border-radius: 4px;
}

.mobile-preview .preview-content {
  width: 400px;
  // 覆盖基础样式的 min-width: fit-content，否则内容过宽时会把手机框撑大（min-width 优先级高于 width）
  min-width: 0;
  margin: 0 auto;
  border: 8px solid #333;
  border-radius: 32px;
  padding: 20px 0;
  // 固定手机框宽高，模拟真实设备视口：不随页面内容变化，内容多时在页面内部滚动
  height: 667px;
  background: #fff;
  // transform 使手机框成为 fixed 定位的包含块：
  // 配合 Vant 弹层的 teleport（useComponentAPI 中传入），Toast/Dialog/Notify 会收纳在框内，
  // 而不是挂到 body 后铺满整个浏览器窗口顶部
  transform: translateZ(0);
  // 裁剪框内内容（含 teleport 进来的 Vant 弹层），避免 Notify 等贴顶弹条越过圆角/边框显示到框外
  overflow: hidden;
  // 页面容器占满手机框内容区，内容多时滚动条出现在页面内，框体本身不增高
  display: flex;
  flex-direction: column;

  :deep(.page-renderer-wrapper) {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }
}

.preview-data {
  width: 25%;
  min-width: 240px;
  display: flex;
  flex-direction: column;

  .preview-data-title {
    font-size: 14px;
    font-weight: 600;
    padding: 8px 12px;
    border-bottom: 1px solid #e4e7ed;
    background: #fafafa;
    border-radius: 4px 4px 0 0;
  }

  .preview-data-content {
    flex: 1;

    :deep(.el-scrollbar__view) {
      padding: 12px;
      background: #f5f7fa;
      border-radius: 0 0 4px 4px;
      font-size: 12px;
    }
  }
}
</style>

<!-- 对话框高度控制（需要穿透 scoped 修改 el-dialog 内部结构） -->
<style lang="scss">
.preview-dialog {
  --el-dialog-margin-top: 3vh;
  margin-bottom: 3vh;

  .el-dialog__body {
    height: calc(94vh - 110px);
    padding: 12px 16px;
    overflow: hidden;
  }
}
</style>
