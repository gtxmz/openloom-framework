<template>
  <div class="online-code-block" :class="[`is-${resolvedLanguage}`, { 'is-collapsed': collapsed }]">
    <div class="cb-head">
      <span class="cb-title">
        <span class="cb-dot" />
        {{ title || "代码" }}
      </span>
      <div class="cb-head__right">
        <span class="cb-badge">{{ languageLabel }}</span>
        <span class="cb-lines">{{ lineCount }} 行</span>
        <el-button link type="primary" size="small" @click="copy">复制</el-button>
      </div>
    </div>
    <div ref="bodyRef" class="cb-body" :style="bodyStyle">
      <pre v-if="lines.length" class="cb-pre"><code><span v-for="(line, i) in lines" :key="i" class="cb-line"><span
        v-for="(token, j) in line"
        :key="j"
        :class="tokenClass(token.type)"
      >{{ token.value }}</span></span></code></pre>
      <pre v-else class="cb-pre"><code><span class="cb-line">{{ code }}</span></code></pre>
    </div>
    <div v-if="long" class="cb-toggle" @click="collapsed = !collapsed">
      {{ collapsed ? `展开全部 ${lineCount} 行` : "收起" }}
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 帮助文档代码块
 * <p>复用 Monaco 的 vue-sfc / json 词法（monaco.editor.tokenize，不依赖编辑器实例与 worker），
 * 自行渲染带配色 class 的 span；模块懒加载，未就绪时先渲染纯文本，避免首屏引入 Monaco。</p>
 */
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { ElMessage } from "element-plus";

defineOptions({ name: "CodeBlock" });

const props = withDefaults(
  defineProps<{
    code: string;
    title?: string;
    /** 指定语言；缺省按内容推断 */
    language?: "vue-sfc" | "json" | "text";
    /** 折叠阈值（超过该行数默认折叠） */
    collapseLines?: number;
  }>(),
  { collapseLines: 24 }
);

interface RenderedToken {
  type: string;
  value: string;
}

const collapsed = ref(false);
const bodyRef = ref<HTMLElement>();
const lines = ref<RenderedToken[][]>([]);
let disposed = false;

const COLLAPSED_HEIGHT = 288;

/** 语言推断：SFC → vue-sfc；可解析 JSON → json；其余纯文本 */
const resolvedLanguage = computed<"vue-sfc" | "json" | "text">(() => {
  if (props.language) return props.language;
  const text = props.code.trim();
  if (/^<template[\s>]/.test(text)) return "vue-sfc";
  if (/^[[{]/.test(text)) {
    try {
      JSON.parse(text);
      return "json";
    } catch {
      return "text";
    }
  }
  return "text";
});

const languageLabel = computed(() => {
  if (resolvedLanguage.value === "vue-sfc") return "Vue SFC";
  if (resolvedLanguage.value === "json") return "JSON";
  return "文本";
});

const lineCount = computed(() => props.code.split("\n").length);
const long = computed(() => lineCount.value > props.collapseLines);
const bodyStyle = computed(() =>
  long.value && collapsed.value ? { maxHeight: `${COLLAPSED_HEIGHT}px`, overflow: "hidden" } : undefined
);

/** token 类型 → class（Monarch 的 tokenPostfix 为 .vue，需剥离后再把点换成短横线） */
function tokenClass(type: string): string {
  if (!type) return "tk-plain";
  const base = type.replace(/\.(vue|json)$/, "");
  return `tk-${base.replace(/\./g, "-")}`;
}

function render(code: string, language: string, monaco: typeof import("@/components/MonacoEditor/monaco")) {
  const rawLines = code.split("\n");
  const tokenized = monaco.editor.tokenize(code, language);
  return rawLines.map((text, lineIndex) => {
    const tokens = tokenized[lineIndex] || [];
    if (!tokens.length) return [{ type: "", value: text }];
    return tokens.map((token, index) => {
      const start = token.offset;
      const end = index + 1 < tokens.length ? tokens[index + 1].offset : text.length;
      return { type: token.type, value: text.slice(start, end) };
    });
  });
}

/**
 * 预热 json 词法
 * <p>Monaco 的 json tokens provider 在首次创建 json 模型时才装配（懒加载），
 * 直接 tokenize 会拿到空 token 退化成纯文本；这里先建一个临时模型触发装配，
 * 再轮询到词法就绪（最多约 1.5s），失败则保持纯文本渲染。</p>
 * <p>同一页面可能有多个 JSON 代码块并发挂载，共享同一次预热。</p>
 */
let jsonTokenizerReady: Promise<void> | null = null;

function ensureJsonTokenizer(monaco: typeof import("@/components/MonacoEditor/monaco")): Promise<void> {
  if (!jsonTokenizerReady) {
    jsonTokenizerReady = warmJsonTokenizer(monaco).catch(error => {
      jsonTokenizerReady = null;
      throw error;
    });
  }
  return jsonTokenizerReady;
}

async function warmJsonTokenizer(monaco: typeof import("@/components/MonacoEditor/monaco")): Promise<void> {
  const ready = () =>
    monaco.editor.tokenize('{"key": "value"}', "json").some(line => line.some(token => token.type.endsWith(".json")));
  if (ready()) return;
  const warmup = monaco.editor.createModel("{}", "json");
  try {
    for (let attempt = 0; attempt < 30; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 50));
      if (ready()) return;
    }
  } finally {
    warmup.dispose();
  }
}

