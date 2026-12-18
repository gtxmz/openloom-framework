import { createApp } from 'vue'
import type { App, Component } from 'vue'
import { compileOnlineSfc, OnlineCompileError } from '@/components/designer/online/compiler'
import { findCatalogItem } from '@/components/designer/online/componentsCatalog'
import { META_TOP_LEVEL_KEYS } from '@/components/designer/online/metaSchema'
import { validateMaterialMeta } from '@/components/designer/online/metaValidate'
import { evaluateArtifact, ONLINE_SDK_NAMESPACE } from '@/components/designer/online/runtime'
import type { OnlineArtifact, OnlineCompileIssue } from '@/components/designer/online/types'
import type { AiValidateItem, AiValidateResult } from '@/ai/core/types'

/** 校验输入：工作副本的源码、元数据与组件编码 */
export interface OnlineCompValidateInput {
  source: string
  meta: string
  code: string
}

/** 校验结果（附编译产物，供差异视图与冒烟复用） */
export interface OnlineCompValidateOutcome {
  result: AiValidateResult
  artifact?: OnlineArtifact
}

/** 原生 HTML 标签（模板扫描时排除，避免误报为未知组件） */
const HTML_TAGS = new Set([
  'a', 'abbr', 'address', 'area', 'article', 'aside', 'audio', 'b', 'base', 'bdi', 'bdo', 'blockquote', 'body',
  'br', 'button', 'canvas', 'caption', 'cite', 'code', 'col', 'colgroup', 'data', 'datalist', 'dd', 'del',
  'details', 'dfn', 'dialog', 'div', 'dl', 'dt', 'em', 'embed', 'fieldset', 'figcaption', 'figure', 'footer',
  'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'head', 'header', 'hgroup', 'hr', 'html', 'i', 'iframe', 'img',
  'input', 'ins', 'kbd', 'label', 'legend', 'li', 'link', 'main', 'map', 'mark', 'menu', 'meta', 'meter', 'nav',
  'noscript', 'object', 'ol', 'optgroup', 'option', 'output', 'p', 'picture', 'pre', 'progress', 'q', 'rp', 'rt',
  'ruby', 's', 'samp', 'script', 'section', 'select', 'slot', 'small', 'source', 'span', 'strong', 'style', 'sub',
  'summary', 'sup', 'table', 'tbody', 'td', 'template', 'textarea', 'tfoot', 'th', 'thead', 'time', 'title', 'tr',
  'track', 'u', 'ul', 'var', 'video', 'wbr', 'svg', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'g',
  'defs', 'use', 'text', 'tspan', 'ellipse', 'lineargradient', 'radialgradient', 'stop', 'clippath', 'mask'
])

/** Vue 内置组件（无需登记到组件目录） */
const VUE_BUILTIN_TAGS = new Set([
  'template', 'slot', 'component', 'transition', 'transition-group', 'keep-alive', 'teleport', 'suspense'
])

/** 设计器运行时注入的组件（在线组件模板可直接使用但不进目录） */
const DESIGNER_RUNTIME_TAGS = new Set(['SchemaDropZone'])

/** 单档最多展开的问题条数（超出只给计数，避免时间线被同类问题塞满） */
const MAX_DETAILS = 8

/** 校验问题（path 供面板定位与模型照抄） */
interface Issue {
  message: string
  path?: string
  code?: string
  hint?: string
}

/** 四档校验：L1 编译 → L2 组件与 SDK 白名单 → L3 元数据一致性 → L4 挂载冒烟 */
export async function validateOnlineComp(input: OnlineCompValidateInput): Promise<OnlineCompValidateOutcome> {
  const compile = await runCompile(input.source, input.code)
  const items: AiValidateItem[] = [...compile.items]
  const artifact = compile.artifact

  if (!artifact) {
    items.push(...notRun('L2', '组件与 SDK 白名单'))
    items.push(...checkMeta(input.source, input.meta))
    items.push(...notRun('L4', '挂载冒烟'))
    return { result: { ok: false, items } }
  }

  items.push(...checkWhitelist(input.source))
  items.push(...checkMeta(input.source, input.meta))
  items.push(...(await checkMount(artifact)))
  return { result: { ok: items.every(item => item.ok), items }, artifact }
}

/** 未执行档位（前置档位未通过） */
function notRun(level: string, title: string): AiValidateItem[] {
  return [failItem(level, title, { message: '未执行：L1 编译未通过', code: `${level}_SKIPPED` })]
}

