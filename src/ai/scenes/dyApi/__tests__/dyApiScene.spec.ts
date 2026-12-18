import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AiSceneContext, AiToolContext } from '@/ai/core/types'
import type { DfDefinition, DfNodeTypeMeta } from '@/components/DataFlowEditor/types/meta'
import { createDyApiTools } from '../tools'
import { createDyApiWorkspace, type DyApiSnapshot } from '../workspace'
import { createMetaCache } from '../meta'
import { validateDyApiConfig } from '../validate'
import { DY_API_PROMPT_VERSION, describeDyApiScene } from '../prompt'
import { DY_API_DEFAULT_SCRIPTS } from '@/views/system/dyapi/utils/options'

// 数据层 mock：校验与元数据查询走真实实现，只替换 HTTP
const api = vi.hoisted(() => ({
  validateDraft: vi.fn(),
  metaTables: vi.fn(),
  metaColumns: vi.fn()
}))

const flowApi = vi.hoisted(() => ({
  nodeTypes: vi.fn()
}))

vi.mock('@/api/modules/system/dyApi', () => ({ dyApi: () => api }))
vi.mock('@/api/modules/system/dataFlow', () => ({ dataFlow: () => flowApi }))

/** 节点类型元数据（流程场景 mock 用） */
const nodeType = (over: Partial<DfNodeTypeMeta> & Pick<DfNodeTypeMeta, 'type'>): DfNodeTypeMeta => ({
  displayName: over.type,
  group: 'process',
  origin: 'builtin',
  inputArity: 1,
  outputArity: 1,
  properties: [],
  ...over
})

/** 平台下发的节点类型（读表 → 接口输出；写节点单列） */
const FLOW_NODE_TYPES: DfNodeTypeMeta[] = [
  nodeType({
    type: 'builtin:dbRead',
    displayName: '库表读取',
    group: 'read',
    inputArity: 0,
    outputArity: 1,
    properties: [{ name: 'sql', label: 'SQL', type: 'sql', required: true }]
  }),
  nodeType({ type: 'builtin:dbWrite', displayName: '库表写入', group: 'write', inputArity: 1, outputArity: 0, write: true }),
  nodeType({ type: 'builtin:apiOut', displayName: '接口输出', group: 'output', inputArity: 1, outputArity: 0, sink: true })
]

/** 合法流程：读表 → 接口输出 */
const validFlow = (): DfDefinition => ({
  nodes: [
    { id: 'n1', type: 'builtin:dbRead', name: '读用户', properties: { sql: 'select id from sys_user' } },
    { id: 'n2', type: 'builtin:apiOut', name: '输出' }
  ],
  edges: [{ id: 'e1', source: 'n1', target: 'n2' }]
})

/** 基础配置 */
const baseConfig = (over: Partial<DynamicApi> = {}): DynamicApi => ({
  name: '用户列表',
  path: '/demo/users',
  methods: ['GET'],
  apiType: 'SQL',
  dsName: '',
  script: 'SELECT * FROM sys_user',
  enable: true,
  perms: [],
  responseFields: [],
  ...over
})

/** 构造场景上下文（快照写入 sink） */
const createCtx = (config: DynamicApi, sink?: { snapshot: DyApiSnapshot | null }) => {
  const ctx = {
    bizId: 'api-1',
    runId: 'run-1',
    signal: new AbortController().signal,
    reportPlan: vi.fn(async () => {}),
    params: {
      getConfig: () => config,
      onSnapshot: (snapshot: DyApiSnapshot) => {
        if (sink) sink.snapshot = snapshot
      }
    }
  }
  return ctx as unknown as AiSceneContext
}

/** 构造工具上下文 */
const createToolCtx = (workspace: ReturnType<typeof createDyApiWorkspace>, params: Record<string, unknown>) =>
  ({
    sceneKey: 'dyApi',
    runId: 'run-1',
    bizId: 'api-1',
    workspace,
    signal: new AbortController().signal,
    reportPlan: vi.fn(async () => {}),
    params
  }) as unknown as AiToolContext

/** 取工具 */
const toolOf = (id: string) => {
  const tool = createDyApiTools().find(item => item.id === id)
  if (!tool) throw new Error(`工具 ${id} 未注册`)
  return tool
}

