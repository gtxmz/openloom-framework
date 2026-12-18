/**
 * 流程类节点使用指南（条件分支 / 循环容器 / 延时等待 / 消息通知 / 虚拟节点）。
 */

import type { NodeGuide } from "./types";

const conditionBranch: NodeGuide = {
  type: "builtin:conditionBranch",
  summary: "输出锚点只有 1 个但可连多条线，每条线配条件，运行期整体选一路执行；必须指定且仅指定一条默认线。",
  sections: [
    {
      id: "what",
      title: "能做什么",
      blocks: [
        {
          kind: "p",
          text: "让数据流按上下文变量走不同分支：每条出线配置一个条件表达式，运行时从上到下逐条评估，首个为真的线被选中，其余线本次不执行。所有条件都不成立时走默认线。"
        },
        {
          kind: "p",
          text: "注意它是「整体选一路」：在数据开始向下游流动之前评估一次，不是逐行分流；同一批数据只会进入命中的那一条线。"
        }
      ]
    },
    {
      id: "transform",
      title: "数据怎么变",
      blocks: [
        {
          kind: "table",
          columns: ["", "结果"],
          rows: [
            ["列", "不变（命中线的下游收到与上游完全相同的列结构）"],
            ["行", "不变（数据原样交给命中线；未命中的线下游不执行）"]
          ]
        },
        {
          kind: "p",
          text: "条件只基于求值上下文（变量输出节点写入的变量、循环容器内的 item/index）求值，不读取上游行字段。"
        }
      ]
    },
    {
      id: "example",
      title: "用法示例",
      blocks: [
        { kind: "p", text: "按等级路由：连出三条线，前两条配置条件，最后一条勾选「默认线」：" },
        {
          kind: "code",
          lang: "javascript",
          text: "// 线 1（非默认）\nlevel >= 3\n// 线 2（非默认）\nlevel == 2\n// 线 3：默认线，不配条件"
        },
        {
          kind: "p",
          text: "前置一个「变量输出」节点把批次号写入变量 batchNo，再按 batchNo 分流："
        },
        { kind: "code", lang: "javascript", text: "batchNo == 'B2026-01'" }
      ]
    },
    {
      id: "notes",
      title: "注意事项",
      blocks: [
        {
          kind: "list",
          items: [
            "必须且只能指定一条默认线：全部条件不成立时走它。",
            "默认线不能再配置条件；非默认线必须配置条件，否则校验不通过。",
            "条件表达式求值失败会中断流程并提示表达式内容，请先在小范围试运行。",
            "选中节点后在右侧「出线条件」面板配置：可图形化选字段/运算符/值，也可直接写 SnEL 表达式。"
          ]
        },
        {
          kind: "tip",
          type: "info",
          text: "需要按行数据分流时，请用「分支」节点（无条件复制给全部下游）或改用过滤节点拆成多条数据流。"
        }
      ]
    }
  ]
};

