import assert from 'node:assert/strict'
import test from 'node:test'
import { BRAZILIAN_PHONE_PATTERN, formatBrazilianPhone, phoneDigits } from './phone.ts'

const formattedPhonePattern = new RegExp(`^(?:${BRAZILIAN_PHONE_PATTERN})$`, 'v')

test('formats Brazilian landline and mobile numbers', () => {
  assert.equal(formatBrazilianPhone('3133334444'), '(31) 3333-4444')
  assert.equal(formatBrazilianPhone('31999999999'), '(31) 99999-9999')
  assert.equal(formatBrazilianPhone('5531999999999'), '(31) 99999-9999')
})

test('the native input pattern accepts the mask output for fixed and mobile lines', () => {
  assert.equal(formattedPhonePattern.test('(31) 3333-4444'), true)
  assert.equal(formattedPhonePattern.test('(31) 99999-9999'), true)
  assert.equal(formattedPhonePattern.test('(31) 999-9999'), false)
  assert.equal(formattedPhonePattern.test('(31) 999999-9999'), false)
})

test('normalizes pasted formatted values and removes a Brazilian country code', () => {
  assert.equal(phoneDigits('+55 (31) 99999-9999'), '31999999999')
  assert.equal(phoneDigits('(31) 3333-4444'), '3133334444')
})
