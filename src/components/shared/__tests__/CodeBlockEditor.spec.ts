// @vitest-environment jsdom
/**
 * 可编辑代码块单测：输入上抛、输入法组词期间不高亮重排、禁用回落只读、超长降级。
 */
import { afterEach, describe, expect, it } from "vitest";
import { createApp, h, nextTick, ref } from "vue";
import CodeBlockEditor from "../CodeBlockEditor.vue";
import { MAX_HIGHLIGHT_CHARS } from "../codeBlockHighlight";

const cleanups: Array<() => void> = [];

afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
});

function mountEditor(initial: string, extra: Record<string, any> = {}) {
  const model = ref(initial);
  const el = document.createElement("div");
  document.body.appendChild(el);
  const app = createApp({
    render: () =>
      h(CodeBlockEditor, {
        language: "javascript",
        ...extra,
        modelValue: model.value,
        "onUpdate:modelValue": (value: string) => {
          model.value = value;
        }
      })
  });
  app.mount(el);
  cleanups.push(() => {
    app.unmount();
    el.remove();
  });
  return { el, model, app };
}

/** 等待防抖高亮（30ms）与下一轮渲染 */
async function flushHighlight() {
  await nextTick();
  await new Promise(resolve => setTimeout(resolve, 60));
  await nextTick();
}

function queryTextarea(el: HTMLElement) {
  return el.querySelector<HTMLTextAreaElement>(".openloom-code-editor-input");
}

function queryHighlight(el: HTMLElement) {
  return el.querySelector<HTMLElement>(".openloom-code-editor-highlight");
}

describe("CodeBlockEditor", () => {
  it("输入时向上抛出完整文本并对齐高亮层", async () => {
    const { el, model } = mountEditor("SELECT 1");
    const textarea = queryTextarea(el)!;
    expect(textarea).toBeTruthy();

    textarea.value = "SELECT 2";
    textarea.dispatchEvent(new Event("input"));
    await flushHighlight();

    expect(model.value).toBe("SELECT 2");
    expect(queryHighlight(el)!.textContent).toBe("SELECT 2");
  });

  it("输入法组词期间保持旧高亮，上屏后立即对齐", async () => {
    const { el, model } = mountEditor("SELECT 1");
    const textarea = queryTextarea(el)!;
    await flushHighlight();
    const highlight = queryHighlight(el)!;
    expect(highlight.textContent).toBe("SELECT 1");

    textarea.dispatchEvent(new Event("compositionstart"));
    textarea.value = "SELECT 12";
    textarea.dispatchEvent(new Event("input"));
    await flushHighlight();
    expect(model.value).toBe("SELECT 12");
    expect(highlight.textContent).toBe("SELECT 1");

    textarea.dispatchEvent(new Event("compositionend"));
    await flushHighlight();
    expect(highlight.textContent).toBe("SELECT 12");
  });

  it("禁用时不渲染输入框，复制按钮不可点", async () => {
    const { el } = mountEditor("SELECT 1", { disabled: true });
    await flushHighlight();

    expect(queryTextarea(el)).toBeNull();
    const copyButton = Array.from(el.querySelectorAll("button")).find(button => button.textContent?.includes("复制"));
    expect(copyButton).toBeTruthy();
    expect(copyButton!.disabled).toBe(true);
  });

  it("超长文本降级为纯文本并提示", async () => {
    const { el } = mountEditor("a".repeat(MAX_HIGHLIGHT_CHARS + 1));
    await flushHighlight();

    expect(el.querySelector(".openloom-code-editor-tip")!.textContent).toContain("已暂停高亮");
    expect(queryTextarea(el)!.classList.contains("is-plain")).toBe(true);
    expect(queryHighlight(el)!.querySelector(".token")).toBeNull();
  });
});