const loop: NodeGuide = {
  type: "builtin:loop",
  summary: "对上游每行执行一遍内部流程（遍历），或按条件反复执行（条件循环），受次数上限保护；循环结束后「完成」锚点把处理后的全部行（含对 item 的修改）传给下游。",
  sections: [
    {
      id: "what",
      title: "能做什么",
      blocks: [
        {
          kind: "p",
          text: "把一组节点封装成「内部流程」，对上游数据反复执行：遍历模式下上游每行执行一次；条件循环模式下每行进入前检查执行条件，满足就继续、不满足提前结束。"
        },
        {
          kind: "p",
          text: "循环结束后通过「完成」输出锚点继续连接下游节点，可实现「循环处理完再发一条汇总通知」。"
        }
      ]
    },
    {
      id: "transform",
      title: "数据怎么变",
      blocks: [
        {
          kind: "table",
          caption: "两种循环模式",
          columns: ["模式", "执行方式", "结束条件"],
          rows: [
            ["遍历上游数据（ITERATE）", "上游每行执行一次内部流程", "上游数据消费完或达到次数上限"],
            ["条件循环（WHILE）", "每行进入前检查执行条件", "条件为假提前结束、上游消费完或达到次数上限"]
          ]
        },
        {
          kind: "p",
          text: "内部流程可读取 item（当前行）与 index（当前序号）；内部通过「变量输出」节点写入父上下文变量，循环结束后下游可直接用 {{变量}} 引用汇总结果。"
        },
        {
          kind: "p",
          text: "「完成」锚点输出循环处理后的全部行（列结构继承上游）：每行取当前迭代的 item，内部流程对 item 的修改会被保留；达到次数上限或条件提前结束时只输出已处理的行。"
        }
      ]
    },
    {
      id: "example",
      title: "用法示例",
      blocks: [
        {
          kind: "p",
          text: "遍历上游每行写入明细表：内部流程放一个数据库输出节点（内部无入线的节点自动接收当前行），循环模式选「遍历上游数据」，次数上限保持默认或按数据量调整。"
        },
        {
          kind: "p",
          text: "循环结束后发汇总通知：在容器前用变量输出节点把 total 初始化为 0，容器内部用表达式 total + item.amount 累加，循环结束后接消息通知，内容写 本次共处理 {{total}} 元。"
        },
        {
          kind: "p",
          text: "条件循环：执行条件写 {{index}} < 10，内部流程每次把 index 推进，条件不满足时提前结束。"
        }
      ]
    },
    {
      id: "notes",
      title: "注意事项",
      blocks: [
        {
          kind: "list",
          items: [
            "循环次数上限必填：至少 1、最多 100000，达到上限即停止，防止死循环；上限按行累计，与上游批大小无关。",
            "执行条件仅在「条件循环」模式显示与生效；遍历模式忽略该字段。",
            "内部流程共享父流程的上下文变量；item/index 属循环内部的迭代上下文，每次迭代覆盖，不写入上下文变量。",
            "内部流程最多嵌套 3 层，第 4 层起编辑入口禁用。",
            "循环结束后的条件收尾：把「条件分支」接在「完成」锚点之后即可。"
          ]
        },
        {
          kind: "tip",
          type: "warning",
          text: "容器内不要放置会大量物化数据的节点；内部流程按行串行执行，单行过慢会拉长整体耗时。"
        }
      ]
    }
  ],
  paramNotes: {
    loopMode: {
      detail: "遍历 = 上游每行执行一次；条件循环 = 每行进入前检查执行条件",
      example: "遍历上游数据"
    },
    condition: {
      detail: "SnEL 布尔表达式，为真继续循环、为假提前结束；仅条件循环模式生效",
      example: "{{index}} < 10",
      when: "仅条件循环模式"
    },
    maxIterations: {
      detail: "循环次数上限，按行累计（与上游批大小无关），达到后强制停止",
      example: "1000（默认）"
    },
    subFlow: {
      detail: "每行执行一次的内部流程；内部无入线的节点自动接收当前行数据",
      example: "点击「编辑内部流程」在弹窗画布中编排"
    }
  }
};

const delay: NodeGuide = {
  type: "builtin:delay",
  summary: "让流程暂停指定时长后继续，数据原样透传；中途取消会立即中断等待。",
  sections: [
    {
      id: "what",
      title: "能做什么",
      blocks: [
        {
          kind: "p",
          text: "在两步之间插入等待，例如等待外部系统数据就绪、错峰调用限流接口。数据不做任何加工，等待结束后原样交给下游。"
        }
      ]
    },
    {
      id: "transform",
      title: "数据怎么变",
      blocks: [
        {
          kind: "table",
          columns: ["", "结果"],
          rows: [
            ["列", "不变"],
            ["行", "不变（原样透传，等待不消费数据）"]
          ]
        }
      ]
    },
    {
      id: "example",
      title: "用法示例",
      blocks: [
        { kind: "p", text: "等待 5 秒再继续：" },
        { kind: "code", lang: "text", text: "5000" }
      ]
    },
    {
      id: "notes",
      title: "注意事项",
      blocks: [
        {
          kind: "list",
          items: [
            "等待时长范围 100 毫秒 ~ 86400000 毫秒（24 小时）。",
            "等待按分片轮询：流程被取消时会在下一分片立即中断，不用等满整段时长。",
            "试运行时跳过实际等待，便于快速验证链路。"
          ]
        }
      ]
    }
  ],
  paramNotes: {
    durationMs: {
      detail: "等待时长（毫秒），100 ~ 86400000",
      example: "5000"
    }
  }
};

