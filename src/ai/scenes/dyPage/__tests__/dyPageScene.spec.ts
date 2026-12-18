import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AiSceneContext } from '@/ai/core/types'
import type { PageSchema } from '@/components/designer/types'
import '@/components/designer/components'
import { createDyPageWorkspace } from '../workspace'
import { validateDyPageSchema } from '../validate'
import { getByPath, parseJsonPath, setByPath } from '../../shared/jsonPath'
import type { OptionQueryResult } from '../../shared/bizOptions'
import { queryOptionValues } from '../../shared/bizOptions'
import { resetBizBindingCache } from '../../shared/bizBindingValidate'

// 业务绑定校验依赖真实接口：这里只 mock 数据层，校验逻辑与缓存仍走真实实现
vi.mock('../../shared/bizOptions', () => ({
  queryOptionValues: vi.fn(),
  queryComponentOptions: vi.fn(),
  formatOptionResult: vi.fn()
}))

/** 构造测试用场景上下文（工作副本从传入 schema 复制） */
function createCtx(schema: PageSchema): AiSceneContext {
  return {
    bizId: 'biz-1',
    runId: 'run-1',
    signal: new AbortController().signal,
    reportPlan: async () => {},
    params: {
      getSchema: () => schema,
      getPlatform: () => 'pc'
    }
  }
}

/** 两组件页面：容器 card 内嵌一个输入框 */
function sampleSchema(): PageSchema {
  return {
    pageName: '设备台账',
    components: [
      {
        type: 'card',
        id: 'card-1',
        label: '查询区',
        children: [
          { type: 'input', id: 'input-1', label: '设备名', field: 'name', props: { placeholder: '请输入' } }
        ]
      }
    ]
  }
}

describe('jsonPath', () => {
  it('解析点号与数组下标', () => {
    expect(parseJsonPath('components[2].props.label')).toEqual(['components', 2, 'props', 'label'])
    expect(parseJsonPath('$.slots.header[0]')).toEqual(['slots', 'header', 0])
  })

  it('拒绝原型相关键', () => {
    expect(() => parseJsonPath('__proto__.polluted')).toThrow('禁用键')
    expect(() => parseJsonPath('a.constructor')).toThrow('禁用键')
  })

  it('按路径读写', () => {
    const root = { a: { b: [{ c: 1 }] } }
    const tokens = parseJsonPath('a.b[0].c')
    expect(getByPath(root, tokens)).toBe(1)
    setByPath(root, tokens, 2)
    expect(root.a.b[0].c).toBe(2)
  })

  it('路径不存在时抛错', () => {
    expect(() => getByPath({ a: 1 }, parseJsonPath('a.b'))).toThrow('不可下钻')
    expect(() => getByPath({ a: [1] }, parseJsonPath('a[3]'))).toThrow('越界')
  })
})

