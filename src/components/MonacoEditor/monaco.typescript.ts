/**
 * Monaco TypeScript 语言服务入口
 * <p>该模块会把完整 TS 语言服务（含 SDK）带入引用方所在 chunk，属于重量级依赖，
 * 只允许在线组件编辑器体系（volar / vue-sfc 脚本区）静态引用；
 * 通用编辑器请使用 monaco.ts（全量）或 monaco.lite.ts（轻量）。</p>
 */
import * as typescript from "monaco-editor/languages/features/typescript/register";

export { typescript };