/** 单条失败项 */
function failItem(level: string, title: string, issue: Issue): AiValidateItem {
  return {
    level,
    title,
    ok: false,
    message: issue.message,
    ...(issue.path ? { path: issue.path } : {}),
    ...(issue.code ? { code: issue.code } : {}),
    ...(issue.hint ? { hint: issue.hint } : {})
  }
}

/** 一档结论：无问题时单条通过；有问题时展开为逐条明细（超出上限只给计数） */
function toItems(level: string, title: string, issues: Issue[], passMessage: string): AiValidateItem[] {
  if (!issues.length) return [{ level, title, ok: true, message: passMessage }]
  const items = issues.slice(0, MAX_DETAILS).map(issue => failItem(level, title, issue))
  if (issues.length > MAX_DETAILS) {
    items.push(failItem(level, title, { message: `其余 ${issues.length - MAX_DETAILS} 条同类问题`, code: `${level}_MORE` }))
  }
  return items
}

/** 编译问题定位：行列组成 line:<行>[:<列>]，面板据此跳转编辑器行 */
function compileIssuePath(issue: OnlineCompileIssue): string | undefined {
  if (!issue.line) return undefined
  return issue.column ? `line:${issue.line}:${issue.column}` : `line:${issue.line}`
}

/** L1：编译（产物单独返回，不进入校验项载荷，避免大对象入库） */
async function runCompile(source: string, code: string): Promise<{ items: AiValidateItem[]; artifact?: OnlineArtifact }> {
  try {
    const artifact = await compileOnlineSfc(source, code)
    return {
      items: [
        {
          level: 'L1',
          title: '编译',
          ok: true,
          message: `编译通过（依赖 ${artifact.deps.length} 项）`,
          detail: { compilerVersion: artifact.compilerVersion, deps: artifact.deps }
        }
      ],
      artifact
    }
  } catch (error) {
    if (error instanceof OnlineCompileError) {
      const issues: OnlineCompileIssue[] = error.issues
      if (!issues.length) {
        return { items: [failItem('L1', '编译', { message: error.message, code: 'L1_COMPILE' })] }
      }
      const details: Issue[] = issues.map(issue => ({
        message: issue.message,
        ...(compileIssuePath(issue) ? { path: compileIssuePath(issue) } : {}),
        code: 'L1_COMPILE'
      }))
      const items = toItems('L1', '编译', details, '')
      // 原始问题对象只挂在首条，供差异视图与历史回放使用
      items[0] = { ...items[0], detail: { issues } }
      return { items }
    }
    return { items: [failItem('L1', '编译', { message: messageOf(error), code: 'L1_COMPILE' })] }
  }
}