beforeEach(() => {
  vi.resetAllMocks()
  api.validateDraft.mockResolvedValue({ data: { ok: true, apiType: 'SQL', issues: [] } })
  api.metaTables.mockResolvedValue({ data: [] })
  api.metaColumns.mockResolvedValue({ data: [] })
  flowApi.nodeTypes.mockResolvedValue({ data: FLOW_NODE_TYPES })
})

describe('dyApi workspace patch', () => {
  it('field:name 替换并回传快照', async () => {
    const sink: { snapshot: DyApiSnapshot | null } = { snapshot: null }
    const workspace = createDyApiWorkspace(createCtx(baseConfig(), sink))
    const result = await workspace.patch({ op: 'replace', target: 'field:name', content: '"用户查询"' })
    expect(result.ok).toBe(true)
    expect(sink.snapshot?.config.name).toBe('用户查询')
  })

  it('拒绝白名单外的配置项', async () => {
    const workspace = createDyApiWorkspace(createCtx(baseConfig()))
    const result = await workspace.patch({ op: 'replace', target: 'field:enable', content: 'false' })
    expect(result.ok).toBe(false)
    expect(result.summary).toContain('不支持修改配置项')
  })

  it('必填配置项不能 delete', async () => {
    const workspace = createDyApiWorkspace(createCtx(baseConfig()))
    const result = await workspace.patch({ op: 'delete', target: 'field:path' })
    expect(result.ok).toBe(false)
    expect(result.summary).toContain('必填配置')
  })

  it('script 整体替换产出差异', async () => {
    const workspace = createDyApiWorkspace(createCtx(baseConfig()))
    const result = await workspace.patch({ op: 'replace', target: 'script', content: 'SELECT 1' })
    expect(result.ok).toBe(true)
    expect(result.diff?.[0]?.label).toBe('脚本')
    expect(result.diff?.[0]?.added ?? 0).toBeGreaterThan(0)
  })

  it('fields 按大小写去重后整体替换', async () => {
    const sink: { snapshot: DyApiSnapshot | null } = { snapshot: null }
    const workspace = createDyApiWorkspace(createCtx(baseConfig(), sink))
    const result = await workspace.patch({
      op: 'replace',
      target: 'fields',
      content: '[{"name":"id"},{"name":"ID"},{"name":"user_name"}]'
    })
    expect(result.ok).toBe(true)
    expect(sink.snapshot?.config.responseFields?.map(field => field.name)).toEqual(['id', 'user_name'])
  })

  it('接口类型切换时按新类型补齐模板', async () => {
    const sink: { snapshot: DyApiSnapshot | null } = { snapshot: null }
    const workspace = createDyApiWorkspace(createCtx(baseConfig({ apiType: 'SCRIPT', script: '' }), sink))
    const result = await workspace.patch({ op: 'replace', target: 'field:apiType', content: '"SQL"' })
    expect(result.ok).toBe(true)
    expect(sink.snapshot?.config.apiType).toBe('SQL')
    expect(sink.snapshot?.config.script).toContain('SELECT')
  })

  it('按行区间读取脚本', async () => {
    const workspace = createDyApiWorkspace(createCtx(baseConfig({ script: 'a\nb\nc\nd' })))
    const text = await workspace.read({ from: 2, to: 3 })
    expect(text).toContain('2 | b')
    expect(text).toContain('3 | c')
    expect(text).not.toContain('4 | d')
  })
})

