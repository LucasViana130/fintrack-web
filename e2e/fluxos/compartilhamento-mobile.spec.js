// Testes de fluxo: compartilhamento de conta no celular.
//
// O spec compartilhamento.spec.js já prova as regras em viewport
// desktop (convidar, aceitar, trocar papel, revogar). Aqui o que
// está sob teste é o layout em 390px, que é onde o modal de
// compartilhamento pode quebrar: ele é o maior do app (size="lg"),
// o formulário de convite empilha e-mail e permissão, e as linhas
// de membro/convite precisam quebrar sem estourar a largura.
//
// Por isso os casos são só o essencial no celular: dono abre o
// modal e convida sem rolagem horizontal, convidada aceita pela
// lista de pendentes e vê o selo no card, o dono reabre o modal
// enxergando o membro, e a tela do link de aceite cabe na tela.
// Serial porque os dois primeiros casos dividem o mesmo
// compartilhamento, na ordem em que uma pessoa viveria.

import { randomUUID } from 'node:crypto'
import { test, expect, request as playwrightRequest } from '@playwright/test'
import { criarConta, criarUsuario } from '../support/api.js'

const LARGURA_CELULAR = 390
const VIEWPORT_CELULAR = { width: LARGURA_CELULAR, height: 844 }

// Injeta a sessão da pessoa antes de qualquer script da página,
// igual ao spec desktop de compartilhamento (inclusive a trava
// única com sessionStorage).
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

// Sem rolagem horizontal: nada da página estoura a largura do
// celular. Mesmo critério do mobile.spec.js.
async function esperarSemRolagemHorizontal(page) {
  const larguraPagina = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(larguraPagina).toBeLessThanOrEqual(LARGURA_CELULAR)
}

// O modal é position: fixed, então ele não entra no scrollWidth
// da página: quem prova que ele cabe na tela é a caixa dele.
async function esperarModalNaTela(modal) {
  const caixa = await modal.boundingBox()
  expect(caixa).not.toBeNull()
  expect(caixa.x).toBeGreaterThanOrEqual(0)
  expect(caixa.x + caixa.width).toBeLessThanOrEqual(LARGURA_CELULAR)
}

