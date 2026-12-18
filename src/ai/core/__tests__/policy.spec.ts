import { describe, expect, it } from 'vitest'
import { DEFAULT_BUDGET, DEFAULT_COMPACTION, DEFAULT_STUCK_FACTOR, parseScenePolicy, resolveScenePolicy } from '../policy'
import { DEFAULT_TIMEOUTS } from '../timeouts'

describe('parseScenePolicy', () => {
  it('空值与空字符串返回空覆盖', () => {
    expect(parseScenePolicy(null).value).toEqual({})
    expect(parseScenePolicy('   ').warnings).toEqual([])
  })

  it('坏 JSON 整段忽略并提示', () => {
    const { value, warnings } = parseScenePolicy('{ bad json')
    expect(value).toEqual({})
    expect(warnings[0]).toContain('无法解析')
  })

  it('非对象与不支持的版本忽略', () => {
    expect(parseScenePolicy('[]').warnings[0]).toContain('必须是 JSON 对象')
    expect(parseScenePolicy('{"version":2,"budget":{"maxSteps":9}}').value).toEqual({})
  })

  it('只接受白名单键，未知键给提示', () => {
    const { value, warnings } = parseScenePolicy('{"budget":{"maxSteps":120,"foo":1},"bar":true}')
    expect(value.budget).toEqual({ maxSteps: 120 })
    expect(warnings.join('|')).toContain('budget.foo')
    expect(warnings.join('|')).toContain('bar')
  })

  it('越界值逐项忽略，不 clamp', () => {
    const { value, warnings } = parseScenePolicy(
      '{"budget":{"maxSteps":0,"maxTokens":-1},"timeouts":{"modelMs":1,"toolMs":30000}}'
    )
    expect(value.budget).toEqual({})
    expect(value.timeouts).toEqual({ toolMs: 30000 })
    expect(warnings).toHaveLength(3)
  })

  it('非数字超时给提示', () => {
    const { value, warnings } = parseScenePolicy('{"timeouts":{"runMs":"300000"}}')
    expect(value.timeouts).toEqual({})
    expect(warnings[0]).toContain('必须是数字')
  })

  it('压缩参数按范围解析，越界忽略', () => {
    const ok = parseScenePolicy('{"compaction":{"keepRecent":10,"headChars":500}}')
    expect(ok.value.compaction).toEqual({ keepRecent: 10, headChars: 500 })
    const bad = parseScenePolicy('{"compaction":{"keepRecent":0,"headChars":50}}')
    expect(bad.value.compaction).toEqual({})
    expect(bad.warnings).toHaveLength(2)
    expect(parseScenePolicy('{"compaction":{"unknown":1}}').warnings[0]).toContain('compaction.unknown')
  })

  it('stuckFactor 按范围解析', () => {
    expect(parseScenePolicy('{"stuckFactor":5}').value.stuckFactor).toBe(5)
    expect(parseScenePolicy('{"stuckFactor":0.5}').value.stuckFactor).toBeUndefined()
    expect(parseScenePolicy('{"stuckFactor":0.5}').warnings[0]).toContain('stuckFactor')
  })
})

describe('resolveScenePolicy', () => {
  it('无配置时使用默认预算与超时', () => {
    const resolved = resolveScenePolicy({})
    expect(resolved.budget).toEqual(DEFAULT_BUDGET)
    expect(resolved.timeouts).toEqual(DEFAULT_TIMEOUTS)
  })

  it('步数默认 1000，上限 5000 内生效、越界降级', () => {
    expect(resolveScenePolicy({}).budget.maxSteps).toBe(1000)
    expect(resolveScenePolicy({ maxSteps: 5000 }).budget.maxSteps).toBe(5000)
    const overflow = resolveScenePolicy({ policyJson: '{"budget":{"maxSteps":6000}}' })
    expect(overflow.budget.maxSteps).toBe(1000)
    expect(overflow.warnings.join('|')).toContain('maxSteps')
  })

  it('场景列覆盖默认，policyJson 再覆盖场景列', () => {
    const resolved = resolveScenePolicy({
      maxSteps: 80,
      maxTokensPerRun: 50000,
      policyJson: '{"budget":{"maxSteps":150,"maxTokens":120000}}'
    })
    expect(resolved.budget.maxSteps).toBe(150)
    expect(resolved.budget.maxTokens).toBe(120000)
  })

  it('上下文窗口默认取模型能力，policy 可下调', () => {
    expect(resolveScenePolicy({ contextWindow: 128000 }).budget.contextWindow).toBe(128000)
    expect(
      resolveScenePolicy({ contextWindow: 128000, policyJson: '{"budget":{"contextWindow":32000}}' }).budget
        .contextWindow
    ).toBe(32000)
  })

  it('非法 policy 降级默认且不抛错', () => {
    const resolved = resolveScenePolicy({ maxSteps: 50, policyJson: 'not-json' })
    expect(resolved.budget.maxSteps).toBe(50)
    expect(resolved.warnings.length).toBeGreaterThan(0)
  })

  it('压缩与卡住倍数可覆盖，缺省回退默认', () => {
    const resolved = resolveScenePolicy({
      policyJson: '{"compaction":{"keepRecent":3,"headChars":800},"stuckFactor":4}'
    })
    expect(resolved.compaction).toEqual({ keepRecent: 3, headChars: 800 })
    expect(resolved.stuckFactor).toBe(4)

    const fallback = resolveScenePolicy({})
    expect(fallback.compaction).toEqual(DEFAULT_COMPACTION)
    expect(fallback.stuckFactor).toBe(DEFAULT_STUCK_FACTOR)
  })
})
