// @vitest-environment jsdom
/**
 * 双端文件预览容器契约单测。
 *
 * 两端容器承担同一套降级契约：以后端签发地址渲染 iframe、加载完成前保持加载态、
 * 超时判失败并给出下载/重试入口、重试重建 iframe 并重新计时、关闭后不残留计时器。
 * UI 库组件以桩替身注册，只验证容器自身逻辑，不依赖 Element Plus / Vant 内部实现。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp, h, nextTick, reactive } from "vue";
import FilePreviewDialog from "../form/FilePreviewDialog.vue";
import MobileFilePreviewPopup from "../mobile/MobileFilePreviewPopup.vue";

const URL_A = "https://preview.example.com:8012/onlinePreview?url=aaa&officePreviewType=pdf";
const URL_B = "https://preview.example.com:8012/onlinePreview?url=bbb&officePreviewType=pdf";
const DOWNLOAD = "https://biz.example.com/api/common/file?id=1&attachment=true";
const LOAD_TIMEOUT = 90000;

/** 透传插槽与 attrs 的通用桩，class / onClick 由 attrs 自动落到真实 DOM */
const passthrough = (tag: string, cls?: string) => ({
  inheritAttrs: false,
  setup(_: any, { slots, attrs }: any) {
    return () => h(tag, { ...attrs, class: [cls, attrs.class] }, slots.default?.());
  }
});

const DialogStub = {
  name: "DialogStub",
  props: ["modelValue"],
  setup(props: any, { slots }: any) {
    return () =>
      h("div", { class: "dialog-stub", "data-visible": String(props.modelValue) }, [
        slots.header?.(),
        slots.default?.()
      ]);
  }
};

const PopupStub = {
  name: "PopupStub",
  props: ["show"],
  setup(props: any, { slots }: any) {
    return () => h("div", { class: "popup-stub", "data-visible": String(props.show) }, slots.default?.());
  }
};

const cleanups: Array<() => void> = [];

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

interface Harness {
  el: HTMLElement;
  state: { visible: boolean; url: string; fileName: string; downloadUrl: string };
}

function mount(component: any, initialUrl = URL_A): Harness {
  const state = reactive({ visible: true, url: initialUrl, fileName: "季度报告.xlsx", downloadUrl: DOWNLOAD });
  const el = document.createElement("div");
  document.body.appendChild(el);
  const app = createApp({
    setup() {
      return () =>
        h(component, {
          modelValue: state.visible,
          "onUpdate:modelValue": (val: boolean) => (state.visible = val),
          url: state.url,
          fileName: state.fileName,
          downloadUrl: state.downloadUrl
        });
    }
  });
  app.directive("loading", {});
  app.component("el-dialog", DialogStub);
  app.component("van-popup", PopupStub);
  app.component("el-tooltip", passthrough("div"));
  app.component("el-button", passthrough("button"));
  app.component("van-button", passthrough("button"));
  app.component("el-empty", passthrough("div", "empty-stub"));
  app.component("van-empty", passthrough("div", "empty-stub"));
  app.component("van-icon", passthrough("i"));
  app.component("van-loading", passthrough("div", "loading-stub"));
  app.mount(el);
  cleanups.push(() => {
    app.unmount();
    el.remove();
  });
  return { el, state };
}

function buttonByText(el: HTMLElement, text: string): HTMLButtonElement {
  const found = Array.from(el.querySelectorAll("button")).find(b => (b.textContent || "").trim() === text);
  if (!found) throw new Error(`未找到文案为「${text}」的按钮`);
  return found as HTMLButtonElement;
}

const cases = [
  ["PC 弹窗", FilePreviewDialog, ".file-preview-frame", ".file-preview-title"],
  ["移动端弹层", MobileFilePreviewPopup, ".m-file-preview-frame", ".m-file-preview-title"]
] as const;

describe.each(cases)("%s（预览容器契约）", (_name, component, frameSel, titleSel) => {
  it("打开时以后端签发地址渲染 iframe，并展示文件名", async () => {
    const { el } = mount(component);
    await nextTick();
    expect(el.querySelector<HTMLIFrameElement>(frameSel)!.getAttribute("src")).toBe(URL_A);
    expect(el.querySelector(titleSel)!.textContent).toBe("季度报告.xlsx");
    expect(el.querySelector(".empty-stub")).toBeNull();
  });

  it("加载完成后不再判失败", async () => {
    const { el } = mount(component);
    await nextTick();
    el.querySelector(frameSel)!.dispatchEvent(new Event("load"));
    await nextTick();
    vi.advanceTimersByTime(LOAD_TIMEOUT + 1000);
    await nextTick();
    expect(el.querySelector(".empty-stub")).toBeNull();
    expect(el.querySelector(frameSel)).toBeTruthy();
  });

  it("超时未加载完成判为失败，撤下 iframe 并给出下载与重试", async () => {
    const { el } = mount(component);
    await nextTick();
    vi.advanceTimersByTime(LOAD_TIMEOUT);
    await nextTick();
    expect(el.querySelector(".empty-stub")).toBeTruthy();
    expect(el.querySelector(frameSel)).toBeNull();
    expect(buttonByText(el, "下载文件")).toBeTruthy();
    expect(buttonByText(el, "重试")).toBeTruthy();
  });

  it("重试重建 iframe 并重新计时", async () => {
    const { el } = mount(component);
    await nextTick();
    vi.advanceTimersByTime(LOAD_TIMEOUT);
    await nextTick();
    const before = el.querySelector(frameSel);
    buttonByText(el, "重试").click();
    await nextTick();
    const after = el.querySelector<HTMLIFrameElement>(frameSel)!;
    expect(after).toBeTruthy();
    expect(after).not.toBe(before);
    expect(after.getAttribute("src")).toBe(URL_A);
    expect(el.querySelector(".empty-stub")).toBeNull();
    vi.advanceTimersByTime(LOAD_TIMEOUT);
    await nextTick();
    expect(el.querySelector(".empty-stub")).toBeTruthy();
  });

  it("失败后可直接下载原文件兜底", async () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null as any);
    const { el } = mount(component);
    await nextTick();
    vi.advanceTimersByTime(LOAD_TIMEOUT);
    await nextTick();
    buttonByText(el, "下载文件").click();
    expect(open).toHaveBeenCalledWith(DOWNLOAD, "_blank");
  });

  it("换一个文件重新回到加载态", async () => {
    const { el, state } = mount(component);
    await nextTick();
    vi.advanceTimersByTime(LOAD_TIMEOUT);
    await nextTick();
    expect(el.querySelector(".empty-stub")).toBeTruthy();
    state.url = URL_B;
    await nextTick();
    expect(el.querySelector(".empty-stub")).toBeNull();
    expect(el.querySelector<HTMLIFrameElement>(frameSel)!.getAttribute("src")).toBe(URL_B);
  });

  it("关闭后不再计时，重新打开才重新计时", async () => {
    const { el, state } = mount(component);
    await nextTick();
    state.visible = false;
    await nextTick();
    vi.advanceTimersByTime(LOAD_TIMEOUT);
    await nextTick();
    expect(el.querySelector(".empty-stub")).toBeNull();
    state.visible = true;
    await nextTick();
    vi.advanceTimersByTime(LOAD_TIMEOUT);
    await nextTick();
    expect(el.querySelector(".empty-stub")).toBeTruthy();
  });

  it("卸载后推进时间不残留计时器", async () => {
    const { el } = mount(component);
    await nextTick();
    cleanups.pop()!();
    vi.advanceTimersByTime(LOAD_TIMEOUT * 2);
    expect(el.querySelector(frameSel)).toBeNull();
  });
});