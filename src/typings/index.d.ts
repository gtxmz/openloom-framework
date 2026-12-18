// @open-loom.com/web-framework 全局环境类型入口（业务 tsconfig 引入本文件后生效）：
//   "types": ["@open-loom.com/web-framework/typings"] 或在业务 d.ts 中
//   /// <reference types="@open-loom.com/web-framework/typings" />
// 注意：errorType.ts 与 platform/enums/perm.ts 为运行时模块，经包主入口导出，不在此声明

// 根级
/// <reference path="./global.d.ts" />
/// <reference path="./window.d.ts" />
/// <reference path="./utils.d.ts" />
/// <reference path="./pinia-persist.d.ts" />
/// <reference path="./jsoneditor.d.ts" />

// platform
/// <reference path="./platform/auth.d.ts" />
/// <reference path="./platform/dept.d.ts" />
/// <reference path="./platform/file.d.ts" />
/// <reference path="./platform/log.d.ts" />
/// <reference path="./platform/notice.d.ts" />
/// <reference path="./platform/perm.d.ts" />
/// <reference path="./platform/post.d.ts" />
/// <reference path="./platform/res.d.ts" />
/// <reference path="./platform/role.d.ts" />
/// <reference path="./platform/user.d.ts" />

// system
/// <reference path="./system/apiconfig.d.ts" />
/// <reference path="./system/ar.d.ts" />
/// <reference path="./system/bizDesign.d.ts" />
/// <reference path="./system/bizModule.d.ts" />
/// <reference path="./system/bizQueryMonitor.d.ts" />
/// <reference path="./system/bizQueryPlan.d.ts" />
/// <reference path="./system/bizQueryScript.d.ts" />
/// <reference path="./system/company.d.ts" />
/// <reference path="./system/config.d.ts" />
/// <reference path="./system/datasource.d.ts" />
/// <reference path="./system/dict.d.ts" />
/// <reference path="./system/dynamicApi.d.ts" />
/// <reference path="./system/dynamicPage.d.ts" />
/// <reference path="./system/menu.d.ts" />
/// <reference path="./system/monitor.d.ts" />
/// <reference path="./system/task.d.ts" />
/// <reference path="./system/token.d.ts" />
/// <reference path="./system/workwxApp.d.ts" />
