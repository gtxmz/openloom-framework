/**
 * Prism 运行时单例。
 *
 * <p>`prismjs/components` 下的语法包是 IIFE，运行时通过全局 `Prism` 写入语法定义。
 * 宿主里的富文本编辑器（`@wangeditor-next/editor`）内嵌了一份自己的 Prism 并占用全局，
 * 语法一旦写进那份实例，本包从自己的实例读取就会落空——界面表现为「语言已加载、
 * 文案却没有任何 token」。</p>
 *
 * <p>兼容性依据：wangEditor 的语法全部内嵌在自身产物中，不做 `prismjs/components`
 * 动态加载，代码块高亮使用其闭包内的实例、不读全局；因此由本包（完整 prismjs 实例）
 * 接管全局不会影响它的高亮，反而让其他读全局的库拿到完整实现。</p>
 *
 * <p>接管策略：语法包执行前把全局指向本包实例并保持——宿主之后再占用全局时，
 * 下一次语法包加载会重新接管；已经写进本包实例的语法不受影响。</p>
 */
import PrismCore from "prismjs";

export const Prism = PrismCore;

type PrismGlobal = typeof globalThis & { Prism?: typeof PrismCore };

/** 读取语法（只认本包实例，避免拿到宿主残缺实例的语法） */
export function getGrammar(id: string) {
  return Prism.languages[id];
}

/** 把全局 `Prism` 指向本包实例，保证后续语法包写入的对象与高亮读取的对象一致 */
export function installGlobalPrism(): void {
  if (typeof globalThis === "undefined") return;
  (globalThis as PrismGlobal).Prism = Prism;
}

/** 接管全局后执行语法包加载；宿主不会感知到语言丢失（其高亮不读全局） */
export async function withGlobalPrism<T>(run: () => Promise<T>): Promise<T> {
  installGlobalPrism();
  return run();
}
