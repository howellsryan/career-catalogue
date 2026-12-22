#!/usr/bin/env node
import {Buffer} from 'node:buffer'
import {spawnSync} from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import {fileURLToPath} from 'node:url'
import {CONFIG_FILE, git, LOCK_FILE, PROJECT_FILE, readJson, repoRoot, sha256, stateDir, writeJson} from './lib/repo.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const TEMPLATE = fs.existsSync(path.join(HERE, '..', 'packs')) ? path.join(HERE, '..') : null
const HOOK_SCRIPT = '.agents/kit/hook.mjs'
const HOOK_EVENTS = {
  SessionStart: null,
  UserPromptSubmit: null,
  PreToolUse: 'Bash|Agent|Task|mcp__.*(create|merge)_pull_request',
  PostToolUse: 'Bash',
  PostToolUseFailure: 'Bash',
  Stop: null,
}
const BLOCK = /<!-- agent-kit:start[^\n]*-->\n[\s\S]*?<!-- agent-kit:end -->/
const ATTRIBUTES_FILE = '.gitattributes'
const ATTRIBUTES_BLOCK = /# agent-kit:start[\s\S]*?# agent-kit:end/
const PROJECT_HEADINGS = ['Commands', 'Proof', 'High-risk areas', 'Where things live', 'Delivery']
const CONTEXT_BUDGET = 16_000
const USAGE = `In a repository that uses the kit:
  kit.mjs check [--quiet]        verify the installed files offline
  kit.mjs update [--ref <ref>]   install the latest template version
  kit.mjs update --check         say whether a newer version exists
  kit.mjs note                   save working notes from stdin; they return after compaction

In the template:
  kit.mjs init --to <repo>       add the starter files, then sync
  kit.mjs sync --to <repo>       install or update the managed files (--force replaces local edits)`

const say = text => process.stdout.write(`${text}\n`)
process.stdout.on('error', error => {
  if (error.code !== 'EPIPE') throw error
})

function option(args, name) {
  const index = args.indexOf(name)
  return index >= 0 ? args[index + 1] : undefined
}

function walk(directory, prefix = '') {
  if (!fs.existsSync(directory)) return []
  return fs.readdirSync(directory, {withFileTypes: true}).sort((a, b) => a.name < b.name ? -1 : 1).flatMap(entry => {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name
    return entry.isDirectory() ? walk(path.join(directory, entry.name), relative) : [relative]
  })
}

const read = file => fs.readFileSync(file)
const readText = file => fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null