describe('dyApi validate L1/L2', () => {
  it('路径不合法时 L1 不通过且跳过后端校验', async () => {
    const result = await validateDyApiConfig({ config: baseConfig({ path: 'bad' }), meta: createMetaCache() })
    const l1 = result.items.find(item => item.level === 'L1')
    expect(l1?.ok).toBe(false)
    expect(result.ok).toBe(false)
    expect(api.validateDraft).not.toHaveBeenCalled()
  })

  it('后端 ERROR 映射为失败项', async () => {
    api.validateDraft.mockResolvedValue({
      data: { ok: false, apiType: 'SQL', issues: [{ level: 'ERROR', field: 'script', message: '只允许 select' }] }
    })
    const result = await validateDyApiConfig({ config: baseConfig(), meta: createMetaCache() })
    const l2 = result.items.filter(item => item.level === 'L2')
    expect(l2.some(item => !item.ok && item.message?.includes('只允许 select'))).toBe(true)
    expect(result.ok).toBe(false)
  })

  it('后端 WARNING 记为提醒且不影响通过', async () => {
    api.validateDraft.mockResolvedValue({
      data: {
        ok: true,
        apiType: 'SQL',
        issues: [{ level: 'WARNING', field: 'script', message: '建议加索引' }],
        responseFields: null
      }
    })
    api.metaTables.mockResolvedValue({ data: [{ name: 'sys_user', comment: '用户表', tableType: 'TABLE' }] })
    api.metaColumns.mockResolvedValue({ data: [{ name: 'id', type: 'bigint' }] })
    const result = await validateDyApiConfig({ config: baseConfig(), meta: createMetaCache() })
    expect(result.ok).toBe(true)
    expect(result.items.some(item => item.ok && item.severity === 'warn' && item.message?.includes('建议加索引'))).toBe(true)
  })

  it('表绑定类写回后端清洗后的响应字段', async () => {
    api.validateDraft.mockResolvedValue({
      data: {
        ok: true,
        apiType: 'TABLE',
        issues: [],
        responseFields: [{ name: 'id' }, { name: 'user_name' }]
      }
    })
    api.metaTables.mockResolvedValue({ data: [{ name: 'sys_user', comment: '用户表', tableType: 'TABLE' }] })
    api.metaColumns.mockResolvedValue({
      data: [
        { name: 'id', type: 'bigint', managed: true },
        { name: 'user_name', type: 'varchar' }
      ]
    })
    const config = baseConfig({ apiType: 'TABLE', tableName: 'sys_user', crudType: 'LIST', responseFields: [] })
    const result = await validateDyApiConfig({ config, meta: createMetaCache() })
    expect(config.responseFields?.map(field => field.name)).toEqual(['id', 'user_name'])
    expect(result.ok).toBe(true)
  })

  it('表不存在时 L3 报错', async () => {
    api.validateDraft.mockResolvedValue({
      data: { ok: true, apiType: 'TABLE', issues: [], responseFields: [{ name: 'id' }] }
    })
    api.metaTables.mockResolvedValue({ data: [{ name: 'sys_role', comment: '角色', tableType: 'TABLE' }] })
    const config = baseConfig({ apiType: 'TABLE', tableName: 'sys_user', crudType: 'LIST' })
    const result = await validateDyApiConfig({ config, meta: createMetaCache() })
    expect(result.ok).toBe(false)
    expect(result.items.some(item => !item.ok && item.message?.includes('不存在表/视图'))).toBe(true)
  })

  it('视图不能做写入操作', async () => {
    api.validateDraft.mockResolvedValue({
      data: { ok: true, apiType: 'TABLE', issues: [], responseFields: [{ name: 'id' }] }
    })
    api.metaTables.mockResolvedValue({ data: [{ name: 'v_user', comment: '', tableType: 'VIEW' }] })
    api.metaColumns.mockResolvedValue({ data: [{ name: 'id', type: 'bigint' }] })
    const config = baseConfig({ apiType: 'TABLE', tableName: 'v_user', crudType: 'UPDATE' })
    const result = await validateDyApiConfig({ config, meta: createMetaCache() })
    expect(result.items.some(item => !item.ok && item.message?.includes('视图'))).toBe(true)
  })
})

