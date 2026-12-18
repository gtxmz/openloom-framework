<template>
  <el-dialog
    v-model="visible"
    title="编辑 Java 脚本"
    width="min(1280px, 94vw)"
    align-center
    append-to-body
    destroy-on-close
    :close-on-click-modal="false"
    class="df-js-dialog"
  >
    <div class="df-js-editor">
      <aside class="df-js-editor__side">
        <el-scrollbar class="df-js-editor__scroll">
          <div class="df-js-guide">
            <div class="df-js-guide__head">可用参数 <span class="df-js-guide__hint">（点击插入到代码光标处）</span></div>
            <p class="df-js-guide__tip">
              试运行与正式运行都会真实执行脚本（写库、HTTP、文件操作真实生效）。脚本仅超级管理员可编辑。
            </p>

            <section class="df-js-group">
              <div class="df-js-group__title">{{ inLoop ? "循环上下文" : "上游数据" }}</div>
              <div v-for="param in upstreamParams" :key="param.name" class="df-js-item">
                <code class="df-js-item__code" @click="insert(param.insert)">{{ param.name }}</code>
                <span class="df-js-item__type">{{ param.type }}</span>
                <span class="df-js-item__desc">{{ param.description }}</span>
              </div>
              <template v-if="inputColumns.length">
                <div class="df-js-subtitle">{{ inLoop ? "当前行取值" : "上游列取值" }}</div>
                <div v-for="column in inputColumns" :key="column" class="df-js-item">
                  <code class="df-js-item__code" @click="insert(rowExpr(column))">{{ rowExpr(column) }}</code>
                </div>
              </template>
              <div v-else class="df-js-empty">当前未推导出上游列，可在运行时通过 columns 查看</div>
            </section>

            <section v-if="varGroups.length" class="df-js-group">
              <div class="df-js-group__title">上下文变量</div>
              <div v-for="group in varGroups" :key="group.label">
                <div class="df-js-subtitle">{{ group.label }}</div>
                <div v-for="item in group.items" :key="item.name" class="df-js-item">
                  <code class="df-js-item__code" @click="insert(varExpr(item.name))">{{ varExpr(item.name) }}</code>
                  <span class="df-js-item__type">{{ item.type || "—" }}</span>
                  <span class="df-js-item__desc">{{ item.description || "运行时按实际类型读取" }}</span>
                </div>
              </div>
            </section>

            <section class="df-js-group">
              <div class="df-js-group__title">平台能力</div>
              <div v-for="param in capabilityParams" :key="param.name" class="df-js-item">
                <code class="df-js-item__code" @click="insert(param.insert)">{{ param.name }}</code>
                <span class="df-js-item__type">{{ param.type }}</span>
                <span class="df-js-item__desc">{{ param.description }}</span>
              </div>
              <div class="df-js-subtitle">常用 import</div>
              <div v-for="line in importSnippets" :key="line" class="df-js-item">
                <code class="df-js-item__code df-js-item__code--block" @click="insert(line + '\n')">{{ line }}</code>
                <span class="df-js-item__desc">{{ importDescriptions[line] }}</span>
              </div>
            </section>

            <section class="df-js-group">
              <div class="df-js-group__title">返回值</div>
              <div class="df-js-empty">{{ returnHint }}</div>
              <template v-if="inLoop">
                <div class="df-js-item">
                  <code class="df-js-item__code" @click="insert('return item;')">return item;</code>
                  <span class="df-js-item__desc">输出当前行（可先修改 item 再返回），作为子图内下游节点的输入（默认模板）</span>
                </div>
                <div class="df-js-item">
                  <code class="df-js-item__code" @click="insert('return null;')">return null;</code>
                  <span class="df-js-item__desc">本次迭代不输出行：子图内下游节点收不到该行，循环继续下一行</span>
                </div>
              </template>
              <template v-else>
                <div class="df-js-item">
                  <code class="df-js-item__code" @click="insert('return rows;')">return rows;</code>
                  <span class="df-js-item__desc">输出脚本处理后的 rows：改过或筛过就输出新结果，未改则与上游相同（默认模板）</span>
                </div>
                <div class="df-js-item">
                  <code class="df-js-item__code" @click="insert('return null;')">return null;</code>
                  <span class="df-js-item__desc">始终原样透传上游：脚本对 rows 的修改不会输出，只想写上下文变量时使用</span>
                </div>
              </template>
            </section>
          </div>
        </el-scrollbar>
      </aside>

      <section class="df-js-editor__main">
        <MonacoEditor
          ref="monacoRef"
          :model-value="draft"
          language="java"
          height="100%"
          :disabled="disabled"
          @update:model-value="draft = $event"
        />
      </section>
    </div>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :disabled="disabled" @click="handleConfirm">确定</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import MonacoEditor from "@/components/MonacoEditor/index.vue";
