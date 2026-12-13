// Testes de fluxo: telas das funcionalidades novas.
//
// Um fluxo feliz por tela — transferências, orçamentos, metas de
// economia, recorrentes, parcelamento no formulário de transação e
// importação CSV. As regras finas (duplicidade, soma das parcelas,
// geração de ocorrências) já estão cobertas no projeto de API;
// aqui o que importa é a pessoa conseguir completar o caminho
// clicando, com os rótulos que ela enxerga.
//
// Como no spec de API, os testes compartilham um único usuário e
// rodam em série para não gastar cadastro/login à toa (rate limit
// por IP). A sessão é injetada no localStorage do mesmo jeito que
// a fixture usuarioAutenticado faz; contas, categorias e descrições
// levam um sufixo único da rodada para não colidir entre testes
// nem com execuções anteriores.

import { randomUUID } from 'node:crypto'
import { test, expect, request as playwrightRequest } from '@playwright/test'
import {
  criarConta,
  criarCategoria,
  criarTransacao,
  criarUsuario,
} from '../support/api.js'

// Hoje no formato do extrato brasileiro (dd/MM/yyyy), em horário
// local para não virar o dia perto da meia-noite.
function hojeBr() {
  const data = new Date()
  const dd = String(data.getDate()).padStart(2, '0')
  const mm = String(data.getMonth() + 1).padStart(2, '0')
  return `${dd}/${mm}/${data.getFullYear()}`
}

// Mês passado no formato yyyy-MM, para a recorrente já nascer com
// ocorrência vencida e aparecer na lista de transações.
function mesPassado() {
  const data = new Date()
  data.setDate(1)
  data.setMonth(data.getMonth() - 1)
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}`
}

// Data daqui a N meses no formato yyyy-MM-dd (dia 15): o aporte
// mensal sugerido da meta conta meses-calendário restantes.
function dataDeslocadaMeses(meses) {
  const data = new Date()
  data.setDate(15)
  data.setMonth(data.getMonth() + meses)
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-15`
}