describe('dyApi readTableMeta', () => {
  it('按注释关键字命中、无注释标注、VIEW 标记与截断提示', async () => {
    api.metaTables.mockResolvedValue({
      data: [
        { name: 'sys_user', comment: '用户表', tableType: 'TABLE' },
        { name: 'v_user_info', comment: '用户信息视图', tableType: 'VIEW' },
        { name: 'sys_role', comment: '', tableType: 'TABLE' }
      ]
    })
    const workspace = createDyApiWorkspace(createCtx(baseConfig()))
    const toolCtx = createToolCtx(workspace, {})
    const tool = toolOf('readTableMeta')

    const hit = await tool.execute({ kind: 'tables', keyword: '用户' }, toolCtx)
    expect(hit.content).toContain('sys_user｜用户表｜TABLE')
    expect(hit.content).toContain('v_user_info｜用户信息视图｜VIEW')

    const all = await tool.execute({ kind: 'tables' }, toolCtx)
    expect(all.content).toContain('sys_role｜（无注释）｜TABLE')
    // 同一 run 内表清单只请求一次
    expect(api.metaTables).toHaveBeenCalledTimes(1)

    const limited = await tool.execute({ kind: 'tables', limit: 1 }, toolCtx)
    expect(limited.content).toContain('按 limit 仅显示前 1 张')
  })

  it('列明细标注物理类型与系统维护列', async () => {
    api.metaTables.mockResolvedValue({
      data: [{ name: 'sys_user', comment: '用户表', tableType: 'TABLE' }]
    })
    api.metaColumns.mockResolvedValue({
      data: [
        { name: 'id', type: 'bigint', kind: 'ID', comment: '主键', managed: true },
        { name: 'user_name', type: 'varchar(50)', kind: 'STRING', comment: '登录账号' }
      ]
    })
    const workspace = createDyApiWorkspace(createCtx(baseConfig()))
    const toolCtx = createToolCtx(workspace, {})
    const result = await toolOf('readTableMeta').execute({ kind: 'columns', table: 'sys_user' }, toolCtx)
    expect(result.content).toContain('表 sys_user（用户表，TABLE，2 列）')
    expect(result.content).toContain('- id｜bigint｜ID｜主键｜系统维护')
    expect(result.content).toContain('- user_name｜varchar(50)｜STRING｜登录账号')
  })

  it('未知表给出提示而不是编造', async () => {
    api.metaTables.mockResolvedValue({ data: [{ name: 'sys_user', comment: '用户表', tableType: 'TABLE' }] })
    const workspace = createDyApiWorkspace(createCtx(baseConfig()))
    const result = await toolOf('readTableMeta').execute(
      { kind: 'columns', table: 'sys_not_exist' },
      createToolCtx(workspace, {})
    )
    expect(result.content).toContain('不存在')
  })
})

describe('dyApi prompt', () => {
  it('提示词以版本标记开头并强调表结构以查询结果为准', () => {
    const text = describeDyApiScene()
    expect(text.startsWith(`【dyApi@${DY_API_PROMPT_VERSION}】`)).toBe(true)
    expect(text).toContain('不得凭记忆编造表名')
    expect(text).toContain('readTableMeta')
  })

  it('提示词覆盖数据处理流的工具、补丁定位与约束', () => {
    const text = describeDyApiScene()
    expect(text).toContain('readFlowMeta')
    expect(text).toContain('flow/node:<节点ID>')
    expect(text).toContain('edge:<连线ID>')
    expect(text).toContain('必须恰好一个、必须是末端节点')
    expect(text).toContain('匿名接口不得包含写节点')
  })
})

