import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

let vite
let CharacterLimitedField
let TextPreview

before(async () => {
  vite = await createServer({
    configFile: 'vite.config.ts',
    appType: 'custom',
    server: { middlewareMode: true },
  })
  ;({ CharacterLimitedField } = await vite.ssrLoadModule('/src/shared/ui/CharacterLimitedField.tsx'))
  ;({ TextPreview } = await vite.ssrLoadModule('/src/shared/ui/TextPreview.tsx'))
})

after(async () => {
  await vite?.close()
})

test('renders a textarea with an associated maximum hint and a non-live count', () => {
  const markup = renderToStaticMarkup(createElement(CharacterLimitedField, {
    id: 'note',
    label: 'Observação',
    value: 'olá',
    maxLength: 200,
    onChange() {},
  }))

  assert.match(markup, /<label[^>]*for="note"[^>]*>Observação<\/label>/)
  assert.match(markup, /<textarea[^>]*maxLength="200"/)
  assert.match(markup, /Até 200 caracteres\./)
  assert.match(markup, /3\/200 caracteres/)
  assert.match(markup, /aria-describedby="note-help note-count"/)
  assert.doesNotMatch(markup, /aria-live=/)
})

test('renders required short inputs with native maxlength and full text in detail mode', () => {
  const inputMarkup = renderToStaticMarkup(createElement(CharacterLimitedField, {
    as: 'input',
    label: 'Nome',
    value: '',
    maxLength: 80,
    required: true,
    onChange() {},
  }))
  const detailMarkup = renderToStaticMarkup(createElement(TextPreview, {
    variant: 'full',
    text: 'Texto integral com uma sequência longa abcdefghijklmnopqrstuvwxyz',
  }))

  assert.match(inputMarkup, /<input[^>]*maxLength="80"[^>]*required=""/)
  assert.match(detailMarkup, /Texto integral com uma sequência longa abcdefghijklmnopqrstuvwxyz/)
})