describe('dyPage workspace', () => {
  it('索引输出页面摘要与组件清单', async () => {
    const workspace = createDyPageWorkspace(createCtx(sampleSchema()))
    const text = await workspace.index()
    expect(text).toContain('页面名称：设备台账')
    expect(text).toContain('card-1')
    expect(text).toContain('input-1')
  })

  it('按行区间读取格式化 JSON', async () => {
    const workspace = createDyPageWorkspace(createCtx(sampleSchema()))
    const text = await workspace.read({ from: 1, to: 2 })
    expect(text.split('\n')).toHaveLength(2)
    expect(text.startsWith('1 | {')).toBe(true)
  })

  it('node 定位替换节点', async () => {
    const workspace = createDyPageWorkspace(createCtx(sampleSchema()))
    const result = await workspace.patch({
      op: 'replace',
      target: 'node:input-1',
      content: JSON.stringify({ type: 'input', id: 'input-1', label: '设备名称', field: 'name' })
    })
    expect(result.ok).toBe(true)
    expect(await workspace.read()).toContain('设备名称')
  })

  it('path 定位赋值', async () => {
    const workspace = createDyPageWorkspace(createCtx(sampleSchema()))
    const result = await workspace.patch({ op: 'replace', target: 'path:components[0].children[0].props.placeholder', content: '"请输入设备名称"' })
    expect(result.ok).toBe(true)
    expect(await workspace.read()).toContain('请输入设备名称')
  })

  it('children 定位插入子节点', async () => {
    const workspace = createDyPageWorkspace(createCtx(sampleSchema()))
    const result = await workspace.patch({
      op: 'insert',
      target: 'children:card-1',
      content: JSON.stringify({ type: 'select', id: 'select-1', label: '状态', field: 'status' })
    })
    expect(result.ok).toBe(true)
    expect(await workspace.read()).toContain('select-1')
  })

  it('未知 id 拒绝；插入节点的重复 id 自动重分配', async () => {
    const workspace = createDyPageWorkspace(createCtx(sampleSchema()))
    const missing = await workspace.patch({ op: 'delete', target: 'node:absent' })
    expect(missing.ok).toBe(false)

    const duplicated = await workspace.patch({
      op: 'insert',
      target: 'children:card-1',
      content: JSON.stringify({ type: 'input', id: 'input-1' })
    })
    expect(duplicated.ok).toBe(true)
    expect(duplicated.summary).toContain('id 冲突已重分配')
    const text = await workspace.read()
    // 原节点 id 不变，插入的副本拿到新 id
    expect(text.match(/"id": "input-1"/g)).toHaveLength(1)
  })

  it('写入业务列表节点时自动补齐默认工具栏按钮', async () => {
    const workspace = createDyPageWorkspace(createCtx({ pageName: '列表页', components: [] }))
    const result = await workspace.patch({
      op: 'replace',
      target: 'path:components',
      content: JSON.stringify([
        { type: 'bizTable', id: 'list-1', props: { businessId: 'b1', detailView: { code: 'v1', version: 1 } } }
      ])
    })
    expect(result.ok).toBe(true)
    expect(result.summary).toContain('已补默认子组件：headerChildren 5 个')
    const text = await workspace.read()
    expect((text.match(/"type": "button"/g) ?? []).length).toBe(5)
  })

  it('显式空数组不补默认按钮', async () => {
    const workspace = createDyPageWorkspace(createCtx({ pageName: '只读列表', components: [] }))
    const result = await workspace.patch({
      op: 'replace',
      target: 'path:components',
      content: JSON.stringify([
        {
          type: 'bizTable',
          id: 'list-1',
          props: { businessId: 'b1', detailView: { code: 'v1', version: 1 } },
          headerChildren: []
        }
      ])
    })
    expect(result.ok).toBe(true)
    expect(result.summary).toContain('按显式空数组跳过默认子组件：headerChildren')
    expect(await workspace.read()).not.toContain('"type": "button"')
  })
})

describe('dyPage validate', () => {
  it('空页面 L1 结构通过', async () => {
    const result = await validateDyPageSchema({ pageName: '空页面', components: [] }, 'pc')
    const l1 = result.items.find(item => item.level === 'L1')
    expect(l1?.ok).toBe(true)
  })

  it('components 非数组时 L1 失败', async () => {
    const result = await validateDyPageSchema({ pageName: '坏页面', components: 'x' } as unknown as PageSchema, 'pc')
    const l1 = result.items.find(item => item.level === 'L1')
    expect(l1?.ok).toBe(false)
    expect(l1?.message).toContain('components 必须是数组')
  })

  it('组件 id 重复时 L3 失败', async () => {
    const schema: PageSchema = {
      pageName: '重复 id',
      components: [
        { type: 'input', id: 'same' },
        { type: 'input', id: 'same' }
      ]
    }
    const result = await validateDyPageSchema(schema, 'pc')
    const l3 = result.items.find(item => item.level === 'L3')
    expect(l3?.ok).toBe(false)
    expect(l3?.message).toContain('组件 id 重复')
  })

  it('接口引用不存在时 L3 失败', async () => {
    const schema: PageSchema = {
      pageName: '接口引用',
      components: [{ type: 'table', id: 'table-1', props: { apiId: 'api-missing' } }],
      apis: [{ id: 'api-1', name: '列表', type: 'config' }]
    }
    const result = await validateDyPageSchema(schema, 'pc')
    const l3 = result.items.find(item => item.level === 'L3')
    expect(l3?.ok).toBe(false)
    expect(l3?.message).toContain('api-missing')
  })
})

