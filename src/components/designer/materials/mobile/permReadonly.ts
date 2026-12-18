/**
 * 移动端字段权限「只读」判定。
 *
 * 字段权限 READONLY 落成 props.readonly，与真禁用 props.disabled 分离：
 * 只读要保持正常外观、由渲染器阻断交互；只有底层控件确实无法模拟只读时才回退 disabled。
 * 真禁用（显式 disabled / 表单级禁用）优先，仍按 Vant 禁用态灰化。
 */
export function isPermReadonly(props: Record<string, any> | undefined, formDisabled: boolean): boolean {
  return props?.readonly === true && props?.disabled !== true && !formDisabled;
}