function yaml(value) {
  if (Array.isArray(value)) return `[${value.join(', ')}]`
  return typeof value === 'string' && /[:#'"[\]{}]|^\s|\s$/.test(value) ? JSON.stringify(value) : String(value)
}

function renderAgent(name, description, host, body) {
  const fields = Object.entries({name, description, ...host}).map(([key, value]) => `${key}: ${yaml(value)}`)
  return Buffer.from(`---\n${fields.join('\n')}\n---\n\n${body.trim()}\n`)
}

function desiredFiles(packs) {
  const manifest = readJson(path.join(TEMPLATE, 'manifest.json'))
  const unknown = packs.filter(pack => !manifest.packs[pack])
  if (unknown.length > 0) throw new Error(`Unknown pack: ${unknown.join(', ')}. Available: ${Object.keys(manifest.packs).join(', ')}`)

  const files = {}
  const skills = []
  for (const file of walk(HERE)) files[`.agents/kit/${file}`] = read(path.join(HERE, file))
  files['.agents/kit/manifest.json'] = read(path.join(TEMPLATE, 'manifest.json'))
  for (const [name, role] of Object.entries(readJson(path.join(TEMPLATE, 'agents', 'roles.json')))) {
    const body = readText(path.join(TEMPLATE, 'agents', `${name}.md`))
    files[`.claude/agents/${name}.md`] = renderAgent(name, role.description, role.claude, body)
    files[`.agents/agents/${name}.md`] = renderAgent(name, role.description, role.antigravity, body)
  }
  for (const pack of packs) {
    const directory = path.join(TEMPLATE, 'packs', pack, 'skills')
    skills.push(...fs.readdirSync(directory))
    for (const file of walk(directory)) files[`.agents/skills/${file}`] = read(path.join(directory, file))
  }
  return {manifest, files, skills: skills.sort()}
}

function renderBlock(manifest) {
  const body = readText(path.join(TEMPLATE, 'block.md')).trim()
  return `<!-- agent-kit:start ${manifest.version} — managed by .agents/kit/kit.mjs; edit it in the template, not here -->\n${body}\n<!-- agent-kit:end -->`
}

function placeBlock(text, block) {
  if (BLOCK.test(text)) return text.replace(BLOCK, () => block)
  const title = /^# [^\n]*\n/.exec(text)?.[0] ?? ''
  return `${title}${title ? '\n' : ''}${block}\n\n${text.slice(title.length).trimStart()}`
}

function renderAttributes(names, links) {
  const copies = names.map(name => name.replace(/^(\.agents\/(?:kit|skills\/[^/]+))\/.+/, '$1/**'))
  const patterns = [...new Set([...copies, ...links.map(skill => `.claude/skills/${skill}`)])].sort()
  return ['# agent-kit:start (installed copies, collapsed in GitHub reviews)', ...patterns.map(name => `${name} linguist-generated=true`), '# agent-kit:end'].join('\n')
}

function placeAttributes(text, block) {
  if (ATTRIBUTES_BLOCK.test(text)) return text.replace(ATTRIBUTES_BLOCK, () => block)
  return `${text.trimEnd()}${text.trim() ? '\n\n' : ''}${block}\n`
}

const isKitHook = entry => (entry.hooks ?? []).some(hook => hook.command?.includes(HOOK_SCRIPT))

function mergeSettings(settings) {
  const hooks = {}
  for (const [event, entries] of Object.entries(settings.hooks ?? {})) {
    const kept = entries.filter(entry => !isKitHook(entry))
    if (kept.length > 0) hooks[event] = kept
  }
  for (const [event, matcher] of Object.entries(HOOK_EVENTS)) {
    const entry = {
      ...(matcher ? {matcher} : {}),
      hooks: [{type: 'command', command: `node "$CLAUDE_PROJECT_DIR/${HOOK_SCRIPT}"`, timeout: 60}],
    }
    hooks[event] = [...hooks[event] ?? [], entry]
  }
  return {...settings, worktree: {baseRef: 'head', ...settings.worktree}, hooks}
}

function linkTarget(root, skill) {
  const parent = path.join(root, '.claude', 'skills')
  const shared = fs.existsSync(parent) && fs.lstatSync(parent).isSymbolicLink()
  return shared ? null : {file: path.join(parent, skill), target: `../../.agents/skills/${skill}`}
}

function linkState(file) {
  const stat = fs.lstatSync(file, {throwIfNoEntry: false})
  if (!stat) return null
  return stat.isSymbolicLink() ? fs.readlinkSync(file) : ''
}

function conflicts(root, files, lock) {
  const edited = []
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(root, name)
    if (!fs.existsSync(file)) continue
    const current = sha256(read(file))
    if (current !== sha256(content) && current !== lock.files?.[name]) edited.push(name)
  }
  for (const [name, hash] of Object.entries(lock.files ?? {})) {
    const file = path.join(root, name)
    if (!files[name] && fs.existsSync(file) && sha256(read(file)) !== hash) edited.push(name)
  }
  return edited
}

function removeFile(root, name) {
  fs.rmSync(path.join(root, name), {force: true})
  let directory = path.dirname(path.join(root, name))
  while (directory !== root && fs.existsSync(directory) && fs.readdirSync(directory).length === 0) {
    fs.rmdirSync(directory)
    directory = path.dirname(directory)
  }
}

function syncLinks(root, skills, previous, force) {
  const links = []
  for (const skill of skills) {
    const link = linkTarget(root, skill)
    if (!link) continue
    const current = linkState(link.file)
    if (current !== null && current !== link.target) {
      if (!force) throw new Error(`.claude/skills/${skill} exists and is not the kit's link. Use --force to replace it.`)
      fs.rmSync(link.file, {recursive: true, force: true})
    }
    fs.mkdirSync(path.dirname(link.file), {recursive: true})
    if (current !== link.target) fs.symlinkSync(link.target, link.file)
    links.push(skill)
  }
  for (const skill of previous.filter(name => !links.includes(name))) {
    const link = linkTarget(root, skill)
    if (link && linkState(link.file) === link.target) fs.rmSync(link.file)
  }
  return links
}

