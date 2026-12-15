// Testes de fluxo: configurações do perfil.
//
// O cenário principal é a troca de senha exigindo a senha atual:
// com a atual errada, a tela mostra o erro da API e nada muda; com a
// correta, a troca vale e o próximo login já usa a senha nova.

import { test, expect } from '../support/fixtures.js'

test.describe('Fluxo: configurações', () => {
  test('trocar a senha exige a senha atual correta', async ({ page, usuarioAutenticado }) => {
    const { usuario } = usuarioAutenticado
    const novaSenha = 'nova-senha-e2e-789'

    await page.goto('/settings')

    // Senha atual errada: erro visível, continua na tela.
    await page.getByLabel('Senha atual').fill('senha-atual-errada')
    await page.getByLabel('Nova senha', { exact: true }).fill(novaSenha)
    await page.getByLabel('Confirmar nova senha').fill(novaSenha)
    await page.getByTestId('settings-save-password').click()
    await expect(page.getByText('Senha atual incorreta.')).toBeVisible()
    await expect(page).toHaveURL(/\/settings$/)

    // Senha atual correta: troca feita.
    await page.getByLabel('Senha atual').fill(usuario.senha)
    await page.getByLabel('Nova senha', { exact: true }).fill(novaSenha)
    await page.getByLabel('Confirmar nova senha').fill(novaSenha)
    await page.getByTestId('settings-save-password').click()
    await expect(page.getByText('Senha atualizada!')).toBeVisible()

    // Sai e entra de novo já com a senha nova.
    await page.getByTestId('logout-button').click()
    await expect(page).toHaveURL(/\/login$/)
    await page.getByLabel('E-mail').fill(usuario.email)
    await page.getByLabel('Senha', { exact: true }).fill(novaSenha)
    await page.getByTestId('login-submit').click()
    await expect(page).toHaveURL(/\/dashboard$/)
  })

  test('ativar alertas de orçamento persiste ao recarregar', async ({ page, usuarioAutenticado }) => {
    await page.goto('/settings')

    // Padrão opt-in: começa desligado.
    const toggle = page.getByTestId('alert-budget-toggle')
    await expect(toggle).not.toBeChecked()
    // Espera a preferência carregar da API: enquanto carrega, o
    // toggle fica desabilitado e o clique não muda o estado.
    await expect(toggle).toBeEnabled()

    await toggle.check()
    await expect(page.getByText('Alertas de orçamento ativados!')).toBeVisible()

    // Recarregar busca a preferência salva na API, não estado local.
    await page.reload()
    await expect(page.getByTestId('alert-budget-toggle')).toBeChecked()

    await page.getByTestId('alert-budget-toggle').uncheck()
    await expect(page.getByText('Alertas de orçamento desativados')).toBeVisible()
  })

  test('ativar alertas de recorrentes persiste ao recarregar', async ({ page, usuarioAutenticado }) => {
    await page.goto('/settings')

    const toggle = page.getByTestId('alert-recurring-toggle')
    await expect(toggle).not.toBeChecked()
    // Espera a preferência carregar da API: enquanto carrega, o
    // toggle fica desabilitado e o clique não muda o estado.
    await expect(toggle).toBeEnabled()

    await toggle.check()
    await expect(page.getByText('Alertas de recorrentes ativados!')).toBeVisible()

    await page.reload()
    await expect(page.getByTestId('alert-recurring-toggle')).toBeChecked()

    await page.getByTestId('alert-recurring-toggle').uncheck()
    await expect(page.getByText('Alertas de recorrentes desativados')).toBeVisible()
  })

  test('ativar resumo mensal persiste ao recarregar', async ({ page, usuarioAutenticado }) => {
    await page.goto('/settings')

    const toggle = page.getByTestId('alert-monthly-summary-toggle')
    await expect(toggle).not.toBeChecked()
    // Espera a preferência carregar da API: enquanto carrega, o
    // toggle fica desabilitado e o clique não muda o estado.
    await expect(toggle).toBeEnabled()

    await toggle.check()
    await expect(page.getByText('Alertas de resumo mensal ativados!')).toBeVisible()

    await page.reload()
    await expect(page.getByTestId('alert-monthly-summary-toggle')).toBeChecked()

    await page.getByTestId('alert-monthly-summary-toggle').uncheck()
    await expect(page.getByText('Alertas de resumo mensal desativados')).toBeVisible()
  })

  test('atualizar o nome do perfil', async ({ page, usuarioAutenticado }) => {
    await page.goto('/settings')

    await page.getByLabel('Nome', { exact: true }).fill('Nome Atualizado E2E')
    await page.getByTestId('settings-save-name').click()

    await expect(page.getByText('Nome atualizado!')).toBeVisible()
    // A barra lateral reflete o nome novo sem recarregar a página.
    await expect(page.getByText('Nome Atualizado E2E')).toBeVisible()
  })
})
