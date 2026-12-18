import type { Ref } from "vue";
import { onBeforeUnmount, onMounted } from "vue";

/**
 * 控件自身展开的浮层：点击这些区域内不算“外部点击”。
 *
 * 白名单只认 EP 的 Popper 浮层，不能按 role='dialog' 放行：
 * EP 2.x 的 dialog 把 role="dialog" 放在 `.el-overlay-dialog` 上（不是 `.el-dialog`），
 * drawer / message-box 同理各有宿主容器，按 role 放行会把整个弹窗内部都判成“内部”，
 * 导致弹窗内嵌 ProTable 时筛选弹层永远关不掉（人员选择弹窗即此场景）。
 *
 * - .el-popper：EP 所有 Popper 系浮层（select / select-v2 / cascader / tree-select /
 *   date-picker / time-picker / autocomplete / color-picker / dropdown / tooltip / popover）。
 *   注意：本查询弹层自身的 popper 不在此列（见 usePopoverDismiss），只有面板内容算内部
 * - [role='tooltip']：非 EP 自绘提示浮层的约定标记
 *
 * 宿主 dialog / drawer / message-box 内的空白区域一律判为外部点击（点击即关闭查询弹层）。
 * 自定义 search.render 自绘浮层若需点击不关闭，须给浮层根节点加 `.el-popper` 类或
 * role="tooltip"，不要用 role="dialog"。
 */
const FLOATING_LAYER_SELECTOR = [".el-popper", "[role='tooltip']"].join(",");

/**
 * 判定本次 mousedown 是否应收起查询弹层。
 *
 * 独立导出以便单测直接覆盖宿主弹窗（el-dialog / drawer / message-box）场景，
 * 无需挂载完整 ProTable。自身 popper 只放行面板内容（panel）：padding 外圈与
 * 面板 gap 空白按外部点击处理；其它 popper（面板内 select/date 的 teleport 下拉）视为内部。
 *
 * @param target  mousedown 的事件目标
 * @param trigger 筛选入口元素
 * @param panel   查询面板元素
 * @returns true 表示应当关闭弹层
 */
export function shouldDismissPopover(target: Node | null, trigger: HTMLElement | null, panel: HTMLElement | null): boolean {
  if (!target) return false;
  if (trigger?.contains(target) || panel?.contains(target)) return false;
  const ownPopper = panel?.closest(".el-popper");
  if (ownPopper?.contains(target)) return true;
  if (target instanceof Element && target.closest(FLOATING_LAYER_SELECTOR)) return false;
  return true;
}

/**
 * 弹层外部点击关闭。
 *
 * el-popover 在这里是受控模式（只传 :visible、不监听 update:visible），
 * EP 因此不会自行处理外部点击，需要本 hook 兜底。
 */
export function usePopoverDismiss(
  visible: Ref<boolean>,
  triggerRef: Ref<HTMLElement | null>,
  panelRef: Ref<HTMLElement | null>
) {
  const onMousedown = (event: MouseEvent) => {
    if (!visible.value) return;
    if (!shouldDismissPopover(event.target as Node | null, triggerRef.value, panelRef.value)) return;
    visible.value = false;
  };

  // 捕获阶段监听：宿主弹窗内组件常用 @mousedown.stop 收口事件，
  // 冒泡阶段挂在 document 上会被中途截断，弹层就再也收不到“点空白”信号
  onMounted(() => document.addEventListener("mousedown", onMousedown, true));
  onBeforeUnmount(() => document.removeEventListener("mousedown", onMousedown, true));
}