function sync(root, force) {
  if (!TEMPLATE) throw new Error('sync runs from the template. In a repository, use: kit.mjs update')
  const config = readJson(path.join(root, CONFIG_FILE))
  const lock = readJson(path.join(root, LOCK_FILE), {})
  const {manifest, files, skills} = desiredFiles(config.packs ?? ['core'])
  const edited = conflicts(root, files, lock)
  if (edited.length > 0 && !force) {
    throw new Error(`These files differ from what the kit installed:\n  ${edited.join('\n  ')}\nMove the local changes into the template or a project-owned file, then use --force.`)
  }

  for (const name of Object.keys(lock.files ?? {}).filter(old => !files[old])) removeFile(root, name)
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(root, name)
    fs.mkdirSync(path.dirname(file), {recursive: true})
    fs.writeFileSync(file, content)
  }
  const links = syncLinks(root, skills, lock.links ?? [], force)

  const guide = path.join(root, 'AGENTS.md')
  const block = renderBlock(manifest)
  fs.writeFileSync(guide, placeBlock(readText(guide) ?? `# ${path.basename(root)}\n`, block))
  const settings = path.join(root, '.claude', 'settings.json')
  writeJson(settings, mergeSettings(readJson(settings, {})))
  const attributes = path.join(root, ATTRIBUTES_FILE)
  fs.writeFileSync(attributes, placeAttributes(readText(attributes) ?? '', renderAttributes(Object.keys(files), links)))
  const hashes = Object.entries(files).map(([name, content]) => [name, sha256(content)]).sort(([a], [b]) => a < b ? -1 : 1)
  writeJson(path.join(root, LOCK_FILE), {
    source: manifest.source,
    version: manifest.version,
    digest: manifest.digest,
    block: sha256(block),
    links,
    files: Object.fromEntries(hashes),
  })
  say(`Agent kit ${lock.version && lock.version !== manifest.version ? `${lock.version} → ` : ''}${manifest.version}: ${hashes.length} files, ${links.length} skill links.`)
}

function init(root) {
  const starters = {
    [CONFIG_FILE]: 'kit.json',
    [PROJECT_FILE]: 'project.md',
    'CLAUDE.md': 'CLAUDE.md',
  }
  for (const [name, source] of Object.entries(starters)) {
    const file = path.join(root, name)
    if (fs.existsSync(file)) continue
    fs.mkdirSync(path.dirname(file), {recursive: true})
    fs.copyFileSync(path.join(TEMPLATE, 'templates', source), file)
    say(`Created ${name}${name === 'CLAUDE.md' ? '' : ': fill it in for this repository'}.`)
  }
}

function checkFiles(root, lock, manifest) {
  const problems = []
  for (const [name, hash] of Object.entries(lock.files)) {
    const file = path.join(root, name)
    if (!fs.existsSync(file)) problems.push(`${name} is missing`)
    else if (sha256(read(file)) !== hash) problems.push(`${name} was edited here; change it in the template, or in a project-owned file`)
  }
  for (const skill of lock.links) {
    const link = linkTarget(root, skill)
    if (link && linkState(link.file) !== link.target) problems.push(`.claude/skills/${skill} should link to ${link.target}`)
  }
  for (const name of manifest.retired) {
    if (fs.existsSync(path.join(root, name))) problems.push(`${name} belongs to an older workflow; delete it`)
  }
  if (!(readText(path.join(root, ATTRIBUTES_FILE)) ?? '').includes(renderAttributes(Object.keys(lock.files), lock.links))) {
    problems.push(`the agent-kit block in ${ATTRIBUTES_FILE} is missing or was edited; restore it, or run: node .agents/kit/kit.mjs update --force`)
  }
  const ignored = git(root, ['check-ignore', '--no-index', ...Object.keys(lock.files), CONFIG_FILE, LOCK_FILE, PROJECT_FILE])
  if (ignored) problems.push(`.gitignore hides kit files: ${ignored.split('\n').slice(0, 5).join(', ')}`)
  return problems
}

function checkGuides(root, lock) {
  const problems = []
  const block = BLOCK.exec(readText(path.join(root, 'AGENTS.md')) ?? '')?.[0]
  if (!block) problems.push('AGENTS.md has no agent-kit block')
  else if (sha256(block) !== lock.block) problems.push('the agent-kit block in AGENTS.md was edited; change it in the template')
  if (!/^@(\.\/)?AGENTS\.md\s*$/m.test(readText(path.join(root, 'CLAUDE.md')) ?? '')) problems.push('CLAUDE.md must import the guide with a line that says @AGENTS.md')
  const project = readText(path.join(root, PROJECT_FILE)) ?? ''
  const missing = PROJECT_HEADINGS.filter(heading => !project.includes(`\n## ${heading}\n`))
  if (missing.length > 0) problems.push(`${PROJECT_FILE} needs these sections: ${missing.join(', ')}`)
  if (/\bFILL IN\b/.test(project)) problems.push(`${PROJECT_FILE} still has starter text (FILL IN)`)
  return problems
}

