// @vitest-environment jsdom
/**
 * 宫格项图标尺寸口径：
 * 1) 宫格项在设计态（CanvasItem 内的 GridItemRenderer）与预览态（GridNavRenderer）必须跟随「图标大小」配置：
 *    宫格项自身 iconSize 优先，留空回退宫格配置；
 * 2) @iconify/vue 的 Icon 没有 size prop（会退化为无效 DOM 属性、尺寸退回 1em 继承字号），必须用 width/height；
 * 3) 预览态宫格与宫格项不显示边框（与设计态一致，原「显示边框」配置已移除）。
 */
import { afterEach, describe, expect, it } from "vitest";
import { createApp, defineComponent, h, nextTick, provide } from "vue";
import { Badge, Grid, GridItem, Icon as VanIcon } from "vant";
import { addIcon } from "@iconify/vue/dist/offline";

import GridItemRenderer from "../GridItemRenderer.vue";
import GridNavRenderer from "../GridNavRenderer.vue";
import { DESIGNER_INJECTION_KEY } from "../../../hooks/useDesigner";

// 注册测试用图标，使 iconify 分支真正渲染出 <svg>（离线包按需注册图标集）
addIcon("ep:home-filled", { body: '<path d="M0 0h24v24H0z"/>', width: 24, height: 24 });

const cleanups: Array<() => void> = [];

afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
});

function registerVant(app: ReturnType<typeof createApp>) {
  app.component("van-grid", Grid);
  app.component("van-grid-item", GridItem);
  app.component("van-badge", Badge);
  app.component("van-icon", VanIcon);
}

/** 设计态挂载：模拟画布组件路径查找 */
function mountDesign(schema: any, path: any[]) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const app = createApp({
    setup() {
      provide(DESIGNER_INJECTION_KEY as any, { findComponentPath: () => path } as any);
      return () => h(GridItemRenderer, { schema, mode: "design", eventHandlers: {} });
    }
  });
  registerVant(app);
  app.mount(el);
  cleanups.push(() => {
    app.unmount();
    el.remove();
  });
  return el;
}

/** 预览态挂载 */
function mountPreview(schema: any) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const app = createApp({
    setup() {
      return () => h(GridNavRenderer, { schema, mode: "preview", eventHandlers: {} });
    }
  });
  registerVant(app);
  app.mount(el);
  cleanups.push(() => {
    app.unmount();
    el.remove();
  });
  return el;
}

function gridItemSchema(icon: string): any {
  return { id: "gi-1", type: "gridItem", props: { icon, text: "文字" }, children: [] };
}

function gridNavSchema(iconSize: number, direction: string, items: any[]): any {
  return { id: "gn-1", type: "gridNav", props: { columnNum: 4, iconSize, direction }, children: items };
}

