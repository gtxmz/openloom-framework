/**
 * 布局组件配置
 * 定义所有布局类组件的注册配置
 */

import type { ComponentConfigModel } from "../types";
import { requireNonEmpty } from "../utils/propValidation";

export const layoutComponents: ComponentConfigModel[] = [
  // 栅格行
  {
    type: "row",
    label: "栅格行",
    groupName: "布局组件",
    icon: "carbon:row",
    platform: ["pc", "mobile"],
    isContainer: true,
    defaultSchema: {
      type: "row",
      label: "栅格行",
      icon: "carbon:row",
      props: {
        gutter: 20,
        justify: "start",
        align: "top"
      },
      children: [
        { type: "col", id: "", label: "栅格列", icon: "carbon:column", props: { span: 12 }, children: [] },
        { type: "col", id: "", label: "栅格列", icon: "carbon:column", props: { span: 12 }, children: [] }
      ]
    },
    propConfigs: [
      {
        name: "gutter",
        label: "间隔",
        type: "number",
        defaultValue: 20,
        min: 0,
        tips: "行向左右各伸出间隔的一半（默认 20px 时伸出 10px）用于形成列间距；超过页面内边距时渲染页面会出现横向滚动条，可调小本值或调大「页面设置」中的内边距。"
      },
      {
        name: "justify",
        label: "水平排列",
        type: "select",
        options: [
          { label: "起始", value: "start" },
          { label: "末尾", value: "end" },
          { label: "居中", value: "center" },
          { label: "环绕", value: "space-around" },
          { label: "两端", value: "space-between" }
        ],
        defaultValue: "start"
      },
      {
        name: "align",
        label: "垂直对齐",
        type: "select",
        options: [
          { label: "顶部", value: "top" },
          { label: "居中", value: "middle" },
          { label: "底部", value: "bottom" }
        ],
        defaultValue: "top"
      }
    ]
  },
  // 栅格列
  {
    type: "col",
    label: "栅格列",
    groupName: "布局组件",
    icon: "carbon:column",
    platform: ["pc", "mobile"],
    isContainer: true,
    defaultSchema: {
      type: "col",
      label: "栅格列",
      icon: "carbon:column",
      props: {
        span: 12,
        offset: 0,
        push: 0,
        pull: 0
      },
      children: []
    },
    propConfigs: [
      { name: "span", label: "栅格数", type: "number", defaultValue: 12, min: 1, max: 24 },
      { name: "offset", label: "偏移", type: "number", defaultValue: 0, min: 0, max: 24 },
      { name: "push", label: "右移", type: "number", defaultValue: 0, min: 0, max: 24, platform: ["pc"] },
      { name: "pull", label: "左移", type: "number", defaultValue: 0, min: 0, max: 24, platform: ["pc"] }
    ]
  },
  // 卡片
  {
    type: "card",
    label: "卡片",
    groupName: "布局组件",
    icon: "ep:postcard",
    isContainer: true,
    defaultSchema: {
      type: "card",
      label: "卡片",
      icon: "ep:postcard",
      props: {
        header: "卡片标题",
        shadow: "hover",
        bodyStyle: {}
      },
      children: []
    },
    propConfigs: [
      { name: "header", label: "标题", type: "input", defaultValue: "卡片标题" },
      {
        name: "shadow",
        label: "阴影",
        type: "select",
        options: [
          { label: "始终", value: "always" },
          { label: "悬停", value: "hover" },
          { label: "从不", value: "never" }
        ],
        defaultValue: "hover"
      },
      {
        name: "bodyStyle",
        label: "内容样式",
        type: "style-object",
        defaultValue: {},
        tips: "逐项填写 CSS 样式键值对，如 padding: 10px"
      }
    ]
  },
  // 标签页
  {
    type: "tabs",
    label: "标签页",
    groupName: "布局组件",
    icon: "mdi:tab",
    platform: ["pc", "mobile"],
    isContainer: true,
    defaultSchema: {
      type: "tabs",
      label: "标签页",
      icon: "mdi:tab",
      props: {
        defaultActive: "",
        type: "",
        tabPosition: "top",
        closable: false,
        addable: false,
        stretch: false,
        width: "",
        minWidth: "",
        maxWidth: "",
        resizable: false
      },
      children: [
        {
          type: "tabPane",
          id: "",
          label: "标签面板",
          icon: "ep:files",
          props: { label: "标签1", name: "tab1" },
          children: []
        },
        { type: "tabPane", id: "", label: "标签面板", icon: "ep:files", props: { label: "标签2", name: "tab2" }, children: [] }
      ]
    },
    propConfigs: [
      {
        name: "defaultActive",
        label: "默认激活",
        type: "input",
        defaultValue: "",
        placeholder: "输入标签页的name或序号",
        platform: ["pc"]
      },
      {
        name: "type",
        label: "风格",
        type: "select",
        options: [
          { label: "默认", value: "" },
          { label: "卡片", value: "card" },
          { label: "边框卡片", value: "border-card" }
        ],
        defaultValue: "",
        platform: ["pc"]
      },
      {
        name: "tabPosition",
        label: "位置",
        type: "select",
        options: [
          { label: "顶部", value: "top" },
          { label: "右侧", value: "right" },
          { label: "底部", value: "bottom" },
          { label: "左侧", value: "left" }
        ],
        defaultValue: "top",
        platform: ["pc"]
      },
      { name: "closable", label: "可关闭", type: "switch", defaultValue: false, platform: ["pc"] },
      { name: "addable", label: "可增加", type: "switch", defaultValue: false, platform: ["pc"] },
      { name: "stretch", label: "宽度自撑开", type: "switch", defaultValue: false, platform: ["pc"] },
      { name: "width", label: "宽度", type: "input", defaultValue: "", placeholder: "如 300，留空自适应", tips: "单位 px，留空则自适应全宽", platform: ["pc"] },
      { name: "minWidth", label: "最小宽度", type: "input", defaultValue: "", placeholder: "如 200", platform: ["pc"] },
      { name: "maxWidth", label: "最大宽度", type: "input", defaultValue: "", placeholder: "如 600", platform: ["pc"] },
      {
        name: "resizable",
        label: "可拖拽调宽",
        type: "switch",
        defaultValue: false,
        tips: "开启后预览/渲染态可在右边缘拖拽调整宽度（受最小/最大宽度约束）",
        platform: ["pc"]
      }
    ],
    eventConfigs: [
      {
        name: "tab-click",
        label: "标签点击",
        description: "标签被点击时触发",
        params: [{ name: "pane", type: "object", description: "被点击的标签面板实例" }]
      },
      {
        name: "tab-change",
        label: "标签切换",
        description: "当前标签切换时触发",
        params: [{ name: "name", type: "string", description: "当前激活的标签名称" }]
      }
    ]
  },
  // 标签面板
  {
    type: "tabPane",
    label: "标签面板",
    groupName: "布局组件",
    icon: "ep:files",
    // 移动端 TabsRenderer 直接消费 schema.children 中的标签面板
    platform: ["pc", "mobile"],
    isContainer: true,
    defaultSchema: {
      type: "tabPane",
      label: "标签面板",
      icon: "ep:files",
      props: {
        name: "tab",
        disabled: false,
        lazy: false,
        dot: false
      },
      children: []
    },
    propConfigs: [
      { name: "name", label: "标识", type: "input", defaultValue: "tab" },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false },
      { name: "lazy", label: "延迟渲染", type: "switch", defaultValue: false, platform: ["pc"] },
      {
        name: "dot",
        label: "显示红点",
        type: "switch",
        defaultValue: false,
        tips: "标签名右上角红点初始态；运行时可用 api.callMethod(面板ID, \"setDot\", true/false) 动态控制",
        platform: ["pc"]
      }
    ]
  },
  // 折叠面板
  {
    type: "collapse",
    label: "折叠面板",
    groupName: "布局组件",
    icon: "carbon:collapse-categories",
    platform: ["pc", "mobile"],
    isContainer: true,
    defaultSchema: {
      type: "collapse",
      label: "折叠面板",
      icon: "carbon:collapse-categories",
      props: {
        accordion: false,
        modelValue: ["1"]
      },
      children: [
        {
          type: "collapseItem",
          id: "",
          label: "折叠项",
          icon: "ep:caret-bottom",
          props: { title: "面板1", name: "1" },
          children: []
        },
        {
          type: "collapseItem",
          id: "",
          label: "折叠项",
          icon: "ep:caret-bottom",
          props: { title: "面板2", name: "2" },
          children: []
        }
      ]
    },
    propConfigs: [
      { name: "accordion", label: "手风琴模式", type: "switch", defaultValue: false },
      {
        name: "modelValue",
        label: "展开项",
        type: "string-list",
        defaultValue: ["1"],
        addLabel: "+ 添加展开项",
        placeholder: "折叠项的 name，如 1",
        tips: "填写默认展开的折叠项名称（对应折叠项的 name 属性）"
      }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "展开变化",
        description: "展开面板变化时触发",
        params: [{ name: "activeNames", type: "string | array", description: "当前展开的面板名称" }]
      }
    ],
    methods: [
      {
        name: "setActiveNames",
        label: "设置激活面板",
        description: "设置当前激活的面板",
        params: [{ name: "names", type: "any[]", description: "当前激活的面板名称" }]
      }
    ]
  },
  // 折叠项
  {
    type: "collapseItem",
    label: "折叠项",
    groupName: "布局组件",
    icon: "ep:caret-bottom",
    platform: ["pc", "mobile"],
    isContainer: true,
    defaultSchema: {
      type: "collapseItem",
      label: "折叠项",
      icon: "ep:caret-bottom",
      props: {
        title: "面板",
        name: "1",
        disabled: false
      },
      children: []
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "面板" },
      { name: "name", label: "标识", type: "input", defaultValue: "1" },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false }
    ]
  },
  // 分割线
  {
    type: "divider",
    label: "分割线",
    groupName: "布局组件",
    icon: "ep:semi-select",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "divider",
      label: "分割线",
      icon: "ep:semi-select",
      props: {
        contentPosition: "center",
        borderStyle: "solid"
      }
    },
    propConfigs: [
      {
        name: "contentPosition",
        label: "文字位置",
        type: "select",
        options: [
          { label: "左侧", value: "left" },
          { label: "居中", value: "center" },
          { label: "右侧", value: "right" }
        ],
        defaultValue: "center"
      },
      {
        name: "borderStyle",
        label: "线条样式",
        type: "select",
        options: [
          { label: "实线", value: "solid" },
          { label: "虚线", value: "dashed" },
          { label: "点线", value: "dotted" }
        ],
        defaultValue: "solid",
        platform: ["pc"]
      }
    ]
  },
  // 间距
  {
    type: "space",
    label: "间距",
    groupName: "布局组件",
    icon: "ep:more",
    isContainer: true,
    defaultSchema: {
      type: "space",
      label: "间距",
      icon: "ep:more",
      props: {
        size: "default",
        direction: "horizontal",
        wrap: false
      },
      children: []
    },
    propConfigs: [
      {
        name: "size",
        label: "间距大小",
        type: "select",
        options: [
          { label: "小", value: "small" },
          { label: "默认", value: "default" },
          { label: "大", value: "large" }
        ],
        defaultValue: "default"
      },
      {
        name: "direction",
        label: "方向",
        type: "select",
        options: [
          { label: "水平", value: "horizontal" },
          { label: "垂直", value: "vertical" }
        ],
        defaultValue: "horizontal"
      },
      { name: "wrap", label: "自动换行", type: "switch", defaultValue: false }
    ]
  },
  // 外层容器
  // direction 不再由用户手动设置，而是根据子组件类型自动判断：
  //   含 aside 子组件 → 水平（horizontal）；否则 → 垂直（vertical）
  // 这与 el-container 原生自动方向检测语义一致
  {
    type: "container",
    label: "外层容器",
    groupName: "布局组件",
    icon: "ep:box",
    isContainer: true,
    defaultSchema: {
      type: "container",
      label: "外层容器",
      icon: "ep:box",
      props: { hidden: false },
      children: []
    },
    propConfigs: []
  },
  // 顶栏容器
  {
    type: "header",
    label: "顶栏容器",
    groupName: "布局组件",
    icon: "carbon:up-to-top",
    isContainer: true,
    defaultSchema: {
      type: "header",
      label: "顶栏容器",
      icon: "carbon:up-to-top",
      props: { height: "60px", hidden: false },
      children: []
    },
    propConfigs: [{ name: "height", label: "高度", type: "input", defaultValue: "60px" }]
  },
  // 侧边栏容器
  {
    type: "aside",
    label: "侧边栏容器",
    groupName: "布局组件",
    icon: "carbon:side-panel-close",
    isContainer: true,
    defaultSchema: {
      type: "aside",
      label: "侧边栏容器",
      icon: "carbon:side-panel-close",
      props: { width: "300px", hidden: false },
      children: []
    },
    propConfigs: [{ name: "width", label: "宽度", type: "input", defaultValue: "300px" }]
  },
  // 主区域容器
  {
    type: "main",
    label: "主区域容器",
    groupName: "布局组件",
    icon: "ep:full-screen",
    isContainer: true,
    defaultSchema: {
      type: "main",
      label: "主区域容器",
      icon: "ep:full-screen",
      props: { hidden: false },
      children: []
    },
    propConfigs: []
  },
  // 底栏容器
  {
    type: "footer",
    label: "底栏容器",
    groupName: "布局组件",
    icon: "carbon:down-to-bottom",
    isContainer: true,
    defaultSchema: {
      type: "footer",
      label: "底栏容器",
      icon: "carbon:down-to-bottom",
      props: { height: "60px", hidden: false },
      children: []
    },
    propConfigs: [{ name: "height", label: "高度", type: "input", defaultValue: "60px" }]
  },
  // 网格容器
  {
    type: "grid",
    label: "网格容器",
    groupName: "布局组件",
    icon: "mdi:grid",
    isContainer: true,
    defaultSchema: {
      type: "grid",
      label: "网格容器",
      icon: "mdi:grid",
      props: {
        columns: "1fr 1fr",
        rows: "",
        gap: "10px",
        justifyItems: "stretch",
        alignItems: "stretch",
        hidden: false
      },
      children: []
    },
    propConfigs: [
      {
        name: "columns",
        label: "列定义",
        type: "input",
        defaultValue: "1fr 1fr",
        placeholder: "如: 1fr 1fr 1fr 或 200px 1fr"
      },
      {
        name: "rows",
        label: "行定义",
        type: "input",
        defaultValue: "",
        placeholder: "如: auto 或 100px 1fr"
      },
      {
        name: "gap",
        label: "间距",
        type: "input",
        defaultValue: "10px",
        placeholder: "如: 10px 或 10px 20px"
      },
      {
        name: "justifyItems",
        label: "水平对齐",
        type: "select",
        defaultValue: "stretch",
        options: [
          { label: "拉伸", value: "stretch" },
          { label: "起始", value: "start" },
          { label: "居中", value: "center" },
          { label: "末尾", value: "end" }
        ]
      },
      {
        name: "alignItems",
        label: "垂直对齐",
        type: "select",
        defaultValue: "stretch",
        options: [
          { label: "拉伸", value: "stretch" },
          { label: "起始", value: "start" },
          { label: "居中", value: "center" },
          { label: "末尾", value: "end" }
        ]
      }
    ]
  },
  // Excel 表格（类 Excel 多格容器：行列自定义、行高列宽可拖、单元格可合并并可拖入组件）
  {
    type: "excelSheet",
    label: "Excel 表格",
    groupName: "布局组件",
    icon: "mdi:table",
    platform: ["pc", "mobile"],
    // 移动端画布只有一屏宽，按设定宽度必横向滚动，默认改为按比例撑满
    platformDefaults: { mobile: { fillMode: "stretch" } },
    isContainer: false,
    defaultSchema: {
      type: "excelSheet",
      label: "Excel 表格",
      icon: "mdi:table",
      props: {
        grid: { cols: [120, 120, 120], rows: [40, 40, 40], merges: [] },
        fillMode: "fixed",
        showGrid: true,
        gridColor: "#DCDFE6",
        gridWidth: 1,
        cellPadding: "4px",
        tableCellStyle: {},
        cellStyles: {},
        hidden: false
      },
      children: []
    },
    propConfigs: [
      {
        name: "grid",
        label: "行列与合并",
        type: "excel-grid",
        tips: "设置行列数量、行高列宽，并管理已合并区域"
      },
      {
        name: "fillMode",
        label: "列宽模式",
        type: "select",
        defaultValue: "fixed",
        options: [
          { label: "按设定宽度", value: "fixed" },
          { label: "按比例撑满", value: "stretch" }
        ],
        tips: "按设定宽度：超出父容器时横向滚动；按比例撑满：各列按设定宽度比例缩放以填满父容器"
      },
      {
        name: "showGrid",
        label: "显示网格线",
        type: "switch",
        defaultValue: true
      },
      {
        name: "gridColor",
        label: "网格线颜色",
        type: "color",
        defaultValue: "#DCDFE6",
        show: props => props.showGrid !== false
      },
      {
        name: "gridWidth",
        label: "网格线宽度",
        type: "number",
        defaultValue: 1,
        min: 0,
        max: 4,
        show: props => props.showGrid !== false
      },
      {
        name: "cellPadding",
        label: "单元格内边距",
        type: "input",
        defaultValue: "4px",
        placeholder: "如: 4px 或 8px 12px"
      },
      {
        name: "cellStyles",
        label: "单元格样式",
        type: "excel-cell-style",
        tips: "有选区时作用于画布中选中的单元格，未选择单元格时作用于整表"
      }
    ]
  },
  // 悬浮容器
  {
    type: "floating",
    label: "悬浮容器",
    groupName: "布局组件",
    icon: "ep:rank",
    isContainer: true,
    defaultSchema: {
      type: "floating",
      label: "悬浮容器",
      icon: "ep:rank",
      props: {
        title: "悬浮面板",
        mode: "panel",
        collapsible: true,
        collapsed: false,
        closable: true,
        draggableInPreview: false,
        hidden: false,
        // 定位
        position: "absolute",
        top: "100px",
        left: "20px",
        right: "",
        bottom: "",
        width: "320px",
        height: "auto",
        zIndex: 100,
        // 样式
        boxShadow: true,
        borderRadius: "8px",
        backgroundColor: "#ffffff",
        padding: "8px"
      },
      children: []
    },
    propConfigs: [
      // 基础
      {
        name: "mode",
        label: "模式",
        type: "select",
        defaultValue: "panel",
        options: [
          { label: "折叠面板", value: "panel" },
          { label: "普通模式", value: "normal" }
        ]
      },
      {
        name: "title",
        label: "标题",
        type: "input",
        defaultValue: "悬浮面板",
        show: (p: Record<string, any>) => p.mode !== "normal"
      },
      {
        name: "collapsible",
        label: "可折叠",
        type: "switch",
        defaultValue: true,
        show: (p: Record<string, any>) => p.mode !== "normal"
      },
      {
        name: "collapsed",
        label: "初始折叠",
        type: "switch",
        defaultValue: false,
        show: (p: Record<string, any>) => p.mode !== "normal"
      },
      {
        name: "closable",
        label: "可关闭",
        type: "switch",
        defaultValue: true,
        show: (p: Record<string, any>) => p.mode !== "normal"
      },
      { name: "draggableInPreview", label: "预览可拖拽", type: "switch", defaultValue: false },
      // 定位
      {
        name: "position",
        label: "定位方式",
        type: "select",
        defaultValue: "absolute",
        options: [
          { label: "固定定位", value: "fixed" },
          { label: "绝对定位", value: "absolute" }
        ],
        tips: "固定定位：相对于浏览器视口定位，页面滚动时容器位置不变；\n绝对定位：相对于页面容器定位，页面滚动时容器随内容一起移动"
      },
      { name: "top", label: "顶部距离", type: "input", defaultValue: "100px", placeholder: "如 100px" },
      { name: "left", label: "左侧距离", type: "input", defaultValue: "20px", placeholder: "如 20px" },
      { name: "right", label: "右侧距离", type: "input", defaultValue: "", placeholder: "如 20px" },
      { name: "bottom", label: "底部距离", type: "input", defaultValue: "", placeholder: "如 50px" },
      { name: "width", label: "宽度", type: "input", defaultValue: "320px", placeholder: "如 320px 或 50%" },
      { name: "height", label: "高度", type: "input", defaultValue: "auto", placeholder: "如 400px 或 auto" },
      { name: "zIndex", label: "层级", type: "number", defaultValue: 100, min: 0 },
      // 样式
      { name: "boxShadow", label: "阴影", type: "switch", defaultValue: true },
      { name: "borderRadius", label: "圆角", type: "input", defaultValue: "8px", placeholder: "如 8px" },
      { name: "backgroundColor", label: "背景色", type: "color", defaultValue: "#ffffff" },
      { name: "padding", label: "内边距", type: "input", defaultValue: "8px", placeholder: "如 8px 或 12px 14px" }
    ],
    eventConfigs: [
      { name: "close", label: "关闭时", description: "点击关闭按钮隐藏容器时触发", params: [] },
      {
        name: "collapse",
        label: "折叠时",
        description: "折叠状态变化时触发",
        params: [{ name: "collapsed", type: "boolean", description: "是否折叠" }]
      },
      { name: "expand", label: "展开时", description: "展开容器时触发", params: [] }
    ]
  },
  // 对话框容器
  {
    type: "dialog",
    label: "对话框",
    groupName: "布局组件",
    icon: "ep:chat-line-square",
    isContainer: true,
    defaultSchema: {
      type: "dialog",
      label: "对话框",
      icon: "ep:chat-line-square",
      props: {
        title: "对话框",
        width: "50%",
        height: "",
        fullscreen: false,
        top: "15vh",
        modal: true,
        showClose: true,
        closeOnClickModal: true,
        closeOnPressEscape: true,
        destroyOnClose: false,
        draggable: false,
        center: false,
        alignCenter: false,
        lockScroll: true,
        appendToBody: false,
        overflow: false,
        hidden: true
      },
      headerChildren: [],
      children: [],
      footerChildren: []
    },
    propConfigs: [
      // 基础
      { name: "title", label: "标题", type: "input", defaultValue: "对话框" },
      { name: "width", label: "宽度", type: "input", defaultValue: "50%", placeholder: "如 50% 或 600px" },
      { name: "height", label: "高度", type: "input", defaultValue: "", placeholder: "如 400px 或 50vh，留空则自适应" },
      { name: "fullscreen", label: "全屏", type: "switch", defaultValue: false },
      {
        name: "top",
        label: "距顶部距离",
        type: "input",
        defaultValue: "15vh",
        placeholder: "如 15vh 或 100px",
        show: (p: Record<string, any>) => !p.fullscreen
      },
      // 遮罩与关闭
      { name: "modal", label: "显示遮罩", type: "switch", defaultValue: true },
      { name: "modalClass", label: "遮罩类名", type: "input", defaultValue: "", placeholder: "自定义遮罩 CSS 类名" },
      { name: "showClose", label: "显示关闭按钮", type: "switch", defaultValue: true },
      { name: "closeOnClickModal", label: "点击遮罩关闭", type: "switch", defaultValue: true },
      { name: "closeOnPressEscape", label: "ESC 关闭", type: "switch", defaultValue: true },
      { name: "lockScroll", label: "锁定滚动条", type: "switch", defaultValue: true },
      // 延迟
      { name: "openDelay", label: "打开延迟(ms)", type: "number", defaultValue: 0, min: 0 },
      { name: "closeDelay", label: "关闭延迟(ms)", type: "number", defaultValue: 0, min: 0 },
      // 行为
      {
        name: "destroyOnClose",
        label: "关闭后销毁",
        type: "switch",
        defaultValue: false,
        tips: "关闭对话框后销毁内容，重新打开时重新渲染"
      },
      { name: "draggable", label: "可拖拽", type: "switch", defaultValue: false, tips: "对话框可拖拽移动" },
      { name: "overflow", label: "内容溢出滚动", type: "switch", defaultValue: false, tips: "内容溢出时显示滚动条" },
      // 对齐
      { name: "center", label: "内容居中", type: "switch", defaultValue: false, tips: "对话框内容水平居中" },
      { name: "alignCenter", label: "垂直居中", type: "switch", defaultValue: false },
      // 层级与挂载
      { name: "zIndex", label: "层级", type: "number", defaultValue: undefined, min: 0 },
      { name: "appendToBody", label: "插入到 Body", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      { name: "open", label: "打开时", description: "对话框打开时触发", params: [] },
      { name: "opened", label: "打开完成", description: "对话框打开动画结束后触发", params: [] },
      { name: "close", label: "关闭时", description: "对话框关闭时触发", params: [] },
      { name: "closed", label: "关闭完成", description: "对话框关闭动画结束后触发", params: [] }
    ],
    methods: [
      { name: "open", label: "打开对话框", description: "打开对话框" },
      { name: "close", label: "关闭对话框", description: "关闭对话框" }
    ]
  },
  // iframe
  {
    type: "iframe",
    label: "iframe",
    groupName: "布局组件",
    icon: "ep:monitor",
    isContainer: false,
    defaultSchema: {
      type: "iframe",
      label: "iframe",
      icon: "ep:monitor",
      props: {
        src: "",
        width: "100%",
        height: "400px",
        frameborder: "0",
        scrolling: "auto",
        allowFullscreen: true,
        sandbox: ""
      },
      children: []
    },
    propConfigs: [
      { name: "src", label: "地址", type: "input", defaultValue: "", validate: requireNonEmpty("请填写嵌入地址") },
      { name: "width", label: "宽度", type: "input", defaultValue: "100%" },
      { name: "height", label: "高度", type: "input", defaultValue: "400px" },
      { name: "frameborder", label: "边框宽度", type: "input", defaultValue: "0" },
      {
        name: "scrolling",
        label: "滚动条",
        type: "select",
        options: [
          { label: "auto", value: "auto" },
          { label: "yes", value: "yes" },
          { label: "no", value: "no" }
        ],
        defaultValue: "auto"
      },
      { name: "allowFullscreen", label: "允许全屏", type: "switch", defaultValue: true },
      { name: "sandbox", label: "沙箱属性", type: "input", defaultValue: "" }
    ],
    eventConfigs: [
      { name: "load", label: "加载完成", description: "iframe 加载完成时触发", params: [] },
      { name: "error", label: "加载失败", description: "iframe 加载失败时触发", params: [] }
    ]
  },
  // 滚动容器
  {
    type: "scrollbar",
    label: "滚动容器",
    groupName: "布局组件",
    icon: "ep:d-caret",
    isContainer: true,
    defaultSchema: {
      type: "scrollbar",
      label: "滚动容器",
      icon: "ep:d-caret",
      props: {
        height: "200px",
        maxHeight: "",
        always: false,
        native: false,
        noresize: false,
        tag: "div",
        minSize: 20,
        wrapStyle: "",
        wrapClass: "",
        viewStyle: "",
        viewClass: "",
        distance: 0
      },
      children: []
    },
    propConfigs: [
      { name: "height", label: "高度", type: "input", defaultValue: "200px", placeholder: "如 200px 或 50%" },
      { name: "maxHeight", label: "最大高度", type: "input", defaultValue: "", placeholder: "如 400px 或 80vh" },
      { name: "always", label: "总是显示滚动条", type: "switch", defaultValue: false },
      { name: "native", label: "使用原生滚动条", type: "switch", defaultValue: false },
      {
        name: "noresize",
        label: "不响应尺寸变化",
        type: "switch",
        defaultValue: false,
        description: "不响应容器尺寸变化，可优化性能"
      },
      { name: "tag", label: "视图标签", type: "input", defaultValue: "div", description: "视图的元素标签" },
      { name: "minSize", label: "最小尺寸", type: "number", defaultValue: 20, min: 0, description: "滚动条最小尺寸（像素）" },
      { name: "wrapStyle", label: "包裹层样式", type: "input", defaultValue: "", placeholder: "如 background:#f5f5f5" },
      { name: "wrapClass", label: "包裹类名", type: "input", defaultValue: "", description: "包裹容器的自定义类名" },
      { name: "viewStyle", label: "视图层样式", type: "input", defaultValue: "", placeholder: "如 padding:10px" },
      { name: "viewClass", label: "视图类名", type: "input", defaultValue: "", description: "视图的自定义类名" },
      { name: "distance", label: "触底距离", type: "number", defaultValue: 0, description: "触发到达底部事件的距离（像素）" }
    ],
    eventConfigs: [
      {
        name: "scroll",
        label: "滚动事件",
        description: "滚动时触发",
        params: [
          { name: "scrollLeft", type: "number", description: "水平滚动距离" },
          { name: "scrollTop", type: "number", description: "垂直滚动距离" }
        ]
      },
      {
        name: "endReached",
        label: "滚动触底",
        description: "滚动到底部时触发",
        params: [{ name: "direction", type: "string", description: "滚动方向" }]
      }
    ],
    methods: [
      {
        name: "update",
        label: "更新滚动条",
        description: "更新滚动条"
      },
      {
        name: "scrollTo",
        label: "滚动到指定位置",
        description: "滚动到指定位置",
        params: [{ name: "options", type: "{ left?: number, top?: number }", description: "滚动位置选项" }]
      },
      {
        name: "setScrollTop",
        label: "设置垂直滚动位置",
        description: "设置垂直滚动位置",
        params: [{ name: "top", type: "number", description: "垂直滚动距离" }]
      },
      {
        name: "setScrollLeft",
        label: "设置水平滚动位置",
        description: "设置水平滚动位置",
        params: [{ name: "left", type: "number", description: "水平滚动距离" }]
      }
    ]
  },
  // 循环容器
  // 设计态可拖入任意子组件作为模板，每个子组件通过 field 绑定数据项字段；
  // 运行态从后端接口获取数据数组，按每个数据项深克隆所有模板子组件，按 field 注入数据值，平铺渲染。
  // 示例：数据 [{f1:1,f2:2},{f1:11,f2:22}]，拖入文本框(绑f1)+数字框(绑f2)
  //       → 渲染出4个组件：文本框(1)+数字框(2)+文本框(11)+数字框(22)
  {
    type: "loopContainer",
    label: "循环容器",
    groupName: "布局组件",
    icon: "ep:copy-document",
    platform: ["pc", "mobile"],
    isContainer: true,
    defaultSchema: {
      type: "loopContainer",
      label: "循环容器",
      icon: "ep:copy-document",
      field: "loop",
      input: true,
      props: {
        dataSourceType: "static", // static | api
        data: [], // 静态数据数组
        apiId: "",
        dataField: "", // 响应取数字段路径，如 data.list；留空表示整个响应数据
        requestAuto: true // 是否自动请求
      },
      children: []
    },
    propConfigs: [
      {
        name: "dataSourceType",
        label: "数据来源",
        type: "select",
        options: [
          { label: "静态", value: "static" },
          { label: "接口", value: "api" }
        ],
        defaultValue: "static"
      },
      {
        name: "data",
        label: "静态数据",
        type: "json",
        defaultValue: [],
        tips: "格式: [{f1: 1, f2: 2}, {f1: 11, f2: 22}, ...]（子组件 field 对应数据项字段名）",
        show: (p: Record<string, any>) => p.dataSourceType !== "api"
      },
      {
        name: "apiId",
        label: "数据接口",
        type: "api-select",
        defaultValue: "",
        validate: requireNonEmpty("请选择数据接口"),
        show: (p: Record<string, any>) => p.dataSourceType === "api"
      },
      {
        name: "dataField",
        label: "数据字段",
        type: "data-field",
        defaultValue: "",
        placeholder: "留空表示整个响应数据",
        dataFieldApiIdProp: "apiId",
        show: (p: Record<string, any>) => p.dataSourceType === "api"
      },
      {
        name: "requestAuto",
        label: "自动请求",
        type: "switch",
        defaultValue: true,
        show: (p: Record<string, any>) => p.dataSourceType === "api"
      }
    ],
    eventConfigs: [
      {
        name: "dataLoad",
        label: "数据加载完成",
        description: "接口数据加载完成时触发",
        params: [{ name: "data", type: "array", description: "加载的数据数组" }]
      }
    ],
    methods: [
      {
        name: "loadData",
        label: "重新加载数据",
        description: "重新从接口获取数据并刷新循环渲染"
      }
    ]
  }
];