function checkLinks(root) {
  const rules = path.join(root, '.agents', 'rules')
  const guides = ['AGENTS.md', PROJECT_FILE, ...walk(rules).filter(name => name.endsWith('.md')).map(name => `.agents/rules/${name}`)]
  return guides.flatMap(name => {
    const text = readText(path.join(root, name)) ?? ''
    const targets = [...text.matchAll(/\]\((?!\w+:|#|\/)([^)#\s]+)/g)].map(match => match[1])
    return targets.filter(target => !fs.existsSync(path.join(root, path.dirname(name), target))).map(target => `${name} links to ${target}, which does not exist`)
  })
}

function isPattern(source) {
  try {
    return Boolean(new RegExp(source))
  } catch {
    return false
  }
}

function checkConfig(root) {
  const problems = []
  const config = readJson(path.join(root, CONFIG_FILE))
  const settings = readJson(path.join(root, '.claude', 'settings.json'), {})
  if (JSON.stringify(mergeSettings(settings).hooks) !== JSON.stringify(settings.hooks)) problems.push('.claude/settings.json is missing the kit hooks')
  if (!(config.checks?.full ?? []).length) problems.push(`${CONFIG_FILE} lists no full checks`)
  for (const entry of config.guard?.allow ?? []) {
    if (!entry.rule || !entry.path || !entry.reason) problems.push(`${CONFIG_FILE}: each guard.allow entry needs rule, path and reason`)
  }
  for (const source of config.guard?.ask ?? []) {
    if (!isPattern(source)) problems.push(`${CONFIG_FILE}: guard.ask has an invalid pattern: ${source}`)
  }
  return problems
}

function check(root, quiet) {
  const lock = readJson(path.join(root, LOCK_FILE), null)
  if (!lock) throw new Error(`${LOCK_FILE} is missing. Run init from the template first.`)
  const manifest = readJson(path.join(HERE, 'manifest.json'))
  const problems = [...checkFiles(root, lock, manifest), ...checkGuides(root, lock), ...checkLinks(root), ...checkConfig(root)]
  for (const problem of problems) say(`- ${problem}`)
  if (problems.length > 0) return 1
  const always = ['AGENTS.md', 'CLAUDE.md'].reduce((total, name) => total + Buffer.byteLength(readText(path.join(root, name)) ?? ''), 0)
  if (!quiet) {
    say(`Agent kit ${lock.version} is intact (${Object.keys(lock.files).length} files).`)
    say(`Always-on guidance: ${(always / 1000).toFixed(1)} KB, about ${Math.round(always / 4)} tokens in every session.`)
    if (always > CONTEXT_BUDGET) say(`That is above ${CONTEXT_BUDGET / 1000} KB. Move detail that only some tasks need into .agents/rules or docs.`)
  }
  return 0
}

function update(root, args) {
  const lock = readJson(path.join(root, LOCK_FILE))
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-kit-'))
  const ref = option(args, '--ref')
  try {
    const checkout = path.join(scratch, 'template')
    const cloned = git(scratch, ['clone', '--quiet', '--depth', '1', ...ref ? ['--branch', ref] : [], lock.source, checkout])
    if (cloned === null) throw new Error(`Could not clone ${lock.source}${ref ? ` at ${ref}` : ''}`)
    const latest = readJson(path.join(checkout, 'kit', 'manifest.json'))
    if (latest.digest === lock.digest && !args.includes('--force')) {
      say(`Agent kit ${lock.version} is the latest version.`)
      return 0
    }
    if (args.includes('--check')) {
      say(`Agent kit ${latest.version} is available; this repository has ${lock.version}. Run: node .agents/kit/kit.mjs update`)
      return 0
    }
    const force = args.includes('--force') ? ['--force'] : []
    const result = spawnSync(process.execPath, [path.join(checkout, 'kit', 'runtime', 'kit.mjs'), 'sync', '--to', root, ...force], {stdio: 'inherit'})
    return result.status ?? 1
  } finally {
    fs.rmSync(scratch, {recursive: true, force: true})
  }
}

function note(root) {
  const text = fs.readFileSync(0, 'utf8').trim()
  const file = path.join(stateDir(root), 'notes.md')
  fs.mkdirSync(path.dirname(file), {recursive: true})
  fs.writeFileSync(file, text ? `${text}\n` : '')
  say(text ? 'Notes saved. They come back after compaction or a resume.' : 'Notes cleared.')
  return 0
}

function main() {
  const [command, ...args] = process.argv.slice(2)
  const target = option(args, '--to')
  if (command === 'init' || command === 'sync') {
    if (!target) throw new Error(`${command} needs --to <repo>`)
    const root = repoRoot(path.resolve(target))
    if (!root) throw new Error(`${target} is not a git repository`)
    if (command === 'init' && TEMPLATE) init(root)
    sync(root, args.includes('--force'))
    return 0
  }
  const root = repoRoot(process.cwd())
  if (!root) throw new Error('kit.mjs needs a git repository')
  if (command === 'check') return check(root, args.includes('--quiet'))
  if (command === 'update') return update(root, args)
  if (command === 'note') return note(root)
  say(USAGE)
  return 2
}

try {
  process.exitCode = main()
} catch (error) {
  process.stderr.write(`${error.message}\n`)
  process.exitCode = 1
}
