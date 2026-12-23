import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { createInterface } from 'node:readline'
import { app } from 'electron'

export type CodexNotification = { method: string; params?: unknown }
type RpcMessage = {
  id?: number | string
  method?: string
  params?: unknown
  result?: unknown
  error?: { message?: string }
}
type PendingRequest = {
  resolve: (result: unknown) => void
  reject: (error: Error) => void
  timer: ReturnType<typeof setTimeout>
}

export class CodexRpc extends EventEmitter {
  readonly ended = new AbortController()
  private readonly child: ChildProcessWithoutNullStreams
  private readonly pending = new Map<number, PendingRequest>()
  private nextId = 1

  constructor(command: string, args: string[], cwd: string, env: NodeJS.ProcessEnv) {
    super()
    this.child = spawn(command, args, { cwd, env, windowsHide: true, shell: false })
    this.child.stderr.resume()
    this.child.stdin.on('error', (error) => {
      // Let spawn report a more specific error before an early write failure.
      setImmediate(() => this.close(error))
    })
    this.child.once('error', (error) => this.close(error))
    this.child.once('exit', () => this.close())
    createInterface({ input: this.child.stdout }).on('line', (line) => {
      let message: RpcMessage
      try {
        message = JSON.parse(line) as RpcMessage
        if (!message || typeof message !== 'object') return
      } catch {
        return
      }
      if (message.method && message.id != null) {
        this.write({
          id: message.id,
          error: { code: -32601, message: 'Interactive tool requests are disabled in this client' }
        })
        return
      }
      if (message.method) {
        this.emit('notification', { method: message.method, params: message.params })
        return
      }
      const id = message.id
      if (typeof id !== 'number') return
      const pending = this.pending.get(id)
      if (!pending) return
      this.pending.delete(id)
      clearTimeout(pending.timer)
      if (message.error) pending.reject(new Error(message.error.message || 'Codex 请求失败'))
      else pending.resolve(message.result)
    })
  }

  private write(message: unknown) {
    if (!this.ended.signal.aborted && this.child.stdin.writable) {
      this.child.stdin.write(JSON.stringify(message) + '\n')
    }
  }

  async initialize(timeout?: number) {
    await this.request(
      'initialize',
      {
        clientInfo: {
          name: 'interview_coder_cn',
          title: '桌面多模态 AI 助手',
          version: app.getVersion()
        }
      },
      timeout
    )
    this.write({ method: 'initialized' })
  }

  request<T>(method: string, params: object = {}, timeout = 15000): Promise<T> {
    if (this.ended.signal.aborted) return Promise.reject(this.ended.signal.reason)
    const id = this.nextId++
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error('Codex 请求超时'))
      }, timeout)
      this.pending.set(id, { resolve: (value) => resolve(value as T), reject, timer })
      this.write({ id, method, params })
    })
  }

  close(error = new Error('Codex 本地服务已退出')) {
    if (this.ended.signal.aborted) return
    this.ended.abort(error)
    for (const request of this.pending.values()) {
      clearTimeout(request.timer)
      request.reject(error)
    }
    this.pending.clear()
    if (this.child.exitCode === null) this.child.kill()
  }
}
