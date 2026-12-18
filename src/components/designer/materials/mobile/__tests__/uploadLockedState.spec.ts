// @vitest-environment jsdom
/**
 * 移动端上传物料锁定态单测：Vant 的 disabled 只管文件选择，不隐藏删除按钮与上传按钮，
 * 因此只读 / 禁用 / 表单级禁用时必须由渲染器显式关闭 deletable 与 showUpload；
 * 预览按 PC 口径：只读可预览/下载，禁用不可。非图片文件走后端签发的站内预览。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computed, createApp, h, nextTick, provide } from "vue";
import { Field } from "vant";

const previewState = { enabled: true };
const fetchPreviewUrl = vi.fn(async (..._args: any[]) => "https://preview.example.com/onlinePreview?url=abc&officePreviewType=image");
vi.mock("@/utils/filePreview", () => ({
  isPreviewEnabled: () => Promise.resolve(previewState.enabled),
  fetchPreviewUrl: (...args: any[]) => fetchPreviewUrl(...args),
  PREVIEW_DISABLED_TIP: "文件在线预览未启用，请联系管理员配置预览服务"
}));

import UploadRenderer from "../UploadRenderer.vue";
import ImageUploadRenderer from "../ImageUploadRenderer.vue";
import { FORM_DISABLED_KEY } from "../../formContext";
import type { ComponentSchema } from "../../../types";

const cleanups: Array<() => void> = [];

beforeEach(() => {
  previewState.enabled = true;
  fetchPreviewUrl.mockClear();
});

afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
  vi.restoreAllMocks();
});

/** 只记录 v-bind 结果的上传器桩，避免测试触发真实上传链路；附带一个模拟点击预览的按钮 */
const UploaderStub = {
  inheritAttrs: false,
  props: ["modelValue", "disabled", "deletable", "showUpload", "maxCount"],
  emits: ["clickPreview"],
  setup(props: any, { emit }: any) {
    return () =>
      h(
        "div",
        {
          class: "uploader-stub",
          "data-disabled": String(props.disabled),
          "data-deletable": String(props.deletable),
          "data-show-upload": String(props.showUpload)
        },
        [
          h("button", {
            class: "emit-preview",
            onClick: () =>
              emit(
                "clickPreview",
                { id: "f1", url: "http://example.com/a.pdf", file: { name: "a.pdf" }, status: "done" },
                { name: "upload", index: 0 }
              )
          })
        ]
      );
  }
};

/** 弹层桩：只记录显隐，不渲染内部 iframe，避免测试触发真实预览加载 */
const PopupStub = {
  props: ["show"],
  setup(props: any) {
    return () => h("div", { class: "popup-stub", "data-show": String(props.show) });
  }
};

/** 透传桩：预览弹层内部组件在 render 顶层即被解析，不注册会产生解析告警 */
const PassthroughStub = {
  inheritAttrs: false,
  setup(_: any, { slots, attrs }: any) {
    return () => h("div", attrs, slots.default?.());
  }
};

function mountRenderer(
  renderer: any,
  schemaProps: Record<string, any>,
  options: { mode?: "design" | "preview" | "render"; formDisabled?: boolean } = {}
) {
  const schema = {
    id: "upload-1",
    type: "upload",
    label: "附件",
    field: "upload",
    input: true,
    props: { ...schemaProps },
    children: []
  } as unknown as ComponentSchema;

  const el = document.createElement("div");
  document.body.appendChild(el);
  const app = createApp({
    setup() {
      provide(FORM_DISABLED_KEY, computed(() => options.formDisabled === true));
      return () => h(renderer, { schema, mode: options.mode ?? "render", modelValue: [], eventHandlers: {} });
    }
  });
  app.component("van-field", Field);
  app.component("van-uploader", UploaderStub);
  app.component("van-popup", PopupStub);
  app.component("van-icon", PassthroughStub);
  app.component("van-button", PassthroughStub);
  app.component("van-loading", PassthroughStub);
  app.component("van-empty", PassthroughStub);
  app.mount(el);
  cleanups.push(() => {
    app.unmount();
    el.remove();
  });
  return el;
}

