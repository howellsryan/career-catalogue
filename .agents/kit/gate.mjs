#!/usr/bin/env node
import {spawn, spawnSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import {clearTimeout, setTimeout} from 'node:timers'
import {fileURLToPath} from 'node:url'
import {changedFiles, inspectChange} from './lib/diff.mjs'
import {
  branchState, git, globToRegExp, loadConfig, readJson, receipt, repoRoot, saveReceipt, stateDir, treeHash, writeJson,
} from './lib/repo.mjs'

const USAGE = `Usage:
  gate.mjs fast | full [--force] [--new-approach "what is different this time"]
  gate.mjs status
  gate.mjs waive --reason "which check cannot run here and why"
  gate.mjs reset --reason "what the user decided"`

const ERROR_LINE = /\b(error|fail(ed|ure|ing)?|fatal|exception|panic|traceback|expected|received|not ok|cannot find|undefined|denied)\b|[✖✗×❌]|\bTS\d{4}\b|:\d+:\d+/i
const PASSED = {fast: ['fast', 'full'], full: ['full']}

const say = text => process.stdout.write(`${text}\n`)
process.stdout.on('error', error => {
  if (error.code !== 'EPIPE') throw error
})
const seconds = ms => `${(ms / 1000).toFixed(1)}s`

function option(args, name) {
  const index = args.indexOf(name)
  const value = index >= 0 ? args[index + 1] : undefined
  return value && !value.startsWith('--') ? value : null
}

function summarise(log) {
  const escape = String.fromCharCode(27)
  const clean = log.replace(new RegExp(`${escape}\\[[0-9;]*[A-Za-z]`, 'g'), '').split('\n').map(line => line.trimEnd()).filter(Boolean)
  const tail = clean.slice(-12)
  const errors = [...new Set(clean.slice(0, -12).filter(line => ERROR_LINE.test(line)))].slice(0, 25)
  const lines = errors.length > 0 ? [...errors, '…', ...tail] : tail
  return lines.map(line => `    ${line.length > 240 ? `${line.slice(0, 240)}…` : line}`).join('\n')
}

function runCheck(root, check, logFile, minutes) {
  return new Promise(resolve => {
    const started = Date.now()
    const log = fs.openSync(logFile, 'w')
    const child = spawn(check.run, {
      cwd: path.join(root, check.cwd ?? '.'),
      shell: true,
      detached: process.platform !== 'win32',
      stdio: ['ignore', log, log],
      env: {...process.env, FORCE_COLOR: '0'},
    })
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      try {
        process.kill(process.platform === 'win32' ? child.pid : -child.pid, 'SIGKILL')
      } catch {
        child.kill('SIGKILL')
      }
    }, (check.minutes ?? minutes) * 60_000)
    const finish = code => {
      clearTimeout(timer)
      fs.closeSync(log)
      resolve({name: check.name, ok: code === 0 && !timedOut, code, timedOut, ms: Date.now() - started, logFile})
    }
    child.on('error', () => finish(127))
    child.on('exit', finish)
  })
}

function selectChecks(config, level, changed) {
  const checks = config.checks[level].length > 0 ? config.checks[level] : config.checks.fast
  const named = checks.map(check => typeof check === 'string' ? {name: check, run: check} : {name: check.run, ...check})
  const touches = check => !check.paths || changed === null
    || check.paths.some(glob => changed.some(file => globToRegExp(glob).test(file)))
  return {selected: named.filter(touches), untouched: named.filter(check => !touches(check))}
}

function checkKit(root) {
  const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'kit.mjs')
  const result = spawnSync(process.execPath, [script, 'check', '--quiet'], {cwd: root, encoding: 'utf8'})
  return {ok: result.status === 0, output: `${result.stdout}${result.stderr}`.trim()}
}

function reportDiff(change) {
  if (change.unmeasured) say(`NOTE  change guard: ${change.unmeasured}`)
  for (const finding of change.findings) {
    say(`FAIL  ${finding.rule}: ${finding.file}${finding.line ? `:${finding.line}` : ''}\n    ${finding.help}`)
  }
  if (change.comments.length === 0) return
  const places = change.comments.slice(0, 8).map(entry => `${entry.file}:${entry.line}`).join(', ')
  say(`NOTE  ${change.comments.length} comment line(s) added. Keep only what the code cannot say: ${places}`)
}

function openRound(root, config, args) {
  const file = branchState(root)
  const state = readJson(file, {failures: 0, approaches: []})
  if (state.failures < config.limits.gateRounds) return {file, state}
  if (state.approaches.length >= config.limits.newApproaches) {
    say(`STOP  ${state.approaches.length + 1} approaches have failed on this branch. Hand back to the user: what fails, what you tried, your best explanation and the options. Continue only on their decision (gate.mjs reset --reason).`)
    return null
  }
  const approach = option(args, '--new-approach')
  if (!approach) {
    say(`STOP  ${state.failures} full runs in a row have failed. Read the failures together and name the assumption your fixes share. Then rerun with --new-approach "what is different this time".`)
    return null
  }
  const next = {...state, failures: 0, approaches: [...state.approaches, approach]}
  writeJson(file, next)
  return {file, state: next}
}

