import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const GROUPS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']
const VERSION_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/

function parseVersion(text) {
  const m = VERSION_RE.exec(String(text).trim())
  if (!m) return null
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), pre: m[4] || '' }
}

function comparePrerelease(a, b) {
  if (!a && !b) return 0
  if (!a) return 1
  if (!b) return -1
  const xs = a.split('.')
  const ys = b.split('.')
  for (let i = 0; i < Math.max(xs.length, ys.length); i++) {
    const x = xs[i]
    const y = ys[i]
    if (x === undefined) return -1
    if (y === undefined) return 1
    const xNum = /^\d+$/.test(x)
    const yNum = /^\d+$/.test(y)
    if (xNum && yNum) {
      const d = Number(x) - Number(y)
      if (d !== 0) return d
    } else if (xNum !== yNum) {
      return xNum ? -1 : 1
    } else if (x !== y) {
      return x < y ? -1 : 1
    }
  }
  return 0
}

function compareVersions(a, b) {
  for (const key of ['major', 'minor', 'patch']) {
    const d = a[key] - b[key]
    if (d !== 0) return d
  }
  return comparePrerelease(a.pre, b.pre)
}

function extractBaseVersion(spec) {
  if (typeof spec !== 'string') return null
  const s = spec.trim()
  if (!s || /^(workspace:|file:|link:|portal:|npm:|git|https?:|latest\b|\*|x$)/i.test(s)) return null
  const m = /\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?/.exec(s)
  return m ? parseVersion(m[0]) : null
}

function readRegistryFromNpmrc(file) {
  try {
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = /^\s*registry\s*=\s*(\S+)\s*$/.exec(line)
      if (m) return m[1]
    }
  } catch {
    // missing .npmrc is fine
  }
  return null
}

const registry = (
  process.env.npm_config_registry ||
  readRegistryFromNpmrc(join(ROOT, '.npmrc')) ||
  readRegistryFromNpmrc(join(homedir(), '.npmrc')) ||
  'https://registry.npmjs.org/'
).replace(/\/+$/, '')

function encodePackageName(name) {
  return name.startsWith('@') ? name.replace('/', '%2f') : encodeURIComponent(name)
}

async function fetchLatestStable(name) {
  const res = await fetch(`${registry}/${encodePackageName(name)}`, {
    headers: { Accept: 'application/vnd.npm.install-v1+json, application/json' },
    signal: AbortSignal.timeout(15000),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const data = await res.json()
  const stable = Object.keys(data.versions || {}).filter((v) => {
    const parsed = parseVersion(v)
    return parsed && !parsed.pre
  })
  const latest = (data['dist-tags'] || {}).latest
  if (latest && stable.includes(latest)) return latest
  stable.sort((a, b) => compareVersions(parseVersion(b), parseVersion(a)))
  return stable[0] || null
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length)
  let next = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++
      results[i] = await fn(items[i])
    }
  })
  await Promise.all(workers)
  return results
}

async function main() {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))

  console.log('==============================================================')
  console.log('  openloom 依赖更新检查（仅正式版本，已过滤预发布版本）')
  console.log('==============================================================')
  console.log(`registry: ${registry}`)
  console.log('')

  const declared = GROUPS.flatMap((group) =>
    Object.entries(pkg[group] || {}).map(([name, spec]) => ({ group, name, spec }))
  )
  const uniqueNames = [...new Set(declared.map((item) => item.name))]

  const outcomes = await mapLimit(uniqueNames, 8, async (name) => {
    try {
      return { name, latest: await fetchLatestStable(name) }
    } catch (error) {
      return { name, error: error && error.message ? error.message : String(error) }
    }
  })
  const resultByName = new Map(outcomes.map((item) => [item.name, item]))

  const updatesByGroup = new Map()
  const failures = []
  for (const { group, name, spec } of declared) {
    const result = resultByName.get(name)
    if (!result || result.error) {
      failures.push({ name, spec, error: result ? result.error : '未知错误' })
      continue
    }
    const base = extractBaseVersion(spec)
    if (!base) continue
    const latest = result.latest ? parseVersion(result.latest) : null
    if (!latest) continue
    if (compareVersions(latest, base) <= 0) continue
    if (!updatesByGroup.has(group)) updatesByGroup.set(group, [])
    updatesByGroup.get(group).push({ name, spec, latest: result.latest })
  }

  console.log('==============================================================')
  console.log('  有更新的依赖（按 package.json 分组，已过滤预发布版本）')
  console.log('==============================================================')
  let total = 0
  for (const group of GROUPS) {
    const rows = updatesByGroup.get(group) || []
    if (!rows.length) continue
    total += rows.length
    rows.sort((a, b) => a.name.localeCompare(b.name))
    const width = Math.max(...rows.map((row) => row.name.length))
    console.log(`${group}:`)
    for (const row of rows) {
      console.log(`  ${row.name.padEnd(width)}  ${row.spec} -> ${row.latest}`)
    }
  }
  if (total === 0) console.log('(none)')

  if (failures.length) {
    console.log('')
    console.log('==============================================================')
    console.log('  查询失败的依赖')
    console.log('==============================================================')
    for (const item of failures) {
      console.log(`  ${item.name}  ${item.spec}  ${item.error}`)
    }
  }

  process.exitCode = failures.length ? 1 : 0
}

main().catch((error) => {
  console.error(error && error.stack ? error.stack : String(error))
  process.exitCode = 1
})
