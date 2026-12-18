/** 差异行类型：add 新增 / del 删除 / same 未变 / skip 折叠的未变 */
export type AiDiffLineType = 'add' | 'del' | 'same' | 'skip'

/** 差异行（通用结构，场景无关） */
export interface AiDiffLine {
  type: AiDiffLineType
  text: string
}

/** 一组差异（label 由场景给出，如文件名或块名） */
export interface AiDiffHunk {
  label: string
  lines: AiDiffLine[]
  added: number
  removed: number
}

/** 规模上限：超过后放弃精确比对，整段按删除+新增处理（避免长文件比对卡顿） */
const MAX_LCS_CELLS = 250_000

/** 按行计算差异（LCS） */
export function diffLines(before: string, after: string): AiDiffLine[] {
  const beforeLines = before.split(/\r?\n/)
  const afterLines = after.split(/\r?\n/)
  if (beforeLines.length * afterLines.length > MAX_LCS_CELLS) {
    return [
      ...beforeLines.map<AiDiffLine>(text => ({ type: 'del', text })),
      ...afterLines.map<AiDiffLine>(text => ({ type: 'add', text }))
    ]
  }
  // 从尾部剥离公共后缀，缩小 LCS 规模
  let suffix = 0
  while (
    suffix < beforeLines.length &&
    suffix < afterLines.length &&
    beforeLines[beforeLines.length - 1 - suffix] === afterLines[afterLines.length - 1 - suffix]
  ) {
    suffix += 1
  }
  const headBefore = beforeLines.slice(0, beforeLines.length - suffix)
  const headAfter = afterLines.slice(0, afterLines.length - suffix)
  const table = buildLcsTable(headBefore, headAfter)
  const result: AiDiffLine[] = []
  let i = 0
  let j = 0
  while (i < headBefore.length && j < headAfter.length) {
    if (headBefore[i] === headAfter[j]) {
      result.push({ type: 'same', text: headBefore[i] })
      i += 1
      j += 1
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      result.push({ type: 'del', text: headBefore[i] })
      i += 1
    } else {
      result.push({ type: 'add', text: headAfter[j] })
      j += 1
    }
  }
  while (i < headBefore.length) {
    result.push({ type: 'del', text: headBefore[i] })
    i += 1
  }
  while (j < headAfter.length) {
    result.push({ type: 'add', text: headAfter[j] })
    j += 1
  }
  for (let k = 0; k < suffix; k += 1) {
    result.push({ type: 'same', text: beforeLines[beforeLines.length - suffix + k] })
  }
  return result
}

/** 折叠连续未变行，只保留变更附近上下文 */
export function compactDiff(lines: AiDiffLine[], context = 3): AiDiffLine[] {
  const keep = new Array<boolean>(lines.length).fill(false)
  lines.forEach((line, index) => {
    if (line.type === 'same') return
    for (let offset = Math.max(0, index - context); offset <= Math.min(lines.length - 1, index + context); offset += 1) {
      keep[offset] = true
    }
  })
  const result: AiDiffLine[] = []
  let skipped = 0
  const flushSkipped = () => {
    if (skipped > 0) {
      result.push({ type: 'skip', text: `… 省略 ${skipped} 行未变更内容` })
      skipped = 0
    }
  }
  lines.forEach((line, index) => {
    if (keep[index]) {
      flushSkipped()
      result.push(line)
    } else {
      skipped += 1
    }
  })
  flushSkipped()
  return result
}

/** 生成差异组（自动统计增删行数） */
export function buildDiffHunk(label: string, before: string, after: string, context = 3): AiDiffHunk {
  const lines = compactDiff(diffLines(before, after), context)
  return {
    label,
    lines,
    added: lines.filter(line => line.type === 'add').length,
    removed: lines.filter(line => line.type === 'del').length
  }
}

/** 构造 LCS 长度表（table[i][j] = headBefore[i..] 与 headAfter[j..] 的公共子序列长度） */
function buildLcsTable(headBefore: string[], headAfter: string[]): number[][] {
  const rows = headBefore.length + 1
  const cols = headAfter.length + 1
  const table: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0))
  for (let i = headBefore.length - 1; i >= 0; i -= 1) {
    for (let j = headAfter.length - 1; j >= 0; j -= 1) {
      table[i][j] =
        headBefore[i] === headAfter[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1])
    }
  }
  return table
}