/** 业务列表最小可用形态：其余必填属性给合法值，避免干扰断言 */
function bizTableSchema(props: Record<string, unknown>): PageSchema {
  return {
    pageName: '设备台账',
    components: [
      {
        type: 'bizTable',
        id: 'list-1',
        props: { businessId: 'b1', detailView: { code: 'v1', version: 1 }, ...props }
      }
    ]
  }
}

/** 默认候选：业务 b1 存在，视图 v1 存在 */
function mockOptions(business: OptionQueryResult): void {
  vi.mocked(queryOptionValues).mockImplementation(async params => {
    if (params.kind === 'business') return business
    if (params.kind === 'view') {
      return { kind: 'view', items: [{ label: '设备详情', value: { code: 'v1', version: 1 } }] }
    }
    return { kind: params.kind, items: [] }
  })
}

describe('dyPage validate · 候选与业务绑定', () => {
  beforeEach(() => {
    resetBizBindingCache()
    vi.mocked(queryOptionValues).mockReset()
    mockOptions({ kind: 'business', items: [{ label: '设备台账', value: 'b1' }] })
  })

  it('枚举越界在 L2 报错并定位到具体属性', async () => {
    const result = await validateDyPageSchema(bizTableSchema({ selectionMode: 'weird' }), 'pc')
    const issue = result.items.find(item => item.code === 'L2_ENUM')
    expect(issue?.ok).toBe(false)
    expect(issue?.path).toContain('props.selectionMode')
    expect(result.ok).toBe(false)
  })

  it('未声明属性只提醒，不阻断', async () => {
    const result = await validateDyPageSchema(bizTableSchema({ unknownProp: 1 }), 'pc')
    const warn = result.items.find(item => item.code === 'L2_UNKNOWN_PROP')
    expect(warn?.ok).toBe(true)
    expect(warn?.severity).toBe('warn')
    expect(warn?.message).toContain('unknownProp')
    expect(result.items.some(item => item.level === 'L2' && !item.ok)).toBe(false)
  })

  it('工具栏为空时提醒，关闭 showToolbar 后不提醒', async () => {
    const empty = await validateDyPageSchema(bizTableSchema({}), 'pc')
    const warn = empty.items.find(item => item.code === 'L2_DEFAULT_CHILDREN')
    expect(warn?.ok).toBe(true)
    expect(warn?.severity).toBe('warn')
    expect(warn?.message).toContain('headerChildren 为空')

    const off = await validateDyPageSchema(bizTableSchema({ showToolbar: false }), 'pc')
    expect(off.items.some(item => item.code === 'L2_DEFAULT_CHILDREN')).toBe(false)
  })

  it('业务 id 不存在时 L3 失败', async () => {
    mockOptions({ kind: 'business', items: [{ label: '设备维修', value: 'b2' }] })
    const result = await validateDyPageSchema(bizTableSchema({ businessId: 'b9' }), 'pc')
    const issue = result.items.find(item => item.code === 'L3_BIZ_BUSINESS')
    expect(issue?.ok).toBe(false)
    expect(issue?.message).toContain('b9')
    expect(result.items.find(item => item.level === 'L3')?.ok).toBe(false)
  })

  it('业务接口失败时降级为说明，不阻断', async () => {
    mockOptions({ kind: 'business', items: [], error: '网络不可用' })
    const result = await validateDyPageSchema(bizTableSchema({}), 'pc')
    expect(result.items.some(item => item.code === 'L3_BIZ_BUSINESS')).toBe(false)
    const l3 = result.items.find(item => item.level === 'L3')
    expect(l3?.ok).toBe(true)
    expect(l3?.message).toContain('已跳过业务绑定校验')
    expect(l3?.message).toContain('网络不可用')
  })
})