function remember(round, level, ok) {
  if (level !== 'full') return
  writeJson(round.file, ok ? {failures: 0, approaches: []} : {...round.state, failures: round.state.failures + 1})
}

function alreadySettled(root, tree, level, force) {
  const previous = receipt(root, tree)
  if (!previous || force) return null
  if (PASSED[level].includes(previous.level) && previous.ok) {
    say(`PASS  ${level} already passed for this exact version (${previous.at}).`)
    return 0
  }
  if (!previous.ok && previous.level === level) {
    say(`FAIL  this exact version already failed: ${previous.failed.join(', ')}. Change something first; use --force only if you can say why the result would differ.`)
    return 1
  }
  return null
}

async function runLevel(root, level, args) {
  const config = loadConfig(root)
  const tree = treeHash(root)
  const settled = alreadySettled(root, tree, level, args.includes('--force'))
  if (settled !== null) return settled

  const round = level === 'full' ? openRound(root, config, args) : {}
  if (!round) return 1

  const started = Date.now()
  const failed = []
  const kit = checkKit(root)
  if (!kit.ok) {
    failed.push('agent kit')
    say(`FAIL  agent kit\n${kit.output.split('\n').map(line => `    ${line}`).join('\n')}`)
  }
  const change = inspectChange(root, config, tree)
  if (change.findings.length > 0) failed.push('change guard')
  reportDiff(change)

  const logs = path.join(stateDir(root), 'logs')
  fs.mkdirSync(logs, {recursive: true})
  const {selected, untouched} = selectChecks(config, level, change.base ? changedFiles(root, change.base, tree) : null)
  for (const check of selected) {
    const logFile = path.join(logs, `${check.name.replace(/[^\w.-]+/g, '-').slice(0, 60)}.log`)
    const result = await runCheck(root, check, logFile, config.limits.minutes)
    if (result.ok) say(`PASS  ${check.name} (${seconds(result.ms)})`)
    else {
      failed.push(check.name)
      const outcome = result.timedOut ? 'timed out' : `exit ${result.code}`
      say(`FAIL  ${check.name} (${outcome}, ${seconds(result.ms)})\n${summarise(fs.readFileSync(logFile, 'utf8'))}\n    full log: ${logFile}`)
    }
  }
  for (const check of untouched) say(`SKIP  ${check.name}: nothing it covers changed`)
  if (selected.length + untouched.length === 0) say('NOTE  .agents/kit.json lists no checks, so nothing was proven.')

  const ok = failed.length === 0
  const record = {
    level,
    ok,
    failed,
    checks: selected.map(check => check.name),
    skipped: untouched.map(check => check.name),
    at: new Date().toISOString(),
    ms: Date.now() - started,
  }
  saveReceipt(root, tree, record)
  const after = treeHash(root)
  if (after !== tree) {
    saveReceipt(root, after, record)
    say(`NOTE  the checks changed files: ${changedFiles(root, tree, after).slice(0, 10).join(', ')}. Commit or restore them.`)
  }
  remember(round, level, ok)
  say(ok ? `${level} gate passed in ${seconds(record.ms)}.` : `${level} gate failed: ${failed.join(', ')}.`)
  return ok ? 0 : 1
}

function waive(root, args) {
  const reason = option(args, '--reason')
  if (!reason) return usage()
  const tree = treeHash(root)
  const previous = receipt(root, tree)
  saveReceipt(root, tree, {level: 'waived', ok: true, failed: previous?.failed ?? [], reason, at: new Date().toISOString()})
  say('Waiver recorded for this exact version. Say in the pull request and in your final message what was not checked.')
  return 0
}

function reset(root, args) {
  const reason = option(args, '--reason')
  if (!reason) return usage()
  writeJson(branchState(root), {failures: 0, approaches: [], reset: reason})
  say('Attempt counters cleared for this branch.')
  return 0
}

function status(root) {
  const current = receipt(root, treeHash(root))
  const state = readJson(branchState(root), {failures: 0, approaches: []})
  const outcome = current ? `${current.level} ${current.ok ? 'passed' : 'failed'} at ${current.at}` : 'no result yet'
  say(`This version: ${outcome}\nFull runs failed in a row on this branch: ${state.failures}\nNew approaches used: ${state.approaches.length}`)
  return 0
}

function usage() {
  say(USAGE)
  return 2
}

async function main() {
  const [command, ...args] = process.argv.slice(2)
  const root = repoRoot(process.cwd())
  if (!root || git(root, ['rev-parse', '--git-dir']) === null) {
    say('gate.mjs needs a git repository.')
    return 2
  }
  if (command === 'fast' || command === 'full') return runLevel(root, command, args)
  if (command === 'waive') return waive(root, args)
  if (command === 'reset') return reset(root, args)
  if (command === 'status') return status(root)
  return usage()
}

process.exitCode = await main()
