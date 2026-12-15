// Match the entire response. Never pick a stray letter from an explanation.
export function parseChoice(text: string): string {
  const value = text
    .normalize('NFKC')
    .trim()
    .replace(/\*\*/g, '')
    .replace(/^(?:正确)?答案\s*[:是]?\s*/, '')
    .replace(/[。.]$/, '')
  if (!/^[A-Ha-h](?:[\s,、]*[A-Ha-h]){0,7}$/.test(value)) return '?'
  const letters = value.toUpperCase().replace(/[\s,、]/g, '')
  if (new Set(letters).size !== letters.length || [...letters].sort().join('') !== letters)
    return '?'
  return letters
}
