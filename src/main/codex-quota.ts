import type { CodexQuotaLimit, CodexQuotaWindow } from '../preload/contracts'

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function positiveNumber(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined
}

function parseWindow(value: unknown): CodexQuotaWindow | undefined {
  const { usedPercent, windowDurationMins, resetsAt } = record(value)
  if (typeof usedPercent !== 'number' || !Number.isFinite(usedPercent)) return undefined
  const resetTime = positiveNumber(resetsAt)
  return {
    usedPercent: Math.max(0, Math.min(100, usedPercent)),
    durationMinutes: positiveNumber(windowDurationMins) ?? null,
    resetsAt: resetTime && resetTime <= 8.64e12 ? resetTime : null
  }
}

function parseLimit(value: unknown, id: string): CodexQuotaLimit[] {
  const { limitId, limitName, primary, secondary } = record(value)
  const windows = [parseWindow(primary), parseWindow(secondary)].filter(
    (window): window is CodexQuotaWindow => window !== undefined
  )
  if (!windows.length) return []
  return [
    {
      id: (typeof limitId === 'string' && limitId.trim()) || id,
      name: (typeof limitName === 'string' && limitName.trim()) || null,
      windows
    }
  ]
}

export function parseCodexQuota(value: unknown): CodexQuotaLimit[] {
  const { rateLimits, rateLimitsByLimitId } = record(value)
  const limits = Object.entries(record(rateLimitsByLimitId)).flatMap(([id, limit]) =>
    parseLimit(limit, id)
  )
  return limits.length ? limits : parseLimit(rateLimits, 'codex')
}
