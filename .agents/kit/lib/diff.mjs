import {git, globToRegExp, mergeBase, readJson, LOCK_FILE} from './repo.mjs'
import path from 'node:path'

const TEST_PATH = /(^|\/)(tests?|specs?|__tests__|e2e)\/|[._-](test|spec)\.\w+$|(^|\/)test_[^/]+\.py$|_test\.(go|py|rb)$/
const PROSE_PATH = /\.(md|mdx|markdown|txt|rst|adoc)$/i
const CODE_PATH = /\.(m?[jt]sx?|cjs|cts|mts|svelte|vue|py|rb|go|rs|java|kt|swift|gd|sql|css|scss|sh)$/i

const LINE_RULES = [
  {
    rule: 'conflict-marker',
    pattern: /^(<{7}|>{7}) \S/,
    help: 'Resolve the merge conflict.',
  },
  {
    rule: 'secret',
    pattern: /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----|\bAKIA[0-9A-Z]{16}\b|\bgh[pousr]_[A-Za-z0-9]{36}|\bgithub_pat_\w{40}|\bsk-ant-[\w-]{20}|\b[sr]k_live_\w{16}|\bxox[abprs]-[\w-]{12}|\bAIza[\w-]{35}/,
    help: 'Remove the credential from the change and rotate it if it was ever pushed.',
  },
  {
    rule: 'suppression',
    code: true,
    pattern: /(?:\/\/|\/\*|#|<!--|--)\s*(?:eslint-disable|oxlint-disable|stylelint-disable|biome-ignore|svelte-ignore|@ts-ignore|@ts-nocheck|@ts-expect-error|noqa\b|type:\s*ignore|pylint:\s*disable|rubocop:\s*disable|nolint\b)/,
    help: 'Fix what the check reports instead of silencing it.',
  },
  {
    rule: 'skipped-test',
    test: true,
    pattern: /\b(?:it|test|describe|suite|context)(?:\.\w+)*\.(?:skip|only|todo|fixme)\b|\b(?:xit|xdescribe|xtest|fit|fdescribe)\s*\(|@(?:pytest\.mark\.(?:skip|xfail)|unittest\.(?:skip|expectedFailure))|\bpytest\.skip\(|\bself\.skipTest\(|\bt\.Skip(?:Now)?\(/,
    help: 'Make the test pass, or remove the requirement with the person who owns it.',
  },
]

const COMMENT_LINE = /^\s*(?:\/\/(?!\/)|\/\*|\*\s|#\s|--\s|<!--)/

function kitPaths(root) {
  return new Set(Object.keys(readJson(path.join(root, LOCK_FILE), {}).files ?? {}))
}

function parseDiff(diff) {
  const added = []
  const removed = new Map()
  let file = null
  let line = 0
  let inHunk = false
  for (const text of diff.split('\n')) {
    if (text.startsWith('diff --git ')) inHunk = false
    else if (!inHunk && text.startsWith('+++ ')) file = text.slice(4).replace(/^b\//, '')
    else if (text.startsWith('@@ ')) {
      line = Number(/\+(\d+)/.exec(text)?.[1] ?? 0)
      inHunk = true
    } else if (inHunk && text.startsWith('+')) {
      added.push({file, line, text: text.slice(1)})
      line += 1
    } else if (inHunk && text.startsWith('-')) {
      const key = text.slice(1).trim()
      removed.set(key, (removed.get(key) ?? 0) + 1)
    }
  }
  return {added, removed}
}

function withoutMoves(entries, removed) {
  const left = new Map(removed)
  return entries.filter(entry => {
    const key = entry.text.trim()
    const count = left.get(key) ?? 0
    if (count > 0) left.set(key, count - 1)
    return count === 0
  })
}

function applies(rule, file) {
  if (rule.code && PROSE_PATH.test(file)) return false
  return !rule.test || TEST_PATH.test(file)
}

function deletedTests(root, base, tree) {
  const output = git(root, ['-c', 'core.quotePath=false', 'diff', '--name-status', '-M', '--diff-filter=D', base, tree]) ?? ''
  return output.split('\n').filter(Boolean).map(row => row.split('\t')[1]).filter(file => TEST_PATH.test(file) && !PROSE_PATH.test(file))
}

export function changedFiles(root, base, tree) {
  const output = git(root, ['-c', 'core.quotePath=false', 'diff', '--name-only', '--no-renames', base, tree]) ?? ''
  return output.split('\n').filter(Boolean)
}

export function inspectChange(root, config, tree) {
  const base = mergeBase(root, config)
  if (!base || !tree) return {base, findings: [], comments: [], unmeasured: 'There is no base commit to compare with.'}
  const diff = git(root, ['-c', 'core.quotePath=false', 'diff', '--unified=0', '--no-color', '--no-ext-diff', '--no-renames', base, tree])
  if (diff === null) return {base, findings: [], comments: [], unmeasured: 'The change is too large to compare.'}

  const managed = kitPaths(root)
  const ignored = config.guard.ignore.map(globToRegExp)
  const inScope = file => !managed.has(file) && !ignored.some(pattern => pattern.test(file))
  const allowed = (rule, file) => config.guard.allow.some(entry => entry.rule === rule
    && Boolean(entry.reason) && globToRegExp(entry.path).test(file))
  const {added, removed} = parseDiff(diff)
  const entries = added.filter(entry => inScope(entry.file))

  const found = LINE_RULES.flatMap(({rule, help, ...where}) => {
    const matching = entries.filter(entry => applies(where, entry.file) && where.pattern.test(entry.text) && !allowed(rule, entry.file))
    return withoutMoves(matching, removed).map(entry => ({rule, file: entry.file, line: entry.line, help}))
  })
  const deleted = deletedTests(root, base, tree).filter(file => inScope(file) && !allowed('deleted-test', file)).map(file => ({
    rule: 'deleted-test',
    file,
    help: 'Restore it, or allow it with the reason the behaviour is gone.',
  }))
  const comments = entries.filter(entry => CODE_PATH.test(entry.file) && COMMENT_LINE.test(entry.text))
  return {base, findings: [...found, ...deleted], comments: withoutMoves(comments, removed)}
}
