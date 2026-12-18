// @vitest-environment jsdom
/**
 * 宫格项徽标：
 * 1) 预览态 iconify / 自定义内容分支的默认插槽会跳过 Vant 内建图标，徽标必须由 van-badge 包裹渲染；
 * 2) 宫格暴露 setBadge / setDot / getBadge，供 api.callMethod 在 JS 中操作宫格项徽标（不写回 schema）。
 */
import { afterEach, describe, expect, it } from "vitest";
import { createApp, h, nextTick, ref } from "vue";
import { Badge, Grid, GridItem, Icon as VanIcon } from "vant";
import { addIcon } from "@iconify/vue/dist/offline";

import GridNavRenderer from "../GridNavRenderer.vue";
import GridItemRenderer from "../GridItemRenderer.vue";

addIcon("ep:home-filled", { body: '<path d="M0 0h24v24H0z"/>', width: 24, height: 24 });

const cleanups: Array<() => void> = [];

afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
});

function gridItemSchema(props: Record<string, any>): any {
  return { id: `gi-${props.text || "x"}`, type: "gridItem", props: { custom: false, ...props }, children: [] };
}

function gridNavSchema(items: any[]): any {
  return { id: "gn-1", type: "gridNav", props: { columnNum: 4, iconSize: 28, direction: "vertical" }, children: items };
}

function mountPreview(schema: any) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const rendererRef = ref<any>(null);
  const app = createApp({
    setup() {
      return () => h(GridNavRenderer, { schema, mode: "preview", eventHandlers: {}, ref: rendererRef });
    }
  });
  app.component("van-grid", Grid);
  app.component("van-grid-item", GridItem);
  app.component("van-badge", Badge);
  app.component("van-icon", VanIcon);
  app.mount(el);
  cleanups.push(() => {
    app.unmount();
    el.remove();
  });
  return { el, vm: rendererRef };
}

/** 读取宫格项内 Vant 徽标文本（无徽标返回 null） */
function badgeText(el: HTMLElement): string | null {
  const badge = el.querySelector(".van-badge");
  return badge ? (badge.textContent || "").trim() : null;
}

/** 设计态挂载（宫格项外观由 GridItemRenderer 渲染） */
function mountDesign(schema: any) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const app = createApp({
    setup() {
      return () => h(GridItemRenderer, { schema, mode: "design", eventHandlers: {} });
    }
  });
  app.component("van-badge", Badge);
  app.component("van-icon", VanIcon);
  app.mount(el);
  cleanups.push(() => {
    app.unmount();
    el.remove();
  });
  return el;
}

/** 读取徽标容器上的 CSS 变量（:style 落在 van-badge 根元素 .van-badge__wrapper 上，未设置返回 null） */
function badgeFontVar(el: HTMLElement): string | null {
  const wrapper = el.querySelector(".van-badge__wrapper") as HTMLElement | null;
  return wrapper ? wrapper.style.getPropertyValue("--van-badge-font-size") || null : null;
}

describe("宫格项徽标显示（预览态）", () => {
  it("iconify 图标宫格项：默认插槽内仍渲染徽标内容", async () => {
    const schema = gridNavSchema([gridItemSchema({ icon: "ep:home-filled", text: "首页", badge: "5" })]);
    const { el } = mountPreview(schema);
    await nextTick();
    expect(el.querySelector("svg")).toBeTruthy();
    expect(badgeText(el)).toBe("5");
  });

  it("自定义内容宫格项：徽标同样渲染", async () => {
    const schema = gridNavSchema([gridItemSchema({ custom: true, badge: "NEW", children: [] })]);
    const { el } = mountPreview(schema);
    await nextTick();
    expect(badgeText(el)).toBe("NEW");
  });

  it("红点模式：渲染红点而不是文本", async () => {
    const schema = gridNavSchema([gridItemSchema({ icon: "ep:home-filled", text: "首页", badge: "5", dot: true })]);
    const { el } = mountPreview(schema);
    await nextTick();
    expect(el.querySelector(".van-badge--dot")).toBeTruthy();
    expect(badgeText(el)).toBe("");
  });

  it("Vant 图标宫格项：徽标同样由 van-badge 渲染", async () => {
    const schema = gridNavSchema([gridItemSchema({ icon: "photo-o", text: "图片", badge: "3" })]);
    const { el } = mountPreview(schema);
    await nextTick();
    expect(badgeText(el)).toBe("3");
  });
});

