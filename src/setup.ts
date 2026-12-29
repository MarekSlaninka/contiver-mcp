import { spawnSync } from 'node:child_process'
import { existsSync, realpathSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { fileURLToPath } from 'node:url'

type Outcome = { status: number | null, stdout: string, stderr: string }
export type Run = (command: string, args: string[], input?: string) => Outcome
type Options = { run?: Run, log?: (line: string) => void, platform?: string, node?: string, entry?: string, service?: string }

const osascript = '/usr/bin/osascript'
const security = '/usr/bin/security'
// Quotes and backslashes are refused because the key is passed through the security command parser.
const validKey = /^cz_[^\s"'\\]+$/

const spawn: Run = (command, args, input) => {
  const { status, stdout, stderr } = spawnSync(command, args, { input, encoding: 'utf8' })
  return { status, stdout: stdout ?? '', stderr: stderr ?? '' }
}
const shellQuote = (value: string) => "'" + value.replaceAll("'", "'\\''") + "'"

export const launchScript = (node: string, entry: string, service: string) =>
  `export CONTIVER_API_KEY="$(${security} find-generic-password -s ${service} -w)"; exec ${shellQuote(node)} ${shellQuote(entry)}`

// Prefer the stable PATH entry over the versioned path, which disappears after a Node.js upgrade.
function findNode() {
  const actual = realpathSync(process.execPath)
  const stable = (process.env.PATH ?? '').split(delimiter).filter(dir => dir.startsWith('/'))
    .map(dir => join(dir, 'node')).find(path => existsSync(path) && realpathSync(path) === actual)
  return stable ?? process.execPath
}

const askKey = (message: string) => `tell me to activate
text returned of (display dialog "${message}" default answer "" with hidden answer with title "Contiver MCP" buttons {"Zrušiť", "Uložiť"} default button "Uložiť" cancel button "Zrušiť")`
const askReplace = `tell me to activate
button returned of (display dialog "Contiver API kľúč už je uložený v Kľúčenke." with title "Contiver MCP" buttons {"Zrušiť", "Nahradiť", "Ponechať"} default button "Ponechať" cancel button "Zrušiť")`

export function runSetup({ run = spawn, log = console.log, platform = process.platform, node = findNode(),
  entry = fileURLToPath(new URL('./main.ts', import.meta.url)), service = 'contiver-mcp' }: Options = {}): boolean {
  if (platform !== 'darwin') {
    log('Príkaz setup zatiaľ podporuje iba macOS. Postupujte podľa README.')
    return false
  }
  const dialog = (script: string) => {
    const result = run(osascript, ['-e', script])
    if (result.status === 0) return result.stdout.replace(/\n$/, '')
    log(result.stderr.includes('-128') ? 'Zrušené. Nič sa nezmenilo.' : 'Okno sa nepodarilo otvoriť. Spustite príkaz priamo na svojom Macu.')
    return undefined
  }

  const stored = run(security, ['find-generic-password', '-s', service]).status === 0
  const choice = stored ? dialog(askReplace) : 'Nahradiť'
  if (choice === undefined) return false
  if (choice === 'Nahradiť') {
    log('Otvorilo sa okno na zadanie API kľúča.')
    let key = dialog(askKey('Vložte Contiver API kľúč. Na začiatok odporúčame testovací (cz_test_…).'))?.trim()
    while (key !== undefined && !validKey.test(key))
      key = dialog(askKey('Kľúč nie je platný. Musí sa začínať na cz_ a nesmie obsahovať medzery ani úvodzovky.'))?.trim()
    if (key === undefined) return false
    // The key goes through stdin so that it never appears in the process list.
    run(security, ['-i'], `add-generic-password -U -s ${service} -a contiver -w "${key}"\n`)
    if (run(security, ['find-generic-password', '-s', service, '-w']).stdout.trim() !== key) {
      log('Kľúč sa nepodarilo uložiť do Kľúčenky.')
      return false
    }
    log('Kľúč je uložený v Kľúčenke.')
  } else log('Uložený kľúč zostáva bez zmeny.')

  const launch = ['--env', 'CONTIVER_MODE=read', '--', '/bin/sh', '-c', launchScript(node, entry, service)]
  const clients = [
    { name: 'Claude Code', command: 'claude', add: ['mcp', 'add', 'contiver', '--scope', 'user', ...launch] },
    { name: 'Codex', command: 'codex', add: ['mcp', 'add', 'contiver', ...launch] }
  ]
  let ready = 0, failed = false
  for (const { name, command, add } of clients) {
    if (run(command, ['--version']).status !== 0) {
      log(`${name}: nenájdený, preskakujem.`)
      continue
    }
    // Codex overwrites an existing server without asking, Claude Code refuses to.
    const exists = command === 'codex' && run(command, ['mcp', 'get', 'contiver']).status === 0
    const result = exists ? undefined : run(command, add)
    if (exists || result?.stderr.includes('already exists') || result?.stdout.includes('already exists'))
      log(`${name}: server contiver už je nastavený, jeho nastavenie nemením.`)
    else if (result?.status === 0) log(`${name}: pripojený v režime read.`)
    else {
      log(`${name}: pripojenie zlyhalo. Postupujte podľa README.`)
      failed = true
      continue
    }
    ready++
  }
  if (!ready) log('Nenašiel sa žiadny pripojený klient. Nainštalujte Claude Code alebo Codex a spustite príkaz znova.')
  else log('Hotovo. Reštartujte klienta, aby sa nástroje načítali.')
  return ready > 0 && !failed
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url))
  process.exitCode = runSetup() ? 0 : 1
