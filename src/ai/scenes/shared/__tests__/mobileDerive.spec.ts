import { describe, expect, it } from 'vitest'
// 副作用导入：引导设计器组件注册，isKnownComponent 依赖 registry 已有组件清单
import '@/components/designer/components'
import type { PageSchema } from '@/components/designer/types'
import { deriveMobileSchema, formatDeriveSummary, MOBILE_DERIVE_RULES } from '../mobileDerive'

/** 构造 PC 页面：表格 + 卡片 + 通用表单 + 仅 PC 组件 */
function sampleSchema(): PageSchema {
  return {
    pageName: '设备台账',
    components: [
      {
        type: 'proTable',
        id: 'table-1',
        label: '设备列表',
        props: {
          columns: [
            { label: '设备名', prop: 'name' },
            { label: '状态', prop: 'status' }
          ]
        }
      },
      {
        type: 'card',
        id: 'card-1',
        label: '基础信息',
        children: [
          { type: 'input', id: 'input-1', label: '设备名', field: 'name', props: { placeholder: '请输入' } },
          { type: 'descriptions', id: 'desc-1', label: '详情' }
        ]
      }
    ]
  }
}

describe('mobileDerive', () => {
  it('映射表覆盖 12 类常用组件', () => {
    expect(MOBILE_DERIVE_RULES).toHaveLength(12)
  })

  it('表格换型为单元格：列定义转为单元格项', () => {
    const result = deriveMobileSchema(sampleSchema())
    const table = result.schema.components?.[0]
    expect(table?.type).toBe('cell')
    expect(table?.props?.title).toBe('设备列表')
    expect(table?.props?.items).toEqual([
      { title: '设备名', value: '' },
      { title: '状态', value: '' }
    ])
    const hit = result.hits.find(item => item.id === 'table-1')
    expect(hit).toMatchObject({ from: 'proTable', to: 'cell', mode: 'convert' })
  })

  it('卡片换型为单元格且子组件原样保留', () => {
    const result = deriveMobileSchema(sampleSchema())
    const card = result.schema.components?.[1]
    expect(card?.type).toBe('cell')
    expect(card?.children?.map(item => item.id)).toEqual(['input-1', 'desc-1'])
    expect(result.hits.find(item => item.id === 'card-1')).toMatchObject({ from: 'card', to: 'cell', mode: 'convert' })
  })

  it('映射表命中 keep 时只记录、不改型', () => {
    const result = deriveMobileSchema(sampleSchema())
    const input = result.hits.find(item => item.id === 'input-1')
    expect(input).toMatchObject({ from: 'input', to: 'input', mode: 'keep' })
    const card = result.schema.components?.[1]
    expect(card?.children?.[0]?.type).toBe('input')
  })

  it('未在映射表但移动端已注册的组件标为平台通用', () => {
    const result = deriveMobileSchema({
      pageName: '通用组件',
      components: [{ type: 'rate', id: 'rate-1', label: '评分' }]
    })
    expect(result.hits[0]).toMatchObject({ from: 'rate', to: 'rate', mode: 'keep-platform' })
    expect(result.unsupported).toHaveLength(0)
  })

  it('仅 PC 组件记入 unsupported 并原样保留', () => {
    const result = deriveMobileSchema(sampleSchema())
    expect(result.unsupported).toEqual([{ id: 'desc-1', label: '详情', type: 'descriptions', path: 'components[1].children[1]' }])
    expect(result.schema.components?.[1]?.children?.[1]?.type).toBe('descriptions')
  })

  it('派生不改动入参', () => {
    const schema = sampleSchema()
    deriveMobileSchema(schema)
    expect(schema.components?.[0]?.type).toBe('proTable')
    expect(schema.components?.[1]?.type).toBe('card')
  })

  it('摘要包含换型、通用与无法映射数量', () => {
    const summary = formatDeriveSummary(deriveMobileSchema(sampleSchema()))
    expect(summary).toContain('换型 2 个')
    expect(summary).toContain('无法映射 1 个')
    expect(summary).toContain('proTable → cell')
    expect(summary).toContain('descriptions')
  })
})
