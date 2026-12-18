/**
 * 运行时 SDK 注入契约单测
 *
 * <p>编译器把 `@open-loom.com/sdk` 的具名导入改写为 `const { x } = __SDK__`，
 * 运行时若传 SDK 实例本身就会解构出 undefined（表现为 `Cannot read properties of undefined (reading 'perm')`）。
 * 本用例直接执行编译产物，锁定「注入对象必须是模块命名空间」这一契约。</p>
 */
import { describe, expect, it, vi } from "vitest";
import * as Vue from "vue";

// runtime 经 sdk 间接引入请求层与指纹库（浏览器依赖），测试内替换为桩，保留解构契约的真实执行路径
vi.mock("@/api/index", () => ({ default: {} }));
vi.mock("@/api/modules/system/bizData", () => ({ bizDataApi: {} }));
vi.mock("@/api/modules/system/flow", () => ({ flowApi: {} }));
vi.mock("@/utils/message", () => ({ Message: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/utils/fileContext", () => ({ buildFileContextHeaders: () => ({}), buildFileUrl: (url: string) => url }));
vi.mock("@/components/designer/materials/ai/useAiChatStream", () => ({ useAiChatStream: vi.fn() }));

import { compileOnlineSfc } from "../compiler";
import { ONLINE_SDK_NAMESPACE } from "../runtime";

const SDK_SFC = `<script>
import { onlineComponentSdk as sdk, onlinePerm } from "@open-loom.com/sdk";
const ready = { perm: typeof sdk.perm, permRow: typeof sdk.perm.row, row: typeof onlinePerm.row };
</script>`;

describe("在线组件运行时 SDK 注入", () => {
  it("编译产物解构 @open-loom.com/sdk 后 sdk 与 onlinePerm 均可用", async () => {
    const artifact = await compileOnlineSfc(SDK_SFC, "sdk-probe");
    const factory = new Function("__VUE__", "__SDK__", `${artifact.script}\nreturn ready;`);
    const ready = factory(Vue, ONLINE_SDK_NAMESPACE) as Record<string, string>;
    expect(ready.perm).toBe("object");
    expect(ready.permRow).toBe("function");
    expect(ready.row).toBe("function");
  });

  it("注入对象是模块命名空间，不含 SDK 实例自身的成员", () => {
    expect(ONLINE_SDK_NAMESPACE.onlineComponentSdk.perm).toBeTruthy();
    expect(ONLINE_SDK_NAMESPACE.onlinePerm.row).toBeTypeOf("function");
    expect((ONLINE_SDK_NAMESPACE as Record<string, unknown>).perm).toBeUndefined();
  });
});
