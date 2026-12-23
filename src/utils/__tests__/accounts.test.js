// Testes das regras de totais/selo das contas compartilhadas,
// rodáveis com o Node puro:
//   node --test src/utils/__tests__/accounts.test.js
// Não entram no build nem na suíte do Playwright; existem para travar
// a regra da fatia 5: saldo de conta compartilhada com você nunca
// entra no seu total.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { accountOptionLabel, canWriteAccount, canWriteRole, isOwnAccount, isSharedWithMe, sharingBadge, splitAccountTotals, writableAccounts } from '../accounts.js'

test('conta de editor/leitor é compartilhada comigo, não minha', () => {
  assert.equal(isSharedWithMe({ role: 'EDITOR' }), true)
  assert.equal(isSharedWithMe({ role: 'VIEWER' }), true)
  assert.equal(isOwnAccount({ role: 'EDITOR' }), false)
})

test('conta própria compartilhada continua minha', () => {
  const account = { role: 'OWNER', shared: true }
  assert.equal(isOwnAccount(account), true)
  assert.equal(isSharedWithMe(account), false)
})

test('resposta antiga sem role conta como conta própria', () => {
  assert.equal(isOwnAccount({ balance: 10 }), true)
})

test('totais separam o meu saldo do compartilhado comigo', () => {
  const totals = splitAccountTotals([
    { role: 'OWNER', balance: 100 },
    { role: 'OWNER', shared: true, balance: 50 },
    { role: 'EDITOR', balance: 1000 },
    { role: 'VIEWER', balance: -200 },
  ])
  assert.equal(totals.ownTotal, 150)
  assert.equal(totals.sharedWithMeTotal, 800)
  assert.equal(totals.hasSharedWithMe, true)
})

test('sem compartilhadas, o total separado nem aparece', () => {
  const totals = splitAccountTotals([{ role: 'OWNER', balance: 100 }])
  assert.equal(totals.ownTotal, 100)
  assert.equal(totals.sharedWithMeTotal, 0)
  assert.equal(totals.hasSharedWithMe, false)
})

test('selo do convidado diz papel e dono; o do dono só marca', () => {
  assert.equal(
    sharingBadge({ role: 'EDITOR', ownerName: 'Maria', shared: true }),
    'Compartilhada com você · Edição · de Maria',
  )
  assert.equal(
    sharingBadge({ role: 'VIEWER', shared: true }),
    'Compartilhada com você · Leitura',
  )
  assert.equal(sharingBadge({ role: 'OWNER', shared: true }), 'Compartilhada')
  assert.equal(sharingBadge({ role: 'OWNER', shared: false }), null)
})

test('seletor de escrita só oferece conta de dono/editor', () => {
  const accounts = [
    { id: 1, role: 'OWNER' },
    { id: 2, role: 'EDITOR' },
    { id: 3, role: 'VIEWER' },
    { id: 4 },
  ]
  assert.deepEqual(writableAccounts(accounts).map(a => a.id), [1, 2, 4])
  assert.equal(canWriteAccount({ role: 'VIEWER' }), false)
})

test('papel solto do lançamento decide a escrita; nulo não escreve', () => {
  assert.equal(canWriteRole('OWNER'), true)
  assert.equal(canWriteRole('EDITOR'), true)
  assert.equal(canWriteRole('VIEWER'), false)
  assert.equal(canWriteRole(null), false)
  assert.equal(canWriteRole(undefined), false)
})

test('opção de conta compartilhada ganha sufixo no seletor', () => {
  assert.equal(accountOptionLabel({ name: 'Nubank', role: 'VIEWER' }), 'Nubank (compartilhada)')
  assert.equal(accountOptionLabel({ name: 'Nubank', role: 'EDITOR' }), 'Nubank (compartilhada)')
  assert.equal(accountOptionLabel({ name: 'Nubank', role: 'OWNER', shared: true }), 'Nubank')
})
