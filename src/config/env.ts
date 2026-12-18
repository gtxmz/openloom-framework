// env 桥：包源码里的 import.meta.env.VITE_* 在 lib mode 构建时会被包自己的 env 冻结，
// 业务应用的 env 必须运行时注入。createOpenloomApp(options) 第一步执行 setEnv(options.env)，
// 包内代码一律通过 getEnv 读取（install 之前的模块求值阶段不读 env，读取均发生在运行期）
type OpenloomEnv = Record<string, any>;

let injectedEnv: OpenloomEnv = {};

export const setEnv = (env: OpenloomEnv) => {
  injectedEnv = env ?? {};
};

export const getEnv = <T = any>(key: string): T | undefined => {
  if (key in injectedEnv) return injectedEnv[key] as T;
  // 未注入时兜底（理论上仅测试环境触达；包构建冻结值仅对 MODE/DEV 等内置键有意义）
  return (import.meta.env as any)[key];
};
