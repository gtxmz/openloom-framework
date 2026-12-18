<template>
  <div class="source-panel" :class="{ 'is-fullscreen': isFullscreen }">
    <!-- 面板头部 -->
    <div class="panel-header">
      <span class="panel-title">源码编辑</span>
      <div class="header-actions">
        <el-tooltip content="格式化 JSON">
          <el-button :icon="MagicStick" circle size="small" @click="formatJson" />
        </el-tooltip>
        <el-tooltip content="重置为当前 Schema（编辑未同步时有效）">
          <el-button :icon="RefreshLeft" circle size="small" @click="resetFromStore" />
        </el-tooltip>
        <el-tooltip :content="isFullscreen ? '退出全屏' : '全屏编辑'">
          <el-button :icon="isFullscreen ? FullscreenExit : Fullscreen" circle size="small" @click="toggleFullscreen" />
        </el-tooltip>
      </div>
    </div>

    <!-- 源码编辑区：使用 CodeMirror 6 编辑 JSON -->
    <div class="source-editor">
      <Codemirror
        ref="cmRef"
        v-model="sourceText"
        :style="{ height: '100%' }"
        :autofocus="true"
        :indent-with-tab="true"
        :tab-size="2"
        :extensions="cmExtensions"
        @change="handleInput"
      />
    </div>

    <!-- JSON 解析错误提示 -->
    <div v-if="parseError" class="parse-error">
      <el-icon class="error-icon"><WarningFilled /></el-icon>
      <span class="error-text">{{ parseError }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, onBeforeUnmount, h, defineComponent } from "vue";
import { MagicStick, RefreshLeft, WarningFilled, FullScreen as Fullscreen } from "@element-plus/icons-vue";
import { Codemirror } from "vue-codemirror";
import { json, jsonParseLinter } from "@codemirror/lang-json";
import { linter } from "@codemirror/lint";
import { EditorView } from "@codemirror/view";
import { ElMessageBox } from "element-plus";
import { useDesigner } from "../hooks/useDesigner";
import type { PageSchema } from "../types";

// CodeMirror 扩展：JSON 语法高亮 + 校验 + 粘贴拦截确认
// 粘贴拦截：通过 domEventHandlers 监听 paste 事件，preventDefault 后先同步读取剪贴板文本，
// 再弹出确认框；确认后通过 view.dispatch 插入文本（走编辑器正常更新通道，
// 触发 @change -> handleInput 的防抖校验与 importSchema 逻辑）；取消则不做任何修改。
// 普通键盘输入不受影响。
const pasteGuard = EditorView.domEventHandlers({
  paste(event: ClipboardEvent, view: EditorView): boolean {
    const text = event.clipboardData?.getData("text") ?? "";
    event.preventDefault();
    ElMessageBox.confirm("此处粘贴配置不会做平台兼容性校验，可能会存在问题，建议使用导入功能。是否仍要粘贴？", "提示", {
      confirmButtonText: "仍要粘贴",
      cancelButtonText: "取消",
      type: "warning"
    })
      .then(() => {
        if (!text) return;
        view.dispatch(view.state.replaceSelection(text));
      })
      .catch(() => {
        // 用户取消粘贴，编辑器内容保持不变
      });
    return true;
  }
});

const cmExtensions = [json(), linter(jsonParseLinter()), pasteGuard];

// 自定义退出全屏图标（Element Plus 没有 FullscreenExit 图标）
const FullscreenExit = defineComponent({
  name: "FullscreenExit",
  render() {
    return h(
      "svg",
      {
        viewBox: "0 0 1024 1024",
        xmlns: "http://www.w3.org/2000/svg",
        width: "1em",
        height: "1em",
        fill: "currentColor"
      },
      [
        h("path", {
          d: "M240 240v160h64V272h128v-64H272c-17.6 0-32 14.4-32 32zM240 784c0 17.6 14.4 32 32 32h160v-64H272v-128h-32v160zM752 240c0-17.6-14.4-32-32-32H592v64h128v128h64V240zM784 784v-160h-64v128H592v64h160c17.6 0 32-14.4 32-32z"
        })
      ]
    );
  }
});

defineOptions({ name: "SourcePanel" });

const designerStore = useDesigner();

// CodeMirror 组件引用
const cmRef = ref<InstanceType<typeof Codemirror> | null>(null);

// 全屏状态
const isFullscreen = ref(false);

// 编辑区文本，初始化为当前 pageSchema 的 JSON 字符串
const sourceText = ref<string>(JSON.stringify(designerStore.pageSchema, null, 2));
// JSON 解析错误信息
const parseError = ref<string>("");

