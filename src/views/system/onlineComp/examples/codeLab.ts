import type { OnlineCompExample } from "./types";

const CODE_LAB_SOURCE = `<template>
  <div class="code-lab">
    <div class="code-lab__head">
      <span class="code-lab__title">{{ title }}</span>
      <span class="code-lab__badge">{{ transformCode ? "已配置数据转换" : "未配置数据转换" }}</span>
    </div>
    <div class="code-lab__grid">
      <section class="code-lab__item">
        <span class="code-lab__label">数据转换（body 模式）</span>
        <pre class="code-lab__code">{{ transformCode || "// 打开属性面板「数据转换脚本」填写" }}</pre>
      </section>
      <section class="code-lab__item">
        <span class="code-lab__label">格式化表达式（expression 模式）</span>
        <pre class="code-lab__code">{{ formatExpression || "// 如 row.amount / 100" }}</pre>
      </section>
      <section class="code-lab__item">
        <span class="code-lab__label">提交前校验（可补全 api / formData）</span>
        <pre class="code-lab__code">{{ validateScript || "// 返回错误文案表示校验不通过" }}</pre>
      </section>
      <section class="code-lab__item">
        <span class="code-lab__label">导出脚本（可插入组件 ID）</span>
        <pre class="code-lab__code">{{ exportScript || "// 返回导出文件名与列配置" }}</pre>
      </section>
    </div>
    <div class="code-lab__foot">四个代码框分别演示 body / expression / 校验 / 导出四种配置口径。</div>
  </div>
</template>

<script setup>
defineProps({
  title: { type: String, default: "代码编辑器参数全览" },
  transformCode: { type: String, default: "" },
  formatExpression: { type: String, default: "" },
  validateScript: { type: String, default: "" },
  exportScript: { type: String, default: "" }
});
<\/script>

<style scoped>
.code-lab {
  padding: 12px;
  border: 1px solid #e4e7ed;
  border-radius: 8px;
  background: #fff;
}
.code-lab__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}
.code-lab__title {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}
.code-lab__badge {
  padding: 2px 8px;
  border-radius: 10px;
  background: #ecf5ff;
  font-size: 12px;
  color: #409eff;
}
.code-lab__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.code-lab__item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.code-lab__label {
  font-size: 12px;
  color: #909399;
}
.code-lab__code {
  margin: 0;
  padding: 8px;
  min-height: 64px;
  border-radius: 4px;
  background: #f6f8fa;
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
  line-height: 1.6;
  color: #24292f;
  white-space: pre-wrap;
  word-break: break-all;
}
.code-lab__foot {
  margin-top: 10px;
  font-size: 12px;
  color: #a8abb2;
}
</style>
`;

