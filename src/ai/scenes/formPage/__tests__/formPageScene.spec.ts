import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AiSceneContext, AiValidateItem } from '@/ai/core/types'
import type { PageSchema } from '@/components/designer/types'
import type { DataModel } from '@/components/WorkflowEditor/types'
import '@/components/designer/components'
import { createFormPageWorkspace } from '../workspace'
import { validateFormPageSchema } from '../validate'
import { FORM_PAGE_PROMPT_VERSION, describeFormPageScene } from '../prompt'
import { queryOptionValues } from '../../shared/bizOptions'
import { resetBizBindingCache } from '../../shared/bizBindingValidate'

// 业务/字段候选走真实接口：只 mock 数据层，校验逻辑与缓存仍走真实实现
vi.mock('../../shared/bizOptions', () => ({
  queryOptionValues: vi.fn(),
  queryComponentOptions: vi.fn(),
  formatOptionResult: vi.fn()
}))

const MODELS: DataModel[] = [
  { id: 'f-1', fieldKey: 'name', label: '设备名称', type: 'TEXT', required: true },
  { id: 'f-2', fieldKey: 'status', label: '状态', type: 'CODE' },
  {
    id: 'f-3',
    fieldKey: 'items',
    label: '明细',
    type: 'ARRAY_1000',
    subTable: true,
    children: [{ id: 'f-3-1', fieldKey: 'amount', label: '金额', type: 'DECIMAL' }]
  }
]

/** 构造测试用场景上下文 */
function createCtx(schema: PageSchema): AiSceneContext {
  return {
    bizId: 'view-1',
    runId: 'run-1',
    signal: new AbortController().signal,
    reportPlan: async () => {},
    params: {
      getSchema: () => schema,
      getPlatform: () => 'pc',
      getDataModel: () => MODELS
    }
  }
}

/** 已正确绑定模型字段的表单页面 */
function boundSchema(): PageSchema {
  return {
    pageName: '设备表单',
    components: [
      {
        type: 'card',
        id: 'card-1',
        label: '基础信息',
        children: [
          { type: 'input', id: 'input-1', label: '设备名称', field: 'name', modelFieldId: 'f-1' }
        ]
      }
    ]
  }
}

/** 取指定档位的首条校验项 */
function firstItem(items: AiValidateItem[], level: string): AiValidateItem | undefined {
  return items.find(item => item.level === level)
}

describe('formPage workspace', () => {
  it('索引列出模型字段清单（字段ID/字段名/中文名/子表字段）', async () => {
    const workspace = createFormPageWorkspace(createCtx(boundSchema()))
    const text = await workspace.index()
    expect(text).toContain('页面名称：设备表单')
    expect(text).toContain('数据模型字段（共 4 项')
    expect(text).toContain('f-1｜name｜设备名称｜TEXT/必填')
    expect(text).toContain('f-3-1｜amount｜金额｜DECIMAL')
    expect(text).toContain('input-1')
  })

  it('共享补丁引擎可用：children 追加子节点', async () => {
    const workspace = createFormPageWorkspace(createCtx(boundSchema()))
    const result = await workspace.patch({
      op: 'insert',
      target: 'children:card-1',
      content: JSON.stringify({ type: 'input', id: 'input-2', label: '状态', field: 'status', modelFieldId: 'f-2' })
    })
    expect(result.ok).toBe(true)
    expect(await workspace.read()).toContain('input-2')
  })
})