// 防循环更新标志位：当由编辑器反向更新 store 时为 true，避免 store 变化再回写编辑区
let isInternalUpdate = false;
// 输入防抖定时器
let debounceTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * pageSchema -> 源码编辑区
 * 监听外部变更（拖拽新增、撤销/重做、属性面板编辑、导入等），
 * 同步到编辑区文本。通过 isInternalUpdate 标志打断循环更新，
 * 避免用户输入时被重新格式化导致光标跳动。
 */
watch(
  () => designerStore.pageSchema,
  (newSchema: PageSchema) => {
    if (isInternalUpdate) {
      // 由源码编辑触发，重置标记后跳过，保留用户原始输入
      isInternalUpdate = false;
      return;
    }
    sourceText.value = JSON.stringify(newSchema, null, 2);
    parseError.value = "";
  },
  { deep: true }
);

/**
 * 源码编辑区 -> pageSchema
 * 防抖处理用户输入，解析 JSON 并写回 store。
 * 解析或结构校验失败时显示错误提示。
 */
function handleInput() {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    let parsed: PageSchema;
    try {
      parsed = JSON.parse(sourceText.value);
    } catch (e) {
      parseError.value = "JSON 语法错误：" + (e as Error).message;
      return;
    }
    // 校验 Schema 结构
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.components)) {
      parseError.value = "Schema 结构无效：缺少 components 字段";
      return;
    }
    // 标记内部更新，拦截即将触发的 pageSchema 监听器
    isInternalUpdate = true;
    designerStore.importSchema(parsed);
    parseError.value = "";
  }, 300);
}

/** 格式化当前编辑区 JSON */
function formatJson() {
  try {
    const parsed = JSON.parse(sourceText.value);
    sourceText.value = JSON.stringify(parsed, null, 2);
    parseError.value = "";
  } catch (e) {
    parseError.value = "JSON 语法错误：" + (e as Error).message;
  }
}

/** 重置编辑区为当前 store 中的 Schema（编辑未同步时有效） */
function resetFromStore() {
  // 清除待执行的防抖定时器，避免旧编辑内容被同步到 store
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  isInternalUpdate = false;
  const content = JSON.stringify(designerStore.pageSchema, null, 2);
  sourceText.value = content;
  // 通过 EditorView 直接更新，确保编辑器立即刷新
  const view = (cmRef.value as any)?.view;
  if (view && view.state.doc.toString() !== content) {
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: content }
    });
  }
  parseError.value = "";
}

/** 切换全屏模式 */
function toggleFullscreen() {
  isFullscreen.value = !isFullscreen.value;
}

/** 按 ESC 退出全屏 */
function handleKeydown(e: KeyboardEvent) {
  if (e.key === "Escape" && isFullscreen.value) {
    toggleFullscreen();
  }
}

// 监听 ESC 键
if (typeof window !== "undefined") {
  window.addEventListener("keydown", handleKeydown);
}

// 组件卸载前清理定时器和事件监听
onBeforeUnmount(() => {
  if (debounceTimer) clearTimeout(debounceTimer);
  window.removeEventListener("keydown", handleKeydown);
});
</script>

<style scoped lang="scss">
.source-panel {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: #fff;

  // 全屏模式：fixed 定位铺满视口
  &.is-fullscreen {
    position: fixed;
    inset: 0;
    z-index: 2000;
    height: 100vh;
    border-radius: 0;
    box-shadow: 0 0 20px rgb(0 0 0 / 20%);
  }

  .panel-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 40px;
    padding: 0 12px;
    border-bottom: 1px solid #ebeef5;
    flex-shrink: 0;

    .panel-title {
      font-size: 13px;
      font-weight: 600;
      color: #303133;
    }

    .header-actions {
      display: flex;
      gap: 4px;
    }
  }

  .source-editor {
    flex: 1;
    overflow: hidden;
    display: flex;
    min-height: 0;

    :deep(.cm-editor) {
      flex: 1;
      width: 100%;
      height: 100%;
      font-size: 13px;
      overflow: hidden;
    }

    :deep(.cm-scroller) {
      overflow: auto !important;
      font-family: "Cascadia Code", "Fira Code", Consolas, monospace;
    }
  }

  .parse-error {
    flex-shrink: 0;
    display: flex;
    align-items: flex-start;
    gap: 6px;
    padding: 8px 12px;
    background: #fef0f0;
    border-top: 1px solid #fde2e2;
    color: #f56c6c;
    font-size: 12px;
    line-height: 1.5;

    .error-icon {
      flex-shrink: 0;
      margin-top: 1px;
      font-size: 14px;
    }

    .error-text {
      flex: 1;
      word-break: break-all;
    }
  }
}
</style>
