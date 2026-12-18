/**
 * 代码块高亮管线（只读层与编辑层共用）
 *
 * <p>职责：语言归一 → 按需加载语法 → 生成高亮 HTML。只读渲染无需防抖；
 * 编辑态输入传 `debounceDelay`，并可在输入法组词期间 `pauseHighlight()` 暂停重算。</p>
 */
import { computed, getCurrentInstance, onBeforeUnmount, ref, watch, type ComputedRef, type Ref } from "vue";
import { Prism, getGrammar } from "./prismRuntime";
import { isLanguageLoaded, loadLanguageModule, normalizeLanguage, PLAIN_LANGUAGE } from "./codeBlockLanguages";

/** 超过该字符数不再高亮（避免长文本重复分词卡顿） */
export const MAX_HIGHLIGHT_CHARS = 100000;

/** 纯文本降级：Prism 的 encode 在字符串入参时输出字符串，这里收窄类型供 v-html 使用 */
function encodePlain(code: string): string {
  return Prism.util.encode(code) as string;
}

export interface UsePrismHighlightOptions {
  /** 源文本变更后的重算延迟（毫秒），用于编辑态；默认 0 表示同步 */
  debounceDelay?: number;
  /** 超长降级阈值，默认 {@link MAX_HIGHLIGHT_CHARS} */
  maxChars?: number;
}

export interface PrismHighlight {
  /** 高亮后的 HTML（内容与语言不同步时为上一次结果） */
  highlighted: ComputedRef<string>;
  /** 是否因超长而降级为纯文本（手动 forceHighlight 后为 false） */
  degraded: ComputedRef<boolean>;
  /** 归一后的语言 id */
  normalizedLanguage: ComputedRef<string>;
  /** 当前语言语法是否就绪 */
  languageReady: ComputedRef<boolean>;
  /** 暂停重算（输入法组词期间），暂停时高亮层保持旧内容 */
  pauseHighlight: () => void;
  /** 恢复重算并立即对齐最新文本 */
  resumeHighlight: () => void;
  /** 超长文本下强制高亮一次（只读层提供「高亮显示」按钮） */
  forceHighlight: () => void;
}

/**
 * @param source 待高亮文本（编辑态通常是 v-model 的值）
 * @param language 语言标识，可为别名
 */
export function usePrismHighlight(
  source: Ref<string | undefined>,
  language: Ref<string | undefined>,
  options: UsePrismHighlightOptions = {}
): PrismHighlight {
  const debounceDelay = options.debounceDelay ?? 0;
  const maxChars = options.maxChars ?? MAX_HIGHLIGHT_CHARS;

  const normalizedLanguage = computed(() => normalizeLanguage(language.value));
  /** 语法 chunk 到位后自增，驱动 highlighted 重算 */
  const grammarVersion = ref(0);
  const paused = ref(false);
  const forced = ref(false);
  /** 参与高亮的文本：编辑态由防抖延迟同步，保证输入时不逐字符重排 */
  const rendered = ref(source.value ?? "");

  let timer: ReturnType<typeof setTimeout> | undefined;
  const warnedLanguages = new Set<string>();

  const flush = () => {
    const next = source.value ?? "";
    if (rendered.value !== next) rendered.value = next;
  };

  const cancelTimer = () => {
    if (timer) {
      clearTimeout(timer);
      timer = undefined;
    }
  };

  watch(source, value => {
    if (paused.value) return;
    const next = value ?? "";
    if (debounceDelay <= 0) {
      cancelTimer();
      rendered.value = next;
      return;
    }
    cancelTimer();
    timer = setTimeout(() => {
      timer = undefined;
      rendered.value = next;
    }, debounceDelay);
  });

  watch(
    normalizedLanguage,
    async lang => {
      if (lang === PLAIN_LANGUAGE || isLanguageLoaded(lang)) return;
      try {
        await loadLanguageModule(lang);
        grammarVersion.value += 1;
      } catch (error) {
        if (!warnedLanguages.has(lang)) {
          warnedLanguages.add(lang);
          console.warn(`[openloom-code-block] 语言 ${lang} 语法加载失败，已回退纯文本`, error);
        }
      }
    },
    { immediate: true }
  );

  const overflow = computed(() => (source.value ?? "").length > maxChars);

  const degraded = computed(() => overflow.value && !forced.value);

  const languageReady = computed(() => {
    void grammarVersion.value;
    const lang = normalizedLanguage.value;
    return lang !== PLAIN_LANGUAGE && isLanguageLoaded(lang);
  });

  const highlighted = computed(() => {
    const code = rendered.value ?? "";
    if (degraded.value) return encodePlain(code);
    void grammarVersion.value;
    const lang = normalizedLanguage.value;
    const grammar = lang === PLAIN_LANGUAGE ? undefined : getGrammar(lang);
    if (!grammar) return encodePlain(code);
    return Prism.highlight(code, grammar, lang);
  });

  const pauseHighlight = () => {
    paused.value = true;
    cancelTimer();
  };

  const resumeHighlight = () => {
    paused.value = false;
    cancelTimer();
    flush();
  };

  const forceHighlight = () => {
    forced.value = true;
  };

  if (getCurrentInstance()) {
    onBeforeUnmount(cancelTimer);
  }

  return { highlighted, degraded, normalizedLanguage, languageReady, pauseHighlight, resumeHighlight, forceHighlight };
}
