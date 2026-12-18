import type { ComponentConfigModel } from "../types";

/**
 * AI 组件：与平台 AI 能力（模型管理 / 知识库 / 已发布应用）联动的运行时组件
 * 聊天组件必须选择一个已发布的 AI 应用，运行时按动态页面访问权限校验对话资格
 */
export const aiComponents: ComponentConfigModel[] = [
  {
    type: "aiChat",
    label: "AI 助手",
    groupName: "AI 组件",
    icon: "ep:chat-dot-round",
    platform: ["pc", "mobile"],
    defaultSchema: {
      type: "aiChat",
      label: "AI 助手",
      icon: "ep:chat-dot-round",
      props: {
        appId: "",
        title: "AI 助手",
        height: 520,
        welcome: "你好，我是 AI 助手，有什么可以帮您？",
        placeholder: "请输入问题，Enter 发送",
        showReferences: true
      }
    },
    propConfigs: [
      {
        name: "appId",
        label: "AI 应用",
        type: "ai-app-select",
        tips: "仅可选择已发布的 AI 应用；应用决定对话模型、知识库与提示词配置",
        validate: value => (!value ? "请选择 AI 应用" : null)
      },
      { name: "title", label: "标题", type: "input", placeholder: "展示在聊天窗口顶部" },
      { name: "height", label: "高度(px)", type: "number", defaultValue: 520, min: 240, max: 2000, step: 10 },
      { name: "welcome", label: "欢迎语", type: "textarea", placeholder: "新会话时展示的助手开场白，留空不展示" },
      { name: "placeholder", label: "输入提示", type: "input", placeholder: "输入框占位文本" },
      { name: "showReferences", label: "展示引用来源", type: "switch", defaultValue: true }
    ]
  }
];