const notify: NodeGuide = {
  type: "builtin:notify",
  summary: "向用户/部门/角色/岗位发送通知（或/且），渠道为已配置的企业微信应用或群机器人；标题与内容支持 {{变量}} 模板，发送失败不阻断流程。",
  sections: [
    {
      id: "what",
      title: "能做什么",
      blocks: [
        {
          kind: "p",
          text: "在数据流任意位置插入消息推送：选择接收对象与匹配方式，选择通知渠道实例，填写标题与内容。常用于同步完成提醒、异常告警、循环结束后的汇总通知。"
        }
      ]
    },
    {
      id: "transform",
      title: "数据怎么变",
      blocks: [
        {
          kind: "table",
          columns: ["", "结果"],
          rows: [
            ["列", "不变"],
            ["行", "不变（通知是旁路动作，发送后原样透传）"]
          ]
        },
        {
          kind: "p",
          text: "「或（OR）」取各类接收对象的并集；「且（AND）」取交集（只通知同时属于所配各类的人）。部门包含子部门。"
        }
      ]
    },
    {
      id: "example",
      title: "用法示例",
      blocks: [
        { kind: "p", text: "循环结束后发送汇总：" },
        { kind: "code", lang: "text", text: "标题：数据同步完成\n内容：本次同步 {{runId}} 完成，共写入 {{total}} 行" },
        { kind: "p", text: "异常告警（内容可引用上游变量或循环汇总变量）：" },
        { kind: "code", lang: "text", text: "内容：批次 {{batchNo}} 有 {{errorCount}} 行写入失败，请及时处理" }
      ]
    },
    {
      id: "notes",
      title: "注意事项",
      blocks: [
        {
          kind: "list",
          items: [
            "发送渠道需先在「管理渠道」中新增实例；内置企业微信应用与企业微信机器人两类，新的协议类型可由业务扩展注册。",
            "企业微信应用渠道依赖企业通讯录账号与平台账号一致（以平台账号作为接收人标识）。",
            "渠道实例若另行配置了消息类型，以渠道配置为准；节点的渲染模式作为兜底。",
            "发送失败只记错误日志，不影响主流程继续执行。",
            "{{变量}} 取自上下文变量；若在循环结束后使用，需先在循环内用变量输出节点写入汇总变量。"
          ]
        }
      ]
    }
  ],
  paramNotes: {
    recipients: {
      detail: "按用户/部门（含子部门）/角色/岗位选择；匹配方式「或」取并集、「且」取交集",
      example: "部门=生产部 + 角色=计划员，匹配方式=或"
    },
    channelId: {
      detail: "已配置的通知渠道实例；未配置时先点「管理渠道」新增",
      example: "生产告警机器人"
    },
    title: {
      detail: "可空，支持 {{变量}} 引用上下文变量",
      example: "数据同步完成"
    },
    content: {
      detail: "必填，支持 {{变量}} 引用上下文变量",
      example: "本次同步 {{runId}} 完成，共写入 {{total}} 行"
    },
    renderMode: {
      detail: "纯文本或 Markdown；渠道实例另行配置了消息类型时以渠道配置为准",
      example: "纯文本"
    }
  }
};

const virtual: NodeGuide = {
  type: "builtin:virtual",
  summary: "空操作节点：输入与输出锚点均可连多条线，用于多分支到多分支的汇聚与再分发。",
  sections: [
    {
      id: "what",
      title: "能做什么",
      blocks: [
        {
          kind: "p",
          text: "不做任何数据处理，只提供「汇聚 + 再分发」的连接点：多条线先汇入虚拟节点，再从它的输出锚点分出多条线，避免画布上连线绕来绕去。"
        }
      ]
    },
    {
      id: "transform",
      title: "数据怎么变",
      blocks: [
        {
          kind: "table",
          columns: ["", "结果"],
          rows: [
            ["列", "取第一条有效入边的列结构"],
            ["行", "全部入边按连接顺序合并（UNION ALL）后原样输出"]
          ]
        },
        {
          kind: "p",
          text: "输出锚点可连多条线，引擎会把同一份数据分别交给每条下游线（与「分支」节点一致）。"
        }
      ]
    },
    {
      id: "example",
      title: "用法示例",
      blocks: [
        {
          kind: "p",
          text: "两条处理支路的结果先汇入虚拟节点，再同时写入两个目标表：虚拟节点入线两条、出线两条即可。"
        }
      ]
    },
    {
      id: "notes",
      title: "注意事项",
      blocks: [
        {
          kind: "list",
          items: [
            "多条入边的列结构必须一致；不一致时运行会报错，请先用字段映射对齐。",
            "虚拟节点不消耗数据、不改变任何行值，仅用于连接编排。",
            "多条出线意味着数据会被完整复制给每一条下游线，注意数据量与下游节点开销。"
          ]
        },
        {
          kind: "tip",
          type: "info",
          text: "只是把一条线分成多条时，可以直接让上游节点连多条线，不必再加虚拟节点。"
        }
      ]
    }
  ]
};

/** 流程类节点指南（按节点库分组顺序） */
export const flowGuides: NodeGuide[] = [conditionBranch, loop, delay, notify, virtual];
