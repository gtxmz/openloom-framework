/**
 * 移动端特有组件配置
 * Vant 4 独有、无 PC（Element Plus）对应组件的组件注册配置
 * 所有组件 platform: ["mobile"]，仅在 platform="mobile" 的设计器组件清单中显示
 */

import type { ComponentConfigModel } from "../types";
import { requireNonEmpty } from "../utils/propValidation";

export const mobileComponents: ComponentConfigModel[] = [
  // 搜索框
  {
    type: "search",
    label: "搜索框",
    groupName: "表单组件",
    icon: "ep:search",
    platform: ["mobile"],
    defaultSchema: {
      type: "search",
      label: "搜索框",
      field: "search",
      icon: "ep:search",
      input: true,
      props: {
        placeholder: "请输入搜索关键词",
        shape: "square",
        showAction: false,
        actionText: "搜索",
        disabled: false,
        clearable: true,
        maxlength: undefined,
        inputAlign: "left",
        readonly: false,
        background: "",
        leftIcon: "search"
      }
    },
    propConfigs: [
      { name: "placeholder", label: "占位文本", type: "input", defaultValue: "请输入搜索关键词" },
      {
        name: "shape",
        label: "形状",
        type: "select",
        options: [
          { label: "方形", value: "square" },
          { label: "圆形", value: "round" }
        ],
        defaultValue: "square"
      },
      { name: "showAction", label: "显示取消按钮", type: "switch", defaultValue: false },
      {
        name: "actionText",
        label: "按钮文字",
        type: "input",
        defaultValue: "搜索",
        show: (props: Record<string, any>) => !!props.showAction
      },
      { name: "clearable", label: "显示清除按钮", type: "switch", defaultValue: true, tips: "输入内容后显示一键清除按钮" },
      { name: "maxlength", label: "最大长度", type: "number", min: 1, tips: "最大输入字符数，留空不限制" },
      {
        name: "inputAlign",
        label: "输入对齐",
        type: "select",
        options: [
          { label: "左对齐", value: "left" },
          { label: "居中", value: "center" },
          { label: "右对齐", value: "right" }
        ],
        defaultValue: "left"
      },
      { name: "readonly", label: "只读", type: "switch", defaultValue: false },
      { name: "background", label: "背景色", type: "color", tips: "搜索框背景颜色" },
      {
        name: "leftIcon",
        label: "左侧图标",
        type: "icon",
        defaultValue: "search",
        tips: "支持 iconify、Vant 与自定义 SVG"
      },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "search",
        label: "搜索",
        description: "确定搜索时触发",
        params: [{ name: "value", type: "string", description: "当前输入值" }]
      },
      {
        name: "change",
        label: "值变化",
        description: "输入内容变化时触发",
        params: [{ name: "value", type: "string", description: "当前输入值" }]
      }
    ]
  },
  // 导航栏
  {
    type: "navBar",
    label: "导航栏",
    groupName: "布局组件",
    icon: "ep:guide",
    platform: ["mobile"],
    defaultSchema: {
      type: "navBar",
      label: "导航栏",
      icon: "ep:guide",
      props: {
        title: "标题",
        leftText: "返回",
        rightText: "按钮",
        leftArrow: true,
        border: true,
        fixed: false,
        safeAreaInsetTop: false,
        leftDisabled: false,
        rightDisabled: false
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "标题" },
      { name: "leftText", label: "左侧文案", type: "input", defaultValue: "返回" },
      { name: "rightText", label: "右侧文案", type: "input", defaultValue: "按钮" },
      { name: "leftArrow", label: "左侧返回箭头", type: "switch", defaultValue: true },
      { name: "border", label: "显示下边框", type: "switch", defaultValue: true },
      {
        name: "fixed",
        label: "固定顶部",
        type: "switch",
        defaultValue: false,
        tips: "开启后导航栏固定页面顶部，预览/渲染时生效"
      },
      {
        name: "safeAreaInsetTop",
        label: "顶部安全区适配",
        type: "switch",
        defaultValue: false,
        tips: "适配刘海屏等顶部安全区域"
      },
      { name: "leftDisabled", label: "禁用左侧点击", type: "switch", defaultValue: false },
      { name: "rightDisabled", label: "禁用右侧点击", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      { name: "clickLeft", label: "点击左侧", description: "点击左侧区域时触发" },
      { name: "clickRight", label: "点击右侧", description: "点击右侧区域时触发" }
    ]
  },
  // 标签栏
  {
    type: "tabbar",
    label: "标签栏",
    groupName: "布局组件",
    icon: "mdi:dock-bottom",
    platform: ["mobile"],
    defaultSchema: {
      type: "tabbar",
      label: "标签栏",
      icon: "mdi:dock-bottom",
      props: {
        items: [
          { text: "首页", icon: "home-o" },
          { text: "我的", icon: "user-o" }
        ],
        border: true,
        activeColor: "",
        inactiveColor: "",
        safeAreaInsetBottom: true,
        fixed: false
      }
    },
    propConfigs: [
      {
        name: "items",
        label: "标签项",
        type: "tabbar-items",
        defaultValue: [
          { text: "首页", icon: "home-o", route: "" },
          { text: "我的", icon: "user-o", route: "" }
        ],
        tips:
          "每个标签项支持：\n" +
          "- 标题文字\n" +
          "- 图标：可从图标选择器选择（iconify 格式），也可手动输入 Vant 内置图标名（如 home-o、user-o、setting-o）\n" +
          "- 跳转路由（选填）：填写后点击该标签将跳转到对应 Vue Router 路由\n" +
          "- 小圆点角标（dot）\n" +
          "- 图标类名前缀（iconPrefix，使用 iconfont 时）"
      },
      { name: "border", label: "显示上边框", type: "switch", defaultValue: true },
      { name: "activeColor", label: "选中颜色", type: "color", tips: "选中态文字/图标颜色" },
      { name: "inactiveColor", label: "未选中颜色", type: "color", tips: "未选中状态文字/图标颜色" },
      { name: "safeAreaInsetBottom", label: "底部安全区适配", type: "switch", defaultValue: true },
      { name: "fixed", label: "固定底部", type: "switch", defaultValue: false, tips: "开启后标签栏固定页面底部，预览/渲染时生效" }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "切换标签",
        description: "切换标签时触发",
        params: [{ name: "index", type: "number", description: "选中标签的下标" }]
      }
    ],
    methods: [
      {
        name: "setBadge",
        label: "设置徽标",
        description: "设置指定标签项的徽标内容（如未读消息数）",
        params: [
          { name: "index", type: "number", description: "标签项下标（从 0 开始）" },
          { name: "badge", type: "number | string", description: "徽标内容，传空字符串或 null 可清除徽标" }
        ]
      },
      {
        name: "removeBadge",
        label: "移除徽标",
        description: "移除指定标签项的徽标",
        params: [{ name: "index", type: "number", description: "标签项下标（从 0 开始）" }]
      },
      {
        name: "setActive",
        label: "设置激活标签",
        description: "切换激活的标签项",
        params: [{ name: "index", type: "number", description: "标签项下标（从 0 开始）" }]
      },
      { name: "getActive", label: "获取激活标签", description: "获取当前激活标签项的下标", returns: "number" }
    ]
  },
  // 动作栏
  {
    type: "actionBar",
    label: "动作栏",
    groupName: "布局组件",
    icon: "ep:operation",
    platform: ["mobile"],
    defaultSchema: {
      type: "actionBar",
      label: "动作栏",
      icon: "ep:operation",
      props: {
        items: [
          { text: "按钮", type: "default" },
          { text: "确认", type: "primary" }
        ],
        safeAreaInsetBottom: true
      }
    },
    propConfigs: [
      {
        name: "items",
        label: "按钮项",
        type: "list-items",
        defaultValue: [
          { text: "按钮", type: "default" },
          { text: "确认", type: "primary" }
        ],
        addLabel: "+ 添加按钮",
        itemFields: [
          { name: "text", type: "input", placeholder: "按钮文字", defaultValue: "按钮" },
          {
            name: "type",
            type: "select",
            placeholder: "按钮类型",
            defaultValue: "default",
            options: [
              { label: "默认", value: "default" },
              { label: "主要", value: "primary" },
              { label: "成功", value: "success" },
              { label: "警告", value: "warning" },
              { label: "危险", value: "danger" }
            ]
          },
          { name: "icon", type: "icon", iconLibraries: ["vant"], placeholder: "图标（Vant 图标，选填）" },
          { name: "color", type: "color", placeholder: "按钮颜色（选填）" },
          { name: "disabled", type: "switch", placeholder: "禁用" }
        ],
        tips: "每项支持文字、类型、图标、颜色和禁用状态"
      },
      { name: "safeAreaInsetBottom", label: "底部安全区适配", type: "switch", defaultValue: true }
    ],
    eventConfigs: [
      {
        name: "click",
        label: "点击按钮",
        description: "点击动作按钮时触发",
        params: [{ name: "index", type: "number", description: "按钮下标" }]
      }
    ]
  },
  // 宫格（容器：宫格项以子组件形式拖入，支持自定义内容）
  {
    type: "gridNav",
    label: "宫格",
    groupName: "布局组件",
    icon: "ep:grid",
    platform: ["mobile"],
    isContainer: true,
    defaultSchema: {
      type: "gridNav",
      label: "宫格",
      icon: "ep:grid",
      props: {
        columnNum: 4,
        square: false,
        gutter: 0,
        iconSize: 28,
        clickable: false,
        direction: "vertical"
      },
      children: [
        { type: "gridItem", id: "", label: "宫格项", icon: "ep:grid", props: { icon: "photo-o", text: "文字" }, children: [] },
        { type: "gridItem", id: "", label: "宫格项", icon: "ep:grid", props: { icon: "photo-o", text: "文字" }, children: [] },
        { type: "gridItem", id: "", label: "宫格项", icon: "ep:grid", props: { icon: "photo-o", text: "文字" }, children: [] },
        { type: "gridItem", id: "", label: "宫格项", icon: "ep:grid", props: { icon: "photo-o", text: "文字" }, children: [] }
      ]
    },
    propConfigs: [
      { name: "columnNum", label: "列数", type: "number", defaultValue: 4, min: 1, max: 8 },
      { name: "square", label: "正方形格子", type: "switch", defaultValue: false },
      { name: "gutter", label: "格子间距", type: "number", defaultValue: 0, min: 0, tips: "格子之间的间距，单位 px" },
      { name: "iconSize", label: "图标大小", type: "number", defaultValue: 28, min: 1, tips: "宫格项未单独设置图标大小时使用，单位 px" },
      { name: "clickable", label: "点击反馈", type: "switch", defaultValue: false, tips: "点击格子时显示按压效果" },
      {
        name: "direction",
        label: "内容方向",
        type: "select",
        options: [
          { label: "图标在上", value: "vertical" },
          { label: "图标在左", value: "horizontal" }
        ],
        defaultValue: "vertical"
      }
    ],
    eventConfigs: [
      {
        name: "click",
        label: "点击宫格",
        description: "点击宫格项时触发",
        params: [{ name: "index", type: "number", description: "宫格项下标" }]
      }
    ],
    methods: [
      {
        name: "setBadge",
        label: "设置宫格项徽标",
        description:
          "设置指定宫格项的徽标内容（仅当前渲染会话生效，不写回页面配置）；传空字符串 / null 清除徽标，传 0 按无徽标处理。目标可传宫格项下标或宫格项组件ID",
        params: [
          { name: "target", type: "number | string", description: "宫格项定位：原始下标（从 0 开始）或宫格项组件ID" },
          { name: "badge", type: "number | string", description: "徽标内容（数字或文字）；传空清除徽标，传 0 视为无徽标", optional: true }
        ],
        returns: "void"
      },
      {
        name: "setDot",
        label: "设置宫格项红点",
        description: "显示/隐藏指定宫格项的红点（仅当前渲染会话生效）；红点与徽标内容互斥，红点优先。目标可传宫格项下标或宫格项组件ID",
        params: [
          { name: "target", type: "number | string", description: "宫格项定位：原始下标（从 0 开始）或宫格项组件ID" },
          { name: "dot", type: "boolean", description: "是否显示红点" }
        ],
        returns: "void"
      },
      {
        name: "getBadge",
        label: "获取宫格项徽标",
        description: "读取指定宫格项当前生效的徽标内容（含运行时设置值）；处于红点模式或未配置徽标时返回 undefined。目标可传宫格项下标或宫格项组件ID",
        params: [{ name: "target", type: "number | string", description: "宫格项定位：原始下标（从 0 开始）或宫格项组件ID" }],
        returns: "string | number | undefined"
      }
    ]
  },
  // 宫格项（只能拖入宫格；支持图标+文字或自定义内容两种模式）
  {
    type: "gridItem",
    label: "宫格项",
    groupName: "布局组件",
    icon: "ep:grid",
    platform: ["mobile"],
    isContainer: true,
    defaultSchema: {
      type: "gridItem",
      label: "宫格项",
      icon: "ep:grid",
      props: {
        custom: false,
        icon: "photo-o",
        text: "文字",
        iconField: "",
        textField: "",
        iconColor: "",
        badge: "",
        dot: false
      },
      children: []
    },
    propConfigs: [
      {
        name: "custom",
        label: "自定义内容",
        type: "switch",
        defaultValue: false,
        tips: "开启后忽略图标/文字配置，以拖入本宫格项内的组件作为内容（对应 Vant 宫格的自定义内容模式）"
      },
      {
        name: "iconField",
        label: "图标字段",
        type: "input",
        defaultValue: "",
        placeholder: "数据字段名，留空用下方静态图标",
        tips: "在循环容器中时，从当前行数据读取该字段作为图标（支持 iconify 格式，如 ep:home）；留空使用下方静态图标",
        show: (props: Record<string, any>) => props.custom !== true
      },
      {
        name: "textField",
        label: "文字字段",
        type: "input",
        defaultValue: "",
        placeholder: "数据字段名，留空用下方静态文字",
        tips: "在循环容器中时，从当前行数据读取该字段作为文字；留空使用下方静态文字",
        show: (props: Record<string, any>) => props.custom !== true
      },
      {
        name: "icon",
        label: "图标",
        type: "icon",
        tips: "支持 iconify、Vant 与自定义 SVG，自定义内容模式下无效",
        show: (props: Record<string, any>) => props.custom !== true
      },
      {
        name: "text",
        label: "文字",
        type: "input",
        defaultValue: "文字",
        show: (props: Record<string, any>) => props.custom !== true
      },
      { name: "iconColor", label: "图标颜色", type: "color", show: (props: Record<string, any>) => props.custom !== true },
      {
        name: "iconSize",
        label: "图标大小",
        type: "number",
        min: 1,
        placeholder: "默认跟随宫格",
        tips: "留空跟随所在宫格的「图标大小」；单位 px",
        show: (props: Record<string, any>) => props.custom !== true
      },
      {
        name: "badge",
        label: "徽标内容",
        type: "input",
        tips: "显示在宫格项右上角的徽标内容",
        show: (props: Record<string, any>) => props.custom !== true
      },
      {
        name: "dot",
        label: "小圆点徽标",
        type: "switch",
        defaultValue: false,
        tips: "显示小圆点徽标（优先于徽标内容）",
        show: (props: Record<string, any>) => props.custom !== true
      },
      {
        name: "badgeFontSize",
        label: "徽标文字大小",
        type: "number",
        min: 1,
        placeholder: "默认字号",
        tips: "徽标文字大小，单位 px；留空使用默认字号",
        show: (props: Record<string, any>) => props.custom !== true
      }
    ],
    eventConfigs: [
      {
        name: "click",
        label: "点击宫格项",
        description: "点击该宫格项时触发"
      }
    ],
    methods: [
      {
        name: "setBadge",
        label: "设置徽标",
        description:
          "宫格项随宫格渲染、无独立运行时实例，方法由所属宫格暴露，例如：api.callMethod('宫格组件ID', 'setBadge', '本宫格项ID', 5)；目标也可传下标",
        params: [
          { name: "target", type: "number | string", description: "宫格项定位：原始下标（从 0 开始）或宫格项组件ID" },
          { name: "badge", type: "number | string", description: "徽标内容（数字或文字）；传空清除徽标，传 0 视为无徽标", optional: true }
        ],
        returns: "void"
      },
      {
        name: "setDot",
        label: "设置红点",
        description: "由所属宫格暴露：api.callMethod('宫格组件ID', 'setDot', '本宫格项ID'或下标, true)；红点与徽标内容互斥，红点优先",
        params: [
          { name: "target", type: "number | string", description: "宫格项定位：原始下标（从 0 开始）或宫格项组件ID" },
          { name: "dot", type: "boolean", description: "是否显示红点" }
        ],
        returns: "void"
      },
      {
        name: "getBadge",
        label: "获取徽标",
        description: "由所属宫格暴露：api.callMethod('宫格组件ID', 'getBadge', '本宫格项ID'或下标)，返回当前生效的徽标内容",
        params: [{ name: "target", type: "number | string", description: "宫格项定位：原始下标（从 0 开始）或宫格项组件ID" }],
        returns: "string | number | undefined"
      }
    ]
  },
  // 单元格
  {
    type: "cell",
    label: "单元格",
    groupName: "展示组件",
    icon: "ep:tickets",
    platform: ["mobile"],
    defaultSchema: {
      type: "cell",
      label: "单元格",
      icon: "ep:tickets",
      props: {
        title: "",
        border: true,
        inset: false,
        items: [
          { title: "单元格", value: "内容" },
          { title: "单元格", value: "内容", label: "描述信息", isLink: true }
        ]
      }
    },
    propConfigs: [
      { name: "title", label: "分组标题", type: "input", defaultValue: "" },
      { name: "border", label: "显示边框", type: "switch", defaultValue: true },
      { name: "inset", label: "卡片化分组", type: "switch", defaultValue: false, tips: "开启后分组带圆角与内边距，呈现卡片风格" },
      {
        name: "items",
        label: "单元格项",
        type: "list-items",
        defaultValue: [
          { title: "单元格", value: "内容" },
          { title: "单元格", value: "内容", label: "描述信息", isLink: true }
        ],
        addLabel: "+ 添加单元格",
        itemFields: [
          { name: "title", type: "input", placeholder: "标题", defaultValue: "单元格" },
          { name: "value", type: "input", placeholder: "右侧内容（选填）", defaultValue: "内容" },
          { name: "label", type: "input", placeholder: "描述信息（选填）" },
          { name: "icon", type: "icon", iconLibraries: ["vant"], placeholder: "左侧图标（Vant 图标，选填）" },
          {
            name: "size",
            type: "select",
            placeholder: "尺寸",
            options: [
              { label: "默认", value: "normal" },
              { label: "大号", value: "large" }
            ]
          },
          {
            name: "arrowDirection",
            type: "select",
            placeholder: "箭头方向",
            options: [
              { label: "向上", value: "up" },
              { label: "向下", value: "down" },
              { label: "向左", value: "left" },
              { label: "向右", value: "right" }
            ]
          },
          { name: "isLink", type: "switch", placeholder: "显示箭头" },
          { name: "center", type: "switch", placeholder: "垂直居中" },
          { name: "required", type: "switch", placeholder: "必填星号" }
        ]
      }
    ],
    eventConfigs: [
      {
        name: "click",
        label: "点击单元格",
        description: "点击单元格时触发",
        params: [{ name: "index", type: "number", description: "单元格下标" }]
      }
    ]
  },
  // 通知栏
  {
    type: "noticeBar",
    label: "通知栏",
    groupName: "展示组件",
    icon: "ep:bell",
    platform: ["mobile"],
    defaultSchema: {
      type: "noticeBar",
      label: "通知栏",
      icon: "ep:bell",
      props: {
        text: "在代码阅读过程中，请保持注意力集中。",
        scrollable: true,
        wrapable: false,
        mode: "",
        color: "",
        background: "",
        leftIcon: "",
        speed: 60,
        delay: 1
      }
    },
    propConfigs: [
      { name: "text", label: "通知文本", type: "textarea", defaultValue: "在代码阅读过程中，请保持注意力集中。" },
      { name: "scrollable", label: "滚动播放", type: "switch", defaultValue: true },
      { name: "wrapable", label: "多行展示", type: "switch", defaultValue: false },
      {
        name: "mode",
        label: "右侧模式",
        type: "select",
        options: [
          { label: "无", value: "" },
          { label: "关闭按钮", value: "closeable" },
          { label: "箭头链接", value: "link" }
        ],
        defaultValue: ""
      },
      { name: "color", label: "文字颜色", type: "color" },
      { name: "background", label: "背景颜色", type: "color" },
      {
        name: "leftIcon",
        label: "左侧图标",
        type: "icon",
        defaultValue: "",
        tips: "留空显示默认喇叭图标，支持 iconify、Vant 与自定义 SVG"
      },
      {
        name: "speed",
        label: "滚动速度",
        type: "number",
        defaultValue: 60,
        min: 1,
        tips: "单位 px/s",
        show: (props: Record<string, any>) => !!props.scrollable && !props.wrapable
      },
      {
        name: "delay",
        label: "滚动延迟",
        type: "number",
        defaultValue: 1,
        min: 0,
        tips: "滚动播放前等待的秒数",
        show: (props: Record<string, any>) => !!props.scrollable && !props.wrapable
      }
    ],
    eventConfigs: [{ name: "click", label: "点击", description: "点击通知栏时触发" }]
  },
  // 空状态
  {
    type: "empty",
    label: "空状态",
    groupName: "展示组件",
    icon: "ep:box",
    platform: ["mobile"],
    defaultSchema: {
      type: "empty",
      label: "空状态",
      icon: "ep:box",
      props: {
        description: "暂无数据",
        image: "default",
        imageSize: undefined
      }
    },
    propConfigs: [
      { name: "description", label: "描述文字", type: "input", defaultValue: "暂无数据" },
      {
        name: "image",
        label: "图片类型",
        type: "select",
        options: [
          { label: "通用", value: "default" },
          { label: "错误", value: "error" },
          { label: "网络", value: "network" },
          { label: "搜索", value: "search" }
        ],
        defaultValue: "default",
        tips: "也可直接填写图片 URL"
      },
      { name: "imageSize", label: "图片尺寸", type: "number", min: 1, tips: "图片边长，单位 px，默认 160" }
    ]
  },
  // 步骤条
  {
    type: "steps",
    label: "步骤条",
    groupName: "展示组件",
    icon: "ep:odometer",
    platform: ["mobile"],
    defaultSchema: {
      type: "steps",
      label: "步骤条",
      icon: "ep:odometer",
      props: {
        active: 1,
        direction: "horizontal",
        activeColor: "",
        inactiveColor: "",
        activeIcon: "checked",
        finishIcon: "checked",
        inactiveIcon: "",
        items: [{ text: "步骤一" }, { text: "步骤二" }, { text: "步骤三" }]
      }
    },
    propConfigs: [
      { name: "active", label: "当前步骤", type: "number", defaultValue: 1, min: 0 },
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
      { name: "activeColor", label: "激活步骤颜色", type: "color" },
      { name: "inactiveColor", label: "未激活步骤颜色", type: "color" },
      { name: "activeIcon", label: "激活步骤图标", type: "icon", defaultValue: "checked", tips: "支持 iconify、Vant 与自定义 SVG" },
      { name: "finishIcon", label: "完成步骤图标", type: "icon", defaultValue: "checked", tips: "支持 iconify、Vant 与自定义 SVG" },
      {
        name: "inactiveIcon",
        label: "未激活步骤图标",
        type: "icon",
        defaultValue: "",
        tips: "留空显示圆点，支持 iconify、Vant 与自定义 SVG"
      },
      {
        name: "items",
        label: "步骤项",
        type: "list-items",
        defaultValue: [{ text: "步骤一" }, { text: "步骤二" }, { text: "步骤三" }],
        addLabel: "+ 添加步骤",
        itemFields: [
          { name: "text", type: "input", placeholder: "步骤文字", defaultValue: "步骤" },
          { name: "description", type: "input", placeholder: "描述文字（选填）" }
        ]
      }
    ]
  },
  // 进度条
  {
    type: "progress",
    label: "进度条",
    groupName: "展示组件",
    icon: "ep:sort",
    platform: ["mobile"],
    defaultSchema: {
      type: "progress",
      label: "进度条",
      icon: "ep:sort",
      props: {
        percentage: 50,
        showPivot: true,
        color: "",
        trackColor: "",
        pivotText: "",
        textColor: "",
        inactive: false,
        strokeWidth: 4
      }
    },
    propConfigs: [
      { name: "percentage", label: "进度百分比", type: "number", defaultValue: 50, min: 0, max: 100 },
      { name: "showPivot", label: "显示进度文字", type: "switch", defaultValue: true },
      { name: "color", label: "进度条颜色", type: "color" },
      { name: "trackColor", label: "轨道颜色", type: "color", tips: "进度条背景（未填充部分）颜色" },
      { name: "pivotText", label: "自定义进度文字", type: "input", defaultValue: "", tips: "留空时显示百分比" },
      { name: "textColor", label: "进度文字颜色", type: "color" },
      { name: "inactive", label: "置灰显示", type: "switch", defaultValue: false, tips: "开启后进度条无颜色，仅显示灰色轨道" },
      { name: "strokeWidth", label: "进度条粗细", type: "number", defaultValue: 4, min: 1, tips: "单位 px" }
    ]
  },
  // 环形进度条
  {
    type: "circle",
    label: "环形进度条",
    groupName: "展示组件",
    icon: "ep:refresh",
    platform: ["mobile"],
    defaultSchema: {
      type: "circle",
      label: "环形进度条",
      icon: "ep:refresh",
      props: {
        rate: 70,
        speed: 50,
        text: "",
        size: 100,
        color: "",
        strokeWidth: 40,
        layerColor: "",
        clockwise: true,
        startPosition: "top"
      }
    },
    propConfigs: [
      { name: "rate", label: "进度百分比", type: "number", defaultValue: 70, min: 0, max: 100 },
      { name: "speed", label: "动画速度", type: "number", defaultValue: 50, min: 0 },
      { name: "text", label: "中间文字", type: "input", defaultValue: "", tips: "留空时显示百分比" },
      { name: "size", label: "圆环尺寸", type: "number", defaultValue: 100, min: 1, tips: "直径，单位 px" },
      { name: "color", label: "进度条颜色", type: "color" },
      { name: "strokeWidth", label: "进度条宽度", type: "number", defaultValue: 40, min: 1, tips: "单位 px" },
      { name: "layerColor", label: "轨道颜色", type: "color", tips: "底层（未填充部分）颜色" },
      { name: "clockwise", label: "顺时针旋转", type: "switch", defaultValue: true },
      {
        name: "startPosition",
        label: "起始位置",
        type: "select",
        options: [
          { label: "顶部", value: "top" },
          { label: "右侧", value: "right" },
          { label: "底部", value: "bottom" },
          { label: "左侧", value: "left" }
        ],
        defaultValue: "top"
      }
    ]
  },
  // 倒计时
  {
    type: "countdown",
    label: "倒计时",
    groupName: "展示组件",
    icon: "ep:timer",
    platform: ["mobile"],
    defaultSchema: {
      type: "countdown",
      label: "倒计时",
      icon: "ep:timer",
      props: {
        time: 3600000,
        format: "HH:mm:ss",
        millisecond: false,
        autoStart: true
      }
    },
    propConfigs: [
      { name: "time", label: "倒计时时长(毫秒)", type: "number", defaultValue: 3600000, min: 0 },
      {
        name: "format",
        label: "时间格式",
        type: "input",
        defaultValue: "HH:mm:ss",
        tips: "支持 DD/HH/mm/ss/SSS，如 DD 天 HH 时 mm 分 ss 秒"
      },
      { name: "millisecond", label: "毫秒级渲染", type: "switch", defaultValue: false },
      { name: "autoStart", label: "自动开始", type: "switch", defaultValue: true, tips: "开启后进入页面自动开始倒计时" }
    ],
    eventConfigs: [{ name: "finish", label: "倒计时结束", description: "倒计时结束时触发" }]
  },
  // 徽标
  {
    type: "badge",
    label: "徽标",
    groupName: "展示组件",
    icon: "ep:chat-dot-round",
    platform: ["mobile"],
    isContainer: true,
    defaultSchema: {
      type: "badge",
      label: "徽标",
      icon: "ep:chat-dot-round",
      props: {
        content: 5,
        max: 99,
        dot: false,
        blockDisplay: false,
        color: "",
        position: "top-right",
        showZero: true
      },
      children: [
        {
          type: "button",
          id: "",
          label: "按钮",
          icon: "ep:pointer",
          props: {
            text: "内容",
            type: "default",
            size: "small",
            plain: false,
            round: false,
            circle: false,
            link: false,
            icon: "",
            disabled: false
          },
          children: []
        }
      ]
    },
    propConfigs: [
      {
        name: "content",
        label: "徽标内容",
        type: "input",
        defaultValue: 5,
        tips: "徽标默认插槽内拖入的组件上显示的徽标内容",
        show: (props: Record<string, any>) => props.dot !== true
      },
      {
        name: "max",
        label: "最大值",
        type: "number",
        defaultValue: 99,
        min: 1,
        tips: "数字超过最大值时显示 最大值+",
        show: (props: Record<string, any>) => props.dot !== true
      },
      { name: "dot", label: "小圆点模式", type: "switch", defaultValue: false },
      {
        name: "blockDisplay",
        label: "独占一行",
        type: "switch",
        defaultValue: false,
        description: "默认适应内容（行内显示），开启后独占一行"
      },
      { name: "color", label: "徽标背景色", type: "color", tips: "默认红色" },
      {
        name: "position",
        label: "徽标位置",
        type: "select",
        options: [
          { label: "右上角", value: "top-right" },
          { label: "左上角", value: "top-left" },
          { label: "右下角", value: "bottom-right" },
          { label: "左下角", value: "bottom-left" }
        ],
        defaultValue: "top-right"
      },
      {
        name: "showZero",
        label: "内容为0时显示",
        type: "switch",
        defaultValue: true,
        show: (props: Record<string, any>) => props.dot !== true
      }
    ]
  },
  // 水印
  {
    type: "watermark",
    label: "水印",
    groupName: "展示组件",
    icon: "ep:copy-document",
    platform: ["mobile"],
    isContainer: true,
    defaultSchema: {
      type: "watermark",
      label: "水印",
      icon: "ep:copy-document",
      props: {
        content: "水印",
        textColor: "#dcdfe6",
        fullPage: false,
        height: "120px",
        rotate: -22,
        opacity: undefined,
        gapX: 24,
        gapY: 48,
        width: 120,
        image: ""
      },
      children: []
    },
    propConfigs: [
      {
        name: "content",
        label: "水印文字",
        type: "input",
        defaultValue: "水印",
        show: (props: Record<string, any>) => !props.image
      },
      {
        name: "textColor",
        label: "文字颜色",
        type: "color",
        defaultValue: "#dcdfe6",
        show: (props: Record<string, any>) => !props.image
      },
      {
        name: "fullPage",
        label: "整页水印",
        type: "switch",
        defaultValue: false,
        tips: "开启后水印以固定定位覆盖整个页面；关闭时仅覆盖本组件区域（可往内部拖入组件）"
      },
      {
        name: "height",
        label: "区域高度",
        type: "input",
        defaultValue: "120px",
        tips: "非整页水印时水印覆盖区域的最小高度",
        show: (props: Record<string, any>) => !props.fullPage
      },
      { name: "rotate", label: "旋转角度", type: "number", defaultValue: -22 },
      { name: "opacity", label: "透明度", type: "number", min: 0, max: 1, tips: "0~1，不填使用 Vant 默认值" },
      { name: "gapX", label: "水平间距", type: "number", defaultValue: 24, min: 0, tips: "水印之间的水平间距，单位 px" },
      { name: "gapY", label: "垂直间距", type: "number", defaultValue: 48, min: 0, tips: "水印之间的垂直间距，单位 px" },
      { name: "width", label: "水印宽度", type: "number", defaultValue: 120, min: 1, tips: "单个水印文字块的宽度，单位 px" },
      { name: "image", label: "图片水印", type: "input", defaultValue: "", tips: "图片水印 URL，设置后文字水印不生效" }
    ]
  },
  // 滑动单元格
  {
    type: "swipeCell",
    label: "滑动单元格",
    groupName: "展示组件",
    icon: "mdi:gesture-swipe-horizontal",
    platform: ["mobile"],
    isContainer: true,
    defaultSchema: {
      type: "swipeCell",
      label: "滑动单元格",
      icon: "mdi:gesture-swipe-horizontal",
      props: {
        disabled: false,
        threshold: 0.15,
        leftOptions: [{ text: "选择" }],
        rightOptions: [
          { text: "收藏", type: "primary" },
          { text: "删除", type: "danger" }
        ]
      },
      children: [
        {
          type: "cell",
          id: "",
          label: "单元格",
          icon: "ep:tickets",
          props: { border: false, items: [{ title: "单元格", value: "内容" }] },
          children: []
        }
      ]
    },
    propConfigs: [
      { name: "disabled", label: "禁用滑动", type: "switch", defaultValue: false },
      {
        name: "threshold",
        label: "滑动阈值",
        type: "number",
        defaultValue: 0.15,
        min: 0,
        max: 1,
        tips: "滑动距离占按钮总宽的比例，超过后自动展开"
      },
      {
        name: "leftOptions",
        label: "左侧按钮",
        type: "list-items",
        defaultValue: [{ text: "选择" }],
        addLabel: "+ 添加左侧按钮",
        itemFields: [
          { name: "text", type: "input", placeholder: "按钮文字", defaultValue: "按钮" },
          {
            name: "type",
            type: "select",
            placeholder: "按钮类型",
            options: [
              { label: "默认", value: "default" },
              { label: "主要", value: "primary" },
              { label: "成功", value: "success" },
              { label: "警告", value: "warning" },
              { label: "危险", value: "danger" }
            ]
          },
          { name: "icon", type: "icon", iconLibraries: ["vant"], placeholder: "图标（Vant 图标，选填）" },
          { name: "disabled", type: "switch", placeholder: "禁用" }
        ]
      },
      {
        name: "rightOptions",
        label: "右侧按钮",
        type: "list-items",
        defaultValue: [
          { text: "收藏", type: "primary" },
          { text: "删除", type: "danger" }
        ],
        addLabel: "+ 添加右侧按钮",
        itemFields: [
          { name: "text", type: "input", placeholder: "按钮文字", defaultValue: "按钮" },
          {
            name: "type",
            type: "select",
            placeholder: "按钮类型",
            options: [
              { label: "默认", value: "default" },
              { label: "主要", value: "primary" },
              { label: "成功", value: "success" },
              { label: "警告", value: "warning" },
              { label: "危险", value: "danger" }
            ]
          },
          { name: "icon", type: "icon", iconLibraries: ["vant"], placeholder: "图标（Vant 图标，选填）" },
          { name: "disabled", type: "switch", placeholder: "禁用" }
        ]
      }
    ],
    eventConfigs: [
      {
        name: "clickLeft",
        label: "点击左侧按钮",
        description: "点击左侧操作按钮时触发",
        params: [{ name: "index", type: "number", description: "按钮下标" }]
      },
      {
        name: "clickRight",
        label: "点击右侧按钮",
        description: "点击右侧操作按钮时触发",
        params: [{ name: "index", type: "number", description: "按钮下标" }]
      },
      {
        name: "open",
        label: "打开时",
        description: "单元格打开时触发",
        params: [{ name: "name", type: "string", description: "打开方向（left/right）" }]
      },
      { name: "close", label: "关闭时", description: "单元格关闭时触发" }
    ],
    methods: [
      {
        name: "open",
        label: "打开",
        description: "打开单元格侧滑区域",
        params: [{ name: "position", type: "string", description: "打开方向：left/right", optional: true }]
      },
      {
        name: "close",
        label: "关闭",
        description: "关闭单元格侧滑区域",
        params: [{ name: "position", type: "string", description: "关闭方向：left/right", optional: true }]
      }
    ]
  },
  // 分享面板
  {
    type: "shareSheet",
    label: "分享面板",
    groupName: "展示组件",
    icon: "ep:share",
    platform: ["mobile"],
    defaultSchema: {
      type: "shareSheet",
      label: "分享面板",
      icon: "ep:share",
      props: {
        title: "立即分享给好友",
        description: "",
        cancelText: "",
        round: true,
        safeAreaInsetBottom: true,
        options: [
          { name: "微信", icon: "wechat" },
          { name: "朋友圈", icon: "wechat-moments" },
          { name: "复制链接", icon: "link" }
        ]
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "立即分享给好友" },
      { name: "description", label: "描述", type: "input", defaultValue: "" },
      { name: "cancelText", label: "取消按钮文字", type: "input", defaultValue: "", tips: "留空显示默认取消按钮" },
      { name: "round", label: "圆角弹层", type: "switch", defaultValue: true },
      { name: "safeAreaInsetBottom", label: "底部安全区适配", type: "switch", defaultValue: true },
      {
        name: "options",
        label: "分享选项",
        type: "list-items",
        defaultValue: [
          { name: "微信", icon: "wechat" },
          { name: "朋友圈", icon: "wechat-moments" },
          { name: "复制链接", icon: "link" }
        ],
        addLabel: "+ 添加选项",
        itemFields: [
          { name: "name", type: "input", placeholder: "选项名称", defaultValue: "选项" },
          { name: "icon", type: "icon", iconLibraries: ["vant"], placeholder: "图标（Vant 图标名或图片 URL）" },
          { name: "description", type: "input", placeholder: "描述（选填）" }
        ],
        tips: "图标可填 Vant 图标名（如 wechat、link）或图片 URL"
      }
    ],
    eventConfigs: [
      {
        name: "select",
        label: "选择分享",
        description: "选择分享选项时触发",
        params: [
          { name: "option", type: "object", description: "选中的分享选项" },
          { name: "index", type: "number", description: "选项下标" }
        ]
      }
    ]
  },
  // 动作面板
  {
    type: "actionSheet",
    label: "动作面板",
    groupName: "展示组件",
    icon: "ep:menu",
    platform: ["mobile"],
    defaultSchema: {
      type: "actionSheet",
      label: "动作面板",
      icon: "ep:menu",
      props: {
        title: "标题",
        description: "",
        cancelText: "取消",
        closeOnClickAction: false,
        closeable: true,
        closeIcon: "cross",
        safeAreaInsetBottom: true,
        actions: [{ name: "选项一" }, { name: "选项二" }, { name: "选项三" }]
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "标题" },
      { name: "description", label: "描述", type: "input", defaultValue: "" },
      { name: "cancelText", label: "取消按钮文字", type: "input", defaultValue: "取消" },
      {
        name: "closeOnClickAction",
        label: "选中后自动关闭",
        type: "switch",
        defaultValue: false,
        tips: "点击选项后是否自动关闭面板"
      },
      { name: "closeable", label: "显示关闭图标", type: "switch", defaultValue: true },
      { name: "closeIcon", label: "关闭图标", type: "icon", iconLibraries: ["vant"], defaultValue: "cross", tips: "Vant 图标（该位置仅支持 Vant）" },
      { name: "safeAreaInsetBottom", label: "底部安全区适配", type: "switch", defaultValue: true },
      {
        name: "actions",
        label: "面板选项",
        type: "list-items",
        defaultValue: [{ name: "选项一" }, { name: "选项二" }, { name: "选项三" }],
        addLabel: "+ 添加选项",
        itemFields: [
          { name: "name", type: "input", placeholder: "选项名称", defaultValue: "选项" },
          { name: "subname", type: "input", placeholder: "副标题（选填）" },
          { name: "icon", type: "icon", iconLibraries: ["vant"], placeholder: "图标（Vant 图标，选填）" },
          { name: "color", type: "color", placeholder: "文字颜色（选填）" },
          { name: "disabled", type: "switch", placeholder: "禁用" },
          { name: "loading", type: "switch", placeholder: "加载中" }
        ]
      }
    ],
    eventConfigs: [
      {
        name: "select",
        label: "选择选项",
        description: "选择选项时触发",
        params: [
          { name: "action", type: "object", description: "选中的选项" },
          { name: "index", type: "number", description: "选项下标" }
        ]
      },
      { name: "cancel", label: "取消", description: "点击取消按钮时触发" }
    ]
  },
  // 省市区选择
  {
    type: "area",
    label: "省市区选择",
    groupName: "表单组件",
    icon: "ep:location-information",
    platform: ["mobile"],
    defaultSchema: {
      type: "area",
      label: "省市区选择",
      field: "area",
      icon: "ep:location-information",
      input: true,
      props: {
        placeholder: "请选择省市区",
        columnsNum: 3,
        disabled: false,
        title: "",
        cancelButtonText: "取消",
        confirmButtonText: "确认",
        visibleOptionNum: 6
      }
    },
    propConfigs: [
      { name: "placeholder", label: "占位文本", type: "input", defaultValue: "请选择省市区" },
      {
        name: "columnsNum",
        label: "层级数",
        type: "select",
        options: [
          { label: "省", value: 1 },
          { label: "省/市", value: 2 },
          { label: "省/市/区", value: 3 }
        ],
        defaultValue: 3
      },
      { name: "title", label: "弹层标题", type: "input", defaultValue: "", tips: "留空使用组件标签作为标题" },
      { name: "cancelButtonText", label: "取消按钮文字", type: "input", defaultValue: "取消" },
      { name: "confirmButtonText", label: "确认按钮文字", type: "input", defaultValue: "确认" },
      { name: "visibleOptionNum", label: "可视选项数", type: "number", defaultValue: 6, min: 1, tips: "决定选择器滚动区高度" },
      { name: "readonly", label: "只读", type: "switch", defaultValue: false },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "选择完成",
        description: "点击确认按钮时触发",
        params: [
          { name: "values", type: "array", description: "选中地区的行政编码数组" },
          { name: "names", type: "string", description: "选中地区名称（空格分隔）" }
        ]
      },
      { name: "cancel", label: "取消", description: "点击取消按钮时触发" }
    ]
  },
  // 分类选择
  {
    type: "categorySelect",
    label: "分类选择",
    groupName: "表单组件",
    icon: "mdi:file-tree",
    platform: ["mobile"],
    defaultSchema: {
      type: "categorySelect",
      label: "分类选择",
      field: "categorySelect",
      icon: "mdi:file-tree",
      input: true,
      props: {
        height: "300px",
        disabled: false,
        selectedIcon: "success",
        options: [
          {
            text: "浙江",
            children: [
              { id: 1, text: "杭州" },
              { id: 2, text: "温州" }
            ]
          },
          {
            text: "江苏",
            children: [
              { id: 3, text: "南京" },
              { id: 4, text: "无锡" }
            ]
          }
        ]
      }
    },
    propConfigs: [
      { name: "height", label: "高度", type: "input", defaultValue: "300px" },
      { name: "readonly", label: "只读", type: "switch", defaultValue: false },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false },
      {
        name: "selectedIcon",
        label: "选中图标",
        type: "icon",
        iconLibraries: ["vant"],
        defaultValue: "success",
        tips: "Vant 图标（该位置仅支持 Vant），如 success、checked"
      },
      {
        name: "options",
        label: "分类数据",
        type: "json",
        defaultValue: [
          {
            text: "浙江",
            children: [
              { id: 1, text: "杭州" },
              { id: 2, text: "温州" }
            ]
          },
          {
            text: "江苏",
            children: [
              { id: 3, text: "南京" },
              { id: 4, text: "无锡" }
            ]
          }
        ],
        tips: "数据格式: [{text, children: [{id, text, disabled?}]}]"
      }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "选择变化",
        description: "选中子项变化时触发",
        params: [
          { name: "value", type: "any", description: "选中子项的 id" },
          { name: "categoryText", type: "string", description: "所属分类名称" }
        ]
      },
      {
        name: "clickNav",
        label: "点击分类",
        description: "点击左侧分类导航时触发",
        params: [{ name: "index", type: "number", description: "分类下标" }]
      }
    ]
  },
  // 数字键盘
  {
    type: "numberKeyboard",
    label: "数字键盘",
    groupName: "表单组件",
    icon: "mdi:keyboard",
    platform: ["mobile"],
    defaultSchema: {
      type: "numberKeyboard",
      label: "数字键盘",
      field: "numberKeyboard",
      icon: "mdi:keyboard",
      input: true,
      props: {
        title: "",
        theme: "default",
        extraKey: "",
        maxlength: 11,
        randomKeyOrder: false,
        closeButtonText: "",
        deleteButtonText: "",
        showDeleteKey: true,
        blurOnClose: true,
        hideOnClickOutside: true,
        safeAreaInsetBottom: true,
        transition: true,
        passwordMode: false,
        placeholder: "请输入",
        disabled: false
      }
    },
    propConfigs: [
      { name: "title", label: "键盘标题", type: "input", defaultValue: "", placeholder: "为空则不显示标题" },
      {
        name: "theme",
        label: "样式风格",
        type: "select",
        options: [
          { label: "默认键盘", value: "default" },
          { label: "带右侧栏的键盘", value: "custom" }
        ],
        defaultValue: "default"
      },
      {
        name: "extraKey",
        label: "额外按键",
        type: "select",
        options: [
          { label: "无", value: "" },
          { label: "小数点（.）", value: "." },
          { label: "身份证号（X）", value: "idCard" },
          { label: "多个按键（00 和 .）", value: '["00", "."]' },
          { label: "多个按键（. 和 X）", value: '[".", "X"]' }
        ],
        defaultValue: ""
      },
      { name: "maxlength", label: "最大长度", type: "number", defaultValue: 11, min: 1 },
      { name: "randomKeyOrder", label: "随机数字键盘", type: "switch", defaultValue: false },
      {
        name: "closeButtonText",
        label: "关闭按钮文字",
        type: "input",
        defaultValue: "",
        placeholder: "默认风格时显示在标题右侧"
      },
      { name: "deleteButtonText", label: "删除按钮文字", type: "input", defaultValue: "", placeholder: "为空时显示图标" },
      { name: "showDeleteKey", label: "显示删除键", type: "switch", defaultValue: true },
      { name: "blurOnClose", label: "点击关闭收起", type: "switch", defaultValue: true },
      { name: "hideOnClickOutside", label: "点击外部收起", type: "switch", defaultValue: true },
      { name: "safeAreaInsetBottom", label: "底部安全区适配", type: "switch", defaultValue: true },
      { name: "transition", label: "弹出收起动画", type: "switch", defaultValue: true },
      {
        name: "passwordMode",
        label: "密码模式",
        type: "switch",
        defaultValue: false,
        tips: "开启后输入框内容以●掩码显示，组件值仍为真实输入内容"
      },
      { name: "placeholder", label: "占位文本", type: "input", defaultValue: "请输入" },
      { name: "readonly", label: "只读", type: "switch", defaultValue: false },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "input",
        label: "按键输入",
        description: "点击按键时触发",
        params: [{ name: "key", type: "string", description: "按下的按键内容" }]
      },
      { name: "delete", label: "删除", description: "点击删除键时触发" },
      { name: "blur", label: "收起键盘", description: "键盘收起时触发" },
      { name: "close", label: "点击关闭", description: "点击关闭按钮时触发（带右侧栏/标题关闭按钮）" },
      { name: "show", label: "键盘展开", description: "键盘完全展开时触发" },
      { name: "hide", label: "键盘收起动画结束", description: "键盘完全收起后触发" }
    ]
  },
  // 骨架屏
  {
    type: "skeleton",
    label: "骨架屏",
    groupName: "展示组件",
    icon: "ep:loading",
    platform: ["mobile"],
    defaultSchema: {
      type: "skeleton",
      label: "骨架屏",
      icon: "ep:loading",
      children: [],
      props: {
        row: 3,
        title: true,
        avatar: false,
        animate: true,
        round: false,
        avatarShape: "round",
        titleWidth: undefined,
        rowWidth: "100%",
        loading: true
      }
    },
    propConfigs: [
      { name: "row", label: "段落行数", type: "number", defaultValue: 3, min: 0 },
      { name: "title", label: "显示标题", type: "switch", defaultValue: true },
      { name: "avatar", label: "显示头像", type: "switch", defaultValue: false },
      { name: "animate", label: "动画效果", type: "switch", defaultValue: true },
      { name: "round", label: "圆角风格", type: "switch", defaultValue: false, tips: "段落与标题显示为圆角块" },
      {
        name: "avatarShape",
        label: "头像形状",
        type: "select",
        options: [
          { label: "圆形", value: "round" },
          { label: "方形", value: "square" }
        ],
        defaultValue: "round",
        show: (props: Record<string, any>) => !!props.avatar
      },
      {
        name: "avatarSize",
        label: "头像尺寸",
        type: "number",
        min: 1,
        tips: "单位 px，默认 32",
        show: (props: Record<string, any>) => !!props.avatar
      },
      {
        name: "titleWidth",
        label: "标题宽度",
        type: "input",
        defaultValue: "",
        placeholder: "如 40% 或 100px",
        tips: "留空自适应",
        show: (props: Record<string, any>) => !!props.title
      },
      {
        name: "rowWidth",
        label: "段落宽度",
        type: "input",
        defaultValue: "100%",
        tips: '可填百分比或 px，如 100%；也支持数组逐行设置，如 ["100%","80%"]',
        show: (props: Record<string, any>) => (props.row ?? 0) > 0
      },
      {
        name: "loading",
        label: "显示骨架屏",
        type: "switch",
        defaultValue: true,
        tips: "开启时显示骨架屏并隐藏内部组件；运行时可调用 api.setLoading(骨架屏ID, false) 隐藏骨架屏显示内部组件"
      }
    ]
  },
  // 索引栏
  {
    type: "indexBar",
    label: "索引栏",
    groupName: "布局组件",
    icon: "ep:collection-tag",
    platform: ["mobile"],
    isContainer: true,
    defaultSchema: {
      type: "indexBar",
      label: "索引栏",
      icon: "ep:collection-tag",
      props: {
        sticky: true,
        stickyOffsetTop: 0,
        highlightColor: ""
      },
      children: []
    },
    propConfigs: [
      { name: "sticky", label: "锚点吸顶", type: "switch", defaultValue: true, tips: "开启后滚动时索引锚点会吸在页面顶部" },
      {
        name: "stickyOffsetTop",
        label: "吸顶偏移",
        type: "number",
        defaultValue: 0,
        min: 0,
        tips: "锚点吸顶时距页面顶部的距离，单位 px"
      },
      { name: "highlightColor", label: "高亮颜色", type: "color", tips: "当前索引字符的高亮颜色" }
    ],
    eventConfigs: [
      {
        name: "select",
        label: "选中索引",
        description: "点击索引栏时触发",
        params: [{ name: "index", type: "string | number", description: "选中的索引值" }]
      },
      {
        name: "change",
        label: "索引变化",
        description: "当前高亮索引变化时触发",
        params: [{ name: "index", type: "string | number", description: "当前索引值" }]
      }
    ]
  },
  // 侧边导航
  {
    type: "sidebar",
    label: "侧边导航",
    groupName: "布局组件",
    icon: "mdi:dock-left",
    platform: ["mobile"],
    defaultSchema: {
      type: "sidebar",
      label: "侧边导航",
      icon: "mdi:dock-left",
      props: {
        items: [{ text: "标签名称" }, { text: "标签名称" }, { text: "标签名称" }]
      }
    },
    propConfigs: [
      {
        name: "items",
        label: "导航项",
        type: "list-items",
        defaultValue: [{ text: "标签名称" }, { text: "标签名称" }, { text: "标签名称" }],
        addLabel: "+ 添加导航项",
        itemFields: [
          { name: "text", type: "input", placeholder: "标签文字", defaultValue: "标签名称" },
          { name: "badge", type: "input", placeholder: "徽标内容（选填）" },
          { name: "dot", type: "switch", placeholder: "小圆点角标" },
          { name: "disabled", type: "switch", placeholder: "禁用" }
        ]
      }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "切换导航",
        description: "切换导航项时触发",
        params: [{ name: "index", type: "number", description: "选中导航项的下标" }]
      }
    ]
  },
  // 粘性布局
  {
    type: "sticky",
    label: "粘性布局",
    groupName: "布局组件",
    icon: "ep:paperclip",
    platform: ["mobile"],
    isContainer: true,
    defaultSchema: {
      type: "sticky",
      label: "粘性布局",
      icon: "ep:paperclip",
      props: {
        offsetTop: 0,
        position: "top",
        offsetBottom: 0
      },
      children: []
    },
    propConfigs: [
      {
        name: "position",
        label: "吸着方向",
        type: "select",
        options: [
          { label: "吸顶", value: "top" },
          { label: "吸底", value: "bottom" }
        ],
        defaultValue: "top"
      },
      {
        name: "offsetTop",
        label: "吸顶偏移(px)",
        type: "number",
        defaultValue: 0,
        min: 0,
        show: (props: Record<string, any>) => props.position === "top"
      },
      {
        name: "offsetBottom",
        label: "吸底偏移(px)",
        type: "number",
        defaultValue: 0,
        min: 0,
        show: (props: Record<string, any>) => props.position === "bottom"
      }
    ]
  },
  // 气泡弹出
  {
    type: "popover",
    label: "气泡弹出",
    groupName: "展示组件",
    icon: "ep:chat-line-square",
    platform: ["mobile"],
    isContainer: true,
    defaultSchema: {
      type: "popover",
      label: "气泡弹出",
      icon: "ep:chat-line-square",
      props: {
        theme: "light",
        placement: "bottom",
        trigger: "click",
        actionsDirection: "vertical",
        showArrow: true,
        actions: [{ text: "选项一" }, { text: "选项二" }, { text: "选项三" }]
      },
      children: []
    },
    propConfigs: [
      {
        name: "theme",
        label: "主题风格",
        type: "select",
        options: [
          { label: "明亮", value: "light" },
          { label: "暗黑", value: "dark" }
        ],
        defaultValue: "light"
      },
      {
        name: "placement",
        label: "弹出方向",
        type: "select",
        options: [
          { label: "下方", value: "bottom" },
          { label: "上方", value: "top" },
          { label: "左方", value: "left" },
          { label: "右方", value: "right" },
          { label: "左上", value: "top-start" },
          { label: "右上", value: "top-end" },
          { label: "左下", value: "bottom-start" },
          { label: "右下", value: "bottom-end" }
        ],
        defaultValue: "bottom"
      },
      {
        name: "trigger",
        label: "触发方式",
        type: "select",
        options: [
          { label: "点击触发", value: "click" },
          { label: "手动控制", value: "manual" }
        ],
        defaultValue: "click",
        tips: "手动控制时完全由 api 的 show/hide 方法控制显隐"
      },
      {
        name: "actionsDirection",
        label: "选项方向",
        type: "select",
        options: [
          { label: "垂直排列", value: "vertical" },
          { label: "水平排列", value: "horizontal" }
        ],
        defaultValue: "vertical"
      },
      { name: "showArrow", label: "显示箭头", type: "switch", defaultValue: true },
      {
        name: "actions",
        label: "菜单选项",
        type: "list-items",
        defaultValue: [{ text: "选项一" }, { text: "选项二" }, { text: "选项三" }],
        addLabel: "+ 添加选项",
        itemFields: [
          { name: "text", type: "input", placeholder: "选项文字", defaultValue: "选项" },
          { name: "icon", type: "icon", iconLibraries: ["vant"], placeholder: "图标（Vant 图标，选填）" },
          { name: "color", type: "color", placeholder: "文字颜色（选填）" },
          { name: "disabled", type: "switch", placeholder: "禁用" }
        ]
      }
    ],
    eventConfigs: [
      {
        name: "select",
        label: "选择选项",
        description: "点击菜单选项时触发",
        params: [
          { name: "action", type: "object", description: "选中的选项" },
          { name: "index", type: "number", description: "选项下标" }
        ]
      }
    ]
  },
  // 文本省略
  {
    type: "textEllipsis",
    label: "文本省略",
    groupName: "展示组件",
    icon: "ep:document",
    platform: ["mobile"],
    defaultSchema: {
      type: "textEllipsis",
      label: "文本省略",
      icon: "ep:document",
      props: {
        text: "在 moblie 端页面设计中，文本省略组件用于在有限的空间内展示较长的文本内容，超出部分以省略号表示，可点击展开查看全文。",
        rows: 1,
        expandText: "展开",
        collapseText: "收起",
        position: "end",
        dots: "..."
      }
    },
    propConfigs: [
      { name: "text", label: "文本内容", type: "textarea", defaultValue: "", validate: requireNonEmpty("请填写文本内容") },
      { name: "rows", label: "展示行数", type: "number", defaultValue: 1, min: 1 },
      {
        name: "position",
        label: "省略位置",
        type: "select",
        options: [
          { label: "末尾省略", value: "end" },
          { label: "中间省略", value: "middle" },
          { label: "开头省略", value: "start" }
        ],
        defaultValue: "end"
      },
      { name: "dots", label: "省略号文案", type: "input", defaultValue: "..." },
      { name: "expandText", label: "展开文字", type: "input", defaultValue: "展开" },
      { name: "collapseText", label: "收起文字", type: "input", defaultValue: "收起" }
    ],
    eventConfigs: [{ name: "click", label: "点击", description: "点击文本时触发" }]
  },
  // 图片预览
  {
    type: "imagePreview",
    label: "图片预览",
    groupName: "展示组件",
    icon: "ep:picture",
    platform: ["mobile"],
    defaultSchema: {
      type: "imagePreview",
      label: "图片预览",
      icon: "ep:picture",
      props: {
        images: [],
        startPosition: 0,
        loop: true,
        showIndex: true,
        closeable: false,
        vertical: false,
        showIndicators: false
      }
    },
    propConfigs: [
      {
        name: "images",
        label: "图片列表",
        type: "string-list",
        defaultValue: [],
        addLabel: "+ 添加图片",
        placeholder: "图片 URL，如 https://xxx.jpg",
        validate: requireNonEmpty("请添加图片"),
        tips: "逐行填写图片 URL 地址"
      },
      { name: "startPosition", label: "初始下标", type: "number", defaultValue: 0, min: 0 },
      { name: "loop", label: "循环播放", type: "switch", defaultValue: true },
      { name: "showIndex", label: "显示页码", type: "switch", defaultValue: true },
      { name: "closeable", label: "显示关闭图标", type: "switch", defaultValue: false },
      { name: "vertical", label: "竖向展示", type: "switch", defaultValue: false },
      { name: "showIndicators", label: "底部指示器", type: "switch", defaultValue: false }
    ]
  },
  // 地址列表
  {
    type: "addressList",
    label: "地址列表",
    groupName: "展示组件",
    icon: "ep:location",
    platform: ["mobile"],
    defaultSchema: {
      type: "addressList",
      label: "地址列表",
      field: "address",
      icon: "ep:location",
      input: true,
      props: {
        addButtonText: "新增地址",
        defaultTagText: "默认",
        showAddButton: true,
        switchable: true,
        rightIcon: "edit",
        list: [
          {
            id: "1",
            name: "张三",
            tel: "13000000000",
            address: "浙江省杭州市西湖区文三路 138 号东方通信大厦 7 楼 501 室",
            isDefault: true
          },
          {
            id: "2",
            name: "李四",
            tel: "13100000000",
            address: "浙江省杭州市拱墅区莫干山路 50 号"
          }
        ]
      }
    },
    propConfigs: [
      { name: "addButtonText", label: "新增按钮文字", type: "input", defaultValue: "新增地址" },
      { name: "defaultTagText", label: "默认标签文字", type: "input", defaultValue: "默认" },
      { name: "showAddButton", label: "显示新增按钮", type: "switch", defaultValue: true },
      { name: "switchable", label: "可切换选中", type: "switch", defaultValue: true, tips: "是否允许点击地址切换选中状态" },
      { name: "rightIcon", label: "编辑按钮图标", type: "icon", iconLibraries: ["vant"], defaultValue: "edit", tips: "Vant 图标（该位置仅支持 Vant）" },
      {
        name: "list",
        label: "地址数据",
        type: "list-items",
        defaultValue: [
          {
            id: "1",
            name: "张三",
            tel: "13000000000",
            address: "浙江省杭州市西湖区文三路 138 号",
            isDefault: true
          }
        ],
        addLabel: "+ 添加地址",
        listItemAutoId: true,
        itemFields: [
          { name: "name", type: "input", placeholder: "收件人姓名", defaultValue: "张三" },
          { name: "tel", type: "input", placeholder: "联系电话" },
          { name: "address", type: "input", placeholder: "详细地址" },
          { name: "isDefault", type: "switch", placeholder: "默认地址" }
        ],
        tips: "每条地址自动生成唯一 id，用于选中/编辑事件识别"
      }
    ],
    eventConfigs: [
      { name: "add", label: "新增地址", description: "点击新增按钮时触发" },
      {
        name: "edit",
        label: "编辑地址",
        description: "点击编辑按钮时触发",
        params: [
          { name: "item", type: "object", description: "编辑的地址" },
          { name: "index", type: "number", description: "地址下标" }
        ]
      },
      {
        name: "change",
        label: "切换地址",
        description: "切换选中地址时触发",
        params: [{ name: "id", type: "string", description: "选中地址的 id" }]
      }
    ]
  },
  // 地址编辑
  {
    type: "addressEdit",
    label: "地址编辑",
    groupName: "展示组件",
    icon: "ep:edit-pen",
    platform: ["mobile"],
    defaultSchema: {
      type: "addressEdit",
      label: "地址编辑",
      icon: "ep:edit-pen",
      props: {
        showArea: true,
        showDelete: false,
        showSetDefault: false,
        saveButtonText: "保存",
        deleteButtonText: "删除",
        showDetail: true,
        detailMaxlength: 200,
        disableArea: false,
        areaPlaceholder: "",
        areaColumnsPlaceholder: []
      }
    },
    propConfigs: [
      { name: "showArea", label: "显示地区选择", type: "switch", defaultValue: true },
      { name: "showDetail", label: "显示详细地址", type: "switch", defaultValue: true },
      { name: "showDelete", label: "显示删除按钮", type: "switch", defaultValue: false },
      { name: "showSetDefault", label: "显示默认地址开关", type: "switch", defaultValue: false },
      {
        name: "areaColumnsPlaceholder",
        label: "地区列占位文案",
        type: "string-list",
        defaultValue: ["请选择省份", "请选择城市", "请选择区县"],
        show: (props: Record<string, any>) => !!props.showArea,
        addLabel: "+ 添加占位文案",
        placeholder: "每级地区未选中时的占位文字",
        tips: "依次为省/市/区三列的占位文字"
      },
      {
        name: "disableArea",
        label: "地区选择只读",
        type: "switch",
        defaultValue: false,
        show: (props: Record<string, any>) => !!props.showArea
      },
      { name: "saveButtonText", label: "保存按钮文字", type: "input", defaultValue: "保存" },
      {
        name: "deleteButtonText",
        label: "删除按钮文字",
        type: "input",
        defaultValue: "删除",
        show: (props: Record<string, any>) => !!props.showDelete
      },
      { name: "detailMaxlength", label: "详细地址最大长度", type: "number", defaultValue: 200, min: 1 },
      {
        name: "areaPlaceholder",
        label: "地区占位文案",
        type: "input",
        defaultValue: "",
        tips: "地区选择未选中时的占位文字",
        show: (props: Record<string, any>) => !!props.showArea
      }
    ],
    eventConfigs: [
      {
        name: "save",
        label: "保存",
        description: "点击保存按钮时触发",
        params: [{ name: "addressInfo", type: "object", description: "地址信息对象" }]
      },
      {
        name: "delete",
        label: "删除",
        description: "点击删除按钮时触发",
        params: [{ name: "addressInfo", type: "object", description: "地址信息对象" }]
      }
    ]
  },
  // 联系人卡片
  {
    type: "contactCard",
    label: "联系人卡片",
    groupName: "展示组件",
    icon: "ep:user",
    platform: ["mobile"],
    defaultSchema: {
      type: "contactCard",
      label: "联系人卡片",
      icon: "ep:user",
      props: {
        type: "add",
        name: "",
        tel: "",
        addText: "添加联系人",
        editable: true
      }
    },
    propConfigs: [
      {
        name: "type",
        label: "卡片类型",
        type: "select",
        options: [
          { label: "添加", value: "add" },
          { label: "编辑", value: "edit" }
        ],
        defaultValue: "add"
      },
      { name: "name", label: "联系人姓名", type: "input", defaultValue: "" },
      { name: "tel", label: "联系人电话", type: "input", defaultValue: "" },
      { name: "addText", label: "添加文案", type: "input", defaultValue: "添加联系人" },
      { name: "editable", label: "可点击编辑", type: "switch", defaultValue: true, tips: "关闭后点击卡片不触发事件" }
    ],
    eventConfigs: [{ name: "click", label: "点击", description: "点击卡片时触发" }]
  },
  // 卡片列表（移动端子表数据展示：类似动态行，一条数据一张卡片，卡片内一个字段一行）
  {
    type: "cardList",
    label: "卡片列表",
    groupName: "表单组件",
    icon: "mdi:card-multiple-outline",
    platform: ["mobile"],
    isContainer: false,
    defaultSchema: {
      type: "cardList",
      label: "卡片列表",
      field: "cardList",
      icon: "mdi:card-multiple-outline",
      input: true,
      children: [],
      props: {
        fields: [{ label: "字段1", field: "field1", id: "field-1" }],
        showAddButton: true,
        showDeleteButton: true,
        showCopyButton: false,
        showIndex: true,
        maxRows: 0,
        disabled: false,
        collapsed: true,
        collapseHeight: 200
      }
    },
    propConfigs: [
      {
        name: "fields",
        label: "字段配置",
        type: "field-config",
        fieldSource: "designerModel",
        defaultValue: [{ label: "字段1", field: "field1", id: "field-1" }],
        tips: "每个字段对应卡片内的一行：字段标题、字段名。\n\n拖入组件到每个字段的可拖拽区域，组件类型由拖入的组件决定，一个字段只能放一个组件。"
      },
      { name: "showAddButton", label: "显示新增按钮", type: "switch", defaultValue: true },
      {
        name: "showDeleteButton",
        label: "显示删除按钮",
        type: "switch",
        defaultValue: true,
        tips: "卡片头部显示删除图标，可删除当前卡片"
      },
      {
        name: "showCopyButton",
        label: "显示复制按钮",
        type: "switch",
        defaultValue: false,
        tips: "卡片头部显示复制图标，可复制当前卡片"
      },
      { name: "showIndex", label: "显示卡片序号", type: "switch", defaultValue: true },
      { name: "maxRows", label: "最大卡片数", type: "number", defaultValue: 0, min: 0, tips: "0 表示不限制" },
      { name: "readonly", label: "只读", type: "switch", defaultValue: false },
      { name: "disabled", label: "禁用", type: "switch", defaultValue: false, tips: "禁用后隐藏新增按钮和卡片操作按钮" },
      {
        name: "collapsed",
        label: "默认收起",
        type: "switch",
        defaultValue: true,
        tips: "卡片内容超出折叠高度时默认收起，可点击展开"
      },
      {
        name: "collapseHeight",
        label: "折叠高度",
        type: "number",
        defaultValue: 200,
        min: 60,
        tips: "卡片内容超过该高度（px）时显示展开/收起按钮"
      }
    ],
    eventConfigs: [
      {
        name: "change",
        label: "值变化",
        description: "卡片数据变化时触发（含新增/删除/复制/排序/整体赋值；change 事件内修改数据不会再次触发）",
        params: [
          { name: "rows", type: "array", description: "全部卡片数据" },
          { name: "row", type: "object", description: "发生变化的当前卡片数据；整组操作时为 null" },
          { name: "field", type: "string", description: "发生变化的字段名；非单元格变化时为 null" },
          { name: "rowIndex", type: "number", description: "卡片索引；无法定位单卡时为 null" }
        ]
      },
      {
        name: "add",
        label: "新增",
        description: "新增卡片时触发",
        params: [{ name: "row", type: "object", description: "新增的卡片数据" }]
      },
      {
        name: "remove",
        label: "删除",
        description: "删除卡片前触发，抛出异常可阻止删除",
        params: [
          { name: "row", type: "object", description: "被删除的卡片数据" },
          { name: "rowIndex", type: "number", description: "卡片索引" }
        ]
      },
      {
        name: "addClick",
        label: "新增按钮点击",
        description: "配置后覆盖默认新增行为",
        params: [{ name: "rows", type: "array", description: "全部卡片数据" }]
      },
      {
        name: "deleteClick",
        label: "删除按钮点击",
        description: "配置后覆盖默认删除行为",
        params: [
          { name: "rows", type: "array", description: "全部卡片数据" },
          { name: "row", type: "object", description: "当前卡片数据" },
          { name: "rowIndex", type: "number", description: "当前卡片索引" }
        ]
      }
    ],
    methods: [
      { name: "getValue", label: "获取值", description: "获取所有卡片数据", returns: "卡片数据数组" },
      { name: "setValue", label: "设置值", params: [{ name: "data", type: "Array", description: "卡片数据数组" }] },
      {
        name: "addRow",
        label: "新增卡片",
        params: [{ name: "rowData", type: "Object", description: "卡片数据，不传则创建空卡片", optional: true }]
      },
      { name: "removeRow", label: "删除卡片", params: [{ name: "index", type: "number", description: "卡片索引" }] },
      { name: "validate", label: "校验", description: "校验所有卡片数据", returns: "{ valid, message }" },
      {
        name: "setCellDisabled",
        label: "设置单元格禁用",
        params: [
          { name: "rowIndex", type: "number", description: "卡片索引（从 0 开始）" },
          { name: "fieldOrId", type: "string", description: "字段名或组件 ID" },
          { name: "disabled", type: "boolean", description: "true 禁用 / false 启用" }
        ]
      },
      {
        name: "setCellReadonly",
        label: "设置单元格只读",
        params: [
          { name: "rowIndex", type: "number", description: "卡片索引（从 0 开始）" },
          { name: "fieldOrId", type: "string", description: "字段名或组件 ID" },
          { name: "readonly", type: "boolean", description: "true 只读 / false 可编辑" }
        ]
      }
    ]
  },
  // 对话框（移动端弹层：默认不显示，显隐通过 JS 控制；标题/内容/按钮三个可拖拽区域）
  {
    type: "mobileDialog",
    label: "对话框",
    groupName: "布局组件",
    icon: "ep:chat-line-square",
    platform: ["mobile"],
    defaultSchema: {
      type: "mobileDialog",
      label: "对话框",
      icon: "ep:chat-line-square",
      // 注意：不设置 hidden 字段（不依赖画布隐藏状态），运行时默认不显示弹层，显隐完全由 JS 控制（open/close 或 api.setVisible）
      headerChildren: [],
      children: [],
      footerChildren: [],
      props: {
        title: "对话框",
        customTitle: false,
        customButtons: false,
        cancelText: "取消",
        confirmText: "确认",
        closeOnClickOverlay: false,
        width: "100%",
        height: "100%",
        bodyMaxHeight: "60vh"
      }
    },
    propConfigs: [
      {
        name: "title",
        label: "标题",
        type: "input",
        defaultValue: "对话框",
        tips: "默认标题区域显示的标题文本",
        show: (props: Record<string, any>) => props.customTitle !== true
      },
      {
        name: "customTitle",
        label: "自定义标题",
        type: "switch",
        defaultValue: false,
        tips: "开启后标题区域变为可拖拽区域（拖入的组件替换默认标题），关闭时显示默认标题（左上角返回图标 + 居中标题）"
      },
      {
        name: "customButtons",
        label: "自定义按钮",
        type: "switch",
        defaultValue: false,
        tips: "开启后按钮区域变为可拖拽区域（拖入的组件替换默认按钮），关闭时显示默认的取消/确认按钮（占一行）"
      },
      { name: "cancelText", label: "取消按钮文字", type: "input", defaultValue: "取消", show: p => p.customButtons !== true },
      { name: "confirmText", label: "确认按钮文字", type: "input", defaultValue: "确认", show: p => p.customButtons !== true },
      {
        name: "closeOnClickOverlay",
        label: "点击遮罩关闭",
        type: "switch",
        defaultValue: false,
        tips: "默认关闭：对话框显隐完全由 JS 控制（api.callMethod open/close）"
      },
      {
        name: "width",
        label: "宽度",
        type: "input",
        defaultValue: "100%",
        placeholder: "如 100%、80% 或 400px",
        tips: "默认占满整个屏幕宽度，可按需修改（百分比或 px），非全屏时弹窗居中显示"
      },
      {
        name: "height",
        label: "高度",
        type: "input",
        defaultValue: "100%",
        placeholder: "如 100%、80% 或 600px",
        tips: "默认占满整个屏幕高度，可按需修改（百分比或 px），非全屏时弹窗居中显示"
      },
      {
        name: "bodyMaxHeight",
        label: "内容区最大高度",
        type: "input",
        defaultValue: "60vh",
        placeholder: "如 60vh 或 400px，留空不限制",
        tips: "非全屏时内容区超过该高度显示滚动条；全屏模式下内容区自动占满剩余空间"
      }
    ],
    eventConfigs: [
      { name: "open", label: "打开时", description: "对话框打开时触发", params: [] },
      { name: "close", label: "关闭时", description: "对话框关闭时触发", params: [] },
      { name: "back", label: "返回", description: "点击标题区返回图标时触发（默认同时关闭对话框）", params: [] },
      { name: "cancel", label: "取消", description: "点击取消按钮时触发（默认同时关闭对话框）", params: [] },
      {
        name: "confirm",
        label: "确认",
        description: "点击确认按钮时触发（不自动关闭，可在事件中调用 api.callMethod 关闭）",
        params: []
      }
    ],
    methods: [
      { name: "open", label: "打开对话框", description: "显示对话框" },
      { name: "close", label: "关闭对话框", description: "隐藏对话框" }
    ]
  },
  // 业务列表（移动端变体）：卡片列表形态，与 PC 端 bizTable 同名并存
  {
    type: "bizTable",
    label: "业务列表",
    groupName: "业务组件",
    icon: "ep:tickets",
    platform: ["mobile"],
    defaultSchema: {
      type: "bizTable",
      label: "业务列表",
      icon: "ep:tickets",
      props: {
        businessId: "",
        workflowId: "",
        editWorkflowId: "",
        deleteWorkflowId: "",
        createFormTitle: "",
        pageSize: 20,
        fields: [],
        relationField: ""
      },
      // 底部操作条插槽：默认预置「新增」「编辑」「删除」三个按钮子组件。
      // 子组件在画布中可点选，其文字/类型与事件均在属性面板按「按钮」物料配置；
      // 事件代码用 containerComponentId 引用所属业务列表（拖拽生成时才确定的容器 ID）
      headerChildren: [
        {
          type: "button",
          // 占位 ID：拖入画布时由 assignChildIds/reassignIds 分配真实 ID
          id: "",
          label: "新增",
          icon: "ep:pointer",
          input: false,
          props: {
            text: "新增",
            type: "primary",
            size: "default",
            plain: true,
            round: true,
            disabled: false
          },
          events: {
            click: {
              type: "function",
              params: {
                code: `// 跳转所属业务的新增页（containerComponentId 为业务列表组件ID）
api.callMethod(containerComponentId, "openCreateForm");`
              }
            }
          },
          lifecycleEvents: {
            mounted: {
              type: "function",
              params: {
                code: `// 无发起权限时置灰本按钮（动态权限码：biz:data:{业务ID}:start）
const allow = api.callMethod(containerComponentId, "hasPerm", "start");
api.setDisabled(componentId, !allow);`
              }
            }
          }
        },
        {
          type: "button",
          id: "",
          label: "编辑",
          icon: "ep:pointer",
          input: false,
          props: {
            text: "编辑",
            type: "warning",
            size: "default",
            plain: true,
            round: true,
            disabled: false
          },
          events: {
            click: {
              type: "function",
              params: {
                code: `// 对选中数据发起编辑流程（containerComponentId 为业务列表组件ID）
// 取行口径：多选模式需勾选一条，单选模式需先点选一行，未选中/未配编辑工作流时由列表提示
api.callMethod(containerComponentId, "openEditForm");`
              }
            }
          },
          lifecycleEvents: {
            mounted: {
              type: "function",
              params: {
                code: `// 无流程编辑权限时置灰本按钮（动态权限码：biz:data:{业务ID}:flowEdit）
const allow = api.callMethod(containerComponentId, "hasPerm", "flowEdit");
api.setDisabled(componentId, !allow);`
              }
            }
          }
        },
        {
          type: "button",
          id: "",
          label: "删除",
          icon: "ep:pointer",
          input: false,
          props: {
            text: "删除",
            type: "danger",
            size: "default",
            plain: true,
            round: true,
            disabled: false
          },
          events: {
            click: {
              type: "function",
              params: {
                code: `// 对选中数据发起删除流程（containerComponentId 为业务列表组件ID）
// 取行口径：多选模式需勾选一条，单选模式需先点选一行，未选中/未配删除工作流时由列表提示
api.callMethod(containerComponentId, "openDeleteFlow");`
              }
            }
          },
          lifecycleEvents: {
            mounted: {
              type: "function",
              params: {
                code: `// 无删除权限时置灰本按钮（动态权限码：biz:data:{业务ID}:delete）
const allow = api.callMethod(containerComponentId, "hasPerm", "delete");
api.setDisabled(componentId, !allow);`
              }
            }
          }
        }
      ]
    },
    propConfigs: [
      {
        name: "businessId",
        label: "所属业务",
        type: "biz-select",
        tips: "卡片字段与表单字段取自该业务主模型的字段配置",
        validate: value => (!value ? "请选择业务" : null)
      },
      {
        name: "queryPlanId",
        label: "查询方案",
        type: "biz-query-plan-select",
        queryPlanScene: "LIST",
        tips: "绑定「列表」场景查询方案后按方案取数；脚本方案未声明 keyword 时隐藏关键词搜索，总数不可信时以满页判断是否继续加载；留空按模型默认查询"
      },
      {
        name: "workflowId",
        label: "绑定工作流",
        type: "biz-workflow-select",
        tips: "绑定后新增页渲染流程起始节点视图，保存时自动发起流程；留空则按模型字段自动生成表单"
      },
      {
        name: "editWorkflowId",
        label: "编辑工作流",
        type: "biz-workflow-select",
        placeholder: "绑定后对选中数据发起编辑流程，留空则不支持流程编辑",
        tips: "绑定后可用 openEditForm 对选中数据发起编辑流程（提交即落库、走审批）；留空则不支持流程编辑"
      },
      {
        name: "deleteWorkflowId",
        label: "删除工作流",
        type: "biz-workflow-select",
        placeholder: "绑定后对选中数据发起删除流程，留空则不支持删除",
        tips: "绑定后可用 openDeleteFlow 对选中数据发起删除流程（审批通过后删除数据）；留空则不支持删除"
      },
      { name: "createFormTitle", label: "新增页标题", type: "biz-create-form-title" },
      {
        name: "detailView",
        label: "详情视图",
        type: "biz-view-select",
        tips: "打开详情页时展示的表单视图（查看人未参与流程时使用；参与人展示其最近处理节点的视图）",
        validate: value => (!value || !value.code ? "请选择详情视图" : null)
      },
      { name: "pageSize", label: "每页条数", type: "number", defaultValue: 20, min: 5, max: 200, step: 5 },
      {
        name: "fields",
        label: "卡片字段",
        type: "field-config",
        fieldSource: "bizTable",
        addLabel: "+ 添加字段",
        tips: "卡片上展示的行字段，留空时默认展示模型全部非内置字段"
      },
      {
        name: "relationField",
        label: "关联主表字段",
        type: "biz-relation-field",
        placeholder: "如 order_id（本列表字段键）",
        tips: "把列表放在表单内做「关联列表」时填写：运行时平台自动注入「该字段 = 当前表单记录ID」，只读展示且脚本无法绕过；新增态没有记录ID时不注入。候选为可筛选的内置列与模型字段"
      }
    ],
    methods: [
      {
        name: "openCreateForm",
        label: "打开新增表单",
        description: "校验业务停用与发起权限后跳转业务新增页（/bizForm）",
        returns: "void"
      },
      {
        name: "openEditForm",
        label: "打开编辑表单（流程编辑）",
        description:
          "对选中数据发起编辑流程：校验业务停用、编辑工作流配置、流程编辑权限后，跳转带数据的编辑页；提交即落库并进入审批",
        returns: "void"
      },
      {
        name: "openDeleteFlow",
        label: "发起删除流程",
        description:
          "对指定行发起删除流程：校验业务停用、删除工作流配置、删除权限与在途流程后，跳转删除申请页；审批通过后才删除数据",
        returns: "void"
      },
      {
        name: "hasPerm",
        label: "查询业务权限",
        description: "查询当前绑定业务的动态权限码 biz:data:{businessId}:{type} 是否命中，type：page（列表查询）/ get（详情查看）/ start（发起流程）/ flowEdit（发起编辑流程）/ delete（发起删除流程）",
        params: [{ name: "type", type: "string", description: "权限点类型：page（列表查询）/ get（详情查看）/ start（发起流程）/ flowEdit（发起编辑流程）/ delete（发起删除流程）" }],
        returns: "boolean"
      },
      {
        name: "getRows",
        label: "获取已加载数据",
        description: "获取列表已加载的全部行数据（移动端无多选列）",
        returns: "any[]"
      },
      {
        name: "refresh",
        label: "刷新列表",
        description: "清空已加载数据并重新加载第一页",
        returns: "void"
      }
    ]
  }
];
