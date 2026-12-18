/**
 * 图表组件配置
 * 定义所有 ECharts 图表类组件的注册配置
 */

import type { ComponentConfigModel, PropConfigItem } from "../types";
import { requireNonEmpty } from "../utils/propValidation";

// ========== 数据源配置辅助函数 ==========

/** X轴/副数据 数据源选择配置 */
function xAxisDataSourceConfigs(label: string, defaultData: any[], tips?: string): PropConfigItem[] {
  return [
    {
      name: "xAxisDataSource",
      label: `${label}来源`,
      type: "select",
      defaultValue: "static",
      options: [
        { label: "静态数据", value: "static" },
        { label: "接口数据", value: "api" }
      ]
    },
    {
      name: "xAxisData",
      label,
      type: "json",
      defaultValue: defaultData,
      ...(tips ? { tips } : {}),
      show: props => props.xAxisDataSource !== "api"
    },
    {
      name: "xAxisDataApiId",
      label: `${label}接口`,
      type: "api-select",
      defaultValue: "",
      validate: requireNonEmpty(`请选择${label}接口`),
      show: props => props.xAxisDataSource === "api"
    },
    {
      name: "xAxisDataApiField",
      label: `${label}字段`,
      type: "data-field",
      defaultValue: "",
      placeholder: "留空表示整个响应数据",
      tips: "从接口响应 JSON 中按路径提取数据，用 . 分隔层级；留空则使用整个响应数据。点击左侧刷新按钮可自动获取接口字段列表",
      dataFieldApiIdProp: "xAxisDataApiId",
      show: props => props.xAxisDataSource === "api"
    }
  ];
}

/** 系列/主数据 数据源选择配置 */
function seriesDataSourceConfigs(defaultData: any[], tips?: string): PropConfigItem[] {
  return [
    {
      name: "seriesDataSource",
      label: "系列数据来源",
      type: "select",
      defaultValue: "static",
      options: [
        { label: "静态数据", value: "static" },
        { label: "接口数据", value: "api" }
      ]
    },
    {
      name: "seriesData",
      label: "系列数据",
      type: "json",
      defaultValue: defaultData,
      ...(tips ? { tips } : {}),
      show: props => props.seriesDataSource !== "api"
    },
    {
      name: "seriesDataApiId",
      label: "系列数据接口",
      type: "api-select",
      defaultValue: "",
      validate: requireNonEmpty("请选择系列数据接口"),
      show: props => props.seriesDataSource === "api"
    },
    {
      name: "seriesDataApiField",
      label: "系列数据字段",
      type: "data-field",
      defaultValue: "",
      placeholder: "留空表示整个响应数据",
      tips: "从接口响应 JSON 中按路径提取数据，用 . 分隔层级。点击左侧刷新按钮可自动获取接口字段列表",
      dataFieldApiIdProp: "seriesDataApiId",
      show: props => props.seriesDataSource === "api"
    }
  ];
}

/** 单字段图表（仅有系列数据）的数据源配置 */
function singleFieldDataSourceConfigs(defaultData: any[], tips?: string): PropConfigItem[] {
  return [...seriesDataSourceConfigs(defaultData, tips)];
}

/** 图表组件共用的 methods 配置 */
const chartMethods: ComponentConfigModel["methods"] = [
  {
    name: "fetchData",
    label: "获取数据",
    description: "根据数据源配置从接口获取数据或读取静态数据，更新主数据和副数据",
    returns: "Promise<any>"
  },
  {
    name: "getData",
    label: "获取当前数据",
    description: "返回当前主数据和副数据的快照",
    returns: "Promise<any>"
  },
  {
    name: "setData",
    label: "设置数据",
    description: "更新主数据和/或副数据，自动触发图表重新渲染",
    params: [{ name: "data", type: "any", description: "要更新的主数据数组和/或副数据数组" }]
  },
  {
    name: "setLoading",
    label: "设置加载状态",
    description: "手动设置图表组件的加载状态，显示或隐藏 loading 遮罩",
    params: [{ name: "loading", type: "boolean", description: "true 显示加载，false 隐藏加载" }]
  },
  {
    name: "getLoading",
    label: "获取加载状态",
    description: "获取当前图表组件的加载状态",
    returns: "boolean"
  }
];

/** 标题位置配置（所有图表共用，紧跟 title 字段之后） */
function titlePositionConfigs(): PropConfigItem[] {
  return [
    {
      name: "titleAlign",
      label: "标题位置",
      type: "select",
      defaultValue: "center",
      options: [
        { label: "靠左", value: "left" },
        { label: "居中", value: "center" },
        { label: "靠右", value: "right" }
      ]
    },
    {
      name: "titlePositionMode",
      label: "标题定位模式",
      type: "select",
      defaultValue: "align",
      options: [
        { label: "对齐", value: "align" },
        { label: "自定义悬浮", value: "custom" }
      ]
    },
    {
      name: "titleLeft",
      label: "标题X位置(%)",
      type: "number",
      defaultValue: 0,
      min: 0,
      max: 100,
      show: props => props.titlePositionMode === "custom",
      tips: "标题距离图表左上角的水平方向百分比位置"
    },
    {
      name: "titleTop",
      label: "标题Y位置(%)",
      type: "number",
      defaultValue: 0,
      min: 0,
      max: 100,
      show: props => props.titlePositionMode === "custom",
      tips: "标题距离图表左上角的垂直方向百分比位置"
    }
  ];
}

// ========== 图表组件注册 ==========

