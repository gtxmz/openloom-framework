// @vitest-environment jsdom
/**
 * 代码块表单渲染器单测：表单字段骨架、取值口径、设计态与只读/禁用状态。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp, h, nextTick } from "vue";
import { ElFormItem } from "element-plus";
import CodeBlockRenderer from "../CodeBlockRenderer.vue";
import type { ComponentSchema } from "../../../types";

// 标签渲染器引入拖拽库，测试环境不需要装配拖拽能力，只保留标签文本
vi.mock("../../FormItemLabelRenderer.vue", async () => {
  const { defineComponent, h: createElement } = await import("vue");
  return {
    default: defineComponent({
      name: "FormItemLabelRenderer",
      props: { label: String },
      setup(props) {
        return () => createElement("span", props.label);
      }
    })
  };
});

const cleanups: Array<() => void> = [];

afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
});

function mountRenderer(
  schemaProps: Record<string, any>,
  options: {
    mode?: "design" | "preview" | "render";
    modelValue?: any;
    input?: boolean;
    onUpdate?: (value: string) => void;
  } = {}
) {
  const schema = {
    id: "code-block-1",
    type: "codeBlock",
    label: "代码块",
    field: "codeBlock",
    input: options.input ?? true,
    props: { language: "sql", ...schemaProps },
    children: []
  } as unknown as ComponentSchema;

  const el = document.createElement("div");
  document.body.appendChild(el);
  const app = createApp({
    render: () =>
      h(CodeBlockRenderer, {
        schema,
        mode: options.mode ?? "render",
        modelValue: options.modelValue,
        "onUpdate:modelValue": options.onUpdate
      })
  });
  app.component("ElFormItem", ElFormItem);
  app.mount(el);
  cleanups.push(() => {
    app.unmount();
    el.remove();
  });
  return el;
}

function hasPlainStyle(el: HTMLElement) {
  return Boolean(el.querySelector(".openloom-code-block.is-plain"));
}

describe("CodeBlockRenderer（PC 表单）", () => {
  it("表单字段渲染 el-form-item 且带标签", async () => {
    const el = mountRenderer({});
    await nextTick();
    const formItem = el.querySelector(".el-form-item");
    expect(formItem).toBeTruthy();
    expect(formItem!.textContent).toContain("代码块");
  });

  it("非表单字段不渲染 el-form-item", async () => {
    const el = mountRenderer({}, { input: false });
    await nextTick();
    expect(el.querySelector(".el-form-item")).toBeNull();
  });

  it("modelValue 优先，不再读取 props.content", async () => {
    const el = mountRenderer({ content: "SELECT 1" }, { modelValue: "SELECT 2" });
    await nextTick();
    expect(el.textContent).toContain("SELECT 2");
    expect(el.textContent).not.toContain("SELECT 1");
  });

  it("required 呈现必填标记", async () => {
    const el = mountRenderer({ required: true });
    await nextTick();
    expect(el.querySelector(".el-form-item")!.classList.contains("is-required")).toBe(true);
  });

  it("运行态可编辑渲染输入框，并在输入时上抛值", async () => {
    const updates: string[] = [];
    const el = mountRenderer({}, { modelValue: "SELECT 1", onUpdate: value => updates.push(value) });
    await nextTick();
    const textarea = el.querySelector<HTMLTextAreaElement>("textarea");
    expect(textarea).toBeTruthy();
    expect(textarea!.value).toBe("SELECT 1");

    textarea!.value = "SELECT 2";
    textarea!.dispatchEvent(new Event("input"));
    expect(updates).toEqual(["SELECT 2"]);
  });

  it("设计态不生成输入框", async () => {
    const el = mountRenderer({}, { mode: "design", modelValue: "SELECT 1" });
    await nextTick();
    expect(el.querySelector("textarea")).toBeNull();
  });

  it("只读：不生成输入框且不置灰", async () => {
    const el = mountRenderer({ readonly: true }, { modelValue: "SELECT 1" });
    await nextTick();
    expect(el.querySelector("textarea")).toBeNull();
    expect(hasPlainStyle(el)).toBe(false);
  });

  it("禁用：不生成输入框且整体置灰", async () => {
    const el = mountRenderer({ disabled: true }, { modelValue: "SELECT 1" });
    await nextTick();
    expect(el.querySelector("textarea")).toBeNull();
    expect(hasPlainStyle(el)).toBe(true);
  });

  it("设计态空值渲染占位文案", async () => {
    const el = mountRenderer({}, { mode: "design", modelValue: "" });
    await nextTick();
    expect(el.querySelector(".openloom-code-block-placeholder")!.textContent).toContain("请输入代码");
  });
});
