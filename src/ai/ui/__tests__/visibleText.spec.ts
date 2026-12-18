import { describe, expect, it } from 'vitest'
import { hasVisibleText } from '../visibleText'

describe('hasVisibleText', () => {
  it('空值与纯空白判为不可见', () => {
    expect(hasVisibleText(undefined)).toBe(false)
    expect(hasVisibleText(null)).toBe(false)
    expect(hasVisibleText('')).toBe(false)
    expect(hasVisibleText(' \n\t\r ')).toBe(false)
  })

  it('零宽字符判为不可见', () => {
    expect(hasVisibleText('\u200B')).toBe(false)
    expect(hasVisibleText('\u200C\u200D')).toBe(false)
    expect(hasVisibleText('\u2060')).toBe(false)
    expect(hasVisibleText('\uFEFF')).toBe(false)
    expect(hasVisibleText(' \u200B\n\uFEFF ')).toBe(false)
  })

  it('HTML 注释判为不可见', () => {
    expect(hasVisibleText('<!-- -->')).toBe(false)
    expect(hasVisibleText('<!--\n  -->')).toBe(false)
  })

  it('正常文本判为可见', () => {
    expect(hasVisibleText('完成')).toBe(true)
    expect(hasVisibleText('  <p>内容</p>  ')).toBe(true)
    expect(hasVisibleText('\u200B正文')).toBe(true)
  })
})
