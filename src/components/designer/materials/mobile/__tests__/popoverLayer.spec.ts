// @vitest-environment jsdom
/**
 * 气泡弹出弹层挂载回归测试：
 * 预览运行在 ElDialog 内，Vant 弹层若挂 body 会被 Element Plus 遮罩盖住（关闭对话框后弹层闪现一瞬）；
 * 预览时必须收纳进手机框并抬高 zIndex，真机运行时保持挂 body。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp, h, nextTick } from "vue";
import { Popover } from "vant";

// jsdom 无布局能力，popper 定位与断言无关，替换为空实现
vi.mock("@vant/popperjs", () => ({
  createPopper: () => ({ setOptions: () => undefined, destroy: () => undefined }),
  offsetModifier: {}
}));

import PopoverRenderer from "../PopoverRenderer.vue";
import { VANT_Z_INDEX } from "../vantLayer";
import type { ComponentSchema } from "../../../types";

const cleanups: Array<() => void> = [];

afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
  document.body.innerHTML = "";
});

const schema = {
  id: "popover1",
  type: "popover",
  label: "气泡弹出",
  props: { actions: [{ text: "选项一" }] },
  children: []
} as unknown as ComponentSchema;

function mountRenderer(parent?: HTMLElement) {
  const host = document.createElement("div");
  (parent ?? document.body).appendChild(host);
  const app = createApp(() => h(PopoverRenderer as any, { schema, mode: "preview" }));
  app.component("van-popover", Popover);
  app.mount(host);
  cleanups.push(() => app.unmount());
  return host;
}

async function openPopover(host: HTMLElement) {
  const wrapper = host.querySelector(".van-popover__wrapper") as HTMLElement | null;
  expect(wrapper, "触发区应渲染").toBeTruthy();
  wrapper!.click();
  await nextTick();
  await nextTick();
}

describe("移动端气泡弹出弹层挂载", () => {
  it("预览时收纳进手机框并抬高 zIndex", async () => {
    const frame = document.createElement("div");
    frame.className = "preview-content mobile-frame";
    document.body.appendChild(frame);
    const host = mountRenderer(frame);

    await openPopover(host);

    const popover = frame.querySelector<HTMLElement>(".van-popover");
    expect(popover, "弹层应挂载在手机框内").toBeTruthy();
    expect(popover!.style.zIndex).toBe(String(VANT_Z_INDEX));
  });

  it("真机运行（无预览手机框）时回退 body 挂载", async () => {
    const host = mountRenderer();

    await openPopover(host);

    const popover = document.querySelector<HTMLElement>(".van-popover");
    expect(popover, "弹层应已渲染").toBeTruthy();
    expect(popover!.parentElement).toBe(document.body);
  });
});