import type { ContextVarItem } from "../utils/contextVars";

/**
 * Java 脚本编辑弹窗：左栏列出可用参数与上下文变量（点击插入），右侧 Monaco 编辑代码。
 * 编辑内容为草稿，「确定」才写回，「取消」/关闭丢弃。
 */
defineOptions({ name: "JavaScriptEditorDialog" });

interface GuideParam {
  /** 参数名 */
  name: string;
  /** 参数类型 */
  type: string;
  /** 参数说明 */
  description: string;
  /** 点击插入的文本 */
  insert: string;
}

const props = withDefaults(
  defineProps<{
    /** 脚本内容（打开时的初始值） */
    modelValue?: string;
    /** 上下文变量清单（按来源分组展示可写入变量） */
    contextVars?: ContextVarItem[];
    /** 上游输出列名（用于生成取值写法） */
    inputColumns?: string[];
    /** 循环容器内部流程嵌套深度（根画布 0；>0 时展示循环上下文变量） */
    nestDepth?: number;
    /** 只读 */
    disabled?: boolean;
  }>(),
  {
    modelValue: "",
    contextVars: () => [],
    inputColumns: () => [],
    nestDepth: 0,
    disabled: false
  }
);

const emit = defineEmits<{
  (e: "confirm", code: string): void;
}>();

const visible = defineModel<boolean>("visible", { default: false });

const draft = ref("");
const monacoRef = ref<InstanceType<typeof MonacoEditor> | null>(null);

/** 打开时载入初始内容（关闭后丢弃草稿） */
watch(visible, next => {
  if (next) draft.value = props.modelValue ?? "";
});

/** 是否位于循环容器内部流程（子图编辑器 nestDepth ≥ 1） */
const inLoop = computed(() => (props.nestDepth ?? 0) > 0);

/** 返回值提示；文案含尖括号，不能直接写进模板插值（HTML 解析器会把 < 当标签起始） */
const returnHint = computed(() =>
  inLoop.value
    ? "必须 return：当前行 Map（如 return item，供子图内下游节点使用）或 null（本次迭代不输出行）"
    : "脚本必须显式 return：List<Map> 或 null"
);

/** 数据输入参数：主图为批数据，循环容器内为当前迭代行（直接注入） */
const upstreamParams = computed<GuideParam[]>(() =>
  inLoop.value
    ? [
        { name: "item", type: "Map<String,Object>", description: "当前迭代行（列名 → 值）", insert: "item" },
        { name: "index", type: "Integer", description: "当前迭代序号（从 0 开始）", insert: "index" },
        { name: "columns", type: "List<Map<String,Object>>", description: "输入列结构（name/kind/physicalType）", insert: "columns" }
      ]
    : [
        { name: "rows", type: "List<Map<String,Object>>", description: "上游全部数据行（列名 → 值）", insert: "rows" },
        { name: "batchIndex", type: "Long", description: "本批批序号（从 0 开始）", insert: "batchIndex" },
        { name: "columns", type: "List<Map<String,Object>>", description: "上游列结构（name/kind/physicalType）", insert: "columns" }
      ]
);

/** 平台能力参数 */
const capabilityParams: GuideParam[] = [
  { name: "db", type: "EasyEntityQuery", description: "默认数据源句柄，可直接查询/写入", insert: "db" },
  { name: "files", type: "IFileService", description: "平台文件服务", insert: "files" },
  { name: "log", type: "Logger", description: "运行日志（输出到脚本运行日志）", insert: "log" }
];

/** 常用 import 片段 */
const importSnippets = ["import com.open.loom.core.utils.DbUtils;", "import com.open.loom.core.utils.HttpUtils;"];