/** L2：模板组件与 SDK 导入是否在白名单内 */
function checkWhitelist(source: string): AiValidateItem[] {
  const issues: Issue[] = []
  const template = extractBlocks(source, 'template')
  if (template) {
    const seen = new Set<string>()
    for (const match of template.matchAll(/<([a-zA-Z][\w-]*)/g)) {
      const tag = match[1]
      const lower = tag.toLowerCase()
      if (seen.has(tag) || HTML_TAGS.has(lower) || VUE_BUILTIN_TAGS.has(tag) || DESIGNER_RUNTIME_TAGS.has(tag)) continue
      seen.add(tag)
      if (!findCatalogItem(tag)) {
        issues.push({
          path: `template:<${tag}>`,
          message: `未知组件 <${tag}>`,
          code: 'L2_UNKNOWN_COMPONENT',
          hint: '可用组件请用 queryCatalog 查询'
        })
      }
    }
  }
  const sdkRoots = Object.keys(ONLINE_SDK_NAMESPACE)
  for (const match of source.matchAll(/import\s*\{([^}]+)\}\s*from\s*["']@open-loom.com\/sdk["']/g)) {
    for (const raw of match[1].split(',')) {
      const name = raw.trim().split(/\s+as\s+/)[0]?.trim()
      if (!name) continue
      if (!sdkRoots.includes(name)) {
        issues.push({
          path: `script:@open-loom.com/sdk#${name}`,
          message: `@open-loom.com/sdk 不存在的导出「${name}」`,
          code: 'L2_UNKNOWN_SDK_EXPORT',
          hint: `可用：${sdkRoots.join('、')}`
        })
      }
    }
  }
  return toItems('L2', '组件与 SDK 白名单', issues, '模板组件与 SDK 导入均在白名单内')
}

/** L3：元数据合法性与源码对账（props / events / methods / slots） */
function checkMeta(source: string, metaText: string): AiValidateItem[] {
  let meta: Record<string, unknown>
  try {
    const parsed: unknown = JSON.parse(metaText || '{}')
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return [failItem('L3', '元数据一致性', { path: 'meta', message: '元数据必须是 JSON 对象', code: 'L3_META_SHAPE' })]
    }
    meta = parsed as Record<string, unknown>
  } catch (error) {
    return [
      failItem('L3', '元数据一致性', {
        path: 'meta',
        message: `元数据不是合法 JSON：${messageOf(error)}`,
        code: 'L3_META_JSON'
      })
    ]
  }

  //结构完整性（必填名/标签/控件类型等）与源码对账共用同一份规则，编排侧保存时同样调用
  const issues: Issue[] = []
  const notes: string[] = []
  //metaValidate 的 path 直接透传，模型与面板都能定位到具体配置项
  validateMaterialMeta(meta).forEach(item => {
    if (item.level === 'error') {
      issues.push({ path: item.path, message: item.message, code: 'L3_META_FIELD' })
    } else {
      notes.push(item.message)
    }
  })

  Object.keys(meta)
    .filter(key => !META_TOP_LEVEL_KEYS.includes(key))
    .forEach(key => {
      issues.push({
        path: key,
        message: `未知顶层键「${key}」`,
        code: 'L3_META_UNKNOWN_KEY',
        hint: `可用：${META_TOP_LEVEL_KEYS.join('、')}`
      })
    })

  const script = extractBlocks(source, 'script') ?? ''
  compareNames(issues, notes, '属性', 'propConfigs', parseProps(script), readNamedMeta(meta.propConfigs, 'name', 'propConfigs'))
  compareNames(issues, notes, '事件', 'eventConfigs', parseEmits(script), readNamedMeta(meta.eventConfigs, 'name', 'eventConfigs'))
  compareNames(issues, notes, '方法', 'methods', parseExposed(script), readNamedMeta(meta.methods, 'name', 'methods'))
  compareNames(issues, notes, '插槽', 'slots', parseSlots(source), readSlotEntries(meta.slots))
  compareNames(issues, notes, '落区', 'dropZones', parseDropZones(source), readNamedMeta(meta.dropZones, 'key', 'dropZones'))

  return toItems('L3', '元数据一致性', issues, notes.length
    ? `元数据校验通过（${notes.slice(0, 3).join('；')}）`
    : '元数据与源码声明一致')
}

/** L4：离屏挂载冒烟（捕获构造与首次渲染错误） */
async function checkMount(artifact: OnlineArtifact): Promise<AiValidateItem[]> {
  if (typeof document === 'undefined') {
    return [failItem('L4', '挂载冒烟', { message: '当前环境不支持挂载冒烟', code: 'L4_ENV' })]
  }
  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;left:-99999px;top:0;width:1px;height:1px;overflow:hidden;pointer-events:none'
  document.body.appendChild(host)
  const errors: string[] = []
  let app: App | undefined
  try {
    const component: Component = evaluateArtifact(`__ai_smoke_${Date.now()}_${Math.random().toString(36).slice(2)}`, artifact)
    app = createApp(component)
    app.config.errorHandler = (error: unknown) => {
      errors.push(messageOf(error))
    }
    app.mount(host)
    await new Promise(resolve => setTimeout(resolve, 60))
    return toItems(
      'L4',
      '挂载冒烟',
      errors.map(error => ({ message: `挂载期间报错：${error}`, code: 'L4_MOUNT' })),
      '离屏挂载与首次渲染通过'
    )
  } catch (error) {
    return [failItem('L4', '挂载冒烟', { message: messageOf(error), code: 'L4_MOUNT' })]
  } finally {
    try {
      app?.unmount()
    } catch {
      // 卸载异常不影响结论
    }
    host.remove()
  }
}

/** 提取指定标签块的内容（不含标签行） */
function extractBlocks(source: string, name: 'template' | 'script' | 'style'): string | null {
  const lines = source.split(/\r?\n/)
  const open = new RegExp(`^\\s*<${name}(\\s|>)`)
  const close = new RegExp(`^\\s*</${name}>\\s*$`)
  const start = lines.findIndex(line => open.test(line))
  if (start < 0) return null
  const end = lines.findIndex((line, index) => index > start && close.test(line))
  return lines.slice(start + 1, end < 0 ? lines.length : end).join('\n')
}

