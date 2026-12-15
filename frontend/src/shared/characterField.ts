export type CharacterCountMode = 'focus-or-value' | 'near-limit-or-focus' | 'always'

export function characterCount(value: string): number {
  return value.length
}

export function shouldShowCharacterCount(
  value: string,
  maxLength: number,
  focused: boolean,
  mode: CharacterCountMode,
): boolean {
  if (mode === 'always') return true
  if (mode === 'focus-or-value') return focused || value.length > 0
  return focused || value.length >= Math.max(0, maxLength - 12)
}