const CODE_LAB_META = JSON.stringify(
  {
    platform: ["pc"],
    defaultSchema: {
      props: {
        title: "代码编辑器参数全览",
        transformCode: "return rows.map(row => ({ ...row, amount: Number(row.amount) * 100 }));",
        formatExpression: "row.amount / 100",
        validateScript: "if (!formData.name) return '名称不能为空';\nreturn null;",
        exportScript: "return { fileName: 'export-' + Date.now() + '.xlsx' };"
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "代码编辑器参数全览", placeholder: "面板标题" },
      {
        name: "transformCode",
        label: "数据转换脚本",
        type: "code",
        defaultValue: "return rows.map(row => ({ ...row, amount: Number(row.amount) * 100 }));",
        placeholder: "点击右侧按钮打开代码编辑器",
        tips: "函数体模式：入参由 codeValidateParams 声明，返回处理后的数据",
        description: "保存的是字符串，组件在运行期自行执行或回传后端",
        codeTitle: "数据转换脚本（body 全参数）",
        codeSignature: "function transform(rows: any[], context: { page: number; filters: object }): any[]",
        codeParams: [
          { name: "rows", type: "any[]", description: "接口返回的原始行数据" },
          { name: "context", type: "object", description: "执行上下文，含页码与筛选条件" }
        ],
        codeExample: "return rows.filter(row => row.amount > 0);",
        codeExamples: [
          { title: "过滤零金额", code: "return rows.filter(row => row.amount > 0);" },
          { title: "金额分转元", code: "return rows.map(row => ({ ...row, amount: row.amount / 100 }));" },
          { title: "按状态分组", code: "return Object.groupBy(rows, row => row.status);" }
        ],
        codeInsertSnippets: [
          { group: "常用", label: "安全取值", snippet: "const value = row?.amount ?? 0;" },
          { group: "常用", label: "格式化日期", snippet: "const text = new Date(row.createTime).toLocaleDateString();" },
          { group: "调试", label: "打印上下文", snippet: "console.log('context', context);" }
        ],
        codeValidateMode: "body",
        codeValidateParams: ["rows", "context"],
        codeReturnDesc: "返回处理后的数组；返回空数组表示无数据",
        codeMarkerOwner: "online-code-lab-transform",
        codeEnableApiCompletion: true,
        codeEnableFormDataCompletion: true,
        codeEnableComponentTree: false
      },
      {
        name: "formatExpression",
        label: "格式化表达式",
        type: "code",
        defaultValue: "row.amount / 100",
        placeholder: "表达式模式：直接写返回值",
        tips: "expression 模式会把 codeValidateParams 作为外层形参注入",
        codeTitle: "单元格格式化表达式（expression 模式）",
        codeSignature: "(row, index) => string",
        codeParams: [
          { name: "row", type: "object", description: "当前行数据" },
          { name: "index", type: "number", description: "行下标" }
        ],
        codeExample: "String(row.amount / 100)",
        codeExamples: [
          { title: "金额转元", code: "String(row.amount / 100)" },
          { title: "状态文案", code: "row.status === 1 ? '启用' : '停用'" }
        ],
        codeInsertSnippets: [
          { group: "表达式", label: "空值兜底", snippet: "row.name ?? '-'" }
        ],
        codeValidateMode: "expression",
        codeValidateParams: ["row", "index"],
        codeReturnDesc: "表达式的求值结果会作为展示文本",
        codeMarkerOwner: "online-code-lab-format",
        codeEnableApiCompletion: false,
        codeEnableFormDataCompletion: false,
        codeEnableComponentTree: false
      },
      {
        name: "validateScript",
        label: "提交前校验",
        type: "code",
        defaultValue: "if (!formData.name) return '名称不能为空';\nreturn null;",
        placeholder: "返回错误文案表示校验不通过",
        tips: "开启 api / formData 补全，便于读取接口与表单字段",
        codeTitle: "提交前校验脚本",
        codeSignature: "function validate(formData: Record<string, any>, api: object): string | null",
        codeParams: [
          { name: "formData", type: "object", description: "当前表单数据" },
          { name: "api", type: "object", description: "页面全局 api 对象" }
        ],
        codeExamples: [
          { title: "必填校验", code: "if (!formData.name) return '名称不能为空';\nreturn null;" },
          { title: "数值范围", code: "if (formData.amount > 100000) return '金额不能超过 10 万';\nreturn null;" }
        ],
        codeInsertSnippets: [
          { group: "校验", label: "必填", snippet: "if (!formData.name) return '名称不能为空';" },
          { group: "校验", label: "数值范围", snippet: "if (formData.amount < 0) return '金额不能为负';" }
        ],
        codeValidateMode: "body",
        codeValidateParams: ["formData", "api"],
        codeReturnDesc: "返回 null 表示通过；返回字符串作为错误提示",
        codeMarkerOwner: "online-code-lab-validate",
        codeEnableApiCompletion: true,
        codeEnableFormDataCompletion: true,
        codeEnableComponentTree: false
      },
      {
        name: "exportScript",
        label: "导出脚本",
        type: "code",
        defaultValue: "return { fileName: 'export-' + Date.now() + '.xlsx' };",
        placeholder: "点击配置导出文件名与列",
        tips: "开启组件树后可复制其他组件 ID 参与导出",
        codeTitle: "导出脚本（组件树 + 多段示例）",
        codeSignature: "function buildExport(rows: any[]): { fileName: string; columns: any[] }",
        codeParams: [{ name: "rows", type: "any[]", description: "当前筛选结果" }],
        codeExample: "return { fileName: 'demo.xlsx', columns: [] };",
        codeExamples: [
          { title: "带时间戳文件名", code: "return { fileName: 'export-' + Date.now() + '.xlsx', columns: [] };" },
          { title: "只导出选中列", code: "return { fileName: 'selected.xlsx', columns: ['name', 'amount'] };" }
        ],
        codeInsertSnippets: [
          { group: "导出", label: "文件名模板", snippet: "'导出-' + new Date().toISOString() + '.xlsx'" }
        ],
        codeValidateMode: "body",
        codeValidateParams: ["rows"],
        codeReturnDesc: "返回 { fileName, columns } 由组件执行下载",
        codeMarkerOwner: "online-code-lab-export",
        codeEnableApiCompletion: false,
        codeEnableFormDataCompletion: false,
        codeEnableComponentTree: true
      }
    ],
    eventConfigs: [
      { name: "change", label: "内容变化", description: "任一代码框内容被修改时触发" },
      {
        name: "run",
        label: "执行完成",
        description: "组件执行脚本后触发",
        params: [{ name: "result", type: "any", description: "脚本返回值" }]
      }
    ],
    methods: [
      { name: "getScripts", label: "读取脚本", description: "返回四个代码框的当前内容" },
      { name: "run", label: "执行", description: "按当前配置执行脚本" }
    ]
  },
  null,
  2
);

const example: OnlineCompExample = {
  key: "code-lab",
  name: "代码编辑器参数全览",
  code: "code-lab",
  description:
    "code 控件全参数：body/expression 两种预检模式、参数说明、多段示例、可插入片段、api/formData/组件树补全、诊断 owner 隔离与返回值说明。",
  meta: CODE_LAB_META,
  sourcePc: CODE_LAB_SOURCE,
  sourceMobile: ""
};

export default example;
