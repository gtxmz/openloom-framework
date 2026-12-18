/**
 * 动态接口元数据查询（AI 场景）：表清单与列明细。
 * 复用编辑页同一对只读接口（/dyApi/metaTables、/dyApi/metaColumns），不执行数据、不写库；
 * 缓存按「数据源（+表名）」隔离并只在单次运行内有效，切换数据源必然重查。
 */
import { dyApi } from '@/api/modules/system/dyApi'

/** 单次运行的元数据缓存 */
export interface DyApiMetaCache {
  /** dsName → 表清单（空串表示默认数据源） */
  tables: Map<string, DyApiTableMeta[]>
  /** dsName::table → 列明细 */
  columns: Map<string, DyApiField[]>
}

/** 创建空缓存 */
export const createMetaCache = (): DyApiMetaCache => ({ tables: new Map(), columns: new Map() })

/** 数据源归一：编辑页口径空串=默认数据源；模型可能把展示名「默认数据源」原样传回 */
export const normalizeDsName = (raw: unknown): string => {
  const text = typeof raw === 'string' ? raw.trim() : ''
  if (!text || text === '默认数据源' || text.toLowerCase() === 'default') return ''
  return text
}

/** 数据源展示名 */
export const dsLabel = (dsName?: string): string => (dsName ? dsName : '默认数据源')

/** 读取表/视图清单（单次运行内缓存） */
export async function getTablesMeta(cache: DyApiMetaCache, dsName: string): Promise<DyApiTableMeta[]> {
  const key = dsName || '__default__'
  const cached = cache.tables.get(key)
  if (cached) return cached
  const list = (await dyApi().metaTables(dsName)).data || []
  cache.tables.set(key, list)
  return list
}

/** 读取列明细（单次运行内缓存） */
export async function getColumnsMeta(cache: DyApiMetaCache, dsName: string, table: string): Promise<DyApiField[]> {
  const key = `${dsName || '__default__'}::${table.toLowerCase()}`
  const cached = cache.columns.get(key)
  if (cached) return cached
  const list = (await dyApi().metaColumns(dsName, table)).data || []
  cache.columns.set(key, list)
  return list
}

/** 表/视图清单按关键字过滤（表名或表注释，忽略大小写） */
export const filterTables = (tables: DyApiTableMeta[], keyword: string): DyApiTableMeta[] => {
  const kw = keyword.trim().toLowerCase()
  if (!kw) return tables
  return tables.filter(
    item => item.name.toLowerCase().includes(kw) || (item.comment || '').toLowerCase().includes(kw)
  )
}

/** 表清单单行（无注释不编造） */
export const formatTableLine = (item: DyApiTableMeta): string =>
  `- ${item.name}｜${item.comment || '（无注释）'}｜${item.tableType || 'TABLE'}`

/** 列明细单行（无注释不编造；系统维护列显式标注） */
export const formatColumnLine = (field: DyApiField): string => {
  const parts = [`- ${field.name}`, field.type || '未知类型']
  if (field.kind) parts.push(field.kind)
  parts.push(field.comment || '（无注释）')
  if (field.managed) parts.push('系统维护')
  return parts.join('｜')
}
