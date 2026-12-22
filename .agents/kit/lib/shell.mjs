import path from 'node:path'

const OPERATORS = ['&&', '||', ';', '|', '&', '\n', '(', ')']
const KEYWORDS = new Set(['!', '{', '}', 'if', 'then', 'else', 'elif', 'fi', 'do', 'done', 'while', 'until', 'time'])
const SHELLS = new Set(['bash', 'sh', 'zsh', 'dash'])
const WRAPPERS = {
  sudo: {valued: ['-u', '-g']},
  env: {valued: ['-u', '-C']},
  command: {},
  exec: {},
  nohup: {},
  nice: {valued: ['-n']},
  timeout: {valued: ['-s', '-k'], positional: 1},
  xargs: {valued: ['-I', '-n', '-P', '-L', '-d']},
  npx: {valued: ['-p', '--package']},
  bunx: {},
}
const RUNNERS = {npm: ['exec'], pnpm: ['exec', 'dlx'], yarn: ['exec', 'dlx'], bun: ['x']}

function matchingParen(text, from) {
  let depth = 1
  let index = from
  while (index < text.length && depth > 0) {
    if (text[index] === '(') depth += 1
    if (text[index] === ')') depth -= 1
    index += 1
  }
  return index
}

class Scanner {
  constructor(text) {
    this.text = text
    this.index = 0
    this.commands = [[]]
    this.word = null
    this.nested = []
    this.heredocs = []
  }

  append(value) {
    this.word = (this.word ?? '') + value
  }

  endWord() {
    if (this.word !== null) this.commands.at(-1).push(this.word)
    this.word = null
  }

  substitution() {
    if (this.text.startsWith('$(', this.index)) {
      const end = matchingParen(this.text, this.index + 2)
      this.nested.push(this.text.slice(this.index + 2, end - 1))
      this.index = end
      this.append('')
      return true
    }
    if (this.text[this.index] !== '`') return false
    const close = this.text.indexOf('`', this.index + 1)
    const end = close < 0 ? this.text.length : close
    this.nested.push(this.text.slice(this.index + 1, end))
    this.index = end + 1
    this.append('')
    return true
  }

  quoted(quote) {
    this.append('')
    this.index += 1
    while (this.index < this.text.length && this.text[this.index] !== quote) {
      if (quote === '"' && this.substitution()) continue
      if (quote === '"' && this.text[this.index] === '\\') this.index += 1
      this.append(this.text[this.index] ?? '')
      this.index += 1
    }
    this.index += 1
  }

  heredoc() {
    const match = /^<<(-?)\s*(?:'([^']+)'|"([^"]+)"|\\?([\w.-]+))/.exec(this.text.slice(this.index))
    if (!match) return false
    this.endWord()
    this.heredocs.push(match[2] ?? match[3] ?? match[4])
    this.index += match[0].length
    return true
  }

  skipHeredocs() {
    for (const delimiter of this.heredocs) {
      let line = null
      while (this.index < this.text.length && line !== delimiter) {
        const end = this.text.indexOf('\n', this.index)
        const stop = end < 0 ? this.text.length : end
        line = this.text.slice(this.index, stop).trim()
        this.index = stop + 1
      }
    }
    this.heredocs = []
  }

  operator() {
    const found = OPERATORS.find(value => this.text.startsWith(value, this.index))
    if (!found) return false
    const redirect = found === '&' && (this.text[this.index - 1] === '>' || this.text[this.index + 1] === '>')
    if (redirect) return false
    this.endWord()
    this.commands.push([])
    this.index += found.length
    if (found === '\n') this.skipHeredocs()
    return true
  }

  comment() {
    if (this.text[this.index] !== '#' || this.word !== null) return false
    const end = this.text.indexOf('\n', this.index)
    this.index = end < 0 ? this.text.length : end
    return true
  }

  step() {
    const char = this.text[this.index]
    if (this.comment() || this.substitution() || this.operator()) return
    if (this.text.startsWith('<<', this.index) && !this.text.startsWith('<<<', this.index) && this.heredoc()) return
    if (char === ' ' || char === '\t') {
      this.endWord()
      this.index += 1
      return
    }
    if (char === '"' || char === "'") {
      this.quoted(char)
      return
    }
    if (char === '\\') {
      this.index += 1
      if (this.text[this.index] !== '\n') this.append(this.text[this.index] ?? '')
      this.index += 1
      return
    }
    this.append(char)
    this.index += 1
  }

  scan() {
    while (this.index < this.text.length) this.step()
    this.endWord()
    return this.commands.filter(command => command.length > 0)
  }
}

function skipOptions(words, from, valued = []) {
  let index = from
  while (words[index]?.startsWith('-')) index += valued.includes(words[index]) ? 2 : 1
  return index
}

function unwrap(words) {
  let index = 0
  while (index < words.length) {
    const word = words[index]
    const name = path.basename(word)
    if (/^\w+=/.test(word) || KEYWORDS.has(word)) index += 1
    else if (WRAPPERS[name]) index = skipOptions(words, index + 1, WRAPPERS[name].valued) + (WRAPPERS[name].positional ?? 0)
    else if (RUNNERS[name]?.includes(words[index + 1])) index = skipOptions(words, index + 2)
    else break
  }
  return words.slice(index)
}

function expand(words) {
  const command = unwrap(words)
  if (command.length === 0) return []
  const name = path.basename(command[0])
  const inline = SHELLS.has(name) ? command.findIndex(word => /^-\w*c$/.test(word)) : -1
  if (inline > 0 && command[inline + 1] !== undefined) return simpleCommands(command[inline + 1])
  return [[name, ...command.slice(1)]]
}

export function simpleCommands(text) {
  const scanner = new Scanner(text)
  const direct = scanner.scan().flatMap(expand)
  return [...direct, ...scanner.nested.flatMap(simpleCommands)]
}