test.describe.serial('Fluxo: funcionalidades', () => {
  let contexto
  let usuario
  let contaCorrente
  let contaPoupanca
  let categoriaDespesa
  const sufixo = randomUUID().slice(0, 8)

  test.beforeAll(async () => {
    contexto = await playwrightRequest.newContext()
    usuario = await criarUsuario(contexto)
    contaCorrente = await criarConta(contexto, usuario.token, {
      nome: `Corrente E2E ${sufixo}`,
    })
    contaPoupanca = await criarConta(contexto, usuario.token, {
      nome: `Poupança E2E ${sufixo}`,
      tipo: 'SAVINGS',
    })
    categoriaDespesa = await criarCategoria(contexto, usuario.token, { tipo: 'EXPENSE' })
  })

  test.afterAll(async () => {
    await contexto.dispose()
  })

  // Injeta a sessão antes de qualquer script da página, igual à
  // fixture usuarioAutenticado (inclusive a trava de injeção única).
  async function entrar(page) {
    await page.addInitScript(
      // Só o acesso é injetado: o refresh mora no cookie httpOnly,
      // que não se injeta pelo JavaScript (ver support/fixtures.js).
      // O acesso vale 15 minutos, bem além destes testes.
      ({ token, user }) => {
        if (sessionStorage.getItem('e2e-sessao-injetada')) return
        sessionStorage.setItem('e2e-sessao-injetada', '1')
        localStorage.setItem('fintrack_token', token)
        localStorage.setItem('fintrack_user', JSON.stringify(user))
      },
      { token: usuario.token, user: usuario.user },
    )
  }

  test('registrar uma transferência entre contas', async ({ page }) => {
    await entrar(page)
    await page.goto('/transfers')

    await page.getByTestId('new-transfer-button').click()
    const modal = page.getByRole('dialog', { name: 'Nova Transferência' })
    await modal.getByLabel('Conta de origem').selectOption({ label: contaCorrente.name })
    await modal.getByLabel('Conta de destino').selectOption({ label: contaPoupanca.name })
    await modal.getByLabel('Valor (R$)').fill('250')
    await modal.getByLabel('Descrição (opcional)').fill(`Reserva E2E ${sufixo}`)
    await modal.getByTestId('transfer-submit').click()

    await expect(page.getByText('Transferência registrada!')).toBeVisible()
    const linha = page.getByTestId('transfer-row').filter({ hasText: `Reserva E2E ${sufixo}` })
    await expect(linha).toBeVisible()
    await expect(linha).toContainText(contaCorrente.name)
    await expect(linha).toContainText(contaPoupanca.name)
    await expect(linha).toContainText(/250,00/)
  })

  test('criar um orçamento e ver o gasto do mês na barra', async ({ page, request }) => {
    // Categoria própria com gasto conhecido: 200 de um limite de
    // 500 tem que mostrar 40,0% e "Restam R$ 300,00".
    const categoria = await criarCategoria(request, usuario.token, { tipo: 'EXPENSE' })
    await criarTransacao(request, usuario.token, {
      contaId: contaCorrente.id,
      categoriaId: categoria.id,
      valor: 200,
      descricao: `Gasto do orçamento ${sufixo}`,
    })

    await entrar(page)
    await page.goto('/budgets')

    await page.getByTestId('new-budget-button').click()
    const modal = page.getByRole('dialog', { name: 'Novo Orçamento' })
    await modal.getByLabel('Categoria de despesa').selectOption({ label: categoria.name })
    await modal.getByLabel('Limite mensal (R$)').fill('500')
    await modal.getByTestId('budget-submit').click()

    await expect(page.getByText('Orçamento criado!')).toBeVisible()
    const card = page.getByTestId('budget-card').filter({ hasText: categoria.name })
    await expect(card).toBeVisible()
    await expect(card).toContainText(/200,00/)
    await expect(card).toContainText(/500,00/)
    await expect(card).toContainText(/40,0%/)
    await expect(
      page.getByRole('progressbar', { name: `Uso do orçamento de ${categoria.name}` }),
    ).toHaveAttribute('aria-valuenow', '40')
  })


  test('criar uma meta, ver o aporte sugerido e aportar', async ({ page }) => {
    const nome = `Viagem E2E ${sufixo}`

    await entrar(page)
    await page.goto('/goals')

    await page.getByTestId('new-goal-button').click()
    const modal = page.getByRole('dialog', { name: 'Nova Meta' })
    await modal.getByLabel('Nome da meta').fill(nome)
    await modal.getByLabel('Valor da meta (R$)').fill('1000')
    await modal.getByLabel('Já guardado (R$)').fill('250')
    await modal.getByLabel('Data alvo (opcional)').fill(dataDeslocadaMeses(2))
    await modal.getByTestId('goal-submit').click()

    await expect(page.getByText('Meta criada!')).toBeVisible()
    const card = page.getByTestId('goal-card').filter({ hasText: nome })
    await expect(card).toBeVisible()
    await expect(card).toContainText(/250,00/)
    await expect(card).toContainText(/1\.000,00/)
    await expect(card).toContainText(/25,0%/)
    // Faltam 750 em 2 meses: o card sugere guardar 375 por mês.
    await expect(card).toContainText(/375,00\/mês/)
    await expect(
      page.getByRole('progressbar', { name: `Progresso da meta ${nome}` }),
    ).toHaveAttribute('aria-valuenow', '25')

    // Aportar 250 leva a meta à metade.
    await card.getByTestId('goal-deposit-button').click()
    const aporte = page.getByRole('dialog', { name: `Aportar em ${nome}` })
    await aporte.getByLabel('Valor (R$)').fill('250')
    await aporte.getByTestId('goal-deposit-submit').click()

    await expect(page.getByText('Aporte registrado!')).toBeVisible()
    await expect(card).toContainText(/500,00/)
    await expect(card).toContainText(/50,0%/)
  })

  test('criar uma recorrente e ver a ocorrência gerada nas transações', async ({ page }) => {
    const descricao = `Assinatura E2E ${sufixo}`

    await entrar(page)
    await page.goto('/recurring')

    await page.getByTestId('new-recurring-button').click()
    const modal = page.getByRole('dialog', { name: 'Nova Recorrente' })
    await modal.getByLabel('Conta').selectOption({ label: contaCorrente.name })
    await modal.getByLabel('Categoria').selectOption({ label: categoriaDespesa.name })
    await modal.getByLabel('Valor (R$)').fill('45')
    await modal.getByLabel('Dia do mês').fill('1')
    await modal.getByLabel('Descrição').fill(descricao)
    // Começando no mês passado, a ocorrência vencida já nasce
    // gerada — é o catch-up da geração preguiçosa.
    await modal.getByLabel('Começar em').fill(mesPassado())
    await modal.getByTestId('recurring-submit').click()

    await expect(page.getByText('Recorrente criada!')).toBeVisible()
    const card = page.getByTestId('recurring-card').filter({ hasText: descricao })
    await expect(card).toBeVisible()
    await expect(card).toContainText(/45,00/)
    await expect(card).toContainText('Próximo lançamento:')

    // A ocorrência deste mês (dia 1, já vencida) aparece na lista
    // de transações filtrada pela categoria da regra.
    await page.goto('/transactions')
    await page.getByTestId('filter-category').selectOption({ label: categoriaDespesa.name })
    await expect(
      page.locator('[data-testid="transaction-row"]:visible').filter({ hasText: descricao }),
    ).toBeVisible()
  })

  test('registrar uma compra parcelada pelo formulário de transação', async ({ page }) => {
    const descricao = `Geladeira E2E ${sufixo}`

    await entrar(page)
    await page.goto('/transactions')

    await page.getByTestId('new-transaction-button').click()
    const modal = page.getByRole('dialog', { name: 'Nova Transação' })
    await modal.getByLabel('Parcelado').check()
    await modal.getByLabel('Valor total (R$)').fill('300')
    await modal.getByLabel('Número de parcelas').fill('3')
    // A prévia mostra a divisão exata antes de confirmar.
    await expect(modal.getByTestId('transaction-installment-preview')).toContainText(/100,00/)
    await modal.getByLabel('Conta').selectOption({ label: contaCorrente.name })
    await modal.getByLabel('Categoria').selectOption({ label: categoriaDespesa.name })
    await modal.getByLabel('Descrição (opcional)').fill(descricao)
    await modal.getByTestId('transaction-submit').click()

    await expect(page.getByText('Parcelamento registrado em 3x!')).toBeVisible()
    // A primeira parcela cai no mês corrente, com o selo 1/3 (a
    // tela tira o sufixo "(1/3)" da descrição para não duplicar).
    const linha = page
      .locator('[data-testid="transaction-row"]:visible')
      .filter({ hasText: descricao })
    await expect(linha).toBeVisible()
    await expect(linha).toContainText('1/3')
  })

  test('importar um extrato CSV pela prévia', async ({ page }) => {
    const descricao = `Mercado importado ${sufixo}`
    const csv = [
      'data;descricao;valor',
      `${hojeBr()};${descricao};-123,45`,
    ].join('\n')

    await entrar(page)
    await page.goto('/import')

    await page.getByLabel('Conta de destino').selectOption({ label: contaCorrente.name })
    await page.getByLabel('Arquivo CSV').setInputFiles({
      name: 'extrato.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csv, 'utf-8'),
    })
    await page.getByTestId('import-preview-button').click()

    // A linha vem pronta e já marcada para importar.
    const linha = page.getByTestId('import-preview-row').filter({ hasText: descricao })
    await expect(linha).toBeVisible()
    await expect(linha).toContainText('Pronta')
    await expect(linha.getByTestId('import-row-checkbox')).toBeChecked()

    await page.getByTestId('import-confirm-button').click()

    // Importou: toast de sucesso e cai na lista de transações com
    // o lançamento já visível no mês corrente.
    await expect(page.getByText('1 lançamento importado!')).toBeVisible()
    await expect(page).toHaveURL(/\/transactions$/)
    await expect(
      page.locator('[data-testid="transaction-row"]:visible').filter({ hasText: descricao }),
    ).toBeVisible()
  })
})