describe("宫格项 Vant 图标（photo-o）", () => {
  it("设计态：图标大小跟随所属宫格配置（非默认 28）", async () => {
    const item = gridItemSchema("photo-o");
    const nav = gridNavSchema(40, "vertical", [item]);
    const el = mountDesign(item, [nav, item]);
    await nextTick();
    const icon = el.querySelector(".van-icon") as HTMLElement;
    expect(icon.getAttribute("style")).toContain("font-size: 40px");
  });

  it("设计态：内容方向跟随所属宫格配置（宫格项在循环容器内也生效）", async () => {
    const item = gridItemSchema("photo-o");
    const nav = gridNavSchema(28, "horizontal", [item]);
    const loopContainer = { id: "loop-1", type: "loop", props: {}, children: [item] } as any;
    const el = mountDesign(item, [nav, loopContainer, item]);
    await nextTick();
    expect(el.querySelector(".grid-item-body")!.classList.contains("is-horizontal")).toBe(true);
  });

  it("设计态：默认 28px（与 Vant 宫格默认一致）", async () => {
    const item = gridItemSchema("photo-o");
    const el = mountDesign(item, []);
    await nextTick();
    const icon = el.querySelector(".van-icon") as HTMLElement;
    expect(icon.getAttribute("style")).toContain("font-size: 28px");
  });

  it("预览态：Vant 图标按宫格图标大小渲染，宫格项上不再残留 icon-size", async () => {
    const nav = gridNavSchema(40, "vertical", [gridItemSchema("photo-o")]);
    const el = mountPreview(nav);
    await nextTick();
    const icon = el.querySelector(".van-grid-item .van-icon") as HTMLElement;
    expect(icon.getAttribute("style")).toContain("font-size: 40px");
    expect((el.querySelector(".van-grid-item") as HTMLElement).hasAttribute("icon-size")).toBe(false);
  });

  it("预览态：宫格与宫格项不显示边框（旧配置里的 border: true 也被忽略）", async () => {
    const nav = gridNavSchema(28, "vertical", [gridItemSchema("ep:home-filled")]);
    nav.props.border = true;
    const el = mountPreview(nav);
    await nextTick();
    expect((el.querySelector(".van-grid") as HTMLElement).classList.contains("van-hairline--top")).toBe(false);
    expect((el.querySelector(".van-grid-item__content") as HTMLElement).classList.contains("van-hairline")).toBe(false);
  });

  it("预览态：宫格项自身图标大小覆盖宫格配置（iconify 与 Vant 图标各自生效）", async () => {
    const iconifyItem = {
      id: "gi-a",
      type: "gridItem",
      props: { icon: "ep:home-filled", text: "A", iconSize: 44 },
      children: []
    };
    const vantItem = {
      id: "gi-b",
      type: "gridItem",
      props: { icon: "photo-o", text: "B", iconSize: 12 },
      children: []
    };
    const nav = gridNavSchema(28, "vertical", [iconifyItem, vantItem]);
    const el = mountPreview(nav);
    await nextTick();
    const svg = el.querySelector(".van-grid-item svg") as SVGElement;
    expect(svg.getAttribute("width")).toBe("44");
    expect(svg.getAttribute("height")).toBe("44");
    const vantIcon = el.querySelector(".van-grid-item .van-icon") as HTMLElement;
    expect(vantIcon.getAttribute("style")).toContain("font-size: 12px");
  });

  it("设计态：宫格项自身图标大小优先于宫格配置", async () => {
    const item = { id: "gi-1", type: "gridItem", props: { icon: "photo-o", text: "文字", iconSize: 44 }, children: [] };
    const nav = gridNavSchema(28, "vertical", [item]);
    const el = mountDesign(item, [nav, item]);
    await nextTick();
    expect(el.querySelector(".van-icon")!.getAttribute("style")).toContain("font-size: 44px");
  });
});

describe("宫格项 iconify 图标（ep:home-filled）", () => {
  it("设计态：svg 宽高显式等于所属宫格的图标大小（不再依赖继承字号）", async () => {
    const item = gridItemSchema("ep:home-filled");
    const nav = gridNavSchema(40, "vertical", [item]);
    const el = mountDesign(item, [nav, item]);
    await nextTick();
    const svg = el.querySelector("svg") as SVGElement;
    expect(svg).toBeTruthy();
    expect(svg.getAttribute("width")).toBe("40");
    expect(svg.getAttribute("height")).toBe("40");
    expect(svg.hasAttribute("size")).toBe(false);
  });

  it("预览态：svg 宽高跟随宫格图标大小", async () => {
    const nav = gridNavSchema(40, "vertical", [gridItemSchema("ep:home-filled")]);
    const el = mountPreview(nav);
    await nextTick();
    const svg = el.querySelector(".van-grid-item svg") as SVGElement;
    expect(svg).toBeTruthy();
    expect(svg.getAttribute("width")).toBe("40");
    expect(svg.getAttribute("height")).toBe("40");
    // 保留布局类名（图标与文字的相邻间距选择器依赖它）
    expect(svg.classList.contains("van-grid-item__icon")).toBe(true);
  });
});

describe("宫格项在循环容器内（运行时由宫格 provide 下发配置）", () => {
  it("图标大小与方向跟随所属宫格", async () => {
    const item = gridItemSchema("photo-o");
    const el = document.createElement("div");
    document.body.appendChild(el);
    const Host = defineComponent({
      setup() {
        provide("gridNavIconSize", { get value() { return 36; } } as any);
        provide("gridNavDirection", { get value() { return "horizontal"; } } as any);
        return () => h(GridItemRenderer, { schema: item, mode: "render", eventHandlers: {} });
      }
    });
    const app = createApp(Host);
    registerVant(app);
    app.mount(el);
    cleanups.push(() => {
      app.unmount();
      el.remove();
    });
    await nextTick();
    const icon = el.querySelector(".van-icon") as HTMLElement;
    expect(icon.getAttribute("style")).toContain("font-size: 36px");
    expect(el.querySelector(".grid-item-body")!.classList.contains("is-horizontal")).toBe(true);
  });
});