describe("预览态内容与设计态同构", () => {
  it("非自定义内容项：挂 grid-item-flush（去掉 Vant 默认内边距）且文字走 grid-item-text", async () => {
    const schema = gridNavSchema([gridItemSchema({ icon: "ep:home-filled", text: "首页" })]);
    const { el } = mountPreview(schema);
    await nextTick();
    expect((el.querySelector(".van-grid-item") as HTMLElement).classList.contains("grid-item-flush")).toBe(true);
    expect(el.querySelector(".grid-item-text")!.textContent).toBe("首页");
    expect(el.querySelector(".van-grid-item__text")).toBeNull();
  });

  it("自定义内容项：保留 Vant 内容区默认内边距（不挂 grid-item-flush）", async () => {
    const schema = gridNavSchema([gridItemSchema({ custom: true, children: [] })]);
    const { el } = mountPreview(schema);
    await nextTick();
    expect((el.querySelector(".van-grid-item") as HTMLElement).classList.contains("grid-item-flush")).toBe(false);
  });

  it("徽标只包裹图标本体，文字在徽标之外（徽标位置不随文字宽度漂移）", async () => {
    const schema = gridNavSchema([gridItemSchema({ icon: "ep:home-filled", text: "首页", badge: "5" })]);
    const { el } = mountPreview(schema);
    await nextTick();
    const wrapper = el.querySelector(".van-badge__wrapper") as HTMLElement;
    expect(wrapper.querySelector("svg")).toBeTruthy();
    expect(wrapper.textContent).not.toContain("首页");
    const body = el.querySelector(".grid-item-icon-body") as HTMLElement;
    const texts = Array.from(body.children).filter(c => c.classList.contains("grid-item-text"));
    expect(texts.length).toBe(1);
    expect(texts[0].textContent).toBe("首页");
  });
});

describe("宫格项徽标文字大小", () => {
  it("预览态：配置徽标文字大小时下发 --van-badge-font-size", async () => {
    const schema = gridNavSchema([gridItemSchema({ icon: "ep:home-filled", text: "首页", badge: "5", badgeFontSize: 16 })]);
    const { el } = mountPreview(schema);
    await nextTick();
    expect(badgeFontVar(el)).toBe("16px");
  });

  it("预览态：自定义内容分支同样应用徽标文字大小", async () => {
    const schema = gridNavSchema([gridItemSchema({ custom: true, badge: "NEW", badgeFontSize: 10, children: [] })]);
    const { el } = mountPreview(schema);
    await nextTick();
    expect(badgeFontVar(el)).toBe("10px");
  });

  it("预览态：未配置徽标文字大小时不覆盖 Vant 默认字号", async () => {
    const schema = gridNavSchema([gridItemSchema({ icon: "ep:home-filled", text: "首页", badge: "5" })]);
    const { el } = mountPreview(schema);
    await nextTick();
    expect(badgeFontVar(el)).toBeNull();
  });

  it("设计态：徽标文字大小与预览一致（GridItemRenderer 同步下发）", async () => {
    const item = { id: "gi-1", type: "gridItem", props: { icon: "photo-o", text: "首页", badge: "5", badgeFontSize: 18 }, children: [] };
    const el = mountDesign(item);
    await nextTick();
    expect(badgeFontVar(el)).toBe("18px");
  });

  it("设计态：未配置时不覆盖 Vant 默认字号", async () => {
    const item = { id: "gi-1", type: "gridItem", props: { icon: "photo-o", text: "首页", badge: "5" }, children: [] };
    const el = mountDesign(item);
    await nextTick();
    expect(badgeFontVar(el)).toBeNull();
  });

  it("设计态：徽标只包图标，文字在徽标之外（与预览同构）", async () => {
    const item = { id: "gi-1", type: "gridItem", props: { icon: "photo-o", text: "首页", badge: "5" }, children: [] };
    const el = mountDesign(item);
    await nextTick();
    const wrapper = el.querySelector(".van-badge__wrapper") as HTMLElement;
    expect(wrapper.querySelector(".van-icon")).toBeTruthy();
    expect(wrapper.textContent).not.toContain("首页");
    const body = el.querySelector(".grid-item-body") as HTMLElement;
    const texts = Array.from(body.children).filter(c => c.classList.contains("grid-item-text"));
    expect(texts.length).toBe(1);
    expect(texts[0].textContent).toBe("首页");
  });
});

