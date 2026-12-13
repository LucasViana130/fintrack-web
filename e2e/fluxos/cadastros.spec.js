// Testes de fluxo: contas, categorias e transações pela interface.
//
// Cada teste recebe um usuário novo já logado, com conta e categorias
// criadas pela API (fixture usuarioAutenticado). Os cliques ficam só
// para o comportamento sob teste, e os botões de editar/excluir —
// que só aparecem ao passar o mouse sobre o card/linha — são
// localizados pelo aria-label com o nome do registro.

import { test, expect } from '../support/fixtures.js'
import { criarTransacao } from '../support/api.js'

test.describe('Fluxo: contas', () => {
  test('criar, editar e excluir uma conta', async ({ page, usuarioAutenticado }) => {
    await page.goto('/accounts')

    // Criar
    await page.getByTestId('new-account-button').click()
    const modalNova = page.getByRole('dialog', { name: 'Nova Conta' })
    await modalNova.getByLabel('Nome da conta').fill('Conta E2E')
    await modalNova.getByTestId('account-type-SAVINGS').click()
    await modalNova.getByTestId('account-submit').click()
    await expect(page.getByText('Conta criada!')).toBeVisible()
    await expect(page.getByTestId('account-card').filter({ hasText: 'Conta E2E' })).toBeVisible()

    // Editar o nome (o tipo não muda: os botões de tipo ficam travados)
    const card = page.getByTestId('account-card').filter({ hasText: 'Conta E2E' })
    await card.hover()
    await page.getByRole('button', { name: 'Editar conta Conta E2E' }).click()
    const modalEditar = page.getByRole('dialog', { name: 'Editar Conta' })
    await expect(modalEditar.getByText('O tipo não pode ser alterado após criação.')).toBeVisible()
    await modalEditar.getByLabel('Nome da conta').fill('Conta E2E Renomeada')
    await modalEditar.getByTestId('account-submit').click()
    await expect(page.getByText('Conta atualizada!')).toBeVisible()
    await expect(page.getByTestId('account-card').filter({ hasText: 'Conta E2E Renomeada' })).toBeVisible()

    // Excluir (desativar) com confirmação
    const cardRenomeado = page.getByTestId('account-card').filter({ hasText: 'Conta E2E Renomeada' })
    await cardRenomeado.hover()
    await page.getByRole('button', { name: 'Excluir conta Conta E2E Renomeada' }).click()
    await page.getByTestId('confirm-dialog-confirm').click()
    await expect(page.getByText('Conta desativada!')).toBeVisible()
    await expect(page.getByTestId('account-card').filter({ hasText: 'Conta E2E Renomeada' })).toHaveCount(0)
  })
})

test.describe('Fluxo: categorias', () => {
  test('criar, editar e excluir uma categoria personalizada', async ({ page, usuarioAutenticado }) => {
    await page.goto('/categories')

    await page.getByTestId('new-category-button').click()
    const modalNova = page.getByRole('dialog', { name: 'Nova Categoria' })
    await modalNova.getByLabel('Nome').fill('Categoria E2E')
    await modalNova.getByTestId('category-submit').click()
    await expect(page.getByText('Categoria criada!')).toBeVisible()
    await expect(page.getByTestId('category-card').filter({ hasText: 'Categoria E2E' })).toBeVisible()

    const card = page.getByTestId('category-card').filter({ hasText: 'Categoria E2E' })
    await card.hover()
    await page.getByRole('button', { name: 'Editar categoria Categoria E2E' }).click()
    const modalEditar = page.getByRole('dialog', { name: 'Editar Categoria' })
    await modalEditar.getByLabel('Nome').fill('Categoria E2E Editada')
    await modalEditar.getByTestId('category-submit').click()
    await expect(page.getByText('Categoria atualizada!')).toBeVisible()
    await expect(page.getByTestId('category-card').filter({ hasText: 'Categoria E2E Editada' })).toBeVisible()

    const cardEditado = page.getByTestId('category-card').filter({ hasText: 'Categoria E2E Editada' })
    await cardEditado.hover()
    await page.getByRole('button', { name: 'Excluir categoria Categoria E2E Editada' }).click()
    await page.getByTestId('confirm-dialog-confirm').click()
    await expect(page.getByText('Categoria desativada!')).toBeVisible()
    await expect(page.getByTestId('category-card').filter({ hasText: 'Categoria E2E Editada' })).toHaveCount(0)
  })
})

