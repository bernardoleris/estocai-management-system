import assert from 'node:assert/strict'
import test from 'node:test'
import { characterCount, shouldShowCharacterCount } from './characterField.ts'

test('counts UTF-16 code units like browser maxlength and Java String.length', () => {
  assert.equal(characterCount('a'.repeat(253) + '😀'), 255)
  assert.equal(characterCount('a'.repeat(254) + '😀'), 256)
})

test('shows textarea count while focused or after content is entered', () => {
  assert.equal(shouldShowCharacterCount('', 255, false, 'focus-or-value'), false)
  assert.equal(shouldShowCharacterCount('', 255, true, 'focus-or-value'), true)
  assert.equal(shouldShowCharacterCount('x', 255, false, 'focus-or-value'), true)
})

test('shows a short field count on focus or within twelve characters of its maximum', () => {
  assert.equal(shouldShowCharacterCount('x'.repeat(67), 80, false, 'near-limit-or-focus'), false)
  assert.equal(shouldShowCharacterCount('x'.repeat(68), 80, false, 'near-limit-or-focus'), true)
  assert.equal(shouldShowCharacterCount('', 80, true, 'near-limit-or-focus'), true)
})
