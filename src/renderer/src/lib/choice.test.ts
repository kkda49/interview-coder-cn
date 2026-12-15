import { describe, expect, it } from 'vitest'
import { parseChoice } from './choice'

describe('choice window', () => {
  it.each([
    ['B', 'B'],
    ['AC', 'AC'],
    ['**答案：Ａ、Ｃ。**', 'AC'],
    ['正确答案是 b, d', 'BD'],
    ['ABCDEFGH', 'ABCDEFGH']
  ])('normalizes %s', (reply, expected) => {
    expect(parseChoice(reply)).toBe(expected)
  })
  it.each(['?', '', 'A 或 B', 'A。解释如下', 'A\n2. C', 'AA', 'BAD', 'I', 'B because ...'])(
    'rejects ambiguous response %s',
    (reply) => expect(parseChoice(reply)).toBe('?')
  )
})