test.describe('Fluxo: transações', () => {
  test('registrar despesa e receita, editar e excluir', async ({ page, usuarioAutenticado }) => {
    const { conta, categoriaDespesa, categoriaReceita } = usuarioAutenticado
    await page.goto('/transactions')

    // A lista renderiza tabela (desktop) e cards (mobile) ao mesmo
    // tempo, escondendo um deles via CSS: por isso os seletores de
    // linha filtram só o elemento visível no viewport atual.
    // Despesa pela interface
    await page.getByTestId('new-transaction-button').click()
    let modal = page.getByRole('dialog', { name: 'Nova Transação' })
    await modal.getByLabel('Valor (R$)').fill('150')
    await modal.getByLabel('Conta').selectOption({ label: conta.name })
    await modal.getByLabel('Categoria').selectOption({ label: categoriaDespesa.name })
    await modal.getByLabel('Descrição (opcional)').fill('Mercado E2E')
    await modal.getByTestId('transaction-submit').click()
    await expect(page.getByText('Transação registrada!')).toBeVisible()
    await expect(page.locator('[data-testid="transaction-row"]:visible').filter({ hasText: 'Mercado E2E' })).toBeVisible()

    // Receita pela interface (troca o tipo antes de escolher a categoria,
    // porque a lista de categorias é filtrada pelo tipo selecionado)
    await page.getByTestId('new-transaction-button').click()
    modal = page.getByRole('dialog', { name: 'Nova Transação' })
    await modal.getByTestId('transaction-type-INCOME').click()
    await modal.getByLabel('Valor (R$)').fill('1000')
    await modal.getByLabel('Conta').selectOption({ label: conta.name })
    await modal.getByLabel('Categoria').selectOption({ label: categoriaReceita.name })
    await modal.getByLabel('Descrição (opcional)').fill('Salário E2E')
    await modal.getByTestId('transaction-submit').click()
    await expect(page.locator('[data-testid="transaction-row"]:visible').filter({ hasText: 'Salário E2E' })).toBeVisible()

    // Editar a despesa
    const linhaDespesa = page.locator('[data-testid="transaction-row"]:visible').filter({ hasText: 'Mercado E2E' })
    await linhaDespesa.hover()
    await page.getByRole('button', { name: 'Editar transação Mercado E2E' }).filter({ visible: true }).click()
    modal = page.getByRole('dialog', { name: 'Editar Transação' })
    await modal.getByLabel('Descrição (opcional)').fill('Mercado E2E Editado')
    await modal.getByTestId('transaction-submit').click()
    await expect(page.getByText('Transação atualizada!')).toBeVisible()
    await expect(page.locator('[data-testid="transaction-row"]:visible').filter({ hasText: 'Mercado E2E Editado' })).toBeVisible()

    // Excluir a receita
    const linhaReceita = page.locator('[data-testid="transaction-row"]:visible').filter({ hasText: 'Salário E2E' })
    await linhaReceita.hover()
    await page.getByRole('button', { name: 'Excluir transação Salário E2E' }).filter({ visible: true }).click()
    await page.getByTestId('confirm-dialog-confirm').click()
    await expect(page.getByText('Transação deletada!')).toBeVisible()
    await expect(page.locator('[data-testid="transaction-row"]:visible').filter({ hasText: 'Salário E2E' })).toHaveCount(0)
  })
})

test.describe('Fluxo: dashboard e relatórios', () => {
  test('dashboard reflete receitas, despesas e saldo do mês', async ({ page, request, usuarioAutenticado }) => {
    const { usuario, conta, categoriaDespesa, categoriaReceita } = usuarioAutenticado
    await criarTransacao(request, usuario.token, {
      contaId: conta.id, categoriaId: categoriaReceita.id, tipo: 'INCOME', valor: 1000, descricao: 'Receita dashboard',
    })
    await criarTransacao(request, usuario.token, {
      contaId: conta.id, categoriaId: categoriaDespesa.id, tipo: 'EXPENSE', valor: 250, descricao: 'Despesa dashboard',
    })

    await page.goto('/dashboard')

    await expect(page.getByTestId('dashboard-month-income')).toContainText(/1\.000,00/)
    await expect(page.getByTestId('dashboard-month-expense')).toContainText(/250,00/)
    await expect(page.getByTestId('dashboard-month-balance')).toContainText(/750,00/)
    await expect(page.getByTestId('dashboard-total-balance')).toContainText(/750,00/)
    await expect(
      page.getByTestId('dashboard-recent-transaction').filter({ hasText: 'Despesa dashboard' }),
    ).toBeVisible()
  })

  test('relatórios mostram os totais e a categoria do mês', async ({ page, request, usuarioAutenticado }) => {
    const { usuario, conta, categoriaDespesa, categoriaReceita } = usuarioAutenticado
    await criarTransacao(request, usuario.token, {
      contaId: conta.id, categoriaId: categoriaReceita.id, tipo: 'INCOME', valor: 2000, descricao: 'Receita relatório',
    })
    await criarTransacao(request, usuario.token, {
      contaId: conta.id, categoriaId: categoriaDespesa.id, tipo: 'EXPENSE', valor: 500, descricao: 'Despesa relatório',
    })

    await page.goto('/reports')

    await expect(page.getByRole('heading', { name: 'Relatórios' })).toBeVisible()
    await expect(page.getByTestId('reports-total-income')).toContainText(/2\.000,00/)
    await expect(page.getByTestId('reports-total-expense')).toContainText(/500,00/)
    await expect(page.getByTestId('reports-month-balance')).toContainText(/1\.500,00/)
    await expect(
      page.getByTestId('reports-category-row').filter({ hasText: categoriaDespesa.name }),
    // Percentual em pt-BR, com vírgula decimal: "100,0%".
    ).toContainText(/100,0%/)
  })
})