describe('dyApi 数据处理流补丁', () => {
  /** 数据处理流类配置（脚本不使用，流程为初始定义） */
  const flowConfig = (over: Partial<DynamicApi> = {}) =>
    baseConfig({ apiType: 'DATA_FLOW', script: '', flow: validFlow(), ...over })

  it('flow 整体替换并回传快照', async () => {
    const sink: { snapshot: DyApiSnapshot | null } = { snapshot: null }
    const workspace = createDyApiWorkspace(createCtx(flowConfig(), sink))
    const result = await workspace.patch({
      op: 'replace',
      target: 'flow',
      content: JSON.stringify({
        nodes: [
          { id: 'a', type: 'builtin:dbRead' },
          { id: 'b', type: 'builtin:apiOut' }
        ],
        edges: [{ id: 'x', source: 'a', target: 'b' }]
      })
    })
    expect(result.ok).toBe(true)
    expect(sink.snapshot?.config.flow?.nodes.map(node => node.id)).toEqual(['a', 'b'])
    expect(sink.snapshot?.config.flow?.edges).toHaveLength(1)
  })

  it('flow 拒绝没有节点的定义', async () => {
    const workspace = createDyApiWorkspace(createCtx(flowConfig()))
    const result = await workspace.patch({
      op: 'replace',
      target: 'flow',
      content: JSON.stringify({ nodes: [], edges: [] })
    })
    expect(result.ok).toBe(false)
    expect(result.summary).toContain('至少需要一个节点')
  })

  it('flow/node:<ID> 新增节点，重复新增被拒绝', async () => {
    const sink: { snapshot: DyApiSnapshot | null } = { snapshot: null }
    const workspace = createDyApiWorkspace(createCtx(flowConfig(), sink))
    const inserted = await workspace.patch({
      op: 'insert',
      target: 'flow/node:n3',
      content: JSON.stringify({ type: 'builtin:dbWrite', name: '写库' })
    })
    expect(inserted.ok).toBe(true)
    expect(sink.snapshot?.config.flow?.nodes.map(node => node.id)).toEqual(['n1', 'n2', 'n3'])
    const again = await workspace.patch({
      op: 'insert',
      target: 'flow/node:n3',
      content: JSON.stringify({ type: 'builtin:dbWrite' })
    })
    expect(again.ok).toBe(false)
    expect(again.summary).toContain('已存在节点')
  })

  it('flow/node:<ID> 缺少 type 时拒绝', async () => {
    const workspace = createDyApiWorkspace(createCtx(flowConfig()))
    const result = await workspace.patch({
      op: 'insert',
      target: 'flow/node:n3',
      content: JSON.stringify({ name: '缺类型' })
    })
    expect(result.ok).toBe(false)
    expect(result.summary).toContain('必须提供 type')
  })

  it('flow/node:<ID> 删除节点时同时移除其连线', async () => {
    const sink: { snapshot: DyApiSnapshot | null } = { snapshot: null }
    const workspace = createDyApiWorkspace(createCtx(flowConfig(), sink))
    const result = await workspace.patch({ op: 'delete', target: 'flow/node:n2' })
    expect(result.ok).toBe(true)
    expect(result.summary).toContain('1 条连线')
    expect(sink.snapshot?.config.flow?.nodes.map(node => node.id)).toEqual(['n1'])
    expect(sink.snapshot?.config.flow?.edges).toEqual([])
  })

  it('edge:<ID> 新增与删除连线', async () => {
    const sink: { snapshot: DyApiSnapshot | null } = { snapshot: null }
    const workspace = createDyApiWorkspace(createCtx(flowConfig(), sink))
    const inserted = await workspace.patch({
      op: 'insert',
      target: 'edge:e2',
      content: JSON.stringify({ source: 'n1', target: 'n2' })
    })
    expect(inserted.ok).toBe(true)
    expect(sink.snapshot?.config.flow?.edges.map(edge => edge.id)).toEqual(['e1', 'e2'])
    const removed = await workspace.patch({ op: 'delete', target: 'edge:e1' })
    expect(removed.ok).toBe(true)
    expect(sink.snapshot?.config.flow?.edges.map(edge => edge.id)).toEqual(['e2'])
  })

  it('edge:<ID> 缺少端点时拒绝', async () => {
    const workspace = createDyApiWorkspace(createCtx(flowConfig()))
    const result = await workspace.patch({
      op: 'insert',
      target: 'edge:e9',
      content: JSON.stringify({ source: 'n1' })
    })
    expect(result.ok).toBe(false)
    expect(result.summary).toContain('source 与 target')
  })

  it('切换到数据处理流时清空模板脚本', async () => {
    const sink: { snapshot: DyApiSnapshot | null } = { snapshot: null }
    const workspace = createDyApiWorkspace(
      createCtx(baseConfig({ script: DY_API_DEFAULT_SCRIPTS.SQL }), sink)
    )
    const result = await workspace.patch({ op: 'replace', target: 'field:apiType', content: '"DATA_FLOW"' })
    expect(result.ok).toBe(true)
    expect(result.summary).toContain('数据处理流类不使用脚本')
    expect(sink.snapshot?.config.script).toBe('')
  })

  it('asyncEnabled 可改且必须为布尔值', async () => {
    const sink: { snapshot: DyApiSnapshot | null } = { snapshot: null }
    const workspace = createDyApiWorkspace(createCtx(flowConfig(), sink))
    const ok = await workspace.patch({ op: 'replace', target: 'field:asyncEnabled', content: 'true' })
    expect(ok.ok).toBe(true)
    expect(sink.snapshot?.config.asyncEnabled).toBe(true)
    const bad = await workspace.patch({ op: 'replace', target: 'field:asyncEnabled', content: '"是"' })
    expect(bad.ok).toBe(false)
    expect(bad.summary).toContain('异步执行必须是布尔值')
  })

  it('概览给出流程规模与 readFlowMeta 指引', async () => {
    const workspace = createDyApiWorkspace(createCtx(flowConfig({ asyncEnabled: true })))
    const text = await workspace.index()
    expect(text).toContain('数据处理流：节点 2 个，连线 1 条')
    expect(text).toContain('异步执行：是')
    expect(text).toContain('readFlowMeta')
  })
})

