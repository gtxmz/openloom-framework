/**
 * Vue SFC Monarch 词法
 * <p>Monaco 0.57 不带 vue 语言（html 语言服务还依赖未装配的 worker），在线组件编辑器改用
 * Monaco 自带的 Monarch 词法实现：template 按原生标签/组件标签/指令/属性分色，
 * 指令绑定值复用 javascript 词法，script 复用 javascript 词法，style 按选择器区/声明区着色。</p>
 * <p>组件名由调用方注入（来自可用组件清单），未登记的自定义元素记为 tag.component.unknown（主题里以斜体提示）。</p>
 */

import { JS_LEXER_ATTRIBUTES, JS_KEYWORDS, JS_ROOT_RULES, JS_SUB_STATES, TS_KEYWORDS } from "@/components/MonacoEditor/jsMonarch";

/** 原生 HTML 标签（含常用 SVG 标签），用于与组件标签分色 */
export const HTML_TAGS = [
  "html",
  "head",
  "body",
  "base",
  "link",
  "meta",
  "script",
  "style",
  "title",
  "address",
  "article",
  "aside",
  "footer",
  "header",
  "hgroup",
  "main",
  "nav",
  "section",
  "div",
  "span",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "p",
  "a",
  "abbr",
  "b",
  "bdi",
  "bdo",
  "blockquote",
  "br",
  "cite",
  "code",
  "del",
  "dfn",
  "em",
  "i",
  "ins",
  "kbd",
  "mark",
  "q",
  "rp",
  "rt",
  "ruby",
  "s",
  "samp",
  "small",
  "strong",
  "sub",
  "sup",
  "time",
  "u",
  "var",
  "wbr",
  "area",
  "audio",
  "canvas",
  "datalist",
  "embed",
  "iframe",
  "img",
  "map",
  "meter",
  "object",
  "picture",
  "progress",
  "source",
  "svg",
  "track",
  "video",
  "button",
  "input",
  "label",
  "select",
  "optgroup",
  "option",
  "textarea",
  "form",
  "fieldset",
  "legend",
  "details",
  "dialog",
  "menu",
  "summary",
  "table",
  "caption",
  "col",
  "colgroup",
  "tbody",
  "td",
  "tfoot",
  "th",
  "thead",
  "tr",
  "ul",
  "ol",
  "li",
  "dl",
  "dt",
  "dd",
  "data",
  "output",
  "template",
  "slot",
  "component",
  "transition",
  "transition-group",
  "keep-alive",
  "teleport",
  "suspense",
  // SVG
  "g",
  "defs",
  "use",
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "text",
  "tspan",
  "linearGradient",
  "radialGradient",
  "stop",
  "clipPath",
  "mask",
  "pattern",
  "filter",
  "feGaussianBlur"
];

/** Monarch 词法定义（结构由 Monaco 自身校验，这里不引入其内部类型） */
export type VueSfcMonarchSpec = Record<string, any>;

/**
 * 构建 vue-sfc 词法定义
 * <p>属性区由 {@link tagAttrsCommon} 统一处理，块开标签与普通标签共用，保证 `<script setup>` 等
 * 块标签的属性不再与标签名一起被判成 tag.delimiter。</p>
 * <p>指令绑定值（`:foo="..."`、`v-if="..."`、`@click="..."`）进入 {@link dirValueStart} 后复用 JS 词法，
 * 因此绑定表达式里的字符串、变量、函数、数字与 script 块保持同一套配色。</p>
 * @param components 组件标签名（PascalCase 与 kebab 两种写法都应包含）
 */
