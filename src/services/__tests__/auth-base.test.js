// Teste da escolha da base de autenticação, rodável com o Node puro:
//   node --test src/services/__tests__/auth-base.test.js
// Não entra no build nem na suíte do Playwright; existe para travar a
// regra que mantém a sessão viva no Safari (ver api.js).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveAuthBaseUrl } from '../api.js'

test('produção usa /api same-origin mesmo com VITE_API_URL do Render', () => {
  const env = { PROD: true, VITE_API_URL: 'https://fintrack-api-xgyn.onrender.com/api' }
  assert.equal(resolveAuthBaseUrl(env), '/api')
})

test('dev sem VITE_API_URL usa /api, que cai no proxy do Vite', () => {
  assert.equal(resolveAuthBaseUrl({ PROD: false }), '/api')
})

test('dev/E2E com VITE_API_URL local usa essa base', () => {
  const env = { PROD: false, VITE_API_URL: 'http://localhost:8080/api' }
  assert.equal(resolveAuthBaseUrl(env), 'http://localhost:8080/api')
})
