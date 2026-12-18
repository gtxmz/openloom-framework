/** 路径段：对象键或数组下标 */
export type JsonPathToken = string | number

/** 禁止访问的键（原型相关，避免路径写入污染原型链） */
const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor'])

/**
 * 解析简化版 JSON 路径
 * 支持 `a.b[0].c`、`[1].name`、`slots.header[0]`；根前缀 `$.` 可省略
 */
export function parseJsonPath(path: string): JsonPathToken[] {
  const trimmed = path.trim()
  if (!trimmed) throw new Error('路径为空')
  const normalized = trimmed.startsWith('$.') ? trimmed.slice(2) : trimmed
  const tokens: JsonPathToken[] = []
  let index = 0
  let expectKey = true
  while (index < normalized.length) {
    const char = normalized[index]
    if (char === '.') {
      expectKey = true
      index += 1
      continue
    }
    if (char === '[') {
      const end = normalized.indexOf(']', index)
      if (end < 0) throw new Error(`路径括号未闭合：${path}`)
      const raw = normalized.slice(index + 1, end).trim()
      if (!/^\d+$/.test(raw)) throw new Error(`数组下标必须是非负整数：${raw || '(空)'}`)
      tokens.push(Number(raw))
      index = end + 1
      expectKey = false
      continue
    }
    const match = /^[^.[\]]+/.exec(normalized.slice(index))
    if (!match) throw new Error(`路径无法解析：${path}`)
    const key = match[0].trim()
    if (!expectKey && tokens.length) throw new Error(`路径缺少分隔符：${path}`)
    if (FORBIDDEN_KEYS.has(key)) throw new Error(`路径包含禁用键「${key}」`)
    tokens.push(key)
    index += match[0].length
    expectKey = false
  }
  if (!tokens.length) throw new Error(`路径无法解析：${path}`)
  return tokens
}

/** 路径的可读形式（用于提示与差异标签） */
export function formatJsonPath(tokens: JsonPathToken[]): string {
  return tokens
    .map((token, index) => {
      if (typeof token === 'number') return `[${token}]`
      return index === 0 ? token : `.${token}`
    })
    .join('')
}

/** 按路径取值；任一段不存在时抛错 */
export function getByPath(root: unknown, tokens: JsonPathToken[]): unknown {
  let current: unknown = root
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]
    if (current === null || typeof current !== 'object') {
      throw new Error(`路径在「${formatJsonPath(tokens.slice(0, index)) || '根'}」处不可下钻`)
    }
    if (typeof token === 'number') {
      if (!Array.isArray(current)) throw new Error(`路径「${formatJsonPath(tokens.slice(0, index + 1))}」不是数组`)
      if (token >= current.length) throw new Error(`数组下标越界：${formatJsonPath(tokens.slice(0, index + 1))}`)
      current = current[token]
      continue
    }
    const record = current as Record<string, unknown>
    if (!(token in record)) throw new Error(`路径不存在：${formatJsonPath(tokens.slice(0, index + 1))}`)
    current = record[token]
  }
  return current
}

/** 按路径赋值（中间节点必须已存在） */
export function setByPath(root: unknown, tokens: JsonPathToken[], value: unknown): void {
  const parent = getByPath(root, tokens.slice(0, -1))
  const last = tokens[tokens.length - 1]
  if (parent === null || typeof parent !== 'object') {
    throw new Error(`路径「${formatJsonPath(tokens.slice(0, -1)) || '根'}」不是可写入的容器`)
  }
  if (typeof last === 'number') {
    if (!Array.isArray(parent)) throw new Error(`路径「${formatJsonPath(tokens)}」的父级不是数组`)
    if (last >= parent.length) throw new Error(`数组下标越界：${formatJsonPath(tokens)}`)
    parent[last] = value
    return
  }
  ;(parent as Record<string, unknown>)[last] = value
}

/** 按路径删除（属性或数组元素） */
export function deleteByPath(root: unknown, tokens: JsonPathToken[]): void {
  const parent = getByPath(root, tokens.slice(0, -1))
  const last = tokens[tokens.length - 1]
  if (parent === null || typeof parent !== 'object') {
    throw new Error(`路径「${formatJsonPath(tokens.slice(0, -1)) || '根'}」不是可删除的容器`)
  }
  if (typeof last === 'number') {
    if (!Array.isArray(parent)) throw new Error(`路径「${formatJsonPath(tokens)}」的父级不是数组`)
    if (last >= parent.length) throw new Error(`数组下标越界：${formatJsonPath(tokens)}`)
    parent.splice(last, 1)
    return
  }
  delete (parent as Record<string, unknown>)[last]
}
