/**
 * Monaco 主题注册
 * 仿 VS Code Light+ / Dark+ 的 openloom-light / openloom-dark，
 * 同时覆盖 JS 与在线组件 vue-sfc 语言的 token 配色（标签/指令/属性/插值）。
 */

import * as monaco from "@/components/MonacoEditor/monaco.lite";

let themesRegistered = false;

/** 注册 openloom 亮/暗主题（全局只注册一次，重复调用直接返回） */
export function registerOpenloomThemes(): void {
  if (themesRegistered) return;
  themesRegistered = true;

  // 仿 VS Code Light+ 亮色主题
  monaco.editor.defineTheme("openloom-light", {
    base: "vs",
    inherit: true,
    rules: [
      { token: "keyword.control", foreground: "AF00DB" },
      { token: "keyword", foreground: "AF00DB" },
      // SQL 词法把 AND/JOIN/LIKE/IS NULL 等连接与谓词归入 operator.sql，官方默认 #778899 形同注释，这里与关键字同色
      { token: "operator.sql", foreground: "AF00DB" },
      { token: "constant.language", foreground: "0000FF" },
      { token: "identifier.function", foreground: "795E26" },
      { token: "type.identifier", foreground: "267F99" },
      { token: "identifier", foreground: "001080" },
      // vue-sfc：原生标签与组件标签分色
      { token: "tag.delimiter", foreground: "800000" },
      { token: "tag.html", foreground: "800000" },
      { token: "tag.component", foreground: "267F99" },
      { token: "tag.component.unknown", foreground: "267F99", fontStyle: "italic" },
      { token: "directive", foreground: "AF00DB" },
      { token: "directive.modifier", foreground: "795E26" },
      { token: "attribute.name", foreground: "E50000" },
      { token: "attribute.value", foreground: "0000FF" },
      { token: "delimiter.interpolation", foreground: "800000" },
      { token: "comment", foreground: "008000" },
      // vue-sfc 的 style 块：选择器与声明分开配色
      { token: "css.class", foreground: "800000" },
      { token: "css.tag", foreground: "800000" },
      { token: "css.pseudo", foreground: "800000" },
      { token: "css.variable", foreground: "001080" },
      { token: "css.function", foreground: "795E26" },
      { token: "number", foreground: "098658" },
      { token: "number.hex", foreground: "098658" }
    ],
    // diff 专用配色：默认色过淡是「看不出哪里变了」的主因，这里提高行/字符/概览条对比度
    colors: {
      "diffEditor.insertedLineBackground": "#66C75A26",
      "diffEditor.removedLineBackground": "#F14C4C26",
      "diffEditor.insertedTextBackground": "#66C75A66",
      "diffEditor.removedTextBackground": "#F14C4C66",
      "diffEditor.insertedTextBorder": "#2EA043",
      "diffEditor.removedTextBorder": "#D1242F",
      "diffEditor.diagonalFill": "#E5E5E5",
      "diffEditor.border": "#DCDFE6",
      "diffEditorGutter.insertedLineBackground": "#66C75A33",
      "diffEditorGutter.removedLineBackground": "#F14C4C33",
      "diffEditorOverview.insertedForeground": "#2EA043",
      "diffEditorOverview.removedForeground": "#D1242F"
    }
  });

  // 仿 VS Code Dark+ 暗色主题
  monaco.editor.defineTheme("openloom-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "keyword.control", foreground: "C586C0" },
      { token: "keyword", foreground: "569CD6" },
      // SQL 词法把 AND/JOIN/LIKE/IS NULL 等连接与谓词归入 operator.sql，官方默认 #778899 形同注释，这里与关键字同色
      { token: "operator.sql", foreground: "C586C0" },
      { token: "constant.language", foreground: "569CD6" },
      { token: "identifier.function", foreground: "DCDCAA" },
      { token: "type.identifier", foreground: "4EC9B0" },
      { token: "identifier", foreground: "9CDCFE" },
      // vue-sfc：原生标签与组件标签分色
      { token: "tag.delimiter", foreground: "808080" },
      { token: "tag.html", foreground: "569CD6" },
      { token: "tag.component", foreground: "4EC9B0" },
      { token: "tag.component.unknown", foreground: "4EC9B0", fontStyle: "italic" },
      { token: "directive", foreground: "C586C0" },
      { token: "directive.modifier", foreground: "DCDCAA" },
      { token: "attribute.name", foreground: "9CDCFE" },
      { token: "attribute.value", foreground: "CE9178" },
      { token: "delimiter.interpolation", foreground: "D4D4D4" },
      { token: "comment", foreground: "6A9955" },
      // vue-sfc 的 style 块：选择器与声明分开配色
      { token: "css.class", foreground: "D7BA7D" },
      { token: "css.tag", foreground: "569CD6" },
      { token: "css.pseudo", foreground: "D7BA7D" },
      { token: "css.variable", foreground: "4FC1FF" },
      { token: "css.function", foreground: "DCDCAA" },
      { token: "number", foreground: "B5CEA8" },
      { token: "number.hex", foreground: "B5CEA8" }
    ],
    colors: {
      "diffEditor.insertedLineBackground": "#2EA04326",
      "diffEditor.removedLineBackground": "#F8514926",
      "diffEditor.insertedTextBackground": "#2EA04366",
      "diffEditor.removedTextBackground": "#F8514966",
      "diffEditor.insertedTextBorder": "#3FB950",
      "diffEditor.removedTextBorder": "#F85149",
      "diffEditor.diagonalFill": "#4C4C4C",
      "diffEditor.border": "#3C3C3C",
      "diffEditorGutter.insertedLineBackground": "#2EA04333",
      "diffEditorGutter.removedLineBackground": "#F8514933",
      "diffEditorOverview.insertedForeground": "#3FB950",
      "diffEditorOverview.removedForeground": "#F85149"
    }
  });
}
