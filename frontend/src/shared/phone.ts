export const BRAZILIAN_PHONE_PATTERN = String.raw`\(\d{2}\) \d{4}-\d{4}|\(\d{2}\) \d{5}-\d{4}`

export function phoneDigits(value: string): string {
  let digits = value.replace(/\D/g, '')
  if (digits.startsWith('55') && digits.length > 11) digits = digits.slice(2)
  return digits.slice(0, 11)
}

export function formatBrazilianPhone(value: string): string {
  const digits = phoneDigits(value)
  if (!digits) return ''
  const areaCode = digits.slice(0, 2)
  const number = digits.slice(2)
  if (digits.length <= 2) return `(${digits}`
  if (number.length <= 4) return `(${areaCode}) ${number}`
  const mobile = digits.length > 10
  const splitAt = mobile ? 5 : 4
  return `(${areaCode}) ${number.slice(0, splitAt)}-${number.slice(splitAt)}`
}
