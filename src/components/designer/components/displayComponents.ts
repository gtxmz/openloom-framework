/**
 * 展示组件配置
 * 定义所有展示类组件的注册配置
 */

import type { ComponentConfigModel } from "../types";
import { requireNonEmpty } from "../utils/propValidation";

/** 链接跳转目标：路由路径与外部链接至少配置一项（两项挂同一校验，按文案去重只提示一条） */
function validateLinkTarget(value: any, props: Record<string, any>): string | null {
  return String(props.route ?? "").trim() || String(props.href ?? "").trim() ? null : "请配置路由路径或外部链接";
}

export const displayComponents: ComponentConfigModel[] = [
  // 图片
  {
    type: "image",
    label: "图片",
    groupName: "展示组件",
    icon: "ep:picture",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "image",
      label: "图片",
      icon: "ep:picture",
      props: {
        src: "",
        alt: "图片",
        fit: "cover",
        width: "200px",
        height: "200px"
      }
    },
    propConfigs: [
      { name: "src", label: "图片地址", type: "input", placeholder: "请输入图片URL", validate: requireNonEmpty("请填写图片地址") },
      { name: "alt", label: "替代文本", type: "input", defaultValue: "图片", platform: ["pc"] },
      {
        name: "fit",
        label: "适应方式",
        type: "select",
        options: [
          { label: "填充", value: "fill" },
          { label: "包含", value: "contain" },
          { label: "覆盖", value: "cover" },
          { label: "无", value: "none" },
          { label: "缩小", value: "scale-down" }
        ],
        defaultValue: "cover"
      },
      { name: "width", label: "宽度", type: "input", defaultValue: "200px" },
      { name: "height", label: "高度", type: "input", defaultValue: "200px" },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ]
  },
  // 提示
  {
    type: "alert",
    label: "提示",
    groupName: "展示组件",
    icon: "ep:bell",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "alert",
      label: "提示",
      icon: "ep:bell",
      props: {
        title: "提示信息",
        type: "info",
        description: "",
        closable: true,
        showIcon: true
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "提示信息" },
      {
        name: "type",
        label: "类型",
        type: "select",
        platform: ["pc"],
        options: [
          { label: "成功", value: "success" },
          { label: "警告", value: "warning" },
          { label: "信息", value: "info" },
          { label: "错误", value: "error" }
        ],
        defaultValue: "info"
      },
      { name: "description", label: "描述", type: "textarea" },
      { name: "closable", label: "可关闭", type: "switch", defaultValue: true },
      { name: "showIcon", label: "显示图标", type: "switch", defaultValue: true, platform: ["pc"] },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ]
  },
  // 标签
  {
    type: "tag",
    label: "标签",
    groupName: "展示组件",
    icon: "ep:price-tag",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "tag",
      label: "标签",
      icon: "ep:price-tag",
      props: {
        text: "标签",
        type: "info",
        effect: "light",
        closable: false,
        size: "default"
      }
    },
    propConfigs: [
      { name: "text", label: "标签文字", type: "input", defaultValue: "标签" },
      {
        name: "type",
        label: "类型",
        type: "select",
        options: [
          { label: "成功", value: "success" },
          { label: "信息", value: "info" },
          { label: "警告", value: "warning" },
          { label: "危险", value: "danger" }
        ],
        defaultValue: "info"
      },
      {
        name: "effect",
        label: "主题",
        type: "select",
        options: [
          { label: "深色", value: "dark" },
          { label: "浅色", value: "light" },
          { label: "朴素", value: "plain" }
        ],
        defaultValue: "light"
      },
      { name: "closable", label: "可关闭", type: "switch", defaultValue: false },
      {
        name: "size",
        label: "尺寸",
        type: "select",
        platform: ["pc"],
        options: [
          { label: "大", value: "large" },
          { label: "默认", value: "default" },
          { label: "小", value: "small" }
        ],
        defaultValue: "default"
      },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ]
  },
  // 表格(ProTable)
  {
    type: "proTable",
    label: "表格",
    groupName: "展示组件",
    icon: "ep:grid",
    defaultSchema: {
      type: "proTable",
      label: "表格",
      icon: "ep:grid",
      props: {
        columnsCode: `const btn = () => h(resolveComponent("el-button"),
  {
    link:true,
    onclick:()=>{
      console.log("onClick")
    }
  },
  () => h(resolveComponent("icon"),
    {icon: "ep:plus"},
    ()=>{}
  )
)
return [
  { type: "index", label: "序号", width: 70 },
  { prop: "name", label: "姓名", minWidth: 120, search: { el: "input" } },
  { prop: "age", label: "年龄", width: 80 },
  { prop: "address", label: "地址", minWidth: 200 },
  { prop: "status", label: "状态",
    //自定义表头
    renderHeader: () => h(resolveComponent("el-tag"), {type:"success"},() => "状态"),
    search: { el: "select" },
    enum: [{ label: "启用", value: 1 }, { label: "禁用", value: 0 }],
    //自定义单元格内容
    render: ({ row }) => h(resolveComponent("el-tag"),
      { type: row.status === 1 ? "success" : "danger" },
      () => row.status === 1 ? "启用" : "禁用"
    )
  },
  { 
    prop: "operation",
    label: "操作",
    fixed: "right",
    width: 150,
    render: () => btn()
  }
]`,
        dataSourceType: "static",
        data: [
          { id: 1, name: "张三", age: 28, address: "北京市朝阳区", status: 1 },
          { id: 2, name: "李四", age: 32, address: "上海市浦东新区", status: 1 },
          { id: 3, name: "王五", age: 25, address: "广州市天河区", status: 0 }
        ],
        apiId: "",
        dataField: "data",
        totalField: "total",
        pagination: true,
        pageSize: 25,
        requestAuto: false,
        toolButton: ["refresh", "setting", "search"],
        border: true,
        stripe: true,
        size: "default",
        rowKey: "id",
        showHeader: true,
        showSearch: true,
        simpleSearch: true,
        selectionMode: "none",
        reserveSelection: false,
        defaultSort: {},
        hidden: false
      },
      headerChildren: []
    },
    propConfigs: [
      // --- 列配置 ---
      {
        name: "columnsCode",
        label: "列配置",
        type: "code",
        defaultValue: "",
        validate: requireNonEmpty("请配置列"),
        tips: '编写 JS 代码返回列数组，支持 render 函数自定义渲染。\n\n可用变量：\n- h: Vue 的 createElement 函数\n- api: 组件操作 API\n- resolveComponent: Vue 的组件解析函数，可通过组件名获取已注册组件\n- reactive: Vue 的响应式对象函数\n- ref: Vue 的响应式引用函数\n\n每列支持字段：\n- prop: 字段名\n- label: 列标题\n- width/minWidth: 列宽\n- type: "selection"|"index"|"radio"|"expand"|"sort"\n- fixed: "left"|"right" 固定列\n- sortable: 是否可排序\n- search: { el: "input"|"select"|"date-picker"|... } 搜索配置\n- enum: 枚举数据（格式化单元格+搜索下拉）\n- render: ({row, $index, column}) => h(...) 自定义渲染',
        codeTitle: "列配置代码编辑器",
        codeSignature: "(h, api, resolveComponent, reactive, ref) => ColumnProps[]",
        codeParams: [
          { name: "h", type: "Function", description: "Vue 的 createElement 函数，用于创建 VNode" },
          { name: "api", type: "Object", description: "组件操作 API，可调用 api.callMethod / api.setValue 等" },
          {
            name: "resolveComponent",
            type: "Function",
            description: "Vue 的 resolveComponent 函数，通过组件名获取已全局注册的组件"
          },
          { name: "reactive", type: "Function", description: "Vue 的 reactive 函数，创建响应式对象" },
          { name: "ref", type: "Function", description: "Vue 的 ref 函数，创建响应式引用" },
          { name: "row", type: "Object", description: "当前行数据（render 函数参数，解构后使用）" },
          { name: "$index", type: "Number", description: "当前行索引（render 函数参数，解构后使用）" },
          { name: "column", type: "Object", description: "当前列信息（render 函数参数，解构后使用）" }
        ],
        codeReturnDesc: "返回 ColumnProps 数组，每项描述一列的配置",
        codeEnableApiCompletion: true,
        codeEnableComponentTree: true,
        codeExample: `// 返回值必须是列数组（选择列由“选择模式”属性自动管理，无需手动添加）
const loading = ref(false)
const delData = (row) => {
  loading.value = true
  console.log("删除数据",row)
  setTimeout(()=>loading.value = false,2000)
}
return [
  { type: "index", label: "序号", width: 70 },
  { prop: "name", label: "姓名", minWidth: 120, search: { el: "input" } },
  { prop: "age", label: "年龄", width: 80 },
  { prop: "address", label: "地址", minWidth: 200 },
  { prop: "status", label: "状态", search: { el: "select" },
    enum: [{ label: "启用", value: 1 }, { label: "禁用", value: 0 }],
    render: ({ row }) => h(resolveComponent("el-tag"), { type: row.status === 1 ? "success" : "danger" }, () => row.status === 1 ? "启用" : "禁用")
  },
  { prop: "operation", label: "操作", fixed: "right", width: 150, 
    render: ({ row }) => h("div", [
      h(resolveComponent("el-button"), { link: true, type: "primary", onClick: () => console.log("编辑",row) },() => h(resolveComponent("icon"), {icon: "ep:edit"})),
      h(resolveComponent("el-button"), { link: true, type: "danger", loading: loading.value, onClick: () => delData(row) }, () => "删除"),
    ])}
]`
      },
      // --- 数据源配置 ---
      {
        name: "dataSourceType",
        label: "数据源类型",
        type: "select",
        options: [
          { label: "静态JSON", value: "static" },
          { label: "接口数据", value: "api" }
        ],
        defaultValue: "static"
      },
      {
        name: "data",
        label: "静态数据",
        type: "json",
        defaultValue: [],
        tips: "格式: [{name: '张三', age: 28, ...}, ...]",
        show: props => props.dataSourceType !== "api"
      },
      {
        name: "apiId",
        label: "数据接口",
        type: "api-select",
        defaultValue: "",
        validate: requireNonEmpty("请选择数据接口"),
        show: props => props.dataSourceType === "api"
      },
      {
        name: "dataField",
        label: "数据字段名",
        type: "data-field",
        defaultValue: "data",
        placeholder: "接口返回数据中表格数据的字段路径",
        tips: "从接口响应 JSON 中按路径提取数据列表，用 . 分隔层级",
        dataFieldApiIdProp: "apiId",
        show: props => props.dataSourceType === "api"
      },
      {
        name: "totalField",
        label: "总数字段名",
        type: "data-field",
        defaultValue: "total",
        placeholder: "接口返回数据中总条数的字段路径",
        dataFieldApiIdProp: "apiId",
        show: props => props.dataSourceType === "api"
      },
      {
        name: "requestAuto",
        label: "自动请求数据",
        type: "switch",
        defaultValue: false,
        tips: "开启后表格挂载时自动调用接口加载数据，关闭后需点击搜索按钮或通过事件代码触发",
        show: props => props.dataSourceType === "api"
      },
      // --- 分页配置 ---
      {
        name: "pagination",
        label: "显示分页",
        type: "switch",
        defaultValue: true
      },
      {
        name: "pageSize",
        label: "每页条数",
        type: "number",
        defaultValue: 25,
        min: 1,
        max: 500,
        show: props => props.pagination === true
      },
      // --- 工具按钮 ---
      {
        name: "toolButton",
        label: "工具按钮",
        type: "checkbox",
        // 搜索按钮仅对查询栏有效：关闭「显示查询栏」或开启「简约查询」后「搜索」选项禁用并自动剔除（AttributePanel 选项级 disabled 联动机制）
        options: props => [
          { label: "刷新", value: "refresh" },
          { label: "列设置", value: "setting" },
          { label: "搜索", value: "search", disabled: props.showSearch === false || props.simpleSearch !== false }
        ],
        defaultValue: ["refresh", "setting", "search"]
      },
      // --- 选择配置 ---
      {
        name: "selectionMode",
        label: "选择模式",
        type: "select",
        options: [
          { label: "无", value: "none" },
          { label: "单选（行高亮）", value: "single" },
          { label: "多选（复选框）", value: "multiple" }
        ],
        defaultValue: "none"
      },
      {
        name: "rowKey",
        label: "行唯一标识",
        type: "input",
        defaultValue: "id",
        placeholder: "行数据的唯一字段名",
        validate: (value, props) =>
          props.selectionMode !== "none" && !String(value ?? "").trim() ? "开启行选择时必须填写行唯一标识" : null,
        tips: "用于 row-key，多选和单选时必填"
      },
      {
        name: "reserveSelection",
        label: "跨分页保留选中",
        type: "switch",
        defaultValue: false,
        show: props => props.selectionMode === "multiple"
      },
      // --- 显示配置 ---
      {
        name: "defaultSort",
        label: "默认排序",
        type: "object-fields",
        defaultValue: {},
        itemFields: [
          { name: "prop", type: "input", placeholder: "排序字段名（列的字段名）" },
          {
            name: "order",
            type: "select",
            placeholder: "排序方式",
            options: [
              { label: "升序", value: "ascending" },
              { label: "降序", value: "descending" }
            ]
          }
        ],
        tips: "留空字段名则不启用默认排序"
      },
      {
        name: "rowClassNameCode",
        label: "行样式",
        type: "code",
        defaultValue: "",
        tips: "编写 JS 代码根据行数据返回 CSS 类名，控制整行的显示颜色。\n\n预设类名：\n- warning-row：警告色（黄）\n- success-row：成功色（绿）\n- danger-row：危险色（红）",
        codeTitle: "行样式代码编辑器",
        codeSignature: "(row, rowIndex) => string",
        codeParams: [
          { name: "row", type: "Object", description: "当前行数据" },
          { name: "rowIndex", type: "Number", description: "当前行索引（从 0 开始）" }
        ],
        codeReturnDesc:
          "返回行的 CSS 类名，可用预设类：warning-row（警告黄）、success-row（成功绿）、danger-row（危险红）；返回空字符串表示默认样式",
        codeExample: `// 示例：根据状态字段高亮不同行
if (row.status === 0) return "danger-row"
if (row.status === 2) return "warning-row"
if (row.status === 1) return "success-row"
return ""`
      },
      {
        name: "rowStyleCode",
        label: "自定义行样式",
        type: "code",
        defaultValue: "",
        tips: "当预设的 warning-row / success-row / danger-row 不满足需求时，可在此定义自定义行类名及样式，无需修改工程代码。\n\n返回一个对象：key 为行类名（需在「行样式」代码中返回同名类才会生效），value 为样式对象（支持任意 CSS 属性）。\n\n样式以高优先级注入，开启斑马纹、悬停时仍能正常显示。",
        codeTitle: "自定义行样式代码编辑器",
        codeSignature: "() => ({ [类名]: { [CSS属性]: 值 } })",
        codeParams: [],
        codeReturnDesc: "返回 类名 → 样式对象 的映射，样式对象支持任意 CSS 属性（camelCase 或 kebab-case 均可）",
        codeExample: `// key 为行类名（需在「行样式」代码中返回同名类），value 为该行样式
return {
  "vip-row": { background: "#f9f0ff", color: "#722ed1" },
  "frozen-row": { background: "#e6f7ff", "font-weight": "bold" }
}`
      },
      {
        name: "cellClassNameCode",
        label: "单元格样式",
        type: "code",
        defaultValue: "",
        tips: "编写 JS 代码根据行数据和列信息返回 CSS 类名，控制单个单元格的显示样式。\n\n预设类名：\n- warning-cell：警告色（黄）\n- success-cell：成功色（绿）\n- danger-cell：危险色（红）\n\n其他类名可在「自定义单元格样式」中定义；返回空字符串表示默认样式。",
        codeTitle: "单元格样式代码编辑器",
        codeSignature: "(row, column, rowIndex, columnIndex) => string",
        codeParams: [
          { name: "row", type: "Object", description: "当前行数据" },
          { name: "column", type: "Object", description: "当前列信息（column.property 为列字段名）" },
          { name: "rowIndex", type: "Number", description: "当前行索引（从 0 开始）" },
          { name: "columnIndex", type: "Number", description: "当前列索引（从 0 开始）" }
        ],
        codeReturnDesc:
          "返回单元格的 CSS 类名，可用预设类：warning-cell（警告黄）、success-cell（成功绿）、danger-cell（危险红）；返回空字符串表示默认样式",
        codeExample: `// 示例：将 status 列中值为 0 的单元格标记为红色（预设类）
if (column.property === "status" && row.status === 0) return "danger-cell"
return ""`
      },
      {
        name: "cellStyleCode",
        label: "自定义单元格样式",
        type: "code",
        defaultValue: "",
        tips: "定义单元格类名及样式，无需修改工程代码。\n\n返回一个对象：key 为单元格类名（需在「单元格样式」代码中返回同名类才会生效），value 为样式对象（支持任意 CSS 属性）。\n\n样式以高优先级注入，开启斑马纹、悬停时仍能正常显示；同一单元格同时命中行样式和单元格样式时，单元格样式优先。",
        codeTitle: "自定义单元格样式代码编辑器",
        codeSignature: "() => ({ [类名]: { [CSS属性]: 值 } })",
        codeParams: [],
        codeReturnDesc: "返回 类名 → 样式对象 的映射，样式对象支持任意 CSS 属性（camelCase 或 kebab-case 均可）",
        codeExample: `// key 为单元格类名（需在「单元格样式」代码中返回同名类），value 为该单元格样式
return {
  "cell-danger": { background: "#fef0f0", color: "#f56c6c", "font-weight": "bold" },
  "cell-muted": { color: "#c0c4cc" }
}`
      },
      {
        name: "spanMethodCode",
        label: "合并行/列",
        type: "code",
        defaultValue: "",
        tips: "编写 JS 代码实现表格行或列的合并。\n\n每个单元格渲染时都会调用该函数，通过返回 rowspan / colspan 控制合并：\n- 返回 [rowspan, colspan] 数组\n- 返回 { rowspan, colspan } 对象\n- 返回 [0, 0] 表示隐藏该单元格\n- 不写 return 表示不合并（1×1）",
        codeTitle: "合并行/列代码编辑器",
        codeSignature: "(row, column, rowIndex, columnIndex, data) => [rowspan, colspan]",
        codeParams: [
          { name: "row", type: "Object", description: "当前行数据" },
          { name: "column", type: "Object", description: "当前列信息（column.property 为列字段名）" },
          { name: "rowIndex", type: "Number", description: "当前行索引（从 0 开始）" },
          { name: "columnIndex", type: "Number", description: "当前列索引（从 0 开始）" },
          { name: "data", type: "Array", description: "表格全量数据（用于前后行对比计算合并行数）" }
        ],
        codeReturnDesc:
          "返回 [rowspan, colspan] 数组或 { rowspan, colspan } 对象；返回 [0, 0] 表示隐藏该单元格；不写 return 表示不合并",
        codeExample: `// 示例1：第一列相同值的行合并（需数据已按该字段排序）
if (columnIndex === 0) {
  if (rowIndex === 0 || row.name !== data[rowIndex - 1].name) {
    // 计算连续相同值的行数
    let span = 1
    for (let i = rowIndex + 1; i < data.length; i++) {
      if (data[i].name === row.name) span++
      else break
    }
    return [span, 1]
  }
  return [0, 0] // 已被合并的单元格隐藏
}

// 示例2：合并第一行所有列（标题行）
if (rowIndex === 0 && columnIndex === 0) return [1, 5]
if (rowIndex === 0) return [0, 0]`
      },
      { name: "border", label: "边框", type: "switch", defaultValue: true },
      { name: "stripe", label: "斑马纹", type: "switch", defaultValue: true },
      {
        name: "size",
        label: "尺寸",
        type: "select",
        options: [
          { label: "大", value: "large" },
          { label: "默认", value: "default" },
          { label: "小", value: "small" }
        ],
        defaultValue: "default"
      },
      { name: "showHeader", label: "显示表头", type: "switch", defaultValue: true },
      { name: "showSearch", label: "显示查询栏", type: "switch", defaultValue: true },
      {
        name: "simpleSearch",
        label: "简约查询",
        type: "switch",
        defaultValue: true,
        tips: "开启时查询控件收到列头（点击列名右侧图标填写），只挂查询不显示列的字段收进「更多筛选」；关闭则恢复顶部查询栏"
      },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "selection-change",
        label: "选中变化",
        description: "多选时选中行发生变化时触发",
        params: [{ name: "selection", type: "array", description: "当前选中行数组" }]
      },
      {
        name: "current-change",
        label: "当前行变化",
        description: "单选时当前行发生变化时触发",
        params: [
          { name: "currentRow", type: "object", description: "当前行数据" },
          { name: "oldCurrentRow", type: "object", description: "上一行数据" }
        ]
      },
      {
        name: "select",
        label: "勾选行",
        description: "用户手动勾选某行时触发",
        params: [
          { name: "selection", type: "array", description: "当前选中行数组" },
          { name: "row", type: "object", description: "被勾选的行数据" }
        ]
      },
      {
        name: "select-all",
        label: "全选",
        description: "用户手动全选时触发",
        params: [{ name: "selection", type: "array", description: "当前选中行数组" }]
      },
      {
        name: "row-click",
        label: "行点击",
        description: "某一行被点击时触发",
        params: [
          { name: "row", type: "object", description: "被点击的行数据" },
          { name: "column", type: "object", description: "被点击的列配置" },
          { name: "event", type: "MouseEvent", description: "鼠标事件对象" }
        ]
      },
      {
        name: "sort-change",
        label: "排序变化",
        description: "排序条件发生变化时触发",
        params: [
          { name: "column", type: "object", description: "排序列" },
          { name: "prop", type: "string", description: "排序字段名" },
          { name: "order", type: "string", description: "排序顺序" }
        ]
      },
      {
        name: "search",
        label: "搜索",
        description: "点击搜索按钮时触发",
        params: [{ name: "searchParam", type: "object", description: "当前搜索参数" }]
      },
      {
        name: "reset",
        label: "重置",
        description: "点击重置按钮时触发",
        params: []
      }
    ],
    methods: [
      {
        name: "getTableList",
        label: "刷新数据",
        description: "清空选中并重新获取表格数据",
        returns: "void"
      },
      {
        name: "search",
        label: "搜索",
        description: "执行搜索操作",
        returns: "void"
      },
      {
        name: "reset",
        label: "重置",
        description: "重置搜索条件",
        returns: "void"
      },
      {
        name: "clearSelection",
        label: "清空选中",
        description: "清空所有多选选中状态",
        returns: "void"
      },
      {
        name: "getSelectionRows",
        label: "获取选中行",
        description: "获取当前多选选中的行数据",
        returns: "any[]"
      },
      {
        name: "setCurrentRow",
        label: "设置当前行",
        description: "设置某行为当前行（仅对单选模式有效）",
        params: [{ name: "row", type: "any", description: "要设置为当前行的数据" }]
      },
      {
        name: "toggleRowSelection",
        label: "切换行选中",
        description: "切换某行的选中状态",
        params: [
          { name: "row", type: "any", description: "要切换选中状态的行数据" },
          { name: "selected", type: "boolean", description: "是否选中" }
        ]
      },
      {
        name: "getProTableRef",
        label: "获取组件实例",
        description: "获取 ProTable 组件实例，可用于高级操作，如访问内部 el-table、获取分页信息等",
        returns: "ProTable 组件实例"
      }
    ]
  },
  // 头像
  {
    type: "avatar",
    label: "头像",
    groupName: "展示组件",
    icon: "carbon:user-avatar",
    defaultSchema: {
      type: "avatar",
      label: "头像",
      icon: "carbon:user-avatar",
      props: {
        shape: "circle",
        size: "default",
        src: "",
        icon: "",
        fit: "cover",
        alt: ""
      }
    },
    propConfigs: [
      {
        name: "shape",
        label: "形状",
        type: "select",
        options: [
          { label: "圆形", value: "circle" },
          { label: "方形", value: "square" }
        ],
        defaultValue: "circle"
      },
      {
        name: "size",
        label: "尺寸",
        type: "select",
        options: [
          { label: "大", value: "large" },
          { label: "默认", value: "default" },
          { label: "小", value: "small" }
        ],
        defaultValue: "default"
      },
      { name: "src", label: "图片地址", type: "input", placeholder: "请输入图片URL" },
      { name: "icon", label: "图标名", type: "icon" },
      {
        name: "fit",
        label: "适应方式",
        type: "select",
        options: [
          { label: "填充", value: "fill" },
          { label: "包含", value: "contain" },
          { label: "覆盖", value: "cover" },
          { label: "无", value: "none" },
          { label: "缩小", value: "scale-down" }
        ],
        defaultValue: "cover"
      },
      { name: "alt", label: "替代文本", type: "input" },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ]
  },
  // 日历
  {
    type: "calendar",
    label: "日历",
    groupName: "展示组件",
    icon: "ep:calendar",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "calendar",
      label: "日历",
      icon: "ep:calendar",
      props: {}
    },
    propConfigs: [{ name: "hidden", label: "隐藏", type: "switch", defaultValue: false }],
    eventConfigs: [
      {
        name: "select",
        label: "选择日期",
        description: "移动端日历弹窗确认选择日期时触发",
        params: [{ name: "date", type: "string", description: "选中日期，格式 YYYY-MM-DD" }],
        platform: ["mobile"]
      }
    ],
    methods: [
      {
        name: "pickDay",
        label: "选中日期",
        description: "选中指定日期",
        params: [{ name: "date", type: "string", description: "日期字符串，如 2026-07-05" }]
      },
      {
        name: "selectDate",
        label: "设置选中日期",
        description: "设置日历选中的日期",
        params: [{ name: "date", type: "string", description: "日期字符串，如 2026-07-05" }]
      }
    ]
  },
  // 走马灯
  {
    type: "carousel",
    label: "走马灯",
    groupName: "展示组件",
    icon: "carbon:carousel-horizontal",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "carousel",
      label: "走马灯",
      icon: "carbon:carousel-horizontal",
      props: {
        height: "200px",
        initialIndex: 0,
        trigger: "hover",
        autoplay: true,
        interval: 3000,
        indicatorPosition: "",
        arrow: "hover",
        type: "",
        loop: true,
        direction: "horizontal",
        items: [
          { src: "https://fakeimg.pl/600x200/?text=Slide1", alt: "轮播图1" },
          { src: "https://fakeimg.pl/600x200/?text=Slide2", alt: "轮播图2" }
        ]
      }
    },
    propConfigs: [
      { name: "height", label: "高度", type: "input", defaultValue: "200px" },
      { name: "initialIndex", label: "初始索引", type: "number", defaultValue: 0, min: 0, platform: ["pc"] },
      {
        name: "trigger",
        label: "触发方式",
        type: "select",
        platform: ["pc"],
        options: [
          { label: "悬停", value: "hover" },
          { label: "点击", value: "click" }
        ],
        defaultValue: "hover"
      },
      { name: "autoplay", label: "自动播放", type: "switch", defaultValue: true },
      { name: "interval", label: "间隔时间(ms)", type: "number", defaultValue: 3000, min: 0, step: 100 },
      {
        name: "indicatorPosition",
        label: "指示器位置",
        type: "select",
        options: [
          { label: "默认", value: "" },
          { label: "外部", value: "outside" },
          { label: "隐藏", value: "none" }
        ],
        defaultValue: ""
      },
      {
        name: "arrow",
        label: "切换箭头",
        type: "select",
        platform: ["pc"],
        options: [
          { label: "始终显示", value: "always" },
          { label: "悬停显示", value: "hover" },
          { label: "从不显示", value: "never" }
        ],
        defaultValue: "hover"
      },
      {
        name: "type",
        label: "类型",
        type: "select",
        platform: ["pc"],
        options: [
          { label: "默认", value: "" },
          { label: "卡片", value: "card" }
        ],
        defaultValue: ""
      },
      { name: "loop", label: "循环", type: "switch", defaultValue: true },
      {
        name: "direction",
        label: "方向",
        type: "select",
        platform: ["pc"],
        options: [
          { label: "水平", value: "horizontal" },
          { label: "垂直", value: "vertical" }
        ],
        defaultValue: "horizontal"
      },
      {
        name: "items",
        label: "轮播项",
        type: "list-items",
        defaultValue: [
          { src: "https://fakeimg.pl/600x200/?text=Slide1", alt: "轮播图1" },
          { src: "https://fakeimg.pl/600x200/?text=Slide2", alt: "轮播图2" }
        ],
        addLabel: "+ 添加轮播图",
        itemFields: [
          { name: "src", type: "input", placeholder: "图片 URL", defaultValue: "https://fakeimg.pl/600x200/?text=Slide" },
          { name: "alt", type: "input", placeholder: "图片描述（选填）" }
        ]
      },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "切换",
        description: "幻灯片切换时触发",
        params: [
          { name: "activeIndex", type: "number", description: "当前激活的幻灯片索引" },
          { name: "oldActiveIndex", type: "number", description: "上一个激活的幻灯片索引" }
        ]
      }
    ],
    methods: [
      {
        name: "setActiveItem",
        label: "切换幻灯片",
        description: "手动切换到指定幻灯片",
        params: [{ name: "index", type: "number", description: "目标幻灯片的索引" }]
      },
      { name: "prev", label: "上一张", description: "切换到上一张幻灯片" },
      { name: "next", label: "下一张", description: "切换到下一张幻灯片" }
    ]
  },
  // 描述列表
  {
    type: "descriptions",
    label: "描述列表",
    groupName: "展示组件",
    icon: "mdi:list-box-outline",
    defaultSchema: {
      type: "descriptions",
      label: "描述列表",
      icon: "mdi:list-box-outline",
      props: {
        title: "用户信息",
        extra: "",
        border: true,
        column: 3,
        direction: "horizontal",
        size: "default",
        colon: true,
        labelAlign: "left",
        items: [
          { label: "用户名", value: "张三" },
          { label: "手机号", value: "13800138000" },
          { label: "地址", value: "北京市朝阳区" }
        ]
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "用户信息" },
      { name: "extra", label: "扩展文本", type: "input" },
      { name: "border", label: "边框", type: "switch", defaultValue: true },
      { name: "column", label: "列数", type: "number", defaultValue: 3, min: 1 },
      {
        name: "direction",
        label: "方向",
        type: "select",
        options: [
          { label: "垂直", value: "vertical" },
          { label: "水平", value: "horizontal" }
        ],
        defaultValue: "horizontal"
      },
      {
        name: "size",
        label: "尺寸",
        type: "select",
        options: [
          { label: "大", value: "large" },
          { label: "默认", value: "default" },
          { label: "小", value: "small" }
        ],
        defaultValue: "default"
      },
      { name: "colon", label: "显示冒号", type: "switch", defaultValue: true },
      {
        name: "labelAlign",
        label: "标签对齐",
        type: "select",
        options: [
          { label: "左对齐", value: "left" },
          { label: "居中", value: "center" },
          { label: "右对齐", value: "right" }
        ],
        defaultValue: "left"
      },
      {
        name: "items",
        label: "描述项",
        type: "list-items",
        defaultValue: [
          { label: "用户名", value: "张三" },
          { label: "手机号", value: "13800138000" },
          { label: "地址", value: "北京市朝阳区" }
        ],
        addLabel: "+ 添加描述项",
        itemFields: [
          { name: "label", type: "input", placeholder: "标签名", defaultValue: "标签" },
          { name: "value", type: "input", placeholder: "内容", defaultValue: "内容" }
        ]
      },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ]
  },
  // 统计
  {
    type: "statistic",
    label: "统计",
    groupName: "展示组件",
    icon: "ep:data-analysis",
    defaultSchema: {
      type: "statistic",
      label: "统计",
      icon: "ep:data-analysis",
      props: {
        title: "统计值",
        value: 0,
        precision: 0,
        prefix: "",
        suffix: "",
        groupSeparator: false
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "统计值" },
      { name: "value", label: "数值", type: "number", defaultValue: 0 },
      { name: "precision", label: "精度", type: "number", defaultValue: 0, min: 0 },
      { name: "prefix", label: "前缀", type: "input" },
      { name: "suffix", label: "后缀", type: "input" },
      { name: "groupSeparator", label: "千分位分隔", type: "switch", defaultValue: false },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ]
  },
  // 树形控件
  {
    type: "tree",
    label: "树形控件",
    groupName: "展示组件",
    icon: "carbon:tree-view-alt",
    defaultSchema: {
      type: "tree",
      label: "树形控件",
      icon: "carbon:tree-view-alt",
      props: {
        data: [
          {
            id: 1,
            label: "一级节点1",
            children: [
              { id: 11, label: "二级节点1-1" },
              { id: 12, label: "二级节点1-2" }
            ]
          },
          {
            id: 2,
            label: "一级节点2",
            children: [{ id: 21, label: "二级节点2-1" }]
          }
        ],
        showCheckbox: false,
        showAllNode: true,
        allNodeLabel: "全部",
        defaultExpandAll: true,
        renderAfterExpand: false,
        expandOnClickNode: false,
        checkOnClickNode: false,
        highlightCurrent: true,
        accordion: false,
        indent: 16,
        icon: "",
        nodeKey: "id",
        labelKey: "label",
        childrenKey: "children",
        showSearch: true,
        searchPlaceholder: "输入关键字进行过滤",
        showExpandToolbar: true,
        fitContentWidth: true,
        height: ""
      }
    },
    propConfigs: [
      // --- 数据源配置 ---
      {
        name: "dataSourceType",
        label: "数据源类型",
        type: "select",
        options: [
          { label: "静态JSON", value: "static" },
          { label: "接口数据", value: "api" }
        ],
        defaultValue: "static"
      },
      {
        name: "data",
        label: "树形数据",
        type: "json",
        defaultValue: [
          {
            id: 1,
            label: "一级节点1",
            children: [
              { id: 11, label: "二级节点1-1" },
              { id: 12, label: "二级节点1-2" }
            ]
          },
          {
            id: 2,
            label: "一级节点2",
            children: [{ id: 21, label: "二级节点2-1" }]
          }
        ],
        tips: "格式: [{id, label, children?: [...]}]",
        show: props => props.dataSourceType !== "api"
      },
      {
        name: "apiId",
        label: "数据接口",
        type: "api-select",
        defaultValue: "",
        validate: requireNonEmpty("请选择数据接口"),
        show: props => props.dataSourceType === "api"
      },
      {
        name: "dataField",
        label: "数据字段名",
        type: "data-field",
        defaultValue: "data",
        placeholder: "接口返回数据中树形数据的字段路径",
        tips: "从接口响应 JSON 中按路径提取数据列表，用 . 分隔层级",
        dataFieldApiIdProp: "apiId",
        show: props => props.dataSourceType === "api"
      },
      {
        name: "requestAuto",
        label: "自动请求数据",
        type: "switch",
        defaultValue: true,
        tips: "开启后组件挂载时自动调用接口加载数据",
        show: props => props.dataSourceType === "api"
      },
      { name: "showCheckbox", label: "复选框", type: "switch", defaultValue: false },
      {
        name: "showAllNode",
        label: "显示“全部”节点",
        type: "switch",
        defaultValue: true,
        tips: "数据顶部显示“全部”节点，点击即取消当前选中（该节点 key 为空串）；复选框模式下不显示"
      },
      {
        name: "allNodeLabel",
        label: "“全部”节点文案",
        type: "input",
        defaultValue: "全部",
        show: props => props.showAllNode !== false
      },
      { name: "defaultExpandAll", label: "默认展开全部", type: "switch", defaultValue: true },
      { name: "renderAfterExpand", label: "展开后渲染", type: "switch", defaultValue: false },
      { name: "expandOnClickNode", label: "点击展开", type: "switch", defaultValue: false },
      { name: "checkOnClickNode", label: "点击选中", type: "switch", defaultValue: false },
      {
        name: "highlightCurrent",
        label: "高亮当前节点",
        type: "switch",
        defaultValue: true,
        tips: "点击节点后该行整行高亮（单选定位效果）"
      },
      { name: "accordion", label: "手风琴模式", type: "switch", defaultValue: false },
      { name: "indent", label: "缩进", type: "number", defaultValue: 16, min: 0 },
      { name: "icon", label: "自定义图标", type: "icon", tips: "替换父节点的展开/折叠箭头图标" },
      { name: "nodeKey", label: "节点Key", type: "input", defaultValue: "id" },
      { name: "labelKey", label: "标签字段", type: "input", defaultValue: "label" },
      { name: "childrenKey", label: "子节点字段", type: "input", defaultValue: "children" },
      { name: "showSearch", label: "显示过滤框", type: "switch", defaultValue: true },
      {
        name: "searchPlaceholder",
        label: "过滤框占位",
        type: "input",
        defaultValue: "输入关键字进行过滤",
        show: props => props.showSearch !== false
      },
      { name: "showExpandToolbar", label: "展开/折叠全部按钮", type: "switch", defaultValue: true },
      {
        name: "fitContentWidth",
        label: "贴合最宽行",
        type: "switch",
        defaultValue: true,
        tips: "开启：内容宽度贴合最宽节点（文字完整显示），超出组件宽度时出现横向滚动条；关闭：超宽文字被裁剪（Element Plus 原生行为）"
      },
      { name: "height", label: "滚动区高度", type: "input", defaultValue: "", placeholder: "留空或 100% 撑满父容器", tips: "留空或 100%：撑满父容器高度，内容超出时内部滚动；填写固定值（如 300px）则按该高度滚动" },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "node-click",
        label: "节点点击",
        description: "节点被点击时触发",
        params: [
          { name: "data", type: "object", description: "节点数据" },
          { name: "node", type: "object", description: "节点对象" },
          { name: "component", type: "object", description: "节点组件实例" }
        ]
      },
      {
        name: "node-expand",
        label: "节点展开",
        description: "节点被展开时触发",
        params: [
          { name: "data", type: "object", description: "节点数据" },
          { name: "node", type: "object", description: "节点对象" },
          { name: "component", type: "object", description: "节点组件实例" }
        ]
      },
      {
        name: "check-change",
        label: "勾选变化",
        description: "节点勾选状态变化时触发",
        params: [
          { name: "data", type: "object", description: "节点数据" },
          { name: "checked", type: "boolean", description: "是否勾选" },
          { name: "indeterminate", type: "boolean", description: "是否半选" }
        ]
      },
      {
        name: "current-change",
        label: "当前节点变化",
        description: "当前选中节点变化时触发",
        params: [
          { name: "data", type: "object", description: "节点数据" },
          { name: "node", type: "object", description: "节点对象" }
        ]
      }
    ]
  },
  // 链接
  {
    type: "link",
    label: "链接",
    groupName: "展示组件",
    icon: "ep:link",
    defaultSchema: {
      type: "link",
      label: "链接",
      icon: "ep:link",
      props: {
        text: "链接文本",
        type: "primary",
        underline: "always",
        disabled: false,
        href: "",
        route: "",
        target: "_self"
      }
    },
    propConfigs: [
      { name: "text", label: "链接文本", type: "input", defaultValue: "链接文本" },
      {
        name: "type",
        label: "类型",
        type: "select",
        options: [
          { label: "主要", value: "primary" },
          { label: "成功", value: "success" },
          { label: "警告", value: "warning" },
          { label: "危险", value: "danger" },
          { label: "信息", value: "info" },
          { label: "默认", value: "default" }
        ],
        defaultValue: "primary"
      },
      {
        name: "underline",
        label: "下划线",
        type: "select",
        options: [
          { label: "始终显示", value: "always" },
          { label: "悬停显示", value: "hover" },
          { label: "不显示", value: "never" }
        ],
        defaultValue: "always"
      },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false },
      {
        name: "route",
        label: "路由路径",
        type: "input",
        placeholder: "/dashboard 或 /user/detail?id=1",
        validate: validateLinkTarget,
        tips: "填写 Vue Router 路由路径，优先于外部链接"
      },
      {
        name: "href",
        label: "外部链接",
        type: "input",
        placeholder: "https://example.com",
        validate: validateLinkTarget,
        show: props => !props.route
      },
      {
        name: "target",
        label: "打开方式",
        type: "select",
        options: [
          { label: "当前窗口", value: "_self" },
          { label: "新窗口", value: "_blank" },
          { label: "父窗口", value: "_parent" },
          { label: "顶层窗口", value: "_top" }
        ],
        defaultValue: "_self",
        show: props => !!props.href && !props.route
      },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "click",
        label: "点击",
        description: "链接被点击时触发",
        params: [{ name: "event", type: "MouseEvent", description: "鼠标事件对象" }]
      }
    ]
  },
  // 文本
  {
    type: "elText",
    label: "文本",
    groupName: "展示组件",
    icon: "mdi:clipboard-text-outline",
    defaultSchema: {
      type: "elText",
      label: "文本",
      icon: "mdi:clipboard-text-outline",
      props: {
        content: "文本内容",
        type: "",
        size: "default",
        tag: "span",
        truncated: false
      }
    },
    propConfigs: [
      { name: "content", label: "文本内容", type: "textarea", defaultValue: "文本内容", validate: requireNonEmpty("请填写文本内容") },
      {
        name: "type",
        label: "类型",
        type: "select",
        options: [
          { label: "主要", value: "primary" },
          { label: "成功", value: "success" },
          { label: "警告", value: "warning" },
          { label: "危险", value: "danger" },
          { label: "信息", value: "info" },
          { label: "默认", value: "" }
        ],
        defaultValue: ""
      },
      {
        name: "size",
        label: "尺寸",
        type: "select",
        options: [
          { label: "大", value: "large" },
          { label: "默认", value: "default" },
          { label: "小", value: "small" }
        ],
        defaultValue: "default"
      },
      {
        name: "tag",
        label: "标签类型",
        type: "select",
        options: [
          { label: "span", value: "span" },
          { label: "p", value: "p" },
          { label: "div", value: "div" },
          { label: "h1", value: "h1" },
          { label: "h2", value: "h2" },
          { label: "h3", value: "h3" },
          { label: "h4", value: "h4" },
          { label: "h5", value: "h5" },
          { label: "h6", value: "h6" }
        ],
        defaultValue: "span"
      },
      { name: "truncated", label: "截断显示", type: "switch", defaultValue: false, tips: "超出容器宽度时显示省略号" },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ]
  },
  // 文字提示
  {
    type: "tooltip",
    label: "文字提示",
    groupName: "展示组件",
    icon: "ep:chat-dot-round",
    isContainer: true,
    defaultSchema: {
      type: "tooltip",
      label: "文字提示",
      icon: "ep:chat-dot-round",
      props: {
        content: "提示文字",
        placement: "top",
        effect: "dark",
        disabled: false,
        offset: 12,
        transition: "el-fade-in-linear",
        showAfter: 0,
        hideAfter: 200,
        popperOptions: {}
      }
    },
    propConfigs: [
      {
        name: "content",
        label: "提示内容",
        type: "textarea",
        placeholder: "输入鼠标悬浮时显示的提示文字",
        validate: requireNonEmpty("请填写提示内容")
      },
      {
        name: "placement",
        label: "出现位置",
        type: "select",
        options: [
          { label: "上方", value: "top" },
          { label: "上方开始", value: "top-start" },
          { label: "上方结束", value: "top-end" },
          { label: "下方", value: "bottom" },
          { label: "下方开始", value: "bottom-start" },
          { label: "下方结束", value: "bottom-end" },
          { label: "左侧", value: "left" },
          { label: "左侧开始", value: "left-start" },
          { label: "左侧结束", value: "left-end" },
          { label: "右侧", value: "right" },
          { label: "右侧开始", value: "right-start" },
          { label: "右侧结束", value: "right-end" }
        ],
        defaultValue: "top"
      },
      {
        name: "effect",
        label: "主题",
        type: "select",
        options: [
          { label: "深色", value: "dark" },
          { label: "浅色", value: "light" }
        ],
        defaultValue: "dark"
      },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false },
      {
        name: "visible",
        label: "手动控制显隐",
        type: "switch",
        defaultValue: undefined,
        tips: "开启后 Tooltip 默认隐藏，需通过 api.callMethod 调用 show/hide 控制显隐；\n关闭后恢复鼠标悬浮触发的默认行为"
      },
      { name: "offset", label: "偏移距离", type: "number", defaultValue: 12 },
      { name: "showAfter", label: "显示延迟(ms)", type: "number", defaultValue: 0 },
      { name: "hideAfter", label: "隐藏延迟(ms)", type: "number", defaultValue: 200 },
      {
        name: "showArrow",
        label: "显示箭头",
        type: "switch",
        defaultValue: true
      },
      {
        name: "popperClass",
        label: "弹出层类名",
        type: "input",
        placeholder: "自定义 tooltip 弹出层的 CSS 类名"
      },
      {
        name: "enterable",
        label: "鼠标可进入弹出层",
        type: "switch",
        defaultValue: true
      },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      { name: "show", label: "显示时", description: "tooltip 显示时触发" },
      { name: "hide", label: "隐藏时", description: "tooltip 隐藏时触发" }
    ],
    methods: [
      {
        name: "show",
        label: "显示",
        description: "手动显示 tooltip（需开启手动控制显隐）",
        params: [
          {
            name: "options",
            type: "number | { duration?: number, waitHover?: boolean }",
            description:
              "显示配置：传数字则为自动隐藏延迟(ms)；传对象可配置 duration（自动隐藏延迟）和 waitHover（保持显示直到鼠标悬停后恢复默认行为）",
            optional: true
          }
        ]
      },
      { name: "hide", label: "隐藏", description: "手动隐藏 tooltip（需开启手动控制显隐）" }
    ]
  },

  // 图标
  {
    type: "icon",
    label: "图标",
    groupName: "展示组件",
    icon: "ep:star",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "icon",
      label: "图标",
      icon: "ep:star",
      props: {
        icon: "ep:star-filled",
        size: 24,
        color: ""
      }
    },
    propConfigs: [
      { name: "icon", label: "图标", type: "icon", defaultValue: "ep:star-filled" },
      { name: "size", label: "大小", type: "number", defaultValue: 24, min: 8, max: 200, step: 1 },
      { name: "color", label: "颜色", type: "color", defaultValue: "" },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ]
  },
  // HTML
  {
    type: "html",
    label: "HTML",
    groupName: "展示组件",
    icon: "mdi:language-html5",
    isContainer: false,
    defaultSchema: {
      type: "html",
      label: "HTML",
      icon: "mdi:language-html5",
      props: {
        content: "<p>请输入HTML内容</p>"
      },
      children: []
    },
    propConfigs: [
      {
        name: "content",
        label: "HTML内容",
        type: "textarea",
        defaultValue: "<p>请输入HTML内容</p>",
        placeholder: "输入HTML代码",
        validate: requireNonEmpty("请填写 HTML 内容")
      }
    ]
  },
  // Markdown
  {
    type: "markdown",
    label: "Markdown",
    groupName: "展示组件",
    icon: "mdi:language-markdown-outline",
    isContainer: false,
    defaultSchema: {
      type: "markdown",
      label: "Markdown",
      icon: "mdi:language-markdown-outline",
      props: {
        content: "# Markdown\n请输入Markdown内容"
      },
      children: []
    },
    propConfigs: [
      {
        name: "content",
        label: "Markdown内容",
        type: "textarea",
        defaultValue: "# Markdown\n请输入Markdown内容",
        placeholder: "输入Markdown内容",
        validate: requireNonEmpty("请填写 Markdown 内容")
      }
    ]
  },
  // 富文本展示
  {
    type: "richTextDisplay",
    label: "富文本展示",
    groupName: "展示组件",
    icon: "mdi:format-text",
    isContainer: false,
    defaultSchema: {
      type: "richTextDisplay",
      label: "富文本展示",
      icon: "mdi:format-text",
      props: {
        content: ""
      },
      children: []
    },
    propConfigs: [
      {
        name: "content",
        label: "HTML内容",
        type: "textarea",
        defaultValue: "",
        placeholder: "粘贴富文本编辑器产出的HTML内容",
        validate: requireNonEmpty("请填写内容")
      },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ]
  },
  // 二维码
  {
    type: "qrcode",
    label: "二维码",
    groupName: "展示组件",
    icon: "mdi:qrcode",
    platform: ["pc", "mobile"],
    isContainer: false,
    defaultSchema: {
      type: "qrcode",
      label: "二维码",
      icon: "mdi:qrcode",
      props: {
        content: "https://example.com",
        size: 128,
        color: "#000000",
        bgColor: "#ffffff",
        errorCorrectionLevel: "M"
      },
      children: []
    },
    propConfigs: [
      { name: "content", label: "内容", type: "textarea", defaultValue: "https://example.com", validate: requireNonEmpty("请填写内容") },
      { name: "size", label: "尺寸", type: "number", defaultValue: 128, min: 32, max: 512, step: 1 },
      { name: "color", label: "前景色", type: "color", defaultValue: "#000000" },
      { name: "bgColor", label: "背景色", type: "color", defaultValue: "#ffffff" },
      {
        name: "errorCorrectionLevel",
        label: "容错级别",
        type: "select",
        options: [
          { label: "L (7%)", value: "L" },
          { label: "M (15%)", value: "M" },
          { label: "Q (25%)", value: "Q" },
          { label: "H (30%)", value: "H" }
        ],
        defaultValue: "M"
      },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ]
  },
  // 条形码
  {
    type: "barcode",
    label: "条形码",
    groupName: "展示组件",
    icon: "mdi:barcode",
    isContainer: false,
    defaultSchema: {
      type: "barcode",
      label: "条形码",
      icon: "mdi:barcode",
      props: {
        content: "1234567890",
        format: "CODE128",
        width: 2,
        height: 100,
        displayValue: true,
        fontSize: 16,
        lineColor: "#000000",
        background: "#ffffff"
      },
      children: []
    },
    propConfigs: [
      {
        name: "format",
        label: "条形码格式",
        type: "select",
        options: [
          { label: "CODE128", value: "CODE128" },
          { label: "CODE39", value: "CODE39" },
          { label: "EAN13", value: "EAN13" },
          { label: "EAN8", value: "EAN8" },
          { label: "UPC", value: "UPC" }
        ],
        defaultValue: "CODE128"
      },
      { name: "width", label: "线条宽度", type: "number", defaultValue: 2, min: 1, max: 10, step: 1 },
      { name: "height", label: "高度", type: "number", defaultValue: 100, min: 20, max: 500, step: 1 },
      { name: "displayValue", label: "显示文字", type: "switch", defaultValue: true },
      { name: "fontSize", label: "字体大小", type: "number", defaultValue: 16, min: 8, max: 48, step: 1 },
      { name: "lineColor", label: "线条颜色", type: "color", defaultValue: "#000000" },
      { name: "background", label: "背景色", type: "color", defaultValue: "#ffffff" },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ]
  },
  // 视频播放器
  {
    type: "videoPlayer",
    label: "视频播放器",
    groupName: "展示组件",
    icon: "ep:video-camera",
    isContainer: false,
    defaultSchema: {
      type: "videoPlayer",
      label: "视频播放器",
      icon: "ep:video-camera",
      props: {
        src: "",
        videoType: "auto",
        isLive: false,
        autoplay: false,
        controls: true,
        loop: false,
        muted: false,
        poster: "",
        width: "100%",
        height: "auto",
        blockDisplay: true,
        downloadable: true,
        fluid: false,
        volume: 0.6,
        playbackRate: "",
        defaultPlaybackRate: 1,
        lang: "zh-cn",
        videoInit: false,
        playsinline: true,
        keyShortcut: "on"
      },
      children: []
    },
    propConfigs: [
      {
        name: "src",
        label: "视频地址",
        type: "input",
        defaultValue: "",
        placeholder: "请输入视频URL",
        validate: requireNonEmpty("请填写视频地址")
      },
      {
        name: "videoType",
        label: "视频格式",
        type: "select",
        defaultValue: "auto",
        options: [
          { label: "自动识别", value: "auto" },
          { label: "HLS (.m3u8)", value: "hls" },
          { label: "FLV (.flv)", value: "flv" },
          { label: "MP4 (.mp4)", value: "mp4" }
        ],
        tips: "默认根据URL扩展名自动识别，也可手动指定"
      },
      { name: "isLive", label: "直播模式", type: "switch", defaultValue: false, description: "FLV直播流时建议开启" },
      { name: "autoplay", label: "自动播放", type: "switch", defaultValue: false },
      { name: "controls", label: "显示控制条", type: "switch", defaultValue: true },
      { name: "loop", label: "循环播放", type: "switch", defaultValue: false },
      { name: "muted", label: "静音", type: "switch", defaultValue: false },
      { name: "poster", label: "封面图", type: "input", defaultValue: "", placeholder: "请输入封面图URL" },
      { name: "width", label: "宽度", type: "input", defaultValue: "100%" },
      { name: "height", label: "高度", type: "input", defaultValue: "auto" },
      { name: "blockDisplay", label: "独占一行", type: "switch", defaultValue: true, description: "是否独占一行显示" },
      { name: "downloadable", label: "允许下载", type: "switch", defaultValue: true, description: "是否允许下载视频" },
      { name: "fluid", label: "流式布局", type: "switch", defaultValue: false, description: "宽度自适应父容器" },
      { name: "volume", label: "音量", type: "input", defaultValue: 0.6, placeholder: "0-1" },
      { name: "playbackRate", label: "倍速列表", type: "input", defaultValue: "", placeholder: "如 0.5,0.75,1,1.5,2" },
      { name: "defaultPlaybackRate", label: "默认倍速", type: "input", defaultValue: 1 },
      {
        name: "lang",
        label: "语言",
        type: "select",
        defaultValue: "zh-cn",
        options: [
          { label: "中文", value: "zh-cn" },
          { label: "English", value: "en" },
          { label: "日本語", value: "jp" }
        ]
      },
      { name: "videoInit", label: "显示首帧", type: "switch", defaultValue: false, description: "初始化时显示视频首帧" },
      { name: "playsinline", label: "内联播放", type: "switch", defaultValue: true, description: "iOS/微信内联播放" },
      {
        name: "keyShortcut",
        label: "键盘快捷键",
        type: "select",
        defaultValue: "on",
        options: [
          { label: "开启", value: "on" },
          { label: "关闭", value: "off" }
        ]
      },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      { name: "play", label: "播放" },
      { name: "pause", label: "暂停" },
      { name: "ended", label: "播放结束" },
      { name: "timeupdate", label: "播放进度更新" },
      { name: "error", label: "播放错误" },
      { name: "loadeddata", label: "数据加载" },
      { name: "canplay", label: "可播放" },
      { name: "seeking", label: "拖动进度条中" },
      { name: "seeked", label: "拖动进度条结束" },
      { name: "volumechange", label: "音量变化" },
      { name: "fullscreenChange", label: "全屏切换" }
    ],
    methods: [
      { name: "play", label: "播放", description: "开始播放视频" },
      { name: "pause", label: "暂停", description: "暂停视频播放" },
      { name: "stop", label: "停止", description: "停止视频播放并将播放进度重置为起始位置" },
      { name: "reload", label: "重新加载", description: "重新加载视频资源" },
      { name: "replay", label: "重播", description: "从头开始重新播放视频" },
      { name: "destroy", label: "销毁", description: "销毁播放器实例并释放相关资源" },
      { name: "getDuration", label: "获取时长", description: "获取视频总时长（秒）", returns: "number" },
      { name: "getCurrentTime", label: "获取当前时间", description: "获取当前播放时间（秒）", returns: "number" },
      {
        name: "setCurrentTime",
        label: "设置播放时间",
        description: "跳转到指定播放时间点",
        params: [{ name: "time", type: "number", description: "目标播放时间点（秒）" }]
      },
      { name: "getVolume", label: "获取音量", description: "获取当前音量值（0-1）", returns: "number" },
      {
        name: "setVolume",
        label: "设置音量",
        description: "设置播放音量（0-1）",
        params: [{ name: "volume", type: "number", description: "目标音量值（0-1）" }]
      },
      { name: "isPaused", label: "是否暂停", description: "检查播放器是否处于暂停状态", returns: "boolean" },
      {
        name: "seekTo",
        label: "跳转到时间点",
        description: "跳转到指定播放时间点",
        params: [{ name: "time", type: "number", description: "目标播放时间点（秒）" }]
      }
    ]
  },
  // 音频播放器
  {
    type: "audioPlayer",
    label: "音频播放器",
    groupName: "展示组件",
    icon: "ep:service",
    isContainer: false,
    defaultSchema: {
      type: "audioPlayer",
      label: "音频播放器",
      icon: "ep:service",
      props: {
        src: "",
        autoplay: false,
        loop: false,
        preload: "metadata",
        blockDisplay: true,
        volume: 0.5
      },
      children: []
    },
    propConfigs: [
      {
        name: "src",
        label: "音频地址",
        type: "input",
        defaultValue: "",
        placeholder: "请输入音频URL",
        validate: requireNonEmpty("请填写音频地址")
      },
      { name: "autoplay", label: "自动播放", type: "switch", defaultValue: false },
      { name: "loop", label: "循环播放", type: "switch", defaultValue: false },
      {
        name: "preload",
        label: "预加载",
        type: "select",
        options: [
          { label: "不预加载", value: "none" },
          { label: "元数据", value: "metadata" },
          { label: "自动", value: "auto" }
        ],
        defaultValue: "metadata"
      },
      { name: "blockDisplay", label: "独占一行", type: "switch", defaultValue: true, description: "是否独占一行显示" },
      { name: "showControls", label: "显示控制面板", type: "switch", defaultValue: true, description: "是否显示音频控制面板" },
      {
        name: "volume",
        label: "音量",
        type: "slider",
        defaultValue: 0.5,
        min: 0,
        max: 1,
        step: 0.01,
        description: "音量大小，范围 0~1"
      },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      { name: "play", label: "播放" },
      { name: "pause", label: "暂停" },
      { name: "ended", label: "播放结束" },
      { name: "timeupdate", label: "播放进度更新" },
      { name: "error", label: "播放错误" },
      { name: "loadeddata", label: "数据加载" },
      { name: "canplay", label: "可播放" },
      { name: "seeking", label: "拖动进度条中" },
      { name: "seeked", label: "拖动进度条结束" },
      { name: "volumechange", label: "音量变化" }
    ],
    methods: [
      { name: "play", label: "播放", description: "调用 audio 元素的 play() 方法开始播放音频" },
      { name: "pause", label: "暂停", description: "调用 audio 元素的 pause() 方法暂停音频播放" },
      { name: "stop", label: "停止", description: "先调用 audio 的 pause() 暂停播放，再将 currentTime 重置为 0" }
    ]
  }
];
