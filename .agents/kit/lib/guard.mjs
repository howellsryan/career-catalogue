import path from 'node:path'
import {branchName, defaultBranch, git} from './repo.mjs'

const GIT_VALUED = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace'])
const GH_WRITE = /^(-[fF].*|--field.*|--raw-field.*|--input.*)$/
const PULLS = /^(?:https:\/\/api\.github\.com\/|\/)?repos\/([^/\s]+\/[^/\s]+)\/pulls\/?$/

const ask = reason => ({decision: 'ask', reason})
const deny = reason => ({decision: 'deny', reason})
const has = (args, ...names) => args.some(arg => names.includes(arg))
const shortFlag = (args, letter) => args.some(arg => /^-[A-Za-z]+$/.test(arg) && arg.includes(letter))

function gitCall(args, cwd) {
  let index = 0
  let directory = cwd
  while (args[index]?.startsWith('-')) {
    if (args[index] === '-C') directory = path.resolve(directory, args[index + 1] ?? '.')
    index += GIT_VALUED.has(args[index]) ? 2 : 1
  }
  return {verb: args[index], rest: args.slice(index + 1), directory}
}

function pushTargets(rest, directory) {
  const positional = rest.filter(arg => !arg.startsWith('-'))
  const refs = positional.slice(1)
  if (refs.length === 0) return [branchName(directory)]
  return refs.map(ref => {
    const target = ref.replace(/^\+/, '').split(':').at(-1).replace(/^refs\/heads\//, '')
    return target === 'HEAD' ? branchName(directory) : target
  })
}

function guardPush(rest, directory) {
  if (has(rest, '--no-verify')) return deny('--no-verify skips the repository\'s own checks. Fix what the hook reports.')
  if (has(rest, '--mirror', '--delete', '-d') || rest.some(arg => /^:\S/.test(arg))) return ask('This deletes or overwrites remote branches.')
  const main = defaultBranch(directory)
  const force = has(rest, '--force') || shortFlag(rest, 'f') || rest.some(arg => /^\+\S/.test(arg))
  if (pushTargets(rest, directory).includes(main)) return ask(`This pushes straight to ${main}. Changes normally land through a pull request.`)
  if (force) return deny('Use --force-with-lease on your own branch so a push you have not seen is not overwritten.')
  return null
}

function guardGit(args, cwd) {
  const {verb, rest, directory} = gitCall(args, cwd)
  if (verb === 'push') return guardPush(rest, directory)
  if (verb === 'commit' && (has(rest, '--no-verify') || shortFlag(rest, 'n'))) {
    return deny('--no-verify skips the repository\'s own checks. Fix what the hook reports.')
  }
  if (verb === 'reset' && has(rest, '--hard') && git(directory, ['status', '--porcelain', '--untracked-files=no'])) {
    return deny('Uncommitted changes would be lost. Commit them or run git stash first.')
  }
  if (verb === 'clean' && (has(rest, '--force') || shortFlag(rest, 'f')) && !shortFlag(rest, 'n')) {
    return deny('git clean deletes untracked files for good. Use git stash --include-untracked, or remove the named files.')
  }
  return null
}

function guardGh(args) {
  const [group, action, ...rest] = args
  if (group === 'pr' && action === 'merge') return ask('This merges a pull request.')
  if (group === 'pr' && action === 'review' && has(rest, '--approve', '-a')) return ask('This approves a pull request.')
  if (group === 'repo' && action === 'delete') return ask('This deletes a repository.')
  if (group === 'release' && ['create', 'delete'].includes(action)) return ask('This changes a public release.')
  if (group !== 'api') return null
  const words = args.slice(1).join(' ')
  if (/\/pulls\/\d+\/(merge|ccr\/auto_merge)\b/.test(words)) return ask('This merges a pull request.')
  if (/\bevent=APPROVE\b/.test(words)) return ask('This approves a pull request.')
  return null
}

function guardWrangler(args) {
  if (has(args, '--dry-run', '--help', '-h')) return null
  const [first, second] = args
  if (first === 'deploy' || first === 'publish' || (first === 'versions' && second === 'deploy')) return ask('This deploys to a live environment.')
  if (first === 'delete' || first === 'rollback') return ask('This changes a live environment.')
  if (first === 'd1' && has(args, '--remote') && ['execute', 'migrations'].includes(second) && !has(args, 'list')) return ask('This changes a remote database.')
  if (first === 'secret' && ['put', 'delete', 'bulk'].includes(second)) return ask('This changes live secrets.')
  return null
}

function guardScript(args) {
  const [verb, name] = ['run', 'run-script'].includes(args[0]) ? args : ['run', args[0]]
  if (verb !== undefined && /^(cf:)?deploy(:|$)|:remote$/.test(name ?? '') && !/preview|dry/.test(name)) {
    return ask(`The ${name} script changes a live environment.`)
  }
  return null
}

function guardRemove(args) {
  if (!shortFlag(args, 'r') && !shortFlag(args, 'R') && !has(args, '--recursive')) return null
  const risky = args.find(arg => /^(\/|\/\*|~\/?|\$HOME\/?|\.|\.\/|\.\.\/?|\*|\.git\/?)$/.test(arg))
  return risky ? deny(`Refusing to delete ${risky} recursively. Name the exact paths.`) : null
}

const RULES = {
  git: guardGit,
  gh: guardGh,
  wrangler: guardWrangler,
  npm: guardScript,
  pnpm: guardScript,
  yarn: guardScript,
  rm: guardRemove,
}

export function judgeCommand([name, ...args], cwd, guard = {ask: [], allowCommands: []}) {
  const text = [name, ...args].join(' ')
  const repoRule = guard.ask.find(pattern => new RegExp(pattern).test(text))
  if (repoRule) return ask(`This repository asks for confirmation before commands matching ${repoRule}.`)
  return RULES[name]?.(args, cwd) ?? null
}

function ghMethod(args) {
  const index = args.findIndex(arg => arg === '-X' || arg === '--method')
  if (index >= 0) return args[index + 1]?.toUpperCase()
  const inline = args.map(arg => /^(?:-X|--method=)(\w+)$/.exec(arg)?.[1]).find(Boolean)
  return inline?.toUpperCase()
}

export function pullRequestTarget([name, ...args]) {
  if (name !== 'gh') return null
  if (args[0] === 'pr' && ['create', 'new'].includes(args[1])) {
    return has(args, '--help', '--dry-run') ? null : 'current'
  }
  if (args[0] !== 'api') return null
  const endpoint = args.map(arg => PULLS.exec(arg)?.[1]).find(Boolean)
  if (!endpoint) return null
  const method = ghMethod(args) ?? (args.some(arg => GH_WRITE.test(arg)) ? 'POST' : 'GET')
  return method === 'POST' ? endpoint : null
}

export function sameRepository(target, cwd) {
  if (target === 'current') return true
  const origin = git(cwd, ['remote', 'get-url', 'origin'])
  const slug = origin?.replace(/\.git$/, '').split(/[/:]/).slice(-2).join('/')
  return slug?.toLowerCase() === target.toLowerCase()
}