export const chartComponents: ComponentConfigModel[] = [
  // 折线图
  {
    type: "lineChart",
    label: "折线图",
    groupName: "图表组件",
    icon: "carbon:chart-line",
    platform: ["pc", "mobile"],
    isContainer: false,
    defaultSchema: {
      type: "lineChart",
      label: "折线图",
      icon: "carbon:chart-line",
      props: {
        title: "折线图",
        xAxisDataSource: "static",
        xAxisData: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
        smooth: false,
        showArea: false,
        step: "",
        showSymbol: true,
        symbol: "circle",
        symbolSize: 8,
        lineWidth: 2,
        lineType: "solid",
        xAxisType: "category",
        yAxisScale: false,
        showLabel: false,
        labelPosition: "top",
        showMarkPoint: false,
        showMarkLine: false,
        showDataZoom: false,
        showLegend: false,
        seriesConfig: JSON.stringify([
          {
            name: "系列1",
            dataSource: "static",
            data: [120, 200, 150, 80, 70, 110, 130],
            apiField: "",
            color: "#000000",
            type: "follow",
            stack: "",
            yAxisIndex: 0
          }
        ]),
        enableDualYAxis: false,
        yAxisName: "",
        yAxis2Name: "",
        yAxis2Scale: false,
        yAxisMinConfig: { type: "auto", value: null, code: "" },
        yAxisMaxConfig: { type: "auto", value: null, code: "" },
        yAxis2MinConfig: { type: "auto", value: null, code: "" },
        yAxis2MaxConfig: { type: "auto", value: null, code: "" },
        width: "100%",
        height: "",
        customOption: {},
        titleAlign: "center",
        titlePositionMode: "align",
        titleLeft: 0,
        titleTop: 0
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "折线图" },
      ...titlePositionConfigs(),
      ...xAxisDataSourceConfigs("X轴数据", ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]),
      {
        name: "seriesConfig",
        label: "系列配置",
        type: "series-config",
        defaultValue: JSON.stringify([
          {
            name: "系列1",
            dataSource: "static",
            data: [120, 200, 150, 80, 70, 110, 130],
            apiField: "",
            color: "#000000",
            type: "follow",
            stack: "",
            yAxisIndex: 0
          }
        ]),
        tips: "配置多个数据系列，每个系列可独立设置数据来源（静态/接口）、系列名称、数据、颜色和堆叠"
      },
      { name: "smooth", label: "平滑曲线", type: "switch", defaultValue: false },
      { name: "showArea", label: "填充区域", type: "switch", defaultValue: false },
      {
        name: "step",
        label: "阶梯线",
        type: "select",
        defaultValue: "",
        options: [
          { label: "无", value: "" },
          { label: "起始", value: "start" },
          { label: "中间", value: "middle" },
          { label: "结束", value: "end" }
        ]
      },
      { name: "showSymbol", label: "显示标记", type: "switch", defaultValue: true },
      {
        name: "symbol",
        label: "标记类型",
        type: "select",
        defaultValue: "circle",
        options: [
          { label: "圆形", value: "circle" },
          { label: "矩形", value: "rect" },
          { label: "菱形", value: "diamond" },
          { label: "三角形", value: "triangle" },
          { label: "无", value: "none" }
        ]
      },
      { name: "symbolSize", label: "标记大小", type: "number", defaultValue: 8, min: 1, max: 50 },
      { name: "lineWidth", label: "线条宽度", type: "number", defaultValue: 2, min: 1, max: 10 },
      {
        name: "lineType",
        label: "线条类型",
        type: "select",
        defaultValue: "solid",
        options: [
          { label: "实线", value: "solid" },
          { label: "虚线", value: "dashed" },
          { label: "点线", value: "dotted" }
        ]
      },
      {
        name: "xAxisType",
        label: "X轴类型",
        type: "select",
        defaultValue: "category",
        options: [
          { label: "类目轴", value: "category" },
          { label: "数值轴", value: "value" },
          { label: "时间轴", value: "time" }
        ]
      },
      { name: "yAxisScale", label: "Y轴自适应", type: "switch", defaultValue: false },
      { name: "showLabel", label: "显示标签", type: "switch", defaultValue: false },
      {
        name: "labelPosition",
        label: "标签位置",
        type: "select",
        defaultValue: "top",
        options: [
          { label: "上方", value: "top" },
          { label: "左侧", value: "left" },
          { label: "右侧", value: "right" },
          { label: "下方", value: "bottom" }
        ],
        show: props => props.showLabel === true
      },
      { name: "showMarkPoint", label: "标记点", type: "switch", defaultValue: false },
      { name: "showMarkLine", label: "标记线", type: "switch", defaultValue: false },
      { name: "showDataZoom", label: "数据缩放", type: "switch", defaultValue: false },
      { name: "showLegend", label: "显示图例", type: "switch", defaultValue: false },
      { name: "width", label: "宽度", type: "input", defaultValue: "100%" },
      { name: "height", label: "高度", type: "input", defaultValue: "400px" },
      {
        name: "enableDualYAxis",
        label: "双Y轴",
        type: "switch",
        defaultValue: false
      },
      {
        name: "yAxisName",
        label: "左Y轴名称",
        type: "input",
        defaultValue: "",
        show: (props: Record<string, any>) => props.enableDualYAxis === true
      },
      {
        name: "yAxis2Name",
        label: "右Y轴名称",
        type: "input",
        defaultValue: "",
        show: (props: Record<string, any>) => props.enableDualYAxis === true
      },
      {
        name: "yAxis2Scale",
        label: "右Y轴自适应",
        type: "switch",
        defaultValue: false,
        show: (props: Record<string, any>) => props.enableDualYAxis === true
      },
      {
        name: "yAxisMinConfig",
        label: "左Y轴下限",
        type: "y-axis-limit",
        defaultValue: { type: "auto", value: null, code: "" },
        axisIndex: 0,
        limitType: "min",
        tips: "设置左Y轴的最小值。自动：由 ECharts 自动计算；固定值：指定数值；函数：动态计算，参数为图表上下文 ctx"
      },
      {
        name: "yAxisMaxConfig",
        label: "左Y轴上限",
        type: "y-axis-limit",
        defaultValue: { type: "auto", value: null, code: "" },
        axisIndex: 0,
        limitType: "max",
        tips: "设置左Y轴的最大值。自动：由 ECharts 自动计算；固定值：指定数值；函数：动态计算，参数为图表上下文 ctx"
      },
      {
        name: "yAxis2MinConfig",
        label: "右Y轴下限",
        type: "y-axis-limit",
        defaultValue: { type: "auto", value: null, code: "" },
        axisIndex: 1,
        limitType: "min",
        show: (props: Record<string, any>) => props.enableDualYAxis === true,
        tips: "设置右Y轴的最小值。自动：由 ECharts 自动计算；固定值：指定数值；函数：动态计算，参数为图表上下文 ctx"
      },
      {
        name: "yAxis2MaxConfig",
        label: "右Y轴上限",
        type: "y-axis-limit",
        defaultValue: { type: "auto", value: null, code: "" },
        axisIndex: 1,
        limitType: "max",
        show: (props: Record<string, any>) => props.enableDualYAxis === true,
        tips: "设置右Y轴的最大值。自动：由 ECharts 自动计算；固定值：指定数值；函数：动态计算，参数为图表上下文 ctx"
      },
      {
        name: "customOption",
        label: "高级配置",
        type: "json",
        defaultValue: {},
        tips: '直接编写 ECharts option 的 JSON 配置，会与默认配置深度合并，可覆盖任何默认设置。\n\n示例（多系列）：\n{"series":[{"name":"系列1","data":[100,200]},{"name":"系列2","data":[150,250]}]}'
      },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "chartClick",
        label: "图表点击",
        description: "点击图表数据点时触发",
        params: [{ name: "params", type: "object", description: "ECharts 点击参数，包含 name、value、seriesName、dataIndex 等" }]
      },
      {
        name: "legendSelectChanged",
        label: "图例切换",
        description: "切换图例显示/隐藏时触发",
        params: [{ name: "params", type: "object", description: "图例切换参数，包含 name、selected 等" }]
      },
      {
        name: "dataZoom",
        label: "数据缩放",
        description: "数据缩放范围变化时触发",
        params: [{ name: "params", type: "object", description: "数据缩放参数，包含 start、end 等" }]
      }
    ],
    methods: chartMethods
  },
  // 柱状图
  {
    type: "barChart",
    label: "柱状图",
    groupName: "图表组件",
    icon: "carbon:chart-cluster-bar",
    platform: ["pc", "mobile"],
    isContainer: false,
    defaultSchema: {
      type: "barChart",
      label: "柱状图",
      icon: "carbon:chart-cluster-bar",
      props: {
        title: "柱状图",
        xAxisDataSource: "static",
        xAxisData: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
        horizontal: false,
        barWidth: "auto",
        borderRadius: 0,
        showLabel: false,
        labelPosition: "top",
        showMarkPoint: false,
        showMarkLine: false,
        showDataZoom: false,
        showLegend: false,
        yAxisScale: false,
        seriesConfig: JSON.stringify([
          {
            name: "系列1",
            dataSource: "static",
            data: [120, 200, 150, 80, 70, 110, 130],
            apiField: "",
            color: "#1890ff",
            type: "follow",
            stack: "",
            yAxisIndex: 0
          }
        ]),
        enableDualYAxis: false,
        yAxisName: "",
        yAxis2Name: "",
        yAxis2Scale: false,
        yAxisMinConfig: { type: "auto", value: null, code: "" },
        yAxisMaxConfig: { type: "auto", value: null, code: "" },
        yAxis2MinConfig: { type: "auto", value: null, code: "" },
        yAxis2MaxConfig: { type: "auto", value: null, code: "" },
        width: "100%",
        height: "",
        customOption: {},
        titleAlign: "center",
        titlePositionMode: "align",
        titleLeft: 0,
        titleTop: 0
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "柱状图" },
      ...titlePositionConfigs(),
      ...xAxisDataSourceConfigs("X轴数据", ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]),
      {
        name: "seriesConfig",
        label: "系列配置",
        type: "series-config",
        defaultValue: JSON.stringify([
          {
            name: "系列1",
            dataSource: "static",
            data: [120, 200, 150, 80, 70, 110, 130],
            apiField: "",
            color: "#1890ff",
            type: "follow",
            stack: "",
            yAxisIndex: 0
          }
        ]),
        tips: "配置多个数据系列，每个系列可独立设置数据来源（静态/接口）、系列名称、数据、颜色和堆叠"
      },
      { name: "horizontal", label: "水平方向", type: "switch", defaultValue: false },
      {
        name: "barWidth",
        label: "柱宽",
        type: "select",
        defaultValue: "auto",
        options: [
          { label: "自动", value: "auto" },
          { label: "10", value: "10" },
          { label: "20", value: "20" },
          { label: "30", value: "30" },
          { label: "40", value: "40" },
          { label: "50", value: "50" }
        ]
      },
      { name: "borderRadius", label: "圆角", type: "number", defaultValue: 0, min: 0, max: 50 },
      { name: "showLabel", label: "显示标签", type: "switch", defaultValue: false },
      {
        name: "labelPosition",
        label: "标签位置",
        type: "select",
        defaultValue: "top",
        options: [
          { label: "上方", value: "top" },
          { label: "左侧", value: "left" },
          { label: "右侧", value: "right" },
          { label: "下方", value: "bottom" },
          { label: "内部", value: "inside" }
        ],
        show: props => props.showLabel === true
      },
      { name: "showMarkPoint", label: "标记点", type: "switch", defaultValue: false },
      { name: "showMarkLine", label: "标记线", type: "switch", defaultValue: false },
      { name: "showDataZoom", label: "数据缩放", type: "switch", defaultValue: false },
      { name: "showLegend", label: "显示图例", type: "switch", defaultValue: false },
      { name: "yAxisScale", label: "Y轴自适应", type: "switch", defaultValue: false },
      { name: "width", label: "宽度", type: "input", defaultValue: "100%" },
      { name: "height", label: "高度", type: "input", defaultValue: "400px" },
      {
        name: "enableDualYAxis",
        label: "双Y轴",
        type: "switch",
        defaultValue: false
      },
      {
        name: "yAxisName",
        label: "左Y轴名称",
        type: "input",
        defaultValue: "",
        show: (props: Record<string, any>) => props.enableDualYAxis === true
      },
      {
        name: "yAxis2Name",
        label: "右Y轴名称",
        type: "input",
        defaultValue: "",
        show: (props: Record<string, any>) => props.enableDualYAxis === true
      },
      {
        name: "yAxis2Scale",
        label: "右Y轴自适应",
        type: "switch",
        defaultValue: false,
        show: (props: Record<string, any>) => props.enableDualYAxis === true
      },
      {
        name: "yAxisMinConfig",
        label: "左Y轴下限",
        type: "y-axis-limit",
        defaultValue: { type: "auto", value: null, code: "" },
        axisIndex: 0,
        limitType: "min",
        tips: "设置左Y轴的最小值。自动：由 ECharts 自动计算；固定值：指定数值；函数：动态计算，参数为图表上下文 ctx"
      },
      {
        name: "yAxisMaxConfig",
        label: "左Y轴上限",
        type: "y-axis-limit",
        defaultValue: { type: "auto", value: null, code: "" },
        axisIndex: 0,
        limitType: "max",
        tips: "设置左Y轴的最大值。自动：由 ECharts 自动计算；固定值：指定数值；函数：动态计算，参数为图表上下文 ctx"
      },
      {
        name: "yAxis2MinConfig",
        label: "右Y轴下限",
        type: "y-axis-limit",
        defaultValue: { type: "auto", value: null, code: "" },
        axisIndex: 1,
        limitType: "min",
        show: (props: Record<string, any>) => props.enableDualYAxis === true,
        tips: "设置右Y轴的最小值。自动：由 ECharts 自动计算；固定值：指定数值；函数：动态计算，参数为图表上下文 ctx"
      },
      {
        name: "yAxis2MaxConfig",
        label: "右Y轴上限",
        type: "y-axis-limit",
        defaultValue: { type: "auto", value: null, code: "" },
        axisIndex: 1,
        limitType: "max",
        show: (props: Record<string, any>) => props.enableDualYAxis === true,
        tips: "设置右Y轴的最大值。自动：由 ECharts 自动计算；固定值：指定数值；函数：动态计算，参数为图表上下文 ctx"
      },
      {
        name: "customOption",
        label: "高级配置",
        type: "json",
        defaultValue: {},
        tips: '直接编写 ECharts option 的 JSON 配置，会与默认配置深度合并，可覆盖任何默认设置。\n\n示例（多系列）：\n{"series":[{"name":"系列1","data":[100,200]},{"name":"系列2","data":[150,250]}]}'
      },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "chartClick",
        label: "图表点击",
        description: "点击图表数据点时触发",
        params: [{ name: "params", type: "object", description: "ECharts 点击参数，包含 name、value、seriesName、dataIndex 等" }]
      },
      {
        name: "legendSelectChanged",
        label: "图例切换",
        description: "切换图例显示/隐藏时触发",
        params: [{ name: "params", type: "object", description: "图例切换参数，包含 name、selected 等" }]
      },
      {
        name: "dataZoom",
        label: "数据缩放",
        description: "数据缩放范围变化时触发",
        params: [{ name: "params", type: "object", description: "数据缩放参数，包含 start、end 等" }]
      }
    ],
    methods: chartMethods
  },
  // 饼图
  {
    type: "pieChart",
    label: "饼图",
    groupName: "图表组件",
    icon: "ep:pie-chart",
    platform: ["pc", "mobile"],
    isContainer: false,
    defaultSchema: {
      type: "pieChart",
      label: "饼图",
      icon: "ep:pie-chart",
      props: {
        title: "饼图",
        seriesDataSource: "static",
        seriesData: [
          { name: "类别1", value: 335 },
          { name: "类别2", value: 310 },
          { name: "类别3", value: 234 },
          { name: "类别4", value: 135 },
          { name: "类别5", value: 1548 }
        ],
        roseType: false,
        innerRadius: 0,
        outerRadius: 65,
        showLabel: true,
        labelPosition: "outside",
        showLabelLine: true,
        showLegend: true,
        legendPosition: "bottom",
        emphasisScale: true,
        width: "100%",
        height: "",
        customOption: {},
        titleAlign: "center",
        titlePositionMode: "align",
        titleLeft: 0,
        titleTop: 0
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "饼图" },
      ...titlePositionConfigs(),
      ...singleFieldDataSourceConfigs(
        [
          { name: "类别1", value: 335 },
          { name: "类别2", value: 310 }
        ],
        "格式: [{name, value}]"
      ),
      { name: "roseType", label: "南丁格尔玫瑰图", type: "switch", defaultValue: false },
      { name: "innerRadius", label: "内半径(%)", type: "number", defaultValue: 0, min: 0, max: 50 },
      { name: "outerRadius", label: "外半径(%)", type: "number", defaultValue: 65, min: 50, max: 100 },
      { name: "showLabel", label: "显示标签", type: "switch", defaultValue: true },
      {
        name: "labelPosition",
        label: "标签位置",
        type: "select",
        defaultValue: "outside",
        options: [
          { label: "外部", value: "outside" },
          { label: "内部", value: "inside" },
          { label: "中心", value: "center" }
        ],
        show: props => props.showLabel === true
      },
      { name: "showLabelLine", label: "显示标签线", type: "switch", defaultValue: true },
      { name: "showLegend", label: "显示图例", type: "switch", defaultValue: true },
      {
        name: "legendPosition",
        label: "图例位置",
        type: "select",
        defaultValue: "bottom",
        options: [
          { label: "上方", value: "top" },
          { label: "下方", value: "bottom" },
          { label: "左侧", value: "left" },
          { label: "右侧", value: "right" }
        ],
        show: props => props.showLegend === true
      },
      { name: "emphasisScale", label: "高亮放大", type: "switch", defaultValue: true },
      { name: "width", label: "宽度", type: "input", defaultValue: "100%" },
      { name: "height", label: "高度", type: "input", defaultValue: "400px" },
      {
        name: "customOption",
        label: "高级配置",
        type: "json",
        defaultValue: {},
        tips: '直接编写 ECharts option 的 JSON 配置，会与默认配置深度合并，可覆盖任何默认设置。\n\n示例（多系列）：\n{"series":[{"name":"系列1","data":[100,200]},{"name":"系列2","data":[150,250]}]}'
      },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "chartClick",
        label: "图表点击",
        description: "点击饼图扇区时触发",
        params: [{ name: "params", type: "object", description: "ECharts 点击参数，包含 name、value、seriesName、dataIndex 等" }]
      },
      {
        name: "legendSelectChanged",
        label: "图例切换",
        description: "切换图例显示/隐藏时触发",
        params: [{ name: "params", type: "object", description: "图例切换参数，包含 name、selected 等" }]
      }
    ],
    methods: chartMethods
  },
  // 散点图
  {
    type: "scatterChart",
    label: "散点图",
    groupName: "图表组件",
    icon: "carbon:chart-scatter",
    platform: ["pc", "mobile"],
    isContainer: false,
    defaultSchema: {
      type: "scatterChart",
      label: "散点图",
      icon: "carbon:chart-scatter",
      props: {
        title: "散点图",
        seriesDataSource: "static",
        seriesData: [
          [10, 8.04],
          [8, 6.95],
          [13, 7.58],
          [9, 8.81],
          [11, 8.33],
          [14, 9.96],
          [6, 7.24],
          [4, 4.26],
          [12, 10.84],
          [7, 4.82]
        ],
        symbolSize: 10,
        symbol: "circle",
        showLabel: false,
        pointColor: "",
        opacity: 1,
        showMarkLine: false,
        showDataZoom: false,
        showLegend: false,
        xAxisName: "",
        yAxisName: "",
        width: "100%",
        height: "",
        customOption: {},
        titleAlign: "center",
        titlePositionMode: "align",
        titleLeft: 0,
        titleTop: 0
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "散点图" },
      ...titlePositionConfigs(),
      ...singleFieldDataSourceConfigs(
        [
          [10, 8.04],
          [8, 6.95],
          [13, 7.58]
        ],
        "格式: [[x, y], ...]"
      ),
      { name: "symbolSize", label: "标记大小", type: "number", defaultValue: 10, min: 1, max: 100 },
      {
        name: "symbol",
        label: "标记形状",
        type: "select",
        defaultValue: "circle",
        options: [
          { label: "圆形", value: "circle" },
          { label: "矩形", value: "rect" },
          { label: "菱形", value: "diamond" },
          { label: "三角形", value: "triangle" },
          { label: "图钉", value: "pin" }
        ]
      },
      { name: "showLabel", label: "显示标签", type: "switch", defaultValue: false },
      { name: "pointColor", label: "散点颜色", type: "color", defaultValue: "" },
      { name: "opacity", label: "透明度", type: "slider", defaultValue: 1, min: 0, max: 1, step: 0.05 },
      { name: "showMarkLine", label: "标记线(均值)", type: "switch", defaultValue: false },
      { name: "showDataZoom", label: "数据缩放", type: "switch", defaultValue: false },
      { name: "showLegend", label: "显示图例", type: "switch", defaultValue: false },
      { name: "xAxisName", label: "X轴名称", type: "input", defaultValue: "" },
      { name: "yAxisName", label: "Y轴名称", type: "input", defaultValue: "" },
      { name: "width", label: "宽度", type: "input", defaultValue: "100%" },
      { name: "height", label: "高度", type: "input", defaultValue: "400px" },
      {
        name: "customOption",
        label: "高级配置",
        type: "json",
        defaultValue: {},
        tips: '直接编写 ECharts option 的 JSON 配置，会与默认配置深度合并，可覆盖任何默认设置。\n\n示例（多系列）：\n{"series":[{"name":"系列1","data":[100,200]},{"name":"系列2","data":[150,250]}]}'
      },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "chartClick",
        label: "图表点击",
        description: "点击图表数据点时触发",
        params: [{ name: "params", type: "object", description: "ECharts 点击参数，包含 name、value、seriesName、dataIndex 等" }]
      },
      {
        name: "legendSelectChanged",
        label: "图例切换",
        description: "切换图例显示/隐藏时触发",
        params: [{ name: "params", type: "object", description: "图例切换参数，包含 name、selected 等" }]
      },
      {
        name: "dataZoom",
        label: "数据缩放",
        description: "数据缩放范围变化时触发",
        params: [{ name: "params", type: "object", description: "数据缩放参数，包含 start、end 等" }]
      }
    ],
    methods: chartMethods
  },
  // K线图
  {
    type: "candlestickChart",
    label: "K线图",
    groupName: "图表组件",
    icon: "carbon:chart-candlestick",
    platform: ["pc", "mobile"],
    isContainer: false,
    defaultSchema: {
      type: "candlestickChart",
      label: "K线图",
      icon: "carbon:chart-candlestick",
      props: {
        title: "K线图",
        xAxisDataSource: "static",
        xAxisData: ["2024-01", "2024-02", "2024-03", "2024-04", "2024-05"],
        seriesDataSource: "static",
        seriesData: [
          [20, 34, 10, 38],
          [40, 35, 30, 50],
          [31, 38, 33, 44],
          [38, 15, 5, 42],
          [20, 30, 18, 35]
        ],
        showDataZoom: false,
        showMarkLine: false,
        showMA5: false,
        upColor: "",
        downColor: "",
        yAxisScale: true,
        width: "100%",
        height: "",
        customOption: {},
        titleAlign: "center",
        titlePositionMode: "align",
        titleLeft: 0,
        titleTop: 0
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "K线图" },
      ...titlePositionConfigs(),
      ...xAxisDataSourceConfigs("分类数据", ["2024-01", "2024-02", "2024-03"]),
      ...seriesDataSourceConfigs(
        [
          [20, 34, 10, 38],
          [40, 35, 30, 50]
        ],
        "格式: [[开盘, 收盘, 最低, 最高], ...]"
      ),
      { name: "showDataZoom", label: "数据缩放", type: "switch", defaultValue: false },
      { name: "showMarkLine", label: "标记线(均值)", type: "switch", defaultValue: false },
      { name: "showMA5", label: "MA5均线", type: "switch", defaultValue: false },
      { name: "upColor", label: "上涨颜色", type: "color", defaultValue: "" },
      { name: "downColor", label: "下跌颜色", type: "color", defaultValue: "" },
      { name: "yAxisScale", label: "Y轴自适应", type: "switch", defaultValue: true },
      { name: "width", label: "宽度", type: "input", defaultValue: "100%" },
      { name: "height", label: "高度", type: "input", defaultValue: "400px" },
      {
        name: "customOption",
        label: "高级配置",
        type: "json",
        defaultValue: {},
        tips: '直接编写 ECharts option 的 JSON 配置，会与默认配置深度合并，可覆盖任何默认设置。\n\n示例（多系列）：\n{"series":[{"name":"系列1","data":[100,200]},{"name":"系列2","data":[150,250]}]}'
      },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "chartClick",
        label: "图表点击",
        description: "点击K线数据时触发",
        params: [{ name: "params", type: "object", description: "ECharts 点击参数，包含 name、value、seriesName、dataIndex 等" }]
      },
      {
        name: "dataZoom",
        label: "数据缩放",
        description: "数据缩放范围变化时触发",
        params: [{ name: "params", type: "object", description: "数据缩放参数，包含 start、end 等" }]
      }
    ],
    methods: chartMethods
  },
  // 雷达图
  {
    type: "radarChart",
    label: "雷达图",
    groupName: "图表组件",
    icon: "carbon:chart-radar",
    platform: ["pc", "mobile"],
    isContainer: false,
    defaultSchema: {
      type: "radarChart",
      label: "雷达图",
      icon: "carbon:chart-radar",
      props: {
        title: "雷达图",
        xAxisDataSource: "static",
        xAxisData: [
          { name: "销售", max: 6500 },
          { name: "管理", max: 16000 },
          { name: "技术", max: 30000 },
          { name: "客服", max: 38000 },
          { name: "研发", max: 52000 },
          { name: "市场", max: 25000 }
        ],
        seriesDataSource: "static",
        seriesData: [
          { value: [4200, 3000, 20000, 35000, 50000, 18000], name: "预算" },
          { value: [5000, 14000, 28000, 26000, 42000, 21000], name: "实际" }
        ],
        showArea: false,
        radarShape: "polygon",
        showLegend: true,
        showLabel: false,
        symbol: "circle",
        symbolSize: 6,
        lineWidth: 2,
        width: "100%",
        height: "",
        customOption: {},
        titleAlign: "center",
        titlePositionMode: "align",
        titleLeft: 0,
        titleTop: 0
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "雷达图" },
      ...titlePositionConfigs(),
      ...xAxisDataSourceConfigs(
        "指标配置",
        [
          { name: "销售", max: 6500 },
          { name: "管理", max: 16000 }
        ],
        "格式: [{name, max}]"
      ),
      ...seriesDataSourceConfigs([{ value: [4200, 3000, 20000], name: "预算" }], "格式: [{value, name}]"),
      { name: "showArea", label: "填充区域", type: "switch", defaultValue: false },
      {
        name: "radarShape",
        label: "雷达形状",
        type: "select",
        defaultValue: "polygon",
        options: [
          { label: "多边形", value: "polygon" },
          { label: "圆形", value: "circle" }
        ]
      },
      { name: "showLegend", label: "显示图例", type: "switch", defaultValue: true },
      { name: "showLabel", label: "显示标签", type: "switch", defaultValue: false },
      {
        name: "symbol",
        label: "标记类型",
        type: "select",
        defaultValue: "circle",
        options: [
          { label: "圆形", value: "circle" },
          { label: "矩形", value: "rect" },
          { label: "菱形", value: "diamond" },
          { label: "三角形", value: "triangle" }
        ]
      },
      { name: "symbolSize", label: "标记大小", type: "number", defaultValue: 6, min: 1, max: 50 },
      { name: "lineWidth", label: "线条宽度", type: "number", defaultValue: 2, min: 1, max: 10 },
      { name: "width", label: "宽度", type: "input", defaultValue: "100%" },
      { name: "height", label: "高度", type: "input", defaultValue: "400px" },
      {
        name: "customOption",
        label: "高级配置",
        type: "json",
        defaultValue: {},
        tips: '直接编写 ECharts option 的 JSON 配置，会与默认配置深度合并，可覆盖任何默认设置。\n\n示例（多系列）：\n{"series":[{"name":"系列1","data":[100,200]},{"name":"系列2","data":[150,250]}]}'
      },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "chartClick",
        label: "图表点击",
        description: "点击饼图扇区时触发",
        params: [{ name: "params", type: "object", description: "ECharts 点击参数，包含 name、value、seriesName、dataIndex 等" }]
      },
      {
        name: "legendSelectChanged",
        label: "图例切换",
        description: "切换图例显示/隐藏时触发",
        params: [{ name: "params", type: "object", description: "图例切换参数，包含 name、selected 等" }]
      }
    ],
    methods: chartMethods
  },
  // 树图
  {
    type: "treeChart",
    label: "树图",
    groupName: "图表组件",
    icon: "carbon:decision-tree",
    platform: ["pc", "mobile"],
    isContainer: false,
    defaultSchema: {
      type: "treeChart",
      label: "树图",
      icon: "carbon:decision-tree",
      props: {
        title: "树图",
        seriesDataSource: "static",
        seriesData: [
          {
            name: "根节点",
            children: [
              { name: "子节点1", children: [{ name: "叶子1" }, { name: "叶子2" }] },
              { name: "子节点2", children: [{ name: "叶子3" }] }
            ]
          }
        ],
        orient: "LR",
        layout: "orthogonal",
        showLabel: true,
        expandAndCollapse: false,
        initialTreeDepth: -1,
        symbol: "circle",
        symbolSize: 10,
        width: "100%",
        height: "",
        customOption: {},
        titleAlign: "center",
        titlePositionMode: "align",
        titleLeft: 0,
        titleTop: 0
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "树图" },
      ...titlePositionConfigs(),
      ...singleFieldDataSourceConfigs([{ name: "根节点", children: [{ name: "子节点1" }] }], "格式: [{name, children?: [...]}]"),
      {
        name: "orient",
        label: "方向",
        type: "select",
        defaultValue: "LR",
        options: [
          { label: "从左到右", value: "LR" },
          { label: "从右到左", value: "RL" },
          { label: "从上到下", value: "TB" },
          { label: "从下到上", value: "BT" }
        ]
      },
      {
        name: "layout",
        label: "布局",
        type: "select",
        defaultValue: "orthogonal",
        options: [
          { label: "正交", value: "orthogonal" },
          { label: "径向", value: "radial" }
        ]
      },
      { name: "showLabel", label: "显示标签", type: "switch", defaultValue: true },
      { name: "expandAndCollapse", label: "展开收缩", type: "switch", defaultValue: false },
      { name: "initialTreeDepth", label: "初始深度(-1=全部)", type: "number", defaultValue: -1, min: -1, max: 20 },
      {
        name: "symbol",
        label: "标记类型",
        type: "select",
        defaultValue: "circle",
        options: [
          { label: "圆形", value: "circle" },
          { label: "矩形", value: "rect" },
          { label: "菱形", value: "diamond" },
          { label: "三角形", value: "triangle" },
          { label: "空心圆", value: "emptyCircle" }
        ]
      },
      { name: "symbolSize", label: "标记大小", type: "number", defaultValue: 10, min: 1, max: 50 },
      { name: "width", label: "宽度", type: "input", defaultValue: "100%" },
      { name: "height", label: "高度", type: "input", defaultValue: "400px" },
      {
        name: "customOption",
        label: "高级配置",
        type: "json",
        defaultValue: {},
        tips: '直接编写 ECharts option 的 JSON 配置，会与默认配置深度合并，可覆盖任何默认设置。\n\n示例（多系列）：\n{"series":[{"name":"系列1","data":[100,200]},{"name":"系列2","data":[150,250]}]}'
      },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "chartClick",
        label: "图表点击",
        description: "点击树图节点时触发",
        params: [{ name: "params", type: "object", description: "ECharts 点击参数，包含 name、value、seriesName、dataIndex 等" }]
      }
    ],
    methods: chartMethods
  },
  // 桑基图
  {
    type: "sankeyChart",
    label: "桑基图",
    groupName: "图表组件",
    icon: "mdi:chart-sankey-variant",
    platform: ["pc", "mobile"],
    isContainer: false,
    defaultSchema: {
      type: "sankeyChart",
      label: "桑基图",
      icon: "mdi:chart-sankey-variant",
      props: {
        title: "桑基图",
        seriesDataSource: "static",
        seriesData: [{ name: "a" }, { name: "b" }, { name: "c" }, { name: "d" }, { name: "e" }],
        xAxisDataSource: "static",
        xAxisData: [
          { source: "a", target: "b", value: 10 },
          { source: "a", target: "c", value: 5 },
          { source: "b", target: "d", value: 8 },
          { source: "c", target: "e", value: 3 }
        ],
        orient: "horizontal",
        nodeWidth: 20,
        nodeGap: 8,
        layoutIterations: 32,
        lineColor: "gradient",
        curveness: 0.5,
        showLabel: true,
        labelPosition: "left",
        width: "100%",
        height: "",
        customOption: {},
        titleAlign: "center",
        titlePositionMode: "align",
        titleLeft: 0,
        titleTop: 0
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "桑基图" },
      ...titlePositionConfigs(),
      // 节点数据 → seriesData (primary)
      {
        name: "seriesDataSource",
        label: "节点数据来源",
        type: "select",
        defaultValue: "static",
        options: [
          { label: "静态数据", value: "static" },
          { label: "接口数据", value: "api" }
        ]
      },
      {
        name: "seriesData",
        label: "节点数据",
        type: "json",
        defaultValue: [{ name: "a" }, { name: "b" }],
        tips: "格式: [{name}]",
        show: props => props.seriesDataSource !== "api"
      },
      {
        name: "seriesDataApiId",
        label: "节点数据接口",
        type: "api-select",
        defaultValue: "",
        validate: requireNonEmpty("请选择节点数据接口"),
        show: props => props.seriesDataSource === "api"
      },
      {
        name: "seriesDataApiField",
        label: "节点数据字段",
        type: "data-field",
        defaultValue: "",
        placeholder: "留空表示整个响应数据",
        tips: "从接口响应 JSON 中按路径提取数据，用 . 分隔层级。点击左侧刷新按钮可自动获取接口字段列表",
        dataFieldApiIdProp: "seriesDataApiId",
        show: props => props.seriesDataSource === "api"
      },
      // 连接数据 → xAxisData (secondary)
      {
        name: "xAxisDataSource",
        label: "连接数据来源",
        type: "select",
        defaultValue: "static",
        options: [
          { label: "静态数据", value: "static" },
          { label: "接口数据", value: "api" }
        ]
      },
      {
        name: "xAxisData",
        label: "连接数据",
        type: "json",
        defaultValue: [{ source: "a", target: "b", value: 10 }],
        tips: "格式: [{source, target, value}]",
        show: props => props.xAxisDataSource !== "api"
      },
      {
        name: "xAxisDataApiId",
        label: "连接数据接口",
        type: "api-select",
        defaultValue: "",
        validate: requireNonEmpty("请选择连接数据接口"),
        show: props => props.xAxisDataSource === "api"
      },
      {
        name: "xAxisDataApiField",
        label: "连接数据字段",
        type: "data-field",
        defaultValue: "",
        placeholder: "留空表示整个响应数据",
        tips: "从接口响应 JSON 中按路径提取数据，用 . 分隔层级。点击左侧刷新按钮可自动获取接口字段列表",
        dataFieldApiIdProp: "xAxisDataApiId",
        show: props => props.xAxisDataSource === "api"
      },
      {
        name: "orient",
        label: "方向",
        type: "select",
        defaultValue: "horizontal",
        options: [
          { label: "水平", value: "horizontal" },
          { label: "垂直", value: "vertical" }
        ]
      },
      { name: "nodeWidth", label: "节点宽度", type: "number", defaultValue: 20, min: 1, max: 100 },
      { name: "nodeGap", label: "节点间距", type: "number", defaultValue: 8, min: 0, max: 50 },
      { name: "layoutIterations", label: "布局迭代", type: "number", defaultValue: 32, min: 0, max: 100 },
      {
        name: "lineColor",
        label: "连线颜色",
        type: "select",
        defaultValue: "gradient",
        options: [
          { label: "渐变", value: "gradient" },
          { label: "源色", value: "source" },
          { label: "目标色", value: "target" }
        ]
      },
      { name: "curveness", label: "弯曲度", type: "slider", defaultValue: 0.5, min: 0, max: 1, step: 0.05 },
      { name: "showLabel", label: "显示标签", type: "switch", defaultValue: true },
      {
        name: "labelPosition",
        label: "标签位置",
        type: "select",
        defaultValue: "left",
        options: [
          { label: "左侧", value: "left" },
          { label: "右侧", value: "right" },
          { label: "内部", value: "inside" }
        ],
        show: props => props.showLabel === true
      },
      { name: "width", label: "宽度", type: "input", defaultValue: "100%" },
      { name: "height", label: "高度", type: "input", defaultValue: "400px" },
      {
        name: "customOption",
        label: "高级配置",
        type: "json",
        defaultValue: {},
        tips: '直接编写 ECharts option 的 JSON 配置，会与默认配置深度合并，可覆盖任何默认设置。\n\n示例（多系列）：\n{"series":[{"name":"系列1","data":[100,200]},{"name":"系列2","data":[150,250]}]}'
      },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "chartClick",
        label: "图表点击",
        description: "点击桑基图节点或链接时触发",
        params: [{ name: "params", type: "object", description: "ECharts 点击参数，包含 name、value、seriesName、dataIndex 等" }]
      }
    ],
    methods: chartMethods
  },
  // 漏斗图
  {
    type: "funnelChart",
    label: "漏斗图",
    groupName: "图表组件",
    icon: "ep:filter",
    platform: ["pc", "mobile"],
    isContainer: false,
    defaultSchema: {
      type: "funnelChart",
      label: "漏斗图",
      icon: "ep:filter",
      props: {
        title: "漏斗图",
        seriesDataSource: "static",
        seriesData: [
          { value: 60, name: "访问" },
          { value: 40, name: "咨询" },
          { value: 20, name: "订单" },
          { value: 80, name: "点击" },
          { value: 100, name: "展现" }
        ],
        sort: "descending",
        orient: "vertical",
        showLabel: true,
        labelPosition: "inside",
        gap: 2,
        showLegend: true,
        funnelAlign: "center",
        width: "100%",
        height: "",
        customOption: {},
        titleAlign: "center",
        titlePositionMode: "align",
        titleLeft: 0,
        titleTop: 0
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "漏斗图" },
      ...titlePositionConfigs(),
      ...singleFieldDataSourceConfigs(
        [
          { value: 60, name: "访问" },
          { value: 40, name: "咨询" }
        ],
        "格式: [{value, name}]"
      ),
      {
        name: "sort",
        label: "排序",
        type: "select",
        defaultValue: "descending",
        options: [
          { label: "降序", value: "descending" },
          { label: "升序", value: "ascending" },
          { label: "无", value: "none" }
        ]
      },
      {
        name: "orient",
        label: "方向",
        type: "select",
        defaultValue: "vertical",
        options: [
          { label: "垂直", value: "vertical" },
          { label: "水平", value: "horizontal" }
        ]
      },
      { name: "showLabel", label: "显示标签", type: "switch", defaultValue: true },
      {
        name: "labelPosition",
        label: "标签位置",
        type: "select",
        defaultValue: "inside",
        options: [
          { label: "内部", value: "inside" },
          { label: "外部", value: "outside" },
          { label: "左侧", value: "left" },
          { label: "右侧", value: "right" }
        ],
        show: props => props.showLabel === true
      },
      { name: "gap", label: "间距", type: "number", defaultValue: 2, min: 0, max: 10 },
      { name: "showLegend", label: "显示图例", type: "switch", defaultValue: true },
      {
        name: "funnelAlign",
        label: "对齐方式",
        type: "select",
        defaultValue: "center",
        options: [
          { label: "居中", value: "center" },
          { label: "左对齐", value: "left" },
          { label: "右对齐", value: "right" }
        ]
      },
      { name: "width", label: "宽度", type: "input", defaultValue: "100%" },
      { name: "height", label: "高度", type: "input", defaultValue: "400px" },
      {
        name: "customOption",
        label: "高级配置",
        type: "json",
        defaultValue: {},
        tips: '直接编写 ECharts option 的 JSON 配置，会与默认配置深度合并，可覆盖任何默认设置。\n\n示例（多系列）：\n{"series":[{"name":"系列1","data":[100,200]},{"name":"系列2","data":[150,250]}]}'
      },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "chartClick",
        label: "图表点击",
        description: "点击饼图扇区时触发",
        params: [{ name: "params", type: "object", description: "ECharts 点击参数，包含 name、value、seriesName、dataIndex 等" }]
      },
      {
        name: "legendSelectChanged",
        label: "图例切换",
        description: "切换图例显示/隐藏时触发",
        params: [{ name: "params", type: "object", description: "图例切换参数，包含 name、selected 等" }]
      }
    ],
    methods: chartMethods
  },
  // 仪表盘
  {
    type: "gaugeChart",
    label: "仪表盘",
    groupName: "图表组件",
    icon: "ep:odometer",
    platform: ["pc", "mobile"],
    isContainer: false,
    defaultSchema: {
      type: "gaugeChart",
      label: "仪表盘",
      icon: "ep:odometer",
      props: {
        title: "仪表盘",
        seriesDataSource: "static",
        seriesData: [{ value: 70, name: "完成率" }],
        startAngle: 225,
        endAngle: -45,
        min: 0,
        max: 100,
        splitNumber: 10,
        showPointer: true,
        pointerWidth: 6,
        progressShow: false,
        detailFontSize: 16,
        detailFormatter: "{value}%",
        width: "100%",
        height: "",
        customOption: {},
        titleAlign: "center",
        titlePositionMode: "align",
        titleLeft: 0,
        titleTop: 0
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "仪表盘" },
      ...titlePositionConfigs(),
      ...singleFieldDataSourceConfigs([{ value: 70, name: "完成率" }], "格式: [{value, name}]"),
      { name: "startAngle", label: "起始角度", type: "number", defaultValue: 225, min: -360, max: 360 },
      { name: "endAngle", label: "结束角度", type: "number", defaultValue: -45, min: -360, max: 360 },
      { name: "min", label: "最小值", type: "number", defaultValue: 0 },
      { name: "max", label: "最大值", type: "number", defaultValue: 100 },
      { name: "splitNumber", label: "分割段数", type: "number", defaultValue: 10, min: 1, max: 50 },
      { name: "showPointer", label: "显示指针", type: "switch", defaultValue: true },
      { name: "pointerWidth", label: "指针宽度", type: "number", defaultValue: 6, min: 1, max: 30 },
      { name: "progressShow", label: "显示进度", type: "switch", defaultValue: false },
      { name: "detailFontSize", label: "详情字号", type: "number", defaultValue: 16, min: 8, max: 60 },
      { name: "detailFormatter", label: "详情格式", type: "input", defaultValue: "{value}%" },
      { name: "width", label: "宽度", type: "input", defaultValue: "100%" },
      { name: "height", label: "高度", type: "input", defaultValue: "400px" },
      {
        name: "customOption",
        label: "高级配置",
        type: "json",
        defaultValue: {},
        tips: '直接编写 ECharts option 的 JSON 配置，会与默认配置深度合并，可覆盖任何默认设置。\n\n示例（多系列）：\n{"series":[{"name":"系列1","data":[100,200]},{"name":"系列2","data":[150,250]}]}'
      },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "chartClick",
        label: "图表点击",
        description: "点击仪表盘时触发",
        params: [{ name: "params", type: "object", description: "ECharts 点击参数，包含 name、value、seriesName、dataIndex 等" }]
      }
    ],
    methods: chartMethods
  },
  // 日历坐标系
  {
    type: "calendarChart",
    label: "日历坐标系",
    groupName: "图表组件",
    icon: "carbon:calendar-heat-map",
    platform: ["pc"],
    isContainer: false,
    defaultSchema: {
      type: "calendarChart",
      label: "日历坐标系",
      icon: "carbon:calendar-heat-map",
      props: {
        title: "日历坐标系",
        seriesDataSource: "static",
        calendarYear: new Date().getFullYear(),
        cellSize: 13,
        orient: "horizontal",
        firstDay: 0,
        showVisualMap: true,
        visualMapMax: 1000,
        visualMapMin: 0,
        width: "100%",
        height: "",
        customOption: {},
        titleAlign: "center",
        titlePositionMode: "align",
        titleLeft: 0,
        titleTop: 0
      }
    },
    propConfigs: [
      { name: "title", label: "标题", type: "input", defaultValue: "日历坐标系" },
      ...titlePositionConfigs(),
      ...singleFieldDataSourceConfigs([], '格式: [["2024-01-01", 500], ...]，留空则自动生成示例数据'),
      { name: "calendarYear", label: "日历年份", type: "year", defaultValue: new Date().getFullYear() },
      { name: "cellSize", label: "单元格大小", type: "number", defaultValue: 13, min: 5, max: 50 },
      {
        name: "firstDay",
        label: "每周起始日",
        type: "select",
        defaultValue: 0,
        options: [
          { label: "周日", value: 0 },
          { label: "周一", value: 1 }
        ]
      },
      {
        name: "orient",
        label: "方向",
        type: "select",
        defaultValue: "horizontal",
        options: [
          { label: "水平", value: "horizontal" },
          { label: "垂直", value: "vertical" }
        ]
      },
      { name: "showVisualMap", label: "显示映射", type: "switch", defaultValue: true },
      { name: "visualMapMax", label: "映射最大值", type: "number", defaultValue: 1000 },
      { name: "visualMapMin", label: "映射最小值", type: "number", defaultValue: 0 },
      { name: "width", label: "宽度", type: "input", defaultValue: "100%" },
      { name: "height", label: "高度", type: "input", defaultValue: "400px" },
      {
        name: "customOption",
        label: "高级配置",
        type: "json",
        defaultValue: {},
        tips: '直接编写 ECharts option 的 JSON 配置，会与默认配置深度合并，可覆盖任何默认设置。\n\n示例（多系列）：\n{"series":[{"name":"系列1","data":[100,200]},{"name":"系列2","data":[150,250]}]}'
      },
      { name: "hidden", label: "隐藏", type: "switch", defaultValue: false }
    ],
    eventConfigs: [
      {
        name: "chartClick",
        label: "图表点击",
        description: "点击日历日期格时触发",
        params: [{ name: "params", type: "object", description: "ECharts 点击参数，包含 name、value、seriesName、dataIndex 等" }]
      }
    ],
    methods: chartMethods
  }
];
