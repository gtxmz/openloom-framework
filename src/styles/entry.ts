// 样式统一入口：必须先于一切组件样式合并进 index.css。
// 顺序与原 pcApp.vue 一致（reset → common → iconfont → EP 基础 → EP 暗色 → 覆盖层）。
// 若放回 pcApp/mobileApp 等动态 chunk，EP css 会被外部化成运行时注入且晚于
// index.css 生效，页面同优先级覆盖（如操作列 cell padding）会被 EP 反超。
//
// 由 index.ts 与 install.ts 共同引入：源码直连时业务入口被解析到 install.ts，
// 若样式链只挂在 index.ts，Element Plus 与框架样式会整体缺失。
import "@/styles/reset.scss";
import "@/styles/common.scss";
import "@/assets/iconfont/iconfont.scss";
import "element-plus/dist/index.css";
import "element-plus/theme-chalk/dark/css-vars.css";
import "@/styles/element-dark.scss";
import "@/styles/element.scss";
import "@/styles/readonly.scss";
import "@/styles/fieldDisabled.scss";