describe('dyApi readFlowMeta', () => {
  const toolCtxOf = (config: DynamicApi) => createToolCtx(createDyApiWorkspace(createCtx(config)), {})

  it('kind=flow 返回当前节点与连线摘要', async () => {
    const config = baseConfig({ apiType: 'DATA_FLOW', script: '', flow: validFlow() })
    const result = await toolOf('readFlowMeta').execute({ kind: 'flow' }, toolCtxOf(config))
    expect(result.content).toContain('节点 2 个，连线 1 条')
    expect(result.content).toContain('- n1｜读用户｜库表读取')
    expect(result.content).toContain('- e1：n1[0] → n2[0]')
  })

  it('kind=nodeTypes 返回节点类型目录（含写节点与必填属性标记）', async () => {
    const config = baseConfig({ apiType: 'DATA_FLOW', script: '', flow: validFlow() })
    const result = await toolOf('readFlowMeta').execute({ kind: 'nodeTypes' }, toolCtxOf(config))
    expect(result.content).toContain('可用节点类型共 3 个')
    expect(result.content).toContain('- builtin:dbRead｜库表读取｜入 0 / 出 1｜属性：sql*')
    expect(result.content).toContain('- builtin:dbWrite｜库表写入｜入 1 / 出 0｜写节点')
    // 同一 run 内节点类型只请求一次
    expect(flowApi.nodeTypes).toHaveBeenCalledTimes(1)
  })

  it('按 type 过滤节点类型', async () => {
    const config = baseConfig({ apiType: 'DATA_FLOW', script: '', flow: validFlow() })
    const result = await toolOf('readFlowMeta').execute(
      { kind: 'nodeTypes', type: 'builtin:apiOut' },
      toolCtxOf(config)
    )
    expect(result.content).toContain('节点类型「builtin:apiOut」')
    expect(result.content).not.toContain('builtin:dbWrite')
  })

  it('元数据失败时 kind=flow 降级、kind=nodeTypes 报错', async () => {
    flowApi.nodeTypes.mockRejectedValue(new Error('服务不可用'))
    const config = baseConfig({ apiType: 'DATA_FLOW', script: '', flow: validFlow() })
    const flow = await toolOf('readFlowMeta').execute({ kind: 'flow' }, toolCtxOf(config))
    expect(flow.isError).toBeFalsy()
    expect(flow.content).toContain('未注册类型 builtin:dbRead')
    const types = await toolOf('readFlowMeta').execute({ kind: 'nodeTypes' }, toolCtxOf(config))
    expect(types.isError).toBe(true)
    expect(types.content).toContain('服务不可用')
  })
})

