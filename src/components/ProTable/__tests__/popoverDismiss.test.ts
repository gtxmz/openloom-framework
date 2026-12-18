// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { shouldDismissPopover } from "../hooks/usePopoverDismiss";

/** 创建并挂载一个带类名/角色的元素 */
const el = (className: string, role?: string) => {
  const node = document.createElement("div");
  if (className) node.className = className;
  if (role) node.setAttribute("role", role);
  document.body.appendChild(node);
  return node;
};

/** 在父节点下创建子节点（不挂载到 body） */
const child = (className: string) => {
  const node = document.createElement("div");
  node.className = className;
  return node;
};

describe("查询弹层外部点击判定", () => {
  let trigger: HTMLElement;
  let popover: HTMLElement;
  let panel: HTMLElement;

  beforeEach(() => {
    document.body.innerHTML = "";
    trigger = el("pt-header-search__trigger");
    popover = el("el-popper pt-header-search__popover");
    panel = child("pt-header-search__panel");
    popover.appendChild(panel);
  });

  it("点击面板内部不关闭", () => {
    const inner = child("pt-header-search__label");
    panel.appendChild(inner);
    expect(shouldDismissPopover(inner, trigger, panel)).toBe(false);
  });

  it("点击筛选入口不关闭", () => {
    expect(shouldDismissPopover(trigger, trigger, panel)).toBe(false);
  });

  it("点击自身 popper 的 padding 外圈/gap 空白关闭", () => {
    const gap = child("popper-padding-gap");
    popover.appendChild(gap);
    expect(shouldDismissPopover(gap, trigger, panel)).toBe(true);
  });

  it("点击面板内 select 的 teleport 下拉不关闭", () => {
    const dropdown = el("el-popper el-select__popper");
    const option = child("el-select-dropdown__item");
    dropdown.appendChild(option);
    expect(shouldDismissPopover(option, trigger, panel)).toBe(false);
  });

  it("点击自定义 role=tooltip 浮层不关闭", () => {
    const tip = child("custom-tip");
    tip.setAttribute("role", "tooltip");
    document.body.appendChild(tip);
    expect(shouldDismissPopover(tip, trigger, panel)).toBe(false);
  });

  it("点击宿主 el-dialog 内空白关闭（role=dialog 落在 .el-overlay-dialog，不得按 role 放行）", () => {
    const overlay = el("el-overlay");
    const overlayDialog = el("el-overlay-dialog", "dialog");
    overlay.appendChild(overlayDialog);
    const dialog = child("el-dialog");
    overlayDialog.appendChild(dialog);
    const body = child("el-dialog__body");
    dialog.appendChild(body);
    const blank = child("table-box");
    body.appendChild(blank);
    expect(shouldDismissPopover(blank, trigger, panel)).toBe(true);
  });

  it("点击宿主 el-drawer 内空白关闭", () => {
    const overlay = el("el-overlay");
    const drawer = el("el-drawer", "dialog");
    overlay.appendChild(drawer);
    const blank = child("el-drawer__body");
    drawer.appendChild(blank);
    expect(shouldDismissPopover(blank, trigger, panel)).toBe(true);
  });

  it("点击宿主 el-message-box 内空白关闭", () => {
    const overlay = el("el-overlay is-message-box");
    const box = el("el-message-box", "dialog");
    overlay.appendChild(box);
    const blank = child("el-message-box__content");
    box.appendChild(blank);
    expect(shouldDismissPopover(blank, trigger, panel)).toBe(true);
  });
});