describe('formPage validate', () => {
  it('字段已绑定模型且字段名一致时 L3 通过', async () => {
    const result = await validateFormPageSchema(boundSchema(), 'pc', MODELS)
    const l3 = firstItem(result.items, 'L3')
    expect(l3?.ok).toBe(true)
    expect(l3?.message).toContain('字段名均来自数据模型')
  })

  it('有字段名但未绑定模型字段时 L3 失败', async () => {
    const schema: PageSchema = {
      pageName: '未绑定',
      components: [{ type: 'input', id: 'input-1', label: '设备名称', field: 'name' }]
    }
    const result = await validateFormPageSchema(schema, 'pc', MODELS)
    const l3 = firstItem(result.items, 'L3')
    expect(l3?.ok).toBe(false)
    expect(l3?.message).toContain('未绑定数据模型字段')
    expect(l3?.code).toBe('L3_FIELD_UNBOUND')
    expect(l3?.path).toBe('components[0].field')
  })

  it('字段名与模型字段不一致时 L3 失败并给出期望字段名', async () => {
    const schema: PageSchema = {
      pageName: '字段不一致',
      components: [{ type: 'input', id: 'input-1', label: '设备名称', field: 'deviceName', modelFieldId: 'f-1' }]
    }
    const result = await validateFormPageSchema(schema, 'pc', MODELS)
    const l3 = firstItem(result.items, 'L3')
    expect(l3?.ok).toBe(false)
    expect(l3?.code).toBe('L3_FIELD_MISMATCH')
    expect(l3?.hint).toContain('name')
  })

  it('绑定的模型字段不存在时 L3 失败', async () => {
    const schema: PageSchema = {
      pageName: '字段缺失',
      components: [{ type: 'input', id: 'input-1', label: '设备名称', field: 'name', modelFieldId: 'f-absent' }]
    }
    const result = await validateFormPageSchema(schema, 'pc', MODELS)
    const l3 = firstItem(result.items, 'L3')
    expect(l3?.ok).toBe(false)
    expect(l3?.code).toBe('L3_FIELD_MISSING')
  })

  it('循环容器的数据项字段豁免绑定校验', async () => {
    const schema: PageSchema = {
      pageName: '循环容器',
      components: [{ type: 'loopContainer', id: 'loop-1', field: 'row' }]
    }
    const result = await validateFormPageSchema(schema, 'pc', MODELS)
    const l3 = firstItem(result.items, 'L3')
    expect(l3?.ok).toBe(true)
  })

  it('未提供数据模型时跳过字段绑定校验', async () => {
    const result = await validateFormPageSchema(boundSchema(), 'pc', [])
    const l3 = firstItem(result.items, 'L3')
    expect(l3?.ok).toBe(true)
    expect(l3?.message).toContain('未提供数据模型')
  })
})

describe('formPage 对齐 dyPage', () => {
  beforeEach(() => {
    resetBizBindingCache()
    vi.mocked(queryOptionValues).mockReset()
    vi.mocked(queryOptionValues).mockResolvedValue({
      kind: 'business',
      items: [{ label: '设备台账', value: 'b-1' }]
    })
  })

  it('提示词带版本标记', () => {
    expect(FORM_PAGE_PROMPT_VERSION).toBe(2)
    expect(describeFormPageScene().startsWith('【formPage@2】')).toBe(true)
  })

  it('AI 插入组件时补齐物料默认子组件', async () => {
    const workspace = createFormPageWorkspace(createCtx({ pageName: '空表单', components: [] }))
    const result = await workspace.patch({
      op: 'replace',
      target: 'path:components',
      content: JSON.stringify([{ type: 'tabs', id: 'tabs-1', label: '标签页' }])
    })
    expect(result.ok).toBe(true)
    expect(result.summary).toContain('已补默认子组件')
    expect(await workspace.read()).toContain('tabPane')
  })

  it('未写字段名的组件不保留物料占位字段', async () => {
    const workspace = createFormPageWorkspace(createCtx({ pageName: '空表单', components: [] }))
    const result = await workspace.patch({
      op: 'replace',
      target: 'path:components',
      content: JSON.stringify([{ type: 'input', id: 'input-5', label: '备注' }])
    })
    expect(result.ok).toBe(true)
    const source = await workspace.read()
    expect(source).not.toContain('"field": "input"')
    // 业务视图不接受占位字段名，未绑定模型字段的组件保持无 field
    expect(source).not.toContain('modelFieldId')
  })

  it('归一化不破坏已绑定的模型字段', async () => {
    const workspace = createFormPageWorkspace(createCtx({ pageName: '空表单', components: [] }))
    const result = await workspace.patch({
      op: 'replace',
      target: 'path:components',
      content: JSON.stringify([{ type: 'input', id: 'input-9', label: '设备名称', field: 'name', modelFieldId: 'f-1' }])
    })
    expect(result.ok).toBe(true)
    const source = await workspace.read()
    expect(source).toContain('"modelFieldId": "f-1"')
    expect(source).toContain('"field": "name"')
  })

  it('业务绑定指向不存在的业务时 L3 报错', async () => {
    const schema: PageSchema = {
      pageName: '业务绑定',
      components: [{ type: 'card', id: 'card-1', label: '卡片', props: { businessId: 'b-missing' } }]
    }
    const result = await validateFormPageSchema(schema, 'pc', MODELS)
    const issue = result.items.find(item => item.code === 'L3_BIZ_BUSINESS')
    expect(issue?.ok).toBe(false)
    expect(result.ok).toBe(false)
  })
})
