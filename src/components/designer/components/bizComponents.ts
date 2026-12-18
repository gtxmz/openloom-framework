import type { ComponentConfigModel } from "../types";

/**
 * 业务组件：基于通用业务数据运行时（/bizData）的自包含物料
 * 绑定业务/数据模型即可获得列表、搜索、新增（自动发起流程）的完整能力
 */
export const bizComponents: ComponentConfigModel[] = [
  {
    type: "bizTable",
    label: "业务列表",
    groupName: "业务组件",
    icon: "ep:tickets",
    platform: ["pc"],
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
        showToolbar: true,
        simpleSearch: true,
        selectionMode: "none",
        pageSize: 20,
        relationField: ""
      },
      // 工具栏插槽：默认预置「新增」「编辑」「导出」三个按钮子组件。
      // 子组件在画布中可点选，其文字/图标/类型与事件均在属性面板按「按钮」物料配置；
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
            text: "",
            type: "primary",
            size: "default",
            plain: true,
            round: false,
            circle: true,
            link: false,
            icon: "ep:plus",
            iconSize: 20,
            disabled: false
          },
          events: {
            click: {
              type: "function",
              params: {
                code: `// 打开所属业务的新增表单（containerComponentId 为业务列表组件ID）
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
            text: "",
            type: "warning",
            size: "default",
            plain: true,
            round: false,
            circle: true,
            link: false,
            icon: "ep:edit",
            iconSize: 20,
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
            text: "",
            type: "danger",
            size: "default",
            plain: true,
            round: false,
            circle: true,
            link: false,
            icon: "ep:delete",
            iconSize: 20,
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
        },
        {
          type: "button",
          id: "",
          label: "导出",
          icon: "ep:pointer",
          input: false,
          props: {
            text: "",
            type: "info",
            size: "default",
            plain: true,
            round: false,
            circle: true,
            link: false,
            icon: "ep:download",
            iconSize: 20,
            disabled: false
          },
          events: {
            click: {
              type: "function",
              params: {
                code: `// 按当前查询条件导出 Excel（containerComponentId 为业务列表组件ID）
api.setLoading(componentId, true);
try {
  await api.callMethod(containerComponentId, "exportData");
} catch (e) {
  // 失败提示由业务列表/全局拦截器弹出，这里只负责复位加载态
} finally {
  api.setLoading(componentId, false);
}`
              }
            }
          },
          lifecycleEvents: {
            mounted: {
              type: "function",
              params: {
                code: `// 未绑定导出方案时隐藏本按钮
const allow = await api.callMethod(containerComponentId, "canExport");
api.setVisible(componentId, allow);`
              }
            }
          }
        },
        {
          type: "button",
          id: "",
          label: "打印",
          icon: "ep:pointer",
          input: false,
          props: {
            text: "",
            type: "success",
            size: "default",
            plain: true,
            round: false,
            circle: true,
            link: false,
            icon: "ep:printer",
            iconSize: 20,
            disabled: false
          },
          events: {
            click: {
              type: "function",
              params: {
                code: `// 批量打印已勾选数据（containerComponentId 为业务列表组件ID）
// 需先把选择模式设为多选；未勾选/非多选模式时由列表提示
api.callMethod(containerComponentId, "printSelected");`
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
        tips: "列表列与表单字段取自该业务主模型的字段配置",
        validate: value => (!value ? "请选择业务" : null)
      },
      {
        name: "queryPlanId",
        label: "查询方案",
        type: "biz-query-plan-select",
        queryPlanScene: "LIST",
        tips: "绑定「列表」场景查询方案后按方案取数（模型直查/脚本查询）；脚本方案声明能力时前端按能力隐藏筛选区、列头排序等入口；留空按模型默认查询"
      },
      {
        name: "exportPlanIds",
        label: "导出方案",
        type: "biz-query-plan-select",
        queryPlanScene: "EXPORT",
        multiple: true,
        tips: "绑定「导出」场景查询方案后才显示导出按钮：只绑一个时点击直接导出，绑多个时由用户点导出后在设置弹窗中选择；未绑定则不显示导出按钮。导出列与行数上限在导出方案中配置，导出时还可临时改选字段与筛选条件（只对本次生效）"
      },
      {
        name: "workflowId",
        label: "新增业务的工作流",
        type: "biz-workflow-select",
        tips: "绑定后新增弹窗渲染流程起始节点视图，保存时自动发起流程；留空则按模型字段自动生成表单"
      },
      {
        name: "editWorkflowId",
        label: "编辑业务的工作流",
        type: "biz-workflow-select",
        placeholder: "绑定后对选中数据发起编辑流程，留空则不支持流程编辑",
        tips: "绑定后可用 openEditForm 对选中数据发起编辑流程（提交即落库、走审批）；留空则不支持编辑"
      },
      {
        name: "deleteWorkflowId",
        label: "删除业务的工作流",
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
      { name: "pageSize", label: "每页行数", type: "number", defaultValue: 20, min: 5, max: 200, step: 5 },
      {
        name: "columns",
        label: "列配置",
        type: "biz-columns",
        addLabel: "+ 添加列",
        tips: "留空时默认展示模型全部非内置字段；每列可选择内置字段或模型字段，并可自定义渲染函数"
      },
      {
        name: "searchFields",
        label: "查询字段",
        type: "biz-search-fields",
        addLabel: "+ 添加查询字段",
        tips: "配置列表的查询参数栏；留空时按显示列自动推导查询项"
      },
      {
        name: "simpleSearch",
        label: "简约查询",
        type: "switch",
        defaultValue: true,
        tips: "开启时查询控件收到列头：有同名显示列的字段把图标挂在列头，只查询不显示的字段收进工具栏「更多筛选」；关闭则查询字段回到顶部参数栏"
      },
      {
        name: "showToolbar",
        label: "显示工具栏",
        type: "switch",
        defaultValue: true,
        tips: "工具栏是画布上的插槽区域：直接把按钮等组件拖入画布中列表上方的虚线区即可，拖入后点选组件在其属性面板配置文字、图标与事件。关闭后整个插槽（含其中组件）不再显示"
      },
      {
        name: "relationField",
        label: "关联主表字段",
        type: "biz-relation-field",
        placeholder: "如 order_id（本列表字段键）",
        tips: "把列表放在表单内做「关联列表」时填写：运行时平台自动注入「该字段 = 当前表单记录ID」，只读展示且脚本无法绕过；新增态没有记录ID时不注入。候选为可筛选的内置列与模型字段"
      }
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
        name: "openCreateForm",
        label: "打开新增表单",
        description: "校验业务停用与发起权限后新页签打开业务新增表单（/bizForm）",
        returns: "void"
      },
      {
        name: "openEditForm",
        label: "打开编辑表单（流程编辑）",
        description:
          "对选中数据发起编辑流程：校验业务停用、编辑工作流配置、流程编辑权限后，新页签打开带数据的编辑表单；提交即落库并进入审批",
        returns: "void"
      },
      {
        name: "openDeleteFlow",
        label: "发起删除流程",
        description:
          "对选中数据发起删除流程：校验业务停用、删除工作流配置、删除权限与在途流程后，新页签打开删除申请表单；审批通过后才删除数据",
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
        name: "getSelectedRows",
        label: "获取选中行",
        description: "获取多选列中已勾选的行数据（需选择模式为多选，未勾选时为空数组）",
        returns: "any[]"
      },
      {
        name: "getSelectedRowIndexes",
        label: "获取选中行索引",
        description: "获取已勾选行在当前页数据中的索引（从 0 开始，需选择模式为多选）",
        returns: "number[]"
      },
      {
        name: "getRows",
        label: "获取当前页数据",
        description: "获取表格当前页的全部行数据",
        returns: "any[]"
      },
      {
        name: "refresh",
        label: "刷新列表",
        description: "重新查询当前页数据",
        returns: "void"
      },
      {
        name: "setQueryParams",
        label: "设置查询条件",
        description:
          "设置平台的注入查询条件：同名 field 覆盖、其余累积，之后每次查询自动携带；与「查询字段」命中同一字段时注入条件优先，传 null 清空已注入条件。注入条件独立下发，查询脚本方案下平台仍会逐行校验，脚本无法绕过",
        params: [
          {
            name: "filters",
            type: "BizDataFilter[]",
            description: "与后端 filters 同构的条件数组 [{field, op, value, value2}]，op 如 eq/like/in/between；传 null 清空"
          },
          { name: "refresh", type: "boolean", description: "是否立即从第 1 页重新查询（默认 true）", optional: true }
        ],
        returns: "void"
      },
      {
        name: "exportData",
        label: "导出数据",
        description:
          "打开导出设置弹窗后导出 Excel：可选择导出方案（绑多个时）、勾选导出字段、增删筛选条件，改动只对本次导出生效；行数上限由后端取平台上限与方案上限的较小值，超过会提示超限原因",
        returns: "void"
      },
      {
        name: "canExport",
        label: "是否允许导出",
        description: "当前业务列表是否绑定了导出方案（未绑定时为 false），供工具栏按钮控制显隐",
        returns: "boolean"
      },
      {
        name: "printSelected",
        label: "批量打印选中数据",
        description:
          "把多选列已勾选的行交给打印入口：按当前业务/工作流匹配打印模板，逐条渲染后合并为一份文档（条间分页）；选择模式非多选、未勾选或选中数据无主键时提示并返回",
        returns: "void"
      }
    ]
  },
  {
    type: "flowCenter",
    label: "流程中心",
    groupName: "业务组件",
    icon: "ep:bell",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "flowCenter",
      label: "流程中心",
      icon: "ep:bell",
      props: {
        panelSize: 10
      },
      // 头部左侧插槽：默认预置标题文本；右侧插槽：默认预置「查看全部」文字按钮。
      // 「查看全部」事件代码用 containerComponentId 引用所属流程中心（拖拽生成时才确定的容器 ID）
      headerChildren: [
        {
          type: "elText",
          // 占位 ID：拖入画布时由 assignChildIds/reassignIds 分配真实 ID
          id: "",
          label: "流程中心",
          input: false,
          props: {
            content: "流程中心",
            type: "",
            size: "default",
            tag: "span",
            truncated: false
          }
        }
      ],
      headerRightChildren: [
        {
          type: "button",
          id: "",
          label: "查看全部",
          icon: "ep:pointer",
          input: false,
          props: {
            text: "查看全部",
            type: "primary",
            size: "default",
            plain: false,
            round: false,
            circle: false,
            link: true,
            icon: "",
            disabled: false
          },
          events: {
            click: {
              type: "function",
              params: {
                code: `// 新开浏览器页签显示当前标签对应事宜的详情列表（containerComponentId 为流程中心组件ID）
api.callMethod(containerComponentId, "openDetail");`
              }
            }
          }
        }
      ]
    },
    propConfigs: [
      {
        name: "panelSize",
        label: "显示条数",
        type: "number",
        defaultValue: 10,
        min: 1,
        max: 50,
        step: 1,
        tips: "PC：各标签面板显示条数；移动端：每页条数（触底加载）。标签数量为全部数量，不受筛选影响"
      }
    ],
    methods: [
      {
        name: "openDetail",
        label: "打开详情列表",
        description: "新开浏览器页签显示当前标签对应事宜的详情列表",
        returns: "void",
        // 移动端无 /flowCenterDetail 路由，也不渲染「查看全部」入口
        platform: ["pc"]
      },
      {
        name: "refresh",
        label: "刷新",
        description: "重新查询全部标签的数据与数量",
        returns: "void"
      }
    ]
  }
];