export function buildVueSfcMonarch(components: string[]): VueSfcMonarchSpec {
  return {
    defaultToken: "",
    tokenPostfix: ".vue",
    ...JS_LEXER_ATTRIBUTES,
    // script 同时支持 JS 与 TS 写法，关键字集合合并；内置 javascript 词法不受影响
    keywords: [...JS_KEYWORDS, ...TS_KEYWORDS],
    components,
    htmlTags: HTML_TAGS,
    tokenizer: {
      // 顶层：三个块的开/闭标签。标签名单独成 token，避免整段 tag.delimiter 显得像注释
      root: [
        [/<!--/, { token: "comment", next: "@htmlComment" }],
        [/(<)(template)\b/, ["tag.delimiter", { token: "tag.html", next: "@openTemplate" }]],
        [/(<)(script)\b/, ["tag.delimiter", { token: "tag.html", next: "@openScript" }]],
        [/(<)(style)\b/, ["tag.delimiter", { token: "tag.html", next: "@openStyle" }]],
        [/(<\/)(template)(\s*>)/, ["tag.delimiter", "tag.html", "tag.delimiter"]],
        [/(<\/)(script)(\s*>)/, ["tag.delimiter", "tag.html", "tag.delimiter"]],
        [/(<\/)(style)(\s*>)/, ["tag.delimiter", "tag.html", "tag.delimiter"]],
        [/[^<]+/, ""]
      ],

      // 块开标签属性区：`>` 用 switchTo 替换当前状态，避免在栈里留下中间状态
      openTemplate: [
        [/>/, { token: "tag.delimiter", switchTo: "@template" }],
        { include: "@tagAttrsCommon" }
      ],
      openScript: [
        [/>/, { token: "tag.delimiter", switchTo: "@script" }],
        { include: "@tagAttrsCommon" }
      ],
      openStyle: [
        [/>/, { token: "tag.delimiter", switchTo: "@style" }],
        { include: "@tagAttrsCommon" }
      ],

      // 模板：标签、插值、注释
      // 嵌套 <template #slot> 压入同一状态（栈深度对应嵌套层级），保证内层 </template> 只关闭内层
      template: [
        [/<!--/, { token: "comment", next: "@htmlComment" }],
        [/\{\{/, { token: "delimiter.interpolation", next: "@interpolation" }],
        [/(<\/)(template)(\s*>)/, ["tag.delimiter", "tag.html", { token: "tag.delimiter", next: "@pop" }]],
        [/(<)(template)\b/, ["tag.delimiter", { token: "tag.html", next: "@openTemplate" }]],
        [/<\/?/, { token: "tag.delimiter", next: "@tagName" }],
        [/[^<{]+/, "text"],
        [/[{]/, "text"]
      ],

      htmlComment: [
        [/-->/, { token: "comment", next: "@pop" }],
        [/[^-]+/, "comment"],
        [/-/, "comment"]
      ],

      // 标签名：按组件清单 / 原生标签分类；随后进入属性区
      // 注意：Monarch 编译 cases 时会忽略同级 next，next 必须写在每个 case 的值里
      tagName: [
        [
          /[\w][\w.:-]*/,
          {
            cases: {
              "@components": { token: "tag.component", next: "@tagAttrs" },
              "@htmlTags": { token: "tag.html", next: "@tagAttrs" },
              "@default": { token: "tag.component.unknown", next: "@tagAttrs" }
            }
          }
        ],
        [/\/?>/, { token: "tag.delimiter", next: "@pop" }],
        [/[^>]+/, { token: "", next: "@pop" }]
      ],

      // 属性区（普通标签）：结束符优先，其余走公共属性规则
      tagAttrs: [
        // 标签结束：回退 1 个字符再弹出一层，让 tagName 消费 '>' 并结束标签（Monarch 不支持 @pop@pop）
        [/\/?>/, { token: "tag.delimiter", next: "@pop", goBack: 1 }],
        { include: "@tagAttrsCommon" }
      ],

      // 属性公共规则：指令 / 属性名 / 属性值（块开标签也复用）
      tagAttrsCommon: [
        [/\s+/, "whitespace"],
        [/(?:v-|[:@#])[\w:-]+/, { token: "directive", next: "@dirMods" }],
        [/[A-Za-z_][\w.:-]*/, "attribute.name"],
        [/=/, "delimiter"],
        [/"/, { token: "attribute.value", next: "@attrValueDouble" }],
        [/'/, { token: "attribute.value", next: "@attrValueSingle" }],
        [/[^\s>"'=/]+/, "attribute.value"]
      ],

      // 指令修饰符（@click.stop.prevent 等），遇到空白或 '=' 回到属性区
      dirMods: [
        [/\.[\w-]+/, "directive.modifier"],
        [/=/, { token: "delimiter", next: "@dirValueStart" }],
        [/\s+/, { token: "whitespace", next: "@pop" }],
        [/\/?>/, { token: "tag.delimiter", next: "@pop", goBack: 1 }]
      ],

      // 指令值起始：按引号类型切到对应状态；无引号值直接消费
      dirValueStart: [
        [/"/, { token: "attribute.value", switchTo: "@dirValueDouble" }],
        [/'/, { token: "attribute.value", switchTo: "@dirValueSingle" }],
        [/[^\s>"']+/, { token: "attribute.value", next: "@pop" }],
        [/[\s>]/, { token: "", next: "@pop", goBack: 1 }]
      ],

      // 指令值：内部复用 JS 词法，字符串/变量/函数/数字与 script 同色
      dirValueDouble: [
        [/"/, { token: "attribute.value", next: "@pop" }],
        { include: "@jsRoot" }
      ],

      dirValueSingle: [
        [/'/, { token: "attribute.value", next: "@pop" }],
        { include: "@jsRoot" }
      ],

      attrValueDouble: [
        [/\{\{/, { token: "delimiter.interpolation", next: "@interpolation" }],
        [/"/, { token: "attribute.value", next: "@pop" }],
        [/[^"{]+/, "attribute.value"],
        [/[{]/, "attribute.value"]
      ],

      attrValueSingle: [
        [/\{\{/, { token: "delimiter.interpolation", next: "@interpolation" }],
        [/'/, { token: "attribute.value", next: "@pop" }],
        [/[^'{]+/, "attribute.value"],
        [/[{]/, "attribute.value"]
      ],

      // 模板插值 {{ ... }}：结束符优先，其余复用 JS 词法
      interpolation: [
        [/\}\}/, { token: "delimiter.interpolation", next: "@pop" }],
        { include: "@jsRoot" }
      ],

      // 脚本块：结束标签优先，其余复用 JS 词法
      script: [
        [/(<\/)(script)(\s*>)/, ["tag.delimiter", "tag.html", { token: "tag.delimiter", next: "@pop" }]],
        { include: "@jsRoot" }
      ],

      jsRoot: JS_ROOT_RULES,
      ...JS_SUB_STATES,

      // 样式块（选择器区）：选择器、at-rule、注释
      style: [
        [/(<\/)(style)(\s*>)/, ["tag.delimiter", "tag.html", { token: "tag.delimiter", next: "@pop" }]],
        [/\/\*/, { token: "comment", next: "@cssComment" }],
        [
          /(@)(media|supports|container|layer|scope|document|starting-style|keyframes)\b/,
          ["delimiter", { token: "keyword.control", next: "@atRulePrelude" }]
        ],
        [/@[\w-]+/, "keyword.control"],
        [/[.#][\w-]+/, "css.class"],
        [/::?[\w-]+(?:\([^)]*\))?/, "css.pseudo"],
        [/\[/, { token: "delimiter", next: "@cssAttrSelector" }],
        [/\d+(\.\d+)?(px|rem|em|%|vh|vw|s|ms|deg|fr)?/, "number"],
        [/[>~+,]/, "delimiter"],
        [/"([^"\\]|\\.)*"/, "attribute.value"],
        [/'([^'\\]|\\.)*'/, "attribute.value"],
        [/\{/, { token: "delimiter", next: "@cssDeclarations" }],
        [/\}/, { token: "delimiter", next: "@pop" }],
        [/\s+/, ""],
        [/[A-Za-z_][\w-]*/, "css.tag"],
        [/./, "css.tag"]
      ],

      // at-rule 前导：@media (...) 等，遇 '{' 回到选择器区，遇 ';'（@import）结束
      atRulePrelude: [
        [/\{/, { token: "delimiter", switchTo: "@style" }],
        [/;/, { token: "delimiter", next: "@pop" }],
        [/\d+(\.\d+)?(px|rem|em|%|vh|vw|s|ms|deg)?/, "number"],
        [/[^;{\d]+/, "css.tag"]
      ],

      // 属性选择器 [type="text"]
      cssAttrSelector: [
        [/\]/, { token: "delimiter", next: "@pop" }],
        [/=/, "delimiter"],
        [/"/, { token: "attribute.value", next: "@attrValueDouble" }],
        [/'/, { token: "attribute.value", next: "@attrValueSingle" }],
        [/[A-Za-z_-][\w-]*/, "attribute.name"],
        [/[^\s\]=]+/, "attribute.value"]
      ],

      // 声明区：属性名 / 属性值 / 变量 / 函数 / 数字，与选择器区分离
      cssDeclarations: [
        [/\}/, { token: "delimiter", next: "@pop" }],
        [/\/\*/, { token: "comment", next: "@cssComment" }],
        [/\s+/, ""],
        [/!\s*important\b/, "keyword.control"],
        [/--[\w-]+/, "css.variable"],
        [/[A-Za-z-][\w-]*(?=\s*:)/, "attribute.name"],
        [/:/, "delimiter"],
        [/;/, "delimiter"],
        [/[A-Za-z-][\w-]*(?=\s*\()/, "css.function"],
        [/#[0-9a-fA-F]{3,8}\b/, "number.hex"],
        [/\d+(\.\d+)?(px|rem|em|%|vh|vw|s|ms|deg|fr)?/, "number"],
        [/"/, { token: "attribute.value", next: "@attrValueDouble" }],
        [/'/, { token: "attribute.value", next: "@attrValueSingle" }],
        [/(?:,|\/)/, "delimiter"],
        [/[()]/, "delimiter"],
        [/[-+*]/, "delimiter"],
        [/[A-Za-z_-][\w-]*/, "attribute.value"],
        [/[^\s;:,{}"'()]+/, "attribute.value"]
      ],

      cssComment: [
        [/\*\//, { token: "comment", next: "@pop" }],
        [/[^*]+/, "comment"],
        [/\*/, "comment"]
      ]
    }
  };
}
