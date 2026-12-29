import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { launchScript, runSetup, type Run } from '../src/setup.ts'

type Call = { command: string, args: string[], input?: string }
function setup({ stored = '', answers = [] as (string | null)[], missing = [] as string[], existing = [] as string[], broken = false } = {}) {
  const calls: Call[] = [], lines: string[] = []
  const ok = (stdout = '') => ({ status: 0, stdout, stderr: '' })
  const no = (stderr = '') => ({ status: 1, stdout: '', stderr })
  const run: Run = (command, args, input) => {
    calls.push({ command, args, input })
    if (command.endsWith('osascript')) {
      const answer = answers.shift()
      return typeof answer === 'string' ? ok(answer + '\n') : no('execution error: User canceled. (-128)')
    }
    if (command.endsWith('security')) {
      if (args[0] === '-i') { if (!broken) stored = /-w "(.*)"/.exec(input ?? '')?.[1] ?? ''; return ok() }
      return stored ? ok(args.includes('-w') ? stored + '\n' : '') : no()
    }
    if (missing.includes(command)) return { status: null, stdout: '', stderr: '' }
    if (args[1] === 'get') return existing.includes(command) ? ok() : no()
    if (args[1] === 'add' && existing.includes(command)) return no('MCP server contiver already exists in user config')
    return ok()
  }
  const result = runSetup({ run, log: line => lines.push(line), platform: 'darwin', node: '/bin/node', entry: '/x/main.ts' })
  return { result, calls, lines, stored: () => stored, added: calls.filter(c => c.args[1] === 'add').map(c => c.command) }
}

test('stores key and connects both clients in read mode without exposing the key', () => {
  const { result, calls, lines, stored, added } = setup({ answers: ['cz_test_mock'] })
  assert.ok(result)
  assert.equal(stored(), 'cz_test_mock')
  assert.deepEqual(added, ['claude', 'codex'])
  for (const call of calls.filter(c => c.args[1] === 'add')) assert.ok(call.args.includes('CONTIVER_MODE=read'))
  assert.ok(!JSON.stringify(calls.map(c => c.args)).includes('cz_test_mock'))
  assert.ok(!lines.join().includes('cz_test_mock'))
})
test('cancel changes nothing', () => {
  for (const options of [{ answers: [null] }, { stored: 'cz_old', answers: [null] }]) {
    const { result, calls, added } = setup(options)
    assert.equal(result, false)
    assert.deepEqual(added, [])
    assert.ok(!calls.some(c => c.args[0] === '-i'))
  }
})
test('invalid key is asked for again', () => {
  const { result, stored } = setup({ answers: ['wrong', 'cz_a" -x', ' cz_good '] })
  assert.ok(result)
  assert.equal(stored(), 'cz_good')
})
test('stored key can be kept or replaced', () => {
  assert.equal(setup({ stored: 'cz_old', answers: ['Ponechať'] }).stored(), 'cz_old')
  assert.equal(setup({ stored: 'cz_old', answers: ['Nahradiť', 'cz_new'] }).stored(), 'cz_new')
})
test('existing server settings are not overwritten', () => {
  const { result, added, lines } = setup({ answers: ['cz_mock'], existing: ['claude', 'codex'] })
  assert.ok(result)
  assert.deepEqual(added, ['claude'])
  assert.equal(lines.filter(l => l.includes('nemením')).length, 2)
})
test('missing clients, failed save and other systems are reported', () => {
  assert.deepEqual(setup({ answers: ['cz_mock'], missing: ['claude'] }).added, ['codex'])
  assert.equal(setup({ answers: ['cz_mock'], missing: ['claude', 'codex'] }).result, false)
  const failed = setup({ answers: ['cz_mock'], broken: true })
  assert.equal(failed.result, false)
  assert.deepEqual(failed.added, [])
  assert.equal(runSetup({ platform: 'linux', log: () => {}, run: () => assert.fail() }), false)
})
test('launch script handles spaces and quotes in paths', () => {
  const script = launchScript('/bin/echo', "/tmp/a b/it's $HOME/main.ts", 'x')
  const output = execFileSync('/bin/sh', ['-c', script.slice(script.indexOf('exec '))], { encoding: 'utf8' })
  assert.equal(output.trim(), "/tmp/a b/it's $HOME/main.ts")
})