/** 解析 defineProps 的键（支持类型字面量、类型别名/接口引用、对象与数组写法；无法解析返回 null） */
function parseProps(script: string): string[] | null {
  const generic = extractGenericArgs(script, 'defineProps')
  if (generic !== null) return resolveTypeMembers(script, generic)
  const objectBody = findCallObjectBody(script, 'defineProps')
  if (objectBody !== null) return topLevelKeys(objectBody)
  const arrayMatch = /defineProps\s*\(\s*\[([\s\S]*?)\]\s*\)/.exec(script)
  if (arrayMatch) return readStringList(arrayMatch[1])
  return []
}

/** 解析 defineEmits 的事件名（支持类型字面量、接口引用与数组写法；无法解析返回 null） */
function parseEmits(script: string): string[] | null {
  const generic = extractGenericArgs(script, 'defineEmits')
  if (generic !== null) {
    const names = new Set(readStringList(generic))
    const members = resolveTypeMembers(script, generic)
    members?.forEach(name => names.add(name))
    if (members === null && names.size === 0) return null
    return [...names]
  }
  const arrayMatch = /defineEmits\s*\(\s*\[([\s\S]*?)\]\s*\)/.exec(script)
  return arrayMatch ? readStringList(arrayMatch[1]) : []
}

/** 解析 defineExpose 暴露的方法名（支持对象简写与方法简写） */
function parseExposed(script: string): string[] {
  const body = findCallObjectBody(script, 'defineExpose')
  return body === null ? [] : topLevelKeys(body)
}

/** 解析模板具名插槽与默认插槽 */
function parseSlots(source: string): string[] {
  const template = extractBlocks(source, 'template')
  if (!template) return []
  const names = new Set<string>()
  for (const match of template.matchAll(/<slot\b([^>]*)>/g)) {
    const nameMatch = /name\s*=\s*["']([^"']+)["']/.exec(match[1])
    names.add(nameMatch ? nameMatch[1] : 'default')
  }
  return [...names]
}

/** 解析模板 <SchemaDropZone zone="..."> 的落区键；存在动态 zone 时返回 null（跳过对账） */
function parseDropZones(source: string): string[] | null {
  const template = extractBlocks(source, 'template')
  if (!template) return []
  const names = new Set<string>()
  let dynamic = false
  for (const match of template.matchAll(/<SchemaDropZone\b([^>]*)>/g)) {
    const attrs = match[1]
    const staticMatch = /(?:^|\s)zone\s*=\s*["']([^"']+)["']/.exec(attrs)
    if (staticMatch) {
      names.add(staticMatch[1])
      continue
    }
    const boundMatch = /(?:^|\s):zone\s*=\s*["']\s*(['"`])([^'"`]+)\1\s*["']/.exec(attrs)
    if (boundMatch) {
      names.add(boundMatch[2])
      continue
    }
    dynamic = true
  }
  return dynamic ? null : [...names]
}

/** 提取对象/类型字面量的一级成员名（跳过嵌套层级，支持简写键） */
function topLevelKeys(text: string): string[] {
  const keys: string[] = []
  for (const member of splitMembers(text)) {
    const match = /^\s*(?:['"]([^'"]+)['"]|([A-Za-z_$][\w$]*))(?:\s*\?)?\s*(?::|\(|$)/.exec(member)
    const name = match?.[1] ?? match?.[2]
    if (name) keys.push(name)
  }
  return [...new Set(keys)]
}

/** 按顶层逗号/分号/换行切分成员（跳过字符串、注释与嵌套括号） */
function splitMembers(text: string): string[] {
  const members: string[] = []
  let depth = 0
  let current = ''
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (char === '"' || char === "'" || char === '`') {
      const end = skipString(text, index)
      current += text.slice(index, end + 1)
      index = end
      continue
    }
    if (char === '/' && text[index + 1] === '/') {
      const end = skipLineComment(text, index)
      current += text.slice(index, end + 1)
      index = end
      continue
    }
    if (char === '/' && text[index + 1] === '*') {
      const end = skipBlockComment(text, index)
      current += text.slice(index, end + 1)
      index = end
      continue
    }
    if (char === '{' || char === '(' || char === '[' || char === '<') depth += 1
    else if (char === '}' || char === ')' || char === ']' || (char === '>' && text[index - 1] !== '=')) depth -= 1
    if (depth === 0 && (char === ',' || char === ';' || char === '\n')) {
      if (current.trim()) members.push(current)
      current = ''
      continue
    }
    current += char
  }
  if (current.trim()) members.push(current)
  return members
}

