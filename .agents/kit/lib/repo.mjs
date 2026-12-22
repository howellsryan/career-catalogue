import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'

export const CONFIG_FILE = '.agents/kit.json'
export const LOCK_FILE = '.agents/kit.lock.json'
export const PROJECT_FILE = '.agents/project.md'
export const MANIFEST_FILE = '.agents/kit/manifest.json'

export const DEFAULT_LIMITS = {sameFailure: 3, gateRounds: 3, newApproaches: 2, spawns: 12, minutes: 30}

export function git(cwd, args, options = {}) {
  try {
    const output = execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 512 * 1024 * 1024,
      ...options,
    })
    return output.replace(/\n$/, '')
  } catch {
    return null
  }
}

export function sha256(content) {
  return createHash('sha256').update(content).digest('hex')
}

export function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    if (fallback !== undefined) return fallback
    throw new Error(`Cannot read ${file}: ${error.message}`, {cause: error})
  }
}

export function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), {recursive: true})
  const staged = `${file}.${process.pid}.tmp`
  fs.writeFileSync(staged, `${JSON.stringify(value, null, 2)}\n`)
  fs.renameSync(staged, file)
}

export function repoRoot(cwd) {
  return git(cwd, ['rev-parse', '--show-toplevel'])
}

export function loadConfig(root) {
  const config = readJson(path.join(root, CONFIG_FILE), {})
  return {
    packs: config.packs ?? ['core'],
    base: config.base ?? null,
    checks: {fast: config.checks?.fast ?? [], full: config.checks?.full ?? []},
    limits: {...DEFAULT_LIMITS, ...config.limits},
    guard: {ask: config.guard?.ask ?? [], allow: config.guard?.allow ?? [], ignore: config.guard?.ignore ?? []},
  }
}

export function stateDir(root) {
  const common = git(root, ['rev-parse', '--path-format=absolute', '--git-common-dir'])
  return common ? path.join(common, 'agent-kit') : path.join(os.tmpdir(), 'agent-kit', sha256(root).slice(0, 12))
}

export function branchName(root) {
  return git(root, ['branch', '--show-current']) || 'detached'
}

export function branchState(root) {
  const name = branchName(root).replace(/[^\w.-]/g, '-')
  return path.join(stateDir(root), 'branches', `${name}.json`)
}

export function treeHash(root) {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-kit-index-'))
  const index = path.join(scratch, 'index')
  const current = git(root, ['rev-parse', '--path-format=absolute', '--git-path', 'index'])
  if (current && fs.existsSync(current)) fs.copyFileSync(current, index)
  const options = {env: {...process.env, GIT_INDEX_FILE: index}}
  try {
    if (git(root, ['add', '--all'], options) === null) return null
    return git(root, ['write-tree'], options)
  } finally {
    fs.rmSync(scratch, {recursive: true, force: true})
  }
}

export function defaultBranch(root) {
  const head = git(root, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'])
  if (head) return head.replace(/^origin\//, '')
  const known = ['main', 'master'].find(name => git(root, ['rev-parse', '--verify', '--quiet', `origin/${name}`]))
  return known ?? 'main'
}

export function mergeBase(root, config) {
  const name = defaultBranch(root)
  const candidates = [config.base, `origin/${name}`, name].filter(Boolean)
  for (const candidate of candidates) {
    const base = git(root, ['merge-base', candidate, 'HEAD'])
    if (base) return base
  }
  return null
}

export function receipt(root, tree) {
  return tree ? readJson(path.join(stateDir(root), 'receipts', `${tree}.json`), null) : null
}

export function saveReceipt(root, tree, value) {
  if (tree) writeJson(path.join(stateDir(root), 'receipts', `${tree}.json`), value)
}

export function globToRegExp(glob) {
  const source = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*\/?|\*|\?/g, token => {
      if (token === '**/') return '(?:.*/)?'
      if (token === '**') return '.*'
      return token === '*' ? '[^/]*' : '[^/]'
    })
  return new RegExp(`^${source}$`)
}
