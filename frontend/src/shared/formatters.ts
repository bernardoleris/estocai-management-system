import type { Client } from '../api/contracts'

export const formatCurrency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const formatInteger = new Intl.NumberFormat('pt-BR')
export const formatShortDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' })
export const formatShortDateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
export const formatMediumDateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short' })

export function formatDocument(type: Client['documentType'], value: string) {
  const digits = value.replace(/\D/g, '')
  if (type === 'CPF' && digits.length === 11) return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  if (type === 'CNPJ' && digits.length === 14) return digits.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
  return value
}

export function formatTaxDocument(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 14)
  if (digits.length > 11) {
    return digits.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{0,2})/, (_match, a, b, c, d, e) =>
      `${a}.${b}.${c}/${d}${e ? `-${e}` : ''}`,
    )
  }

  return digits.replace(/(\d{3})(\d{0,3})(\d{0,3})(\d{0,2})/, (_match, a, b, c, d) =>
    `${a}${b ? `.${b}` : ''}${c ? `.${c}` : ''}${d ? `-${d}` : ''}`,
  )
}

export function formatCnpj(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 14)
  if (digits.length <= 2) return digits
  if (digits.length <= 5) return `${digits.slice(0, 2)}.${digits.slice(2)}`
  if (digits.length <= 8) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5)}`
  if (digits.length <= 12) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8)}`
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`
}