/** import 片段说明 */
const importDescriptions: Record<string, string> = {
  "import com.open.loom.core.utils.DbUtils;": "数据库工具类（默认数据源查询/更新）",
  "import com.open.loom.core.utils.HttpUtils;": "HTTP 调用工具类（get/post 等）"
};

/** 上下文变量按来源分组（只列可作顶层变量的项） */
const varGroups = computed(() => {
  const groups = new Map<string, ContextVarItem[]>();
  for (const item of props.contextVars) {
    if (!item.selectable || !item.name) continue;
    const items = groups.get(item.sourceLabel) ?? [];
    items.push(item);
    groups.set(item.sourceLabel, items);
  }
  return Array.from(groups, ([label, items]) => ({ label, items }));
});

/** 取值写法：主图遍历批内行用 row.get，循环容器内直接取当前行 item.get */
const rowExpr = (column: string): string => (inLoop.value ? `item.get("${column}")` : `row.get("${column}")`);

/** 上下文变量读取写法 */
const varExpr = (name: string): string => `vars.get("${name}")`;

/** 在编辑器当前光标（或选区）处插入文本 */
const insert = (text: string) => {
  const editor = monacoRef.value?.getEditor();
  if (!editor) return;
  const selection = editor.getSelection();
  if (!selection) return;
  editor.executeEdits("df-js-insert", [{ range: selection, text, forceMoveMarkers: true }]);
  editor.focus();
};

const handleConfirm = () => {
  emit("confirm", draft.value);
  visible.value = false;
};
</script>

<style scoped lang="scss">
.df-js-editor {
  display: flex;
  flex: 1 1 auto;
  gap: 12px;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
}

.df-js-editor__side {
  display: flex;
  flex: none;
  flex-direction: column;
  width: 300px;
  min-height: 0;
  background: var(--el-fill-color-lighter, #fafafa);
  border: 1px solid var(--el-border-color-lighter, #ebeef5);
  border-radius: 6px;
}

.df-js-editor__scroll {
  flex: 1;
  min-height: 0;
}

.df-js-editor__main {
  display: flex;
  flex: 1 1 0;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  border: 1px solid var(--el-border-color-lighter, #ebeef5);
  border-radius: 6px;

  /* Monaco 根容器在 flex 布局下需要显式撑满，避免容器尺寸为 0 时不渲染 */
  :deep(.editorContainer) {
    flex: 1;
    min-width: 0;
    height: 100% !important;
  }
}

.df-js-guide {
  padding: 12px;
}

.df-js-guide__head {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.df-js-guide__hint {
  font-size: 12px;
  font-weight: 400;
  color: var(--el-text-color-secondary);
}

.df-js-guide__tip {
  margin: 8px 0 4px;
  padding: 8px 10px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-color-warning);
  background: var(--el-color-warning-light-9, #fdf6ec);
  border-radius: 6px;
}

.df-js-group {
  margin-top: 14px;
}

.df-js-group__title {
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.df-js-subtitle {
  margin: 8px 0 2px;
  font-size: 12px;
  color: var(--el-text-color-regular);
}

.df-js-item {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 6px;
  align-items: baseline;
  padding: 3px 0;
}

.df-js-item__code {
  padding: 0 4px;
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
  color: var(--el-color-primary);
  word-break: break-all;
  cursor: pointer;
  background: var(--el-color-primary-light-9, #ecf5ff);
  border-radius: 4px;
  transition: background-color 0.15s;

  &:hover {
    background: var(--el-color-primary-light-8, #d9ecff);
  }
}

.df-js-item__code--block {
  display: block;
  width: 100%;
  text-align: left;
}

.df-js-item__type {
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.df-js-item__desc {
  flex: 1 1 100%;
  min-width: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.df-js-empty {
  padding: 4px 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>

<style lang="scss">
/* 固定高度弹窗：body 撑满剩余空间，左右分栏各自滚动（全局注入，el-dialog 挂载到 body） */
.df-js-dialog {
  display: flex;
  flex-direction: column;
  height: 80vh;
  max-height: calc(100vh - 48px);

  .el-dialog__body {
    display: flex;
    flex: 1;
    min-height: 0;
    padding: 8px 16px 16px;
    overflow: hidden;
  }
}
</style>
