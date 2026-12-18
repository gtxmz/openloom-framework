/**
 * 自定义组件「未响应 disabled」开发期告警。
 *
 * 契约背景：节点字段权限与 api.setDisabled 把禁用状态合并进 schema.props.disabled 后，渲染器必须消费；
 * 表单类自定义组件在注册期已强制声明 respondsTo（见 extension/register.ts），本模块在运行期做违约发现：
 * disabled 态仍上报 update:modelValue 的自定义组件输出 [Openloom] 告警，避免缺陷被提交侧静默兜底掩盖。
 *
 * 抑制策略：
 * - 跳过实例首次 emit——渲染器 mount 时的回填/钳位/格式化上报属正常行为，精确命中该类误报；
 * - 去重按 `设备:type`（模块级 Set）——违约是渲染器代码级问题，pc/mobile 可能两套实现故保留设备维度，
 *   动态行/卡片列表等重复渲染场景 N 个实例只报一条，消息携带首个违约实例 id 用于定位。
 *
 * 只读口径：字段权限 READONLY 现在落成 props.readonly（不是 disabled），本告警只看 `disabled === true`
 * （显式禁用 / 表单级禁用 / 未声明 readonly 时渲染入口的兜底折算），只读态不再触发。
 */

/** 与 register.ts 的 CUSTOM_TYPE_PREFIX 同规；本地定义以避免 import register 模块触发内置属性控件注册副作用 */
const CUSTOM_TYPE_PREFIX = "x-";

/** 会话级已告警集合：键为 `${设备}:${type}` */
const warnedKeys = new Set<string>();

export interface DisabledEmitWarningInput {
  mode?: "design" | "preview" | "render";
  /** 组件 type */
  type: string;
  /** 组件实例 id（用于定位违约实例） */
  id: string;
  /** 组件显示标签 */
  label?: string;
  /** 当前渲染设备 */
  device: "pc" | "mobile";
  /** 合并运行时状态后的组件 props（即 ComponentRenderer.renderSchema.props） */
  mergedProps?: Record<string, any>;
  /** 本实例本次为第几次 emit（从 1 开始） */
  emitSeq: number;
}

/** 运行模式下自定义组件在 disabled 态仍上报值变更时输出开发告警 */
export function maybeWarnDisabledEmit(input: DisabledEmitWarningInput): void {
  const { mode, type, id, label, device, mergedProps, emitSeq } = input;
  // 设计画布无字段权限语义
  if (mode !== "preview" && mode !== "render") return;
  // 首次 emit 视为初始化规范化上报（回填/钳位/格式化），不告警
  if (emitSeq <= 1) return;
  // 内置组件由框架自身保证响应，仅旁证自定义组件
  if (!type.startsWith(CUSTOM_TYPE_PREFIX)) return;
  if (mergedProps?.disabled !== true) return;
  const key = `${device}:${type}`;
  if (warnedKeys.has(key)) return;
  warnedKeys.add(key);
  console.warn(
    `[Openloom] 自定义组件 "${type}"${label ? `（${label}）` : ""}未响应禁用状态：disabled 已合入 schema.props ` +
      `但渲染器仍上报 update:modelValue（组件 id: ${id}），值可能被写入表单数据。` +
      `请在渲染器中透传 schema.props.disabled（推荐复用 useFormItem 的 componentProps），` +
      `并确认扩展顶层声明 respondsTo: ["disabled"]`
  );
}
