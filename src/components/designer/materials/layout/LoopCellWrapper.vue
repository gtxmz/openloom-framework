<template>
  <slot />
</template>

<script setup lang="ts">
/**
 * 循环容器单元格表单上下文包装器
 *
 * 循环容器（loopContainer）的单元格内渲染表单组件时，子组件的 el-form-item
 * 通过 inject(formContextKey) 查找外层 el-form 上下文。
 *
 * 问题：外层 el-form 的 model 是 formData（页面级），而单元格数据在
 * 行对象（row）中，导致 el-form-item 的 fieldValue = getProp(formData, "f1")
 * 解析不到正确的值（应为 getProp(row, "f1")）。
 *
 * 解决方案：provide 一个修改版的 formContextKey，用 getter Proxy 将 model
 * 动态委托到 props.rowModel。Proxy 的所有 trap 内部都先读取 props.rowModel
 * （触发 Vue 的 track），确保 el-form-item 的 fieldValue computed 对
 * props.rowModel 建立正确的响应式依赖。当行数据变化或父组件传入新 row 引用时，
 * fieldValue 自动失效并重新求值。
 */
import { inject, provide, reactive } from "vue";
import { formContextKey } from "element-plus/es/components/form/src/constants";
import { LOOP_CELL_KEY } from "../../hooks/useLoopContext";

defineOptions({ name: "LoopCellWrapper" });

const props = defineProps<{
  /** 全部行数据 */
  rows: any[];
  /** 当前行数据对象（Vue reactive 对象），作为子组件 el-form-item 的校验数据源 */
  rowModel: Record<string, any>;
  /** 当前行索引（从 0 开始） */
  rowIndex: number;
  /** 当前子组件字段名 */
  field: string;
  /** 父容器（循环容器）组件 ID，用于复合注册键 */
  containerId: string;
  /** 模板子组件的原始 ID（克隆前，不含 __loop_${index} 后缀），用于复合注册键 */
  childId: string;
}>();

const outerForm = inject(formContextKey, undefined);

// getter Proxy + reactive 包裹：
// 1. 每次属性访问都读取 props.rowModel（Vue reactive proxy），自动 track 依赖
// 2. reactive() 使 Vue 能追踪对 rowModelProxy 的属性读取
// 3. 当 props.rowModel 变化（新行对象）或其属性变化（用户输入）时，
//    el-form-item 的 fieldValue computed 自动失效并重新求值
const rowModelProxy = reactive(
  new Proxy({} as Record<string, any>, {
    get(_t, p) {
      // 读取 props.rowModel 建立依赖（Vue track），然后委托到行数据
      const rm = props.rowModel;
      if (typeof p === "symbol") return undefined;
      return rm[p];
    },
    set(_t, p, v) {
      const rm = props.rowModel;
      if (typeof p === "symbol") return false;
      rm[p] = v;
      return true;
    },
    has(_t, p) {
      // has 也需建立依赖，确保 hasOwnProperty 检查能触发 computed 失效
      const rm = props.rowModel;
      if (typeof p === "symbol") return false;
      return p in rm;
    },
    ownKeys() {
      const rm = props.rowModel;
      return Object.keys(rm);
    },
    getOwnPropertyDescriptor(_t, p) {
      // getOwnPropertyDescriptor 也被 lodash 的 hasOwnProperty 调用，需建立依赖
      const rm = props.rowModel;
      if (typeof p === "symbol") return undefined;
      if (p in rm) {
        return { configurable: true, enumerable: true, writable: true, value: rm[p] };
      }
      return undefined;
    }
  })
);

provide(formContextKey, {
  model: rowModelProxy,
  rules: outerForm?.rules ?? {},
  validateOnRuleChange: outerForm?.validateOnRuleChange ?? false,
  size: outerForm?.size ?? "default",
  disabled: outerForm?.disabled ?? false,
  addField: outerForm?.addField ?? (() => {}),
  removeField: outerForm?.removeField ?? (() => {}),
  validateField: outerForm?.validateField ?? (() => Promise.resolve(true)),
  clearValidate: outerForm?.clearValidate ?? (() => {}),
  resetFields: outerForm?.resetFields ?? (() => {}),
  // el-form-item 校验完成时会调用 formContext.emit("validate", ...)，
  // 若缺少此方法会抛 TypeError，导致 validateState 被 catch 覆写回 "error"
  emit: outerForm?.emit ?? (() => {})
} as any);

// provide 行上下文，供 ComponentRenderer inject 后注入到事件处理器中
// reactive 包裹使 getter 变为响应式，确保 props 变化时 computed eventContext 能重新求值
// row 和 rows 必须使用 getter，否则 provide 在 setup 阶段仅执行一次，
// wrapper.row 会被固定为创建时的旧行引用，rows 重建后事件处理器拿到的仍是旧行
provide(
  LOOP_CELL_KEY,
  reactive({
    get rows() {
      return props.rows;
    },
    get row() {
      return props.rowModel;
    },
    get rowIndex() {
      return props.rowIndex;
    },
    get field() {
      return props.field;
    },
    get containerId() {
      return props.containerId;
    },
    get childId() {
      return props.childId;
    }
  })
);
</script>