describe('dyApi validate DATA_FLOW', () => {
  const flowConfig = (over: Partial<DynamicApi> = {}) =>
    baseConfig({ apiType: 'DATA_FLOW', script: '', flow: validFlow(), ...over })

  it('流程为空时 L1 不通过且跳过后端校验', async () => {
    const result = await validateDyApiConfig({
      config: baseConfig({ apiType: 'DATA_FLOW', script: '' }),
      meta: createMetaCache()
    })
    const l1 = result.items.find(item => item.level === 'L1')
    expect(l1?.ok).toBe(false)
    expect(l1?.message).toContain('数据处理流为空')
    expect(result.ok).toBe(false)
    expect(api.validateDraft).not.toHaveBeenCalled()
  })

  it('后端问题按节点定位为 flow/node:<ID>', async () => {
    api.validateDraft.mockResolvedValue({
      data: {
        ok: false,
        apiType: 'DATA_FLOW',
        issues: [{ level: 'ERROR', field: 'flow', nodeId: 'n2', code: 'PROPERTY', message: '节点属性非法' }]
      }
    })
    const result = await validateDyApiConfig({ config: flowConfig(), meta: createMetaCache() })
    const l2 = result.items.filter(item => item.level === 'L2')
    expect(l2.some(item => !item.ok && item.message?.includes('[flow/node:n2]'))).toBe(true)
    expect(result.ok).toBe(false)
  })

  it('后端派生字段写回工作副本', async () => {
    api.validateDraft.mockResolvedValue({
      data: { ok: true, apiType: 'DATA_FLOW', issues: [], responseFields: [{ name: 'id' }, { name: 'user_name' }] }
    })
    const config = flowConfig()
    await validateDyApiConfig({ config, meta: createMetaCache() })
    expect(config.responseFields?.map(field => field.name)).toEqual(['id', 'user_name'])
  })

  it('未注册节点类型在 L3 定位到节点', async () => {
    const config = flowConfig({
      flow: {
        nodes: [
          { id: 'n1', type: 'builtin:dbRead', properties: { sql: 'select id from sys_user' } },
          { id: 'n9', type: 'builtin:notExist', name: '未知节点' },
          { id: 'n2', type: 'builtin:apiOut' }
        ],
        edges: [
          { id: 'e1', source: 'n1', target: 'n9' },
          { id: 'e2', source: 'n9', target: 'n2' }
        ]
      }
    })
    const result = await validateDyApiConfig({ config, meta: createMetaCache() })
    const l3 = result.items.filter(item => item.level === 'L3')
    expect(l3.some(item => !item.ok && item.message?.includes('[flow/node:n9]') && item.message?.includes('未在平台注册'))).toBe(
      true
    )
    expect(result.ok).toBe(false)
  })

  it('缺少「接口输出」节点记为图级问题', async () => {
    const config = flowConfig({
      flow: { nodes: [{ id: 'n1', type: 'builtin:dbRead', properties: { sql: 'select id from sys_user' } }], edges: [] }
    })
    const result = await validateDyApiConfig({ config, meta: createMetaCache() })
    const l3 = result.items.filter(item => item.level === 'L3')
    expect(l3.some(item => !item.ok && item.message?.includes('接口输出'))).toBe(true)
    expect(result.ok).toBe(false)
  })

  it('匿名 + 写节点给出提醒但不阻断', async () => {
    const config = flowConfig({
      anonymous: true,
      flow: {
        nodes: [
          { id: 'n1', type: 'builtin:dbRead', properties: { sql: 'select id from sys_user' } },
          { id: 'n2', type: 'builtin:apiOut' },
          { id: 'n4', type: 'builtin:dbRead', name: '读待写数据', properties: { sql: 'select id from sys_log' } },
          { id: 'n3', type: 'builtin:dbWrite', name: '写库' }
        ],
        edges: [
          { id: 'e1', source: 'n1', target: 'n2' },
          { id: 'e2', source: 'n4', target: 'n3' }
        ]
      }
    })
    const result = await validateDyApiConfig({ config, meta: createMetaCache() })
    expect(result.ok).toBe(true)
    const l3 = result.items.filter(item => item.level === 'L3')
    expect(l3.some(item => item.ok && item.severity === 'warn' && item.message?.includes('写节点'))).toBe(true)
  })

  it('合法流程四档通过且 L4 提示到画布试运行', async () => {
    const result = await validateDyApiConfig({ config: flowConfig(), meta: createMetaCache() })
    expect(result.ok).toBe(true)
    const l4 = result.items.find(item => item.level === 'L4')
    expect(l4?.message).toContain('流程画布')
  })
})
