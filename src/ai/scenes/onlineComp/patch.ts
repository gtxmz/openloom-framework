import { buildDiffHunk, type AiDiffHunk } from '@/ai/core/diff'
import type { AiPatchOperation } from '@/ai/core/types'

/** 定位目标：源码块（含标签行）或行区间 */
type PatchTarget =
  | { kind: 'block'; name: 'template' | 'script' | 'style'; from: number; to: number }
  | { kind: 'lines'; from: number; to: number }

/** 补丁应用结果 */
export interface ApplyPatchOutcome {
  ok: boolean
  summary: string
  source: string
  diff?: AiDiffHunk[]
}

const BLOCK_TAG: Record<string, 'template' | 'script' | 'style'> = {
  template: 'template',
  script: 'script',
  style: 'style'
}

/** 定位源码块（1 起始闭区间，含开闭标签行） */
function locateBlock(lines: string[], name: 'template' | 'script' | 'style'): PatchTarget | null {
  const open = new RegExp(`^\\s*<${name}(\\s|>)`)
  const close = new RegExp(`^\\s*</${name}>\\s*$`)
  const from = lines.findIndex(line => open.test(line))
  if (from < 0) return null
  let to = from
  for (let index = from + 1; index < lines.length; index += 1) {
    if (close.test(lines[index])) {
      to = index
      break
    }
  }
  return { kind: 'block', name, from: from + 1, to: to + 1 }
}

/** 解析定位表达式（block:script / lines:12-20 / afterLine:12） */
function parseTarget(lines: string[], raw: string, op: AiPatchOperation['op']): PatchTarget | string {
  const text = raw.trim()
  const blockMatch = /^block:(template|script|style)$/.exec(text)
  if (blockMatch) {
    const block = locateBlock(lines, blockMatch[1] as 'template' | 'script' | 'style')
    return block ?? `未找到 <${blockMatch[1]}> 块`
  }
  const linesMatch = /^lines:(\d+)-(\d+)$/.exec(text)
  if (linesMatch) {
    const from = Number(linesMatch[1])
    const to = Number(linesMatch[2])
    if (from < 1 || to < from) return '行区间不合法：需满足 1 ≤ from ≤ to'
    if (to > lines.length) return `行区间越界：源码共 ${lines.length} 行`
    return { kind: 'lines', from, to }
  }
  const afterMatch = /^afterLine:(\d+)$/.exec(text)
  if (afterMatch) {
    if (op !== 'insert') return 'afterLine 定位只能用于 insert'
    const after = Number(afterMatch[1])
    if (after < 0 || after > lines.length) return `插入位置越界：源码共 ${lines.length} 行`
    return { kind: 'lines', from: after + 1, to: after }
  }
  return '无法识别定位表达式，请使用 block:template|script|style、lines:起-止 或 afterLine:行号'
}

/** 应用一次定位替换，返回新源码与行级差异（失败时 source 保持原样） */
export function applySourcePatch(source: string, edit: AiPatchOperation): ApplyPatchOutcome {
  const lines = source.split(/\r?\n/)
  const target = parseTarget(lines, edit.target, edit.op)
  if (typeof target === 'string') {
    return { ok: false, summary: target, source }
  }
  const content = edit.content ?? ''
  if (edit.op !== 'delete' && !content.trim()) {
    return { ok: false, summary: 'content 不能为空', source }
  }
  if (edit.op === 'insert') {
    if (target.kind === 'lines' && target.from > target.to) {
      // 纯插入：在第 afterLine 行后插入内容
      const insertAt = target.from - 1
      const next = [...lines.slice(0, insertAt), ...content.split(/\r?\n/), ...lines.slice(insertAt)]
      return buildOutcome(source, next.join('\n'), edit)
    }
    if (target.kind === 'block') {
      // 插入到该块之后（保持原块不变）
      const next = [...lines.slice(0, target.to), ...content.split(/\r?\n/), ...lines.slice(target.to)]
      return buildOutcome(source, next.join('\n'), edit)
    }
    return { ok: false, summary: 'insert 必须使用 afterLine:行号 或 block:名称 定位', source }
  }
  const before = lines.slice(0, target.from - 1)
  const after = lines.slice(target.to)
  const next = edit.op === 'delete' ? [...before, ...after] : [...before, ...content.split(/\r?\n/), ...after]
  return buildOutcome(source, next.join('\n'), edit)
}

/** 组装成功结果（附差异与摘要） */
function buildOutcome(source: string, next: string, edit: AiPatchOperation): ApplyPatchOutcome {
  if (next === source) {
    return { ok: true, summary: '补丁未产生实际变化', source, diff: [] }
  }
  const diff = buildDiffHunk(`源码 · ${edit.op} ${edit.target}`, source, next)
  const reason = edit.reason ? `（${edit.reason}）` : ''
  return {
    ok: true,
    summary: `已${opLabel(edit.op)} ${edit.target}：+${diff.added} -${diff.removed}${reason}`,
    source: next,
    diff: [diff]
  }
}

function opLabel(op: AiPatchOperation['op']): string {
  switch (op) {
    case 'insert':
      return '插入'
    case 'delete':
      return '删除'
    default:
      return '替换'
  }
}
