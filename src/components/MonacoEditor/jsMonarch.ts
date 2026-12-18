/**
 * JavaScript Monarch 词法
 * MonacoEditor 的内置 javascript 高亮增强与在线组件 vue-sfc 语言共用这一份定义，
 * 避免两套关键字/字符串状态各自演化出现配色与着色差异。
 */

/** 控制流关键字（VS Code 暗色主题中显示为紫色） */
export const JS_CONTROL_KEYWORDS = [
  "if",
  "else",
  "for",
  "while",
  "do",
  "switch",
  "case",
  "default",
  "break",
  "continue",
  "try",
  "catch",
  "finally",
  "throw",
  "return",
  "new",
  "delete",
  "typeof",
  "void",
  "in",
  "of",
  "instanceof",
  "yield",
  "debugger"
];

/** 声明类及其他关键字（VS Code 暗色主题中显示为蓝色） */
export const JS_KEYWORDS = [
  "var",
  "let",
  "const",
  "function",
  "class",
  "extends",
  "super",
  "this",
  "static",
  "get",
  "set",
  "async",
  "await",
  "export",
  "import",
  "from",
  "as"
];

/** TypeScript 专属关键字（只供在线组件 vue-sfc 的 script 词法使用，不覆盖内置 javascript） */
export const TS_KEYWORDS = [
  "interface",
  "type",
  "enum",
  "implements",
  "declare",
  "namespace",
  "module",
  "abstract",
  "readonly",
  "public",
  "private",
  "protected",
  "override",
  "satisfies",
  "infer",
  "keyof",
  "never",
  "unknown",
  "any",
  "asserts",
  "unique",
  "global",
  "out"
];

/** 语言常量（true/false/null/undefined 等） */
export const JS_CONSTANTS = ["true", "false", "null", "undefined", "NaN", "Infinity"];

/**
 * JS 根状态规则
 * <p>规则内引用的 @comment / @string_double 等状态在 {@link JS_SUB_STATES} 中定义；
 * vue-sfc 的 script 与插值状态直接 include 本数组，需同样合并同名字段与子状态。</p>
 */
export const JS_ROOT_RULES: any[] = [
  [/[{}[\]]/, "@brackets"],
  [/\/\/.*$/, "comment"],
  [/\/\*/, { token: "comment", next: "@comment" }],
  [/"([^"\\]|\\.)*$/, "string.invalid"],
  [/'([^'\\]|\\.)*$/, "string.invalid"],
  [/"/, { token: "string.quote", bracket: "@open", next: "@string_double" }],
  [/'/, { token: "string.quote", bracket: "@open", next: "@string_single" }],
  [/`/, { token: "string.quote", bracket: "@open", next: "@string_backtick" }],
  [/\d*\.\d+([eE][-+]?\d+)?/, "number.float"],
  [/0[xX][0-9a-fA-F]+/, "number.hex"],
  [/\d+/, "number"],
  // 后紧跟左括号的标识符 = 函数/方法调用（如 console.log 中的 log、setTimeout）
  [
    /[a-zA-Z_$][\w$]*(?=\s*\()/,
    {
      cases: {
        "@control": "keyword.control",
        "@keywords": "keyword",
        "@constants": "constant.language",
        "[A-Z]\\w*$": "type.identifier",
        "@default": "identifier.function"
      }
    }
  ],
  // 普通标识符：大写开头视为类型/类（如 String、MyClass），其余为变量
  [
    /[a-zA-Z_$][\w$]*/,
    {
      cases: {
        "@constants": "constant.language",
        "@control": "keyword.control",
        "@keywords": "keyword",
        "[A-Z]\\w*$": "type.identifier",
        "@default": "identifier"
      }
    }
  ],
  [/[;,.]/, "delimiter"],
  [/[+\-*/%&|^!~<>=?:]/, "operators"]
];

/** JS 子状态（注释与三类字符串），供 root 与 vue-sfc include 复用 */
export const JS_SUB_STATES: Record<string, any[]> = {
  comment: [
    [/[^/*]+/, "comment"],
    [/\*\//, { token: "comment", next: "@pop" }],
    [/[/*]/, "comment"]
  ],
  string_double: [
    [/[^\\"]+/, "string"],
    [/\\./, "string.escape"],
    [/"/, { token: "string.quote", bracket: "@close", next: "@pop" }]
  ],
  string_single: [
    [/[^\\']+/, "string"],
    [/\\./, "string.escape"],
    [/'/, { token: "string.quote", bracket: "@close", next: "@pop" }]
  ],
  string_backtick: [
    [/[^\\`]+/, "string"],
    [/\\./, "string.escape"],
    [/`/, { token: "string.quote", bracket: "@close", next: "@pop" }]
  ]
};

/** 关键字属性集合（root 与 vue-sfc 的 jsRoot 状态都需合并） */
export const JS_LEXER_ATTRIBUTES = {
  keywords: JS_KEYWORDS,
  control: JS_CONTROL_KEYWORDS,
  constants: JS_CONSTANTS
};

/** 直接覆盖内置 javascript 词法的完整定义 */
export const JS_SPEC = {
  defaultToken: "",
  tokenPostfix: ".js",
  ...JS_LEXER_ATTRIBUTES,
  tokenizer: {
    root: JS_ROOT_RULES,
    ...JS_SUB_STATES
  }
};
