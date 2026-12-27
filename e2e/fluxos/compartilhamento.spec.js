// Testes de fluxo: compartilhamento de conta.
//
// Caminho completo pela tela, com duas pessoas: o dono convida pelo
// modal da conta, a convidada aceita pela lista de convites
// pendentes (sem depender do e-mail, que no CI não sai), vê a conta
// com selo de leitura e sem ações de escrita, o dono troca o papel
// para edição e depois revoga — e o acesso some.
//
// A massa (usuários, conta, transação) nasce pela API, como nos
// outros fluxos; os cliques ficam para o comportamento sob teste.
// Sessão injetada no localStorage, igual à fixture
// usuarioAutenticado. Serial porque os testes dividem o mesmo
// compartilhamento, na ordem em que uma pessoa viveria.

import { randomUUID } from 'node:crypto'
import { test, expect, request as playwrightRequest } from '@playwright/test'
import {
  criarConta,
  criarCategoria,
  criarTransacao,
  criarUsuario,
} from '../support/api.js'

test.describe.serial('Fluxo: compartilhamento de conta', () => {
  let contexto
  let dono
  let convidada
  let conta
  const sufixo = randomUUID().slice(0, 8)
  const nomeConta = `Casa E2E ${sufixo}`
  const descricao = `Mercado compartilhado ${sufixo}`

  test.beforeAll(async () => {
    contexto = await playwrightRequest.newContext()
    dono = await criarUsuario(contexto, { nome: 'Dono E2E' })
    convidada = await criarUsuario(contexto, { nome: 'Convidada E2E' })
    conta = await criarConta(contexto, dono.token, { nome: nomeConta })
    const categoria = await criarCategoria(contexto, dono.token, { tipo: 'EXPENSE' })
    await criarTransacao(contexto, dono.token, {
      contaId: conta.id,
      categoriaId: categoria.id,
      valor: 180,
      descricao,
    })
  })

  test.afterAll(async () => {
    await contexto.dispose()
  })

  // Injeta a sessão da pessoa antes de qualquer script da página,
  // igual à fixture usuarioAutenticado (inclusive a trava única).
  async function entrar(page, usuario) {
    await page.addInitScript(
      ({ token, user }) => {
        if (sessionStorage.getItem('e2e-sessao-injetada')) return
        sessionStorage.setItem('e2e-sessao-injetada', '1')
        localStorage.setItem('fintrack_token', token)
        localStorage.setItem('fintrack_user', JSON.stringify(user))
      },
      { token: usuario.token, user: usuario.user },
    )
  }

  test('dono convida e convidada aceita pela lista de pendentes', async ({ page, browser }) => {
    await entrar(page, dono)
    await page.goto('/accounts')

    const cartao = page.getByTestId('account-card').filter({ hasText: nomeConta })
    await cartao.getByTestId('account-share-button').click()
    const modal = page.getByRole('dialog', { name: `Compartilhar "${nomeConta}"` })
    await expect(modal).toBeVisible()
    await modal.getByTestId('share-email').fill(convidada.email)
    // Permissão padrão do formulário: Leitura.
    await expect(modal.getByTestId('share-role')).toHaveValue('VIEWER')
    await modal.getByTestId('share-invite-submit').click()

    // Sem Brevo no CI, o modal avisa que o e-mail não saiu — e o
    // convite aparece como pendente mesmo assim.
    await expect(page.getByText('Convite criado, mas o e-mail não foi enviado.')).toBeVisible()
    await expect(modal.getByTestId('share-invite-row')).toContainText(convidada.email)

    // A convidada aceita sem e-mail: o convite espera na tela dela.
    const contextoConvidada = await browser.newContext()
    const paginaConvidada = await contextoConvidada.newPage()
    await entrar(paginaConvidada, convidada)
    await paginaConvidada.goto('/accounts')

    const pendentes = paginaConvidada.getByTestId('pending-invites')
    await expect(pendentes).toContainText(nomeConta)
    await pendentes.getByTestId('pending-invite-accept').click()

    const cartaoConvidada = paginaConvidada.getByTestId('account-card')
      .filter({ hasText: nomeConta })
    await expect(cartaoConvidada).toBeVisible()
    await expect(cartaoConvidada.getByTestId('account-sharing-badge'))
      .toContainText('Leitura · de Dono E2E')
    // Convidada não renomeia nem desativa a conta do dono.
    await expect(cartaoConvidada.getByTestId('account-edit-button')).toHaveCount(0)
    await expect(cartaoConvidada.getByTestId('account-delete-button')).toHaveCount(0)
    await contextoConvidada.close()
  })

  test('leitora vê a transação, mas não tem ações de escrita', async ({ page }) => {
    await entrar(page, convidada)
    await page.goto('/transactions')

    await expect(page.getByText(descricao).first()).toBeVisible()
    await expect(page.getByTestId('transaction-edit-button')).toHaveCount(0)
    await expect(page.getByTestId('transaction-delete-button')).toHaveCount(0)
  })

  test('dono troca papel para edição e depois revoga o acesso', async ({ page, browser }) => {
    await entrar(page, dono)
    await page.goto('/accounts')

    const cartao = page.getByTestId('account-card').filter({ hasText: nomeConta })
    await cartao.getByTestId('account-share-button').click()
    const modal = page.getByRole('dialog', { name: `Compartilhar "${nomeConta}"` })
    const membro = modal.getByTestId('share-member-row')
    await expect(membro).toContainText(convidada.email)
    await membro.getByTestId('share-member-role').selectOption('EDITOR')
    await expect(page.getByText('Convidada E2E agora tem permissão de edição.')).toBeVisible()

    // O selo da convidada acompanha a troca.
    const contextoConvidada = await browser.newContext()
    const paginaConvidada = await contextoConvidada.newPage()
    await entrar(paginaConvidada, convidada)
    await paginaConvidada.goto('/accounts')
    await expect(paginaConvidada.getByTestId('account-sharing-badge'))
      .toContainText('Edição · de Dono E2E')

    // Revogar: confirmação no modal, e a conta some para ela.
    await membro.getByTestId('share-member-revoke').click()
    await page.getByTestId('confirm-dialog-confirm').click()
    await expect(modal.getByTestId('share-member-row')).toHaveCount(0)

    await paginaConvidada.reload()
    await expect(paginaConvidada.getByTestId('account-card')
      .filter({ hasText: nomeConta })).toHaveCount(0)
    await contextoConvidada.close()
  })
})
