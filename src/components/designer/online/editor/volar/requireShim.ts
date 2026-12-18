/**
 * 浏览器 worker 的 CommonJS 兼容垫片
 * <p>部分依赖（如 js-beautify）以 UMD 发布，被打包器按 CJS 处理后会把 `require`
 * 当作值传给工厂函数；浏览器 worker 没有 node 模块系统，引用即抛 ReferenceError，
 * 导致 worker 在模块求值阶段就挂掉。这里提供一个只抛错的哨兵，
 * 让"仅把 require 当值传递、并不真正加载模块"的 UMD 包能正常完成初始化。</p>
 */

const globalScope = globalThis as unknown as { require?: (id: string) => unknown };

if (typeof globalScope.require !== "function") {
  globalScope.require = (id: string) => {
    throw new Error(`浏览器 worker 不支持 require("${id}")`);
  };
}