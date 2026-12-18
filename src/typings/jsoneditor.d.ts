/**
 * jsoneditor（JSON Editor Online 开源编辑器）模块声明。
 * 该库为 UMD 打包且未提供官方 TS 类型，此处仅声明本项目使用到的 API 子集。
 * 实际导出为 JSONEditor class（entry 模块 module.exports = JSONEditor），无 createJSONEditor。
 */
declare module "jsoneditor" {
  export type JSONEditorMode = "tree" | "view" | "form" | "code" | "text" | "preview" | "table";

  export interface JSONEditorOptions {
    /** 初始编辑模式 */
    mode?: JSONEditorMode;
    /** 允许在编辑器菜单中切换的模式列表 */
    modes?: JSONEditorMode[];
    /** 界面语言代码（合法选项为 language，内置 zh-CN 中文翻译；注意此版本无 locale 选项） */
    language?: string;
    /** 自定义/增量翻译表，会与内置对应语言合并（如 { "zh-CN": { ok: "确定" } } 覆盖未翻译项） */
    languages?: Record<string, Record<string, string>>;
    /** “变换”弹窗的 JMESPath 描述 HTML（覆盖内置英文 DEFAULT_DESCRIPTION） */
    queryDescription?: string;
    mainMenuBar?: boolean;
    navigationBar?: boolean;
    statusBar?: boolean;
    search?: boolean;
    history?: boolean;
    /** 编辑内容变化回调 */
    onChange?: () => void;
    /** 模式切换回调 */
    onModeChange?: (newMode: JSONEditorMode, oldMode: JSONEditorMode) => void;
    [key: string]: any;
  }

  export interface JSONEditor {
    /** 解析并返回当前内容（JSON 非法时抛错） */
    get(): any;
    /** 返回当前内容文本 */
    getText(): string;
    /** 设置内容（对象/数组） */
    set(json: any): void;
    /** 设置内容（JSON 文本） */
    setText(text: string): void;
    /** 更新内容但不改变折叠状态 */
    update(json: any): void;
    setMode(mode: JSONEditorMode): void;
    getMode(): JSONEditorMode;
    expandAll(): void;
    collapseAll(): void;
    focus(): void;
    destroy(): void;
  }

  const JSONEditor: new (container: HTMLElement, options?: JSONEditorOptions) => JSONEditor;

  export default JSONEditor;
}
