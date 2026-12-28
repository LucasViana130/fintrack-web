// Teste da validação do token do convite, rodável com o Node puro:
//   node --test src/services/__tests__/invite-token.test.js
// O token vem da URL/sessionStorage e vai para o caminho da API:
// fora do formato que o backend gera (32 bytes em Base64URL sem
// padding, 43 caracteres), a chamada nem é feita.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { caminhoDoConvite } from '../sharing.service.js'

const TOKEN_VALIDO = 'A'.repeat(43)

test('token no formato do backend vira o caminho do convite', () => {
  assert.equal(caminhoDoConvite(TOKEN_VALIDO), `/share-invites/${TOKEN_VALIDO}`)
  assert.equal(
    caminhoDoConvite('abcDEF123-_'.padEnd(43, 'x')),
    `/share-invites/${'abcDEF123-_'.padEnd(43, 'x')}`,
  )
})

test('token tentando escapar do caminho é recusado', () => {
  for (const malicioso of [
    '../../auth/login',
    `${TOKEN_VALIDO}/accept`,
    `${TOKEN_VALIDO}?admin=true`,
    `${TOKEN_VALIDO}#fragmento`,
    'curto',
    '',
    null,
    undefined,
  ]) {
    assert.throws(() => caminhoDoConvite(malicioso), /Convite inválido/)
  }
})