const renderers = [
  ["文件上传", UploadRenderer],
  ["图片上传", ImageUploadRenderer]
] as const;

describe.each(renderers)("%s（移动端锁定态）", (_name, renderer) => {
  it("可编辑：允许删除与上传", async () => {
    const el = mountRenderer(renderer, {});
    await nextTick();
    const stub = el.querySelector(".uploader-stub")!;
    expect(stub.getAttribute("data-disabled")).toBe("false");
    expect(stub.getAttribute("data-deletable")).toBe("true");
    expect(stub.getAttribute("data-show-upload")).toBe("true");
    expect(el.querySelector(".van-field--disabled")).toBeNull();
  });

  it("只读：关闭删除与上传，仅保留预览", async () => {
    const el = mountRenderer(renderer, { readonly: true });
    await nextTick();
    const stub = el.querySelector(".uploader-stub")!;
    expect(stub.getAttribute("data-disabled")).toBe("true");
    expect(stub.getAttribute("data-deletable")).toBe("false");
    expect(stub.getAttribute("data-show-upload")).toBe("false");
  });

  it("禁用：关闭删除与上传，标签随 van-field 灰化", async () => {
    const el = mountRenderer(renderer, { disabled: true });
    await nextTick();
    const stub = el.querySelector(".uploader-stub")!;
    expect(stub.getAttribute("data-deletable")).toBe("false");
    expect(stub.getAttribute("data-show-upload")).toBe("false");
    expect(el.querySelector(".van-field--disabled")).toBeTruthy();
  });

  it("只读不灰化标签（只读与禁用语义分离）", async () => {
    const el = mountRenderer(renderer, { readonly: true });
    await nextTick();
    expect(el.querySelector(".van-field--disabled")).toBeNull();
  });

  it("表单级禁用：关闭删除与上传，标签随 van-field 灰化", async () => {
    const el = mountRenderer(renderer, {}, { formDisabled: true });
    await nextTick();
    const stub = el.querySelector(".uploader-stub")!;
    expect(stub.getAttribute("data-deletable")).toBe("false");
    expect(stub.getAttribute("data-show-upload")).toBe("false");
    expect(el.querySelector(".van-field--disabled")).toBeTruthy();
  });

  it("设计态：保留删除与上传入口供画布展示", async () => {
    const el = mountRenderer(renderer, {}, { mode: "design" });
    await nextTick();
    const stub = el.querySelector(".uploader-stub")!;
    expect(stub.getAttribute("data-deletable")).toBe("true");
    expect(stub.getAttribute("data-show-upload")).toBe("true");
  });

  it("只读：非图片文件仍可预览，走后端签发地址与站内弹层", async () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null as any);
    const el = mountRenderer(renderer, { readonly: true });
    await nextTick();
    el.querySelector<HTMLButtonElement>(".emit-preview")!.click();
    await nextTick();
    await nextTick();
    expect(fetchPreviewUrl).toHaveBeenCalledWith("f1", null, "mobile");
    expect(el.querySelector(".popup-stub")!.getAttribute("data-show")).toBe("true");
    expect(open).not.toHaveBeenCalled();
  });

  it("预览未启用：点击不打开新窗口，也不签发地址", async () => {
    previewState.enabled = false;
    const open = vi.spyOn(window, "open").mockImplementation(() => null as any);
    const el = mountRenderer(renderer, { readonly: true });
    await nextTick();
    el.querySelector<HTMLButtonElement>(".emit-preview")!.click();
    await nextTick();
    expect(fetchPreviewUrl).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
    expect(el.querySelector(".popup-stub")!.getAttribute("data-show")).toBe("false");
  });

  it("禁用：点击预览不响应", async () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null as any);
    const el = mountRenderer(renderer, { disabled: true });
    await nextTick();
    el.querySelector<HTMLButtonElement>(".emit-preview")!.click();
    await nextTick();
    expect(fetchPreviewUrl).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it("表单级禁用：点击预览不响应", async () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null as any);
    const el = mountRenderer(renderer, {}, { formDisabled: true });
    await nextTick();
    el.querySelector<HTMLButtonElement>(".emit-preview")!.click();
    await nextTick();
    expect(fetchPreviewUrl).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });
});
