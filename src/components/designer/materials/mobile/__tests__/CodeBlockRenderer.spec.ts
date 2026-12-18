// @vitest-environment jsdom
/**
 * 移动端代码块表单渲染器单测：设计态、只读/禁用状态、必填标记与值上抛。
 */
import { afterEach, describe, expect, it } from "vitest";
import { createApp, h, nextTick } from "vue";
import { Field } from "vant";
import CodeBlockRenderer from "../CodeBlockRenderer.vue";
import type { ComponentSchema } from "../../../types";

const cleanups: Array<() => void> = [];

afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
});

function mountRenderer(
  schemaProps: Record<string, any>,
  options: { mode?: "design" | "preview" | "render"; modelValue?: any; onUpdate?: (value: string) => void } = {}
) {
  const schema = {
    id: "code-block-1",
    type: "codeBlock",
    label: "代码块",
    field: "codeBlock",
    input: true,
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
        eventHandlers: {},
        "onUpdate:modelValue": options.onUpdate
      })
  });
  app.component("van-field", Field);
  app.mount(el);
  cleanups.push(() => {
    app.unmount();
    el.remove();
  });
  return el;
}

describe("CodeBlockRenderer（移动端表单）", () => {
  it("设计态不生成输入框", async () => {
    const el = mountRenderer({}, { mode: "design", modelValue: "SELECT 1" });
    await nextTick();
    expect(el.querySelector("textarea")).toBeNull();
  });

  it("禁用：不生成输入框", async () => {
    const el = mountRenderer({ disabled: true }, { modelValue: "SELECT 1" });
    await nextTick();
    expect(el.querySelector("textarea")).toBeNull();
  });

  it("只读：不生成输入框且不置灰", async () => {
    const el = mountRenderer({ readonly: true }, { modelValue: "SELECT 1" });
    await nextTick();
    expect(el.querySelector("textarea")).toBeNull();
    expect(el.querySelector(".openloom-code-block.is-plain")).toBeNull();
  });

  it("required 时 van-field 带必填标记", async () => {
    const el = mountRenderer({ required: true });
    await nextTick();
    expect(el.querySelector(".van-field__label--required")).toBeTruthy();
  });

  it("可编辑态出现输入框，输入时上抛值", async () => {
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

  it("设计态空值渲染占位文案", async () => {
    const el = mountRenderer({}, { mode: "design", modelValue: "" });
    await nextTick();
    expect(el.querySelector(".openloom-code-block-placeholder")!.textContent).toContain("请输入代码");
  });

  it("标签宽度与对齐不在字段层覆盖，随 van-form 继承", async () => {
    const seen: Array<{ labelWidth?: any; labelAlign?: any }> = [];
    const StubField = {
      inheritAttrs: false,
      props: ["labelWidth", "labelAlign"],
      setup(props: any, { slots }: any) {
        seen.push({ labelWidth: props.labelWidth, labelAlign: props.labelAlign });
        return () => h("div", slots.input ? slots.input() : []);
      }
    };
    const schema = {
      id: "code-block-1",
      type: "codeBlock",
      label: "SQL 原文",
      field: "codeBlock",
      input: true,
      props: { language: "sql" },
      children: []
    } as unknown as ComponentSchema;

    const el = document.createElement("div");
    document.body.appendChild(el);
    const app = createApp({
      render: () => h(CodeBlockRenderer, { schema, mode: "render", modelValue: "", eventHandlers: {} })
    });
    app.component("van-field", StubField);
    app.mount(el);
    cleanups.push(() => {
      app.unmount();
      el.remove();
    });
    await nextTick();

    expect(seen[0]).toEqual({ labelWidth: undefined, labelAlign: undefined });
  });
});