/** 提取 callee 的泛型实参（按尖括号配对，跳过字符串、注释与箭头函数） */
function extractGenericArgs(script: string, callee: string): string | null {
  const match = new RegExp(`${callee}\\s*<`).exec(script)
  if (!match) return null
  const openIndex = match.index + match[0].length - 1
  let depth = 0
  for (let index = openIndex; index < script.length; index += 1) {
    const char = script[index]
    if (char === '"' || char === "'" || char === '`') {
      index = skipString(script, index)
      continue
    }
    if (char === '/' && script[index + 1] === '/') {
      index = skipLineComment(script, index)
      continue
    }
    if (char === '/' && script[index + 1] === '*') {
      index = skipBlockComment(script, index)
      continue
    }
    if (char === '<') depth += 1
    else if (char === '>') {
      if (script[index - 1] === '=') continue
      depth -= 1
      if (depth === 0) return script.slice(openIndex + 1, index)
    }
  }
  return null
}

/** 取 callee(...) 调用中第一个对象实参的主体 */
function findCallObjectBody(script: string, callee: string): string | null {
  const match = new RegExp(`${callee}\\s*\\(`).exec(script)
  if (!match) return null
  let index = match.index + match[0].length
  while (index < script.length && /\s/.test(script[index])) index += 1
  if (script[index] !== '{') return null
  return balancedBody(script, index)
}

/** 从起始花括号取出配对的主体内容 */
function balancedBody(text: string, openIndex: number): string | null {
  if (text[openIndex] !== '{') return null
  let depth = 0
  for (let index = openIndex; index < text.length; index += 1) {
    const char = text[index]
    if (char === '"' || char === "'" || char === '`') {
      index = skipString(text, index)
      continue
    }
    if (char === '/' && text[index + 1] === '/') {
      index = skipLineComment(text, index)
      continue
    }
    if (char === '/' && text[index + 1] === '*') {
      index = skipBlockComment(text, index)
      continue
    }
    if (char === '{') depth += 1
    else if (char === '}') {
      depth -= 1
      if (depth === 0) return text.slice(openIndex + 1, index)
    }
  }
  return null
}

/**
 * 解析泛型实参对应的成员名
 * 支持类型字面量、interface / type 别名引用、交叉类型与常见工具类型包裹；无法静态解析时返回 null
 */
function resolveTypeMembers(script: string, typeExpr: string, depth = 0): string[] | null {
  if (depth > 3) return null
  const trimmed = typeExpr.trim()
  if (!trimmed) return null
  const parts = splitIntersection(trimmed)
  if (parts.length > 1) {
    const merged = new Set<string>()
    for (const part of parts) {
      const members = resolveTypeMembers(script, part, depth + 1)
      if (members === null) return null
      members.forEach(name => merged.add(name))
    }
    return [...merged]
  }
  if (trimmed.startsWith('{')) {
    const body = balancedBody(trimmed, 0)
    return body === null ? null : topLevelKeys(body)
  }
  // 工具类型：Partial<Props> / Pick<Props, 'a'> 等，按首个泛型参数递归
  if (trimmed.includes('<')) {
    const inner = /^[A-Za-z_$][\w$]*\s*<\s*([A-Za-z_$][\w$]*)/.exec(trimmed)?.[1]
    return inner ? resolveTypeMembers(script, inner, depth + 1) : null
  }
  const name = /^([A-Za-z_$][\w$]*)/.exec(trimmed)?.[1]
  if (!name) return null
  const declaration = findDeclarationBody(script, name)
  if (!declaration) return null
  const own = topLevelKeys(declaration.body)
  if (!declaration.extendsName) return own
  const inherited = resolveTypeMembers(script, declaration.extendsName, depth + 1)
  return inherited === null ? own : [...new Set([...inherited, ...own])]
}

/** 按顶层 & 切分交叉类型 */
function splitIntersection(text: string): string[] {
  const parts: string[] = []
  let depth = 0
  let current = ''
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (char === '<' || char === '{' || char === '(' || char === '[') depth += 1
    else if (char === '}' || char === ')' || char === ']' || (char === '>' && text[index - 1] !== '=')) depth -= 1
    if (char === '&' && depth === 0) {
      parts.push(current)
      current = ''
      continue
    }
    current += char
  }
  if (current.trim()) parts.push(current)
  return parts.map(part => part.trim()).filter(Boolean)
}