test.describe.serial('Fluxo: compartilhamento de conta no celular', () => {
  // Vale para a página padrão do teste; contexto criado à mão
  // (browser.newContext) precisa repetir o viewport, senão nasce
  // em desktop e o teste deixa de ser mobile sem avisar.
  test.use({ viewport: VIEWPORT_CELULAR })

  let contexto
  let dono
  let convidada
  const sufixo = randomUUID().slice(0, 8)
  const nomeConta = `Casa Mobile ${sufixo}`

  test.beforeAll(async () => {
    contexto = await playwrightRequest.newContext()
    dono = await criarUsuario(contexto, { nome: 'Dono E2E Mobile' })
    convidada = await criarUsuario(contexto, { nome: 'Convidada E2E Mobile' })
    await criarConta(contexto, dono.token, { nome: nomeConta })
  })

  test.afterAll(async () => {
    await contexto.dispose()
  })

  test('dono abre o compartilhamento e convida sem estourar a tela', async ({ page }) => {
    await entrar(page, dono)
    await page.goto('/accounts')

    await expect(page.getByRole('heading', { name: 'Contas', exact: true })).toBeVisible()
    const cartao = page.getByTestId('account-card').filter({ hasText: nomeConta })
    await expect(cartao).toBeVisible()
    await esperarSemRolagemHorizontal(page)

    await cartao.getByTestId('account-share-button').click()
    const modal = page.getByRole('dialog', { name: `Compartilhar "${nomeConta}"` })
    await expect(modal).toBeVisible()
    // Espera a lista carregar para medir o modal já com conteúdo,
    // não o spinner inicial.
    await expect(modal.getByTestId('share-members-empty'))
      .toContainText('Ninguém ainda. Convide alguém pelo formulário acima.')
    await esperarModalNaTela(modal)
    await esperarSemRolagemHorizontal(page)

    await modal.getByTestId('share-email').fill(convidada.email)
    // Permissão padrão do formulário: Leitura.
    await expect(modal.getByTestId('share-role')).toHaveValue('VIEWER')
    await modal.getByTestId('share-invite-submit').click()

    // Sem Brevo no CI, o modal avisa que o e-mail não saiu — e o
    // convite aparece como pendente mesmo assim (igual ao desktop).
    await expect(page.getByText('Convite criado, mas o e-mail não foi enviado.')).toBeVisible()
    const convite = modal.getByTestId('share-invite-row')
    await expect(convite).toContainText(convidada.email)
    await expect(convite).toContainText('Leitura')
    // A linha do convite (e-mail + reenviar/cancelar) também cabe.
    await esperarModalNaTela(modal)
    await esperarSemRolagemHorizontal(page)

    await modal.getByRole('button', { name: 'Fechar', exact: true }).click()
    await expect(modal).toHaveCount(0)
  })

  test('convidada aceita, vê o selo e dono vê o membro no celular', async ({ page, browser }) => {
    // A convidada aceita sem e-mail: o convite espera na tela dela.
    await entrar(page, convidada)
    await page.goto('/accounts')

    const pendentes = page.getByTestId('pending-invites')
    await expect(pendentes).toContainText(nomeConta)
    await expect(pendentes).toContainText('Dono E2E Mobile')
    await esperarSemRolagemHorizontal(page)
    await pendentes.getByTestId('pending-invite-accept').click()

    const cartaoConvidada = page.getByTestId('account-card')
      .filter({ hasText: nomeConta })
    await expect(cartaoConvidada).toBeVisible()
    await expect(cartaoConvidada.getByTestId('account-sharing-badge'))
      .toContainText('Compartilhada com você · Leitura · de Dono E2E Mobile')
    // Convidada não renomeia nem desativa a conta do dono; a ação
    // dela no card é sair do compartilhamento.
    await expect(cartaoConvidada.getByTestId('account-edit-button')).toHaveCount(0)
    await expect(cartaoConvidada.getByTestId('account-delete-button')).toHaveCount(0)
    await expect(cartaoConvidada.getByTestId('account-leave-button')).toHaveCount(1)
    await esperarSemRolagemHorizontal(page)

    // O dono reabre o modal no celular e enxerga o membro aceito.
    const contextoDono = await browser.newContext({ viewport: VIEWPORT_CELULAR })
    try {
      const paginaDono = await contextoDono.newPage()
      await entrar(paginaDono, dono)
      await paginaDono.goto('/accounts')

      const cartaoDono = paginaDono.getByTestId('account-card')
        .filter({ hasText: nomeConta })
      await cartaoDono.getByTestId('account-share-button').click()
      const modal = paginaDono.getByRole('dialog', { name: `Compartilhar "${nomeConta}"` })
      await expect(modal).toBeVisible()

      const membro = modal.getByTestId('share-member-row')
      await expect(membro).toContainText('Convidada E2E Mobile')
      await expect(membro).toContainText(convidada.email)
      await expect(membro.getByTestId('share-member-role')).toHaveValue('VIEWER')
      await esperarModalNaTela(modal)
      await esperarSemRolagemHorizontal(paginaDono)
    } finally {
      await contextoDono.close()
    }
  })
})

test.describe('Fluxo: tela de aceite do convite no celular', () => {
  test.use({ viewport: VIEWPORT_CELULAR })

  test('link inválido mostra o erro sem estourar a tela', async ({ page }) => {
    // A prévia do convite válido não dá para exercitar no CI: o
    // token só existe no e-mail, que não sai (é por isso que o
    // aceite dos outros specs é pela lista de pendentes). O que
    // dá para provar no celular é a mesma tela no estado de erro,
    // com token no formato certo (43 caracteres) mas inexistente.
    await page.goto(`/accept-invite?token=${'a'.repeat(43)}`)

    await expect(page.getByRole('heading', { name: 'Convite de compartilhamento' }))
      .toBeVisible()
    const erro = page.getByTestId('invite-error')
    await expect(erro).toBeVisible()
    await expect(erro).not.toBeEmpty()
    await esperarSemRolagemHorizontal(page)
  })
})
