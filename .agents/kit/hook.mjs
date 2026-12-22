#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import {judgeCommand, pullRequestTarget, sameRepository} from './lib/guard.mjs'
import {defaultBranch, git, loadConfig, readJson, receipt, repoRoot, sha256, stateDir, treeHash, writeJson} from './lib/repo.mjs'
import {simpleCommands} from './lib/shell.mjs'

const GATE = 'node .agents/kit/gate.mjs'
const SESSION_DAYS = 14

function reply(event, fields) {
  return {hookSpecificOutput: {hookEventName: event, ...fields}}
}

function permission(verdict) {
  return reply('PreToolUse', {permissionDecision: verdict.decision, permissionDecisionReason: verdict.reason})
}

class Session {
  constructor(root, id) {
    this.root = root
    this.file = path.join(stateDir(root), 'sessions', `${String(id).replace(/[^\w-]/g, '')}.json`)
    this.data = readJson(this.file, {})
  }

  save(fields) {
    this.data = {...this.data, ...fields}
    writeJson(this.file, this.data)
  }
}

function removeOldSessions(root) {
  const directory = path.join(stateDir(root), 'sessions')
  if (!fs.existsSync(directory)) return
  const oldest = Date.now() - SESSION_DAYS * 86_400_000
  for (const name of fs.readdirSync(directory)) {
    const file = path.join(directory, name)
    if (fs.statSync(file).mtimeMs < oldest) fs.rmSync(file, {force: true})
  }
}

function onSessionStart({input, root, session}) {
  removeOldSessions(root)
  if (!session.data.startTree) session.save({startTree: treeHash(root)})
  if (!['compact', 'resume'].includes(input.source)) return null
  const notes = path.join(stateDir(root), 'notes.md')
  if (!fs.existsSync(notes)) return null
  return reply('SessionStart', {
    additionalContext: `Your saved working notes. Check anything that may have changed since:\n${fs.readFileSync(notes, 'utf8').slice(0, 8000)}`,
  })
}

function onUserPromptSubmit({session}) {
  if (session.data.spawns || session.data.failures) session.save({spawns: 0, failures: {}})
  return null
}

function callKey(input) {
  return sha256(JSON.stringify([input.agent_id ?? '', input.tool_name, input.tool_input?.command])).slice(0, 16)
}

function guardPullRequest(root) {
  const head = receipt(root, git(root, ['rev-parse', 'HEAD^{tree}']))
  if (head?.ok && ['full', 'waived'].includes(head.level)) return null
  return {
    decision: 'deny',
    reason: `The committed version has no passing full gate. Run \`${GATE} full\` on a committed tree, fix what it reports, then open the pull request. If a check cannot run here, record why with \`${GATE} waive --reason "…"\` and say so in the pull request.`,
  }
}

function guardSpawn({input, session, config}) {
  if (input.agent_id || input.tool_input?.subagent_type === 'web-fetch') return null
  const spawns = (session.data.spawns ?? 0) + 1
  session.save({spawns})
  if (spawns % config.limits.spawns !== 0) return null
  return {decision: 'ask', reason: `This is subagent ${spawns} for one request. Each starts from nothing and costs its own context.`}
}

function guardRepeat({input, session, config}) {
  const count = session.data.failures?.[callKey(input)]?.count ?? 0
  if (count < config.limits.sameFailure * 2) return null
  return {
    decision: 'ask',
    reason: `This exact command has failed ${count} times in a row with the same error. If the user has not approved another try, stop and report what fails, what you tried and the options.`,
  }
}

function guardCommand(context) {
  const {input, root, config} = context
  const commands = simpleCommands(input.tool_input?.command ?? '')
  const verdicts = commands.map(command => judgeCommand(command, input.cwd ?? root, config.guard))
  verdicts.push(guardRepeat(context))
  const target = commands.map(pullRequestTarget).find(Boolean)
  if (target && sameRepository(target, root)) verdicts.push(guardPullRequest(root))
  const found = verdicts.filter(Boolean)
  return found.find(verdict => verdict.decision === 'deny') ?? found[0] ?? null
}

function onPreToolUse(context) {
  const tool = context.input.tool_name ?? ''
  let verdict = null
  if (tool === 'Bash') verdict = guardCommand(context)
  else if (tool === 'Agent' || tool === 'Task') verdict = guardSpawn(context)
  else if (/create_pull_request$/.test(tool)) verdict = guardPullRequest(context.root)
  else if (/merge_pull_request$/.test(tool)) verdict = {decision: 'ask', reason: 'This merges a pull request.'}
  return verdict && permission(verdict)
}

function errorKey(input) {
  const text = String(input.error ?? '').slice(0, 20_000)
  return sha256(text.replace(/0x[0-9a-f]+/gi, '#').replace(/\d+(\.\d+)?/g, '#')).slice(0, 16)
}

function onPostToolUse({input, session}) {
  const key = callKey(input)
  if (!session.data.failures?.[key]) return null
  session.save({failures: Object.fromEntries(Object.entries(session.data.failures).filter(([name]) => name !== key))})
  return null
}

function onPostToolUseFailure({input, session, config}) {
  if (input.is_interrupt) return null
  const key = callKey(input)
  const error = errorKey(input)
  const previous = session.data.failures?.[key]
  const count = previous?.error === error ? previous.count + 1 : 1
  const recent = Object.entries(session.data.failures ?? {}).filter(([name]) => name !== key).slice(-40)
  session.save({failures: Object.fromEntries([...recent, [key, {error, count}]])})

  const limit = config.limits.sameFailure
  if (count < limit) return null
  return reply('PostToolUseFailure', {
    additionalContext: `This call has failed ${count} times with the same error, so the last fixes did not touch the cause. Do not repeat it. Name the assumption the fixes shared, test that assumption with a different observation, or hand back with what you know. After ${limit * 2} failures it needs the user's approval.`,
  })
}

function onStop({input, root, session, config}) {
  if (input.stop_hook_active || (input.background_tasks ?? []).length > 0) return null
  if ((input.last_assistant_message ?? '').trimEnd().endsWith('?')) return null
  if (config.checks.fast.length + config.checks.full.length === 0) return null
  const tree = treeHash(root)
  const untouched = [session.data.startTree, git(root, ['rev-parse', `origin/${defaultBranch(root)}^{tree}`])]
  if (!tree || !session.data.startTree || untouched.includes(tree) || session.data.nudged === tree) return null
  if (receipt(root, tree)?.ok) return null
  session.save({nudged: tree})
  return {
    decision: 'block',
    reason: `Files changed and no check has passed on this version. If the work is finished, run \`${GATE} fast\` (or \`full\` before a pull request) and report the result. If it is not finished or cannot be checked here, say so plainly and stop.`,
  }
}

const HANDLERS = {
  SessionStart: onSessionStart,
  UserPromptSubmit: onUserPromptSubmit,
  PreToolUse: onPreToolUse,
  PostToolUse: onPostToolUse,
  PostToolUseFailure: onPostToolUseFailure,
  Stop: onStop,
}

function main() {
  const input = JSON.parse(fs.readFileSync(0, 'utf8'))
  const handler = HANDLERS[input.hook_event_name]
  const root = handler && repoRoot(input.cwd ?? process.cwd())
  if (!root) return
  const output = handler({input, root, session: new Session(root, input.session_id), config: loadConfig(root)})
  if (output) process.stdout.write(JSON.stringify(output))
}

try {
  main()
} catch (error) {
  process.stderr.write(`agent kit hook skipped: ${error.message}\n`)
}