onMounted(async () => {
  if (resolvedLanguage.value === "text") return;
  try {
    const monaco = await import("@/components/MonacoEditor/monaco");
    if (disposed) return;
    if (resolvedLanguage.value === "vue-sfc") {
      const [{ registerVueSfcLanguage }, { getCatalogTagNames }] = await Promise.all([
        import("@/components/designer/online/editor/vueSfcLanguage"),
        import("@/components/designer/online/componentsCatalog")
      ]);
      if (disposed) return;
      registerVueSfcLanguage(getCatalogTagNames());
    } else {
      await ensureJsonTokenizer(monaco);
      if (disposed) return;
    }
    lines.value = render(props.code, resolvedLanguage.value, monaco);
  } catch (e) {
    // 高亮失败时保持纯文本渲染，不影响阅读
    console.warn("[OnlineCompGuide] 代码高亮不可用:", e);
  }
});

onBeforeUnmount(() => {
  disposed = true;
});

async function copy() {
  try {
    await navigator.clipboard.writeText(props.code);
    ElMessage.success("已复制");
  } catch {
    ElMessage.warning("复制失败，请手动选择文本复制");
  }
}
</script>

<style scoped lang="scss">
.online-code-block {
  --cb-bg: #fafafa;
  --cb-head-bg: #f5f7fa;
  --cb-border: var(--el-border-color-lighter);
  --cb-text: #303133;
  --cb-muted: #909399;
  --cb-tag-html: #800000;
  --cb-tag-component: #267f99;
  --cb-tag-unknown: #b26a00;
  --cb-directive: #af00db;
  --cb-modifier: #795e26;
  --cb-attr-name: #e50000;
  --cb-attr-value: #0000ff;
  --cb-interpolation: #800000;
  --cb-keyword: #af00db;
  --cb-keyword-control: #af00db;
  --cb-constant: #0000ff;
  --cb-function: #795e26;
  --cb-type: #267f99;
  --cb-identifier: #001080;
  --cb-string: #a31515;
  --cb-number: #098658;
  --cb-comment: #008000;
  --cb-operator: #303133;
  --cb-json-key: #0451a5;
  --cb-delimiter: #303133;

  border: 1px solid var(--cb-border);
  border-radius: 6px;
  overflow: hidden;
  background: var(--cb-bg);

  .cb-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 10px;
    background: var(--cb-head-bg);
    border-bottom: 1px solid var(--cb-border);
  }

  .cb-title {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    font-weight: 600;
    color: var(--el-text-color-regular);
  }

  .cb-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--el-color-primary);
  }

  .cb-head__right {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }

  .cb-badge {
    padding: 0 6px;
    border-radius: 8px;
    background: var(--el-color-primary-light-9);
    font-size: 11px;
    line-height: 16px;
    color: var(--el-color-primary);
  }

  .cb-lines {
    font-size: 11px;
    color: var(--el-text-color-secondary);
  }

  .cb-body {
    position: relative;
  }

  .cb-pre {
    margin: 0;
    padding: 10px 12px;
    overflow: auto;
    font-family: Consolas, Monaco, "Courier New", monospace;
    font-size: 12px;
    line-height: 1.65;
    color: var(--cb-text);
    white-space: pre;
    tab-size: 2;
  }

  .cb-line {
    display: block;
    min-height: 1.65em;
  }

  .cb-toggle {
    padding: 4px 0;
    border-top: 1px dashed var(--cb-border);
    background: var(--cb-head-bg);
    font-size: 12px;
    color: var(--el-color-primary);
    text-align: center;
    cursor: pointer;

    &:hover {
      background: var(--el-color-primary-light-9);
    }
  }

  // 亮色 token 配色（贴近 VS Code Light+）
  .tk-tag-html {
    color: var(--cb-tag-html);
  }
  .tk-tag-component {
    color: var(--cb-tag-component);
    font-weight: 600;
  }
  .tk-tag-component-unknown {
    color: var(--cb-tag-unknown);
    font-style: italic;
  }
  .tk-tag-delimiter {
    color: var(--cb-tag-html);
  }
  .tk-directive {
    color: var(--cb-directive);
  }
  .tk-directive-modifier {
    color: var(--cb-modifier);
  }
  .tk-attribute-name {
    color: var(--cb-attr-name);
  }
  .tk-attribute-value {
    color: var(--cb-attr-value);
  }
  .tk-delimiter-interpolation {
    color: var(--cb-interpolation);
    font-weight: 600;
  }
  .tk-keyword {
    color: var(--cb-keyword);
  }
  .tk-keyword-control {
    color: var(--cb-keyword-control);
  }
  .tk-constant-language {
    color: var(--cb-constant);
  }
  .tk-identifier-function {
    color: var(--cb-function);
  }
  .tk-type-identifier {
    color: var(--cb-type);
  }
  .tk-identifier {
    color: var(--cb-identifier);
  }
  .tk-string,
  .tk-string-quote,
  .tk-string-escape {
    color: var(--cb-string);
  }
  .tk-string-invalid {
    color: #f56c6c;
  }
  .tk-number,
  .tk-number-float,
  .tk-number-hex {
    color: var(--cb-number);
  }
  .tk-comment {
    color: var(--cb-comment);
    font-style: italic;
  }
  .tk-operator {
    color: var(--cb-operator);
  }
  .tk-operators {
    color: var(--cb-operator);
  }
  // JSON（Monaco 内置扫描器：键、字符串值、标点分色）
  .tk-string-key {
    color: var(--cb-json-key);
  }
  .tk-string-value {
    color: var(--cb-string);
  }
  .tk-delimiter,
  .tk-delimiter-bracket,
  .tk-delimiter-array,
  .tk-delimiter-colon,
  .tk-delimiter-comma {
    color: var(--cb-delimiter);
  }
  .tk-comment-block,
  .tk-comment-line {
    color: var(--cb-comment);
    font-style: italic;
  }
  // vue-sfc：样式块选择器与 JS 词法补充
  .tk-css-class,
  .tk-css-pseudo,
  .tk-css-tag {
    color: var(--cb-tag-html);
  }
  .tk-css-variable,
  .tk-variable,
  .tk-variable-predefined,
  .tk-variable-language {
    color: var(--cb-identifier);
  }
  .tk-css-function {
    color: var(--cb-function);
  }
  .tk-text,
  .tk-plain {
    color: inherit;
  }
}
</style>

<style lang="scss">
/* 暗色配色单独用全局块覆盖（scoped 无法选中 html.dark 祖先） */
html.dark .online-code-block {
  --cb-bg: #1e1e1e;
  --cb-head-bg: #252526;
  --cb-border: #3c3c3c;
  --cb-text: #d4d4d4;
  --cb-muted: #9d9d9d;
  --cb-tag-html: #569cd6;
  --cb-tag-component: #4ec9b0;
  --cb-tag-unknown: #ce9178;
  --cb-directive: #c586c0;
  --cb-modifier: #dcdcaa;
  --cb-attr-name: #9cdcfe;
  --cb-attr-value: #ce9178;
  --cb-interpolation: #d4d4d4;
  --cb-keyword: #569cd6;
  --cb-keyword-control: #c586c0;
  --cb-constant: #569cd6;
  --cb-function: #dcdcaa;
  --cb-type: #4ec9b0;
  --cb-identifier: #9cdcfe;
  --cb-string: #ce9178;
  --cb-number: #b5cea8;
  --cb-comment: #6a9955;
  --cb-operator: #d4d4d4;
  --cb-json-key: #9cdcfe;
  --cb-delimiter: #d4d4d4;
}
</style>