describe("宫格徽标 API（api.callMethod 入口）", () => {
  it("setBadge 按下标设置并响应式更新；getBadge 读取生效值", async () => {
    const schema = gridNavSchema([
      gridItemSchema({ icon: "ep:home-filled", text: "首页" }),
      gridItemSchema({ icon: "ep:home-filled", text: "消息" })
    ]);
    const { el, vm } = mountPreview(schema);
    await nextTick();
    expect(vm.value.setBadge(1, 9)).toBeUndefined();
    await nextTick();
    const badges = el.querySelectorAll(".van-badge");
    expect(badges.length).toBe(1);
    expect(badgeText(el)).toBe("9");
    expect(vm.value.getBadge(1)).toBe(9);
    expect(vm.value.getBadge(0)).toBeUndefined();
  });

  it("setBadge 支持按宫格项 ID 定位", async () => {
    const item = gridItemSchema({ icon: "ep:home-filled", text: "消息" });
    const { el, vm } = mountPreview(gridNavSchema([item]));
    await nextTick();
    vm.value.setBadge(item.id, "new");
    await nextTick();
    expect(badgeText(el)).toBe("new");
  });

  it("setDot 切换红点（红点优先，getBadge 返回 undefined）；再次关闭恢复原徽标", async () => {
    const schema = gridNavSchema([gridItemSchema({ icon: "ep:home-filled", text: "首页", badge: "5" })]);
    const { el, vm } = mountPreview(schema);
    await nextTick();
    vm.value.setDot(0, true);
    await nextTick();
    expect(el.querySelector(".van-badge--dot")).toBeTruthy();
    expect(vm.value.getBadge(0)).toBeUndefined();
    vm.value.setDot(0, false);
    await nextTick();
    expect(badgeText(el)).toBe("5");
  });

  it("setBadge 传空值清除徽标", async () => {
    const schema = gridNavSchema([gridItemSchema({ icon: "ep:home-filled", text: "首页", badge: "5" })]);
    const { el, vm } = mountPreview(schema);
    await nextTick();
    vm.value.setBadge(0, "");
    await nextTick();
    expect(badgeText(el)).toBeNull();
    expect(vm.value.getBadge(0)).toBeUndefined();
  });

  it("setBadge 传 0 按无徽标处理（Vant 默认不显示 0）", async () => {
    const schema = gridNavSchema([gridItemSchema({ icon: "ep:home-filled", text: "首页", badge: "5" })]);
    const { el, vm } = mountPreview(schema);
    await nextTick();
    vm.value.setBadge(0, 0);
    await nextTick();
    expect(badgeText(el)).toBeNull();
    expect(vm.value.getBadge(0)).toBeUndefined();
  });

  it("非法定位不抛错且不改变任何徽标", async () => {
    const schema = gridNavSchema([gridItemSchema({ icon: "ep:home-filled", text: "首页", badge: "5" })]);
    const { el, vm } = mountPreview(schema);
    await nextTick();
    expect(() => vm.value.setBadge(9, "x")).not.toThrow();
    expect(() => vm.value.setDot("不存在", true)).not.toThrow();
    await nextTick();
    expect(badgeText(el)).toBe("5");
  });
});