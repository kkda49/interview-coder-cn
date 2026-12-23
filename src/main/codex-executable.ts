import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)

export function codexExecutableCandidates(env = process.env): string[] {
  if (process.platform !== 'win32') return ['codex']
  const arch = process.arch === 'arm64' ? 'arm64' : 'x64'
  const triple = arch === 'arm64' ? 'aarch64-pc-windows-msvc' : 'x86_64-pc-windows-msvc'
  const prefixes = [
    env.npm_config_prefix,
    env.APPDATA && join(env.APPDATA, 'npm'),
    env.ProgramFiles && join(env.ProgramFiles, 'nodejs')
  ].filter((prefix): prefix is string => Boolean(prefix))
  const candidates = prefixes.flatMap((prefix) => {
    const scope = join(prefix, 'node_modules', '@openai')
    const cli = join(scope, 'codex')
    const packageName = `codex-win32-${arch}`
    return [
      join(cli, 'node_modules', '@openai', packageName, 'vendor'),
      join(scope, packageName, 'vendor'),
      join(cli, 'vendor')
    ].flatMap((vendor) => [
      join(vendor, triple, 'bin', 'codex.exe'),
      join(vendor, triple, 'codex', 'codex.exe')
    ])
  })
  if (env.USERPROFILE) candidates.push(join(env.USERPROFILE, '.local', 'bin', 'codex.exe'))
  if (env.LOCALAPPDATA) {
    candidates.push(join(env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links', 'codex.exe'))
  }
  return [...new Set(candidates.filter(existsSync)), 'codex.exe']
}

export async function windowsDesktopCodex(): Promise<string | undefined> {
  if (process.platform !== 'win32') return undefined
  const powershell = join(
    process.env.SystemRoot || 'C:\\Windows',
    'System32/WindowsPowerShell/v1.0/powershell.exe'
  )
  try {
    const { stdout } = await run(
      powershell,
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        'Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1 -ExpandProperty InstallLocation'
      ],
      { windowsHide: true, timeout: 10000 }
    )
    const installation = stdout.trim()
    if (installation) {
      const binary = join(installation, 'app', 'resources', 'codex.exe')
      if (existsSync(binary)) return binary
    }
  } catch {
    // The desktop package may be absent or blocked by system policy.
  }
  return undefined
}

export async function localCodexAccountStatus(
  binary: string,
  cwd: string,
  env: NodeJS.ProcessEnv
): Promise<'signed-in' | 'signed-out' | undefined> {
  try {
    const { stdout, stderr } = await run(
      binary,
      ['-c', 'cli_auth_credentials_store="auto"', 'login', 'status'],
      { cwd, env, windowsHide: true, timeout: 3500 }
    )
    if (/^Logged in using ChatGPT\s*$/im.test(stdout + '\n' + stderr)) return 'signed-in'
  } catch (error) {
    const failure = error as { code?: number; stdout?: string; stderr?: string }
    const output = (failure.stdout ?? '') + '\n' + (failure.stderr ?? '')
    if (failure.code === 1 && /^Not logged in\s*$/im.test(output)) return 'signed-out'
  }
  return undefined
}
