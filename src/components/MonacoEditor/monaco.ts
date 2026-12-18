/**
 * Monaco 编辑器统一入口：所有使用方都从这里引入 monaco，不要直接 import "monaco-editor"。
 * <p>
 * 中文文案由包入口（src/index.ts）提前加载 NLS 语言包兜底——开发态预构建会重排本模块内的
 * import 顺序，此处的语言包导入只在生产构建下仍保证"先于 monaco"，不能单独依赖。
 */
import "monaco-editor/nls/lang/zh-cn.js";

export * from "monaco-editor";