/** 查找 interface / type 声明的主体（不含外层花括号） */
function findDeclarationBody(script: string, name: string): { body: string; extendsName?: string } | null {
  const interfaceMatch = new RegExp(`interface\\s+${name}\\b[^{]*\\{`).exec(script)
  if (interfaceMatch) {
    const openIndex = interfaceMatch.index + interfaceMatch[0].length - 1
    const body = balancedBody(script, openIndex)
    if (body === null) return null
    const extendsName = /extends\s+([A-Za-z_$][\w$]*)/.exec(interfaceMatch[0])?.[1]
    return extendsName ? { body, extendsName } : { body }
  }
  const aliasMatch = new RegExp(`type\\s+${name}\\s*=\\s*\\{`).exec(script)
  if (aliasMatch) {
    const openIndex = aliasMatch.index + aliasMatch[0].length - 1
    const body = balancedBody(script, openIndex)
    return body === null ? null : { body }
  }
  return null
}

/** 跳过字符串字面量，返回结束引号位置 */
function skipString(text: string, start: number): number {
  const quote = text[start]
  let index = start + 1
  while (index < text.length) {
    if (text[index] === '\\') {
      index += 2
      continue
    }
    if (text[index] === quote) return index
    index += 1
  }
  return text.length - 1
}

/** 跳过行注释，返回行尾位置 */
function skipLineComment(text: string, start: number): number {
  const end = text.indexOf('\n', start)
  return end < 0 ? text.length - 1 : end - 1
}

/** 跳过块注释，返回收尾符位置 */
function skipBlockComment(text: string, start: number): number {
  const end = text.indexOf('*/', start + 2)
  return end < 0 ? text.length - 1 : end + 1
}

/** 读取字符串数组里的名字 */
function readStringList(text: string): string[] {
  return [...new Set([...text.matchAll(/['"]([^'"]+)['"]/g)].map(match => match[1]))]
}

/** 带定位的登记项（name 用于对账，path 用于面板定位） */
interface NamedEntry {
  name: string
  path: string
}

/** 读取配置数组的指定字段及条目位置（缺省读 name） */
function readNamedMeta(value: unknown, field: 'name' | 'key', base: string): NamedEntry[] {
  if (!Array.isArray(value)) return []
  const entries: NamedEntry[] = []
  value.forEach((item, index) => {
    const name = item && typeof item === 'object' ? (item as Record<string, unknown>)[field] : undefined
    if (typeof name === 'string' && name.length > 0) {
      entries.push({ name, path: `${base}[${index}].${field}` })
    }
  })
  return entries
}

/** 读取插槽声明的 key 及条目位置（default 插槽记作 default） */
function readSlotEntries(value: unknown): NamedEntry[] {
  if (!Array.isArray(value)) return []
  const entries: NamedEntry[] = []
  value.forEach((item, index) => {
    if (!item || typeof item !== 'object') return
    const slot = item as { key?: unknown; default?: unknown }
    if (typeof slot.key === 'string' && slot.key) {
      entries.push({ name: slot.key, path: `slots[${index}].key` })
    } else if (slot.default === true) {
      entries.push({ name: 'default', path: `slots[${index}]` })
    }
  })
  return entries
}

/**
 * 双向对账：源码声明与元数据登记不一致时记录问题
 * fromSource 为 null 表示源码写法无法静态解析，只提示不判失败
 */
function compareNames(
  issues: Issue[],
  notes: string[],
  label: string,
  metaField: string,
  fromSource: string[] | null,
  fromMeta: NamedEntry[]
): void {
  if (fromSource === null) {
    notes.push(`${label}声明无法静态解析，已跳过${label}对账`)
    return
  }
  if (!fromSource.length && !fromMeta.length) return
  const sourceSet = new Set(fromSource)
  const metaMap = new Map(fromMeta.map(entry => [entry.name, entry.path]))
  const missing = fromSource.filter(name => !metaMap.has(name))
  if (missing.length) {
    issues.push({
      path: metaField,
      message: `${label}未在元数据登记：${missing.join('、')}`,
      code: 'L3_META_MISSING',
      hint: `在 ${metaField} 中补齐对应条目`
    })
  }
  fromMeta
    .filter(entry => !sourceSet.has(entry.name))
    .forEach(entry => {
      issues.push({
        path: entry.path,
        message: `元数据登记了源码中不存在的${label}「${entry.name}」`,
        code: 'L3_META_EXTRA',
        hint: '删除该条登记，或在源码中补上声明'
      })
    })
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error ?? '未知错误')
}
